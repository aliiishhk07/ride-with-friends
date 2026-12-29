// The border pass, Manali and Kashmir. Everything is in the stretch's own coordinates.
import * as THREE from 'three';
import { rod, shape } from './geo';
import { lakeWater } from './water';
import { group } from '../entities/parts';
import type { Circle } from '../sim/collision';
import { roadCenterX, roadHeading } from '../sim/layout';
import { rng } from './textures';

export interface NorthKit {
  scene: THREE.Object3D; noise: THREE.Texture; obstacles: Circle[]; bulbs: THREE.Material;
  plain: THREE.Material; plaster: THREE.Material; brick: THREE.Material;
  put3(g: THREE.Group, m: THREE.Material, geo: THREE.BufferGeometry, shadow?: boolean): void;
  box(g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, colour: number, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number): void;
  sign(g: THREE.Group, lines: string[], bg: string, w: number, h: number, y: number, z: number): void;
  reserve(x: number, z: number, r: number): void;
}

/** Where each lake lies: distance from the road (+X side), along the stretch, and radius. */
const LAKES = { ghati: { off: 76, z: 60, r: 42 }, kashmir: { off: 98, z: 20, r: 62 } };

function lake(k: NorthKit, at: { off: number; z: number; r: number }) {
  const cx = roadCenterX(at.z) + at.off;
  k.reserve(cx, at.z, at.r + 6);
  lakeWater(k.scene, k.noise, cx, at.z, at.r);
  const shore = group(cx, 0, at.z), n = Math.round(at.r * 1.5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.box(shore, k.brick, (at.r * 6.4) / n, 0.5, 1.2, 0xb8b0a0, Math.sin(a) * (at.r + 0.5), 0.25, Math.cos(a) * (at.r + 0.5), 0, a);
    k.obstacles.push({ x: cx + Math.sin(a) * at.r, z: at.z + Math.cos(a) * at.r, r: 2.4 });
  }
  return { cx, cz: at.z };
}

export function ghati(k: NorthKit) {
  lake(k, LAKES.ghati);
  // Stone gate at the border.
  const z = -250, g = group(roadCenterX(z), 0, z);
  g.rotation.y = roadHeading(z);
  for (const x of [-20, 20]) {
    k.box(g, k.brick, 4, 11, 4, 0xc9b08a, x, 5.5, 0);
    k.box(g, k.plaster, 5, 0.8, 5, 0xe8dcc0, x, 11.4, 0);
    k.obstacles.push({ x: g.position.x + x, z, r: 2.6 });
  }
  k.box(g, k.brick, 40, 2.6, 2, 0xc9b08a, 0, 10, 0);
  const board = group(g.position.x, 0, z);
  board.rotation.y = g.rotation.y + Math.PI;
  k.sign(board, ['SEEMA GHATI', 'Border Pass • Himachal ahead'], '#14467a', 14, 2.4, 10, 1.15);
}

export function manali(k: NorthKit) {
  // A road tunnel through a snow-covered spur, following the bend of the highway.
  const Z0 = 90, Z1 = 210;
  const arch = (radius: number, height: number, z0: number, z1: number, colour: (u: number, z: number) => THREE.Color, material: THREE.Material) => {
    const g = new THREE.PlaneGeometry(1, 1, 24, Math.ceil((z1 - z0) / 4)), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, z = z0 + (p.getY(i) + 0.5) * (z1 - z0);
      p.setXYZ(i, roadCenterX(z) - Math.cos(u * Math.PI) * radius, Math.sin(u * Math.PI) * height, z);
      colour(u, z).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    k.scene.add(new THREE.Mesh(g, material));
  };
  const r = rng(77), c = new THREE.Color();
  // Unlit inside, so daylight does not reach into the tunnel.
  arch(19.2, 9, Z0, Z1, (_, z) => c.setHex(0x4a4742).multiplyScalar(0.75 + 0.25 * Math.abs(Math.sin(z / 6))), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const rock = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
  arch(26, 17, Z0, Z1, (u) => c.setHex(Math.abs(u - 0.5) < 0.22 + r() * 0.1 ? 0xe8eef5 : 0x6a6468).multiplyScalar(0.85 + r() * 0.3), rock);
  // Portal faces closing the gap between the two shells.
  for (const z of [Z0, Z1]) {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      pos.push(roadCenterX(z) - Math.cos(a) * 19.2, Math.sin(a) * 9, z, roadCenterX(z) - Math.cos(a) * 26, Math.sin(a) * 17, z);
      if (i < 24) { const n = i * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8d8880, side: THREE.DoubleSide })));
    const board = group(roadCenterX(z), 0, z);
    board.rotation.y = z === Z0 ? Math.PI : 0;
    k.sign(board, ['ATAL MARG TUNNEL', 'Manali'], '#0b6b3a', 10, 2.2, 12.5, 0.3);
  }
  const lamp = new THREE.BoxGeometry(0.5, 0.15, 2);
  for (let z = Z0 + 6; z < Z1; z += 12) for (const x of [-9, 9]) {
    const m = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    m.position.set(roadCenterX(z) + x, 7.6, z);
    k.scene.add(m);
  }
  for (let z = Z0; z <= Z1; z += 2) for (const x of [-19.6, 19.6]) k.obstacles.push({ x: roadCenterX(z) + x, z, r: 0.9 });
}

export function kashmir(k: NorthKit) {
  const { cx, cz } = lake(k, LAKES.kashmir);
  // Shikaras: long upswept boats with a curtained canopy.
  const curtains = [0xc0392b, 0x2e86ab, 0xf2b200, 0x7d3c98];
  [[-44, -8], [-30, 24], [-20, -30], [4, 8], [22, -22]].forEach(([dx, dz], i) => {
    const b = group(cx + dx, 0, cz + dz);
    b.rotation.y = i * 1.3;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    k.box(b, k.plain, 1.3, 0.4, 5, 0x6b4226, 0, 0.3, 0);
    for (const s of [-1, 1]) k.put3(b, k.plain, shape(rod(V(0, 0.35, s * 2.4), V(0, 1, s * 4), 0.38, 0.04, 8), 0x6b4226));
    k.box(b, k.plain, 1.5, 0.1, 2.2, curtains[i % 4], 0, 1.75, -0.3);
    for (const x of [-0.65, 0.65]) for (const z of [-1.3, 0.7]) k.box(b, k.plain, 0.07, 1.3, 0.07, 0x3a2414, x, 1.1, z);
    k.box(b, k.plain, 1.1, 0.25, 0.7, curtains[(i + 1) % 4], 0, 0.65, -0.8);
  });
}

/** A Himalayan pine about 7 m tall: trunk and tiers of needles. */
export function pine(snow: boolean) {
  const bark = rod(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 3, 0), 0.22, 0.12, 7).toNonIndexed();
  const tiers: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const r = 2 - i * 0.33, y = 2 + i * 1.05;
    tiers.push(shape(new THREE.ConeGeometry(r, 1.9, 11, 1, true), i % 2 ? 0x1f3d2c : 0x264a34, 0, y, 0).toNonIndexed());
    if (snow) tiers.push(shape(new THREE.ConeGeometry(r * 0.5, 0.9, 11, 1, true), 0xdfe8ee, 0, y + 0.52, 0).toNonIndexed());
  }
  return { bark, tiers };
}
