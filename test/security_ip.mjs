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
// Wave 1 Security, Edge Rate Limiting, Anti-Bot MCP & IP Hardening verification suite (V1, V2, V5, V7).
// Run: node test/security_ip.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../server/worker.mjs';
import { setLang } from '../site/lib/lang.js';

const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
setLang('en');

let bad = 0;
const say = (ok, name, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(52)} ${detail}`);
};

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

const groundsJson = await fs.readFile(path.join(R, 'site', 'data', 'grounds.json'), 'utf8');
const duongNhuaMeta = await fs.readFile(path.join(R, 'site', 'data', 'duong-nhua.json'), 'utf8');
const go2Urdf = await fs.readFile(path.join(R, 'site', 'robots', 'go2', 'go2.urdf'), 'utf8');

const makeEnv = ({ secret = 's'.repeat(40), minReadMs = 5000, withLimiters = true, dlLimit = 10 } = {}) => ({
  PASS_SECRET: secret,
  MCP_MIN_READ_MS: minReadMs,
  ...(withLimiters ? {
    MCP_LIMITER: makeLimiter(60),
    PASS_LIMITER: makeLimiter(60),
    DOWNLOAD_LIMITER: makeLimiter(60),
    MCP_LINK_LIMITER: makeLimiter(dlLimit),
    CHECKUP_LIMITER: makeLimiter(30),
    TOKEN_LIMITER: makeLimiter(3)
  } : {}),
  ASSETS: {
    fetch: async u => {
      const p = new URL(String(u.url || u)).pathname;
      if (p === '/kit/serve_policy.py') return new Response('# serve_policy\n', { status: 200 });
      if (p === '/kit/weather_table.json') return new Response('{"why":{"choices":"secret"}}', { status: 200 });
      if (p === '/kit/real2dsim_sensors.py') return new Response('# sensors', { status: 200 });
      if (p === '/checkup_core.js') return new Response('export const LIMIT = {}', { status: 200 });
      if (p === '/data/grounds.json') return new Response(groundsJson, { status: 200, headers: { 'content-type': 'application/json' } });
      if (p === '/data/duong-nhua.json') return new Response(duongNhuaMeta, { status: 200, headers: { 'content-type': 'application/json' } });
      if (p === '/') return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      return new Response('', { status: 404 });
    }
  }
});

const defaultEnv = makeEnv();
const req = (pathname, opts = {}, envObj = defaultEnv, ip = '198.51.100.9') =>
  worker.fetch(new Request(`https://real2dsim.com${pathname}`, {
    ...opts,
    headers: { 'cf-connecting-ip': ip, ...(opts.headers || {}) }
  }), envObj);

// --- V1: /kit/* lockdown ---
for (const p of ['/kit/weather_table.json', '/kit/real2dsim_sensors.py', '/kit/real2dsim_weather.py', '/kit/real2dsim_env.py', '/kit/real2dsim_fast.py', '/KIT/weather_table.json', '/pack/duong-nhua.files', '/checkup_core.js']) {
  const r = await req(p);
  say(r.status === 404, `V1/V2 blocked: ${p}`, `HTTP ${r.status}`);
}
{
  const r = await req('/kit/serve_policy.py');
  say(r.status === 200 && /attachment/.test(r.headers.get('content-disposition') || '') && /text\/x-python/.test(r.headers.get('content-type') || ''),
    'V1 allowed L1 bridge: /kit/serve_policy.py', `HTTP ${r.status}`);
}

// --- V2: this repository has no map grading, the address answers like any unknown one ---
{
  const r = await req('/api/checkup/evaluate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  say(r.status === 404, 'V2 no map grading in this repository', `HTTP ${r.status}`);
}

// --- V5: MCP hardening & Anti-Bot download_ground ---
const mcp = (body, headers = {}, envObj = defaultEnv, ip = '198.51.100.9') => req('/mcp', {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
}, envObj, ip);

// 1. Batching blocked
{
  const r = await mcp([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', id: 2, method: 'ping' }]);
  const j = await r.json();
  say(r.status === 400 && j.error?.code === -32600, 'V5 MCP batching rejected', j.error?.message || '');
}

// 2. CORS wildcard gone
{
  const rBad = await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' });
  const rGood = await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://real2dsim.com' });
  say(rBad.headers.get('access-control-allow-origin') === null && rGood.headers.get('access-control-allow-origin') === 'https://real2dsim.com',
    'V5 MCP CORS locked to allowlist (no *)', `evil=${rBad.headers.get('access-control-allow-origin')}, ok=${rGood.headers.get('access-control-allow-origin')}`);
}

// 3. Edge rate limiter fail-closed (503) if binding missing
{
  const r = await mcp({ jsonrpc: '2.0', id: 1, method: 'ping' }, {}, makeEnv({ withLimiters: false }));
  say(r.status === 503, 'V5 missing edge rate limiter fails closed (503)', `HTTP ${r.status}`);
}

// 4. XXE DOCTYPE/ENTITY rejected early
{
  const xxe = '<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><robot name="x"><link name="base"/></robot>';
  const r = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'check_robot', arguments: { urdf: xxe } } });
  const j = await r.json();
  say(j.result?.isError === true && /DOCTYPE|ENTITY/i.test(j.result?.content?.[0]?.text || ''),
    'V7 MCP check_robot rejects DOCTYPE/ENTITY', j.result?.content?.[0]?.text || '');
}

// 5. Workspace path traversal rejected
{
  const r = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'check_robot', arguments: { urdf: go2Urdf, workspace_path: '../../etc/passwd' } } });
  const j = await r.json();
  say(j.result?.isError === true, 'V5 MCP workspace_path traversal blocked', j.result?.content?.[0]?.text || '');
}

// 6. check_robot hides raw internal heuristic robot_json (kp/kd/tau/guess)
{
  const r = await mcp({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'check_robot', arguments: { urdf: go2Urdf, workspace_path: 'robots/my_bot.urdf' } } });
  const j = await r.json();
  const out = JSON.parse(j.result.content[0].text);
  const txt = j.result.content[0].text;
  say(out.valid === true && out.kind === 'quad' && out.legs === 4 && !('robot_json' in out) && !txt.includes('"kp"') && !txt.includes('"guess"'),
    'V5 check_robot hides internal heuristic robot_json', `legs=${out.legs}, joints=${out.joint_count}`);
}

// 7. policy_format hides internal filenames / Python API / untested markers
{
  const r = await mcp({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'policy_format', arguments: {} } });
  const txt = (await r.json()).result.content[0].text;
  const leaked = ['real2dsim_env.py', 'serve_policy.py', 'Env(sensor', 'untested', 'torch.js'].filter(s => txt.includes(s));
  say(leaked.length === 0 && txt.includes('robot_policy_manifest/1') && txt.includes('rplidar_a1'),
    'V5 policy_format strips internal filenames/notes', leaked.join(', ') || 'clean');
}

// 8. Unknown tool does not echo attacker string
{
  const r = await mcp({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: '<script>probe</script>', arguments: {} } });
  const j = await r.json();
  say(j.error?.code === -32602 && !String(j.error?.message || '').includes('<script>'),
    'V5 unknown tool does not echo attacker input', j.error?.message || '');
}

// 9. Anti-bot download_ground checks: rules_token + min_read_delay + human fields + signed link + MCP_LINK_LIMITER
{
  const credit = `GrandTour (https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), arXiv:2602.18164, mission ${JSON.parse(duongNhuaMeta).mission}, real2Dsim, CC BY-SA 4.0`;
  const rr = await mcp({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'read_rules', arguments: {} } });
  const rulesObj = JSON.parse((await rr.json()).result.content[0].text);
  say(typeof rulesObj.rules_token === 'string' && rulesObj.rules_token.includes('.'), 'V5 read_rules issues signed rules_token');

  const baseArgs = {
    ground: 'duong-nhua',
    rules_code: rulesObj.rules_code,
    rules_token: rulesObj.rules_token,
    person_agreed: true,
    name: 'Nguyen Minh Khoa',
    school: 'HCMUT Robotics Lab',
    purpose: 'Evaluate legged locomotion controller stability on hillside asphalt slope',
    credit
  };

  // (a) Immediate bot call (< 5000 ms) rejected in English even when default module lang is 'vi'!
  setLang('vi');
  const fastBot = await mcp({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'download_ground', arguments: baseArgs } });
  const fastJ = await fastBot.json();
  setLang('en');
  say(fastJ.result?.isError === true && /read the rules/i.test(fastJ.result?.content?.[0]?.text || ''),
    'V5 fast bot download_ground (<5s) rejected (EN)');

  // (b) Missing / forged rules_token rejected!
  const envFastTest = makeEnv({ minReadMs: 0, dlLimit: 2 });
  const badTok = await mcp({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'download_ground', arguments: { ...baseArgs, rules_token: 'forged.token' } } }, {}, envFastTest);
  say((await badTok.json()).result?.isError === true, 'V5 forged rules_token rejected');

  // (c) Placeholder bot name/purpose rejected!
  const rr2 = await mcp({ jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'read_rules', arguments: {} } }, {}, envFastTest);
  const tok2 = JSON.parse((await rr2.json()).result.content[0].text).rules_token;
  const fakeUser = await mcp({ jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'download_ground', arguments: { ...baseArgs, rules_token: tok2, name: 'bot', purpose: 'aaaaaaaaaaaaaaaaaaaaaaaaaaa' } } }, {}, envFastTest);
  say((await fakeUser.json()).result?.isError === true, 'V5 placeholder bot name/purpose rejected');

  // (d) Valid download_ground succeeds, the link opens at the person's own address (an assistant in the cloud asked for it), a changed link does not, and MCP_LINK_LIMITER caps rapid retries
  const envOk = makeEnv({ minReadMs: 0, dlLimit: 2 });
  const rr3 = await mcp({ jsonrpc: '2.0', id: 15, method: 'tools/call', params: { name: 'read_rules', arguments: {} } }, {}, envOk, '198.51.100.55');
  const tok3 = JSON.parse((await rr3.json()).result.content[0].text).rules_token;
  const ok1 = await mcp({ jsonrpc: '2.0', id: 16, method: 'tools/call', params: { name: 'download_ground', arguments: { ...baseArgs, rules_token: tok3 } } }, {}, envOk, '198.51.100.55');
  const ok1J = await ok1.json();
  const link = !ok1J.result?.isError ? JSON.parse(ok1J.result.content[0].text).link : '';
  say(Boolean(link && link.includes('/api/download?pass=')), 'V5 valid download_ground issues a signed link');

  const uLink = new URL(link);
  const home = await req(uLink.pathname + uLink.search, {}, envOk, '198.51.100.77').catch(e => ({ status: `opened, then ${e.message}` }));
  say(home.status !== 403, 'V5 link from MCP is accepted at the address of the person', `HTTP ${home.status}`);
  const forged = await req(`${uLink.pathname}?pass=${uLink.searchParams.get('pass').slice(0, -4)}AAAA`, {}, envOk, '198.51.100.77');
  say(forged.status === 403, 'V5 changed link rejected (403)', `HTTP ${forged.status}`);
  const { rules_code, rules_token, person_agreed, ...form } = baseArgs, web = await req('/api/pass', { method: 'POST', body: JSON.stringify({ ...form, rules_code, person_agreed }) }, envOk, '198.51.100.55'), wj = await web.json(), wl = wj.link && new URL(wj.link);
  const stolen = wl ? await req(wl.pathname + wl.search, {}, envOk, '198.51.100.78') : { status: `no link: ${JSON.stringify(wj)}` };
  say(stolen.status === 403, 'V5 link from the page rejected at another address (403)', `HTTP ${stolen.status}`);

  await mcp({ jsonrpc: '2.0', id: 17, method: 'tools/call', params: { name: 'download_ground', arguments: { ...baseArgs, rules_token: tok3 } } }, {}, envOk, '198.51.100.55');
  const capped = await mcp({ jsonrpc: '2.0', id: 18, method: 'tools/call', params: { name: 'download_ground', arguments: { ...baseArgs, rules_token: tok3 } } }, {}, envOk, '198.51.100.55');
  say((await capped.json()).result?.isError === true, 'V5 MCP_LINK_LIMITER blocks repeated MCP downloads');
}

// --- V7: No secret var name on 500 & security headers on static fallback ---
{
  const r500 = await req('/api/pass', { method: 'POST', body: '{}' }, makeEnv({ secret: '' }));
  const t500 = await r500.text();
  say(r500.status === 500 && t500 === 'Service unavailable' && !t500.includes('PASS_SECRET'),
    'V7 missing PASS_SECRET returns generic 500', `${r500.status} "${t500}"`);

  const rRoot = await req('/');
  say(rRoot.status === 200 && rRoot.headers.get('x-frame-options') === 'DENY' && rRoot.headers.get('x-content-type-options') === 'nosniff',
    'V7 static ASSETS fallback carries sec() headers');
}

console.log(bad ? `${bad} FAILED` : 'all security & IP checks passed');
process.exit(bad ? 1 : 0);
