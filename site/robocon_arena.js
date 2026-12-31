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

// Indoor competition arena visuals for the Robocon 2027 page:
// studio IBL reflections, painted plywood & grip-tape PBR materials, Meshy oak pillars & Mikasa-style volleyball,
// cardboard boxes that bend and fold the way lib/carton.js says,
// live LED scoreboard canvas, and surrounding stadium hall + 4-corner bleachers strictly outside the 11 m field.
import * as THREE from './vendor/three/three.module.min.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js'; import { relief } from './lib/carton.js';

const BASE = 'assets/robocon/';
const loader = new GLTFLoader();
const glbCache = new Map();
const texLoader = new THREE.TextureLoader();

function loadGlb(name) {
  let p = glbCache.get(name);
  if (!p) {
    p = loader.loadAsync(`${BASE}${name}`).then(g => g.scene);
    glbCache.set(name, p);
  }
  return p;
}

/** Lightweight procedural indoor competition hall IBL environment map so aluminum robots, leather balls and plywood catch real studio reflections. */
export function makeArenaEnv(renderer) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const s = new THREE.Scene();
    s.background = new THREE.Color(0xcfd9dd);
    // Warm-white ceiling LED bank panels + soft cool side bounce walls + neutral gym floor bounce
    const ceilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const x of [-6, 0, 6]) for (const y of [-5, 0, 5]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.4), ceilMat);
      m.position.set(x, y, 8); m.rotation.x = Math.PI; s.add(m);
    }
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x8ea0aa, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 12, 24, 1, true), wallMat);
    ring.rotation.x = Math.PI / 2; ring.position.z = 3; s.add(ring);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ color: 0xaab0ad }));
    fl.position.z = -3; s.add(fl);
    // Subtle red/blue team-side color accents in reflections
    const redGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshBasicMaterial({ color: 0xe68484 }));
    redGlow.position.set(-14, 0, 2.5); redGlow.rotation.y = Math.PI / 2; s.add(redGlow);
    const blueGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshBasicMaterial({ color: 0x7baee8 }));
    blueGlow.position.set(14, 0, 2.5); blueGlow.rotation.y = -Math.PI / 2; s.add(blueGlow);
    const rt = pmrem.fromScene(s, 0.04);
    s.traverse(k => { k.geometry?.dispose(); k.material?.dispose(); });
    pmrem.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

/** Procedural 512x512 painted competition birch-plywood canvas texture (fine wood grain + 1.22 m x 2.44 m sheet joints). */
function makePlywoodTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#ecebe6'; g.fillRect(0, 0, 512, 512);
  // Subtle wood ply streaks
  for (let y = 0; y < 512; y += 2) {
    const v = 232 + Math.round(7 * Math.sin(y * .17) + 4 * Math.sin(y * .63));
    g.fillStyle = `rgb(${v},${v},${v - 2})`; g.fillRect(0, y, 512, 2);
  }
  // Fine speckled matte paint grain
  let seed = 1337;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 4200; i++) {
    const v = rnd() > .5 ? 248 : 216;
    g.fillStyle = `rgba(${v},${v},${v},.14)`;
    g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 10, 1.5);
  }
  // Competition 1.22 m x 2.44 m plywood sheet seam grid (2x1 sheets per tile)
  g.strokeStyle = 'rgba(70,76,74,0.16)'; g.lineWidth = 2;
  g.strokeRect(1, 1, 510, 510);
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4.5, 4.5); t.anisotropy = 8;
  return t;
}

/** Anti-slip black abrasive grip-tape strips for the 3.5 m ramp and 3 stairs (gives clear depth perception in Driver POV & FPV). */
function makeRampGripTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e7e8e5'; g.fillRect(0, 0, 256, 512);
  // Plywood grain underneath
  for (let i = 0; i < 512; i += 3) {
    const v = 228 + Math.round(5 * Math.sin(i * .21));
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i, 256, 3);
  }
  // 8 transverse matte dark abrasive anti-slip tape strips
  for (let k = 0; k < 8; k++) {
    const y = 26 + k * 62;
    g.fillStyle = 'rgba(34, 40, 42, 0.56)';
    g.fillRect(18, y, 220, 16);
    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    g.fillRect(18, y, 220, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/** Paints a carton face texture (kraft cardboard base + subtle packing-tape seam & corner shade + competition team dye). */
function buildCartonCanvas(baseImg, mode) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  if (baseImg) g.drawImage(baseImg, 0, 0, 512, 512);
  else { g.fillStyle = '#d8bc96'; g.fillRect(0, 0, 512, 512); }
  // Apply realistic dyed corrugated cardboard tint while preserving kraft texture & flutes
  const tintRect = (x, w, hex, alpha) => {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = hex; g.fillRect(x, 0, w, 512);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = hex; g.globalAlpha = alpha; g.fillRect(x, 0, w, 512);
    g.restore();
  };
  if (mode === 'blue') tintRect(0, 512, '#3d68dc', .24);
  else if (mode === 'red') tintRect(0, 512, '#dc3c42', .24);
  else if (mode === 'splitRB') { tintRect(0, 256, '#dc3c42', .24); tintRect(256, 256, '#3d68dc', .24); }
  else if (mode === 'splitBR') { tintRect(0, 256, '#3d68dc', .24); tintRect(256, 256, '#dc3c42', .24); }

  // Subtle folded cardboard flap seam + translucent kraft packing tape strip along center
  g.fillStyle = 'rgba(215, 184, 134, 0.34)';
  g.fillRect(232, 0, 48, 512);
  g.strokeStyle = 'rgba(55, 36, 18, 0.32)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
  // Subtle edge fold darkening + thin kraft rim highlight
  const edge = g.createLinearGradient(0, 0, 512, 0);
  edge.addColorStop(0, 'rgba(30,20,10,0.22)'); edge.addColorStop(.04, 'rgba(0,0,0,0)');
  edge.addColorStop(.96, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(30,20,10,0.22)');
  g.fillStyle = edge; g.fillRect(0, 0, 512, 512);
  const edgeV = g.createLinearGradient(0, 0, 0, 512);
  edgeV.addColorStop(0, 'rgba(30,20,10,0.20)'); edgeV.addColorStop(.04, 'rgba(0,0,0,0)');
  edgeV.addColorStop(.96, 'rgba(0,0,0,0)'); edgeV.addColorStop(1, 'rgba(30,20,10,0.20)');
  g.fillStyle = edgeV; g.fillRect(0, 0, 512, 512);
  // Subtle recycling/handling box corners (pure geometric chevrons, no text)
  g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 3;
  g.strokeRect(18, 18, 476, 476);
  return c;
}

/** Shared library of PBR materials & Meshy textures for the Robocon arena. */
export class ArenaKit {
  constructor() {
    this.plyTex = makePlywoodTexture();
    this.rampTex = makeRampGripTexture();
    const loadTex = (file, srgb) => {
      const t = texLoader.load(`${BASE}${file}`);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
      return t;
    };
    this.oakMap = loadTex('oak_albedo.jpg', true);
    this.oakNormal = loadTex('oak_normal.jpg', false);
    this.cartonNormal = loadTex('carton_normal.jpg', false);
    this.oakMat = new THREE.MeshStandardMaterial({
      map: this.oakMap, normalMap: this.oakNormal, normalScale: new THREE.Vector2(.85, .85),
      color: 0xd8b282, roughness: .56, metalness: .04,
    }); this.oakMat.userData.shared = true;
    this.fenceMat = new THREE.MeshStandardMaterial({
      map: this.oakMap, normalMap: this.oakNormal, normalScale: new THREE.Vector2(.65, .65),
      color: 0x9c6830, roughness: .62, metalness: .04,
    }); this.fenceMat.userData.shared = true;
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4448, roughness: .36, metalness: .72 }); this.steelMat.userData.shared = true;
    this.boltMat = new THREE.MeshStandardMaterial({ color: 0xbac4c8, roughness: .28, metalness: .85 }); this.boltMat.userData.shared = true;
    // Carton PBR textures updated as soon as Meshy carton_albedo.jpg finishes loading
    this.cartonMats = {};
    for (const mode of ['blue', 'red', 'splitRB', 'splitBR']) {
      const tex = new THREE.CanvasTexture(buildCartonCanvas(null, mode));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      this.cartonMats[mode] = new THREE.MeshStandardMaterial({
        map: tex, normalMap: this.cartonNormal, normalScale: new THREE.Vector2(.9, .9),
        roughness: .82, metalness: .02, vertexColors: true,
      });
      this.cartonMats[mode].userData.shared = true;
    }
    this.deadCartonMat = new THREE.MeshStandardMaterial({
      map: this.cartonMats.blue.map, normalMap: this.cartonNormal, normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0x8e9591, roughness: .92, metalness: .01, vertexColors: true,
    }); this.deadCartonMat.userData.shared = true;
    // Upgrade carton canvases with the real Meshy corrugated kraft texture once loaded
    const img = new Image();
    img.onload = () => {
      for (const mode of ['blue', 'red', 'splitRB', 'splitBR']) {
        const tex = new THREE.CanvasTexture(buildCartonCanvas(img, mode));
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        const m = this.cartonMats[mode];
        m.map?.dispose(); m.map = tex; m.needsUpdate = true;
      }
      const dTex = new THREE.CanvasTexture(buildCartonCanvas(img, 'raw'));
      dTex.colorSpace = THREE.SRGBColorSpace; dTex.anisotropy = 8;
      this.deadCartonMat.map = dTex; this.deadCartonMat.needsUpdate = true;
    };
    img.src = `${BASE}carton_albedo.jpg`;
    this.baseGeoms = new Map();
  }

  /** Shared carton geometry with softened corners: 4 cells a side for untouched boxes, a fine one of its own for a box that is pressed (dentCarton). seg: cells along x, y, z. */
  cartonGeom(hx, hy, hz, seg = [4, 4, 4]) {
    const key = `${hx.toFixed(4)}_${hy.toFixed(4)}_${hz.toFixed(4)}_${seg.join()}`;
    let g = this.baseGeoms.get(key);
    if (g) return g;
    g = new THREE.BoxGeometry(2 * hx, 2 * hy, 2 * hz, ...seg);
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(3 * n).fill(1), face = Uint8Array.from({ length: n }, (_, i) => { const N = g.attributes.normal, v = [N.getX(i), N.getY(i), N.getZ(i)], a = v.findIndex(q => Math.abs(q) > .5); return 2 * a + (v[a] < 0 ? 1 : 0); });
    // Subtle 2.5 mm chamfered cardboard corner softening so studio lights catch the box edges naturally
    const r = Math.min(.0035, .022 * Math.min(hx, hy, hz));
    const ix = hx - r, iy = hy - r, iz = hz - r;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const cx = Math.max(-ix, Math.min(ix, x)), cy = Math.max(-iy, Math.min(iy, y)), cz = Math.max(-iz, Math.min(iz, z));
      const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz);
      if (d > r && d > 1e-6) { const s = r / d; pos.setXYZ(i, cx + dx * s, cy + dy * s, cz + dz * s); }
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.userData = { rest: Float32Array.from(pos.array), face, shared: true };
    this.baseGeoms.set(key, g);
    return g;
  }

  /** Material(s) for a corrugated Earth Block or split Red/Blue Sky Block. */
  cartonMaterial(kind, rgba) {
    if (kind === 'sky') {
      const M = this.cartonMats;
      return [M.blue, M.red, M.splitRB, M.splitRB, M.splitRB, M.splitBR];
    }
    return rgba[2] > rgba[0] ? this.cartonMats.blue : this.cartonMats.red;
  }
}

const FINE = 60; // cells across a pressed wall, 6 mm on the large boxes
/** Redraws a carton from what the physics says about it: walls that bend while they are held and flat faces between straight creases where they folded. L: Carton.read() */
export function dentCarton(entry, L, kit) {
  const { mesh, hx, hy, hz } = entry, h = [hx, hy, hz], pressed = [0, 1, 2].map(a => L.some((v, i) => i % 8 === 0 && v >> 1 === a)), many = pressed.filter(Boolean).length;
  if (!many) { if (!mesh.geometry.userData.shared) { mesh.geometry.dispose(); mesh.geometry = kit.cartonGeom(hx, hy, hz); } return; }
  const seg = many > 1 ? [FINE, FINE, FINE] : pressed.map(p => p ? 10 : FINE), key = seg.join(); // only the pressed walls need the fine grid, their edges go with it
  if (mesh.geometry.userData.key !== key) { const base = kit.cartonGeom(hx, hy, hz, seg), g = base.clone(); g.userData = { ...base.userData, shared: false, key }; if (!mesh.geometry.userData.shared) mesh.geometry.dispose(); mesh.geometry = g; }
  const g = mesh.geometry, { rest, face } = g.userData, P = g.attributes.position.array, C = g.attributes.color.array, n = P.length / 3, w = FINE + 1, cell = 2 * hx / FINE, spots = g.userData.spots ||= {};
  const walls = Object.entries(relief(hx, L, FINE)).map(([k, F]) => { const f = +k, a = f >> 1, s = f & 1 ? -1 : 1, u = a === 0 ? 1 : 0, v = a === 2 ? 1 : 2, on = (o, b) => Math.round((rest[o + b] / h[b] + 1) / 2 * FINE);
    spots[f] ||= { at: Uint16Array.from({ length: n }, (_, i) => on(3 * i, v) * w + on(3 * i, u)), t: Float32Array.from({ length: n }, (_, i) => face[i] === f ? 1 : Math.max(0, (s * rest[3 * i + a] / h[a] + 1) / 2) ** 3) }; return { F, f, a, s, u, v, ...spots[f] }; });
  P.set(rest); C.fill(1);
  for (const { F, a, s, u, v, at, t } of walls) for (let i = 0, o = 0; i < n; i++, o += 3) { const q = t[i], k = at[i]; if (q < 1e-3) continue; P[o + a] -= s * q * F.h[k]; P[o + u] += q * F.U[k]; P[o + v] += q * F.V[k]; } // the pressed wall goes in, and as paper does not stretch it pulls the walls beside it along
  g.computeVertexNormals(); const N = g.attributes.normal.array;
  for (const { F, f, a, s, u, v, at } of walls) { const H = F.h, B = new Float32Array(w * w); for (let j = 1; j < FINE; j++) for (let i = 1, k = j * w + 1; i < FINE; i++, k++) B[k] = (2 * (H[k - 1] + H[k + 1] + H[k - w] + H[k + w]) + H[k - w - 1] + H[k - w + 1] + H[k + w - 1] + H[k + w + 1] - 12 * H[k]) / (3 * cell); // how sharply the paper is folded here, below 0 in a valley
    for (let i = 0, o = 0; i < n; i++, o += 3) if (face[i] === f) { const k = at[i], x = k % w, y = (k - x) / w; if (!x || !y || x === FINE || y === FINE) continue;
      const e = (H[k + 1] - H[k - 1]) / (2 * cell), r = (H[k + w] - H[k - w]) / (2 * cell), q = 1 / Math.hypot(1, e, r), bend = (4 * B[k] + 2 * (B[k - 1] + B[k + 1] + B[k - w] + B[k + w]) + B[k - w - 1] + B[k - w + 1] + B[k + w - 1] + B[k + w + 1]) / 16; N[o + a] = s * q; N[o + u] = e * q; N[o + v] = r * q;
      const shade = Math.max(.5, Math.min(1.2, 1 + (bend < 0 ? 1.1 : .7) * bend - 2.5 * H[k] + (v === 2 ? .3 * r * q : 0))); C[o] = shade; C[o + 1] = shade * .99; C[o + 2] = shade * .975; } } // the hollow sees less of the lights, and the faces that lean down least
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
}

/** Precision lathe-turned hardwood Mustika / Central Pillar matching exact ABU 2027 cup geometry + bolted steel base flange. */
export function makeTurnedPillar(R, z0, z1, hole, deep, kit) {
  const h = Math.max(.12, z1 - z0);
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(R, 0),
    new THREE.Vector2(R, h - .014),
    new THREE.Vector2(R - .005, h - .004),
    new THREE.Vector2((R + hole) * .5, h),
    new THREE.Vector2(hole + .004, h - .004),
    new THREE.Vector2(hole, h - .018),
    new THREE.Vector2(hole * .92, h - deep * .55),
    new THREE.Vector2(hole * .55, h - deep * .90),
    new THREE.Vector2(0, h - deep),
  ];
  const lathe = new THREE.LatheGeometry(pts, 40);
  lathe.rotateX(Math.PI / 2); // Lathe Y-up -> Arena Z-up
  const body = new THREE.Mesh(lathe, kit.oakMat);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // Brushed gunmetal steel base flange ring + 4 hex mounting bolts
  const flR = R + .032, flH = .014;
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(flR, flR + .004, flH, 32).rotateX(Math.PI / 2), kit.steelMat);
  flange.position.z = flH / 2; flange.castShadow = true; flange.receiveShadow = true;
  g.add(flange);
  const boltG = new THREE.CylinderGeometry(.009, .009, .009, 6).rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const b = new THREE.Mesh(boltG, kit.boltMat);
    b.position.set((R + .018) * Math.cos(a), (R + .018) * Math.sin(a), flH + .004);
    g.add(b);
  }
  return g;
}

/** Attaches our Meshy Mikasa-style stitched yellow & blue PBR volleyball onto the Mustika physics body group. */
export function attachBallVisual(group, diameter, isCurrent) {
  loadGlb('mustika_ball.glb').then(tpl => {
    if (!isCurrent()) return;
    const prev = group.children.slice();
    const ball = tpl.clone(true);
    ball.scale.setScalar(diameter);
    ball.traverse(k => {
      k.userData.shared = true;
      if (k.isMesh) {
        k.castShadow = true; k.receiveShadow = true;
        if (k.material) { k.material.roughness = Math.max(.42, k.material.roughness ?? .5); }
      }
    });
    for (const c of prev) { group.remove(c); if (!c.userData?.shared) c.geometry?.dispose(); }
    group.add(ball);
  }).catch(() => { /* keep fallback sphere */ });
}

/** Live digital LED scoreboard canvas overlay mounted flush onto the front glass of arena_scoreboard.glb. */
export class LiveScoreboard {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512; this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(.98, .50), this.mat);
    this.lastKey = '';
    this.update(null, 1, 180);
  }
  update(tell, side = 1, totalSec = 180) {
    const myPts = tell?.points ?? 0, rvPts = tell?.rival?.points ?? 0;
    const red = side < 0 ? myPts : rvPts, blue = side > 0 ? myPts : rvPts;
    const left = Math.max(0, Math.ceil(totalSec - (tell?.clock || 0)));
    const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    const state = tell?.over ? 'TIME UP' : tell?.rival?.duel ? 'DUEL' : tell?.running ? 'LIVE' : 'READY';
    const key = `${red}|${blue}|${mm}:${ss}|${state}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const g = this.ctx;
    g.fillStyle = '#0d1518'; g.fillRect(0, 0, 512, 256);
    // Subtle LED scanline texture
    g.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 512, 1);
    // Top competition header bar
    g.fillStyle = '#182428'; g.fillRect(0, 0, 512, 46);
    g.fillStyle = '#e9f0ec'; g.font = '700 20px "IBM Plex Sans", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ABU ROBOCON 2027 · REAL2DSIM', 256, 24);
    // Red left score card
    g.fillStyle = '#38161a'; g.fillRect(16, 62, 146, 174);
    g.fillStyle = '#e8434a'; g.fillRect(16, 62, 146, 8);
    g.fillStyle = '#f5a5a8'; g.font = '700 20px "IBM Plex Sans", system-ui, sans-serif';
    g.fillText('RED', 89, 98);
    g.fillStyle = '#ffffff'; g.font = '700 76px "IBM Plex Sans", system-ui, sans-serif';
    g.fillText(String(red), 89, 176);
    // Blue right score card
    g.fillStyle = '#14233c'; g.fillRect(350, 62, 146, 174);
    g.fillStyle = '#3b82f6'; g.fillRect(350, 62, 146, 8);
    g.fillStyle = '#9ec5fe'; g.font = '700 20px "IBM Plex Sans", system-ui, sans-serif';
    g.fillText('BLUE', 423, 98);
    g.fillStyle = '#ffffff'; g.font = '700 76px "IBM Plex Sans", system-ui, sans-serif';
    g.fillText(String(blue), 423, 176);
    // Center digital clock + live status pill
    g.fillStyle = '#141e22'; g.fillRect(174, 62, 164, 174);
    g.fillStyle = state === 'LIVE' ? '#24c26b' : state === 'DUEL' ? '#f59e0b' : state === 'TIME UP' ? '#e8434a' : '#64748b';
    g.fillRect(204, 78, 104, 28);
    g.fillStyle = '#0d1518'; g.font = '700 15px "IBM Plex Sans", system-ui, sans-serif';
    g.fillText(state, 256, 93);
    g.fillStyle = '#f6c700'; g.font = '700 62px ui-monospace, Consolas, monospace';
    g.fillText(`${mm}:${ss}`, 256, 172);
    this.tex.needsUpdate = true;
  }
}

/** Builds the surrounding indoor sports hall + loads all 9 Meshy PBR arena props strictly outside the 11 m x 11 m court. */
export function buildStadium(scene, kit) {
  const root = new THREE.Group();
  root.userData.shared = true;

  // 1. Sports-hall floor (matte gym court outside the 11 m x 11 m wooden field)
  const gc = document.createElement('canvas'); gc.width = gc.height = 512;
  const gx = gc.getContext('2d');
  gx.fillStyle = '#cfd5d3'; gx.fillRect(0, 0, 512, 512);
  // Subtle rubber/court tile seam grid
  gx.strokeStyle = 'rgba(72, 84, 82, 0.14)'; gx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    gx.beginPath(); gx.moveTo(i, 0); gx.lineTo(i, 512); gx.stroke();
    gx.beginPath(); gx.moveTo(0, i); gx.lineTo(512, i); gx.stroke();
  }
  const gymTex = new THREE.CanvasTexture(gc);
  gymTex.colorSpace = THREE.SRGBColorSpace; gymTex.wrapS = gymTex.wrapT = THREE.RepeatWrapping; gymTex.repeat.set(14, 14);
  const gymFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.MeshStandardMaterial({ map: gymTex, roughness: .84, metalness: .02 })
  );
  gymFloor.position.z = -.004; gymFloor.receiveShadow = true;
  root.add(gymFloor);

  // Subtle painted safety driver-corridor border line 1.35 m outside the 11 m wooden fence
  const lineM = new THREE.MeshBasicMaterial({ color: 0xe6b822, transparent: true, opacity: .65 });
  for (const [w, h, x, y] of [[13.8, .06, 0, 6.9], [13.8, .06, 0, -6.9], [.06, 13.8, 6.9, 0], [.06, 13.8, -6.9, 0]]) {
    const ln = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lineM);
    ln.position.set(x, y, -.001); root.add(ln);
  }

  // 2. Metallic steel corner brackets on the 4 corners of the 11.1 m wooden arena fence
  const brkG = new THREE.BoxGeometry(.14, .14, .105);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const br = new THREE.Mesh(brkG, kit.steelMat);
    br.position.set(sx * 5.54, sy * 5.54, .052); br.castShadow = true; root.add(br);
  }

  // 3. Distant stadium walls + subtle overhead LED lighting truss rafters (clear of Whole Field camera!)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd0, roughness: .92, metalness: .02 });
  const bandRed = new THREE.MeshBasicMaterial({ color: 0xc63b40 });
  const bandBlue = new THREE.MeshBasicMaterial({ color: 0x3564c9 });
  const W = 38, H = 9.5, D = 19;
  for (const [x, y, ry] of [[0, D, 0], [0, -D, Math.PI], [D, 0, -Math.PI / 2], [-D, 0, Math.PI / 2]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
    w.position.set(x, y, H / 2); w.rotation.order = 'ZYX'; w.rotation.z = ry; w.rotation.x = Math.PI / 2;
    root.add(w);
  }
  // Red & Blue team wall banners along the East/West hall walls
  const banL = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.3), bandRed);
  banL.position.set(-D + .08, 0, 5.4); banL.rotation.order = 'ZYX'; banL.rotation.z = Math.PI / 2; banL.rotation.x = Math.PI / 2;
  root.add(banL);
  const banR = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.3), bandBlue);
  banR.position.set(D - .08, 0, 5.4); banR.rotation.order = 'ZYX'; banR.rotation.z = -Math.PI / 2; banR.rotation.x = Math.PI / 2;
  root.add(banR);

  // Overhead stadium steel rafters + glowing LED light banks (high at z = 9.2 m so never blocking camera)
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x627077, roughness: .45, metalness: .65 });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xfffdf5 });
  for (const y of [-7, 0, 7]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(26, .22, .26), trussMat);
    beam.position.set(0, y, 9.2); root.add(beam);
    for (const x of [-6, 0, 6]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, .52, .08), ledMat);
      lamp.position.set(x, y, 9.04); root.add(lamp);
    }
  }

  // 4. Live LED Scoreboard overlay (attached once arena_scoreboard.glb loads)
  const scoreboard = new LiveScoreboard();

  // 5. Async load & place all 9 Meshy PBR arena props (cloned from cached VRAM geometry)
  const place = (file, list, onClone) => {
    loadGlb(file).then(tpl => {
      tpl.traverse(k => {
        k.userData.shared = true;
        if (k.isMesh) { k.castShadow = true; k.receiveShadow = true; }
      });
      for (const item of list) {
        const obj = tpl.clone(true);
        obj.position.set(item.x, item.y, item.z || 0);
        if (item.rz) obj.rotation.z = item.rz;
        obj.scale.setScalar(item.s);
        onClone?.(obj, item);
        root.add(obj);
      }
    }).catch(e => console.warn('robocon prop failed:', file, e));
  };

  // Giant silver aluminum box-truss competition archway behind North / Mustika side
  place('archway.glb', [{ x: 0, y: 7.75, z: 0, s: 4.5, rz: 0 }]);

  // Live LED Digital Scoreboard perched on a clean twin-post gantry right behind the North line facing -Y
  place('arena_scoreboard.glb', [{ x: 0, y: 8.65, z: 0, s: 3.15, rz: 0 }], obj => {
    scoreboard.mesh.position.set(0, -.056, .62);
    scoreboard.mesh.rotation.x = Math.PI / 2;
    obj.add(scoreboard.mesh);
  });

  // 4-Corner Tiered Spectator Bleacher Grandstands facing straight inward toward the center of the court!
  // Trimmed bleachers.glb front seating faces +X, width along Y; scale = 2.4 m tall (~9.8 m wide bank) with DoubleSide materials.
  place('bleachers.glb', [
    { x: -11.8, y: 10.6, z: 0, s: 2.35, rz: -Math.PI / 4 },       // NW corner -> faces SE
    { x: 11.8, y: 10.6, z: 0, s: 2.35, rz: -3 * Math.PI / 4 },   // NE corner -> faces SW
    { x: -11.8, y: -10.6, z: 0, s: 2.35, rz: Math.PI / 4 },      // SW corner -> faces NE
    { x: 11.8, y: -10.6, z: 0, s: 2.35, rz: 3 * Math.PI / 4 },   // SE corner -> faces NW
  ], obj => {
    obj.traverse(k => { if (k.isMesh && k.material) k.material.side = THREE.DoubleSide; });
  });

  // Galvanised steel spectator barricades forming the outer competition corridor (strictly clear of ±6.40 m driver rail)
  place('barricade.glb', [
    // East / Blue outer corridor
    { x: 7.95, y: -4.4, s: 1.04, rz: Math.PI / 2 },
    { x: 7.95, y: -2.2, s: 1.04, rz: Math.PI / 2 },
    { x: 7.95, y: 0.0, s: 1.04, rz: Math.PI / 2 },
    { x: 7.95, y: 2.2, s: 1.04, rz: Math.PI / 2 },
    { x: 7.95, y: 4.4, s: 1.04, rz: Math.PI / 2 },
    // West / Red outer corridor
    { x: -7.95, y: -4.4, s: 1.04, rz: -Math.PI / 2 },
    { x: -7.95, y: -2.2, s: 1.04, rz: -Math.PI / 2 },
    { x: -7.95, y: 0.0, s: 1.04, rz: -Math.PI / 2 },
    { x: -7.95, y: 2.2, s: 1.04, rz: -Math.PI / 2 },
    { x: -7.95, y: 4.4, s: 1.04, rz: -Math.PI / 2 },
    // North flanks outside the truss archway
    { x: -5.3, y: 7.75, s: 1.04, rz: 0 },
    { x: 5.3, y: 7.75, s: 1.04, rz: 0 },
  ]);

  // Official ABU Rule 4.2.4 Safety Emergency-Stop Pedestals at both team driver station corners
  place('estop.glb', [
    { x: 6.95, y: -6.15, s: 1.08, rz: -Math.PI / 4 },
    { x: -6.95, y: -6.15, s: 1.08, rz: Math.PI / 4 },
  ]);

  // Referee & timekeeper control desk + ABC fire extinguisher outside the south midline
  place('referee_desk.glb', [{ x: 0, y: -7.9, s: .92, rz: Math.PI }]);
  place('extinguisher.glb', [{ x: -1.15, y: -7.85, s: .62, rz: 0 }]);

  // Broadcast arena camera tripods at the far north corners aimed toward the central tower
  place('tripod.glb', [
    { x: 7.3, y: 6.6, s: 1.55, rz: -Math.PI * .75 },
    { x: -7.3, y: 6.6, s: 1.55, rz: Math.PI * .75 },
  ]);

  // Rolling mechanic workshop tool carts in the Red & Blue team pit zones behind the barricades
  place('tool_cart.glb', [
    { x: 9.3, y: -2.0, s: .95, rz: -Math.PI / 2 },
    { x: -9.3, y: -2.0, s: .95, rz: Math.PI / 2 },
  ]);

  scene.add(root);
  return { root, scoreboard };
}
