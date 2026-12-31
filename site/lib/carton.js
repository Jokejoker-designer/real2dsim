// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// A cardboard box that gives way. The physics and the drawing read the same numbers, so what is drawn is where the pads really are.
// A light grip bends the whole wall like a plate that rests on its four edges. Too much force folds it: a flat spot under the pad and straight creases from there to the corners.
// Paper hardly stretches, so a wall that goes in pulls its edges along.
const clip = (v, a, b) => Math.max(a, Math.min(b, v)), { PI, sin, abs, sqrt, hypot, min, max } = Math;
/** Single-wall board with upright flutes. across, along: bending stiffness in N·m (C flute, second-hand and not checked). The rest is guessed: crush: newtons on one side that fold a wall in its middle, yield: the share of it that leaves a mark, mark: how deep, left: what a folded wall still carries, deep: how far it goes in, keep: the share of the depth that stays. */
export const BOARD = { across: 10.2, along: 4.1, crush: 70, yield: .63, mark: .034, left: .45, deep: .26, keep: .7 };
export const HOLD = .16; // s over the limit before the wall folds
const N = 6, GRACE = .1, IN = .15, OUT = .2; // terms of the plate, seconds a load outlives its contact, m/s in and out
/** How much more a wall holds beside its edges than in the middle. Upright walls: a stiff base, a softer rim. face: 2 * axis + (1 on the minus side) */
export const strength = (face, u, v) => face < 4 ? (v < 0 ? 1 + .38 * min(1, -v / .72) : 1 - .24 * min(1, v / .75)) * (1 + .22 * max(0, (abs(u) - .5) / .5)) : v < 0 ? 1.35 : .85;
/** The bent wall under a pad: Navier's plate. half: half the side in metres; u, v, hu, hv: the pad in halves of the wall. soft: metres per newton under the pad; grid(n): the shape on (n + 1)² points, 1 at the corners of the pad and flat below it. */
export function plate(half, { u, v, hu, hv }) {
  const a = 2 * half, X = (u + 1) / 2, Y = (v + 1) / 2, K = 4 / (a * a * PI ** 4), C = [], s = (k, x) => sin(k * PI * x), j = (k, h) => { const q = k * PI * h / 2; return q < 1e-6 ? 1 : sin(q) / q; }; let soft = 0;
  for (let m = 1; m <= N; m++) for (let n = 1; n <= N; n++) { const J = s(m, X) * j(m, hu) * s(n, Y) * j(n, hv), c = K * J / (sqrt(BOARD.across) * (m / a) ** 2 + sqrt(BOARD.along) * (n / a) ** 2) ** 2; C.push([m, n, c]); soft += c * J; }
  const raw = (x, y) => { let w = 0; for (const [m, n, c] of C) w += c * s(m, (x + 1) / 2) * s(n, (y + 1) / 2); return w; }, e = .97, top = [-1, 1].flatMap(i => [-1, 1].map(k => raw(clip(u + i * hu, -e, e), clip(v + k * hv, -e, e)))).reduce((t, w) => t + w / 4, 0);
  const grid = n => { const S = Array.from({ length: N + 1 }, (_, k) => Float64Array.from({ length: n + 1 }, (_, i) => s(k, i / n))), out = new Float32Array((n + 1) ** 2); for (let j = 0, k = 0; j <= n; j++) { const T = new Float64Array(N + 1); for (const [m, q, c] of C) T[m] += c * S[q][j]; for (let i = 0; i <= n; i++, k++) { let w = 0; for (let m = 1; m <= N; m++) w += T[m] * S[m][i]; out[k] = clip(w / max(top, 1e-12), 0, 1); } } return out; };
  return { soft, grid };
}
const soften = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; }, dice = n => { const x = sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
/** The folded wall: 1 under the pad, 0 at the edges of the wall, flat faces between straight creases. seed: every box folds a little differently. */
export function folded({ u, v, hu, hv }, seed = 1) {
  const L = [u - hu, -u - hu, v - hv, -v - hv].map(e => max(e + 1, .16)), R = [0, 1, 2, 3].map(i => ({ t: .7 * dice(seed + i) - .35, r: .38 + .24 * dice(seed + 9 + i), a: (dice(seed + 19 + i) < .5 ? -1 : 1) * (.05 + .06 * dice(seed + 29 + i)) })), P = [0, 1, 2, 3].map(i => 6.28 * dice(seed + 39 + i));
  return (x0, y0) => {
    const x = x0 + .012 * sin(7 * y0 + P[0]) + .007 * sin(17 * y0 + P[1]), y = y0 + .012 * sin(6 * x0 + P[2]) + .009 * sin(19 * x0 + P[3]); // no crease in paper is as straight as a ruler
    const D = [u - hu - x, x - u - hu, v - hv - y, y - v - hv].map((d, i) => 1 - max(0, d) / L[i]); let k = 0; for (let i = 1; i < 4; i++) if (D[i] < D[k]) k = i; let h = soften(soften(D[0], D[1], .05), soften(D[2], D[3], .05), .05) / .975;
    if (h < .995 && h > 0) { const q = R[k], r = D[k], c = k < 2 ? y : x, m = k < 2 ? v : u, w = k < 2 ? hv : hu, lo = -1 + r * (m - w + 1), hi = 1 - r * (1 - m - w), t = clip((2 * c - lo - hi) / max(hi - lo, .05), -1, 1); h += q.a * max(0, min(r / q.r, (1 - r) / (1 - q.r), (1 - t) / (1 - q.t), (1 + t) / (1 + q.t))); } // each of the four faces gets a fold of its own
    return clip(h, 0, 1);
  };
}
/** One box: what presses on it, how far each wall is in, and the creases that stay. Metres, newtons, seconds. */
export class Carton {
  constructor(half) { this.half = half; this.walls = Array.from({ length: 6 }, () => ({ in: 0, folds: [], load: null, idle: 0, over: 0 })); this.changed = false; this.sent = []; }
  /** How deep the creases of a wall are at a spot. */
  crease(w, u, v) { return w.folds.reduce((t, f) => max(t, f.depth * f.shape(u, v)), 0); }
  /** loads: [{ u, v, hu, hv, N } or nothing] for the six walls. Gives the walls that folded just now: [{ face, N, limit, v }] */
  step(loads, dt) {
    const out = [], S = this.half / .175; this.walls.forEach((w, face) => {
      const now = loads?.[face]; if (now) { const L = w.load; w.idle = 0; if (!L || hypot(now.u - L.u, now.v - L.v) > .1 || abs(now.hu - L.hu) + abs(now.hv - L.hv) > .1) { w.load = { ...now, plate: plate(this.half, now) }; w.fold = null; w.over = 0; } else L.N += (now.N - L.N) * .5; }
      else if (!w.load) return; else if ((w.idle += dt) > GRACE) { w.load.N = 0; w.over = 0; }
      const L = w.load, limit = BOARD.crush * strength(face, L.u, L.v), mark = BOARD.yield * limit, base = this.crease(w, L.u, L.v), broken = w.fold?.broken; let goal = base + (broken ? min(1.6 * L.plate.soft * L.N, base * (1 / BOARD.keep - 1)) : L.plate.soft * L.N);
      if (!broken && L.N >= limit && !w.idle) { if ((w.over += dt) >= HOLD) { (w.fold ||= this.fold(w, L)).broken = true; out.push({ face, N: L.N, limit, v: L.v }); } } else if (!broken) w.over = max(0, w.over - 2 * dt);
      if (w.fold?.broken) goal = max(goal, BOARD.deep * this.half * sqrt(max(0, L.N / limit - BOARD.left)));
      else if (L.N > mark) { const p = BOARD.mark * this.half * min(1, (L.N - mark) / (limit - mark)); if (p > base) { w.fold ||= this.fold(w, L); w.fold.depth = max(w.fold.depth, min(p, w.in)); } }
      w.in += clip((goal - w.in) * .4, -OUT * dt, IN * dt * (w.fold?.broken ? 1.6 : 1)); if (w.fold?.broken) w.fold.depth = max(w.fold.depth, BOARD.keep * w.in);
      if (!L.N && w.in - this.crease(w, L.u, L.v) < 2e-4 * S) { w.in = this.crease(w, L.u, L.v); w.load = null; w.fold = null; this.changed = true; }
      if (abs(w.in - (this.sent[face] ?? 0)) > 3e-4) { this.sent[face] = w.in; this.changed = true; }
    }); return out;
  }
  fold(w, { u, v, hu, hv }) { const near = w.folds.find(f => hypot(f.u - u, f.v - v) < .1); if (near) return near; const f = { u, v, hu, hv, depth: 0, broken: false }; f.shape = folded(f, w.folds.length + 10 * this.walls.indexOf(w)); if (w.folds.length > 3) w.folds.splice(w.folds.reduce((k, q, i, A) => q.depth < A[k].depth ? i : k, 0), 1); w.folds.push(f); return f; }
  /** The box the robot can touch now: { size, pos } of its half sides and its middle. */
  skin() { const size = [], pos = []; for (let a = 0; a < 3; a++) { const p = this.walls[2 * a].in, m = this.walls[2 * a + 1].in; size.push(this.half - (p + m) / 2); pos.push((m - p) / 2); } return { size, pos }; }
  /** For the drawing: [face, 0 bent or 1 folded, u, v, hu, hv, depth, folded for good] again and again. */
  read() { const out = []; this.walls.forEach((w, face) => { for (const f of w.folds) if (f.depth > 0) out.push(face, 1, f.u, f.v, f.hu, f.hv, f.depth, +f.broken); const L = w.load, bow = L ? w.in - this.crease(w, L.u, L.v) : 0; if (bow > 0) out.push(face, 0, L.u, L.v, L.hu, L.hv, bow, 0); }); return out; }
}
const kept = new Map(), once = (key, make) => { let g = kept.get(key); if (!g) { if (kept.size > 40) kept.delete(kept.keys().next().value); kept.set(key, g = make()); } return g; }; // a crease keeps its shape while it gets deeper
/** The walls as height maps: read() of a box -> { [face]: { n, h, U, V } }, each (n + 1)² numbers. h: metres inwards; U, V: how far paper that does not stretch is pulled along the wall. */
export function relief(half, L, n = 60) {
  const faces = {}, seeds = {}, w = n + 1; for (let i = 0; i < L.length; i += 8) {
    const [face, kind, u, v, hu, hv, depth] = L.slice(i, i + 8), { h } = faces[face] ||= { n, h: new Float32Array(w * w) }, seed = kind ? (seeds[face] = (seeds[face] ?? -1) + 1) + 10 * face : 0;
    const g = once([kind, half, n, u, v, hu, hv, seed].join(), () => { if (!kind) return plate(half, { u, v, hu, hv }).grid(n); const f = folded({ u, v, hu, hv }, seed), g = new Float32Array(w * w); for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) g[k] = f(2 * i / n - 1, 2 * j / n - 1); return g; });
    for (let k = 0; k < h.length; k++) h[k] = kind ? max(h[k], depth * g[k]) : h[k] + depth * g[k];
  }
  for (const F of Object.values(faces)) { const { h } = F, d = 2 * half / n, m = n / 2, U = F.U = new Float32Array(w * w), V = F.V = new Float32Array(w * w), pull = (a, b) => (h[a] - h[b]) ** 2 / (2 * d);
    for (let j = 0; j <= n; j++) for (let i = m + 1; i <= n; i++) { const r = j * w, c = r + n; U[r + i] = U[r + i - 1] - pull(r + i, r + i - 1); U[c - i] = U[c - i + 1] + pull(c - i, c - i + 1); V[i * w + j] = V[(i - 1) * w + j] - pull(i * w + j, (i - 1) * w + j); V[(n - i) * w + j] = V[(n - i + 1) * w + j] + pull((n - i) * w + j, (n - i + 1) * w + j); } }
  return faces;
}
