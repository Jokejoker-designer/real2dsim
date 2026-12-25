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

"""Test networks as students export them (PyTorch), with the answers of the official onnxruntime."""
import torch, json, torch.onnx._internal.torchscript_exporter.onnx_proto_utils as U; U._add_onnxscript_fn = lambda b, _: b  # only needed for custom functions
import json, numpy as np, onnxruntime as ort, warnings, sys; warnings.filterwarnings("ignore"); torch.manual_seed(0); T = "test/tmp/"
class Norm(torch.nn.Module):   # observation scaling inside the file, tanh at the end
    def __init__(s, n, m): super().__init__(); s.mean = torch.nn.Parameter(torch.randn(n)); s.std = torch.nn.Parameter(torch.rand(n) + .5); s.net = torch.nn.Sequential(torch.nn.Linear(n, 64), torch.nn.LayerNorm(64), torch.nn.SiLU(), torch.nn.Linear(64, m), torch.nn.Tanh())
    def forward(s, x): return s.net(torch.clamp((x - s.mean) / s.std, -5, 5))
nets = {"elu48": (48, torch.nn.Sequential(torch.nn.Linear(48, 128), torch.nn.ELU(), torch.nn.Linear(128, 64), torch.nn.ELU(), torch.nn.Linear(64, 12))), "norm45": (45, Norm(45, 12)), "relu48": (48, torch.nn.Sequential(torch.nn.Linear(48, 32), torch.nn.ReLU(), torch.nn.Linear(32, 12, bias=False))), "lstm48": (48, None)}
for k, (n, net) in nets.items():
    if net is None:
        class L(torch.nn.Module):
            def __init__(s): super().__init__(); s.l = torch.nn.LSTM(48, 16, batch_first=True); s.o = torch.nn.Linear(16, 12)
            def forward(s, x): return s.o(s.l(x[:, None])[0][:, 0])
        net = L()
    x = torch.randn(3, n); torch.onnx.export(net.eval(), x[:1], T + k + ".onnx", input_names=["obs"], output_names=["actions"], dynamo=False, opset_version=17); s = ort.InferenceSession(T + k + ".onnx"); json.dump(dict(x=x.tolist(), y=[s.run(None, {"obs": q[None].numpy()})[0][0].tolist() for q in x]), open(T + k + ".json", "w")); print(k, "written")
