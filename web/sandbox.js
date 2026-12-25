// The Sandbox level's tuning panel: groups of sliders, toggles and buttons over the game's levers (game.js `tune`).
// Docked at the right on desktop, a bottom sheet on phones; opened with its button or the backtick key. Every value is
// kept per browser (localStorage), and "Copy settings" copies the values that differ from the defaults as JSON.

const STORE = 'pawngame.sandbox.v1';

import { PATTERNS } from './bishop-art.js';
// The levers. kind: 'range' (min, max, step, fmt), 'choice' (names) or 'toggle'; key: the field of `tune`.
export const LEVERS = [
  { group: 'Spawn', open: true, items: [{ spawn: true }] },
  { group: 'Time', items: [
    { key: 'speed', label: 'Master speed', min: 0.25, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { action: 'pause', label: 'Pause' }, { action: 'step', label: 'Step 0.1 s' }] },
  { group: 'Player animation', note: 'Duration multipliers, on top of the master speed', items: [
    { key: 'hop', label: 'Hop', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'dash', label: 'Dash', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'swing', label: 'Swing', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'parry', label: 'Parry', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'blend', label: 'Cancel blend', min: 0, max: 0.4, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'buffer', label: 'Input buffer', min: 0.1, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' }] },
  { group: 'Blends', note: 'Where one move may turn into the next (fractions of the move)', items: [
    { key: 'hopAttack', label: 'Hop → attack from', min: 0.1, max: 0.8, step: 0.01, fmt: v => v.toFixed(2) },
    { key: 'dashAttack', label: 'Dash → attack from', min: 0.1, max: 0.8, step: 0.01, fmt: v => v.toFixed(2) },
    { key: 'swingMove', label: 'Swing → move from', min: 'default', max: 1, step: 0.01, fmt: v => v.toFixed(2) },
    { key: 'parryMove', label: 'Parry → move from', min: 'default', max: 1, step: 0.01, fmt: v => v.toFixed(2) },
    { key: 'swingWind', label: 'Swing wind-up', min: 0.2, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'hopCancel', label: 'Hop crouch cancels into attack', kind: 'toggle' }] },
  { group: 'Player stats', items: [
    { key: 'hp', label: 'Hit points', min: 1, max: 10, step: 1, fmt: v => String(v) },
    { key: 'god', label: 'God mode', kind: 'toggle' },
    { key: 'stamina', label: 'Stamina units', min: 1, max: 6, step: 1, fmt: v => String(v) },
    { key: 'refill', label: 'Refill per unit', min: 1, max: 16, step: 0.5, fmt: v => v.toFixed(1) + ' s' },
    { key: 'killRefill', label: 'Units per kill', min: 0, max: 3, step: 1, fmt: v => String(v) },
    { key: 'dashSquares', label: 'Dash length', min: 2, max: 3, step: 1, fmt: v => v + ' squares' },
    { key: 'arc', label: 'Swing arc', min: 0.6, max: 1.4, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'invuln', label: 'I-frames after a hit', min: 0, max: 2, step: 0.05, fmt: v => v.toFixed(2) + ' s' }] },
  { group: 'Enemies', items: [
    { key: 'enemySpeed', label: 'Move speed', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'windup', label: 'Wind-up', min: 0.5, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'arrowSpeed', label: 'Arrow speed', min: 1, max: 6, step: 0.25, fmt: v => v.toFixed(2) + ' sq/s' },
    { key: 'stun', label: 'Parry stun', min: 0, max: 3, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'freeze', label: 'Freeze AI', kind: 'toggle' }] },
  { group: 'New mobs', note: 'Placeholders from the design thread', items: [
    { key: 'spearWindup', label: 'Spear tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'spearSq', label: 'Spear charge, per square', min: 0.05, max: 0.4, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'spearStun', label: 'Spear stun on you', min: 0, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'checkerStep', label: 'Checker step every', min: 0.2, max: 2, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'checkerTell', label: 'Checker tell', min: 0.05, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'checkerJump', label: 'Checker jump', min: 0.2, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'checkerStun', label: 'Checker stun on you', min: 0, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'armorArc', label: 'Armored front, ± degrees', min: 20, max: 90, step: 5, fmt: v => '±' + v + '°' },
    { key: 'bruteStun', label: 'Brute stun on you', min: 0, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' }] },
  { group: 'Captain', note: 'Placeholders. 2 HP, immune across its front 180°, follows you', items: [
    { key: 'captainStep', label: 'Waits between steps and turns', min: 0.1, max: 2.5, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'captainWheels', label: 'Turns on you when hit', kind: 'toggle' }] },
  { group: 'Napoleonics', note: 'Placeholders, but for the 2 s bomb timer', items: [
    { key: 'napReveal', label: 'Reveal', min: 0.2, max: 2, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'napStep', label: 'Waits between steps', min: 0, max: 2, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'rangerTell', label: 'Ranger: dash tell', min: 0.05, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rangerSq', label: 'Ranger: dash, per square', min: 0.03, max: 0.3, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rangerWind', label: 'Ranger: dagger wind-up', min: 0.1, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rangerRest', label: 'Ranger: rest', min: 0.2, max: 4, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'engineerEvery', label: 'Engineer: time between bombs', min: 0.5, max: 8, step: 0.25, fmt: v => v.toFixed(2) + ' s' },
    { key: 'engineerTell', label: 'Engineer: throw tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'bombFuse', label: 'Bomb timer', min: 0.5, max: 5, step: 0.25, fmt: v => v.toFixed(2) + ' s' },
    { key: 'qmTell', label: 'Quartermaster: aim', min: 0.1, max: 2, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'qmSpeed', label: 'Quartermaster: bullet speed', min: 3, max: 24, step: 1, fmt: v => v.toFixed(0) + ' sq/s' },
    { key: 'qmReload', label: 'Quartermaster: reload', min: 0.3, max: 6, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'qmWind', label: 'Quartermaster: saber wind-up', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'qmRest', label: 'Quartermaster: rest after saber', min: 0, max: 4, step: 0.1, fmt: v => v.toFixed(1) + ' s' }] },
  { group: 'Bishop', note: 'Placeholders', items: [
    { key: 'bishopAttack', label: 'Attack', kind: 'choice', names: PATTERNS },
    { key: 'bishopRest', label: 'Rest between attacks', min: 0.2, max: 4, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'boltTell', label: 'Laser and spread tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'boltSpeed', label: 'Ember speed', min: 2, max: 20, step: 0.5, fmt: v => v.toFixed(1) + ' sq/s' },
    { key: 'mirageTell', label: 'Dash tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'mirageSq', label: 'Dash, per square', min: 0.02, max: 0.2, step: 0.005, fmt: v => v.toFixed(3) + ' s' },
    { key: 'mirageCooldown', label: 'Dash cooldown', min: 1, max: 15, step: 0.5, fmt: v => v.toFixed(1) + ' s' }] },
  { group: 'Rook and oil', note: 'Placeholders, but for the burst, burn and slick times', items: [
    { key: 'rookBurst', label: 'Moves in a burst', min: 1, max: 5, step: 1, fmt: v => String(v) },
    { key: 'rookGap', label: 'Pause inside a burst', min: 0, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rookRest', label: 'Rest between bursts', min: 0.2, max: 4, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'rookTell', label: 'Tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rookSlide', label: 'Wander, per square', min: 0.04, max: 0.5, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rookCharge', label: 'Charge, per square', min: 0.04, max: 0.5, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'rookLobs', label: 'Oil lobbed per hit', min: 0, max: 12, step: 1, fmt: v => String(v) },
    { key: 'rookRadius', label: 'Lob radius', min: 2, max: 7, step: 1, fmt: v => v + ' squares' },
    { key: 'oilBurn', label: 'Oil burns for', min: 0, max: 6, step: 0.25, fmt: v => v.toFixed(2) + ' s' },
    { key: 'oilSlick', label: 'Oil is slick for', min: 0, max: 10, step: 0.25, fmt: v => v.toFixed(2) + ' s' },
    { key: 'oilSlow', label: 'Hop time off slick oil', min: 1, max: 4, step: 0.05, fmt: v => v.toFixed(2) + '×' }] },
  { group: 'Queen', note: 'Placeholders, but for the pause', items: [
    { key: 'queenPause', label: 'Pause after her swing', min: 0, max: 3, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'queenTell', label: 'Tell before she flies', min: 0, max: 1, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'queenSq', label: 'Flight, per square', min: 0.02, max: 0.3, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'queenWindup', label: 'Swing tell', min: 0.1, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'queenRest', label: 'Rest after flying off', min: 0, max: 4, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'queenFast', label: 'Her times from 4 HP', min: 0.3, max: 1, step: 0.05, fmt: v => v.toFixed(2) + '×' }] },
  { group: 'King', note: 'Placeholders. The first hit wakes him; the next four bring five pawns, two knights, two bishops, two rooks (here one of each big piece)', items: [
    { key: 'kingEvery', label: 'Calls a minion every', min: 1, max: 12, step: 0.5, fmt: v => v.toFixed(1) + ' s' },
    { key: 'kingCap', label: 'Most minions, waves aside', min: 0, max: 10, step: 1, fmt: v => v + '' },
    { key: 'kingSeal', label: 'Seal burns before it rises', min: 0.2, max: 2.5, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'kingStep', label: 'Minions wait between steps', min: 0.1, max: 2.8, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'kingSeek', label: 'Minions turn to follow you', kind: 'toggle' },
    { key: 'kingTell', label: 'Fist spin tell', min: 0.2, max: 2, step: 0.05, fmt: v => v.toFixed(2) + ' s' },
    { key: 'kingRest', label: 'Rest between spins', min: 0, max: 5, step: 0.1, fmt: v => v.toFixed(1) + ' s' },
    { key: 'kingDamage', label: 'Fist spin damage', min: 0, max: 3, step: 1, fmt: v => v + '' },
    { key: 'kingPush', label: 'Thrown back, per square', min: 0.02, max: 0.2, step: 0.01, fmt: v => v.toFixed(2) + ' s' },
    { key: 'kingLast', label: 'Minions fall with him', kind: 'toggle' }] },
  { group: 'Steel variants', note: 'Every enemy has one (the Hard tier); double damage, double chips', items: [
    { key: 'steelHp', label: 'Extra hit points', min: 0, max: 4, step: 1, fmt: v => '+' + v },
    { key: 'steelMove', label: 'Waits between moves', min: 0.3, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'steelWind', label: 'Tells (wind-ups, draws, aims)', min: 0.3, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + '×' }] },
  { group: 'Chips', note: 'Placeholders from the design thread: drops per kill, and how long a dropped chip lasts', items: [
    { key: 'chipPawn', label: 'Pawn, spear, archer', min: 0, max: 5, step: 1, fmt: v => v + '' },
    { key: 'chipArmored', label: 'Armored pawn', min: 0, max: 8, step: 1, fmt: v => v + '' },
    { key: 'chipBrute', label: 'Brute and bosses', min: 0, max: 12, step: 1, fmt: v => v + '' },
    { key: 'chipChecker', label: 'Checker: 1 chip every', min: 1, max: 4, step: 1, fmt: v => v === 1 ? 'kill' : v + ' kills' },
    { key: 'chipFade', label: 'Chip lasts', min: 2, max: 15, step: 0.5, fmt: v => v.toFixed(1) + ' s' },
    { key: 'chipMagnet', label: 'Magnet reach', min: 0, max: 2, step: 0.125, fmt: v => v.toFixed(2) + ' sq' }] },
  { group: 'Feel', note: 'In every level: screen shake 0.8×, a 100 ms hit-stop and a big shake on a successful parry', items: [
    { key: 'hitstop', label: 'Hit-stop (parries)', min: 0, max: 200, step: 5, fmt: v => v + ' ms' },
    { key: 'shake', label: 'Screen shake', min: 0, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' }] },
  { group: 'Camera', items: [
    { key: 'zoom', label: 'Zoom', min: 0.6, max: 1.6, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { key: 'spring', label: 'Follow stiffness', min: 0.3, max: 3, step: 0.05, fmt: v => v.toFixed(2) + '×' }] },
  { group: 'Debug', items: [
    { key: 'hitShapes', label: 'Show hit shapes', kind: 'toggle' },
    { key: 'danger', label: 'Show danger squares', kind: 'toggle' },
    { key: 'perf', label: 'Perf readout', kind: 'toggle' }] }
];
const SPAWNS = [['pawn', false, 'Pawn (march)'], ['pawn', true, 'Pawn (guard)'], ['archer', true, 'Archer'], ['brute', true, 'Brute'],
  ['spear', false, 'Spear (march)'], ['spear', true, 'Spear (guard)'], ['checker', false, 'Checker'], ['armored', false, 'Armored (march)'], ['armored', true, 'Armored (guard)'], ['captain', false, 'Captain'], ['ranger', true, 'Ranger'], ['engineer', true, 'Engineer'], ['quartermaster', true, 'Quartermaster'], ['knight', true, 'Knight (boss)'], ['horse', true, 'Knight, no rider'], ['bishop', true, 'Bishop (boss)'], ['rook', true, 'Rook (boss)'], ['queen', true, 'Queen (boss)'], ['king', true, 'King (boss)']];

const CSS = `
.sb-toggle { position: fixed; z-index: 6; top: calc(env(safe-area-inset-top, 0px) + 180px); right: max(16px, env(safe-area-inset-right, 0px));
  font: 400 12px/1 var(--font-display); letter-spacing: .06em; color: var(--ink); background: color-mix(in srgb, var(--bg) 80%, transparent);
  border: 1px solid var(--slate-hi); border-radius: 4px; padding: 8px 10px; cursor: pointer; }
.sb-toggle[hidden], .sb[hidden] { display: none; }
.sb { position: fixed; z-index: 7; top: 0; right: 0; bottom: 0; width: min(340px, 100vw); overflow-y: auto; overscroll-behavior: contain;
  background: color-mix(in srgb, var(--bg) 94%, transparent); border-left: 1px solid var(--slate); padding: 12px 16px 24px;
  touch-action: pan-y; -webkit-user-select: none; user-select: none; box-sizing: border-box; }
.sb-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; position: sticky; top: -12px; padding: 12px 0 8px; margin-top: -12px;
  background: color-mix(in srgb, var(--bg) 96%, transparent); }
.sb-head h2 { flex: 1; margin: 0; font: 400 15px/1 var(--font-display); letter-spacing: .06em; }
.sb button { font: 500 12px var(--font-mono); color: var(--ink); background: var(--slate); border: 1px solid var(--slate-hi); border-radius: 3px;
  padding: 6px 8px; cursor: pointer; min-height: 30px; }
.sb button:active { background: var(--slate-hi); }
.sb button[aria-pressed="true"] { background: var(--slate-hi); }
.sb details { border-top: 1px solid var(--slate); padding: 0 0 2px; }
.sb summary { list-style: none; display: flex; align-items: center; gap: 8px; padding: 10px 0; cursor: pointer;
  font: 400 12px/1 var(--font-display); letter-spacing: .08em; color: var(--ink); }
.sb summary::-webkit-details-marker { display: none; }
.sb summary::before { content: '▸'; width: 10px; color: var(--ink-dim); }
.sb details[open] > summary::before { content: '▾'; }
.sb summary .dot { width: 6px; height: 6px; border-radius: 50%; background: #ffd36a; }
.sb summary .dot[hidden] { display: none; }
.sb details > :last-child { margin-bottom: 8px; }
.sb .note { color: var(--ink-dim); font-size: 11px; margin: -2px 0 6px; }
.sb .row { display: grid; grid-template-columns: 1fr auto 26px; align-items: center; gap: 4px 8px; margin: 6px 0; }
.sb .row label { color: var(--ink); font-size: 12px; }
.sb .row output { color: var(--ink-dim); font-size: 12px; font-variant-numeric: tabular-nums; text-align: right; }
.sb .row input[type=range] { grid-column: 1 / 3; width: 100%; margin: 0; accent-color: var(--ink); }
.sb .row .reset { grid-row: 1 / 3; grid-column: 3; padding: 0; min-height: 26px; width: 26px; color: var(--ink-dim); }
.sb .row .reset:disabled { opacity: .3; cursor: default; }
.sb .row.changed label { color: #ffd36a; }
.sb .tog { display: flex; align-items: center; justify-content: space-between; margin: 6px 0; font-size: 12px; }
.sb .tog input { width: 18px; height: 18px; accent-color: var(--ink); }
.sb .btns { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
.sb .choice button[aria-pressed="true"] { color: #ffd36a; border-color: #ffd36a; }
.sb .pick { font-size: 12px; margin: 8px 0 0; }
.sb .count { display: flex; align-items: center; gap: 6px; font-size: 12px; margin: 6px 0; }
.sb .count output { min-width: 24px; text-align: center; font-variant-numeric: tabular-nums; }
.sb .msg { color: var(--ink-dim); font-size: 11px; min-height: 14px; }
.sb textarea { width: 100%; box-sizing: border-box; height: 90px; font: 11px var(--font-mono); color: var(--ink); background: var(--bg);
  border: 1px solid var(--slate-hi); -webkit-user-select: text; user-select: text; }
@media (max-width: 640px) {
  .sb { top: auto; left: 0; width: 100%; max-height: 52vh; border-left: 0; border-top: 1px solid var(--slate-hi); border-radius: 10px 10px 0 0;
    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 20px); }
}`;

// tune: the live values (changed in place); defaults: their defaults; hooks: { apply(), spawn(type, still) -> bool,
// clear(), pause(on), step(), open(on) }
export function createSandboxPanel(tune, defaults, hooks) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  try { const saved = JSON.parse(localStorage.getItem(STORE) || '{}'); for (const k in saved) if (k in defaults && typeof saved[k] === typeof defaults[k]) tune[k] = saved[k]; } catch {}
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(diff())); } catch {} };
  const diff = () => Object.fromEntries(Object.keys(defaults).filter(k => tune[k] !== defaults[k]).map(k => [k, tune[k]]));

  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const toggleBtn = el('button', { type: 'button', className: 'sb-toggle', textContent: 'Sandbox ⚙', hidden: true, title: 'Sandbox panel (`)' });
  const panel = el('div', { className: 'sb', hidden: true });
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Sandbox panel');
  const msg = el('div', { className: 'msg' });
  const say = t => { msg.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => { msg.textContent = ''; }, 2500); };
  const refresh = [];
  const changed = () => { hooks.apply(); save(); for (const f of refresh) f(); };

  const head = el('div', { className: 'sb-head' }, el('h2', { textContent: 'Sandbox' }));
  const copyBtn = el('button', { type: 'button', textContent: 'Copy settings' });
  const resetAll = el('button', { type: 'button', textContent: 'Reset all' });
  const closeBtn = el('button', { type: 'button', textContent: '✕', title: 'Close (`)' });
  head.append(copyBtn, resetAll, closeBtn);
  panel.append(head, msg);
  const out = el('textarea', { readOnly: true, hidden: true });
  panel.append(out);

  // Each group is a collapsible submenu (Jordan, 2026-11-30); which are open is kept per browser. A dot marks a closed
  // group that holds changed values.
  const OPEN_STORE = STORE + '.open';
  let opened; try { opened = JSON.parse(localStorage.getItem(OPEN_STORE) || 'null'); } catch {}
  opened ??= Object.fromEntries(LEVERS.map(g => [g.group, !!g.open]));
  for (const g of LEVERS) {
    const dot = el('span', { className: 'dot', hidden: true, title: 'Has changed values' });
    const sec = el('details', { open: opened[g.group] ?? !!g.open }, el('summary', {}, el('span', { textContent: g.group }), dot));
    sec.addEventListener('toggle', () => { opened[g.group] = sec.open; try { localStorage.setItem(OPEN_STORE, JSON.stringify(opened)); } catch {} });
    const keys = g.items.filter(it => it.key).map(it => it.key);
    refresh.push(() => { dot.hidden = !keys.some(k => tune[k] !== defaults[k]); });
    if (g.note) sec.append(el('div', { className: 'note', textContent: g.note }));
    for (const it of g.items) {
      if (it.action) {
        let row = sec.querySelector('.btns.time');
        if (!row) { row = el('div', { className: 'btns time' }); sec.append(row); }
        const b = el('button', { type: 'button', textContent: it.label });
        if (it.action === 'pause') {
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Resume' : 'Pause'; hooks.pause(on); });
        } else b.addEventListener('click', () => hooks.step());
        row.append(b);
      } else if (it.spawn) {
        let n = 1;
        const num = el('output', { textContent: '×1' });
        const minus = el('button', { type: 'button', textContent: '−' }), plus = el('button', { type: 'button', textContent: '+' });
        minus.addEventListener('click', () => { n = Math.max(1, n - 1); num.textContent = '×' + n; });
        plus.addEventListener('click', () => { n = Math.min(10, n + 1); num.textContent = '×' + n; });
        sec.append(el('div', { className: 'count' }, el('span', { textContent: 'Spawn' }), minus, num, plus));
        let steel = false;   // spawn the steel variant
        const sbox = el('input', { type: 'checkbox' });
        sbox.addEventListener('change', () => { steel = sbox.checked; });
        sec.append(el('label', { className: 'tog' }, el('span', { textContent: 'Steel variant' }), sbox));
        const row = el('div', { className: 'btns' });
        for (const [type, still, label] of SPAWNS.filter(([t]) => !hooks.types || hooks.types.includes(t))) {
          const b = el('button', { type: 'button', textContent: label });
          b.addEventListener('click', () => {
            let k = 0; while (k < n && hooks.spawn(type, still, steel)) k++;
            const what = (steel ? 'steel ' : '') + type;
            if (k < n) say(k ? `Spawned ${k}: no more ${what}s free or no room` : `No ${what} free (all are out) or no room`);
          });
          row.append(b);
        }
        const clear = el('button', { type: 'button', textContent: 'Clear all' });
        clear.addEventListener('click', () => hooks.clear());
        row.append(clear);
        sec.append(row);
      } else if (it.kind === 'choice') {   // one button for each option
        const row = el('div', { className: 'btns choice' });
        it.names.forEach((name, k) => {
          const b = el('button', { type: 'button', textContent: name });
          b.addEventListener('click', () => { tune[it.key] = k; changed(); });
          const show = () => b.setAttribute('aria-pressed', String(tune[it.key] === k));
          refresh.push(show); show(); row.append(b);
        });
        sec.append(el('div', { className: 'pick', textContent: it.label }), row);
      } else if (it.kind === 'toggle') {
        const box = el('input', { type: 'checkbox', checked: !!tune[it.key] });
        box.addEventListener('change', () => { tune[it.key] = box.checked; changed(); });
        refresh.push(() => { box.checked = !!tune[it.key]; });
        sec.append(el('label', { className: 'tog' }, el('span', { textContent: it.label }), box));
      } else {
        const id = 'sb-' + it.key;
        const min = it.min === 'default' ? defaults[it.key] : it.min;   // a lever that can only go later than now
        const input = el('input', { type: 'range', id, min, max: it.max, step: it.min === 'default' ? 'any' : it.step, value: tune[it.key] });
        const val = el('output', { htmlFor: id });
        const reset = el('button', { type: 'button', className: 'reset', textContent: '↺', title: 'Reset to ' + it.fmt(defaults[it.key]) });
        const row = el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: it.label }), val, reset, input);
        const show = () => { val.textContent = it.fmt(tune[it.key]); input.value = tune[it.key]; reset.disabled = tune[it.key] === defaults[it.key]; row.classList.toggle('changed', !reset.disabled); };
        input.addEventListener('input', () => { tune[it.key] = Number(input.value); changed(); });
        reset.addEventListener('click', () => { tune[it.key] = defaults[it.key]; changed(); });
        refresh.push(show); show();
        sec.append(row);
      }
    }
    panel.append(sec);
  }

  copyBtn.addEventListener('click', async () => {
    const text = JSON.stringify(diff(), null, 1);
    try { await navigator.clipboard.writeText(text); say('Copied the changed values'); out.hidden = true; }
    catch { out.value = text; out.hidden = false; out.select(); say('Copy blocked: select the text below'); }
  });
  resetAll.addEventListener('click', () => { Object.assign(tune, defaults); changed(); say('All values back to the defaults'); });

  let open = false;
  const setOpen = on => { open = on; panel.hidden = !on; toggleBtn.hidden = on || !available; hooks.open(on); };
  let available = false;
  toggleBtn.addEventListener('click', () => setOpen(true));
  closeBtn.addEventListener('click', () => setOpen(false));
  addEventListener('keydown', e => {
    if (e.code !== 'Backquote' || !available || e.repeat) return;
    e.preventDefault(); e.stopImmediatePropagation(); setOpen(!open);
  }, true);
  // keep the game's keys and swipes from reacting to the panel's own controls
  for (const t of ['keydown', 'keyup']) panel.addEventListener(t, e => e.stopPropagation());
  for (const f of refresh) f();
  document.body.append(toggleBtn, panel);
  hooks.apply();
  return {
    // the Sandbox level is loaded (or left): show the panel's button, or hide everything
    available(on) { available = on; if (!on) setOpen(false); else toggleBtn.hidden = open; },
    get open() { return open; }
  };
}
