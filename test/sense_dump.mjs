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

// First half of test/kit_sensors.py: what the page's own code answers, without noise, at 12 places of one ground, with and without the robot.   node test/sense_dump.mjs <ground> <out file>
import fs from 'fs'; import zlib from 'zlib'; import { worldOf } from './rays.mjs'; import { load } from './robot.mjs'; import { height, decode } from '../site/lib/ground.js'; import { analyse, setup, fk, mul, rot, add, quatR } from '../site/lib/robot.js'; import { Mesh, Things, World } from '../site/lib/rays.js'; import { Sensor, SENSORS, mount, trunk } from '../site/lib/sensors.js';
const [, , id, out] = process.argv, L = `test/tmp/${id}`, w = fs.existsSync(`site/data/${id}.json`) ? worldOf(id, false) : new World(decode(JSON.parse(fs.readFileSync(L + '.json')), zlib.gunzipSync(fs.readFileSync(L + '.bin.gz')))), g = w.g, rob = load('site/robots/go2/go2.urdf'), set = setup(rob, analyse(rob)), box = trunk(rob), flat = (R, p) => [R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2]]; let s0 = 11; const U = () => (s0 = s0 * 16807 % 2147483647) / 2147483647 * 2 - 1;
const shapes = []; for (const l of rob.links) for (const s of l.vis.length ? l.vis : l.col) { const T = Mesh.of(s); if (T) shapes.push({ l, R: s.R, p: s.p, mesh: T }); }
const poses = Array.from({ length: 12 }, (_, i) => { const W = g.walk[Math.round((i + .5) / 12 * (g.walk.length - 1))], a = Math.PI * U(), r = .12 * U(), p = .15 * U(), x = W[1], y = W[2], c = [a, p, r].map(v => Math.cos(v / 2)), s = [a, p, r].map(v => Math.sin(v / 2)), q = [c[0] * c[1] * c[2] + s[0] * s[1] * s[2], c[0] * c[1] * s[2] - s[0] * s[1] * c[2], c[0] * s[1] * c[2] + s[0] * c[1] * s[2], s[0] * c[1] * c[2] - c[0] * s[1] * s[2]]; return [x, y, height(g, x, y) + set.height + .03, ...q, ...set.joints.map(j => Math.min(j.hi, Math.max(j.lo, j.stand + .35 * U())))]; });
const meta = { id, trunk: box, poses, sensors: {}, shots: [] }, blobs = []; let at = 0; const put = a => { const b = Buffer.from(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength)); blobs.push(b); const o = at; at += b.length; return o; };
for (const [k, s] of Object.entries(SENSORS)) {
  const G = [.021, .1, .15, .2, .3, .5, .79, 1, 2, 2.4, 3, 4, 4.9, 5.1, 8, 10, 11.9, 14, 30, 39, 79]; meta.sensors[k] = { hz: s.hz, n: s.n, min: s.min, max: s.n ? Array.from({ length: Math.min(32, s.n) }, (_, i) => s.most ? s.most(i) : s.max) : 0, sigma: s.sigma ? G.map(s.sigma) : s.sub ? G.map(z => z * z * s.sub / (s.f * s.base)) : null, G, bias: s.bias, shift: s.shift ? [0, .3, 1].map(u => G.map(r => s.shift(r, u))) : null, tilt: s.tilt, imu: [s.gyro, s.acc, s.gyro0, s.acc0] }; if (!s.n) continue;
  poses.forEach((q, i) => { const B = quatR(q.slice(3, 7)), b = q.slice(0, 3), m = mount(s, box, {}), p = add(b, rot(B, m.at)), R = mul(B, m.R), F = fk(rob, q.slice(7));
    for (const body of [false, true]) { const e = new Sensor(k); e.k = i; w.robot = body ? new Things(shapes.map(h => { const { p: lp, R: lR } = F.get(h.l), r = mul(B, lR); return { mesh: h.mesh, A: flat(mul(r, h.R), add(add(b, rot(B, lp)), rot(r, h.p))) }; })) : null; const o = e.shot(w, p, R, true); meta.shots.push({ s: k, i, body, p, R, r: put(e.r), kind: put(e.kind), dir: !body && i < 2 ? put(e.dir) : -1, zones: o.zones && [...o.zones], distance: o.distance }); } });
}
fs.writeFileSync(out + '.bin', Buffer.concat(blobs)); fs.writeFileSync(out + '.json', JSON.stringify(meta));
