// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Sample driver for any robot on wheels. It does not see the ground.
// Wheels that cannot be steered turn the robot by skidding, so the turning rate is measured and corrected. Steered wheels are pointed along their own path.
const clip = (v, a) => Math.max(-a, Math.min(a, v));
export class Drive {
  static reads = ['base_lin_vel', 'base_ang_vel', 'command', 'joint_pos'];
  constructor(an, set) { this.an = an; this.set = set; this.vmax = set.top[0]; const W = an.wheels.filter(w => !w.idle), fixed = W.filter(w => !w.steer); this.W = W; this.xc = (fixed.length ? fixed : W).reduce((s, w) => s + w.at[0], 0) / (fixed.length || W.length); const dx = Math.max(...W.map(w => Math.abs(w.at[0] - this.xc))), dy = Math.max(...W.map(w => Math.abs(w.at[1]))); this.skid = W.some(w => w.steer) ? 1 : 1 + (dx / dy) ** 2; // wheels that slide sideways need this much more speed: friction forces in balance (Husky 1.85, Jackal 1.49; the makers use 1.875 and 1.5)
    const st = W.filter(w => w.steer); this.bend = st.length ? Math.min(...st.map(w => Math.tan(Math.min(1.2, w.steer.hi, -w.steer.lo)) / Math.max(.05, Math.abs(w.at[0] - this.xc)))) : Infinity; this.reset(); }
  reset() { this.v = this.r = this.ev = this.er = 0; this.hold = null; }
  step(s, ask, dt) { // s: { v, w, q } in the body frame; ask: [vx, -, turn]; returns joint angles, and speeds in rad/s for the wheels
    const on = Math.abs(ask[0]) > .02 || Math.abs(ask[2]) > .02; this.v += clip((on ? ask[0] : 0) - this.v, 1.5 * dt); this.r += clip((on ? ask[2] : 0) - this.r, 4 * dt); const r = this.bend < Infinity ? clip(this.r, Math.abs(this.v) * this.bend) : this.r, out = this.set.joints.map(j => j.stand);
    if (!on && !this.v && !this.r) { this.hold ||= s.q.slice(); this.ev = this.er = 0; for (const w of this.W) out[w.i] = clip(-6 * (s.q[w.i] - this.hold[w.i]), 2); return out; } // parked: the wheels turn back to where they stopped
    this.hold = null; this.ev = clip(this.ev + 1.5 * dt * (this.v - s.v[0]), .4 * this.vmax); this.er = clip(this.er + 3 * dt * (r - s.w[2]), 2.5); const v = this.v + this.ev, t = this.skid * r + (this.bend < Infinity ? 0 : this.er);
    for (const w of this.W) { const x = v - t * w.at[1], y = t * (w.at[0] - this.xc); let u = x; if (w.steer) { const a = Math.abs(x) > 1e-3 ? Math.atan(y / x) : 0; out[w.steer.i] = clip(a * w.steer.up, 1.2); u = x * Math.cos(a) + y * Math.sin(a); } out[w.i] = w.dir * clip(u, 1.6 * this.vmax) / w.r; }
    return out;
  }
}
