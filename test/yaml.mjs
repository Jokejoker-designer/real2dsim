// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// The page's YAML reader against PyYAML: python test/yaml_answers.py files... | node test/yaml.mjs
import fs from 'fs'; import { parseYAML } from '../site/lib/yaml.js';
const same = (a, b, p = '') => { if (typeof b === 'object' && b && '$f' in b) b = b.$f === 'inf' ? Infinity : b.$f === '-inf' ? -Infinity : NaN; if (Object.is(a, b) || a === b) return null; if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) return `${p}: ${a.length} items, not ${b.length}`; for (let i = 0; i < a.length; i++) { const r = same(a[i], b[i], `${p}[${i}]`); if (r) return r; } return null; } if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const r = same(a[k], b[k], `${p}.${k}`); if (r) return r; } return null; } return `${p}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`; };
let ok = 0, n = 0; for (const { file, data } of JSON.parse(fs.readFileSync('test/tmp/yaml.json'))) { n++; try { const r = same(parseYAML(fs.readFileSync(file, 'utf8')), data); if (r) console.log('FAIL', file.slice(-70), r.slice(0, 200)); else ok++; } catch (e) { console.log('FAIL', file.slice(-70), e.message); } }
console.log(`${ok} of ${n} files read as PyYAML reads them`);
