# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Weather that changes the physics: where rain runs and stands, how much a foot still grips there, how soft the ground gets, how hard the wind pushes.

  env = Env(weather="storm")                          one of PRESETS
  env = Env(weather={"rain": 20, "minutes": 60, "wind": 12, "from": 90})
  env = Env(weather="random:0.7")                     drawn by chance, new at every reset(): 0 = mild, 1 = severe
  env.reset(weather=random_weather(0.7, 4321))        the weather with number 4321 at level 0.7, the same as on the page
  env.weather.now()                                   friction, water, wind and push where the robot is (for a teacher or a critic, obs() stays the same)

  rain mm/h   minutes it has rained   after: minutes since it stopped   wind m/s at 10 m height
  from: where the wind comes from in degrees, 0 = +x of the ground, 90 = +y      gust: 1 as over open land, 0 steady
  temp C      snow cm that lies already (below 0 C rain falls as snow)      fog: how far one sees, m, 0 = clear
  grip: which end of the range of friction values to use, 0 lowest, 0.5 typical, 1 highest      seed: of the gusts
  soft: cm of loose soil that was there before the rain (rain adds the depth it soaks)      frost: 1 = hoar frost on everything      dust: 1 = fine dust on hard floors

Any ground works: only the heights, the solid blocks and one surface class per cell are read (ground_surface.gz, or surface="gravel" for all of it).
Nothing was measured on this ground. Of 105 grip values 36 have a published measurement for that KIND of surface, 7 were measured with tyres, 62 are
estimates from similar surfaces ("why" in weather_table.json says which): train over a range.
Not simulated: the push of the drops on the robot (under 0.1 N in a cloudburst), water drag on the legs, soft ground under box feet and wheels, tree crowns that slow the wind.
The page runs the same steps (lib/weather.js): change both together."""
import gzip
import hashlib
import heapq
import json
import math
from pathlib import Path

import mujoco
import numpy as np

HERE = Path(__file__).parent
TABLE = json.loads((HERE / "weather_table.json").read_text(encoding="utf-8"))
CLASSES = TABLE["classes"]
CALM = dict(rain=0, minutes=0, after=0, wind=0, temp=15, snow=0, fog=0, grip=0.5, gust=1, soft=0, frost=0, dust=0, seed=1) | {"from": 0}
PRESETS = TABLE.get("presets", {})


def level_of(w):
    """The level of "random" or "random:0.7", None for any other weather."""
    if not isinstance(w, str) or w.split(":")[0] != "random":
        return None
    return float(w.split(":")[1]) if ":" in w else 0.5


def pick(w):
    """A name of PRESETS, "clear" or a dict -> all values."""
    if w == "clear":
        w = {}
    if isinstance(w, str):
        if w not in PRESETS:
            raise ValueError(f'weather must be one of {["clear", *PRESETS]}, "random:0.7" or a dict with {list(CALM)}')
        w = PRESETS[w]
    unknown = set(w) - set(CALM) - {"vi", "en"}
    if unknown:
        raise ValueError(f"unknown in weather: {sorted(unknown)}. Known: {list(CALM)}")
    return CALM | {k: v for k, v in w.items() if k in CALM}


class Dice:
    """The same random numbers as on the page."""

    def __init__(self, s):
        self.s = (int(s) & 0xFFFFFFFF) or 1
        for _ in range(8):
            self.u()

    def u(self):
        x = self.s
        x ^= x << 13 & 0xFFFFFFFF
        x ^= x >> 17
        x ^= x << 5 & 0xFFFFFFFF
        self.s = x
        return x / 4294967296

    def n(self):
        a = math.sqrt(-2 * math.log(1 - self.u() * 0.999999999))
        return a * math.cos(2 * math.pi * self.u())


def random_weather(level, seed):
    """Weather drawn by chance. level 0 mild .. 1 severe: raise it as the policy gets better. The same seed gives the same weather here and on the page.
    Heavy rain, storm and frost only come at the higher levels. seed: a number, or a numpy generator that draws one."""
    if hasattr(seed, "integers"):
        seed = int(seed.integers(1, 1_000_000))
    L, D = min(1.0, max(0.0, float(level))), Dice(seed)
    u = lambda a, b: a + (b - a) * D.u()
    r = lambda v, n: math.floor(v * 10**n + 0.5) / 10**n
    w = CALM | {"seed": seed}
    w["from"], w["grip"] = r(u(0, 360), 0), r(u(0.5 - 0.5 * L, 0.5 + 0.5 * L), 2)
    w["wind"], w["temp"] = r(min(30, math.sqrt(-math.log(1 - D.u() * 0.999)) * (2 + 12 * L)), 1), r(u(3, 30), 0)
    kind, frost = D.u(), 0.3 * L
    if kind < frost:  # it rained and then froze, or it snowed
        w["temp"], f = r(u(-12, 0), 0), D.u()
        if f < 0.4:
            w["rain"], w["minutes"], w["after"] = r(u(1, 10), 1), r(u(10, 90), 0), r(u(5, 60), 0)
        elif f < 0.75:
            w["snow"] = r(u(1, 3 + 17 * L), 0)
        else:
            w["frost"] = 1
    elif kind < frost + 0.55:  # rain, light far more often than heavy
        w["rain"], w["minutes"] = r(math.exp(u(math.log(0.5), math.log(2 + 98 * L))), 1), r(u(5, 180), 0)
        if D.u() < 0.25:
            w["after"] = r(u(5, 120), 0)
    elif D.u() < 0.3:
        w["dust"] = 1
    w["soft"] = r(max(0, u(-2 - 10 * L, 2 + 10 * L)), 0)
    if D.u() < 0.1 + 0.2 * L:
        w["fog"] = r(math.exp(u(math.log(300 - 270 * L), math.log(1000))), 0)
    return w


def soak(w, p, t):
    """What has soaked in (mm) after t hours of rain p mm/h on one surface, and what was left on top. Horton: a dry surface drinks fast (f0) and slows down to fc."""
    f0, fc, kd = w["f0"], w["fc"], w["kd"]
    if p <= 0 or t <= 0:
        return dict(took=0.0, room=0.0, left=0.0, rate=0.0)
    F = lambda x: fc * x + (f0 - fc) / kd * (1 - math.exp(-kd * x))
    f = fc + (f0 - fc) * math.exp(-kd * t)
    tp = 0.0 if p >= f0 else 1e9 if p <= fc else -math.log((p - fc) / (f0 - fc)) / kd
    left = p * (t - tp) - (F(t) - F(tp)) if t > tp else 0.0
    return dict(took=p * t - left, room=F(t), left=left, rate=max(0.0, p - f))


class Basin:
    """Where water runs and stands, from the measured heights only. Made once per ground, kept in weather_basin.npz (it takes a few seconds)."""
    KEEP = ("L", "dep", "level", "cap", "size", "down", "rise", "feed", "own", "edge", "cells", "slope")

    def __init__(self, z_mm, state, cls, cell, keep=None):
        self.ny, self.nx = z_mm.shape
        self.N, self.cell, self.known = z_mm.size, cell, int((state > 0).sum())
        self.z, self.cls = z_mm.ravel().astype(np.int64), cls.ravel()
        self.have = [int(c) for c in np.unique(self.cls)]
        self.slot = np.zeros(256, int)
        self.slot[self.have] = range(len(self.have))
        key = hashlib.sha256(b"1" + self.z.tobytes() + (state > 0).tobytes() + self.cls.tobytes()).hexdigest()
        if keep and Path(keep).exists():
            with np.load(keep) as f:
                if str(f["key"]) == key:
                    for n in self.KEEP:
                        setattr(self, n, f[n])
                    self.D = len(self.cap) - 1
                    return
        self.work(state.ravel() > 0)
        if keep:
            try:
                np.savez_compressed(keep, key=key, **{n: getattr(self, n) for n in self.KEEP})
            except OSError:
                pass  # a folder that cannot be written to only costs time

    def work(self, state):
        nx, ny, N, z, C, SEQ = self.nx, self.ny, self.N, self.z.tolist(), len(self.have), 1 << 24
        # one row of nothing around the ground, so that no neighbour has to be tested for the border
        ok = np.zeros((ny + 2, nx + 2), bool)
        ok[1:-1, 1:-1] = state.reshape(ny, nx)
        W = nx + 2
        around = [b * W + a for a, b in ((-1, -1), (0, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (0, 1), (1, 1))]
        inside = np.logical_and.reduce([np.roll(ok.ravel(), -o) for o in around]) & ok.ravel()
        big = np.arange(ok.size)
        small = ((big // W - 1) * nx + big % W - 1)
        Z = np.zeros(ok.size, np.int64)
        Z[ok.ravel()] = self.z[small[ok.ravel()]]
        lo = min(0, int(Z[ok.ravel()].min(initial=0)))
        okl, zl = ok.ravel().tolist(), Z.tolist()
        # the page counts cells of the ground itself: ties are settled by that number
        num = small.tolist()
        L, frm, rank, dep, seen = [0] * ok.size, [-1] * ok.size, [-1] * ok.size, [0] * ok.size, [False] * ok.size
        heap = []
        for k in np.nonzero(ok.ravel() & ~inside)[0].tolist():
            seen[k], L[k] = True, zl[k]
            heap.append(((L[k] - lo) * SEQ + num[k], k))
        heapq.heapify(heap)
        order, up, out = [], [0], [-1]

        def root(d):
            while up[d] != d:
                up[d] = up[up[d]]
                d = up[d]
            return d
        push, pop = heapq.heappush, heapq.heappop
        while heap:
            k = pop(heap)[1]
            rank[k] = len(order)
            order.append(k)
            lk = L[k]
            if lk > zl[k]:
                d = 0
                for o in around:
                    q = k + o
                    if not okl[q] or rank[q] < 0 or not dep[q] or L[q] != lk:
                        continue
                    e = root(dep[q])
                    if not d:
                        d = e
                    elif e != d:
                        x, y = (e, d) if e < d else (d, e)
                        up[y], d = x, x
                if not d:
                    d = len(up)
                    up.append(d)
                    out.append(frm[k])
                dep[k] = d
            for o in around:
                q = k + o
                if okl[q] and not seen[q]:
                    seen[q], frm[q] = True, k
                    L[q] = zl[q] if zl[q] > lk else lk
                    push(heap, ((L[q] - lo) * SEQ + num[q], q))
        name = {}
        for k in order:
            if dep[k]:
                d = root(dep[k])
                dep[k] = name.setdefault(d, len(name) + 1)
        D = self.D = len(name)
        nxt = [0] * ok.size
        for k in order:
            p = frm[k]
            if p >= 0:
                nxt[k] = dep[p] if dep[p] and dep[p] != dep[k] else nxt[p]
        self.down = np.zeros(D + 1, int)
        for d, m in name.items():
            k = out[d]
            self.down[m] = 0 if k < 0 else dep[k] or nxt[k]
        slot = np.zeros(ok.size, int)
        slot[ok.ravel()] = self.slot[self.cls[small[ok.ravel()]]]
        slot = slot.tolist()
        rise = [[0.0] * ok.size for _ in range(C)]
        self.feed, self.own, self.edge = np.zeros((C, D + 1)), np.zeros((C, D + 1)), np.zeros(C)
        self.level, self.cap, self.size = np.zeros(D + 1, np.int64), np.zeros(D + 1), np.zeros(D + 1, np.int64)
        for k in reversed(order):
            d, p = dep[k], frm[k]
            if d:
                self.own[slot[k], d] += 1
                self.size[d] += 1
                self.level[d] = L[k]
                self.cap[d] += L[k] - zl[k]
                for q in range(C):
                    self.feed[q, d] += rise[q][k]
                continue
            rise[slot[k]][k] += 1
            for q in range(C):
                if p >= 0:
                    rise[q][p] += rise[q][k]
                else:
                    self.edge[q] += rise[q][k]
        back = np.nonzero(ok.ravel())[0]
        self.L, self.dep, self.rise = np.zeros(N, np.int64), np.zeros(N, int), np.zeros((C, N), np.float32)
        self.L[small[back]], self.dep[small[back]] = np.array(L)[back], np.array(dep)[back]
        for q in range(C):
            self.rise[q, small[back]] = np.array(rise[q])[back]
        c = np.nonzero(self.dep)[0]
        self.cells = c[np.lexsort((c, self.z[c], self.dep[c]))]
        # slope over 20 cm, so that the noise of single cells does not decide how fast a film runs off
        g, s = self.z.reshape(ny, nx), state.reshape(ny, nx)

        def at(di, dj):
            a = g.copy()
            y, x = np.mgrid[:ny, :nx]
            yy, xx = y + dj, x + di
            t = (yy >= 0) & (yy < ny) & (xx >= 0) & (xx < nx)
            t[t] &= s[yy[t], xx[t]]
            a[t] = g[yy[t], xx[t]]
            return a
        w = max(1, int(0.1 / self.cell + 0.5))
        self.slope = np.where(s, np.maximum(0.005, np.hypot(at(w, 0) - at(-w, 0), at(0, w) - at(0, -w)) / (2000 * w * self.cell)), 0.005).ravel().astype(np.float32)


def line(p, x):
    """Straight lines between points [x, y], flat outside them."""
    return 1.0 if not p else float(np.interp(x, *zip(*p)))


class Wet:
    """The ground as the weather leaves it: film and pond (water in mm and m), mu (friction), raise (snow or ice on top, m), sat (0 dry .. 1 soaked) per surface."""

    def __init__(self, z, state, cls, cell, x0, y0, boxes=(), keep=None):  # z in m, rows along y
        self.z, self.state, self.cls, self.cell, self.x0, self.y0, self.boxes = np.asarray(z, float), np.asarray(state) > 0, np.asarray(cls, np.uint8), cell, x0, y0, list(boxes)
        self.ny, self.nx = self.z.shape
        self.basin = Basin(np.floor(self.z * 1000 + 0.5).astype(np.int64), self.state, self.cls, cell, keep)
        self.set(CALM)

    def set(self, w):
        w, B, T = CALM | dict(w), self.basin, TABLE
        self.w = w
        hours, dry, cold, falls = w["minutes"] / 60, w["after"] / 60, w["temp"] <= 0, w["rain"] > 0 and w["after"] <= 0
        ice = self.ice = cold and w["rain"] > 0 and w["after"] > 0
        white = self.white = w["snow"] + (w["rain"] * hours * T["snow"]["cm_per_mm"] if cold and not ice else 0)
        P = 0 if cold and not ice else w["rain"]
        have, D = B.have, B.D
        air = T["dries"] * (1 + w["wind"] / 5) * min(2, max(0.2, w["temp"] / 15))  # mm/h that dry up
        self.stick = 1.0 if falls and not cold else line(T["stick"], min(0, w["temp"]))  # how much better ice holds a foot at rest than one that slides
        self.sat, self.deep, S = np.zeros(len(CLASSES)), np.zeros(len(CLASSES)), []  # deep: metres of soil that can give way
        for c in have:
            q = T["water"][CLASSES[c]]
            s = soak(q, P, hours)
            held, y = min(q["store"], s["left"]), T["soil"].get(CLASSES[c])
            if y and w["temp"] >= -1:
                self.deep[c] = y["most"] if y.get("loose") else min(y["most"], w["soft"] / 100 + s["took"] / (1000 * q["porosity"] * (1 - q["s0"])))
            self.sat[c] = np.clip(q["s0"] + (1 - q["s0"]) * min(1, s["took"] / (1000 * q["porosity"] * (1 - q["s0"]) * q["layer"])) * math.exp(-dry * q["drain"]), 0, 1)
            S.append(s | dict(q=q, held=held, extra=s["left"] - held, film=max(0, held - dry * air)))
        extra = np.array([s["extra"] for s in S])
        room = np.array([max(0, s["room"] - s["took"]) for s in S])
        gone = B.own.T @ np.array([dry * (s["q"]["fc"] + air) for s in S])
        # hollows: what runs in, less what their own floor drinks; what does not fit goes on to the next one
        comes, drink = ((B.feed + B.own).T @ extra).tolist(), (B.own.T @ room).tolist()
        cap, down, V, ran, lost, drunk = B.cap.tolist(), B.down.tolist(), [0.0] * (D + 1), [0.0] * (D + 1), float(B.edge @ extra), 0.0
        for d in range(D, 0, -1):
            v = ran[d] + comes[d]
            drunk += min(v, drink[d])
            v = max(0.0, v - drink[d])
            over = max(0.0, v - cap[d])
            v -= over
            if down[d]:
                ran[down[d]] += over
            else:
                lost += over
            V[d] = v
        V = self.V = np.maximum(0, np.array(V) - gone)
        pond = np.zeros(B.N)
        if len(B.cells):  # the level at which the hollow holds V: cells sorted from the lowest up
            c = B.cells
            d, z = B.dep[c], B.z[c].astype(float)
            first = np.r_[True, d[1:] != d[:-1]]
            start = np.maximum.accumulate(np.where(first, np.arange(len(c)), 0))
            before = np.r_[0, np.cumsum(z)][:-1]
            n = np.arange(len(c)) - start
            need = n * z - (before - before[start])  # water it takes to reach this cell
            under = need < V[d]
            count, total = np.bincount(d[under], minlength=D + 1), np.bincount(d[under], z[under], D + 1)
            with np.errstate(divide="ignore", invalid="ignore"):
                top = (V + total) / count
            pond[c[under]] = (top[d[under]] - z[under]) / 1000
        slot, known = B.slot[B.cls], self.state.ravel()
        film = np.array([s["film"] for s in S])[slot]
        if falls and not cold:
            q = np.array([s["rate"] / 3.6e6 * self.cell for s in S]) @ B.rise
            rough = np.array([s["q"]["manning"] for s in S])[slot]
            film = film + np.where((B.dep == 0) & (q > 0), 1000 * (rough * q / np.sqrt(B.slope.astype(float))) ** 0.6, 0)
        film = np.where(known, film, 0)
        up = np.zeros(B.N)
        if white > 0:
            up[known] = white / 100
        elif ice:
            up = np.where(known, pond, 0)
        mu, icy = np.full(B.N, T["dry"], float), np.zeros(B.N, bool)
        for i, c in enumerate(have):
            k = known & (slot == i)
            mu[k], icy[k] = self.grip(c, film[k] + 1000 * pond[k])
        shape = (self.ny, self.nx)
        self.film, self.pond, self.raise_, self.mu, self.icy = (a.reshape(shape) for a in (film, pond, up, mu, icy))
        n = [int((known & (slot == i)).sum()) for i in range(len(have))]
        self.balance = dict(rain=P * hours * B.known, soaked=drunk + sum(a * s["took"] for a, s in zip(n, S)), film=sum(a * s["held"] for a, s in zip(n, S)), pond=float(V.sum()), ran=lost)
        return self

    def grip(self, c, mm):
        """Friction of a rubber foot that slides, and where that is ice. c: surface, mm: water over it. Between the published states it changes evenly
        with the logarithm of the film; soil also changes with the water inside it."""
        T, w, name = TABLE, self.w, CLASSES[c]
        m, K, g = T["grip"][name], T["film"]["smooth" if name in T["smooth"] else "rough"], w["grip"]

        def v(s):
            a, b, c = m[s]
            return a + 2 * g * (b - a) if g < 0.5 else b + (2 * g - 1) * (c - b)
        no = np.zeros(mm.shape, bool)
        if self.white > 0.2:
            return np.full(mm.shape, v("snow") * (T["snow"]["wet"] if w["temp"] > -1 else 1)), no
        dry = v("dusty" if w["dust"] and "dusty" in m else "dry")
        if w["temp"] <= 0:
            ice = mm > K[1]
            return np.where(ice, line(T["ice"], w["temp"]) * (0.6 + 0.8 * g), np.where((mm > K[0]) | bool(w["frost"]), v("frost"), dry)), ice
        soil = name in T["soils"]
        base = line([[0.3, dry], [0.6, v("damp")], [0.95, v("wet")]], self.sat[c]) if soil else dry
        return np.interp(np.log(np.maximum(mm, 1e-9)), np.log(K), [base, base if soil else v("damp"), v("wet"), v("flooded")]), no

    def at(self, x, y):
        return min(self.ny - 1, max(0, int((y - self.y0) // self.cell))), min(self.nx - 1, max(0, int((x - self.x0) // self.cell)))

    @property
    def raised(self):
        return bool(self.raise_.any())

    @property
    def soft(self):
        """Does any foot sink with this weather on this ground?"""
        return bool(self.white > 0 or (self.deep > 0.001).any())


def sight(wet):
    """What the simulated sensors meet in this weather, None when it is calm: the haze of rain, snow and fog, false echoes of drops, wet ground that sends less back, snow that hides the ground."""
    w, q = wet.w, TABLE["sight"]
    if not (w["rain"] or w["wind"] or w["snow"] or w["fog"] or w["dust"] or w["temp"] <= 0):
        return None
    R, (a, b), (u, v), cold = 0 if w["after"] > 0 else w["rain"], q["ghost"], q["ghostAt"], w["temp"] <= 0
    eq = R * q["snow"] ** (1 / q["rain"][1]) if cold else R  # the rain that dims the beam as much as this snowfall
    return dict(alpha=q["rain"][0] * eq ** q["rain"][1] + (q["fog"] / w["fog"] if w["fog"] > 0 else 0), ghost=min(b, a * (eq / u) ** (math.log(b / a) / math.log(v / u))) if eq > 0 else 0.0,
                drop=min(0.5, q["drop"] * (q["snow"] if cold else 1) * R), sound=q["sound"][2] / (q["sound"][0] + q["sound"][1] * w["temp"]),
                mm=wet.film + 1000 * wet.pond if not cold and not wet.white else None, over=wet.raise_ if wet.raised else None)


def kept(mm, face):
    """Share of the light that wet ground still sends back. mm: water on it, face: how squarely the ray meets it."""
    q = TABLE["sight"]
    return 1 - np.minimum(1, mm / q["wet_mm"]) * (1 - np.interp(np.degrees(np.arccos(np.minimum(1, np.abs(face)))), *zip(*q["keep"])))


def soft_ground(Soil):
    """The footprint code of real2dsim_env.Soil with another law in every cell."""
    class SoftGround(Soil):
        def __init__(self, m, d, feet, wet):
            h, deep = m.hfield("ground"), 0.25  # room under the lowest cell, or no foot could sink there
            a, n, high = int(h.adr[0]), int(h.nrow[0]) * int(h.ncol[0]), float(h.size[2])
            m.hfield_data[a:a + n] = (m.hfield_data[a:a + n].astype(float) * high + deep) / (high + deep)
            h.size[2] = high + deep
            g, base = m.geom("ground").id, float(h.size[3])
            m.geom_pos[g, 2] -= deep
            # MuJoCo looks for contacts inside these bounds only: left as they were, they end 25 cm under the highest cell, and on level ground the feet fall through
            m.geom_aabb[g, 2], m.geom_aabb[g, 5] = (h.size[2] - base) / 2, (h.size[2] + base) / 2
            m.geom_rbound[g] = np.sqrt(h.size[0] ** 2 + h.size[1] ** 2 + max(h.size[2], base) ** 2)
            self.caps, self.wet = {}, wet
            super().__init__(m, d, feet, "firm")
            self.body = {f: int(m.geom_bodyid[f]) for f in self.feet}
            self.shin = {}
            for f in self.feet:
                of = [int(m.geom_bodyid[f])]
                while of[-1] > 0 and not m.body_jntnum[of[-1]]:
                    of.append(int(m.body_parentid[of[-1]]))
                self.shin.update({i: f for i in range(m.ngeom) if i != f and m.geom_bodyid[i] in of})
            self.change()

        def side(self, o, c):
            """The lower leg follows its foot into the hole: the rim gives way and carries nothing, or it would hold the robot up like hard ground."""
            f, (x, y, z) = self.shin.get(o), c.pos.tolist()
            if f is None or c.dist >= 0 or math.hypot(self.d.geom_xpos[f, 0] - x, self.d.geom_xpos[f, 1] - y) > 0.15:
                return
            u, v = (x - self.pos[0] + self.rx) / self.dx, (y - self.pos[1] + self.ry) / self.dy
            i, j = math.floor(v + 0.5), math.floor(u + 0.5)
            s = self.here(i, j) if 2 <= i < self.nr - 2 and 2 <= j < self.nc - 2 else None
            if s:
                self.press(i, j, u, v, max(self.source_z(x, y) - s["most"], float(self.d.geom_xpos[f, 2]) - self.feet[f], z + c.dist / 2 - 0.3 * self.dt), 0.01)  # never deeper than the foot itself: how deep that goes is the law's part

        def change(self):
            """Strength of every surface for the weather now."""
            wet, T = self.wet, TABLE
            self.laws = [dict(k=s["k"] * line(s["wet"], wet.sat[i]), n=s["n"], most=float(wet.deep[i]), suck=s["suck"] * line(s["suckWet"], wet.sat[i])) if i in wet.basin.have and wet.deep[i] > 0 else None
                         for i, c in enumerate(CLASSES) for s in [T["soil"].get(c)]]
            s = T["snow"]
            self.snow = dict(k=s["k"] * (s["wetK"] if wet.w["temp"] > -1 else 1), n=s["n"], most=wet.white / 100 * (1 - s["fresh"] / s["packed"]), suck=0) if wet.white > 0 else None

        def cap_of(self, f, n):
            if (f, n) not in self.caps:
                was, self.n = self.n, n
                self.caps[f, n] = np.array([self.unit(self.feet[f], z) for z in self.zz])
                self.n = was
            return self.caps[f, n]

        def here(self, i, j):
            r = self.split(self.wet.cell)
            return self.snow or self.laws[self.wet.cls[min(self.wet.ny - 1, int(i / r + 0.5)), min(self.wet.nx - 1, int(j / r + 0.5))]]

        def law(self, f, force, i=None, j=None):
            s = None if i is None else self.here(i, j)
            return 0.0 if not s else min(s["most"], float(np.interp(force / s["k"], self.cap_of(f, s["n"]), self.zz)))

        def hold(self):
            """Mud holds a foot that is being lifted. Below the old surface it pulls down with suck times the contact area, less and less over the first `reach` metres."""
            d, reach = self.d, TABLE["mud"]["reach"]
            for f, r in self.feet.items():
                b, (x, y, z), F = self.body[f], d.geom_xpos[f].tolist(), 0.0
                v = min(self.nr - 1, max(0, math.floor((y - self.pos[1] + self.ry) / self.dy + 0.5)))
                u = min(self.nc - 1, max(0, math.floor((x - self.pos[0] + self.rx) / self.dx + 0.5)))
                s = self.here(v, u)
                if s and s["suck"] > 0:
                    if self.now[f] > 1:
                        self.low[f], self.sunk[f] = z, min((self.source[v, u] - self.data[v, u]) * self.zs, r)
                    elif self.low[f] is not None and self.sunk[f] > 0.001 and self.source_z(x, y) - (z - r) > 0:
                        up = z - self.low[f]
                        if up > reach:
                            self.low[f] = None
                        elif up > 0:
                            F = s["suck"] * math.pi * (2 * r * self.sunk[f] - self.sunk[f] ** 2) * (1 - up / reach)
                self.pull[f] = F
                cx, cy = d.xipos[b, :2]
                d.xfrc_applied[b, 2:5] = -F, -(y - cy) * F, (x - cx) * F  # the pull acts at the foot, MuJoCo wants it at the middle of the body

        def step(self):
            super().step()
            self.hold()

        def restore(self):
            super().restore()
            self.now, self.low, self.sunk, self.pull = dict.fromkeys(self.feet, 0.0), dict.fromkeys(self.feet), dict.fromkeys(self.feet, 0.0), dict.fromkeys(self.feet, 0.0)
    return SoftGround


def shelter(wet, z, frm):
    """How much of the wind is left behind the solid blocks, cell by cell on a 20 cm grid. A block of height H shelters about 10 H downwind."""
    q, W = max(1, int(0.2 / wet.cell + 0.5)), TABLE["wind"]
    nx, ny, c = math.ceil(wet.nx / q), math.ceil(wet.ny / q), wet.cell * q
    H, s, ux, uy = np.zeros((ny, nx)), np.zeros((ny, nx)), math.cos(frm * math.pi / 180), math.sin(frm * math.pi / 180)
    for b in wet.boxes:
        r = math.hypot(b[2], b[3])
        X, Y = (r, r) if len(b) > 6 and b[6] else (b[2], b[3])
        h = b[5] - z[wet.at(b[0] + 1e-4, b[1] + 1e-4)]
        j0, j1 = max(0, math.floor((b[1] - Y - wet.y0) / c + 1e-3)), min(ny - 1, math.floor((b[1] + Y - wet.y0) / c - 1e-3))
        i0, i1 = max(0, math.floor((b[0] - X - wet.x0) / c + 1e-3)), min(nx - 1, math.floor((b[0] + X - wet.x0) / c - 1e-3))
        if j1 >= j0 and i1 >= i0:
            H[j0:j1 + 1, i0:i1 + 1] = np.maximum(H[j0:j1 + 1, i0:i1 + 1], h)
    y, x = np.mgrid[:ny, :nx]
    for k in range(1, 61):
        a, b = np.floor(x + 0.5 + k * ux).astype(int), np.floor(y + 0.5 + k * uy).astype(int)
        t = (a >= 0) & (b >= 0) & (a < nx) & (b < ny)
        h = np.zeros((ny, nx))
        h[t] = H[b[t], a[t]]
        with np.errstate(divide="ignore"):
            s = np.maximum(s, np.where(h > 0.3, W["shade"] * np.exp(-k * c / (W["reach"] * np.maximum(h, 1e-9))), 0))
    return 1 - s, c


class Wind:
    """Mean wind by the log law, gusts, shelter behind blocks, and the push on the robot."""

    def __init__(self, w, box, leg, kind, wet, z):  # box: low and high corner of the trunk in its own axes
        self.w, self.wet, W = w, wet, TABLE["wind"]
        a, b = np.array(box, float)
        l = np.maximum(0.02, b - a)
        side = {"quad": 4, "biped": 2}.get(kind, 0) * W["leg"] * leg * leg  # legs: `leg` of their length wide. From the front one hides the other on four legs. A trunk fills `fill` of its box
        self.area, self.mid = np.array([W["fill"] * l[1] * l[2] + (0.5 if kind == "quad" else 1) * side, W["fill"] * l[0] * l[2] + side, W["fill"] * l[0] * l[1]]), (a + b) / 2
        self.ustar = W["kappa"] * w["wind"] / math.log(10 / W["z0"])
        self.sig = [v * self.ustar * w["gust"] for v in W["gust"]]
        self.rho = 1.225 * 288.15 / (273.15 + w["temp"])
        t = w["from"] * math.pi / 180
        self.to = -math.cos(t), -math.sin(t)
        self.shade, self.c = shelter(wet, z, w["from"]) if w["wind"] > 0 else (None, 1)
        self.restart()

    def restart(self):
        self.dice = Dice(self.w["seed"] * 7919 + 17)
        self.s = [self.dice.n() for _ in range(3)]
        self.v, self.F, self.part = np.zeros(3), np.zeros(3), 1.0

    def mean(self, h):
        W = TABLE["wind"]
        return self.ustar / W["kappa"] * math.log(max(h, 2 * W["z0"]) / W["z0"])

    def blow(self, dt, x, y, h):
        """dt later, at x, y, h over the ground: a gust is about `length` h^0.35 metres long and passes with the mean wind."""
        if not self.w["wind"] > 0:
            return self.v
        U, W, s = self.mean(h), TABLE["wind"], self.s
        T = max(0.2, W["length"] * h**0.35 * W["z0"] ** -0.063 / U)
        for i, t in enumerate((T, 0.3 * T, 0.1 * T)):
            a = math.exp(-dt / t)
            s[i] = a * s[i] + math.sqrt(1 - a * a) * self.dice.n()
        ny, nx = self.shade.shape
        i = min(nx - 1, max(0, math.floor((x - self.wet.x0) / self.c)))
        j = min(ny - 1, max(0, math.floor((y - self.wet.y0) / self.c)))
        p = self.part = float(self.shade[j, i])
        along = max(-0.2 * U, U + self.sig[0] * s[0])  # the wind near the ground hardly ever turns right round
        across = self.sig[1] * s[1]
        tx, ty = self.to
        self.v = np.array([p * (along * tx - across * ty), p * (along * ty + across * tx), p * self.sig[2] * s[2] * min(1, h)])
        return self.v

    def push(self, v, R):
        """Push on a body that moves with v and is turned by R, in world axes."""
        r = self.v - v
        self.F = R @ (0.5 * self.rho * TABLE["wind"]["cd"] * self.area * np.linalg.norm(r) * (R.T @ r))
        return self.F


class Weather:
    """All of it on one MuJoCo model. Works on any model whose ground and blocks belong to the world body and whose robot has a free joint first."""
    EVERY = 5

    def __init__(self, m, d, wet, z, box, leg, kind, soil=None):  # z: heights with the snow on top
        self.m, self.d, self.wet, self.z, self.robot, self.soil = m, d, wet, z, (box, leg, kind), soil
        own = m.geom_bodyid > 0
        self.own = np.nonzero(own)[0]
        self.root = int(m.jnt_bodyid[0])
        m.geom_friction[~own, 0] = 0.01  # MuJoCo takes the larger friction of two things that touch: the ground steps back, the robot's parts carry the value of the cell they are over
        self.set()

    def set(self):
        """After wet.set(...): only for weather that leaves the shape of the ground as it is (no other snow depth, no freezing of puddles)."""
        self.w = self.wet.w
        self.wind = Wind(self.w, *self.robot, self.wet, self.z)
        if self.soil:
            self.soil.change()
        self.restart()

    def restart(self):
        self.wind.restart()
        self.k = 0
        self.slid, self.was = np.zeros(len(self.own), bool), self.d.geom_xpos[self.own, :2].copy()
        self.feel()

    def feel(self):
        """Friction of every part from the cell it is over. On ice a part that rests holds better than one that slides: it lets go above 15 cm/s and holds again below 5."""
        w, p = self.wet, self.d.geom_xpos[self.own]
        i = np.clip(np.floor((p[:, 0] - w.x0) / w.cell).astype(int), 0, w.nx - 1)
        j = np.clip(np.floor((p[:, 1] - w.y0) / w.cell).astype(int), 0, w.ny - 1)
        mu = w.mu[j, i]
        on = w.icy[j, i]
        if on.any():
            v = np.hypot(*(p[:, :2] - self.was).T) / (self.m.opt.timestep * self.EVERY)
            self.slid = np.where(on & (v > 0.15), True, np.where(on & (v < 0.05), False, self.slid))
            mu = np.where(on & ~self.slid, mu * w.stick, mu)
        self.was = p[:, :2].copy()
        self.m.geom_friction[self.own, 0] = np.maximum(0.01, mu)

    def step(self):  # after every mj_step
        self.k += 1
        if (self.k - 1) % self.EVERY:
            return
        self.feel()
        if not self.w["wind"] > 0:
            return
        d, b = self.d, self.root
        p, R = d.qpos[:3], np.zeros(9)
        mujoco.mju_quat2Mat(R, d.qpos[3:7])
        R = R.reshape(3, 3)
        self.wind.blow(self.m.opt.timestep * self.EVERY, p[0], p[1], max(0.05, p[2] - self.z[self.wet.at(p[0], p[1])]))
        F = self.wind.push(d.qvel[:3], R)
        d.xfrc_applied[b, :3], d.xfrc_applied[b, 3:] = F, np.cross(p + R @ self.wind.mid - d.xipos[b], F)  # at the middle of the trunk

    def now(self):
        """What the robot meets right now."""
        k, w = self.wet.at(*self.d.qpos[:2]), self.wet
        return dict(mu=float(w.mu[k]), surface=CLASSES[w.cls[k]], film_mm=float(w.film[k]), pond_m=float(w.pond[k]), wind=self.wind.v.copy(), push=self.wind.F.copy(),
                    sheltered=1 - self.wind.part, pull=max(self.soil.pull.values()) if self.soil else 0.0)


def surface_of(folder, shape, surface=None):
    """The surface class of every cell: ground_surface.gz of the package, or one name for the whole ground."""
    f = Path(folder) / "ground_surface.gz"
    if surface is None and f.exists():
        return np.frombuffer(gzip.decompress(f.read_bytes()), "u1").reshape(shape)
    if surface is None:
        import warnings
        warnings.warn('ground_surface.gz is missing: all of the ground counts as dirt. Give Env(surface="gravel") or another of ' + ", ".join(CLASSES))
    return np.full(shape, CLASSES.index(surface or "dirt"), np.uint8)
