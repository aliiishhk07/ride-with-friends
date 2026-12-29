// Two separate browsers on one server: room code, seeing each other, quick messages.
const { chromium } = require('playwright'); const { spawn } = require('child_process');
(async () => {
  const server = spawn('node', ['dist/server.mjs'], { env: { ...process.env, PORT: '8137' } });
  await new Promise((r) => server.stdout.once('data', r));
  const errors = [], browsers = [];
  const open = async () => {
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); browsers.push(b);
    const p = await b.newPage({ viewport: { width: 420, height: 300 } }); p.setDefaultTimeout(200000); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('http://localhost:8137', { timeout: 200000 }); await p.waitForSelector('#loader', { state: 'detached' });
    await p.evaluate(() => document.getElementById('quality').click());
    await p.click('#multiBtn'); return p;
  };
  try {
    const a = await open(); await a.fill('#pname', 'Asha'); await a.click('#create');
    await a.waitForFunction(() => document.getElementById('roomCode').textContent.length === 6);
    const code = await a.textContent('#roomCode');
    const b = await open(); await b.fill('#pname', 'Bala'); await b.fill('#code', code); await b.click('#join');
    for (const p of [a, b]) await p.waitForFunction(() => document.querySelectorAll('#roster li').length === 2);
    console.log('joined by code: ok');
    await a.click('#ride'); await b.click('#ride');
    for (const p of [a, b]) await p.waitForFunction(() => window.__ir.game.mapData.friends.length === 1);
    console.log('each sees the other on the map: ok', JSON.stringify(await a.evaluate(() => window.__ir.game.mapData.friends.map((f) => f.name))));
    await a.click('#chat'); await a.click('#phrases button:nth-child(3)');
    await b.waitForFunction(() => document.getElementById('prompt').textContent.includes('Asha: Chai break'));
    console.log('quick message arrives: ok');
    await a.evaluate(() => { const g = window.__ir.game; g.walker.x += 3; g.walker.heading = Math.PI / 2; }); // a small step: the server refuses jumps
    await a.waitForTimeout(2000); console.log(await a.evaluate(() => JSON.stringify(window.__ir.game.actions().map((x) => x.id)))); await a.click('[data-act="tent"]'); await a.click('[data-act="sit"]');
    await b.waitForFunction(() => [...window.__ir.game.others.values()][0]?.latest?.act === 'sit');
    console.log('friend sees camp and sitting: ok');
  } catch (e) { console.log('FAIL', e.message.slice(0, 700)); }
  console.log('errors', errors.length ? errors : 'none');
  for (const b of browsers) await b.close(); server.kill();
})();
