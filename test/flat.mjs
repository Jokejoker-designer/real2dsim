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

import { engine } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim } from '../site/lib/sim.js';
const mj = await engine(), nx = 400, ny = 200, flat = { id: 'flat', name: 'flat', mission: '-', nx, ny, cell: .05, x0: -5, y0: -5, z: new Float32Array(nx * ny).map((_, i) => i ? 0 : .01), state: new Uint8Array(nx * ny).fill(2), boxes: [], walk: [[0, 0, 0, 0], [20, 14, 0, 0]] };
for (const f of ['site/robots/go2/go2.urdf', 'test/robots/spotmicro/spot_micro.urdf']) for (const c of (process.env.C || '.3,0,0 .5,0,0 0,.2,0 0,0,.6').split(' ')) {
  const s = new Sim(mj, flat, load(f)); s.cmd = c.split(',').map(Number); if (f.includes('micro')) s.cmd = s.cmd.map(v => v * .4); while (s.t < 1) s.step(); const p0 = s.state.p.slice(), y0 = Math.atan2(s.state.R[3], s.state.R[0]); let zs = 0, k = 0, sat = 0; while (s.t < 6 && !s.fallen) { s.step(); if (s.k % 10 === 0) { const st = s.read(); zs += st.p[2]; k++; s.set.joints.forEach((j, i) => { if (Math.abs(j.kp * (s.target[i] - st.q[i])) > j.tau) sat++; }); } }
  const st = s.read(), dt = s.t - 1; console.log(s.set.robot.padEnd(16), 'cmd', s.cmd.map(v => v.toFixed(2)).join(), '-> v', ((st.p[0] - p0[0]) / dt).toFixed(2), ((st.p[1] - p0[1]) / dt).toFixed(2), 'turn', ((Math.atan2(st.R[3], st.R[0]) - y0) / dt).toFixed(2), 'height', (zs / k).toFixed(3), 'of', s.set.height.toFixed(3), 'saturated %', (100 * sat / k / s.n).toFixed(0), s.fallen || 'ok'); s.free(); }
