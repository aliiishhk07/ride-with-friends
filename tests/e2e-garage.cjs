// Garage, car and sports bike play-through. Run: npm run build && node tests/e2e-garage.cjs outdir
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 480 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + path.resolve('dist/index.html'));
  await p.click('#play'); await p.waitForTimeout(2000);
  const state = () => p.evaluate(() => { const g = window.__ir.game; return { kind: g.kind, mode: g.mode, speed: +g.bike.speed.toFixed(1), x: +g.bike.x.toFixed(1), z: +g.bike.z.toFixed(1), prompt: g.prompt }; });
  const log = async (l) => console.log(l.padEnd(14), JSON.stringify(await state()));
  const shot = async (n) => { await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${n}.png` }); };
  const until = (f) => p.waitForFunction(f, null, { timeout: 90000 });
  // A fixed camera around the vehicle for close looks.
  const cam = (a) => p.evaluate((a) => { window.__cam = a; if (window.__hook) return; window.__hook = 1; const r = window.__ir.renderer, o = r.render.bind(r);
    r.render = (sc, c) => { if (c.isPerspectiveCamera && window.__cam) { const g = window.__ir.game, [x, y, z, u, v, w] = window.__cam; c.position.set(g.bike.x + x, y, g.bike.z + z); c.lookAt(g.bike.x + u, v, g.bike.z + w); c.updateMatrixWorld(); } o(sc, c); }; }, a);
  const hold = async (key, f) => { await p.keyboard.down(key); await until(f); await p.keyboard.up(key); };

  for (const [kind, paint] of [['car', 1], ['sport', 5]]) {
    await p.keyboard.press('KeyC'); await p.click(`#rides button[data-kind="${kind}"]`); await p.click(`#paints button:nth-child(${paint + 1})`);
    if (kind === 'car') await shot('garage');
    await p.click('#garageBack');
    // Stand beside the vehicle and get in with the real key.
    await p.evaluate(() => { const g = window.__ir.game; g.walker.x = g.bike.x - 1.5; g.walker.z = g.bike.z; });
    await p.waitForTimeout(500); await log(kind + ' near');
    await p.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'riding'); await log(kind + ' in');
    await cam([-3.4, 1.7, 3.6, 0, 0.8, 0]); await shot(kind + '-front');
    await cam([-4.6, 1.3, 0, 0, 0.8, 0]); await shot(kind + '-side');
    await p.evaluate(() => (window.__cam = null));
    await p.keyboard.press('KeyV'); await shot(kind + '-inside'); await p.keyboard.press('KeyV');
    await hold('KeyW', () => window.__ir.game.bike.speed > 8); await log(kind + ' drive');
    await p.keyboard.press('KeyC'); await p.click('#rides button[data-kind="bike"]');
    console.log('switch while riding refused:', (await state()).kind === kind); await p.click('#garageBack');
    await hold('KeyS', () => Math.abs(window.__ir.game.bike.speed) < 0.01);
    await p.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'walking'); await log(kind + ' out');
  }
  console.log('errors:', errs.length ? errs : 'none');
  await b.close();
})();
