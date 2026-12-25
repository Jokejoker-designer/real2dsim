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

// The physics thread of the page, driven with the messages the page sends: real policies dropped on real robots, wrong files, a policy that breaks while walking.   node test/worker_policy.mjs <cases.json> [part of a name ...]
import fs from 'fs'; import path from 'path'; import { load } from './robot.mjs'; import { ground } from './walk.mjs'; import { flat } from '../site/lib/trial.js';
const C = JSON.parse(fs.readFileSync(process.argv[2])), pick = process.argv.slice(3), at = f => path.resolve(C.root, f), inbox = []; globalThis.postMessage = m => { inbox.push(m); }; globalThis.onmessage = null; await import('../site/worker.js'); const send = (t, o = {}) => globalThis.onmessage({ data: { t, ...o } }), sleep = ms => new Promise(ok => setTimeout(ok, ms)); let bad = 0; const say = (ok, name, text) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(34), text); };
const until = async (f, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = f(); if (m) return m; await sleep(15); } return null; }, last = t => inbox.findLast(m => m.t === t), clear = () => { inbox.length = 0; };
const files = L => L.map(f => ({ name: path.basename(f), buf: new Uint8Array(fs.readFileSync(at(f))) })), bot = (urdf, o = {}) => { const text = fs.readFileSync(urdf, 'utf8'), M = {}; for (const l of load(urdf).links) for (const s of [...l.vis, ...l.col]) if (s.file) M[s.file] = s.tri; return { urdf: text, meshes: M, setup: {}, blocks: true, ...o }; };
await send('init', { lang: 'en' }); await send('ground', { g: flat() });
const drive = async (v, ms) => { send('cmd', { v }); const a = last('state'); await sleep(ms); const b = last('state'); return { v: Math.hypot(b.q[0] - a.q[0], b.q[1] - a.q[1]) / (b.clock - a.clock), fallen: b.fallen, wait: b.wait }; };
for (const c of C.cases.filter(c => !c.fake && pick.some(p => c.name.includes(p)))) { await send('brain', { brain: { kind: 'gait' } }); clear(); await send('robot', bot(at(c.urdf))); if (!last('robot')) { say(false, c.name, last('error')?.text); continue; } await sleep(200); send('brain', { brain: { kind: 'file', files: files(c.files) } }); const m = await until(() => last('error') || (last('policy')?.report.exam && last('policy'))); if (!m || m.t === 'error') { await sleep(300); const s = last('state'); say(!!c.refuse && s.wait === true, c.name, `refused, robot holds its pose: ${s.wait === true}. ${m?.text.slice(0, 150)}`); continue; } const r = m.report, w = await drive([.5, 0, 0], 3500), x = r.exam; say(!w.fallen && w.v > .2, c.name, `${r.how}${r.tried ? `, best of ${r.tried}` : ''} | exam ${x.ok ? 'ok' : 'not ok'}, ${x.walk?.v.toFixed(2)} of ${x.asked.walk} | live ${w.v.toFixed(2)} m/s ${w.fallen || ''}`); send('cmd', { v: [0, 0, 0] }); }
if (!pick.length || pick.includes('wrong')) { // things that must be refused or stopped, never replaced by the sample gait
  const go2 = bot('site/robots/go2/go2.urdf'), H1 = C.cases.find(c => c.name === 'isaacsim-h1').files, enc = s => new TextEncoder().encode(s), one = async (name, brain, want) => { clear(); send('brain', { brain }); const e = await until(() => last('error'), 20000); await sleep(400); const s = last('state'), w = await drive([.5, 0, 0], 1200); say(!!e && want.test(e.text) && s.wait === true && w.v < .05, name, `${e?.text.slice(0, 170)} | robot moved ${w.v.toFixed(3)} m/s`); send('cmd', { v: [0, 0, 0] }); };
  await send('robot', go2); await one('policy of another robot', { kind: 'file', files: files(H1) }, /lacks|does not have|fits no|has 12|another robot/); await one('same, without its settings', { kind: 'file', files: files(H1.slice(0, 1)) }, /19|69|settings/); await one('a text file called .onnx', { kind: 'file', files: [{ name: 'a.onnx', buf: enc('hello') }] }, /ONNX|onnx/); await one('no network at all', { kind: 'file', files: [{ name: 'env.yaml', buf: enc('a: 1') }] }, /no network/i); await one('broken settings', { kind: 'file', files: [files(H1)[0], { name: 'policy.json', buf: enc('{"format": "real2dsim-policy/1", ') }] }, /policy\.json/); await one('code without policy()', { kind: 'code', code: 'let a = 1;' }, /policy\(obs, t\)/); await one('two networks', { kind: 'file', files: [...files(H1.slice(0, 1)), { ...files(H1)[0], name: 'b.pt' }] }, /2 networks/);
  await one('no program at that address', { kind: 'link', url: 'ws://127.0.0.1:59999' }, /connect/);
  clear(); await send('robot', go2); send('brain', { brain: { kind: 'code', code: 'let n = 0; function policy(obs, t) { return ++n > 100 ? [NaN] : new Array(12).fill(0); }' } }); await until(() => last('state')?.fallen, 15000); const a = last('state'); await sleep(600); const b = last('state'); say(a?.fallen === 'policy' && b.clock === a.clock && /12/.test(last('error').text), 'code that breaks after 2 s', `run ends as "${a?.fallen}", time stands still: ${b.clock === a?.clock}. ${last('error')?.text}`);
  clear(); send('brain', { brain: { kind: 'gait' } }); await until(() => last('brain')); await sleep(300); const w = await drive([.5, 0, 0], 2500); say(w.v > .25, 'back to the sample gait by hand', `${w.v.toFixed(2)} m/s`);
}
console.log(bad ? `${bad} FAILED` : 'all as they should be'); process.exit(bad ? 1 : 0);
