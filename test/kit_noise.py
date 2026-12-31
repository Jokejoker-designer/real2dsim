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

"""K3 noise and limits of every sensor in front of a wall, K6 the physics untouched, K7 an old robot.json and missing files, K8 the MPU-6050 at rest.   python test/kit_noise.py <folder of a downloaded ground> [the kit before the sensors]"""
import importlib.util, json, shutil, sys, tempfile, time, warnings; from pathlib import Path; import numpy as np
D = Path(sys.argv[1]); sys.path.insert(0, str(D)); import real2dsim_env as E, real2dsim_sensors as S; bad = 0
def line(ok, t): global bad; bad += not ok; print("ok  " if ok else "FAIL", t, flush=True)
class Wall:  # x = d for a camera, a ball round the sensor for the rest: the same as in test/sensors.mjs
    def __init__(self, d, flat): self.d, self.flat = d, flat
    def breathe(self, env): return None
    def ray(self, o, V, most, qpos=None): t = self.d / np.maximum(V[:, 0], 1e-9) if self.flat else np.full(len(V), float(self.d)); return np.minimum(t, most), np.where(t < most, S.GROUND, S.NONE), np.ones(len(V))
WANT = dict(mid360=[(10, .02), (.2, .03)], l2=[(5, .01)], xt32=[(20, .003)], vlp16=[(20, .01)], a1=[(2, .015), (4, .018), (10, .1125)], d435i=[(1, .00717), (2, .02868)], vl53=[(.15, .015 / 2.7), (.5, .055 / 2.7)], luna=[(.5, .005), (1, .011), (2, .03)], sr04=[(1, .003)])
env = E.Env(); I = np.eye(3)
for k, want in WANT.items():
    s = S.SENSORS[k]; e = S.Sensor(env, k, seed=5)
    def got(d):
        e.world = Wall(d, k == "d435i"); v = []
        for _ in range(1 if s["give"] in ("points", "depth") else 1500):
            o = e.shoot(np.zeros(3), I)
            if s["give"] == "distance": v.append(o["distance"])
            elif s["give"] == "zones": v.append(o["zones"][27])
            else: v += e.r[(e.kind > 0) & (np.arange(len(e.r)) % s.get("lines", 1) == 0)].tolist()
        v = np.array(v); return v[v > 0]
    for d, sg in want: v = got(d); line(abs(v.std() / sg - 1) < .1 and abs(v.mean() - d - (s["shift"](d, e.u) if "shift" in s else 0)) < s.get("bias", 0) + .002 + .001 * d, f"K3 {k}: wall at {d} m reads {v.mean():.3f} m, sigma {100 * v.std():.2f} cm (wanted {100 * sg:.2f})")
    a, b = len(got(s["min"] * .8)), len(got(np.max(s["max"]) * 1.3)); line(a == 0 and b == 0, f"K3 {k}: silent at {s['min'] * .8:.2f} m and {np.max(s['max']) * 1.3:.1f} m")
e = S.Sensor(env, "mpu"); o = [e.imu(False) for _ in range(5000)]; A, G = (np.std([q[k] for q in o], axis=0) for k in ("acc", "gyro")); line(np.abs(A / S.SENSORS["mpu"]["acc"] - 1).max() < .1 and np.abs(G / S.SENSORS["mpu"]["gyro"] - 1).max() < .1, f"K3 mpu: rms {A.mean():.4f} m/s2, {np.degrees(G.mean()):.4f} deg/s")
def level(v):  # the same start for every version of reset(): level, standing pose, a hand above the ground
    import mujoco; x, y = v.d.qpos[:2].copy(); mujoco.mj_resetData(v.m, v.d); v.d.qpos[:7] = [x, y, v.height(x, y) + v.robot["height"] + .1, 1, 0, 0, 0]; v.d.qpos[7:] = v.d.ctrl[:] = v.stand; mujoco.mj_forward(v.m, v.d)
def drive(M, **o):  # 6 s with the same wild commands
    v = M.Env(folder=D, **o); r = np.random.default_rng(3); L = []; level(v)
    for i in range(300):
        if i in (120, 240): v.reset(random=True); level(v)
        L.append(np.r_[v.step(.6 * r.standard_normal(v.n))[0], v.d.qpos, v.d.qvel])
    return np.array(L)
spec = importlib.util.spec_from_file_location("before", sys.argv[2]); old = importlib.util.module_from_spec(spec); spec.loader.exec_module(old)
for soil in (None, "firm"):
    a = drive(old, soil=soil); b = drive(E, soil=soil); c = {k: drive(E, soil=soil, sensor=k) for k in ("vl53", "luna", "mpu")}; line(np.array_equal(a, b), f"K6 soil {soil}: without a sensor the same bit by bit as the kit before"); line(all(np.array_equal(a, v) for v in c.values()), f"K6 soil {soil}: with a sensor too: {', '.join(c)}")
v = E.Env(sensor="mpu"); [v.step(np.zeros(v.n)) for _ in range(400)]; q = S.Sensor(v, "mpu"); q.read(clean=True); v.sensor = None; R = []
for _ in range(50): v.step(np.zeros(v.n)); R.append(q.read(clean=True))
acc = np.mean([r["acc"] for r in R], 0); gy = np.abs([r["gyro"] for r in R]).max(); up = -v.feel()[2]; line(abs(acc @ up / 9.81 - 1) < .02 and gy < .05, f"K8 standing still: {acc @ up:.3f} m/s2 upwards, turning at most {gy:.4f} rad/s")
t = Path(tempfile.mkdtemp()); shutil.copytree(D, t / "g"); j = json.loads((t / "g/robot.json").read_text(encoding="utf-8")); del j["trunk"]; (t / "g/robot.json").write_text(json.dumps(j), encoding="utf-8"); (t / "g/sensor_points.gz").unlink(); (t / "g/ground_seen.bits").unlink()
with warnings.catch_warnings(record=True) as W: warnings.simplefilter("always"); v = E.Env(folder=t / "g", sensor="vl53"); v.step(np.zeros(v.n)); T = " | ".join(str(w.message)[:60] for w in W); line(len(W) >= 3 and "zones" in v.sense, f"K7 old robot.json, points and cell map missing: runs and says so: {T}")
try: E.Env(sensor="lidar"); line(False, "K7 unknown sensor refused")
except ValueError as x: line(True, f"K7 unknown sensor refused: {x}")
sys.exit(bad > 0)
