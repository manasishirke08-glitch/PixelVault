// AES-256-GCM with a PBKDF2-SHA256 key
const PVCrypto = (() => {
  const ITER = 600000, enc = new TextEncoder();
  async function key(pw, salt, use) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:ITER}, base, {name:'AES-GCM', length:256}, false, [use]);
  }
  // Payload: "PXVT" | version 1 | salt 16 | nonce 12 | length 4 | ciphertext+tag
  async function seal(message, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const data = enc.encode(message), head = new Uint8Array(37);
    head.set(enc.encode('PXVT')); head[4] = 1; head.set(salt,5); head.set(iv,21);
    new DataView(head.buffer).setUint32(33, data.length + 16);
    const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:head}, await key(pw,salt,'encrypt'), data));
    const out = new Uint8Array(37 + ct.length); out.set(head); out.set(ct,37); return out;
  }
  async function open(p, pw) {
    const k = await key(pw, p.slice(5,21), 'decrypt');
    try {
      return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:p.slice(21,33), additionalData:p.slice(0,37)}, k, p.slice(37)));
    } catch { throw new Error('Wrong password, or the hidden data was altered.'); }
  }
  return {seal, open, ITER};
})();
