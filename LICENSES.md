# Licences by part

| Part | Files | Licence | From |
|---|---|---|---|
| Page, server, Python kit, tests, tools | `site/*.js`, `site/*.html`, `site/*.css`, `site/lib/`, `server/`, `kit/`, `test/`, `tools/` | [PolyForm Noncommercial 1.0.0](LICENSE) | real2Dsim |
| Five grounds | `site/data/` | [CC BY-SA 4.0](LICENSE-GROUNDS) | [GrandTour](https://grand-tour.leggedrobotics.com/), Robotic Systems Lab, ETH Zurich, changed by real2Dsim |
| Unitree Go2 | `site/robots/go2/` | [BSD-3-Clause](site/robots/go2/LICENSE) | [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), Unitree Robotics |
| SpotMicro, used by the tests | `test/robots/spotmicro/` | [MIT](test/robots/spotmicro/LICENSE) | mike4192 |
| Trees and bushes | `site/assets/` | [MIT](site/assets/LICENSES.txt) | [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) |
| Vehicles, firewood, pallets, timber rail | `site/assets/` | [CC BY 4.0](site/assets/LICENSES.txt) | Real2Sim3D, made with Meshy |
| MuJoCo for the browser | `site/vendor/mujoco/` | [Apache-2.0](site/vendor/mujoco/LICENSE.txt) | Google DeepMind |
| three.js | `site/vendor/three/` | [MIT](site/vendor/three/LICENSE.txt) | three.js authors |
| Soil numbers in `site/lib/soil.js` and `kit/real2dsim_env.py` | | CC BY 4.0, refitted | [Terramechanics Reference Data](https://zenodo.org/records/24634640), UW-Madison |
| Film | `site/media/` | CC BY-SA 4.0 | real2Dsim. Shows the parts above. Music made with ACE-Step 1.5 |

About the grounds: the GrandTour project page states CC BY-SA 4.0 for the data, and the tag on Hugging Face says MIT (both seen on 24 December 2026). We follow the stricter one.

What we changed in the GrandTour data: cut a part out of the point map of one mission, gathered the points into 5 cm cells, took things standing on the ground out of the ground surface, removed passers-by by comparing single lidar scans, joined small gaps, coloured the ground from the front camera, added solid blocks for the simulation, and thinned the points for the simulated sensors.
