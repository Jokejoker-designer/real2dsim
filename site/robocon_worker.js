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
// The physics of the Robocon page, in a thread of its own. The page sends what the driver does and gets back where everything is.
import load from './vendor/mujoco/mujoco.js';
import { parseURDF, RobotError } from './lib/robot.js'; import { Match } from './lib/match.js'; import { Pilot } from './lib/pilot.js'; import { readRig, rigURDF } from './lib/rig.js'; import { setLang } from './lib/lang.js'; import { fit } from './lib/power.js'; import { PARTS as parts } from './lib/electric.js';
let mj, F, match = null, pilot = null, rig = null, pilotRig = null, paused = false, last = 0, acc = 0, sent = 0, told = 0, n = 0, wall = 0, ran = 0, pace = 1; const say = (t, o = {}, move) => postMessage({ t, ...o }, move || []), words = e => e instanceof RobotError || e?.name === 'Error' ? e.message : String(e?.message ?? e).slice(0, 300);
const hands = () => match.H.map((h, k) => ({ name: h.name, slide: h.slide, lo: h.lo, hi: h.hi, rate: h.rate, like: h.like?.joint, tau: h.tau, guess: h.guess, at: match.hands.at[k] })), fresh = () => { pilot = null; last = performance.now(); acc = 0; n = 0; wall = ran = 0; };
function tell() { // five times a second: score, clock and what the referee saw since the last time
  const m = match, more = m.said > n ? m.events.slice(n - m.said) : []; n = m.said; if (wall > 900) { pace = ran / wall; wall = ran = 0; } say('tell', { points: m.points, rival: m.rival ? { level: m.o.rival, points: m.rivalPoints, delivered: m.rival.delivered, now: m.rival.now, duel: !!m.rival.duel, duelScore: m.rival.duelScore } : null, clock: m.clock, running: m.from != null, over: m.over, fallen: m.sim.fallen || null, carried: m.carried, touch: m.touch, stretch: m.stretch || null, events: more, pilot: pilot ? { now: pilot.now, end: pilot.end, brought: pilot.brought } : null, hands: m.hands.at.slice(), power: m.power?.read() || null, diag: m.diag(), speed: m.sim.state.v[0], pace, dead: m.state.flatMap((q, k) => q.done?.bad ? [m.things[k].body] : []) });
}
const does = {
  async init(m) { setLang(m.lang); F = m.field; mj = await load(); say('engine'); },
  lang(m) { setLang(m.lang); },
  /** robot: null for the sample made from rig and choice, the parts it is built with, or { urdf, meshes, setup }. o: side, rival, rivalSpec, size, mass, floor, carton, take, packs */
  build(m) {
    const old = match; match = pilot = null; try { old?.free(); } catch { } const f = m.robot ? null : fit(parts, readRig(m.rig), m.choice); rig = f && readRig(f.rig); pilotRig = rig || m.robot?.setup?.pilot || null; const urdf = m.robot ? m.robot.urdf : rigURDF(rig), rob = parseURDF(urdf, m.robot?.meshes); match = new Match(mj, F, rob, { ...m.o, ready: m.robot?.setup, power: f && { parts, fit: f }, pad: rig ? rig.pad : m.o.pad, tyre: rig ? rig.tyre : null, bias: rig ? rig.bias : 0, top: rig ? [rig.speed, 0, 2.5] : (m.robot?.setup?.top || [m.o.top || 1, 0, 2]) }); fresh(); const s = match.sim; for (let i = 0; i < 200; i++) match.step(); match.power?.reset(); // it settles on its wheels before anybody looks
    const L = match.shapes(); say('built', { shapes: L, set: s.set, warn: rob.warn.filter(w => !/mimic/.test(w)), hands: hands(), checks: match.checks(), sample: !!rig, canAuto: !!pilotRig, rig, urdf: rig ? urdf : null, things: match.things.map(t => ({ name: t.name, kind: t.kind, side: t.side, body: t.body, mass: t.mass, size: t.size })), least: rig ? match.things[0].mass * 9.81 / 2 / rig.pad : null }); tell();
  },
  cmd(m) { if (!match) return; if (pilot && !pilot.end && m.v.some(Boolean)) { pilot = null; match.hands.goal = match.hands.at.slice(); say('hand'); } if (!pilot || pilot.end) match.sim.cmd = m.v; },
  jog(m) { if (!match) return; if (pilot && !pilot.end) { pilot = null; match.sim.cmd = [0, 0, 0]; say('hand'); } if (m.way) match.start(); match.hands.jog(m.name, m.way); },
  set(m) { if (!match) return; if (pilot && !pilot.end) { pilot = null; match.sim.cmd = [0, 0, 0]; say('hand'); } match.start(); match.hands.set(m.name, m.v); },
  /** The sample robot (or a catalog TR with a pilot rig) does the whole job. most: 0 = until the time is up */
  pilot(m) { if (!match || !pilotRig) return; if (!m.on) { pilot = null; match.sim.cmd = [0, 0, 0]; match.hands.goal = match.hands.at.slice(); return; } match.place(); fresh(); pilot = new Pilot(match, pilotRig, m.most || 0); },
  again() { if (!match) return; match.place(); fresh(); tell(); say('again'); },
  pause(m) { paused = m.on; last = performance.now(); acc = 0; },
};
onmessage = async e => { try { await does[e.data.t]?.(e.data); } catch (x) { match = null; say('error', { text: words(x), was: e.data.t }); } };
function tick() {
  const now = performance.now(); if (match && !paused) { const s = match.sim, real = Math.min(.1, (now - last) / 1000); last = now; acc = Math.min(acc + real, .1); const from = performance.now(), t = s.t;
    try { while (acc >= s.dt && performance.now() - from < 45) { if (match.step() === false) break; acc -= s.dt; if (s.k % 10 === 0 && pilot && !pilot.end) pilot.tick(); } } catch (x) { match = null; say('error', { text: words(x) }); return void setTimeout(tick, 16); }
    wall += real * 1000; ran += (s.t - t) * 1000; if (now - sent > 14) { sent = now; const q = Float32Array.from(s.d.qpos.subarray(0, 7 + s.n)), L = match.poses(), R = match.rivalPose(), D = match.dents(), move = [q.buffer, L.buffer, ...(R ? [R.buffer] : []), ...(D ? [D.buffer] : [])]; say('pose', { q, L, R, D }, move); } if (now - told > 200) { told = now; tell(); } }
  setTimeout(tick, 4);
} tick();
