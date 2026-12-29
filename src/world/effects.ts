import * as THREE from 'three';
import type { BikeState } from '../sim/bike';

/** Dust, exhaust smoke and tyre skid marks behind your own vehicle. */
export class Effects {
  private readonly N = 160;
  private pos = new Float32Array(this.N * 3);
  private data = new Float32Array(this.N * 2);   // size, opacity
  private vel = new Float32Array(this.N * 3);
  private age = new Float32Array(this.N).fill(9);
  private life = new Float32Array(this.N).fill(1);
  private tint = new Float32Array(this.N * 3);
  private next = 0;
  private due = 0;
  private points: THREE.Points;
  private scale = { value: 500 };
  private skids: THREE.InstancedMesh;
  private skid = 0;
  private lastSkid = new THREE.Vector2(1e9, 0);
  private d = new THREE.Object3D();
  private lastSpeed = 0;
  private braked = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('data', new THREE.BufferAttribute(this.data, 2));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { scale: this.scale },
      vertexShader: `attribute vec2 data; attribute vec3 tint; uniform float scale; varying float vA; varying vec3 vC;
        void main() { vA = data.y; vC = tint; vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = data.x * scale / max(-p.z, 0.5); gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying float vA; varying vec3 vC;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vA * (1.0 - smoothstep(0.2, 1.0, d));
          if (a < 0.01) discard; gl_FragColor = vec4(vC, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    this.skids = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.11, 0.55).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }),
      300);
    this.skids.count = 0;
    this.skids.frustumCulled = false;
    scene.add(this.points, this.skids);
  }

  private spawn(x: number, y: number, z: number, colour: [number, number, number], size: number, alpha: number, life: number) {
    const i = this.next;
    this.next = (i + 1) % this.N;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([(Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9], i * 3);
    this.tint.set(colour, i * 3);
    this.age[i] = 0;
    this.life[i] = life;
    this.data[i * 2] = size;
    this.data[i * 2 + 1] = alpha;
  }

  update(bike: BikeState, riding: boolean, dt: number, pixelHeight: number, light: number) {
    this.scale.value = pixelHeight * 0.8;
    const speed = Math.abs(bike.speed);
    const slowing = dt > 0 ? (this.lastSpeed - speed) / dt : 0;
    this.lastSpeed = speed;
    this.braked = slowing > 6 && riding ? 0.15 : Math.max(0, this.braked - dt);
    const bx = bike.x - Math.sin(bike.heading) * 0.75, bz = bike.z - Math.cos(bike.heading) * 0.75;

    if (riding) {
      this.due -= dt;
      if (this.due <= 0) {
        this.due = 0.035;
        const l = 0.15 + 0.6 * light;
        if (bike.surface === 'dirt' && speed > 2) this.spawn(bx, 0.15, bz, [0.55 * l, 0.42 * l, 0.27 * l], 0.6 + speed * 0.04, 0.4, 1.3);
        else if (speed < 12 && Math.random() < 0.35) this.spawn(bx - Math.cos(bike.heading) * 0.2, 0.35, bz + Math.sin(bike.heading) * 0.2, [l, l, l], 0.18, 0.16, 0.8);
        if (this.braked > 0 && speed > 4 && bike.surface === 'road') this.spawn(bx, 0.1, bz, [0.7 * l, 0.7 * l, 0.7 * l], 0.5, 0.22, 0.7);
      }
      if (this.braked > 0 && speed > 4 && bike.surface === 'road' && this.lastSkid.distanceTo(new THREE.Vector2(bx, bz)) > 0.45) {
        this.lastSkid.set(bx, bz);
        this.d.position.set(bx, 0.045, bz);
        this.d.rotation.y = bike.heading;
        this.d.updateMatrix();
        this.skids.setMatrixAt(this.skid, this.d.matrix);
        this.skid = (this.skid + 1) % 300;
        this.skids.count = Math.min(300, this.skids.count + 1);
        this.skids.instanceMatrix.needsUpdate = true;
      }
    }

    for (let i = 0; i < this.N; i++) {
      if (this.age[i] >= this.life[i]) { this.data[i * 2 + 1] = 0; continue; }
      this.age[i] += dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      this.data[i * 2] += dt * 0.9;
      this.data[i * 2 + 1] *= Math.max(0, 1 - dt * 2 / this.life[i]);
    }
    for (const name of ['position', 'data', 'tint']) this.points.geometry.attributes[name].needsUpdate = true;
  }
}
