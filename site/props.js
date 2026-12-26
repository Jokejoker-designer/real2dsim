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

// Trees, bushes, vehicles and piles standing in for the lidar points at the same place and size. Drawn only: the ground, the solid blocks and every score never read them.
import * as THREE from './vendor/three/three.module.min.js'; import { GLTFLoader } from './vendor/three/GLTFLoader.js'; import { covered, EDGE } from './lib/rays.js';

const STEP = [9, 20], up = new THREE.Matrix4().makeRotationX(Math.PI / 2), loader = new GLTFLoader(), pics = new THREE.TextureLoader(), V = THREE.Vector3;
/** Things between the eye and the robot open up, and tree tops are cut away when one looks down from high above. */
const open = (M, u, tall, bends) => { const leaf = tall && M.alphaTest > 0 ? 1 : 0, thin = M.alphaTest > 0 ? 1 : 0; M.customProgramCacheKey = () => `open${leaf}${thin}${bends ? 1 : 0}`; M.onBeforeCompile = s => { Object.assign(s.uniforms, { uBot: u.bot, uEye: u.eye, uCut: u.cut, uTime: u.time, uSway: u.sway, uDamp: u.damp, uCover: u.cover }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vUp; uniform float uTime; uniform vec3 uSway;').replace('#include <project_vertex>', `vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.); vUp = wp.z - instanceMatrix[3].z; ${bends ? `if (uSway.z > 0.) { float far = instanceMatrix[3].x * .7 + instanceMatrix[3].y * .45, gust = 1. + .4 * sin(uTime * 1.1 + far) + .22 * sin(uTime * 2.7 + 1.9 * far); wp.xy += uSway.xy * gust * .011 * vUp * min(max(vUp, 0.), 7.); ${thin ? 'wp.xyz += uSway.z * .035 * min(1., vUp) * vec3(sin(uTime * 9. + wp.x * 5.), sin(uTime * 7.7 + wp.y * 6.), .6 * sin(uTime * 11. + wp.z * 4.));' : ''} }` : ''}\n vP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vUp; uniform vec3 uBot, uEye; uniform float uCut, uDamp, uCover;').replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.rgb *= 1. - .26 * uDamp; if (uCover > 0.) { float up = abs(normalize(cross(dFdx(vP), dFdy(vP))).z), sp = fract(sin(dot(floor(vP * 16.), vec3(12.9, 78.2, 37.7))) * 43758.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.87, .9, .94), uCover * ${thin ? '(.25 + .55 * step(.5, sp))' : 'smoothstep(.35, .8, up)'}); }`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (vUp > uCut${leaf ? ' || uCut < 2.3' : ''}) discard; { vec3 l = uBot - uEye, a = vP - uEye; float t = dot(a, l) / dot(l, l), r = .16 + .34 * clamp(t, 0., 1.), off = length(a - l * clamp(t, 0., 1.)), n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      if ((t > -.1 && t < .93 && off < r * (.75 + .5 * n)) || length(a) < .5 + .4 * n) discard; }`); }; return M; };
const parts = (scene, u, tall) => { const out = []; scene.updateMatrixWorld(true); let bends = false; scene.traverse(x => { if (x.isMesh && x.material.alphaTest > 0) bends = true; }); scene.traverse(x => { if (x.isMesh) out.push([x.geometry, open(x.material, u, tall, bends), up.clone().multiply(x.matrixWorld)]); }); return out; };
function card(w, h, map, u) { // two crossed pictures, for trees far away
  const p = [], t = [], I = []; for (let q = 0; q < 2; q++) { const c = q ? 0 : w / 2, s = q ? w / 2 : 0, k = 4 * q; p.push(-c, -s, 0, c, s, 0, c, s, h, -c, -s, h); t.push(q / 2, 0, q / 2 + .5, 0, q / 2 + .5, 1, q / 2, 1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); G.setIndex(I); return [[G, open(new THREE.MeshBasicMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, color: 0xd8d8d8 }), u, h > 5, true), new THREE.Matrix4()]];
}
export class Props {
  constructor(scene, u, small) { Object.assign(this, { scene, u, small, group: null, last: new V(1e9, 0, 0), run: 0 }); }
  clear() { this.run++; if (this.group) { this.scene.remove(this.group); for (const m of this.models) for (const l of Object.values(m.lv)) for (const [G, M, , I] of l) { I.dispose(); G.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) M[k]?.dispose(); M.dispose(); } } this.group = null; this.models = []; this.data = null; }
  /** Shows the light pictures first, then the models, the nearest things first. `ready` is called once every thing has something to show. */
  async load(id, ready, files) { // files: of a map kept in this browser, by name
    this.clear(); const run = this.run, own = files?.[`${id}.props.json`], r = files ? null : await fetch(`data/${id}.props.json`); if (files ? !own : !r.ok) return ready(null); const d = files ? JSON.parse(new TextDecoder().decode(own)) : await r.json(); if (run !== this.run) return; this.data = d; this.group = new THREE.Group(); this.group.visible = this.on !== false; this.scene.add(this.group); const Q = new THREE.Quaternion(), Z = new V(0, 0, 1);
    this.models = d.models.map((m, i) => ({ ...m, lv: {}, at: d.items.filter(o => o[0] === i).map(o => new THREE.Matrix4().compose(new V(o[1], o[2], o[3]), Q.setFromAxisAngle(Z, o[4] * Math.PI / 180), new V(o[5], o[6], o[7]))) }));
    const put = (m, l, p) => { if (run !== this.run) return; m.lv[l] = p.map(([G, M, X]) => { const I = new THREE.InstancedMesh(G, M, m.at.length); I.frustumCulled = false; I.count = 0; I.receiveShadow = false; this.group.add(I); return [G, M, X, I]; }); this.last.x = 1e9; };
    const glb = async (m, l, f) => { const u = files?.[`${f}.glb`], at = u ? URL.createObjectURL(new Blob([u])) : `assets/${f}.glb`; try { put(m, l, parts((await loader.loadAsync(at)).scene, this.u, m.h > 5)); if (u) URL.revokeObjectURL(at); } catch (e) { console.warn('model missing', f, e); } };
    await Promise.all(this.models.map(async m => { if (!m.w) return glb(m, 'near', m.id); try { const t = await pics.loadAsync(`assets/${m.id}_far.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; put(m, 'far', card(m.w, m.h, t, this.u)); } catch (e) { console.warn('picture missing', m.id, e); } }));
    if (run !== this.run) return; ready(d); for (const l of this.small ? ['mid'] : ['mid', 'near']) for (const m of this.models) if (m.w && run === this.run) await glb(m, l, `${m.id}_${l}`);
  }
  show(on) { this.on = on; if (this.group) this.group.visible = on; }
  /** Which level each thing gets, seen from the eye. Only worked out again after the eye has moved half a metre. */
  update(eye) {
    if (!this.group?.visible || eye.distanceToSquared(this.last) < .25) return; this.last.copy(eye); const X = new THREE.Matrix4(); this.triangles = 0;
    for (const m of this.models) { const want = m.w ? (this.small ? ['mid', 'far', 'far'] : ['near', 'mid', 'far']) : ['near', 'near', 'near'], n = {}; for (const l in m.lv) n[l] = 0;
      for (const A of m.at) { const e = A.elements, d = Math.hypot(e[12] - eye.x, e[13] - eye.y, .5 * (e[14] - eye.z)); let l = want[d < STEP[0] ? 0 : d < STEP[1] ? 1 : 2]; if (!m.lv[l]) l = l === 'near' && m.lv.mid ? 'mid' : 'far'; if (!m.lv[l]) continue; for (const [, , B, I] of m.lv[l]) I.setMatrixAt(n[l], X.multiplyMatrices(A, B)); n[l]++; }
      for (const l in m.lv) for (const [G, , , I] of m.lv[l]) { I.count = n[l]; I.visible = n[l] > 0; I.instanceMatrix.needsUpdate = true; this.triangles += n[l] * G.index.count / 3; } }
  }
  /** Lidar points that a model stands in for, at that place and that height: 1 = not drawn while the models are shown. Low growth under a crown stays. */
  covered(g, n, at) { return covered(this.data, n, at, EDGE(g)); }
}
