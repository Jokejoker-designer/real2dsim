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

// Checks the ground only, no robot: is it clean, is it whole along the walk, and does MuJoCo feel exactly the heights in the file?
//   node test/ground.mjs [id | folder/id ...]
import fs from 'fs'; import zlib from 'zlib'; import load from '../site/vendor/mujoco/mujoco.js'; import { decode, height, sceneXML, hfieldFile } from '../site/lib/ground.js';
const mj = await load(), R = .025, args = process.argv.slice(2), ids = args.length ? args : JSON.parse(fs.readFileSync('site/data/grounds.json')).map(g => g.id); let bad = 0; try { mj.FS.mkdir('/w'); } catch { }
const pct = (a, p) => { const s = Float64Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
for (const id of ids) {
  const base = id.includes('/') ? id : `site/data/${id}`, g = decode(JSON.parse(fs.readFileSync(base + '.json')), zlib.gunzipSync(fs.readFileSync(base + '.bin.gz'))), { nx, ny, cell, x0, y0, z, state, walk: W } = g, N = nx * ny, say = [];
  const xy = k => [x0 + (k % nx + .5) * cell, y0 + (Math.floor(k / nx) + .5) * cell], D = new Float32Array(N).fill(9), r = Math.ceil(1.5 / cell);
  for (const w of W) { const i0 = Math.floor((w[1] - x0) / cell), j0 = Math.floor((w[2] - y0) / cell); for (let j = Math.max(0, j0 - r); j <= Math.min(ny - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(nx - 1, i0 + r); i++) { const k = j * nx + i, [x, y] = xy(k), e = Math.hypot(x - w[1], y - w[2]); if (e < D[k]) D[k] = e; } }
  const strip = []; for (let k = 0; k < N; k++) if (D[k] <= 1.5) strip.push(k); const seen = strip.filter(k => state[k] === 2);
  // largest patch nobody measured inside the strip
  const mark = new Uint8Array(N); let hole = 0; for (const s of strip) { if (state[s] === 2 || mark[s]) continue; let n = 0; const q = [s]; mark[s] = 1; while (q.length) { const k = q.pop(); n++; for (const o of [1, -1, nx, -nx]) { const m = k + o; if (m >= 0 && m < N && D[m] <= 1.5 && state[m] !== 2 && !mark[m]) { mark[m] = 1; q.push(m); } } } hole = Math.max(hole, n); }
  // single cells that stick out of their neighbours, and steps between neighbours
  let spike = 0, cliff = 0; for (const k of seen) { const i = k % nx, j = Math.floor(k / nx); if (i < 1 || j < 1 || i > nx - 2 || j > ny - 2) continue; const nb = [-nx - 1, -nx, -nx + 1, -1, 1, nx - 1, nx, nx + 1].map(o => z[k + o]).sort((a, b) => a - b); if (z[k] > nb[7] + .04 || z[k] < nb[0] - .04) spike++; if (Math.max(Math.abs(z[k + 1] - z[k]), Math.abs(z[k + nx] - z[k])) > .15) cliff++; }
  const cam = W.map(w => w[3] - height(g, w[1], w[2])), block = Math.min(99, ...g.boxes.map(b => Math.min(...W.map(w => { const c = Math.cos(b[6] || 0), s = Math.sin(b[6] || 0), u = (w[1] - b[0]) * c + (w[2] - b[1]) * s, v = -(w[1] - b[0]) * s + (w[2] - b[1]) * c; return Math.hypot(Math.max(0, Math.abs(u) - b[2]), Math.max(0, Math.abs(v) - b[3])); }))));
  // 400 feet (balls of 5 cm) let down straight on measured ground: where they come to rest against where the file says they must
  let rnd = 7; const rand = () => (rnd = (rnd * 48271) % 2147483647) / 2147483647, feet = []; while (feet.length < 400) { const [x, y] = xy(seen[Math.floor(rand() * seen.length)]); feet.push([x + (rand() - .5) * cell, y + (rand() - .5) * cell]); }
  const rest = ([x, y]) => { let h = -1e9; for (let a = -R; a <= R + 1e-9; a += R / 8) for (let b = -R; b <= R + 1e-9; b += R / 8) { const q = R * R - a * a - b * b; if (q >= 0) h = Math.max(h, height(g, x + a, y + b) + Math.sqrt(q)); } return h; };
  mj.FS.writeFile('/w/ground.hf', hfieldFile(g)); const balls = feet.map(([x, y]) => `<body pos="${x} ${y} ${rest([x, y]) + .03}"><joint type="slide" axis="0 0 1" damping="2"/><geom type="sphere" size="${R}" mass=".5" contype="1" conaffinity="2"/></body>`).join('');
  mj.FS.writeFile('/w/scene.xml', sceneXML({ ...g, boxes: [] }).replace(/<include file="robot.xml"\/>/, '').replace('</worldbody>', balls + '</worldbody>')); const m = mj.MjModel.mj_loadXML('/w/scene.xml'), d = new mj.MjData(m); for (let k = 0; k < 750; k++) mj.mj_step(m, d);
  const off = feet.map((f, i) => .03 + d.qpos[i]), fell = off.filter(v => v < -.1).length, abs = off.map(Math.abs); d.delete(); m.delete();
  const rows = { 'measured %': [100 * seen.length / strip.length, v => v >= 60], 'largest gap m2': [hole * cell * cell, v => v <= 2], 'spikes per 1000': [1000 * spike / seen.length, v => v <= 5], 'steps>15cm per 1000': [1000 * cliff / seen.length, () => true], 'camera over ground cm p5': [100 * pct(cam, .05), () => true], 'p50': [100 * pct(cam, .5), () => true], 'p95': [100 * pct(cam, .95), () => true], 'nearest block m': [block, v => v >= .3], 'feet off mm p50': [1000 * pct(abs, .5), v => v <= 2], 'p99': [1000 * pct(abs, .99), v => v <= 15], 'fell through': [fell, v => v === 0] };
  const f = Object.entries(rows).filter(([, [v, ok]]) => !ok(v)).map(([k]) => k); bad += f.length > 0; console.log((f.length ? 'FAIL ' : 'ok   ') + g.id.padEnd(14), Object.entries(rows).map(([k, [v]]) => `${k} ${v.toFixed(1)}`).join(' | '), f.length ? ' <- ' + f.join(', ') : '');
}
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
