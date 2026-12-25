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

// Three kinds of wheeled robots a student may bring, written here as small URDF files: does the page find the wheels, and does the robot go where it is told?   node test/wheels.mjs
import { parseURDF, analyse } from '../site/lib/robot.js'; import { engine } from './walk.mjs'; import { Sim } from '../site/lib/sim.js';
const I = (m, r) => `<inertial><mass value="${m}"/><inertia ixx="${m * r * r / 4}" ixy="0" ixz="0" iyy="${m * r * r / 2}" iyz="0" izz="${m * r * r / 4}"/></inertial>`, wheel = (n, r, l) => `<link name="${n}">${I(.4, r)}<collision><origin rpy="1.5708 0 0"/><geometry><cylinder radius="${r}" length="${l}"/></geometry></collision></link>`, box = (n, m, x, y, z, up = 0, more = '') => `<link name="${n}"><inertial><origin xyz="0 0 ${up}"/><mass value="${m}"/><inertia ixx="${m * (y * y + z * z) / 12}" ixy="0" ixz="0" iyy="${m * (x * x + z * z) / 12}" iyz="0" izz="${m * (x * x + y * y) / 12}"/></inertial><collision><origin xyz="0 0 ${up}"/><geometry><box size="${x} ${y} ${z}"/></geometry></collision>${more}</link>`, joint = (n, t, a, b, p, axis, lim = '') => `<joint name="${n}" type="${t}"><parent link="${a}"/><child link="${b}"/><origin xyz="${p}"/><axis xyz="${axis}"/>${lim}</joint>`;
const R = {
  'two wheels, ball': box('base', 3, .3, .25, .1, .05, '<collision><origin xyz="-.12 0 -.03"/><geometry><sphere radius=".03"/></geometry></collision>') + wheel('l', .06, .03) + wheel('r', .06, .03) + joint('lj', 'continuous', 'base', 'l', '.05 .15 0', '0 1 0') + joint('rj', 'continuous', 'base', 'r', '.05 -.15 0', '0 -1 0'),
  'two wheels, two casters': box('base', 20, .6, .4, .15, .12) + ['l', 'r'].map((s, i) => wheel(s, .1, .04) + joint(s + 'j', 'continuous', 'base', s, `.2 ${i ? -.24 : .24} 0`, '0 1 0') + `<link name="${s}f">${I(.2, .03)}</link>` + joint(s + 'swivel', 'continuous', 'base', s + 'f', `-.22 ${i ? -.15 : .15} 0`, '0 0 1') + wheel(s + 'c', .05, .03) + joint(s + 'cj', 'continuous', s + 'f', s + 'c', '-.04 0 -.05', '0 1 0')).join(''),
  'steered like a car': box('base', 4, .4, .15, .08, .03) + ['l', 'r'].map((s, i) => { const y = i ? -.12 : .12; return wheel(s + 'b', .05, .04) + joint(s + 'bj', 'continuous', 'base', s + 'b', `-.16 ${y} 0`, '0 1 0') + `<link name="${s}h">${I(.1, .03)}</link>` + joint(s + 'steer', 'revolute', 'base', s + 'h', `.16 ${y} 0`, '0 0 1', '<limit lower="-.45" upper=".45" effort="0" velocity="5"/>') + wheel(s + 'f', .05, .04) + joint(s + 'fj', 'continuous', s + 'h', s + 'f', '0 0 0', '0 1 0'); }).join(''),
};
const mj = await engine(), n = 400, w = []; for (let i = 0; i <= 80; i++) w.push([i / 4, i * .1, 0, .6]); const g = { id: 'flat', name: 'flat', mission: '-', cell: .05, nx: n, ny: n, x0: -10, y0: -10, z: new Float32Array(n * n), state: new Uint8Array(n * n).fill(1), boxes: [], walk: w, stats: {} }; let bad = 0; const say = (k, ok, more) => { bad += !ok; console.log(ok ? 'ok  ' : 'FAIL', k, more); };
for (const [k, x] of Object.entries(R)) {
  const r = parseURDF(`<robot name="t">${x}</robot>`), a = analyse(r), s = new Sim(mj, g, r, {}), go = (cmd, T) => { s.cmd = cmd; let v = 0, y = 0, m = 0; const N = T * 500; for (let i = 0; i < N; i++) { s.step(); if (i > N / 2) { v += s.state.v[0]; y += s.d.qvel[5]; m++; } } return [v / m, y / m]; }, near = (p, q, e) => Math.abs(p - q) < e;
  say(`${k}: found`, a.kind === 'wheels' && a.wheels.filter(v => v.idle).length === (k.includes('casters') ? 2 : 0) && a.wheels.filter(v => v.steer).length === (k.includes('car') ? 2 : 0), `${a.wheels.length} wheels`); go([0, 0, 0], 1); const x0 = s.state.p.slice(), b = go([0, 0, 0], 2), f = go([.5, 0, 0], 3), c = go(k.includes('car') ? [.5, 0, .6] : [.3, 0, .6], 4), d = go([-.3, 0, 0], 3);
  say(`${k}: stands still`, Math.hypot(b[0], b[1]) < .01, ''); say(`${k}: straight`, near(f[0], .5, .05) && near(f[1], 0, .05), f.map(v => v.toFixed(2)).join(' m/s, ')); say(`${k}: turns`, near(c[1], .6, .12), c.map(v => v.toFixed(2)).join(' m/s, ') + ' rad/s'); say(`${k}: back`, near(d[0], -.3, .05), d[0].toFixed(2)); say(`${k}: upright`, !s.fallen, ''); s.free();
}
process.exit(bad ? 1 : 0);
