import * as THREE from 'three';
import barkUrl from './assets/bark.webp';
import brickUrl from './assets/brick.webp';
import dirtUrl from './assets/dirt.webp';
import grassUrl from './assets/grassground.webp';
import plasterUrl from './assets/plaster.webp';
import soilUrl from './assets/soil.webp';

/** Deterministic random numbers so every run builds the same world. */
export function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// ---------- Photo textures (CC0, see CREDITS.md) ----------
const loader = new THREE.TextureLoader();
function photo(url: string) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
export const photos = () => ({
  bark: photo(barkUrl), brick: photo(brickUrl), dirt: photo(dirtUrl),
  grass: photo(grassUrl), plaster: photo(plasterUrl), soil: photo(soilUrl),
});

// ---------- Canvas helpers ----------
export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
}
export function canvasTexture(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * Turns a painted canvas into a cut-out texture for leaves and grass. Clear texels take the average
 * colour (no dark fringes) and each mip level keeps the same covered area, so trees do not thin out far away.
 */
function cutout(c: HTMLCanvasElement, maxBoost = 6) {
  const size = c.width;
  let data = c.getContext('2d')!.getImageData(0, 0, size, size).data;
  let r = 0, g = 0, b = 0, n = 0, covered = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 127) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  }
  r /= n; g /= n; b /= n;
  covered = n / (size * size);
  const base = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const solid = data[i + 3] > 40;
    base[i] = solid ? data[i] : r; base[i + 1] = solid ? data[i + 1] : g; base[i + 2] = solid ? data[i + 2] : b;
    base[i + 3] = data[i + 3];
  }
  const mips: { data: Uint8Array; width: number; height: number }[] = [{ data: base, width: size, height: size }];
  for (let s = size / 2, prev = base; s >= 1; s /= 2) {
    const next = new Uint8Array(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let k = 0; k < 4; k++) {
      const p = (y * 2 * s * 2 + x * 2) * 4 + k;
      next[(y * s + x) * 4 + k] = (prev[p] + prev[p + 4] + prev[p + s * 8] + prev[p + s * 8 + 4]) / 4;
    }
    prev = next;
    const out = next.slice();
    let lo = 0.2, hi = maxBoost;
    for (let step = 0; step < 10; step++) {
      const mid = (lo + hi) / 2;
      let count = 0;
      for (let i = 3; i < next.length; i += 4) if (next[i] * mid > 127) count++;
      if (count / (s * s) > covered) hi = mid; else lo = mid;
    }
    for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, next[i] * lo);
    mips.push({ data: out, width: s, height: s });
  }
  const t = new THREE.DataTexture(base, size, size);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** One pointed leaf from (x, y) towards `a`. */
function leaf(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, wide: number, colour: string) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = colour;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.4, -wide, len, 0);
  g.quadraticCurveTo(len * 0.4, wide, 0, 0);
  g.fill();
  g.strokeStyle = 'rgba(220,235,150,0.35)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.85, 0); g.stroke();
  g.restore();
}
const green = (r: () => number, h: number, s: number, l: number) =>
  `hsl(${h + (r() - 0.5) * 18},${s + (r() - 0.5) * 16}%,${l + (r() - 0.5) * 18}%)`;

/** A round spray of compound leaves on twigs, as seen on neem (broad) or babul (fine). */
function leafSpray(seed: number, o: { twigs: number; leaves: number; len: number; wide: number; h: number; s: number; l: number }) {
  const [c, g] = canvas(512, 512);
  const r = rng(seed);
  for (let i = 0; i < o.twigs; i++) {
    const a = (i / o.twigs) * Math.PI * 2 + r() * 0.7, reach = 90 + r() * 120;
    const x0 = 256 + Math.cos(a) * r() * 70, y0 = 256 + Math.sin(a) * r() * 70;
    const x1 = 256 + Math.cos(a) * reach, y1 = 256 + Math.sin(a) * reach;
    const mx = (x0 + x1) / 2 + (r() - 0.5) * 70, my = (y0 + y1) / 2 + (r() - 0.5) * 70;
    g.strokeStyle = '#5a4a2c'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    const dark = i < o.twigs * 0.4 ? -9 : 4;   // the first twigs end up underneath
    for (let k = 0; k < o.leaves; k++) {
      const t = k / o.leaves, u = 1 - t;
      const x = u * u * x0 + 2 * u * t * mx + t * t * x1, y = u * u * y0 + 2 * u * t * my + t * t * y1;
      const dir = Math.atan2(y1 - my, x1 - mx) + (k % 2 ? 1 : -1) * (0.8 + r() * 0.5);
      leaf(g, x, y, dir, o.len * (0.7 + r() * 0.6), o.wide, green(r, o.h, o.s, o.l + dark));
    }
  }
  return cutout(c);
}
export const neemLeaves = () => leafSpray(11, { twigs: 30, leaves: 22, len: 46, wide: 13, h: 92, s: 46, l: 31 });
export const babulLeaves = () => leafSpray(23, { twigs: 36, leaves: 42, len: 21, wide: 5, h: 76, s: 38, l: 33 });
export const bushLeaves = () => leafSpray(31, { twigs: 30, leaves: 18, len: 44, wide: 15, h: 105, s: 44, l: 29 });

/** A date palm frond: central rib along +v with leaflets down both sides. */
export function palmFrond() {
  const [c, g] = canvas(512, 512);
  const r = rng(41);
  for (let k = 0; k < 64; k++) {
    const t = k / 64, y = 8 + t * 480, width = Math.sin(Math.min(1, t * 0.85 + 0.12) * Math.PI) * 235 + 18;
    for (const side of [-1, 1]) {
      const a = Math.atan2(70 + r() * 30, side * width);
      leaf(g, 256, y, a, Math.hypot(width, 80) * (0.88 + r() * 0.2), 9, green(r, 84, 42, 30));
    }
  }
  g.strokeStyle = '#8a8a3e'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 500); g.stroke();
  return cutout(c);
}

/** A tuft of dry grass blades growing up from the bottom edge. */
export function grassTuft() {
  const [c, g] = canvas(256, 256);
  const r = rng(53);
  for (let i = 0; i < 130; i++) {
    const x = 128 + (r() - 0.5) * 150, lean = (r() - 0.5) * 110, h = 80 + r() * 170;
    g.strokeStyle = green(r, 50 + (i % 3) * 12, 34, 42 + r() * 12);
    g.lineWidth = 2 + r() * 2.5;
    g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + lean * 0.2, 256 - h * 0.7, x + lean, 256 - h); g.stroke();
  }
  // Row 0 of the data is v = 0, so flip to keep the roots at the bottom of the card.
  const [f, fg] = canvas(256, 256);
  fg.translate(0, 256); fg.scale(1, -1); fg.drawImage(c, 0, 0);
  return cutout(f, 1.15);   // thin blades: boosting far mips would turn a tuft into a square
}

/** Whole tree seen from the side, for the far rows beyond the play area. */
export function farTree() {
  const [c, g] = canvas(256, 256);
  const r = rng(67);
  g.strokeStyle = '#4a3826'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 130); g.lineTo(90, 90); g.moveTo(128, 150); g.lineTo(175, 95); g.stroke();
  for (let i = 0; i < 1700; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = 128 + Math.cos(a) * d * 112, y = 98 + Math.sin(a) * d * 84;
    leaf(g, x, y, r() * 7, 15, 5, green(r, 88, 36, 22 + (170 - y) * 0.09));
  }
  const [f, fg] = canvas(256, 256);
  fg.translate(0, 256); fg.scale(1, -1); fg.drawImage(c, 0, 0);
  return cutout(f);
}

/** Smooth tiling value noise; used for clouds, ground variation and worn paint. */
export function noiseTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const r = rng(97);
  const lattices = [8, 16, 32, 64, 128].map((n) => ({ n, v: Array.from({ length: n * n }, r) }));
  const sample = (l: { n: number; v: number[] }, x: number, y: number) => {
    const fx = (x / size) * l.n, fy = (y / size) * l.n, ix = Math.floor(fx), iy = Math.floor(fy);
    const s = (t: number) => t * t * (3 - 2 * t), tx = s(fx - ix), ty = s(fy - iy);
    const at = (a: number, b: number) => l.v[((b % l.n) * l.n) + (a % l.n)];
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5;
    for (const l of lattices) { v += sample(l, x, y) * amp; amp *= 0.55; }
    const i = (y * size + x) * 4;
    data[i] = Math.min(255, (v / 1.05) * 255);
    data[i + 1] = sample(lattices[3], x, y) * 255;
    data[i + 2] = r() * 255;
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Fine-grained asphalt with aggregate chips and a few sealed cracks. */
export function asphalt() {
  const [c, g] = canvas(512, 512);
  const r = rng(5);
  const img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 74 + (r() - 0.5) * 26 + (r() > 0.975 ? 34 : 0) - (r() > 0.98 ? 20 : 0);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v + 2; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(20,20,22,0.55)';
  g.lineWidth = 1.5;
  for (let k = 0; k < 5; k++) {
    let x = r() * 512, y = r() * 512;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 14; i++) { x += (r() - 0.5) * 30; y += r() * 14; g.lineTo(x, y); }
    g.stroke();
  }
  return canvasTexture(c, true);
}

/** Corrugated tin, one rib per 1/8 of the tile. */
export function corrugated() {
  const [c, g] = canvas(256, 256);
  const r = rng(61);
  for (let x = 0; x < 256; x++) {
    const v = 165 + 55 * Math.sin((x / 256) * Math.PI * 16);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${110 + r() * 50},${60 + r() * 30},30,${r() * 0.3})`;
    g.fillRect(r() * 256, r() * 256, 2 + r() * 8, 4 + r() * 50);
  }
  return canvasTexture(c, true);
}

/** Slots of the door and window sheet, as [x, y, width, height] in pixels of a 1024×512 canvas. */
export const SLOTS = {
  shutterWindow: [0, 0, 256, 256], grillWindow: [256, 0, 256, 256], door: [512, 0, 192, 384],
  rolling: [704, 0, 320, 256], dark: [0, 256, 256, 128], doorBlue: [256, 256, 192, 256],
} as const;

/** Painted joinery plus a matching sheet of the parts that light up at night. */
export function joinery() {
  const [c, g] = canvas(1024, 512);
  const [e, eg] = canvas(1024, 512);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, 1024, 512);
  const rect = (x: number, y: number, w: number, h: number, colour: string) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  const glass = (x: number, y: number, w: number, h: number) => {
    const sky = g.createLinearGradient(x, y, x + w, y + h);
    sky.addColorStop(0, '#6d8494'); sky.addColorStop(0.45, '#2c3a45'); sky.addColorStop(1, '#141b22');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    eg.fillStyle = '#fff'; eg.fillRect(x, y, w, h);
  };
  const bars = (x: number, y: number, w: number, h: number, n: number) => {
    for (let k = 1; k < n; k++) {
      rect(x + (w * k) / n - 2, y, 4, h, '#2b2b2b'); eg.fillStyle = '#000'; eg.fillRect(x + (w * k) / n - 2, y, 4, h);
    }
    rect(x, y + h * 0.35, w, 4, '#2b2b2b'); rect(x, y + h * 0.68, w, 4, '#2b2b2b');
  };
  // Open wooden shutters around glazing.
  rect(0, 0, 256, 256, '#d9d0bd'); glass(62, 18, 132, 220); bars(62, 18, 132, 220, 4);
  for (const x of [10, 196]) {
    rect(x, 12, 50, 232, '#2f6f73');
    for (let y = 22; y < 234; y += 14) rect(x + 6, y, 38, 6, '#1f4d52');
  }
  // Iron-grilled window.
  rect(256, 0, 256, 256, '#e8e0cc'); rect(268, 12, 232, 232, '#6b4226'); glass(282, 26, 204, 204);
  rect(381, 26, 6, 204, '#6b4226'); bars(282, 26, 204, 204, 9);
  // Panelled wooden door.
  rect(512, 0, 192, 384, '#d9d0bd'); rect(524, 12, 168, 372, '#5f3418'); rect(606, 12, 4, 372, '#2e1708');
  for (const x of [538, 620]) for (const [y, h] of [[28, 90], [134, 140], [290, 76]]) {
    rect(x, y, 56, h, '#7a4724'); rect(x + 7, y + 7, 42, h - 14, '#693b1c');
  }
  rect(594, 200, 8, 22, '#c8a94a'); rect(614, 200, 8, 22, '#c8a94a');
  // Rolled-down steel shutter.
  rect(704, 0, 320, 256, '#8c9398');
  for (let y = 0; y < 256; y += 14) { rect(704, y, 320, 5, '#b4bbc0'); rect(704, y + 10, 320, 3, '#5f666b'); }
  // Shop interior: dim shelves of goods, lit at night.
  rect(0, 256, 256, 128, '#241a12'); eg.fillStyle = '#5a4020'; eg.fillRect(0, 256, 256, 128);
  const r = rng(71);
  for (let y = 270; y < 380; y += 30) {
    rect(0, y + 22, 256, 4, '#6b4a2c');
    for (let x = 4; x < 250; x += 11) {
      const h = 10 + r() * 14, col = `hsl(${r() * 360},${40 + r() * 35}%,${32 + r() * 28}%)`;
      rect(x, y + 22 - h, 8, h, col); eg.fillStyle = col; eg.fillRect(x, y + 22 - h, 8, h);
    }
  }
  // Blue-painted plank door.
  rect(256, 256, 192, 256, '#d9d0bd'); rect(266, 266, 172, 246, '#2a5d8f');
  for (let x = 266; x < 438; x += 29) rect(x, 266, 2, 246, '#1b3f63');
  rect(266, 300, 172, 10, '#1b3f63'); rect(266, 450, 172, 10, '#1b3f63'); rect(360, 380, 8, 30, '#c8c8c8');
  const map = canvasTexture(c), lit = canvasTexture(e);
  return { map, lit };
}

/** A hand-painted board: two-tone ground, border and slightly worn lettering. */
export function signTexture(lines: string[], bg: string, fg = '#fff', w = 512, h = 256) {
  const [c, g] = canvas(w, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, bg); grad.addColorStop(1, '#' + new THREE.Color(bg).multiplyScalar(0.7).getHexString());
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowOffsetY = 3;
  lines.forEach((l, i) => {
    g.font = `bold ${i === 0 ? h * 0.3 : h * 0.18}px sans-serif`;
    g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.3, w - 48);
  });
  g.shadowColor = 'transparent';
  const r = rng(lines[0].length * 131 + 7);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(150,130,100,${r() * 0.18})`;
    g.fillRect(r() * w, r() ** 0.3 * h, 2 + r() * 5, 2 + r() * 4);
  }
  return canvasTexture(c);
}
