import * as THREE from 'three';
import type { Kind, Vehicle } from '../sim/traffic';
import { pose } from '../sim/traffic';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bake, chrome, glass, glow, group, paint, part, plastic, rubber } from './parts';
import { newBike } from '../sim/bike';
import { Character } from './character';
import { Motorcycle } from './motorcycle';

const GLASS = 0, BLACK = 0x151515;
export const headMat = glow(0x999999);
export const tailMat = glow(0x661111);

const paintMat = (color: number) => (color === GLASS ? glass() : paint(color));
const rounded = (w: number, h: number, d: number, r: number, color: number, x: number, y: number, z: number) =>
  part(new RoundedBoxGeometry(w, h, d, 3, r), paintMat(color), x, y, z);
const cylinder = (top: number, bottom: number, h: number, color: number, x: number, y: number, z: number, sides = 10) =>
  part(new THREE.CylinderGeometry(top, bottom, h, sides), plastic(color), x, y, z);
const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) =>
  part(new THREE.BoxGeometry(w, h, d), plastic(color), x, y, z);
const plate = (w: number, y: number, z: number, color = 0xf0f0e8) => part(new THREE.BoxGeometry(w, 0.13, 0.04), plastic(color), 0, y, z);
/** Extrudes a side view ([along, up] points) across the vehicle's width, with rounded edges. */
function shell(points: [number, number][], width: number, color: number, bevel = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(...points[0]);
  s.splineThru(points.slice(1).map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 5 });
  g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  return new THREE.Mesh(g, paintMat(color));
}
function wheels(g: THREE.Group, r: number, half: number, zs: number[]) {
  for (const z of zs) for (const x of half ? [-half, half] : [0]) {
    const side = x < 0 ? -1 : 1;
    g.add(part(new THREE.TorusGeometry(r * 0.73, r * 0.27, 10, 24), rubber(), x, r, z, 0, Math.PI / 2),
      part(new THREE.CylinderGeometry(r * 0.52, r * 0.52, r * 0.42, 20), chrome(), x, r, z, 0, 0, Math.PI / 2),
      part(new THREE.CylinderGeometry(r * 0.13, r * 0.16, r * 0.56, 10), chrome(), x, r, z, 0, 0, Math.PI / 2));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.add(part(new THREE.CylinderGeometry(r * 0.1, r * 0.1, 0.02, 8), rubber(), x + side * r * 0.22, r + Math.cos(a) * r * 0.31, z + Math.sin(a) * r * 0.31, 0, 0, Math.PI / 2));
    }
  }
}
function lamps(g: THREE.Group, half: number, y: number, front: number, back: number) {
  for (const x of half ? [-half, half] : [0]) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headMat);
    h.scale.set(1.3, 0.8, 0.4);
    h.position.set(x, y, front);
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), tailMat);
    t.scale.set(1.3, 0.7, 0.4);
    t.position.set(x, y, back);
    g.add(h, t);
  }
}

function build(kind: Kind, colour: number) {
  const g = group();
  if (kind === 'car') {
    g.add(shell([[-1.95, 0.4], [1.9, 0.4], [2, 0.66], [1.75, 0.86], [1, 0.98], [-1.4, 1.02], [-1.92, 0.88], [-1.95, 0.4]], 1.7, colour),
      shell([[-1.45, 0.98], [1.02, 0.96], [0.4, 1.46], [-0.2, 1.54], [-0.9, 1.45], [-1.45, 0.98]], 1.52, GLASS, 0.08),
      rounded(1.45, 0.08, 0.95, 0.04, colour, 0, 1.55, -0.3), rounded(1.56, 0.5, 0.08, 0.03, colour, 0, 1.24, -0.38));
    for (const x of [-0.92, 0.92]) g.add(rounded(0.14, 0.12, 0.2, 0.05, colour, x, 1.08, 0.85));
    g.add(rounded(1.72, 0.18, 0.16, 0.07, BLACK, 0, 0.47, 1.93), rounded(1.72, 0.18, 0.16, 0.07, BLACK, 0, 0.47, -1.93),
      rounded(0.7, 0.14, 0.05, 0.02, BLACK, 0, 0.7, 2.0), plate(0.48, 0.5, 2.02), plate(0.48, 0.72, -2.0),
      box(1.73, 0.03, 0.03, 0x222222, 0, 0.99, 1.0));
    for (const x of [-0.855, 0.855]) g.add(box(0.02, 0.55, 0.02, 0x111111, x, 0.72, -0.25), box(0.03, 0.035, 0.16, 0xc8ccd0, x, 0.9, -0.05), box(0.03, 0.035, 0.16, 0xc8ccd0, x, 0.9, -0.9));
    wheels(g, 0.36, 0.83, [1.25, -1.25]);
    lamps(g, 0.58, 0.72, 2.05, -2.03);
  } else if (kind === 'auto') {
    const green = 0x1f7a3f;
    g.add(shell([[-1.3, 0.35], [0.9, 0.35], [1.4, 0.7], [1.15, 1.1], [0.8, 1.15], [0.6, 0.75], [-0.9, 0.7], [-1.3, 0.9], [-1.3, 0.35]], 1.3, green),
      shell([[-1.3, 1.65], [0.95, 1.65], [0.6, 1.92], [-0.4, 1.98], [-1.25, 1.85], [-1.3, 1.65]], 1.36, 0xf2c200),
      rounded(1.28, 0.85, 0.1, 0.04, green, 0, 1.25, -1.22), rounded(0.55, 0.55, 0.25, 0.1, BLACK, 0, 0.9, -0.55));
    for (const x of [-0.6, 0.6]) g.add(cylinder(0.025, 0.025, 0.65, BLACK, x, 1.38, 0.9, 6));
    wheels(g, 0.27, 0.65, [-0.85]);
    wheels(g, 0.27, 0, [1.15]);
    g.add(rounded(1.05, 0.55, 0.04, 0.02, GLASS, 0, 1.38, 0.93), plate(0.36, 0.55, -1.34, 0xf2c200));
    lamps(g, 0, 0.82, 1.43, -1.45);
  } else if (kind === 'bus') {
    g.add(rounded(2.45, 2.55, 9, 0.35, colour, 0, 1.75, 0), rounded(2.48, 0.85, 8.3, 0.1, GLASS, 0, 2.2, -0.1),
      rounded(2.2, 1.2, 0.1, 0.05, GLASS, 0, 2.05, 4.48), rounded(2.48, 0.14, 9.02, 0.05, 0xf1efe6, 0, 1.45, 0));
    for (let z = -3.4; z <= 3.4; z += 1.36) g.add(box(2.5, 0.85, 0.09, colour, 0, 2.2, z));
    for (const x of [-1.38, 1.38]) g.add(rounded(0.09, 0.34, 0.14, 0.04, BLACK, x, 2.2, 4.35));
    g.add(rounded(2.3, 0.3, 0.2, 0.08, BLACK, 0, 0.7, 4.45), rounded(1.6, 0.26, 0.05, 0.02, BLACK, 0, 2.82, 4.5), plate(0.6, 0.72, 4.57, 0xf2c200), plate(0.6, 0.9, -4.53, 0xf2c200));
    wheels(g, 0.52, 1.15, [3, -2.8]);
    lamps(g, 0.85, 0.85, 4.52, -4.52);
  } else if (kind === 'truck') {
    g.add(rounded(2.45, 2.2, 1.9, 0.4, colour, 0, 1.75, 2.75), rounded(2.2, 0.8, 0.1, 0.05, GLASS, 0, 2.2, 3.68),
      box(1.6, 0.3, 7, 0x333333, 0, 0.75, 0), rounded(2.5, 1.9, 5.2, 0.12, 0xb5651d, 0, 1.95, -1),
      box(2.54, 0.16, 5.24, 0xf2c200, 0, 2.6, -1), box(2.54, 0.22, 5.24, 0x14467a, 0, 1.6, -1), rounded(2.45, 0.35, 0.35, 0.1, BLACK, 0, 0.72, 3.65));
    for (const x of [-1.34, 1.34]) g.add(rounded(0.09, 0.4, 0.16, 0.04, BLACK, x, 2.2, 3.55));
    for (let z = -3.3; z <= 1.4; z += 0.78) g.add(box(2.56, 1.9, 0.07, 0x8a4a14, 0, 1.95, z));
    g.add(rounded(0.9, 0.4, 0.04, 0.02, BLACK, 0, 1.3, 3.71), plate(0.55, 0.72, 3.84, 0xf2c200));
    wheels(g, 0.55, 1.1, [2.7, -1.2, -2.55]);
    lamps(g, 0.85, 1.05, 3.74, -3.62);
  } else {
    const bike = new Motorcycle(colour, false);
    bike.sync(newBike(0, 0, 0), true, false, 0, 0);
    const rider = new Character();
    rider.poseRiding(0);
    g.add(bike.root, rider.frozen(colour === 0xd9dcdc ? 0x34506b : 0xe8e4da),
      part(new THREE.SphereGeometry(0.14, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), paint(0x222222), 0, 1.6, 0.05));
  }
  return bake(g);
}

export class TrafficView {
  private models: THREE.Group[];
  constructor(scene: THREE.Scene, vehicles: Vehicle[]) {
    const paints = [0x8c2f27, 0xd9dcdc, 0x34506b, 0x8d9296, 0xa4632f];
    this.models = vehicles.map((v, i) => {
      const m = build(v.kind, paints[i % paints.length]);
      scene.add(m);
      return m;
    });
  }
  sync(vehicles: Vehicle[], dark: number) {
    headMat.color.setHex(dark > 0.2 ? 0xfff6d8 : 0x999999);
    tailMat.color.setHex(dark > 0.2 ? 0xff3030 : 0x661111);
    vehicles.forEach((v, i) => {
      const p = pose(v);
      this.models[i].position.set(p.x, 0, p.z);
      this.models[i].rotation.y = p.heading;
    });
  }
}
