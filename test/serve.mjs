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

// kit/serve_policy.py answers as the page itself does: the same G1 policy once in the page's own reader and once through Python.   PYTHON=python node test/serve.mjs     (needs numpy, websockets, onnxruntime)
import fs from 'fs'; import path from 'path'; import os from 'os'; import { spawn } from 'child_process'; import { load as rob } from './robot.mjs'; import { ground, engine } from './walk.mjs'; import { Sim } from '../site/lib/sim.js'; import { analyse, setup } from '../site/lib/robot.js'; import { openPolicy, readings } from '../site/lib/load.js'; import { PolicyRunner } from '../site/lib/policy.js'; import { plain, writeSettings, bind } from '../site/lib/settings.js'; import { Link, waiting } from '../site/lib/link.js'; import { setLang } from '../site/lib/lang.js';
setLang('en'); let bad = 0; const say = (ok, name, text = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(30)} ${text}`); }, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r2d-serve-')), PY = process.env.PYTHON || 'python', at = (f, t) => { const p = path.join(dir, f); fs.writeFileSync(p, t); return p; };
const mj = await engine(), g = ground('duong-nhua'), R = rob('site/robots/unitree_g1/robot.urdf'), an = analyse(R), ready = JSON.parse(fs.readFileSync('site/robots/unitree_g1/setup.json')), set = setup(R, an, { ready }), onnx = 'site/robots/unitree_g1/walk.onnx', O = await openPolicy([{ name: 'walk.onnx', buf: fs.readFileSync(onnx) }]), P = readings(O.net, null, R, an, set, { ready })[0].P, json = at('policy.json', JSON.stringify(writeSettings(P, R, set)));
const hello = { name: R.name, joints: R.joints.map(j => j.name), stand: set.joints.map(j => j.stand), kp: set.joints.map(j => j.kp), kd: set.joints.map(j => j.kd), torque: set.joints.map(j => j.tau) }; let port = 18765;
const serve = async (args, { allowNoOrigin = true } = {}) => { const p = ++port, c = spawn(PY, ['-X', 'utf8', 'kit/serve_policy.py', ...(allowNoOrigin ? ['--allow-no-origin'] : []), ...args, '--port', String(p)], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); const url = `ws://127.0.0.1:${p}`; let link, e; for (let i = 0; i < 60; i++) { try { link = await new Link(url).open(hello); break; } catch (x) { e = x; if (c.exitCode != null) break; await new Promise(r => setTimeout(r, 300)); } } return { link, e, url, out: () => out, stop: () => { link?.close(); c.kill(); } }; };
const run = async (ctl, T) => { const s = new Sim(mj, g, R, { an, setup: { ready, policy: P.motors } }); s.use(ctl); s.cmd = [.4, 0, 0]; const A = []; while (s.t < T && !s.fallen) { if (s.step() === false) await new Promise(r => setImmediate(r)); else if (s.k % 10 === 1) A.push(...s.target); } const end = [s.t, s.d.qpos[0], s.fallen]; s.free(); return { A, end }; };
const own = n => bind(plain(R, set), R, an, set, n);
const a = await run(new PolicyRunner(O.net, P, g), 1);
{ const c = await serve([onnx, '--settings', json]); if (!c.link) { say(false, '.onnx with policy.json', `${c.e?.message} ${c.out()}`); } else { const n = c.link, Q = bind(n.settings, R, an, set, n), b = await run(waiting(new PolicyRunner(n, Q, g), n), 1), d = Math.max(...a.A.map((v, i) => Math.abs(v - b.A[i]))); say(b.A.length === a.A.length && d < 2e-3, '.onnx with policy.json', `${n.size} numbers in, ${n.acts} out; largest difference of ${a.A.length} joint targets in 1 s: ${d.toExponential(1)} rad`); } c.stop(); }
{ const c = await serve([at('my.py', 'import math\ndef policy(obs, state):\n    return [math.sin(state["t"])] * len(state["joint_position"])\n')]); const n = c.link, L = n && waiting(new PolicyRunner(n, own(n), g), n); const b = n && await run(L, .5); say(b?.A.length > 0 && b.A.some(v => v !== b.A[0]), 'own Python code', n ? `${b.A.length} joint targets` : c.e?.message); c.stop(); }
{ const c = await serve([at('short.py', 'def policy(obs):\n    return [0.0, 1.0]\n')]); let e; try { await run(waiting(new PolicyRunner(c.link, own(c.link), g), c.link), .1); } catch (x) { e = x; } say(!!e, 'code gives two numbers', e?.message); c.stop(); }
{ const c = await serve([at('broken.py', 'def policy(obs, state):\n    return state["nothing"]\n')]); let e; try { await run(waiting(new PolicyRunner(c.link, own(c.link), g), c.link), .1); } catch (x) { e = x; } say(/nothing/.test(e?.message), 'code throws', e?.message); c.stop(); }
{ const c = await serve([at('policy.txt', 'x')]); say(!c.link && /Cannot read/.test(c.out()), 'another kind of file', c.out().trim()); c.stop(); }
{ const c = await serve([onnx, '--settings', path.join(dir, 'gone.json')]); say(!c.link && /Cannot read .*gone\.json/.test(c.out()) && !/Traceback/.test(c.out()), 'settings file missing', c.out().trim()); c.stop(); }
{ const p = ++port, c = spawn(PY, ['-u', '-X', 'utf8', 'kit/serve_policy.py', at('no_origin.py', 'def policy(obs, state):\n    return [0.0] * len(state["joint_position"])\n'), '--port', String(p)], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); for (let i = 0; i < 40 && !out.includes('is ready at ws://') && c.exitCode == null; i++) await new Promise(r => setTimeout(r, 150)); let blocked = false; try { const link = await new Link(`ws://127.0.0.1:${p}`).open(hello); link.close(); } catch { blocked = true; } say(out.includes('is ready at ws://') && blocked, 'no-origin blocked by default', blocked ? 'rejected' : 'unexpectedly accepted'); c.kill(); }
fs.rmSync(dir, { recursive: true }); console.log(bad ? `${bad} FAILED` : 'all as they should be'); process.exit(bad ? 1 : 0);
