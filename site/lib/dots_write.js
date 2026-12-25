// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The points drawn on a ground without a finer file, in the layout that lib/dots.js reads. Used for the package of a ground made from video.
export async function writeDots({ n, p, near, v }) { // every point stops all rays, as on the page; a cube with several points gets its brick listed again
  const head = [], body = []; for (const [i, size] of v.entries()) {
    const at = new Map(); for (let k = 0; k < n; k++) { if (near[k] !== 1 - i) continue; const q = [0, 1, 2].map(a => Math.floor(p[3 * k + a] / size + 1e-6)), b = q.map(c => c >> 2), key = b.join(), bit = (q[2] & 3) << 4 | (q[1] & 3) << 2 | q[0] & 3, f = q.map((c, a) => Math.min(15, Math.max(0, Math.floor((p[3 * k + a] / size - c) * 16)))); const o = at.get(key) || []; at.set(key, o); let e = o.find(e => !e.w.has(bit)); if (!e) o.push(e = { b, w: new Map() }); e.w.set(bit, 15 << 12 | f[2] << 8 | f[1] << 4 | f[0]); }
    const L = [...at.values()].flat(), m = L.reduce((s, o) => s + o.w.size, 0), B = new Int16Array(3 * L.length), M = new Uint8Array(8 * L.length), W = new Uint16Array(m); let w = 0; L.forEach((o, j) => { B.set(o.b, 3 * j); for (const bit of [...o.w.keys()].sort((a, b) => a - b)) { M[8 * j + (bit >> 3)] |= 1 << (bit & 7); W[w++] = o.w.get(bit); } }); head.push(L.length, m, Math.round(size * 1000)); body.push(B, M, W);
  }
  return new Uint8Array(await new Response(new Blob(['DOT1', Uint32Array.from(head), ...body]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
