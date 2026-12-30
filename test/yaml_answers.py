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

"""What PyYAML reads in settings files, for test/yaml.mjs. Tags such as !!python/object are read as plain data. python test/yaml_answers.py out.json file.yaml ..."""
import json, math, sys
import yaml
class L(yaml.SafeLoader): pass
def plain(l, suffix, n): return suffix[5:] if suffix.startswith("name:") and isinstance(n, yaml.ScalarNode) and not n.value else l.construct_sequence(n, True) if isinstance(n, yaml.SequenceNode) else l.construct_mapping(n, True) if isinstance(n, yaml.MappingNode) else l.construct_scalar(n) if n.value or n.style else None
L.add_multi_constructor("tag:yaml.org,2002:python/", plain); L.add_multi_constructor("!", plain)
def clean(v): return {str({True: "true", False: "false", None: "null"}.get(k, k) if k is None or isinstance(k, bool) else k): clean(x) for k, x in v.items()} if isinstance(v, dict) else [clean(x) for x in v] if isinstance(v, (list, tuple)) else {"$f": str(v)} if isinstance(v, float) and not math.isfinite(v) else v
out = []
for f in sys.argv[2:]:
    try: out.append(dict(file=f.replace("\\", "/"), data=clean(yaml.load(open(f, encoding="utf-8").read(), L))))
    except Exception as e: print("PyYAML itself refuses", f[-60:], str(e)[:80].replace("\n", " "))
json.dump(out, open(sys.argv[1], "w"), default=str); print(len(out), "files")
