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

"""The kit with numba, without it, and with a broken one.
   python test/kit_fast.py <folder of a downloaded ground> <python with numba> <python without> <real2dsim_sensors.py before numba>"""
import shutil, subprocess, sys, tempfile, time; from pathlib import Path
D, YES, NO, OLD = Path(sys.argv[1]).resolve(), *map(str, sys.argv[2:5]); T = Path(tempfile.mkdtemp()); bad = 0
def line(ok, t): global bad; bad += not ok; print("ok  " if ok else "FAIL", t, flush=True)
RUN = r'''
import sys, time, hashlib, warnings; sys.path.insert(0, sys.argv[1]); sys.path[:0] = sys.argv[2:]
warnings.simplefilter("error"); import numpy as np, real2dsim_env as E, real2dsim_sensors as S
h, t = hashlib.sha256(), time.perf_counter()
for k in S.SENSORS:
    v = E.Env(folder=sys.argv[1], sensor=k, seed=4)
    for i in range(6): v.step(np.full(v.n, .1 * (i % 3)))
    for x in v.sense.values(): h.update(np.asarray(x).tobytes() if not isinstance(x, str) else x.encode())
    if k != "mpu": q = S.Sensor(v, k, seed=9); q.read(); q.read(); h.update(q.r.tobytes() + q.kind.tobytes())
print(h.hexdigest(), bool(getattr(S, "fast", None)), round(time.perf_counter() - t, 1))
'''
def run(py, folder, *more): p = subprocess.run([py, "-B", "-X", "utf8", "-c", RUN, str(folder), *map(str, more)], capture_output=True, text=True, encoding="utf-8"); return p.stdout.split() if p.returncode == 0 else ["", p.stderr[-300:], "0"]
def copy(n): shutil.copytree(D, T / n, ignore=shutil.ignore_patterns("__pycache__")); return T / n
a, o = copy("now"), copy("old"); shutil.copy(OLD, o / "real2dsim_sensors.py"); (o / "real2dsim_fast.py").unlink(missing_ok=True); (T / "broken").mkdir(); (T / "broken/numba.py").write_text('raise RuntimeError("broken")')
old, without, broken, first, second = run(NO, o), run(NO, a), run(NO, a, T / "broken"), run(YES, a), run(YES, a)
line(old[0] and without[0] == old[0] and without[1] == "False", f"F4 without numba: ten sensors, noise included, the same bit by bit as before, no warning ({without[1][:200]})")
line(old[0] and broken[0] == old[0] and broken[1] == "False", f"F4 with a numba that does not start: the same ({broken[1][:200]})")
line(first[0] == old[0] and first[1] == "True", f"F1 with numba: ten sensors, noise included, the same bit by bit ({first[1][:200]})")
line(float(first[2]) - float(second[2]) <= 60, f"F5 first start {first[2]} s, second start {second[2]} s, without numba {without[2]} s: compiling takes {float(first[2]) - float(second[2]):.1f} s once")
t = time.perf_counter(); subprocess.run([YES, "-B", "-c", "import mujoco, numpy"]); b = time.perf_counter() - t; t = time.perf_counter(); subprocess.run([YES, "-B", "-c", "import mujoco, numpy, sys; sys.path.insert(0, sys.argv[1]); import real2dsim_fast", str(a)]); c = time.perf_counter() - t; line(c - b <= 5, f"F5 loading numba on every start adds {c - b:.1f} s"); shutil.rmtree(T); sys.exit(bad > 0)
