import * as THREE from 'three';
import { BIKE, type BikeState } from '../sim/bike';
import { bake, chrome, glass, glow, group, paint, part, plastic, rubber } from './parts';

const R = 0.33;
const RED = 0x8e1f1f;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A round tube through the given points. */
const tube = (points: THREE.Vector3[], r: number, m: THREE.Material) =>
  part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, r, 8), m);
const cyl = (r: number, len: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0, r2 = r) =>
  part(new THREE.CylinderGeometry(r2, r, len, 16), m, x, y, z, rx, 0, rz);
/** A body panel drawn from the side and given a rounded width. [along, up] points. */
function panel(points: [number, number][], width: number, m: THREE.Material, bevel = 0.035) {
  const s = new THREE.Shape();
  s.moveTo(...points[0]);
  s.splineThru([...points.slice(1), points[0]].map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = width - bevel * 2;
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
  return part(g, m);
}
/** A curved mudguard around a wheel centred at the origin. */
function guard(m: THREE.Material, from: number, to: number) {
  const g = new THREE.TorusGeometry(R + 0.035, 0.065, 8, 24, to - from);
  g.rotateZ(from).rotateY(-Math.PI / 2);
  g.scale(1.1, 1, 1);
  return part(g, m);
}

function wheel() {
  const g = group();
  g.add(part(new THREE.TorusGeometry(R - 0.065, 0.065, 14, 36), rubber(), 0, 0, 0, 0, Math.PI / 2),
    part(new THREE.TorusGeometry(R - 0.14, 0.016, 8, 36), chrome(), 0, 0, 0, 0, Math.PI / 2),
    cyl(0.045, 0.14, chrome(), 0, 0, 0, 0, Math.PI / 2),
    cyl(0.1, 0.012, chrome(), 0.062, 0, 0, 0, Math.PI / 2));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, x = k % 2 ? 0.05 : -0.05;
    g.add(tube([V(x, Math.cos(a) * 0.04, Math.sin(a) * 0.04), V(0, Math.cos(a + 0.35) * (R - 0.14), Math.sin(a + 0.35) * (R - 0.14))], 0.006, chrome()));
  }
  return bake(g);
}

/** The parts that turn with the handlebars, relative to the front axle. */
function forkParts(colour: number, roundMirrors: boolean) {
  const g = group(), black = plastic(0x151515), body = paint(colour);
  if (roundMirrors) for (const x of [-0.095, 0.095]) g.add(tube([V(x * 2.2, 0.73, -0.25), V(x * 2.9, 0.9, -0.24)], 0.007, chrome()),
    part(new THREE.SphereGeometry(0.055, 14, 10).scale(1.2, 0.75, 0.5), chrome(), x * 2.95, 0.92, -0.24));
  for (const x of [-0.095, 0.095]) {
    g.add(tube([V(x, 0, 0), V(x, 0.33, -0.1)], 0.022, chrome()), tube([V(x, 0.3, -0.09), V(x, 0.68, -0.21)], 0.034, black),
      tube([V(x, 0.7, -0.22), V(x * 2.2, 0.72, -0.24), V(x * 2.9, 0.73, -0.27)], 0.016, chrome()),
      cyl(0.024, 0.13, rubber(), x * 3.45, 0.725, -0.275, 0, Math.PI / 2),
      tube([V(x * 2.6, 0.73, -0.26), V(x * 3.5, 0.74, -0.22)], 0.007, black),
      part(new THREE.SphereGeometry(0.03, 10, 8), paint(0xd87a12), x * 1.75, 0.55, -0.06));
  }
  g.add(part(new THREE.SphereGeometry(0.115, 22, 16).scale(1, 1, 0.9), body, 0, 0.57, -0.08),
    part(new THREE.TorusGeometry(0.088, 0.012, 8, 24), chrome(), 0, 0.56, 0.015),
    cyl(0.05, 0.05, black, 0, 0.7, -0.17, -0.5), guard(body, 0.55, 2.35));
  return bake(g);
}

/** The sprung parts: frame, tank, seat, engine and exhaust. */
function bodyParts(colour: number) {
  const g = group(), black = plastic(0x151515), body = paint(colour), alloy = plastic(0x55595e);
  g.add(
    panel([[0.42, 0.72], [0.4, 0.86], [0.24, 0.94], [0.02, 0.91], [-0.1, 0.8], [0.02, 0.69], [0.26, 0.68]], 0.3, body, 0.09),
    panel([[-0.06, 0.74], [-0.1, 0.82], [-0.34, 0.77], [-0.62, 0.8], [-0.78, 0.84], [-0.77, 0.73], [-0.4, 0.7]], 0.24, rubber(), 0.06),
    panel([[-0.1, 0.68], [-0.45, 0.72], [-0.86, 0.79], [-0.95, 0.74], [-0.62, 0.66], [-0.34, 0.48], [-0.14, 0.52]], 0.22, body, 0.05),
    panel([[0.27, 0.3], [0.2, 0.52], [-0.02, 0.56], [-0.14, 0.42], [-0.08, 0.27]], 0.24, alloy, 0.05),
    cyl(0.125, 0.29, chrome(), 0, 0.38, 0.02, 0, Math.PI / 2),
    cyl(0.028, 0.05, black, 0, 0.955, 0.12));
  for (let k = 0; k < 7; k++) g.add(part(new THREE.BoxGeometry(0.25 - k * 0.006, 0.012, 0.19), alloy, 0, 0.5 + k * 0.027, 0.11, -0.35));
  for (const x of [-0.11, 0.11]) {
    g.add(tube([V(x * 0.3, 0.9, 0.42), V(x, 0.6, 0.22), V(x, 0.3, 0.14), V(x, 0.3, -0.16), V(x, 0.68, -0.42), V(x, 0.74, -0.82)], 0.02, black),
      tube([V(x, 0.42, -0.14), V(x * 0.95, R, -BIKE.wheelbase / 2)], 0.028, black),
      tube([V(x * 1.05, R, -0.66), V(x * 1.05, 0.7, -0.55)], 0.018, chrome()),
      tube([V(x * 1.05, 0.46, -0.62), V(x * 1.05, 0.66, -0.563)], 0.033, chrome()),
      cyl(0.022, 0.16, rubber(), x * 1.75, 0.34, 0.12, 0, Math.PI / 2),
      tube([V(x, 0.76, -0.78), V(x * 1.3, 0.86, -0.8), V(0, 0.9, -0.86)], 0.012, chrome()),
      part(new THREE.SphereGeometry(0.028, 10, 8), paint(0xd87a12), x * 1.4, 0.73, -0.9));
  }
  g.add(tube([V(-0.09, 0.42, 0.22), V(-0.17, 0.27, 0.22), V(-0.18, 0.26, -0.1), V(-0.18, 0.29, -0.36)], 0.028, chrome()),
    cyl(0.045, 0.55, chrome(), -0.19, 0.31, -0.62, Math.PI / 2 - 0.1, 0, 0.062),
    part(new THREE.BoxGeometry(0.19, 0.11, 0.012), plastic(0xf0f0e8), 0, 0.62, -0.99, 0.25));
  return bake(g);
}

/** The guard over the rear wheel stays with the wheel. */
function rearParts(colour: number) {
  const g = group();
  g.add(guard(paint(colour), 0.55, 2.3));
  return bake(g);
}

/** Chain, sprocket, disc caliper and speedometer: the small things seen up close. */
function extras(guards: boolean) {
  const g = group(), black = plastic(0x151515), z = -BIKE.wheelbase / 2;
  g.add(tube([V(0.09, R + 0.09, z), V(0.09, 0.45, -0.08)], 0.009, black), tube([V(0.09, R - 0.09, z), V(0.09, 0.33, -0.08)], 0.009, black),
    cyl(0.095, 0.015, chrome(), 0.085, R, z, 0, Math.PI / 2), cyl(0.06, 0.02, chrome(), 0.09, 0.39, -0.08, 0, Math.PI / 2),
    part(new THREE.BoxGeometry(0.05, 0.09, 0.06), paint(0xc8a020), -0.07, 0.38, BIKE.wheelbase / 2 - 0.1),
    );
  if (guards) for (const x of [-1, 1]) g.add(tube([V(x * 0.09, 0.3, 0.14), V(x * 0.24, 0.45, 0.3), V(x * 0.2, 0.68, 0.27), V(x * 0.07, 0.68, 0.33)], 0.017, chrome()));
  return bake(g);
}

/** Full fairing, raised tail and belly pan for the sports bike; it covers the same frame and engine. */
function fairing(colour: number) {
  const g = group(), body = paint(colour), black = plastic(0x101113), white = paint(0xeeeeea);
  for (const x of [-0.19, 0.19]) {
    const side = panel([[0.62, 0.92], [0.72, 0.7], [0.5, 0.5], [0.28, 0.2], [-0.24, 0.2], [-0.12, 0.42], [0.04, 0.7], [0.3, 0.9]], 0.07, body, 0.025);
    side.position.x = x;
    const stripe = panel([[0.6, 0.74], [0.34, 0.52], [0.04, 0.3], [0.2, 0.55], [0.42, 0.74]], 0.014, white, 0.004);
    stripe.position.x = x * 1.2;
    g.add(side, stripe);
  }
  g.add(panel([[0.46, 0.74], [0.42, 0.92], [0.24, 1.01], [0.02, 0.95], [-0.12, 0.8], [0.12, 0.72]], 0.34, body, 0.1),
    panel([[-0.14, 0.76], [-0.4, 0.82], [-0.72, 0.94], [-1.0, 1.02], [-0.92, 0.9], [-0.55, 0.74], [-0.25, 0.66]], 0.23, body, 0.06),
    panel([[0.3, 0.28], [0.2, 0.19], [-0.2, 0.2], [-0.12, 0.3]], 0.3, black, 0.05),
    panel([[-0.1, 0.78], [-0.35, 0.83], [-0.45, 0.84], [-0.35, 0.79]], 0.2, rubber(), 0.04));
  return bake(g);
}

/** The sports nose turns with the bars, keeping the headlamp where you expect it. */
function nose(colour: number) {
  const g = group();
  g.add(part(new THREE.SphereGeometry(0.22, 28, 18).scale(1.05, 0.85, 0.95), paint(colour), 0, 0.64, -0.09),
    part(new THREE.SphereGeometry(0.17, 24, 10, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.12, Math.PI * 0.3).scale(1, 1.2, 1), glass(), 0, 0.72, -0.13));
  return bake(g);
}

/** A screen drawn on a canvas, redrawn when the reading changes. */
function screen(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return { g: c.getContext('2d')!, map, material: new THREE.MeshBasicMaterial({ map, toneMapped: false }) };
}

function drawMap(g: CanvasRenderingContext2D) {
  g.fillStyle = '#10241a'; g.fillRect(0, 0, 96, 160);
  g.strokeStyle = '#2c4a38'; g.lineWidth = 3;
  for (let y = 20; y < 160; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(96, y + 14); g.stroke(); }
  g.strokeStyle = '#d8e24a'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(48, 160); g.bezierCurveTo(44, 110, 74, 80, 52, 40); g.lineTo(58, 0); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(48, 108); g.lineTo(57, 130); g.lineTo(39, 130); g.fill();
}

/** Screen, mirrors, instruments, phone and hand guards, mounted on the fork. */
function touringFront() {
  const g = group(), black = plastic(0x141518);
  const shield = new THREE.MeshPhysicalMaterial({ color: 0x9fc4d6, roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  g.add(part(new THREE.CylinderGeometry(0.34, 0.3, 0.27, 20, 1, true, -0.45, 0.9), shield, 0, 0.93, -0.42, -0.3),
    part(new THREE.BoxGeometry(0.21, 0.035, 0.02), black, 0, 0.79, -0.11, -0.3),
    part(new THREE.BoxGeometry(0.19, 0.105, 0.03), black, 0, 0.775, -0.18, 0.7),
    part(new THREE.BoxGeometry(0.075, 0.125, 0.018), black, -0.175, 0.81, -0.21, 0.6),
    tube([V(-0.13, 0.73, -0.23), V(-0.175, 0.79, -0.215)], 0.008, black));
  for (const x of [-1, 1]) {
    g.add(tube([V(x * 0.2, 0.73, -0.24), V(x * 0.34, 0.87, -0.2)], 0.008, black),
      part(new THREE.BoxGeometry(0.13, 0.075, 0.035), black, x * 0.37, 0.89, -0.2),
      part(new THREE.PlaneGeometry(0.115, 0.062), chrome(), x * 0.37, 0.89, -0.219, 0, Math.PI),
      part(new THREE.SphereGeometry(0.07, 14, 8).scale(1.1, 0.75, 0.45), black, x * 0.34, 0.735, -0.21));
  }
  return bake(g);
}

/** Saddle bags, top bag and bed roll. */
function luggage() {
  const g = group(), canvasCloth = plastic(0x2f3328), black = plastic(0x141518), strap = plastic(0xc9a227);
  for (const x of [-0.2, 0.2]) g.add(part(new THREE.BoxGeometry(0.13, 0.25, 0.36), black, x, 0.6, -0.68), part(new THREE.BoxGeometry(0.015, 0.25, 0.04), strap, x * 1.34, 0.6, -0.68));
  g.add(part(new THREE.BoxGeometry(0.28, 0.17, 0.22), canvasCloth, 0, 0.92, -0.86),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.4, 16), plastic(0x8a2f24), 0, 1.06, -0.86, 0, 0, Math.PI / 2),
    part(new THREE.BoxGeometry(0.03, 0.165, 0.165), strap, -0.11, 1.06, -0.86), part(new THREE.BoxGeometry(0.03, 0.165, 0.165), strap, 0.11, 1.06, -0.86));
  return bake(g);
}

/** Roadster about 2 m long. root = ground position, lean = roll, body = sprung mass. */
export class Motorcycle {
  readonly root = group();
  readonly lean = group();
  private body = group();
  private fork = group(0, R, BIKE.wheelbase / 2);
  private front = wheel();
  private rear = wheel();
  private tail: THREE.Mesh;
  private stand: THREE.Object3D;
  private dash?: ReturnType<typeof screen>;
  private reading = '';
  private lamp = part(new THREE.SphereGeometry(0.088, 20, 12).scale(1, 1, 0.45), glow(0x777777), 0, 0.56, 0.005);
  /** Real light for night riding; kept at zero in daytime so shaders never recompile. */
  private beam = new THREE.SpotLight(0xfff1cf, 0, 40, 0.5, 0.6, 1);

  /** Other players' bikes skip the real headlight: each extra light slows every surface. */
  constructor(colour = RED, private hasBeam = true, sport = false) {
    this.root.add(this.lean);
    this.rear.position.set(0, R, -BIKE.wheelbase / 2);
    this.fork.add(this.front, forkParts(colour, sport), this.lamp);
    this.tail = part(new THREE.BoxGeometry(0.11, 0.06, 0.04), glow(0x550000), 0, 0.73, -0.955);
    this.body.add(bodyParts(colour), extras(!sport), this.tail);
    if (sport) {
      this.body.add(fairing(colour));
      this.fork.add(nose(colour));
      this.lamp.position.set(0, 0.6, 0.06);
    }
    if (!sport) {
      this.fork.add(touringFront());
      this.body.add(luggage());
    }
    if (hasBeam) {
      // Your own bike has live instruments and a route map on the phone.
      this.dash = screen(256, 128);
      const phone = screen(96, 160);
      drawMap(phone.g);
      this.fork.add(part(new THREE.PlaneGeometry(0.175, 0.09), this.dash.material, 0, 0.787, -0.195, 0.7, Math.PI, 0),
        part(new THREE.PlaneGeometry(0.066, 0.11), phone.material, -0.175, 0.816, -0.222, 0.6, Math.PI, 0));
    }
    const rear = rearParts(colour);
    rear.position.copy(this.rear.position);
    this.body.add(rear);
    this.stand = tube([V(0.1, 0.3, -0.05), V(0.29, 0.02, -0.1)], 0.018, plastic(0x151515));
    this.beam.position.set(0, 0.95, 0.8);
    this.beam.target.position.set(0, 0, 12);
    this.lean.add(this.rear, this.fork, this.body, this.stand);
    if (hasBeam) this.lean.add(this.beam, this.beam.target);
  }

  private instruments(speed: number, gear: number, rpm: number) {
    if (!this.dash) return;
    const kmh = Math.round(Math.abs(speed) * 3.6), revs = Math.round(Math.min(1, rpm / 8500) * 20);
    const key = `${kmh}.${gear}.${revs}`;
    if (key === this.reading) return;
    this.reading = key;
    const g = this.dash.g;
    g.fillStyle = '#07100c'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 20; i++) { g.fillStyle = i >= revs ? '#1d3328' : i > 15 ? '#ff5a36' : '#7dff9a'; g.fillRect(8 + i * 12, 8, 9, 14 + i * 0.6); }
    g.fillStyle = '#eafff0'; g.textAlign = 'center';
    g.font = 'bold 66px sans-serif'; g.fillText(String(kmh), 108, 96);
    g.font = '18px sans-serif'; g.fillText('km/h', 108, 118);
    g.font = 'bold 44px sans-serif'; g.fillStyle = '#ffd23f'; g.fillText(speed < -0.1 ? 'R' : String(gear), 218, 92);
    this.dash.map.needsUpdate = true;
  }

  sync(s: BikeState, ridden: boolean, braking: boolean, dt: number, dark: number) {
    this.instruments(s.speed, s.gear, s.rpm);
    const lit = ridden && dark > 0.2;
    if (this.hasBeam) this.beam.intensity = lit ? 90 * dark : 0;
    (this.lamp.material as THREE.MeshBasicMaterial).color.setHex(lit ? 0xfff6d8 : 0x777777);
    this.root.position.set(s.x, 0, s.z);
    this.root.rotation.y = s.heading;
    // Parked bikes rest on the side stand (leaning left, which is +X here).
    this.lean.rotation.z = ridden ? -s.lean : -0.16;
    this.stand.visible = !ridden;
    this.fork.rotation.y = s.steer;
    const turn = (s.speed * dt) / R;
    this.front.rotation.x += turn;
    this.rear.rotation.x += turn;
    // Wheels stay on the ground; the sprung parts move down onto them.
    const f = s.front.x, r = s.rear.x;
    this.body.position.y = -(f + r) / 2;
    this.body.rotation.x = (f - r) / BIKE.wheelbase;
    this.fork.position.y = R;
    this.front.position.y = f * 0.6;
    (this.tail.material as THREE.MeshBasicMaterial).color.setHex(braking ? 0xff2020 : 0x550000);
  }
}
