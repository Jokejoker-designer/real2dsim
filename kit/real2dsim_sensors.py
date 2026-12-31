# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Ten sensors you can buy, simulated on a real2Dsim ground: the same rays, limits and noise as on the web page.   Needs only mujoco and numpy, numba makes it fast.

  env = Env(sensor="vl53")                      one sensor, read by itself at its own rate while env.step() runs
  env.step(action);  env.sense["zones"]         the last reading, also there right after reset()

  near = Sensor(env, "vl53", pitch=50)          or place your own, as many as you like, and read them when you like
                                                (env.sensor = near makes env.step() read it)
  tail = Sensor(env, "luna", yaw=180, at=(-0.3, 0, 0))
  near.read()["zones"], tail.read()["distance"]

  python real2dsim_sensors.py                   list them

What a reading holds (0 always means: no answer):
  mid360 l2 xt32 vlp16 a1    points    n x 3, metres in the robot's axes: x forward, y left, z up
  d435i                      depth     240 x 424, metres straight ahead of the camera, row 0 on top
  vl53                       zones     64 distances, row by row from the upper left
  luna sr04                  distance  one number
  mpu                        acc, gyro m/s2 and rad/s in the robot's axes

A policy does not get these numbers by itself: env.obs() stays as it was. To train with them, join them yourself:
  x = np.r_[env.obs(), env.sense["zones"]]

What the rays can hit: the measured ground, the lidar points of the things around it, the objects set down on a map of your own (objects.xml, by their real
shape), and the robot's own collision shapes. Each lidar point stops
as many rays as the real lidar's rays were stopped there. The solid blocks of the physics are not seen, and footprints in soft ground are not seen.
With Env(weather=...) the sensors feel it too: rain, snow and fog dim the beam, drops and flakes give false echoes close by, wet ground seen at a flat angle
sends little back, snow hides the ground, the depth camera loses pixels, and sound is slower in the cold. weather_table.json, "sight", holds the numbers.
Not simulated: how much light a surface sends back, glass, the mirror image in a puddle, drops on the sensor's own window, sun, people, the smear of a scan taken while moving.
pip install numba makes the readings 10 to 60 times faster, with the same answers. On a computer with 16 cores the slowest lidar then takes 40 ms a reading, the
small sensors less than one. Without numba they take up to 1.2 s and about 10 ms. env.step() waits for them.
SENSORS.txt says where every number comes from, what had to be guessed, and how close this ground comes to the real lidar."""
import gzip
import os
import struct
import warnings
from concurrent.futures import ThreadPoolExecutor

import mujoco
import numpy as np

try:
    import real2dsim_fast as fast  # compiled rays, much faster, when numba is installed
except Exception:  # no numba, or one that does not work here: numpy does it, slower, with the same answers
    fast = None

NONE, GROUND, OBJECT, POINT, ROBOT, DROP = 0, 1, 2, 3, 4, 5  # what a ray hit, the same numbers as on the web page
FAR, RAD, TAU = 1e9, np.pi / 180, 2 * np.pi


# ---------- rays

def safe(v):  # a direction of exactly 0 must not divide by zero
    return np.where(v == 0, 1e-300, v)


class Field:
    """The measured ground: two triangles per cell, as MuJoCo makes them. Cells nobody measured are holes."""

    def __init__(self, z, seen, cell, x0, y0):
        self.ny, self.nx = z.shape
        self.z, self.seen, self.c, self.x0, self.y0 = z.astype(float).ravel(), seen.ravel(), cell, x0 + cell / 2, y0 + cell / 2
        low, high = np.where(seen, z, FAR).astype(float), np.where(seen, z, -FAR).astype(float)
        self.blocks = [(s, self.pool(low, 1 << s, np.minimum), self.pool(high, 1 << s, np.maximum)) for s in (4, 2)]

    @staticmethod
    def pool(a, n, f):  # lowest or highest corner of every block of n x n cells
        for _ in range(2):
            k = np.arange(0, len(a) - 1, n)
            b = f.reduceat(a, k, axis=0)
            b[:-1] = f(b[:-1], a[k[1:]])
            a = b.T
        return a

    def ray(self, o, D, most):
        if fast:
            return fast.field(self, o, D, most)
        out, face = most.copy(), np.ones(len(D))
        nx, ny, z, seen, c = self.nx, self.ny, self.z, self.seen, self.c
        ou, ov, oz = (o[0] - self.x0) / c, (o[1] - self.y0) / c, o[2]
        du, dv, dz = safe(D[:, 0] / c), safe(D[:, 1] / c), D[:, 2]
        iu, iv = 1 / du, 1 / dv
        a, b, e, f = -ou * iu, (nx - 1 - ou) * iu, -ov * iv, (ny - 1 - ov) * iv
        t = np.maximum(np.maximum(np.minimum(a, b), np.minimum(e, f)), 0)
        end = np.minimum(np.minimum(np.maximum(a, b), np.maximum(e, f)), most)
        n = np.nonzero(t < end)[0]
        du, dv, dz, iu, iv, t, end = (v[n] for v in (du, dv, dz, iu, iv, t, end))
        i = np.clip(np.floor(ou + du * (t + 1e-9)), 0, nx - 2).astype(np.intp)
        j = np.clip(np.floor(ov + dv * (t + 1e-9)), 0, ny - 2).astype(np.intp)
        pu, pv = (du > 0).astype(np.intp), (dv > 0).astype(np.intp)
        while len(n):
            za, s, open_ = oz + dz * t, np.zeros(len(n), np.intp), np.ones(len(n), bool)
            for q, lo, hi in self.blocks:  # nothing of the ground in this big block at the height of the ray: jump over it
                bi, bj = i >> q, j >> q
                zb = oz + dz * np.minimum(np.minimum((((bi + pu) << q) - ou) * iu, (((bj + pv) << q) - ov) * iv), end)
                miss = open_ & ((np.minimum(za, zb) > hi[bj, bi]) | (np.maximum(za, zb) < lo[bj, bi]))
                s[miss] = q
                open_ &= ~miss
            bi, bj = (i >> s) << s, (j >> s) << s
            eu, ev = (bi + (pu << s) - ou) * iu, (bj + (pv << s) - ov) * iv
            e, keep = np.minimum(np.minimum(eu, ev), end), np.ones(len(n), bool)
            w = np.nonzero(open_)[0]
            if len(w):
                k = j[w] * nx + i[w]
                p, r, q, x = z[k], z[k + 1], z[k + nx], z[k + nx + 1]
                ta, tb, za = t[w], e[w], za[w]
                zb = oz + dz[w] * tb
                g = (np.minimum(za, zb) <= np.maximum(np.maximum(p, q), np.maximum(r, x))) & (np.maximum(za, zb) >= np.minimum(np.minimum(p, q), np.minimum(r, x))) & seen[k] & seen[k + nx + 1]
                w, k, p, r, q, x, ta, tb = (v[g] for v in (w, k, p, r, q, x, ta, tb))
                if len(w):
                    a, b, u, v, d3 = du[w], dv[w], ou - i[w], ov - j[w], dz[w]
                    best, up = np.full(len(w), FAR), np.ones(len(w))
                    for gu, gv, there, side in ((r - p, x - r, seen[k + 1], 1), (x - q, q - p, seen[k + nx], -1)):
                        d = safe(d3 - gu * a - gv * b)
                        h = (p + gu * u + gv * v - oz) / d
                        ok = there & (h >= ta - 1e-7) & (h <= tb + 1e-7) & (side * (u + a * h - v - b * h) >= -1e-6) & (h < best)
                        best, up = np.where(ok, h, best), np.where(ok, np.abs(d) / np.sqrt((gu / c) ** 2 + (gv / c) ** 2 + 1), up)
                    g = best < FAR
                    w, best, up = w[g], best[g], up[g]
                    g = best < out[n[w]]
                    out[n[w[g]]], face[n[w[g]]] = best[g], up[g]
                    keep[w] = False
            first = eu <= ev
            i2 = np.where(first, bi + np.where(pu, 1 << s, -1), np.clip(np.floor(ou + du * e), bi, bi + (1 << s) - 1)).astype(np.intp)
            j2 = np.where(first, np.clip(np.floor(ov + dv * e), bj, bj + (1 << s) - 1), bj + np.where(pv, 1 << s, -1)).astype(np.intp)
            keep &= (e < end) & (i2 >= 0) & (i2 <= nx - 2) & (j2 >= 0) & (j2 <= ny - 2)
            i, j, t = i2, j2, e
            if not keep.all():
                n, i, j, t, end, du, dv, dz, iu, iv, pu, pv = (v[keep] for v in (n, i, j, t, end, du, dv, dz, iu, iv, pu, pv))
        return out, face


class Dots:
    """Lidar points in small cubes, as round discs that turn towards the ray. The disc is larger where the real lidar's rays were stopped more often."""
    DISC, REACH = 0.75, 15

    def __init__(self, P, share, size):
        self.n, self.v, self.P = len(P), size, P.astype(float)
        if not self.n:
            return
        q = np.floor(self.P / size + 1e-6).astype(np.int64)
        lo = q.min(0)
        q -= lo
        self.o, self.b = lo * size, (q.max(0) >> 2) + 1
        key = self.brick(*(q >> 2).T)
        used, inv = np.unique(key, return_inverse=True)
        self.far = np.zeros(int(np.prod(self.b)), np.int32)
        self.far[used] = np.arange(1, len(used) + 1)
        cube = 64 * inv + ((q[:, 2] & 3) << 4 | (q[:, 1] & 3) << 2 | q[:, 0] & 3)
        p = np.argsort(cube, kind="stable")
        first = np.r_[True, np.diff(cube[p]) > 0]
        self.of, self.more = np.zeros(64 * len(used), np.int32), np.zeros(self.n, np.int32)  # per cube its first point, per point the next one in its cube
        self.of[cube[p[first]]] = p[first] + 1
        self.more[p[:-1][~first[1:]]] = p[1:][~first[1:]] + 1
        self.r2 = ((size * np.minimum(0.87, self.DISC * np.sqrt((np.arange(16) + 0.5) / 15.5))) ** 2)[share]
        near = (self.far > 0).reshape(self.b[2], self.b[1], self.b[0])  # how many bricks around are empty: rays jump over them
        self.gap = np.where(near, 0, self.REACH).astype(np.uint8)
        for d in range(1, self.REACH):
            for a in range(3):
                m, one, two = near.copy(), [slice(None)] * 3, [slice(None)] * 3
                one[a], two[a] = slice(1, None), slice(None, -1)
                m[tuple(one)] |= near[tuple(two)]
                m[tuple(two)] |= near[tuple(one)]
                near = m
            self.gap[near & (self.gap == self.REACH)] = d
        self.gap = self.gap.ravel()

    def brick(self, x, y, z):
        return (z * self.b[1] + y) * self.b[0] + x

    def ray(self, o, D, most):
        out = most.copy()
        if not self.n:
            return out
        if fast:
            return fast.dots(self, o, D, most)
        v, P, r2 = self.v, self.P, self.r2
        x = (np.asarray(o) - self.o)[:, None]
        d = D.T
        s = safe(d)
        inv, top = 1 / s, (4 * self.b)[:, None]
        a, b = -x * inv, (top * v - x) * inv
        t, end = np.maximum(np.minimum(a, b).max(0), 0), np.minimum(np.maximum(a, b).min(0), most)
        n = np.nonzero(t < end)[0]
        d, inv, up, t, end = d[:, n], inv[:, n], s[:, n] > 0, t[n], end[n]
        c = np.clip(np.floor((x + d * (t + 1e-7)) / v), 0, top - 1).astype(np.int64)
        while len(n):
            k = self.brick(*(c >> 2))
            g = self.gap[k].astype(np.int64)
            full = g == 0
            lo, hi = np.where(full, c, ((c >> 2) - g + 1) << 2), np.where(full, c + 1, ((c >> 2) + g) << 2)
            keep = np.ones(len(n), bool)
            w = np.nonzero(full)[0]
            if len(w):
                f = c[:, w] & 3
                p = self.of[64 * (self.far[k[w]].astype(np.int64) - 1) + (f[2] << 4 | f[1] << 2 | f[0])]
                g = p > 0
                w, p = w[g], p[g] - 1
                while len(w):  # the nearest point of the first cube with a hit
                    q = P[p].T - np.asarray(o)[:, None]
                    h = (q * d[:, w]).sum(0)
                    g = (h > 0.02) & (h < out[n[w]]) & ((q * q).sum(0) - h * h < r2[p])
                    out[n[w[g]]] = h[g]
                    keep[w[g]] = False
                    p = self.more[p]
                    g = p > 0
                    w, p = w[g], p[g] - 1
            e3 = (np.where(up, hi, lo) * v - x) * inv
            ax = np.where((e3[0] <= e3[1]) & (e3[0] <= e3[2]), 0, np.where(e3[1] <= e3[2], 1, 2))
            e = e3.min(0)
            keep &= e < end
            c2 = np.where(full, c, np.clip(np.floor((x + d * np.minimum(e, 1e6)) / v), lo, hi - 1)).astype(np.int64)
            m = np.arange(len(n))
            c2[ax, m] = np.where(up[ax, m], hi[ax, m], lo[ax, m] - 1)
            keep &= ((c2 >= 0) & (c2 < top)).all(0)
            c, t = c2, e
            if not keep.all():
                n, end, t, c, d, inv, up = n[keep], end[keep], t[keep], c[:, keep], d[:, keep], inv[:, keep], up[:, keep]
        return out


def read_points(raw):
    """sensor_points.gz: two sizes of cubes, small near the walk and large further out. Returns [(points, share stopped 0 to 15, size), ...]."""
    b = gzip.decompress(raw)
    if b[:4] != b"DOT1":
        raise ValueError("sensor_points.gz is damaged: download the ground again")
    head, at, out = struct.unpack("<6I", b[4:28]), 28, []
    for nb, n, mm in (head[:3], head[3:]):
        B = np.frombuffer(b, "<i2", 3 * nb, at).reshape(-1, 3).astype(float)
        M = np.unpackbits(np.frombuffer(b, "u1", 8 * nb, at + 6 * nb).reshape(-1, 8), axis=1, bitorder="little")
        W = np.frombuffer(b, "<u2", n, at + 14 * nb).astype(np.int64)
        at += 14 * nb + 2 * n
        k, s = np.nonzero(M)
        cube = np.stack([s & 3, s >> 2 & 3, s >> 4], 1)
        part = np.stack([W & 15, W >> 4 & 15, W >> 8 & 15], 1)
        out.append((((B[k] * 4 + cube + (part + 0.5) / 16) * (mm / 1000)).astype(np.float32), W >> 12, mm / 1000))
    return out


class World:
    """Everything a sensor can see on one ground."""

    def __init__(self, env):
        folder, g = env.folder, env.ground
        self.m, self.eye = env.m, mujoco.MjData(env.m)  # a copy of the state, so that looking never touches the physics
        z = np.frombuffer((folder / "ground.hf").read_bytes(), "<f4", offset=8).reshape(g["ny"], g["nx"])
        seen, points = folder / "ground_seen.bits", folder / "sensor_points.gz"
        if not seen.exists():
            warnings.warn("ground_seen.bits is missing: cells nobody measured count as ground. Download the ground again.")
        if not points.exists():
            warnings.warn("sensor_points.gz is missing: the sensors see only the ground and the robot, no trees, walls or things.")
        known = np.unpackbits(np.frombuffer(seen.read_bytes(), "u1"), bitorder="little")[:z.size].reshape(z.shape) > 0 if seen.exists() else np.ones(z.shape, bool)
        self.make = lambda over=0: Field(z + over, known, g["cell"], g["x0"], g["y0"])
        self.field = self.bare = self.make()
        self.size, self.sky, self.air = (g["cell"], g["x0"], g["y0"], g["nx"], g["ny"]), None, None
        self.dots = [Dots(*p) for p in read_points(points.read_bytes())] if points.exists() else []
        self.objects = bool(((env.m.geom_group == 2) & (env.m.geom_bodyid == 0)).any())  # objects.xml
        if self.objects:
            mujoco.mj_kinematics(self.m, self.eye)  # puts them in their places
        self.threads = max(1, min(4, (os.cpu_count() or 2) // 2))
        self.pool = ThreadPoolExecutor(self.threads)

    def breathe(self, env):
        """The weather of env as the sensors meet it, or None. Snow and frozen puddles lie on top of the ground."""
        wet = env.wet if env.weather else None
        if self.sky is not (wet and wet.raise_):  # set() makes new arrays for every weather
            from real2dsim_weather import sight
            self.sky, self.air = wet and wet.raise_, wet and sight(wet)
            self.field = self.make(self.air["over"].astype("f4")) if self.air and self.air["over"] is not None else self.bare
        return self.air

    def cells(self, x, y):
        c, x0, y0, nx, ny = self.size
        return np.clip(((y - y0) // c).astype(int), 0, ny - 1), np.clip(((x - x0) // c).astype(int), 0, nx - 1)

    def look(self, o, D, most):
        t, face = self.field.ray(o, D, most)
        kind = np.where(t < most, GROUND, NONE)
        for d in self.dots:
            u = d.ray(o, D, t)
            hit = u < t
            t, kind[hit], face[hit] = u, POINT, 1
        return t, kind, face

    def ray(self, o, D, most, qpos=None):
        """Distance, what was hit, and how squarely, for rays D (n x 3, length 1) from the point o. qpos: the robot's joints, or None for no robot."""
        n = len(D)
        k = 1 if fast else min(self.threads, n // 15000)  # numpy gains nothing from threads on smaller parts
        if k > 1:
            cut = np.linspace(0, n, k + 1).astype(int)
            parts = list(self.pool.map(lambda c: self.look(o, D[c[0]:c[1]], most[c[0]:c[1]]), zip(cut[:-1], cut[1:])))
            t, kind, face = (np.concatenate(v) for v in zip(*parts))
        else:
            t, kind, face = self.look(o, D, most)
        if self.objects:
            u, geom, up = np.full(n, -1.0), np.full(n, -1, np.int32), np.zeros(3 * n)
            mujoco.mj_multiRay(m=self.m, d=self.eye, pnt=np.asarray(o, float), vec=np.ascontiguousarray(D, dtype=float).ravel(), geomgroup=np.array([0, 0, 1, 0, 0, 0], np.uint8),
                               flg_static=True, bodyexclude=-1, geomid=geom, dist=u, nray=n, cutoff=float(most.max()), normal=up)
            hit = (u >= 0) & (u < t)
            t, kind, face = np.where(hit, u, t), np.where(hit, OBJECT, kind), np.where(hit, np.abs((up.reshape(-1, 3) * D).sum(1)), face)
        if qpos is not None:
            self.eye.qpos[:] = qpos
            mujoco.mj_kinematics(self.m, self.eye)
            u, g = np.full(n, -1.0), np.nonzero(self.m.geom_group == 3)[0]
            w = fast.maybe(D, self.eye.geom_xpos[g] - o, self.m.geom_rbound[g]) if fast else np.arange(n)  # rays that pass near the robot at all
            v, geom = np.full(len(w), -1.0), np.full(len(w), -1, np.int32)
            more = {"normal": None} if "normal" in mujoco.mj_multiRay.__doc__ else {}  # newer versions of MuJoCo
            if len(w):
                mujoco.mj_multiRay(m=self.m, d=self.eye, pnt=np.asarray(o, float), vec=np.ascontiguousarray(D[w], dtype=float).ravel(), geomgroup=np.array([0, 0, 0, 1, 0, 0], np.uint8),
                                   flg_static=False, bodyexclude=-1, geomid=geom, dist=v, nray=len(w), cutoff=float(most.max()), **more)
            u[w] = v
            hit = (u >= 0) & (u < t)
            t, kind, face = np.where(hit, u, t), np.where(hit, ROBOT, kind), np.where(hit, 1, face)
        return t, kind, face


# ---------- the sensors

def dirs(az, el):
    c = np.cos(el)
    return np.stack([c * np.cos(az), c * np.sin(az), np.sin(el)], 1)


def rings(up, per):  # a lidar with one laser per line, turning clockwise
    return lambda k: dirs(np.repeat(-TAU * np.arange(per) / per, len(up)), np.tile(np.asarray(up, float) * RAD, per))


def beam(half, turns):  # rays spread evenly over a round beam
    q = [(0, 0)] + [(half * RAD * (r - 0.5 / turns) / turns * np.cos(TAU * k / (6 * r)), half * RAD * (r - 0.5 / turns) / turns * np.sin(TAU * k / (6 * r))) for r in range(1, turns + 1) for k in range(6 * r)]
    a = np.array(q, float)
    return lambda k: dirs(a[:, 0], a[:, 1])


def aim_mid360(k):  # the maker does not publish the real pattern: evenly spread, never repeating
    j = np.arange(20000) + k * 20000
    return dirs(TAU * (j * 0.6180339887498949 % 1), (-7 + 59 * (j * 0.7548776662466927 % 1)) * RAD)


def aim_l2(k):
    t = (np.arange(11532) + k * 11532) / 64000
    return dirs(TAU * (5.55 * t % 1), np.pi * (216 * t % 1))


def aim_d435i(k, w=424, h=240, f=424 / 2 / np.tan(87 * RAD / 2)):
    v, u = np.mgrid[:h, :w]
    y, z = ((w / 2 - u - 0.5) / f).ravel(), ((h / 2 - v - 0.5) / f).ravel()
    return np.stack([np.ones(w * h), y, z], 1) / np.sqrt(1 + y * y + z * z)[:, None]


def aim_vl53(k):
    v, u, a, b = (q.ravel() for q in np.mgrid[:8, :8, :5, :5])
    return dirs((22.5 - 45 * (u + (b + 0.5) / 5) / 8) * RAD, (22.5 - 45 * (v + (a + 0.5) / 5) / 8) * RAD)


# give: kind of reading. hz: readings a second. min, max: metres. sigma: noise (1 sigma) at the distance r. tilt: noise of the direction in degrees.
# bias: how far each line of one unit may be off. shift: how far one unit reads off at the distance r, u from 0 to 1 says which unit it is.
# Where somebody measured the real sensor, the numbers follow the measurement: https://real2dsim.com/lib/measured.js
# spot: where it sits. pitch: how far it looks down, degrees. Every number has its source in SENSORS.txt, and test/kit_sensors.py keeps them equal to the web page's.
SENSORS = {
    "mid360": dict(name="Livox Mid-360", give="points", hz=10, min=0.1, max=40, spot="top", pitch=0, aim=aim_mid360, moves=True, tilt=0.15, sigma=lambda r: 0.02 + 0.01 * np.clip((10 - r) / 9.8, 0, 1)),
    "l2": dict(name="Unitree L2", give="points", hz=5.55, min=0.05, max=15, spot="chin", pitch=110, aim=aim_l2, moves=True, sigma=lambda r: 0.01 + 0 * r),
    "xt32": dict(name="Hesai XT32", give="points", hz=10, min=0.05, max=np.tile(np.where((np.arange(32) < 8) | (np.arange(32) > 23), 50.0, 80.0), 2000), spot="top", pitch=0, aim=rings(np.arange(15, -17, -1), 2000), bias=0.01, lines=32, sigma=lambda r: 0.003 + 0 * r),
    "vlp16": dict(name="Velodyne VLP-16", give="points", hz=10, min=0.5, max=100, spot="top", pitch=0, aim=rings(np.arange(15, -17, -2), 1800), bias=0.03, lines=16, sigma=lambda r: 0.01 + 0 * r),
    "a1": dict(name="Slamtec RPLIDAR A1", give="points", hz=5.5, min=0.15, max=12, spot="top", pitch=0, aim=rings([0], 1450), sigma=lambda r: np.where(r <= 4, np.minimum(0.0075 * r, 0.018), np.minimum(0.018 * r * r / 16, 0.0125 * r)), shift=lambda r, u: 0.01 * r * (2 * u - 1)),
    "d435i": dict(name="RealSense D435i", give="depth", hz=30, min=0.105, max=10, spot="front", pitch=20, aim=aim_d435i, shape=(240, 424), fb=424 / 2 / np.tan(87 * RAD / 2) * 0.05, sigma=lambda r: r * r * 0.08 / (424 / 2 / np.tan(87 * RAD / 2) * 0.05), shift=lambda r, u: 0.01 * r * r * (2 * u - 1)),
    "vl53": dict(name="ST VL53L5CX", give="zones", hz=15, min=0.02, max=0.8, spot="front", pitch=35, aim=aim_vl53, sigma=lambda r: np.where(r <= 0.2, 0.015, 0.11 * r) / 2.7, shift=lambda r, u: (0.0189 + 0.0384 * r) * (1 + 2 * u) / 3),
    "luna": dict(name="Benewake TF-Luna", give="distance", hz=100, min=0.2, max=2.5, spot="front", pitch=20, aim=beam(1, 3), sigma=lambda r: np.minimum(0.03, np.maximum(0.005, 0.011 * r * r)), shift=lambda r, u: np.where(r <= 3, 0.06, 0.02 * r) * (2 * u - 1)),
    "sr04": dict(name="HC-SR04", give="distance", hz=16, min=0.02, max=4, spot="front", pitch=0, aim=beam(7.5, 7), echo=True, sigma=lambda r: 0.003 + 0 * r, shift=lambda r, u: 0.01 * (2 * u - 1) + 0 * r),
    "mpu": dict(name="MPU-6050", give="imu", hz=100, spot="mid", pitch=0, gyro=0.01 * RAD * 50 ** 0.5, acc=400e-6 * 9.80665 * 50 ** 0.5, gyro0=20 * RAD, acc0=np.array([0.05, 0.05, 0.08]) * 9.80665),
}


class Sensor:
    """One sensor on the robot of env.

    up: metres above its usual place. pitch: degrees it looks down. yaw: degrees it is turned to the left. at: your own place, x y z in the robot's axes.
    seed: the noise of the readings. unit: which one out of the box, with errors of its own that stay; without it every seed is another unit.
    read(clean=True) leaves out the noise and the limits of the sensor."""

    def __init__(self, env, name, up=None, pitch=None, yaw=0, at=None, seed=0, unit=None):
        if name not in SENSORS:
            raise ValueError(f"sensor must be one of {list(SENSORS)}")
        self.env, self.id, self.s, self.rng = env, name, SENSORS[name], np.random.default_rng([seed, 7919])
        s = self.s
        p, w = np.radians(s["pitch"] if pitch is None else pitch), np.radians(yaw)
        self.R = np.array([[np.cos(w), -np.sin(w), 0], [np.sin(w), np.cos(w), 0], [0, 0, 1]]) @ np.array([[np.cos(p), 0, np.sin(p)], [0, 1, 0], [-np.sin(p), 0, np.cos(p)]])
        lo, hi = self.trunk(env)
        up = (0.06 if s["spot"] == "top" else 0) if up is None else up
        self.at = np.array(at, float) if at is not None else np.array({"top": [hi[0] - 0.3 * (hi[0] - lo[0]), 0, hi[2] + up], "front": [hi[0] + 0.02, 0, (lo[2] + hi[2]) / 2 + up], "chin": [hi[0] + 0.03, 0, lo[2] + 0.3 * (hi[2] - lo[2]) + up], "mid": [0, 0, 0]}[s["spot"]])
        if s["give"] == "imu":
            self.gyro0, self.acc0 = s["gyro0"] * self.rng.uniform(-1, 1, 3), s["acc0"] * self.rng.uniform(-1, 1, 3)
        else:
            if not hasattr(env, "world"):
                env.world = World(env)
            self.world, self.aim = env.world, s["aim"](0)
            box = np.random.default_rng([seed if unit is None else unit, 104729])
            self.u = box.uniform()
            self.off = np.tile(s["bias"] * box.uniform(-1, 1, s["lines"]), len(self.aim) // s["lines"]) if "bias" in s else 0
        self.restart()

    @staticmethod
    def trunk(env):
        """The box round the robot's trunk. Written by the web page into robot.json; an older file has none, then the collision shapes must do."""
        if "trunk" in env.robot:
            return np.array(env.robot["trunk"], float)
        warnings.warn('robot.json has no "trunk": the sensor is placed by the collision shapes, not quite where the web page puts it. Save the robot again in the Robot panel of the web page (Save files for MuJoCo).')
        m, lo, hi = env.m, np.full(3, FAR), np.full(3, -FAR)
        for g in np.nonzero(m.geom_bodyid == m.jnt_bodyid[0])[0]:
            R = np.zeros(9)
            mujoco.mju_quat2Mat(R, m.geom_quat[g])
            c = m.geom_pos[g] + (m.geom_aabb[g, :3] + m.geom_aabb[g, 3:] * np.array([[a, b, c] for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)])) @ R.reshape(3, 3).T
            lo, hi = np.minimum(lo, c.min(0)), np.maximum(hi, c.max(0))
        return np.array([lo, hi]) if hi[0] - lo[0] > 0.02 else np.array([[-0.2, -0.1, -0.05], [0.2, 0.1, 0.05]])

    def restart(self):
        self.k, self.next, self.before = 0, 0.0, None

    def due(self):
        """For env.step(): a reading when it is time for one, else None."""
        t = self.env.d.time
        if t < self.next - 1e-9:
            return None
        self.next += (np.floor((t - self.next) * self.s["hz"] + 1e-6) + 1) / self.s["hz"]
        return self.read()

    def pose(self):
        q, B = self.env.d.qpos, np.zeros(9)
        mujoco.mju_quat2Mat(B, q[3:7] / np.linalg.norm(q[3:7]))
        B = B.reshape(3, 3)
        return q[:3] + B @ self.at, B @ self.R, B

    def read(self, clean=False, robot=True):
        out = {"id": self.id, "k": self.k, "t": self.env.d.time}
        if self.s["give"] == "imu":
            out.update(self.imu(clean))
        else:
            p, R, _ = self.pose()
            out.update(self.shoot(p, R, clean, self.env.d.qpos if robot else None))
        self.k += 1
        return out

    def imu(self, clean):
        """What the trunk feels, averaged since the last reading."""
        s, d, n = self.s, self.env.d, self.rng.standard_normal
        B, v, a = self.pose()[2], d.qvel[:3].copy(), np.zeros(3)
        if self.before and d.time > self.before[0]:
            a = (v - self.before[1]) / (d.time - self.before[0])
        self.before = d.time, v
        acc, gyro = B.T @ (a - self.env.m.opt.gravity), d.qvel[3:6].copy()
        return dict(acc=acc, gyro=gyro) if clean else dict(acc=acc + self.acc0 + s["acc"] * n(3), gyro=gyro + self.gyro0 + s["gyro"] * n(3))

    def shoot(self, p, R, clean=False, qpos=None):
        """One reading from the point p, turned by R. Leaves r (metres, 0 = no answer) and kind of every ray."""
        s, give = self.s, self.s["give"]
        if s.get("moves"):
            self.aim = s["aim"](self.k)
        Q, n = self.aim, len(self.aim)
        if s.get("tilt") and not clean:
            Q = Q + s["tilt"] * RAD * self.rng.standard_normal((n, 3))
            Q = Q / np.linalg.norm(Q, axis=1, keepdims=True)
        x = Q[:, 0] if give == "depth" else 1.0
        far = np.full(n, np.max(s["max"]) * 1.05) / x
        air, V = self.world.breathe(self.env), Q @ np.asarray(R).T
        t, kind, face = self.world.ray(p, V, far, qpos)
        r = np.where(kind > 0, t * x, 0)
        if give == "points":
            r[kind == ROBOT] = 0  # the sensor knows its own robot
        if s.get("echo"):
            kind[(kind != ROBOT) & (face < 0.7071)] = NONE  # sound that meets a slanted face bounces away
        if not clean:
            kind[(kind > 0) & ((r < s["min"]) | (r > s["max"])) & ~((give == "points") & (kind == ROBOT))] = NONE
            blur = 1.0
            if air and not s.get("echo"):
                r, blur = self.dim(air, p, V, t, r, kind, face)
            if give == "depth":
                kind[(kind > 0) & (np.arange(n) % s["shape"][1] < s["fb"] / np.maximum(r, 1e-9))] = NONE  # the strip only one of the two eyes sees
            if give in ("points", "depth"):
                r = np.where(r > 0, np.maximum(r + (kind != DROP) * (blur * s["sigma"](r) * self.rng.standard_normal(n) + self.off + (s["shift"](r, self.u) if "shift" in s else 0)), 0.001), 0)
        r[kind == NONE] = 0
        self.r, self.kind, self.p, self.turn = r, kind, np.asarray(p, float), np.asarray(R, float)
        if give == "points":
            return dict(points=self.points())
        if give == "depth":
            return dict(depth=r.reshape(s["shape"]).astype(np.float32))
        return dict(zones=self.zones(clean)) if give == "zones" else dict(distance=float(self.first(clean) if s.get("echo") else self.mixed(clean)))

    def dim(self, air, p, V, t, r, kind, face):
        """Weather between the sensor and the world. A target still answers when it sends back as much light as the darkest one at full range in clear air; the depth camera loses pixels and contrast instead."""
        from real2dsim_weather import TABLE, kept
        n, q, give, u, keep, water = len(t), TABLE["sight"], self.s["give"], self.rng.random, np.ones(len(t)), np.zeros(len(t))
        if air["mm"] is not None:
            g = np.nonzero(kind == GROUND)[0]
            water[g] = air["mm"][self.world.cells(p[0] + t[g] * V[g, 0], p[1] + t[g] * V[g, 1])]
            keep[g] = kept(water[g], face[g])
        near = np.where(kind > 0, t, 0)
        if give == "depth":
            lost = (water > 3) & (np.abs(face) < np.cos(q["flat"] * RAD)) | (u(n) < air["drop"]) | (u(n) > keep)
        else:
            lost = near ** 2 * np.exp(2 * air["alpha"] * near) > np.asarray(self.s["max"]) ** 2 * keep
        kind[lost & (kind != ROBOT if give == "points" else True)] = NONE
        if air["ghost"] and give == "points":
            a, b = q["near"]
            e = 1 / (1 / a - u(n) * (1 / a - 1 / b))  # most of them close by, where the beam is narrow and bright
            hit = (u(n) < air["ghost"]) & (e < t) & (e >= self.s["min"]) & (e <= self.s["max"])
            kind[hit], r = DROP, np.where(hit, e, r)
        return r, np.exp(air["alpha"] * near)

    @staticmethod
    def tell(o):
        """One line about a reading."""
        if "acc" in o:
            return "acc %+.2f %+.2f %+.2f m/s2  gyro %+.2f %+.2f %+.2f rad/s" % (*o["acc"], *o["gyro"])
        v = np.linalg.norm(o["points"], axis=1) if "points" in o else np.ravel(o[next(k for k in ("depth", "zones", "distance") if k in o)])
        n = int((v > 0).sum())
        return f"{o['id']}: {n}{'' if 'points' in o else ' of %d' % v.size} answers" + (f", nearest {v[v > 0].min():.2f} m" if n else "")

    def points(self, world=False):
        """The points of the last reading, in the robot's axes or in the world's."""
        k = (self.r > 0) & (self.kind > 0)
        P = self.aim[k] * (self.r[k] / (self.aim[k, 0] if self.s["give"] == "depth" else 1))[:, None]
        return (P @ self.turn.T + self.p if world else P @ self.R.T + self.at).astype(np.float32)

    def noisy(self, v, clean):
        s, v = self.s, np.asarray(v, float)
        return v if clean else np.where((v < s["min"]) | (v > s["max"]), 0, np.maximum(0.001, v + s["sigma"](v) * self.rng.standard_normal(v.shape) + s["shift"](v, self.u)))

    def first(self, clean):  # the nearest echo wins
        r = self.r[self.kind > 0]
        air = None if clean else self.world.breathe(self.env)
        return self.noisy(r.min(), clean) * (air["sound"] if air else 1) if len(r) else 0  # it counts with the speed of sound of a mild day

    def mixed(self, clean):  # near things send back more light
        r = self.r[self.kind > 0]
        return self.noisy((1 / r).sum() / (1 / r ** 2).sum(), clean) if 2 * len(r) >= len(self.r) else 0

    def zones(self, clean):  # per zone the thing that sends back the most light, things less than 30 cm apart count as one
        there = (self.kind > 0).reshape(64, 25)
        q = np.where(there, self.r.reshape(64, 25), FAR)
        enough, best, val = there.sum(1) >= 7, np.zeros(64), np.zeros(64)
        while there.any():
            m = there & (q - np.where(there, q, FAR).min(1, keepdims=True) < 0.3)
            w = np.where(m, 1 / q ** 2, 0)
            g = w.sum(1)
            more = g > best
            val, best = np.where(more, (w * q).sum(1) / np.where(g > 0, g, 1), val), np.where(more, g, best)
            there = there & ~m
        z = np.arange(64)
        corner = np.abs(z % 8 - 3.5) + np.abs(z // 8 - 3.5) > 5
        val = np.where(enough & (val <= (9 if clean else np.where(corner, 0.65, 0.8))), val, 0)
        return np.where(val > 0, self.noisy(val, clean), 0).astype(np.float32)


if __name__ == "__main__":
    for k, s in SENSORS.items():
        print(f"{k:7} {s['name']:20} {s['hz']:>6} a second   {'' if s['give'] == 'imu' else '%g to %g m, ' % (s['min'], np.max(s['max']))}gives {'acc, gyro' if s['give'] == 'imu' else s['give']}")
    print("Sources and guesses: SENSORS.txt")
