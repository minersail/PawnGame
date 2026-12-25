// Level elements in node (rules only, no rendering): levels 5–9 parse from their maps, and walls, boxes, pits and
// spikes follow design/level-elements-and-layouts.md. Prints one line per check, then a summary; exits 1 on a failure.
// Usage: node tools/sim-levels.js
const ctx = require('./sim-parry.js'), vm = require('vm');
const run = code => vm.runInContext(code, ctx);
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

run(`this.showLevel = () => {}; this.clearQueue = clearQueue;`);
run(`this.use = function (name) {
  LV = LEVELS.find(L => L.name === name); state.hold = null; state.freshLevel = false; state.phase = 'play';
  startLevel(0); state.introUntil = 0; state.levelAt = 0;
  for (const e of enemies) if (e.mode === 'drop') { e.mode = 'idle'; e.t0 = 0; }
};
this.hopFrom = function (sq, dir, kind) { state.sq = sq.slice(); state.phi = phiOf(dir); state.act = null; state.stamina = STAMINA; return startHop(kind, 0); };`);

// ---- the maps ----
const levels = run(`LEVELS.slice(5, 10).map(L => ({ name: L.name, w: L.w, h: L.h, kills: L.goal.kills, start: L.start.sq,
  walls: L.walls.length, boxes: L.boxes.length, pits: L.pits.length, spikes: L.spikes.length,
  enemies: L.enemies.map(e => e.type[0] + (e.still ? 'G' : 'M')).join(' ') }))`);
for (const L of levels) console.log('     ', JSON.stringify(L));
const KN = run('KNIGHT_ON');
check("Combinations, five new levels, The Knight's Ride (once on), The Long Diagonal, Boiling Point, Queen's Riposte, Long Live the King, Still Waters and the Sandbox", run('LEVELS.length') === (KN ? 17 : 16) && run('LEVELS.slice(-6, -2).map(L => L.name).join()') === "The Long Diagonal,Boiling Point,Queen's Riposte,Long Live the King" && run('LEVELS[LEVELS.length - 1].sandbox') === true && (!KN || run('LEVELS[10].name') === "The Knight's Ride") && run('LEVELS[3].name') === 'Combinations' && run('LEVELS[3].goal.kills') === 3);
check('every enemy in every level fits its pool', run(`LEVELS.every(L => TYPES.every(t => L.enemies.filter(e => e.type === t).length <= POOL.filter(p => p === t).length))`));
check('kills (with the new mobs): 2, 5, 4, 5, 6', levels.map(L => L.kills).join() === '2,5,4,5,6');
check('Spike Courtyard: 44 spikes, the brute and the four squares beside it plain', run(`(() => { const L = LEVELS.find(L => L.name === 'Spike Courtyard'); return L.spikes.length === 44 && !L.spikes.some(s => Math.abs(s.sq[0] - 4) + Math.abs(s.sq[1] - 4) <= 1); })()`));
check('Crate Rooms: half walls along rows 3 and 7 (columns 3 and 7 full), blocking like walls', run(`(() => { const L = LEVELS.find(L => L.name === 'Crate Rooms'); const h = new Set(L.halfWalls.map(q => q.join()));
  return L.halfWalls.length === 13 && L.halfWalls.every(([x, z]) => (z === 3 || z === 7) && x !== 3 && x !== 7 && L.wallSet.has(x + ',' + z)) && !h.has('3,3') && !h.has('7,7'); })()`));
check('archers and the brute guard; the rest march', run(`LEVELS.slice(5, 10).every(L => L.enemies.every(e => e.type === 'archer' || e.type === 'brute' ? e.still : !e.still))`));

// every map level can be finished: the goal and enough enemies reachable from the start by hops (boxes break) and
// dashes over one pit
const reach = run(`[LEVELS[3], ...LEVELS.slice(5).filter(L => !L.sandbox)].map(L => { const seen = new Set([L.start.sq.join()]), q = [L.start.sq];
  const floor = k => L.has.has(k) && !L.wallSet.has(k);
  while (q.length) { const [x, z] = q.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const n of [[x + dx, z + dz], [x + 2 * dx, z + 2 * dz]]) {
      const k = n.join(), mid = (x + dx) + ',' + (z + dz);
      if (seen.has(k) || !floor(k) || (n[0] !== x + dx || n[1] !== z + dz) && !L.pitSet.has(mid)) continue;
      seen.add(k); q.push(n); } }
  return { name: L.name, goal: seen.has(L.goal.sq.join()), enemies: L.enemies.filter(e => seen.has(e.sq.join())).reduce((n, e) => n + (e.type === 'knight' ? 2 : 1), 0), kills: L.goal.kills }; })`);
for (const r of reach) check(`${r.name} can be finished`, r.goal && r.enemies >= r.kills, JSON.stringify(r));
check('every enemy stands alone on a floor square (no wall, box, pit or spike)', run(`LEVELS.slice(5, 10).every(L => {
  const keys = L.enemies.map(e => e.sq.join()), boxes = new Set((L.boxes ?? []).map(b => (b.sq ?? b).join())), spikes = new Set((L.spikes ?? []).map(q => (q.sq ?? q).join()));
  return new Set(keys).size === keys.length && keys.every(k => L.has.has(k) && !L.wallSet.has(k) && !L.pitSet.has(k) && !boxes.has(k) && !spikes.has(k) && k !== L.start.sq.join()); })`));

// ---- movement ----
run(`use('The Keep')`);
check('hop into a pit refused', !ctx.hopFrom([1, 0], [0, 1], 'hop'));
check('dash over a pit onto a wall refused', !ctx.hopFrom([0, 2], [1, 0], 'dash'));
run(`use('Islands')`);
check('Islands: dash from (2,4) over the pit to (4,4)', ctx.hopFrom([2, 4], [1, 0], 'dash'));
check('Islands: hop from (2,4) into the pit refused', !ctx.hopFrom([2, 4], [1, 0], 'hop'));
run(`use('Crate Rooms')`);
check('hop into a box refused', !ctx.hopFrom([2, 1], [1, 0], 'hop'));
check('dash through a box refused', !ctx.hopFrom([2, 1], [1, 0], 'dash'));
check('hop into a wall refused', !ctx.hopFrom([2, 0], [1, 0], 'hop'));
check('dash through a wall refused', !ctx.hopFrom([2, 0], [1, 0], 'dash'));
check('plain floor hop allowed', ctx.hopFrom([1, 9], [0, -1], 'hop'));

// ---- enemies ----
// march: the Islands pawn on (5,4) facing left walks to (4,4), turns at the pit, and never steps into one
run(`use('Islands')`);
const walk = run(`(() => { const e = enemies.find(e => e.def && same(e.def.sq, [5, 4])); state.sq = [0, 0];
  const seen = new Set(); let turns = 0;
  for (let t = 0; t < 30; t += 1 / 30) { const m = e.mode; stepEnemies(t); if (e.mode === 'turn' && m !== 'turn') turns++; seen.add(e.sq.join(',')); }
  return { seen: [...seen], turns, pit: [...seen].some(k => LV.pitSet.has(k)) }; })()`);
check('march pawn turns at a pit and stays out of it', walk.turns >= 2 && !walk.pit, JSON.stringify(walk));
const guard = run(`(() => { const e = enemies.find(e => e.def?.type === 'archer'); const s = e.sq.join(); for (let t = 0; t < 10; t += 1 / 30) stepEnemies(t); return e.sq.join() === s; })()`);
check('guard archer never moves', guard);
// line of sight: The Keep's archer on (6,4) faces down; its lane stops at the box on (6,7)
run(`use('The Keep')`);
const lane = run(`threatSquares(enemies.find(e => e.def && same(e.def.sq, [6, 4]))).map(q => q.join(','))`);
check('archer lane stops at a box', lane.join(' ') === '6,5 6,6', lane.join(' '));
run(`state.boxes[0].broken = true`);
const lane2 = run(`threatSquares(enemies.find(e => e.def && same(e.def.sq, [6, 4]))).map(q => q.join(','))`);
check('...and reaches past it once the box is broken', lane2.join(' ') === '6,5 6,6 6,7 6,8', lane2.join(' '));

// ---- arrows ----
const arrow = (from, dir) => run(`(() => { arrows.length = 0; state.hp = 99; state.sq = [-9, -9];
  arrows.push({ k: 0, sq: ${JSON.stringify(from)}, dir: ${JSON.stringify(dir)}, speed: ARROW_SPEED, reflected: false, t0: 0, at: 0 });
  const a = arrows[0]; let t = 0;
  for (; t < 10 && arrows.includes(a); t += 1 / 30) stepArrows(t, t + 1 / 30, null, null);
  return a.sq.map(v => +v.toFixed(1)); })()`);
run(`use('Islands')`);
const over = arrow([1.45, 1], [1, 0]);
check('Islands: an arrow flies over the pit columns to the far edge', over[0] > 11, JSON.stringify(over));
run(`use('Crate Rooms')`);
const stopped = arrow([4, 0], [-1, 0]);
check('Crate Rooms: an arrow stops at a wall', stopped[0] > 3 && stopped[0] < 4, JSON.stringify(stopped));

// ---- spikes ----
run(`use('The Gauntlet')`);
const spike = run(`(() => { const out = [];
  state.sq = [1, 12]; state.act = null; state.hp = 3; state.hurtAt = -Infinity; state.dead = null;
  for (const t of [0.5, 0.9, 1.2, 1.7, 2.3, 3.5, 4.2]) { stepSpikes(t, null); out.push(t + ':' + state.hp); }
  return out.join(' '); })()`);
// A (^) up 0–1.0 s: hit at 0.5; 0.9 still in i-frames; 1.2 the gap (both down); 1.5–2.5 B up; 2.5–3.0 gap; 3.0 A up: hit at 3.5; 4.2 gap
check('spikes: A hurts while up, with i-frames, not while down', spike === '0.5:2 0.9:2 1.2:2 1.7:2 2.3:2 3.5:1 4.2:1', spike);
const gap = run(`[1.2, 2.7].map(t => spikeState('A', t).up || spikeState('B', t).up)`);
check('spikes: a window with both groups down', !gap[0] && !gap[1], JSON.stringify(gap));
const air = run(`(() => { state.sq = [1, 11]; state.hp = 3; state.hurtAt = -Infinity; state.act = { kind: 'hop', dir: [0, 1], t0: 0.2 };
  stepSpikes(0.2 + 0.4 * HOP, null); return state.hp; })()`);
check('spikes: no damage in the air', air === 3);
const shimmer = run(`[2.4, 2.7].map(t => spikeState('A', t).shimmer)`);
check('spikes: A shimmers in the 0.4 s before it rises', !shimmer[0] && shimmer[1], JSON.stringify(shimmer));

// ---- boxes ----
// The player on (2,11) of The Gauntlet facing up (box on (1,10) up-left, (3,10) up-right): swing right, toward (3,11)... use a
// box straight to the side instead: the player on (2,10)? that's floor between the two boxes, facing up; a right swing sweeps (3,10)
const box = run(`(() => { use('The Gauntlet'); state.sq = [2, 10]; state.phi = phiOf([0, -1]); state.act = { kind: 'swing', side: -1, q: 1, t0: 0 };
  let prev = null;
  for (let t = 0; t <= SWING; t += 1 / 30) { const p = pose(t); checkHits(prev, p, null, null); prev = p; }
  return state.boxes.map(b => b.sq.join(',') + (b.broken ? ' broken' : '')).join(' | '); })()`);
check('a sword swing breaks the box it sweeps through', /3,10 broken/.test(box) && !/1,10 broken/.test(box), box);
check('a broken box is no longer solid', run(`!solid(3, 10) && solid(1, 10)`));
check('a broken box is not a kill', run('state.taken') === 0);
run(`startLevel(0)`);
check('a restart stands the boxes again', run(`state.boxes.every(b => !b.broken)`));

// ---- the opening zoom-out ----
const intro = run(`(() => { state.freshLevel = true; state.phase = 'play'; state.hold = null; startLevel(10);
  const a = [state.zoomOut, introActive(10.5)]; queue.length = 0; step(10.5); const q = queue.length;
  step(11.6); return [...a, q, state.zoomOut, introActive(11.6)]; })()`);
check('a fresh level opens zoomed out for 1.5 s, then eases in', JSON.stringify(intro) === '[true,true,0,false,false]', JSON.stringify(intro));
const again = run(`(() => { state.freshLevel = false; startLevel(20); return state.introUntil; })()`);
check('a restart skips the zoom-out', again === 0);

// ---- the Sandbox ----
run(`use('Sandbox'); SANDBOX_ON = true; applyTune();`);
check('Sandbox: 14×14, no enemies, no goal', run(`LV.w === 14 && LV.h === 14 && LV.enemies.length === 0 && !goalLit()`));
const spawned = run(`(() => { const out = []; for (const [t, s] of [['pawn', false], ['pawn', true], ['archer', true], ['brute', true], ['brute', true]]) out.push(spawnEnemy(t, s, 0));
  const live = enemies.filter(e => e.mode === 'drop');
  return { out, far: live.every(e => Math.max(Math.abs(e.sq[0] - state.sq[0]), Math.abs(e.sq[1] - state.sq[1])) >= 3),
    facing: live.every(e => { const dx = state.sq[0] - e.sq[0], dz = state.sq[1] - e.sq[1]; return e.dir[0] * dx + e.dir[1] * dz > 0; }),
    third: (spawnEnemy('brute', true, 0), spawnEnemy('brute', true, 0)) }; })()`);   // the 3rd brute fits the pool, a 4th does not
check('Sandbox: spawns drop in 3+ squares away, facing the player; the pool runs out', spawned.out.every(Boolean) && spawned.far && spawned.facing && spawned.third === false, JSON.stringify(spawned));
run(`clearEnemies()`);
check('Sandbox: Clear all', run(`enemies.every(e => e.mode === 'off')`));
run(`tune.hop = 2; tune.hp = 7; tune.dashSquares = 3; tune.windup = 2; applyTune();`);
check('Sandbox: levers apply', run(`HOP === 1.2 && PLAYER_HP === 7 && DASH_SQUARES === 3 && ENEMY_WINDUP === 1 && DURATION.hop === 1.2`));
run(`SANDBOX_ON = false; applyTune();`);
check('...and only in the Sandbox', run(`HOP === 0.6 && PLAYER_HP === 3 && DASH_SQUARES === 2 && ENEMY_WINDUP === 0.5 && DURATION.hop === 0.6`));
run(`Object.assign(tune, TUNE_DEFAULTS); SANDBOX_ON = true; applyTune(); use('Sandbox'); state.phase = 'play'; tune.freeze = true;`);
const frozen = run(`(() => { spawnEnemy('pawn', false, 0); const e = enemies.find(e => e.mode === 'drop'); const s = e.sq.join(); for (let t = 0; t < 8; t += 1 / 30) stepEnemies(t); return e.sq.join() === s && e.mode === 'idle'; })()`);
check('Sandbox: Freeze AI holds enemies', frozen);
const reborn = run(`(() => { tune.freeze = false; state.dead = { t0: 0 }; state.hp = 0; step(3); return !state.dead && state.hp === PLAYER_HP && state.phase === 'play'; })()`);
check('Sandbox: dying respawns in place', reborn);
run(`Object.assign(tune, TUNE_DEFAULTS); SANDBOX_ON = false; applyTune();`);

// ---- the Sandbox's blends ----
const blend = (hopAttack, swingWind = 1) => run(`(() => { use('Sandbox'); SANDBOX_ON = true; Object.assign(tune, TUNE_DEFAULTS, { hopAttack: ${hopAttack}, swingWind: ${swingWind} }); applyTune();
  state.sq = [6, 8]; state.phi = phiOf([0, -1]); state.act = null; clearQueue(); state.carry = null;
  startHop('hop', 0); enqueue({ kind: 'swing', side: 1 });
  let last = null, jump = 0, swingAt = null, live = null;
  for (let t = 0; t < 1.6; t += 1 / 60) { step(t); const p = pose(t);
    if (!swingAt && state.act?.kind === 'swing') swingAt = +t.toFixed(3);
    if (live === null && p.slashing) live = +t.toFixed(3);
    if (last) jump = Math.max(jump, Math.hypot(p.x - last[0], p.z - last[1])); last = [p.x, p.z]; }
  const out = { swingAt, live, jump: +jump.toFixed(3), sq: state.sq.join() };
  Object.assign(tune, TUNE_DEFAULTS); SANDBOX_ON = false; applyTune(); return out; })()`);
const b0 = blend(0.7), b1 = blend(0.4), b2 = blend(0.4, 0.5);
console.log('      blends', JSON.stringify({ b0, b1, b2 }));
check('blends: an earlier hop→attack starts the swing sooner and lands on the square with no snap', b1.swingAt < b0.swingAt - 0.15 && b1.sq === '6,7' && b1.jump < 0.2 && b0.sq === '6,7', JSON.stringify(b1));
check('blends: a shorter swing wind-up brings the live blade sooner', b2.live < b1.live - 0.05, JSON.stringify([b1.live, b2.live]));

// ---- the new mobs (in the Sandbox) ----
run(`this.place = function (type, sq, dir, still = false) {
  use('Sandbox'); SANDBOX_ON = true; Object.assign(tune, TUNE_DEFAULTS); applyTune(); clearEnemies(); state.phase = 'play';
  Object.assign(state, { hp: 5, hurtAt: -Infinity, dead: null, act: null, staggerUntil: 0, pStunUntil: 0, knock: null, carry: null }); clearQueue();
  const e = enemies.find(e => e.type === type);
  e.def = { type, sq, dir, still };
  Object.assign(e, { mode: 'idle', sq: sq.slice(), dir: dir.slice(), t0: 0, wait: 99, stunUntil: 0, rested: 0, stuckSince: null, dirty: true, hp: e.boss ? BRUTE_HP : 1, hitBy: null, struck: false, blocked: false });
  return e;
};
this.runFor = function (e, t0, t1, each) { const dt = 1 / 60; let prev = t0;
  for (let t = t0; t < t1; t += dt) { step(t); if (each) each(t); checkEnemyHits(prev, t, null, null); prev = t; } };`);
const spear = run(`(() => { const e = place('spear', [6, 3], [0, 1], true); state.sq = [6, 6]; state.phi = phiOf([0, -1]);
  const modes = []; runFor(e, 0, 1.6, t => { if (modes[modes.length - 1] !== e.mode) modes.push(e.mode); });
  return { modes: modes.join('>'), hp: state.hp, you: state.sq.join(), spear: e.sq.join(), stunned: state.pStunUntil > 0 }; })()`);
check('spear: tell, charge down its lane, hit: 1 damage, knocked aside, stunned; it ends at its range', spear.hp === 4 && spear.you !== '6,6' && spear.you.endsWith(',6') && spear.spear === '6,6' && spear.stunned && /aim>charge>recover/.test(spear.modes), JSON.stringify(spear));
const spearP = run(`(() => { const e = place('spear', [6, 3], [0, 1], true); state.sq = [6, 6]; state.phi = phiOf([0, -1]);
  runFor(e, 0, 1.6, t => { if (!state.act && e.mode === 'charge') state.act = { kind: 'parry', side: 1, t0: t - 0.12 }; });
  return { hp: state.hp, spear: e.sq.join(), blocked: !!e.blocked, stunned: e.stunUntil > 0 }; })()`);
check('spear: a parry stops the charge and stuns it', spearP.hp === 5 && spearP.blocked && spearP.stunned && spearP.spear !== '6,6', JSON.stringify(spearP));
const checker = run(`(() => { const e = place('checker', [5, 4], [0, 1]); state.sq = [6, 5]; state.phi = phiOf([0, -1]);
  const modes = []; runFor(e, 0, 1.5, t => { if (modes[modes.length - 1] !== e.mode) modes.push(e.mode); });
  return { modes: modes.join('>'), hp: state.hp, checker: e.sq.join(), stunned: state.pStunUntil > 0, taken: state.taken }; })()`);
check('checker: tell, jump over the player to the far diagonal, 1 damage and a stun', checker.hp === 4 && checker.checker === '7,6' && checker.stunned && /tell>jump>idle/.test(checker.modes), JSON.stringify(checker));
const boom = run(`(() => { const e = place('checker', [12, 12], [0, 1]); state.sq = [13, 13]; state.taken = 0;
  runFor(e, 0, 1.2); return { mode: e.mode, taken: state.taken }; })()`);
check('checker: no square to land on: it destroys itself, not a kill', boom.mode === 'dying' && boom.taken === 0, JSON.stringify(boom));
const swingAt = (fromSq, face) => run(`(() => { const e = place('armored', [6, 5], [0, 1], true); e.rested = 99; state.taken = 0;
  state.sq = ${JSON.stringify(fromSq)}; state.phi = phiOf(${JSON.stringify(face)}); state.act = { kind: 'swing', side: 1, q: 1, t0: 0 };
  let prev = null; for (let t = 0; t <= SWING; t += 1 / 60) { const p = pose(t); checkHits(prev, p, null, null); prev = p; }
  return e.mode; })()`);
run(`this.realKill = killEnemy; killEnemy = e => { e.mode = 'dying'; };`);
const front = swingAt([6, 6], [0, -1]), back = swingAt([6, 4], [0, 1]);
run(`killEnemy = realKill;`);
check('armored: a hit on its front clangs off; from behind it dies', front !== 'dying' && back === 'dying', JSON.stringify({ front, back }));
// ---- the captain (Jordan, 2026-12-25) ----
const capHit = run(`(() => { const bad = []; let landed = 0, stopped = 0; CAPTAIN_WHEELS = false; for (const cd of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (const d of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) for (const q of [1, 2]) for (const f of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (const side of [1, -1]) {
  const e = place('captain', [6, 5], cd, true); e.hp = 2; e.rested = 99; state.sq = [6 + d[0], 5 + d[1]]; state.phi = phiOf(f); state.act = { kind: 'swing', side, q, t0: 0 };
  let prev = null; for (let t = 0; t <= SWING; t += 1 / 60) { const p = pose(t); checkHits(prev, p, null, null); prev = p; }
  if (!e.hitBy) continue; const c = d[0] * cd[0] + d[1] * cd[1], left = d[0] * cd[1] - d[1] * cd[0] > 0;   // left: the player stands on its left; a left swing (side 1) turns anticlockwise, seen from above
  const lands = c < 0 || c === 0 && (side > 0) === left; if (lands !== (e.hp === 1)) bad.push([cd, d, f, side, q, e.hp].join()); lands ? landed++ : stopped++; } CAPTAIN_WHEELS = true; return { bad, landed, stopped }; })()`);
check('captain: every swing from its front half is stopped, every one from behind lands; from beside it, only those sweeping in from its rear; 2 HP', !capHit.bad.length && capHit.landed > 50 && capHit.stopped > 50 && run(`maxHpOf('captain')`) === 2, JSON.stringify(capHit).slice(0, 400));
const capWheel = run(`(() => { const e = place('captain', [6, 5], [0, 1]); e.hp = 2; state.sq = [6, 4]; const a = wound(e, 'a', 0), m = e.mode, d = e.dir.join(); return [a, m, d, wound(e, 'b', 1)].join(); })()`);
check('captain: hit from behind it turns on the player; the second hit kills', capWheel === 'false,turn,0,-1,true', capWheel);
const capFollow = run(`(() => { let reach = 0, worst = 0; for (let r = 0; r < 60; r++) { const e = place('captain', [Math.floor(Math.random() * 14), Math.floor(Math.random() * 14)], [0, 1]); e.wait = 0; state.sq = [7, 7]; if (same(e.sq, state.sq)) { reach++; continue; } state.hp = 1e6; let at = null; runFor(e, 0, 25, t => { state.hp = 5; state.hurtAt = 1e9; if (at === null && cheb(e.sq, state.sq) <= 1) at = t; }); if (at !== null) reach++; worst = Math.max(worst, at ?? 99); } return { reach, worst }; })()`);
check('captain: from anywhere on the board it reaches the player', capFollow.reach === 60, JSON.stringify(capFollow));
const capCircle = run(`(() => { const e = place('captain', [6, 6], [0, 1]); e.rested = 99; state.sq = [6, 7]; const seen = []; for (const [k, q] of [[0, [7, 6]], [1, [6, 5]], [2, [5, 6]]]) { state.sq = q; runFor(e, k * 1.5, (k + 1) * 1.5); seen.push(e.dir.join()); } return seen.join(' ') + ' ' + e.sq; })()`);
check('captain: it keeps turning to face a player who circles it', capCircle === '1,0 0,-1 -1,0 6,6', capCircle);
// a floating checker sits at sword height: a plain swing into its square hits it, at the top and bottom of its bob
const checkerSwing = (t0, sq = [6, 5]) => run(`(() => { const e = place('checker', ${JSON.stringify(sq)}, [0, 1]); e.wait = 99; e.t0 = ${t0};
  state.sq = [7, 5]; state.phi = phiOf([0, -1]); state.act = { kind: 'swing', side: 1, q: 1, t0: ${t0} };   // the sweep crosses the square to its left
  let prev = null; for (let t = ${t0}; t <= ${t0} + SWING; t += 1 / 60) { const p = pose(t); checkHits(prev, p, null, null); prev = p; }
  return e.mode + ' y ' + enemyPose(e, ${t0}).y.toFixed(3); })()`);
run(`killEnemy = e => { e.mode = 'dying'; };`);
const ck = [[6, 5], [6, 4], [7, 4]].flatMap(sq => [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4].map(t0 => checkerSwing(t0, sq)));   // a whole bob, on the side square, the front diagonal and ahead
run(`killEnemy = realKill;`);
check('checker: floats at sword height; a plain swing hits it (through a whole bob)', ck.every(r => r.startsWith('dying')), JSON.stringify(ck));
const brute = run(`(() => { const e = place('brute', [6, 5], [0, 1], true); state.sq = [6, 6]; state.phi = phiOf([0, -1]);
  runFor(e, 0, 2.4); return { hp: state.hp, stunned: state.pStunUntil > 0 }; })()`);
check('brute: a hammer hit stuns the player', brute.hp < 5 && brute.stunned, JSON.stringify(brute));
const turnTo = (you, face) => run(`(() => { const e = place('brute', [6, 5], ${JSON.stringify(face)}, true); e.hp = BRUTE_HP; state.sq = ${JSON.stringify(you)};
  const killed = wound(e, {}, 1); return { killed, mode: e.mode, to: e.dir.join(), by: +(e.turnBy ?? 0).toFixed(2), phi: +enemyPose(e, 1 + ENEMY_TURN).phi.toFixed(2), want: +phiOf(e.dir).toFixed(2) }; })()`);
const tb = [turnTo([6, 3], [0, 1]), turnTo([8, 5], [0, 1]), turnTo([5, 6], [0, -1]), turnTo([6, 6], [0, 1])];
check('brute: a hit it survives turns it to face you along the axes (a half or quarter turn; none if it already does)',
  tb[0].to === '0,-1' && tb[0].mode === 'turn' && tb[1].to === '1,0' && Math.abs(tb[1].by) < 2 && tb[2].to === '-1,0' && tb[3].mode !== 'turn'
  && tb.every(r => !r.killed) && tb.slice(0, 3).every(r => Math.abs(Math.sin(r.phi - r.want)) < 1e-6 && Math.cos(r.phi - r.want) > 0), JSON.stringify(tb));
check('parry stun is 1.5 s', run('STUN') === 1.5);
run(`Object.assign(tune, TUNE_DEFAULTS); SANDBOX_ON = false; applyTune();`);

// the combo mark's chain count: a move started out of a running one, with an attack on either side
const chain = inputs => run(`(() => { const L0 = LV; LV = { has: new Set(Array.from({ length: 81 }, (_, k) => (k % 9 - 4) + ',' + (Math.floor(k / 9) - 4))), goal: { sq: [99, 99], kills: 0 }, cells: [] };
  Object.assign(state, { hp: 99, dead: null, sq: [0, 0], act: null, phase: 'play', staggerUntil: 0, stamina: 3, phi: phiOf([0, -1]), combo: null }); queue.length = 0;
  for (const e of enemies) e.mode = 'off';
  let most = 0; const ins = ${JSON.stringify(inputs)};
  for (let t = 0; t < 3; t += 1 / 60) { for (const [at, sdir] of ins) if (Math.abs(t - at) < 1 / 120) enqueue({ kind: 'dir', sdir, dash: false, shield: false }); step(t); most = Math.max(most, state.combo?.n ?? 0); }
  LV = L0; return most; })()`);
const cc = { hopHop: chain([[0, 0], [0.05, 0]]), hopSwing: chain([[0, 0], [0.05, 3]]), hopSwingSwing: chain([[0, 0], [0.05, 3], [0.1, 1]]) };
check('combo: hop into hop is no chain; hop into swing is 1; and a swing back is 2', cc.hopHop === 0 && cc.hopSwing === 1 && cc.hopSwingSwing === 2, JSON.stringify(cc));
// ---- the knight (design/knight-boss.md) ----
if (KN) {
run(`this.placeKnight = function (sq, dir) { const e = place('knight', sq, dir, true); Object.assign(e, { hp: KNIGHT_HP, mounted: true, riderFall: null }); return e; };`);
const leap = run(`(() => { const e = placeKnight([6, 3], [0, 1]); state.sq = [6, 5]; state.phi = phiOf([0, -1]);
  const modes = []; runFor(e, 0, 0.8 + 0.45 + 0.3, t => { if (modes[modes.length - 1] !== e.mode) modes.push(e.mode); });
  return { modes: modes.join('>'), hp: state.hp, you: state.sq.join(), knight: e.sq.join(), stunned: state.pStunUntil > 0, tell: KNIGHT_TELL }; })()`);
check('knight: tell, then a leap along the L to the free square nearest you; on its path you take 1, are knocked aside and stunned',
  /ktell>leap>swing/.test(leap.modes) && leap.hp === 3 && leap.you !== '6,5' && leap.you.endsWith(',5') && ['5,5', '7,5'].includes(leap.knight) && leap.knight !== leap.you && leap.stunned, JSON.stringify(leap));
const onYou = run(`(() => { const e = placeKnight([6, 3], [0, 1]); state.sq = [7, 5]; state.phi = phiOf([0, -1]);
  runFor(e, 0, 0.8 + 0.45 + 0.05); return { hp: state.hp, you: state.sq.join(), knight: e.sq.join() }; })()`);
check("knight: it lands on the player's square when it can, and shoves the player off it", onYou.knight === '7,5' && onYou.you !== '7,5' && onYou.hp === 3, JSON.stringify(onYou));
const leapDash = run(`(() => { const e = placeKnight([6, 3], [0, 1]); state.sq = [6, 5]; state.phi = phiOf([0, -1]);
  runFor(e, 0, 0.8 + 0.45 + 0.1, t => { if (e.mode === 'leap' && !state.act) { state.act = { kind: 'dash', dir: [0, -1], t0: t - 0.05 }; } if (state.act?.kind === 'dash') state.act.t0 = t - 0.05; });
  return { hp: state.hp }; })()`);
check('knight: a dash through its path is safe', leapDash.hp === 5, JSON.stringify(leapDash));
const riderAt = (you, side = 1, parry = false) => run(`(() => { const e = placeKnight([6, 5], [0, -1]); Object.assign(e, { mode: 'swing', t0: 0, side: ${side}, struck: false, blocked: false });
  state.sq = ${JSON.stringify(you)}; state.phi = phiOf([-1, 0]); if (${parry}) state.act = { kind: 'parry', side: 1, q: 1, t0: riderWindup() - 0.1 };
  runFor(e, 0, ENEMY_SWING); return { hp: state.hp, blocked: !!e.blocked, stunned: e.stunUntil > 0 }; })()`);
const rider = { right: riderAt([7, 5]), frontRight: riderAt([7, 4]), backRight: riderAt([7, 6]), front: riderAt([6, 4]), left: riderAt([5, 5]), twoOut: riderAt([8, 5]),
  L: riderAt([5, 5], -1), frontL: riderAt([5, 4], -1), backL: riderAt([5, 6], -1), rightWhenL: riderAt([7, 5], -1), parried: riderAt([7, 5], 1, true) };
check("knight: the rider's spear hits the squares beside it on the side it strikes (and two out), not its front or the other side",
  rider.right.hp === 4 && rider.frontRight.hp === 4 && rider.backRight.hp === 4 && rider.front.hp === 5 && rider.left.hp === 5 && rider.twoOut.hp === 4
  && rider.L.hp === 4 && rider.frontL.hp === 4 && rider.backL.hp === 4 && rider.rightWhenL.hp === 5, JSON.stringify(rider));
const reachMap = run(`(() => { const hits = [];
  for (let lz = -3; lz <= 3; lz++) for (let lx = -3; lx <= 3; lx++) { if (!lx && !lz) continue;
    const e = placeKnight([6, 6], [0, -1]); Object.assign(e, { mode: 'swing', t0: 0, side: 1, struck: false, blocked: false });
    Object.assign(state, { hp: 5, hurtAt: -Infinity, act: null, sq: [6 + lx, 6 + lz], phi: 0 });
    let prev = 0; for (let t = 0; t < ENEMY_SWING; t += 1 / 120) { checkEnemyHits(prev, t, null, null); prev = t; }
    if (state.hp < 5) hits.push([lx, lz].join()); }
  return { hits: hits.sort().join(' '), marked: RIDER_SQUARES.map(q => q.join()).sort().join(' ') }; })()`);
check("knight: the spear's danger pips are exactly the squares its sweep hits", reachMap.hits === reachMap.marked, JSON.stringify(reachMap));
check("knight: a parry stops the spear and stuns the knight", rider.parried.hp === 5 && rider.parried.blocked && rider.parried.stunned, JSON.stringify(rider.parried));
const sideOf = you => run(`(() => { const e = placeKnight([6, 3], [0, 1]); e.mode = 'leap'; Object.assign(e, { t0: 0, from: [6, 3], land: [6, 5], major: [0, 1], minor: [0, 1], struck: true });
  state.sq = ${JSON.stringify(you)}; runFor(e, KNIGHT_LEAP, KNIGHT_LEAP + 0.02); return e.side; })()`);
check('knight: the rider strikes on the side the player is on', sideOf([5, 6]) === 1 && sideOf([7, 6]) === -1, JSON.stringify([sideOf([5, 6]), sideOf([7, 6])]));
const unseat = run(`(() => { const e = placeKnight([6, 5], [0, -1]); state.sq = [6, 7]; state.taken = 0;
  const hp0 = state.hp, d0 = Math.hypot(e.sq[0] - 6, e.sq[1] - 7), w1 = wound(e, 'a', 1), flee = e.mode === 'leap' && e.struck && Math.hypot(e.land[0] - 6, e.land[1] - 7) > d0;
  const w2 = wound(e, 'b', 1), m2 = e.mounted, w3 = wound(e, 'c', 1), m3 = e.mounted;
  runFor(e, 1, 1 + Math.max(RIDER_FALL, KNIGHT_LEAP) + 0.1); const r = enemies.find(x => x.def?.rider);
  const out = { w1, flee, w2, m2, w3, m3, hurt: hp0 - state.hp, rider: r ? { type: r.type, mode: r.mode, sq: r.sq.join(), still: r.def.still, dir: r.dir.join() } : null };
  e.mode = 'idle'; e.rested = 0; e.t0 = 2; runFor(e, 2, 2.05); out.tellPace = KNIGHT_TELL * knightPace(e);
  out.w4 = wound(e, 'd', 3); out.w5 = wound(e, 'e', 3); out.w6 = wound(e, 'f', 3); return out; })()`);
check('knight: 6 HP; a hit sends it leaping away (no ram); the 3rd hit knocks the rider off, who gets up as a marching spear pawn; unseated it tells at 75%; the 6th hit kills',
  !unseat.w1 && unseat.flee && !unseat.w2 && unseat.m2 && !unseat.w3 && !unseat.m3 && unseat.hurt === 0 && unseat.rider && unseat.rider.type === 'spear' && !unseat.rider.still && Math.abs(unseat.tellPace - 0.6) < 1e-9 && !unseat.w4 && !unseat.w5 && unseat.w6, JSON.stringify(unseat));
}
// ---- the bishop (Jordan, 2026-12-24) ----
run(`this.placeBishop = function (sq, you) { const e = place('bishop', sq, [0, 1], true); Object.assign(e, { hp: BISHOP_HP, rush: null, aim: null, line: null, dashAt: 1e9 });
  state.sq = you.slice(); state.phi = 0; arrows.length = 0; return e; };
this.runBishop = function (e, t0, t1, each, dt = 1 / 30) { let prev = t0;
  for (let t = t0; t < t1; t += dt) { if (each) each(t); step(t); checkEnemyHits(prev, t, null, null); stepArrows(prev, t, null, null); stepBeams(prev, t, null, null); prev = t; } };`);
const shots = [1, 2].map(kind => run(`(() => { const e = placeBishop([3, 3], [8, 8]); BISHOP_PATTERN = ${kind}; const modes = []; let fired = null;
  runBishop(e, 0, 1.6, t => { if (modes[modes.length - 1] !== e.mode) modes.push(e.mode); if ((arrows.length || state.beams.length) && fired === null) fired = t; }); BISHOP_PATTERN = 0;
  return { modes: modes.join('>'), hp: state.hp, fired, sq: e.sq.join(), did: e.did }; })()`));
check('bishop: after a short tell it fires its laser (1 damage to a player on the diagonal) or its spread', shots[0].hp === 4 && shots.every((b, i) => b.modes === 'idle>boltTell>idle' && Math.abs(b.fired - 0.55) < 0.05 && b.sq === '3,3' && b.did === i + 1), JSON.stringify(shots));
const dashMap = run(`(() => { const hits = [], hps = new Set(); for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === 3 && z === 3) continue;
  for (const dt of [1 / 30, 1 / 60, 1 / 12]) { const e = placeBishop([3, 3], [x, z]), line = diagonalLine(e, [1, 1]).slice(0, 7); startMirage(e, { d: [1, 1], n: 7, end: [10, 10], path: line }, 0);
    runBishop(e, 0, 0.7, null, dt); if (state.hp < 5) { hits.push(x + ',' + z); hps.add(state.hp); } } }
  return { hits: [...new Set(hits)].join(' '), n: hits.length, hps: [...hps].join() }; })()`);
check('bishop: the dash hits every square on its path and no other, 2 damage once, at 12, 30 and 60 fps', dashMap.hits === '4,4 5,5 6,6 7,7 8,8 9,9 10,10' && dashMap.n === 21 && dashMap.hps === '3', JSON.stringify(dashMap));
const shove = run(`(() => { const e = placeBishop([3, 3], [10, 10]); startMirage(e, { d: [1, 1], n: 7, end: [10, 10], path: diagonalLine(e, [1, 1]).slice(0, 7) }, 0); runBishop(e, 0, 0.7);
  return { you: state.sq.join(), bishop: e.sq.join(), hp: state.hp }; })()`);
check('bishop: a player on the landing square is hit and shoved off it', shove.bishop === '10,10' && shove.you !== '10,10' && shove.hp === 3, JSON.stringify(shove));
const dashThru = run(`(() => { const e = placeBishop([3, 3], [6, 6]); startMirage(e, { d: [1, 1], n: 7, end: [10, 10], path: diagonalLine(e, [1, 1]).slice(0, 7) }, 0);
  runBishop(e, 0, 0.7, t => { state.act = { kind: 'dash', dir: [0, 1], t0: t - 0.05 }; }); return state.hp; })()`);
check('bishop: a player dashing is safe from its dash', dashThru === 5, String(dashThru));
const landing = run(`(() => { let bad = 0, over = 0; for (let i = 0; i < 300; i++) { const e = placeBishop([6, 6], [13, 13]), p = enemies.find(x => x.type === 'pawn');
  Object.assign(p, { mode: 'idle', sq: [8, 8], dir: [0, 1], hp: 1 }); for (const o of [mirageAttack(e), mirageEscape(e)]) { if (['13,13', '8,8'].includes(o.end.join())) bad++; if (o.path.some(q => same(q, [8, 8]))) over++; } } return { bad, over: over > 0 }; })()`);
check('bishop: it jumps over pieces but never picks an occupied square to land on, the player\'s included', landing.bad === 0 && landing.over, JSON.stringify(landing));
const picks = run(`(() => { const out = { thru: 0, tell: 0, clear: 0, instant: 0, n: 200 };
  for (let i = 0; i < out.n; i++) { let e = placeBishop([6, 6], [8, 8]); e.dashAt = 0; step(0); if (e.mode === 'mirageTell' && e.line.some(q => same(q, [8, 8])) && !same(e.line[e.line.length - 1], [8, 8])) out.thru++;
    e = placeBishop([6, 6], [6, 7]); e.dashAt = 1e9; const dead = wound(e, 'a', 1); if (!dead && e.mode === 'mirage' && e.rush.t0 === 1 && e.dashAt === 1 + BISHOP_DASH_COOLDOWN) out.instant++;
    e = placeBishop([6, 6], [7, 7]); wound(e, 'a', 1); if (!e.line.some(q => same(q, [7, 7]))) out.clear++; }
  return out; })()`);
check('bishop: the dash it chooses goes through the player and past; a hit sets one off at once, on cooldown or not, and not through the player', picks.thru === 200 && picks.instant === 200 && picks.clear === 200, JSON.stringify(picks));
const hp3 = run(`(() => { const e = placeBishop([6, 6], [6, 7]); const a = wound(e, 'a', 1); runBishop(e, 1, 2); const b = wound(e, 'b', 2); runBishop(e, 2, 3); const mode = e.mode; return [a, b, wound(e, 'c', 3)].join(); })()`);
check('bishop: three hits bring it down', hp3 === 'false,false,true', hp3);
// ---- the bishop's laser and spread ----
run(`this.shotHits = function (from, kind, aimAt, dt = 1 / 30) { const e0 = placeBishop(from, aimAt); BISHOP_PATTERN = kind; state.beams = []; const plan = shotPlan(e0), hits = [];
  for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === from[0] && z === from[1]) continue; const e = placeBishop(from, [x, z]); state.beams = []; Object.assign(e, { shot: plan, aim: plan.aim, line: plan.line }); fireShot(e, 0); let prev = 0;
    for (let t = 0; t < 2.6; t += dt) { stepArrows(prev, t, null, null); stepBeams(prev, t, null, null); prev = t; if (state.hp < 5) break; } if (state.hp < 5) hits.push([x, z].join()); if (state.hp < 4) hits.push('twice'); }
  BISHOP_PATTERN = 0; return { hits: hits.sort().join(' '), marks: plan.line.map(q => q.join()).sort().join(' '), n: plan.dirs?.length, degs: plan.dirs?.map(d => +((Math.atan2(d[1], d[0]) * 180 / Math.PI + 360) % 45).toFixed(1)) }; };`);
for (const [kind, name] of [[1, 'laser'], [2, 'spread']]) {
  const bad = []; let last; for (const [from, you] of [[[3, 3], [9, 8]], [[7, 6], [2, 11]], [[12, 1], [5, 1]], [[6, 12], [6, 4]]]) for (const dt of [1 / 30, 1 / 60]) { last = run(`shotHits(${JSON.stringify(from)}, ${kind}, ${JSON.stringify(you)}, ${dt})`); if (last.hits !== last.marks) bad.push({ from, dt, extra: last.hits.split(' ').filter(q => !last.marks.split(' ').includes(q)), missed: last.marks.split(' ').filter(q => !last.hits.split(' ').includes(q)) }); }
  check(`bishop ${name}: hits exactly the marked squares, 1 damage`, !bad.length, JSON.stringify(bad.length ? bad : last.marks));
  if (kind === 2) check('bishop spread: a knight fan, the diagonal and a knight\'s step to either side', last.n === 3 && ['18.4,0,26.6', '26.6,0,18.4'].includes(last.degs.join()), JSON.stringify(last.degs));
}
const fan = run(`(() => { const e = placeBishop([2, 2], [7, 7]); BISHOP_PATTERN = 2; const p = shotPlan(e); BISHOP_PATTERN = 0; return { line: p.line.map(q => q.join()).sort().join(' '), speeds: p.dirs.map(d => Math.hypot(...d).toFixed(6)).join() }; })()`);
const want = []; for (let k = 1; k < 12; k++) want.push([2 + k, 2 + k], [2 + 2 * k, 2 + k], [2 + k, 2 + 2 * k]);
check('bishop spread: it hits every square of the diagonal and every knight\'s step beside it, all at one speed', fan.line === want.filter(q => q[0] < 14 && q[1] < 14).map(q => q.join()).sort().join(' ') && new Set(fan.speeds.split(',')).size === 1, JSON.stringify(fan));
const home = run(`(() => { const out = {}; for (const kind of [1, 2]) { let ok = 0; for (const side of [1, -1]) for (const q of [1, 2]) for (let at = -0.4; at < 0.6; at += 0.04) { const e = placeBishop([5, 5], [7, 7]); BISHOP_PATTERN = kind; if (kind === 2) state.sq = [7, 6]; state.beams = []; const s = shotPlan(e); Object.assign(e, { mode: 'idle', rested: 99, shot: s, aim: s.aim, line: s.line }); fireShot(e, 0); let prev = 0;
  for (let t = 0; t < 1.4; t += 1 / 60) { state.act = t >= at ? { kind: 'parry', side, q, t0: at } : null; stepArrows(prev, t, null, null); stepBeams(prev, t, null, null); prev = t; } if (e.hp < 3 && state.hp === 5) ok++; } out[kind] = ok; } BISHOP_PATTERN = 0; state.act = null; state.beams = []; return out; })()`);
check('bishop: a parried laser or ember goes back into it', home[1] > 2 && home[2] > 2, JSON.stringify(home));
const mixed = run(`(() => { const e = placeBishop([5, 5], [9, 7]); BISHOP_PATTERN = 0; const k = Array.from({ length: 400 }, () => shotPlan(e).kind); return { laser: k.filter(v => v === 1).length, spread: k.filter(v => v === 2).length, three: k.some((v, i) => i > 1 && v === k[i - 1] && v === k[i - 2]) }; })()`);
check('bishop: both attacks come up about as often, never the same one three times running', mixed.laser > 140 && mixed.spread > 140 && !mixed.three, JSON.stringify(mixed));
// the spread's reach, for the picture of it: every heading it can take, from the middle of the board
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], JSON.stringify(run(`[[9, 4], [8, 8]].map(you => { const e = placeBishop([4, 5], you); BISHOP_PATTERN = 2; const p = shotPlan(e); BISHOP_PATTERN = 0; return { from: [4, 5], you, dirs: p.dirs, lens: p.lens, line: p.line, w: LV.w, h: LV.h }; })`)));
const pair = run(`(() => { const L = LEVELS.find(L => L.name === 'The Long Diagonal'), at = L.enemies.map(e => e.sq), a = placeBishop(at[0], [5, 9]), b = enemies.find(e => e.type === 'bishop' && e !== a);
  b.def = { type: 'bishop', sq: at[1], dir: [0, 1], still: true }; Object.assign(b, { mode: 'idle', sq: at[1].slice(), dir: [0, 1], t0: 0, stunUntil: 0, rested: 0, dirty: true, hp: BISHOP_HP, rush: null, aim: null, line: null, dashAt: 3 }); a.dashAt = 3;
  const colour = e => (e.sq[0] + e.sq[1]) % 2, was = [colour(a), colour(b)]; let clash = 0, strayed = 0, dashes = 0, shots = 0, next = 0, m = ['', ''];
  runBishop(a, 0, 240, t => { state.hp = 5; if (t >= next) { next = t + 0.4; state.sq = [Math.floor(Math.random() * 10), Math.floor(Math.random() * 10)]; if (same(state.sq, a.sq) || same(state.sq, b.sq)) state.sq = [0, 9]; }
    const c = enemyClaims(a), d = enemyClaims(b); if (c[c.length - 1] === d[d.length - 1]) clash++; if (colour(a) !== was[0] || colour(b) !== was[1]) strayed++;
    [a, b].forEach((e, i) => { if (e.mode !== m[i]) { if (e.mode === 'mirage') dashes++; if (e.mode === 'boltTell') shots++; m[i] = e.mode; } }); });
  return { was: was.join(), clash, strayed, dashes, shots }; })()`);
check('The Long Diagonal: its two bishops start on opposite colours, keep to them, and never land on one square, over 4 minutes', pair.was.split(',')[0] !== pair.was.split(',')[1] && !pair.clash && !pair.strayed && pair.dashes > 20 && pair.shots > 20, JSON.stringify(pair));
// ---- the rook (Jordan, 2026-12-24) ----
run(`this.placeRook = function (sq, you) { const e = place('rook', sq, [0, 1], true); Object.assign(e, { hp: ROOK_HP, rush: null, line: null, aim: null, last: null, moves: 0, eruptAt: -9, rested: 0 });
  state.sq = you.slice(); state.phi = 0; clearOil(); return e; };
this.runRook = function (e, t0, t1, each, dt = 1 / 30) { let prev = t0;
  for (let t = t0; t < t1; t += dt) { if (each) each(t); step(t); checkEnemyHits(prev, t, null, null); stepOil(prev, t, null); prev = t; } };`);
const rookCharge = run(`(() => { const e = placeRook([3, 3], [8, 3]); const modes = []; runRook(e, 0, 1.3, t => { if (modes[modes.length - 1] !== e.mode) modes.push(e.mode); });
  return { modes: modes.join('>'), hp: state.hp, sq: e.sq.join(), oil: state.oil.map(o => o.sq.join()).join(' ') }; })()`);
check('rook: seeing the player down a row it charges at and through them, 2 damage, oil on every square of its path', rookCharge.hp === 3 && rookCharge.sq === '10,3' && rookCharge.modes === 'idle>slideTell>slide>idle>slideTell'   // (straight on to the burst's second move)
  && rookCharge.oil === '3,3 4,3 5,3 6,3 7,3 8,3 9,3 10,3', JSON.stringify(rookCharge));
const rookRand = run(`(() => { const ends = new Set(), dirs = new Set(), ns = new Set(); let straight = true; for (let i = 0; i < 300; i++) { const e = placeRook([6, 6], [9, 11]); const m = rookMove(e); dirs.add(m.d.join()); ns.add(m.path.length);
  if (m.charge || !m.path.every((q, k) => q[0] === 6 + (k + 1) * m.d[0] && q[1] === 6 + (k + 1) * m.d[1])) straight = false; } return { dirs: dirs.size, ns: [...ns].sort((a, b) => a - b).join(), straight }; })()`);
check('rook: otherwise a random way in a straight line, a random distance', rookRand.dirs === 4 && rookRand.ns === '1,2,3,4,5,6,7' && rookRand.straight, JSON.stringify(rookRand));
const rookTurn = run(`(() => { let same = 0, n = 0; for (let i = 0; i < 300; i++) { const e = placeRook([6, 6], [9, 11]); e.last = [[1, 0], [-1, 0], [0, 1], [0, -1]][i % 4]; const m = rookMove(e); n++; if (!m.d[0] === !e.last[0]) same++; }
  const e = placeRook([6, 6], [9, 11]), w = LV.wallSet; LV.wallSet = new Set(['6,5', '6,7']); e.last = [1, 0]; const stuck = rookMove(e); LV.wallSet = w; return { n, same, stuck: !!stuck && stuck.d[1] === 0 }; })()`);
check('rook: its next move is along the other axis, unless there is no room that way', rookTurn.same === 0 && rookTurn.stuck, JSON.stringify(rookTurn));
const rookBurst = run(`(() => { const e = placeRook([6, 6], [0, 0]); e.moves = 0; e.last = null; LV.wallSet.add('0,1'); LV.wallSet.add('1,0'); const starts = [], ends = [], axes = []; let was = 'idle';
  runRook(e, 0, 40, t => { state.hp = 5; if (e.mode === 'slideTell' && was !== 'slideTell') { starts.push(t); axes.push(e.aim[0] ? 'x' : 'z'); } if (was === 'slide' && e.mode === 'idle') ends.push(t); was = e.mode; });
  LV.wallSet.delete('0,1'); LV.wallSet.delete('1,0'); const waits = ends.slice(0, -1).map((t, k) => starts[k + 1] - t); let turns = true; for (let k = 1; k < axes.length; k++) if (axes[k] === axes[k - 1]) turns = false;
  return { moves: axes.length, turns, short: Math.max(...waits.filter((_, k) => k % 2 === 0)), long: Math.min(...waits.filter((_, k) => k % 2 === 1)) }; })()`);
check('rook: it moves in bursts of two, a short pause inside one and a full rest after, turning every time', rookBurst.moves > 10 && rookBurst.turns && rookBurst.short < 0.2 && rookBurst.long > 1.3, JSON.stringify(rookBurst));
const rookWall = run(`(() => { const e = placeRook([3, 3], [8, 3]); const w = LV.wallSet; LV.wallSet = new Set(['5,3']); let seen = false; for (let i = 0; i < 100; i++) seen ||= rookMove(e).charge; LV.wallSet = w; return seen; })()`);
check('rook: a wall hides the player from it', rookWall === false);
const erupt = run(`(() => { const e = placeRook([6, 6], [6, 7]); e.rested = 99; const dead = wound(e, 'a', 1); const near = state.oil.map(o => o.sq.join()).sort().join(' '), lobs = state.lobs.map(l => Math.max(Math.abs(l.to[0] - 6), Math.abs(l.to[1] - 6)));
  state.sq = [0, 0]; runRook(e, 1, 1 + OIL_LOB + 0.1); return { dead, near, lobs: lobs.length, inside: lobs.every(d => d >= 2 && d <= ROOK_RADIUS), landed: state.oil.length }; })()`);
check('rook: a hit puts oil on the 8 squares round it and lobs more onto random squares in the radius', !erupt.dead && erupt.near === '5,5 5,6 5,7 6,5 6,7 7,5 7,6 7,7' && erupt.lobs === 6 && erupt.inside && erupt.landed === 14, JSON.stringify(erupt));
const rook5 = run(`(() => { const e = placeRook([6, 6], [6, 7]); return [1, 2, 3, 4, 5].map(k => wound(e, k, k)).join(); })()`);
check('rook: five hits bring it down', rook5 === 'false,false,false,false,true', rook5);
const crush = run(`(() => { const e = placeRook([3, 3], [8, 3]); state.taken = 0; const put = (type, sq) => { const x = enemies.find(x => x.type === type && !x.steel && x.mode === 'off'); Object.assign(x, { def: { type, sq, dir: [0, 1], still: true }, mode: 'idle', sq, dir: [0, 1], t0: 0, wait: 99, rested: 99, hp: maxHp(x), hitBy: null }); return x; };
  const pawn = put('pawn', [5, 3]), brute = put('brute', [6, 3]), knight = put('knight', [10, 3]); knight.mounted = true; runRook(e, 0, 1.3); 
  return { pawn: pawn.mode, brute: brute.hp, knight: knight.hp, you: state.hp, rook: [e.sq.join(), e.hp], taken: state.taken }; })()`);
check('rook: pieces in its way neither hide the player nor stop it; each takes 1; it stops short of one on its last square', crush.pawn === 'dying' && crush.brute === 2 && crush.knight === 6 && crush.you === 3 && crush.rook.join() === '9,3,5' && crush.taken === 1, JSON.stringify(crush));
const oilFoes = run(`(() => { const e = placeRook([6, 6], [0, 0]); e.rested = 99; const x = enemies.find(x => x.type === 'brute' && !x.steel); Object.assign(x, { def: { type: 'brute', sq: [9, 9], still: true }, mode: 'idle', sq: [9, 9], dir: [0, 1], t0: 0, wait: 99, rested: 99, hp: 3 });
  addOil([9, 9], 0); addOil([6, 6], 0); runRook(e, 0, 2.5); const c = { type: 'pawn', sq: [9, 9] }; c.slow = slowOff(c, 2.5); return { brute: x.hp, rook: e.hp, hop: hopLength(c) / ENEMY_HOP }; })()`);
check('oil: it burns and slows enemies too, but not the rook', oilFoes.brute === 1 && oilFoes.rook === 5 && oilFoes.hop === 1.75, JSON.stringify(oilFoes));
// ---- the queen (Jordan, 2026-12-24) ----
run(`this.placeQueen = function (sq, you, hp = QUEEN_HP) { const e = place('queen', sq, [0, 1], true); Object.assign(e, { hp, face: Math.PI, turnFrom: Math.PI, quick: 1, left: 0, path: [], blocked: false, struck: false, swung: false, stunUntil: 0, rested: 0 });
  state.sq = you.slice(); state.phi = 0; state.act = null; state.knock = null; clearOil(); return e; };
this.addPiece = (type, sq) => { const x = enemies.find(x => x.type === type && !x.steel && x.mode === 'off'); Object.assign(x, { def: { type, sq, dir: [0, 1], still: true }, mode: 'idle', sq: sq.slice(), dir: [0, 1], t0: 0, wait: 99, rested: 99, stunUntil: 0, hp: maxHp(x), hitBy: null }); return x; };
this.runQueen = function (e, t0, t1, each, dt = 1 / 30) { let prev = t0, was = null; const log = [];
  for (let t = t0; t < t1; t += dt) { if (each) each(t); step(t); checkEnemyHits(prev, t, null, null); if (e.mode !== was) log.push([was = e.mode, t]); prev = t; } return log; };`);
const qSight = run(`(() => { const e = placeQueen([4, 4], [13, 0]); addPiece('pawn', [4, 7]); addPiece('brute', [6, 6]); const s = queenSight(e).map(q => q.join());
  return { n: s.length, col: s.includes('4,6') && !s.includes('4,7') && !s.includes('4,8'), diag: s.includes('5,5') && !s.includes('6,6') && !s.includes('7,7'), far: s.includes('13,4') && s.includes('4,0') && s.includes('0,0') && s.includes('8,0') && s.includes('0,8'), max: QUEEN_MAX }; })()`);
check('queen: she sees every way to the edge, blocked by pieces', qSight.col && qSight.diag && qSight.far && qSight.n <= qSight.max, JSON.stringify(qSight));
const qWake = run(`(() => { let bad = [], woke = 0, still = 0; for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === 4 && z === 4) continue; const e = placeQueen([4, 4], [x, z]); const near = queenSight(e).some(q => cheb(q, [x, z]) <= 1);
  step(0); step(1 / 30); const up = e.mode === 'queenTell'; if (up !== near) bad.push([x, z].join()); up ? woke++ : still++; } return { bad, woke, still }; })()`);
check('queen: she wakes exactly when the player is within a square of what she sees, and holds still otherwise', !qWake.bad.length && qWake.woke > 0 && qWake.still > 0, JSON.stringify(qWake));
const qPlan = run(`(() => { let n = 0, past = 0, bad = 0; for (let x = 1; x < 13; x++) for (let z = 1; z < 13; z++) for (let i = 0; i < 6; i++) { if (cheb([x, z], [6, 6]) < 2) continue; const e = placeQueen([6, 6], [x, z]); addPiece('pawn', [3, 6]); addPiece('pawn', [8, 8]); if (['3,6', '8,8'].includes(x + ',' + z)) continue;
  const o = queenPlan(e); if (!o) continue; n++; const l = o.path[o.path.length - 1]; if (cheb(l, [x, z]) !== 1 || o.path.some(q => ['3,6', '8,8'].includes(q.join())) || !o.path.every((q, k) => q[0] === 6 + (k + 1) * o.d[0] && q[1] === 6 + (k + 1) * o.d[1])) bad++; const beyond = (q, d) => cheb(q, [x, z]) === 1 && (q[0] - x) * d[0] + (q[1] - z) * d[1] > 0; if (beyond(l, o.d)) past++; else if (WAYS8.some(d => queenLine(e, d).some(q => beyond(q, d)))) bad++; } return { n, past, bad }; })()`);
check('queen: she flies along her line to a free square beside the player, just past them whenever there is room, never over a piece', qPlan.bad === 0 && qPlan.past > 0, JSON.stringify(qPlan));
const qRun = run(`(() => { const out = {}; for (const [name, hp] of [['slow', 8], ['fast', 4], ['twice', 2]]) { const e = placeQueen([6, 3], [6, 8], hp); const log = runQueen(e, 0, 4, () => { state.hurtAt = -9; }); const k = log.findIndex(l => l[0] === 'flee'), p = log.findIndex(l => l[0] === 'poise');
  out[name] = { modes: log.slice(0, k + 1).map(l => l[0]).join('>'), hp: state.hp, pause: +(log[k][1] - log[p][1]).toFixed(2), first: +log[p][1].toFixed(2) }; } return out; })()`);
check('queen: flies past, swings for 1, pauses a second, flies off; faster at 4 HP; at 2 HP the pass and swing come twice',
  qRun.slow.modes === 'queenTell>lunge>swing>poise>flee' && qRun.slow.hp === 4 && Math.abs(qRun.slow.pause - 1) < 0.05 && qRun.fast.modes === qRun.slow.modes && qRun.fast.first < 0.75 * qRun.slow.first && Math.abs(qRun.fast.pause - 1) < 0.05
  && /swing>queenTell>(lunge>)?swing>poise>flee$/.test(qRun.twice.modes) && qRun.twice.hp === 3, JSON.stringify(qRun));
const qArc = run(`(() => { const out = {}; for (const face of [[0, 1], [1, 1]]) for (const side of [1, -1]) for (const quick of [1, QUEEN_FAST]) { const hits = []; for (let x = 3; x <= 9; x++) for (let z = 3; z <= 9; z++) { if (x === 6 && z === 6) continue; const e = placeQueen([6, 6], [x, z]);
  Object.assign(e, { mode: 'swing', t0: 0, quick, side, face: phiOf(face), turnFrom: phiOf(face) }); runQueen(e, 0, 0.9, null); if (state.hp < 5) hits.push((x - 6) + ',' + (z - 6)); } out[[face, side, quick].join('/')] = hits.join(' '); } return out; })()`);
const qAll = f => { const o = []; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if ((x || z) && !(x === -f[0] && z === -f[1])) o.push(x + ',' + z); return o.join(' '); };
check('queen: her arc hits every square round her but the one straight behind, as marked', Object.entries(qArc).every(([k, v]) => v === qAll(k.split('/')[0].split(',').map(Number))), JSON.stringify(qArc));
const qParry = run(`(() => { const out = []; for (const quick of [1, QUEEN_FAST]) for (const d of WAYS8) for (const swing of [1, -1]) { let best = 0; for (const side of [1, -1]) for (const q of [1, 2]) { let ok = 0; for (let at = -0.3; at < 0.75; at += 0.03) {
  const e = placeQueen([6, 6], [6 - d[0], 6 - d[1]]); state.hp = 5; const f = phiOf([-d[0], -d[1]]); Object.assign(e, { mode: 'swing', t0: 0, quick, side: swing, face: f, turnFrom: f }); state.act = { kind: 'parry', side, q, t0: at };
  runQueen(e, 0, 0.85, t => { if (t < at) state.act = null; else state.act = { kind: 'parry', side, q, t0: at }; }); if (e.mode === 'poise' && e.blocked && state.hp === 5) ok++; } best = Math.max(best, ok); } out.push([quick, d.join(), swing, +(best * 0.03).toFixed(2)]); } return out; })()`);
check('queen: from every side a well-timed parry stops her swing', qParry.every(p => p[3] >= 0.15), JSON.stringify(qParry.map(p => p[3])));
const qStun = run(`(() => { const e = placeQueen([6, 6], [6, 8], 2); Object.assign(e, { left: 2, mode: 'swing', t0: 0, face: 0, side: 1, blocked: true, blockedAt: 0.5, stunUntil: 0.5 + STUN }); const log = runQueen(e, 0.5, 4); return { modes: log.map(l => l[0]).join('>'), open: log[1][1] - 0.5, want: STUN + QUEEN_PAUSE }; })()`);
check('queen: a parry stuns her, then the whole pause follows; it ends a double', qStun.modes.startsWith('poise>flee') && Math.abs(qStun.open - qStun.want) < 0.05, JSON.stringify(qStun));
const qFlee = run(`(() => { const dirs = new Set(), ns = new Set(); let bad = 0; for (let i = 0; i < 400; i++) { const e = placeQueen([6, 6], [6, 7]); addPiece('pawn', [9, 6]); const o = queenFlee(e); dirs.add(o.d.join()); ns.add(o.path.length); if (o.path.some(q => ['9,6', '6,7'].includes(q.join()))) bad++; } return { dirs: dirs.size, ns: [...ns].sort((a, b) => a - b).join(), bad }; })()`);
check('queen: she flies off a random way and distance, never over a piece or the player', qFlee.dirs === 7 && qFlee.bad === 0 && qFlee.ns.startsWith('2,3'), JSON.stringify(qFlee));
const q8 = run(`(() => { const e = placeQueen([6, 6], [6, 7]); return [1, 2, 3, 4, 5, 6, 7, 8].map(k => wound(e, k, k)).join(); })()`);
check('queen: eight hits bring her down', q8 === 'false,false,false,false,false,false,false,true', q8);
const qStart = run(`(() => { const L = LEVELS.find(L => L.name === "Queen's Riposte"), q = L.enemies.find(e => e.type === 'queen').sq, busy = new Set(L.enemies.filter(e => e.type !== 'queen').map(e => e.sq.join())); let near = false;
  for (const d of WAYS8) for (let x = q[0] + d[0], z = q[1] + d[1]; x >= 0 && z >= 0 && x < L.w && z < L.h && !busy.has(x + ',' + z); x += d[0], z += d[1]) if (cheb([x, z], L.start.sq) <= 1) near = true; return near; })()`);
check("queen: her stage starts the player out of her sight", qStart === false);
const burn = run(`(() => { const e = placeRook([12, 12], [6, 7]); e.rested = 99; addOil([6, 7], 0); const hp = {}; runRook(e, 0, 7.5, t => { for (const k of [0.9, 1.1, 1.9, 2.2, 5]) if (hp[k] === undefined && t >= k) hp[k] = state.hp; hp.last = state.oil.length; });
  return hp; })()`);
check('oil: standing in it costs 1 HP a second while it burns (2 s), nothing once slick, and it is gone after that', burn['0.9'] === 5 && burn['1.1'] === 4 && burn['1.9'] === 4 && burn['2.2'] === 3 && burn['5'] === 3 && burn.last === 0, JSON.stringify(burn));
const slow = run(`(() => { const time = at => { const e = placeRook([12, 12], [6, 7]); e.rested = 99; addOil([6, 7], 0); step(at); startHop('hop', at); let t = at; while (state.act && t < at + 5) { t += 1 / 120; step(t); } return +((t - at) / HOP).toFixed(2); };
  return { burning: time(1), slick: time(3), gone: time(8) }; })()`);
check('oil: a hop off a slick square is slowed; off a burning one or once it is gone, not', slow.slick > 1.7 && slow.slick < 1.8 && slow.burning < 1.05 && slow.gone < 1.05, JSON.stringify(slow));
const pips = run(`(() => { use('Crate Rooms'); const a = [pipSquare(0, 0), !pipSquare(3, 0), !pipSquare(-1, 0), !pipSquare(0, 3)];
  use('Islands'); a.push(!pipSquare(3, 0), pipSquare(2, 0)); return a; })()`);
check('danger pips show only on board squares: not off it, in a wall, half wall or pit', pips.every(Boolean), JSON.stringify(pips));
// ---- poker chips (design/combinations-and-chips.md) ----
const chips = run(`(() => { use('Sandbox'); SANDBOX_ON = false; applyTune(); clearEnemies(); state.phase = 'play'; state.dead = null; state.act = null;
  const out = {}, kill = (type, sq, now) => { dropChips({ type, sq }, now); };
  state.sq = [9, 9]; kill('brute', [4, 4], 0);
  const per = {}; for (const c of state.chips) per[c.sq.join()] = (per[c.sq.join()] ?? 0) + 1;
  out.brute = state.chips.length; out.red = state.chips.every(c => c.value === 5); out.near = state.chips.every(c => { const d = Math.max(Math.abs(c.sq[0] - 4), Math.abs(c.sq[1] - 4)); return d >= 1 && d <= 2 && walkable(...c.sq); });
  out.max2 = Object.values(per).every(n => n <= 2);
  stepChips(1); out.leftAlone = state.chips.length;
  const c0 = state.chips[0]; state.sq = [c0.sq[0] + 1, c0.sq[1]]; stepChips(1.05); out.nextDoor = !c0.pull;   // the square beside: too far now
  state.sq = c0.sq.slice(); stepChips(1.1); stepChips(1.11 + CHIP_PULL); out.picked = state.chipCount; out.left = state.chips.length;
  state.sq = [9, 9]; kill('pawn', [2, 2], 2); kill('armored', [2, 2], 2); out.pawnArmored = state.chips.length;
  stepChips(2 + CHIP_FADE - 0.1); out.beforeFade = state.chips.length; stepChips(2 + CHIP_FADE + 0.01); out.faded = state.chips.length;
  kill('checker', [2, 2], 9); kill('checker', [2, 2], 9); kill('checker', [2, 2], 9); out.checkers = state.chips.length;
  state.chips.length = 0; CHIP_DROP.armored = 7; kill('armored', [5, 5], 10); out.seven = state.chips.map(c => c.value).sort((a, b) => b - a).join(); CHIP_DROP.armored = 2; state.chips.length = 0;
  const before = chipTotal; bankChips(); out.banked = chipTotal - before; out.countAfterBank = state.chipCount;
  state.chipCount = 3; startLevel(10); out.restartLoses = state.chipCount === 0 && state.chips.length === 0 && chipTotal === before + 5;
  return out; })()`);
check('chips: a brute drops 5 (one red chip) 1-2 squares out; it stays till you step onto its square (not beside it), then is pulled in',
  chips.brute === 1 && chips.nextDoor && chips.picked === 5 && chips.near && chips.max2 && chips.red && chips.leftAlone === 1 && chips.left === 0, JSON.stringify(chips));
check('chips: pawn 1 + armored 2; left alone they go at the fade time', chips.pawnArmored === 3 && chips.beforeFade === 3 && chips.faded === 0);
check('chips: every other checker drops one', chips.checkers === 2);
check('chips: a drop is paid in the fewest chips (7 = red + 2 white)', chips.seven === '5,1,1', chips.seven);
check('chips: a win banks them; a restart loses the unbanked ones', chips.banked === 5 && chips.countAfterBank === 0 && chips.restartLoses);
// ---- the steel pawn, the Hard tier and the upgrade shop (design/shop-pause-steel.md) ----
const steel = run(`(() => { use('Sandbox'); SANDBOX_ON = false; applyTune(); clearEnemies(); state.sq = [6, 12];
  spawnEnemy('pawn', true, 0, true); const e = enemies.find(e => e.type === 'pawn' && e.steel && e.mode === 'drop'); e.mode = 'idle';
  const out = { hp: e.hp, w1: wound(e, 'a', 1), f1: e.flinchAt === 1, w2: wound(e, 'b', 1), w3: wound(e, 'c', 1),
    len: swingLength(e), pawnLen: swingLength({ type: 'pawn' }), pace: paceOf(e), dmg: dmgK(e), plainDmg: dmgK({ type: 'pawn' }),
    sword: enemySwingPose(windupOf(e) + 0.01, 1, windupOf(e)).slashing, pawnSword: enemySwingPose(windupOf(e) + 0.01, 1).slashing };
  out.hps = ['brute', 'knight', 'archer', 'spear', 'checker', 'armored'].map(t => t + ':' + maxHp({ type: t, steel: true })).join(' ');
  out.slots = TYPES.map(t => t + ':' + POOL.filter((p, i) => p === t && POOL_STEEL[i]).length).join(' ');
  out.bruteLen = swingLength({ boss: true, steel: true }) - swingLength({ boss: true }); out.bruteW = BRUTE_WINDUP;
  out.rider = riderWindup({ steel: true }) / riderWindup({});
  clearEnemies(); state.checkerKills = 0; spawnEnemy('archer', true, 0, true); const a = enemies.find(e => e.type === 'archer' && e.steel && e.mode === 'drop');
  state.chips = []; dropChips(a, 0); out.archerChips = state.chips.reduce((s, c) => s + c.value, 0);
  const hards = LEVELS.filter(L => !L.sandbox && L.enemies.length);
  out.hardAll = hards.every(L => L.hard && hardEnemies(L).every(d => d.steel) && hardEnemies(L).length === L.enemies.length && !L.enemies.some(d => d.steel));
  out.hardCount = hards.length; out.override = (() => { const L = { enemies: [{ type: 'pawn' }], hardEnemies: [{ type: 'brute', steel: true }] }; return hardEnemies(L)[0].type; })();
  out.tier = TIER; return out; })()`);
check('steel: a steel pawn has 3 HP (the first two cuts flinch it), 0.9× wind-up, 0.8× waits, double damage',
  steel.hp === 3 && !steel.w1 && steel.f1 && !steel.w2 && steel.w3 && Math.abs(steel.len - steel.pawnLen + 0.1 * run('ENEMY_WINDUP')) < 1e-9
  && steel.pace === 0.8 && steel.dmg === 2 && steel.plainDmg === 1 && steel.sword && !steel.pawnSword, JSON.stringify(steel));
check('steel: +2 HP for every type (brute 5, knight 8, the rest 3); tells ×0.9 for the brute and the rider',
  steel.hps === 'brute:5 knight:8 archer:3 spear:3 checker:3 armored:3' && Math.abs(steel.bruteLen + 0.1 * steel.bruteW) < 1e-9 && Math.abs(steel.rider - 0.9) < 1e-9, JSON.stringify(steel));
check('steel: the Sandbox bakes steel slots of every type; a steel archer drops double', /pawn:[1-9].*archer:[1-9].*brute:[1-9].*spear:[1-9].*checker:[1-9].*armored:[1-9]/.test(steel.slots) && steel.archerChips === 2, JSON.stringify(steel));
check('Hard: every level with enemies has one, all steel by default; a level can give its own Hard layout', steel.hardAll && steel.hardCount >= 5 && steel.override === 'brute' && steel.tier === 'normal', JSON.stringify(steel));
const up = run(`(() => { use('First Steps'); SANDBOX_ON = false;
  const snap = () => ({ hp: PLAYER_HP, st: STAMINA, refill: STAMINA_REFILL, arc: ARC, k: SWORD_K, swing: DURATION.swing, slashEnd: tOf('swing', 0.55),
    parryWin: (PHASES.parry[1] - PHASES.parry[0]) * PARRY, parryOn: PHASES.parry[0] * PARRY, stun: STUN, magnet: CHIP_MAGNET, fade: CHIP_FADE, blink: CHIP_BLINK,
    tip: (() => { const p = pose(0); const a = bladePoint(p, BLADE[1]), g = add([p.x, p.y, p.z], mv(p.A, p.grip)); return Math.hypot(a[0] - g[0], a[1] - g[1], a[2] - g[2]); })() });
  applyTune(); const a = snap();
  for (const T of UPGRADES) upg[T.key] = T.prices.length; applyTune(); const b = snap();
  let inv = 0; for (let u = 0; u <= 1; u += 0.05) inv = Math.max(inv, Math.abs(uOf('swing', tOf('swing', u)) - u));
  use('Sandbox'); SANDBOX_ON = true; applyTune(); const sb = snap();   // the Sandbox plays without them
  for (const T of UPGRADES) upg[T.key] = 0; SANDBOX_ON = false; applyTune(); const c = snap();
  return { a, b, sb, c, inv, tracks: UPGRADES.map(T => T.key + ':' + T.prices.length).join(' ') }; })()`);
const near = (x, y) => Math.abs(x - y) < 1e-6, { a: u0, b: u1 } = up;
check('upgrades: 10 tracks with 3, 2, 6, 5, 5, 2, 5, 5, 4, 4 tiers', up.tracks === 'hp:3 stamina:2 refill:6 length:5 arc:5 cooldown:2 parry:5 stun:5 magnet:4 linger:4', up.tracks);
check('upgrades maxed: 6 HP, 5 stamina, 5 s refill, +25% blade, +30% arc, +0.5 s stun, +1 square magnet, +4 s linger',
  u1.hp === 6 && u1.st === 5 && u1.refill === 5 && near(u1.tip / u0.tip, 1.25) && near(u1.arc / u0.arc, 1.3) && near(u1.stun - u0.stun, 0.5) && near(u1.magnet - u0.magnet, 1) && u1.fade === u0.fade + 4 && u1.blink === u1.fade - 2, JSON.stringify(up));
check('upgrades: sword cooldown takes 30% off the recovery only (the slash ends at the same time); parry window +100 ms from the same start',
  near(u0.swing - u1.swing, 0.3 * 0.45 * run('SWING')) && near(u0.slashEnd, u1.slashEnd) && up.inv < 1e-9 && near(u1.parryWin - u0.parryWin, 0.1) && near(u1.parryOn, u0.parryOn));
check('upgrades: none in the Sandbox; all back to the defaults with none bought', up.sb.hp === u0.hp && near(up.sb.tip, u0.tip) && JSON.stringify(up.c) === JSON.stringify(u0));
const deathMenu = run(`(() => { use('First Steps'); let called = 0; const keep = onDeathMenu; onDeathMenu = () => called++;
  const p = pose(0); killPlayerBy(null, 0, p, null, 0, arrowCut([p.x, 0, p.z], p.phi, [0, 0, 1], 0));
  step(DEATH_MENU - 0.05); const early = called; step(DEATH_MENU + 0.05); onDeathMenu = keep; return { early, called }; })()`);
check('death: the pause menu opens after the death animation (DEATH_MENU), not straight away', deathMenu.early === 0 && deathMenu.called === 1, JSON.stringify(deathMenu));
// ---- badges (design/badges.md) ----
const badges = run(`(() => { globalThis.showBanner = () => {}; for (const k in badgeStore) delete badgeStore[k];
  const win = (opts) => { use('First Steps'); step(0); Object.assign(state, { taken: opts.kills, chipCount: 0 }); if (opts.hurt) { state.hp -= 1; step(0.5); }
    state.sq = LV.goal.sq.slice(); state.act = null; state.dead = null; checkGoal(opts.at); return { got: state.badgeResult.list.filter(b => b.state === 'got').map(b => b.key).join(), bonus: state.badgeResult.bonus, chips: state.chipCount }; };
  const out = { lockedBefore: !hardOpen(LEVELS[0]) };
  out.a = win({ kills: 2, hurt: true, at: 30 });            // just a clear: hurt, 2 of 3, too slow
  out.unlocked = hardOpen(LEVELS[0]);
  out.b = win({ kills: 3, hurt: false, at: 10 });           // everything; Clear already paid
  out.c = win({ kills: 3, hurt: false, at: 10 });           // again: no bonus
  out.timer = (() => { use('Turn the Blade'); state.freshLevel = true; startLevel(0); const a = state.runStart; step(INTRO_ZOOM / 2); const b = state.runStart; step(INTRO_ZOOM + 0.1); return [a, b, state.runStart]; })();
  out.all = LEVELS.every(L => L.sandbox ? !hasBadges(L) : hasBadges(L) && swiftTarget(L, 'normal') < swiftTarget(L, 'hard') && swiftTarget(L, 'hard') < Infinity);
  return out; })()`);
check('badges: Hard locked until a Normal clear; Clear pays 5 once; Flawless, Sweep and Swift pay 10, 10, 15 the first time; the clock starts after the intro zoom; every level but the Sandbox, with Normal and Hard Swift targets',
  badges.lockedBefore && badges.a.got === 'clear' && badges.a.bonus === 5 && badges.unlocked && badges.b.got === 'clear,flawless,sweep,swift' && badges.b.bonus === 35 && badges.b.chips === 0
  && badges.c.bonus === 0 && badges.timer[0] === null && badges.timer[1] === null && badges.timer[2] > 0 && badges.all, JSON.stringify(badges));
// ---- the king (Jordan, 2026-12-25) ----
run(`this.kingUp = function (you) { use('Long Live the King'); prevT = 0; enemies.find(e => e.type === 'king' && !e.steel).mode = 'drop'; step(0); state.sq = you ?? [5, 6]; state.hp = 9; return enemies.find(e => e.type === 'king' && !e.steel); };
this.prevT = 0;
this.runKing = function (e, t0, t1, each, dt = 1 / 30) { for (let t = t0; t <= t1 + 1e-9; t += dt) { step(t); checkEnemyHits(prevT, t, null, null); stepOil(prevT, t, null, null); prevT = t; if (each) each(t); } };
this.outNow = t => enemies.filter(o => o.type === t && o.def?.sealed && o.mode !== 'off' && o.mode !== 'dying').length;
this.cullKing = keep => { for (const o of enemies) if (o.def?.sealed && !keep) Object.assign(o, { mode: 'off', def: null }); };`);
const kSleep = run(`(() => { const e = kingUp(); runKing(e, 0, 20); return [e.mode, enemies.filter(o => o.mode !== 'off').length, state.hp, state.sq.join()].join(); })()`);
check('king: asleep he does nothing, even with the player beside him', kSleep === 'sleep,1,9,5,6', kSleep);
const kEdge = run(`(() => { const bad = []; for (let x = 4; x <= 6; x++) for (let z = 4; z <= 6; z++) { if (x === 5 && z === 5) continue; const e = kingUp([x, z]); wound(e, 'a', 0.1); const [a, b] = state.sq, edge = a === 0 || a === 10 || b === 0 || b === 10 || a === 5 && b === 1;
  if (!edge || Math.sign(a - 5) !== x - 5 || Math.sign(b - 5) !== z - 5 || e.hp !== 5 || e.mode !== 'idle' || state.hp !== 9) bad.push([x, z, a, b, e.hp, e.mode].join()); } return bad; })()`);
check('king: the first hit wakes him, costs him nothing, and throws the player to the edge from all eight sides (the goal\'s square aside)', !kEdge.length, JSON.stringify(kEdge));
const kFull = run(`(() => { const e = kingUp([5, 6]); for (let z = 7; z <= 10; z++) Object.assign(enemies.filter(o => o.type === 'pawn' && !o.steel)[z - 7], { mode: 'idle', sq: [5, z], dir: [0, 1], wait: 99, def: { still: true } }); wound(e, 'a', 0.1); return state.sq.join(); })()`);
check('king: with every square on the way taken, the player stays where they are', kFull === '5,6', kFull);
const kWaves = run(`(() => { const e = kingUp(), out = [], KE = KING_EVERY; KING_EVERY = 1e9; let t = 0.1, dead = false; state.hp = 1e6;
  for (let n = 1; n <= 6; n++) { state.sq = [5, 6]; dead = wound(e, 'h' + n, t); if (dead) { out.push('dead'); break; } e.cad = 1e9; e.rested = 1e9; runKing(e, t, t + 2.2, () => { state.hurtAt = 1e9; }); t += 2.3;
    out.push(e.hp + ':' + ['pawn', 'captain', 'knight', 'bishop', 'rook'].map(outNow).join('')); if (n === 4) { const b = enemies.filter(o => o.type === 'bishop' && o.def?.sealed); out.push('colours ' + new Set(b.map(o => (o.def.sq[0] + o.def.sq[1]) % 2)).size); } cullKing(); }
  KING_EVERY = KE; return out.join(' '); })()`);
check('king: hits two to five bring four pawns and a captain, two knights, two bishops (one on each colour), two rooks; the sixth kills', kWaves === '5:00000 4:41000 3:00200 2:00020 colours 2 1:00002 dead', kWaves);
const kRow = run(`(() => { const bad = [], see = {}; for (let x = 4; x <= 6; x++) for (let z = 4; z <= 6; z++) for (const steel of [false, true]) { if (x === 5 && z === 5) continue; const e = kingUp([x, z]); wound(e, 'a', 0.1); e.cad = 1e9; state.sq = [x, z]; e.queue = []; wound(e, 'b', 0.2); const you = state.sq.slice(); step(0.25);
  const d = [x - 5, z - 5], s = enemies.filter(o => o.mode === 'seal'), k = o => (o.sq[0] - 5) * d[0] + (o.sq[1] - 5) * d[1], w = o => (o.sq[0] - 5) * d[1] - (o.sq[1] - 5) * d[0], n = d[0] && d[1] ? 2 : 1;
  const row = s.sort((a, b) => w(a) - w(b)), D = cheb(you, e.sq); see[d] = [you.join(), ...row.map(o => o.type[0] + o.sq.join())].join(' ');
  if (row.map(o => o.type).join() !== 'pawn,pawn,captain,pawn,pawn' || new Set(row.map(k)).size !== 1 || k(row[0]) !== 2 * n || row.some((o, i) => w(o) !== (i - 2) * n) || D < 4) bad.push(see[d]); } return { bad, down: see['0,1'], corner: see['1,1'] }; })()`);
check('king: the second hit\'s row of five stands across the way from him to the player, two squares out, the captain in the middle, from all eight sides', !kRow.bad.length, JSON.stringify(kRow));
const kRowTaken = run(`(() => { const e = kingUp([5, 6]); wound(e, 'a', 0.1); e.cad = 1e9; for (const [i, q] of [[0, [4, 7]], [1, [5, 7]]]) Object.assign(enemies.filter(o => o.type === 'spear' && !o.steel)[i], { mode: 'idle', sq: q, dir: [0, 1], wait: 99, def: { still: true } }); state.sq = [5, 6]; wound(e, 'b', 0.2); step(0.25); return enemies.filter(o => o.mode === 'seal').map(o => o.type[0] + o.sq.join()).sort().join(' '); })()`);
check('king: with pieces in the way the row forms a square further out', kRowTaken === 'c5,8 p3,8 p4,8 p6,8 p7,8', kRowTaken);
// ---- the knight without a rider (Jordan, 2026-12-25): exactly what is left once a rider is knocked off ----
const horse = run(`(() => { LV = LEVELS.find(L => L.sandbox); startLevel(0); clearEnemies(); state.sq = [6, 12]; const out = []; for (const steel of [false, true]) { const mk = type => { clearEnemies(); spawnEnemy(type, true, 0, steel); const e = enemies.find(e => e.type === 'knight' && e.steel === steel); Object.assign(e, { mode: 'idle', t0: 1, sq: [6, 6] }); return e; };
  const hurt = e => { const seen = []; for (let n = 1; n < 9; n++) { e.mode = 'idle'; const dead = wound(e, 'h' + n + Math.random(), n); seen.push([e.hp, e.mounted, knightPace(e), dead].join('/')); if (dead) break; } return seen; };
  const a = hurt(mk('knight')), e = mk('horse'), start = [e.hp, maxHp(e), e.mounted, knightPace(e), !!e.riderFall].join('/'), b = hurt(e); out.push([start, b.join(' ') === a.slice(-3).join(' ') && b.length === 3].join()); } return out.join(' '); })()`);
check('knight without a rider: 3 HP, no rider to fall, the pace of an unseated one, and from there on the same as one; steel too', horse === '3/3/false/0.75/false,true 3/3/false/0.75/false,true', horse);
const kHorses = run(`(() => { const e = kingUp(); wound(e, 'a', 0.1); wound(e, 'b', 0.2); e.queue = []; e.cad = 1e9; wound(e, 'c', 0.3); runKing(e, 0.3, 2.2, () => { state.hurtAt = 1e9; e.cad = 1e9; }); const h = enemies.filter(o => o.type === 'knight' && o.def?.sealed); return h.map(o => [o.hp, o.mounted, o.def.riderless].join()).join(' '); })()`);
check('king: his knights come without riders', kHorses === '3,false,true 3,false,true', kHorses);
const kCad = run(`(() => { const types = new Set(); let most = 0, near = 0, n = 0, facing = 0, seen = new Set(); for (let r = 0; r < 12; r++) { const e = kingUp(); state.hp = 1e6; wound(e, 'a', 0); runKing(e, 0, 40, t => { state.hurtAt = 1e9; const out = enemies.filter(o => o.def?.trickle && o.mode !== 'off' && o.mode !== 'dying'); most = Math.max(most, out.length);
    for (const o of out) { types.add(o.type); if (o.mode === 'seal' && o.t0 === t) { n++; if (cheb(o.sq, state.sq) < 3 || cheb(o.sq, e.sq) < 2) near++; } if (o.mode === 'drop' && o.t0 === t) { const d = [state.sq[0] - o.sq[0], state.sq[1] - o.sq[1]]; if (d[0] * o.dir[0] + d[1] * o.dir[1] > 0) facing++; else facing -= 99; } } }); }
  return { types: [...types].sort().join(), most, near, n, facing }; })()`);
check('king: he keeps calling pawn pieces, up to the cap, clear of the player and himself, each facing the player as it rises', kCad.types === 'armored,checker,pawn,spear' && kCad.most === 6 && kCad.near === 0 && kCad.facing > 30, JSON.stringify(kCad));
const kMarch = run(`(() => { let from = 0, to = 0, n = 0; for (let r = 0; r < 60; r++) { const e = kingUp([5, 10]); state.hp = 1e6; wound(e, 'a', 0); e.cad = 1e9; summon(e, { type: 'pawn' }, 0); const o = enemies.find(o => o.mode === 'seal'), d0 = Math.abs(o.sq[0] - state.sq[0]) + Math.abs(o.sq[1] - state.sq[1]); runKing(e, 0, 14, () => { state.hurtAt = 1e9; e.cad = 1e9; }); const d1 = Math.abs(o.sq[0] - state.sq[0]) + Math.abs(o.sq[1] - state.sq[1]); from += d0; to += d1; n++; } return { from: from / n, to: to / n }; })()`);
check('king: a pawn he calls marches at the player and closes in', kMarch.to < 0.5 * kMarch.from, JSON.stringify(kMarch));
const kFist = run(`(() => { const out = []; for (const dt of [1 / 30, 1 / 60]) for (const spin of [1, -1]) { const hit = []; for (let x = 3; x <= 7; x++) for (let z = 3; z <= 7; z++) { if (x === 5 && z === 5) continue; const e = kingUp([x, z]); Object.assign(e, { mode: 'fist', t0: 0, spin, wokeAt: 0, struck: false, cad: 1e9 }); runKing(e, 0, 0.6, null, dt); if (state.hp === 7) hit.push((x - 5) + ',' + (z - 5)); else if (state.hp !== 9) hit.push('twice'); } out.push(hit.join(' ')); } return [...new Set(out)]; })()`);
check('king: the fists hit all eight squares round him and no others, once, for 2', kFist.length === 1 && kFist[0] === '-1,-1 -1,0 -1,1 0,-1 0,1 1,-1 1,0 1,1', JSON.stringify(kFist));
const kTell = run(`(() => { const e = kingUp([5, 10]); wound(e, 'a', 0); e.cad = 1e9; const log = []; let was = ''; runKing(e, 0, 4, t => { e.cad = 1e9; if (t > 1 && t < 1.04) state.sq = [6, 6]; if (e.mode !== was) log.push([was = e.mode, +t.toFixed(2)].join('@')); }); return log.join(' ') + ' hp' + state.hp; })()`);
check('king: beside him, the player gets a tell, then the spin, then a rest', /fistTell@1\.\d+ fist@1\.7\d* idle@2\.[23]\d* fistTell@3\.[78]\d*/.test(kTell), kTell);
const kFly = run(`(() => { const e = kingUp([5, 6]); wound(e, 'a', 1); const s = [1.05, 1.2, 1 + state.knock.dur + 0.05].map(dashing), z = [1, 1 + state.knock.dur].map(t => +pose(t).z.toFixed(2)); return { s, dur: +state.knock.dur.toFixed(2), z }; })()`);
check('king: nothing can hurt the player while they are thrown', kFly.s.join() === 'true,true,false' && Math.abs(kFly.z[1] - kFly.z[0] - 5.2) < 0.02, JSON.stringify(kFly));
const kFalls = run(`(() => { const e = kingUp(); state.hp = 1e6; wound(e, 'a', 0); runKing(e, 0, 9, () => { state.hurtAt = 1e9; }); const up = enemies.filter(o => o.def?.sealed && o.mode !== 'off').length, lit = goalLit(); state.taken = 5; const lit5 = goalLit(); kingFalls(e, 9); e.mode = 'dying'; return { up, lit, lit5, left: enemies.filter(o => LIVE.includes(o.mode) || o.mode === 'seal').length, after: goalLit(), solid: solid(5, 5) }; })()`);
check('king: the goal opens only when he falls, and his minions fall with him', kFalls.up > 0 && kFalls.lit && kFalls.lit5 && kFalls.left === 0 && !kFalls.after && !kFalls.solid, JSON.stringify(kFalls));
const kLong = run(`(() => { const e = kingUp(); let t = 0.1, bad = 0; state.hp = 1e6; for (let n = 0; n < 5; n++) { state.sq = [5, 6]; if (n < 5) wound(e, 'h' + n, t); runKing(e, t, t + 20, () => { state.hurtAt = 1e9; const s = new Set(); for (const o of enemies) { if (['off', 'dying'].includes(o.mode)) continue; if (o !== e && same(o.sq, e.sq)) bad++; const k = o.sq.join(); if (s.has(k)) bad++; s.add(k); } }); t += 20.03; } return { hp: e.hp, bad, types: [...new Set(enemies.filter(o => o.mode !== 'off').map(o => o.type))].sort().join() }; })()`);
check('king: a hundred seconds with everything out: no two pieces share a square, nothing stands on or passes his throne, and his own rooks and oil leave him alone', kLong.hp === 1 && kLong.bad === 0, JSON.stringify(kLong));
// ---- the napoleonics (Jordan, 2026-12-25) ----
run(`this.placeNap = function (type, sq, you, awake = true, steel = false) { LV = LEVELS.find(L => L.sandbox); if (state.level !== 'nap') { startLevel(0); state.level = 'nap'; } clearEnemies(); state.phase = 'play'; state.introUntil = 0;
  Object.assign(state, { sq: you.slice(), phi: 0, act: null, dead: null, hp: 9, hurtAt: -9, knock: null, staggerUntil: 0 }); clearQueue();
  const e = enemies.find(e => e.type === type && !!e.steel === steel); Object.assign(e, { mode: 'idle', sq: sq.slice(), dir: [0, 1], face: phiOf([0, 1]), turnFrom: phiOf([0, 1]), t0: 0, wait: 0, rested: 0, reload: 0, nextBomb: 0, stunUntil: 0, blocked: false, line: null, firedAt: -9, flinchAt: -9, hitBy: null, def: { type, sq, dir: [0, 1], still: true } }); e.hp = maxHp(e); if (!awake) e.mode = 'cloaked'; return e; };
this.runNap = function (t0, t1, each, dt = 1 / 30) { let prev = t0; for (let t = t0; t < t1; t += dt) { if (each) each(t); step(t); checkEnemyHits(prev, t, null, null); stepArrows(prev, t, null, null); stepBombs(t, null, null); prev = t; } };`);
const nWake = run(`(() => { const out = []; for (const type of NAPS) { const woke = []; for (let d = 1; d <= 4; d++) for (const [a, b] of [[0, 1], [1, 1], [1, 0]]) { const e = placeNap(type, [6, 6], [6 + a * d, 6 + b * d], false); runNap(0, 0.2); if (e.mode !== 'cloaked') woke.push(d); }
  const e = placeNap(type, [6, 6], [6, 11], false); runNap(0, 20); const still = e.mode + e.sq; state.sq = [6, 8]; const log = []; runNap(20, 23, () => { if (log[log.length - 1] !== e.mode) log.push(e.mode); });
  out.push([type, maxHp(e), woke.join(''), still, log.slice(0, 3).join('>')].join(' ')); } return out; })()`);
check('napoleonics: 1, 2 and 3 HP; cloaked and dormant until the player is within two squares, then the reveal, then they fight',
  ['ranger 1', 'engineer 2', 'quartermaster 3'].every((s, i) => nWake[i].startsWith(s + ' 111222 cloaked6,6 cloaked>reveal>')), JSON.stringify(nWake));
const nRanger = run(`(() => { let far = 0, bent = 0, hit = 0, n = 0, bad = []; const hp = new Set(); for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === 6 && z === 6) continue; for (const dt of [1 / 30, 1 / 60]) { const e = placeNap('ranger', [6, 6], [x, z]), from = e.sq.slice(); let land = null; const claims = [];
  runNap(0, 1.4, () => { if (e.mode === 'dart') land = e.path[e.path.length - 1]; }, dt); land ??= e.sq; const d = [land[0] - 6, land[1] - 6]; if (d[0] && d[1]) bent++; far = Math.max(far, cheb(land, from)); if (state.sq.join() !== x + ',' + z) bad.push('moved ' + [x, z]);
  const reach = Math.min(Math.abs(x - 6), Math.abs(z - 6)) <= 1 && cheb([x, z], [6, 6]) <= 4; n += reach; if (state.hp < 9) { hit++; hp.add(state.hp); } if (reach !== state.hp < 9) bad.push([x, z, state.hp].join()); } } return { far, bent, hit, n, hp: [...hp].join(), bad: bad.slice(0, 9) }; })()`);
check('ranger: it dashes at most three squares in a straight line, and its dagger hits a player it can get beside, for 1, once', nRanger.far === 3 && !nRanger.bent && !nRanger.bad.length && nRanger.hit === nRanger.n && nRanger.hp === '8', JSON.stringify(nRanger));
const nDagger = run(`(() => { const out = {}; for (const d of WAYS8) { const others = []; for (const q of WAYS8) for (const side of [1, -1]) { const e = placeNap('ranger', [6, 6], [6 + d[0], 6 + d[1]]); napSwing(e, 0); e.side = side; state.sq = [6 + q[0], 6 + q[1]]; runNap(0, napSwingLength(e)); if (state.hp < 9) others.push(q.join()); } out[d] = [...new Set(others)]; } return Object.entries(out).filter(([d, o]) => o.length !== 1 || o[0] !== d); })()`);
check('ranger: the dagger\'s small arc reaches the square it is swung at and no other (the marked one)', !nDagger.length, JSON.stringify(nDagger));
const nSaber = run(`(() => { const bad = []; let least = 9, most = 0, hp = new Set(); for (const d of WAYS8) { let e, hit = new Set(), marked; for (const q of WAYS8) for (const side of [1, -1]) { e = placeNap('quartermaster', [6, 6], [6 + d[0], 6 + d[1]]); napSwing(e, 0); e.side = side; marked = e.line.map(m => (m[0] - 6) + ',' + (m[1] - 6)); state.sq = [6 + q[0], 6 + q[1]]; runNap(0, napSwingLength(e)); if (state.hp < 9) { hit.add(q.join()); hp.add(state.hp); } }
  least = Math.min(least, hit.size); most = Math.max(most, hit.size); if ([...hit].sort().join(' ') !== marked.sort().join(' ')) bad.push([d.join(), [...hit].sort().join(' '), marked.join(' ')]); } return { bad, least, most, hp: [...hp].join() }; })()`);
check('quartermaster: the saber sweeps five squares, just the marked ones, for 2', !nSaber.bad.length && nSaber.least === 5 && nSaber.most === 5 && nSaber.hp === '7', JSON.stringify(nSaber));
const nQm = run(`(() => { const bad = [], n = { saber: 0, pistol: 0, walk: 0 }; for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === 6 && z === 6) continue; const e = placeNap('quartermaster', [6, 6], [x, z]); let first = null; runNap(0, 1.2, () => { if (!first && e.mode !== 'idle') first = e.mode; }); const v = [Math.abs(x - 6), Math.abs(z - 6)], c = Math.max(...v), line = !v[0] || !v[1] || v[0] === v[1];
  const want = c <= 1 ? 'swing' : line && c <= 4 ? 'level' : 'hop', hp = c <= 1 ? 7 : want === 'level' ? 8 : 9; n[{ swing: 'saber', level: 'pistol', hop: 'walk' }[want]]++; if (first !== want || state.hp !== hp) bad.push([x, z, first, state.hp].join()); } return { bad: bad.slice(0, 8), n }; })()`);
check('quartermaster: the saber beside the player, the pistol (1 damage) on a line up to four squares off, else it moves', !nQm.bad.length && nQm.n.saber === 8 && nQm.n.pistol === 24, JSON.stringify(nQm));
const nRange = run(`(() => { const e = placeNap('quartermaster', [6, 6], [6, 10]); e.aim = [0, 1]; const out = []; for (const d of [4, 5]) for (const w of [[0, 1], [1, 1]]) { arrows.length = 0; state.hp = 9; state.hurtAt = -9; state.sq = [6 + w[0] * d, 6 + w[1] * d]; e.aim = w; e.mode = 'cloaked'; fireBullet(e, 0); e.def = {}; let prev = 0; for (let t = 0; t < 1; t += 1 / 30) { stepArrows(prev, t, null, null); prev = t; } out.push(state.hp + '/' + arrows.length); } return out.join(' '); })()`);
check('quartermaster: the bullet carries four squares and no further', nRange === '8/0 8/0 9/0 9/0', nRange);
const nParry = run(`(() => { const out = []; for (const w of [[0, 1], [1, 1], [1, 0]]) for (const side of [1, -1]) { let ok = 0; for (let at = 0.4; at < 0.95; at += 0.025) { const e = placeNap('quartermaster', [6, 6], [6 + 3 * w[0], 6 + 3 * w[1]]); state.phi = phiOf([-w[0], -w[1] || 0]); let p = false; runNap(0, 1.3, t => { if (!p && t >= at) { p = true; state.act = { kind: 'parry', side, q: 1, t0: at }; } }); if (e.hp === 2 && state.hp === 9) ok++; } out.push(ok); } return out; })()`);
check('quartermaster: a parried shot goes back and hurts him', nParry.every(n => n >= 4), JSON.stringify(nParry));
const nAway = run(`(() => { let ok = 0; for (let at = 0.4; at < 0.95; at += 0.025) { const e = placeNap('quartermaster', [6, 6], [6, 9]); state.phi = phiOf([0, 1]); let p = false; runNap(0, 1.3, t => { if (!p && t >= at) { p = true; state.act = { kind: 'parry', side: 1, q: 1, t0: at }; } }); if (state.hp === 9) ok++; } return ok; })()`);
check('quartermaster: a parry facing away doesn\'t stop the shot', nAway === 0, String(nAway));
const nSabP = run(`(() => { let ok = 0; for (let at = 0.2; at < 0.7; at += 0.025) { const e = placeNap('quartermaster', [6, 6], [6, 7]); state.phi = phiOf([0, -1]); let p = false; runNap(0, 1.1, t => { if (!p && t >= at) { p = true; state.act = { kind: 'parry', side: 1, q: 1, t0: at }; } }); if (e.stunUntil > 0 && state.hp === 9) ok++; } return ok; })()`);
check('quartermaster: the saber can be parried, which stuns him', nSabP >= 4, String(nSabP));
const nBomb = run(`(() => { const bad = [], rolls = new Set(); let threw = 0, hurt = 0; for (let x = 0; x < 14; x++) for (let z = 0; z < 14; z++) { if (x === 6 && z === 6) continue; const e = placeNap('engineer', [6, 6], [x, z]); let b = null, boom = null; runNap(0, 14, t => { if (!b && state.bombs.length) { b = state.bombs[0]; e.mode = 'cloaked'; e.sq = [0, 13]; if (x < 3 && z > 10) e.sq = [13, 0]; } if (b?.boom && boom === null) boom = t; });
  if (!b) { if (cheb([x, z], [6, 6]) <= 2) bad.push('none ' + [x, z]); continue; } threw++; rolls.add(b.n); if (boom === null) { threw--; continue; } const v = [b.sq[0] - b.from[0], b.sq[1] - b.from[1]]; if (v[0] && v[1] && Math.abs(v[0]) !== Math.abs(v[1]) || Math.abs(boom - b.t0 - b.n * BOMB_SQ - 2) > 0.07 || state.hp !== 8) bad.push([x, z, b.n, state.hp, boom - b.t0].join()); } return { bad: bad.slice(0, 6), threw, rolls: [...rolls].sort().join() }; })()`);
check('engineer: he rolls a bomb one or two squares, straight or diagonally, so its blast covers the player; it goes off 2 s after it stops, 1 damage', !nBomb.bad.length && nBomb.rolls === '1,2', JSON.stringify(nBomb));
const nBlast = run(`(() => { const hit = [], foes = []; for (let x = 4; x <= 8; x++) for (let z = 4; z <= 8; z++) { placeNap('engineer', [0, 0], [x, z]).mode = 'cloaked'; const b = () => state.bombs = [{ k: 0, from: [6, 5], d: [0, 1], n: 1, sq: [6, 6], t0: 0, goes: 1, boom: null }]; b(); stepBombs(1, null, null); if (state.hp === 8) hit.push([x, z].join()); state.sq = [0, 5]; const o = enemies.find(o => o.type === 'brute' && !o.steel); Object.assign(o, { mode: 'idle', sq: [x, z], dir: [0, 1], t0: 0, hp: 3, def: { still: true } }); b(); stepBombs(1, null, null); if (o.hp === 2) foes.push([x, z].join()); else if (o.hp !== 3) foes.push('?'); } 
  const e = placeNap('engineer', [6, 6], [0, 0]); state.bombs = [{ k: 0, from: [6, 5], d: [0, 1], n: 1, sq: [6, 6], t0: 0, goes: 1, boom: null }]; stepBombs(1, null, null); return { n: hit.length, same: hit.join(' ') === foes.join(' '), first: hit[0], own: e.hp }; })()`);
check('engineer: the blast covers the bomb\'s square and the eight round it, for the player and other enemies alike, but not engineers', nBlast.n === 9 && nBlast.same && nBlast.first === '5,5' && nBlast.own === 2, JSON.stringify(nBlast));
const nWander = run(`(() => { const ways = new Set(); for (let r = 0; r < 8; r++) { const e = placeNap('engineer', [6, 6], [13, 13]); e.nextBomb = 1e9; let was = e.mode; runNap(0, 25, () => { if (e.mode === 'hop' && was !== 'hop') ways.add(e.mv.join()); was = e.mode; }); } return ways.size; })()`);
check('engineer: he wanders in every direction', nWander === 8, String(nWander));
const nCrowd = run(`(() => { const e0 = placeNap('ranger', [2, 2], [7, 7]); let clash = 0, stuck = {}, hurt = 0; let i = 0; for (const o of enemies.filter(o => isNap(o.type))) Object.assign(o, { mode: 'drop', sq: [2 + (i % 5) * 2, 2 + 8 * Math.floor(i++ / 5)], dir: [0, 1], t0: 0, stunUntil: 0, hp: 1e6, hitBy: null, rested: 0, def: { type: o.type, still: true } });
  runNap(0, 1); for (const o of enemies) if (o.mode === 'cloaked') napWakes(o, 1); const modes = {}; runNap(1, 90, t => { state.hp = 9; if (Math.floor(t * 30) % 45 === 0) { const q = [state.sq[0] + anyOf([-1, 0, 1]), state.sq[1] + anyOf([-1, 0, 1])]; if (walkable(...q) && !enemySquares().has(sqKey(...q))) state.sq = q; } const live = enemies.filter(o => LIVE.includes(o.mode)); const s = live.map(o => o.sq.join()); if (new Set([...s, state.sq.join()]).size !== s.length + 1) clash++; for (const o of live) { (modes[o.type] ??= new Set()).add(o.mode); if (!walkable(...o.sq)) clash++; } }); state.level = null; return { clash, modes: Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, [...v].join()])) }; })()`);
check('napoleonics: ninety seconds with ten of them: no two share a square, and each uses all it has', nCrowd.clash === 0 && /dart/.test(nCrowd.modes.ranger) && /lob/.test(nCrowd.modes.engineer) && /level/.test(nCrowd.modes.quartermaster) && /swing/.test(nCrowd.modes.quartermaster), JSON.stringify(nCrowd));
// ---- the marsh (Jordan, 2026-12-25): its ponds are pits ----
const marsh = run(`(() => { use('Still Waters'); const L = LV, open = L.cells.filter(([x, z]) => walkable(x, z) || isGoal(x, z)).map(q => q.join()), seen = new Set([L.start.sq.join()]), q = [L.start.sq];
  while (q.length) { const [x, z] = q.shift(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [x + a, z + b], k = n.join(); if (!seen.has(k) && open.includes(k)) { seen.add(k); q.push(n); } } }
  const near = L.enemies.filter(e => cheb(e.sq, L.start.sq) <= NAP_WAKE).length, count = NAPS.map(t => L.enemies.filter(e => e.type === t).length).join(), rect = new Set(L.grid.map(r => r.length)).size;
  clearEnemies(); state.dead = null; state.act = null; state.stamina = 2;
  const go = (kind, sq, phi) => { state.act = null; state.stamina = 2; state.sq = sq; state.phi = phi; const ok = startHop(kind, 0); state.act = null; return ok; };
  const hopIn = go('hop', [1, 5], phiOf([1, 0])), over1 = go('dash', [1, 5], phiOf([1, 0])), over2 = go('dash', [0, 3], phiOf([1, 0]));
  return { all: seen.size === open.length, near, count, rect, hopIn, over1, over2 }; })()`);
check('Still Waters: two of each napoleonic, none near enough to wake at the start; every square can be hopped to; a dash crosses one square of pond, not two, and a hop never lands in one',
  marsh.all && !marsh.near && marsh.count === '2,2,2' && marsh.rect === 1 && !marsh.hopIn && marsh.over1 && !marsh.over2, JSON.stringify(marsh));
const marsh2 = run(`(() => { const e = enemies.find(e => e.type === 'quartermaster' && !e.steel), g = enemies.find(e => e.type === 'engineer' && !e.steel); for (const o of [e, g]) Object.assign(o, { mode: 'idle', def: { still: true }, hp: 3, t0: 0, dir: [0, 1] });
  e.sq = [1, 5]; state.sq = [4, 5]; g.sq = [11, 11]; const shot = pistolLine(e, e.sq)?.join(); Object.assign(state, { hp: 9, hurtAt: -9, act: null, phi: 0 }); arrows.length = 0; e.aim = [1, 0]; fireBullet(e, 0); let p = 0; for (let t = 0; t < 1; t += 1 / 30) { stepArrows(p, t, null, null); p = t; }
  const hit = state.hp; state.bombs = []; e.sq = [11, 0]; g.sq = [1, 5]; g.aim = [1, 0]; g.roll = 2; rollBomb(g, 0); return { shot, hit, bombs: state.bombs.length }; })()`);
check('Still Waters: a bullet flies over a pond; a bomb does not roll across', marsh2.shot === '1,0' && marsh2.hit === 8 && marsh2.bombs === 0, JSON.stringify(marsh2));
const mud = run(`(() => { use('Still Waters'); clearEnemies(); const L = LV, wet = [...L.marshSet], seen = new Set([L.start.sq.join()]), q = [L.start.sq];
  while (q.length) { const [x, z] = q.shift(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [x + a, z + b], k = n.join(); if (!seen.has(k) && L.has.has(k) && !L.marshSet.has(k)) { seen.add(k); q.push(n); } } }
  const dry = [L.goal, ...L.enemies].every(e => seen.has(e.sq.join())), banks = wet.every(k => { const [x, z] = k.split(',').map(Number); return L.has.has(k) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => L.pitSet.has((x + a) + ',' + (z + b))); });
  Object.assign(state, { dead: null, phase: 'play', oil: [] }); const go = (kind, sq) => { Object.assign(state, { act: null, stamina: 2, sq, phi: phiOf([0, 1]) }); return startHop(kind, 0) ? lengthOf(state.act) : null; };
  const out = { n: wet.length, dry, banks, hop: go('hop', [2, 9]) / go('hop', [1, 9]), dash: go('dash', [2, 9]) / go('dash', [1, 9]) }; state.act = null;
  const e = { type: 'engineer', sq: [2, 9] }; e.slow = slowOff(e, 0); out.foe = hopLength(e) / ENEMY_HOP; return out; })()`);
check('Still Waters: a hop off marsh takes 1.75 times as long, for the player and enemies; a dash does not; the goal and every soldier can be reached dry', mud.dry && mud.banks && Math.abs(mud.hop - 1.75) < 1e-6 && mud.dash === 1 && mud.foe === 1.75, JSON.stringify(mud));
console.log(fails ? `${fails} check(s) failed` : 'all checks passed');
process.exit(fails ? 1 : 0);
