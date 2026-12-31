// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
// A transporter robot made from a few numbers: four wheels, a lift, two fingers that close from the sides. It comes out as an ordinary URDF, so a team can download it and change it.
// Hands moves every joint that is not a wheel, on the sample robot and on a robot somebody brought.
import { parseXML, fk, add, rot } from './robot.js';
const r = v => +v.toFixed(5), clip = (v, a, b) => Math.max(a, Math.min(b, v));
/** [default, smallest, largest, step]. Metres, kilograms, seconds, newtons. All of them are examples, none was measured on a real robot. */
export const RIG = { mass: [22, 5, 80, .5], frame: [19, 3, 60, .5], width: [.62, .45, 1, .01], wheel: [.0625, .04, .11, .0025], speed: [1.2, .3, 3, .1], torque: [8, .2, 200, .5], stroke: [.5, .2, 1, .01], lift: [.4, .05, 1.5, .05], reach: [.225, .08, .5, .005], opening: [.38, .25, .6, .005], squeeze: [25, 2, 150, 1], pad: [.6, .05, 1.2, .05], hand: [0, 0, 5, .01], pull: [0, 0, 5000, 1], force: [0, 0, 500, 1], nose: [0, 0, 12, .5], bias: [0, -.25, .25, .01], tyre: [.7, .15, 1.1, .05] }; // frame: the weight without motors, battery and regulators, see power.js. hand: motor or cylinders that ride on the lift. pull, force: what the lift and each finger can give, 0 = as guessed here. nose: oversized front actuator/payload mass on the carriage. bias: lateral CoM shift (m). tyre: wheel tyre grip friction.
export const NEW = () => Object.fromEntries(Object.entries(RIG).map(([k, v]) => [k, v[0]]));
export const readRig = o => Object.fromEntries(Object.entries(RIG).map(([k, [d, lo, hi]]) => { const v = Number(o?.[k]); return [k, o?.[k] != null && Number.isFinite(v) ? clip(v, lo, hi) : d]; }));
/** Where the parts of the sample robot are: front: the face behind a block that is held; low: the height of the pads with the lift down. */
export function plan(o) { const L = .43, front = o.front ?? .245, low = o.low ?? Math.max(.1, .5 * PAD[2] + .04), top = low + o.stroke + .05; return { L, front, low, top, shut: o.shut ?? (o.opening / 2 - .05), track: (o.width ?? .62) / 2 - .02, base: .16, deck: (o.wheel ?? .0625) + .0275 }; }
export const THIN = .018; const PAD = [.16, .014, .12]; // a pad, and how thick a finger is with it: it has to fit between two columns of blocks
export function rigURDF(o0) {
  const o = readRig(o0), P = plan(o), baseBeam = 2 + o.hand, small = { wheel: .6, mast: 1.5, beam: baseBeam + o.nose, finger: .35 }, body = Math.max(2, o.mass - 4 * small.wheel - small.mast - small.beam - 2 * small.finger), M = (n, c) => `  <material name="${n}"><color rgba="${c} 1"/></material>`;
  const inertia = (m, [x, y, z]) => `<mass value="${r(m)}"/><inertia ixx="${r(m * (y * y + z * z) / 12)}" iyy="${r(m * (x * x + z * z) / 12)}" izz="${r(m * (x * x + y * y) / 12)}" ixy="0" ixz="0" iyz="0"/>`, at = p => `<origin xyz="${p.map(r).join(' ')}"/>`, box = (s, p, m) => ['visual', 'collision'].map(t => `    <${t}>${at(p)}<geometry><box size="${s.map(r).join(' ')}"/></geometry>${t === 'visual' ? `<material name="${m}"/>` : ''}</${t}>`).join('\n');
  const link = (n, m, whole, mid, parts) => `  <link name="${n}">\n    <inertial>${at(mid)}${inertia(m, whole)}</inertial>\n${parts}\n  </link>`, joint = (n, type, a, b, p, axis, lim, more = '') => `  <joint name="${n}" type="${type}"><parent link="${a}"/><child link="${b}"/>${at(p)}<axis xyz="${axis}"/>${lim ? `<limit ${lim}/>` : ''}${more}</joint>`;
  const W = [], h = .1, z = P.deck + h / 2; for (const [n, x, y] of [['front_left', 1, 1], ['front_right', 1, -1], ['back_left', -1, 1], ['back_right', -1, -1]]) { W.push(`  <link name="${n}_wheel">\n    <inertial><mass value="${small.wheel}"/><inertia ixx="${r(small.wheel * o.wheel ** 2 / 4 + 1e-4)}" iyy="${r(small.wheel * o.wheel ** 2 / 2)}" izz="${r(small.wheel * o.wheel ** 2 / 4 + 1e-4)}" ixy="0" ixz="0" iyz="0"/></inertial>\n${['visual', 'collision'].map(t => `    <${t}><origin rpy="1.5707963 0 0"/><geometry><cylinder radius="${r(o.wheel)}" length="0.04"/></geometry>${t === 'visual' ? '<material name="tyre"/>' : ''}</${t}>`).join('\n')}\n  </link>`, joint(`${n}_wheel_joint`, 'continuous', 'base_link', `${n}_wheel`, [x * P.base, y * P.track, o.wheel], '0 1 0', `effort="${o.torque}" velocity="${r(1.5 * o.speed / o.wheel)}"`)); }
  /* the battery sits at the back, so that the lift in front does not pull the weight off the middle of the wheels; extra nose mass or lateral bias shifts the real CoM off-center */
  const deck = o.width - .1, tall = P.top - P.deck - h, side = o.opening / 2 + THIN / 2, beam = [.03, o.opening + 2 * THIN, .06], F = [o.reach, THIN, .03], sy = s => s * side;
  const backX = -clip((small.mast * .19 + baseBeam * .22 + 2 * small.finger * (.24 + o.reach / 2)) / body, 0, .15);
  const biasY = clip(o.bias, -(deck / 2), deck / 2);
  const noseX = o.nose > 0 ? (o.nose * (.08 + .35 * o.reach)) / small.beam : 0;
  const noseZ = o.nose > 0 ? (o.nose * .07) / small.beam : 0;
  const baseParts = [box([P.L, deck, h], [-.01, 0, z], 'deck'), ...(Math.abs(o.bias) > .015 ? [`    <visual>${at([-.04, clip(o.bias, -(deck / 2 - .055), deck / 2 - .055), z + h / 2 + .035])}<geometry><box size="0.18 0.10 0.07"/></geometry><material name="warn"/></visual>`] : [])].join('\n');
  const noseBox = o.nose > .25 ? `\n    <visual>${at([.055, 0, .065])}<geometry><box size="${r(.07 + .005 * o.nose)} ${r(.14 + .012 * o.nose)} ${r(.07 + .008 * o.nose)}"/></geometry><material name="warn"/></visual>` : '';
  return `<?xml version="1.0"?>
<!-- A sample transporter for ABU Robocon 2027, made by real2Dsim from ${Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ')}. Not measured on a real robot. Apache-2.0. -->
<robot name="transporter">
${M('deck', '.13 .23 .19')}
${M('steel', '.72 .75 .74')}
${M('sign', '.97 .77 .14')}
${M('warn', '.82 .25 .18')}
${M('tyre', '.12 .13 .13')}
${link('base_link', body, [P.L, deck, h], [backX, biasY, z], baseParts)}
${W.join('\n')}
${link('mast', small.mast, [.02, .3, tall], [0, 0, tall / 2], [-1, 1].map(s => box([.02, .03, tall], [0, s * .13, tall / 2], 'steel')).join('\n'))}
${joint('mast_joint', 'fixed', 'base_link', 'mast', [.19, 0, P.deck + h], '0 0 1')}
${link('carriage', small.beam, beam, [noseX, 0, noseZ], box(beam, [0, 0, 0], 'steel') + noseBox)}
${joint('lift', 'prismatic', 'base_link', 'carriage', [.22, 0, P.low], '0 0 1', `lower="0" upper="${r(o.stroke)}" effort="${r(o.pull || Math.max(120, 60 * (small.beam + 2)))}" velocity="${o.lift}"`)}
${['left', 'right'].map((n, i) => { const s = i ? -1 : 1; return `${link(`${n}_finger`, small.finger, [o.reach, THIN, .06], [o.reach / 2, 0, 0], [box(F, [o.reach / 2, 0, 0], 'steel'), box([Math.min(PAD[0], o.reach - .02), PAD[1], PAD[2]], [o.reach - Math.min(PAD[0], o.reach - .02) / 2, -s * (THIN - PAD[1]) / 2, 0], 'sign')].join('\n'))}\n${joint(`grip_${n}`, 'prismatic', 'carriage', `${n}_finger`, [.02, sy(s), 0], `0 ${-s} 0`, `lower="0" upper="${r(P.shut)}" effort="${r(o.force || o.squeeze)}" velocity="0.2"`, i ? '<mimic joint="grip_left"/>' : '')}`; }).join('\n')}
</robot>
`;
}
/** What the file says about each joint beyond parseURDF: its top speed, and the joint it copies. */
function notes(text) { const out = {}; for (const j of parseXML(text).kids.filter(k => k.tag === 'joint')) { const at = t => j.kids.find(k => k.tag === t)?.attr, m = at('mimic'), v = Number(at('limit')?.velocity); out[j.attr.name] = { v: v > 0 ? v : null, like: m ? { joint: m.joint, k: m.multiplier == null ? 1 : +m.multiplier, b: +(m.offset || 0) } : null }; } return out; }
const below = l => [l, ...l.kids.flatMap(below)], heavy = l => below(l).reduce((s, k) => s + (k.inertial?.m || 0), 0);
/** The joints that are not wheels, with what the page has to guess about them. */
export function hands(rob, an) {
  const N = notes(rob.text), W = new Set((an.wheels || []).flatMap(w => [w.i, w.steer?.i, w.idle ? w.swivel : -1])), T0 = fk(rob, rob.joints.map(j => clip(0, j.lo, j.hi)));
  return rob.joints.filter(j => !W.has(j.i)).map(j => { const n = N[j.name] || {}, slide = j.type === 'prismatic', m = heavy(j.link) + .6, E = T0.get(j.link), far = slide ? 0 : Math.max(.05, ...below(j.link).map(l => { const p = T0.get(l), c = l.inertial ? add(p.p, rot(p.R, l.inertial.p)) : p.p; return Math.hypot(c[0] - E.p[0], c[1] - E.p[1], c[2] - E.p[2]); })), tau = j.effort > 0 ? j.effort : slide ? 3 * m * 9.81 : 3 * m * 9.81 * far, kp = tau / (slide ? .01 : .05), I = slide ? m : m * far * far;
    return { i: j.i, name: j.name, slide, lo: j.lo, hi: j.hi, rate: n.v ?? (slide ? .2 : 1.5), like: n.like, tau, kp, kd: 2 * Math.sqrt(kp * I), guess: { effort: !(j.effort > 0), speed: n.v == null }, link: j.link }; });
}
/** Fingers that are geared together in the file (mimic) are geared together in the physics too, so that a block stays in the middle. */
export const gears = H => { const L = H.filter(h => h.like && H.some(k => k.name === h.like.joint)), esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); return L.length ? `  <equality>\n${L.map(h => `    <joint joint1="${esc(h.name)}" joint2="${esc(h.like.joint)}" polycoef="${h.like.b} ${h.like.k} 0 0 0"/>`).join('\n')}\n  </equality>\n` : ''; };
/** setup for sim.js: motors stiff enough to hold a load. H: from hands(). stand: optional map { jointName: radOrM }. */
export const motors = (H, stand = {}) => Object.fromEntries(H.map(h => [h.name, { tau: h.tau, kp: h.kp, kd: h.kd, stand: clip(stand[h.name] ?? 0, h.lo, h.hi) }]));
/** Moves the joints that are not wheels towards their goals, never faster than the file allows. Fits the slot sim.others. */
export class Hands {
  constructor(H, stand = {}) { this.H = H; this.stand = stand; this.by = Object.fromEntries(H.map(h => [h.name, h])); this.reset(); }
  reset() { this.at = this.H.map(h => clip(this.stand[h.name] ?? 0, h.lo, h.hi)); this.goal = this.at.slice(); this.push = this.H.map(() => 0); this.t = null; }
  set(name, v) { const k = this.H.findIndex(h => h.name === name); if (k >= 0 && Number.isFinite(v)) this.goal[k] = clip(v, this.H[k].lo, this.H[k].hi); }
  /** Holding a key: the joint runs at its speed until the key is let go. way: -1, 0, 1 */
  jog(name, way) { const k = this.H.findIndex(h => h.name === name); if (k < 0) return; this.push[k] = way; if (!way) this.goal[k] = this.at[k]; }
  step(sim, target) { const dt = this.t == null ? 0 : Math.max(0, sim.t - this.t); this.t = sim.t; const out = target.slice(); this.H.forEach((h, k) => { if (h.like) return; if (this.push[k]) this.goal[k] = this.push[k] > 0 ? h.hi : h.lo; this.at[k] += clip(this.goal[k] - this.at[k], -h.rate * dt, h.rate * dt); out[h.i] = this.at[k]; });
    this.H.forEach((h, k) => { if (!h.like) return; const s = this.by[h.like.joint]; if (s) { this.at[k] = this.goal[k] = clip(h.like.k * this.at[this.H.indexOf(s)] + h.like.b, h.lo, h.hi); out[h.i] = this.at[k]; } }); return out; }
}
/** How large the robot is right now, along its own axes: { size: [length, width, height], box }. q: joint values. solid: with the solid shapes, or the drawn ones when there are none. */
export function extent(rob, q) {
  const T = fk(rob, q), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of rob.links) { const E = T.get(l); for (const s of l.col.length ? l.col : l.vis) for (const c of points(s)) { const p = add(E.p, rot(E.R, add(s.p, rot(s.R, c)))); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } } } return { lo, hi, size: hi.map((v, i) => v - lo[i]) };
}
const RING = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
function points(s) { // corners of a shape in its own frame, kept for the next call
  if (s.rim) return s.rim; const o = []; if (s.type === 'box') for (const a of [-.5, .5]) for (const b of [-.5, .5]) for (const c of [-.5, .5]) o.push([a * s.size[0], b * s.size[1], c * s.size[2]]); else if (s.type === 'sphere') for (let i = 0; i < 3; i++) for (const a of [-1, 1]) o.push([0, 1, 2].map(k => k === i ? a * s.r : 0)); else if (s.type === 'mesh') { const n = s.tri.length / 3, k = Math.max(1, Math.floor(n / 600)); for (let i = 0; i < n; i += k) o.push([0, 1, 2].map(j => s.tri[3 * i + j] * s.scale[j])); } else for (const [x, y] of RING) for (const z of [-.5, .5]) o.push([x * s.r, y * s.r, z * (s.l + (s.type === 'capsule' ? 2 * s.r : 0))]); return s.rim = o;
}
/** The corners of the robot where it stands: for the areas it may not reach into. pose: { p, R } of its body */
export function outline(rob, q, pose) { const T = fk(rob, q), out = []; for (const l of rob.links) { const E = T.get(l); for (const s of l.col.length ? l.col : l.vis) for (const c of points(s)) out.push(add(pose.p, rot(pose.R, add(E.p, rot(E.R, add(s.p, rot(s.R, c))))))); } return out; }
