// The bestiary's words (Jordan, 2026-12-25: "a small, non-verbose blurb, and general stats"): one entry an enemy, in groups. The stats
// come from the game's own values (bestiaryStats in game.js), so they can't drift from play. Portraits: bestiary/<id>.png, 240 px,
// taken in the Sandbox. type: the enemy type, where the id isn't it
export const BESTIARY = [
  ['Pawns', [
    { id: 'pawn', name: 'Pawn', text: 'Marches in a straight line and cuts at the three squares ahead of it.' },
    { id: 'spear', name: 'Spear', text: 'Sees three squares down its lane, lowers its spear and charges. A hit shoves and stuns you.' },
    { id: 'archer', name: 'Archer', text: 'Shoots down its lane from four squares off. Parry the arrow to send it back.' },
    { id: 'checker', name: 'Checker', text: 'Creeps along the diagonals, then jumps two squares at you. A hit stuns you.' },
    { id: 'armored', name: 'Armored pawn', text: 'Its tower shield stops every blow from the front. Go round.' },
    { id: 'captain', name: 'Captain', text: 'Follows you, always turning to face you. Only blows from behind get through.' },
    { id: 'brute', name: 'Brute', text: 'Its hammer sweeps every square round it but the one behind. A hit stuns you.' },
  ]],
  ['Napoleonics', [
    { id: 'ranger', name: 'Ranger', text: 'Waits in a cloak. Dashes up to three squares in a straight line and stabs.' },
    { id: 'engineer', name: 'Engineer', text: 'Waits in a cloak. Wanders about rolling bombs that hurt friend and foe.' },
    { id: 'quartermaster', name: 'Quartermaster', text: 'Waits in a cloak. A pistol at range, which you can parry, and a wide saber up close.' },
  ]],
  ['Chess pieces', [
    { id: 'knight', name: 'Knight', text: 'Leaps in an L while its rider strikes to the side. Three hits unseat the rider.' },
    { id: 'horse', name: 'Riderless knight', type: 'knight', riderless: true, text: 'What the king calls up: the leap without the spear, and quicker.' },
    { id: 'bishop', name: 'Bishop', text: 'Fires down the diagonals and dashes along them, cutting all in its way.' },
    { id: 'rook', name: 'Rook', text: 'Slides in straight lines, spilling burning oil. Charges if it sees you.' },
    { id: 'queen', name: 'Queen', text: 'Sees every way at once. Come near her sight and she flies past you, then swings. Parry it.' },
    { id: 'king', name: 'King', text: 'Never leaves his throne. Each hit throws you back and calls up something worse.' },
  ]],
];
