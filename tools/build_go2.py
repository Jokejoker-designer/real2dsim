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

"""Unitree Go2 from MuJoCo Menagerie (BSD-3) -> plain URDF + light STL files, the sample robot of the site.   build_go2.py <menagerie/unitree_go2> """
import sys, struct, shutil, numpy as np, mujoco; from pathlib import Path; from scipy.spatial.transform import Rotation as Rot
SRC = Path(sys.argv[1]); OUT = Path(__file__).parents[1] / "site/robots/go2"; m = mujoco.MjModel.from_xml_path(str(SRC / "go2.xml")); nm = lambda t, i: mujoco.mj_id2name(m, t, i)
f = lambda v: " ".join(f"{x:.6g}" for x in np.atleast_1d(v)); rpy = lambda q: Rot.from_quat(np.r_[q[1:], q[0]]).as_euler("xyz"); org = lambda p, q: f'<origin xyz="{f(np.round(p, 6))}" rpy="{f(np.round(rpy(q), 6))}"/>'
def light(V, F, cell):
    k = np.round(V / cell).astype(int); u, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel(); C = np.stack([np.bincount(inv, V[:, i]) for i in range(3)], 1) / np.bincount(inv)[:, None]; G = inv[F]; G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]; _, i = np.unique(np.sort(G, 1), axis=0, return_index=True); return C, G[np.sort(i)]
def stl(path, V, F):
    T = V[F].astype("<f4"); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; r = np.zeros(len(F), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); r["n"], r["v"] = n, T; path.write_bytes(b"\0" * 80 + struct.pack("<I", len(F)) + r.tobytes())
x = ['<?xml version="1.0"?>', "<!-- Unitree Go2. Shape, mass and limits from MuJoCo Menagerie (BSD-3, see LICENSE), meshes thinned for the web. The velocity limit is a round number, this site does not use it. -->", '<robot name="unitree_go2">']; tri = 0
for b in range(1, m.nbody):
    q = m.body_iquat[b]; I = m.body_inertia[b]; x.append(f'  <link name="{nm(1, b)}">\n    <inertial>{org(m.body_ipos[b], q)}<mass value="{m.body_mass[b]:.6g}"/><inertia ixx="{I[0]:.6g}" ixy="0" ixz="0" iyy="{I[1]:.6g}" iyz="0" izz="{I[2]:.6g}"/></inertial>')
    for g in np.flatnonzero(m.geom_bodyid == b):
        p, q, s = m.geom_pos[g], m.geom_quat[g], m.geom_size[g]
        if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH:
            i = m.geom_dataid[g]; name = nm(mujoco.mjtObj.mjOBJ_MESH, i); V = m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i] + m.mesh_vertnum[i]].astype(float); F = m.mesh_face[m.mesh_faceadr[i]:m.mesh_faceadr[i] + m.mesh_facenum[i]]; V, F = light(V, F, .006 if name.startswith("base") else .005); tri += len(F); stl(OUT / f"meshes/{name}.stl", V, F); c = m.mat_rgba[m.geom_matid[g]]
            x.append(f'    <visual>{org(p, q)}<geometry><mesh filename="meshes/{name}.stl"/></geometry><material name="{nm(mujoco.mjtObj.mjOBJ_MATERIAL, m.geom_matid[g])}"><color rgba="{f(c)}"/></material></visual>')
        else:
            t = {2: f'<sphere radius="{s[0]:.6g}"/>', 5: f'<cylinder radius="{s[0]:.6g}" length="{2 * s[1]:.6g}"/>', 6: f'<box size="{f(2 * s)}"/>'}[int(m.geom_type[g])]; x.append(f"    <collision>{org(p, q)}<geometry>{t}</geometry></collision>")
    x.append("  </link>")
for b in range(2, m.nbody):
    j = m.body_jntadr[b]; a = [i for i in range(m.nu) if m.actuator_trnid[i, 0] == j][0]; x.append(f'  <joint name="{nm(3, j)}" type="revolute">{org(m.body_pos[b], m.body_quat[b])}<parent link="{nm(1, m.body_parentid[b])}"/><child link="{nm(1, b)}"/><axis xyz="{f(m.jnt_axis[j])}"/><limit lower="{m.jnt_range[j, 0]:.6g}" upper="{m.jnt_range[j, 1]:.6g}" effort="{m.actuator_ctrlrange[a, 1]:.6g}" velocity="30"/></joint>')
(OUT / "go2.urdf").write_text("\n".join(x + ["</robot>", ""]), encoding="utf-8"); shutil.copy(SRC / "LICENSE", OUT / "LICENSE"); print("mass", m.body_mass.sum(), "triangles", tri, "kB", sum(p.stat().st_size for p in OUT.rglob("*")) // 1000)
