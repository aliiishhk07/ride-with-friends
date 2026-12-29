import * as THREE from 'three';
import { rng } from './textures';

/** Three rings of hills that travel with the camera: green, bare rock, then snow peaks. */
export function mountains() {
  const uniforms = { haze: { value: new THREE.Color() }, light: { value: 1 }, veil: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) } };
  const group = new THREE.Group();
  const r = rng(131);
  const lattice = Array.from({ length: 512 }, r);
  /** Value noise that wraps every `n` cells, so a ring joins up with itself. */
  const noise = (x: number, y: number, n: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t);
    const tx = s(x - ix), ty = s(y - iy);
    const at = (a: number, b: number) => lattice[(((a % n) + n) % n + b * 71) % 512];
    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
  };
  /** Ridged noise: folding the noise at its middle gives sharp crests and gullies. */
  const ridged = (u: number, v: number, base: number) => {
    let sum = 0, amp = 0.55, f = base;
    for (let o = 0; o < 5; o++) {
      const n = 1 - Math.abs(noise(u * f, v * (1 + o) * 2.2, f) * 2 - 1);
      sum += n * n * amp;
      amp *= 0.5; f *= 2;
    }
    return sum;
  };
  const ring = (radius: number, depth: number, height: number, base: number, haze: number, paint: (h: number, grain: number) => THREE.Color) => {
    const N = 420, M = 14, g = new THREE.PlaneGeometry(1, 1, N, M);
    const p = g.attributes.position, hs = new Float32Array(p.count);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i, u = i / N, v = j / M, a = u * Math.PI * 2;
      const rise = Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.5) * (v > 0.8 ? 1 - (v - 0.8) * 2 : 1);
      const big = 0.35 + 0.9 * noise(u * base, 9, base);
      const h = Math.max(0, ridged(u, v, base * 2) - 0.12) * rise * big;
      const rad = radius + v * depth;
      p.setXYZ(k, Math.cos(a) * rad, h * height - 6, Math.sin(a) * rad);
      hs[k] = h;
    }
    g.computeVertexNormals();
    const col = new Float32Array(p.count * 3), n = g.attributes.normal, sun = new THREE.Vector3(0.5, 0.7, -0.5).normalize(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(n, i);
      if (v.y < 0) v.negate();
      const grain = noise((i % (N + 1)) * 0.45, Math.floor(i / (N + 1)) * 1.7, 189);
      paint(hs[i] + (grain - 0.5) * 0.12, grain).multiplyScalar(0.45 + 0.75 * Math.max(0, v.dot(sun))).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, far: { value: haze } }, vertexColors: true, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vC; varying float vY;
        void main() { vC = color; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 haze, tint; uniform float light, veil, far; varying vec3 vC; varying float vY;
        void main() {
          float a = clamp(far + 0.45 * (1.0 - smoothstep(0.0, 40.0, vY)) + veil, 0.0, 1.0);
          gl_FragColor = vec4(mix(vC * tint * light, haze, a), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  const c = new THREE.Color();
  const blend = (a: number, b: number, t: number) => c.setHex(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));
  ring(360, 70, 46, 9, 0.2, (h, g) => blend(0x2f4a22, g > 0.55 ? 0x5d7a35 : 0x7a7a45, h * 1.6));
  ring(470, 90, 95, 7, 0.34, (h, g) => blend(0x5a4636, g > 0.5 ? 0x9a8166 : 0x6f6058, h * 1.4));
  ring(640, 130, 215, 6, 0.42, (h, g) => (h > 0.5 + (g - 0.5) * 0.25 ? blend(0xe8eef6, 0xffffff, h) : blend(0x3d4658, 0x6b7386, h * 1.8)));
  return { group, uniforms };
}
