// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// The numbers a policy gets, against a second program written from the deployment code of each project (test/inputs.py).   node test/inputs.mjs <cases.json> <out.json> name ...
// Random robot states, commands and network answers; no physics. Writes everything down, then inputs.py works out the same numbers its own way.
import fs from 'fs'; import path from 'path'; import { load } from './robot.mjs'; import { analyse, setup, quatR, rot, tr } from '../site/lib/robot.js'; import { openPolicy, readings } from '../site/lib/load.js'; import { readSettings } from '../site/lib/settings.js'; import { PolicyRunner } from '../site/lib/policy.js';
const [cf, out, ...pick] = process.argv.slice(2), C = JSON.parse(fs.readFileSync(cf)), res = []; let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
const n = 80, cell = .1, z = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) z[j * n + i] = .1 * (i + .5) * cell - .07 * (j + .5) * cell; const g = { nx: n, ny: n, cell, x0: -4, y0: -4, z, state: new Uint8Array(n * n).fill(1), boxes: [] }; // a tilted plane, so that the order of a height map shows
for (const c of C.cases.filter(c => pick.includes(c.name))) {
  const at = f => path.resolve(C.root, f), rob = load(at(c.urdf)), an = analyse(rob), set = setup(rob, an, {}), F = c.files.map(f => ({ name: f, buf: fs.readFileSync(at(f)) })), net = c.fake && { size: c.fake[0], acts: c.fake[1] }, O = net ? { net, ...readSettings(F.map(f => ({ name: f.name, text: f.buf.toString() })), net) } : await openPolicy(F), L = readings(O.net, O.settings, rob, an, set, {}), P = L[0].P, run = new PolicyRunner({ run: () => [] }, P, g), T = [];
  for (let k = 0; k < 30; k++) { const q = [R(), R(), R(), R()], l = Math.hypot(...q), Q = q.map(v => v / l), M = quatR(Q), vw = [R() * 2, R() * 2, R()], w = [R() * 4, R() * 4, R() * 4], s = { t: k / P.hz, p: [R(), R(), .5 + R() * .1], R: M, v: rot(tr(M), vw), w, g: rot(tr(M), [0, 0, -1]), q: rob.joints.map(() => R() * 1.5), qd: rob.joints.map(() => R() * 20), tau: rob.joints.map(() => 0) }, cmd = [R(), R() * .5, R()], a = Array.from({ length: P.n }, () => R() * 3), kept = P.cmd ? cmd.map((v, i) => Math.min(P.cmd.hi[i], Math.max(P.cmd.lo[i], v))) : cmd; const x = Array.from(run.input(s, kept)), target = run.act(a); T.push({ quat: Q, p: s.p, vw, w, q: s.q, qd: s.qd, cmd, a, x, target }); }
  res.push({ name: c.name, urdf: at(c.urdf), files: c.files.map(at), joints: rob.joints.map(j => j.name), wheels: P.modes, hz: P.hz, how: L[0].name, steps: T, kp: Object.fromEntries(Object.entries(P.motors).map(([k, m]) => [k, [m.kp, m.kd, m.stand]])) }); console.log(c.name, P.size, 'in', P.n, 'out', P.hz, 'Hz');
}
fs.writeFileSync(out, JSON.stringify(res));
