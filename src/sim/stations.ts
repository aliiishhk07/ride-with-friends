import { roadCenterX, roadHeading, SHIFT } from './layout';

/** World point `offset` metres from the road centre; positive = the +X (left when heading +Z) side. */
export const beside = (z: number, offset: number) => {
  const h = roadHeading(z);
  return { x: roadCenterX(z) + Math.cos(h) * offset, z: z - Math.sin(h) * offset };
};
export const PUMP_Z = 232;
export const GARAGE_Z = -165;
export const PUMP = beside(PUMP_Z, 7.5 + SHIFT);
export const GARAGE = beside(GARAGE_Z, 7.5 + SHIFT);
/** Where you sit to eat, in front of each stretch's dhaba. */
export const DHABA = beside(-70, 10 + SHIFT);
export const near = (a: { x: number; z: number }, b: { x: number; z: number }, r = 5) => Math.hypot(a.x - b.x, a.z - b.z) < r;
