// Juice effects (art thread, 2026-11-30). No live lights: flat-painted (emissive) splats in palette steps, small
// counts, each baked once as its own rig part and shown, scaled and moved by the rig.
const YAW = 20 * Math.PI / 180, PITCH = 35 * Math.PI / 180;
const TO_CAM = [Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)];
const RIGHT = [Math.cos(YAW), 0, -Math.sin(YAW)];
const UP = [TO_CAM[1] * RIGHT[2] - TO_CAM[2] * RIGHT[1], TO_CAM[2] * RIGHT[0] - TO_CAM[0] * RIGHT[2], TO_CAM[0] * RIGHT[1] - TO_CAM[1] * RIGHT[0]];
const CAM_AX = [RIGHT, UP, TO_CAM];

// 1. Swing arc: a flat crescent in the blade's sweep plane (horizontal, at hand height), from the blade's inner end
// (r0) to its tip (r1), spanning `span` radians behind the blade. Solid near the blade, dithering away toward the
// tail; a brighter rim along the tip's path. Bake it once pointing along -z (the blade at angle 0, the tail toward
// +x); the rig turns it with the sweep and shows it only while slashing (scale its span down over ~0.12 s after).
export const ARC = { r0: 0.45, r1: 1.4, span: 1.9, y: 0.55 };
// A tapered crescent: full blade width at the blade, thinning to the tip's path at the tail (no transparency needed).
export function sculptSwingArc(S, [x, y, z], tag, { r0 = ARC.r0, r1 = ARC.r1, span = ARC.span } = {}) {
  const n = 36, outer = [], inner = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, a = span * u, ri = r0 + (r1 - 0.06 - r0) * Math.pow(u, 0.7);
    outer.push([Math.sin(a) * r1, -Math.cos(a) * r1]); inner.push([Math.sin(a) * ri, -Math.cos(a) * ri]);
  }
  const mat = { r: [4], em: true, rf: (px, py, pz) => {
    const dx = px - x, dz = pz - z, u = Math.atan2(dx, -dz) / span, r = Math.hypot(dx, dz);
    return r > r1 - 0.06 ? [5] : u < 0.35 ? [4] : [3];
  } };
  S.extrude([outer.concat(inner.reverse())], [x, y, z], 0.01, mat, { res: 0.035, ax: [[1, 0, 0], [0, 0, 1], [0, 1, 0]], tag });
}

// 2. Dash dust: a low clump of round puffs in two warm greys, the biggest in the middle. Baked at the take-off (and
// again at landing); the rig scales it 0.4 -> 1.2 over 0.35 s while lowering its splats' size to nothing (or scale
// to 0 in the last third), drifting back along the dash.
export function sculptDust(S, [x, y, z], tag, s = 1) {
  const puffs = [[0, 0.08, 0, 0.11], [-0.14, 0.06, 0.05, 0.08], [0.14, 0.06, 0.04, 0.085], [-0.06, 0.05, 0.13, 0.07], [0.08, 0.04, 0.14, 0.06], [-0.22, 0.04, -0.02, 0.05], [0.23, 0.035, -0.03, 0.045]];
  puffs.forEach(([dx, dy, dz, r], k) => S.ball([x + dx * s, y + dy * s, z + dz * s], r * s, { r: k ? [3, 4] : [4, 4], em: true }, { res: 0.03, tag }));
}

// 3. Parry burst: a camera-facing ring (flat annulus) plus a star of rays round a white-hot core, in the cyan of a
// parried arrow so a good parry reads differently from a sword clang (warm) or a whiff (nothing). The rig flashes the
// star for ~0.1 s and grows the ring 0.4 -> 1.6 over 0.25 s, then hides both.
export function sculptParryBurst(S, c, tag, s = 1) {
  const off = (v, d) => [c[0] + v[0] * d, c[1] + v[1] * d, c[2] + v[2] * d];
  const ring = [], hole = [], n = 32, R = 0.36 * s, w = 0.03 * s;
  for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; ring.push([Math.cos(a) * R, Math.sin(a) * R]); hole.push([Math.cos(a) * (R - w), Math.sin(a) * (R - w)]); }
  S.extrude([ring, hole.reverse()], c, 0.008, { r: [44], em: true }, { res: 0.02, ax: CAM_AX, tag: tag + 'Ring' });
  S.ball(off(TO_CAM, 0.03), 0.075 * s, { r: [42], em: true }, { res: 0.015, tag });
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, len = (k % 2 ? 0.07 : 0.13) * s;
    const dir = [RIGHT[0] * Math.cos(a) + UP[0] * Math.sin(a), RIGHT[1] * Math.cos(a) + UP[1] * Math.sin(a), RIGHT[2] * Math.cos(a) + UP[2] * Math.sin(a)];
    const side = [dir[1] * TO_CAM[2] - dir[2] * TO_CAM[1], dir[2] * TO_CAM[0] - dir[0] * TO_CAM[2], dir[0] * TO_CAM[1] - dir[1] * TO_CAM[0]];
    const mid = off(dir, 0.08 * s + len / 2);
    S.box([mid[0] + TO_CAM[0] * 0.03, mid[1] + TO_CAM[1] * 0.03, mid[2] + TO_CAM[2] * 0.03], [0.022 * s, len / 2, 0.008], { r: [k % 2 ? 44 : 42], em: true }, { res: 0.012, ax: [side, dir, TO_CAM], tag });
  }
}

// --- Coding-thread additions (2026-11-30, Jordan: the arc should dissolve rather than shrink; dust should have depth
// and trail every dashed square). Same look and palette as above.

// The swing arc cut into small cells, each in one of `groups` dissolve groups (tag + group number). Hiding the groups
// one by one dissolves it in a pixel dither, the tail first (group from position along the span plus a hash).
export function sculptSwingArcCells(S, [x, y, z], tag, groups = 5, { r0 = ARC.r0, r1 = ARC.r1, span = ARC.span, tones = [3, 4, 5] } = {}) {
  const na = 36, nr = 3, rad = (u, j) => { const ri = r0 + (r1 - 0.06 - r0) * Math.pow(u, 0.7); return ri + (r1 - ri) * j / nr; };
  const pt = (u, r) => [Math.sin(span * u) * r, -Math.cos(span * u) * r];
  const mat = { r: [tones[1]], em: true, rf: (px, py, pz) => {
    const dx = px - x, dz = pz - z, u = Math.atan2(dx, -dz) / span, r = Math.hypot(dx, dz);
    return [r > r1 - 0.06 ? tones[2] : u < 0.35 ? tones[1] : tones[0]];
  } };
  for (let i = 0; i < na; i++) for (let j = 0; j < nr; j++) {
    const u0 = i / na, u1 = (i + 1) / na, um = (u0 + u1) / 2;
    const h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
    const g = Math.min(groups - 1, Math.floor((0.65 * (1 - um) + 0.35 * h) * groups));   // 0 dissolves first: the tail
    const poly = [pt(u0, rad(u0, j)), pt(u1, rad(u1, j)), pt(u1, rad(u1, j + 1)), pt(u0, rad(u0, j + 1))];
    S.extrude([poly], [x, y, z], 0.01, mat, { res: 0.035, ax: [[1, 0, 0], [0, 0, 1], [0, 1, 0]], tag: tag + g });
  }
}

// A dust cloud with depth: three layers of puffs, the far ones darker and higher, the near ones light and low.
export function sculptDustCloud(S, [x, y, z], tag, s = 1) {
  const layers = [   // [dz (toward the camera +), dy, ramp, puffs [dx, r]]
    [-0.12, 0.12, [2, 3], [[-0.12, 0.07], [0.02, 0.09], [0.15, 0.06]]],
    [0, 0.07, [3, 4], [[-0.2, 0.06], [-0.07, 0.1], [0.08, 0.09], [0.21, 0.055]]],
    [0.12, 0.04, [4, 4], [[-0.1, 0.06], [0.05, 0.075], [0.17, 0.045]]]];
  for (const [dz, dy, r, puffs] of layers) for (const [dx, pr] of puffs)
    S.ball([x + dx * s, y + dy * s, z + dz * s], pr * s, { r, em: true }, { res: 0.03, tag });
}
