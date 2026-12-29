import { clamp, damp } from '../core/math';
import { resolve, type Circle } from './collision';
import { surfaceAt, type Surface } from './layout';
import { SPECS, type Spec } from './garage';

export interface BikeState {
  x: number; z: number;
  heading: number;      // 0 = facing +Z
  speed: number;        // m/s, negative while backing up
  steer: number;        // front wheel angle, rad
  lean: number;         // rad
  accel: number;        // m/s², drives suspension pitch
  surface: Surface;
  reverseArmed: boolean;
  gear: number;         // 1..5, automatic
  shift: number;        // seconds of power cut left during a gear change
  rpm: number;
  front: Spring;        // suspension compression in metres, + = compressed
  rear: Spring;
}

export interface Spring { x: number; v: number }

/** Damped spring pulled towards the compression that the current load asks for. */
function stepSpring(s: Spring, target: number, dt: number) {
  s.v += ((target - s.x) * 120 - s.v * 22) * dt;   // critically damped: settles without bouncing
  s.x = clamp(s.x + s.v * dt, -0.05, 0.08);
}

export interface BikeInput { throttle: boolean; brake: boolean; handbrake: boolean; turn: number }

const SURFACES = {
  road: { grip: 8.5, rolling: 0.35, power: 1 },
  dirt: { grip: 4.5, rolling: 1.8, power: 0.6 },
};
export const REVERSE_SPEED = 3.5;   // bikes are pushed back with the feet
export const BIKE = { ...SPECS.bike, reverseSpeed: REVERSE_SPEED, surfaces: SURFACES };

export const newBike = (x: number, z: number, heading: number): BikeState => ({
  x, z, heading, speed: 0, steer: 0, lean: 0, accel: 0,
  surface: surfaceAt(x, z), reverseArmed: true,
  gear: 1, shift: 0, rpm: 1200, front: { x: 0, v: 0 }, rear: { x: 0, v: 0 },
});

/** Advances the bike by dt. Returns the impact speed if something was hit, else 0. */
export function stepBike(s: BikeState, i: BikeInput, dt: number, obstacles: readonly Circle[], cond = { grip: 1, power: 1 }, spec: Spec = SPECS.bike): number {
  s.surface = surfaceAt(s.x, s.z);
  const base = SURFACES[s.surface];
  const surf = { ...base, grip: base.grip * cond.grip, power: base.power * cond.power };
  const before = s.speed;
  let v = s.speed;

  // Braking to a stop must not roll straight into reverse: S has to be released first.
  if (!i.brake && Math.abs(v) < 0.05) s.reverseArmed = true;
  if (v > 0.05) s.reverseArmed = false;

  // Automatic gearbox: shift up near the top of a gear, down well below the previous one.
  s.shift = Math.max(0, s.shift - dt);
  const g = s.gear;
  if (g < 5 && v > spec.gearTop[g - 1] * 0.92) { s.gear++; s.shift = 0.1; }
  else if (g > 1 && v < spec.gearTop[g - 2] * 0.65) s.gear--;

  if (i.throttle && !i.brake && s.shift === 0) v += spec.engineAccel * spec.gearPull[s.gear - 1] * surf.power * (1 - clamp(v / spec.maxSpeed, 0, 1) ** 2) * dt;
  if (i.brake && v <= 0.05 && s.reverseArmed) v = Math.max(-REVERSE_SPEED, v - 3.5 * dt);

  const braking = (i.brake && v > 0 ? spec.brakeDecel : 0) + (i.handbrake ? spec.brakeDecel * 0.8 : 0);
  const idleReverse = v < 0 && !i.brake ? 3 : 0;
  const resist = surf.rolling + 0.004 * v * v + Math.min(braking, surf.grip) + idleReverse;
  const slowed = Math.max(0, Math.abs(v) - resist * dt);
  v = Math.sign(v) * slowed;

  // Less steering lock at speed, and never more turn than the surface can hold.
  const lock = spec.lock / (1 + Math.abs(v) / 7);
  // The bars turn in progressively and centre a little faster, so key taps do not jerk the bike.
  s.steer += (i.turn * lock - s.steer) * damp(i.turn ? 5 : 7, dt);
  let yaw = (v / spec.wheelbase) * Math.tan(s.steer);
  const maxYaw = surf.grip / Math.max(Math.abs(v), 1);
  yaw = clamp(yaw, -maxYaw, maxYaw);

  s.heading += yaw * dt;
  s.x += Math.sin(s.heading) * v * dt;
  s.z += Math.cos(s.heading) * v * dt;

  let impact = 0;
  for (const ahead of spec.probes) {
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    const px = s.x + sin * ahead, pz = s.z + cos * ahead;
    const c = resolve(px, pz, spec.radius, obstacles);
    if (!c.hit) continue;
    s.x += c.x - px; s.z += c.z - pz;
    // Only the velocity going into the obstacle is lost; a glancing touch slides past.
    const into = -(sin * c.nx + cos * c.nz) * Math.sign(v);
    if (into > 0.3) { impact = Math.max(impact, Math.abs(v) * into); v *= Math.max(0, 1 - into); }
  }

  s.lean += (clamp(Math.atan((v * yaw) / 9.81), -spec.maxLean, spec.maxLean) - s.lean) * damp(5, dt);
  s.accel += ((v - before) / dt - s.accel) * damp(6, dt);
  s.speed = v;

  const idleRpm = i.throttle ? 2600 : 1200;
  const wheelRpm = 1200 + 7300 * clamp(Math.abs(v) / spec.gearTop[s.gear - 1], 0, 1);
  s.rpm += ((cond.power ? Math.max(idleRpm, wheelRpm) : 0) - s.rpm) * damp(14, dt);

  // Braking loads the front fork, acceleration squats the rear; dirt adds bumps by distance travelled.
  const bumpy = s.surface === 'dirt' ? 0.006 * clamp(Math.abs(v) / 6, 0, 1) : 0;
  const phase = (s.x + s.z) * 1.5;
  stepSpring(s.front, -s.accel * 0.0035 + Math.sin(phase) * bumpy, dt);
  stepSpring(s.rear, s.accel * 0.0025 + Math.sin(phase - 5.4) * bumpy, dt);
  return impact;
}
