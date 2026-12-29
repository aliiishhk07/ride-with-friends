import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BikeState } from '../sim/bike';
import { SPECS } from '../sim/garage';
import { bake, chrome, glow, group, paint, part, plastic, rubber } from './parts';

const R = 0.34, TRACK = 0.79, WB = SPECS.car.wheelbase;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, r = 0.02) =>
  part(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z, rx, ry, rz);
const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) =>
  part(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, r, 8), m);
/** A flat pane between four corners. */
function pane(m: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
  g.computeVertexNormals();
  return part(g, m);
}
/** The lower body: a side view with wheel arches cut out, rounded across its width. */
function lowerBody(m: THREE.Material) {
  const s = new THREE.Shape(), arch = R + 0.07;
  s.moveTo(-2.08, 0.42);
  for (const z of [-WB / 2, WB / 2]) { s.lineTo(z - arch, 0.34); s.absarc(z, 0.34, arch, Math.PI, 0, true); }
  s.lineTo(2.02, 0.34);
  s.quadraticCurveTo(2.17, 0.4, 2.15, 0.6);
  s.quadraticCurveTo(2.12, 0.76, 1.9, 0.79);
  s.quadraticCurveTo(1.4, 0.9, 0.85, 0.95);      // bonnet
  s.lineTo(-1.45, 0.97);                          // waistline
  s.quadraticCurveTo(-2.0, 0.98, -2.1, 0.86);     // boot
  s.quadraticCurveTo(-2.16, 0.6, -2.08, 0.42);
  const bevel = 0.09, depth = 1.74 - bevel * 2;
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 14 });
  g.translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
  return part(g, m);
}

function carWheel() {
  const g = group(), rim = chrome(), black = rubber();
  g.add(part(new THREE.TorusGeometry(R - 0.09, 0.09, 14, 32), black, 0, 0, 0, 0, Math.PI / 2),
    part(new THREE.CylinderGeometry(R - 0.14, R - 0.14, 0.13, 28), plastic(0x2a2d31), 0, 0, 0, 0, 0, Math.PI / 2),
    part(new THREE.TorusGeometry(R - 0.14, 0.014, 8, 32), rim, 0, 0, 0, 0, Math.PI / 2));
  for (const side of [-0.075, 0.075]) {
    g.add(part(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), rim, side, 0, 0, 0, 0, Math.PI / 2));
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      g.add(box(0.016, 0.15, 0.036, rim, side, Math.cos(a) * 0.12, Math.sin(a) * 0.12, a));
    }
  }
  return bake(g);
}

let seeThrough: THREE.MeshPhysicalMaterial | undefined;

/** Right-hand-drive sedan with a real cabin, so the driver can be seen and can see out. */
export class Car {
  readonly root = group();
  /** The driver sits in this group; a car does not lean. */
  readonly lean = group();
  private sprung = group();
  private wheels: THREE.Group[] = [];
  private steering: THREE.Group[] = [];
  private column = group(-0.4, 0.93, 0.34);
  private head = part(new THREE.BoxGeometry(1, 1, 1), glow(0x999999));
  private tail: THREE.Mesh;
  private beam = new THREE.SpotLight(0xfff1cf, 0, 50, 0.6, 0.6, 1);

  constructor(colour: number, hasBeam = true) {
    const body = paint(colour), black = plastic(0x131416), trim = plastic(0x34363b), seat = plastic(0x2e2724), silver = chrome();
    seeThrough ??= new THREE.MeshPhysicalMaterial({ color: 0x1b2a35, roughness: 0.03, metalness: 0.3, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const g = group();
    g.add(lowerBody(body), box(1.6, 0.1, 3.9, black, 0, 0.36, 0));
    // Roof, pillars and glass.
    g.add(box(1.4, 0.07, 1.3, body, 0, 1.5, -0.45, 0, 0, 0, 0.03));
    for (const x of [-1, 1]) {
      const A0 = V(x * 0.79, 0.95, 0.86), A1 = V(x * 0.67, 1.49, 0.2), B0 = V(x * 0.8, 0.96, -0.3), B1 = V(x * 0.69, 1.49, -0.34),
        C0 = V(x * 0.8, 0.97, -1.55), C1 = V(x * 0.67, 1.49, -1.1);
      g.add(rod(A0, A1, 0.035, body), rod(B0, B1, 0.04, black), rod(C0, C1, 0.055, body), rod(A1, C1, 0.035, body),
        rod(A0, C0, 0.014, silver),
        pane(seeThrough, A0, B0, B1, A1), pane(seeThrough, B0, C0, C1, B1),
        // Door shut lines, handles, side moulding and mirrors.
        box(0.006, 0.55, 0.012, black, x * 0.871, 0.68, 0.78), box(0.006, 0.55, 0.012, black, x * 0.871, 0.68, -0.3),
        box(0.006, 0.55, 0.012, black, x * 0.871, 0.68, -1.25), box(0.025, 0.035, 0.15, silver, x * 0.875, 0.85, -0.1),
        box(0.025, 0.035, 0.15, silver, x * 0.875, 0.85, -1.05), box(0.02, 0.07, 1.75, black, x * 0.874, 0.55, -0.02),
        box(0.14, 0.04, 0.05, black, x * 0.9, 1.0, 0.72), box(0.2, 0.13, 0.11, body, x * 1.02, 1.04, 0.72, 0, 0, 0, 0.05),
        box(0.17, 0.1, 0.01, silver, x * 1.02, 1.04, 0.66), box(0.05, 0.03, 0.09, paint(0xd87a12), x * 0.86, 0.72, 1.7));
    }
    g.add(pane(seeThrough, V(-0.79, 0.95, 0.86), V(0.79, 0.95, 0.86), V(0.67, 1.49, 0.2), V(-0.67, 1.49, 0.2)),
      pane(seeThrough, V(-0.8, 0.97, -1.55), V(0.8, 0.97, -1.55), V(0.67, 1.49, -1.1), V(-0.67, 1.49, -1.1)));
    for (const x of [-0.45, 0.2]) g.add(rod(V(x, 0.97, 0.88), V(x + 0.48, 1.0, 0.85), 0.008, black));
    // Cabin: dashboard, instruments, screen, seats, gear lever.
    g.add(box(1.5, 0.14, 0.3, trim, 0, 0.93, 0.62, 0, 0, 0, 0.05), box(0.36, 0.09, 0.08, black, -0.4, 1.0, 0.56),
      box(0.3, 0.17, 0.03, plastic(0x1b3a52), 0.04, 1.02, 0.48, -0.25),
      box(0.22, 0.1, 0.9, trim, 0, 0.62, -0.05), rod(V(0, 0.65, 0.12), V(-0.02, 0.83, 0.08), 0.016, silver),
      part(new THREE.SphereGeometry(0.035, 10, 8), black, -0.02, 0.85, 0.08), box(0.13, 0.035, 0.015, black, 0, 1.43, 0.24));
    for (const x of [-0.4, 0.4]) g.add(box(0.48, 0.13, 0.5, seat, x, 0.55, -0.35, 0, 0, 0, 0.06), box(0.46, 0.62, 0.13, seat, x, 0.9, -0.66, -0.14, 0, 0, 0.06),
      box(0.24, 0.16, 0.09, seat, x, 1.3, -0.73, -0.14, 0, 0, 0.04));
    g.add(box(1.35, 0.14, 0.45, seat, 0, 0.62, -1.15, 0, 0, 0, 0.06), box(1.35, 0.5, 0.13, seat, 0, 0.9, -1.42, -0.2, 0, 0, 0.06));
    // Front: grille, bumper, fog lamps, plate. Back: bumper, plate, exhaust, boot strip.
    g.add(box(0.8, 0.17, 0.04, black, 0, 0.62, 2.135), box(1.55, 0.14, 0.1, black, 0, 0.42, 2.09, 0, 0, 0, 0.05),
      box(0.48, 0.11, 0.02, plastic(0xf0f0e8), 0, 0.46, 2.15), box(1.55, 0.14, 0.1, black, 0, 0.45, -2.09, 0, 0, 0, 0.05),
      box(0.48, 0.12, 0.02, plastic(0xf2c200), 0, 0.72, -2.155), box(1.1, 0.035, 0.02, silver, 0, 0.85, -2.14),
      part(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 12), silver, -0.55, 0.33, -2.06, Math.PI / 2),
      rod(V(0.45, 1.53, -0.95), V(0.45, 1.66, -1.05), 0.008, black));
    for (let k = 0; k < 3; k++) g.add(box(0.76, 0.012, 0.01, silver, 0, 0.57 + k * 0.05, 2.16));
    for (const x of [-0.62, 0.62]) g.add(part(new THREE.SphereGeometry(0.05, 12, 8), silver, x, 0.45, 2.13));
    this.sprung.add(bake(g));

    // Lamps.
    const lamps = group();
    for (const x of [-0.6, 0.6]) lamps.add(box(0.36, 0.11, 0.05, this.head.material as THREE.Material, x, 0.68, 2.12, 0, x * 0.14, 0, 0.04));
    this.tail = box(1.5, 0.09, 0.04, glow(0x550000), 0, 0.82, -2.15);
    this.sprung.add(bake(lamps), this.tail);

    // Steering wheel, which turns with the front wheels.
    const wheel = group();
    wheel.add(part(new THREE.TorusGeometry(0.17, 0.018, 10, 32), black), box(0.3, 0.03, 0.02, black, 0, 0, 0), box(0.03, 0.15, 0.02, black, 0, -0.08, 0),
      part(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), silver, 0, 0, 0, Math.PI / 2));
    this.column.rotation.x = 0.35;
    this.column.add(bake(wheel));
    this.sprung.add(this.column);

    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pivot = group(x * TRACK, R, z * WB / 2), spin = carWheel();
      pivot.add(spin);
      this.wheels.push(spin);
      if (z > 0) this.steering.push(pivot);
      this.root.add(pivot);
    }
    this.beam.position.set(0, 0.8, 2.1);
    this.beam.target.position.set(0, 0, 16);
    this.root.add(this.sprung, this.lean);
    if (hasBeam) this.root.add(this.beam, this.beam.target);
  }

  sync(s: BikeState, ridden: boolean, braking: boolean, dt: number, dark: number) {
    const lit = ridden && dark > 0.2;
    this.beam.intensity = lit ? 130 * dark : 0;
    (this.head.material as THREE.MeshBasicMaterial).color.setHex(lit ? 0xfff6d8 : 0xaab0b6);
    (this.tail.material as THREE.MeshBasicMaterial).color.setHex(braking ? 0xff2020 : 0x550000);
    this.root.position.set(s.x, 0, s.z);
    this.root.rotation.y = s.heading;
    for (const w of this.wheels) w.rotation.x += (s.speed * dt) / R;
    for (const p of this.steering) p.rotation.y = s.steer;
    this.column.rotation.z = -s.steer * 4;
    // The body dips and squats on its springs.
    this.sprung.position.y = -(s.front.x + s.rear.x) * 0.4;
    this.sprung.rotation.x = (s.front.x - s.rear.x) * 0.3;
    this.lean.position.y = this.sprung.position.y;
  }
}
