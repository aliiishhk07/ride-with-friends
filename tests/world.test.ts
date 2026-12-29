import { describe, expect, it } from 'vitest';
import { engineHz } from '../src/core/audio';
import { surfaceAt } from '../src/sim/layout';
import { advance, darkness, DAY_SECONDS } from '../src/sim/time';
import { KINDS, newTraffic, pose, stepTraffic, type Vehicle } from '../src/sim/traffic';

const run = (all: Vehicle[], people: { x: number; z: number }[], sec: number, check?: () => void) => {
  for (let k = 0; k < sec * 60; k++) { stepTraffic(all, people, 1 / 60); check?.(); }
};

describe('traffic', () => {
  it('keeps left and stays on the road', () => {
    const all = newTraffic();
    run(all, [], 120, () => all.forEach((v) => expect(surfaceAt(pose(v).x, pose(v).z)).toBe('road')));
    expect(pose({ dir: 1, lane: 0, z: 0 }).x).toBeGreaterThan(pose({ dir: -1, lane: 0, z: 0 }).x);
  });
  it('never drives through the vehicle ahead over ten minutes', () => {
    const all = newTraffic();
    let margin = Infinity;
    run(all, [], 600, () => {
      for (const a of all) for (const b of all) {
        if (a === b || a.dir !== b.dir || a.lane !== b.lane) continue;
        margin = Math.min(margin, Math.abs(a.z - b.z) - (KINDS[a.kind].length + KINDS[b.kind].length) / 2);
      }
    });
    expect(margin).toBeGreaterThan(-0.1);
  });
  it('stops behind a player standing in the lane, honks, then drives on', () => {
    const car: Vehicle = { kind: 'car', dir: 1, lane: 2, z: -40, speed: 13, waiting: 0, honk: 0 };
    const me = { x: pose({ dir: 1, lane: 2, z: 0 }).x, z: 0 };
    let honked = false;
    run([car], [me], 10, () => { honked ||= car.honk > 0; });
    expect(car.speed).toBeLessThan(0.1);
    expect(car.z).toBeLessThan(-KINDS.car.length / 2);
    expect(honked).toBe(true);
    run([car], [], 3);
    expect(car.z).toBeGreaterThan(0 - 2);
  });
});

describe('time and sound', () => {
  it('wraps a full day and is dark at night only', () => {
    expect(advance(9, DAY_SECONDS)).toBeCloseTo(9);
    expect([0, 12, 22].map(darkness)).toEqual([1, 0, 1]);
  });
  it('keeps the engine tone out of the crackly sub-audio range', () => {
    expect(engineHz(1200)).toBeGreaterThan(50);
    expect(engineHz(8500)).toBeLessThan(250);
  });
});
