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

// Ask the running server for every ground the way a person does, and unpack them for the tests.   node test/kit_download.mjs [out folder]
import fs from 'fs'; import path from 'path'; import { RULES, LINKS } from '../site/lib/source.js';
const U = 'http://localhost:8120', out = process.argv[2] || 'test/tmp/pk'; for (const g of await (await fetch(`${U}/data/grounds.json`)).json()) {
  const r = await (await fetch(`${U}/api/pass`, { method: 'POST', body: JSON.stringify({ ground: g.id, rules_code: RULES.code, person_agreed: true, name: 'Nguoi thu nghiem', school: 'Lop thu nghiem', purpose: 'Kiem tra goi tai ve tren may chu trang', credit: `GrandTour (${LINKS.data}), arXiv:2602.18164, chuyen ${g.mission ?? JSON.parse(await (await fetch(`${U}/data/${g.id}.json`)).text()).mission}, real2Dsim, CC BY-SA 4.0` }) })).json(); if (!r.ok) { console.log('FAIL', g.id, r); process.exitCode = 1; continue; }
  const b = Buffer.from(await (await fetch(r.link)).arrayBuffer()), names = []; for (let o = 0; b.readUInt32LE(o) === 0x04034b50;) { const n = b.readUInt32LE(o + 18), a = b.readUInt16LE(o + 26), e = b.readUInt16LE(o + 28), name = b.toString('utf8', o + 30, o + 30 + a), at = o + 30 + a + e, f = path.join(out, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b.subarray(at, at + n)); names.push(path.basename(name)); o = at + n; }
  console.log('ok  ', g.id, (b.length / 1e6).toFixed(1), 'MB', names.join(' '));
}
