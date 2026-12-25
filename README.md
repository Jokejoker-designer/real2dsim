# real2Dsim

[![A robot walks from a flat checker floor onto a real forest trail and falls](site/media/fall.webp)](site/media/real2dsim_en.mp4)

Drive a walking or wheeled robot over ground that was measured in the real world, in your browser. Physics is MuJoCo running on your own computer. There is nothing to install, no account and no advertising.

[Watch the 47 second film](site/media/real2dsim_en.mp4) · [Tiếng Việt](README.vi.md)

The page, the downloads and the MCP server speak English and Vietnamese. The page follows your browser, and a button in the top bar switches it.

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

Five come with the page. "Path" means following the ANYmal's path from its start, one run per ground.

| Robot | Moves with | Path |
|---|---|---|
| Unitree Go2, four legs | our sample gait | Finishes four grounds. Falls on the forest slope after 8.9 of 10.5 m |
| Unitree G1, humanoid | a trained policy from [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | Finishes the hillside road. Falls within 1.5 m on the other four |
| Booster T1, humanoid | a trained policy from MuJoCo Playground | Finishes the hillside road. Falls within 4.1 m on the other four |
| Clearpath Husky A200, four wheels | our sample driver | Finishes four grounds. Gets stuck on the forest slope after 3.5 m |
| Clearpath Jackal J100, four wheels | our sample driver | Finishes the hillside road. Gets stuck within 2.5 m on the other four |

The two humanoid policies were trained by their authors on flat or slightly rough floor. Getting a humanoid across the other four grounds is open work, and a good student project.

## What you can do

- Load your own URDF, with legs or wheels. The page guesses motor strength, joint stiffness and a standing pose, marks what it guessed, and lets you change it.
- Drive with W A S D, or run a policy: JavaScript written on the page, or an ONNX file. LSTM and CNN policies do not run yet.
- Attach one of ten simulated sensors, from an HC-SR04 to a Hesai XT32. Fields of view, ray counts and noise follow the makers' data sheets. The numbers we had to guess are marked.
- Download a ground and train at home in Python with MuJoCo. The package gives a policy the same numbers as the page.
- Connect an AI assistant through MCP at `/mcp`. It has to show you the rules and use a credit line that you wrote.

```
pip install mujoco numpy
python real2dsim_env.py --sensor xt32
```

## Known limits

- On the rocky forest path (`loi-da`) one patch of 3.8 m² beside the path was hidden from the LiDAR and is joined from its surroundings. Our own check allows 2 m², so this ground fails that check.
- Logs and pallets lower than about 80 cm are not solid. Robots walk through them.
- Simulated LiDAR was compared with 12 real scans per ground, against limits fixed beforehand. Two grounds were used for tuning and passed. The other three missed the 90 % limit for ground rays, with 77.9 % on the worst one, the forest slope.
- The scans in that comparison come from the same walk as the map. It shows that places the robot passed are rebuilt well, and says nothing about places it never saw.
- Tree and vehicle models are drawings standing where the LiDAR saw something. The physics does not use them.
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

The program that turns LiDAR maps into grounds is not in this repository.

## Licences

This repository has more than one licence. [LICENSES.md](LICENSES.md) has the full list.

- Our code (page, server, Python kit): [PolyForm Noncommercial 1.0.0](LICENSE). Study, research, teaching and hobby use are fine. Commercial use is not. This makes the code source-available, which is not the same as open source.
- The five grounds: [CC BY-SA 4.0](LICENSE-GROUNDS), because that is the licence the GrandTour project page gives. It allows commercial use, and we cannot take that away. Give credit and share changes under the same licence.
- MuJoCo, three.js, the robots and the models keep their own licences.

real2Dsim is an independent project. ETH Zurich, ANYbotics, Unitree, Booster Robotics, Clearpath Robotics and Google DeepMind do not endorse it.

## Credit

If you use a ground, cite GrandTour first:

> GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. [arXiv:2602.18164](https://arxiv.org/abs/2602.18164)

Then name the mission (it is in the Source panel and in `SOURCE.txt`), the licence CC BY-SA 4.0, and real2Dsim.
