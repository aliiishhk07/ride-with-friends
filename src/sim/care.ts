/** Fuel, vehicle condition and money. Pure rules, unit tested. */
export interface Care { fuel: number; condition: number; money: number }
export const newCare = (): Care => ({ fuel: 45, condition: 100, money: 500 });
export const PRICE_PER_PERCENT = 2;
export const PRICE_PER_REPAIR = 2;
export const HELP_FEE = 100;

export const engineOn = (c: Care) => c.fuel > 0 && c.condition > 0;
export const enginePower = (c: Care) => (!engineOn(c) ? 0 : c.condition < 40 ? 0.6 : 1);

export function burn(c: Care, speed: number, throttle: boolean, dt: number) {
  if (!engineOn(c)) return;
  c.fuel = Math.max(0, c.fuel - (0.03 + Math.max(0, speed) * (throttle ? 0.018 : 0.006)) * dt);
}
/** Gentle touches (under about 11 km/h) do no damage. */
export function damage(c: Care, impact: number) {
  if (impact > 3) c.condition = Math.max(0, c.condition - (impact - 3) * 4);
}
export function refuel(c: Care, dt: number) {
  const add = Math.max(0, Math.min(25 * dt, 100 - c.fuel, c.money / PRICE_PER_PERCENT));
  c.fuel += add;
  c.money = Math.max(0, c.money - add * PRICE_PER_PERCENT);
  return add;
}
export function repair(c: Care) {
  const fixed = Math.min(100 - c.condition, c.money / PRICE_PER_REPAIR);
  c.condition += fixed;
  c.money = Math.max(0, c.money - fixed * PRICE_PER_REPAIR);
  return fixed;
}
/** Recovery when stranded; still works with an empty wallet. */
export function roadsideHelp(c: Care) {
  if (engineOn(c)) return false;
  c.fuel = Math.max(c.fuel, 15);
  c.condition = Math.max(c.condition, 30);
  c.money = Math.max(0, c.money - HELP_FEE);
  return true;
}
