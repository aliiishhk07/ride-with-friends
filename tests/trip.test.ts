import { describe, expect, it } from 'vitest';
import { clean } from '../server/rooms';
import { spawn } from '../src/net/protocol';
import { slips, enjoy, fixPuncture, newTrip, stepTrip } from '../src/sim/trip';

describe('road trip needs', () => {
  it('gets hungry, thirsty and tired, and recovers', () => {
    const t = newTrip(0);
    for (let s = 0; s < 1200; s++) stepTrip(t, 1, 0);
    expect([t.food, t.water, t.energy]).toEqual([0, 0, 0]);
    enjoy(t, 'thali'); enjoy(t, 'water'); enjoy(t, 'sleep');
    expect([t.food, t.water, t.energy]).toEqual([85, 80, 100]);
  });
  it('gets one puncture after enough riding', () => {
    const t = newTrip(0);
    expect(stepTrip(t, 1, 2400)).toBe(false);
    expect(stepTrip(t, 1, 200)).toBe(true);
    expect(stepTrip(t, 1, 9000)).toBe(false);
    fixPuncture(t, 0);
    expect(t.puncture).toBe(false);
  });
  it('slips only on hard hits', () => {
    expect([slips(5), slips(14)]).toEqual([false, true]);
  });
  it('shares a friend\'s camp and fallen bike, and rejects a bad camp', () => {
    const s = { ...spawn(0), down: true, fire: true, camp: { x: 40, z: 10, h: 1 } };
    expect(clean(s)).toMatchObject({ down: true, fire: true, camp: s.camp });
    expect(clean({ ...s, camp: { x: 9999, z: 0, h: 0 } })!.camp).toBeNull();
  });
});
