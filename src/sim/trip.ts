/** The rider's needs and mishaps on a long trip. Pure rules, unit tested. */
export interface Trip { food: number; water: number; energy: number; puncture: boolean; toPuncture: number }

export const newTrip = (roll = Math.random()): Trip => ({ food: 80, water: 80, energy: 90, puncture: false, toPuncture: 2500 + roll * 3000 });

const bar = (v: number) => Math.min(100, Math.max(0, v));

/** `metres` is the distance ridden in this step. Returns true when a tyre has just gone flat. */
export function stepTrip(t: Trip, dt: number, metres: number): boolean {
  t.food = bar(t.food - 0.1 * dt);
  t.water = bar(t.water - 0.14 * dt);
  // Hungry or thirsty riders tire three times as fast.
  t.energy = bar(t.energy - (t.food && t.water ? 0.08 : 0.24) * dt);
  if (t.puncture || (t.toPuncture -= metres) > 0) return false;
  return (t.puncture = true);
}

export type Meal = 'thali' | 'chai' | 'water' | 'sleep';
const GAINS: Record<Meal, Partial<Record<'food' | 'water' | 'energy', number>>> = {
  thali: { food: 100, energy: 15 }, chai: { water: 30, energy: 25 }, water: { water: 100 },
  sleep: { energy: 100, food: -15, water: -20 },
};
export function enjoy(t: Trip, meal: Meal) {
  for (const [k, v] of Object.entries(GAINS[meal]) as ['food' | 'water' | 'energy', number][]) t[k] = bar(t[k] + v);
}

/** Hits above about 22 km/h make a two-wheeler slip. Riders are never hurt. */
export const slips = (impact: number) => impact > 6;

export function fixPuncture(t: Trip, roll = Math.random()) {
  t.puncture = false;
  t.toPuncture = 3000 + roll * 3000;
}
