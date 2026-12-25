// New mob sculpts from the art thread (2026-11-30, art/mobs/mob-art.js): the armored pawn's tower shield, the spear and
// the checker, and the clang spark (back in, Jordan 2026-11-30). The 'shell' armour was left out; the helm stays in sculptArmor for later.
// New mobs (art thread, 2026-11-30): armored pawn (tower shield), spear, checker. Rule (Jordan): mobs are monotone:
// every part takes the mob's one ramp (e.g. ebony [12..16]) and detail comes only from tones within it, so a mob can
// be recoloured for variants (fire pawn, steel pawn...). tone(ramp, a, b) picks a slice of it: 0 darkest, 1 lightest. Pieces are built in
// the mob's own frame: base centre `at`, facing F (unit [fx, 0, fz]; the game bakes enemies facing -z), right R.
const PK = 0.5;
export const pawnProfile = t => PK * (t < 0.12 ? 0.95 : t < 0.2 ? 0.95 - (t - 0.12) * 2.5
  : t < 0.3 ? 0.75 - (t - 0.2) * 1.2 : 0.63 - Math.pow((t - 0.3) / 0.7, 0.6) * 0.35);
const frame = (at, F) => {
  const R = [-F[2], 0, F[0]], U = [0, 1, 0];
  const p = (r, u, d) => [at[0] + R[0] * r + F[0] * d, at[1] + u, at[2] + R[2] * r + F[2] * d];
  return { R, U, F, p, up: [R, U, [-F[0], 0, -F[2]]], fwd: [R, F, U] };
};
// The captain's helm accents (Jordan: accent colours are fine on the helmet): a red crest on a gold base, a gold brow band.
// Fixed, so a steel captain keeps them.
export const CAPTAIN_ACCENT = { crest: { r: [28, 29, 30] }, band: { r: [19, 20] } };
// The captain's armour is metal set against its body (Jordan, 2026-12-25: "show more as armor", kept near the body colour):
// bronze over an ebony body; over a steel body (or any other), dark blued gunmetal, so a normal and a steel captain stay apart.
export const CAPTAIN_METAL = { ebony: { r: [21, 22, 23, 24] }, other: { r: [12, 34, 37, 38, 39] } };   // bronze on ebony; dark blued gunmetal on steel
export const captainArmour = ramp => ramp.r[0] === 12 ? CAPTAIN_METAL.ebony : CAPTAIN_METAL.other;
export const tone = (ramp, a, b) => { const r = ramp.r, n = r.length - 1;
  return { r: r.slice(Math.round(a * n), Math.max(Math.round(a * n), Math.round(b * n)) + 1) }; };

// The pawn body (as game.js sculptPawn), with an optional per-point material (rf) for painted armour
export function sculptPawnBody(S, ramp, [x, y, z], tag, res = 0.04) {
  S.lathe([x, y, z], 1.9 * PK, pawnProfile, ramp, { res, tag });
  S.lathe([x, y + 1.85 * PK, z], 0.16 * PK, [0.52 * PK, 0.5 * PK], ramp, { res: res * 0.9, tag });
  S.ball([x, y + 2.55 * PK, z], 0.55 * PK, ramp, { res: res * 0.9, tag });
}

// Armored pawn, three looks. Call after the body is baked (S.bake()), then bake again: 'breast' carves with a
// negative box, which must not touch the body.
//  'tower':  THE ARMORED PAWN: a tall tower shield held in front, a lighter rim, boss and rivets, all in the mob's ramp
//  'helm':   THE CAPTAIN PAWN (Jordan, 2026-12-25): a closed helm (dark visor slit, red crest, gold band) and a breastplate over the
//            front half of the body, in the mob's ramp. Bakes the breastplate itself (it carves with a negative box)
//  'shell':  no extra pieces: pass shellMaterial(ebony, at, F) as the body's material (front half painted iron, gold seam)
export function sculptArmor(S, at, F, style, tag, ramp = { r: [12, 13, 14, 15, 16] }) {
  const f = frame(at, F);
  if (style === 'tower') {
    const body = tone(ramp, 0.25, 0.75), rim = tone(ramp, 0.5, 1), stud = tone(ramp, 0.75, 1);
    const c = f.p(-0.08, 0.56, 0.5), w = 0.3, h = 0.38, t = 0.03;
    S.box(c, [w, h, t], body, { res: 0.03, rd: 0.01, ax: f.up, tag });
    for (const [r, u, sw, sh] of [[0, h - 0.025, w, 0.025], [0, -h + 0.025, w, 0.025], [w - 0.025, 0, 0.025, h], [-w + 0.025, 0, 0.025, h]])
      S.box(f.p(-0.08 + r, 0.56 + u, 0.5 + t + 0.008), [sw, sh, 0.01], rim, { res: 0.02, ax: f.up, tag });
    S.ball(f.p(-0.08, 0.6, 0.5 + t + 0.02), 0.07, stud, { res: 0.02, tag });   // boss
    for (const [r, u] of [[-0.2, 0.28], [0.04, 0.28], [-0.2, -0.28], [0.04, -0.28]]) S.ball(f.p(-0.08 + r, 0.56 + u, 0.5 + t + 0.015), 0.022, stud, { res: 0.015, tag });   // rivets
  } else if (style === 'helm') {   // the captain pawn (Jordan, 2026-12-25): helm and breastplate in metal that stands out from the body
    const metal = captainArmour(ramp), plate = tone(metal, 0.2, 0.85), trim = tone(metal, 0.7, 1), slit = { r: [12, 12] };
    // breastplate: a lathe a little outside the body from the waist to the collar, its back half carved away (baked
    // on its own, so the carving can't touch the helm)
    // the body lathe spans 1.9 * PK, so the plate follows the profile at the same heights (t 0.2 to 0.8), a clear gap outside it
    const BH = 1.9 * PK, gap = 0.05;
    S.lathe(f.p(0, 0.2 * BH, 0), 0.6 * BH, t => pawnProfile(0.2 + t * 0.6) + gap, plate, { res: 0.03, tag });
    S.lathe(f.p(0, 0.8 * BH - 0.015, 0), 0.03, [pawnProfile(0.8) + gap + 0.012, pawnProfile(0.8) + gap + 0.012], trim, { res: 0.02, tag });   // collar rim
    S.lathe(f.p(0, 0.2 * BH - 0.015, 0), 0.03, [pawnProfile(0.2) + gap + 0.012, pawnProfile(0.2) + gap + 0.012], trim, { res: 0.02, tag });   // waist rim
    S.box(f.p(0, 0.48, 0.3), [0.012, 0.28, 0.02], trim, { res: 0.014, ax: f.up, tag });                               // centre ridge
    S.box(f.p(0, 0.5, -0.6), [0.8, 0.8, 0.6], plate, { neg: true, ax: f.up, tag });
    S.bake();
    const hc = f.p(0, 2.55 * PK, 0), hy = 2.55 * PK;
    // the helm, with the gold brow band painted round its sides and back only, so the face reads as one dark T
    const helm = { r: tone(metal, 0.3, 1).r, rf: (px, py, pz) => {
      const d = (px - hc[0]) * F[0] + (pz - hc[2]) * F[2];
      return Math.abs(py - (hy - 0.05)) < 0.03 && d < 0.12 ? CAPTAIN_ACCENT.band.r : null; } };
    S.ball(hc, 0.55 * PK + 0.04, helm, { res: 0.03, tag });
    S.box(f.p(0, hy + 0.04, 0.31), [0.16, 0.028, 0.02], slit, { res: 0.015, ax: f.up, tag });          // visor slit: the T's bar
    S.box(f.p(0, hy - 0.1, 0.302), [0.024, 0.11, 0.02], slit, { res: 0.015, ax: f.up, tag });          // and its stem, down the face
    S.box(f.p(0, hy + 0.29, -0.02), [0.03, 0.06, 0.26], CAPTAIN_ACCENT.crest, { res: 0.02, rd: 0.03, ax: f.up, tag });   // red crest
    S.box(f.p(0, hy + 0.22, -0.02), [0.04, 0.02, 0.22], CAPTAIN_ACCENT.band, { res: 0.016, ax: f.up, tag });             // its gold base
  }
}
// The 'shell' look: the body's front half (within ~±60° of facing) painted iron with a gold seam where it meets ebony
// Spear, in the mob's ramp: a dark shaft, a light leaf head and a dark tassel under it. `lowered` false: upright in the hand
// (grip at `hand`); true: levelled forward at chest height for the charge (the 0.5 s tell lowers it between the two).
// The clang spark on a blocked front hit: short bright rays round a white-hot core, flat-painted (emissive), facing
// the camera. Baked once and flashed by the rig for ~0.12 s at the contact point.
export function sculptSpark(S, c, tag, s = 1) {
  const yaw = 20 * Math.PI / 180, toCam = [Math.sin(yaw), 0, Math.cos(yaw)], right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  S.ball(c, 0.05 * s, { r: [42], em: true }, { res: 0.015, tag });
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a = k * 2 * Math.PI / n + 0.2, len = (k % 2 ? 0.12 : 0.22) * s;
    const dir = [right[0] * Math.cos(a), Math.sin(a), right[2] * Math.cos(a)];
    const mid = [c[0] + dir[0] * (0.06 * s + len / 2), c[1] + dir[1] * (0.06 * s + len / 2), c[2] + dir[2] * (0.06 * s + len / 2)];
    const side = [dir[1] * toCam[2] - dir[2] * toCam[1], dir[2] * toCam[0] - dir[0] * toCam[2], dir[0] * toCam[1] - dir[1] * toCam[0]];
    S.box(mid, [0.016 * s, len / 2, 0.01], { r: [k % 2 ? 41 : 42], em: true }, { res: 0.012, ax: [side, dir, toCam], tag });
  }
}

export const SPEAR = { len: 2.1, grip: 0.7 };   // grip: how far up the shaft the hand holds it
export function sculptSpear(S, at, F, tag, { lowered = false, ramp = { r: [12, 13, 14, 15, 16] } } = {}) {
  const f = frame(at, F);
  const ax = lowered ? f.fwd : f.up;
  const dirv = lowered ? F : [0, 1, 0];
  const hand = lowered ? f.p(0.22, 0.62, 0.1) : f.p(0.32, 0.55, -0.05);
  const base = [hand[0] - dirv[0] * SPEAR.grip, hand[1] - dirv[1] * SPEAR.grip, hand[2] - dirv[2] * SPEAR.grip];
  const along = d => [base[0] + dirv[0] * d, base[1] + dirv[1] * d, base[2] + dirv[2] * d];
  S.lathe(base, SPEAR.len, 0.034, tone(ramp, 0, 0.5), { res: 0.02, ax, tag });                    // shaft
  S.lathe(along(SPEAR.len), 0.26, t => 0.075 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12)) * (1 - t * 0.6), tone(ramp, 0.5, 1), { res: 0.018, ax, tag });   // leaf head
  S.lathe(along(SPEAR.len - 0.03), 0.05, [0.04, 0.04], tone(ramp, 0.25, 0.5), { res: 0.015, ax, tag });   // socket collar
  S.ball(along(SPEAR.len - 0.09), 0.045, tone(ramp, 0, 0.25), { res: 0.015, tag });                 // tassel
}

// Checker: a classic draughts piece, a squat disc with a ridged rim (painted grooves, no extra splats) and a raised
// ring on top, in the mob's ramp. Fodder: plain, light, and low (about a third of a pawn's height).
export const CHECKER = { r: 0.4, h: 0.17 };
export function sculptChecker(S, [x, y, z], tag, ramp = { r: [12, 13, 14, 15, 16] }) {
  const base = tone(ramp, 0, 0.75).r, groove = tone(ramp, 0, 0).r;
  const { r, h } = CHECKER;
  const body = { r: base, rf: (px, py, pz) => {
    const rr = Math.hypot(px - x, pz - z);
    if (rr > r - 0.02 && py < y + h - 0.02) return Math.cos(Math.atan2(pz - z, px - x) * 24) > 0.55 ? groove : null;   // rim ridges
    return null;
  } };
  S.lathe([x, y, z], h, t => r - 0.03 * Math.pow(Math.abs(t - 0.5) * 2, 3), body, { res: 0.025, tag });
  S.lathe([x, y + h, z], 0.025, [r * 0.62, r * 0.6], { r: [base[1], base[2]] }, { res: 0.02, tag });   // raised ring
  S.lathe([x, y + h, z], 0.012, [r * 0.5, r * 0.5], { r: [base[0], base[1]] }, { res: 0.02, tag });   // its sunk centre
}

// Heart for the mob health meter: a flat camera-facing heart (yaw 20°, pitch 35°, like the halo cards), flat-painted
// (emissive) so it reads as clean pixels: a dark outline, a fill, and a one-pixel-ish highlight on the upper left lobe.
// `lost`: the empty state, dark fill inside the same red outline, so a row keeps its length. w: width in world units
// (0.32 is about 7–8 art pixels at the default zoom; much smaller stops reading as a heart).
export const HEART = { w: 0.32, gap: 0.1 };
export function heartOutline(w, n = 48) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * 2 * Math.PI, x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([x * w / 34, (y + 2.5) * w / 34]);
  }
  return pts;
}
export function sculptHeart(S, c, tag, { lost = false, w = HEART.w } = {}) {
  const yaw = 20 * Math.PI / 180, pitch = 35 * Math.PI / 180;
  const toCam = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [toCam[1] * right[2] - toCam[2] * right[1], toCam[2] * right[0] - toCam[0] * right[2], toCam[0] * right[1] - toCam[1] * right[0]];
  const ax = [right, up, toCam], off = d => [c[0] + toCam[0] * d, c[1] + toCam[1] * d, c[2] + toCam[2] * d];
  const px = w / 7;   // about one art pixel at the default zoom
  S.extrude([heartOutline(w + 2 * px)], off(0), 0.01, { r: [28], em: true }, { res: px, ax, tag });   // outline
  S.extrude([heartOutline(w)], off(0.012), 0.01, { r: [lost ? 12 : 29], em: true }, { res: px, ax, tag });         // fill
  if (!lost) {
    const h = [c[0] - right[0] * w * 0.22 + up[0] * w * 0.18, c[1] + up[1] * w * 0.18, c[2] - right[2] * w * 0.22 + up[2] * w * 0.18];
    S.ball([h[0] + toCam[0] * 0.025, h[1] + toCam[1] * 0.025, h[2] + toCam[2] * 0.025], px * 0.75, { r: [30], em: true }, { res: px * 0.4, tag });  // highlight
  }
}
