// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Plain zip writer (no compression), works in the browser, node and Workers.
import { T as say } from './lang.js';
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
const MAX_ZIP_ENTRIES = 5000, MAX_ZIP_ENTRY_BYTES = 128 * 1024 * 1024, MAX_ZIP_TOTAL_BYTES = 256 * 1024 * 1024; // a robot repository taken whole from GitHub holds a few thousand files
const tooMany = n => new Error(say(`File zip có ${n} file, trang chỉ mở được tới ${MAX_ZIP_ENTRIES}. Nén lại riêng thư mục cần dùng.`, `This zip holds ${n} files and the page opens at most ${MAX_ZIP_ENTRIES}. Zip only the folder you need.`));
const tooBig = () => new Error(say('File zip bung ra quá lớn. Trang mở được tới 256 MB, mỗi file tới 128 MB. Nén lại riêng thư mục cần dùng.', 'This zip unpacks to more than the page can open: 256 MB in all, 128 MB for one file. Zip only the folder you need.'));
/** The files inside a zip: { path: Uint8Array }, or null when it is damaged. Throws, with the reason, when it is too big. Only stored and deflated entries, which is all PyTorch, Stable-Baselines3 and file managers write. */
export async function unzip(buf) {
  const u = new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength), out = Object.create(null);
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  let n = v.getUint16(e + 10, true), o = v.getUint32(e + 16, true);
  if (o === 0xffffffff || n === 0xffff) {
    const l = e - 20;
    if (l < 0 || v.getUint32(l, true) !== 0x07064b50) return null;
    const z = Number(v.getBigUint64(l + 8, true));
    if (!Number.isSafeInteger(z) || z < 0 || z + 56 > u.length || v.getUint32(z, true) !== 0x06064b50) return null;
    n = Number(v.getBigUint64(z + 32, true));
    o = Number(v.getBigUint64(z + 48, true));
  }
  if (!Number.isSafeInteger(n) || n < 0 || n * 46 > u.length || !Number.isSafeInteger(o) || o < 0 || o > u.length) return null;
  if (n > MAX_ZIP_ENTRIES) throw tooMany(n);
  const dec = new TextDecoder();
  let total = 0;
  for (; n > 0 && o + 46 <= u.length && v.getUint32(o, true) === 0x02014b50; n--) {
    const how = v.getUint16(o + 10, true), ln = v.getUint16(o + 28, true), lx = v.getUint16(o + 30, true), lc = v.getUint16(o + 32, true);
    if (o + 46 + ln + lx + lc > u.length) return null;
    const name = dec.decode(u.subarray(o + 46, o + 46 + ln));
    let size = v.getUint32(o + 20, true), full = v.getUint32(o + 24, true), at = v.getUint32(o + 42, true);
    for (let x = o + 46 + ln, end = x + lx; x + 4 <= end;) {
      const id = v.getUint16(x, true), len = v.getUint16(x + 2, true);
      if (x + 4 + len > end) return null;
      if (id === 1) {
        let q = x + 4;
        if (full === 0xffffffff) { if (q + 8 > x + 4 + len) return null; full = Number(v.getBigUint64(q, true)); q += 8; }
        if (size === 0xffffffff) { if (q + 8 > x + 4 + len) return null; size = Number(v.getBigUint64(q, true)); q += 8; }
        if (at === 0xffffffff) { if (q + 8 > x + 4 + len) return null; at = Number(v.getBigUint64(q, true)); }
      }
      x += 4 + len;
    }
    o += 46 + ln + lx + lc;
    if (name.includes('\0')) return null;
    const clean = name.replace(/\\/g, '/').replace(/^\/+/, '');
    if (clean.split('/').includes('..')) return null;
    if (!clean || clean.endsWith('/')) continue;
    if (!Number.isSafeInteger(at) || at < 0 || at + 30 > u.length || v.getUint32(at, true) !== 0x04034b50) return null;
    const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    if (!Number.isSafeInteger(size) || size < 0 || !Number.isSafeInteger(full) || full < 0 || s < 0 || s + size > u.length) return null;
    if (full > MAX_ZIP_ENTRY_BYTES) throw tooBig();
    const raw = u.subarray(s, s + size);
    if (how === 0) {
      if (raw.byteLength > MAX_ZIP_ENTRY_BYTES || total + raw.byteLength > MAX_ZIP_TOTAL_BYTES) throw tooBig();
      total += raw.byteLength;
      out[clean] = raw;
    } else if (how === 8) {
      let rd = null, over = false;
      try {
        rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const chunks = [];
        let entryBytes = 0;
        for (;;) {
          const { done, value } = await rd.read();
          if (done) break;
          entryBytes += value.byteLength;
          if (entryBytes > MAX_ZIP_ENTRY_BYTES || total + entryBytes > MAX_ZIP_TOTAL_BYTES) {
            over = true;
            throw tooBig();
          }
          chunks.push(value);
        }
        const merged = new Uint8Array(entryBytes);
        let p = 0;
        for (const c of chunks) { merged.set(c, p); p += c.byteLength; }
        total += entryBytes;
        out[clean] = merged;
      } catch (e) {
        await rd?.cancel().catch(() => {});
        if (over) throw e;
        return null;
      }
    } else {
      return null;
    }
  }
  return out;
}
