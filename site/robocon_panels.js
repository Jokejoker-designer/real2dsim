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
// The panels and messages of the Robocon page. Text in, HTML out, nothing here touches the page, so that test/words.mjs can read all of it.
import { T, num } from './lib/lang.js'; import { part, note, lines } from './frame.js'; import { RIG } from './lib/rig.js'; import { TR_BUILDS, ACTUATOR_TIERS, detectBuild, readTradeoffs } from './lib/builds.js'; import { RIVAL_LEVELS, rivalConfig } from './lib/rival.js'; import { power, check as powered, told as electric } from './robocon_power.js'; import { padPanel } from './robocon_pad.js';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), mm = v => num(1000 * v, 0), fold = (S, id, t, html, open) => `<details data-fold="${id}" ${S.folds[id] ?? open ? 'open' : ''}><summary>${t}</summary><div>${html}</div></details>`;
const slide = (kind, k, t, v, [, lo, hi, st], u, tag = '') => `<label class="slide"><span>${t}${tag ? ` <span class="tag guess">${tag}</span>` : ''}</span><output>${u(v)}</output><input type="range" aria-label="${t}" data-${kind}="${k}" min="${lo}" max="${hi}" step="${st}" value="${v}"></label>`, choice = (kind, now, L, what, cls = '') => `<div class="segment${cls ? ` ${cls}` : ''}" role="group" aria-label="${what}">${L.map(([v, t]) => `<button type="button" data-${kind}="${v}" aria-pressed="${String(v) === String(now)}">${t}</button>`).join('')}</div>`;
const M = u => v => `${num(v, 2)} ${u}`, MM = v => `${mm(v)} mm`, guess = () => T('phỏng đoán', 'a guess'), untested = () => T('Thử nghiệm, chưa đối chiếu với robot thật', 'Experimental, never compared with a real robot');
/** How each number of the sample robot is called and shown. */
const RIG_ROWS = () => [
  ['car', T('Xe', 'The car'), [['frame', T('Khung và vỏ', 'Frame and covers'), v => `${num(v, 1)} kg`], ['width', T('Bề rộng', 'Width'), MM], ['wheel', T('Đường kính bánh', 'Wheel diameter'), v => MM(2 * v)], ['speed', T('Tốc độ tối đa', 'Top speed'), M('m/s')], ['tyre', T('Độ bám lốp', 'Tyre grip'), v => num(v, 2), 1], ['bias', T('Lệch tải ngang', 'Lateral CoM shift'), v => `${v > 0 ? '+' : ''}${mm(v)} mm`]]],
  ['lift', T('Cột nâng', 'The lift'), [['stroke', T('Hành trình', 'Travel'), MM], ['lift', T('Tốc độ nâng', 'Lifting speed'), M('m/s')], ['nose', T('Nặng mũi cụm nâng', 'Front nose actuator mass'), v => `${num(v, 1)} kg`]]],
  ['hand', T('Càng kẹp', 'The gripper'), [['opening', T('Độ mở', 'Opening'), MM], ['reach', T('Chiều dài ngón', 'Finger length'), MM], ['squeeze', T('Lực kẹp mỗi bên', 'Force on each side'), v => `${num(v, 0)} N`], ['pad', T('Ma sát má kẹp', 'Friction of the pads'), v => num(v, 2), 1]]],
];
/** A number of the sample robot with its unit. */
export const unit = (k, v) => RIG_ROWS().flatMap(g => g[2]).find(q => q[0] === k)?.[2](v) ?? String(v);
/** Live trade-off slider value text. */
export const tradeUnit = (k, v) => {
  if (k === 'frame') return `${num(v, 0)} kg`;
  if (k === 'act') { const t = ACTUATOR_TIERS[Math.round(v)] || ACTUATOR_TIERS[1]; return T(t.vi, t.en); }
  if (k === 'gear') return `${num(v, 1)} : 1`;
  if (k === 'tyre') return `μ ${num(v, 2)}`;
  return String(v);
};
/** Plain-language 1-line diagnosis for the live HUD. */
export const diagText = cause => ({
  fallen: () => T('Xe đã lật — giảm nặng đầu hoặc mở rộng khung đáy.', 'Robot tipped over — lighten the nose or widen the chassis.'),
  dead: () => T('Xe mất nguồn — xem bảng Động cơ và pin.', 'Power lost — check the Motors and battery panel.'),
  hot: () => T('Động cơ quá nhiệt — lực bị cắt còn 50% hoặc tự ngắt 3 giây.', 'Motor overheating — torque derated to 50% or cut for 3 s.'),
  tip_fwd: () => T('Trọng tâm dồn sát trục trước — dễ nhấc bánh sau khi phanh hoặc nâng khối.', 'CoM near front axle — rear wheels may lift when braking or lifting.'),
  tip_back: () => T('Trọng tâm dồn sát trục sau — cẩn thận lật ngửa khi leo dốc.', 'CoM near rear axle — watch for tipping back on the ramp.'),
  tip_side: () => T('Lệch tải ngang — bánh bên nhẹ mất bám, dễ xoay ngang trên dốc.', 'Off-center lateral load — light-side tyres lose grip on slopes.'),
  lift_stall: () => T('Tải nâng chạm 100% — thiếu lực nâng hoặc đầu càng quá nặng.', 'Lift load at 100% — weak lift motor or nose is too heavy.'),
  sag: () => T('Pin sụt áp mạnh — dòng xả cao đang kéo tụt tốc độ xe.', 'Heavy battery sag — high current draw is slowing the motors.'),
  slip: () => T('Bánh đang trượt mạnh — lốp ít bám hoặc tăng/phanh quá gắt.', 'Wheels slipping — low tyre grip or braking/accelerating too hard.'),
})[cause]?.() || T('Cân bằng ổn — chấm trọng tâm nằm gọn trong 4 bánh.', 'Balanced — CoM sits well inside the wheelbase.');

const CHECK = () => ({ length: T('Dài nhất lúc xuất phát', 'Longest side at the start'), height: T('Cao lúc xuất phát', 'Height at the start'), mass: T('Cân nặng', 'Weight') });
const WHY = { length: () => T('Luật 11.5 cho 700 mm.', 'Rule 11.5 allows 700 mm.'), height: () => T('Luật 11.5 cho 700 mm.', 'Rule 11.5 allows 700 mm.'), mass: v => T(`Luật 11.8 cho 60 kg cả hai robot, còn ${num(60 - v, 1)} kg cho robot xây.`, `Rule 11.8 allows 60 kg for both robots, which leaves ${num(60 - v, 1)} kg for the builder.`) };
/** What the referee saw, in one sentence. */
export const told = e => ({
  delivered: () => T(`+5 điểm. Khối nằm gọn trong ô giao.${e.ramp ? ' Bánh xe còn trên dốc: luật không nói rõ chỗ này, nên hỏi ban tổ chức.' : ''}`, `+5 points. The block lies inside the Transfer Area.${e.ramp ? ' A wheel was still on the ramp. The rules leave this open, so ask the organisers.' : ''}`),
  rival_delivered: () => T(`Đối thủ giao thêm 1 khối (+5 điểm → ${e.points ?? 5} điểm).`, `Rival delivered a block (+5 points → ${e.points ?? 5} points).`),
  duel_start: () => T('Phạm luật va chạm xe đối thủ — Đối thủ bỏ khối, quay sang đấu tay đôi tới hết giờ.', 'Illegal robot collision — Rival dropped its block and switched to a head-to-head duel until 0:00.'),
  duel_you: () => T(`Hất nghiêng xe đối thủ! (Đấu tay đôi: Bạn ${e.you ?? 1} – ${e.rival ?? 0} AI)`, `Tilted the rival robot! (Duel: You ${e.you ?? 1} – ${e.rival ?? 0} AI)`),
  duel_rival: () => T(`Đối thủ hất đổ xe bạn! Đang tự dựng lại đấu tiếp tới hết giờ (Bạn ${e.you ?? 0} – ${e.rival ?? 1} AI).`, `Rival tipped you over! Auto-righting to keep dueling until 0:00 (You ${e.you ?? 0} – ${e.rival ?? 1} AI).`),
  crush: () => { const z = e.zone === 'high' ? T('mép trên mềm', 'soft upper rim') : e.zone === 'low' ? T('vùng đáy cứng', 'stiff lower base') : T('thành giữa', 'mid wall'); return T(`Vỡ thùng carton ở ${z}! Kẹp ${e.force ?? 70} N mỗi bên, vùng này chịu khoảng ${e.limit ?? 70} N (phỏng đoán).`, `Carton crushed at the ${z}! ${e.force ?? 70} N per side, this zone takes about ${e.limit ?? 70} N (a guess).`); },
  drag: () => T(`Lỗi đẩy lê khối trên sàn (${num(100 * (e.dist ?? .2), 0)} cm). Phải nhấc bổng khối lên thay vì ủi trượt.`, `Dragging fault (${num(100 * (e.dist ?? .2), 0)} cm on the floor). Lift the block clear instead of pushing it across the floor.`),
  mustika: () => T('Bóng Mustika rơi xuống sàn và lăn đi — cần tăng tốc êm và giữ chắc khi qua dốc.', 'The Mustika ball hit the floor and rolled away — accelerate smoothly and keep it cradled on slopes.'),
  early: () => T('Không tính điểm: lúc đặt khối, xe còn chạm sàn (luật 3.4.5).', 'No points: the robot was still touching the floor when it put the block down (rule 3.4.5).'), failed: () => T('Mất một khối: nó chạm sàn ngoài kho (luật 5.1.4).', 'One block lost: it touched the floor outside the storage (rule 5.1.4).'),
  area: () => e.over === 'half' ? T('Xe lấn sang nửa sân đối thủ (luật 4.3.3).', 'The robot reaches into the other half (rule 4.3.3).') : T('Xe lấn vào tầng 1, ngoài ô giao (luật 4.3.1).', 'The robot reaches over Level 1, outside the Transfer Area (rule 4.3.1).'), size: () => T(`Xe vươn quá cỡ: ${e.size.map(mm).join(' × ')} mm (luật 11.6).`, `Stretched too far: ${e.size.map(mm).join(' × ')} mm (rule 11.6).`),
  carry: () => T(`Đang mang ${e.n} khối, luật 3.4.3 cho 3.`, `Carrying ${e.n} blocks, rule 3.4.3 allows 3.`), over: () => T('Hết 180 giây.', 'The 180 seconds are up.'), fell: () => T('Xe đổ.', 'The robot fell over.'),
})[e.kind]?.() || electric(e);
/** What the sample run is doing, or why it stopped. */
export const doing = p => p.end ? ({ time: () => T(`Hết giờ: giao được ${p.brought} khối.`, `Time is up: ${p.brought} blocks delivered.`), done: () => T(`Xong: giao được ${p.brought} khối. Trong kho không còn khối nào càng với tới.`, `Done: ${p.brought} blocks delivered. No block left in the storage that the gripper can reach.`), slipped: () => T('Khối tuột khỏi càng. Tăng lực kẹp hoặc ma sát má kẹp trong bảng Robot.', 'The block slipped out. Raise the force or the friction of the pads in the Robot panel.'), stuck: () => T('Xe bị kẹt nên dừng lại.', 'The robot got stuck and stopped.'), rest: () => T('Pin quá yếu nên xe tự dừng và hạ càng.', 'The battery is too weak, so the car stopped and lowered its lift.'), power: () => T('Xe chết máy. Xem bảng Động cơ và pin.', 'The robot lost its power. See the panel Motors and battery.'), fell: () => T('Xe đổ nên dừng lại.', 'The robot fell over and stopped.') })[p.end]?.() || '' : ({ start: () => T('Rời vạch xuất phát.', 'Leaving the start.'), fetch: () => T('Tới kho lấy khối.', 'On the way to the storage.'), grip: () => T('Kẹp khối.', 'Closing the gripper.'), lift: () => T('Nhấc lên.', 'Lifting.'), carry: () => T('Chở lên ô giao.', 'Carrying it up the ramp.'), place: () => T('Đặt xuống.', 'Putting it down.'), back: () => T('Lùi xuống dốc.', 'Backing down the ramp.'), lost: () => T('Khối rơi giữa đường.', 'The block fell on the way.') })[p.now]?.() || '';

const fleetName = r => T(r.name, r.name_en || r.name);
const fleetNote = r => T(r.note, r.note_en || r.note);

export function panels(S) {
  const F = S.F, o = S.o, mine = S.robot, made = S.made, fleet = S.fleet || [], fleetId = S.fleetId || 'sample';
  const activeEntry = fleet.find(r => r.id === fleetId) || null;
  const isCatalogReal = !!(mine && activeEntry && activeEntry.group === 'real');
  const isUserUpload = !!(mine && !isCatalogReal);
  return {
    robot() {
      const bad = made?.checks.filter(c => !c.ok) || [], checks = made ? lines(made.checks.map(c => powered(c) ? [...powered(c), c.ok ? '' : 'red'] : [CHECK()[c.id], WHY[c.id](c.value), c.id === 'mass' ? `${num(c.value, 1)} kg` : `${mm(c.value)} mm`, c.ok ? '' : 'red'])) : '', least = made?.least, joints = mine && made ? made.hands.filter(h => !h.like) : [], squeeze = made?.rig?.squeeze ?? S.rig.squeeze, less = !mine && made?.rig ? [['speed', T('Động cơ bánh chỉ cho', 'The wheel motors only allow')], ['lift', T('Động cơ nâng chỉ cho', 'The lift motor only allows')]].filter(([k]) => made.rig[k] < S.rig[k] - .005) : [], unitV = v => `${num(v, 2)} m/s`;
      const grip = !mine && least ? squeeze < least ? note('bad', T(`Kẹp thế này khối sẽ tuột: cần ít nhất ${num(least, 0)} N mỗi bên.`, `The block will slip: each side needs at least ${num(least, 0)} N.`)) : squeeze >= 70 ? note('warn', T(`Lực kẹp ${num(squeeze, 0)} N mỗi bên đủ làm móp/vỡ thùng carton 3 lớp (~70 N, phỏng đoán).`, `${num(squeeze, 0)} N per side can crush a 3-ply cardboard block (~70 N, a guess).`)) : `<p class="fine">${T(`Khối ${num(1000 * made.things[0].mass, 0)} g cần ít nhất ${num(least, 0)} N mỗi bên, bạn đang có gấp ${num(squeeze / least, 1)} lần.`, `A block of ${num(1000 * made.things[0].mass, 0)} g needs at least ${num(least, 0)} N on each side. You have ${num(squeeze / least, 1)} times that.`)}</p>` : '';

      const fleetHtml = fleet.length ? `<div class="fleet-list" role="group" aria-label="${T('Chọn mẫu robot chuẩn luật ABU 2027', 'Pick an ABU 2027 rule-compliant robot')}">${fleet.map(r => {
        const on = !isUserUpload && fleetId === r.id;
        const fitBadge = r.lift_mm ? `<span class="tag known">${T('Đạt luật 2027', 'Fits 2027')}</span>` : `<span class="tag known">${T('Đạt khung 700 mm', 'Fits 700 mm')}</span>`;
        const meta = `${num(r.mass_kg, 1)} kg · ${num(r.speed_ms, 1)} m/s${r.lift_mm ? ` · ${T('Nâng', 'Lift')} ${r.lift_mm} mm` : ` · ${T('Khung đế 4WD', '4WD chassis')}`} · ${esc(r.licence)}`;
        return `<button type="button" class="fleet-card" data-fleet="${esc(r.id)}" aria-pressed="${on}"><span class="fleet-head"><b>${esc(fleetName(r))}</b>${fitBadge}</span><span class="fleet-meta">${meta}</span><small>${esc(fleetNote(r))}</small></button>`;
      }).join('')}</div>` : '';

      const specCard = isCatalogReal ? part(T('Thông số đối chiếu chuẩn mẫu', 'Model specifications'), `${lines([
        [T('Nguồn & cấu tạo', 'Source & build'), `${esc(activeEntry.maker)}${activeEntry.source_name ? ` (${esc(activeEntry.source_name)})` : ''}`, esc(activeEntry.licence)],
        [T('Khối lượng & kích thước', 'Mass & dimensions'), `${esc(activeEntry.size_mm)} mm`, `${num(activeEntry.mass_kg, 1)} kg`],
        [T('Tốc độ cơ sở tối đa', 'Max base speed'), activeEntry.speed_guess ? T('Hãng không công bố công khai — phỏng đoán cho mô phỏng.', 'Not published by maker — guessed for simulation.') : T('Theo cấu hình chuẩn của mẫu.', 'From the model’s specification.'), `${num(activeEntry.speed_ms, 1)} m/s`, activeEntry.speed_guess ? 'guess' : ''],
        ...(activeEntry.lift_mm ? [[T('Hành trình nâng / tải tay', 'Lift stroke / payload'), `${T('Tải', 'Payload')} ${num(activeEntry.payload_kg, 1)} kg`, `${activeEntry.lift_mm} mm`]] : [[T('Tải khung đế', 'Chassis payload'), T('Đế di động không gắn cột nâng sẵn.', 'Mobile base without built-in lift.'), `${num(activeEntry.payload_kg, 0)} kg`]]),
      ])}<p class="spec-note">${activeEntry.source_url ? `<a href="${esc(activeEntry.source_url)}" target="_blank" rel="noopener">${T('Xem mã nguồn gốc trên GitHub', 'Open upstream source on GitHub')}</a> · ` : ''}${T('Mẫu URDF này dùng chung cho cả bạn và robot đối kháng.', 'This exact URDF runs for both you and the rival.')}</p>`) : '';

      const activeBuild = !mine ? detectBuild(S.rig, S.choice) : null;
      const pickedBuild = TR_BUILDS.find(b => b.id === activeBuild);
      const buildCards = !mine ? `<div class="build-list" role="group" aria-label="${T('Mẫu build cơ khí', 'Mechanical builds')}">${TR_BUILDS.map(b => {
        const [tagTxt, tagCls] = b.tag();
        return `<button type="button" class="build-card" data-build="${b.id}" aria-pressed="${activeBuild === b.id}"><span class="build-head"><b>${b.name()}</b><span class="tag ${tagCls}">${tagTxt}</span></span><small>${b.mistake()}</small></button>`;
      }).join('')}</div>${pickedBuild ? `<p class="build-note"><b>${T('Biểu hiện trên MuJoCo:', 'What MuJoCo shows:')}</b> ${pickedBuild.symptom()} <span>${pickedBuild.lesson()}</span></p>` : `<p class="build-note"><b>${T('Bản tự chỉnh:', 'Custom setup:')}</b> ${T('Đang tự phối thông số. Bảng Chẩn đoán báo trọng tâm, tải nâng và độ trượt.', 'Custom setup. The Diagnostics card shows centre of mass, lift load and slip.')}</p>`}` : '';
      const tr = !mine ? readTradeoffs(S.rig, S.choice) : null;
      const tradeBench = !mine ? `<p class="fine">${T('Động cơ to hơn thì nặng mũi xe hơn và tốn dòng hơn.', 'A larger actuator adds nose weight and draws more current.')}</p>
        ${slide('trade', 'frame', T('Cỡ khung đáy', 'Chassis frame size'), tr.frame, [19, 10, 42, 2], v => tradeUnit('frame', v))}
        <p class="trade-hint">${T(`Rộng ${mm(S.rig.width)} mm. Khung nặng thì đầm, nhưng phanh trôi xa và leo dốc tốn lực.`, `${mm(S.rig.width)} mm wide. A heavy frame is steady, but brakes farther and climbs harder.`)}</p>
        ${slide('trade', 'act', T('Cỡ cụm nâng & kẹp', 'Lift & gripper actuator size'), tr.act, [1, 0, 3, 1], v => tradeUnit('act', v))}
        <p class="trade-hint">${T(`Mũi nặng ${num(S.rig.nose ?? 0, 1)} kg, kẹp ${num(S.rig.squeeze, 0)} N. Quá 70 N dễ móp thùng.`, `Nose ${num(S.rig.nose ?? 0, 1)} kg, squeeze ${num(S.rig.squeeze, 0)} N. Over 70 N can crush carton.`)}</p>
        ${slide('trade', 'gear', T('Tỉ số truyền bánh', 'Wheel gear reduction'), tr.gear, [1, .5, 3, .1], v => tradeUnit('gear', v))}
        <p class="trade-hint">${T(`Nhanh nhất ${num(S.rig.speed, 1)} m/s. Giảm tỉ số thì nhanh hơn, nhưng yếu dốc và nóng máy.`, `Top speed ${num(S.rig.speed, 1)} m/s. Taller gears are faster, but weak on ramps and hot.`)}</p>
        ${slide('trade', 'tyre', T('Độ bám lốp', 'Tyre grip'), tr.tyre, [.7, .2, 1, .05], v => tradeUnit('tyre', v), guess())}
        <p class="trade-hint">${T('Lốp trơn thì văng cua. Lốp quá bám thì khó xoay tại chỗ và nóng máy.', 'Slick tyres slide. Sticky ones turn hard on the spot and heat the motors.')}</p>` : '';
      const rawSliders = !mine ? RIG_ROWS().map(([id, t, L]) => part(t, `${id === 'hand' ? grip : ''}${less.filter(([k]) => k === (id === 'car' ? 'speed' : id)).map(([k, txt]) => `<p class="warn">${txt} ${unitV(made.rig[k])}.</p>`).join('')}${L.map(([k, name, u, g]) => slide('rig', k, name, S.rig[k], RIG[k], u, g ? guess() : '')).join('')}`)).join('') : '';

      const title = isCatalogReal ? esc(fleetName(activeEntry)) : isUserUpload ? esc(mine.name) : activeEntry ? esc(fleetName(activeEntry)) : T('Xe chở mẫu', 'Sample transporter');
      return [title, `<p>${isUserUpload ? T('Robot của bạn, đọc từ URDF. Đặt làm đối kháng cũng được.', 'Your robot, read from the URDF. It can be the rival too.') : isCatalogReal ? esc(fleetNote(activeEntry)) : T('Chọn robot đúng luật ABU 2027, một trong 5 mẫu lỗi cơ khí, hoặc URDF của bạn.', 'Pick a robot within the ABU 2027 rules, one of 5 mechanical mistakes, or your own URDF.')}</p>
      ${S.err ? note('bad', esc(S.err)) : ''}${bad.length ? checks : ''}${!mine && squeeze >= 70 ? grip : ''}
      <div class="row"><button type="button" class="go" data-do="open">${T('Mở URDF của bạn', 'Open your URDF')}</button>${isUserUpload ? `<button type="button" data-do="sample">${T('Về xe mẫu', 'Back to the sample')}</button>` : `<button type="button" data-do="urdf">${T('Tải URDF xe này', 'Download this URDF')}</button>`}<button type="button" data-do="rival-use">${T('Đặt làm xe đối kháng', 'Use as rival')}</button></div>
      ${fleetHtml ? part(T('Đội hình chuẩn luật ABU 2027 (Cả bạn & đối kháng)', 'ABU 2027 compliant fleet (Player & rival)'), fleetHtml) : ''}
      ${specCard}
      ${mine ? `${joints.length ? part(T('Các khớp điều khiển', 'Joints'), joints.map(h => slide('joint', esc(h.name), esc(h.name), +h.at.toFixed(3), [0, +h.lo.toFixed(4), +h.hi.toFixed(4), h.slide ? .001 : .01], h.slide ? MM : v => `${num(v * 180 / Math.PI, 0)}°`)).join('') + (joints.some(h => h.guess.effort) ? `<p class="fine">${T('File không ghi lực của vài khớp nên trang phải đoán.', 'The file gives no force for some joints, so the page guesses.')}</p>` : '')) : note('warn', T('Robot này không có khớp nào ngoài bánh xe.', 'This robot has no joint besides its wheels.'))}${part(T('Số URDF không ghi', 'Not in a URDF'), `${slide('own', 'top', T('Tốc độ tối đa', 'Top speed'), S.own.top, RIG.speed, M('m/s'))}${slide('own', 'pad', T('Ma sát má kẹp', 'Friction of the pads'), S.own.pad, RIG.pad, v => num(v, 2), guess())}`)}` : `
        ${fold(S, 'builds', T('5 mẫu build cơ khí (Chuẩn → Lỗi kinh điển)', '5 mechanical builds (Baseline to classic errors)'), buildCards, fleetId === 'sample')}
        ${part(T('Tủ tự lắp đánh đổi (4 tham số ràng buộc)', 'Coupled trade-off bench (4 linked controls)'), tradeBench)}
        ${fold(S, 'rawRig', T('Chỉnh chi tiết từng kích thước, lực & trọng tâm', 'Fine-tune every dimension, force & CoM'), rawSliders, false)}
      `}
      ${bad.length ? '' : part(T('So với luật ABU 2027', 'Against the 2027 rules'), checks)}
      ${mine ? '' : fold(S, 'how', T('Xe mẫu dựng thế nào', 'How the sample is made'), `<p>${T('Bốn bánh trượt, một tầng nâng, hai ngón kẹp. Bản lỗi chỉ đổi khối lượng, trọng tâm, động cơ và ma sát.', 'Four skidding wheels, one lift stage, two fingers. The mistakes only change mass, balance, motors and friction.')}</p>`)}`];
    },
    power: () => power(S, (...a) => fold(S, ...a)),
    pad: () => padPanel(S, (...a) => fold(S, ...a)),
    field() {
      const f = F.friction, rv = o.rival || 'off', rBotId = S.rivalBot || 'tr_sprint';
      const rEntry = rBotId === 'same' ? activeEntry : fleet.find(r => r.id === rBotId) || null;
      const rCfg = rivalConfig(rv, rEntry);
      const rSelectHtml = fleet.length && rv !== 'off' ? `<label class="field"><span>${T('Mẫu URDF của robot đối kháng', 'Rival robot URDF model')}</span><select data-rival-bot aria-label="${T('Mẫu URDF của robot đối kháng', 'Rival robot URDF model')}">
        <option value="same" ${rBotId === 'same' ? 'selected' : ''}>${T('Giống xe bạn đang lái (Đấu gương)', 'Same as your robot (Mirror match)')}</option>
        <optgroup label="${T('Robocon TR (ABU 2027)', 'Robocon TR (ABU 2027)')}">${fleet.filter(r => r.group === 'tr').map(r => `<option value="${esc(r.id)}" ${rBotId === r.id ? 'selected' : ''}>${esc(fleetName(r))} (${num(r.speed_ms, 1)} m/s)</option>`).join('')}</optgroup>
        <optgroup label="${T('URDF chi tiết 3D chuẩn luật 2027', '3D URDF models fitting 2027 rules')}">${fleet.filter(r => r.group === 'real').map(r => `<option value="${esc(r.id)}" ${rBotId === r.id ? 'selected' : ''}>${esc(fleetName(r))} (${num(r.speed_ms, 1)} m/s)</option>`).join('')}</optgroup>
      </select></label>` : '';
      const rivalNotes = {
        off: T('Chỉ chạy một mình trên nửa sân của bạn.', 'Solo practice on your half of the field.'),
        easy: T(`Đối thủ chạy chậm (${num(rCfg.speed, 2)} m/s), nghỉ lâu. Hợp để làm quen.`, `The rival runs slowly (${num(rCfg.speed, 2)} m/s) with long pauses. Good for warming up.`),
        medium: T(`Đối thủ chạy đúng tốc độ của mẫu xe (${num(rCfg.speed, 2)} m/s) bằng chính mesh URDF thật ở nửa sân đối diện.`, `Rival runs at the model’s real speed (${num(rCfg.speed, 2)} m/s) using its actual URDF mesh across the field.`),
        hard: T(`Đối thủ chạy gắt (${num(rCfg.speed, 2)} m/s = 135% nhịp thi đấu), giao khối liên tục gây áp lực điểm số.`, `Aggressive rival (${num(rCfg.speed, 2)} m/s = 135% match pace) cycling blocks continuously under pressure.`),
      };
      return [T('Sân 2027', '2027 field'), `<p>${T('Sân ABU Robocon 2027 dựng theo luật và phụ lục V1.1 (10/2026). Không phải bản chính thức.', 'The ABU Robocon 2027 field, from the Rulebook and Appendix V1.1 (October 2026). Not an official model.')} <span class="tag not">${untested()}</span></p>
      ${part(T('Đội của bạn', 'Your team'), choice('side', o.side, [[1, T('Xanh', 'Blue')], [-1, T('Đỏ', 'Red')]], T('Chọn đội', 'Choose a team')))}
      ${part(T('Robot đối thủ tự chạy (nửa sân bên kia)', 'Autonomous rival TR (opposite half)'), `${choice('rival', rv, Object.values(RIVAL_LEVELS).map(r => [r.id, r.label()]), T('Cấp độ robot đối kháng', 'Rival robot difficulty'), 'four')}${rSelectHtml}<p class="fine">${rivalNotes[rv] || rivalNotes.off}</p>`)}
      ${part(T('Khối thật lệch so với bản vẽ', 'Real blocks differ from the drawing'), `<p class="fine">${T('Luật cho lệch 5 % cỡ và 20 % cân nặng. Thử cả hai đầu.', 'The rules allow 5 % in size and 20 % in weight. Try both ends.')}</p>${choice('size', o.size, [[-1, T('Nhỏ nhất', 'Smallest')], [0, T('Đúng cỡ', 'As drawn')], [1, T('To nhất', 'Largest')]], T('Cỡ khối', 'Size of the blocks'))}${choice('mass', o.mass, [[-1, T('Nhẹ nhất', 'Lightest')], [0, T('Đúng cân', 'As written')], [1, T('Nặng nhất', 'Heaviest')]], T('Cân nặng khối', 'Weight of the blocks'))}`)}
      ${part(T('Robot xây', 'Builder robot'), `<label class="tick"><input type="checkbox" data-tick="take" ${o.take ? 'checked' : ''}><span>${T('Coi như robot xây lấy khối đi sau 4 giây', 'Pretend the builder takes each block after 4 seconds')}</span></label><p class="fine">${T('Trang chưa có robot xây. Bỏ chọn thì khối nằm lại ô giao.', 'The page has no builder yet. Without this, blocks stay in the Transfer Area.')}</p>`)}
      ${fold(S, 'mu', T('Ma sát', 'Friction'), `${slide('mu', 'floor', T('Sàn ván sơn', 'Painted plywood'), o.floor ?? f.floor, [0, .2, 1.2, .05], v => num(v, 2), guess())}${slide('mu', 'carton', T('Thùng carton', 'Cardboard'), o.carton ?? f.carton, [0, .1, .9, .05], v => num(v, 2), guess())}<p class="fine">${T('Luật không ghi ma sát. Tự đo: nghiêng ván tới lúc thùng trượt, ma sát = tang góc đó.', 'The rules give no friction. Measure it: tilt a board until the box slides, friction = tangent of that angle.')}</p>`)}
      ${fold(S, 'src', T('Nguồn số đo', 'Where the sizes come from'), `<ul><li><a href="${F.source.rulebook}" target="_blank" rel="noopener">${T('Luật V1.1', 'Rulebook V1.1')}</a></li><li><a href="${F.source.appendix}" target="_blank" rel="noopener">${T('Phụ lục V1.1', 'Appendix V1.1')}</a></li><li><a href="data/robocon_2027.json" download>${T('File số đo của trang', 'The page’s own file of sizes')}</a></li></ul><p class="fine">${T('Luật của vòng Việt Nam có thể khác. Khi có, chỉ cần sửa file số đo.', 'National rounds may use other rules. When they come out, only the file of sizes changes.')}</p>`)}`];
    },
    things() {
      const n = k => made?.things.filter(t => t.kind === k).length ?? 0, e = made?.things.find(t => t.kind === 'earth'), s = made?.things.find(t => t.kind === 'sky'), b = made?.things.find(t => t.kind === 'mustika'), row = (t, name) => t ? [[name, `${MM(t.size)}, ${num(1000 * t.mass, 0)} g`, T(`${n(t.kind)} cái`, `${n(t.kind)}`)]] : [];
      return [T('Đồ vật', 'Things'), `<p>${T('Vật nào cũng cầm, đẩy, xếp và làm rơi được.', 'Everything here can be picked up, pushed, stacked and dropped.')}</p>${made ? lines([...row(e, T('Khối đất', 'Earth Block')), ...row(s, T('Khối trời', 'Sky Block')), ...row(b, T('Bóng Mustika', 'Mustika ball'))]) : ''}
      ${part(T('Thêm đồ của bạn', 'Add your own'), `<p class="fine">${T('Nhận .zip hoặc thư mục có file MuJoCo (.xml) cùng hình .obj, .stl.', 'Takes a .zip or a folder with a MuJoCo file (.xml) and its .obj or .stl shapes.')}</p>${S.packErr ? note('bad', esc(S.packErr)) : ''}<div class="row"><button type="button" class="go" data-do="pack">${T('Mở gói', 'Open a pack')}</button></div>`)}
      ${S.packs.map((p, i) => part(esc(p.pack.name), `<div class="pair"><label class="field"><span>x, m</span><input type="number" step="0.1" min="-5.5" max="5.5" data-at="${i} 0" value="${p.at[0]}"></label><label class="field"><span>y, m</span><input type="number" step="0.1" min="-5.5" max="5.5" data-at="${i} 1" value="${p.at[1]}"></label></div>${slide('turn', i, T('Xoay', 'Turn'), Math.round(p.yaw * 180 / Math.PI), [0, -180, 180, 15], v => `${v}°`)}<div class="row"><button type="button" data-off="${i}">${T('Bỏ ra', 'Remove')}</button></div>`)).join('')}`];
    },
    judge() {
      const L = S.log.slice(-40).reverse(), clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      return [T('Trọng tài', 'Referee'), `${L.length ? lines(L.map(e => [told(e), '', clock(e.t), ['delivered', 'duel_you'].includes(e.kind) ? '' : ['over', 'rival_delivered', 'duel_start'].includes(e.kind) ? 'from' : 'red'])) : `<p>${T('Chưa có gì. Trang chấm phần việc của robot chở khi bạn bắt đầu chạy.', 'Nothing yet. The page judges the transporter’s work once you start.')}</p>`}
      ${part(T('Trang chấm gì', 'What is judged'), lines([
        [T('Khối giao tới', 'Blocks delivered'), T('Đã buông, nằm gọn trong ô 1 × 1 m. Mỗi khối một lần (luật 8.1).', 'Let go, and entirely inside the 1 × 1 m area. Once per block (rule 8.1).'), '+5'],
        [T('Bóp móp thùng carton', 'Crushed cardboard block'), T('Kẹp quá ~70 N mỗi bên (phỏng đoán cho bìa 3 lớp) làm hỏng khối.', 'Squeezing over ~70 N per side (guess for 3-ply carton) ruins the block.'), T('Loại', 'Out'), 'red'],
        [T('Đẩy lê khối trên sàn', 'Dragging blocks on the floor'), T('Ủi trượt khối quá 18 cm khi đáy chạm sàn thay vì nhấc lên.', 'Pushing a block over 18 cm on the floor instead of lifting it.'), T('Lỗi', 'Fault'), 'red'],
        [T('Bóng Mustika rơi sàn', 'Mustika ball dropped'), T('Báo ngay khi bóng lăn khỏi càng/trụ xuống mặt sàn.', 'Reported if the ball drops off the pillar or gripper onto the floor.'), T('Hỏng lượt', 'Dropped'), 'red'],
        [T('Đặt khi xe còn chạm sàn', 'Put down while touching the floor'), T('Không được điểm (luật 3.4.5).', 'No points (rule 3.4.5).')],
        [T('Khối chạm sàn ngoài kho', 'Block on the floor outside the storage'), T('Khối bị loại (luật 5.1.4).', 'The block is out (rule 5.1.4).')],
        [T('Lấn vùng, quá cỡ, quá 3 khối', 'Out of area, too long, over 3 blocks'), T('Báo để bạn sửa. Trận thật có thể bị buộc làm lại.', 'Reported, so that you can fix it. A real match may force a retry.')],
      ]))}
      ${fold(S, 'not', T('Chưa chấm', 'Not judged yet'), `<p>${T('Xây tháp, khối trời, thủ tục làm lại. Trọng tài thật là người quyết định.', 'Towers, Sky Blocks, retries. The real referees decide.')}</p>`)}`];
    },
  };
}
