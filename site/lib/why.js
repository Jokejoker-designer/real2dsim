// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Why did the robot fall? The run is done again, each time with ONE thing taken out: the late motors, the water, the wind, the shape of the ground.
// A part is called the cause only when the robot stops falling without it, counted over several runs that differ by a hair. A reading that looks bad is never enough:
// feet also slip in runs that end well, and motors sit at their limit while a robot walks on. Those readings are given as readings.
import { dress, PLAIN } from './stack.js'; import { cover } from './cover.js'; import { Sim } from './sim.js';

/** The rule. Tightened once, after it blamed a harmless delay in 1 of 20 hidden faults, and then tried on new ones (test/why.mjs). BACK: seconds before the fall where the runs part. ON: how long a robot must stay up after the moment it fell. FIRST runs that all fall clear a part at once. SURE: chance that such a difference is luck. MANY: runs of a first count, after which at most one may still fall. MOST: with as many again, WIDE times as different from each other, where at most one more may fall, while the run itself still falls. LONG: seconds a run may last to be done again. SHAKE: how far the runs differ, rad and rad/s per joint. */
export const RULE = { BACK: 6, ON: 4, FIRST: 3, MANY: 6, MOST: 12, SURE: .001, WIDE: 3, SHAKE: [.01, .05], LONG: 180 }, FORMAT = 'real2dsim-why/1';
const choose = (n, k) => { let v = 1; for (let i = 0; i < k; i++) v = v * (n - i) / (i + 1); return v; };
/** Fisher's exact test, one side: the chance that a of n runs fall with a part and b of m without it when the part makes no difference. */
export function luck(a, n, b, m) { let s = 0; for (let k = a; k <= Math.min(n, a + b); k++) if (a + b - k <= m) s += choose(n, k) * choose(m, a + b - k); return s / choose(n + m, a + b); }
const dice = s => () => (s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), ((s ^ s >>> 14) >>> 0) / 4294967296);

/** What can be taken out, and what stands there instead. floor: an even floor. dry: hard, dry, usual grip. w: other weather. motors, others: other layers. sheet: the robot as it came, without the student's numbers. open: the policy sees everything again. pace: a share of the speed asked for. */
export const SWAPS = {
  delay: { motors: { delay: 0 } }, torque: { motors: { torque: 1 } }, stiffness: { motors: { stiffness: 1 } }, hidden: { open: true }, sheet: { sheet: true }, others: { others: true }, surface: { dry: true }, wind: { w: w => ({ ...w, wind: 0 }) }, shape: { floor: true },
  all: { floor: true, dry: true, w: w => ({ ...w, wind: 0 }), motors: PLAIN, others: true, sheet: true, open: true },
  water: { w: w => ({ ...w, rain: 0, minutes: 0, after: 0 }) }, cold: { w: w => ({ ...w, temp: 15, snow: 0, frost: 0 }) }, loose: { w: w => ({ ...w, soft: 0 }) }, dust: { w: w => ({ ...w, dust: 0 }) },
  slow: { pace: .5 }, strong: { motors: { torque: 2 } }, best: { w: w => ({ ...w, grip: 1 }) }, // best: the highest grip anyone has published for this surface in this weather
};
const LAYER = ['delay', 'torque', 'stiffness'];
/** Which parts differ from their clean state in a run, so that taking them out means something. */
export function suspects({ tape, wet, soil, plainer }) {
  const all = [tape.layers, ...tape.events.filter(e => e.layers).map(e => e.layers)], W = tape.w ? [tape.w, ...tape.events.filter(e => e.w).map(e => e.w)] : [], out = LAYER.filter(k => all.some(l => l.motors[k] !== PLAIN[k])); if (all.some(l => l.hidden?.length)) out.push('hidden'); if (plainer) out.push('sheet'); if (all.some(l => l.others.kind === 'code')) out.push('others');
  if (soil || (wet && tape.w)) out.push('surface'); if (W.some(w => w.wind > 0)) out.push('wind'); return [...out, 'shape'];
}
/** Which parts of the weather made the surface what it is. */
const parts = w => !w ? [] : [w.rain > 0 && 'water', (w.temp <= 0 || w.snow > 0) && 'cold', w.soft > 0 && 'loose', w.dust && 'dust'].filter(Boolean);

/** Everything that was asked of the robot since it was set down: enough to do the run again, number by number. */
export class Tape {
  constructor(sim, layers, w) { this.at = sim.at.slice(); this.k = sim.k; this.w = w ? { ...w } : null; this.layers = keep(layers); this.state = state(sim); this.events = []; this.now = null; }
  /** The command of this moment, when it differs from the one before. */
  cmd(k, v) { const a = this.now; if (a && a[0] === v[0] && a[1] === v[1] && a[2] === v[2]) return; this.events.push({ k, cmd: this.now = Array.from(v) }); }
  change(k, o) { this.now = null; this.events.push({ k, ...(o.layers ? { layers: keep(o.layers) } : { w: { ...o.w } }) }); }
}
const keep = l => ({ guide: { ...l.guide }, others: { ...l.others }, motors: { ...PLAIN, ...l.motors }, hidden: [...(l.hidden || [])] });

// ---------- one moment of a run, kept so that many runs can go on from it
const SIM = ['t', 'k', 's', 'dist', 'low', 'stuck', 'turn', 'k0', 'cmd', 'target', 'guideAt', 'last', 'trail', 'state', 'fallen', 'done', 'off', 'was'];
function copy(v, own) { // everything that changes while a robot walks, but not the robot, the ground and the network it belongs to
  if (v === null || typeof v !== 'object' || own.has(v) || v instanceof Map || v instanceof Set) return v; if (ArrayBuffer.isView(v)) return /** @type {any} */ (v).slice(); if (Array.isArray(v)) return v.map(q => copy(q, own)); const o = Object.create(Object.getPrototypeOf(v)); for (const k of Object.keys(v)) o[k] = copy(v[k], own); return o;
}
const fixed = s => { const c = s.ctl, w = s.weather; return new Set([s, s.mj, s.m, s.d, s.g, s.rob, s.an, s.set, s.motors, c?.P, c?.net, c?.g, c?.an, c?.set, ...(s.an.legs || []), ...(s.an.wheels || []), ...s.set.joints, w?.wet, w?.w, w?.box, w?.own, w?.wind.w, w?.wind.g, w?.wind.shade].filter(Boolean)); };
const bits = mj => { const v = mj.mjtState.mjSTATE_INTEGRATION; return v.value ?? v; };
/** The numbers of MuJoCo that decide what comes next. */
export function state(s) { const { mj, m, d } = s, b = new mj.DoubleBuffer(mj.mj_stateSize(m, bits(mj))); try { mj.mj_getState(m, d, b, bits(mj)); return { x: Float64Array.from(b.GetView()), force: Float64Array.from(d.actuator_force), mu: Float64Array.from(m.geom_friction), geom: Float64Array.from(d.geom_xpos) }; } finally { b.delete(); } }
function back(s, o) { const { mj, m, d } = s; mj.mj_setState(m, d, o.x, bits(mj)); d.actuator_force.set(o.force); d.geom_xpos.set(o.geom); m.geom_friction.set(o.mu); }
function shoot(s) { const own = fixed(s), sim = {}, w = s.weather; for (const k of SIM) sim[k] = copy(s[k], own); return { ...state(s), k: s.k, at: [s.d.qpos[0], s.d.qpos[1], Math.atan2(s.state.R[3], s.state.R[0])], sim, ctl: s.ctl && copy({ ...s.ctl }, own), queue: copy(s.motors.queue, own), weather: w && copy({ k: w.k, was: w.was, slid: w.slid, dice: w.wind.dice, s: w.wind.s, v: w.wind.v, F: w.wind.F, part: w.wind.part }, own) }; }
function resume(s, o, swap) { // the same moment again; the changed part is changed from here on
  back(s, o); const own = fixed(s); for (const k of SIM) s[k] = copy(o.sim[k], own); if (s.ctl) Object.assign(s.ctl, copy(o.ctl, own)); if (swap.motors?.delay === undefined) s.motors.queue = copy(o.queue, own);
  const w = s.weather; if (w && o.weather) { const { k, was, slid, ...wind } = copy(o.weather, own); Object.assign(w, { k, was, slid }); Object.assign(w.wind, wind); if (!(w.w.wind > 0)) s.d.xfrc_applied.fill(0); if (swap.w || swap.dry) w.feel(); }
}

/** An even floor of the size of a ground. over: the ground it stands for, whose obstacles still give shelter from the wind. */
export const even = g => ({ ...g, z: new Float32Array(g.z.length), state: new Uint8Array(g.state.length).fill(1), boxes: [], over: g });

/** Gives one robot a hair of difference: seed 1, 2, 3 … always the same one for the same number. From 7 to 12 the difference is three times as large. */
export function nudge(s, seed) { const r = dice(seed * 7919 + 13), { qpos, qvel } = s.d, w = seed > RULE.MANY && seed <= RULE.MOST ? RULE.WIDE : 1; for (let j = 0; j < s.n; j++) { qpos[7 + j] += w * RULE.SHAKE[0] * 2 * (r() - .5); qvel[6 + j] += w * RULE.SHAKE[1] * 2 * (r() - .5); } }
/** Every part of the robot that carries load on the ground or an obstacle now: f(geom, body). */
export function bearing({ m, d }, f) { const c = d.ncon; if (!c) return; const C = d.contact; for (let q = 0; q < c; q++) { const o = C.get(q), a = o.geom1, b = o.geom2, on = o.efc_address >= 0; o.delete(); const A = m.geom_bodyid[a], B = m.geom_bodyid[b]; if (on && (A === 0) !== (B === 0)) f(A ? a : b, A || B); } C.delete?.(); }

const SETTING = ['actuator_gainprm', 'actuator_biasprm', 'actuator_forcerange', 'geom_friction'];
/** What MuJoCo was given in one run: the scene, the state it started from, and then, whenever something changed, the target of every joint, the push of the wind on the trunk and the grip of every part of the robot. Also what a network read and answered. */
class Record {
  add; k0; drive; path; full; net; was; seen; set; start; own; push; grip;
  open(s, add) { const { m } = s, own = this.own = s.weather ? s.weather.own : []; Object.assign(this, { add, k0: s.k, drive: [], path: [], full: [], net: [], was: null, seen: s.ctl?.seen, set: [], start: { state: Array.from(state(s).x), model: Object.fromEntries(SETTING.map(k => [k, Array.from(m[k])])) } }); this.see(s); }
  motors(s) { this.set.push({ step: s.k - this.k0, model: Object.fromEntries(SETTING.slice(0, 3).map(k => [k, Array.from(s.m[k])])) }); }
  before(s) { const X = s.d.xfrc_applied; this.push = Array.from(X.subarray(6, 12)); this.grip = this.own.map(i => s.m.geom_friction[3 * i]); }
  after(s) {
    const row = [...s.d.ctrl.subarray(0, s.n), ...this.push, ...this.grip]; if (!this.was || row.some((v, i) => v !== this.was[i])) this.drive.push([s.k - 1 - this.k0, ...row]); this.was = row; const c = s.ctl; if (c?.P && c.seen !== this.seen) { this.seen = c.seen; this.net.push([s.k - 1 - this.k0, ...c.seen, ...c.last]); } if ((s.k - this.k0) % 10 === 0) this.see(s); if ((s.k - this.k0) % 250 === 0) this.full.push([s.k - this.k0, ...state(s).x]);
  }
  see(s) { this.path.push([s.k - this.k0, ...s.d.qpos.subarray(0, 7 + s.n)]); }
  close(s) { const J = s.set.joints.map(j => j.name), P = s.ctl?.P; return { scene: s.xml, ground: s.field(), first_step: this.k0 + this.add, steps: s.k - this.k0, ...this.start, changes: this.set, geoms: this.own, joints: J, height: s.set.height, mujoco: s.mj.mj_versionString?.() ?? '4.2.0', drive: { names: ['step', ...J.map(n => `target_${n}`), ...['fx', 'fy', 'fz', 'tx', 'ty', 'tz'].map(n => `trunk_${n}`), ...this.own.map(i => `grip_geom${i}`)], rows: this.drive }, path: { names: ['step', 'x', 'y', 'z', 'qw', 'qx', 'qy', 'qz', ...J], rows: this.path }, full: { names: ['step', ...this.start.state.map((_, i) => `s${i}`)], rows: this.full }, net: P && this.net.length ? { names: ['step', ...Array.from({ length: P.size }, (_, i) => `in_${i}`), ...Array.from({ length: P.n }, (_, i) => `out_${i}`)], rows: this.net, inputs: P.size, clip: !!P.clip_act } : null }; }
}

/** The runs. c: { mj, g, rob, an, opt: options of the Sim, wet, soil, tape, mind(sim): puts the controller on, solid: true when the controller can be stored in the middle of a run, plainer: settings of the robot without the student's numbers or null, end: { k, qpos } of the fall }.
 *  Several benches in several threads can share the work: each does the jobs it is given, judge() below decides which. */
export class Bench {
  mj; g; rob; an; opt; wet; soil; tape; mind; solid; plainer; end; floor;
  constructor(c) { Object.assign(this, c); this.sus = suspects(c); this.events = this.tape.events.filter(e => e.k < this.end.k); this.last = this.end.k + Math.round(RULE.ON / .002); this.first = this.other = this.shot = this.r0 = null; const k = this.end.k - Math.round(RULE.BACK / .002); this.mark = k > 250 && c.solid && !c.soil ? k : null; }
  /** What stands in a scene without one part. moved: grip, air and motors change on the spot, another shape or give of the ground needs a robot set down anew. */
  plan(id) {
    const swap = /** @type {any} */ (SWAPS[id] || {}), { wet, soil, tape, an } = this, w = tape.w && (swap.w ? swap.w(tape.w) : tape.w), floor = swap.floor ? this.floor ||= even(this.g) : null, mine = tape.w ? wet.twin(w, { floor, dry: swap.dry }) : null, sheet = swap.sheet ? this.plainer : null, hard = q => !q || !(q.raised || (an.kind === 'quad' && q.soft));
    return { swap, mine, floor, sheet, moved: !!(floor || sheet || (swap.dry && soil)) || (mine && (swap.w || swap.dry) && !(hard(mine) && hard(this.scene().wet)) && !(id === 'wind')) };
  }
  scene(id) {
    if (id == null) return this.first ||= { s: this.make({}), wet: this.tape.w ? this.wet.twin(this.tape.w) : null }; if (this.other && this.other.id === id) return this.other; const p = this.plan(id); if (!p.moved) return { s: this.scene().s, wet: p.mine, same: true };
    this.other?.s.free(); this.other = null; return this.other = { id, s: this.make(p, this.scene().s), wet: p.mine };
  }
  make(/** @type {any} */ { swap = {}, mine, floor, sheet }, like) { const wet = mine ?? (this.tape.w ? this.wet.twin(this.tape.w) : undefined); return new Sim(this.mj, floor || this.g, this.rob, { ...this.opt, an: this.an, setup: sheet || this.opt.setup, soil: swap.dry ? undefined : this.soil, wet, like: sheet ? undefined : like }); }
  /** One run. shake: 0 = exactly as it was, else the number of a small disturbance. from: null = from where the robot was set down, a stored moment, or { down } = stands anew at the place of that moment. */
  * run(id, shake, from, rec) {
    const { s, wet, same } = this.scene(id), swap = /** @type {any} */ (SWAPS[id] || {}), { tape, events } = this, W = w => swap.w ? swap.w(w) : w, L = l => ({ guide: l.guide, others: swap.others ? { kind: 'hold' } : l.others, motors: { ...l.motors, ...swap.motors }, hidden: swap.open ? [] : l.hidden }), slow = v => swap.pace ? v.map(q => q * swap.pace) : v, twin = w => this.wet.twin(W(w), { floor: swap.floor ? this.floor : null, dry: swap.dry }), steered = l => l.guide.kind !== 'path' && l.guide.kind !== 'code', down = from?.down, k0 = from ? (down || from).k : 0; let i = 0, now = tape.layers, w = tape.w, cmd = null, late = false;
    while (i < events.length && events[i].k < k0) { const e = events[i++]; if (e.layers) now = e.layers; if (e.w) { w = e.w; late = true; } if (e.cmd) cmd = e.cmd; } s.pace = swap.pace ?? null;
    if (s.weather) { s.weather.wet = late ? twin(w) : wet; s.weather.set(W(w)); } this.mind(s); if (from && !down) { dress(s, L(now)); resume(s, from, swap); cover(s, L(now).hidden); } else { s.place(...(down ? down.at : tape.at)); this.mind(s); dress(s, L(now)); if ((id == null || same) && !down && !swap.dry && !swap.w) back(s, tape.state); }
    if (cmd && steered(now)) s.cmd = slow(cmd); const add = down ? down.k : 0, { d } = s, n = s.n, nq = 7 + n; if (shake) nudge(s, shake); rec?.open(s, add);
    const was = new Map(), film = [], lamps = [], spots = [], hard = new Float64Array(n); let N = 0, slips = 0, fulls = 0, steps = 0;
    while (s.k + add < this.last && !s.fallen) {
      const k = s.k + add; while (i < events.length && events[i].k <= k) { const e = events[i++]; if (e.cmd) s.cmd = slow(e.cmd); if (e.layers) { dress(s, L(now = e.layers)); rec?.motors(s, k); } if (e.w && s.weather) { s.weather.wet = twin(e.w); s.weather.set(W(e.w)); } }
      rec?.before(s); s.step(); rec?.after(s); if (this.mark === s.k && !from && !shake && id == null) this.shot = shoot(s);
      if (s.k % 10 === 0) { // two readings, never a verdict: does a foot slide, is a motor at its limit
        let slip = false, full = false; const hot = new Uint8Array(n); for (let j = 0; j < n; j++) if (Math.abs(d.actuator_force[j]) >= .98 * s.motors.limit(j)) { full = true; hot[j] = 1; hard[j]++; }
        bearing(s, f => { const x = d.geom_xpos[3 * f], y = d.geom_xpos[3 * f + 1], p = was.get(f); if (p?.[2] === s.k - 10 && Math.hypot(x - p[0], y - p[1]) > .005) { slip = true; spots.push(x, y, d.geom_xpos[3 * f + 2], (s.k + add) * .002); } if (p?.[2] !== s.k) was.set(f, [x, y, s.k]); });
        N++; slips += +slip; fulls += +full; if (s.k % 20 === 0) { for (let j = 0; j < nq; j++) film.push(d.qpos[j]); lamps.push(slip ? 1 : 0, ...hot); }
      }
      if (++steps % 50 === 0) yield null;
    }
    return { shake, fell: s.fallen === 'fell' || s.fallen === 'unstable', t: (s.k + add) * .002, end: s.fallen || (s.done ? 'done' : ''), slip: N ? slips / N : 0, full: N ? fulls / N : 0, joints: Array.from(hard, v => N ? v / N : 0), film: Float32Array.from(film), lamps: Uint8Array.from(lamps), spots: Float32Array.from(spots), from: k0 * .002, qpos: Array.from(d.qpos.subarray(0, nq)) };
  }
  /** The run itself, once more from the start: it must end in the same place, or nothing that follows means anything. Also stores the moment the other runs go on from. */
  * again() {
    if (this.r0) return this.r0; const s = this.scene().s; if (s.soil) this.mark = null; const r = yield* this.run(null, 0, null), { end } = this; r.exact = r.fell && Math.round(r.t / .002) === end.k && r.qpos.every((v, i) => v === end.qpos[i]);
    if (this.shot) { const cut = Math.floor(this.mark / 20), nq = 7 + s.n; r.film = r.film.slice(cut * nq); r.lamps = r.lamps.slice(cut * (1 + s.n)); r.spots = r.spots.filter((_, i, a) => a[i - i % 4 + 3] >= cut * .04); r.from = cut * .04; } return this.r0 = r;
  }
  /** One piece of work: { do: 'again' } | { do: 'run', shake, id: the part to leave out, down: from a standing robot }. Yields null now and then. */
  * job(j) {
    if (j.do === 'log') return yield* this.log(j.id ?? null, j.shake, j.down); if (j.do === 'again') { const r = yield* this.again(), moved = {}; for (const id of Object.keys(SWAPS)) moved[id] = !!this.shot && !!this.plan(id).moved; return { run: r, sus: this.sus, parts: parts(this.tape.w), moved, ranged: !!this.tape.w && (this.tape.w.grip ?? .5) < 1 }; }
    if (this.mark != null) yield* this.again(); const from = this.shot; return yield* this.run(j.id ?? null, j.shake, from && j.down ? { down: from } : from);
  }
  /** One run with everything that went into MuJoCo, for a program outside the page. Ground that gives way is worked out by this page and not by MuJoCo, so such a run cannot be handed over. */
  * log(id, shake, down) {
    if (this.scene(id).s.soil) return null; const from = this.mark != null ? (yield* this.again(), this.shot) : null, rec = new Record(), r = yield* this.run(id, shake, from && down ? { down: from } : from, rec), s = this.scene(id).s; return { ...rec.close(s), id, shake, fell: r.fell, t: r.t, end: r.end };
  }
  free() { this.first?.s.free(); this.other?.s.free(); this.first = this.other = null; }
}
const brief = r => ({ shake: r.shake, fell: r.fell, t: +r.t.toFixed(3), end: r.end, slip: +r.slip.toFixed(3), full: +r.full.toFixed(3) }), fallen = q => q.filter(r => r.fell).length;

/** Decides what to run and what it means. ask(job): a promise of the result of one job, tell(answer so far). */
export async function judge(ask, tell = /** @type {(answer: any) => void} */ (() => { })) {
  const out = { format: FORMAT, rule: RULE, exact: false, fell_at: null, from: null, suspects: [], base: null, control: null, tests: [], parts: [], all: null, best: null, cures: [], verdict: null, busy: ['again'], runs: 0 }, busy = async (id, p) => { out.busy.push(id); tell(out); try { return await p; } finally { out.busy.splice(out.busy.indexOf(id), 1); tell(out); } };
  const { run: r0, sus, parts: P, moved, ranged } = await ask({ do: 'again' }); Object.assign(out, { busy: [], exact: r0.exact, fell_at: r0.t, from: r0.from, suspects: sus, runs: 1 }); const over = v => { out.verdict = v; tell(out); return out; }; if (!r0.exact) return over({ kind: 'unrepeatable' });
  // the same with a hair of difference: does it fall because of what it is, or by bad luck?
  const seeds = Array.from({ length: RULE.MANY }, (_, i) => i + 1), q = [r0]; out.base = { fell: 1, runs: [brief(r0)], show: r0, slip: r0.slip, full: r0.full, joints: r0.joints }; await busy('base', Promise.all(seeds.slice(1).map(async i => { q.push(await ask({ do: 'run', shake: i })); out.runs++; out.base.fell = fallen(q); out.base.runs = q.map(brief); tell(out); })));
  const base = [fallen(q), q.length]; if (base[0] < base[1] - 1) return over({ kind: 'chance', fell: base[0], of: base[1], show: q.find(r => !r.fell) });
  // one part at a time. A part that needs another scene starts from a standing robot, and is held against the run itself started the same way
  let held = null; const control = () => held ||= busy('control', Promise.all(seeds.map(i => ask({ do: 'run', shake: i, down: true })))).then(q => { out.control = { fell: fallen(q), runs: q.map(brief) }; out.runs += q.length; return [fallen(q), q.length]; });
  // the run that fell, from starts that differ more: only a cause that also holds there is called one
  const far = {}, wide = down => far[!!down] ||= busy(down ? 'control' : 'base', Promise.all(seeds.map(i => ask({ do: 'run', shake: RULE.MANY + i, down: !!down })))).then(q => { const o = down ? out.control : out.base; o.runs.push(...q.map(brief)); o.fell += fallen(q); out.runs += q.length; return [fallen(q), q.length]; });
  const one = async (id, into) => busy(id, (async () => { // runs without one part until it is cleared, found guilty, or neither
    const B = moved[id] ? await control() : base, q = [], more = async n => { q.push(...await Promise.all(Array.from({ length: n - q.length }, (_, i) => ask({ do: 'run', id, shake: q.length + i + 1, down: moved[id] }).then(r => { out.runs++; tell(out); return r; })))); return fallen(q); }; let is = 'unclear', p = 1, f = await more(RULE.FIRST);
    if (f === RULE.FIRST) is = 'cleared'; else if ((f = await more(RULE.MANY)) >= .8 * RULE.MANY) is = 'cleared'; else if (f <= 1 && B[0] >= B[1] - 1) { const [all, W] = await Promise.all([more(RULE.MOST), wide(moved[id])]); p = luck(B[0] + W[0], B[1] + W[1], all, RULE.MOST); if (W[0] >= W[1] - 1 && all - f <= 1 && p < RULE.SURE) is = 'guilty'; }
    if (moved[id] && B[0] < B[1] - 1) is = 'unclear'; const t = { id, is, p, runs: q.map(brief), fell: fallen(q), down: moved[id], show: q.find(r => r.fell === (is === 'cleared')) || q[0] }; into?.push(t); return t;
  })());
  await Promise.all(sus.map(id => one(id, out.tests))); out.tests.sort((a, b) => sus.indexOf(a.id) - sus.indexOf(b.id)); const guilty = out.tests.filter(t => t.is === 'guilty').map(t => t.id); if (guilty.includes('surface') && P.length > 1) await Promise.all(P.map(id => one(id, out.parts))); if (guilty.includes('surface') && P.length && ranged) out.best = await one('best');
  let kind = guilty.length > 1 ? 'both' : 'one'; if (!guilty.length) { const t = out.all = sus.length === 1 ? { ...out.tests[0], id: 'all' } : await one('all'); kind = t.is === 'cleared' ? 'policy' : t.is === 'guilty' ? 'together' : 'unsure'; } // nothing alone: then everything at once
  out.verdict = { kind, guilty }; tell(out); await Promise.all(['slow', out.base.full > .05 && !guilty.includes('torque') && 'strong'].filter(Boolean).map(id => one(id, out.cures))); return out; // what would have helped
}
