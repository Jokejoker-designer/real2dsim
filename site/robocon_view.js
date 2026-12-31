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
// Drawing for the Robocon page: the same camera, light and robot as on the main page, with the field and the loose things as MuJoCo knows them.
import * as THREE from './vendor/three/three.module.min.js'; import { View, attachVisuals } from './view.js'; import { analyse, fk } from './lib/robot.js'; import { ArenaKit, attachBallVisual, dentCarton, buildStadium, makeArenaEnv, makeTurnedPillar } from './robocon_arena.js';
const V = THREE.Vector3, FENCE = 5.55, STANDOFF = .85, RAIL_R = FENCE + STANDOFF, RAIL_X0 = .5, RAIL_Y1 = 5.6, RAIL_L1 = RAIL_R - RAIL_X0, RAIL_L2 = RAIL_Y1 + RAIL_R, RAIL_LEN = RAIL_L1 + RAIL_L2, FILLET = .45, DRV_FOV = 52;
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
/** Three quick outside-fence standpoints along the team sideline: 1 Storage corner, 2 Midfield/ramp, 3 Transfer top. */
export const DRIVER_SPOTS = [
  { id: '1', u: .93 },
  { id: '2', u: .73 },
  { id: '3', u: .57 },
];
function solid(o) { // one shape of the physics model
  if (o.type === 6) return new THREE.BoxGeometry(2 * o.size[0], 2 * o.size[1], 2 * o.size[2]); if (o.type === 2) return new THREE.SphereGeometry(o.size[0], 32, 20); if (o.type === 4) return new THREE.SphereGeometry(1, 28, 18).scale(...o.size); if (o.type === 3) return new THREE.CapsuleGeometry(o.size[0], 2 * o.size[1], 8, 20).rotateX(Math.PI / 2); if (o.type === 5) return new THREE.CylinderGeometry(o.size[0], o.size[0], 2 * o.size[1], 40).rotateX(Math.PI / 2);
  if (o.type === 7) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(o.mesh.v, 3)); G.setIndex(new THREE.BufferAttribute(o.mesh.f, 1)); const flat = G.toNonIndexed(); flat.computeVertexNormals(); const P = flat.attributes.position, uv = new Float32Array(2 * P.count); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } const dx = Math.max(1e-4, x1 - x0), dy = Math.max(1e-4, y1 - y0), swap = dx > dy; for (let i = 0; i < P.count; i++) { const ux = (P.getX(i) - x0) / dx, vy = (P.getY(i) - y0) / dy; uv[2 * i] = swap ? vy : ux; uv[2 * i + 1] = swap ? ux : vy; } flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return flat; } return null;
}
/** A point along the two outer fences on one team's half (u = 0..1): start-end edge then sideline edge, strictly outside the 11 m field. */
export function driverRail(u, side = 1) {
  const s = clip(u, 0, 1) * RAIL_LEN, r = FILLET;
  let ax, y, edge;
  if (s < RAIL_L1 - r) { ax = RAIL_X0 + s; y = -RAIL_R; edge = 'start'; }
  else if (s <= RAIL_L1 + r) {
    const a = ((s - (RAIL_L1 - r)) / (2 * r)) * (Math.PI / 2);
    ax = (RAIL_R - r) + r * Math.sin(a); y = -(RAIL_R - r) - r * Math.cos(a); edge = 'corner';
  } else { ax = RAIL_R; y = -RAIL_R + (s - RAIL_L1); edge = 'side'; }
  return { x: side * ax, y, edge, s, len: RAIL_LEN };
}
/** Ideal outside-fence rail parameter u for the driver to pace alongside the transporter robot. */
export function idealDriverU(a, side = 1) {
  const ax = side * a.x, y = a.y;
  if (y < -2.6 && ax < 2.5) return clip((ax + .6 - RAIL_X0) / RAIL_LEN, 0, RAIL_L1 / RAIL_LEN);
  const ty = clip(y - .7, -5.6, 5.0);
  return clip((RAIL_L1 + ty + RAIL_R) / RAIL_LEN, 0, 1);
}
export class Arena extends View {
  constructor(canvas) {
    super(canvas);
    this.ctl.maxDistance = 24; this.ctl.enablePan = true;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.r.setClearColor(0xdbe3e6); this.scene.fog = new THREE.Fog(0xdbe3e6, 26, 66);
    const env = makeArenaEnv(this.r); if (env) this.scene.environment = env;
    this.lights(1.45, 2.05); this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.camera.far = 20; this.sun.shadow.normalBias = .012;
    this.mode = 'follow'; this.side = 1; this.yaw = Math.PI / 2;
    this.drv = { u: .38, eye: 1.65, auto: true, spot: null, look: new V(4.35, -5.15, .25), snap: true };
    this.mount = { p: new V(.21, 0, .71), pitch: .40 };
    this.kit = new ArenaKit();
    this.stadium = buildStadium(this.scene, this.kit);
    this.cartons = new Map();
  }
  /** The robot stands below the middle in chase/overview, while Driver POV (52 deg) and Robot FPV keep a level optical centre. */
  fit() { super.fit(); const b = this.r.domElement.parentElement, w = b.clientWidth, h = b.clientHeight; if (!w || !h) return; if (this.mode === 'driver') { this.cam.fov = DRV_FOV; this.cam.clearViewOffset(); } else if (this.mode === 'fpv') { this.cam.fov = w < h ? 76 : 68; this.cam.clearViewOffset(); } else if (w >= 900 || w > h) this.cam.setViewOffset(w, h, 0, -.14 * h, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  setRobot(rob, set, visuals = null) { super.setRobot(rob, set, visuals); this.mount = this.findMount(rob); this.drv.snap = true; if (this.mode === 'whole') this.fresh = false; }
  /** Picks a clear onboard camera spot above the mast/deck so the chassis never blocks the gripper or the ramp ahead. */
  findMount(rob) {
    let top = .65, front = .21, pitch = .40;
    if (rob?.name === 'transporter') {
      const mast = rob.links.find(l => l.name === 'mast'), mj = rob.joints.find(j => j.link === mast), box = mast?.vis?.[0] || mast?.col?.[0];
      if (mj && box?.size) top = mj.p[2] + box.size[2];
      const z = clip(top + .06, .44, .95);
      return { p: new V(front, 0, z), pitch: z < .55 ? .34 : .40 };
    }
    let hi = .45, fx = .18;
    for (const l of rob?.links || []) for (const s of (l.vis?.length ? l.vis : l.col) || []) {
      const hz = s.type === 'box' ? s.size[2] / 2 : s.type === 'sphere' ? s.r : (s.l || 0) / 2;
      const hx = s.type === 'box' ? s.size[0] / 2 : s.r || 0;
      hi = Math.max(hi, (s.p?.[2] || 0) + hz); fx = Math.max(fx, (s.p?.[0] || 0) + hx * .5);
    }
    return { p: new V(clip(fx, .12, .32), 0, clip(hi + .08, .38, .92)), pitch: .32 };
  }
  setCam(mode, side = this.side) {
    this.side = side; this.mode = mode;
    const free = mode === 'follow' || mode === 'whole';
    this.ctl.enabled = free; this.cam.up.set(0, 0, 1); this.fit();
    if (mode === 'whole') this.above(side);
    else if (mode === 'follow') { this.still = null; this.fresh = true; }
    else if (mode === 'driver') { this.drv.snap = true; this.stepCam(1); }
    else if (mode === 'fpv') this.stepCam(1);
  }
  setSide(side) { if (this.side === side) return; this.side = side; this.drv.snap = true; if (this.mode === 'whole') this.above(side); }
  setDriver({ u, eye, auto, spot } = {}) {
    if (spot != null) {
      const s = DRIVER_SPOTS.find(x => x.id === String(spot));
      if (s) { this.drv.u = s.u; this.drv.auto = false; this.drv.spot = s.id; }
    }
    if (u != null && Number.isFinite(u)) { this.drv.u = clip(u, 0, 1); this.drv.auto = false; this.drv.spot = null; }
    if (auto != null) { this.drv.auto = Boolean(auto); if (this.drv.auto) this.drv.spot = null; }
    if (eye != null && Number.isFinite(eye)) this.drv.eye = clip(eye, 1.55, 1.85);
  }
  /** Moves the driver manually along the outer fence (auto-pace turns off) so right arrow always walks screen-right on both Blue and Red sides. */
  walkDriver(dir, dt) { if (!dir || this.mode !== 'driver') return this.drv.u; this.drv.auto = false; this.drv.spot = null; this.drv.u = clip(this.drv.u + dir * this.side * (2.8 / RAIL_LEN) * dt, 0, 1); return this.drv.u; }
  driverInfo() { const p = driverRail(this.drv.u, this.side); return { ...p, u: this.drv.u, eye: this.drv.eye, auto: this.drv.auto, spot: this.drv.spot, fov: DRV_FOV, dist: Math.hypot(p.x - this.at.x, p.y - this.at.y) }; }
  /** Horizontal unit forward vector [fx, fy] of the active camera on the floor plane, for view-relative (field-centric) driving. */
  viewForward() {
    const d = this._vf ||= new V();
    this.cam.getWorldDirection(d);
    d.z = 0;
    const l = Math.hypot(d.x, d.y);
    return l < 1e-4 ? [Math.cos(this.yaw), Math.sin(this.yaw)] : [d.x / l, d.y / l];
  }
  stepCam(dt) {
    if (this.mode === 'driver') {
      const stepDt = Math.min(.05, dt || .016);
      if (this.drv.auto) {
        const goalU = idealDriverU(this.at, this.side);
        if (this.drv.snap) this.drv.u = goalU;
        else {
          const maxStep = (3.4 / RAIL_LEN) * stepDt;
          const delta = (goalU - this.drv.u) * (1 - Math.exp(-3.2 * stepDt));
          this.drv.u = clip(this.drv.u + clip(delta, -maxStep, maxStep), 0, 1);
        }
      }
      const p = driverRail(this.drv.u, this.side);
      const gx = this.at.x + .16 * Math.cos(this.yaw), gy = this.at.y + .16 * Math.sin(this.yaw), gz = this.at.z + .24;
      if (this.drv.snap) { this.drv.look.set(gx, gy, gz); this.drv.snap = false; }
      else { const k = 1 - Math.exp(-6.5 * stepDt); (this._g ||= new V()).set(gx, gy, gz); this.drv.look.lerp(this._g, k); }
      this.cam.position.set(p.x, p.y, this.drv.eye); this.cam.up.set(0, 0, 1); this.cam.lookAt(this.drv.look);
    } else if (this.mode === 'fpv' && this.bot) {
      const M = this.bot.matrixWorld, { p, pitch } = this.mount;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const eye = (this._fp ||= new V()).copy(p).applyMatrix4(M);
      const aim = (this._fa ||= new V()).set(p.x + cp, p.y, p.z - sp).applyMatrix4(M);
      const up = (this._fu ||= new V()).set(sp, 0, cp).transformDirection(M);
      this.cam.position.copy(eye); this.cam.up.copy(up); this.cam.lookAt(aim);
    }
  }
  /** Renders any parsed URDF (TR, PBR Meshy TR, Clearpath, or user-dropped URDF) as the animated 3D rival robot on the opposite half. */
  setRivalRobot(rob, standMap = {}, oppSide = -1, visuals = null) {
    this.drop(this.rivalBot); this.rivalBot = null; this.rivalRob = null; this.rivalLinks = null; this.rivalMeta = null;
    const seq = this.rivalSeq = (this.rivalSeq || 0) + 1;
    if (!rob) return;
    const an = analyse(rob), X = new THREE.Matrix4();
    const stand = rob.joints.map(j => clip(standMap[j.name] ?? 0, j.lo, j.hi));
    const lowW = an.wheels?.length ? Math.min(...an.wheels.map(w => w.at[2] - w.r)) : 0;
    const zOffset = -lowW;
    const wheelSet = new Set((an.wheels || []).filter(w => !w.idle).map(w => w.i));
    const liftJ = rob.joints.find(j => /^(?:lift|torso_lift_joint)$/i.test(j.name)) || rob.joints.find(j => /lift|elev/i.test(j.name)) || null;
    const gripJs = rob.joints.filter(j => /grip|finger|claw|jaw/i.test(j.name));
    const grp = this.rivalBot = new THREE.Group();
    const links = rob.links.map(l => {
      const L = new THREE.Group(); L.matrixAutoUpdate = false;
      for (const s of l.vis.length ? l.vis : l.col) {
        let G;
        if (s.type === 'box') G = new THREE.BoxGeometry(...s.size);
        else if (s.type === 'cylinder') G = new THREE.CylinderGeometry(s.r, s.r, s.l, 24).rotateX(Math.PI / 2);
        else if (s.type === 'capsule') G = new THREE.CapsuleGeometry(s.r, s.l, 8, 16).rotateX(Math.PI / 2);
        else if (s.type === 'sphere') G = new THREE.SphereGeometry(s.r, 20, 14);
        else if (s.type === 'mesh' && s.tri?.length) { G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(s.tri, 3)); if (s.scale.some(v => v !== 1)) G.scale(...s.scale); G.computeVertexNormals(); }
        if (!G) continue;
        const c = s.rgba || [.75, .77, .76, 1], M = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace), roughness: .55, metalness: .08, side: THREE.DoubleSide }), m = new THREE.Mesh(G, M);
        m.castShadow = true; m.matrixAutoUpdate = false;
        m.matrix.copy(X.set(s.R[0], s.R[1], s.R[2], s.p[0], s.R[3], s.R[4], s.R[5], s.p[1], s.R[6], s.R[7], s.R[8], s.p[2], 0, 0, 0, 1));
        L.add(m);
      }
      grp.add(L); return [l, L];
    });
    // Subtle team-color ring under chassis so player vs rival is clear even in mirror matches (e.g. Stretch 3 vs Stretch 3)
    const ringG = new THREE.RingGeometry(.24, .31, 32);
    const ringM = new THREE.MeshBasicMaterial({ color: oppSide > 0 ? 0x2968d8 : 0xd13438, side: THREE.DoubleSide, transparent: true, opacity: .82 });
    const ring = new THREE.Mesh(ringG, ringM); ring.position.z = lowW + .008; grp.add(ring);
    grp.matrixAutoUpdate = false;
    this.scene.add(grp);
    this.rivalRob = rob; this.rivalLinks = links;
    this.rivalMeta = { stand, zOffset, wheelSet, liftJ, gripJs };
    attachVisuals(links, visuals, () => this.rivalSeq === seq);
    this.putRival(new Float32Array([oppSide * 4.35, -5.15, 0, Math.cos(Math.PI / 4), 0, 0, Math.sin(Math.PI / 4), 0, 0, 0]));
  }
  /** Updates rival URDF root + animated wheel spin, lift elevation, and gripper open/close from worker pose data. */
  putRival(R) {
    if (!this.rivalBot || !this.rivalRob || !R) return;
    const { stand, zOffset, wheelSet, liftJ, gripJs } = this.rivalMeta;
    const q = stand.slice(), liftFrac = R[7] || 0, gripFrac = R[8] || 0, wheelPhase = R[9] || 0;
    for (const i of wheelSet) q[i] = wheelPhase;
    if (liftJ) q[liftJ.i] = liftJ.lo + liftFrac * Math.min(.55, liftJ.hi - liftJ.lo);
    for (const g of gripJs) q[g.i] = g.lo + gripFrac * (g.hi - g.lo);
    this.rivalBot.matrix.makeRotationFromQuaternion(new THREE.Quaternion(R[4], R[5], R[6], R[3])).setPosition(R[0], R[1], R[2] + zOffset);
    const F = fk(this.rivalRob, q);
    for (const [l, L] of this.rivalLinks) { const { p, R: M } = F.get(l); L.matrix.set(M[0], M[1], M[2], p[0], M[3], M[4], M[5], p[1], M[6], M[7], M[8], p[2], 0, 0, 0, 1); }
    this.rivalBot.updateMatrixWorld(true);
  }
  /** Everything inside the 11 m field: PBR painted plywood floors/zones, anti-slip ramps & stairs, Meshy oak pillars, deformable 3-ply cartons, and Meshy Mustika volleyball. */
  field(shapes) {
    if (this.room) {
      const sharedG = new Set(this.kit.baseGeoms.values());
      this.scene.remove(this.room);
      this.room.traverse(k => {
        if (k.userData?.shared) return;
        if (k.geometry && !k.geometry.userData?.shared && !sharedG.has(k.geometry)) k.geometry.dispose();
        if (k.material) (Array.isArray(k.material) ? k.material : [k.material]).forEach(m => { if (m && !m.userData?.shared) m.dispose(); });
      });
      this.room = null;
    }
    const seq = this.fieldSeq = (this.fieldSeq || 0) + 1;
    const R = this.room = new THREE.Group(), looks = new Map(), of = new Map(), cartons = this.cartons = new Map(), skyDone = new Set();
    this.moving = of;
    const kit = this.kit;
    for (const o of shapes) {
      const nm = o.name || '', bnm = o.bname || '';
      // Replace raw 16-box pillar cup rings with a single precision lathe-turned Meshy oak pillar
      if (o.body === 0 && /^(mustika|central)_pillar_\d+$/.test(nm)) continue;
      if (o.body === 0 && /^(mustika|central)_pillar$/.test(nm)) {
        const z0 = o.p[2] - o.size[1], z1 = o.p[2] + o.size[1] + .1;
        const pil = makeTurnedPillar(o.size[0], z0, z1, .09, .1, kit);
        pil.position.set(o.p[0], o.p[1], z0);
        R.add(pil);
        continue;
      }
      // Dynamic Earth Blocks (350 mm) & Sky Blocks (200 mm, split Red/Blue): subdivided beveled PBR corrugated cartons with real-time gripper denting
      if (o.body && (/^earth_/.test(bnm) || /^sky_/.test(bnm))) {
        const isSky = /^sky_/.test(bnm);
        if (isSky && skyDone.has(o.body)) continue;
        if (isSky) skyDone.add(o.body);
        const hx = isSky ? o.size[1] : o.size[0], hy = o.size[1], hz = o.size[2];
        let g = of.get(o.body); if (!g) { g = new THREE.Group(); of.set(o.body, g); R.add(g); }
        const geom = kit.cartonGeom(hx, hy, hz), mat = kit.cartonMaterial(isSky ? 'sky' : 'earth', o.rgba);
        const m = new THREE.Mesh(geom, mat);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
        cartons.set(o.body, { mesh: m, hx, hy, hz, isSky });
        continue;
      }
      // Dynamic Mustika Volleyball: Meshy Mikasa-style stitched yellow/blue PBR sphere (smooth fallback sphere until GLB arrives)
      if (o.body && bnm === 'mustika') {
        let g = of.get(o.body); if (!g) { g = new THREE.Group(); of.set(o.body, g); R.add(g); }
        const fb = new THREE.Mesh(new THREE.SphereGeometry(o.size[0], 28, 18), new THREE.MeshStandardMaterial({ color: 0xffc107, roughness: .48, metalness: .04 }));
        fb.castShadow = true; fb.receiveShadow = true; g.add(fb);
        attachBallVisual(g, 2 * o.size[0], () => this.fieldSeq === seq);
        continue;
      }
      const G = solid(o); if (!G) continue;
      const paint = o.body === 0 && 2 * Math.min(...o.size.slice(0, 3)) < .004;
      const isWood = o.body === 0 && /^(boundary|divider)_/.test(nm);
      const isRamp = o.body === 0 && /^ramp/.test(nm);
      const isStair = o.body === 0 && /^stair/.test(nm);
      const bigFloor = o.body === 0 && (Math.max(o.size[0], o.size[1]) > .85) && (paint || /^(level1|level2|transfer)/.test(nm));
      let M;
      if (isWood) {
        M = kit.fenceMat;
      } else {
        const key = `${o.rgba.map(v => v.toFixed(3)).join()}_${paint ? 'p' : ''}_${isRamp ? 'r' : isStair ? 'st' : bigFloor ? 'f' : 's'}`;
        M = looks.get(key);
        if (!M) {
          const c = new THREE.Color().setRGB(o.rgba[0], o.rgba[1], o.rgba[2], THREE.SRGBColorSpace);
          M = new THREE.MeshStandardMaterial({
            color: c,
            map: isRamp ? kit.rampTex : bigFloor ? kit.plyTex : null,
            roughness: isRamp || isStair ? .78 : bigFloor ? .62 : .58,
            metalness: .04,
            transparent: o.rgba[3] < 1, opacity: o.rgba[3],
          });
          if (paint) Object.assign(M, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
          looks.set(key, M);
        }
      }
      const m = new THREE.Mesh(G, M); m.position.set(...o.p);
      if (paint && o.size[0] * o.size[1] < .1) m.position.z += .0015;
      m.quaternion.set(o.q[1], o.q[2], o.q[3], o.q[0]); m.castShadow = !paint; m.receiveShadow = true;
      if (o.body) {
        let g = of.get(o.body); if (!g) { g = new THREE.Group(); of.set(o.body, g); R.add(g); }
        if (o.type === 6 && o.size[0] > .05) { const E = new THREE.LineSegments(new THREE.EdgesGeometry(G), this.edge ||= new THREE.LineBasicMaterial({ color: 0x17281f, transparent: true, opacity: .38 })); m.add(E); }
        g.add(m);
      } else {
        m.updateMatrix(); m.matrixAutoUpdate = false; R.add(m);
      }
    }
    this.scene.add(R); if (this.mode === 'whole') this.above(this.side); else this.fresh = true; this.drv.snap = true;
  }
  /** What the physics says about the cardboard that changed: body, how many numbers follow, those numbers. See Match.dents() */
  dent(D) { for (let i = 0; i < D.length; i += 2 + D[i + 1]) { const entry = this.cartons?.get(D[i]); if (entry) dentCarton(entry, D.subarray(i + 2, i + 2 + D[i + 1]), this.kit); } }
  /** Updates the live 3D LED stadium scoreboard display with real-time RED/BLUE score and match timer. */
  updateScoreboard(tell, side = this.side, totalSec = 180) { this.stadium?.scoreboard?.update(tell, side, totalSec); }
  place(L) { if (!this.moving) return; for (let i = 0; i < L.length; i += 8) { const g = this.moving.get(L[i]); if (g) { g.position.set(L[i + 1], L[i + 2], L[i + 3]); g.quaternion.set(L[i + 5], L[i + 6], L[i + 7], L[i + 4]); } } }
  /** Blocks the referee took out of the game desaturate cleanly while preserving their crumpled cardboard dent geometry. */
  dead(list) { for (const b of list) { const g = this.moving?.get(b); if (!g || g.userData.dead) continue; g.userData.dead = true; const mat = this.cartons?.has(b) ? this.kit.deadCartonMat : (this.grey ||= new THREE.MeshStandardMaterial({ color: 0x9aa19d, roughness: .85 })); g.traverse(m => { if (m.isMesh) m.material = mat; }); } }
  behind(a, yaw) { this.fresh = false; const t = yaw + .36, L = 3.3; this.ctl.target.copy(a); this.ctl.target.z += .3; this.cam.position.set(a.x - L * Math.cos(t), a.y - L * Math.sin(t), a.z + 1.45); }
  follow(a, yaw) { this.yaw = yaw; if (this.mode === 'follow') super.follow(a, yaw); else { this.at.copy(a); this.sun.target.position.copy(a); } this.sun.position.set(a.x - 3.6, a.y - 2.8, a.z + 8.5); const C = this.sun.shadow.camera; if (C.right !== 5.2) { C.left = C.bottom = -5.2; C.right = C.top = 5.2; C.updateProjectionMatrix(); } }
  draw() { if (this.mode === 'follow' || this.mode === 'whole') return super.draw(); const now = performance.now(), dt = Math.min(.05, Math.max(0, (now - (this.drawn || now)) / 1000)); this.drawn = now; this.stepCam(dt); this.u.eye.value.copy(this.cam.position); this.u.bot.value.copy(this.at); this.r.render(this.scene, this.cam); }
  /** The whole field from above the start side. */
  above(side = 1) { this.fresh = false; this.still = this.at.clone(); const w = this.r.domElement.parentElement, up = w.clientHeight > w.clientWidth, far = up ? 1.5 : 1.04, y = up ? -.7 : -2.3; this.ctl.target.set(side * .3, y, 0); this.cam.position.set(side * (.3 + 5 * far), y - 10.4 * far, 9.8 * far); }
}
