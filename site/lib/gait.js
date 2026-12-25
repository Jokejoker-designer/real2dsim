// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Sample controller for any four-legged robot: a trot that feels the ground through its motors. It does not see the ground.
// Standing legs push: the force that keeps the body level with the ground and at speed is shared between the feet. Swinging legs follow a path.
import { fkLeg, ikLeg, jacLeg, add, sub, cross } from './robot.js';
const clip = (v, a) => Math.max(-a, Math.min(a, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function plane(P) { let sx = 0, sy = 0, sz = 0; const n = P.length; for (const p of P) { sx += p[0] / n; sy += p[1] / n; sz += p[2] / n; } let xx = 1e-6, yy = 1e-6, xy = 0, xz = 0, yz = 0; for (const p of P) { const a = p[0] - sx, b = p[1] - sy, c = p[2] - sz; xx += a * a; yy += b * b; xy += a * b; xz += a * c; yz += b * c; } const d = xx * yy - xy * xy, a = (xz * yy - yz * xy) / d, b = (yz * xx - xz * xy) / d; return [a, b, sz - a * sx - b * sy]; } // z = a x + b y + c
function gauss(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b; }
export function share(F, M, feet, L) { // smallest foot forces with sum F and moment M about the body origin
  const col = []; for (const r of feet) for (let k = 0; k < 3; k++) { const e = [0, 0, 0]; e[k] = 1; const m = cross(r, e); col.push([...e, m[0] / L, m[1] / L, m[2] / L]); } const b = [...F, M[0] / L, M[1] / L, M[2] / L], A = b.map((_, i) => b.map((_, j) => col.reduce((s, c) => s + c[i] * c[j], i === j ? 2e-3 : 0))), y = gauss(A, b); return feet.map((_, i) => [0, 1, 2].map(k => col[i * 3 + k].reduce((s, v, j) => s + v * y[j], 0)));
}
export const TUNE = { T: .44, duty: .55, lift: .26, more: .6, kv: 5, kz: 110, dz: 14, kt: 130, dt: 14, step: .5, lean: 1, level: 0 };
export class Trot {
  static reads = ['base_lin_vel', 'base_ang_vel', 'projected_gravity', 'command', 'joint_pos', 'joint_vel', 'joint_torque'];
  constructor(an, set, tune = {}) {
    this.set = set; this.c = { ...TUNE, ...tune }; this.L = an.reach; this.tm = Math.sqrt(this.L / .39); this.small = this.L < .28; if (this.small) this.c = { ...TUNE, T: .36, undamp: 0, ...tune }; this.h = set.height - Math.min(...an.legs.map(g => g.r || 0)); this.T = this.c.T * this.tm; this.duty = this.c.duty; this.vmax = .9 * this.L / this.T;
    this.undamp = this.c.undamp ?? .85; this.legs = an.legs.map((g, i) => { const q = g.js.map(j => set.joints[j.i].stand); return { g, q, home: fkLeg(g, q), ph: i === 0 || i === 3 ? 0 : .5 }; }); this.reset();
  }
  reset() { this.t = 0; this.amp = 0; this.e = [0, 0, 0]; this.at = [0, 0]; this.s = null; this.hold = null; this.calm = 0; this.slow = 0; for (const l of this.legs) { l.q = l.g.js.map(j => this.set.joints[j.i].stand); l.gnd = l.home.slice(); l.sw = l.done = false; l.f = .25; } }
  step(s, ask, dt) { // s: { v, w, g, q, qd, tau } in the body frame; ask: [vx, vy, turn]; returns joint targets
    const c = this.c, tm = this.tm, L = this.L, W = this.set.mass * 9.81, m = this.set.mass, up = s.g.map(v => -v), J = this.set.joints, out = J.map(j => j.stand), on = Math.hypot(...ask) > .02; this.at = on ? [0, 0] : [this.at[0] + (s.v[0] + s.w[2] * this.at[1]) * dt, this.at[1] + (s.v[1] - s.w[2] * this.at[0]) * dt]; const want = on ? ask : [clip(-1.5 * this.at[0], .5 * this.vmax), clip(-1.5 * this.at[1], .4 * this.vmax), 0]; // asked to stand: go back to where the stop was asked
    for (const l of this.legs) { // foot place and the push on it, felt through the motors
      const q = l.g.js.map(j => s.q[j.i]); l.J = jacLeg(l.g, q); l.is = fkLeg(l.g, q); l.qm = q; const A = [[1e-3 * L * L, 0, 0], [0, 1e-3 * L * L, 0], [0, 0, 1e-3 * L * L]], b = [0, 0, 0]; l.J.forEach((a, k) => { const t = s.tau[l.g.js[k].i]; for (let i = 0; i < 3; i++) { b[i] -= a[i] * t; for (let j = 0; j < 3; j++) A[i][j] += a[i] * a[j]; } }); l.f += (clip(dot(gauss(A, b), up) / W, 1.5) - l.f) * Math.min(1, dt / .01);
    }
    const gz = Math.max(.3, up[2]), sh = [clip(s.g[0] / gz, .7) * this.h * c.lean, clip(s.g[1] / gz, .7) * this.h * c.lean]; if (!this.s) this.s = sh; const kg = 1 - Math.exp(-dt / .08); this.s = this.s.map((v, i) => v + kg * (sh[i] - v)); // the point under the weight
    const cen = [0, 1].map(i => this.legs.reduce((a, l) => a + l.is[i] - l.home[i], 0) / 4 - this.s[i]), far = Math.hypot(...cen) > .22 * L || this.legs.some(l => Math.hypot(l.is[0] - l.home[0] - this.s[0], l.is[1] - l.home[1] - this.s[1]) > .4 * L), go = on || Math.hypot(s.v[0], s.v[1]) > .4 * tm || Math.hypot(...this.at) > (this.amp ? .1 : .3) * L || (far && this.calm < .5);
    if (go) { this.hold = null; this.calm = 0; if (!this.amp) { this.amp = 1; this.t = this.duty; } } else if (this.legs.every(l => !l.sw)) this.amp = 0; if (this.amp) this.t += dt / this.T;
    for (const l of this.legs) l.gnd = l.sw || l.f < .05 ? sub(l.gnd, add(s.v, cross(s.w, l.gnd)).map(v => v * dt)) : l.is.slice();
    const [pa, pb, pc] = plane(this.legs.map(l => l.gnd)), tilt = [clip(pb, .45), clip(-pa, .45)].map((v, i) => (1 - c.level) * v + c.level * (i ? -s.g[0] : s.g[1])), n = [-pa, -pb, 1].map(v => v / Math.hypot(pa, pb, 1)), vn = dot(s.v, n);
    this.e = this.e.map((e, i) => on ? clip(e + 1.5 * dt * (want[i] - [s.v[0], s.v[1], s.w[2]][i]), [.45 * this.vmax, .3 * this.vmax, .5][i]) : 0); const cmd = want.map((v, i) => v + this.e[i]), sp = Math.hypot(want[0], want[1]), got = sp > .05 ? (want[0] * s.v[0] + want[1] * s.v[1]) / sp / sp : 1; this.slow = clip(Math.max(0, this.slow + dt * (on && got < .35 ? 1 / tm : -.5 / tm)), 1); // hardly moving although asked to: something is in the way, so step higher
    for (const l of this.legs) { const ph = (this.t + l.ph) % 1; l.u = (ph - this.duty) / (1 - this.duty); l.swing = this.amp > 0 && l.u > 0; if (l.swing && !l.sw && !l.done) { l.sw = true; l.from = l.is.slice(); l.q = l.qm.slice(); } if (!l.swing) l.done = false; }
    const st = this.legs.filter(l => !l.sw), firm = st.filter(l => l.f > .03), use = firm.length ? firm : st;
    const F = up.map(v => v * W); const acc = add(n.map(v => v * (c.kz / tm ** 2 * (this.h + pc * n[2]) - c.dz / tm * vn)), [c.kv / tm * (cmd[0] - s.v[0]), c.kv / tm * (cmd[1] - s.v[1]), 0]); for (let i = 0; i < 3; i++) F[i] += m * clip(acc[i], 6); const I = m * L * L * .32, M = [I * (c.kt / tm ** 2 * tilt[0] - c.dt / tm * s.w[0]), I * (c.kt / tm ** 2 * tilt[1] - c.dt / tm * s.w[1]), I * c.dt / tm * (cmd[2] - s.w[2])];
    const fo = use.length ? share(F, M, use.map(l => l.is), L) : []; use.forEach((l, i) => { const f = fo[i], fn = Math.max(.02 * W, dot(f, n)), t = sub(f, n.map(v => v * dot(f, n))), k = Math.min(1, .6 * fn / (Math.hypot(...t) + 1e-6)); l.F = n.map((v, j) => v * fn + t[j] * k); });
    if (!this.amp && !this.hold) { this.calm = Math.hypot(...s.v) < .06 && Math.hypot(...s.w) < .25 ? this.calm + dt : 0; if (this.calm > .4) this.hold = s.q.slice(); }
    for (const l of this.legs) {
      if (l.sw) {
        const H = l.home, vx = cmd[0] - cmd[2] * H[1], vy = cmd[1] + cmd[2] * H[0], Ts = this.duty * this.T, kv = c.step * Math.sqrt(this.h / 9.81), u = Math.min(1, l.u > 0 ? l.u : 1), sm = x => x * x * (3 - 2 * x), e = sm(u), back = (1 - u) * (1 - this.duty) * this.T, tx = H[0] + this.s[0] + clip(vx * Ts / 2 + kv * (s.v[0] - want[0]), .5 * L), ty = H[1] + this.s[1] + clip(vy * Ts / 2 + kv * (s.v[1] - want[1]), .4 * L), tz = pa * tx + pb * ty + pc, to = [tx + s.v[0] * back, ty + s.v[1] * back, tz]; // the foot already moves with the ground when it lands, and lands softly
        let p = to.map((v, i) => l.from[i] + e * (v - l.from[i])); p = add(p, n.map(v => v * c.lift * (1 + c.more * this.slow) * L * (u < .4 ? sm(u / .4) : 1 - sm((u - .4) / .6)))); if (!l.swing) { l.late = (l.late || 0) + dt; p = add(p, n.map(v => -v * 1.5 * L * l.late)); } else l.late = 0;
        const q0 = l.q; l.q = ikLeg(l.g, p, l.q, 4); l.g.js.forEach((j, i) => { out[j.i] = l.q[i] + clip((l.q[i] - q0[i]) / dt, 20 / tm) * J[j.i].kd / J[j.i].kp; });
        if ((l.swing && l.u > .6 && l.f > .12 && dot(sub(l.is, p), n) > .02 * L) || (!l.swing && (l.f > .06 || l.late > .3 * tm))) { l.sw = false; l.done = l.swing; l.gnd = l.is.slice(); }
      } else if (this.hold) l.g.js.forEach((j, i) => { out[j.i] = this.hold[j.i] - dot(l.J[i], l.F || [0, 0, 0]) / J[j.i].kp; });
      else if (use.includes(l)) l.g.js.forEach((j, i) => { out[j.i] = l.qm[i] + (-dot(l.J[i], l.F) + this.undamp * J[j.i].kd * s.qd[j.i]) / J[j.i].kp; });
      else { l.q = ikLeg(l.g, sub(l.is, n.map(v => v * .06 * L)), l.qm, 3); l.g.js.forEach((j, i) => { out[j.i] = l.q[i]; }); } // nothing under the foot: reach down
    }
    return out;
  }
}
