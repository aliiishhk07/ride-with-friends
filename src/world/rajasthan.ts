import { lakeWater } from './water';
import * as THREE from 'three';
import type { Circle } from '../sim/collision';
import { roadCenterX, roadHeading, SHIFT, WORLD_HALF_LENGTH } from '../sim/layout';
import { group } from '../entities/parts';
import { rod, shape } from './geo';
import { rng, signTexture } from './textures';

/** The building tools world.ts already has. */
export interface Kit {
  scene: THREE.Object3D; noise: THREE.Texture;
  plain: THREE.Material; plaster: THREE.Material; brick: THREE.Material; joins: THREE.Material;
  put3(g: THREE.Group, m: THREE.Material, geo: THREE.BufferGeometry, shadow?: boolean): void;
  box(g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, colour: number, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number): void;
  cyl(g: THREE.Group, m: THREE.Material, top: number, bottom: number, h: number, colour: number, x?: number, y?: number, z?: number, sides?: number, rx?: number, rz?: number): void;
  ball(g: THREE.Group, m: THREE.Material, r: number, colour: number, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number): void;
  reserved: { x: number; z: number; r: number }[];
  obstacles: Circle[];
}

const PINK = 0xd9806a, DEEP = 0xb85a48, CREAM = 0xf2dcc0, SAND = 0xd2a066, DARK = 0x3a2620;

/** Points spread evenly but not in rows: each one keeps `gap` metres from the rest (Poisson disk). */
export function poisson(width: number, depth: number, gap: number, seed: number): [number, number][] {
  const r = rng(seed), cell = gap / Math.SQRT2, grid = new Map<string, [number, number]>(), out: [number, number][] = [], live: [number, number][] = [];
  const add = (p: [number, number]) => { out.push(p); live.push(p); grid.set(`${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`, p); };
  add([r() * width, r() * depth]);
  while (live.length) {
    const i = Math.floor(r() * live.length), [x, z] = live[i];
    let found = false;
    for (let k = 0; k < 12 && !found; k++) {
      const a = r() * Math.PI * 2, d = gap * (1 + r()), nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d;
      if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue;
      const cx = Math.floor(nx / cell), cz = Math.floor(nz / cell);
      let near = false;
      for (let u = cx - 2; u <= cx + 2; u++) for (let v = cz - 2; v <= cz + 2; v++) {
        const q = grid.get(`${u},${v}`);
        if (q && Math.hypot(q[0] - nx, q[1] - nz) < gap) near = true;
      }
      if (!near) { add([nx, nz]); found = true; }
    }
    if (!found) live.splice(i, 1);
  }
  return out;
}

/** Palace, hill fort, lake palace, city gate, camels and desert scrub. Returns the water's clock. */
export function rajasthan(k: Kit) {
  const { box, cyl, ball, put3, plain, plaster, brick } = k;
  /** A site at lateral distance `off` from the road centre; local +Z faces the road. */
  const site = (z: number, side: 1 | -1, off: number, keepClear: number) => {
    const h = roadHeading(z), g = group(roadCenterX(z) + Math.cos(h) * side * off, 0, z - Math.sin(h) * side * off);
    g.rotation.y = h - side * Math.PI / 2;
    k.reserved.push({ x: g.position.x, z: g.position.z, r: keepClear });
    return g;
  };
  const block = (g: THREE.Group, x: number, z: number, r: number) => {
    const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
    k.obstacles.push({ x: g.position.x + x * c + z * s, z: g.position.z - x * s + z * c, r });
  };
  const dome = (g: THREE.Group, x: number, y: number, z: number, r: number, colour = CREAM) => {
    put3(g, plaster, shape(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1), colour, x, y, z));
    cyl(g, plain, r * 0.04, r * 0.1, r * 0.7, 0xd9a520, x, y + r * 1.4, z, 6);
  };
  /** A small domed pavilion on pillars. */
  const chhatri = (g: THREE.Group, x: number, y: number, z: number, s: number) => {
    cyl(g, plaster, s * 1.1, s * 1.2, s * 0.25, DEEP, x, y + s * 0.12, z, 8);
    for (let i = 0; i < 6; i++) cyl(g, plaster, s * 0.09, s * 0.11, s * 1.3, CREAM, x + Math.cos(i * Math.PI / 3) * s * 0.8, y + s * 0.9, z + Math.sin(i * Math.PI / 3) * s * 0.8, 8);
    cyl(g, plaster, s * 1.25, s * 1.0, s * 0.2, CREAM, x, y + s * 1.65, z, 8);
    dome(g, x, y + s * 1.75, z, s * 0.9);
  };
  /** An arched window with a white frame, facing local +Z. */
  const arch = (g: THREE.Group, x: number, y: number, z: number, w: number, h: number) => {
    box(g, plain, w * 1.3, h + w * 0.3, 0.08, CREAM, x, y, z);
    put3(g, plain, shape(new THREE.CircleGeometry(w * 0.65, 12, 0, Math.PI), CREAM, x, y + h / 2 + w * 0.15, z + 0.04), false);
    box(g, plain, w, h, 0.1, DARK, x, y - 0.02, z + 0.01);
    put3(g, plain, shape(new THREE.CircleGeometry(w / 2, 12, 0, Math.PI), DARK, x, y + h / 2 - 0.02, z + 0.07), false);
  };

  // ---------- City gate over the whole highway ----------
  const gz = 95, gate = group(roadCenterX(gz), 0, gz);
  gate.rotation.y = roadHeading(gz) + Math.PI;
  for (const x of [-21, 21]) {
    box(gate, plaster, 6, 11, 4, PINK, x, 5.5, 0);
    for (const dz of [-2.05, 2.05]) { const f = group(); f.position.copy(gate.position); f.rotation.y = gate.rotation.y + (dz > 0 ? 0 : Math.PI);
      const fx = dz > 0 ? x : -x; arch(f, fx, 2.4, 2.02, 1.8, 3); arch(f, fx, 7.6, 2.02, 1, 1.4); }
    chhatri(gate, x, 11, 0, 2);
    for (const dx of [-2, 0, 2]) block(gate, x + dx, 0, 1.6);
  }
  box(gate, plaster, 36, 2.6, 2.4, PINK, 0, 10, 0);
  box(gate, plaster, 37, 0.35, 3, CREAM, 0, 11.45, 0);
  for (let x = -16; x <= 16; x += 4) { chhatri(gate, x, 11.6, 0, 0.75); }
  for (let x = -17; x <= 17; x += 1.6) box(gate, plaster, 0.7, 0.7, 2.6, CREAM, x, 8.4, 0);
  for (const [dz, turn] of [[1.25, 0], [-1.25, Math.PI]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.1), new THREE.MeshLambertMaterial({ map: signTexture(['पधारो म्हारे देस', 'JAIPUR • जयपुर'], '#8a2f24', '#fff', 1024, 154) }));
    gate.updateMatrixWorld();
    m.position.set(0, 10, dz); m.rotation.y = turn; m.applyMatrix4(gate.matrixWorld);
    k.scene.add(m);
  }

  // ---------- Wind palace: a honeycomb front of jharokha windows ----------
  const palace = site(165, 1, 50, 30);
  const tiers = [13, 13, 11, 9, 5];
  tiers.forEach((n, t) => {
    const w = n * 2.3, y = t * 3.1;
    box(palace, plaster, w, 3.1, 5 - t * 0.5, PINK, 0, y + 1.55, -t * 0.25);
    box(palace, plaster, w + 0.6, 0.22, 5.6 - t * 0.5, CREAM, 0, y + 3.1, -t * 0.25);
    const front = 2.5 - t * 0.5;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 2.3;
      cyl(palace, plaster, 0.75, 0.85, 2.3, i % 2 ? DEEP : PINK, x, y + 1.3, front, 8);
      arch(palace, x, y + 1.35, front + 0.83, 0.62, 1.1);
      dome(palace, x, y + 2.55, front + 0.2, 0.72, i % 2 ? CREAM : DEEP);
    }
  });
  for (let i = -2; i <= 2; i++) chhatri(palace, i * 2.2, 15.5, -1, 0.8);
  for (let x = -14; x <= 14; x += 4) block(palace, x, 0, 2.6);

  // ---------- Hill fort with walls and bastions ----------
  const fort = site(250, -1, 82, 48);
  put3(fort, plain, shape(new THREE.CylinderGeometry(26, 38, 13, 11, 3), 0xa9774c, 0, 6.5, 0), true);
  put3(fort, plain, shape(new THREE.CylinderGeometry(24.5, 27, 2, 11), 0xb98a58, 0, 13.8, 0), true);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, b = ((i + 1) / 11) * Math.PI * 2, r = 24;
    const x = Math.sin(a) * r, z = Math.cos(a) * r, mx = (x + Math.sin(b) * r) / 2, mz = (z + Math.cos(b) * r) / 2;
    const len = 2 * r * Math.sin(Math.PI / 11), turn = (a + b) / 2;
    box(fort, brick, len, 6, 1.6, 0xe8b878, mx, 17, mz, 0, turn);
    for (let j = -3; j <= 3; j++) box(fort, plaster, 0.9, 1, 1.7, SAND, mx + Math.cos(turn) * j * 1.8, 20.4, mz - Math.sin(turn) * j * 1.8, 0, turn);
    cyl(fort, brick, 2.6, 3, 9, 0xe0ac6c, x, 18, z, 12);
    dome(fort, x, 22.5, z, 2.4, SAND);
  }
  box(fort, plaster, 18, 9, 14, 0xe6b37a, 0, 19, -4);
  box(fort, plaster, 11, 6, 9, 0xeec08a, 0, 26, -4);
  for (let x = -6; x <= 6; x += 3) arch(fort, x, 20, 3.05, 1.3, 2.6);
  for (const x of [-8, 8]) chhatri(fort, x, 23.5, 2, 1.8);
  chhatri(fort, 0, 29, -4, 2.8);
  for (let i = 0; i < 16; i++) block(fort, Math.sin(i * Math.PI / 8) * 31, Math.cos(i * Math.PI / 8) * 31, 7);

  // ---------- Lake palace ----------
  const lake = site(-75, 1, 66, 36);
  lakeWater(k.scene, k.noise, lake.position.x, lake.position.z, 32);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    box(lake, brick, 5.2, 0.8, 1.2, 0xe8b878, Math.sin(a) * 32.4, 0.4, Math.cos(a) * 32.4, 0, a);
  }
  box(lake, plaster, 16, 4.5, 11, 0xe3a077, 0, 2.25, 0);
  box(lake, plaster, 16.8, 0.35, 11.8, CREAM, 0, 4.6, 0);
  for (let x = -6; x <= 6; x += 2) arch(lake, x, 2.2, 5.55, 1, 2);
  for (const x of [-7.2, 7.2]) for (const z of [-4.8, 4.8]) chhatri(lake, x, 4.7, z, 1.3);
  chhatri(lake, 0, 4.7, 0, 2.4);
  for (let i = 0; i < 24; i++) block(lake, Math.sin(i * Math.PI / 12) * 28, Math.cos(i * Math.PI / 12) * 28, 5);

  // ---------- Camels ----------
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const CAMEL = 0xb08050;
  [[20, 1, 27], [26, 1, 31], [120, -1, 28], [-20, -1, 30], [215, 1, 26]].forEach(([z, side, off], n) => {
    const c = site(z, side as 1 | -1, off, 3);
    c.rotation.y += 1.4 + n * 0.5;
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => put3(c, plain, shape(rod(a, b, r0, r1, 8), CAMEL));
    ball(c, plain, 0.62, CAMEL, 0, 1.75, 0, 0.8, 0.85, 1.45);
    ball(c, plain, 0.42, CAMEL, 0, 2.3, -0.05, 0.85, 1, 1.1);
    ball(c, plain, 0.36, 0xa9322a, 0, 2.38, -0.05, 1.3, 0.45, 1.25);   // saddle cloth
    limb(V(0, 1.75, 0.7), V(0, 1.95, 1.35), 0.24, 0.15);
    limb(V(0, 1.95, 1.35), V(0, 2.75, 1.55), 0.15, 0.11);
    ball(c, plain, 0.17, CAMEL, 0, 2.85, 1.68, 0.8, 0.85, 1.5);
    for (const x of [-0.1, 0.1]) { ball(c, plain, 0.05, CAMEL, x, 3.0, 1.52, 1, 1.5, 0.6); ball(c, plain, 0.025, DARK, x * 1.3, 2.9, 1.8); }
    for (const x of [-0.3, 0.3]) for (const dz of [-0.62, 0.62]) {
      limb(V(x, 1.6, dz), V(x * 1.05, 0.85, dz + (dz > 0 ? 0.08 : -0.12)), 0.14, 0.065);
      limb(V(x * 1.05, 0.85, dz + (dz > 0 ? 0.08 : -0.12)), V(x, 0.06, dz), 0.065, 0.05);
      ball(c, plain, 0.09, 0x6b4c33, x, 0.06, dz + 0.04, 1, 0.6, 1.3);
    }
    limb(V(0, 1.85, -0.85), V(0, 1.15, -1.05), 0.05, 0.02);
    block(c, 0, 0, 1.1);
  });

  // ---------- Stones and dry scrub, spread with Poisson sampling ----------
  const r = rng(61);
  for (const side of [-1, 1]) {
    for (const [u, v] of poisson(70, WORLD_HALF_LENGTH * 2, 9, side + 40)) {
      const z = v - WORLD_HALF_LENGTH, x = roadCenterX(z) + side * (8 + SHIFT + u);
      if (k.reserved.some((q) => Math.hypot(x - q.x, z - q.z) < q.r)) continue;
      const g = group(x, 0, z);
      g.rotation.y = r() * 6.3;
      if (r() < 0.45) {
        const s = 0.15 + r() ** 2 * 0.55;
        put3(g, plain, shape(new THREE.IcosahedronGeometry(s, 0).scale(1.3, 0.7, 1), r() < 0.5 ? 0x9a7452 : 0xb89068, 0, s * 0.3, 0), false);
      } else for (let i = 0; i < 9; i++) {
        put3(g, plain, shape(rod(V(0, 0, 0), V((r() - 0.5) * 0.9, 0.25 + r() * 0.55, (r() - 0.5) * 0.9), 0.025, 0.008, 4), r() < 0.5 ? 0x7d6a3c : 0x8f8450), false);
      }
    }
  }
}
