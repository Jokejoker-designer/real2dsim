# Licences by part

| Part | Files | Licence | From |
|---|---|---|---|
| Page, server, Python kit, tests, tools | `site/*.js`, `site/*.html`, `site/*.css`, `site/lib/`, `server/`, `kit/`, `test/`, `tools/` | [PolyForm Noncommercial 1.0.0](LICENSE) | real2Dsim |
| Five grounds | `site/data/` | [CC BY-SA 4.0](LICENSE-GROUNDS) | [GrandTour](https://grand-tour.leggedrobotics.com/), Robotic Systems Lab, ETH Zurich, changed by real2Dsim |
| Unitree Go2 | `site/robots/go2/` | [BSD-3-Clause](site/robots/go2/LICENSE) | [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie), Unitree Robotics |
| Unitree G1 | `site/robots/unitree_g1/` | [BSD-3-Clause](site/robots/unitree_g1/LICENSE) | MuJoCo Menagerie, Unitree Robotics |
| Booster T1 | `site/robots/booster_t1/` | [Apache-2.0](site/robots/booster_t1/LICENSE) | MuJoCo Menagerie, Booster Robotics |
| Walking policies of G1 and T1, with their joint gains and standing poses | `walk.onnx` and `setup.json` in the two folders above | [Apache-2.0](site/robots/unitree_g1/LICENSE-walk.onnx) | [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground), Google DeepMind |
| Clearpath Husky A200, Jackal J100 | `site/robots/clearpath_husky_a200/`, `site/robots/clearpath_jackal_j100/` | [BSD-3-Clause](site/robots/clearpath_husky_a200/LICENSE) | [clearpath_common](https://github.com/clearpathrobotics/clearpath_common), Clearpath Robotics |
| SpotMicro, used by the tests | `test/robots/spotmicro/` | [MIT](test/robots/spotmicro/LICENSE) | mike4192 |
| Trees and bushes | `site/assets/` | [MIT](site/assets/LICENSES.txt) | [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) |
| Vehicles, firewood, pallets, timber rail | `site/assets/` | [CC BY 4.0](site/assets/LICENSES.txt) | Real2Sim3D, made with Meshy |
| MuJoCo for the browser | `site/vendor/mujoco/` | [Apache-2.0](site/vendor/mujoco/LICENSE.txt) | Google DeepMind |
| three.js | `site/vendor/three/` | [MIT](site/vendor/three/LICENSE.txt) | three.js authors |
| Soil numbers in `site/lib/soil.js` and `kit/real2dsim_env.py` | | CC BY 4.0, refitted | [Terramechanics Reference Data](https://zenodo.org/records/24634640), UW-Madison |
| Standing poses, motor gains and action scales of Isaac Lab's robots, in `site/lib/known.js` | | [BSD-3-Clause](site/lib/LICENSE-isaaclab.txt) | [Isaac Lab](https://github.com/isaac-sim/IsaacLab) v2.2.0, The Isaac Lab Project Developers |
| Film | `site/media/` | CC BY-SA 4.0 | real2Dsim. Shows the parts above. Music made with ACE-Step 1.5 |

About the grounds: the GrandTour project page states CC BY-SA 4.0 for the data, and the tag on Hugging Face says MIT (both seen on 24 December 2026). We follow the stricter one.

What we changed in the robots: rewrote each one as a single plain URDF file, thinned the drawn meshes, and coloured the two Clearpath vehicles ourselves. Mass, size and joint limits are the makers' numbers. The two policy files are unchanged.

What we changed in the GrandTour data: cut a part out of the point map of one mission, gathered the points into 5 cm cells, took things standing on the ground out of the ground surface, removed passers-by by comparing single lidar scans, joined small gaps, coloured the ground from the front camera, added solid blocks for the simulation, and thinned the points for the simulated sensors.
