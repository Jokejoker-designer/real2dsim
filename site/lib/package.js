// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The package for training in Python: a ground, the sample robot and the kit. The server makes it for the grounds of the site, the page makes the same one for a map of the visitor, without sending that map anywhere.
import { parseURDF, analyse, setup, readMesh } from './robot.js'; import { sceneXML, robotFile, hfieldFile } from './ground.js'; import { sensorText, mapSheet } from './source.js'; import { drawn } from './rays.js'; import { trunk } from './sensors.js'; import { writeDots } from './dots_write.js'; import { gzip } from './mapfile.js'; import { zip } from './zip.js'; import { inLang } from './lang.js';

/** Where the sensors sit on the sample robot, from its drawn shapes. asset(path) -> bytes of a public file. */
export async function body(asset) { const u = new TextDecoder().decode(await asset('robots/go2/go2.urdf')), M = {}; for (const f of new Set([...u.matchAll(/filename="([^"]+)"/g)].map(m => m[1].split('/').pop()))) M[f.toLowerCase()] = readMesh(f, await asset(`robots/go2/meshes/${f}`)); return trunk(parseURDF(u, M)).map(v => v.map(x => +x.toFixed(6))); }
const seen = g => { const b = new Uint8Array(Math.ceil(g.state.length / 8)); g.state.forEach((s, i) => { if (s) b[i >> 3] |= 1 << (i & 7); }); return b; }; // one bit per cell: is there ground at all
/** o: { asset, trunk, surface: ground_surface.gz or null, dots: sensor_points.gz or null, licence: { file name: text } } */
export async function kitFiles(g, { asset, trunk, surface, dots, licence }) {
  const rob = parseURDF(new TextDecoder().decode(await asset('robots/go2/go2.urdf'))), an = analyse(rob), set = setup(rob, an), d = `real2dsim_${g.id}/`, kit = {}; for (const f of ['real2dsim_env.py', 'real2dsim_policy.py', 'serve_policy.py', 'real2dsim_sensors.py', 'real2dsim_fast.py', 'real2dsim_weather.py', 'weather_table.json']) kit[d + f] = await asset(`kit/${f}`);
  return { [d + 'scene.xml']: sceneXML(g), [d + 'ground.hf']: hfieldFile(g), [d + 'robot.xml']: robotFile(rob, an, set), [d + 'robot.json']: JSON.stringify({ ...set, trunk }, null, 1), [d + 'ground_seen.bits']: seen(g), [d + 'sensor_points.gz']: dots || await writeDots(drawn(g)), [d + 'SENSORS.txt']: inLang('en', () => sensorText(g)), [d + 'SENSORS.vi.txt']: inLang('vi', () => sensorText(g)), ...kit, ...(surface ? { [d + 'ground_surface.gz']: surface } : {}), ...Object.fromEntries(Object.entries(licence).map(([n, t]) => [`${d}LICENSES/${n}`, t])), [d + 'LICENSES/CODE_MPL-2.0.txt']: await asset('kit/LICENSE'), [d + 'LICENSES/Unitree_Go2_BSD3.txt']: await asset('robots/go2/LICENSE') };
}
/** The package of a map that belongs to the visitor. */
export async function ownKit(g, asset) {
  const { z, state, scene, cls, known, boxes, n, ...info } = g, d = `real2dsim_${g.id}/`, list = l => inLang(l, () => { const s = mapSheet(g); return [...s.have, ...s.measured, ...s.guessed].map(([a, b]) => `  - ${a}: ${b}`).join('\n'); });
  return zip({ [d + 'SOURCE.txt']: `${g.name} (${g.id})\nA map that its owner brought to real2Dsim. It was put together in their browser and never sent to the site.\n\n${list('en')}\n\nBản đồ do người dùng tự đưa vào real2Dsim. Gói này được đóng ngay trong trình duyệt, trang không nhận map.\n\n${list('vi')}\n`, [d + 'ground.json']: JSON.stringify(info), ...await kitFiles(g, { asset, trunk: await body(asset), surface: g.known || g.all ? await gzip(cls) : null, dots: null, licence: { 'GROUND.txt': 'This map belongs to the person who made it. real2Dsim claims no rights in it and gives none.\nMap này thuộc về người làm ra nó. real2Dsim không nhận và không cấp quyền gì đối với map.\n' } }) });
}
