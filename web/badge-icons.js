// Level badge icons, INLAY style (Jordan's pick, 2026-11-30): maple glyphs carved like the board frame's rank/file marks.
// States: 'lit' (still achievable, maple), 'earned' (gold), 'lost' (engraved dark, with a crack), 'open' (menus: not yet earned, engraved, no crack).
// badgeSVG(name, state, s): s = screen px per art pixel (2 in the HUD and the level submenu). 11x11 glyph + 1 row for the cut shadow.
import { BADGES } from './badges-glyphs.js';
export function badgeSVG(name, state = 'lit', s = 2) {
  const G = BADGES[name], dim = state === 'lost' || state === 'open';
  const lit = state === 'earned' ? ['#c9a227', '#f2dc6b'] : ['#a88660', '#d8b77a'];
  let r = ''; const px = (x, y, c) => { r += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}" fill="${c}"/>`; };
  G.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return;
    px(x, y, dim ? (c === '#' ? '#22140e' : '#2c1a10') : c === '+' ? lit[1] : c === '-' ? '#3d2516' : lit[0]); }));
  if (!dim) G.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.' && (y === 10 || G[y + 1][x] === '.')) px(x, y + 1, '#22140e'); }));   // cut shadow
  if (state === 'lost') for (const [x, y] of [[7, 0], [6, 1], [6, 2], [5, 3], [6, 4], [5, 5], [4, 6], [5, 7], [4, 8]]) px(x, y, '#5e3b22');   // crack
  return `<svg width="${11 * s}" height="${12 * s}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
// Lost moment (CSS): .badge.lost-now { animation: badge-lost .3s steps(3) forwards } @keyframes badge-lost { 0% { transform: scale(1.3); filter: brightness(2) } 100% { transform: none; filter: none } }
// Level-list pips: 5x5 diamonds, gold when earned, engraved when not (pipSVG in badges.js, swap its colours to #c9a227/#f2dc6b and #22140e/#2c1a10).
