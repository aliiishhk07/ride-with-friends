// Unpaved tracks that leave the highway and wind along the foot of the mountains.
import * as THREE from 'three';
import { roadCenterX } from '../sim/layout';
import type { Region } from './themes';

/** [distance from the road, position along the stretch]; negative distances are on the -X side. */
export const TRAILS: Partial<Record<Region, [number, number][][]>> = {
  ghati: [[[-18, -200], [-34, -150], [-43, -90], [-32, -20], [-44, 60], [-36, 130], [-42, 185], [-18, 232]]],
  manali: [[[-18, -330], [-36, -280], [-44, -210], [-40, -150], [-42, -100], [-18, -52]]],
  ladakh: [
    [[-18, -350], [-44, -300], [-78, -250], [-60, -170], [-88, -90], [-70, 0], [-92, 80], [-55, 160], [-70, 260], [-18, 340]],
    [[18, -20], [48, 30], [82, 60], [66, 130], [88, 190], [50, 230], [62, 310], [18, 360]],
  ],
};

export function trailPoints(region: Region) {
  return (TRAILS[region] ?? []).map((path) =>
    new THREE.CatmullRomCurve3(path.map(([off, z]) => new THREE.Vector3(roadCenterX(z) + off, 0, z))).getSpacedPoints(160));
}

export function buildTrails(scene: THREE.Object3D, region: Region, reserve: (x: number, z: number, r: number) => void) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const earth = new THREE.Color(0x9c7a55);
  for (const pts of trailPoints(region)) {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    pts.forEach((p, i) => {
      const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      [2.6, 1.3, 0, -1.3, -2.6].forEach((off, k) => {
        pos.push(p.x + t.z * off, 0.04, p.z - t.x * off);
        const shade = [0.9, 0.72, 1.05, 0.72, 0.9][k] + 0.12 * Math.sin(i * 2.7 + k * 1.9);
        col.push(earth.r * shade, earth.g * shade, earth.b * shade);
      });
      if (i) for (let k = 0; k < 4; k++) { const n = (i - 1) * 5 + k; idx.push(n, n + 1, n + 5, n + 1, n + 6, n + 5); }
      if (i % 2 === 0) reserve(p.x, p.z, 4.5);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, material));
  }
}
