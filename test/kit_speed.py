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

"""How fast the kit's sensors are on this computer at the middle of the walk, with numba and without, taken in turns so that other work on the computer slows both alike.
   python test/kit_speed.py <folder of a downloaded ground> [seconds per sensor]"""
import sys, time; from pathlib import Path; import numpy as np
sys.path.insert(0, sys.argv[1]); t = time.perf_counter(); import real2dsim_env as E, real2dsim_sensors as S
print(f"{Path(sys.argv[1]).name}: import {time.perf_counter() - t:.1f} s, numba {'yes, %d cores' % S.fast.numba.get_num_threads() if S.fast else 'no'}"); most = float(sys.argv[2]) if len(sys.argv) > 2 else 1.5
env = E.Env(); w = env.walk[len(env.walk) // 2]; env.reset(w[1], w[2]); fast = S.fast; t = time.perf_counter(); first = 0.0
for k, s in S.SENSORS.items():
    q = S.Sensor(env, k); t = time.perf_counter(); q.read(); first += time.perf_counter() - t; T = {True: [], False: []}; end = time.perf_counter() + most
    while time.perf_counter() < end or len(T[False]) < 2:
        for on, n in ((True, 5), (False, 1)):
            S.fast = fast if on else None
            for _ in range(n): t = time.perf_counter(); q.read(); T[on].append(1000 * (time.perf_counter() - t))
        S.fast = fast
    a, b = np.median(T[True]), np.median(T[False]); print(f"{'ok  ' if a * s['hz'] < 1000 else 'SLOW'} {k:7} {a:7.1f} ms ({min(T[True]):.1f} to {max(T[True]):.1f}, {len(T[True])} times), can do {1000 / a:.0f} of {s['hz']} a second; numpy {b:.0f} ms, {b / a:.0f} times slower", flush=True)
print(f"first readings of all sensors together {first:.1f} s")
