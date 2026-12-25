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

"""The official MCP client against the local server: rules, grounds, robot check, and the download rules (what must be refused, what must pass).
   python test/mcp_client.py http://localhost:8120/mcp"""
import asyncio, sys, json, io, zipfile, tempfile, subprocess, urllib.request, urllib.error; from pathlib import Path
from mcp import ClientSession; from mcp.client.streamable_http import streamable_http_client
URL = sys.argv[1]; bad = 0
def check(name, ok, more=""): global bad; bad += not ok; print("ok  " if ok else "FAIL", name, more)
async def main():
    async with streamable_http_client(URL) as S0, ClientSession(S0[0], S0[1]) as s:
        i = await s.initialize(); check("connect", i.server_info.name == "real2dsim", i.protocol_version); T = [t.name for t in (await s.list_tools()).tools]; check("tools", len(T) == 7, ", ".join(T))
        async def call(n, **a): q = await s.call_tool(n, a); return q.is_error, q.content[0].text
        rules = json.loads((await call("read_rules"))[1]); g = json.loads((await call("list_grounds"))[1]); check("grounds", len(g) >= 1, str([x["ground"] for x in g])); G = g[0]["ground"]
        src = json.loads((await call("ground_source", ground=G))[1]); check("lidar sheet", len(src["sensors"]) == 3 and len(src["we_have"]) == 5, str(src["we_have"])[:160]); check("unknown ground refused", (await call("ground_source", ground="../../kit"))[0])
        L = json.loads((await call("list_robots"))[1]); ok = len(L) == 5; kinds = []
        for r in L: t = urllib.request.urlopen(r["urdf"]).read().decode(); k = json.loads((await call("check_robot", urdf=t))[1]); kinds.append(k["kind"]); ok &= k["kind"] == r["kind"] and len(urllib.request.urlopen(r["licence_text"]).read()) > 500
        check("ready robots", ok, str(kinds))
        rob = json.loads((await call("check_robot", urdf=Path("test/robots/spotmicro/spot_micro.urdf").read_text(encoding="utf-8")))[1]); check("robot check", rob["legs"] == 4, str(rob["ask_the_person"])[:150]); e, t = await call("check_robot", urdf="<robot"); check("broken file refused", e, t); print("     policy:", (await call("policy_format"))[1][:110].replace("\n", " "))
        good = dict(ground=G, rules_code=rules["rules_code"], person_agreed=True, name="Nguoi thu nghiem", school="Lop thu nghiem", purpose="Kiem tra cong MCP tren may cua chu trang", credit=f"GrandTour (https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), arXiv:2602.18164, chuyen {src['mission']}, san tap real2Dsim, CC BY-SA 4.0")
        for k, v in dict(rules_code="", person_agreed=False, name="", school="", purpose="hoc", credit="lay tren mang").items(): e, t = await call("download_ground", **{**good, k: v}); check(f"refused without {k}", e, t.replace("\n", " ")[:120])
        e, t = await call("download_ground", **good); check("link given", not e, "" if not e else t); link = json.loads(t)["link"]
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(link).read())); check("zip whole", z.testzip() is None, str([Path(n).name for n in z.namelist()])); txt = z.read([n for n in z.namelist() if n.endswith("SOURCE.txt")][0]).decode(); check("credit inside", good["credit"] in txt and "CC BY-SA 4.0" in txt and "MIT License" not in txt and any(n.endswith("GROUND_CC-BY-SA-4.0.txt") for n in z.namelist()))
        e, t = await call("download_ground", **{**good, "credit": good["credit"].replace("CC BY-SA 4.0", "")}); check("refused without the licence in the credit line", e, t.replace("\n", " ")[:120])
        try: urllib.request.urlopen(link[:-3] + "AAA"); check("changed link refused", False)
        except urllib.error.HTTPError as x: check("changed link refused", x.code == 403)
        d = Path(tempfile.mkdtemp()); z.extractall(d); p = subprocess.run([sys.executable, "-B", "-X", "utf8", next(d.rglob("real2dsim_env.py"))], capture_output=True, text=True, encoding="utf-8"); check("kit runs", p.returncode == 0 and "fell" not in p.stdout, "\n" + p.stdout + p.stderr[-400:]); names = {Path(n).name for n in z.namelist()}; check("sensor files inside", {"real2dsim_sensors.py", "real2dsim_fast.py", "sensor_points.gz", "ground_seen.bits", "SENSORS.txt"} <= names); check("sensors named in policy_format", "env.sense" in (await call("policy_format"))[1])
        for s in ("vl53", "mid360"): p = subprocess.run([sys.executable, "-B", "-X", "utf8", next(d.rglob("real2dsim_env.py")), "--seconds", "1", "--sensor", s], capture_output=True, text=True, encoding="utf-8"); check(f"kit runs with {s}", p.returncode == 0 and f"{s}: " in p.stdout and "Warning" not in p.stderr, p.stdout.strip().split("\n")[-1][-60:] + p.stderr[-300:])
        print("kit folder:", d)
asyncio.run(main()); print("FAILED" if bad else "ALL OK", bad)
