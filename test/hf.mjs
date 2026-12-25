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

// Is the ground in MuJoCo the ground in the file (not mirrored)? Rays from above against our own heights.
import { engine, ground } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim } from '../site/lib/sim.js'; import { height } from '../site/lib/ground.js';
const mj = await engine(), g = ground('doc-rung'), s = new Sim(mj, g, load('site/robots/go2/go2.urdf')); const e = [], gid = mj.IntBuffer.FromArray ? mj.IntBuffer.FromArray([0]) : new mj.IntBuffer(1); for (let i = 0; i < 300; i++) { const x = g.x0 + g.cell * (2 + Math.random() * (g.nx - 5)), y = g.y0 + g.cell * (2 + Math.random() * (g.ny - 5)); if (Math.hypot(x, y) < 1) continue; let d; try { d = mj.mj_ray(s.m, s.d, [x, y, 30], [0, 0, -1], [1, 1, 1, 1, 1, 1], 1, -1, gid, null); } catch (er) { console.log('ray', String(er).slice(0, 200)); break; } e.push(Math.abs(30 - (typeof d === 'number' ? d : d[0]) - height(g, x, y))); }
e.sort((a, b) => a - b); console.log('n', e.length, 'median error m', e[e.length >> 1], 'p95', e[Math.floor(e.length * .95)]);
