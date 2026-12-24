// The bishop boss's options (Jordan, 2026-12-24: three priestlier bodies, three projectile looks, and afterimages to
// experiment with), switched in the Sandbox. Option 0 of each is what the levels use. Bodies keep to the mob's one ramp.
import { tone } from './mob-art.js';
import { sculptBishop, sculptBishopGhost, sculptBolt } from './boss-art.js';

export const LOOKS = ['Now', 'Prelate', 'Crozier', 'Censer'];
export const SHOTS = ['Now', 'Cross', 'Halo', 'Ember'];
export const GHOSTS = ['Now', 'Echoes', 'Glass', 'Streaks', 'Crosses', 'Incense'];
export const PATTERNS = ['Bolt', 'Laser', 'Zigzag', 'Spread', 'Mix'];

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
// flat: a material for each part's tone, with no shading (an echo); rk: how much coarser than the real body
export function sculptBishopLook(S, ramp, at, F, tag, look, { flat = null, rk = 1 } = {}) {
  if (!look && !flat) return sculptBishop(S, ramp, at, F, tag);
  const f = frame(at, F), up = u => f.p(0, u, 0), o = res => ({ res: res * rk, tag }), m = (a, b) => flat ? flat((a + b) / 2) : tone(ramp, a, b);
  // folds down a robe: darker troughs by angle, and a lit band down the front
  const robe = (folds, band) => ({ ...(flat ? flat(0.6) : { r: ramp.r }), rf: (x, y, z) => {
    const dx = x - at[0], dz = z - at[2], a = Math.atan2(dx * f.R[0] + dz * f.R[2], dx * F[0] + dz * F[2]);
    if (Math.abs(a) < band) return tone(ramp, 1, 1).r;
    return Math.cos(a * folds) < -0.45 ? (flat ? flat(0.2) : tone(ramp, 0, 0)).r : null;
  } });
  if (look === 1) {   // the prelate: the chess bishop's stem under a shoulder cape, a head, and a tall mitre
    S.lathe(at, 0.16, [0.56, 0.55], m(0, 0.75), o(0.045));
    S.lathe(up(0.16), 0.16, t => 0.56 * (0.92 - 0.2 * t * t), m(0, 0.75), o(0.045));
    S.lathe(up(0.3), 0.8, t => 0.2 + 0.2 * Math.pow(1 - t, 2.2), m(0, 1), o(0.04));
    S.lathe(up(0.98), 0.46, t => 0.42 - 0.24 * Math.pow(t, 1.5), robe(8, 0.16), o(0.035));
    S.lathe(up(1.42), 0.06, [0.24, 0.22], m(0.5, 1), o(0.03));
    S.ball(up(1.63), 0.215, m(0.2, 1), o(0.035));
    mitre(S, f, 1.78, 0.25, 0.78, m, o);
  } else if (look === 2) {   // the crozier: a wide pleated cope down to the floor, and the tallest mitre
    S.lathe(at, 0.08, [0.63, 0.62], m(0.5, 1), o(0.04));
    S.lathe(up(0.08), 1.32, t => 0.6 - 0.3 * Math.pow(t, 0.8) - 0.08 * Math.pow(t, 8), robe(9, 0.13), o(0.038));
    S.lathe(up(1.34), 0.09, [0.29, 0.25], m(0.6, 1), o(0.03));
    for (const r of [1, -1]) S.ball(f.p(r * 0.42, 1.02, 0.14), 0.115, m(0.4, 1), o(0.03));   // hands, out of the cope
    S.ball(up(1.56), 0.2, m(0.2, 1), o(0.035));
    mitre(S, f, 1.7, 0.24, 0.98, m, o);
  } else {   // the censer (and the echo of the current body): a gaunt robe, a deep hood with a dark face, a low wide mitre
    if (look === 0) { S.lathe(at, 0.32, t => 0.56 * (1 - 0.28 * t * t), m(0, 1), o(0.045)); S.lathe(up(0.3), 1.06, t => 0.17 + 0.23 * Math.pow(1 - t, 2.4), m(0, 1), o(0.04)); S.lathe(up(1.28), 0.12, [0.34, 0.26], m(0, 1), o(0.035));
      S.lathe(up(1.43), 0.66, t => 0.17 + 0.13 * Math.sin(Math.PI * Math.min(1, t / 0.62) * 0.5) - (t > 0.35 ? 0.24 * Math.pow((t - 0.35) / 0.65, 1.7) : 0), m(0, 1), o(0.03)); return; }
    S.lathe(at, 1.3, t => 0.54 * Math.pow(1 - t, 1.7) + 0.2 + 0.04 * Math.sin(t * Math.PI), robe(7, 0), o(0.038));
    S.lathe(up(1.2), 0.2, t => 0.33 - 0.09 * t, m(0.25, 0.9), o(0.032));
    const c = f.p(0, 1.6, 0), face = tone(ramp, 0, 0).r;
    S.ball(c, 0.27, { ...(flat ? flat(0.6) : { r: ramp.r }), rf: (x, y, z) => { const d = (x - c[0]) * F[0] + (z - c[2]) * F[2], s = (x - c[0]) * f.R[0] + (z - c[2]) * f.R[2]; return d > 0.12 && Math.hypot(s, (y - c[1] + 0.03) * 0.8) < 0.15 ? face : null; } }, o(0.03));
    mitre(S, f, 1.84, 0.29, 0.52, m, o);
  }
}
// What a body holds, baked about its grip: the crozier (a tall staff with a curled head) or the censer on its chain
export const PROP = { 2: [0.44, 1.02, -0.18], 3: [0.5, 1.4, -0.24] };
export function sculptBishopProp(S, ramp, at, tag, look) {
  const [x, y, z] = at, lit = tone(ramp, 0.6, 1), mid = tone(ramp, 0.2, 0.7);
  if (look === 2) {
    S.lathe([x, y - 0.98, z], 2.1, 0.038, mid, { res: 0.026, tag });
    S.lathe([x, y + 1.02, z], 0.1, [0.075, 0.06], lit, { res: 0.022, tag });
    for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI * 2.6, r = 0.27 * (1 - 0.62 * k / 26); S.ball([x + 0.27 - Math.cos(a) * r, y + 1.18 + Math.sin(a) * r, z], 0.05 - 0.012 * k / 26, lit, { res: 0.024, tag }); }
  } else {
    for (let k = 1; k <= 9; k++) S.ball([x, y - 0.075 * k, z], 0.022, lit, { res: 0.016, tag });
    S.ball([x, y - 0.88, z], 0.19, lit, { res: 0.028, tag });
    S.lathe([x, y - 0.9, z], 0.05, [0.215, 0.215], tone(ramp, 0, 0), { res: 0.024, tag });
    S.lathe([x, y - 0.72, z], 0.13, t => 0.12 * (1 - t) + 0.025, tone(ramp, 1, 1), { res: 0.022, tag });
  }
}

// ---- projectiles, pointing along -z: gold, or cyan once parried ----
export function sculptShot(S, at, tag, look, reflected = false) {
  if (!look) return sculptBolt(S, at, tag, reflected);
  const [x, y, z] = at, edge = { r: reflected ? [43, 44] : [40, 41], em: true }, core = { r: [42], em: true };
  const bar = (w, a, b) => [[-w, a], [w, a], [w, b], [-w, b]], side = (w, a, b) => [[a, -w], [b, -w], [b, w], [a, w]];
  if (look === 1) {   // a holy cross, thrown like a blade: it stands facing the camera (+z) and spins
    const face = [[1, 0, 0], UP, [0, 0, 1]];
    for (const [m, g, t] of [[edge, 0.04, 0.05], [core, 0, 0.09]]) {
      S.extrude([bar(0.045 + g, -0.46 - g, 0.3 + g)], at, t, m, { res: 0.024, ax: face, tag });
      S.extrude([side(0.045 + g, -0.25 - g, 0.25 + g)], [x, y + 0.08, z], t, m, { res: 0.024, ax: face, tag });
    }
  } else if (look === 2) {   // a halo: a ring with eight short rays and a bright heart
    for (let k = 0; k < 28; k++) { const a = k / 28 * 2 * Math.PI; S.ball([x + 0.25 * Math.cos(a), y, z + 0.25 * Math.sin(a)], 0.04, k % 2 ? core : edge, { res: 0.022, tag }); }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, u = [Math.cos(a), 0, Math.sin(a)], v = [-u[2], 0, u[0]];
      S.extrude([[[-0.035, 0.3], [0.035, 0.3], [0, 0.43]]], at, 0.03, edge, { res: 0.02, ax: [v, u, UP], tag }); }
    S.ball(at, 0.085, core, { res: 0.024, tag });
  } else {   // a coal from the censer: a white-hot heart with flames streaming back
    S.ball([x, y + 0.05, z - 0.05], 0.17, core, { res: 0.028, tag });
    S.ball([x, y, z + 0.08], 0.2, edge, { res: 0.034, tag });
    for (const [a, len, w] of [[0, 0.75, 0.13], [2.1, 0.55, 0.1], [4.2, 0.6, 0.1]]) { const u = [Math.cos(a), Math.sin(a), 0], n = [-u[1], u[0], 0];
      S.extrude([[[-w, 0], [w, 0], [w * 0.5, -len * 0.55], [0.03, -len], [-w * 0.6, -len * 0.4]]], [x + u[0] * 0.06, y + u[1] * 0.06, z + 0.1], 0.04, edge, { res: 0.028, ax: [u, [0, 0, -1], n], tag }); }
  }
}
// One square's length of laser, along -z and centred on `at`: a white core in a gold sheath
export function sculptBeam(S, [x, y, z], tag, len) {
  S.box([x, y + 0.07, z], [0.055, 0.045, len / 2], { r: [42], em: true }, { res: 0.03, tag });
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1]]) S.box([x + dx * 0.075, y + dy * 0.075, z], [dx ? 0.03 : 0.05, dy ? 0.03 : 0.05, len / 2], { r: [40, 41], em: true }, { res: 0.034, tag });
}

// ---- afterimages: one of each per square of a dash (echoes: a few along it). Parts are named tag + piece ----
export const PIECES = { 2: 4, 3: 4, 4: 2, 5: 3 };
export { sculptBishopGhost };
// 1. An echo: the body itself, flat-lit, broken up by the game into dither groups as it goes
export const sculptEcho = (S, ramp, at, tag, look) => sculptBishopLook(S, ramp, at, [0, 0, -1], tag, look, { flat: a => ({ ...tone(ramp, 0.45 + 0.55 * a, 0.45 + 0.55 * a), em: true }), rk: 1.9 });
// 2. Stained glass: a bishop in leaded panes, facing the camera. Four pieces that fall: base, robe, shoulders and head, mitre
export function sculptGlass(S, [x, y, z], tag) {
  const pane = (g, loop, r) => S.extrude([loop], [x, y, z + 0.02], 0.03, { r: [r], em: true }, { res: 0.04, tag: tag + g });
  const lead = (g, loop) => S.extrude([loop], [x, y, z - 0.02], 0.03, { r: [12], em: true }, { res: 0.05, tag: tag + g });
  lead(0, [[-0.58, 0], [0.58, 0], [0.4, 0.44], [-0.4, 0.44]]);
  pane(0, [[-0.52, 0.05], [-0.03, 0.05], [-0.03, 0.39], [-0.36, 0.39]], 35); pane(0, [[0.03, 0.05], [0.52, 0.05], [0.36, 0.39], [0.03, 0.39]], 29);
  lead(1, [[-0.4, 0.46], [0.4, 0.46], [0.24, 1.16], [-0.24, 1.16]]);
  pane(1, [[-0.35, 0.51], [-0.14, 0.51], [-0.1, 1.11], [-0.2, 1.11]], 32); pane(1, [[-0.09, 0.51], [0.09, 0.51], [0.06, 1.11], [-0.06, 1.11]], 41); pane(1, [[0.14, 0.51], [0.35, 0.51], [0.2, 1.11], [0.1, 1.11]], 36);
  lead(2, [[-0.36, 1.18], [0.36, 1.18], [0.24, 1.42], [0.24, 1.72], [-0.24, 1.72], [-0.24, 1.42]]);
  pane(2, [[-0.3, 1.22], [0.3, 1.22], [0.2, 1.4], [-0.2, 1.4]], 30); pane(2, [[-0.19, 1.45], [0.19, 1.45], [0.19, 1.67], [-0.19, 1.67]], 42);
  lead(3, [[-0.28, 1.74], [0.28, 1.74], [0.34, 2.04], [0, 2.52], [-0.34, 2.04]]);
  pane(3, [[-0.23, 1.79], [-0.03, 1.79], [-0.03, 2.4], [-0.28, 2.04]], 41); pane(3, [[0.03, 1.79], [0.23, 1.79], [0.28, 2.04], [0.03, 2.4]], 29);
}
// 3. Streaks: a square's length of speed lines at the height of each part of the body, along -z; four groups that go one by one
export function sculptStreaks(S, ramp, [x, y, z], tag, len) {
  const lit = tone(ramp, 1, 1).r, mid = tone(ramp, 0.5, 0.75).r;
  [[0.1, 0.5], [0.3, -0.46], [0.52, 0.32], [0.78, -0.24], [1.0, 0.2], [1.24, -0.3], [1.48, 0.28], [1.7, -0.2], [1.95, 0.24], [2.2, 0], [0.18, 0], [1.36, 0]].forEach(([h, r], k) =>
    S.box([x + r, y + h, z], [k % 3 ? 0.018 : 0.03, k % 3 ? 0.022 : 0.036, len / 2], { r: k === 6 || k === 9 ? [41] : k % 2 ? mid : lit, em: true }, { res: 0.05, tag: tag + k * 5 % 4 }));
}
// 4. Crosses: a gold cross burnt onto the square (piece 0) and a cross of light standing on it (piece 1)
export function sculptCrossMark(S, [x, y, z], tag) {
  const cross = (a, b, c, w) => [[[-w, -a], [w, -a], [w, b], [-w, b]], [[-c, 0.12 - w], [c, 0.12 - w], [c, 0.12 + w], [-c, 0.12 + w]]];
  for (const l of cross(0.48, 0.48, 0.32, 0.075)) S.extrude([l], [x, y + 0.012, z], 0.012, { r: [40, 41], em: true }, { res: 0.036, ax: [[1, 0, 0], [0, 0, -1], UP], tag: tag + 0 });
  for (const [w, r, d] of [[0.075, 41, 0], [0.035, 42, 0.03]]) {
    S.box([x, y + 0.85, z + d], [w, 0.85, 0.02], { r: [r], em: true }, { res: 0.04, tag: tag + 1 });
    S.box([x, y + 1.15, z + d], [0.36 + w * 0.5, w, 0.02], { r: [r], em: true }, { res: 0.04, tag: tag + 1 });
  }
}
// 5. Incense: a column of smoke, three clumps of puffs, low to high
export function sculptIncense(S, [x, y, z], tag, k = 0) {
  for (let g = 0; g < 3; g++) for (let j = 0; j < 5; j++) {
    const a = j * 2.4 + k * 1.3 + g, r = (j ? 0.24 : 0) * (1 - 0.18 * g), s = (j ? 0.17 : 0.27) * (1 - 0.16 * g);
    S.ball([x + r * Math.cos(a), y + 0.35 + 0.68 * g + 0.13 * Math.sin(a * 2), z + r * Math.sin(a)], s, { r: j % 2 ? [38, 39] : [39, 48], em: true }, { res: 0.055, tag: tag + g });
  }
}
