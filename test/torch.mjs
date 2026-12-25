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

// The page's reader of PyTorch files against PyTorch itself. First: python test/torch_answers.py <files>; then: node test/torch.mjs
import fs from 'fs'; import { loadTorch } from '../site/lib/torch.js';
let worst = 0, n = 0, no = 0; const only = process.argv[2]; for (const t of JSON.parse(fs.readFileSync('test/tmp/torch.json'))) { if (only && !t.file.includes(only)) continue; const name = t.file.split('/').slice(-4).join('/');
  try { const p = await loadTorch(fs.readFileSync(t.file).buffer.slice(0), { activation: t.activation }), big = Math.max(...t.y.flat().map(Math.abs), 1e-9); let e = p.size === t.x[0].length && p.acts === t.y[0].length ? 0 : 1; const t0 = performance.now(); t.x.forEach((x, i) => p.run(Float32Array.from(x)).forEach((v, k) => { e = Math.max(e, Math.abs(v - t.y[i][k]) / big); })); const ms = (performance.now() - t0) / t.x.length; p.reset(); const again = p.run(Float32Array.from(t.x[0])).reduce((s, v, k) => Math.max(s, Math.abs(v - t.y[0][k]) / big), 0); worst = Math.max(worst, e, again); n++; console.log(e < 1e-5 && again < 1e-5 ? 'ok  ' : 'FAIL', name, '|', p.kind, p.size, '->', p.acts, '| memory', p.memory.length ? 'yes' : 'no', '|', p.ops.join().slice(0, 60), '| largest difference', e.toExponential(1), 'after a reset', again.toExponential(1), '|', ms.toFixed(2), 'ms'); } catch (e) { no++; console.log('REFUSED', name, '|', e.message.slice(0, 260)); } }
console.log(`${n} files run, ${no} refused, largest difference ${worst.toExponential(1)} of the largest output`);
