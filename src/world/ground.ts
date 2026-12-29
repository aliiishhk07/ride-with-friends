import * as THREE from 'three';
import { LANES, LANE_WIDTH, MEDIAN_HALF, ROAD_HALF_WIDTH, SHIFT, WORLD_HALF_LENGTH, roadCenterX, roadHeading } from '../sim/layout';
import { GARAGE_Z, PUMP_Z } from '../sim/stations';
import { asphalt, canvas, canvasTexture, type photos } from './textures';

/** A flat strip following the road. UVs are in metres: across from the road centre, and along. */
export function ribbonGeometry(offset: number, width: number, y: number, z0: number, z1: number, step = 2) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  const n = Math.ceil((z1 - z0) / step);
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n, h = roadHeading(z);
    const nx = Math.cos(h), nz = -Math.sin(h);
    for (const side of [-0.5, 0.5]) {
      const o = offset + side * width;
      pos.push(roadCenterX(z) + nx * o, y, z + nz * o);
      uv.push(o, z);
      nor.push(0, 1, 0);
    }
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function buildGround(scene: THREE.Object3D, tex: ReturnType<typeof photos>, noise: THREE.Texture, soil: readonly number[] = [1.3, 1.13, 0.86], grassAmount = 0.92, first = true, last = true) {
  const z0 = -WORLD_HALF_LENGTH, z1 = WORLD_HALF_LENGTH;
  const wet = { value: 0 };
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // ---------- Earth: dry soil, patches of grass and a bare verge, blended in world space ----------
  const earth = new THREE.MeshLambertMaterial({ map: tex.soil });
  earth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: { value: noise }, uGrass: { value: tex.grass }, uDirt: { value: tex.dirt }, uWet: wet,
      uSoil: { value: new THREE.Vector3(...(soil as [number, number, number])) }, uGreen: { value: grassAmount } });
    s.vertexShader = 'varying vec2 vGround;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = `varying vec2 vGround;
      uniform sampler2D uNoise, uGrass, uDirt; uniform float uWet, uGreen; uniform vec3 uSoil;\n` + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 p = vGround;
      float big = texture2D(uNoise, p / 190.0).r;
      float mid = texture2D(uNoise, p / 41.0 + 0.37).r;
      vec3 soil = texture2D(map, p / 6.0).rgb * uSoil;
      soil = mix(vec3(dot(soil, vec3(0.33))), soil, 0.72);
      soil *= 0.55 + 1.6 * texture2D(map, vec2(p.y, -p.x) / 47.0).g;
      vec3 grass = texture2D(uGrass, p / 8.0).rgb * vec3(1.25, 1.35, 1.0);
      float patch_ = smoothstep(0.42, 0.62, big + (mid - 0.5) * 0.9);
      vec3 ground = mix(soil, grass, patch_ * uGreen);
      float across = abs(p.x - 14.0 * sin(p.y / 75.0));
      float verge = 1.0 - smoothstep(18.0, 23.0, across + (mid - 0.5) * 9.0);
      ground = mix(ground, texture2D(uDirt, p / 5.0).rgb * vec3(0.6, 0.57, 0.5), verge);
      ground *= 0.72 + 0.56 * texture2D(uNoise, p / 67.0 + 0.11).r;
      float lumps = texture2D(uNoise, p / 13.0).r - texture2D(uNoise, p / 13.0 + vec2(0.035, 0.02)).r;
      ground *= 1.0 + clamp(lumps * 2.4, -0.22, 0.22) * (1.0 - verge * 0.6);
      float grit = texture2D(uNoise, p / 2.7).g;
      ground *= 1.0 - 0.22 * smoothstep(0.66, 0.8, grit) + 0.2 * smoothstep(0.3, 0.16, grit);
      diffuseColor.rgb *= ground * (1.0 - 0.35 * uWet);`);
  };
  const back = first ? 400 : 0, front = last ? 400 : 0;
  add(new THREE.PlaneGeometry(1100, z1 - z0 + back + front).rotateX(-Math.PI / 2).translate(0, 0, (front - back) / 2), earth);

  // ---------- Road: one strip whose paint, tyre tracks and patches are drawn by the shader ----------
  const tar = asphalt();
  const road = (marks: boolean) => {
    const m = new THREE.MeshStandardMaterial({ map: tar, bumpMap: tar, bumpScale: 1.6, roughness: 0.82, metalness: 0, color: 0xe6dccb, envMapIntensity: 0.22, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.defines = { LANE: LANE_WIDTH.toFixed(2), MEDIAN: MEDIAN_HALF.toFixed(2), EDGE: (MEDIAN_HALF + LANES * LANE_WIDTH).toFixed(2), ...(marks ? { MARKS: '' } : {}) };
    m.customProgramCacheKey = () => `road${marks}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNoise: { value: noise }, uWet: wet });
      s.vertexShader = 'varying vec2 vRoad;\n' + s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvRoad = uv;');
      s.fragmentShader = `varying vec2 vRoad; uniform sampler2D uNoise; uniform float uWet;
        float stripe(float d, float w, float aa) { return clamp((w * 0.5 - abs(d)) / aa + 0.5, 0.0, 1.0); }\n` +
        s.fragmentShader.replace('#include <map_fragment>', `
        vec2 p = vRoad;
        vec3 col = texture2D(map, p / 4.0).rgb;
        float broad = texture2D(uNoise, p * vec2(0.031, 0.0041)).r;
        float fine = texture2D(uNoise, p * 0.043).r;
        col *= 0.78 + 0.5 * broad;
        col *= 1.0 - 0.2 * smoothstep(0.62, 0.64, texture2D(uNoise, p * vec2(0.021, 0.0093) + 0.5).r);
        // Fine cracks follow the middle contour of two noise layers, only in tired stretches.
        float w1 = texture2D(uNoise, p * 0.11 + 0.2).r, w2 = texture2D(uNoise, p * 0.29).g;
        float crack = 1.0 - smoothstep(0.0, 0.011, abs(w1 + (w2 - 0.5) * 0.35 - 0.5));
        float tired = smoothstep(0.45, 0.6, texture2D(uNoise, p * vec2(0.013, 0.0057) + 0.31).r);
        col *= 1.0 - 0.55 * crack * tired;
        // Newer tar patches with hard edges.
        vec2 cell = floor(p / vec2(3.5, 6.0));
        float pick = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5);
        vec2 in_ = fract(p / vec2(3.5, 6.0));
        float patchBox = step(0.95, pick) * step(0.12, in_.x) * step(in_.x, 0.86) * step(0.18, in_.y) * step(in_.y, 0.7);
        col = mix(col, col * 0.55, patchBox);
        #ifdef MARKS
          float ax = abs(p.x), aa = max(fwidth(p.x), 0.001);
          float lane = fract((ax - MEDIAN) / LANE);
          float inLanes = step(MEDIAN, ax) * step(ax, EDGE);
          float track = exp(-pow((lane - 0.26) * 9.0, 2.0)) + exp(-pow((lane - 0.74) * 9.0, 2.0));
          col *= 1.0 - inLanes * (0.17 * track + 0.1 * exp(-pow((lane - 0.5) * 12.0, 2.0)) * fine);
          // Dust blown in over the paved shoulder.
          float dust = smoothstep(EDGE + 0.2, EDGE + 2.0, ax + (fine - 0.5) * 2.2);
          col = mix(col, vec3(0.23, 0.17, 0.11), dust * 0.8);
          float wear = 0.45 + 0.55 * smoothstep(0.22, 0.55, texture2D(uNoise, p * 0.19).g + (broad - 0.5) * 0.6);
          col = mix(col, vec3(0.72, 0.45, 0.03), stripe(ax - MEDIAN, 0.18, aa) * wear);
          float white = stripe(ax - EDGE, 0.18, aa);
          float dy = max(fwidth(p.y), 0.001);
          float dash = stripe(mod(p.y, 9.0) - 1.75, 3.5, dy);
          float nearest = floor((ax - MEDIAN) / LANE + 0.5);
          if (nearest > 0.5 && nearest < 3.5) white += stripe(ax - MEDIAN - nearest * LANE, 0.15, aa) * dash;
          col = mix(col, vec3(0.68, 0.67, 0.62), white * wear);
        #endif
        diffuseColor.rgb *= col * (1.0 - 0.45 * uWet);`)
        .replace('#include <opaque_fragment>', `
        #ifdef USE_FOG
          float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
          float pool = 0.35 + 0.65 * smoothstep(0.42, 0.6, texture2D(uNoise, vRoad * 0.027).r);
          outgoingLight = mix(outgoingLight, fogColor * fogColor, uWet * pool * (0.12 + 0.8 * fres));
        #endif
        #include <opaque_fragment>`);
    };
    return m;
  };
  const from = first ? z0 - 140 : z0, to = last ? z1 + 140 : z1;
  add(ribbonGeometry(0, ROAD_HALF_WIDTH * 2, 0.02, from, to), road(true));
  const yard = road(false);
  for (const z of [PUMP_Z, GARAGE_Z]) add(ribbonGeometry(8.75 + SHIFT, 10.5, 0.016, z - 9, z + 9), yard);

  // ---------- Central strip with painted kerb stones ----------
  const median = new THREE.MeshLambertMaterial({ map: tex.grass, color: 0xc4d69a, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const strip = ribbonGeometry(0, MEDIAN_HALF * 2 - 0.5, 0.03, from, to);
  scaleUV(strip, 1 / 3, 1 / 3);
  add(strip, median);
  const [kc, kg] = canvas(16, 64);
  kg.fillStyle = '#d8a514'; kg.fillRect(0, 0, 16, 32);
  kg.fillStyle = '#1d1c1a'; kg.fillRect(0, 32, 16, 32);
  kg.fillStyle = 'rgba(160,130,90,0.3)';
  for (let i = 0; i < 40; i++) kg.fillRect((i * 7) % 16, (i * 23) % 64, 2, 3);
  const kerb = new THREE.MeshLambertMaterial({ map: canvasTexture(kc, true), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const side of [-1, 1]) {
    const g = ribbonGeometry(side * (MEDIAN_HALF - 0.18), 0.16, 0.06, from, to);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, i % 2, uv.getY(i) / 1.2);
    add(g, kerb);
  }

  // ---------- Ploughed fields ----------
  const [fc, fg] = canvas(64, 64);
  for (let x = 0; x < 64; x++) {
    const v = Math.sin((x / 64) * Math.PI * 2);
    fg.fillStyle = `rgb(${118 + v * 11},${90 + v * 9},${66 + v * 7})`;
    fg.fillRect(x, 0, 1, 64);
  }
  for (let i = 0; i < 500; i++) {
    fg.fillStyle = i % 2 ? 'rgba(60,40,20,0.3)' : 'rgba(190,160,110,0.25)';
    fg.fillRect((i * 37) % 64, (i * 53) % 61, 2, 2);
  }
  const furrow = canvasTexture(fc, true);
  const field = new THREE.MeshLambertMaterial({ map: furrow, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const fieldAt = (z0: number, side: number) => {
    const g = ribbonGeometry(side * (12 + SHIFT + 9.75), 21.5, 0.012, z0 - 1, z0 + 45);
    scaleUV(g, 1 / 1.3, 1 / 3);
    add(g, field);
  };
  return { fieldAt, setWet: (w: number) => { wet.value = w; } };
}

function scaleUV(g: THREE.BufferGeometry, u: number, v: number) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}
