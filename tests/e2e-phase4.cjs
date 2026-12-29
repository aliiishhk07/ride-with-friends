// Phase 4 play-through. Teleports are test set-up only; every action uses real keys and clicks.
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
  const until = (fn) => page.waitForFunction(fn, null, { timeout: 90000 });
  const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
  const state = async (label) => console.log(label.padEnd(16), JSON.stringify(await page.evaluate(() => {
    const g = window.__ir.game;
    return { fuel: Math.round(g.care.fuel), cond: Math.round(g.care.condition), money: Math.round(g.care.money), run: g.run && g.run.def.id + ':' + g.run.step, prompt: g.prompt };
  })));
  const place = (z, off) => page.evaluate(([z, off]) => {
    const b = window.__ir.game.bike, h = Math.atan((14 / 75) * Math.cos(z / 75));
    b.x = 14 * Math.sin(z / 75) + Math.cos(h) * off; b.z = z - Math.sin(h) * off; b.heading = h; b.speed = 0;
  }, [z, off]);

  await page.click('#play');
  await page.keyboard.down('KeyW'); await until(() => window.__ir.game.walker.z >= 3.6); await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE'); await until(() => window.__ir.game.mode === 'riding');
  await state('start');

  await page.keyboard.press('KeyS'); await page.keyboard.down('KeyS'); await until(() => window.__ir.game.bike.speed < -3.3); await page.keyboard.up('KeyS');
  console.log('reverse km/h', await page.textContent('#speed'));
  await until(() => window.__ir.game.bike.speed === 0);

  await page.keyboard.press('KeyJ'); await shot('p4-missions');
  await page.click('#list button:nth-child(4)'); await state('fuel mission');
  await place(232, 21); await page.waitForTimeout(1200); await shot('p4-pump');
  await page.keyboard.down('KeyF'); await until(() => window.__ir.game.care.fuel >= 99.9); await page.keyboard.up('KeyF');
  await page.waitForTimeout(300); await state('refuelled');

  await page.evaluate(() => (window.__ir.game.care.condition = 30));
  await place(-165, 21); await page.waitForTimeout(1200); await shot('p4-garage');
  await page.keyboard.press('KeyF'); await page.waitForTimeout(300); await state('repaired');

  await page.keyboard.press('KeyJ'); await page.click('#list button:nth-child(2)');
  await place(30, 9.75); await page.waitForTimeout(900); await shot('p4-gate');
  await page.keyboard.down('KeyW'); await until(() => window.__ir.game.run && window.__ir.game.run.step >= 1); await page.keyboard.up('KeyW');
  await state('gate 1');
  for (const z of [90, 140, 190, 240]) { await place(z, 9.75); await page.waitForTimeout(600); }
  await state('all gates');

  await page.evaluate(() => (window.__ir.game.care.fuel = 0.05));
  await page.keyboard.down('KeyW'); await until(() => window.__ir.game.care.fuel === 0); await page.keyboard.up('KeyW');
  await page.waitForTimeout(400); await state('out of fuel');
  await page.keyboard.press('KeyB'); await page.waitForTimeout(400); await state('after help');

  await place(48, 9.75);
  for (const name of ['cloudy', 'rain', 'fog', 'sunny']) {
    await page.keyboard.press('KeyG');
    await until(new Function(`const w = window.__ir.game.weather; return w.kind === '${name}' && ${name === 'cloudy' ? 'w.cloud > 0.69' : name === 'rain' ? 'w.rain > 0.99 && w.wet > 0.3' : name === 'fog' ? 'w.fog > 0.99' : 'w.cloud < 0.01'}`));
    await shot('p4-' + name); console.log('weather', name, await page.textContent('#money'));
  }
  console.log('draw calls / triangles', JSON.stringify(await page.evaluate(() => { const i = window.__ir.renderer.info.render; return [i.calls, i.triangles]; })));
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
