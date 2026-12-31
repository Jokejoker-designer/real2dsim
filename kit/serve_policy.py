# Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
# SPDX-License-Identifier: MPL-2.0
#
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Runs a policy on this computer for the real2Dsim page.   pip install numpy websockets   (and onnxruntime for .onnx, torch for .pt)

  python serve_policy.py policy.onnx                 a network, with the plain input of the page
  python serve_policy.py policy.pt --settings policy.json
  python serve_policy.py my_policy.py                your own code: def policy(obs, state): return [one number per joint]

Then open the Policy panel of the page, choose "Python, ROS 2" and press Connect. The simulation waits for every answer.
policy.json says how the policy was trained: order of the joints, scales, motors. The page writes one for every policy it can read.
state holds what the robot feels: position, quaternion (w x y z), linear_velocity, angular_velocity, gravity, joint_position, joint_velocity,
joint_torque, and command and t. Only programs on this computer can connect, and only pages listed in --origin.
A program of your own that sends no Origin header, such as a Python script, needs --allow-no-origin."""
import argparse, asyncio, importlib.util, inspect, json, sys, warnings
from pathlib import Path

import numpy as np

PROTOCOL = "real2dsim-link/1"
PAGES = ["https://real2dsim.com", "https://www.real2dsim.com", "http://localhost:8120", "http://127.0.0.1:8120"]


def scripted(file):
    """Opens a TorchScript file. PyTorch is retiring that format: 2.16 has no torch.jit.load any more, though the function is still inside."""
    import torch
    get = getattr(torch.jit, "load", None)
    if get is None:
        try:
            from torch.jit._serialization import load as get
        except ImportError:
            sys.exit(f"PyTorch {torch.__version__} cannot open TorchScript files such as {file.name}. Use the .onnx file of the same policy, or an older PyTorch: pip install \"torch<2.16\"")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", FutureWarning)
        warnings.simplefilter("ignore", DeprecationWarning)
        return get(str(file), map_location="cpu").eval()


def load(file):
    """Gives run(obs, state) -> numbers, reset(), size of the input, number of actions. The last two may be None."""
    file = Path(file)
    if not file.is_file():
        sys.exit(f"There is no file {file}.")
    if file.suffix == ".onnx":
        try:
            import onnxruntime as ort
        except ModuleNotFoundError:
            sys.exit("A policy file (.onnx) needs one more package:  pip install onnxruntime")
        net = ort.InferenceSession(str(file), providers=["CPUExecutionProvider"])
        ins, outs = net.get_inputs(), net.get_outputs()
        size, acts = ins[0].shape[-1], outs[0].shape[-1]
        zero = {i.name: np.zeros([d if isinstance(d, int) else 1 for d in i.shape], np.float32) for i in ins[1:]}  # memory of a recurrent network
        if len(zero) != len(outs) - 1:
            sys.exit(f"{file.name} has {len(ins)} inputs and {len(outs)} outputs. Write a small Python file with policy(obs, state) that calls it.")
        now = dict(zero)

        def run(o, s):
            a, *mem = net.run(None, {ins[0].name: o.reshape([d if isinstance(d, int) else 1 for d in ins[0].shape[:-1]] + [-1]), **now})
            now.update(zip(zero, mem))
            return a
        return run, lambda: now.update(zero), size if isinstance(size, int) else None, acts if isinstance(acts, int) else None
    if file.suffix in (".pt", ".jit"):
        import torch
        torch.set_num_threads(1)
        try:
            net = scripted(file)
        except RuntimeError:
            sys.exit(f"{file.name} is a training checkpoint: it holds the weights but not the network. Drop it on the web page, which can read it, or export the policy (Isaac Lab: play.py writes exported/policy.pt and policy.onnx).")

        def run(o, s):
            with torch.inference_mode():
                a = net(torch.from_numpy(o)[None])
            return (a[0] if isinstance(a, tuple) else a).numpy()
        return run, getattr(net, "reset", None) or getattr(net, "reset_memory", None) or (lambda: None), None, None
    if file.suffix == ".py":
        spec = importlib.util.spec_from_file_location("my_policy", file)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        if not callable(getattr(mod, "policy", None)):
            sys.exit(f"{file.name} needs a function policy(obs, state).")
        two = len(inspect.signature(mod.policy).parameters) > 1
        return (lambda o, s: mod.policy(o, s) if two else mod.policy(o)), getattr(mod, "reset", lambda: None), None, None
    sys.exit(f"Cannot read {file.name}. Use .onnx, a TorchScript .pt or a .py file.")


async def main():
    import websockets
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file")
    p.add_argument("--settings", help="policy.json")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--origin", action="append", default=[], help="one more page that may connect, for example http://localhost:3000")
    p.add_argument("--allow-no-origin", action="store_true", help="also allow local programs that send no Origin header")
    a = p.parse_args()
    run, reset, size, acts = load(a.file)
    settings = None
    if a.settings:
        try:
            settings = json.loads(Path(a.settings).read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            sys.exit(f"Cannot read {a.settings}: {e}")

    async def talk(ws):
        n = 0
        try:
            async for text in ws:
                m = json.loads(text)
                if m["type"] == "hello":
                    print(f"{m['robot']['name']}: {len(m['robot']['joints'])} joints")
                    await ws.send(json.dumps({"type": "ready", "protocol": PROTOCOL, "name": Path(a.file).name, "size": size, "acts": acts, "settings": settings}))
                elif m["type"] == "reset":
                    reset()
                elif m["type"] == "step":
                    out = np.asarray(run(np.asarray(m["obs"], np.float32), {**m["state"], "command": m["command"], "t": m["t"]}), float).ravel()
                    await ws.send(json.dumps({"type": "action", "i": m["i"], "action": out.tolist()}))
                    n += 1
        except websockets.ConnectionClosed:
            pass
        except Exception as e:  # the page shows the reason, the run there ends
            print("error:", type(e).__name__, e)
            await ws.send(json.dumps({"type": "error", "text": f"{type(e).__name__}: {e}"}))
        print(f"page left after {n} steps")

    origins = [*([None] if a.allow_no_origin else []), *PAGES, *a.origin]
    async with websockets.serve(talk, "127.0.0.1", a.port, origins=origins, max_size=2**22):
        print(f"{Path(a.file).name} is ready at ws://127.0.0.1:{a.port}. Press Connect on the page. Stop with Ctrl+C.")
        await asyncio.Future()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
    except ModuleNotFoundError as e:
        sys.exit(f"The Python package {e.name} is missing: pip install {e.name}")
    except OSError as e:
        sys.exit(f"The port is taken or closed: {e}. Choose another one with --port and type it on the page.")
