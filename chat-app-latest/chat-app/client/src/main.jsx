import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import './style.css';
import { myKeys, sharedKey, encrypt, decrypt } from './secret.js';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';
async function api(path, token, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

const Avatar = ({ name, on }) => <span className={'av' + (on ? ' on' : '')} aria-hidden="true">{name[0].toUpperCase()}</span>;

function Landing({ onLogin }) {
  const [mode, setMode] = useState(null);
  const [open, setOpen] = useState(null);
  if (mode) return <><nav><button className="plain" onClick={() => setMode(null)}>Back to home</button></nav><Auth onLogin={onLogin} start={mode === 'signup'} /></>;
  const features = [
    ['Real time chat', 'Messages arrive instantly, with typing, online status and seen.', 'Sign up, pick a user from the list and start typing.'],
    ['Groups', 'Create a group for your team or friends and let the admin manage members.', 'Click New group, name it and tick the members.'],
    ['Task board', 'Turn any group message into a task with an assignee and a deadline.', 'In a group, click the ⋯ on a message and choose Task.'],
    ['Files and photos', 'Send photos and documents straight from the chat.', 'Click the 📎 button next to the message box.'],
    ['Secret chat', 'Encrypted one-to-one messages that the server cannot read.', 'In a one-to-one chat, click 🔓 to switch to 🔒 Secret.'],
    ['Edit, delete and reactions', 'Fix a mistake, remove a message or reply with an emoji.', 'Click ⋯ on any message to react, edit or delete.'],
  ];
  return (
    <div className="home">
      <nav><b className="grow">Chat App</b><a href="#features">Features</a><a href="#how">How it works</a><a href="#tech">Tech</a><button className="plain" onClick={() => setMode('login')}>Log in</button><button onClick={() => setMode('signup')}>Sign up</button></nav>
      <section className="hero">
        <div>
          <h1>Chat and work. <span>In one place.</span></h1>
          <p>Talk with your team and create tasks right from the chat, so decisions never get lost.</p>
          <button onClick={() => setMode('signup')}>Get started for free</button>
        </div>
        <div className="preview" aria-hidden="true">
          <div className="msg">The demo is on Friday. Who is doing what?</div>
          <div className="msg me">I will deploy the backend</div>
          <div className="msg">Task: UI testing, Aman, Thursday</div>
          <div className="msg me">Done! 👍</div>
        </div>
      </section>
      <section id="features"><h2 className="title">What you get</h2>
        <div className="features">{features.map(([t, d, how]) => (
          <button key={t} type="button" className="card" aria-expanded={open === t} onClick={() => setOpen(open === t ? null : t)}>
            <h3>{t}</h3><p>{d}</p>{open === t && <p className="how">{how}</p>}
          </button>))}</div></section>
      <section id="how"><h2 className="title">How it works</h2>
        <div className="features steps">
          <div><h3>1. Create an account</h3><p>Sign up free with your email and a password.</p></div>
          <div><h3>2. Pick a chat or group</h3><p>Message someone or create a team group.</p></div>
          <div><h3>3. Share the work</h3><p>Create tasks from messages and tick them off when done.</p></div>
        </div></section>
      <section id="tech" className="chips"><b>Built with</b>{['React', 'Node.js', 'Express', 'Socket.io', 'MongoDB', 'JWT', 'Cloudinary', 'Web Crypto'].map(x => <span key={x}>{x}</span>)}</section>
      <section className="cta"><h2 className="title">Ready to try it?</h2><button onClick={() => setMode('signup')}>Create free account</button></section>
      <footer>Made by Richa Yadav</footer>
    </div>
  );
}

function Auth({ onLogin, start }) {
  const [signup, setSignup] = useState(start);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try { onLogin(await api(signup ? '/signup' : '/login', null, Object.fromEntries(new FormData(e.target)))); }
    catch (err) { setError(err.message); }
  }
  return (
    <form className="auth" onSubmit={submit}>
      <h1>{signup ? 'Sign up' : 'Log in'}</h1>
      {signup && <input name="name" placeholder="Name" required />}
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" minLength={8} required />
      {error && <p role="alert">{error}</p>}
      <button>{signup ? 'Sign up' : 'Log in'}</button>
      <button type="button" className="plain" onClick={() => { setSignup(!signup); setError(''); }}>
        {signup ? 'Already have an account? Log in' : 'Create a new account'}
      </button>
    </form>
  );
}

function SecretText({ aes, value }) {
  const [text, setText] = useState('🔒');
  useEffect(() => {
    if (aes) decrypt(aes, value).then(setText).catch(() => setText('🔒 This message cannot be opened in this browser'));
  }, [aes, value]);
  return <span>🔒 {text === '🔒' ? '' : text}</span>;
}

function Settings({ token, onSaved, onClose }) {
  const [me, setMe] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => { api('/me', token).then(setMe).catch(e => setNote(e.message)); }, []);
  async function save(e, path, done) {
    e.preventDefault();
    const form = e.target;
    try {
      const data = await api(path, token, Object.fromEntries(new FormData(form)));
      if (path === '/profile') onSaved(data); else form.reset();
      setNote(done);
    } catch (err) { setNote(err.message); }
  }
  return (
    <div className="settings">
      <button type="button" className="plain" onClick={onClose}>Back to chats</button>
      {note && <p role="status">{note}</p>}
      {me && <form className="group" onSubmit={e => save(e, '/profile', 'Profile saved')}>
        <h1>Profile</h1><small>{me.email}</small>
        <input name="name" aria-label="Name" defaultValue={me.name} maxLength={50} required />
        <input name="about" aria-label="About" placeholder="About" defaultValue={me.about} maxLength={150} />
        <button>Save profile</button>
      </form>}
      <form className="group" onSubmit={e => save(e, '/password', 'Password changed')}>
        <h1>Password</h1>
        <input name="current" type="password" placeholder="Current password" aria-label="Current password" required />
        <input name="next" type="password" placeholder="New password" aria-label="New password" minLength={8} required />
        <button>Change password</button>
      </form>
    </div>
  );
}

function GroupPanel({ token, peer, user, users, panel, setPanel, draft, setDraft, socket }) {
  const [tasks, setTasks] = useState([]);
  const [note, setNote] = useState('');
  const all = [{ id: user.id, name: user.name }, ...users];
  const nameOf = id => all.find(u => u.id === id)?.name || 'User';
  const isAdmin = peer.admin === user.id;
  const load = () => api('/tasks/' + peer.id, token).then(setTasks).catch(e => setNote(e.message));
  useEffect(() => {
    load();
    const s = socket.current, on = id => id === peer.id && load();
    s?.on('tasks', on);
    return () => s?.off('tasks', on);
  }, [peer.id]);
  const call = async (path, body) => { try { await api(path, token, body); setNote(''); } catch (e) { setNote(e.message); } };
  async function addTask(e) {
    e.preventDefault();
    const f = e.target, d = Object.fromEntries(new FormData(f));
    await call('/tasks', { group: peer.id, ...d });
    f.reset(); setDraft('');
  }
  return (
    <aside className="panel">
      <header><b className="grow">{peer.name}</b><button className="plain" onClick={() => setPanel(null)}>Close</button></header>
      <div className="tabs">
        <button className={panel === 'tasks' ? '' : 'plain'} onClick={() => setPanel('tasks')}>Tasks</button>
        <button className={panel === 'info' ? '' : 'plain'} onClick={() => setPanel('info')}>Members</button>
      </div>
      {note && <p role="alert">{note}</p>}
      {panel === 'tasks' ? <>
        <form className="group" onSubmit={addTask}>
          <input name="text" key={draft} defaultValue={draft} placeholder="New task" aria-label="New task" maxLength={200} required />
          <select name="assignee" aria-label="Assign to">{peer.members.map(id => <option key={id} value={id}>{nameOf(id)}</option>)}</select>
          <input name="due" type="date" aria-label="Deadline" />
          <button>Add task</button>
        </form>
        {tasks.length === 0 && <p>No tasks yet. You can also create one from the ⋯ menu on a message.</p>}
        {tasks.map(t => (
          <label key={t._id} className={'task' + (t.done ? ' done' : '')}>
            <input type="checkbox" checked={t.done} onChange={() => call('/tasks/' + t._id + '/toggle', {})} />
            <span><b>{t.text}</b><small>{t.assignee ? nameOf(t.assignee) : 'Everyone'}{t.due ? ' · ' + t.due : ''}</small></span>
          </label>
        ))}
      </> : <>
        {peer.members.map(id => (
          <div key={id} className="task"><Avatar name={nameOf(id)} /><span className="grow"><b>{nameOf(id)}</b><small>{id === peer.admin ? 'Admin' : 'Member'}</small></span>
            {id !== peer.admin && (isAdmin || id === user.id) && <button className="plain" onClick={() => call(`/groups/${peer.id}/members`, { remove: id })}>{id === user.id ? 'Leave' : 'Remove'}</button>}
          </div>
        ))}
        {isAdmin && <form className="group" onSubmit={e => { e.preventDefault(); call(`/groups/${peer.id}/members`, { add: new FormData(e.target).get('add') }); }}>
          <select name="add" aria-label="Choose a member">{users.filter(u => !peer.members.includes(u.id)).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <button>Add member</button>
        </form>}
      </>}
    </aside>
  );
}

function Chat({ token, user, onLogout, onLogin }) {
  const [settings, setSettings] = useState(false);
  const [users, setUsers] = useState([]);
  const [peer, setPeer] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({});
  const [active, setActive] = useState(null);
  const [editing, setEditing] = useState(null);
  const [more, setMore] = useState(false);
  const [found, setFound] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [secret, setSecret] = useState(false);
  const [panel, setPanel] = useState(null);
  const [draft, setDraft] = useState('');
  const [aes, setAes] = useState(null);
  const keys = useRef(null);
  const socket = useRef(null), peerRef = useRef(null), timer = useRef(null);
  const loadUsers = () => api('/users', token).then(setUsers).catch(onLogout);

  const loadGroups = () => api('/groups', token).then(list => {
    setGroups(list);
    const cur = peerRef.current;
    if (!cur?.group) return;
    const fresh = list.find(g => g.id === cur.id);
    if (fresh) { peerRef.current = fresh; setPeer(fresh); } else { peerRef.current = null; setPeer(null); setPanel(null); }
  }).catch(onLogout);
  async function createGroup(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const g = await api('/groups', token, { name: f.get('name'), members: f.getAll('members') });
      setCreating(false); setError(''); loadGroups(); open(g);
    } catch (err) { setError(err.message); }
  }

  useEffect(() => {
    const s = io(API, { auth: { token } });
    socket.current = s;
    loadUsers(); loadGroups();
    keys.current = myKeys(user.id);
    keys.current.then(k => api('/key', token, { key: k.publicKey })).catch(console.error);
    api('/summary', token).then(setSummary).catch(onLogout);
    s.on('group', loadGroups);
    s.on('profile', loadUsers);
    s.on('online', ids => { setOnline(ids); loadUsers(); });
    s.on('message', m => {
      const p = peerRef.current?.id;
      const key = m.to === user.id ? m.from : m.to;
      setSummary(all => ({ ...all, [key]: { last: m.secret ? '🔒 Secret message' : m.text || '📎 File', unread: key === p || m.from === user.id ? 0 : (all[key]?.unread || 0) + 1 } }));
      const isGroup = peerRef.current?.group;
      const mine = isGroup ? m.to === p : (m.from === p && m.to === user.id) || (m.from === user.id && m.to === p);
      if (!mine) return;
      setMsgs(list => [...list, m]);
      if (!isGroup && m.from === p) { setTyping(false); s.emit('seen', { peer: p }); }
    });
    s.on('update', m => {
      setMsgs(list => list.map(x => x._id === m._id ? m : x));
      setFound(list => list && list.map(x => x._id === m._id ? m : x));
      api('/summary', token).then(fresh => setSummary(all => Object.fromEntries(
        Object.entries(fresh).map(([k, v]) => [k, { ...v, unread: all[k]?.unread ?? v.unread }])))).catch(() => {});
    });
    s.on('typing', from => {
      if (from !== peerRef.current?.id) return;
      setTyping(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setTyping(false), 1500);
    });
    s.on('seen', by => by === peerRef.current?.id && setMsgs(list => list.map(m => m.to === by ? { ...m, seen: true } : m)));
    return () => s.disconnect();
  }, [token]);

  async function open(p) {
    peerRef.current = p;
    setPeer(p); setMsgs([]); setTyping(false); setActive(null); setEditing(null); setText(''); setFound(null); setMore(false); setSecret(false); setAes(null); setPanel(null);
    if (!p.group) api('/key/' + p.id, token).then(async ({ key }) => {
      if (!key) return;
      const shared = await sharedKey((await keys.current).privateKey, key);
      if (peerRef.current?.id === p.id) setAes(shared);
    }).catch(console.error);
    setSummary(all => ({ ...all, [p.id]: { ...all[p.id], unread: 0 } }));
    const history = await api('/messages/' + p.id, token);
    if (peerRef.current.id !== p.id) return;
    setMsgs(history); setMore(history.length === 30);
    if (!p.group) socket.current.emit('seen', { peer: p.id });
  }
  async function older() {
    const id = peer.id;
    const list = await api(`/messages/${id}?before=${msgs[0].createdAt}`, token);
    if (peerRef.current?.id !== id) return;
    setMsgs(now => [...list.filter(m => !now.some(x => x._id === m._id)), ...now]);
    setMore(list.length === 30);
  }
  async function search(e) {
    e.preventDefault();
    const id = peer.id, q = new FormData(e.target).get('q').trim();
    if (!q) return setFound(null);
    const list = await api(`/messages/${id}?q=${encodeURIComponent(q)}`, token);
    if (peerRef.current?.id === id) setFound(list);
  }
  async function upload(e) {
    const input = e.target, f = input.files[0], to = peer.id;
    if (!f) return;
    input.value = '';
    if (f.size > 10 * 1024 * 1024) return alert('File must be smaller than 10 MB');
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', f);
      body.append('upload_preset', import.meta.env.VITE_CLOUDINARY_PRESET);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${import.meta.env.VITE_CLOUDINARY_CLOUD}/auto/upload`, { method: 'POST', body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message);
      socket.current.emit('message', { to, file: { url: data.secure_url, name: f.name, kind: f.type } });
    } catch (err) { alert('Upload failed: ' + err.message); }
    finally { setUploading(false); }
  }
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    if (editing) socket.current.emit('change', { id: editing, type: 'edit', value: text });
    else if (secret) socket.current.emit('message', { to: peer.id, secret: true, text: await encrypt(aes, text.trim()) });
    else socket.current.emit('message', { to: peer.id, text });
    setEditing(null);
    setText('');
  }

  const change = (id, type, value) => { socket.current.emit('change', { id, type, value }); setActive(null); };

  return (
    <div className={'app' + (peer ? ' open' : '') + (panel ? ' panel-open' : '')}>
      <aside>
        {settings ? <Settings token={token} onClose={() => setSettings(false)} onSaved={u => onLogin({ token, user: u })} /> : <>
        <header><Avatar name={user.name} /><b className="grow">{user.name}</b><button className="plain" onClick={() => setSettings(true)}>Settings</button><button className="plain" onClick={onLogout}>Log out</button></header>
        <h1>Chats</h1>
        <input type="search" placeholder="Search" aria-label="Search users" value={query} onChange={e => setQuery(e.target.value)} />
        <button onClick={() => setCreating(!creating)}>{creating ? 'Cancel' : 'New group'}</button>
        {creating && <form className="group" onSubmit={createGroup}>
          <input name="name" placeholder="Group name" aria-label="Group name" maxLength={50} required />
          {users.map(u => <label key={u.id}><input type="checkbox" name="members" value={u.id} /> {u.name}</label>)}
          {error && <p role="alert">{error}</p>}
          <button>Create group</button>
        </form>}
        {groups.filter(g => g.name.toLowerCase().includes(query.toLowerCase())).map(g => (
          <button key={g.id} className={'row' + (peer?.id === g.id ? ' active' : '')} onClick={() => open(g)}>
            <Avatar name={g.name} /><span className="info"><b>{g.name}</b><small>{summary[g.id]?.last || 'Group'}</small></span>
            {summary[g.id]?.unread > 0 && <span className="badge">{summary[g.id].unread}</span>}
          </button>
        ))}
        {users.length === 0 && <p>No other users yet. Sign up in another browser to start chatting.</p>}
        {users.filter(u => u.name.toLowerCase().includes(query.toLowerCase())).map(u => (
          <button key={u.id} className={'row' + (peer?.id === u.id ? ' active' : '')} onClick={() => open(u)}>
            <Avatar name={u.name} on={online.includes(u.id)} />
            <span className="info"><b>{u.name}</b><small>{summary[u.id]?.last || (online.includes(u.id) ? 'Online' : 'Offline')}</small></span>
            {summary[u.id]?.unread > 0 && <span className="badge">{summary[u.id].unread}</span>}
          </button>
        ))}
        </>}
      </aside>
      <main>
        {!peer ? <p className="empty">Select a chat to start messaging.</p> : <>
          <header>
            <button className="back" onClick={() => { peerRef.current = null; setPeer(null); }}>Back</button>
            <Avatar name={peer.name} on={!peer.group && online.includes(peer.id)} />
            <span className="grow"><b>{peer.name}</b><small>{peer.group ? 'Group' : typing ? 'typing...' : online.includes(peer.id) ? 'Online' : 'Offline'}{!peer.group && users.find(u => u.id === peer.id)?.about ? ', ' + users.find(u => u.id === peer.id).about : ''}</small></span>
            {peer.group && <button type="button" className="plain" onClick={() => setPanel(panel ? null : 'tasks')}>Tasks and members</button>}
          </header>
          <form className="find" key={peer.id} onSubmit={search}>
            <input name="q" type="search" placeholder="Search in this chat" aria-label="Search in this chat" onChange={e => !e.target.value && setFound(null)} />
            <button>Search</button>
          </form>
          <div className="msgs">
            {found?.length === 0 && <p>No messages found.</p>}
            {[...(found ?? msgs)].reverse().map(m => (
              <div key={m._id} className={m.from === user.id ? 'msg me' : 'msg'}>
                {peer.group && m.from !== user.id && <b><small>{users.find(u => u.id === m.from)?.name}</small></b>}
                {m.deleted ? <i>This message was deleted</i> : m.secret ? <SecretText aes={aes} value={m.text} /> : m.text}
                {m.file?.url && (m.file.kind?.startsWith('image/')
                  ? <a href={m.file.url} target="_blank" rel="noreferrer"><img src={m.file.url} alt={m.file.name} /></a>
                  : <a href={m.file.url} target="_blank" rel="noreferrer">📎 {m.file.name}</a>)}
                {Object.keys(m.reactions || {}).length > 0 && <span className="reacts">{Object.values(m.reactions).join(' ')}</span>}
                {!m.deleted && <button type="button" className="more" aria-label="Message options" onClick={() => setActive(active === m._id ? null : m._id)}>⋯</button>}
                {active === m._id && !m.deleted && <div className="actions">
                  {['👍', '❤️', '😂'].map(x => <button type="button" key={x} onClick={() => change(m._id, 'react', x)}>{x}</button>)}
                  {peer.group && <button type="button" onClick={() => { setDraft(m.text); setPanel('tasks'); setActive(null); }}>Task</button>}
                  {m.from === user.id && <>
                    {!m.secret && <button type="button" onClick={() => { setEditing(m._id); setText(m.text); setActive(null); }}>Edit</button>}
                    <button type="button" onClick={() => window.confirm('Delete this message?') && change(m._id, 'delete')}>Delete</button>
                  </>}
                </div>}
                <small>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{m.edited && !m.deleted ? ', edited' : ''}{m.from === user.id && m.seen ? ', seen' : ''}</small>
              </div>
            ))}
            {!found && more && <button type="button" className="plain" onClick={older}>Load older messages</button>}
          </div>
          <form onSubmit={send}>
            {!peer.group && <button type="button" className={secret ? '' : 'plain'} aria-pressed={secret} disabled={!aes || !!editing} onClick={() => setSecret(!secret)}>{secret ? '🔒 Secret' : '🔓'}</button>}
            {!secret && <label className="attach">{uploading ? '...' : '📎'}<input type="file" aria-label="Send a file" onChange={upload} disabled={uploading} /></label>}
            <input value={text} maxLength={2000} placeholder="Type a message..." aria-label="Message"
              onChange={e => { setText(e.target.value); if (!peer.group) socket.current.emit('typing', { to: peer.id }); }} />
            <button>{editing ? 'Save' : 'Send'}</button>
            {editing && <button type="button" className="plain" onClick={() => { setEditing(null); setText(''); }}>Cancel</button>}
          </form>
        </>}
      </main>
      {panel && peer?.group && <GroupPanel {...{ token, peer, user, users, panel, setPanel, draft, setDraft, socket }} />}
    </div>
  );
}

function App() {
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem('auth') || 'null'));
  const login = data => { localStorage.setItem('auth', JSON.stringify(data)); setAuth(data); };
  const logout = () => { localStorage.removeItem('auth'); setAuth(null); };
  return auth ? <Chat {...auth} onLogout={logout} onLogin={login} /> : <Landing onLogin={login} />;
}
createRoot(document.getElementById('root')).render(<App />);
