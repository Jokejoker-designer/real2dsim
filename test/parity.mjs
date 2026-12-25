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

// The same robot state seen by the page and by the Python kit must give the same numbers.   node test/parity.mjs <folder of a downloaded ground>
import fs from 'fs'; import { execFileSync } from 'child_process'; import { load } from './robot.mjs'; import { analyse, setup, quatR, rot, tr } from '../site/lib/robot.js'; import { PolicyRunner } from '../site/lib/policy.js'; import { plain, bind } from '../site/lib/settings.js';
const dir = process.argv[2], r = load('site/robots/go2/go2.urdf'), an = analyse(r), set = setup(r, an), n = 12, R = () => Math.random() * 2 - 1, st = []; for (let i = 0; i < 50; i++) { const q = [R(), R(), R(), R()], l = Math.hypot(...q); st.push({ qpos: [R(), R(), 1, ...q.map(v => v / l), ...set.joints.map(j => j.stand + .3 * R())], qvel: Array.from({ length: 18 }, () => 2 * R()), cmd: [R(), R(), R()], last: Array.from({ length: n }, R) }); }
fs.writeFileSync('test/tmp/parity.json', JSON.stringify(st)); const py = `import sys, json, numpy as np; sys.path.insert(0, r"${dir}"); import real2dsim_env as k; e = k.Env(); o = []\nfor s in json.load(open("test/tmp/parity.json")):\n    e.d.qpos[:] = s["qpos"]; e.d.qvel[:] = s["qvel"]; e.command = np.array(s["cmd"]); e.last = np.array(s["last"]); o.append(e.obs().tolist())\nprint(json.dumps(dict(o=o, z=[float(e.height(x * .5, x * .1)) for x in range(8)], names=[e.m.joint(i + 1).name for i in range(12)])))`;
const net = { size: 48, acts: 12, run: () => [] }, run = new PolicyRunner(net, bind(plain({ scales: 'one', order: 'urdf' }), r, an, set, net), null), out = JSON.parse(execFileSync(process.env.PYTHON || 'python', ['-B', '-X', 'utf8', '-c', py], { maxBuffer: 1e8 })); let e = 0; st.forEach((s, i) => { const T = tr(quatR(s.qpos.slice(3, 7))), S = { v: rot(T, s.qvel.slice(0, 3)), w: s.qvel.slice(3, 6), g: rot(T, [0, 0, -1]), q: s.qpos.slice(7), qd: s.qvel.slice(6) }; run.last = s.last; run.input(S, s.cmd).forEach((v, k) => { e = Math.max(e, Math.abs(v - out.o[i][k])); }); });
const { ground } = await import('./walk.mjs'), { height } = await import('../site/lib/ground.js'), g = ground(JSON.parse(fs.readFileSync(dir + '/ground.json')).id); console.log('largest difference in 50 random states', e.toExponential(1), '| joint order same', out.names.join() === set.joints.map(j => j.name).join(), '| ground height difference mm', (1000 * Math.max(...out.z.map((z, x) => Math.abs(z - height(g, x * .5, x * .1))))).toFixed(3));
