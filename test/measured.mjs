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

// Sensors and motors against what others measured on the real ones.   node test/measured.mjs
// The rules, written before the first run: M1 the noise of the model is within 1.5 times of the measured one (the middle of all points). M2 at least 8 of 10 measured shifts lie inside what a unit of the model can have, give or take 5 mm for a target placed by hand.
// M3 what the sensor really puts out is what the formula says, over 400 units. M4 the pull of a shop servo is told next to the pulls people measured. M5 the highest torque of a motor is within 10 %. A sensor nobody measured is said to be unchecked, never passed.
import { SENSORS, Sensor } from '../site/lib/sensors.js'; import { MEASURED, PULLED, BENCH, RULE, noiseAt, shiftAt, verdict, servoVerdict } from '../site/lib/measured.js'; import { PARTS } from '../site/lib/electric.js'; import { GROUND, NONE } from '../site/lib/rays.js';
let bad = 0; const say = (what, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? `: ${more}` : ''}`); if (!ok) bad++; }, mm = v => (1000 * v).toFixed(1), I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const wall = (r, flat) => ({ g: {}, kind: GROUND, face: 1, ray(x, y, z, dx, dy, dz, most) { const t = flat ? r / dx : r; this.kind = t < most ? GROUND : NONE; return Math.min(t, most); } }), ms = L => { const m = L.reduce((a, b) => a + b, 0) / L.length; return [m, Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / L.length)]; };
for (const id of Object.keys(SENSORS)) { const v = verdict(id), n = (MEASURED[id] || []).length; if (v.state === 'none') { console.log(`     ${id}: nobody measured it [CHUA KIEM CHUNG DOC LAP]`); continue; }
  say(`M1 M2 ${id}`, v.state === 'yes' || v.state === 'rough', `${v.state}${v.noise ? `, noise ${v.noise.toFixed(2)} times the measured one` : ''}${v.of ? `, ${v.in} of ${v.of} shifts inside` : ''} (${n} source${n > 1 ? 's' : ''})`); }
for (const [id, s] of Object.entries(SENSORS)) { if (!s.n) continue; const r = Math.min(.6 * s.max, 3), N = s.n > 2000 ? 40 : 400, M = [], Q = []; for (let k = 0; k < N; k++) { const e = new Sensor(id, k + 1), v = []; const step = s.lines || 1; for (let j = 0; j < (s.give === 'points' || s.give === 'depth' ? 1 : 60); j++) { const o = e.shot(wall(r, s.give === 'depth'), [0, 0, 0], I); if (s.give === 'one') v.push(o.distance); else if (s.give === 'zones') v.push(o.zones[27]); else for (let i = 0; i < s.n && v.length < 4000; i += step) if (e.r[i]) v.push(e.r[i]); } const [m, q] = ms(v); M.push(m - r); Q.push(q); }
  const [a, b] = shiftAt(id, r), q = Math.sqrt(Q.reduce((x, y) => x + y * y, 0) / N), lo = Math.min(...M), hi = Math.max(...M), slack = 4 * noiseAt(id, r) / Math.sqrt(60) + .0005, wide = b - a < 1e-9 || hi - lo > .7 * (b - a); say(`M3 ${id} at ${r} m`, Math.abs(q / noiseAt(id, r) - 1) < .12 && lo >= a - slack && hi <= b + slack && wide, `noise ${mm(q)} mm (formula ${mm(noiseAt(id, r))}), units from ${mm(lo)} to ${mm(hi)} mm (formula ${mm(a)} to ${mm(b)})`); }
const S = servoVerdict(PARTS.shop.torque); console.log(`     servo from a shop: ${PARTS.shop.torque} of the sheet on this page, measured ${S.lo} to ${S.hi}, middle ${S.mid} of ${S.of}. ${S.state === 'yes' ? 'Agrees' : 'Too strong, the README says so'}`);
for (const [id, b] of Object.entries(BENCH)) say(`M5 ${id}`, Math.abs(PARTS.motors[id].peak / b.peak - 1) <= .1, `${PARTS.motors[id].peak} N m against ${b.peak} measured`);
say('every source has a name and an address', [...Object.values(MEASURED).flat(), ...PULLED, ...Object.values(BENCH)].every(m => m.by && /^https:\/\//.test(m.url)) && RULE.noise === 1.5);
process.exit(bad ? 1 : 0);
