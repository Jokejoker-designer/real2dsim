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

"""Test networks of every kind the page says it can read, as students export them from PyTorch. python test/make_nets.py, then test/make_nets.py answers (needs onnxruntime)."""
import json, sys, warnings
from pathlib import Path
import numpy as np
warnings.filterwarnings("ignore")
OUT = Path("test/tmp/nets")
if len(sys.argv) > 1:  # the answers of the official onnxruntime, 20 calls in a row, memory carried from call to call
    import onnxruntime as ort
    for f in [Path(a) for a in sys.argv[2:]] or sorted(OUT.glob("*.onnx")):
        s = ort.InferenceSession(str(f)); I, O = s.get_inputs(), s.get_outputs(); rng = np.random.default_rng(0); obs = I[0]; mem = {i.name: np.zeros([d if isinstance(d, int) else 1 for d in i.shape], np.float32) for i in I[1:]}
        shape = [1 if not isinstance(d, int) else d for d in obs.shape]; X, Y = [], []
        for k in range(20):
            x = rng.normal(size=shape).astype(np.float32); r = dict(zip([o.name for o in O], s.run(None, {obs.name: x, **mem}))); X.append(x.ravel().tolist())
            Y.append(r[O[0].name].ravel().tolist())
            for m in mem: mem[m] = r[m.replace("_in", "_out")] if m.replace("_in", "_out") in r else mem[m]
        (OUT / (f.stem + ".json")).write_text(json.dumps(dict(file=str(f), x=X, y=Y))); print(f.name, shape, list(mem), "answers written")
    sys.exit()
import torch, torch.onnx._internal.torchscript_exporter.onnx_proto_utils as U
from torch import nn
U._add_onnxscript_fn = lambda b, _: b
torch.manual_seed(0); OUT.mkdir(parents=True, exist_ok=True)
def mlp(n, m, act=nn.ELU, *h): L = []; [L.extend([nn.Linear(a, b), act()]) for a, b in zip([n, *h], h)]; return nn.Sequential(*L, nn.Linear(h[-1], m))
class Mem(nn.Module):  # as rsl_rl exports a policy with memory: the state comes in and goes out
    def __init__(s, kind): super().__init__(); s.kind = kind; s.norm = nn.LayerNorm(45); s.rnn = (nn.LSTM if kind == "lstm" else nn.GRU)(45, 32); s.actor = mlp(32, 12, nn.ELU, 32)
    def forward(s, x, h_in, c_in=None):
        y, h = s.rnn(s.norm(x).unsqueeze(0), (h_in, c_in) if s.kind == "lstm" else h_in); return (s.actor(y.squeeze(0)), *(h if s.kind == "lstm" else (h,)))
class Scan(nn.Module):  # body numbers and a height map through a small CNN
    def __init__(s): super().__init__(); s.cnn = nn.Sequential(nn.Conv2d(1, 4, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2, 2), nn.Conv2d(4, 8, 3, stride=2), nn.BatchNorm2d(8), nn.ELU(), nn.Flatten()); s.out = mlp(48 + 8 * 2 * 3, 12, nn.SiLU, 64)
    def forward(s, x): return s.out(torch.cat([x[:, :48], s.cnn(x[:, 48:].reshape(-1, 1, 11, 17))], 1))
class Attn(nn.Module):  # ten frames of history through attention
    def __init__(s): super().__init__(); s.emb = nn.Linear(45, 32); s.pos = nn.Parameter(torch.randn(1, 10, 32)); s.enc = nn.TransformerEncoderLayer(32, 4, 64, dropout=0., activation="gelu", batch_first=True); s.head = nn.Linear(32, 12)
    def forward(s, x): return s.head(s.enc(s.emb(x.reshape(-1, 10, 45)) + s.pos).mean(1))
class Tcn(nn.Module):  # history through one-dimensional convolutions, as RMA does
    def __init__(s): super().__init__(); s.c = nn.Sequential(nn.Conv1d(45, 32, 8, stride=4), nn.LeakyReLU(), nn.Conv1d(32, 32, 5), nn.Tanh(), nn.Flatten()); s.o = mlp(45 + 32 * 7, 12, nn.ReLU, 32)
    def forward(s, x): h = x.reshape(-1, 50, 45); return s.o(torch.cat([h[:, -1], s.c(h.transpose(1, 2))], -1))
class Him(nn.Module):  # estimator first, then the actor, with a normalised latent
    def __init__(s): super().__init__(); s.e = mlp(270, 19, nn.ELU, 64); s.a = mlp(64, 12, nn.ELU, 64)
    def forward(s, x): p = s.e(x); return s.a(torch.cat([x[:, :45], p[..., :3], nn.functional.normalize(p[..., 3:], dim=-1, p=2)], 1))
class Stack3(nn.Module):  # the network wants [batch, frames, numbers]
    def __init__(s): super().__init__(); s.g = nn.GRU(45, 24, batch_first=True); s.o = nn.Linear(24, 12)
    def forward(s, x): return torch.tanh(s.o(s.g(x)[0][:, -1]))
def save(name, net, x, more=(), names=(), **k): torch.onnx.export(net.eval(), (x, *more), str(OUT / f"{name}.onnx"), input_names=["obs", *[n + "_in" for n in names]], output_names=["actions", *[n + "_out" for n in names]], dynamo=False, opset_version=17, **k); print(name)
Z = torch.zeros(1, 1, 32)
save("lstm_state", Mem("lstm"), torch.randn(1, 45), (Z, Z), ("h", "c")); save("gru_state", Mem("gru"), torch.randn(1, 45), (Z,), ("h",)); save("cnn_scan", Scan(), torch.randn(1, 235)); save("attention", Attn(), torch.randn(1, 450)); save("tcn", Tcn(), torch.randn(1, 2250)); save("him", Him(), torch.randn(1, 270)); save("gru_frames", Stack3(), torch.randn(1, 6, 45))
save("gelu", mlp(48, 12, nn.GELU, 64, 64), torch.randn(1, 48), dynamic_axes={"obs": {0: "b"}}); save("mish", mlp(48, 12, nn.Mish, 32), torch.randn(1, 48)); save("selu", mlp(48, 12, nn.SELU, 32), torch.randn(1, 48))
