// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// One robot in one contest: the field, the loose things, the hands of the robot, an optional autonomous rival, live physical diagnostics, and a referee for the transporter's part of the 2027 rules.
// The referee looks at what touches what. It is an aid for practice, the real referees decide.
import { T } from './lang.js'; import { analyse, quatR, rot, tr } from './robot.js'; import { Sim } from './sim.js'; import { field, inside } from './field.js'; import { hands, motors, gears, Hands, extent, outline } from './rig.js'; import { placePacks, shapes, whose, calm, touch } from './loose.js'; import { Carton } from './carton.js'; import { Power } from './power.js'; import { Rival, rivalXML } from './rival.js';
const LOOK = 10, DRAG_M = .18; // LOOK: 20 ms referee tick. What a carton block stands is in carton.js. DRAG_M: horizontal floor-push fault distance (m).
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
export class Match {
  /** o: { side: 1 blue, -1 red; rival: 'off'|'easy'|'medium'|'hard'; top: [m/s, 0, rad/s]; floor, carton, pad, tyre: friction; bias: lateral CoM shift; size, mass: -1..1 within the tolerance; take: seconds until the builder robot has taken a delivered block, 0 = never; packs: [{ pack, at, yaw }], power: { parts, fit }: real motors and a battery, see power.js, only for the sample robot } */
  constructor(mj, F, rob, o = {}) {
    this.mj = mj; this.F = F; this.o = o = { side: 1, rival: 'off', take: 4, pad: .6, ...o }; const an = this.an = analyse(rob); if (an.kind !== 'wheels') throw new Error(T('Chế độ Robocon mới nhận robot chạy bằng bánh.', 'The Robocon mode takes robots on wheels only, for now.')); const f = this.field = field(F, o), P = placePacks(mj, o.packs || []); this.H = hands(rob, an);
    const hasRival = o.rival && o.rival !== 'off';
    const standMap = Object.fromEntries(Object.entries(o.ready?.joints || {}).filter(([, v]) => v?.stand != null).map(([k, v]) => [k, v.stand]));
    const extra = { ...f.extra, asset: [f.extra.asset, P.asset].filter(Boolean).join('\n'), body: [f.extra.body, P.body, hasRival ? rivalXML(o.side, o.rivalSpec) : ''].filter(Boolean).join('\n'), tail: gears(this.H) }, s = this.sim = new Sim(mj, f.g, rob, { an, friction: o.floor ?? F.friction.floor, setup: { joints: { ...motors(this.H, standMap), ...(o.power && Object.fromEntries(an.wheels.map(w => [w.j.name, { kd: rob.mass * 9.81 * w.r / an.wheels.length / .4 }]))) }, /* every motor follows the asked speed equally closely, a strong one is not a stiffer driver */ ready: { top: o.top || [1, 0, 1.5] } }, extra }); this.rob = rob; this.hands = s.others = new Hands(this.H, standMap);
    const { m } = s, W = this.who = whose(m), names = new Map(f.floors.map(n => [mj.mj_name2id(m, 5, n), n])); this.floors = names; this.things = f.things.map((t, i) => ({ ...t, ...W.free[i + 1] })); this.half = this.things.map(t => t.size / 2); calm(m, W, this.things.length, s.n, F.ball); this.walls = touch(mj, m, W.robot, this.things); m.opt.impratio = 50; // a block that is held does not creep out of the pads
    const halfX = [], halfY = [];
    for (const w of an.wheels) {
      const p = w.j.p || [0, 0, 0]; halfX.push(Math.abs(p[0])); halfY.push(Math.abs(p[1]));
      const k = 6 + w.i, sy = p[1] >= 0 ? 1 : -1, track = Math.max(.12, Math.abs(p[1]) || .29);
      const loadShare = o.bias ? clip(1 + sy * (o.bias / track) * .85, .25, 1.75) : 1;
      const load = rob.mass * 9.81 / an.wheels.length * loadShare;
      if (!m.dof_frictionloss[k]) m.dof_frictionloss[k] = F.friction.rolling * load * w.r;
    } /* what a tyre loses while it rolls, scaled by lateral weight share when off-center */
    this.halfBase = Math.max(an.wheels.length <= 2 ? .20 : .12, ...halfX); this.halfTrack = Math.max(.12, ...halfY);
    this.wheelLinks = an.wheels.map(w => ({ i: w.i, r: w.r, y: w.j.p?.[1] || 0 }));
    if (o.tyre != null && Math.abs(o.tyre - .7) > 1e-4) {
      const wheelBodies = new Set(an.wheels.map(w => W.top + rob.links.indexOf(w.j.link)));
      const floorMu = o.floor ?? F.friction.floor, muEff = clip(floorMu * (o.tyre / .7), .12, 1.2);
      for (let g = 0; g < m.ngeom; g++) if (wheelBodies.has(m.geom_bodyid[g])) { m.geom_friction[3 * g] = muEff; m.geom_priority[g] = 2; }
    }
    const held = new Set(this.H.flatMap(h => { const all = l => [l, ...l.kids.flatMap(all)]; return all(h.link); })), first = W.top; rob.links.forEach((l, i) => { if (held.has(l)) for (let g = 0; g < m.ngeom; g++) if (m.geom_bodyid[g] === first + i) { m.geom_priority[g] = 2; m.geom_condim[g] = 4; this.grip = [...this.grip || [], g]; } }); this.pad(o.pad); this.power = o.power ? new Power(o.power.parts, o.power.fit, s, this.H) : null; // the hands bring their own friction, whatever they hold
    this.liftJoint = this.H.find(h => h.name === 'lift') || this.H.find(h => !h.like) || null;
    this.gripJoint = this.H.find(h => /^grip_/.test(h.name) && !h.like) || null;
    this.allowed = f.zones.filter(z => ['storage', 'transfer', 'spot'].includes(z.id)); this.shared = f.zones.filter(z => ['sky', 'mustika'].includes(z.id)); this.home = f.zones.find(z => z.id === 'start' && z.side === o.side); this.target = f.zones.find(z => z.id === 'transfer' && z.side === o.side);
    this.rival = hasRival ? new Rival(this, o.rival, o.rivalSpec) : null;
    this.place();
  }
  shapes() { return shapes(this.sim.m, this.who.robot, this.mj); }
  pad(mu) { const { m } = this.sim; for (const g of this.grip || []) m.geom_friction[3 * g] = mu; this.o.pad = mu; }
  place() { // everything back to where it was before the start signal
    const [x0, x1, y0, y1] = this.home.rect; this.sim.place((x0 + x1) / 2, (y0 + y1) / 2, Math.PI / 2); this.power?.reset(); this.rested = false; this.from = null; this.over = false; this.points = 0; this.rivalPoints = 0; this.events = []; this.said = 0; this.touch = { ground: false, ramp: false }; this.parked = 0; this.rivalParked = 0; this.was = {}; this.carried = 0; this.duelFlipT = 0; this.duelFlipped = false; this.state = this.things.map(() => ({ held: false, had: false, done: null, out: null, free: 0, how: null, no: false, rivalHeld: false, drag0: null, dragged: false, moved: false })); this.boxes = this.things.map((t, k) => { if (t.shape !== 'cube') return null; const b = new Carton(this.half[k]); b.changed = !!this.boxes; return b; }); this.boxes.forEach((b, k) => b && this.dress(k)); this.seen = null; this.rival?.reset();
  }
  /** The wall the robot meets goes in as far as the cardboard has given way. The box itself keeps its size for everything else. */
  dress(k) { const g = this.walls[k], { m } = this.sim, { size, pos } = this.boxes[k].skin(); if (g < 0) return; m.geom_size.set(size, 3 * g); m.geom_pos.set(pos, 3 * g); }
  /** Where a flat part of the robot lies on a wall, also when it leans a little and carries on one edge only: the largest of the parts that touch. c: the contacts of that wall, their range is replaced here. */
  print(k, axis, c) { const { m, d } = this.sim, { p, R } = this.pose(k), h = this.half[k]; let most = 0; for (const g of c.by) { if (m.geom_type[g] !== 6) continue; const M = d.geom_xmat, o = rot(tr(R), [0, 1, 2].map(i => d.geom_xpos[3 * g + i] - p[i])), e = [0, 0, 0]; for (let j = 0; j < 3; j++) rot(tr(R), [0, 1, 2].map(i => M[9 * g + 3 * i + j])).forEach((v, i) => { e[i] += Math.abs(v) * m.geom_size[3 * g + j]; }); const [i, j] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1], at = v => clip(v / h, -1, 1), a = [o[i] - e[i], o[i] + e[i], o[j] - e[j], o[j] + e[j]].map(at), area = (a[1] - a[0]) * (a[3] - a[2]); if (area > most) { most = area; [c.uMin, c.uMax, c.vMin, c.vMax] = a; } } }
  start() { if (this.from == null) { this.from = this.sim.t; } }
  get clock() { return this.from == null ? 0 : Math.min(this.F.match.seconds, this.sim.t - this.from); }
  say(kind, more = {}) { this.said++; this.events.push({ t: this.clock, kind, ...more }); if (this.events.length > 200) this.events.shift(); }
  once(kind, on, more) { if (on && !this.was[kind]) this.say(kind, more); this.was[kind] = on; }
  rightInDuel() { // pops the player robot upright right where it fell so the head-to-head duel keeps going until 0:00
    const s = this.sim, { d, m } = s, q = d.qpos, R = s.state.R, yaw = Math.atan2(R[3], R[0]);
    const px = clip(q[0], -4.9, 4.9), py = clip(q[1], -4.9, 4.9);
    q[0] = px; q[1] = py; q[2] = Math.max(q[2], 0) + s.set.height + .12;
    q[3] = Math.cos(yaw / 2); q[4] = 0; q[5] = 0; q[6] = Math.sin(yaw / 2);
    d.qvel.fill(0, 0, 6 + s.n);
    s.fallen = false; s.low = 0; this.duelFlipT = 0; this.duelFlipped = false; this.was.fell = false;
    this.mj.mj_forward(m, d);
  }
  step() { const s = this.sim, E = this.power; if (this.over || s.fallen || E?.dead) s.cmd = [0, 0, 0]; if (s.cmd[0] || s.cmd[2]) this.start(); if (E?.f.c.guard && !E.dead) { s.cmd = E.ease(s.cmd); if (E.is === 'rest' && !this.rested) { this.rested = true; this.hands.push.fill(0); this.hands.set('lift', -1e9); } } E?.before(); this.rival?.step(); if (s.step() === false) return false; if (this.rival?.duel && s.fallen && !this.over) { if (!this.duelFlipped) { this.duelFlipped = true; this.rival.onPlayerFlipped(); } this.duelFlipT += s.dt; if (this.duelFlipT >= 2.0) this.rightInDuel(); } if (E) { E.after(); for (const { kind, ...more } of E.news.splice(0)) this.say(kind, more); } if (s.k % LOOK === 0) this.look(); }
  pose(k) { const { d } = this.sim, q = this.things[k].q, a = d.qpos; return { p: [a[q], a[q + 1], a[q + 2]], R: quatR([a[q + 3], a[q + 4], a[q + 5], a[q + 6]]) }; }
  within(k, R) { const { p, R: M } = this.pose(k), h = this.things[k].shape === 'ball' ? [this.half[k], this.half[k]] : [0, 1].map(i => this.half[k] * (Math.abs(M[3 * i]) + Math.abs(M[3 * i + 1]) + Math.abs(M[3 * i + 2]))); return p[0] - h[0] >= R[0] && p[0] + h[0] <= R[1] && p[1] - h[1] >= R[2] && p[1] + h[1] <= R[3]; }
  look() {
    const { sim: s, who, things: L, state: S, o } = this, { d, m } = s, C = d.contact, n = d.ncon, N = L.length;
    const mkWall = () => ({ fn: 0, by: new Set(), uMin: 2, uMax: -2, vMin: 2, vMax: -2 });
    const on = L.map(() => ({ robot: false, floor: false, by: [], bad: null, wall: null })), touch = { ground: false, ramp: false }, thing = g => { const k = who.of[m.geom_bodyid[g]]; return k > 0 && k <= N ? k - 1 : -1; }, pyr = m.opt.cone === 0;
    for (let i = 0; i < n; i++) { const c = C.get(i), a = c.geom1, b = c.geom2, live = c.efc_address >= 0, up = Math.abs(c.frame[2]), x = c.pos[0], y = c.pos[1], z = c.pos[2], fx = c.frame[0], fy = c.frame[1], fz = c.frame[2], addr = c.efc_address, dim = c.dim; c.delete(); if (!live) continue; const A = who.of[m.geom_bodyid[a]], B = who.of[m.geom_bodyid[b]], ka = thing(a), kb = thing(b);
      if (A === 0 || B === 0) { const g = A === 0 ? b : a, k = A === 0 ? kb : ka; if (k >= 0) { on[k].robot = true; if (L[k].shape === 'cube') { const ne = !pyr || dim === 1 ? 1 : 2 * (dim - 1); let fn = 0; for (let e = 0; e < ne; e++) fn += d.efc_force[addr + e] || 0; if (fn > 1) { const { p: bp, R: bR } = this.pose(k), sgn = A === 0 ? 1 : -1, h = Math.max(.05, this.half[k]), nl = rot(tr(bR), [sgn * fx, sgn * fy, sgn * fz]), pl = rot(tr(bR), [x - bp[0], y - bp[1], z - bp[2]]), ax = Math.abs(nl[0]) >= Math.abs(nl[1]) && Math.abs(nl[0]) >= Math.abs(nl[2]) ? 0 : Math.abs(nl[1]) >= Math.abs(nl[2]) ? 1 : 2; const u = clip((ax === 0 ? pl[1] : pl[0]) / h, -1, 1), v = clip((ax === 2 ? pl[1] : pl[2]) / h, -1, 1), slot = (on[k].wall ||= {})[2 * ax + (pl[ax] >= 0 ? 0 : 1)] ||= mkWall(); slot.fn += fn; slot.by.add(A === 0 ? a : b); if (u < slot.uMin) slot.uMin = u; if (u > slot.uMax) slot.uMax = u; if (v < slot.vMin) slot.vMin = v; if (v > slot.vMax) slot.vMax = v; } } } else if (g === 0) touch.ground = true; else if (/^(ramp|stair)/.test(this.floors.get(g) || '')) touch.ramp = true; continue; }
      if (ka >= 0 && kb >= 0) { on[ka].by.push(kb); on[kb].by.push(ka); continue; } const k = ka >= 0 ? ka : kb; if (k < 0) continue; const g = ka >= 0 ? b : a, flat = up > .5; on[k].floor = true; if (flat && L[k].kind === 'earth' && (g === 0 || this.floors.has(g)) && !S[k].rivalHeld && !this.allowed.some(q => (q.side === L[k].side || !q.side) && Math.abs(q.z - z) < .03 && inside(q.rect, x, y, .004))) on[k].bad = [x, y, z];
    }
    this.touch = touch; const seen = new Set(); let carried = 0; // carried: everything that hangs together with the robot and stands on nothing
    for (let k = 0; k < N; k++) if (on[k].robot && !seen.has(k)) { const G = [k]; seen.add(k); for (let i = 0; i < G.length; i++) for (const j of on[G[i]].by) if (!seen.has(j)) { seen.add(j); G.push(j); } if (!G.some(j => on[j].floor)) { carried += G.length; for (const j of G) S[j].had = true; } }
    this.carried = carried; const live = this.from != null && !this.over, dtLook = LOOK * s.dt;
    const gripForce = this.gripJoint ? Math.abs(d.actuator_force[this.gripJoint.i] || 0) : 0;
    for (let k = 0; k < N; k++) { const q = S[k], w = on[k], t = L[k]; if (q.out || q.rivalHeld) continue; if (w.robot) { q.held = true; q.free = s.t; q.how = { ...touch }; if (q.no && !w.floor) q.no = false; } else if (q.held && s.t - q.free > .2) q.held = false;
      // The cardboard gives way under whatever the robot presses with, see carton.js. Two pads against each other press with what the motor of the gripper gives, also while the wall moves away from them.
      const box = this.boxes[k]; if (box && (w.wall || box.walls.some(b => b.load))) {
        const loads = []; for (const [face, c] of Object.entries(w.wall || {})) if (c.fn > 1) { this.print(k, face >> 1, c); const pinch = w.wall[face ^ 1]?.fn > 1, hu = clip((c.uMax - c.uMin) / 2, .08, .9), hv = clip((c.vMax - c.vMin) / 2, .08, .9); loads[face] = { u: (c.uMin + c.uMax) / 2, v: (c.vMin + c.vMax) / 2, hu, hv, N: Math.max(c.fn, pinch ? gripForce : 0) }; }
        const fold = box.step(loads, dtLook); this.dress(k);
        if (fold.length && live && !q.done?.crushed && !q.done?.ok) { const { N: force, limit, v, face } = fold[0]; q.done = { bad: s.t, crushed: true }; this.say('crush', { name: t.name, force: Math.round(force), limit: Math.round(limit), zone: face > 3 ? 'mid' : v < -.25 ? 'low' : v > .25 ? 'high' : 'mid' }); }
      }
      // Dragging fault: bulldozing an Earth Block across the floor instead of lifting it
      if (live && t.kind === 'earth' && t.side === o.side && !q.dragged && !q.done?.ok) {
        const p = this.pose(k).p, low = p[2] - this.half[k];
        if (q.held && low < .025) {
          if (w.floor) q.drag0 ||= [p[0], p[1]];
          if (q.drag0 && Math.hypot(p[0] - q.drag0[0], p[1] - q.drag0[1]) > DRAG_M) { q.dragged = true; this.say('drag', { name: t.name, dist: +Math.hypot(p[0] - q.drag0[0], p[1] - q.drag0[1]).toFixed(2) }); }
        } else if (!q.held || low >= .04) { q.drag0 = null; }
      }
      // Mustika ball bounce/drop detection when knocked off its pillar or dropped while carrying
      if (live && t.kind === 'mustika') {
        const p = this.pose(k).p;
        if (w.robot || Math.hypot(p[0] - t.at[0], p[1] - t.at[1]) > .25) q.moved = true;
        if (q.moved) this.once('mustika', w.floor && p[2] < .25);
      }
      if (t.kind === 'earth' && w.bad && !q.done?.bad && live) { q.done = { ...q.done, bad: s.t }; this.say('failed', { name: t.name, at: w.bad }); }
      if (live && q.had && !q.held && !q.done && !q.no && t.side !== -o.side && this.within(k, this.target.rect)) { const p = this.pose(k).p, v = d.qvel.slice(t.v, t.v + 3); if (p[2] - this.half[k] > this.target.z - .01 && Math.hypot(...v) < .05) { if (q.how?.ground) { q.no = true; this.say('early', { name: t.name }); } else { q.done = { ok: s.t }; this.points += this.F.match.transfer_points; this.say('delivered', { name: t.name, ramp: !!q.how?.ramp }); } } }
      if (q.done && !q.held && ((q.done.bad && s.t - q.done.bad > 2) || (!q.done.bad && o.take > 0 && s.t - q.done.ok > o.take))) { q.out = q.done.bad ? 'failed' : 'taken'; this.aside(k); }
    }
    if (live) { this.once('carry', carried > this.F.limits.transporter_carries, { n: carried }); if (s.k % (5 * LOOK) === 0) this.reach(); if (s.t - this.from >= this.F.match.seconds) { this.over = true; this.say('over'); } if (!this.rival?.duel) this.once('fell', !!s.fallen); }
  }
  aside(k) { const { d } = this.sim, t = this.things[k], isRival = t.side === -this.o.side, side = isRival ? -this.o.side : this.o.side, a = isRival ? this.rivalParked++ : this.parked++, x = side * (6.1 + .42 * Math.floor(a / 12)), y = -5 + .42 * (a % 12); d.qpos.set([x, y, this.half[k] + .001, 1, 0, 0, 0], t.q); d.qvel.fill(0, t.v, t.v + 6); d.qacc_warmstart.fill(0, t.v, t.v + 6); } // behind each team's fence
  reach() { // nothing of the transporter may stand over Level 1 or over the other half, and it may only stretch so far
    const s = this.sim, q = s.state.q, side = this.o.side, one = this.field.solids.find(z => z.name === 'level1').box, e = .005; let over = null; for (const [x, y] of outline(this.rob, q, s.state)) { if (x > one[0] + e && x < one[1] - e && y > one[2] + e && y < one[3] - e) over = 'level1'; else if (side * x < -e && !this.shared.some(z => inside(z.rect, x, y))) over ||= 'half'; } this.once('area', !!over, { over });
    const [l, w, h] = this.stretch = extent(this.rob, q).size, [a, b, c] = this.F.limits.stretched; this.once('size', Math.max(l, w) > a + e || Math.min(l, w) > b + e || h > c + e, { size: [l, w, h] });
  }
  /** Live physical diagnostics for the "Why is it failing?" HUD: gravity-projected CoM inside the wheelbase, lift torque %, wheel slip %, heat/sag and primary cause. */
  diag() {
    const s = this.sim, { m, d } = s, { p, R, v, w } = s.state, E = this.power;
    let mass = 0, wx = 0, wy = 0, wz = 0;
    for (const b of this.who.robot) { const mb = m.body_mass[b]; if (mb > 0) { mass += mb; wx += mb * d.xipos[3 * b]; wy += mb * d.xipos[3 * b + 1]; wz += mb * d.xipos[3 * b + 2]; } }
    for (let k = 0; k < this.things.length; k++) if (this.state[k].held && !this.state[k].out) { const b = this.things[k].body, mb = m.body_mass[b]; if (mb > 0) { mass += mb; wx += mb * d.xipos[3 * b]; wy += mb * d.xipos[3 * b + 1]; wz += mb * d.xipos[3 * b + 2]; } }
    let cx = 0, cy = 0;
    if (mass > 0) {
      const dL = rot(tr(R), [wx / mass - p[0], wy / mass - p[1], wz / mass - p[2]]);
      const gz = Math.min(-.35, -R[8]), tRay = Math.max(0, dL[2]) / (-gz);
      cx = clip((dL[0] + tRay * (-R[6])) / this.halfBase, -1.35, 1.35);
      cy = clip((dL[1] + tRay * (-R[7])) / this.halfTrack, -1.35, 1.35);
    }
    const margin = clip(1 - Math.max(Math.abs(cx), Math.abs(cy)), -.35, 1);
    let liftPct = 0;
    if (this.liftJoint) {
      const idx = this.liftJoint.i, lim = Math.max(1, Math.abs(m.actuator_forcerange[2 * idx + 1]) || this.liftJoint.tau);
      liftPct = Math.min(100, Math.round(100 * Math.abs(d.actuator_force[idx] || 0) / lim));
    }
    let slipSum = 0, slipN = 0;
    for (const wl of this.wheelLinks) {
      const vRim = d.qvel[6 + wl.i] * wl.r, vExp = v[0] - w[2] * wl.y, hi = Math.max(Math.abs(vRim), Math.abs(vExp));
      if (hi > .18) { slipSum += clip(Math.abs(vRim - vExp) / Math.max(.3, hi), 0, 1); slipN++; }
    }
    const slipPct = slipN ? Math.min(100, Math.round(100 * slipSum / slipN)) : 0;
    const pr = E ? E.read() : null;
    const hot = pr ? (pr.throttled || (pr.wheel != null && pr.wheel >= E.f.W.hot - 15) || (pr.lift != null && pr.lift >= E.f.L.hot - 15)) : false;
    const sag = pr ? (pr.volt / E.f.B.cells < 3.55 || pr.sag > 2.2) : false;
    const cause = s.fallen ? 'fallen' : pr?.dead ? 'dead' : hot ? 'hot' : cx > .68 ? 'tip_fwd' : cx < -.68 ? 'tip_back' : Math.abs(cy) > .45 ? 'tip_side' : liftPct >= 92 ? 'lift_stall' : sag ? 'sag' : slipPct >= 28 ? 'slip' : null;
    return { com: [+cx.toFixed(2), +cy.toFixed(2)], margin: +margin.toFixed(2), liftPct, slipPct, wheelT: pr ? Math.round(pr.wheel) : null, liftT: pr ? Math.round(pr.lift) : null, volt: pr ? +pr.volt.toFixed(1) : null, sag: pr ? +pr.sag.toFixed(1) : 0, throttled: !!pr?.throttled, cause };
  }
  /** The checks before the start signal: [{ id, ok, value, limit }] */
  checks() { const q = this.sim.set.joints.map(j => j.stand), E = extent(this.rob, q).size, L = this.F.limits, e = 5e-4; return [{ id: 'length', ok: Math.max(E[0], E[1]) <= L.start[0] + e, value: Math.max(E[0], E[1]), limit: L.start[0] }, { id: 'height', ok: E[2] <= L.start[2] + e, value: E[2], limit: L.start[2] }, { id: 'mass', ok: this.sim.set.mass <= L.mass_both, value: this.sim.set.mass, limit: L.mass_both }, ...(this.power?.f.checks || [])]; }
  /** The cardboard that changed since the last call: body, how many numbers follow, and those numbers from Carton.read(). */
  dents() { const out = []; this.boxes.forEach((b, k) => { if (!b?.changed) return; b.changed = false; const L = b.read(); out.push(this.things[k].body, L.length, ...L); }); return out.length ? Float32Array.from(out) : null; }
  /** Live pose + joint telemetry for rendering the rival's actual URDF + STL meshes. */
  rivalPose() { return this.rival?.poseData() || null; }
  /** Where every body in the drawing is: its number, place and turn. The parts of a pack that stand still are bodies too. */
  poses(out) { const { d, m } = this.sim, B = this.drawn ||= [...new Set(this.shapes().map(o => o.body))].filter(b => b > 0); out ||= new Float32Array(8 * B.length); B.forEach((b, i) => { out[8 * i] = b; out.set(d.xpos.subarray(3 * b, 3 * b + 3), 8 * i + 1); out.set(d.xquat.subarray(4 * b, 4 * b + 4), 8 * i + 4); }); return out; }
  free() { this.sim.free(); }
}
