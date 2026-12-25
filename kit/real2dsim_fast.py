# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""The rays of real2dsim_sensors.py as compiled code. Used by itself when numba is there:   pip install numba
The first readings then wait while numba compiles, the result is kept in __pycache__. It uses half of the cores; set NUMBA_NUM_THREADS before starting python for another number.
Same steps and same answers as Field.ray and Dots.ray over there: change both or none."""
import os
from math import floor, inf, sqrt

import numba
import numpy as np

SHARE = 1000  # more rays than this are shared by several cores
if "NUMBA_NUM_THREADS" not in os.environ:
    numba.set_num_threads(max(1, numba.config.NUMBA_NUM_THREADS // 2))


@numba.njit(cache=True, error_model="numpy")
def field_ray(ox, oy, oz, dx, dy, dz, most, nx, ny, c, x0, y0, z, seen, lo4, hi4, lo2, hi2):
    ou, ov = (ox - x0) / c, (oy - y0) / c
    du, dv = dx / c, dy / c
    du, dv = du if du != 0 else 1e-300, dv if dv != 0 else 1e-300
    iu, iv = 1 / du, 1 / dv
    a, b, e, f = -ou * iu, (nx - 1 - ou) * iu, -ov * iv, (ny - 1 - ov) * iv
    t, end = max(min(a, b), min(e, f), 0.0), min(max(a, b), max(e, f), most)
    if not t < end:
        return most, 1.0
    i = int(min(max(floor(ou + du * (t + 1e-9)), 0), nx - 2))
    j = int(min(max(floor(ov + dv * (t + 1e-9)), 0), ny - 2))
    pu, pv = int(du > 0), int(dv > 0)
    while True:
        za, s = oz + dz * t, 0
        for q in (4, 2):  # nothing of the ground in this big block at the height of the ray: jump over it
            bi, bj = i >> q, j >> q
            zb = oz + dz * min((((bi + pu) << q) - ou) * iu, (((bj + pv) << q) - ov) * iv, end)
            lo, hi = (lo4[bj, bi], hi4[bj, bi]) if q == 4 else (lo2[bj, bi], hi2[bj, bi])
            if min(za, zb) > hi or max(za, zb) < lo:
                s = q
                break
        bi, bj = (i >> s) << s, (j >> s) << s
        eu, ev = (bi + (pu << s) - ou) * iu, (bj + (pv << s) - ov) * iv
        e = min(eu, ev, end)
        k = j * nx + i
        if s == 0 and seen[k] and seen[k + nx + 1]:
            p, r, q, x = z[k], z[k + 1], z[k + nx], z[k + nx + 1]
            zb = oz + dz * e
            if min(za, zb) <= max(p, q, r, x) and max(za, zb) >= min(p, q, r, x):
                u, v, best, up = ou - i, ov - j, inf, 1.0
                for side in (1, -1):
                    gu, gv = (r - p, x - r) if side == 1 else (x - q, q - p)
                    if not seen[k + 1 if side == 1 else k + nx]:
                        continue
                    d = dz - gu * du - gv * dv
                    d = d if d != 0 else 1e-300
                    h = (p + gu * u + gv * v - oz) / d
                    if t - 1e-7 <= h <= e + 1e-7 and side * (u + du * h - v - dv * h) >= -1e-6 and h < best:
                        best, up = h, abs(d) / sqrt((gu / c) ** 2 + (gv / c) ** 2 + 1)
                if best < inf:
                    return (best, up) if best < most else (most, 1.0)
        if not e < end:
            return most, 1.0
        m = (1 << s) - 1
        if eu <= ev:
            i, j = bi + (1 << s if pu else -1), int(min(max(floor(ov + dv * e), bj), bj + m))
        else:
            i, j = int(min(max(floor(ou + du * e), bi), bi + m)), bj + (1 << s if pv else -1)
        if i < 0 or i > nx - 2 or j < 0 or j > ny - 2:
            return most, 1.0
        t = e


@numba.njit(cache=True, error_model="numpy", inline="always")
def cube(x, size, lo, hi):  # the cube a place lies in, kept inside lo to hi - 1
    return np.int64(min(max(floor(x / size), lo), hi - 1))


@numba.njit(cache=True, error_model="numpy")
def dots_ray(ox, oy, oz, dx, dy, dz, most, size, corner, bricks, gap, far, of, more, P, r2):
    x, y, z, nx, ny, nz = ox - corner[0], oy - corner[1], oz - corner[2], bricks[0], bricks[1], bricks[2]
    ix, iy, iz = 1 / (dx if dx != 0 else 1e-300), 1 / (dy if dy != 0 else 1e-300), 1 / (dz if dz != 0 else 1e-300)
    px, py, pz = ix > 0, iy > 0, iz > 0
    ax, bx, ay, by, az, bz = -x * ix, (4 * nx * size - x) * ix, -y * iy, (4 * ny * size - y) * iy, -z * iz, (4 * nz * size - z) * iz
    t, end = max(min(ax, bx), min(ay, by), min(az, bz), 0.0), min(max(ax, bx), max(ay, by), max(az, bz), most)
    if not t < end:
        return most
    i, j, k = cube(x + dx * (t + 1e-7), size, 0, 4 * nx), cube(y + dy * (t + 1e-7), size, 0, 4 * ny), cube(z + dz * (t + 1e-7), size, 0, 4 * nz)
    while True:
        b = ((k >> 2) * ny + (j >> 2)) * nx + (i >> 2)
        g = np.int64(gap[b])
        if g == 0:
            n, best = of[64 * (far[b] - 1) + ((k & 3) << 4 | (j & 3) << 2 | i & 3)], most
            while n:  # the nearest point of the first cube with a hit
                p0, p1, p2 = P[n - 1, 0] - ox, P[n - 1, 1] - oy, P[n - 1, 2] - oz
                h = p0 * dx + p1 * dy + p2 * dz
                if 0.02 < h < best and p0 * p0 + p1 * p1 + p2 * p2 - h * h < r2[n - 1]:
                    best = h
                n = more[n - 1]
            if best < most:
                return best
            i0, j0, k0, i1, j1, k1 = i, j, k, i + 1, j + 1, k + 1
        else:
            i0, j0, k0, i1, j1, k1 = ((i >> 2) - g + 1) << 2, ((j >> 2) - g + 1) << 2, ((k >> 2) - g + 1) << 2, ((i >> 2) + g) << 2, ((j >> 2) + g) << 2, ((k >> 2) + g) << 2
        ex, ey, ez = ((i1 if px else i0) * size - x) * ix, ((j1 if py else j0) * size - y) * iy, ((k1 if pz else k0) * size - z) * iz
        e = min(ex, ey, ez)
        if not e < end:
            return most
        if g:
            i, j, k = cube(x + dx * e, size, i0, i1), cube(y + dy * e, size, j0, j1), cube(z + dz * e, size, k0, k1)
        if ex <= ey and ex <= ez:
            i = i1 if px else i0 - 1
            if i < 0 or i >= 4 * nx:
                return most
        elif ey <= ez:
            j = j1 if py else j0 - 1
            if j < 0 or j >= 4 * ny:
                return most
        else:
            k = k1 if pz else k0 - 1
            if k < 0 or k >= 4 * nz:
                return most
        t = e


@numba.njit(cache=True)
def field_one(o, D, most, out, face, *f):
    for n in range(len(D)):
        out[n], face[n] = field_ray(o[0], o[1], o[2], D[n, 0], D[n, 1], D[n, 2], most[n], *f)


@numba.njit(cache=True, parallel=True)
def field_all(o, D, most, out, face, *f):
    for n in numba.prange(len(D)):
        out[n], face[n] = field_ray(o[0], o[1], o[2], D[n, 0], D[n, 1], D[n, 2], most[n], *f)


@numba.njit(cache=True)
def dots_one(o, D, most, out, *f):
    for n in range(len(D)):
        out[n] = dots_ray(o[0], o[1], o[2], D[n, 0], D[n, 1], D[n, 2], most[n], *f)


@numba.njit(cache=True, parallel=True)
def dots_all(o, D, most, out, *f):
    for n in numba.prange(len(D)):
        out[n] = dots_ray(o[0], o[1], o[2], D[n, 0], D[n, 1], D[n, 2], most[n], *f)


@numba.njit(cache=True)
def near(dx, dy, dz, c, r2):
    for g in range(len(c)):
        h, q = c[g, 0] * dx + c[g, 1] * dy + c[g, 2] * dz, c[g, 0] ** 2 + c[g, 1] ** 2 + c[g, 2] ** 2
        if q <= r2[g] or (h > 0 and q - h * h <= r2[g]):
            return True
    return False


@numba.njit(cache=True)
def near_one(D, c, r2, out):
    for n in range(len(D)):
        out[n] = near(D[n, 0], D[n, 1], D[n, 2], c, r2)


@numba.njit(cache=True, parallel=True)
def near_all(D, c, r2, out):
    for n in numba.prange(len(D)):
        out[n] = near(D[n, 0], D[n, 1], D[n, 2], c, r2)


def maybe(D, c, r):
    """Numbers of the rays that meet the ball round any of these shapes. A shape without a size counts as endless."""
    out = np.empty(len(D), np.bool_)
    (near_all if len(D) > SHARE else near_one)(np.ascontiguousarray(D, float), np.ascontiguousarray(c, float), np.where(r > 0, (r + 1e-6) ** 2, inf), out)
    return np.nonzero(out)[0]


def field(F, o, D, most):
    out, face, ((_, lo4, hi4), (_, lo2, hi2)) = np.empty(len(D)), np.empty(len(D)), F.blocks
    (field_all if len(D) > SHARE else field_one)(np.asarray(o, float), np.ascontiguousarray(D, float), most, out, face, F.nx, F.ny, F.c, F.x0, F.y0, F.z, F.seen, lo4, hi4, lo2, hi2)
    return out, face


def dots(F, o, D, most):
    out = np.empty(len(D))
    (dots_all if len(D) > SHARE else dots_one)(np.asarray(o, float), np.ascontiguousarray(D, float), most, out, F.v, F.o, F.b, F.gap, F.far, F.of, F.more, F.P, F.r2)
    return out
