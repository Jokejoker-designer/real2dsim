# real2Dsim

[![A robot walks from a flat checker floor onto a real forest trail and falls](site/media/fall.webp)](site/media/real2dsim_en.mp4)

Drive a walking or wheeled robot over ground that was measured in the real world, in your browser. Physics is MuJoCo running on your own computer. There is nothing to install, no account and no advertising.

[Try it live at real2dsim.com](https://real2dsim.com) · [Watch the 47 second film](site/media/real2dsim_en.mp4) · [Tiếng Việt](README.vi.md)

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

## The six grounds

Each one is a piece of a mission from the [GrandTour dataset](https://huggingface.co/datasets/leggedrobotics/grand_tour_dataset), recorded by an ANYmal robot carrying three LiDARs.

| Name on the page | Id | Usual slope near the path | ANYmal's path |
|---|---|---|---|
| Hillside road | `duong-nhua` | 3.6° | 13.1 m |
| Construction site | `cong-truong` | 2.3° | 10.2 m |
| Leaf-covered path | `loi-la-rung` | 10° | 7.3 m |
| Rocky forest path | `loi-da` | 13.5° | 9.5 m |
| Forest slope | `doc-rung` | 17.9° | 10.1 m |
| Forest timber yard | `bai-go-rung` | 4.6° | 18.1 m |

Heights are LiDAR measurements in 5 cm cells. A cell without a LiDAR point is joined from its neighbours, up to 0.65 m away. Wider gaps stay open. The Source panel on the page lists, for each ground, how much was measured.

Friction and softness were not measured. Friction is 0.8 everywhere, and the ground is rigid unless you switch the soft soil on.

## The robots

Six come with the page. The numbers say how many of four runs reach the end of the ANYmal's path. The four runs start a few centimetres and degrees apart, and each has 90 simulated seconds.

| Robot | Hillside road | Construction site | Leaf-covered path | Rocky forest path | Forest slope | Forest timber yard |
|---|---|---|---|---|---|---|
| Unitree Go2, four legs, our sample gait | 4 | 4 | 4 | 2 | 2 | 4 |
| SpotMicro, four legs, our sample gait | 4 | 3 | 4 | 4 | 0 | 4 |
| Unitree G1, humanoid, a trained policy from [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | 3 | 0 | 0 | 0 | 0 | 0 |
| Booster T1, humanoid, a trained policy from MuJoCo Playground | 4 | 0 | 0 | 0 | 0 | 4 |
| Clearpath Husky A200, four wheels, our sample driver | 4 | 1 | 4 | 4 | 0 | 3 |
| Clearpath Jackal J100, four wheels, our sample driver | 4 | 0 | 3 | 0 | 0 | 4 |

Repeat it with `STARTS=4 node test/robots.mjs`. All of them ran with motors that never get tired or hot. The SpotMicro file gives no usable motor strength, so the page guessed it. To see that robot with real servos and a battery, open Motors. The humanoids fall, and the vehicles get stuck with the belly on a bump or a wheel in the air.

The two humanoid policies were trained by their authors on flat or slightly rough floor. Getting a humanoid across the other four grounds is open work, and a good student project.

## What you can do

- Load your own URDF, with legs or wheels, and its `.stl`, `.obj` or `.dae` meshes, as a folder or a zip. The page guesses motor strength, joint stiffness and a standing pose, marks what it guessed, and lets you change it.
- Drive with W A S D, or run a policy: JavaScript written on the page, a trained network with the settings it was trained with, a Python program on your computer, or ROS 2. See "Bring your own policy".
- Put layers around the policy: a steering layer that gives the commands, a second script for the arms, motors that are weaker or later than in training. See "The four layers".
- Read what your files leave out before the robot moves: masses, joints, sensors the policy needs. See "The check before it runs".
- Open the block diagram to see what your policy reads, what it gives back and what it lives on. When the robot falls, ask why. See "Why did it fall?".
- Attach one of ten simulated sensors, from an HC-SR04 to a Hesai XT32. Fields of view and ray counts follow the makers' data sheets, noise follows outside measurements where there are any. The numbers we had to guess are marked. On your own map they also see the objects placed on it, by the shape of each 3D model.
- **[Experimental / Untested]** Give a four-legged robot without sensors or a policy a simulated MPU-6050, see how much it helps, and take the Arduino code home. See "Sensor blocks".
- **[Experimental / Untested]** Give the robot real servos, a battery and a regulator, then leave out the common ground or run it on an empty battery and watch what happens. See "Motors, battery and wiring".
- **[Experimental / Untested]** Try a transporter on the ABU Robocon 2027 field: grip a block, climb the ramp, deliver it, see the points. See "Robocon 2027".
- Turn on the weather, set by hand or drawn at random from mild to extreme: rain that soaks in and stands in the hollows, wind with gusts, snow, ice and fog. Grip, soft ground, the push on the robot and the sensors change with it. Nothing was measured on these grounds: of 105 grip values, 36 have a published measurement for that kind of surface, 7 were measured with tyres and 62 are estimates.
- Scatter synthetic rock obstacles along the path (scattered cobbles or rockfall debris, off by default) by seed, density and scale for domain randomization and stress-testing. Rocks are strictly convex meshes seated into the local slope, colliding in MuJoCo, seen by simulated sensors and `height_scan`, and separable in "Why did it fall?".
- Download a ground and train at home in Python with MuJoCo. The package gives a policy the same numbers as the page, and reads the `policy.json` that the page saves.
- Bring a map of your own home or street, or a MuJoCo scene. See "Bring your own map".
- Connect an AI assistant through MCP at `/mcp`. It has to show you the rules and use a credit line that you wrote.

```
pip install mujoco numpy
python real2dsim_env.py --sensor xt32
python real2dsim_env.py --weather storm
python real2dsim_env.py --obstacles rockfall
python real2dsim_env.py --policy my.onnx --settings policy.json --speed 0.5
python real2dsim_env.py --policy my.onnx --settings policy.json --noise 1
```

## Bring your own policy

Drop the network and its settings file onto the page. Joint order, scales, history, rate, motor gains and standing pose come from the settings. The page shows what it understood and tries the policy on a flat floor for a few seconds.

| Trained with | Files to drop | Read from published files and walks |
|---|---|---|
| Isaac Lab | `.pt` or `.onnx`, and `env.yaml` | 7 of 7 |
| Isaac Lab, NVIDIA's rsl_rl checkpoints | `.pt` alone | 14 of 16 |
| Isaac Lab, NVIDIA's skrl checkpoints | `.pt` alone | 3 of 11 |
| Isaac Lab, NVIDIA's rl_games checkpoints | `.pth` alone | 0 of 3 |
| Unitree RL Lab | `.onnx` and `deploy.yaml` | 4 of 5 |
| mjlab | `.onnx` alone, or with `env.yaml` | 3 of 3 |
| Holosoma | `.onnx` alone | 4 of 4 |
| Berkeley Humanoid Lite | `.onnx` and its `.yaml` | 4 of 4 |
| Booster Gym | `.pt` and `T1.yaml` | 1 of 1 |
| humanoid-gym | `.pt` and `humanoid_config.py` | 1 of 1 |
| unitree_rl_gym | `.pt` and its `.yaml` | 4 of 4 |
| rl_sar | `.pt`, `config.yaml`, `base.yaml` | 13 of 13 |
| MuJoCo Playground | `.onnx` alone | 2 of 2 |
| DeepRobotics Lite3 | `.onnx` alone | 1 of 1 |

"Walks" means 16 seconds on a flat floor without a fall, and at least half of the 0.5 m/s we asked for. Nothing was typed in by hand. The robots were URDF files published by their makers or by these projects: A1, Go1, Go2, Go2W, B2, B2W, G1, H1, H1_2, ANYmal B, C and D, Lite3, D1, L4W4, TITA, GR1T1, GR1T2, T1, XBot-L, Berkeley Humanoid and Berkeley Humanoid Lite. Walking on a flat floor does not mean that a policy gets across the six grounds.

Fourteen do not walk:

- Nine of NVIDIA's networks stand still when they are told to walk after standing. Set down fresh, or told to go faster or backwards, they do follow, so the page reads them correctly.
- Two more (skrl, ANYmal D and Go2 rough) follow none of these. We do not know why.
- The two Cassie networks do not fit the URDF we found.
- One G1 network falls after four seconds, also in plain MuJoCo without this page.

- The page also reads legged_gym `_config.py` and GRU and CNN networks in ONNX. We checked these against a second program or onnxruntime, without a walking test on a published policy.
- `rl_games` checkpoints give the same numbers as PyTorch (4 published files, within 0.000002).
- **[Experimental]** `Stable-Baselines3` files also give the same numbers (3 published files), but we have not found one that walks here: their authors chose inputs of their own, which need a `policy.json`.
- Without a settings file the page tries the usual layouts, keeps the one that walks best, and says that it guessed.
- A file that does not fit is refused with the reason, and the robot holds its pose. The sample gait never takes over.
- "Save policy.json" writes everything the page understood into one file that can be dropped again.
- Sensor noise on the policy's input is off until you switch it on. The levels come from the settings of the training or from you, and you can make them up to five times as strong. If the settings give no levels, the page says so and picks none for you. The Python kit adds the same numbers with `--noise`.
- Policies that follow a recorded motion, such as a dance, are refused. So are policies made of two networks in a chain, such as walk-these-ways.

Check it with your own files: `node test/policies.mjs cases.json`. The policies and robots in the table are not in this repository.

### The check before it runs

When you drop a robot or a policy, the page compares its files before the first step. You find the result at the top of the Robot panel.

| It looks at | The robot waits when | You only get a note when |
|---|---|---|
| Mass | no part of the URDF has one and you typed none | some parts have none, or an inertia cannot be right |
| Joints | the policy moves joints the robot lacks | names are only alike, or a limit or torque is missing |
| Sensors | a manifest requires one the robot does not have, or names a link or joint it lacks | the policy needs the height of the ground, the body speed or an IMU, and the URDF names no sensor for it |
| Policy | it does not fit this robot | the page had to guess how to read it |

You can let a waiting robot run anyway, except when the policy cannot run at all.

You can type the weight of the whole robot in the Robot panel, because the masses in a URDF are often guesses. Weigh it with its battery. The page multiplies every mass and inertia by the same factor, or shares the weight out by volume if the URDF has no masses. The files you save carry the weight you typed.

"Save robot manifest" writes `robot_policy_manifest.json` with the joint names and the places of the sensors. Edit it and drop it back on the page.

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

## Sensor blocks

**[Experimental / Untested]** For robots with four legs, three joints in each, and no sensors or policy yet. The page puts a simulated MPU-6050 on the robot and connects it to a small balance program and a gait. "Tune for this robot" looks for numbers that suit it. Then the page shows how often the robot stays up and keeps walking with the block and without it, on runs that were not used for tuning.

Pick your servo, or type the two numbers from its data sheet:

| Servo | Data sheet | Weight the sample gait carried | Runs that stay up, without and with the block |
|---|---|---|---|
| DS3235 | 35 kg·cm, 0.11 s for 60° at 7.4 V | up to 5.3 kg, the most we tried | 25 and 48 of 48, at 5.3 kg |
| DS3225 | 25 kg·cm, 0.14 s for 60° at 6.8 V | up to 4 kg | 9 and 47 of 48, at 4 kg |
| MG996R | 11 kg·cm, 0.14 s for 60° at 6 V | up to 2 kg | 7 and 45 of 48, at 2 kg |

These are simulations of one SpotMicro at 2, 2.5, 3, 4 and 5.3 kg. Your robot will give other numbers.

The page starts with one set of numbers for hobby servos and another for geared motors. On five simulated servo robots, before any tuning, the servo set held 219 of 240 sideways shoves. The set for geared motors held 95 there, and without the block it was 44.

If the block helps, download the Arduino code. It drives the servos through a PCA9685 board from an ESP32, ESP32-C3 or ESP8266, or straight from the pins of a plain ESP32. After the first upload it only prints angles, and the servos stay off until you switch them on. We compared the code with the page: over a whole walk the joint angles differ by less than 0.0003 rad.

Not checked yet:

- The code has never run on a real robot.
- No data sheet says how far off a servo has to be before it pulls with all it has. The page assumes 2 degrees, and how hard the servos seem to work depends mostly on that.
- Late and loose servos count only when you pick "As sold in shops" in the Motors panel. A body that shakes with its motors and shoves from the front or behind are not simulated.
- The page spreads a weight you typed evenly. With the extra weight in the body, the MG996R robot stayed up about as often, but the page then said that the block spoils the gait.

## Motors, battery and wiring

**[Experimental / Untested]** A robot on the page starts with perfect motors: full strength at any moment, never empty, never hot. The Motors panel swaps them for parts you can buy. Pick a servo or a motor, a battery, a regulator and the wire between them. The page then works out voltage, current and heat at every step, and a joint gets only the strength the supply can give it. Most numbers come from the makers' data sheets. The panel lists the ones we had to guess.

Servos come in two kinds. "As on the sheet" has the torque and speed of the data sheet. "As sold in shops" has 80% of the torque, answers 30 ms later and has joints that are loose by 1.5°, because shops sell copies and poor servos too. The same SpotMicro with DS3235 servos, five runs of 30 seconds each on the hillside road, from spots a few centimetres apart:

| Weight | As on the sheet | As sold in shops |
|---|---|---|
| 3 kg | 2.0 to 2.6 m, fell once | 2.1 to 2.4 m |
| 4 kg | 2.2 to 2.7 m | 1.8 to 2.4 m |
| 5.3 kg | 1.8 to 2.0 m | 0.1 to 0.3 m, it hardly moves |

Then try a design mistake. These are runs of the SpotMicro at 5.3 kg with DS3235 servos as on the sheet and a 2S battery, 30 seconds on the hillside road. Every line except the last is five runs from spots a few centimetres apart:

| Mistake | Without protection | With protection |
|---|---|---|
| None | gets 1.8 to 2.0 m along the path | 1.4 to 1.8 m, it slows down when the voltage dips |
| No common ground between computer and motor supply | servos twist at random, 4 of 5 fall after 6 to 8 s | motors cut off after 1.1 to 1.3 s |
| Battery at 5% | joints let go 4 to 22 times, still gets 0.9 to 1.8 m along the path | lies down after 2.5 s |
| 3 A regulator for all 12 servos | joints let go more than 1,000 times, it sinks and falls after 13 to 24 s | lies down after 2.5 s |
| Servos fed from the 5V pin of an Arduino | 0.1 V at the lowest, falls after 15 to 19 s | lies down after 2.5 s |
| Computer on the same regulator as the servos | the computer restarts, it falls after 12 to 22 s | lies down after 4.4 to 5.4 s |
| 7.4 V servos straight on a 3S battery | servos burn at once | servos burn at once |

- Protection is a set of rules in the controller. When the cells run low, the voltage keeps dipping, the regulator is overloaded or a motor gets hot, the robot walks at half speed, then lies down and switches its motors off. If the supply recovers it gets up once and tries again. The second time it stays down.
- It lies flat on the belly because crouching costs more. The same SpotMicro draws 1.5 A standing almost straight and 4.0 A crouched to 40% of its height.
- Without a common ground no command gets through properly, so "lie down" may not arrive either. The only rule left is to cut the motor supply. A real robot needs a relay or a switch for that.
- With servos the page switches to a simpler gait that only sends angles, because that is all a hobby servo takes. It is slow on rough ground: not quite 2 m in 30 seconds here, while the sample gait with perfect motors finishes the 13 m path in 49. The supply is not the reason. The simple gait is no faster with perfect motors.
- "Why did it fall?" can name the supply as the cause. It repeats the fall 12 times with a perfect supply and looks whether the robot still falls.

Not checked yet:

- No run has been compared with a real robot, battery or regulator.
- Guesses: the voltage at which a servo lets go (3.9 V), how wild it gets without a common ground, the temperature at which it burns (130 °C), and how much weaker a nearly empty battery is.
- `[NOT INDEPENDENTLY VERIFIED]` Servos as sold in shops. The 80% comes from one DS3225 that somebody [measured at home](https://www.rockcrawler.de/thread/44471-der-servo-test-thread-ist-den-werksangaben-zu-trauen/?pageNo=4), and nobody knows whether it was genuine. We have since found nine pulls on a scale by hobbyists, from 59% to 89% with 69% in the middle, so 80% flatters most servos. The addresses are in `site/lib/measured.js`. Delay and play were measured on one real four-legged robot with servos of the 25 kg·cm class.
- Swapped plus and minus, missing capacitors, the voltage kick of a motor that brakes hard and plugs that are too small are described in the panel and not simulated.
- The Python kit does not have this yet. Its motors are perfect.

## Robocon 2027

**[Experimental / Untested]** A page of its own, `robocon.html`, with the ABU Robocon 2027 field, 40 Earth Blocks, 12 Sky Blocks and the Mustika ball. All of them can be gripped, pushed, stacked and dropped. The sizes come from the Rulebook and the Appendix V1.1 of October 2026 and sit in one file, `site/data/robocon_2027.json`. This is not an official model, and national rounds may use other rules.

- Start with the sample transporter. It is made from 11 numbers, such as weight, wheel size, lift travel and gripping force. Change them, check the robot against the size and weight rules, and download it as URDF.
- Or open your own URDF. It has to run on wheels. Every other joint gets a slider, and the lift and the gripper also get buttons and keys (R, F and G).
- Pick wheel motors, a battery and a 5 V regulator from real parts. The page adds up weight, pushing force, current and heat, and says when a choice breaks the voltage or weight rules.
- The page keeps the score of the transporter: 5 points for each block that is let go inside the Transfer Area. It also reports a block lost on the floor, a robot that reaches over a forbidden area, and one that stretches too far or carries too many blocks.
- Pick one of five ready transporters: four of our own designs and the chassis of the Clearpath Jackal. The TR Pro has a detailed 3D model and its URDF is in `site/robots/robocon_tr_meshy/`.
- Try five builds of the sample transporter. One is balanced. The others carry mistakes students make: a heavy nose, the wrong gear ratio, a heavy frame on slick tyres, a load on one side. Only real figures such as weight, gearing and grip change, so the robot fails for the reason it would in the workshop.
- Squeeze a cardboard block too hard and its wall folds along creases and stays folded. A light grip bends it and it springs back. How much a box takes, about 70 N on each side, is a guess: nobody has measured one yet.
- Drive against another robot at three levels, or without one. Watch from the driver's place at the fence, from the robot, from behind or from above. A gamepad or an RC transmitter over USB works too.
- Add your own things as a `.zip` or a folder with a MuJoCo `.xml` file and its `.obj` or `.stl` shapes. Loose parts, doors and buttons can be gripped, pushed and pressed. Motors in the file stay switched off.

In a match of 180 seconds the sample driver brings 7 blocks, or 35 points. With the largest blocks the rules allow it brings 5, because only a few millimetres are left beside each finger and it has to aim first.

Not checked yet:

- Nothing here has been compared with a real robot or a real field. Friction of the floor, the cardboard and the gripper pads is a guess you can change. So are the numbers for how a ball bounces and how fast wheels and balls roll to a stop; those sit in the data file.
- Every transporter here steers by skidding. The TR Pro has mecanum wheels in its 3D model, but it cannot drive sideways. Omni wheels, swerve drives and suction cups are not simulated either.
- The other robot follows a program and is moved along its way. It has no motors or battery of its own, so its speed says nothing about a real opponent.
- There is no builder robot. The page can pretend that one takes each block away after 4 seconds. Towers, Sky Blocks, the Mustika, retries and contact with the other team are not judged.
- The rules do not say whether a wheel on the ramp still counts as touching the ground when a block is put down. The page gives the points and tells you.

## Checked against other people's measurements

| Part | Measured by | Earlier version | Now |
|---|---|---|---|
| Livox Mid-360 | [Mitka, Klapa 2025](https://doi.org/10.5194/isprs-archives-XLVIII-1-W6-2025-147-2025) | ✓ | ✓ |
| Hesai XT32 | [GrandTour, ETH Zürich](https://grand-tour.leggedrobotics.com/), `test/xt32_noise.py` | 2.0 × noise | ✓ |
| Velodyne VLP-16 | [Glennie, Kusari, Facchin 2016](https://doi.org/10.5194/isprsarchives-XL-3-W4-55-2016) | 0.6 × noise | ✓ |
| RPLIDAR A1 | [Jafri et al. 2022](https://doi.org/10.1371/journal.pone.0272063) | 1 of 10 offsets | ✓ 9 of 10 |
| RealSense D435i | [Rustler et al. 2025](https://doi.org/10.1109/ACCESS.2025.3560810) | 0 of 1 offsets | ✓ 1 of 1 |
| VL53L5CX | [Caroleo et al. 2025](https://arxiv.org/abs/2503.03449), [Müller et al. 2022](https://arxiv.org/abs/2208.12624) | 0 of 7 offsets | ≈ 7 of 7, 6.8 × noise |
| HC-SR04 | [Hunter 2023](https://doi.org/10.62962/001c.87939) | 15 of 30 offsets | ✓ 29 of 30 |
| MPU-6050 | [Rudyk et al. 2020](https://doi.org/10.3390/s20174841), [Xiong et al. 2017](https://doi.org/10.18280/mmc_a.900102) | 0.5 × noise | ✓ |
| CubeMars AK60-6 | [StaccaToe 2024](https://arxiv.org/abs/2404.05039) | ✓ | ✓ |

The model was corrected to these very numbers, so the last column has to agree. The VL53L5CX is noisier because the page plays bright daylight and they measured indoors. All figures are in `site/lib/measured.js`. Run `node test/measured.mjs` to repeat the check.

Not independently verified: Unitree L2, TF-Luna, AK70-10, M3508, M2006, Pololu 37D, the accelerometer noise of the MPU-6050.

## Known limits

- A robot that gets no command for 10 seconds is paused, and the page says so. The G1 policy cannot stand still: it drifts, and after 15 to 21 seconds it falls off the edge of the path.

- ROS 2 was tested with the page and `rosbridge_server`, not with Nav2 or a real robot. The messages keep the time of the simulation, so set `use_sim_time`.
- The Python kit needs MuJoCo 4.2 for robots with flat feet. Older versions push flat feet sideways where two cells of the ground meet: an H1 that walks on the page fell after 1.7 seconds with 3.14.
- The Python kit does not read the settings files of the training frameworks. Drop them on the page first and save `policy.json`.
- A policy that wants a height map gets the true heights of the ground, not what a sensor would see. Noise can be added to them, but no blind spots.
- The noise on a policy's input is drawn anew at every step. Errors that drift or arrive late are not simulated, and the sample gait and ROS 2 get exact numbers.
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
- Flat feet and wheels sink in too, but nobody has checked them against a real robot. The sand keeps one stiffness for every sole size, because its plate tests do not say how that changes. Snow does get softer under a wide sole. A wheel that spins on the spot does not dig itself in. The pull of the soil on a rolling wheel is rough: from almost nothing to 2.7 times what Bekker's formula gives, and less than half of it in snow 8 to 15 cm deep.
- Cars that turn by skidding often get stuck in snow and mud. With the Snowfall preset, the Husky and the Jackal got stuck in 33 of 36 runs of 20 seconds on the six grounds, and in 3 of 6 on the asphalt ground. With that ground set to wet mud, the Husky stops after 9.3 of 13.6 m. It still has grip to spare there, but the sample driver spins the wheels on one side while the other side stands still. On ideal flat ground both cars keep their speed in 8 cm of snow.
- With weather on, feet and tyres have the grip of rubber and everything else that of hard plastic or metal. Those values come from tests with polyethylene, and on snow also with a steel ring. No measurement was found for frosted gravel, dirt and grass, so 0.15 there is an estimate. In dry weather every part still has 0.8.
- A robot that falls goes on until it lies still or slides off the map, for a minute at most, and the parts that touch the ground sink too. Mud does not hold on to the body when it is lifted again, only to feet.
- If the file of a robot has no collision shape where it touches the ground, the ground stays hard under it and the page says so.
- Before this version the page said friction was 0.8 and simulated 1.0, because MuJoCo takes the larger value of the two surfaces and the robot carried 1.0. That is fixed. The film was recorded before the fix.
- The sample gait is simple and falls on some of these grounds. The fall in the film is one of its real runs.

## Folders

| Folder | Contents |
|---|---|
| `site/` | The page, the six grounds, the robots |
| `site/objects/` | 51 free 3D objects at real size, see [Free 3D objects](#free-3d-objects) |
| `server/` | MCP and downloads, for Node and for Cloudflare Workers |
| `kit/` | The Python environment that goes into each download |
| `test/`, `tools/` | Checks, and the scripts that converted the robot models |

The programs that turn LiDAR maps and videos into grounds are not in this repository.

## Free 3D objects

`site/objects/` has 51 models for your own scenes: cones, barriers, kerb stops, bins, benches, street lamps, office furniture, vehicles. Use them in class, in a paper or in a product. 43 are CC BY 4.0, so name "Real2Sim3D open asset library". The 8 that start with `ph_` come from Poly Haven and are CC0.

`list.json` gives the name in both languages, the kind and the size of each one in metres. The files are `.glb`, stand on the origin and have Y up. MuJoCo does not read `.glb`, so turn one into `.stl` first (`pip install trimesh`):

```python
import trimesh
m = trimesh.load('site/objects/r2s_pallet_01.glb').to_geometry()              # metres, Y up
m.apply_transform([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]])  # Z up, as in MuJoCo
m.export('pallet.stl')
```

MuJoCo uses the convex hull of a mesh for contacts, so a robot cannot drive under a table or into a bus shelter unless you add your own boxes. We put all 51 on a floor in MuJoCo: 49 stay upright. The park bin on a post and the scooter fall over and need to be fixed in place. Weights are not given.

## Bring your own map

Three kinds of file open on the page, from the Ground panel or by dropping them anywhere. The map stays in your browser. On real2dsim.com the map check sends the server only measurements to grade it (slope, roughness, results of the test walks, place and size of a few blocks), never the map or its photos.

| What you have | What the page makes of it |
|---|---|
| A map from [Real2Sim3D](https://real2sim3d.com), as its `.zip` or handed over from its open tab | Heights, colours, solid blocks and the kind of surface per cell. Real2Sim3D guessed the surfaces from the video |
| A MuJoCo scene: `.xml` with its height files, as a folder or a `.zip` | Height fields, upright boxes and the floor plane. A height field named after its ground (`terrain_grass`, `terrain_mud`) gets that surface, and the rest of the scene counts as concrete then. Meshes and robots in the scene are left out, and the page says how many |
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

The site adds a step that is not in this repository. It opens after an import and measures how much ground the camera saw, steps, roughness and tilt. Then the sample robot walks the path in dry weather, rain, ice and snow, to see whether the weather acts on this map. There you can measure two points against a tape, and place the objects of `site/objects/` so that they are solid.

These parts also run on the site only: ruts and banks of snow or mud that feet and wheels leave behind, a year of seasons, thirty years of soil wear, snow that melts under the robot, smoothing of an imported map, and the wet and frosted look of the ground. The site also shows photos of parts that belong to their makers.

Without all that, everything described above still works.

## Contributing

Small, focused pull requests are welcome — for example, adding a new robot configuration, extending a policy framework reader (`site/lib/settings.js`, `site/lib/torch.js`, `site/lib/onnx.js`), or adding tests.

- Before you add anything to a panel or to this file, read [DESIGN.md](DESIGN.md). It says which frames to use, and `node test/frames.mjs` checks them.
- Run the relevant test scripts (such as `node test/words.mjs` for any bilingual text edits, `node test/server.mjs` / `node test/security_ip.mjs` for server changes, and `node test/robots.mjs` / `node test/policies.mjs` where applicable) before opening a PR.
- Respect the per-file licence boundaries documented in [LICENSES.md](LICENSES.md): contributions to core files (`site/lib/*` excluding `lang.js`/`known.js`, `kit/*`, `server/app.mjs`, `server/worker.mjs`, `server/join.mjs`, `tools/surface_map.py`, `tools/weather_table.*`) are licensed under **MPL-2.0**; contributions to UI, utilities, build scripts, and tests are licensed under **Apache-2.0**; third-party assets and `site/lib/known.js` must keep their original upstream licences untouched.
- To report a security or privacy issue privately, see [SECURITY.md](SECURITY.md).

## Support

`real2dsim.com` runs without accounts or advertising, and the core simulator is open source under MPL-2.0 / Apache-2.0. If the simulator or its Python kit saves time for your lab, course, or team, you can support ongoing hosting, open benchmarks, and hardware validation through [GitHub Sponsors](https://github.com/sponsors/Jokejoker-designer).

## Licences

This repository uses a two-tier open-source licence for `real2dsim` code and preserves the original licences of all third-party data and models. See [LICENSES.md](LICENSES.md) and [NOTICE](NOTICE) for the full per-file breakdown.

- **Core engine, simulation, policy readers, Python kit, and server:** [Mozilla Public License 2.0 (MPL-2.0)](LICENSE) (file-level copyleft: modifications to MPL-2.0 files must be shared under MPL-2.0).
- **Web interface, utilities, build scripts, and tests:** [Apache License 2.0 (Apache-2.0)](LICENSE-APACHE).
- **The six grounds (`site/data/`):** [CC BY-SA 4.0](LICENSE-GROUNDS), following the GrandTour project page. Give credit, state changes, and share adaptations under CC BY-SA 4.0.
- **Third-party code, models, and reference data:** `site/lib/known.js` (`BSD-3-Clause`, Isaac Lab), MuJoCo (`Apache-2.0`), three.js (`MIT`), robot models and policies (`BSD-3-Clause`, `Apache-2.0`, `MIT`), and scene assets and objects (`MIT`, `CC BY 4.0`, `CC0 1.0`) strictly retain their own original licences as listed in [LICENSES.md](LICENSES.md).

real2Dsim is an independent project. ETH Zurich, ANYbotics, Unitree, Booster Robotics, Clearpath Robotics and Google DeepMind do not endorse it.

## Credit

If you use a ground, cite GrandTour first:

> GrandTour: A Legged Robotics Dataset in the Wild for Multi-Modal Perception and State Estimation. Robotic Systems Lab, ETH Zurich. [arXiv:2602.18164](https://arxiv.org/abs/2602.18164)

Then name the mission (it is in the Source panel and in `SOURCE.txt`), the licence CC BY-SA 4.0, and real2Dsim.
