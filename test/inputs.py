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

"""The second program of test/inputs.mjs: policy inputs and motor targets, written from the deployment code of each project and not from ours.   python inputs.py out.json
Isaac Lab: envs/mdp/observations.py, managers/observation_manager.py. unitree_rl_lab: deploy/include/isaaclab. unitree_rl_gym: deploy/deploy_mujoco/deploy_mujoco.py. rl_sar: library/core/rl_sdk. legged_gym: envs/base/legged_robot.py. MuJoCo Playground: go1/joystick.py, berkeley_humanoid/joystick.py."""
import json, os, re, sys, xml.etree.ElementTree as ET
import numpy as np, yaml

class L(yaml.SafeLoader): pass
L.add_multi_constructor("tag:yaml.org,2002:python/", lambda l, s, n: l.construct_sequence(n, deep=True) if isinstance(n, yaml.SequenceNode) else l.construct_scalar(n) if isinstance(n, yaml.ScalarNode) else l.construct_mapping(n, deep=True))
rd = lambda f: yaml.load(open(f, encoding="utf8"), L)

def R_of(q):
    w, x, y, z = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-w*z), 2*(x*z+w*y)], [2*(x*y+w*z), 1-2*(x*x+z*z), 2*(y*z-w*x)], [2*(x*z-w*y), 2*(y*z+w*x), 1-2*(x*x+y*y)]])
def grav(q):  # get_gravity_orientation of deploy_mujoco.py
    w, x, y, z = q
    return np.array([2*(-z*x+w*y), -2*(z*y+w*x), 1-2*(w*w+z*z)])

def urdf(f):
    r = ET.parse(f).getroot(); J = [j for j in r.findall("joint") if j.find("parent") is not None]
    kids = {}
    for j in J: kids.setdefault(j.find("parent").get("link"), []).append(j)
    root = ({l.get("name") for l in r.findall("link")} - {j.find("child").get("link") for j in J}).pop()
    return r, kids, root
def flat_kids(kids, link):  # joints that move, seen through fixed ones
    o = []
    for j in kids.get(link, []): o += flat_kids(kids, j.find("child").get("link")) if j.get("type") == "fixed" else [j]
    return sorted(o, key=lambda j: j.get("name"))
def isaaclab_order(f):
    _, kids, root = urdf(f); o = []; row = flat_kids(kids, root)
    while row: o += [j.get("name") for j in row]; row = [k for j in row for k in flat_kids(kids, j.find("child").get("link"))]
    return o
def gym_order(f):
    _, kids, root = urdf(f); o = []
    def go(link):
        for j in flat_kids(kids, link): o.append(j.get("name")); go(j.find("child").get("link"))
    go(root); return o
def rpy(e):
    a, b, c = [float(v) for v in (e.get("rpy") or "0 0 0").split()] if e is not None else (0, 0, 0)
    X = lambda t: np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); Y = lambda t: np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]]); Z = lambda t: np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]])
    return Z(c) @ Y(b) @ X(a)
xyz = lambda e: np.array([float(v) for v in (e.get("xyz") or "0 0 0").split()]) if e is not None else np.zeros(3)
def com(f):  # of the body with all fixed parts, in the frame of the root link
    r, kids, root = urdf(f); links = {l.get("name"): l for l in r.findall("link")}; m = 0.; s = np.zeros(3)
    def go(n, p, R):
        nonlocal m, s
        i = links[n].find("inertial")
        if i is not None: k = float(i.find("mass").get("value")); m += k; s = s + k * (p + R @ xyz(i.find("origin")))
        for j in kids.get(n, []):
            if j.get("type") == "fixed": o = j.find("origin"); go(j.find("child").get("link"), p + R @ xyz(o), R @ rpy(o))
    go(root, np.zeros(3), np.eye(3)); return s / m
hit = lambda pats, n: any(re.fullmatch(p, s) for p in pats for s in (n, n.replace("_joint", ""), n + "_joint"))
def look(d, n, z=None):
    for p, v in d.items():
        if hit([p], n): return float(v)
    return z
clip = lambda v, c: v if c is None else np.clip(v, c[0], c[1])
def scan(st, xs, ys, y_first=False):  # RayCaster with yaw alignment over the plane z = .1 (x + 4) - .07 (y + 4)
    R = R_of(st["quat"]); yaw = np.arctan2(R[1, 0], R[0, 0]); o = []
    pts = [(x, y) for x in xs for y in ys] if y_first else [(x, y) for y in ys for x in xs]
    for x, y in pts: X = st["p"][0] + np.cos(yaw)*x - np.sin(yaw)*y; Y = st["p"][1] + np.sin(yaw)*x + np.cos(yaw)*y; o.append(st["p"][2] - (.1*(X+4) - .07*(Y+4)) - .5)
    return np.array(o)

def isaaclab(c):
    y = rd(next(f for f in c["files"] if f.endswith("env.yaml"))); act = [p for a in y["scene"]["robot"]["actuators"].values() for p in a["joint_names_expr"]]; order = [n for n in isaaclab_order(c["urdf"]) if hit(act, n)]; I = [c["joints"].index(n) for n in order]
    d = np.array([look(y["scene"]["robot"]["init_state"]["joint_pos"], n, 0.) for n in order]); r = com(c["urdf"]); a = next(iter(v for v in y["actions"].values() if v)); last = np.zeros(len(I)); X = []; T = []
    cr = next(iter(y["commands"].values()))["ranges"]; lo = [cr["lin_vel_x"][0], cr["lin_vel_y"][0], cr["ang_vel_z"][0]]; hi = [cr["lin_vel_x"][1], cr["lin_vel_y"][1], cr["ang_vel_z"][1]]
    for s in c["steps"]:
        R = R_of(s["quat"]); w = np.array(s["w"]); q, qd = np.array(s["q"])[I], np.array(s["qd"])[I]; F = {"base_lin_vel": R.T @ np.array(s["vw"]) + np.cross(w, r), "base_ang_vel": w, "projected_gravity": R.T @ [0, 0, -1.], "generated_commands": np.clip(s["cmd"], lo, hi), "joint_pos_rel": q - d, "joint_vel_rel": qd, "last_action": last}; o = []
        for t in y["observations"]["policy"].values():
            if not isinstance(t, dict) or "func" not in t: continue
            f = re.split("[.:]", t["func"])[-1]; v = scan(s, *[np.round(np.arange(-z/2, z/2 + 1e-9, y["scene"]["height_scanner"]["pattern_cfg"]["resolution"]), 6) for z in y["scene"]["height_scanner"]["pattern_cfg"]["size"]]) if f == "height_scan" else F[f]
            v = clip(v, t.get("clip")); v = v if t.get("scale") is None else v * np.array(t["scale"], float); o.append(v)
        X.append(np.concatenate(o)); last = np.array(s["a"]); T.append(dict(zip(order, d + last * a["scale"])))
    return X, T, 1 / (y["sim"]["dt"] * y["decimation"])

SDK = {29: [f"{s}_{j}_joint" for s in ("left", "right") for j in ("hip_pitch", "hip_roll", "hip_yaw", "knee", "ankle_pitch", "ankle_roll")] + ["waist_yaw_joint", "waist_roll_joint", "waist_pitch_joint"] + [f"{s}_{j}_joint" for s in ("left", "right") for j in ("shoulder_pitch", "shoulder_roll", "shoulder_yaw", "elbow", "wrist_roll", "wrist_pitch", "wrist_yaw")]}  # the motor numbers of the Unitree G1 SDK
def unitree_lab(c):
    y = rd(next(f for f in c["files"] if f.endswith("deploy.yaml"))); m = y["joint_ids_map"]; order = [SDK[len(m)][i] for i in m]; I = [c["joints"].index(n) for n in order]; d = np.array(y["default_joint_pos"]); A = y["actions"]["JointPositionAction"]; last = np.zeros(len(m)); H = {}; X = []; T = []; ph = 0.; cr = y["commands"]["base_velocity"]["ranges"]
    for s in c["steps"]:
        R = R_of(s["quat"]); ph = (ph + y["step_dt"] / .8) % 1; F = {"base_ang_vel": np.array(s["w"]), "projected_gravity": R.T @ [0, 0, -1.], "velocity_commands": np.array([np.clip(v, *cr[k]) for v, k in zip(s["cmd"], ("lin_vel_x", "lin_vel_y", "ang_vel_z"))]), "joint_pos_rel": np.array(s["q"])[I] - d, "joint_vel_rel": np.array(s["qd"])[I], "last_action": last, "gait_phase": np.array([np.sin(2*np.pi*ph), np.cos(2*np.pi*ph)])}; o = []
        for k, t in y["observations"].items():
            v = clip(F[k], t.get("clip")) * np.array(t["scale"]); n = t["history_length"]; h = H.setdefault(k, [v] * n); h.append(v); H[k] = h[-n:]; o += H[k]
        X.append(np.concatenate(o)); last = np.array(s["a"]); T.append(dict(zip(order, np.array(A["offset"]) + last * np.array(A["scale"]))))
    return X, T, 1 / y["step_dt"]

def unitree_gym(c):
    y = rd(next(f for f in c["files"] if f.endswith(".yaml"))); n = y["num_actions"]; names = [j for j in c["joints"] if re.search("hip|knee|ankle", j)]; I = [c["joints"].index(j) for j in names]; d = np.array(y["default_angles"], np.float32); act = np.zeros(n, np.float32); X = []; T = []; cnt = 0
    for s in c["steps"]:
        cnt += y["control_decimation"]; o = np.zeros(y["num_obs"], np.float32); t = cnt * y["simulation_dt"]; p = t % .8 / .8
        o[:3] = np.array(s["w"]) * y["ang_vel_scale"]; o[3:6] = grav(s["quat"]); o[6:9] = np.array(s["cmd"]) * np.array(y["cmd_scale"]); o[9:9+n] = (np.array(s["q"])[I] - d) * y["dof_pos_scale"]; o[9+n:9+2*n] = np.array(s["qd"])[I] * y["dof_vel_scale"]; o[9+2*n:9+3*n] = act; o[9+3*n:9+3*n+2] = [np.sin(2*np.pi*p), np.cos(2*np.pi*p)]
        X.append(o); act = np.array(s["a"], np.float32); T.append(dict(zip(names, act * y["action_scale"] + d)))
    return X, T, 1 / (y["simulation_dt"] * y["control_decimation"])

def rl_sar(c):
    one = lambda f: next(iter(rd(f).values())); y = {**one(next(f for f in c["files"] if f.endswith("base.yaml"))), **one(next(f for f in c["files"] if f.endswith("config.yaml")))}; names = [y["joint_names"][i] for i in y["joint_mapping"]]; I = [c["joints"].index(n) for n in names]; d = np.array(y["default_dof_pos"], float); W = y.get("wheel_indices") or []; last = np.zeros(len(I)); H = None; X = []; T = []; hist = y.get("observations_history") or []
    for s in c["steps"]:
        R = R_of(s["quat"]); q = np.array(s["q"])[I] - d; q[W] = 0; S = lambda k: np.array(y[k], float); F = {"lin_vel": lambda: R.T @ np.array(s["vw"]) * S("lin_vel_scale"), "ang_vel": lambda: np.array(s["w"]) * S("ang_vel_scale"), "gravity_vec": lambda: R.T @ [0, 0, -1.], "commands": lambda: np.array(s["cmd"]) * S("commands_scale"), "dof_pos": lambda: q * S("dof_pos_scale"), "dof_vel": lambda: np.array(s["qd"])[I] * S("dof_vel_scale"), "actions": lambda: last}
        o = [np.clip(F[k](), -y["clip_obs"], y["clip_obs"]) for k in y["observations"]]
        if hist: H = [o] + (H or [[v * 0 for v in o]] * max(hist))[:max(hist)]; x = np.concatenate([H[i][k] for k in range(len(o)) for i in hist] if y.get("observations_history_priority") == "term" else [v for i in hist for v in H[i]])
        else: x = np.concatenate(o)
        X.append(x); a = np.array(s["a"]); a = np.clip(a, y["clip_actions_lower"], y["clip_actions_upper"]) if y.get("clip_actions_lower") else a; last = a; t = a * np.array(y["action_scale"], float); T.append({n: t[i] + (0 if i in W else d[i]) for i, n in enumerate(names)})
    return X, T, 1 / (y["dt"] * y["decimation"])

def legged_gym(c):  # go2_config.py on top of legged_robot_config.py: compute_observations and _compute_torques
    sys.path[:0] = []; txt = open(next(f for f in c["files"] if f.endswith(".py")), encoding="utf8").read(); j = dict(re.findall(r"'(\w+_joint)'\s*:\s*(-?[\d.]+)", txt)); names = gym_order(c["urdf"]); I = [c["joints"].index(n) for n in names]; d = np.array([float(j[n]) for n in names]); k = float(re.search(r"action_scale\s*=\s*([\d.]+)", txt)[1]); last = np.zeros(len(I)); X = []; T = []
    for s in c["steps"]:
        R = R_of(s["quat"]); X.append(np.clip(np.concatenate([R.T @ np.array(s["vw"]) * 2, np.array(s["w"]) * .25, R.T @ [0, 0, -1.], np.array(s["cmd"]) * [2, 2, .25], np.array(s["q"])[I] - d, np.array(s["qd"])[I] * .05, last]), -100, 100)); last = np.clip(s["a"], -100, 100); T.append(dict(zip(names, last * k + d)))
    return X, T, 50

bad = 0
for c in json.load(open(sys.argv[1])):
    f = " ".join(map(os.path.basename, c["files"])); run = legged_gym if ".py" in f else isaaclab if "env.yaml" in f else unitree_lab if "deploy.yaml" in f else rl_sar if "base.yaml" in f else unitree_gym
    X, T, hz = run(c); ex = max(np.abs(np.asarray(s["x"]) - x).max() / max(1, 0) if len(s["x"]) == len(x) else 1e9 for s, x in zip(c["steps"], X)); et = max(abs(s["target"][c["joints"].index(n)] - v) for s, t in zip(c["steps"], T) for n, v in t.items()); ok = ex <= 1e-5 and et <= 1e-5 and abs(hz - c["hz"]) < 1e-3; bad += not ok
    print("ok  " if ok else "FAIL", c["name"].ljust(20), run.__name__.ljust(12), len(X[0]), "numbers, 30 moments, largest difference: input %.1e, target %.1e" % (ex, et))
sys.exit(bad > 0)
