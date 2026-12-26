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

// Puts a map package that was saved on the page (Ground, Save map) among the grounds that everybody sees.
//   node tools/add_map.mjs <map.zip> <about.json> <picture.webp>        writes site/data/<id>.*, the models of added objects into site/assets/, site/pictures/<id>.webp and the line in site/data/grounds.json
// about.json: { "id": "my-street", "name": "...", "name_en": "...", "note": "...", "note_en": "...", "source": { "title": "...", "by": "...", "url": "https://...", "licence": "CC BY 4.0", "licence_url": "https://..." } }
// The package is opened by the same code as on the page. Nothing is written when anything is missing.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { openMap, unpackMap, writeMap } from '../site/lib/mapfile.js'; import { setLang } from '../site/lib/lang.js';
const FREE = ['CC0 1.0', 'CC BY 4.0', 'CC BY-SA 4.0'], TEXTS = ['id', 'name', 'name_en', 'note', 'note_en'];

/** Gives { id, files, row }: what belongs into data/ and the line for grounds.json. Throws in plain words. */
export async function prepare(zip, about, taken = []) {
  const miss = [...TEXTS.filter(k => !String(about[k] || '').trim()), ...['title', 'by', 'url', 'licence', 'licence_url'].filter(k => !String(about.source?.[k] || '').trim()).map(k => `source.${k}`)]; if (miss.length) throw new Error(`about.json lacks ${miss.join(', ')}.`);
  if (!FREE.includes(about.source.licence)) throw new Error(`The licence "${about.source.licence}" does not let everybody use and change the map. Allowed: ${FREE.join(', ')}.`);
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(about.id) || about.id.startsWith('m-')) throw new Error('The id must be small letters, digits and dashes, and must not begin with m-, which is for maps of visitors.'); if (taken.includes(about.id)) throw new Error(`There is already a ground called ${about.id}.`);
  const old = await unpackMap(zip), { g } = await openMap(old.id, async n => old.files[n] || null); if (!g.known && !g.all) throw new Error('Nobody said what this ground is made of. Open the map on the page, choose its surface and save it again.');
  if (g.own && !['reference', 'checked'].includes(g.scale?.source)) throw new Error('The size in metres was never checked. Open the map on the page, measure a known distance on it and save it again.');
  const { own, made, shift, ...rest } = g, extra = {}; for (const [n, u] of Object.entries(old.files)) if (![`${old.id}.json`, `${old.id}.bin.gz`, `${old.id}.surface.gz`].includes(n)) extra[n.startsWith(`${old.id}.`) ? about.id + n.slice(old.id.length) : n] = u;
  const files = await writeMap({ ...rest, ...Object.fromEntries([...TEXTS, 'source'].map(k => [k, about[k]])) }, extra); await openMap(about.id, async n => files[n] || null);
  return { id: about.id, files, row: Object.fromEntries([...TEXTS, 'source'].map(k => [k, about[k]]).concat([['stats', g.stats]])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  setLang('en'); const [zip, about, pic] = process.argv.slice(2), D = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../site'), at = path.join(D, 'data/grounds.json');
  try {
    if (!pic) throw new Error('Usage: node tools/add_map.mjs <map.zip> <about.json> <picture.webp>'); const face = fs.readFileSync(pic); if (face.toString('latin1', 0, 4) !== 'RIFF' || face.toString('latin1', 8, 12) !== 'WEBP') throw new Error('The picture must be a .webp file.');
    const list = JSON.parse(fs.readFileSync(at, 'utf8')), r = await prepare(new Uint8Array(fs.readFileSync(zip)), JSON.parse(fs.readFileSync(about, 'utf8')), list.map(g => g.id)); for (const n in r.files) { const to = path.join(D, /\.glb$/.test(n) ? 'assets' : 'data', path.basename(n)); if (/\.glb$/.test(n) && fs.existsSync(to)) continue; fs.writeFileSync(to, r.files[n]); } // an object that is already there is shared
    fs.writeFileSync(path.join(D, `pictures/${r.id}.webp`), face); fs.writeFileSync(at, `${JSON.stringify([...list, r.row], null, 1)}\n`); console.log(`${r.id} added: ${Object.keys(r.files).length} files, ${r.row.stats.walk_m} m of path. Next: node test/maps.mjs && node test/words.mjs`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
