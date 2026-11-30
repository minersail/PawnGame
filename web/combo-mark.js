// The combo annotation mark (art thread, 2026-11-30; art/combo/README.md, Jordan picked Wedge): "!" marks drawn as
// pixel bitmaps in an SVG, one art pixel per cell, with a dark 8-neighbour outline and a drop shadow 2 px below.
const WEDGE = ['hff', 'hff', 'hfs', '.fs', '.f.', '.f.', '...', 'hf.', 'fs.'];
const C = { o: '#0b0d14', sh: '#3a2f2a' };
export const TIERS = [
  { n: 1, f: '#e2cfae', h: '#fff4dc', s: '#b89c7c' },                // "!"   ivory
  { n: 2, f: '#f2dc6b', h: '#fff4dc', s: '#c9a227' },                // "!!"  gold
  { n: 3, f: '#f2dc6b', h: '#fff4dc', s: '#c9a227', glow: true }];   // "!!!" gold, with sparkles
// The mark for tier (1-3) at P screen px per art pixel: { svg, w, h } (w, h in screen px)
export function markSVG(t, P, gap = 2) {
  const tier = TIERS[Math.min(3, Math.max(1, t)) - 1], R = WEDGE, w = R[0].length, h = R.length, n = tier.n;
  const W = n * w + (n - 1) * gap + 2, H = h + 3;
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  for (let k = 0; k < n; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = R[y][x]; if (c !== '.') grid[y + 1][x + 1 + k * (w + gap)] = c; }
  const fillAt = (x, y) => grid[y]?.[x]?.length === 1;
  const rect = (x, y, fill) => `<rect x="${x * P}" y="${y * P}" width="${P + 0.02}" height="${P + 0.02}" fill="${fill}"/>`;
  let s = '';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!grid[y][x]) {
    if ([[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].some(([dx, dy]) => fillAt(x + dx, y + dy))) s += rect(x, y, C.o);
    else if (fillAt(x, y - 2) || (fillAt(x - 1, y - 2) && !fillAt(x, y - 1))) s += rect(x, y, C.sh);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = grid[y][x]; if (c) s += rect(x, y, tier[c]); }
  if (tier.glow) for (const [x, y] of [[-2, 2], [W + 1, 2], [-2, H - 5], [W + 1, H - 5], [Math.floor(W / 2), -2]]) s += rect(x, y, '#fff4dc');
  const wpx = (W + 4) * P, hpx = (H + 4) * P;
  return { svg: `<svg width="${wpx}" height="${hpx}" viewBox="${-2 * P} ${-2 * P} ${wpx} ${hpx}" shape-rendering="crispEdges">${s}</svg>`, w: wpx, h: hpx };
}
