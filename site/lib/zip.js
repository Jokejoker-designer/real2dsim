// Plain zip writer (no compression), works in the browser, node and Workers.
const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = u => { let c = ~0; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) { // { path: string | Uint8Array }
  const parts = [], dir = [], enc = new TextEncoder(), D = new Date(), dt = ((D.getFullYear() - 1980) << 25 | (D.getMonth() + 1) << 21 | D.getDate() << 16 | D.getHours() << 11 | D.getMinutes() << 5) >>> 0; let off = 0;
  for (const [name, v] of Object.entries(files)) {
    const n = enc.encode(name), d = typeof v === 'string' ? enc.encode(v) : v, c = crc(d), h = new DataView(new ArrayBuffer(30)), e = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(10, dt, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true); parts.push(new Uint8Array(h.buffer), n, d);
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint32(12, dt, true); e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true); dir.push(new Uint8Array(e.buffer), n); off += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, d) => s + d.length, 0), z = new DataView(new ArrayBuffer(22)), k = Object.keys(files).length; z.setUint32(0, 0x06054b50, true); z.setUint16(8, k, true); z.setUint16(10, k, true); z.setUint32(12, size, true); z.setUint32(16, off, true);
  const out = new Uint8Array(off + size + 22); let o = 0; for (const p of [...parts, ...dir, new Uint8Array(z.buffer)]) { out.set(p, o); o += p.length; } return out;
}
