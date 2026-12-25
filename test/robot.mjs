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

import fs from 'fs'; import path from 'path'; import { parseURDF, analyse, setup, readMesh, fkLeg } from '../site/lib/robot.js';
export const load = (file, out = {}) => { // as if the whole robot folder was dropped: every mesh the URDF names, wherever it lies in the folder
  const text = fs.readFileSync(file, 'utf8'), want = new Set([...text.matchAll(/filename\s*=\s*"([^"]+)"/g)].map(m => m[1].split(/[\\/]/).pop().toLowerCase())), M = {}; let dir = path.dirname(file); for (let up = 0; up < 3 && want.size; up++, dir = path.dirname(dir)) (function w(d, deep) { if (deep > 4) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), k = e.name.toLowerCase(); if (e.isDirectory()) { if (e.name !== '.git') w(p, deep + 1); } else if (want.has(k)) { M[k] = readMesh(e.name, fs.readFileSync(p)); want.delete(k); } } })(dir, 0); out.missing = [...want]; return parseURDF(text, M); };
if (process.argv[1].endsWith('robot.mjs')) for (const f of process.argv.slice(2)) { const r = load(f), a = analyse(r), s = setup(r, a); console.log('==', r.name, 'mass', r.mass.toFixed(2), 'joints', r.joints.length, 'legs', a.legs.length, a.kind, 'reach', a.reach.toFixed(3), 'height', s.height, 'warn', r.warn); for (const g of a.legs) console.log(g.js.map(j => j.name).join(' '), 'foot', g.foot.map(v => v.toFixed(3)).join(), 'r', g.r, g.has ? 'in file' : 'added', 'stand', g.js.map(j => s.joints[j.i].stand.toFixed(2)).join(), 'at', fkLeg(g, g.js.map(j => s.joints[j.i].stand)).map(v => v.toFixed(3)).join()); console.log(s.joints.slice(0, 3).map(j => `${j.name} tau ${j.tau} (${j.from.tau}) kp ${j.kp} kd ${j.kd}`).join(' | ')); console.log(s.ask.join('\n')); }
