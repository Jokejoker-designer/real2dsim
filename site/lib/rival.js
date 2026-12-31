// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Autonomous rival transporter (TR) on the opposite half of the 2027 Robocon field, in three difficulty tiers.
// Runs on MuJoCo mocap collision bodies with zero extra free joints, calibrated to any selected URDF robot's
// real manufacturer speed/lift/footprint, and streams live [x,y,z,qw,qx,qy,qz,liftFrac,gripFrac,wheelPhase].
// Head-to-head contact mode: crossing the field and colliding with the rival triggers a physically bounded duel until 0:00.
import { T } from './lang.js';
import { rpyR, quat } from './robot.js';

const r = v => +v.toFixed(5), clip = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const UP = Math.PI / 2, SLOPE = Math.atan2(.6, 3.5), LIFT_LOW = .10;

export const RIVAL_LEVELS = {
  off: { id: 'off', label: () => T('Tắt', 'Off'), mult: 0 },
  easy: { id: 'easy', label: () => T('Dễ', 'Easy'), mult: .65, speed: .78, turn: 1.8, lift: .30, aim: .70, pause: 1.25 },
  medium: { id: 'medium', label: () => T('Chuẩn', 'Standard'), mult: 1.0, speed: 1.25, turn: 2.6, lift: .48, aim: .32, pause: .55 },
  hard: { id: 'hard', label: () => T('Khó', 'Hard'), mult: 1.35, speed: 1.85, turn: 3.6, lift: .75, aim: .14, pause: .25 },
};

export const rivalConfig = (level, spec = null) => {
  const base = RIVAL_LEVELS[level] || RIVAL_LEVELS.off;
  if (!spec || base.id === 'off') return base;
  const spd = spec.speed_ms > 0 ? clip(spec.speed_ms * base.mult, .28, 2.4) : base.speed;
  const lft = spec.lift_ms > 0 ? clip(spec.lift_ms * base.mult, .12, 1.1) : base.lift;
  return { ...base, speed: spd, lift: lft, turn: clip(base.turn * Math.max(.7, spd / 1.2), 1.2, 4.2) };
};

/** MuJoCo XML for the opponent mocap bodies (chassis + moving lift forks). Fork collision geoms stay non-colliding so infinite-mass mocap never catapults dynamic robots; contact forces are bounded in stepDuel(). */
export function rivalXML(playerSide, spec = null) {
  const opp = -playerSide;
  const sx = r(opp * 4.35), sy = -5.15;
  const g = spec?.rival_geom || {}, hx = r(g.halfX || .24), hy = r(g.halfY || .24), hz = r(Math.min(.24, (g.height || .4) / 2)), reach = r(g.reach || .245);
  const duelForks = [
    `<geom name="rival_fork_l" type="box" size="0.11 0.022 0.016" pos="0.115 0.145 0" rgba="0 0 0 0" contype="0" conaffinity="0" group="3"/>`,
    `<geom name="rival_fork_r" type="box" size="0.11 0.022 0.016" pos="0.115 -0.145 0" rgba="0 0 0 0" contype="0" conaffinity="0" group="3"/>`,
    `<geom name="rival_fork_b" type="box" size="0.018 0.18 0.032" pos="0 0 0.01" rgba="0 0 0 0" contype="0" conaffinity="0" group="3"/>`,
  ].join('');
  if (spec?.customMesh) {
    return [
      `    <body name="rival_base" mocap="true" pos="${sx} ${sy} 0" euler="0 0 ${r(UP)}"><geom name="rival_hull" type="box" size="${hx} ${hy} ${hz}" pos="0 0 ${r(hz + .04)}" rgba="0 0 0 0" contype="2" conaffinity="1" group="3"/></body>`,
      `    <body name="rival_lift" mocap="true" pos="${sx} ${r(sy + reach)} ${r(LIFT_LOW)}" euler="0 0 ${r(UP)}">${duelForks}</body>`,
    ].join('\n');
  }
  const accent = opp > 0 ? '.16 .42 .85 1' : '.82 .20 .22 1';
  const deck = '.18 .21 .23 1', steel = '.72 .75 .74 1', tyre = '.11 .12 .12 1', sign = '.97 .77 .14 1';
  const ghost = 'contype="0" conaffinity="0" group="2"', solid = 'contype="2" conaffinity="1" group="2"';
  const wheels = [[.16, .29], [.16, -.29], [-.16, .29], [-.16, -.29]].map(([x, y], i) =>
    `<geom name="rival_w${i}" type="cylinder" size="0.0625 0.02" pos="${x} ${y} 0.0625" euler="1.5707963 0 0" rgba="${tyre}" ${ghost}/>`
  ).join('');
  return [
    `    <body name="rival_base" mocap="true" pos="${sx} ${sy} 0" euler="0 0 ${r(UP)}">`,
    `      <geom name="rival_deck" type="box" size="0.215 0.26 0.05" pos="-0.01 0 0.14" rgba="${deck}" ${solid}/>`,
    `      <geom name="rival_cap" type="box" size="0.16 0.22 0.018" pos="-0.04 0 0.199" rgba="${accent}" ${ghost}/>`,
    `      ${wheels}`,
    `      <geom name="rival_m0" type="box" size="0.01 0.015 0.24" pos="0.19 0.13 0.43" rgba="${steel}" ${ghost}/>`,
    `      <geom name="rival_m1" type="box" size="0.01 0.015 0.24" pos="0.19 -0.13 0.43" rgba="${steel}" ${ghost}/>`,
    `    </body>`,
    `    <body name="rival_lift" mocap="true" pos="${sx} ${r(sy + .22)} ${r(LIFT_LOW)}" euler="0 0 ${r(UP)}">`,
    `      ${duelForks}`,
    `      <geom name="rival_beam" type="box" size="0.015 0.208 0.03" pos="0 0 0" rgba="${steel}" ${ghost}/>`,
    `      <geom name="rival_fl" type="box" size="0.112 0.009 0.015" pos="0.132 0.195 0" rgba="${steel}" ${ghost}/>`,
    `      <geom name="rival_fr" type="box" size="0.112 0.009 0.015" pos="0.132 -0.195 0" rgba="${steel}" ${ghost}/>`,
    `      <geom name="rival_pl" type="box" size="0.08 0.007 0.06" pos="0.165 0.188 0" rgba="${sign}" ${ghost}/>`,
    `      <geom name="rival_pr" type="box" size="0.08 0.007 0.06" pos="0.165 -0.188 0" rgba="${sign}" ${ghost}/>`,
    `    </body>`,
  ].join('\n');
}

/** Surface height and uphill pitch on the opponent's half (flat floor, 3.5 m ramp, and 0.6 m Transfer Area). */
function surface(x, y, opp, yaw, duel = false) {
  if (duel) return { z: 0, pitch: 0 };
  const onLane = Math.abs(x - opp * 3.5) <= .56;
  if (onLane && y <= -.8 && y >= -1.85) return { z: .6, pitch: 0 };
  if (onLane && y > -.8 && y < 2.7) {
    const t = clip((2.7 - y) / 3.5, 0, 1);
    return { z: .6 * t, pitch: SLOPE * Math.sin(yaw) };
  }
  return { z: 0, pitch: 0 };
}

/** Keeps the dueling rival inside the 11x11 m fence and smoothly pushed outside the raised central Level 1 platform. */
function clampDuelPos(x, y) {
  x = clip(x, -5.08, 5.08);
  y = clip(y, -5.08, 5.08);
  const B = 3.36;
  if (Math.abs(x) < B && Math.abs(y) < B) {
    const ex = B - Math.abs(x), ey = B - Math.abs(y);
    if (ex < ey) x = (x >= 0 ? 1 : -1) * B;
    else y = (y >= 0 ? 1 : -1) * B;
  }
  return [x, y];
}

/** Picks an unobstructed steering waypoint around the central Level 1 platform when chasing the player across the field. */
function chaseTarget(rx, ry, px, py) {
  const B = 3.32;
  // If player is up on Level 1, wait at the foot of the ramp on the player's side and taunt
  if (Math.abs(px) < 2.95 && Math.abs(py) < 2.95) {
    const s = px >= 0 ? 1 : -1;
    return [s * 3.55, 3.25, true];
  }
  // Sample midpoint along straight line; if it cuts through Level 1, flank via the nearest corner
  let blocked = false;
  for (let i = 1; i <= 5; i++) {
    const t = i / 6, mx = rx + (px - rx) * t, my = ry + (py - ry) * t;
    if (Math.abs(mx) < B && Math.abs(my) < B) { blocked = true; break; }
  }
  if (!blocked) return [px, py, false];
  const corners = [[3.65, 3.65], [3.65, -3.65], [-3.65, 3.65], [-3.65, -3.65]];
  let best = corners[0], bestD = 1e9;
  for (const c of corners) {
    const d = Math.hypot(c[0] - rx, c[1] - ry) + Math.hypot(px - c[0], py - c[1]);
    if (d < bestD) { bestD = d; best = c; }
  }
  return [best[0], best[1], false];
}

/** Drives the rival mocap bodies through real pickup -> ramp climb -> Transfer Area delivery cycles, plus head-to-head collision duel when provoked. */
export class Rival {
  constructor(match, level, spec = null) {
    this.m = match;
    this.level = level;
    this.spec = spec;
    this.cfg = rivalConfig(level, spec);
    this.reach = spec?.rival_geom?.reach || .245;
    this.hullR = Math.max(.26, Math.hypot(spec?.rival_geom?.halfX || .24, spec?.rival_geom?.halfY || .24) * .85);
    this.playerHullR = Math.max(.26, Math.hypot(match.halfBase || .20, match.halfTrack || .26) + .05);
    this.minSep = this.hullR + this.playerHullR + .04; // bumper-to-bumper clearance so infinite-mass mocap hull never penetrates player chassis
    this.mass = spec?.mass_kg > 0 ? spec.mass_kg : 22;
    this.liftN = spec?.lift_n != null ? Math.max(0, spec.lift_n) : 110;
    this.tyreMu = spec?.tyre_mu ?? .7;
    this.pushN = spec?.push_n != null ? Math.max(0, spec.push_n) : this.tyreMu * this.mass * 9.81;
    this.opp = -match.o.side;
    const { m } = match.sim;
    this.bodyBase = match.mj.mj_name2id(m, 1, 'rival_base');
    this.bodyLift = match.mj.mj_name2id(m, 1, 'rival_lift');
    this.idBase = this.bodyBase >= 0 ? m.body_mocapid[this.bodyBase] : -1;
    this.idLift = this.bodyLift >= 0 ? m.body_mocapid[this.bodyLift] : -1;
    this.forkGeoms = ['rival_fork_l', 'rival_fork_r', 'rival_fork_b'].map(n => match.mj.mj_name2id(m, 5, n)).filter(g => g >= 0);
    this.storage = match.field.zones.find(z => z.id === 'storage' && z.side === this.opp);
    this.transfer = match.field.zones.find(z => z.id === 'transfer' && z.side === this.opp);
    this.reset();
  }

  setForksSolid() {
    // Keep mocap fork geoms non-colliding so infinite-mass mocap never catapults the dynamic player chassis;
    // all bumper push and forklift lever forces are applied explicitly in stepDuel() bounded by real mass & motor limits.
    const { m } = this.m.sim;
    for (const g of this.forkGeoms) { m.geom_contype[g] = 0; m.geom_conaffinity[g] = 0; }
  }

  clearHeave() {
    const b = this.m.who?.top;
    if (b >= 0) this.m.sim.d.xfrc_applied.fill(0, 6 * b, 6 * b + 6);
  }

  reset() {
    this.x = this.opp * 4.35;
    this.y = -5.15;
    this.yaw = UP;
    this.lift = 0;
    this.gripClosed = 0;
    this.wheelPhase = 0;
    this.lastQ = [1, 0, 0, 0];
    this.lastZ = 0;
    this.hold = -1;
    this.target = -1;
    this.delivered = 0;
    this.now = 'wait';
    this.wait = 0;
    this.route = [];
    // Interactive deflection & head-to-head duel state
    this.duel = false;
    this.duelPhase = 'charge';
    this.duelT = 0;
    this.duelScore = { you: 0, rival: 0 };
    this.provokeT = 0;
    this.stunCd = 0;
    this.kvx = 0; this.kvy = 0; this.kw = 0;
    this.hopZ = 0; this.hopVz = 0;
    this.tipPitch = 0; this.tipV = 0; this.tipRoll = 0;
    this.setForksSolid(false);
    this.clearHeave();
    this.sync(true);
  }

  /** Live pose + joint fractions for 3D URDF rendering: [x, y, z, qw, qx, qy, qz, liftFrac, gripFrac, wheelPhase]. */
  poseData() {
    if (this.idBase < 0) return null;
    return new Float32Array([this.x, this.y, this.lastZ, this.lastQ[0], this.lastQ[1], this.lastQ[2], this.lastQ[3], clip(this.lift / .52, 0, 1), this.gripClosed, this.wheelPhase]);
  }

  /** Activates the hidden Forklift Sumo Duel mode for the rest of the match until 0:00. */
  enterDuel() {
    if (this.duel) return;
    // Drop any carried Earth Block cleanly onto the floor
    if (this.hold >= 0) {
      const st = this.m.state[this.hold];
      if (st) st.rivalHeld = false;
      this.hold = -1;
    }
    this.target = -1;
    this.duel = true;
    this.now = 'duel';
    this.duelPhase = 'charge';
    this.duelT = 0;
    this.wait = 0;
    this.setForksSolid(true);
    this.m.say('duel_start');
  }

  /** Triggered when the player tips or flips during duel mode: rival backs off and taunts before charging again. */
  onPlayerFlipped() {
    if (!this.duel) return;
    this.duelScore.rival++;
    this.duelPhase = 'taunt';
    this.duelT = 0;
    this.clearHeave();
    this.m.say('duel_rival', { you: this.duelScore.you, rival: this.duelScore.rival });
  }

  /** Selects the next uncollected opponent Earth Block inside opponent storage (front row, ramp-side, upper layer first). */
  pickBlock() {
    const { things: L, state: S } = this.m, opp = this.opp;
    return L.map((t, k) => ({ t, k, p: this.m.pose(k).p }))
      .filter(({ t, k }) => t.kind === 'earth' && t.side === opp && !S[k].done && !S[k].out && this.m.within(k, this.storage.rect))
      .sort((a, b) => Math.round(2 * (a.p[1] - b.p[1])) || Math.round(5 * opp * (a.p[0] - b.p[0])) || b.p[2] - a.p[2])[0] || null;
  }

  driveTo(tx, ty, dt, back = false, finalYaw = null, spdMult = 1) {
    const dx = tx - this.x, dy = ty - this.y, dist = Math.hypot(dx, dy);
    if (dist < .025) {
      this.x = tx; this.y = ty;
      if (finalYaw == null) return true;
      const err = wrap(finalYaw - this.yaw);
      if (Math.abs(err) < .03) { this.yaw = finalYaw; return true; }
      this.yaw = wrap(this.yaw + clip(err, -this.cfg.turn * spdMult * dt, this.cfg.turn * spdMult * dt));
      return false;
    }
    const moveYaw = Math.atan2(dy, dx), wantYaw = back ? wrap(moveYaw + Math.PI) : moveYaw;
    const err = wrap(wantYaw - this.yaw);
    const turnRate = this.cfg.turn * Math.max(1, spdMult);
    if (Math.abs(err) > (this.duel ? .35 : .14)) {
      this.yaw = wrap(this.yaw + clip(err, -turnRate * dt, turnRate * dt));
      return false;
    }
    this.yaw = wrap(this.yaw + clip(err, -turnRate * dt, turnRate * dt));
    const spd = clip(this.cfg.speed * spdMult, .35, 2.35);
    const step = Math.min(dist, spd * dt);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    this.wheelPhase += (back ? -step : step) / .075;
    return false;
  }

  moveLift(goal, dt, mult = 1) {
    const g = clip(goal, 0, .55), d = g - this.lift;
    if (Math.abs(d) < .004) { this.lift = g; return true; }
    this.lift += clip(d, -this.cfg.lift * mult * dt, this.cfg.lift * mult * dt);
    return false;
  }

  /** Integrates elastic knockback, air hop, and pitch recoil so player hits visibly shove and lift the rival. */
  integratePhysics(dt) {
    if (Math.hypot(this.kvx, this.kvy) > .01) {
      this.x += this.kvx * dt;
      this.y += this.kvy * dt;
      const damp = Math.exp(-5.5 * dt);
      this.kvx *= damp; this.kvy *= damp;
      if (this.duel) [this.x, this.y] = clampDuelPos(this.x, this.y);
      else { this.x = clip(this.x, -5.08, 5.08); this.y = clip(this.y, -5.08, 5.08); }
    } else { this.kvx = 0; this.kvy = 0; }
    if (Math.abs(this.kw) > .01) {
      this.yaw = wrap(this.yaw + this.kw * dt);
      this.kw *= Math.exp(-6.5 * dt);
    } else this.kw = 0;
    if (this.hopZ > 0 || this.hopVz !== 0) {
      this.hopVz -= 9.81 * dt;
      this.hopZ += this.hopVz * dt;
      if (this.hopZ <= 0) {
        this.hopZ = 0;
        this.hopVz = Math.abs(this.hopVz) > .55 ? -this.hopVz * .22 : 0;
      }
    }
    if (Math.abs(this.tipPitch) > 1e-4 || Math.abs(this.tipV) > 1e-4) {
      const acc = -38 * this.tipPitch - 7.5 * this.tipV;
      this.tipV += acc * dt;
      this.tipPitch = clip(this.tipPitch + this.tipV * dt, -.75, .75);
      this.tipRoll *= Math.exp(-6 * dt);
    } else { this.tipPitch = 0; this.tipV = 0; this.tipRoll = 0; }
  }

  /** Checks live player proximity, ramming deflection, counter-scooping, and duel provocation. */
  interactWithPlayer(dt) {
    const s = this.m.sim, { d } = s;
    const px = d.qpos[0], py = d.qpos[1], pz = d.qpos[2];
    const pvx = d.qvel[0], pvy = d.qvel[1];
    const dx = px - this.x, dy = py - this.y, dist = Math.hypot(dx, dy);
    if (this.stunCd > 0) this.stunCd = Math.max(0, this.stunCd - dt);
    if (dist > 1.05 || pz > .52) {
      this.provokeT = Math.max(0, this.provokeT - 1.5 * dt);
      return { px, py, pz, dx, dy, dist };
    }
    const nx = dx / Math.max(dist, 1e-4), ny = dy / Math.max(dist, 1e-4);
    // Closing speed of the player pushing into the rival (-nx, -ny points from player to rival)
    const vInto = -(pvx * nx + pvy * ny);
    const pR = s.state.R, pFx = pR[0], pFy = pR[3];
    const pFace = -(pFx * nx + pFy * ny); // +1 when player's nose/forks point right at rival
    const liftH = this.m.liftJoint ? (this.m.hands.at[this.m.H.indexOf(this.m.liftJoint)] || 0) : 0;
    const liftFrac = this.m.liftJoint ? clip(liftH / Math.max(.2, this.m.liftJoint.hi - this.m.liftJoint.lo), 0, 1) : 0;

    // Physical bumper momentum transfer & strict separation so infinite-mass mocap hull never overlaps player body
    const mP = s.set.mass || 22, mR = this.mass, ratio = mP / (mP + mR);
    if (dist < this.minSep + .10) {
      const push = Math.max(0, vInto);
      if (push > .06) {
        const dv = push * ratio * 4.2 * dt;
        this.kvx = clip(this.kvx - nx * dv, -1.35, 1.35);
        this.kvy = clip(this.kvy - ny * dv, -1.35, 1.35);
        const sideCross = Math.cos(this.yaw) * (-ny) - Math.sin(this.yaw) * (-nx);
        this.kw = clip(this.kw + sideCross * push * ratio * 3.0 * dt, -1.8, 1.8);
      }
      if (dist < this.minSep) {
        const pushOut = (this.minSep - dist) * Math.max(.55, ratio);
        this.x -= nx * pushOut;
        this.y -= ny * pushOut;
        if (this.duel) [this.x, this.y] = clampDuelPos(this.x, this.y);
      }
    }

    // Trigger head-to-head duel when player rams or blocks the rival
    const pLiftN = this.m.power ? (this.m.power.dead ? 0 : Math.max(0, (this.m.power.f.rig.pull || 120) - 25)) : (this.m.liftJoint ? Math.max(0, (this.m.liftJoint.tau || 120) - 20) : 0);
    if (!this.duel) {
      if (dist < this.minSep + .26) this.provokeT += dt * (vInto > .35 ? 2.8 : 1.35);
      if (this.provokeT >= .22 || (dist < this.minSep + .14 && vInto > .50)) this.enterDuel();
    } else if (dist < this.minSep + .14 && this.stunCd <= 0 && this.duelPhase !== 'stun' && pFace > .50 && ((liftFrac > .12 && pLiftN > .42 * mR * 9.81) || vInto > .68)) {
      // Physically bounded momentum shove & forklift tilt on rival (bounded by player mass & real lift force)
      const liftRatio = clip(pLiftN / Math.max(1, mR * 9.81), 0, 1.4);
      const lifted = liftFrac > .12 && liftRatio > .42;
      const vKnock = clip((.62 + .50 * Math.max(0, vInto)) * (2 * ratio), .32, 1.35);
      this.kvx = -nx * vKnock;
      this.kvy = -ny * vKnock;
      this.kw = (Math.cos(this.yaw) * (-ny) - Math.sin(this.yaw) * (-nx) >= 0 ? 1 : -1) * clip(1.6 * ratio, .5, 2.2);
      this.hopVz = lifted ? clip(.58 * liftRatio, .32, 1.05) : clip(.30 * ratio, .15, .45);
      this.tipV = lifted ? -clip(2.6 * liftRatio, 1.4, 3.6) : -clip(1.4 * ratio, .7, 1.8);
      this.tipRoll = (Math.random() - .5) * .18;
      this.duelPhase = 'stun';
      this.duelT = 0;
      this.stunCd = 2.4;
      this.duelScore.you++;
      this.clearHeave();
      this.m.say('duel_you', { you: this.duelScore.you, rival: this.duelScore.rival });
    }
    return { px, py, pz, dx, dy, dist };
  }

  /** Runs the hidden Forklift Sumo Duel state machine until the match timer hits 0:00. */
  stepDuel(dt, info) {
    const { px, py, pz, dx, dy, dist } = info;
    const bPlayer = this.m.who.top;
    const { d } = this.m.sim;
    this.duelT += dt;
    this.clearHeave();

    if (this.duelPhase === 'stun') {
      // Tumble/recover from player hoist, then retreat slightly and charge back in!
      this.gripClosed = 0;
      this.moveLift(.12, dt, 1.2);
      if (this.duelT >= 1.05 && this.hopZ <= .005) {
        this.duelPhase = 'retreat';
        this.duelT = 0;
      }
      return;
    }

    if (this.duelPhase === 'taunt' || this.duelPhase === 'retreat') {
      // Back away from player ~1.1 m while pumping lift & snapping claws in a cheeky challenge
      const nx = dx / Math.max(dist, 1e-4), ny = dy / Math.max(dist, 1e-4);
      const [rx, ry] = clampDuelPos(this.x - nx * .9, this.y - ny * .9);
      if (dist < 1.35 && this.duelT < .95) this.driveTo(rx, ry, dt, true, null, 1.15);
      else {
        const aim = Math.atan2(dy, dx), err = wrap(aim - this.yaw);
        this.yaw = wrap(this.yaw + clip(err, -this.cfg.turn * 1.4 * dt, this.cfg.turn * 1.4 * dt));
      }
      const pump = Math.sin(this.duelT * 11) > 0;
      this.moveLift(pump ? .36 : .08, dt, 2.2);
      this.gripClosed = pump ? 1 : 0;
      if (this.duelT >= (this.duelPhase === 'taunt' ? 1.35 : .85)) {
        this.duelPhase = 'charge';
        this.duelT = 0;
      }
      return;
    }

    if (this.duelPhase === 'scoop') {
      // Physically bounded forklift pry & bumper shove: strictly capped by rival's own lift motor,
      // front-axle tipping moment (0.85 * m_rival * g), and tyre traction — never catapults heavier robots.
      this.gripClosed = 1;
      this.moveLift(.42, dt, 1.2);
      const nx = dx / Math.max(dist, 1e-4), ny = dy / Math.max(dist, 1e-4);
      const rFace = Math.cos(this.yaw) * nx + Math.sin(this.yaw) * ny;
      if (this.duelT < .22 && dist < this.minSep + .14 && rFace > .60 && pz < .38 && !this.m.sim.fallen) {
        const g = 9.81, mP = this.m.sim.set.mass || 22, wP = mP * g, mR = this.mass, wR = mR * g;
        // Max vertical force rival can deliver before its lift motor stalls OR its own rear wheels lift off
        const fzCap = this.liftN > 0 ? Math.min(this.liftN, .85 * wR) : 0;
        const canLiftAxle = fzCap > .45 * wP;
        // Never exceed 1.04 * player weight (smooth edge lift, zero airborne rocket launch)
        const fz = canLiftAxle ? Math.min(fzCap, 1.04 * wP) : fzCap * .55;
        // Horizontal bumper push capped by rival tyre traction & motor force
        const fxy = Math.min(.55 * this.pushN, .38 * wP);
        // Edge-lever tipping moment only when vertical fork force genuinely unloads player's near axle
        const tipTorque = canLiftAxle ? Math.min((fz - .45 * wP) * .26, mP * 1.15) : 0;
        d.xfrc_applied[6 * bPlayer + 0] = nx * fxy;
        d.xfrc_applied[6 * bPlayer + 1] = ny * fxy;
        d.xfrc_applied[6 * bPlayer + 2] = fz;
        d.xfrc_applied[6 * bPlayer + 3] = -ny * tipTorque;
        d.xfrc_applied[6 * bPlayer + 4] = nx * tipTorque;
        // Newton's 3rd Law reaction on the rival: nose pitches down under fork load & recoils back
        const loadShare = clip(fz / Math.max(1, wR), 0, 1);
        this.tipPitch = clip(this.tipPitch + .55 * loadShare * dt, -.4, .22);
        this.kvx = clip(this.kvx - nx * (fxy / mR) * .45 * dt, -1.0, 1.0);
        this.kvy = clip(this.kvy - ny * (fxy / mR) * .45 * dt, -1.0, 1.0);
      }
      if (this.duelT >= .68) {
        this.duelPhase = 'retreat';
        this.duelT = 0;
      }
      return;
    }

    // Default: 'charge' — lower forks and approach to bumper-to-bumper standoff (never drive inside player hull)
    const [tx, ty, waiting] = chaseTarget(this.x, this.y, px, py);
    if (waiting) {
      this.driveTo(tx, ty, dt, false, Math.atan2(dy, dx), 1.0);
      const pump = Math.sin(this.duelT * 8) > 0;
      this.moveLift(pump ? .34 : .05, dt, 1.4);
      this.gripClosed = pump ? 1 : 0;
      return;
    }
    this.moveLift(.01, dt, 1.4);
    this.gripClosed = 0;
    const aim = Math.atan2(dy, dx), angErr = Math.abs(wrap(aim - this.yaw));
    const nx = dx / Math.max(dist, 1e-4), ny = dy / Math.max(dist, 1e-4);
    const goalX = tx === px && ty === py ? px - nx * this.minSep : tx;
    const goalY = tx === px && ty === py ? py - ny * this.minSep : ty;
    if (dist > this.minSep - .01) this.driveTo(goalX, goalY, dt, false, aim, 1.0);
    else this.yaw = wrap(this.yaw + clip(wrap(aim - this.yaw), -this.cfg.turn * dt, this.cfg.turn * dt));
    [this.x, this.y] = clampDuelPos(this.x, this.y);
    if (dist < this.minSep + .12 && angErr < .60 && !this.m.sim.fallen && pz < .38) {
      this.duelPhase = 'scoop';
      this.duelT = 0;
    }
  }

  sync(forward = false) {
    if (this.idBase < 0) return;
    const { d, m } = this.m.sim;
    const { z, pitch } = surface(this.x, this.y, this.opp, this.yaw, this.duel);
    const totalZ = z + this.hopZ;
    const R = rpyR([this.tipRoll, pitch + this.tipPitch, this.yaw]), q = quat(R);
    this.lastZ = totalZ; this.lastQ = q;
    d.mocap_pos.set([this.x, this.y, totalZ], 3 * this.idBase);
    d.mocap_quat.set(q, 4 * this.idBase);
    if (this.idLift >= 0) {
      const cx = this.reach, cz = (this.duel ? .035 : LIFT_LOW) + this.lift;
      d.mocap_pos.set([this.x + R[0] * cx + R[2] * cz, this.y + R[3] * cx + R[5] * cz, totalZ + R[6] * cx + R[8] * cz], 3 * this.idLift);
      d.mocap_quat.set(q, 4 * this.idLift);
    }
    if (this.hold >= 0) {
      const t = this.m.things[this.hold], h = this.m.half[this.hold];
      const bxLocal = this.reach + h, bzLocal = LIFT_LOW + this.lift + .075;
      const bx = this.x + R[0] * bxLocal + R[2] * bzLocal;
      const by = this.y + R[3] * bxLocal + R[5] * bzLocal;
      const bz = totalZ + R[6] * bxLocal + R[8] * bzLocal;
      d.qpos.set([bx, by, bz, q[0], q[1], q[2], q[3]], t.q);
      d.qvel.fill(0, t.v, t.v + 6);
      d.qacc_warmstart.fill(0, t.v, t.v + 6);
    }
    if (forward) this.m.mj.mj_forward(m, d);
  }

  step() {
    if (this.idBase < 0 || this.m.from == null || this.m.over) { this.clearHeave(); return; }
    const dt = this.m.sim.dt, opp = this.opp;
    const info = this.interactWithPlayer(dt);
    this.integratePhysics(dt);

    if (this.duel) {
      this.stepDuel(dt, info);
      this.sync();
      return;
    }

    if (this.wait > 0) { this.wait -= dt; this.sync(); return; }

    if (this.now === 'wait') {
      this.now = 'leave';
      this.route = [[opp * 4.75, -3.2], [opp * 4.75, 3.1]];
    } else if (this.now === 'leave') {
      const wp = this.route[0];
      if (this.driveTo(wp[0], wp[1], dt)) {
        this.route.shift();
        if (!this.route.length) this.now = 'select';
      }
    } else if (this.now === 'select') {
      const pick = this.pickBlock();
      if (!pick) { this.now = 'done'; this.sync(); return; }
      this.target = pick.k;
      this.bx = pick.p[0]; this.by = pick.p[1]; this.bz = pick.p[2];
      this.gripClosed = 0;
      this.now = 'approach';
    } else if (this.now === 'approach') {
      const lifted = this.moveLift(Math.max(0, this.bz - LIFT_LOW - .075), dt);
      const arrived = this.driveTo(this.bx, 3.35, dt, false, UP);
      if (lifted && arrived) this.now = 'enter';
    } else if (this.now === 'enter') {
      const h = this.m.half[this.target];
      if (this.driveTo(this.bx, this.by - h - this.reach - .003, dt, false, UP)) {
        this.now = 'grip';
        this.gripClosed = 1;
        this.wait = this.cfg.aim;
      }
    } else if (this.now === 'grip') {
      const st = this.m.state[this.target];
      if (!st || st.done || st.out) { this.target = -1; this.gripClosed = 0; this.now = 'select'; }
      else {
        this.hold = this.target;
        st.rivalHeld = true;
        this.now = 'lift';
      }
    } else if (this.now === 'lift') {
      if (this.moveLift(Math.min(.52, Math.max(0, this.bz - LIFT_LOW - .075) + .10), dt)) {
        this.now = 'clear';
      }
    } else if (this.now === 'clear') {
      if (this.driveTo(this.bx, 3.55, dt, true)) this.now = 'to_ramp';
    } else if (this.now === 'to_ramp') {
      this.moveLift(.14, dt);
      if (this.driveTo(opp * 3.5, 3.55, dt, false, -UP)) this.now = 'climb';
    } else if (this.now === 'climb') {
      this.moveLift(.12, dt);
      const h = this.m.half[this.hold];
      const tr = this.transfer.rect;
      const goalY = (tr[2] + tr[3]) / 2 + this.reach + h;
      if (this.driveTo(opp * 3.5, goalY, dt, false, -UP)) this.now = 'lower';
    } else if (this.now === 'lower') {
      const h = this.m.half[this.hold];
      if (this.moveLift(Math.max(0, h - LIFT_LOW - .073), dt)) {
        const k = this.hold, t = this.m.things[k], st = this.m.state[k];
        this.hold = -1; this.target = -1; this.gripClosed = 0;
        st.rivalHeld = false;
        st.done = { ok: this.m.sim.t, rival: true };
        this.m.sim.d.qvel.fill(0, t.v, t.v + 6);
        this.delivered++;
        this.m.rivalPoints += this.m.F.match.transfer_points;
        this.m.say('rival_delivered', { points: this.m.rivalPoints, delivered: this.delivered });
        this.wait = this.cfg.pause;
        this.now = 'back';
      }
    } else if (this.now === 'back') {
      this.moveLift(.20, dt);
      if (this.driveTo(opp * 3.5, 3.55, dt, true)) {
        this.now = 'select';
      }
    }
    this.sync();
  }
}
