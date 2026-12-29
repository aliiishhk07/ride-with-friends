import { describe, expect, it } from 'vitest';
import { newBike, stepBike } from '../src/sim/bike';
import { burn, damage, engineOn, newCare, refuel, repair, roadsideHelp } from '../src/sim/care';
import { surfaceAt } from '../src/sim/layout';
import { MISSIONS, startMission, stepMission } from '../src/sim/missions';
import { GARAGE, PUMP } from '../src/sim/stations';
import { gripFactor, newWeather, setWeather, stepWeather } from '../src/sim/weather';

const idle = { throttle: false, brake: false, handbrake: false, turn: 0 };

describe('comfort', () => {
  it('reverses at about 12 km/h', () => {
    const b = newBike(0, 0, 0);
    for (let k = 0; k < 360; k++) stepBike(b, { ...idle, brake: true }, 1 / 120, []);
    expect(b.speed).toBeCloseTo(-3.5, 1);
  });
  it('barely shakes on rough ground at speed', () => {
    const b = newBike(40, 0, 0);
    let most = 0;
    for (let k = 0; k < 720; k++) {
      stepBike(b, { ...idle, throttle: true }, 1 / 120, []);
      if (k > 480) most = Math.max(most, Math.abs(b.front.x - b.rear.x));
    }
    expect(most).toBeLessThan(0.02);
  });
});

describe('fuel, damage and money', () => {
  it('runs out of fuel, stops pulling and recovers with help', () => {
    const c = newCare();
    for (let t = 0; t < 1000; t++) burn(c, 20, true, 1);
    expect(c.fuel).toBe(0);
    expect(engineOn(c)).toBe(false);
    expect(roadsideHelp(c)).toBe(true);
    expect([c.fuel, c.money, engineOn(c)]).toEqual([15, 400, true]);
  });
  it('charges for fuel and never goes below zero money', () => {
    const c = { fuel: 0, condition: 100, money: 50 };
    for (let k = 0; k < 600; k++) refuel(c, 1 / 60);
    expect(c.fuel).toBeCloseTo(25);
    expect(c.money).toBeCloseTo(0);
  });
  it('ignores gentle bumps, takes crash damage and repairs it', () => {
    const c = newCare();
    damage(c, 2);
    expect(c.condition).toBe(100);
    damage(c, 13);
    expect(c.condition).toBe(60);
    repair(c);
    expect([c.condition, c.money]).toEqual([100, 420]);
  });
});

describe('weather, stations and missions', () => {
  it('makes a wet road slippery and dries afterwards', () => {
    const w = newWeather();
    setWeather(w, 'rain');
    for (let t = 0; t < 60 * 30; t++) stepWeather(w, 1 / 60);
    expect(gripFactor(w)).toBeCloseTo(0.65);
    setWeather(w, 'sunny');
    for (let t = 0; t < 60 * 70; t++) stepWeather(w, 1 / 60);
    expect(gripFactor(w)).toBeCloseTo(1);
  });
  it('has paved service spots', () => {
    expect(surfaceAt(PUMP.x, PUMP.z)).toBe('road');
    expect(surfaceAt(GARAGE.x, GARAGE.z)).toBe('road');
  });
  it('completes checkpoints in order and fails when time runs out', () => {
    const run = startMission('check'), gates = MISSIONS.find((m) => m.id === 'check')!.points;
    const at = (i: number) => ({ ...gates[i], riding: true, speed: 10, fuel: 50 });
    expect(stepMission(run, at(2), 1)).toBeNull();
    for (let i = 0; i < 4; i++) expect(stepMission(run, at(i), 1)).toBe('progress');
    expect(stepMission(run, at(4), 1)).toBe('done');
    const slow = startMission('check');
    stepMission(slow, at(0), 1);
    expect(stepMission(slow, at(1), 60)).toBe('failed');
  });
});
