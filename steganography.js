// 1 bit in the lowest bit of each R, G, B value; alpha is skipped
const PVStego = (() => {
  const capacity = (w,h) => Math.floor(w*h*3/8);
  const at = i => Math.floor(i/3)*4 + i%3;
  function embed(rgba, bytes) {
    if (bytes.length > Math.floor(rgba.length/4*3/8)) throw new Error('Message is too large for this image. Use a bigger image or a shorter message.');
    const out = new Uint8ClampedArray(rgba);
    for (let i=0; i<bytes.length*8; i++) out[at(i)] = (out[at(i)] & 254) | ((bytes[i>>3] >> (7-i%8)) & 1);
    return out;
  }
  function read(rgba, n) {
    const b = new Uint8Array(n);
    for (let i=0; i<n*8; i++) b[i>>3] |= (rgba[at(i)] & 1) << (7-i%8);
    return b;
  }
  function extract(rgba) {
    const max = Math.floor(rgba.length/4*3/8);
    if (max < 53 || String.fromCharCode(...read(rgba,4)) !== 'PXVT') throw new Error('No PixelVault message found in this image.');
    const head = read(rgba,37), len = new DataView(head.buffer).getUint32(33);
    if (head[4] !== 1 || len < 16 || len > max-37) throw new Error('The hidden data is corrupted.');
    return read(rgba, 37+len);
  }
  return {capacity, embed, extract};
})();
