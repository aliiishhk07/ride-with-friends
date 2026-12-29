// Messages shared by the browser and the server.
import type { Region } from '../world/themes';
import type { Weather } from '../sim/weather';
import type { VehicleKind } from '../sim/garage';
import { roadCenterX, roadHeading } from '../sim/layout';

export const MAX_PLAYERS = 6;
export const MODES = ['walking', 'mounting', 'riding', 'dismounting'] as const;
export type Mode = (typeof MODES)[number];

export interface PlayerState {
  mode: Mode;
  x: number; z: number; h: number; ws: number;                 // character
  bx: number; bz: number; bh: number; v: number;               // motorcycle
  lean: number; steer: number; brake: boolean; horn: boolean;
  k: VehicleKind; c: number;                                  // which vehicle, which paint
  act: string;                                                // eating, sleeping…; empty when nothing
  down: boolean;                                              // bike lying on its side
  camp: { x: number; z: number; h: number } | null; fire: boolean;
}
export interface PlayerInfo { id: number; name: string; slot: number; host: boolean }

/** Fixed phrases only, so strangers can never send free text. */
export const QUICK = ['Chalo! 🏍️', 'Ruko, wait!', 'Chai break? ☕', 'Petrol bharna hai ⛽', 'Camp yahan ⛺', 'Help chahiye 🆘', 'Mast view! 📷', 'Haan 👍'] as const;

export type ClientMsg =
  | { t: 'create'; name: string }
  | { t: 'join'; name: string; code: string }
  | { t: 'state'; s: PlayerState }
  | { t: 'respawn' }
  | { t: 'say'; i: number }                                    // one of QUICK
  | { t: 'world'; skipHours?: boolean; nextWeather?: boolean; region?: Region; morning?: boolean }  // host only
  | { t: 'leave' }
  | { t: 'close' };

export type ServerMsg =
  | { t: 'joined'; code: string; id: number; slot: number; lan: string[] }
  | { t: 'players'; list: PlayerInfo[] }
  | { t: 'said'; id: number; i: number }
  | { t: 'snap'; region: Region; players: [number, PlayerState][]; hour: number; weather: Weather; cars: [z: number, speed: number, honk: number][] }
  | { t: 'correct'; s: PlayerState }
  | { t: 'left' }
  | { t: 'closed' }
  | { t: 'error'; message: string };

/** Where each room slot starts: pairs side by side on the paved shoulder, so nobody rides into a friend. */
export function spawn(slot: number, base = 0): PlayerState {
  const inner = slot % 2 === 1;
  const bz = 4 - Math.floor(slot / 2) * 9, z = bz - 5;
  const bike = inner ? 15.4 : 16.8;
  return { mode: 'walking', x: roadCenterX(z) + bike + (inner ? -0.9 : 0.9), z: z + base, h: 0, ws: 0, bx: roadCenterX(bz) + bike, bz: bz + base, bh: roadHeading(bz), v: 0,
    lean: 0, steer: 0, brake: false, horn: false, k: 'bike', c: 0, act: '', down: false, camp: null, fire: false };
}
