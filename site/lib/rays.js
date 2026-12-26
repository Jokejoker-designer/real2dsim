// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What a simulated sensor can see, and the rays that see it. Three things are looked at: the measured ground (the same two triangles per cell as MuJoCo),
// the models standing in for trees and things (holes between leaves included), and the lidar points nobody replaced by a model. The robot itself blocks rays too.
// The solid blocks of the physics are not looked at: they are rough boxes for the legs, not shapes. No dependencies: the page and the tests share this file.
import { T } from './lang.js';
export const NONE = 0, GROUND = 1, MODEL = 2, POINT = 3, ROBOT = 4, FAR = 1e9;

/** Lidar points a model stands in for, at that place and that height: 1 = the model is there instead. Low growth under a crown stays. edge: how far round a model points are taken for the thing itself, in metres; an item may bring its own, below 0 = it was set down by hand and stands in for nothing. */
export function covered(d, n, at, edge = .3) {
  const C = new Map(), K = (x, y) => Math.floor(x) * 4096 + Math.floor(y), hide = new Uint8Array(n); d.items.forEach(o => { if (o[11] < 0) return; const w = Math.ceil(o[8]) + 1; for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) { const k = K(o[1] + a, o[2] + b); (C.get(k) || C.set(k, []).get(k)).push(o); } });
  for (let i = 0; i < n; i++) { const [x, y, z, leaf] = at(i); for (const o of C.get(K(x, y)) || []) { const dx = x - o[1], dy = y - o[2]; if (o.length > 9) { const a = o[4] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); const e = o[11] ?? edge; if (z > o[3] + .07 && Math.abs(dx * c + dy * s) < o[9] / 2 + e && Math.abs(dy * c - dx * s) < o[10] / 2 + e) { hide[i] = 1; break; } } else { const r = Math.hypot(dx, dy), tree = d.leaves && d.models[o[0]].h > 5; if (tree ? (leaf && z > o[3] + 2.2 && r < o[8] * 1.15) || (z > o[3] + .1 && r < .6) : (leaf || !d.leaves) && r < o[8] * 1.05) { hide[i] = 1; break; } } } }
  return hide;
}

// ---------- a tree of boxes over n things, each with a box lo xyz, hi xyz
function tree(B, n, most) {
  const box = [], kid = [], ord = Uint32Array.from({ length: n }, (_, i) => i), BIN = 12, bl = new Float64Array(6 * BIN), bn = new Int32Array(BIN), right = new Float64Array(BIN);
  const area = b => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, grow = (b, k) => { for (let a = 0; a < 3; a++) { if (B[k + a] < b[a]) b[a] = B[k + a]; if (B[k + a + 3] > b[a + 3]) b[a + 3] = B[k + a + 3]; } };
  const make = (s, e) => {
    const me = kid.length / 2, b = [FAR, FAR, FAR, -FAR, -FAR, -FAR], c = [FAR, FAR, FAR, -FAR, -FAR, -FAR]; for (let i = s; i < e; i++) { const k = 6 * ord[i]; grow(b, k); for (let a = 0; a < 3; a++) { const m = B[k + a] + B[k + a + 3]; if (m < c[a]) c[a] = m; if (m > c[a + 3]) c[a + 3] = m; } } box.push(...b); kid.push(0, 0); const N = e - s;
    if (N > most) {
      let best = FAR, ax = -1, cut = 0; for (let a = 0; a < 3; a++) { const w = c[a + 3] - c[a]; if (w < 1e-9) continue; for (let q = 0; q < BIN; q++) { bn[q] = 0; for (let k = 0; k < 6; k++) bl[6 * q + k] = k < 3 ? FAR : -FAR; }
        for (let i = s; i < e; i++) { const k = 6 * ord[i], q = Math.min(BIN - 1, Math.floor((B[k + a] + B[k + a + 3] - c[a]) / w * BIN)); bn[q]++; grow(bl.subarray(6 * q, 6 * q + 6), k); }
        let r = [FAR, FAR, FAR, -FAR, -FAR, -FAR], m = 0; for (let q = BIN - 1; q > 0; q--) { for (let k = 0; k < 3; k++) { r[k] = Math.min(r[k], bl[6 * q + k]); r[k + 3] = Math.max(r[k + 3], bl[6 * q + k + 3]); } m += bn[q]; right[q] = m ? area(r) * m : 0; } r = [FAR, FAR, FAR, -FAR, -FAR, -FAR]; m = 0;
        for (let q = 0; q < BIN - 1; q++) { for (let k = 0; k < 3; k++) { r[k] = Math.min(r[k], bl[6 * q + k]); r[k + 3] = Math.max(r[k + 3], bl[6 * q + k + 3]); } m += bn[q]; if (!m || m === N) continue; const v = area(r) * m + right[q + 1]; if (v < best) { best = v; ax = a; cut = q; } } }
      let mid = s; if (ax >= 0) { const w = c[ax + 3] - c[ax]; for (let i = s; i < e; i++) { const k = 6 * ord[i], q = Math.min(BIN - 1, Math.floor((B[k + ax] + B[k + ax + 3] - c[ax]) / w * BIN)); if (q <= cut) { const t = ord[i]; ord[i] = ord[mid]; ord[mid++] = t; } } } if (mid === s || mid === e) mid = (s + e) >> 1;
      const l = make(s, mid), r = make(mid, e); kid[2 * me] = l; kid[2 * me + 1] = r;
    } else { kid[2 * me] = -1 - s; kid[2 * me + 1] = N; } return me;
  };
  if (n) make(0, n); return { box: Float64Array.from(box), kid: Int32Array.from(kid), ord };
}
const ST = new Int32Array(128), SU = new Int32Array(128);

/** Triangles of one shape. holes: triangles from this number on carry leaves, looked up in a mask. */
export class Mesh {
  constructor(P, I, U = null, first = I.length / 3, mask = null, size = 0) {
    const n = I.length / 3, B = new Float64Array(6 * n), q = new Float64Array(9 * n); this.n = n; this.mask = mask; this.size = size;
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const x = P[3 * I[3 * i] + a], y = P[3 * I[3 * i + 1] + a], z = P[3 * I[3 * i + 2] + a]; B[6 * i + a] = Math.min(x, y, z); B[6 * i + a + 3] = Math.max(x, y, z); q[9 * i + a] = x; q[9 * i + 3 + a] = y - x; q[9 * i + 6 + a] = z - x; }
    const t = tree(B, n, 4); this.box = t.box; this.kid = t.kid; this.tri = new Float64Array(9 * n); this.uv = mask ? new Float32Array(6 * n) : null; this.leaf = mask ? new Uint8Array(n) : null;
    for (let i = 0; i < n; i++) { const o = t.ord[i]; this.tri.set(q.subarray(9 * o, 9 * o + 9), 9 * i); if (mask && o >= first) { this.leaf[i] = 1; for (let k = 0; k < 3; k++) { const c = I[3 * o + k]; this.uv[6 * i + 2 * k] = U[2 * c]; this.uv[6 * i + 2 * k + 1] = U[2 * c + 1]; } } } this.hit = -1;
  }
  static read(buf) { // the .ray files in site/assets
    const d = new DataView(buf); if (d.getUint32(0) !== 0x52415931) throw new Error(T('File hình của mẫu hỏng.', 'The shape file of a model is damaged.')); const nv = d.getUint32(4, true), nt = d.getUint32(8, true), nh = d.getUint32(12, true), s = d.getUint32(16, true), L = new Float32Array(buf.slice(20, 44)), P = new Float32Array(3 * nv); let o = 44; const q = new Uint16Array(buf.slice(o, o += 6 * nv)); for (let i = 0; i < 3 * nv; i++) P[i] = L[i % 3] + (L[3 + i % 3] - L[i % 3]) * q[i] / 65535;
    const I = nv > 65535 ? new Uint32Array(buf.slice(o, o += 12 * nt)) : new Uint16Array(buf.slice(o, o += 6 * nt)); let U = null, M = null; if (nh) { U = Float32Array.from(new Uint16Array(buf.slice(o, o += 4 * nv)), v => v / 65535); M = new Uint8Array(buf.slice(o, o + s * s)); } return new Mesh(P, I, U, nt - nh, M, s);
  }
  static of(s) { // one shape of a robot (box, ball, cylinder, capsule or mesh file) as triangles
    if (s.type === 'mesh') { const P = s.tri; if (!P?.length) return null; const Q = new Float32Array(P.length); for (let i = 0; i < P.length; i++) Q[i] = P[i] * s.scale[i % 3]; return new Mesh(Q, Uint32Array.from({ length: P.length / 3 }, (_, i) => i)); }
    const P = [], I = [], N = 20, ring = (r, z) => { for (let k = 0; k < N; k++) P.push(r * Math.cos(2 * Math.PI * k / N), r * Math.sin(2 * Math.PI * k / N), z); }; if (s.type === 'box') { const h = s.size.map(v => v / 2); for (let i = 0; i < 8; i++) P.push(i & 1 ? h[0] : -h[0], i & 2 ? h[1] : -h[1], i & 4 ? h[2] : -h[2]); I.push(0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5); return new Mesh(P, I); }
    const r = s.r, l = s.type === 'sphere' ? 0 : s.l / 2, rows = s.type === 'cylinder' ? [[0, -l], [r, -l], [r, l], [0, l]] : Array.from({ length: 12 }, (_, i) => { const u = i < 6 ? i / 5 : (i - 6) / 5, a = (i < 6 ? u - 1 : u) * Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a) + (i < 6 ? -l : l)]; }); for (const [a, z] of rows) ring(Math.max(a, 1e-6), z); for (let j = 0; j + 1 < rows.length; j++) for (let k = 0; k < N; k++) { const a = j * N + k, b = j * N + (k + 1) % N; I.push(a, b, b + N, a, b + N, a + N); } return new Mesh(P, I);
  }
  ray(ox, oy, oz, dx, dy, dz, most) { // distance along (dx,dy,dz), whatever its length, or `most`
    const { box: B, kid: K, tri: T, uv: U, mask: M, leaf: F, size: S } = this, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 0, best = most; this.hit = -1; if (!K.length) return best; ST[sp++] = 0;
    while (sp) {
      const n = ST[--sp], b = 6 * n; let a = (B[b] - ox) * ix, c = (B[b + 3] - ox) * ix, lo = a < c ? a : c, hi = a < c ? c : a; a = (B[b + 1] - oy) * iy; c = (B[b + 4] - oy) * iy; if (a > c) { const t = a; a = c; c = t; } if (a > lo) lo = a; if (c < hi) hi = c; a = (B[b + 2] - oz) * iz; c = (B[b + 5] - oz) * iz; if (a > c) { const t = a; a = c; c = t; } if (a > lo) lo = a; if (c < hi) hi = c;
      if (hi < 0 || lo > hi + 1e-12 || lo >= best) continue; const l = K[2 * n], r = K[2 * n + 1];
      if (l >= 0) { // the nearer child is looked at first
        const p = 6 * l, q = 6 * r, near = (B[p] + B[p + 3] - B[q] - B[q + 3]) * dx + (B[p + 1] + B[p + 4] - B[q + 1] - B[q + 4]) * dy + (B[p + 2] + B[p + 5] - B[q + 2] - B[q + 5]) * dz < 0; ST[sp++] = near ? r : l; ST[sp++] = near ? l : r; continue; }
      for (let i = -1 - l, e = i + r; i < e; i++) {
        const k = 9 * i, ax = T[k + 3], ay = T[k + 4], az = T[k + 5], bx = T[k + 6], by = T[k + 7], bz = T[k + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (det > -1e-14 && det < 1e-14) continue; const f = 1 / det, sx = ox - T[k], sy = oy - T[k + 1], sz = oz - T[k + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue;
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) * f; if (v < 0 || u + v > 1) continue; const t = (bx * qx + by * qy + bz * qz) * f; if (t <= 1e-6 || t >= best) continue;
        if (F && F[i]) { const j = 6 * i, w = 1 - u - v, x = Math.min(S - 1, Math.floor((U[j] * w + U[j + 2] * u + U[j + 4] * v) * S)), y = Math.min(S - 1, Math.floor((U[j + 1] * w + U[j + 3] * u + U[j + 5] * v) * S)); if (!M[y * S + x]) continue; } best = t; this.hit = i;
      }
    } return best;
  }
  normal(i, o) { const T = this.tri, k = 9 * i; o[0] = T[k + 4] * T[k + 8] - T[k + 5] * T[k + 7]; o[1] = T[k + 5] * T[k + 6] - T[k + 3] * T[k + 8]; o[2] = T[k + 3] * T[k + 7] - T[k + 4] * T[k + 6]; }
}

/** Many placed copies of shapes: { mesh, A } with A the 3 x 4 matrix from the shape to the world. */
export class Things {
  constructor(list) {
    this.list = list; const n = list.length, B = new Float64Array(6 * n); this.inv = new Float64Array(12 * n); list.forEach((o, i) => { const b = o.mesh.box, A = o.A; for (let a = 0; a < 3; a++) { let lo = A[4 * a + 3], hi = lo; for (let k = 0; k < 3; k++) { const p = A[4 * a + k] * b[k], q = A[4 * a + k] * b[k + 3]; lo += Math.min(p, q); hi += Math.max(p, q); } B[6 * i + a] = lo; B[6 * i + a + 3] = hi; } this.inv.set(inverse(A), 12 * i); });
    const t = tree(B, n, 1); this.box = t.box; this.kid = t.kid; this.ord = t.ord; this.which = -1;
  }
  ray(ox, oy, oz, dx, dy, dz, most) {
    const { box: B, kid: K, ord, inv: V, list: L } = this, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 0, best = most; this.which = -1; if (!K.length) return best; SU[sp++] = 0;
    while (sp) {
      const n = SU[--sp], b = 6 * n; let a = (B[b] - ox) * ix, c = (B[b + 3] - ox) * ix, lo = a < c ? a : c, hi = a < c ? c : a; a = (B[b + 1] - oy) * iy; c = (B[b + 4] - oy) * iy; if (a > c) { const t = a; a = c; c = t; } if (a > lo) lo = a; if (c < hi) hi = c; a = (B[b + 2] - oz) * iz; c = (B[b + 5] - oz) * iz; if (a > c) { const t = a; a = c; c = t; } if (a > lo) lo = a; if (c < hi) hi = c;
      if (hi < 0 || lo > hi || lo >= best) continue; const l = K[2 * n]; if (l >= 0) { SU[sp++] = K[2 * n + 1]; SU[sp++] = l; continue; }
      for (let i = -1 - l, e = i + K[2 * n + 1]; i < e; i++) { const w = ord[i], k = 12 * w, m = L[w].mesh, t = m.ray(V[k] * ox + V[k + 1] * oy + V[k + 2] * oz + V[k + 3], V[k + 4] * ox + V[k + 5] * oy + V[k + 6] * oz + V[k + 7], V[k + 8] * ox + V[k + 9] * oy + V[k + 10] * oz + V[k + 11], V[k] * dx + V[k + 1] * dy + V[k + 2] * dz, V[k + 4] * dx + V[k + 5] * dy + V[k + 6] * dz, V[k + 8] * dx + V[k + 9] * dy + V[k + 10] * dz, best); if (t < best) { best = t; this.which = w; this.tri = m.hit; } }
    } return best;
  }
  facing(dx, dy, dz) { // |cos| between the last ray and the surface it hit
    const k = 12 * this.which, V = this.inv; this.list[this.which].mesh.normal(this.tri, NN); const x = V[k] * NN[0] + V[k + 4] * NN[1] + V[k + 8] * NN[2], y = V[k + 1] * NN[0] + V[k + 5] * NN[1] + V[k + 9] * NN[2], z = V[k + 2] * NN[0] + V[k + 6] * NN[1] + V[k + 10] * NN[2]; return Math.abs(x * dx + y * dy + z * dz) / Math.hypot(x, y, z);
  }
}
const NN = [0, 0, 0];
export function inverse(A) { const [a, b, c, x, d, e, f, y, g, h, i, z] = A, p = e * i - f * h, q = f * g - d * i, r = d * h - e * g, D = 1 / (a * p + b * q + c * r), R = [p * D, (c * h - b * i) * D, (b * f - c * e) * D, q * D, (a * i - c * g) * D, (c * d - a * f) * D, r * D, (b * g - a * h) * D, (a * e - b * d) * D]; return [R[0], R[1], R[2], -(R[0] * x + R[1] * y + R[2] * z), R[3], R[4], R[5], -(R[3] * x + R[4] * y + R[5] * z), R[6], R[7], R[8], -(R[6] * x + R[7] * y + R[8] * z)]; }
export const EDGE = g => g.own ? .05 : .3; // on a visitor's map a model stands in for one block; a wider edge would cut holes in the wall behind it
/** Blocks of a visitor's map that came without points and without a model. The page draws them as plain solids, so the sensors meet them too. */
export const lone = g => g.own ? g.boxes.filter((b, i) => g.plain?.includes(i) || (!g.scene?.n && !g.model?.includes(i) && !(g.added || []).some(a => Math.hypot(a.x - b[0], a.y - b[1]) < .06))) : [];
/** A box w x d x h standing on 0. */
export const crate = (w, d, h) => { const P = []; for (let i = 0; i < 8; i++) P.push(i & 1 ? w / 2 : -w / 2, i & 2 ? d / 2 : -d / 2, i & 4 ? h : 0); return new Mesh(P, [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5]); };
export const placed = o => { const a = o[4] * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c * o[5], -s * o[6], 0, o[1], s * o[5], c * o[6], 0, o[2], 0, 0, o[7], o[3]]; }; // one row of props.json

const TILE = 16;
/** The measured ground. Cells nobody measured are holes: a ray goes through. */
export class Field {
  constructor(g) {
    const { nx, ny, z, state } = g; Object.assign(this, { nx, ny, z, state, c: g.cell, x0: g.x0 + g.cell / 2, y0: g.y0 + g.cell / 2 }); const tx = this.tx = Math.ceil((nx - 1) / TILE), ty = this.ty = Math.ceil((ny - 1) / TILE); this.lo = new Float32Array(tx * ty).fill(FAR); this.hi = new Float32Array(tx * ty).fill(-FAR);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!state[k]) continue; for (let b = Math.max(0, Math.floor((j - 1) / TILE)); b <= Math.min(ty - 1, Math.floor(j / TILE)); b++) for (let a = Math.max(0, Math.floor((i - 1) / TILE)); a <= Math.min(tx - 1, Math.floor(i / TILE)); a++) { const t = b * tx + a; if (z[k] < this.lo[t]) this.lo[t] = z[k]; if (z[k] > this.hi[t]) this.hi[t] = z[k]; } } this.at = 0; this.up = 0;
  }
  ray(ox, oy, oz, dx, dy, dz, most) { // needs a direction of length 1
    const { nx, ny, c, tx, ty, lo, hi } = this, ou = (ox - this.x0) / c, ov = (oy - this.y0) / c, du = dx / c, dv = dy / c, iu = 1 / du, iv = 1 / dv; let t0 = 0, t1 = most;
    if (du !== 0) { let a = -ou * iu, b = (nx - 1 - ou) * iu; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (ou < 0 || ou > nx - 1) return most; if (dv !== 0) { let a = -ov * iv, b = (ny - 1 - ov) * iv; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (ov < 0 || ov > ny - 1) return most; if (t0 >= t1) return most;
    const su = du > 0 ? 1 : -1, sv = dv > 0 ? 1 : -1, eps = 1e-9; let a = Math.min(tx - 1, Math.max(0, Math.floor((ou + du * (t0 + eps)) / TILE))), b = Math.min(ty - 1, Math.max(0, Math.floor((ov + dv * (t0 + eps)) / TILE))), t = t0;
    for (; ;) {
      const eu = du === 0 ? FAR : ((a + (su > 0 ? 1 : 0)) * TILE - ou) * iu, ev = dv === 0 ? FAR : ((b + (sv > 0 ? 1 : 0)) * TILE - ov) * iv, e = Math.min(eu, ev, t1), k = b * tx + a; if (e > t) { const za = oz + dz * t, zb = oz + dz * e; if (Math.min(za, zb) <= hi[k] && Math.max(za, zb) >= lo[k]) { const h = this.tile(ou, ov, oz, du, dv, dz, iu, iv, a, b, t, e); if (h < e + 1e-7) return Math.min(h, most); } t = e; } if (e >= t1) return most;
      if (eu <= ev) { a += su; if (a < 0 || a >= tx) return most; } else { b += sv; if (b < 0 || b >= ty) return most; }
    }
  }
  tile(ou, ov, oz, du, dv, dz, iu, iv, A, B, t, te) {
    const { nx, ny, z, state: S } = this, su = du > 0 ? 1 : -1, sv = dv > 0 ? 1 : -1, i0 = A * TILE, j0 = B * TILE, i1 = Math.min(nx - 2, i0 + TILE - 1), j1 = Math.min(ny - 2, j0 + TILE - 1), m = t + 1e-9; let i = Math.min(i1, Math.max(i0, Math.floor(ou + du * m))), j = Math.min(j1, Math.max(j0, Math.floor(ov + dv * m)));
    for (; ;) {
      const eu = du === 0 ? FAR : (i + (su > 0 ? 1 : 0) - ou) * iu, ev = dv === 0 ? FAR : (j + (sv > 0 ? 1 : 0) - ov) * iv, e = Math.min(eu, ev, te), k = j * nx + i, p = z[k], r = z[k + 1], q = z[k + nx], s = z[k + nx + 1], za = oz + dz * t, zb = oz + dz * e;
      if (Math.min(za, zb) <= Math.max(p, q, r, s) && Math.max(za, zb) >= Math.min(p, q, r, s) && S[k] && S[k + nx + 1]) { let best = FAR; const u = ou - i, v = ov - j;
        if (S[k + 1]) { const gu = r - p, gv = s - r, d = dz - gu * du - gv * dv, h = (p + gu * u + gv * v - oz) / d; if (h >= t - 1e-7 && h <= e + 1e-7 && u + du * h >= v + dv * h - 1e-6) { best = h; this.up = Math.abs(d) / Math.hypot(gu / this.c, gv / this.c, 1); } }
        if (S[k + nx]) { const gu = s - q, gv = q - p, d = dz - gu * du - gv * dv, h = (p + gu * u + gv * v - oz) / d; if (h < best && h >= t - 1e-7 && h <= e + 1e-7 && u + du * h <= v + dv * h + 1e-6) { best = h; this.up = Math.abs(d) / Math.hypot(gu / this.c, gv / this.c, 1); } } if (best < FAR) { this.at = k; return best; } }
      if (e >= te) return FAR; if (eu <= ev) { i += su; if (i < i0 || i > i1) return FAR; } else { j += sv; if (j < j0 || j > j1) return FAR; } t = Math.max(t, e);
    }
  }
}

const BR = 4;
/** The points the page draws, as they come with the ground: one per 12 cm within 12 m of the walk, one per 22 cm further out, thinned out. */
export function drawn(g) { const s = g.scene, n = s?.n || 0, p = new Float32Array(3 * n), near = new Uint8Array(n), W = g.walk; for (let i = 0; i < n; i++) { const x = p[3 * i] = s.p[i] / 100, y = p[3 * i + 1] = s.p[n + i] / 100; p[3 * i + 2] = s.p[2 * n + i] / 100; for (let k = 0; k < W.length; k += 2) if ((W[k][1] - x) ** 2 + (W[k][2] - y) ** 2 < 144) { near[i] = 1; break; } } return { n, p, near, cls: s?.cls, v: [.12, .22] }; }
/** Lidar points kept as small discs that turn towards the ray. r: radius of the disc as a part of the voxel. A: share of the real lidar's rays that voxel stopped, 0 to 15; the disc covers that share, so thin branches let rays through as often as they really did. */
export class Dots {
  constructor(P, n, size, r, A = null) {
    this.v = size; this.n = n; if (!n) return; const lo = [FAR, FAR, FAR], hi = [-FAR, -FAR, -FAR]; for (let i = 0; i < 3 * n; i++) { const a = i % 3, q = Math.floor(P[i] / size + 1e-6); if (q < lo[a]) lo[a] = q; if (q > hi[a]) hi[a] = q; } const W = BR * size, b = this.b = lo.map((l, a) => Math.floor((hi[a] - l) / BR) + 1); this.o = lo.map(l => l * size); this.W = W; this.far = new Int32Array(b[0] * b[1] * b[2]); let m = 0; const key = new Int32Array(n), sub = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const q = [0, 1, 2].map(a => Math.floor(P[3 * i + a] / size + 1e-6) - lo[a]), B = q.map(v => Math.floor(v / BR)), k = (B[2] * b[1] + B[1]) * b[0] + B[0]; if (!this.far[k]) this.far[k] = ++m; key[i] = k; sub[i] = ((q[2] & 3) << 4) | ((q[1] & 3) << 2) | (q[0] & 3); } this.in = new Int32Array(64 * m); this.next = new Int32Array(n); for (let i = 0; i < n; i++) { const k = 64 * (this.far[key[i]] - 1) + sub[i]; this.next[i] = this.in[k]; this.in[k] = i + 1; } this.P = P; this.A = A || new Uint8Array(n).fill(15); this.rr = Float64Array.from({ length: 16 }, (_, a) => (size * Math.min(.87, r * (A ? Math.sqrt((a + .5) / 15.5) : 1))) ** 2); this.at = 0;
  }
  ray(ox, oy, oz, dx, dy, dz, most) { // needs a direction of length 1
    if (!this.n) return most; const { b, o, W, far, P, rr, v, next, A } = this, In = this.in, x = ox - o[0], y = oy - o[1], z = oz - o[2], ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let t0 = 0, t1 = most;
    { let a = -x * ix, c = (b[0] * W - x) * ix; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; a = -y * iy; c = (b[1] * W - y) * iy; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; a = -z * iz; c = (b[2] * W - z) * iz; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; } if (!(t0 < t1)) return most;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = dx > 0 ? 1 : 0, ay = dy > 0 ? 1 : 0, az = dz > 0 ? 1 : 0, m = t0 + 1e-7; let i = Math.min(b[0] - 1, Math.max(0, Math.floor((x + dx * m) / W))), j = Math.min(b[1] - 1, Math.max(0, Math.floor((y + dy * m) / W))), k = Math.min(b[2] - 1, Math.max(0, Math.floor((z + dz * m) / W))), t = t0; const F = v => v > -Infinity ? v : FAR; // a ray that runs exactly along an axis never leaves a brick on the sides beside it
    for (; ;) {
      const ex = F(((i + ax) * W - x) * ix), ey = F(((j + ay) * W - y) * iy), ez = F(((k + az) * W - z) * iz), e = Math.min(ex, ey, ez, t1), f = far[(k * b[1] + j) * b[0] + i];
      if (f) { const g = 64 * (f - 1), X = x - i * W, Y = y - j * W, Z = z - k * W, q = t + 1e-7; let a = Math.min(3, Math.max(0, Math.floor((X + dx * q) / v))), c = Math.min(3, Math.max(0, Math.floor((Y + dy * q) / v))), d = Math.min(3, Math.max(0, Math.floor((Z + dz * q) / v))), s = t;
        for (; ;) { let n = In[g + (d << 4 | c << 2 | a)], hit = most; while (n) { const p = 3 * (n - 1), px = P[p] - ox, py = P[p + 1] - oy, pz = P[p + 2] - oz, h = px * dx + py * dy + pz * dz; if (h > .02 && h < hit && px * px + py * py + pz * pz - h * h < rr[A[n - 1]]) { this.at = n - 1; hit = h; } n = next[n - 1]; } if (hit < most) return hit;
          const ux = F(((a + ax) * v - X) * ix), uy = F(((c + ay) * v - Y) * iy), uz = F(((d + az) * v - Z) * iz); s = Math.min(ux, uy, uz); if (s >= e) break; if (ux <= uy && ux <= uz) { a += sx; if (a & ~3) break; } else if (uy <= uz) { c += sy; if (c & ~3) break; } else { d += sz; if (d & ~3) break; } } }
      if (e >= t1) return most; t = e; if (ex <= ey && ex <= ez) { i += sx; if (i < 0 || i >= b[0]) return most; } else if (ey <= ez) { j += sy; if (j < 0 || j >= b[1]) return most; } else { k += sz; if (k < 0 || k >= b[2]) return most; }
    }
  }
}

export const DISC = .75; // radius of the disc of a point that stops every ray, as a part of its voxel
/** Everything on one ground. dots: finer lidar points { n, p: metres x y z, near: 1 = small voxel, a: share of rays stopped 0 to 15, v: [small, large] }, else the points the page draws. props: data/<id>.props.json, meshes: Mesh per model, or null to look at the lidar points only. */
export class World {
  constructor(g, dots = null, props = null, meshes = null, disc = DISC) {
    this.g = g; this.field = this.bare = new Field(g); const D = dots || drawn(g), n = D.n, at = i => [D.p[3 * i], D.p[3 * i + 1], D.p[3 * i + 2], D.cls ? (D.cls[i] & 7) === 1 : true], use = !!(props && meshes), hide = this.hide = use && n ? covered({ ...props, items: props.items.filter(o => meshes[o[0]]) }, n, at, EDGE(g)) : new Uint8Array(n);
    this.things = new Things([...(use ? props.items.filter(o => meshes[o[0]]).map(o => ({ mesh: meshes[o[0]], A: placed(o), item: o })) : []), ...lone(g).map(b => ({ mesh: crate(2 * b[2], 2 * b[3], b[5] - b[4]), A: placed([0, b[0], b[1], b[4], (b[6] || 0) * 180 / Math.PI, 1, 1, 1]), block: b }))]); this.dots = [1, 0].map(q => { let m = 0; for (let i = 0; i < n; i++) if (!hide[i] && D.near[i] === q) m++; const P = new Float32Array(3 * m), A = D.a ? new Uint8Array(m) : null; m = 0; for (let i = 0; i < n; i++) if (!hide[i] && D.near[i] === q) { if (A) A[m / 3] = D.a[i]; P[m++] = D.p[3 * i]; P[m++] = D.p[3 * i + 1]; P[m++] = D.p[3 * i + 2]; } return new Dots(P, m / 3, D.v[1 - q], disc, A); }); this.robot = null; this.face = 1;
  }
  /** Snow or frozen puddles on top of the ground, in metres per cell, or null. */
  cover(raise) { const g = this.g; if (raise) { const z = Float32Array.from(g.z); for (let k = 0; k < z.length; k++) z[k] += raise[k]; this.field = new Field({ ...g, z }); } else this.field = this.bare; }
  /** One ray of length 1. Returns the distance (or `most`) and leaves what was hit in `kind`, and how squarely in `face`. */
  ray(ox, oy, oz, dx, dy, dz, most) {
    let t = this.field.ray(ox, oy, oz, dx, dy, dz, most), k = NONE; if (t < most) { k = GROUND; this.face = this.field.up; } let u = this.things.ray(ox, oy, oz, dx, dy, dz, t); if (u < t) { t = u; k = MODEL; this.face = this.things.facing(dx, dy, dz); } for (const d of this.dots) { u = d.ray(ox, oy, oz, dx, dy, dz, t); if (u < t) { t = u; k = POINT; this.face = 1; } }
    if (this.robot) { u = this.robot.ray(ox, oy, oz, dx, dy, dz, t); if (u < t) { t = u; k = ROBOT; this.face = 1; } } this.kind = k; return t;
  }
}
