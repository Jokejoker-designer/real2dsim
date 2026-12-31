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
// The Robocon 2027 field: its sizes against the rules, a sample transporter that brings blocks, and the cases that must not score.   node test/robocon.mjs [field|rig|run|edges|slip|floor|drop|physics|calm|pack|mirror|rival|builds|faults]
import fs from 'node:fs'; import { engine } from './walk.mjs'; import { parseURDF, readMesh, analyse } from '../site/lib/robot.js'; import { field, things, inside } from '../site/lib/field.js'; import { Match } from '../site/lib/match.js'; import { BOARD, plate, folded, relief, Carton } from '../site/lib/carton.js'; import { Pilot } from '../site/lib/pilot.js'; import { NEW, readRig, rigURDF, hands, extent, plan } from '../site/lib/rig.js'; import { openPack } from '../site/lib/loose.js'; import { fit, sums } from '../site/lib/power.js'; import { PARTS } from '../site/lib/electric.js'; import { applyBuild, applyTradeoff, detectBuild } from '../site/lib/builds.js'; import { setLang } from '../site/lib/lang.js'; setLang('en');
const F = JSON.parse(fs.readFileSync(new URL('../site/data/robocon_2027.json', import.meta.url))), only = process.argv[2]; let bad = 0; const say = (name, ok, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more === '' ? '' : `: ${more}`}`); }, near = (a, b, e = 1e-9) => Math.abs(a - b) <= e, mj = await engine();
const make = (rig = {}, o = {}) => { const R = readRig({ ...NEW(), ...rig }), m = new Match(mj, F, parseURDF(rigURDF(R)), { pad: R.pad, top: [R.speed, 0, 2.5], ...o }); return { m, R, s: m.sim, p: most => new Pilot(m, R, most) }; }, go = (m, p, T) => { while (m.sim.t < T && !p.end) { for (let i = 0; i < 10; i++) m.step(); p.tick(); } }, still = (m, T) => { const t = m.sim.t; while (m.sim.t < t + T) m.step(); };
const parts = {
  field() { // figures 3.1 to 3.10 of the Appendix
    const f = field(F), z = (id, side = 1) => f.zones.filter(q => q.id === id && q.side === side), s = n => f.solids.find(q => q.name === n && q.side >= 0), size = r => [r[1] - r[0], r[3] - r[2]].map(v => +v.toFixed(4)).join(' x '), L = f.things;
    say('storage is 2 x 1 m', size(z('storage')[0].rect) === '2 x 1'); say('transfer area is 1 x 1 m at 0.6 m', size(z('transfer')[0].rect) === '1 x 1' && z('transfer')[0].z === .6); say('two start zones of 0.7 m on each side', z('start').length === 2 && z('start', -1).length === 2 && z('start').every(q => size(q.rect) === '0.7 x 0.7'));
    say('ramp 3.5 m long, 1 m wide, 0.6 m up', near(s('ramp').ramp[2] - s('ramp').ramp[3], 3.5) && near(s('ramp').ramp[1] - s('ramp').ramp[0], 1) && s('ramp').ramp[5] === .6); say('three steps of 0.3 x 1 x 0.15 m', [1, 2, 3].every(i => { const b = s(`stair${i}`).box; return near(b[5], .15 * i) && near(b[2], -2.7 + .3 * (i - 1), 1e-6); })); say('Level 2 is 3 x 3 m, 0.3 m above Level 1', near(s('level2').box[5] - s('level1').box[5], .3) && near(s('level2').box[1] - s('level2').box[0], 3));
    say('six building spots on Level 1, four on Level 2', f.zones.filter(q => q.id === 'spot' && q.z === .6).length === 6 && f.zones.filter(q => q.id === 'spot' && q.z === .9).length === 4); say('20 Earth Blocks a side, 12 Sky Blocks, one ball', ['earth 1', 'earth -1', 'sky 0', 'mustika 0'].map(k => L.filter(t => `${t.kind} ${t.side}` === k).length).join() === '20,20,12,1');
    for (const size of [-1, 0, 1]) { const T = things(F, { size }).filter(t => t.kind === 'earth' && t.side > 0), r = z('storage')[0].rect; say(`all Earth Blocks inside the storage, size ${size}`, T.every(t => [-1, 1].every(a => inside(r, t.at[0] + a * t.size / 2, t.at[1] + a * t.size / 2))) && T.every((a, i) => T.every((b, j) => i === j || a.at.some((v, k) => Math.abs(v - b.at[k]) >= a.size - 1e-6)))); }
    const sky = L.filter(t => t.kind === 'sky'), grid = z('sky', 0)[0].rect; say('Sky Blocks on a chessboard, the middle empty', sky.every(t => inside(grid, t.at[0], t.at[1])) && !sky.some(t => near(t.at[0], 0, .01) && near(t.at[1], -4.25, .01)));
    const { m } = make(); say('everything keeps still for 2 s', (still(m, 2), m.things.every((t, k) => Math.hypot(...m.pose(k).p.map((v, i) => v - t.at[i])) < .004)), `at most ${(1000 * Math.max(...m.things.map((t, k) => Math.hypot(...m.pose(k).p.map((v, i) => v - t.at[i]))))).toFixed(1)} mm`); m.free();
  },
  rig() {
    const o = NEW(), rob = parseURDF(rigURDF(o)), an = analyse(rob), H = hands(rob, an), E = q => extent(rob, rob.joints.map(j => q[j.name] || 0)).size; say('the sample is an ordinary URDF on four wheels', an.kind === 'wheels' && an.wheels.length === 4 && H.map(h => h.name).join() === 'lift,grip_left,grip_right'); say('it weighs what it says', near(rob.mass, o.mass, .01), `${rob.mass.toFixed(2)} kg`); say('it fits the start zone', E({}).every(v => v <= .7), E({}).map(v => v.toFixed(2)).join(' x ')); say('and the limit when stretched', E({ lift: o.stroke }).every((v, i) => v <= F.limits.stretched[i]));
    say('a longer lift no longer fits at the start', !make({ stroke: .8 }).m.checks().find(c => c.id === 'height').ok); say('nonsense numbers are put into their limits', readRig({ mass: 'x', stroke: -4, squeeze: 1e9 }).mass === 22 && readRig({ stroke: -4 }).stroke === .2 && readRig({ squeeze: 1e9 }).squeeze === 150);
  },
  run() { // the whole job, twice: one block, and the upper and the lower of a column
    const { m, p } = make(), P = p(2); go(m, P, 70); const D = m.events.filter(e => e.kind === 'delivered'); say('two blocks brought up the ramp, 10 points', P.end === 'done' && m.points === 10 && D.length === 2, `${P.end}, ${m.points} points after ${m.clock.toFixed(0)} s`); say('no wheel on the floor or the ramp when a block is let go', D.length > 0 && D.every(e => !e.ramp)); say('nothing against the rules on the way', !m.events.some(e => ['area', 'size', 'carry', 'failed', 'early'].includes(e.kind)), m.events.map(e => e.kind).join(' ')); say('a block is counted once, and taken away after 4 s', m.state.filter(q => q.out === 'taken').length >= 1); m.free();
  },
  edges() { // the largest blocks the rules allow leave a few millimetres beside each finger, the smallest have to be closed on for longer
    for (const o of [{ size: 1, mass: 1 }, { size: -1, mass: -1 }]) { const { m, p } = make({}, o), P = p(3); go(m, P, 120); say(`three blocks brought, size ${o.size}, weight ${o.mass}`, P.end === 'done' && m.points === 15 && m.events.length === 3, `${P.end}, ${m.points} points after ${m.clock.toFixed(0)} s`); m.free(); }
  },
  mirror() { const { m, p } = make({}, { side: -1 }), P = p(1); go(m, P, 40); say('the red side works like the blue one', m.points === 5 && m.pose(0).p[0] < 0 === (m.things[0].side < 0), `${P.end}, ${m.points} points`); m.free(); },
  slip() { // weight 0.6 kg between two pads of 25 N: friction has to be at least m g / 2 N
    const need = F.objects.earth.mass * 9.81 / 50; for (const [k, hold] of [[.75, false], [1.3, true]]) { const { m, p } = make({ pad: need * k }), P = p(1); go(m, P, 20); say(`pads with ${k} of the friction that is needed ${hold ? 'hold' : 'let go'}`, hold ? m.carried === 1 && !P.end : P.end === 'slipped' && m.points === 0, `friction ${(need * k).toFixed(3)}, ${P.end || P.now}`); m.free(); }
  },
  floor() { // a taller robot stands on the floor beside the transfer area and puts a block over its edge: rule 3.4.5
    const { m, s, R, p } = make({ stroke: .8 }, { take: 0 }), P = plan(R), k = m.things.findIndex(t => t.name === 'earth_blue_1'), t = m.things[k], q = s.d.qpos, bx = 3.82, x = bx + .175 + P.front + .002, y = -1.3; q[0] = x; q[1] = y; q[3] = 0; q[4] = q[5] = 0; q[6] = 1; m.hands.set('lift', .8); m.hands.at[0] = .8; const j = m.H[0].i; q[7 + j] = .8; const h = P.low + .8; q.set([bx, y, h, 1, 0, 0, 0], t.q); m.start(); m.hands.at[1] = m.hands.goal[1] = .017; q[7 + m.H[1].i] = q[7 + m.H[2].i] = .017; m.hands.set('grip_left', P.shut); mj.mj_forward(s.m, s.d); still(m, .5); const up = m.carried; m.hands.set('lift', .775 - P.low - .002); still(m, 1); m.hands.set('grip_left', 0); still(m, 1);
    say('a block set down from the floor gets no points', up === 1 && m.within(k, m.target.rect) && m.pose(k).p[2] > .76 && m.points === 0 && m.events.some(e => e.kind === 'early'), `carried ${up}, ${m.points} points, ${m.events.map(e => e.kind).join(' ')}`); m.free();
  },
  drop() { const { m, s, p } = make(), P = p(1); while (P.now !== 'carry' && s.t < 25) { for (let i = 0; i < 10; i++) m.step(); P.tick(); } m.hands.set('grip_left', 0); s.cmd = [0, 0, 0]; still(m, 3.5); say('a block dropped on the way is lost, and taken off the field', m.events.some(e => e.kind === 'failed') && m.points === 0 && m.state.some(q => q.out === 'failed'), m.events.map(e => e.kind).join(' ')); m.free(); },
  physics() { // against what a textbook gives
    const g = 9.81, id = (m, n) => m.things.findIndex(t => t.name === n), put = (m, k, p, v = [0, 0, 0], w = [0, 0, 0]) => { const t = m.things[k]; m.sim.d.qpos.set([...p, 1, 0, 0, 0], t.q); m.sim.d.qvel.set([...v, ...w], t.v); mj.mj_forward(m.sim.m, m.sim.d); }, about = (a, b, share) => Math.abs(a / b - 1) <= share, free = F1 => ({ ...F1, solids: F.solids.filter(s => s.name === 'level1'), objects: { earth: { ...F.objects.earth, at: { point: [4, 0, 0] } }, mustika: { ...F.objects.mustika, at: { point: [-4, 0, 0] } } } });
    { const { m } = make(), k = id(m, 'earth_blue_1'); put(m, k, [2, -4, 1.175]); let t = 0; while (m.pose(k).p[2] > .1755 && t < 2) { m.step(); t += m.sim.dt; } say('a block falls 1 m in the time it should', about(t, Math.sqrt(2 / g), .01), `${t.toFixed(3)} s`); let top = 0; while (m.sim.t < 1.5) { m.step(); top = Math.max(top, m.pose(k).p[2] - .175); } say('cardboard hardly bounces', top < .05, `${(1000 * top).toFixed(0)} mm`); m.free(); }
    { const { m } = make({}, { carton: .35 }), k = id(m, 'earth_blue_1'); put(m, k, [1.2, -4.6, .175], [1.5, 0, 0]); still(m, 2); const way = m.pose(k).p[0] - 1.2, want = 1.5 ** 2 / (2 * .35 * g); say('a block slides v2 / (2 mu g)', about(way, want, .02), `${way.toFixed(3)} m, ${want.toFixed(3)} m`); m.free(); }
    { const F1 = free(F), m = new Match(mj, F1, parseURDF(rigURDF(NEW())), { top: [1.2, 0, 2.5] }), k = id(m, 'mustika'), h = m.half[k]; put(m, k, [0, -4.5, h + 1]); let hit = false, top = 0; while (m.sim.t < 1.4) { m.step(); const z = m.pose(k).p[2] - h; hit ||= z < .002; if (hit) top = Math.max(top, z); } say('the ball bounces back to about the square of its rebound', about(top, F.ball.rebound ** 2, .1), `${top.toFixed(2)} m of 1 m`); put(m, k, [-5, -4.5, h], [1, 0, 0], [0, 1 / h, 0]); const t = m.sim.t; still(m, 4); const a = (1 - m.sim.d.qvel[m.things[k].v]) / 4, want = F.ball.rolling * g / 1.4; say('it rolls slower and slower', about(a, want, .15), `${a.toFixed(3)} m/s2, ${want.toFixed(3)} m/s2`); m.free(); }
    { const { m, p } = make(), P = p(1); while (P.now !== 'carry' && m.sim.t < 25) { for (let i = 0; i < 10; i++) m.step(); P.tick(); } m.sim.cmd = [0, 0, 0]; still(m, 1.5); const z = m.pose(0).p[2]; still(m, 5); say('a block in the gripper does not creep', Math.abs(z - m.pose(0).p[2]) < .0005, `${(1000 * (z - m.pose(0).p[2])).toFixed(2)} mm in 5 s`); m.free(); }
  },
  power() { // the real motors, battery and regulators of the sample
    const kit = (choice, rig = {}) => { const f = fit(PARTS, readRig({ ...NEW(), ...rig }), choice), R = readRig(f.rig); return { f, R, go: most => { const m = new Match(mj, F, parseURDF(rigURDF(R)), { pad: R.pad, top: [R.speed, 0, 2.5], power: { parts: PARTS, fit: f } }); for (let i = 0; i < 200; i++) m.step(); m.power.reset(); m.place(); const P = new Pilot(m, R, most); go(m, P, 60); const o = { P, m, q: m.power.read(), kinds: m.events.map(e => e.kind) }; return o; } }; }, wrong = c => kit(c).f.checks.filter(k => !k.ok).map(k => k.id).join();
    say('6S is allowed, 7S is over the 24 V of rule 11.13', wrong({}) === '' && wrong({ battery: 'ma5600' }) === 'nominal'); say('air over 6 bar is refused', wrong({ grip: 'air', bar: 7 }) === 'bar'); say('7 A from a 5 A regulator is refused', wrong({ load5: 7 }) === 'amps5');
    const light = kit({ wheel: 'm2006' }), usual = kit({}), strong = kit({ wheel: 'ak70' }), S = k => sums(k.f), a = S(light), b = S(usual), c = S(strong); say('a stronger motor makes the car heavier', a.mass < b.mass && b.mass < c.mass, [a, b, c].map(q => `${q.mass.toFixed(1)} kg`).join(', ')); say('and the floor, not the motor, limits the push', a.push < a.floor && b.push === b.floor && c.push / b.push < 1.06, [a, b, c].map(q => `${q.push.toFixed(0)} N`).join(', '));
    const L = light.go(1), U = usual.go(1); say('both bring a block', L.m.points === 5 && U.m.points === 5, `${L.P.end}, ${U.P.end}`); say('the weaker motor gets hotter', L.q.wheel > U.q.wheel + 3, `${L.q.wheel.toFixed(0)} and ${U.q.wheel.toFixed(0)} °C`); say('the battery gives a real current and its voltage drops', U.q.top > 5 && U.q.top < PARTS.batteries.ma5200.amps && U.q.least < 25.1 && U.q.used > .01, `${U.q.top.toFixed(1)} A, ${U.q.least.toFixed(2)} V, ${(1000 * U.q.used).toFixed(0)} mAh`); L.m.free(); U.m.free();
    const D = kit({ load5: 7 }).go(1); say('an overloaded regulator keeps the robot dead', D.q.dead === 'rail' && D.P.end === 'power' && D.m.points === 0, `${D.q.dead}, ${D.P.end}`); D.m.free();
  },
  async care() { // a weak battery with and without the program that looks after it, and motors without a common ground
    const kit = async (choice, secs) => { const f = fit(PARTS, readRig(NEW()), choice), R = readRig(f.rig), m = new Match(mj, F, parseURDF(rigURDF(R)), { pad: R.pad, top: [R.speed, 0, 2.5], power: { parts: PARTS, fit: f } }); for (let i = 0; i < 200; i++) m.step(); m.place(); const P = new Pilot(m, R, 1); go(m, P, secs); if (P.end === 'rest') for (let i = 0; i < 1500; i++) m.step(); const o = { end: P.end, q: m.power.read(), kinds: m.events.map(e => e.kind), points: m.points, lift: m.hands.at[m.H.findIndex(h => h.name === 'lift')], lo: m.H.find(h => h.name === 'lift').lo }; m.free(); return o; }, tell = o => `${o.end}, ${o.points} points, least ${o.q.least.toFixed(1)} V, ${o.kinds.join(' ')}`;
    const a = await kit({ charge: .05, guard: false }, 40), b = await kit({ charge: .05 }, 40); say('almost empty: without protection nothing slows it down', !a.kinds.includes('eased') && !a.kinds.includes('rest'), tell(a)); say('with protection it slows down, stops and lowers the lift', b.kinds.includes('eased') && b.kinds.includes('rest') && b.end === 'rest' && Math.abs(b.lift - b.lo) < .02, tell(b));
    const c = await kit({}, 40); say('a full battery: protection stays out of the way', c.points === 5 && !c.kinds.includes('eased'), tell(c)); const d = await kit({ gnd: false }, 40), e = await kit({ gnd: false, wheel: 'pololu', battery: 'ma5200' }, 40); say('no common ground is told', d.kinds.includes('ground') && e.kinds.includes('ground'), tell(d)); say('and motors that take pulses do not bring a block', e.points === 0, tell(e));
  },
  async calm() { // things out of a pack: a motor nobody steers must not hold a door, a ball bounces and stops, the friction in the file counts
    const file = (path, t) => ({ name: path.split('/').at(-1), path, file: { text: async () => t, arrayBuffer: async () => new TextEncoder().encode(t).buffer } }), xml = `<mujoco model="box"><compiler angle="radian"/><worldbody><body name="case"><geom type="box" size=".2 .2 .2" pos="0 0 .2"/><body name="door" pos="-.2 -.24 .2"><joint name="hinge" axis="0 0 -1" range="0 1.8" damping=".1"/><geom type="box" size=".1 .01 .15" pos=".1 0 0" mass="1"/></body></body><body name="ball" pos="1 0 1.1"><freejoint/><geom type="sphere" size=".1" mass=".5" friction=".45 .005 .0001"/></body></worldbody><actuator><position joint="hinge" kp="50"/></actuator></mujoco>`;
    const { m } = make({}, { packs: [{ pack: await openPack([file('a/model.xml', xml)]), at: [1.2, -4.5], yaw: 0 }] }), { m: M, d } = m.sim, j = M.njnt - 2, b = M.jnt_bodyid[j], B = m.who.free.at(-1), gm = M.body_geomadr[B.body]; let hit = false, top = 0; for (let i = 0; i < 700; i++) { d.xfrc_applied[6 * b + 1] = -2; m.step(); const z = d.qpos[B.q + 2] - .1; hit ||= z < .002; if (hit) top = Math.max(top, z); } d.xfrc_applied[6 * b + 1] = 0;
    say('a door with a motor nobody steers opens with 2 N', d.qpos[M.jnt_qposadr[j]] > .5, `${d.qpos[M.jnt_qposadr[j]].toFixed(2)} rad`); say('a ball out of a pack bounces', top > .4, `${top.toFixed(2)} m of 1 m`); say('its own friction counts, not the larger one of the floor', M.geom_priority[gm] === 1 && near(M.geom_friction[3 * gm], .45)); m.free();
  },
  async pack() { // a thing somebody brings: a table that stands still and a cup that can be pushed, with a mesh
    const xml = '<mujoco model="desk"><compiler angle="radian"/><asset><mesh name="cup" file="parts/cup.obj"/></asset><worldbody><light pos="0 0 3"/><geom name="ground" type="plane" size="5 5 .1"/><body name="table"><geom type="box" size=".3 .3 .02" pos="0 0 .4"/></body><body name="cup" pos="0 0 .5"><freejoint/><geom type="mesh" mesh="cup" contype="0" conaffinity="0"/><geom type="box" size=".04 .04 .05" group="3" mass=".2"/></body></worldbody></mujoco>', obj = 'v -.04 -.04 -.05\nv .04 -.04 -.05\nv 0 .04 -.05\nv 0 0 .05\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n', file = (path, t) => ({ name: path.split('/').pop(), path, file: { text: async () => t, arrayBuffer: async () => new TextEncoder().encode(t).buffer } });
    const pack = await openPack([file('desk/model.xml', xml), file('desk/parts/cup.obj', obj)]), { m, p } = make({}, { packs: [{ pack, at: [1.6, 4.2], yaw: 1 }] }), n = m.shapes().filter(o => m.things.every(t => t.body !== o.body) && o.body > m.who.top + 6); still(m, 1); const b = m.who.free.at(-1), z = m.sim.d.qpos[b.q + 2]; say('a pack is hung into the scene and rests on its own table', m.who.free.length === m.things.length + 2 && near(z, .47, .004), `cup at ${z.toFixed(3)} m`); { const P = m.poses(), at = b => { for (let i = 0; i < P.length; i += 8) if (P[i] === b) return P.slice(i + 1, i + 4); return null; }, seen = m.shapes().filter(o => o.body); say('every body that is drawn has its place, also a table that stands still', seen.every(o => at(o.body)) && seen.some(o => m.who.of[o.body] === -1 && near(at(o.body)[0], 1.6, 1e-5) && near(at(o.body)[1], 4.2, 1e-5))); } say('its mesh can be drawn', n.some(o => o.mesh?.v.length === 12)); const P = p(1); go(m, P, 35); say('the job still works with it on the field', m.points === 5, `${P.end}, ${m.points}`); m.free();
    for (const [name, L] of [['a missing file', [file('a/model.xml', xml)]], ['a path out of the pack', [file('a/model.xml', xml.replace('parts/cup.obj', '../../x.obj'))]], ['no model at all', [file('a/readme.txt', 'x')]]]) say(`${name} is refused in plain words`, await openPack(L).then(() => false, e => /pack|file/i.test(e.message)));
  },
  rival() { // autonomous opponent TR on the opposite half: delivers real opponent blocks and scores rivalPoints without breaking player scoring
    const { m } = make({}, { rival: 'hard' });
    m.start();
    still(m, 34);
    const rvEv = m.events.filter(e => e.kind === 'rival_delivered');
    say('hard rival picks up and delivers an opponent Earth Block (+5 rival points)', m.rivalPoints >= 5 && rvEv.length >= 1 && m.rival.delivered >= 1, `rivalPoints ${m.rivalPoints}, delivered ${m.rival.delivered}, state ${m.rival.now}`);
    say('rival does not score points for the player or fail player blocks', m.points === 0 && !m.events.some(e => e.kind === 'failed'), m.events.map(e => e.kind).join(' '));
    const oppBlocksMoved = m.things.some((t, k) => t.side === -1 && (m.state[k].done?.rival || m.state[k].out === 'taken'));
    say('opponent Earth Block was physically transferred to opponent Transfer Area', oppBlocksMoved);
    m.free();
  },
  duel() { // physically bounded head-to-head duel: ramming deflects rival, real mass & motor limits govern lifting/pushing (no catapulting!)
    const { m, s } = make({}, { rival: 'medium', rivalSpec: { speed_ms: 1.8, lift_ms: .7, mass_kg: 16.6, lift_n: 88, push_n: 114, tyre_mu: .75 } });
    m.start();
    still(m, 2.0);
    const q = s.d.qpos, rx0 = m.rival.x, ry0 = m.rival.y;
    q[0] = rx0; q[1] = ry0 + 0.72; q[2] = s.set.height + 0.01;
    q[3] = Math.cos(-Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(-Math.PI / 4);
    mj.mj_forward(s.m, s.d);
    s.cmd = [1.2, 0, 0];
    still(m, 0.7);
    const moved = Math.hypot(m.rival.x - rx0, m.rival.y - ry0);
    say('ramming the rival physically deflects it and activates head-to-head duel', m.rival.duel === true && moved > 0.05 && m.events.some(e => e.kind === 'duel_start'), `duel=${m.rival.duel}, moved=${moved.toFixed(2)} m`);
    // Lighter 16.6 kg rival (88 N lift) scooping heavier 22 kg player must NOT catapult player into the air!
    s.cmd = [0, 0, 0];
    q[0] = m.rival.x; q[1] = m.rival.y + m.rival.minSep + 0.04; q[2] = s.set.height;
    q[3] = Math.cos(-Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(-Math.PI / 4);
    s.d.qvel.fill(0, 0, 6); mj.mj_forward(s.m, s.d);
    m.rival.yaw = Math.PI / 2; m.rival.duelPhase = 'scoop'; m.rival.duelT = 0; m.rival.stunCd = 5;
    let maxPlayerZ = 0;
    for (let i = 0; i < 350; i++) { m.step(); maxPlayerZ = Math.max(maxPlayerZ, s.d.qpos[2]); }
    say('lighter 16.6 kg rival (88 N lift) never catapults heavier 22 kg player into the air', maxPlayerZ < s.set.height + 0.12 && !s.fallen, `maxZ=${maxPlayerZ.toFixed(3)} m (stand ${s.set.height.toFixed(3)} m), fallen=${s.fallen}`);
    // Player raises lift and rams lighter rival -> realistically tilts/pops wheels without sky-launching
    m.hands.set('lift', 0.25);
    still(m, 0.8);
    q[0] = m.rival.x; q[1] = m.rival.y + m.rival.minSep + 0.04; q[2] = s.set.height + 0.01;
    q[3] = Math.cos(-Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(-Math.PI / 4);
    s.d.qvel[0] = 0; s.d.qvel[1] = -1.1; mj.mj_forward(s.m, s.d);
    m.rival.stunCd = 0; m.rival.duelPhase = 'charge';
    let maxHop = 0;
    for (let i = 0; i < 400; i++) { m.step(); maxHop = Math.max(maxHop, m.rival.hopZ); }
    say('raising lift and ramming tilts the lighter rival realistically (no sky launch)', m.rival.duelScore.you >= 1 && maxHop > 0.01 && maxHop < 0.15 && m.events.some(e => e.kind === 'duel_you'), `you=${m.rival.duelScore.you}, maxHop=${maxHop.toFixed(3)} m`);
    // Flipped player auto-rights after 2 s so both robots keep dueling until 0:00
    s.fallen = 'fell';
    still(m, 2.3);
    say('flipped player auto-rights during duel so both robots keep fighting until 0:00', !s.fallen && m.rival.duelScore.rival >= 1 && m.events.some(e => e.kind === 'duel_rival'), `fallen=${s.fallen}, rivalScore=${m.rival.duelScore.rival}`);
    m.free();
  },
  builds() { // 5 classic TR mechanical failure builds + 4 coupled trade-off sliders
    const runBuild = id => {
      const b = applyBuild(PARTS, id), f = fit(PARTS, b.rig, b.choice), R = readRig(f.rig);
      const m = new Match(mj, F, parseURDF(rigURDF(R)), { pad: R.pad, tyre: R.tyre, bias: R.bias, top: [R.speed, 0, 2.5], power: { parts: PARTS, fit: f } });
      still(m, .4); m.power.reset(); m.place();
      return { b, f, R, m };
    };
    const bal = runBuild('balanced'), nose = runBuild('nose_heavy'), spd = runBuild('speed_greedy'), slk = runBuild('heavy_slick'), asym = runBuild('asymmetric');
    say('detectBuild recognizes all 5 presets accurately', ['balanced', 'nose_heavy', 'speed_greedy', 'heavy_slick', 'asymmetric'].every(id => { const b = applyBuild(PARTS, id); return detectBuild(b.rig, b.choice) === id; }));
    const dBal = bal.m.diag(), dNose = nose.m.diag(), dAsym = asym.m.diag();
    say('balanced build has centered CoM with generous margin', Math.abs(dBal.com[0]) < .2 && Math.abs(dBal.com[1]) < .1 && dBal.margin > .75, `com=${dBal.com.join(',')} margin=${dBal.margin}`);
    say('nose-heavy build physically shifts CoM far forward toward front axle', dNose.com[0] > .45 && dNose.margin < dBal.margin - .3, `com=${dNose.com.join(',')} margin=${dNose.margin}`);
    say('asymmetric build physically shifts CoM laterally off center', dAsym.com[1] > .25 && dAsym.margin < dBal.margin - .2, `com=${dAsym.com.join(',')} margin=${dAsym.margin}`);
    // Speed-greedy: lift stalls near 100% torque when trying to raise carriage
    spd.m.start(); spd.m.hands.set('lift', .4); still(spd.m, 1.2);
    const dSpd = spd.m.diag();
    say('speed-greedy build saturates lift load (>= 90%) due to oversized 96 mm spool & M2006', dSpd.liftPct >= 90, `liftPct=${dSpd.liftPct}%`);
    // Heavy + slick tyres: slides visibly farther on braking & spikes slip compared to balanced
    const brakeSlide = (obj) => {
      obj.m.start(); obj.m.sim.cmd = [obj.R.speed, 0, 0]; still(obj.m, 2.2);
      let peakSlip = 0; const y0 = obj.m.sim.state.p[1]; obj.m.sim.cmd = [0, 0, 0];
      for (let i = 0; i < 800; i++) { obj.m.step(); if (i % 10 === 0) peakSlip = Math.max(peakSlip, obj.m.diag().slipPct); }
      return { slide: obj.m.sim.state.p[1] - y0, peakSlip };
    };
    const brBal = brakeSlide(bal), brSlk = brakeSlide(slk);
    say('heavy slick build slides noticeably farther when braking than balanced', brSlk.slide > brBal.slide + .15 && brSlk.peakSlip > brBal.peakSlip + 15, `bal=${brBal.slide.toFixed(2)} m (${brBal.peakSlip}%), slick=${brSlk.slide.toFixed(2)} m (${brSlk.peakSlip}%)`);
    // Coupled trade-off sliders couple real physical properties
    const tAct = applyTradeoff(PARTS, bal.b.rig, bal.b.choice, 'act', 3);
    say('actuator trade-off slider couples bigger motor + nose mass + higher squeeze', tAct.choice.lift === 'ak70' && tAct.rig.nose >= 5 && tAct.rig.squeeze > 70, `lift=${tAct.choice.lift}, nose=${tAct.rig.nose}, squeeze=${tAct.rig.squeeze}`);
    const tGear = applyTradeoff(PARTS, bal.b.rig, bal.b.choice, 'gear', 2.5);
    say('gear trade-off slider couples higher reduction with lower top speed', tGear.choice.gear === 2.5 && tGear.rig.speed < 1, `gear=${tGear.choice.gear}, speed=${tGear.rig.speed}`);
    for (const o of [bal, nose, spd, slk, asym]) o.m.free();
  },
  faults() { // carton crush (>70 N), dragging block on floor (>18 cm), Mustika ball falling to floor
    // 1. Carton crush when gripper force exceeds 70 N vs safe 25 N
    const crushRun = squeeze => {
      const { m, s, R } = make({ squeeze }), P = plan(R), k = m.things.findIndex(t => t.name === 'earth_blue_1'), t = m.things[k], q = s.d.qpos;
      const x = 4.35, y = 4.0; q[0] = x; q[1] = y; q[3] = Math.cos(Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(Math.PI / 4);
      q.set([x, y + P.front + .175 + .002, .175, 1, 0, 0, 0], t.q); mj.mj_forward(s.m, s.d);
      m.start(); m.hands.set('grip_left', P.shut); still(m, 1.0);
      const got = m.events.some(e => e.kind === 'crush'); m.free(); return got;
    };
    say('squeezing carton at 95 N triggers carton crush fault', crushRun(95) === true);
    say('squeezing carton at 25 N does not crush it', crushRun(25) === false);
    // 1b. The cardboard gives way under the pads, and the pads are where the wall is drawn
    {
      const probe = (squeeze, lift = .075) => {
        const { m, s, R } = make({ squeeze }), P = plan(R), k = m.things.findIndex(t => t.name === 'earth_blue_1'), t = m.things[k], q = s.d.qpos, box = m.boxes[k];
        const x = 4.35, y = 4.0; q[0] = x; q[1] = y; q[3] = Math.cos(Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(Math.PI / 4);
        q.set([x, y + P.front + .175 + .002, .175, 1, 0, 0, 0], t.q); mj.mj_forward(s.m, s.d);
        const pads = []; for (let g = 0; g < s.m.ngeom; g++) if (m.grip.includes(g) && Math.abs(s.m.geom_size[3 * g + 2] - .06) < 1e-6) pads.push(g);
        m.dents(); m.start(); m.hands.set('lift', lift); still(m, .45); m.hands.set('grip_left', P.shut); still(m, 1);
        const held = box.walls.slice(0, 2).map(w => w.in), v = box.walls[0].load?.v ?? 9, gap = Math.abs(s.d.geom_xpos[3 * pads[0]] - s.d.geom_xpos[3 * pads[1]]) - .014, off = Math.abs(gap - (.35 - held[0] - held[1])), pkt = m.dents(), outer = s.m.geom_size[3 * Array.from(s.m.geom_bodyid).findIndex((b, g) => b === t.body && s.m.geom_contype[g] === 5)];
        m.hands.set('grip_left', 0); still(m, 1); const left = box.walls[0].in, ev = m.events.find(e => e.kind === 'crush'); m.place(); const again = box !== m.boxes[k] && !m.boxes[k].read().length;
        m.free(); return { held: held[0], both: Math.abs(held[0] - held[1]) < .002, v, off, left, crushed: !!ev, zone: ev?.zone, limit: ev?.limit, sent: !!pkt && pkt[1] > 0 && pkt.length >= 2 + pkt[1], outer, again };
      };
      const mm = v => (1000 * v).toFixed(1), soft = probe(25), mid = probe(55), hard = probe(95), low75 = probe(75, 0), low105 = probe(105, 0), hi64 = probe(64, .17);
      say('25 N a side bends both walls a little and leaves nothing', soft.held > .0015 && soft.held < .006 && soft.both && soft.left === 0 && !soft.crushed && soft.sent, `${mm(soft.held)} mm, ${mm(soft.left)} mm left`);
      say('55 N leaves a shallow mark without folding the wall', mid.held > soft.held && mid.left > .001 && mid.left < .006 && !mid.crushed, `${mm(mid.held)} mm, ${mm(mid.left)} mm left`);
      say('95 N folds the walls: deep, and most of it stays', hard.crushed && hard.zone === 'mid' && hard.held > .03 && hard.left > .5 * hard.held && hard.left < .9 * hard.held, `${mm(hard.held)} mm, ${mm(hard.left)} mm left, limit ${hard.limit} N`);
      say('the pads are where the walls are, within 2 mm', [soft, mid, hard].every(p => p.off < .002), [soft, mid, hard].map(p => mm(p.off)).join(', ') + ' mm');
      say('the box keeps its size for the floor and the other boxes', Math.abs(hard.outer - .175) < 1e-9);
      say('a new try gives new boxes', hard.again);
      say('the base stands 75 N and folds at 105 N', !low75.crushed && low75.v < -.25 && low105.crushed && low105.zone === 'low', `limit ${low105.limit} N`);
      say('the upper rim folds at 64 N already', hi64.crushed && hi64.v > .35 && hi64.zone === 'high', `limit ${hi64.limit} N`);
      const was = { ...BOARD }; Object.assign(BOARD, { across: 5, along: 5 }); const centre = plate(.175, { u: 0, v: 0, hu: .01, hv: .01 }).soft * 5 / .35 ** 2; Object.assign(BOARD, was);
      say('the bending agrees with the textbook: a square plate on four edges, a load in the middle, 0.0116 F a2 / D', Math.abs(centre / .0116 - 1) < .03, centre.toFixed(4));
      const f = folded({ u: 0, v: 0, hu: .457, hv: .343 }, 3); say('a folded wall is flat under the pad and still at its edges', f(0, 0) > .99 && f(.4, .3) > .9 && [-1, 1].every(e => f(e, .3) < .06 && f(.3, e) < .06));
      const c = new Carton(.175); for (let i = 0; i < 60; i++) c.step([{ u: 0, v: 0, hu: .457, hv: .343, N: 95 }], .02); const F = relief(.175, c.read())[0], n = F.n, mid2 = (n / 2) * (n + 1); let path = 0; for (let i = 0; i < n; i++) path += Math.hypot(.35 / n + F.U[mid2 + i + 1] - F.U[mid2 + i], F.h[mid2 + i + 1] - F.h[mid2 + i]);
      say('the paper is not stretched: along the middle of a folded wall it is as long as before', Math.abs(path - .35) < .002, `${mm(path)} mm of 350`);
    }
    // 2. Dragging an Earth Block on the floor > 18 cm without lifting
    {
      const { m, s, R } = make(), P = plan(R), k = m.things.findIndex(t => t.name === 'earth_blue_1'), t = m.things[k], q = s.d.qpos;
      const x = 4.5, y = 2.6; q[0] = x; q[1] = y; q[3] = Math.cos(Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(Math.PI / 4);
      q.set([x, y + P.front + .175 + .01, .175, 1, 0, 0, 0], t.q); mj.mj_forward(s.m, s.d);
      m.start(); s.cmd = [.8, 0, 0]; still(m, 1.4);
      say('bulldozing a block along the floor triggers drag fault', m.events.some(e => e.kind === 'drag'), m.events.map(e => e.kind).join(' '));
      m.free();
    }
    // 3. Mustika ball knocked onto the floor
    {
      const { m, s } = make(), k = m.things.findIndex(t => t.kind === 'mustika'), t = m.things[k];
      m.start(); s.d.qpos.set([0.6, 4.25, .6, 1, 0, 0, 0], t.q); s.d.qvel.set([0.5, 0, 0, 0, 0, 0], t.v); mj.mj_forward(s.m, s.d);
      still(m, 1.2);
      say('Mustika ball falling to the floor triggers mustika drop event', m.events.some(e => e.kind === 'mustika'), m.events.map(e => e.kind).join(' '));
      m.free();
    }
  },
  fleet() { // unified URDF fleet: every built-in Robocon model MUST strictly pass ABU 2027 checks, drive as player AND run as custom-mesh rival
    const fleet = JSON.parse(fs.readFileSync(new URL('../site/data/robocon_robots.json', import.meta.url)));
    say('Robocon fleet contains only ABU 2027 rule-compliant models (4 TRs + Meshy PBR TR + Jackal J100)', fleet.length === 6 && fleet.every(r => r.fits_rules) && fleet.filter(r => r.group === 'tr').length === 4 && fleet.filter(r => r.group === 'real').length === 2);
    for (const r of fleet) {
      if (r.group === 'tr') {
        const f = fit(PARTS, readRig({ ...NEW(), ...r.rig }), r.choice), R = readRig(f.rig);
        const m = new Match(mj, F, parseURDF(rigURDF(R)), { pad: R.pad, tyre: R.tyre, top: [R.speed, 0, 2.5], power: { parts: PARTS, fit: f }, rival: 'medium', rivalSpec: { speed_ms: r.speed_ms, lift_ms: r.lift_ms, customMesh: true } });
        still(m, .4); m.start(); m.sim.cmd = [R.speed, 0, 0]; still(m, .8);
        const rp = m.rivalPose();
        say(`TR ${r.id} passes ABU 2027 checks, drives & streams rival pose`, m.checks().every(c => c.ok) && !m.sim.fallen && rp?.length === 10, `checks=${m.checks().filter(c => !c.ok).map(c => c.id).join()}`);
        m.free();
      } else {
        const uPath = new URL(`../site/${r.urdf}`, import.meta.url), dir = new URL('./', uPath), urdf = fs.readFileSync(uPath, 'utf8');
        const st = r.setup ? JSON.parse(fs.readFileSync(new URL(`../site/${r.setup}`, import.meta.url), 'utf8')) : {};
        const meshes = {};
        for (const mt of new Set([...urdf.matchAll(/filename="([^"]+)"/g)].map(x => x[1]))) {
          const key = mt.split(/[\\/]/).pop().toLowerCase(), tri = readMesh(key, new Uint8Array(fs.readFileSync(new URL(mt, dir))).buffer);
          if (tri?.length) meshes[key] = tri;
        }
        const glbs = [...new Set(Object.values(st.visuals || {}).map(v => v.glb).filter(Boolean))];
        const glbsOk = glbs.every(g => { const b = fs.readFileSync(new URL(g, dir)); return b.length > 100 && b.subarray(0, 4).toString('ascii') === 'glTF'; });
        const rob = parseURDF(urdf, meshes);
        const m = new Match(mj, F, rob, { ready: st, top: st.top || [r.speed_ms, 0, 1.5], rival: 'medium', rivalSpec: { speed_ms: r.speed_ms, lift_ms: r.lift_ms, rival_geom: r.rival_geom, customMesh: true } });
        still(m, .4); const y0 = m.sim.state.p[1]; m.start(); m.sim.cmd = [r.speed_ms, 0, 0]; still(m, 1.2);
        const moved = m.sim.state.p[1] - y0, rp = m.rivalPose();
        say(`URDF ${r.id} passes ABU 2027 checks, loads meshes/GLBs (${glbs.length}), drives (${moved.toFixed(2)} m) & runs as rival`, m.checks().every(c => c.ok) && rob.missing.length === 0 && glbsOk && !m.sim.fallen && moved > .2 && rp?.length === 10 && m.rival.cfg.speed <= 2.4, `checks=${m.checks().filter(c => !c.ok).map(c => c.id).join()}, missing=${rob.missing.length}, glbsOk=${glbsOk}, fell=${m.sim.fallen}, moved=${moved.toFixed(2)} m, rSpd=${m.rival.cfg.speed.toFixed(2)}`);
        if (r.id === 'robocon_tr_meshy') { // verify Meshy PBR TR physically grips and lifts a 350 mm Earth Block off the floor
          m.place(); const s = m.sim, k = m.things.findIndex(t => t.name === 'earth_blue_1'), t = m.things[k], q = s.d.qpos;
          q[0] = 4.35; q[1] = 3.8; q[3] = Math.cos(Math.PI / 4); q[4] = 0; q[5] = 0; q[6] = Math.sin(Math.PI / 4);
          q.set([4.35, 3.8 + 0.268 + 0.175 + 0.004, 0.175, 1, 0, 0, 0], t.q); mj.mj_forward(s.m, s.d);
          m.start(); m.hands.set('grip_left', 0.14); still(m, 0.8); m.hands.set('lift', 0.30); still(m, 1.2);
          const bz = m.pose(k).p[2];
          say('robocon_tr_meshy grips and lifts a 350 mm Earth Block clear off the floor', m.carried === 1 && bz > 0.35, `carried=${m.carried}, blockZ=${bz.toFixed(3)} m`);
        }
        m.free();
      }
    }
  },
};
for (const [n, f] of Object.entries(parts)) if (!only || only === n) await f(); console.log(bad ? `${bad} wrong` : 'all as they should be'); process.exit(bad ? 1 : 0);
