// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Weather that changes the physics: where rain runs and stands, how much a foot still grips there, how soft the ground gets, how hard the wind pushes.
// Nothing here knows a ground by name. It reads the measured heights, the solid blocks and one surface class per cell, so a new ground works the same way.
// All numbers of the surfaces come from weather_table.js (sources in tools/weather_table.json). They are published values for that KIND of surface,
// not measurements of this ground, and the page says so.
// kit/real2dsim_weather.py holds the same steps in Python: change both together.
import { TABLE } from './weather_table.js'; import { Soil, split } from './soil.js';

export const CLASSES = TABLE.classes, id = n => Math.max(0, CLASSES.indexOf(n));
/** rain mm/h, minutes it has rained, after: minutes since it stopped, wind m/s at 10 m, from: degrees the wind comes from (0 = +x of the ground, 90 = +y),
 *  gust: 1 = as measured over open land, temp C, snow cm lying already, fog: how far one sees in m (0 = clear), grip: 0 lowest published value .. .5 typical .. 1 highest,
 *  soft: cm of loose soil that was there before the rain (rain adds the depth it soaks), frost: 1 = hoar frost on everything, dust: 1 = fine dust on hard floors */
export const CALM = { rain: 0, minutes: 0, after: 0, wind: 0, from: 0, gust: 1, temp: 15, snow: 0, fog: 0, grip: .5, soft: 0, frost: 0, dust: 0, seed: 1 };
export const isCalm = w => !w || (!w.rain && !w.wind && !w.snow && !w.fog && !w.dust && w.temp > 0);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- where water runs and stands, from the measured heights only. Made once per ground.
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], SEQ = 2 ** 24;
export class Basin {
  constructor(g, cls) { // cls: surface class of every cell
    const { nx, ny, state } = g, N = nx * ny, z = this.z = Int32Array.from(g.z, v => Math.round(v * 1000)), have = this.have = [...new Set(cls)].sort((a, b) => a - b), C = have.length, slot = new Int8Array(256); have.forEach((c, i) => { slot[c] = i; });
    Object.assign(this, { nx, ny, N, cell: g.cell, cls, slot }); const L = this.L = new Int32Array(N), from = new Int32Array(N).fill(-1), order = new Int32Array(N), rank = new Int32Array(N).fill(-1), known = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && state[j * nx + i] > 0;
    // Water leaves over every edge of the measured part. From there inwards, lowest first: each cell learns the level water must reach there before it can leave, and over which neighbour it leaves.
    const heap = [], push = v => { let i = heap.length; heap.push(v); while (i) { const p = (i - 1) >> 1; if (heap[p] <= v) break; heap[i] = heap[p]; i = p; } heap[i] = v; }, pop = () => { const top = heap[0], v = heap.pop(), n = heap.length; if (n) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && heap[c + 1] < heap[c]) c++; if (heap[c] >= v) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; };
    const seen = new Uint8Array(N); let lo = 0; for (let k = 0; k < N; k++) if (state[k] && z[k] < lo) lo = z[k];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!state[k]) continue; if (AROUND.some(([a, b]) => !known(i + a, j + b))) { seen[k] = 1; L[k] = z[k]; push((L[k] - lo) * SEQ + k); } }
    let n = 0; const dep = this.dep = new Int32Array(N), up = [0], root = d => { while (up[d] !== d) d = up[d] = up[up[d]]; return d; }, out = [-1];
    while (heap.length) {
      const k = pop() % SEQ, i = k % nx, j = (k - i) / nx; rank[k] = n; order[n++] = k;
      if (L[k] > z[k]) { let d = 0; for (const [a, b] of AROUND) { if (!known(i + a, j + b)) continue; const q = k + b * nx + a; if (rank[q] < 0 || rank[q] === rank[k] || !dep[q] || L[q] !== L[k]) continue; const e = root(dep[q]); if (!d) d = e; else if (e !== d) { const [x, y] = e < d ? [e, d] : [d, e]; up[y] = x; d = x; } } if (!d) { d = up.length; up.push(d); out.push(from[k]); } dep[k] = d; }
      for (const [a, b] of AROUND) { if (!known(i + a, j + b)) continue; const q = k + b * nx + a; if (seen[q]) continue; seen[q] = 1; from[q] = k; L[q] = Math.max(z[q], L[k]); push((L[q] - lo) * SEQ + q); }
    }
    // hollows numbered in the order in which water leaves them, last one first
    const num = new Map(); for (let r = 0; r < n; r++) { const k = order[r]; if (dep[k]) { const d = root(dep[k]); if (!num.has(d)) num.set(d, num.size + 1); dep[k] = num.get(d); } } const D = this.D = num.size; this.level = new Int32Array(D + 1); this.cap = new Float64Array(D + 1); this.size = new Int32Array(D + 1); const door = new Int32Array(D + 1).fill(-1); for (const [d, m] of num) door[m] = out[d];
    const next = new Int32Array(N); for (let r = 0; r < n; r++) { const k = order[r], p = from[k]; if (p >= 0) next[k] = dep[p] && dep[p] !== dep[k] ? dep[p] : next[p]; } this.down = Int32Array.from(door, k => k < 0 ? 0 : dep[k] || next[k]);
    // how many cells of each surface drain through a cell (rise) and into a hollow (feed); own: the cells of the hollow itself
    const rise = this.rise = have.map(() => new Float32Array(N)), feed = this.feed = have.map(() => new Float64Array(D + 1)), own = this.own = have.map(() => new Float64Array(D + 1)), edge = this.edge = new Float64Array(C);
    for (let r = n - 1; r >= 0; r--) { const k = order[r], d = dep[k], c = slot[cls[k]]; if (d) { own[c][d]++; this.size[d]++; this.level[d] = L[k]; this.cap[d] += L[k] - z[k]; for (let q = 0; q < C; q++) feed[q][d] += rise[q][k]; continue; } rise[c][k]++; const p = from[k]; for (let q = 0; q < C; q++) if (p >= 0) rise[q][p] += rise[q][k]; else edge[q] += rise[q][k]; }
    this.cells = Array.from({ length: n }, (_, r) => order[r]).filter(k => dep[k]).sort((a, b) => dep[a] - dep[b] || z[a] - z[b] || a - b); this.known = n; this.count = new Int32Array(C); for (let k = 0; k < N; k++) if (state[k]) this.count[slot[cls[k]]]++;
    // slope over 20 cm, so that the noise of single cells does not decide how fast a film runs off
    const w = Math.max(1, Math.round(.1 / g.cell)), S = this.slope = new Float32Array(N).fill(.005), at = (i, j, k) => known(i, j) ? z[j * nx + i] : z[k]; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (state[k]) S[k] = Math.max(.005, Math.hypot(at(i + w, j, k) - at(i - w, j, k), at(i, j + w, k) - at(i, j - w, k)) / (2000 * w * g.cell)); }
  }
}
/** What has soaked in (mm) after t hours of rain p mm/h on one surface, and what was left on top. Horton: a dry surface drinks fast (f0) and slows down to fc. */
export function soak(w, p, t) {
  const { f0, fc, kd } = w, F = x => fc * x + (f0 - fc) / kd * (1 - Math.exp(-kd * x)), f = fc + (f0 - fc) * Math.exp(-kd * t); if (p <= 0 || t <= 0) return { took: 0, room: 0, left: 0, rate: 0 }; const tp = p >= f0 ? 0 : p <= fc ? 1e9 : -Math.log((p - fc) / (f0 - fc)) / kd;
  const left = t > tp ? p * (t - tp) - (F(t) - F(tp)) : 0; return { took: p * t - left, room: F(t), left, rate: Math.max(0, p - f) }; // room: what it could have taken, also from neighbours
}

// ---------- the ground as the weather leaves it
export class Wet {
  constructor(g, cls, basin) { this.g = g; this.cls = cls; this.basin = basin ?? new Basin(g, cls); const N = g.nx * g.ny; this.film = new Float32Array(N); this.pond = new Float32Array(N); this.mu = new Float32Array(N); this.raise = new Float32Array(N); this.icy = new Uint8Array(N); this.sat = new Float32Array(CLASSES.length); this.deep = new Float64Array(CLASSES.length); this.set(CALM); }
  set(o) {
    const w = this.w = { ...CALM, ...o }, B = this.basin, { have, dep, D } = B, T = TABLE, hours = w.minutes / 60, dry = w.after / 60, cold = w.temp <= 0, falls = w.rain > 0 && w.after <= 0, ice = this.ice = cold && w.rain > 0 && w.after > 0; // rain that fell before the frost has frozen
    const white = this.white = cold && !ice ? w.snow + w.rain * hours * T.snow.cm_per_mm : w.snow, P = cold && !ice ? 0 : w.rain; // below zero it snows
    const air = T.dries * (1 + w.wind / 5) * clamp(w.temp / 15, .2, 2); this.stick = falls && !cold ? 1 : line(T.stick, Math.min(0, w.temp)); // air: mm/h that dry up. stick: how much better ice holds a foot at rest than one that slides
    this.balance = { rain: 0, soaked: 0, film: 0, pond: 0, ran: 0 }; const S = have.map(c => { const q = T.water[CLASSES[c]], s = soak(q, P, hours), held = Math.min(q.store, s.left), y = T.soil[CLASSES[c]]; this.deep[c] = !y || w.temp < -1 ? 0 : y.loose ? y.most : Math.min(y.most, w.soft / 100 + s.took / (1000 * q.porosity * (1 - q.s0))); this.sat[c] = clamp(q.s0 + (1 - q.s0) * Math.min(1, s.took / (1000 * q.porosity * (1 - q.s0) * q.layer)) * Math.exp(-dry * q.drain), 0, 1); return { ...s, q, held, extra: s.left - held, film: Math.max(0, held - dry * air) }; });
    // hollows: what runs in, less what their own floor drinks; what does not fit goes on to the next one
    const V = this.V = new Float64Array(D + 1), ran = new Float64Array(D + 1); let lost = 0, drunk = 0; have.forEach((_, c) => { lost += B.edge[c] * S[c].extra; }); for (let d = D; d; d--) { let v = ran[d], drink = 0; have.forEach((_, c) => { v += B.feed[c][d] * S[c].extra + B.own[c][d] * (S[c].left > 0 ? S[c].extra : 0); drink += B.own[c][d] * Math.max(0, S[c].room - S[c].took); }); drunk += Math.min(v, drink); v = Math.max(0, v - drink); const over = Math.max(0, v - B.cap[d]); v -= over; if (B.down[d]) ran[B.down[d]] += over; else lost += over; let gone = 0; have.forEach((_, c) => { gone += B.own[c][d] * dry * (S[c].q.fc + air); }); V[d] = Math.max(0, v - gone); }
    this.pond.fill(0); { const { cells, z } = B; let a = 0; while (a < cells.length) { const d = dep[cells[a]]; let b = a, sum = 0, n = 0; const v = V[d]; while (b < cells.length && dep[cells[b]] === d) b++; if (v > 0) { for (let i = a; i < b; i++) { const h = z[cells[i]]; if (n * h - sum >= v) break; sum += h; n++; } const top = (v + sum) / n; for (let i = a; i < a + n; i++) this.pond[cells[i]] = (top - z[cells[i]]) / 1000; } a = b; } }
    const { mu, film, pond, raise, g } = this, state = g.state, cell = g.cell, N = B.N, run = have.map((_, c) => falls && !cold ? S[c].rate / 3.6e6 * cell : 0); this.raised = false;
    const rough = have.map(c => T.water[CLASSES[c]].manning), hold = have.map(c => this.hold(c)), flows = run.some(v => v > 0), C = have.length;
    for (let k = 0; k < N; k++) {
      film[k] = 0; raise[k] = 0; this.icy[k] = 0; if (!state[k]) { mu[k] = T.dry; continue; } const c = B.slot[this.cls[k]]; let h = S[c].film; if (flows && !dep[k]) { let q = 0; for (let i = 0; i < C; i++) q += run[i] * B.rise[i][k]; if (q > 0) h += 1000 * (rough[c] * q / Math.sqrt(B.slope[k])) ** .6; } film[k] = h;
      if (white > 0) { raise[k] = white / 100; this.raised = true; } else if (ice && pond[k] > 0) { raise[k] = pond[k]; this.raised = true; }
      mu[k] = hold[c](h + 1000 * pond[k]); this.icy[k] = this.iced ? 1 : 0;
    }
    // where every drop went, in mm times cells
    const bal = this.balance; bal.soaked = drunk; bal.ran = lost; bal.rain = B.known * P * hours; have.forEach((c, i) => { const n = B.count[i]; bal.soaked += n * S[i].took; bal.film += n * S[i].held; }); for (let d = 1; d <= D; d++) bal.pond += V[d];
    this.wetPart = 0; this.pondPart = 0; this.deepest = 0; for (let k = 0; k < N; k++) if (state[k]) { if (film[k] > .05) this.wetPart++; if (pond[k] > .002) this.pondPart++; if (pond[k] > this.deepest) this.deepest = pond[k]; } this.wetPart /= B.known; this.pondPart /= B.known; return this;
  }
  /** Friction of a rubber foot that slides. c: surface, mm: water over it. Between the published states it changes evenly with the logarithm of the film; soil also changes with the water inside it. */
  grip(c, mm) { return this.hold(c)(mm); }
  /** The same as a function of the water alone, for every cell of one surface. Leaves in `iced` whether that is ice. */
  hold(c) {
    const T = TABLE, { w, white } = this, name = CLASSES[c], m = T.grip[name], K = T.film[T.smooth.includes(name) ? 'smooth' : 'rough'], pick = s => { const [a, b, c] = m[s]; return w.grip < .5 ? a + 2 * w.grip * (b - a) : b + (2 * w.grip - 1) * (c - b); }, same = v => () => { this.iced = false; return v; };
    if (white > .2) return same(pick('snow') * (w.temp > -1 ? T.snow.wet : 1)); const dry = pick(w.dust && m.dusty ? 'dusty' : 'dry'); if (w.temp <= 0) { const ice = line(T.ice, w.temp) * (.6 + .8 * w.grip), frost = pick('frost'); return mm => { this.iced = mm > K[1]; return this.iced ? ice : w.frost || mm > K[0] ? frost : dry; }; }
    const soil = T.soils.includes(name), base = soil ? line([[.3, dry], [.6, pick('damp')], [.95, pick('wet')]], this.sat[c]) : dry, L = [[Math.log(K[0]), base], [Math.log(K[1]), soil ? base : pick('damp')], [Math.log(K[2]), pick('wet')], [Math.log(K[3]), pick('flooded')]]; this.iced = false; return mm => mm <= K[0] ? base : line(L, Math.log(mm));
  }
  at(x, y) { const g = this.g, i = clamp(Math.floor((x - g.x0) / g.cell), 0, g.nx - 1), j = clamp(Math.floor((y - g.y0) / g.cell), 0, g.ny - 1); return j * g.nx + i; }
  /** The ground with the snow or the frozen puddles on top, the surface a robot meets first. */
  surface() { if (!this.raised) return this.g; const z = this.g.z.slice(); for (let k = 0; k < z.length; k++) z[k] += this.raise[k]; return { ...this.g, z }; }
  /** The same ground in other weather, without working out again where water runs. floor: an even ground of the same size, which keeps surface, water and grip of every cell but not the edges of snow and ice. dry: hard and dry with the usual grip everywhere. */
  twin(w = this.w, { floor, dry } = {}) { const o = new Wet(this.g, this.cls, this.basin); o.set(w); if (floor || dry) { o.raise.fill(0); o.raised = false; } if (floor) o.g = floor; if (dry) { o.mu.fill(TABLE.dry); for (const k of ['film', 'pond', 'icy', 'sat', 'deep']) o[k].fill(0); o.white = 0; o.ice = false; } return o; }
  /** Does any foot sink with this weather on this ground? */
  get soft() { return this.white > 0 || this.basin.have.some(c => this.deep[c] > .001); }
}
/** Straight lines between points [x, y], flat outside them. */
const line = (P, x) => { if (!P) return 1; let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; const [a, u] = P[i], [b, v] = P[i + 1]; return u + (v - u) * clamp((x - a) / (b - a), 0, 1); };

// ---------- ground that gives way: the footprint code of soil.js with another law in every cell
const DEEP = .25, RIM = .01, VRIM = .3;
export class SoftGround extends Soil {
  constructor(mj, m, d, feet, wet) {
    { const h = m.geom_dataid[0], n = m.hfield_nrow[h] * m.hfield_ncol[h], S = m.hfield_size, q = m.hfield_data, a = S[4 * h + 2], b = a + DEEP; for (let i = 0; i < n; i++) q[i] = (q[i] * a + DEEP) / b; S[4 * h + 2] = b; m.geom_pos[2] -= DEEP; m.geom_aabb[2] = (b - S[4 * h + 3]) / 2; m.geom_aabb[5] = (b + S[4 * h + 3]) / 2; m.geom_rbound[0] = Math.hypot(S[4 * h], S[4 * h + 1], Math.max(b, S[4 * h + 3])); /* MuJoCo looks for contacts inside these bounds only: left as they were, they end 25 cm under the highest cell, and on level ground the feet fall through */ } // room under the lowest cell, or no foot could sink there
    super(mj, m, d, feet, 'firm'); this.wet = wet; this.caps = new Map(); this.bodies = feet.map(f => m.geom_bodyid[f.geom]); this.shin = new Map(); feet.forEach(f => { let b = m.geom_bodyid[f.geom]; const of = [b]; while (b > 0 && !m.body_jntnum[b]) of.push(b = m.body_parentid[b]); for (let i = 0; i < m.ngeom; i++) if (i !== f.geom && of.includes(m.geom_bodyid[i])) this.shin.set(i, f); }); this.pull = feet.map(() => 0); this.change();
  }
  /** Strength of every surface for the weather now. */
  change() {
    const { wet } = this, T = TABLE; this.laws = CLASSES.map((c, i) => { const s = T.soil[c]; if (!wet.basin.have.includes(i) || !(wet.deep[i] > 0)) return null; return { k: s.k * line(s.wet, wet.sat[i]), n: s.n, most: wet.deep[i], suck: s.suck * line(s.suckWet, wet.sat[i]) }; });
    if (wet.white > 0) { const s = T.snow, q = wet.w.temp > -1 ? s.wetK : 1; this.snow = { k: s.k * q, n: s.n, most: wet.white / 100 * (1 - s.fresh / s.packed), suck: 0 }; } else this.snow = null;
  }
  cap(f, n) { const q = `${f.r}|${n}`; if (!this.caps.has(q)) { const was = this.n; this.n = n; this.caps.set(q, this.zz.map(z => this.unit(f.r, z))); this.n = was; } return this.caps.get(q); }
  here(i, j) { const { g, cls } = this.wet, R = split(g.cell); return this.snow || this.laws[cls[Math.min(g.ny - 1, Math.round(i / R)) * g.nx + Math.min(g.nx - 1, Math.round(j / R))]]; }
  law(f, F, i, j) { const s = i == null ? null : this.here(i, j); if (!s) return 0; const L = this.cap(f, s.n), c = F / s.k, z = this.zz; let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m] < c) a = m + 1; else b = m; } return Math.min(s.most, a === 0 ? 0 : a >= L.length ? z.at(-1) : z[a - 1] + (z[a] - z[a - 1]) * (c - L[a - 1]) / (L[a] - L[a - 1])); }
  /** The lower leg follows its foot into the hole: the rim gives way and carries nothing, or it would hold the robot up like hard ground. */
  side(o, c) {
    const f = this.shin.get(o), [x, y, z] = c.pos; if (!f || c.dist >= 0) return; const p = this.d.geom_xpos; if (Math.hypot(p[3 * f.geom] - x, p[3 * f.geom + 1] - y) > .15) return; const u = (x - this.pos[0] + this.rx) / this.dx, v = (y - this.pos[1] + this.ry) / this.dy, i = Math.floor(v + .5), j = Math.floor(u + .5); if (i < 2 || i >= this.nr - 2 || j < 2 || j >= this.nc - 2) return;
    const s = this.here(i, j); if (s) this.press(i, j, u, v, Math.max(this.sourceZ(x, y) - s.most, p[3 * f.geom + 2] - f.r, z + c.dist / 2 - VRIM * this.dt), RIM); // never deeper than the foot itself: how deep that goes is the law's part
  }
  /** Mud holds a foot that is being lifted. Below the old surface it pulls down with suck times the contact area, less and less over the first `reach` metres. */
  hold() {
    const { d, feet } = this, X = d.xfrc_applied, P = d.geom_xpos, C = d.xipos; feet.forEach((f, q) => {
      const b = this.bodies[q], x = P[3 * f.geom], y = P[3 * f.geom + 1], z = P[3 * f.geom + 2], v = clamp(Math.floor((y - this.pos[1] + this.ry) / this.dy + .5), 0, this.nr - 1), u = clamp(Math.floor((x - this.pos[0] + this.rx) / this.dx + .5), 0, this.nc - 1), s = this.here(v, u); let F = 0;
      if (s && s.suck > 0) { const deep = this.sourceZ(x, y) - (z - f.r), floor = this.rut(v, u); if (f.now > 1) { f.low = z; f.sunk = Math.min(floor, f.r); } else if (f.low != null && deep > 0 && f.sunk > .001) { const up = z - f.low; if (up > TABLE.mud.reach) f.low = null; else if (up > 0) F = s.suck * Math.PI * (2 * f.r * f.sunk - f.sunk * f.sunk) * (1 - up / TABLE.mud.reach); } }
      this.pull[q] = F; X[6 * b + 2] = -F; X[6 * b + 3] = -(y - C[3 * b + 1]) * F; X[6 * b + 4] = (x - C[3 * b]) * F; // the pull acts at the foot, MuJoCo wants it at the middle of the body
    });
  }
  step() { super.step(); this.hold(); }
  restore() { super.restore(); for (const f of this.feet) { f.low = null; f.sunk = 0; f.now = 0; } }
}

/** The same random numbers in the page and in Python. */
export class Dice { constructor(s = 1) { this.s = (s >>> 0) || 1; for (let i = 0; i < 8; i++) this.u(); } u() { let x = this.s; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; this.s = x >>> 0; return this.s / 4294967296; } n() { return Math.sqrt(-2 * Math.log(1 - this.u() * .999999999)) * Math.cos(2 * Math.PI * this.u()); } }
/** Weather drawn by chance: level 0 mild .. 1 severe, the same seed gives the same weather here and in Python. Heavy rain, storm and frost only come at the higher levels. */
export function randomWeather(level, seed) {
  const L = clamp(level, 0, 1), D = new Dice(seed), u = (a, b) => a + (b - a) * D.u(), r = (v, n) => Math.round(v * 10 ** n) / 10 ** n, w = { ...CALM, seed }; w.from = r(u(0, 360), 0); w.grip = r(u(.5 - .5 * L, .5 + .5 * L), 2); w.wind = r(Math.min(30, Math.sqrt(-Math.log(1 - D.u() * .999)) * (2 + 12 * L)), 1); w.temp = r(u(3, 30), 0); const kind = D.u(), frost = .3 * L;
  if (kind < frost) { w.temp = r(u(-12, 0), 0); const f = D.u(); if (f < .4) { w.rain = r(u(1, 10), 1); w.minutes = r(u(10, 90), 0); w.after = r(u(5, 60), 0); } else if (f < .75) w.snow = r(u(1, 3 + 17 * L), 0); else w.frost = 1; }
  else if (kind < frost + .55) { w.rain = r(Math.exp(u(Math.log(.5), Math.log(2 + 98 * L))), 1); w.minutes = r(u(5, 180), 0); if (D.u() < .25) w.after = r(u(5, 120), 0); }
  else if (D.u() < .3) w.dust = 1;
  w.soft = r(Math.max(0, u(-2 - 10 * L, 2 + 10 * L)), 0); if (D.u() < .1 + .2 * L) w.fog = r(Math.exp(u(Math.log(300 - 270 * L), Math.log(1000))), 0); return w;
}

// ---------- wind
/** How much of the wind is left behind the solid blocks, cell by cell on a 20 cm grid. A block of height H shelters about 10 H downwind. */
export function shelter(g, from) {
  const q = Math.max(1, Math.round(.2 / g.cell)), nx = Math.ceil(g.nx / q), ny = Math.ceil(g.ny / q), c = g.cell * q, H = new Float32Array(nx * ny), out = new Float32Array(nx * ny).fill(1), ux = Math.cos(from * Math.PI / 180), uy = Math.sin(from * Math.PI / 180), W = TABLE.wind; const low = (x, y) => { const i = clamp(Math.floor((x - g.x0) / g.cell), 0, g.nx - 1), j = clamp(Math.floor((y - g.y0) / g.cell), 0, g.ny - 1); return g.z[j * g.nx + i]; };
  for (const b of g.boxes) { const r = Math.hypot(b[2], b[3]), turned = b[6] || 0, X = turned ? r : b[2], Y = turned ? r : b[3], h = b[5] - low(b[0] + 1e-4, b[1] + 1e-4); for (let j = Math.max(0, Math.floor((b[1] - Y - g.y0) / c + .001)); j <= Math.min(ny - 1, Math.floor((b[1] + Y - g.y0) / c - .001)); j++) for (let i = Math.max(0, Math.floor((b[0] - X - g.x0) / c + .001)); i <= Math.min(nx - 1, Math.floor((b[0] + X - g.x0) / c - .001)); i++) if (h > H[j * nx + i]) H[j * nx + i] = h; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = 1; k <= 60; k++) { const a = Math.floor(i + .5 + k * ux), b = Math.floor(j + .5 + k * uy); if (a < 0 || b < 0 || a >= nx || b >= ny) break; const h = H[b * nx + a]; if (h > .3) { const v = W.shade * Math.exp(-k * c / (W.reach * h)); if (v > s) s = v; } } out[j * nx + i] = 1 - s; } return { nx, ny, c, out };
}
export class Wind {
  constructor(w, box, rob, g) { // box: [low, high] corners of the trunk in its own axes; rob: { leg, kind }
    this.w = w; this.g = g; const W = TABLE.wind, [a, b] = box, l = b.map((v, i) => Math.max(.02, v - a[i])), legs = rob.kind === 'quad' ? 4 : rob.kind === 'biped' ? 2 : 0, side = legs * W.leg * rob.leg * rob.leg; // legs: `leg` of their length wide. From the front one hides the other on four legs. A trunk fills `fill` of its box
    this.area = [W.fill * l[1] * l[2] + (legs > 2 ? .5 : 1) * side, W.fill * l[0] * l[2] + side, W.fill * l[0] * l[1]]; this.mid = a.map((v, i) => (v + b[i]) / 2); const u = this.ustar = W.kappa * w.wind / Math.log(10 / W.z0); this.sig = W.gust.map(v => v * u * w.gust); this.rho = 1.225 * 288.15 / (273.15 + w.temp);
    this.shade = w.wind > 0 ? shelter(g, w.from) : null; this.to = [-Math.cos(w.from * Math.PI / 180), -Math.sin(w.from * Math.PI / 180)]; this.restart();
  }
  restart() { this.dice = new Dice(this.w.seed * 7919 + 17); this.s = [0, 1, 2].map(() => this.dice.n()); this.v = [0, 0, 0]; this.F = [0, 0, 0]; this.part = 1; }
  /** Mean wind at a height over the ground: the log law. */
  mean(h) { const W = TABLE.wind; return this.ustar / W.kappa * Math.log(Math.max(h, 2 * W.z0) / W.z0); }
  /** dt later, at x, y, h over the ground: a gust is about `length` h^.35 metres long and passes with the mean wind. */
  blow(dt, x, y, h) {
    const { w, s, sig, dice, to, shade } = this; if (!(w.wind > 0)) return this.v; const U = this.mean(h), W = TABLE.wind, T = Math.max(.2, W.length * h ** .35 * W.z0 ** -.063 / U), t = [T, .3 * T, .1 * T]; for (let i = 0; i < 3; i++) { const a = Math.exp(-dt / t[i]); s[i] = a * s[i] + Math.sqrt(1 - a * a) * dice.n(); }
    const i = clamp(Math.floor((x - this.g.x0) / shade.c), 0, shade.nx - 1), j = clamp(Math.floor((y - this.g.y0) / shade.c), 0, shade.ny - 1), p = this.part = shade.out[j * shade.nx + i], along = Math.max(-.2 * U, U + sig[0] * s[0]), across = sig[1] * s[1]; // the wind near the ground hardly ever turns right round
    this.v = [p * (along * to[0] - across * to[1]), p * (along * to[1] + across * to[0]), p * sig[2] * s[2] * Math.min(1, h)]; return this.v;
  }
  /** Push on a body that moves with v and is turned by R (rows), in world axes. */
  push(v, R) { const V = this.v, r = [V[0] - v[0], V[1] - v[1], V[2] - v[2]], n = Math.hypot(...r), b = [0, 1, 2].map(i => R[i] * r[0] + R[3 + i] * r[1] + R[6 + i] * r[2]), f = b.map((q, i) => .5 * this.rho * TABLE.wind.cd * this.area[i] * n * q); return this.F = [0, 1, 2].map(i => R[3 * i] * f[0] + R[3 * i + 1] * f[1] + R[3 * i + 2] * f[2]); }
}

// ---------- what the simulated sensors meet
/** wet: { film (mm), pond (m), white (cm), ice } of the same weather, or null. fog of rain, false echoes of drops, wet ground that sends less back, snow that hides the ground. */
export function sight(w, wet, state) {
  if (isCalm(w)) return null; const q = TABLE.sight, R = w.after > 0 ? 0 : w.rain, eq = w.temp <= 0 ? R * q.snow ** (1 / q.rain[1]) : R, [a, b] = q.ghost, [u, v] = q.ghostAt, N = state.length; let mm = null, raise = null; // eq: the rain that dims the beam as much as this snowfall
  if (wet && w.temp > 0 && !wet.white) { mm = new Float32Array(N); for (let k = 0; k < N; k++) mm[k] = wet.film[k] + 1000 * wet.pond[k]; } if (wet && (wet.white > 0 || wet.ice)) { raise = new Float32Array(N); for (let k = 0; k < N; k++) if (state[k]) raise[k] = wet.white > 0 ? wet.white / 100 : wet.pond[k]; }
  return { alpha: q.rain[0] * eq ** q.rain[1] + (w.fog > 0 ? q.fog / w.fog : 0), ghost: eq > 0 ? Math.min(b, a * (eq / u) ** (Math.log(b / a) / Math.log(v / u))) : 0, drop: Math.min(.5, q.drop * (w.temp <= 0 ? q.snow : 1) * R), sound: q.sound[2] / (q.sound[0] + q.sound[1] * w.temp), mm, raise };
}
/** Share of the light that wet ground still sends back. mm: water on it, face: how squarely the ray meets it. */
export const kept = (mm, face) => 1 - Math.min(1, mm / TABLE.sight.wet_mm) * (1 - line(TABLE.sight.keep, Math.acos(Math.min(1, Math.abs(face))) * 180 / Math.PI));

// ---------- all of it on one MuJoCo model
export class Weather {
  constructor(sim, w, wet, box) { this.sim = sim; this.wet = wet; this.box = box; const { m } = sim; this.EVERY = 5; this.k = 0; this.root = 1; const own = []; for (let i = 0; i < m.ngeom; i++) if (m.geom_bodyid[i] > 0) own.push(i); this.own = own; this.was = new Float64Array(2 * own.length); this.slid = new Uint8Array(own.length); for (let i = 0; i < m.ngeom; i++) if (m.geom_bodyid[i] === 0) m.geom_friction[3 * i] = .01; this.set(w); } // MuJoCo takes the larger friction of two things that touch: the ground steps back, the robot's parts carry the value of the cell they are over
  set(w) { this.w = { ...CALM, ...w }; this.wind = new Wind(this.w, this.box, { leg: this.sim.set.leg, kind: this.sim.an.kind }, this.sim.g.over ?? this.sim.g); this.sim.soil?.change?.(); this.restart(); }
  /** The same gusts again, when the robot is set down anew. */
  restart() { this.wind.restart(); this.k = 0; this.slid.fill(0); this.own.forEach((g, i) => { for (const a of [0, 1]) this.was[2 * i + a] = this.sim.d.geom_xpos[3 * g + a]; }); this.feel(); }
  /** Friction of every part from the cell it is over. On ice a part that rests holds better than one that slides: it lets go above 15 cm/s and holds again below 5. */
  feel() {
    const { m, d, dt } = this.sim, F = m.geom_friction, P = d.geom_xpos, { wet, own, was, slid } = this, far = dt * this.EVERY; for (let n = 0; n < own.length; n++) {
      const i = own[n], x = P[3 * i], y = P[3 * i + 1], k = wet.at(x, y); let u = wet.mu[k]; if (wet.icy[k]) { const v = Math.hypot(x - was[2 * n], y - was[2 * n + 1]) / far; if (v > .15) slid[n] = 1; else if (v < .05) slid[n] = 0; if (!slid[n]) u *= wet.stick; } was[2 * n] = x; was[2 * n + 1] = y; F[3 * i] = Math.max(.01, u);
    }
  }
  step() { // after every mj_step
    if (this.k++ % this.EVERY) return; this.feel(); if (!(this.w.wind > 0)) return; const { d, m, dt, g } = this.sim, q = d.qpos, V = d.qvel, k = this.wet.at(q[0], q[1]), [a, b, c, e] = [q[3], q[4], q[5], q[6]], R = [1 - 2 * (c * c + e * e), 2 * (b * c - a * e), 2 * (b * e + a * c), 2 * (b * c + a * e), 1 - 2 * (b * b + e * e), 2 * (c * e - a * b), 2 * (b * e - a * c), 2 * (c * e + a * b), 1 - 2 * (b * b + c * c)];
    this.wind.blow(dt * this.EVERY, q[0], q[1], Math.max(.05, q[2] - g.z[k])); const F = this.wind.push([V[0], V[1], V[2]], R), M = this.wind.mid, o = 3 * this.root, r = [0, 1, 2].map(i => q[i] + R[3 * i] * M[0] + R[3 * i + 1] * M[1] + R[3 * i + 2] * M[2] - d.xipos[o + i]), X = d.xfrc_applied, n = 6 * this.root; // at the middle of the trunk
    X[n] = F[0]; X[n + 1] = F[1]; X[n + 2] = F[2]; X[n + 3] = r[1] * F[2] - r[2] * F[1]; X[n + 4] = r[2] * F[0] - r[0] * F[2]; X[n + 5] = r[0] * F[1] - r[1] * F[0];
  }
  /** What the robot meets right now, for the page and for a learner that is allowed to know. */
  now() { const { d, soil } = this.sim, q = d.qpos, k = this.wet.at(q[0], q[1]), F = this.wind.F; return { mu: this.wet.mu[k], cls: CLASSES[this.wet.cls[k]], film: this.wet.film[k], pond: this.wet.pond[k], wind: Math.hypot(...this.wind.v), push: Math.hypot(F[0], F[1]), part: this.wind.part, pull: soil?.pull ? Math.max(...soil.pull) : 0 }; }
}
