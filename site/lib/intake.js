// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What a person dropped on the page: robots, policies, or both in one folder or zip. Only the mesh files a robot really names are read.
import { unzip } from './zip.js'; import { readMesh } from './robot.js';
const low = s => s.toLowerCase(), base = s => s.split(/[\\/]/).pop(), read = async f => new Uint8Array(await f.file.arrayBuffer());
/** list: [{ name, path, file }]. Zip files are opened, except those that are a policy themselves (Stable-Baselines3, PyTorch). */
export async function expand(list) {
  const out = []; for (const f of list) { if (!/\.zip$/i.test(f.name)) { out.push({ path: f.name, ...f }); continue; } const buf = await read(f), Z = await unzip(buf), names = Z && Object.keys(Z); if (!Z || names.some(n => /(^|\/)(policy\.pth|data\.pkl)$/.test(n))) { out.push({ path: f.name, ...f }); continue; } for (const n of names) if (!n.endsWith('/')) out.push({ name: base(n), path: `${f.name}/${n}`, file: { arrayBuffer: async () => Z[n], text: async () => new TextDecoder().decode(Z[n]) } }); } return out;
}
export function sort(list) { // which file is what, by its name
  const is = r => f => r.test(f.name); return { urdf: list.filter(is(/\.(urdf|xml|xacro)$/i)), nets: list.filter(is(/\.(onnx|pt|pth|jit|zip|tflite|safetensors|ckpt|h5|pb)$/i)), notes: list.filter(f => /\.(ya?ml|py)$/i.test(f.name) || (/\.json$/i.test(f.name) && !/^(robot|package|tsconfig)\.json$/i.test(f.name))), side: list.filter(is(/\.(data|onnx_data|weights)$/i)), motors: list.find(is(/^robot\.json$/i)), meshes: list.filter(is(/\.(stl|obj|dae)$/i)) };
}
/** The meshes one URDF names. Two files with the same name: the one whose folder fits the URDF better. */
export async function meshesFor(text, list) {
  const M = {}, want = new Map(); for (const m of text.matchAll(/filename\s*=\s*["']([^"']+)["']/g)) want.set(low(base(m[1])), low(m[1]).replace(/^(package|file|model):\/\//, '').split(/[\\/]/)); for (const [n, p] of want) { let best = null, k = -1; for (const f of list) if (low(f.name) === n) { const q = low(f.path || f.name).split(/[\\/]/); let same = 0; while (same < Math.min(p.length, q.length) && p.at(-1 - same) === q.at(-1 - same)) same++; if (same > k) { k = same; best = f; } } if (best) { const t = readMesh(best.name, await best.file.arrayBuffer()); if (t?.length) M[n] = t; } } return M;
}
/** The files a policy may need, read into memory for the physics thread. Huge or unrelated files stay out. */
export const bundle = async g => Promise.all([...g.nets, ...g.side, ...g.notes].map(async f => ({ name: f.name, buf: await read(f) })));
