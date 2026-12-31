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
"""How much a real Hesai XT32 scatters, from public scans: the numbers for xt32 in site/lib/measured.js.   python test/xt32_noise.py <dlio_hesai_points_undistorted.tar> [more of them]   (numpy and numba)
The files are in every recording of the GrandTour data set, ETH Zurich, CC BY-SA 4.0: https://grand-tour.leggedrobotics.com/
How, fixed before the first run: nine neighbouring points of one channel, channels that look level or up (walls, not ground), 2 to 15 m away. A parabola is fitted to the distance over the angle, what is left is the noise. Rough walls add to it, so the lower quarter is the one to use."""
import json, struct, sys, tarfile, numba as nb, numpy as np
N = 9
@nb.njit(cache=False)
def lz4(s, d):  # unpacks one block of lz4
    i = j = 0
    while i < len(s):
        t = s[i]; i += 1; k = t >> 4
        if k == 15:
            while True:
                b = s[i]; i += 1; k += b
                if b != 255: break
        for _ in range(k): d[j] = s[i]; i += 1; j += 1
        if i >= len(s): break
        o = int(s[i]) | int(s[i + 1]) << 8; i += 2; m = t & 15
        if m == 15:
            while True:
                b = s[i]; i += 1; m += b
                if b != 255: break
        for _ in range(m + 4): d[j] = d[j - o]; j += 1
    return j
def unpack(b, first=None):  # blosc 1 with lz4 and shuffled bytes. first: only that many bytes from the start
    fl, ts = b[2], b[3]; size, bs, _ = struct.unpack("<3i", b[4:16]); B = np.frombuffer(b, "u1")
    if fl & 2: return B[16:16 + size]
    k = -(-size // bs); at = np.frombuffer(b, "<i4", k, 16); out = np.empty(size, "u1")
    for q in range(k if first is None else min(k, -(-first // bs))):
        n = min(bs, size - q * bs); p = int(at[q]); parts = 1 if fl & 16 or n < bs or ts > 16 or bs // ts < 128 else ts; u = np.empty(n, "u1"); w = n // parts
        for a in range(parts):
            c = struct.unpack_from("<i", b, p)[0]; p += 4; z = B[p:p + c]; p += c
            if c == w: u[a * w:(a + 1) * w] = z
            else: assert lz4(z, u[a * w:(a + 1) * w]) == w
        if fl & 1: e = n // ts; u = np.concatenate([u[:e * ts].reshape(ts, e).T.reshape(-1), u[e * ts:]])
        out[q * bs:q * bs + n] = u
    return out if first is None else out[:first]
def scans(path, chunk=1, every=24):
    with tarfile.open(path) as t:
        read = lambda n: t.extractfile("dlio_hesai_points_undistorted/" + n).read(); shape = json.loads(read("points/.zarray"))["chunks"]
        P = unpack(read(f"points/{chunk}.0.0")).view("<f4").reshape(shape); n = unpack(read("valid/0.0"), 4 * 256 * (chunk + 1)).view("<u4")
        for i in range(0, 256, every): yield P[i, :int(n[chunk * 256 + i])].astype(float)
def noise(p):  # [distance, scatter] of every piece of wall in one scan
    r = np.linalg.norm(p, axis=1); p, r = p[r > 1], r[r > 1]; up = np.degrees(np.arcsin(p[:, 2] / r)); out = [np.zeros((0, 2))]
    for e in range(16):
        k = np.abs(up - e) < .3; a, q = np.degrees(np.arctan2(p[k, 1], p[k, 0])), r[k]
        if len(q) < 50: continue
        o = np.argsort(a); A, Q = (np.lib.stride_tricks.sliding_window_view(v[o], N)[::N] for v in (a, q)); d = np.diff(A, axis=1)
        ok = (d.min(1) > .1) & (d.max(1) < .26) & (Q.min(1) > 2) & (Q.max(1) < 15) & (np.ptp(Q, axis=1) < .3)
        out += [[[v.mean(), (((v - np.polyval(np.polyfit(u - u.mean(), v, 2), u - u.mean())) ** 2).sum() / (N - 3)) ** .5]] for u, v in zip(A[ok], Q[ok])]
    return np.vstack(out)
W = np.vstack([noise(p) for f in sys.argv[1:] for p in scans(f)]); print(len(W), "pieces of wall")
for lo, hi in [(2, 5), (5, 8), (8, 11), (11, 15)]:
    k = (W[:, 0] >= lo) & (W[:, 0] < hi); s = 1000 * W[k, 1]; h = np.histogram(s, np.arange(41))[0]; print(f"{lo} to {hi} m, on average {W[k, 0].mean():.1f}: {len(s)} pieces, lower quarter {np.percentile(s, 25):.1f} mm, middle {np.percentile(s, 50):.1f} mm, most often {h.argmax()} to {h.argmax() + 1} mm")
