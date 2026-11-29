// Arrow parries in node (pose and contact math only, like sim-parry.js). An archer's arrow flies at the player from
// straight ahead of the player's starting facing; the player parries at each press time.
// Usage: node tools/sim-arrow.js "?aspeed=2"
// Output per facing and parry side: R<dir> = reflected (and the way it went), h = hit, - = nothing yet.
const ctx = require('./sim-parry.js'), vm = require('vm');
vm.runInContext(`
this.simArrow = function (facing, pressAt, side, dt) {
  LV = { has: new Set(Array.from({ length: 25 }, (_, k) => (k % 5 - 2) + ',' + (Math.floor(k / 5) - 4))), goal: { sq: [99, 99], kills: 0 } };
  state.hp = 99; state.hurtAt = -Infinity; state.dead = null; state.sq = [0, 0]; state.act = null; state.phase = 'play';
  state.phi = phiOf(facing);
  arrows.length = 0;
  arrows.push({ k: 0, sq: [0, -3.5], dir: [0, 1], speed: ARROW_SPEED, reflected: false, t0: 0, at: 0 });
  const a = arrows[0];
  for (let t = 0, prev = 0; t < 3; prev = t, t += dt) {
    if (!state.act && t >= pressAt && !a.reflected) state.act = side === 'dash' ? { kind: 'dash', dir: facing, t0: pressAt } : { kind: 'parry', side, t0: pressAt, q: 1 };
    if (state.act?.kind === 'dash' && t - state.act.t0 >= DASH) { state.act = null; pressAt = Infinity; }
    if (state.act && t - state.act.t0 >= PARRY) { state.phi += state.act.side * Math.PI / 2; state.act = null; }
    stepArrows(prev, t, null, null);
    if (a.reflected) return 'R' + a.dir.join(',');
    if (!arrows.includes(a)) return state.hp < 99 ? 'h' : 'gone';
  }
  return '-';
};`, ctx);
const arrival = 3.5 / vm.runInContext('ARROW_SPEED', ctx);
for (const [name, facing] of [['facing the archer', [0, -1]], ['facing right', [1, 0]], ['facing left', [-1, 0]]])
  for (const side of [1, -1]) {
    let row = '';
    for (let p = arrival - 0.8; p <= arrival + 0.1; p += 0.05) { const r = ctx.simArrow(facing, p, side, 1 / 60); row += r[0] === 'R' ? (r === 'R0,-1' ? 'B' : 'S') : r === 'h' ? '.' : '?'; }
    console.log(name.padEnd(18), side > 0 ? 'parry left ' : 'parry right', row);
  }
console.log('B = sent straight back at the archer, S = sent sideways, . = hit; press times', (arrival - 0.8).toFixed(2), 'to', (arrival + 0.1).toFixed(2), 's by 0.05, arrow arrives ~', arrival.toFixed(2));
{ // dashing toward the archer: invincible for the whole dash, so the arrow passes through (o) instead of hitting (.)
  let row = '';
  for (let p = arrival - 0.8; p <= arrival + 0.1; p += 0.05) { const r = ctx.simArrow([0, -1], p, 'dash', 1 / 60); row += r === 'h' ? '.' : r === 'gone' || r === '-' ? 'o' : '?'; }
  console.log('dash at the archer'.padEnd(30), row, ' (o = passed through during the dash, . = hit)');
}
