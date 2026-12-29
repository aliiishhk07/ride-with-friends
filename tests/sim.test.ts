import { describe, expect, it } from 'vitest';
import { newBike, stepBike, type BikeInput, type BikeState } from '../src/sim/bike';
import { roadCenterX, surfaceAt } from '../src/sim/layout';

const idle: BikeInput = { throttle: false, brake: false, handbrake: false, turn: 0 };
const run = (b: BikeState, i: Partial<BikeInput>, sec: number, hz = 120, obs: { x: number; z: number; r: number }[] = []) => {
  let impact = 0;
  for (let k = 0; k < Math.round(sec * hz); k++) impact = Math.max(impact, stepBike(b, { ...idle, ...i }, 1 / hz, obs));
  return impact;
};

describe('motorcycle physics', () => {
  it('accelerates, then stops under braking without rolling backwards', () => {
    const b = newBike(0, 0, 0);
    run(b, { throttle: true }, 3);
    expect(b.speed).toBeGreaterThan(12);
    run(b, { brake: true }, 4);
    expect(b.speed).toBe(0);
  });
  it('reverses slowly only after the brake is released and pressed again', () => {
    const b = newBike(0, 0, 0);
    run(b, {}, 0.1);
    run(b, { brake: true }, 2);
    expect(b.speed).toBeLessThan(-1);
    expect(b.speed).toBeGreaterThanOrEqual(-3.5);
  });
  it('gives nearly the same distance at 30, 60 and 120 Hz', () => {
    const z = [30, 60, 120].map((hz) => { const b = newBike(0, 0, 0); run(b, { throttle: true }, 3, hz); return b.z; });
    expect(Math.max(...z) - Math.min(...z)).toBeLessThan(0.5);
  });
  it('shifts up through the gears and back down', () => {
    const b = newBike(0, 0, 0);
    // Hold the bike on the curving road for a full-throttle run.
    for (let k = 0; k < 120 * 15; k++) { b.x = roadCenterX(b.z); run(b, { throttle: true }, 1 / 120); }
    expect(b.gear).toBe(5);
    run(b, { brake: true }, 6);
    expect(b.gear).toBe(1);
  });
  it('dives the front fork under braking and settles again', () => {
    const b = newBike(0, 0, 0);
    run(b, { throttle: true }, 4);
    run(b, { brake: true }, 0.4);
    expect(b.front.x).toBeGreaterThan(0.012);
    expect(b.rear.x).toBeLessThan(0);
    run(b, { brake: true }, 5); run(b, {}, 2);
    expect(Math.abs(b.front.x)).toBeLessThan(0.002);
  });
  it('does not turn while standing still', () => {
    const b = newBike(0, 0, 0);
    run(b, { turn: 1 }, 1);
    expect(b.heading).toBe(0);
  });
  it('turns less sharply at high speed', () => {
    const rate = (v: number) => { const b = newBike(0, 0, 0); b.speed = v; run(b, { turn: 1, throttle: true }, 0.5); return b.heading / b.z; };
    expect(rate(5)).toBeGreaterThan(rate(25) * 2);
  });
  it('is slower on dirt than on road', () => {
    const road = newBike(roadCenterX(0), 0, 0), dirt = newBike(40, 0, 0);
    expect(surfaceAt(40, 0)).toBe('dirt');
    run(road, { throttle: true }, 1); run(dirt, { throttle: true }, 1);
    expect(dirt.speed).toBeLessThan(road.speed * 0.6);
  });
  it('stops at an obstacle instead of passing through it, and can back away', () => {
    const b = newBike(0, 0, 0), wall = [{ x: 0, z: 10, r: 1 }];
    const impact = run(b, { throttle: true }, 4, 120, wall);
    expect(impact).toBeGreaterThan(3);
    expect(b.z).toBeLessThanOrEqual(10 - 1.65 + 0.01);
    const z = b.z;
    run(b, {}, 0.2, 120, wall); run(b, { brake: true }, 1.5, 120, wall);
    expect(b.z).toBeLessThan(z - 0.5);
  });
});
