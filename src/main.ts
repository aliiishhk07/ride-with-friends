import * as THREE from 'three';
import { Sound } from './core/audio';
import { Input } from './core/input';
import { Game } from './game';
import { setupLobby } from './ui/lobby';
import { App } from '@capacitor/app';
import { drawFull, drawMini } from './ui/map';
import { drawIcons, icon } from './ui/icons';
import { setupSettings } from './ui/settings';
import { setupTouch, touchText } from './ui/touch';
import { REGIONS, REGION_NAMES } from './world/themes';
import { engineOn } from './sim/care';
import { KINDS_OWN, PAINTS, PAINT_NAMES, SPECS } from './sim/garage';
import { MISSIONS } from './sim/missions';
import { clockText, dayPart } from './sim/time';
import { Post } from './world/post';
import './ui/style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function start() {
  drawIcons();
  const canvas = $<HTMLCanvasElement>('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1800);
  const input = new Input();
  const game = new Game(camera, canvas);

  const sound = new Sound();
  const toggleSound = () => {
    sound.setEnabled(!sound.enabled);
    $('sound').textContent = `Sound: ${sound.enabled ? 'On' : 'Off'}`;
  };
  $('sound').addEventListener('click', toggleSound);
  const typing = (e: Event) => e.target instanceof HTMLInputElement;
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !typing(e)) toggleSound(); });

  let low = false;
  const post = new Post(renderer);
  const resize = () => {
    renderer.setPixelRatio(low ? 0.7 : Math.min(devicePixelRatio, 1));
    renderer.setSize(innerWidth, innerHeight);
    post.resize();
    game.viewHeight = renderer.domElement.height;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  let paused = true;
  const menu = $('menu');
  const board = $('missions');
  const setPaused = (p: boolean) => {
    paused = p;
    board.hidden = true;
    $('settings').hidden = true;
    $('garage').hidden = true;
    menu.hidden = !p;
    $('lobby').hidden = true;
    // In a room the world keeps running behind the menu; only your own controls stop.
    if (p && !game.online) sound.suspend(); else sound.start();
    input.clear();
    input.enabled = !p;
  };
  $('play').addEventListener('click', () => {
    setPaused(false);
    $('play').textContent = 'RESUME';
    $('restart').hidden = false;
    $<HTMLButtonElement>('play').blur();
  });
  const openMissions = () => {
    setPaused(true);
    menu.hidden = true;
    board.hidden = false;
    $('list').replaceChildren(...MISSIONS.map((m) => {
      const b = document.createElement('button');
      const state = game.run?.def.id === m.id ? ' (active)' : game.completed.has(m.id) ? ' ✓' : '';
      const title = document.createElement('b'), about = document.createElement('span');
      title.textContent = `${m.title}${state}  •  ₹${m.reward}`;
      about.textContent = m.about;
      b.append(title, about);
      b.addEventListener('click', () => { game.start(m.id); resume(); });
      return b;
    }));
    $('cancel').hidden = !game.run;
  };
  const resume = () => {
    setPaused(false);
    $('play').textContent = 'RESUME';
    $('restart').hidden = false;
  };
  $('missionsBtn').addEventListener('click', openMissions);
  const regionBtn = $('regionBtn');
  regionBtn.addEventListener('click', () => {
    const next = REGIONS[(REGIONS.indexOf(game.region) + 1) % REGIONS.length];
    regionBtn.textContent = 'Travelling…';
    // Give the browser a frame to show the label before the new place is built.
    setTimeout(() => { game.travel(next); regionBtn.textContent = `Destination: ${REGION_NAMES[game.region]}`; }, 30);
  });
  setInterval(() => { if (!menu.hidden && regionBtn.textContent !== 'Travelling…') regionBtn.textContent = `Destination: ${REGION_NAMES[game.region]}`; }, 500);

  const drawGarage = () => {
    $('rides').replaceChildren(...KINDS_OWN.map((k) => {
      const b = document.createElement('button'), title = document.createElement('b'), about = document.createElement('span');
      title.textContent = SPECS[k].name + (game.kind === k ? ' ✓' : '');
      about.textContent = SPECS[k].about;
      b.dataset.kind = k;
      b.append(title, about);
      b.addEventListener('click', () => pick(k, game.colour));
      return b;
    }));
    $('paints').replaceChildren(...PAINTS.map((c, i) => {
      const b = document.createElement('button');
      b.style.background = '#' + c.toString(16).padStart(6, '0');
      b.className = game.colour === i ? 'on' : '';
      b.title = PAINT_NAMES[i];
      b.setAttribute('aria-label', PAINT_NAMES[i]);
      b.addEventListener('click', () => pick(game.kind, i));
      return b;
    }));
  };
  const pick = (k: (typeof KINDS_OWN)[number], c: number) => {
    $('garageStatus').textContent = game.choose(k, c) ? `${SPECS[k].name}, ${PAINT_NAMES[c]}` : 'Get off your vehicle first (stop, then press E)';
    drawGarage();
  };
  const openGarage = () => {
    setPaused(true);
    menu.hidden = true;
    $('garage').hidden = false;
    $('garageStatus').textContent = '';
    drawGarage();
  };
  $('garageBtn').addEventListener('click', openGarage);
  $('garageBack').addEventListener('click', () => resume());
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyC' || e.repeat || typing(e)) return;
    if ($('garage').hidden) openGarage(); else resume();
  });
  $('close').addEventListener('click', resume);
  $('cancel').addEventListener('click', () => { game.cancelMission(); resume(); });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyJ' || e.repeat || typing(e)) return;
    if (board.hidden) openMissions(); else resume();
  });
  $('restart').addEventListener('click', () => { game.reset(); setPaused(false); $<HTMLButtonElement>('restart').blur(); });
  $('quality').addEventListener('click', () => {
    low = !low;
    renderer.shadowMap.enabled = !low;
    game.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    $('quality').textContent = `Graphics: ${low ? 'Low' : 'Normal'}`;
    resize();
  });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !typing(e) && $('play').textContent === 'RESUME') setPaused(!paused); });
  addEventListener('blur', () => { if (!paused && !game.online) setPaused(true); });

  const sync = setupLobby(game, {
    show: () => { setPaused(true); menu.hidden = true; $('lobby').hidden = false; },
    ride: resume,
    menu: () => setPaused(true),
  });

  setupTouch(input, { missions: openMissions, garage: openGarage, menu: () => setPaused(true) });

  const mini = $<HTMLCanvasElement>('minimap').getContext('2d')!, big = $('bigmap').querySelector('canvas')!.getContext('2d')!;
  const toggleMap = () => { $('bigmap').hidden = !$('bigmap').hidden; };
  $('minimap').addEventListener('click', toggleMap);
  $('mapClose').addEventListener('click', toggleMap);
  addEventListener('keydown', (e) => { if (!paused && !e.repeat && !typing(e) && e.code === 'KeyN') toggleMap(); });

  // Android's back button closes the map, then opens the menu, then leaves the game.
  if ('Capacitor' in window) void App.addListener('backButton', () => {
    if (!$('bigmap').hidden) toggleMap();
    else if (!paused) setPaused(true);
    else if (menu.hidden) setPaused(true);
    else void App.exitApp();
  });

  // Trip actions: buttons for whatever can be done here, also on number keys.
  let shown = '', saveShot = false;
  const drawActions = () => {
    const list = paused ? [] : game.actions(), key = list.map((a) => a.id + a.label).join();
    if (key === shown) return;
    shown = key;
    $('actions').replaceChildren(...list.map((a, i) => {
      const b = document.createElement('button');
      // Labels start with a picture: show it in a circle with a short caption underneath.
      const [picture, ...words] = a.label.split(' ');
      const round = document.createElement('i'), text = document.createElement('span');
      round.textContent = picture;
      text.textContent = document.body.classList.contains('touch') ? words.join(' ') : `${i + 1} · ${words.join(' ')}`;
      b.append(round, text);
      b.dataset.act = a.id;
      b.addEventListener('click', () => { game.act(a.id); b.blur(); });
      return b;
    }));
  };
  const photo = () => {
    const on = document.body.classList.toggle('photo');
    $('photoBtn').innerHTML = icon(on ? 'close' : 'camera');
    $<HTMLButtonElement>('photoBtn').blur();
  };
  $('photoBtn').addEventListener('click', photo);
  $('shot').addEventListener('click', () => { saveShot = true; });
  addEventListener('keydown', (e) => {
    if (paused || e.repeat || typing(e)) return;
    if (e.code === 'KeyP') photo();
    const n = /^Digit([1-9])$/.exec(e.code);
    if (n) { const a = game.actions()[+n[1] - 1]; if (a) game.act(a.id); }
  });

  $('settingsBtn').addEventListener('click', () => { setPaused(true); menu.hidden = true; $('settings').hidden = false; });
  $('settingsBack').addEventListener('click', () => setPaused(true));
  $('full').addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  });
  const settings = setupSettings((s) => {
    input.steering = s.steer === 'Soft' ? 0.65 : 1;
    document.body.dataset.size = s.size;
    document.body.dataset.fps = s.fps;
    $('fps').hidden = s.fps === 'Hide';
  });

  const STEP = 1 / 120;
  let last = performance.now(), acc = 0, frames = 0, fpsTime = 0;
  renderer.setAnimationLoop((now) => {
    const elapsed = Math.max(0, (now - last) / 1000);
    last = now;
    frames++;
    fpsTime += elapsed;
    if (fpsTime >= 0.5) {
      $('fps').textContent = `${Math.round(frames / fpsTime)} FPS`;
      frames = 0; fpsTime = 0;
    }
    if (!paused || game.online) {
      acc += Math.min(elapsed, 0.1);
      for (; acc >= STEP; acc -= STEP) {
        game.update(input, STEP);
        input.endFrame();
      }
      game.render(acc / STEP, Math.min(elapsed, 0.1));
      sync(elapsed);
    }
    const riding = game.mode === 'riding';
    document.body.classList.toggle('riding', riding);
    if (riding) input.stick = input.stickY = 0;
    $('fade').classList.toggle('on', game.sleeping > 0.6 && game.sleeping < 3.2);
    const meter = (id: string, value: number, low: number) => {
      $(id).style.setProperty('--v', String(Math.round(value)));
      $(id).classList.toggle('low', value < low);
    };
    for (const k of ['food', 'water', 'energy'] as const) meter(k, game.trip[k], 20);
    meter('fuel', game.care.fuel, 15);
    meter('cond', game.care.condition, 40);
    $('dash').style.setProperty('--v', String(Math.min(100, (game.speedKmh / game.maxKmh) * 100)));
    drawActions();
    if (!paused) {
      drawMini(mini, game.mapData);
      if (!$('bigmap').hidden) drawFull(big, game.mapData);
    } else $('bigmap').hidden = true;
    sound.update(riding && engineOn(game.care), game.bike.rpm * game.spec.pitch, input.forward, riding ? game.bike.speed : 0, riding && input.held('KeyH'), game.trafficHorn, game.weather.rain);
    const { money } = game.care;
    $('money').textContent = `₹${Number.isFinite(money) ? Math.round(money) : '∞'} • ${game.weather.kind.toUpperCase()}`;
    $('objective').textContent = game.objective;
    $('clock').textContent = `${clockText(game.hour)} • ${dayPart(game.hour)}`;
    $('help').hidden = settings.help === 'Hide' || game.follow.firstPerson || (riding && Math.abs(game.bike.speed) > 1);
    $('speed').textContent = String(game.speedKmh);
    $('mode').textContent = game.mode === 'riding' ? `G ${game.bike.speed < -0.05 ? 'R' : game.bike.gear}` : 'ON FOOT';
    const touch = document.body.classList.contains('touch');
    $('prompt').textContent = paused ? '' : touch ? touchText(game.prompt) : game.prompt;
    if (low || document.body.classList.contains('touch')) renderer.render(game.scene, camera);
    else post.render(game.scene, camera, game.sun.dir, game.sun.glare,
      game.mode === 'riding' ? Math.min(1, Math.max(0, (Math.abs(game.bike.speed) - 12) / 22)) : 0);
    // The canvas can only be read in the same frame it was drawn.
    if (saveShot) {
      saveShot = false;
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'ride-with-friends.png';
      a.click();
    }
  });

  // Read-only hook used by the automated browser test.
  (window as unknown as { __ir: unknown }).__ir = { game, renderer, sound, camera };
}

/** Keeps the loading screen up while the world is built, and long enough to be read. */
const MIN_LOADING = 2200;
const hideLoader = () => {
  const loader = $('loader');
  loader.classList.add('done');
  setTimeout(() => loader.remove(), 700);
};
// Let the loading screen appear before the heavy work starts.
requestAnimationFrame(() => setTimeout(() => {
  try {
    start();
    $('loadText').textContent = 'Ready to ride';
    setTimeout(hideLoader, Math.max(100, MIN_LOADING - performance.now()));
  } catch (err) {
    console.error(err);
    $('error').textContent = 'Could not start 3D graphics. Update your graphics driver or enable hardware acceleration in the browser.';
    hideLoader();
  }
}, 40));
