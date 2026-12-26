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

// Writes dist/, the folder that goes online: the page, the kit, and the prepared part of every package.   node tools/build_site.mjs
import fs from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { makeApp } from '../server/app.mjs'; import { split } from '../server/join.mjs';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(R, 'dist'); await fs.rm(D, { recursive: true, force: true });
await fs.cp(path.join(R, 'site'), D, { recursive: true }); await fs.cp(path.join(R, 'kit'), path.join(D, 'kit'), { recursive: true, filter: f => !f.includes('__pycache__') }); await fs.mkdir(path.join(D, 'pack'));
const app = makeApp({ secret: 'x', asset: async p => new Uint8Array(await fs.readFile(path.join(D, p))) });
for (const { id } of JSON.parse(await fs.readFile(path.join(D, 'data/grounds.json')))) { const { body, dir, size } = split(await app.rest(await app.meta(id))); await fs.writeFile(path.join(D, `pack/${id}.files`), body); await fs.writeFile(path.join(D, `pack/${id}.list`), dir); await fs.writeFile(path.join(D, `pack/${id}.size`), String(size)); console.log(id, (size / 1e6).toFixed(1), 'MB'); }
// A step that only runs on real2dsim.com (the map check with its object library) is kept outside this repository. The file .extra, never committed, names its folder. Without it the site is the same as here.
const extra = await fs.readFile(path.join(R, '.extra'), 'utf8').then(t => path.resolve(R, t.trim()), () => null);
if (extra) { const { put, tag } = await import(pathToFileURL(path.join(extra, 'extra.mjs')).href); await put(extra, D); const f = path.join(D, 'index.html'), t = await fs.readFile(f, 'utf8'); if (!t.includes('</body>')) throw new Error('index.html has no </body>'); await fs.writeFile(f, t.replace('</body>', `${tag}\n</body>`)); }
console.log(extra ? `with the map check from ${extra}` : 'without the map check: no .extra file');
// .gz files are unpacked by the page itself, so they must arrive as they are
await fs.writeFile(path.join(D, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/data/*.gz
  Content-Type: application/octet-stream
  Cache-Control: public, max-age=86400
/assets/*
  Cache-Control: public, max-age=86400
/vendor/*
  Cache-Control: public, max-age=86400
`);
