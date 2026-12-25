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

"""The ready robots in the Python kit against the page: same start, and the same walk or drive under the same command.   python test/kit_robots.py <folder from robots_dump.mjs>"""
import importlib, json, sys; from pathlib import Path; import numpy as np
bad = 0
for D in sorted(p for p in Path(sys.argv[1]).iterdir() if p.is_dir()):
    sys.path.insert(0, str(D)); sys.modules.pop("real2dsim_env", None); E = importlib.import_module("real2dsim_env"); sys.path.pop(0); page = json.loads((D / "page.json").read_text()); e = E.Env(D); a, b = e.d.qpos.copy(), np.array(page["start"]); same = np.abs(a - b).max()
    act = E.Ready(e, D / "walk.onnx") if "policy" in e.robot else E.Driver(e); e.command[:] = [.5, 0, .2]; run = []; fell = False
    for _ in range(200): fell |= e.step(act(e.obs()))[2]; run.append(np.r_[e.d.qpos[:7], e.d.qvel[5]])
    P, K = np.array(page["run"]), np.array(run); path = lambda r: np.linalg.norm(np.diff(r[:, :2], axis=0), axis=1).sum(); turn = lambda r: r[50:, 7].mean(); early = np.abs(P[:15, :3] - K[:15, :3]).max(); wheels = e.robot["kind"] == "wheels"
    ok = same < 2e-3 and not fell and abs(path(P) - path(K)) < .15 * path(P) and abs(turn(P) - turn(K)) < .08 and (wheels or early < .01); bad += not ok
    print("ok  " if ok else "FAIL", f"{D.name}: start {1000 * same:.2f} mm or mrad, first 0.3 s within {1000 * early:.1f} mm, way {path(P):.2f} m on the page and {path(K):.2f} m here, turning {turn(P):.2f} and {turn(K):.2f} rad/s", "FELL" if fell else "")
sys.exit(bad > 0)
