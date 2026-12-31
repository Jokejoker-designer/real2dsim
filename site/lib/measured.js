// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// What people who do not sell the part measured on it, against what the simulation does. Only numbers that were read at the source. The rules were written before the first comparison, see test/measured.mjs.
// Distances and errors in metres. noise: [distance, how far the readings of one spot scatter, 1 sigma]. shift: [distance, mean reading minus true distance]. total: [distance, both together, rms]. within: [distance, every unit stayed inside this]. px: width of the depth picture it was measured at. density: gyro, degrees a second per root hertz.
import { SENSORS } from './sensors.js';
const D = Math.PI / 180;
export const MEASURED = {
  mid360: [{ by: 'Mitka, Klapa 2025', url: 'https://doi.org/10.5194/isprs-archives-XLVIII-1-W6-2025-147-2025', units: 35, within: [[10, .02]] }], // Mitka et al. 2024, doi 10.3390/s24186010, print how thick a wall looks (15 mm at 5 m, 24 mm at 15 m) but not how they took the edge, so it is not used
  l2: [],
  xt32: [{ by: 'GrandTour, ETH Zürich', url: 'https://grand-tour.leggedrobotics.com/', own: true, noise: [[3.2, .0028], [6.6, .0026], [9.6, .0024], [12.7, .0025]] }], // our own sum over 23,493 pieces of wall in three public recordings: test/xt32_noise.py. These are the lower quarters. The middle is 3.1 to 3.8 mm, but real walls are rough and add to it
  vlp16: [{ by: 'Glennie, Kusari, Facchin 2016', url: 'https://doi.org/10.5194/isprsarchives-XL-3-W4-55-2016', units: 3, noise: [[5, .010]], total: [[10, .0222], [10, .0269], [10, .0267]] }], // a room of 10 by 20 m, the paper gives no single distance
  a1: [{ by: 'Jafri et al. 2022', url: 'https://doi.org/10.1371/journal.pone.0272063', noise: [[1.85, .0167], [1.95, .0124], [2.4, .0171], [3.4, .0216], [4, .0213], [4, .0224], [4, .0154], [4, .0124], [4, .0176], [4, .0148]], shift: [[1.85, -.0602], [1.95, -.021], [2.4, -.0049], [3.4, -.0259], [4, .0173], [4, .0203], [4, .0193], [4, .0291], [4, .0213], [4, .0231]] }], // 1.85 m is glossy plastic, 1.95 m steel
  d435i: [{ by: 'Rustler et al. 2025', url: 'https://doi.org/10.1109/ACCESS.2025.3560810', px: 848, noise: [[2, .015]], shift: [[2, .0374]] }],
  vl53: [{ by: 'Caroleo et al. 2025', url: 'https://arxiv.org/abs/2503.03449', units: 3, noise: [[.1, .0006], [.2, .0012], [.4, .0024], [.6, .0036], [.8, .0048]], shift: [[.1, .0227], [.2, .0265], [.4, .0342], [.6, .0419], [.8, .0496]] }, { by: 'Müller et al. 2022', url: 'https://arxiv.org/abs/2208.12624', noise: [[1, .0034], [1, .0073]], shift: [[1, .019], [1, .042]] }],
  luna: [],
  sr04: [{ by: 'Hunter 2023', url: 'https://doi.org/10.62962/001c.87939', shift: [[.216, -.0071], [.305, -.0001], [.457, -.0092], [.61, .0012], [.762, -.0027], [.762, .0165], [.914, -.0016], [1.067, -.0077], [1.219, -.0079], [1.295, .0058], [1.372, .0009], [1.524, -.0052], [1.651, .008], [1.651, .0075], [1.676, -.0059], [1.829, .001], [1.981, .006], [2.134, -.002], [2.286, .0058], [2.438, -.0013], [2.54, .0041], [2.591, .0035], [2.743, .0043], [2.896, .0025], [3.048, .0023], [3.175, .0056], [3.2, .0128], [3.353, .0087], [3.505, .0006], [3.658, .0015]] }], // the mean of 16 readings each
  mpu: [{ by: 'Rudyk et al. 2020', url: 'https://doi.org/10.3390/s20174841', density: [.009145, .009997, .009533] }, { by: 'Xiong et al. 2017', url: 'https://doi.org/10.18280/mmc_a.900102', density: [.0159] }],
};
/** Hobby servos on a scale: the pull as a share of what the sheet gives at the voltage of the supply. like: the servo of the page with the same sheet. */
export const PULLED = [
  { like: 'kg35', name: '35 kg', share: .59, by: 'ZEUS', url: 'https://hackaday.io/project/181045' }, { like: 'kg35', name: 'DS3235SG', share: .675, by: 'rockcrawler.de', url: 'https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=2' },
  { like: 'kg25', name: 'DS3225MG, 5 V', share: .66, by: 'rockcrawler.de', url: 'https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=4' }, { like: 'kg25', name: 'DS3225MG, 6 V', share: .73, by: 'rockcrawler.de', url: 'https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=4' }, { like: 'kg25', name: 'DS3225MG, 6.8 V', share: .71, by: 'rockcrawler.de', url: 'https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=4' },
  { like: 'mg996r', name: 'MG995, 6 V', share: .89, by: 'rockcrawler.de', url: 'https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/' }, { like: 'mg996r', name: 'MG995, 6 V', share: .75, by: 'Servormances', url: 'https://www.robot-maker.com/forum/topic/11846-un-banc-de-test-de-couple-moteurservo/page-6' }, { like: 'mg996r', name: 'MG995, 5 V', share: .69, by: 'Servormances', url: 'https://www.robot-maker.com/forum/topic/11846-un-banc-de-test-de-couple-moteurservo/page-6' }, { like: 'mg996r', name: 'MG996R, 5 V', share: .67, by: 'forum.arduino.cc', url: 'https://forum.arduino.cc/t/628856' },
];
/** Brushless motors on a test bench: the highest torque, N m. */
export const BENCH = { ak60: { by: 'StaccaToe 2024', url: 'https://arxiv.org/abs/2404.05039', peak: 8.61 } };

// ---------- the same question put to the simulation
/** 1 sigma of one reading at the distance r. px: width of the depth picture. */
export const noiseAt = (id, r, px) => { const s = SENSORS[id]; return s.give === 'depth' ? r * r * s.sub / (s.f * (px || s.w) / s.w * s.base) : s.sigma(r); };
/** The mean error of a unit at the distance r, from the lowest to the highest any unit can have. */
export const shiftAt = (id, r) => { const s = SENSORS[id], b = s.bias || 0, L = s.shift ? [0, .5, 1].map(u => s.shift(r, u)) : [0]; return [Math.min(...L) - b, Math.max(...L) + b]; };
const both = (id, r, px) => { const [a, b] = shiftAt(id, r), m = (a + b) / 2; return Math.hypot(noiseAt(id, r, px), (b - a) / Math.sqrt(12), m); };
/** noise: the model may be this many times off, share: this part of the shifts has to lie inside what the model can draw, tape: how well a target can be placed by hand (m). */
export const RULE = { noise: 1.5, share: .8, tape: .005 };
const mid = L => { const a = [...L].sort((x, y) => x - y), n = a.length; return n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2; };
/** state: 'yes' (it agrees), 'rough' (the simulation is noisier than the real one, everything else agrees), 'no', 'none' (nobody has measured it). noise: model over measured, in: shifts inside, of: how many. */
export function verdict(id) {
  const L = MEASURED[id] || [], R = [], S = []; for (const m of L) { for (const [r, v] of m.noise || []) R.push(noiseAt(id, r, m.px) / v); for (const [r, v] of m.total || []) R.push(both(id, r, m.px) / v); for (const v of m.density || []) R.push(SENSORS[id].gyro / Math.sqrt(50) / D / v); for (const [r, v] of m.shift || []) { const [a, b] = shiftAt(id, r); S.push(v >= a - RULE.tape && v <= b + RULE.tape); } for (const [r, v] of m.within || []) { const [a, b] = shiftAt(id, r); S.push(a >= -v - 1e-9 && b <= v + 1e-9); } }
  const noise = R.length ? mid(R) : null, hit = S.filter(Boolean).length, off = S.length > 0 && hit < RULE.share * S.length, loud = noise > RULE.noise, quiet = noise !== null && noise < 1 / RULE.noise;
  return { state: !L.length ? 'none' : off || quiet ? 'no' : loud ? 'rough' : 'yes', noise, in: hit, of: S.length };
}
/** The same for the servos as they come out of a shop. share: what the page takes off the sheet. */
export function servoVerdict(share) { const L = PULLED.map(p => p.share).sort((a, b) => a - b); return { state: share >= L[Math.floor(L.length / 4)] - 1e-9 && share <= L[Math.ceil(3 * L.length / 4) - 1] + 1e-9 ? 'yes' : 'no', mid: mid(L), lo: L[0], hi: L.at(-1), of: L.length }; }
