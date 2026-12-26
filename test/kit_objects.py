# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: Apache-2.0
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
"""The objects of a visitor's map in the kit: the same rays as on the page, and nothing a robot can bump into.   python test/kit_objects.py <folder written by objects.mjs>"""
import json, sys; from pathlib import Path; import numpy as np, mujoco
D = Path(sys.argv[1]); sys.path.insert(0, str(D)); import real2dsim_env as E, real2dsim_sensors as X; bad = 0
def line(ok, name, t=""): global bad; bad += not ok; print("ok  " if ok else "FAIL", name.ljust(44), t, flush=True)
e = E.Env(D); w = X.World(e); off, kinds, face, n, dots = [], 0, [], 0, []
for r in json.loads((D / "rays.json").read_text()):
    L = np.array(r["L"]); t, k, f = w.ray(np.array(r["o"]), L[:, :3], np.full(len(L), 20.0)); d = np.abs(t - L[:, 3]); same = k == L[:, 4]; q = same & (k == X.POINT); off.append(d[~q]); dots.append(d[q]); kinds += same.sum(); n += len(L); h = same & (k == X.OBJECT); face.append(np.abs(f - L[:, 5])[h])
off, face, dots = map(np.concatenate, (off, face, dots)); line((off < .001).mean() > .995 and len(face) > 500, "kit and page agree on ground and objects", f"{100 * (off < .001).mean():.2f} % of {len(off)} rays within 1 mm, {len(face)} on objects"); line((dots < .03).mean() > .99 and len(dots) > 500, "and on the points, kept to 7.5 mm in the file", f"{100 * (dots < .03).mean():.2f} % of {len(dots)} rays within 3 cm"); line(kinds / n > .995, "and on what was hit", f"{100 * kinds / n:.2f} %"); line(face.max() < .001, "and on how squarely", f"{face.max():.5f}")
m = e.m; o = (m.geom_group == 2) & (m.geom_bodyid == 0); line(o.sum() == 4 and not m.geom_contype[o].any() and not m.geom_conaffinity[o].any(), "objects cannot be touched", f"{o.sum()} of them"); line(sum(1 for g in range(m.ngeom) if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_BOX and m.geom_contype[g] == 2) == 4, "their solid blocks are still there")
def run():
    v = E.Env(D); v.reset(); q = [v.d.qpos.copy() for _ in range(150) if v.step(v.still) is not None]; return np.array(q)
a = run(); s = D / "scene.xml"; x = s.read_text(encoding="utf-8"); s.write_text(x.replace('<include file="objects.xml"/>', ""), encoding="utf-8"); b = run(); s.write_text(x, encoding="utf-8"); line("objects.xml" in x and np.array_equal(a, b), "the physics does not change by one bit", f"{len(a)} steps")
line("Table" in (D / "LICENSES/OBJECTS.txt").read_text(encoding="utf-8"), "makers of the models are named"); c = E.Env(D, sensor="mid360", weather="rain"); c.reset(); c.step(c.still); c.sense = X.Sensor(c, "mid360").read(); line(len(c.sense["points"]) > 1000, "a lidar in the rain on this map", f"{len(c.sense['points'])} points"); sys.exit(bad)
