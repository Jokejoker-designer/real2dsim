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

// The ready robots as the page saves them, and four seconds of the page's own run, for test/kit_robots.py.   node test/robots_dump.mjs <new folder>
import fs from 'fs'; import { ground, engine } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim } from '../site/lib/sim.js'; import { robotFile, sceneXML, hfieldFile } from '../site/lib/ground.js'; import { loadONNX } from '../site/lib/onnx.js'; import { PolicyRunner } from '../site/lib/policy.js'; import { plain, bind } from '../site/lib/settings.js';
const to = process.argv[2], mj = await engine(), g = ground('duong-nhua'), { z, state, boxes, ...info } = g;
for (const r of JSON.parse(fs.readFileSync('site/robots/robots.json')).filter(r => r.setup)) {
  const D = `${to}/${r.id}`, ready = JSON.parse(fs.readFileSync(`site/robots/${r.setup}`)), rob = load(`site/robots/${r.urdf}`), s = new Sim(mj, g, rob, { setup: { ready } }), p = ready.policy; fs.mkdirSync(D, { recursive: true }); if (p) { const n = loadONNX(fs.readFileSync(`site/robots/${r.id}/${p.file}`)); s.own = new PolicyRunner(n, bind(plain({ ...p, ready: true }), s.rob, s.an, s.set, n), g); s.use(null); fs.copyFileSync(`site/robots/${r.id}/${p.file}`, `${D}/${p.file}`); }
  fs.writeFileSync(`${D}/scene.xml`, sceneXML(g)); fs.writeFileSync(`${D}/ground.hf`, hfieldFile(g)); fs.writeFileSync(`${D}/ground.json`, JSON.stringify(info)); fs.writeFileSync(`${D}/robot.xml`, robotFile(rob, s.an, s.set)); fs.writeFileSync(`${D}/robot.json`, JSON.stringify({ ...s.set, ...(p ? { policy: p } : {}) })); for (const f of ['real2dsim_env.py', 'real2dsim_sensors.py', 'real2dsim_fast.py']) fs.copyFileSync(`kit/${f}`, `${D}/${f}`);
  const start = Array.from(s.d.qpos), run = []; s.cmd = [.5, 0, .2]; for (let k = 0; k < 2000; k++) { s.step(); if (k % 10 === 9) run.push([...Array.from(s.d.qpos.subarray(0, 7)), s.d.qvel[5]]); } fs.writeFileSync(`${D}/page.json`, JSON.stringify({ start, run })); console.log(r.id, 'page:', s.fallen || 'upright', s.state.p.map(v => v.toFixed(2)).join(' ')); s.free();
}
