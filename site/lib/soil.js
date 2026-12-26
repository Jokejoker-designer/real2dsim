// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Ground that gives way under the feet. Off unless a person picks a soil; the measured ground is never edited.
// A foot keeps its normal MuJoCo contact with the height field. Its push is compared with what the soil carries at that depth, p = k z^n.
// Pushes harder than that lower the few cells under the foot. They never rise again, so a footprint stays until the robot is set down anew.
// The soils are fits to plate tests on ONE DRY SAND packed in different ways (Terramechanics
// Reference Data, UW-Madison, CC BY 4.0, zenodo.org/records/24634640): not mud, not wet, and not measured on this ground.
// kit/real2dsim_env.py holds the same steps in Python: change both together.
import { T } from './lang.js';
export const SOILS = { firm: [1977225.4, .5019], medium: [1924476.1, .6910], loose: [371495.2, .8914] }; // k in Pa/m^n, n
/** Into how many parts each way a cell of the ground is split, so that the cells are about as small as a foot: 3 for 5 cm, 1 for 2 cm. */
export const split = cell => Math.max(1, Math.floor(3 * cell / .05 + .5));
const SOLREF = [.008, 1.05], SOLIMP = [.9, .9, .001], EVERY = 2, TAU = .02, VMAX = .15, VMIN = .02, WINDOW = 3;

/** The same surface on a finer grid: MuJoCo makes two triangles of a cell, split from its lower left to its upper right corner. */
export function finer(g, R = split(g.cell)) {
  const nx = (g.nx - 1) * R + 1, ny = (g.ny - 1) * R + 1, z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = Math.min(g.nx - 2, Math.floor(i / R)), r = Math.min(g.ny - 2, Math.floor(j / R)); z[j * nx + i] = tri(g.z, r * g.nx + c, g.nx, i / R - c, j / R - r); } return { nx, ny, z };
}
const tri = (z, k, nx, a, b) => { const p = z[k], s = z[k + nx + 1]; return a >= b ? p + a * (z[k + 1] - p) + b * (s - z[k + 1]) : p + b * (z[k + nx] - p) + a * (s - z[k + nx]); };

export const LEVELS = { get firm() { return T('Chắc, Go2 đứng yên lún khoảng 5 mm', 'Firm, a standing Go2 sinks about 5 mm'); }, get medium() { return T('Vừa, Go2 đứng yên lún khoảng 9 mm', 'Medium, a standing Go2 sinks about 9 mm'); } }, SOFT = new Set(['cong-truong']); // offered on the page. firm passed every limit; medium missed the page = Python one at 2 of 12 places and is here by the owner's decision

export class Soil {
  constructor(mj, m, d, feet, name) { // feet: [{ geom, r }]
    const [k, n] = SOILS[name], h = m.geom_dataid[0], s = m.hfield_size, p = m.geom_pos; Object.assign(this, { mj, m, d, k, n, name, nr: m.hfield_nrow[h], nc: m.hfield_ncol[h], rx: s[4 * h], ry: s[4 * h + 1], zs: s[4 * h + 2], pos: [p[0], p[1], p[2]] });
    this.dx = 2 * this.rx / (this.nc - 1); this.dy = 2 * this.ry / (this.nr - 1); this.source = Float32Array.from(m.hfield_data.subarray(0, this.nr * this.nc)); this.dt = m.opt.timestep * EVERY; this.zz = [0]; for (let i = 0; i < 400; i++) this.zz.push(1e-5 * (.2 / 1e-5) ** (i / 399));
    this.feet = feet.map(f => ({ ...f, hist: [0, 0, 0], F: 0, cap: this.zz.map(z => this.unit(f.r, z)), off: 0, print: null })); for (const f of feet) { m.geom_solref.set(SOLREF, 2 * f.geom); m.geom_solimp.set(SOLIMP, 5 * f.geom); } this.t = 0; this.prints = [];
  }
  unit(r, z) { // push for k = 1 when the lowest point of the ball is z under the untouched surface
    if (z <= 0) return 0; const a = z < r ? Math.sqrt(2 * r * z - z * z) : r, h = a / 199; let s = 0, was = 0; for (let i = 0; i < 200; i++) { const x = i * h, v = Math.max(0, z - (r - Math.sqrt(Math.max(0, r * r - x * x)))) ** this.n * 2 * Math.PI * x; if (i) s += (was + v) * h / 2; was = v; } return s;
  }
  law(f, F) { const L = f.cap, c = F / this.k, z = this.zz; let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m] < c) a = m + 1; else b = m; } return a === 0 ? 0 : a >= L.length ? z.at(-1) : z[a - 1] + (z[a] - z[a - 1]) * (c - L[a - 1]) / (L[a] - L[a - 1]); }
  sourceZ(x, y) { const u = Math.min(Math.max((x - this.pos[0] + this.rx) / this.dx, 0), this.nc - 1.001), v = Math.min(Math.max((y - this.pos[1] + this.ry) / this.dy, 0), this.nr - 1.001), i = Math.floor(v), j = Math.floor(u); return this.pos[2] + this.zs * tri(this.source, i * this.nc + j, this.nc, u - j, v - i); }
  depth(f) { const p = this.d.geom_xpos, k = 3 * f.geom; return this.sourceZ(p[k], p[k + 1]) - (p[k + 2] - f.r); }
  step() { // after every mj_step
    if (++this.t % EVERY) return; const { d, feet } = this; for (const f of feet) { f.now = 0; f.pen = 0; } const n = d.ncon;
    if (n) { const C = d.contact, ef = d.efc_force; for (let i = 0; i < n; i++) { const c = C.get(i), g1 = c.geom1, g2 = c.geom2, o = g1 === 0 ? g2 : g2 === 0 ? g1 : -1, f = o < 0 ? null : feet.find(q => q.geom === o); if (f) { const R = c.frame, a = c.efc_address; if (a >= 0) f.now += Math.abs(R[2] * ef[a] + (c.dim > 1 ? R[5] * ef[a + 1] + R[8] * ef[a + 2] : 0)); f.pen = Math.max(f.pen, -c.dist * Math.abs(R[2])); } else if (o >= 0 && this.side) this.side(o, c); c.delete(); } C.delete(); }
    this.sink(d.geom_xpos);
  }
  sink(p) { // feet pushing with f.now, f.pen deep in the surface, at p
    const { feet, dt } = this, slot = (this.t / EVERY) % WINDOW;
    for (const f of feet) {
      f.hist[slot] = f.now; const F = f.F = f.hist.slice().sort((a, b) => a - b)[WINDOW >> 1], x = p[3 * f.geom], y = p[3 * f.geom + 1], z = p[3 * f.geom + 2]; // median: a one-step spike must not dig
      const u = (x - this.pos[0] + this.rx) / this.dx, v = (y - this.pos[1] + this.ry) / this.dy, i = Math.round(v), j = Math.round(u); if (i < 2 || i >= this.nr - 2 || j < 2 || j >= this.nc - 2) continue;
      if (F <= 1e-3 || f.now <= 0 || f.pen <= 0) { if (f.print && ++f.off > 8) { this.prints.push(f.print); f.print = null; } continue; }
      const low = z - f.r, depth = this.sourceZ(x, y) - low, want = this.law(f, F, i, j); f.off = 0; if (f.print && Math.hypot(f.print[0] - x, f.print[1] - y) > f.r) { this.prints.push(f.print); f.print = null; } if (depth > .001 && (!f.print || depth > f.print[2])) f.print = [x, y, depth, f.r];
      if (want <= depth) continue; const go = Math.min((want - depth) * dt / TAU, VMAX * dt, Math.max(.4 * f.pen, VMIN * dt)); this.press(i, j, u, v, low + f.pen - go, f.r); // never far away from the foot, never stuck behind a stiff contact
    }
  }
  press(i, j, u, v, base, r) {
    const { dx, dy, nr, nc, zs } = this, q = this.m.hfield_data, reach = 1.42 * Math.max(dx, dy), ri = Math.floor(r / dy) + 3, rj = Math.floor(r / dx) + 3, z0 = this.pos[2];
    for (let a = Math.max(0, i - ri); a < Math.min(nr, i + ri + 1); a++) for (let b = Math.max(0, j - rj); b < Math.min(nc, j + rj + 1); b++) { let s = Math.hypot((a - v) * dy, (b - u) * dx); if (s >= r + reach) continue; s = Math.max(0, s - reach); const e = Math.min(1, Math.max(0, (base + r - Math.sqrt(Math.max(0, r * r - s * s)) - z0) / zs)); if (e < q[a * nc + b]) q[a * nc + b] = e; } // a facet between two cells must not cut into the foot
  }
  rut(a, b) { return (this.source[a * this.nc + b] - this.m.hfield_data[a * this.nc + b]) * this.zs; }
  restore() { this.m.hfield_data.set(this.source); this.prints = []; this.t = 0; for (const f of this.feet) { f.hist.fill(0); f.F = 0; f.off = 0; f.print = null; } }
}
