// What you can drive. Physics numbers only; the 3D models live in src/entities.
export type VehicleKind = 'bike' | 'sport' | 'car';
export const KINDS_OWN: readonly VehicleKind[] = ['bike', 'sport', 'car'];

export interface Spec {
  name: string; about: string;
  wheelbase: number;
  probes: number[];      // collision circles, metres ahead of the centre
  radius: number;
  engineAccel: number; brakeDecel: number; maxSpeed: number;
  gearTop: number[]; gearPull: number[];
  maxLean: number;       // rad; 0 for four wheels
  lock: number;          // steering angle at walking pace, rad
  burn: number;          // fuel use compared with the roadster
  pitch: number;         // engine note compared with the roadster
}

export const SPECS: Record<VehicleKind, Spec> = {
  bike: { name: 'Desi Roadster', about: 'Balanced cruiser. 108 km/h', wheelbase: 1.35, probes: [0], radius: 0.65,
    engineAccel: 6.5, brakeDecel: 9, maxSpeed: 30, gearTop: [8, 13, 18, 24, 30], gearPull: [1.2, 1.08, 0.96, 0.86, 0.78],
    maxLean: 0.5, lock: 0.5, burn: 1, pitch: 1 },
  sport: { name: 'Toofan 250 Sport', about: 'Fast and sharp. 144 km/h, uses more fuel', wheelbase: 1.38, probes: [0], radius: 0.65,
    engineAccel: 9, brakeDecel: 11, maxSpeed: 40, gearTop: [12, 19, 26, 33, 40], gearPull: [1.2, 1.08, 0.96, 0.86, 0.78],
    maxLean: 0.65, lock: 0.5, burn: 1.25, pitch: 1.3 },
  car: { name: 'Safar Sedan', about: 'Four wheels, four doors. 130 km/h, steady in rain', wheelbase: 2.55, probes: [1.2, -1.2], radius: 0.95,
    engineAccel: 5.5, brakeDecel: 10, maxSpeed: 36, gearTop: [10, 16, 22, 29, 36], gearPull: [1.2, 1.08, 0.96, 0.86, 0.78],
    maxLean: 0, lock: 0.55, burn: 1.4, pitch: 0.75 },
};

export const PAINTS = [0x8e1f1f, 0x14467a, 0x101214, 0xe9e9e4, 0x1f6b45, 0xd97a16];
export const PAINT_NAMES = ['Red', 'Blue', 'Black', 'White', 'Green', 'Orange'];
