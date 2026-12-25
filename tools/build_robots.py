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

"""The other sample robots of the site: plain URDF files + light STL files + setup.json.
  python tools/build_robots.py <folder with mujoco_menagerie, mujoco_playground, clearpath_common>
Unitree G1 (BSD-3) and Booster T1 (Apache-2.0): shape, mass and limits from MuJoCo Menagerie, joint gains, standing pose and walking policy from MuJoCo Playground (Apache-2.0).
Clearpath Husky A200 and Jackal J100 (BSD-3): numbers of the xacro files in clearpath_common, written out."""
import json, re, shutil, struct, sys, tempfile
from pathlib import Path

import mujoco
import numpy as np
from scipy.spatial.transform import Rotation as Rot

SRC, OUT = Path(sys.argv[1]), Path(__file__).parents[1] / "site/robots"
f = lambda v: " ".join(f"{x:.6g}" for x in np.atleast_1d(np.round(v, 6)) + 0.0)
org = lambda p, rpy=(0, 0, 0): f'<origin xyz="{f(p)}" rpy="{f(rpy)}"/>'
euler = lambda q: Rot.from_quat(np.r_[q[1:], q[0]]).as_euler("xyz")


def light(V, F, cell):  # corners that fall into the same small cube become one
    k = np.round(V / cell).astype(int)
    u, inv = np.unique(k, axis=0, return_inverse=True)
    inv = inv.ravel()
    C = np.stack([np.bincount(inv, V[:, i]) for i in range(3)], 1) / np.bincount(inv)[:, None]
    G = inv[F]
    G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]
    _, i = np.unique(np.sort(G, 1), axis=0, return_index=True)
    return C, G[np.sort(i)]


def stl(path, V, F):
    T = V[F].astype("<f4")
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    r = np.zeros(len(F), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    r["n"], r["v"] = n, T
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\0" * 80 + struct.pack("<I", len(F)) + r.tobytes())
    return len(F)


def read(path):
    b = path.read_bytes()
    n = struct.unpack("<I", b[80:84])[0]
    T = np.frombuffer(b, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), n, 84)["v"].reshape(-1, 3).astype(float)
    return T, np.arange(3 * n).reshape(-1, 3)


def done(d, name, tri):
    print(f"{name}: {tri} triangles, {sum(p.stat().st_size for p in d.rglob('*') if p.is_file()) / 1e6:.2f} MB")


def humanoid(key, name, model, play, scene, stand, cell, about, policy, top):
    d = OUT / key
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    m, nm = mujoco.MjModel.from_xml_path(str(SRC / "mujoco_menagerie" / model)), None
    nm = lambda t, i: mujoco.mj_id2name(m, t, i)
    x = ['<?xml version="1.0"?>', f"<!-- {about} -->", f'<robot name="{key}">']
    tri, made = 0, set()
    for b in range(1, m.nbody):
        x.append(f'  <link name="{nm(1, b)}">\n    <inertial>{org(m.body_ipos[b], euler(m.body_iquat[b]))}<mass value="{m.body_mass[b]:.6g}"/><inertia ixx="{m.body_inertia[b, 0]:.6g}" ixy="0" ixz="0" iyy="{m.body_inertia[b, 1]:.6g}" iyz="0" izz="{m.body_inertia[b, 2]:.6g}"/></inertial>')
        for g in np.flatnonzero(m.geom_bodyid == b):
            p, q, s, t = m.geom_pos[g], m.geom_quat[g], m.geom_size[g], int(m.geom_type[g])
            if t == mujoco.mjtGeom.mjGEOM_MESH:
                i = m.geom_dataid[g]
                n = nm(mujoco.mjtObj.mjOBJ_MESH, i)
                if n not in made:
                    made.add(n)
                    a, k, e, h = m.mesh_vertadr[i], m.mesh_vertnum[i], m.mesh_faceadr[i], m.mesh_facenum[i]
                    tri += stl(d / f"meshes/{n}.stl", *light(m.mesh_vert[a:a + k].astype(float), m.mesh_face[e:e + h], cell))
                c = m.mat_rgba[m.geom_matid[g]] if m.geom_matid[g] >= 0 else m.geom_rgba[g]
                x.append(f'    <visual>{org(p, euler(q))}<geometry><mesh filename="meshes/{n}.stl"/></geometry><material name="c{"_".join(str(int(100 * v)) for v in c)}"><color rgba="{f(c)}"/></material></visual>')
            elif int(m.geom_group[g]) >= 3:
                R = Rot.from_quat(np.r_[q[1:], q[0]])
                shapes = {2: [(p, f'<sphere radius="{s[0]:.6g}"/>')], 5: [(p, f'<cylinder radius="{s[0]:.6g}" length="{2 * s[1]:.6g}"/>')], 6: [(p, f'<box size="{f(2 * s)}"/>')],
                          3: [(p, f'<cylinder radius="{s[0]:.6g}" length="{2 * s[1]:.6g}"/>')] + [(p + R.apply([0, 0, e * s[1]]), f'<sphere radius="{s[0]:.6g}"/>') for e in (-1, 1)]}[t]  # URDF has no capsules
                x += [f"    <collision>{org(a, euler(q))}<geometry>{h}</geometry></collision>" for a, h in shapes]
        x.append("  </link>")
    # what the policy was trained with
    P = SRC / "mujoco_playground/rss2025/mujoco_playground/_src/locomotion" / play
    with tempfile.TemporaryDirectory() as tmp:
        for q in P.glob("*.xml"):
            (Path(tmp) / q.name).write_text(re.sub(r'file="[^"]*/mujoco_menagerie/', f'file="{(SRC / "mujoco_menagerie").resolve().as_posix()}/', q.read_text(encoding="utf-8")), encoding="utf-8")
        w = mujoco.MjModel.from_xml_path(str(Path(tmp) / scene))
    J, home = {}, w.key(stand).qpos[7:]
    for b in range(2, m.nbody):
        j = m.body_jntadr[b]
        assert m.body_jntnum[b] == 1
        n = nm(3, j)
        a, k = w.actuator(n).id if n in [w.actuator(i).name for i in range(w.nu)] else next(i for i in range(w.nu) if w.joint(w.actuator_trnid[i, 0]).name == n), w.joint(n).id
        v = int(w.jnt_dofadr[k])
        tau = float(w.jnt_actfrcrange[k, 1])
        lo, hi = w.jnt_range[k]
        x.append(f'  <joint name="{n}" type="revolute">{org(m.body_pos[b], euler(m.body_quat[b]))}<parent link="{nm(1, m.body_parentid[b])}"/><child link="{nm(1, b)}"/><axis xyz="{f(m.jnt_axis[j])}"/><limit lower="{lo:.6g}" upper="{hi:.6g}" effort="{tau:.6g}" velocity="20"/></joint>')
        J[n] = dict(kp=round(float(w.actuator_gainprm[a, 0]), 4), kd=round(float(w.dof_damping[v] - w.actuator_biasprm[a, 2]), 4), stand=round(float(home[k - 1]), 4), arm=round(float(w.dof_armature[v]), 6))
        assert np.allclose(w.body_mass[w.jnt_bodyid[k]], m.body_mass[b], rtol=1e-3) and np.allclose(m.jnt_axis[j], w.jnt_axis[k]), n
    (d / "robot.urdf").write_text("\n".join(x + ["</robot>", ""]), encoding="utf-8", newline="\n")
    shutil.copy(SRC / "mujoco_menagerie" / Path(model).parent / "LICENSE", d / "LICENSE")
    shutil.copy(SRC / "mujoco_playground/rss2025/mujoco_playground/experimental/sim2sim/onnx" / policy, d / "walk.onnx")
    shutil.copy(SRC / "mujoco_playground/LICENSE", d / "LICENSE-walk.onnx")
    (d / "setup.json").write_text(json.dumps(dict(policy=dict(file="walk.onnx", scales="playground_walk", beat_hz=1.5, **POL[key]), top=top, joints=J), separators=(",", ":")), encoding="utf-8")
    done(d, name, tri)


# as in play_g1_joystick.py and play_t1_joystick.py: where the speed is measured, what is hidden from the network, whether the step rhythm stops while standing
POL = {"unitree_g1": dict(action_scale=0.5, imu=[0.04525, 0, -0.08339]), "booster_t1": dict(action_scale=1.0, still=["AAHead_yaw", "Head_pitch"], rest=True)}


def ugv(key, name, about, base, wheel, parts, top):
    """base: mass, centre, inertia of the chassis and its boxes. wheel: radius, width, mass, inertia, mesh, half base, half track, height. parts: drawn meshes."""
    d = OUT / key
    shutil.rmtree(d, ignore_errors=True)
    M, tri = SRC / "clearpath_common/clearpath_platform_description/meshes", 0
    x = ['<?xml version="1.0"?>', f"<!-- {about} -->", f'<robot name="{key}">']
    for n, src, cell in {(p[0], p[1], p[2]) for p in parts} | {("wheel", wheel["mesh"], wheel["cell"])}:
        tri += stl(d / f"meshes/{n}.stl", *light(*read(M / src), cell))
    I = base["inertia"]
    x.append(f'  <link name="base_link">\n    <inertial>{org(base["at"])}<mass value="{base["mass"]}"/><inertia ixx="{I[0]}" ixy="{I[1]}" ixz="{I[2]}" iyy="{I[3]}" iyz="{I[4]}" izz="{I[5]}"/></inertial>')
    x += [f'    <visual>{org(p, r)}<geometry><mesh filename="meshes/{n}.stl"/></geometry><material name="{c[0]}"><color rgba="{f(c[1])}"/></material></visual>' for n, _, _, p, r, c in parts]
    x += [f'    <collision>{org(p)}<geometry><box size="{f(s)}"/></geometry></collision>' for p, s in base["boxes"]] + ["  </link>"]
    for a, sx in (("front", 1), ("rear", -1)):
        for b, sy in (("left", 1), ("right", -1)):
            n, w = f"{a}_{b}_wheel", wheel
            x.append(f'  <link name="{n}_link">\n    <inertial><mass value="{w["mass"]}"/><inertia ixx="{w["I"][0]:.6g}" ixy="0" ixz="0" iyy="{w["I"][1]:.6g}" iyz="0" izz="{w["I"][0]:.6g}"/></inertial>\n    <visual>{org((0, 0, 0), w["turn"])}<geometry><mesh filename="meshes/wheel.stl"/></geometry><material name="{BLACK[0]}"><color rgba="{f(BLACK[1])}"/></material></visual>\n    <collision>{org((0, 0, 0), (np.pi / 2, 0, 0))}<geometry><cylinder radius="{w["r"]}" length="{w["width"]}"/></geometry></collision>\n  </link>')
            x.append(f'  <joint name="{n}_joint" type="continuous">{org((sx * w["dx"], sy * w["dy"], w["z"]))}<parent link="base_link"/><child link="{n}_link"/><axis xyz="0 1 0"/></joint>')
    (d / "robot.urdf").write_text("\n".join(x + ["</robot>", ""]), encoding="utf-8", newline="\n")
    shutil.copy(SRC / "clearpath_common/LICENSE", d / "LICENSE")
    (d / "setup.json").write_text(json.dumps(dict(top=top)), encoding="utf-8")
    done(d, name, tri)


BLACK, DARK, YELLOW, GREY = ("black", (.12, .12, .12, 1)), ("dark_grey", (.24, .24, .25, 1)), ("yellow", (.95, .77, .06, 1)), ("grey", (.55, .56, .57, 1))
NOTE = "Drawn meshes thinned for the web."
humanoid("unitree_g1", "Unitree G1", "unitree_g1/g1_mjx.xml", "g1/xmls", "scene_mjx_feetonly_flat_terrain.xml", "knees_bent", .006, f"Unitree G1, 29 joints. Shape, mass and limits from MuJoCo Menagerie (BSD-3, see LICENSE). {NOTE} The velocity limit is a round number, this site does not use it.", "g1_policy.onnx", [.8, .4, .9])
humanoid("booster_t1", "Booster T1", "booster_t1/t1.xml", "t1/xmls", "scene_mjx_feetonly_flat_terrain.xml", "home", .006, f"Booster T1, 23 joints. Shape, mass and limits from MuJoCo Menagerie (Apache-2.0, see LICENSE). {NOTE} The velocity limit is a round number, this site does not use it.", "t1_policy.onnx", [.8, .5, .9])
h, w, r = .2475, .1143, .1651
ugv("clearpath_husky_a200", "Clearpath Husky A200", f"Clearpath Husky A200 with outdoor wheels. Numbers from the xacro files of clearpath_common (BSD-3, see LICENSE), written out as one plain URDF. {NOTE} The colours are ours. The files give no motor torque.",
    dict(mass=46.034, at=(-.00065, -.085, .062), inertia=(.6022, -.02364, -.1197, 1.7386, -.001544, 2.0296), boxes=[((0, 0, h / 4), (.9874, .5709, h / 2)), ((0, 0, h * .75 - .01), (.9874 * .8, .5709, h / 2 - .02))]),
    dict(r=r, width=w, mass=2.637, I=(2.637 / 12 * (3 * r * r + w * w), 2.637 / 2 * r * r), mesh="a200/wheels/outdoor.stl", cell=.012, turn=(0, 0, 0), dx=.256, dy=.2775, z=.03282),
    [("base_link", "a200/base_link.stl", .006, (0, 0, 0), (0, 0, 0), DARK), ("top_chassis", "a200/top_chassis.stl", .006, (0, 0, 0), (0, 0, 0), YELLOW), ("user_rail", "a200/attachments/user_rail.stl", .006, (.272, 0, .243), (0, 0, 0), DARK), ("top_plate", "a200/attachments/top_plate.stl", .004, (.0812, 0, .224), (0, 0, 0), GREY)], [1.0, 0, 1.0])  # speed limits of the maker's controller files (the turning rate of the Jackal is halved here: 4 rad/s is too quick for a keyboard)
ugv("clearpath_jackal_j100", "Clearpath Jackal J100", f"Clearpath Jackal J100 with outdoor wheels. Numbers from the xacro files of clearpath_common (BSD-3, see LICENSE), written out as one plain URDF. {NOTE} The colours are ours. The files give no motor torque.",
    dict(mass=16.523, at=(.012, .002, .067), inertia=(.3136, -.0008, .0164, .3922, -.0009, .4485), boxes=[((0, 0, .092), (.42, .31, .184))]),
    dict(r=.098, width=.04, mass=.477, I=(.0013, .0024), mesh="j100/wheels/outdoor.stl", cell=.004, turn=(np.pi / 2, 0, 0), dx=.131, dy=.187795, z=.0345),
    [("chassis", "j100/j100_base.stl", .003, (0, 0, -.0655), (np.pi / 2, 0, np.pi / 2), DARK), ("fender", "j100/attachments/default_fender.stl", .003, (0, 0, 0), (0, 0, 0), YELLOW), ("fender", "j100/attachments/default_fender.stl", .003, (0, 0, 0), (0, 0, np.pi), YELLOW)], [2.0, 0, 2.0])
