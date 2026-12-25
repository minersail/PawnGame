// The king boss (Jordan picked the throne, with the puppeteer's hands, and the royal seal for his summons, 2026-12-25).
// Everything is baked facing -z round its own spot and placed by the rig.
import { tone } from './mob-art.js';
const UP = [0, 1, 0], GOLD = { r: [40, 41], em: true }, HOT = { r: [41, 42], em: true };
const frame = (at, F) => { const R = [-F[2], 0, F[0]]; return { at, R, F, p: (r, u, d) => [at[0] + R[0] * r + F[0] * d, at[1] + u, at[2] + R[2] * r + F[2] * d] }; };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const limb = (S, pts, r0, r1, mat, o) => { const N = pts.length - 1; for (let i = 0; i < N; i++) { const L = Math.hypot(...pts[i + 1].map((v, k) => v - pts[i][k])), n = Math.max(1, Math.ceil(L / (Math.min(r0, r1) * 0.7))); for (let k = 0; k <= n; k++) { const t = (i + k / n) / N; S.ball(lerp(pts[i], pts[i + 1], k / n), r0 + (r1 - r0) * t, mat, o); } } };
const folds = (f, ramp, n, base = [0, 1], front = 0.16) => ({ r: ramp.r, rf: (x, y, z) => { const dx = x - f.at[0], dz = z - f.at[2], a = Math.atan2(dx * f.R[0] + dz * f.R[2], dx * f.F[0] + dz * f.F[2]);
  return front && Math.abs(a) < front ? tone(ramp, 1, 1).r : Math.cos(a * n) < -0.45 ? tone(ramp, 0, 0).r : null; } });
const cross = (S, f, u, s, m, o, d = 0) => { const ax = [f.R, UP, f.F], c = f.p(0, u + s, d), w = s * 0.24;
  for (const a of [0, 1, 2, 3]) { const [cx, cy] = [Math.cos(a * Math.PI / 2), Math.sin(a * Math.PI / 2)], q = (l, t) => [cx * l - cy * t, cy * l + cx * t]; S.extrude([[q(0, -w * 0.6), q(s, -w * 1.7), q(s, w * 1.7), q(0, w * 0.6)]], c, 0.08, m, { ...o, ax }); } };
// An open crown: a band, `n` flared points with a bead on each. y: the band's foot
function crown(S, f, y, r, h, n, ramp, tag, res = 0.028) {
  const o = { res, tag }, lit = tone(ramp, 0.65, 1), mid = tone(ramp, 0.4, 1);
  S.lathe(f.p(0, y, 0), 0.13, [r, r * 1.05], lit, o); S.lathe(f.p(0, y + 0.04, 0), 0.045, [r * 1.1, r * 1.1], tone(ramp, 0, 0.4), o);
  for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n, out = f.R.map((v, i) => v * Math.sin(a) + f.F[i] * Math.cos(a)), side = [out[2], 0, -out[0]], w = r * Math.PI / n * 0.98;
    const tilt = [out[0] * 0.28, 0.96, out[2] * 0.28], c = f.p(0, y + 0.12, 0).map((v, i) => v + out[i] * r * 1.0), nn = [out[0] * 0.96, -0.28, out[2] * 0.96];
    S.extrude([[[-w, 0], [w, 0], [w * 0.62, h * 0.38], [0, h], [-w * 0.62, h * 0.38]]], c, 0.055, mid, { ...o, ax: [side, tilt, nn] });
    S.ball(c.map((v, i) => v + tilt[i] * h), 0.055, lit, o); }
}
// Two dark eyes under the crown
const brow = (S, f, u, d, tag) => { for (const s of [1, -1]) S.ball(f.p(s * 0.095, u, d), 0.042, { r: [12] }, { res: 0.02, tag }); };
const beard = (S, f, u, d, w, h, ramp, tag) => S.extrude([[[-w, 0], [w, 0], [w * 0.85, -h * 0.5], [0, -h], [-w * 0.85, -h * 0.5]]], f.p(0, u, d), 0.1, { r: tone(ramp, 0.5, 1).r, rf: (x, y, z) => Math.sin(((x - f.at[0]) * f.R[0] + (z - f.at[2]) * f.R[2]) * 46) < -0.55 ? tone(ramp, 0.1, 0.1).r : null }, { res: 0.026, rd: 0.03, ax: [f.R, UP, f.F], tag });
const ermine = (S, f, u, r, n, ramp, tag, d = 0) => { for (let k = 0; k < n; k++) { const a = 2 * Math.PI * (k + 0.5) / n; S.ball(f.p(r * Math.sin(a), u + 0.02 * (k % 2), d + r * Math.cos(a)), 0.115, tone(ramp, 0.65, 1), { res: 0.03, tag }); if (k % 2) S.ball(f.p(r * 1.13 * Math.sin(a), u - 0.05, d + r * 1.13 * Math.cos(a) + 0.02), 0.045, tone(ramp, 0, 0), { res: 0.022, tag }); } };

// The old king on his throne, whose back is a wall of the castle: about 2.9 tall. His hands are parts of their own
export function sculptKing(S, ramp, at, F, tag) {
  const f = frame(at, F), up = u => f.p(0, u, 0), o = res => ({ res, tag }), m = (a, b) => tone(ramp, a, b), ax = [f.R, UP, f.F];
  S.box(up(0.1), [0.72, 0.1, 0.68], m(0, 0.6), { ...o(0.045), ax }); S.box(f.p(0, 0.28, -0.05), [0.62, 0.09, 0.56], m(0.1, 0.8), { ...o(0.045), ax });
  const back = [[-0.56, 0], [0.56, 0], [0.6, 1.75], [0.4, 1.95], [0.22, 2.05], [0, 2.4], [-0.22, 2.05], [-0.4, 1.95], [-0.6, 1.75]];
  S.extrude([back], f.p(0, 0.36, -0.5), 0.16, m(0.1, 0.8), { ...o(0.04), ax, rd: 0.03 });
  S.extrude([back.map(([a, b]) => [a * 0.76, 0.1 + b * 0.84])], f.p(0, 0.36, -0.39), 0.05, m(0, 0.25), { ...o(0.036), ax });
  for (const s of [1, -1]) { S.lathe(f.p(s * 0.58, 0.36, -0.5), 1.95, 0.085, m(0.3, 1), o(0.032)); S.ball(f.p(s * 0.58, 2.38, -0.5), 0.12, m(0.6, 1), o(0.03));   // posts
    S.box(f.p(s * 0.55, 0.62, -0.08), [0.09, 0.28, 0.38], m(0.05, 0.6), { ...o(0.036), ax }); S.box(f.p(s * 0.55, 0.94, -0.04), [0.11, 0.05, 0.45], m(0.6, 1), { ...o(0.03), ax }); }
  cross(S, f, 2.72, 0.16, m(0.8, 1), o(0.024), -0.5);
  S.box(f.p(0, 0.62, -0.05), [0.42, 0.3, 0.34], m(0.1, 0.7), { ...o(0.04), ax });
  S.extrude([[[-0.4, 0], [0.4, 0], [0.46, -0.58], [-0.46, -0.58]]], f.p(0, 0.94, 0.33), 0.14, { r: ramp.r, rf: (x, y, z) => { const r = (x - at[0]) * f.R[0] + (z - at[2]) * f.R[2]; return Math.abs(r) < 0.07 ? m(1, 1).r : Math.cos(r * 24) < -0.5 ? m(0, 0).r : null; } }, { ...o(0.034), rd: 0.04, ax });
  S.lathe(f.p(0, 0.9, -0.14), 0.72, t => 0.44 - 0.17 * Math.pow(t, 1.8), folds(f, ramp, 7, [0, 1], 0.2), o(0.036)); ermine(S, f, 1.5, 0.35, 11, ramp, tag, -0.14);
  S.ball(f.p(0, 1.84, -0.06), 0.26, m(0.3, 0.75), o(0.032)); beard(S, f, 1.78, 0.19, 0.21, 0.78, ramp, tag); brow(S, f, 1.89, 0.19, tag);
  crown(S, frame(f.p(0, 0, -0.08), F), 2.03, 0.2, 0.26, 5, ramp, tag);
}
// His eyes once he wakes, over the dark sockets. at: the king's spot; the pivot is EYES above it
export const EYES = [0, 1.89, -0.17];
export function sculptKingEyes(S, at, tag) {
  for (const s of [1, -1]) S.ball([at[0] + s * 0.095, at[1] + EYES[1], at[2] + EYES[2] - 0.035], 0.055, HOT, { res: 0.018, tag });
}
// One great hand, palm down, fingers curling over the front. s: 1 the right (+x), -1 the left; at: its middle
export function sculptKingHand(S, ramp, at, s, tag) {
  const o = res => ({ res, tag }), m = (a, b) => tone(ramp, a, b), q = (r, u, d) => [at[0] + s * r, at[1] + u, at[2] - d];
  S.lathe(q(-0.02, 0.05, -0.12), 0.13, [0.14, 0.18], m(0.05, 0.6), o(0.03));
  S.ball(q(0, 0, 0), 0.18, m(0.35, 1), o(0.03)); S.ball(q(0, -0.03, 0.1), 0.15, m(0.35, 1), o(0.03));
  for (let k = 0; k < 4; k++) { const r = -0.15 + 0.1 * k; limb(S, [q(r, -0.03, 0.16), q(r * 1.35, -0.05, 0.33), q(r * 1.5, -0.28 + 0.03 * Math.abs(k - 1.5), 0.32)], 0.054, 0.04, m(0.55, 1), o(0.024)); }
  limb(S, [q(-0.18, -0.02, 0.05), q(-0.28, -0.16, 0.2)], 0.054, 0.042, m(0.55, 1), o(0.024));
}
// The same hand clenched
export function sculptKingFist(S, ramp, at, s, tag) {
  const o = res => ({ res, tag }), m = (a, b) => tone(ramp, a, b), q = (r, u, d) => [at[0] + s * r, at[1] + u, at[2] - d];
  S.lathe(q(0, 0.12, -0.08), 0.14, [0.15, 0.2], m(0.05, 0.6), o(0.03));
  S.ball(q(0, 0, 0), 0.22, m(0.3, 0.9), o(0.03));
  for (let k = 0; k < 4; k++) { const r = -0.15 + 0.1 * k; limb(S, [q(r, 0.1, 0.14), q(r, -0.02, 0.23), q(r, -0.13, 0.15)], 0.062, 0.056, m(0.55, 1), o(0.024)); }
  limb(S, [q(-0.2, 0.02, 0.05), q(-0.16, -0.06, 0.24), q(0.02, -0.07, 0.29)], 0.058, 0.048, m(0.7, 1), o(0.024));
}
// The golden threads that hang from a hand while it summons
export function sculptKingThreads(S, at, s, tag) {
  for (let k = 0; k < 4; k++) { const r = (-0.15 + 0.1 * k) * 1.5; limb(S, [[at[0] + s * r, at[1] - 0.28, at[2] - 0.32], [at[0] + s * (r * 1.1 + 0.02), at[1] - 1.3, at[2] - 0.4]], 0.016, 0.016, GOLD, { res: 0.022, tag }); }
}
// One piece of the pulse's ring: a low glowing crest, 1 long, across the way it travels (-z)
export function sculptPulse(S, at, tag) {
  S.box([at[0], at[1] + 0.09, at[2]], [0.5, 0.075, 0.03], HOT, { res: 0.05, tag });
  S.box([at[0], at[1] + 0.03, at[2] + 0.12], [0.5, 0.025, 0.09], GOLD, { res: 0.05, tag });
}
// The royal seal a minion rises from: a ring and a crown, flat on the square; and the sparks that shoot up round it
const FLOOR = [[1, 0, 0], [0, 0, -1], UP];
const arc = (r0, r1, a0, a1, n = 26) => [...Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * r1, Math.sin(a) * r1]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = a1 + (a0 - a1) * i / n; return [Math.cos(a) * r0, Math.sin(a) * r0]; })];
export function sculptSeal(S, at, tag) {
  const [x, y, z] = at, o = { res: 0.026, tag, ax: FLOOR }, a = Math.PI / 2, c = [x, y + 0.014, z];
  S.extrude([arc(0.5, 0.57, a, a + 1.98 * Math.PI)], c, 0.012, GOLD, o); S.extrude([arc(0.4, 0.435, a, a + 1.98 * Math.PI)], c, 0.012, { r: [40], em: true }, o);
  S.extrude([[[-0.24, -0.2], [0.24, -0.2], [0.31, 0.16], [0.12, -0.02], [0, 0.24], [-0.12, -0.02], [-0.31, 0.16]]], c, 0.012, GOLD, o);
}
export function sculptSealSparks(S, [x, y, z], tag) {
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI, h = 0.35 + 0.35 * Math.abs(Math.sin(i * 2.3)); S.lathe([x + 0.52 * Math.cos(a), y + 0.02, z + 0.52 * Math.sin(a)], h, t => 0.035 * (1 - t), HOT, { res: 0.02, tag }); }
}
