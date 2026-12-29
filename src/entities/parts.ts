import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cache = new Map<number, THREE.MeshLambertMaterial>();
export function mat(color: number) {
  let m = cache.get(color);
  if (!m) { m = new THREE.MeshLambertMaterial({ color }); cache.set(color, m); }
  return m;
}
/** Unlit material for lamps and windows, so their colour can glow at night. */
export const glow = (color: number) => new THREE.MeshBasicMaterial({ color });

function mesh(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
export const box = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) =>
  mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z);
/** Rounded limb or tank, `length` end to end along Y. */
export const capsule = (r: number, length: number, color: number, x = 0, y = 0, z = 0) =>
  mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, length - 2 * r), 3, 8), color, x, y, z);
export const ball = (r: number, color: number, x = 0, y = 0, z = 0) =>
  mesh(new THREE.SphereGeometry(r, 12, 8), color, x, y, z);
export const cylinder = (top: number, bottom: number, h: number, color: number, x = 0, y = 0, z = 0, sides = 10) =>
  mesh(new THREE.CylinderGeometry(top, bottom, h, sides), color, x, y, z);

/** Surface of revolution from [radius, height] pairs: tapered limbs and torsos. */
export const lathe = (profile: [number, number][], color: number) =>
  mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 14), color, 0, 0, 0);

export function group(x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

const pbrCache = new Map<string, THREE.MeshPhysicalMaterial>();
function pbr(key: string, p: THREE.MeshPhysicalMaterialParameters) {
  let m = pbrCache.get(key);
  if (!m) pbrCache.set(key, (m = new THREE.MeshPhysicalMaterial(p)));
  return m;
}
/** Vehicle paint: a coloured base under a clear lacquer that mirrors the sky. */
export const paint = (color: number) => pbr(`paint${color}`, { color, roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
export const chrome = () => pbr('chrome', { color: 0xd8dde2, roughness: 0.18, metalness: 1 });
export const glass = () => pbr('glass', { color: 0x10181f, roughness: 0.05, metalness: 0.9 });
export const rubber = () => pbr('rubber', { color: 0x0e0e0f, roughness: 0.85 });
export const plastic = (color: number) => pbr(`plastic${color}`, { color, roughness: 0.55, metalness: 0.15 });

/** A mesh with any material, placed and turned. */
export function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const out = new THREE.Mesh(g, m);
  out.position.set(x, y, z);
  out.rotation.set(rx, ry, rz);
  return out;
}

/** Merges a model's parts by material, so it costs only a few draw calls. */
export function bake(source: THREE.Group) {
  source.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  source.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    const material = m.material as THREE.Material;
    byMat.set(material, [...(byMat.get(material) ?? []), g]);
  });
  const out = group();
  for (const [material, list] of byMat) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}
