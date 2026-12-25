// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// A short exam for a policy on a flat floor: stand, walk, turn. Used to check that a policy was read the right way, and to choose between ways of reading when its files do not say.
import { Sim } from './sim.js'; import { setup } from './robot.js'; import { PolicyRunner } from './policy.js';
export function flat() { const n = 500, w = []; for (let i = 0; i <= 160; i++) w.push([i / 4, i * .1, 0, .6]); return { id: 'flat', name: 'flat', mission: '-', cell: .1, nx: n, ny: n, x0: -25, y0: -25, z: new Float32Array(n * n), state: new Uint8Array(n * n).fill(1), boxes: [], walk: w, stats: {} }; }
/** What to ask in the exam: half a metre per second or what the policy was trained for, and a turn. */
export const ask = P => { const hi = P.cmd?.hi ?? [1, 1, 1]; return { walk: Math.min(.5, Math.max(.2, hi[0] || 0)), turn: hi[2] > 0 ? Math.min(.5, hi[2]) : 0 }; };
/** Runs one reading of a policy. plan: [seconds standing, walking, turning]. A generator: every yield is a moment to do something else. Returns what was measured. */
export function* exam(mj, rob, an, opts, net, P, plan = [2, 10, 4]) {
  const g = flat(), s = new Sim(mj, g, rob, { an, setup: { ...opts, policy: P.motors } }), A = ask(P), out = { asked: A, stand: null, walk: null, turn: null, fallen: null, t: 0 }; try {
    s.use(new PolicyRunner(net, P, g)); const phase = function* (cmd, T) { if (!T) return null; const a = s.t, p = s.state.p.slice(), y0 = Math.atan2(s.state.R[3], s.state.R[0]); let v = 0, w = 0, n = 0, side = 0; s.cmd = cmd; while (s.t < a + T - 1e-9 && !s.fallen) { s.step(); if (s.t > a + T * .3) { const { R } = s.state, V = s.d.qvel, h = Math.hypot(R[0], R[3]) || 1; v += (V[0] * R[0] + V[1] * R[3]) / h; side += (V[1] * R[0] - V[0] * R[3]) / h; w += s.d.qvel[5]; n++; } if (s.k % 50 === 0) yield s.t; } const e = s.state.p; return { v: v / (n || 1), side: side / (n || 1), w: w / (n || 1), moved: Math.hypot(e[0] - p[0], e[1] - p[1]), t: s.t - a, tilt: Math.acos(Math.min(1, Math.max(-1, -s.state.g[2]))) * 57.3, y0 }; };
    out.stand = yield* phase([0, 0, 0], plan[0]); if (!s.fallen) out.walk = yield* phase([A.walk, 0, 0], plan[1]); if (!s.fallen && A.turn) out.turn = yield* phase([0, 0, A.turn], plan[2]);
  } finally { out.fallen = s.fallen || null; out.t = s.t; s.free(); }
  const f = out.walk ? out.walk.v / A.walk : 0; out.score = out.t / (plan[0] + plan[1] + (A.turn ? plan[2] : 0)) + (out.fallen ? 0 : 1 + Math.max(-1, 1 - Math.abs(1 - f)) - Math.min(1, Math.abs(out.walk?.side ?? 0) / A.walk) * .5 + (out.turn ? .5 * Math.max(-1, 1 - Math.abs(1 - out.turn.w / A.turn)) : 0)); out.ok = !out.fallen && f >= .5; return out;
}
/** Several ways to read one policy: tries each for a few seconds and keeps the one that walks best. An earlier one (a better guess) only loses to a clearly better one. Yields { i, n } while it works. */
export function* choose(mj, rob, an, opts, net, L, plan = [1, 3, 0]) { let best = null; for (const [i, l] of L.entries()) { const e = exam(mj, rob, an, opts, net, l.P, plan); let r; while (!(r = e.next()).done) yield { i, n: L.length }; l.r = r.value; if (!best || l.r.score > best.r.score + .2) best = l; } return best; }
