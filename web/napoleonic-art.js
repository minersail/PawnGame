// Napoleonics (art thread, 2026-12-25): the first three soldiers Jordan picked, ready for the game. Drop into web/ as
// napoleonic-art.js. Everything follows the game's enemy conventions: bake at the enemy's rest spot `at` facing F
// (the game uses [0, 0, -1]), monotone in the mob's ramp (steel works by passing STEEL_RAMP), weapons and effects as
// separate parts the rig moves.
//
//   rank          hat                         gear (separate parts)
//   'ranger'      tall shako, no visor        dagger (right hand)
//   'engineer'    pickelhaube                 rolling bombs (a pool), a bomb satchel on the back (part of the body)
//   'quartermaster' bold peaked kepi, epaulettes  saber (right hand), pistol (left hand), bullets (a pool)
//
// Dormant: every napoleonic shows only the CLOAK (sculptCloak), the same for all ranks; hide the body, hat and gear
// until the reveal. Reveal (~0.35 s): show the body and gear; lift the cloak ~0.5 and stretch it out ~1.3x over
// 0.2 s, then hide it and flash the SCRAPS (sculptCloakScraps, scaled outward 1 -> 1.6 while they fall) and the
// existing FX.sculptDustCloud at the feet. Prototype of the look: art/soldiers/cloak-reveal.gif.
import { tone, pawnProfile } from './mob-art.js';

const PK = 0.5, UP = [0, 1, 0], HEAD = 2.55 * PK, HR = 0.55 * PK, Y0 = HEAD + HR * 0.55;
const frame = (at, F) => { const R = [-F[2], 0, F[0]];
  return { R, F, p: (r, u, d) => [at[0] + R[0] * r + F[0] * d, at[1] + u, at[2] + R[2] * r + F[2] * d], ax: [R, UP, F] }; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const L = Math.hypot(...v) || 1; return v.map(x => x / L); };

export const NAPO_RANKS = ['ranger', 'engineer', 'quartermaster'];
// Grip points at rest, offsets from `at` for an enemy facing -z (like the game's HAND). Blades bake straight up, the
// pistol levelled forward; the rig swings each about its grip.
export const NAPO_GRIP = { dagger: [0.44, 0.5, -0.22], saber: [0.46, 0.5, -0.2], pistol: [-0.44, 0.58, -0.24] };   // outside the cape (radius ~0.4)
export const NAPO_SIZE = { dagger: 0.32, saber: 0.78, pistolReach: 0.34, bomb: 0.13 };   // blade lengths above the grip; muzzle distance ahead of it; bomb radius
export const NAPO_TOP = { ranger: 2.05, engineer: 1.95, quartermaster: 1.75 };   // hat tops, for stun orbs and hearts

// ---- the uniformed body ------------------------------------------------------------------------------------------
// The pawn in a coat (a lighter front panel and two rows of buttons, painted on its own splats), a short cape on the
// back and the rank's hat. Bakes twice inside (the cape is carved with negative shapes that must not touch the body).
export function sculptNapoleonic(S, at, F, ramp, rank, tag) {
  const f = frame(at, F), panel = tone(ramp, 0.5, 0.85).r, button = tone(ramp, 1, 1).r;
  const mat = { r: tone(ramp, 0, 0.6).r, rf: (px, py, pz) => {
    const dx = px - at[0], dz = pz - at[2], d = dx * F[0] + dz * F[2], r = dx * f.R[0] + dz * f.R[2];
    if (d < 0.1 || py < 0.3 || py > 0.95) return null;
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) if (Math.hypot(r - s * 0.07, py - (0.45 + k * 0.12)) < 0.022) return button;
    return Math.abs(r) < 0.11 ? panel : null; } };
  S.lathe(at, 1.9 * PK, pawnProfile, mat, { res: 0.04, tag });
  S.lathe(f.p(0, 1.85 * PK, 0), 0.16 * PK, [0.52 * PK, 0.5 * PK], tone(ramp, 0.4, 0.8), { res: 0.036, tag });   // collar
  S.ball(f.p(0, HEAD, 0), HR, tone(ramp, 0.2, 0.8), { res: 0.036, tag });
  S.bake();
  S.lathe(f.p(0, 0.42, 0), 0.52, t => 0.4 - t * 0.12, tone(ramp, 0.1, 0.6), { res: 0.03, tag });   // cape
  S.box(f.p(0, 0.68, 0.36), [0.6, 0.4, 0.4], { r: [0] }, { neg: true, ax: f.ax, tag });
  S.lathe(f.p(0, 0.42, 0), 0.52, t => 0.33 - t * 0.12, { r: [0] }, { neg: true, tag });
  S.bake();
  const body = tone(ramp, 0.15, 0.6), lit = tone(ramp, 0.6, 1), dark = tone(ramp, 0, 0.2), o = res => ({ res, tag });
  const peak = (d, dn, w, len) => { const s = Math.sign(d), Fd = [f.F[0] * s * Math.cos(dn), -Math.sin(dn), f.F[2] * s * Math.cos(dn)], Ud = [f.F[0] * s * Math.sin(dn), Math.cos(dn), f.F[2] * s * Math.sin(dn)];
    S.box(f.p(0, Y0 - 0.09, d), [w, 0.016, len], dark, { ...o(0.014), ax: [f.R, Ud, Fd] }); };
  const scales = () => { for (const r of [1, -1]) for (let k = 0; k < 4; k++) S.ball(f.p(r * 0.25, HEAD - 0.02 - k * 0.05, 0.05 + k * 0.01), 0.018, lit, o(0.01)); };
  if (rank === 'ranger') {   // tall shako, no visor: bands, a plate, a pompom, chin scales
    S.lathe(f.p(0, Y0 - 0.06, 0), 0.46, [0.26, 0.235], body, o(0.022));
    S.lathe(f.p(0, Y0 + 0.38, 0), 0.025, [0.24, 0.24], lit, o(0.016));
    S.lathe(f.p(0, Y0 - 0.06, 0), 0.025, [0.265, 0.265], lit, o(0.016));
    S.extrude([[[0, 0.08], [0.06, 0.02], [0.045, -0.07], [-0.045, -0.07], [-0.06, 0.02]]], f.p(0, Y0 + 0.14, 0.25), 0.012, lit, { ...o(0.012), ax: f.ax });
    S.ball(f.p(0, Y0 + 0.45, 0.16), 0.06, lit, o(0.014));
    scales();
  } else if (rank === 'engineer') {   // pickelhaube, and a satchel of bombs on the back
    S.lathe(f.p(0, Y0 - 0.08, 0), 0.32, t => 0.27 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.2))) + 0.02, body, o(0.02));
    S.lathe(f.p(0, Y0 + 0.2, 0), 0.06, [0.06, 0.05], lit, o(0.014));
    S.lathe(f.p(0, Y0 + 0.26, 0), 0.16, [0.035, 0.004], lit, o(0.012));
    peak(0.3, 0.3, 0.19, 0.08); peak(-0.29, 0.3, 0.17, 0.07);
    S.extrude([[[0, 0.08], [0.07, 0.03], [0.05, -0.06], [0, -0.08], [-0.05, -0.06], [-0.07, 0.03]]], f.p(0, Y0 + 0.06, 0.255), 0.012, lit, { ...o(0.012), ax: f.ax });
    scales();
    S.box(f.p(0, 0.62, -0.36), [0.17, 0.13, 0.08], tone(ramp, 0.3, 0.8), { ...o(0.02), rd: 0.04, ax: f.ax });   // satchel
    for (const r of [-0.09, 0.09]) bombShell(S, f.p(r, 0.82, -0.36), ramp, tag, 0.75);
  } else {   // quartermaster: a peaked kepi, bold: a tall crown sloping hard to the front, a lit top rim and chin strap, a wide peak; epaulettes
    const crown = { r: body.r, rf: (px, py, pz) => py > Y0 + 0.1 ? lit.r : null };   // the sloped top reads light
    S.lathe(f.p(0, Y0 - 0.07, 0), 0.36, [0.255, 0.235], crown, o(0.02));
    const a = 0.5, U = [-f.F[0] * Math.sin(a), Math.cos(a), -f.F[2] * Math.sin(a)], Fw = [f.F[0] * Math.cos(a), Math.sin(a), f.F[2] * Math.cos(a)];
    S.box(f.p(0, Y0 + 0.36, 0), [0.4, 0.14, 0.4], body, { neg: true, ax: [f.R, U, Fw], tag });
    S.lathe(f.p(0, Y0 - 0.07, 0), 0.04, [0.26, 0.26], lit, o(0.014));   // band
    S.box(f.p(0, Y0 - 0.02, 0.255), [0.17, 0.016, 0.012], lit, { ...o(0.012), ax: f.ax });   // chin strap across the front
    peak(0.33, 0.28, 0.21, 0.11);
    S.bake();
    for (const r of [1, -1]) { S.lathe(f.p(r * 0.24, 0.9, 0), 0.03, [0.1, 0.09], lit, o(0.014));   // epaulettes: a disc and a fringe
      for (let k = 0; k < 5; k++) S.box(f.p(r * (0.18 + k * 0.03), 0.86, 0.02), [0.008, 0.035, 0.008], lit, { ...o(0.008), ax: f.ax }); }
  }
}

// ---- the cloak -----------------------------------------------------------------------------------------------------
// Dormant: the same hooded figure for every rank, a long cloak to the ground with fold lines, a pointed hood and a
// dark face opening. Tall enough to cover every hat. Bake as its own part.
export function sculptCloak(S, at, F, ramp, tag) {
  const f = frame(at, F), deep = tone(ramp, 0, 0).r;
  const folds = { r: tone(ramp, 0.1, 0.6).r, rf: (px, py, pz) => Math.cos(Math.atan2(pz - at[2], px - at[0]) * 7) > 0.85 && py < 1.0 ? tone(ramp, 0, 0.1).r : null };
  S.lathe(at, 1.1, t => 0.44 - 0.2 * t - 0.04 * Math.sin(t * 9) * (1 - t), folds, { res: 0.03, tag });
  S.lathe(f.p(0, 1.05, 0), 0.12, [0.31, 0.29], tone(ramp, 0.2, 0.7), { res: 0.024, tag });   // shoulders
  const hood = { r: tone(ramp, 0.2, 0.7).r, rf: (px, py, pz) => {
    const dx = px - at[0], dz = pz - at[2], d = dx * F[0] + dz * F[2], r = dx * f.R[0] + dz * f.R[2];
    return d > 0.16 && Math.hypot(r / 0.16, (py - (HEAD + 0.05)) / 0.19) < 1 ? deep : null; } };
  S.ball(f.p(0, HEAD + 0.08, -0.02), HR + 0.12, hood, { res: 0.026, tag });   // roomy: hides the tallest hat (the ranger's shako)
  S.lathe(f.p(0, HEAD + 0.3, -0.1), 0.42, [0.2, 0.01], hood, { res: 0.02, tag });   // the hood's point
}
// The reveal's scraps: nine flat bits of cloth in a ring round c (about head height); the rig scales them outward
// and drops them while fading
export function sculptCloakScraps(S, c, ramp, tag) {
  for (let k = 0; k < 9; k++) { const a = k * 2 * Math.PI / 9, r = 0.45 + (k % 3) * 0.1, y = (k % 4) * 0.1;
    const d = [Math.cos(a), 0, Math.sin(a)], side = [-d[2], 0, d[0]], tl = 0.6 * ((k % 2) * 2 - 1), U = [d[0] * Math.sin(tl), Math.cos(tl), d[2] * Math.sin(tl)];
    S.box([c[0] + d[0] * r, c[1] + y, c[2] + d[2] * r], [0.07, 0.05, 0.012], tone(ramp, 0.1, 0.5), { res: 0.016, ax: [side, U, cross(side, U)], tag }); }
}

// ---- weapons (each its own part) -------------------------------------------------------------------------------------
// Dagger: a short leaf blade straight up from the grip, a small crossguard, a wrapped grip and pommel
export function sculptDagger(S, grip, tag, ramp) {
  const [x, y, z] = grip, L = NAPO_SIZE.dagger;
  S.extrude([[[-0.035, 0], [0.035, 0], [0.04, L * 0.45], [0, L], [-0.04, L * 0.45]]], [x, y + 0.06, z], 0.012, tone(ramp, 0.6, 1), { res: 0.012, ax: [[1, 0, 0], UP, [0, 0, 1]], tag });
  S.box([x, y + 0.05, z], [0.075, 0.016, 0.02], tone(ramp, 0.4, 0.8), { res: 0.012, tag });
  S.box([x, y - 0.01, z], [0.018, 0.05, 0.018], tone(ramp, 0, 0.3), { res: 0.012, tag });
  S.ball([x, y - 0.065, z], 0.026, tone(ramp, 0.5, 0.9), { res: 0.01, tag });
}
// Saber: a long curved blade up from the grip (curving back, away from the edge in front), a D-shaped knuckle guard
export function sculptSaber(S, grip, tag, ramp, F = [0, 0, -1]) {
  const [x, y, z] = grip, L = NAPO_SIZE.saber, n = 8, blade = tone(ramp, 0.6, 1), R = [-F[2], 0, F[0]];
  for (let k = 0; k < n; k++) {   // the blade as short segments along a gentle arc, the edge facing F
    const t0 = k / n, t1 = (k + 1) / n, bend = t => -0.12 * t * t;
    const p0 = [x + F[0] * bend(t0), y + 0.07 + t0 * L, z + F[2] * bend(t0)], p1 = [x + F[0] * bend(t1), y + 0.07 + t1 * L, z + F[2] * bend(t1)];
    const dir = unit([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]), w = 0.04 * (1 - t0 * 0.4);
    S.box(p0.map((v, i) => (v + p1[i]) / 2), [w, L / n / 2 + 0.004, 0.01], blade, { res: 0.01, ax: [R, dir, unit(cross(R, dir))], tag });
  }
  const g = tone(ramp, 0.4, 0.9);
  S.box([x, y + 0.06, z], [0.012, 0.014, 0.06], g, { res: 0.01, ax: [R, UP, F], tag });   // quillon
  for (let k = 0; k <= 6; k++) { const a = Math.PI * k / 6;   // knuckle bow from the quillon round to the pommel, in front of the grip
    S.ball([x + F[0] * (0.05 + Math.sin(a) * 0.05), y + 0.06 - (1 - Math.cos(a)) * 0.065, z + F[2] * (0.05 + Math.sin(a) * 0.05)], 0.012, g, { res: 0.008, tag }); }
  S.box([x, y - 0.005, z], [0.016, 0.06, 0.016], tone(ramp, 0, 0.3), { res: 0.01, tag });
  S.ball([x, y - 0.07, z], 0.022, g, { res: 0.01, tag });
}
// Pistol: a flintlock levelled along F from the grip: barrel and muzzle ring, lock and hammer, the butt sloping down
// and back to a ball pommel, a trigger guard
export function sculptPistol(S, grip, tag, ramp, F = [0, 0, -1]) {
  const [x, y, z] = grip, R = [-F[2], 0, F[0]], at = (r, u, d) => [x + R[0] * r + F[0] * d, y + u, z + R[2] * r + F[2] * d];
  const lit = tone(ramp, 0.6, 1), mid = tone(ramp, 0.3, 0.8), dark = tone(ramp, 0, 0.3), ax = [R, UP, F];
  S.box(at(0, 0.07, 0.2), [0.026, 0.026, 0.13], lit, { res: 0.01, ax, tag });   // barrel
  S.lathe(at(0, 0.045, NAPO_SIZE.pistolReach), 0.05, [0.03, 0.03], lit, { res: 0.01, tag });   // muzzle ring (approximate: an upright ring at the tip)
  S.box(at(0, 0.06, 0.05), [0.032, 0.036, 0.06], mid, { res: 0.01, ax, tag });   // lock
  S.box(at(0, 0.11, 0.03), [0.014, 0.028, 0.018], lit, { res: 0.008, ax, tag });   // hammer
  const g = unit([-F[0] * 0.5, -0.866, -F[2] * 0.5]);
  S.box(at(0, -0.01, -0.02), [0.028, 0.07, 0.034], mid, { res: 0.01, ax: [R, g, unit(cross(R, g))], tag });   // butt
  S.ball(at(0, -0.075, -0.055), 0.036, lit, { res: 0.01, tag });   // pommel
  S.box(at(0, 0.0, 0.06), [0.01, 0.028, 0.024], dark, { res: 0.008, ax, tag });   // trigger guard
}

// ---- projectiles and effects (pools) -----------------------------------------------------------------------------
function bombShell(S, c, ramp, tag, s = 1) {
  S.ball(c, NAPO_SIZE.bomb * s, tone(ramp, 0.2, 0.8), { res: 0.018, tag });
  S.lathe([c[0], c[1] + 0.1 * s, c[2]], 0.045 * s, [0.045 * s, 0.04 * s], tone(ramp, 0.6, 1), { res: 0.012, tag });
  S.box([c[0] + 0.02 * s, c[1] + 0.18 * s, c[2]], [0.011 * s, 0.04 * s, 0.011 * s], tone(ramp, 0, 0.3), { res: 0.01, tag });
}
// A rolling bomb, centred at c (its bottom at c[1] - NAPO_SIZE.bomb): the shell (tag) and its lit fuse spark
// (`${tag}Fuse`, flat fire, for the rig to blink faster as the 2 s timer runs out). Spin the shell as it rolls.
export function sculptRollingBomb(S, c, tag, ramp) {
  bombShell(S, c, ramp, tag);
  S.bake();
  S.ball([c[0] + 0.03, c[1] + 0.24, c[2]], 0.035, { r: [41, 42], em: true }, { res: 0.01, tag: tag + 'Fuse' });
}
// The blast over the 3x3 squares round a bomb (centre c on the board, sq the square size): a flat fire star on the
// ground reaching the outer squares, and a bright core puff. Flash ~0.25 s, growing 0.6 -> 1.
export function sculptBlast(S, c, tag, sq = 1.3) {
  const n = 16, pts = [];
  for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n, r = (k % 2 ? 0.9 : 1.45) * sq; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  S.extrude([pts], [c[0], c[1] + 0.02, c[2]], 0.01, { r: [40], em: true }, { res: 0.05, ax: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], tag });
  S.extrude([pts.map(([x, y]) => [x * 0.55, y * 0.55])], [c[0], c[1] + 0.035, c[2]], 0.01, { r: [41], em: true }, { res: 0.04, ax: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], tag });
  for (const [dx, dy, dz, r, col] of [[0, 0.3, 0, 0.32, 42], [-0.3, 0.2, 0.1, 0.22, 41], [0.28, 0.22, -0.08, 0.2, 41], [0.05, 0.5, -0.05, 0.18, 42]])
    S.ball([c[0] + dx, c[1] + dy, c[2] + dz], r, { r: [col], em: true }, { res: 0.04, tag });
}
// A pistol bullet at c flying along dir: a bright slug and a short fading streak behind it (flat-painted)
export function sculptBullet(S, c, tag, dir = [0, 0, -1]) {
  S.ball(c, 0.045, { r: [42], em: true }, { res: 0.012, tag });
  for (let k = 1; k <= 3; k++) S.ball([c[0] - dir[0] * k * 0.07, c[1] - dir[1] * k * 0.07, c[2] - dir[2] * k * 0.07], 0.04 - k * 0.008, { r: [k < 2 ? 41 : 40], em: true }, { res: 0.012, tag });
}
