import type * as THREE from 'three';
import { clamp } from '../core/math';
import type { BikeState } from '../sim/bike';
import type { VehicleKind } from '../sim/garage';
import { Car } from './car';
import type { Character } from './character';
import { Motorcycle } from './motorcycle';

/** What the game needs from any vehicle model. */
export interface Ride {
  readonly root: THREE.Group;
  readonly lean: THREE.Group;
  sync(s: BikeState, ridden: boolean, braking: boolean, dt: number, dark: number): void;
}

export const makeRide = (kind: VehicleKind, colour: number, lights: boolean): Ride =>
  kind === 'car' ? new Car(colour, lights) : new Motorcycle(colour, lights, kind === 'sport');

export function seatDriver(c: Character, kind: VehicleKind, speed: number, steer: number, dt: number) {
  if (kind === 'car') c.poseDriving(steer, dt);
  else c.poseRiding(clamp(1 - Math.abs(speed) / 1.5, 0, 1), dt, kind === 'sport');
}
