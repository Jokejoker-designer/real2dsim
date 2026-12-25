// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Finer lidar points for the sensors, data/<id>.dots.gz. Per small voxel: where the points in it lie, and what share of the real lidar's rays it stopped.
// Layout, little endian: 'DOT1', then for the near and the far voxels: bricks nb u4, points np u4, voxel mm u4; then per kind: brick place nb x 3 i2 (in bricks of 4 x 4 x 4 voxels), which voxels nb x 8 u1 (bit = z << 4 | y << 2 | x), and per point u2: x, y, z inside the voxel in sixteenths, stopped share in sixteenths.
import { T } from './lang.js';
import { gunzip } from './ground.js';
export async function unpackDots(buf) { return readDots(await gunzip(buf)); }
export function readDots(u8) {
  const b = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), d = new DataView(b); if (d.getUint32(0) !== 0x444f5431) throw new Error(T('File chấm đo cho cảm biến hỏng.', 'The point file for the sensors is damaged.')); const H = [0, 1].map(i => [0, 1, 2].map(k => d.getUint32(4 + 12 * i + 4 * k, true))), n = H[0][1] + H[1][1], p = new Float32Array(3 * n), near = new Uint8Array(n), a = new Uint8Array(n); let o = 28, k = 0;
  H.forEach(([nb, np, mm], i) => { const v = mm / 1000, B = new Int16Array(b, o, 3 * nb); o += 6 * nb; const M = new Uint8Array(b, o, 8 * nb); o += 8 * nb; const W = new Uint16Array(b, o, np); o += 2 * np; let w = 0; for (let j = 0; j < nb; j++) for (let y = 0; y < 8; y++) { const m = M[8 * j + y]; if (m) for (let x = 0; x < 8; x++) if (m >> x & 1) { const s = 8 * y + x, q = W[w++]; p[3 * k] = (B[3 * j] * 4 + (s & 3) + ((q & 15) + .5) / 16) * v; p[3 * k + 1] = (B[3 * j + 1] * 4 + (s >> 2 & 3) + ((q >> 4 & 15) + .5) / 16) * v; p[3 * k + 2] = (B[3 * j + 2] * 4 + (s >> 4) + ((q >> 8 & 15) + .5) / 16) * v; a[k] = q >> 12; near[k++] = 1 - i; } } });
  return { n, p, near, a, v: [H[0][2] / 1000, H[1][2] / 1000] };
}
