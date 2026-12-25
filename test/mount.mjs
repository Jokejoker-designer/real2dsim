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

// Where the sensors sit on a robot, and what of its own body blocks them.   node test/mount.mjs [robot.urdf]
import { load } from './robot.mjs'; import { trunk, mount, SENSORS } from '../site/lib/sensors.js'; import { Mesh } from '../site/lib/rays.js';
const b = load(process.argv[2] || 'site/robots/go2/go2.urdf'), T = trunk(b); let n = 0; for (const l of b.links) for (const s of l.vis.length ? l.vis : l.col) n += Mesh.of(s)?.n || 0; console.log(b.name, 'trunk', T.map(v => v.map(x => +x.toFixed(3)).join(' ')).join(' to '), 'triangles', n); for (const [k, s] of Object.entries(SENSORS)) { const m = mount(s, T); console.log(' ', k.padEnd(7), s.spot.padEnd(6), m.at.map(v => v.toFixed(3)).join(' '), 'looks down', m.pitch); }
