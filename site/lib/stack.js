// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The layers of a controller, each of which can be changed without touching the others:
//   guide   says where to go:        [forward m/s, sideways m/s, turn rad/s], 10 times a second. A policy that takes more than that (body height, lean, a motion token) gets it as `extra`
//   legs    the walking policy:      one target per joint it drives (policy.js, gait.js, drive.js, link.js)
//   others  the joints it leaves:    one angle per joint, rad
//   motors  target -> torque:        delay, torque limit and stiffness, compared with what the robot or the policy asks for
// What passes from one layer to the next is checked here, and the last minute of it is kept (class Log).
import { T } from './lang.js'; import { height } from './ground.js'; import { cover } from './cover.js';
export const FORMAT = 'real2dsim-stack/1', GUIDE_HZ = 10, FAST = 5, PLAIN = { delay: 0, torque: 1, stiffness: 1 };
const clip = (v, a, b) => Math.min(b, Math.max(a, v)), no = (layer, vi, en) => { throw Object.assign(new Error(T(vi, en)), { layer }); };
/** The names of the layers, for people. */
export const LAYERS = () => ({ guide: T('Dẫn đường', 'Steering'), legs: 'Policy', others: T('Khớp còn lại', 'Other joints'), motors: T('Động cơ', 'Motors') });
/** Turns typed code into a function. Called again at every start, so that values kept by the code begin afresh. */
function make(code, name, layer) { let f; try { f = new Function(`${code}\n;return typeof ${name} === 'function' ? ${name} : null;`)(); } catch (e) { no(layer, `Code không chạy được: ${e.message}`, `The code does not run: ${e.message}`); } if (!f) no(layer, `Không thấy hàm ${name}(o) trong code.`, `There is no function ${name}(o) in the code.`); return f; }
const call = (f, o, layer) => { try { return f(o); } catch (e) { no(layer, `Code báo lỗi: ${e.message}`, `The code reports: ${e.message}`); } };

/** Height of whatever a foot would stand on at one place: the ground, or a solid block on it. */
export function top(g, x, y) { let h = height(g, x, y); for (const b of g.boxes) { const c = Math.cos(b[6] || 0), s = Math.sin(b[6] || 0), u = x - b[0], v = y - b[1]; if (Math.abs(u * c + v * s) <= b[2] && Math.abs(v * c - u * s) <= b[3] && b[5] > h) h = b[5]; } return h; }
/** What a guide is given. All of it is the true state of the simulation; a real robot would have to measure it. */
export function view(sim, sense = null) {
  const s = sim.state, { p, R } = s, yaw = Math.atan2(R[3], R[0]), c = Math.cos(yaw), n = Math.sin(yaw), z0 = height(sim.g, p[0], p[1]), W = sim.g.walk, end = sim.cum.at(-1), at = u => { let i = sim.cum.findIndex(q => q >= u); if (i < 1) i = u <= 0 ? 1 : W.length - 1; const f = (u - sim.cum[i - 1]) / Math.max(1e-6, sim.cum[i] - sim.cum[i - 1]); return [W[i - 1][1] + f * (W[i][1] - W[i - 1][1]), W[i - 1][2] + f * (W[i][2] - W[i - 1][2])]; }, a = at(Math.min(end, sim.s + Math.max(.45, sim.an.reach))), b = at(sim.s), t = Math.atan2(a[1] - p[1], a[0] - p[0]) - yaw;
  return { t: s.t, x: p[0], y: p[1], yaw, speed: [s.v[0], s.v[1], s.w[2]], tilt: Math.acos(clip(-s.g[2], -1, 1)), path: { turn: Math.atan2(Math.sin(t), Math.cos(t)), side: (b[1] - p[1]) * c - (b[0] - p[0]) * n, left: Math.max(0, end - .25 - sim.s) }, sense, height: (ahead, left = 0) => top(sim.g, p[0] + ahead * c - left * n, p[1] + ahead * n + left * c) - z0 };
}
/** A guide written in JavaScript: function guide(o) { return [forward, sideways, turn]; } */
export class Guide {
  constructor(code, sense = () => null) { this.code = code; this.sense = sense; this.reset(); }
  reset() { this.f = make(this.code, 'guide', 'guide'); this.extra = null; }
  step(sim) { let a = call(this.f, view(sim, this.sense()), 'guide'); this.extra = null; if (a && typeof a === 'object' && !Array.isArray(a)) { if (a.extra != null) this.extra = more(a.extra, sim.ctl?.P); a = a.move; } return command(a); }
}
/** The numbers beyond the three speeds: as many as the policy in use takes. */
function more(a, P) { const t = P?.terms.find(t => t.name === 'extra'); if (!t) no('guide', 'Policy đang dùng không nhận "extra". Mục này phải có trong policy.json.', 'The policy in use takes no "extra". policy.json must list it.'); if (!Array.isArray(a) || a.length !== t.value.length || !a.every(Number.isFinite)) no('guide', `"extra" phải là ${t.value.length} số.`, `"extra" must be ${t.value.length} numbers.`); return a.slice(); }
/** Checks what a guide returned. A robot is never sent faster than FAST; the policy cuts it down to the speeds it was trained for. */
export function command(a) { if (!Array.isArray(a) || a.length !== 3) no('guide', `Phải trả về 3 số [tiến, ngang, quay], đang trả về ${Array.isArray(a) ? `${a.length} số` : String(a)}.`, `It must return 3 numbers [forward, sideways, turn] and returns ${Array.isArray(a) ? `${a.length} numbers` : String(a)}.`); a = a.map(Number); if (!a.every(Number.isFinite)) no('guide', 'Lệnh có số không hợp lệ (NaN).', 'The command holds an invalid number (NaN).'); return a.map(v => clip(v, -FAST, FAST)); }

/** Which joints the controller in use leaves alone: joint numbers. */
export function free(sim) { const c = sim.ctl, n = sim.n, used = new Set(); if (c?.P) c.P.acts.forEach(a => { if (!a.left) used.add(a.j); }); else if (c?.all) return []; else if (c && sim.an.kind === 'quad') sim.an.legs.forEach(l => l.js.forEach(j => used.add(j.i))); else if (c) return []; return Array.from({ length: n }, (_, i) => i).filter(i => !used.has(i) && !sim.set.joints[i].drive); }
/** The joints the policy leaves alone, moved by JavaScript: function others(o) { return { joint_name: angle }; } */
export class Others {
  constructor(code) { this.code = code; this.reset(); }
  reset() { this.f = make(this.code, 'others', 'others'); this.J = null; this.next = 0; this.got = []; }
  step(sim, target) { // the code runs 50 times a second, also under a controller that runs faster
    const out = target.slice(); if (sim.k >= this.next || sim.k < this.next - 10) { this.next = sim.k + 10; this.got = this.ask(sim); } for (const [i, v] of this.got) out[i] = v; return out;
  }
  ask(sim) {
    const { rob, set } = sim, s = sim.state; this.J ||= free(sim); const name = i => rob.joints[i].name, a = call(this.f, { t: s.t, command: sim.cmd.slice(), tilt: Math.acos(clip(-s.g[2], -1, 1)), joints: Object.fromEntries(this.J.map(i => [name(i), { angle: s.q[i], stand: set.joints[i].stand, min: rob.joints[i].lo, max: rob.joints[i].hi }])) }, 'others');
    if (a == null) return []; if (typeof a !== 'object' || Array.isArray(a)) no('others', 'Phải trả về dạng { tên_khớp: góc }.', 'It must return { joint_name: angle }.'); const out = []; for (const [k, v] of Object.entries(a)) { const i = this.J.find(i => name(i) === k); if (i === undefined) no('others', `Khớp "${k}" không có trong robot, hoặc đang do policy điều khiển.`, `The joint "${k}" is not in this robot, or the policy drives it.`); if (!Number.isFinite(v)) no('others', `Góc của khớp "${k}" không hợp lệ.`, `The angle of the joint "${k}" is not valid.`); out.push([i, clip(v, rob.joints[i].lo, rob.joints[i].hi)]); } return out;
  }
}

/** The motors: a target waits `delay` seconds, torque limit and stiffness are shares of the values in the scene. */
export class Motors {
  constructor(sim) { const m = sim.m, n = sim.n, copy = a => Float64Array.from(a.subarray(0, a.length)); this.sim = sim; this.n = n; this.was = { gain: copy(m.actuator_gainprm), bias: copy(m.actuator_biasprm), force: copy(m.actuator_forcerange) }; this.set(PLAIN); }
  set(o) { const { sim: { m }, was, n } = this, q = this.o = { ...PLAIN, ...o }, gs = was.gain.length / n, bs = was.bias.length / n; for (const k of ['delay', 'torque', 'stiffness']) if (!Number.isFinite(q[k]) || q[k] < 0) no('motors', `Giá trị ${k} không dùng được.`, `The value of ${k} cannot be used.`); this.wait = Math.round(q.delay / this.sim.dt); this.queue = []; for (let i = 0; i < n; i++) { const torque = this.sim.set.joints[i].drive === 'torque', k = torque ? 1 : q.stiffness; for (let j = 0; j < gs; j++) m.actuator_gainprm[gs * i + j] = was.gain[gs * i + j] * k; for (let j = 0; j < bs; j++) m.actuator_biasprm[bs * i + j] = was.bias[bs * i + j] * k; for (let j = 0; j < 2; j++) m.actuator_forcerange[2 * i + j] = was.force[2 * i + j] * q.torque; } }
  reset() { this.queue = []; }
  give(target, k, ctrl) { if (this.wait) this.queue.push([k + this.wait, target]); else for (let i = 0; i < this.n; i++) ctrl[i] = target[i]; }
  tick(k, ctrl) { while (this.queue.length && this.queue[0][0] <= k) { const t = this.queue.shift()[1]; for (let i = 0; i < this.n; i++) ctrl[i] = t[i]; } }
  limit(i) { return this.sim.set.joints[i].tau * this.o.torque; }
}

/** Puts the chosen guide, the module for the other joints and the motor values on a robot. layers: { guide: { kind, code }, others: { kind, code }, motors, hidden: what the policy is not allowed to see, see cover.js }. A module that does not run leaves its layer empty, never another module in its place. */
export function dress(sim, layers, sense = () => null) {
  const { guide, others, motors } = layers; sim.auto = guide.kind === 'path'; sim.guide = sim.others = null; if (guide.kind !== 'hand') sim.cmd = [0, 0, 0]; sim.guideAt = 0; sim.motors.set(motors); let bad; try { if (others.kind === 'code') sim.others = new Others(others.code); } catch (e) { bad = e; } if (guide.kind === 'code') sim.guide = new Guide(guide.code, sense); cover(sim, layers.hidden); if (bad) throw bad;
}

/** What went through the layers, 50 times a second, the last `keep` seconds; and what happened first, in order of time. */
export class Log {
  constructor(sim, keep = 60) { this.sim = sim; this.rows = keep * 50; this.reset(); }
  reset() { this.at = 0; this.count = { ticks: 0, cut: 0, over: 0, full: 0 }; this.first = []; this.seen = new Set(); this.buf = null; this.names = null; this.soles = null; }
  event(kind, layer, joint) { const k = `${kind} ${joint ?? ''}`; if (this.seen.has(k) || this.first.length > 40) return; this.seen.add(k); this.first.push({ t: +this.sim.t.toFixed(3), kind, layer, ...(joint ? { joint } : {}) }); }
  /** Parts other than feet or wheels that push against the ground or an obstacle: the names of the links. */
  touching() {
    const { sim: { m, d, an, rob } } = this; if (!this.soles) { const n = m.nbody, name = this.parts = Array.from({ length: n }, (_, i) => { const b = m.body(i), t = b.name; b.delete?.(); return t; }), balls = an.kind === 'quad' ? new Set(this.sim.feet().map(f => f.geom)) : null, ends = new Set((an.kind === 'wheels' ? an.wheels.map(w => w.link?.name ?? w.j?.link?.name) : an.legs.map(l => l.end.name))); this.soles = Uint8Array.from({ length: m.ngeom }, (_, i) => +(m.geom_bodyid[i] === 0 || (balls?.size ? balls.has(i) : ends.has(name[m.geom_bodyid[i]])))); }
    const out = new Set(), n = d.ncon; if (!n) return out; const C = d.contact; for (let i = 0; i < n; i++) { const c = C.get(i), a = c.geom1, b = c.geom2, on = c.efc_address >= 0; c.delete(); if (!on) continue; const A = m.geom_bodyid[a], B = m.geom_bodyid[b]; if ((A === 0) === (B === 0)) continue; const g = A ? a : b; if (!this.soles[g]) out.add(this.parts[m.geom_bodyid[g]]); } C.delete?.(); return out;
  }
  add() {
    const { sim } = this, s = sim.state, c = sim.ctl, P = c?.P, J = sim.set.joints, n = sim.n, x = c?.seen, a = P ? c.last : null, e = c?.extra ?? P?.terms.find(t => t.name === 'extra')?.value ?? [], nx = x && x.length <= 600 ? x.length : 0; if (!this.buf || this.nx !== nx || this.na !== (a?.length ?? 0)) { this.nx = nx; this.na = a?.length ?? 0; const j = J.map(q => q.name), L = (p, m) => Array.from({ length: m }, (_, i) => `${p}_${i}`); this.names = ['time', 'command_forward', 'command_side', 'command_turn', ...L('extra', e.length), 'forward', 'side', 'turn', 'tilt_deg', 'x', 'y', 'z', ...j.map(q => `target.${q}`), ...j.map(q => `angle.${q}`), ...j.map(q => `speed.${q}`), ...j.map(q => `torque.${q}`), ...L('observation', nx), ...L('action', this.na)]; this.buf = new Float32Array(this.rows * this.names.length); this.at = 0; }
    const w = this.names.length, tilt = Math.acos(clip(-s.g[2], -1, 1)) * 57.29578, row = [s.t, ...sim.cmd, ...e, s.v[0], s.v[1], s.w[2], tilt, ...s.p, ...sim.target, ...s.q, ...s.qd, ...s.tau]; if (nx) for (let i = 0; i < nx; i++) row.push(x[i]); if (a) row.push(...a); this.buf.set(row, this.at % this.rows * w); this.at++;
    const N = this.count, lim = sim.rob.joints; N.ticks++; if (P?.cmd && sim.cmd.some((v, i) => v < P.cmd.lo[i] - 1e-6 || v > P.cmd.hi[i] + 1e-6)) { N.cut++; this.event('cut', 'guide'); } let over = false, full = false; for (let i = 0; i < n; i++) { if (!J[i].drive && (sim.target[i] < lim[i].lo - .01 || sim.target[i] > lim[i].hi + .01)) { over = true; this.event('over', 'legs', J[i].name); } if (J[i].drive !== 'idle' && Math.abs(s.tau[i]) >= .98 * sim.motors.limit(i)) { full = true; this.event('full', 'motors', J[i].name); } } N.over += over; N.full += full; if (tilt > 30) this.event('tilt', 'body'); for (const part of this.touching()) this.event('touch', 'body', part);
  }
  /** Rows in order of time: { names, data: Float32Array, rows } */
  table() { if (!this.buf) return null; const w = this.names.length, n = Math.min(this.at, this.rows), from = this.at > this.rows ? this.at % this.rows : 0, out = new Float32Array(n * w); for (let i = 0; i < n; i++) out.set(this.buf.subarray((from + i) % this.rows * w, ((from + i) % this.rows + 1) * w), i * w); return { names: this.names, data: out, rows: n }; }
}
export const csv = t => { const w = t.names.length, L = [t.names.join()]; for (let i = 0; i < t.rows; i++) L.push(Array.from(t.data.subarray(i * w, (i + 1) * w), v => +v.toPrecision(7)).join()); return `${L.join('\n')}\n`; };

/** The layers written to a file, and back. Code from a file is only shown: it runs when the person presses the button. */
export const writeStack = o => ({ format: FORMAT, robot: o.robot, ground: o.ground, layers: { guide: { module: o.guide.kind, ...(o.guide.kind === 'code' ? { code: o.guide.code } : {}) }, legs: { module: o.legs.kind, ...(o.legs.kind === 'code' ? { code: o.legs.code } : {}), ...(o.legs.kind === 'file' ? { file: o.legs.name, settings: 'policy.json' } : {}) }, others: { module: o.others.kind, ...(o.others.kind === 'code' ? { code: o.others.code } : {}) }, motors: { delay_ms: +(o.motors.delay * 1000).toFixed(3), torque: o.motors.torque, stiffness: o.motors.stiffness } } });
export function readStack(text) {
  let d; try { d = JSON.parse(text); } catch (e) { no('stack', `stack.json hỏng: ${e.message}`, `stack.json is damaged: ${e.message}`); } if (d?.format !== FORMAT || !d.layers) no('stack', `stack.json phải có "format": "${FORMAT}" và "layers".`, `stack.json needs "format": "${FORMAT}" and "layers".`);
  const L = d.layers, pick = (l, ok) => { const m = L[l]?.module ?? ok[0]; if (!ok.includes(m)) no(l, `stack.json có module lạ: "${m}".`, `stack.json names an unknown module: "${m}".`); const code = L[l]?.code; if (m === 'code' && (typeof code !== 'string' || code.length > 2e5)) no(l, 'stack.json thiếu code.', 'stack.json lacks the code.'); return { kind: m, code: m === 'code' ? code : undefined }; }, num = (k, d, hi) => { const v = Number(L.motors?.[k] ?? d); if (!(v >= 0 && v <= hi)) no('motors', `stack.json: ${k} phải từ 0 đến ${hi}.`, `stack.json: ${k} must be from 0 to ${hi}.`); return v; };
  return { robot: d.robot, ground: d.ground, guide: pick('guide', ['hand', 'path', 'code', 'ros']), legs: { ...pick('legs', ['gait', 'file', 'code', 'link', 'ros']), file: L.legs?.file }, others: pick('others', ['hold', 'code']), motors: { delay: num('delay_ms', 0, 200) / 1000, torque: num('torque', 1, 3), stiffness: num('stiffness', 1, 3) } };
}
