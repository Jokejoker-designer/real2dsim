# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: Apache-2.0
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https:#www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""Checks what real2Dsim said about a fall, without any code of real2Dsim.

  pip install mujoco numpy scipy                     and for --policy: pip install onnxruntime
  python check_run.py real2dsim_check.zip
  python check_run.py real2dsim_check.zip --policy walk.onnx

1. Physics: the official MuJoCo for Python gets the same scene, the same start and the same commands to the joints, and computes the run itself.
   It does so in pieces of half a second: every piece starts where the page was and must end where the page was next. In one go the last digits
   of rounding grow, and commands written down beforehand cannot catch a robot that balances. How far one go holds is printed as well.
2. Network: onnxruntime gets the numbers the policy was given on the page and must answer the same.
3. Statistics: scipy works out again how likely each difference is by luck.
What is not checked here: whether the scene, the grip and the motors are like those of a real robot. No program can tell that from this file."""
import argparse, csv, io, json, pathlib, sys, tempfile, zipfile
import numpy as np, mujoco


SAME = 1e-4  # m and rad. MuJoCo stops solving a contact at 1e-8, so two builds may differ by that much in one step, and a light ankle makes more of it within half a second
ALLOWED_MODEL_KEYS = frozenset({
    "actuator_gainprm", "actuator_biasprm", "actuator_forcerange", "geom_friction",
    "dof_damping", "dof_armature", "dof_frictionloss", "hfield_data",
})
MAX_ZIP_ENTRIES = 256
MAX_ZIP_BYTES = 200 * 1024 * 1024


def apply_model(m, q):
    for k, v in q.items():
        if k not in ALLOWED_MODEL_KEYS:
            raise ValueError(f"Unsupported MjModel attribute in start.json: {k}")
        arr = getattr(m, k)
        arr[:] = np.array(v, dtype=arr.dtype).reshape(arr.shape)


def safe_extract(zf, dest_dir):
    dest = pathlib.Path(dest_dir).resolve()
    infos = zf.infolist()
    if len(infos) > MAX_ZIP_ENTRIES:
        raise ValueError(f"Archive has too many entries ({len(infos)} > {MAX_ZIP_ENTRIES}).")
    if sum(max(0, i.file_size) for i in infos) > MAX_ZIP_BYTES:
        raise ValueError(f"Archive uncompressed size exceeds {MAX_ZIP_BYTES} bytes.")
    written = 0
    for info in infos:
        raw_name = info.filename.replace("\\", "/")
        if raw_name.startswith("/") or "\x00" in raw_name:
            raise ValueError(f"Unsafe archive member path: {info.filename!r}")
        if (info.external_attr >> 16) & 0o170000 == 0o120000:
            raise ValueError(f"Symlinks are not allowed in archive: {info.filename!r}")
        parts = pathlib.PurePosixPath(raw_name).parts
        if any(p == ".." for p in parts):
            raise ValueError(f"Path traversal in archive: {info.filename!r}")
        target = (dest / pathlib.Path(*parts)).resolve() if parts else dest
        if not target.is_relative_to(dest):
            raise ValueError(f"Archive member escapes destination: {info.filename!r}")
        if info.is_dir():
            target.mkdir(parents=True, exist_ok=True)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        with zf.open(info, "r") as src, open(target, "wb") as dst:
            while True:
                chunk = src.read(65536)
                if not chunk:
                    break
                written += len(chunk)
                if written > MAX_ZIP_BYTES:
                    raise ValueError(f"Archive decompressed output exceeds {MAX_ZIP_BYTES} bytes.")
                dst.write(chunk)


def table(path):
    with open(path, newline="") as f:
        rows = list(csv.reader(f))
    return rows[0], np.array(rows[1:], dtype=float)


def ground_at(m, x, y):
    g = 0; h = m.geom_dataid[g]; nr, nc = m.hfield_nrow[h], m.hfield_ncol[h]; rx, ry, top, _ = m.hfield_size[h]; px, py, pz = m.geom_pos[g]
    z = m.hfield_data[m.hfield_adr[h]:m.hfield_adr[h] + nr * nc].reshape(nr, nc); j = (x - px + rx) / (2 * rx) * (nc - 1); i = (y - py + ry) / (2 * ry) * (nr - 1)
    return pz + top * z[int(np.clip(round(i), 0, nr - 1)), int(np.clip(round(j), 0, nc - 1))]


def replay(folder, whole=False):
    """Steps official MuJoCo through one saved run. whole: in one go, without starting every half second anew."""
    o = json.loads((folder / "start.json").read_text(encoding="utf8")); m = mujoco.MjModel.from_xml_path(str(folder / "scene.xml")); d = mujoco.MjData(m)
    apply_model(m, o["model"]); every = mujoco.mjtState.mjSTATE_INTEGRATION; want = mujoco.mj_stateSize(m, every)
    if want != len(o["state"]): raise SystemExit(f"This MuJoCo ({mujoco.__version__}) keeps {want} numbers per state, the page kept {len(o['state'])}. Install mujoco=={o['mujoco']}.")
    mujoco.mj_setState(m, d, np.array(o["state"], dtype=float), every); n = len(o["joints"]); at, path, full = ({int(r[0]): r[1:] for r in table(folder / f)[1]} for f in ("drive.csv", "path.csv", "states.csv")); later = {q["step"]: q["model"] for q in o["changes"]}
    low, fell, worst, off = 0.0, None, np.zeros(2), None
    for k in range(o["steps"]):
        if k in later: apply_model(m, later[k])
        if k in at:
            r = at[k]; d.ctrl[:n] = r[:n]; d.xfrc_applied[1] = r[n:n + 6]
            if o["geoms"]: m.geom_friction[o["geoms"], 0] = r[n + 6:]
        mujoco.mj_step(m, d); k += 1
        if k in path:
            q = path[k]; gap = np.array([np.abs(d.qpos[:3] - q[:3]).max(), np.abs(d.qpos[7:7 + n] - q[7:7 + n]).max()]); worst = np.maximum(worst, gap)
            if off is None and gap.max() > 1e-3: off = k * .002
        if k % 50 == 0:  # down: the trunk leans more than 60 degrees or hangs lower than 30 % of its height, for 0.4 s
            up = d.xmat[1].reshape(3, 3)[2, 2]; low = low + .1 if up < .5 or d.qpos[2] - ground_at(m, *d.qpos[:2]) < .3 * o["height"] else 0
            if low > .39 and fell is None: fell = k * .002
        if k in full and not whole: mujoco.mj_setState(m, d, full[k], every)
    return o, worst, off, fell


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument("file"); a.add_argument("--policy", help="the .onnx file, to compare its answers"); a = a.parse_args(); root = pathlib.Path(a.file); bad = 0
    if root.is_file():
        t = tempfile.TemporaryDirectory()
        with zipfile.ZipFile(io.BytesIO(root.read_bytes())) as zf:
            safe_extract(zf, t.name)
        root = pathlib.Path(t.name)
    res = json.loads((root / "result.json").read_text(encoding="utf8")); print(f"MuJoCo {mujoco.__version__} for Python, numpy {np.__version__}\n\nPhysics")
    for f in sorted(root.glob("*/start.json")):
        o, worst, _, fell = replay(f.parent); same = (fell is not None) == o["fell"] and worst.max() < SAME; bad += not same; _, _, off, once = replay(f.parent, whole=True)
        print(f"  {f.parent.name:<22} page: {'fell' if o['fell'] else 'stayed up'} | here: {f'fell, down at {fell:.1f} s of the recording' if fell else 'stayed up'} | {'SAME' if same else 'DIFFERENT'}")
        print(f"  {'':<22} largest difference in {o['steps'] * .002:.1f} s: trunk {worst[0]:.1e} m, joints {worst[1]:.1e} rad | in one go: {'fell' if once else 'stayed up'}, {'never more than 1 mm or 1 mrad away' if off is None else f'more than 1 mm or 1 mrad away from {off:.1f} s on'}")
    if a.policy:
        import onnxruntime as ort
        print(f"\nNetwork, onnxruntime {ort.__version__}"); s = ort.InferenceSession(a.policy, providers=["CPUExecutionProvider"]); inp = s.get_inputs()[0]
        for f in sorted(root.glob("*/policy.csv")):
            o = json.loads((f.parent / "start.json").read_text(encoding="utf8")); _, x = table(f); k = o["inputs"]; mine = np.array([np.ravel(s.run(None, {inp.name: r[1:1 + k].astype(np.float32).reshape(1, -1)})[0]) for r in x]); page = x[:, 1 + k:]; gap = np.abs(mine[:, :page.shape[1]] - page).max(); ok = gap < 1e-4 * max(1, np.abs(page).max()); bad += not ok
            print(f"  {f.parent.name:<22} {len(x)} answers, max_abs_diff {gap:.1e}, largest answer {np.abs(page).max():.2f} | {'SAME' if ok else 'DIFFERENT'}")
    if res.get("tests"):
        from scipy.stats import fisher_exact
        print("\nStatistics, scipy.stats.fisher_exact, one side")
        for t in res["tests"] + res.get("parts", []) + [q for q in (res.get("all"), res.get("best")) if q]:
            b = res["control"] if t["down"] else res["base"]; n, k = len(b["runs"]), len(t["runs"]); B, K = sum(r["fell"] for r in b["runs"][:n]), sum(r["fell"] for r in t["runs"])
            if t["is"] != "guilty": print(f"  without {t['id']:<12} {K} of {k} fell, page says {t['is']}"); continue
            p = fisher_exact([[B, n - B], [K, k - K]], alternative="greater")[1]; ok = abs(p - t["p"]) < 1e-9; bad += not ok; print(f"  without {t['id']:<12} {K} of {k} fell, with it {B} of {n} | p here {p:.2e}, page {t['p']:.2e} | {'SAME' if ok else 'DIFFERENT'}")
    print(f"\n{'Everything agrees.' if not bad else f'{bad} check(s) do not agree.'}"); return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
