import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, metreUV, rod, shape } from './geo';
import { buildGround } from './ground';
import { hills } from './hills';
import { rajasthan } from './rajasthan';
import { barriers, contactShade, gantries, weather } from './realism';
import { ghati, kashmir, manali, pine } from './north';
import { TRAILS, buildTrails, trailPoints } from './trails';
import { REGIONS, THEMES, type Region } from './themes';
import { glow, group } from '../entities/parts';
import type { Circle } from '../sim/collision';
import { SHIFT, WORLD_HALF_LENGTH, roadCenterX, roadHeading } from '../sim/layout';
import { GARAGE_Z, PUMP_Z } from '../sim/stations';
import { SLOTS, babulLeaves, bushLeaves, corrugated, farTree, grassTuft, joinery, neemLeaves, noiseTexture, palmFrond, photos, rng, signTexture } from './textures';

export interface World { obstacles: Circle[]; noise: THREE.Texture; setDarkness(d: number): void; setWet(w: number): void }

export function buildWorld(scene: THREE.Object3D, region: Region = 'gujarat'): World {
  const theme = THEMES[region];
  const obstacles: Circle[] = [];
  const rand = rng(7), deco = rng(99);   // `rand` places solid things, `deco` only decorates
  const statics = new Batch();
  const tex = photos(), noise = noiseTexture();
  const first = region === REGIONS[0], final = region === REGIONS[REGIONS.length - 1];
  const ground = buildGround(scene, tex, noise, theme.soil, theme.grass, first, final);
  const bulbs = glow(0xbbbbaa);
  const lambert = (p: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...p });
  const sheet = joinery();
  const plain = lambert(), plaster = lambert({ map: tex.plaster }), brick = lambert({ map: tex.brick }),
    wood = lambert({ map: tex.bark }), tin = lambert({ map: corrugated(), side: THREE.DoubleSide }),
    joins = lambert({ map: sheet.map, emissive: 0xffc466, emissiveMap: sheet.lit, emissiveIntensity: 0 });

  for (const m of [plaster, brick, tin]) weather(m, noise);

  const v = new THREE.Vector3();
  /** Puts a part, given in a building's local coordinates, into the shared batch. */
  const put3 = (g: THREE.Group, m: THREE.Material, geo: THREE.BufferGeometry, shadow = true) => {
    g.updateMatrixWorld();
    geo.applyMatrix4(g.matrixWorld);
    statics.add(m, geo, v.setFromMatrixPosition(g.matrixWorld).z, shadow);
  };
  const box = (g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, colour: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const geo = shape(new THREE.BoxGeometry(w, h, d), colour, x, y, z, rx, ry, rz);
    put3(g, m, m === plain ? geo : metreUV(geo, m === brick ? 1.6 : m === wood ? 1.2 : 3));
  };
  const cyl = (g: THREE.Group, m: THREE.Material, top: number, bottom: number, h: number, colour: number, x = 0, y = 0, z = 0, sides = 10, rx = 0, rz = 0) =>
    put3(g, m, shape(new THREE.CylinderGeometry(top, bottom, h, sides), colour, x, y, z, rx, 0, rz));
  const ball = (g: THREE.Group, m: THREE.Material, r: number, colour: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
    put3(g, m, shape(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz), colour, x, y, z));
  /** A window, door or shutter cut from the joinery sheet, facing local +Z. */
  const joinPane = (g: THREE.Group, slot: keyof typeof SLOTS, w: number, h: number, x: number, y: number, z: number) => {
    const [sx, sy, sw, sh] = SLOTS[slot];
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (sx + uv.getX(i) * sw) / 1024, 1 - (sy + (1 - uv.getY(i)) * sh) / 512);
    put3(g, joins, shape(geo, 0xffffff, x, y, z), false);
  };

  // ---------- Ground and road ----------
  const fields = region !== 'gujarat' ? [] : [[-190, -1], [-260, 1], [-320, -1], [270, 1], [330, -1]];
  for (const [z0, side] of fields) ground.fieldAt(z0, side);

  // ---------- Placement helpers ----------
  const reserved: { x: number; z: number; r: number }[] = [{ x: 16, z: -4, r: 24 }];
  /** A group beside the road at distance `off` from its centre, with local +Z facing the road. */
  const beside = (z: number, side: 1 | -1, fromOldEdge: number) => {
    const h = roadHeading(z), off = fromOldEdge + SHIFT;
    const g = group(roadCenterX(z) + Math.cos(h) * side * off, 0, z - Math.sin(h) * side * off);
    g.rotation.y = h - side * Math.PI / 2;
    return g;
  };
  /** Colliders in a building's local coordinates. */
  const solid = (g: THREE.Group, pts: [number, number, number][]) => {
    for (const [x, z, r] of pts) {
      const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
      obstacles.push({ x: g.position.x + x * c + z * s, z: g.position.z - x * s + z * c, r });
    }
  };
  const reserve = (g: THREE.Group, r: number) => reserved.push({ x: g.position.x, z: g.position.z, r });
  const sign = (parent: THREE.Group, lines: string[], bg: string, w: number, h: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: signTexture(lines, bg, '#fff', 512, Math.round(512 * h / w)) }));
    m.position.set(0, y, z);
    parent.updateMatrixWorld();
    m.applyMatrix4(parent.matrixWorld);
    scene.add(m);
  };

  // ---------- Village houses and shops ----------
  const walls = theme.walls;
  const shops: [string, string][] = [['KIRANA STORE', '#a93226'], ['CHAI • NASTA', '#1f618d'], ['PAAN CENTRE', '#196f3d'],
    ['MOBILE REPAIR', '#6c3483'], ['FARSAN MART', '#b9770e']];
  for (let i = 0; i < 16; i++) {
    const z = 45 + i * 10 + rand() * 3, side = i % 2 ? 1 : -1;
    const isShop = i % 3 === 0 && i / 3 < shops.length;
    const h = beside(z, side, (isShop ? 10 : 13) + rand() * 3);
    const tall = i % 4 === 1 ? 5.6 : 3.1;
    const col = walls[i % walls.length], skin = i % 5 === 3 ? brick : plaster, tone = skin === brick ? 0xffffff : col;
    box(h, skin, 5, tall, 4, tone, 0, tall / 2, 0);
    box(h, plaster, 5.3, 0.22, 4.3, 0xcabda2, 0, tall + 0.1, 0);
    for (const [w, d, x, z] of [[5.1, 0.16, 0, 1.98], [5.1, 0.16, 0, -1.98], [0.16, 3.8, 2.46, 0], [0.16, 3.8, -2.46, 0]])
      box(h, skin, w, 0.55, d, tone, x, tall + 0.45, z);
    box(h, plaster, 5.14, 0.45, 4.14, 0x8d7b63, 0, 0.22, 0);
    for (const x of [-1.3, 1.3]) joinPane(h, 'grillWindow', 1, 1, x, 1.7, -2.01);
    if (isShop) {
      const [name, bg] = shops[i / 3];
      joinPane(h, 'dark', 3.6, 2.1, 0, 1.2, 2.015);
      joinPane(h, 'rolling', 1, 2.1, 1.98, 1.2, 2.04);
      box(h, tin, 5.3, 0.05, 1.5, i % 2 ? 0x3d7fb0 : 0xc0503f, 0, 2.55, 2.68, 0.2);
      box(h, wood, 2.6, 0.9, 0.5, 0xd9b48a, 0, 0.45, 2.45);
      for (let k = -1; k <= 1; k++) cyl(h, plain, 0.14, 0.14, 0.35, 0xe5e7e9, k * 0.6, 1.08, 2.45);
      for (let k = 0; k < 7; k++) box(h, plain, 0.2, 0.3, 0.12, [0xd98c1f, 0x2e86ab, 0xc0392b, 0x3a8f4a][k % 4], -1.2 + k * 0.4, 2.2, 2.2);
      sign(h, [name], bg, 4.2, 0.8, 3.05, 2.13);
    } else {
      joinPane(h, i % 4 ? 'door' : 'doorBlue', 1.1, 2.1, -1, 1.05, 2.015);
      joinPane(h, 'shutterWindow', 1.2, 1.1, 1.2, 1.65, 2.015);
      box(h, plaster, 1.7, 0.18, 0.6, 0x9b8d77, -1, 0.09, 2.3);
      box(h, plaster, 1.5, 0.08, 0.45, col, -1, 2.28, 2.2);
      box(h, plaster, 1.6, 0.08, 0.3, col, 1.2, 2.28, 2.12);
      if (tall > 4) {
        for (const x of [-1.2, 1.2]) joinPane(h, 'shutterWindow', 1.2, 1.1, x, 4.1, 2.015);
        box(h, plaster, 5.2, 0.15, 0.9, 0xb8aa90, 0, 3.1, 2.4);
        for (let k = 0; k <= 16; k++) box(h, plain, 0.05, 0.7, 0.05, 0x3a3a3a, -2.55 + k * 0.32, 3.5, 2.82);
        box(h, plain, 5.2, 0.07, 0.09, 0x3a3a3a, 0, 3.86, 2.82);
      }
      cyl(h, plain, 0.55, 0.55, 0.8, 0x1c1c1c, 1.3, tall + 0.65, -0.8, 16);   // rooftop water tank
      cyl(h, plain, 0.2, 0.2, 0.1, 0x111111, 1.3, tall + 1.1, -0.8);
      if (deco() > 0.5) box(h, plain, 0.7, 0.45, 0.5, 0xd8d8d8, -1.6, tall + 0.45, 0.8);
    }
    solid(h, [[-1.4, 0, 2.3], [1.4, 0, 2.3]]);
    reserve(h, 6);
  }

  // ---------- Highway dhaba with charpais and parked space ----------
  const dhaba = beside(-70, 1, 15);
  box(dhaba, brick, 10, 3.2, 4, 0xffffff, 0, 1.6, -2.5);
  box(dhaba, plaster, 10.4, 0.2, 4.4, 0xb8a58a, 0, 3.3, -2.5);
  box(dhaba, tin, 10.3, 0.06, 4.1, 0xc4513f, 0, 2.95, 1.45, 0.07);
  box(dhaba, wood, 1.6, 1.1, 0.8, 0xd9b48a, -3.6, 0.55, 0.2);
  cyl(dhaba, brick, 0.4, 0.45, 0.9, 0xd9a58a, -4.8, 0.45, 0.6, 14);
  joinPane(dhaba, 'door', 1.1, 2.1, -1.2, 1.05, -0.48);
  joinPane(dhaba, 'dark', 2.4, 1.4, 1.6, 1.6, -0.48);
  joinPane(dhaba, 'shutterWindow', 1.2, 1.1, 3.8, 1.7, -0.48);
  for (const x of [-4.8, -1.6, 1.6, 4.8]) box(dhaba, wood, 0.15, 2.9, 0.15, 0xb08a66, x, 1.45, 3.2);
  box(dhaba, wood, 10, 0.14, 0.14, 0xb08a66, 0, 2.82, 3.2);
  for (const x of [-2, 1, 4]) {   // charpai cots with woven tops
    for (const dz of [-0.45, 0.45]) box(dhaba, wood, 1.95, 0.09, 0.09, 0xc99a6a, x, 0.48, 1.4 + dz);
    for (const dx of [-0.93, 0.93]) box(dhaba, wood, 0.09, 0.09, 0.95, 0xc99a6a, x + dx, 0.48, 1.4);
    for (let k = 0; k < 9; k++) box(dhaba, plain, 0.07, 0.02, 0.85, k % 2 ? 0xd9c08c : 0xbfa26d, x - 0.8 + k * 0.2, 0.49, 1.4);
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.43, 0.43]) cyl(dhaba, wood, 0.05, 0.04, 0.48, 0xa87c52, x + dx, 0.24, 1.4 + dz, 8);
  }
  sign(dhaba, [...theme.dhaba], '#a93226', 8, 1.5, 4.2, -0.4);
  solid(dhaba, [[-3.5, -2.5, 2.4], [0, -2.5, 2.4], [3.5, -2.5, 2.4], [-2, 1.4, 1], [1, 1.4, 1], [4, 1.4, 1], [-4.8, 0.4, 0.7]]);
  reserve(dhaba, 11);

  // ---------- Temple with shikhara and flag ----------
  const temple = beside(-135, -1, 17);
  for (const [w, y] of [[7.6, 0.13], [7.3, 0.39], [7, 0.65]]) box(temple, plaster, w, 0.27, w, 0xd9cbb0, 0, y, 0);
  box(temple, plaster, 4, 3, 4, 0xf1e3c6, 0, 2.3, -0.8);
  joinPane(temple, 'door', 1.1, 1.9, 0, 1.75, 1.215);
  for (let k = 0; k < 9; k++) {
    const r = 1.9 * Math.cos((k / 10) * Math.PI / 2);
    cyl(temple, plaster, r * 0.9, r, 0.5, k % 2 ? 0xe7c9a0 : 0xf6ead0, 0, 3.95 + k * 0.5, -0.8, 12);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    cyl(temple, plaster, 0.1, 0.55, 2.2, 0xf6ead0, Math.sin(a) * 1.6, 4.8, -0.8 + Math.cos(a) * 1.6, 8);
  }
  ball(temple, plain, 0.35, 0xf2b200, 0, 8.55, -0.8, 1.3, 0.6, 1.3);
  ball(temple, plain, 0.22, 0xf2b200, 0, 8.85, -0.8);
  cyl(temple, plain, 0.04, 0.04, 1.8, 0x555555, 0, 9.6, -0.8, 6);
  box(temple, plain, 1, 0.55, 0.04, 0xff7a1a, 0.55, 10.2, -0.8);
  for (const x of [-1.6, 1.6]) {
    cyl(temple, plaster, 0.18, 0.22, 2.2, 0xf1e3c6, x, 1.9, 2.2, 12);
    for (const y of [0.9, 2.95]) cyl(temple, plaster, 0.3, 0.3, 0.16, 0xd9a066, x, y, 2.2, 12);
  }
  box(temple, plaster, 4, 0.3, 1.6, 0xe7d3ad, 0, 3.15, 2);
  solid(temple, [[0, -0.8, 3], [-2, 2, 1.5], [2, 2, 1.5]]);
  reserve(temple, 10);

  // ---------- Chabutro (Gujarati bird-feeding tower) and bus stand ----------
  if (region === 'gujarat') {
  const chabutro = beside(34, -1, 10);
  cyl(chabutro, brick, 1.3, 1.5, 0.6, 0xffffff, 0, 0.3, 0, 8);
  cyl(chabutro, plaster, 0.22, 0.3, 3.4, 0xd9a066, 0, 2.3, 0, 12);
  cyl(chabutro, plaster, 1.25, 1.1, 0.2, 0x2e86ab, 0, 4.05, 0, 8);
  for (let k = 0; k < 8; k++) cyl(chabutro, plaster, 0.07, 0.07, 0.75, 0xf1e3c6, Math.sin(k * Math.PI / 4) * 0.75, 4.52, Math.cos(k * Math.PI / 4) * 0.75, 6);
  cyl(chabutro, plaster, 0.05, 1.05, 0.8, 0xc0392b, 0, 5.3, 0, 8);
  ball(chabutro, plain, 0.12, 0xf2b200, 0, 5.75, 0);
  solid(chabutro, [[0, 0, 1.4]]);
  reserve(chabutro, 4);
  }
  const stand = beside(-32, -1, 7.6);
  box(stand, tin, 4.4, 0.06, 1.9, 0x3d7fb0, 0, 2.6, 0, 0.08);
  box(stand, plaster, 4.2, 2.4, 0.14, 0xdfe6e9, 0, 1.3, -0.8);
  box(stand, wood, 3, 0.1, 0.5, 0xc99a6a, 0, 0.5, -0.45);
  for (const x of [-1.3, 1.3]) box(stand, plain, 0.08, 0.48, 0.4, 0x555555, x, 0.24, -0.45);
  for (const x of [-2, 2]) cyl(stand, plain, 0.05, 0.05, 2.5, 0x666666, x, 1.3, 0.75);
  sign(stand, ['BUS STAND'], '#14467a', 3, 0.55, 3, 0.96);
  solid(stand, [[-1.5, -0.6, 0.7], [0, -0.6, 0.7], [1.5, -0.6, 0.7]]);
  reserve(stand, 4);

  // ---------- Petrol pump ----------
  const pump = beside(PUMP_Z, 1, 11);
  box(pump, plain, 9, 0.35, 5, 0xc0392b, 0, 4.2, 0);
  box(pump, plain, 9.05, 0.14, 5.05, 0xf4f4ee, 0, 3.98, 0);
  box(pump, plaster, 8, 3, 2.6, 0xf1efe6, 0, 1.5, -5);
  joinPane(pump, 'door', 1.3, 2.1, -2, 1.05, -3.69);
  joinPane(pump, 'grillWindow', 1.6, 1.3, 1.8, 1.7, -3.69);
  for (const x of [-3.8, 3.8]) cyl(pump, plain, 0.14, 0.14, 4, 0xd0d3d4, x, 2, 0, 16);
  for (const x of [-1.8, 1.8]) {
    box(pump, plaster, 1.4, 0.2, 0.9, 0xaaaaaa, x, 0.1, 0);
    box(pump, plain, 0.7, 1.4, 0.5, 0x1f7a3f, x, 0.9, 0);
    box(pump, plain, 0.74, 0.16, 0.54, 0xf4f4ee, x, 1.68, 0);
    box(pump, plain, 0.5, 0.35, 0.05, 0x111111, x, 1.25, 0.27);
    cyl(pump, plain, 0.025, 0.025, 0.9, 0x111111, x + 0.42, 0.85, 0.15, 6, 0, 0.25);
  }
  sign(pump, ['PETROL PUMP', 'F = fuel'], '#a93226', 4, 1.2, 5, 2.5);
  solid(pump, [[-3.8, 0, 0.3], [3.8, 0, 0.3], [-1.8, 0, 0.75], [1.8, 0, 0.75], [-2.5, -5, 2], [0, -5, 2], [2.5, -5, 2]]);
  reserve(pump, 14);

  // ---------- Garage ----------
  const garage = beside(GARAGE_Z, 1, 13);
  box(garage, tin, 8, 3.6, 0.3, 0x93a1a8, 0, 1.8, -2);
  for (const x of [-3.85, 3.85]) box(garage, brick, 0.3, 3.6, 4, 0xffffff, x, 1.8, 0);
  box(garage, tin, 8.5, 0.08, 4.8, 0x56708c, 0, 3.75, 0, 0.05);
  box(garage, wood, 2, 0.1, 0.8, 0xc99a6a, -2.4, 0.9, -1.3);
  for (const x of [-3.3, -1.5]) box(garage, plain, 0.08, 0.9, 0.7, 0x333333, x, 0.45, -1.3);
  box(garage, plain, 0.8, 1.1, 0.5, 0xc0392b, 2.8, 0.55, -1.4);
  for (let k = 0; k < 6; k++) box(garage, plain, 0.1, 0.55, 0.05, 0x55585c, -1 + k * 0.35, 2.3, -1.83, 0, 0, deco() - 0.5);
  for (let k = 0; k < 4; k++) put3(garage, plain, shape(new THREE.TorusGeometry(0.3, 0.13, 8, 18), 0x17202a, 4.7, 0.14 + k * 0.25, 1.2, Math.PI / 2));
  sign(garage, ['HIGHWAY GARAGE', 'F = repair'], '#1f618d', 6, 1.2, 4.45, 2.2);
  solid(garage, [[-3, -2, 1.3], [0, -2, 1.3], [3, -2, 1.3], [-3.85, 0.5, 0.5], [3.85, 0.5, 0.5], [4.7, 1.2, 0.5]]);
  reserve(garage, 13);

  // ---------- Electric poles with wires ----------
  const wire: number[] = [];
  let last: THREE.Vector3[] = [];
  for (let z = -390; z <= 390; z += 30) {
    const p = beside(z, -1, 6.3);
    cyl(p, plaster, 0.1, 0.17, 7, 0xa9adb0, 0, 3.5, 0, 8);
    box(p, plain, 1.6, 0.1, 0.1, 0x555555, 0, 6.8, 0);
    box(p, plain, 0.1, 0.1, 1, 0x555555, 0, 6.3, 0.5);
    for (const x of [-0.7, 0.7]) cyl(p, plain, 0.04, 0.05, 0.14, 0x7a4a33, x, 6.9, 0, 6);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.4), bulbs);
    lamp.position.set(0, 6.2, 1.1);
    p.updateMatrixWorld();
    lamp.applyMatrix4(p.matrixWorld);
    scene.add(lamp);
    const now = [-0.7, 0.7].map((x) => p.localToWorld(new THREE.Vector3(x, 6.85, 0)));
    last.forEach((a, i) => wire.push(a.x, a.y, a.z, now[i].x, now[i].y, now[i].z));
    last = now;
    solid(p, [[0, 0, 0.2]]);
  }
  const wires = new THREE.BufferGeometry();
  wires.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  scene.add(new THREE.LineSegments(wires, new THREE.LineBasicMaterial({ color: 0x222222 })));

  // ---------- Kilometre stones, road signs, cattle ----------
  for (let z = -350; z <= 350; z += 50) {
    if (Math.abs(z + 7 - PUMP_Z) < 14 || Math.abs(z + 7 - GARAGE_Z) < 14) continue;
    const k = beside(z + 7, 1, 5.3);
    box(k, plaster, 0.5, 0.5, 0.25, 0xf4f4ee, 0, 0.25, 0);
    cyl(k, plaster, 0.25, 0.25, 0.25, 0xf2c200, 0, 0.5, 0, 16, Math.PI / 2);
    solid(k, [[0, 0, 0.3]]);
  }
  const boards: [number, 1 | -1, string[], string][] = [
    [18, 1, [region === 'ghati' ? 'SEEMA GHATI' : region.toUpperCase(), 'Ride Together. Explore India.'], '#0b6b3a'],
    [-48, -1, ['DHABA 100 m', 'Rest • Chai • Food'], '#14467a'],
    [215, 1, ['KEEP LEFT', 'Drive safe'], '#14467a'],
  ];
  for (const [z, side, lines, bg] of boards) {
    const b = beside(z, side, 7);
    b.rotation.y = roadHeading(z) + (side === 1 ? Math.PI : 0);   // face oncoming traffic in that lane
    for (const x of [-1.3, 1.3]) cyl(b, plain, 0.07, 0.07, 1.9, 0x666a6e, x, 0.95, -0.08, 8);
    sign(b, lines, bg, 3.2, 1.6, 2.6, 0);
    solid(b, [[-1.3, 0, 0.2], [1.3, 0, 0.2]]);
    reserve(b, 3);
  }
  for (const [z, side, off] of [[-18, 1, 9], [120, -1, 8], [-190, 1, 8.5], [-193, 1, 10.5]] as const) {
    const cow = beside(z, side, off);
    cow.rotation.y += 1.2;
    const hide = deco() > 0.5 ? 0xe8e2d6 : 0xc9b59a, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const limb = (a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, colour: number) =>
      put3(cow, plain, shape(rod(a, c, r0, r1, 9), colour));
    ball(cow, plain, 0.5, hide, 0, 1.0, 0, 0.85, 0.9, 1.55);
    ball(cow, plain, 0.36, hide, 0, 1.08, 0.45, 0.95, 1, 1);
    ball(cow, plain, 0.36, hide, 0, 1.08, -0.45, 0.95, 1, 1);
    ball(cow, plain, 0.22, hide, 0, 1.45, 0.45);   // hump
    limb(V(0, 1.15, 0.6), V(0, 1.45, 1.05), 0.24, 0.14, hide);
    ball(cow, plain, 0.19, hide, 0, 1.45, 1.12, 0.85, 0.95, 1.1);
    ball(cow, plain, 0.11, 0x9c8a7a, 0, 1.33, 1.32, 1, 0.85, 1.1);
    for (const x of [-1, 1]) {
      ball(cow, plain, 0.025, 0x151515, x * 0.14, 1.5, 1.24);
      ball(cow, plain, 0.09, hide, x * 0.26, 1.48, 1.02, 1.6, 0.6, 0.5);
      limb(V(x * 0.1, 1.58, 1.08), V(x * 0.24, 1.82, 1.0), 0.04, 0.008, 0x6b5a45);
      for (const dz of [-0.55, 0.55]) {
        limb(V(x * 0.24, 0.9, dz), V(x * 0.25, 0.45, dz + 0.04), 0.13, 0.065, hide);
        limb(V(x * 0.25, 0.45, dz + 0.04), V(x * 0.25, 0.08, dz), 0.065, 0.055, hide);
        ball(cow, plain, 0.07, 0x332a22, x * 0.25, 0.05, dz + 0.02, 1, 0.8, 1.2);
      }
    }
    limb(V(0, 1.2, -0.8), V(0, 0.45, -0.98), 0.04, 0.02, hide);
    ball(cow, plain, 0.07, 0x5a4a3a, 0, 0.38, -0.99, 1, 2, 1);
    solid(cow, [[0, -0.4, 0.55], [0, 0.6, 0.55]]);
    reserve(cow, 2);
  }

  if (theme.desert) rajasthan({ scene, noise, plain, plaster, brick, joins, put3, box, cyl, ball, reserved, obstacles });
  const kit = { scene, noise, obstacles, bulbs, plain, plaster, brick, put3, box, sign,
    reserve: (x: number, z: number, r: number) => reserved.push({ x, z, r }) };
  if (region === 'ghati') ghati(kit);
  if (region === 'manali') manali(kit);
  if (region === 'kashmir') kashmir(kit);
  buildTrails(scene, region, kit.reserve);
  // Prayer flags strung across the Ladakh trails.
  if (region === 'ladakh') for (const pts of trailPoints(region)) for (let i = 25; i < 140; i += 35) {
    const g = group(pts[i].x, 0, pts[i].z), t = pts[i + 1].clone().sub(pts[i]);
    g.rotation.y = Math.atan2(t.x, t.z);
    for (const x of [-4, 4]) { box(g, plain, 0.18, 4.6, 0.18, 0x5a4330, x, 2.3, 0); obstacles.push({ x: pts[i].x + Math.cos(g.rotation.y) * x, z: pts[i].z - Math.sin(g.rotation.y) * x, r: 0.3 }); }
    for (let k = 0; k < 15; k++) box(g, plain, 0.4, 0.45, 0.02, [0x2d6cc0, 0xf2f2ee, 0xd23b2e, 0x2f9e52, 0xf2c200][k % 5], -3.5 + k * 0.5, 4.2 - Math.sin((k / 14) * Math.PI) * 0.6, 0);
  }
  statics.build(scene);
  if (region !== 'manali' && !TRAILS[region]) barriers(scene, obstacles);
  gantries(scene, obstacles, theme.desert);

  // ---------- Vegetation: leaf cards on real branches, instanced per 200 m so far stretches are skipped ----------
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const sunlit = { value: 1 };
  /** Leaves: cut-out cards, lit from the crown outwards, with a little light coming through. */
  const leafy = (map: THREE.Texture) => {
    const m = new THREE.MeshLambertMaterial({ map, color: 0xcfc6b2, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
    m.onBeforeCompile = (s) => {
      s.uniforms.uSun = sunlit;
      s.fragmentShader = 'uniform float uSun;\n' + s.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(0.13, 0.16, 0.05) * uSun;');
    };
    m.customProgramCacheKey = () => 'leaf';
    return m;
  };
  /** One leaf card whose normals point away from the middle of its crown, so foliage shades softly. */
  const card = (size: number, at: THREE.Vector3, centre: THREE.Vector3, r: () => number, shade = 1) => {
    const g = new THREE.PlaneGeometry(size, size);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 2.2, r() * 6.3, (r() - 0.5) * 1.5)));
    g.translate(at.x, at.y, at.z);
    const p = g.attributes.position, n = g.attributes.normal, d = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).sub(centre).normalize();
      n.setXYZ(i, d.x, d.y * 0.8 + 0.35, d.z);
    }
    const out = g.toNonIndexed();
    const c = new Float32Array(out.attributes.position.count * 3).fill(shade);
    out.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return out;
  };
  /** A tree one unit of `tall` high at 1: returns bark and foliage geometry. */
  const tree = (seed: number, o: { trunk: number; spread: number; flat: number; cards: number; size: number }) => {
    const r = rng(seed), bark: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
    const fork = V3((r() - 0.5) * 0.3, o.trunk, (r() - 0.5) * 0.3);
    bark.push(rod(V3(0, -0.1, 0), fork, 0.24, 0.15, 9));
    const centre = V3(0, o.trunk + o.spread * o.flat * 0.75, 0);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + r() * 0.6, reach = o.spread * (0.55 + r() * 0.3);
      const end = V3(Math.cos(a) * reach, centre.y + (r() - 0.45) * o.spread * o.flat, Math.sin(a) * reach);
      bark.push(rod(fork, end, 0.11, 0.03, 5));
    }
    for (let i = 0; i < o.cards; i++) {
      const a = r() * Math.PI * 2, up = r() * 2 - 1, d = 0.35 + 0.65 * Math.sqrt(r());
      const q = Math.sqrt(1 - up * up) * o.spread * d;
      const at = V3(Math.cos(a) * q, centre.y + up * o.spread * o.flat * d, Math.sin(a) * q);
      leaves.push(card(o.size * (0.75 + r() * 0.5), at, centre, r, 0.62 + 0.38 * d + up * 0.12));
    }
    return { bark: mergeGeometries(bark.map((g) => g.toNonIndexed())), leaves: mergeGeometries(leaves) };
  };
  const palmTree = () => {
    const r = rng(5), bark: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
    bark.push(rod(V3(0, -0.1, 0), V3(0, 5.5, 0), 0.22, 0.13, 9));
    for (let k = 0; k < 13; k++) {
      const g = new THREE.PlaneGeometry(1.3, 3.2, 2, 6).translate(0, 1.6, 0);
      const p = g.attributes.position, lift = (k % 3) * 0.45;
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) / 3.2, x = p.getX(i);
        p.setXYZ(i, x, Math.sin(t * 2.2) * (0.6 + lift) - t * t * 0.9 - Math.abs(x) * 0.35, t * 2.9);
      }
      g.computeVertexNormals();
      g.rotateY((k / 13) * Math.PI * 2 + r() * 0.3).translate(0, 5.45, 0);
      const out = g.toNonIndexed();
      out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 3).fill(0.8 + r() * 0.3), 3));
      leaves.push(out);
    }
    return { bark: mergeGeometries(bark.map((g) => g.toNonIndexed())), leaves: mergeGeometries(leaves) };
  };

  const barkMat = new THREE.MeshLambertMaterial({ map: tex.bark, color: 0xc8b8a0 });
  const d = new THREE.Object3D();
  /** Instances of one geometry and material, split into 200 m stretches. */
  const scatter = (g: THREE.BufferGeometry, m: THREE.Material, spots: THREE.Matrix4[], cast = true) => {
    const chunks = new Map<number, THREE.Matrix4[]>();
    for (const s of spots) {
      const k = Math.floor(s.elements[14] / 200);
      (chunks.get(k) ?? chunks.set(k, []).get(k)!).push(s);
    }
    for (const [k, list] of chunks) {
      const mesh = new THREE.InstancedMesh(g, m, list.length);
      // Small ground clutter is switched off far from the camera (see Game).
      if (!cast) mesh.userData.chunkZ = k * 200 + 100;
      list.forEach((s, i) => mesh.setMatrixAt(i, s));
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  };
  const at = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx, ry = 0) => {
    d.position.set(x, y, z);
    d.rotation.set(0, ry, 0);
    d.scale.set(sx, sy, sz);
    d.updateMatrix();
    return d.matrix.clone();
  };

  for (const [z0, side] of fields) reserved.push({ x: roadCenterX(z0 + 22) + side * (22 + SHIFT), z: z0 + 22, r: 25 });

  const COUNT = 420;
  const kinds = [
    { ...tree(3, { trunk: 2.3, spread: 2.2, flat: 0.72, cards: 75, size: 1.45 }), leaf: leafy(neemLeaves()), spots: [] as THREE.Matrix4[] },
    { ...tree(8, { trunk: 2.5, spread: 2.5, flat: 0.34, cards: 60, size: 1.35 }), leaf: leafy(babulLeaves()), spots: [] as THREE.Matrix4[] },
    { ...palmTree(), leaf: leafy(palmFrond()), spots: [] as THREE.Matrix4[] },
  ];
  const needles = pine(theme.snow), chinar = leafy(neemLeaves());
  chinar.color.setRGB(2.3, 0.85, 0.22);
  kinds.push({ bark: needles.bark, leaves: mergeGeometries(needles.tiers), leaf: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), spots: [] },
    { ...tree(3, { trunk: 2.6, spread: 2.8, flat: 0.8, cards: 85, size: 1.55 }), leaf: chinar, spots: [] });
  for (let tries = 0, placed = 0; tries < 2000 && placed < COUNT; tries++) {
    const z = (rand() * 2 - 1) * WORLD_HALF_LENGTH, side = rand() < 0.5 ? -1 : 1;
    const x = roadCenterX(z) + side * (8 + SHIFT + rand() ** 2 * 80), s = 0.8 + rand() * 0.5, kind = rand();
    if (reserved.some((r) => Math.hypot(x - r.x, z - r.z) < r.r) || Math.abs(x) > theme.width + 4) continue;
    if (region === 'manali' && z > 80 && z < 220 && Math.abs(x - roadCenterX(z)) < 30) continue;   // the tunnel spur
    if (deco() > theme.trees) { placed++; continue; }
    // The desert grows mostly thorny babul.
    kinds[theme.tree === 'pine' ? 3 : theme.tree === 'chinar' ? (kind > 0.45 ? 4 : 0) : theme.desert ? (kind > 0.93 ? 0 : 1) : kind > 0.82 ? 2 : kind > 0.5 ? 1 : 0].spots.push(at(x, 0, z, s, s, s, deco() * 6.3));
    obstacles.push({ x, z, r: 0.27 * s });
    placed++;
  }
  for (const k of kinds) if (k.spots.length) { scatter(k.bark, barkMat, k.spots); scatter(k.leaves, k.leaf, k.spots); }
  // Shade pooling under crowns and around the foot of everything solid.
  const shade = kinds.flatMap((k) => k.spots.map((m) => ({ x: m.elements[12], z: m.elements[14], r: 2.6 * Math.hypot(m.elements[0], m.elements[2]) })));
  contactShade(scene, shade.concat(obstacles.filter((o) => o.r > 0.6).map((o) => ({ x: o.x, z: o.z, r: o.r * 1.55 }))));

  // Flowering bushes along the central strip.
  const bushParts: THREE.BufferGeometry[] = [], flowerParts: THREE.BufferGeometry[] = [];
  const br = rng(12), mid = V3(0, 0.35, 0);
  for (let i = 0; i < 16; i++) bushParts.push(card(0.75, V3((br() - 0.5) * 0.7, 0.3 + br() * 0.45, (br() - 0.5) * 0.9), mid, br, 0.85 + br() * 0.3));
  for (let i = 0; i < 14; i++) flowerParts.push(shape(new THREE.IcosahedronGeometry(0.045, 0), i % 2 ? 0xe0407a : 0xf58ab0, (br() - 0.5) * 0.9, 0.45 + br() * 0.45, (br() - 0.5) * 1.1));
  const bushSpots = [], flowerSpots = [];
  for (let i = 0; i < 300; i++) {
    const z = -WORLD_HALF_LENGTH + i * (WORLD_HALF_LENGTH * 2 / 300), s = 0.8 + deco() * 0.35;
    const spot = at(roadCenterX(z), 0, z, s, s, s, deco() * 6.3);
    bushSpots.push(spot);
    if (i % 5 === 0) flowerSpots.push(spot);
  }
  scatter(mergeGeometries(bushParts), leafy(bushLeaves()), bushSpots);
  scatter(mergeGeometries(flowerParts), plain, flowerSpots, false);

  /** Two crossed cards standing on the ground. */
  const cross = (w: number, h: number) => {
    const list = [0, Math.PI / 2].map((a) => {
      const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(a);
      const n = g.attributes.normal;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
      const out = g.toNonIndexed();
      out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 3).fill(1), 3));
      return out;
    });
    return mergeGeometries(list);
  };

  // Dry grass tufts on the verges.
  const tufts = [];
  for (let i = 0; i < 2600; i++) {
    const z = (deco() * 2 - 1) * WORLD_HALF_LENGTH, side = deco() < 0.5 ? -1 : 1;
    const x = roadCenterX(z) + side * (5.2 + SHIFT + deco() ** 2 * 45);
    if (reserved.some((r) => Math.hypot(x - r.x, z - r.z) < r.r * 0.6)) continue;
    const s = 0.3 + deco() * 0.45;
    tufts.push(at(x, 0, z, s, s * (0.6 + deco() * 0.5), s, deco() * 3.1));
  }
  const dry = leafy(grassTuft());
  dry.color.set(theme.desert ? 0xc9a050 : 0xb9a878);
  if (!theme.snow) scatter(cross(1.1, 0.75), dry, tufts, false);

  // Far tree lines beyond the area you can drive in.
  const distant = [];
  for (let i = 0; i < 1100; i++) {
    const z = (deco() * 2 - 1) * WORLD_HALF_LENGTH, side = deco() < 0.5 ? -1 : 1;
    const x = roadCenterX(z) + side * (105 + deco() ** 1.5 * 36), s = 0.8 + deco() * 0.9;
    distant.push(at(x, -0.1, z, s, s, s, deco() * 3.1));
  }
  const farCard = cross(7, 6.5), farLeaf = leafy(farTree());
  if (!theme.desert && theme.width > 100) scatter(farCard, farLeaf, distant, false);
  hills(scene, farCard, farLeaf, theme, tex.dirt, noise, first, final);

  // Crops in rows on the ploughed fields.
  const crop = [];
  for (const [z0, side] of fields) {
    for (let i = 0; i < 480; i++) {
      const z = z0 + Math.floor(i / 16) * 1.5, s = 0.7 + deco() * 0.5;
      crop.push(at(roadCenterX(z) + side * (12 + SHIFT + (i % 16) * 1.3), 0, z, s, s, s, deco() * 3.1));
    }
  }
  const cropMat = leafy(grassTuft());
  cropMat.color.set(0x8a9a5b);
  scatter(cross(0.8, 0.7), cropMat, crop, false);

  const day = new THREE.Color(0xbbbbaa), night = new THREE.Color(0xfff2c0);
  return {
    obstacles,
    noise,
    setWet(w) { ground.setWet(w); },
    setDarkness(dk) {
      joins.emissiveIntensity = dk * 1.1;
      bulbs.color.lerpColors(day, night, dk);
      sunlit.value = 1 - dk;
    },
  };
}
