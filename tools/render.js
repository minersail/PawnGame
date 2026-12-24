// Headless render harness for staged checks (Jordan, 2026-11-30: every job over a minute gets timeouts, and a broken page
// must end the run at once instead of being waited on). Usage from a script:
//   const R = require('/home/user/PawnGame/tools/render.js');
//   R.run({ level: 0, tier: 'normal', budget: 300, viewport: [400, 640] }, async ({ pg, at, shot, log }) => { ... });
// - budget: hard wall-clock limit in seconds for the whole run (default 300); the process exits with code 2 when it passes
// - any page error or console error exits at once with code 3; a missing local server exits with code 4
// - at(t) sets window.__clock and waits for the next frame (90 s limit); shot(name) saves a screenshot; log() is timestamped
// - gpu: use the real graphics card (default on Windows). Playwright must be installed where node can find it (NODE_PATH).
// The local server must serve web/ on :8080 (cd web && python3 -m http.server 8080).
const { chromium } = require('playwright');
const http = require('http');
exports.run = async (opts, body) => {
  const { level = 0, tier = 'normal', budget = 300, viewport = [400, 640], storage = {}, load = 120, gpu = process.platform === 'win32' } = opts;
  const t0 = Date.now(), log = s => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s);
  let browser;
  const die = (code, why) => { log('ABORT ' + why); browser?.close().catch(() => {}); process.exit(code); };
  const kill = setTimeout(() => die(2, `over the ${budget} s budget`), budget * 1000);
  const ok = await new Promise(res => http.get('http://localhost:8080/game.js', r => { r.resume(); res(r.statusCode === 200); }).on('error', () => res(false)));
  if (!ok) die(4, 'local server not serving web/ on :8080');
  // gpu: the installed Chrome on this machine's real graphics card (Jordan's laptop); else software WebGL (the cloud)
  browser = await chromium.launch(gpu ? { channel: 'chrome', args: ['--ignore-gpu-blocklist', '--force_high_performance_gpu'] } : { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await browser.newPage({ viewport: { width: viewport[0], height: viewport[1] } });
  pg.setDefaultTimeout(120000);
  pg.on('pageerror', e => die(3, 'page error: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  pg.on('console', m => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) die(3, 'console error: ' + m.text()); });
  await pg.addInitScript(([level, tier, storage]) => { try { sessionStorage.setItem('pawngame.level', String(level)); sessionStorage.setItem('pawngame.tier', tier);
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch {} }, [level, tier, storage]);
  const at = async t => { await pg.evaluate(t => { window.__clock = t; }, t); const f = await pg.evaluate(() => window.__frames);
    await pg.waitForFunction(f => window.__frames > f, f, { timeout: 90000 }); };
  const shot = async (name, clip) => { await pg.screenshot({ path: name, ...(clip ? { clip } : {}) }); log('shot ' + name); };
  await pg.goto('http://localhost:8080/'); await pg.evaluate(() => { window.__clock = 0; });
  await pg.waitForFunction(() => window.__frames > 2, null, { timeout: load * 1000 }); log('loaded');
  try { await body({ pg, at, shot, log }); } catch (e) { die(1, 'step failed: ' + e.message.split('\n')[0]); }
  clearTimeout(kill); await browser.close(); log('done in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
};
