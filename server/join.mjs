// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Puts two zip files made by site/lib/zip.js into one without reading the second one's contents, so a download costs the server almost nothing.
const END = 22, le = u => new DataView(u.buffer, u.byteOffset, u.byteLength);
export const split = z => { const v = le(z), dir = v.getUint32(z.length - 6, true); return { body: z.subarray(0, dir), dir: z.subarray(dir, z.length - END), size: dir }; }; // -> files | list of files
export function join(first, second) { // second: a zip, or { body: stream, dir, size } -> stream
  const a = split(first), b = second.dir ? second : split(second), dir = b.dir.slice(), v = le(dir); let n = 0;
  for (let o = 0; o < dir.length; n++) { v.setUint32(o + 42, v.getUint32(o + 42, true) + a.size, true); o += 46 + v.getUint16(o + 28, true) + v.getUint16(o + 30, true) + v.getUint16(o + 32, true); }
  const end = new Uint8Array(END), e = le(end), k = n + le(first).getUint16(first.length - 12, true);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, k, true); e.setUint16(10, k, true); e.setUint32(12, a.dir.length + dir.length, true); e.setUint32(16, a.size + b.size, true);
  const { readable, writable } = new TransformStream(), put = async (...p) => { const w = writable.getWriter(); for (const x of p) await w.write(x); w.releaseLock(); };
  (async () => { await put(a.body); if (b.body instanceof Uint8Array) await put(b.body); else await b.body.pipeTo(writable, { preventClose: true }); await put(a.dir, dir, end); await writable.close(); })().catch(e => writable.abort(e).catch(() => {}));
  return readable;
}
