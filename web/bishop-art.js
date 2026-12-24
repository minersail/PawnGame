// The bishop boss (Jordan's picks, 2026-12-24): the prelate with its staff, the ember it fires, its laser, the markers that warn of its
// attacks, and the echoes it leaves in a dash (three styles to choose from in the Sandbox; the level uses the first).
// The body and staff keep to the mob's one ramp. The options not picked are in the git history (commit bda719b).
import { tone } from './mob-art.js';

export const ECHO_STYLES = ['Embers', 'Mirage', 'Icons'];
export const PATTERNS = ['Mix', 'Laser', 'Spread'];

const frame = (at, F) => { const R = [-F[2], 0, F[0]]; return { R, F, p: (r, u, d) => [at[0] + R[0] * r + F[0] * d, at[1] + u, at[2] + R[2] * r + F[2] * d] }; };
const UP = [0, 1, 0];

// A bishop's mitre: a lit band, two pointed panels front and back with the cleft between them, a cross on the front and two
// lappets down the back. `w` half its width, `h` its height above the band
function mitre(S, f, y, w, h, m, o) {
  const ax = [f.R, UP, f.F], panel = [[-w * 0.86, 0], [w * 0.86, 0], [w * 1.12, h * 0.42], [0, h], [-w * 1.12, h * 0.42]];
  S.lathe(f.p(0, y - 0.05, 0), 0.11, [w * 0.98, w * 1.0], m(0.6, 1), { ...o(0.03) });
  for (const d of [1, -1]) S.extrude([panel], f.p(0, y + 0.03, d * w * 0.52), w * 0.42, m(d > 0 ? 0.25 : 0, d > 0 ? 0.75 : 0.5), { ...o(0.028), rd: 0.03, ax });
  const c = f.p(0, y + 0.06 + h * 0.4, w * 0.52 + w * 0.24), s = h * 0.27;
  S.extrude([[[-0.03, -s], [0.03, -s], [0.03, s], [-0.03, s]]], c, 0.035, m(1, 1), { ...o(0.02), ax });
  S.extrude([[[-s * 0.62, -0.03], [s * 0.62, -0.03], [s * 0.62, 0.03], [-s * 0.62, 0.03]]], [c[0], c[1] + s * 0.25, c[2]], 0.035, m(1, 1), { ...o(0.02), ax });
  for (const r of [1, -1]) S.extrude([[[-0.05, 0], [0.05, 0], [0.07, -0.62], [-0.07, -0.62]]], f.p(r * w * 0.45, y, -w * 1.02), 0.04, m(0.5, 1), { ...o(0.03), ax });
}
// The prelate: a chess bishop's stem under a pleated shoulder cape, a head, and a tall mitre; about 2.6 tall.
// flat: a material for each part's tone, with no shading (an echo); rk: how much coarser than the real body
export function sculptBishop(S, ramp, at, F, tag, { flat = null, rk = 1 } = {}) {
  const f = frame(at, F), up = u => f.p(0, u, 0), o = res => ({ res: res * rk, tag }), m = (a, b) => flat ? flat((a + b) / 2) : tone(ramp, a, b);
  // folds down the cape: darker troughs by angle, and a lit band down the front
  const cape = { ...(flat ? flat(0.6) : { r: ramp.r }), rf: (x, y, z) => {
    const dx = x - at[0], dz = z - at[2], a = Math.atan2(dx * f.R[0] + dz * f.R[2], dx * F[0] + dz * F[2]);
    if (Math.abs(a) < 0.16) return (flat ? flat(1) : tone(ramp, 1, 1)).r;
    return Math.cos(a * 8) < -0.45 ? (flat ? flat(0.2) : tone(ramp, 0, 0)).r : null;
  } };
  S.lathe(at, 0.16, [0.56, 0.55], m(0, 0.75), o(0.045));
  S.lathe(up(0.16), 0.16, t => 0.56 * (0.92 - 0.2 * t * t), m(0, 0.75), o(0.045));
  S.lathe(up(0.3), 0.8, t => 0.2 + 0.2 * Math.pow(1 - t, 2.2), m(0, 1), o(0.04));
  S.lathe(up(0.98), 0.46, t => 0.42 - 0.24 * Math.pow(t, 1.5), cape, o(0.035));
  S.lathe(up(1.42), 0.06, [0.24, 0.22], m(0.5, 1), o(0.03));
  S.ball(up(1.63), 0.215, m(0.2, 1), o(0.035));
  mitre(S, f, 1.78, 0.25, 0.78, m, o);
}
// Its staff, baked about the grip: a tall shaft with a knob and a curled head, and the hand that holds it. STAFF.head: the
// middle of the curl from the grip, along the staff
export const STAFF = { at: [0.44, 1.0, -0.24], head: 1.2 };
export function sculptStaff(S, ramp, [x, y, z], tag, { flat = null, rk = 1 } = {}) {
  const m = (a, b) => flat ? flat((a + b) / 2) : tone(ramp, a, b), lit = m(0.7, 1), o = res => ({ res: res * rk, tag });
  S.lathe([x, y - 0.96, z], 2.04, 0.042, m(0.35, 0.8), o(0.026));
  S.lathe([x, y + 0.96, z], 0.1, [0.085, 0.065], lit, o(0.022));
  for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI * 2.6, r = 0.25 * (1 - 0.62 * k / 26); S.ball([x + 0.25 - Math.cos(a) * r, y + 1.13 + Math.sin(a) * r, z], 0.055 - 0.014 * k / 26, lit, o(0.024)); }
  S.ball([x, y, z], 0.11, m(0.4, 1), o(0.03));
}

// ---- attacks: gold, or cyan once parried ----
// An ember, pointing along -z: a white-hot heart with flames streaming back
export function sculptEmber(S, [x, y, z], tag, reflected = false) {
  const edge = { r: reflected ? [43, 44] : [40, 41], em: true }, core = { r: [42], em: true };
  S.ball([x, y + 0.05, z - 0.05], 0.17, core, { res: 0.028, tag });
  S.ball([x, y, z + 0.08], 0.2, edge, { res: 0.034, tag });
  for (const [a, len, w] of [[0, 0.75, 0.13], [2.1, 0.55, 0.1], [4.2, 0.6, 0.1]]) { const u = [Math.cos(a), Math.sin(a), 0], n = [-u[1], u[0], 0];
    S.extrude([[[-w, 0], [w, 0], [w * 0.5, -len * 0.55], [0.03, -len], [-w * 0.6, -len * 0.4]]], [x + u[0] * 0.06, y + u[1] * 0.06, z + 0.1], 0.04, edge, { res: 0.028, ax: [u, [0, 0, -1], n], tag }); }
}
// One square's length of laser, along -z and centred on `at`: a white core in a gold sheath
export function sculptBeam(S, [x, y, z], tag, len) {
  S.box([x, y + 0.07, z], [0.055, 0.045, len / 2], { r: [42], em: true }, { res: 0.03, tag });
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) S.box([x + dx * 0.075, y + dy * 0.075, z], [dx ? 0.03 : 0.05, dy ? 0.03 : 0.05, len / 2], { r: [40, 41], em: true }, { res: 0.034, tag });
}
// One dart of the line on the floor that shows where a shot will fly, pointing along -z
export function sculptAim(S, [x, y, z], tag) {
  S.extrude([[[-0.1, -0.3], [0, -0.2], [0.1, -0.3], [0, 0.34]]], [x, y + 0.012, z], 0.012, { r: [17, 18], em: true }, { res: 0.034, ax: [[1, 0, 0], [0, 0, -1], UP], tag });
}

// ---- echoes: `k` of `n` along the dash, the last nearest the bishop. All stand upright, staff in hand ----
const whole = (S, at, tag, flat) => { const o = { flat, rk: 1.9 }; sculptBishop(S, null, at, [0, 0, -1], tag, o); sculptStaff(S, null, [at[0] + STAFF.at[0], at[1] + STAFF.at[1], at[2] + STAFF.at[2]], tag, o); };
export function sculptEcho(S, at, tag, style, k, n) {
  if (style === 0) {   // embers: a trail cooling from white-hot at the bishop to deep red at the tail
    const heat = [12, 17, 18, 40, 41, 42], h = 1 + Math.round(k / (n - 1) * 3);
    return whole(S, at, tag, a => ({ r: [heat[h + (a > 0.8 ? 1 : a < 0.4 ? -1 : 0)]], em: true }));
  }
  if (style === 1) return whole(S, at, tag, a => ({ r: [a > 0.8 ? 5 : a < 0.4 ? 38 : 48], em: true }));   // a mirage: pale, sliced by the game into bands that slide apart
  // an icon: a flat dark saint with a gold edge, facing the camera (piece 1), and the rayed halo behind the head (piece 0)
  const [x, y, z] = at, ax = [[1, 0, 0], UP, [0, 0, 1]], shape = (g, loop, d, r, res = 0.036) => S.extrude([loop], [x, y, z + d], 0.02, { r: [r], em: true }, { res, tag: tag + g, ax });
  const ring = (r, m = 20) => Array.from({ length: m }, (_, i) => [r * Math.cos(i * 2 * Math.PI / m), 1.78 + r * Math.sin(i * 2 * Math.PI / m)]);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) * Math.PI / 6, c = Math.cos(a), s = Math.sin(a), p = (r, w) => [r * c - w * s, 1.78 + r * s + w * c]; shape(0, [p(0.6, -0.055), p(0.86, 0), p(0.6, 0.055)], -0.08, 41); }
  shape(0, ring(0.62), -0.08, 40, 0.05); shape(0, ring(0.52), -0.05, 41, 0.05);
  const body = [[[-0.56, 0], [0.56, 0], [0.5, 0.26], [0.22, 0.5], [-0.22, 0.5], [-0.5, 0.26]], [[-0.24, 0.45], [0.24, 0.45], [0.2, 1.05], [-0.2, 1.05]], [[-0.44, 0.95], [0.44, 0.95], [0.18, 1.46], [-0.18, 1.46]],
    [[-0.2, 1.42], [0.2, 1.42], [0.22, 1.8], [-0.22, 1.8]], [[-0.22, 1.76], [0.22, 1.76], [0.3, 2.1], [0, 2.58], [-0.3, 2.1]], [[0.46, 0], [0.54, 0], [0.54, 2.0], [0.46, 2.0]]];
  const grow = (loop, g) => { const cx = loop.reduce((s, p) => s + p[0], 0) / loop.length, cy = loop.reduce((s, p) => s + p[1], 0) / loop.length; return loop.map(([a, b]) => [a + Math.sign(a - cx) * g, Math.max(0, b + Math.sign(b - cy) * g)]); };
  for (const l of body) { shape(1, grow(l, 0.05), 0, 41); shape(1, l, 0.04, l === body[4] ? 13 : 12); }
  for (let i = 0; i < 12; i++) { const a = Math.PI * (1 - i / 11 * 1.35), px = 0.68 + 0.18 * Math.cos(a), py = 2.02 + 0.18 * Math.sin(a); shape(1, [[px - 0.05, py - 0.05], [px + 0.05, py - 0.05], [px + 0.05, py + 0.05], [px - 0.05, py + 0.05]], 0.04, 41); }
  shape(1, [[-0.035, 1.92], [0.035, 1.92], [0.035, 2.34], [-0.035, 2.34]], 0.08, 42); shape(1, [[-0.13, 2.12], [0.13, 2.12], [0.13, 2.19], [-0.13, 2.19]], 0.08, 42);
  shape(1, [[-0.04, 0.12], [0.04, 0.12], [0.04, 1.4], [-0.04, 1.4]], 0.08, 40);
}
