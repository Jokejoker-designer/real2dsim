// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// The sample gait on every ground, along the way the real ANYmal walked.  node test/walk.mjs [robot.urdf ...]
import fs from 'fs'; import zlib from 'zlib'; import load from '../site/vendor/mujoco/mujoco.js'; import { load as rob } from './robot.mjs'; import { decode } from '../site/lib/ground.js'; import { Sim } from '../site/lib/sim.js';
export const ground = id => { const m = JSON.parse(fs.readFileSync(`site/data/${id}.json`)); if (m.z_mm) { const z = Buffer.from(m.z_mm, 'base64'); return { ...m, boxes: [], z: Float32Array.from(new Int16Array(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)), v => v / 1000), state: new Uint8Array(Buffer.from(m.state, 'base64')) }; } return decode(m, zlib.gunzipSync(fs.readFileSync(`site/data/${id}.bin.gz`))); };
export const engine = load; if (process.argv[1].endsWith('walk.mjs')) {
  const mj = await load(), ids = (process.env.G || 'duong-nhua cong-truong loi-la-rung loi-da doc-rung').split(' '); for (const f of process.argv.slice(2).length ? process.argv.slice(2) : ['site/robots/go2/go2.urdf']) for (const id of ids) {
    const g = ground(id), t0 = performance.now(), s = new Sim(mj, g, rob(f)), t1 = performance.now(); while (s.t < 1) s.step(); const tilt = Math.acos(-s.state.g[2]) * 57.3, x0 = s.state.p.slice(); while (s.t < 6) s.step(); const creep = Math.hypot(s.state.p[0] - x0[0], s.state.p[1] - x0[1]); s.auto = true; const T = s.t; while (s.t < T + 90 && !s.fallen && !s.done) s.step(); const t2 = performance.now();
    console.log(s.set.robot.padEnd(18), id.padEnd(12), `load ${Math.round(t1 - t0)} ms, stands ${tilt.toFixed(0)} deg, slides ${(creep * 100).toFixed(1)} cm in 5 s, ${s.done ? 'FINISHED' : s.fallen || 'time out'}: ${s.s.toFixed(1)} of ${s.cum.at(-1).toFixed(1)} m in ${(s.t - T).toFixed(0)} s, ${(s.t * 1000 / (t2 - t1)).toFixed(0)}x real time`); s.free();
  }
}
