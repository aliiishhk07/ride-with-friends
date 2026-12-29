import * as THREE from 'three';

/**
 * One full-screen pass after the scene: light shafts from the sun, filmic tone mapping,
 * colour grading and a soft vignette. Skipped completely on Low graphics.
 */
export class Post {
  private target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private scene = new THREE.Scene();
  private material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { map: { value: null as THREE.Texture | null }, sun: { value: new THREE.Vector2() }, rays: { value: 0 }, blur: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 sun; uniform float rays, blur; varying vec2 vUv;
      void main() {
        vec3 col = texture2D(map, vUv).rgb;
        // Motion blur at speed: streaks grow towards the edges, the road ahead stays sharp.
        vec2 off = vUv - vec2(0.5, 0.52);
        float amount = blur * smoothstep(0.12, 0.6, length(off));
        if (amount > 0.001) {
          for (int i = 1; i < 6; i++) col += texture2D(map, vUv - off * amount * float(i) * 0.012).rgb;
          col /= 6.0;
        }
        if (rays > 0.01) {
          vec2 step_ = (sun - vUv) / 28.0, p = vUv;
          vec3 sum = vec3(0.0); float w = 1.0;
          for (int i = 0; i < 28; i++) {
            p += step_;
            vec3 s = texture2D(map, clamp(p, 0.0, 1.0)).rgb;
            sum += max(s - 1.1, 0.0) * w;
            w *= 0.94;
          }
          col += min(sum * 0.045, vec3(0.5)) * rays;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        vec3 c = gl_FragColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 0.9);                                   // richer colour
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);                    // gentle contrast
        c *= mix(vec3(0.96, 0.99, 1.04), vec3(1.04, 1.0, 0.95), l);   // cool shadows, warm light
        vec2 q = vUv - 0.5;
        c *= 1.0 - 0.32 * dot(q, q);
        gl_FragColor.rgb = c;
        #include <colorspace_fragment>
      }`,
  });
  private v = new THREE.Vector3();

  constructor(private renderer: THREE.WebGLRenderer) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  resize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target.setSize(s.x, s.y);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sunDir: THREE.Vector3, glare: number, blur = 0) {
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.v.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
    const ahead = this.v.z < 1;
    const u = this.material.uniforms;
    u.map.value = this.target.texture;
    u.blur.value = blur;
    u.sun.value.set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5);
    u.rays.value = ahead ? glare * Math.max(0, 1 - Math.hypot(this.v.x, this.v.y) * 0.45) : 0;
    this.renderer.render(this.scene, this.camera);
  }
}
