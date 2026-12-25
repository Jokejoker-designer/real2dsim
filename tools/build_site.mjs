// Writes dist/, the folder that goes online: the page, the kit, and the prepared part of every package.   node tools/build_site.mjs
import fs from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { makeApp } from '../server/app.mjs'; import { split } from '../server/join.mjs';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(R, 'dist'); await fs.rm(D, { recursive: true, force: true });
await fs.cp(path.join(R, 'site'), D, { recursive: true }); await fs.cp(path.join(R, 'kit'), path.join(D, 'kit'), { recursive: true, filter: f => !f.includes('__pycache__') }); await fs.mkdir(path.join(D, 'pack'));
const app = makeApp({ secret: 'x', asset: async p => new Uint8Array(await fs.readFile(path.join(D, p))) });
for (const { id } of JSON.parse(await fs.readFile(path.join(D, 'data/grounds.json')))) { const { body, dir, size } = split(await app.rest(await app.meta(id))); await fs.writeFile(path.join(D, `pack/${id}.files`), body); await fs.writeFile(path.join(D, `pack/${id}.list`), dir); await fs.writeFile(path.join(D, `pack/${id}.size`), String(size)); console.log(id, (size / 1e6).toFixed(1), 'MB'); }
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
