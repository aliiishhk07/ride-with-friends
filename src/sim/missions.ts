import { laneOffset, SHIFT } from './layout';
import { beside, near, PUMP } from './stations';

export interface Point { x: number; z: number; r: number; name: string }
export interface MissionDef { id: string; title: string; about: string; reward: number; points: Point[]; limit?: number; ride?: boolean }

const point = (name: string, z: number, offset: number, r: number): Point => ({ name, ...beside(z, offset), r });
const DHABA = point('Kathiyawadi Dhaba', -70, 7 + SHIFT, 6);

export const MISSIONS: MissionDef[] = [
  { id: 'dhaba', title: 'Dhaba Run', about: 'Ride to the dhaba and stop there.', reward: 200, ride: true, points: [DHABA] },
  { id: 'check', title: 'Village Checkpoints', about: 'Ride through 5 gates. 45 seconds from the first gate.', reward: 300, ride: true, limit: 45,
    points: [40, 90, 140, 190, 240].map((z, i) => point(`Gate ${i + 1}`, z, laneOffset(2), 8)) },
  { id: 'explore', title: 'Scenic Discovery', about: 'Visit the chabutro, the temple and the dhaba, on foot or by bike.', reward: 250,
    points: [point('Chabutro', 34, -6.5 - SHIFT, 5), point('Temple', -135, -9 - SHIFT, 7), DHABA] },
  { id: 'fuel', title: 'Full Tank', about: 'Fill the tank to 90% or more at the petrol pump.', reward: 100, ride: true,
    points: [{ name: 'Petrol Pump', ...PUMP, r: 5 }] },
];

export interface Run { def: MissionDef; step: number; time: number }
export const startMission = (id: string): Run => ({ def: MISSIONS.find((m) => m.id === id)!, step: 0, time: 0 });

export interface Ctx { x: number; z: number; riding: boolean; speed: number; fuel: number }
export type Event = 'progress' | 'done' | 'failed' | null;

export function stepMission(run: Run, c: Ctx, dt: number): Event {
  const { def } = run;
  if (def.limit && run.step > 0 && (run.time += dt) > def.limit) return 'failed';
  const p = def.points[run.step];
  if (!near(c, p, p.r) || (def.ride && !c.riding)) return null;
  if (def.id === 'dhaba' && Math.abs(c.speed) > 0.5) return null;
  if (def.id === 'fuel' && c.fuel < 90) return null;
  return ++run.step === def.points.length ? 'done' : 'progress';
}
