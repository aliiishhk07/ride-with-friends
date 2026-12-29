// The small round map while riding and the full route map.
import { MAP_END, SEGMENT, WORLD_HALF_LENGTH, roadCenterX } from '../sim/layout';
import { DHABA, GARAGE, PUMP } from '../sim/stations';
import { REGIONS, REGION_NAMES } from '../world/themes';
import { trailPoints } from '../world/trails';

export interface MapData { me: { x: number; z: number; h: number }; friends: { name: string; x: number; z: number }[] }

const TRAILS = REGIONS.flatMap((r, i) => trailPoints(r).map((t) => t.map((p) => ({ x: p.x, z: p.z + i * SEGMENT }))));
const PLACES = REGIONS.flatMap((_, i) => ([['⛽', PUMP], ['🔧', GARAGE], ['🍛', DHABA]] as const).map(([mark, p]) => ({ mark, x: p.x, z: p.z + i * SEGMENT })));

/** Metres to the closest petrol pump and whether it is ahead (towards Ladakh) or behind. */
export function nearestPump(z: number) {
  const best = REGIONS.map((_, i) => PUMP.z + i * SEGMENT).reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a));
  return { metres: Math.round(Math.abs(best - z) / 10) * 10, ahead: best >= z };
}

type Point = (x: number, z: number) => [number, number];

function line(g: CanvasRenderingContext2D, pts: { x: number; z: number }[], at: Point, width: number, colour: string, dash: number[] = []) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(...at(p.x, p.z)) : g.moveTo(...at(p.x, p.z))));
  g.lineWidth = width; g.strokeStyle = colour; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
}
function road(from: number, to: number, step: number) {
  const pts = [];
  for (let z = from; z <= to; z += step) pts.push({ x: roadCenterX(z), z });
  return pts;
}
function dot(g: CanvasRenderingContext2D, [x, y]: [number, number], colour: string, r = 5) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = colour; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
}
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, colour = '#fff') {
  g.font = `600 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = colour; g.fillText(s, x, y);
}

/** Round map around the player, the way of travel to Ladakh pointing up. */
export function drawMini(g: CanvasRenderingContext2D, d: MapData) {
  const size = g.canvas.width, c = size / 2, scale = size / 260;
  const at: Point = (x, z) => [c - (x - d.me.x) * scale, c - (z - d.me.z) * scale];
  g.clearRect(0, 0, size, size);
  g.save();
  g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.clip();
  g.fillStyle = 'rgba(8,12,18,.66)'; g.fillRect(0, 0, size, size);
  for (const t of TRAILS) line(g, t, at, 3, '#c99a62', [5, 4]);
  line(g, road(Math.max(-WORLD_HALF_LENGTH, d.me.z - 190), Math.min(MAP_END, d.me.z + 190), 10), at, 34 * scale, '#8d949c');
  for (const p of PLACES) text(g, p.mark, ...at(p.x, p.z), size * 0.11);
  for (const f of d.friends) {
    // Friends off the edge stay on the rim, so you know which way to go.
    const [x, y] = at(f.x, f.z), r = Math.hypot(x - c, y - c), k = Math.min(1, (c - 9) / (r || 1));
    dot(g, [c + (x - c) * k, c + (y - c) * k], '#35c46a', size * 0.038);
  }
  g.restore();
  g.translate(c, c); g.rotate(-d.me.h);
  g.beginPath(); g.moveTo(0, -size * 0.085); g.lineTo(size * 0.055, size * 0.06); g.lineTo(0, size * 0.03); g.lineTo(-size * 0.055, size * 0.06); g.closePath();
  g.fillStyle = '#ffb02e'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** The whole route, Gujarat on the left to Ladakh on the right. */
export function drawFull(g: CanvasRenderingContext2D, d: MapData) {
  const w = g.canvas.width, h = g.canvas.height, pad = 20, scale = (w - pad * 2) / (MAP_END + WORLD_HALF_LENGTH);
  const at: Point = (x, z) => [pad + (z + WORLD_HALF_LENGTH) * scale, h / 2 + x * (h / 300)];
  g.clearRect(0, 0, w, h);
  REGIONS.forEach((r, i) => {
    const x = pad + i * SEGMENT * scale;
    g.fillStyle = ['#3d4a2c', '#6a5030', '#2f4a36', '#56687a', '#2f5540', '#6b5846'][i]; g.fillRect(x, 0, SEGMENT * scale, h);
    text(g, REGION_NAMES[r].split(' (')[0], x + (SEGMENT * scale) / 2, 20, 17);
  });
  for (const t of TRAILS) line(g, t, at, 3, '#e0b47a', [6, 4]);
  line(g, road(-WORLD_HALF_LENGTH, MAP_END, 20), at, 7, '#e8eaee');
  for (const p of PLACES) text(g, p.mark, at(p.x, p.z)[0], at(p.x, p.z)[1] + (p.mark === '🔧' ? 22 : -22), 16);
  for (const f of d.friends) { const [x, y] = at(f.x, f.z); dot(g, [x, y], '#35c46a', 7); text(g, f.name, x, y + 20, 14); }
  dot(g, at(d.me.x, d.me.z), '#ffb02e', 8);
  text(g, 'You', at(d.me.x, d.me.z)[0], at(d.me.x, d.me.z)[1] - 20, 14, '#ffd27a');
  const pump = nearestPump(d.me.z);
  text(g, `⛽ Nearest pump ${pump.metres} m ${pump.ahead ? '→' : '←'}     🔧 Garage     🍛 Dhaba     - - Dirt trail     ● Friends: ${d.friends.length}`, w / 2, h - 18, 15);
}
