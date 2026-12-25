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

// L8: the physics thread with and without a sensor reading its motion: the same steps, bit for bit.   node test/worker_sense.mjs
import { ground, engine } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim } from '../site/lib/sim.js'; import { quatR } from '../site/lib/robot.js'; import { Sensor, mount, trunk } from '../site/lib/sensors.js'; import { World } from '../site/lib/rays.js';
const mj = await engine(), rob = load('site/robots/go2/go2.urdf'), run = (g, on) => { const s = new Sim(mj, g, rob), T = trunk(rob), w = on && new World(g), e = on && new Sensor('mid360', 1), o = []; s.auto = true; while (s.t < 8 && !s.fallen) { s.step(); if (on) { const R = quatR(s.d.qpos.subarray(3, 7)); if (s.k % 50 === 0) e.shot(w, Array.from(s.d.qpos.subarray(0, 3)), R); } if (s.k % 25 === 0) o.push(...s.d.qpos); } s.free(); return Float64Array.from(o); };
let bad = 0; for (const id of ['duong-nhua', 'cong-truong']) { const g = ground(id), a = run(g, false), b = run(g, true); let d = 0; a.forEach((v, i) => { if (!Object.is(v, b[i])) d++; }); if (d || a.length !== b.length) bad++; console.log(d ? 'FAIL' : 'ok  ', id, a.length, 'numbers,', d, 'different'); } process.exit(bad);
