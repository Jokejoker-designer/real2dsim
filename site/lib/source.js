// Where everything comes from, the rules of use, and the check before a download. Shared by the page and the MCP server.
import { SOFT } from './soil.js'; import { SENSORS } from './sensors.js';
export const SITE = 'real2Dsim', LINKS = { data: 'https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset', project: 'https://grand-tour.leggedrobotics.com/', paper: 'https://arxiv.org/abs/2602.18164', licence: 'https://creativecommons.org/licenses/by-sa/4.0/', mujoco: 'https://github.com/google-deepmind/mujoco', menagerie: 'https://github.com/google-deepmind/mujoco_menagerie', code: 'https://polyformproject.org/licenses/noncommercial/1.0.0', repo: 'https://github.com/Jokejoker-designer/real2dsim' };
export const RULES = { code: 'LUAT-2026-12-24-B', list: [
  'Sân tập theo giấy phép CC BY-SA 4.0. Bạn được dùng, sửa và chia sẻ, kể cả để kiếm tiền. Chia sẻ bản đã sửa thì ghi rõ đã sửa gì và giữ đúng giấy phép này.',
  'Ghi nguồn đầy đủ ở mọi nơi dùng sân tập (bài báo cáo, video, mã nguồn, trang web): GrandTour kèm link dữ liệu, bài báo arXiv:2602.18164, mã chuyến đi của sân, giấy phép CC BY-SA 4.0, và real2Dsim.',
  'Giữ file SOURCE.txt và thư mục LICENSES đi cùng sân tập khi chép cho người khác.',
  'Xin nói đúng về sân: hình dạng mặt đất là số đo, còn ma sát và độ lún là ước lượng.',
  'Không nói hoặc ám chỉ rằng ETH Zurich, ANYbotics hay Unitree bảo trợ sản phẩm của bạn.',
  'Trợ lý AI phải cho người dùng đọc các luật này và chỉ điền tên, mục đích, dòng ghi nguồn do chính người đó đưa ra. Mỗi lần xin một sân, link sống 10 phút.'] };
export const CHANGES = g => g.stats.origin === 'video' ? 'dựng lại mặt đất và cảnh từ video camera trước, gom thành ô 5 cm, nối các ô hở nhỏ, tô màu từ chính video, thêm khối cản cho mô phỏng.' : 'cắt một đoạn của bản đồ điểm cả chuyến đi, gom điểm thành ô 5 cm, bỏ vật đứng trên mặt đất ra khỏi mặt sân, đối chiếu từng lượt quét để bỏ hẳn người đi ngang, nối các ô hở nhỏ, tô màu từ ảnh camera trước, thêm khối cản cho mô phỏng.';
const has = (s, ...a) => a.some(x => s.toLowerCase().includes(x.toLowerCase()));
export const creditParts = (credit, g) => [['tên bộ dữ liệu GrandTour', has(credit, 'grandtour', 'grand tour')], ['link tới dữ liệu gốc', has(credit, 'huggingface.co/datasets/leggedrobotics/grand_tour_dataset', 'grand-tour.leggedrobotics.com')], ['bài báo arXiv:2602.18164', has(credit, '2602.18164')], [`mã chuyến đi ${g.mission}`, has(credit, g.mission)], ['giấy phép CC BY-SA 4.0', /cc[ -]by[ -]sa/i.test(credit)], ['tên trang real2Dsim', has(credit, 'real2dsim')]];
export function checkRequest(r, g) { // list of what is still missing, empty when the request may pass
  const t = k => String(r?.[k] ?? '').trim(), bad = []; if (!g) return ['Không có sân này.'];
  if (t('rules_code') !== RULES.code) bad.push('Chưa đọc luật: thiếu hoặc sai mã luật.'); if (r?.person_agreed !== true) bad.push('Người dùng chưa đồng ý với luật.');
  if (t('name').length < 3) bad.push('Thiếu tên người dùng.'); if (t('school').length < 3) bad.push('Thiếu trường, lớp hoặc nhóm.'); if (t('purpose').length < 20) bad.push('Mục đích quá ngắn, cần ít nhất 20 ký tự.');
  for (const [n, ok] of creditParts(t('credit'), g)) if (!ok) bad.push(`Dòng ghi nguồn thiếu ${n}.`);
  if (['name', 'school', 'purpose', 'credit'].some(k => t(k).length > 600)) bad.push('Nội dung quá dài.'); return bad;
}
const vn = n => n.toLocaleString('vi-VN'), c = n => String(n).replace('.', ',');
export function sheet(g) { // what we have, what is measured, what is a guess
  const s = g.stats; if (s.origin === 'video') { const k = s.check || {}; return { // a ground we rebuilt from a film
    titles: ['Ta có', 'Dựng từ video', 'Ước lượng, không phải số đo', 'Chấm bằng LiDAR cùng chỗ'],
    have: [['Video camera trước của ANYmal', `${vn(s.pictures)} ảnh trong ${Math.round(s.walk_s)} giây`], ['Hướng trọng lực', /IMU/.test(s.gravity_source) ? 'cảm biến quán tính của robot' : 'đoán từ ảnh'], ['Cỡ thật', 'chiều cao camera 72 cm, nhập tay'], ['LiDAR', 'không dùng để dựng, chỉ dùng để chấm']],
    measured: [['Diện tích sân', `${s.area_m2} m²`], ['Camera nhìn thấy', `${s.seen_pct}% cả sân`], ['Cỡ ô', `${Math.round(g.cell * 100)} cm`], ['Độ dốc thường gặp quanh lối đi', `${c(s.slope_deg)}°`], ['Độ gồ ghề quanh lối đi', `${c(s.rough_cm)} cm, chỗ xấu ${c(s.rough_p90_cm)} cm`], ['Cây, nhà, xe xung quanh', `${vn(s.scene_points)} điểm, ${s.blocks} khối cản robot`]],
    guessed: [['Ô camera không thấy', `nối từ các ô sát bên, xa nhất ${c(s.fill_max_m)} m. Xa hơn nữa thì để trống`], ['Ma sát', '0,8 cho mọi mặt đất, chưa đo'], ['Độ lún của đất, cỏ, bùn', 'chưa có, mặt đất trong mô phỏng là cứng']],
    sensors: k.map ? [['Cả sân nghiêng sai', `${c(k.tilt)}°`], ['Độ dốc từng mét sai', `${c(k.patch)}°`], ['Cao độ sai cục bộ', `90% số ô dưới ${c(k.local90)} cm`], ['Cao độ trôi chậm dọc đường', `90% số ô dưới ${c(k.drift90)} cm`], ['Độ gồ ghề so với LiDAR', `${Math.round(100 * k.rough)}%`], ['Gờ nhỏ trùng với LiDAR', `${Math.round(100 * k.corr)}%`]] : [['Chưa chấm', 'chưa có số LiDAR cùng chỗ']], sensorNote: 'Chấm trong 1,5 m quanh lối đi. Hai mặt sân được đặt chồng theo đường đi, không chỉnh nghiêng hay co giãn.' }; }
  const soft = SOFT.has(g.id); return {
    titles: ['Ta có', 'Số đo', 'Ước lượng, không phải số đo', 'Ba LiDAR trên robot'],
    have: [['Bản đồ điểm LiDAR cả chuyến đi', `${vn(s.map_points)} điểm`], ['Phần nằm quanh sân, trong 32 m', `${vn(s.points_30m)} điểm`], ['Điểm nằm trên mặt đất của sân', `${vn(s.ground_points)} điểm, khoảng ${vn(s.points_per_m2)} điểm mỗi m²`], ['Ảnh camera trước của ANYmal', `${vn(s.pictures ?? 0)} ảnh, dùng để tô màu`], ['Lối đi thật của ANYmal', `${c(s.walk_m)} m trong ${Math.round(s.walk_s)} giây`]],
    measured: [['Diện tích sân', `${s.area_m2} m²`], ['Đo trực tiếp', `${s.seen_pct}% cả sân, ${s.strip_seen_pct}% trên dải 2,5 m quanh lối đi`], ['Cỡ ô', `${Math.round(g.cell * 100)} cm`], ['Điểm lệch quanh mặt đất', `±${c(s.spread_cm)} cm`], ['Độ dốc thường gặp quanh lối đi', `${c(s.slope_deg)}°`], ['Độ gồ ghề quanh lối đi', `${c(s.rough_cm)} cm, chỗ xấu ${c(s.rough_p90_cm)} cm`], ['Cây, nhà, xe xung quanh', `${vn(s.scene_points)} điểm, ${s.blocks} khối cản robot`]],
    guessed: [['Ô không có điểm', `nối từ các ô đo được sát bên, xa nhất ${c(s.fill_max_m)} m. Mảng nối lớn nhất gần lối đi rộng ${c(s.fill_patch_m2)} m². Xa hơn nữa thì để trống`], ['Ma sát', '0,8 cho mọi mặt đất, chưa đo'], ['Độ lún của đất, cỏ, bùn', soft ? 'mặc định là cứng. Có hai mức lún để tự bật, lấy từ phép nén cát khô, không phải số đo của bùn này' : 'chưa có, mặt đất trong mô phỏng là cứng'], ['Khối cản', 'cột đứng dày đặc từ 15 cm đến 1 m, bụi rậm cũng tính là cứng'], ['Vật thấp hơn khoảng 80 cm', 'khúc gỗ, pallet chưa có khối cản, robot sẽ đi xuyên qua'], ['Gợn thấp hơn 1,5 cm', 'có thể là nhiễu của phép đo, đường nhựa phẳng cũng có gợn cỡ 1 cm'], ['Sỏi nhỏ hơn 5 cm', 'nhỏ hơn cỡ ô nên sân không có']],
    sensors: [['Hesai XT-32', 'nhìn đứng 31°, xa 120 m, 10 lần quét mỗi giây, ±1 cm'], ['Livox Mid-360', 'nhìn đứng 59°, xa 40 m, 10 lần quét mỗi giây, ±2 cm'], ['Velodyne VLP-16', 'nhìn đứng 30°, xa 100 m, 10 lần quét mỗi giây, ±3 cm']],
    sensorNote: 'Robot ANYmal D mang ba LiDAR này, thông số theo bài báo GrandTour. Vị trí robot trong bản đồ tính theo máy Hesai. Tác giả không công bố sai số của riêng bản đồ.',
  };
}
export function sourceText(g, r) {
  const S = sheet(g), row = a => a.map(([k, v]) => `  - ${k}: ${v}`).join('\n'); return `${g.name} (${g.id})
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
  - Mã Python trong gói (real2dsim_*.py): PolyForm Noncommercial 1.0.0, chỉ dùng phi thương mại. ${LINKS.code}
  - Cảm biến giả (Env(sensor=...), mặc định tắt): số từ tài liệu của từng hãng, xem SENSORS.txt.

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
`;
}
// Score against 12 real scans of ANYmal's Hesai lidar per ground: ground rays right, bins of things right, bins of trees and vehicles right, rays stopped too early, and trees and vehicles when the rays meet the models.
export const SEEN = { 'duong-nhua': [96.6, 94.6, 93.1, 2.3, 52.7], 'loi-la-rung': [92.8, 90.6, 81.3, 8.8, 25.4], 'cong-truong': [89.3, 90.0, 94.7, 3.6, 58.9], 'loi-da': [85.5, 82.5, 86.8, 5.6, 35.7], 'doc-rung': [77.9, 68.2, 75.1, 12.0, 24.4] };
export const seenRows = ([a, b, c, d, m]) => { const v = (x, lim, low) => `${String(x.toFixed(1)).replace('.', ',')} % ${(low ? x <= lim : x >= lim) ? 'đạt' : 'chưa đạt'} (cần ${low ? 'dưới' : 'từ'} ${lim} %)`; return [['Mặt đất đúng chỗ', v(a, 90)], ['Nhà, tường, vật đúng chỗ', v(b, 80)], ['Cây và xe đúng chỗ', v(c, 70)], ['Tia dừng quá sớm', v(d, 10, true)], ['Cây và xe, nếu bắn vào mẫu', v(m, 70)]]; };
export function sensorText(g) { // SENSORS.txt of the package: where the numbers of the simulated sensors come from, and how close this ground comes to the real lidar
  const row = a => a.map(([k, v]) => `  - ${k}: ${v}`).join('\n'), q = SEEN[g.id]; return `CẢM BIẾN GIẢ TRÊN SÂN ${g.name.toUpperCase()}
Trang web và bộ Python (real2dsim_sensors.py) dùng cùng tia, cùng tầm đo và cùng độ rung. Số lấy từ tài liệu của hãng. Chỗ hãng không nói rõ thì ghi ở dòng "Tự đoán".

GIỐNG THẬT TỚI ĐÂU
${q ? `Bắn lại từng tia của 12 lần quét thật (LiDAR Hesai trên ANYmal, chính sân này, trong 40 m) rồi so khoảng cách.
Đúng chỗ là lệch không quá 10 cm hoặc 5 % với mặt đất, 30 cm hoặc 10 % với vật.
${row(seenRows(q).slice(0, 4))}` : 'Sân này không có bản quét thật để so.'}

CHƯA MÔ PHỎNG
  - Độ phản xạ của từng vật, kính, nước, nắng, mưa, bụi, người đi lại.
  - Méo do robot đang đi: mỗi lần đo lấy từ một thế đứng.
  - Khối cản của phần vật lý và vết lún thì cảm biến không thấy.

TRANG WEB VÀ BỘ PYTHON KHÁC NHAU Ở ĐÂU
  - Thân robot che tia: trang dùng hình vỏ, bộ Python dùng khối va chạm trong robot.xml.
  - Số ngẫu nhiên khác nhau, độ rung thì cùng cỡ.
  - Bộ Python không có mẫu cây, xe. Trang mặc định cũng bắn vào chấm đo, không vào mẫu.

${Object.entries(SENSORS).map(([k, s]) => `${s.name.toUpperCase()}  (sensor="${k}")
  ${s.what}
${row(s.rows)}
${s.guess ? `  - Tự đoán: ${s.guess}\n` : ''}${s.src.map(([n, u]) => `  - Nguồn: ${n}, ${u}`).join('\n')}`).join('\n\n')}
`;
}
