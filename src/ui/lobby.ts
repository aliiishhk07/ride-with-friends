import type { Game } from '../game';
import { Net } from '../net/client';
import { QUICK, type ServerMsg } from '../net/protocol';

const inApp = 'Capacitor' in window;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id);
const remember = {
  get: (k: string) => { try { return localStorage.getItem('ir-' + k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string) => { try { localStorage.setItem('ir-' + k, v); } catch { /* private window */ } },
};

/** Room screen. Returns a per-frame function that sends this player's state 20 times a second. */
export function setupLobby(game: Game, screen: { show(): void; ride(): void; menu(): void }) {
  const net = new Net();
  const status = (t: string) => ($('netStatus').textContent = t);
  const inRoom = (on: boolean) => {
    $('outside').hidden = on;
    $('inside').hidden = !on;
    $('lobbyBack').textContent = on ? 'Menu' : 'Back to menu';
    $('restart').textContent = on ? 'Back to start point' : 'Restart';
    $('chat').hidden = !on;
    if (!on) { $('phrases').hidden = true; $('roomTag').textContent = ''; }
  };
  const drop = (why: string) => {
    net.disconnect();
    game.leaveRoom();
    inRoom(false);
    screen.show();
    status(why);
  };

  let names = new Map<number, string>();
  $('phrases').replaceChildren(...QUICK.map((text, i) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => { net.send({ t: 'say', i }); $('phrases').hidden = true; });
    return b;
  }));
  $('chat').addEventListener('click', () => { $('phrases').hidden = !$('phrases').hidden; });

  net.onDrop = () => drop('Connection to the server was lost');
  net.onMessage = (m: ServerMsg) => {
    if (m.t === 'joined') {
      game.joinRoom(m.id, m.slot, (msg) => net.send(msg));
      const served = location.protocol.startsWith('http') && !inApp;
      const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
      // A localhost link is useless to a friend, so hand out the Wi-Fi address instead.
      const home = import.meta.env.VITE_SERVER;
      const base = home ? `https://${home.replace(/^\w+:\/\//, '')}` : served && !isLocal ? location.origin : m.lan[0] ?? '';
      input('invite').value = base ? `${base}/?room=${m.code}` : '';
      $('roomCode').textContent = m.code;
      $('roomTag').textContent = `Room ${m.code}`;
      inRoom(true);
      status('You are in the room');
    } else if (m.t === 'players') {
      game.setPlayers(m.list);
      names = new Map(m.list.map((p) => [p.id, p.name]));
      $('roster').replaceChildren(...m.list.map((p) => {
        const li = document.createElement('li');
        li.textContent = `${p.name}${p.id === game.online?.id ? ' (you)' : ''}${p.host ? ' • host' : ''}`;
        return li;
      }));
      $('closeRoom').hidden = !game.online?.host;
    } else if (m.t === 'snap') game.applySnapshot(m);
    else if (m.t === 'said') {
      const who = m.id === game.online?.id ? 'You' : names.get(m.id) ?? 'Friend';
      game.say(`${who}: ${QUICK[m.i]}`);
    }
    else if (m.t === 'correct') game.correct(m.s);
    else if (m.t === 'left') drop('You left the room');
    else if (m.t === 'closed') drop('The host closed the room');
    else if (m.t === 'error') status(m.message);
  };

  const enter = async (kind: 'create' | 'join') => {
    const name = input('pname').value.trim(), server = input('server').value.trim(), code = input('code').value.trim();
    if (!server) return status('Enter the server address');
    if (kind === 'join' && code.length !== 6) return status('A room code has 6 characters');
    remember.set('name', name);
    status('Connecting… a sleeping free server can take a minute');
    remember.set('server', server);
    try {
      if (!net.open) await net.connect(server);
      net.send(kind === 'create' ? { t: 'create', name } : { t: 'join', name, code });
    } catch {
      status('Server not reachable. Is start-multiplayer running, and is the address right?');
    }
  };

  input('pname').value = remember.get('name');
  // The app has no web address of its own: it uses the server it was built for, or the one typed before.
  input('server').value = import.meta.env.VITE_SERVER || (inApp ? remember.get('server')
    : location.protocol.startsWith('http') && location.port !== '5173' ? location.host : 'localhost:8080');
  $('multiBtn').addEventListener('click', screen.show);
  $('lobbyBack').addEventListener('click', screen.menu);
  $('create').addEventListener('click', () => void enter('create'));
  $('join').addEventListener('click', () => void enter('join'));
  $('ride').addEventListener('click', () => { ($('ride') as HTMLButtonElement).blur(); screen.ride(); });
  $('leave').addEventListener('click', () => net.send({ t: 'leave' }));
  $('closeRoom').addEventListener('click', () => net.send({ t: 'close' }));
  $('copy').addEventListener('click', () => {
    const box = input('invite');
    box.select();
    // The clipboard API needs https; the older command also works on a Wi-Fi address.
    status(document.execCommand('copy') ? 'Invite link copied' : 'Select the link and press Ctrl+C');
  });

  // Opened from an invite link: go straight to the join screen.
  const invited = new URLSearchParams(location.search).get('room');
  if (invited) {
    input('code').value = invited.slice(0, 6);
    screen.show();
    status('Type your name and press Join room');
  }

  let since = 0;
  return (dt: number) => {
    if (!game.online || (since += dt) < 0.05) return;
    since = 0;
    net.send({ t: 'state', s: game.netState });
  };
}
