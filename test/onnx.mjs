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

// The page's ONNX reader against the official onnxruntime: node test/onnx.mjs [folder ...] (files made by make_onnx.py and make_nets.py)
import fs from 'fs'; import { loadONNX } from '../site/lib/onnx.js';
let worst = 0, n = 0; for (const D of process.argv.length > 2 ? process.argv.slice(2) : ['test/tmp', 'test/tmp/nets']) for (const f of fs.readdirSync(D).filter(f => f.endsWith('.json') && f !== 'parity.json')) {
  let t; try { t = JSON.parse(fs.readFileSync(`${D}/${f}`)); } catch { continue; } if (!t.x || !t.y) continue; const file = t.file ?? `${D}/${f.replace('.json', '.onnx')}`;
  try { const side = {}; for (const s of fs.readdirSync(file.replace(/[^\\/]+$/, '') || '.').filter(s => s.endsWith('.data'))) side[s] = new Uint8Array(fs.readFileSync(file.replace(/[^\\/]+$/, '') + s)); const p = loadONNX(fs.readFileSync(file), side), big = Math.max(...t.y.flat().map(Math.abs), 1e-9); let e = 0; t.x.forEach((x, i) => p.run(Float32Array.from(x)).forEach((v, k) => { e = Math.max(e, Math.abs(v - t.y[i][k]) / big); })); const t0 = performance.now(); for (let i = 0; i < 50; i++) p.run(Float32Array.from(t.x[0])); worst = Math.max(worst, e); n++; console.log(e < 1e-5 ? 'ok  ' : 'FAIL', f.replace('.json', ''), 'input', p.size, '| memory', p.memory.join() || 'none', '|', [...new Set(p.ops)].join(), '| largest difference', e.toExponential(1), '|', ((performance.now() - t0) / 50).toFixed(3), 'ms'); } catch (e) { console.log('REFUSED', f, e.message); }
}
console.log(`${n} networks, largest difference ${worst.toExponential(1)} of the largest output`); try { loadONNX(new TextEncoder().encode('hello this is not a model')); console.log('FAIL text file taken'); } catch (e) { console.log('text file refused:', e.message); }
