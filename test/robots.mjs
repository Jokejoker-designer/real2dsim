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

// The sample robots with their own controllers: on a flat plate (speed, turning, standing), then along the ANYmal path of every ground.   node test/robots.mjs [robot ...]   (G="ground ground" picks the grounds, G=flat only the plate, STARTS=4 runs every ground from four starts a few cm and degrees apart)
import fs from 'fs'; import { load as rob } from './robot.mjs'; import { ground, engine } from './walk.mjs'; import { Sim, heading } from '../site/lib/sim.js'; import { loadONNX } from '../site/lib/onnx.js'; import { PolicyRunner } from '../site/lib/policy.js'; import { plain, bind } from '../site/lib/settings.js';
const LIST = JSON.parse(fs.readFileSync('site/robots/robots.json')), mj = await engine(), pick = process.argv.slice(2), G = (process.env.G || 'flat duong-nhua cong-truong loi-la-rung loi-da doc-rung').split(' ');
export const make = (r, g) => { const at = `site/robots/${r.id}/`, ready = r.setup && JSON.parse(fs.readFileSync(`site/robots/${r.setup}`)), s = new Sim(mj, g, rob(`site/robots/${r.urdf}`), { setup: { ready } }); if (ready?.policy) { const p = ready.policy, n = loadONNX(fs.readFileSync(at + p.file)); s.own = new PolicyRunner(n, bind(plain({ ...p, ready: true }), s.rob, s.an, s.set, n), g); s.use(null); } return s; };
const flat = () => { const n = 400, w = []; for (let i = 0; i <= 80; i++) w.push([i / 4, i * .1, 0, .6]); return { id: 'flat', name: 'flat', mission: '-', cell: .05, nx: n, ny: n, x0: -10, y0: -10, z: new Float32Array(n * n), state: new Uint8Array(n * n).fill(1), boxes: [], walk: w, stats: {} }; };
for (const r of LIST.filter(r => !pick.length || pick.includes(r.id))) for (const id of G) {
  if (process.env.STARTS && id !== 'flat') { const g = ground(id), out = []; let ok = 0; for (const [x, y, a] of [[0, 0, 0], [.06, .05, .1], [-.05, .06, -.1], [.04, -.07, .15]]) { const s = make(r, g); s.place(x, y, heading(g.walk, 0) + a); s.auto = true; const T = s.t; while (s.t < T + 90 && !s.fallen && !s.done) s.step(); ok += !!s.done; out.push(`${s.done ? 'finished' : s.fallen || 'stuck or slow'} ${s.s.toFixed(1)}`); s.free(); } console.log(r.name.padEnd(22), id.padEnd(13), `${ok} of 4 finished: ${out.join(', ')} (path ${g.stats.walk_m ?? ''} m)`); continue; }
  const g = id === 'flat' ? flat() : ground(id), s = make(r, g), t0 = performance.now(), go = (cmd, T) => { const a = s.t; s.cmd = cmd; const x = s.state.p.slice(); let yaw = 0, v = 0, n = 0; while (s.t < a + T && !s.fallen) { s.step(); if (s.t > a + T / 2) { v += s.d.qvel[0] * s.state.R[0] + s.d.qvel[1] * s.state.R[3]; yaw += s.d.qvel[5]; n++; } } return { v: v / n, yaw: yaw / n, d: Math.hypot(s.state.p[0] - x[0], s.state.p[1] - x[1]) }; };
  if (id === 'flat') { const T = s.set.top || [.5, 0, .9], a = go([0, 0, 0], 4), h = s.state.p[2] - s.set.height, b = go([T[0] * .6, 0, 0], 5), c = go([0, 0, T[2] * .6], 5), e = go([-T[0] * .4, 0, 0], 4); console.log(r.name.padEnd(22), 'flat         ', `${s.fallen || 'upright'}, stands ${(h * 100).toFixed(1)} cm off, drifts ${(a.d * 100).toFixed(1)} cm in 4 s | asked ${(T[0] * .6).toFixed(2)} m/s got ${b.v.toFixed(2)} | asked ${(T[2] * .6).toFixed(2)} rad/s got ${c.yaw.toFixed(2)} | back ${(-T[0] * .4).toFixed(2)} got ${e.v.toFixed(2)} | ${(s.t * 1000 / (performance.now() - t0)).toFixed(1)}x real time`); }
  else { const a = go([0, 0, 0], 3); s.auto = true; const T = s.t; while (s.t < T + 90 && !s.fallen && !s.done) s.step(); console.log(r.name.padEnd(22), id.padEnd(13), `${s.done ? 'FINISHED' : s.fallen || 'time out'}: ${s.s.toFixed(1)} of ${s.cum.at(-1).toFixed(1)} m in ${(s.t - T).toFixed(0)} s, stood ${(a.d * 100).toFixed(1)} cm away, ${(s.t * 1000 / (performance.now() - t0)).toFixed(1)}x real time`); }
  s.free();
}
