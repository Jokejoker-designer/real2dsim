// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Writes the table of the weather for the page (site/lib/weather_table.js) and for the Python kit from tools/weather_table.json, which also holds the sources.   node tools/weather_table.mjs
import fs from 'node:fs'; const t = JSON.parse(fs.readFileSync(new URL('./weather_table.json', import.meta.url), 'utf8')), { why, sources, ...plain } = t, MAIN = ['BMS100', 'TILE21', 'JAKOBSEN', 'ICEASPH', 'WABIAN', 'CHENMUD', 'ADHESION', 'ZEMKE', 'SWMM', 'TURB', 'BEAUFORT', 'LISA'], cite = MAIN.map(i => sources.find(s => s.id === i)).filter(Boolean).map(({ id, title, url }) => ({ id, title, url }));
const basis = { all: 0, measured: 0, tyre: 0, estimate: 0 }; for (const s of Object.values(why.friction)) for (const v of Object.values(s)) if (v?.kind) { basis.all++; basis[v.kind]++; } // how many grip values were measured on that kind of surface
const HEADER = `// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)\n// SPDX-License-Identifier: MPL-2.0\n//\n// This Source Code Form is subject to the terms of the Mozilla Public\n// License, v. 2.0. If a copy of the MPL was not distributed with this\n// file, You can obtain one at https://mozilla.org/MPL/2.0/.\n\n`;
fs.writeFileSync(new URL('../site/lib/weather_table.js', import.meta.url), `${HEADER}// Made by tools/weather_table.mjs from tools/weather_table.json. Change that file, not this one.\nexport const TABLE = ${JSON.stringify({ ...plain, cite, basis })};\n`); fs.writeFileSync(new URL('../kit/weather_table.json', import.meta.url), JSON.stringify(t) + '\n'); // the kit keeps every source, for whoever has to cite them
