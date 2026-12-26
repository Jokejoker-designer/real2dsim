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

// The console under the scene: state, distance and time, commanded against measured speed, and the height profile of the walk with the robot and the real ANYmal on it.
// It only reads what the physics thread sends.
import { height } from './lib/ground.js'; import { kind } from './lib/source.js'; import { T, num } from './lib/lang.js';
const $ = i => document.getElementById(i), vn = (v, d = 1) => num(Math.abs(v) < .5 * 10 ** -d ? 0 : v, d).replace('-', '−');
export class Hud {
  constructor() { this.from = 0; this.wide = this.high = 0; this.next = 0; this.go = this.turn = 0; new ResizeObserver(() => { this.wide = $('track').clientWidth; this.high = $('track').clientHeight; this.cut(); this.next = 0; }).observe($('track')); }
  ground(g) { // the same distances along the walk as in lib/sim.js, heights from the measured ground
    const W = this.W = g.walk, c = this.cum = [0]; for (let i = 1; i < W.length; i++) c.push(c[i - 1] + Math.hypot(W[i][1] - W[i - 1][1], W[i][2] - W[i - 1][2]));
    const go = c.findIndex(v => v > .3); this.wait = W[Math.max(0, go - 1)][0] - W[0][0]; // the real robot stood still for the first seconds of most recordings, both clocks count from the first step
    const z = W.map(w => height(g, w[1], w[2])), lo = Math.min(...z), hi = Math.max(...z), tall = Math.max(.6, hi - lo), mid = (lo + hi) / 2, len = this.len = c.at(-1); // never less than 60 cm from bottom to top: a flat road has to look flat
    this.top = z.map(v => 56 - 70 * (v - mid) / tall); this.cut();
    this.rise = hi - lo; this.long = g.stats.walk_m; this.tour = kind(g) === 'tour'; this.words(); this.start(null);
  }
  words() { // the line under the profile, again when the language changes
    const up = vn(this.rise, 2); $('track').setAttribute('aria-label', T(`Mặt cắt cao độ của lối đi, chênh cao ${up} m`, `Height profile of the path, ${up} m from lowest to highest`)); $('mOf').innerHTML = `<span>${T(`Lối dài ${vn(this.long)} m`, `${vn(this.long)} m of path`)}<span class="wide">${T(`, chênh cao ${up} m`, `, ${up} m from low to high`)}</span>${''}</span><span><i class="dot k-track"></i>${T('robot của bạn', 'your robot')}</span><span id="mLegend" hidden><i class="dot k-way"></i>${T('ANYmal thật', 'the real ANYmal')}<span class="wide">${T(', cùng thời điểm', ' at the same moment')}</span></span>`; this.next = 0;
  }
  start(at) { // the robot was set down: at = { x, y }, or null for the start of the walk
    this.from = 0; if (at && Math.hypot(at.x, at.y) > .3) { let b = .8, k = -1; this.W.forEach((w, i) => { const e = Math.hypot(w[1] - at.x, w[2] - at.y); if (e < b) { b = e; k = i; } }); if (k >= 0) this.from = this.cum[k]; } this.next = 0; this.go = this.turn = 0;
  }
  feel(m) { // every message from the physics: speeds averaged over .4 s of simulated time, one step swings them too much to read
    const dt = m.clock - this.t, f = dt > 0 && dt < .4 ? 1 - Math.exp(-dt / .4) : 1; this.t = m.clock; this.go += f * (m.v - this.go); this.turn += f * ((m.gyro?.[2] ?? 0) - this.turn);
    if (!m.fallen && !m.done) this.end = null; else this.end ??= m.time; // the clock stops when the run is over, the physics goes on
  }
  cut() { // the ground of the walk, cut open: flat ends, a post at the start and one at the finish
    const w = this.wide, c = this.cum, y = this.top; this.end0 = 0; if (!w || !y) return; const e = this.end0 = Math.min(28, .04 * w), X = v => e + (w - 2 * e) * v / this.len, line = c.map((v, i) => `${X(v).toFixed(1)} ${y[i].toFixed(1)}`).join('L'), a = y[0].toFixed(1), b = y.at(-1).toFixed(1), post = 1600 / this.high; $('track').firstElementChild.setAttribute('viewBox', `0 0 ${w} 100`);
    $('hill').setAttribute('d', `M0 100V${a}L${line}H${w}V100Z`); $('hillLine').setAttribute('d', `M0 ${a}L${line}H${w}M${e} ${a}v-${post.toFixed(1)}M${(w - e).toFixed(1)} ${b}v-${post.toFixed(1)}`); $('hillGone').setAttribute('d', `M${line}`);
  }
  spot(e, f) { // a mark on the ground line, f of the way along
    const c = this.cum, at = f * this.len; let i = this.near ?? 1; if (!(c[i - 1] <= at && at <= c[i])) i = Math.max(1, c.findIndex(v => v >= at)); if (e.id === 'mAt') this.near = i; const k = Math.min(1, Math.max(0, (at - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]))), y = this.top[i - 1] + (this.top[i] - this.top[i - 1]) * k; e.style.transform = `translate(${(this.end0 + f * (this.wide - 2 * this.end0)).toFixed(1)}px, ${(y / 100 * this.high).toFixed(1)}px)`;
  }
  real(t) { const W = this.W, at = W[0][0] + this.wait + t; let i = W.findIndex(w => w[0] >= at); if (i < 0) return this.len; if (!i) return 0; return this.cum[i - 1] + (this.cum[i] - this.cum[i - 1]) * (at - W[i - 1][0]) / Math.max(1e-6, W[i][0] - W[i - 1][0]); }
  frame(m, auto, who) { // who: a program that says where to go, by name
    if (!this.W) return; const time = this.end ?? m.time, s = Math.max(0, m.s), at = Math.min(this.len, this.from + s) / this.len, pace = this.tour && !this.from && m.whole && time > 0; $('mBar').setAttribute('width', (this.end0 + at * (this.wide - 2 * this.end0)).toFixed(1)); this.spot($('mAt'), at);
    $('mReal').hidden = $('mLegend').hidden = !pace; if (pace) this.spot($('mReal'), this.real(time) / this.len);
    const now = performance.now(); if (now < this.next) return; this.next = now + 150; // numbers that change every frame cannot be read
    const still = m.fallen || m.done || m.rests, c = still ? [0, 0, 0] : m.cmd; $('mDone').textContent = vn(s); $('mTime').textContent = vn(time); $('mGo').textContent = vn(Math.hypot(c[0], c[1]), 2); $('mTurn').textContent = vn(c[2], 2); $('mGot').textContent = vn(still ? 0 : this.go, 2); $('mTurned').textContent = vn(still ? 0 : this.turn, 2);
    $('mWake').hidden = !m.rests; this.say(m.fallen ? (m.fallen === 'fell' ? T('Robot ngã.', 'It fell.') : m.fallen === 'outside' ? T('Ra khỏi vùng đã đo.', 'Off the measured ground.') : m.fallen === 'policy' ? T('Policy lỗi, trang đã dừng nó.', 'The policy failed and was stopped.') : T('Mô phỏng bị loạn.', 'The simulation blew up.')) : m.done ? T('Tới đích.', 'Made it to the end.') : m.wait ? T('Đứng yên vì chưa có policy.', 'Standing still, no policy loaded.') : m.stuck ? T('Mắc kẹt.', 'Stuck.') : auto ? this.tour ? T('Đang bám lối của ANYmal.', 'Following the ANYmal’s path.') : T('Đang bám lối đi.', 'Following the path.') : c.some(v => Math.abs(v) > .02) ? who ? T(`${who} đang dẫn đường.`, `${who} is steering.`) : T('Bạn đang lái.', 'You are steering.') : m.rests ? T('Đang nghỉ cho nhẹ máy.', 'Paused to save power.') : T('Sẵn sàng.', 'Ready.'), m.fallen || m.stuck ? 'bad' : '');
  }
  say(t, is) { const e = $('mState'); if (e.textContent !== t) e.textContent = t; if (e.dataset.is !== is) e.dataset.is = is; }
}
