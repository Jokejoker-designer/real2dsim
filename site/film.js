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

// The film a ground was made of, laid over the 3D ground from the very place of the camera. Drag the line to compare the two.
// Only grounds that carry their film have it: data/<id>.source.mp4 and data/<id>.cams.json, written by the ground core.
import { T, num } from './lib/lang.js';

export class Film {
  /** on(open): told when the comparison opens or shuts */
  constructor(view, on) {
    this.view = view; this.on = on; const $ = i => document.getElementById(i); Object.assign(this, { box: $('film'), v: $('filmPic'), wipe: $('filmWipe'), line: $('filmLine'), at: $('filmAt'), play: $('filmPlay'), time: $('filmTime'), go: $('filmGo') });
    this.go.onclick = () => this.open(); $('filmShut').onclick = () => this.shut(); this.play.onclick = () => this.v.paused ? this.v.play().catch(() => {}) : this.v.pause();
    this.wipe.oninput = () => this.cut(this.wipe.value / 100); this.at.oninput = () => { this.v.pause(); this.v.currentTime = Math.min((+this.at.value + .5) / this.cams.fps, this.v.duration || 1e9); };
    this.v.onplay = this.v.onpause = () => this.words(); this.v.onerror = () => { if (this.shown) { this.shut(); this.on(false, T('Không mở được video gốc của sân này.', 'The film of this ground could not be opened.')); } };
    let d = null; const mv = e => { if (e.pointerId !== d) return; const b = this.v.getBoundingClientRect(); this.cut((e.clientX - b.left) / b.width); }, p = $('filmDrag'); p.onpointerdown = e => { d = e.pointerId; p.setPointerCapture(d); mv(e); }; p.onpointermove = mv; p.onpointerup = p.onpointercancel = e => { if (e.pointerId === d) d = null; };
  }
  /** A new ground: does it carry its film? */
  async ground(info) {
    this.shut(); this.id = info.film ? info.id : null; this.cams = null; this.v.removeAttribute('src'); this.v.load(); this.go.hidden = !this.id; if (!this.id) return; const id = this.id, c = await fetch(`data/${id}.cams.json`).then(r => r.ok ? r.json() : null).catch(() => null); if (this.id !== id) return; this.cams = c?.format === 1 ? c : null; this.go.hidden = !this.cams;
  }
  open() { if (!this.cams) return; const c = this.cams; this.shown = true; this.box.hidden = false; this.go.hidden = true; if (!this.v.getAttribute('src')) this.fetch(); this.at.max = c.frames.length - 1; this.cut(.5); this.words(); this.on(true); if (this.v.getAttribute('src')) { this.v.currentTime = 0; this.v.play().catch(() => {}); } this.wipe.focus({ preventScroll: true }); }
  async fetch() { // whole file first: then any moment can be picked, also from a server that cannot send parts of a file
    const id = this.id, b = await fetch(`data/${id}.source.mp4`).then(r => r.ok ? r.blob() : null).catch(() => null); if (this.id !== id || !this.shown) return; if (!b) { this.shut(); return this.on(false, T('Không tải được video gốc của sân này.', 'The film of this ground could not be loaded.')); }
    URL.revokeObjectURL(this.url); this.v.src = this.url = URL.createObjectURL(b); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.v.play().catch(() => {});
  }
  shut() { if (!this.shown) return; this.shown = false; this.v.pause(); this.box.hidden = true; this.go.hidden = !this.cams; this.view.through(null); this.on(false); }
  cut(f) { f = Math.min(1, Math.max(0, f)); this.f = f; this.wipe.value = Math.round(100 * f); this.v.style.clipPath = `inset(0 ${(100 * (1 - f)).toFixed(2)}% 0 0)`; this.line.style.left = `${(100 * f).toFixed(2)}%`; const [l, r] = this.box.querySelectorAll('#filmBox b'); l.hidden = f < .15; r.hidden = f > .85; }
  words() { this.play.textContent = this.v.paused ? T('Chạy', 'Play') : T('Dừng', 'Pause'); this.last = -1; }
  frame() { // before every drawing: the 3D camera goes where the camera of this picture was
    if (!this.shown) return; const c = this.cams, i = Math.min(c.frames.length - 1, Math.max(0, Math.floor(this.v.currentTime * c.fps + .01))), r = this.view.through({ row: c.frames[i], k: c.fx_fy_cx_cy, w: c.width, h: c.height }), s = this.box.firstElementChild.style, at = `${r.x.toFixed(1)} ${r.y.toFixed(1)} ${r.w.toFixed(1)} ${r.h.toFixed(1)}`;
    if (at !== this.rect) { this.rect = at; Object.assign(s, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }); } if (i !== this.last) { this.last = i; if (document.activeElement !== this.at || !this.v.paused) this.at.value = i; this.time.textContent = `${num(c.frames[i][0])} s`; }
  }
}
