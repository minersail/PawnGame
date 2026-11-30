// A simple bot plays each tutorial in node (the real step, contact and AI code; no rendering) and reports how long a run
// takes, from the end of the intro zoom to stepping onto the goal. It walks the shortest way to the nearest enemy it
// can cut (an armored pawn only from its sides or back), cuts it, and heads for the goal once the kill count is met.
// It never dashes or chains moves, so a good player beats its times. Used to set the Swift badge targets (about 1.5×).
// Usage: node tools/sim-runs.js [runs per level, default 5]
const ctx = require('./sim-parry.js'), vm = require('vm');
const runs = Number(process.argv[2]) || 5;
vm.runInContext(`
this.showLevel = () => {}; showBanner = () => {}; cutPiece = () => arrowCut([0, 0, 0], 0, [0, 0, 1], 0); knockChunk = () => {};
this.botRun = function (name, tier = 'normal') {
  const L0 = LEVELS.find(L => L.name === name);
  LV = tier === 'hard' ? { ...L0, enemies: hardEnemies(L0) } : L0; state.hold = null; state.freshLevel = false; state.phase = 'play';
  startLevel(0); state.introUntil = 0; state.levelAt = 0; state.hp = 99; queue.length = 0;
  const sdirOf = d => [0, 1, 2, 3].find(s => same(boardDir(s), d));
  const press = d => enqueue({ kind: 'dir', sdir: sdirOf(d), dash: false, shield: false });
  const live = () => enemies.filter(e => LIVE.includes(e.mode) && e.mode !== 'drop');
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const spots = e => N8.map(([dx, dz]) => [e.sq[0] + dx, e.sq[1] + dz]).filter(q => e.type !== 'armored' || !onArmorSq(e, q));
  const onArmorSq = (e, q) => { const v = [q[0] - e.sq[0], q[1] - e.sq[1]], l = Math.hypot(...v); return (v[0] * e.dir[0] + v[1] * e.dir[1]) / l > Math.cos(ARMOR_ARC * DEG); };
  function bfs(goals) {
    const busy = occupied(), key = q => q.join(), want = new Set(goals.map(key)), prev = new Map([[key(state.sq), null]]), Q = [state.sq.slice()];
    while (Q.length) { const q = Q.shift(); if (want.has(key(q))) { let c = q, p; while ((p = prev.get(key(c))) && key(p) !== key(state.sq)) c = p; return [c[0] - state.sq[0], c[1] - state.sq[1]]; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [q[0] + dx, q[1] + dz];
        if (prev.has(key(n)) || !inBoard(...n) || solid(...n) || LV.pitSet?.has(sqKey(...n)) || (busy.has(sqKey(...n)) && !want.has(key(n)))) continue;
        prev.set(key(n), q); Q.push(n); } }
    return null;
  }
  let prevT = 0, prevP = null;
  for (let t = 0; t < 120; t += 1 / 60) {
    step(t); const p = pose(t);
    checkHits(prevP, p, null, null); checkEnemyHits(prevT, t, null, null); stepArrows(prevT, t, null, null); stepSpikes(t, null);
    checkGoal(t); prevP = p; prevT = t;
    if (state.phase === 'won') return [t, 99 - state.hp];
    if (state.dead) return [-1, 0];
    if (state.act || queue.length || t < (state.staggerUntil ?? 0) || t < (state.pStunUntil ?? 0)) continue;
    const f = facingDir(state.phi), me = state.sq;
    const foes = goalLit() ? live() : [];
    const near = foes.find(e => spots(e).some(q => same(q, me)) && Math.max(Math.abs(e.sq[0] - me[0]), Math.abs(e.sq[1] - me[1])) === 1);
    if (near) {   // cut it: a side swing covers the front and both sides; behind needs the spin
      const v = [near.sq[0] - me[0], near.sq[1] - me[1]], ahead = v[0] * f[0] + v[1] * f[1], side = v[0] * -f[1] + v[1] * f[0];
      if (ahead < 0 && side === 0) press([-f[0], -f[1]]);
      else press(side >= 0 ? [-f[1], f[0]] : [f[1], -f[0]]);
      continue;
    }
    let d = bfs(foes.length ? foes.flatMap(spots) : [LV.goal.sq]);
    if (!d && foes.length) {   // no way round: dash through an enemy from a square in line with it (Combinations' armored pawn)
      const free = q => walkable(...q) && !occupied().has(sqKey(...q));
      const lines = foes.flatMap(e => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(v => ({ from: [e.sq[0] - v[0], e.sq[1] - v[1]], v, land: [e.sq[0] + v[0], e.sq[1] + v[1]] }))).filter(l => free(l.land));
      const here = lines.find(l => same(l.from, me));
      if (here) { if (same(f, here.v) && state.stamina > 0) enqueue({ kind: 'dir', sdir: sdirOf(f), dash: true, shield: false }); else press(here.v); continue; }
      d = bfs(lines.map(l => l.from));
    }
    if (!d) continue;
    press(d);   // ahead hops; a side or behind turns first (a swing or spin), and the next press hops
  }
  return [-2, 99 - state.hp];
};`, ctx);
const TUT = [['First Steps'], ['First Steps', 'hard'], ['Double Step'], ['Double Step', 'hard'], ['Turn the Blade'], ['Turn the Blade', 'hard'], ['Combinations'], ['Combinations', 'hard']];
for (const [name, tier = 'normal'] of TUT) {
  const rs = Array.from({ length: runs }, () => vm.runInContext(`botRun(${JSON.stringify(name)}, '${tier}')`, ctx));
  const ok = rs.filter(r => r[0] > 0).map(r => r[0]).sort((a, b) => a - b);
  console.log((name + ' · ' + tier).padEnd(24), 'runs', rs.map(([t, h]) => t.toFixed(1) + (h ? ` (-${h} HP)` : '')).join(' '), ok.length ? ' median ' + ok[ok.length >> 1].toFixed(1) + ' s' : '');
}
