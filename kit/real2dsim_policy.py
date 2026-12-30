# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Runs a policy that was trained somewhere else, the way the real2Dsim page runs it.   pip install onnxruntime   (or torch for .pt)

  1. Drop the policy and its settings on the web page. When it walks there, press "Save policy.json".
  2. python real2dsim_env.py --policy my.onnx --settings policy.json --speed 0.5

  from real2dsim_env import Env
  from real2dsim_policy import Policy
  env = Env()
  act = Policy(env, "my.onnx", "policy.json")
  env.reset(); env.command[:] = [0.5, 0, 0]
  while True: o, reward, done = env.step(act())

policy.json (real2dsim-policy/1) holds the order of the joints, what the network receives and in which scale, the rate, the standing pose and the motors.
Policy() puts the rate, pose and motors on the robot. The network receives the same numbers as on the page.
act.extra = [...]            numbers a policy takes besides the three speeds, such as the height of the body (entry "extra" in policy.json)
act.others = {"joint": rad}  angles for joints the policy leaves alone. The others hold still
Policy(..., delay=0.02, torque=0.8, stiffness=1.0)   motors that differ from training, as in the Motors layer of the page

The network is told the exact numbers of the simulation. The sensors of a real robot do not give those:
Policy(..., noise=1.0)       adds the noise the policy was trained with, as policy.json gives it. 2.0 = twice as strong, 0 = none (the default)
Policy(..., noise=1.0, noise_levels={"joint_pos": 0.01, "joint_vel": 1.5})   your own levels, plus or minus, in rad, rad/s, m/s. Or {"std": 0.02} for a bell shape
Policy(..., noise_seed=2)    another draw. The same number gives the same errors as "draw 2" on the page"""
import json
import warnings
from pathlib import Path

import mujoco
import numpy as np

from serve_policy import load

FORMAT, TAU = "real2dsim-policy/1", 2 * np.pi
MEASURED = ["base_lin_vel", "base_ang_vel", "projected_gravity", "joint_pos", "joint_pos_abs", "joint_vel", "joint_torque", "height_scan", "base_height", "quat", "rpy", "roll_pitch"]


class Noise:
    """Errors on what a policy is told, the same draws as site/lib/noise.js. levels: one per input, None or {min, max} or {mean, std}. by: times as strong."""

    def __init__(self, levels, by=1.0, seed=1):
        for q in levels:
            if q is not None and not self.good(q):
                raise ValueError(f'a level of noise must be a number, {{"min", "max"}} or {{"mean", "std"}}, not {q}')
        if not 0 <= by < np.inf or int(seed) != seed or seed < 1:
            raise ValueError("noise must be 0 or more, noise_seed a whole number from 1 on")
        self.levels, self.by, self.seed = levels, float(by), int(seed)
        self.reset()

    @staticmethod
    def good(q):
        try:
            a, b = (np.asarray(q.get(k, 0 if k == "mean" else None), float) for k in (("mean", "std") if "std" in q else ("min", "max")))
            return bool(np.isfinite(a).all() and np.isfinite(b).all() and np.all(b >= (0 if "std" in q else a)))
        except (TypeError, ValueError, AttributeError):
            return False

    @staticmethod
    def own(names, levels):
        """A level per input from a dictionary by name. A plain number is plus or minus."""
        can = [n for n in names if n in MEASURED]
        lost = [k for k in levels if k not in can]
        if lost:
            raise ValueError(f"noise_levels: {lost} is nothing this policy gets from a sensor. It gets {can}")
        less = [k for k, v in levels.items() if not isinstance(v, dict) and not 0 <= float(v) < np.inf]
        if less:
            raise ValueError(f"noise_levels: {less} must be 0 or more. A number means plus or minus")
        return [levels[n] if isinstance(levels.get(n), dict) else {"min": -float(levels[n]), "max": float(levels[n])} if levels.get(n) else None for n in names]

    def reset(self):
        self.s, self.kept = ((self.seed * 2654435769) & 0xFFFFFFFF) or 1, None
        for _ in range(8):
            self.even()

    def even(self):  # 0 to 1
        s = self.s
        s ^= (s << 13) & 0xFFFFFFFF
        s ^= s >> 17
        self.s = s = s ^ ((s << 5) & 0xFFFFFFFF)
        return s / 4294967296

    def bell(self):  # mean 0, standard deviation 1
        if self.kept is not None:
            k, self.kept = self.kept, None
            return k
        r, a = np.sqrt(-2 * np.log(1 - self.even() * 0.999999999)), TAU * self.even()
        self.kept = r * np.sin(a)
        return r * np.cos(a)

    def draw(self, j, n):
        """What is added to the n numbers of input j, or None."""
        q = self.levels[j]
        if q is None:
            return None
        if "std" in q:
            return self.by * (np.asarray(q.get("mean", 0), float) + np.asarray(q["std"], float) * np.array([self.bell() for _ in range(n)]))
        lo, hi = np.asarray(q["min"], float), np.asarray(q["max"], float)
        return self.by * (lo + (hi - lo) * np.array([self.even() for _ in range(n)]))


class Policy:
    def __init__(self, env, net, settings, delay=0.0, torque=1.0, stiffness=1.0, noise=0.0, noise_levels=None, noise_seed=1):
        S = self.S = settings if isinstance(settings, dict) else json.loads(Path(settings).read_text(encoding="utf-8"))
        if S.get("format") != FORMAT:
            raise ValueError(f'the settings must have "format": "{FORMAT}". Save them on the web page with "Save policy.json"')
        self.env, self.delay, self.torque, self.stiffness, self.others = env, delay, torque, stiffness, {}
        names = [j["name"] for j in env.robot["joints"]]
        lost = [n for n in [*S["joints"], *S.get("hold", {})] if n not in names]
        if lost:
            raise ValueError(f"the policy names joints this robot does not have: {lost[:5]}. Save the files of the right robot on the web page")
        free = [n for n in names if n not in S["joints"] and n not in S.get("hold", {}) and "drive" not in env.robot["joints"][names.index(n)]]
        if free:
            raise ValueError(f'policy.json does not say how firmly to hold {free[:5]}. Save it again on the web page, a newer one has "hold"')
        self.names, self.J = names, [names.index(n) for n in S["joints"]]
        A = self.A = S["actions"][0]
        self.out = [names.index(n) for n in A["joints"]]
        self.scale, self.offset, self.kind = np.array(A["scale"], float), np.array(A["offset"], float), A["type"]
        self.left = np.array([n in A.get("leave", []) for n in A["joints"]])
        self.clip = A.get("clip")
        self.terms = [dict(t, J=[names.index(n) for n in t.get("joints", S["joints"])], zero=[n in t.get("zero", []) for n in t.get("joints", S["joints"])]) for t in S["observations"]]
        strange = [t["name"] for t in self.terms if not hasattr(self, "_" + t["name"])]
        if strange:
            raise ValueError(f"this file cannot fill the input {strange}")
        self.noise = None
        if noise:
            if noise_levels is None and not any("noise" in t for t in self.terms):
                raise ValueError('policy.json does not say how much noise the training used. Give noise_levels, for example {"joint_pos": 0.01, "joint_vel": 1.5, "base_ang_vel": 0.2, "projected_gravity": 0.05}')
            if noise_levels is None and S.get("noise_unread"):
                warnings.warn(f"the noise of {S['noise_unread']} in training is of a kind this file does not know: that input stays exact")
            self.noise = Noise([t.get("noise") for t in self.terms] if noise_levels is None else Noise.own([t["name"] for t in self.terms], noise_levels), noise, noise_seed)
        self.run, self.forget, size, acts = load(net)
        self.stand = np.array([j["stand"] for j in env.robot["joints"]], float)
        self.stand[self.J] = S["stand"]
        for n, h in S.get("hold", {}).items():
            self.stand[names.index(n)] = h["stand"]
        env.brain = self
        self.fit()
        self.reset()
        n = len(self.input())
        self.reset()
        if size not in (None, n) or acts not in (None, len(self.out)):
            raise ValueError(f"the network takes {size} numbers and gives {acts}, policy.json describes {n} and {len(self.out)}")

    def fit(self):
        """Rate, pose and motors of the training, on the model in env. Env calls this again when the weather makes a new model."""
        env, S = self.env, self.S
        m, every = env.m, 1 / S["rate_hz"] / env.m.opt.timestep
        if abs(every - round(every)) > 1e-6:
            raise ValueError(f"a rate of {S['rate_hz']} per second does not fit the time step of {m.opt.timestep} s")
        env.RATE, env.sub, env.delay = S["rate_hz"], round(every), self.delay
        kind = {i: k for i, k in zip(self.out, self.kind)}
        rows = [(i, S["kp"][k], S["kd"][k], S["torque"][k], S["armature"][k]) for k, i in enumerate(self.J)] + [(self.names.index(n), h["kp"], h["kd"], h["torque"], h["armature"]) for n, h in S.get("hold", {}).items()]
        for i, kp, kd, tau, arm in rows:
            a, kp, kd, tau = m.actuator(self.names[i]).id, kp * self.stiffness, kd * self.stiffness, tau * self.torque
            m.actuator_gaintype[a], m.actuator_biastype[a] = mujoco.mjtGain.mjGAIN_FIXED, mujoco.mjtBias.mjBIAS_AFFINE
            m.actuator_gainprm[a, 0], m.actuator_biasprm[a, :3] = {"position": (kp, (0, -kp, -kd)), "velocity": (kd, (0, 0, -kd)), "torque": (1, (0, 0, 0))}[kind.get(i, "position")]
            m.actuator_forcelimited[a], m.actuator_forcerange[a] = True, (-tau, tau)
            m.dof_armature[m.joint(self.names[i]).dofadr[0]] = arm
        env.wheel = np.array([kind.get(i) == "velocity" or ("drive" in j and i not in kind) for i, j in enumerate(env.robot["joints"])])
        env.stand, env.scale = np.where(env.wheel | [kind.get(i) == "torque" for i in range(env.n)], 0.0, self.stand), np.ones(env.n)
        mujoco.mj_setConst(m, env.trial)
        env.robot["height"] = self.height()

    def height(self):  # of the body's zero point over the lowest point of the robot in its standing pose, below zero when a file puts it under the soles
        m, d = self.env.m, self.env.trial
        d.qpos[:7], d.qpos[7:7 + self.env.n] = [0, 0, 0, 1, 0, 0, 0], self.stand
        mujoco.mj_kinematics(m, d)
        low = np.inf
        for g in range(m.ngeom):
            if m.geom_bodyid[g] and m.geom_contype[g]:
                r, row, T, k = m.geom_size[g], d.geom_xmat[g].reshape(3, 3)[2], mujoco.mjtGeom, m.geom_type[g]
                if k == T.mjGEOM_MESH:
                    a = m.mesh_vertadr[m.geom_dataid[g]]
                    reach = -(m.mesh_vert[a:a + m.mesh_vertnum[m.geom_dataid[g]]] @ row).min()
                else:
                    reach = {T.mjGEOM_SPHERE: r[0], T.mjGEOM_ELLIPSOID: np.linalg.norm(row * r), T.mjGEOM_CAPSULE: r[0] + abs(row[2]) * r[1], T.mjGEOM_CYLINDER: r[0] * np.sqrt(max(0, 1 - row[2] ** 2)) + abs(row[2]) * r[1]}.get(k, np.abs(row) @ r)
                low = min(low, d.geom_xpos[g, 2] - reach)
        return float(-low) if np.isfinite(low) else self.env.robot["height"]

    def reset(self):
        self.last, self.k, self.feet, self.past, self.extra = np.zeros(len(self.out)), 0, np.array([0, np.pi]), None, None
        if self.noise:
            self.noise.reset()
        self.forget()

    # what a policy can receive. The names are those in policy.json
    def _base_lin_vel(self, c, t): return c["v"]
    def _base_ang_vel(self, c, t): return c["w"]
    def _projected_gravity(self, c, t): return c["g"]
    def _command(self, c, t): return c["cmd"]
    def _joint_pos(self, c, t): return np.where(t["zero"], 0, c["q"][t["J"]] - self.stand[t["J"]])
    def _joint_pos_abs(self, c, t): return np.where(t["zero"], 0, c["q"][t["J"]])
    def _joint_vel(self, c, t): return np.where(t["zero"], 0, c["qd"][t["J"]])
    def _joint_torque(self, c, t): return c["tau"][t["J"]]
    def _last_action(self, c, t): return self.last
    def _constant(self, c, t): return t["value"]
    def _extra(self, c, t): return t["value"] if self.extra is None else self.extra

    def _phase(self, c, t):
        if t.get("rest") and np.hypot(c["cmd"][0], c["cmd"][1]) + abs(c["cmd"][2]) <= t["rest"]:
            return [0.0, 0.0]
        p = TAU * ((self.k + t.get("start", 1)) / self.S["rate_hz"] / t["period"] % 1)
        return [np.cos(p), np.sin(p)] if t.get("cos_first") else [np.sin(p), np.cos(p)]

    def _phase_feet(self, c, t):
        b = np.full(2, np.pi) if t.get("rest") and np.linalg.norm(c["cmd"]) < 0.01 else self.feet
        return np.r_[np.cos(b), np.sin(b)]

    def _height_scan(self, c, t):
        (x, y, z), R = c["p"], c["R"]
        yaw = np.arctan2(R[1, 0], R[0, 0])
        a, b = np.cos(yaw), np.sin(yaw)
        at = [(u, v) for u in t["x"] for v in t["y"]] if t.get("y_first") else [(u, v) for v in t["y"] for u in t["x"]]
        hfn = getattr(self.env, "surface_height", self.env.height)
        return [z - hfn(x + u * a - v * b, y + u * b + v * a) - t.get("offset", 0.5) for u, v in at]

    def _base_height(self, c, t):
        hfn = getattr(self.env, "surface_height", self.env.height)
        return [c["p"][2] - hfn(c["p"][0], c["p"][1])]
    def _quat(self, c, t): return c["quat"][[1, 2, 3, 0]] if t.get("xyzw") else c["quat"]
    def _rpy(self, c, t): return [*self._roll_pitch(c, t), np.arctan2(c["R"][1, 0], c["R"][0, 0])]
    def _roll_pitch(self, c, t): return [np.arctan2(c["R"][2, 1], c["R"][2, 2]), np.arcsin(np.clip(-c["R"][2, 0], -1, 1))]

    def input(self):
        """The numbers the network receives now, in its own order."""
        env, S, d, n = self.env, self.S, self.env.d, self.env.n
        v, w, g = env.feel()
        if "velocity_at" in S:  # the speed at the place where training measured it
            v = v + np.cross(w, S["velocity_at"])
        cmd = np.array(env.command, float)
        if "command" in S:
            cmd = np.clip(cmd, S["command"]["min"], S["command"]["max"])
        q = d.qpos[3:7] * (1 if d.qpos[3] >= 0 else -1)
        R = np.zeros(9)
        mujoco.mju_quat2Mat(R, d.qpos[3:7])
        c = {"v": v, "w": w, "g": g, "cmd": cmd, "p": d.qpos[:3], "R": R.reshape(3, 3), "quat": q, "q": d.qpos[7:7 + n], "qd": d.qvel[6:6 + n], "tau": d.actuator_force[:n]}
        now, lim = [], S.get("clip_observations")
        for j, t in enumerate(self.terms):
            o = np.asarray(getattr(self, "_" + t["name"])(c, t), float)
            if t["name"] == "extra" and len(o) != len(t["value"]):
                raise ValueError(f'"extra" must be {len(t["value"])} numbers')
            o = o[t["pick"]] if "pick" in t else o
            cut = (lambda x: np.clip(x, *t["clip"])) if "clip" in t else (lambda x: x)
            err = self.noise.draw(j, len(o)) if self.noise else None
            late = err is not None and self.noise.levels[j].get("after_clip")
            o = o if err is None or late else o + err
            o = cut(o * t.get("scale", 1)) if t.get("scale_first") else (cut(o) + err if late else cut(o)) * t.get("scale", 1)
            now.append(o if lim is None else np.clip(o, -lim, lim))
        H, own = S.get("history"), max(t.get("frames", 1) for t in self.terms)
        frames = H["frames"] if H else own
        if self.past is None:
            self.past = [[o * 0 for o in now] if H and H.get("start") == "zero" else now] * frames
        self.past = [now, *self.past[:frames - 1]]  # newest first
        if H and H.get("by") == "frame":
            return np.concatenate([np.concatenate(self.past[i]) for i in H["take"]]).astype(np.float32)
        take = lambda t: H["take"] if H else range(t.get("frames", 1) - 1, -1, -1)
        return np.concatenate([self.past[i][j] for j, t in enumerate(self.terms) for i in take(t)]).astype(np.float32)

    def targets(self):
        """One target per joint of the robot: an angle, a wheel speed or a torque."""
        env, S = self.env, self.S
        v, w, g = env.feel()
        state = {"position": env.d.qpos[:3].tolist(), "quaternion": env.d.qpos[3:7].tolist(), "linear_velocity": v.tolist(), "angular_velocity": w.tolist(), "gravity": g.tolist(), "joint_position": env.d.qpos[7:7 + env.n].tolist(), "joint_velocity": env.d.qvel[6:6 + env.n].tolist(), "joint_torque": env.d.actuator_force[:env.n].tolist(), "command": list(env.command), "t": env.k * env.m.opt.timestep}
        a = np.asarray(self.run(self.input(), state), float).ravel()
        if len(a) != len(self.out) or not np.isfinite(a).all():
            raise ValueError(f"the policy must return {len(self.out)} valid numbers")
        self.k += 1
        self.feet = (self.feet + TAU * S.get("beat_hz", 1.5) / S["rate_hz"] + np.pi) % TAU - np.pi
        if "clip_actions" in S:
            a = np.clip(a, *S["clip_actions"])
        self.last, out = a, env.stand.copy()
        for k, i in enumerate(self.out):
            if not self.left[k]:
                x = self.offset[k] + self.scale[k] * a[k]
                out[i] = np.clip(x, *self.clip[k]) if self.clip and self.clip[k] else x
        mine = {i for k, i in enumerate(self.out) if not self.left[k]}
        for n, x in self.others.items():
            if n not in self.names or self.names.index(n) in mine:
                raise ValueError(f'the joint "{n}" is not in this robot, or the policy drives it')
            out[self.names.index(n)] = x
        return out

    def __call__(self, o=None):
        """The action for env.step()."""
        return self.targets() - self.env.stand
