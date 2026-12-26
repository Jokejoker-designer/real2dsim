// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The one way a map gets onto the page: the grounds of the site, a new one published later, and the map of a visitor all go through openMap.
// A map is a set of files that begin with the same name. On the site they lie in data/, in a package they lie together in a .zip:
//   <id>.json        what it is: size, start, walk, solid blocks, figures, where it comes from      needed
//   <id>.bin.gz      heights in mm, state of every cell, scenery points (see decode in ground.js)   needed
//   <id>.surface.gz  what every cell is made of, one number per cell, the order of CLASSES          else the whole ground is `all`, one surface chosen by hand
//   <id>.jpg         the ground seen from above, north up                                           else it is painted by surface
//   <id>.props.json, <id>.dots.gz, <asset>.glb      models to look at, finer points for the sensors
import { decode, gunzip } from './ground.js'; import { CLASSES } from './weather.js'; import { zip, unzip } from './zip.js'; import { T } from './lang.js';

export const FORMAT = 'real2dsim.map', VERSION = 2, CELL = .05, CELLS = [.01, .06]; // CELL: cells of the grounds of the site, m. CELLS: what a map may have, smallest and largest. Version 1 knew cells of 5 cm only
export class MapError extends Error { constructor(t) { super(t); this.name = 'Error'; } }
export const gzip = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const text = u => new TextDecoder().decode(u), num = v => typeof v === 'number' && Number.isFinite(v);

/** Says in plain words what is wrong with the description of a map, or gives nothing back. */
export function check(m) {
  if (!m || typeof m !== 'object') return T('Gói map không có phần mô tả.', 'The map package has no description.');
  if (m.v > VERSION) return T('Gói map này do bản mới hơn tạo ra. Tải lại trang rồi mở lại.', 'This map package was made by a newer version. Reload the page and open it again.');
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(m.id || '')) return T('Mã của map không hợp lệ.', 'The id of the map is not valid.');
  if (![m.nx, m.ny].every(v => Number.isInteger(v) && v >= 8 && v <= 4000) || m.nx * m.ny > 3e6) return T('Map quá nhỏ hoặc quá lớn. Trang mở được tới 3 triệu ô, cỡ 85 × 85 m nếu mỗi ô rộng 5 cm.', 'The map is too small or too large. The page opens up to 3 million cells, about 85 × 85 m with cells of 5 cm.');
  if (!num(m.cell) || m.cell < CELLS[0] - 1e-6 || m.cell > CELLS[1] + 1e-6) return T('Ô của map phải rộng từ 1 đến 6 cm.', 'The cells of the map must be 1 to 6 cm wide.');
  if (![m.x0, m.y0].every(num) || !Number.isInteger(m.n) || m.n < 0 || m.n > 2e6) return T('Vị trí hoặc số điểm của map không đọc được.', 'The position or the number of points of the map cannot be read.');
  if (!Array.isArray(m.walk) || m.walk.length < 2 || m.walk.length > 20000 || !m.walk.every(w => Array.isArray(w) && w.length >= 3 && w.every(num))) return T('Map không có lối đi.', 'The map has no path to walk.');
  if (!Array.isArray(m.boxes) || m.boxes.length > 2e4 || !m.boxes.every(b => Array.isArray(b) && b.length >= 6 && b.every(num) && b[2] > 0 && b[3] > 0 && b[5] > b[4])) return T('Khối cản của map không đọc được.', 'The solid blocks of the map cannot be read.');
  if (typeof m.name !== 'string' || !m.stats || typeof m.stats !== 'object' || (m.source && ![m.source.url, m.source.licence_url].every(u => /^https:\/\/[^\s"'<>]+$/.test(u)))) return T('Gói map thiếu tên, số liệu hoặc nguồn.', 'The map package lacks its name, its figures or its source.');
  if (m.all != null && !CLASSES.includes(m.all)) return T('Loại mặt sân trong gói không có trong danh sách.', 'The surface named in the package is not on the list.'); return '';
}
/** id and read(name) -> bytes or null. Gives { g, jpg, props, file }: the ground as every other part of the page wants it, and the files that belong to it. */
export async function openMap(id, read) {
  const need = async n => { const u = await read(n); if (!u) throw new MapError(T(`Gói map thiếu file ${n}.`, `The map package lacks the file ${n}.`)); return u; }, [head, body, skin, jpg] = await Promise.all([need(`${id}.json`), need(`${id}.bin.gz`), read(`${id}.surface.gz`), read(`${id}.jpg`)]);
  let m; try { m = JSON.parse(text(head)); } catch { throw new MapError(T('Phần mô tả của map không đọc được.', 'The description of the map cannot be read.')); } const wrong = check(m); if (wrong) throw new MapError(wrong);
  const N = m.nx * m.ny, raw = await gunzip(body).catch(() => null); if (raw?.length !== 3 * N + 10 * m.n) throw new MapError(T('Dữ liệu mặt đất không khớp với cỡ map. File có thể bị hỏng lúc tải.', 'The ground data does not fit the size of the map. The file may have been damaged on the way.'));
  const g = decode(m, raw), cls = skin && await gunzip(skin).catch(() => null); g.known = cls?.length === N && cls.every(c => c < CLASSES.length); g.cls = g.known ? cls : new Uint8Array(N).fill(CLASSES.indexOf(m.all ?? 'dirt')); if (!g.state.some(s => s)) throw new MapError(T('Map không có ô mặt đất nào.', 'The map has no ground in it.')); return { g, jpg };
}
/** The map packages inside a zip that was already opened: [{ id, files }]. */
export function findMaps(Z) {
  const names = Object.keys(Z), out = []; for (const n of names) { const a = /^(.*\/|)([a-z0-9][a-z0-9-]{1,40})\.json$/.exec(n); if (!a || !Z[`${a[1]}${a[2]}.bin.gz`]) continue; const files = {}; for (const k of names) if (k.startsWith(a[1]) && !k.slice(a[1].length).includes('/')) files[k.slice(a[1].length)] = Z[k]; out.push({ id: a[2], files }); } return out; // the values of Z are passed on as they are
}
/** Writes the files of a map. g: as openMap gives it (z in m). extra: more files by name. */
export async function writeMap(g, extra = {}) {
  const { z, state, scene, cls, known, ...m } = g, N = z.length, n = scene.n, u = new Uint8Array(3 * N + 10 * n), hi = new Int16Array(N); for (let i = 0; i < N; i++) hi[i] = Math.max(-32767, Math.min(32767, Math.round(1000 * z[i])));
  u.set(new Uint8Array(hi.buffer)); u.set(state, 2 * N); u.set(new Uint8Array(scene.p.buffer, scene.p.byteOffset, 6 * n), 3 * N); u.set(scene.c, 3 * N + 6 * n); u.set(scene.cls, 3 * N + 9 * n); const head = { format: FORMAT, v: Math.abs(m.cell - CELL) < 1e-6 ? 1 : VERSION, ...m, n }, wrong = check(head); if (wrong) throw new MapError(wrong);
  return { [`${m.id}.json`]: new TextEncoder().encode(JSON.stringify(head)), [`${m.id}.bin.gz`]: await gzip(u), ...(known ? { [`${m.id}.surface.gz`]: await gzip(cls) } : {}), ...extra };
}
export const packMap = (id, files) => zip(Object.fromEntries(Object.entries(files).map(([n, u]) => [`${id}/${n}`, u])));
export const unpackMap = async buf => { const Z = await unzip(buf), L = Z ? findMaps(Z) : []; if (!L.length) throw new MapError(T('File này không phải gói map của real2Dsim.', 'This file is not a real2Dsim map package.')); return L[0]; };

/** A picture of the ground from above when the map brings none: one colour per surface, darker on slopes. Row 0 is the south edge. */
const TINT = { asphalt: [92, 96, 102], concrete: [158, 160, 158], paving_brick: [172, 122, 98], tile_glossy: [206, 210, 208], epoxy: [150, 160, 172], wood: [184, 146, 102], metal: [140, 148, 156], gravel: [150, 142, 128], rock: [128, 126, 120], dirt: [150, 124, 94], mud: [106, 86, 66], grass: [116, 142, 82], leaves: [160, 116, 68], sand: [208, 186, 138], packed_gravel: [160, 150, 130], forest_floor: [112, 100, 72] };
export function paint(g) {
  const { nx, ny, z, cls } = g, out = new Uint8ClampedArray(4 * nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, c = TINT[CLASSES[cls[k]]] || TINT.dirt, d = (z[k + (i + 1 < nx ? 1 : 0)] - z[k]) + (z[k + (j + 1 < ny ? nx : 0)] - z[k]), f = 1 - Math.max(-.25, Math.min(.35, 3 * d)) + .05 * (((i * 7349 + j * 9151) % 97) / 97 - .5); for (let a = 0; a < 3; a++) out[4 * k + a] = c[a] * f; out[4 * k + 3] = 255; } return { w: nx, h: ny, data: out };
}
