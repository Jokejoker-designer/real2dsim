# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Which surface every cell of a ground is made of, for the weather. Works on any ground in the format of the site, also one made from video.

  python tools/surface_map.py site/data loi-da --path gravel --around grass --rock
  python tools/surface_map.py <folder> <id>                      nothing known about the place: path = dirt, around = grass

Reads <id>.json, <id>.bin.gz, <id>.jpg, writes <id>.surface.gz (one byte per cell, first row = smallest y) and the choice into <id>.json ("surface").
Only colours are used, and only where a picture saw the ground: green is grass, warm brown is leaves (when --leaves), the rest is the path.
Cells no picture saw take the nearest seen cell within 60 cm, further out they are `around`. It is a guess from pictures, not a measurement, and the page says so.
--rock: rough places of the path are embedded rock instead of loose stones."""
import argparse
import gzip
import json
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
CLASSES = json.loads((HERE / "weather_table.json").read_text(encoding="utf-8"))["classes"]


def classify(z, state, rgb, seen, path, around, leaves=False, rock=False):
    """z in m, rgb 0..255 per cell, seen: cells with a colour of their own. Returns class numbers."""
    n = CLASSES.index
    soft = cv2.GaussianBlur(np.where(seen[..., None], rgb, 0).astype(np.float32), (0, 0), 1.2)
    w = cv2.GaussianBlur(seen.astype(np.float32), (0, 0), 1.2)
    c = soft / np.maximum(w, 1e-3)[..., None]
    s = c.sum(2) + 1e-3
    r, g, b = (c[..., i] / s for i in range(3))
    green = 2 * g - r - b
    warm = r - b
    out = np.full(z.shape, n(path), np.uint8)
    lawn = green > max(0.045, float(np.median(green[seen])) + 0.05 if seen.any() else 0)  # cameras shift all colours: green counts against the usual colour here
    out[lawn] = n("grass")
    if leaves and (seen & ~lawn).any():  # two heaps of colours, grey stones and brown leaves: cut where the two are furthest apart (Otsu)
        v = np.clip((warm[seen & ~lawn] + 0.3) / 0.6 * 255, 0, 255).astype(np.uint8)
        cut = cv2.threshold(v, 0, 255, cv2.THRESH_OTSU)[0] / 255 * 0.6 - 0.3
        out[(warm > cut) & ~lawn] = n("leaves")
    if rock:
        k = state > 0
        f = np.where(k, z, 0).astype(np.float32)
        m = cv2.blur(k.astype(np.float32), (7, 7)) + 1e-6
        mean = cv2.blur(f, (7, 7)) / m
        rough = np.sqrt(np.maximum(0, cv2.blur(np.where(k, (z - mean) ** 2, 0).astype(np.float32), (5, 5)) / (cv2.blur(k.astype(np.float32), (5, 5)) + 1e-6)))
        out[(out == n(path)) & (rough > 0.018)] = n("rock")
    # one stray cell is noise of the picture: the most frequent class of 5 x 5 seen cells wins
    votes = np.stack([cv2.blur(((out == i) & seen).astype(np.float32), (5, 5)) for i in range(len(CLASSES))])
    out = np.where(seen, votes.argmax(0), 255).astype(np.uint8)
    d, lab = cv2.distanceTransformWithLabels((~seen).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    of = np.zeros(lab.max() + 1, np.uint8)
    of[lab[seen]] = out[seen]
    return np.where(seen, out, np.where(d <= 12, of[lab], n(around))).astype(np.uint8)


def make(folder, gid, path=None, around=None, leaves=False, rock=False):
    folder = Path(folder)
    meta = json.loads((folder / f"{gid}.json").read_text(encoding="utf-8"))
    nx, ny = meta["nx"], meta["ny"]
    raw = gzip.decompress((folder / f"{gid}.bin.gz").read_bytes())
    z = np.frombuffer(raw, "<i2", nx * ny).reshape(ny, nx) / 1000
    state = np.frombuffer(raw, "u1", nx * ny, 2 * nx * ny).reshape(ny, nx)
    img = cv2.imdecode(np.frombuffer((folder / f"{gid}.jpg").read_bytes(), "u1"), cv2.IMREAD_COLOR)[::-1, :, ::-1]  # first row = largest y in the file
    full = cv2.resize(img, (nx * 2, ny * 2), interpolation=cv2.INTER_AREA).astype(np.float32)
    v, k = np.unique((full.reshape(-1, 3) // 2).astype(int) @ [1 << 16, 1 << 8, 1], return_counts=True)
    top = int(v[k.argmax()])  # cells without a colour of their own are painted in one flat tone
    flat = np.array([top >> 16, top >> 8 & 255, top & 255]) * 2 + 1
    own = (np.abs(full - flat).max(2) > 9) if k.max() > 0.2 * k.sum() else np.ones(full.shape[:2], bool)
    rgb = cv2.resize(full, (nx, ny), interpolation=cv2.INTER_AREA)
    seen = (own.reshape(ny, 2, nx, 2).sum((1, 3)) >= 3) & (state > 0)
    was = meta.get("surface") or {}
    m, lab, stat, _ = cv2.connectedComponentsWithStats(seen.astype(np.uint8), connectivity=8)
    seen &= np.r_[False, stat[1:, cv2.CC_STAT_AREA] >= 200][lab]  # islands under half a square metre are leaves and posts seen from the side, not ground
    pick = {"path": path or was.get("path", "dirt"), "around": around or was.get("around", "grass"), "leaves": bool(leaves or was.get("leaves")), "rock": bool(rock or was.get("rock"))}
    cls = classify(z, state, rgb, seen, **pick)
    (folder / f"{gid}.surface.gz").write_bytes(gzip.compress(cls.tobytes(), 9, mtime=0))
    k = state > 0
    share = {CLASSES[i]: round(100 * float((cls[k] == i).mean()), 1) for i in np.unique(cls[k])}
    meta["surface"] = pick | {"share": share, "seen_pct": round(100 * float(seen[k].mean()), 1)}
    (folder / f"{gid}.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return cls, meta["surface"]


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder")
    p.add_argument("id")
    p.add_argument("--path", choices=CLASSES)
    p.add_argument("--around", choices=CLASSES)
    p.add_argument("--leaves", action="store_true")
    p.add_argument("--rock", action="store_true")
    a = p.parse_args()
    print(a.id, make(a.folder, a.id, a.path, a.around, a.leaves, a.rock)[1])
