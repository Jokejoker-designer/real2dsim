// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Opens what was dropped: the network, and the files that say how it was trained. Then fits it to the robot, or tries the likely readings on a flat floor.
import { T } from './lang.js'; import { loadONNX } from './onnx.js'; import { loadTorch } from './torch.js'; import { unzip } from './zip.js'; import { readSettings, knownFor, bind, plain, WAYS } from './settings.js';
const no = (vi, en) => { throw new Error(T(vi, en)); }, base = n => n.split(/[\\/]/).pop(), kindOf = n => /\.onnx$/i.test(n) ? 'onnx' : /\.(pt|pth|jit)$/i.test(n) ? 'torch' : /\.(ya?ml|json|py)$/i.test(n) ? 'text' : /\.(onnx[._]data|data|bin|weights)$/i.test(n) ? 'side' : null;
/** files: [{ name, buf: ArrayBuffer | Uint8Array }]. Gives { net, settings, model, files } */
export async function openPolicy(files, o = {}) {
  let all = []; for (const f of files) { const buf = f.buf instanceof Uint8Array ? f.buf : new Uint8Array(f.buf); if (/\.zip$/i.test(f.name)) { const Z = await unzip(buf); if (!Z) no(`${base(f.name)} không phải file zip dùng được.`, `${base(f.name)} is not a usable zip file.`); const names = Object.keys(Z); if (names.some(n => /(^|\/)(policy\.pth|data\.pkl)$/.test(n))) all.push({ name: `${f.name}.pt`, buf }); else for (const [n, b] of Object.entries(Z)) all.push({ name: n, buf: b }); } else all.push({ name: f.name, buf }); }
  const nets = all.filter(f => ['onnx', 'torch'].includes(kindOf(f.name))), texts = all.filter(f => kindOf(f.name) === 'text').map(f => ({ name: f.name, text: new TextDecoder().decode(f.buf) })), bad = all.find(f => /\.(tflite|h5|pb|safetensors|ckpt|engine|trt|npz|mat)$/i.test(f.name));
  if (!nets.length) { if (bad) no(`Chưa đọc được file ${base(bad.name)}. Hãy xuất policy ra ONNX hoặc TorchScript (.pt).`, `The page cannot read ${base(bad.name)}. Export the policy to ONNX or TorchScript (.pt).`); no('Không thấy mạng nào. Cần một file .onnx, .pt hoặc .pth.', 'There is no network. One .onnx, .pt or .pth file is needed.'); }
  const first = readSettings(texts, {}); let pick = nets; if (nets.length > 1) { const want = first.settings?.model && base(first.settings.model); pick = want ? nets.filter(f => base(f.name) === want) : nets.filter(f => kindOf(f.name) === 'onnx'); if (pick.length !== 1) no(`Có ${nets.length} mạng: ${nets.map(f => base(f.name)).slice(0, 4).join(', ')}. Chỉ thả một.`, `There are ${nets.length} networks: ${nets.map(f => base(f.name)).slice(0, 4).join(', ')}. Drop only one.`); }
  const f = pick[0], side = {}; for (const s of all) if (s !== f && kindOf(s.name) !== 'text') side[base(s.name)] = s.buf; const act = o.activation || first.activation, net = kindOf(f.name) === 'onnx' ? loadONNX(f.buf, side) : await loadTorch(f.buf, { activation: act }); if (act) net.guess = null; const { settings, clip_actions } = readSettings(texts, net); return { net, settings, clip_actions, model: base(f.name), files: all.map(f => base(f.name)) };
}
/** Ways to read a policy on this robot, best guess first: [{ name, P }]. With settings there is one; without, those whose number of inputs fits. */
export function readings(net, settings, rob, an, set, o = {}) {
  if (settings) return [{ name: settings.source, P: bind(settings, rob, an, set, net) }];
  if (o.way) { const S = plain({ scales: o.way, order: o.order || undefined, action_scale: o.gain || undefined, ...(o.ready?.policy?.scales === o.way ? { imu: o.ready.policy.imu, beat_hz: o.ready.policy.beat_hz } : {}) }); return [{ name: S.source, P: bind(S, rob, an, set, net) }]; }
  const out = [], fit = (name, S, guess = true) => { try { const P = bind(S, rob, an, set, net); P.guess = guess; if (!out.some(q => q.key === key(P))) out.push({ name, P, key: key(P) }); } catch { } }, key = P => JSON.stringify([P.terms.map(t => [t.name, t.scale, t.J, t.y]), P.acts, P.motors, P.at]);
  if (o.ready?.policy) fit(T('cấu hình có sẵn của robot này', 'the settings that come with this robot'), plain({ ...o.ready.policy, ready: true }), false); if (out.length) return out; const k = knownFor(rob, net); if (k) fit(k.source, k);
  for (const order of ['isaac_lab', 'isaac_gym', 'urdf']) for (const w of WAYS) fit(`${w.name}, ${order}`, { ...plain({ scales: w.id, order }), source: w.name }); if (out.length) return out;
  const n = rob.joints.length; if (net.acts && net.acts !== n) no(`Mạng cho ra ${net.acts} số, robot này có ${n} khớp. Thả kèm file cấu hình của policy (env.yaml, deploy.yaml, config.yaml hoặc policy.json) để biết nó điều khiển khớp nào.`, `The network gives ${net.acts} numbers and this robot has ${n} joints. Drop the settings of the policy with it (env.yaml, deploy.yaml, config.yaml or policy.json) to say which joints it drives.`);
  no(`Mạng nhận ${net.size} số, không khớp cách đọc nào trang biết cho ${n} khớp (${9 + 3 * n}, ${11 + 3 * n}, ${12 + 3 * n}, ${16 + 3 * n}). Thả kèm file cấu hình của policy (env.yaml, deploy.yaml, config.yaml hoặc policy.json).`, `The network takes ${net.size} numbers, which fits no reading the page knows for ${n} joints (${9 + 3 * n}, ${11 + 3 * n}, ${12 + 3 * n}, ${16 + 3 * n}). Drop the settings of the policy with it (env.yaml, deploy.yaml, config.yaml or policy.json).`);
}
