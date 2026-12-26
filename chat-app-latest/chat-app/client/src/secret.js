const curve = { name: 'ECDH', namedCurve: 'P-256' };
const wait = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });

async function store(mode) {
  const open = indexedDB.open('chat-keys', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('keys');
  return (await wait(open)).transaction('keys', mode).objectStore('keys');
}
// private key is browser se bahar nahi nikalti
export async function myKeys(userId) {
  let pair = await wait((await store('readonly')).get(userId));
  if (!pair) {
    pair = await crypto.subtle.generateKey(curve, false, ['deriveKey']);
    await wait((await store('readwrite')).put(pair, userId));
  }
  return { privateKey: pair.privateKey, publicKey: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey)) };
}
export async function sharedKey(privateKey, peerPublic) {
  const pub = await crypto.subtle.importKey('jwk', JSON.parse(peerPublic), curve, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encrypt(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...iv, ...data));
}
export async function decrypt(key, value) {
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return new TextDecoder().decode(data);
}
