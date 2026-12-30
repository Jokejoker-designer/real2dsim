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

// Real policies on real robots, read from their files only: 2 s standing, 10 s walking, 4 s turning on a flat floor.   node test/policies.mjs <cases.json> [part of a name ...]
// cases.json: { root, cases: [{ name, urdf, files: [...], refuse?: true }] }. Nothing about a policy is typed in here: what the files do not say is found by trying.
import fs from 'fs'; import path from 'path'; import { engine } from './walk.mjs'; import { load } from './robot.mjs'; import { analyse, setup } from '../site/lib/robot.js'; import { openPolicy, readings } from '../site/lib/load.js'; import { exam, choose } from '../site/lib/trial.js';
const C = JSON.parse(fs.readFileSync(process.argv[2])), pick = process.argv.slice(3), mj = await engine(), all = G => { let r; do r = G.next(); while (!r.done); return r.value; }, n2 = v => v == null ? '-' : v.toFixed(2); let ok = 0, n = 0; const out = [];
for (const c of C.cases.filter(c => !c.fake && (!pick.length || pick.some(p => c.name.includes(p))))) { n++; const t0 = Date.now(), r = { name: c.name }; try {
  const at = f => path.resolve(C.root, f), rob = load(at(c.urdf)), an = analyse(rob), set = setup(rob, an, {}), O = await openPolicy(c.files.map(f => ({ name: f, buf: fs.readFileSync(at(f)) }))); let L = readings(O.net, O.settings, rob, an, set, {}), best = null;
  if (L.length > 1) { best = all(choose(mj, rob, an, {}, O.net, L)); r.tried = L.length; } else best = L[0];
  const e = all(exam(mj, rob, an, {}, O.net, best.P, [2, 10, 4, 4])), P = best.P; Object.assign(r, { kind: an.kind, joints: rob.joints.length, acts: P.n, size: P.size, hz: P.hz, how: best.name, ask: e.asked.walk, got: e.walk?.v, side: e.walk?.side, askTurn: e.asked.turn, turn: e.turn?.w, tilt: e.walk?.tilt, fallen: e.fallen, t: e.t, ok: e.ok, more: e.more, guesses: P.told.guesses, notes: P.told.notes });
  console.log(`${e.ok ? 'ok  ' : e.more ? 'read' : 'FAIL'} ${c.name.padEnd(26)} ${an.kind.padEnd(6)} ${rob.joints.length} joints, ${P.size} in ${P.n} out ${P.hz} Hz | ${best.name}${r.tried ? ` (best of ${r.tried})` : ''} | ${e.fallen ? `${e.fallen} at ${e.t.toFixed(1)} s` : 'upright'} | forward ${n2(e.asked.walk)} got ${n2(e.walk?.v)} side ${n2(e.walk?.side)} | turn ${n2(e.asked.turn)} got ${n2(e.turn?.w)}${e.more ? ` | follows ${e.more.cmd.join(' ')} at ${n2(e.more.got)}` : ''} | ${((Date.now() - t0) / 1000).toFixed(0)} s`); if (e.ok || e.more) ok++;
} catch (x) { r.refused = x.message; if (c.refuse) ok++; console.log(`${c.refuse ? 'ok  ' : 'FAIL'} ${c.name.padEnd(26)} refused: ${x.message.slice(0, 260)}${/Error/.test(x.name) && x.name !== 'Error' && x.name !== 'RobotError' ? '\n' + x.stack.split('\n').slice(0, 4).join('\n') : ''}`); } out.push(r); }
console.log(`${ok} of ${n} as they should be`); if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
