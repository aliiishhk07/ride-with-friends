// Serves the game and the multiplayer WebSocket on one port.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Hub } from './rooms';

const PORT = Number(process.env.PORT) || 8080;
const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, 'index.html');

const lanUrls = () => Object.values(networkInterfaces()).flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'))
  .map((n) => `http://${n!.address}:${PORT}`);

// Only the one built page is ever served, so no other file on the PC can be requested.
const server = createServer(async (req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/privacy') {
    try { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(await readFile(join(here, '..', 'privacy.html'))); }
    catch { res.writeHead(404).end('Not found'); }
    return;
  }
  if (path !== '/' && path !== '/index.html') { res.writeHead(404).end('Not found'); return; }
  try {
    const html = await readFile(page);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(html);
  } catch {
    res.writeHead(500).end('Game not built. Run: npm run build');
  }
});

const hub = new Hub(lanUrls);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
wss.on('connection', (ws: WebSocket & { alive?: boolean }) => {
  if (wss.clients.size > 200) return ws.close();
  const client = hub.connect((msg) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); });
  let allowance = 80, last = Date.now();
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', (data) => {
    const now = Date.now();
    allowance = Math.min(80, allowance + ((now - last) / 1000) * 60);   // at most about 60 messages a second
    last = now;
    if (--allowance < 0) return;
    try {
      if (!hub.handle(client, JSON.parse(String(data)))) ws.close();
    } catch { ws.close(); }
  });
  ws.on('close', () => hub.leave(client));
  ws.on('error', () => ws.terminate());
});

// The WebSocket server re-emits listen errors, so they are handled here.
wss.on('error', (err: NodeJS.ErrnoException) => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${PORT} is busy. The server is probably already running in another window.`
    : err.message);
  process.exit(1);
});

setInterval(() => hub.tick(0.05), 50);
// Drop connections that vanished without closing (Wi-Fi off, PC asleep).
setInterval(() => wss.clients.forEach((ws: WebSocket & { alive?: boolean }) => {
  if (!ws.alive) return ws.terminate();
  ws.alive = false;
  ws.ping();
}), 10000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nRIDE WITH FRIENDS server is running.\n  On this PC:   http://localhost:${PORT}`);
  for (const url of lanUrls()) console.log(`  Same Wi-Fi:   ${url}`);
  console.log('Keep this window open. Press Ctrl+C to stop.\n');
});
