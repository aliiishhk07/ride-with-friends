import type { Input } from '../core/input';
import { icon, type Icon } from './icons';

/** Icon and caption of each button; pedals have grip lines instead of an icon. */
const LOOK: Record<string, [Icon | '', string]> = {
  '◀': ['left', ''], '▶': ['right', ''], BRAKE: ['', 'BRAKE'], GAS: ['', 'GAS'], RIDE: ['ride', ''], HORN: ['horn', ''],
  '☰': ['menu', ''], VIEW: ['view', 'View'], RUN: ['run', 'Run'], 'FUEL/FIX': ['fuel', 'Fuel'], HELP: ['help', 'Help'],
  MISSIONS: ['flag', 'Missions'], GARAGE: ['garage', 'Garage'], MENU: ['close', 'Pause'],
};

/** On-screen buttons for phones. Each finger is tracked separately, so steering and throttle work together. */
export function setupTouch(input: Input, actions: { missions(): void; garage(): void; menu(): void }) {
  const root = document.createElement('div');
  root.id = 'touch';
  const pad = (cls: string) => {
    const d = document.createElement('div');
    d.className = cls;
    root.append(d);
    return d;
  };
  const button = (parent: HTMLElement, label: string, code: string | (() => void)) => {
    const b = document.createElement('button');
    b.dataset.label = label;
    b.setAttribute('aria-label', label);
    const [name, text] = LOOK[label];
    b.innerHTML = (name ? icon(name) : '<em></em>') + (text ? `<span>${text}</span>` : '');
    b.dataset.key = typeof code === 'string' ? code : label;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (typeof code !== 'string') return;
      b.setPointerCapture(e.pointerId);
      b.classList.add('on');
      input.press(code);
    });
    if (typeof code === 'string') {
      const up = () => { b.classList.remove('on'); input.release(code); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    } else b.addEventListener('click', code);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    parent.append(b);
  };
  // Joystick for walking; the bike and car are steered with the arrow buttons.
  const stick = pad('stick'), knob = document.createElement('i');
  stick.append(knob);
  let finger = -1;
  const move = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    const r = stick.getBoundingClientRect(), reach = r.width / 2;
    let x = (e.clientX - r.left - reach) / reach, y = (e.clientY - r.top - reach) / reach;
    const len = Math.max(1, Math.hypot(x, y));
    x /= len; y /= len;
    knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`;
    const live = Math.hypot(x, y) > 0.2;   // dead zone
    input.stick = live ? -x : 0;
    input.stickY = live ? -y : 0;
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== finger) return;
    finger = -1; input.stick = input.stickY = 0; knob.style.transform = '';
  };
  stick.addEventListener('pointerdown', (e) => { e.preventDefault(); if (finger >= 0) return; finger = e.pointerId; stick.setPointerCapture(finger); move(e); });
  stick.addEventListener('pointermove', move);
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
  stick.addEventListener('lostpointercapture', end);

  const steer = pad('pad left'), drive = pad('pad right'), extra = pad('extras');
  button(steer, '◀', 'KeyA');
  button(steer, '▶', 'KeyD');
  button(drive, 'BRAKE', 'KeyS');
  button(drive, 'GAS', 'KeyW');
  button(drive, 'RIDE', 'KeyE');
  button(drive, 'HORN', 'KeyH');
  button(extra, '☰', () => extra.classList.toggle('open'));
  button(extra, 'VIEW', 'KeyV');
  button(extra, 'RUN', 'ShiftLeft');
  button(extra, 'FUEL/FIX', 'KeyF');
  button(extra, 'HELP', 'KeyB');
  button(extra, 'MISSIONS', actions.missions);
  button(extra, 'GARAGE', actions.garage);
  button(extra, 'MENU', actions.menu);
  document.body.append(root);

  const enable = () => document.body.classList.add('touch');
  if (matchMedia('(pointer: coarse)').matches) enable();
  addEventListener('touchstart', enable, { once: true, passive: true });
}

/** Keyboard wording in messages, rewritten for on-screen buttons. */
export const touchText = (t: string) => t
  .replace('W to ride', 'GAS to ride').replace('E to get off', 'RIDE to get off').replace('Press E to ride', 'Tap RIDE')
  .replace('Hold S', 'Hold BRAKE').replace('Press B', 'Tap HELP').replace('Hold F', 'Hold FUEL/FIX').replace('Press F', 'Tap FUEL/FIX')
  .replace('Press J', 'Tap MISSIONS').replace('Press E beside it', 'Tap RIDE beside it');
