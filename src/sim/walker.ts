import { damp, wrapAngle } from '../core/math';
import { resolve, type Circle } from './collision';

export interface WalkerState { x: number; z: number; heading: number; speed: number }
export const WALK_SPEED = 1.7;
export const RUN_SPEED = 4.8;

/** moveX/moveZ is the wanted world direction (zero = stop). */
export function stepWalker(s: WalkerState, moveX: number, moveZ: number, run: boolean, dt: number, obstacles: readonly Circle[]) {
  const len = Math.hypot(moveX, moveZ);
  const target = len > 0 ? (run ? RUN_SPEED : WALK_SPEED) : 0;
  s.speed += (target - s.speed) * damp(12, dt);
  if (len > 0) s.heading += wrapAngle(Math.atan2(moveX, moveZ) - s.heading) * damp(14, dt);
  if (s.speed < 0.02) { s.speed = 0; return; }
  const c = resolve(s.x + Math.sin(s.heading) * s.speed * dt, s.z + Math.cos(s.heading) * s.speed * dt, 0.3, obstacles);
  s.x = c.x; s.z = c.z;
}
