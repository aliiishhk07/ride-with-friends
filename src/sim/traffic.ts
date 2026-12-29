import { clamp } from '../core/math';
import type { Circle } from './collision';
import { LANES, laneOffset, nearestCopy, roadCenterX, roadHeading } from './layout';

export type Kind = 'car' | 'auto' | 'bus' | 'truck' | 'moto';
export const KINDS: Record<Kind, { length: number; radius: number; cruise: number }> = {
  car: { length: 4, radius: 0.85, cruise: 13 },
  auto: { length: 2.7, radius: 0.7, cruise: 8 },
  bus: { length: 9, radius: 1.25, cruise: 10 },
  truck: { length: 7.5, radius: 1.25, cruise: 9 },
  moto: { length: 2, radius: 0.45, cruise: 11 },
};
/** Traffic repeats every stretch of highway; each player sees the copy nearest to them. */
export const LOOP = 400;

export interface Vehicle {
  kind: Kind;
  dir: 1 | -1;       // +1 drives towards +Z
  lane: number;      // 0 = fast lane beside the median
  z: number;
  speed: number;
  waiting: number;   // seconds stopped because of the player
  honk: number;      // seconds of horn left
}

/** India drives on the left: heading +Z that is the +X side of the road. */
export function pose(v: Pick<Vehicle, 'dir' | 'z' | 'lane'>) {
  const h = roadHeading(v.z), offset = v.dir * laneOffset(v.lane);
  return { x: roadCenterX(v.z) + Math.cos(h) * offset, z: v.z - Math.sin(h) * offset, heading: v.dir === 1 ? h : h + Math.PI };
}

/** Three vehicles in every lane. Heavy and slow ones keep to the outer (left) lanes, as on Indian highways. */
export function newTraffic(): Vehicle[] {
  const lanes: Kind[][] = [['car', 'car', 'car'], ['car', 'moto', 'car'], ['bus', 'car', 'truck'], ['auto', 'truck', 'moto']];
  const pace = [1.35, 1.15, 1, 0.9];
  const all: Vehicle[] = [];
  for (const dir of [1, -1] as const) for (let lane = 0; lane < LANES; lane++) lanes[lane].forEach((kind, k) => {
    const z = -LOOP + 60 + k * 270 + lane * 47 + (dir === 1 ? 0 : 101);
    all.push({ kind, dir, lane, z: z > LOOP ? z - 2 * LOOP : z, speed: KINDS[kind].cruise * pace[lane], waiting: 0, honk: 0 });
  });
  return all;
}

/** Circles covering a vehicle, for collisions. */
export function circles(v: Vehicle): Circle[] {
  const { length, radius } = KINDS[v.kind], p = pose(v);
  const n = Math.max(1, Math.round(length / (radius * 1.6)));
  return Array.from({ length: n }, (_, i) => {
    const d = n === 1 ? 0 : -length / 2 + radius + (i * (length - 2 * radius)) / (n - 1);
    return { x: p.x + Math.sin(p.heading) * d, z: p.z + Math.cos(p.heading) * d, r: radius };
  });
}

/** Each vehicle cruises in its lane and slows for whatever is ahead of it, including the player. */
export function stepTraffic(all: Vehicle[], people: readonly { x: number; z: number }[], dt: number) {
  const wrap = (d: number) => ((d % (2 * LOOP)) + 2 * LOOP) % (2 * LOOP);
  for (const v of all) {
    const spec = KINDS[v.kind];
    let gap = Infinity, blockedByPlayer = false;
    for (const o of all) {
      if (o === v || o.dir !== v.dir || o.lane !== v.lane) continue;
      const g = wrap((o.z - v.z) * v.dir) - (spec.length + KINDS[o.kind].length) / 2;
      if (g < gap && g > -spec.length) gap = g;
    }
    for (const p of people) {
      const ahead = (nearestCopy(p.z, v.z) - v.z) * v.dir;
      const lateral = Math.abs(p.x - pose({ dir: v.dir, lane: v.lane, z: p.z }).x);
      const g = ahead - spec.length / 2 - 0.6;
      if (ahead > 0 && lateral < spec.radius + 0.6 && g < gap) { gap = g; blockedByPlayer = true; }
    }
    // Fastest speed from which it can still stop 2 m short at 4 m/s².
    const target = Math.min(spec.cruise * [1.35, 1.15, 1, 0.9][v.lane], Math.sqrt(Math.max(0, 8 * (gap - 2))));
    v.speed += clamp(target - v.speed, -8 * dt, 2 * dt);
    if (gap < 0.3) v.speed = 0;
    v.z += v.dir * v.speed * dt;
    if (v.z > LOOP) v.z -= 2 * LOOP;
    if (v.z < -LOOP) v.z += 2 * LOOP;

    v.honk = Math.max(0, v.honk - dt);
    v.waiting = blockedByPlayer && v.speed < 1 ? v.waiting + dt : 0;
    if (v.waiting > 1.2) { v.honk = 0.6; v.waiting = -2.5; }
  }
}
