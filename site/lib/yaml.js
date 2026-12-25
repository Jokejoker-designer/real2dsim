// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Small YAML reader for training settings (Isaac Lab env.yaml, Unitree deploy.yaml, rl_sar, legged_gym). Same answers as PyYAML on those files, tags such as !!python/tuple are read as plain data and nothing is ever run.
import { T } from './lang.js';
const bad = (l, why = '') => new Error(T(`File YAML hỏng ở dòng ${l + 1}${why ? ': ' + why : ''}.`, `The YAML file is broken at line ${l + 1}${why ? ': ' + why : ''}.`));
const BOOL = { yes: true, no: false, true: true, false: false, on: true, off: false };
function scalar(s) {
  if (s === '' || s === '~' || /^(null|Null|NULL)$/.test(s)) return null; if (/^(yes|Yes|YES|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/.test(s)) return BOOL[s.toLowerCase()];
  if (/^[-+]?(0|[1-9][0-9_]*)$/.test(s)) return +s.replace(/_/g, ''); if (/^[-+]?0x[0-9a-fA-F_]+$/.test(s)) return parseInt(s.replace(/_/g, ''), 16); if (/^[-+]?0[0-7_]+$/.test(s)) return parseInt(s.replace(/_/g, ''), 8); if (/^([-+]?([0-9][0-9_]*)\.[0-9_]*([eE][-+][0-9]+)?|\.[0-9][0-9_]*([eE][-+][0-9]+)?)$/.test(s)) return +s.replace(/_/g, ''); if (/^[-+]?\.(inf|Inf|INF)$/.test(s)) return s[0] === '-' ? -Infinity : Infinity; if (/^\.(nan|NaN|NAN)$/.test(s)) return NaN; return s;
}
const ESC = { n: '\n', t: '\t', r: '\r', 0: '\0', '"': '"', '\\': '\\', '/': '/', e: '\x1b', a: '\x07', b: '\b', f: '\f', v: '\v', ' ': ' ', N: '\x85', _: '\xa0' };
export function parseYAML(text) {
  const L = text.replace(/^\uFEFF/, '').split(/\r?\n/), anchors = {}; let i = 0; // i: line being read
  const blank = s => /^\s*(#.*)?$/.test(s), ind = s => s.length - s.trimStart().length, skip = () => { while (i < L.length && (blank(L[i]) || /^(%|---\s*$)/.test(L[i]))) i++; };
  const tail = s => { let q = 0; for (let k = 0; k < s.length; k++) { const c = s[k]; if (q === 1) { if (c === "'") { if (s[k + 1] === "'") k++; else q = 0; } } else if (q === 2) { if (c === '\\') k++; else if (c === '"') q = 0; } else if (c === "'" && (k === 0 || /[\s[{,:]/.test(s[k - 1]))) q = 1; else if (c === '"' && (k === 0 || /[\s[{,:]/.test(s[k - 1]))) q = 2; else if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) return s.slice(0, k).trimEnd(); } return s.trimEnd(); };
  const colon = s => { let q = 0, d = 0; if (s[0] === '"' || s[0] === "'") { const c = s[0]; let k = 1; while (k < s.length && s[k] !== c) k += c === '"' && s[k] === '\\' ? 2 : 1; while (c === "'" && s[k + 1] === "'") { k += 2; while (k < s.length && s[k] !== c) k++; } k++; while (s[k] === ' ') k++; return s[k] === ':' && (k + 1 === s.length || s[k + 1] === ' ') ? k : -1; } if ('[{'.includes(s[0])) return -1; for (let k = 0; k < s.length; k++) { if (s[k] === ':' && (k + 1 === s.length || /\s/.test(s[k + 1])) && !d && !q) return k; } return -1; }; // where a key ends
  const quoted = (s, k) => { const c = s[k++]; let o = ''; for (;;) { if (k >= s.length) return null; if (s[k] === c) { if (c === "'" && s[k + 1] === "'") { o += "'"; k += 2; continue; } return [o, k + 1]; } if (c === '"' && s[k] === '\\') { const e = s[k + 1]; if (e === 'x') { o += String.fromCharCode(parseInt(s.slice(k + 2, k + 4), 16)); k += 4; } else if (e === 'u') { o += String.fromCharCode(parseInt(s.slice(k + 2, k + 6), 16)); k += 6; } else if (e === '\n') { k += 2; while (s[k] === ' ') k++; } else { o += ESC[e] ?? e; k += 2; } continue; } if (s[k] === '\n') { let n = 0; o = o.trimEnd(); while (/\s/.test(s[k])) { if (s[k] === '\n') n++; k++; } o += n > 1 ? '\n'.repeat(n - 1) : ' '; continue; } o += s[k++]; } };
  function flow(s, k) { // inside [ ] or { }: [value, next]
    const ws = () => { for (;;) { while (/\s/.test(s[k] ?? '')) k++; if (s[k] === '#' && /\s/.test(s[k - 1] ?? ' ')) { while (k < s.length && s[k] !== '\n') k++; } else break; } }; ws(); let name = null; for (;;) { const m = /^(?:!\S*|&(\S+))\s*/.exec(s.slice(k, k + 200)); if (!m || (s[k] !== '!' && s[k] !== '&')) break; if (m[1]) name = m[1]; k += m[0].length; ws(); } const keep = v => { if (name) anchors[name] = v; return [v, k]; }; const c = s[k];
    if (c === '[') { const o = []; k++; for (;;) { ws(); if (s[k] === ']') { k++; return keep(o); } if (k >= s.length) return null; const r = flow(s, k); if (!r) return null; k = r[1]; ws(); if (s[k] === ':') { const q = flow(s, k + 1); if (!q) return null; o.push({ [r[0]]: q[0] }); k = q[1]; ws(); } else o.push(r[0]); if (s[k] === ',') k++; else if (s[k] !== ']') return k >= s.length ? null : (() => { throw bad(i); })(); } }
    if (c === '{') { const o = {}; k++; for (;;) { ws(); if (s[k] === '}') { k++; return keep(o); } if (k >= s.length) return null; const r = flow(s, k); if (!r) return null; k = r[1]; ws(); if (s[k] === ':') { k++; ws(); if (s[k] === ',' || s[k] === '}') o[r[0]] = null; else { const q = flow(s, k); if (!q) return null; o[r[0]] = q[0]; k = q[1]; ws(); } } else o[r[0]] = null; if (s[k] === ',') k++; else if (s[k] !== '}') return k >= s.length ? null : (() => { throw bad(i); })(); } }
    if (c === '"' || c === "'") { const r = quoted(s, k); if (!r) return null; k = r[1]; return keep(r[0]); } if (c === '*') { const m = /^\*[^\s,\]}]+/.exec(s.slice(k)); k += m[0].length; return [anchors[m[0].slice(1)], k]; }
    let e = k; while (e < s.length && !/[,\]}[{]/.test(s[e]) && !(s[e] === ':' && /[\s,\]}]/.test(s[e + 1] ?? ' ')) && !(s[e] === '#' && /\s/.test(s[e - 1]))) e++; const v = s.slice(k, e).trim().replace(/\s*\n\s*/g, ' '); k = e; return keep(scalar(v));
  }
  function value(s, at, col) { // what comes after "key:" or "- "; at: indent of the parent, col: where s starts
    let name = null; s = s.trim(); for (let m; (m = /^(?:!\S*|&(\S+))(?:\s+|$)/.exec(s));) { if (m[1]) name = m[1]; s = s.slice(m[0].length); } const keep = v => { if (name) anchors[name] = v; return v; };
    if (/^\*\S+$/.test(tail(s))) { i++; const n = tail(s).slice(1); if (!(n in anchors)) throw bad(i - 1, `*${n}`); return keep(anchors[n]); }
    if (s === '' || s[0] === '#') { i++; skip(); if (i < L.length && (ind(L[i]) > at || (ind(L[i]) === at && /^\s*-(\s|$)/.test(L[i]) && col !== -1))) return keep(node(ind(L[i]))); return keep(null); }
    if (/^[|>][-+0-9]*\s*(#.*)?$/.test(s)) { const fold = s[0] === '>', chomp = /[-+]/.exec(s)?.[0]; i++; const B = []; let d = null; while (i < L.length && (L[i].trim() === '' || ind(L[i]) > at)) { if (L[i].trim() && d == null) d = ind(L[i]); B.push(L[i++]); } const R = B.map(l => l.slice(d ?? 0)); let end = 0; while (R.length && !R.at(-1).trim()) { R.pop(); end++; } let v = fold ? R.join('\n').replace(/([^\n])(\n+)(?=[^\n ])/g, (_, c, n) => c + (n.length > 1 ? '\n'.repeat(n.length - 1) : ' ')) : R.join('\n'); if (chomp !== '-' && R.length) v += '\n'; if (chomp === '+') v += '\n'.repeat(end); return keep(v); }
    if ('[{"\''.includes(s[0])) { const from = i; let all = s, r; for (;;) { r = '[{'.includes(s[0]) ? flow(all, 0) : quoted(all, 0); if (r) break; if (++i >= L.length) throw bad(from); all += '\n' + L[i]; } const more = all.slice(r[1]).trim(); if (more && more[0] !== '#') throw bad(i); i++; return keep(r[0]); }
    let v = tail(s); i++; while (i < L.length && !blank(L[i]) && ind(L[i]) > at && !/^\s*#/.test(L[i]) && tail(s) === s.trimEnd()) { v += ' ' + tail(L[i].trim()); i++; } return keep(scalar(v)); // a plain text may go on in the next lines
  }
  function node(at) { // a block that starts at this indent
    skip(); if (i >= L.length) return null; const first = L[i].slice(at);
    if (/^-(\s|$)/.test(first)) { const o = []; for (;;) { skip(); if (i >= L.length || ind(L[i]) !== at || !/^-(\s|$)/.test(L[i].slice(at))) break; const rest = L[i].slice(at + 1), pad = rest.length - rest.trimStart().length, body = rest.trim(); const m = /^((?:!\S*|&\S+)\s+)*/.exec(body)[0], b = body.slice(m.length); if (/^-(\s|$)/.test(b) || (!'!&'.includes(body[0] ?? ' ') && body && colon(b) >= 0 && !'[{'.includes(b[0]))) { L[i] = ' '.repeat(at + 1 + pad) + rest.trimStart(); o.push(node(at + 1 + pad)); } else o.push(value(body, at, -1)); } return o; }
    if (colon(tail(first)) < 0) return value(first, at - 1, 0); const o = {};
    for (;;) { skip(); if (i >= L.length || ind(L[i]) !== at) { if (i < L.length && ind(L[i]) > at) throw bad(i); break; } const s = L[i].slice(at), t = s, c = colon(t); if (c < 0) { if (/^-(\s|$)/.test(s)) break; throw bad(i); } let k = t.slice(0, c).trim(); k = '"\''.includes(k[0]) ? quoted(k, 0)[0] : k; const v = value(t.slice(c + 1), at, 0); if (k === '<<') { for (const m of [].concat(v)) for (const q in m) if (!(q in o)) o[q] = m[q]; } else o[k] = v; } return o;
  }
  skip(); if (i >= L.length) return null; const v = node(ind(L[i])); skip(); if (i < L.length && !/^(---|\.\.\.)/.test(L[i])) throw bad(i); return v;
}
