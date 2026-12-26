// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Where everything comes from, the rules of use, and the check before a download. Shared by the page and the MCP server.
import { SOFT } from './soil.js'; import { SENSORS } from './sensors.js'; import { about } from './sensors_en.js'; import { T, named, num, dec as c, many as vn } from './lang.js';
export const SITE = 'real2Dsim', LINKS = { data: 'https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset', project: 'https://grand-tour.leggedrobotics.com/', paper: 'https://arxiv.org/abs/2602.18164', licence: 'https://creativecommons.org/licenses/by-sa/4.0/', mujoco: 'https://github.com/google-deepmind/mujoco', menagerie: 'https://github.com/google-deepmind/mujoco_menagerie', code: 'https://mozilla.org/MPL/2.0/', apache: 'https://www.apache.org/licenses/LICENSE-2.0', repo: 'https://github.com/Jokejoker-designer/real2dsim' };
export const RULES = { code: 'LUAT-2026-12-24-B', get list() { return [
  T('Sân tập theo giấy phép CC BY-SA 4.0. Bạn được dùng, sửa và chia sẻ, kể cả để kiếm tiền. Chia sẻ bản đã sửa thì ghi rõ đã sửa gì và giữ đúng giấy phép này.', 'The grounds are licensed under CC BY-SA 4.0. You may use, change and share them, also to earn money. If you share a changed version, say what you changed and keep this licence.'),
  T('Ghi nguồn đầy đủ ở mọi nơi dùng sân tập (bài báo cáo, video, mã nguồn, trang web): GrandTour kèm link dữ liệu, bài báo arXiv:2602.18164, mã chuyến đi của sân, giấy phép CC BY-SA 4.0, và real2Dsim.', 'Give full credit wherever a ground is used (report, video, source code, website): GrandTour with the link to the data, the paper arXiv:2602.18164, the mission code of the ground, the licence CC BY-SA 4.0, and real2Dsim.'),
  T('Giữ file SOURCE.txt và thư mục LICENSES đi cùng sân tập khi chép cho người khác.', 'Keep SOURCE.txt and the LICENSES folder with the ground when you pass it on.'),
  T('Xin nói đúng về sân: hình dạng mặt đất là số đo, còn ma sát và độ lún là ước lượng.', 'Please describe the ground correctly: its shape is measured, friction and sinking are estimates.'),
  T('Không nói hoặc ám chỉ rằng ETH Zurich, ANYbotics hay Unitree bảo trợ sản phẩm của bạn.', 'Do not say or suggest that ETH Zurich, ANYbotics or Unitree endorses your product.'),
  T('Trợ lý AI phải cho người dùng đọc các luật này và chỉ điền tên, mục đích, dòng ghi nguồn do chính người đó đưa ra. Mỗi lần xin một sân, link sống 10 phút.', 'An AI assistant must let its user read these rules, and may only fill in a name, purpose and credit line that the user gave. One request is for one ground, and the link lives 10 minutes.')]; } };
/** Where a ground comes from: 'tour' the GrandTour dataset, 'own' brought by the person at this computer, 'other' published with a source of its own, g.source = { title, by, url, licence, licence_url }. */
export const kind = g => g?.own ? 'own' : g?.mission ? 'tour' : 'other';
/** The rules for one ground. A ground published with a source of its own keeps the licence of that source. */
export const rulesFor = g => kind(g) !== 'other' ? RULES.list : [T(`Sân theo giấy phép ${g.source.licence}. Chia sẻ lại thì giữ đúng điều kiện của giấy phép này và ghi rõ đã sửa gì.`, `The ground is licensed under ${g.source.licence}. If you share it, keep the terms of that licence and say what you changed.`), T(`Ghi nguồn ở mọi nơi dùng sân: ${g.source.title} của ${g.source.by}, link ${g.source.url}, giấy phép ${g.source.licence}, và real2Dsim.`, `Give credit wherever the ground is used: ${g.source.title} by ${g.source.by}, the link ${g.source.url}, the licence ${g.source.licence}, and real2Dsim.`), RULES.list[2], T('Xin nói đúng về sân: hình dạng dựng từ video, ma sát và độ lún là ước lượng.', 'Please describe the ground correctly: its shape was rebuilt from video, friction and sinking are estimates.'), RULES.list.at(-1)];
/** The credit that goes on top of every file saved from the page. */
export const creditLine = g => { const k = kind(g), s = g.source; return k === 'own' ? T('Sân: map riêng của người dùng, giữ trong trình duyệt của họ', 'Ground: the visitor’s own map, kept in their browser') : k === 'other' ? `${T('Sân', 'Ground')}: ${s.title}, ${s.by}, ${s.url}, ${s.licence} (${s.licence_url})` : T(`Sân: GrandTour, ETH Zurich, chuyến ${g.mission}, ${LINKS.data}, CC BY-SA 4.0 (${LINKS.licence}). Đã sửa: ${CHANGES(g)}`, `Ground: GrandTour, ETH Zurich, mission ${g.mission}, ${LINKS.data}, CC BY-SA 4.0 (${LINKS.licence}). Changed from the original: ${CHANGES(g)}`); };
/** The names of the sixteen surfaces. */
export const SURFACE = () => ({ asphalt: T('Nhựa đường', 'Asphalt'), concrete: T('Bê tông', 'Concrete'), paving_brick: T('Gạch lát', 'Paving'), tile_glossy: T('Gạch men bóng', 'Glossy tile'), epoxy: T('Sàn epoxy', 'Epoxy floor'), wood: T('Gỗ', 'Wood'), metal: T('Kim loại', 'Metal'), gravel: T('Sỏi rời', 'Loose gravel'), rock: T('Đá', 'Rock'), dirt: T('Đất', 'Dirt'), mud: T('Đất sét, bùn', 'Clay, mud'), grass: T('Cỏ', 'Grass'), leaves: T('Lá rụng', 'Fallen leaves'), sand: T('Cát', 'Sand'), packed_gravel: T('Sỏi nén', 'Packed gravel'), forest_floor: T('Đất rừng', 'Forest floor') });
/** How sure the size in metres is, for a map that did not come from a LiDAR: [in words, is it verified]. */
export const scaleOf = g => { const s = g.scale, m = s?.camera_m && num(s.camera_m, 2); return g.by === 'mujoco' && s?.source !== 'checked' ? [T('theo số trong file, trang không kiểm được', 'as written in the file, the page cannot check it'), false] : s?.source === 'checked' ? [T(`đã đối chiếu với khoảng cách thật ${num(s.true_m, 2)} m, map lệch ${num(Math.abs(s.off), 1)}%`, `compared with a true distance of ${num(s.true_m, 2)} m, the map is ${num(Math.abs(s.off), 1)}% off`), true] : s?.source === 'reference' ? [T('có mốc đo thật trong lúc quay', 'fixed by a reference measured while filming'), true] : s?.source === 'camera height' ? [T(`theo chiều cao camera ${m} m đã đo, chưa đối chiếu với vật nào`, `from a measured camera height of ${m} m, not checked against any object`), false] : m ? [T(`theo chiều cao camera mặc định ${m} m, chưa đo thật`, `from a default camera height of ${m} m, never measured`), false] : [T('chưa có mốc đo nào', 'nothing to check it against'), false]; };
/** How wide the cells of a ground are, in words. */
export const cellOf = g => `${c(Math.round(1000 * g.cell) / 10)} cm`;
/** The sheet of a map that has no LiDAR behind it. */
export function mapSheet(g) {
  const s = g.stats, surface = g.all ? SURFACE()[g.all] : '', r2s = g.by === 'real2sim3d'; return {
    have: [[T('Dựng từ', 'Made from'), r2s ? T('video điện thoại, bằng Real2Sim3D', 'a phone video, by Real2Sim3D') : T('cảnh MuJoCo do bạn mở', 'a MuJoCo scene you opened')], [T('Tỷ lệ mét', 'Size in metres'), scaleOf(g)[0]], [T('Loại bề mặt', 'Kind of surface'), g.known ? T(`Real2Sim3D đoán từ video, còn ${s.unlabelled_pct ?? 0}% diện tích không nhận ra nên tính theo loại phổ biến nhất`, `guessed by Real2Sim3D from the video, ${s.unlabelled_pct ?? 0}% of the area was not recognised and counts as the most common kind`) + (g.by_hand_pct ? T(`, ${c(g.by_hand_pct)}% diện tích được sửa tay`, `, ${c(g.by_hand_pct)}% of the area was corrected by hand`) : '') : T(`file không ghi, ${surface ? `chọn tay là ${surface.toLowerCase()} cho cả sân` : 'tạm tính là đất'}`, `the file does not say, ${surface ? `set by hand to ${surface.toLowerCase()} for all of it` : 'treated as dirt for now'}`)], [T('Lối đi', 'Path'), g.way === 'filmed' ? T('đường người quay đã đi, phần còn trống', 'where the person filming walked, the free part of it') : T('trang tự tìm qua chỗ trống rộng nhất', 'found by the page through the widest free space')], ...(g.left_out ? [[T('Bỏ lại', 'Left out'), g.by === 'real2sim3d' ? T(`${g.left_out} vật bạn đã đặt nhưng file không ghi kích thước`, `${g.left_out} placed ${g.left_out === 1 ? 'object that comes' : 'objects that come'} without a size`) : T(`${g.left_out} vật là lưới 3D hoặc robot, trang chưa nhận`, `${g.left_out} meshes or robots, which the page does not take in`)]] : [])],
    measured: [[T('Diện tích có mặt đất', 'Area with ground'), `${c(s.area_m2)} m²`], ...(r2s ? [[T('Camera nhìn thấy, trong 2,5 m quanh lối', 'Seen by the camera, within 2.5 m of the path'), `${s.seen_pct}%`]] : []), [T('Cỡ ô', 'Cell size'), g.gathered ? T(`${cellOf(g)}, gộp từ ô ${cellOf({ cell: g.gathered })} vì map quá nhiều ô. Khe hẹp hơn 5 cm gần như biến mất`, `${cellOf(g)}, gathered from cells of ${cellOf({ cell: g.gathered })} because the map has too many. Gaps narrower than 5 cm are mostly gone`) : cellOf(g)], ...(s.slope_deg != null ? [[T('Độ dốc thường gặp quanh lối đi', 'Typical slope around the path'), `${c(s.slope_deg)}°`], [T('Độ gồ ghề quanh lối đi', 'Roughness around the path'), T(`${c(s.rough_cm)} cm, chỗ xấu ${c(s.rough_p90_cm)} cm`, `${c(s.rough_cm)} cm, ${c(s.rough_p90_cm)} cm in the rough spots`)]] : []), [T('Vật quanh lối', 'Things around it'), T(`${vn(s.scene_points)} điểm, ${s.blocks} khối cản robot`, `${vn(s.scene_points)} points, ${s.blocks} solid blocks`)]],
    guessed: [[T('Ô không nhìn thấy', 'Cells nobody saw'), T('để trống, robot bước vào là hết lượt. Ô nối từ ô bên cạnh được đánh dấu riêng', 'left open, a robot that steps there ends its run. Cells joined from their neighbours are marked')], [T('Ma sát', 'Friction'), T('0,8 lúc khô ráo, bật Thời tiết thì theo bề mặt. Chưa ai đo tại chỗ', '0.8 when dry, by surface with Weather on. Nobody measured it on site')], [T('Khối cản', 'Solid blocks'), T('hộp thẳng đứng, thường to hơn vật thật một chút', 'upright boxes, usually a little larger than the real thing')]],
  };
}
/** Was this ground rebuilt from a film? Otherwise a LiDAR measured it. */
export const filmed = g => /^video/.test(g?.origin || g?.stats?.origin || '');
// The eight tests of a ground from video, in the order of the numbers in `miss`. The limits were fixed before the first ground was scored.
const cm = v => `${c(v)} cm`, pc = v => `${c(v)}%`, TESTS = [['tilt', 'Cả sân nghiêng sai', 'Tilt error of the whole ground', v => `${c(v)}°`, '≤ 2°'], ['patch', 'Độ dốc từng mét sai', 'Slope error per metre', v => `${c(v)}°`, '≤ 3°'], ['local90', 'Cao độ sai cục bộ, 90% số ô', 'Local height error, 90% of cells', cm, '≤ 4 cm'], ['fake', 'Gờ không có thật', 'Edges that are not there', pc, '≤ 0.5%'], ['cover', 'Mặt đất nhìn thấy gần lối đi', 'Ground seen near the path', pc, '≥ 60%'], ['block', 'Khối cản cách lối đi thật', 'Nearest block to the real path', v => v >= 99 ? T('không có khối nào', 'no block') : `${c(v)} m`, '≥ 0.3 m'], ['rough', 'Độ gồ ghề so với LiDAR', 'Roughness compared with LiDAR', v => `${Math.round(100 * v)}%`, '70–140%'], ['corr', 'Gờ nhỏ trùng với LiDAR', 'Small bumps that match LiDAR', v => `${Math.round(100 * v)}%`, '≥ 50%']];
/** The score of a ground from video: null when nobody scored it, else how many of the eight it passes and which it fails. */
export const marks = g => { const k = g?.stats?.check; return k?.miss ? { n: 8 - k.miss.length, miss: k.miss.map(i => T(TESTS[i - 1][1], TESTS[i - 1][2])), rows: TESTS.map(([n, vi, en, say, lim], i) => [T(vi, en), say(k[n]), c(lim), !k.miss.includes(i + 1)]) } : null; };
export const CHANGES = g => filmed(g) ? T('dựng lại mặt đất và cảnh từ video camera trước, gom thành ô 5 cm, nối các ô hở nhỏ, tô màu từ chính video, thêm khối cản cho mô phỏng.', 'ground and scene rebuilt from the video of the front camera, gathered into 5 cm cells, small gaps joined, coloured from the same video, solid blocks added for simulation.') : T('cắt một đoạn của bản đồ điểm cả chuyến đi, gom điểm thành ô 5 cm, bỏ vật đứng trên mặt đất ra khỏi mặt sân, đối chiếu từng lượt quét để bỏ hẳn người đi ngang, nối các ô hở nhỏ, tô màu từ ảnh camera trước, thêm khối cản cho mô phỏng.', 'part of the point map of the whole mission cut out, points gathered into 5 cm cells, things standing on the ground taken out of the ground surface, passers-by removed by comparing the single scans, small gaps joined, coloured from the front camera, solid blocks added for simulation.');
const has = (s, ...a) => a.some(x => s.toLowerCase().includes(x.toLowerCase()));
export const creditParts = (credit, g) => kind(g) === 'other' ? [[T(`tên nguồn ${g.source.title}`, `the name of the source, ${g.source.title}`), has(credit, g.source.title)], [T('link tới nguồn', 'a link to the source'), has(credit, g.source.url)], [T(`giấy phép ${g.source.licence}`, `the licence ${g.source.licence}`), has(credit, g.source.licence)], [T('tên trang real2Dsim', 'the site name real2Dsim'), has(credit, 'real2dsim')]] : [[T('tên bộ dữ liệu GrandTour', 'the dataset name GrandTour'), has(credit, 'grandtour', 'grand tour')], [T('link tới dữ liệu gốc', 'a link to the original data'), has(credit, 'huggingface.co/datasets/leggedrobotics/grand_tour_dataset', 'grand-tour.leggedrobotics.com')], [T('bài báo arXiv:2602.18164', 'the paper arXiv:2602.18164'), has(credit, '2602.18164')], [T(`mã chuyến đi ${g.mission}`, `the mission code ${g.mission}`), has(credit, g.mission)], [T('giấy phép CC BY-SA 4.0', 'the licence CC BY-SA 4.0'), /cc[ -]by[ -]sa/i.test(credit)], [T('tên trang real2Dsim', 'the site name real2Dsim'), has(credit, 'real2dsim')]];
export function checkRequest(r, g) { // list of what is still missing, empty when the request may pass
  const t = k => String(r?.[k] ?? '').trim(), bad = []; if (!g) return [T('Không có sân này.', 'There is no such ground.')];
  if (t('rules_code') !== RULES.code) bad.push(T('Chưa đọc luật: thiếu hoặc sai mã luật.', 'Rules not read: the rules code is missing or wrong.')); if (r?.person_agreed !== true) bad.push(T('Người dùng chưa đồng ý với luật.', 'The user has not agreed to the rules.'));
  if (t('name').length < 3) bad.push(T('Thiếu tên người dùng.', 'The name is missing.')); if (t('school').length < 3) bad.push(T('Thiếu trường, lớp hoặc nhóm.', 'The school, class or group is missing.')); if (t('purpose').length < 20) bad.push(T('Mục đích quá ngắn, cần ít nhất 20 ký tự.', 'The purpose is too short, at least 20 characters are needed.'));
  for (const [n, ok] of creditParts(t('credit'), g)) if (!ok) bad.push(T(`Dòng ghi nguồn thiếu ${n}.`, `The credit line lacks ${n}.`));
  if (['name', 'school', 'purpose', 'credit'].some(k => t(k).length > 600)) bad.push(T('Nội dung quá dài.', 'The text is too long.')); return bad;
}
export function sheet(g) { // what we have, what is measured, what is a guess
  if (kind(g) !== 'tour') return { titles: [T('Ta có', 'What we have'), T('Trên map', 'On the map'), T('Ước lượng, không phải số đo', 'Estimates, not measurements'), ''], ...mapSheet(g), sensors: [], sensorNote: '' }; const s = g.stats; if (filmed(g)) { const k = s.check || {}, m = marks(g); return { // a ground we rebuilt from a film
    titles: [T('Ta có', 'What we have'), T('Dựng từ video', 'Rebuilt from video'), T('Ước lượng, không phải số đo', 'Estimates, not measurements'), T('Chấm bằng LiDAR cùng chỗ', 'Scored with LiDAR at the same place')],
    have: [[T('Video camera trước của ANYmal', 'Video of ANYmal’s front camera'), T(`${vn(s.pictures)} ảnh trong ${Math.round(s.walk_s)} giây`, `${vn(s.pictures)} pictures in ${Math.round(s.walk_s)} seconds`)], [T('Hướng trọng lực', 'Direction of gravity'), /IMU/.test(s.gravity_source) ? T('hệ định vị quán tính gắn trên robot', 'the inertial navigation system on the robot') : T('đoán từ ảnh', 'guessed from the pictures')], [T('Cỡ thật', 'True size'), T('chiều cao camera 72 cm, nhập tay', 'camera height 72 cm, entered by hand')], ['LiDAR', T('không dùng để dựng, chỉ dùng để chấm', 'not used to build it, only to score it')]],
    measured: [[T('Diện tích sân', 'Area'), `${s.area_m2} m²`], [T('Camera nhìn thấy', 'Seen by the camera'), T(`${s.seen_pct}% cả sân`, `${s.seen_pct}% of the ground`)], [T('Cỡ ô', 'Cell size'), `${Math.round(g.cell * 100)} cm`], [T('Độ dốc thường gặp quanh lối đi', 'Typical slope around the path'), `${c(s.slope_deg)}°`], [T('Độ gồ ghề quanh lối đi', 'Roughness around the path'), T(`${c(s.rough_cm)} cm, chỗ xấu ${c(s.rough_p90_cm)} cm`, `${c(s.rough_cm)} cm, ${c(s.rough_p90_cm)} cm in the rough spots`)], [T('Cây, nhà, xe xung quanh', 'Trees, buildings and cars around it'), T(`${vn(s.scene_points)} điểm, ${s.blocks} khối cản robot`, `${vn(s.scene_points)} points, ${s.blocks} solid blocks`)]],
    guessed: [[T('Ô camera không thấy', 'Cells the camera did not see'), T(`nối từ các ô sát bên, xa nhất ${c(s.fill_max_m)} m. Xa hơn nữa thì để trống`, `joined from the cells next to them, at most ${c(s.fill_max_m)} m away. Anything further is left empty`)], [T('Ma sát', 'Friction'), T('0,8 cho mọi mặt đất, chưa đo', '0.8 for every surface, not measured')], [T('Độ lún của đất, cỏ, bùn', 'Sinking of soil, grass and mud'), T('chưa có, mặt đất trong mô phỏng là cứng', 'not modelled, the ground is hard in the simulation')]],
    sensors: m ? [...m.rows.map(([n, v, lim, ok]) => [n, `${v} (${T('cần', 'needs')} ${lim}), ${ok ? T('đạt', 'passed') : T('trượt', 'failed')}`]), [T('Cao độ trôi chậm dọc đường, không tính điểm', 'Slow height drift along the way, not scored'), T(`90% số ô dưới ${c(k.drift90)} cm`, `90% of cells under ${c(k.drift90)} cm`)]] : [[T('Chưa chấm', 'Not scored yet'), T('chưa có số LiDAR cùng chỗ', 'no LiDAR figures for this place')]], sensorNote: T('Chấm trong 1,5 m quanh lối đi. Hai mặt sân được đặt chồng theo đường đi, không chỉnh nghiêng hay co giãn.', 'Scored within 1.5 m of the path. The two grounds are laid over each other along the path, without correcting tilt or scale.') }; }
  const soft = SOFT.has(g.id); return {
    titles: [T('Ta có', 'What we have'), T('Số đo', 'Measured'), T('Ước lượng, không phải số đo', 'Estimates, not measurements'), T('Ba LiDAR trên robot', 'The three LiDARs on the robot')],
    have: [[T('Bản đồ điểm LiDAR cả chuyến đi', 'LiDAR point map of the whole mission'), T(`${vn(s.map_points)} điểm`, `${vn(s.map_points)} points`)], [T('Phần nằm quanh sân, trong 32 m', 'The part around this ground, within 32 m'), T(`${vn(s.points_30m)} điểm`, `${vn(s.points_30m)} points`)], [T('Điểm nằm trên mặt đất của sân', 'Points on the ground itself'), T(`${vn(s.ground_points)} điểm, khoảng ${vn(s.points_per_m2)} điểm mỗi m²`, `${vn(s.ground_points)} points, about ${vn(s.points_per_m2)} per m²`)], [T('Ảnh camera trước của ANYmal', 'Pictures of ANYmal’s front camera'), T(`${vn(s.pictures ?? 0)} ảnh, dùng để tô màu`, `${vn(s.pictures ?? 0)} pictures, used for colour`)], [T('Lối đi thật của ANYmal', 'The path ANYmal really walked'), T(`${c(s.walk_m)} m trong ${Math.round(s.walk_s)} giây`, `${c(s.walk_m)} m in ${Math.round(s.walk_s)} seconds`)]],
    measured: [[T('Diện tích sân', 'Area'), `${s.area_m2} m²`], [T('Đo trực tiếp', 'Measured directly'), T(`${s.seen_pct}% cả sân, ${s.strip_seen_pct}% trên dải 2,5 m quanh lối đi`, `${s.seen_pct}% of the ground, ${s.strip_seen_pct}% of the 2.5 m strip around the path`)], [T('Cỡ ô', 'Cell size'), `${Math.round(g.cell * 100)} cm`], [T('Điểm lệch quanh mặt đất', 'Spread of points around the surface'), `±${c(s.spread_cm)} cm`], [T('Độ dốc thường gặp quanh lối đi', 'Typical slope around the path'), `${c(s.slope_deg)}°`], [T('Độ gồ ghề quanh lối đi', 'Roughness around the path'), T(`${c(s.rough_cm)} cm, chỗ xấu ${c(s.rough_p90_cm)} cm`, `${c(s.rough_cm)} cm, ${c(s.rough_p90_cm)} cm in the rough spots`)], [T('Cây, nhà, xe xung quanh', 'Trees, buildings and cars around it'), T(`${vn(s.scene_points)} điểm, ${s.blocks} khối cản robot`, `${vn(s.scene_points)} points, ${s.blocks} solid blocks`)]],
    guessed: [[T('Ô không có điểm', 'Cells without points'), T(`nối từ các ô đo được sát bên, xa nhất ${c(s.fill_max_m)} m. Mảng nối lớn nhất gần lối đi rộng ${c(s.fill_patch_m2)} m². Xa hơn nữa thì để trống`, `joined from measured cells next to them, at most ${c(s.fill_max_m)} m away. The largest joined patch near the path covers ${c(s.fill_patch_m2)} m². Anything further is left empty`)], [T('Ma sát', 'Friction'), T('0,8 cho mọi mặt đất, chưa đo', '0.8 for every surface, not measured')], [T('Độ lún của đất, cỏ, bùn', 'Sinking of soil, grass and mud'), soft ? T('mặc định là cứng. Có hai mức lún để tự bật, lấy từ phép nén cát khô, không phải số đo của bùn này', 'hard by default. Two sinking levels can be switched on, taken from press tests on dry sand, not measured on this mud') : T('chưa có, mặt đất trong mô phỏng là cứng', 'not modelled, the ground is hard in the simulation')], [T('Khối cản', 'Solid blocks'), T('cột đứng dày đặc từ 15 cm đến 1 m, bụi rậm cũng tính là cứng', 'dense columns from 15 cm to 1 m high, bushes count as solid too')], [T('Vật thấp hơn khoảng 80 cm', 'Things lower than about 80 cm'), T('khúc gỗ, pallet chưa có khối cản, robot sẽ đi xuyên qua', 'logs and pallets have no solid block yet, the robot walks through them')], [T('Gợn thấp hơn 1,5 cm', 'Ripples under 1.5 cm'), T('có thể là nhiễu của phép đo, đường nhựa phẳng cũng có gợn cỡ 1 cm', 'may be noise of the measurement, even flat asphalt shows ripples of about 1 cm')], [T('Sỏi nhỏ hơn 5 cm', 'Gravel under 5 cm'), T('nhỏ hơn cỡ ô nên sân không có', 'smaller than a cell, so the ground does not have it')]],
    sensors: [['Hesai XT-32', T('nhìn đứng 31°, xa 120 m, 10 lần quét mỗi giây, ±1 cm', '31° vertical view, 120 m range, 10 scans per second, ±1 cm')], ['Livox Mid-360', T('nhìn đứng 59°, xa 40 m, 10 lần quét mỗi giây, ±2 cm', '59° vertical view, 40 m range, 10 scans per second, ±2 cm')], ['Velodyne VLP-16', T('nhìn đứng 30°, xa 100 m, 10 lần quét mỗi giây, ±3 cm', '30° vertical view, 100 m range, 10 scans per second, ±3 cm')]],
    sensorNote: T('Robot ANYmal D mang ba LiDAR này, thông số theo bài báo GrandTour. Vị trí robot trong bản đồ tính theo máy Hesai. Tác giả không công bố sai số của riêng bản đồ.', 'The ANYmal D robot carries these three LiDARs, figures from the GrandTour paper. The robot’s position in the map is relative to the Hesai. The authors do not publish an error for the map itself.'),
  };
}
export function sourceText(g, r) {
  if (kind(g) === 'other') { const m = mapSheet(g), s = g.source; return `${named(g)} (${g.id})\n${s.title}, ${s.by}, ${s.url}\n${T('Giấy phép', 'Licence')}: ${s.licence}, ${s.licence_url}\n\n${T('DÒNG GHI NGUỒN BẠN ĐÃ CAM KẾT DÙNG', 'THE CREDIT LINE YOU AGREED TO USE')}\n  ${r.credit.trim()}\n\n${T('NGƯỜI TẢI', 'DOWNLOADED BY')}\n  ${r.name.trim()}, ${r.school.trim()}\n  ${T('Mục đích', 'Purpose')}: ${r.purpose.trim()}\n  ${T('Ngày tải', 'Date')}: ${new Date().toISOString().slice(0, 10)}\n\n${[...m.have, ...m.measured, ...m.guessed].map(([k, v]) => `  - ${k}: ${v}`).join('\n')}\n\n${T('LUẬT', 'RULES')} (${RULES.code})\n${rulesFor(g).map((t, i) => `  ${i + 1}. ${t}`).join('\n')}\n`; }
  const S = sheet(g), row = a => a.map(([k, v]) => `  - ${k}: ${v}`).join('\n'); return T(`${g.name} (${g.id})
Sân tập của ${SITE}, dựng từ bộ dữ liệu GrandTour, chuyến ${g.mission}.

DÒNG GHI NGUỒN BẠN ĐÃ CAM KẾT DÙNG
  ${r.credit.trim()}

NGƯỜI TẢI
  ${r.name.trim()}, ${r.school.trim()}
  Mục đích: ${r.purpose.trim()}
  Ngày tải: ${new Date().toISOString().slice(0, 10)}

NGUỒN
  - GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. ${LINKS.paper}
  - Dữ liệu: ${LINKS.data}
  - Trang dự án: ${LINKS.project}
  - Giấy phép của sân: CC BY-SA 4.0. ${LINKS.licence}
    Trang dự án ghi dữ liệu theo CC BY-SA 4.0, thẻ trên Hugging Face ghi MIT (xem ngày 2026-12-24). Trang này theo bản chặt hơn.
  - Đã sửa so với bản gốc: ${CHANGES(g)}
  - Mức lún của nền (Env(soil=...), mặc định tắt): Terramechanics Reference Data, UW-Madison, CC BY 4.0, https://zenodo.org/records/24634640, khớp lại trên cát khô.
  - Robot mẫu Unitree Go2: MuJoCo Menagerie, BSD-3. ${LINKS.menagerie}
  - Mã Python trong gói (real2dsim_*.py): MPL-2.0 (sửa các tệp này phải chia sẻ lại phần sửa theo MPL-2.0). ${LINKS.code}
  - Cảm biến giả (Env(sensor=...), mặc định tắt): số từ tài liệu của từng hãng, xem SENSORS.vi.txt.

${S.titles[0].toUpperCase()}
${row(S.have)}

${S.titles[1].toUpperCase()}
${row(S.measured)}

${S.titles[2].toUpperCase()}
${row(S.guessed)}

${S.titles[3].toUpperCase()}
${row(S.sensors)}
  ${S.sensorNote}

LUẬT (${RULES.code})
${RULES.list.map((t, i) => `  ${i + 1}. ${t}`).join('\n')}
`, `${named(g)} (${g.id})
A training ground of ${SITE}, made from the GrandTour dataset, mission ${g.mission}.

THE CREDIT LINE YOU AGREED TO USE
  ${r.credit.trim()}

DOWNLOADED BY
  ${r.name.trim()}, ${r.school.trim()}
  Purpose: ${r.purpose.trim()}
  Date: ${new Date().toISOString().slice(0, 10)}

SOURCES
  - GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. ${LINKS.paper}
  - Data: ${LINKS.data}
  - Project page: ${LINKS.project}
  - Licence of the ground: CC BY-SA 4.0. ${LINKS.licence}
    The project page states CC BY-SA 4.0 for the data, the tag on Hugging Face says MIT (seen 2026-12-24). We follow the stricter one.
  - Changed from the original: ${CHANGES(g)}
  - Sinking ground (Env(soil=...), off by default): Terramechanics Reference Data, UW-Madison, CC BY 4.0, https://zenodo.org/records/24634640, fitted again on dry sand.
  - Sample robot Unitree Go2: MuJoCo Menagerie, BSD-3. ${LINKS.menagerie}
  - Python code in this package (real2dsim_*.py): MPL-2.0 (modifications to these files must be shared under MPL-2.0). ${LINKS.code}
  - Simulated sensors (Env(sensor=...), off by default): figures from each maker's documents, see SENSORS.txt.

${S.titles[0].toUpperCase()}
${row(S.have)}

${S.titles[1].toUpperCase()}
${row(S.measured)}

${S.titles[2].toUpperCase()}
${row(S.guessed)}

${S.titles[3].toUpperCase()}
${row(S.sensors)}
  ${S.sensorNote}

RULES (${RULES.code})
${RULES.list.map((t, i) => `  ${i + 1}. ${t}`).join('\n')}
`);
}
// Score against 12 real scans of ANYmal's Hesai lidar per ground: ground rays right, bins of things right, bins of trees and vehicles right, rays stopped too early, and trees and vehicles when the rays meet the models.
export const SEEN = { 'duong-nhua': [96.6, 94.6, 93.1, 2.3, 52.7], 'loi-la-rung': [92.8, 90.6, 81.3, 8.8, 25.4], 'cong-truong': [89.3, 90.0, 94.7, 3.6, 58.9], 'loi-da': [85.5, 82.5, 86.8, 5.6, 35.7], 'doc-rung': [77.9, 68.2, 75.1, 12.0, 24.4] };
export const seenList = ([a, b, c, d, m]) => [[T('Mặt đất đúng chỗ', 'Ground in the right place'), a, 90], [T('Nhà, tường, vật đúng chỗ', 'Buildings, walls and objects in the right place'), b, 80], [T('Cây và xe đúng chỗ', 'Trees and cars in the right place'), c, 70], [T('Tia dừng quá sớm', 'Rays that stop too early'), d, 10, true], [T('Cây và xe, nếu bắn vào mẫu', 'Trees and cars, when aiming at the models'), m, 70]].map(([t, x, lim, low]) => ({ t, x, need: T(`cần ${low ? 'dưới' : 'từ'} ${lim}`, `needs ${low ? 'under' : 'at least'} ${lim}`), ok: low ? x <= lim : x >= lim }));
export const seenRows = q => seenList(q).map(({ t, x, need, ok }) => [t, T(`${num(x)} % ${ok ? 'đạt' : 'chưa đạt'} (${need} %)`, `${num(x)}% ${ok ? 'passes' : 'misses'} (${need}%)`)]);
export function sensorText(g) { // SENSORS.txt of the package: where the numbers of the simulated sensors come from, and how close this ground comes to the real lidar
  const row = a => a.map(([k, v]) => `  - ${k}: ${v}`).join('\n'), q = SEEN[g.id]; return T(`CẢM BIẾN GIẢ TRÊN SÂN ${g.name.toUpperCase()}
Trang web và bộ Python (real2dsim_sensors.py) dùng cùng tia, cùng tầm đo và cùng độ rung. Số lấy từ tài liệu của hãng. Chỗ hãng không nói rõ thì ghi ở dòng "Tự đoán".

GIỐNG THẬT TỚI ĐÂU
${q ? `Bắn lại từng tia của 12 lần quét thật (LiDAR Hesai trên ANYmal, chính sân này, trong 40 m) rồi so khoảng cách.
Đúng chỗ là lệch không quá 10 cm hoặc 5 % với mặt đất, 30 cm hoặc 10 % với vật.
${row(seenRows(q).slice(0, 4))}` : 'Sân này không có bản quét thật để so.'}

CHƯA MÔ PHỎNG
  - Độ phản xạ của từng vật, kính, bóng phản chiếu trong vũng nước, nắng, bụi, người đi lại.
  - Méo do robot đang đi: mỗi lần đo lấy từ một thế đứng.
  - ${g.own ? 'Vết lún trên đất mềm thì cảm biến không thấy. Vật có mẫu 3D được thấy đúng hình mẫu, vật khác được thấy qua điểm quét hoặc khối cản của nó.' : 'Khối cản của phần vật lý và vết lún thì cảm biến không thấy.'}

KHI BẬT THỜI TIẾT
  - LiDAR: mưa, tuyết, sương mù làm tia yếu dần (công thức LISA cho mưa). Hạt mưa trả về điểm giả ở gần: 0,15 % đến 6 % số tia, số đo của Linnhoff và cộng sự. Mưa bao nhiêu thì ứng với bao nhiêu điểm giả là trang tự đoán.
  - Sàn ướt nhìn ở góc xiên trả về ít ánh sáng, nên phần sàn ở xa bị mất (công thức Hahner).
  - Tuyết che mặt đất. Băng trên vũng nước là mặt cứng.
  - Camera đo sâu: mất 0,25 % điểm ảnh cho mỗi mm/h mưa, và mất chỗ vũng nước nhìn xiên quá 70°. Đây là số đoán, chưa tìm được số đo.
  - Siêu âm: tốc độ âm thanh đổi theo nhiệt độ, trời lạnh -10 °C thì đọc dài hơn 4,5 %.
  - Chưa tính: giọt nước đọng trên mặt kính cảm biến. Cảm biến quán tính không đổi theo thời tiết.

TRANG WEB VÀ BỘ PYTHON KHÁC NHAU Ở ĐÂU
  - Thân robot che tia: trang dùng hình vỏ, bộ Python dùng khối va chạm trong robot.xml.
  - Số ngẫu nhiên khác nhau, độ rung thì cùng cỡ.
  - ${g.own ? 'Vật trên map có ở cả hai bên. Trong bộ Python, chúng nằm ở objects.xml.' : 'Bộ Python không có mẫu cây, xe. Trang mặc định cũng bắn vào chấm đo, không vào mẫu.'}

${Object.keys(SENSORS).map(k => [k, about(k)]).map(([k, s]) => `${s.name.toUpperCase()}  (sensor="${k}")
  ${s.what}
${row(s.rows)}
${s.guess ? `  - Tự đoán: ${s.guess}\n` : ''}${s.src.map(([n, u]) => `  - Nguồn: ${n}, ${u}`).join('\n')}`).join('\n\n')}
`, `SIMULATED SENSORS ON THE GROUND ${named(g).toUpperCase()}
The web page and the Python kit (real2dsim_sensors.py) use the same rays, the same range and the same noise. The figures come from the makers' documents. Where a maker is not clear, the line "Our guess" says what we assumed.

HOW CLOSE TO REALITY
${q ? `Every ray of 12 real scans (the Hesai LiDAR on ANYmal, this very ground, within 40 m) was shot again and the distances compared.
In the right place means within 10 cm or 5% for the ground, 30 cm or 10% for objects.
${row(seenRows(q).slice(0, 4))}` : 'There are no real scans of this ground to compare with.'}

NOT SIMULATED
  - How well each object reflects, glass, the mirror image in a puddle, sunlight, dust, people walking by.
  - Blur from the walking robot: each scan is taken from one pose.
  - ${g.own ? 'The sensors do not see footprints in soft ground. An object with a 3D model is seen by the shape of that model, any other by its scanned points or its solid block.' : 'The sensors do not see the solid blocks of the physics or the footprints in soft ground.'}

WITH WEATHER ON
  - LiDAR: rain, snow and fog dim the beam (the LISA formula for rain). Drops give false points close by, 0.15% to 6% of the rays as measured by Linnhoff et al. Which rain gives how many is our own reading.
  - Wet floor seen at a flat angle sends little light back, so the far floor goes missing (formula by Hahner et al.).
  - Snow hides the ground. Ice on a puddle is a hard surface.
  - Depth camera: 0.25% of the pixels are lost per mm/h of rain, and puddles seen flatter than 70° are lost. This is a guess, no measurement was found.
  - Ultrasound: the speed of sound changes with temperature, at -10 °C it reads 4.5% too long.
  - Left out: drops on the sensor's own window. The inertial sensor does not change with the weather.

WHERE THE WEB PAGE AND THE PYTHON KIT DIFFER
  - The robot's own body blocks rays: the page uses its drawn shapes, the kit uses the collision shapes in robot.xml.
  - The random numbers differ, the size of the noise is the same.
  - ${g.own ? 'Both have the objects on the map. In the kit they are in objects.xml.' : 'The kit has no tree or car models. The page also aims at the measured points by default, not at the models.'}

${Object.keys(SENSORS).map(k => [k, about(k)]).map(([k, s]) => `${s.name.toUpperCase()}  (sensor="${k}")
  ${s.what}
${row(s.rows)}
${s.guess ? `  - Our guess: ${s.guess}\n` : ''}${s.src.map(([n, u]) => `  - Source: ${n}, ${u}`).join('\n')}`).join('\n\n')}
`);
}
