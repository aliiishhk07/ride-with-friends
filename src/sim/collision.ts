import { clamp } from '../core/math';
import { THEMES } from '../world/themes';
import { MAP_END, WORLD_HALF_LENGTH, regionAt } from './layout';

export interface Circle { x: number; z: number; r: number }

/** Pushes a circle out of all obstacles and keeps it inside the map. */
export function resolve(x: number, z: number, radius: number, obstacles: readonly Circle[]) {
  let hit = false;
  let nx = 0, nz = 0;
  for (const o of obstacles) {
    const dx = x - o.x, dz = z - o.z, min = radius + o.r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= min * min) continue;
    const d = Math.sqrt(d2) || 0.0001;
    nx = dx / d; nz = dz / d;
    x = o.x + nx * min; z = o.z + nz * min;
    hit = true;
  }
  const width = THEMES[regionAt(z)].width;
  const cx = clamp(x, -width, width);
  const cz = clamp(z, -WORLD_HALF_LENGTH, MAP_END);
  if (cx !== x) { nx = Math.sign(cx - x); nz = 0; hit = true; }
  if (cz !== z) { nx = 0; nz = Math.sign(cz - z); hit = true; }
  return { x: cx, z: cz, hit, nx, nz };
}
