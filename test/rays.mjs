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

// L7: the ray caster against trying every triangle, against every disc, and against MuJoCo.   node test/rays.mjs [out dir]
import fs from 'fs'; import zlib from 'zlib'; import { readDots } from '../site/lib/dots.js'; import { ground } from './walk.mjs'; import { Mesh, Field, World, Things, placed, FAR } from '../site/lib/rays.js';
export const meshOf = f => { const b = fs.readFileSync(f); return Mesh.read(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
export const dotsOf = id => { const f = `site/data/${id}.dots.gz`; return fs.existsSync(f) ? readDots(zlib.gunzipSync(fs.readFileSync(f))) : null; };
export const worldOf = (id, use = true, disc, dots = dotsOf(id)) => { const g = ground(id), f = `site/data/${id}.props.json`, p = use && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : null; return new World(g, dots, p, p && p.models.map(m => meshOf(`site/assets/${m.id}.ray`)), disc); };
if (process.argv[1].endsWith('rays.mjs')) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, unit = () => { const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; }, out = process.argv[2]; let bad = 0; const say = (n, e, all, hits) => { e.sort((a, b) => a - b); const ok = e.filter(v => v <= .001).length / all; if (ok < .999) bad++; console.log(`${ok >= .999 ? 'ok  ' : 'FAIL'} ${n}: ${all} rays, ${hits} hits, within 1 mm ${(100 * ok).toFixed(3)} %, worst ${(e.at(-1) * 1000).toFixed(4)} mm`); };
  for (const id of ['spruce_18', 'beech_gold_17', 'silo_truck', 'box_1']) { // every triangle tried
    const m = meshOf(`site/assets/${id}.ray`), T = m.tri, e = []; let hits = 0; const N = 3000; for (let r = 0; r < N; r++) { const d = unit(), b = m.box, c = [0, 1, 2].map(a => b[a] + (b[a + 3] - b[a]) * rnd()), L = 3 + 20 * rnd(), o = c.map((v, a) => v - d[a] * L * (r % 5 ? 1 : 0)); let best = 60;
      for (let i = 0; i < m.n; i++) { const k = 9 * i, a = [T[k + 3], T[k + 4], T[k + 5]], b2 = [T[k + 6], T[k + 7], T[k + 8]], X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], D = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], n = X(a, b2), dn = D(n, d); if (Math.abs(dn) < 1e-14) continue; const s = [o[0] - T[k], o[1] - T[k + 1], o[2] - T[k + 2]], t = -D(n, s) / dn; if (t <= 1e-6 || t >= best) continue; const p = s.map((v, j) => v + t * d[j]), nn = D(n, n), u = D(X(p, b2), n) / nn, v = D(X(a, p), n) / nn; if (u < 0 || v < 0 || u + v > 1) continue; if (m.leaf?.[i]) { const j = 6 * i, U = m.uv, S = m.size, w = 1 - u - v, x = Math.min(S - 1, Math.floor((U[j] * w + U[j + 2] * u + U[j + 4] * v) * S)), y = Math.min(S - 1, Math.floor((U[j + 1] * w + U[j + 3] * u + U[j + 5] * v) * S)); if (!m.mask[y * S + x]) continue; } best = t; }
      const t = m.ray(...o, ...d, 60); if (best < 60) hits++; e.push(Math.abs(t - best)); } say(`model ${id}`, e, N, hits); }
  { // placed models: the tree of boxes against each model in turn
    const w = worldOf('loi-da'), e = []; let hits = 0; const N = 4000; for (let r = 0; r < N; r++) { const o = [w.g.walk[r % w.g.walk.length][1], w.g.walk[r % w.g.walk.length][2], w.g.walk[r % w.g.walk.length][3]], d = unit(); let best = 40; for (const x of w.things.list) { const t = new Things([x]).ray(...o, ...d, best); if (t < best) best = t; } const t = w.things.ray(...o, ...d, 40); if (best < 40) hits++; e.push(Math.abs(t - best)); } say('169-odd placed models', e, N, hits);
    const D = w.dots[0], q = []; hits = 0; for (let r = 0; r < 3000; r++) { const o = [w.g.walk[r % w.g.walk.length][1], w.g.walk[r % w.g.walk.length][2], w.g.walk[r % w.g.walk.length][3]], d = unit(), v = D.v; const t = D.ray(...o, ...d, 40); let best = 40; for (let i = 0; i < D.n; i++) { const p = [0, 1, 2].map(a => D.P[3 * i + a] - o[a]), h = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if (h <= .02 || h >= best || p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - h * h >= D.rr[D.A[i]]) continue; let lo = 0, hi = 1e9; for (let a = 0; a < 3; a++) { const c = Math.floor(D.P[3 * i + a] / v + 1e-6) * v - o[a], x = c / d[a], y = (c + v) / d[a]; lo = Math.max(lo, Math.min(x, y)); hi = Math.min(hi, Math.max(x, y)); } if (lo < hi - 1e-7) best = h; } if (best < 40) hits++; q.push(Math.abs(t - best)); } const near = q.filter(v => v <= .1).length; console.log(`     lidar points: ${q.length} rays, ${hits} hits, same point ${(100 * q.filter(v => v < .001).length / q.length).toFixed(2)} %, within one voxel ${(100 * near / q.length).toFixed(2)} % (the first voxel met wins, by design)`); if (near / q.length < .999) bad++; }
  if (out) { fs.mkdirSync(out, { recursive: true }); for (const id of ['duong-nhua', 'loi-la-rung', 'loi-da']) { // all cells taken as known, to compare with MuJoCo, which has no holes
    const g = ground(id), F = new Field({ ...g, state: new Uint8Array(g.nx * g.ny).fill(2) }), N = 20000, O = new Float64Array(7 * N); for (let r = 0; r < N; r++) { const w = g.walk[Math.floor(rnd() * g.walk.length)], d = unit(); if (r % 3) d[2] = -Math.abs(d[2]) * (r % 3 === 1 ? 1 : .15); const L = Math.hypot(...d), u = d.map(v => v / L), o = [w[1], w[2], w[3] + 3 * rnd() * rnd()], t = F.ray(...o, ...u, 60); O.set([...o, ...u, t], 7 * r); } fs.writeFileSync(`${out}/mj_${id}.bin`, Buffer.from(O.buffer)); fs.writeFileSync(`${out}/mj_${id}.hf`, Buffer.from(new Float32Array(g.z).buffer)); fs.writeFileSync(`${out}/mj_${id}.json`, JSON.stringify({ nx: g.nx, ny: g.ny, cell: g.cell, x0: g.x0, y0: g.y0 })); } }
  process.exit(bad ? 1 : 0);
}
