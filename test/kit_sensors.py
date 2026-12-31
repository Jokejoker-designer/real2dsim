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

"""The sensors of the Python kit against the page's own code, ray by ray.   python test/kit_sensors.py <folder of a downloaded ground> <dump from test/sense_dump.mjs>
K1 same rays, K2 same numbers and places, K4 same finished readings, K5 the robot's own body."""
import json, sys, time; from pathlib import Path; import numpy as np
D = Path(sys.argv[1]); sys.path.insert(0, str(D)); import real2dsim_env as E, real2dsim_sensors as S
env = E.Env(); F = sys.argv[2]; M = json.loads(Path(F + ".json").read_text(encoding="utf-8")); B = Path(F + ".bin").read_bytes(); bad = 0
def line(ok, t): global bad; bad += not ok; print("ok  " if ok else "FAIL", M["id"], t, "(not judged: video ground)" if video and t[:2] in ("K1", "K4") else "", flush=True)
video = env.ground["stats"].get("origin") == "video"  # its points are rounded to 1/16 of a cube when packed, the page draws them as they are: the limit of 1 mm is for the lidar grounds
memo = {}; look = S.World.look
def once(self, o, D, most):  # the shot with the robot meets the same world as the one without: cast those rays once
    k = (np.asarray(o).tobytes(), len(D), D[0].tobytes(), D[-1].tobytes(), D[len(D) // 2].tobytes(), most[0], most[-1])
    if k in memo: return memo.pop(k)
    r = look(self, o, D, most); memo[k] = tuple(v.copy() for v in r); return r
S.World.look = once
two = []
for k, a in M["sensors"].items():
    s = S.SENSORS[k]; g = np.array(a["G"]); two.append(abs(s["hz"] - a["hz"]))
    if not a["n"]: two += [abs(s["gyro"] - a["imu"][0]), abs(s["acc"] - a["imu"][1]), abs(s["gyro0"] - a["imu"][2]), np.abs(s["acc0"] - np.array(a["imu"][3])).max()]; continue
    e = S.Sensor(env, k); two += [abs(len(e.aim) - a["n"]), abs(s["min"] - a["min"]), np.abs(np.broadcast_to(s["max"], len(e.aim))[:len(a["max"])] - np.array(a["max"])).max(), np.abs(s["sigma"](g) - np.array(a["sigma"])).max(), abs(s.get("bias", 0) - (a.get("bias") or 0)), max(np.abs(s["shift"](g, u) - np.array(b)).max() for u, b in zip((0, .3, 1), a["shift"])) if a.get("shift") else float("shift" in s), abs(s.get("tilt", 0) - (a.get("tilt") or 0))]
sen = {k: S.Sensor(env, k) for k, a in M["sensors"].items() if a["n"]}; tot = [0, 0, 0]; per = {}; done = {}; body = {}; loose = 0
for q in M["shots"]:
    e = sen[q["s"]]; n = len(e.aim); r = np.frombuffer(B, "<f4", n, q["r"]); kind = np.frombuffer(B, "u1", n, q["kind"]); pose = np.array(M["poses"][q["i"]]); R = np.array(q["R"]).reshape(3, 3); p = np.array(q["p"]); e.k = q["i"]
    env.d.qpos[:] = pose; pp, RR, _ = e.pose(); two += [np.abs(pp - p).max(), np.abs(RR - R).max()]; o = e.shoot(p, R, True, pose if q["body"] else None)
    if q["dir"] >= 0: two.append(np.abs(e.aim - np.frombuffer(B, "<f8", 3 * n, q["dir"]).reshape(-1, 3)).max())
    if q["body"]: c = body.setdefault(q["s"], [0, 0, 0, 0]); x, y = kind == 4, e.kind == 4; c[0] += n; c[1] += int((x != y).sum()); c[2] += int((x | y).sum()); c[3] += int((x & ~y).sum()); continue
    ok = (kind == e.kind) & (np.abs(e.r - r) <= .001); c = per.setdefault(q["s"], [0, 0]); c[0] += n; c[1] += int(ok.sum()); tot[0] += n; tot[1] += int(ok.sum()); tot[2] += int((kind > 0).sum()); loose += int(((kind == e.kind) & (np.abs(e.r - r) <= .02)).sum())
    if q.get("zones") is not None: c = done.setdefault(q["s"], [0, 0]); c[0] += 64; c[1] += int((np.abs(o["zones"] - np.array(q["zones"])) <= .001).sum())
    elif q.get("distance") is not None: c = done.setdefault(q["s"], [0, 0]); c[0] += 1; c[1] += abs(o["distance"] - q["distance"]) <= .001
line(video or tot[1] / tot[0] >= .999, f"K1 {tot[0]} rays, {tot[2]} hits, same within 1 mm {100 * tot[1] / tot[0]:.4f} %, within 2 cm {100 * loose / tot[0]:.2f} %, other {tot[0] - tot[1]}; " + " ".join(f"{k} {100 * b / a:.3f}" for k, (a, b) in per.items()))
line(max(two) <= 1e-6, f"K2 largest difference in numbers, directions and places {max(two):.1e}")
line(video or all(b / a >= .99 for a, b in done.values()), "K4 finished readings the same: " + ", ".join(f"{k} {b} of {a}" for k, (a, b) in done.items()))
line(all(c[1] / c[0] <= .01 for c in body.values()), "K5 rays where only one side meets the robot: " + ", ".join(f"{k} {100 * c[1] / c[0]:.2f} % (of {c[2]} on the body {100 * c[1] / max(1, c[2]):.0f} %, page only {c[3]})" for k, c in body.items()))
sys.exit(bad > 0)
