// Knight boss and poker chip (art thread, 2026-11-30). Knight: monotone (one ramp, tones within it), built in its own
// frame: base centre `at`, facing F ([fx, 0, fz]; the game bakes enemies facing -z), right R. The rider is a separate
// part (tag + 'Rider') so the rig can knock it off cleanly; its sword is part of the rider.
import { pawnProfile, tone } from './mob-art.js';
const frame = (at, F) => {
  const R = [-F[2], 0, F[0]];
  const p = (r, u, d) => [at[0] + R[0] * r + F[0] * d, at[1] + u, at[2] + R[2] * r + F[2] * d];
  return { R, F, p };
};
// The knight's side silhouette, (forward, up) from the base centre: a Staunton horse head on a neck, with a saddle
// ledge behind for the rider.
export const KNIGHT = { base: 0.62, baseH: 0.36, thick: 0.44, saddle: [-0.66, 1.0], riderScale: 0.72 };
const HEAD = [[-0.32, 0.34], [-0.4, 0.62], [-0.44, 0.98], [-0.4, 1.3], [-0.3, 1.62], [-0.2, 1.86], [-0.12, 2.08], [-0.05, 1.96],
  [0.06, 2.02], [0.04, 1.86], [0.2, 1.8], [0.38, 1.6], [0.56, 1.42], [0.6, 1.3], [0.52, 1.2], [0.34, 1.18], [0.18, 1.2],
  [0.12, 1.08], [0.24, 0.86], [0.34, 0.6], [0.36, 0.34]];
const MANE = [[-0.44, 0.7], [-0.52, 0.98], [-0.48, 1.32], [-0.36, 1.64], [-0.22, 1.9], [-0.26, 1.66], [-0.36, 1.34], [-0.4, 1.0], [-0.38, 0.72]];
export function sculptKnight(S, ramp, at, F, tag) {
  const f = frame(at, F), K = KNIGHT, ax = [F, [0, 1, 0], f.R];
  const prof = t => K.base * (t < 0.3 ? 1 : t < 0.55 ? 1 - (t - 0.3) * 1.2 : 0.7 - (t - 0.55) * 0.3);
  S.lathe(at, K.baseH, prof, tone(ramp, 0, 0.75), { res: 0.05, tag });                                 // base
  S.lathe(f.p(0, K.baseH - 0.02, 0), 0.08, [0.5, 0.46], tone(ramp, 0.25, 1), { res: 0.04, tag });         // collar
  S.extrude([HEAD], f.p(0, 0, 0), K.thick, ramp, { res: 0.04, rd: 0.07, ax, tag });                      // head and neck
  S.extrude([MANE], f.p(0, 0, 0), K.thick * 0.55, tone(ramp, 0, 0.5), { res: 0.03, rd: 0.03, ax, tag });   // mane ridge
  for (const s of [-1, 1]) S.ball(f.p(s * (K.thick / 2 - 0.02), 1.62, 0.2), 0.045, tone(ramp, 0, 0.25), { res: 0.015, tag });   // eyes
  S.ball(f.p(0, 1.32, 0.56), [0.2, 0.06, 0.04], tone(ramp, 0, 0.25), { res: 0.015, tag });   // nostril line
  // saddle ledge behind the neck, a little wider than the neck, with a lighter rim
  S.box(f.p(0, K.saddle[1] - 0.16, K.saddle[0] + 0.16), [K.thick / 2 + 0.02, 0.16, 0.34], tone(ramp, 0.25, 0.75), { res: 0.03, rd: 0.04, tag });
  S.box(f.p(0, K.saddle[1] + 0.005, K.saddle[0] + 0.1), [K.thick / 2 + 0.06, 0.02, 0.26], tone(ramp, 0.75, 1), { res: 0.02, tag });
}
// The rider: a small pawn seated on the saddle, sword held out to its right. Pass `tilt` (radians, about the forward
// axis) and `off` to pose it falling off.
export function sculptRider(S, ramp, at, F, tag, { tilt = 0, off = [0, 0, 0], sword = false } = {}) {
  const f = frame(at, F), k = KNIGHT.riderScale, PK = 0.5;
  const base = f.p(off[0], KNIGHT.saddle[1] + 0.02 + off[1], KNIGHT.saddle[0] + 0.06 + off[2]);
  const up = [f.R[0] * Math.sin(tilt), Math.cos(tilt), f.R[2] * Math.sin(tilt)];
  const side = [f.R[0] * Math.cos(tilt), -Math.sin(tilt), f.R[2] * Math.cos(tilt)];
  const at2 = (u, r = 0) => [base[0] + up[0] * u + side[0] * r, base[1] + up[1] * u + side[1] * r, base[2] + up[2] * u + side[2] * r];
  const lax = [side, up, F];
  S.lathe(base, 1.9 * PK * k, t => pawnProfile(t) * k, ramp, { res: 0.03, ax: lax, tag });
  S.lathe(at2(1.85 * PK * k), 0.16 * PK * k, [0.52 * PK * k, 0.5 * PK * k], ramp, { res: 0.028, ax: lax, tag });
  S.ball(at2(2.55 * PK * k), 0.55 * PK * k, ramp, { res: 0.028, tag });
  if (!sword) return;   // the rider now carries a spear (sculptRiderSpear), baked as its own part
  // sword: grip at the rider's right hip, blade held out to the SIDE (a rider can't reach past the horse's head), slightly
  // raised and angled a little forward; the swing sweeps it around the rider's vertical axis across the side squares.
  const g = at2(0.42, 0.24), bl = 0.9, e = 0.25, rz = 0.3;
  const dir0 = [side[0] + F[0] * rz + up[0] * e, side[1] + F[1] * rz + up[1] * e, side[2] + F[2] * rz + up[2] * e], dn = Math.hypot(...dir0);
  const dir = dir0.map(v => v / dn);
  const flat = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]], fn = Math.hypot(...flat);
  const fl = flat.map(v => v / fn), nx = [fl, dir, [fl[1] * dir[2] - fl[2] * dir[1], fl[2] * dir[0] - fl[0] * dir[2], fl[0] * dir[1] - fl[1] * dir[0]]];
  const along = d => [g[0] + dir[0] * d, g[1] + dir[1] * d, g[2] + dir[2] * d];
  S.box(along(0.14 + bl / 2), [0.04, bl / 2, 0.014], tone(ramp, 0.5, 1), { res: 0.02, ax: nx, tag });
  S.box(along(0.1), [0.13, 0.022, 0.03], tone(ramp, 0, 0.5), { res: 0.02, ax: nx, tag });
  S.box(along(0), [0.022, 0.09, 0.022], tone(ramp, 0, 0.25), { res: 0.02, ax: nx, tag });
}

// Poker chip: a flat disc with the classic edge spots and a ring on the face. Its own colours (it's a pickup, not a mob):
// `body` ramp plus ivory spots. Lying flat at `at` (centre of its bottom face), or tilted by `tilt` about R for a bounce.
export const CHIP = { r: 0.2, h: 0.05, spots: 6 };
// Chip colours, lowest first (the usual casino order). White is the default. Values per colour are a design call.
export const CHIP_COLORS = {
  white: { body: [3, 4, 5], spot: [34, 35] },
  red:   { body: [28, 29, 30], spot: [4, 5] },
  blue:  { body: [34, 35, 36], spot: [4, 5] },
  green: { body: [31, 32, 33], spot: [4, 5] },
  black: { body: [12, 13, 14], spot: [4, 5] },
};
export function sculptChip(S, at, tag, { color = 'white', body = CHIP_COLORS[color].body, spot = CHIP_COLORS[color].spot, tilt = 0, yaw = 0 } = {}) {
  const { r, h, spots } = CHIP, c = [at[0], at[1] + h / 2, at[2]];
  const ca = Math.cos(tilt), sa = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const X = [cy, 0, -sy], Z0 = [sy, 0, cy], Y = [-Z0[0] * sa, ca, -Z0[2] * sa], Z = [Z0[0] * ca, sa, Z0[2] * ca];
  const mat = { r: body.slice(1), rf: (x, y, z) => {
    const d = [x - c[0], y - c[1], z - c[2]], lx = d[0] * X[0] + d[1] * X[1] + d[2] * X[2], ly = d[0] * Y[0] + d[1] * Y[1] + d[2] * Y[2], lz = d[0] * Z[0] + d[1] * Z[1] + d[2] * Z[2];
    const rr = Math.hypot(lx, lz), a = (Math.atan2(lz, lx) / (2 * Math.PI) + 1) % 1, seg = Math.floor(a * spots * 2) % 2 === 0;
    const face = Math.abs(ly) > h / 2 - 0.012;
    if (!face) return seg ? spot : null;                         // edge: alternating spots
    if (rr > r - 0.045) return seg ? spot : null;                 // face rim: the spots continue inward
    if (Math.abs(rr - (r - 0.075)) < 0.012) return [spot[0]];      // inlay ring
    return [body[2]];                                              // centre, a touch lighter
  } };
  S.lathe([c[0] - Y[0] * h / 2, c[1] - Y[1] * h / 2, c[2] - Y[2] * h / 2], h, [r, r], mat, { res: 0.022, ax: [X, Y, Z], tag });
}
// Pickup flash: a small emissive 4-point glint in ivory and gold, camera-facing (rig flashes it 0.12 s, scaling 0.6 -> 1.3)
const YAW = 20 * Math.PI / 180, PITCH = 35 * Math.PI / 180;
const TO_CAM = [Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
const RIGHT = [Math.cos(YAW), 0, -Math.sin(YAW)];
const UP = [TO_CAM[1] * RIGHT[2] - TO_CAM[2] * RIGHT[1], TO_CAM[2] * RIGHT[0] - TO_CAM[0] * RIGHT[2], TO_CAM[0] * RIGHT[1] - TO_CAM[1] * RIGHT[0]];
export function sculptChipFlash(S, c, tag, s = 1) {
  S.ball(c, 0.05 * s, { r: [5], em: true }, { res: 0.014, tag });
  for (const [v, len, col] of [[UP, 0.2, 20], [RIGHT, 0.2, 20], [[-UP[0], -UP[1], -UP[2]], 0.2, 20], [[-RIGHT[0], -RIGHT[1], -RIGHT[2]], 0.2, 20]]) {
    const side = [v[1] * TO_CAM[2] - v[2] * TO_CAM[1], v[2] * TO_CAM[0] - v[0] * TO_CAM[2], v[0] * TO_CAM[1] - v[1] * TO_CAM[0]];
    const m = [c[0] + v[0] * (0.05 + len / 2) * s, c[1] + v[1] * (0.05 + len / 2) * s, c[2] + v[2] * (0.05 + len / 2) * s];
    S.box(m, [0.018 * s, len / 2 * s, 0.006], { r: [col], em: true }, { res: 0.012, ax: [side, v, TO_CAM], tag });
  }
}
// The rider takes the upper half of the knight's ramp, so it separates from the darker horse (still one tone family).
export const riderRamp = ramp => tone(ramp, 0.4, 1);

// Rider spear (Jordan 2026-11-30: the short sword couldn't reach; the rider carries a long spear and strikes to the left
// or right). The spear is its own part (tag) so the rig can sweep it about the rider's vertical axis through the grip.
// side: +1 right, -1 left (of the knight's facing). aim: radians from straight out to that side, + toward the front.
// The spear is pitched down so its tip sits at about pawn-chest height out where the squares are.
export const RIDER_SPEAR = { len: 2.4, grip: 0.45, pitch: 0.2, sweep: [-0.62, 1.1] };   // tip reach ~2.25 from the grip   // grip: shaft length behind the hand
export function riderGrip(at, F, side = 1) {
  const f = frame(at, F);
  return f.p(side * 0.24, KNIGHT.saddle[1] + 0.02 + 0.42, KNIGHT.saddle[0] + 0.06);
}
export function sculptRiderSpear(S, ramp, at, F, tag, { side = 1, aim = 0.5 } = {}) {
  const f = frame(at, F), g = riderGrip(at, F, side), { len, grip, pitch } = RIDER_SPEAR;
  const h = [f.R[0] * side * Math.cos(aim) + F[0] * Math.sin(aim), 0, f.R[2] * side * Math.cos(aim) + F[2] * Math.sin(aim)];
  const dir = [h[0] * Math.cos(pitch), -Math.sin(pitch), h[2] * Math.cos(pitch)];
  const p1 = [-h[2], 0, h[0]], p2 = [dir[1] * p1[2] - dir[2] * p1[1], dir[2] * p1[0] - dir[0] * p1[2], dir[0] * p1[1] - dir[1] * p1[0]];
  const ax = [p1, dir, p2], base = g.map((v, i) => v - dir[i] * grip), along = d => base.map((v, i) => v + dir[i] * d);
  S.lathe(base, len, 0.034, tone(ramp, 0, 0.5), { res: 0.022, ax, tag });
  S.lathe(along(len), 0.3, t => 0.08 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12)) * (1 - t * 0.6), tone(ramp, 0.5, 1), { res: 0.018, ax, tag });
  S.lathe(along(len - 0.03), 0.05, [0.042, 0.042], tone(ramp, 0.25, 0.5), { res: 0.015, ax, tag });
  return { tip: along(len + 0.3), grip: g };
}

// The bishop boss (2026-12-24): a Staunton bishop in the mob's one ramp: a stepped base, a long concave stem, two collars and
// a pointed mitre with its slanting cut, and the ball on top. About 2.3 tall (the knight is 2.1, a pawn 1.55). The cut is painted, a
// dark line under a lit lip, right round the mitre, so it reads from every side at the game's pixel size.
export const BISHOP = { base: 0.56, stem: 1.36, mitre: 0.66 };
const mitreProfile = t => 0.17 + 0.13 * Math.sin(Math.PI * Math.min(1, t / 0.62) * 0.5) - (t > 0.35 ? 0.24 * Math.pow((t - 0.35) / 0.65, 1.7) : 0);
export function sculptBishop(S, ramp, at, F, tag) {
  const f = frame(at, F), up = u => f.p(0, u, 0), B = BISHOP.base;
  S.lathe(at, 0.16, [B, B * 0.98], tone(ramp, 0, 0.75), { res: 0.045, tag });                                       // foot
  S.lathe(up(0.16), 0.16, t => B * (0.92 - 0.2 * t * t), tone(ramp, 0, 0.75), { res: 0.045, tag });                  // step
  S.lathe(up(0.3), BISHOP.stem - 0.3, t => 0.17 + 0.23 * Math.pow(1 - t, 2.4), ramp, { res: 0.04, tag });            // stem
  S.lathe(up(BISHOP.stem - 0.08), 0.07, [0.34, 0.32], tone(ramp, 0.25, 1), { res: 0.035, tag });                      // collars
  S.lathe(up(BISHOP.stem + 0.02), 0.05, [0.25, 0.24], tone(ramp, 0.25, 1), { res: 0.03, tag });
  const m0 = BISHOP.stem + 0.07, a = 0.7, c = up(m0 + 0.34), dark = tone(ramp, 0, 0).r, lit = tone(ramp, 1, 1).r;
  const cut = { r: ramp.r, rf: (x, y, z) => {
    const side = (x - c[0]) * f.R[0] + (z - c[2]) * f.R[2], s = (y - c[1]) * Math.cos(a) - side * Math.sin(a);
    return Math.abs(s) < 0.035 ? dark : s > 0 && s < 0.085 ? lit : null;
  } };
  S.lathe(up(m0), BISHOP.mitre, mitreProfile, cut, { res: 0.028, tag });                                              // mitre
  S.ball(up(m0 + BISHOP.mitre + 0.05), 0.085, tone(ramp, 0.5, 1), { res: 0.028, tag });                                // finial
}
// An afterimage of its dash: the same outline, flat-painted in the ramp's lighter tones and coarse, so a row of them is cheap
export function sculptBishopGhost(S, ramp, at, tag) {
  const flat = { ...tone(ramp, 0.75, 1), em: true }, up = u => [at[0], at[1] + u, at[2]], res = 0.075;
  S.lathe(at, 0.32, t => BISHOP.base * (1 - 0.28 * t * t), flat, { res, tag });
  S.lathe(up(0.3), BISHOP.stem - 0.3, t => 0.17 + 0.23 * Math.pow(1 - t, 2.4), flat, { res, tag });
  S.lathe(up(BISHOP.stem - 0.08), 0.12, [0.34, 0.26], flat, { res, tag });
  S.lathe(up(BISHOP.stem + 0.07), BISHOP.mitre, mitreProfile, flat, { res: 0.06, tag });
}
// The bishop's bolt, pointing along -z: a long four-sided shard of light, a white-hot core inside a gold edge, with motes
// trailing it; cyan once parried, as a parried arrow is. PLACEHOLDER look (Jordan: we can design it).
export function sculptBolt(S, [x, y, z], tag, reflected = false) {
  const edge = { r: reflected ? [43, 44] : [40, 41], em: true }, core = { r: [42], em: true }, len = 0.52, w = 0.13;
  const kite = k => [[0, len * k], [w * k, 0.05], [0, -len * 0.75 * k], [-w * k, 0.05]];
  for (const ax of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[0, 1, 0], [0, 0, -1], [1, 0, 0]]]) {
    S.extrude([kite(1)], [x, y, z], 0.03, edge, { res: 0.024, ax, tag });
    S.extrude([kite(0.6)], [x, y, z], 0.05, core, { res: 0.022, ax, tag });
  }
  for (let k = 1; k <= 3; k++) S.ball([x, y, z + 0.4 + 0.2 * k], 0.06 * (1 - 0.22 * k), k === 1 ? core : edge, { res: 0.018, tag });
}

// The rook boss (2026-12-24): a Staunton rook in the mob's one ramp: a stepped base, a tapering tower, a collar and a turret
// with six battlements. The turret holds hot oil: its own part (tag), so it can simmer and boil up, and in its own colours.
// About 1.95 tall and heavier than the other pieces.
export const ROOK = { base: 0.6, tower: 1.36, r: 0.46, pool: 1.6 };
export function sculptRook(S, ramp, [x, y, z], tag) {
  const up = u => [x, y + u, z], B = ROOK.base, n = 6, R = ROOK.r;
  S.lathe([x, y, z], 0.18, [B, B * 0.98], tone(ramp, 0, 0.75), { res: 0.045, tag });                          // foot
  S.lathe(up(0.18), 0.16, t => B * (0.92 - 0.16 * t * t), tone(ramp, 0, 0.75), { res: 0.045, tag });          // step
  S.lathe(up(0.32), ROOK.tower - 0.32, t => 0.3 + 0.16 * Math.pow(1 - t, 2), ramp, { res: 0.04, tag });       // tower
  S.lathe(up(ROOK.tower - 0.1), 0.07, [0.4, 0.38], tone(ramp, 0.25, 1), { res: 0.035, tag });                 // collar
  S.lathe(up(ROOK.tower), 0.24, t => R - 0.06 * Math.pow(1 - t, 3), ramp, { res: 0.035, tag });               // turret
  for (let k = 0; k < n; k++) {                                                                               // battlements
    const a = (k + 0.5) * 2 * Math.PI / n, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
    S.box([x + out[0] * (R - 0.065), y + ROOK.pool + 0.15, z + out[2] * (R - 0.065)], [0.13, 0.17, 0.062], tone(ramp, 0.4, 1), { res: 0.03, rd: 0.012, ax: [side, [0, 1, 0], out], tag });
  }
}
export function sculptRookOil(S, [x, y, z], tag) {
  const h = y + ROOK.pool;
  S.lathe([x, h, z], 0.05, [0.35, 0.33], { r: [40], em: true, rf: (px, py, pz) => { const d = Math.hypot(px - x, pz - z); return d < 0.13 ? [42] : d < 0.25 ? [41] : null; } }, { res: 0.03, tag });
  for (const [dx, dz, r] of [[0.14, 0.08, 0.06], [-0.12, 0.12, 0.05], [-0.04, -0.14, 0.055]]) S.ball([x + dx, h + 0.05, z + dz], r, { r: [41, 42], em: true }, { res: 0.022, tag });   // bubbles
}
// Oil on a square: a flat, uneven dark pool with a few paler glints. `k` varies the outline.
const poolOutline = (r, k, n = 20) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, s = r * (1 + 0.1 * Math.sin(3 * a + k * 1.3) + 0.07 * Math.sin(5 * a + k * 2.1)); return [Math.cos(a) * s, Math.sin(a) * s]; });
const FLAT = [[1, 0, 0], [0, 0, 1], [0, 1, 0]];
export function sculptOil(S, [x, y, z], tag, k = 0, sq = 1.3) {
  const glint = { r: [12], em: true, rf: (px, py, pz) => { const u = px - x, v = pz - z, d = Math.hypot(u + 0.14, (v + 0.12) * 1.5) + 0.03 * Math.sin(7 * u + k * 1.9);   // one curved glint, on the lit side
    return d > 0.19 && d < 0.25 && u + v < -0.12 ? [16] : d < 0.32 ? [13] : null; } };
  S.extrude([poolOutline(sq * 0.41, k)], [x, y + 0.012, z], 0.012, glint, { res: 0.055, ax: FLAT, tag });
}
// The fire on it while it burns: a glowing skin over the pool and five tongues, flat-painted
export function sculptOilFire(S, [x, y, z], tag, k = 0, sq = 1.3) {
  S.extrude([poolOutline(sq * 0.36, k)], [x, y + 0.028, z], 0.01, { r: [29], em: true, rf: (px, py, pz) => Math.sin((px - x) * 11 - (pz - z) * 7 + k) > 0.2 ? [40] : null }, { res: 0.06, ax: FLAT, tag });
  for (let i = 0; i < 5; i++) {
    const a = 2 * Math.PI * (i / 5 + 0.13 * k), r = i ? sq * 0.24 : 0, h = (i ? 0.34 : 0.55) * (0.85 + 0.3 * Math.abs(Math.sin(i * 2.3 + k)));
    const base = [x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r];
    S.lathe(base, h, t => 0.13 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - 0.5 * t), { r: [40], em: true, rf: (px, py) => py - y < h * 0.35 ? [41] : py - y > h * 0.8 ? [29] : null }, { res: 0.045, tag });
  }
}
// A lob of hot oil in the air: a white-hot blob with two drops round it
export function sculptOilBlob(S, [x, y, z], tag) {
  S.ball([x, y, z], 0.15, { r: [40], em: true, rf: (px, py) => py - y > 0.05 ? [42] : py - y > -0.04 ? [41] : null }, { res: 0.03, tag });
  S.ball([x + 0.14, y - 0.12, z + 0.05], 0.06, { r: [40, 41], em: true }, { res: 0.025, tag });
  S.ball([x - 0.1, y - 0.18, z - 0.03], 0.045, { r: [29, 40], em: true }, { res: 0.025, tag });
}

// The queen boss (2026-12-24): a Staunton queen in the mob's one ramp, the tallest and slimmest of the pieces (about 2.5): a
// stepped base, a long drawn-in stem, two collars and a flared coronet with a ring of points, a dome and a ball inside it.
export function sculptQueen(S, ramp, [x, y, z], tag) {
  const up = u => [x, y + u, z], B = 0.56, lit = tone(ramp, 0.5, 1);
  S.lathe([x, y, z], 0.16, [B, B * 0.98], tone(ramp, 0, 0.75), { res: 0.045, tag });                         // foot
  S.lathe(up(0.16), 0.18, t => B * (0.92 - 0.24 * t * t), tone(ramp, 0, 0.75), { res: 0.045, tag });         // step
  S.lathe(up(0.32), 1.3, t => 0.155 + 0.23 * Math.pow(1 - t, 2.6), ramp, { res: 0.04, tag });                // stem
  S.lathe(up(1.54), 0.07, [0.34, 0.32], lit, { res: 0.035, tag });                                           // collars
  S.lathe(up(1.64), 0.05, [0.25, 0.24], lit, { res: 0.03, tag });
  S.lathe(up(1.69), 0.44, t => 0.17 + 0.21 * Math.pow(t, 1.6), ramp, { res: 0.03, tag });                    // coronet
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; S.ball([x + 0.35 * Math.cos(a), y + 2.17, z + 0.35 * Math.sin(a)], 0.085, lit, { res: 0.026, tag }); }   // its points
  S.lathe(up(2.1), 0.2, t => 0.27 * Math.sqrt(Math.max(0, 1 - t * t)), tone(ramp, 0, 0.6), { res: 0.03, tag });   // dome
  S.ball(up(2.38), 0.1, lit, { res: 0.026, tag });
}
// Her sword, upright from the hand at `at`: a long, slim, straight blade, `len` from the grip to its tip
export function sculptQueenSword(S, ramp, at, tag, len) {
  const w = 0.075, blade = [[-w, 0.1], [w, 0.1], [w * 0.75, len - 0.2], [0, len], [-w * 0.75, len - 0.2]];
  S.extrude([blade], at, 0.035, tone(ramp, 0.5, 1), { res: 0.022, tag });
  S.extrude([[[-0.2, 0.05], [0.2, 0.05], [0.17, 0.12], [-0.17, 0.12]]], at, 0.08, tone(ramp, 0, 0.6), { res: 0.022, tag });   // guard
  S.lathe([at[0], at[1] - 0.18, at[2]], 0.24, 0.035, tone(ramp, 0, 0.4), { res: 0.02, tag });                    // grip
  S.ball([at[0], at[1] - 0.2, at[2]], 0.055, tone(ramp, 0.5, 1), { res: 0.02, tag });                             // pommel
}
