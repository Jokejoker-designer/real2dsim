// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// A ground as stored on the site, and the MuJoCo scene made from it.
import { robotXML, setup, analyse } from './robot.js'; import { obstacleXML, obstacleHeight } from './obstacles.js';
export async function gunzip(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export function decode(meta, u8) { // heights (mm), cell state (0 nothing known, 1 filled between measured cells, 2 measured), scenery points
  const { nx, ny, n } = meta, N = nx * ny, b = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); let o = 0; const z = Float32Array.from(new Int16Array(b, o, N), v => v / 1000); o += 2 * N; const state = new Uint8Array(b, o, N); o += N;
  const p = new Int16Array(b.slice(o, o + 6 * n)); o += 6 * n; const c = new Uint8Array(b, o, 3 * n); o += 3 * n; return { ...meta, z, state, scene: { n, p, c, cls: new Uint8Array(b, o, n) } };
}
const at = (g, x, y) => [(x - g.x0) / g.cell - .5, (y - g.y0) / g.cell - .5];
export function height(g, x, y) { const [u, v] = at(g, x, y), i = Math.min(g.nx - 2, Math.max(0, Math.floor(u))), j = Math.min(g.ny - 2, Math.max(0, Math.floor(v))), a = Math.min(1, Math.max(0, u - i)), b = Math.min(1, Math.max(0, v - j)), k = j * g.nx + i; return (g.z[k] * (1 - a) + g.z[k + 1] * a) * (1 - b) + (g.z[k + g.nx] * (1 - a) + g.z[k + g.nx + 1] * a) * b; }
export function surfaceHeight(g, x, y) { const h = height(g, x, y); return g.obstacles?.length ? obstacleHeight(g.obstacles, x, y, h) : h; }
export function stateAt(g, x, y) { const [u, v] = at(g, x, y), i = Math.round(u), j = Math.round(v); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? 0 : g.state[j * g.nx + i]; }
export function hfieldFile(g) { const u = new Uint8Array(8 + 4 * g.z.length), d = new DataView(u.buffer); d.setInt32(0, g.ny, true); d.setInt32(4, g.nx, true); new Float32Array(u.buffer, 8).set(g.z); return u; } // MuJoCo's own binary height field
/** Said in both files: robot.xml is also opened on its own, and without this MuJoCo takes the joint limits for degrees and refuses robots with a careless inertia. */
const COMPILER = `<compiler angle="radian" autolimits="true" balanceinertia="true" boundmass="1e-4" boundinertia="1e-7"/>`;
export function sceneXML(g, rob, an, set, o = {}) { // o: friction, pos, yaw, blocks, obstacles, cell: of the grid the robot really touches, when it is finer than the ground. extra: { asset, body, flag, tail }, more MuJoCo text, whose bodies come after the robot. A ground with flat is one plane instead of a grid
  let lo = 1e9, hi = -1e9; for (const v of g.z) { if (v < lo) lo = v; if (v > hi) hi = v; } const mu = o.friction ?? .8, C = 'contype="2" conaffinity="1"', r = v => +v.toFixed(4), E = o.extra || {}, X = rob ? robotXML(rob, an, set, o.pos, o.yaw, o.cell ?? g.cell) : { asset: '', body: '', actuator: '' }, O = o.obstacles === false ? { asset: '', body: '' } : obstacleXML(o.obstacles ?? g.obstacles, mu);
  const blocks = o.blocks === false ? '' : g.boxes.map(b => `    <geom type="box" size="${r(b[2])} ${r(b[3])} ${r((b[5] - b[4]) / 2)}" pos="${r(b[0])} ${r(b[1])} ${r((b[5] + b[4]) / 2)}"${b[6] ? ` euler="0 0 ${r(b[6])}"` : ''} friction="${mu} .01 .001" rgba=".6 .6 .6 .4" ${C}/>`).join('\n');
  return `<mujoco model="real2Dsim ${g.id}">
  <!-- ${(g.name_en ? `${g.name_en} (${g.name})` : g.name).replace(/--+/g, '-')}. ${g.own ? 'A map brought by its owner' : !g.mission ? `Ground: ${g.source.title}, ${g.source.by}, ${g.source.licence}`.replace(/--/g, '-') : `${/^video/.test(g.origin || g.stats?.origin || '') ? 'Ground rebuilt from video by the Real2Sim3D core. Video: GrandTour dataset, front camera of an ANYmal' : 'Ground measured by the lidar of an ANYmal: GrandTour dataset'}, mission ${g.mission}`}. See SOURCE.txt. Friction is an estimate, not a measurement. -->
${rob ? "" : `  <include file="robot.xml"/>\n`}  ${COMPILER}
  <option timestep="0.002" cone="elliptic" impratio="10" integrator="implicitfast"${E.flag ? `>${E.flag}</option>` : (o.cell ?? g.cell) < .04 ? '><flag multiccd="disable"/></option>' : '/>'}
  <visual><headlight ambient=".4 .4 .4"/><map zfar="200"/></visual>
  <asset>
    ${g.flat ? '' : `<hfield name="ground" file="ground.hf" size="${r((g.nx - 1) * g.cell / 2)} ${r((g.ny - 1) * g.cell / 2)} ${r(Math.max(hi - lo, .001))} 1"/>`}${O.asset ? `\n${O.asset}` : ''}
    ${X.asset}${E.asset ? `\n${E.asset}` : ''}
  </asset>
  <worldbody>
    <light pos="0 0 20" dir="0 0 -1" directional="true"/>
    <geom name="ground" ${g.flat ? `type="plane" size="${r(g.nx * g.cell / 2)} ${r(g.ny * g.cell / 2)} .1"` : 'type="hfield" hfield="ground"'} pos="${r(g.x0 + g.nx * g.cell / 2)} ${r(g.y0 + g.ny * g.cell / 2)} ${r(lo)}" friction="${mu} .01 .001" condim="3" ${C}/>
${blocks}${O.body ? `\n${O.body}` : ''}
${X.body}${E.body ? `\n${E.body}` : ''}
  </worldbody>
${rob ? `  <actuator>\n${X.actuator}\n  </actuator>\n` : ''}${E.tail || ''}</mujoco>
`;
}
export function robotFile(rob, an, set, cell) { const X = robotXML(rob, an, set, [0, 0, set.height + .5], 0, cell); return `<mujoco>\n  <!-- ${rob.name.replace(/--/g, '')}: made from the URDF by real2Dsim. In robot.json, values marked "guess" are guesses. -->\n  ${COMPILER}\n  <asset>\n    ${X.asset}\n  </asset>\n  <worldbody>\n${X.body}\n  </worldbody>\n  <actuator>\n${X.actuator}\n  </actuator>\n</mujoco>\n`; }
