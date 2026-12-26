// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The shape of a 3D model file (.glb), for the rays of the sensors: triangles only, no colours. The same moves as three.js makes to draw it, so a ray hits what the page shows.
import { Mesh, crate } from './rays.js';

const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, KIND = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 4294967295], 5126: ['getFloat32', 4, 0] }, MOST = 6e5; // more triangles than this would take too long to sort
const times = (A, B) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[4 * c + r] += A[4 * k + r] * B[4 * c + k]; return o; }; // columns first, as in the file
const move = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; return [a * (1 - 2 * (y * y + z * z)), a * 2 * (x * y + z * w), a * 2 * (x * z - y * w), 0, b * 2 * (x * y - z * w), b * (1 - 2 * (x * x + z * z)), b * 2 * (y * z + x * w), 0, c * 2 * (x * z + y * w), c * 2 * (y * z - x * w), c * (1 - 2 * (x * x + y * y)), 0, ...t, 1]; };
/** { P: x y z per corner in metres, z up, I: three corners per triangle }, or null when the file is packed in a way this page does not read, or holds no triangles. */
export function readGLB(u) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength); if (u.length < 28 || v.getUint32(0, true) !== 0x46546c67) return null; let J = null, at = -1, end = 0;
  for (let o = 12; o + 8 <= u.length;) { const n = v.getUint32(o, true), t = v.getUint32(o + 4, true); if (o + 8 + n > u.length) return null; if (t === 0x4e4f534a) J = JSON.parse(new TextDecoder().decode(u.subarray(o + 8, o + 8 + n))); else if (t === 0x004e4942 && at < 0) { at = o + 8; end = at + n; } o += 8 + n; } if (!J || at < 0) return null;
  const read = i => { // one list of numbers of the file
    const a = J.accessors[i], b = J.bufferViews?.[a.bufferView], K = KIND[a.componentType], m = PARTS[a.type]; if (!b || b.buffer || a.sparse || b.extensions || !K || !m) return null; const step = b.byteStride || K[1] * m, s = at + (b.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * m); if (s + step * (a.count - 1) + K[1] * m > end) return null;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < m; c++) { const q = v[K[0]](s + step * k + K[1] * c, true); out[k * m + c] = a.normalized && K[2] ? Math.max(-1, q / K[2]) : q; } return out; };
  const P = [], I = []; let whole = true;
  const walk = (i, M, deep) => { const n = J.nodes[i]; if (!n || deep > 60) return; M = times(M, move(n)); for (const p of J.meshes?.[n.mesh]?.primitives || []) {
    const kind = p.mode ?? 4; if (kind < 4) continue; /* points and lines have no surface */ const Q = p.extensions?.KHR_draco_mesh_compression ? null : read(p.attributes.POSITION), X = Q && (p.indices == null ? Array.from({ length: Q.length / 3 }, (_, k) => k) : read(p.indices)); if (!X) { whole = false; continue; } const base = P.length / 3;
    for (let k = 0; k < Q.length; k += 3) { const [x, y, z] = [0, 1, 2].map(r => M[r] * Q[k] + M[4 + r] * Q[k + 1] + M[8 + r] * Q[k + 2] + M[12 + r]); P.push(x, -z, y); } // the file has y up
    if (kind === 4) for (let k = 0; k + 2 < X.length; k += 3) I.push(base + X[k], base + X[k + 1], base + X[k + 2]); else for (let k = 0; k + 2 < X.length; k++) I.push(base + X[kind === 6 ? 0 : k], base + X[k + 1], base + X[k + 2]); if (I.length > 3 * MOST) whole = false; }
    if (whole) for (const c of n.children || []) walk(c, M, deep + 1); };
  for (const i of J.scenes?.[J.scene ?? 0]?.nodes || []) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0); const n = P.length / 3; return whole && I.length && I.every(k => k < n) && P.every(Number.isFinite) ? { P: Float32Array.from(P), I: Uint32Array.from(I) } : null;
}
/** One shape per model of a visitor's map. files(i): the bytes of its .glb. A file that cannot be read becomes the box the object takes up, so that no sensor looks through it. */
export const shapesOf = (props, file) => props.models.map((m, i) => {
  let q = null; try { const u = file(i); q = u && readGLB(u instanceof Uint8Array ? u : new Uint8Array(u)); } catch { } if (q) return new Mesh(q.P, q.I); const o = props.items.find(o => o[0] === i); return o?.length > 10 && m.h > 0 ? crate(o[9] / o[5], o[10] / o[6], m.h) : null;
});
