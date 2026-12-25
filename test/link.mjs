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

// The link to ROS 2, against a stand-in that answers as rosbridge 2 on ROS 2 Jazzy was measured to answer.   node test/link.mjs
import { Ros, TOPICS } from '../site/lib/link.js'; import { setLang } from '../site/lib/lang.js';
setLang('en'); let bad = 0; const say = (ok, name, text = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(36)} ${text}`); }, wait = ms => new Promise(r => setTimeout(r, ms));
let sock; globalThis.WebSocket = class { constructor(url) { sock = this; this.url = url; this.readyState = 0; this.bufferedAmount = 0; this.out = []; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 1); } send(t) { this.out.push(JSON.parse(t)); } close() { this.readyState = 3; this.onclose?.(); } };
const names = ['a', 'b', 'c'], told = [], ros = new Ros('', m => told.push(m)); await ros.open(names); const last = () => told.at(-1)?.text ?? '', hear = (topic, msg) => sock.onmessage({ data: JSON.stringify({ op: 'publish', topic, msg }) }), J = ros.joints({ joints: names.map(name => ({ name, stand: .1 })) }), near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9), V = (x, y, w) => ({ linear: { x, y, z: 0 }, angular: { x: 0, y: 0, z: w } });
const adv = sock.out.filter(m => m.op === 'advertise').map(m => m.topic), sub = sock.out.filter(m => m.op === 'subscribe'); say(near([adv.length, sub.length], [TOPICS.out.length, TOPICS.in.length]), 'topics', `sends ${adv.join(' ')}; listens to ${sub.map(m => m.topic).join(' ')}`); say(!('type' in sub.find(m => m.topic === '/cmd_vel')), '/cmd_vel without a fixed type', 'so that Twist and TwistStamped both arrive');
await wait(1700); const again = sock.out.filter(m => m.topic === '/cmd_vel').length; say(again === 2, 'asks again while nobody sends', `${again} times after 1.7 s`); say(ros.drive() === null, 'before the first command', 'no command');
hear('/cmd_vel', V(.4, .1, -.2)); say(near(ros.drive(), [.4, .1, -.2]), 'Twist', ros.drive().join(' ')); hear('/cmd_vel', { header: {}, twist: V(.2, 0, .5) }); say(near(ros.drive(), [.2, 0, .5]), 'TwistStamped', ros.drive().join(' ')); hear('/cmd_vel', V(null, 0, 0)); say(near(ros.drive(), [0, 0, 0]) && /NaN/.test(last()), 'NaN, which rosbridge sends as null', last()); hear('/cmd_vel', V(.4, 0, 0)); await wait(560); say(near(ros.drive(), [0, 0, 0]), 'silence of half a second', 'stops');
await wait(1100); say(sock.out.filter(m => m.topic === '/cmd_vel').length === again, 'stops asking once it hears', '');
say(near(J.step(), [.1, .1, .1]), 'joints before the first command', 'hold the pose'); hear('/joint_command', { name: ['b'], position: [.7], velocity: [], effort: [] }); say(near(J.step(), [.1, .7, .1]), 'JointState, one joint', J.step().join(' ')); hear('/joint_group_position_controller/commands', { data: [.2, null, .4] }); say(near(J.step(), [.2, .7, .4]), 'array, NaN means no command', J.step().join(' ')); hear('/joint_trajectory_controller/joint_trajectory', { joint_names: ['c', 'a'], points: [{ positions: [0, 0] }, { positions: [.9, .3] }] }); say(near(J.step(), [.3, .7, .9]), 'trajectory, last point', J.step().join(' '));
hear('/joint_command', { name: ['nobody'], position: [1] }); say(/nobody/.test(last()) && near(J.step(), [.3, .7, .9]), 'unknown joint', last()); hear('/joint_group_position_controller/commands', { data: [1, 2] }); say(/2 numbers for 3/.test(last()) && near(J.step(), [.3, .7, .9]), 'wrong count', last());
const S = t => ({ t, p: [1, 2, 3], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], v: [.1, 0, 0], w: [0, 0, 0], g: [0, 0, -1], q: [0, 0, 0], qd: [0, 0, 0], tau: [0, 0, 0] }), rate = (from, s) => { const at = sock.out.length; for (let k = 0; k < s * 500; k += 5) ros.publish(S(from + k * .002)); const n = {}; for (const m of sock.out.slice(at)) n[m.topic] = (n[m.topic] || 0) + 1 / s; return n; }, want = n => TOPICS.out.every(([t, , hz]) => Math.abs(n[t] - hz) <= hz * .02), text = n => TOPICS.out.map(([t]) => `${t} ${n[t].toFixed(0)}`).join(', ');
const n1 = rate(0, 10), n2 = rate(0, 10); say(want(n1), 'messages per simulated second', text(n1)); say(want(n2), 'the same after a restart from 0', text(n2)); const m = sock.out.findLast(q => q.topic === '/imu/data').msg; say(near([m.linear_acceleration.z], [9.81]), 'IMU at rest', 'feels 9.81 m/s² upwards');
ros.close(); { const t = []; globalThis.location = { protocol: 'https:' }; for (const [u, ok] of [['ws://192.168.1.5:9090', false], ['ws://127.0.0.1:9090', true], ['ws://localhost:9090', true], ['wss://robot.example:9090', true], ['ws://127.0.0.1.example.com', false]]) { let e; const r = new Ros(u, () => { }); try { await r.open(names); } catch (x) { e = x; } r.close(); t.push([u, !e === ok]); if (!ok) t.said = e?.message; } delete globalThis.location; say(t.every(x => x[1]), 'addresses from an https page', t.map(x => x[0] + (x[1] ? '' : ' WRONG')).join(', ')); }
console.log(bad ? `${bad} FAILED` : 'all as they should be'); process.exit(bad ? 1 : 0);
