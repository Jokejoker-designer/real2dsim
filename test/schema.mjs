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

// The files the page writes, held against their JSON Schemas (site/schema) by Ajv, a validator that knows nothing of this page.
//   npm install --no-save ajv && node test/why.mjs && node test/schema.mjs
import fs from 'fs'; import { load } from './robot.mjs'; import { analyse, setup } from '../site/lib/robot.js'; import { bind, plain, writeSettings } from '../site/lib/settings.js'; import { TERMS } from '../site/lib/policy.js'; import { loadONNX } from '../site/lib/onnx.js'; import { writeStack, readStack } from '../site/lib/stack.js'; import { unzip } from '../site/lib/zip.js'; import { setLang } from '../site/lib/lang.js';
let Ajv; try { Ajv = (await import(process.env.AJV || 'ajv/dist/2020.js')).default; Ajv = Ajv.default ?? Ajv; } catch { console.log('[NOT CHECKED] Ajv is not here: npm install --no-save ajv'); process.exit(2); }
setLang('en'); const ajv = new Ajv({ allErrors: true, strictTypes: false, strictRequired: false }), of = n => JSON.parse(fs.readFileSync(`site/schema/${n}.json`)), S = Object.fromEntries(['policy', 'stack', 'why', 'look', 'run'].map(n => [n, ajv.compile(of(n))])); let bad = 0; const say = (ok, name, text = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name.padEnd(40), text); };
const good = (n, name, o) => { const ok = S[n](o); say(ok, name, ok ? '' : ajv.errorsText(S[n].errors).slice(0, 400)); }, wrong = (n, name, o, f) => { const q = structuredClone(o); f(q); say(!S[n](q), `${name} is refused`); };
say(JSON.stringify(of('policy').properties.observations.items.properties.name.enum.toSorted()) === JSON.stringify(Object.keys(TERMS).toSorted()), 'names a policy may read', `${Object.keys(TERMS).length} names, the same in the schema and in the page`);
for (const r of JSON.parse(fs.readFileSync('site/robots/robots.json')).filter(r => r.setup)) { const ready = JSON.parse(fs.readFileSync(`site/robots/${r.setup}`)); if (!ready.policy) continue; const rob = load(`site/robots/${r.urdf}`), an = analyse(rob), set = setup(rob, an, { ready }), P = bind(plain({ ...ready.policy, ready: true }), rob, an, set, loadONNX(fs.readFileSync(`site/robots/${r.id}/${ready.policy.file}`))), o = JSON.parse(JSON.stringify(writeSettings(P, rob, set))); good('policy', `policy.json of ${r.name}`, o); wrong('policy', 'policy.json without a rate', o, q => { delete q.rate_hz; }); wrong('policy', 'policy.json with an unknown input', o, q => { q.observations[0].name = 'telepathy'; }); }
{ const o = writeStack({ robot: 'Go2', ground: 'duong-nhua', guide: { kind: 'code', code: 'x' }, legs: { kind: 'gait' }, others: { kind: 'hold' }, motors: { delay: .02, torque: .8, stiffness: 1 } }); good('stack', 'stack.json', o); const both = (name, f) => { const q = structuredClone(o); f(q); let no = false; try { readStack(JSON.stringify(q)); } catch { no = true; } say(!S.stack(q) && no, `stack.json ${name}`, 'refused by Ajv and by the page'); }; both('with an unknown module', q => { q.layers.legs.module = 'magic'; }); both('with a delay of 5 s', q => { q.layers.motors.delay_ms = 5000; }); both('with code missing', q => { delete q.layers.guide.code; }); both('of another format', q => { q.format = 'x/1'; }); }
let n = 0; for (const f of fs.readdirSync('test/tmp').filter(f => /^(why|look)_.*\.zip$/.test(f))) { n++; const z = await unzip(fs.readFileSync(`test/tmp/${f}`)), J = k => JSON.parse(new TextDecoder().decode(z[k])), r = J('result.json'), kind = f.split('_')[0]; good(kind, `${f}, result.json`, r); if (kind === 'why') { for (const k of Object.keys(z).filter(k => /start\.json$/.test(k))) good('run', `${f}, ${k}`, J(k)); const i = r.tests.findIndex(t => t.is === 'guilty'); if (i >= 0) wrong('why', 'a cause with a chance of 5 % for luck', r, q => { q.tests[i].p = .05; }); } }
if (!n) { bad++; console.log('FAIL no saved results: run node test/why.mjs first'); } console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
