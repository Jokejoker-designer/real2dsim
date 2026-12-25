// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What a test found, written down for programs other than this page: plain CSV and JSON, the scene for official MuJoCo, and a short Python program that does the run again without this code.
import { zip } from './zip.js';

const text = t => [t.names.join(), ...t.rows.map(r => r.join())].join('\n') + '\n'; // numbers as JavaScript writes them: every digit, so that they read back as the same number
/** The answer without the films: only what was asked, counted and decided. */
export const plainer = (v, more = {}) => JSON.parse(JSON.stringify({ ...v, ...more }, (k, q) => k === 'show' || k === 'busy' ? undefined : ArrayBuffer.isView(q) ? Array.from(/** @type {any} */ (q)) : q));
/** Every run that was made, one line each. */
function runs(v) {
  if (v.senses) return { names: ['covered', 'fell', 'runs', 'share_of_distance', 'p', 'result'], rows: [['nothing', v.base?.fell, v.base?.n, 1, '', ''], ...v.senses.map(o => [o.key, o.fell, o.runs, o.way ?? '', o.p ?? '', o.is ?? ''])] };
  const L = (name, q) => (q?.runs || []).map(r => [name, r.shake, r.fell ? 1 : 0, r.t, r.end, r.slip, r.full]); return { names: ['taken_out', 'difference', 'fell', 'end_s', 'end', 'share_sliding', 'share_at_torque_limit'], rows: [...L('nothing', v.base), ...L('nothing_from_standing', v.control), ...[...v.tests, ...v.parts, v.all, v.best, ...v.cures].filter(Boolean).flatMap(t => L(t.id, t))] };
}
function films(v, n) { const rows = [], put = (name, q) => { const f = q?.show?.film; if (f) for (let i = 0; i + n <= f.length; i += n) rows.push([name, ((i / n + 1) * .04).toFixed(2), ...f.subarray(i, i + n)]); }; put('nothing', v.base); for (const o of v.senses) put(o.key, o); return { names: ['covered', 't', 'x', 'y', 'z', 'qw', 'qx', 'qy', 'qz', ...v.who.joints], rows }; }
/** ask(job): one job of the Bench. info: robot, ground, policy by name. files: more files for the package. Gives the bytes of a zip. */
export async function bundle(v, ask, info, files = {}) {
  const out = { 'result.json': JSON.stringify(plainer(v, info), null, 1), 'runs.csv': text(runs(v)) }; if (v.senses) { if (v.who) out['films.csv'] = text(films(v, 7 + v.who.joints.length)); return zip({ ...out, ...files }); }
  const add = async (name, job) => { const o = await ask({ do: 'log', ...job }); if (!o) return; const { scene, ground, drive, path, full, net, ...start } = o; Object.assign(out, { [`${name}/scene.xml`]: scene, [`${name}/ground.hf`]: ground, [`${name}/start.json`]: JSON.stringify({ ...start, inputs: net?.inputs ?? null }), [`${name}/drive.csv`]: text(drive), [`${name}/path.csv`]: text(path), [`${name}/states.csv`]: text(full) }); if (net) out[`${name}/policy.csv`] = text(net); };
  if (v.exact) { await add('fall', { shake: 0 }); for (const t of v.tests.filter(t => t.is === 'guilty')) await add(`without_${t.id}`, { id: t.id, shake: t.show.shake, down: t.down }); } return zip({ ...out, ...files });
}
