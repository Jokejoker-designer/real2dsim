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

// "Why did it fall?" on faults that were put in on purpose, and the same falls once more in official MuJoCo for Python, without the code of the page.
//   node test/why.mjs [delay | ice | late | whole]     without a name: all of them, one after the other. Four at once take about a minute.
//   PYTHON=python node test/why.mjs delay                also runs site/check_run.py (needs mujoco 4.2, numpy, scipy, onnxruntime)
import fs from 'fs'; import { gunzipSync } from 'zlib'; import { execFileSync } from 'child_process'; import { load } from './robot.mjs'; import { ground, engine } from './walk.mjs'; import { Sim } from '../site/lib/sim.js'; import { Wet, CALM } from '../site/lib/weather.js'; import { PolicyRunner } from '../site/lib/policy.js'; import { bind, plain } from '../site/lib/settings.js'; import { loadONNX } from '../site/lib/onnx.js'; import { dress, PLAIN } from '../site/lib/stack.js'; import { Bench, Tape, judge, nudge, luck } from '../site/lib/why.js'; import { Look, inspect } from '../site/lib/look.js'; import { bundle } from '../site/lib/record.js'; import { zip, unzip } from '../site/lib/zip.js'; import { setLang } from '../site/lib/lang.js';
setLang('en'); const mj = await engine(), LIST = JSON.parse(fs.readFileSync('site/robots/robots.json')), only = process.argv[2], M = o => ({ ...PLAIN, ...o }); let bad = 0; const say = (ok, name, text) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(34), text); };
function live(o) { // a robot on the path of a ground, with everything that is asked of it written down
  const r = LIST.find(q => q.id === o.robot), ready = r.setup && JSON.parse(fs.readFileSync(`site/robots/${r.setup}`)), g = ground(o.ground), w = o.w ? { ...CALM, ...o.w } : null, wet = w ? new Wet(g, new Uint8Array(gunzipSync(fs.readFileSync(`site/data/${o.ground}.surface.gz`)))) : undefined; wet?.set(w); const opt = { setup: { ready } }, s = new Sim(mj, g, load(`site/robots/${r.urdf}`), { ...opt, wet });
  const net = ready?.policy ? loadONNX(fs.readFileSync(`site/robots/${r.id}/${ready.policy.file}`)) : null, mind = s => { if (net && (s.own?.net !== net || s.own.of !== s.set)) { s.own = new PolicyRunner(net, bind(plain({ ...ready.policy, ready: true }), s.rob, s.an, s.set, net), s.g); s.own.of = s.set; } s.use(null); }; let L = { guide: { kind: 'path' }, others: { kind: 'hold' }, motors: M(o.motors) };
  s.place(g.walk[0][1], g.walk[0][2], null); mind(s); dress(s, L); nudge(s, o.seed); const tape = new Tape(s, L, w); while (s.t < o.T && !s.fallen && !s.done) { if (o.late && s.k === o.late[0]) { L = { ...L, motors: M(o.late[1]) }; dress(s, L); tape.change(s.k, { layers: L }); } s.step(); }
  return { fell: s.fallen, t: s.t, c: { mj, g, rob: s.rob, an: s.an, opt, wet, tape, mind, net, at: tape.at, solid: true, plainer: null, end: { k: s.k, qpos: Array.from(s.d.qpos.subarray(0, 7 + s.n)) } } };
}
const run = (B, j) => { const G = B.job(j); let r; while (!(r = G.next()).done); return r.value; };
const CASES = { // one fault each, next to things that do no harm
  delay: [{ robot: 'unitree_g1', ground: 'duong-nhua', seed: 71, T: 14, motors: { delay: .06, torque: .9 } }, 'delay'], late: [{ robot: 'unitree_g1', ground: 'duong-nhua', seed: 72, T: 18, late: [4000, { torque: .28 }] }, 'torque'], ice: [{ robot: 'go2', ground: 'doc-rung', seed: 73, T: 14, w: { rain: 7, minutes: 90, after: 30, temp: -5, wind: 3 } }, 'surface,shape'] };
for (const [name, [o, want]] of Object.entries(CASES)) {
  if (only && only !== name) continue; const l = live(o); if (l.fell !== 'fell') { say(false, name, `did not fall: ${l.fell} after ${l.t.toFixed(1)} s`); continue; } const B = new Bench(l.c), v = await judge(async j => run(B, j)); say(v.exact, `${name}, done again`, v.exact ? 'the same fall, digit by digit' : 'another run'); say(v.verdict.guilty?.join() === want, `${name}, the cause`, `${v.verdict.kind} [${v.verdict.guilty}], wanted [${want}]. ${v.tests.map(t => `without ${t.id} ${t.fell}/${t.runs.length}`).join(', ')}. ${v.runs} runs`);
  const z = await bundle(v, async j => run(B, j), { robot: o.robot, ground: o.ground }); fs.writeFileSync(`test/tmp/why_${name}.zip`, z); B.free(); if (!process.env.PYTHON) { console.log('     not checked in official MuJoCo: set PYTHON'); continue; } try { const net = o.robot === 'unitree_g1' ? ['--policy', 'site/robots/unitree_g1/walk.onnx'] : []; console.log(execFileSync(process.env.PYTHON, ['site/check_run.py', `test/tmp/why_${name}.zip`, ...net], { encoding: 'utf8' }).replace(/^/gm, '     ')); say(true, `${name}, official MuJoCo`, 'agrees');
    const q = await unzip(z), k = 'fall/start.json', st = JSON.parse(new TextDecoder().decode(q[k])); st.model.actuator_gainprm = st.model.actuator_gainprm.map(v => v * 1.02); fs.writeFileSync(`test/tmp/spoiled_${name}.zip`, zip({ ...q, [k]: JSON.stringify(st) })); let caught = false; try { execFileSync(process.env.PYTHON, ['site/check_run.py', `test/tmp/spoiled_${name}.zip`], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { caught = /DIFFERENT/.test(String(e.stdout)); } say(caught, `${name}, motors changed by 2 %`, 'official MuJoCo must notice'); } catch (e) { say(false, `${name}, official MuJoCo`, String(e.stdout || '') + String(e.stderr || e.message)); }
}
if (!only || only === 'whole') { // what the policy of G1 lives on, and the statistics against numbers worked out by hand: 12 of 12 against 0 of 12 is 1 in 24 over 12
  const p = luck(12, 12, 0, 12); say(Math.abs(p - 1 / 2704156) < 1e-15, "Fisher's test", `${p.toExponential(3)} = 1 / 2704156`); const l = live({ robot: 'unitree_g1', ground: 'duong-nhua', seed: 74, T: .1 }), L = new Look(l.c), a = await inspect(async j => run(L, j)), is = k => a.senses.find(o => o.key === k)?.is; say(a.ok && is('projected_gravity') === 'falls' && is('command') === 'worse', 'G1 with one input covered', a.senses.map(o => `${o.key} ${o.is} ${o.fell}/${o.runs}`).join(', ')); say(a.gait?.name === 'walk', 'G1, steps', a.gait?.name); fs.writeFileSync('test/tmp/look_g1.zip', await bundle(a, null, { robot: 'unitree_g1', ground: 'duong-nhua' })); L.free();
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
