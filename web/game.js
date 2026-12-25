// Endless Board: the pawn from scenes/hop.js, carrying an ivory sword, on a chessboard that never ends.
// Dark pawns drop in from every side and hop forward; a sword hit cuts them in two along the blade's path.
// Rendered by ink-studio's WebGL renderer; the player's pawn and sword are re-shaded live as they turn.
import { createRenderer } from './ink/src/webgl/renderer.mjs';
import { cameraImpulses } from './ink/src/webgl/camera-impulses.mjs';
import { createSandboxPanel } from './sandbox.js';
import { graphOwner } from './ink/src/webgl/render-graph.mjs';   // the renderer's per-pixel ownership hook (for the halo)
import { createSplatInstances } from './ink/src/webgl/instances.mjs';
import * as ART from './level-art.js';   // level art from the art thread: frames, table, props, enemies, goal
import * as FX from './fx-art.js';   // juice effects (art thread): swing arc, dash dust, parry burst
import { markSVG } from './combo-mark.js';   // the combo annotation mark (art thread, Wedge)
import * as BOSS from './boss-art.js';   // the knight boss and the poker chip (art thread)
import * as BISHOP from './bishop-art.js';   // the bishop boss
import * as KINGART from './king-art.js';   // the king boss
import * as NAPO from './napoleonic-art.js';   // the napoleonics (art thread)
import * as MARSH from './marsh-art.js';   // marsh levels: their squares, ponds, bank and background (art thread)
import { CARDS, iconSVG } from './intro-cards.js';
import { BESTIARY } from './bestiary.js';
import { badgeIcon, pipSVG } from './badge-art.js';   // the intro cards' tips and pixel icons (art thread)
import * as MOB from './mob-art.js';   // the new mobs' sculpts (art thread): spear, checker, the armored pawn's tower shield
import { createHaloPass } from './halo-pass.js';   // the art thread's screen-space halo (outline style D)

const K = KIT;
const params = new URLSearchParams(location.search);
// hop.js palette (0 bg, 1-5 ivory, 6-8 dark squares, 9-11 light squares) plus 12-16 ebony for the enemy pawns
const PALETTE = [0x0b0d14, 0x3a2f2a, 0x7a634f, 0xb89c7c, 0xe2cfae, 0xfff4dc,
  0x4a3b30, 0x56463a, 0x625244, 0x7a6651, 0x86725c, 0x927e67,   // 6–8 walnut and 9–11 maple squares (value-compressed, 2026-11-28)
  0x120d0e, 0x241a1a, 0x3b2c29, 0x5a4540, 0x7e655b,
  0x6e2622, 0xa8443a,     // 17–18: danger-square marks
  0xc9a227, 0xf2dc6b,     // 19–20: stun orbs
  ...ART.LEVEL_PALETTE,   // 21–47: level art (walnut, maple, oak, prop reds / greens / blues, iron)
  0xa4aab6, 0xd2d8e2,     // 48–49: light steel greys (the steel pawn's highlight)
  ...MARSH.MARSH_PALETTE];   // 50–57: the marsh
const STEEL_RAMP = [34, 37, 38, 39, 48, 49, 5];   // the steel pawn: blued steel with a polished highlight (art thread, Jordan picked C, 2026-11-30)
const SQ = 1.3;          // square size, as in hop.js
let HOP = 0.6;       // seconds per player hop (was 1.0, as in hop.js; same curve, just quicker)
let ENEMY_HOP = 1.0; // seconds per enemy hop (unchanged)
let SWING = 0.7;   // seconds per swing
// Dash and shield. Every value marked PLACEHOLDER is a stand-in until the design decides it.
let DASH = 0.45;    // seconds per dash
let DASH_SQUARES = 2;            // a dash covers two squares, like a pawn's opening move
// A hop or dash may never land on an enemy's square (or one an enemy is hopping into); the move is refused.
// A dash passes through an enemy on its first square.
let STAMINA = 3;         // stamina units; a dash costs one, and with none a dash is a plain hop
let STAMINA_REFILL = 8;   // seconds to refill one unit; a kill also refills one
let DANGER_MARKS = true;   // marks on each enemy's threatened squares
let PARRY_BASE = 0.7;   // seconds per parry, before the extra hold
let PARRY_HOLD = 0.25;    // extra seconds the shield stays up in the braced hold (was 0; ?hold=0 restores)
let PARRY = PARRY_BASE + PARRY_HOLD;   // whole parry; the shield is up from 0.1 s to 0.42 s + PARRY_HOLD
const PARRY_TURNS = true;          // a parry turns the pawn a quarter turn toward its side, like a swing
// Cancels: a swing or parry can be cancelled into another swing or parry outside its active frames (u ranges below).
// The new move starts partway in, at the wind-up frame nearest the current pose, and cross-fades from it.
const ACTIVE = { swing: [0.25, 0.55], parry: [0.15 * PARRY_BASE / PARRY, (0.6 * PARRY_BASE + PARRY_HOLD) / PARRY] };   // the slash; the shield up (bash and hold)
let BLEND = 0.15;           // seconds of cross-fade into a cancelling move
// PLACEHOLDER: a cancelled move's quarter turn still counts, so swing left into parry right ends facing the same way,
// and left into left turns 180°.
let STUN = 1.5;              // (Jordan, 2026-11-30; was 1.0) seconds an enemy is stunned after its blade meets an active parry
const PASSIVE_BLOCK = false;   // PLACEHOLDER: the resting shield does not block; only a parry does
const SHIELD_REST = { sweep: 0, y: 0.62, r: 0.44 };     // at rest: directly in front of the pawn, over the sword
const SHIELD_GUARD = { y: 0.74, r: 0.52 };               // raised and pushed out during a parry
const SHIELD_TUCK = { sweep: 1.7, y: 0.5, r: 0.34 };     // out of the blade's way during a swing (sweep is x side)
const SHIELD_BAKE = [-24, 0.6, 40];                      // baked away from the pawn so it picks up no baked shadow
const SHIELD_SCALE = 1.5;                // shield size: 1.5× the original heater (2026-11-28), drawn and for contact
const SHIELD_R = [0.2 * SHIELD_SCALE, 0.24 * SHIELD_SCALE, 0.032];   // shield ellipsoid radii for contact (faces -z when baked)
// Enemy attacks and health. PLACEHOLDER values wait on design.
let PLAYER_HP = 3;          // PLACEHOLDER: hit points
let ENEMY_WINDUP = 0.5; // PLACEHOLDER: an enemy's wind-up, the tell (the player's is 0.175 s)
const ENEMY_SWING_SIDE = 1; // an enemy swings toward the side the player is on; straight ahead it swings left (+1, PLACEHOLDER; ?eside=-1 flips it)
let ENEMY_SWING_REST = 0.8;            // PLACEHOLDER: an enemy waits this long after a swing before it may swing again
const ENEMIES_TURN = false;              // PLACEHOLDER: enemies never turn; they travel and swing along one line
const ENEMY_FRIENDLY_FIRE = false;       // PLACEHOLDER: enemy blades pass through other enemies
const TRADE_HITS = 'both';               // PLACEHOLDER: when both blades land in the same swing, both hits count
let INVULN = 1.0;       // PLACEHOLDER: seconds of invulnerability after the player is hit
// A dash is invincible for its whole length (crouch, skim and skid): an enemy's blade or an arrow passes through.
const dashing = tm => state.act?.kind === 'dash' && tm >= state.act.t0 && tm <= state.act.t0 + DASH
  || !!state.knock?.safe && tm >= state.knock.t0 && tm <= state.knock.t0 + state.knock.dur;   // or thrown by the king's pulse
const BLADE_R = 0.05;                    // blade half-thickness for contact tests
const CHAIN_AT = 0.9;    // a held key starts the next hop once the landing has mostly settled
// Art pixels per world unit. The art grid's height follows the zoom so squares keep the same pixel size: below about
// 20 the renderer drops splats and the board breaks up. ?art= sets the grid height directly.
const ART_DENSITY = 24;
const HAND = [0.1, 0.55, -0.32];   // sword grip at rest: in front of the pawn (pawn faces -z), blade straight up
const BLADE = [0.14, 1.36];      // blade runs from just above the grip to the tip, along the sword's local +y
// ---------- levels ----------
// Levels are data. `grid` is the board as rows of text, '#' a square and anything else none; row 0 is the far edge.
// Squares are [x, z]: x is the column (files a, b, ...), z the row (ranks count up from the near edge). Directions
// are board steps; [0, -1] faces the far edge. Each enemy has a type ('pawn', 'archer' or 'brute'), a square and a
// facing; `still` ones never walk (they only turn to swing or shoot), and `after: n` ones drop in once n enemies are
// down. The goal square is ringed by fire until `kills` enemies are down; stepping onto it then wins the level.
const UP = [0, -1], DOWN = [0, 1], LEFT = [-1, 0], RIGHT = [1, 0];
const LEVELS = [
  { name: 'First Steps', frame: 'cells',
    grid: ['#########', '#########', '#########', '###', '###', '###', '###'],   // an L: 7 up, then 6 right
    start: { sq: [1, 6], dir: UP },
    enemies: [
      { type: 'pawn', sq: [0, 4], dir: RIGHT },               // walks across the corridor: easy to flank
      { type: 'pawn', sq: [4, 1], dir: RIGHT, still: true },  // faces away: come at it from behind
      { type: 'pawn', sq: [7, 2], dir: LEFT, still: true }    // faces the way you come: take it from the side
    ],
    goal: { sq: [8, 1], kills: 2 },
    intro: ['Swipe toward a square to hop. Swipe sideways on the right half to swing, which also turns you.',
      'Enemies only see the three squares in front of them.'] },
  { name: 'Double Step', frame: 'cells',
    grid: Array(9).fill('#####'),
    start: { sq: [2, 8], dir: UP },
    enemies: [0, 1, 2, 3, 4].map(x => ({ type: x === 1 || x === 3 ? 'armored' : 'pawn', sq: [x, 4], dir: DOWN, still: true })),   // a wall, shoulder to shoulder (two armored, 2026-11-30)
    goal: { sq: [2, 0], kills: 3 },
    intro: ['Long swipe toward your facing to dash two squares, even through enemies.',
      'Dashing costs stamina, and kills refill it.'] },
  { name: 'Turn the Blade', frame: 'cells',
    grid: Array.from({ length: 12 }, (_, z) => z === 5 || z === 6 ? '############' : '.....##'),   // a plus, arms 2 wide
    start: { sq: [5, 5], dir: UP },
    enemies: [
      { type: 'archer', sq: [5, 0], dir: DOWN, still: true },    // end of the up arm, aiming down it
      { type: 'archer', sq: [11, 5], dir: LEFT, still: true },   // end of the right arm, aiming along it
      { type: 'pawn', sq: [0, 6], dir: RIGHT, after: 2 }         // walks in from the left once both archers are down
    ],
    goal: { sq: [5, 11], kills: 3 },
    intro: ['Swipe sideways on the left half to parry. Parry toward an arrow to send it back twice as fast.',
      'Parry a sword to stun its owner.'] },
  { name: 'The Arena', frame: 'chess',
    grid: Array(12).fill('############'),
    start: { sq: [5, 11], dir: UP },
    enemies: [
      { type: 'pawn', sq: [1, 2], dir: RIGHT },
      { type: 'pawn', sq: [10, 3], dir: LEFT },
      { type: 'armored', sq: [3, 5], dir: DOWN },
      { type: 'armored', sq: [8, 1], dir: DOWN },
      { type: 'pawn', sq: [6, 7], dir: UP },
      { type: 'pawn', sq: [10, 8], dir: UP },
      { type: 'pawn', sq: [1, 9], dir: RIGHT },
      { type: 'spear', sq: [0, 6], dir: RIGHT },
      ...[[1, 0], [3, 0], [8, 0], [10, 0]].map(sq => ({ type: 'checker', sq, dir: DOWN })),
      { type: 'checker', sq: [11, 5], dir: LEFT },
      { type: 'checker', sq: [0, 7], dir: RIGHT },
      { type: 'brute', sq: [5, 2], dir: DOWN, after: 10 }       // the pawn brute drops in once the rest are down
    ],
    goal: { sq: [6, 0], kills: 11 } }
];
// Levels 5–9 come from the design thread's map sketches (design/level-elements-and-layouts.md), one character a square:
// . floor, # wall, = half wall, x cardboard box, o pit, ^ / v spikes on the A (red) / B (blue) beat, G goal, @ the player (facing up),
// u d l r a pawn facing that way, U D L R an archer (A: facing down), B the brute (facing down). Archers and the brute
// guard (never move); pawns march (walk on, turning round at a wall, box, pit or edge) unless listed in `guard`.
const FACING = { u: UP, d: DOWN, l: LEFT, r: RIGHT };
function fromMap(name, map, kills, { guard = [], intro } = {}) {
  const L = { name, frame: 'cells', grid: [], walls: [], halfWalls: [], boxes: [], spikes: [], pits: [], enemies: [], intro };
  map.forEach((row, z) => {
    let g = '';
    [...row].forEach((c, x) => {
      g += c === 'o' ? '.' : '#';
      if (c === 'o') L.pits.push([x, z]);
      else if (c === ',') (L.mud ??= []).push([x, z]);   // marsh: a square that slows a hop off it
      else if (c === '#') L.walls.push([x, z]);
      else if (c === '=') { L.walls.push([x, z]); L.halfWalls.push([x, z]); }   // a half wall: lower, so it hides less; PLACEHOLDER: it blocks like a wall
      else if (c === 'x') L.boxes.push([x, z]);
      else if (c === '^' || c === 'v') L.spikes.push({ sq: [x, z], group: c === '^' ? 'A' : 'B' });
      else if (c === 'G') L.goal = { sq: [x, z], kills };
      else if (c === '@') L.start = { sq: [x, z], dir: UP };
      else if ('udlr'.includes(c)) L.enemies.push({ type: 'pawn', sq: [x, z], dir: FACING[c], still: guard.some(q => q[0] === x && q[1] === z) });
      else if ('UDLRA'.includes(c)) L.enemies.push({ type: 'archer', sq: [x, z], dir: FACING[c === 'A' ? 'd' : c.toLowerCase()], still: true });
      else if (c === 'B') L.enemies.push({ type: 'brute', sq: [x, z], dir: DOWN, still: true });
      else if (c === 'K') L.enemies.push({ type: 'armored', sq: [x, z], dir: DOWN, still: true });   // armored pawn, guarding, facing down
      else if (c === 'N') L.enemies.push({ type: 'knight', sq: [x, z], dir: DOWN, still: true });    // the knight boss, facing down
      else if (c === 'I') L.enemies.push({ type: 'bishop', sq: [x, z], dir: DOWN, still: true });    // the bishop boss
      else if (c === 'T') L.enemies.push({ type: 'rook', sq: [x, z], dir: DOWN, still: true });      // the rook boss (a tower: R is an archer)
      else if (c === 'Q') L.enemies.push({ type: 'queen', sq: [x, z], dir: DOWN, still: true });     // the queen boss
      else if ('123'.includes(c)) L.enemies.push({ type: ['ranger', 'engineer', 'quartermaster'][c - 1], sq: [x, z], dir: DOWN, still: true });   // a napoleonic, waiting in its cloak
      else if (c === 'M') { L.enemies.push({ type: 'king', sq: [x, z], dir: DOWN, still: true }); }   // the king boss (a monarch: K is armored)
    });
    L.grid.push(g);
  });
  return L;
}
const courtyard = Array.from({ length: 9 }, (_, z) => z === 0 ? '....G....' : z === 8 ? '..u.@.u..'
  : '.' + Array.from({ length: 7 }, (_, k) => z === 4 && k + 1 === 4 ? 'B' : Math.abs(k + 1 - 4) + Math.abs(z - 4) === 1 ? '.' : (k + 1 + z) % 2 ? 'v' : '^').join('') + '.');
// (the four squares beside the brute are plain floor: Jordan, 2026-11-30)
LEVELS.push(
  fromMap('The Gauntlet', ['#.G.#', '#...#', '#.D.#', '#x.x#', '#.d.#', '#^^^#', '#...#', '#.r.#', '#vvv#', '#...#', '#x.x#', '#...#', '#^^^#', '#.@.#'], 2,
    { intro: ['Spikes rise on a beat: red, then blue. Watch them shimmer before they come up.', 'A sword cut breaks a cardboard box.'] }),
  // Crate Rooms' row 7 as sketched ('###x###.###') put its box and door against walls, which cut the bottom rooms off
  // from the rest; it now lines up with row 3: a box into the left room, a door into the middle one
  fromMap('Crate Rooms', ['r..#..D#..G', '...x...#...', '...#...x...', '=x=#=.=#=x=', '..d#...#.l.', '...x.u.x...', '...#...#...', '=x=#=.=#===', '...#...#...', '.@.x...x.L.', '...#...#...'], 4),
  fromMap('Islands', ['...o...o..G.', '.R.o.d.o....', '...o...o....', '...o...o.L..', '.@.o.l.o....', '...o...o....'], 3,
    { intro: ['A dash carries you over one pit, if it lands on a square. A hop never will.'] }),
  fromMap('Spike Courtyard', courtyard, 3),
  fromMap('The Keep', ['.............', '.ooooooooooo.', '.o#########o.', '.o#...G...#o.', '.o#.A.D.A.#o.', '.o#...B...#o.', '.o#.......#o.', '.o####x####o.', '.ooooo^ooooo.', '.....r.......', '.d.........l.', '.............', '......@......'], 4)
);
// The Sandbox: an open 14×14 board with no goal and no kill count, for tuning with the sandbox panel. Enemies come
// from its spawn buttons (pool: the most of each type it can field at once: 9 of each, 3 brutes, Jordan 2026-11-30); dying respawns the player in place.
// The first chess-piece boss (design thread, 2026-11-30; design/knight-boss.md): an open 10×10 board, the knight on the
// far edge; 2 kills, the knight and its unseated rider
const KNIGHT_ON = true;   // the knight boss: its level and Sandbox spawn button (off while the rider got its spear, 2026-11-30)
if (KNIGHT_ON) LEVELS.push(fromMap("The Knight's Ride", Array.from({ length: 10 }, (_, z) => z === 0 ? '....GN....' : z === 9 ? '.....@....' : '..........'), 2,
  { intro: ['The knight leaps in an L, over anything. Its 8 squares light up before it goes; stay off its path.', 'Two hits knock its rider off. Four bring it down.'] }));
// The bishop boss's demo stage (Jordan, 2026-12-24): the same open 10×10 board and nothing else on it but two
// bishops (Jordan: one was too easy), one on each colour of square, as in chess. PLACEHOLDER: its name and layout
LEVELS.push(fromMap('The Long Diagonal', Array.from({ length: 10 }, (_, z) => z === 0 ? '.....G....' : z === 2 ? '...I..I...' : z === 9 ? '.....@....' : '..........'), 2,
  { intro: ['Two bishops, one on each colour. They fire a laser down a diagonal, or three embers at once, and dash, cutting every square on the way.', 'Hit one and it dashes at once. Three hits bring it down.'] }));
// The rook boss's demo stage (Jordan, 2026-12-24), the same open board with four marching pawns for the rook to run down and
// the oil to burn. PLACEHOLDER: its name and layout
LEVELS.push(fromMap('Boiling Point', Array.from({ length: 10 }, (_, z) => z === 0 ? '.....G....' : z === 2 ? '...T......' : z === 3 ? 'r.........' : z === 4 ? '........d.' : z === 5 ? '.d........' : z === 6 ? '.........l' : z === 9 ? '.....@....' : '..........'), 5,
  { intro: ['The rook slides twice in a row, in straight lines, spilling burning oil. If it sees you down a row or column, it charges through you.', 'Hit it and oil erupts all round it. Five hits bring it down.'] }));
// The queen boss's demo stage (Jordan, 2026-12-24): two guards block two of its sightlines, and the start is out of its sight.
// PLACEHOLDER: its name and layout
LEVELS.push(fromMap("Queen's Riposte", ['.....G....', '..........', '...Q......', '..........', '..........', '......d...', '...d......', '..........', '..........', '......@...'], 3,
  { guard: [[6, 5], [3, 6]], intro: ['The queen sees along every row, column and diagonal until a piece blocks it. Come within a square of her sight and she flies past you, then swings.', 'Parry the swing for a long opening. Eight hits bring her down.'] }));
// The king boss's demo stage (Jordan, 2026-12-25): the king alone in the middle of an open 11x11 board, so his pulse throws you as far
// whichever side you hit him from. `summons`: the pieces baked for him to call up. The goal opens when he falls, however many
// of his minions are cut down. PLACEHOLDER: its name and layout
LEVELS.push(Object.assign(fromMap('Long Live the King', Array.from({ length: 11 }, (_, z) => z === 0 ? '.....G.....' : z === 5 ? '.....M.....' : z === 10 ? '.....@.....' : '...........'), 1,
  { intro: ['The king sleeps on his throne until you strike him. Every hit throws you back to the edge of the board, and calls up worse.', 'Stand beside him too long and his fists sweep all eight squares round him.'] }),
  { wide: 1.6,   // PLACEHOLDER: the view, this many times the usual one: from the edge he throws you to, he would be off the screen
    summons: { pawn: 8, spear: 2, checker: 2, armored: 2, captain: 1, knight: 2, bishop: 2, rook: 2 } }));   // (pawns: 4 of his trickle and 4 in the row; his knights have no riders)
// The napoleonics' demo stage (Jordan, 2026-12-25): a marsh. Its ponds are pits in all but looks ("ponds should work similar to the void
// holes we already have"): no one stands on one, a dash carries over one square of it, and shots fly over. Each soldier waits in its
// cloak over three squares from the start, so they wake a few at a time. PLACEHOLDER: its name and layout
LEVELS.push(Object.assign(fromMap('Still Waters', [
  '.....G......',
  '..3.....,oo.',
  '.....o,.,ooo',
  '.oo,.oo,.,o.',
  '.ooo,.,.2...',
  '.,o,..1.....',
  '......,oo,.3',
  '.2.,o,,ooo,.',
  '..,ooo,.,o,.',
  '..,oo,...,..',
  '...,,....1..',
  '.....@......'], 6,
  { intro: ['Cloaked figures wait in the marsh. Come within two squares and they throw off their cloaks.', 'A dash carries you over one square of water. Bullets fly over it, but bombs do not roll across.', 'Mud drags at every hop out of it, yours and theirs. A dash is as quick as ever.'] }),
  { marsh: true }));
LEVELS.push(Object.assign(fromMap('Sandbox', Array.from({ length: 14 }, (_, z) => z === 12 ? '......@.......' : '..............'), 0),
  { goal: { sq: [-99, -99], kills: 0 }, sandbox: true, pool: { pawn: 9, archer: 9, brute: 3, spear: 9, checker: 9, armored: 9, knight: KNIGHT_ON ? 1 : 0, bishop: 1, rook: 1, queen: 1, king: 1, captain: 3, ranger: 3, engineer: 2, quartermaster: 2,
    steel: { pawn: 4, archer: 3, brute: 1, spear: 4, checker: 3, armored: 3, knight: KNIGHT_ON ? 1 : 0, bishop: 1, rook: 1, queen: 1, king: 1, captain: 2, ranger: 1, engineer: 1, quartermaster: 1 } } }));
// The new mobs in the levels (design thread, 2026-11-30; design/level-layouts): a pawn swapped for another type, extra
// mobs [x, z, type, facing] (spears and checkers march; a swapped pawn keeps its guard or march), and the new kill count
function recast(name, { swap = [], extra = [], kills }) {
  const L = LEVELS.find(L => L.name === name);
  for (const [x, z, type, f] of swap) { const e = L.enemies.find(e => e.sq[0] === x && e.sq[1] === z); Object.assign(e, { type, ...(f ? { dir: FACING[f] } : {}) }); }
  for (const [x, z, type, f] of extra) L.enemies.push({ type, sq: [x, z], dir: FACING[f], still: false });
  if (kills) L.goal.kills = kills;
}
// Combinations (design thread, 2026-11-30; design/combinations-and-chips.md): a tutorial for chained moves, level 4,
// after Turn the Blade. Station 1: hop up beside a pawn facing left and swing into its blind side; 2: hop, dash through
// the armored pawn in the gap and turn round with two swings; 3: parry the pawn in the one-wide corridor, then cut.
LEVELS.splice(LEVELS.findIndex(L => L.name === 'Turn the Blade') + 1, 0, fromMap('Combinations',
  ['###G###', '###.###', '###d###', '###.###', '###.###', '##...##', '###K###', '###.###', '.......', '.l.....', '.......', '..@....'], 3,
  { guard: [[3, 2], [1, 9]], intro: ['Chain moves in one swipe: up then right hops, then swings right.', 'Moves queue up, so you can plan two or three ahead.'] }));
recast('The Gauntlet', { swap: [[2, 4, 'spear', 'd']] });
recast('Crate Rooms', { swap: [[5, 5, 'armored', 'u']], extra: [[8, 8, 'checker', 'l'], [10, 8, 'checker', 'l'], [10, 10, 'checker', 'l']], kills: 5 });
recast('Islands', { extra: [[4, 0, 'checker', 'd'], [6, 5, 'checker', 'u'], [8, 5, 'checker', 'u'], [11, 2, 'checker', 'l']], kills: 4 });
recast('Spike Courtyard', { extra: [[0, 2, 'spear', 'r'], [8, 6, 'spear', 'l'], [0, 0, 'checker', 'd'], [2, 0, 'checker', 'd'], [6, 0, 'checker', 'd'], [8, 0, 'checker', 'd']], kills: 5 });
if (KNIGHT_ON) recast("The Knight's Ride", { extra: [[0, 2, 'spear', 'r'], [9, 3, 'spear', 'l'], [0, 5, 'spear', 'r'], [9, 6, 'spear', 'l'], [2, 0, 'spear', 'd'], [7, 0, 'spear', 'd']] });   // a bunch of spear pawns (Jordan, 2026-11-30); the goal still only needs the knight
recast('The Keep', { swap: [[5, 9, 'spear', 'r']], extra: [[4, 6, 'armored', 'd'], [8, 6, 'armored', 'd']], kills: 6 });
const keysOf = list => new Set(list.map(q => (q.sq ?? q).join(',')));
for (const L of LEVELS) {
  L.walls ??= []; L.boxes ??= []; L.spikes ??= []; L.pits ??= [];
  L.wallSet = keysOf(L.walls); L.pitSet = keysOf(L.pits);
  if (L.mud) L.marshSet = keysOf(L.mud);   // marsh squares: wet ground on parts of the ponds' banks (all of it would leave no dry way between them)
  L.cells = ART.cellsFrom(L.grid);
  L.has = new Set(L.cells.map(([x, z]) => x + ',' + z));
  L.w = Math.max(...L.grid.map(r => r.length)); L.h = L.grid.length;
}
// One level per page load (Jordan, 2026-11-30): the world bakes only the pieces this level uses, and changing level
// reloads the page behind the loading screen. BOOT is the level this load is for (kept in sessionStorage across the
// reload); with none, the level select opens over the first level. The node sims set PAWN_ALL_LEVELS to bake for all.
const BOOT_KEY = 'pawngame.level';
const BOOT = (() => { try { const k = Number(sessionStorage.getItem(BOOT_KEY)); return Number.isInteger(k) && k >= 0 && k < LEVELS.length && sessionStorage.getItem(BOOT_KEY) !== null ? k : null; } catch { return null; } })();
// Difficulty tiers (design thread, 2026-11-30): a level with `hard` has a Hard tier, the same layout with its mobs
// swapped for tougher variants (hard maps a type to its variant). The tier rides along with the level across the reload.
const TIER_KEY = 'pawngame.tier', HARD_CHIPS = 1.5;   // (P) Hard pays 1.5× the chips
// Every level with enemies has one (Jordan, 2026-11-30). For now each is its Normal layout with every enemy steel, a
// baseline: a level gets a layout of its own by setting `hardEnemies` (a list like `enemies`, with `steel: true` where wanted).
for (const L of LEVELS) if (!L.sandbox && L.enemies.length) L.hard = true;
const hardEnemies = L => L.hardEnemies ?? L.enemies.map(e => ({ ...e, steel: true }));
const TIER = (() => { try { return BOOT !== null && LEVELS[BOOT].hard && sessionStorage.getItem(TIER_KEY) === 'hard' ? 'hard' : 'normal'; } catch { return 'normal'; } })();
if (TIER === 'hard') LEVELS[BOOT].enemies = hardEnemies(LEVELS[BOOT]);
const BAKED = globalThis.PAWN_ALL_LEVELS ? LEVELS : [LEVELS[BOOT ?? 0]];   // the levels this load's pieces are sized for
let levelIndex = BOOT ?? 0;
let LV = LEVELS[levelIndex];
const EMPTY = false;   // tests (the node sims): an empty board, no enemies
// The enemy pool: enough of each type for the level (the Sandbox: its spawn pool); pawns first, then archers, then the brute
const TYPES = ['pawn', 'archer', 'brute', 'spear', 'checker', 'armored', 'knight', 'bishop', 'rook', 'queen', 'king', 'captain', 'ranger', 'engineer', 'quartermaster'];
// (a knight's rider becomes a spear pawn once it is knocked off, so each knight brings one, steel with a steel knight).
// Steel variants get slots of their own, baked in the steel ramp: POOL_STEEL[i] says which.
const slotsFor = (L, type, steel) => L.pool ? (steel ? L.pool.steel?.[type] : L.pool[type]) ?? 0
  : L.enemies.filter(e => !!e.steel === steel && (e.type === type || type === 'spear' && e.type === 'knight')).length
    + (L.summons?.[type] && L.enemies.some(e => e.type === 'king' && !!e.steel === steel) ? L.summons[type] : 0);   // what a king may call up, steel for a steel king
const fields = type => L => L.pool || L.summons?.[type] || L.enemies.some(e => e.type === type);   // levels a type can turn up in
const SLOTS = TYPES.flatMap(type => [false, true].flatMap(steel => Array(Math.max(0, ...BAKED.map(L => slotsFor(L, type, steel)))).fill([type, steel])));
const POOL = SLOTS.map(s => s[0]), POOL_STEEL = SLOTS.map(s => s[1]);
const ENEMIES = POOL.length;
const inBoard = (x, z) => LV.has.has(x + ',' + z);
const isGoal = (x, z) => x === LV.goal.sq[0] && z === LV.goal.sq[1];
const kingLevel = L => !!L.enemies?.some(e => e.type === 'king');
const goalLit = () => kingLevel(LV) ? !state.kingDown : state.taken < LV.goal.kills;
// Solid squares: walls, and cardboard boxes until a sword cut breaks them. They stop the player, enemies and arrows.
const boxAt = (x, z) => state.boxes?.find(b => !b.broken && b.sq[0] === x && b.sq[1] === z);
// A king's throne is as solid as a wall: nothing dashes, slides or shoots through it (PLACEHOLDER)
const solid = (x, z) => !!LV.wallSet?.has(x + ',' + z) || !!boxAt(x, z) || KINGS > 0 && kingAt(x, z);
const kingAt = (x, z) => enemies.some(e => e.type === 'king' && e.mode !== 'off' && e.mode !== 'dying' && e.sq[0] === x && e.sq[1] === z);
// Squares an enemy may walk onto: on the board (so never a pit), not solid, and never the goal
const walkable = (x, z) => inBoard(x, z) && !isGoal(x, z) && !solid(x, z);
// Spikes: groups A and B take turns on a beat (A up, a gap with both down, B up, a gap), each shimmering for a tell
// before it rises. Up spikes under the player deal 1 damage (with the usual i-frames); they don't touch enemies.
const SPIKE_UP = 1.0;     // PLACEHOLDER: seconds each group stays up
const SPIKE_GAP = 0.5;    // PLACEHOLDER: seconds both groups are down between turns (Jordan, 2026-11-29: a safe window)
const SPIKE_TELL = 0.4;    // PLACEHOLDER: seconds of shimmer before a group rises
const SPIKE_MOVE = 0.08;   // seconds to rise or sink
// A group's state now: lift 1 up to 0 down, shimmer during the tell, and up (deals damage). The beat counts from play start.
function spikeState(group, now) {
  const period = 2 * (SPIKE_UP + SPIKE_GAP), t = now - state.levelAt - (group === 'A' ? 0 : SPIKE_UP + SPIKE_GAP);
  const u = ((t % period) + period) % period;   // seconds since this group last rose
  if (u < SPIKE_UP) return { up: true, lift: Math.min(1, u / SPIKE_MOVE), shimmer: false };
  return { up: false, lift: Math.max(0, 1 - (u - SPIKE_UP) / SPIKE_MOVE), shimmer: u >= period - SPIKE_TELL };
}
// The level opens zoomed out on the whole board for this long (after its intro card, if any); input waits for it
const INTRO_ZOOM = 1.5;
const introActive = now => now < state.introUntil;
let ENEMY_TURN = 0.4;          // seconds for a pawn to turn round at the edge
let STUCK_TURN = 2;   // a pawn blocked by another this long turns round
// The knight boss (design thread, 2026-11-30, design/knight-boss.md; (P) = placeholder). A tell (its 8 chess-move squares
// light up), then a leap along an L to the free one nearest the player: 2 squares straight, curving into the 1-square
// side step, over anything in the way. The player on its path takes 1, is knocked aside and stunned. Mounted, the rider
// then swings at the squares on the knight's right (it can't reach past the horse's head: Jordan, 2026-11-30). The 2nd
// hit knocks the rider off (it becomes a marching pawn, its own kill); unseated, the knight tells and rests faster.
let KNIGHT_TELL = 0.8, KNIGHT_LEAP = 0.45, KNIGHT_REST = 0.84, KNIGHT_FAST = 0.75;   // (P) seconds; unseated it runs at 75% (Jordan, 2026-11-30: the rest between leaps 30% shorter, was 1.2)
const KNIGHT_HP = 6, KNIGHT_UNSEAT = 3, KNIGHT_STUN = 1, KNIGHT_DAMAGE = 2;   // (Jordan, 2026-11-30: the ram does 2; 6 hearts, 3 hits unseat the rider)
const RIDER_WIND = 0.68;   // the rider's wind-up against a pawn's (Jordan, 2026-11-30: 15% off, then 20% off that)
const riderWindup = e => RIDER_WIND * ENEMY_WINDUP * tellK(e), riderSwingLength = e => riderWindup(e) + ENEMY_SLASH;   // (P) hits that unseat the rider; the path's stun
const KNIGHT_MOVES = [[1, -2], [-1, -2], [2, -1], [-2, -1], [2, 1], [-2, 1], [1, 2], [-1, 2]];
// The rider's spear (Jordan, 2026-11-30: the sword couldn't reach) sweeps one side, the side the player is on (straight
// ahead or behind: either). Its geometry decides what it hits (Jordan); these are the squares a pawn standing on them gets
// hit on (tools/sim-levels.js checks them against the sweep), in the knight's frame (x right, -z ahead) for side +1: the
// three beside it, plus the one two out level with it.
const RIDER_SQUARES = [[1, -1], [1, 0], [1, 1], [2, 0]];
const RIDER_PIVOT = [0, 1.02, 0.6];   // the rider's seat (boss-art KNIGHT.saddle)
const RIDER_GRIP = side => [side * 0.24, 1.44, 0.6];   // boss-art riderGrip: the spear turns about the vertical through it
// (Jordan, 2026-11-30: four squares, the three beside it and the one two out level with it. The art's spear reaches 2.25
// from the grip and sweeps to -0.62; shortened to 2.2 (drawn to match) and stopped at -0.45 it takes exactly those four,
// with the length anywhere from 2.16 to 2.24, which sim-levels checks)
let SPEAR_REACH = 2.2; const SPEAR_ART_REACH = 2.25, SPEAR_PITCH = 0.2, SPEAR_AIM = { rest: 0.3, front: 1.1, back: -0.45 };
const KNIGHT_TOP = 2.1, RIDER_FALL = 0.35;
// The bishop boss (Jordan, 2026-12-24): 3 HP. Its ranged attack, 1 damage, is one of two at random: a laser that burns a whole diagonal at
// once, or a knight fan of three embers: one down a diagonal, one a knight's step (2 and 1) to either side of it. The mirage dash: it picks a square along a diagonal and rushes there,
// leaving echoes and hitting every square on the way, 2 damage; it has a longer cooldown, and fires at once, with
// no tell, when the bishop takes a hit. Everything marked (P) is a placeholder with a Sandbox lever.
const BISHOP_HP = 3, BISHOP_BOLT_DAMAGE = 1, BISHOP_DASH_DAMAGE = 2;
let BISHOP_BOLT_TELL = 0.5, BISHOP_BOLT_SPEED = 10, BISHOP_REST = 1.2;   // (P) seconds; diagonal squares a second; seconds between attacks
let BISHOP_DASH_TELL = 0.6, BISHOP_DASH_SQ = 0.045, BISHOP_DASH_COOLDOWN = 6;   // (P) seconds; seconds per square; seconds from one dash to the next it chooses to make
let BISHOP_PATTERN = 0;   // 0 either attack at random, 1 the laser, 2 the spread
const BISHOP_TOP = 2.6, ECHO_LIFE = 0.75;   // its height; seconds an echo lasts
const BEAM_LIFE = 0.3, SPREAD_R = 0.196;   // PLACEHOLDER: seconds a laser burns; how near a shot passes a square's middle to hit there
const BISHOP_PIPS = 40;
const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const DIAG_MAX = POOL.includes('bishop') ? Math.max(...BAKED.filter(fields('bishop')).map(L => Math.min(L.w, L.h))) - 1 : 0;   // the longest diagonal baked for: its danger pips and afterimages
// The rook boss (Jordan, 2026-12-24): 5 HP, hot oil in its top. It moves in bursts of two: each a slide a random way in a
// straight line, a random distance, along the other axis from its last if it has room, spilling oil on its path; when it sees the player down a row or column it charges at and through them
// instead. A direct hit is 2 damage. Hit, it splatters oil on the 8 squares round it and lobs more, volcano-style, onto
// random squares within a radius. Oil burns for 2 s (1 HP for each second of contact), then is slick for 4 s (it slows
// moves), then sinks into the ground. (P) = placeholder with a Sandbox lever.
const ROOK_HP = 5, ROOK_DAMAGE = 2, ROOK_PAST = 2;   // PLACEHOLDER: a charge runs up to this many squares past the player
let ROOK_REST = 1.4, ROOK_TELL = 0.45, ROOK_SLIDE_SQ = 0.16, ROOK_CHARGE_SQ = 0.09;   // (P) seconds between moves; the tell; seconds per square, wandering and charging
let ROOK_BURST = 2, ROOK_GAP = 0.1;   // moves in a burst (Jordan); (P) seconds between them, before the next one's tell
let ROOK_LOBS = 6, ROOK_RADIUS = 4;   // (P) squares a hit lobs oil onto, and how far out
let OIL_BURN = 2, OIL_SLICK = 4, OIL_SLOW = 1.75;   // seconds (Jordan); (P) a hop off a slick square takes this many times as long
const OIL_FADE = 0.8, OIL_LOB = 0.8, OIL_LOB_H = 3.2, ROOK_TOP = 1.95, ROOK_ERUPT = 0.35;   // PLACEHOLDER: the sinking, a lob's flight and its height
const ROOK_DROPS = 14, DROP_LIFE = 0.46, DROP_EVERY = 0.036;   // drops of oil slopping off its top at once, at most; seconds each falls; seconds between them
const ROOKS = POOL.filter(t => t === 'rook').length;
const OIL_SLOTS = ROOKS ? 64 : 0, LOB_SLOTS = 12 * ROOKS;   // oil squares and lobs drawn at once, at most
const ROOK_MAX = ROOKS ? Math.max(...BAKED.filter(fields('rook')).map(L => Math.max(L.w, L.h))) - 1 : 0;   // its longest slide: its danger pips
// Steel variants (design thread, 2026-11-30; Jordan chose the steel pawn's rule for every enemy): +2 HP, waits between
// moves ×0.8, tells (wind-ups, draws, aims, leap tells) ×0.9 and double damage (P, the Sandbox's levers). A steel enemy
// that takes a cut and stands flinches, and its heart meter shows.
const STEEL_CHIPS = 2;
const STEEL = { hp: 2, move: 0.8, wind: 0.9, damage: 2 }, STEEL_HEARTS = 4, FLINCH = 0.25;   // extra hearts baked per steel slot (the HP lever's top)
// The queen boss (Jordan, 2026-12-24): 8 HP. She sees as a chess queen does, every way until a piece or wall blocks it, and
// those squares are always marked. She holds still until the player is within one square of a marked one; then she flies down that line
// to just past the player, swings her sword in a large arc at them (1 damage), pauses for a second and flies off a random way. She never
// goes over a piece. Faster from 4 HP; from 2 HP she flies past and swings twice before the pause. A parried swing's
// stun comes first and the whole pause after it, so neither eats the other. (P): a placeholder with a Sandbox lever.
const QUEEN_HP = 8, QUEEN_FAST_HP = 4, QUEEN_TWICE_HP = 2, QUEEN_TOP = 2.5, QUEEN_ARC = 2.6;   // the blade sweeps ±149° about the player's way, as the brute's hammer
let QUEEN_PAUSE = 1, QUEEN_TELL = 0.2, QUEEN_SQ = 0.09, QUEEN_WINDUP = 0.45, QUEEN_REST = 0.8, QUEEN_FAST = 0.65;   // the pause; then (P) the lean before she flies, seconds a square, the swing's tell, the rest after flying off, and her times from 4 HP
const QUEEN_TRAIL = 2.4;   // radians her blade's arc trails it, in the danger marks' red (PLACEHOLDER look)
const QUEEN_SLASH = 0.26, QUEEN_RECOVER = 0.2, QUEEN_HAND = [0.26, 0.8, -0.24], QUEEN_BLADE = 1.62;   // PLACEHOLDER
const QUEEN_MAX = POOL.includes('queen') ? Math.max(...BAKED.filter(L => L.pool || L.enemies.some(e => e.type === 'queen')).map(L => L.w + L.h - 2 + 2 * (Math.min(L.w, L.h) - 1))) : 0;   // the most squares she can see: her danger pips
// The king boss (Jordan, 2026-12-25): 5 HP, and he never leaves his throne. He sleeps until the first hit, which wakes him and costs him
// nothing. Every hit sets off a gravitational pulse that throws the player back to the edge of the board (no damage). Awake, he calls up
// pawn pieces that march at the player; each hit after the first also brings a wave: a row of four pawns with a captain in the middle,
// between him and the player; two knights without riders; two bishops; two rooks. The hit after those finishes him. With the player beside him he spins his fists round, through all eight squares.
// (P): a placeholder with a Sandbox lever.
const KING_HP = 5, KING_TOP = 2.95, KINGS = POOL.filter(t => t === 'king').length;
const KING_ROW = ['pawn', 'pawn', 'captain', 'pawn', 'pawn'];
const KING_WAVES = [[{ row: KING_ROW }], Array(2).fill({ type: 'knight', riderless: true }), Array(2).fill({ type: 'bishop' }), Array(2).fill({ type: 'rook' })];   // (Jordan) what the 2nd, 3rd, 4th and 5th hits bring
let KING_EVERY = 4, KING_CAP = 6;   // (P) seconds between the minions he calls up; how many of those may be out at once (the waves don't count)
const KING_MIX = { pawn: [0.5, 4], spear: [0.2, 2], checker: [0.15, 2], armored: [0.15, 2] };   // PLACEHOLDER: how often each is called, and the most of each out at once
let KING_SEAL = 0.9;   // (P) seconds a royal seal burns on a square before the minion rises from it
let KING_STEP = 0.8;   // (P) the longest a marching minion waits between steps, in seconds (a level's own pawns wait up to 2.8)
let KING_SEEK = true;   // (P) a minion that has drawn level with the player turns to march at them again (off: it only faces them as it rises)
let KING_TELL = 0.7, KING_REST = 1.5, KING_DAMAGE = 2;   // (P) the fists' tell; seconds between spins; damage (Jordan)
const KING_SPIN = 0.5, KING_FIST_R = 0.26, KING_FIST_Y = 0.75;   // PLACEHOLDER: seconds a spin takes: each fist goes right round
let KING_PUSH = 0.06;   // (P) seconds a square of being thrown; nothing can hurt the player on the way
let KING_LAST = true;   // (P) his minions fall with him
const RISE = 0.75, SEALS = KINGS ? 8 : 0, PULSE_N = 32, PULSE_LIFE = 0.7;   // seconds a minion takes to rise; seals burning at once; the pulse ring's pieces, and seconds it takes to cross the board
// The captain (Jordan, 2026-12-25): an elite pawn in a helm and breastplate. 2 HP, immune to any blow from its front 180 degrees, and it
// follows the player. (P): a placeholder with a Sandbox lever.
const CAPTAIN_HP = 2;
let CAPTAIN_STEP = 0.8;   // (P) seconds it waits between steps and turns
let CAPTAIN_WHEELS = true;   // (P) a blow that lands makes it turn on the player at once, as the brute does
// The napoleonics (Jordan, 2026-12-25). Each stands cloaked and dormant until the player comes within two squares, then throws off its cloak
// and fights. (P): a placeholder with a Sandbox lever; other values not in Jordan's words are placeholders too.
//  ranger: 1 HP. Dashes up to three squares in a straight line and swings a dagger in a small arc at the player, 1 damage
//  engineer: 2 HP. Wanders in random directions and rolls bombs at the player, up to two squares, straight or diagonally. A bomb goes off
//    after its timer over its own square and the eight round it: 1 damage to the player and to other enemies alike
//  quartermaster: 3 HP. A pistol down a straight line or diagonal, up to four squares, 1 damage, which can be parried; beside the player,
//    a saber in a wide arc, 2 damage
const NAPS = ['ranger', 'engineer', 'quartermaster'], isNap = type => NAPS.includes(type), NAP_HP = { ranger: 1, engineer: 2, quartermaster: 3 };
const NAP_WAKE = 2, RANGER_DASH = 3, BOMB_ROLLS = 2, PISTOL_RANGE = 4, SABER_DAMAGE = 2;   // (Jordan) squares, and the saber's damage
let NAP_REVEAL = 0.6;   // (P) seconds the reveal takes: it doesn't attack yet, and can be hit
let RANGER_TELL = 0.35, RANGER_SQ = 0.07, RANGER_WIND = 0.25, RANGER_REST = 1.2;   // (P) the crouch before a dash, seconds a square, the dagger's wind-up, the rest after
let ENGINEER_EVERY = 2.5, ENGINEER_TELL = 0.4, BOMB_FUSE = 2;   // (P) seconds between bombs, the tell before one; its timer from when it stops rolling (Jordan: 2 s to start)
let QM_TELL = 0.6, QM_SPEED = 12, QM_RELOAD = 1.8, QM_WIND = 0.5, QM_REST = 1;   // (P) aiming, the bullet's squares a second, reloading; the saber's wind-up and the rest after it
let NAP_STEP = 0.5;   // (P) seconds the engineer and quartermaster stand between steps
const BOMB_SQ = 0.22, BOOM = 0.3;   // seconds a bomb takes to roll a square; seconds the blast shows
const NAP_BIG = { ranger: 1.3, quartermaster: 1.5 };   // the art's blades drawn this much larger, so the saber reaches every square of its arc
const napTs = (len, k) => { const out = [], end = (len + 0.06) * k; for (let t = 0.1; t < end; t += 0.05) out.push(t); return [...out, end]; };
const DAGGER_TS = napTs(NAPO.NAPO_SIZE.dagger, NAP_BIG.ranger), SABER_TS = napTs(NAPO.NAPO_SIZE.saber, NAP_BIG.quartermaster);
const NAP_HOLD = [0.06, 0.55, -0.42];   // where the hand comes to in a swing
const NAP_BLADE = { ranger: { arc: 0.8, slash: 0.16, recover: 0.2, ts: DAGGER_TS, near: 1 }, quartermaster: { arc: 2.0, slash: 0.28, recover: 0.25, ts: SABER_TS, near: 9 } };   // the arc either side of its aim; near: it lunges till the player is this close
let BULLET_PARRY = 0.2;   // PLACEHOLDER: how near the shield a bullet must pass to be parried. It crosses the shield's sweep in 40 ms, so at an arrow's reach the timing would be all but exact
const NAP_GUN_REST = -1.1;   // the pistol's muzzle hangs down until he aims
const NAP_PIPS = { ranger: 1, engineer: 0, quartermaster: 8 };
const BOMB_SLOTS = 3 * POOL.filter(t => t === 'engineer').length, BULLET_SLOTS = 2 * POOL.filter(t => t === 'quartermaster').length;
const maxHpOf = type => isNap(type) ? NAP_HP[type] : type === 'captain' ? CAPTAIN_HP : type === 'king' ? KING_HP : type === 'queen' ? QUEEN_HP : type === 'brute' ? BRUTE_HP : type === 'knight' ? KNIGHT_HP : type === 'bishop' ? BISHOP_HP : type === 'rook' ? ROOK_HP : 1;
// A knight without a rider (Jordan, 2026-12-25), a piece of its own: just what is left once a knight's rider is knocked off, 3 HP, steel or not
const maxHp = e => e.def?.riderless ? KNIGHT_HP - KNIGHT_UNSEAT : maxHpOf(e.type) + (e.steel ? STEEL.hp : 0), hasRider = e => e.type === 'knight' && !e.def?.riderless;
const heartsOf = (type, steel) => maxHpOf(type) + (steel ? STEEL_HEARTS : 0);
const tellK = e => e?.steel ? STEEL.wind : 1, paceOf = e => e?.steel ? STEEL.move : 1, dmgK = e => e?.steel ? STEEL.damage : 1;
const windupOf = e => ENEMY_WINDUP * tellK(e);   // an enemy's swing wind-up
// The pawn brute: a bigger pawn with a warhammer, on one square. Its swing sweeps every square round it but the one
// straight behind.
const BRUTE_K = 1.35;                            // size against a pawn
let BRUTE_WINDUP = 0.8;        // the tell (a pawn's is 0.5 s)
const BRUTE_SLASH = 0.45, BRUTE_RECOVER = 0.6;
let BRUTE_SWING = BRUTE_WINDUP + BRUTE_SLASH + BRUTE_RECOVER;
const BRUTE_HP = 3;              // hit points (Jordan, 2026-11-29); every other enemy has 1
const BRUTE_DAMAGE = 2;          // PLACEHOLDER: hit points a hammer blow takes
const BRUTE_ARC = 2.6;                           // the hammer sweeps ±149° round from the front
const HAMMER = [0.3, 1.66];                      // contact runs along the handle up through the head
const HAMMER_R = 0.13;                           // the head's half-size, for contact
// The archer pawn: a pawn with a bow and no sword. It looks straight ahead only, draws when the player is within
// ARCHER_RANGE squares in its lane, and looses an arrow that flies until it hits something or leaves the board.
const ARCHER_RANGE = 4;            // PLACEHOLDER: squares
let ARCHER_DRAW = 0.6;            // PLACEHOLDER: the bow draw, its tell
let ARCHER_REST = 1.4;           // PLACEHOLDER: seconds between shots
// The new mobs (design/new-mobs-spear-checker-armored.md). PLACEHOLDER values are the design thread's guesses; the
// Sandbox has a lever for each (see applyTune).
let SPEAR_WINDUP = 0.5;      // PLACEHOLDER: the spear lowering, its tell
let SPEAR_SQ = 0.12;         // PLACEHOLDER: seconds per square of the charge
const SPEAR_RANGE = 3;       // squares of its lane it sees, and charges to the end of
const SPEAR_RECOVER = 0.35;  // the spear coming back up after a charge
let SPEAR_STUN = 0.5;        // the player's stun after a spear hit (Jordan)
const SPEAR_DAMAGE = 1;      // PLACEHOLDER
const SPEAR_HAND = [0.32, 0.55, 0.05];   // the spear's grip in the right hand (the pawn faces -z)
const SPEAR_TS = []; for (let t = 0.8; t <= MOB.SPEAR.len - MOB.SPEAR.grip + 1e-6; t += 0.1) SPEAR_TS.push(t);   // contact runs along the front of the shaft
let CHECKER_STEP = 1.1;      // PLACEHOLDER: seconds between diagonal steps (was 0.8; slower, Jordan 2026-11-30)
const CHECKER_HOP = 0.55;    // a step's hop (was 0.45)
let CHECKER_TELL = 0.45;     // PLACEHOLDER: before the jump (was 0.3; more warning, Jordan 2026-11-30)
let CHECKER_JUMP = 0.45;     // PLACEHOLDER: the jump over the player
let CHECKER_STUN = 0.25;     // the player's stun after a checker hit (Jordan)
const CHECKER_DAMAGE = 1;    // PLACEHOLDER
// Checkers float at sword height (Jordan, 2026-11-30; art spec base 0.47, raised to 0.6 so the sweep can't pass over
// one on the front diagonal or ahead, where the blade runs at ~0.77-0.94; sim-levels checks all three squares), so the plain sweep hits them; idle they bob and wobble like a settling coin, each in its own phase
const CHECKER_LEAP = 0.58;   // the jump's arc over its float height: at the top it meets the player's head (~1.3) (Jordan: lower; was 1.1)
const CHECKER_FLOAT = 0.6, CHECKER_BOB = [0.035, 1.6], CHECKER_WOBBLE = [0.07, 2.4], CHECKER_ARC = 0.25;
let ARMOR_ARC = 75;          // PLACEHOLDER (Jordan's pick from the Sandbox, 2026-11-30; was 60): degrees either side of the armored pawn's facing that its shield covers
let BRUTE_STUN = 0.5;        // the player's stun after a hammer hit (Jordan)
let ARROW_SPEED = 2;            // PLACEHOLDER: squares a second; a parried arrow flies twice as fast
const ARROW_Y = 0.62;                            // flight height: the bow's grip
const ARROWS = 6;                                // arrows in flight at once, at most
const ARROW_SLOTS = POOL.includes('archer') ? ARROWS : 0;   // arrow parts baked: none on a level without archers
const BOLT_SLOTS = 7 * POOL.filter(t => t === 'bishop').length;   // the bishop's bolts in flight at once
const BOW_GRIP = [-0.34, 0.66, -0.12];           // the bow's grip in the archer's left hand (the pawn faces -z)
const ART_MAX = 1024;
const GPU_BONES = true;   // pose rigged splats on the graphics card
const ENEMY_LIVE_LIGHT = params.get('elight') === '1';   // TEST FLAG (Jordan, 2026-11-29): ?elight=1 shades enemies live like the player instead of from 4 facing tables
const PERF = params.get('perf') === '1';         // ?perf=1: the debug frame-time readout in the corner (off by default)
// The screen-space halo round the pieces: ?halo=0 none, 1 (default) a 1-px ring at 60%, 2 a 2-px ring at 60% / 82%
const HALO_STYLE = { 0: null, 1: [0.60, 1.0], 2: [0.60, 0.82] }[params.get('halo') ?? '1'] ?? [0.60, 1.0];
const HALO = params.get('halo') !== '0';
globalThis.PAWN_STATIC_SORT = true;   // the renderer patch: cached board order, merged each frame
const SLOW = 1;   // > 1 plays everything slower, for inspection
const LIVE_LIGHT = true;
// The camera's spring rate (1/s, critically damped): 4.7 / HOP settles a one-square move to 5% in about a hop's time;
// CAM_FOLLOW 0.5 of that (Jordan's Sandbox pick, 2026-11-30) lets the camera trail a little, in about two hops.
const CAM_FOLLOW = 0.5;
let CAM_SPRING = CAM_FOLLOW * 4.7 / HOP;
const SHAKE_DEFAULT = 0.8, HITSTOP_DEFAULT = 100;   // feel in every level (Jordan, 2026-11-30: shake 0.8×; a 100 ms hit-stop on a successful parry only, with its own bigger shake)
// Arrow kills knock a chunk out instead of slicing (a hit that doesn't kill leaves no mark): the splats near the impact move to the still part and fly off
// with K.deform.burst, along the arrow and falling, shrinking to nothing. Sword cuts keep the slice. (Look values for
// the art thread to tune.) Shrunk 25% twice (Jordan): r 0.8 → 0.64 → 0.48 → 0.38 (the player's, Jordan), playerR 0.64 → 0.51 → 0.38, min 60 → 45.
const CHUNK = { r: 0.38, playerR: 0.38, min: 45, pieces: 4, speed: 1.8, up: 1.0, gravity: -5, drag: 1.5, life: 0.7, shrink: 0 };
const FPS_CAP = 30;
const ZOOM_STEPS = 4, ZOOM_STEP_DT = 0.075;   // the zoom-out toggle steps through 3 in-between pictures, 0.3 s in all   // frames drawn per second at most (see frame())
// Camera: fixed to the world and orthographic. It follows the pawn but never turns with it. Jordan's picks: yaw 20°
// (the board turned on screen), pitch 35° down, and the earlier iso zoom (about 2.25 squares each way along the
// screen's short axis). ?yaw= ?pitch= (degrees) and ?zoom= (squares) override them.
const DEG = Math.PI / 180;
const ORTHO_TAN = Math.tan(19 * DEG);   // tan of half ink-studio's default 38° field of view
const CAM = { yaw: 20 * DEG, pitch: 35 * DEG, zoom: 2.25 };
// What a swipe straight back (away from the pawn's facing) does. PLACEHOLDER: nothing; ?behind=double makes it two
// swings back to back, turning the pawn round.
// Behind: a 180° spin slash, or a 180° block with the shield (default); ?behind=none does nothing, ?behind=double two swings
const BEHIND = 'turn';   // 'double' and 'none' are the older behaviours
const BEHIND_SIDE = { swing: -1, parry: 1 };   // PLACEHOLDER: the spin slash turns right (sword arm leading), the block left (shield arm)

const canvas = document.getElementById('view');
const status = document.getElementById('status');
const coords = document.getElementById('coords');
const taken = document.getElementById('taken');

// ---------- small vector helpers ----------

const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => scale(a, 1 / (Math.hypot(...a) || 1));
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const uniform = s => [s, 0, 0, 0, s, 0, 0, 0, s];
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- bake ----------

function bakeTile(mat, seed) { return bakeBox([0, -0.1, 0], [SQ / 2, 0.1, SQ / 2], mat, seed, -0.04, 0.07); }
function bakeSquare(ramp, seed) { return bakeTile(bevelSquare(ramp), seed); }
// Board bevel (art thread, Jordan's pick 2026-11-30): each square's top is painted, per splat, a touch lighter along its
// far and left edges and darker along its near and right ones, thinning inward through a Bayer threshold. Painted at
// the square's own 0.07 grid, so it adds no splats and costs nothing per frame.
const SQ_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
function bevelSquare(ramp) {
  const lo = [ramp.r[0]], hi = [ramp.r[2]], R = 0.07, h = SQ / 2, w = 0.16;
  const bay = (x, z) => SQ_BAYER[((Math.floor((z + h) / R) & 3) << 2) | (Math.floor((x + h) / R) & 3)];
  return { ...ramp, rf: (x, y, z) => {
    if (y < -0.005) return null;
    const dl = Math.min(x + h, z + h), dd = Math.min(h - x, h - z);
    if (dl < w && dl <= dd) return bay(x, z) < 0.55 * (1 - dl / w) ? hi : null;
    if (dd < w) return bay(x, z) < 0.55 * (1 - dd / w) ? lo : null;
    return null;
  } };
}
// A box baked on its own, as an instance prototype; splats below `floor` are dropped (never seen)
function bakeBox(centre, half, ramp, seed, floor, res) {
  const B = makeBuilder(seed, PALETTE);
  const S = K.sculpt(makeSculpt(B));
  S.box(centre, half, ramp, { res });
  S.bake();
  return protoOf(B.finish({ detail: 14, dither: 0.2, radius: 4.2 }), i => w => w.data[i * 16 + 1] > floor);
}
// A baked world as a stationary instance prototype, keeping the splats `keepFn(i)(w)` says are ever seen
function protoOf(w, keepFn) {
  const keep = [];
  for (let i = 0; i < w.count; i++) if (keepFn(i)(w)) keep.push(i);
  const data = new Float32Array(keep.length * 16);
  keep.forEach((src, dst) => data.set(w.data.subarray(src * 16, src * 16 + 16), dst * 16));
  const proto = { data, count: keep.length };
  const normals = w.renderMetadata?.normals;
  if (normals) {
    const n = new Float32Array(keep.length * 3);
    keep.forEach((src, dst) => n.set(normals.subarray(src * 3, src * 3 + 3), dst * 3));
    proto.renderMetadata = { normals: n };
  }
  return proto;
}

// The arena round the board, from the art thread: the walnut frame with rank and file inlays (its rails are the walls),
// the oak tabletop, and the board-game props round it. Baked once as its own world and drawn as one static instance;
// splats facing down are dropped, since nothing sees them.
function bakeArena(L) {
  const B = makeBuilder(31, PALETTE);
  const S = K.sculpt(makeSculpt(B));
  // a square board keeps level 1's frame; any other shape gets the art thread's frame that follows its outline
  const edges = L.marsh ? MARSH.sculptMarshBank(S, [...L.cells, ...L.pits], { sq: SQ }) : L.frame === 'chess' ? ART.sculptBoardFrame(S, { n: L.w, sq: SQ }) : ART.sculptBoardFrameCells(S, [...L.cells, ...L.pits], { sq: SQ });   // pits sit inside the frame
  S.bake();
  const half = Math.max(edges.hi[0] - edges.lo[0], edges.hi[1] - edges.lo[1]) / 2;
  const middle = [(edges.lo[0] + edges.hi[0]) / 2, (edges.lo[1] + edges.hi[1]) / 2], reach = Math.max(20, half + 12);
  if (L.marsh) { MARSH.sculptMarshland(S, middle, reach, edges); S.bake(); }
  else { ART.sculptTable(S, middle, reach); S.bake(); ART.sculptTableProps(S, edges, () => S.bake()); }
  // The level's still elements: walls, pits (what shows through the gap) and the spikes' plates (their spikes are pieces)
  const halfSet = new Set((L.halfWalls ?? []).map(q => q.join()));   // half walls (Jordan, 2026-11-30): the same wall at half height
  for (const [x, z] of L.walls) ART.sculptWall(S, [x * SQ, z * SQ], { sq: SQ, ...(halfSet.has(x + ',' + z) ? { h: ART.WALL.h / 2 } : {}) });
  // a pit's sides that join another pit stay open, so neighbouring pits read as one hole (far -z, near +z, left -x, right +x)
  const pit = (a, b) => L.pitSet.has(a + ',' + b);
  for (const [x, z] of L.pits) (L.marsh ? MARSH.sculptPond : ART.sculptPit)(S, [x * SQ, z * SQ], SQ, { open: { far: pit(x, z - 1), near: pit(x, z + 1), left: pit(x - 1, z), right: pit(x + 1, z) } });
  L.spikes.forEach(({ sq: [x, z], group }, k) => ART.sculptSpikes(only(S, t => t?.endsWith('base'), true), [x * SQ, 0, z * SQ], group, `spike${k}`, SQ));
  if (L.walls.length || L.pits.length || L.spikes.length) S.bake();
  const w = B.finish({ detail: 14, dither: 0.2, radius: 30 });
  const nm = w.renderMetadata?.normals;
  // the tabletop's big top splats under a pit poke their grain through its floor: they go (the art thread, 2026-11-29)
  const underPit = (x, y, z) => y < ART.TABLE_Y + 0.03 && L.pits.some(([px, pz]) => Math.abs(x - px * SQ) < SQ / 2 - 0.01 && Math.abs(z - pz * SQ) < SQ / 2 - 0.01);
  return protoOf(w, i => w => w.data[i * 16 + 1] > ART.TABLE_Y - 0.03 && !(nm && nm[i * 3 + 1] < -0.5)
    && !underPit(w.data[i * 16], w.data[i * 16 + 1], w.data[i * 16 + 2]));
}

// The pawn from hop.js, scaled to fit a square. `fine` = the player's resolution; enemies bake a little coarser.
const PK = 0.5;
// Each enemy is baked at its own spot, away from the player and each other: solids in one bake merge,
// and a neighbour's geometry would darken the baked lighting. The rig moves them from here.
const EREST = i => [30 + 3 * i, 0, 40];
// Squares an enemy threatens, in its own frame (x right, -z ahead): a pawn's front three, the brute's seven
const threatOffsets = type => type === 'knight' ? KNIGHT_MOVES
  : isNap(type) ? Array.from({ length: NAP_PIPS[type] }, (_, k) => [0, -1 - k])   // each placed on its own square
  : type === 'king' ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
  : type === 'queen' ? Array.from({ length: QUEEN_MAX }, (_, k) => [0.3 * Math.floor(k / 13), -1 - k % 13])   // baked in short rows; each placed on its own square
  : type === 'rook' ? Array.from({ length: ROOK_MAX }, (_, k) => [0, -1 - k])
  : type === 'bishop' ? Array.from({ length: BISHOP_PIPS }, (_, k) => [0.3 * Math.floor(k / 13), -1 - k % 13])   // baked in a row; each pip is placed on its own square
  : type === 'brute'
  ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
  : type === 'archer' ? Array.from({ length: ARCHER_RANGE }, (_, k) => [0, -1 - k])   // its lane
  : type === 'spear' ? Array.from({ length: SPEAR_RANGE }, (_, k) => [0, -1 - k])    // its lane, as far as it charges
  : type === 'checker' ? [[-1, -1], [1, -1]]                                          // its two front diagonals
  : [[-1, -1], [0, -1], [1, -1]];
// An enemy's sets of danger pips: '' its threat squares; a knight's rider also has 'r' and 'l', the spear's squares
const markSets = type => [['', threatOffsets(type)], ...(type === 'knight' ? [['r', RIDER_SQUARES], ['l', RIDER_SQUARES.map(([x, z]) => [-x, z])]] : [])];
// A pip shows only on a square of the board itself: not off it, in a pit or in a wall
const pipSquare = (x, z) => inBoard(x, z) && !LV.pitSet?.has(sqKey(x, z)) && !LV.wallSet?.has(sqKey(x, z));
// ...as board squares, for an enemy on e.sq facing e.dir
// (walls and standing boxes block line of sight: an archer's lane stops at the first, and no solid square is threatened)
const threatSquares = e => {
  const s = threatOffsets(e.type).map(([lx, lz]) => [e.sq[0] - lz * e.dir[0] - lx * e.dir[1], e.sq[1] - lz * e.dir[1] + lx * e.dir[0]]);
  if (e.type !== 'archer' && e.type !== 'spear') return s.filter(q => !solid(...q));
  const k = s.findIndex(q => solid(...q) || (e.type === 'spear' && !inBoard(...q)));   // a lane stops at a wall or box (a charge also at a pit)
  return k < 0 ? s : s.slice(0, k);
};
const STUN_BAKE = i => [30 + 3 * i, 0, 60], PSTUN_BAKE = [-30, 0, 60], SPARK_REST = [-34, 0, 60];
// Heart meters (art thread's pixel hearts, 2026-11-30): a mob with more than one hit point shows a row of hearts over its
// head for HEARTS_SHOW s after each hit; the lost one pops 1 → 1.5 (0.08 s), turns empty at the peak, then settles back
const HEARTS_SHOW = 1.6,   // (the brute's row sits 0.9 over its head, clear of the hammer it holds up)
  HEART_W = 0.27, HEART_GAP = 0.16, HEART_ROW = 3,   // (Jordan, 2026-11-30: a bit smaller, a bit more space; rows of 3 over 3 hearts)
  HEART_REST = (i, k, lost) => [-40 - 1.5 * k, 0, 60 + 3 * i + (lost ? 1.5 : 0)];
const CAM_RIGHT = [Math.cos(20 * Math.PI / 180), 0, -Math.sin(20 * Math.PI / 180)];   // the screen's right on the board (yaw 20°), for rows of camera-facing cards
const SPARK_LIFE = 0.14;
// Poker chips (design thread, 2026-11-30; design/combinations-and-chips.md; (P) = placeholder): kills drop chips that
// bounce onto the free squares round the kill (at most 2 a square); one on your square or next to it is pulled in;
// left alone it blinks after CHIP_BLINK s and is gone at CHIP_FADE s. A level's chips are banked only when it is won;
// the total is kept per browser. The look is a placeholder until the art thread's chip.
let CHIP_DROP = { pawn: 1, spear: 1, archer: 1, checker: 1, armored: 2, captain: 3, ranger: 2, engineer: 2, quartermaster: 3, brute: 5, knight: 5, bishop: 5, rook: 5, queen: 5, king: 10 }, CHECKER_CHIP_EVERY = 2;   // (P) a checker: every other one
let CHIP_FADE = 10, CHIP_BLINK = 8;   // (P; Jordan, 2026-11-30: 10 s, blinking the last 2)
// the magnet's reach, squares from the pawn's square to a chip (Jordan, 2026-11-30: 25% of the first one, which took
// everything on the 8 squares round you, ~1.5): about its own square; and how far out a drop scatters
let CHIP_MAGNET = 0.375; const CHIP_SCATTER = 2;
// Chip colours and worth (Jordan, 2026-11-30), lowest first, and the pool slots baked for each (a chip is ~700 splats)
const CHIP_KINDS = [['white', 1, 16], ['red', 5, 8], ['blue', 10, 4], ['green', 20, 4], ['black', 50, 2]];
const CHIP_SLOT = CHIP_KINDS.flatMap(([color, value, n]) => Array.from({ length: n }, () => ({ color, value })));   // slot k's colour and worth
const CHIPS_MAX = CHIP_SLOT.length, CHIP_REST = k => [-60 - 1.2 * (k % 16), 0, 80 + 1.2 * Math.floor(k / 16)], CHIP_IN = 0.35, CHIP_PULL = 0.2;
const CHIP_KEY = 'pawngame.chips', CHIP_FLASH_REST = [-60, 0, 90], CHIP_FLASH = 0.12;
// Juice (art thread's prototypes, Jordan's OK 2026-11-30; art/juice/README.md): pooled parts baked far off and placed
// by the rig. Swing arc while the blade sweeps, then a 0.12 s shrink; dust at a dash's take-off and landing (0.35 s);
// a parry burst (star 0.1 s, ring 0.4 -> 1.6 over 0.25 s); a flat ivory shell over the player for 0.05 s on a hit.
const FX_REST = { arc: [-52, 0, 60], dust: k => [-52 - 2 * k, 0, 64], burst: [-52, 0, 68], shell: [-52, 0, 72] };
// The bishop's effect parts: { part, rest, draw }, for each bishop (0 ebony, 1 steel): its echoes, its
// laser a square at a time, and the darts of the three lines that show where a spread will fly
const SHOT_REST = (k, r) => [30 + 3 * k, 0, r ? 102 : 96], shotPart = (k, r) => `bolt${k}${r ? 'r' : ''}`;
const ECHOES = 5, ECHO_GROUPS = 6, STEP_LEN = SQ * Math.SQRT2, AIM_N = 18;
let bishopFxList = null;
function bishopFx() {
  if (bishopFxList) return bishopFxList;
  const out = [], put = (part, draw, extra) => out.push({ part, draw, rest: [30 + 3 * (out.length % 40), 0, -60 - 4 * Math.floor(out.length / 40)], ...extra });
  for (const s of [0, 1]) {
    if (!POOL.some((t, i) => t === 'bishop' && !!POOL_STEEL[i] === !!s)) continue;
    for (let k = 0; k < ECHOES; k++) put(`bg${s}echo${k}g`, (S, at, tag) => BISHOP.sculptEcho(S, at, tag, k, ECHOES), { echo: true });
    for (let k = 0; k < DIAG_MAX; k++) put(`bg${s}beam${k}`, (S, at, tag) => BISHOP.sculptBeam(S, at, tag, STEP_LEN));
    for (let j = 0; j < 3; j++) for (let k = 0; k < AIM_N; k++) put(`bg${s}aim${j}_${k}`, (S, at, tag) => BISHOP.sculptAim(S, at, tag));
  }
  return bishopFxList = out;
}
const FX_T = { arcOut: 0.16, dust: 0.4, star: 0.1, ring: 0.25, shell: 0.05 };
const ARC_GROUPS = 5, DUST_N = 4;   // the arc dissolves in 5 dither groups (tail first); a dust cloud per dashed square (up to a 3-square dash)   // the clang spark flashes this long at the contact point (art thread: ~0.12 s)
// Cardboard boxes and spike clusters: pooled parts for the busiest level, each baked on its own and placed by the rig
const BOXES_MAX = Math.max(0, ...BAKED.map(L => L.boxes.length)), SPIKES_MAX = Math.max(0, ...BAKED.map(L => L.spikes.length));
const BOX_REST = k => [30 + 3 * k, 0, 150], SPIKE_REST = k => [30 + 2 * k, 0, 170];   // stun orbs bake on their own, away from everything
const NAP_REST = (i, k) => [30 + 3 * i, 0, 240 + 4 * k], BOMB_REST = k => [30 + 3 * k, 0.13, 252], BOMB_PIP = (k, j) => [30 + 3 * k, 0.007, 256 + j], BOOM_REST = k => [30 + 5 * k, 0, 272], BULLET_REST = k => [30 + 2 * k, 0, 280];   // the napoleonics' cloaks and scraps, bombs, blasts and bullets
const NAP_DUST = POOL.some(isNap) ? 2 : 0, NAP_DUST_REST = k => [30 + 3 * k, 0, 284];
const OIL_REST = k => [30 + 2 * (k % 16), 0, 210 + 2 * Math.floor(k / 16)], FLAME_REST = k => [70 + 2 * (k % 16), 0, 210 + 2 * Math.floor(k / 16)], LOB_REST = k => [30 + 2 * k, 0, 204];   // oil, its flames, and lobs in the air
const GHOST_REST = (i, k) => [30 + 3 * k, 0, 190 + 3 * i];   // the bishop's bolts, and its afterimages
const KING_REST_AT = (i, k) => [-60 - 4 * k, 0, 110 + 4 * i];   // the king's eyes, hands, fists and threads
const PULSE_REST = k => [-100 - 2 * (k % 8), 0, 80 + 2 * Math.floor(k / 8)], SEAL_REST = k => [-100 - 2 * k, 0, 94], SPARKS_REST = k => [-100 - 2 * k, 0, 98];
const ARROW_REST = (k, reflected) => [30 + 2 * k, 0, reflected ? 90 : 80];   // arrows, each look on its own
const KILLS_MAX = Math.max(0, ...BAKED.map(L => L.goal.kills));
const GOAL_REST = [0, 0, 110], COUNTER_REST = n => [6 + 3 * n, 0, 120];        // the goal and its kill counters
const STUN_Y = 1.78;                          // orbs circle this high, just above an enemy's head
const pawnProfile = t => PK * (t < 0.12 ? 0.95 : t < 0.2 ? 0.95 - (t - 0.12) * 2.5
  : t < 0.3 ? 0.75 - (t - 0.2) * 1.2 : 0.63 - Math.pow((t - 0.3) / 0.7, 0.6) * 0.35);
function sculptPawn(S, ramp, tag, fine, [x, y, z] = [0, 0, 0], k = 1) {
  const r = fine ? [0.035, 0.03] : [0.045, 0.04];
  S.lathe([x, y, z], 1.9 * PK * k, t => k * pawnProfile(t), ramp, { res: r[0] * k, tag });
  S.lathe([x, y + 1.85 * PK * k, z], 0.16 * PK * k, [0.52 * PK * k, 0.5 * PK * k], ramp, { res: r[1] * k, tag });
  S.ball([x, y + 2.55 * PK * k, z], 0.55 * PK * k, ramp, { res: r[1] * k, tag });
}

const HANDOF = e => e?.type === 'ranger' ? NAPO.NAPO_GRIP.dagger : e?.type === 'quartermaster' ? NAPO.NAPO_GRIP.saber : e?.type === 'queen' ? QUEEN_HAND : e?.type === 'knight' ? RIDER_PIVOT : e?.boss ? scale(HAND, BRUTE_K) : e?.type === 'spear' ? SPEAR_HAND : HAND;
const hasWeapon = type => !['checker', 'bishop', 'rook', 'king', 'engineer'].includes(type);   // these have no weapon part

// A sword with its grip at [hx, hy, hz], blade straight up
function sculptSword(S, [hx, hy, hz], c, tag, res) {
  const mid = (BLADE[0] + BLADE[1] - 0.1) / 2, half = (BLADE[1] - 0.1 - BLADE[0]) / 2;
  S.box([hx, hy + mid, hz], [0.046, half, 0.016], c.blade, { res, tag });                         // blade
  S.box([hx, hy + BLADE[1] - 0.05, hz], [0.028, 0.05, 0.016], c.blade, { res: res * 0.9, tag });  // tip
  S.box([hx, hy + 0.12, hz], [0.15, 0.024, 0.032], c.guard, { res, tag });                        // crossguard
  S.box([hx, hy, hz], [0.024, 0.1, 0.024], c.grip, { res, tag });                                 // grip
  S.ball([hx, hy - 0.12, hz], 0.042, c.pommel, { res, tag });                                     // pommel
}

// Signed distance to the pawn's shape, in its own frame (base centre at the origin): the same lathe and
// ball the bake sculpts. Used for contact tests, so blades meet the real silhouette rather than a cylinder.
function pawnSDF([x, y, z]) {
  const r = Math.hypot(x, z), H = 1.9 * PK;
  const t = Math.min(1, Math.max(0, y / H));
  let d = Math.max(r - pawnProfile(t), -y, y - H);
  const cy = 1.85 * PK, ch = 0.16 * PK;
  d = Math.min(d, Math.max(r - 0.52 * PK, Math.abs(y - cy - ch / 2) - ch / 2));
  return Math.min(d, Math.hypot(x, y - 2.55 * PK, z) - 0.55 * PK);
}
// Heater shield outline in the shield's own x/y (centred, about 0.4 wide by 0.5 tall at k = 1): a flat top, straight
// sides for the upper third, then two arcs that meet in a point at the bottom
function heaterOutline(k) {
  const w = 0.2 * k, top = 0.22 * k, shoulder = 0.06 * k, tip = -0.28 * k, pts = [[-w, top], [w, top]];
  // each side is an arc from the shoulder (x = ±w) down to the tip (x = 0), centred level with the shoulder on the far side
  const R = ((shoulder - tip) ** 2 + w * w) / (2 * w), cx = w - R;   // circle through (w, shoulder) and (0, tip), centred level with the shoulder
  const a0 = 0, a1 = -Math.acos((0 - cx) / R);
  for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; pts.push([cx + R * Math.cos(a), shoulder + R * Math.sin(a)]); }
  for (let i = 9; i >= 0; i--) { const a = a0 + (a1 - a0) * i / 10; pts.push([-(cx + R * Math.cos(a)), shoulder + R * Math.sin(a)]); }
  return pts;
}

// Approximate signed distance to the shield ellipsoid, in its own frame (centre at the origin)
function shieldSDF(p) {
  const k = Math.hypot(p[0] / SHIELD_R[0], p[1] / SHIELD_R[1], p[2] / SHIELD_R[2]);
  return (k - 1) * Math.min(...SHIELD_R);
}

// A sculpt toolkit that tags everything it adds as one rig part (for art functions that take no tag)
const tagged = (S, tag) => new Proxy(S, { get(o, k) {
  const f = o[k];
  if (typeof f !== 'function' || !['box', 'ball', 'lathe', 'extrude'].includes(k)) return typeof f === 'function' ? f.bind(o) : f;
  return (...a) => {
    const last = a[a.length - 1], plain = last && typeof last === 'object' && !Array.isArray(last) && !('r' in last);
    return plain ? f.call(o, ...a.slice(0, -1), { ...last, tag }) : f.call(o, ...a, { tag });
  };
} });

// A sculpt toolkit that keeps only the solids whose tag passes `keep` (dropping the tag itself when `untag`), for art
// functions that sculpt a still part and a moving part together
const only = (S, keep, untag = false) => new Proxy(S, { get(o, k) {
  const f = o[k];
  if (typeof f !== 'function') return f;
  if (!['box', 'ball', 'lathe', 'extrude'].includes(k)) return f.bind(o);
  return (...a) => {
    const last = a[a.length - 1], opt = last && typeof last === 'object' && !Array.isArray(last) && !('r' in last) ? last : null;
    if (!keep(opt?.tag)) return;
    if (untag && opt) { const { tag, ...rest } = opt; a[a.length - 1] = rest; }
    return f.apply(o, a);
  };
} });

function bakeWorld() {
  const B = makeBuilder(11, PALETTE);
  const S = K.sculpt(makeSculpt(B));
  const rig = K.rig(B, S);
  const capture = K.light.capture(B, S);   // remember each splat's ramp and normal, for live lighting
  const ivory = { r: [1, 2, 3, 4, 5] }, ebony = { r: [12, 13, 14, 15, 16] }, steel = { r: STEEL_RAMP };

  // Blob shadows first (thin dark discs just above the board), so nothing bakes a shadow onto them
  S.lathe([0, 0.005, 0], 0.01, 0.42, { r: [6, 6] }, { res: 0.05, tag: 'shadow' });
  S.bake();
  for (let i = 0; i < ENEMIES; i++) { S.lathe(add(EREST(i), [0, 0.005, 0]), 0.01, 0.42 * (POOL[i] === 'brute' ? BRUTE_K : POOL[i] === 'knight' ? 1.5 : POOL[i] === 'king' ? 2 : ['bishop', 'rook', 'queen'].includes(POOL[i]) ? 1.35 : 1), { r: [6, 6] }, { res: 0.06, tag: `e${i}sh` }); S.bake(); }
  // Danger marks: a small red pip on each square an enemy threatens (baked facing -z, turned by the rig): a pawn's
  // front three; the brute's seven (all but straight behind)
  for (let i = 0; i < ENEMIES; i++) {
    // each pip its own part, so one on a square that isn't board (off it, a pit, a wall) can stay hidden (Jordan, 2026-11-30)
    for (const [set, offs] of markSets(POOL[i])) { offs.forEach(([dx, dz], k) => S.lathe(add(EREST(i), [dx * SQ, 0.007, dz * SQ]), 0.008, 0.1, { r: [17, 18] }, { res: 0.03, tag: `e${i}dz${set}${k}` })); S.bake(); }
  }

  sculptPawn(S, ivory, 'pawn', true);
  S.bake();

  // Ivory sword, baked upright in front of the pawn; the rig tilts and swings it
  sculptSword(S, HAND, { blade: ivory, guard: { r: [1, 2, 3] }, grip: { r: [1, 1, 2] }, pommel: { r: [2, 3, 4] } }, 'sword', 0.018);
  S.bake();

  // Heater shield for the off hand: flat top, straight upper sides curving to a point, facing -z, baked on its own;
  // a raised inner panel in a lighter ramp leaves a darker rim round the edge. The rig carries it.
  S.extrude([heaterOutline(SHIELD_SCALE)], SHIELD_BAKE, 0.04, { r: [2, 3, 4] }, { rd: 0.01, res: 0.016, tag: 'shield' });
  S.extrude([heaterOutline(0.78 * SHIELD_SCALE)], add(SHIELD_BAKE, [0, 0.008 * SHIELD_SCALE, -0.016]), 0.024, { r: [3, 4, 5] }, { rd: 0.006, res: 0.014, tag: 'shield' });
  S.bake();

  // Enemy pool: identical dark pawns, all baked at the origin and placed by the rig
  for (let i = 0; i < ENEMIES; i++) {
    const boss = POOL[i] === 'brute', rm = POOL_STEEL[i] ? steel : ebony;   // monotone: every part of a mob in its one ramp (steel or ebony)
    if (POOL[i] === 'knight') {   // the art thread's knight; the rider (with its sword) is the weapon part, so it can turn and fall off
      BOSS.sculptKnight(S, rm, EREST(i), [0, 0, -1], `e${i}`); S.bake();
      BOSS.sculptRider(S, BOSS.riderRamp(rm), EREST(i), [0, 0, -1], `e${i}sword`); S.bake();
      for (const sd of [1, -1]) { BOSS.sculptRiderSpear(S, BOSS.riderRamp(rm), EREST(i), [0, 0, -1], `e${i}spear${sd > 0 ? 'R' : 'L'}`, { side: sd, aim: 0 }); S.bake(); }
      continue;
    }
    if (POOL[i] === 'rook') { BOSS.sculptRook(S, rm, EREST(i), `e${i}`); S.bake(); BOSS.sculptRookOil(S, EREST(i), `e${i}oil`); S.bake(); BOSS.sculptRookLip(S, EREST(i), `e${i}lip`); S.bake();
      for (let k = 0; k < ROOK_DROPS; k++) { BOSS.sculptRookDrop(S, EREST(i), `e${i}drop${k}`, k); S.bake(); } continue; }
    if (POOL[i] === 'king') {
      KINGART.sculptKing(S, rm, EREST(i), [0, 0, -1], `e${i}`); S.bake(); KINGART.sculptKingEyes(S, KING_REST_AT(i, 0), `e${i}eyes`); S.bake();
      for (const h of [0, 1]) { const s = h ? -1 : 1;
        KINGART.sculptKingHand(S, rm, KING_REST_AT(i, 1 + h), s, `e${i}hand${h}`); S.bake(); KINGART.sculptKingFist(S, rm, KING_REST_AT(i, 3 + h), s, `e${i}fist${h}`); S.bake(); KINGART.sculptKingThreads(S, KING_REST_AT(i, 5 + h), s, `e${i}thr${h}`); S.bake(); }
      continue;
    }
    if (POOL[i] === 'queen') { BOSS.sculptQueen(S, rm, EREST(i), `e${i}`); S.bake(); BOSS.sculptQueenSword(S, rm, add(EREST(i), QUEEN_HAND), `e${i}sword`, QUEEN_BLADE); S.bake();
      FX.sculptSwingArcCells(S, GHOST_REST(i, 0), `e${i}arc`, ARC_GROUPS, { r0: 0.55, r1: 1.95, span: QUEEN_TRAIL, tones: [17, 18, 18] }); S.bake(); continue; }
    if (POOL[i] === 'bishop') {
      BISHOP.sculptBishop(S, rm, EREST(i), [0, 0, -1], `e${i}`); S.bake();
      BISHOP.sculptStaff(S, rm, add(EREST(i), BISHOP.STAFF.at), `e${i}prop`); S.bake();
      continue;
    }
    if (isNap(POOL[i])) {   // body and hat; the cloak and its scraps; the weapons, each its own part
      const F = [0, 0, -1], at = EREST(i), t = `e${i}`;
      NAPO.sculptNapoleonic(S, at, F, rm, POOL[i], t); S.bake();
      if (POOL[i] === 'ranger') NAPO.sculptDagger(S, add(at, NAPO.NAPO_GRIP.dagger), t + 'sword', rm);
      if (POOL[i] === 'quartermaster') { NAPO.sculptSaber(S, add(at, NAPO.NAPO_GRIP.saber), t + 'sword', rm, F); S.bake(); NAPO.sculptPistol(S, add(at, NAPO.NAPO_GRIP.pistol), t + 'gun', rm, F); }
      S.bake(); NAPO.sculptCloak(S, NAP_REST(i, 0), F, rm, t + 'cloak'); S.bake(); NAPO.sculptCloakScraps(S, NAP_REST(i, 1), rm, t + 'scraps'); S.bake();
      continue;
    }
    if (boss) ART.sculptBrute(S, rm, `e${i}`, EREST(i));
    else if (POOL[i] === 'checker') MOB.sculptChecker(S, EREST(i), `e${i}`, rm);
    else sculptPawn(S, rm, `e${i}`, false, EREST(i));
    S.bake();
    if (POOL[i] === 'armored') { MOB.sculptArmor(S, EREST(i), [0, 0, -1], 'tower', `e${i}`, rm); S.bake(); }   // the tower shield moves with the body
    if (POOL[i] === 'captain') { MOB.sculptArmor(S, EREST(i), [0, 0, -1], 'helm', `e${i}`, rm); S.bake(); }   // the art thread's helm and breastplate, in metal set against its body
    if (POOL[i] === 'checker') continue;
    if (POOL[i] === 'spear') MOB.sculptSpear(S, EREST(i), [0, 0, -1], `e${i}sword`, { ramp: rm });   // upright; the rig lowers it about the grip
    else if (boss) ART.sculptWarhammer(S, add(EREST(i), HANDOF({ boss })), `e${i}sword`, 0.028, rm);
    else if (POOL[i] === 'archer') ART.sculptBow(S, add(EREST(i), BOW_GRIP), `e${i}sword`, { ramp: rm });   // limbs; the string is e{i}swordStrTop / StrBot
    else { const r = rm.r;   // monotone: the sword in its own pawn's ramp
      sculptSword(S, add(EREST(i), HAND), { blade: { r: [r[1], r[2], r[3]] }, guard: { r: [r[0], r[1], r[2]] }, grip: { r: [r[0], r[0], r[1]] }, pommel: { r: [r[1], r[2], r[3]] } }, `e${i}sword`, 0.022); }
    S.bake();
  }
  for (const { part, rest, draw, echo } of bishopFx()) { draw(S, rest, part); S.bake(); if (echo) for (let g = 0; g < ECHO_GROUPS; g++) rig.part(part + g); }
  for (let k = 0; k < BOMB_SLOTS; k++) {
    NAPO.sculptRollingBomb(S, BOMB_REST(k), `bomb${k}`, ebony); S.bake(); NAPO.sculptBlast(S, BOOM_REST(k), `boom${k}`, SQ); S.bake();
    for (let j = 0; j < 9; j++) S.lathe(BOMB_PIP(k, j), 0.008, 0.1, { r: [17, 18] }, { res: 0.03, tag: `bomb${k}p${j}` });
    S.bake();
  }
  for (let k = 0; k < BULLET_SLOTS; k++) { NAPO.sculptBullet(S, BULLET_REST(k), `bullet${k}`); S.bake(); }
  if (NAP_DUST) for (let k = 0; k < NAP_DUST; k++) { FX.sculptDustCloud(S, NAP_DUST_REST(k), `napDust${k}`, 1.6); S.bake(); }
  // Stun orbs: three small yellow balls that circle above a stunned enemy's head; baked far off, carried by the rig
  for (let i = 0; i < ENEMIES; i++) {
    for (let k = 0; k < 3; k++) {
      const a = k * 2 * Math.PI / 3;
      S.ball(add(STUN_BAKE(i), [0.24 * Math.cos(a), POOL[i] === 'checker' ? CHECKER_FLOAT + 0.5 : POOL[i] === 'knight' ? KNIGHT_TOP + 0.15 : POOL[i] === 'bishop' ? BISHOP_TOP + 0.15 : POOL[i] === 'rook' ? ROOK_TOP + 0.15 : POOL[i] === 'queen' ? QUEEN_TOP + 0.15 : POOL[i] === 'king' ? KING_TOP + 0.1 : isNap(POOL[i]) ? NAPO.NAPO_TOP[POOL[i]] + 0.1 : STUN_Y * (POOL[i] === 'brute' ? BRUTE_K : 1), 0.24 * Math.sin(a)]), 0.055, { r: [19, 20] }, { res: 0.02, tag: `e${i}stun` });
    }
    S.bake();
  }
  // The player's stun orbs (a spear, checker or hammer hit), like an enemy's
  for (let k = 0; k < 3; k++) { const a = k * 2 * Math.PI / 3; S.ball(add(PSTUN_BAKE, [0.24 * Math.cos(a), STUN_Y, 0.24 * Math.sin(a)]), 0.055, { r: [19, 20] }, { res: 0.02, tag: 'pstun' }); }
  S.bake();
  // The clang spark (art thread): one shared flash, placed at the contact point when a shield takes a hit
  MOB.sculptSpark(S, SPARK_REST, 'spark'); S.bake();
  // Poker chips (art thread): each pool slot in its colour (CHIP_KINDS)
  for (let k = 0; k < CHIPS_MAX; k++) { BOSS.sculptChip(S, CHIP_REST(k), `chip${k}`, { color: CHIP_SLOT[k].color }); S.bake(); }
  BOSS.sculptChipFlash(S, CHIP_FLASH_REST, 'chipFlash'); S.bake();
  // Juice parts (see FX_REST)
  // sized to the blade's hit shape (Jordan: the arc looked smaller than the sword's reach): over the live sweep the
  // contact points run from ~0.6 to ~1.79 from the pawn's centre, at ~0.6 high, plus the blade's 0.05 contact radius
  FX.sculptSwingArcCells(S, FX_REST.arc, 'fxArc', ARC_GROUPS, { r0: 0.55, r1: 1.84 }); S.bake();
  for (let k = 0; k < DUST_N; k++) { FX.sculptDustCloud(S, FX_REST.dust(k), `fxDust${k}`, 1.3); S.bake(); }
  FX.sculptParryBurst(S, FX_REST.burst, 'fxBurst', 1.4); S.bake();
  {   // the hit flash: the pawn's body, flat ivory, a little inflated and coarse (no shading to resolve)
    const [x, y, z] = FX_REST.shell, flat = { r: [5], em: true }, d = 0.02, t = 'fxShell';
    S.lathe([x, y, z], 1.9 * PK, u => pawnProfile(u) + d, flat, { res: 0.06, tag: t });
    S.lathe([x, y + 1.85 * PK, z], 0.16 * PK, [0.52 * PK + d, 0.5 * PK + d], flat, { res: 0.06, tag: t });
    S.ball([x, y + 2.55 * PK, z], 0.55 * PK + d, flat, { res: 0.06, tag: t });
    S.bake();
  }
  // Heart meters: a full and an empty heart for each hit point of each multi-hit mob slot
  for (let i = 0; i < ENEMIES; i++) for (let k = 0; k < heartsOf(POOL[i], POOL_STEEL[i]); k++) if (heartsOf(POOL[i], POOL_STEEL[i]) > 1) for (const lost of [false, true]) {
    MOB.sculptHeart(S, HEART_REST(i, k, lost), `e${i}heart${k}${lost ? 'x' : ''}`, { lost, w: HEART_W }); S.bake();
  }
  if (KINGS) for (let k = 0; k < PULSE_N; k++) { KINGART.sculptPulse(S, PULSE_REST(k), `pulse${k}`); S.bake(); }
  for (let k = 0; k < SEALS; k++) { KINGART.sculptSeal(S, SEAL_REST(k), `seal${k}`); S.bake(); KINGART.sculptSealSparks(S, SPARKS_REST(k), `sealfx${k}`); S.bake(); }
  // Arrows: each slot baked in both looks (an archer's, and the cyan one a parry sends back), swapped on a parry
  for (let k = 0; k < ARROW_SLOTS; k++) for (const r of [false, true]) { ART.sculptArrow(S, ARROW_REST(k, r), `arrow${k}${r ? 'r' : ''}`, r); S.bake(); }
  for (let k = 0; k < OIL_SLOTS; k++) { BOSS.sculptOil(S, OIL_REST(k), `oil${k}`, k, SQ); S.bake(); BOSS.sculptOilFire(S, FLAME_REST(k), `oilf${k}`, k, SQ); S.bake(); }
  for (let k = 0; k < LOB_SLOTS; k++) { BOSS.sculptOilBlob(S, LOB_REST(k), `lob${k}`); S.bake(); }
  for (let k = 0; k < BOLT_SLOTS; k++) for (const r of [false, true]) { BISHOP.sculptEmber(S, SHOT_REST(k, r), shotPart(k, r), r); S.bake(); }
  // The goal: its glowing square, the ring of fire (16 tongues, each a part) and a kill counter for each count
  ART.sculptGoalSquare(S, [GOAL_REST[0], GOAL_REST[2]], 'goal', SQ); S.bake();
  ART.sculptFireRing(S, [GOAL_REST[0], GOAL_REST[2]], 'fire', SQ); S.bake();
  for (let n = 1; n <= KILLS_MAX; n++) { ART.sculptKillCounter(tagged(S, `count${n}`), n, COUNTER_REST(n)); S.bake(); }
  // Cardboard boxes and spike clusters (the spikes alone: their plates are part of each level's arena)
  for (let k = 0; k < BOXES_MAX; k++) { ART.sculptCardboardBox(S, BOX_REST(k), `box${k}`); S.bake(); }
  for (let k = 0; k < SPIKES_MAX; k++) { ART.sculptSpikes(only(S, t => t === `spike${k}`), SPIKE_REST(k), 'A', `spike${k}`, SQ); S.bake(); }
  for (let i = 0; i < ENEMIES; i++) rig.part(`e${i}cut`);
  rig.part('pawncut');   // the player's top half, when the last hit point goes   // the half a sword hit slices off, filled in on a hit

  const world = B.finish({
    cam: { target: [0, 0.6, 0], dist: 8, pitch: CAM.pitch, yaw: CAM.yaw, projection: 'orthographic' },
    detail: 14, dither: 0.2, radius: 11
  });
  // No fog: under an orthographic camera it forms horizontal dither bands that read as board seams. The board
  // patch is sized to the view instead, and a soft frame on the page hides its edge when zoomed out.
  const sun = { dir: S.sun, amb: S.amb, sky: S.sky, k: S.sunK, parts: ['pawn', 'sword', 'shield'], keep: Infinity };
  return { world, rig, capture, sun };
}

// ---------- animation curves ----------

const ease = x => x * x * (3 - 2 * x);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const scaleY = sy => { const sx = 1 / Math.sqrt(sy); return [sx, 0, 0, 0, sy, 0, 0, 0, sx]; };
const rotY = a => K.M.rot([0, 1, 0], a);
const facingVec = phi => [-Math.sin(phi), -Math.cos(phi)];   // rotY(phi) applied to -z

// The hop curve from scenes/hop.js, for one hop with u in [0, 1]
function hopPose(u) {
  let along = 0, y = 0, sy = 1, tilt = 0;
  if (u < 0.22) {                    // anticipation: crouch
    sy = 1 - 0.22 * Math.sin((u / 0.22) * Math.PI / 2);
    tilt = 0.12 * (u / 0.22);
  } else if (u < 0.7) {              // airborne arc
    const a = (u - 0.22) / 0.48;
    along = ease(a);
    y = 0.8 * 4 * a * (1 - a);
    sy = 1 + 0.18 * Math.sin(a * Math.PI) * (a < 0.5 ? 1 : 0.4);
    tilt = 0.12 - 0.3 * a;           // lean forward, then back to land
  } else {                           // land, squash, settle
    const a = (u - 0.7) / 0.3;
    along = 1;
    sy = 1 - 0.25 * Math.exp(-6 * a) * Math.cos(a * 9);
    tilt = -0.18 * Math.exp(-6 * a);
  }
  return { along, y, sy, tilt };
}
const hopMatrix = (h, dir) => K.M.mul(K.M.rot([dir[1], 0, -dir[0]], h.tilt), scaleY(h.sy));

// One swing with u in [0, 1]; side +1 swings left, -1 right.
// The blade's world angle (body turn + sweep) runs from 100° on one side of the starting facing to 100° on the
// other, so it covers both front diagonals, then the body finishes a quarter turn toward the swing.
let ARC = 1.75;
function swingPose(u, side) {
  let sweep, lean, turn, sy, reach = 0, slashing = false;
  const start = -ARC * side + 0.15 * side, end = ARC * side - side * Math.PI / 2;   // sweep, relative to the body
  if (u < 0.25) {                    // wind up: draw the blade across to the far side, twist away, crouch
    const w = ease(u / 0.25);
    sweep = start * w; lean = 0.7 * w; turn = -side * 0.15 * w; sy = 1 - 0.08 * w;
  } else if (u < 0.55) {             // slash: arm extends, blade swings flat round the front; body follows a quarter turn
    const a = (u - 0.25) / 0.3, e = easeOut(a);
    sweep = start + (end - start) * e; lean = 0.7 + 0.85 * Math.sin(Math.PI * Math.min(1, a * 1.6) / 2) - 0.3 * Math.max(0, a - 0.7);
    turn = side * (-0.15 + (Math.PI / 2 + 0.15) * e); sy = 0.92 + 0.16 * Math.sin(Math.PI * a);
    reach = 0.22 * Math.sin(Math.PI * a); slashing = true;
  } else {                           // recover: blade back up in front, body settles with a small wobble
    const a = (u - 0.55) / 0.45, r = 1 - ease(a);
    sweep = end * r; lean = 1.46 * r;
    turn = side * (Math.PI / 2 + 0.06 * Math.exp(-5 * a) * Math.sin(a * 12));
    sy = 1 - 0.06 * Math.exp(-6 * a) * Math.cos(a * 10);
  }
  return { sweep, lean, turn, sy, reach, slashing };
}

// The 180° spin slash, u in [0, 1]: the body twists away, then spins half round toward `side` while the blade
// sweeps a wide arc round the back (from about 35° off the front on that side to 100° past straight behind), so it
// covers the square behind and both back diagonals. It ends facing behind.
function spinPose(u, side) {
  const base = swingPose(u, -side);   // borrow the swing's reach and squash
  const reach = base.reach, sy = base.sy;
  // lean: the arm stays fully out through the whole spin, so the blade still reaches the far back diagonal
  let lean = u < 0.25 ? base.lean : u < 0.55 ? 0.7 + 0.85 * Math.sin(Math.PI * Math.min(1, (u - 0.25) / 0.3 * 2.5) / 2) : base.lean;
  let turn, world, slashing = false;
  if (u < 0.25) {                    // wind up: body coils toward the side, blade held back at the front
    const w = ease(u / 0.25);
    turn = side * 0.9 * w; world = side * 0.1 * w;
  } else if (u < 0.55) {             // spin: the blade whips round the side and across the back; the body follows to 180°
    const a = (u - 0.25) / 0.3, e = easeOut(a);
    world = side * (0.1 + (Math.PI + ARC - 0.1) * e);
    turn = side * (0.9 + (Math.PI - 0.9) * e);
    slashing = Math.abs(world) > 0.6;
  } else {                           // recover: blade back up in front of the body, which settles facing behind
    const a = (u - 0.55) / 0.45, r = 1 - ease(a);
    turn = side * (Math.PI + 0.06 * Math.exp(-5 * a) * Math.sin(a * 12));
    world = turn + side * ARC * r;
  }
  return { sweep: world - turn, lean, turn, sy, reach, slashing };
}

// One dash with u in [0, 1]: a short crouch, a fast low skim over two squares with a hard forward lean, a braking skid.
// `along` runs 0..1 over the whole dash distance.
function dashPose(u) {
  let along = 0, y = 0, sy = 1, tilt = 0;
  if (u < 0.15) {                    // coil
    const a = u / 0.15;
    sy = 1 - 0.16 * Math.sin(a * Math.PI / 2); tilt = 0.1 * a;   // (positive tilt leans back, as in hopPose)
  } else if (u < 0.72) {             // skim: low and fast, leaning into it
    const a = (u - 0.15) / 0.57;
    along = 1 - Math.pow(1 - a, 2.2);
    y = 0.16 * Math.sin(Math.PI * a);
    sy = 0.86 + 0.1 * Math.sin(Math.PI * a);
    tilt = 0.1 * (1 - a) - 0.42 * Math.sin(Math.PI * Math.min(1, a * 1.25));
  } else {                           // brake: the lean snaps back past upright, then settles
    const a = (u - 0.72) / 0.28;
    along = 1;
    sy = 1 - 0.18 * Math.exp(-5 * a) * Math.cos(a * 9);
    tilt = 0.28 * Math.sin(Math.PI * Math.min(1, a * 1.5)) * Math.exp(-2 * a);
  }
  return { along, y, sy, tilt };
}

// One parry with u in [0, 1]; side +1 parries left, -1 right. A wide bash, like swinging a door open: the shield
// cocks back across the body, then sweeps out in a wide arc round the front to that side, its flat face leading the
// way (it turns further than the arc, like a door on its hinge), and holds there braced (the parry window). Then the
// body follows a quarter turn, so the pawn ends facing that way with the shield back in front. `parrying` marks the
// window, when the shield turns blades aside.
const PARRY_ARC = 1.4;
const PARRY_180_EXTRA = 0.7;   // how far past a quarter the 180° block pre-turns (radians)    // how far round the bash carries the shield, in radians from the front (about 80°)
function parryPose(u, side) {
  {  // stretch the hold by PARRY_HOLD seconds: map u on the whole parry back onto the base curve below
    const B = PARRY_BASE, t = u * PARRY;
    const tb = t < 0.36 * B ? t : t < 0.6 * B + PARRY_HOLD ? 0.36 * B + (t - 0.36 * B) * (0.24 * B) / (0.24 * B + PARRY_HOLD) : t - PARRY_HOLD;
    u = Math.min(1, tb / B);
  }
  let world, turn, up, face, out, parrying = false;
  if (u < 0.15) {                    // cock: shield pulled back across the body, face angled away, the body coils
    const a = ease(u / 0.15);
    world = -side * 0.55 * a; turn = -side * 0.12 * a; up = a; face = -side * 0.35 * a; out = -0.06 * a;
  } else if (u < 0.36) {             // bash: a wide arc out round the front, the face swinging ahead like a door
    const a = easeOut((u - 0.15) / 0.21);
    world = side * (-0.55 + (PARRY_ARC + 0.55) * a);
    turn = side * (-0.12 + 0.42 * a);
    face = side * (-0.35 + 0.8 * Math.sin(Math.PI * Math.min(1, a * 1.15)) + 0.6 * a);
    up = 1; out = -0.06 + 0.16 * Math.sin(Math.PI * a) + 0.06 * a; parrying = true;
  } else if (u < 0.6) {              // hold it swung open, braced, with a small settle back from the overshoot
    const a = (u - 0.36) / 0.24;
    world = side * (PARRY_ARC - 0.1 * ease(a)); turn = side * (0.3 + 0.06 * a);
    face = side * 0.25 * (1 - 0.4 * ease(a)); up = 1; out = 0; parrying = true;
  } else {                           // turn: body follows a quarter turn and the shield swings back in front
    const a = ease((u - 0.6) / 0.4);
    const w0 = PARRY_ARC - 0.1;
    world = side * (w0 + (Math.PI / 2 - w0) * a);
    turn = side * (0.36 + (Math.PI / 2 - 0.36) * a); up = 1 - a; face = side * 0.15 * (1 - a); out = 0;
  }
  const k = Math.sin(Math.PI * u);
  return {
    turn, parrying, sy: 1 - 0.06 * up,
    shield: { sweep: world - turn, face, y: SHIELD_REST.y + (SHIELD_GUARD.y - SHIELD_REST.y) * up,
      r: SHIELD_REST.r + (SHIELD_GUARD.r - SHIELD_REST.r) * up + out, tilt: -0.2 * up },
    sword: { sweep: -side * 0.45 * k, lean: -0.35 * k }   // the sword drops back out of the shield's way
  };
}

// An enemy's swing: the player's swing with a longer wind-up (the tell), and the body turns back to its line
// at the end instead of keeping the quarter turn. Returns null once the swing is over.
const ENEMY_SLASH = 0.75 * SWING;   // an enemy's slash and recovery: the player's default swing, so the sandbox's swing lever leaves it alone
let ENEMY_SWING = ENEMY_WINDUP + ENEMY_SLASH;
function enemySwingPose(t, side, W = ENEMY_WINDUP) {
  if (t >= W + ENEMY_SLASH) return null;
  const u = t < W ? 0.25 * t / W : 0.25 + 0.75 * (t - W) / ENEMY_SLASH;
  const s = swingPose(u, side);
  if (!ENEMIES_TURN && u >= 0.55) {                   // recover: unwind the turn so it faces its line again
    const r = 1 - ease((u - 0.55) / 0.45);
    s.turn = side * (Math.PI / 2) * r;
  }
  if (t < W) {            // the tell: the blade trembles as it draws back, and the body coils lower
    const w = t / W;
    s.lean += 0.12 * Math.sin(t * 45) * w; s.sy -= 0.06 * w;
  }
  return s;
}
// The brute's hammer swing, t in seconds: a long, trembling wind-up with the hammer hauled back behind the far
// shoulder, then one heavy sweep round the front from 149° on one side to 149° on the other (every square round it but
// the one straight behind), and a slow recovery. Returns null once it is over.
function bruteSwingPose(t, side, W = BRUTE_WINDUP) {
  if (t >= W + BRUTE_SLASH + BRUTE_RECOVER) return null;
  let world, turn, lean, sy, slashing = false;
  if (t < W) {
    const w = ease(t / W);
    world = -side * BRUTE_ARC * w; turn = -side * 0.45 * w; lean = 0.3 + 0.95 * w; sy = 1 - 0.12 * w;
    lean += 0.1 * Math.sin(t * 40) * w;              // the tell: the hammer shakes as it comes up
  } else if (t < W + BRUTE_SLASH) {
    const a = (t - W) / BRUTE_SLASH, e = Math.pow(a, 1.4);   // heavy: it builds speed through the sweep
    world = side * BRUTE_ARC * (2 * e - 1); turn = side * 0.45 * (2 * e - 1); lean = 1.25; sy = 0.9 + 0.12 * Math.sin(Math.PI * a);
    slashing = true;
  } else {
    const a = ease((t - W - BRUTE_SLASH) / BRUTE_RECOVER);
    world = side * BRUTE_ARC * (1 - a); turn = side * 0.45 * (1 - a); lean = 1.25 * (1 - a); sy = 1;
  }
  return { sweep: world - turn, turn, lean, sy, reach: 0, slashing };
}
const phiOf = dir => Math.atan2(-dir[0], -dir[1]);   // facing angle for a square direction

// ---------- game state ----------

const state = {
  sq: [0, 0],        // pawn square, absolute (x, z) indices
  origin: [0, 0],    // render origin square; kept near the pawn so coordinates stay small
  phi: 0,            // facing: the pawn looks along facingVec(phi); quarter turns only
  act: null,         // { kind: 'hop' | 'dash', dir, t0 } or { kind: 'swing' | 'parry', side, t0 }
  zoomScale: 1, zoomOut: false, camZoom: 1,   // wheel zoom; the button / Z / pinch zoom-out; the eased value in use
  target: [0, 0.6, 0],
  camVel: [0, 0, 0],   // the camera spring's velocity
  taken: 0,
  nextSpawn: 1.5,
  hp: PLAYER_HP,
  stamina: STAMINA, staminaAt: null,   // units left; when the next unit refills (null when full)
  hurtAt: -Infinity,  // when the player was last hit
  chips: [], chipCount: 0,   // chips on the board { k (pool slot), sq, from, t0, off, pull }; this level's chips picked up
  boxes: [],          // this level's cardboard boxes: { k (pool slot), sq, broken }
  levelAt: 0, introUntil: 0,   // when play started (the spikes' beat counts from it); the opening zoom-out's end
  dead: null          // the cut, once the last hit point is gone
};
window.__endless = state; // for tests
const held = new Map();   // held direction keys -> screen direction (0 up, 1 left, 2 down, 3 right)
let followUp = null;       // a second move to run straight after (two swings for BEHIND = 'double')

// Screen direction (0 up, 1 left, 2 down, 3 right) -> the board direction nearest to it as seen on screen
function boardDir(sdir) {
  const [x, z] = facingVec(CAM.yaw + sdir * Math.PI / 2);
  return Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
}
const facingDir = phi => { const [x, z] = facingVec(phi); return [Math.round(x), Math.round(z)]; };
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
// The one legal move toward a screen direction: forward hops or dashes, a side swings or parries that way
function moveToward({ sdir, dash, shield }) {
  const d = boardDir(sdir);
  if (same(d, facingDir(state.phi))) return { kind: dash ? 'dash' : 'hop' };
  if (same(d, facingDir(state.phi + Math.PI / 2))) return { kind: shield ? 'parry' : 'swing', side: 1 };
  if (same(d, facingDir(state.phi - Math.PI / 2))) return { kind: shield ? 'parry' : 'swing', side: -1 };
  if (BEHIND === 'turn') { const kind = shield ? 'parry' : 'swing'; return { kind, side: BEHIND_SIDE[kind], q: 2 }; }
  if (BEHIND === 'double') { followUp = { kind: 'swing', side: 1 }; return { kind: 'swing', side: 1 }; }
  return null;
}

// Enemies: { i, mode: 'off' | 'drop' | 'idle' | 'hop' | 'swing' | 'dying', sq, dir, t0, wait, cut, struck, blocked }
const enemies = Array.from({ length: ENEMIES }, (_, i) => ({ i, type: POOL[i], steel: POOL_STEEL[i], boss: POOL[i] === 'brute', mode: 'off', sq: [0, 0], dir: [0, -1], t0: 0, wait: 0, dirty: true }));
window.__enemies = enemies; // for tests
const sqKey = (x, z) => x + ',' + z;

function occupied() {
  const o = new Set([sqKey(...state.sq)]);
  if (state.act?.kind === 'hop') o.add(sqKey(state.sq[0] + state.act.dir[0], state.sq[1] + state.act.dir[1]));
  if (state.act?.kind === 'dash')
    for (let k = 1; k <= DASH_SQUARES; k++) o.add(sqKey(state.sq[0] + k * state.act.dir[0], state.sq[1] + k * state.act.dir[1]));
  for (const e of enemies) {
    if (e.mode === 'off' || e.mode === 'dying') continue;
    for (const k of enemyClaims(e)) o.add(k);
  }
  return o;
}
// The squares an enemy stands on or is moving into
function enemyClaims(e) {
  const out = [sqKey(...e.sq)], mv = e.mv ?? e.dir;
  if (e.mode === 'hop') out.push(sqKey(e.sq[0] + mv[0], e.sq[1] + mv[1]));
  if (e.mode === 'charge') for (let k = 1; k <= e.chargeN; k++) out.push(sqKey(e.sq[0] + k * e.dir[0], e.sq[1] + k * e.dir[1]));
  if (e.mode === 'jump') out.push(sqKey(e.sq[0] + 2 * e.mv[0], e.sq[1] + 2 * e.mv[1]));
  if (e.mode === 'leap' || e.mode === 'mirage' || e.mode === 'slide') out.push(sqKey(...e.land));
  if (e.mode === 'lunge' || e.mode === 'flee' || e.mode === 'dart') for (const q of e.path) out.push(sqKey(...q));   // the queen's way, so nothing steps into it
  return out;
}

// Squares enemies stand on or are hopping into
function enemySquares(except) {
  const o = new Set();
  for (const e of enemies) {
    if (e.mode === 'off' || e.mode === 'dying' || e === except) continue;
    for (const k of enemyClaims(e)) o.add(k);
  }
  return o;
}

// Stamina: discrete units. Spending one starts the refill clock; each refill restarts it until the bar is full.
function spendStamina(now) {
  state.stamina--;
  if (state.staminaAt === null) state.staminaAt = now + STAMINA_REFILL;
  showStamina();
}
function gainStamina(now) {
  state.stamina = Math.min(STAMINA, state.stamina + 1);
  state.staminaAt = state.stamina < STAMINA ? now + STAMINA_REFILL : null;
  showStamina();
}

// Start (or restart) the level: the player back on its start square, and each enemy dropping in where the level says
// (or waiting for its kill count). While the level select or an intro card is up (state.hold), the enemies stay away.
function respawn(now) {
  Object.assign(state, { dead: null, act: null, hp: PLAYER_HP, hurtAt: now, stamina: STAMINA, staminaAt: null, restore: true, pStunUntil: 0, staggerUntil: 0, knock: null, carry: null, burn: 0 });
  clearQueue(); banner.hidden = true; showHp(); showStamina(); onLevelStart();
}
function startLevel(now) {
  Object.assign(state, { sq: LV.start.sq.slice(), phi: phiOf(LV.start.dir), act: null, dead: null, hp: PLAYER_HP,
    hurtAt: -Infinity, stamina: STAMINA, staminaAt: null, taken: 0, kingDown: false, restore: true, chips: [], chipCount: 0, checkerKills: 0,
    phase: EMPTY ? 'empty' : state.hold || 'play', levelAt: now, introUntil: 0 });
  state.boxes = LV.boxes.map((sq, k) => ({ k, sq, broken: false }));
  clearOil();
  Object.assign(state, { runStart: null, runEnd: null, runHurt: false, lastHp: state.hp, badgeResult: null });
  onLevelStart();
  // a freshly loaded level opens zoomed out on the whole board, then eases in (a restart doesn't)
  if (state.phase === 'play' && state.freshLevel) {
    Object.assign(state, { freshLevel: false, introUntil: now + INTRO_ZOOM, levelAt: now + INTRO_ZOOM, zoomOut: true, introSnap: true });
  }
  clearQueue(); state.staggerUntil = 0; state.pStunUntil = 0; state.knock = null; state.carry = null; arrows.length = 0;
  for (const e of enemies) {
    if (e.mode !== 'off' || e.cut) { e.dirty = true; if (e.cut) e.restore = true; }
    Object.assign(e, { mode: 'off', stunUntil: 0, rested: 0, stuckSince: null, def: null });
  }
  if (state.phase === 'play') {
    const used = new Set();
    for (const d of LV.enemies) {
      const e = enemies.find(e => e.type === d.type && e.steel === !!d.steel && !used.has(e));
      if (!e) continue;
      used.add(e); e.def = d;
      if (!d.after) Object.assign(e, { mode: 'drop', sq: d.sq.slice(), dir: d.dir.slice(), t0: now, wait: rand(0.6, 2.5), dirty: true, hp: maxHp(e), hitBy: null, mounted: hasRider(e), riderFall: null });
    }
  }
  taken.textContent = 0; showHp(); showStamina(); showChips(); showLevel();
}
// The Sandbox's spawn buttons: one enemy of a type drops in on a random free square at least 3 squares from the
// player (in both directions' larger), facing the player. Returns false when every one of that type is out.
function spawnEnemy(type, still, now, steel = false) {
  const riderless = type === 'horse';   // (the Sandbox's name for a knight without a rider; it uses the knight's slot)
  if (riderless) type = 'knight';
  const e = enemies.find(e => e.type === type && e.steel === steel && e.mode === 'off' && !e.cut);
  if (!e) return false;
  const busy = occupied(), [px, pz] = state.sq;
  // 3 or 4 squares from the player, so it lands on screen (anywhere on the 14×14 board, most spawns fell out of view and
  // the buttons looked dead: Jordan, 2026-11-30); farther out only when the ring round the player is full
  const dist = (x, z) => Math.max(Math.abs(x - px), Math.abs(z - pz));
  const open = LV.cells.filter(([x, z]) => walkable(x, z) && !busy.has(sqKey(x, z)) && dist(x, z) >= 3);
  const near = open.filter(([x, z]) => dist(x, z) <= 4), free = near.length ? near : open;
  if (!free.length) return false;
  const sq = free[Math.floor(Math.random() * free.length)], dx = px - sq[0], dz = pz - sq[1];
  const dir = Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz)];
  e.def = { type, steel, sq, dir, still: type === 'checker' ? false : type === 'archer' || type === 'brute' || type === 'knight' || type === 'bishop' || type === 'rook' || type === 'queen' || type === 'king' ? true : still, riderless };
  Object.assign(e, { mode: 'drop', sq: sq.slice(), dir: dir.slice(), t0: now, wait: ewait(0.6, 1.5), stunUntil: 0, rested: 0, stuckSince: null, dirty: true, hp: maxHp(e), hitBy: null, mounted: hasRider(e), riderFall: null });
  return true;
}
function clearEnemies() {
  clearOil();
  for (const e of enemies) {
    if (e.mode !== 'off' || e.cut) { e.dirty = true; if (e.cut) e.restore = true; }
    Object.assign(e, { mode: 'off', stunUntil: 0, rested: 0, stuckSince: null, def: null });
  }
  arrows.length = 0;
}
// An enemy that waits for a kill count drops in on its square, or the nearest free one
function dropIn(e, now) {
  const busy = occupied(), want = e.def.sq;
  let sq = want;
  for (let r = 0; r < Math.max(LV.w, LV.h) && (busy.has(sqKey(...sq)) || !walkable(...sq)); r++)
    sq = [...Array((2 * r + 1) ** 2).keys()].map(k => [want[0] + (k % (2 * r + 1)) - r, want[1] + Math.floor(k / (2 * r + 1)) - r])
      .find(q => walkable(...q) && !busy.has(sqKey(...q))) ?? sq;
  Object.assign(e, { mode: 'drop', sq, dir: e.def.dir.slice(), t0: now, wait: rand(1, 2), stunUntil: 0, rested: 0, stuckSince: null, dirty: true, def: { ...e.def, after: 0 }, hp: maxHp(e), hitBy: null, mounted: hasRider(e), riderFall: null });
  if (e.boss) flash('The brute');
}

// Is the player on the square ahead of this enemy or either front diagonal? (Counts where the player is
// moving to, as well as where it stands.)
function playerSquares() {
  const mine = [sqKey(...state.sq)], a = state.act;
  if (a?.dir) for (let k = 1; k <= (a.kind === 'dash' ? DASH_SQUARES : 1); k++) mine.push(sqKey(state.sq[0] + k * a.dir[0], state.sq[1] + k * a.dir[1]));
  return mine;
}
function playerInFront(e) {
  const threat = threatSquares(e).map(q => sqKey(...q));
  return playerSquares().some(m => threat.includes(m));
}
// Which way an enemy swings: toward the front diagonal the player is on (a left swing covers front, left diagonal and
// left), or ENEMY_SWING_SIDE when the player is straight ahead. Where the player stands counts before where it is going.
function enemySwingSide(e) {
  const threat = threatSquares(e), keys = threat.map(q => sqKey(...q));
  for (const m of playerSquares()) {
    const q = threat[keys.indexOf(m)];
    if (!q) continue;
    const lateral = (q[0] - e.sq[0]) * e.dir[1] - (q[1] - e.sq[1]) * e.dir[0];   // > 0: on its left
    return lateral > 0 ? 1 : lateral < 0 ? -1 : ENEMY_SWING_SIDE;
  }
  return ENEMY_SWING_SIDE;
}

let ESPEED = 1;   // the sandbox's enemy speed: > 1 moves faster
const ewait = (a, b) => rand(a, b) / ESPEED;
const hopLength = e => (e.type === 'checker' ? CHECKER_HOP / ESPEED : ENEMY_HOP) * (e.slow ?? 1);
// A checker steps one square diagonally forward, onto the front diagonal nearer the player (or the other, if that one is
// taken); with neither open it turns round (PLACEHOLDER: crowning into a king that moves both ways is for later)
function checkerStep(e, now) {
  const side = [-e.dir[1], e.dir[0]], busy = occupied();
  const diags = [1, -1].map(k => [e.dir[0] + k * side[0], e.dir[1] + k * side[1]])
    .map(d => ({ d, sq: [e.sq[0] + d[0], e.sq[1] + d[1]] }))
    .sort((a, b) => Math.hypot(a.sq[0] - state.sq[0], a.sq[1] - state.sq[1]) - Math.hypot(b.sq[0] - state.sq[0], b.sq[1] - state.sq[1]));
  const go = diags.find(c => walkable(...c.sq) && !busy.has(sqKey(...c.sq)));
  if (go) Object.assign(e, { mode: 'hop', t0: now, mv: go.d, slow: slowOff(e, now) });
  else if (diags.every(c => !inBoard(...c.sq) || solid(...c.sq))) Object.assign(e, { mode: 'turn', t0: now, turnFrom: phiOf(e.dir), turnBy: Math.PI, dir: [-e.dir[0], -e.dir[1]] });
  else { e.t0 = now; e.wait = CHECKER_STEP / ESPEED / 2; }   // blocked by a piece for now: try again soon
}
// The front diagonal the player is on (a checker's jump goes along it)
function checkerTarget(e) {
  const side = [-e.dir[1], e.dir[0]], mine = playerSquares();
  for (const k of [1, -1]) { const d = [e.dir[0] + k * side[0], e.dir[1] + k * side[1]]; if (mine.includes(sqKey(e.sq[0] + d[0], e.sq[1] + d[1]))) return d; }
  return [e.dir[0] + side[0], e.dir[1] + side[1]];
}
// A checker whose jump has nowhere to land bursts there like a kill; it isn't one of the player's kills (PLACEHOLDER)
function selfDestruct(e, land, now) {
  const [x, z] = toRender(land), ep = enemyPose(e, now);
  knockChunk({ rows: e.rows, owner: e, part: `e${e.i}`, A: ep.A, o: EREST(e.i), P: [x, 0, z], hit: [x, 0.1, z], dir: [e.mv[0], 0, e.mv[1]], r: 99, now, burst: BOX_BURST });
  e.cut = arrowCut([x, 0, z], ep.phi, [e.mv[0], 0, e.mv[1]], now); e.mode = 'dying'; e.t0 = now; e.dirty = true; e.sq = land;
}
const swingLength = e => e.boss ? BRUTE_WINDUP * tellK(e) + BRUTE_SLASH + BRUTE_RECOVER : windupOf(e) + ENEMY_SLASH;
// ---- the knight ----
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
const knightPace = e => e.mounted ? 1 : KNIGHT_FAST;
// Where it may land: a chess move onto a walkable square no enemy holds, nearest the player first; the player's own
// square most of all (Jordan, 2026-11-30: it lands on you and knocks you off it)
function knightDests(e) {
  const busy = enemySquares(e), d2 = q => (q[0] - state.sq[0]) ** 2 + (q[1] - state.sq[1]) ** 2;
  return KNIGHT_MOVES.map(([a, b]) => [e.sq[0] + a, e.sq[1] + b])
    .filter(q => walkable(...q) && !busy.has(sqKey(...q))).sort((p, q) => d2(p) - d2(q));
}
// The player on the knight's landing square is shoved off it: aside of the way it came in if it can, else to any free
// square round it (it always moves; with none free it stays, PLACEHOLDER)
function displacePlayer(e, now) {
  knockAside(e.minor, now);
  if (!same(state.sq, e.sq)) return;
  const busy = enemySquares(e), ring = [[e.minor[0], e.minor[1]], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const d = ring.find(([a, b]) => walkable(e.sq[0] + a, e.sq[1] + b) && !busy.has(sqKey(e.sq[0] + a, e.sq[1] + b)));
  if (!d) return;
  const q = [e.sq[0] + d[0], e.sq[1] + d[1]], a = state.act;
  if (a && (a.kind === 'swing' || a.kind === 'parry')) state.phi += turnOf(a);
  state.act = null; state.carry = null;
  state.knock = { dx: (state.sq[0] - q[0]) * SQ, dz: (state.sq[1] - q[1]) * SQ, t0: now, dur: 0.18 };
  state.sq = q;
}
// The L's two legs: 2 squares along `major`, then 1 along `minor`
function knightLegs(from, to) {
  const dx = to[0] - from[0], dz = to[1] - from[1];
  return Math.abs(dx) === 2 ? { major: [Math.sign(dx), 0], minor: [0, Math.sign(dz)] } : { major: [0, Math.sign(dz)], minor: [Math.sign(dx), 0] };
}
// Where along its L the knight is, k from 0 to 1 (squares, fractional): the straight run eases into the side step
function knightPath(e, k) {
  const a = 2 * ease(Math.min(1, k / 0.7)), b = ease(Math.max(0, Math.min(1, (k - 0.45) / 0.55)));
  return [e.from[0] + a * e.major[0] + b * e.minor[0], e.from[1] + a * e.major[1] + b * e.minor[1]];
}
// A hit knight leaps away at once (Jordan, 2026-11-30): to the open L-square farthest from the player, without a tell;
// the leap away rams nobody. Boxed in, it stays.
function knightFlee(e, now) {
  const to = knightDests(e).filter(q => !same(q, state.sq)).pop();
  if (!to) return;
  Object.assign(e, { mode: 'leap', t0: now, from: e.sq.slice(), land: to, ...knightLegs(e.sq, to), turnFrom: phiOf(e.dir), struck: true, blocked: false, flee: true });
}
// The third hit knocks the rider off: it falls onto a free square beside the knight (straight sides first) and gets
// up as a marching spear pawn facing away (PLACEHOLDER), once its fall is over
function unseat(e, now) {
  e.mounted = false;
  const busy = occupied(), ring = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const off = ring.find(([a, b]) => walkable(e.sq[0] + a, e.sq[1] + b) && !busy.has(sqKey(e.sq[0] + a, e.sq[1] + b)));
  e.riderFall = { t0: now, sq: off ? [e.sq[0] + off[0], e.sq[1] + off[1]] : null, done: false };
  if (e.mode === 'swing') Object.assign(e, { mode: 'idle', t0: now, rested: now + KNIGHT_REST * KNIGHT_FAST * paceOf(e) });
}
function riderGetsUp(e, now) {
  const f = e.riderFall; f.done = true;
  if (!f.sq) return;   // nowhere to land: it is lost (PLACEHOLDER)
  const r = enemies.find(x => x.type === 'spear' && x.steel === e.steel && x.mode === 'off' && !x.cut && !x.def?.after);   // a spear pawn (Jordan), steel off a steel knight
  if (!r) return;
  const dx = f.sq[0] - e.sq[0], dz = f.sq[1] - e.sq[1];
  const dir = Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
  r.def = { type: 'spear', steel: e.steel, sq: f.sq.slice(), dir, still: false, rider: true, seek: e.def?.seek, sworn: e.def?.sealed || e.def?.sworn };
  Object.assign(r, { mode: 'drop', sq: f.sq.slice(), dir, t0: now - 0.4, wait: ewait(0.4, 1), stunUntil: 0, rested: now + 0.6, stuckSince: null, dirty: true, hp: maxHp(r), hitBy: null });
}
function stepKnight(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  if (e.riderFall && !e.riderFall.done && now - e.riderFall.t0 >= RIDER_FALL) riderGetsUp(e, now);
  const pace = knightPace(e);
  if (e.mode === 'drop' && now - e.t0 >= 0.75) Object.assign(e, { mode: 'idle', t0: now, rested: now + KNIGHT_REST * pace * paceOf(e) });
  if (e.mode === 'leap' && now - e.t0 >= KNIGHT_LEAP) {
    Object.assign(e, { sq: e.land.slice(), dir: e.minor.slice(), t0: now });
    if (same(state.sq, e.sq) && !state.dead) displacePlayer(e, now);   // the player is still on its landing square
    if (e.mounted) {   // the rider strikes on the side the player is on
      const lat = (state.sq[0] - e.sq[0]) * -e.dir[1] + (state.sq[1] - e.sq[1]) * e.dir[0];   // > 0: on its right
      Object.assign(e, { mode: 'swing', side: lat > 0 ? 1 : lat < 0 ? -1 : Math.random() < 0.5 ? 1 : -1, struck: false, blocked: false });
    }
    else Object.assign(e, { mode: 'idle', rested: now + KNIGHT_REST * pace * paceOf(e) });
  }
  if (e.mode === 'swing' && now - e.t0 >= riderSwingLength(e)) Object.assign(e, { mode: 'idle', t0: now, rested: now + KNIGHT_REST * pace * paceOf(e) });
  if (e.mode === 'idle') {
    if (now < (e.stunUntil ?? 0) || introActive(now) || SANDBOX_ON && tune.freeze) { e.rested = Math.max(e.rested ?? 0, now + 0.3); return true; }
    if (!state.dead && state.phase !== 'won' && now >= (e.rested ?? 0)) Object.assign(e, { mode: 'ktell', t0: now });
  }
  if (e.mode === 'ktell' && now - e.t0 >= KNIGHT_TELL * pace * tellK(e)) {
    const to = knightDests(e)[0];
    if (!to) Object.assign(e, { mode: 'idle', t0: now, rested: now + 0.3 });   // boxed in: it waits
    else Object.assign(e, { mode: 'leap', t0: now, from: e.sq.slice(), land: to, ...knightLegs(e.sq, to), turnFrom: phiOf(e.dir), struck: false, blocked: false, flee: false });
  }
  return true;
}
// ---- the bishop ----
// The squares of a diagonal from the bishop out to the board's edge, a wall or a box (over pits, as arrows fly)
function diagonalLine(e, d) {
  const out = [];
  for (let k = 1; k <= DIAG_MAX; k++) {
    const q = [e.sq[0] + k * d[0], e.sq[1] + k * d[1]];
    if (!inBoard(...q) && !LV.pitSet?.has(sqKey(...q)) || solid(...q)) break;
    out.push(q);
  }
  return out;
}
// The diagonal that passes nearest the player (either one when two tie); PLACEHOLDER: it attacks whether or not the player is on it
function bishopAim(e) {
  const off = d => Math.min(...diagonalLine(e, d).map(q => Math.hypot(q[0] - state.sq[0], q[1] - state.sq[1])));
  return DIAGONALS.filter(d => diagonalLine(e, d).length).map(d => ({ d, off: off(d), r: Math.random() })).sort((a, b) => a.off - b.off || a.r - b.r)[0]?.d ?? null;
}
// Every dash open to it: a diagonal and how many squares along it. It jumps over pits and pieces, but never lands on a
// square anyone holds or is moving onto, the player included (Jordan, 2026-12-24)
function mirageOptions(e) {
  const busy = occupied();
  return DIAGONALS.flatMap(d => { const line = diagonalLine(e, d);
    return line.map((q, k) => ({ d, n: k + 1, end: q, path: line.slice(0, k + 1), hits: line.slice(0, k + 1).some(s => same(s, state.sq)) })); })
    .filter(o => walkable(...o.end) && !busy.has(sqKey(...o.end)));
}
const anyOf = list => list[Math.floor(Math.random() * list.length)];
// The dash it chooses to make (PLACEHOLDER): through the player to a free square beyond when there is one, else 3 or more squares
// down the diagonal nearest the player
function mirageAttack(e) {
  const all = mirageOptions(e), past = all.filter(o => o.hits), aim = bishopAim(e);
  const near = all.filter(o => aim && same(o.d, aim)), far = near.filter(o => o.n >= 3);
  return anyOf([past, far, near, all].find(l => l.length) ?? []);
}
// The dash a hit sets off (PLACEHOLDER): away, 4 or more squares from the player if it can, not through the player unless
// that is its only way out. It still hits every square on its path.
function mirageEscape(e) {
  const all = mirageOptions(e), clear = all.filter(o => !o.hits), pool = clear.length ? clear : all;
  const dist = o => Math.max(Math.abs(o.end[0] - state.sq[0]), Math.abs(o.end[1] - state.sq[1])), far = pool.filter(o => dist(o) >= 4), top = Math.max(...pool.map(dist));
  return anyOf(far.length ? far : pool.filter(o => dist(o) === top));
}
function startMirage(e, o, now) {
  Object.assign(e, { mode: 'mirage', t0: now, aim: o.d, line: o.path, land: o.end, dashAt: now + BISHOP_DASH_COOLDOWN * paceOf(e),
    rush: { from: e.sq.slice(), d: o.d, n: o.n, t0: now, per: BISHOP_DASH_SQ, damage: BISHOP_DASH_DAMAGE, struck: false, done: false } });
}
// A hit bishop dashes at once, whatever its cooldown (Jordan, 2026-12-24)
function bishopHit(e, now) { const o = mirageEscape(e); if (o) startMirage(e, o, now); }
const rushTime = e => e.rush.n * e.rush.per;
function stepBishop(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  const rest = { mode: 'idle', t0: now, rested: now + BISHOP_REST * paceOf(e) };
  if (e.mode === 'drop') e.rush = e.aim = e.line = e.did = null;   // a new life: nothing left over from the last
  if (e.mode === 'drop' && now - e.t0 >= 0.75) Object.assign(e, rest, { dashAt: now + BISHOP_DASH_COOLDOWN * paceOf(e) });
  if (e.mode === 'mirage' && now - e.t0 >= rushTime(e)) Object.assign(e, rest, { sq: e.land.slice(), did: 'dash' });
  if (e.mode === 'boltTell' && now - e.t0 >= BISHOP_BOLT_TELL * tellK(e)) { fireShot(e, now); Object.assign(e, rest, { did: e.shot.kind }); }
  if (e.mode === 'mirageTell' && now - e.t0 >= BISHOP_DASH_TELL * tellK(e)) {   // down the path it showed; a piece now on the landing square stops it short
    const busy = occupied(); let n = e.line.length;
    while (n > 0 && (!walkable(...e.line[n - 1]) || busy.has(sqKey(...e.line[n - 1])))) n--;
    if (n) startMirage(e, { d: e.aim, n, end: e.line[n - 1], path: e.line.slice(0, n) }, now);
    else Object.assign(e, rest);
  }
  if (e.mode === 'idle') {
    if (now < (e.stunUntil ?? 0) || introActive(now) || SANDBOX_ON && tune.freeze) { e.rested = Math.max(e.rested ?? 0, now + 0.3); return true; }
    if (state.dead || state.phase === 'won' || now < (e.rested ?? 0)) return true;
    const dash = now >= (e.dashAt ?? 0) && mirageAttack(e), shot = !dash && shotPlan(e);
    if (dash) Object.assign(e, { mode: 'mirageTell', t0: now, turnFrom: bishopPhi(e), aim: dash.d, line: dash.path });
    else if (shot) Object.assign(e, { mode: 'boltTell', t0: now, turnFrom: bishopPhi(e), shot, aim: shot.aim, line: shot.line });
  }
  return true;
}
const bishopPhi = e => phiOf(e.aim ?? e.dir);
// A bolt flies as an arrow does (see stepArrows), but diagonally, faster, and a parry sends it straight back (PLACEHOLDER)
const freeBolt = () => { const used = new Set(arrows.filter(a => a.bolt).map(a => a.k)); return [...Array(BOLT_SLOTS).keys()].find(k => !used.has(k)); };
function fireBolt(e, now, dir = e.aim) {
  const k = freeBolt();
  if (k === undefined) return;   // (never at these rests: a bolt is off the board long before the next)
  arrows.push({ k, bolt: true, sq: [e.sq[0] + 0.45 * dir[0], e.sq[1] + 0.45 * dir[1]], dir: dir.slice(), speed: BISHOP_BOLT_SPEED, reflected: false, t0: now, at: now, steel: !!e.steel });
}
// ---- the bishop's two ranged attacks (see BISHOP_PATTERN) ----
const boltPasses = (x, z) => (inBoard(x, z) || LV.pitSet?.has(sqKey(x, z))) && !solid(x, z);
// One ember of the spread: how far it flies, and the squares it hits, those whose middle it passes near, until a wall, a box or the edge stops it
function rayLine(sq, d) {
  const out = new Map(), u = norm([d[0], 0, d[1]]); let s = 0.45 * Math.SQRT2;
  for (; s < 40; s += 0.05) {
    const x = sq[0] + u[0] * s, z = sq[1] + u[2] * s, q = [Math.round(x), Math.round(z)];
    if (!boltPasses(...q)) break;
    for (const [i, j] of [[0, 0], ...WAYS8]) { const c = [q[0] + i, q[1] + j]; if (!same(c, sq) && boltPasses(...c) && Math.hypot(c[0] - x, c[1] - z) < SPREAD_R) out.set(sqKey(...c), c); }
  }
  return { line: [...out.values()], len: s };
}
// The attack it will make next: { kind, aim (the way it faces), line (every square it will hit), and what to fire }
function shotPlan(e) {
  const past = e.past ?? [], kind = BISHOP_PATTERN || (past[0] === past[1] && past[0] ? 3 - past[0] : anyOf([1, 2]));   // PLACEHOLDER: at random, never three the same running
  e.past = [kind, past[0]];
  const aim = bishopAim(e);
  if (kind === 1 || !aim) return aim && { kind, aim, line: diagonalLine(e, aim) };
  // the knight fan (Jordan, 2026-12-24): the diagonal, and a knight's step to either side. All as long as a diagonal step, so they fly at one speed
  const f = Math.sqrt(2 / 5), dirs = [[2 * f * aim[0], f * aim[1]], aim, [f * aim[0], 2 * f * aim[1]]], rays = dirs.map(d => rayLine(e.sq, d)), seen = new Map();
  for (const r of rays) for (const q of r.line) seen.set(sqKey(...q), q);
  return { kind, dirs, lens: rays.map(r => r.len), aim, line: [...seen.values()] };
}
function fireShot(e, now) {
  if (e.shot.kind === 1) state.beams = [...state.beams.filter(b => b.e !== e), { e, from: e.sq.slice(), d: e.aim, n: e.line.length, t0: now, struck: false, cut: null }];
  else for (const d of e.shot.dirs) fireBolt(e, now, d);
}
// A laser burns its whole diagonal at once for BEAM_LIFE: 1 damage, once. A parry stops it at the shield and sends it back
// into the bishop (PLACEHOLDER, as a parried bolt); a dash passes through it
function stepBeams(prevNow, now, stage, rig) {
  state.beams = state.beams.filter(b => now - b.t0 < BEAM_LIFE + 0.12);
  if (state.dead || state.phase === 'won') return;
  const STEPS = stepsFor(now - prevNow);
  for (const b of state.beams) for (let s = 1; s <= STEPS && !b.struck; s++) {
    const tm = prevNow + (now - prevNow) * s / STEPS;
    if (tm < b.t0 || tm > b.t0 + BEAM_LIFE) continue;
    const p = pose(tm);
    for (let k = 0.45; k <= b.n + 0.45; k += 0.05) {
      const [x, z] = toRender([b.from[0] + k * b.d[0], b.from[1] + k * b.d[1]]);
      if (Math.hypot(x - p.x, z - p.z) > 1.4) continue;
      const at = [x, ARROW_Y, z];
      if (p.parrying && touchesShield(p, at, 0.07)) {
        b.struck = true; b.cut = k; flash('Parried'); juice('parry'); parryBurst(p);
        if (LIVE.includes(b.e.mode)) hazardHit(b.e, [-b.d[0], 0, -b.d[1]], tm, stage, rig);
        break;
      }
      if (!touchesPawn(p, at, 0.07)) continue;
      if (dashing(tm) || tm - state.hurtAt < INVULN) break;
      b.struck = true;
      state.hurtAt = tm; state.hp -= godMode() ? 0 : BISHOP_BOLT_DAMAGE * dmgK(b.e); juice('hurt'); showHp(); clearQueue(); state.staggerUntil = tm + HIT_STAGGER;
      if (state.hp > 0) { flash('Hit'); break; }
      const dir = norm([b.d[0], 0, b.d[1]]);
      knockChunk({ rows: state.pawnRows, owner: 'pawn', part: 'pawn', A: p.A, o: [0, 0, 0], P: [p.x, p.y, p.z], hit: at, dir, r: CHUNK.playerR, now: tm });
      killPlayerBy(null, 0, p, stage, tm, arrowCut([p.x, 0, p.z], p.phi, dir, tm));
      return;
    }
  }
}
// ---- the rook ----
// The squares it can slide over one way: up to a wall, box, pit, the goal or the edge. Pieces don't stop it: it runs them
// down (Jordan, 2026-12-24)
function rookLine(e, d) {
  const out = [];
  for (let k = 1; k <= ROOK_MAX; k++) {
    const q = [e.sq[0] + k * d[0], e.sq[1] + k * d[1]];
    if (!walkable(...q)) break;
    out.push(q);
  }
  return out;
}
// How much of a slide it can make: it may not come to rest on another enemy's square (PLACEHOLDER: it stops short of that one)
function rookStop(e, line) {
  const busy = enemySquares(e); let n = line.length;
  while (n > 0 && (!walkable(...line[n - 1]) || busy.has(sqKey(...line[n - 1])))) n--;
  return line.slice(0, n);
}
// Its next slide: at and through a player it can see down a row or column (PLACEHOLDER: on either axis), else a random way and
// distance, turning onto the other axis from its last slide when it can (Jordan, 2026-12-24)
function rookMove(e) {
  const lines = [UP, DOWN, LEFT, RIGHT].map(d => ({ d, line: rookLine(e, d) })).filter(l => rookStop(e, l.line).length);
  for (const { d, line } of lines) { const k = line.findIndex(q => same(q, state.sq)); if (k >= 0) { const path = rookStop(e, line.slice(0, k + 1 + ROOK_PAST)); if (path.length) return { d, charge: true, path }; } }
  const turns = e.last ? lines.filter(l => !l.d[0] !== !e.last[0]) : lines, l = anyOf(turns.length ? turns : lines), path = l && anyOf(l.line.map((_, k) => l.line.slice(0, k + 1)).filter(p => rookStop(e, p).length === p.length));
  return l && { d: l.d, charge: false, path };
}
function stepRook(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  const rest = { mode: 'idle', t0: now, rested: now + ROOK_REST * paceOf(e) };
  if (e.mode === 'drop') { e.rush = e.line = e.last = null; e.moves = 0; e.eruptAt = -9; if (now - e.t0 >= 0.75) Object.assign(e, rest); }
  if (e.mode === 'slide') {   // oil on each square as it crosses it, the one it set off from included
    const r = e.rush, k = Math.min(r.n, Math.round((now - r.t0) / r.per));
    while (r.oiled < k) { r.oiled++; addOil([r.from[0] + r.oiled * r.d[0], r.from[1] + r.oiled * r.d[1]], now); }
    if (now - e.t0 >= rushTime(e)) {   // a full rest only after the burst's last move
      e.moves = (e.moves ?? 0) + 1; const more = e.moves < ROOK_BURST; if (!more) e.moves = 0;
      Object.assign(e, rest, { sq: e.land.slice(), last: r.d }, more && { rested: now + ROOK_GAP * paceOf(e) });
    }
  }
  if (e.mode === 'slideTell' && now - e.t0 >= ROOK_TELL * tellK(e)) {   // down the path it showed, short of a piece now on the last square
    const n = rookStop(e, e.line).length;
    if (n) Object.assign(e, { mode: 'slide', t0: now, land: e.line[n - 1], line: e.line.slice(0, n),
      rush: { from: e.sq.slice(), d: e.aim, n, t0: now, per: (e.charging ? ROOK_CHARGE_SQ : ROOK_SLIDE_SQ) / ESPEED, damage: ROOK_DAMAGE, struck: false, done: false, oiled: -1, ran: new Set([e]) } });
    else Object.assign(e, rest);
  }
  if (e.mode === 'idle') {
    if (now < (e.stunUntil ?? 0) || introActive(now) || SANDBOX_ON && tune.freeze) { e.rested = Math.max(e.rested ?? 0, now + 0.3); return true; }
    if (state.dead || state.phase === 'won' || now < (e.rested ?? 0)) return true;
    const m = rookMove(e);
    if (m) Object.assign(e, { mode: 'slideTell', t0: now, aim: m.d, line: m.path, charging: m.charge });
  }
  return true;
}
// ---- the queen ----
const WAYS8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
// The squares she sees one way: up to a wall, box, pit, the goal, the edge or a piece (the player doesn't hide what is behind
// them: PLACEHOLDER). `busy`: the other enemies' squares
function queenLine(e, d, busy = enemySquares(e)) {
  const out = [];
  for (let q = [e.sq[0] + d[0], e.sq[1] + d[1]]; walkable(...q) && !busy.has(sqKey(...q)); q = [q[0] + d[0], q[1] + d[1]]) out.push(q);
  return out;
}
const queenSight = e => { const busy = enemySquares(e); return WAYS8.flatMap(d => queenLine(e, d, busy)); };
// Her attack, if the player is within one square of what she sees: the way, and the squares she flies over, the last of them next to
// the player and past them where there is room (else short of them; with none, she swings from where she stands)
function queenPlan(e) {
  const busy = enemySquares(e), you = new Set(playerSquares()), all = [];
  for (const d of WAYS8) {
    const line = queenLine(e, d, busy);
    if (!line.some(q => cheb(q, state.sq) <= 1)) continue;
    const n = line.findLastIndex(q => cheb(q, state.sq) === 1 && !you.has(sqKey(...q))) + 1;
    if (!n && cheb(e.sq, state.sq) > 1) continue;
    const l = n ? line[n - 1] : e.sq, past = n && (l[0] - state.sq[0]) * d[0] + (l[1] - state.sq[1]) * d[1] > 0;
    all.push({ d, path: line.slice(0, n), score: (past ? 2 : 0) + (line.some(q => same(q, state.sq)) ? 1 : 0) });
  }
  const top = Math.max(...all.map(o => o.score));
  return anyOf(all.filter(o => o.score === top));
}
// Flying off: a random way, a random distance, 2 squares or more where there is room; never through the player
function queenFlee(e) {
  const busy = enemySquares(e), you = new Set(playerSquares());
  const ways = WAYS8.map(d => { const line = queenLine(e, d, busy), k = line.findIndex(q => you.has(sqKey(...q))); return { d, line: k < 0 ? line : line.slice(0, k) }; }).filter(w => w.line.length);
  const far = ways.filter(w => w.line.length >= 2), w = anyOf(far.length ? far : ways);
  if (!w) return null;
  const n = Math.min(w.line.length, 2) + Math.floor(Math.random() * Math.max(1, w.line.length - 1));
  return { d: w.d, path: w.line.slice(0, n) };
}
const queenSwing = e => (QUEEN_WINDUP * tellK(e) + QUEEN_SLASH + QUEEN_RECOVER) * e.quick;
const queenFlight = e => Math.max(0.12, e.path.length * QUEEN_SQ * e.quick);
// e.quick: her pace, fixed as each move starts; e.left: swings still to make before she pauses
function stepQueen(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  const quick = e.hp <= QUEEN_FAST_HP ? QUEEN_FAST : 1;
  const swing = () => Object.assign(e, { mode: 'swing', t0: now, quick, swung: true, side: Math.random() < 0.5 ? 1 : -1, struck: false, blocked: false, turnFrom: e.face, face: phiOf([state.sq[0] - e.sq[0], state.sq[1] - e.sq[1]]) });
  const tell = o => Object.assign(e, { mode: 'queenTell', t0: now, quick, turnFrom: e.face, face: o.path.length ? phiOf(o.d) : phiOf([state.sq[0] - e.sq[0], state.sq[1] - e.sq[1]]) });
  if (e.mode === 'drop') { Object.assign(e, { face: phiOf(e.dir), quick: 1, left: 0, path: [], blocked: false }); if (now - e.t0 >= 0.75) Object.assign(e, { mode: 'idle', t0: now }); return true; }
  if (e.mode === 'queenTell' && now - e.t0 >= QUEEN_TELL * tellK(e) * e.quick) {   // where the player is now, not where they were
    const o = queenPlan(e);
    if (!o) Object.assign(e, { mode: e.swung ? 'poise' : 'idle', t0: now });
    else if (!o.path.length) swing();
    else {
      const at = o.path.findIndex(q => same(q, state.sq)), busy = enemySquares(e), side = [[-o.d[1], o.d[0]], [o.d[1], -o.d[0]]];
      const open = side.find(s => at >= 0 && walkable(state.sq[0] + s[0], state.sq[1] + s[1]) && !busy.has(sqKey(state.sq[0] + s[0], state.sq[1] + s[1]))) ?? side[0];
      Object.assign(e, { mode: 'lunge', t0: now, quick, aim: o.d, path: o.path, turnFrom: e.face, face: phiOf(o.d), swerve: at < 0 ? null : { k: at + 1, way: norm([open[0], 0, open[1]]) } });
    }
  }
  if ((e.mode === 'lunge' || e.mode === 'flee') && now - e.t0 >= queenFlight(e)) {
    e.sq = e.path[e.path.length - 1].slice(); e.minor = [e.aim[0], e.aim[0] ? 0 : e.aim[1]];
    if (same(state.sq, e.sq)) displacePlayer(e, now);
    if (e.mode === 'lunge') swing(); else Object.assign(e, { mode: 'idle', t0: now, rested: now + QUEEN_REST * paceOf(e) * quick });
  }
  if (e.mode === 'swing') {
    if (e.blocked) Object.assign(e, { mode: 'poise', t0: e.stunUntil, left: 0 });   // the stun first, then the whole pause (Jordan, 2026-12-24); PLACEHOLDER: it ends a double
    else if (now - e.t0 >= queenSwing(e)) {
      e.left--;
      const again = e.left > 0 && !state.dead && queenPlan(e);
      if (again) tell(again); else Object.assign(e, { mode: 'poise', t0: now });
    }
  }
  if (e.mode === 'poise' && now - e.t0 >= QUEEN_PAUSE && !(SANDBOX_ON && tune.freeze)) {
    const o = queenFlee(e); e.blocked = false;
    if (o) Object.assign(e, { mode: 'flee', t0: now, quick, aim: o.d, path: o.path, turnFrom: e.face, face: phiOf(o.d), swerve: null });
    else Object.assign(e, { mode: 'idle', t0: now, rested: now + QUEEN_REST * paceOf(e) * quick });
  }
  if (e.mode === 'idle') {
    if (now < (e.stunUntil ?? 0) || introActive(now) || SANDBOX_ON && tune.freeze) { e.rested = Math.max(e.rested ?? 0, now + 0.3); return true; }
    if (state.dead || state.phase === 'won' || now < (e.rested ?? 0)) return true;
    const o = queenPlan(e);
    if (o) { e.left = e.hp <= QUEEN_TWICE_HP ? 2 : 1; e.swung = false; tell(o); }
  }
  return true;
}
// ---- hot oil ----
// state.oil: { sq, t0, k (its drawn slot) }, one a square (fresh oil replaces old); state.lobs: { from, to, t0, k }
const oilAge = (o, now) => now - o.t0;
const oilBurns = (o, now) => oilAge(o, now) < OIL_BURN, oilSlick = (o, now) => !oilBurns(o, now) && oilAge(o, now) < OIL_BURN + OIL_SLICK;
const STANDING = ['idle', 'swing', 'turn', 'draw', 'aim', 'recover', 'tell', 'ktell', 'boltTell', 'mirageTell', 'queenTell', 'poise', 'cloaked', 'reveal', 'rangerTell', 'lob', 'level'];   // modes with a piece on its square, not in the air or rushing
// An enemy's hop off a slick square is slowed as the player's is (hopLength); PLACEHOLDER: charges, jumps and leaps aren't
const MARSH_SLOW = 1.75;   // PLACEHOLDER: as slick oil. Marsh slows everyone's hops the way that does (Jordan)
const slowAt = (sq, now) => { const o = oilAt(sq); return Math.max(o && oilSlick(o, now) ? OIL_SLOW : 1, LV.marshSet?.has(sqKey(...sq)) ? MARSH_SLOW : 1); };
const slowOff = (e, now) => slowAt(e.sq, now);
const oilAt = sq => state.oil?.find(o => same(o.sq, sq));
function clearOil() { state.beams = []; state.bombs = []; state.oil = []; state.lobs = []; state.burn = 0; }
function addOil(sq, now) {
  if (!OIL_SLOTS || !walkable(...sq)) return;   // never on a wall, box, pit or the goal
  state.oil = state.oil.filter(o => !same(o.sq, sq));
  if (state.oil.length >= OIL_SLOTS) state.oil.shift();   // (the oldest goes)
  const used = new Set(state.oil.map(o => o.k));
  state.oil.push({ sq: sq.slice(), t0: now, k: [...Array(OIL_SLOTS).keys()].find(k => !used.has(k)) });
}
// A hit rook erupts: oil on the 8 squares round it at once, and lobs onto random squares farther out
function rookErupts(e, now) {
  const at = e.mode === 'slide' ? e.rush.from.map((v, i) => v + Math.min(e.rush.n, Math.round((now - e.rush.t0) / e.rush.per)) * e.rush.d[i]) : e.sq;
  e.eruptAt = now;
  const far = [];
  for (let dz = -ROOK_RADIUS; dz <= ROOK_RADIUS; dz++) for (let dx = -ROOK_RADIUS; dx <= ROOK_RADIUS; dx++) {
    const q = [at[0] + dx, at[1] + dz], d = Math.max(Math.abs(dx), Math.abs(dz));
    if (d === 1) addOil(q, now); else if (d > 1 && walkable(...q)) far.push(q);
  }
  for (let n = 0; n < ROOK_LOBS && far.length; n++) {
    const used = new Set(state.lobs.map(l => l.k)), k = [...Array(LOB_SLOTS).keys()].find(k => !used.has(k));
    if (k === undefined) break;
    state.lobs.push({ from: at.slice(), to: far.splice(Math.floor(Math.random() * far.length), 1)[0], t0: now, k });
  }
}
// Each frame: lobs land, spent oil goes, and burning oil under the player costs 1 HP for each full second of contact. The
// contact time drains away off the fire at the rate it built up (PLACEHOLDER); in the air or dashing there is no contact.
// A burn gives no i-frames and no stagger, or the fire would shield the player from the rook.
function stepOil(prevNow, now, stage, rig) {
  if (!OIL_SLOTS) return;
  state.lobs = state.lobs.filter(l => { if (now - l.t0 < OIL_LOB) return true; addOil(l.to, l.t0 + OIL_LOB); return false; });
  state.oil = state.oil.filter(o => oilAge(o, now) < OIL_BURN + OIL_SLICK + OIL_FADE);
  if (state.dead || state.phase !== 'play') return;
  // contact time after this frame, for one standing on square sq (null: in the air); it counts the part of the frame spent on
  // the fire, so the whole 2 s count at any frame rate
  const heat = (was, sq) => { const o = sq && oilAt(sq), lit = o ? Math.max(0, Math.min(now, o.t0 + OIL_BURN) - Math.max(prevNow, o.t0)) : 0;
    return Math.max(0, (was ?? 0) + (lit || prevNow - now)); };
  // enemies burn the same way (Jordan, 2026-12-24: oil is a neutral hazard), all but rooks
  for (const e of enemies) {
    if (e.type === 'rook' || e.type === 'king') continue;   // (PLACEHOLDER: only the player's blade hurts a king)
    if (e.mode === 'off' || e.mode === 'dying' || e.mode === 'drop') { e.burn = 0; continue; }
    e.burn = heat(e.burn, STANDING.includes(e.mode) ? e.sq : null);
    if (e.burn >= 1 - 1e-6) { e.burn = Math.max(0, e.burn - 1); hazardHit(e, [-e.dir[0], 0, -e.dir[1]], now, stage, rig); }
  }
  state.burn = heat(state.burn, dashing(now) ? null : groundSquare(now));
  if (state.burn < 1 - 1e-6) return;
  state.burn = Math.max(0, state.burn - 1); state.hp -= godMode() ? 0 : 1; juice('hurt'); showHp();
  if (state.hp > 0) { flash('Burning'); return; }
  const p = pose(now);   // it crumbles from the base up, as on spikes
  clearQueue(); killPlayerBy(null, 0, p, stage, now, { ...arrowCut([p.x, 0, p.z], p.phi, [0, 0, 1], now), crumble: { p, band: 0 } });
}
// ---- the king ----
const KING_AWAKE = { castAt: -9, pulseAt: -9 };
function stepKing(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  if (e.mode === 'drop') Object.assign(e, KING_AWAKE, { mode: 'sleep', t0: now, wokeAt: null, cad: 0, queue: [], seen: now, spin: 1, blocked: false, struck: false });   // (he is simply there: a throne doesn't drop in)
  const dt = now - e.seen; e.seen = now;
  if (e.mode === 'sleep') return true;
  if (e.mode === 'fistTell' && now - e.t0 >= KING_TELL * tellK(e)) Object.assign(e, { mode: 'fist', t0: now, struck: false, blocked: false });
  if (e.mode === 'fist' && now - e.t0 >= KING_SPIN) Object.assign(e, { mode: 'idle', t0: now, rested: now + KING_REST * paceOf(e) });
  if (now < (e.stunUntil ?? 0) || introActive(now) || SANDBOX_ON && tune.freeze || state.dead || state.phase === 'won') return true;
  while (e.queue.length && (e.queue[0].row ? summonRow : summon)(e, e.queue[0], now)) e.queue.shift();
  if ((e.cad -= dt) <= 0) {   // the steady trickle of pawn pieces
    e.cad = KING_EVERY * paceOf(e);
    const out = t => enemies.filter(o => o.type === t && o.def?.trickle && o.mode !== 'off').length, open = Object.entries(KING_MIX).filter(([t, [, most]]) => out(t) < most);
    if (open.length && Object.keys(KING_MIX).reduce((n, t) => n + out(t), 0) < KING_CAP) {
      let r = Math.random() * open.reduce((s, [, [w]]) => s + w, 0);
      summon(e, { type: (open.find(([, [w]]) => (r -= w) < 0) ?? open[0])[0], trickle: true }, now);
    }
  }
  if (e.mode === 'idle' && now >= (e.rested ?? 0) && playerSquares().some(q => cheb(q.split(',').map(Number), e.sq) === 1)) Object.assign(e, { mode: 'fistTell', t0: now, spin: Math.random() < 0.5 ? 1 : -1, blocked: false });
  return true;
}
const freeSeals = () => { const busy = new Set(enemies.filter(o => o.mode === 'seal' || o.mode === 'drop' && o.def?.sealed).map(o => o.sealK)); return [...Array(SEALS).keys()].filter(k => !busy.has(k)); };
// A wave in a row across the line from the king to the player (Jordan), halfway along it, or as near that as the most of it fits; clear of
// his own eight squares if there is room. Whoever has no free square there rises at random, as the others do
function summonRow(king, { row }, now) {
  if (freeSeals().length < row.length) return false;
  const v = [state.sq[0] - king.sq[0], state.sq[1] - king.sq[1]], D = cheb(state.sq, king.sq), held = occupied();
  const d = v.map((a, i) => 2 * Math.abs(a) > Math.abs(v[1 - i]) ? Math.sign(a) : 0);   // straight or diagonal, whichever is nearer
  const at = k => row.map((_, i) => { const w = i - (row.length - 1) / 2, q = [king.sq[0] + k * d[0] - w * d[1], king.sq[1] + k * d[1] + w * d[0]]; return walkable(...q) && !held.has(sqKey(...q)) ? q : null; });
  const ks = D === 2 ? [1] : [...Array(Math.max(0, D - 2)).keys()].map(k => k + 2), fits = k => at(k).filter(Boolean).length;
  const best = ks.sort((a, b) => fits(b) - fits(a) || Math.abs(a - D / 2) - Math.abs(b - D / 2))[0], spots = best ? at(best) : [];
  row.forEach((type, i) => summon(king, { type, at: spots[i] }, now));
  return true;
}
// Burn a royal seal onto a square (`at`), or a random free one at least 3 from the player and clear of the king's own eight; a minion
// rises from it. False while every seal is in use; a type with none left is passed over
function summon(king, { type, trickle, parity, riderless, at }, now) {
  const [k] = freeSeals();
  if (k === undefined) return false;
  const e = enemies.find(o => o.type === type && o.steel === king.steel && o.mode === 'off' && !o.cut && !o.def?.after);
  if (!e) return true;
  const held = occupied(), all = LV.cells.filter(([x, z]) => walkable(x, z) && !held.has(sqKey(x, z)) && cheb([x, z], king.sq) >= 2 && (parity === undefined || (x + z) % 2 === parity));
  const far = all.filter(q => cheb(q, state.sq) >= 3), from = far.length ? far : all;
  if (!at && !from.length) return true;
  const sq = at ?? from[Math.floor(Math.random() * from.length)].slice(0, 2);
  Object.assign(e, { mode: 'seal', sq, dir: [0, 1], t0: now, sealK: k, stunUntil: 0, def: { type, steel: king.steel, sq, dir: [0, 1], still: !(type in KING_MIX || type === 'captain'), seek: true, sealed: true, trickle: !!trickle, riderless } });
  king.castAt = now;
  return true;
}
// The seal has burned long enough: the minion rises, facing the player (on the nearest free square if someone stands on the seal)
function stepSeal(e, now) {
  if (SANDBOX_ON && tune.freeze) { e.t0 = Math.max(e.t0, now - KING_SEAL); return; }
  if (now - e.t0 < KING_SEAL) return;
  const dx = state.sq[0] - e.sq[0], dz = state.sq[1] - e.sq[1];
  e.def.dir = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1];
  e.mode = 'off'; dropIn(e, now);
}
// A minion marches at the player: level with them or past them, it turns their way (null: it keeps on as it is)
function seekDir(e) {
  const d = [state.sq[0] - e.sq[0], state.sq[1] - e.sq[1]];
  if (!KING_SEEK || state.dead || d[0] * e.dir[0] + d[1] * e.dir[1] > 0 || !d[0] && !d[1]) return null;
  return Math.abs(d[0]) > Math.abs(d[1]) ? [Math.sign(d[0]), 0] : d[1] ? [0, Math.sign(d[1])] : null;
}
// The captain's next step after the player: along the longer way to them, or the other if that is blocked; it turns first if it must.
// The player's own square counts as open, so it turns to face them when they are beside it
function captainStep(e, now) {
  const d = [state.sq[0] - e.sq[0], state.sq[1] - e.sq[1]], busy = enemySquares(e), ways = [[Math.sign(d[0]), 0], [0, Math.sign(d[1])]].filter(([a, b]) => a || b);
  const gap = w => (w[0] ? Math.abs(d[0]) : Math.abs(d[1])) + (same(w, e.dir) ? 2.5 : 0);   // (it keeps its line a while, or it would turn at every step along a diagonal)
  ways.sort((a, b) => gap(b) - gap(a));
  const to = state.dead ? null : ways.find(w => { const q = [e.sq[0] + w[0], e.sq[1] + w[1]]; return same(q, state.sq) || walkable(...q) && !busy.has(sqKey(...q)); });
  if (!to) Object.assign(e, { t0: now, wait: CAPTAIN_STEP / 2 });   // boxed in: it looks again soon
  else if (!same(to, e.dir)) Object.assign(e, { mode: 'turn', t0: now, turnFrom: phiOf(e.dir), turnBy: wrapAngle(phiOf(to) - phiOf(e.dir)) || Math.PI, dir: to });
  else if (!occupied().has(sqKey(e.sq[0] + to[0], e.sq[1] + to[1]))) Object.assign(e, { mode: 'hop', t0: now, mv: to.slice(), slow: slowOff(e, now) });
  else e.t0 = now;
}
// A hit: the first wakes him, the others bring their wave; all of them set off the pulse
function kingHit(e, now) {
  const woke = e.mode === 'sleep', wave = woke ? null : KING_WAVES[maxHp(e) - e.hp - 1];
  Object.assign(e, { mode: 'idle', t0: now, rested: now + 0.5, pulseAt: now, blocked: false });
  if (woke) { e.wokeAt = now; e.cad = 0.6; flash('The king wakes'); }
  if (wave) { const p = Math.floor(Math.random() * 2); wave.forEach((w, n) => e.queue.push({ ...w, ...(w.type === 'bishop' ? { parity: (p + n) % 2 } : {}) })); }   // (bishops: one on each colour)
  kingPulse(e, now);
}
// The pulse throws the player straight away from him to the edge of the board, over anything in between
function kingPulse(e, now) {
  if (state.dead) return;
  const from = groundSquare(now) ?? state.sq, d = [Math.sign(from[0] - e.sq[0]), Math.sign(from[1] - e.sq[1])], busy = enemySquares(e);
  if (!d[0] && !d[1]) d[1] = 1;
  let to = null;
  for (let k = 0; k < LV.w + LV.h; k++) {
    const q = [from[0] + k * d[0], from[1] + k * d[1]];
    if (LV.wallSet?.has(sqKey(...q)) || boxAt(...q) || !inBoard(...q) && !LV.pitSet?.has(sqKey(...q))) break;
    if (walkable(...q) && !busy.has(sqKey(...q))) to = q;
  }
  juice('pulse');
  if (!to) return;
  const p = pose(now), a = state.act, [tx, tz] = toRender(to);
  if (a && (a.kind === 'swing' || a.kind === 'parry')) state.phi += turnOf(a);
  state.act = null; state.carry = null; clearQueue();
  const n = Math.max(1, cheb(to, from));
  state.knock = { dx: p.x - tx, dz: p.z - tz, t0: now, dur: 0.12 + KING_PUSH * n, up: 0.1 * n, safe: true };
  state.sq = to; state.staggerUntil = now + state.knock.dur;
}
// Where a fist is in its spin, at time now: it goes right round him through the middle of all eight squares
function kingFist(e, h, now) {
  const f = Math.max(0, Math.min(1, (now - e.t0) / KING_SPIN)), a = h * Math.PI + e.spin * 2 * Math.PI * f, r = SQ / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), [x, z] = toRender(e.sq);
  return { at: [x + r * Math.cos(a), KING_FIST_Y, z + r * Math.sin(a)], a };
}
function kingSpinHits(e, prevNow, now, stage) {
  const STEPS = stepsFor(now - prevNow);
  for (let s = 1; s <= STEPS; s++) {
    const tm = prevNow + (now - prevNow) * s / STEPS, p = pose(tm);
    for (const h of [0, 1]) {
      const { at, a } = kingFist(e, h, tm);
      if (p.parrying && touchesShield(p, at, KING_FIST_R)) {   // PLACEHOLDER: a parry stops the spin and stuns him
        Object.assign(e, { mode: 'idle', t0: tm, blocked: true, blockedAt: tm, stunUntil: tm + STUN, rested: tm + STUN + 0.3 }); flash('Parried'); juice('parry'); parryBurst(p); return;
      }
      if (e.struck || !touchesPawn(p, at, KING_FIST_R) || tm - state.hurtAt < INVULN || dashing(tm)) continue;
      e.struck = true; state.hurtAt = tm; state.hp -= godMode() ? 0 : KING_DAMAGE * dmgK(e); juice('hurt'); showHp(); clearQueue(); state.staggerUntil = tm + HIT_STAGGER;
      if (state.hp > 0) { flash('Hit'); continue; }
      const dir = [-e.spin * Math.sin(a), 0, e.spin * Math.cos(a)];
      knockChunk({ rows: state.pawnRows, owner: 'pawn', part: 'pawn', A: p.A, o: [0, 0, 0], P: [p.x, p.y, p.z], hit: at, dir, r: CHUNK.playerR, now: tm });
      killPlayerBy(null, 0, p, stage, tm, arrowCut([p.x, 0, p.z], p.phi, dir, tm)); return;
    }
  }
}
// He falls, and his minions with him (no chips, and not the player's kills)
function kingFalls(e, now) {
  state.kingDown = true;
  if (!KING_LAST) return;
  for (const o of enemies) {
    if (o === e || !(o.def?.sealed || o.def?.sworn)) continue;
    if (o.mode === 'seal') { o.mode = 'off'; o.dirty = true; }
    if (!LIVE.includes(o.mode)) continue;
    const ep = enemyPose(o, now), [kx, kz] = toRender(e.sq), d = norm([ep.x - kx, 0, ep.z - kz]);
    o.cut = arrowCut([ep.x, o.type === 'checker' ? ep.y : 0, ep.z], ep.phi, d, now); Object.assign(o, { mode: 'dying', t0: now, dirty: true });
  }
}
function kingPose(e, now) {
  const [x, z] = toRender(e.sq), phi = phiOf(e.dir), fl = now - (e.flinchAt ?? -9), up = now - (e.wokeAt ?? -9), T = KING_TELL * tellK(e);
  let sy = fl >= 0 && fl < 0.4 ? 1 - 0.07 * Math.exp(-8 * fl) * Math.cos(fl * 30) : 1, shake = up >= 0 && up < 0.5 ? 0.03 * Math.sin(up * 70) * (1 - up / 0.5) : 0;
  if (e.mode === 'fistTell') shake = 0.012 * Math.sin(now * 60) * Math.min(1, (now - e.t0) / T);
  return { x: x + shake, y: 0, z, A: K.M.mul(scaleY(sy), rotY(phi)), grip: [0, 0, 0], swordA: I3, slashing: false, phi, now, sdf: kingSDF, weapon: [], weaponR: 0 };
}
function kingSDF([x, y, z]) { return Math.max(Math.abs(x) - 0.62, Math.abs(z) - 0.6, Math.abs(y - KING_TOP / 2) - KING_TOP / 2); }
// ---- the napoleonics ----
// e.face: the way it looks (it turns there from e.turnFrom); e.aim: the way it dashes, rolls or shoots; e.line: the squares its danger marks show
const phiTo = (e, sq) => phiOf([sq[0] - e.sq[0], sq[1] - e.sq[1]]);
function napDo(e, mode, now, more = {}) {
  const face = more.face ?? e.face, f = facingVec(face);
  Object.assign(e, { mode, t0: now, turnFrom: e.face, line: null, ...more, face, dir: Math.abs(f[0]) > Math.abs(f[1]) + 1e-6 ? [Math.sign(f[0]), 0] : [0, Math.sign(f[1])] });
}
function napWakes(e, now) { napDo(e, 'reveal', now, { face: same(state.sq, e.sq) ? e.face : phiTo(e, state.sq) }); }
const napSwingLength = e => { const b = NAP_BLADE[e.type]; return napWind(e) + b.slash + b.recover; };
const napWind = e => (e.type === 'ranger' ? RANGER_WIND : QM_WIND) * tellK(e);
// The squares a blade reaches from here, swung at the player: the ranger's just theirs, the saber's all those in its arc
function napSwing(e, now) {
  const face = phiTo(e, state.sq), line = e.type === 'ranger' ? [state.sq.slice()] : WAYS8.filter(d => Math.abs(wrapAngle(phiOf(d) - face)) < NAP_BLADE[e.type].arc + 0.1).map(d => [e.sq[0] + d[0], e.sq[1] + d[1]]);
  napDo(e, 'swing', now, { face, line, side: Math.random() < 0.5 ? 1 : -1, struck: false, blocked: false, gap: SQ * Math.hypot(state.sq[0] - e.sq[0], state.sq[1] - e.sq[1]) });
}
// The ranger's dash: up to three squares along a row or column, to a square beside the player if it can (one straight beside them for
// choice; already beside them it may stay), else to the one nearest them. Never through a piece or the player
function rangerPlan(e) {
  const busy = enemySquares(e), you = new Set(playerSquares()), far = q => Math.hypot(q[0] - state.sq[0], q[1] - state.sq[1]), all = [];
  const score = q => { const c = cheb(q, state.sq); return c === 1 ? 20 - far(q) : -far(q); };
  for (const d of WAYS8) {
    if (d[0] && d[1]) continue;
    for (let k = 1, path = []; k <= RANGER_DASH; k++) { const q = [e.sq[0] + k * d[0], e.sq[1] + k * d[1]]; if (!walkable(...q) || busy.has(sqKey(...q)) || you.has(sqKey(...q))) break; path = [...path, q]; all.push({ d, path, score: score(q) }); }
  }
  const stay = score(e.sq); if (stay > 0) all.push({ d: e.dir, path: [], score: stay });
  const top = Math.max(...all.map(o => o.score));
  return top > stay || stay > 0 ? anyOf(all.filter(o => o.score > top - 1e-6)) : null;
}
// The engineer's bomb: the way and how far it rolls so its blast covers the player; it stops short of anything in the way. As far from
// himself as he can. Null when none would reach them
function bombPlan(e) {
  const busy = enemySquares(e), opts = [];
  for (const d of WAYS8) for (let n = 1; n <= BOMB_ROLLS; n++) {
    const q = [e.sq[0] + n * d[0], e.sq[1] + n * d[1]];
    if (!walkable(...q) || busy.has(sqKey(...q)) || same(q, state.sq) || state.bombs.some(b => same(b.sq, q))) break;
    if (cheb(q, state.sq) <= 1) opts.push({ d, n, score: 10 * n - Math.hypot(q[0] - state.sq[0], q[1] - state.sq[1]) });
  }
  const top = Math.max(...opts.map(o => o.score));
  return anyOf(opts.filter(o => o.score > top - 1e-6));
}
// The quartermaster's shot from square sq: the way, if the player stands on a clear row, column or diagonal within the pistol's range
function pistolLine(e, sq, busy = enemySquares(e)) {
  const v = [state.sq[0] - sq[0], state.sq[1] - sq[1]], n = cheb(state.sq, sq);
  if (n < 2 || n > PISTOL_RANGE || v[0] && v[1] && Math.abs(v[0]) !== Math.abs(v[1])) return null;
  const d = [Math.sign(v[0]), Math.sign(v[1])];
  for (let k = 1; k < n; k++) { const q = [sq[0] + k * d[0], sq[1] + k * d[1]]; if (!boltPasses(...q) || busy.has(sqKey(...q))) return null; }
  return d;
}
function pistolSquares(sq, d) { const out = []; for (let k = 1; k <= PISTOL_RANGE; k++) { const q = [sq[0] + k * d[0], sq[1] + k * d[1]]; if (!boltPasses(...q)) break; out.push(q); } return out; }
function napHop(e, d, now) { napDo(e, 'hop', now, { mv: d, slow: slowOff(e, now), face: phiOf(d) }); }
const napOpen = e => { const busy = occupied(); return WAYS8.filter(d => { const q = [e.sq[0] + d[0], e.sq[1] + d[1]]; return walkable(...q) && !busy.has(sqKey(...q)); }); };
function stepNap(e, now) {
  if (e.mode === 'off' || e.mode === 'dying') return false;
  const u = now - e.t0, held = introActive(now) || SANDBOX_ON && tune.freeze, over = state.dead || state.phase === 'won';
  if (e.mode === 'drop') { Object.assign(e, { face: phiOf(e.dir), turnFrom: phiOf(e.dir), blocked: false, line: null, nextBomb: 0, reload: 0 }); if (u >= 0.75) napDo(e, 'cloaked', now); return true; }
  if (e.mode === 'cloaked') { if (!held && !over && cheb(state.sq, e.sq) <= NAP_WAKE) napWakes(e, now); return true; }
  if (e.mode === 'reveal') { if (u >= NAP_REVEAL) napDo(e, 'idle', now, { rested: now, wait: 0 }); return true; }
  if (e.mode === 'hop') { if (u >= hopLength(e)) { e.sq = [e.sq[0] + e.mv[0], e.sq[1] + e.mv[1]]; napDo(e, 'idle', now, { wait: NAP_STEP * rand(0.7, 1.6) }); } return true; }
  if (e.mode === 'swing') { if (u >= napSwingLength(e)) napDo(e, 'idle', now, { rested: Math.max(now, e.stunUntil ?? 0) + (e.type === 'ranger' ? RANGER_REST : QM_REST) * paceOf(e), wait: NAP_STEP }); return true; }
  if (e.mode === 'rangerTell' && u >= RANGER_TELL * tellK(e)) {   // the dash it crouched for, or as much of it as is still clear
    const busy = enemySquares(e), you = new Set(playerSquares()), k = e.plan.findIndex(q => !walkable(...q) || busy.has(sqKey(...q)) || you.has(sqKey(...q))), path = k < 0 ? e.plan : e.plan.slice(0, k);
    if (path.length) napDo(e, 'dart', now, { path, line: e.line, face: phiOf(e.aim) }); else rangerLands(e, now);
    return true;
  }
  if (e.mode === 'dart') { if (u >= e.path.length * RANGER_SQ) { e.sq = e.path[e.path.length - 1].slice(); e.minor = e.aim; if (same(state.sq, e.sq)) displacePlayer(e, now); rangerLands(e, now); } return true; }
  if (e.mode === 'lob') { if (u >= ENGINEER_TELL * tellK(e)) { rollBomb(e, now); napDo(e, 'idle', now, { wait: NAP_STEP }); } return true; }
  if (e.mode === 'level') { if (u >= QM_TELL * tellK(e)) { fireBullet(e, now); napDo(e, 'idle', now, { reload: now + QM_RELOAD * paceOf(e), wait: NAP_STEP, firedAt: now }); } return true; }
  if (e.mode !== 'idle') return true;
  if (now < (e.stunUntil ?? 0) || held) { e.t0 = now; return true; }
  if (over || now < (e.rested ?? 0)) return true;
  if (e.type === 'ranger') {
    const o = rangerPlan(e);
    if (!o) e.rested = now + 0.3;
    else if (!o.path.length) napSwing(e, now);
    else napDo(e, 'rangerTell', now, { plan: o.path, aim: o.d, face: phiOf(o.d), line: [state.sq.slice()] });
    return true;
  }
  if (e.type === 'engineer') {
    const o = now >= e.nextBomb && freeBomb() !== undefined && bombPlan(e);
    if (o) napDo(e, 'lob', now, { aim: o.d, roll: o.n, face: phiOf(o.d) });
    else if (u >= e.wait * paceOf(e) / ESPEED) { const d = anyOf(napOpen(e)); if (d) napHop(e, d, now); else e.t0 = now; }
    return true;
  }
  if (cheb(state.sq, e.sq) <= 1) { napSwing(e, now); return true; }   // beside the player: the saber
  const d = pistolLine(e, e.sq);
  if (d) { if (now >= e.reload) napDo(e, 'level', now, { aim: d, face: phiOf(d), line: pistolSquares(e.sq, d) }); else e.face = phiTo(e, state.sq), e.turnFrom = e.face; return true; }   // a clear shot: it holds its ground and reloads
  if (u >= e.wait * paceOf(e) / ESPEED) {   // none: it steps to where it has one, or nearer the player
    const busy = enemySquares(e), gap = q => Math.hypot(q[0] - state.sq[0], q[1] - state.sq[1]), ways = napOpen(e).map(w => { const q = [e.sq[0] + w[0], e.sq[1] + w[1]]; return { w, s: (pistolLine(e, q, busy) ? 100 : 0) - gap(q) }; }).sort((a, b) => b.s - a.s);
    if (ways.length && (ways[0].s > 50 || -ways[0].s < gap(e.sq))) napHop(e, ways[0].w, now); else e.t0 = now;
  }
  return true;
}
function rangerLands(e, now) {
  if (!state.dead && cheb(state.sq, e.sq) === 1) napSwing(e, now);
  else napDo(e, 'idle', now, { rested: now + RANGER_REST / 2 * paceOf(e) });   // it fell short: a shorter rest, then it comes again
}
const freeSlot = (list, n) => { const used = new Set(list.map(a => a.k)); return [...Array(n).keys()].find(k => !used.has(k)); };
const freeBomb = () => freeSlot(state.bombs, BOMB_SLOTS);
function rollBomb(e, now) {
  const k = freeBomb(), busy = enemySquares(e); let n = 0;
  while (n < e.roll) { const q = [e.sq[0] + (n + 1) * e.aim[0], e.sq[1] + (n + 1) * e.aim[1]]; if (!walkable(...q) || busy.has(sqKey(...q)) || same(q, state.sq)) break; n++; }
  if (k === undefined || !n) { e.nextBomb = now + 0.5; return; }   // someone stepped in the way
  state.bombs.push({ k, from: e.sq.slice(), d: e.aim, n, sq: [e.sq[0] + n * e.aim[0], e.sq[1] + n * e.aim[1]], t0: now, goes: now + n * BOMB_SQ + BOMB_FUSE, boom: null, steel: !!e.steel });
  e.nextBomb = now + ENGINEER_EVERY * paceOf(e);
}
const bombSquares = b => [[0, 0], ...WAYS8].map(d => [b.sq[0] + d[0], b.sq[1] + d[1]]);
// Bombs whose time is up go off: 1 damage to whoever is over the nine squares, but one dashing or in i-frames, an engineer (PLACEHOLDER: as the
// rook with its oil) or a king. Being in mid-hop is no help. No parry
function stepBombs(now, stage, rig) {
  state.bombs = state.bombs.filter(b => b.boom === null || now - b.boom < BOOM);
  for (const b of state.bombs) {
    if (b.boom !== null || now < b.goes) continue;
    b.boom = now; juice('boom');
    const [bx, bz] = toRender(b.sq), under = p => cheb([Math.round(p.x / SQ + state.origin[0]), Math.round(p.z / SQ + state.origin[1])], b.sq) <= 1;
    for (const e of enemies) {
      if (e.type === 'engineer' || e.type === 'king' || !LIVE.includes(e.mode) || e.mode === 'drop') continue;
      const ep = enemyPose(e, now);
      for (let n = 0; n < (b.steel ? STEEL.damage : 1) && LIVE.includes(e.mode) && under(ep); n++) hazardHit(e, norm([ep.x - bx, 0.001, ep.z - bz]), now, stage, rig);
    }
    if (state.dead || state.phase !== 'play') continue;
    const p = pose(now);
    if (!under(p) || dashing(now) || now - state.hurtAt < INVULN) continue;
    const dir = norm([p.x - bx, 0.001, p.z - bz]);
    state.hurtAt = now; state.hp -= godMode() ? 0 : b.steel ? STEEL.damage : 1; juice('hurt'); showHp(); clearQueue(); state.staggerUntil = now + HIT_STAGGER;
    if (state.hp > 0) { flash('Hit'); continue; }
    killPlayerBy(null, 0, p, stage, now, { ...arrowCut([p.x, 0, p.z], p.phi, dir, now),
      crumble: { p, band: 0, bands: 1, dir, hit: [p.x - dir[0] * 0.4, 0.4, p.z - dir[2] * 0.4], burst: { pieces: 14, speed: 3, life: 0.9 } } });
  }
}
function fireBullet(e, now) {
  const k = freeSlot(arrows.filter(a => a.bullet), BULLET_SLOTS);
  if (k !== undefined) arrows.push({ k, bullet: true, flown: 0, sq: [e.sq[0] + 0.45 * e.aim[0], e.sq[1] + 0.45 * e.aim[1]], dir: e.aim.slice(), speed: QM_SPEED, reflected: false, t0: now, at: now, steel: !!e.steel });
}
// Where it is and how it holds itself. gun: how far the pistol is raised, 0 to 1; reveal: how far the reveal has run (0 cloaked, 1 done)
function napPose(e, now) {
  let [x, z] = toRender(e.sq), y = 0, pitch = 0, sweep = 0, lean = 0, slashing = false, sy = 1, gun = 0, hold = 0;
  const u = Math.max(0, now - e.t0), face = e.face ?? phiOf(e.dir), phi = face - wrapAngle(face - (e.turnFrom ?? face)) * (1 - ease(Math.min(1, u / 0.15))), [fx, fz] = facingVec(phi);
  let lift = null;
  if (e.mode === 'drop') { if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); } else sy = hopPose(0.7 + 0.3 * Math.min(1, (u - 0.4) / 0.35)).sy; }
  else if (e.mode === 'hop') { const h = hopPose(Math.min(1, u / hopLength(e))); x += e.mv[0] * SQ * h.along; z += e.mv[1] * SQ * h.along; y = h.y; lift = hopMatrix(h, norm([e.mv[0], 0, e.mv[1]]).filter((_, i) => i !== 1)); }
  else if (e.mode === 'rangerTell') { const w = ease(Math.min(1, u / (RANGER_TELL * tellK(e)))); sy = 1 - 0.14 * w; pitch = 0.22 * w; lean = -0.5 * w; }
  else if (e.mode === 'dart') { const k = Math.min(e.path.length, u / RANGER_SQ); x += e.aim[0] * SQ * k; z += e.aim[1] * SQ * k; pitch = 0.38; sy = 0.92; lean = 0.6; }
  else if (e.mode === 'swing') {
    const b = NAP_BLADE[e.type], W = napWind(e), s0 = e.side * b.arc, flat = Math.PI / 2, go = Math.max(0, e.gap - b.near); let l = 0;
    if (u < W) { const w = ease(u / W); sweep = s0 * w; lean = flat * w + 0.04 * Math.sin(u * 45) * w; sy = 1 - 0.07 * w; hold = w; l = u < 0.5 * W ? -0.08 * w : -0.08 * w + (go + 0.08) * ease((u / W - 0.5) / 0.5); }   // it closes in before the blade comes round, so the arc reaches only the square it is meant for
    else if (u < W + b.slash) { const f = (u - W) / b.slash; sweep = s0 * (1 - 2 * f); lean = flat; hold = 1; slashing = !e.blocked; pitch = 0.12; l = go; }
    else { const w = ease(Math.min(1, (u - W - b.slash) / b.recover)); sweep = -s0 * (1 - w); lean = flat * (1 - w); l = go * (1 - w); hold = 1 - w; }
    x += fx * l; z += fz * l;
    if (e.blocked) { const j = Math.sin(Math.PI * Math.min(1, (now - e.blockedAt) / 0.45)); lean *= 1 - 0.7 * j; pitch -= 0.4 * j; }
  }
  else if (e.mode === 'lob') { const w = Math.min(1, u / (ENGINEER_TELL * tellK(e))); pitch = w < 0.7 ? -0.2 * ease(w / 0.7) : -0.2 + 0.5 * ease((w - 0.7) / 0.3); sy = 1 - 0.06 * w; }
  else if (e.mode === 'level') { gun = ease(Math.min(1, u / (0.5 * QM_TELL * tellK(e)))); pitch = -0.04 * gun; }
  const shot = now - (e.firedAt ?? -9);
  if (shot >= 0 && shot < 0.35 && e.mode === 'idle') { gun = 1 - ease(shot / 0.35); pitch -= 0.16 * Math.sin(Math.PI * Math.min(1, shot / 0.25)); }
  const fl = now - (e.flinchAt ?? -9), roll = fl >= 0 && fl < FLINCH ? 0.2 * Math.sin(Math.PI * fl / FLINCH) : 0, base = K.M.mul(scaleY(sy), rotY(phi));
  const A = K.M.mul(K.M.rot([fx, 0, fz], roll), K.M.mul(K.M.rot([-fz, 0, fx], -pitch), lift ? K.M.mul(lift, base) : base));
  return { x, y, z, A, grip: mv(rotY(sweep), HANDOF(e).map((v, i) => v + (NAP_HOLD[i] - v) * hold)), swordA: K.M.mul(rotY(sweep), K.M.rot([1, 0, 0], -lean)), slashing, phi, now, gun, reveal: e.mode === 'drop' || e.mode === 'cloaked' ? 0 : e.mode === 'reveal' ? Math.min(1, u / NAP_REVEAL) : 1,
    sdf: pawnSDF, weapon: NAP_BLADE[e.type]?.ts ?? [], weaponR: BLADE_R };
}
function stepEnemies(now) {
  for (const e of enemies) {
    if (e.mode === 'seal') { stepSeal(e, now); continue; }
    if (e.type === 'king' && stepKing(e, now)) continue;
    if (e.type === 'knight' && stepKnight(e, now)) continue;
    if (e.type === 'bishop' && stepBishop(e, now)) continue;
    if (e.type === 'rook' && stepRook(e, now)) continue;
    if (e.type === 'queen' && stepQueen(e, now)) continue;
    if (isNap(e.type) && stepNap(e, now)) continue;

    if (e.mode === 'off' && e.def?.after && state.phase === 'play' && state.taken >= e.def.after) dropIn(e, now);
    if (e.mode === 'draw' && now - e.t0 >= ARCHER_DRAW * tellK(e)) {   // the arrow leaves the string
      fireArrow(e, now);
      Object.assign(e, { mode: 'idle', t0: now, wait: ewait(0.6, 2), rested: now + ARCHER_REST * paceOf(e) });
    }
    if (e.mode === 'drop' && now - e.t0 >= 0.75) { e.mode = 'idle'; e.t0 = now; }
    if (e.mode === 'hop' && now - e.t0 >= hopLength(e)) {
      const mv = e.mv ?? e.dir;
      e.sq = [e.sq[0] + mv[0], e.sq[1] + mv[1]];
      e.mode = 'idle'; e.t0 = now; e.wait = e.type === 'checker' ? CHECKER_STEP / ESPEED : ewait(0.4, 2.8);
    }
    // the spear pawn: the tell (the spear lowers), then the charge down its lane, then the spear comes back up
    if (e.mode === 'aim' && now - e.t0 >= SPEAR_WINDUP * tellK(e)) {
      let n = 0;
      const busy = enemySquares(e);
      for (let k = 1; k <= SPEAR_RANGE; k++) {
        const x = e.sq[0] + k * e.dir[0], z = e.sq[1] + k * e.dir[1];
        if (!walkable(x, z) || busy.has(sqKey(x, z))) break;   // stops short of a wall, box, pit, edge or another enemy
        n = k;
      }
      if (n) Object.assign(e, { mode: 'charge', t0: now, chargeN: n, struck: false, blocked: false });
      else Object.assign(e, { mode: 'recover', t0: now });
    }
    if (e.mode === 'charge' && now - e.t0 >= e.chargeN * SPEAR_SQ) {
      let n = e.chargeN;   // never stop on the player (one it couldn't knock aside, or a dash through it): stop short
      while (n > 0 && e.sq[0] + n * e.dir[0] === state.sq[0] && e.sq[1] + n * e.dir[1] === state.sq[1]) n--;
      e.sq = [e.sq[0] + n * e.dir[0], e.sq[1] + n * e.dir[1]];
      Object.assign(e, { mode: 'recover', t0: now });
    }
    if (e.mode === 'recover' && now - e.t0 >= SPEAR_RECOVER) Object.assign(e, { mode: 'idle', t0: now, wait: ewait(0.4, 2.8), rested: now + ENEMY_SWING_REST });
    // the checker: a short tell, then the jump over the player to the square beyond; a bad landing destroys it
    if (e.mode === 'tell' && now - e.t0 >= CHECKER_TELL * tellK(e)) Object.assign(e, { mode: 'jump', t0: now, struck: false, blocked: false });
    if (e.mode === 'jump' && now - e.t0 >= CHECKER_JUMP) {
      const land = [e.sq[0] + 2 * e.mv[0], e.sq[1] + 2 * e.mv[1]];
      const others = enemySquares(e), you = sqKey(...state.sq);
      if (walkable(...land) && !others.has(sqKey(...land)) && sqKey(...land) !== you) Object.assign(e, { mode: 'idle', sq: land, t0: now, wait: CHECKER_STEP / ESPEED, rested: now + 0.4 });
      else selfDestruct(e, land, now);
    }
    if (e.mode === 'turn' && now - e.t0 >= ENEMY_TURN) { e.mode = 'idle'; e.t0 = now; e.wait = ewait(0.4, 1.6); }
    if (e.mode === 'swing' && now - e.t0 >= swingLength(e)) { e.mode = 'idle'; e.t0 = now; e.wait = ewait(0.4, 2.8); e.rested = now + ENEMY_SWING_REST; }
    // On a square, it swings once the player stands on a square it threatens; once committed it plays out
    if (e.mode === 'idle' && now < (e.stunUntil ?? 0)) continue;   // stunned: no moves, no swings
    if (e.mode === 'idle' && (introActive(now) || SANDBOX_ON && tune.freeze)) { e.t0 = now; continue; }   // the opening zoom-out, or the sandbox's Freeze AI: everyone waits   // the opening zoom-out: everyone waits
    if ((e.mode === 'idle') && !state.dead && state.phase !== 'won' && now >= (e.rested ?? 0) && playerInFront(e)) {
      if (e.type === 'archer') Object.assign(e, { mode: 'draw', t0: now });
      else if (e.type === 'spear') Object.assign(e, { mode: 'aim', t0: now });
      else if (e.type === 'checker') Object.assign(e, { mode: 'tell', t0: now, mv: checkerTarget(e) });
      else Object.assign(e, { mode: 'swing', t0: now, side: enemySwingSide(e), struck: false, blocked: false });
      continue;
    }
    if (e.mode === 'idle' && e.type === 'captain' && !e.def?.still) { if (now - e.t0 >= Math.min(e.wait, CAPTAIN_STEP / ESPEED) * paceOf(e)) captainStep(e, now); continue; }
    if (e.mode === 'idle' && e.def?.seek && !e.def.still && e.type !== 'checker') e.wait = Math.min(e.wait, KING_STEP);
    if (e.mode === 'idle' && e.def?.seek && !e.def.still && now - e.t0 >= e.wait * paceOf(e)) {   // a king's minion
      const to = seekDir(e);
      if (to) { Object.assign(e, { mode: 'turn', t0: now, turnFrom: phiOf(e.dir), turnBy: wrapAngle(phiOf(to) - phiOf(e.dir)) || Math.PI, dir: to, stuckSince: null }); continue; }
    }
    if (e.mode === 'idle' && e.def?.still) e.t0 = now;   // still ones hold their square
    else if (e.mode === 'idle' && e.type === 'checker' && now - e.t0 >= e.wait * paceOf(e)) checkerStep(e, now);
    else if (e.mode === 'idle' && now - e.t0 >= e.wait * paceOf(e)) {
      const nx = e.sq[0] + e.dir[0], nz = e.sq[1] + e.dir[1], next = sqKey(nx, nz);
      const byEnemy = enemySquares(e).has(next);
      e.stuckSince = byEnemy ? e.stuckSince ?? now : null;
      // at the edge, or stuck behind another piece too long: turn round and walk back
      if (!walkable(nx, nz) || (byEnemy && now - e.stuckSince >= STUCK_TURN)) {
        Object.assign(e, { mode: 'turn', t0: now, turnFrom: phiOf(e.dir), turnBy: Math.PI, dir: [-e.dir[0], -e.dir[1]], stuckSince: null });
      } else if (!occupied().has(next)) { e.mode = 'hop'; e.t0 = now; e.mv = e.dir.slice(); e.slow = slowOff(e, now); }
      else { e.t0 = now; e.wait = ewait(0.3, 1.2); }
    }
    if (e.mode === 'dying' && now - e.t0 >= 1.6) { e.mode = 'off'; e.dirty = true; e.restore = true; }
  }
}

// ---------- arrows ----------
// { k: slot, sq: [x, z] in squares (fractional), dir, speed (squares a second), reflected, t0 }
const arrows = [];
window.__arrows = arrows; // for tests
function fireArrow(e, now) {
  const mine = arrows.filter(a => !a.bolt && !a.bullet), used = new Set(mine.map(a => a.k));
  let k = [...Array(ARROWS).keys()].find(k => !used.has(k));
  if (k === undefined) { k = mine[0].k; arrows.splice(arrows.indexOf(mine[0]), 1); }   // all in flight: the oldest goes
  arrows.push({ k, sq: [e.sq[0] + 0.45 * e.dir[0], e.sq[1] + 0.45 * e.dir[1]], dir: e.dir.slice(), speed: ARROW_SPEED, reflected: false, t0: now, at: now, steel: !!e.steel });
}
// An arrow as a blade (local +y along its flight), so the cut and contact code can treat it like a sword: the
// point t along it is t world units ahead of its centre
function arrowBlade(a, now) {
  const [x, z] = toRender([a.sq[0] + a.dir[0] * a.speed * (now - a.at), a.sq[1] + a.dir[1] * a.speed * (now - a.at)]);
  return { x, y: ARROW_Y, z, A: I3, grip: [0, 0, 0], swordA: K.M.rot([a.dir[1], 0, -a.dir[0]], Math.PI / 2), now };
}
const arrowTip = (a, now) => bladePoint(arrowBlade(a, now), a.bullet ? 0 : -ART.ARROW.tip);
const LIVE = ['idle', 'hop', 'drop', 'swing', 'turn', 'draw', 'aim', 'charge', 'recover', 'tell', 'jump', 'ktell', 'leap', 'boltTell', 'mirageTell', 'mirage', 'slideTell', 'slide', 'queenTell', 'lunge', 'poise', 'flee', 'sleep', 'fistTell', 'fist', 'cloaked', 'reveal', 'rangerTell', 'dart', 'lob', 'level'];
// Fly each arrow from prevNow to now in sub-steps: off the board it is gone; an archer's arrow meets the player's
// shield (a parry sends it back the way the player faces after the parry, twice as fast) or the player (1 damage);
// a parried arrow cuts down the first enemy it meets.
function stepArrows(prevNow, now, stage, rig) {
  for (const a of [...arrows]) {
    const STEPS = a.bullet ? stepsFor(now - prevNow) : 4;   // (a bullet is quick enough to skip through a shield)
    for (let s = 1; s <= STEPS; s++) {
      const t0 = prevNow + (now - prevNow) * (s - 1) / STEPS, tm = prevNow + (now - prevNow) * s / STEPS;
      a.at = t0;
      const tip = arrowTip(a, tm);
      a.sq = [a.sq[0] + a.dir[0] * a.speed * (tm - t0), a.sq[1] + a.dir[1] * a.speed * (tm - t0)];
      a.at = tm;
      if (a.bullet && (a.flown += a.speed * (tm - t0)) > PISTOL_RANGE + 0.05) { arrows.splice(arrows.indexOf(a), 1); break; }   // spent (it left the barrel 0.45 out, so this is just past the middle of the last square)
      const rx = Math.round(a.sq[0]), rz = Math.round(a.sq[1]);   // off the board it is gone (it flies over a pit); a wall or box stops it
      if ((!inBoard(rx, rz) && !LV.pitSet?.has(sqKey(rx, rz))) || solid(rx, rz)) { arrows.splice(arrows.indexOf(a), 1); break; }
      if (!a.reflected) {
        if (state.dead || state.phase === 'won') continue;
        const p = pose(tm);
        if (p.parrying && touchesShield(p, tip, a.bullet ? BULLET_PARRY : ART.ARROW.r)) {
          const act = state.act;
          a.flown = 0; a.dir = a.bolt || a.bullet ? [-a.dir[0], -a.dir[1]] : facingDir(state.phi + (act ? act.side * (act.q || 1) * Math.PI / 2 : 0));
          a.speed *= 2; a.reflected = true; flash('Parried'); juice('parry'); parryBurst(p);
          continue;
        }
        if (touchesPawn(p, tip, ART.ARROW.r) && !dashing(tm)) {
          arrows.splice(arrows.indexOf(a), 1);
          if (tm - state.hurtAt >= INVULN) {
            state.hurtAt = tm; state.hp -= godMode() ? 0 : (a.bolt ? BISHOP_BOLT_DAMAGE : 1) * (a.steel ? STEEL.damage : 1); juice('hurt'); showHp(); clearQueue(); state.staggerUntil = tm + HIT_STAGGER;
            const dir = [a.dir[0], 0, a.dir[1]];
            if (state.hp <= 0) {   // only a kill knocks a chunk out
              knockChunk({ rows: state.pawnRows, owner: 'pawn', part: 'pawn', A: p.A, o: [0, 0, 0], P: [p.x, p.y, p.z], hit: tip, dir, r: CHUNK.playerR, now: tm });
              killPlayerBy(null, 0, p, stage, tm, arrowCut([p.x, 0, p.z], p.phi, dir, tm));
            } else flash('Hit');
          }
          break;
        }
      } else {
        const e = enemies.find(e => LIVE.includes(e.mode) && touchesPawn(enemyPose(e, tm), tip, ART.ARROW.r));
        if (e) {
          arrows.splice(arrows.indexOf(a), 1);
          const ep = enemyPose(e, tm), dir = [a.dir[0], 0, a.dir[1]];
          if (e.type === 'armored' && onArmor(ep, tip) || e.type === 'captain' && captainBlocks(ep, [-a.dir[0], -a.dir[1]], a.dir)) { clang(tm, tip, false); break; }   // the shield stops a parried arrow too
          if (!wound(e, a, tm)) break;   // the brute takes it and stands
          knockChunk({ rows: e.rows, owner: e, part: `e${e.i}`, A: ep.A, o: EREST(e.i), P: [ep.x, ep.y, ep.z], hit: tip, dir, r: CHUNK.r, now: tm });
          killEnemy(e, ep, null, 0, stage, rig, tm, null, arrowCut([ep.x, e.type === 'checker' ? ep.y : 0, ep.z], ep.phi, dir, tm));
          break;
        }
      }
    }
  }
}

// The level ends when the player stands on the goal once its fire is out
function checkGoal(now) {
  if (state.phase !== 'play' || state.act || state.dead || goalLit() || !same(state.sq, LV.goal.sq)) return;
  state.phase = 'won'; state.runEnd = now;
  awardBadges(now);   // the run's badges: a first earn's bonus is banked with the level's chips
  bankChips();   // a level's chips count only once it is won
  showBanner('won');
}

// ---------- badges ----------
// Level badges (design thread, 2026-11-30; design/badges.md), for the four tutorials for now, per level and tier:
// Clear (won), Flawless (won without losing an HP), Sweep (won with every enemy in it killed) and Swift (won within the
// target time, timed from the end of the intro zoom to the goal; the pause menu stops the clock). Each pays its bonus
// (P) once, the first time it is earned for that level and tier; Hard pays 1.5× as with the chips. Saved in localStorage.
const BADGES = [{ key: 'clear', name: 'Clear', bonus: 5 }, { key: 'flawless', name: 'Flawless', bonus: 10 },
  { key: 'sweep', name: 'Sweep', bonus: 10 }, { key: 'swift', name: 'Swift', bonus: 15 }];
// Swift targets (P), seconds: about 1.5× the bot's median run in tools/sim-runs.js (it neither chains nor dashes but to
// get past an armored pawn, so a good run beats it), Normal / Hard: First Steps 17.0 / 19.1 s, Double Step 10.7 / 15.9,
// Turn the Blade 27.1 / 31.4, Combinations 13.1 / 17.3, The Arena 37.6 / 80.3, Spike Courtyard 18.5 / 38.1, The Knight's
// Ride 20.7 / 23.5. The bot can't find its way through walls and pits, so The Gauntlet, Crate Rooms, Islands and The Keep
// have rough guesses from their size and kill count, to tune once played (Jordan, 2026-11-30: badges on every level).
const SWIFT = { 'First Steps': { normal: 25, hard: 29 }, 'Double Step': { normal: 16, hard: 24 }, 'Turn the Blade': { normal: 40, hard: 47 },
  'Combinations': { normal: 20, hard: 26 }, 'The Arena': { normal: 56, hard: 120 }, 'The Gauntlet': { normal: 30, hard: 38 },
  'Crate Rooms': { normal: 50, hard: 62 }, 'Islands': { normal: 40, hard: 50 }, 'Spike Courtyard': { normal: 28, hard: 57 },
  'The Keep': { normal: 60, hard: 75 }, "The Knight's Ride": { normal: 31, hard: 35 }, 'The Long Diagonal': { normal: 45, hard: 65 }, 'Boiling Point': { normal: 40, hard: 60 }, "Queen's Riposte": { normal: 45, hard: 70 }, 'Long Live the King': { normal: 90, hard: 130 }, 'Still Waters': { normal: 60, hard: 80 } };   // (the last five: guesses until they are played)
const hasBadges = L => !L.sandbox && !!SWIFT[L.name];
const swiftTarget = (L, tier) => SWIFT[L.name]?.[tier] ?? SWIFT[L.name]?.normal ?? Infinity;
const BADGE_KEY = 'pawngame.badges';
const badgeStore = (() => { try { const o = JSON.parse(localStorage.getItem(BADGE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })();
const bestOf = (name, tier) => { const b = badgeStore['best:' + name + '|' + tier]; return b && typeof b === 'object' ? b : null; };   // best time, most chips
const earnedBadges = (name, tier) => Array.isArray(badgeStore[name + '|' + tier]) ? badgeStore[name + '|' + tier] : [];
const hardOpen = L => !!L.hard && (earnedBadges(L.name, 'normal').includes('clear') || !!bestOf(L.name, 'normal'));   // Hard unlocks with a Normal clear (a best run is one, on a level without badges)
const runTime = now => state.runStart == null ? 0 : (state.runEnd ?? now) - state.runStart;
const enemyTotal = () => LV.enemies.length;
// The run so far: each badge 'lit' (still to be had), 'lost', or 'got' (won); `done` when it was earned on an earlier run
function badgeStatus(now) {
  const t = runTime(now), target = swiftTarget(LV, TIER), won = state.phase === 'won', had = earnedBadges(LV.name, TIER);
  const st = { clear: won ? 'got' : 'lit', flawless: state.runHurt ? 'lost' : won ? 'got' : 'lit',
    sweep: state.taken >= enemyTotal() ? (won ? 'got' : 'lit') : won ? 'lost' : 'lit', swift: t > target ? 'lost' : won ? 'got' : 'lit' };
  return BADGES.map(b => ({ ...b, state: st[b.key], done: had.includes(b.key), left: target - t, kills: state.taken, total: enemyTotal() }));
}
function awardBadges(now) {
  if (LV.sandbox) return;
  {   // the level's best run: fastest time and most chips banked (the level page shows them)
    const id = 'best:' + LV.name + '|' + TIER, b = bestOf(LV.name, TIER), t = runTime(now);
    badgeStore[id] = { t: Math.min(t, b?.t ?? Infinity), chips: Math.max(b?.chips ?? 0, Math.round(state.chipCount * (TIER === 'hard' ? HARD_CHIPS : 1))) };
    try { localStorage.setItem(BADGE_KEY, JSON.stringify(badgeStore)); } catch {}
  }
  if (!hasBadges(LV)) return;
  const id = LV.name + '|' + TIER, had = earnedBadges(LV.name, TIER), list = badgeStatus(now).map(b => ({ ...b, isNew: b.state === 'got' && !had.includes(b.key) }));
  const bonus = list.reduce((s, b) => s + (b.isNew ? b.bonus : 0), 0);
  badgeStore[id] = [...new Set([...had, ...list.filter(b => b.state === 'got').map(b => b.key)])];
  try { localStorage.setItem(BADGE_KEY, JSON.stringify(badgeStore)); } catch {}
  state.chipCount += bonus;   // banked with the level's chips (Hard's 1.5× included)
  state.badgeResult = { list, bonus: Math.round(bonus * (TIER === 'hard' ? HARD_CHIPS : 1)), mult: TIER === 'hard' ? HARD_CHIPS : 1 };
}

// ---------- the player's state machine ----------
// Every action runs three phases on the game clock: windup (cancellable), active (committed: the blade is live, the
// shield is up, or the pawn is in the air) and recovery (cancellable). TRANSITIONS says which queued moves may start
// from each action and phase; any other move waits in the queue. The animation follows from the same clock
// (sideChannels cross-fades a cancel), so gameplay drives the look and contact can sample any instant.
// a hop or dash turns into a swing or parry from 0.3 of the way (Jordan, 2026-11-30, from Sandbox testing; was 0.7 / 0.72,
// its landing); a hop still only follows a landing (LAND)
const PHASES = { hop: [0.22, 0.3], dash: [0.15, 0.3], swing: ACTIVE.swing.slice(), parry: ACTIVE.parry.slice() };
// Where a hop or dash has landed (whatever the sandbox sets its recovery to: a hop never chains into another before),
// and where a swing or parry may turn into a hop or dash (the sandbox can push this later than its recovery's start)
const LAND = { hop: 0.7, dash: 0.72 };
const MOVE_AFTER = { swing: PHASES.swing[1], parry: PHASES.parry[1] };
let SWING_WIND = 1;   // the swing's wind-up length against its default (sandbox)
const ANY = ['swing', 'parry', 'hop', 'dash'];
// A hop's or dash's wind-up (the crouch) lasts 0.13 s, too short to react in, so a swing or parry pressed then is
// almost always the next move of a combo (an L swipe's second leg lands there). It waits for the recovery instead of
// cancelling the hop. ?hopcancel=1 lets it cancel the hop and stay on the square, as the design's table has it.
const HOP_CANCEL = [];   // PLACEHOLDER: ['swing', 'parry'] would follow the design's table (the sandbox's hop-cancel toggle)
const TRANSITIONS = {
  hop: { windup: HOP_CANCEL, recovery: ANY },
  dash: { windup: HOP_CANCEL, recovery: ANY },
  swing: { windup: ['parry'], recovery: ANY },
  parry: { windup: ['swing'], recovery: ANY }
};
function phaseOf(a, now) {
  const u = actU(a, now), [s0, s1] = PHASES[a.kind];
  return u < s0 ? 'windup' : u < s1 ? 'active' : 'recovery';
}
const turnOf = a => (a.kind === 'swing' || (a.kind === 'parry' && PARRY_TURNS)) ? a.side * (a.q || 1) * Math.PI / 2 : 0;
// The combo queue: up to QUEUE_MAX moves, first in first out. The move at the head expires QUEUE_EXPIRY seconds after
// it got there if it still can't start. A screen direction becomes a pawn move only when that move starts, against
// the facing at that moment, so the gesture is always where you want to go or face.
const QUEUE_MAX = 3;           // PLACEHOLDER
let QUEUE_EXPIRY = 0.4;     // PLACEHOLDER: seconds
const HIT_STAGGER = 0.3;     // PLACEHOLDER: seconds the player can't act after a hit
const queue = [];
const enqueue = m => { if (queue.length < QUEUE_MAX) queue.push(m); };
const clearQueue = () => { queue.length = 0; followUp = null; };
window.__queue = queue; // for tests

// The side-move channels of a hop or dash in progress (the body at rest, squashed as the hop has it), so a swing or
// parry that cancels it can cross-fade from there
function hopChannels(a, now) {
  const h = (a.kind === 'dash' ? dashPose : hopPose)(Math.min(1, (now - a.t0) / lengthOf(a)));
  return { ...REST_CH, sy: h.sy };
}
// Start a swing or parry partway in, at the wind-up frame nearest the pose `from` (channels) at body yaw `yaw`
function enterSide(next, from, yaw, now) {
  let u0 = 0, best = Infinity;
  for (let i = 0; i <= 12; i++) {
    const t = 0.9 * ACTIVE[next.kind][0] * i / 12, c = moveChannels(next.kind, t, next.side, next.q);
    const d = CHANNELS.reduce((sum, n) => sum + (c[n] - from[n]) ** 2, 0);
    if (d < best) { best = d; u0 = t; }
  }
  const debt = yaw - (state.phi + moveChannels(next.kind, u0, next.side, next.q).turn);
  state.act = { kind: next.kind, side: next.side, q: next.q || 1, t0: now - tOf(next.kind, u0), u0, tb: now, from, debt };
}
// Start a hop or dash the way the pawn faces, if it may: never onto an enemy (its square, or the one it is hopping
// into), off the board or through a lit goal. A dash passes over its first square, enemy or not. Out of stamina, a
// dash is a plain hop. Returns whether it started.
function startHop(kind, now) {
  const [fx, fz] = facingVec(state.phi), dir = [Math.round(fx), Math.round(fz)];
  if (kind === 'dash' && state.stamina < 1) { kind = 'hop'; hudFx('empty'); }
  const n = kind === 'dash' ? DASH_SQUARES : 1;
  const lx = state.sq[0] + n * dir[0], lz = state.sq[1] + n * dir[1], land = sqKey(lx, lz);
  const lit = goalLit() && [...Array(n).keys()].some(k => isGoal(state.sq[0] + (k + 1) * dir[0], state.sq[1] + (k + 1) * dir[1]));
  // it lands on a square (never a pit or a solid one); a dash may pass over a pit or an enemy, never a wall or box
  const through = [...Array(n - 1).keys()].some(k => solid(state.sq[0] + (k + 1) * dir[0], state.sq[1] + (k + 1) * dir[1]));
  if (!inBoard(lx, lz) || solid(lx, lz) || through || enemySquares().has(land) && !enemies.some(e => e.mode === 'seal' && same(e.sq, [lx, lz])) || lit) return false;
  state.act = { kind, dir, t0: now };
  const slow = kind === 'hop' ? slowAt(state.sq, now) : 1;
  if (slow > 1) state.act.slow = slow;   // PLACEHOLDER: only a hop off a slick or marsh square drags; a dash doesn't
  if (kind === 'dash') spendStamina(now);
  return true;
}
// End the current action where it stands: a hop or dash lands (only from its recovery, where it already has), and a
// swing's or parry's quarter turn counts, cancelled or not
// A hop or dash cut short before it landed: the pawn takes its new square at once, and the travel and height it still had
// left fade out over the time the hop had left to land (pose adds state.carry), so nothing snaps
function carry(a, now) {
  const u = actU(a, now);
  if (u >= LAND[a.kind]) return;
  const dash = a.kind === 'dash', h = (dash ? dashPose : hopPose)(u), n = dash ? DASH_SQUARES : 1;
  const back = n * SQ * (h.along - 1);
  state.carry = { dx: a.dir[0] * back, dz: a.dir[1] * back, y: h.y, t0: now, dur: Math.max(0.04, (LAND[a.kind] - u) * lengthOf(a)) };
}
function settle(a, landed) {
  if (a.kind === 'hop' || a.kind === 'dash') {
    if (landed) { const n = a.kind === 'dash' ? DASH_SQUARES : 1; state.sq[0] += n * a.dir[0]; state.sq[1] += n * a.dir[1]; }
  } else state.phi += turnOf(a);
  state.act = null;
}
// Try to start the move at the head of the queue (or a held forward key's hop)
function advance(now) {
  if (state.dead || now < (state.staggerUntil ?? 0)) return;
  const a = state.act;
  const ph = a ? phaseOf(a, now) : 'idle';
  let entry = followUp ?? queue[0];
  if (ph === 'active') { if (entry) entry.headAt = now; return; }
  if (!entry) {   // a held key that points the way the pawn faces keeps it hopping, once each landing has mostly settled
    if (heldForward() && (!a || (a.kind === 'hop' && actU(a, now) >= CHAIN_AT))) { if (a) settle(a, true); startHop('hop', now); }
    return;
  }
  if (entry.headAt === undefined) entry.headAt = now;   // the expiry clock runs only while a move could start (see above)
  if (!followUp && now - entry.headAt > QUEUE_EXPIRY) { queue.shift(); return; }   // waited too long at the head
  // resolve a screen direction against the facing the move will start from: after the current move's turn once
  // that has visibly happened (its recovery), before it during its wind-up
  let next = entry;
  if (entry.kind === 'dir') {
    const phi0 = state.phi;
    if (a && ph === 'recovery') state.phi += turnOf(a);
    const fu = followUp; next = moveToward(entry);
    if (fu) followUp = fu;   // keep a pending second swing, if any (BEHIND = 'double')
    state.phi = phi0;
  }
  const take = () => { if (followUp && entry === followUp) followUp = null; else queue.shift(); };
  if (!next) { take(); return; }   // no move that way (behind, with ?behind=none)
  const side = next.kind === 'swing' || next.kind === 'parry';
  if (a && !TRANSITIONS[a.kind][ph].includes(next.kind)) return;   // not from here: it waits (until it expires)
  if (a && !side && (a.kind === 'hop' || a.kind === 'dash') && actU(a, now) < LAND[a.kind]) return;   // a hop follows a landing
  if (a && !side && (a.kind === 'swing' || a.kind === 'parry') && actU(a, now) < MOVE_AFTER[a.kind]) return;
  if (!a) {
    take(); state.combo = { n: 0, at: state.combo?.at ?? 0 };   // from rest: a new chain starts
    if (side) state.act = { kind: next.kind, side: next.side, q: next.q || 1, t0: now };
    else startHop(next.kind, now);
    return;
  }
  take();
  // A chain: a move started out of a running one (a cancel, or a link from its recovery) with an attack on either side
  // (Jordan's combo mark; plain hop-into-hop walking doesn't count). The count picks the mark's tier.
  if (side || a.kind === 'swing' || a.kind === 'parry') state.combo = { n: (state.combo?.n ?? 0) + 1, at: now };
  if (side) {
    const fromSide = a.kind === 'swing' || a.kind === 'parry';
    const from = fromSide ? sideChannels(a, now) : hopChannels(a, now);
    const yaw = state.phi + (fromSide ? from.turn : 0);
    if (!fromSide && ph === 'recovery') carry(a, now);   // still in the air: the rest of the travel blends into the swing
    settle(a, ph === 'recovery');
    enterSide(next, from, yaw, now);
  } else {
    const from = a.kind === 'swing' || a.kind === 'parry' ? sideChannels(a, now) : null;
    settle(a, ph === 'recovery');
    if (startHop(next.kind, now) && from) Object.assign(state.act, { from, tb: now });   // sword and shield cross-fade home
  }
}

// A held direction key that points the way the pawn faces keeps it hopping
const heldForward = () => [...held.values()].some(sdir => same(boardDir(sdir), facingDir(state.phi)));

function step(now) {
  if (state.restartPending || !state.phase) { state.restartPending = false; startLevel(now); }
  if (state.dead && now - state.dead.t0 > (LV.sandbox ? 2.2 : DEATH_MENU) && state.phase === 'play' && !state.paused) {
    if (LV.sandbox) respawn(now);   // the Sandbox: back on your feet where you fell, the enemies left as they are
    else onDeathMenu();   // the pause menu opens over the fallen pawn, Restart first (the node sims: straight to a restart)
  }
  if (state.phase === 'menu' || state.phase === 'intro' || state.phase === 'won' || introActive(now)) { clearQueue(); held.clear(); }
  if (state.introUntil && !introActive(now)) { state.introUntil = 0; state.zoomOut = false; }   // the opening zoom-out ends: ease in
  if (state.phase === 'play' && state.runStart == null && !introActive(now)) state.runStart = now;   // the run's clock (Swift)
  if (state.hp < (state.lastHp ?? state.hp)) state.runHurt = true;   // Flawless is lost with the first HP (a parried blade costs none)
  state.lastHp = state.hp;
  if (state.staminaAt !== null && now >= state.staminaAt) gainStamina(now);
  const a = state.act;
  if (a && actU(a, now) >= 1) settle(a, true);   // the action ran its course
  if (state.dead) { state.act = null; clearQueue(); }
  advance(now);
  stepEnemies(now);
  stepChips(now);
  checkGoal(now);
  // Rebase so render coordinates stay small however far the pawn walks.
  // Shifts are even, so every square keeps its colour and nothing visibly moves.
  for (const i of [0, 1]) {
    const off = state.sq[i] - state.origin[i];
    if (Math.abs(off) > 32) {
      const shift = off - (off & 1);
      state.origin[i] += shift;
      state.target[i ? 2 : 0] -= shift * SQ;
      for (const c of [...enemies.map(e => e.cut), state.dead]) if (c) { c.g[i ? 2 : 0] -= shift * SQ; c.pos[i ? 2 : 0] -= shift * SQ; }
    }
  }
}

let rebuildBoard = () => {};   // set once the board's pieces are baked (start)
const DURATION = { hop: HOP, dash: DASH, swing: SWING, parry: PARRY };

// ---------- the sandbox's levers ----------
// The Sandbox level's tuning panel (sandbox.js) sets `tune`. Its values apply only while the Sandbox level is loaded
// (SANDBOX_ON); every other level plays the defaults below. Durations are multipliers on the defaults, other values
// absolute. "Copy settings" in the panel exports the values that differ from these defaults.
const BASE = { HOP, DASH, SWING, PARRY_BASE, PARRY_HOLD, ENEMY_WINDUP, BRUTE_WINDUP, ARCHER_DRAW, ENEMY_HOP, ENEMY_TURN, STUCK_TURN,
  ENEMY_SWING_REST, ARCHER_REST, ARC, CAM_SPRING: CAM_SPRING / CAM_FOLLOW };   // the spring lever stays a multiple of the old rate
let KILL_REFILL = 1;   // stamina units a kill refills
const TUNE_DEFAULTS = { speed: 1, hop: 1, dash: 1, swing: 1, parry: 1, blend: BLEND, buffer: QUEUE_EXPIRY,
  hp: PLAYER_HP, god: false, stamina: STAMINA, refill: STAMINA_REFILL, killRefill: KILL_REFILL, dashSquares: DASH_SQUARES,
  arc: 1, invuln: INVULN, enemySpeed: 1, windup: 1, arrowSpeed: ARROW_SPEED, stun: STUN, freeze: false,
  hitstop: HITSTOP_DEFAULT, shake: SHAKE_DEFAULT, zoom: 1, spring: CAM_FOLLOW, hitShapes: false, danger: DANGER_MARKS, perf: false,
  hopAttack: PHASES.hop[1], dashAttack: PHASES.dash[1], swingMove: PHASES.swing[1], parryMove: PHASES.parry[1], swingWind: 1, hopCancel: false,
  spearWindup: SPEAR_WINDUP, spearSq: SPEAR_SQ, spearStun: SPEAR_STUN, checkerStep: CHECKER_STEP, checkerTell: CHECKER_TELL,
  checkerJump: CHECKER_JUMP, checkerStun: CHECKER_STUN, armorArc: ARMOR_ARC, bruteStun: BRUTE_STUN,
  chipPawn: CHIP_DROP.pawn, chipArmored: CHIP_DROP.armored, chipBrute: CHIP_DROP.brute, chipChecker: CHECKER_CHIP_EVERY, chipFade: CHIP_FADE, chipMagnet: CHIP_MAGNET,
  bishopRest: BISHOP_REST, boltTell: BISHOP_BOLT_TELL, boltSpeed: BISHOP_BOLT_SPEED, mirageTell: BISHOP_DASH_TELL, mirageSq: BISHOP_DASH_SQ, mirageCooldown: BISHOP_DASH_COOLDOWN,
  bishopAttack: 0,
  rookBurst: ROOK_BURST, rookGap: ROOK_GAP, rookRest: ROOK_REST, rookTell: ROOK_TELL, rookSlide: ROOK_SLIDE_SQ, rookCharge: ROOK_CHARGE_SQ, rookLobs: ROOK_LOBS, rookRadius: ROOK_RADIUS, oilBurn: OIL_BURN, oilSlick: OIL_SLICK, oilSlow: OIL_SLOW,
  queenPause: QUEEN_PAUSE, kingEvery: KING_EVERY, kingCap: KING_CAP, kingSeal: KING_SEAL, kingStep: KING_STEP, kingSeek: KING_SEEK, kingTell: KING_TELL, kingRest: KING_REST, kingDamage: KING_DAMAGE, kingPush: KING_PUSH, kingLast: KING_LAST, captainStep: CAPTAIN_STEP, captainWheels: CAPTAIN_WHEELS, napReveal: NAP_REVEAL, napStep: NAP_STEP, rangerTell: RANGER_TELL, rangerSq: RANGER_SQ, rangerWind: RANGER_WIND, rangerRest: RANGER_REST, engineerEvery: ENGINEER_EVERY, engineerTell: ENGINEER_TELL, bombFuse: BOMB_FUSE, qmTell: QM_TELL, qmSpeed: QM_SPEED, qmReload: QM_RELOAD, qmWind: QM_WIND, qmRest: QM_REST,
  queenTell: QUEEN_TELL, queenSq: QUEEN_SQ, queenWindup: QUEEN_WINDUP, queenRest: QUEEN_REST, queenFast: QUEEN_FAST,
  steelHp: STEEL.hp, steelMove: STEEL.move, steelWind: STEEL.wind };
const tune = { ...TUNE_DEFAULTS };
// The upgrade shop (design thread, 2026-11-30; design/shop-pause-steel.md): ten tracks of small steps, bought in order
// with banked chips (prices P, about 1.45× a tier). Every level but the Sandbox plays with them; the Sandbox has its
// own levers. `show(n)` is the stat with n tiers bought. Bought tiers are kept in localStorage, like the chip total.
const D = TUNE_DEFAULTS;
const UPGRADES = [
  { key: 'hp', group: 'Body', name: 'Max health', prices: [20, 40, 70], show: n => `${D.hp + n} HP` },
  { key: 'stamina', group: 'Body', name: 'Stamina', prices: [40, 80], show: n => `${D.stamina + n} units` },
  { key: 'refill', group: 'Body', name: 'Stamina refill', prices: [10, 15, 22, 32, 45, 60], show: n => `${D.refill - 0.5 * n} s a unit` },
  { key: 'length', group: 'Sword', name: 'Sword length', prices: [8, 12, 18, 26, 36], show: n => `+${5 * n}% reach` },
  { key: 'arc', group: 'Sword', name: 'Swing arc', prices: [8, 12, 18, 26, 36], show: n => `+${6 * n}% sweep` },
  { key: 'cooldown', group: 'Sword', name: 'Sword cooldown', prices: [25, 50], show: n => `${15 * n}% quicker recovery` },
  { key: 'parry', group: 'Shield', name: 'Parry window', prices: [10, 15, 22, 32, 45], show: n => `+${20 * n} ms` },
  { key: 'stun', group: 'Shield', name: 'Parry stun', prices: [10, 15, 22, 32, 45], show: n => `${(D.stun + 0.1 * n).toFixed(1)} s` },
  { key: 'magnet', group: 'Chips', name: 'Chip magnet', prices: [6, 9, 13, 19], show: n => `${+(D.chipMagnet + 0.25 * n).toFixed(3)} squares` },
  { key: 'linger', group: 'Chips', name: 'Chip linger', prices: [6, 9, 13, 19], show: n => `${D.chipFade + n} s` }];
const UPG_KEY = 'pawngame.upgrades', NO_UPG = Object.fromEntries(UPGRADES.map(u => [u.key, 0]));
const upg = (() => { try { const o = JSON.parse(localStorage.getItem(UPG_KEY) || '{}');
  return Object.fromEntries(UPGRADES.map(u => [u.key, Math.max(0, Math.min(u.prices.length, Math.floor(Number(o[u.key]) || 0)))])); } catch { return { ...NO_UPG }; } })();
let SWORD_K = 1, REC_K = 1;   // the sword length and cooldown upgrades
let SANDBOX_ON = false;
const sandboxClock = { paused: false, step() {} };
const godMode = () => SANDBOX_ON && tune.god;
function applyTune() {
  const t = SANDBOX_ON ? tune : TUNE_DEFAULTS, u = SANDBOX_ON ? NO_UPG : upg;
  HOP = BASE.HOP * t.hop; DASH = BASE.DASH * t.dash; SWING = BASE.SWING * t.swing;
  PARRY_BASE = BASE.PARRY_BASE * t.parry; PARRY_HOLD = BASE.PARRY_HOLD * t.parry + 0.02 * u.parry; PARRY = PARRY_BASE + PARRY_HOLD;
  ACTIVE.parry[0] = PHASES.parry[0] = 0.15 * PARRY_BASE / PARRY; ACTIVE.parry[1] = PHASES.parry[1] = (0.6 * PARRY_BASE + PARRY_HOLD) / PARRY;   // the shield up
  SWING_WIND = t.swingWind; SWORD_K = 1 + 0.05 * u.length; REC_K = 1 - 0.15 * u.cooldown;
  Object.assign(DURATION, { hop: HOP, dash: DASH, swing: swingSegs().reduce((a, b) => a + b), parry: PARRY });
  // Blends: where a hop or dash may turn into a swing or parry (its recovery starts), where a swing or parry may turn
  // into a hop or dash, and whether a hop's crouch cancels into a swing or parry
  PHASES.hop[1] = t.hopAttack; PHASES.dash[1] = t.dashAttack;
  MOVE_AFTER.swing = Math.max(PHASES.swing[1], t.swingMove); MOVE_AFTER.parry = Math.max(PHASES.parry[1], t.parryMove);
  HOP_CANCEL.length = 0; if (t.hopCancel) HOP_CANCEL.push('swing', 'parry');
  BLEND = t.blend; QUEUE_EXPIRY = t.buffer;
  PLAYER_HP = t.hp + u.hp; STAMINA = t.stamina + u.stamina; STAMINA_REFILL = Math.max(0.5, t.refill - 0.5 * u.refill); KILL_REFILL = t.killRefill; DASH_SQUARES = t.dashSquares;
  ARC = BASE.ARC * t.arc * (1 + 0.06 * u.arc); INVULN = t.invuln;
  ESPEED = t.enemySpeed;
  ENEMY_HOP = BASE.ENEMY_HOP / ESPEED; ENEMY_TURN = BASE.ENEMY_TURN / ESPEED; STUCK_TURN = BASE.STUCK_TURN / ESPEED;
  ENEMY_SWING_REST = BASE.ENEMY_SWING_REST / ESPEED; ARCHER_REST = BASE.ARCHER_REST / ESPEED;
  ENEMY_WINDUP = BASE.ENEMY_WINDUP * t.windup; BRUTE_WINDUP = BASE.BRUTE_WINDUP * t.windup; ARCHER_DRAW = BASE.ARCHER_DRAW * t.windup;
  ENEMY_SWING = ENEMY_WINDUP + ENEMY_SLASH; BRUTE_SWING = BRUTE_WINDUP + BRUTE_SLASH + BRUTE_RECOVER;
  ARROW_SPEED = t.arrowSpeed; STUN = t.stun + 0.1 * u.stun;
  Object.assign(CHIP_DROP, { pawn: t.chipPawn, spear: t.chipPawn, archer: t.chipPawn, checker: 1, armored: t.chipArmored, captain: t.chipArmored + 1, brute: t.chipBrute, knight: t.chipBrute, bishop: t.chipBrute, rook: t.chipBrute, queen: t.chipBrute, king: 2 * t.chipBrute });
  CHECKER_CHIP_EVERY = t.chipChecker; CHIP_FADE = t.chipFade + u.linger; CHIP_MAGNET = t.chipMagnet + 0.25 * u.magnet; CHIP_BLINK = Math.max(0, CHIP_FADE - 2);
  BISHOP_REST = t.bishopRest; BISHOP_BOLT_TELL = t.boltTell * t.windup; BISHOP_BOLT_SPEED = t.boltSpeed;
  BISHOP_PATTERN = t.bishopAttack;
  BISHOP_DASH_TELL = t.mirageTell * t.windup; BISHOP_DASH_SQ = t.mirageSq; BISHOP_DASH_COOLDOWN = t.mirageCooldown;
  QUEEN_PAUSE = t.queenPause; KING_EVERY = t.kingEvery / ESPEED; KING_CAP = t.kingCap; KING_SEAL = t.kingSeal; KING_STEP = t.kingStep / ESPEED; KING_SEEK = t.kingSeek; KING_TELL = t.kingTell * t.windup; KING_REST = t.kingRest; KING_DAMAGE = t.kingDamage; KING_PUSH = t.kingPush; KING_LAST = t.kingLast; CAPTAIN_STEP = t.captainStep; CAPTAIN_WHEELS = t.captainWheels;
  NAP_REVEAL = t.napReveal; NAP_STEP = t.napStep; RANGER_TELL = t.rangerTell * t.windup; RANGER_SQ = t.rangerSq; RANGER_WIND = t.rangerWind * t.windup; RANGER_REST = t.rangerRest;
  ENGINEER_EVERY = t.engineerEvery; ENGINEER_TELL = t.engineerTell * t.windup; BOMB_FUSE = t.bombFuse; QM_TELL = t.qmTell * t.windup; QM_SPEED = t.qmSpeed; QM_RELOAD = t.qmReload; QM_WIND = t.qmWind * t.windup; QM_REST = t.qmRest;
  QUEEN_TELL = t.queenTell * t.windup; QUEEN_SQ = t.queenSq; QUEEN_WINDUP = t.queenWindup * t.windup; QUEEN_REST = t.queenRest; QUEEN_FAST = t.queenFast;
  ROOK_BURST = t.rookBurst; ROOK_GAP = t.rookGap; ROOK_REST = t.rookRest; ROOK_TELL = t.rookTell * t.windup; ROOK_SLIDE_SQ = t.rookSlide; ROOK_CHARGE_SQ = t.rookCharge;
  ROOK_LOBS = t.rookLobs; ROOK_RADIUS = t.rookRadius; OIL_BURN = t.oilBurn; OIL_SLICK = t.oilSlick; OIL_SLOW = t.oilSlow;
  Object.assign(STEEL, { hp: t.steelHp, move: t.steelMove, wind: t.steelWind });
  SPEAR_WINDUP = t.spearWindup * t.windup; SPEAR_SQ = t.spearSq; SPEAR_STUN = t.spearStun; CHECKER_STEP = t.checkerStep;
  CHECKER_TELL = t.checkerTell * t.windup; CHECKER_JUMP = t.checkerJump; CHECKER_STUN = t.checkerStun; ARMOR_ARC = t.armorArc; BRUTE_STUN = t.bruteStun;
  CAM_SPRING = BASE.CAM_SPRING * t.spring; DANGER_MARKS = t.danger;
  state.hp = Math.min(state.hp, PLAYER_HP); state.stamina = Math.min(state.stamina, STAMINA);
}
// Feel ("juice"): a hit-stop that holds the game clock, and a camera shake; the Sandbox's levers, else the defaults
let juice = () => {};   // set once the camera is up (start)
let hudFx = () => {};
// The juice effects run on real time, so they keep moving through a hit-stop (the game clock holds; a test's __clock
// stands in for both)
const fxClock = () => globalThis.__clock ?? (typeof performance === 'undefined' ? 0 : performance.now() / 1000);   // HUD juice (the HUD sets it): 'hurt', 'empty'
// A successful parry: the burst at the shield's centre
function parryBurst(p) { state.fxBurst = { at: add([p.x, p.y, p.z], mv(p.A, p.shieldAt)), t0: fxClock() }; }
let gameNow = () => 0;   // the game clock (start)
let onSandbox = () => {};   // shows or hides the sandbox panel's button (HUD)
const DEATH_MENU = 1.2;   // seconds of the death animation before the pause menu opens (P)
let onDeathMenu = () => { state.restartPending = true; }, onLevelStart = () => {};   // (HUD)
const toRender = sq => [(sq[0] - state.origin[0]) * SQ, (sq[1] - state.origin[1]) * SQ];

// Side moves (swing, parry) as named channels, so one can blend into another. `turn` is the body's yaw on top of
// state.phi; the sword and shield channels are relative to the body.
const CHANNELS = ['sy', 'sweep', 'lean', 'reach', 'shSweep', 'shFace', 'shY', 'shR', 'shTilt'];
const REST_CH = { turn: 0, sy: 1, sweep: 0, lean: 0, reach: 0, shSweep: SHIELD_REST.sweep, shFace: 0, shY: SHIELD_REST.y, shR: SHIELD_REST.r, shTilt: 0 };
function moveChannels(kind, u, side, q = 1) {
  if (kind === 'swing') {
    const s = (q === 2 ? spinPose : swingPose)(u, side);
    // tuck the shield round to the side the swing ends on, out of the blade's arc, then bring it back in front
    const tuck = u < 0.2 ? ease(u / 0.2) : u < 0.75 ? 1 : 1 - ease((u - 0.75) / 0.25);
    return { turn: s.turn, sy: s.sy, sweep: s.sweep, lean: s.lean, reach: s.reach,
      shSweep: SHIELD_REST.sweep + (side * SHIELD_TUCK.sweep - SHIELD_REST.sweep) * tuck, shFace: 0,
      shY: SHIELD_REST.y + (SHIELD_TUCK.y - SHIELD_REST.y) * tuck, shR: SHIELD_REST.r + (SHIELD_TUCK.r - SHIELD_REST.r) * tuck, shTilt: 0,
      slashing: s.slashing, parrying: false };
  }
  const b = parryPose(u, side);
  if (q === 2) {   // 180° block: the body pre-turns past a quarter during the cock, so the bash and hold sit round the
    // back (covering the square behind and both back diagonals); the extra comes back off in the final turn
    const pre = side * (Math.PI / 2 + PARRY_180_EXTRA) * ease(Math.min(1, u / 0.15))
      - side * PARRY_180_EXTRA * (u < 0.6 ? 0 : ease((u - 0.6) / 0.4));
    b.turn += pre;
  }
  return { turn: b.turn, sy: b.sy, sweep: b.sword.sweep, lean: b.sword.lean, reach: 0,
    shSweep: b.shield.sweep, shFace: b.shield.face, shY: b.shield.y, shR: b.shield.r, shTilt: b.shield.tilt,
    slashing: false, parrying: b.parrying };
}
// A move's progress u from the seconds since it started, and back. The swing's wind-up (u 0–0.25) can be stretched
// or shortened by the sandbox's wind-up lever (SWING_WIND × its default length) without changing the slash and recovery.
// The sword cooldown upgrade shortens the recovery (u 0.55–1) the same way (REC_K × its default length).
const swingSegs = () => [0.25 * SWING * SWING_WIND, 0.3 * SWING, 0.45 * SWING * REC_K];   // wind-up, slash, recovery (s)
const uOf = (kind, e) => {
  if (kind !== 'swing') return e / DURATION[kind];
  const [w, s, r] = swingSegs();
  return e < w ? 0.25 * e / w : e < w + s ? 0.25 + 0.3 * (e - w) / s : 0.55 + 0.45 * (e - w - s) / r;
};
const tOf = (kind, u) => {
  if (kind !== 'swing') return u * DURATION[kind];
  const [w, s, r] = swingSegs();
  return u < 0.25 ? w * u / 0.25 : u < 0.55 ? w + s * (u - 0.25) / 0.3 : w + s + r * (u - 0.55) / 0.45;
};
const lengthOf = a => DURATION[a.kind] * (a.slow ?? 1);   // a hop off slick oil runs slower
const actU = (a, now) => Math.min(1, Math.max(a.u0 ?? 0, uOf(a.kind, (now - a.t0) / (a.slow ?? 1))));
// The channels of the current side move at `now`, cross-faded from where a cancelled move left off. This is the
// cross-fade K.machine does (smoothstep over BLEND seconds from a snapshot), written as a function of the game clock
// so contact sub-steps can sample any instant. The body's turn blends over the rest of the move instead, so a
// cancelled quarter turn unwinds smoothly. Hit and block timing (slashing, parrying) come from the clock alone.
function sideChannels(a, now) {
  const u = actU(a, now), c = moveChannels(a.kind, u, a.side, a.q);
  if (a.from) {
    const k = ease(Math.min(1, Math.max(0, (now - a.tb) / BLEND)));
    for (const n of CHANNELS) c[n] = a.from[n] + (c[n] - a.from[n]) * k;
    c.turn += a.debt * (1 - ease(Math.min(1, Math.max(0, (u - a.u0) / (1 - a.u0)))));
  }
  return c;
}

// Player pose, including where the sword is
function pose(now) {
  let [x, z] = toRender(state.sq);
  let y = 0, phi = state.phi, A = rotY(phi);
  let c = { ...REST_CH }, slashing = false, parrying = false, u = 0, side = 0;
  const a = state.act;
  if (a?.kind === 'hop' || a?.kind === 'dash') {
    const dash = a.kind === 'dash';
    const h = (dash ? dashPose : hopPose)(Math.min(1, (now - a.t0) / lengthOf(a)));
    const d = (dash ? DASH_SQUARES : 1) * SQ * h.along;
    x += a.dir[0] * d; z += a.dir[1] * d; y = h.y;
    A = K.M.mul(hopMatrix(h, a.dir), rotY(phi));
    if (dash) { c.lean = -0.5 * Math.min(1, Math.max(0, -h.tilt / 0.4)); c.shR += 0.04; }   // sword and shield swept back by the rush
    if (a.from) {   // started from a swing's or parry's recovery: the sword and shield blend back from where it left them
      const k = ease(Math.min(1, Math.max(0, (now - a.tb) / BLEND)));
      for (const n of CHANNELS) if (n !== 'sy') c[n] = a.from[n] + (c[n] - a.from[n]) * k;
    }
  } else if (a?.kind === 'swing' || a?.kind === 'parry') {
    u = actU(a, now); side = a.side;
    c = sideChannels(a, now);
    if (a.clangAt !== undefined && now >= a.clangAt) c.sweep -= a.side * 0.5 * Math.exp(-(now - a.clangAt) * 9);   // knocked back off the shield
    ({ slashing, parrying } = c);
    phi += c.turn;
    A = K.M.mul(scaleY(c.sy), rotY(phi));
  }
  const kn = state.knock;
  if (kn && now < kn.t0 + kn.dur) { const k = 1 - ease(Math.max(0, (now - kn.t0) / kn.dur)); x += kn.dx * k; z += kn.dz * k; if (kn.up) y += kn.up * 4 * k * (1 - k); }
  const cr = state.carry;
  if (cr && now < cr.t0 + cr.dur && (a?.kind === 'swing' || a?.kind === 'parry')) {
    const k = 1 - ease(Math.max(0, (now - cr.t0) / cr.dur));
    x += cr.dx * k; z += cr.dz * k; y += cr.y * k;
  }
  const hurt = now - state.hurtAt;   // flinch when hit: a sharp squash that rings out
  if (hurt >= 0 && hurt < 0.45) A = K.M.mul(scaleY(1 - 0.16 * Math.exp(-7 * hurt) * Math.cos(hurt * 28)), A);
  return build({ x, y, z, A, phi, c, slashing, parrying, u, side, now });
}
// Sword and shield matrices from the channels
function build(p) {
  const c = p.c;
  // Sword: carried round the pawn's axis by `sweep`, tilted outward by `lean`, held further out by `reach`
  p.grip = mv(rotY(c.sweep), [HAND[0], HAND[1], HAND[2] - c.reach]);
  p.swordA = K.M.mul(rotY(c.sweep), K.M.rot([1, 0, 0], -c.lean));
  if (SWORD_K !== 1) p.swordA = K.M.mul(p.swordA, uniform(SWORD_K));   // the sword length upgrade: a longer blade (contact follows)
  // Shield: carried round the pawn's axis, its face pointing outward along `sweep`; face is an extra turn on its own axis
  p.shieldAt = mv(rotY(c.shSweep), [0, c.shY, -c.shR]);
  p.shieldA = K.M.mul(rotY(c.shSweep + c.shFace), K.M.rot([1, 0, 0], c.shTilt));
  return p;
}
// Render-only follow-through: springs on the sword's tilt and the shield's face hide what seams a cancel leaves.
// Contact always uses the unsprung pose.
const FOLLOW = 900;   // spring stiffness; ?follow=0 turns it off
let springs = null;
function followThrough(p, dt) {
  if (!FOLLOW || !K.spring) return p;
  const keys = ['lean', 'shFace', 'shTilt'];
  springs ??= keys.map(k => K.spring(p.c[k], FOLLOW, 0.55));
  const c = { ...p.c };
  keys.forEach((k, i) => { c[k] = springs[i].step(p.c[k], dt); if (typeof c[k] !== 'number') c[k] = springs[i].x; });
  return build({ ...p, c });
}

// World-space point t along the blade, for a pose (the player's or an enemy's)
function bladePoint(p, t) {
  return add([p.x, p.y, p.z], mv(p.A, add(p.grip, mv(p.swordA, [0, t, 0]))));
}

// The rider's spear thrust, t in seconds: the pawn's wind-up (the spear drawn forward along its side, trembling), then
// a sweep from the front square on that side round to the back one, and back to rest. `aim` turns the spear about the
// vertical through the grip (0: straight out to the side; + toward the front).
function riderSwing(t, e) {
  const { rest, front, back } = SPEAR_AIM;
  if (t >= riderSwingLength(e)) return { aim: rest, slashing: false };
  if (t < riderWindup(e)) { const w = ease(t / riderWindup(e)); return { aim: rest + (front - rest) * w + 0.04 * Math.sin(t * 45) * w, slashing: false }; }
  const a = (t - riderWindup(e)) / ENEMY_SLASH;
  if (a < 0.4) return { aim: front + (back - front) * ease(a / 0.4), slashing: true };
  return { aim: back + (rest - back) * ease((a - 0.4) / 0.6), slashing: false };
}
const knightTs = () => { const ts = []; for (let t = 0.45; t <= SPEAR_REACH + 1e-6; t += 0.1) ts.push(t); return ts; };   // contact along the spear from the grip
function knightPose(e, now) {
  let [x, z] = toRender(e.sq), y = 0, phi = phiOf(e.dir), pitch = 0, roll = 0, aim = SPEAR_AIM.rest, slashing = false;
  const u = now - e.t0, pace = knightPace(e);
  if (e.mode === 'drop') { if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); } }
  else if (e.mode === 'ktell') {   // rears back, trembling more and more
    const w = Math.min(1, u / (KNIGHT_TELL * pace * tellK(e)));
    pitch = -0.18 * ease(w) + 0.04 * Math.sin(u * 50) * w;
  } else if (e.mode === 'leap') {
    const k = Math.max(0, Math.min(1, u / KNIGHT_LEAP)), [sx, sz] = toRender(knightPath(e, k));
    x = sx; z = sz; y = 0.3 * Math.sin(Math.PI * k);
    const a0 = phiOf(e.major), a1 = phiOf(e.minor);
    phi = e.turnFrom + wrapAngle(a0 - e.turnFrom) * ease(Math.min(1, k / 0.2));
    if (k > 0.45) phi = a0 + wrapAngle(a1 - a0) * ease(Math.min(1, (k - 0.45) / 0.4));
    pitch = 0.22 * Math.sin(Math.PI * k);   // leaning into the run
  } else if (e.mode === 'swing') ({ aim, slashing } = riderSwing(u, e));
  else if (e.mode === 'idle') {   // calm while mounted; unseated it tosses its head and stamps
    if (e.mounted) pitch = 0.025 * Math.sin(now * 2 * Math.PI);
    else { pitch = 0.07 * Math.sin(now * 6 * Math.PI); const st = (now % 0.8) / 0.8; y = st < 0.15 ? 0.04 * Math.sin(Math.PI * st / 0.15) : 0; }
  }
  if (e.blocked && e.mode === 'swing') { const k = Math.min(1, (now - e.blockedAt) / 0.45); roll = -0.25 * Math.sin(Math.PI * k); aim += (SPEAR_AIM.front - aim) * Math.sin(Math.PI * k) * 0.5; }
  const [fx, fz] = facingVec(phi), f = [fx, 0, fz], right = [-fz, 0, fx];
  const A = K.M.mul(K.M.rot(f, roll), K.M.mul(K.M.rot(right, pitch), rotY(phi)));
  const side = e.side ?? 1, spearA = rotY(side * aim), grip = RIDER_GRIP(side), out = mv(spearA, [side, 0, 0]);
  // contact: points along the spear's line on the ground plan, at the player's sword height (the spear dips to about
  // chest height out at the squares). The geometry decides what it hits (Jordan, 2026-11-30), and RIDER_SQUARES marks
  // every square it reaches
  const bladeAt = t => add([x, y, z], mv(A, [grip[0] + out[0] * t, 0.75, grip[2] + out[2] * t]));
  return { x, y, z, A, grip: RIDER_PIVOT, swordA: I3, spearA, side, slashing: slashing && !e.blocked, phi, now, sdf: knightSDF, weapon: knightTs(), weaponR: 0.12, bladeAt };
}
// The unseated rider (the knight's weapon part): it tips over sideways and drops from the saddle onto its square over
// RIDER_FALL s (the art thread's knock-off), then is gone; a pawn takes its place there
function riderOff(e, now, rig) {
  const f = e.riderFall, u = f ? (now - f.t0) / RIDER_FALL : 1, part = `e${e.i}sword`;
  if (!f || u >= 1 || !f.sq) return false;   // (the caller hides it)
  const k = Math.max(0, u), seat = add(EREST(e.i), RIDER_PIVOT), phi = phiOf(e.dir), [fx, fz] = facingVec(phi);
  const from = add(toRender3(e.sq), mv(rotY(phi), RIDER_PIVOT)), to = toRender3(f.sq);
  const at = [from[0] + (to[0] - from[0]) * k, from[1] * (1 - k * k) + 0.25 * Math.sin(Math.PI * k), from[2] + (to[2] - from[2]) * k];
  rig.set(part, K.M.mul(K.M.rot([fx, 0, fz], -0.9 * ease(k)), rotY(phi)), seat, at);
  return true;
}
const toRender3 = sq => { const [x, z] = toRender(sq); return [x, 0, z]; };
// The knight's contact shape: a column round its body
function knightSDF([x, y, z]) {
  return Math.max(Math.hypot(x, z) - 0.5, Math.abs(y - KNIGHT_TOP / 2) - KNIGHT_TOP / 2);
}
// The bishop, and what it does with its staff ({ A, up }: the staff turned about the grip and lifted). It bows now and then at rest. A laser: it
// lifts the staff, then levels it at the player, and the beam leaves the staff's head. A spread: it winds the staff back overhead, then
// sweeps it across as the three embers fly. A dash: it knocks the staff on the floor twice, then spins away with it held out
function bishopPose(e, now) {
  let [x, z] = toRender(e.sq), y = 0, phi = bishopPhi(e), pitch = 0, tall = 1, yaw = 0, tip = 0, up = 0;
  const u = now - e.t0, bolt = e.mode === 'boltTell', dash = e.mode === 'mirageTell', w = Math.min(1, u / ((bolt ? BISHOP_BOLT_TELL : BISHOP_DASH_TELL) * tellK(e)));
  const E = ease(w), part = (a, b, v = u) => ease(Math.max(0, Math.min(1, (v - a) / (b - a)))), LEVEL = -1.85;
  if (bolt || dash) phi = e.turnFrom + wrapAngle(phi - e.turnFrom) * ease(Math.min(1, w / 0.4));
  if (e.mode === 'drop') { if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); } }
  else if (bolt && e.shot.kind === 1) { const lift = part(0, 0.35, w), level = part(0.4, 0.8, w); up = 0.4 * lift * (1 - level); tip = LEVEL * level; yaw = 0.33 * level; pitch = -0.1 * lift + 0.04 * level; }
  else if (bolt) { up = 0.45 * E; tip = 0.45 * E; yaw = -1.1 * E; tall = 1 + 0.1 * E; pitch = -0.12 * E; phi -= 0.3 * E; }
  else if (dash) { up = 0.34 * Math.abs(Math.sin(2 * Math.PI * w)); pitch = 0.1 * E; phi += 0.05 * Math.sin(u * 40) * w; }
  else if (e.mode === 'mirage') {
    const k = Math.min(e.rush.n, u / BISHOP_DASH_SQ);
    [x, z] = toRender([e.rush.from[0] + k * e.rush.d[0], e.rush.from[1] + k * e.rush.d[1]]);
    phi += 2 * Math.PI * ease(Math.min(1, k / e.rush.n)); pitch = 0.18; tip = -1.2; up = 0.2;
  } else if (e.mode === 'idle') {
    const free = part(0.4, 0.9);
    if (e.did === 1) { const back = part(BEAM_LIFE, BEAM_LIFE + 0.35); tip = LEVEL * (1 - back); yaw = 0.33 * (1 - back); pitch = -0.1 * (1 - back) + 0.015 * Math.sin(u * 70) * (1 - back); }   // held on the beam, shaking
    else if (e.did === 2) { const sweep = part(0, 0.16), back = 1 - part(0.28, 0.6); tip = (0.45 - 1.85 * sweep) * back; yaw = (-1.1 + 2.3 * sweep) * back; up = (0.45 - 0.25 * sweep) * back; phi += (-0.3 + 0.7 * sweep) * back; pitch = 0.2 * sweep * back; }
    else if (e.did) { const back = 1 - part(0, 0.2); tip = -1.2 * back; up = 0.2 * back; pitch = 0.18 * back; }
    pitch += 0.2 * Math.pow(Math.max(0, Math.sin(now * 1.1)), 6) * (e.did ? free : 1);
  }
  const prop = { A: K.M.mul(rotY(yaw), K.M.rot([1, 0, 0], tip)), up };
  const [fx, fz] = facingVec(phi);
  const fl = now - (e.flinchAt ?? -9), roll = fl >= 0 && fl < FLINCH ? 0.2 * Math.sin(Math.PI * fl / FLINCH) : 0;
  const A = K.M.mul(K.M.rot([fx, 0, fz], roll), K.M.mul(K.M.rot([-fz, 0, fx], -pitch), K.M.mul(rotY(phi), [1, 0, 0, 0, tall, 0, 0, 0, 1])));
  return { x, y, z, A, prop, grip: [0, 0, 0], swordA: I3, slashing: false, phi, now, sdf: bishopSDF, weapon: [], weaponR: 0 };
}
// Its contact shape: a column round its body, as the knight's
function bishopSDF([x, y, z]) { return Math.max(Math.hypot(x, z) - 0.45, Math.abs(y - BISHOP_TOP / 2) - BISHOP_TOP / 2); }
// The rook: round, so it never turns; it leans away from where it is about to slide, shaking, then into the slide, and
// squashes and springs back as it erupts
function rookPose(e, now) {
  let [x, z] = toRender(e.sq), y = 0, lean = 0, shake = 0;
  const u = now - e.t0, d = e.aim ?? [0, 1], er = now - (e.eruptAt ?? -9);
  if (e.mode === 'drop') { if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); } }
  else if (e.mode === 'slideTell') { const w = Math.min(1, u / (ROOK_TELL * tellK(e))); lean = -(e.charging ? 0.2 : 0.1) * ease(w); shake = (e.charging ? 0.035 : 0.015) * Math.sin(u * 55) * w; }
  else if (e.mode === 'slide') { const r = e.rush, k = Math.min(r.n, u / r.per); [x, z] = toRender([r.from[0] + k * r.d[0], r.from[1] + k * r.d[1]]); lean = e.charging ? 0.26 : 0.14; }
  else if (e.mode === 'idle' && e.rush) lean = -0.2 * Math.exp(-7 * u) * Math.cos(u * 14);   // rocks back out of a slide
  const sy = er >= 0 && er < ROOK_ERUPT ? 1 - 0.22 * Math.exp(-6 * er) * Math.cos(er * 26) : 1;
  const A = K.M.mul(K.M.rot([d[1], 0, -d[0]], lean), scaleY(sy));
  return { x: x + shake * d[1], y, z: z + shake * d[0], A, grip: [0, 0, 0], swordA: I3, slashing: false, phi: 0, now, sdf: rookSDF, weapon: [], weaponR: 0 };
}
// The oil in its top as it moves: how far it tips along the slide (radians, + heaped at the back). It lags as the rook sets off,
// then surges over the front as it stops and rocks to rest
function rookSlosh(e, now) {
  const r = e.rush, u = r ? now - r.t0 : -1, end = r ? r.n * r.per : 0, big = r && r.per < 0.12 ? 1.25 : 1;
  const s = u < 0 ? 0 : u < end ? big * (0.4 * (1 - Math.exp(-u / 0.06)) + 0.07 * Math.sin(u * 24)) : big * 0.4 * Math.exp(-3.5 * (u - end)) * Math.cos(12 * (u - end));
  return { tip: s, d: r?.d ?? [0, 1] };
}
function rookSDF([x, y, z]) { return Math.max(Math.hypot(x, z) - 0.47, Math.abs(y - ROOK_TOP / 2) - ROOK_TOP / 2); }
// The queen: she leans into her flight and swerves round a player in the way; her swing coils back, sweeps right round and
// unwinds; in her pause the sword drops and she sags, open. Parried, the blade springs up and she rocks back
function queenPose(e, now) {
  let [x, z] = toRender(e.sq), y = 0, pitch = 0, sweep = -0.35, lean = 0.3, slashing = false, sy = 1;
  const u = Math.max(0, now - e.t0), q = e.quick ?? 1, to = e.face ?? phiOf(e.dir), by = wrapAngle(to - (e.turnFrom ?? to)), turn = s => to - by * (1 - ease(Math.min(1, u / s)));
  let phi = to;
  if (e.mode === 'drop') { if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); } }
  else if (e.mode === 'queenTell') { const T = QUEEN_TELL * tellK(e) * q, w = Math.min(1, u / T); phi = turn(T); pitch = -0.22 * ease(w); sy = 1 - 0.06 * w; }
  else if (e.mode === 'lunge' || e.mode === 'flee') {
    const f = Math.min(1, u / queenFlight(e)), k = e.path.length * (e.mode === 'flee' ? easeOut(f) : ease(f)), s = e.swerve ? Math.max(0, 1 - Math.abs(k - e.swerve.k)) : 0, off = 0.75 * SQ * s * s * (3 - 2 * s);
    x += e.aim[0] * SQ * k; z += e.aim[1] * SQ * k; if (off) { x += e.swerve.way[0] * off; z += e.swerve.way[2] * off; }
    y = 0.3 * Math.sin(Math.PI * f); phi = turn(0.1); pitch = 0.34 * Math.sin(Math.PI * Math.min(1, f * 1.1)); sweep = -0.35 - 0.9 * f * (1 - f); lean = 0.3 + 0.9 * Math.sin(Math.PI * f);
  } else if (e.mode === 'swing') {
    const W = QUEEN_WINDUP * tellK(e) * q, S = QUEEN_SLASH * q, flat = Math.PI / 2, s0 = e.side * QUEEN_ARC;
    phi = turn(0.6 * W);
    if (u < W) { const w = ease(u / W); sweep += (s0 - sweep) * w; lean += (flat - lean) * w + 0.05 * Math.sin(u * 45) * w; sy = 1 - 0.08 * w; }
    else if (u < W + S) { sweep = s0 * (1 - 2 * (u - W) / S); lean = flat; slashing = !e.blocked; pitch = 0.1; }
    else { const w = ease(Math.min(1, (u - W - S) / (QUEEN_RECOVER * q))); sweep = -s0 + (-0.35 + s0) * w; lean = flat; }
  } else if (e.mode === 'poise') {
    const w = ease(Math.min(1, (now - (e.blocked ? e.blockedAt : e.t0)) / 0.25));
    lean = Math.PI / 2 + 0.75 * w; pitch = 0.1 * w + 0.02 * Math.sin(now * 5); sy = 1 - 0.05 * w;
  } else pitch = 0.015 * Math.sin(now * 2);
  if (e.blocked) {
    const k = Math.min(1, (now - e.blockedAt) / 0.45), jolt = Math.sin(Math.PI * k);
    lean *= 1 - 0.7 * jolt; pitch -= 0.4 * jolt;
  }
  const [fx, fz] = facingVec(phi), fl = now - (e.flinchAt ?? -9), roll = fl >= 0 && fl < FLINCH ? 0.2 * Math.sin(Math.PI * fl / FLINCH) : 0;
  const A = K.M.mul(K.M.rot([fx, 0, fz], roll), K.M.mul(K.M.rot([-fz, 0, fx], -pitch), K.M.mul(scaleY(sy), rotY(phi))));
  return { x, y, z, A, grip: mv(rotY(sweep), QUEEN_HAND), swordA: K.M.mul(rotY(sweep), K.M.rot([1, 0, 0], -lean)), slashing, phi, now, sdf: queenSDF, weapon: QUEEN_TS, weaponR: BLADE_R };
}
const QUEEN_TS = []; for (let t = 0.1; t <= QUEEN_BLADE + 1e-6; t += 0.08) QUEEN_TS.push(t);
function queenSDF([x, y, z]) { return Math.max(Math.hypot(x, z) - 0.45, Math.abs(y - QUEEN_TOP / 2) - QUEEN_TOP / 2); }
// Enemy pose: position, matrix (about its bake spot) and its sword
function enemyPose(e, now) {
  const q = basePose(e, now);
  if (e.mode !== 'drop' || !e.def?.sealed) return q;
  // rising out of a royal seal: it grows up from the floor, a little too tall, and settles (in place of the drop from above)
  const u = now - e.t0, f = u / 0.4;
  if (f < 1) q.y -= 4 * (1 - f * f);
  q.A = K.M.mul(scaleY(f < 1 ? 0.04 + 1.06 * easeOut(Math.max(0, f)) : 1 + 0.1 * (1 - ease(Math.min(1, (u - 0.4) / 0.2)))), q.A);
  return q;
}
function basePose(e, now) {
  if (e.type === 'king') return kingPose(e, now);
  if (e.type === 'rook') return rookPose(e, now);
  if (e.type === 'queen') return queenPose(e, now);
  if (e.type === 'knight') return knightPose(e, now);
  if (e.type === 'bishop') return bishopPose(e, now);
  if (isNap(e.type)) return napPose(e, now);

  let [x, z] = toRender(e.sq), y = 0;
  let phi0 = phiOf(e.dir);
  const u = now - e.t0;
  if (e.mode === 'turn') phi0 = e.turnFrom + (e.turnBy ?? Math.PI) * ease(Math.min(1, u / ENEMY_TURN));   // turning round (or a quarter turn)
  let A = rotY(phi0), sweep = 0, lean = 0, reach = 0, slashing = false;
  if (e.mode === 'drop') {           // falls in from above, lands with the hop's squash
    if (u < 0.4) { const f = u / 0.4; y = 4 * (1 - f * f); }
    else { const h = hopPose(0.7 + 0.3 * Math.min(1, (u - 0.4) / 0.35)); A = K.M.mul(scaleY(h.sy), A); }
  } else if (e.mode === 'hop') {
    const h = hopPose(Math.min(1, u / hopLength(e))), mv = e.mv ?? e.dir;
    x += mv[0] * SQ * h.along; z += mv[1] * SQ * h.along; y = h.y;
    A = K.M.mul(hopMatrix(h, e.dir), A);
  } else if (e.mode === 'aim') {    // the spear's tell: it lowers the spear and sinks into a crouch
    const w = ease(Math.min(1, u / (SPEAR_WINDUP * tellK(e))));
    lean = Math.PI / 2 * w; A = K.M.mul(scaleY(1 - 0.08 * w), K.M.mul(rotY(0.02 * Math.sin(u * 40) * w), A));
  } else if (e.mode === 'charge') {   // the rush down its lane, leaning in; a parry stops it where it stands
    const k = Math.min(e.chargeN, u / SPEAR_SQ);
    x += e.dir[0] * SQ * k; z += e.dir[1] * SQ * k; lean = Math.PI / 2;
    A = K.M.mul(K.M.rot([e.dir[1], 0, -e.dir[0]], -0.18), A);
  } else if (e.mode === 'recover') {
    lean = Math.PI / 2 * (1 - ease(Math.min(1, u / SPEAR_RECOVER)));
  } else if (e.mode === 'tell') {   // the checker's tell: it rises a little and shivers
    const w = Math.min(1, u / (CHECKER_TELL * tellK(e)));
    y = 0.08 * w; A = K.M.mul(rotY(0.06 * Math.sin(u * 50) * w), A);
  } else if (e.mode === 'jump') {   // two squares along the diagonal, in an arc over the player
    const k = Math.min(1, u / CHECKER_JUMP);
    x += e.mv[0] * SQ * 2 * k; z += e.mv[1] * SQ * 2 * k; y = CHECKER_LEAP * 4 * k * (1 - k);
    A = K.M.mul(K.M.rot([e.mv[1], 0, -e.mv[0]], -2 * Math.PI * ease(k)), A);   // a flip on the way over
  } else if (e.mode === 'draw') {   // the tell: it sinks a little into its stance and trembles as the string comes back
    const w = ease(Math.min(1, u / (ARCHER_DRAW * tellK(e))));
    A = K.M.mul(scaleY(1 - 0.06 * w), K.M.mul(rotY(0.03 * Math.sin(u * 40) * w), A));
  } else if (e.mode === 'swing') {
    const s = e.boss ? bruteSwingPose(u, e.side, BRUTE_WINDUP * tellK(e)) : enemySwingPose(u, e.side, windupOf(e));
    if (s) {
      A = K.M.mul(scaleY(s.sy), rotY(phi0 + s.turn));
      ({ sweep, lean, reach } = s);
      slashing = s.slashing && !e.blocked;
      if (e.blocked) {               // parried: the blade springs up and away and the body staggers back
        const k = Math.min(1, (now - e.blockedAt) / 0.45), jolt = Math.sin(Math.PI * k);
        lean *= 1 - 0.7 * jolt;
        A = K.M.mul(K.M.rot([e.dir[1], 0, -e.dir[0]], 0.4 * jolt), A);
        x -= e.dir[0] * 0.18 * jolt; z -= e.dir[1] * 0.18 * jolt;
      }
    }
  }
  if (e.type === 'checker') {   // afloat: lifted to sword height, bobbing, and tilted a little about a slowly turning axis
    const ph = (e.i * 0.618) % 1, th = 2 * Math.PI * (now / CHECKER_WOBBLE[1] + ph);
    if (e.mode === 'hop') y = CHECKER_ARC * Math.sin(Math.PI * hopPose(Math.min(1, u / hopLength(e))).along);   // a low arc over the step
    y += CHECKER_FLOAT + CHECKER_BOB[0] * Math.sin(2 * Math.PI * (now / CHECKER_BOB[1] + ph));
    A = K.M.mul(K.M.rot([Math.cos(th), 0, Math.sin(th)], CHECKER_WOBBLE[0]), A);
  }
  const fl = now - (e.flinchAt ?? -9);
  if (fl >= 0 && fl < FLINCH && e.mode !== 'dying') {   // a steel enemy's flinch: it rocks back away from the cut
    const [px, pz] = toRender(state.sq), d = norm([x - px, 0, z - pz]), j = Math.sin(Math.PI * fl / FLINCH);
    A = K.M.mul(K.M.rot([d[2], 0, -d[0]], -0.3 * j), A); x += d[0] * 0.08 * j; z += d[2] * 0.08 * j;
  }
  const hand = HANDOF(e);
  const grip = mv(rotY(sweep), [hand[0], hand[1], hand[2] - reach]);
  const swordA = K.M.mul(rotY(sweep), K.M.rot([1, 0, 0], -lean));
  return { x, y, z, A, grip, swordA, slashing, phi: phi0, now, sdf: e.boss ? ART.bruteSDF : e.type === 'checker' ? checkerSDF : pawnSDF,
    weapon: e.boss ? HAMMER_TS : e.type === 'spear' ? SPEAR_TS : BLADE_TS, weaponR: e.boss ? HAMMER_R : BLADE_R };
}
// The checker's contact shape: the disc itself (it floats at sword height, so no taller stand-in is needed)
function checkerSDF([x, y, z]) {
  return Math.max(Math.hypot(x, z) - MOB.CHECKER.r, Math.abs(y - MOB.CHECKER.h / 2) - MOB.CHECKER.h / 2);
}

// ---------- contact ----------

function inv3(M) {
  const [a, b, c, d, e, f, g, h, i] = M;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [A / det, (c * h - b * i) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, (c * d - a * f) / det,
    C / det, (b * g - a * h) / det, (a * e - b * d) / det];
}
// A world point in a piece's own frame (base centre at the origin, before its pose)
const toLocal = (p, q) => mv(inv3(p.A), sub(q, [p.x, p.y, p.z]));
const touchesPawn = (p, q, r = BLADE_R) => (p.sdf || pawnSDF)(toLocal(p, q)) < r;
const touchesShield = (p, q, r = BLADE_R) => shieldSDF(mv(inv3(p.shieldA), sub(toLocal(p, q), p.shieldAt))) < r;
const BLADE_TS = []; for (let t = 0.2; t <= BLADE[1] + 1e-6; t += 0.08) BLADE_TS.push(t);
const HAMMER_TS = []; for (let t = HAMMER[0]; t <= HAMMER[1] + 1e-6; t += 0.08) HAMMER_TS.push(t);
// Sub-steps between frames (one per 4 ms, at least 4), so a fast blade can't skip through a piece or a shield at
// low frame rates
const stepsFor = dt => Math.min(40, Math.max(4, Math.ceil(dt / 0.004)));

// The player's blade against each enemy's shape
function checkHits(prev, cur, stage, rig) {
  if (state.dead || (!cur.slashing && !prev?.slashing)) return;
  // a cut through a cardboard box breaks it, sampled between frames like the enemy check below (a box dead ahead is
  // only grazed by the blade's sweep, and at 30 fps a single sample per frame missed it: Crate Rooms' doorway boxes)
  const BSTEPS = prev ? stepsFor(cur.now - prev.now) : 1;
  for (let s = 1; s <= BSTEPS; s++) {
    const tm = !prev ? cur.now : prev.now + (cur.now - prev.now) * s / BSTEPS, p = s === BSTEPS || !prev ? cur : pose(tm);
    if (!p.slashing) continue;
    for (const b of state.boxes) {
      if (b.broken) continue;
      const [bx, bz] = toRender(b.sq), m = 0.1;
      const t = BLADE_TS.find(t => { const q = bladePoint(p, t);
        return Math.abs(q[0] - bx) < ART.BOX.w + m && Math.abs(q[2] - bz) < ART.BOX.d + m && q[1] < ART.BOX.h + m; });
      if (t !== undefined) breakBox(b, bladePoint(p, t), p);
    }
  }
  for (const e of enemies) {
    if (!LIVE.includes(e.mode)) continue;
    const STEPS = prev ? stepsFor(cur.now - prev.now) : 1;
    for (let s = 1; s <= STEPS && e.mode !== 'dying'; s++) {
      const tm = !prev ? cur.now : prev.now + (cur.now - prev.now) * s / STEPS;
      const p = s === STEPS || !prev ? cur : pose(tm), ep = enemyPose(e, tm);
      const t = BLADE_TS.find(t => touchesPawn(ep, bladePoint(p, t)));
      if (t !== undefined && state.act !== e.hitBy && (e.type === 'armored' && onArmor(ep, bladePoint(p, t)) || e.type === 'captain' && captainBlocks(ep, [p.x - ep.x, p.z - ep.z], bladeWay([p.x - ep.x, p.z - ep.z])))) { e.hitBy = state.act; clang(tm, bladePoint(p, t)); break; }   // front: the shield takes it (no stun, PLACEHOLDER)
      if (t !== undefined && state.act !== e.hitBy) { if (wound(e, state.act, tm)) killEnemy(e, ep, p, t, stage, rig, tm); else break; }
    }
  }
}

// Each swinging enemy's blade against the player's shield, then the player's shape
function checkEnemyHits(prevNow, now, stage, rig) {
  if (state.dead || state.phase === 'won') return;
  for (const e of enemies) {
    if ((e.mode === 'charge' || e.mode === 'jump') && !e.struck && !e.blocked) { rushHits(e, prevNow, now, stage); continue; }
    if (e.type === 'king') { if (e.mode === 'fist') kingSpinHits(e, prevNow, now, stage); if (state.dead) return; continue; }
    if (e.mode === 'leap' && !e.struck) { leapHits(e, prevNow, now, stage); continue; }
    if (e.type === 'bishop' || e.type === 'rook') { if (e.rush && !e.rush.done) rushSquares(e, prevNow, now, stage, rig); if (state.dead) return; continue; }
    if (e.mode !== 'swing' || e.struck || e.blocked) continue;
    const STEPS = stepsFor(now - prevNow);
    for (let s = 1; s <= STEPS; s++) {
      const tm = prevNow + (now - prevNow) * s / STEPS;
      const ep = enemyPose(e, tm);
      if (!ep.slashing) continue;
      const p = pose(tm), pts = ep.weapon.map(t => [t, ep.bladeAt ? ep.bladeAt(t) : bladePoint(ep, t)]);
      if ((p.parrying || PASSIVE_BLOCK) && pts.some(([, b]) => touchesShield(p, b, ep.weaponR))) {
        e.blocked = true; e.blockedAt = tm; flash('Parried'); juice(p.parrying ? 'parry' : 'clang');
        if (p.parrying) { e.stunUntil = tm + STUN; parryBurst(p); }   // PLACEHOLDER: a block by the resting shield (?passive=1) doesn't stun
        break;
      }
      const hit = pts.find(([, b]) => touchesPawn(p, b, ep.weaponR));
      if (!hit) continue;
      e.struck = true;
      if (tm - state.hurtAt < INVULN || dashing(tm)) break;
      state.hurtAt = tm; state.hp -= godMode() ? 0 : (e.boss ? BRUTE_DAMAGE : e.type === 'quartermaster' ? SABER_DAMAGE : 1) * dmgK(e); juice('hurt');
      showHp(); clearQueue(); state.staggerUntil = tm + HIT_STAGGER;
      if (state.hp <= 0) killPlayer(e, ep, p, hit[0], stage, tm);
      else { flash('Hit'); if (e.boss) stunPlayer(tm, BRUTE_STUN); }
      break;
    }
  }
}

// A spear pawn's charge (its spear) or a checker's jump (its body) against the player's shield, then the player. A parry
// stops the spear where it is, or bounces the checker back to its square, and stuns it. A hit does damage and stuns the
// player; the spear also knocks the player a square aside.
function rushHits(e, prevNow, now, stage) {
  const STEPS = stepsFor(now - prevNow);
  for (let s = 1; s <= STEPS; s++) {
    const tm = prevNow + (now - prevNow) * s / STEPS, ep = enemyPose(e, tm), p = pose(tm);
    const spear = e.type === 'spear';
    // the spear's shaft and, so a charge never runs through the player beside the spear, its body; the checker's body
    const pts = spear ? [...ep.weapon.map(t => [t, bladePoint(ep, t)]), [0, [ep.x, 0.6, ep.z]]] : [[0, [ep.x, ep.y + 0.12, ep.z]]];
    const r = spear ? 0.3 : 0.3;
    if (p.parrying && pts.some(([, b]) => touchesShield(p, b, r))) {
      e.blocked = true; e.blockedAt = tm; flash('Parried'); juice('parry'); parryBurst(p);
      if (spear) {   // it stops on the last square it fully reached
        const k = Math.min(e.chargeN, Math.floor((tm - e.t0) / SPEAR_SQ));
        Object.assign(e, { sq: [e.sq[0] + k * e.dir[0], e.sq[1] + k * e.dir[1]], mode: 'recover', t0: tm });
      } else Object.assign(e, { mode: 'idle', t0: tm, wait: CHECKER_STEP / ESPEED });
      e.stunUntil = tm + STUN;
      return;
    }
    const hit = pts.find(([, b]) => touchesPawn(p, b, r));
    if (!hit) continue;
    e.struck = true;
    if (tm - state.hurtAt < INVULN || dashing(tm)) return;
    state.hurtAt = tm; state.hp -= godMode() ? 0 : (spear ? SPEAR_DAMAGE : CHECKER_DAMAGE) * dmgK(e); juice('hurt');
    showHp(); clearQueue();
    const dir = spear ? [e.dir[0], 0, e.dir[1]] : [e.mv[0], 0, e.mv[1]];
    if (state.hp <= 0) {
      if (spear) killPlayer(e, ep, p, hit[0], stage, tm);
      else {
        knockChunk({ rows: state.pawnRows, owner: 'pawn', part: 'pawn', A: p.A, o: [0, 0, 0], P: [p.x, p.y, p.z], hit: hit[1], dir, r: CHUNK.playerR, now: tm });
        killPlayerBy(null, 0, p, stage, tm, arrowCut([p.x, 0, p.z], p.phi, dir, tm));
      }
      return;
    }
    flash('Hit');
    if (spear) knockAside(e.dir, tm);
    stunPlayer(tm, spear ? SPEAR_STUN : CHECKER_STUN);
    return;
  }
}
// The knight's leap against the player: anyone on its path (not dashing, not in i-frames) takes a hit, is knocked a
// square aside of the way it is going, and is stunned. A parry doesn't stop it.
function leapHits(e, prevNow, now, stage) {
  const STEPS = stepsFor(now - prevNow);
  for (let s = 1; s <= STEPS; s++) {
    const tm = prevNow + (now - prevNow) * s / STEPS;
    if (tm < e.t0) continue;   // (before the leap began)
    const ep = enemyPose(e, tm), p = pose(tm);
    if (Math.hypot(ep.x - p.x, ep.z - p.z) > 0.8 || dashing(tm) || tm - state.hurtAt < INVULN) continue;
    e.struck = true;
    const k = Math.min(1, (tm - e.t0) / KNIGHT_LEAP), way = k < 0.6 ? e.major : e.minor, dir = [way[0], 0, way[1]];
    state.hurtAt = tm; state.hp -= godMode() ? 0 : KNIGHT_DAMAGE * dmgK(e); juice('hurt'); showHp(); clearQueue();
    if (state.hp <= 0) {   // the ram blows the pawn apart, all at once, the way the knight was going (Jordan, 2026-11-30)
      killPlayerBy(null, 0, p, stage, tm, { ...arrowCut([p.x, 0, p.z], p.phi, dir, tm),
        crumble: { p, band: 0, bands: 1, dir, hit: [p.x - dir[0] * 0.4, 0.7, p.z - dir[2] * 0.4], burst: { pieces: 14, speed: 3, life: 0.9 } } });
      return;
    }
    flash('Hit'); knockAside(way, tm); stunPlayer(tm, KNIGHT_STUN);
    return;
  }
}
// Harm from a hazard, not the player's blade: the rook running a piece down, or burning oil. 1 HP, through any shield; the
// piece reacts as to any hit (a bishop dashes, a knight leaps away). PLACEHOLDER: a kill this way counts as the player's.
const ROOK_RUNS_DOWN = 1;   // (Jordan, 2026-12-24) HP a rook's slide takes from any piece in its way
function hazardHit(e, dir, now, stage, rig) {
  const by = e.hitBy, ep = enemyPose(e, now), dead = wound(e, by, now);   // (hitBy kept, so a swing in progress still counts once)
  if (!dead) return;
  knockChunk({ rows: e.rows, owner: e, part: `e${e.i}`, A: ep.A, o: EREST(e.i), P: [ep.x, ep.y, ep.z], hit: [ep.x - dir[0] * 0.4, 0.6, ep.z - dir[2] * 0.4], dir, r: CHUNK.r, now });
  killEnemy(e, ep, null, 0, stage, rig, now, null, arrowCut([ep.x, e.type === 'checker' ? ep.y : 0, ep.z], ep.phi, dir, now));
}
// Every other piece on square q as the rook crosses it, once a slide
function runDown(r, q, now, stage, rig) {
  for (const o of enemies) {
    if (r.ran.has(o) || !LIVE.includes(o.mode) || o.mode === 'drop') continue;
    const ep = enemyPose(o, now);
    if (Math.round(ep.x / SQ + state.origin[0]) !== q[0] || Math.round(ep.z / SQ + state.origin[1]) !== q[1]) continue;
    r.ran.add(o); hazardHit(o, [r.d[0], 0, r.d[1]], now, stage, rig);
  }
}
// The bishop's dash or the rook's slide against the player: each square on the path strikes as the boss crosses it, so whoever stands
// there (not in mid-hop, dashing or in i-frames) takes it, once a dash. A parry doesn't stop it (PLACEHOLDER, as the knight's
// leap). A player still on its landing square is shoved off. Runs on past the rush's last frame, so none is missed.
function rushSquares(e, prevNow, now, stage, rig) {
  const r = e.rush, STEPS = stepsFor(now - prevNow), end = r.t0 + r.n * r.per;
  for (let s = 1; s <= STEPS; s++) {
    const tm = prevNow + (now - prevNow) * s / STEPS;
    if (tm < r.t0) continue;
    const k = Math.min(r.n, Math.round((tm - r.t0) / r.per)), g = groundSquare(tm);
    if (r.ran && k > 0) runDown(r, [r.from[0] + k * r.d[0], r.from[1] + k * r.d[1]], tm, stage, rig);
    if (k > 0 && !r.struck && g && same(g, [r.from[0] + k * r.d[0], r.from[1] + k * r.d[1]]) && !dashing(tm) && tm - state.hurtAt >= INVULN) {
      r.struck = true;
      const p = pose(tm), dir = norm([r.d[0], 0, r.d[1]]);
      state.hurtAt = tm; state.hp -= godMode() ? 0 : r.damage * dmgK(e); juice('hurt'); showHp(); clearQueue(); state.staggerUntil = tm + HIT_STAGGER;
      if (state.hp <= 0) {   // blown apart the way it was going, as by the knight's ram
        killPlayerBy(null, 0, p, stage, tm, { ...arrowCut([p.x, 0, p.z], p.phi, dir, tm),
          crumble: { p, band: 0, bands: 1, dir, hit: [p.x - dir[0] * 0.4, 0.7, p.z - dir[2] * 0.4], burst: { pieces: 14, speed: 3, life: 0.9 } } });
        return;
      }
      flash('Hit');
    }
    if (tm >= end && e.mode !== 'mirage' && e.mode !== 'slide') {
      r.done = true;
      if (same(state.sq, e.sq)) { e.minor = [r.d[0], r.d[0] ? 0 : r.d[1]]; displacePlayer(e, tm); }
      return;
    }
  }
}
// The player can't act for `dur` seconds (the queue is dropped); the stun orbs circle its head meanwhile
function stunPlayer(now, dur) {
  state.staggerUntil = Math.max(state.staggerUntil ?? 0, now + dur);
  state.pStunUntil = Math.max(state.pStunUntil ?? 0, now + dur);
  clearQueue();
}
// A spear hit knocks the player one square to the side of the charge: the free side, or either at random (PLACEHOLDER);
// never into a wall, pit, edge or enemy. With neither free it stays put. The move ends, and the pawn slides over.
function knockAside(dir, now) {
  const busy = enemySquares();
  const sides = [[-dir[1], dir[0]], [dir[1], -dir[0]]].map(d => [state.sq[0] + d[0], state.sq[1] + d[1]])
    .filter(q => walkable(...q) && !busy.has(sqKey(...q)));
  if (!sides.length) return;
  const q = sides[Math.floor(Math.random() * sides.length)];
  const a = state.act;
  if (a && (a.kind === 'swing' || a.kind === 'parry')) state.phi += turnOf(a);
  state.act = null; state.carry = null;
  state.knock = { dx: (state.sq[0] - q[0]) * SQ, dz: (state.sq[1] - q[1]) * SQ, t0: now, dur: 0.18 };
  state.sq = q;
}
// The armored pawn's tower shield: a hit point within ARMOR_ARC degrees of its facing is on the shield
function onArmor(ep, q) {
  const v = [q[0] - ep.x, q[2] - ep.z], l = Math.hypot(...v) || 1, f = facingVec(ep.phi);
  return (v[0] * f[0] + v[1] * f[1]) / l > Math.cos(ARMOR_ARC * DEG);
}
// The captain's armor: a blow from someone in front of it is stopped, and one from behind lands. From directly beside it the blade's way
// decides (Jordan): sweeping in from its rear angle lands, from its forward angle doesn't. from: the way to the attacker; way: the blade's
function captainBlocks(ep, from, way) {
  const f = facingVec(ep.phi), c = (from[0] * f[0] + from[1] * f[1]) / (Math.hypot(...from) || 1);
  return c > 0.3 || c > -0.3 && way[0] * f[0] + way[1] * f[1] <= 1e-6;
}
// The way a swing carries the blade past a piece standing at -from: a left swing (side 1) goes anticlockwise, seen from above
const bladeWay = from => { const k = state.act?.side ?? 1; return [-k * from[1], k * from[0]]; };
// A blade (or a parried arrow) meeting the shield: no harm done, a spark where they meet, and a swing knocked back a little
function clang(now, at, swing = true) {
  juice('clang');
  state.spark = { at: at.slice(), t0: now };
  const a = state.act;
  if (swing && a && a.kind === 'swing') a.clangAt = now;
}

// A broken box bursts like an arrow kill, all of it at once; it isn't a kill. A restart puts it back (restoreChunks).
const BOX_BURST = { pieces: 10, speed: 1.8, life: 0.8 };
function breakBox(b, hit, p) {
  b.broken = true;
  const [bx, bz] = toRender(b.sq), dir = norm([bx - p.x, 0, bz - p.z]);
  knockChunk({ rows: state.boxRows?.[b.k] ?? [], owner: `box${b.k}`, part: `box${b.k}`, A: I3, o: BOX_REST(b.k), P: [bx, 0, bz],
    hit, dir, r: 99, now: p.now, burst: BOX_BURST });
}
// Which square the player stands on now: the start square until a hop or dash leaves the board, none while in the
// air, the landing square once down
function groundSquare(now) {
  const a = state.act;
  if (!a || (a.kind !== 'hop' && a.kind !== 'dash')) return state.sq;
  const u = actU(a, now), [lo, hi] = PHASES[a.kind], n = a.kind === 'dash' ? DASH_SQUARES : 1;
  return u < lo ? state.sq : u > LAND[a.kind] ? [state.sq[0] + n * a.dir[0], state.sq[1] + n * a.dir[1]] : null;
}
// Up spikes under the player: 1 damage, with the i-frames (a dash's included)
function stepSpikes(now, stage) {
  if (state.dead || state.phase !== 'play' || !LV.spikes?.length || introActive(now)) return;
  const g = groundSquare(now);
  const s = g && LV.spikes.find(s => same(s.sq, g));
  if (!s || !spikeState(s.group, now).up || now - state.hurtAt < INVULN || dashing(now)) return;
  state.hurtAt = now; state.hp -= godMode() ? 0 : 1; juice('hurt'); showHp(); clearQueue(); state.staggerUntil = now + HIT_STAGGER;
  if (state.hp > 0) { flash('Spikes'); return; }
  const p = pose(now);
  // spikes crumble the pawn apart from the base up (Jordan, 2026-11-30): it stands frozen while band after band bursts
  killPlayerBy(null, 0, p, stage, now, { ...arrowCut([p.x, 0, p.z], p.phi, [0, 0, 1], now), crumble: { p, band: 0 } });
}
// The crumble's next bands, as their time comes: the pawn's, sword's and shield's splats in that height band burst
const CRUMBLE = { bands: 7, top: 1.75, every: 0.09 };
function stepCrumble(now) {
  const c = state.dead?.crumble;
  if (!c || !state.rig) return;
  const p = c.p, P = [p.x, p.y, p.z], bands = c.bands ?? CRUMBLE.bands, h = CRUMBLE.top / bands, rig = state.rig;
  const parts = [['pawn', p.A, [0, 0, 0], P], ['sword', K.M.mul(p.A, p.swordA), HAND, add(P, mv(p.A, p.grip))],
    ['shield', K.M.mul(p.A, p.shieldA), SHIELD_BAKE, add(P, mv(p.A, p.shieldAt))]];
  while (c.band < bands && now - state.dead.t0 >= c.band * CRUMBLE.every) {
    const y0 = c.band === 0 ? -9 : c.band * h, y1 = c.band === bands - 1 ? 99 : (c.band + 1) * h;
    for (const [part, A, o, at] of parts) {
      if (!rig.has(part)) continue;
      knockChunk({ rows: Int32Array.from(rig.list[rig.part(part)]), owner: 'pawn', part, A, o, P: at, hit: c.hit ?? [p.x, y0 - 0.2, p.z], dir: c.dir ?? [0, 1, 0], r: 0, now,
        burst: c.burst ?? { pieces: 6, speed: 1.1, life: 0.7 }, only: w => w[1] >= y0 && w[1] < y1 });
    }
    c.band++;
  }
}

// Cut a piece in two along a blade's path: the plane holds the blade and the direction it is sweeping.
// `blade(t)` is the blade's pose at time t; `rows` are the piece's splats; `rest` its bake spot.
function cutPiece({ blade, t, now, rows, rest, pos, cutPart, stage, rig, phi }) {
  const p = blade(now), g = bladePoint(p, t);
  const d = norm(sub(bladePoint(p, BLADE[1]), bladePoint(p, BLADE[0])));
  const v = norm(sub(bladePoint(blade(now + 0.01), t), g));
  let n = norm(cross(d, v));
  if (Math.hypot(...n) < 0.5 || !isFinite(n[0])) n = [0, 1, 0];
  if (n[1] < 0) n = scale(n, -1);
  // Freeze the piece where it stands, upright, and sort its splats by side of the plane
  const base = stage.base, top = [];
  for (const i of rows) {
    const w = [base[i * 16] - rest[0] + pos[0], base[i * 16 + 1] - rest[1] + pos[1], base[i * 16 + 2] - rest[2] + pos[2]];
    if (dot(sub(w, g), n) > 0) top.push(i);
  }
  const split = top.length > 0 && top.length < rows.length;
  if (split) rig.assign(cutPart, top);
  // Height where the plane crosses the piece's axis: the top half hinges about that point
  const h = Math.min(1.4, Math.max(pos[1] ? 0.05 : 0.15, g[1] - pos[1] - (n[0] * (pos[0] - g[0]) + n[2] * (pos[2] - g[2])) / n[1]));   // above pos (a floating checker's is lifted)
  let slide = norm([v[0], 0, v[2]]);
  if (!isFinite(slide[0]) || Math.hypot(...slide) < 0.5) slide = [1, 0, 0];
  return { g, n, h, slide, pos, split, phi, t0: now };
}

// Chunks knocked out by arrows: { owner (an enemy, or 'pawn'), part, ids, saved, rest, map, xf, t0 }
const chunks = [];
// The splats of `rows` within r of the hit (at least CHUNK.min, nearest first) leave their part for the still one and
// burst from the hit along `dir`. A, o, P: the piece's pose now (x' = A (x - o) + P from its bake position).
function knockChunk({ rows, owner, part, A, o, P, hit, dir, r, now, burst = {}, only = null }) {
  if (!state.world) return;   // the Node sims run without a world
  const W = state.world, d = W.data, rig = state.rig;
  const xf = q => add(mv(A, sub(q, o)), P);
  const near = [];
  for (const i of rows) if (rig.bid[i] !== 0) { const w = xf([d[i * 16], d[i * 16 + 1], d[i * 16 + 2]]); near.push([i, Math.hypot(...sub(w, hit)), w]); }
  near.sort((a, b) => a[1] - b[1]);
  let pick = only ? near.filter(n => only(n[2])) : near.filter(n => n[1] <= r);   // `only`: the splats (by world spot) to take
  if (!only && pick.length < CHUNK.min) pick = near.slice(0, CHUNK.min);
  if (!pick.length) return;
  const ids = Int32Array.from(pick.map(n => n[0])), saved = new Float32Array(ids.length * 16);
  ids.forEach((i, k) => saved.set(d.subarray(i * 16, i * 16 + 16), k * 16));
  const rest = K.deform.rest(W, ids);
  const o2 = { ...CHUNK, ...burst };
  const pieces = [], step = Math.max(1, Math.floor(pick.length / o2.pieces));
  for (let k = 0; k < pick.length; k += step) pieces.push(pick[k][2]);
  const map = K.deform.burst({ pieces, from: sub(hit, scale(dir, 0.25)), speed: o2.speed, up: o2.up, gravity: o2.gravity,
    drag: o2.drag, life: o2.life, shrink: o2.shrink });
  rig.assign(0, ids);
  // Each piece only moves and shrinks evenly, so the splats' true Jacobian is scale × A. Passing it keeps K.deform.apply
  // from estimating one by finite differences, which across the border between two flying pieces came out hundreds
  // of times too big (giant smeared splats that stayed: Jordan's broken boxes)
  const m = q => map(xf(q));
  m.jacobian = () => { const sc = Math.max(1e-3, 1 - (1 - o2.shrink) * Math.pow(Math.min(1, map.t / o2.life), 1.5)); return A.map(v => v * sc); };
  const c = { owner, part, ids, saved, rest, map, m, t0: now, life: o2.life };
  map.t = 0; K.deform.apply(W, ids, rest, m);   // in place at once: on the still part the bake position would show
  chunks.push(c);
}
// Each frame: the bursts in flight move on (a spent one has shrunk to nothing and stays so)
function stepChunks(now) {
  for (const c of chunks) {
    if (c.spent) continue;
    c.map.t = Math.min(c.life, now - c.t0);
    K.deform.apply(state.world, c.ids, c.rest, c.m);
    if (now - c.t0 >= c.life) c.spent = true;
  }
}
// Put an owner's chunks back where they came from (a restart, or an enemy's next life)
function restoreChunks(owner) {
  const W = state.world, d = W.data;
  for (let k = chunks.length - 1; k >= 0; k--) {
    const c = chunks[k];
    if (c.owner !== owner) continue;
    c.ids.forEach((i, j) => { d.set(c.saved.subarray(j * 16, j * 16 + 16), i * 16); if (W.anim?.rows) W.anim.rows[i >> 9] = 1; });
    state.rig.assign(c.part, c.ids);
    chunks.splice(k, 1);
  }
}
// An arrow's kill: nothing is sliced (the cut has no top), the piece wobbles and goes down as in a sword death
const arrowCut = (pos, phi, dir, now) => ({ g: pos, n: [0, 1, 0], h: 0.6, slide: norm([dir[0], 0, dir[2]]), pos, split: false, phi, t0: now });

// A hit on an enemy: one per swing or arrow (`by`). True when it is the last hit point; the brute has BRUTE_HP.
// A mob with more than one shows its heart meter losing a heart (heartsAt: stamped by the frame, see hearts below).
// A brute that takes a hit and stands turns to face the player along the board's axes (Jordan, 2026-11-30), dropping
// whatever it was doing; already facing the player, it holds still.
function wound(e, by, now) {
  e.hitBy = by;
  if (e.type === 'king' && e.mode === 'sleep') { e.heartsHit = true; e.flinchAt = now; kingHit(e, now); return false; }   // the first hit only wakes him
  e.hp = (e.hp ?? 1) - 1;
  if (maxHp(e) > 1) e.heartsHit = true;
  if (e.hp > 0 && (e.steel || e.type === 'queen' || e.type === 'king' || e.type === 'captain' || isNap(e.type)) && now !== undefined) e.flinchAt = now;
  if (e.mode === 'cloaked' && e.hp > 0 && now !== undefined) napWakes(e, now);   // PLACEHOLDER: a hit from afar wakes it too
  if (e.type === 'king' && e.hp > 0) kingHit(e, now);
  if (e.type === 'knight' && e.mounted && e.hp <= KNIGHT_HP - KNIGHT_UNSEAT && e.hp > 0 && now !== undefined) unseat(e, now);
  if (e.type === 'knight' && e.hp > 0 && now !== undefined && e.mode !== 'leap') knightFlee(e, now);
  if (e.type === 'rook' && e.hp > 0 && now !== undefined) rookErupts(e, now);   // PLACEHOLDER: the last hit doesn't erupt
  if (e.type === 'bishop' && e.hp > 0 && now !== undefined && e.mode !== 'mirage') bishopHit(e, now);
  if (e.hp > 0 && (e.boss || e.type === 'captain' && CAPTAIN_WHEELS && e.mode !== 'hop' && e.mode !== 'drop') && now !== undefined) {
    const dx = state.sq[0] - e.sq[0], dz = state.sq[1] - e.sq[1];
    const to = Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx) || e.dir[0], 0] : [0, Math.sign(dz)];
    if (to[0] !== e.dir[0] || to[1] !== e.dir[1]) {
      const by = Math.atan2(Math.sin(phiOf(to) - phiOf(e.dir)), Math.cos(phiOf(to) - phiOf(e.dir)));   // the short way round
      Object.assign(e, { mode: 'turn', t0: now, turnFrom: phiOf(e.dir), turnBy: Math.abs(Math.abs(by) - Math.PI) < 1e-6 ? Math.PI : by, dir: to, blocked: false });
    }
  }
  return e.hp <= 0;
}
// Chips: a kill's drop scatters onto the kill's square and the free ones round it, at most 2 a square
let chipTotal = (() => { try { return Number(localStorage.getItem(CHIP_KEY)) || 0; } catch { return 0; } })();
function dropChips(e, now) {
  let v = e.type === 'checker' ? (state.checkerKills = (state.checkerKills ?? 0) + 1) % CHECKER_CHIP_EVERY === 1 % CHECKER_CHIP_EVERY ? 1 : 0 : CHIP_DROP[e.type] ?? 1;
  if (e.steel) v *= STEEL_CHIPS;   // (P) a steel enemy drops double
  // onto the free squares 1 or 2 out from the kill, never its own (Jordan, 2026-11-30: a bit further from the enemy)
  const sqs = [];
  for (let dz = -CHIP_SCATTER; dz <= CHIP_SCATTER; dz++) for (let dx = -CHIP_SCATTER; dx <= CHIP_SCATTER; dx++) {
    const q = [e.sq[0] + dx, e.sq[1] + dz];
    if ((dx || dz) && inBoard(...q) && !solid(...q) && !LV.pitSet?.has(sqKey(...q))) sqs.push(q);
  }
  for (let i = sqs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [sqs[i], sqs[j]] = [sqs[j], sqs[i]]; }
  // the drop's worth in the fewest chips, biggest first (Jordan, 2026-11-30); a colour whose slots are all out
  // pays in smaller ones
  const used = new Set(state.chips.map(c => c.k));
  for (let i = 0; v > 0 && sqs.length && i < 2 * sqs.length; i++) {
    const k = [...CHIP_SLOT.keys()].filter(k => !used.has(k) && CHIP_SLOT[k].value <= v).sort((a, b) => CHIP_SLOT[b].value - CHIP_SLOT[a].value)[0];
    if (k === undefined) break;
    const q = sqs[i % sqs.length], j = Math.floor(i / sqs.length);   // every square takes 2 at most
    state.chips.push({ k, value: CHIP_SLOT[k].value, sq: q.slice(), from: e.sq.slice(), t0: now, off: [(j ? 0.18 : -0.12) + 0.06 * Math.random(), (j ? -0.14 : 0.1)], pull: null });
    used.add(k); v -= CHIP_SLOT[k].value;
  }
}
// Chips land, get pulled in when the pawn comes within CHIP_MAGNET squares of one, and fade if left
function stepChips(now) {
  if (state.phase !== 'play') return;
  const g = groundSquare(now) ?? state.sq;
  state.chips = state.chips.filter(c => {
    if (c.pull) { if (now - c.pull >= CHIP_PULL - 1e-9) { state.chipCount += c.value; state.chipFlash = { t0: now }; hudFx('chip'); return false; } return true; }
    if (now - c.t0 >= CHIP_FADE) return false;
    if (!state.dead && now - c.t0 >= CHIP_IN && Math.hypot(c.sq[0] + c.off[0] - g[0], c.sq[1] + c.off[1] - g[1]) <= CHIP_MAGNET) c.pull = now;
    return true;
  });
}
function bankChips() {
  chipTotal += Math.round(state.chipCount * (TIER === 'hard' ? HARD_CHIPS : 1)); state.chipCount = 0;
  try { localStorage.setItem(CHIP_KEY, String(chipTotal)); } catch {}
  hudFx('bank');
}
function killEnemy(e, ep, p, t, stage, rig, now, blade = tm => pose(tm), cut = null) {
  if (e.type === 'checker') {   // a checker bursts apart, as when it jumps off the board (Jordan, 2026-11-30), away from the pawn
    const [px, pz] = toRender(state.sq), d = norm([ep.x - px, 0, ep.z - pz]);
    knockChunk({ rows: e.rows, owner: e, part: `e${e.i}`, A: ep.A, o: EREST(e.i), P: [ep.x, ep.y, ep.z], hit: [ep.x, ep.y + 0.1, ep.z], dir: d, r: 99, now, burst: BOX_BURST });
    cut = arrowCut([ep.x, ep.y, ep.z], ep.phi, d, now);
  }
  e.cut = cut ?? cutPiece({ blade, t, now, rows: e.rows, rest: EREST(e.i), pos: [ep.x, e.type === 'checker' ? ep.y : 0, ep.z],
    cutPart: `e${e.i}cut`, stage, rig, phi: ep.phi });
  e.mode = 'dying'; e.t0 = now; e.dirty = true;
  dropChips(e, now);
  state.taken++;
  taken.textContent = state.taken;
  for (let k = 0; k < KILL_REFILL && state.stamina < STAMINA; k++) gainStamina(now);   // a kill refills one unit
  juice('kill');
  if (e.type === 'king') kingFalls(e, now);
}

function killPlayer(e, ep, p, t, stage, now) { killPlayerBy(tm => enemyPose(e, tm), t, p, stage, now); }
function killPlayerBy(blade, t, p, stage, now, cut = null) {
  state.dead = cut ?? cutPiece({ blade, t, now, rows: state.pawnRows, rest: [0, 0, 0], pos: [p.x, 0, p.z],
    cutPart: 'pawncut', stage, rig: state.rig, phi: p.phi });
  state.act = null;   // the pause menu opens shortly (DEATH_MENU), headed "Cut down"
}

// Death: the top half slides off along the cut and topples to the board; the base wobbles.
// Enemies then shrink away; the player's pieces stay where they fell.
function dyingPoses(c, u, rest, stays) {
  const hinge = add(rest, [0, c.h, 0]);
  const fall = Math.min(1, Math.max(0, (u - 0.06) / 0.7));
  const slideD = 0.55 * easeOut(Math.min(1, u / 0.45));
  const tip = 1.45 * fall * fall;                                   // topples over, accelerating
  const axis = norm(cross([0, 1, 0], c.slide));
  const drop = -c.h * 0.85 * Math.pow(fall, 2.2) + 0.12 * Math.sin(Math.PI * Math.min(1, u / 0.3));
  const shrink = stays || u < 1.05 ? 1 : Math.max(0.001, 1 - ease((u - 1.05) / 0.5));
  const topA = K.M.mul(uniform(shrink), K.M.rot(axis, tip));
  const topP = add(add(c.pos, [0, c.h, 0]), add(scale(c.slide, slideD), [0, drop, 0]));
  const wob = 1 - 0.12 * Math.exp(-5 * u) * Math.cos(u * 18);
  const baseA = K.M.mul(K.M.mul(uniform(shrink), scaleY(wob)), rotY(c.phi));
  return { topA, topP, baseA, basePos: c.pos, hinge, shrink, rest };
}

// ---------- HUD ----------

const hpEl = document.getElementById('hp'), banner = document.getElementById('banner'), flashEl = document.getElementById('flash');
const bannerTitle = document.getElementById('banner-title');
// HUD juice (art thread's hud-juice.css): the pips are spans so one can animate; a class runs once (replay restarts it)
const replay = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
const pips = (el, full, total, on, off) => el.replaceChildren(...Array.from({ length: Math.max(0, total) },
  (_, k) => Object.assign(document.createElement('span'), { className: 'pip', textContent: k < full ? on : off })));
let shownHp = null, shownSt = null;
function showHp() {
  const hp = Math.max(0, state.hp);
  pips(hpEl, hp, Math.max(hp, PLAYER_HP), '■', '□');
  if (shownHp !== null && hp < shownHp) { for (let k = hp; k < shownHp; k++) replay(hpEl.children[k], 'lost-now'); replay(hpEl, 'shake'); }
  shownHp = hp;
}
const edgeEl = Object.assign(document.createElement('div'), { className: 'edge-fx' });
document.body.append(edgeEl);
const chipsEl = document.getElementById('chips');
// the HUD's chip icon (art thread, art/chips/chiphud.html): the white chip, 9x9 art pixels
const CHIP_ICON = (() => { const B = ['..ooooo..', '.owrrrwo.', 'orrdddrro', 'owdllldwo', 'ordlllrdo', 'owdllldwo', 'orrdddrro', '.owrrrwo.', '..ooooo..'];
  const C = { o: '#0b0d14', r: '#e2cfae', d: '#b89c7c', w: '#34508c', l: '#fff4dc' };
  return `<svg class="chip-icon" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">${B.map((row, y) => [...row].map((c, x) => C[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${C[c]}"/>` : '').join('')).join('')}</svg>`; })();
function showChips() { chipsEl.innerHTML = `${CHIP_ICON}<span class="n">${state.chipCount}</span><span class="total">${chipTotal}</span>`; }
hudFx = kind => {
  if (kind === 'chip' || kind === 'bank') { showChips(); replay(chipsEl, kind === 'chip' ? 'chip-pop' : 'glint'); }
  if (kind === 'hurt') replay(edgeEl, 'hurt-edge');
  if (kind === 'empty') replay(stEl, 'empty-flash');
};
let flashTimer = 0;
function flash(text) {
  flashEl.textContent = text; flashEl.hidden = false;
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { flashEl.hidden = true; }, 600);
}
const stEl = document.getElementById('stamina');
function showStamina() {
  const st = Math.max(0, state.stamina);
  pips(stEl, st, Math.max(st, STAMINA), '◆', '◇');
  if (shownSt !== null && st < shownSt) for (let k = st; k < shownSt; k++) replay(stEl.children[k], 'pop');   // spent
  if (shownSt !== null && st > shownSt) for (let k = shownSt; k < st; k++) replay(stEl.children[k], 'glint');   // refilled
  shownSt = st;
}
showHp(); showStamina();
// The badge tracker (placeholder glyphs): lit while still to be had, greyed with a crack when lost, a check when earned
// on an earlier run; icons only (the win screen and the level page give the details)
// (the art thread's pixel icons, badge-art.js; the style is one constant there until Jordan picks)
function badgeEl(b, st) {   // st: lit | lost | earned | open
  const el = Object.assign(document.createElement('span'), { className: 'bdg' + (st === 'lost' ? ' lost' : '') });
  el.title = b.name; el.innerHTML = badgeIcon(b.key, st);
  return el;
}
const badgesEl = document.getElementById('badges');   // after the level name, icons only (Jordan, 2026-11-30)
let shownBadges = '', shownLost = new Set();
function showBadges(now) {
  const on = hasBadges(LV) && (state.phase === 'play' || state.phase === 'won');
  badgesEl.hidden = !on;
  if (!on) { shownBadges = ''; return; }
  const list = badgeStatus(now), sig = list.map(b => b.state + b.done).join();
  if (sig === shownBadges) return;
  shownBadges = sig;
  const lost = new Set(list.filter(b => b.state === 'lost').map(b => b.key));
  badgesEl.replaceChildren(...list.map(b => { const el = badgeEl(b, b.state === 'lost' ? 'lost' : b.done || b.state === 'got' ? 'earned' : 'lit'); if (b.state === 'lost' && !shownLost.has(b.key)) el.classList.add('lost-now'); return el; }));
  shownLost = lost;
}
// Restart the whole level: R or the button, after being cut down or clearing the board (R also works mid-level)
function restart() { if (state.phase === 'menu' || state.phase === 'intro') return; state.restartPending = true; }
document.getElementById('restart').addEventListener('click', restart);

// Levels: the level select, each level's intro card, and the banner when it ends
const menuEl = document.getElementById('menu'), introEl = document.getElementById('intro'), levelNameEl = document.getElementById('level-name');
const nextBtn = document.getElementById('next');
function showLevel() {
  levelNameEl.textContent = LV.name + (TIER === 'hard' ? ' · Hard' : '');
  menuEl.hidden = state.phase !== 'menu' && !state.menuOver;
  introEl.hidden = state.phase !== 'intro';
  if (state.phase !== 'won' && !state.dead) banner.hidden = true;
}
function showBanner(kind) {
  bannerTitle.textContent = kind === 'won' ? 'Level cleared' : 'Cut down';
  const listEl = document.getElementById('banner-badges'), r = kind === 'won' && state.badgeResult;
  listEl.hidden = !r;
  if (r) {   // this run's four badges; the newly earned pop in one by one with their bonus
    let k = 0;
    listEl.replaceChildren(...r.list.map(b => {
      const row = badgeEl(b, b.state === 'got' ? 'earned' : 'lost');
      row.append(Object.assign(document.createElement('span'), { className: 'nm', textContent: b.name }),
        Object.assign(document.createElement('span'), { className: 'plus', textContent: b.isNew ? `+${Math.round(b.bonus * r.mult)}` : b.state === 'got' ? 'had' : '' }));
      if (b.isNew) { row.classList.add('new'); row.style.animationDelay = (0.25 + 0.3 * k++) + 's'; }
      return row;
    }));
  }
  nextBtn.hidden = kind !== 'won' || levelIndex >= LEVELS.length - 1 || LEVELS[levelIndex + 1].sandbox;
  document.getElementById('restart').hidden = kind !== 'won';
  banner.hidden = false;
}
// Load level k: its board, then its intro card (if it has one) before the enemies come
function loadLevel(k, tier = 'normal') {
  if ((k !== (BOOT ?? 0) || tier !== TIER) && !globalThis.PAWN_ALL_LEVELS) { reloadInto(k, tier); return; }   // another level: a fresh page bakes its pieces
  levelIndex = k; LV = LEVELS[k];
  SANDBOX_ON = !!LV.sandbox; applyTune(); onSandbox(SANDBOX_ON);
  rebuildBoard();
  document.getElementById('intro-title').textContent = LV.name;
  // the intro card (art thread's style C, 2026-11-30): one row per tip, a pixel icon on a board square; a level without
  // a card entry falls back to its plain intro lines (no icon)
  const TUTORIALS = ['First Steps', 'Double Step', 'Turn the Blade', 'Combinations'], tn = TUTORIALS.indexOf(LV.name);
  document.getElementById('intro-eyebrow').textContent = tn >= 0 ? `Tutorial ${tn + 1} of ${TUTORIALS.length}` : 'Battle';
  const tips = CARDS[LV.name] ?? (LV.intro ?? []).map(text => ({ text }));
  document.getElementById('intro-text').replaceChildren(...tips.map((t, k) => {
    const li = document.createElement('li'), g = document.createElement('span'), body = document.createElement('span');
    g.className = 'g';
    if (t.icon) g.innerHTML = k % 2 ? iconSVG(t.icon, '#fff4dc', '#f2dc6b') : iconSVG(t.icon, '#0b0d14', '#93302a');
    if (t.label) body.append(Object.assign(document.createElement('b'), { textContent: t.label + ':' }), ' ');
    body.append(t.text); li.append(g, body); return li;
  }));
  state.hold = LV.intro ? 'intro' : null; state.menuOver = false;
  state.freshLevel = true;
  state.restartPending = true;
}
// Show the loading screen for level k (also done by index.html's inline script on the new page)
const levelLabel = (k, tier) => LEVELS[k].sandbox ? 'Sandbox' : 'Level ' + (k + 1) + (tier === 'hard' ? ' · Hard' : '');
function showLoading(k, tier) {
  const L = LEVELS[k], el = document.getElementById('loading');
  document.getElementById('loading-num').textContent = levelLabel(k, tier);
  document.getElementById('loading-name').textContent = L.name;
  el.hidden = false;
}
function reloadInto(k, tier = 'normal') {
  try { sessionStorage.setItem(BOOT_KEY, String(k)); sessionStorage.setItem(TIER_KEY, tier); sessionStorage.setItem(BOOT_KEY + '.label', JSON.stringify([levelLabel(k, tier), LEVELS[k].name])); } catch {
    status.hidden = false; status.textContent = 'Could not switch level: this browser blocks session storage.'; return;   // surfaced, not hidden
  }
  showLoading(k, tier);
  requestAnimationFrame(() => requestAnimationFrame(() => location.reload()));   // let the screen paint first
}
// The level select. Over a level under way it is only an overlay: the game clock stops behind it, and closing it (✕ or
// Esc) carries on where it was (Jordan, 2026-11-30). With no level started yet it is the level's own 'menu' phase.
function openMenu() {
  if (state.phase === 'menu') return;
  renderLevelList();   // badges and Hard unlocks may have changed since
  if (state.phase && state.phase !== 'empty') { state.menuOver = true; clearQueue(); showLevel(); return; }
  state.hold = 'menu'; state.restartPending = true;
}
// The level select's ✕ (or Esc): back to the level this page is on, as if it had just been picked (its intro card, if any)
function closeMenu() {
  if (detail) { showLevelList(); return; }   // a level's page: back to the list first
  if (state.menuOver) { state.menuOver = false; showLevel(); if (state.paused) pauseEl.hidden = false; return; }   // back to the pause menu it came from
  if (state.phase === 'menu') { state.hold = LV.intro ? 'intro' : null; state.restartPending = true; }   // nothing started yet: start this level
}
document.getElementById('menu-close').addEventListener('click', closeMenu);
function startPlay() { if (state.phase !== 'intro') return; state.hold = null; state.restartPending = true; }
// Level select: one row per level, the tutorials grouped apart from the battles (TUTORIALS: how many open the list)
const TUTORIALS = 4;   // (Combinations, level 4, is a tutorial too)
// (a level with badges shows the ones earned as four pips; a Hard row stays locked until that level's Normal clear)
const badgePips = (L, tier) => { const bp = Object.assign(document.createElement('span'), { className: 'bp' }), had = earnedBadges(L.name, tier);
  bp.title = BADGES.filter(b => had.includes(b.key)).map(b => b.name).join(', ') || 'No badges yet';
  bp.innerHTML = BADGES.map(b => pipSVG(had.includes(b.key))).join(''); return bp; };
function renderLevelList() {
  showLevelList();
  document.getElementById('level-list').replaceChildren(...LEVELS.flatMap((L, k) => {
    const row = Object.assign(document.createElement('button'), { type: 'button', className: 'row' });
    row.append(Object.assign(document.createElement('b'), { textContent: k + 1 }), Object.assign(document.createElement('span'), { textContent: L.name }));
    if (hasBadges(L)) row.append(badgePips(L, 'normal'));
    row.append(Object.assign(document.createElement('i'), { textContent: '›' }));
    row.addEventListener('click', () => showLevelDetail(k));
    const head = k === 0 ? 'Tutorials' : k === TUTORIALS ? 'Battles' : L.sandbox ? 'Sandbox' : null;
    return head ? [Object.assign(document.createElement('div'), { className: 'group', textContent: head }), row] : [row];
  }));
}
// A level's own page in the level select (Jordan, 2026-11-30): its difficulty choice (Hard locked until a Normal clear),
// what it asks for, and each badge for the chosen tier with what earns it, then Play. Placeholder look until the art
// thread's redesign.
let detail = null;
const fmtTime = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function showLevelList() { detail = null; document.getElementById('level-list').hidden = false; document.getElementById('level-detail').hidden = true;
  document.getElementById('menu-head').hidden = false; document.getElementById('bestiary').hidden = true; menuPanel.classList.remove('wide'); }
// The bestiary (Jordan, 2026-12-25; a prototype): every enemy with its portrait, a line on what it does and its stats, on a page of the
// level select. Its stats are the plain enemy's, before Hard's steel
function bestiaryStats({ id, type = id, riderless }) {
  const hits = { bishop: [[BISHOP_BOLT_DAMAGE, 'shot'], [BISHOP_DASH_DAMAGE, 'dash']], rook: [[ROOK_DAMAGE, 'charge'], [1, 'oil']], king: [[KING_DAMAGE]], brute: [[BRUTE_DAMAGE]], spear: [[SPEAR_DAMAGE]], checker: [[CHECKER_DAMAGE]],
    knight: riderless ? [[KNIGHT_DAMAGE]] : [[KNIGHT_DAMAGE, 'leap'], [1, 'spear']], quartermaster: [[1, 'pistol'], [SABER_DAMAGE, 'saber']] }[type] ?? [[1]];
  const home = LEVELS.findIndex(L => !L.sandbox && (riderless ? !!L.summons?.knight : L.enemies.some(e => e.type === type) || !!L.summons?.[type]));
  return { hp: maxHp({ type, def: { riderless } }), hits, chips: type === 'checker' ? `1 per ${CHECKER_CHIP_EVERY}` : String(CHIP_DROP[type]), home };
}
const menuPanel = document.querySelector('#menu .panel');
function showBestiary() {
  detail = { bestiary: true };
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text !== undefined ? { textContent: text } : {});
  const x = el('button', 'x', '✕'), head = el('div', 'menu-head'), title = el('h1', '', 'Bestiary');
  x.type = 'button'; x.setAttribute('aria-label', 'Back to the levels'); x.addEventListener('click', showLevelList);
  head.append(title, x);
  const card = b => {
    const s = bestiaryStats(b), row = el('div', 'beast'), body = el('div'), dl = el('dl');
    const img = Object.assign(el('img'), { src: `bestiary/${b.id}.png`, alt: '', width: 96, height: 96 });
    for (const [k, v] of [['HP', s.hp], ['Damage', s.hits.map(([n, how]) => how ? `${n} ${how}` : n).join(', ')], ['Chips', s.chips], ['First met', s.home < 0 ? 'Sandbox' : `Level ${s.home + 1}`]]) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', String(v))); dl.append(d); }
    body.append(el('h2', '', b.name), el('p', '', b.text), dl); row.append(img, body); return row;
  };
  const box = document.getElementById('bestiary');
  box.replaceChildren(head, ...BESTIARY.flatMap(([group, list]) => { const g = el('div', 'beasts'); g.append(...list.map(card)); return [el('div', 'group', group), g]; }),
    el('p', 'note', `On Hard, enemies are steel: ${STEEL.hp} more HP (the riderless knight gets none), ${STEEL.damage}× damage, ${STEEL_CHIPS}× chips.`));
  document.getElementById('level-list').hidden = document.getElementById('menu-head').hidden = true; box.hidden = false; menuPanel.classList.add('wide'); menuPanel.scrollTop = 0;
  x.focus({ preventScroll: true });
}
document.getElementById('menu-bestiary').addEventListener('click', showBestiary);
// A level's page (Jordan, 2026-11-30; the art thread's layout, art/badges/bui.html): number tile, "Tutorial N of 4" and
// the name; the Normal / Hard toggle (Hard locked until a Normal clear); that tier's badges in a 2×2 grid with "Earned" or
// their bonus (Swift: its target too); best time, kills needed and best chips; Play.
function showLevelDetail(k, tier = 'normal') {
  const L = LEVELS[k]; detail = { k, tier };
  document.getElementById('level-list').hidden = true; document.getElementById('menu-head').hidden = true;
  const box = document.getElementById('level-detail'); box.hidden = false;
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text !== undefined ? { textContent: text } : {});
  const head = el('div', 'head'), names = el('div'), x = el('button', 'x', '✕');
  x.type = 'button'; x.setAttribute('aria-label', 'Back to the levels'); x.addEventListener('click', showLevelList);
  const tn = k < TUTORIALS ? `Tutorial ${k + 1} of ${TUTORIALS}` : L.sandbox ? 'Sandbox' : 'Battle';
  names.append(el('div', 'eyebrow', tn), el('h2', '', L.name));
  head.append(el('div', 'num', L.sandbox ? 'S' : String(k + 1)), names, x);
  const parts = [head, el('div', 'inlay')];
  if (L.hard) {
    const seg = el('div', 'seg');
    for (const t of ['normal', 'hard']) {
      const b = el('button', '', t === 'hard' && !hardOpen(L) ? '🔒 Hard' : t === 'hard' ? 'Hard' : 'Normal');
      b.type = 'button'; b.setAttribute('aria-pressed', String(t === tier)); b.disabled = t === 'hard' && !hardOpen(L);
      if (b.disabled) b.title = 'Clear it on Normal first';
      b.addEventListener('click', () => showLevelDetail(k, t)); seg.append(b);
    }
    parts.push(seg);
  }
  if (hasBadges(L)) {
    const had = earnedBadges(L.name, tier), grid = el('div', 'bl'), mult = tier === 'hard' ? HARD_CHIPS : 1;
    for (const b of BADGES) {
      const got = had.includes(b.key), cell = el('div', 'bd' + (got ? ' got' : '')), txt = el('div');
      const pay = `+${Math.round(b.bonus * mult)}` + (b.key === 'swift' ? ` · under ${fmtTime(swiftTarget(L, tier))}` : '');
      cell.innerHTML = badgeIcon(b.key, got ? 'earned' : 'open');
      txt.append(el('b', '', b.name), el('small', '', got ? 'Earned' : pay)); cell.append(txt); grid.append(cell);
    }
    parts.push(el('div', 'label', `Badges · ${tier === 'hard' ? 'Hard' : 'Normal'}`), grid);
  }
  if (!L.sandbox) {
    const best = bestOf(L.name, tier), stats = el('div', 'stats'), st = (k2, v) => { const s = el('span'); s.append(el('i', '', k2 + ' '), v); return s; };
    stats.append(st('Best', best ? fmtTime(best.t) : '–'), st('Enemies', String(L.goal.kills)), st('Chips', best ? String(best.chips) : '–'));
    parts.push(stats);
  }
  const play = el('button', 'btn go', 'Play'); play.type = 'button'; play.style.marginTop = '14px'; play.style.width = '100%'; play.addEventListener('click', () => loadLevel(k, tier));
  parts.push(play);
  box.replaceChildren(...parts);
  play.focus({ preventScroll: true });
}
renderLevelList();
document.getElementById('intro-go').addEventListener('click', startPlay);
introEl.addEventListener('pointerup', startPlay);
nextBtn.addEventListener('click', () => loadLevel(Math.min(LEVELS.length - 1, levelIndex + 1)));
document.getElementById('to-menu').addEventListener('click', openMenu);
document.getElementById('levels').addEventListener('click', () => openPause());

// The pause menu (design thread, 2026-11-30): the HUD's pause button or Esc. Resume, Restart level, Shop, Levels, and the
// level's difficulty (a change restarts it, on a fresh page). The game clock stops while it is up. On death it opens by
// itself, headed "Cut down", without Resume, Restart first; the world carries on behind it.
const pauseEl = document.getElementById('pause'), shopEl = document.getElementById('shop');
function openPause(dead = false) {
  if (state.paused || state.phase !== 'play' || state.panelOpen || (!dead && state.dead)) return;
  state.paused = true; state.pauseDead = dead; clearQueue(); held.clear();
  const title = document.getElementById('pause-title');
  title.textContent = dead ? 'Cut down' : 'Paused'; title.classList.toggle('dead', dead);
  document.getElementById('pause-level').textContent = LV.sandbox ? 'Sandbox' : `${LV.name} · ${TIER === 'hard' ? 'Hard' : 'Normal'}`;
  document.getElementById('p-resume').hidden = dead;
  document.getElementById('p-restart').classList.toggle('go', dead);
  showBank();
  const tierEl = document.getElementById('pause-tier');
  tierEl.hidden = !LV.hard;
  for (const b of tierEl.querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.tier === TIER));
    b.disabled = b.dataset.tier === 'hard' && !hardOpen(LV);
    b.textContent = b.dataset.tier === 'hard' ? (b.disabled ? '🔒 Hard' : 'Hard') : 'Normal';
  }
  pauseEl.hidden = false;
  (dead ? document.getElementById('p-restart') : document.getElementById('p-resume')).focus({ preventScroll: true });
}
function closePause() { state.paused = false; state.pauseDead = false; pauseEl.hidden = true; }
function resume() { if (!state.pauseDead) closePause(); }
function restartFromPause() { closePause(); state.restartPending = true; }
function levelsFromPause() { pauseEl.hidden = true; openMenu(); }
onDeathMenu = () => openPause(true);
onLevelStart = () => { if (state.paused) closePause(); };
document.getElementById('p-resume').addEventListener('click', resume);
document.getElementById('p-restart').addEventListener('click', restartFromPause);
document.getElementById('p-levels').addEventListener('click', levelsFromPause);
for (const b of document.querySelectorAll('#pause-tier button')) b.addEventListener('click', () => { if (b.dataset.tier !== TIER) loadLevel(levelIndex, b.dataset.tier); });

// The upgrade shop: from the pause menu or the win banner. Each track shows its tiers as pips, what it is now and what
// the next tier makes it, and the next tier's price; tiers are bought in order from the banked chips (no refunds yet).
function openShop() {
  state.shopOpen = true; state.shopOver = state.phase === 'play' && !state.dead;   // over a live level the clock stops
  pauseEl.hidden = true; renderShop(); shopEl.hidden = false;
}
function closeShop() {
  state.shopOpen = false; state.shopOver = false; shopEl.hidden = true;
  if (state.paused) pauseEl.hidden = false;
}
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text !== undefined ? { textContent: text } : {});
const affordable = () => UPGRADES.filter(T => upg[T.key] < T.prices.length && T.prices[upg[T.key]] <= chipTotal).length;
function showBank() {   // the chip purse on both panels, and the pause menu's count of upgrades within reach
  for (const id of ['pause-bank', 'shop-bank']) document.getElementById(id).innerHTML = `${CHIP_ICON}${chipTotal}`;
  const n = affordable();
  document.getElementById('p-afford').textContent = n ? `${n} upgrade${n > 1 ? 's' : ''} you can afford` : '';
}
function renderShop() {
  showBank();
  let group = null;
  document.getElementById('shop-list').replaceChildren(...UPGRADES.flatMap(T => {
    const n = upg[T.key], max = n >= T.prices.length, price = T.prices[n], out = [];
    if (T.group !== group) { group = T.group; out.push(el('div', 'group', group)); }
    const row = el('div', 'up'), left = el('div'), pips = el('div', 'pips'), v = el('div', 'v');
    pips.append(...T.prices.map((_, k) => el('i', k < n ? 'on' : '')));
    left.append(el('div', 'n', T.name), pips);
    if (max) v.append(el('b', '', T.show(n))); else v.append(T.show(n) + ' → ', el('b', '', T.show(n + 1)));
    const buyBtn = el('button', 'buy' + (max ? ' max' : chipTotal < price ? ' no' : ''));
    buyBtn.type = 'button'; buyBtn.disabled = max || chipTotal < price;
    if (max) buyBtn.textContent = 'Max'; else { buyBtn.innerHTML = CHIP_ICON; buyBtn.append(String(price)); buyBtn.setAttribute('aria-label', `Buy ${T.name} for ${price} chips`); }
    buyBtn.addEventListener('click', () => buy(T.key));
    row.append(left, buyBtn, v); out.push(row);
    return out;
  }));
}
function buy(key) {
  const T = UPGRADES.find(T => T.key === key), n = upg[key];
  if (!T || n >= T.prices.length || chipTotal < T.prices[n]) return false;
  chipTotal -= T.prices[n]; upg[key] = n + 1;
  try { localStorage.setItem(CHIP_KEY, String(chipTotal)); localStorage.setItem(UPG_KEY, JSON.stringify(upg)); } catch {}   // else: this session only
  applyTune();
  if (!state.dead && key === 'hp') state.hp = Math.min(PLAYER_HP, state.hp + 1);   // the new heart comes full
  if (!state.dead && key === 'stamina') state.stamina = Math.min(STAMINA, state.stamina + 1);
  showHp(); showStamina(); showChips(); showBank(); if (state.shopOpen) renderShop();
  return true;
}
document.getElementById('p-shop').addEventListener('click', openShop);
document.getElementById('b-shop').addEventListener('click', openShop);
document.getElementById('shop-close').addEventListener('click', closeShop);
window.__upgrades = upg; window.__buy = buy; window.__pause = openPause; window.__chipTotal = v => { if (v !== undefined) chipTotal = v; return chipTotal; };   // for tests
window.__level = k => loadLevel(k - 1); window.__play = startPlay; // for tests
// The Sandbox panel (sandbox.js): only while the Sandbox level is loaded; while it's open, game input is ignored
const sandbox = createSandboxPanel(tune, TUNE_DEFAULTS, {
  apply() { applyTune(); state.zoomScale = SANDBOX_ON ? tune.zoom : state.zoomScale; showHp(); showStamina(); },
  spawn: (type, still, steel = false) => state.phase === 'play' && spawnEnemy(type, still, gameNow(), !!steel), types: [...TYPES.filter(t => POOL.includes(t)), ...(POOL.includes('knight') ? ['horse'] : [])],
  clear: clearEnemies,
  pause(on) { sandboxClock.paused = on; },
  step() { sandboxClock.step(); },
  open(on) { state.panelOpen = on; if (on) { clearQueue(); held.clear(); } }
});
onSandbox = on => { sandbox.available(on); if (on) state.zoomScale = tune.zoom; else state.zoomScale = 1; };
onSandbox(SANDBOX_ON);
window.__tune = tune; window.__applyTune = applyTune; window.__spawn = (type, still = false, steel = false) => spawnEnemy(type, still, gameNow(), steel); // for tests

// ---------- input ----------

// Any control brings the camera back from the zoomed-out view
const blocked = () => state.introUntil || state.panelOpen || state.paused || state.shopOpen;
const press = (kind, side = 0) => { if (blocked()) return; state.zoomOut = false; enqueue({ kind, side }); };
const pressDir = (sdir, dash, shield) => { if (blocked()) return; state.zoomOut = false; enqueue({ kind: 'dir', sdir, dash, shield }); };
const zoomOut = () => { state.zoomOut = true; };

// Keyboard: W A S D or the arrows are screen directions. F toggles sword / shield mode, and holding Shift uses the
// other mode for one move;
// hold Space while pressing forward to dash, or tap Space alone to dash the way the pawn faces. Z zooms out.
const SDIR = { KeyW: 0, ArrowUp: 0, KeyA: 1, ArrowLeft: 1, KeyS: 2, ArrowDown: 2, KeyD: 3, ArrowRight: 3 };
let spaceHeld = false, spaceUsed = false;
addEventListener('keydown', e => {
  if (state.shopOpen) { if (e.code === 'Escape') closeShop(); return; }
  if ((state.phase === 'menu' || state.menuOver) && e.code === 'Escape') { closeMenu(); return; }
  if (state.paused && !state.menuOver) {
    if (e.code === 'Escape' && !state.pauseDead) resume();
    else if ((e.code === 'KeyR' || (e.code === 'Enter' && state.pauseDead)) && !e.repeat) { e.preventDefault(); restartFromPause(); }
    else if (e.code === 'KeyM' && !e.repeat) levelsFromPause();
    return;
  }
  if (state.phase === 'menu' || state.menuOver || state.panelOpen) return;
  if (state.phase === 'intro') { if (!e.repeat) startPlay(); e.preventDefault(); return; }   // any key starts the level
  if (e.code === 'KeyM' && !e.repeat) { openMenu(); return; }
  if (e.code === 'Escape' && !e.repeat && state.phase === 'play') { openPause(); return; }
  if (state.phase === 'won' && e.code === 'Enter' && !nextBtn.hidden) { nextBtn.click(); return; }
  if (e.code === 'KeyR' && !e.repeat) { restart(); return; }
  if (e.code === 'KeyZ' && !e.repeat) { if (state.zoomOut) state.zoomOut = false; else zoomOut(); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { spaceHeld = true; spaceUsed = false; } return; }
  const sdir = SDIR[e.code];
  if (sdir === undefined) return;
  e.preventDefault();
  if (e.repeat) return;
  held.set(e.code, sdir);
  if (spaceHeld) spaceUsed = true;
  pressDir(sdir, spaceHeld, e.shiftKey);   // Shift + a side parries; a side alone swings
});
addEventListener('keyup', e => {
  held.delete(e.code);
  if (e.code === 'Space') { if (spaceHeld && !spaceUsed) press('dash'); spaceHeld = false; }
});
addEventListener('blur', () => { held.clear(); spaceHeld = false; });

// Touch: swipe the way you want to go or face; a long swipe ahead dashes. A sideways swipe that starts on the left
// half of the screen parries that way; one that starts on the right half swings. The zoom-out button pulls the
// camera back until the next move.
const SWIPE_MIN = 24;                                       // px: shorter is a tap
const swipeLong = () => Math.max(150, 0.35 * Math.min(innerWidth, innerHeight));   // px for a dash (was 90 px or a fifth)
const zoomBtn = document.getElementById('zoom');
// shield: true parries (a swipe from the left half), false swings
function swipe(dx, dy, shield = false) {
  const len = Math.hypot(dx, dy);
  if (len < SWIPE_MIN) return false;
  const sdir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : (dy < 0 ? 0 : 2);
  pressDir(sdir, len >= swipeLong(), shield);
  return true;
}
window.__swipe = swipe; // for tests
zoomBtn.addEventListener('click', () => { if (state.zoomOut) state.zoomOut = false; else zoomOut(); });

// One stroke (finger down to finger up) can hold several legs: a new leg starts where the stroke turns by CORNER° or
// more and the new part is at least LEG_MIN of the screen's short side. Each leg enqueues as soon as it is recognised,
// mid-stroke; the last one on lift. Whether sideways legs swing or parry is set by the half the stroke started on.
const CORNER = 60;   // PLACEHOLDER: degrees
const LEG_MIN = 0.06;   // PLACEHOLDER: fraction of the screen's short side
function createStroke(x0, y0) {
  let ax = x0, ay = y0, ex = x0, ey = y0, legs = 0;
  const minLeg = () => LEG_MIN * Math.min(innerWidth, innerHeight), cosCorner = Math.cos(CORNER * DEG);
  return {
    // a point of the stroke; returns a finished leg [dx, dy] when this point turns a corner
    move(x, y) {
      const L = Math.hypot(ex - ax, ey - ay), vx = x - ex, vy = y - ey, vl = Math.hypot(vx, vy);
      if (L < minLeg()) {   // the leg has no direction yet: follow the point furthest from where it started
        if (Math.hypot(x - ax, y - ay) > L) { ex = x; ey = y; }
        return null;
      }
      if (!vl) return null;
      if ((vx * (ex - ax) + vy * (ey - ay)) / (vl * L) >= cosCorner) { ex = x; ey = y; return null; }   // still going its way
      if (vl < minLeg()) return null;   // turning, but not far enough yet to be a leg of its own
      const leg = [ex - ax, ey - ay];
      ax = ex; ay = ey; ex = x; ey = y; legs++;
      return leg;
    },
    // the lift: the last leg, if it is long enough (any length past a tap for a stroke of one leg)
    end(x, y) {
      this.move(x, y);
      const dx = ex - ax, dy = ey - ay, len = Math.hypot(dx, dy);
      return len >= (legs ? minLeg() : SWIPE_MIN) ? [dx, dy] : null;
    }
  };
}
// for tests: run a stroke through the points [[x, y], ...]; shield as for a swipe
window.__stroke = (pts, shield = false) => {
  const st = createStroke(...pts[0]);
  for (const q of pts.slice(1, -1)) { const leg = st.move(...q); if (leg) swipe(...leg, shield); }
  const last = st.end(...pts[pts.length - 1]); if (last) swipe(...last, shield);
};

const touches = new Map();   // pointerId -> { x, y, x0, y0, stroke }
let pinch = null;            // starting distance between two fingers
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || state.panelOpen) return;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, stroke: createStroke(e.clientX, e.clientY) });
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
});
canvas.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId);
  if (!t) return;
  t.x = e.clientX; t.y = e.clientY;
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < 0.7 * pinch) zoomOut();
    else if (d > 1.3 * pinch) state.zoomOut = false;
    return;
  }
  if (touches.size === 1) { const leg = t.stroke.move(t.x, t.y); if (leg) swipe(...leg, t.x0 < innerWidth / 2); }   // a leg mid-stroke
});
const lift = e => {
  const t = touches.get(e.pointerId);
  if (!t) return;
  touches.delete(e.pointerId);
  if (pinch) { if (!touches.size) pinch = null; return; }   // fingers of a pinch don't swipe
  if (e.type === 'pointerup') { const leg = t.stroke.end(e.clientX, e.clientY); if (leg) swipe(...leg, t.x0 < innerWidth / 2); }   // left half parries
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('dblclick', () => { state.zoomScale = 1; });
canvas.addEventListener('wheel', e => {
  state.zoomScale = Math.min(2, Math.max(0.6, state.zoomScale * Math.exp(e.deltaY * 0.001)));
  e.preventDefault();
}, { passive: false });

// ---------- run ----------

// Half the view's height in world units, for the camera's zoom (squares each way on the short axis)
function viewHalfHeight(width, height) {
  const half = CAM.zoom * SQ, aspect = width / height;
  return aspect >= 1 ? half : half / aspect;
}
// The zoom that fits the whole arena and its frame on screen, from the fixed camera's yaw and pitch
function arenaZoom(aspect, half0) {
  const L = Math.max(LV.w, LV.h) * SQ / 2 + 0.95,   // the board and its frame rails
     c = Math.abs(Math.cos(CAM.yaw)), sn = Math.abs(Math.sin(CAM.yaw));
  const across = L * (c + sn), up = L * (c + sn) * Math.sin(CAM.pitch) + 0.8 * Math.cos(CAM.pitch);
  return 1.04 * Math.max(up, across / aspect) / half0;
}
function artSize(zoom = state.camZoom ?? 1) {
  const aspect = Math.max(0.5, Math.min(2.6, innerWidth / Math.max(1, innerHeight)));
  // view half-height in world units, including scroll zoom and zoom-out; rounded to 8 px so easing resizes rarely
  const half = (aspect >= 1 ? CAM.zoom * SQ : CAM.zoom * SQ / aspect) * zoom;
  const height = 8 * Math.round(Math.min(ART_MAX, Math.max(168, 2 * half * ART_DENSITY)) / 8);
  return { width: Math.round(height * aspect), height };
}

// ?perf=1: frame time, and where the JavaScript part of it goes, averaged over the last second. Whatever is left of the
// frame interval after the JavaScript is the graphics card (and the browser) at work.
function createPerf() {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:8px;top:50%;margin:0;padding:6px 8px;background:#000a;color:#cfe;font:11px/1.35 monospace;z-index:9;pointer-events:none';
  document.body.appendChild(el);
  let n = 0, sum = [0, 0, 0, 0], t0 = performance.now(), size = '';
  return {
    show(on) { el.hidden = !on; },
    add(interval, game, pose, render, w, h) {
      n++; sum[0] += interval; sum[1] += game; sum[2] += pose; sum[3] += render; size = w + '×' + h;
      if (performance.now() - t0 < 1000) return;
      const f = k => (sum[k] / n).toFixed(1).padStart(5);
      const js = (sum[1] + sum[2] + sum[3]) / n;
      el.textContent = `fps    ${(1000 / (sum[0] / n)).toFixed(0)}\nframe ${f(0)} ms\n game ${f(1)}\n pose ${f(2)}\n render${f(3)} (incl. sort)\n other${Math.max(0, sum[0] / n - js).toFixed(1).padStart(5)} (GPU, browser)\nart ${size}  bones ${GPU_BONES ? 'GPU' : 'CPU'}  sort ${globalThis.PAWN_STATIC_SORT ? 'cached' : 'full'}`;
      n = 0; sum = [0, 0, 0, 0]; t0 = performance.now();
    }
  };
}

function start() {
  const t0 = performance.now();
  const light = LV.marsh ? bakeTile(MARSH.MARSH_TILE.light, 21) : bakeSquare({ r: [9, 10, 11] }, 21);
  const dark = LV.marsh ? bakeTile(MARSH.MARSH_TILE.dark, 22) : bakeSquare({ r: [6, 7, 8] }, 22);
  const wet = LV.marsh ? { wetLight: bakeTile(MARSH.MARSH_TILE.wetLight, 23), wetDark: bakeTile(MARSH.MARSH_TILE.wetDark, 24) } : {};
  const { world, rig, capture, sun } = bakeWorld();

  // The level's board: its squares in the art thread's frame on the tabletop, all drawn as instances. Each level's
  // frame and table bake the first time it loads.
  const arenas = new Map();
  let board = null;
  rebuildBoard = () => {
    if (!arenas.has(LV)) arenas.set(LV, bakeArena(LV));
    const placements = [{ id: 'arena', prototype: 'arena', position: [0, 0, 0] }];
    for (const [i, j] of LV.cells) if (!LV.wallSet.has(i + ',' + j)) placements.push({ id: `sq-${i}-${j}`, prototype: LV.marshSet?.has(i + ',' + j) ? (i + j) & 1 ? 'wetDark' : 'wetLight' : (i + j) & 1 ? 'dark' : 'light', position: [i * SQ, 0, j * SQ] });
    board = createSplatInstances({ light, dark, ...wet, arena: arenas.get(LV) }, placements);
  };
  rebuildBoard();

  const stage = K.stage(world);
  rig.bind(stage);
  for (const e of enemies) e.rows = Int32Array.from(rig.list[rig.part(`e${e.i}`)]);   // this enemy's splats
  state.pawnRows = Int32Array.from(rig.list[rig.part('pawn')]);
  state.boxRows = Array.from({ length: BOXES_MAX }, (_, k) => Int32Array.from(rig.has(`box${k}`) ? rig.list[rig.part(`box${k}`)] : []));
  state.rig = rig; state.world = world;

  // ---- performance ----
  // GPU bones (K.bones): every rigged splat stays in its rest pose on the graphics card, and each frame only the rig's
  // matrices (12 numbers a part, rig.M) go up; the card turns and moves each splat by its part's matrix as it draws.
  // The rig then never moves those splats on the CPU (rig.free). ?bones=0 keeps the old CPU path, for comparison.
  const D = world.data, N = world.count, changed = new Set();
  const markRow = i => changed.add(i >> 9);
  if (GPU_BONES) {
    const ids = [], bids = [];
    for (let i = 0; i < N; i++) if (rig.bid[i]) { ids.push(i); bids.push(rig.bid[i]); }
    const tagged = K.bones.tag(world, Int32Array.from(ids), Uint16Array.from(bids));
    for (const i of tagged.boned) rig.free[i] = 1;
    stage.bones = rig.M; stage.boned = tagged.boned;   // world.anim is the stage: the renderer reads its bones from here
    console.log('GPU bones:', tagged.boned.length, 'splats on', rig.M.length / 12, 'parts;', tagged.cpu.length, 'left on the CPU');
  }
  // Hidden parts (parked enemies, unseen pips and orbs, the cut half before a cut) are left out of the sort and the
  // draw altogether: world.sortSkip, read by the patched sorter in ink/src/webgl/view.mjs.
  const skip = world.sortSkip = new Uint8Array(N), hiddenPart = new Uint8Array(rig.M.length / 12);
  skip.version = 0;   // bumped on every change: the sorter keeps its list of shown splats until then
  const HIDDEN = [uniform(0.001), [0, 0, 0], [0, -60, 0]];
  const setPart = rig.set;
  rig.set = (b, A, o, q) => {
    const id = typeof b === 'string' ? rig.part(b) : b, hide = A === HIDDEN[0] ? 1 : 0;
    if (id && hiddenPart[id] !== hide) { hiddenPart[id] = hide; skip.version++; for (const i of rig.list[id]) skip[i] = hide; }
    setPart(b, A, o, q);
  };
  // A cut moves splats to another part: on the card their bone number changes too
  const assignPart = rig.assign;
  rig.assign = (name, indices) => {
    assignPart(name, indices);
    for (const i of indices) { if (GPU_BONES) D[i * 16 + 12] = rig.bid[i]; skip[i] = hiddenPart[rig.bid[i]]; markRow(i); }
    skip.version++;
    state.sunMask?.(indices);   // the live sun's view of which splats are the player's
    if (GPU_BONES) stage.bones = rig.M;   // assign swaps in a longer rig.M if a part was added since binding
    return rig;
  };
  for (let b = 1; b < hiddenPart.length; b++) hiddenPart[b] = 0;

  // The danger pips of a path a boss is about to take, each on its own square
  const drawPath = (e, on, max, rig) => {
    for (let k = 0; k < max; k++) {
      const q = on && DANGER_MARKS && e.line?.[k];
      if (q && pipSquare(...q)) { const [x, z] = toRender(q); rig.set(`e${e.i}dz${k}`, I3, add(EREST(e.i), [0, 0, -(k + 1) * SQ]), [x, 0, z]); } else rig.set(`e${e.i}dz${k}`, ...HIDDEN);
    }
  };
  // The queen's danger pips: all she sees; while she swings, the squares round her the blade sweeps (all but the one straight behind)
  // A napoleonic's cloak, its scraps and dust as it is thrown off, and the quartermaster's pistol. The cloak whips up and out over 0.2 s
  const drawNapFx = (e, now, rig) => {
    const part = `e${e.i}`, live = LIVE.includes(e.mode), u = e.mode === 'reveal' ? now - e.t0 : e.mode === 'drop' || e.mode === 'cloaked' ? -1 : 9, dust = `napDust${e.i % NAP_DUST}`;
    if (live && u < 0.2) { const ep = enemyPose(e, now), f = easeOut(Math.max(0, u / 0.2)); rig.set(part + 'cloak', K.M.mul(ep.A, uniform(1 + 0.3 * f)), NAP_REST(e.i, 0), [ep.x, ep.y + 0.5 * f, ep.z]); } else rig.set(part + 'cloak', ...HIDDEN);
    const s = (u - 0.18) / 0.42, [x, z] = toRender(e.sq);
    if (live && s >= 0 && s < 1) rig.set(part + 'scraps', K.M.mul(rotY(0.6 * s), uniform((1 + 0.6 * easeOut(s)) * (s > 0.7 ? (1 - s) / 0.3 : 1) + 0.001)), NAP_REST(e.i, 1), [x, 1.5 + 0.3 * s - 1.3 * s * s, z]); else rig.set(part + 'scraps', ...HIDDEN);
    if (live && u >= 0 && u < 0.5) { state.napDust = { ...state.napDust, [dust]: e }; const f = u / 0.5; rig.set(dust, uniform((0.7 + 0.6 * f) * (f > 0.6 ? (1 - f) / 0.4 : 1) + 0.001), NAP_DUST_REST(e.i % NAP_DUST), [x, 0.1 * f, z]); }
    else if (!state.napDust?.[dust] || state.napDust[dust] === e) rig.set(dust, ...HIDDEN);
  };
  // Bombs: rolling, then ticking, the fuse blinking faster to the end, with the nine squares marked; then the blast
  const drawBombs = (now, rig) => {
    const live = new Map(state.bombs.map(b => [b.k, b]));
    for (let k = 0; k < BOMB_SLOTS; k++) {
      const b = live.get(k), on = b && b.boom === null, part = `bomb${k}`;
      if (!on) { rig.set(part, ...HIDDEN); rig.set(part + 'Fuse', ...HIDDEN); }
      else {
        const f = easeOut(Math.min(1, (now - b.t0) / (b.n * BOMB_SQ))), [x0, z0] = toRender(b.from), dist = b.n * SQ * Math.hypot(...b.d), h = NAPO.NAPO_SIZE.bomb, left = b.goes - now, tick = 1 - Math.min(1, Math.max(0, left / BOMB_FUSE));
        const spin = 2 * Math.PI * Math.round(dist / (2 * Math.PI * h)) * f, swell = left < 0.3 ? 1 + 0.25 * (1 - left / 0.3) : 1;   // (whole turns, so it comes to rest with its fuse up)
        rig.set(part, K.M.mul(K.M.rot([b.d[1], 0, -b.d[0]], spin), uniform(1.35 * swell)), BOMB_REST(k), [x0 + b.d[0] * b.n * SQ * f, 1.35 * h, z0 + b.d[1] * b.n * SQ * f]);
        rig.child(part + 'Fuse', part, uniform(Math.sin(2 * Math.PI * (3 * tick * BOMB_FUSE + 4 * tick * tick * BOMB_FUSE)) > -0.2 ? 1.3 : 0.4), add(BOMB_REST(k), [0.03, 0.24, 0]), add(BOMB_REST(k), [0.03, 0.24, 0]));
      }
      const sqs = on && DANGER_MARKS && bombSquares(b);
      for (let j = 0; j < 9; j++) { const q = sqs && sqs[j]; if (q && pipSquare(...q)) { const [x, z] = toRender(q); rig.set(`${part}p${j}`, I3, BOMB_PIP(k, j), [x, 0.007, z]); } else rig.set(`${part}p${j}`, ...HIDDEN); }
      const v = b && b.boom !== null ? (now - b.boom) / BOOM : 1;
      if (v >= 0 && v < 1) { const [x, z] = toRender(b.sq); rig.set(`boom${k}`, K.M.mul(rotY(k), uniform(v < 0.4 ? 0.6 + 0.4 * easeOut(v / 0.4) : 1 - 0.6 * ease((v - 0.4) / 0.6))), BOOM_REST(k), [x, 0.01, z]); } else rig.set(`boom${k}`, ...HIDDEN);
    }
  };
  const drawQueenPips = (e, now, rig) => {
    const swing = e.mode === 'swing', f = swing && facingVec(e.face);
    const show = !DANGER_MARKS || now < (e.stunUntil ?? 0) ? [] : ['idle', 'queenTell', 'poise'].includes(e.mode) ? queenSight(e)
      : swing ? WAYS8.filter(d => (d[0] * f[0] + d[1] * f[1]) / Math.hypot(...d) > -0.99).map(d => [e.sq[0] + d[0], e.sq[1] + d[1]]).filter(q => pipSquare(...q)) : [];
    threatOffsets('queen').forEach(([dx, dz], k) => {
      if (k < show.length) { const [x, z] = toRender(show[k]); rig.set(`e${e.i}dz${k}`, I3, add(EREST(e.i), [dx * SQ, 0, dz * SQ]), [x, 0, z]); } else rig.set(`e${e.i}dz${k}`, ...HIDDEN);
    });
  };
  // Her blade's arc: it grows behind the blade as it sweeps, then drops out, tail first, as the player's does; gone if parried
  const drawQueenArc = (e, now, rig) => {
    const q = e.quick ?? 1, S = QUEEN_SLASH * q, u = e.mode === 'swing' && !e.blocked ? now - e.t0 - QUEEN_WINDUP * tellK(e) * q : -1, on = u >= 0 && u < S + FX_T.arcOut;
    const ep = on && enemyPose(e, Math.min(now, e.t0 + QUEEN_WINDUP * tellK(e) * q + S - 1e-4)), tip = on && bladePoint(ep, QUEEN_BLADE), swept = 2 * QUEEN_ARC * Math.min(1, u / S), out = (u - S) / FX_T.arcOut;
    for (let g = 0; g < ARC_GROUPS; g++)
      if (on && out < (g + 1) / ARC_GROUPS && swept >= QUEEN_TRAIL * (1 - (g + 1) / ARC_GROUPS))
        rig.set(`e${e.i}arc${g}`, K.M.mul(rotY(Math.atan2(-(tip[0] - ep.x), -(tip[2] - ep.z))), e.side > 0 ? [-1, 0, 0, 0, 1, 0, 0, 0, 1] : I3), GHOST_REST(e.i, 0), [ep.x, tip[1], ep.z]);
      else rig.set(`e${e.i}arc${g}`, ...HIDDEN);
  };
  // The bishop's danger pips (every square its next attack hits), the lines a spread will fly along, its laser and its echoes. Only the
  // effect parts lit this frame are placed; the ones lit last frame and not this one are put away
  const fxRest = new Map(), fxLit = [new Set(), new Set()];
  for (const { part, rest, echo } of bishopFx()) {   // (an echo is made of pieces: piece g is part + g)
    const names = echo ? Array.from({ length: ECHO_GROUPS }, (_, g) => part + g) : [part];
    for (const n of names) { fxRest.set(n, rest); rig.set(n, ...HIDDEN); }
    if (!echo) continue;
    // it breaks up at random, the top sooner
    const all = rig.list[rig.part(part)], at = (i, k) => world.data[i * 16 + k], cell = v => Math.round(v * 9), groups = names.map(() => []);
    for (const i of all) {
      const h = Math.max(0, Math.min(0.999, at(i, 1) / 2.65)), rnd = Math.abs(Math.sin(cell(at(i, 0)) * 12.9898 + cell(at(i, 1)) * 78.233 + cell(at(i, 2)) * 37.7) * 43758.5453) % 1;
      groups[Math.min(ECHO_GROUPS - 1, Math.floor(ECHO_GROUPS * (0.55 * (1 - h) + 0.45 * rnd)))].push(i);
    }
    // (set directly: rig.assign walks every splat in the world on each call)
    groups.forEach((g, k) => { const id = rig.part(names[k]); rig.list[id] = Int32Array.from(g); for (const i of g) { rig.bid[i] = id; if (GPU_BONES) world.data[i * 16 + 12] = id; skip[i] = hiddenPart[id]; markRow(i); } });
    rig.list[rig.part(part)] = new Int32Array(0); skip.version++;
  }
  // The king's own parts: his eyes, his two floating hands (open, clenched, with their threads), and the ring of his pulse
  function drawKing(e, now, rig) {
    const off = e.mode === 'off', dying = e.mode === 'dying', part = n => `e${e.i}${n}`, ep = off ? null : kingPose(e, now), u = now - e.t0;
    const asleep = e.wokeAt == null, wake = asleep ? 0 : ease(Math.max(0, Math.min(1, (now - e.wokeAt) / 0.45))), eyes = off || dying || asleep ? 0 : 1 + 0.12 * Math.sin(now * 5) + 0.9 * Math.exp(-5 * (now - Math.max(e.wokeAt, e.pulseAt)));
    if (eyes) rig.set(part('eyes'), K.M.mul(ep.A, uniform(eyes * wake + 0.001)), add(KING_REST_AT(e.i, 0), KINGART.EYES), add([ep.x, 0, ep.z], mv(ep.A, KINGART.EYES))); else rig.set(part('eyes'), ...HIDDEN);
    const cu = now - e.castAt, cast = !off && !dying && cu >= 0 && cu < KING_SEAL + 0.3 ? Math.sin(Math.PI * Math.min(1, cu / (KING_SEAL + 0.3))) : 0, pu = now - e.pulseAt, push = pu >= 0 && pu < 0.6 ? Math.sin(Math.PI * Math.sqrt(pu / 0.6)) : 0;
    const T = KING_TELL * tellK(e), tell = e.mode === 'fistTell' ? ease(Math.min(1, u / T / 0.6)) : 0, back = e.mode === 'idle' && !asleep ? 1 - ease(Math.min(1, u / 0.35)) : 0, stunned = !off && now < (e.stunUntil ?? 0);
    for (const h of [0, 1]) {
      const s = h ? -1 : 1, hand = part('hand' + h), fist = part('fist' + h), thr = part('thr' + h);
      if (off) { for (const n of [hand, fist, thr]) rig.set(n, ...HIDDEN); continue; }
      const bob = 0.07 * Math.sin(now * 2.2 + h * 1.9), base = add([ep.x, 0, ep.z], [0, 0, 0]), loc = q => add(base, mv(rotY(ep.phi), q));
      const arm = [s * 0.55, 1.15, -0.2], hover = [s * (1.12 + 0.25 * push), 1.75 + bob + 0.4 * cast - 0.25 * push, -0.4 - 0.45 * push];
      let at = loc(arm.map((v, k) => v + (hover[k] - v) * wake)), A = rotY(ep.phi), closed = false;
      if (stunned) at[1] -= 0.6;
      const side = mv(rotY(ep.phi), [s, 0, 0])[0] >= 0 ? 0 : 1;   // which end of the spin this hand is nearest
      if (tell || e.mode === 'fist') {
        const k = e.mode === 'fist' ? kingFist(e, side, now) : null, a0 = side * Math.PI - e.spin * 0.45 * tell, a = k ? k.a : a0, r = 1.0, c = k ? k.at : [ep.x + r * Math.cos(a0), KING_FIST_Y + 0.03 * Math.sin(now * 50), ep.z + r * Math.sin(a0)];
        at = k ? c : at.map((v, j) => v + (c[j] - v) * tell); closed = !!k || tell > 0.3; A = K.M.mul(rotY(Math.atan2(e.spin * Math.sin(a), -e.spin * Math.cos(a))), uniform(1.25));   // knuckles first
      }
      if (dying) { const f = Math.min(1, u / 0.45), k = u < 1.05 ? 1 : Math.max(0.001, 1 - ease((u - 1.05) / 0.5)); at[1] = at[1] * (1 - f * f) + 0.2 * f * f; A = K.M.mul(A, uniform(k)); }
      rig.set(closed ? fist : hand, A, KING_REST_AT(e.i, (closed ? 3 : 1) + h), at); rig.set(closed ? hand : fist, ...HIDDEN);
      if (cast > 0.15 && !closed) rig.set(thr, A, KING_REST_AT(e.i, 5 + h), at); else rig.set(thr, ...HIDDEN);
    }
    if (enemies.find(o => o.type === 'king' && o.mode !== 'off') !== e) return;   // (one ring, for the king that is out)
    // the ring runs out over the floor and is gone past the board's edge
    const f = pu / PULSE_LIFE, r = 0.6 + (Math.max(LV.w, LV.h) * SQ) * Math.pow(Math.max(0, f), 0.85) * 0.95, on = f >= 0 && f < 1;
    for (let k = 0; k < PULSE_N; k++) {
      const a = 2 * Math.PI * (k + 0.5) / PULSE_N, x = ep.x + r * Math.cos(a), z = ep.z + r * Math.sin(a), q = [Math.round(x / SQ + state.origin[0]), Math.round(z / SQ + state.origin[1])];
      if (!on || !inBoard(...q)) { rig.set(`pulse${k}`, ...HIDDEN); continue; }
      const w = 2 * Math.PI * r / PULSE_N * 1.04, h = 1.6 * (1 - 0.7 * f);
      rig.set(`pulse${k}`, K.M.mul(rotY(Math.atan2(-Math.cos(a), -Math.sin(a))), [w, 0, 0, 0, h, 0, 0, 0, 1]), PULSE_REST(k), [x, 0, z]);
    }
  }
  // The royal seals: each burns onto its square, turning into place; sparks shoot up as its minion rises, then it shrinks away
  function drawSeals(now, rig) {
    const by = Array(SEALS).fill(null);
    for (const e of enemies) if (e.mode === 'seal' || e.mode === 'drop' && e.def?.sealed) by[e.sealK] = e;
    by.forEach((e, k) => {
      if (!e) { rig.set(`seal${k}`, ...HIDDEN); rig.set(`sealfx${k}`, ...HIDDEN); return; }
      const u = now - e.t0, [x, z] = toRender(e.sq), rising = e.mode === 'drop', f = Math.min(1, u / 0.35);
      const sc = rising ? Math.max(0.001, 1 - ease(Math.max(0, Math.min(1, (u - 0.35) / 0.35)))) : (0.3 + 0.7 * easeOut(f)) * (1 + 0.03 * Math.sin(now * 14));
      rig.set(`seal${k}`, K.M.mul(rotY(rising ? 0 : 1.6 * (1 - easeOut(f))), uniform(1.08 * sc)), SEAL_REST(k), [x, 0, z]);
      const h = rising ? 1.9 * Math.sin(Math.PI * Math.min(1, u / 0.5)) : 0.25 + 0.5 * Math.max(0, u / KING_SEAL - 0.4);
      if (h > 0.02) rig.set(`sealfx${k}`, K.M.mul(rotY(now * 2), scaleY(h)), SPARKS_REST(k), [x, 0, z]); else rig.set(`sealfx${k}`, ...HIDDEN);
    });
  }
  const billboard = rotY(CAM.yaw);
  // Drops that slop out: over the back rim all through a slide, and a splash over the front as it stops. Only for show: the oil
  // that burns is what addOil lays. Each is worked out from the slide's own clock, so nothing is stored
  function drawRookSpill(e, now, rig) {
    const r = LIVE.includes(e.mode) ? e.rush : null, end = r ? r.n * r.per : 0, u = r ? now - r.t0 : 0, put = new Set(), tip = r ? rookSlosh(e, now).tip : 0;
    const drop = (n, t0, front) => {
      const v = u - t0; if (v < 0 || v > DROP_LIFE) return;
      const k = Math.min(r.n, t0 / r.per), [x, z] = toRender([r.from[0] + k * r.d[0], r.from[1] + k * r.d[1]]), h = n * 0.618 % 1 - 0.5, w = n * 0.377 % 1, s = front ? 1 : -1;
      const along = s * (0.42 + (0.3 + 0.7 * w) * v), across = h * (0.5 + 0.9 * v), y = BOSS.ROOK.pool + 0.2 + (0.7 + 0.9 * w) * v - 10 * v * v;
      if (y < 0.03) return;
      const slot = n % ROOK_DROPS, phi = Math.atan2(-s * r.d[0], -s * r.d[1]), g = (0.8 + 0.6 * w) * (1 - 0.35 * v / DROP_LIFE); put.add(slot);
      rig.set(`e${e.i}drop${slot}`, K.M.mul(rotY(phi), [g, 0, 0, 0, g * (1 + 1.6 * v), 0, 0, 0, g]), EREST(e.i), [x + along * r.d[0] - across * r.d[1], y, z + along * r.d[1] + across * r.d[0]]);
    };
    if (r) {
      const N = Math.floor(end / DROP_EVERY);
      for (let n = Math.max(0, Math.floor((u - DROP_LIFE) / DROP_EVERY)); n <= Math.min(N, Math.floor(u / DROP_EVERY)); n++) drop(n, n * DROP_EVERY, false);
      if (u > end) for (let j = 1; j <= 5; j++) drop(N + j, end + 0.12 + 0.025 * j, true);
    }
    for (let k = 0; k < ROOK_DROPS; k++) if (!put.has(k)) rig.set(`e${e.i}drop${k}`, ...HIDDEN);
    // the tongue of oil hanging over the rim on the side it is heaped against
    const lip = Math.min(1, Math.max(0, Math.abs(tip) - 0.08) / 0.25);
    if (lip < 0.05) { rig.set(`e${e.i}lip`, ...HIDDEN); return; }
    const ep = enemyPose(e, now), s = tip > 0 ? -1 : 1, B = K.M.mul(ep.A, K.M.mul(rotY(Math.atan2(s * r.d[0], s * r.d[1])), [0.7 + 0.3 * lip, 0, 0, 0, lip, 0, 0, 0, 1]));
    rig.set(`e${e.i}lip`, B, add(EREST(e.i), [0, BOSS.ROOK.pool + 0.1, 0]), add([ep.x, ep.y, ep.z], mv(ep.A, [0, BOSS.ROOK.pool + 0.1, 0])));
  }
  const drawBishopFx = (e, now, rig) => {
    const s = e.steel ? 1 : 0, show = DANGER_MARKS && ['boltTell', 'mirageTell', 'mirage'].includes(e.mode) ? e.line : [];
    threatOffsets('bishop').forEach(([dx, dz], k) => {
      const q = show[k];
      if (q && pipSquare(...q)) { const [x, z] = toRender(q); rig.set(`e${e.i}dz${k}`, I3, add(EREST(e.i), [dx * SQ, 0, dz * SQ]), [x, 0, z]); } else rig.set(`e${e.i}dz${k}`, ...HIDDEN);
    });
    const was = fxLit[s], lit = new Set(), put = (part, A, at) => { rig.set(part, A, fxRest.get(part), at); lit.add(part); };
    const r = e.mode === 'off' ? null : e.rush, turn = rotY(phiOf(r ? r.d : e.aim ?? e.dir));
    // echo k standing on square q, u from 0 (the bishop just left) to 1 (gone)
    const drawEcho = (k, q, u) => {
      const [x, z] = toRender(q), part = `bg${s}echo${k}g`;
      for (let g = 0; g < ECHO_GROUPS; g++) { const end = 0.3 + 0.7 * (g + 1) / ECHO_GROUPS; if (u < end) put(part + g, turn, [x, 0.9 * Math.pow(Math.max(0, u - end + 0.22), 2) / 0.22, z]); }   // each piece lifts off as it goes
    };
    if (r) {   // spaced along the way, the same way round and upright whatever the bishop is doing
      const n = Math.min(ECHOES, r.n);
      for (let j = 0; j < n; j++) { const c = r.n * j / n, u = (now - r.t0 - c * BISHOP_DASH_SQ) / ECHO_LIFE; if (u >= 0 && u < 1) drawEcho(ECHOES - n + j, [r.from[0] + c * r.d[0], r.from[1] + c * r.d[1]], u); }
    }
    if (e.mode === 'mirageTell' && Math.floor((now - e.t0) / 0.07) % 2) drawEcho(ECHOES - 1, e.line[e.line.length - 1], 0.1);   // it flickers on the square it has picked
    // a spread's three lines: darts on the floor, running out from the bishop through the first half of the tell, then rippling outward
    if (e.mode === 'boltTell' && e.shot.kind === 2 && DANGER_MARKS) {
      const t = now - e.t0, w = t / (BISHOP_BOLT_TELL * tellK(e));
      e.shot.dirs.forEach((d, j) => { const f = norm([d[0], 0, d[1]]), A = rotY(phiOf(d));
        for (let k = 0; k < AIM_N; k++) { const c = 1.7 + 0.8 * k; if (c > e.shot.lens[j] - 0.2 || c > 1.7 + 28 * w) break; const [x, z] = toRender([e.sq[0] + c * f[0], e.sq[1] + c * f[2]]), g = 1 + 0.45 * Math.max(0, Math.sin(k * 1.1 - now * 16)); put(`bg${s}aim${j}_${k}`, K.M.mul(A, [g, 0, 0, 0, 1, 0, 0, 0, g]), [x, 0, z]); } });
    }
    // the laser: a thin sight line once the staff is level, then the beam, from the staff's head
    const b = state.beams.find(b => b.e === e), tell = e.mode === 'boltTell' && e.shot.kind === 1 && now - e.t0 > 0.6 * BISHOP_BOLT_TELL * tellK(e);
    if (b || tell) {
      const from = b?.from ?? e.sq, d = b?.d ?? e.aim, n = b ? b.cut ?? b.n : e.line.length, W = !b ? 0.2 + 0.1 * Math.sin(now * 40) : Math.max(0.05, now - b.t0 < BEAM_LIFE ? 1.5 + 0.3 * Math.sin(now * 70) : 1.5 * (1 - (now - b.t0 - BEAM_LIFE) / 0.12));
      for (let k = 0; k < n; k++) { const a = Math.max(k, 0.72), len = Math.min(n, k + 1) - a; if (len <= 0) continue; const [x, z] = toRender([from[0] + (a + len / 2) * d[0], from[1] + (a + len / 2) * d[1]]); put(`bg${s}beam${k}`, K.M.mul(rotY(phiOf(d)), [W, 0, 0, 0, W, 0, 0, 0, len]), [x, ARROW_Y, z]); }
    }
    for (const part of was) if (!lit.has(part)) rig.set(part, ...HIDDEN);
    fxLit[s] = lit;
  };
  let p = pose(0);
  stage.add({
    pre() {
      if (state.restore) {
        if (state.restoreSplit) rig.assign('pawn', state.pawnRows);
        restoreChunks('pawn');
        for (let k = 0; k < BOXES_MAX; k++) restoreChunks(`box${k}`);   // broken boxes stand again
        state.restore = false; state.restoreSplit = false;
      }
      stepCrumble(p.now);
      stepChunks(p.now);
      if (state.dead?.crumble) {   // frozen as it was while it crumbles
        const q = state.dead.crumble.p;
        rig.set('pawn', q.A, [0, 0, 0], [q.x, q.y, q.z]); rig.set('pawncut', ...HIDDEN);
        rig.child('sword', 'pawn', q.swordA, HAND, q.grip); rig.child('shield', 'pawn', q.shieldA, SHIELD_BAKE, q.shieldAt);
      } else if (state.dead) {
        state.restoreSplit = state.dead.split;
        const d = dyingPoses(state.dead, p.now - state.dead.t0, [0, 0, 0], true);
        rig.set('pawn', d.baseA, d.rest, d.basePos);
        rig.set('pawncut', d.topA, d.hinge, d.topP);
        const r = pose(-1);   // sword and shield fall still in their rest grip
        rig.child('sword', 'pawn', r.swordA, HAND, r.grip);
        rig.child('shield', 'pawn', r.shieldA, SHIELD_BAKE, r.shieldAt);
      } else {
        rig.set('pawn', p.A, [0, 0, 0], [p.x, p.y, p.z]);
        rig.set('pawncut', ...HIDDEN);
        rig.child('sword', 'pawn', p.swordA, HAND, p.grip);
        rig.child('shield', 'pawn', p.shieldA, SHIELD_BAKE, p.shieldAt);
      }
      if (!state.dead && p.now < (state.pStunUntil ?? 0)) rig.set('pstun', rotY(p.now * 5), PSTUN_BAKE, [p.x, 0.04 * Math.sin(p.now * 9), p.z]);
      else rig.set('pstun', ...HIDDEN);
      const sp = state.spark, su = sp ? (p.now - sp.t0) / SPARK_LIFE : 1;   // the spark pops out, then shrinks away
      if (su >= 0 && su < 1) rig.set('spark', uniform(su < 0.3 ? 0.6 + su / 0.3 * 0.6 : 1.2 * (1 - (su - 0.3) / 0.7) + 0.05), SPARK_REST, sp.at);
      else rig.set('spark', ...HIDDEN);
      // Juice: the swing arc (turned with the blade, mirrored to trail it), dash dust, the parry burst, the hit flash
      const rt = fxClock();   // real time (see fxClock)
      if (p.slashing && !state.dead) {
        const tip = bladePoint(p, BLADE[1]), base = bladePoint(p, BLADE[0]), phi = Math.atan2(-(tip[0] - p.x), -(tip[2] - p.z));
        const f = state.fxArc, d = f?.live ? Math.atan2(Math.sin(phi - f.phi), Math.cos(phi - f.phi)) : 0;
        const flip = Math.abs(d) > 1e-4 ? d < 0 : (f?.flip ?? false);
        state.fxArc = { live: true, phi, flip, end: rt, A: K.M.mul(rotY(phi), flip ? [-1, 0, 0, 0, 1, 0, 0, 0, 1] : I3), at: [p.x, (tip[1] + base[1]) / 2, p.z] };
      } else if (state.fxArc?.live) { state.fxArc.live = false; state.fxArc.end = rt; }
      const fa = state.fxArc, ae = !fa ? 9 : fa.live ? 0 : (rt - fa.end) / FX_T.arcOut;   // after the sweep: groups drop out, tail first
      for (let g = 0; g < ARC_GROUPS; g++)
        if (ae < (g + 1) / ARC_GROUPS && !state.dead) rig.set(`fxArc${g}`, fa.A, FX_REST.arc, fa.at); else rig.set(`fxArc${g}`, ...HIDDEN);
      const da = state.act;
      // dust: a cloud on the take-off square, each square passed over and the landing one, as the dash reaches it
      if (da?.kind === 'dash' && state.fxDashAct !== da) { state.fxDashAct = da; da.fxFrom = state.sq.slice(); state.fxDust = []; }
      if (da?.kind === 'dash' && da.fxFrom) for (let k = 0; k <= Math.min(DASH_SQUARES, DUST_N - 1); k++) {
        if (state.fxDust[k] || actU(da, p.now) < k / DASH_SQUARES * LAND.dash) continue;
        const [x, z] = toRender([da.fxFrom[0] + k * da.dir[0], da.fxFrom[1] + k * da.dir[1]]);
        state.fxDust[k] = { at: [x, 0, z], dir: [da.dir[0], 0, da.dir[1]], t0: rt };
      }
      for (let k = 0; k < DUST_N; k++) {   // each puffs up, rises and drifts back a little, then shrinks away
        const dd = state.fxDust?.[k], u = dd ? (rt - dd.t0) / FX_T.dust : 1;
        if (u >= 0 && u < 1) rig.set(`fxDust${k}`, uniform((0.6 + 0.5 * u) * (u > 0.6 ? (1 - u) / 0.4 : 1)), FX_REST.dust(k), add(add(dd.at, scale(dd.dir, -0.2 * u)), [0, 0.12 * u, 0]));
        else rig.set(`fxDust${k}`, ...HIDDEN);
      }
      const fb = state.fxBurst, bu = fb ? rt - fb.t0 : 9;
      if (bu >= 0 && bu < FX_T.star) rig.set('fxBurst', I3, FX_REST.burst, fb.at); else rig.set('fxBurst', ...HIDDEN);
      if (bu >= 0 && bu < FX_T.ring) rig.set('fxBurstRing', uniform(0.4 + 1.2 * bu / FX_T.ring), FX_REST.burst, fb.at); else rig.set('fxBurstRing', ...HIDDEN);
      const su2 = rt - (state.fxShell ?? -9);
      if (su2 >= 0 && su2 < FX_T.shell && !state.dead) rig.set('fxShell', p.A, FX_REST.shell, [p.x, p.y, p.z]); else rig.set('fxShell', ...HIDDEN);
      {   // chips: bounce in from the kill, lie spinning slowly, blink before they go, fly to the pawn when pulled
        const live = new Map(state.chips.map(c => [c.k, c]));
        for (let k = 0; k < CHIPS_MAX; k++) {
          const c = live.get(k);
          if (!c) { rig.set(`chip${k}`, ...HIDDEN); continue; }
          const [tx, tz] = toRender(c.sq), at = [tx + c.off[0] * SQ, 0.02, tz + c.off[1] * SQ], u = p.now - c.t0;
          let pos = at, sc = 1;
          if (u < CHIP_IN) {
            const f = Math.max(0, u / CHIP_IN), [fx, fz] = toRender(c.from);
            const g = Math.min(1, f / 0.75);   // two hops: out to its square (0.35 high), then a little one (0.1)
            pos = [fx + (at[0] - fx) * g, f < 0.75 ? 0.35 * 4 * g * (1 - g) : 0.1 * Math.sin(Math.PI * (f - 0.75) / 0.25), fz + (at[2] - fz) * g];
          }
          if (c.pull) {
            const f = ease(Math.min(1, (p.now - c.pull) / CHIP_PULL));
            pos = [at[0] + (p.x - at[0]) * f, at[1] + (p.y + 0.5 - at[1]) * f, at[2] + (p.z - at[2]) * f];
            sc = 1 - 0.4 * f;
          } else if (u >= CHIP_BLINK && Math.floor((u - CHIP_BLINK) / 0.12) % 2) { rig.set(`chip${k}`, ...HIDDEN); continue; }
          const A = rotY(p.now * 2 + k), s3 = sc;
          rig.set(`chip${k}`, A.map(v => v * s3), CHIP_REST(k), pos);
        }
        const fu = p.now - (state.chipFlash?.t0 ?? -9);   // the pickup glint, at the pawn's chest
        if (fu >= 0 && fu < CHIP_FLASH) rig.set('chipFlash', uniform(0.6 + 0.7 * fu / CHIP_FLASH), CHIP_FLASH_REST, [p.x, p.y + 0.6, p.z]);
        else rig.set('chipFlash', ...HIDDEN);
      }
      for (const e of enemies) {   // heart meters
        const n = maxHp(e);
        if (n < 2) continue;
        if (e.heartsHit) { e.heartsHit = false; e.heartsAt = p.now; e.heartsLost = Math.max(0, e.hp); }
        const u = p.now - (e.heartsAt ?? -99), show = u >= 0 && u < HEARTS_SHOW && e.mode !== 'off';
        if (show && LIVE.includes(e.mode)) { const ep = enemyPose(e, p.now); e.heartsPos = [ep.x, e.boss ? ART.BRUTE_H + 0.9 : e.type === 'knight' ? KNIGHT_TOP + 0.5 : e.type === 'bishop' ? BISHOP_TOP + 0.4 : e.type === 'rook' ? ROOK_TOP + 0.45 : e.type === 'queen' ? QUEEN_TOP + 0.4 : e.type === 'king' ? KING_TOP + 0.3 : isNap(e.type) ? NAPO.NAPO_TOP[e.type] + 0.35 : 1.85, ep.z]; }
        for (let k = 0; k < Math.max(n, maxHpOf(e.type) + (e.steel ? STEEL.hp : 0)); k++) {   // (a knight without a rider has fewer than its slot holds)
          const full = `e${e.i}heart${k}`, empty = full + 'x';
          if (k >= n || !show || !e.heartsPos) { rig.set(full, ...HIDDEN); rig.set(empty, ...HIDDEN); continue; }
          const per = n > HEART_ROW + 1 ? HEART_ROW : n, row = Math.floor(k / per), rows = Math.ceil(n / per), inRow = Math.min(per, n - row * per);
          const d = (k % per - (inRow - 1) / 2) * (HEART_W + HEART_GAP), c = e.heartsPos;   // the first hearts on top
          const at = [c[0] + CAM_RIGHT[0] * d, c[1] + (rows - 1 - row) * (HEART_W + HEART_GAP), c[2] + CAM_RIGHT[2] * d];
          let sc = 1, isFull = k < e.hp;
          if (k === e.heartsLost) {   // the one just lost: pops, turns empty at the peak, settles with a slight undershoot
            if (u < 0.08) { sc = 1 + 0.5 * easeOut(u / 0.08); isFull = true; }
            else if (u < 0.33) { const f = (u - 0.08) / 0.25; sc = 1.5 - 0.55 * ease(Math.min(1, f / 0.8)) + 0.05 * Math.max(0, (f - 0.8) / 0.2); }
          }
          rig.set(isFull ? full : empty, uniform(sc), HEART_REST(e.i, k, !isFull), at);
          rig.set(isFull ? empty : full, ...HIDDEN);
        }
      }
      const sh = 1 - 0.45 * Math.min(1, p.y / 0.8);
      rig.set('shadow', [sh, 0, 0, 0, 1, 0, 0, 0, sh], [0, 0, 0], [p.x, 0, p.z]);
      if (SEALS) drawSeals(p.now, rig);
      for (const e of enemies) {
        if (e.type === 'king') drawKing(e, p.now, rig);
        const body = `e${e.i}`, cut = `e${e.i}cut`, shadow = `e${e.i}sh`, sword = `e${e.i}sword`, marks = `e${e.i}dz`, orbs = `e${e.i}stun`;
        const stunned = p.now < (e.stunUntil ?? 0) && e.mode !== 'off' && e.mode !== 'dying';
        // Danger marks follow the enemy across the board, once it has landed and until it dies; a knight's 8 squares
        // light up in its tell, and the rider's (on the side it strikes) in its thrust
        if (e.type === 'bishop') drawBishopFx(e, p.now, rig);
        else if (isNap(e.type)) { drawPath(e, !stunned && ['rangerTell', 'dart', 'swing', 'level'].includes(e.mode) && !(e.mode === 'swing' && e.blocked), NAP_PIPS[e.type], rig); drawNapFx(e, p.now, rig); }
        else if (e.type === 'queen') { drawQueenPips(e, p.now, rig); drawQueenArc(e, p.now, rig); }
        else if (e.type === 'rook') {
          drawPath(e, e.mode === 'slide' || e.mode === 'slideTell', ROOK_MAX, rig);
          if (LIVE.includes(e.mode)) {   // the oil in its top simmers, and boils up as it erupts
            const er = p.now - (e.eruptAt ?? -9), up = er >= 0 && er < ROOK_ERUPT ? 1.6 * Math.sin(Math.PI * er / ROOK_ERUPT) : 0, s = 1 + 0.05 * Math.sin(p.now * 7);
            const ep = enemyPose(e, p.now), sl = rookSlosh(e, p.now), tip = sl.tip, at = [0, BOSS.ROOK.pool + 0.2 * Math.sin(Math.abs(tip)), 0];   // (it rises as it heaps up, so its low side stays above the turret's floor)
            rig.set(`e${e.i}oil`, K.M.mul(K.M.mul(ep.A, K.M.rot([sl.d[1], 0, -sl.d[0]], tip)), [s, 0, 0, 0, 1 + 0.12 * Math.sin(p.now * 5) + up, 0, 0, 0, s]), add(EREST(e.i), [0, BOSS.ROOK.pool, 0]), add([ep.x, ep.y, ep.z], mv(ep.A, at)));
          } else rig.set(`e${e.i}oil`, ...HIDDEN);
          drawRookSpill(e, p.now, rig);
        }
        else {
          const on = DANGER_MARKS && !stunned && (e.type === 'king' ? e.mode === 'fistTell' || e.mode === 'fist' : e.type === 'knight' ? e.mode === 'ktell' : ['idle', 'hop', 'swing', 'draw', 'aim', 'tell', 'recover'].includes(e.mode));
          let [mx, mz] = toRender(e.sq);
          if (e.mode === 'hop') { const k = hopPose(Math.min(1, (p.now - e.t0) / hopLength(e))).along * SQ, mv = e.mv ?? e.dir; mx += mv[0] * k; mz += mv[1] * k; }
          const A = rotY(phiOf(e.dir)), riderOn = DANGER_MARKS && !stunned && e.mode === 'swing' && !e.blocked && e.mounted;
          for (const [set, offs] of markSets(e.type)) {
            const show = set === '' ? on : riderOn && e.side === (set === 'r' ? 1 : -1);
            offs.forEach(([lx, lz], k) => {
              const ok = show && pipSquare(e.sq[0] - lz * e.dir[0] - lx * e.dir[1], e.sq[1] - lz * e.dir[1] + lx * e.dir[0]);
              rig.set(`${marks}${set}${k}`, ...(ok ? [A, EREST(e.i), [mx, 0, mz]] : HIDDEN));
            });
          }
        }
        if (stunned) {
          const [ox, oz] = toRender(e.sq), bob = 0.04 * Math.sin(p.now * 9);
          rig.set(orbs, rotY(p.now * 5), STUN_BAKE(e.i), [ox, bob, oz]);
        } else rig.set(orbs, ...HIDDEN);
        const archer = e.type === 'archer', armed = hasWeapon(e.type), swordAt = add(EREST(e.i), archer ? BOW_GRIP : HANDOF(e));
        // the bow's string: each half turns about its limb tip so the nock comes back by up to BOW.draw
        const pull = archer && e.mode === 'draw' ? ease(Math.min(1, (p.now - e.t0) / (ARCHER_DRAW * tellK(e)))) : 0;
        const strings = () => { if (archer) for (const [half, tip] of [['StrTop', ART.BOW.tipTop], ['StrBot', ART.BOW.tipBot]]) {
          const vy = ART.BOW.nock[1] - tip[1], vz = ART.BOW.nock[2] - tip[2];
          const turn = Math.atan2(vz + ART.BOW.draw * pull, vy) - Math.atan2(vz, vy), at = add(swordAt, tip);
          rig.child(sword + half, body, K.M.rot([1, 0, 0], turn), at, at);
        } };
        if (e.restore) {   // put a sliced enemy back together for its next life
          if (e.cut?.split) rig.assign(body, e.rows);
          restoreChunks(e);
          e.cut = null; e.restore = false;
        }
        if (e.mode === 'off' || e.mode === 'seal') {
          if (e.dirty) { for (const n of [body, cut, shadow, ...(armed ? [sword] : []), ...(archer ? [sword + 'StrTop', sword + 'StrBot'] : []), ...(e.type === 'knight' ? [body + 'spearR', body + 'spearL'] : e.type === 'bishop' ? [body + 'prop'] : e.type === 'quartermaster' ? [body + 'gun'] : [])]) rig.set(n, ...HIDDEN); e.dirty = false; }
          continue;
        }
        if (e.mode === 'dying') {
          const d = dyingPoses(e.cut, p.now - e.t0, EREST(e.i), false);
          rig.set(body, d.baseA, d.rest, d.basePos);
          rig.set(cut, d.topA, d.hinge, d.topP);
          if (e.type === 'knight') { if (!e.mounted) { if (!riderOff(e, p.now, rig)) rig.set(sword, ...HIDDEN); } else rig.child(sword, body, I3, swordAt, swordAt); rig.set(body + 'spearR', ...HIDDEN); rig.set(body + 'spearL', ...HIDDEN); }
          else if (armed) { rig.child(sword, body, I3, swordAt, swordAt); strings(); }
          if (e.type === 'bishop') { const g = add(EREST(e.i), BISHOP.STAFF.at); rig.child(body + 'prop', body, I3, g, g); }
          if (e.type === 'quartermaster') { const g = add(EREST(e.i), NAPO.NAPO_GRIP.pistol); rig.child(body + 'gun', body, K.M.rot([1, 0, 0], NAP_GUN_REST), g, g); }
          rig.set(shadow, uniform(Math.max(0.001, 0.9 * d.shrink)), d.rest, d.basePos);
          continue;
        }
        const ep = enemyPose(e, p.now);
        facingLight.face(e, ep.A);
        rig.set(body, ep.A, EREST(e.i), [ep.x, ep.y, ep.z]);
        if (e.type === 'bishop') { const g = add(EREST(e.i), BISHOP.STAFF.at); rig.child(body + 'prop', body, ep.prop.A, g, add(g, [0, ep.prop.up, 0])); }
        if (e.type === 'knight') {   // the rider sits still on its saddle; its spear turns about the grip on the side it holds it
          if (!e.mounted) { if (!riderOff(e, p.now, rig)) rig.set(sword, ...HIDDEN); } else rig.child(sword, body, I3, swordAt, swordAt);
          for (const sd of [1, -1]) {
            const g = add(EREST(e.i), RIDER_GRIP(sd)), part = `${body}spear${sd > 0 ? 'R' : 'L'}`;
            if (e.mounted && (ep.side ?? 1) === sd) rig.child(part, body, K.M.mul(ep.spearA, uniform(SPEAR_REACH / SPEAR_ART_REACH)), g, g); else rig.set(part, ...HIDDEN);
          }
        } else if (archer) { rig.child(sword, body, I3, swordAt, swordAt); strings(); }   // the bow stays in its hand
        else if (armed) rig.child(sword, body, NAP_BIG[e.type] ? K.M.mul(ep.swordA, uniform(NAP_BIG[e.type])) : ep.swordA, swordAt, add(EREST(e.i), ep.grip));   // child positions are in the parent's bake frame
        if (e.type === 'quartermaster') { const g = NAPO.NAPO_GRIP.pistol, up = [-0.14, ARROW_Y - 0.07, -0.4]; rig.child(body + 'gun', body, K.M.mul(K.M.rot([1, 0, 0], NAP_GUN_REST * (1 - ep.gun)), uniform(1.25)), add(EREST(e.i), g), add(EREST(e.i), g.map((v, i) => v + (up[i] - v) * ep.gun))); }
        if (isNap(e.type) && (e.mode === 'drop' || e.mode === 'cloaked')) for (const n of [body, ...(armed ? [sword] : []), ...(e.type === 'quartermaster' ? [body + 'gun'] : [])]) rig.set(n, ...HIDDEN);   // only the cloak shows
        rig.set(cut, ...HIDDEN);
        const s = e.type === 'checker' ? 0.85 * (1 - 0.6 * Math.min(1, (ep.y - CHECKER_FLOAT + CHECKER_BOB[0]) / 1.2))   // a floating checker's shadow: smaller, tighter as it rises
          : 1 - 0.6 * Math.min(1, ep.y / 2);
        rig.set(shadow, [s, 0, 0, 0, 1, 0, 0, 0, s], EREST(e.i), [ep.x, 0, ep.z]);
      }
      // The level's boxes on their squares (a broken one's splats have burst away from its part); the rest parked
      for (let k = 0; k < BOXES_MAX; k++) {
        const b = state.boxes[k];
        if (b && state.phase !== 'menu') { const [bx, bz] = toRender(b.sq); rig.set(`box${k}`, I3, BOX_REST(k), [bx, 0, bz]); }
        else rig.set(`box${k}`, ...HIDDEN);
      }
      // Spikes on the beat: sunk flush (and left out of the draw) while down, peeking and jittering in the tell
      for (let k = 0; k < SPIKES_MAX; k++) {
        const s = LV.spikes[k], st = s && state.phase !== 'menu' && spikeState(s.group, p.now);
        const peek = st && st.shimmer ? 0.1 + 0.03 * Math.sin(p.now * 55 + k) : 0, lift = st ? Math.max(st.lift, peek / ART.SPIKE.h) : 0;
        if (!st || lift <= 0) { rig.set(`spike${k}`, ...HIDDEN); continue; }
        const [sx, sz] = toRender(s.sq);
        rig.set(`spike${k}`, I3, SPIKE_REST(k), [sx, -ART.SPIKE.h * (1 - lift), sz]);
      }
      // Arrows in flight, in the look they have now; the rest parked
      const flying = new Map(arrows.filter(a => !a.bolt && !a.bullet).map(a => [a.k, a])), bolts = new Map(arrows.filter(a => a.bolt).map(a => [a.k, a]));
      // a bishop about to fire gathers its embers, growing: one for each shot of a spread, or one at the head of the levelled staff
      const burn = K.M.mul(K.M.rot([0, 0, 1], p.now * 9), uniform(1 + 0.12 * Math.sin(p.now * 47))), gather = [];
      for (const e of enemies) if (e.type === 'bishop' && e.mode === 'boltTell') {
        const w = Math.min(1, (p.now - e.t0) / (BISHOP_BOLT_TELL * tellK(e)));
        for (const d of e.shot.dirs ?? [e.aim]) { const c = e.shot.kind === 1 ? 0.72 : 0.85, k = e.shot.kind === 1 ? 0.9 * Math.max(0, w - 0.55) / 0.45 : 0.15 + 0.55 * ease(w);   // (a spread's are held a little further out and smaller than they start, so the three show apart)
          if (k > 0.02) gather.push({ d, k, at: [e.sq[0] + c * d[0], e.sq[1] + c * d[1]] }); }
      }
      for (let k = 0; k < BOLT_SLOTS; k++) { const a = bolts.get(k), g = !a && gather.shift(); for (const r of [false, true]) {
        const part = shotPart(k, r), rest = SHOT_REST(k, r);
        if (a && a.reflected === r) { const [ax, az] = toRender([a.sq[0] + a.dir[0] * a.speed * (p.now - a.at), a.sq[1] + a.dir[1] * a.speed * (p.now - a.at)]); rig.set(part, K.M.mul(rotY(phiOf(a.dir)), burn), rest, [ax, ARROW_Y, az]); }
        else if (g && !r) { const [ax, az] = toRender(g.at); rig.set(part, K.M.mul(K.M.mul(rotY(phiOf(g.d)), burn), uniform(g.k)), rest, [ax, ARROW_Y, az]); }
        else rig.set(part, ...HIDDEN);
      } }
      if (BOMB_SLOTS) drawBombs(p.now, rig);
      if (BULLET_SLOTS) { const shots = new Map(arrows.filter(a => a.bullet).map(a => [a.k, a]));
        for (let k = 0; k < BULLET_SLOTS; k++) { const a = shots.get(k); if (!a) { rig.set(`bullet${k}`, ...HIDDEN); continue; }
          const [ax, az] = toRender([a.sq[0] + a.dir[0] * a.speed * (p.now - a.at), a.sq[1] + a.dir[1] * a.speed * (p.now - a.at)]); rig.set(`bullet${k}`, K.M.mul(rotY(phiOf(a.dir)), uniform(1.5)), BULLET_REST(k), [ax, ARROW_Y, az]); } }
      for (let k = 0; k < ARROW_SLOTS; k++) {
        const a = flying.get(k);
        for (const r of [false, true]) {
          if (a && a.reflected === r) {
            const [ax, az] = toRender([a.sq[0] + a.dir[0] * a.speed * (p.now - a.at), a.sq[1] + a.dir[1] * a.speed * (p.now - a.at)]);
            rig.set(`arrow${k}${r ? 'r' : ''}`, rotY(phiOf(a.dir)), ARROW_REST(k, r), [ax, ARROW_Y, az]);
          } else rig.set(`arrow${k}${r ? 'r' : ''}`, ...HIDDEN);
        }
      }
      // Hot oil: a dark pool on each square, with flames on it while it burns; it spreads as it lands and sinks away at the end
      const pools = new Map(state.oil.map(o => [o.k, o])), lobs = new Map(state.lobs.map(l => [l.k, l]));
      for (let k = 0; k < OIL_SLOTS; k++) {
        const o = pools.get(k), u = o ? oilAge(o, p.now) : 0;
        if (!o || u < 0) { rig.set(`oil${k}`, ...HIDDEN); rig.set(`oilf${k}`, ...HIDDEN); continue; }
        const [ox, oz] = toRender(o.sq), grow = 0.3 + 0.7 * easeOut(Math.min(1, u / 0.15)), left = (OIL_BURN + OIL_SLICK + OIL_FADE - u) / OIL_FADE, s = Math.max(0.01, grow * ease(Math.max(0, Math.min(1, left))));
        rig.set(`oil${k}`, [s, 0, 0, 0, 1, 0, 0, 0, s], OIL_REST(k), [ox, 0, oz]);
        const f = Math.min(1, (OIL_BURN - u) / 0.25);   // the flames die down over the last quarter second
        if (f <= 0) rig.set(`oilf${k}`, ...HIDDEN);
        else rig.set(`oilf${k}`, [grow, 0, 0, 0, Math.max(0.02, f * grow * (1 + 0.22 * Math.sin(p.now * 11 + k * 1.7) + 0.1 * Math.sin(p.now * 23 + k))), 0, 0, 0, grow], FLAME_REST(k), [ox, 0, oz]);
      }
      for (let k = 0; k < LOB_SLOTS; k++) {
        const l = lobs.get(k);
        if (!l) { rig.set(`lob${k}`, ...HIDDEN); continue; }
        const f = Math.max(0, Math.min(1, (p.now - l.t0) / OIL_LOB)), [ax, az] = toRender(l.from), [bx, bz] = toRender(l.to);
        rig.set(`lob${k}`, uniform(1 + 0.15 * Math.sin(p.now * 30 + k)), LOB_REST(k), [ax + (bx - ax) * f, ROOK_TOP * (1 - f) + OIL_LOB_H * 4 * f * (1 - f) * 0.6, az + (bz - az) * f]);
      }
      // The goal: a slow breath on the tile; the fire flickers until the kill count is met, then shrinks away
      const [gx, gz] = toRender(LV.goal.sq), inMenu = state.phase === 'menu';
      if (inMenu || LV.sandbox) rig.set('goal', ...HIDDEN);
      else rig.set('goal', uniform(1 + 0.02 * Math.sin(p.now * 2.4)), GOAL_REST, [gx, 0, gz]);
      const lit = goalLit() && !inMenu;
      if (lit) state.fireOut = null; else state.fireOut ??= p.now;
      const fade = LV.sandbox ? 0 : lit ? 1 : Math.max(0, 1 - (p.now - state.fireOut) / 0.5);
      for (let k = 0; k < ART.FIRE.tongues; k++) {
        if (fade <= 0) { rig.set(`fire${k}`, ...HIDDEN); continue; }
        const sy = (0.95 + 0.25 * Math.sin(p.now * (9 + k % 3) + k * 2.1)) * fade, sx = Math.max(0.001, fade);
        rig.set(`fire${k}`, [sx, 0, 0, 0, Math.max(0.001, sy), 0, 0, 0, sx], GOAL_REST, [gx, 0, gz]);
      }
      const left = inMenu ? 0 : Math.max(0, LV.goal.kills - state.taken);
      for (let n = 1; n <= KILLS_MAX; n++) {
        if (n === left) rig.set(`count${n}`, I3, COUNTER_REST(n), [gx + 1.1, 1.4 + 0.05 * Math.sin(p.now * 2), gz + 0.2]);
        else rig.set(`count${n}`, ...HIDDEN);
      }
      rig.apply();
    }
  });
  // Live lighting: every frame the pawn and sword splats are re-shaded from their turned normals
  // against the fixed sun, stepping along their own palette ramps (the baked shading is the rest pose).
  // It must be told to look again every frame (live): with no lamps and no shadow proxies it otherwise shades once and
  // never again, so the player kept its first frame's shading and turned with it like a baked model (Jordan, 2026-11-29)
  // It looks again only at the rig's movers, which would be every rigged splat (~6.6 ms a frame in the cloud), so it gets
  // a view of the stage whose rig shows only the player's parts as rigged: about 6k splats.
  if (LIVE_LIGHT) {
    const enemyParts = ENEMY_LIVE_LIGHT ? enemies.flatMap(e => [`e${e.i}`, `e${e.i}cut`, `e${e.i}sword`, `e${e.i}swordStrTop`, `e${e.i}swordStrBot`]) : [];
    const lit = ['pawn', 'pawncut', 'sword', 'shield', ...enemyParts].filter(n => rig.has(n));
    const own = new Set(lit.map(n => rig.part(n)));
    const mask = new rig.bid.constructor(rig.bid.length);
    for (let i = 0; i < N; i++) if (own.has(rig.bid[i])) mask[i] = rig.bid[i];
    state.sunMask = (ids) => { for (const i of ids) mask[i] = own.has(rig.bid[i]) ? rig.bid[i] : 0; };
    const playerRig = new Proxy(rig, { get(o, k) { if (k === 'bid') return mask; const v = o[k]; return typeof v === 'function' ? v.bind(o) : v; } });
    const view = Object.create(stage, { rig: { value: playerRig } });
    const sunLight = K.light.system(view, capture, [], { sun: { ...sun, parts: lit } });
    sunLight.live = true; stage.add(sunLight); window.__sunLight = sunLight;
  }
  // Enemies are lit for four facings, baked once: they only ever face along the board's four directions, so when one
  // turns, its splats repaint from the table for its new facing (the swing's tilt and a death fall keep that shade).
  // The tables come from a throwaway sun system run over the enemies at each quarter turn, then read back.
  const facingLight = ENEMY_LIVE_LIGHT ? { face() {} } : (() => {
    // rig.has, never rig.part, to look a part up: rig.part makes a missing part, and a part made after the rig is bound
    // makes the next rig.assign (a cut) swap in a new rig.M that the card's bones never see (every piece froze on screen)
    const has = n => rig.has(n) && rig.list[rig.part(n)];
    const owner = new Int16Array(N), rowsOf = enemies.map(() => []);
    for (const e of enemies) for (const n of [`e${e.i}`, `e${e.i}sword`, `e${e.i}swordStrTop`, `e${e.i}swordStrBot`, `e${e.i}cloak`, `e${e.i}gun`]) {
      if (has(n)) for (const i of rig.list[rig.part(n)]) { owner[i] = e.i + 1; rowsOf[e.i].push(i); }
    }
    const turns = [0, 1, 2, 3].map(k => rotY(k * Math.PI / 2));
    // (the sun goes in as o.sun: passed flat, as it was until 2026-11-29, the probe had no sun, so all four tables came
    // out the same rest shading and an enemy's light turned with it)
    const probe = K.light.system(stage, capture, [], { sun: { ...sun, parts: enemies.flatMap(e => [`e${e.i}`, `e${e.i}sword`, `e${e.i}cloak`, `e${e.i}gun`]).filter(has) } });
    const tables = turns.map(A => {
      for (const e of enemies) {
        rig.set(`e${e.i}`, A, EREST(e.i), EREST(e.i));
        for (const n of [`e${e.i}sword`, `e${e.i}swordStrTop`, `e${e.i}swordStrBot`, `e${e.i}cloak`, `e${e.i}gun`]) if (has(n)) rig.child(n, `e${e.i}`, I3, EREST(e.i), EREST(e.i));
      }
      rig.apply();
      probe.touch(); probe.update(0);
      const t = new Uint32Array(N), c = [0, 0, 0, 1];
      for (const list of rowsOf) for (const i of list) {
        const v = stage.base[i * 16 + 7];
        c[0] = (v % 256) / 255; c[1] = (Math.floor(v / 256) % 256) / 255; c[2] = Math.floor(v / 65536) / 255;
        probe.paint(i, c, stage);
        t[i] = Math.round(c[0] * 255) + Math.round(c[1] * 255) * 256 + Math.round(c[2] * 255) * 65536;
      }
      return t;
    });
    const facing = new Int8Array(ENEMIES).fill(0);
    const sys = stage.add({ paint(i, c) {
      const e = owner[i];
      if (!e) return;
      const v = tables[facing[e - 1]][i];
      c[0] = (v % 256) / 255; c[1] = (Math.floor(v / 256) % 256) / 255; c[2] = Math.floor(v / 65536) / 255;
    } });
    for (const list of rowsOf) stage.repaintAll(list);
    // the facing nearest the enemy's turn now (its matrix compared with each quarter turn)
    sys.face = (e, A) => {
      let best = 0, bestDot = -Infinity;
      for (let k = 0; k < 4; k++) { let d = 0; for (let j = 0; j < 9; j++) d += A[j] * turns[k][j]; if (d > bestDot) { bestDot = d; best = k; } }
      if (best !== facing[e.i]) { facing[e.i] = best; stage.repaintAll(rowsOf[e.i]); }
    };
    return sys;
  })();

  const renderer = createRenderer(canvas, { toolkit: { KIT, PixelLook } });
  // The frame pass (halo-pass.js): the still board renders once into a picture of ours, the pieces render live each
  // frame without it, and the pass merges the two by depth, and draws
  // the screen-space halo round the pieces (outline style D; ?halo=0 leaves it out). Which pixels are pieces comes from
  // the renderer's ownership pass (the splat that won each pixel), looked up in isChar.
  const pass = createHaloPass(canvas.getContext('webgl2'), HALO_STYLE ? { inner: HALO_STYLE[0], outer: HALO_STYLE[1] } : {});
  let passWarned = false;
  {
    const isChar = new Uint8Array(N);
    const names = ['pawn', 'pawncut', 'sword', 'shield'];
    for (const e of enemies) names.push(`e${e.i}`, `e${e.i}cut`, `e${e.i}sword`, `e${e.i}swordStrTop`, `e${e.i}swordStrBot`, `e${e.i}spearR`, `e${e.i}spearL`, `e${e.i}prop`, `e${e.i}cloak`, `e${e.i}gun`, `e${e.i}scraps`, `e${e.i}eyes`, ...[0, 1].flatMap(h => [`e${e.i}hand${h}`, `e${e.i}fist${h}`]));
    for (let k = 0; k < BOLT_SLOTS; k++) names.push(shotPart(k, false), shotPart(k, true));
    for (let k = 0; k < BOMB_SLOTS; k++) names.push(`bomb${k}`, `bomb${k}Fuse`);
    for (let k = 0; k < BULLET_SLOTS; k++) names.push(`bullet${k}`);
    for (let k = 0; k < ARROW_SLOTS; k++) names.push(`arrow${k}`, `arrow${k}r`);
    for (const n of names) { if (!rig.has(n)) continue; const id = rig.part(n); if (rig.list[id]) for (const i of rig.list[id]) isChar[i] = n.startsWith('arrow') || n.startsWith('bolt') || n.startsWith('bullet') || n.startsWith('bomb') ? 1 : 2; }   // 2: shown through walls as a 50% checker: the player's and every enemy's (Jordan, 2026-11-30)
    pass.setPieces(isChar);
  }
  // The board picture: rebuilt when the level, the zoom or the art grid's size changes (while the zoom eases, the
  // board renders live instead). It covers every view the camera can reach: the camera follows the pawn over the
  // board, so its target stays within the squares' extent.
  const allSkip = new Uint8Array(N).fill(1);
  // The canvas is the art grid plus a one-pixel margin all round, stretched so the margin sits just off screen; it
  // then slides by the fraction of an art pixel (fx right, fy up, each within ±0.5) that the snapped camera left out.
  let slid = '';
  function slideCanvas(art, fx, fy) {
    const sx = innerWidth / art.width, sy = innerHeight / art.height;
    const size = `${art.width}|${art.height}|${innerWidth}|${innerHeight}`;
    if (slid !== size) {
      slid = size;
      Object.assign(canvas.style, { left: -sx + 'px', top: -sy + 'px', width: innerWidth + 2 * sx + 'px', height: innerHeight + 2 * sy + 'px' });
    }
    canvas.style.transform = `translate(${(-fx * sx).toFixed(2)}px, ${(fy * sy).toFixed(2)}px)`;
  }
  // Board pictures, one per zoom the camera settles on (each zoom step included), kept for the level: key -> { base:
  // [r, u] of the first tile's target, tb }. The pictures themselves live in the frame pass, by the same key.
  const pics = new Map();
  let picLevel = null;
  // The view at a zoom: the art grid (plus its one-pixel margin), one art pixel in world units, and the picture's key
  function viewAt(zoom) {
    const art = artSize(zoom), px = 2 * viewHalfHeight(art.width, art.height) * zoom / art.height;
    const width = art.width + 2, height = art.height + 2;
    return { zoom, art, px, width, height, key: `${LV.name}|${width}|${height}|${px}` };
  }
  // The fixed camera's axes, and `along`, a point's place along them
  const cy = Math.cos(CAM.yaw), sy = Math.sin(CAM.yaw), cp = Math.cos(CAM.pitch), sp = Math.sin(CAM.pitch);
  const back = [sy * cp, sp, cy * cp], right = [cy, 0, -sy];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const along = v => [v[0] * right[0] + v[1] * right[1] + v[2] * right[2], v[0] * up[0] + v[1] * up[1] + v[2] * up[2], v[0] * back[0] + v[1] * back[1] + v[2] * back[2]];
  // the target's place along the view axis doesn't change an orthographic picture; fixing it (as the board picture
  // does) keeps depth meaning the same in both: the arena's centre, so it all sits inside the depth range
  const arenaBack = () => along([(LV.w - 1) * SQ / 2, 0, (LV.h - 1) * SQ / 2])[2];
  // the orthographic view's half-height is dist × tan(fov / 2), with ink-studio's default 38° field of view
  const cameraAt = (v, target) => ({ target, dist: v.px * v.height / 2 / ORTHO_TAN, yaw: CAM.yaw, pitch: CAM.pitch, projection: 'orthographic' });
  // The zoom between a and b at step k of ZOOM_STEPS (evenly in scale), exact at both ends so the keys match
  const zoomStep = (a, b, k) => k <= 0 ? a : k >= ZOOM_STEPS ? b : a * Math.pow(b / a, k / ZOOM_STEPS);
  function bakeSteps(a, b, rows, now) {
    for (let k = 0; k <= ZOOM_STEPS; k++) { const v = viewAt(zoomStep(a, b, k)); if (!pics.has(v.key)) bakeBoardPicture(v, rows, now); }
  }
  function bakeBoardPicture(v, rows, now) {
    const { key, width, height, px } = v;
    let rmin = Infinity, rmax = -Infinity, umin = Infinity, umax = -Infinity;
    for (const [i, j] of LV.cells) {
      const [r, u] = along([i * SQ, 0.6, j * SQ]);
      rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); umin = Math.min(umin, u); umax = Math.max(umax, u);
    }
    const br = Math.floor(rmin / px) * px, bu = Math.floor(umin / px) * px, tb = arenaBack();
    const nx = Math.ceil((rmax - br) / (width * px)) + 1, ny = Math.ceil((umax - bu) / (height * px)) + 1;
    if (pics.size >= 16) { pics.clear(); pass.dropBoards(); }   // wheel zooms pile up pictures: start over
    pass.boardSize(nx * width, ny * height, key);
    const skip = world.sortSkip, lights = world.areaLights;
    world.sortSkip = allSkip; world.areaLights = [];   // the board alone
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const r = br + x * width * px, u = bu + y * height * px;
      const target = [0, 1, 2].map(k => right[k] * r + up[k] * u + back[k] * tb);
      renderer.render(world, { width, height, time: now, instances: board, changedRows: rows,
        camera: cameraAt(v, target), target: pass.tileTarget(width, height), [graphOwner]: pass.tileHook(x * width, y * height) });
      pass.placeTile(x * width, y * height);
    }
    world.sortSkip = skip; world.areaLights = lights;
    pics.set(key, { base: [br, bu], tb });
  }
  status.hidden = true;
  document.getElementById('loading').hidden = true;
  console.log('baked in', Math.round(performance.now() - t0), 'ms;', world.count, 'splats in the world,', light.count + dark.count, 'per square pair; live light', LIVE_LIGHT);

  // Rows of the world that changed this frame and must go up to the card: with GPU bones, only what the live lighting
  // re-shades and what a cut retags (the stage marks those in stage.rows); without, everything
  const allRows = Array.from({ length: Math.ceil(world.count / 512) }, (_, i) => i);
  const changedRows = () => {
    if (!GPU_BONES) return allRows;
    const rows = stage.rows;
    for (let r = 0; r < rows.length; r++) if (rows[r]) { changed.add(r); rows[r] = 0; }
    const out = [...changed].sort((a, b) => a - b); changed.clear();
    return out;
  };
  // ?level=N opens that level (its intro card first, unless ?intro=0); otherwise the level select
  if (BOOT !== null) loadLevel(BOOT, TIER); else openMenu();   // after a level change's reload: straight into that level
  // No lights beyond the sun: the warm desk lamp that followed the camera was removed (Jordan, 2026-11-30: it added
  // little for about half the render time). Discuss any dynamic lighting with Jordan first: it is likely expensive.
  world.areaLights = [];
  // Sandbox debug: the contact shapes drawn as outlines over the frame. Blades and the hammer as their contact
  // segments (red: an enemy's, white: yours; thick while live), the shield's ellipse (cyan, solid while parrying), and
  // each body as rings round its contact shape (pawns and the brute are turned shapes, so rings show them well).
  const overlay = Object.assign(document.createElement('canvas'), { className: 'hit-shapes' });
  overlay.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  overlay.hidden = true; document.body.appendChild(overlay);
  const ring = new Map();   // sdf -> [[height, radius]] of its outline
  const profile = sdf => {
    if (ring.has(sdf)) return ring.get(sdf);
    const rows = [];
    for (let h = 0.02; h < 2.4; h += 0.12) {
      if (sdf([0, h, 0]) >= 0) continue;
      let a = 0, b = 1.5;
      for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (sdf([m, h, 0]) < 0) a = m; else b = m; }
      rows.push([h, a]);
    }
    ring.set(sdf, rows);
    return rows;
  };
  // The combo mark over the player's head: a screen-space SVG, snapped to whole art pixels; a new chained move restarts
  // its pop (CSS .combo-mark in index.html), a higher tier replacing the lower one in place
  const comboEl = Object.assign(document.createElement('div'), { className: 'combo-mark' });
  document.body.append(comboEl);
  let comboAt = null, comboP = 0;
  function drawCombo(v) {
    const c = state.combo, P = innerHeight / v.art.height;   // screen px per art pixel
    if (state.dead) { comboEl.hidden = true; return; }
    if (!c?.n) { comboAt = c?.at ?? comboAt; if (comboEl.hidden) return; }   // chain over: a showing mark plays out
    else if (c.at !== comboAt || P !== comboP) {
      if (c.at !== comboAt) { comboEl.classList.remove('pop'); void comboEl.offsetWidth; comboEl.classList.add('pop'); }
      comboAt = c.at; comboP = P; const m = markSVG(c.n, P); comboEl.innerHTML = m.svg; comboEl.w = m.w; comboEl.h = m.h; comboEl.hidden = false;
      comboEl.style.setProperty('--ap', P + 'px');
    }
    if (!v.p) return;
    const sx = innerWidth / v.art.width, sy = innerHeight / v.art.height;
    const [r, u] = along([v.p.x, v.p.y + 1.6, v.p.z]);   // just over the head top (~1.54)
    const x = -sx + (v.width / 2 + (r - v.sr) / v.px) * sx, y = -sy + (v.height / 2 - (u - v.su) / v.px) * sy;
    const left = Math.round((x - comboEl.w / 2) / P) * P, top = Math.round((y - comboEl.h - 4) / P) * P;
    comboEl.style.left = left + 'px'; comboEl.style.top = top + 'px';
  }
  function drawHitShapes(v) {
    overlay.hidden = !v;
    if (!v) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
    const g = overlay.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    const sx = innerWidth / v.art.width, sy = innerHeight / v.art.height;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scr = w => { const [r, u] = along(w); return [-sx + (v.width / 2 + (r - v.sr) / v.px) * sx, -sy + (v.height / 2 - (u - v.su) / v.px) * sy]; };
    const line = (pts, color, width, close = false) => {
      g.beginPath(); pts.forEach((q, i) => { const [x, y] = scr(q); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      if (close) g.closePath();
      g.strokeStyle = color; g.lineWidth = width; g.stroke();
    };
    const world = (p, q) => add([p.x, p.y, p.z], mv(p.A, q));
    const body = (p, sdf, color) => {
      for (const [h, r] of profile(sdf).filter((_, k, a) => k % 3 === 0 || k === a.length - 1))
        line(Array.from({ length: 20 }, (_, k) => world(p, [r * Math.cos(k * Math.PI / 10), h, r * Math.sin(k * Math.PI / 10)])), color, 1, true);
    };
    const blade = (p, [t0, t1], color, live) => line([bladePoint(p, t0), bladePoint(p, t1)], color, live ? 3 : 1);
    const p = v.p;
    if (p && !state.dead) {
      body(p, pawnSDF, '#fff8');
      blade(p, BLADE, '#fff', p.slashing);
      const [rx, ry] = SHIELD_R;
      line(Array.from({ length: 24 }, (_, k) => world(p, add(p.shieldAt, mv(p.shieldA, [rx * Math.cos(k * Math.PI / 12), ry * Math.sin(k * Math.PI / 12), 0])))),
        '#5ef', p.parrying ? 3 : 1, true);
    }
    for (const e of enemies) {
      if (!LIVE.includes(e.mode)) continue;
      const ep = enemyPose(e, v.now);
      body(ep, ep.sdf, '#f668');
      if (e.type !== 'archer') blade(ep, e.boss ? HAMMER : BLADE, '#f44', ep.slashing);
    }
  }
  let perf = PERF ? createPerf() : null;
  let last = performance.now(), prev = null;
  // The game clock: real time scaled by the sandbox's master speed, held by its pause and a hit-stop
  let gameT = 0, holdUntil = 0;
  // Camera shake: ink-studio's camera impulses, sampled here and added to the camera target before it snaps to the
  // art grid, so the board picture and the live pieces shake together (the impulses' rotation is not used)
  const shakes = cameraImpulses.create({ maxImpulses: 64 });
  const SHAKE = { kill: 0.09, parry: 0.16, clang: 0.06, hurt: 0.12, pulse: 0.2, boom: 0.14 };   // a parry's shake sells its hit-stop (Jordan: 0.06 went unnoticed)   // world units at strength 1 (an art pixel is about 0.04)
  const feel = () => SANDBOX_ON ? tune : { hitstop: HITSTOP_DEFAULT, shake: SHAKE_DEFAULT };
  juice = kind => {
    if (kind === 'hurt') { state.fxShell = fxClock(); hudFx('hurt'); if (state.combo) state.combo.n = 0; }   // a hit breaks the chain
    const f = feel();
    if (f.hitstop > 0 && kind === 'parry') holdUntil = Math.max(holdUntil, performance.now() + f.hitstop);   // parries only (Jordan)
    if (f.shake > 0) {
      const t = performance.now() / 1000, a = Math.random() * 2 * Math.PI, m = SHAKE[kind] * f.shake;
      shakes.prune(Math.max(0, t - 1));
      shakes.impulse({ time: t, profile: 'spring', space: 'camera', duration: 0.35, frequency: 14, damping: 11,
        translation: [m * Math.cos(a), m * Math.sin(a), 0] });
    }
  };
  sandboxClock.step = () => { gameT += 0.1; };
  gameNow = () => window.__clock ?? gameT;
  function frame(ms) {
    // A steady 30 fps cap: phones held flat out at 60 fall behind on the GPU after ~15 s and drop under 20 fps
    // (Jordan's iPhone, level 4). The 2 ms slack keeps 60 and 120 Hz displays on every 2nd / 4th refresh.
    if (window.__clock === undefined && ms - last < 1000 / FPS_CAP - 2) { requestAnimationFrame(frame); return; }
    // window.__clock (seconds), when a test sets it, replaces the real clock so frames can be inspected one by one
    const real = Math.min(0.1, (ms - last) / 1000 / SLOW);
    const speed = !SANDBOX_ON ? 1 : sandboxClock.paused ? 0 : tune.speed;
    const stopped = performance.now() < holdUntil || state.menuOver || (state.paused && !state.pauseDead) || state.shopOver;   // the level select over a level stops its clock
    const before = gameT;
    if (!stopped) gameT += real * speed;
    const now = window.__clock ?? gameT, dt = window.__clock !== undefined ? 1 / 60 : Math.max(0, gameT - before);
    const interval = ms - last;
    last = ms;
    const tGame = performance.now();
    step(now);
    p = pose(now);
    checkHits(prev, p, stage, rig);
    checkEnemyHits(prev ? prev.now : now, now, stage, rig);
    stepArrows(prev ? prev.now : now, now, stage, rig);
    if (state.beams.length) stepBeams(prev ? prev.now : now, now, stage, rig);
    if (state.bombs.length) stepBombs(now, stage, rig);
    stepSpikes(now, stage);
    stepOil(prev ? prev.now : now, now, stage, rig);
    showBadges(now);
    prev = p;
    p = followThrough(p, dt);   // what is drawn; contact used the unsprung pose
    window.__frames = (window.__frames || 0) + 1;

    // Fixed camera: follows the square the pawn stands on, or the one it is hopping or dashing to, never the animated
    // body (whose crouch, burst and settle read as a lurch every hop) and never its turns; zoomed out, it frames the
    // whole arena instead. A critically damped spring glides there with no overshoot: a dash is one longer glide.
    const a = state.act, moving = a && (a.kind === 'hop' || a.kind === 'dash');
    const dest = moving ? [state.sq[0] + (a.kind === 'dash' ? DASH_SQUARES : 1) * a.dir[0], state.sq[1] + (a.kind === 'dash' ? DASH_SQUARES : 1) * a.dir[1]] : state.sq;
    const [dx, dz] = toRender(dest);
    const goal = state.zoomOut ? [(LV.w - 1) * SQ / 2, 0.6, (LV.h - 1) * SQ / 2] : [dx, 0.6, dz];
    const w = CAM_SPRING, decay = Math.exp(-w * dt);
    for (const i of [0, 1, 2]) {   // the exact critically damped step, stable for any dt
      const e = state.target[i] - goal[i], v = state.camVel[i], k = v + w * e;
      state.target[i] = goal[i] + (e + k * dt) * decay;
      state.camVel[i] = (v - w * k * dt) * decay;
    }
    // zooming out is limited so the art grid (max ART_MAX px) keeps at least 20 art pixels per world unit
    const aspect = Math.max(0.5, Math.min(2.6, innerWidth / Math.max(1, innerHeight)));
    const half0 = aspect >= 1 ? CAM.zoom * SQ : CAM.zoom * SQ / aspect;
    const cap = ART_MAX / (2 * half0 * 20), zIn = Math.min(cap, state.zoomScale * (LV.wide ?? 1)), zOut = Math.min(cap, arenaZoom(aspect, half0));
    const goalZoom = state.zoomOut ? zOut : zIn;
    if (picLevel !== LV) { picLevel = LV; pics.clear(); pass.dropBoards(); }   // a new level: its own pictures
    const rows = changedRows();
    if (state.introSnap) {   // a level opens zoomed out, with every step back in already drawn
      state.introSnap = false; state.camZoom = goalZoom; state.target = goal.slice(); state.camVel = [0, 0, 0];
      state.zoomSteps = null; bakeSteps(zOut, zIn, rows, now);
    } else if (state.zoomOutWas !== undefined && state.zoomOut !== state.zoomOutWas) {
      // the zoom-out toggled: step there in ZOOM_STEPS crisp pictures rather than easing through live renders
      state.zoomSteps = { from: state.camZoom, to: goalZoom, t0: now };
      bakeSteps(state.camZoom, goalZoom, rows, now);
    }
    state.zoomOutWas = state.zoomOut;
    const zs = state.zoomSteps;
    if (zs && zs.to !== goalZoom) state.zoomSteps = null;   // the goal moved (a resize, the wheel): ease instead
    if (state.zoomSteps) {
      const k = Math.min(ZOOM_STEPS, Math.floor((now - zs.t0) / ZOOM_STEP_DT) + 1);
      state.camZoom = zoomStep(zs.from, zs.to, k);
      if (k >= ZOOM_STEPS) state.zoomSteps = null;
    } else {   // the wheel: a smooth ease, the board live until it settles
      state.camZoom += (goalZoom - state.camZoom) * (1 - Math.exp(-dt * 5));
      if (Math.abs(goalZoom - state.camZoom) < 1e-3 * goalZoom) state.camZoom = goalZoom;   // settle exactly: the board picture keys on the zoom
    }

    const tPose = performance.now();
    world.anim.update(dt, now);
    const tRender = performance.now();
    // Pixel-snapped camera: the target moves across the screen only in whole art pixels, so the still board scrolls
    // as one rigid picture instead of re-resolving its splats at a new sub-pixel offset every frame (the shimmer).
    // The art grid renders one pixel wider on every side than the screen shows; the canvas then slides by the part of
    // a pixel the snapping left out (CSS, below), so the view still glides smoothly. px: one art pixel in world units.
    const v = viewAt(state.camZoom), { art, px, width, height, key } = v;
    const quake = feel().shake > 0 ? shakes.sample(performance.now() / 1000).translation : [0, 0, 0];
    const [tr0, tu0] = along(state.target), tr = tr0 + quake[0], tu = tu0 + quake[1];
    const sr = Math.round(tr / px) * px, su = Math.round(tu / px) * px;
    const tb = arenaBack();
    const target = [0, 1, 2].map(k => right[k] * sr + up[k] * su + back[k] * tb);
    const camera = cameraAt(v, target);
    const settled = state.zoomSteps || state.camZoom === goalZoom;
    if (settled && !pics.has(key)) bakeBoardPicture(v, rows, now);
    const pic = pics.get(key), split = !!pic && pass.useBoard(key);   // the board from its picture; else (the wheel easing) live
    window.__split = split;   // for tests: whether the board came from its picture this frame
    const skip = world.sortSkip;
    renderer.render(world, { width, height, time: now, instances: split ? undefined : board, changedRows: rows, camera,
      target: pass.target(width, height), [graphOwner]: pass.liveHook });
    world.sortSkip = skip;
    if (pass.ready(!split)) pass.composite({ full: !split, halo: HALO,
      shift: split ? [Math.round((sr - pic.base[0]) / px), Math.round((su - pic.base[1]) / px)] : [0, 0] });
    else if (!passWarned) { passWarned = true; console.warn('frame pass: the renderer gave no ownership or depth texture this frame'); }
    slideCanvas(art, (tr - sr) / px, (tu - su) / px);
    coords.textContent = 'abcdefghijklmnop'[state.sq[0]] + (LV.h - state.sq[1]);   // chess notation: files from a, ranks from 1 at the near edge
    const zl = state.zoomOut ? 'Zoom in' : 'Zoom out';
    if (zoomBtn.textContent !== zl) zoomBtn.textContent = zl;
    const wantPerf = PERF || SANDBOX_ON && tune.perf;
    if (wantPerf && !perf) perf = createPerf();
    if (perf) { perf.show(wantPerf); perf.add(interval, tPose - tGame, tRender - tPose, performance.now() - tRender, width, height); }
    drawHitShapes(SANDBOX_ON && tune.hitShapes ? { p: prev, now, art, px, sr, su, tb, width, height } : null);
    drawCombo({ p: prev, art, px, sr, su, width, height });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Let the loading message paint before the bake blocks the thread
requestAnimationFrame(() => setTimeout(() => {
  try { start(); }
  catch (err) {
    console.error(err);
    status.hidden = false;
    document.getElementById('loading').hidden = true;
    status.textContent = 'The board could not start: ' + err.message;
  }
}, 30));
