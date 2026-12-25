// Physics in its own thread: the drawing stays smooth, and a student's endless loop can be stopped by ending this thread.
import load from './vendor/mujoco/mujoco.js';
import { parseURDF, RobotError, quatR } from './lib/robot.js'; import { Sim } from './lib/sim.js'; import { PolicyRunner } from './lib/policy.js'; import { loadONNX } from './lib/onnx.js'; import { T, setLang } from './lib/lang.js';

let mj, g, sim, paused = false, last = 0, acc = 0, auto = false, cmd = [0, 0, 0], brain = null, t0 = null, from = 0, hist = new Float32Array(41), fast = 1, wall = 0, ran = 0, told = false, marks = 0, reading = null, feel = {};
const say = (t, o = {}) => postMessage({ t, ...o }), fail = (e, where) => say('error', { where, text: e instanceof RobotError || e?.name === 'Error' ? e.message : String(e?.message ?? e).slice(0, 300) });

function start() { marks = 0; say('prints', { fresh: true, list: [] }); t0 = null; hist.fill(0); told = false; from = sim.s; last = performance.now(); acc = 0; }
function makeBrain() { // the chosen controller, made fresh for the robot now standing there
  if (!brain || brain.kind === 'gait') return sim.use(null);
  const o = { order: brain.order, scales: brain.scales, action_scale: brain.gain > 0 ? brain.gain : undefined };
  if (brain.kind === 'onnx') { const p = loadONNX(brain.buf), m = p.meta || {}, list = s => String(s).split(',').map(v => v.trim()).filter(Boolean), names = m.joint_names && list(m.joint_names); if (names?.every(n => sim.set.joints.some(j => j.name === n))) o.order = names; if (m.action_scale && list(m.action_scale).length === 1 && +m.action_scale > 0) o.action_scale = +m.action_scale; sim.use(new PolicyRunner(p.run, p.size, sim.set, sim.an, o)); }
  else { const f = new Function(`${brain.code}\n;return typeof policy === 'function' ? policy : null;`)(); if (!f) throw new Error(T('Không thấy hàm policy(obs, t) trong code.', 'There is no function policy(obs, t) in the code.')); sim.use(new PolicyRunner((obs, t) => f(obs, t, reading), null, sim.set, sim.an, o)); }
}
const does = {
  lang(m) { setLang(m.lang); },
  async init(m) { setLang(m.lang); mj = await load(); say('engine'); },
  ground(m) { sim?.free(); sim = null; g = m.g; },
  robot(m) {
    const old = sim; sim = null; try { old?.free(); } catch { } sim = new Sim(mj, g, parseURDF(m.urdf, m.meshes), { setup: { ...m.setup, ready: m.ready }, friction: m.friction, blocks: m.blocks, soil: m.soil }); if (m.ready?.policy) { const n = loadONNX(m.net); sim.own = new PolicyRunner(n.run, n.size, sim.set, sim.an, m.ready.policy); } let bad = null; try { makeBrain(); } catch (e) { bad = e; sim.use(null); } start();
    say('robot', { set: sim.set, kind: sim.an.kind, warn: sim.rob.warn, len: sim.cum.at(-1) }); if (bad) fail(bad, 'policy');
  },
  brain(m) { brain = m.brain; if (!sim) return; try { makeBrain(); say('brain', { kind: brain.kind }); } catch (e) { sim.use(null); brain = null; fail(e, 'policy'); } },
  place(m) { if (!sim) return; sim.place(m.x ?? 0, m.y ?? 0, m.yaw ?? null); start(); },
  sense(m) { reading = m.r; }, // what the simulated sensor last saw, for the student's own code
  cmd(m) { cmd = m.v; }, auto(m) { auto = m.on; }, pause(m) { paused = m.on; last = performance.now(); acc = 0; },
};
onmessage = async e => { try { await does[e.data.t](e.data); } catch (x) { fail(x, e.data.t); } };

const used = () => { let n = hist.reduce((a, b) => a + b, 0) * .95, i = 0; while (i < 40 && (n -= hist[i]) > 0) i++; return i / 40; }; // torque of the hardest working joint, not passed 95 % of the time
function tick() {
  const now = performance.now(); if (sim && !paused && !sim.fallen) {
    acc = Math.min(acc + (now - last) / 1000, .06); sim.auto = auto; if (!auto) sim.cmd = cmd; let k = 0; const v0 = Array.from(sim.d.qvel.subarray(0, 3));
    try { while (acc >= sim.dt && !sim.fallen && performance.now() - now < 40) { sim.step(); acc -= sim.dt; k++; } } catch (x) { sim.use(null); brain = null; fail(x, 'policy'); }
    if (k) { const v = sim.d.qvel, R = quatR(sim.d.qpos.subarray(3, 7)), a = [0, 1, 2].map(i => (v[i] - v0[i]) / (k * sim.dt) + (i === 2 ? 9.81 : 0)); feel = { acc: [0, 1, 2].map(i => R[i] * a[0] + R[3 + i] * a[1] + R[6 + i] * a[2]), gyro: [v[3], v[4], v[5]] }; } // what an accelerometer and a gyro in the trunk feel, averaged over these steps
    ran += k * sim.dt; if (now - wall > 1000) { fast = wall ? ran / ((now - wall) / 1000) : 1; ran = 0; wall = now; }
    if (t0 == null && sim.cmd.some(v => Math.abs(v) > .02)) t0 = sim.t; const s = sim.state; if (t0 != null) hist[Math.min(40, Math.round(40 * Math.max(...sim.set.joints.map((j, i) => Math.abs(s.tau[i]) / j.tau))))]++;
  }
  if (sim?.soil && sim.soil.prints.length > marks) { say('prints', { list: sim.soil.prints.slice(marks) }); marks = sim.soil.prints.length; }
  last = now; if (sim) { const q = Float32Array.from(sim.d.qpos.subarray(0, 7 + sim.n)), s = sim.state, end = sim.fallen || sim.done; say('state', { q, clock: sim.t, ...feel, time: t0 == null ? 0 : sim.t - t0, s: sim.s - from, dist: sim.dist, len: sim.cum.at(-1), whole: from < .6, v: Math.hypot(s.v[0], s.v[1]), load: end ? used() : 0, fast, cmd: sim.cmd, fallen: sim.fallen, stuck: sim.stuck, done: !!sim.done, news: end && !told }); if (end) told = true; }
  setTimeout(tick, 6);
}
tick();
