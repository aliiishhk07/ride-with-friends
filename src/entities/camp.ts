import * as THREE from 'three';

/** A rider's tent and campfire. Only the local player's fire casts real light. */
export class Camp {
  private tent = new THREE.Group();
  private fire = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private light?: THREE.PointLight;

  constructor(scene: THREE.Scene, lit: boolean, colour = 0xd9531e) {
    const cloth = new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide });
    const dome = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.5, 4, 1, true).rotateY(Math.PI / 4), cloth);
    dome.position.y = 0.75;
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.55, 3, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x241208 }));
    door.position.set(0, 0.42, 0.95);
    door.rotation.x = -0.75;
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.8).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3b4a5a }));
    mat.position.y = 0.03;
    this.tent.add(dome, door, mat);
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a3a20 });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.8, 6).rotateZ(Math.PI / 2), wood);
      log.position.y = 0.09;
      log.rotation.y = (i * Math.PI) / 4;
      this.fire.add(log);
    }
    [0xff5a00, 0xff9a10, 0xffd860].forEach((c, i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.24 - i * 0.06, 0.7 - i * 0.12, 7),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false }));
      f.position.y = 0.42;
      this.flames.push(f);
      this.fire.add(f);
    });
    this.fire.position.set(0, 0, 2.6);
    this.tent.add(this.fire);
    this.tent.traverse((o) => (o.castShadow = o !== mat && !this.flames.includes(o as THREE.Mesh)));
    this.tent.visible = false;
    scene.add(this.tent);
    if (lit) {
      // Always present (at zero strength) so lighting a fire does not rebuild every shader.
      this.light = new THREE.PointLight(0xff8a30, 0, 18, 1.6);
      scene.add(this.light);
    }
  }

  update(at: { x: number; z: number; h: number } | null, burning: boolean) {
    this.tent.visible = !!at;
    this.fire.visible = burning;
    if (at) {
      this.tent.position.set(at.x, 0, at.z);
      this.tent.rotation.y = at.h;
    }
    const t = performance.now() / 1000;
    this.flames.forEach((f, i) => f.scale.set(1, 0.8 + 0.3 * Math.abs(Math.sin(t * (7 + i * 3) + i)), 1));
    if (this.light) {
      this.light.intensity = at && burning ? 14 + 3 * Math.sin(t * 11) : 0;
      if (at) this.light.position.set(at.x + Math.sin(at.h) * 2.6, 0.9, at.z + Math.cos(at.h) * 2.6);
    }
  }

  dispose() { this.tent.removeFromParent(); this.light?.removeFromParent(); }
}
