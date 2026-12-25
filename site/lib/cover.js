// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Covers what a controller sees, one thing at a time. Covered means: held at the value it has when the robot stands upright and still on an even floor.
// The robot itself goes on as before, only its controller no longer notices. Used by the drawing of the policy, by hand and in the tests of look.js.
import { TERMS } from './policy.js';
const FLAT = { nx: 2, ny: 2, x0: -500, y0: -500, cell: 1000, z: new Float32Array(4) }, FIELD = { base_lin_vel: 'v', base_ang_vel: 'w', projected_gravity: 'g', joint_pos: 'q', joint_vel: 'qd', joint_torque: 'tau' };
/** What a controller sees, one entry per block of the drawing: { key, name, n: how many numbers, at: where they start }. */
export function senses(c) {
  if (!c) return []; if (!c.P) return (c.constructor.reads || []).map(name => ({ key: name, name })); const had = {}; let at = 0;
  return c.P.terms.map((t, j) => { const n = t.size * (t.frames ?? 1), k = had[t.name] = (had[t.name] || 0) + 1, o = { key: k > 1 ? `${t.name}#${k}` : t.name, name: t.name, n, j, at }; at += n; return o; }).filter(o => o.name !== 'constant');
}
const still = ({ set }) => ({ t: 0, p: [0, 0, set.height], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], g: [0, 0, -1], q: set.joints.map(j => j.stand), qd: set.joints.map(() => 0), tau: set.joints.map(() => 0) });
/** keys: those of senses(). None = everything is open again. A key the controller does not have is passed over. */
export function cover(sim, keys) {
  const c = sim.ctl; sim.veil = null; if (c?.P) c.off = null; if (!c || !keys?.length) return; const all = senses(c).filter(o => keys.includes(o.key)), s0 = still(sim); if (!all.length) return;
  if (c.P) { const { P } = c, q = { s: s0, v: s0.v, cmd: [0, 0, 0], last: new Array(P.n).fill(0), ph: [0, Math.PI], k: 0, g: FLAT, P, extra: null }; c.off = new Map(all.map(o => [o.j, TERMS[o.name].get(q, P.terms[o.j])])); return; }
  const dark = all.some(o => o.name === 'command'), f = all.map(o => FIELD[o.name]).filter(Boolean); sim.veil = (s, cmd) => { const o = { ...s }; for (const k of f) o[k] = s0[k]; return [o, dark ? [0, 0, 0] : cmd]; };
}
