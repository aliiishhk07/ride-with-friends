import { describe, expect, it } from 'vitest';
import { spawn } from '../src/net/protocol';
import { resolve } from '../src/sim/collision';
import { MAP_END, SEGMENT, localZ, nearestCopy, regionAt, roadCenterX, roadHeading, surfaceAt } from '../src/sim/layout';
import { newTraffic, stepTraffic } from '../src/sim/traffic';
import { REGIONS, THEMES } from '../src/world/themes';

describe('one continuous highway', () => {
  it('joins the stretches without a step or kink', () => {
    for (let i = 1; i < REGIONS.length; i++) {
      const seam = (i - 0.5) * SEGMENT;
      expect(roadCenterX(seam - 0.01)).toBeCloseTo(roadCenterX(seam + 0.01), 2);
      expect(roadHeading(seam - 0.01)).toBeCloseTo(roadHeading(seam + 0.01), 3);
      expect([regionAt(seam - 1), regionAt(seam + 1)]).toEqual([REGIONS[i - 1], REGIONS[i]]);
    }
  });
  it('lets a rider go from Gujarat to Kashmir', () => {
    for (let z = -390; z < MAP_END; z += 5) expect(resolve(roadCenterX(z) + 8, z, 0.4, []).hit).toBe(false);
    expect(resolve(0, MAP_END + 20, 0.4, []).z).toBe(MAP_END);
    expect(resolve(100, 2 * SEGMENT, 0.4, []).x).toBe(THEMES.ghati.width);
  });
  it('has stations, spawns and traffic in every stretch', () => {
    const base = 4 * SEGMENT;
    expect(surfaceAt(roadCenterX(232) + 22, base + 232)).toBe('road');
    expect(localZ(base + 232)).toBe(232);
    expect(spawn(0, base).bz).toBe(base + 4);
    expect(Math.abs(nearestCopy(100, base) - base)).toBeLessThanOrEqual(SEGMENT / 2);
    const cars = newTraffic(), car = cars[0];
    // A rider standing just ahead of a car makes it stop, however far along the map they are.
    const z = car.z + car.dir * 8 + base;
    for (let k = 0; k < 600; k++) stepTraffic([car], [{ x: roadCenterX(z) + car.dir * 2.75, z }], 1 / 60);
    expect(car.speed).toBeLessThan(0.5);
  });
});
