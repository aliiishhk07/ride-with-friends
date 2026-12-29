import * as THREE from 'three';
import { WORLD_HALF_LENGTH, roadCenterX } from '../sim/layout';
import type { Theme } from './themes';
import { rocky } from './realism';
import { rng } from './textures';

/**
 * Hill ranges along both sides of the highway, inspired by the Aravallis on the Ahmedabad–Udaipur
 * road (NH48): low scrub hills over the plain in the south, rising into rocky green ridges northwards.
 * They stand beyond the drivable area, so they need no colliders.
 */
export function hills(scene: THREE.Object3D, leafCard: THREE.BufferGeometry, leaf: THREE.Material, theme: Theme, grain?: THREE.Texture, noiseMap?: THREE.Texture, first = true, last = true) {
  const { desert } = theme, shape = theme.hills;
  const r = rng(211);
  const lattice = Array.from({ length: 1024 }, r);
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t);
    const tx = s(x - ix), ty = s(y - iy);
    const at = (a: number, b: number) => lattice[(((a * 57 + b * 131) % 1024) + 1024) % 1024];
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  };
  const ridged = (x: number, y: number) => {
    let sum = 0, amp = 0.55, f = 1;
    for (let o = 0; o < 5; o++) {
      const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1);
      sum += n ** 1.35 * amp;
      amp *= 0.42; f *= 2.07;
    }
    return sum;
  };
  const WIDE = 200, H = WORLD_HALF_LENGTH;
  const nearOf = (side: number) => (side > 0 ? shape.right : shape.left);
  const height = (side: number, u: number, z: number) => {
    const north = THREE.MathUtils.smoothstep(z, -250, 300);
    const rise = Math.sin(Math.min(1, u * 2.4) * Math.PI / 2) * (u > 0.75 ? 1 - (u - 0.75) * 2.4 : 1);
    const mass = 0.45 + 1.1 * noise(z / 170 + side * 7, side * 3.3);
    // Ranges sink to a valley where one region hands over to the next.
    const seam = (first && z < 0) || (last && z > 0) ? 1 : THREE.MathUtils.smoothstep(H - Math.abs(z), 0, 120);
    return Math.max(0, ridged(z / 85 + side * 11, (u * WIDE) / 85) - 0.2) * rise * mass * (52 + 46 * north) * shape.tall * seam;
  };
  const [scrub, green, rock, dark] = shape.colors.map((c) => new THREE.Color(c));
  const white = new THREE.Color(0xeef3f8);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (grain && noiseMap) rocky(material, grain, noiseMap);
  const trees: THREE.Matrix4[] = [], d = new THREE.Object3D(), c = new THREE.Color();
  for (const side of [-1, 1]) {
    for (let z0 = first ? -H - 200 : -H; z0 < (last ? H + 200 : H); z0 += 200) {
      const nu = 44, nz = 58, g = new THREE.PlaneGeometry(1, 1, nu, nz);
      const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nu; i++) {
        const k = j * (nu + 1) + i, u = i / nu, z = z0 + (j / nz) * 200;
        const h = height(side, u, z);
        p.setXYZ(k, roadCenterX(z) + side * (nearOf(side) + u * WIDE), h - 0.6, z);
        const grain = noise(z / 9, u * 23 + side * 5), patch = noise(z / 46 + 9, u * 5);
        c.copy(scrub).lerp(green, THREE.MathUtils.smoothstep(patch + grain * 0.4, 0.5, 0.85));
        c.lerp(grain > 0.5 ? rock : dark, THREE.MathUtils.smoothstep(h + (grain - 0.5) * 30, 38, 66));
        c.lerp(white, THREE.MathUtils.smoothstep(h + (grain - 0.5) * 22, shape.snowline, shape.snowline + 16));
        c.multiplyScalar(0.8 + grain * 0.4).toArray(col, k * 3);
        if (h > 2 && h < 50 && u < 0.7 && r() < (desert ? 0.004 : theme.snow ? 0 : 0.055)) {
          const s = 0.55 + r() * 0.7;
          d.position.set(p.getX(k) + (r() - 0.5) * 5, h - 1.4, z + (r() - 0.5) * 5);
          d.rotation.y = r() * 3.1;
          d.scale.set(s, s, s);
          d.updateMatrix();
          trees.push(d.matrix.clone());
        }
      }
      // Mirroring the strip flips its triangles, so turn them back to face upwards.
      if (side < 0) {
        const index = g.index!;
        for (let t = 0; t < index.count; t += 3) { const a = index.getX(t + 1); index.setX(t + 1, index.getX(t + 2)); index.setX(t + 2, a); }
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, material);
      scene.add(mesh);
    }
  }
  const chunks = new Map<number, THREE.Matrix4[]>();
  for (const m of trees) {
    const k = Math.floor(m.elements[14] / 200) * 2 + (m.elements[12] > 0 ? 1 : 0);
    (chunks.get(k) ?? chunks.set(k, []).get(k)!).push(m);
  }
  for (const list of chunks.values()) {
    const mesh = new THREE.InstancedMesh(leafCard, leaf, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
  }
}
