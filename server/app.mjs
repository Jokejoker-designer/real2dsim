// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The site's small server part: the MCP door and the download desk. A plain fetch handler, so it runs in node here and later in a Cloudflare Worker.
// Nothing sent in is stored: no accounts, no list of names, no URDF kept.
import { parseURDF, analyse, setup, readMesh, RobotError } from '../site/lib/robot.js';
import { decode, sceneXML, robotFile, hfieldFile, gunzip } from '../site/lib/ground.js';
import { CONTRACT } from '../site/lib/policy.js';
import { RULES, LINKS, checkRequest, creditParts, sheet, sourceText, sensorText } from '../site/lib/source.js';
import { drawn } from '../site/lib/rays.js';
import { trunk } from '../site/lib/sensors.js';
import { writeDots } from '../site/lib/dots_write.js';
import { zip } from '../site/lib/zip.js';
import { join } from './join.mjs';
import { T, inLang, named, noted } from '../site/lib/lang.js';

const enc = new TextEncoder(), b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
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
const S = (properties, required = []) => ({ type: 'object', properties, required }), str = description => ({ type: 'string', ...(description && { description }) });

export function makeApp({ asset, secret, made }) { // asset(path) -> Uint8Array of a public file; made(ground) -> the unchanging part of a package, prepared by tools/build_site.mjs
  const text = async p => new TextDecoder().decode(await asset(p));
  const grounds = async () => JSON.parse(await text('data/grounds.json')), meta = async id => (await grounds()).some(g => g.id === id) ? JSON.parse(await text(`data/${id}.json`)) : null;

  // ---- links that live 10 minutes: the request itself, signed, so nothing has to be stored
  const key = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const seal = async r => { const p = b64(enc.encode(JSON.stringify({ ...r, exp: Date.now() + 600e3 }))); return `${p}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', await key, enc.encode(p))))}`; };
  const open = async t => { try { const [p, s] = String(t).split('.'); if (!await crypto.subtle.verify('HMAC', await key, un(s), enc.encode(p))) return null; const r = JSON.parse(new TextDecoder().decode(un(p))); return r.exp > Date.now() ? r : null; } catch { return null; } };
  async function request(r, origin, l) { const g = await meta(r?.ground), missing = inLang(l, () => checkRequest(r, g)); if (missing.length) return { ok: false, missing }; const f = k => String(r[k]).trim(); return { ok: true, link: `${origin}/api/download?pass=${await seal({ ground: g.id, lang: l, name: f('name'), school: f('school'), purpose: f('purpose'), credit: f('credit') })}`, minutes: 10 }; }

  let box; const body = () => box ||= (async () => { const u = await text('robots/go2/go2.urdf'), M = {}; for (const f of new Set([...u.matchAll(/filename="([^"]+)"/g)].map(m => m[1].split('/').pop()))) M[f.toLowerCase()] = readMesh(f, await asset(`robots/go2/meshes/${f}`)); return trunk(parseURDF(u, M)).map(v => v.map(x => +x.toFixed(6))); })(); // where the sensors sit, from the drawn shapes
  const seen = g => { const b = new Uint8Array(Math.ceil(g.state.length / 8)); g.state.forEach((s, i) => { if (s) b[i >> 3] |= 1 << (i & 7); }); return b; }; // one bit per cell: is there ground at all
  async function rest(m) { // all files of a package that do not depend on who asks
    const g = decode(m, await gunzip(await asset(`data/${m.id}.bin.gz`))), rob = parseURDF(await text('robots/go2/go2.urdf')), an = analyse(rob), set = setup(rob, an), d = `real2dsim_${m.id}/`;
    return zip({ [d + 'scene.xml']: sceneXML(g), [d + 'ground.hf']: hfieldFile(g), [d + 'robot.xml']: robotFile(rob, an, set), [d + 'robot.json']: JSON.stringify({ ...set, trunk: await body() }, null, 1), [d + 'ground_seen.bits']: seen(g), [d + 'sensor_points.gz']: await asset(`data/${m.id}.dots.gz`).catch(() => writeDots(drawn(g))), [d + 'SENSORS.txt']: inLang('en', () => sensorText(m)), [d + 'SENSORS.vi.txt']: inLang('vi', () => sensorText(m)), [d + 'real2dsim_env.py']: await asset('kit/real2dsim_env.py'), [d + 'real2dsim_policy.py']: await asset('kit/real2dsim_policy.py'), [d + 'serve_policy.py']: await asset('kit/serve_policy.py'), [d + 'real2dsim_sensors.py']: await asset('kit/real2dsim_sensors.py'), [d + 'real2dsim_fast.py']: await asset('kit/real2dsim_fast.py'), [d + 'real2dsim_weather.py']: await asset('kit/real2dsim_weather.py'), [d + 'weather_table.json']: await asset('kit/weather_table.json'), ...await asset(`data/${m.id}.surface.gz`).then(b => ({ [d + 'ground_surface.gz']: b }), () => ({})), [d + 'LICENSES/GROUND_CC-BY-SA-4.0.txt']: LICENCE, [d + 'LICENSES/CODE_MPL-2.0.txt']: await asset('kit/LICENSE'), [d + 'LICENSES/Unitree_Go2_BSD3.txt']: await asset('robots/go2/LICENSE') });
  }
  async function pack(r) { // the person's own two files first, then the rest
    const m = await meta(r.ground), d = `real2dsim_${m.id}/`, { boxes, n, ...info } = m;
    const own = inLang(r.lang, () => zip({ [d + 'SOURCE.txt']: sourceText(m, r), [d + 'ground.json']: JSON.stringify({ ...info, name: named(m), note: noted(m), credit: r.credit }) }));
    return join(own, await made?.(m.id) || await rest(m));
  }

  // ---- MCP. Answers are in English, or in Vietnamese at /mcp?lang=vi. W(f) runs f in that language and must not wait for anything.
  const TOOLS = [
    { name: 'read_rules', description: 'Read this FIRST. Rules of the site and the rules_code needed for downloads. Show the rules to the person you work for.', inputSchema: S({}), run: async (a, o, W) => W(() => ({ rules_code: RULES.code, rules: RULES.list, links: LINKS })) },
    { name: 'list_grounds', description: 'List the training grounds: real places measured by the lidar of an ANYmal robot (GrandTour dataset).', inputSchema: S({}), run: async (a, o, W) => { const L = await grounds(); return W(() => L.map(g => ({ ground: g.id, name: named(g), note: noted(g), slope_deg: g.stats.slope_deg, roughness_cm: g.stats.rough_cm, area_m2: g.stats.area_m2, measured_pct: g.stats.seen_pct, anymal_walk_m: g.stats.walk_m, anymal_walk_s: Math.round(g.stats.walk_s) }))); } },
    { name: 'ground_source', description: 'Full lidar sheet of one ground: what data exists, what is measured, what is only an estimate, and what the credit line must contain.', inputSchema: S({ ground: str() }, ['ground']), run: async (a, o, W) => { const m = await meta(a.ground); return W(() => { if (!m) throw new RobotError(T('Không có sân này. Gọi list_grounds để xem danh sách.', 'There is no such ground. Call list_grounds for the list.')); const s = sheet(m), o = Object.fromEntries; return { name: named(m), mission: m.mission, we_have: o(s.have), measured: o(s.measured), estimated_not_measured: o(s.guessed), sensors: o(s.sensors), sensor_note: s.sensorNote, credit_must_contain: creditParts('', m).map(p => p[0]) }; }); } },
    { name: 'list_robots', description: 'List the robots that come with the site (four legs, humanoids, four wheels): link to the URDF, source, licence, and whether a trained walking policy comes along.', inputSchema: S({}), run: async (a, o, W) => { const L = JSON.parse(await text('robots/robots.json')); return W(() => L.map(r => ({ robot: r.id, name: r.name, kind: r.kind, note: noted(r), urdf: `${o}/robots/${r.urdf}`, open_on_page: `${o}/?robot=${r.id}`, licence: r.licence, licence_text: `${o}/robots/${r.urdf.split('/')[0]}/LICENSE`, ...(r.policy_licence ? { sample_policy: `${o}/robots/${r.id}/walk.onnx`, sample_policy_licence: r.policy_licence } : {}), from: r.from.map(f => f[1]) }))); } },
    { name: 'check_robot', description: 'Give the text of a URDF file. Returns legs or wheels, standing pose and motor values (taken from the file or guessed), plus what to ask the maker of the robot. Save robot_json as robot.json and drop it on the page together with the URDF to correct the guesses. The file is not stored.', inputSchema: S({ urdf: str('text of the URDF file, up to 400 kB'), motors: { type: 'object', description: 'optional known values: { "joint name": { "tau": N·m, "kp": N·m/rad, "kd": N·m·s/rad, "stand": rad } }' } }, ['urdf']), run: async (a, o, W) => W(() => { const t = String(a.urdf || ''); if (t.length > 4e5) throw new RobotError(T('File quá 400 kB.', 'The file is larger than 400 kB.')); const r = parseURDF(t); if (r.joints.length > 60 || r.links.length > 200) throw new RobotError(T('Robot quá lớn: tối đa 60 khớp và 200 link.', 'The robot is too large: at most 60 joints and 200 links.')); const an = analyse(r), s = setup(r, an, { joints: a.motors && typeof a.motors === 'object' ? a.motors : undefined }); return { kind: an.kind, legs: an.legs.length, wheels: an.wheels?.length || 0, sample_controller: { quad: 'trot', wheels: 'wheel driver' }[an.kind] || 'none, bring a policy', sample_gait_works: an.kind === 'quad', warnings: r.warn, ask_the_person: s.ask, robot_json: s }; }) },
    { name: 'policy_format', description: 'What a walking policy receives and must return (the same on the page and in the Python kit), and which files of other training frameworks the page can read.', inputSchema: S({}), run: async (a, o, W) => W(() => ({ rate_hz: CONTRACT.rate_hz, action: CONTRACT.action, action_scale: CONTRACT.action_scale, wheels: `target speed = ${CONTRACT.wheel_scale} × action (rad/s), the wheel angle in the observation is always 0`, observation_in_order: CONTRACT.observation.map(([k, n, t]) => `${k} (${n}): ${t}`), sizes: '12 + 3n numbers with base velocity, 9 + 3n without', note: 'this is the plain layout, used by JavaScript code and by the Python kit when it gets no settings. Policies trained with other layouts: see files', python: 'python real2dsim_env.py --policy my.onnx --settings policy.json runs any policy the page understood; policy.json is saved on the page. MuJoCo 4.2 or newer, older versions push flat feet sideways on a height field', layers: 'on the page a guide in JavaScript can set the command (function guide(state, t)), a program on the same computer can be the policy (serve_policy.py in the package), and joints that the policy leaves alone can be moved by a second script', files: 'on the page: a network (.onnx, TorchScript .pt, or a checkpoint .pt of rsl_rl or skrl; rl_games and Stable-Baselines3 checkpoints are untested; fully connected, CNN, LSTM or GRU) together with the settings it was trained with: Isaac Lab env.yaml and agent.yaml, Unitree RL Lab deploy.yaml, unitree_rl_gym yaml, legged_gym config .py, rl_sar config.yaml and base.yaml, or policy.json (real2dsim-policy/1, which the page can save). Joint order, scales, history, rate, motor gains and standing pose come from those files. Without them the page tries the usual layouts on a flat floor and says that it guessed', javascript: 'function policy(obs, t) { /* obs: Float32Array, t: seconds */ return new Array(n).fill(0); }', simulated_sensors: 'optional third argument on the page: function policy(obs, t, sense); in the Python kit Env(sensor="vl53") and env.sense. Fields: distance, zones, depth, points, acc, gyro. obs never contains them. Ids: mid360 l2 xt32 vlp16 a1 d435i vl53 luna sr04 mpu' })) },
    { name: 'download_ground', description: 'Ask for the files of one ground (MuJoCo scene, height field, Python training kit with ten simulated sensors). Only for a person who has read the rules. Name, school, purpose and credit line must come from that person, never invented. Returns a link that lives 10 minutes.', inputSchema: S({ ground: str(), rules_code: str('from read_rules'), person_agreed: { type: 'boolean', description: 'true only if the person agreed to the rules' }, name: str(), school: str('school, class or group'), purpose: str('what the ground is for, at least 20 characters'), credit: str('the credit line the person will publish; see ground_source.credit_must_contain') }, ['ground', 'rules_code', 'person_agreed', 'name', 'school', 'purpose', 'credit']), run: async (a, o, W, l) => { const r = await request(a, o, l); return W(() => { if (!r.ok) throw new RobotError(T('Chưa tải được:', 'No download yet:') + '\n- ' + r.missing.join('\n- ')); return { ...r, reminder: T('Giữ SOURCE.txt và LICENSES đi cùng sân. Dùng đúng dòng ghi nguồn đã cam kết.', 'Keep SOURCE.txt and LICENSES with the ground. Use the credit line you agreed to.') }; }); } },
  ];
  const VERS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
  async function rpc(m, origin, l) {
    const ok = result => ({ jsonrpc: '2.0', id: m.id, result }), err = (code, message) => ({ jsonrpc: '2.0', id: m?.id ?? null, error: { code, message } });
    if (m?.jsonrpc !== '2.0' || typeof m.method !== 'string') return err(-32600, 'Invalid Request'); if (m.id === undefined) return null;
    switch (m.method) {
      case 'initialize': return ok({ protocolVersion: VERS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERS[1], capabilities: { tools: {} }, serverInfo: { name: 'real2dsim', version: '0.1.0' }, instructions: `Training grounds for legged robots, measured by lidar. Call read_rules first and show the rules to the person. Rule 1: ${inLang(l, () => RULES.list[0])}` });
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: TOOLS.map(({ run, ...t }) => t) });
      case 'tools/call': { const t = TOOLS.find(t => t.name === m.params?.name); if (!t) return err(-32602, `Unknown tool: ${m.params?.name}`); try { return ok({ content: [{ type: 'text', text: JSON.stringify(await t.run(m.params.arguments ?? {}, origin, f => inLang(l, f), l), null, 1) }] }); } catch (e) { if (!(e instanceof RobotError)) console.error(e); return ok({ isError: true, content: [{ type: 'text', text: e instanceof RobotError ? e.message : inLang(l, () => T('Lỗi trong máy chủ.', 'Something went wrong on the server.')) }] }); } }
      default: return err(-32601, `Method not found: ${m.method}`);
    }
  }

  const app = async req => { // null = not ours, serve a file
    const u = new URL(req.url);
    if (u.pathname === '/mcp') { const l = u.searchParams.get('lang') === 'vi' ? 'vi' : 'en';
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' }; if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors }); if (req.method !== 'POST') return new Response('This is an MCP address, send POST requests here.', { status: 405, headers: { allow: 'POST', 'content-type': 'text/plain; charset=utf-8', ...cors } });
      const t = await req.text(); if (t.length > 6e5) return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Too large' } }, 413, cors); let m; try { m = JSON.parse(t); } catch { return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400, cors); }
      const out = []; for (const x of Array.isArray(m) ? m.slice(0, 20) : [m]) { const r = await rpc(x, u.origin, l); if (r) out.push(r); } return out.length ? json(Array.isArray(m) ? out : out[0], 200, cors) : new Response(null, { status: 202, headers: cors });
    }
    if (u.pathname === '/api/pass' && req.method === 'POST') { let r; try { r = JSON.parse((await req.text()).slice(0, 8000)); } catch { return json({ ok: false, missing: ['The request is damaged.'] }, 400); } const a = await request(r, u.origin, r?.lang === 'vi' ? 'vi' : 'en'); return json(a, a.ok ? 200 : 422); }
    if (u.pathname === '/api/download') { const r = await open(u.searchParams.get('pass')); if (!r) return new Response('This link has expired or is not valid. Ask for a new one on the page or through MCP.\nLink đã hết hạn hoặc không đúng. Xin lại từ trang hoặc qua MCP.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } }); return new Response(await pack(r), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="real2dsim_${r.ground}.zip"`, 'cache-control': 'no-store' } }); }
    return null;
  };
  return Object.assign(app, { rest, meta });
}
