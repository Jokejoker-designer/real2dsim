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

"""What PyTorch itself answers for policy files: 20 calls in a row, memory carried along. python test/torch_answers.py out.json file.pt ..."""
import json, sys
import torch
from torch import nn
torch.manual_seed(0); out = []
ACT = dict(elu=nn.ELU, relu=nn.ReLU, tanh=nn.Tanh)

def seq(sd, head, act, more=()):
    ks = sorted([k for k in sd if k.startswith(head) and k.endswith(".weight") and k[len(head):-7].isdigit()], key=lambda k: int(k[len(head):-7])) + list(more); L = []
    for k in ks:
        w, b = sd[k], sd[k[:-6] + "bias"]; l = nn.Linear(w.shape[1], w.shape[0]); l.weight.data, l.bias.data = w, b; L += [l, ACT[act]()]
    return nn.Sequential(*L[:-1])

def checkpoint(d):  # the forward pass as the training library writes it
    if "model_state_dict" in d:  # rsl_rl ActorCritic: actor(obs), and EmpiricalNormalization (x - mean) / (std + 0.01) when it was on
        n, o = seq(d["model_state_dict"], "actor.", "elu"), d.get("obs_norm_state_dict"); return (lambda x: n((x - o["_mean"]) / (o["_std"] + 1e-2))) if o else n, n[0].in_features
    p, s = d["policy"], d.get("state_preprocessor") or {}; n = seq(p, "net_container.", "elu", ["policy_layer.weight"])  # skrl: RunningStandardScaler with clip 5, epsilon 1e-8
    if "running_mean" not in s: return n, n[0].in_features
    m, v = s["running_mean"].float(), s["running_variance"].float(); return lambda x: n(torch.clamp((x - m) / (torch.sqrt(v) + 1e-8), -5, 5)), n[0].in_features

for f in sys.argv[2:]:
    try:
        m = torch.jit.load(f, map_location="cpu").eval(); size = None
        for k in [p.shape[1] for n, p in m.named_parameters() if p.ndim == 2 and "critic" not in n] + [b.numel() for n, b in m.named_buffers() if n.endswith("_mean")] + [570]:
            try: m(torch.zeros(1, k)); size = k; break
            except Exception: pass
        m = torch.jit.load(f, map_location="cpu").eval(); run = lambda x: m(x)
    except RuntimeError:
        run, size = checkpoint(torch.load(f, map_location="cpu", weights_only=True))
    X, Y = [], []
    with torch.inference_mode():
        for _ in range(20):
            x = torch.randn(1, size); y = run(x.clone()); y = y[0] if isinstance(y, tuple) else y; X.append(x[0].tolist()); Y.append(y[0].tolist())
    out.append(dict(file=f.replace("\\", "/"), x=X, y=Y, activation="elu" if "ckpt" in f else None)); print(f[-60:], size, len(Y[0]))
json.dump(out, open(sys.argv[1], "w"))
