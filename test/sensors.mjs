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

// L6 and L9: every sensor in front of a flat wall, then its speed on a real ground.   node test/sensors.mjs [ground]
import { Sensor, SENSORS } from '../site/lib/sensors.js'; import { GROUND, NONE } from '../site/lib/rays.js'; import { worldOf } from './rays.mjs'; import { shiftAt } from '../site/lib/measured.js';
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1], wall = d => ({ kind: GROUND, face: 1, ray(ox, oy, oz, dx, dy, dz, most) { const t = dx > 1e-9 ? (d - ox) / dx : 1e9; this.kind = t < most ? GROUND : NONE; return Math.min(t, most); } }), sph = d => ({ kind: GROUND, face: 1, ray(a, b, c, d1, e, f, most) { this.kind = d < most ? GROUND : NONE; return Math.min(d, most); } }), sd = v => { const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length)]; }; let bad = 0; const line = (ok, t) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', t); };
const FOV = { mid360: [360, -7, 52], l2: [360, 0, 90], xt32: [360, -16, 15], vlp16: [360, -15, 15], a1: [360, 0, 0], d435i: [87, -29, 29], vl53: [45, -22.5, 22.5], luna: [2, -1, 1], sr04: [15, -7.5, 7.5] }, RATE = { mid360: 200000, l2: 64000, xt32: 640000, vlp16: 288000, a1: 8000 }, WANT = { mid360: [[10, .02], [.2, .03]], l2: [[5, .01]], xt32: [[20, .003]], vlp16: [[20, .01]], a1: [[2, .015], [4, .018], [10, .1125]], d435i: [[1, .00717], [2, .02868]], vl53: [[.15, .015 / 2.7], [.5, .055 / 2.7]], luna: [[.5, .005], [1, .011], [2, .03]], sr04: [[1, .003]] };
for (const [id, s] of Object.entries(SENSORS)) {
  if (s.give === 'imu') { const e = new Sensor(id, 3), a = [], g = []; for (let i = 0; i < 20000; i++) { const r = e.imu([0, 0, 9.80665], [0, 0, 0]); a.push(r.acc[0]); g.push(r.gyro[0]); } const A = sd(a)[1], G = sd(g)[1]; line(Math.abs(A / (400e-6 * 9.80665 * Math.sqrt(50)) - 1) < .1 && Math.abs(G * 57.29578 / (.01 * Math.sqrt(50)) - 1) < .1, `${id}: rms ${A.toFixed(4)} m/s2, ${(G * 57.3).toFixed(4)} deg/s over 50 Hz`); continue; }
  const e = new Sensor(id, 3); e.shot(sph(1), [0, 0, 0], I, true); let el0 = 9, el1 = -9, az0 = 9, az1 = -9; for (let i = 0; i < s.n; i++) { const [x, y, z] = e.dir.subarray(3 * i, 3 * i + 3), a = Math.atan2(y, x), b = Math.asin(z); if (Math.abs(b) < 1.565) { el0 = Math.min(el0, id === 'd435i' ? (Math.abs(a) < .003 ? b : el0) : b); el1 = Math.max(el1, id === 'd435i' ? (Math.abs(a) < .003 ? b : el1) : b); if (id !== 'd435i' || Math.abs(b) < .003) { az0 = Math.min(az0, a); az1 = Math.max(az1, a); } } } const D = 57.29578, w = (az1 - az0) * D, F = FOV[id], tol = F[0] === 360 ? .6 : F[0] * .12;
  line(Math.abs(w - F[0]) <= tol && Math.abs(el0 * D - F[1]) <= (F[0] < 100 ? F[0] * .06 + .9 : 4) && Math.abs(el1 * D - F[2]) <= (F[0] < 100 ? F[0] * .06 + .9 : 4), `${id}: sees ${w.toFixed(1)} deg round, ${(el0 * D).toFixed(1)} to ${(el1 * D).toFixed(1)} up; ${s.n} rays${RATE[id] ? `, ${Math.round(s.n * s.hz)} a second (paper: ${RATE[id]})` : ''}`); if (RATE[id]) line(Math.abs(s.n * s.hz / RATE[id] - 1) < .01, `${id}: rays a second`);
  const out = (d, clean) => { const e = new Sensor(id, 5), v = []; for (let k = 0; k < (s.give === 'points' || s.give === 'depth' ? 1 : 3000); k++) { const o = e.shot((s.give === 'depth' ? wall : sph)(d), [0, 0, 0], I, clean); if (s.give === 'one') { if (o.distance) v.push(o.distance); } else if (s.give === 'zones') { if (o.zones[27]) v.push(o.zones[27]); } else for (let i = 0; i < s.n; i += s.lines || 1) if (e.kind[i] && e.r[i]) v.push(e.r[i]); } return v; };
  for (const [d, sg] of WANT[id]) { const [m, q] = sd(out(d)); line(Math.abs(q / sg - 1) < .1 && m - d > shiftAt(id, d)[0] - .002 - .001 * d && m - d < shiftAt(id, d)[1] + .002 + .001 * d, `${id}: wall at ${d} m reads ${m.toFixed(3)} m, sigma ${(q * 100).toFixed(2)} cm (wanted ${(sg * 100).toFixed(2)})`); } const a = out(s.min * .8).length, b = out(s.max * 1.3).length; line(a === 0 && b === 0, `${id}: silent at ${(s.min * .8).toFixed(2)} m and ${(s.max * 1.3).toFixed(1)} m`);
}
const g = process.argv[2] || 'loi-la-rung', w = worldOf(g, process.env.MODELS === '1'), p = w.g.walk[w.g.walk.length >> 1]; for (const [id, s] of Object.entries(SENSORS)) if (s.n) { const e = new Sensor(id), P = [p[1], p[2], p[3] - .3]; const pitch = s.spot === 'chin' ? 110 : s.spot === 'front' ? 20 : 0, c = Math.cos(pitch / 57.3), n = Math.sin(pitch / 57.3), R = [c, 0, n, 0, 1, 0, -n, 0, c]; e.shot(w, P, R); const t = performance.now(); let N = 0, o; while (performance.now() - t < 700) { o = e.shot(w, P, R); N++; } const ms = (performance.now() - t) / N; console.log(`     ${id.padEnd(7)} on ${g}: ${ms.toFixed(1)} ms a scan, ${(s.n / ms / 1000).toFixed(2)} million rays a second, can keep ${Math.min(s.hz, 1000 / ms).toFixed(1)} of ${s.hz} Hz; no answer ${(100 * o.none / s.n).toFixed(0)} %`); }
process.exit(bad ? 1 : 0);
