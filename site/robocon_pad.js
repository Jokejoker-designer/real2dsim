// Copyright (c) 2026 Phan Tran Anh Quan (Jokejoker-designer)
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// Gamepad & USB-HID RC transmitter support for the Robocon page: default presets, live custom binding, deadzone/expo and localStorage persistence.
import { T, num } from './lib/lang.js';
import { part, note } from './frame.js';

const STORE_KEY = 'real2dsim_robocon_pad_v1';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const clip = (v, a, b) => Math.max(a, Math.min(b, v));

export const PRESETS = {
  gamepad: {
    deadzone: .10, expo: 1.5,
    bind: {
      drive:     { kind: 'axis', index: 1, invert: true },
      turn:      { kind: 'axis', index: 2, invert: true },
      liftUp:    { kind: 'btn',  index: 5 },
      liftDown:  { kind: 'btn',  index: 4 },
      liftAxis:  null,
      grip:      { kind: 'btn',  index: 0 },
      walkLeft:  { kind: 'btn',  index: 14 },
      walkRight: { kind: 'btn',  index: 15 },
      walkAxis:  null,
      cam:       { kind: 'btn',  index: 3 },
      slow:      { kind: 'btn',  index: 6 },
    },
  },
  arcade: {
    deadzone: .10, expo: 1.5,
    bind: {
      drive:     { kind: 'axis', index: 1, invert: true },
      turn:      { kind: 'axis', index: 0, invert: true },
      liftUp:    { kind: 'btn',  index: 5 },
      liftDown:  { kind: 'btn',  index: 4 },
      liftAxis:  null,
      grip:      { kind: 'btn',  index: 0 },
      walkLeft:  { kind: 'btn',  index: 14 },
      walkRight: { kind: 'btn',  index: 15 },
      walkAxis:  null,
      cam:       { kind: 'btn',  index: 3 },
      slow:      { kind: 'btn',  index: 6 },
    },
  },
  rc: {
    deadzone: .06, expo: 1.3,
    bind: {
      drive:     { kind: 'axis', index: 1, invert: false },
      turn:      { kind: 'axis', index: 0, invert: true },
      liftUp:    null,
      liftDown:  null,
      liftAxis:  { kind: 'axis', index: 2, invert: false },
      grip:      { kind: 'btn',  index: 0 },
      walkLeft:  null,
      walkRight: null,
      walkAxis:  { kind: 'axis', index: 3, invert: false },
      cam:       { kind: 'btn',  index: 1 },
      slow:      { kind: 'btn',  index: 2 },
    },
  },
};

const clonePreset = (name = 'gamepad') => {
  const src = PRESETS[name] || PRESETS.gamepad;
  return {
    preset: PRESETS[name] ? name : 'gamepad',
    deadzone: src.deadzone,
    expo: src.expo,
    bind: Object.fromEntries(Object.entries(src.bind).map(([k, v]) => [k, v ? { ...v } : null])),
  };
};

export function loadPadConfig() {
  const base = clonePreset('gamepad');
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return base;
    const out = clonePreset(saved.preset || 'gamepad');
    if (Number.isFinite(saved.deadzone)) out.deadzone = clip(saved.deadzone, .02, .3);
    if (Number.isFinite(saved.expo)) out.expo = clip(saved.expo, 1, 2.5);
    if (saved.bind && typeof saved.bind === 'object') {
      for (const k of Object.keys(out.bind)) {
        if (!(k in saved.bind)) continue;
        const b = saved.bind[k];
        if (b === null) out.bind[k] = null;
        else if (b && (b.kind === 'axis' || b.kind === 'btn') && Number.isInteger(b.index) && b.index >= 0 && b.index < 32) {
          out.bind[k] = { kind: b.kind, index: b.index, ...(b.kind === 'axis' ? { invert: !!b.invert } : {}) };
        }
      }
    }
    return out;
  } catch { return base; }
}

export function savePadConfig(cfg) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ preset: cfg.preset, deadzone: cfg.deadzone, expo: cfg.expo, bind: cfg.bind })); } catch { }
}

export function resetPadConfig(preset = 'gamepad') {
  const next = clonePreset(preset);
  savePadConfig(next);
  return next;
}

/** Shape an analog axis with deadzone and smooth exponent curve so small stick moves stay gentle. */
export function shapeAxis(raw, deadzone = .1, expo = 1.5) {
  if (!Number.isFinite(raw)) return 0;
  const a = Math.abs(raw);
  if (a <= deadzone) return 0;
  const n = clip((a - deadzone) / Math.max(.05, 1 - deadzone), 0, 1);
  return Math.sign(raw) * Math.pow(n, expo);
}

/** Find the first connected browser gamepad (PS/Xbox/Logitech or RC USB-HID). */
export function activeGamepad(preferredIndex = null) {
  const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  if (preferredIndex != null && list[preferredIndex]?.connected) return list[preferredIndex];
  for (const gp of list) if (gp && gp.connected) return gp;
  return null;
}

const btnVal = (gp, i) => {
  const b = gp?.buttons?.[i];
  if (!b) return 0;
  return typeof b === 'number' ? b : (b.pressed ? Math.max(.6, b.value || 1) : (b.value || 0));
};

function readAxis(gp, b, dz, expo) {
  if (!gp || !b) return 0;
  if (b.kind === 'axis') {
    const v = gp.axes?.[b.index] ?? 0;
    return shapeAxis(b.invert ? -v : v, dz, expo);
  }
  return btnVal(gp, b.index) > .5 ? 1 : 0;
}

function readBtn(gp, b) {
  if (!gp || !b) return false;
  if (b.kind === 'btn') return btnVal(gp, b.index) > .5;
  const v = gp.axes?.[b.index] ?? 0;
  return (b.invert ? -v : v) > .55;
}

/** Stateful reader for the animation loop: tracks edge triggers (grip, cam) and interactive binding capture. */
export class PadReader {
  constructor() {
    this.cfg = loadPadConfig();
    this.index = null;
    this.name = '';
    this.connected = false;
    this.prev = { grip: false, cam: false };
    this.learning = null; // { action, baseAxes, baseBtns }
    this.lastActive = false;
  }
  setPreset(name) { this.cfg = resetPadConfig(name); this.learning = null; }
  clearBind(action) { if (action in this.cfg.bind) { this.cfg.bind[action] = null; this.cfg.preset = 'custom'; savePadConfig(this.cfg); } }
  invertBind(action) { const b = this.cfg.bind[action]; if (b && b.kind === 'axis') { b.invert = !b.invert; this.cfg.preset = 'custom'; savePadConfig(this.cfg); } }
  setTune(key, val) {
    if (key === 'deadzone') this.cfg.deadzone = clip(val, .02, .3);
    else if (key === 'expo') this.cfg.expo = clip(val, 1, 2.5);
    savePadConfig(this.cfg);
  }
  startLearn(action) {
    const gp = activeGamepad(this.index);
    this.learning = {
      action,
      baseAxes: gp ? Array.from(gp.axes || []) : null,
      baseBtns: gp ? Array.from(gp.buttons || [], (_, i) => btnVal(gp, i)) : null,
    };
  }
  cancelLearn() { this.learning = null; }
  /** Poll once per frame. Returns { connected, name, drive, turn, lift, walk, slow, gripEdge, camEdge, active, learned, axes, buttons }. */
  poll() {
    const gp = activeGamepad(this.index);
    this.connected = !!gp;
    this.name = gp?.id || '';
    if (gp) this.index = gp.index;
    if (!gp) {
      this.prev.grip = this.prev.cam = false;
      const was = this.lastActive;
      this.lastActive = false;
      return { connected: false, name: '', drive: 0, turn: 0, lift: 0, walk: 0, slow: false, gripEdge: false, camEdge: false, active: false, dropped: was, learned: null, axes: [], buttons: [] };
    }

    const axes = Array.from(gp.axes || []);
    const buttons = Array.from(gp.buttons || [], (_, i) => btnVal(gp, i));

    // Interactive learn mode: wait for any axis to deflect > 0.45 or any button to press > 0.55
    if (this.learning) {
      if (!this.learning.baseAxes) { this.learning.baseAxes = axes.slice(); this.learning.baseBtns = buttons.slice(); }
      const { action, baseAxes, baseBtns } = this.learning;
      let hit = null;
      const axisPreferred = action === 'drive' || action === 'turn' || action === 'liftAxis' || action === 'walkAxis';
      let bestDelta = .45, bestAxis = -1, bestSign = 1;
      for (let i = 0; i < axes.length; i++) {
        const d = axes[i] - (baseAxes[i] ?? 0);
        if (Math.abs(d) > bestDelta) { bestDelta = Math.abs(d); bestAxis = i; bestSign = d < 0 ? -1 : 1; }
      }
      if (bestAxis >= 0 && (axisPreferred || bestDelta > .55)) {
        hit = { kind: 'axis', index: bestAxis, invert: bestSign < 0 };
      }
      if (!hit && !axisPreferred) {
        for (let i = 0; i < buttons.length; i++) {
          if (buttons[i] > .55 && (baseBtns[i] ?? 0) < .35) { hit = { kind: 'btn', index: i }; break; }
        }
      }
      if (hit) {
        this.cfg.bind[action] = hit;
        this.cfg.preset = 'custom';
        savePadConfig(this.cfg);
        this.learning = null;
        return { connected: true, name: this.name, drive: 0, turn: 0, lift: 0, walk: 0, slow: false, gripEdge: false, camEdge: false, active: false, dropped: false, learned: { action, bind: hit }, axes, buttons };
      }
      return { connected: true, name: this.name, drive: 0, turn: 0, lift: 0, walk: 0, slow: false, gripEdge: false, camEdge: false, active: false, dropped: false, learned: null, axes, buttons };
    }

    const { deadzone: dz, expo, bind: B } = this.cfg;
    const slow = readBtn(gp, B.slow);
    const drive = readAxis(gp, B.drive, dz, expo);
    const turn = readAxis(gp, B.turn, dz, expo);
    let lift = 0;
    if (B.liftAxis) {
      const lv = readAxis(gp, B.liftAxis, dz, 1);
      lift = lv > .25 ? 1 : lv < -.25 ? -1 : 0;
    } else {
      lift = (readBtn(gp, B.liftUp) ? 1 : 0) - (readBtn(gp, B.liftDown) ? 1 : 0);
    }
    let walk = 0;
    if (B.walkAxis) walk = readAxis(gp, B.walkAxis, dz, 1);
    else walk = (readBtn(gp, B.walkRight) ? 1 : 0) - (readBtn(gp, B.walkLeft) ? 1 : 0);

    const gripNow = readBtn(gp, B.grip), camNow = readBtn(gp, B.cam);
    const gripEdge = gripNow && !this.prev.grip;
    const camEdge = camNow && !this.prev.cam;
    this.prev.grip = gripNow; this.prev.cam = camNow;

    const active = Math.abs(drive) > 0 || Math.abs(turn) > 0 || lift !== 0 || Math.abs(walk) > 0 || gripEdge || camEdge;
    this.lastActive = active || this.lastActive;
    return { connected: true, name: this.name, drive, turn, lift, walk, slow, gripEdge, camEdge, active, dropped: false, learned: null, axes, buttons };
  }
}

const BIND_ROWS = () => [
  ['drive',     T('Tiến / lùi', 'Drive forward / back'),          true],
  ['turn',      T('Quay trái / phải', 'Turn left / right'),       true],
  ['liftUp',    T('Nâng cột (nút)', 'Lift up (button)'),          false],
  ['liftDown',  T('Hạ cột (nút)', 'Lower lift (button)'),         false],
  ['liftAxis',  T('Nâng / hạ (cần RC)', 'Lift (RC axis)'),        true],
  ['grip',      T('Kẹp / nhả càng', 'Toggle gripper'),            false],
  ['walkLeft',  T('Người lái sang trái', 'Driver step left'),     false],
  ['walkRight', T('Người lái sang phải', 'Driver step right'),    false],
  ['walkAxis',  T('Đi dọc biên (cần/núm RC)', 'Walk fence (RC axis)'), true],
  ['cam',       T('Đổi góc nhìn', 'Switch camera view'),          false],
  ['slow',      T('Giữ để đi chậm', 'Hold for slow mode'),        false],
];

export function bindLabel(b) {
  if (!b) return T('Chưa gán', 'Unassigned');
  if (b.kind === 'axis') return `${T('Trục', 'Axis')} ${b.index + 1}${b.invert ? ` (${T('đảo', 'inv')})` : ''}`;
  return `${T('Nút', 'Btn')} ${b.index}`;
}

export function padPanel(S, fold) {
  const P = S.pad || { connected: false, name: '', cfg: clonePreset('gamepad'), learning: null };
  const cfg = P.cfg || clonePreset('gamepad');
  const learning = P.learning?.action || null;
  const presets = [
    ['gamepad', T('Tay cầm (2 cần)', 'Gamepad (twin stick)')],
    ['arcade',  T('Tay cầm (1 cần)', 'Gamepad (1 stick)')],
    ['rc',      T('Tay RC (USB HID)', 'RC USB HID')],
  ];
  const stateNote = P.connected
    ? note('good', T(`Đã kết nối: ${esc(P.name)}. Đẩy nhẹ cần là xe chạy mượt theo tỉ lệ analog.`, `Connected: ${esc(P.name)}. Push gently for smooth proportional speed.`))
    : note('warn', T('Chưa nhận tay cầm. Cắm tay PS, Xbox, Logitech hoặc tay RC (USB Joystick) rồi bấm một nút.', 'No controller yet. Plug in a PS, Xbox, Logitech or RC controller (USB Joystick) and press a button.'));

  const rows = BIND_ROWS().map(([k, label, isAxis]) => {
    const b = cfg.bind[k], waiting = learning === k;
    return `<div class="pad-row">
      <div class="pad-lbl"><b>${label}</b><small>${waiting ? T('Đang chờ: gạt cần hoặc bấm nút...', 'Waiting: move a stick or press a button...') : bindLabel(b)}</small></div>
      <div class="pad-act">
        ${waiting
          ? `<button type="button" data-pad-cancel="1">${T('Hủy', 'Cancel')}</button>`
          : `<button type="button" data-pad-bind="${k}"${P.connected ? '' : ' disabled'}>${T('Gán', 'Bind')}</button>`}
        ${b && b.kind === 'axis' ? `<button type="button" data-pad-inv="${k}">${T('Đảo', 'Inv')}</button>` : ''}
        ${b ? `<button type="button" data-pad-clr="${k}" aria-label="${T('Xóa gán', 'Clear binding')}">×</button>` : ''}
      </div>
    </div>`;
  }).join('');

  const slide = (k, t, v, lo, hi, st, u) => `<label class="slide"><span>${t}</span><output>${u(v)}</output><input type="range" aria-label="${t}" data-pad-tune="${k}" min="${lo}" max="${hi}" step="${st}" value="${v}"></label>`;

  return [
    T('Tay cầm & RC', 'Gamepad & RC'),
    `<p>${T('Lái bằng tay cầm game hoặc tay RC cắm USB. Cấu hình lưu trong trình duyệt này.', 'Drive with a gamepad or a USB RC transmitter. The mapping is saved in this browser.')}</p>
    ${stateNote}
    ${part(T('Sơ đồ đặt sẵn', 'Presets'), `<div class="segment" role="group" aria-label="${T('Chọn sơ đồ tay cầm', 'Choose controller preset')}">${presets.map(([id, text]) => `<button type="button" data-pad-preset="${id}" aria-pressed="${cfg.preset === id}">${text}</button>`).join('')}</div><p class="fine">${T('Tay PS, Xbox cắm là chạy. Tay RC: chọn chế độ USB Joystick rồi bấm Gán từng kênh.', 'PS and Xbox pads just work. RC radios: switch to USB Joystick mode, then press Bind for each channel.')}</p>`)}
    ${part(T('Tùy chỉnh nút & kênh', 'Custom buttons & axes'), `<div class="pad-list">${rows}</div>`)}
    ${part(T('Độ nhạy cần gạt', 'Stick feel'), `${slide('deadzone', T('Vùng chết (deadzone)', 'Deadzone'), cfg.deadzone, .02, .30, .01, v => `${num(100 * v, 0)} %`)}${slide('expo', T('Độ mượt cần (expo)', 'Response curve (expo)'), cfg.expo, 1.0, 2.5, .1, v => num(v, 1))}`)}
    ${fold('padLive', T('Tín hiệu kênh trực tiếp', 'Live channel monitor'), `<div id="padLiveBox"><p class="fine">${P.connected ? T('Gạt cần hoặc bấm nút để xem kênh nào đang chạy.', 'Move any stick or press a button to see which axis or button moves.') : T('Cắm tay cầm để xem tín hiệu từng trục và nút.', 'Connect a controller to watch live axes and buttons.')}</p></div>`, P.connected)}
    ${fold('padNote', T('Lưu ý về tay cầm tự chế', 'About custom transmitters'), `<p class="fine">${T('Mạch thu SBUS tự chế qua cổng COM cần bộ chuyển sang USB Joystick.', 'A home-made SBUS receiver on a COM port needs a bridge to USB Joystick.')}</p>`)}`,
  ];
}

/** Updates #padLiveBox DOM in place (no innerHTML flicker on every frame when panel is open). */
export function updateLiveMonitor(box, state) {
  if (!box) return;
  if (!state.connected) return;
  const ax = state.axes.slice(0, 8), bt = state.buttons;
  if (box.dataset.n !== `${ax.length}:${bt.length}`) {
    box.dataset.n = `${ax.length}:${bt.length}`;
    const axHtml = ax.map((_, i) => `<div class="pad-ch"><span>${T('Trục', 'Axis')} ${i + 1}</span><meter min="-1" max="1" value="0" data-ax-m="${i}"></meter><code data-ax-v="${i}">0.00</code></div>`).join('');
    const btHtml = `<div class="pad-btns">${bt.slice(0, 18).map((_, i) => `<span class="pad-b" data-bt-i="${i}">B${i}</span>`).join('')}</div>`;
    box.innerHTML = `<div class="pad-chs">${axHtml}</div>${btHtml}`;
  }
  for (let i = 0; i < ax.length; i++) {
    const m = box.querySelector(`[data-ax-m="${i}"]`), v = box.querySelector(`[data-ax-v="${i}"]`);
    if (m) m.value = ax[i];
    if (v) v.textContent = ax[i].toFixed(2);
  }
  for (let i = 0; i < Math.min(18, bt.length); i++) {
    const el = box.querySelector(`[data-bt-i="${i}"]`);
    if (el) el.dataset.on = bt[i] > .5 ? '1' : '0';
  }
}
