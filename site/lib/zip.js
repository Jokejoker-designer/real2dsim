// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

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
/** The files inside a zip: { path: Uint8Array }. Only stored and deflated entries, which is all PyTorch, Stable-Baselines3 and file managers write. */
export async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = {}; let e = u.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) return null; let n = v.getUint16(e + 10, true), o = v.getUint32(e + 16, true); if (o === 0xffffffff || n === 0xffff) { const l = e - 20; if (l < 0 || v.getUint32(l, true) !== 0x07064b50) return null; const z = Number(v.getBigUint64(l + 8, true)); n = Number(v.getBigUint64(z + 32, true)); o = Number(v.getBigUint64(z + 48, true)); } const dec = new TextDecoder();
  for (; n > 0 && o + 46 <= u.length && v.getUint32(o, true) === 0x02014b50; n--) { const how = v.getUint16(o + 10, true), ln = v.getUint16(o + 28, true), lx = v.getUint16(o + 30, true), lc = v.getUint16(o + 32, true), name = dec.decode(u.subarray(o + 46, o + 46 + ln)); let size = v.getUint32(o + 20, true), full = v.getUint32(o + 24, true), at = v.getUint32(o + 42, true); for (let x = o + 46 + ln, end = x + lx; x + 4 <= end;) { const id = v.getUint16(x, true), len = v.getUint16(x + 2, true); if (id === 1) { let q = x + 4; if (full === 0xffffffff) { full = Number(v.getBigUint64(q, true)); q += 8; } if (size === 0xffffffff) { size = Number(v.getBigUint64(q, true)); q += 8; } if (at === 0xffffffff) at = Number(v.getBigUint64(q, true)); } x += 4 + len; } o += 46 + ln + lx + lc; if (name.endsWith('/')) continue;
    const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(s, s + size); if (how === 0) out[name] = raw; else if (how === 8) out[name] = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
  return out;
}
