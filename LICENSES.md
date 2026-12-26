# Licences by Part

`real2dsim` (`real2Dsim`) is Copyright (c) 2026 Phan Tran Anh Quan (`Jokejoker-designer`). First-party code is released under a two-tier open-source model (**MPL-2.0** for the core engine and **Apache-2.0** for the web interface, utilities, and tests), while all bundled third-party datasets, robot models, policies, parameter tables, and libraries strictly retain their original upstream licences. See [NOTICE](NOTICE) for consolidated attribution notices.

---

## 1. Core Technical Engine (`MPL-2.0`)

**Licence:** [Mozilla Public License Version 2.0 (MPL-2.0)](LICENSE) (also bundled for the Python kit in [kit/LICENSE](kit/LICENSE)).

*File-level copyleft summary:* You may use and combine these files in larger (including commercial) projects, but any modifications to these MPL-2.0 files must be shared back under MPL-2.0.

| Area | Files | Notes |
|---|---|---|
| Core simulation, URDF/mesh, policy, sensor & weather libraries | `site/lib/policy.js`, `site/lib/settings.js`, `site/lib/intake.js`, `site/lib/onnx.js`, `site/lib/torch.js`, `site/lib/tensor.js`, `site/lib/yaml.js`, `site/lib/trial.js`, `site/lib/robot.js`, `site/lib/dae.js`, `site/lib/load.js`, `site/lib/zip.js`, `site/lib/sim.js`, `site/lib/gait.js`, `site/lib/drive.js`, `site/lib/ground.js`, `site/lib/dots.js`, `site/lib/dots_write.js`, `site/lib/source.js`, `site/lib/sensors.js`, `site/lib/rays.js`, `site/lib/sensors_en.js`, `site/lib/weather.js`, `site/lib/weather_table.js`, `site/lib/soil.js`, `site/lib/link.js`, `site/lib/stack.js`, `site/lib/why.js`, `site/lib/look.js`, `site/lib/cover.js`, `site/lib/record.js`, `site/lib/mapfile.js`, `site/lib/bring.js`, `site/lib/package.js` | Excludes `site/lib/lang.js` (Apache-2.0) and `site/lib/known.js` + `site/lib/LICENSE-isaaclab.txt` (BSD-3-Clause). `site/lib/soil.js` cites UW-Madison Terramechanics Reference Data (CC BY 4.0) for its dry-sand plate-test fits. |
| Python training & simulation kit | `kit/real2dsim_env.py`, `kit/real2dsim_fast.py`, `kit/real2dsim_policy.py`, `kit/serve_policy.py`, `kit/real2dsim_sensors.py`, `kit/real2dsim_weather.py`, `kit/weather_table.json` | `kit/weather_table.json` is kept as comment-free JSON and is covered under MPL-2.0. `kit/real2dsim_env.py` cites UW-Madison Terramechanics Reference Data (CC BY 4.0) for soil fits. |
| Server core (MCP & package assembly) | `server/app.mjs`, `server/worker.mjs`, `server/join.mjs` | Excludes `server/dev.mjs` (Apache-2.0). |
| Surface classification & weather table tools | `tools/surface_map.py`, `tools/weather_table.mjs`, `tools/weather_table.json` | `tools/weather_table.json` is kept as comment-free JSON and is covered under MPL-2.0 (literature citations are recorded inside its `sources` field). |

---

## 2. Web Interface, Utilities, Build Scripts & Tests (`Apache-2.0`)

**Licence:** [Apache License, Version 2.0 (Apache-2.0)](LICENSE-APACHE) (with attribution notices in [NOTICE](NOTICE)).

Permissive open-source licence allowing reuse, modification, and redistribution with attribution and preservation of copyright and `NOTICE` files.

| Area | Files | Notes |
|---|---|---|
| Browser UI & shell | `site/index.html`, `site/style.css`, `site/app.js`, `site/brains.js`, `site/check.js`, `site/film.js`, `site/hud.js`, `site/layers.js`, `site/map.js`, `site/panels.js`, `site/props.js`, `site/sense.js`, `site/senses.js`, `site/sky.js`, `site/view.js`, `site/weather_view.js`, `site/worker.js` | Frontend presentation, 3D scene rendering glue, and Web Worker shell. |
| Localization helper | `site/lib/lang.js` | Bilingual Vietnamese/English formatting helper. |
| Outside check of a saved run, file formats | `site/check_run.py`, `site/schema/*.json` | Uses only official MuJoCo, NumPy, SciPy and onnxruntime. The schemas are kept as comment-free JSON. |
| Local development server | `server/dev.mjs` | Local HTTP runner for development and testing. |
| Build & robot conversion scripts | `tools/build_go2.py`, `tools/build_robots.py`, `tools/build_site.mjs`, `tools/check_dist_ip.mjs`, `tools/deploy_safe.ps1`, `tools/add_map.mjs` | First-party conversion and static packaging scripts. |
| First-party test suite | `test/*.mjs`, `test/*.py` (all 47 test scripts directly under `test/`) | Excludes the third-party robot fixture in `test/robots/spotmicro/` (MIT). |

---

## 3. Third-Party Assets, Data, Models & Libraries

None of the third-party components listed below are relicensed to MPL-2.0 or Apache-2.0. Each retains its original copyright holders and licence terms.

| Part | Files | Licence | Upstream Source & Authors |
|---|---|---|---|
| Five LiDAR grounds | `site/data/` | [CC BY-SA 4.0](LICENSE-GROUNDS) | [GrandTour](https://grand-tour.leggedrobotics.com/), Robotic Systems Lab, ETH Zurich (arXiv:2602.18164), adapted by real2Dsim |
| Isaac Lab robot reference parameters (standing poses, motor gains, action scales) | `site/lib/known.js`, `site/lib/LICENSE-isaaclab.txt` | [BSD-3-Clause](site/lib/LICENSE-isaaclab.txt) | [Isaac Lab](https://github.com/isaac-sim/IsaacLab) v2.2.0, Copyright (c) 2022-2025, The Isaac Lab Project Developers (additional small JS glue in `known.js` by Phan Tran Anh Quan is provided under the same BSD-3-Clause terms) |
| Unitree Go2 model | `site/robots/go2/` | [BSD-3-Clause](site/robots/go2/LICENSE) | [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), Unitree Robotics |
| Unitree G1 model | `site/robots/unitree_g1/` | [BSD-3-Clause](site/robots/unitree_g1/LICENSE) | MuJoCo Menagerie, Unitree Robotics |
| Booster T1 model | `site/robots/booster_t1/` | [Apache-2.0](site/robots/booster_t1/LICENSE) | MuJoCo Menagerie, Booster Robotics |
| Walking policies of G1 and T1, with joint gains & standing poses | `walk.onnx` and `setup.json` in `site/robots/unitree_g1/` and `site/robots/booster_t1/` | [Apache-2.0](site/robots/unitree_g1/LICENSE-walk.onnx) | [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground), Google DeepMind |
| Clearpath Husky A200 & Jackal J100 models | `site/robots/clearpath_husky_a200/`, `site/robots/clearpath_jackal_j100/` | [BSD-3-Clause](site/robots/clearpath_husky_a200/LICENSE) | [clearpath_common](https://github.com/clearpathrobotics/clearpath_common), Clearpath Robotics |
| SpotMicro test model | `test/robots/spotmicro/` | [MIT](test/robots/spotmicro/LICENSE) | Copyright (c) 2020 mike4192 |
| Trees and bushes | `site/assets/` | [MIT](site/assets/LICENSES.txt) | [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree), SamG-Coder and contributors |
| Vehicles, firewood, pallets, timber rail | `site/assets/` | [CC BY 4.0](site/assets/LICENSES.txt) | Real2Sim3D, created with Meshy |
| MuJoCo for the browser | `site/vendor/mujoco/` | [Apache-2.0](site/vendor/mujoco/LICENSE.txt) | DeepMind Technologies Limited (`@mujoco/mujoco`) |
| IBM Plex Sans typeface | `site/fonts/` | [SIL OFL 1.1](site/fonts/LICENSE-IBM-PLEX.txt) | [IBM Plex](https://github.com/IBM/plex), Copyright 2019 IBM Corp. |
| Pictures of the five grounds | `site/pictures/` (`duong-nhua`, `cong-truong`, `loi-la-rung`, `loi-da`, `doc-rung`) | CC BY-SA 4.0 | Rendered by the page from the GrandTour grounds above |
| Pictures of the five robots | `site/pictures/` (named after the folders in `site/robots/`) | Licence of each robot model above | Rendered by the page from those models |
| three.js | `site/vendor/three/` | [MIT](site/vendor/three/LICENSE.txt) | three.js authors |
| Soil plate-test data (refitted numbers cited in `site/lib/soil.js` and `kit/real2dsim_env.py`) | Referenced in `site/lib/soil.js`, `kit/real2dsim_env.py` | CC BY 4.0 (refitted) | [Terramechanics Reference Data](https://zenodo.org/records/24634640), UW-Madison |
| Demonstration films | `site/media/` | CC BY-SA 4.0 | real2Dsim (depicts the GrandTour grounds above; music made with ACE-Step 1.5) |

---

### Provenance & Modification Notes

- **About the grounds:** The GrandTour project page states CC BY-SA 4.0 for the data, while the tag on Hugging Face says MIT (both seen on 24 December 2026). We follow the stricter licence (CC BY-SA 4.0).
- **What we changed in the robots:** Rewrote each one as a single plain URDF file, thinned the drawn meshes, and coloured the two Clearpath vehicles ourselves. Mass, size, and joint limits are the makers' numbers. The two policy files (`walk.onnx`) are unchanged.
- **What we changed in the GrandTour data:** Cut a part out of the point map of one mission, gathered the points into 5 cm cells, removed things standing on the ground from the ground surface, removed passers-by by comparing single LiDAR scans, joined small gaps, coloured the ground from the front camera, added solid blocks for the simulation, and thinned the points for the simulated sensors.
