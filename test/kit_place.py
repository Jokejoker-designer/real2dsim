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

"""How the kit sets a robot down (limits P1 to P6).   python test/kit_place.py <folder from place_dump.mjs> <real2dsim_env.py before> [judge standing: 1 or 0]"""
import importlib.util, json, sys, time; from pathlib import Path; import numpy as np, mujoco
D = Path(sys.argv[1]); sys.path.insert(0, str(D)); import real2dsim_env as E; bad = 0; judge = sys.argv[3:] != ["0"]
def line(ok, t): global bad; bad += not ok; print("ok  " if ok else "FAIL", D.name, t, flush=True)
spec = importlib.util.spec_from_file_location("before", sys.argv[2]); O = importlib.util.module_from_spec(spec); spec.loader.exec_module(O)
e, o, P, w = E.Env(D), O.Env(D), json.loads((D / "page.json").read_text()), None; w = e.walk; dp = da = dj = 0
for i, p in enumerate(P):
    e.reset(p[0], p[1]); q, r = e.d.qpos.copy(), np.array(p[2:])
    dp = max(dp, np.abs(q[:3] - r[:3]).max()); da = max(da, np.degrees(2 * np.arccos(min(1, abs(q[3:7] @ r[3:7]))))); dj = max(dj, np.abs(q[7:] - r[7:]).max())
line(len(P) == 24 and dp < 1e-3 and da < .1 and dj < .002, f"P1 like the page at {len(P)} places: place {1000 * dp:.3f} mm, body {da:.3f} deg, joints {dj:.5f} rad")
def stands(v, t, a): return not any(v.step(a)[2] or v.feel()[2][2] > -.5 for _ in range(round(t * v.RATE)))
e.reset(); x = e.d.qpos[:2].copy(); a = stands(e, 5, e.still); line(a or not judge, f"P2 start: stands 5 s {'yes' if a else 'no'}, slides {100 * np.hypot(*(e.d.qpos[:2] - x)):.1f} cm" + ("" if judge else " (not judged)"))
R = np.random.default_rng(7); K = R.integers(0, len(w) - 10, 60); S = {"still": 0, "zeros": 0, "before": 0}; T = []
for k in K:
    x, y = w[k, 1:3]; far = np.nonzero(np.hypot(w[k:, 1] - x, w[k:, 2] - y) > .5)[0]; a, b = (k, k + far[0]) if len(far) else (max(0, len(w) - 20), len(w) - 1); yaw = np.arctan2(w[b, 2] - w[a, 2], w[b, 1] - w[a, 1])
    t = time.perf_counter(); e.reset(x, y, yaw); T.append(time.perf_counter() - t); S["still"] += stands(e, 3, e.still); e.reset(x, y, yaw); S["zeros"] += stands(e, 3, np.zeros(e.n)); o.reset(x, y, yaw); S["before"] += stands(o, 3, np.zeros(e.n))
line(S["still"] >= 57 or not judge, f"P2 60 random places, 3 s: with env.still {S['still']} stand" + ("" if judge else " (not judged)")); line(S["zeros"] >= S["before"] - 2 or not judge, f"P6 with zeros {S['zeros']} stand, before {S['before']}"); line(np.median(T) < .005, f"P4 reset takes {1000 * np.median(T):.1f} ms")
for soil in (None, "firm"):
    try: a, b = E.Env(D, soil=soil), O.Env(D, soil=soil)
    except ValueError as x: print("     ", soil, x); continue
    r, same = np.random.default_rng(3), True
    for i in range(300):
        if i in (0, 120, 240):
            a.reset(random=True); b.reset(random=True); assert np.array_equal(a.d.qpos[:2], b.d.qpos[:2])
            for v in (a, b): v.d.qpos[:], v.d.qvel[:], v.d.ctrl[:] = a.d.qpos.copy(), 0, a.stand; mujoco.mj_forward(v.m, v.d)
        c = .6 * r.standard_normal(a.n); p, q = a.step(c), b.step(c); same &= np.array_equal(p[0], q[0]) and p[1:] == q[1:] and np.array_equal(a.d.qpos, b.d.qpos)
    line(same, f"P3 soil {soil}: 300 wild steps from the same start the same bit by bit as before, {len(p[0])} numbers")
j = json.loads((D / "robot.json").read_text(encoding="utf-8")); j.pop("feet"); (D / "robot.json").write_text(json.dumps(j), encoding="utf-8"); v = E.Env(D); v.reset(random=True); v.step(v.still); line(np.array_equal(v.still, np.zeros(v.n)), "P5 an old robot.json without feet: runs, keeps the standing pose")
sys.exit(bad > 0)
