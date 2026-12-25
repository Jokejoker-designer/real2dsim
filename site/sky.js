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

// Weather in words, for the tab, the panel and the small display over the scene. Rain names follow the usual hourly limits, wind names the Beaufort scale.
import { T, num } from './lib/lang.js'; import { TABLE } from './lib/weather_table.js';
export const RAIN = [0, .5, 1, 2, 3, 5, 8, 12, 20, 30, 50, 75, 100, 150], FOG = [0, 500, 300, 200, 100, 60, 30, 15, 8]; // stops of the sliders
export const force = v => { let b = 0; for (const t of [.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]) if (v >= t) b++; return b; };
export const windName = v => { const b = force(v); return b < 1 ? T('lặng gió', 'calm') : b < 4 ? T('gió nhẹ', 'light wind') : b < 6 ? T('gió vừa', 'fresh wind') : b < 8 ? T('gió mạnh', 'strong wind') : b < 10 ? T('gió bão', 'gale') : T('gió bão mạnh', 'violent storm wind'); };
export const rainName = v => v < .8 ? T('mưa phùn', 'drizzle') : v < 2.5 ? T('mưa nhỏ', 'light rain') : v < 7.6 ? T('mưa vừa', 'moderate rain') : v < 50 ? T('mưa to', 'heavy rain') : T('mưa rất to', 'violent rain');
const up = s => s[0].toUpperCase() + s.slice(1);
export const isIce = w => w.temp <= 0 && w.rain > 0 && w.after > 0;
/** The one or two things that matter most, for the tab. */
export function short(w) {
  const a = []; if (isIce(w)) a.push(T('băng', 'ice')); else if (w.temp <= 0 && w.rain > 0) a.push(T('tuyết rơi', 'snowfall')); else if (w.rain > 0) a.push(w.after > 0 ? T('vừa tạnh mưa', 'after rain') : rainName(w.rain)); else if (w.snow > 0) a.push(T('tuyết phủ', 'snow')); else if (w.frost && w.temp <= 0) a.push(T('sương giá', 'frost')); if (w.fog && w.fog < 300) a.push(T('sương mù', 'fog')); if (force(w.wind) >= (a.length ? 6 : 2)) a.push(windName(w.wind)); return up(a.slice(0, 2).join(', ') || (w.dust ? T('khô, bụi', 'dry, dusty') : T('khô, lặng gió', 'dry and calm')));
}
export function long(w) {
  const a = [], snow = w.temp <= 0 && !isIce(w); if (w.rain > 0) a.push(snow ? T(`Tuyết rơi ${num(w.rain * 60 / 60 * TABLE.snow.cm_per_mm, 1)} cm mỗi giờ, đã ${w.minutes} phút`, `Snowfall ${num(w.rain * TABLE.snow.cm_per_mm, 1)} cm an hour, for ${w.minutes} minutes`) : `${up(rainName(w.rain))} ${num(w.rain, w.rain % 1 ? 1 : 0)} mm/h ${T(`trong ${w.minutes} phút`, `for ${w.minutes} minutes`)}${w.after > 0 ? T(`, tạnh ${w.after} phút trước`, `, stopped ${w.after} minutes ago`) : ''}`); if (isIce(w)) a.push(T('nước đọng đã đóng băng', 'the standing water has frozen')); if (w.snow > 0) a.push(T(`tuyết phủ ${num(w.snow, 0)} cm`, `${num(w.snow, 0)} cm of snow lying`)); if (w.frost && w.temp <= 0) a.push(T('sương giá', 'hoar frost')); if (w.dust) a.push(T('bụi mịn trên mặt cứng', 'fine dust on hard floors'));
  a.push(`${windName(w.wind)} ${num(w.wind, 1)} m/s ${T(`(cấp ${force(w.wind)})`, `(Beaufort ${force(w.wind)})`)}`, `${num(w.temp, 0).replace('-', '−')} °C`); if (w.fog) a.push(T(`sương mù, thấy xa ${w.fog} m`, `fog, ${w.fog} m of sight`)); if (w.soft) a.push(T(`đất tơi sẵn ${num(w.soft, 0)} cm`, `${num(w.soft, 0)} cm of loose soil`)); return up(a.join(', ')) + '.';
}
export const SURFACE = () => ({ asphalt: T('Nhựa đường', 'Asphalt'), concrete: T('Bê tông', 'Concrete'), paving_brick: T('Gạch lát', 'Paving'), tile_glossy: T('Gạch men bóng', 'Glossy tile'), epoxy: T('Sàn epoxy', 'Epoxy floor'), wood: T('Gỗ', 'Wood'), metal: T('Kim loại', 'Metal'), gravel: T('Sỏi rời', 'Loose gravel'), rock: T('Đá', 'Rock'), dirt: T('Đất', 'Dirt'), mud: T('Đất sét, bùn', 'Clay, mud'), grass: T('Cỏ', 'Grass'), leaves: T('Lá rụng', 'Fallen leaves'), sand: T('Cát', 'Sand'), packed_gravel: T('Sỏi nén', 'Packed gravel'), forest_floor: T('Đất rừng', 'Forest floor') });
