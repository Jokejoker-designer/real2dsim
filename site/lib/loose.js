// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Things that lie about loosely: a robot can push, lift, stack and drop them. They come after the robot in the scene, so the robot keeps its places in qpos.
// The floor and the robot are filtered as in ground.js (floor 2/1, robot 1/0). A loose thing is 1/1: it meets the floor, the robot and the other loose things.
// A cardboard box (shape cube) is two boxes: one that never changes for the floor and the other things (5/4), and one that gives way (0/8), see carton.js. Bit 8 is the robot's, touch() gives it.
import { T } from './lang.js';
const clip = (v, a, b) => Math.max(a, Math.min(b, v)), r = v => +v.toFixed(5), f = a => a.map(r).join(' '), esc = s => String(s).replace(/[^\w.-]/g, '_'), col = c => `${f(c.map(v => v / 255))} 1`;
/** Contact settings of a ball that comes back with the share e of its speed, and is pressed against the floor for about 15 ms. */
export const rebound = (e = .5) => { const l = Math.log(clip(e, .05, .95)), z = -l / Math.hypot(Math.PI, l); return `${r(.015 / Math.PI / z)} ${r(z)}`; };
/** Boxes and balls. o: { name, shape: 'cube'|'ball', size, mass, mu, at: [x, y, z of its middle], paint: [r, g, b] or two of them for halves, yaw, and for a ball rolling: its rolling resistance, rebound: the share of its speed it keeps } */
export function looseXML(o) {
  const h = o.size / 2, q = o.yaw ? ` euler="0 0 ${r(o.yaw)}"` : '', solid = `mass="${r(o.mass)}" friction="${r(o.mu)} .005 ${o.shape === 'ball' ? r((o.rolling || 0) * h) : ".0001"}" condim="${o.shape === 'ball' ? 6 : 4}" solref="${o.shape === 'ball' ? rebound(o.rebound) : ".0085 1.15"}"${o.shape === 'ball' ? '' : ' solimp=".82 .96 .003 .5 2"'} priority="1" ${o.shape === 'cube' ? 'contype="5" conaffinity="4"' : 'contype="1" conaffinity="1"'} group="3"`, see = 'contype="0" conaffinity="0" mass="0" group="2"';
  const skin = o.shape === 'ball' ? `<geom type="sphere" size="${r(h)}" rgba="${col(o.paint)}" ${see}/>` : Array.isArray(o.paint[0]) ? [0, 1].map(i => `<geom type="box" size="${r(h / 2)} ${r(h)} ${r(h)}" pos="${r((i ? 1 : -1) * h / 2)} 0 0" rgba="${col(o.paint[i])}" ${see}/>`).join('') : `<geom type="box" size="${f([h, h, h])}" rgba="${col(o.paint)}" ${see}/>`;
  return `    <body name="${esc(o.name)}" pos="${f(o.at)}"${q}><freejoint/><geom type="${o.shape === 'ball' ? 'sphere' : 'box'}" size="${o.shape === 'ball' ? r(h) : f([h, h, h])}" ${solid}/>${o.shape === 'cube' ? `<geom name="${esc(o.name)}_wall" type="box" size="${f([h, h, h])}" ${solid.replace(/mass="[^"]*"/, 'mass="0"').replace('contype="5" conaffinity="4"', 'contype="0" conaffinity="8"')}/>` : ''}${skin}</body>`;
}
export const PACK = { files: 400, bytes: 60e6 };
/** A MuJoCo model of a thing, as a folder or an opened zip: [{ name, path, file }]. Gives { name, xml, files: { path: bytes } }. Its own floor and lamps stay out. */
export async function openPack(list) {
  const no = (vi, en) => { throw new Error(T(vi, en)); }, main = list.filter(o => /\.xml$/i.test(o.name)); let model = null, xml = ''; for (const o of main) { const t = await o.file.text(); if (/<mujoco[\s>]/.test(t) && (!model || /^model\.xml$/i.test(o.name))) { model = o; xml = t; } }
  if (!model) no('Trong gói không có file MuJoCo (.xml).', 'There is no MuJoCo file (.xml) in the pack.'); const root = model.path.slice(0, -model.name.length), files = {}; let n = 0;
  const want = new Set([...xml.matchAll(/\bfile\s*=\s*"([^"]+)"/g)].map(m => m[1].replace(/^\.\//, ''))), dir = (xml.match(/\bmeshdir\s*=\s*"([^"]*)"/) || xml.match(/\bassetdir\s*=\s*"([^"]*)"/) || [])[1] || '';
  if (want.size > PACK.files) no(`Gói có ${want.size} file, nhiều hơn mức ${PACK.files}.`, `The pack names ${want.size} files, more than ${PACK.files}.`); if (/<include\b/.test(xml)) no('File MuJoCo này gọi thêm file khác bằng include. Hãy gộp thành một file.', 'This MuJoCo file includes other files. Merge them into one.');
  for (const w of want) { const p = (dir ? `${dir.replace(/\/$/, '')}/` : '') + w; if (/(^|\/)\.\.(\/|$)|^[/\\]|:/.test(p)) no('Gói trỏ tới file nằm ngoài gói.', 'The pack points at a file outside itself.'); const o = list.find(o => o.path === root + p); if (!o) no(`Gói thiếu file ${w}.`, `The pack lacks the file ${w}.`); const b = new Uint8Array(await o.file.arrayBuffer()); if ((n += b.length) > PACK.bytes) no('Gói nặng quá 60 MB.', 'The pack is larger than 60 MB.'); files[p] = b; }
  xml = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<geom\b(?=[^>]*\btype\s*=\s*"plane")[^>]*?(\/>|>\s*<\/geom>)/g, '').replace(/<(light|camera)\b[^>]*?(\/>|>\s*<\/\1>)/g, '').replace(/<keyframe>[\s\S]*?<\/keyframe>/g, '');
  return { name: (xml.match(/<mujoco[^>]*\bmodel\s*=\s*"([^"]*)"/) || [])[1] || model.path.split('/').at(-2) || 'pack', xml, files };
}
/** Puts the packs into MuJoCo's own folder and gives the text that hangs them into the scene. packs: [{ pack, at: [x, y], yaw }] */
export function placePacks(mj, packs, w = '/w') {
  const dir = p => { let at = ''; for (const s of p.split('/').filter(Boolean)) { at += `/${s}`; try { mj.FS.mkdir(at); } catch { } } }; let asset = '', body = ''; packs.forEach(({ pack, at, yaw = 0 }, i) => { const d = `${w}/pack${i}`; dir(d); for (const [p, b] of Object.entries(pack.files)) { dir(`${d}/${p}`.replace(/\/[^/]*$/, '')); mj.FS.writeFile(`${d}/${p}`, b); } mj.FS.writeFile(`${d}/model.xml`, pack.xml); asset += `    <model name="pack${i}" file="pack${i}/model.xml"/>\n`; body += `    <frame pos="${r(at[0])} ${r(at[1])} ${r(at[2] ?? 0)}" euler="0 0 ${r(yaw)}"><attach model="pack${i}" prefix="pack${i}_"/></frame>\n`; }); return { asset, body };
}
/** Things out of a pack obey the same rules as the things of the field: their own friction counts, balls roll to a stop and bounce, and motors nobody steers give no force. first: the first actuator after the robot's. n: how many loose things the field has. */
export function calm(m, who, n, first, ball) {
  for (let g = 0; g < m.ngeom; g++) { const b = m.geom_bodyid[g], k = who.of[b]; if (!b || k === 0 || (k > 0 && k <= n) || !m.geom_contype[g]) continue; m.geom_priority[g] = Math.max(1, m.geom_priority[g]);
    if (k > 0 && m.geom_type[g] === 2) { m.geom_condim[g] = 6; const R = m.geom_size[3 * g]; if (m.geom_friction[3 * g + 2] < 1e-3 * R) m.geom_friction[3 * g + 2] = ball.rolling * R; if (Math.abs(m.geom_solref[2 * g] - .02) < 1e-9 && m.geom_solref[2 * g + 1] === 1) m.geom_solref.set(rebound(ball.rebound).split(' ').map(Number), 2 * g); } }
  const G = m.actuator_gainprm.length / m.nu, B = m.actuator_biasprm.length / m.nu; for (let a = first; a < m.nu; a++) { m.actuator_gainprm.fill(0, G * a, G * (a + 1)); m.actuator_biasprm.fill(0, B * a, B * (a + 1)); }
}
/** The robot feels the walls of a box that give way. Boxes: one number per loose thing, the wall a robot meets, or -1. */
export function touch(mj, m, robot, things) { for (let g = 0; g < m.ngeom; g++) if (robot.has(m.geom_bodyid[g]) && m.geom_contype[g]) { m.geom_contype[g] |= 8; m.body_contype[m.geom_bodyid[g]] |= 8; } return things.map(t => t.shape === 'cube' ? mj.mj_name2id(m, 5, `${esc(t.name)}_wall`) : -1); }
/** What there is to draw, read from the built model: { body, type, size, p, q, rgba, mesh }. from: the first body after the robot; the floor (geom 0) and the robot's own parts are left out. */
export function shapes(m, robot, mj = null) {
  const out = [], seen = new Map(); for (let g = 0; g < m.ngeom; g++) if (m.geom_group[g] !== 3) seen.set(m.geom_bodyid[g], 1);
  for (let g = 1; g < m.ngeom; g++) { const b = m.geom_bodyid[g]; if (robot.has(b) || (m.geom_group[g] === 3 && (seen.has(b) || !m.geom_contype[g]))) continue; const k = m.geom_matid[g], c = k >= 0 ? m.mat_rgba.slice(4 * k, 4 * k + 4) : m.geom_rgba.slice(4 * g, 4 * g + 4); if (c[3] < .05) continue;
    const o = { body: b, type: m.geom_type[g], size: Array.from(m.geom_size.slice(3 * g, 3 * g + 3)), p: Array.from(m.geom_pos.slice(3 * g, 3 * g + 3)), q: Array.from(m.geom_quat.slice(4 * g, 4 * g + 4)), rgba: Array.from(c), ...(mj?.mj_id2name ? { name: mj.mj_id2name(m, 5, g) || '', bname: b ? (mj.mj_id2name(m, 1, b) || '') : '' } : {}) }; if (o.type === 7) { const h = m.geom_dataid[g], v = m.mesh_vertadr[h], a = m.mesh_faceadr[h]; o.mesh = { id: h, v: Float32Array.from(m.mesh_vert.slice(3 * v, 3 * (v + m.mesh_vertnum[h]))), f: Uint32Array.from(m.mesh_face.slice(3 * a, 3 * (a + m.mesh_facenum[h]))) }; } out.push(o); }
  return out;
}
/** Which bodies hang on the robot, and which belong to each loose thing: the free joints in their order, the robot's first. */
export function whose(m) {
  const free = []; for (let j = 0; j < m.njnt; j++) if (m.jnt_type[j] === 0) free.push({ body: m.jnt_bodyid[j], q: m.jnt_qposadr[j], v: m.jnt_dofadr[j] }); const of = new Int16Array(m.nbody).fill(-1), top = free[0].body, robot = new Set();
  const at = new Map(free.map((o, i) => [o.body, i])); for (let b = 1; b < m.nbody; b++) { const own = at.get(b); of[b] = own ?? of[m.body_parentid[b]]; if (of[b] === 0) robot.add(b); } return { free, of, robot, top }; // of[body]: 0 the robot, k the k-th loose thing, -1 fixed to the ground
}
