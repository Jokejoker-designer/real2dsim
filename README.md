# real2Dsim

[![A robot walks from a flat checker floor onto a real forest trail and falls](site/media/fall.webp)](site/media/real2dsim_en.mp4)

Drive a walking or wheeled robot over ground that was measured in the real world, in your browser. Physics is MuJoCo running on your own computer. There is nothing to install, no account and no advertising.

[Watch the 47 second film](site/media/real2dsim_en.mp4) · [Tiếng Việt](README.vi.md)

The page, the downloads and the MCP server speak English and Vietnamese. The page follows your browser, and a button in the top bar switches it.

The top bar also has three levels. Beginner shows the robot, the ground, the weather and one button. Intermediate adds controllers, sensors and the block diagram. Engineer shows every parameter, the code, the logs and the download. A level changes what you see. The physics and the results stay the same. `?level=3` in the address opens the engineer level.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer. We test with 24.

```
git clone https://github.com/Jokejoker-designer/real2dsim
cd real2dsim
node server/dev.mjs
```

Open http://localhost:8120. There is no build step and nothing to download from npm.

## The five grounds

Each one is a piece of a mission from the [GrandTour dataset](https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), recorded by an ANYmal robot carrying three LiDARs.

| Name on the page | Id | Usual slope near the path | ANYmal's path |
|---|---|---|---|
| Hillside road | `duong-nhua` | 3.6° | 13.1 m |
| Construction site | `cong-truong` | 2.3° | 10.2 m |
| Leaf-covered path | `loi-la-rung` | 10° | 7.3 m |
| Rocky forest path | `loi-da` | 13.5° | 9.5 m |
| Forest slope | `doc-rung` | 17.9° | 10.1 m |

Heights are LiDAR measurements in 5 cm cells. A cell without a LiDAR point is joined from its neighbours, up to 0.65 m away. Wider gaps stay open. The Source panel on the page lists, for each ground, how much was measured.

Friction and softness were not measured. Friction is 0.8 everywhere, and the ground is rigid unless you switch the soft soil on.

## The robots

Five come with the page. The numbers say how many of four runs reach the end of the ANYmal's path. The four runs start a few centimetres and degrees apart, and each has 90 simulated seconds.

| Robot | Hillside road | Construction site | Leaf-covered path | Rocky forest path | Forest slope |
|---|---|---|---|---|---|
| Unitree Go2, four legs, our sample gait | 4 | 4 | 4 | 2 | 2 |
| Unitree G1, humanoid, a trained policy from [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | 3 | 0 | 0 | 0 | 0 |
| Booster T1, humanoid, a trained policy from MuJoCo Playground | 4 | 0 | 0 | 0 | 0 |
| Clearpath Husky A200, four wheels, our sample driver | 4 | 1 | 4 | 4 | 0 |
| Clearpath Jackal J100, four wheels, our sample driver | 4 | 0 | 3 | 0 | 0 |

Repeat it with `STARTS=4 node test/robots.mjs`. The humanoids fall, and the vehicles get stuck with the belly on a bump or a wheel in the air.

The two humanoid policies were trained by their authors on flat or slightly rough floor. Getting a humanoid across the other four grounds is open work, and a good student project.

## What you can do

- Load your own URDF, with legs or wheels, and its `.stl`, `.obj` or `.dae` meshes, as a folder or a zip. The page guesses motor strength, joint stiffness and a standing pose, marks what it guessed, and lets you change it.
- Drive with W A S D, or run a policy: JavaScript written on the page, a trained network with the settings it was trained with, a Python program on your computer, or ROS 2. See "Bring your own policy".
- Put layers around the policy: a steering layer that gives the commands, a second script for the arms, motors that are weaker or later than in training. See "The four layers".
- Open the block diagram to see what your policy reads, what it gives back and what it lives on. When the robot falls, ask why. See "Why did it fall?".
- Attach one of ten simulated sensors, from an HC-SR04 to a Hesai XT32. Fields of view, ray counts and noise follow the makers' data sheets. The numbers we had to guess are marked. On your own map they also see the objects placed on it, by the shape of each 3D model.
- Turn on the weather, set by hand or drawn at random from mild to extreme: rain that soaks in and stands in the hollows, wind with gusts, snow, ice and fog. Grip, soft ground, the push on the robot and the sensors change with it. Nothing was measured on these grounds: of 105 grip values, 36 have a published measurement for that kind of surface, 7 were measured with tyres and 62 are estimates.
- Download a ground and train at home in Python with MuJoCo. The package gives a policy the same numbers as the page, and reads the `policy.json` that the page saves.
- Bring a map of your own home or street, or a MuJoCo scene. See "Bring your own map".
- Connect an AI assistant through MCP at `/mcp`. It has to show you the rules and use a credit line that you wrote.

```
pip install mujoco numpy
python real2dsim_env.py --sensor xt32
python real2dsim_env.py --weather storm
python real2dsim_env.py --policy my.onnx --settings policy.json --speed 0.5
```

## Bring your own policy

Drop the network and its settings file onto the page. Joint order, scales, history, rate, motor gains and standing pose come from the settings. The page shows what it understood and tries the policy on a flat floor for a few seconds.

| Trained with | Files to drop | Read from published files and walks |
|---|---|---|
| Isaac Lab, samples of Isaac Sim | `.pt` and `env.yaml` | 2 of 2 |
| Isaac Lab, NVIDIA's rsl_rl checkpoints | `.pt` alone | 9 of 11 |
| Isaac Lab, NVIDIA's skrl checkpoints | `.pt` alone | 3 of 11 |
| Unitree RL Lab | `.onnx` and `deploy.yaml` | 1 of 1 |
| unitree_rl_gym | `.pt` and its `.yaml` | 4 of 4 |
| rl_sar | `.pt`, `config.yaml`, `base.yaml` | 13 of 13 |
| MuJoCo Playground | `.onnx` alone | 2 of 2 |

"Walks" means 16 seconds on a flat floor without a fall, and at least half of the 0.5 m/s we asked for. Nothing was typed in by hand. The robots were URDF files published by their makers or by these projects: A1, Go1, Go2, Go2W, B2, B2W, G1, H1, H1_2, ANYmal B, C and D, Lite3, D1, L4W4, TITA, GR1T1, GR1T2 and Berkeley Humanoid. Walking on a flat floor does not mean that a policy gets across the five grounds.

The ten that do not walk: eight flat-floor networks of ANYmal, A1, Go1 and Go2 stand but do not go forward when they are told to walk after standing still. The two Cassie networks do not fit the URDF we found, which names its joints differently. We do not know yet whether the first eight behave the same in Isaac Lab.

- The page also reads legged_gym `_config.py` and GRU and CNN networks in ONNX. We checked these against a second program or onnxruntime, without a walking test on a published policy.
- **[Experimental / Untested]** Readers for `rl_games` and `Stable-Baselines3` checkpoints exist in `site/lib/torch.js`, but have not been tested on any real checkpoint file yet.
- Without a settings file the page tries the usual layouts, keeps the one that walks best, and says that it guessed.
- A file that does not fit is refused with the reason, and the robot holds its pose. The sample gait never takes over.
- "Save policy.json" writes everything the page understood into one file that can be dropped again.
- Policies that follow a recorded motion, such as a dance, are refused.

Check it with your own files: `node test/policies.mjs cases.json`. The policies and robots in the table are not in this repository.

### Python and ROS 2

- **A policy in Python:** `python serve_policy.py my.onnx` (or `.pt`, or your own `.py`) answers the page over a WebSocket on your computer. The file is in every download and at `/kit/serve_policy.py`. The simulation waits for each answer, so a slow program gives the same result as a fast one. Only the page may connect. To let a script of your own connect, start it with `--allow-no-origin`. With the sample G1 policy the targets differ from the page by less than 0.00001 rad.
- **ROS 2:** start `rosbridge_server` on your computer and connect from the Controller panel. The page sends `/clock`, `/joint_states` and `/imu/data` 100 times and `/odom` and `/tf` 50 times per simulated second. It takes `/cmd_vel` (Twist or TwistStamped) and joint commands as JointState, JointTrajectory or Float64MultiArray. Tested against ROS 2 Jazzy.
- Chrome and Edge ask for access to the local network the first time the page connects. Choose Allow. Then the page can reach your own computer at `127.0.0.1`, or a robot by its numeric address, such as `ws://192.168.1.20:9090`. Other browsers may refuse the second one.

### The four layers

| Layer | Rate | What it does |
|---|---|---|
| Steering | 10 per second | Gives speed and turn: your keys, a small JavaScript function, or ROS 2 |
| Policy | as trained | Moves the joints it was trained for |
| Other joints | 50 per second | Joints the policy leaves alone hold still, or follow a second JavaScript function |
| Motors | every step | Delay, strength and stiffness, to see how much a policy forgives |

Each layer can be changed while the others stay. The page lists what happened first in a run, for example "left knee at its torque limit at 4.1 s, body tilted at 4.4 s, fell at 4.7 s". This is the order in time, it does not prove the cause. The whole setup can be saved as one zip, and every run as a CSV file with the state and the commands of all layers. Code that comes with a zip does not run until you press the button.

If a policy drives only the legs, the page holds the other joints firmly enough to carry their own weight. With the soft gains of another policy the waist swayed and the G1 fell in 6 of 6 starts, with this rule in 0 of 6.

### Why did it fall?

Many people now let an AI write their policy, and then nobody knows how it works. The block diagram draws the policy as it runs, and two buttons test it. Everything runs on your own computer, and your policy is not sent anywhere.

- **Cover each input.** The page covers one input at a time and walks again. "Without the sense of tilt it falls 4 times out of 4" tells you more than a picture of the network.
- **Why did it fall?** The page repeats the exact run that fell, digit by digit. Then it takes out one thing at a time: the delay, the weak motors, the ice, the wind, the shape of the ground. A block turns red only when the robot keeps falling with it, falls at most 2 times in 12 without it, and chance explains the difference in fewer than 1 of 1000 cases. The 12 runs start a little differently from each other. Otherwise the page says that it does not know.

The result has three parts: what was measured, what was tested, and what nobody can tell from here.

| Check | Result |
|---|---|
| Faults hidden by a random draw, 18 falls | 15 causes found, 3 "not sure", none blamed wrongly |
| An earlier rule on the same kind of draw | blamed a harmless 10 ms delay once in 20, so the rule was made stricter and all cases drawn anew |
| Official MuJoCo 4.2.0 for Python repeats three falls and their counter-runs | same outcome in every run, joints within 0.00001 rad when it starts again every half second |
| onnxruntime on the G1 policy | answers differ by at most 0.0000018 |
| The policy author's own program (MuJoCo Playground), same faults | falls with the delay and with weak motors 12 of 12 each, without a fault 0 of 12 |
| Files the page writes | valid against [JSON Schemas](site/schema), checked with Ajv |

You can check any result yourself. "Save the evidence" on the page gives you a zip with the MuJoCo scene, every command to the joints and a Python file:

```
pip install mujoco==4.2.0 numpy scipy onnxruntime
python check_run.py real2dsim_check.zip
```

Not checked by an independent tool yet:

- `[NOT INDEPENDENTLY VERIFIED]` A real robot. A cause found here may not be the cause on hardware, where joints have play and batteries sag.
- `[NOT INDEPENDENTLY VERIFIED]` Isaac Lab and unitree_mujoco. Contact is solved differently there, so a run close to the limit can end differently.
- `[NOT INDEPENDENTLY VERIFIED]` Grip 0.8 on these dry grounds. It is an estimate, nobody measured it on site.
- `[NOT INDEPENDENTLY VERIFIED]` Sinking ground. The page works it out itself, so official MuJoCo cannot repeat such a run, and the zip has no scene in that case.

## Known limits

- A robot that gets no command for 10 seconds is paused, and the page says so. The G1 policy cannot stand still: it drifts, and after 15 to 21 seconds it falls off the edge of the path.

- ROS 2 was tested with the page and `rosbridge_server`, not with Nav2 or a real robot. The messages keep the time of the simulation, so set `use_sim_time`.
- The Python kit needs MuJoCo 4.2 for robots with flat feet. Older versions push flat feet sideways where two cells of the ground meet: an H1 that walks on the page fell after 1.7 seconds with 3.14.
- The Python kit does not read the settings files of the training frameworks. Drop them on the page first and save `policy.json`.
- A policy that wants a height map gets the true heights of the ground, not what a sensor would see.
- On the rocky forest path (`loi-da`) one patch of 3.8 m² beside the path was hidden from the LiDAR and is joined from its surroundings. Our own check allows 2 m², so this ground fails that check.
- Logs and pallets lower than about 80 cm are not solid. Robots walk through them.
- Simulated LiDAR was compared with 12 real scans per ground, against limits fixed beforehand. Two grounds were used for tuning and passed. The other three missed the 90 % limit for ground rays, with 77.9 % on the worst one, the forest slope.
- The scans in that comparison come from the same walk as the map. It shows that places the robot passed are rebuilt well, and says nothing about places it never saw.
- Tree and vehicle models are drawings standing where the LiDAR saw something. The physics does not use them.
- On a map you bring, nothing was measured by LiDAR. The kind of surface is a guess from the video or your own choice, grip is a published value for that surface, and the size in metres is only as good as the camera height or the file. The page says which of these applies.
- A map can be up to 3 million cells, about 85 × 85 m. Slanted boxes, stairs made of meshes and ceilings are not read from MuJoCo scenes.
- Safari, Firefox and phones have not been tested on real devices.
- The makers' files give no motor torque for the Husky and the Jackal. The page guesses the torque at which a wheel starts to spin on dry ground.
- Tyres are simulated as soft, rounded shapes. MuJoCo makes hard cylinder wheels hop when they slide sideways over a height field.
- The G1 policy steps in place and drifts when it is told to stand: 55 cm in 4 seconds on a flat floor here, 77 cm on the model it was trained on.
- Soft soil works for four-legged robots with round feet only.
- Before this version the page said friction was 0.8 and simulated 1.0, because MuJoCo takes the larger value of the two surfaces and the robot carried 1.0. That is fixed. The film was recorded before the fix.
- The sample gait is simple and falls on some of these grounds. The fall in the film is one of its real runs.

## Folders

| Folder | Contents |
|---|---|
| `site/` | The page, the five grounds, the five robots |
| `server/` | MCP and downloads, for Node and for Cloudflare Workers |
| `kit/` | The Python environment that goes into each download |
| `test/`, `tools/` | Checks, and the scripts that converted the robot models |

The programs that turn LiDAR maps and videos into grounds are not in this repository.

## Bring your own map

Three kinds of file open on the page, from the Ground panel or by dropping them anywhere. The map stays in your browser. On real2dsim.com the map check sends the server only measurements to grade it (slope, roughness, results of the test walks, place and size of a few blocks), never the map or its photos.

| What you have | What the page makes of it |
|---|---|
| A map from [Real2Sim3D](https://real2sim3d.com), as its `.zip` or handed over from its open tab | Heights, colours, solid blocks and the kind of surface per cell. Real2Sim3D guessed the surfaces from the video |
| A MuJoCo scene: `.xml` with its height files, as a folder or a `.zip` | Height fields, upright boxes and the floor plane. Meshes and robots in the scene are left out, and the page says how many |
| A map package saved here, `real2dsim_<id>.zip` | The same map again |

The cells of your map are kept as they are, from 1 to 6 cm wide, so a gap or a groove stays as deep as in the file. Only a map of more than a million cells is gathered into cells of 5 cm, and the page says so.

When the file does not say what the ground is made of, pick one of 16 surfaces. Grip, water, ice and sinking follow it from then on. Say whether the map is indoors too, so that no rain falls through a roof. Save map gives you the package, Python package gives you the same files as for the grounds of the site.

### One package, one loader

The grounds of the site, a new one we publish and the map you bring all go through `openMap` in `site/lib/mapfile.js`. A map is a set of files that share one name:

| File | Contents | Needed |
|---|---|---|
| `<id>.json` | size, start, path, solid blocks, figures, source | yes |
| `<id>.bin.gz` | heights in mm, state of every cell, scenery points | yes |
| `<id>.surface.gz` | the surface of every cell, one byte each | no, else one surface for all of it |
| `<id>.jpg` | the ground from above, north up | no, else it is painted by surface |
| `<id>.props.json`, `<id>.dots.gz`, `<model>.glb` | 3D models, finer points for the sensors | no |

`site/lib/bring.js` turns the other two formats into this one.

### Publish a map

```
node tools/add_map.mjs map.zip about.json picture.webp
node test/maps.mjs
node test/objects.mjs
```

`about.json` names the map in both languages and its source. The tool refuses a map whose size in metres nobody checked, whose surface nobody named, or whose licence is not CC0, CC BY or CC BY-SA.

### What only real2dsim.com does

The site adds a step that is not in this repository. It opens after an import and measures how much ground the camera saw, steps, roughness and tilt. Then the sample robot walks the path in dry weather, rain, ice and snow, to see whether the weather acts on this map. There you can measure two points against a tape, and place objects from a library that are solid and have a 3D model. Without that step everything above still works.

## Contributing

Small, focused pull requests are welcome — for example, adding a new robot configuration, extending a policy framework reader (`site/lib/settings.js`, `site/lib/torch.js`, `site/lib/onnx.js`), or adding tests.

- Run the relevant test scripts (such as `node test/words.mjs` for any bilingual text edits, and `node test/robots.mjs` / `node test/policies.mjs` where applicable) before opening a PR.
- Respect the per-file licence boundaries documented in [LICENSES.md](LICENSES.md): contributions to core files (`site/lib/*` excluding `lang.js`/`known.js`, `kit/*`, `server/app.mjs`, `server/worker.mjs`, `server/join.mjs`, `tools/surface_map.py`, `tools/weather_table.*`) are licensed under **MPL-2.0**; contributions to UI, utilities, build scripts, and tests are licensed under **Apache-2.0**; third-party assets and `site/lib/known.js` must keep their original upstream licences untouched.

## Licences

This repository uses a two-tier open-source licence for `real2dsim` code and preserves the original licences of all third-party data and models. See [LICENSES.md](LICENSES.md) and [NOTICE](NOTICE) for the full per-file breakdown.

- **Core engine, simulation, policy readers, Python kit, and server:** [Mozilla Public License 2.0 (MPL-2.0)](LICENSE) (file-level copyleft: modifications to MPL-2.0 files must be shared under MPL-2.0).
- **Web interface, utilities, build scripts, and tests:** [Apache License 2.0 (Apache-2.0)](LICENSE-APACHE).
- **The five grounds (`site/data/`):** [CC BY-SA 4.0](LICENSE-GROUNDS), following the GrandTour project page. Give credit, state changes, and share adaptations under CC BY-SA 4.0.
- **Third-party code, models, and reference data:** `site/lib/known.js` (`BSD-3-Clause`, Isaac Lab), MuJoCo (`Apache-2.0`), three.js (`MIT`), robot models and policies (`BSD-3-Clause`, `Apache-2.0`, `MIT`), and scene assets (`MIT`, `CC BY 4.0`) strictly retain their own original licences as listed in [LICENSES.md](LICENSES.md).

real2Dsim is an independent project. ETH Zurich, ANYbotics, Unitree, Booster Robotics, Clearpath Robotics and Google DeepMind do not endorse it.

## Credit

If you use a ground, cite GrandTour first:

> GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. [arXiv:2602.18164](https://arxiv.org/abs/2602.18164)

Then name the mission (it is in the Source panel and in `SOURCE.txt`), the licence CC BY-SA 4.0, and real2Dsim.
