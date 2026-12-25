# Repository Guidelines (`real2dsim`)

## Git Commit & Authorship Rules (Mandatory)

- **NEVER automatically append `Co-Authored-By:` trailers** (such as `Co-Authored-By: Claude ...` or any AI assistant attribution) to git commit messages.
- All commits must use the repository owner's author and committer identity (`Jokejoker-designer`), unless the owner explicitly instructs crediting a specific human collaborator.
- Do not run destructive history rewrites or force pushes (`git push --force` / `--force-with-lease`) without first showing `git log --format=fuller` and obtaining explicit confirmation from the repository owner.

## Licensing & Third-Party Copyright Rules (Mandatory)

This repository uses a strict two-tier license structure for first-party code plus full preservation of third-party licenses (see `LICENSES.md` and `NOTICE`):

1. **Core engine, simulation, policy readers, Python kit, and server (`MPL-2.0`):**
   - Applies to `site/lib/*` (except `site/lib/lang.js` and `site/lib/known.js`), `kit/*`, `server/app.mjs`, `server/worker.mjs`, `server/join.mjs`, `tools/surface_map.py`, and `tools/weather_table.*`.
   - New source files in this tier must carry the standard `MPL-2.0` header (`Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)` + `SPDX-License-Identifier: MPL-2.0` + Exhibit A notice).
   - Never add comments to `.json` files (`kit/weather_table.json`, `tools/weather_table.json`).
2. **Web UI, utilities, build scripts, and tests (`Apache-2.0`):**
   - Applies to `site/index.html`, `site/style.css`, `site/*.js`, `site/lib/lang.js`, `server/dev.mjs`, `tools/build_go2.py`, `tools/build_robots.py`, `tools/build_site.mjs`, and first-party tests under `test/`.
   - New source files in this tier must carry `Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)` and `SPDX-License-Identifier: Apache-2.0`.
3. **Third-party assets and code (DO NOT relicense):**
   - Never remove, overwrite, or relicense third-party copyright notices or license files in `site/lib/known.js` and `site/lib/LICENSE-isaaclab.txt` (`BSD-3-Clause`), `LICENSE-GROUNDS` and `site/data/*` (`CC BY-SA 4.0`), `site/vendor/*`, `site/robots/*`, `site/assets/*`, or `test/robots/spotmicro/*`.

## Verification Before Committing

- Run `node test/words.mjs` whenever UI strings or bilingual messages change.
- Validate JSON syntax for modified `.json` files.
- Keep experimental or untested bridges/readers (such as `site/lib/link.js` and `rl_games`/`Stable-Baselines3` checkpoint readers in `site/lib/torch.js`) clearly labeled `[Experimental / Untested]` until verified end-to-end.
