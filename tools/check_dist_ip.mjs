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
//
// Anti-REA & Anti-Leak build verification gate for dist/, wrangler.jsonc, and server/worker.mjs.
// Run after `node tools/build_site.mjs`:  node tools/check_dist_ip.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzip } from '../site/lib/zip.js';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const D = path.join(R, 'dist');
const extra = await fs.readFile(path.join(R, '.extra'), 'utf8').then(t => path.resolve(R, t.trim()), () => null);
const closed = extra ? await import(pathToFileURL(path.join(extra, 'gate.mjs')).href) : null;

let bad = 0;
const check = (ok, name, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(50)} ${detail}`);
};

async function walk(dir, rel = '') {
  const out = [];
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    const r = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) out.push(...(await walk(p, r)));
    else out.push(r);
  }
  return out;
}

const files = await walk(D);

// 1. Forbidden files/directories in dist/
const forbiddenFiles = files.filter(f =>
  /^kit\/(?!serve_policy\.py$)/.test(f) ||
  /(^|\/)checkup_core\.js$/i.test(f) ||
  /\.map$/i.test(f) ||
  /(^|\/)(\.dev\.vars|wrangler\.jsonc|\.extra|\.git(\/|$)|server\/|private\/|tools\/)/i.test(f)
);
check(forbiddenFiles.length === 0, 'no forbidden kit/core/config/map files in dist/', forbiddenFiles.join(', ') || 'clean');
check(files.includes('kit/serve_policy.py'), 'L1 bridge dist/kit/serve_policy.py is present');

// 2. Forbidden internal markers in served text files (excluding vendor/ and pack/)
const FORBIDDEN_MARKERS = ['why.choices', '"why":', 'PASS_SECRET', ...(closed?.MARKERS || [])];
const hits = [];
for (const f of files) {
  if (f.startsWith('vendor/') || f.startsWith('pack/') || !/\.(js|mjs|html|css|json|txt|py)$/i.test(f)) continue;
  const txt = await fs.readFile(path.join(D, f), 'utf8');
  for (const m of FORBIDDEN_MARKERS) {
    if (txt.includes(m)) hits.push(`${f} contains "${m}"`);
  }
}
check(hits.length === 0, 'no internal/IP markers in served dist/ files', hits.slice(0, 6).join('; ') || 'clean');

// 3. What only the website has checks itself, from outside this repository
if (closed) await closed.verify({ R, D, check });

// 4. Verify pack/*.files does not contain why.choices inside packaged weather_table.json
const packFiles = files.filter(f => /^pack\/.*\.files$/.test(f));
let packWhyHits = 0;
for (const pf of packFiles) {
  const raw = await fs.readFile(path.join(D, pf));
  if (raw.includes(Buffer.from('why.choices')) || raw.includes(Buffer.from('"choices":'))) packWhyHits++;
}
check(packFiles.length > 0 && packWhyHits === 0, 'pre-built pack/*.files stripped of why.choices', `${packFiles.length} packs checked`);

// The Python files for a visitor's own map: complete, and without the notes of the weather table
const kit = await unzip(new Uint8Array(await fs.readFile(path.join(D, 'pack/kit.zip')).catch(() => new Uint8Array()))) || {};
const lacks = ['real2dsim_env.py', 'real2dsim_policy.py', 'serve_policy.py', 'real2dsim_sensors.py', 'real2dsim_fast.py', 'real2dsim_weather.py', 'weather_table.json', 'LICENSE'].filter(f => !(kit[f]?.length > 200));
check(!lacks.length && !('why' in JSON.parse(new TextDecoder().decode(kit['weather_table.json']))), 'pack/kit.zip is complete and stripped of why', lacks.join(', ') || `${Object.keys(kit).length} files`);

// 5. Verify wrangler.jsonc & server/worker.mjs enforce edge rate limiting & no secret leak
const wrTxt = await fs.readFile(path.join(R, 'wrangler.jsonc'), 'utf8');
const wr = JSON.parse(wrTxt.replace(/^\s*\/\/.*$/gm, ''));
const rlNames = (wr.ratelimits || []).map(x => x.name);
const needRl = ['MCP_LIMITER', 'PASS_LIMITER', 'DOWNLOAD_LIMITER', 'CHECKUP_LIMITER', 'TOKEN_LIMITER', 'MCP_LINK_LIMITER'];
check(wr.workers_dev === false && wr.preview_urls === false, 'wrangler.jsonc disables workers.dev & preview_urls');
check(Array.isArray(wr.assets?.run_worker_first) && wr.assets.run_worker_first.includes('/kit/*'), 'wrangler.jsonc intercepts /kit/* in worker');
check(needRl.every(n => rlNames.includes(n)), 'wrangler.jsonc binds all 6 edge ratelimits', rlNames.join(', '));

const wkTxt = await fs.readFile(path.join(R, 'server', 'worker.mjs'), 'utf8');
check(!wkTxt.includes('PASS_SECRET is missing') && !wkTxt.includes('buckets = new Map'), 'server/worker.mjs has no RAM bucket counter & no 500 secret leak');

console.log(bad ? `${bad} FAILED` : 'dist/ Anti-REA & IP check passed');
process.exit(bad ? 1 : 0);
