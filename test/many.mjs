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

// How often does the sample gait finish?  4 starts a few cm and degrees apart on every ground.   node test/many.mjs robot.urdf '{"lift":0.3}' ...
import { engine, ground } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim, heading } from '../site/lib/sim.js'; import { Trot } from '../site/lib/gait.js';
const mj = await engine(), ids = (process.env.G || 'duong-nhua cong-truong loi-la-rung loi-da doc-rung').split(' '), [, , f, ...sets] = process.argv, st = [[0, 0, 0], [.06, .05, .1], [-.05, .06, -.1], [.04, -.07, .15]];
for (const c of (sets.length ? sets : ['{}'])) { const o = JSON.parse(c); let all = 0, line = []; for (const id of ids) { const g = ground(id); let ok = 0, why = [], s; for (const [x, y, a] of st) { s = s || new Sim(mj, g, load(f)); s.own = s.ctl = new Trot(s.an, s.set, o); s.auto = false; s.cmd = [0, 0, 0]; s.done = false; s.place(x, y, heading(g.walk, 0) + a); while (s.t < 1) s.step(); s.auto = true; while (s.t < 75 && !s.fallen && !s.done) s.step(); if (s.done) ok++; else why.push((s.fallen === 'fell' ? 'x' : s.fallen ? 'o' : '-') + s.s.toFixed(1)); } s.free(); all += ok; line.push(`${ok}/4 ${why.join(' ')}`.padEnd(22)); } console.log(f.split('/').pop().slice(0, 10).padEnd(11), c.padEnd(28), String(all).padStart(2) + '/20', line.join('| ')); }
