// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What does a policy live on? Nobody can read that off a network, and hardly anybody reads it off code that an AI wrote. But it can be tried:
// one thing the policy sees is covered up (cover.js) while the robot walks, and the robot is watched. The inside of a network stays a black box; what goes in and what comes out is measured.
import { Sim } from './sim.js'; import { dress, PLAIN } from './stack.js'; import { senses, cover } from './cover.js'; import { luck, nudge, bearing, even } from './why.js'; import { TERMS } from './policy.js';

/** The rule. START: seconds before the cover comes down. WALK: seconds after it. FEW, MANY: runs per thing. SURE: chance that a difference in falls is luck. SLOW: a smaller share of the usual way than this counts as worse. ASK: seconds per speed asked for, STEPS: shares of the top speed. */
export const TRY = { START: 2, WALK: 6, FEW: 4, MANY: 6, SURE: .01, SLOW: .8, ASK: 5, STEPS: [0, .25, .5, .75, 1], TOP: 1.5 }, FORMAT = 'real2dsim-look/1';
const fallen = q => q.filter(r => r.fell).length, mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

/** The runs. c: { mj, g, rob, an, opt, at: [x, y, yaw], mind(sim): puts the controller on, reads: null or a function that gives the numbers of the input a JavaScript policy has touched, net: the network, when it has no memory } */
export class Look {
  mj; g; rob; an; opt; mind; at; net; reads;
  constructor(c) { Object.assign(this, c); this.sims = {}; }
  sim(flat) { return this.sims[flat ? 'flat' : 'real'] ||= new Sim(this.mj, flat ? even(this.g) : this.g, this.rob, { ...this.opt, an: this.an, like: this.sims.real || this.sims.flat }); }
  set(flat, kind) { const s = this.sim(flat), W = this.g.walk; this.mind(s); s.place(...(this.at || [W[0][1], W[0][2], null])); this.mind(s); dress(s, { guide: { kind }, others: { kind: 'hold' }, motors: PLAIN }); return s; }
  /** Which body stands at the end of every leg. */
  soles(s) { const { m } = s, name = Array.from({ length: m.nbody }, (_, i) => { const b = m.body(i), t = b.name; b.delete?.(); return t; }), feet = s.an.kind === 'quad' ? s.feet() : []; return (s.an.legs || []).map((l, i) => feet.length === s.an.legs.length ? m.geom_bodyid[feet[i].geom] : name.indexOf(l.end.name)); }
  /** Along the path of the ground, with one thing covered after the first seconds. */
  * walk({ hide, seed, flat, close }) {
    const s = this.set(flat, 'path'); nudge(s, seed); const K = Math.round(TRY.START / .002), E = K + Math.round(TRY.WALK / .002), film = [], nq = 7 + s.n, steps = [], soles = close ? this.soles(s) : null, lo = new Array(s.n).fill(1e9), hi = new Array(s.n).fill(-1e9), seen = []; let at0 = null, off = 0, tilt = 0, n = 0;
    while (s.k < E && !s.fallen) {
      if (s.k === K) { at0 = s.dist; if (hide) cover(s, [hide]); } if (close && s.k > 500 && s.k % 250 === 0 && s.ctl?.P && seen.length < 12) seen.push({ s: s.read(), cmd: s.cmd.slice(), c: { last: s.ctl.last.slice(), ph: s.ctl.ph.slice(), k: s.ctl.k, extra: s.ctl.extra, past: s.ctl.past } });
      s.step(); if (s.k > K && s.k % 50 === 0) { off = Math.max(off, s.off ?? 0); tilt = Math.max(tilt, Math.acos(Math.min(1, Math.max(-1, -s.state.g[2]))) * 57.3); }
      if (s.k % 20 === 0) for (let j = 0; j < nq; j++) film.push(s.d.qpos[j]);
      if (close && s.k > K && s.k % 10 === 0) { const on = new Set(); bearing(s, (_, b) => on.add(b)); steps.push(...soles.map(b => on.has(b) ? 1 : 0)); for (let j = 0; j < s.n; j++) { const v = s.d.qpos[7 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; } }
      if (++n % 50 === 0) yield null;
    }
    return { hide: hide || null, seed, fell: s.fallen === 'fell' || s.fallen === 'unstable', end: s.fallen || '', t: s.k * .002, way: at0 == null ? 0 : s.dist - at0, off, tilt, film: Float32Array.from(film), ...(close ? { steps: Uint8Array.from(steps), legs: soles.length, swing: lo.map((v, j) => hi[j] - v), dead: this.dead(s, seen) } : {}) };
  }
  /** Things a policy gets but does not use: covering them does not change a single digit of what it puts out. */
  dead(s, seen) {
    const c = s.ctl, all = senses(c); if (this.reads) { const got = this.reads(); return all.filter(o => o.at != null && !Array.from({ length: o.n }, (_, i) => got.has(o.at + i)).some(Boolean)).map(o => o.key); } if (!c?.P || !this.net || !seen.length) return null;
    const out = (q, key) => { cover(s, key ? [key] : null); Object.assign(c, { ...q.c, past: q.c.past }); return Array.from(this.net.run(c.input(q.s, q.cmd), 0)); }, same = all.filter(o => seen.every(q => { const a = out(q), b = out(q, o.key); return a.every((v, i) => v === b[i]); })).map(o => o.key); cover(s, null); return same;
  }
  /** On an even floor, asked for one speed: what comes of it? */
  * asked({ cmd }) {
    const s = this.set(true, 'hand'); let n = 0, k = 0; const v = [0, 0, 0], p0 = s.d.qpos.slice(0, 2); while (s.k < TRY.ASK / .002 && !s.fallen) { s.cmd = cmd; s.step(); if (s.k > .4 * TRY.ASK / .002 && s.k % 10 === 0) { const { qpos: q, qvel: V } = s.d, y = Math.atan2(2 * (q[3] * q[6] + q[4] * q[5]), 1 - 2 * (q[5] ** 2 + q[6] ** 2)); v[0] += V[0] * Math.cos(y) + V[1] * Math.sin(y); v[1] += V[1] * Math.cos(y) - V[0] * Math.sin(y); v[2] += V[5]; k++; } if (++n % 50 === 0) yield null; }
    return { cmd, got: v.map(q => q / (k || 1)), fell: !!s.fallen && s.fallen !== 'outside', moved: Math.hypot(s.d.qpos[0] - p0[0], s.d.qpos[1] - p0[1]) };
  }
  /** One piece of work: { do: 'who' } | { do: 'walk', hide, seed, flat, close } | { do: 'asked', cmd } */
  * job(j) {
    if (j.do === 'walk') return yield* this.walk(j); if (j.do === 'asked') return yield* this.asked(j); const s = this.set(false, 'path'), c = s.ctl, P = c?.P, hi = P?.cmd?.hi, top = hi ? hi.map((v, i) => Math.min(v, Math.abs(P.cmd.lo[i]) || v)) : [c?.vmax ?? .5, s.an.kind === 'wheels' ? 0 : .3, .8];
    return { senses: senses(c), top: [Math.min(TRY.TOP, hi?.[0] ?? top[0]), Math.min(.5, top[1]), Math.min(1, top[2])], kind: s.an.kind, legs: (s.an.legs || []).map(l => l.end.name), joints: s.set.joints.map(q => q.name), drives: P ? P.acts.filter(a => !a.left).map(a => a.j) : null, hz: c?.hz ?? null, size: P?.size ?? null, n: P?.n ?? null };
  }
  free() { for (const s of Object.values(this.sims)) s.free(); this.sims = {}; }
}

/** How the feet take turns: share of the time on the ground, steps a second, and which feet go together (-1 .. 1). steps: one row per 20 ms. */
export function gait(steps, legs) {
  const n = legs ? steps.length / legs : 0; if (n < 50) return null; const col = i => Array.from({ length: n }, (_, k) => steps[k * legs + i]), C = Array.from({ length: legs }, (_, i) => col(i)), on = C.map(mean), beat = C.map(c => { let k = 0; for (let i = 3; i < n; i++) if (c[i] && !c[i - 1] && !c[i - 2]) k++; return k / (n * .02); });
  const pair = (a, b) => { const x = mean(C[a]), y = mean(C[b]), s = mean(C[a].map((v, i) => (v - x) * (C[b][i] - y))), d = Math.sqrt(x * (1 - x) * y * (1 - y)); return d > 1e-6 ? s / d : 0; };
  return { on, beat, name: Math.max(...beat) < .3 ? 'still' : legs === 2 ? (pair(0, 1) < -.3 ? 'walk' : pair(0, 1) > .5 ? 'hop' : 'mixed') : legs === 4 ? (pair(0, 3) + pair(1, 2) > 1 ? 'trot' : pair(0, 1) + pair(2, 3) > 1 ? 'bound' : pair(0, 2) + pair(1, 3) > 1 ? 'pace' : 'mixed') : 'mixed' };
}

/** Decides what to run and what it means. ask(job): a promise of the result of one job, tell(answer so far). */
export async function inspect(ask, tell = /** @type {(answer: any) => void} */ (() => { })) {
  const out = { format: FORMAT, rule: TRY, who: null, flat: false, base: null, senses: [], asked: [], gait: null, swing: null, dead: null, ok: null, busy: ['who'], runs: 0 }; const who = out.who = await ask({ do: 'who' }); out.senses = who.senses.map(o => ({ ...o, is: null, fell: 0, runs: 0 })); out.busy = ['base']; tell(out); if (!who.senses.length) { out.ok = false; out.busy = []; tell(out); return out; }
  const seeds = Array.from({ length: TRY.MANY }, (_, i) => i + 1), base = async flat => { const q = await Promise.all(seeds.map(async seed => { const r = await ask({ do: 'walk', seed, flat, close: seed === 1 }); out.runs++; tell(out); return r; })); return q; };
  let q = await base(false); out.real = { fell: fallen(q), n: q.length }; if (fallen(q) > 1) { out.flat = true; tell(out); q = await base(true); } const first = q[0], B = [fallen(q), q.length], ways = q.filter(r => !r.fell).map(r => r.way); out.base = { fell: B[0], n: B[1], way: mean(ways), low: Math.min(...ways), high: Math.max(...ways), show: first }; out.gait = gait(first.steps, first.legs); out.steps = first.steps; out.swing = first.swing; out.dead = first.dead; out.ok = B[0] <= 1; tell(out);
  const speeds = async () => { const [v, side, turn] = who.top, L = [...TRY.STEPS.map(f => [v * f, 0, 0]), ...(side > .05 ? [[0, side, 0]] : []), ...(turn > .05 ? [[0, 0, turn]] : [])]; await Promise.all(L.map(async (cmd, i) => { out.asked[i] = await ask({ do: 'asked', cmd }); out.runs++; tell(out); })); };
  const one = async o => { // a thing covered: does the robot fall, get slower or lose the path, or does nothing change?
    const r = []; let n = TRY.FEW; out.busy.push(o.key); tell(out); while (r.length < n) { r.push(...await Promise.all(seeds.slice(r.length, n).map(async seed => { const w = await ask({ do: 'walk', hide: o.key, seed, flat: out.flat }); out.runs++; return w; }))); const f = fallen(r); o.fell = f; o.runs = r.length; o.p = luck(f, r.length, B[0], B[1]); if (n === TRY.FEW && !(f === r.length && o.p < TRY.SURE)) n = TRY.MANY; tell(out); }
    const up = r.filter(w => !w.fell), W = up.map(w => w.way), far = Math.max(...up.map(w => w.off)); o.way = W.length ? mean(W) / out.base.way : null; o.off = up.length ? far : null; o.is = o.p < TRY.SURE && o.fell >= .8 * o.runs ? 'falls' : o.fell > B[0] + 1 ? 'shaky' : W.length && (Math.max(...W) < out.base.low && o.way < TRY.SLOW || Math.min(...W) > out.base.high && o.way > 1 / TRY.SLOW) ? 'worse' : 'same'; if (o.is === 'same' && out.dead?.includes(o.key)) o.is = 'unread'; if (out.flat && /height/.test(o.name) && o.is === 'same') o.is = 'flat'; o.show = r.find(w => w.fell === (o.fell * 2 >= o.runs)) || r[0]; out.busy.splice(out.busy.indexOf(o.key), 1); tell(out);
  };
  out.busy = []; if (out.ok) await Promise.all([...out.senses.map(one), speeds()]); else await speeds(); out.busy = []; tell(out); return out;
}
