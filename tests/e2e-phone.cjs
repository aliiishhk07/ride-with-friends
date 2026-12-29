// A desktop host and a phone friend in one room. The phone is driven only by touch events.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
(async () => {
  const out = process.argv[2] || '.';
  const server = spawn('node', ['dist/server.mjs'], { env: { ...process.env, PORT: '8124' } });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const errors = [];
  const open = async (opts, who) => {
    const page = await (await browser.newContext(opts)).newPage();
    page.on('pageerror', (e) => errors.push(who + ': ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(who + ': ' + m.text()));
    await page.goto('http://localhost:8124/', { timeout: 180000 });
    return page;
  };
  const until = (p, fn) => p.waitForFunction(fn, null, { timeout: 180000 });
  const host = await open({ viewport: { width: 640, height: 400 } }, 'host');
  await host.click('#multiBtn'); await host.click('#create'); await until(host, () => window.__ir.game.online);
  const code = await host.textContent('#roomCode');

  const phone = await open({ ...devices['Pixel 7 landscape'] }, 'phone');
  console.log('touch mode', await phone.evaluate(() => document.body.classList.contains('touch')));
  await phone.tap('#multiBtn'); await phone.fill('#pname', 'Phone'); await phone.fill('#code', code); await phone.tap('#join');
  await until(phone, () => window.__ir.game.online); await phone.screenshot({ path: `${out}/ph-lobby.png` });
  await phone.tap('#ride');

  const cdp = await phone.context().newCDPSession(phone);
  const down = new Map();
  const centre = async (key) => { const b = await phone.locator(`#touch button[data-key="${key}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, p]) => ({ id, ...p })) });
  let next = 1;
  const press = async (key) => { const id = next++; down.set(id, await centre(key)); await send('touchStart'); return id; };
  // With CDP, a finger is lifted by sending only the lifted finger with touchEnd.
  const lift = async (id) => { const p = down.get(id); down.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: down.size ? [{ id, ...p }] : [] }); };
  const state = () => phone.evaluate(() => { const g = window.__ir.game; return { mode: g.mode, speed: +g.bike.speed.toFixed(1), heading: +g.bike.heading.toFixed(2), bz: +g.bike.z.toFixed(1), prompt: document.getElementById('prompt').textContent }; });
  const log = async (l) => console.log(l.padEnd(16), JSON.stringify(await state()));

  await log('joined');
  // Walking is by joystick on phones; stand beside the bike directly here.
  await phone.evaluate(() => { const g = window.__ir.game; g.walker.x = g.bike.x + 1.3; g.walker.z = g.bike.z; }); await phone.waitForTimeout(500);
  let f;
  await log('walked');
  f = await press('KeyE'); await phone.waitForTimeout(150); await lift(f);
  await until(phone, () => window.__ir.game.mode === 'riding'); await phone.waitForTimeout(600); await log('mounted');
  const gas = await press('KeyW'); await until(phone, () => window.__ir.game.bike.speed > 8);
  const h0 = (await state()).heading;
  const left = await press('KeyA'); await phone.waitForTimeout(1200);
  await log('two fingers');
  console.log('steered while accelerating', (await state()).heading > h0 + 0.02);
  await lift(left); await lift(gas);
  await phone.screenshot({ path: `${out}/ph-ride.png` });
  f = await press('KeyS'); await until(phone, () => Math.abs(window.__ir.game.bike.speed) < 0.05); await lift(f); await log('braked');
  await host.bringToFront(); await host.waitForTimeout(500);
  console.log('host sees phone rider', await host.evaluate(() => [...window.__ir.game.others.values()][0].latest.mode));
  await phone.bringToFront();
  const yaw = () => phone.evaluate(() => window.__ir.game.follow.yaw);
  const y0 = await yaw();
  down.set(99, { x: 450, y: 180 }); await send('touchStart');
  for (const x of [480, 520, 560]) { down.set(99, { x, y: 180 }); await send('touchMove'); }
  await lift(99); await phone.waitForTimeout(300);
  console.log('drag turns camera', Math.abs((await yaw()) - y0) > 0.2);
  await phone.tap('#touch button[data-key="☰"]'); await phone.tap('#touch button[data-key="MENU"]'); await phone.waitForTimeout(400); console.log('menu opens', await phone.isVisible('#menu'));
  await phone.tap('#play');

  await phone.setViewportSize({ width: 412, height: 839 }); await phone.waitForTimeout(900); await phone.screenshot({ path: `${out}/ph-portrait.png` });
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close(); server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
