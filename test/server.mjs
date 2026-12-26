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

// The server part as Cloudflare runs it, with mock edge Rate Limiting bindings, in-memory ASSETS, and zip limits.   node test/server.mjs
import fs from 'node:fs';
import worker from '../server/worker.mjs';
import { kitCode } from '../site/lib/package.js';
import { zip, unzip } from '../site/lib/zip.js';
import { setLang } from '../site/lib/lang.js';

let bad = 0;
const say = (ok, name, text = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(48)} ${text}`); };
setLang('en');

const PY = ['real2dsim_env.py', 'real2dsim_policy.py', 'serve_policy.py', 'real2dsim_sensors.py', 'real2dsim_fast.py', 'real2dsim_weather.py', 'weather_table.json'];
const KIT = zip(await kitCode(async p => new Uint8Array(fs.readFileSync(new URL(`../${p}`, import.meta.url)))));
function makeLimiter(max) {
  const counts = new Map();
  return {
    async limit({ key }) {
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      return { success: n <= max };
    }
  };
}

const film = Uint8Array.from({ length: 6e6 }, (_, i) => i * 7 % 251);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const limiters = {
  MCP_LIMITER: makeLimiter(60),
  PASS_LIMITER: makeLimiter(60),
  DOWNLOAD_LIMITER: makeLimiter(60),
  CHECKUP_LIMITER: makeLimiter(30),
  TOKEN_LIMITER: makeLimiter(3),
  MCP_LINK_LIMITER: makeLimiter(10)
};

const env = tell => ({
  PASS_SECRET: 'x'.repeat(40),
  ...limiters,
  ASSETS: {
    fetch: async u => {
      const s = String(u.url || u);
      if (s.includes('/media/')) {
        return new Response(new Blob([film]).stream(), {
          headers: { 'content-type': 'video/mp4', ...(tell && { 'content-length': String(film.length) }) }
        });
      }
      if (s.endsWith('/pack/kit.zip')) return new Response(KIT);
      if (s.endsWith('/kit/serve_policy.py')) return new Response('# bridge\n', { status: 200 });
      return new Response('[]', { status: 200 });
    }
  }
});
const ask = (path, { ip = '203.0.113.1', tell = true, ...o } = {}) =>
  worker.fetch(new Request(`https://real2dsim.com${path}`, { ...o, headers: { ...o.headers, 'cf-connecting-ip': ip } }), env(tell));

for (const tell of [true, false]) {
  const get = async range => {
    const r = await ask('/media/a.mp4', { tell, headers: { range } });
    return { s: r.status, range: r.headers.get('content-range'), length: +r.headers.get('content-length'), b: new Uint8Array(await r.arrayBuffer()) };
  };
  const t = tell ? 'streamed' : 'length unknown';
  for (const [name, range, a, z] of [
    ['first two bytes', 'bytes=0-1', 0, 1],
    ['the whole film, as Safari asks', `bytes=0-${film.length - 1}`, 0, film.length - 1],
    ['open end', 'bytes=0-', 0, film.length - 1],
    ['a piece in the middle', 'bytes=3000000-3999999', 3e6, 3999999],
    ['past the end', 'bytes=5999990-9000000', 5999990, film.length - 1]
  ]) {
    const q = await get(range);
    say(q.s === 206 && q.length === z - a + 1 && q.range === `bytes ${a}-${z}/${film.length}` && same(q.b, film.subarray(a, z + 1)), `film, ${name}`, `${q.b.length} bytes, ${t}`);
  }
  const q = await get('bytes=7000000-');
  say(q.s === 416, 'film, start behind the end', `${q.s}, ${t}`);
}

const many = async (n, path, o) => {
  const c = {};
  for (let i = 0; i < n; i++) {
    const { status } = await ask(path, typeof o === 'function' ? o(i) : o);
    c[status] = (c[status] || 0) + 1;
  }
  return c;
};
const post = body => ({ method: 'POST', body: JSON.stringify(body) });

let c = await many(40, '/api/pass', { ...post({}), ip: '203.0.113.2' });
say(!c[429], 'a class of 40 asks for links from one address', JSON.stringify(c));
c = await many(30, '/api/pass', { ...post({}), ip: '203.0.113.2' });
say(c[429] === 10, 'link number 61 within a minute is refused', JSON.stringify(c));
c = await many(40, '/api/download?pass=', { ip: '203.0.113.2' });
say(!c[429], 'and the same class downloads', JSON.stringify(c));
c = await many(1, '/api/pass', { ...post({}), ip: '203.0.113.3' });
say(!c[429], 'another address is not touched');
c = await many(70, '/mcp', { ...post({ jsonrpc: '2.0', id: 1, method: 'ping' }), ip: '203.0.113.4' });
say(c[200] === 60 && c[429] === 10, 'edge MCP_LIMITER enforces 60 calls/min', JSON.stringify(c));
for (const [name, b] of [['PASS_LIMITER', 60], ['DOWNLOAD_LIMITER', 60], ['MCP_LIMITER', 60], ['MCP_LINK_LIMITER', 10], ['TOKEN_LIMITER', 3], ['CHECKUP_LIMITER', 30]]) say(new RegExp(`"${name}"[^}]*"limit": ${b},`).test(fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')), `${name} is ${b} in wrangler.jsonc too`);
c = await many(5, '/api/download?pass=abc.def', i => ({ ip: `203.0.113.${20 + i}` }));
say(c[403] === 3 && c[429] === 2, 'edge TOKEN_LIMITER enforces 3 hits/token', JSON.stringify(c));
{
  const r = await ask('/api/download?pass=abc.def', { ip: '203.0.113.99' }), t = await r.text();
  say(/Ask for a new one/.test(t) && /Xin lại/.test(t), 'refused in both languages');
  say(r.headers.get('x-frame-options') === 'DENY' && r.headers.get('x-content-type-options') === 'nosniff', 'answers carry the safety headers');
}

// The Python files for a visitor's own map: the page gets all of them, other sites and plain links get none.
{
  const page = { method: 'POST', headers: { origin: 'https://real2dsim.com' }, ip: '203.0.113.50' }, r = await ask('/api/kit', page), k = r.ok ? await unzip(new Uint8Array(await r.arrayBuffer())) : {};
  say(PY.every(f => k[f]?.length > 200) && k.LICENSE?.length > 1000, 'the page gets every Python file', `${r.status}, ${Object.keys(k).length} files`);
  say(!('why' in JSON.parse(new TextDecoder().decode(k['weather_table.json'] || new TextEncoder().encode('{"why":1}')))), 'without the notes of the weather table');
  const other = await ask('/api/kit', { ...page, headers: { origin: 'https://example.com' } }), none = await ask('/api/kit', { ...page, headers: {} }), link = await ask('/api/kit', { ip: '203.0.113.50' });
  say(other.status === 403 && none.status === 403 && !link.headers.get('content-type')?.includes('zip'), 'another site, a script and a plain link do not', `${other.status} ${none.status} ${link.status}`);
  let text = ''; try { await kitCode(async p => { if (p === 'kit/real2dsim_env.py') throw new Error('404 for real2dsim_env.py'); return new TextEncoder().encode('{}'); }); } catch (e) { text = e.message; }
  say(/real2dsim_env/.test(text), 'a missing Python file is an error, not a smaller package', text);
}

const files = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`robot/meshes/${i}.stl`, 'x']));
const why = async z => { try { return await unzip(z) && 'opened'; } catch (e) { return e.message; } };
say(Object.keys(await unzip(zip(files(1200)))).length === 1200, 'zip with 1200 files');
let t = await why(zip(files(5001)));
say(/5001 files.*at most 5000/.test(t), 'zip with 5001 files', t);
{
  const z = zip({ a: 'x' }), v = new DataView(z.buffer), at = v.getUint32(z.length - 6, true);
  v.setUint32(at + 24, 200 * 1024 * 1024, true);
  t = await why(z);
  say(/more than the page can open/.test(t), 'zip with a file of 200 MB', t);
}
{
  const raw = new Uint8Array(await new Response(new Blob([new Uint8Array(129 * 1024 * 1024)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  const z = zip({ a: raw }), v = new DataView(z.buffer), at = v.getUint32(z.length - 6, true);
  v.setUint16(at + 10, 8, true);
  t = await why(z);
  say(/more than the page can open/.test(t), 'zip that hides its real size', `${(z.length / 1e3).toFixed(0)} kB in, ${t}`);
}
say(await why(zip({ 'a/../../b': 'x' })) === null, 'zip with a path that climbs out');
say(await why(zip({ a: 'x' }).slice(0, -30)) === null, 'cut zip');
{
  const z = await unzip(zip({ __proto__x: '1', constructor: 'y' }));
  say(z.constructor.length === 1 && z.toString === undefined, 'a file named like a part of every object');
}
console.log(bad ? `${bad} FAILED` : 'all as they should be');
process.exit(bad ? 1 : 0);
