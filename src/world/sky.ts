import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import hdri from '@pmndrs/assets/hdri/park.exr';
import { mountains } from './mountains';
import { darkness } from '../sim/time';
import type { Weather } from '../sim/weather';

// hour, sky, sun colour, sun strength, ambient strength
const KEYS: [number, number, number, number, number][] = [
  [0, 0x14203e, 0x9bb4e6, 0.8, 0.9],
  [5, 0x24305a, 0x9bb4e6, 0.8, 0.9],
  [6.5, 0xf2b48a, 0xffb070, 1.4, 0.9],
  [9, 0xbccbd6, 0xffdfae, 3.3, 0.85],
  [13, 0xaec6dc, 0xfff0d8, 3.6, 0.95],
  [17, 0xd3ccc4, 0xffbf72, 3.0, 0.8],
  [18.7, 0xe8875a, 0xff8a4a, 1.2, 0.8],
  [20, 0x1d294c, 0x9bb4e6, 0.8, 0.9],
  [24, 0x14203e, 0x9bb4e6, 0.8, 0.9],
];

export class Sky {
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xcfe6ff, 0x8a7444, 1.3);
  private color = new THREE.Color();
  private stars: THREE.Points;
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private hills = mountains();
  /** Where the sun or moon stands, for the glow in the sky and the light shafts. */
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  /** 0 when the sun is hidden by night, cloud or fog. */
  glare = 0;
  /** Desert horizons are bare sandstone, with no snow peaks behind them. */
  /** Share of the normal viewing distance: mountain valleys are hazier. */
  haze = 1;

  setDesert(on: boolean) {
    this.hills.group.children[2].visible = !on;
    this.hills.uniforms.tint.value.setRGB(on ? 2.1 : 1, on ? 1.25 : 1, on ? 0.75 : 1);
  }

  private grey = new THREE.Color();
  private rain: THREE.LineSegments;
  private drops = new Float32Array(900 * 6);

  constructor(private scene: THREE.Scene, noise: THREE.Texture) {
    new EXRLoader().load(hdri, (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = t;
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        horizon: { value: new THREE.Color() }, zenith: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
        sunDir: { value: this.sunDir }, noise: { value: noise }, cloud: { value: 0 }, time: { value: 0 }, glare: { value: 1 }, light: { value: 1 },
      },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 horizon, zenith, sunColor, sunDir; uniform sampler2D noise;
        uniform float cloud, time, glare, light; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.0);
          vec3 col = mix(horizon, zenith, pow(up, 0.55));
          float s = max(dot(d, sunDir), 0.0);
          col += sunColor * glare * (pow(s, 8.0) * 0.18 + pow(s, 90.0) * 0.35 + smoothstep(0.99945, 0.99975, s) * 6.0);
          if (d.y > 0.0) {
            vec2 p = d.xz / (d.y + 0.16) * 0.19 + time * 0.0018;
            float n = texture2D(noise, p).r * 0.66 + texture2D(noise, p * 3.1 + 0.3).r * 0.24 + texture2D(noise, p * 9.0).g * 0.1;
            float cover = mix(0.56, 0.2, cloud);
            float a = smoothstep(cover, cover + 0.2, n) * smoothstep(0.02, 0.16, d.y);
            vec3 body = mix(horizon * 1.05 + 0.2 * light, horizon * 0.62, smoothstep(cover + 0.05, cover + 0.34, n));
            body += sunColor * pow(s, 6.0) * 0.45 * glare;
            col = mix(col, body, a * 0.94);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome, this.hills.group);
    let s = 17;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      const x = (r() - 0.5) * 36, y = r() * 14, z = (r() - 0.5) * 36;
      this.drops.set([x, y, z, x + 0.05, y - 0.55, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.drops, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaac4dd, transparent: true, opacity: 0 }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);
    scene.background = this.color;
    scene.fog = new THREE.Fog(0xffffff, 35, 470);
    scene.fog.color = this.color;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -38; c.right = c.top = 38; c.far = 150;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    const pts: number[] = [];
    let seed = 9;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 350; i++) {
      const a = rand() * Math.PI * 2, e = 0.12 + rand() * 1.4;
      pts.push(Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true }));
    scene.add(this.sun, this.sun.target, this.hemi, this.stars);
  }

  update(hour: number, focusX: number, focusZ: number, w: Weather, eye: THREE.Vector3, dt: number) {
    const i = Math.max(1, KEYS.findIndex((k) => k[0] > hour));
    const a = KEYS[i - 1], b = KEYS[i], t = (hour - a[0]) / (b[0] - a[0]);
    this.color.setHex(a[1]).lerp(new THREE.Color(b[1]), t);
    this.sun.color.setHex(a[2]).lerp(new THREE.Color(b[2]), t);
    this.sun.intensity = a[3] + (b[3] - a[3]) * t;
    this.hemi.intensity = a[4] + (b[4] - a[4]) * t;

    // Overcast greys the sky and weakens the sun; rain and fog shorten visibility.
    const light = 1 - darkness(hour) * 0.82;
    this.color.lerp(this.grey.setHex(0x9aa3ab).multiplyScalar(light), Math.max(w.cloud * 0.8, w.fog));
    this.sun.intensity *= 1 - 0.65 * w.cloud;
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 90 - 82 * w.fog - 55 * w.rain * (1 - w.fog);
    fog.far = (470 - 400 * w.fog - 270 * w.rain * (1 - w.fog)) * this.haze;

    this.rain.visible = w.rain > 0.02;
    (this.rain.material as THREE.LineBasicMaterial).opacity = 0.6 * w.rain;
    if (this.rain.visible) {
      for (let i = 1; i < this.drops.length; i += 6) {
        this.drops[i] -= 16 * dt;
        this.drops[i + 3] -= 16 * dt;
        if (this.drops[i] < 0) { this.drops[i] += 14; this.drops[i + 3] += 14; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.position.set(eye.x, 0, eye.z);
    }

    // Sun by day (east to west), moon by night, both kept above the horizon.
    const day = hour >= 6 && hour < 19;
    const p = day ? (hour - 6) / 13 : ((hour - 19 + 24) % 24) / 11;
    this.sunDir.set(Math.cos(p * Math.PI), Math.max(0.16, Math.sin(p * Math.PI) * 0.85), -0.45).normalize();
    // Move the shadow box in whole texels so shadow edges do not crawl.
    const texel = 76 / 2048, sx = Math.round(focusX / texel) * texel, sz = Math.round(focusZ / texel) * texel;
    this.sun.position.set(sx, 0, sz).addScaledVector(this.sunDir, 70);
    this.sun.target.position.set(sx, 0, sz);

    const clear = (1 - w.cloud) * (1 - w.fog);
    this.glare = day ? clear : clear * 0.25;
    const u = this.dome.material.uniforms;
    u.horizon.value.copy(this.color);
    u.zenith.value.copy(this.color).multiply(this.grey.setRGB(0.3, 0.52, 0.92));
    u.zenith.value.lerp(this.color, Math.max(w.cloud * 0.9, w.fog));
    u.sunColor.value.copy(this.sun.color);
    u.cloud.value = w.cloud;
    u.glare.value = this.glare;
    u.light.value = light;
    u.time.value += dt;
    this.dome.position.copy(eye);
    this.hills.group.position.set(eye.x, 0, eye.z);
    this.hills.uniforms.haze.value.copy(this.color);
    this.hills.uniforms.light.value = light * (1 - 0.3 * w.cloud);
    this.hills.uniforms.veil.value = Math.max(w.fog, w.rain * 0.55);
    this.scene.environmentIntensity = 0.75 * light * (1 - 0.4 * w.cloud);

    const dk = darkness(hour) * (1 - w.cloud);
    this.stars.position.set(focusX, 0, focusZ);
    (this.stars.material as THREE.PointsMaterial).opacity = dk;
    this.stars.visible = dk > 0.05;
  }

  get skyColor() { return '#' + (this.scene.background as THREE.Color).getHexString(); }
}
