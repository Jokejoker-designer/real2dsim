// SPDX-License-Identifier: BSD-3-Clause
// Copyright (c) 2022-2025, The Isaac Lab Project Developers (https://github.com/isaac-sim/IsaacLab/blob/main/CONTRIBUTORS.md)
// See LICENSE-isaaclab.txt in this directory for the full BSD-3-Clause license text.
//
// Third-party data notice: Robot standing poses, joint regex patterns, motor gains, torque limits,
// and action scales in KNOWN below are reference parameters from Isaac Lab v2.2.0 (isaaclab_assets
// and isaaclab_tasks) and remain strictly under BSD-3-Clause (NOT relicensed to MPL-2.0).
// Additional real2dsim glue (MOTOR_NETS linear fits and bilingual NET helper):
// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer), provided under the same BSD-3-Clause license.
//
// How Isaac Lab trained its own robots: standing angles, motor values, action scale. Copied as numbers from isaaclab_assets and isaaclab_tasks v2.2.0 (BSD-3-Clause, Copyright (c) 2022-2025, The Isaac Lab Project Developers).
/** In training, the motors of these robots were a small network that was taught by the real motor. A straight line fitted to that network (torque = kp × angle error − kd × speed) gives these numbers. */
export const MOTOR_NETS = { anydrive: { kp: 80, kd: 5.5 }, go1: { kp: 20, kd: .8 } }; // fitted with r² .98 and .997
const NET = (vi, en) => [`Khi huấn luyện, động cơ là một mạng riêng. Trang dùng đường thẳng khớp gần nhất với mạng đó: ${vi}.`, `In training the motors were a network of their own. The page uses the straight line closest to that network: ${en}.`];
const DOG = { '.*L_hip_joint': .1, '.*R_hip_joint': -.1, 'F[LR]_thigh_joint': .8, 'R[LR]_thigh_joint': 1, '.*_calf_joint': -1.5 }, LEG = ['.*_hip_joint', '.*_thigh_joint', '.*_calf_joint'];
const ANY = { only: ['[LR][FH]_HAA', '[LR][FH]_HFE', '[LR][FH]_KFE'], stand: { '.*HAA': 0, '.*F_HFE': .4, '.*H_HFE': -.4, '.*F_KFE': -.8, '.*H_KFE': .8 }, kp: 80, kd: 5.5, torque: 80, scale: .5, note: NET('kp 80, kd 5,5', 'kp 80, kd 5.5') };
export const KNOWN = [
  { name: 'Unitree quadrupeds (A1, Go1, Go2)', only: LEG, stand: DOG, kp: 25, kd: .5, scale: .25 }, { name: 'ANYmal', ...ANY },
  { name: 'Unitree H1', only: ['.*_hip_yaw', '.*_hip_roll', '.*_hip_pitch', '.*_knee', 'torso', '.*_ankle', '.*_shoulder_pitch', '.*_shoulder_roll', '.*_shoulder_yaw', '.*_elbow'], stand: { '.*_hip_pitch': -.28, '.*_knee': .79, '.*_ankle': -.52, '.*_shoulder_pitch': .28, '.*_elbow': .52 }, kp: { '.*_hip_yaw': 150, '.*_hip_roll': 150, '.*_hip_pitch': 200, '.*_knee': 200, torso: 200, '.*_ankle': 20, '.*_shoulder_.*': 40, '.*_elbow': 40 }, kd: { '.*_hip_.*': 5, '.*_knee': 5, torso: 5, '.*_ankle': 4, '.*_shoulder_.*': 10, '.*_elbow': 10 }, torque: { '.*_hip_.*': 300, '.*_knee': 300, torso: 300, '.*_ankle': 100, '.*_shoulder_.*': 300, '.*_elbow': 300 }, scale: .5, command: { min: [0, 0, -1], max: [1, 0, 1] } },
  { name: 'Unitree G1 (37 joints)', only: ['.*_hip_yaw_joint', '.*_hip_roll_joint', '.*_hip_pitch_joint', '.*_knee_joint', 'torso_joint', '.*_ankle_pitch_joint', '.*_ankle_roll_joint', '.*_shoulder_pitch_joint', '.*_shoulder_roll_joint', '.*_shoulder_yaw_joint', '.*_elbow_pitch_joint', '.*_elbow_roll_joint', '.*_(zero|one|two|three|four|five|six)_joint'], stand: { '.*_hip_pitch_joint': -.2, '.*_knee_joint': .42, '.*_ankle_pitch_joint': -.23, '.*_elbow_pitch_joint': .87, left_shoulder_roll_joint: .16, right_shoulder_roll_joint: -.16, '.*_shoulder_pitch_joint': .35, left_one_joint: 1, right_one_joint: -1, left_two_joint: .52, right_two_joint: -.52 }, kp: { '.*_hip_yaw_joint': 150, '.*_hip_roll_joint': 150, '.*_hip_pitch_joint': 200, '.*_knee_joint': 200, torso_joint: 200, '.*_ankle_.*': 20, '.*': 40 }, kd: { '.*_hip_.*': 5, '.*_knee_joint': 5, torso_joint: 5, '.*_ankle_.*': 2, '.*': 10 }, torque: { '.*_ankle_.*': 20, '.*': 300 }, armature: { '.*_(zero|one|two|three|four|five|six)_joint': .001, '.*': .01 }, scale: .5, command: { min: [0, -.5, -1], max: [1, .5, 1] } },
  { name: 'Boston Dynamics Spot', only: ['[fh][lr][_.]hx', '[fh][lr][_.]hy', '[fh][lr][_.]kn'], stand: { '[fh]l[_.]hx': .1, '[fh]r[_.]hx': -.1, 'f[rl][_.]hy': .9, 'h[rl][_.]hy': 1.1, '.*[_.]kn': -1.5 }, kp: 60, kd: 1.5, torque: { '.*[_.]h[xy]': 45, '.*[_.]kn': 115 }, scale: .2, command: { min: [-2, -1.5, -2], max: [3, 1.5, 2] } },
];
