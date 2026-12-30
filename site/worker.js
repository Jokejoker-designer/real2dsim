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

// Physics in its own thread: the drawing stays smooth, and a student's endless loop can be stopped by ending this thread.
import load from './vendor/mujoco/mujoco.js';
import { parseURDF, RobotError, quatR, analyse, setup } from './lib/robot.js'; import { Sim } from './lib/sim.js'; import { Wet, CLASSES } from './lib/weather.js'; import { PolicyRunner } from './lib/policy.js'; import { bind, plain, writeSettings } from './lib/settings.js'; import { openPolicy, readings } from './lib/load.js'; import { exam, choose } from './lib/trial.js'; import { Link, Ros, waiting } from './lib/link.js'; import { dress as put, Log, PLAIN, LAYERS, free } from './lib/stack.js'; import { cover, senses } from './lib/cover.js'; import { noisy, about } from './lib/noise.js'; import { Tape } from './lib/why.js'; import { motor } from './lib/servo.js'; import { loadONNX } from './lib/onnx.js'; import { preflight } from './lib/preflight.js'; import { Blocks, top } from './lib/blocks.js'; import { rolling, Pace, DRIFTS } from './lib/still.js'; import { T, setLang } from './lib/lang.js';

let mj, g, sim, paused = false, last = 0, acc = 0, cmd = [0, 0, 0], brain = null, t0 = null, from = 0, hist = new Float32Array(41), fast = 1, wall = 0, ran = 0, told = false, marks = 0, reading = null, feel = {}, cls = null, wet = null, made = null, tape = null, calm = 0, awake = false; // tape: everything asked of the robot since it was set down, so that a run can be done again
let layers = { guide: { kind: 'hand' }, others: { kind: 'hold' }, motors: PLAIN, hidden: [], noise: null }, toldAt = 0; // the layers around the policy, see lib/stack.js
let body = null, use = null, job = null, asked = 0, ros = null; // body: the robot { rob, an, set } without a policy's motors. use: the policy in use { net, P, … }. job: an exam on a flat floor, done in small pieces
let guest = null; // a part that only the website has, see tools/build_site.mjs
let card = null, passed = '', refused = null, notes = null, eye = null, shown = ''; // card: the check before the robot moves, see lib/preflight.js. passed: the red items the person said to run with. refused, notes: why a policy was turned down, and what its files say
const say = (t, o = {}) => postMessage({ t, ...o }), fail = (e, where) => say('error', { where: e?.layer ? 'policy' : where, layer: e?.layer, text: (e?.layer && e.layer !== 'legs' ? `${LAYERS()[e.layer] ?? e.layer}: ` : '') + (e instanceof RobotError || e?.name === 'Error' ? e.message : String(e?.message ?? e).slice(0, 300)) });

function start() { marks = 0; sim.lay = null; say('prints', { fresh: true, list: [] }); t0 = null; hist.fill(0); told = false; from = sim.s; last = performance.now(); acc = 0; calm = sim.k; awake = false; pace.clear(); tape = new Tape(sim, layers, made.weather); }
let has = ''; function sky(w, c, key) { if (c && key !== has) { cls = c; has = key; wet = null; } wet ||= new Wet(g, cls); return wet.set(w); }
function tell() { // what the weather did to the ground, for the drawing and the panel
  if (!sim.weather) return say('wet', { w: null, hard: sim.hard }); const n = new Float64Array(CLASSES.length), mu = new Float64Array(CLASSES.length), shell = new Float64Array(CLASSES.length); let all = 0; for (let k = 0; k < g.state.length; k++) if (g.state[k]) { n[cls[k]]++; mu[cls[k]] += wet.mu[k]; shell[cls[k]] += wet.shell[k]; all++; }
  const list = CLASSES.map((c, i) => ({ c, share: n[i] / all, mu: mu[i] / n[i], shell: shell[i] / n[i], sat: wet.sat[i], deep: sim.soil ? wet.deep[i] : 0 })).filter(o => o.share > .002).sort((a, b) => b.share - a.share); const { w, film, pond, sat, white, ice, wetPart, pondPart, deepest, V } = wet; let water = 0; for (const v of V) water += v; say('wet', { w, film, pond, cls, sat, white, ice, wetPart, pondPart, deepest, list, stick: wet.stick, water: water * g.cell ** 2, soft: !!sim.soil, hard: sim.hard });
}
const outside = () => brain && brain.kind !== 'gait', where = () => { const q = sim.d.qpos; return [q[0], q[1], Math.atan2(2 * (q[3] * q[6] + q[4] * q[5]), 1 - 2 * (q[5] ** 2 + q[6] ** 2))]; }, sheetOf = m => ({ ...m.setup, ready: m.ready });
const torques = () => brain.effort ? { P: { motors: Object.fromEntries(body.set.joints.map(j => [j.name, { drive: 'torque' }])) } } : null, motors = () => use?.P?.motors && Object.keys(use.P.motors).length ? use.P.motors : undefined, onBlocks = () => brain?.kind === 'blocks', servos = () => onBlocks() ? brain.servo ? { servo: motor(brain.servo) } : { stiffness: brain.stiffness } : {}, motorKey = () => JSON.stringify([motors() ?? 0, servos()]); // servos: the kind of motor chosen for the sensor blocks
function build(m, at) { // the robot with the motors the chosen policy was trained with, or with its own
  const old = sim, same = old && made && body && m.urdf === made.urdf && m.setup === made.setup && m.ready === made.ready, key = motorKey(); sim = null; try { old?.free(); } catch { } if (!same) { const rob = parseURDF(m.urdf, m.meshes), an = analyse(rob); body = { rob, an, set: setup(rob, an, sheetOf(m)) }; if (brain?.kind === 'ros') use = torques(); if (ros) ros.names = body.set.joints.map(j => j.name); }
  const now = motorKey(); sim = new Sim(mj, g, body.rob, { like: same && key === now && old.motorKey === now ? old : undefined, an: body.an, setup: { ...sheetOf(m), ...servos(), policy: motors() }, friction: m.friction, blocks: m.blocks, soil: m.soil, wet: m.weather ? sky(m.weather, m.cls, m.key) : undefined }); sim.motorKey = now; if (onBlocks()) sim.set.top = top(sim.an); made = m; if (at) sim.place(...at);
  sim.log = new Log(sim); if (m.ready?.policy) { const n = loadONNX(m.net); sim.own = new PolicyRunner(n, bind(plain({ ...m.ready.policy, ready: true }), body.rob, body.an, sim.set, n), sim.g); } tape = null; control(); try { dress(); } catch (e) { fail(e); } start();
}
function dress() { put(sim, layers, () => reading); tape?.change(sim.k, { layers }); }
/** While something red is open, nobody asks the policy for anything: not here, not in the exam on the flat floor, not in the threads of the block drawing. */
const held = () => !!card?.hold && (card.stop || passed !== card.key), frozen = () => held() && sim.t > .4 && !(card.stop && ['quad', 'wheels'].includes(body.an.kind)); // frozen: time stands still while the page waits for an answer, since a robot on two legs that only holds its joints falls within two seconds. With a policy that cannot run at all, one that stands by itself goes on standing
function check() { // looks again at the robot, the policy and the sensors, and tells the page when something changed
  if (!sim || !body) return; const own = !outside() && made.ready?.policy ? sim.own?.P : null, out = outside() && !['ros', 'blocks'].includes(brain.kind); card = preflight({ rob: body.rob, an: body.an, set: sim.set, ready: !!made.ready, P: (out ? use?.P ?? use?.maybe : own) ?? null, settings: out ? notes : null, error: out ? refused : null, model: out ? use?.model ?? brain.name ?? brain.kind : '', manifest: made.manifest, eye }); const m = { card, held: held() }, k = JSON.stringify(m); if (k !== shown) { shown = k; say('check', m); }
}
function control() { check(); // hands the robot to the chosen controller. A policy that is refused or still being looked at leaves the robot holding its pose, never on the sample gait
  if (held()) sim.use(false); else if (!outside()) sim.use(null); else if (brain.kind === 'ros') sim.use(ros && !ros.dead ? ros.joints(sim.set) : false); else if (onBlocks()) sim.use(new Blocks(sim.an, sim.set, { block: brain.block, how: brain.how })); else if (!use?.P) sim.use(false); else { const run = new PolicyRunner(use.net, use.P, sim.g); sim.use(use.net instanceof Link ? waiting(run, use.net) : run); } cover(sim, layers.hidden); noisy(sim, layers.noise);
}
function fit() { // after the choice of a controller: other motors need a robot built anew
  if (motorKey() !== sim.motorKey) { build(made, where()); tell(); } else { sim.place(...where()); control(); start(); } say('set', { set: sim.set, kind: sim.an.kind, hard: sim.hard });
}
function report() { // what was understood, for the panel
  const { P, net } = use, J = sim.set.joints; let at = 0; return { name: use.model, kind: net.kind, activation: net.guess || null, source: P.source, how: use.how, guess: !!P.guess, tried: use.tried || 0, hz: P.hz, size: P.size, n: P.n, joints: J.length, frames: P.past && !P.terms.some(t => t.take) ? P.past.take.length : 1, by: P.past?.by, terms: P.terms.map(t => { const n = t.size * (t.frames ?? 1), a = at; at += n; return { name: t.name, at: a, n, scale: Array.isArray(t.scale) && t.scale.every(v => v === t.scale[0]) ? t.scale[0] : t.scale ?? 1, clip: t.clip ?? null, frames: t.frames ?? 1, of: t.J && t.J.length !== P.n ? t.J.length : null }; }), acts: P.acts.map(a => ({ joint: J[a.j].name, type: a.type, left: !!a.left, scale: a.scale, offset: a.offset, kp: J[a.j].kp, kd: J[a.j].kd, tau: J[a.j].tau, from: J[a.j].from })), at: P.at, near: P.told.near, notes: P.told.notes, guesses: P.told.guesses, cmd: P.cmd, exam: use.exam || null, file: JSON.stringify(writeSettings(P, body.rob, sim.set), null, 1) };
}
function* examine(net) { const r = yield* exam(mj, body.rob, body.an, sheetOf(made), net, use.P, [1.5, 5, 2.5, 3]); use.exam = r; say('policy', { report: report() }); }
function* pickOne(net, L) { const G = choose(mj, body.rob, body.an, sheetOf(made), net, L); let r, i = -1; while (!(r = G.next()).done) { if (r.value.i !== i) { i = r.value.i; say('trying', r.value); } yield; } use.P = r.value.P; use.maybe = null; use.how = r.value.name; use.tried = L.length; fit(); say('brain', { kind: brain.kind }); say('policy', { report: report() }); yield* examine(net); }
const go = () => { sim.place(...where()); control(); start(); }; // the answer to the red items changed: the robot is set down where it stands. An exam that waits goes on by itself, see tick()
const does = {
  lang(m) { setLang(m.lang); check(); },
  /** The robot's own manifest, or null. */
  manifest(m) { if (!made) return; const was = held(); made.manifest = m.manifest; check(); if (was !== held()) go(); },
  /** Which simulated sensor is switched on and where it sits, for the check. */
  eye(m) { const was = held(); eye = m.eye; check(); if (was !== held()) go(); },
  /** The person has read the red items and wants to run all the same. */
  anyway() { if (!card?.hold || card.stop) return; passed = card.key; go(); },
  async init(m) { setLang(m.lang); mj = await load(); say('engine'); },
  ground(m) { const at = m.stay && sim ? where() : null; sim?.free(); sim = null; g = m.g; cls = null; has = ''; wet = null; if (at) return does.robot({ ...made, at }); }, // stay: the same place with other heights, the robot stands on them where it was
  robot(m) { const again = !!m.at; if (!again) { job = null; use = refused = notes = null; asked++; } build(m, m.at); tell(); if (again) return; say('robot', { set: sim.set, kind: sim.an.kind, warn: sim.rob.warn, len: sim.cum.at(-1) }); if (ros && !ros.dead) ros.names = sim.set.joints.map(j => j.name); if (outside()) return does.brain({ brain }); }, // the policy is fitted anew to the robot now standing there
  /** Other weather. The robot stays where it is, the scene is only built anew when the shape of the ground (snow, ice) or its give changes. w = null: no weather. */
  weather(m) {
    if (!made) return; if (!m.w || !sim?.weather || m.cls) { const q = sim?.d.qpos, yaw = q && Math.atan2(2 * (q[3] * q[6] + q[4] * q[5]), 1 - 2 * (q[5] ** 2 + q[6] ** 2)); return does.robot({ ...made, soil: undefined, weather: m.w, cls: m.cls ?? made.cls, key: m.key ?? made.key, at: q ? [q[0], q[1], yaw] : undefined }); }
    const soft = wet.soft, was = wet.raise.slice(); sky(m.w); made.weather = m.w; if (wet.soft !== soft || was.some((v, i) => v !== wet.raise[i])) { const q = sim.d.qpos; return does.robot({ ...made, at: [q[0], q[1], Math.atan2(2 * (q[3] * q[6] + q[4] * q[5]), 1 - 2 * (q[5] ** 2 + q[6] ** 2))] }); } sim.weather.set(m.w); tape?.change(sim.k, { w: m.w }); tell();
  },
  async brain(m) {
    const my = ++asked; brain = m.brain; job = null; refused = notes = null; layers.hidden = []; if (use?.net instanceof Link) use.net.close(); use = null; if (!sim) return; const o = { way: brain.way, order: brain.order, gain: brain.gain > 0 ? brain.gain : undefined }, { rob, an, set } = body;
    try {
      if (!outside() || brain.kind === 'ros' || onBlocks()) { if (brain.kind === 'ros') use = torques(); fit(); return say('brain', { kind: brain.kind }); }
      if (brain.kind === 'code') { const make = new Function(`${brain.code}\n;return typeof policy === 'function' ? policy : null;`); let f = make(); if (!f) throw new Error(T('Không thấy hàm policy(obs, t) trong code.', 'There is no function policy(obs, t) in the code.')); use = { net: { size: null, acts: null, kind: 'JavaScript', run: (x, t) => f(x, t, reading), reset: () => { f = make(); } }, model: 'JavaScript' }; use.P = readings(use.net, null, rob, an, set, { ...o, way: o.way || 'one', order: o.order || 'urdf' })[0].P; fit(); say('brain', { kind: brain.kind }); return say('policy', { report: report() }); }
      if (brain.kind === 'link') { const n = await new Link(brain.url).open({ name: rob.name, joints: rob.joints.map(j => j.name), stand: set.joints.map(j => j.stand), kp: set.joints.map(j => j.kp), kd: set.joints.map(j => j.kd), torque: set.joints.map(j => j.tau) }); if (my !== asked) return n.close(); use = { net: n, model: n.name || 'policy' }; use.P = (n.settings ? readings(n, n.settings, rob, an, set) : readings(n, null, rob, an, set, { ...o, way: o.way || 'one', order: o.order || 'urdf' }))[0].P; use.how = use.P.source; fit(); say('brain', { kind: brain.kind }); return say('policy', { report: report() }); }
      const O = await openPolicy(brain.files); if (my !== asked) return; notes = O.settings; const L = readings(O.net, O.settings, rob, an, set, { ...o, ready: made.ready }); if (O.clip_actions && !O.settings) for (const l of L) l.P.clip_act ??= [Array(l.P.n).fill(-O.clip_actions), Array(l.P.n).fill(O.clip_actions)]; use = { net: O.net, model: O.model, given: !!O.settings }; if (L.length > 1) { use.maybe = L[0].P; fit(); job = pickOne(O.net, L); return; }
      use.P = L[0].P; use.how = L[0].name; fit(); say('brain', { kind: brain.kind }); say('policy', { report: report() }); const net = O.net.memory?.length ? (await openPolicy(brain.files)).net : O.net; if (my === asked) job = examine(net); // a network with memory gets a second copy for the exam, or the two would share it
    } catch (e) { if (my !== asked) return; use = null; refused = e; if (sim) fit(); fail(e, 'policy'); }
  },
  /** Connects to ROS 2 through rosbridge, or lets go. The link stays while the controller changes: /cmd_vel can drive any of them. */
  async ros(m) { ros?.close(); ros = null; if (!m.url) { say('ros', { on: false }); if (brain?.kind === 'ros' && sim) control(); return; } const r = new Ros(m.url, o => { if (ros === r || !ros) say('ros', o); }); try { await r.open(body.set.joints.map(j => j.name)); ros = r; if (brain?.kind === 'ros') control(); } catch (e) { say('ros', { on: false, text: e.message }); } },
  /** Other numbers for the sensor block, or another wiring, while the robot walks. */
  block(m) { if (!onBlocks()) return; const again = m.how !== brain.how; brain = { ...brain, block: m.block, how: m.how }; const c = sim?.ctl; if (!(c instanceof Blocks)) return; if (again) control(); else c.walk.b = m.block; },
  /** A push from the side for a tenth of a second, as hard as it takes to give the whole robot v m/s. */
  shove(m) { if (!sim || sim.fallen) return; const R = sim.state.R, a = Math.atan2(R[3], R[0]), f = m.v * sim.set.mass / .1 * (Math.random() < .5 ? -1 : 1); hit = { sim, end: sim.k + Math.round(.1 / sim.dt), x: -Math.sin(a) * f, y: Math.cos(a) * f }; },
  place(m) { if (!sim) return; sim.place(m.x ?? 0, m.y ?? 0, m.yaw ?? null); start(); },
  sense(m) { reading = m.r; }, // what the simulated sensor last saw, for the student's own code
  cmd(m) { cmd = m.v; }, auto(m) { return does.layers({ guide: { kind: m.on ? 'path' : 'hand' } }); },
  /** Another module in one of the layers around the policy. The robot goes on from where it is. */
  layers(m) { for (const k of ['guide', 'others', 'motors', 'hidden', 'noise']) if (m[k]) layers[k] = m[k]; if (!sim) return; dress(); if (sim.fallen === 'policy') { sim.place(...where()); start(); } }, // a run that a fault in the code ended goes on from where it stood once the code is right
  /** What another thread needs to do this run again (why it fell), or to try the policy one input at a time. */
  pack(m) { if (!sim || !made) return; const P = !held() && use?.P && !(use.net instanceof Link) ? use.P : null; say('pack', { want: m.want, pack: { robot: { urdf: made.urdf, meshes: made.meshes, setup: made.setup, ready: made.ready, net: made.net, friction: made.friction, blocks: made.blocks, soil: made.soil, cls: made.weather ? cls : null }, brain: held() ? { kind: 'none' } : brain?.kind === 'file' ? { kind: 'file', files: brain.files } : brain?.kind === 'code' ? { kind: 'code', code: brain.code } : { kind: outside() ? 'none' : 'gait' }, P, at: tape.at, tape, end: { k: sim.k, qpos: Array.from((sim.lay || sim.d.qpos).slice(0, 7 + sim.n)), fell: sim.fallen } } }); },
  /** Such a part comes from a file beside this one. It is told about the simulation and answers with 'guest'. */
  async guest(m) { if (/^\w+\.js$/.test(m.file)) guest = (await import(`./${m.file}`)).default({ mj: () => mj, sim: () => sim, say }); }, ask(m) { guest?.(m); },
  log() { say('log', { table: sim?.log.table() ?? null, first: sim?.log.first }); }, pause(m) { paused = m.on; last = performance.now(); acc = wall = ran = 0; fast = 1; },
};
onmessage = async e => { if (!['log', 'pause', 'pack'].includes(e.data.t)) { calm = sim?.k ?? 0; if (e.data.t === 'wake') { awake = true; return; } } try { await does[e.data.t](e.data); } catch (x) { fail(x, e.data.t); } };

let hit = null; function shoved() { const F = sim.d.xfrc_applied; if (hit.sim !== sim || sim.k >= hit.end) { if (hit.sim === sim) F[6] = F[7] = 0; hit = null; return; } F[6] = hit.x; F[7] = hit.y; }
let rosV = null; function tellRos() { // every hundredth of a second of simulated time, not once per frame of the page
  const s = sim.read(), v = Array.from(sim.d.qvel.subarray(0, 3)), dt = rosV ? s.t - rosV.t : 0, a = dt > 0 && dt < .1 ? [0, 1, 2].map(i => (v[i] - rosV.v[i]) / dt + (i === 2 ? 9.81 : 0)) : [0, 0, 9.81]; rosV = { t: s.t, v }; ros.publish(s, [0, 1, 2].map(i => s.R[i] * a[0] + s.R[3 + i] * a[1] + s.R[6 + i] * a[2]));
}
const used = () => { let n = hist.reduce((a, b) => a + b, 0) * .95, i = 0; while (i < 40 && (n -= hist[i]) > 0) i++; return i / 40; }; // torque of the hardest working joint, not passed 95 % of the time
/** A robot that fell goes on until it lies still, see lib/still.js: only then does all of it rest on the ground, and sink where the ground gives way. The run ended where it was called a fall, so its clock, its numbers and its log stand still, and `lay` keeps how the robot stood then. */
function lie(now) {
  const { d, dt } = sim; if (!sim.lay) { sim.lay = Array.from(d.qpos); sim.rest = sim.rolls = null; if (hit?.sim === sim) d.xfrc_applied[6] = d.xfrc_applied[7] = 0; hit = null; } if (sim.rest?.over || sim.rolls === 0) return; // rolls = 0: a part that only the website has says the robot lies there for good
  for (acc = Math.min(acc + (now - last) / 1000, .06); acc >= dt && performance.now() - now < 40; acc -= dt) if (!rolling(sim, () => { mj.mj_step(sim.m, d); sim.soil?.step(); sim.weather?.step(); })) return;
}
const REST = 10, pace = new Pace(), resting = () => !!sim && !awake && !job && !sim.fallen && layers.guide.kind === 'hand' && !outside() && !cmd.some(v => Math.abs(v) > .02) && (sim.k - calm) * sim.dt >= REST && pace.v < DRIFTS; // time stands still while nobody has asked for anything for this many seconds, unless the robot slides by itself. The page says so
function tick() {
  if (sim?.soil && !job) sim.soil.ready(); const now = performance.now(); if (sim?.fallen === 'fell' && !paused && !frozen()) lie(now); if (sim && !paused && !sim.fallen && !resting() && !frozen()) {
    acc = Math.min(acc + (now - last) / 1000, .06); const how = layers.guide.kind; if (how === 'hand') sim.cmd = cmd; else if (how === 'ros') sim.cmd = ros?.drive() ?? [0, 0, 0]; if (how === 'hand' || how === 'ros') tape.cmd(sim.k, sim.cmd); let k = 0; const v0 = Array.from(sim.d.qvel.subarray(0, 3));
    const room = job && use?.P ? 20 : 40;
    try { while (acc >= sim.dt && !sim.fallen && performance.now() - now < room) { if (hit) shoved(); if (sim.step() === false) break; acc -= sim.dt; k++; pace.see(sim.t, sim.d.qpos); if (ros && sim.k % 5 === 0) tellRos(); } } catch (x) { sim.fallen = 'policy'; job = null; fail(x, 'policy'); } // the run ends here and does not count. The sample gait does not step in
    if (k) { const v = sim.d.qvel, R = quatR(sim.d.qpos.subarray(3, 7)), a = [0, 1, 2].map(i => (v[i] - v0[i]) / (k * sim.dt) + (i === 2 ? 9.81 : 0)); feel = { acc: [0, 1, 2].map(i => R[i] * a[0] + R[3 + i] * a[1] + R[6 + i] * a[2]), gyro: [v[3], v[4], v[5]] }; } // what an accelerometer and a gyro in the trunk feel, averaged over these steps
    ran += k * sim.dt; if (now - wall > 1000) { fast = wall ? ran / ((now - wall) / 1000) : 1; ran = 0; wall = now; }
    if (t0 == null && sim.cmd.some(v => Math.abs(v) > .02)) t0 = sim.t; const s = sim.state; if (t0 != null) hist[Math.min(40, Math.round(40 * Math.max(...sim.set.joints.map((j, i) => Math.abs(s.tau[i]) / j.tau))))]++;
  }
  if (sim?.soil && sim.soil.prints.length > marks) { say('prints', { list: sim.weather ? sim.soil.prints.slice(marks).filter(p => p[2] > .004) : sim.soil.prints.slice(marks) }); marks = sim.soil.prints.length; }
  if (job && !held()) { const end = performance.now() + (use?.P ? 12 : 40), my = asked; try { while (job && my === asked && performance.now() < end) if (job.next().done) job = null; } catch (x) { job = null; if (!use?.P) { use = null; fit(); } fail(x, 'policy'); } }
  last = now; if (sim) { const q = Float32Array.from(sim.d.qpos.subarray(0, 7 + sim.n)), s = sim.state, end = sim.fallen || sim.done; say('state', { q, power: sim.power?.read(), wait: sim.ctl ? undefined : outside(), held: held() || undefined, air: sim.weather?.now(), clock: sim.t, ...feel, chip: onBlocks() && brain.block?.on && sim.ctl?.saw || undefined, time: t0 == null ? 0 : sim.t - t0, s: sim.s - from, dist: sim.dist, len: sim.cum.at(-1), whole: from < .6, v: Math.hypot(s.v[0], s.v[1]), load: end ? used() : 0, fast, cmd: sim.cmd, rests: resting(), fallen: sim.fallen, stuck: sim.stuck, done: !!sim.done, news: end && !told }); if ((end && !told) || now - toldAt > 250) { toldAt = now; say('layers', { t0, wait: !sim.ctl && !!outside(), count: { ...sim.log.count }, first: sim.log.first, free: free(sim).map(i => sim.rob.joints[i].name), hz: sim.ctl?.hz ?? null, eyes: senses(sim.ctl), hidden: layers.hidden, noise: about(sim.ctl) }); } if (end) told = true; }
  setTimeout(tick, 6);
}
tick();
