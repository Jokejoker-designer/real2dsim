// URDF in, a robot ready to stand out: legs found, standing pose searched, motor values taken from the file or guessed (and marked as guessed).
// No dependencies: the page, the MCP server and the tests share this file.
import { T } from './lang.js';
export class RobotError extends Error {}
const PI = Math.PI, num = (s, d = 0) => { const v = parseFloat(s); return Number.isFinite(v) ? v : d; }, nums = (s, d) => { const v = (s || '').trim().split(/\s+/).map(Number); return v.length === d.length && v.every(Number.isFinite) ? v : d.slice(); };
const r6 = v => +v.toFixed(6), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- XML and small matrix helpers
export function parseXML(s) {
  s = s.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/\s+/g, ' ');
  const ent = t => t.replace(/&(lt|gt|amp|quot|apos);/g, (_, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[e]), top = { tag: '', attr: {}, kids: [] }, st = [top], re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let m; while ((m = re.exec(s))) {
    if (m[1]) { if (st.length < 2 || st.at(-1).tag !== m[2]) throw new RobotError(T(`File XML hỏng ở thẻ </${m[2]}>.`, `The XML is broken at the tag </${m[2]}>.`)); st.pop(); continue; }
    const n = { tag: m[2], attr: {}, kids: [] }; for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) n.attr[a[1]] = ent(a[2] ?? a[3]);
    st.at(-1).kids.push(n); if (!m[4]) st.push(n);
  }
  if (st.length !== 1 || !top.kids.length) throw new RobotError(T('File không phải XML hợp lệ.', 'This is not valid XML.')); return top.kids[0];
}
export const mul = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
export const rot = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
export const tr = R => [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(...a);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rpyR = ([r, p, y]) => { const a = Math.cos(r), b = Math.sin(r), c = Math.cos(p), d = Math.sin(p), e = Math.cos(y), f = Math.sin(y); return [e * c, e * d * b - f * a, e * d * a + f * b, f * c, f * d * b + e * a, f * d * a - e * b, -d, c * b, c * a]; };
export const axisR = ([x, y, z], q) => { const c = Math.cos(q), s = Math.sin(q), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
export function quat(R) { const t = R[0] + R[4] + R[8]; let q; if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = [s / 4, (R[7] - R[5]) / s, (R[2] - R[6]) / s, (R[3] - R[1]) / s]; } else if (R[0] > R[4] && R[0] > R[8]) { const s = 2 * Math.sqrt(1 + R[0] - R[4] - R[8]); q = [(R[7] - R[5]) / s, s / 4, (R[1] + R[3]) / s, (R[2] + R[6]) / s]; } else if (R[4] > R[8]) { const s = 2 * Math.sqrt(1 + R[4] - R[0] - R[8]); q = [(R[2] - R[6]) / s, (R[1] + R[3]) / s, s / 4, (R[5] + R[7]) / s]; } else { const s = 2 * Math.sqrt(1 + R[8] - R[0] - R[4]); q = [(R[3] - R[1]) / s, (R[2] + R[6]) / s, (R[5] + R[7]) / s, s / 4]; } return q; }
export const quatR = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];

// ---------- mesh files (STL, OBJ): only corner points are needed here
export function readMesh(name, buf) {
  const u8 = new Uint8Array(buf), ext = name.toLowerCase().split('.').pop();
  if (ext === 'stl') {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = u8.length >= 84 ? dv.getUint32(80, true) : -1;
    if (n >= 0 && 84 + n * 50 <= u8.length + 1 && n > 0) { const p = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) p[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true); return p; }
    const t = new TextDecoder().decode(u8), o = []; for (const m of t.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) o.push(+m[1], +m[2], +m[3]); return new Float32Array(o);
  }
  if (ext === 'obj') { const v = [], o = []; for (const l of new TextDecoder().decode(u8).split('\n')) { const a = l.trim().split(/\s+/); if (a[0] === 'v') v.push([+a[1], +a[2], +a[3]]); else if (a[0] === 'f') { const f = a.slice(1).map(s => { const i = parseInt(s); return v[i < 0 ? v.length + i : i - 1]; }); for (let i = 1; i + 1 < f.length; i++) o.push(...f[0], ...f[i], ...f[i + 1]); } } return new Float32Array(o); }
  return null;
}
const DIRS = (() => { const o = []; for (let i = 0; i < 90; i++) { const z = 1 - 2 * (i + .5) / 90, r = Math.sqrt(1 - z * z), a = i * 2.399963; o.push([r * Math.cos(a), r * Math.sin(a), z]); } return o; })();
function hullPoints(p, s) { const seen = new Map(); for (const d of DIRS) { let b = -1e9, k = 0; for (let i = 0; i < p.length; i += 3) { const v = p[i] * s[0] * d[0] + p[i + 1] * s[1] * d[1] + p[i + 2] * s[2] * d[2]; if (v > b) { b = v; k = i; } } const q = [p[k] * s[0], p[k + 1] * s[1], p[k + 2] * s[2]]; seen.set(q.map(v => v.toFixed(4)).join(), q); } return [...seen.values()]; }

// ---------- URDF
const base = f => f.split(/[\\/]/).pop().toLowerCase();
export function parseURDF(text, meshes = {}) { // meshes: { 'file name in lower case': Float32Array of triangle corners }
  const x = parseXML(text); if (x.tag === 'mujoco') throw new RobotError(T('Đây là file MJCF của MuJoCo. Trang này nhận file URDF.', 'This is a MuJoCo MJCF file. The page takes URDF files.')); if (x.tag !== 'robot') throw new RobotError(T('File không phải URDF: thiếu thẻ <robot>.', 'This is not a URDF file: the <robot> tag is missing.'));
  const all = n => n.kids.flatMap(k => [k, ...all(k)]); if (all(x).some(n => n.tag.startsWith('xacro:'))) throw new RobotError(T('File còn là xacro. Chạy lệnh "xacro robot.urdf.xacro > robot.urdf" rồi thả lại.', 'This file is still xacro. Run "xacro robot.urdf.xacro > robot.urdf" and drop the result.'));
  const kid = (n, t) => n?.kids.find(k => k.tag === t), org = n => { const o = kid(n, 'origin')?.attr || {}; return { p: nums(o.xyz, [0, 0, 0]), R: rpyR(nums(o.rpy, [0, 0, 0])) }; }, warn = [], missing = new Set();
  const colors = {}; for (const m of x.kids.filter(k => k.tag === 'material')) if (kid(m, 'color')) colors[m.attr.name] = nums(kid(m, 'color').attr.rgba, [.7, .7, .7, 1]);
  const shapes = (l, tag) => l.kids.filter(k => k.tag === tag).flatMap(n => {
    const g = kid(n, 'geometry')?.kids[0]; if (!g) return []; const o = org(n), mt = kid(n, 'material'), s = { ...o, type: g.tag, rgba: mt ? (kid(mt, 'color') ? nums(kid(mt, 'color').attr.rgba, [.7, .7, .7, 1]) : colors[mt.attr.name]) : null };
    if (g.tag === 'box') s.size = nums(g.attr.size, [.05, .05, .05]); else if (g.tag === 'sphere') s.r = num(g.attr.radius, .02); else if (g.tag === 'cylinder' || g.tag === 'capsule') { s.r = num(g.attr.radius, .02); s.l = num(g.attr.length, .1); s.type = g.tag; }
    else if (g.tag === 'mesh') { s.file = base(g.attr.filename || ''); s.scale = nums(g.attr.scale, [1, 1, 1]); s.tri = meshes[s.file]; if (!s.tri?.length) { missing.add(s.file); return []; } } else return []; return [s];
  });
  const links = new Map(); for (const l of x.kids.filter(k => k.tag === 'link')) {
    const i = kid(l, 'inertial'), o = i && org(i), I = kid(i, 'inertia')?.attr; let inertial = null; const m = num(kid(i, 'mass')?.attr.value);
    if (i && m > 0) { const M = [num(I?.ixx), num(I?.ixy), num(I?.ixz), num(I?.ixy), num(I?.iyy), num(I?.iyz), num(I?.ixz), num(I?.iyz), num(I?.izz)]; inertial = { m, p: o.p, I: mul(mul(o.R, M), tr(o.R)) }; }
    links.set(l.attr.name, { name: l.attr.name, inertial, vis: shapes(l, 'visual'), col: shapes(l, 'collision'), kids: [], joint: null });
  }
  if (!links.size) throw new RobotError(T('File URDF không có link nào.', 'The URDF file has no links.'));
  for (const j of x.kids.filter(k => k.tag === 'joint' && kid(k, 'parent'))) {
    const L = links.get(kid(j, 'child')?.attr.link), P = links.get(kid(j, 'parent')?.attr.link); if (!L || !P) throw new RobotError(T(`Khớp "${j.attr.name}" nối tới link không có trong file.`, `Joint "${j.attr.name}" connects to a link that is not in the file.`));
    let t = j.attr.type; if (t === 'floating' || t === 'planar') { warn.push(T(`Khớp "${j.attr.name}" kiểu ${t} được giữ cố định.`, `Joint "${j.attr.name}" of type ${t} is held fixed.`)); t = 'fixed'; } const lim = kid(j, 'limit')?.attr || {}, a = nums(kid(j, 'axis')?.attr.xyz, [1, 0, 0]), n = len(a) || 1; if (kid(j, 'mimic')) warn.push(T(`Khớp "${j.attr.name}" có mimic, trang này bỏ qua mimic.`, `Joint "${j.attr.name}" uses mimic, which the page ignores.`));
    const lo = num(lim.lower), hi = num(lim.upper), free = t === 'continuous' || !(hi > lo); L.joint = { name: j.attr.name, type: t, ...org(j), axis: a.map(v => v / n), lo: free ? -PI : lo, hi: free ? PI : hi, free, effort: num(lim.effort), damping: num(kid(j, 'dynamics')?.attr.damping) }; L.parent = P; P.kids.push(L);
  }
  const roots = [...links.values()].filter(l => !l.parent); if (roots.length !== 1) throw new RobotError(roots.length ? T(`URDF phải có đúng một link gốc, file này có ${roots.length}: ${roots.slice(0, 4).map(l => l.name).join(', ')}.`, `A URDF must have exactly one root link, this file has ${roots.length}: ${roots.slice(0, 4).map(l => l.name).join(', ')}.`) : T('Các khớp nối thành vòng kín, URDF không cho phép.', 'The joints form a closed loop, which URDF does not allow.'));
  let root = roots[0]; const order = []; (function walk(l) { order.push(l); l.kids.forEach(walk); })(root); const joints = order.filter(l => l.joint && l.joint.type !== 'fixed').map((l, i) => Object.assign(l.joint, { link: l, i }));
  if (missing.size) warn.push(T(`Thiếu file hình: ${[...missing].slice(0, 5).join(', ')}${missing.size > 5 ? '…' : ''}. Thả cả thư mục robot để có đủ hình.`, `Missing mesh files: ${[...missing].slice(0, 5).join(', ')}${missing.size > 5 ? '…' : ''}. Drop the whole robot folder to get them all.`));
  const bad = []; for (const l of order) { const I = l.inertial; if (!I) continue; const under = (k, p, R) => [...k.col.length ? k.col : k.vis].flatMap(s => corners(s).map(c => add(p, rot(R, c)))), c = under(l, [0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0, 1]), size = c.length ? Math.max(...c.map(v => len(sub(v, I.p)))) + .02 : .05, M = I.I, d = [M[0], M[4], M[8]], det = M[0] * (M[4] * M[8] - M[5] ** 2) - M[1] * (M[1] * M[8] - M[5] * M[2]) + M[2] * (M[1] * M[5] - M[4] * M[2]); if (!(d.every(v => v > 0) && M[0] * M[4] > M[1] ** 2 && det > 0) || Math.max(...d) > 4 * I.m * size * size) { const s = .4 * I.m * (size * .6) ** 2; I.I = [s, 0, 0, 0, s, 0, 0, 0, s]; bad.push(l.name); } }
  if (bad.length) warn.push(T(`Quán tính của ${bad.length} link không hợp lý (ví dụ "${bad[0]}"), trang thay bằng số ước từ kích thước và khối lượng.`, `The inertia of ${bad.length} links makes no sense (for example "${bad[0]}"). The page uses an estimate from size and mass.`));
  const mass = order.reduce((s, l) => s + (l.inertial?.m || 0), 0); return { name: x.attr.name || 'robot', links: order, root, joints, mass, warn, text };
}

// ---------- kinematics: pose of every link for joint values q
export function fk(rob, q) { const o = new Map([[rob.root, { p: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }]]); for (const l of rob.links) { if (l === rob.root) continue; const P = o.get(l.parent), j = l.joint; let R = mul(P.R, j.R), p = add(P.p, rot(P.R, j.p)); if (j.type === 'prismatic') p = add(p, rot(R, j.axis.map(v => v * q[j.i]))); else if (j.type !== 'fixed') R = mul(R, axisR(j.axis, q[j.i])); o.set(l, { p, R }); } return o; }
const chain = l => { const c = []; for (; l.parent; l = l.parent) if (l.joint.type !== 'fixed') c.unshift(l.joint); return c; };
function corners(s) { if (s.type === 'sphere') return [s.p]; if (s.type === 'mesh') return (s.hull ||= hullPoints(s.tri, s.scale)).map(v => add(s.p, rot(s.R, v))); const h = s.type === 'box' ? s.size.map(v => v / 2) : [s.r * .7, s.r * .7, s.l / 2], o = []; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) o.push(add(s.p, rot(s.R, [a * h[0], b * h[1], c * h[2]]))); return o; }

export function analyse(rob) { // legs, feet, standing pose
  const zero = rob.joints.map(j => clamp(0, j.lo, j.hi)), P0 = fk(rob, zero), under = l => [l, ...l.kids.filter(k => k.joint.type === 'fixed').flatMap(under)], moving = l => l.kids.some(k => k.joint.type !== 'fixed' || moving(k)); let legs = [];
  for (const j of rob.joints) { if (moving(j.link)) continue; const js = chain(j.link).filter(k => k.type !== 'prismatic'); if (js.length < 2) continue; legs.push({ js, end: j.link }); }
  for (const g of legs) { // foot = the point of the last moving part farthest from its joint
    const E = P0.get(g.end), at = []; for (const l of under(g.end)) { const T = P0.get(l), rel = v => rot(tr(E.R), sub(add(T.p, rot(T.R, v)), E.p)); for (const s of l.col) if (s.type === 'sphere') at.push({ p: rel(s.p), r: s.r, d: len(rel(s.p)) + s.r, ball: 1 }); else for (const c of corners(s)) at.push({ p: rel(c), r: 0, d: len(rel(c)) }); if (l !== g.end) at.push({ p: rel([0, 0, 0]), r: 0, d: len(rel([0, 0, 0])) - 1e-6, org: 1 }); }
    if (!at.length) for (const l of under(g.end)) for (const s of l.vis) for (const c of corners(s)) at.push({ p: rot(s.R, c), r: 0, d: len(c) }); at.sort((a, b) => b.d - a.d); const f = at[0] || { p: [0, 0, -.1], r: 0, d: .1 }; const ball = at.find(a => a.ball && a.d > f.d - .02);
    if (ball) Object.assign(g, { foot: ball.p, r: ball.r, has: true }); else { const tip = at.filter(a => !a.org && a.d > f.d - .012), n = tip.length || 1; g.foot = tip.length ? tip.reduce((s, a) => add(s, a.p), [0, 0, 0]).map(v => v / n) : f.p; g.r = 0; g.has = false; }
    g.z0 = add(E.p, rot(E.R, g.foot))[2];
  }
  if (legs.length > 4) legs = legs.sort((a, b) => a.z0 - b.z0).slice(0, 4);
  const used = new Set(legs.flatMap(g => g.js)), stand = zero.slice(), W = (g, q) => { const T = fkLeg(g, q); return T; };
  for (const g of legs) { // two joints that swing the foot fore and aft do the standing; sideways joints stay at zero
    const pos = q => W(g, q), z = g.js.map(j => zero[j.i]), ax = g.js.map((_, k) => { const a = axisWorld(g, z, k); return Math.abs(a[1]); }), pit = ax.map((v, k) => [v, k]).filter(v => v[0] > .7).map(v => v[1]).slice(-2); g.hip = originWorld(g, z, pit[0] ?? 0); g.pit = pit; let reach = 0;
    if (pit.length === 2) {
      const [a, b] = pit, A = g.js[a], B = g.js[b], N = 72, val = (j, i) => j.lo + (j.hi - j.lo) * i / N, clip = j => ({ lo: Math.max(j.lo, -PI), hi: Math.min(j.hi, PI) }), ja = clip(A), jb = clip(B), q = z.slice(), T = []; for (let i = 0; i <= N; i++) for (let k = 0; k <= N; k++) { q[a] = val(ja, i); q[b] = val(jb, k); const p = pos(q), d = sub(p, g.hip); reach = Math.max(reach, Math.hypot(d[0], d[2])); T.push([q[a], q[b], d]); }
      const cost = (d, qa, qb, h) => { q[a] = qa; q[b] = qb; const kn = originWorld(g, q, b); return ((d[0]) ** 2 + (d[2] + h) ** 2) / reach ** 2 + .01 * (kn[0] - g.hip[0]) / reach + .0005 * (qa * qa + qb * qb); }; g.solve = frac => { const h = frac * reach; let best = null; for (const t of T) { const c = cost(t[2], t[0], t[1], h); if (!best || c < best[0]) best = [c, t[0], t[1]]; } let s = (ja.hi - ja.lo) / N; for (let it = 0; it < 40; it++, s *= .8) for (const [da, db] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const qa = clamp(best[1] + da, ja.lo, ja.hi), qb = clamp(best[2] + db, jb.lo, jb.hi); q[a] = qa; q[b] = qb; const c = cost(sub(pos(q), g.hip), qa, qb, h); if (c < best[0]) best = [c, qa, qb]; } const o = z.slice(); o[a] = best[1]; o[b] = best[2]; return o; };
    } else { g.solve = () => z.slice(); reach = len(sub(pos(z), g.hip)); } g.reach = reach || .3;
  }
  legs.sort((a, b) => (b.hip[0] - a.hip[0] > .02 ? 1 : a.hip[0] - b.hip[0] > .02 ? -1 : b.hip[1] - a.hip[1])); // front left, front right, back left, back right
  const reach = legs.length ? legs.reduce((s, g) => s + g.reach, 0) / legs.length : .3; return { legs, stand, reach, kind: legs.length === 4 && legs.every(g => g.pit.length === 2) ? 'quad' : legs.length === 2 ? 'biped' : 'other', held: rob.joints.filter(j => !used.has(j)) };
}
function run(g, q, upto) { let p = [0, 0, 0], R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; const path = []; for (let l = g.end; l.parent; l = l.parent) path.unshift(l); let k = 0; for (const l of path) { const j = l.joint; p = add(p, rot(R, j.p)); R = mul(R, j.R); if (j.type === 'revolute' || j.type === 'continuous') { if (k === upto) return { p, R, a: rot(R, j.axis) }; R = mul(R, axisR(j.axis, q[k++])); } } return { p, R }; }
export const fkLeg = (g, q) => { const T = run(g, q, -1); return add(T.p, rot(T.R, g.foot)); }, axisWorld = (g, q, k) => run(g, q, k).a, originWorld = (g, q, k) => run(g, q, k).p;
export const jacLeg = (g, q) => { const p = fkLeg(g, q); return g.js.map((_, k) => { const f = run(g, q, k); return cross(f.a, sub(p, f.p)); }); };
export function ikLeg(g, target, q0, it = 3) { // damped least squares from the last answer
  const q = q0.slice(); for (let n = 0; n < it; n++) { const p = fkLeg(g, q), e = sub(target, p); if (len(e) < 1e-4) break; const J = g.js.map((_, k) => { const f = run(g, q, k); return cross(f.a, sub(p, f.p)); }), A = [0, 0, 0, 0, 0, 0, 0, 0, 0], lam = 1e-4 * g.reach * g.reach + 1e-7; for (const c of J) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[i * 3 + j] += c[i] * c[j]; A[0] += lam; A[4] += lam; A[8] += lam; const y = solve3(A, e); J.forEach((c, k) => { q[k] = clamp(q[k] + clamp(c[0] * y[0] + c[1] * y[1] + c[2] * y[2], -.4, .4), g.js[k].lo, g.js[k].hi); }); } return q;
}
function solve3(m, b) { const d = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]); return [(b[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (b[1] * m[8] - m[5] * b[2]) + m[2] * (b[1] * m[7] - m[4] * b[2])) / d, (m[0] * (b[1] * m[8] - m[5] * b[2]) - b[0] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * b[2] - b[1] * m[6])) / d, (m[0] * (m[4] * b[2] - b[1] * m[7]) - m[1] * (m[3] * b[2] - b[1] * m[6]) + b[0] * (m[3] * m[7] - m[4] * m[6])) / d]; }

// ---------- motors: every value says where it came from
export function setup(rob, an = analyse(rob), o = {}) { // o: { strength: x, stiffness: x, height: 0..1, joints: { name: {tau,kp,kd,stand} } } — what the student changed
  const m = Math.max(rob.mass, .2), need = m * 9.81 * an.reach * .18, mgl = m * 9.81 * an.reach, h = clamp(o.height ?? (an.reach < .28 ? .65 : .75), .4, .95), st = an.stand.slice(); for (const g of an.legs) g.solve(h).forEach((v, k) => { st[g.js[k].i] = v; });
  const inLeg = new Set(an.legs.flatMap(g => g.js)), joints = rob.joints.map(j => { const u = o.joints?.[j.name] || {}, real = j.effort > need * .25 && j.effort < need * 40, tau0 = real ? j.effort : need * 3, tau = u.tau ?? tau0 * (o.strength ?? 1), kp0 = inLeg.has(j) ? Math.min(mgl * 1.3, tau0 / .12) : Math.min(mgl * .5, tau0 / .12), kp = u.kp ?? kp0 * (o.stiffness ?? 1), kd = u.kd ?? .035 * kp * Math.sqrt(an.reach / .43); return { name: j.name, tau: +tau.toPrecision(4), kp: +kp.toPrecision(4), kd: +kd.toPrecision(3), stand: r6(clamp(u.stand ?? st[j.i], j.lo, j.hi)), lo: r6(j.lo), hi: r6(j.hi), from: { tau: u.tau != null ? 'you' : real ? 'URDF' : 'guess', kp: u.kp != null ? 'you' : 'guess', kd: u.kd != null ? 'you' : 'guess', stand: u.stand != null ? 'you' : 'guess' } }; });
  const guessed = joints.filter(j => j.from.tau === 'guess').length, ask = []; if (guessed) ask.push(T(`Mô-men tối đa của động cơ (N·m) cho ${guessed}/${joints.length} khớp: file URDF không ghi hoặc ghi số không hợp lý.`, `Torque limit of the motors (N·m) for ${guessed} of ${joints.length} joints: the URDF gives none, or a number that makes no sense.`)); if (joints.some(j => j.from.kp === 'guess')) ask.push(T('Độ cứng kp và độ cản kd của bộ điều khiển khớp: URDF không bao giờ có hai số này.', 'Stiffness kp and damping kd of the joint controller: a URDF never holds these two.')); if (!rob.links.some(l => l.inertial)) ask.push(T('Khối lượng: file không có, trang ước theo thể tích.', 'Mass: not in the file, estimated from the volume.'));
  const Q = joints.map(j => j.stand), low = an.legs.length ? Math.min(...an.legs.map(g => fkLeg(g, g.js.map(j => Q[j.i]))[2] - g.r)) : -.3; return { robot: rob.name, mass: +rob.mass.toFixed(3), leg: +an.reach.toFixed(3), kind: an.kind, height: r6(-low), armature: r6(.0036 * m * an.reach ** 2), feet: an.legs.map(g => ({ joint: g.js.at(-1).name, at: g.foot.map(r6) })), joints, ask };
}

// ---------- MuJoCo text
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), f = v => v.map(r6).join(' ');
export function robotXML(rob, an, set, pos = [0, 0, 0], yaw = 0) { // returns { asset, body, actuator }
  const assets = [], R = 'contype="1" conaffinity="0" group="3"', feet = new Map(an.legs.filter(g => !g.has).map(g => [g.end, g])), anyIn = rob.links.some(l => l.inertial), names = new Map([['world', 1]]); let n = 0; const nm = s => { const k = names.get(s) || 0; names.set(s, k + 1); return esc(k ? `${s}_${k}` : s); };
  const geom = s => { const at = `pos="${f(s.p)}" quat="${f(quat(s.R))}"`; if (s.type === 'box') return `<geom type="box" size="${f(s.size.map(v => Math.max(v / 2, 1e-4)))}" ${at} ${R}/>`; if (s.type === 'sphere') return `<geom type="sphere" size="${r6(s.r)}" ${at} ${R}/>`; if (s.type === 'cylinder' || s.type === 'capsule') return `<geom type="${s.type}" size="${r6(s.r)} ${r6(s.l / 2)}" ${at} ${R}/>`; const h = s.hull ||= hullPoints(s.tri, s.scale); if (h.length < 4) return ''; const id = `hull${n++}`; assets.push(`<mesh name="${id}" vertex="${h.map(f).join(' ')}"/>`); const c = h.reduce(add, [0, 0, 0]).map(v => v / h.length); return `<geom type="mesh" mesh="${id}" ${at} ${R}/>`; };
  const body = (l, dep) => {
    const j = l.joint, pad = '  '.repeat(dep), o = [`${pad}<body name="${nm(l.name)}" ${l === rob.root ? `pos="${f(pos)}" quat="${f([Math.cos(yaw / 2), 0, 0, Math.sin(yaw / 2)])}"` : `pos="${f(j.p)}" quat="${f(quat(j.R))}"`}>`]; if (l === rob.root) o.push(`${pad}  <freejoint name="free"/>`);
    let I = l.inertial; if (I) { const M = I.I; o.push(`${pad}  <inertial pos="${f(I.p)}" mass="${I.m}" fullinertia="${[M[0], M[4], M[8], M[1], M[2], M[5]].map(v => v.toPrecision(7)).join(' ')}"/>`); }
    else if (l === rob.root ? anyIn : (j.type !== 'fixed' && (anyIn || !l.col.length)) || (j.type === 'fixed' && anyIn)) o.push(`${pad}  <inertial pos="0 0 0" mass="0.001" diaginertia="1e-6 1e-6 1e-6"/>`);
    if (j && j.type !== 'fixed') o.push(`${pad}  <joint name="${esc(j.name)}" type="${j.type === 'prismatic' ? 'slide' : 'hinge'}" axis="${f(j.axis)}"${j.free ? '' : ` range="${r6(j.lo)} ${r6(j.hi)}"`} armature="${set.armature}" damping="${r6(j.damping || 0)}"/>`);
    for (const s of l.col) o.push(`${pad}  ${geom(s)}`); const g = feet.get(l); if (g) { const r = g.r = r6(clamp(an.reach * .05, .008, .03)); o.push(`${pad}  <geom type="sphere" size="${r}" pos="${f(g.foot)}" ${R}/>`); }
    return [...o, ...l.kids.map(k => body(k, dep + 1)), `${pad}</body>`].join('\n');
  };
  const b = body(rob.root, 2), act = set.joints.map(j => `    <position name="${esc(j.name)}" joint="${esc(j.name)}" kp="${j.kp}" kv="${j.kd}" forcerange="${-j.tau} ${j.tau}"/>`).join('\n'); return { asset: assets.join('\n    '), body: b, actuator: act };
}
