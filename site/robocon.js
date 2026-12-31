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
// The Robocon page: a field, loose blocks and a robot that can grip them. It talks to robocon_worker.js, fills the panels and draws.
import { Arena } from './robocon_view.js'; import { panels, told, doing, unit, tradeUnit, diagText } from './robocon_panels.js'; import { parseURDF, readMesh } from './lib/robot.js'; import { expand, sort, meshesFor } from './lib/intake.js'; import { openPack } from './lib/loose.js'; import { NEW, RIG, readRig, rigURDF, plan } from './lib/rig.js'; import { applyBuild, applyTradeoff, detectBuild, buildById } from './lib/builds.js'; import * as wired from './robocon_power.js'; import { PadReader, bindLabel, updateLiveMonitor } from './robocon_pad.js'; import { PARTS } from './lib/electric.js'; import { readChoice, fit } from './lib/power.js'; import { T, setLang, lang, num } from './lib/lang.js';
const $ = i => document.getElementById(i), pad = new PadReader(), DEF_RIG = JSON.stringify(NEW()), DEF_CHOICE = JSON.stringify(readChoice(PARTS)), S = { F: null, fleet: [], fleetId: 'sample', rivalBot: 'tr_sprint', o: { side: 1, rival: 'medium', size: 0, mass: 0, take: 4 }, rig: NEW(), choice: readChoice(PARTS), own: { top: RIG.speed[0], pad: RIG.pad[0] }, robot: null, made: null, packs: [], log: [], folds: {}, tab: null, cam: 'follow', fieldDrive: false, diagOpen: matchMedia('(min-width: 900px)').matches, pad, err: '', packErr: '', auto: false, closed: false, tell: null };
const roboconDirty = () => !!(S.robot || S.fleetId !== 'sample' || JSON.stringify(S.rig) !== DEF_RIG || JSON.stringify(S.choice) !== DEF_CHOICE);
const roboconAlert = () => !!(!S.choice.gnd || S.tell?.power?.dead || S.tell?.power?.throttled || S.made?.checks?.some(c => !c.ok) || ['dead', 'fallen', 'lift_stall', 'hot'].includes(S.tell?.diag?.cause));
/** Maps our Meshy Aluminum T-slot + Mecanum PBR meshes dynamically onto any parametric TR rig so sample/builds/Motors-lab ALL look like the real 3D robot. */
function trPbrVisuals(rig0) {
  const o = readRig(rig0 || NEW()), P = plan(o), base = 'robots/robocon_tr_meshy/meshes/';
  const sy = (o.width - .10) / .438, ws = o.wheel / .065, tall = P.top - (P.deck + .10), mz = (tall + .10) / .62, fx = o.reach / .20;
  return {
    base_link: { glb: `${base}chassis.glb`, xyz: [-.01, 0, P.deck - .045], scale: [.98, sy, 1] },
    front_left_wheel: { glb: `${base}wheel.glb`, scale: [ws, .86, ws] },
    front_right_wheel: { glb: `${base}wheel.glb`, rpy: [0, 0, Math.PI], scale: [ws, .86, ws] },
    back_left_wheel: { glb: `${base}wheel.glb`, rpy: [0, 0, Math.PI], scale: [ws, .86, ws] },
    back_right_wheel: { glb: `${base}wheel.glb`, scale: [ws, .86, ws] },
    mast: { glb: `${base}mast.glb`, xyz: [0, 0, -.10], scale: [1, 1, mz] },
    left_finger: { glb: `${base}finger.glb`, scale: [fx, 1, 1] },
    right_finger: { glb: `${base}finger.glb`, rpy: [Math.PI, 0, 0], scale: [fx, 1, 1] },
  };
}

// ---------- words
function words(l) { // the file holds English, data-vi and data-vi-label hold Vietnamese
  document.documentElement.lang = l; for (const e of document.querySelectorAll('[data-vi]')) { e.dataset.en ??= e.textContent; e.textContent = e.dataset[l]; } for (const e of document.querySelectorAll('[data-vi-label]')) { e.dataset.enLabel ??= e.getAttribute('aria-label'); e.setAttribute('aria-label', e.dataset[l + 'Label']); }
  const b = $('tongue'), [long, short] = l === 'vi' ? ['English', 'EN'] : ['Tiếng Việt', 'VI']; b.lang = l === 'vi' ? 'en' : 'vi'; b.firstChild.textContent = long; b.lastChild.textContent = short; b.setAttribute('aria-label', `${long} (${short})`);
}
{ let l = new URLSearchParams(location.search).get('lang'); try { l ||= localStorage.getItem('r2d.lang'); } catch { } if (l !== 'vi' && l !== 'en') l = (navigator.languages || [navigator.language]).some(x => /^vi\b/i.test(x)) ? 'vi' : 'en'; setLang(l); words(l); }
$('tongue').onclick = () => { const l = lang() === 'vi' ? 'en' : 'vi'; setLang(l); words(l); try { localStorage.setItem('r2d.lang', l); } catch { } send('lang', { lang: l }); hint(''); syncTooltips(); updateDriverHud(); updateDiagHud(); status(); draw(); };
const label = (e, vi, en) => { if (e.dataset.vi === vi && e.dataset.en === en) return; e.dataset.vi = vi; e.dataset.en = en; e.textContent = e.dataset[lang()]; }, text = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
let hintT; const hint = (t, ms = 6000) => { clearTimeout(hintT); $('hint').textContent = t; $('hint').hidden = !t; if (t && ms) hintT = setTimeout(() => { $('hint').hidden = true; }, ms); };
const loading = t => { $('load').hidden = !t; $('diagHud').hidden = !!t; if (t) label($('loadText'), ...t); };

// ---------- physics thread & unified URDF fleet loader (shared by both player and rival!)
const view = new Arena($('view')), W = new Worker('robocon_worker.js', { type: 'module' }), send = (t, o = {}) => W.postMessage({ t, ...o }); let latest = null, asked = '', later = 0, buildSeq = 0, pendingRivalVisual = null; window.robocon = { S, view };
const urdfCache = new Map();
async function loadCatalogRobot(entry) {
  if (!entry) return null;
  if (entry.group === 'tr') {
    const f = fit(PARTS, readRig({ ...NEW(), ...entry.rig }), readChoice(PARTS, entry.choice)), r = readRig(f.rig);
    const urdf = rigURDF(r);
    return { id: entry.id, name: entry.name, urdf, meshes: {}, setup: { top: [entry.speed_ms, 0, 2.5] }, visuals: trPbrVisuals(r), rob: parseURDF(urdf, {}) };
  }
  if (urdfCache.has(entry.id)) return urdfCache.get(entry.id);
  const baseDir = entry.urdf.replace(/\/[^/]+$/, '/');
  const [urdf, setup] = await Promise.all([
    fetch(entry.urdf).then(r => { if (!r.ok) throw new Error(`URDF ${entry.id}: HTTP ${r.status}`); return r.text(); }),
    entry.setup ? fetch(entry.setup).then(r => r.ok ? r.json() : {}).catch(() => ({})) : Promise.resolve({}),
  ]);
  const meshPaths = [...new Set([...urdf.matchAll(/filename="([^"]+)"/g)].map(m => m[1]))];
  const meshes = {};
  await Promise.all(meshPaths.map(async p => {
    const res = await fetch(baseDir + p);
    if (!res.ok) return;
    const key = p.split(/[\\/]/).pop().toLowerCase(), tri = readMesh(key, await res.arrayBuffer());
    if (tri?.length) meshes[key] = tri;
  }));
  const visuals = setup.visuals ? Object.fromEntries(Object.entries(setup.visuals).map(([k, v]) => [k, { ...v, glb: v.glb ? baseDir + v.glb : null }])) : null;
  const loaded = { id: entry.id, name: entry.name, urdf, meshes, setup, visuals, rob: parseURDF(urdf, meshes) };
  urdfCache.set(entry.id, loaded);
  return loaded;
}
async function resolveRival() {
  if (!S.o.rival || S.o.rival === 'off') return { spec: null, visual: null };
  const trPhysics = (rig0, choice0) => {
    const f = fit(PARTS, readRig(rig0), readChoice(PARTS, choice0)), r = readRig(f.rig);
    const mass = r.mass || 22, mu = r.tyre ?? .7, motorPush = 4 * f.W.peak * f.c.gear * .95 / Math.max(.03, r.wheel);
    return { f, r, mass_kg: mass, lift_n: Math.max(0, (r.pull || 120) - 25), push_n: Math.min(mu * mass * 9.81, motorPush), tyre_mu: mu };
  };
  if (S.rivalBot === 'same') {
    if (S.robot) {
      const entry = S.fleet.find(r => r.id === S.fleetId && r.group === 'real');
      const rob = parseURDF(S.robot.urdf, S.robot.meshes);
      const liftJ = rob.joints.find(j => /lift|elev|raise|mast|nang/i.test(j.name));
      const mass = rob.mass || entry?.mass_kg || 22, liftN = liftJ ? Math.max(0, (liftJ.effort || 120) - 20) : 0;
      const stand = Object.fromEntries(Object.entries(S.robot.setup?.joints || {}).filter(([, v]) => v?.stand != null).map(([k, v]) => [k, v.stand]));
      return {
        spec: { speed_ms: S.own.top, lift_ms: entry?.lift_ms || .35, mass_kg: mass, lift_n: liftN, push_n: .7 * mass * 9.81, tyre_mu: .7, rival_geom: entry?.rival_geom, customMesh: true },
        visual: { rob, stand, visuals: S.robot.visuals || null },
      };
    }
    const p = trPhysics(S.rig, S.choice), urdf = rigURDF(p.r);
    return { spec: { speed_ms: p.r.speed, lift_ms: p.r.lift, mass_kg: p.mass_kg, lift_n: p.lift_n, push_n: p.push_n, tyre_mu: p.tyre_mu, customMesh: true }, visual: { rob: parseURDF(urdf, {}), stand: {}, visuals: trPbrVisuals(p.r) } };
  }
  const entry = S.fleet.find(r => r.id === S.rivalBot);
  if (!entry) return { spec: null, visual: null };
  const loaded = await loadCatalogRobot(entry);
  const stand = Object.fromEntries(Object.entries(loaded.setup?.joints || {}).filter(([, v]) => v?.stand != null).map(([k, v]) => [k, v.stand]));
  let phys;
  if (entry.group === 'tr') {
    phys = trPhysics({ ...NEW(), ...entry.rig }, entry.choice);
  } else {
    const liftJ = loaded.rob.joints.find(j => /lift|elev|raise|mast|nang/i.test(j.name));
    const mass = loaded.rob.mass || entry.mass_kg || 22;
    phys = { mass_kg: mass, lift_n: entry.lift_mm && liftJ ? Math.max(0, (liftJ.effort || 120) - 20) : 0, push_n: .7 * mass * 9.81, tyre_mu: .7 };
  }
  return {
    spec: { speed_ms: entry.speed_ms, lift_ms: entry.lift_ms, mass_kg: phys.mass_kg, lift_n: phys.lift_n, push_n: phys.push_n, tyre_mu: phys.tyre_mu, rival_geom: entry.rival_geom, customMesh: true },
    visual: { rob: loaded.rob, stand, visuals: loaded.visuals || null },
  };
}
W.onerror = e => { loading(null); hint(T(`MuJoCo không chạy được trong trình duyệt này: ${e.message || 'cần bản trình duyệt mới hơn'}`, `MuJoCo does not run in this browser: ${e.message || 'a newer browser is needed'}`), 0); };
/** why: 'robot' or 'pack' when a file of the visitor is new in the scene, so that it can be taken out again if it does not work */
const build = (why = '') => {
  clearTimeout(later);
  later = setTimeout(async () => {
    const seq = ++buildSeq;
    asked = why; S.auto = false;
    try {
      const rv = await resolveRival();
      if (seq !== buildSeq) return;
      pendingRivalVisual = rv.visual;
      send('build', { rig: S.rig, choice: S.choice, robot: S.robot && { urdf: S.robot.urdf, meshes: S.robot.meshes, setup: S.robot.setup }, o: { ...S.o, rivalSpec: rv.spec, take: S.o.take ? 4 : 0, top: S.own.top, pad: S.own.pad, packs: S.packs } });
    } catch (e) { loading(null); hint(e.message || String(e), 6000); }
  }, 120);
};
W.onmessage = ({ data: m }) => {
  if (m.t === 'pose') { latest = m; if (m.D) view.dent?.(m.D); return; } if (m.t === 'engine') return build();
  if (m.t === 'built') { S.made = m; asked = ''; S.log = []; S.closed = false; latest = null; view.setRobot(parseURDF(m.sample ? m.urdf : S.robot.urdf, S.robot?.meshes), m.set, m.sample ? trPbrVisuals(m.rig) : S.robot?.visuals || null); view.field(m.shapes); view.setRivalRobot(pendingRivalVisual?.rob || null, pendingRivalVisual?.stand || {}, -S.o.side, pendingRivalVisual?.visuals || null); view.updateScoreboard?.(null, S.o.side, S.F?.match.seconds ?? 180); loading(null); parts(); status(); return draw(); }
  if (m.t === 'error') { loading(null); if (asked === 'robot') { S.robot = null; S.fleetId = 'sample'; S.err = m.text; build(); open('robot'); } else if (asked === 'pack') { S.packs.pop(); S.packErr = m.text; build(); open('things'); } else hint(m.text, 0); asked = ''; return; }
  if (m.t === 'hand') { S.auto = false; S.closed = (S.tell?.hands[gripper()?.k] || 0) > .004; return status(); }
  if (m.t === 'again') { S.log = []; S.closed = false; view.field(S.made.shapes); view.updateScoreboard?.(null, S.o.side, S.F?.match.seconds ?? 180); return status(); }
  if (m.t === 'tell') { S.tell = m; view.updateScoreboard?.(m, S.o.side, S.F?.match.seconds ?? 180); if (S.tab === 'power' && $('powerNow')) $('powerNow').innerHTML = wired.live(m.power); if (m.events.length) { S.log.push(...m.events); hint(told(m.events.at(-1))); if (S.tab === 'judge') draw(); } if (m.dead.length) view.dead(m.dead); if (m.pilot?.end && S.auto) S.auto = false; if (S.made && S.robot && S.tab === 'robot') S.made.hands.forEach((h, i) => { h.at = m.hands[i]; }); updateDiagHud(); status(); }
};
document.addEventListener('visibilitychange', () => send('pause', { on: document.hidden }));

// ---------- which joint is the lift and which one closes the gripper: by name, then by the way it moves
let lift = null, grip = null; const gripper = () => grip;
function parts() { const H = S.made.hands.map((h, k) => ({ ...h, k })).filter(h => !h.like), by = r => H.find(h => r.test(h.name)); grip = by(/grip|claw|finger|jaw|clamp|kep/i) || null; lift = by(/lift|elev|raise|mast|nang/i) || H.filter(h => h !== grip).sort((a, b) => b.slide - a.slide || b.hi - b.lo - a.hi + a.lo)[0] || null; for (const b of document.querySelectorAll('[data-jog]')) b.hidden = !lift; $('grip').hidden = !grip; $('hands').hidden = !lift && !grip; $('auto').hidden = !S.made?.canAuto; }
const takeover = () => { if (!S.auto) return; S.auto = false; send('pilot', { on: false }); status(); };
const jog = way => { if (!lift) return; if (way) takeover(); send('jog', { name: lift.name, way }); };
const clamp = () => { if (!grip) return; if (S.auto) { S.closed = (S.tell?.hands[grip.k] || 0) > .004; takeover(); } S.closed = !S.closed; send('set', { name: grip.name, v: S.closed ? grip.hi : grip.lo }); status(); };

// ---------- live diagnostics HUD ("Why is the robot failing?")
function syncDiagOpen() {
  $('diagBody').hidden = !S.diagOpen;
  $('diagToggle').setAttribute('aria-expanded', String(S.diagOpen));
  $('diagHud').dataset.open = String(S.diagOpen);
}
$('diagToggle').onclick = () => { S.diagOpen = !S.diagOpen; syncDiagOpen(); };
syncDiagOpen();
function updateDiagHud() {
  const g = S.tell?.diag;
  if (!g) return;
  const [cx, cy] = g.com;
  // SVG coords: +X forward -> -Y up (-30..+30); +Y left -> -X left (-28..+28)
  const px = Math.max(-40, Math.min(40, -cy * 28)), py = Math.max(-42, Math.min(42, -cx * 30));
  const dot = $('comDot');
  dot.setAttribute('cx', px.toFixed(1));
  dot.setAttribute('cy', py.toFixed(1));
  const sev = g.cause && ['fallen', 'dead', 'hot', 'tip_fwd', 'tip_back', 'tip_side', 'lift_stall'].includes(g.cause) ? 'bad' : g.cause ? 'warn' : 'ok';
  $('diagHud').dataset.sev = sev;
  const briefMap = {
    fallen: ['Đã lật!', 'Tipped!'], dead: ['Mất nguồn', 'No power'], hot: ['Quá nhiệt', 'Hot'],
    tip_fwd: ['Nặng đầu!', 'Nose heavy!'], tip_back: ['Ngửa sau!', 'Tail heavy!'], tip_side: ['Lệch ngang', 'Off-center'],
    lift_stall: ['Tải 100%', 'Lift 100%'], sag: ['Sụt áp', 'Volt sag'], slip: [`Trượt ${g.slipPct}%`, `Slip ${g.slipPct}%`],
  };
  const bPair = briefMap[g.cause] || ['Cân bằng', 'Balanced'];
  label($('diagBrief'), bPair[0], bPair[1]);
  text('dLiftVal', `${g.liftPct}%`);
  $('dLiftBar').style.width = `${g.liftPct}%`;
  $('dLiftBar').dataset.sev = g.liftPct >= 92 ? 'bad' : g.liftPct >= 70 ? 'warn' : 'ok';
  text('dSlipVal', `${g.slipPct}%`);
  $('dSlipBar').style.width = `${g.slipPct}%`;
  $('dSlipBar').dataset.sev = g.slipPct >= 45 ? 'bad' : g.slipPct >= 28 ? 'warn' : 'ok';
  const hiT = Math.max(g.wheelT ?? 25, g.liftT ?? 25);
  text('dPwrVal', g.volt != null ? `${hiT}°C · ${num(g.volt, 1)} V` : T('Theo URDF', 'URDF'));
  text('diagCause', diagText(g.cause));
}

// ---------- the line under the scene
const fine = matchMedia('(pointer: fine)');
const BUILD_SHORT = { balanced: ['1. Chuẩn', '1. Balanced'], nose_heavy: ['2. Đầu nặng', '2. Nose-heavy'], speed_greedy: ['3. Ham tốc', '3. Tall gear'], heavy_slick: ['4. Ít bám', '4. Slick tyres'], asymmetric: ['5. Lệch tải', '5. Off-center'], custom: ['Tự chỉnh', 'Custom'] };
function status() {
  const m = S.tell, L = S.F?.match.seconds ?? 180, left = Math.ceil(L - (m?.clock || 0)), n = S.made?.things.length ?? 0, got = S.log.filter(e => e.kind === 'delivered').length, p = m?.pilot, last = S.log.at(-1), rv = S.o.rival && S.o.rival !== 'off';
  text('mPoints', String(m?.points ?? 0)); text('mBlocks', String(got)); text('mTime', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  $('mRivalBox').hidden = !rv;
  if (rv) text('mRival', String(m?.rival?.points ?? 0));
  $('auto').dataset.on = S.auto; label($('autoText'), S.auto ? 'Dừng' : 'Chạy mẫu', S.auto ? 'Stop' : 'Sample run'); $('grip').setAttribute('aria-pressed', S.closed);
  if (lift && m?.hands) { const hv = m.hands[lift.k] ?? 0; text('liftVal', lift.slide ? `${num(100 * hv, 0)} cm` : `${num(hv * 180 / Math.PI, 0)}°`); } else text('liftVal', '');
  const held = m?.carried || 0; $('grip').dataset.hold = String(held > 0);
  text('gripVal', held > 0 ? T(`Giữ ${held}`, `Hold ${held}`) : S.closed ? T('Đóng', 'Shut') : '');
  const fEntry = S.fleet.find(r => r.id === S.fleetId);
  const bShort = S.robot ? [fEntry?.short || S.robot.name, fEntry?.short_en || S.robot.name] : (S.fleetId !== 'sample' && fEntry ? [fEntry.short, fEntry.short_en] : (BUILD_SHORT[detectBuild(S.rig, S.choice)] || BUILD_SHORT.custom));
  label($('isRobot'), bShort[0], bShort[1]); { const w = PARTS.motors[S.choice.wheel]; label($('isPower'), ...S.robot ? ['Theo URDF', 'From the URDF'] : w ? [w.short, w.short] : ['Tự nhập', 'Typed in']); }
  const rvVi = rv ? ` · AI ${({ easy: 'Dễ', medium: 'Chuẩn', hard: 'Khó' })[S.o.rival] || ''}` : '';
  const rvEn = rv ? ` · AI ${({ easy: 'Easy', medium: 'Std', hard: 'Hard' })[S.o.rival] || ''}` : '';
  label($('isField'), `${S.o.side > 0 ? 'Xanh' : 'Đỏ'}${rvVi}`, `${S.o.side > 0 ? 'Blue' : 'Red'}${rvEn}`); label($('isThings'), `${n + S.packs.length} vật`, `${n + S.packs.length} things`); label($('isJudge'), m?.running ? (rv ? `${m.points} – ${m.rival?.points ?? 0}` : `${m.points} điểm`) : 'Chưa chạy', m?.running ? (rv ? `${m.points} – ${m.rival?.points ?? 0}` : `${m.points} points`) : 'Not started');
  const rb = $('resetDefault'); if (rb) { const d = roboconDirty(); rb.dataset.dirty = String(d); rb.dataset.alert = String(d && roboconAlert()); }
  if (!S.made) return; const ds = m?.rival?.duelScore, duelOn = !!m?.rival?.duel;
  const overMsg = duelOn ? T(`Hết giờ đấu tay đôi! Điểm hất: Bạn ${ds?.you ?? 0} – ${ds?.rival ?? 0} AI (Điểm khối: ${m?.points ?? 0} – ${m?.rival?.points ?? 0}).`, `Duel over! Knockdowns: You ${ds?.you ?? 0} – ${ds?.rival ?? 0} AI (Block score: ${m?.points ?? 0} – ${m?.rival?.points ?? 0}).`) : rv ? T(`Tỉ số ${m?.points ?? 0} – ${m?.rival?.points ?? 0} (${(m?.points ?? 0) > (m?.rival?.points ?? 0) ? 'Bạn thắng!' : (m?.points ?? 0) < (m?.rival?.points ?? 0) ? 'Đối thủ thắng' : 'Hòa'})`, `Score ${m?.points ?? 0} – ${m?.rival?.points ?? 0} (${(m?.points ?? 0) > (m?.rival?.points ?? 0) ? 'You win!' : (m?.points ?? 0) < (m?.rival?.points ?? 0) ? 'Rival leads' : 'Draw'})`) : T(`Được ${m?.points ?? 0} điểm.`, `${m?.points ?? 0} points.`);
  const [is, state, more] = m?.fallen && duelOn ? ['wait', T('Bị hất đổ!', 'Tipped!'), T('Tự dựng lại sau 2 giây để đấu tay đôi tiếp tới hết giờ...', 'Auto-righting in 2 s to keep dueling until 0:00...')] : m?.fallen ? ['bad', T('Xe đổ.', 'It fell over.'), T('Bấm Về vạch xuất phát để thử lại.', 'Press Back to start to try again.')] : S.auto && p ? ['go', T('Chạy mẫu.', 'Sample run.'), doing(p)] : p?.end && !m.over ? ['wait', T('Đã dừng.', 'Stopped.'), doing(p)] : m?.over ? ['wait', T('Hết giờ.', 'Time is up.'), overMsg]
    : m?.running && duelOn ? ['go', T(`Đấu tay đôi (${ds?.you ?? 0}–${ds?.rival ?? 0})`, `Duel (${ds?.you ?? 0}–${ds?.rival ?? 0})`), last && /^duel_/.test(last.kind) ? told(last) : T('Lực đẩy và nâng tính theo cân nặng & động cơ thật của hai xe.', 'Push and lift forces follow the real mass and motor limits of both robots.')]
    : m?.running ? ['go', T('Bạn lái.', 'You drive.'), m.carried ? T(`Đang mang ${m.carried} khối.`, `Carrying ${m.carried} ${m.carried > 1 ? 'blocks' : 'block'}.`) : last ? told(last) : steer()] : ['wait', T('Sẵn sàng.', 'Ready.'), steer()];
  $('mState').dataset.is = is; delete $('mState').dataset.vi; delete $('mState').dataset.en; text('mState', state); text('mNote', m && m.pace < .8 && m.running && !m.over ? T('Máy bạn tính không kịp nên mọi thứ chậm hơn thời gian thật.', 'Your computer cannot keep up, so everything runs in slow motion.') : more);
}
const steer = () => {
  if (pad.connected) return S.cam === 'driver' ? T('Tay cầm đang bật · đẩy cần để lái ngay · D-pad đi dọc biên · V đổi góc nhìn.', 'Gamepad active · push stick to drive · D-pad walks fence · V switch view.') : T('Tay cầm đang bật · đẩy nhẹ cần để đi chậm · V đổi góc nhìn.', 'Gamepad active · push stick gently to go slowly · V switch view.');
  if (!fine.matches) return S.cam === 'driver' ? T('Ngón trái kéo cần tròn, ngón phải bấm Nâng / Hạ / Kẹp · bấm 1-3 để nhảy vị trí.', 'Left thumb drives, right thumb lifts & grips · tap 1-3 to jump spots.') : T('Ngón trái kéo cần tròn để lái, ngón phải bấm Nâng / Hạ / Kẹp.', 'Left thumb drives, right thumb lifts & grips.');
  return S.cam === 'driver' ? T('W A S D lái · Space kẹp · ↑↓ nâng hạ · ←→ / 1–3 đổi chỗ đứng · V đổi góc.', 'W A S D drive · Space grip · ↑↓ lift · ←→ / 1–3 standpoints · V view.') : T('W A S D lái · Space kẹp · ↑↓ nâng hạ · giữ Shift đi chậm · V đổi góc.', 'W A S D drive · Space grip · ↑↓ lift · Shift slow · V view.');
};

// ---------- camera views (Driver POV, Robot FPV, Chase, Whole field) & tooltips
const CAMS = ['driver', 'fpv', 'follow', 'whole'];
const setGearOpen = open => { $('driverPop').hidden = !open; $('drvGear').setAttribute('aria-expanded', String(open)); };
function syncTooltips() {
  const pb = $('padBtn');
  pb.title = pad.connected
    ? T(`Đã nhận: ${pad.name} — bấm để gán lại trục/nút cho tay RC`, `Connected: ${pad.name} — click to remap gamepad/RC axes & buttons`)
    : T('Cắm tay cầm & bấm nút bất kỳ để kết nối', 'Plug in a gamepad & press any button to connect');
  $('steerBtn').title = S.fieldDrive
    ? T('Đang lái theo hướng nhìn (W đi xa mắt, A sang trái màn hình) — bấm để đổi sang theo đầu xe', 'Driving relative to camera view — click for robot-centric')
    : T('Đang lái theo đầu xe — bấm để đổi sang lái theo hướng nhìn (dễ lái khi xe quay đầu)', 'Driving relative to robot nose — click for view-relative (field-centric)');
  $('drvAuto').title = T('Tự bước trượt mượt dọc biên theo xe TR (tắt khi bấm ← → hoặc 1–3)', 'Automatically pace smoothly along the outer fence with the TR robot');
  $('drvGear').title = T('Chỉnh tầm mắt (1,55–1,85 m) và kéo tay dọc biên', 'Adjust driver eye height (1.55–1.85 m) and manual fence position');
  const tips = [
    ['1', T('Điểm đứng 1: Góc kho lấy khối (phím 1)', 'Spot 1: Storage corner (key 1)')],
    ['2', T('Điểm đứng 2: Giữa sân nhìn dốc (phím 2)', 'Spot 2: Midfield & ramp (key 2)')],
    ['3', T('Điểm đứng 3: Sát dốc giao khối (phím 3)', 'Spot 3: Transfer ramp top (key 3)')],
  ];
  for (const [id, tip] of tips) { const b = document.querySelector(`[data-spot="${id}"]`); if (b) b.title = tip; }
  $('liftUp').title = T('Nâng cột (phím ↑ / I / R)', 'Lift up (↑ / I / R)');
  $('liftDown').title = T('Hạ cột (phím ↓ / K / F)', 'Lower lift (↓ / K / F)');
  $('grip').title = T('Kẹp / nhả càng (phím Space / G)', 'Toggle gripper (Space / G)');
  if ($('resetDefault')) $('resetDefault').title = T('Đưa động cơ, pin, robot về mặc định. Giữ sân và đối kháng.', 'Reset motors, battery and robot. Field and rival stay.');
}
function syncSteerBtn() {
  const b = $('steerBtn');
  b.hidden = S.cam === 'fpv';
  b.setAttribute('aria-pressed', String(S.fieldDrive));
  label(b, S.fieldDrive ? 'Theo hướng nhìn' : 'Theo đầu xe', S.fieldDrive ? 'Field-centric' : 'Robot-centric');
  syncTooltips();
}
function updateDriverHud() {
  const on = S.cam === 'driver';
  $('driverBar').hidden = !on;
  if (!on) { setGearOpen(false); return; }
  const info = view.driverInfo();
  $('drvAuto').setAttribute('aria-pressed', String(info.auto));
  for (const b of document.querySelectorAll('[data-spot]')) b.setAttribute('aria-pressed', String(!info.auto && info.spot === b.dataset.spot));
  $('drvPos').value = info.u.toFixed(3);
  const edge = info.edge === 'start' ? T('Biên xuất phát', 'Start fence') : info.edge === 'corner' ? T('Góc rào', 'Corner') : T('Biên dọc', 'Sideline');
  text('drvPosOut', `${num(info.s, 1)} m`);
  text('drvEyeOut', `${num(info.eye, 2)} m`);
  text('drvTag', `${edge} · ${T('cách xe', 'to TR')} ${num(info.dist, 1)} m · FOV ${info.fov}°`);
}
function setCam(mode) {
  S.cam = CAMS.includes(mode) ? mode : 'follow';
  view.setCam(S.cam, S.o.side);
  for (const b of document.querySelectorAll('#camModes [data-cam]')) b.setAttribute('aria-pressed', String(b.dataset.cam === S.cam));
  syncSteerBtn(); updateDriverHud(); status();
}
const cycleCam = () => setCam(CAMS[(CAMS.indexOf(S.cam) + 1) % CAMS.length]);
for (const b of document.querySelectorAll('#camModes [data-cam]')) b.onclick = () => setCam(b.dataset.cam);
$('steerBtn').onclick = () => { S.fieldDrive = !S.fieldDrive; syncSteerBtn(); drive(true); };
$('drvAuto').onclick = () => { view.setDriver({ auto: !view.drv.auto }); updateDriverHud(); };
for (const b of document.querySelectorAll('[data-spot]')) b.onclick = () => { view.setDriver({ spot: b.dataset.spot }); updateDriverHud(); };
$('drvGear').onclick = () => setGearOpen($('driverPop').hidden);
$('drvPos').oninput = e => { view.setDriver({ u: +e.target.value }); updateDriverHud(); };
$('drvEye').oninput = e => { view.setDriver({ eye: +e.target.value }); updateDriverHud(); };
$('view').addEventListener('pointerdown', () => { if (!$('driverPop').hidden) setGearOpen(false); });
syncSteerBtn();

// ---------- driving (2-hand ergonomic keyboard + left-thumb touch stick + HTML5 Gamepad / RC USB-HID)
const key = {}, stick = [0, 0], gpCmd = { f: 0, y: 0, slow: false, lift: 0 }, TURN = 1.8, c1 = v => Math.max(-1, Math.min(1, v));
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
let lastSent = [0, 0], lastKeyLift = 0;
function rawDriveInput() {
  const f = (key.w ? 1 : 0) - (key.s ? 1 : 0) + stick[1] + gpCmd.f;
  const y = (key.a ? 1 : 0) - (key.d ? 1 : 0) - stick[0] + gpCmd.y;
  return { f, y, slow: (key.shift || gpCmd.slow) ? .25 : 1 };
}
function drive(force = false) {
  const { f, y, slow } = rawDriveInput();
  const hasInput = Math.abs(f) > .02 || Math.abs(y) > .02;
  if (hasInput && S.auto) { takeover(); force = true; }
  const v = S.robot ? S.own.top : S.made?.rig?.speed ?? S.rig.speed;
  let vx = 0, wz = 0;
  if (S.fieldDrive && S.cam !== 'fpv') {
    const right = -y; // D (+right) is y = -1, A (-right) is y = +1
    const mag = Math.min(1, Math.hypot(f, right));
    if (mag > .04) {
      const [fx, fy] = view.viewForward(), rx = fy, ry = -fx;
      const desYaw = Math.atan2(f * fy + right * ry, f * fx + right * rx);
      const err = wrapPi(desYaw - view.yaw);
      wz = c1(2.2 * err) * TURN * slow;
      vx = Math.abs(err) > 1.25 ? 0 : mag * Math.max(0, Math.cos(err)) * v * slow;
    }
  } else {
    vx = c1(f) * v * slow;
    wz = c1(y) * TURN * slow;
  }
  if (!force && Math.abs(vx - lastSent[0]) < 1e-4 && Math.abs(wz - lastSent[1]) < 1e-4) return;
  lastSent = [vx, wz];
  send('cmd', { v: [vx, 0, wz] });
}
const liftKeyDir = () => (key.r || key.arrowup || key.i ? 1 : 0) - (key.f || key.arrowdown || key.k ? 1 : 0);
function syncLiftKeys() { const w = liftKeyDir(); if (w !== lastKeyLift) { lastKeyLift = w; jog(w); } }
const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
const DRIVE_KEY = /^([wasd]|shift)$/, LIFT_KEY = /^(r|f|i|k|arrowup|arrowdown)$/, WALK_KEY = /^(q|e|arrowleft|arrowright)$/;
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('driverPop').hidden) return setGearOpen(false); if (S.tab) return open(null); return; }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k.startsWith('arrow') && e.target.type === 'range') return;
  if (e.code === 'Space') {
    const inPanelBtn = S.tab && $('panel').contains(e.target) && /BUTTON|A|SUMMARY/.test(e.target.tagName);
    if (!inPanelBtn) { e.preventDefault(); if (!e.repeat) clamp(); return; }
  }
  if (DRIVE_KEY.test(k)) {
    if (!key[k]) { key[k] = 1; if (k !== 'shift' || key.w || key.a || key.s || key.d || gpCmd.f || gpCmd.y) drive(); }
  } else if (LIFT_KEY.test(k)) {
    if (k.startsWith('arrow')) e.preventDefault();
    if (!key[k]) { key[k] = 1; syncLiftKeys(); }
  } else if (WALK_KEY.test(k)) {
    if (k.startsWith('arrow')) e.preventDefault();
    key[k] = 1;
  } else if (k === 'g' && !e.repeat) clamp();
  else if (k === 'v' && !e.repeat) cycleCam();
  else if (S.cam === 'driver' && /^[123]$/.test(k) && !e.repeat) { view.setDriver({ spot: k }); updateDriverHud(); }
});
addEventListener('keyup', e => {
  const k = e.key.toLowerCase(); if (!key[k]) return; key[k] = 0;
  if (DRIVE_KEY.test(k)) drive();
  else if (LIFT_KEY.test(k)) syncLiftKeys();
});
addEventListener('blur', () => {
  const on = Object.keys(key).filter(k => key[k]); for (const k of on) key[k] = 0;
  if (on.some(k => DRIVE_KEY.test(k))) drive(true);
  syncLiftKeys();
});
{ const p = $('pad'), k = $('knob'), R = () => p.clientWidth / 2 - 14; let on = null; const mv = e => { if (e.pointerId !== on) return; const b = p.getBoundingClientRect(), r = R(); let x = e.clientX - b.left - b.width / 2, y = b.height / 2 - (e.clientY - b.top); const l = Math.hypot(x, y); if (l > r) { x *= r / l; y *= r / l; } k.style.transform = `translate(${x}px, ${-y}px)`; const z = v => Math.abs(v / r) < .12 ? 0 : (v / r) * Math.abs(v / r); stick[0] = z(x); stick[1] = z(y); drive(); }, up = e => { if (e.pointerId !== on) return; on = null; k.style.transform = ''; stick[0] = stick[1] = 0; drive(); }; p.onpointerdown = e => { e.preventDefault(); on = e.pointerId; p.setPointerCapture(on); mv(e); }; p.onpointermove = mv; p.onpointerup = p.onpointercancel = up; p.oncontextmenu = e => e.preventDefault(); } // squared, so that small moves are slow
for (const b of document.querySelectorAll('[data-jog]')) { const way = +b.dataset.jog, stop = () => { if (b.dataset.on) { delete b.dataset.on; jog(0); } }; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.dataset.on = 1; jog(way); }; b.onpointerup = b.onpointercancel = b.onblur = stop; b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); b.dataset.on = 1; jog(way); } }; b.onkeyup = stop; }
$('grip').oncontextmenu = e => e.preventDefault();
$('grip').onclick = clamp; $('again').onclick = () => { S.auto = false; send('again'); if (S.cam === 'whole') view.above(S.o.side); else view.fresh = true; view.drv.snap = true; hint(''); }; $('auto').onclick = () => { S.auto = !S.auto; if (S.auto) { S.log = []; view.field(S.made.shapes); if (S.cam === 'whole') view.above(S.o.side); else view.fresh = true; view.drv.snap = true; hint(''); } else S.closed = (S.tell?.hands[grip?.k] || 0) > .004; send('pilot', { on: S.auto }); status(); };
$('resetDefault').onclick = () => {
  S.fleetId = 'sample'; S.robot = null; S.rig = NEW(); S.choice = readChoice(PARTS); S.own = { top: RIG.speed[0], pad: RIG.pad[0] }; S.err = ''; S.auto = false; S.closed = false;
  status(); draw(); build();
  hint(T('Đã đưa động cơ & cấu hình robot về mặc định — giữ nguyên sân, robot sẵn sàng chạy.', 'Reset robot & motor config to defaults — field kept, ready to drive.'), 4500);
};
addEventListener('gamepadconnected', e => { pad.index = e.gamepad.index; pad.connected = true; pad.name = e.gamepad.id; $('padBtn').dataset.live = 'true'; syncTooltips(); hint(T(`Đã nhận tay cầm: ${e.gamepad.id}`, `Controller connected: ${e.gamepad.id}`), 5000); status(); if (S.tab === 'pad') draw(); });
addEventListener('gamepaddisconnected', () => { pad.connected = false; pad.cancelLearn(); gpCmd.f = gpCmd.y = 0; gpCmd.slow = false; if (gpCmd.lift) { gpCmd.lift = 0; jog(0); } drive(true); $('padBtn').dataset.live = 'false'; syncTooltips(); hint(T('Đã ngắt tay cầm.', 'Controller disconnected.'), 4000); status(); if (S.tab === 'pad') draw(); });

// ---------- files dropped anywhere on the page
const walk = async (e, at = '') => e.isFile ? [{ name: e.name, path: at + e.name, file: await new Promise((a, b) => e.file(a, b)) }] : (await Promise.all(await (async () => { const r = e.createReader(), o = []; for (; ;) { const k = await new Promise((a, b) => r.readEntries(a, b)); if (!k.length) return o; o.push(...k); } })().then(k => k.map(x => walk(x, `${at}${e.name}/`))))).flat();
let deep = 0; addEventListener('dragenter', e => { e.preventDefault(); deep++; $('over').hidden = false; }); addEventListener('dragleave', () => { if (--deep <= 0) { deep = 0; $('over').hidden = true; } }); addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); deep = 0; $('over').hidden = true; const it = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean); if (!it.length) return; take((await Promise.all(it.map(x => walk(x)))).flat()); });
$('files').onchange = e => { take([...e.target.files].map(f => ({ name: f.name, path: f.webkitRelativePath || f.name, file: f }))); e.target.value = ''; };
async function take(all) { // a robot or a pack of things, told apart by what the file says
  S.err = S.packErr = ''; const list = (await expand(all)).map(f => ({ ...f, path: f.path.replace(/\\/g, '/') })); let bot = null, thing = false; for (const f of sort(list).urdf) { const t = await f.file.text(); if (/<robot[\s>]/.test(t)) bot ||= { f, t }; else if (/<mujoco[\s>]/.test(t)) thing = true; }
  if (bot) { try { const meshes = await meshesFor(bot.t, list), rob = parseURDF(bot.t, meshes); S.robot = { name: rob.name || bot.f.name, urdf: bot.t, meshes }; build('robot'); } catch (x) { S.err = x.message; } return open('robot'); }
  if (thing) { try { const pack = await openPack(list), k = S.packs.length; S.packs.push({ pack, at: [[2.2, -4.3], [1.9, 4.3], [-2.2, -4.3], [-1.9, 4.3]][k % 4].map((v, i) => i ? v : v * S.o.side), yaw: 0 }); /* the open corners, off the way of the sample robot */ build('pack'); } catch (x) { S.packErr = x.message; } return open('things'); }
  hint(T('Trang cần file URDF của robot, hoặc gói có file MuJoCo (.xml).', 'The page needs a robot as URDF, or a pack with a MuJoCo file (.xml).'), 9000);
}
const save = (name, u) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

// ---------- panels
function draw() {
  const t = S.tab, b = $('body'), was = b.contains(document.activeElement) && [...document.activeElement.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join(''), at = b.scrollTop, same = b.dataset.tab === String(t); for (const e of document.querySelectorAll('[data-tab][aria-controls]')) e.setAttribute('aria-expanded', e.dataset.tab === t); $('panel').hidden = !t; document.body.classList.toggle('open', !!t); if (!t) return;
  const [title, html] = panels(S)[t](); $('title').textContent = title; b.innerHTML = html; b.dataset.tab = t; b.scrollTop = same ? at : 0; if (same && was) b.querySelector(was)?.focus({ preventScroll: true });
}
function open(t) { const was = S.tab, back = !t && $('panel').contains(document.activeElement); S.tab = t; draw(); if (t && t !== was) $('title').focus({ preventScroll: true }); if (back) document.querySelector(`[data-tab="${was}"]`)?.focus(); }
for (const b of document.querySelectorAll('[data-tab][aria-controls]')) b.onclick = () => open(S.tab === b.dataset.tab ? null : b.dataset.tab); $('close').onclick = () => open(null);
$('body').addEventListener('toggle', e => { if (e.target.dataset?.fold) S.folds[e.target.dataset.fold] = e.target.open; }, true);
const shown = t => { const o = t.previousElementSibling, v = +t.value, d = t.dataset; if (d.padTune) o.textContent = d.padTune === 'deadzone' ? `${num(100 * v, 0)} %` : num(v, 1); else if (d.trade) o.textContent = tradeUnit(d.trade, v); else if (d.tune) o.textContent = wired.shown(d.tune, v); else if (d.rig) o.textContent = unit(d.rig, v); else if (d.own) o.textContent = unit(d.own === 'top' ? 'speed' : 'pad', v); else if (d.mu) o.textContent = num(v, 2); else if (d.turn) o.textContent = `${v}°`; else if (d.joint) { const h = S.made.hands.find(h => h.name === d.joint); o.textContent = h.slide ? `${num(1000 * v, 0)} mm` : `${num(v * 180 / Math.PI, 0)}°`; } };
$('body').addEventListener('input', e => { const t = e.target; if (t.type !== 'range') return; shown(t); if (t.dataset.joint) send('set', { name: t.dataset.joint, v: +t.value }); else if (t.dataset.padTune) pad.setTune(t.dataset.padTune, +t.value); });
$('body').addEventListener('change', e => { const t = e.target, d = t.dataset, v = +t.value, c = S.tab === 'power' && wired.typed(t, S); if (d.rivalBot !== undefined) { S.rivalBot = t.value; status(); draw(); build(); } else if (c) { S.choice = c; status(); draw(); build(); } else if (d.trade) { const next = applyTradeoff(PARTS, S.rig, S.choice, d.trade, v); S.rig = next.rig; S.choice = next.choice; status(); draw(); build(); } else if (d.padTune) { pad.setTune(d.padTune, v); } else if (d.rig) { S.rig[d.rig] = v; status(); draw(); build(); } else if (d.own) { S.own[d.own] = v; build(); } else if (d.mu) { S.o[d.mu] = v; build(); } else if (d.turn) { S.packs[d.turn].yaw = v * Math.PI / 180; build(); } else if (d.tick) { S.o[d.tick] = t.checked ? 4 : 0; build(); } else if (d.at) { const [i, k] = d.at.split(' '), x = Number(t.value.replace(',', '.')); if (Number.isFinite(x)) { S.packs[i].at[k] = Math.max(-5.5, Math.min(5.5, x)); build(); } } });
$('body').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, c = S.tab === 'power' && wired.press(b, S); if (c) { S.choice = c; status(); draw(); return build(); }
  if (d.fleet) {
    const entry = S.fleet.find(r => r.id === d.fleet); if (!entry) return;
    S.fleetId = entry.id; S.err = '';
    if (entry.group === 'tr') {
      S.robot = null; S.rig = readRig({ ...NEW(), ...entry.rig }); S.choice = readChoice(PARTS, entry.choice);
      status(); draw(); hint(T(`Đã chọn ${entry.name} (${num(entry.mass_kg, 1)} kg · ${num(entry.speed_ms, 1)} m/s).`, `Loaded ${entry.name_en || entry.name} (${num(entry.mass_kg, 1)} kg · ${num(entry.speed_ms, 1)} m/s).`), 5000);
      return build();
    }
    loading([`Đang tải ${entry.short}`, `Loading ${entry.short_en || entry.short}`]);
    try {
      const loaded = await loadCatalogRobot(entry);
      S.robot = { name: entry.name, urdf: loaded.urdf, meshes: loaded.meshes, setup: loaded.setup, visuals: loaded.visuals || null };
      S.own.top = entry.speed_ms;
      status(); draw(); hint(T(`Đã nạp URDF chuẩn hãng: ${entry.name} (${num(entry.mass_kg, 1)} kg · ${num(entry.speed_ms, 1)} m/s).`, `Loaded maker URDF: ${entry.name_en || entry.name} (${num(entry.mass_kg, 1)} kg · ${num(entry.speed_ms, 1)} m/s).`), 6000);
      return build('robot');
    } catch (err) { loading(null); S.err = err.message; return draw(); }
  }
  if (d.build) { const next = applyBuild(PARTS, d.build), info = buildById(d.build); S.robot = null; S.fleetId = 'sample'; S.err = ''; S.rig = next.rig; S.choice = next.choice; status(); draw(); if (info) hint(`${info.name()} — ${info.symptom()}`, 7000); return build(); }
  if (d.rival !== undefined) { S.o.rival = d.rival; status(); draw(); return build(); }
  if (d.do === 'rival-use') {
    S.rivalBot = S.robot && !S.fleet.some(r => r.id === S.fleetId && r.group === 'real') ? 'same' : S.fleetId;
    if (S.o.rival === 'off') S.o.rival = 'medium';
    const rName = S.fleet.find(r => r.id === S.rivalBot)?.name || S.robot?.name || T('xe của bạn', 'your robot');
    status(); draw(); hint(T(`Đã đặt ${rName} làm robot đối kháng ở nửa sân đối diện.`, `Set ${rName} as the rival robot on the opposite half.`), 5500);
    return build();
  }
  if (d.padPreset) { pad.setPreset(d.padPreset); return draw(); }
  if (d.padBind) { pad.startLearn(d.padBind); return draw(); }
  if (d.padCancel) { pad.cancelLearn(); return draw(); }
  if (d.padInv) { pad.invertBind(d.padInv); return draw(); }
  if (d.padClr) { pad.clearBind(d.padClr); return draw(); }
  for (const k of ['side', 'size', 'mass']) if (d[k] !== undefined) { S.o[k] = +d[k]; if (k === 'side') { view.setSide(S.o.side); updateDriverHud(); } status(); draw(); return build(); }
  if (d.off !== undefined) { S.packs.splice(+d.off, 1); draw(); return build(); } if (d.do === 'open' || d.do === 'pack') return $('files').click(); if (d.do === 'sample') { S.robot = null; S.fleetId = 'sample'; S.err = ''; return build(); } if (d.do === 'urdf') return save(`${S.fleetId || 'transporter'}.urdf`, S.robot ? S.robot.urdf : S.made.urdf);
});

// ---------- every frame (physics pose + Driver rail walk + Gamepad polling)
let lastFrame = 0, lastHud = 0;
function frame(now = performance.now()) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, Math.max(0, (now - (lastFrame || now)) / 1000)); lastFrame = now;
  const gp = pad.poll();
  if ($('padBtn').dataset.live !== String(gp.connected)) { $('padBtn').dataset.live = String(gp.connected); syncTooltips(); status(); if (S.tab === 'pad') draw(); }
  if (gp.learned) { hint(T(`Đã gán thành công: ${bindLabel(gp.learned.bind)}`, `Bound: ${bindLabel(gp.learned.bind)}`), 3500); if (S.tab === 'pad') draw(); }
  if (S.tab === 'pad') updateLiveMonitor($('padLiveBox'), gp);
  if (gp.connected || gp.dropped) {
    gpCmd.f = gp.drive; gpCmd.y = gp.turn; gpCmd.slow = gp.slow;
    drive(gp.dropped);
    if (gp.lift !== gpCmd.lift) { gpCmd.lift = gp.lift; if (!liftKeyDir()) jog(gp.lift); }
    if (gp.gripEdge) clamp();
    if (gp.camEdge) cycleCam();
  }
  const walkDir = S.cam === 'driver' ? ((key.arrowright || key.e ? 1 : 0) - (key.arrowleft || key.q ? 1 : 0) + (gp.connected ? gp.walk : 0)) : 0;
  if (Math.abs(walkDir) > .01) { view.walkDriver(c1(walkDir), dt); updateDriverHud(); }
  if (latest) { view.pose(latest.q); view.place(latest.L); if (latest.R) view.putRival(latest.R); view.draw(); }
  if (S.fieldDrive && S.cam !== 'fpv') { const r = rawDriveInput(); if (Math.abs(r.f) > .02 || Math.abs(r.y) > .02) drive(); }
  if (S.cam === 'driver' && now - lastHud > 120) { lastHud = now; updateDriverHud(); }
} new ResizeObserver(() => { if (latest) view.draw(); }).observe($('stage'));
(async () => { try { const [r, rf] = await Promise.all([fetch('data/robocon_2027.json'), fetch('data/robocon_robots.json')]); if (!r.ok) throw new Error(T('Không tải được số đo của sân. Kiểm tra mạng rồi mở lại trang.', 'Could not load the sizes of the field. Check your connection and reload the page.')); S.F = await r.json(); S.fleet = rf.ok ? await rf.json() : []; send('init', { lang: lang(), field: S.F }); frame(); } catch (e) { loading(null); hint(e.message, 0); } })();
