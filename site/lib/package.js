// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The package for training in Python: a ground, the sample robot and the kit. The server makes it for the grounds of the site, the page makes the same one for a map of the visitor, without sending that map anywhere.
import { parseURDF, analyse, setup, readMesh } from './robot.js'; import { sceneXML, robotFile, hfieldFile } from './ground.js'; import { sensorText, mapSheet } from './source.js'; import { drawn, World } from './rays.js'; import { shapesOf } from './glb.js'; import { trunk } from './sensors.js'; import { writeDots } from './dots_write.js'; import { gzip } from './mapfile.js'; import { zip } from './zip.js'; import { inLang } from './lang.js';

/** Where the sensors sit on the sample robot, from its drawn shapes. asset(path) -> bytes of a public file. */
export async function body(asset) { const u = new TextDecoder().decode(await asset('robots/go2/go2.urdf')), M = {}; for (const f of new Set([...u.matchAll(/filename="([^"]+)"/g)].map(m => m[1].split('/').pop()))) M[f.toLowerCase()] = readMesh(f, await asset(`robots/go2/meshes/${f}`)); return trunk(parseURDF(u, M)).map(v => v.map(x => +x.toFixed(6))); }
const seen = g => { const b = new Uint8Array(Math.ceil(g.state.length / 8)); g.state.forEach((s, i) => { if (s) b[i >> 3] |= 1 << (i & 7); }); return b; }; // one bit per cell: is there ground at all
/** The objects of a visitor's map for the rays of the kit: their shapes as .stl, and objects.xml, which hangs them in the scene. Nothing in it can be touched: what stops the robot are the solid blocks in scene.xml. */
export function objects(w) {
  const r = v => +v.toFixed(5), files = {}, known = new Map(), asset = [], geom = [], C = 'contype="0" conaffinity="0" group="2" mass="0" rgba=".55 .6 .58 1"'; for (const { mesh: m, item: o, block: b } of w.things.list) {
    if (b) { geom.push(`<geom type="box" size="${r(b[2])} ${r(b[3])} ${r((b[5] - b[4]) / 2)}" pos="${r(b[0])} ${r(b[1])} ${r((b[5] + b[4]) / 2)}" euler="0 0 ${r(b[6] || 0)}" ${C}/>`); continue; }
    if (!known.has(m)) { const L = []; for (let s = 0; s < m.n; s += 150000) { const n = Math.min(150000, m.n - s), u = new Uint8Array(84 + 50 * n), v = new DataView(u.buffer), f = `objects/${known.size + 1}${s ? `_${s / 150000}` : ''}.stl`; v.setUint32(80, n, true); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) v.setFloat32(96 + 50 * i + 12 * c + 4 * a, m.tri[9 * (s + i) + a] + (c ? m.tri[9 * (s + i) + 3 * c + a] : 0), true); files[f] = u; L.push(f); } known.set(m, L); }
    for (const f of known.get(m)) { const n = `object${geom.length + 1}`; asset.push(`<mesh name="${n}" file="${f}" scale="${r(o[5])} ${r(o[6])} ${r(o[7])}" inertia="shell"/>`); geom.push(`<geom type="mesh" mesh="${n}" pos="${r(o[1])} ${r(o[2])} ${r(o[3])}" euler="0 0 ${r(o[4] * Math.PI / 180)}" ${C}/>`); }
  }
  return geom.length ? { ...files, 'objects.xml': `<mujocoinclude>\n  <!-- Objects of this map, for the simulated sensors and the viewer. The robot does not touch them: the solid blocks in scene.xml stop it. -->\n  <asset>\n    ${asset.join('\n    ')}\n  </asset>\n  <worldbody>\n    ${geom.join('\n    ')}\n  </worldbody>\n</mujocoinclude>\n` } : null;
}
const KIT = ['real2dsim_env.py', 'real2dsim_policy.py', 'serve_policy.py', 'real2dsim_sensors.py', 'real2dsim_fast.py', 'real2dsim_weather.py', 'weather_table.json', 'LICENSE'];
/** The Python files every package needs, by name. Nobody can train with half of them, so a missing one is an error and not a smaller package. asset(path) -> bytes. */
export async function kitCode(asset) {
  const code = {};
  for (const f of KIT) {
    code[f] = await asset(`kit/${f}`);
    if (f === 'weather_table.json') { const { why, ...table } = JSON.parse(new TextDecoder().decode(code[f])); code[f] = new TextEncoder().encode(JSON.stringify(table) + '\n'); }
  }
  return code;
}
/** o: { asset, code: see kitCode(), trunk, surface: ground_surface.gz or null, dots: sensor_points.gz or null, licence: { file name: text }, things: see objects() } */
export async function kitFiles(g, { asset, code, trunk, surface, dots, licence, things }) {
  const rob = parseURDF(new TextDecoder().decode(await asset('robots/go2/go2.urdf'))), an = analyse(rob), set = setup(rob, an), d = `real2dsim_${g.id}/`, kit = {};
  const { LICENSE, ...py } = code || await kitCode(asset);
  for (const [f, b] of Object.entries(py)) kit[d + f] = b;
  return { [d + 'scene.xml']: things ? sceneXML(g).replace('<include file="robot.xml"/>', '$&\n  <include file="objects.xml"/>') : sceneXML(g), ...Object.fromEntries(Object.entries(things || {}).map(([n, b]) => [d + n, b])), [d + 'ground.hf']: hfieldFile(g), [d + 'robot.xml']: robotFile(rob, an, set, g.cell), [d + 'robot.json']: JSON.stringify({ ...set, trunk, cell: g.cell }, null, 1), [d + 'ground_seen.bits']: seen(g), [d + 'sensor_points.gz']: dots || await writeDots(drawn(g)), [d + 'SENSORS.txt']: inLang('en', () => sensorText(g)), [d + 'SENSORS.vi.txt']: inLang('vi', () => sensorText(g)), ...kit, ...(surface ? { [d + 'ground_surface.gz']: surface } : {}), ...Object.fromEntries(Object.entries(licence).map(([n, t]) => [`${d}LICENSES/${n}`, t])), [d + 'LICENSES/CODE_MPL-2.0.txt']: LICENSE, [d + 'LICENSES/Unitree_Go2_BSD3.txt']: await asset('robots/go2/LICENSE') };
}
const left = ({ hide, g }) => { const D = drawn(g), at = [...hide.keys()].filter(i => !hide[i]); return at.length === D.n ? D : { ...D, n: at.length, p: Float32Array.from(at.flatMap(i => [D.p[3 * i], D.p[3 * i + 1], D.p[3 * i + 2]])), near: Uint8Array.from(at, i => D.near[i]) }; }; // the points no model stands in for
/** The package of a map that belongs to the visitor. files: the map package it came from, by name, with the models on it. code: see kitCode(). */
export async function ownKit(g, asset, files = null, code = null) {
  const own = files?.[`${g.id}.props.json`], props = own ? JSON.parse(new TextDecoder().decode(own)) : null, w = new World(g, null, props, props && shapesOf(props, i => files[`${props.models[i].id}.glb`])), things = objects(w), from = (props?.models || []).map(m => `  - ${m.name_en || m.name || m.id}: ${m.credit || 'source not given'}`).join('\n');
  const { z, state, scene, cls, known, boxes, n, ...info } = g, d = `real2dsim_${g.id}/`, list = l => inLang(l, () => { const s = mapSheet(g); return [...s.have, ...s.measured, ...s.guessed].map(([a, b]) => `  - ${a}: ${b}`).join('\n'); });
  return zip({ [d + 'SOURCE.txt']: `${g.name} (${g.id})\nA map that its owner brought to real2Dsim. It was put together in their browser and never sent to the site.\n\n${list('en')}\n\nBản đồ do người dùng tự đưa vào real2Dsim. Gói này được đóng ngay trong trình duyệt, trang không nhận map.\n\n${list('vi')}\n`, [d + 'ground.json']: JSON.stringify(info), ...await kitFiles(g, { asset, code, trunk: await body(asset), surface: g.known || g.all ? await gzip(cls) : null, dots: await writeDots(left(w)), things, licence: { ...(from ? { 'OBJECTS.txt': `The 3D models on this map, with the licence and maker each one came with:\n${from}\n` } : {}), 'GROUND.txt': 'This map belongs to the person who made it. real2Dsim claims no rights in it and gives none.\nMap này thuộc về người làm ra nó. real2Dsim không nhận và không cấp quyền gì đối với map.\n' } }) });
}
