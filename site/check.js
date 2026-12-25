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

// Runs a robot again and again in a thread of its own, away from the robot on the screen: to find out why it fell (lib/why.js), or what its policy lives on (lib/look.js).
// The page starts a few of these. Nothing leaves the computer of the visitor.
import load from './vendor/mujoco/mujoco.js';
import { parseURDF, analyse } from './lib/robot.js'; import { Wet } from './lib/weather.js'; import { PolicyRunner } from './lib/policy.js'; import { bind, plain } from './lib/settings.js'; import { openPolicy } from './lib/load.js'; import { loadONNX } from './lib/onnx.js'; import { Bench } from './lib/why.js'; import { Look } from './lib/look.js'; import { setLang } from './lib/lang.js';

let bench; const start = async ({ lang, want, g, pack }) => {
  setLang(lang); const mj = await load(), { robot: m, brain, P, tape, end, at } = pack, rob = parseURDF(m.urdf, m.meshes), an = analyse(rob), drive = P?.motors && Object.keys(P.motors).length ? P.motors : undefined, bare = { ready: m.ready, policy: drive }, s = m.setup || {}; let net = null, touched = new Set(), own = null;
  if (brain.kind === 'file') net = (await openPolicy(brain.files)).net; if (brain.kind === 'gait' && m.ready?.policy) own = loadONNX(m.net);
  if (brain.kind === 'code') { const make = new Function(`${brain.code}\n;return typeof policy === 'function' ? policy : null;`); let f = make(); const eye = want === 'look' ? x => new Proxy(x, { get(o, k) { if (typeof k === 'string' && /^\d+$/.test(k)) touched.add(+k); const v = o[k]; return typeof v === 'function' ? v.bind(eye(o)) : v; } }) : x => x; net = { run: (x, t) => f(eye(x), t, null), reset: () => { f = make(); } }; }
  const mind = sim => { if (own) { if (sim.own?.net !== own || sim.own.of !== sim.set) { sim.own = new PolicyRunner(own, bind(plain({ ...m.ready.policy, ready: true }), sim.rob, sim.an, sim.set, own), sim.g); sim.own.of = sim.set; } sim.use(null); } else if (brain.kind === 'gait') sim.use(null); else sim.use(net && P ? new PolicyRunner(net, P, sim.g) : false); };
  const c = { mj, g, rob, an, mind, at, opt: { setup: { ...s, ...bare }, friction: m.friction, blocks: m.blocks } }, forgets = !(net || own)?.memory?.length;
  if (want === 'look') bench = new Look({ ...c, net: brain.kind === 'code' || !forgets ? null : net || own, reads: brain.kind === 'code' ? () => touched : null });
  else { const wet = tape.w ? new Wet(g, m.cls) : undefined; wet?.set(tape.w); const mine = (s.strength ?? 1) !== 1 || (s.stiffness ?? 1) !== 1 || s.height != null || Object.values(s.joints || {}).some(j => Object.keys(j).length), code = brain.kind === 'code' || tape.layers.guide.kind === 'code' || tape.layers.others.kind === 'code' || tape.events.some(e => e.layers && (e.layers.guide.kind === 'code' || e.layers.others.kind === 'code')); bench = new Bench({ ...c, wet, soil: m.soil, tape, end, solid: forgets && !code, plainer: mine ? bare : null }); }
};
onmessage = async ({ data: m }) => { try { if (m.t === 'start') { await start(m); return postMessage({ t: 'ready' }); } const G = bench.job(m.job); let r; while (!(r = G.next()).done) if (r.value) postMessage({ t: 'step', id: m.id, value: r.value }); postMessage({ t: 'done', id: m.id, value: r.value }); } catch (e) { postMessage({ t: 'wrong', id: m.id, text: String(e?.message ?? e).slice(0, 300) }); } };
