// Level badge icons: the art thread's Inlay style (Jordan's pick, 2026-11-30), badge-icons.js and badges-glyphs.js, plus
// the level list's pips (5x5 diamonds, gold when earned, engraved when not).
import { badgeSVG } from './badge-icons.js';
export const badgeIcon = (name, state, s = 2) => badgeSVG(name, state, s);
export function pipSVG(earned, s = 2) {
  const D = ['..#..', '.#+#.', '#+++#', '.#+#.', '..#..']; let r = '';
  D.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; const col = earned ? (c === '#' ? '#c9a227' : '#f2dc6b') : (c === '#' ? '#22140e' : '#2c1a10'); r += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}" fill="${col}"/>`; }));
  return `<svg width="${5 * s}" height="${5 * s}" shape-rendering="crispEdges">${r}</svg>`;
}
