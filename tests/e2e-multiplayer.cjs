// Two real browser clients against the built server. Run: npm run build && node tests/e2e-multiplayer.cjs
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const os = require('os');
(async () => {
  const out = process.argv[2] || '.';
  const server = spawn('node', ['dist/server.mjs'], { env: { ...process.env, PORT: '8123' } });
  let log = ''; server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
  await new Promise((r) => setTimeout(r, 800));
  console.log(log.trim());
  // The friend connects through the network address, as a second PC on the same Wi-Fi would.
  const lan = Object.values(os.networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal);
  const hostUrl = 'http://localhost:8123/', friendBase = `http://${lan ? lan.address : 'localhost'}:8123/`;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const errors = [];
  const open = async (url, who) => {
    const page = await (await browser.newContext({ viewport: process.env.LOW ? { width: 400, height: 300 } : { width: 760, height: 480 } })).newPage();
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => errors.push(who + ': ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(who + ': ' + m.text()));
    await page.goto(url, { timeout: 180000 });
    await page.waitForFunction(() => window.__ir, null, { timeout: 180000 });
    // On machines without a graphics card, LOW=1 keeps both clients fast enough to be measured.
    if (process.env.LOW) await page.evaluate(() => document.getElementById('quality').click());
    return page;
  };
  const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 180000 });
  const text = (p, id) => p.textContent('#' + id);
  const other = (p) => p.evaluate(() => { const o = [...window.__ir.game.others.values()][0]; const s = o && o.latest; return s && { mode: s.mode, bz: +s.bz.toFixed(1), z: +s.z.toFixed(1), horn: s.horn }; });
  const me = (p) => p.evaluate(() => { const g = window.__ir.game; return { mode: g.mode, bz: +g.bike.z.toFixed(1), z: +g.walker.z.toFixed(1), cam: [+window.__ir.camera.position.x.toFixed(1), +window.__ir.camera.position.z.toFixed(1)] }; });
  const show = async (label, p) => console.log(label.padEnd(22), JSON.stringify(await p));

  const a = await open(hostUrl, 'host');
  await a.click('#multiBtn'); await a.fill('#pname', 'Ashhk'); await a.click('#create');
  await until(a, () => window.__ir.game.online);
  const code = await text(a, 'roomCode'), invite = await a.inputValue('#invite');
  console.log('room', code, 'invite', invite);

  const b = await open(friendBase, 'friend');
  await b.click('#multiBtn'); await b.fill('#pname', 'Dost'); await b.fill('#code', 'ZZZZZZ'); await b.click('#join');
  await until(b, () => document.getElementById('netStatus').textContent.includes('No room'));
  console.log('wrong code:', await text(b, 'netStatus'));
  await b.goto(`${friendBase}?room=${code}`, { timeout: 180000 });
  await until(b, () => window.__ir);
  if (process.env.LOW) await b.evaluate(() => document.getElementById('quality').click());                 // invite link pre-fills the code
  console.log('invite prefilled', await b.inputValue('#code'));
  await b.fill('#pname', 'Dost'); await b.click('#join');
  await until(b, () => window.__ir.game.online && window.__ir.game.others.size === 1);
  await until(a, () => window.__ir.game.others.size === 1);
  console.log('roster:', await text(a, 'roster'), '| friend can close?', await b.isVisible('#closeRoom'));
  await a.screenshot({ path: `${out}/m-lobby.png` });
  await a.click('#ride'); await b.click('#ride');
  await a.waitForTimeout(1500);
  await show('host sees friend', other(a)); await show('friend sees host', other(b));
  await b.bringToFront(); await b.waitForTimeout(800); await b.screenshot({ path: `${out}/m-together.png` });

  const bCam = (await me(b)).cam;
  await a.bringToFront();
  await a.keyboard.down('KeyW'); await until(a, () => window.__ir.game.nearBike); await a.keyboard.up('KeyW');
  await a.keyboard.press('KeyE'); await until(a, () => window.__ir.game.mode === 'riding');
  await until(b, () => [...window.__ir.game.others.values()][0].latest.mode === 'riding');
  await show('friend sees mount', other(b));
  await a.keyboard.down('KeyW'); await until(a, () => window.__ir.game.bike.z > 30); await a.keyboard.up('KeyW');
  await a.keyboard.down('KeyH'); await until(b, () => [...window.__ir.game.others.values()][0].latest.horn); console.log('friend hears horn: yes'); await a.keyboard.up('KeyH');
  await a.keyboard.down('KeyS'); await until(a, () => Math.abs(window.__ir.game.bike.speed) < 0.01); await a.keyboard.up('KeyS');
  await a.waitForTimeout(1000);
  await show('host is at', me(a)); await show('friend sees host', other(b));
  console.log('friend camera unmoved', JSON.stringify(bCam) === JSON.stringify((await me(b)).cam));
  await b.bringToFront(); await b.waitForTimeout(800); await b.screenshot({ path: `${out}/m-friend-view.png` });

  // Shared world: only the host changes time and weather; traffic matches.
  await b.keyboard.press('KeyT'); await b.waitForTimeout(400); console.log('friend presses T:', await text(b, 'prompt'), await text(b, 'clock'));
  await a.bringToFront(); await a.keyboard.press('KeyT'); await a.keyboard.press('KeyG'); await a.waitForTimeout(1500);
  console.log('after host T/G  host:', await text(a, 'clock'), await text(a, 'money'), '| friend:', await text(b, 'clock'), await text(b, 'money'));
  const cars = (p) => p.evaluate(() => window.__ir.game.traffic.map((v) => v.z));
  const [ca, cb] = await Promise.all([cars(a), cars(b)]);
  console.log('largest traffic difference (m)', Math.max(...ca.map((z, i) => Math.abs(z - cb[i]))).toFixed(1));

  // Cheating: a teleport is refused and undone.
  const before = (await me(a)).bz;
  await a.evaluate(() => (window.__ir.game.bike.z += 200)); await until(a, (z) => Math.abs(window.__ir.game.bike.z - z) < 30, before);
  await show('teleport undone', Promise.resolve({ before, after: (await me(a)).bz }));
  await a.keyboard.press('KeyR'); await a.waitForTimeout(1200); await show('R respawn (friend)', other(b));
  // A vehicle chosen in the Garage is what the other player sees.
  await a.evaluate(() => window.__ir.game.choose('car', 1));
  await until(b, () => { const o = [...window.__ir.game.others.values()][0]; return o.latest.k === 'car' && o.latest.c === 1 && o.built === 'car1'; });
  console.log('other player sees the chosen car: yes');
  // The host takes the whole room to another destination.
  const host = (await a.evaluate(() => window.__ir.game.online.host)) ? a : b;
  await host.evaluate(() => window.__ir.game.travel('rajasthan'));
  for (const page of [a, b]) await until(page, () => window.__ir.game.region === 'rajasthan');
  console.log('both players reached Rajasthan: yes');

  // Menu open does not freeze the room; leave, rejoin, close.
  await a.keyboard.press('Escape'); await a.waitForTimeout(300);
  const t0 = (await cars(a))[0]; await a.waitForTimeout(800); console.log('world runs behind menu', (await cars(a))[0] !== t0);
  await a.keyboard.press('Escape');
  await b.bringToFront(); await b.keyboard.press('Escape'); await b.click('#multiBtn'); await b.click('#leave');
  await until(a, () => window.__ir.game.others.size === 0); console.log('after friend leaves, host sees', 0, 'others; friend online:', await b.evaluate(() => !!window.__ir.game.online));
  await b.click('#join'); await until(a, () => window.__ir.game.others.size === 1); console.log('rejoined');
  await a.bringToFront(); await a.keyboard.press('Escape'); await a.click('#multiBtn'); await a.click('#closeRoom');
  await until(b, () => !window.__ir.game.online); await a.waitForTimeout(300);
  console.log('closed -> friend:', await text(b, 'netStatus'), '| host:', await text(a, 'netStatus'));

  // Server stops: the game says so and keeps working alone.
  await a.click('#create'); await until(a, () => window.__ir.game.online);
  server.kill(); await until(a, () => !window.__ir.game.online); console.log('server stopped:', await text(a, 'netStatus'));
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
