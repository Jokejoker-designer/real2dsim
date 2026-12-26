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

// Rays of the simulated sensors, in threads of their own: the physics is never touched. Each thread holds the whole ground and shoots its share of every scan.
import { parseURDF, analyse, fk, mul, rot, add, quatR } from './lib/robot.js'; import { World, Mesh, Things, GROUND } from './lib/rays.js'; import { Sensor, mount, trunk } from './lib/sensors.js'; import { unpackDots } from './lib/dots.js'; import { shapesOf } from './lib/glb.js'; import { setLang } from './lib/lang.js'; import { sight } from './lib/weather.js';
let world = null, rob = null, shapes = [], box = null, sensor = null, opt = {}, sky = null, air = null, me = 0, of = 1; const say = (t, o = {}, move = []) => postMessage({ t, ...o }, move);
const flat = (R, p) => [R[0], R[1], R[2], p[0], R[3], R[4], R[5], p[1], R[6], R[7], R[8], p[2]];
const breathe = () => { if (!world) return; air = sky && sight(sky.w, sky, world.g.state); world.cover(air?.raise || null); if (sensor) sensor.air = air; };
const does = {
  who(m) { me = m.me; of = m.of; setLang(m.lang); },
  async ground(m) { world = null; const dots = m.dots ? await unpackDots(m.dots) : null; let M = null; if (m.props) M = m.own ? shapesOf(m.props, i => m.shapes[i]) : m.shapes.map(b => b && Mesh.read(b)); world = new World(m.g, dots, m.props, M); breathe(); say('ready', { points: world.dots.reduce((a, d) => a + d.n, 0), models: world.things.list.length }); },
  robot(m) { // what is drawn of the robot blocks its own sensors
    rob = parseURDF(m.urdf, m.meshes); box = trunk(rob, analyse(rob).kind); shapes = []; for (const l of rob.links) for (const s of l.vis.length ? l.vis : l.col) { const T = Mesh.of(s); if (T) shapes.push({ l, R: s.R, p: s.p, mesh: T }); }
  },
  pick(m) { sensor = m.id ? new Sensor(m.id, 1 + me) : null; opt = m.opt || {}; if (sensor) sensor.air = air; },
  air(m) { sky = m.sky; breathe(); },
  shot(m) {
    if (!world || !rob || !sensor) return say('scan', { n: m.n }); const t0 = performance.now(), q = m.q, B = quatR([q[3], q[4], q[5], q[6]]), b = [q[0], q[1], q[2]], F = fk(rob, q.subarray(7)), at = mount(sensor.s, box, opt), p = add(b, rot(B, at.at)), R = mul(B, at.R), s = sensor.s, big = s.give === 'points' || s.give === 'depth', from = big ? me : 0, by = big ? of : 1;
    world.robot = new Things(shapes.map(h => { const { p: lp, R: lR } = F.get(h.l), r = mul(B, lR); return { mesh: h.mesh, A: flat(mul(r, h.R), add(add(b, rot(B, lp)), rot(r, h.p))) }; })); sensor.k = m.k; const o = sensor.shot(world, p, R, false, from, by), out = { n: m.n, me, id: sensor.id, p, R, self: o.self, none: o.none, distance: o.distance, zones: o.zones }, move = [];
    if (s.give === 'depth') { const n = Math.ceil((s.n - from) / by), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = sensor.kind[from + i * by] ? sensor.r[from + i * by] : 0; out.depth = d; move.push(d.buffer); }
    if (s.give !== 'depth' || !me) { const { P, K } = sensor.points(p, R, from, by); out.P = P; out.K = K; move.push(P.buffer, K.buffer); } if (s.give === 'points') { const { P } = sensor.points(at.at, at.R, from, by); out.own = P; move.push(P.buffer); } out.ms = performance.now() - t0; say('scan', out, move);
  },
};
let line = Promise.resolve(); onmessage = e => { line = line.then(() => does[e.data.t](e.data)).catch(x => say('error', { text: String(x?.message ?? x).slice(0, 200) })); };
