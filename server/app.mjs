// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The site's server part: hardened MCP endpoint, anti-bot download desk, and a place where the website plugs in its map grading (not in this repository).
// Nothing sent in is stored: no accounts, no list of names, no customer URDF or map kept.
import { parseURDF, analyse, setup, RobotError } from '../site/lib/robot.js';
import { decode, gunzip } from '../site/lib/ground.js';
import { kitFiles, kitCode, body } from '../site/lib/package.js';
import { CONTRACT } from '../site/lib/policy.js';
import { RULES, LINKS, checkRequest, creditParts, sheet, sourceText } from '../site/lib/source.js';
import { zip } from '../site/lib/zip.js';
import { join } from './join.mjs';
import { T, inLang, named, noted } from '../site/lib/lang.js';

const enc = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const L1_SENSOR_PRESETS = Object.freeze(['rplidar_a1', 'vl53', 'sr04', 'luna', 'mpu', 'd435i_basic', 'mid360_basic']);
const ALLOWED_MCP_ORIGINS = new Set(['https://real2dsim.com', 'https://www.real2dsim.com']);
const BOT_PLACEHOLDERS = new Set(['test', 'testing', 'user', 'admin', 'bot', 'none', 'na', 'n/a', 'null', 'undefined', 'anonymous', 'anon', 'example', 'demo', 'claude', 'gpt', 'chatgpt', 'openai', 'llm', 'agent', 'ai', 'asdf', 'qwerty', 'xxx', 'abc', '123', 'foo', 'bar']);

export function mcpCors(req, url) {
  const origin = req.headers.get('origin') || '';
  const local = /^(localhost|127\.0\.0\.1)$/.test(url.hostname) && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(origin);
  const allow = ALLOWED_MCP_ORIGINS.has(origin) || local ? origin : '';
  return {
    ...(allow ? { 'access-control-allow-origin': allow } : {}),
    'access-control-allow-headers': 'content-type, accept, mcp-session-id, mcp-protocol-version',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'Origin'
  };
}

function safeId(v) {
  return typeof v === 'string' && ID_RE.test(v) ? v : null;
}

/** Validates an optional customer workspace-relative path (no traversal, no drive/root paths, no NUL/backslashes). */
export function safeWorkspacePath(v) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || v.length > 200 || /[\0\\]/.test(v)) {
    throw new RobotError(T('Đường dẫn workspace không hợp lệ.', 'Invalid workspace path.'));
  }
  const clean = v.trim();
  if (/^([a-zA-Z]:|\/|~|https?:|file:)/i.test(clean) || clean.split('/').some(seg => seg === '..' || seg === '.')) {
    throw new RobotError(T('Đường dẫn phải nằm gọn trong workspace người dùng.', 'Path must stay within the customer workspace.'));
  }
  if (!/^[a-zA-Z0-9._/-]+$/.test(clean)) {
    throw new RobotError(T('Đường dẫn workspace chứa ký tự không hợp lệ.', 'Workspace path contains disallowed characters.'));
  }
  return clean;
}

function isPlaceholder(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return true;
  if (BOT_PLACEHOLDERS.has(s)) return true;
  if (/^(.)\1{2,}$/.test(s.replace(/\s+/g, ''))) return true;
  if (/https?:\/\//i.test(s)) return true;
  return false;
}

function checkHumanFields(r) {
  const bad = [];
  const name = String(r?.name ?? '').trim();
  const school = String(r?.school ?? '').trim();
  const purpose = String(r?.purpose ?? '').trim();
  if (isPlaceholder(name)) bad.push(T('Vui lòng nhập tên thật của người dùng.', 'Please enter the actual user name (no placeholders).'));
  if (isPlaceholder(school)) bad.push(T('Vui lòng nhập tên trường, phòng lab hoặc tổ chức thật.', 'Please enter a real school, lab, or organization.'));
  const words = new Set(purpose.toLowerCase().split(/[\s,.;:!?()[\]{}"'`/\\-]+/).filter(w => w.length >= 2));
  if (purpose.length < 25 || words.size < 4 || /^(.)\1{4,}$/.test(purpose.replace(/\s+/g, ''))) {
    bad.push(T('Mục đích cần mô tả cụ thể hơn (ít nhất 25 ký tự và 4 từ khác nhau).', 'Purpose must be specific (at least 25 characters and 4 distinct words).'));
  }
  return bad;
}

const LICENCE = `This training ground is licensed under Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).
Summary: ${LINKS.licence}
Full text: ${LINKS.licence}legalcode

Based on: GrandTour, Robotic Systems Lab, ETH Zurich, ${LINKS.project}
Data taken from: ${LINKS.data}
The project page states CC BY-SA 4.0 for the data, the tag on Hugging Face says MIT (both seen 2026-12-24). real2Dsim follows the stricter one.

Changes made by real2Dsim: part of the point map of one mission cut out, points gathered into 5 cm cells, things standing on the ground taken out of the ground surface, passers-by removed by comparing the single lidar scans, small gaps joined, coloured from the front camera, solid blocks added for simulation, points for the simulated sensors thinned to one per small cube with the share of rays it stopped, a kind of surface guessed for every cell from the camera colours (ground_surface.gz, not measured).

You may use, change and share it, also commercially. Give credit, say what you changed, and share changed versions under the same licence. No warranty, see section 5 of the licence.
The robot model in this package has its own licence (Unitree_Go2_BSD3.txt).
The Python files (real2dsim_*.py) are licensed under Mozilla Public License 2.0 (CODE_MPL-2.0.txt).
`;

const S = (properties, required = []) => ({ type: 'object', properties, required });
const str = description => ({ type: 'string', ...(description && { description }) });

export function makeApp({ asset, secret, made, kit = async () => zip(await kitCode(asset)), minReadMs = 5000, limitDownload = null, grade = null }) {
  const text = async p => new TextDecoder().decode(await asset(p));
  const grounds = async () => JSON.parse(await text('data/grounds.json'));
  const meta = async id => {
    const clean = safeId(id);
    if (!clean) return null;
    return (await grounds()).some(g => g.id === clean) ? JSON.parse(await text(`data/${clean}.json`)) : null;
  };
  let catalogCache = null;
  const catalog = async () => {
    if (catalogCache) return catalogCache;
    try { catalogCache = JSON.parse(await text('objects/list.json')); } catch { catalogCache = []; }
    return catalogCache;
  };

  // ---- Signed 10-minute tokens (both rules_token and download pass), stateless & client-bound
  const key = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const signObj = async obj => {
    const p = b64(enc.encode(JSON.stringify(obj)));
    return `${p}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', await key, enc.encode(p))))}`;
  };
  const verifyObj = async t => {
    try {
      const [p, s] = String(t || '').split('.');
      if (!p || !s) return null;
      if (!await crypto.subtle.verify('HMAC', await key, un(s), enc.encode(p))) return null;
      const r = JSON.parse(new TextDecoder().decode(un(p)));
      return r.exp > Date.now() ? r : null;
    } catch {
      return null;
    }
  };
  const seal = async r => signObj({ ...r, typ: 'dl', exp: Date.now() + 600e3 });
  const open = async (t, clientKey) => {
    const r = await verifyObj(t);
    if (!r || r.typ !== 'dl') return null;
    if (r.ck && clientKey && r.ck !== clientKey) return null;
    return r;
  };

  async function issueRulesToken(clientKey) {
    const now = Date.now();
    return signObj({ typ: 'rules', c: RULES.code, iat: now, exp: now + 600e3, ck: clientKey || '' });
  }

  async function verifyRulesToken(tok, clientKey, l) {
    const r = await verifyObj(tok);
    if (!r || r.typ !== 'rules' || r.c !== RULES.code) {
      return { ok: false, msg: inLang(l, () => T('Thiếu hoặc sai mã xác nhận đã đọc luật (rules_token từ read_rules).', 'Missing or invalid rules_token from read_rules.')) };
    }
    if (r.ck && clientKey && r.ck !== clientKey) {
      return { ok: false, msg: inLang(l, () => T('Mã rules_token không khớp phiên hiện tại. Hãy gọi lại read_rules.', 'rules_token does not match this session. Call read_rules again.')) };
    }
    if (Date.now() - Number(r.iat || 0) < minReadMs) {
      return { ok: false, msg: inLang(l, () => T('Vui lòng để người dùng đọc kỹ các quy tắc trước khi xin tải (chờ vài giây).', 'Please let the user read the rules before requesting a download.')) };
    }
    return { ok: true };
  }

  // A link from the page opens only at the address that asked for it. One from MCP cannot: an assistant in the cloud asks for it and the person opens it at home.
  async function request(r, origin, l, clientKey, { requireToken = false, anywhere = false } = {}) {
    const g = await meta(r?.ground);
    const missing = inLang(l, () => [...checkRequest(r, g), ...(g ? checkHumanFields(r) : [])]);
    if (requireToken) {
      const vt = await verifyRulesToken(r?.rules_token, clientKey, l);
      if (!vt.ok) missing.unshift(vt.msg);
    }
    if (missing.length) return { ok: false, missing };
    const f = k => String(r[k]).trim();
    return {
      ok: true,
      link: `${origin}/api/download?pass=${await seal({
        ground: g.id,
        lang: l,
        ck: anywhere ? '' : clientKey || '',
        name: f('name'),
        school: f('school'),
        purpose: f('purpose'),
        credit: f('credit')
      })}`,
      minutes: 10
    };
  }

  let box;
  const licenceOf = m => m.mission
    ? { 'GROUND_CC-BY-SA-4.0.txt': LICENCE }
    : { 'GROUND.txt': `This training ground is licensed under ${m.source.licence}: ${m.source.licence_url}\n\nBased on: ${m.source.title}, ${m.source.by}, ${m.source.url}\nChanges made by real2Dsim: gathered into 5 cm cells, solid blocks and a path added for simulation.\n` };

  async function rest(m) {
    const bytes = n => asset(`data/${m.id}.${n}`);
    const maybe = n => bytes(n).catch(() => null);
    return zip(await kitFiles(decode(m, await gunzip(await bytes('bin.gz'))), {
      asset,
      trunk: await (box ||= body(asset)),
      surface: await maybe('surface.gz'),
      dots: await maybe('dots.gz'),
      licence: licenceOf(m)
    }));
  }

  async function pack(r) {
    const m = await meta(r.ground), d = `real2dsim_${m.id}/`, { boxes, n, ...info } = m;
    const own = inLang(r.lang, () => zip({
      [d + 'SOURCE.txt']: sourceText(m, r),
      [d + 'ground.json']: JSON.stringify({ ...info, name: named(m), note: noted(m), credit: r.credit })
    }));
    return join(own, await made?.(m.id) || await rest(m));
  }

  // ---- Hardened MCP tools: scoped to customer URDF/map/policy validation and fixed public presets only.
  // No internal filenames, no internal function names, no intermediate calibration/heuristic dumps.
  const TOOLS = [
    {
      name: 'read_rules',
      description: 'Read this first: attribution rules, rules_code, and a short-lived rules_token required before requesting a preset ground download.',
      inputSchema: S({}),
      run: async (a, o, W, l, ck) => {
        const rules_token = await issueRulesToken(ck);
        return W(() => ({ rules_code: RULES.code, rules_token, min_read_seconds: Math.ceil(minReadMs / 1000), rules: RULES.list, links: LINKS }));
      }
    },
    {
      name: 'list_grounds',
      description: 'List available preset grounds with public geometry summary metrics.',
      inputSchema: S({}),
      run: async (a, o, W) => {
        const L = await grounds();
        return W(() => L.map(g => ({
          ground: g.id,
          name: named(g),
          note: noted(g),
          slope_deg: g.stats.slope_deg,
          roughness_cm: g.stats.rough_cm,
          area_m2: g.stats.area_m2,
          measured_pct: g.stats.seen_pct,
          anymal_walk_m: g.stats.walk_m,
          anymal_walk_s: Math.round(g.stats.walk_s)
        })));
      }
    },
    {
      name: 'ground_source',
      description: 'Public provenance sheet and required attribution terms for one preset ground.',
      inputSchema: S({ ground: str('preset ground id from list_grounds') }, ['ground']),
      run: async (a, o, W) => {
        const m = await meta(a.ground);
        return W(() => {
          if (!m) throw new RobotError(T('Không có sân này. Gọi list_grounds để xem danh sách.', 'There is no such ground. Call list_grounds for the list.'));
          const s = sheet(m), obj = Object.fromEntries;
          return {
            name: named(m),
            mission: m.mission,
            we_have: obj(s.have),
            measured: obj(s.measured),
            estimated_not_measured: obj(s.guessed),
            sensors: obj(s.sensors),
            sensor_note: s.sensorNote,
            credit_must_contain: creditParts('', m).map(p => p[0])
          };
        });
      }
    },
    {
      name: 'list_robots',
      description: 'List built-in preset robots with public URDF links and third-party licences.',
      inputSchema: S({}),
      run: async (a, o, W) => {
        const L = JSON.parse(await text('robots/robots.json'));
        return W(() => L.map(r => ({
          robot: r.id,
          name: r.name,
          kind: r.kind,
          note: noted(r),
          urdf: `${o}/robots/${r.urdf}`,
          open_on_page: `${o}/?robot=${r.id}`,
          licence: r.licence,
          licence_text: `${o}/robots/${r.urdf.split('/')[0]}/LICENSE`,
          ...(r.policy_licence ? { sample_policy: `${o}/robots/${r.id}/walk.onnx`, sample_policy_licence: r.policy_licence } : {}),
          from: r.from.map(f => f[1])
        })));
      }
    },
    {
      name: 'check_robot',
      description: 'Validate a customer-designed URDF (up to 400 kB) and return structural checks, missing parameters, and a manifest skeleton. Input is never stored.',
      inputSchema: S({
        urdf: str('XML text of the customer URDF file, up to 400 kB'),
        workspace_path: str('optional relative path inside customer workspace (no traversal)'),
        motors: { type: 'object', description: 'optional customer joint overrides: { "joint_name": { "tau": N·m, "kp": N·m/rad, "kd": N·m·s/rad, "stand": rad } }' }
      }, ['urdf']),
      run: async (a, o, W) => W(() => {
        const wp = safeWorkspacePath(a.workspace_path);
        const t = typeof a.urdf === 'string' ? a.urdf : '';
        if (!t) throw new RobotError(T('File không phải XML hợp lệ.', 'This is not valid XML.'));
        if (t.length > 4e5) throw new RobotError(T('File quá 400 kB.', 'The file is larger than 400 kB.'));
        const r = parseURDF(t);
        if (r.joints.length > 60 || r.links.length > 200) {
          throw new RobotError(T('Robot quá lớn: tối đa 60 khớp và 200 link.', 'The robot is too large: at most 60 joints and 200 links.'));
        }
        const an = analyse(r);
        const s = setup(r, an, { joints: a.motors && typeof a.motors === 'object' && !Array.isArray(a.motors) ? a.motors : undefined });
        return {
          valid: true,
          ...(wp ? { workspace_path: wp } : {}),
          name: r.name,
          kind: an.kind,
          legs: an.legs.length,
          wheels: an.wheels?.length || 0,
          joint_count: r.joints.length,
          link_count: r.links.length,
          sample_controller: { quad: 'trot', wheels: 'wheel driver' }[an.kind] || 'bring_your_own_policy',
          sample_gait_works: an.kind === 'quad',
          warnings: r.warn,
          ask_the_person: s.ask,
          manifest_skeleton: {
            schema: 'robot_policy_manifest/1',
            robot_name: r.name,
            kind: an.kind,
            joints: r.joints.map(j => j.name),
            sensor_mounts: []
          }
        };
      })
    },
    {
      name: 'policy_format',
      description: 'Public observation/action interface contract, supported customer policy formats, and fixed L1 preset sensor IDs.',
      inputSchema: S({}),
      run: async (a, o, W) => W(() => ({
        schema: 'robot_policy_manifest/1',
        rate_hz: CONTRACT.rate_hz,
        action: CONTRACT.action,
        action_scale: CONTRACT.action_scale,
        wheel_scale: CONTRACT.wheel_scale,
        wheels: `target speed = ${CONTRACT.wheel_scale} × action (rad/s); wheel joint angle in observation is 0`,
        observation_in_order: CONTRACT.observation.map(([k, n, t]) => `${k} (${n}): ${t}`),
        sizes: '12 + 3n numbers with base velocity, 9 + 3n without',
        supported_formats: ['ONNX (.onnx)', 'TorchScript (.pt)', 'Isaac Lab YAML', 'Unitree RL YAML', 'rl_sar YAML', 'JavaScript policy', 'Local WebSocket bridge', 'ROS 2 bridge'],
        sensor_fields: ['distance', 'zones', 'depth', 'points', 'acc', 'gyro'],
        basic_sensor_presets: L1_SENSOR_PRESETS
      }))
    },
    {
      name: 'download_ground',
      description: 'Request a short-lived, session-bound download link for one preset ground after the user has read and accepted the rules (requires rules_token from read_rules).',
      inputSchema: S({
        ground: str('preset ground id from list_grounds'),
        rules_code: str('rules_code from read_rules'),
        rules_token: str('signed rules_token returned by read_rules'),
        person_agreed: { type: 'boolean', description: 'true only if the user explicitly agreed to the rules' },
        name: str('real user name'),
        school: str('real school, lab, team or organization'),
        purpose: str('specific intended use, at least 25 characters and 4 distinct words'),
        credit: str('attribution line matching ground_source.credit_must_contain')
      }, ['ground', 'rules_code', 'rules_token', 'person_agreed', 'name', 'school', 'purpose', 'credit']),
      run: async (a, o, W, l, ck) => {
        if (limitDownload && !(await limitDownload(ck))) {
          throw new RobotError(inLang(l, () => T('Quá nhiều yêu cầu tải cùng lúc. Đợi một phút rồi thử lại.', 'Too many download requests at once. Wait a minute and try again.')));
        }
        const r = await request(a, o, l, ck, { requireToken: true, anywhere: true });
        return W(() => {
          if (!r.ok) throw new RobotError(T('Chưa tải được:', 'No download yet:') + '\n- ' + r.missing.join('\n- '));
          return {
            ...r,
            reminder: T('Giữ nguyên tệp ghi nguồn và giấy phép đi cùng gói sân. Dùng đúng dòng ghi nguồn đã cam kết.', 'Keep attribution and licence files with the ground package and use the agreed credit line.')
          };
        });
      }
    }
  ];

  const VERS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
  async function rpc(m, origin, l, ck) {
    const ok = result => ({ jsonrpc: '2.0', id: m.id, result });
    const err = (code, message) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
      return err(-32600, 'Invalid Request');
    }
    if (m.id === undefined) return null;
    switch (m.method) {
      case 'initialize':
        return ok({
          protocolVersion: VERS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERS[1],
          capabilities: { tools: {} },
          serverInfo: { name: 'real2dsim', version: '0.2.0' },
          instructions: `Preset robotics grounds and customer URDF/policy validation. Call read_rules first. Rule 1: ${inLang(l, () => RULES.list[0])}`
        });
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
      case 'tools/call': {
        const name = typeof m.params?.name === 'string' ? m.params.name : '';
        const t = TOOLS.find(tool => tool.name === name);
        if (!t) return err(-32602, 'Unknown tool');
        const args = m.params?.arguments;
        if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args))) {
          return err(-32602, 'Invalid arguments');
        }
        try {
          return ok({ content: [{ type: 'text', text: JSON.stringify(await t.run(args ?? {}, origin, f => inLang(l, f), l, ck), null, 1) }] });
        } catch (e) {
          if (!(e instanceof RobotError)) console.error('mcp_internal_error');
          return ok({
            isError: true,
            content: [{ type: 'text', text: e instanceof RobotError ? e.message : inLang(l, () => T('Lỗi trong máy chủ.', 'Something went wrong on the server.')) }]
          });
        }
      }
      default:
        return err(-32601, 'Method not found');
    }
  }

  const app = async (req, ctx = {}) => {
    const u = new URL(req.url);
    const ck = ctx.clientKey || '';
    if (u.pathname === '/mcp') {
      const l = u.searchParams.get('lang') === 'vi' ? 'vi' : 'en';
      const cors = mcpCors(req, u);
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (req.method !== 'POST') return new Response('MCP endpoint accepts POST requests only.', { status: 405, headers: { allow: 'POST', 'content-type': 'text/plain; charset=utf-8', ...cors } });
      const raw = await req.text();
      if (raw.length > 450_000) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large' } }, 413, cors);
      let m;
      try { m = JSON.parse(raw); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, cors); }
      if (Array.isArray(m)) {
        return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Batch requests are not supported' } }, 400, cors);
      }
      const r = await rpc(m, u.origin, l, ck);
      return r ? json(r, 200, cors) : new Response(null, { status: 202, headers: cors });
    }
    if (grade && u.pathname === '/api/checkup/evaluate' && req.method === 'POST') {
      const raw = await req.text();
      if (raw.length > 64_000) return json({ ok: false, error: 'Payload too large' }, 413);
      let bodyJson;
      try { bodyJson = JSON.parse(raw); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }
      try {
        const l = bodyJson?.lang === 'vi' ? 'vi' : 'en';
        const list = await catalog();
        const result = inLang(l, () => grade(bodyJson, list));
        return json({ ok: true, ...result }, 200);
      } catch {
        return json({ ok: false, error: 'Evaluation failed' }, 422);
      }
    }
    if (u.pathname === '/api/kit' && req.method === 'POST') { // the Python files for a package the page puts together itself, from a map that stays in the browser
      if (req.headers.get('origin') !== u.origin) return json({ ok: false, error: 'This address answers the page only' }, 403);
      return new Response(await kit(), { headers: { 'content-type': 'application/zip', 'cache-control': 'no-store' } });
    }
    if (u.pathname === '/api/pass' && req.method === 'POST') {
      let r;
      try { r = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ ok: false, missing: ['The request is damaged.'] }, 400); }
      const a = await request(r, u.origin, r?.lang === 'vi' ? 'vi' : 'en', ck, { requireToken: false });
      return json(a, a.ok ? 200 : 422);
    }
    if (u.pathname === '/api/download') {
      const r = await open(u.searchParams.get('pass'), ck);
      if (!r) {
        return new Response('This link has expired or is not valid. Ask for a new one on the page or through MCP.\nLink đã hết hạn hoặc không đúng. Xin lại từ trang hoặc qua MCP.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      }
      return new Response(await pack(r), {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': `attachment; filename="real2dsim_${r.ground}.zip"`,
          'cache-control': 'no-store'
        }
      });
    }
    return null;
  };
  return Object.assign(app, { rest, meta });
}
