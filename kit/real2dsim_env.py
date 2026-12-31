# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Run and train on a real2Dsim ground on your own computer.   pip install mujoco numpy   (onnxruntime only to run a policy file, numba only to make the simulated sensors fast)

  python real2dsim_env.py                 stand for 5 seconds, print what the robot feels
  python real2dsim_env.py --view          the same in a window
  python real2dsim_env.py --policy my.onnx --speed 0.5 [--view]
  python real2dsim_env.py --policy my.onnx --settings policy.json   a policy trained elsewhere, see real2dsim_policy.py
  python real2dsim_env.py --soil medium   ground that gives way (firm or medium, off by default)
  python real2dsim_env.py --weather storm mild to extreme, see real2dsim_weather.py
  python real2dsim_env.py --obstacles rockfall  synthetic cobbles or rockfall debris, see real2dsim_obstacles.py
  python real2dsim_env.py --sensor vl53   a simulated sensor on the robot (ten of them, see real2dsim_sensors.py)

Another robot: in the Robot panel of the web page press "Save files for MuJoCo", then put the files in this folder. Legs, wheels, your own or one of the ready ones.
On wheels, --speed drives with the sample driver of the page. A ready humanoid brings its trained policy along: --policy walk.onnx --speed 0.5
Wheels take a speed: target speed = 5 * action (rad/s), and their joint angle in OBS is always 0.
The numbers a policy receives are the same here and on the web page (see OBS below), so a network trained here can be dropped on the page.
Ground shape is measured, friction is an estimate: change it with Env(friction=...) and train over a range.
Env(soil="firm") lets feet and wheels sink in. The depth is a level you choose, not something measured on this ground: see class Soil.
reset() sets the robot down as the web page does: tilted along the slope, feet under its weight. env.still is the action that keeps it like that. An action of
zeros is the standing pose for level ground: on a steep slope the robot falls over with it.
Env(sensor="mid360") puts a simulated sensor on the robot, env.sense is its last reading. obs() stays the same with and without one.
Env(weather="storm") rains, freezes and blows: grip, puddles, soft ground and wind, see real2dsim_weather.py. env.now is what the robot meets at the moment.
Env(weather="random:0.7") draws new weather at every reset(), 0 = mild, 1 = extreme. The simulated sensors feel the weather as well.
Env(obstacles="rockfall") scatters synthetic convex rocks along the path (collides in MuJoCo, seen by sensors & height_scan); "random" or {"preset": "rockfall", "seed": 42, "density": 0.7, "scale": 1.2} also works."""
import argparse, itertools, json, os, time
from pathlib import Path

import mujoco
import numpy as np

HERE = Path(__file__).parent
if tuple(map(int, mujoco.__version__.split(".")[:2])) < (4, 2):
    print(f"MuJoCo {mujoco.__version__} pushes flat feet sideways on a ground like this one, and robots that walk on the web page trip here. The page runs 4.2:  pip install -U mujoco")
OBS = "base velocity (3), base turning rate (3), gravity direction (3), command vx vy turn (3), joint angle - standing angle (n), joint speed (n), last action (n)"


class Soil:
    """Ground that gives way under the feet, the same steps as on the web page (lib/soil.js).

    The push of a foot is compared with what the soil carries at that depth, p = k z^n. Harder pushes lower the few cells under the foot, and
    they stay down until reset(). The two levels are fits to plate tests on one dry sand (Terramechanics Reference Data, UW-Madison, CC BY 4.0,
    zenodo.org/records/24634640). They are not mud and were not measured on this ground.
    A flat foot is weighed patch by patch, and so is a wheel, taken as a hard cylinder (Bekker): see real2dsim_soles.py. The plate tests give one k, used here for soles of every size.
    With medium the web page and this file can differ: at 2 of 12 places by 11 and 12 % in depth, most likely because they run different MuJoCo versions."""
    LEVELS = {"firm": (1977225.4, 0.5019), "medium": (1924476.1, 0.6910)}  # k in Pa/m^n, n
    EVERY, TAU, VMAX, VMIN = 2, 0.02, 0.15, 0.02
    shin = None

    @staticmethod
    def split(cell, sole=False):
        """Into how many parts each way a cell of the ground is split, so that the cells are about as small as a foot: 3 for 5 cm, 1 for 2 cm. Soles and wheels are wider and touch many cells at once: 2 for 5 cm."""
        return max(1, int((2 if sole else 3) * cell / 0.05 + 0.5))

    @staticmethod
    def finer(z, r):
        """The same surface on a finer grid: MuJoCo makes two triangles of a cell, split from its lower left to its upper right corner."""
        ny, nx = z.shape
        i, j = np.arange((ny - 1) * r + 1), np.arange((nx - 1) * r + 1)
        c, k = np.minimum(j // r, nx - 2), np.minimum(i // r, ny - 2)
        return Soil.tri(z, k[:, None], c[None], (j / r - c)[None], (i / r - k)[:, None])

    @staticmethod
    def tri(z, i, j, a, b):
        p, s = z[i, j], z[i + 1, j + 1]
        return np.where(a >= b, p + a * (z[i, j + 1] - p) + b * (s - z[i, j + 1]), p + b * (z[i + 1, j] - p) + a * (s - z[i + 1, j]))

    def __init__(self, m, d, feet, level):  # feet: numbers of the sphere geoms, or what soles() of real2dsim_soles.py gives
        self.m, self.d, (self.k, self.n), h = m, d, self.LEVELS[level], m.hfield("ground")
        self.g, self.nr, self.nc, a = m.geom("ground").id, int(h.nrow[0]), int(h.ncol[0]), int(h.adr[0])
        self.data = m.hfield_data[a:a + self.nr * self.nc].reshape(self.nr, self.nc)
        self.source = self.data.copy()
        self.rx, self.ry, self.zs = map(float, h.size[:3])
        self.pos = m.geom_pos[self.g].copy()
        self.dx, self.dy, self.dt = 2 * self.rx / (self.nc - 1), 2 * self.ry / (self.nr - 1), m.opt.timestep * self.EVERY
        self.zz = np.r_[0, np.geomspace(1e-5, 0.2, 400)]
        self.soles = [f for f in feet if hasattr(f, "geoms")]
        self.of = {g: f for f in self.soles for g in f.geoms}
        self.limbs, self.down = None, []  # the rest of the robot, for when it falls. down: the parts that have touched the ground so far
        self.feet = {int(f): float(m.geom_size[f, 0]) for f in feet if not hasattr(f, "geoms")}
        self.cap = {f: np.array([self.unit(r, z) for z in self.zz]) for f, r in self.feet.items()}
        for f in self.feet:
            m.geom_solref[f], m.geom_solimp[f, :3] = (0.008, 1.05), (0.9, 0.9, 0.001)
        self.restore()

    def unit(self, r, z):  # push for k = 1 when the lowest point of the ball is z under the untouched surface
        x = np.linspace(0, np.sqrt(2 * r * z - z * z) if z < r else r, 200)
        y = np.maximum(0, z - (r - np.sqrt(np.maximum(0, r * r - x * x)))) ** self.n * 2 * np.pi * x
        return float(((y[1:] + y[:-1]) / 2 * np.diff(x)).sum())

    def law(self, f, force, i=None, j=None):  # i, j: the cell, for ground that is not the same everywhere (real2dsim_weather.py)
        return float(np.interp(force / self.k, self.cap[f], self.zz))

    def source_z(self, x, y):
        u = min(max((x - self.pos[0] + self.rx) / self.dx, 0), self.nc - 1.001)
        v = min(max((y - self.pos[1] + self.ry) / self.dy, 0), self.nr - 1.001)
        return self.pos[2] + self.zs * float(self.tri(self.source, int(v), int(u), u - int(u), v - int(v)))

    def heights(self, z, x, y):  # of the grid z at many places at once
        u = np.clip((x - self.pos[0] + self.rx) / self.dx, 0, self.nc - 1.001)
        v = np.clip((y - self.pos[1] + self.ry) / self.dy, 0, self.nr - 1.001)
        i, j = v.astype(int), u.astype(int)
        return self.pos[2] + self.zs * self.tri(z, i, j, u - j, v - i)

    def depths(self):
        """How deep every foot or wheel stands in the ground now, in metres."""
        return [self.depth(f) for f in self.feet] + [f.deep for f in self.soles]

    def depth(self, f):
        x, y, z = self.d.geom_xpos[f]
        return self.source_z(x, y) - (z - self.feet[f])

    def step(self):  # after every mj_step
        self.t += 1
        half, both = self.t % self.EVERY > 0, bool(self.soles or self.down)  # both: soles and parts can hop along with the steps of the simulation, so their push is the mean of two steps in a row. A ball is read once
        if half and not both:
            return
        from real2dsim_soles import over as turned, wrap
        d, now, pen = self.d, dict.fromkeys(self.feet, 0.0), dict.fromkeys(self.feet, 0.0)
        if self.limbs is None:
            from real2dsim_soles import parts
            self.limbs = parts(self.m, tuple(self.feet))
        for s in self.soles + self.down:
            s.was, s.now, s.pen = s.now, 0.0, 0.0
        for s in self.soles:
            s.over = turned(s, d)
        for c in range(d.ncon):
            q = d.contact[c]
            f = q.geom2 if q.geom1 == self.g else q.geom1 if q.geom2 == self.g else -1
            if f in now:
                R, a = q.frame, q.efc_address
                if a >= 0:
                    now[f] += abs(R[2] * d.efc_force[a] + (R[5] * d.efc_force[a + 1] + R[8] * d.efc_force[a + 2] if q.dim > 1 else 0))
                pen[f] = max(pen[f], -q.dist * abs(R[2]))
            elif f >= 0:
                s = self.of.get(f)
                if s is None or s.over:
                    if self.shin and self.side(f, q, half):
                        continue
                    s = self.limbs.get(f)
                    if s is None:
                        continue
                    if not any(s is q for q in self.down):
                        if not s.n:
                            wrap(self.m, s)
                        self.down.append(s)
                R, a = q.frame, q.efc_address
                if a >= 0:
                    s.now += abs(R[2] * d.efc_force[a] + (R[5] * d.efc_force[a + 1] + R[8] * d.efc_force[a + 2] if q.dim > 1 else 0))
                s.pen = max(s.pen, -q.dist * abs(R[2]))
        if half:
            return
        self.now = now
        self.sink(now, pen, d.geom_xpos)
        for s in self.soles + self.down:
            if both:
                s.now = (s.now + s.was) / 2
            self.push(s)
            self.tread(s)

    def push(self, s):  # of a sole, a wheel or a part: the middle one of five readings leaves a spike out, their mean leaves out how it hops
        s.hist[self.t // self.EVERY % 5] = s.now
        s.force = min(sorted(s.hist)[2], sum(s.hist) / 5)

    def sink(self, now, pen, at):  # feet pushing with now[f], pen[f] deep in the surface, at at[f]
        for f, r in self.feet.items():
            self.hist[f][self.t // self.EVERY % 3] = now[f]
            force = self.force[f] = sorted(self.hist[f])[1]  # median: a one-step spike must not dig
            x, y, z = at[f].tolist()
            u, v = (x - self.pos[0] + self.rx) / self.dx, (y - self.pos[1] + self.ry) / self.dy
            i, j = int(np.floor(v + 0.5)), int(np.floor(u + 0.5))
            if not (2 <= i < self.nr - 2 and 2 <= j < self.nc - 2) or force <= 1e-3 or now[f] <= 0 or pen[f] <= 0:
                continue
            deep, want = self.source_z(x, y) - (z - r), self.law(f, force, i, j)
            if want > deep:  # never far away from the foot, never stuck behind a stiff contact
                go = min((want - deep) * self.dt / self.TAU, self.VMAX * self.dt, max(0.4 * pen[f], self.VMIN * self.dt))
                self.press(i, j, u, v, z - r + pen[f] - go, r)

    def soil(self, i, j, b):
        """The law under a sole, for the cell in the middle of its load. b: the shorter side of the sole. How k changes with the size of a sole on this sand is not known."""
        return self.k, self.n, 0.2

    def tread(self, f):
        """A flat foot or a wheel that pushes: what do its patches carry where they are, and how much further must they go?"""
        from real2dsim_soles import bearing, face, rim, settle, splat
        if f.force <= 1e-3 or f.now <= 0 or f.pen <= 0:
            f.off += 1
            if f.off > 8:
                f.roll, f.last, f.area = 0.0, None, 0.0
            return
        f.off = 0
        (rim if f.wheel else face)(f, self.d, f.pen)
        f.air = 0.0
        if not f.wheel:
            settle(f, self)
        f.S = self.heights(self.source, f.X, f.Y) - f.Z  # how deep the ground under each patch has been pressed
        top = int(np.argmax(f.S))
        i, j = int(np.floor((f.Y[top] - self.pos[1] + self.ry) / self.dy + 0.5)), int(np.floor((f.X[top] - self.pos[0] + self.rx) / self.dx + 0.5))
        if not (2 <= i < self.nr - 2 and 2 <= j < self.nc - 2):
            return
        law, f.deep = self.soil(i, j, f.b), max(0.0, float(f.S[top]) + f.air)
        k, n, most = law or (0.0, 1.0, 0.0)
        bear = bearing(f, self, k, n)
        if not law or bear(0) >= f.force:
            return
        a, b = 0.0, self.VMAX * self.TAU
        if bear(b) < f.force:
            a = b
        else:
            for _ in range(18):
                w = (a + b) / 2
                a, b = (w, b) if bear(w) < f.force else (a, w)
        go = min(a * self.dt / self.TAU, self.VMAX * self.dt, max(0.4 * f.pen, self.VMIN * self.dt), most - float(f.S[top]) - f.air)
        packed = f.wheel and a > most - float(f.S[top])
        if go > 0 or packed:
            splat(f, self, max(0.0, go), top, most if packed else None)

    def press(self, i, j, u, v, base, r):
        reach = 1.42 * max(self.dx, self.dy)  # a facet between two cells must not cut into the foot
        ri, rj = int(r / self.dy) + 3, int(r / self.dx) + 3
        a, b = np.arange(max(0, i - ri), min(self.nr, i + ri + 1)), np.arange(max(0, j - rj), min(self.nc, j + rj + 1))
        s = np.hypot((a[:, None] - v) * self.dy, (b[None] - u) * self.dx)
        e = np.clip((base + r - np.sqrt(np.maximum(0, r * r - np.maximum(0, s - reach) ** 2)) - self.pos[2]) / self.zs, 0, 1)
        q = self.data[a[0]:a[-1] + 1, b[0]:b[-1] + 1]
        q[:] = np.where(s < r + reach, np.minimum(q, e), q)

    def restore(self):
        self.data[:] = self.source
        self.t, self.hist, self.force = 0, {f: [0.0] * 3 for f in self.feet}, dict.fromkeys(self.feet, 0.0)
        for f in self.soles:
            f.hist, f.force, f.now, f.pen, f.deep, f.roll, f.area, f.last, f.off = [0.0] * 5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, None, 0
        for f in self.down:
            f.hist, f.force, f.now, f.pen, f.deep, f.area, f.off = [0.0] * 5, 0.0, 0.0, 0.0, 0.0, 0.0, 0
        self.down = []


class Driver:
    """Sample driver for a robot on wheels, the one of the web page (lib/drive.js), here 50 times a second. act = Driver(env); env.step(act())"""

    def __init__(self, env):
        self.env, R = env, env.robot
        names = [j["name"] for j in R["joints"]]
        self.w = [dict(w, i=names.index(w["joint"]), s=names.index(w["steer"]) if "steer" in w else None) for w in R["wheels"] if not w.get("idle")]
        plain = [w for w in self.w if w["s"] is None] or self.w
        self.xc = np.mean([w["at"][0] for w in plain])
        steer = [w for w in self.w if w["s"] is not None]
        dx, dy = max(abs(w["at"][0] - self.xc) for w in self.w), max(abs(w["at"][1]) for w in self.w)
        self.skid = 1 if steer else 1 + (dx / dy) ** 2  # wheels that slide sideways need this much more speed
        J = R["joints"]
        self.bend = min((np.tan(min(1.2, J[w["s"]]["hi"], -J[w["s"]]["lo"])) / max(0.05, abs(w["at"][0] - self.xc)) for w in steer), default=np.inf)
        self.v = self.r = self.ev = self.er = 0.0
        self.hold = None

    def __call__(self, o=None):
        env, dt = self.env, 1 / self.env.RATE
        ask, top, clip = env.command, env.robot["top"][0], lambda v, a: max(-a, min(a, v))
        on = abs(ask[0]) > 0.02 or abs(ask[2]) > 0.02
        self.v += clip((ask[0] if on else 0) - self.v, 1.5 * dt)
        self.r += clip((ask[2] if on else 0) - self.r, 4 * dt)
        r = clip(self.r, abs(self.v) * self.bend) if np.isfinite(self.bend) else self.r
        out, q = env.stand.copy(), env.d.qpos[7:7 + env.n]
        if not on and not self.v and not self.r:  # parked: the wheels turn back to where they stopped
            self.hold = q.copy() if self.hold is None else self.hold
            self.ev = self.er = 0.0
            for w in self.w:
                out[w["i"]] = clip(-6 * (q[w["i"]] - self.hold[w["i"]]), 2)
        else:
            v, w, _ = env.feel()
            self.hold = None
            self.ev = clip(self.ev + 1.5 * dt * (self.v - v[0]), 0.4 * top)
            self.er = clip(self.er + 3 * dt * (r - w[2]), 2.5)
            go, turn = self.v + self.ev, self.skid * r + (0 if np.isfinite(self.bend) else self.er)
            for w in self.w:
                x, y = go - turn * w["at"][1], turn * (w["at"][0] - self.xc)
                if w["s"] is not None:
                    a = np.arctan(y / x) if abs(x) > 1e-3 else 0.0
                    out[w["s"]] = clip(a * w["side"], 1.2)
                    x = x * np.cos(a) + y * np.sin(a)
                out[w["i"]] = w["dir"] * clip(x, 1.6 * top) / w["r"]
        return (out - env.stand) / env.scale


def runner():
    """onnxruntime, or one line that says how to get it."""
    try:
        import onnxruntime
        return onnxruntime
    except ModuleNotFoundError:
        raise SystemExit("A policy file (.onnx) needs one more package:  pip install onnxruntime") from None


class Ready:
    """The trained policy that came with a ready robot: robot.json says how it was trained. act = Ready(env, "walk.onnx"); env.step(act(env.obs()))
    noise, noise_levels, noise_seed: errors on what it is told, as in real2dsim_policy.py. The levels are yours to give"""

    def __init__(self, env, file, noise=0.0, noise_levels=None, noise_seed=1):
        ort = runner()
        self.env, self.p, self.phase = env, env.robot["policy"], np.array([0, np.pi])
        self.net = ort.InferenceSession(str(file), providers=["CPUExecutionProvider"])
        env.scale[:] = self.p["action_scale"]
        self.mute = [i for i, j in enumerate(env.robot["joints"]) if j["name"] in self.p.get("still", [])]
        self.noise = None
        if noise:
            from real2dsim_policy import Noise
            if not noise_levels:
                raise ValueError('the makers of this policy do not say how much noise they trained with. Give noise_levels, for example {"joint_pos": 0.01, "joint_vel": 1.5}')
            self.parts = [("base_lin_vel", 3), ("base_ang_vel", 3), ("projected_gravity", 3), ("command", 3), ("joint_pos", env.n), ("joint_vel", env.n)]
            self.noise = Noise(Noise.own([k for k, _ in self.parts], noise_levels), noise, noise_seed)

    def __call__(self, o):
        o, n, p = o.copy(), self.env.n, self.p
        o[:3] += np.cross(o[3:6], p.get("imu", [0, 0, 0]))  # the speed where the makers put the sensor
        for i in self.mute:
            o[12 + i] = o[12 + n + i] = 0
        if self.noise:
            at = 0
            for j, (_, k) in enumerate(self.parts):
                e = self.noise.draw(j, k)
                if e is not None:
                    o[at:at + k] += e
                at += k
        beat = np.full(2, np.pi) if p.get("rest") and np.linalg.norm(o[9:12]) < 0.01 else self.phase
        self.phase = (self.phase + 2 * np.pi * p["beat_hz"] / self.env.RATE + np.pi) % (2 * np.pi) - np.pi
        return self.net.run(None, {self.net.get_inputs()[0].name: np.r_[o, np.cos(beat), np.sin(beat)].astype(np.float32)[None]})[0][0]


class Env:
    RATE = 50            # policy steps per second
    ACTION_SCALE = 0.25  # target angle = standing angle + 0.25 * action
    WHEEL_SCALE = 5.0    # target speed of a wheel = 5 * action, rad/s
    COUNT = itertools.count()

    def __init__(self, folder=HERE, friction=None, seed=0, soil=None, sensor=None, weather=None, surface=None, obstacles=None):
        self.folder = folder = Path(folder)
        self.id, self.made, self.stamp = next(Env.COUNT), [], 0
        if weather is not None and (soil is not None or friction is not None):
            raise ValueError("weather brings its own grip and its own soft ground: leave friction and soil out (weather has grip from 0 to 1)")
        self.rng, self.wet, self.level = np.random.default_rng(seed), None, None
        self.obs_level, self.obstacles, self.obstacle_cfg = None, [], None
        self.brain, self.delay, self.k, self.late = None, 0.0, 0, []  # delay: seconds from the command to the motor
        self._init_args = (friction, soil, surface)
        if weather is not None:
            from real2dsim_weather import level_of, random_weather
            self.level = level_of(weather)
            weather = weather if self.level is None else random_weather(self.level, self.rng)
        if obstacles is not None:
            from real2dsim_obstacles import level_of as obs_level_of, random_obstacles
            self.obs_level = obs_level_of(obstacles)
            obstacles = obstacles if self.obs_level is None else random_obstacles(self.obs_level, self.rng)
        self.build(friction, seed, soil, sensor, weather, surface, obstacles)

    def build(self, friction, seed, soil, sensor, weather, surface, obstacles=None):
        folder, self.building = self.folder, True
        self.sensor = self.sense = self.weather = None
        self.hard = False  # True: asked to give way, but nothing was found that this robot stands on
        self.obstacles, self.obstacle_cfg = [], None
        self.robot = json.loads((folder / "robot.json").read_text(encoding="utf-8"))
        self.ground = json.loads((folder / "ground.json").read_text(encoding="utf-8"))
        scene = folder / "scene.xml"
        if self.ground["cell"] < 0.04 <= self.robot.get("cell", 0.05) and self.robot.get("kind") == "biped":
            import warnings
            warnings.warn("robot.xml was saved for ground with cells of 5 cm, and this ground has smaller ones. MuJoCo then carries a flat sole by one end only. Open this ground on the page and save the robot again in the Robot panel.")
        if soil is not None:  # the measured surface, cells split so that a footprint is as wide as the foot
            if soil not in Soil.LEVELS:
                raise ValueError(f"soil must be one of {list(Soil.LEVELS)} or None")
            raw = (folder / "ground.hf").read_bytes()
            ny, nx = np.frombuffer(raw, "<i4", 2)
            fine = Soil.finer(np.frombuffer(raw, "<f4", offset=8).reshape(ny, nx).astype(float), Soil.split(self.ground["cell"], not self.ball_feet()) if self.gives() else 1)
            hf, scene = self.mine("ground_fine.hf"), self.mine("scene_soft.xml")
            hf.write_bytes(np.array(fine.shape, "<i4").tobytes() + fine.astype("<f4").tobytes())
            scene.write_text(self.cut((folder / "scene.xml").read_text(encoding="utf-8")).replace('file="ground.hf"', f'file="{hf.name}"'), encoding="utf-8")
        elif weather is not None:
            scene = self.cover(weather, surface)
        if obstacles is not None:
            scene = self.place_rocks(scene, obstacles, friction)
        try:
            self.m = mujoco.MjModel.from_xml_path(str(scene))
        finally:
            while self.made:
                try:
                    self.made.pop().unlink(missing_ok=True)
                except OSError:
                    pass  # a file that something else holds open only stays behind
        self.d = mujoco.MjData(self.m)
        self.trial = mujoco.MjData(self.m)  # to try poses on
        self.legs = []  # last body, the foot on it, joints from the hip down
        for f in self.robot.get("feet", []):
            b = c = int(self.m.joint(f["joint"]).bodyid[0])
            js = []
            while c:
                js = [j for j in range(self.m.body_jntadr[c], self.m.body_jntadr[c] + self.m.body_jntnum[c]) if self.m.jnt_type[j] != mujoco.mjtJoint.mjJNT_FREE] + js
                c = int(self.m.body_parentid[c])
            self.legs.append((b, np.array(f["at"], float), js))
        self.stand = np.array([j["stand"] for j in self.robot["joints"]])
        self.n = len(self.stand)
        self.wheel = np.array(["drive" in j for j in self.robot["joints"]])
        self.scale = np.where(self.wheel, self.WHEEL_SCALE, self.ACTION_SCALE)
        self.walk = np.array(self.ground["walk"])  # time, x, y, z of the camera of the real ANYmal
        h = self.m.hfield("ground")
        nr, nc, a = int(h.nrow[0]), int(h.ncol[0]), int(h.adr[0])
        self.z = self.m.hfield_data[a:a + nr * nc].reshape(nr, nc) * h.size[2] + self.m.geom("ground").pos[2]
        if nr > self.ground["ny"]:
            r = (nr - 1) // (self.ground["ny"] - 1)
            self.z = self.z[::r, ::r].copy()  # height() keeps answering with the measured ground
        self.soil = None
        self.sub = round(1 / self.RATE / self.m.opt.timestep)
        if self.brain:  # another policy brings its own rate, pose and motors
            self.brain.fit()
        # MuJoCo takes the larger friction of the two things that touch, so the robot must not bring a higher one than the ground
        self.m.geom_friction[:, 0] = self.m.geom("ground").friction[0] if friction is None else friction
        self.reset()
        if soil is not None:
            on = self.stands_on()
            self.soil = Soil(self.m, self.d, on, soil) if on else None
            self.reset()
        if weather is not None:
            from real2dsim_weather import Weather, soft_ground
            from real2dsim_soles import rubber
            on = self.stands_on() if self.sinks() else []
            if on:
                self.soil = soft_ground(Soil)(self.m, self.d, on, self.wet)
            b = self.robot.get("base", [0.2, 0.1])
            self.weather = Weather(self.m, self.d, self.wet, self.z, self.robot.get("trunk") or [[-b[0], -b[1], -0.05], [b[0], b[1], 0.05]], self.robot["leg"], self.robot.get("kind", "quad"), self.soil, rubber(self.m, self.d, self.robot))
            self.reset()
        if sensor is not None:
            from real2dsim_sensors import Sensor
            self.sensor = Sensor(self, sensor, seed=seed)
            self.sense = self.sensor.due()
        self.building = False

    def cover(self, weather, surface=None):
        """The scene as this weather leaves it: snow or frozen puddles on top, cells split where feet sink in."""
        import re
        from real2dsim_weather import Wet, pick, surface_of
        folder, g = self.folder, self.ground
        raw, text = (folder / "ground.hf").read_bytes(), (folder / "scene.xml").read_text(encoding="utf-8")
        z = np.frombuffer(raw, "<f4", offset=8).reshape(g["ny"], g["nx"]).astype(float)
        if self.wet is None:
            bits, num = folder / "ground_seen.bits", lambda q: [float(v) for v in q.split()]
            seen = np.unpackbits(np.frombuffer(bits.read_bytes(), "u1"), bitorder="little")[:z.size].reshape(z.shape) if bits.exists() else np.ones(z.shape)
            boxes = [[*p[:2], *h[:2], p[2] - h[2], p[2] + h[2], num(t)[2] if t else 0] for h, p, t in ((num(a), num(b), c) for a, b, c in re.findall(r'type="box" size="([^"]+)" pos="([^"]+)"(?: euler="([^"]+)")?', text))]
            self.wet = Wet(z, seen, surface_of(folder, z.shape, surface), g["cell"], g["x0"], g["y0"], boxes, folder / "weather_basin.npz")
        self.wet.set(pick(weather))
        z = z + self.wet.raise_
        if self.sinks():
            z, text = Soil.finer(z, Soil.split(g["cell"], not self.ball_feet())), self.cut(text)
        lo, hi = float(z.min()), float(z.max())
        hf, last = self.mine("ground_weather.hf"), self.stamp
        hf.write_bytes(np.array(z.shape, "<i4").tobytes() + z.astype("<f4").tobytes())
        if hf.stat().st_mtime < last + 2:  # MuJoCo remembers files by their name and the second they were written: without this, weather that changes twice in a second stands on the surface of the one before
            os.utime(hf, (last + 2, last + 2))
        self.stamp = hf.stat().st_mtime
        text = re.sub(r'file="ground.hf" size="(\S+) (\S+) \S+ ', lambda q: f'file="{hf.name}" size="{q[1]} {q[2]} {max(hi - lo, 0.001):.4f} ', text)
        text = re.sub(r'(name="ground" type="hfield" hfield="ground" pos="\S+ \S+ )[^"]+', lambda q: f"{q[1]}{lo:.4f}", text)
        out = self.mine("scene_weather.xml")
        out.write_text(text, encoding="utf-8")
        return out

    def mine(self, name):
        """A file of this Env alone, gone once it is loaded: programs that train side by side in one folder must not read each other's ground."""
        f = self.folder / f"{Path(name).stem}_{os.getpid()}_{self.id}{Path(name).suffix}"
        self.made.append(f)
        return f

    def place_rocks(self, scene, obstacles, friction=None):
        """Scatter synthetic convex rocks onto the measured ground and inject them into a scene XML copy."""
        import re
        from real2dsim_obstacles import normalize_obstacles, place_obstacles, inject_xml
        folder, g = self.folder, self.ground
        cfg = normalize_obstacles(obstacles)
        self.obstacle_cfg = cfg
        if cfg["preset"] == "none":
            self.obstacles = []
            return scene
        raw = (folder / "ground.hf").read_bytes()
        z = np.frombuffer(raw, "<f4", offset=8).reshape(g["ny"], g["nx"]).astype(float)
        bits = folder / "ground_seen.bits"
        seen = np.unpackbits(np.frombuffer(bits.read_bytes(), "u1"), bitorder="little")[:z.size].reshape(z.shape) if bits.exists() else np.ones(z.shape, dtype=np.uint8)
        base_text = (folder / "scene.xml").read_text(encoding="utf-8")
        num = lambda q: [float(v) for v in q.split()]
        boxes = [[*p[:2], *h[:2], p[2] - h[2], p[2] + h[2], num(t)[2] if t else 0.0] for h, p, t in ((num(a), num(b), c) for a, b, c in re.findall(r'type="box" size="([^"]+)" pos="([^"]+)"(?: euler="([^"]+)")?', base_text))]
        self.obstacles = place_obstacles(g, z, seen, cfg, boxes=boxes)
        if not self.obstacles:
            return scene
        mu = 0.8 if friction is None else float(friction)
        out = self.mine("scene_obstacles.xml")
        out.write_text(inject_xml(Path(scene).read_text(encoding="utf-8"), self.obstacles, mu=mu), encoding="utf-8")
        return out

    def sinks(self):
        """Do the feet of this robot sink in with the weather now?"""
        return bool(self.wet.soft) and self.gives()

    def ball_feet(self):
        """Four legs that end in balls? Everything else stands on soles or wheels."""
        return self.robot.get("kind", "quad") == "quad" and not any(f.get("flat") for f in self.robot.get("feet", []))

    def gives(self):
        """Can the ground give way under this robot? Not when an older robot.json does not say what it stands on, and not when nothing solid was found there."""
        R = self.robot
        if self.hard or not (R.get("feet") or R.get("wheels")):
            return False
        if self.ball_feet() or "wheels" in R or min(self.ground["cell"], R.get("cell", 0.05)) < 0.04 or (self.folder / "robot_soft.xml").exists():
            return True
        import warnings
        warnings.warn('the ground stays hard under this robot: robot_soft.xml is missing. Save the robot again in the Robot panel of the web page ("Save files for MuJoCo")')
        self.hard = True
        return False

    def cut(self, text):
        """The scene for cells under 4 cm: flat soles in pieces, or MuJoCo carries them by one end only."""
        if self.ball_feet() or "wheels" in self.robot:
            return text
        if self.robot.get("cell", 0.05) >= 0.04 and (self.folder / "robot_soft.xml").exists():
            text = text.replace('file="robot.xml"', 'file="robot_soft.xml"')
        return text if "multiccd" in text else text.replace('integrator="implicitfast"/>', 'integrator="implicitfast"><flag multiccd="disable"/></option>')

    def stands_on(self):
        """The balls, soles or wheels under this robot for class Soil. [] when nothing solid is there: the ground then stays hard, and env.hard says so."""
        if self.ball_feet():
            return self.foot_balls()
        from real2dsim_soles import soles
        out = soles(self.m, self.d, self.robot) if self.gives() else []
        if not out and not self.hard:
            import warnings
            warnings.warn("nothing solid was found where this robot touches the ground, so the ground stays hard under it. Add a collision shape to its feet or wheels in the URDF.")
            self.hard = True
        return out

    def foot_balls(self):
        """The ball at the end of every leg: the sphere of the model nearest to the foot named in robot.json."""
        m, d, out = self.m, self.d, []
        if "feet" not in self.robot:
            raise ValueError('robot.json has no feet. Save the robot again in the Robot panel of the web page ("Save files for MuJoCo")')
        balls = [i for i in range(m.ngeom) if m.geom_type[i] == mujoco.mjtGeom.mjGEOM_SPHERE and m.geom_contype[i]]
        for f in self.robot["feet"]:
            b = m.joint(f["joint"]).bodyid[0]
            p = d.xpos[b] + d.xmat[b].reshape(3, 3) @ np.array(f["at"])
            out.append(min(balls, key=lambda i: np.linalg.norm(d.geom_xpos[i] - p)))
        return out

    @property
    def now(self):
        """The weather at the robot: grip, surface, water, wind, push of the wind. None without a weather. Not part of obs(): a real robot does not know these either."""
        return self.weather.now() if self.weather else None

    def height(self, x, y):
        g = self.ground
        u = np.clip((x - g["x0"]) / g["cell"] - 0.5, 0, g["nx"] - 1.001)
        v = np.clip((y - g["y0"]) / g["cell"] - 0.5, 0, g["ny"] - 1.001)
        i, j = int(u), int(v)
        a, b, z = u - i, v - j, self.z
        return (z[j, i] * (1 - a) + z[j, i + 1] * a) * (1 - b) + (z[j + 1, i] * (1 - a) + z[j + 1, i + 1] * a) * b

    def surface_height(self, x, y):
        h = self.height(x, y)
        if not self.obstacles:
            return h
        from real2dsim_obstacles import obstacle_height
        return obstacle_height(self.obstacles, x, y, h)

    def reset(self, x=None, y=None, yaw=None, random=False, weather=None, obstacles=None):
        """Set the robot down at the start of the real ANYmal's walk, or at a random place along it: tilted along the slope, feet under its weight.
        weather: other weather from now on, for an Env that was made with one. With "random:0.7" every reset() draws a new one. Snow, frost and thaw change the shape of the ground: env.m and env.d are then new.
        obstacles: new synthetic obstacle config, or automatically redrawn when Env was created with obstacles="random"."""
        need_rebuild, next_weather, next_obs = False, None, self.obstacle_cfg
        if (obstacles is not None or self.obs_level is not None) and not self.building:
            from real2dsim_obstacles import level_of as obs_level_of, random_obstacles, normalize_obstacles
            if obstacles is not None:
                self.obs_level = obs_level_of(obstacles)
            next_obs = random_obstacles(self.obs_level, self.rng) if self.obs_level is not None else normalize_obstacles(obstacles)
            need_rebuild = True
        if (weather is not None or self.level is not None) and not self.building:
            from real2dsim_weather import level_of, pick, random_weather
            if weather is not None:
                self.level = level_of(weather)
            next_weather = weather if self.level is None else random_weather(self.level, self.rng)
            if self.weather is None:
                raise ValueError('make the Env with a weather first: Env(weather="clear")')
            if not need_rebuild:
                was, soft = self.wet.raise_, self.soil is not None
                self.wet.set(pick(next_weather))
                if self.sinks() != soft or not np.array_equal(self.wet.raise_, was):
                    need_rebuild = True
                else:
                    self.weather.set()
        if need_rebuild and not self.building:
            fr, sl, sf = self._init_args
            cur_w = next_weather if next_weather is not None else (self.wet.w if self.weather else None)
            self.build(fr, int(self.rng.integers(2**31)), sl, self.sensor and self.sensor.id, cur_w, sf, next_obs)
            return self.obs()
        w = self.walk
        k = int(self.rng.integers(0, len(w) - 10)) if random else 0
        x, y = (w[k, 1] if x is None else x), (w[k, 2] if y is None else y)
        if yaw is None:  # along the real walk at the nearest place, over the next half metre, at the end over the last one
            k = int(np.argmin(np.hypot(w[:, 1] - x, w[:, 2] - y)))
            far = np.nonzero(np.hypot(w[k:, 1] - w[k, 1], w[k:, 2] - w[k, 2]) >= 0.5)[0]
            back = np.nonzero(np.hypot(w[:k + 1, 1] - w[-1, 1], w[:k + 1, 2] - w[-1, 2]) >= 0.5)[0]
            a, b = (k, k + far[0]) if len(far) else (back[-1] if len(back) else 0, len(w) - 1)
            yaw = np.arctan2(w[b, 2] - w[a, 2], w[b, 1] - w[a, 1])
        if self.soil:
            self.soil.restore()
        mujoco.mj_resetData(self.m, self.d)
        c, s, b = np.cos(yaw), np.sin(yaw), self.robot.get("base")
        r, ry = (b[0], b[1] / 0.6) if b else (self.robot["leg"],) * 2
        at = lambda u, v: self.height(x + u * c - v * s, y + u * s + v * c)
        ats = lambda u, v: self.surface_height(x + u * c - v * s, y + u * s + v * c)
        up, side = (at(r, 0) - at(-r, 0)) / (2 * r), (at(0, 0.6 * ry) - at(0, -0.6 * ry)) / (1.2 * ry)  # how steep, forwards and to the left
        if self.robot.get("kind") == "biped":
            up = side = 0.0  # a humanoid stands upright on a slope
        hi = max(ats(u * r, v * ry) - up * u * r - side * v * ry for u in np.arange(-6, 7) / 5 for v in np.arange(-4, 5) / 5)
        turn = np.zeros(4)
        mujoco.mju_euler2Quat(turn, np.array([yaw, -np.arctan(up), np.arctan(side)]), "zyx")
        pose = self.under(turn)
        self.d.qpos[:7] = [x, y, hi + self.robot["height"] * 1.02 + 0.005, *turn]
        self.d.qpos[7:7 + self.n] = pose
        self.d.ctrl[:] = pose
        self.still = (pose - self.stand) / self.scale  # the action that keeps this pose
        mujoco.mj_forward(self.m, self.d)
        if self.weather:
            self.weather.restart()
        self.last, self.command, self.k, self.late = np.zeros(self.n), np.zeros(3), 0, []
        if self.brain:
            self.brain.reset()
        if self.sensor:
            self.sensor.restart()
            self.sense = self.sensor.due()
        return self.obs()

    def under(self, turn):
        """Joint angles that put the feet under the weight of a body turned like this. Only for robots with four legs, the others keep the standing pose."""
        if self.robot.get("kind") != "quad" or "feet" not in self.robot:
            return self.stand.copy()
        m, d, T = self.m, self.trial, np.zeros(9)
        mujoco.mju_quat2Mat(T, turn)
        g = T.reshape(3, 3).T @ np.array([0, 0, -1.0])
        shift = np.r_[g[:2] / max(0.3, -g[2]) * self.robot["height"], 0]
        d.qpos[:7], d.qpos[7:7 + self.n] = [0, 0, 0, 1, 0, 0, 0], self.stand
        reach, J, want = 1e-4 * self.robot["leg"] ** 2 + 1e-7, np.zeros((3, m.nv)), None
        for _ in range(12):  # damped least squares, all legs at once
            mujoco.mj_kinematics(m, d)
            mujoco.mj_comPos(m, d)
            p = [d.xpos[b] + d.xmat[b].reshape(3, 3) @ f for b, f, _ in self.legs]
            want = want or [q + shift for q in p]
            miss = [w - q for w, q in zip(want, p)]
            if max(np.linalg.norm(e) for e in miss) < 1e-4:
                break
            for (b, _, js), q, e in zip(self.legs, p, miss):
                mujoco.mj_jac(m, d, J, None, q, b)
                A, k = J[:, m.jnt_dofadr[js]], m.jnt_qposadr[js]
                go = np.clip(A.T @ np.linalg.solve(A @ A.T + reach * np.eye(3), e), -0.4, 0.4)
                free = m.jnt_limited[js] == 0
                d.qpos[k] = np.where(free, d.qpos[k] + go, np.clip(d.qpos[k] + go, m.jnt_range[js, 0], m.jnt_range[js, 1]))
        return d.qpos[7:7 + self.n].copy()

    def feel(self):
        T = np.zeros(9)
        mujoco.mju_quat2Mat(T, self.d.qpos[3:7])
        T = T.reshape(3, 3).T
        return T @ self.d.qvel[:3], self.d.qvel[3:6].copy(), T @ np.array([0, 0, -1.0])

    def obs(self):
        v, w, g = self.feel()
        n = self.n
        return np.r_[v, w, g, self.command, np.where(self.wheel, 0, self.d.qpos[7:7 + n] - self.stand), self.d.qvel[6:6 + n], self.last].astype(np.float32)

    def step(self, action):
        """One 20 ms step: obs, reward, done. The reward is only an example: follow the command, stay upright, spend little."""
        self.last = np.asarray(action, float).copy()
        self.late.append((self.k + round(self.delay / self.m.opt.timestep), self.stand + self.scale * self.last))
        for _ in range(self.sub):
            while self.late and self.late[0][0] <= self.k:
                self.d.ctrl[:] = self.late.pop(0)[1]
            self.k += 1
            mujoco.mj_step(self.m, self.d)
            if self.soil:
                self.soil.step()
            if self.weather:
                self.weather.step()
            if self.sensor:  # at its own rate; between two readings the last one stays
                self.sense = self.sensor.due() or self.sense
        v, w, g = self.feel()
        x, y, z = self.d.qpos[:3]
        h, leg = self.robot["height"], self.robot.get("leg", 0)
        low = -0.1 if self.robot.get("kind") == "wheels" else 0.3 * h if h > 0.3 * leg else h - 0.7 * leg  # some robot files put the zero point of the body at the soles
        done = bool(not np.isfinite(z) or g[2] > -0.5 or z - self.surface_height(x, y) < low)
        r = np.exp(-np.sum((self.command[:2] - v[:2]) ** 2) / 0.25) + 0.5 * np.exp(-(self.command[2] - w[2]) ** 2 / 0.25)
        r -= 0.5 * np.sum(g[:2] ** 2) + 1e-4 * np.sum(self.d.actuator_force ** 2) / self.robot["mass"] + (2 if done else 0)
        return self.obs(), float(r), done


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--policy")
    p.add_argument("--settings", help="policy.json, saved on the web page: how the policy was trained")
    p.add_argument("--speed", type=float, help="forward speed for a policy (0.4 when not given), or for the sample driver of a robot on wheels")
    p.add_argument("--seconds", type=float, default=5)
    p.add_argument("--soil", choices=list(Soil.LEVELS), help="let the feet sink in (a level you choose, not a measurement)")
    p.add_argument("--sensor", help="mid360 l2 xt32 vlp16 a1 d435i vl53 luna sr04 mpu")
    p.add_argument("--weather", help="a name from weather_table.json (clear to extreme), or random:0.7 (0 mild, 1 severe)")
    p.add_argument("--obstacles", help="synthetic rock obstacles: cobbles, rockfall, random, or random:0.7 (off by default)")
    p.add_argument("--surface", help="what the whole ground is made of, when the package has no ground_surface.gz: gravel, grass, mud, asphalt ...")
    p.add_argument("--noise", type=float, default=0, help="errors on what the policy is told: 1 = as strong as in training, 0 = none")
    p.add_argument("--noise-levels", help="your own levels, plus or minus: joint_pos=0.01,joint_vel=1.5,base_ang_vel=0.2,projected_gravity=0.05")
    p.add_argument("--noise-seed", type=int, default=1, help="another number, other errors")
    p.add_argument("--view", action="store_true")
    a = p.parse_args()
    for f in (a.policy, a.settings):
        if f and not Path(f).is_file():
            p.error(f"there is no file {f}")
    told, ASK = {}, "the files of this policy do not say how much noise it was trained with. Give --noise-levels joint_pos=0.01,joint_vel=1.5,base_ang_vel=0.2,projected_gravity=0.05"
    if a.noise:
        if not a.policy:
            p.error("--noise is for a trained policy: give --policy as well")
        try:
            told = {"noise": a.noise, "noise_seed": a.noise_seed, "noise_levels": {k.strip(): float(v) for k, v in (q.split("=") for q in a.noise_levels.split(","))} if a.noise_levels else None}
        except ValueError:
            p.error("--noise-levels looks like joint_pos=0.01,joint_vel=1.5")
    env = Env(soil=a.soil, sensor=a.sensor, weather=a.weather, surface=a.surface, obstacles=a.obstacles)
    print(env.ground["name"], "|", env.robot["robot"], "|", env.n, "joints |", OBS)
    act = lambda o: env.still
    if env.robot.get("kind") == "wheels" and a.speed is not None:
        env.command[0], act = a.speed, Driver(env)
    if a.policy and a.settings:
        from real2dsim_policy import Policy
        try:
            act = Policy(env, a.policy, a.settings, **told)
        except ValueError as e:
            if told:
                p.error(ASK if a.noise_levels is None else str(e).replace("noise_levels", "--noise-levels"))
            raise
        env.reset()
        env.command[0] = 0.4 if a.speed is None else a.speed
    elif a.policy and Path(a.policy).name == env.robot.get("policy", {}).get("file"):
        env.command[0] = 0.4 if a.speed is None else a.speed
        try:
            act = Ready(env, a.policy, **told)
        except ValueError as e:
            if told:
                p.error(ASK if a.noise_levels is None else str(e).replace("noise_levels", "--noise-levels"))
            raise
    elif a.policy:
        if told:
            p.error("--noise needs --settings policy.json, which says what the numbers of the input mean")
        ort = runner()
        s = ort.InferenceSession(a.policy)
        i = s.get_inputs()[0]
        size, have = i.shape[-1], len(env.obs())
        if isinstance(size, int) and size not in (have, have - 3):
            p.error(f"this policy takes {size} numbers, the kit gives {have} or {have - 3}. Open it on the web page, save policy.json and add --settings policy.json")
        env.command[0] = 0.4 if a.speed is None else a.speed
        act = lambda o: s.run(None, {i.name: (o if i.shape[-1] == len(o) else o[3:])[None]})[0][0]

    def loop(tick):
        o = env.obs()
        for k in range(int(a.seconds * env.RATE)):
            t = time.time()
            o, r, done = env.step(act(o))
            if k % 50 == 49:
                print(f"{(k + 1) / env.RATE:.0f} s  speed {o[0]:+.2f} m/s  upright {-o[8]:.2f}  reward {r:.2f}" + (f"  {env.sensor.tell(env.sense)}" if env.sensor else ""))
            if done:
                return print("fell")
            if not tick(t):
                return

    if a.view:
        import mujoco.viewer
        with mujoco.viewer.launch_passive(env.m, env.d) as v:
            def tick(t):
                v.sync()
                time.sleep(max(0, 1 / env.RATE - (time.time() - t)))
                return v.is_running()
            loop(tick)
    else:
        loop(lambda t: True)


if __name__ == "__main__":
    main()
