// Tutorial/intro cards, style C (Jordan, 2026-11-30). Each tip: { icon, label, text }. Icons are 9x9 pixel bitmaps
// ('#' ink, '+' accent, '.' empty) drawn as SVG; ink follows the tile (dark on light squares, ivory on dark).
export const ICONS = {
  hop:    ['....#....', '...###...', '..#####..', '....#....', '....#....', '....#....', '.........', '...+++...', '...+++...'],
  dash:   ['....#....', '...###...', '..#.#.#..', '....#....', '...###...', '..#.#.#..', '....#....', '.........', '...+++...'],
  swing:  ['..####...', '.#....#..', '#......#.', '#.....###', '#......#.', '.........', '...+++...', '...+++...', '.........'],
  parry:  ['.#######.', '.#+++++#.', '.#+++++#.', '.#+++++#.', '..#+++#..', '..#+++#..', '...#+#...', '....#....', '.........'],
  arrow:  ['.........', '......#..', '.......#.', '########.', '.......#.', '......#..', '.........', '+.....+..', '.+...+...'],
  stun:   ['.........', '..+...+..', '.+++.+++.', '..+...+..', '.........', '...###...', '..#####..', '..#####..', '...###...'],
  danger: ['.........', '.+++.+++.', '.+++.+++.', '.+++.+++.', '.........', '.+++.###.', '.+++.###.', '.+++.###.', '.........'],
  stamina:['....#....', '...###...', '..#####..', '.#######.', '..#####..', '...###...', '....#....', '.........', '.........'],
  chain:  ['....#....', '...###...', '....#....', '....#....', '....####.', '.......#.', '...+++##.', '...+++...', '.........'],
  queue:  ['.........', '.##.##.##', '.##.##.##', '.........', '.........', '.##.##.##', '.##.##.##', '.........', '.........'],
  spikes: ['.........', '..#...#..', '..#...#..', '.###.###.', '.###.###.', '#########', '#########', '.........', '.........'],
  box:    ['.........', '.#######.', '.#+++++#.', '.#######.', '.#..#..#.', '.#..#..#.', '.#######.', '.........', '.........'],
  pit:    ['.........', '#########', '#.......#', '#.+++++.#', '#.+++++.#', '#.......#', '#########', '.........', '.........'],
  rook:   ['.##.#.##.', '.#######.', '..#+++#..', '..#####..', '..#####..', '..#####..', '.#######.', '#########', '.........'],
  oil:    ['....+....', '...++....', '...+++...', '..++#++..', '..+###+..', '...+#+...', '.........', '.#######.', '#########'],
  king:   ['....#....', '...###...', '....#....', '.#.###.#.', '.#######.', '..#+#+#..', '..#####..', '.#######.', '#########'],
  queen:  ['#...#...#', '##.###.##', '#########', '.#######.', '..#+++#..', '...###...', '..#####..', '.#######.', '.........'],
  bishop: ['....#....', '...###...', '..##+#...', '..#+###..', '...###...', '...###...', '..#####..', '.#######.', '.........'],
  bolt:   ['.......##', '......###', '.....###.', '....###..', '...##....', '..+......', '.+.......', '+........', '.........'],
  knight: ['...##....', '..####...', '.######..', '.###.###.', '..###....', '..####...', '.######..', '#########', '.........'],
};
export const CARDS = {
  'First Steps': [
    { icon: 'hop', label: 'Hop', text: 'Swipe the way you face to hop one square.' },
    { icon: 'swing', label: 'Swing', text: 'Swipe any other way to swing your sword and turn to face it. Start the swipe on the right half of the screen.' },
    { icon: 'danger', label: 'Danger', text: 'Red pips mark the squares an enemy can strike. Come at it from a square without one.' },
  ],
  'Double Step': [
    { icon: 'dash', label: 'Dash', text: 'A long swipe the way you face dashes two squares, even through enemies.' },
    { icon: 'stamina', label: 'Stamina', text: 'Each dash costs one. Kills refill it. With none left, a dash is just a hop.' },
  ],
  'Turn the Blade': [
    { icon: 'parry', label: 'Parry', text: 'Start a swipe on the left half to block that way instead of swinging. You still turn to face it.' },
    { icon: 'arrow', label: 'Arrows', text: 'Parry toward an arrow to send it back twice as fast.' },
    { icon: 'stun', label: 'Stun', text: 'Parry a sword to stun its owner.' },
  ],
  'Combinations': [
    { icon: 'chain', label: 'Chain', text: 'Bend one swipe to chain moves. Facing up, swiping up then right hops, then swings right.' },
    { icon: 'queue', label: 'Plan ahead', text: 'Moves queue up, so you can plan two or three ahead.' },
  ],
  'The Gauntlet': [
    { icon: 'spikes', label: 'Spikes', text: 'Spikes rise on a beat: red, then blue. Watch them shimmer before they come up.' },
    { icon: 'box', label: 'Boxes', text: 'A sword cut breaks a cardboard box.' },
  ],
  'Islands': [
    { icon: 'pit', label: 'Pits', text: 'A dash carries you over one pit, if it lands on a square. A hop never will.' },
  ],
  "The Knight's Ride": [
    { icon: 'knight', label: 'Knight', text: 'The knight leaps in an L, over anything. Danger pips show where it can land and where its rider\'s spear reaches.' },
    { icon: 'stun', label: 'Rider', text: 'Two hits knock its rider off. Four bring it down.' },
  ],
  'The Long Diagonal': [
    { icon: 'bolt', label: 'Laser and embers', text: 'Two bishops, one on each colour. Each burns a whole diagonal, or throws three embers. Red marks show where.' },
    { icon: 'bishop', label: 'Mirage dash', text: 'They rush along a diagonal and cut every square on the way. Hit one and it dashes at once.' },
  ],
  'Boiling Point': [
    { icon: 'rook', label: 'Rook', text: 'It slides twice in a row, spilling hot oil. If it sees you down a row or column, it charges through you.' },
    { icon: 'oil', label: 'Oil', text: 'It burns, then turns slick and slows your hops. Hit the rook and oil erupts all round it. Oil and rook hurt enemies too.' },
  ],
  "Queen's Riposte": [
    { icon: 'queen', label: 'Queen', text: 'She sees along every row, column and diagonal until a piece blocks it. Come within a square of her sight and she flies past you, then swings.' },
    { icon: 'parry', label: 'Riposte', text: 'Parry her swing to stun her, then hit back while she recovers. She gets faster as she weakens.' },
  ],
  'Long Live the King': [
    { icon: 'king', label: 'King', text: 'He sleeps until you strike him. Every hit throws you to the edge of the board and calls up something worse. Six bring him down.' },
    { icon: 'danger', label: 'Fists', text: 'Stand beside him too long and his fists sweep all eight squares round him.' },
  ],
  'Still Waters': [
    { icon: 'danger', label: 'Soldiers', text: 'Cloaked figures wait in the marsh. Come within two squares and they throw off their cloaks.' },
    { icon: 'pit', label: 'Ponds', text: 'A dash carries you over one square of water. Bullets fly over it, but bombs do not roll across.' },
    { icon: 'hop', label: 'Mud', text: 'It drags at every hop out of it, yours and theirs. A dash is as quick as ever.' },
  ],
};
export function iconSVG(name, ink, accent, s = 4) {
  const B = ICONS[name]; let r = '';
  B.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') r += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}" fill="${c === '#' ? ink : accent}"/>`; }));
  return `<svg width="${9 * s}" height="${9 * s}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
}
