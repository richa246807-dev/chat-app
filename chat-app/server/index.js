import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'http';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';

const { MONGO_URI, JWT_SECRET, CLIENT_URL, PORT = 4000 } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('.env mein MONGO_URI aur JWT_SECRET daalo');

const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  about: { type: String, default: '' },
  publicKey: String,
}));
const Message = mongoose.model('Message', new mongoose.Schema({
  from: String, to: String, text: { type: String, maxlength: 12000 }, secret: Boolean, seen: { type: Boolean, default: false },
  file: { url: String, name: String, kind: String },
  edited: Boolean, deleted: Boolean, reactions: { type: Map, of: String, default: {} },
}, { timestamps: true }));

const Group = mongoose.model('Group', new mongoose.Schema({ name: String, admin: String, members: [String] }));
const Task = mongoose.model('Task', new mongoose.Schema({
  group: String, text: { type: String, maxlength: 200 }, assignee: String, due: String, by: String, done: { type: Boolean, default: false },
}, { timestamps: true }));
const findGroup = id => mongoose.isValidObjectId(id) ? Group.findById(id) : null;
const groupView = g => ({ id: g.id, name: g.name, group: true, admin: g.admin || g.members[0], members: g.members });
const memberGroup = async (id, me) => { const g = await findGroup(id); return g?.members.includes(me) ? g : null; };

const app = express();
app.use(cors({ origin: CLIENT_URL }), express.json());

const session = u => ({
  token: jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, name: u.name },
});
const auth = (req, res, next) => {
  try { req.userId = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id; next(); }
  catch { res.status(401).json({ error: 'Dobara login karo' }); }
};

app.post('/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (![name, email, password].every(v => typeof v === 'string' && v.trim()) || password.length < 8)
    return res.status(400).json({ error: 'Saare fields bharo, password kam se kam 8 characters' });
  try {
    const u = await User.create({ name: name.trim(), email: email.trim().toLowerCase(), password: await bcrypt.hash(password, 10) });
    res.json(session(u));
  } catch (e) {
    res.status(e.code === 11000 ? 409 : 500).json({ error: e.code === 11000 ? 'Email pehle se registered hai' : 'Server error' });
  }
});
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const u = typeof email === 'string' && await User.findOne({ email: email.trim().toLowerCase() });
  if (!u || typeof password !== 'string' || !(await bcrypt.compare(password, u.password)))
    return res.status(401).json({ error: 'Email ya password galat hai' });
  res.json(session(u));
});
app.get('/users', auth, async (req, res) => {
  const users = await User.find({ _id: { $ne: req.userId } }, 'name about');
  res.json(users.map(u => ({ id: u.id, name: u.name, about: u.about })));
});
app.get('/groups', auth, async (req, res) => {
  res.json((await Group.find({ members: req.userId })).map(groupView));
});
app.post('/groups', auth, async (req, res) => {
  const { name, members } = req.body;
  if (typeof name !== 'string' || !name.trim() || !Array.isArray(members) || !members.length || !members.every(id => mongoose.isValidObjectId(id)))
    return res.status(400).json({ error: 'Group ka naam likho aur members chuno' });
  const g = await Group.create({ name: name.trim().slice(0, 50), admin: req.userId, members: [...new Set([req.userId, ...members])] });
  io.to(g.members).emit('group');
  res.json(groupView(g));
});
app.get('/me', auth, async (req, res) => {
  const u = await User.findById(req.userId, 'name email about');
  res.json({ name: u.name, email: u.email, about: u.about });
});
app.post('/profile', auth, async (req, res) => {
  const { name, about } = req.body;
  if (typeof name !== 'string' || !name.trim() || typeof about !== 'string')
    return res.status(400).json({ error: 'Name likhna zaroori hai' });
  const u = await User.findByIdAndUpdate(req.userId, { name: name.trim().slice(0, 50), about: about.trim().slice(0, 150) }, { new: true });
  io.emit('profile');
  res.json({ id: u.id, name: u.name });
});
app.post('/password', auth, async (req, res) => {
  const { current, next } = req.body;
  const u = await User.findById(req.userId);
  if (typeof current !== 'string' || !(await bcrypt.compare(current, u.password)))
    return res.status(400).json({ error: 'Purana password galat hai' });
  if (typeof next !== 'string' || next.length < 8)
    return res.status(400).json({ error: 'Naya password kam se kam 8 characters ka ho' });
  u.password = await bcrypt.hash(next, 10);
  await u.save();
  res.json({ ok: true });
});
app.post('/key', auth, async (req, res) => {
  if (typeof req.body.key !== 'string' || req.body.key.length > 1000) return res.status(400).json({ error: 'Galat key' });
  await User.findByIdAndUpdate(req.userId, { publicKey: req.body.key });
  res.json({ ok: true });
});
app.get('/key/:id', auth, async (req, res) => {
  const u = mongoose.isValidObjectId(req.params.id) && await User.findById(req.params.id, 'publicKey');
  res.json({ key: u?.publicKey || null });
});
app.post('/groups/:id/members', auth, async (req, res) => {
  const g = await memberGroup(req.params.id, req.userId);
  if (!g) return res.status(403).json({ error: 'Aap is group mein nahi ho' });
  const admin = g.admin || g.members[0], { add, remove } = req.body, old = [...g.members];
  if (typeof add === 'string' && mongoose.isValidObjectId(add)) {
    if (admin !== req.userId) return res.status(403).json({ error: 'Sirf admin member add kar sakta hai' });
    if (!g.members.includes(add)) g.members.push(add);
  } else if (typeof remove === 'string') {
    if (remove !== req.userId && admin !== req.userId) return res.status(403).json({ error: 'Sirf admin member hata sakta hai' });
    if (remove === admin) return res.status(400).json({ error: 'Admin group nahi chhod sakta' });
    g.members = g.members.filter(m => m !== remove);
  } else return res.status(400).json({ error: 'Galat request' });
  g.admin = admin;
  await g.save();
  io.to([...new Set([...old, ...g.members])]).emit('group');
  res.json(groupView(g));
});
app.get('/tasks/:group', auth, async (req, res) => {
  if (!await memberGroup(req.params.group, req.userId)) return res.status(403).json({ error: 'Aap is group mein nahi ho' });
  res.json(await Task.find({ group: req.params.group }).sort({ done: 1, createdAt: -1 }).limit(100));
});
app.post('/tasks', auth, async (req, res) => {
  const { group, text, assignee, due } = req.body;
  const g = await memberGroup(group, req.userId);
  if (!g || typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'Task likhna zaroori hai' });
  await Task.create({ group, text: text.trim().slice(0, 200), assignee: g.members.includes(assignee) ? assignee : '', due: typeof due === 'string' ? due.slice(0, 10) : '', by: req.userId });
  io.to(g.members).emit('tasks', group);
  res.json({ ok: true });
});
app.post('/tasks/:id/toggle', auth, async (req, res) => {
  const t = mongoose.isValidObjectId(req.params.id) && await Task.findById(req.params.id);
  const g = t && await memberGroup(t.group, req.userId);
  if (!g) return res.status(403).json({ error: 'Task nahi mila' });
  t.done = !t.done;
  await t.save();
  io.to(g.members).emit('tasks', t.group);
  res.json({ ok: true });
});
app.get('/summary', auth, async (req, res) => {
  const me = req.userId;
  const ids = (await Group.find({ members: me })).map(g => g.id);
  const list = await Message.find({ $or: [{ from: me }, { to: me }, { to: { $in: ids } }] }).sort({ createdAt: -1 }).limit(500);
  const out = {};
  for (const m of list) {
    const key = m.to === me ? m.from : m.to;
    out[key] ??= { last: m.secret ? '🔒 Secret message' : m.text || (m.file?.url ? '📎 File' : ''), unread: 0 };
    if (m.to === me && !m.seen) out[key].unread++;
  }
  res.json(out);
});
app.get('/messages/:peer', auth, async (req, res) => {
  const me = req.userId, peer = req.params.peer;
  const g = await findGroup(peer);
  if (g && !g.members.includes(me)) return res.status(403).json({ error: 'Aap is group mein nahi ho' });
  const filter = g ? { to: peer } : { $or: [{ from: me, to: peer }, { from: peer, to: me }] };
  const { q, before } = req.query;
  if (typeof before === 'string' && !isNaN(Date.parse(before))) filter.createdAt = { $lt: new Date(before) };
  if (typeof q === 'string' && q.trim())
    filter.text = { $regex: q.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const list = await Message.find(filter).sort({ createdAt: -1 }).limit(30);
  res.json(list.reverse());
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_URL } });
io.use((s, next) => {
  try { s.userId = jwt.verify(s.handshake.auth.token, JWT_SECRET).id; next(); }
  catch { next(new Error('unauthorized')); }
});
const online = new Map(); // userId -> khule tabs
const sendOnline = () => io.emit('online', [...online.keys()]);

io.on('connection', s => {
  const me = s.userId;
  s.join(me);
  online.set(me, (online.get(me) || 0) + 1);
  sendOnline();

  s.on('message', async (data, ack) => {
    const { to, text = '', file, secret } = data || {};
    const validFile = typeof file?.url === 'string' && file.url.startsWith('https://res.cloudinary.com/');
    if (!mongoose.isValidObjectId(to) || typeof text !== 'string' || (!text.trim() && !validFile)) return;
    try {
      const g = await findGroup(to);
      if (g && (!g.members.includes(me) || secret)) return ack?.({ ok: false });
      const m = await Message.create({ from: me, to, text: text.trim().slice(0, secret ? 12000 : 2000), secret: !!secret,
        file: validFile ? { url: file.url, name: String(file.name).slice(0, 100), kind: String(file.kind) } : undefined });
      io.to(g ? [...g.members] : [to, me]).emit('message', m);
      ack?.({ ok: true });
    } catch { ack?.({ ok: false }); }
  });
  // change: 'edit' | 'delete' | 'react'
  s.on('change', async data => {
    const { id, type, value } = data || {};
    if (!mongoose.isValidObjectId(id)) return;
    try {
      const m = await Message.findById(id);
      if (!m || m.deleted) return;
      const g = await findGroup(m.to);
      if (g ? !g.members.includes(me) : ![m.from, m.to].includes(me)) return;
      if (type === 'react' && ['👍', '❤️', '😂'].includes(value)) {
        m.reactions.get(me) === value ? m.reactions.delete(me) : m.reactions.set(me, value);
      } else if (type === 'edit' && m.from === me && !m.secret && typeof value === 'string' && value.trim()) {
        m.text = value.trim().slice(0, 2000); m.edited = true;
      } else if (type === 'delete' && m.from === me) {
        m.text = ''; m.file = undefined; m.deleted = true; m.reactions = {};
      } else return;
      await m.save();
      io.to(g ? [...g.members] : [m.from, m.to]).emit('update', m);
    } catch (e) { console.error(e.message); }
  });
  s.on('typing', data => mongoose.isValidObjectId(data?.to) && s.to(data.to).emit('typing', me));
  s.on('seen', async data => {
    if (!mongoose.isValidObjectId(data?.peer)) return;
    await Message.updateMany({ from: data.peer, to: me, seen: false }, { seen: true });
    s.to(data.peer).emit('seen', me);
  });
  s.on('disconnect', () => {
    online.set(me, online.get(me) - 1);
    if (!online.get(me)) online.delete(me);
    sendOnline();
  });
});

await mongoose.connect(MONGO_URI);
server.listen(PORT, () => console.log('Server chal raha hai, port ' + PORT));
