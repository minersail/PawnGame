// Marsh level art (art thread, 2026-12-25; Jordan approved the direction, muted): the napoleonics' outdoor board.
// For levels with `marsh: true`, in place of the wooden look:
//   - squares: four repeated tiles, MARSH_TILE.light / .dark (meadow) and .wetLight / .wetDark (marsh, which slows
//     the player: olive with a puddle, so it reads apart from meadow). Bake each like a square, but with this material instead of bevelSquare's:
//       bakeBox([0, -0.1, 0], [SQ / 2, 0.1, SQ / 2], MARSH_TILE.light, 21, -0.04, 0.07)
//     The paint (grass, puddles, a soft bevel of its own) is on the tile's own splats: same cost as a wooden square.
//   - ponds: sculptPond, where sculptPit goes (still water sunk in the opening, mud banks and a few low reeds on the
//     closed sides, inside the pond square, never on a walkable square). Static.
//   - board outline: sculptMarshBank, in place of sculptBoardFrameCells (same arguments, same { lo, hi, walls }).
//   - background: sculptMarshland, in place of the table and its props (flat meadow and marsh round the board with
//     painted pools, and a few static reed clumps, bushes and stones). Baked once with the arena.
// Palette: append MARSH_PALETTE at 50 (indices 50-57). Colours muted at Jordan's ask.
export const MARSH_PALETTE = [
  0x56664a, 0x6c7d55, 0x83935f,   // 50-52 meadow: dark, mid, light
  0x63623f,                       // 53    marsh olive
  0x3b5866, 0x557a88, 0x9cb8bf,   // 54-56 water: deep, shallow, glint
  0x4e4232                        // 57    mud
];
const C = { gD: 50, gM: 51, gL: 52, olive: 53, deep: 54, shallow: 55, glint: 56, mud: 57, reedTip: 46, earth: 25, earthLit: 26 };
const TABLE_Y = -0.2, BANK_TOP = 0.12;

const hash = (a, b, s = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const R = 0.07, SQ_H = 0.65;
const cellOf = (x, z) => [Math.floor((x + SQ_H) / R), Math.floor((z + SQ_H) / R)];
// a soft bevel like the wooden squares': the far and left edges a touch lighter, near and right a touch darker
const bevel = (x, z, lit, shade) => { const dl = Math.min(x + SQ_H, z + SQ_H), dd = Math.min(SQ_H - x, SQ_H - z);
  return dl < 0.07 && dl <= dd ? [lit] : dd < 0.07 ? [shade] : null; };

function meadow(parity) {
  const base = parity ? C.gD : C.gL, alt = C.gM;
  return { r: [base, base], rf: (x, y, z) => { if (y < -0.005) return [C.mud];
    const e = bevel(x, z, parity ? C.gM : C.gL, parity ? C.mud : C.gM); if (e) return e;
    const [i, k] = cellOf(x, z), v = hash(i, k, parity);
    return v < 0.08 ? [alt] : null; } };
}
function wet(parity) {   // marsh slows the player, so it must read apart from meadow at a glance: olive ground,
  // a big puddle and dark reed tufts; the two parities differ only in speckle so the board checker still shows
  return { r: [C.olive, C.olive], rf: (x, y, z) => { if (y < -0.005) return [C.mud];
    const e = bevel(x, z, parity ? C.olive : C.gM, C.mud); if (e) return e;
    const [i, k] = cellOf(x, z), v = hash(i, k, 7 + parity);
    const pd = Math.hypot((x + 0.12) / 1.25, z - 0.12);
    if (pd < 0.27) return v < 0.08 ? [C.glint] : [C.shallow];   // puddle
    if (pd < 0.31) return [C.mud];
    for (const [tx, tz] of [[0.3, -0.3], [-0.34, -0.22], [0.22, 0.34]]) if (Math.abs(x - tx) < 0.05 && Math.abs(z - tz) < 0.05) return [(i + k) & 1 ? C.gD : C.mud];   // tufts
    return v < (parity ? 0.22 : 0.06) ? [C.mud] : null; } };
}
export const MARSH_TILE = { light: meadow(0), dark: meadow(1), wetLight: wet(0), wetDark: wet(1) };

// A pond filling board square [x, z] (world centre), sq the square size. open: { far, near, left, right } true where
// that side joins another pond square: no bank there, and the water runs to the edge so joined squares read as one.
export function sculptPond(S, [x, z], sq = 1.3, { open = {} } = {}) {
  const h = sq / 2, wy = -0.09, bw = 0.13;   // water surface height; bank width
  const sides = [[0, -1, 'far'], [0, 1, 'near'], [-1, 0, 'left'], [1, 0, 'right']].filter(([, , s]) => !open[s]);
  const toBank = (px, pz) => Math.min(...sides.map(([dx, dz]) => dx ? h - dx * (px - x) : h - dz * (pz - z)), 9);
  const water = { r: [C.deep, C.deep], rf: (px, py, pz) => {
    const d = toBank(px, pz), v = hash(Math.floor(px / 0.05), Math.floor(pz / 0.05));
    if (d < bw + 0.07) return [C.shallow];
    const rr = Math.hypot(px - x + 0.15, pz - z - 0.1);
    return Math.abs(rr - 0.3) < 0.02 ? [C.shallow] : v < 0.006 ? [C.glint] : null; } };
  S.box([x, wy - 0.03, z], [h, 0.03, h], water, { res: 0.07 });
  for (const [dx, dz, side] of sides) {   // the bank: mud sloping from the board's edge down into the water
    const c = [x + dx * (h - bw / 2), (0 + wy) / 2 - 0.02, z + dz * (h - bw / 2)];
    S.box(c, dz ? [h, (0 - wy) / 2 + 0.02, bw / 2] : [bw / 2, (0 - wy) / 2 + 0.02, h], { r: [C.mud, C.earth] }, { res: 0.06 });
    const n = 2;   // reeds: low and thin, standing in the bank, inside this square
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n - 0.5 + (hash(x, z, k + 3 * dx + 5 * dz) - 0.5) * 0.15, ht = 0.14 + hash(z, x, k) * 0.12;
      const along = t * sq * 0.8, inset = h - bw * 0.6;
      const rx = x + (dz ? along : dx * inset), rz = z + (dz ? dz * inset : along);
      S.box([rx, ht / 2 - 0.02, rz], [0.012, ht / 2, 0.012], { r: [C.olive, C.gM] }, { res: 0.012 });
      if (k % 2) S.box([rx, ht - 0.01, rz], [0.014, 0.03, 0.014], { r: [C.reedTip] }, { res: 0.012 }); }   // a cattail head
  }
}

// The board outline, in place of sculptBoardFrameCells (same arguments and the same return): a low earth bank round
// the cells' outline (cells: [i, j], ponds included), grassy on top, with a low dry-stone wall along the far and side
// edges so the board's edge (the level's wall) reads clearly. The near edge has no stones, so nothing on the near side
// stands taller than the wooden rail did. Returns { lo, hi } (the squares' outer edges) and walls, like the frame.
export function sculptMarshBank(S, cells, { sq = 1.3, x0 = 0, z0 = 0, w = 0.6 } = {}) {
  const has = new Set(cells.map(([i, j]) => i + ',' + j)), hs = sq / 2, h = (BANK_TOP - TABLE_Y) / 2, cy = (BANK_TOP + TABLE_Y) / 2;
  const mat = { r: [C.earth, C.earthLit], rf: (px, py, pz) => py > BANK_TOP - 0.03 ? [hash(Math.floor(px / 0.1), Math.floor(pz / 0.1)) < 0.15 ? C.gM : C.gD] : py > BANK_TOP - 0.07 ? [C.gD] : null };
  const walls = [];
  const iMin = Math.min(...cells.map(c => c[0])), iMax = Math.max(...cells.map(c => c[0]));
  const jMin = Math.min(...cells.map(c => c[1])), jMax = Math.max(...cells.map(c => c[1]));
  for (const [i, j] of cells) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (has.has((i + di) + ',' + (j + dj))) continue;
    walls.push([i, j, di, dj]);
    const cx = x0 + i * sq + di * (hs + w / 2), cz = z0 + j * sq + dj * (hs + w / 2);
    S.box([cx, cy, cz], dj ? [hs + w, h, w / 2] : [w / 2, h, hs + w], mat, { res: 0.13, rd: 0.08 });   // runs past the corners, so outer corners close
    if (dj === 1) continue;   // near edge: no stones
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4 - 0.5, along = t * (sq + 0.1), r = 0.15 + hash(i * 7 + k, j * 3 + di + 2 * dj) * 0.04;
      S.ball([cx + dj * along, BANK_TOP + r * 0.55, cz + di * along], r, { r: [37, 38, 39] }, { res: 0.07 });
    }
  }
  return { lo: [x0 + iMin * sq - hs, z0 + jMin * sq - hs], hi: [x0 + iMax * sq + hs, z0 + jMax * sq + hs], walls };
}

// The background, in place of the table: flat meadow and marsh round the board (top at the table's height), painted
// with dark patches and pools, and a few static reed clumps, bushes and stones. centre [cx, cz], half its extent.
export function sculptMarshland(S, [cx, cz], half = 20, { lo, hi } = {}) {   // lo, hi: the bank's return
  const ground = { r: [C.gD, C.gD], rf: (px, py, pz) => {
    const v = Math.sin(px * 0.35 + 1.7 * Math.sin(pz * 0.22)) + Math.sin(pz * 0.41 - px * 0.13);
    if (v > 1.45) return [hash(Math.floor(px / 0.3), Math.floor(pz / 0.3)) < 0.1 ? C.glint : C.shallow];   // pools
    if (v > 1.2) return [C.mud];
    if (v > 0.6) return [C.olive];
    return hash(Math.floor(px / 0.3), Math.floor(pz / 0.3)) < 0.12 ? [C.gM] : null; } };
  S.box([cx, TABLE_Y - 0.1, cz], [half, 0.1, half], ground, { res: 0.33 });
  if (!lo) return;
  // a scatter of reed clumps, bushes and stones beyond the bank, far side and flanks only (never in front of the board)
  for (let k = 0; k < 18; k++) {
    const a = Math.PI * (0.92 + hash(k, 1) * 1.16), rad = 2.2 + hash(k, 2) * 6;   // angles from just below left round the far side to just below right
    const ex = (hi[0] - lo[0]) / 2, ez = (hi[1] - lo[1]) / 2, mx = (lo[0] + hi[0]) / 2, mz = (lo[1] + hi[1]) / 2;
    const px = mx + Math.cos(a) * (ex + rad), pz = mz + Math.sin(a) * (ez + rad), kind = k % 3;
    if (kind === 0) for (let r = 0; r < 7; r++) { const ox = (hash(k, r) - 0.5) * 0.5, oz = (hash(r, k) - 0.5) * 0.5, ht = 0.3 + hash(k + r, 3) * 0.35;
      S.box([px + ox, TABLE_Y + ht / 2, pz + oz], [0.02, ht / 2, 0.02], { r: [C.olive, C.gM] }, { res: 0.03 });
      if (r % 2) S.box([px + ox, TABLE_Y + ht, pz + oz], [0.025, 0.05, 0.025], { r: [C.reedTip] }, { res: 0.03 }); }
    else if (kind === 1) for (let b = 0; b < 3; b++) S.ball([px + (b - 1) * 0.3, TABLE_Y + 0.25 + (b % 2) * 0.1, pz + (hash(k, b) - 0.5) * 0.3], 0.32 - (b % 2) * 0.06, { r: [C.gD, C.gM, C.gL] }, { res: 0.08 });
    else S.ball([px, TABLE_Y + 0.08, pz], 0.18 + hash(k, 4) * 0.12, { r: [37, 38, 39] }, { res: 0.05 });
  }
}
