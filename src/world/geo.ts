import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Non-indexed copy of a geometry, moved into place and given one vertex colour. */
export function shape(g: THREE.BufferGeometry, colour: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (rx || ry || rz) out.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  out.translate(x, y, z);
  const c = new THREE.Color(colour), n = out.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

/** Texture coordinates in metres, projected along each face's main direction, so bricks keep their size. */
export function metreUV(g: THREE.BufferGeometry, tile: number) {
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A straight tapered rod from a to b: trunks, branches, legs, horns. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides = 6) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, sides, 1, true);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(ra * 6)), uv.getY(i) * len * 0.7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** Static parts collected by material and 100 m stretch: few draw calls, and far stretches can be culled. */
export class Batch {
  private parts = new Map<string, { material: THREE.Material; list: THREE.BufferGeometry[]; shadow: boolean }>();
  add(material: THREE.Material, g: THREE.BufferGeometry, z: number, shadow = true) {
    const key = `${material.id}:${Math.floor(z / 100)}:${shadow}`;
    let entry = this.parts.get(key);
    if (!entry) this.parts.set(key, (entry = { material, list: [], shadow }));
    entry.list.push(g);
  }
  build(target: THREE.Object3D) {
    for (const { material, list, shadow } of this.parts.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      target.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
  }
}
