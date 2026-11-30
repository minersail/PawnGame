// Level 1 art: the arena's wooden frame, the tabletop and its board-game props, and the pawn brute with its warhammer.
// Sculpt-only: these functions add ink-studio SDF solids to a sculpt toolkit S (K.sculpt(makeSculpt(B))) and know
// nothing about game state. Colours are palette indices into PALETTE + LEVEL_PALETTE (appended after index 20).
//
// Coordinates follow game.js: y up, board square tops at y = 0, square size SQ, the pawn faces -z, and the fixed camera
// looks from +z (yaw 20°, pitch 35°), so the +z rail is the near side.

// Appended to game.js's PALETTE (which ends at index 20), so these are indices 21 onward.
export const LEVEL_PALETTE = [
  0x22140e, 0x3d2516, 0x5e3b22,   // 21–23 walnut: the board frame
  0xd8b77a,                       // 24    maple inlay: rank and file markings, frame lip
  0x4a3220, 0x6c4a2e, 0x8f6a42,   // 25–27 oak: the tabletop
  0x5c1a1a, 0x93302a, 0xc8503f,   // 28–30 red: checkers, hotel, Stratego piece, box lid
  0x1f4a2a, 0x2f7040, 0x52a05a,   // 31–33 green: houses
  0x1a2650, 0x2b4384, 0x4a6cc0,   // 34–36 blue: the box lid's field
  0x2c2f36, 0x4a4f5a, 0x7a808c,   // 37–39 iron: the warhammer head
  0xe0742a, 0xffd36a, 0xfff6cf,   // 40–42 fire: orange, flame yellow, white-hot core (also the goal glow)
  0x2a9fb8, 0x8ff0ff,             // 43–44 cyan: a parried (reflected) arrow
  0x6b4a2a, 0x9a7244, 0xc49a62    // 45–47 kraft: cardboard boxes (the palette's last three: 48 in all)
];
// tone(ramp, a, b): a slice of a ramp, 0 darkest .. 1 lightest (as mob-art.js), for monotone mobs
const tone = (ramp, a, b) => { const r = ramp.r, n = r.length - 1; return { r: r.slice(Math.round(a * n), Math.max(Math.round(a * n), Math.round(b * n)) + 1) }; };
export const L = {   // ramps by name
  walnut: { r: [21, 22, 23] }, inlay: { r: [23, 24, 24] }, oak: { r: [25, 26, 27] },
  red: { r: [28, 29, 30] }, green: { r: [31, 32, 33] }, blue: { r: [34, 35, 36] }, iron: { r: [37, 38, 39] },
  ivory: { r: [2, 3, 4, 5] }, ebony: { r: [12, 13, 14, 15] }, gold: { r: [19, 20] }, pip: { r: [12, 13] },
  fire: { r: [29, 40, 41] }, flame: { r: [40, 41, 42] }, glow: { r: [20, 41, 42] }, cyan: { r: [43, 44, 42] },
  kraft: { r: [45, 46, 47] }, tape: { r: [46, 47, 47] }, hole: { r: [12, 12, 13] }
};

export const TABLE_Y = -0.2;    // the tabletop: the board squares (0.2 thick) rest on it
const RAIL = 0.72, RAIL_TOP = 0.16;   // frame rail width and height above the board

// 3×5 pixel glyphs for the rank and file markings: files A–L, ranks 1–12
const GLYPH = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'], K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '##.']
};
// Lay a string flat on a surface at height y, centred on (cx, cz), reading along +x with its top toward -z
// (so it reads upright from the fixed camera). Each lit pixel is a thin raised inlay tile; runs merge into one box.
function inlayText(S, text, [cx, y, cz], px, mat, res) {
  const chars = [...String(text)], w = chars.length * 4 - 1;   // 3 px per glyph plus 1 px spacing
  chars.forEach((ch, k) => {
    const rows = GLYPH[ch]; if (!rows) return;
    rows.forEach((row, r) => {
      for (let c = 0; c < 3;) {
        if (row[c] !== '#') { c++; continue; }
        let e = c; while (e + 1 < 3 && row[e + 1] === '#') e++;
        const x0 = cx + (k * 4 + c - w / 2) * px, x1 = cx + (k * 4 + e + 1 - w / 2) * px;
        const z = cz + (r - 2) * px;
        S.box([(x0 + x1) / 2, y + 0.008, z], [(x1 - x0) / 2, 0.012, px / 2], mat, { res });
        c = e + 1;
      }
    });
  });
}

// The raised walnut frame round an n×n board whose squares are centred on x0 + i·sq, z0 + j·sq (i, j in 0..n-1).
// It stands on the tabletop, rises RAIL_TOP above the squares, has a maple lip along its inner edge, and carries
// files A.. along the near (+z) rail and ranks 1.. along the left (-x) rail, rank 1 nearest the camera.
// The rails are the arena's walls: inside edge at the board edge, RAIL wide.
export function sculptBoardFrame(S, { n = 12, sq = 1.3, x0 = 0, z0 = 0 } = {}) {
  const lo = [x0 - sq / 2, z0 - sq / 2], hi = [x0 + (n - 0.5) * sq, z0 + (n - 0.5) * sq];
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[1] + hi[1]) / 2, half = (hi[0] - lo[0]) / 2;
  const h = (RAIL_TOP - TABLE_Y) / 2, cy = (RAIL_TOP + TABLE_Y) / 2;
  const res = 0.1;
  // four rails (the near and far ones run the full width, covering the corners)
  S.box([cx, cy, hi[1] + RAIL / 2], [half + RAIL, h, RAIL / 2], L.walnut, { res });
  S.box([cx, cy, lo[1] - RAIL / 2], [half + RAIL, h, RAIL / 2], L.walnut, { res });
  S.box([hi[0] + RAIL / 2, cy, cz], [RAIL / 2, h, half], L.walnut, { res });
  S.box([lo[0] - RAIL / 2, cy, cz], [RAIL / 2, h, half], L.walnut, { res });
  // maple lip along the inner edge
  const lip = 0.05, ly = RAIL_TOP + 0.004;
  S.box([cx, ly, hi[1] + lip * 1.5], [half + lip * 2.5, 0.012, lip / 2], L.inlay, { res: 0.07 });
  S.box([cx, ly, lo[1] - lip * 1.5], [half + lip * 2.5, 0.012, lip / 2], L.inlay, { res: 0.07 });
  S.box([hi[0] + lip * 1.5, ly, cz], [lip / 2, 0.012, half + lip * 2.5], L.inlay, { res: 0.07 });
  S.box([lo[0] - lip * 1.5, ly, cz], [lip / 2, 0.012, half + lip * 2.5], L.inlay, { res: 0.07 });
  // rank and file markings
  const px = 0.085;
  for (let i = 0; i < n; i++) {
    inlayText(S, 'ABCDEFGHIJKL'[i], [x0 + i * sq, RAIL_TOP, hi[1] + RAIL * 0.55], px, L.inlay, 0.045);
    inlayText(S, String(i + 1), [lo[0] - RAIL * 0.55, RAIL_TOP, z0 + (n - 1 - i) * sq], px, L.inlay, 0.045);
  }
  return { lo, hi };   // the playing area's edges, for walls
}

// The tabletop: a big oak slab under everything, top face only (nothing sees its sides or underside)
// It's laid as planks running along x, alternating two shades, with a dark seam between them.
export function sculptTable(S, [cx, cz], half = 18, plank = 2.2) {
  const n = Math.ceil(2 * half / plank), shades = [L.oak, { r: [25, 26, 26] }];
  for (let k = 0; k < n; k++) {
    const z = cz - half + (k + 0.5) * plank;
    S.box([cx, TABLE_Y - 0.1, z], [half, 0.1, plank / 2 - 0.03], shades[k % 2], { res: 0.3 });
  }
}

// ---------- board-game props, oversized next to the pawns (a player pawn is about 1.3 tall) ----------

// A checker: a short cylinder with a ridged rim and a sunk centre ring
function checker(S, [x, y, z], mat, r = 0.62, h = 0.2) {
  S.lathe([x, y, z], h, t => r * (t < 0.15 || t > 0.85 ? 0.96 : 1), mat, { res: 0.075 });
  S.lathe([x, y + h, z], 0.012, [r * 0.62, r * 0.62], mat, { res: 0.06 });
}
// A stack of checkers, red and black alternating (or one colour), with a lean like a kid stacked it
export function sculptCheckerStack(S, [x, z], count = 5, { red = true, black = true } = {}) {
  for (let k = 0; k < count; k++) {
    const mat = red && black ? (k % 2 ? L.red : L.ebony) : red ? L.red : L.ebony;
    checker(S, [x + 0.04 * Math.sin(k * 1.7), TABLE_Y + k * 0.205, z + 0.04 * Math.cos(k * 2.3)], mat);
  }
}
// A Monopoly house: a box with a gabled roof (ridge along x), facing +z
export function sculptHouse(S, [x, z], mat = L.green, s = 0.55) {
  S.box([x, TABLE_Y + s * 0.45, z], [s * 0.5, s * 0.45, s * 0.42], mat, { res: 0.04 });
  S.extrude([[[-s * 0.56, 0], [s * 0.56, 0], [0, s * 0.42]]], [x, TABLE_Y + s * 0.9, z], s * 0.84, mat, { res: 0.04 });
}
// A Monopoly hotel: longer and taller, red, ridge along x
export function sculptHotel(S, [x, z], s = 0.62) {
  S.box([x, TABLE_Y + s * 0.55, z], [s * 0.9, s * 0.55, s * 0.45], L.red, { res: 0.045 });
  S.extrude([[[-s * 0.96, 0], [s * 0.96, 0], [0, s * 0.42]]], [x, TABLE_Y + s * 1.1, z], s * 0.9, L.red, { res: 0.045 });
}
// A die resting on the table, top face showing `top` pips (1–6); the +z face shows 2 and the +x face 3
export function sculptDie(S, [x, z], s = 0.9, top = 5) {
  const h = s / 2, c = [x, TABLE_Y + h, z];
  S.box(c, [h, h, h], L.ivory, { res: 0.045, rd: 0.12 * s });
  const pip = s * 0.085, q = s * 0.26;
  const layouts = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  for (const [u, v] of layouts[top]) S.ball([x + u * q, TABLE_Y + s - pip * 0.35, z + v * q], pip, L.pip, { res: 0.02 });
  for (const [u, v] of layouts[2]) S.ball([x + u * q, TABLE_Y + h + v * q, z + h - pip * 0.35], pip, L.pip, { res: 0.02 });
  for (const [u, v] of layouts[3]) S.ball([x + h - pip * 0.35, TABLE_Y + h + v * q, z + u * q], pip, L.pip, { res: 0.02 });
}
// An Othello disc: black underside, white top (or flipped)
export function sculptOthello(S, [x, z], whiteUp = true, r = 0.5) {
  S.lathe([x, TABLE_Y, z], 0.07, [r, r], whiteUp ? L.ebony : L.ivory, { res: 0.045 });
  S.lathe([x, TABLE_Y + 0.07, z], 0.07, [r, r * 0.97], whiteUp ? L.ivory : L.ebony, { res: 0.045 });
}
// A Stratego piece: an upright red block with a sloped back, its gold rank emblem on the front (+z)
export function sculptStratego(S, [x, z], s = 0.9) {
  const w = s * 0.42, d = s * 0.3;
  // side profile in (z, y): front face upright, back sloping in, extruded across x
  S.extrude([[[d, 0], [d, s * 1.05], [d * 0.3, s * 1.15], [-d, s * 0.95], [-d, 0]]], [x, TABLE_Y, z], w * 2, L.red,
    { res: 0.04, rd: 0.03, ax: [[0, 0, 1], [0, 1, 0], [1, 0, 0]] });
  S.ball([x, TABLE_Y + s * 0.72, z + d + 0.005], [s * 0.15, s * 0.15, 0.03], L.gold, { res: 0.02 });
}
// The game box lid, propped up behind the board: a shallow tray leaning back at `lean` radians, red rim, blue field,
// gold band. Its bottom edge rests on the table along x at depth z.
export function sculptBoxLid(S, [x, z], { w = 6, h = 3.8, lean = 0.32 } = {}) {
  const c = Math.cos(lean), s = Math.sin(lean);
  const up = [0, c, -s], out = [0, s, c];   // the lid's own up (along its face) and face normal, leaning away from +z
  const at = (u, v, d) => [x + u, TABLE_Y + up[1] * v + out[1] * d, z + up[2] * v + out[2] * d];
  const ax = [[1, 0, 0], up, out];
  const rect = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]];
  S.extrude([rect(w / 2, h / 2)], at(0, h / 2, 0), 0.16, L.red, { res: 0.17, ax });                        // rim / back
  S.extrude([rect(w / 2 - 0.25, h / 2 - 0.25)], at(0, h / 2, 0.06), 0.06, L.blue, { res: 0.16, ax });      // field
  S.extrude([rect(w / 2 - 0.25, 0.12)], at(0, h * 0.68, 0.1), 0.03, L.gold, { res: 0.05, ax });            // gold band
  S.extrude([rect(w / 2 - 0.25, 0.05)], at(0, h * 0.32, 0.1), 0.03, L.gold, { res: 0.05, ax });
  // a big ivory pawn emblem in the middle of the field
  S.extrude([[[-0.5, 0], [0.5, 0], [0.32, 0.2], [0.16, 0.9], [0.32, 1.0], [0.3, 1.1], [0.0, 1.55], [-0.3, 1.1], [-0.32, 1.0], [-0.16, 0.9], [-0.32, 0.2]]],
    at(0, h * 0.3, 0.1), 0.03, L.ivory, { res: 0.035, ax });
}

// The props round a board whose playing area spans lo..hi (from sculptBoardFrame), placed in the ring between the
// frame and the table's edge. Each prop is baked on its own pass so solids don't merge; call between S.bake()s.
export function sculptTableProps(S, { lo, hi }, bake) {
  const out = RAIL + 0.9;
  const L0 = lo[0] - out, R0 = hi[0] + out, N0 = hi[1] + out, F0 = lo[1] - out, mx = (lo[0] + hi[0]) / 2;
  sculptBoxLid(S, [mx - 1.5, F0 - 0.6]); bake();
  sculptCheckerStack(S, [L0 - 0.4, F0 + 3.5], 6); bake();
  sculptCheckerStack(S, [L0 - 1.8, F0 + 4.6], 3, { black: false }); bake();
  checker(S, [L0 - 0.9, TABLE_Y, F0 + 6.2], L.ebony); bake();
  sculptHotel(S, [R0 + 0.6, hi[1] - 4.5]); bake();
  sculptHouse(S, [R0 + 0.4, hi[1] - 2.6]); bake();
  sculptHouse(S, [R0 + 1.6, hi[1] - 2.0]); bake();
  sculptHouse(S, [R0 + 0.5, lo[1] + 3.2]); bake();
  sculptDie(S, [R0 + 0.9, lo[1] + 6.0], 1.0, 5); bake();
  sculptDie(S, [L0 - 0.2, hi[1] - 1.5], 1.0, 3); bake();
  sculptOthello(S, [mx - 3.2, N0 + 0.3], true); bake();
  sculptOthello(S, [mx - 2.1, N0 + 0.9], false); bake();
  sculptOthello(S, [mx + 4.4, N0 + 0.5], true); bake();
  sculptStratego(S, [R0 + 0.2, hi[1] + 0.4]); bake();
}

// ---------- the pawn brute ----------

// A bigger, burlier pawn: 1.35× the regular pawn's height, a wider foot and a thick stem, a heavy iron-banded collar
// and a squat head. Same build as sculptPawn in game.js (base centre at [x, y, z]).
export const BK = 0.5 * 1.35;
export const bruteProfile = t => BK * (t < 0.12 ? 1.08 : t < 0.2 ? 1.08 - (t - 0.12) * 2.6
  : t < 0.3 ? 0.87 - (t - 0.2) * 1.1 : 0.76 - Math.pow((t - 0.3) / 0.7, 0.7) * 0.3);
export function sculptBrute(S, ramp, tag, [x, y, z] = [0, 0, 0]) {   // monotone (Jordan, 2026-11-30): the collar takes the light half of the brute's own ramp
  const res = [0.05, 0.045];
  S.lathe([x, y, z], 1.85 * BK, bruteProfile, ramp, { res: res[0], tag });
  S.lathe([x, y + 1.78 * BK, z], 0.2 * BK, [0.62 * BK, 0.6 * BK], tone(ramp, 0.5, 1), { res: res[1], tag });    // collar band, lighter tones of the brute's ramp
  S.ball([x, y + 2.45 * BK, z], [0.6 * BK, 0.54 * BK, 0.6 * BK], ramp, { res: res[1], tag });       // squat head
  S.box([x, y + 2.5 * BK, z - 0.48 * BK], [0.36 * BK, 0.05 * BK, 0.1 * BK], ramp, { res: 0.03, tag }); // heavy brow
}
// Signed distance to the brute's shape, base centre at the origin (for contact tests, like pawnSDF)
export function bruteSDF([x, y, z]) {
  const r = Math.hypot(x, z), H = 1.85 * BK, t = Math.min(1, Math.max(0, y / H));
  let d = Math.max(r - bruteProfile(t), -y, y - H);
  d = Math.min(d, Math.max(r - 0.62 * BK, Math.abs(y - 1.88 * BK) - 0.1 * BK));
  const q = [x / (0.6 * BK), (y - 2.45 * BK) / (0.54 * BK), z / (0.6 * BK)];
  return Math.min(d, (Math.hypot(...q) - 1) * 0.54 * BK);
}

// A warhammer with its grip at [hx, hy, hz], haft straight up along +y; the head's striking face points -z (forward,
// like the sword's blade edge) and a back spike points +z. HAMMER gives the extents for contact tests.
export const HAMMER = { haft: [-0.2, 1.6], head: [1.28, 1.7], face: 0.42, spike: 0.42 };
// Monotone (Jordan, 2026-11-30): every part in the brute's ramp: haft mid, grip dark, head and fittings light.
export function sculptWarhammer(S, [hx, hy, hz], tag, res = 0.028, ramp = { r: [12, 13, 14, 15, 16] }) {
  const haft = tone(ramp, 0.25, 0.5), grip = tone(ramp, 0, 0.25), iron = tone(ramp, 0.5, 1);
  const hmid = (HAMMER.head[0] + HAMMER.head[1]) / 2, hh = (HAMMER.head[1] - HAMMER.head[0]) / 2;
  S.box([hx, hy + (HAMMER.haft[0] + HAMMER.haft[1]) / 2, hz], [0.045, (HAMMER.haft[1] - HAMMER.haft[0]) / 2, 0.045], haft, { res, tag });  // haft
  S.box([hx, hy + 0.02, hz], [0.045, 0.16, 0.045], grip, { res, tag });                                  // grip wrap
  S.ball([hx, hy + HAMMER.haft[0] - 0.03, hz], 0.06, iron, { res, tag });                                  // pommel
  S.box([hx, hy + hmid, hz - 0.04], [0.24, hh, HAMMER.face * 0.62], iron, { res, tag, rd: 0.025 });           // head block
  S.box([hx, hy + hmid, hz - HAMMER.face * 0.62 - 0.07], [0.28, hh + 0.04, 0.07], iron, { res, tag, rd: 0.02 }); // striking face, flared
  S.extrude([[[-0.14, 0], [0.14, 0], [0, HAMMER.spike - 0.1]]], [hx, hy + hmid, hz + HAMMER.face * 0.62 - 0.08], 0.12, iron,
    { res, tag, ax: [[0, 1, 0], [0, 0, 1], [1, 0, 0]] });                                                    // back spike
  S.box([hx, hy + HAMMER.haft[1] + 0.04, hz], [0.03, 0.06, 0.03], iron, { res, tag });                     // top cap
}

// ---------- boards of any shape ----------

// The frame and table round an arbitrary set of board cells (any shape: an L corridor, a plus, a single row).
// `cells` is a list of [i, j] square indices; squares are centred at x0 + i·sq, z0 + j·sq. A rail runs along every
// cell edge that has no neighbour, outside it; posts fill the outer corners, and rails overlapping at inner corners
// simply merge. Files (A, B, ..., by i) are inlaid on rails facing +z (the near side) and ranks (1, 2, ..., by j
// counted from the nearest row) on rails facing -x, each once per column / row, on the nearest / leftmost such rail.
// Returns { lo, hi } (the cells' bounding box edges, for the table and props) and `walls`, the open edges.
export function sculptBoardFrameCells(S, cells, { sq = 1.3, x0 = 0, z0 = 0, marks = true } = {}) {
  const has = new Set(cells.map(([i, j]) => i + ',' + j)), at = (i, j) => has.has(i + ',' + j);
  const h = (RAIL_TOP - TABLE_Y) / 2, cy = (RAIL_TOP + TABLE_Y) / 2, res = 0.1, hs = sq / 2;
  const walls = [];
  const iMin = Math.min(...cells.map(c => c[0])), iMax = Math.max(...cells.map(c => c[0]));
  const jMin = Math.min(...cells.map(c => c[1])), jMax = Math.max(...cells.map(c => c[1]));
  const fileAt = new Map(), rankAt = new Map();   // nearest +z rail per column, leftmost -x rail per row
  for (const [i, j] of cells) {
    const x = x0 + i * sq, z = z0 + j * sq;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (at(i + di, j + dj)) continue;
      walls.push([i, j, di, dj]);
      if (di) S.box([x + di * (hs + RAIL / 2), cy, z], [RAIL / 2, h, hs], L.walnut, { res });
      else S.box([x, cy, z + dj * (hs + RAIL / 2)], [hs, h, RAIL / 2], L.walnut, { res });
      // maple lip on the inner edge of the rail
      if (di) S.box([x + di * (hs + 0.075), RAIL_TOP + 0.004, z], [0.025, 0.012, hs], L.inlay, { res: 0.07 });
      else S.box([x, RAIL_TOP + 0.004, z + dj * (hs + 0.075)], [hs, 0.012, 0.025], L.inlay, { res: 0.07 });
      if (dj === 1 && (!fileAt.has(i) || j > fileAt.get(i))) fileAt.set(i, j);
      if (di === -1 && (!rankAt.has(j) || i < rankAt.get(j))) rankAt.set(j, i);
    }
    // corner posts where two open edges meet (outer corners) and where the diagonal is open with both sides open
    for (const [di, dj] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
      if (!at(i + di, j) && !at(i, j + dj))
        S.box([x + di * (hs + RAIL / 2), cy, z + dj * (hs + RAIL / 2)], [RAIL / 2, h, RAIL / 2], L.walnut, { res });
  }
  if (marks) {
    const px = 0.085;
    for (const [i, j] of fileAt) inlayText(S, 'ABCDEFGHIJKLMNOP'[i - iMin] || '', [x0 + i * sq, RAIL_TOP, z0 + j * sq + hs + RAIL * 0.55], px, L.inlay, 0.045);
    for (const [j, i] of rankAt) inlayText(S, String(jMax - j + 1), [x0 + i * sq - hs - RAIL * 0.55, RAIL_TOP, z0 + j * sq], px, L.inlay, 0.045);
  }
  return { lo: [x0 + iMin * sq - hs, z0 + jMin * sq - hs], hi: [x0 + iMax * sq + hs, z0 + jMax * sq + hs], walls };
}
// Board cells from rows of text, '#' = a square, anything else = none; row 0 is the far (-z) side.
// e.g. cellsFrom(['#####', '#....', '#....']) is an L.
export function cellsFrom(rows) {
  const out = [];
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') out.push([i, j]); }));
  return out;
}

// ---------- the archer pawn: bow and arrows ----------

// A short recurve bow held upright in the left hand at [hx, hy, hz], drawn toward -z (the pawn's facing) before `yaw`
// turns it about the grip (same rotY convention as game.js: yaw = π/2 faces -x). The limbs are one part (`tag`);
// the string is two halves, `tag + 'StrTop'` and `tag + 'StrBot'`, each a thin rod from a limb tip to the nock point,
// so the rig can draw the bow by rotating each half about its tip (BOW.tipTop / BOW.tipBot, grip-relative, unturned)
// until both meet at the pulled nock, BOW.nock + [0, 0, BOW.draw · d]. `draw` (0–1) bakes it already drawn.
export const BOW = { tipTop: [0, 0.62, 0.1], tipBot: [0, -0.62, 0.1], nock: [0, 0, 0.16], draw: 0.34 };
export function sculptBow(S, [hx, hy, hz], tag, { yaw = 0, draw = 0, res = 0.022, ramp = { r: [12, 13, 14, 15, 16] } } = {}) {   // monotone: limbs light, grip dark, string lightest
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  const R = ([x, y, z]) => [x * c + z * sn, y, -x * sn + z * c];          // rotY(yaw)
  const P = v => { const r = R(v); return [hx + r[0], hy + r[1], hz + r[2]]; };
  // a rod in the y–z plane from local a to b (grip-relative), as a thin extruded slab
  const rod = (a, b, thick, depth, mat, o) => {
    const len = Math.hypot(b[1] - a[1], b[2] - a[2]), ang = Math.atan2(b[2] - a[2], b[1] - a[1]);
    S.extrude([[[-thick, -len / 2], [thick, -len / 2], [thick, len / 2], [-thick, len / 2]]],
      P([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]), depth, mat,
      { ...o, ax: [R([0, -Math.sin(ang), Math.cos(ang)]), R([0, Math.cos(ang), Math.sin(ang)]), R([1, 0, 0])] });
  };
  // the limbs: short slabs along a recurve curve (bellied forward to -z, tips curling back toward the string)
  const curve = t => { const a = Math.abs(t); return [0, 0.62 * t, -0.16 * (1 - a * a) + (a > 0.8 ? 0.35 * (a - 0.8) : 0) + 0.1 * a * a]; };
  const N = 14;
  for (let k = 0; k < N; k++) {
    const t0 = -1 + 2 * k / N, t1 = -1 + 2 * (k + 1) / N, a = curve(t0), b = curve(t1);
    const ext = 0.004 / Math.hypot(b[1] - a[1], b[2] - a[2]);   // overlap neighbours slightly so the limb is continuous
    rod([0, a[1] - (b[1] - a[1]) * ext, a[2] - (b[2] - a[2]) * ext], [0, b[1] + (b[1] - a[1]) * ext, b[2] + (b[2] - a[2]) * ext],
      0.034 * (1 - 0.45 * Math.abs((t0 + t1) / 2)), 0.05, tone(ramp, 0.5, 1), { res, tag });   // the light end of the archer's ramp, so it reads against the body
  }
  S.box(P([0, 0, -0.15]), [0.045, 0.09, 0.045], tone(ramp, 0, 0.25), { res, tag });     // grip wrap (square, so unturned is fine)
  const nock = [BOW.nock[0], BOW.nock[1], BOW.nock[2] + BOW.draw * draw];
  rod(BOW.tipTop, nock, 0.009, 0.018, tone(ramp, 0.75, 1), { res: 0.012, tag: tag && tag + 'StrTop' });
  rod(BOW.tipBot, nock, 0.009, 0.018, tone(ramp, 0.75, 1), { res: 0.012, tag: tag && tag + 'StrBot' });
}
// An arrow centred at `at`, pointing -z: ash shaft, iron head, red fletching. `reflected` makes the parried look:
// a cyan shaft with a white-hot head and longer glowing fletching, so it reads as "yours now" at a glance.
// About 0.95 long. ARROW.tip / ARROW.tail are the ends' local z, for contact tests.
export const ARROW = { tip: -0.53, tail: 0.42, r: 0.05 };
export function sculptArrow(S, [x, y, z], tag, reflected = false, res = 0.018) {
  const shaft = reflected ? L.cyan : L.oak, head = reflected ? L.glow : L.iron, fl = reflected ? L.cyan : L.red;
  S.box([x, y, z], [0.016, 0.016, 0.4], shaft, { res, tag });
  S.extrude([[[-0.05, 0], [0.05, 0], [0, 0.13]]], [x, y, z - 0.4], 0.02, head, { res: res * 0.8, tag, ax: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] });
  const flen = reflected ? 0.24 : 0.16;
  for (const ax of [[[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]]])   // two crossed fins
    S.extrude([[[-0.055, 0], [0.055, 0], [0.02, flen], [-0.02, flen]]], [x, y, z + 0.42 - flen], 0.01, fl, { res: res * 0.8, tag, ax });
  if (reflected) for (let k = 1; k <= 3; k++)   // a short trail of glowing motes behind it
    S.ball([x, y, z + 0.44 + 0.16 * k], 0.04 * (1 - 0.22 * k), L.glow, { res: 0.015, tag });
}

// ---------- the level goal ----------

// The goal square at board square centre [x, z]: a raised gold-and-white glowing tile with a pawn-crown emblem.
// Bake it as its own part so the rig can pulse it (a slow 1 → 1.04 scale breath reads as a glow).
export function sculptGoalSquare(S, [x, z], tag, sq = 1.3) {
  S.box([x, 0.02, z], [sq * 0.46, 0.02, sq * 0.46], L.glow, { res: 0.05, tag });
  S.box([x, 0.045, z], [sq * 0.34, 0.01, sq * 0.34], { r: [41, 42] }, { res: 0.04, tag });
  // a small star of four gold points in the middle
  for (const [a, b] of [[1, 0], [0, 1]]) S.box([x, 0.06, z], [0.05 + 0.2 * a, 0.01, 0.05 + 0.2 * b], L.gold, { res: 0.03, tag });
}
// The ring of fire round the goal: `count` flame tongues spaced round the square's edge, each its own small part
// (`tag + k`) so the rig can flicker them (scale y between 0.7 and 1.2 with offset phases) and shrink them to
// nothing when the kill count reaches 0. Each tongue: an orange outer flame with a yellow core and a white tip.
export const FIRE = { tongues: 16, height: 0.62 };
export function sculptFireRing(S, [x, z], tag, sq = 1.3) {
  const n = FIRE.tongues, half = sq * 0.58;
  for (let k = 0; k < n; k++) {
    // walk the square's perimeter
    const u = (k + 0.5) / n * 4, side = Math.floor(u), f = u - side - 0.5;
    const [px, pz] = [[f * 2 * half, -half], [half, f * 2 * half], [-f * 2 * half, half], [-half, -f * 2 * half]][side];
    const h = FIRE.height * (0.75 + 0.25 * Math.abs(Math.sin(k * 2.3))), base = [x + px, 0, z + pz];
    S.lathe(base, h, t => 0.13 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - 0.5 * t), L.fire, { res: 0.03, tag: tag + k });
    S.lathe([base[0], 0.03, base[2]], h * 0.6, t => 0.07 * Math.sin(Math.PI * Math.min(1, 0.2 + t)) * (1 - 0.4 * t), L.flame, { res: 0.025, tag: tag + k });
  }
}
// The kill counter that floats beside the goal: a pixel skull and a number, standing upright and facing the fixed
// camera (yaw 20°), at [x, y, z]. Bake one small world per value (0–9, or more) and swap instances as kills land.
// Pixel tiles are ivory on a dark walnut plate so it reads on both the board and the table.
const SKULL = ['.###.', '#####', '#.#.#', '#####', '.#.#.'];
export function sculptKillCounter(S, n, [x, y, z], { yaw = 20 * Math.PI / 180, px = 0.07 } = {}) {
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], fwd = [Math.sin(yaw), 0, Math.cos(yaw)];
  const P = (u, v, d) => [x + right[0] * u + fwd[0] * d, y + v, z + right[2] * u + fwd[2] * d];
  const ax = [right, [0, 1, 0], fwd];
  const digits = String(n), cols = 5 + 1 + digits.length * 4 - 1, w = cols * px;
  S.extrude([[[-w / 2 - px, -3.5 * px], [w / 2 + px, -3.5 * px], [w / 2 + px, 3.5 * px], [-w / 2 - px, 3.5 * px]]], P(0, 0, 0), 0.05, L.walnut, { res: 0.04, ax, rd: 0.015 });
  const tile = (c, r) => S.extrude([[[-px / 2, -px / 2], [px / 2, -px / 2], [px / 2, px / 2], [-px / 2, px / 2]]],
    P(-w / 2 + (c + 0.5) * px, (2 - r) * px, 0.035), 0.025, L.ivory, { res: 0.022, ax });
  SKULL.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') tile(c, r); }));
  [...digits].forEach((d, k) => GLYPH[d].forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') tile(6 + k * 4 + c, r); })));
}

// ---------- soft halo (the "tinted outline") ----------

// A soft dark halo round a piece, as seen from the fixed camera: the board just round the piece's silhouette reads
// a step darker, with no hard line. It is a translucent card the shape of the piece's silhouette, padded by `pad`,
// standing behind the piece and facing the camera (so the piece covers all but its rim), plus a translucent ground
// ring under the base. Bake it as its own part per piece and move it with the piece's position only: it must not
// turn with the piece, since it always faces the camera. `sil(y)` gives the piece's half-width at height y (0 = base),
// for y in [0, H]. Camera: yaw / pitch of the fixed view (game.js CAM).
export function sculptHalo(S, sil, H, [x, y0, z], tag, { yaw = 20 * Math.PI / 180, pitch = 35 * Math.PI / 180,
  pad = 0.09, back = 0.45, mat = { r: [21, 21], a: 0.55 }, res = 0.05 } = {}) {
  const toCam = [Math.sin(yaw), 0, Math.cos(yaw)], right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const drop = back * Math.tan(pitch);               // pushing the card back moves it up the screen; lower it to match
  const c = [x - toCam[0] * back, y0 - drop, z - toCam[2] * back];
  const N = 40, pts = [];
  for (let k = 0; k <= N; k++) { const y = H * k / N; pts.push([sil(y) + pad, y]); }
  pts.push([pad * 0.6, H + pad], [-pad * 0.6, H + pad]);
  for (let k = N; k >= 0; k--) { const y = H * k / N; pts.push([-(sil(y) + pad), y]); }
  S.extrude([pts], c, 0.01, mat, { res, tag, ax: [right, [0, 1, 0], toCam] });
  S.lathe([x, y0 + 0.003, z], 0.004, [sil(0) + pad * 1.4, sil(0) + pad * 1.4], mat, { res, tag });   // ground ring
}
// Silhouette half-width of the regular pawn (game.js sculptPawn, PK = 0.5) and of the brute, for sculptHalo
export const pawnSil = (y, PK = 0.5) => {
  const H = 1.9 * PK, prof = t => PK * (t < 0.12 ? 0.95 : t < 0.2 ? 0.95 - (t - 0.12) * 2.5
    : t < 0.3 ? 0.75 - (t - 0.2) * 1.2 : 0.63 - Math.pow((t - 0.3) / 0.7, 0.6) * 0.35);
  let w = y <= H ? prof(y / H) : 0;
  if (Math.abs(y - (1.85 + 0.08) * PK) < 0.08 * PK) w = Math.max(w, 0.52 * PK);
  const dy = y - 2.55 * PK, R = 0.55 * PK;
  if (Math.abs(dy) < R) w = Math.max(w, Math.sqrt(R * R - dy * dy));
  return w;
};
export const PAWN_H = 3.1 * 0.5;
export const bruteSil = y => {
  const H = 1.85 * BK; let w = y <= H ? bruteProfile(y / H) : 0;
  if (Math.abs(y - 1.88 * BK) < 0.1 * BK) w = Math.max(w, 0.62 * BK);
  const dy = (y - 2.45 * BK) / (0.54 * BK);
  if (Math.abs(dy) < 1) w = Math.max(w, 0.6 * BK * Math.sqrt(1 - dy * dy));
  return w;
};
export const BRUTE_H = 2.99 * BK;

// ---------- Level elements (2026-11-29): pits, walls, spikes, cardboard boxes ----------

// A pit at board square centre [x, z]: the square is left out of the board, and this is what shows through the gap,
// painted as the view down a deep square shaft from the fixed camera (yaw 20°, pitch 35°). A line of sight drops 1 for
// every 1/tan35 = 1.43 it travels: 1.34 toward -z and 0.49 toward -x. So through opening point (u from the left edge,
// v from the far edge) it meets the far wall at depth v / 1.34 or the left wall at u / 0.49, whichever comes first;
// the near and right walls face away. With a 1.3 opening, the far wall fills it down to ~0.97 deep and no bottom is
// ever seen. The walls fall to black fast (by ~0.4 deep: a bottomless drop). Everything is flat-painted (emissive),
// so the lamp can't warm it into the board's browns. `open` names the sides that join another pit (far = -z,
// near = +z, left = -x, right = +x): those get no lining, and the shaft runs on through the neighbour, so a row of pits
// reads as one hole. Static: bake it into the level's arena (whose filter drops the tabletop under pits).
export const PIT = { bands: [0.12, 0.25, 0.4] };
export function sculptPit(S, [x, z], sq = 1.3, { open = {} } = {}) {
  const h = sq / 2, y0 = TABLE_Y, depth = -TABLE_Y, b = PIT.bands, fy = 0.08;   // fy: the painted floor's depth
  const k = 1 / Math.tan(35 * Math.PI / 180), kz = k * Math.cos(20 * Math.PI / 180), kx = k * Math.sin(20 * Math.PI / 180);
  const lining = { r: [0], em: true, rf: (px, py) => [py > -0.07 ? 23 : py > -0.14 ? 22 : 21] };
  for (const [dx, dz, side] of [[0, -1, 'far'], [0, 1, 'near'], [-1, 0, 'left'], [1, 0, 'right']]) {
    if (open[side]) continue;
    const c = [x + dx * (h - 0.01), y0 + depth / 2, z + dz * (h - 0.01)];
    S.box(c, dz ? [h, depth / 2, 0.01] : [0.01, depth / 2, h], lining, { res: 0.04 });
  }
  const floor = { r: [0], em: true, rf: (px, py, pz) => {
    const u = px - (x - h) + kx * fy, v = pz - (z - h) + kz * fy;   // where this floor point's line of sight crossed the opening
    const tFar = (v + (open.far ? sq : 0)) / kz, tLeft = (u + (open.left ? sq : 0)) / kx, t = Math.min(tFar, tLeft);
    const band = t < b[0] ? 0 : t < b[1] ? 1 : t < b[2] ? 2 : 3;
    return [tLeft < tFar ? [22, 21, 0, 0][band] : [23, 22, 21, 0][band]];   // the left wall faces away from the light: a step darker
  } };
  // the floor reaches right to the edge on open sides, so no seam shows between neighbouring pits
  const lo = [open.left ? h : h - 0.02, open.far ? h : h - 0.02], hi = [open.right ? h : h - 0.02, open.near ? h : h - 0.02];
  S.box([x + (hi[0] - lo[0]) / 2, y0 + 0.07, z + (hi[1] - lo[1]) / 2], [(lo[0] + hi[0]) / 2, 0.05, (lo[1] + hi[1]) / 2], floor, { res: 0.04 });
}

// A wall block filling board square [x, z]: walnut like the frame, standing from the tabletop to h above the board,
// with a maple lip round its top edge (the frame's lip) so blocks read as part of the same furniture.
// Static: bake it into the level's arena. The faded look (when it stands between the camera and the player) is a
// frame-pass effect: a 1-px maple (24) outline of the wall's silhouette, its inside a 50% checker over what's behind.
export const WALL = { h: 2.4, planks: true };
export function sculptWall(S, [x, z], { sq = 1.3, h = WALL.h, planks = WALL.planks } = {}) {
  const hw = sq / 2, top = h, bot = TABLE_Y;
  const mat = planks ? { ...L.walnut, rf: wallPlanks(x, z, hw, bot, top) } : L.walnut;
  S.box([x, (top + bot) / 2, z], [hw, (top - bot) / 2, hw], mat, { res: 0.05, rd: 0.02 });
  const lip = 0.06, t = 0.018;
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const c = [x + dx * (hw - lip / 2), top + t, z + dz * (hw - lip / 2)];
    S.box(c, dx ? [lip / 2, t, hw] : [hw, t, lip / 2], L.inlay, { res: 0.03 });
  }
}

// Battened plank cladding, painted onto the wall's own splats (a per-point ramp, so it adds no splats): four boards
// per face, each its own walnut tone, near-black gaps, darker grain streaks, and two lighter crossbars with iron nail
// heads. Returns the material's rf(x, y, z) -> ramp; the top face and the corners stay plain walnut.
function wallPlanks(x0, z0, hw, bot, top) {
  const n = 4, pw = 2 * hw / n, H = top - bot;
  const gap = [12, 12], grain = [21, 21], batten = [22, 23, 23], nail = [38, 39];   // ramps (palette indices), as rf returns them
  const tones = [[22, 23], [21, 22], [22, 22, 23], [21, 22, 22]];
  const bars = [bot + H * 0.16, top - H * 0.16], barH = 0.06;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  return (x, y, z) => {
    if (y > top - 0.03) return null;                                  // top face: plain walnut
    const dx = x - x0, dz = z - z0;
    const u = Math.abs(dz) >= Math.abs(dx) ? dx : dz;                 // position along whichever side face this is
    const side = Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 0 : 1) : (dx > 0 ? 2 : 3);
    const uu = u + hw, k = Math.min(n - 1, Math.max(0, Math.floor(uu / pw))), du = uu - k * pw;
    for (const v of bars) if (Math.abs(y - v) < barH) {
      return Math.abs(du - pw / 2) < 0.03 && Math.abs(y - v) < 0.03 ? nail : batten;
    }
    if (k > 0 && du < 0.045) return gap;                              // the seam between boards
    // grain: a few thin darker streaks per board, each a short run up the board at its own offset
    for (let g = 0; g < 3; g++) {
      const gu = 0.05 + hash(side * 7 + k, g) * (pw - 0.1), len = H * (0.25 + 0.4 * hash(k, g + side * 5));
      const gv = bot + hash(g * 3 + side, k + 9) * (H - len);
      if (Math.abs(du - gu) < 0.014 && y > gv && y < gv + len) return grain;
    }
    return tones[k];
  };
}

// Spikes: a flush iron plate (`${tag}base`) and a 3×3 cluster of iron spikes (`tag`), baked raised at a local
// origin `at` (the rig places them; 4 spikes; lower the cluster by SPIKE.h to sink it flush when down, jitter it ±0.03 in y
// for the shimmer tell). `group` ('A'/'B') is timing only and no longer tints anything; the rim is plain iron, so a
// beat reads on light and dark squares alike. The plate and rim sit just above the square top (y 0 to 0.06) so they never tie with the board in depth, and the back pair of spikes is a shade darker for depth. About 1,480 splats a square (the plate and rim, 1,120 of them, bake into the arena; the spikes are 364); { plate: false } drops the iron fill
// (the square shows through between the rim and the spikes) to save splats in a big pool.
export const SPIKE = { h: 0.42 };
export function sculptSpikes(S, [x, y, z], group, tag, sq = 1.3, { plate = true } = {}) {
  // Flat-painted (emissive) iron: each surface gets one fixed palette grey, so neither the warm lamp nor the bake's
  // dither can push it toward the board's browns, and the four greys never blend into each other:
  // plate 0 (near-black), back spikes 37 shade / 38 lit, front spikes 38 shade / 39 lit, rim 38 sides / 39 top.
  const base = `${tag}base`, hp = sq * 0.4, flat = i => ({ r: [i], em: true });
  if (plate) S.box([x, y + 0.02, z], [hp, 0.02, hp], flat(0), { res: 0.06, tag: base });
  const rimTop = y + 0.06;
  const rim = { r: [38], em: true, rf: (px, py, pz) => (py > rimTop - 0.012 ? [39] : null) };
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]])
    S.box([x + dx * hp, y + 0.03, z + dz * hp], dx ? [0.045, 0.03, hp + 0.045] : [hp + 0.045, 0.03, 0.045], rim, { res: 0.06, tag: base });
  const step = sq * 0.19, Lx = -0.8, Lz = 0.6;   // the lit side faces front-left, toward the camera's light
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = x + i * step, cz = z + j * step, [shade, lit] = j < 0 ? [37, 38] : [38, 39];
    const mat = { r: [shade], em: true, rf: (px, py, pz) => ((px - cx) * Lx + (pz - cz) * Lz > 0 ? [lit] : null) };
    S.lathe([cx, y + 0.04, cz], SPIKE.h, t => 0.15 * Math.pow(1 - t, 1.2), mat, { res: 0.06, tag });
  }
}

// A cardboard box on its square, at a local origin `at` (the rig places it): kraft with a darker flap seam, a strip
// of packing tape over the seam that runs down both sides, and a printed red label with an ivory pawn on the face
// toward the camera (+z). One part; it breaks with the arrow-kill burst over all its splats.
export const BOX = { w: 0.5, h: 0.72, d: 0.46 };
export function sculptCardboardBox(S, [x, y, z], tag) {
  const { w, h, d } = BOX;
  S.box([x, y + h / 2, z], [w, h / 2, d], L.kraft, { res: 0.07, rd: 0.025, tag });
  S.box([x, y + h + 0.002, z], [w * 0.98, 0.004, 0.012], { r: [45, 45] }, { res: 0.04, tag });            // flap seam
  S.box([x, y + h + 0.006, z], [w + 0.006, 0.006, 0.07], L.tape, { res: 0.05, tag });                    // tape on top
  for (const s of [-1, 1]) S.box([x + s * (w + 0.004), y + h - 0.12, z], [0.006, 0.12, 0.07], L.tape, { res: 0.05, tag });
  S.box([x - 0.16, y + h * 0.5, z + d + 0.004], [0.17, 0.12, 0.006], L.red, { res: 0.04, tag });        // printed label
  const px = 0.032, P = ['.#.', '###', '.#.', '###'];                                                     // a tiny pawn
  P.forEach((row, r) => [...row].forEach((c, k) => { if (c === '#')
    S.box([x - 0.16 + (k - 1) * px, y + h * 0.5 + (1.5 - r) * px, z + d + 0.011], [px / 2, px / 2, 0.004], { r: [4, 5] }, { res: 0.03, tag }); }));
}
