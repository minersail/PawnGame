// Combo queue checks in node (pose and step logic only, like sim-parry.js): queue a few moves at once and report which
// actions ran, when each started, and where the pawn ends up. Screen directions: 0 up, 1 left, 2 down, 3 right.
// Usage: node tools/sim-combo.js "?expiry=0.4"
const ctx = require('./sim-parry.js'), vm = require('vm');
vm.runInContext(`
this.combo = function (inputs, facing = [0, -1]) {
  LV = { has: new Set(Array.from({ length: 81 }, (_, k) => (k % 9 - 4) + ',' + (Math.floor(k / 9) - 4))), goal: { sq: [99, 99], kills: 0 } };
  state.hp = 99; state.dead = null; state.sq = [0, 0]; state.act = null; state.phase = 'play'; state.staggerUntil = 0;
  state.stamina = 3; state.phi = phiOf(facing); queue.length = 0;
  for (const e of enemies) e.mode = 'off';
  const log = []; let last = null, prev = null, jump = 0, jumpAt = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    for (const [at, m] of inputs) if (Math.abs(t - at) < 1 / 120) enqueue(m.kind === 'dir' ? { ...m } : m);
    step(t);
    const id = state.act && state.act.kind + (state.act.side ? (state.act.side > 0 ? 'L' : 'R') : '');
    if (state.act && state.act !== last) log.push(id + '@' + t.toFixed(2));
    const p = pose(t);
    if (prev) { const j = Math.max(Math.abs(p.phi - prev.phi), Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z), ...CHANNELS.map(n => Math.abs(p.c[n] - prev.c[n]))); if (j > jump) { jump = j; jumpAt = t; } }
    prev = p;
    last = state.act;
  }
  return log.join(' > ') + '  ends on ' + state.sq.join(',') + ' facing ' + facingDir(state.phi).join(',') + '  max frame jump ' + jump.toFixed(2) + '@' + jumpAt.toFixed(2);
};`, ctx);
const d = (sdir, dash = false, shield = false) => ({ kind: 'dir', sdir, dash, shield });
const B = sdir => vm.runInContext(`boardDir(${sdir}).join(',')`, ctx);
console.log('screen up is board', B(0), '; right is', B(3));
const cases = [
  ['up, right at once (facing up)', [[0, d(0)], [0, d(3)]]],
  ['up, right at once (facing right)', [[0, d(0)], [0, d(3)]], [1, 0]],
  ['up then left-half right: hop, parry', [[0, d(0)], [0, d(3, false, true)]]],
  ['dash, right', [[0, d(0, true)], [0, d(3)]]],
  ['up, up, up, up (4th dropped)', [[0, d(0)], [0, d(0)], [0, d(0)], [0, d(0)]]],
  ['right then up (swing right, then up is its left)', [[0, d(3)], [0, d(0)]]],
  ['swing right, right again in wind-up (waits for recovery)', [[0, d(3)], [0.1, d(3)]]],
  ['swing right, left-half left in wind-up (parry cancels)', [[0, d(3)], [0.1, d(1, false, true)]]],
  ['swing right, then up 0.5 s later (up is its left)', [[0, d(3)], [0.5, d(0)]]],
  ['hop, right pressed in the crouch (waits for the landing)', [[0, d(0)], [0.05, d(3)]]]
];
for (const [name, inputs, facing] of cases) console.log(name.padEnd(58), ctx.combo(inputs, facing));
