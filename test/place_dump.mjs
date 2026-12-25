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

// How the page sets a robot down at 24 places along the walk, for test/kit_place.py.   node test/place_dump.mjs <ground> <robot.urdf> <folder of the downloaded ground> <new folder>
import fs from 'fs'; import zlib from 'zlib'; import { ground, engine } from './walk.mjs'; import { load } from './robot.mjs'; import { Sim } from '../site/lib/sim.js'; import { robotFile, decode } from '../site/lib/ground.js';
const [id, urdf, from, to] = process.argv.slice(2), L = `test/tmp/${id}`, g = fs.existsSync(`site/data/${id}.json`) ? ground(id) : decode(JSON.parse(fs.readFileSync(L + '.json')), zlib.gunzipSync(fs.readFileSync(L + '.bin.gz'))), rob = load(urdf), s = new Sim(await engine(), g, rob), o = []; fs.mkdirSync(to, { recursive: true });
for (const f of ['scene.xml', 'ground.hf', 'ground.json']) fs.copyFileSync(`${from}/${f}`, `${to}/${f}`); fs.writeFileSync(`${to}/robot.xml`, robotFile(rob, s.an, s.set)); fs.writeFileSync(`${to}/robot.json`, JSON.stringify(s.set)); fs.copyFileSync('kit/real2dsim_env.py', `${to}/real2dsim_env.py`);
for (let i = 0; i < 24; i++) { const w = g.walk[Math.round((i + .5) / 24 * (g.walk.length - 12))]; s.place(w[1], w[2], null); const q = s.d.qpos; o.push([w[1], w[2], ...Array.from(q.subarray(0, 7 + s.n))]); }
fs.writeFileSync(`${to}/page.json`, JSON.stringify(o));
