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

// The page's side of the simulated sensors: starts the threads, asks for a scan when one is due, puts the shares together.
import { Sensor, SENSORS } from './lib/sensors.js'; import { T, lang } from './lib/lang.js'; export { SENSORS };
const get = async u => { const r = await fetch(u); return r.ok ? r.arrayBuffer() : null; };
export class Senses {
  constructor(on) { this.on = on; this.id = ''; this.team = []; this.opt = {}; this.models = false; this.held = null; } // on(scan), on.error(text), on.ready(info)
  /** g: the ground, bot: { urdf, meshes }. Threads are only started when a sensor needs rays, and stopped with the last one: each holds a copy of the ground. */
  async use(id, g, bot, opt = {}) {
    this.id = id; this.opt = opt; this.last = null; this.hist = []; this.k = 0; this.busy = 0; this.n = (this.n || 0) + 1; if (!id) return this.stop(); const s = this.s = SENSORS[id]; if (s.give === 'imu') { this.own = new Sensor(id, 1 + Math.floor(Math.random() * 1e6)); return this.stop(true); }
    const need = s.n > 5000 ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2) - 1, navigator.maxTouchPoints > 1 ? 2 : 4)) : 1, key = `${g.id} ${this.models} ${need}`; if (this.key !== key) { this.stop(true); this.key = key; await this.gather(g, need); if (this.key !== key) return; } if (this.bot !== bot) { this.bot = bot; this.all('robot', bot); } this.all('pick', { id, opt });
  }
  async gather(g, need) {
    this.up = 0; this.bot = null; const key = this.key, own = this.held, [dots, P] = own ? [null, own[`${g.id}.props.json`]] : await Promise.all([get(`data/${g.id}.dots.gz`), this.models ? get(`data/${g.id}.props.json`) : null]), props = P && JSON.parse(new TextDecoder().decode(P)), shapes = props && await Promise.all(props.models.map(m => own ? own[`${m.id}.glb`] : get(`assets/${m.id}.ray`))); /* the objects on a visitor's map are always seen: nothing else was measured where they stand */ if (this.key !== key) return;
    this.team = Array.from({ length: need }, (_, me) => { const w = new Worker('sense.js', { type: 'module' }); w.onmessage = e => this.team.includes(w) && this.heard(e.data); w.onerror = e => this.on.error?.(e.message || T('Trình duyệt này không chạy được cảm biến.', 'This browser cannot run the sensors.')); w.postMessage({ t: 'who', me, of: need, lang: lang() }); w.postMessage({ t: 'air', sky: this.sky || null }); w.postMessage({ t: 'ground', g, dots, props, shapes, own: !!own }); return w; });
  }
  /** What the weather left on the ground (the message `wet` of the physics), or null. */
  weather(m) { this.sky = m && { w: m.w, film: m.film, pond: m.pond, white: m.white, ice: m.ice }; this.all('air', { sky: this.sky }); }
  all(t, o) { for (const w of this.team) w.postMessage({ t, ...o }); }
  stop(keep) { for (const w of this.team) w.terminate(); this.team = []; this.key = null; this.bot = null; this.busy = 0; if (!keep) this.id = ''; }
  heard(m) {
    if (m.t === 'error') return this.on.error?.(m.text); if (m.t === 'ready') { if (++this.up === this.team.length) this.on.ready?.(m); return; } if (m.n !== this.n || !this.id) return; const J = this.job; J.got.push(m); if (J.got.length < this.team.length) return; this.busy = 0; const G = J.got.sort((a, b) => a.me - b.me), a = G[0]; if (!a.p) return;
    const sum = k => G.reduce((v, x) => v + (x[k] || 0), 0), join = (k, T) => { const L = G.map(x => x[k]).filter(Boolean), o = new T(L.reduce((v, x) => v + x.length, 0)); let i = 0; for (const x of L) { o.set(x, i); i += x.length; } return o; }, s = this.s, o = { id: this.id, t: J.t, k: J.k, p: a.p, R: a.R, rays: s.n, self: sum('self'), distance: a.distance, zones: a.zones, P: join('P', Float32Array), K: join('K', Uint8Array), ms: Math.max(...G.map(x => x.ms)) };
    if (s.give === 'points') o.points = join('own', Float32Array); if (s.give === 'depth') { o.w = s.w; o.h = s.h; o.depth = new Float32Array(s.n); G.forEach((x, j) => { for (let i = 0; i < x.depth.length; i++) o.depth[j + i * G.length] = x.depth[i]; }); } this.out(o);
  }
  out(o) { this.hist.push(o.t); while (this.hist.length > 2 && this.hist.at(-1) - this.hist[0] > 2) this.hist.shift(); const h = this.hist; o.hz = h.length > 2 ? (h.length - 1) / (h.at(-1) - h[0]) : 0; o.slow = o.hz > 0 && o.hz < .85 * this.s.hz; this.now = o; this.on(o); }
  /** Every message from the physics. One scan is taken from one pose of the robot; when the machine is too slow, scans come less often, never with fewer rays. */
  state(m) {
    if (!this.id) return; if (this.last != null && m.clock < this.last - 1e-9) { this.last = null; this.hist = []; } const gap = 1 / this.s.hz; if (this.last != null && m.clock < this.last + gap - .004) return; if (this.s.give === 'imu') { if (!m.acc) return; this.next(m.clock, gap); const r = this.own.imu(m.acc, m.gyro); return this.out({ ...r, t: m.clock }); }
    if (this.busy || !this.team.length || this.up < this.team.length || !this.bot) return; this.next(m.clock, gap); this.busy = 1; this.job = { t: m.clock, k: this.k, got: [] }; this.all('shot', { q: m.q, k: this.k++, n: this.n });
  }
  next(t, gap) { this.last = this.last == null || t - this.last > 1.6 * gap ? t : this.last + gap; }
}
