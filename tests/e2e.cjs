// Real-keyboard play-through against the built file. Run: npm run build && node tests/e2e.cjs
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('file://' + path.resolve('dist/index.html'));
  const state = () => page.evaluate(() => {
    const g = window.__ir.game;
    return { mode: g.mode, speed: +g.bike.speed.toFixed(2), bx: +g.bike.x.toFixed(2), bz: +g.bike.z.toFixed(2), wx: +g.walker.x.toFixed(2), wz: +g.walker.z.toFixed(2), prompt: g.prompt };
  });
  const until = (fn) => page.waitForFunction(fn, null, { timeout: 90000 });
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const hold = async (key, fn) => { await page.keyboard.down(key); await until(fn); await page.keyboard.up(key); };
  const log = async (label) => console.log(label.padEnd(16), JSON.stringify(await state()));

  await shot('0-menu');
  await page.click('#play');
  await page.waitForTimeout(1500);
  await log('start'); await shot('1-start');

  await page.keyboard.press('KeyE'); await page.waitForTimeout(500); await log('E far away');

  // Walk towards the bike using camera-relative keys (camera faces +Z, so A = +X, D = -X).
  await hold('KeyW', () => window.__ir.game.walker.z >= window.__ir.game.bike.z - 0.3);
  await log('walked forward');
  const s = await state();
  if (Math.abs(s.wx - s.bx) > 1.6) await hold(s.wx > s.bx ? 'KeyD' : 'KeyA', () => window.__ir.game.nearBike);
  await log('near bike'); await shot('2-near');

  await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'riding');
  await page.waitForTimeout(1500); await log('mounted'); await shot('3-mounted');

  await hold('KeyW', () => window.__ir.game.bike.speed > 9);
  await log('riding'); await shot('4-riding');
  await page.keyboard.press('KeyE'); await page.waitForTimeout(200); await log('E while moving');
  const h0 = await page.evaluate(() => window.__ir.game.bike.heading);
  await page.keyboard.down('KeyW'); await hold('KeyA', new Function(`return window.__ir.game.bike.heading > ${h0 + 0.12}`)); await page.keyboard.up('KeyW');
  await log('steered left'); await shot('5-turn');
  await hold('KeyS', () => Math.abs(window.__ir.game.bike.speed) < 0.01);
  await page.waitForTimeout(800); await log('stopped');

  await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'walking');
  await page.waitForTimeout(1500); await log('got off'); await shot('6-off');
  await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'riding'); await log('mounted again');

  // Phase 2: first person, horn, engine sound, mute.
  // Test setup only: put the bike back on a straight-ahead stretch of road.
  await page.evaluate(() => { const b = window.__ir.game.bike; b.z = 4; b.x = 14 * Math.sin(4 / 75) + 9.75; b.heading = Math.atan((14 / 75) * Math.cos(4 / 75)); });
  const info = () => page.evaluate(() => ({ ...window.__ir.sound.debug, fp: window.__ir.game.follow.firstPerson, gear: window.__ir.game.bike.gear, camY: +window.__ir.camera.position.y.toFixed(2) }));
  await page.waitForTimeout(800); console.log('sound idle', JSON.stringify(await info()));
  await page.keyboard.press('KeyV'); await page.waitForTimeout(800); console.log('first person', JSON.stringify(await info())); await shot('9-fp-stopped');
  await page.keyboard.down('KeyW'); await until(() => window.__ir.game.bike.speed > 8.5);
  console.log('fp riding', JSON.stringify(await info())); await shot('10-fp-riding'); await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyH'); await page.waitForTimeout(600); console.log('horn', JSON.stringify(await info())); await page.keyboard.up('KeyH');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(400); console.log('muted', JSON.stringify(await info())); await page.keyboard.press('KeyM');
  await hold('KeyS', () => Math.abs(window.__ir.game.bike.speed) < 0.01);
  await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'walking'); await page.waitForTimeout(600); await shot('11-fp-walk'); await log('fp got off');
  await page.keyboard.press('KeyV'); await page.waitForTimeout(600); console.log('third person', JSON.stringify(await info()));

  // Mouse look, wheel zoom and running (not covered in Phase 1).
  const cam = () => page.evaluate(() => ({ yaw: +window.__ir.game.follow.yaw.toFixed(2), x: +window.__ir.camera.position.x.toFixed(2), z: +window.__ir.camera.position.z.toFixed(2) }));
  console.log('cam before', JSON.stringify(await cam()));
  await page.mouse.move(480, 270); await page.mouse.down(); await page.mouse.move(640, 270, { steps: 5 }); await page.mouse.up();
  await page.mouse.wheel(0, 300); await page.waitForTimeout(800); console.log('cam after drag', JSON.stringify(await cam()));
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await until(() => window.__ir.game.walker.speed > 4);
  console.log('running kmh', await page.evaluate(() => window.__ir.game.speedKmh));
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');

  // Phase 3: clock, time of day, traffic.
  await page.keyboard.press('KeyR'); await page.waitForTimeout(500);
  const z0 = await page.evaluate(() => window.__ir.game.traffic.map((v) => v.z));
  await page.waitForTimeout(3000);
  console.log('traffic moved', await page.evaluate((a) => window.__ir.game.traffic.filter((v, i) => Math.abs(v.z - a[i]) > 1).length, z0), 'of', z0.length);
  for (const [name, hour] of [['12-morning', 7], ['13-noon', 13], ['14-evening', 18.5], ['15-night', 22]]) {
    await page.evaluate((h) => (window.__ir.game.hour = h), hour); await page.waitForTimeout(900); await shot(name);
    console.log(name, await page.textContent('#clock'));
  }
  await page.keyboard.press('KeyE'); await page.waitForTimeout(200);
  // Set-up only: ride at night near the village.
  await page.evaluate(() => { const g = window.__ir.game; g.bike.z = 48; g.bike.x = 14 * Math.sin(48 / 75) + 16; g.bike.heading = Math.atan((14 / 75) * Math.cos(48 / 75)); g.walker.x = g.bike.x + 1; g.walker.z = 48; });
  await page.waitForTimeout(500); await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'riding'); await page.waitForTimeout(900); await shot('16-night-ride');
  await page.evaluate(() => (window.__ir.game.hour = 10)); await page.waitForTimeout(900); await shot('17-village');
  await page.evaluate(() => { const b = window.__ir.game.bike; b.z = -88; b.x = 14 * Math.sin(-88 / 75) + 9.75; b.heading = Math.atan((14 / 75) * Math.cos(-88 / 75)); });
  await page.waitForTimeout(900); await shot('18-dhaba');
  const t = await page.evaluate(() => window.__ir.game.hour); await page.keyboard.press('KeyT'); await page.waitForTimeout(400);
  console.log('T key hours added', Math.round(await page.evaluate(() => window.__ir.game.hour) - t));

  await page.keyboard.press('Escape'); await page.waitForTimeout(300); await shot('7-pause');
  await page.click('#restart'); await page.waitForTimeout(500); await log('restart');
  await page.keyboard.press('Escape'); await page.click('#settingsBtn'); await page.click('#quality'); await page.click('#settingsBack'); await page.click('#play'); await page.waitForTimeout(1500); await shot('8-low');
  console.log('draw calls / triangles', JSON.stringify(await page.evaluate(() => { const i = window.__ir.renderer.info.render; return [i.calls, i.triangles]; })));
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
