import * as THREE from 'three';

/** A round lake: rippling normals, sky reflection by viewing angle and a sun glint. */
export function lakeWater(scene: THREE.Object3D, noise: THREE.Texture, x: number, z: number, radius: number) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, noise: { value: null } }]), fog: true,
    vertexShader: `varying vec3 vW; 
      #include <fog_pars_vertex>
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform sampler2D noise; varying vec3 vW;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vW.xz;
        float a = texture2D(noise, p / 23.0 + time * vec2(0.012, 0.007)).r, b = texture2D(noise, p / 9.0 - time * vec2(0.009, 0.016)).r;
        float c = texture2D(noise, p / 23.0 + time * vec2(0.012, 0.007) + vec2(0.03, 0.0)).r, d = texture2D(noise, p / 9.0 - time * vec2(0.009, 0.016) + vec2(0.0, 0.03)).r;
        vec3 n = normalize(vec3((a - c) * 2.2, 1.0, (b - d) * 1.6));
        vec3 eye = normalize(cameraPosition - vW);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, eye), 0.0), 4.0);
        vec3 col = mix(vec3(0.02, 0.12, 0.13), fogColor * vec3(0.85, 0.95, 1.05), fres);
        col += pow(max(dot(reflect(-eye, n), normalize(vec3(0.4, 0.55, -0.45))), 0.0), 90.0) * fogColor * 1.6;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  water.material.uniforms.noise.value = noise;
  water.position.set(x, 0.08, z);
  water.onBeforeRender = () => { water.material.uniforms.time.value = performance.now() / 1000; };
  scene.add(water);
}
