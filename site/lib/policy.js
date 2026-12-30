// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What a policy sees and what its numbers mean, and the loop that runs one. The same list is used by the page, the Python kit and the MCP server.
// How a policy was trained (order, scales, history, motors) is written in its settings: see settings.js, which reads them from the files of Isaac Lab, legged_gym, Unitree, rl_sar and others.
import { T } from './lang.js'; import { surfaceHeight } from './ground.js';
export const CONTRACT = {
  rate_hz: 50, action: 'target = stand + action_scale × action (rad), one number per joint', action_scale: .25,
  get observation() { return [['base_lin_vel', 3, T('tốc độ thân, hệ trục thân, m/s (bỏ phần này nếu policy nhận 9 + 3n số)', 'speed of the body in its own axes, m/s (left out if the policy takes 9 + 3n numbers)')], ['base_ang_vel', 3, T('tốc độ quay thân, rad/s', 'rotation speed of the body, rad/s')], ['projected_gravity', 3, T('hướng trọng lực trong hệ trục thân, đứng thẳng là 0 0 -1', 'direction of gravity in the body axes, 0 0 -1 when upright')], ['command', 3, T('lệnh: tiến m/s, ngang m/s, quay rad/s', 'command: forward m/s, sideways m/s, turn rad/s')], ['joint_pos', 'n', T('góc khớp trừ góc đứng, rad', 'joint angle minus standing angle, rad')], ['joint_vel', 'n', T('tốc độ khớp, rad/s', 'joint speed, rad/s')], ['last_action', 'n', T('hành động lần trước', 'the previous action')]]; },
  wheel_scale: 5, // a wheel: target speed = wheel_scale × action (rad/s), and its angle is always 0 in the input
};
const clip = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = 2 * Math.PI;
/** Everything the page can put into a policy. size: how many numbers. get: c = { s: state, v, cmd, last, ph, k, g, P }, t = the entry in the settings. */
export const TERMS = {
  base_lin_vel: { size: () => 3, get: c => c.v }, base_ang_vel: { size: () => 3, get: c => c.s.w }, projected_gravity: { size: () => 3, get: c => c.s.g }, command: { size: () => 3, get: c => c.cmd },
  joint_pos: { joints: true, size: t => t.J.length, get: (c, t) => t.J.map((i, k) => t.mute[k] ? 0 : c.s.q[i] - c.P.stand[i]) }, joint_pos_abs: { joints: true, size: t => t.J.length, get: (c, t) => t.J.map((i, k) => t.mute[k] ? 0 : c.s.q[i]) }, joint_vel: { joints: true, size: t => t.J.length, get: (c, t) => t.J.map((i, k) => t.mute[k] ? 0 : c.s.qd[i]) }, joint_torque: { joints: true, size: t => t.J.length, get: (c, t) => t.J.map(i => c.s.tau[i]) },
  last_action: { size: (t, n) => n, get: c => c.last },
  phase: { size: () => 2, get: (c, t) => { if (t.rest && Math.hypot(c.cmd[0], c.cmd[1]) + Math.abs(c.cmd[2]) <= t.rest) return [0, 0]; const p = (c.k + (t.start ?? 1)) / c.P.hz / t.period % 1, o = [Math.sin(TAU * p), Math.cos(TAU * p)]; return t.cos_first ? o.reverse() : o; } }, // the step rhythm as one clock. rest: 0 0 while the command is this small or smaller
  phase_feet: { size: () => 4, get: (c, t) => { const b = t.rest && Math.hypot(...c.cmd) < .01 ? [Math.PI, Math.PI] : c.ph; return [...b.map(Math.cos), ...b.map(Math.sin)]; } }, // one clock for the left foot and one for the right
  height_scan: { size: t => t.x.length * t.y.length, get: (c, t) => { const { p, R } = c.s, y = Math.atan2(R[3], R[0]), a = Math.cos(y), b = Math.sin(y), o = [], at = (u, v) => o.push(p[2] - surfaceHeight(c.g, p[0] + u * a - v * b, p[1] + u * b + v * a) - (t.offset ?? .5)); if (t.y_first) for (const u of t.x) for (const v of t.y) at(u, v); else for (const v of t.y) for (const u of t.x) at(u, v); return o; } }, // the true ground around the robot, as a height map in training gives it
  base_height: { size: () => 1, get: c => [c.s.p[2] - surfaceHeight(c.g, c.s.p[0], c.s.p[1])] }, quat: { size: () => 4, get: (c, t) => { const R = c.s.R, w = Math.sqrt(Math.max(1e-12, 1 + R[0] + R[4] + R[8])) / 2, q = [w, (R[7] - R[5]) / 4 / w, (R[2] - R[6]) / 4 / w, (R[3] - R[1]) / 4 / w]; return t.xyzw ? [q[1], q[2], q[3], q[0]] : q; } }, rpy: { size: () => 3, get: c => { const R = c.s.R; return [Math.atan2(R[7], R[8]), Math.asin(clip(-R[6], -1, 1)), Math.atan2(R[3], R[0])]; } }, roll_pitch: { size: () => 2, get: c => { const R = c.s.R; return [Math.atan2(R[7], R[8]), Math.asin(clip(-R[6], -1, 1))]; } },
  constant: { size: t => t.value.length, get: (c, t) => t.value },
  extra: { size: t => t.value.length, get: (c, t) => c.extra ?? t.value }, // numbers beyond the three speeds that the layer above sends: body height, lean, a motion token. Until it sends any, those in the settings
};
/** Runs one policy: net = { run(numbers, t) -> numbers, reset() }, P = what settings.bind() made of the settings, g = the ground. */
export class PolicyRunner {
  constructor(net, P, g) { this.net = net; this.P = P; this.g = g; this.hz = P.hz; this.modes = P.modes; this.reset(); }
  reset() { this.last = new Array(this.P.n).fill(0); this.ph = [0, Math.PI]; this.k = 0; this.past = null; this.seen = null; this.extra = null; this.noise?.reset(); this.net.reset?.(); }
  input(s, cmd) { // the numbers the network gets, in its own order
    const { P } = this; let v = s.v; if (P.at) { const [x, y, z] = P.at, w = s.w; v = [s.v[0] + w[1] * z - w[2] * y, s.v[1] + w[2] * x - w[0] * z, s.v[2] + w[0] * y - w[1] * x]; } // the speed at the place where training measured it
    const c = { s, v, cmd, last: this.last, ph: this.ph, k: this.k, g: this.g, P, extra: this.extra }, now = P.terms.map((t, j) => { let o = this.off?.get(j) ?? TERMS[t.name].get(c, t); if (t.pick) o = t.pick.map(i => o[i]); const S = t.scale, cut = q => t.clip ? q.map(v => clip(v, t.clip[0], t.clip[1])) : q, e = this.noise && !this.off?.has(j) ? this.noise.draw(j, o.length) : null, late = e && this.noise.late(j), err = q => q.map((v, i) => v + e[i]); if (e && !late) o = err(o); if (!t.scale_first) o = cut(o); if (late) o = err(o); if (S != null) o = Array.isArray(S) ? o.map((v, i) => v * S[i]) : o.map(v => v * S); return t.scale_first ? cut(o) : o; });
    const all = P.clip_obs != null ? now.map(o => o.map(v => clip(v, -P.clip_obs, P.clip_obs))) : now; if (!P.past) return Float32Array.from(all.flat());
    const { frames, by, take, zero } = P.past; if (!this.past) this.past = Array.from({ length: frames }, () => zero ? all.map(o => o.map(() => 0)) : all); this.past = [all, ...this.past.slice(0, frames - 1)]; // newest first
    return Float32Array.from(by === 'frame' ? take.flatMap(i => this.past[i].flat()) : P.terms.flatMap((t, j) => (t.take ?? take).flatMap(i => this.past[i][j])));
  }
  step(s, cmd) { const { P } = this; if (P.cmd) cmd = cmd.map((v, i) => clip(v, P.cmd.lo[i], P.cmd.hi[i])); return this.act(this.net.run(this.seen = this.input(s, cmd), s.t)); } // seen: kept for the log
  act(a) { // from the numbers of the network to one target per joint
    const { P } = this, n = P.n; this.k++; this.ph = this.ph.map(p => (p + TAU * (P.beat_hz ?? 1.5) * (1 / P.hz) + Math.PI) % TAU - Math.PI); if (!a || a.length !== n) throw new Error(T(`Policy phải trả về ${n} số, đang trả về ${a?.length ?? 'không có gì'}.`, `The policy must return ${n} numbers and returns ${a?.length ?? 'nothing'}.`)); a = Array.from(a, Number); if (!a.every(Number.isFinite)) throw new Error(T('Policy trả về số không hợp lệ (NaN).', 'The policy returned an invalid number (NaN).'));
    if (P.clip_act) a = a.map((v, i) => clip(v, P.clip_act[0][i], P.clip_act[1][i])); this.last = a; const out = P.idle.slice(); P.acts.forEach((q, i) => { if (q.left) return; let v = q.offset + q.scale * a[i]; if (q.clip) v = clip(v, q.clip[0], q.clip[1]); out[q.j] = v; }); return out;
  }
}
