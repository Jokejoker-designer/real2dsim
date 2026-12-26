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

// Writes dist/, the folder that goes online: the page, ONLY the L1 bridge file in dist/kit/, and pre-built packs.
// Run: node tools/build_site.mjs
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeApp } from '../server/app.mjs';
import { split } from '../server/join.mjs';
import { kitCode } from '../site/lib/package.js';
import { zip } from '../site/lib/zip.js';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const D = path.join(R, 'dist');
await fs.rm(D, { recursive: true, force: true });
await fs.cp(path.join(R, 'site'), D, { recursive: true });

// Security V1: expose ONLY the L1 WebSocket bridge serve_policy.py in dist/kit/ — never weather_table.json or kit/*.py.
await fs.mkdir(path.join(D, 'kit'), { recursive: true });
await fs.copyFile(path.join(R, 'kit', 'serve_policy.py'), path.join(D, 'kit', 'serve_policy.py'));
await fs.mkdir(path.join(D, 'pack'), { recursive: true });

// Build pre-packed ground downloads using local kit/ directly (kitFiles strips why.choices from weather_table.json).
const asset = async p => new Uint8Array(await fs.readFile(p.startsWith('kit/') ? path.join(R, p) : path.join(D, p)));
const app = makeApp({ secret: 'x'.repeat(40), asset });
// The same Python files for a visitor's own map: /pack/* is closed, the server hands them out at /api/kit.
await fs.writeFile(path.join(D, 'pack/kit.zip'), zip(await kitCode(asset)));
for (const { id } of JSON.parse(await fs.readFile(path.join(D, 'data/grounds.json')))) {
  const { body, dir, size } = split(await app.rest(await app.meta(id)));
  await fs.writeFile(path.join(D, `pack/${id}.files`), body);
  await fs.writeFile(path.join(D, `pack/${id}.list`), dir);
  await fs.writeFile(path.join(D, `pack/${id}.size`), String(size));
  console.log(id, (size / 1e6).toFixed(1), 'MB');
}

// What only the website has: the map check. It lives outside this repository, .extra names its folder. .build/worker.mjs is what Cloudflare runs.
const B = path.join(R, '.build');
await fs.rm(B, { recursive: true, force: true });
await fs.mkdir(B);
const extra = await fs.readFile(path.join(R, '.extra'), 'utf8').then(t => path.resolve(R, t.trim()), () => null);
const indexFile = path.join(D, 'index.html');
let indexHtml = (await fs.readFile(indexFile, 'utf8')).replace(/\r\n?/g, '\n');
if (extra) {
  const { put, serve, tag } = await import(pathToFileURL(path.join(extra, 'extra.mjs')).href);
  await put(extra, D);
  await serve(extra, B);
  if (!indexHtml.includes('</body>')) throw new Error('index.html has no </body>');
  indexHtml = indexHtml.replace('</body>', `${tag}\n</body>`).replace(/\r\n?/g, '\n');
}
await fs.writeFile(indexFile, indexHtml);
if (!extra) await fs.writeFile(path.join(B, 'worker.mjs'), "export { default } from '../server/worker.mjs';\n");
console.log(extra ? `with the map check UI from ${extra}` : 'without the map check UI: no .extra file');

const scriptHashes = [];
for (const m of indexHtml.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
  scriptHashes.push(`'sha256-${crypto.createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
}
if (!scriptHashes.length) throw new Error('index.html has no inline script to hash for CSP');
const csp = [
  "default-src 'self'",
  `script-src 'self' ${scriptHashes.join(' ')} 'wasm-unsafe-eval' 'unsafe-eval' https://static.cloudflareinsights.com`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self' blob: data: ws: wss: https://cloudflareinsights.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

await fs.writeFile(path.join(D, '_headers'), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Content-Security-Policy: ${csp}
/data/*.gz
  Content-Type: application/octet-stream
  Cache-Control: public, max-age=86400
/assets/*
  Cache-Control: public, max-age=86400
/vendor/*
  Cache-Control: public, max-age=86400
`);
