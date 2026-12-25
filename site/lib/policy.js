// What a policy sees and what its numbers mean. The same list is used by the page, the Python kit and the MCP server.
export const CONTRACT = {
  rate_hz: 50, action: 'target = stand + action_scale × action (rad), one number per joint', action_scale: .25,
  observation: [['base_lin_vel', 3, 'tốc độ thân, hệ trục thân, m/s (bỏ phần này nếu policy nhận 9 + 3n số)'], ['base_ang_vel', 3, 'tốc độ quay thân, rad/s'], ['projected_gravity', 3, 'hướng trọng lực trong hệ trục thân, đứng thẳng là 0 0 -1'], ['command', 3, 'lệnh: tiến m/s, ngang m/s, quay rad/s'], ['joint_pos', 'n', 'góc khớp trừ góc đứng, rad'], ['joint_vel', 'n', 'tốc độ khớp, rad/s'], ['last_action', 'n', 'hành động lần trước']],
  scales: { one: { lin: 1, ang: 1, cmd: [1, 1, 1], qd: 1 }, legged_gym: { lin: 2, ang: .25, cmd: [2, 2, .25], qd: .05 }, playground: { lin: 1, ang: 1, cmd: [1, 1, 1], qd: 1, late: true, action: .5 } }, // late: the command comes last
};
export const order = (joints, how, an) => { // 'urdf' = one leg after another, 'type' = all first joints, then all second joints (Isaac Lab)
  if (Array.isArray(how)) return how.map(n => { const i = joints.findIndex(j => j.name === n); if (i < 0) throw new Error(`Policy cần khớp "${n}" nhưng robot không có.`); return i; });
  const all = joints.map((_, i) => i); if (how !== 'type') return all; const d = new Map(); an.legs.forEach(g => g.js.forEach((j, k) => d.set(j.i, k))); return all.sort((a, b) => (d.get(a) ?? 9) - (d.get(b) ?? 9) || a - b);
};
export function observe(s, cmd, last, ord, stand, sc, withLin) { const o = []; if (withLin) o.push(...s.v.map(v => v * sc.lin)); o.push(...s.w.map(v => v * sc.ang), ...s.g); const c = cmd.map((v, i) => v * sc.cmd[i]); if (!sc.late) o.push(...c); for (const i of ord) o.push(s.q[i] - stand[i]); for (const i of ord) o.push(s.qd[i] * sc.qd); o.push(...last); if (sc.late) o.push(...c); return Float32Array.from(o); }
export class PolicyRunner { // fn(obs) -> n numbers
  constructor(fn, size, set, an, o = {}) { this.fn = fn; this.ord = order(set.joints, o.order, an); const n = this.ord.length; if (size != null && size !== 9 + 3 * n && size !== 12 + 3 * n) throw new Error(`Policy nhận ${size} số, robot này có ${n} khớp nên cần ${12 + 3 * n} (có tốc độ thân) hoặc ${9 + 3 * n} (không có).`); this.lin = size !== 9 + 3 * n; this.sc = CONTRACT.scales[o.scales || 'one']; this.k = o.action_scale ?? this.sc.action ?? .25; this.stand = o.stand ?? set.joints.map(j => j.stand); this.set = set; this.reset(); }
  reset() { this.last = new Array(this.ord.length).fill(0); }
  step(s, cmd) { const a = this.fn(observe(s, cmd, this.last, this.ord, this.stand, this.sc, this.lin), s.t), n = this.ord.length; if (!a || a.length !== n) throw new Error(`Policy phải trả về ${n} số, đang trả về ${a?.length ?? 'không có gì'}.`); const out = this.set.joints.map(j => j.stand); for (let i = 0; i < n; i++) { const v = +a[i]; if (!Number.isFinite(v)) throw new Error('Policy trả về số không hợp lệ (NaN).'); out[this.ord[i]] = this.stand[this.ord[i]] + this.k * v; } this.last = Array.from(a, Number); return out; }
}
