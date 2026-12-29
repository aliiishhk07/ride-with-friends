// Surface and roadside detail: weathering, rock grain, contact shade, barriers and highway signs.
import * as THREE from 'three';
import type { Circle } from '../sim/collision';
import { ROAD_HALF_WIDTH, roadCenterX, roadHeading } from '../sim/layout';
import { canvas, canvasTexture } from './textures';

/** Adds world-space detail to a Lambert material: `body` may change diffuseColor using vW (world position). */
function worldShade(m: THREE.Material, key: string, maps: Record<string, THREE.Texture>, body: string) {
  m.onBeforeCompile = (s) => {
    for (const [name, t] of Object.entries(maps)) s.uniforms[name] = { value: t };
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = `varying vec3 vW;\n${Object.keys(maps).map((n) => `uniform sampler2D ${n};`).join('\n')}\n` +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
  };
  m.customProgramCacheKey = () => key;
}

/** Rain streaks, damp patches and splashed earth near the ground, so walls do not look freshly moulded. */
export const weather = (m: THREE.Material, noise: THREE.Texture) => worldShade(m, 'weathered', { uN: noise }, `
  float along = vW.x + vW.z;
  float blotch = texture2D(uN, vec2(along, vW.y) / 7.0).r;
  float streak = texture2D(uN, vec2(along / 1.6, vW.y / 22.0)).r;
  diffuseColor.rgb *= 0.8 + 0.34 * blotch;
  diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.52, 0.75, streak);
  float foot = 1.0 - smoothstep(0.05, 1.3, vW.y + (blotch - 0.5) * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.14, 0.09), foot * 0.55);`);

/** Photo grain on three planes plus tilted rock strata for the hills. */
export const rocky = (m: THREE.Material, grain: THREE.Texture, noise: THREE.Texture) => worldShade(m, 'rocky', { uRock: grain, uN: noise }, `
  float a = dot(texture2D(uRock, vW.zy / 13.0).rgb, vec3(0.333));
  float b = dot(texture2D(uRock, vW.xy / 13.0).rgb, vec3(0.333));
  float c = dot(texture2D(uRock, vW.xz / 17.0).rgb, vec3(0.333));
  float wide = texture2D(uN, vW.xz / 71.0 + vW.y / 53.0).r;
  float bands = texture2D(uN, vec2((vW.x + vW.z) / 260.0, vW.y / 9.0 + wide * 0.6)).r;
  diffuseColor.rgb *= clamp(((a + b + c) / 3.0) * 3.4, 0.45, 1.5) * (0.72 + 0.56 * bands);
  diffuseColor.rgb *= 0.75 + 0.5 * smoothstep(0.3, 0.7, wide);`);

/** Soft dark patches under things: a cheap stand-in for ambient occlusion. */
export function contactShade(scene: THREE.Object3D, spots: { x: number; z: number; r: number }[]) {
  const [c, g] = canvas(64, 64);
  const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(0,0,0,0.55)'); fade.addColorStop(0.6, 'rgba(0,0,0,0.26)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }),
    spots.length);
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, 0.014, s.z);
    d.scale.setScalar(s.r);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

/** Steel W-beam barrier on the outer edge of open stretches. */
export function barriers(scene: THREE.Object3D, obstacles: Circle[]) {
  const STRETCHES: [number, number][] = [[-396, -325], [175, 214], [300, 396]];
  const steel = new THREE.MeshStandardMaterial({ color: 0xaeb4b8, metalness: 0.75, roughness: 0.42, side: THREE.DoubleSide });
  const paintRed = new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.6 });
  const posts: THREE.Matrix4[] = [], reflectors: THREE.Matrix4[] = [], d = new THREE.Object3D();
  // The beam's side view: two ridges.
  const profile = [[0, 0.5], [0.07, 0.57], [0, 0.64], [0.07, 0.71], [0, 0.78]];
  for (const side of [-1, 1]) for (const [from, to] of STRETCHES) {
    const pos: number[] = [], idx: number[] = [], n = Math.ceil((to - from) / 2);
    for (let i = 0; i <= n; i++) {
      const z = from + ((to - from) * i) / n, h = roadHeading(z), off = ROAD_HALF_WIDTH + 0.7;
      const x = roadCenterX(z) + Math.cos(h) * side * off, pz = z - Math.sin(h) * side * off;
      for (const [out, y] of profile) pos.push(x - Math.cos(h) * side * out, y, pz + Math.sin(h) * side * out);
      if (i < n) for (let k = 0; k < 4; k++) { const a = i * 5 + k; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
      obstacles.push({ x, z: pz, r: 0.3 });
      d.position.set(x + Math.cos(h) * side * 0.08, 0.4, pz - Math.sin(h) * side * 0.08);
      d.rotation.y = h;
      d.updateMatrix();
      posts.push(d.matrix.clone());
      if (i % 3 === 0) { d.position.set(x - Math.cos(h) * side * 0.09, 0.64, pz + Math.sin(h) * side * 0.09); d.updateMatrix(); reflectors.push(d.matrix.clone()); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const beam = new THREE.Mesh(g, steel);
    beam.castShadow = beam.receiveShadow = true;
    scene.add(beam);
  }
  for (const [geo, mat, list] of [[new THREE.BoxGeometry(0.07, 0.8, 0.12), steel, posts], [new THREE.BoxGeometry(0.03, 0.09, 0.09), paintRed, reflectors]] as const) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

/** A green national-highway board: place names with distances. */
function board(rows: [string, string, string][]) {
  const [c, g] = canvas(1024, 384);
  g.fillStyle = '#0a5c36'; g.fillRect(0, 0, 1024, 384);
  g.strokeStyle = '#eef3ee'; g.lineWidth = 10; g.strokeRect(14, 14, 996, 356);
  g.fillStyle = '#f4d21f'; g.fillRect(34, 34, 190, 70);
  g.fillStyle = '#111'; g.font = 'bold 48px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NH 48', 129, 71);
  g.fillStyle = '#fff';
  rows.forEach(([local, english, km], i) => {
    const y = 158 + i * 82;
    g.textAlign = 'left'; g.font = 'bold 54px sans-serif';
    g.fillText(local, 50, y); g.fillText(english, 400, y);
    g.textAlign = 'right'; g.fillText(km, 974, y);
  });
  return new THREE.MeshStandardMaterial({ map: canvasTexture(c), roughness: 0.55 });
}

/** Overhead sign gantries spanning the highway. */
export function gantries(scene: THREE.Object3D, obstacles: Circle[], desert: boolean) {
  const steel = new THREE.MeshStandardMaterial({ color: 0x8b9297, metalness: 0.7, roughness: 0.5 });
  const south = board(desert ? [['अजमेर', 'Ajmer', '134'], ['जयपुर', 'Jaipur', '12']] : [['અમદાવાદ', 'Ahmedabad', '42'], ['राजकोट', 'Rajkot', '198']]);
  const north = board(desert ? [['दिल्ली', 'Delhi', '268'], ['आमेर', 'Amer', '11']] : [['ઉદયપુર', 'Udaipur', '216'], ['શામળાજી', 'Shamlaji', '74']]);
  const back = new THREE.MeshStandardMaterial({ color: 0x6d7377, roughness: 0.7 });
  const beam = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
    m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true;
    g.add(m);
  };
  for (const z of [-215, 275]) {
    const g = new THREE.Group(), W = ROAD_HALF_WIDTH + 1.3;
    g.position.set(roadCenterX(z), 0, z);
    g.rotation.y = roadHeading(z);
    for (const side of [-1, 1]) {
      beam(g, 0.45, 8, 0.45, side * W, 4, 0);
      obstacles.push({ x: g.position.x + Math.cos(g.rotation.y) * side * W, z: z - Math.sin(g.rotation.y) * side * W, r: 0.45 });
    }
    for (const y of [6.6, 7.8]) beam(g, W * 2, 0.14, 0.14, 0, y, 0);
    for (let i = 0; i < 24; i++) beam(g, 0.07, 1.95, 0.07, -W + (i + 0.5) * (W / 12), 7.2, 0, i % 2 ? 0.9 : -0.9);
    // Each side of the road reads the board that faces its own traffic.
    for (const [x, face, mat] of [[9, Math.PI, north], [-9, 0, south]] as const) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(9, 3.3, 0.08), [back, back, back, back, mat, back]);
      plate.position.set(x, 7.2, face ? -0.3 : 0.3); plate.rotation.y = face; plate.castShadow = true;
      g.add(plate);
    }
    scene.add(g);
  }
}
