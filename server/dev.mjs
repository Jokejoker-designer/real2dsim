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

// Local server for trying the site: files + MCP + downloads, on this computer only.   node server/dev.mjs   (SITE_DIR=dist: the built site)
import http from 'node:http'; import fs from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { randomBytes } from 'node:crypto'; import { makeApp } from './app.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SITE = path.join(ROOT, process.env.SITE_DIR || 'site'), PORT = +process.env.PORT || 8120;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', wasm: 'application/wasm', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp', mp4: 'video/mp4', glb: 'model/gltf-binary', urdf: 'application/xml; charset=utf-8', txt: 'text/plain; charset=utf-8' };
const { grade } = await import('../.build/grade.mjs').catch(() => ({})); // only where the website is built
const app = makeApp({ grade, secret: randomBytes(32).toString('hex'), asset: async p => new Uint8Array(await (p.startsWith('kit/') ? fs.readFile(path.join(ROOT, p)) : fs.readFile(path.join(SITE, p)))) });
http.createServer(async (q, s) => {
  const end = (code, type, body) => { s.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache' }); s.end(body); };
  try {
    const host = (q.headers.host || '').split(':')[0], from = q.headers.origin; if (!['localhost', '127.0.0.1'].includes(host) || (from && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(from))) return end(403, TYPES.txt, '');
    const B = []; let n = 0; for await (const c of q) { n += c.length; if (n > 1e6) return end(413, TYPES.txt, ''); B.push(c); }
    const url = `http://${q.headers.host}${q.url}`, r = await app(new Request(url, { method: q.method, headers: q.headers, body: B.length ? Buffer.concat(B) : undefined })); if (r) { s.writeHead(r.status, Object.fromEntries(r.headers)); return s.end(Buffer.from(await r.arrayBuffer())); }
    const at = decodeURIComponent(new URL(url).pathname);
    if (at.toLowerCase().startsWith('/kit/') && at !== '/kit/serve_policy.py') return end(404, TYPES.txt, 'No such page.');
    if (at.toLowerCase().startsWith('/pack/') || at.toLowerCase() === '/checkup_core.js') return end(404, TYPES.txt, 'No such page.');
    const base = at === '/kit/serve_policy.py' ? path.join(ROOT, 'kit') : SITE; let f = path.normalize(path.join(base, base === SITE ? at : at.slice(4))); if (f !== base && !f.startsWith(base + path.sep)) return end(403, TYPES.txt, ''); if ((await fs.stat(f).catch(() => null))?.isDirectory()) f = path.join(f, 'index.html');
    const d = await fs.readFile(f).catch(() => null); return d ? end(200, TYPES[f.split('.').pop()] || 'application/octet-stream', d) : end(404, TYPES.txt, 'No such page.');
  } catch (e) { console.error(e); end(500, TYPES.txt, 'Server error.'); }
}).listen(PORT, '127.0.0.1', () => console.log(`real2Dsim: http://localhost:${PORT}  MCP: http://localhost:${PORT}/mcp`));
