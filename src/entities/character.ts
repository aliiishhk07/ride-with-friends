import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { HUMAN } from './humanData';
import { human, lowHuman, skeleton } from './human';
import { group } from './parts';

const SHIRT = 0xd9561f, HELMET = 0xd9472b;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Things a rider can be seen doing while standing still. */
export const ACTIONS = ['thali', 'chai', 'water', 'puncture', 'sleep', 'sit'] as const;
export type Action = (typeof ACTIONS)[number];

/** About 1.73 m tall, origin at the feet. A skinned human, posed in code. */
export class Character {
  readonly root = group();
  private rig = skeleton();
  private helmet = group();
  /** Riding kit: backpack and reflective band, worn only on a two-wheeler. */
  private pack = group();
  private firstPerson = false;
  private phase = 0;
  private swing = 0;
  private breath = 0;
  private pelvisRest: THREE.Vector3;

  constructor(shirt = SHIRT) {
    const h = human();
    this.root.add(this.rig.bones[0]);
    this.root.updateMatrixWorld(true);
    const bind = new THREE.Skeleton(this.rig.bones);
    const shirtMat = new THREE.MeshStandardMaterial({ map: h.atlas, color: shirt, roughness: 0.85 });
    for (const [g, m] of [[h.body, h.bodyMat], [h.shirt, shirtMat], [h.eyes, h.eyeMat]] as const) {
      const mesh = new THREE.SkinnedMesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      mesh.bind(bind, new THREE.Matrix4());
    }
    this.pelvisRest = this.rig.bone('pelvis').position.clone();

    // Helmet rides on the head bone.
    const paint = new THREE.MeshPhysicalMaterial({ color: HELMET, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 });
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x0b0f14, roughness: 0.1, metalness: 0.6 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.138, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), paint);
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.139, 20, 12, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.45, Math.PI * 0.27), paint);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.141, 24, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.09), dark);
    for (const m of [shell, back, visor]) { m.scale.set(0.93, 1, 1.08); m.castShadow = true; this.helmet.add(m); }
    this.helmet.position.copy(v(0, 1.655, 0.012)).sub(this.rig.head('head'));
    this.helmet.visible = false;
    this.rig.bone('head').add(this.helmet);
    // Gloves, backpack and a reflective band.
    const leather = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.6 });
    for (const s of ['l', 'r']) {
      const hand = this.rig.bone('hand_' + s), x = s === 'l' ? 1 : -1;
      const out = this.rig.head('hand_' + s).sub(this.rig.head('lowerarm_' + s)).normalize();
      const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, 0.075, 4, 12), leather);
      glove.quaternion.setFromUnitVectors(v(0, 1, 0), out);
      glove.position.copy(out).multiplyScalar(0.065);
      glove.position.x += x * 0.004;
      glove.scale.set(1.05, 1, 0.8);
      hand.add(glove);
    }
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 0.12, 2, 2, 2), new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.9 }));
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.035, 0.122), new THREE.MeshStandardMaterial({ color: 0xc8cdd2, emissive: 0x3a3d40, roughness: 0.3 }));
    band.position.y = -0.06;
    this.pack.add(bag, band);
    this.pack.position.copy(v(0, 1.26, -0.165)).sub(this.rig.head('spine_03'));
    this.pack.visible = false;
    this.rig.bone('spine_03').add(this.pack);
    this.shownAt.copy(this.pelvisRest);
    this.standUp();
  }

  /** Hides the head so the first-person camera is not inside it. */
  setFirstPerson(on: boolean) {
    this.firstPerson = on;
    this.rig.bone('neck_01').scale.setScalar(on ? 0.001 : 1);
    if (on) this.helmet.visible = false;
  }

  /** Orientation of a bone relative to the root. */
  private turned(bone: THREE.Object3D) {
    const q = new THREE.Quaternion();
    for (let b: THREE.Object3D | null = bone; b && b !== this.root; b = b.parent) q.premultiply(b.quaternion);
    return q;
  }

  /** Points the bone so that its child lies in direction `dir` (in body axes). */
  private aim(name: string, child: string, dir: THREE.Vector3) {
    const bone = this.rig.bone(name);
    const rest = this.rig.head(child).sub(this.rig.head(name)).normalize();
    // Rotate from where the rest direction points now (carried by the parents) to the wanted one.
    const parent = this.turned(bone.parent!);
    const local = dir.clone().normalize().applyQuaternion(parent.invert());
    bone.quaternion.setFromUnitVectors(rest, local);
  }

  /** Where a bone's head is now, in root space. */
  private where(name: string) {
    this.root.updateWorldMatrix(true, true);
    return this.root.worldToLocal(this.rig.bone(name).getWorldPosition(new THREE.Vector3()));
  }

  /** Two-bone reach: bends `upper`/`lower` so `end` lands on the target, elbow or knee towards `bend`. */
  private reach(upper: string, lower: string, end: string, target: THREE.Vector3, bend: THREE.Vector3) {
    const a = this.rig.head(upper).distanceTo(this.rig.head(lower)), b = this.rig.head(lower).distanceTo(this.rig.head(end));
    const start = this.where(upper), to = target.clone().sub(start);
    const d = clamp(to.length(), Math.abs(a - b) + 0.01, a + b - 0.005);
    to.normalize();
    const cos = (a * a + d * d - b * b) / (2 * a * d);
    const side = bend.clone().addScaledVector(to, -bend.dot(to)).normalize();
    const joint = start.clone().addScaledVector(to, a * cos).addScaledVector(side, a * Math.sqrt(1 - cos * cos));
    this.aim(upper, lower, joint.clone().sub(start));
    this.aim(lower, end, start.clone().addScaledVector(to, d).sub(joint));
  }

  private tilt(name: string, x: number, y = 0, z = 0) {
    this.rig.bone(name).quaternion.setFromEuler(new THREE.Euler(x, y, z));
  }

  private props: Partial<Record<'plate' | 'cup' | 'bottle' | 'bag', THREE.Object3D>> = {};
  private time = 0;

  private prop(name: 'plate' | 'cup' | 'bottle' | 'bag') {
    let p = this.props[name];
    if (p) return p;
    const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const part = (g: THREE.BufferGeometry, color: number, y = 0, x = 0, z = 0) => {
      const m = new THREE.Mesh(g, mat(color));
      m.position.set(x, y, z);
      return m;
    };
    p = new THREE.Group();
    if (name === 'plate') p.add(part(new THREE.CylinderGeometry(0.2, 0.18, 0.025, 20), 0xc9ced4),
      part(new THREE.SphereGeometry(0.07, 10, 6), 0xf3f0e4, 0.02, -0.04), part(new THREE.CylinderGeometry(0.045, 0.035, 0.035, 10), 0xc8781e, 0.03, 0.08, 0.04),
      part(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 12), 0xd9a95a, 0.02, 0.02, -0.09));
    else if (name === 'cup') p.add(part(new THREE.CylinderGeometry(0.035, 0.027, 0.085, 12), 0xb5623a), part(new THREE.CylinderGeometry(0.031, 0.031, 0.004, 12), 0x8a5a2a, 0.042));
    else if (name === 'bottle') p.add(part(new THREE.CylinderGeometry(0.036, 0.036, 0.19, 12), 0x3a8fd0), part(new THREE.CylinderGeometry(0.017, 0.017, 0.035, 10), 0xffffff, 0.11));
    else p.add(part(new THREE.BoxGeometry(0.75, 0.07, 2), 0x2d5d8a, 0.035), part(new THREE.BoxGeometry(0.5, 0.11, 0.35), 0xe8e4da, 0.06, 0, -0.72));
    this.root.add(p);
    return (this.props[name] = p);
  }

  private hideProps() { for (const p of Object.values(this.props)) p.visible = false; }

  /** Eating, drinking, sitting, mending a tyre or lying down to sleep. Call every frame while it lasts. */
  pose(action: Action, dt: number) {
    this.helmet.visible = this.pack.visible = false;
    this.hideProps();
    this.time += dt;
    if (action === 'sleep') {   // the caller lays the whole body down; limbs stay relaxed
      this.animateOnFoot(0, dt);
      const bag = this.prop('bag');
      bag.visible = true;
      // In the body's own axes "behind" is -Z and the length runs along Y.
      bag.position.set(0, 0.9, -0.16);
      bag.rotation.set(Math.PI / 2, 0, 0);
      return;
    }
    const sitting = action === 'thali' || action === 'chai' || action === 'sit', crouch = action === 'puncture';
    const pelvis = this.rig.bone('pelvis');
    pelvis.position.copy(this.pelvisRest);
    if (sitting) pelvis.position.y = 0.2;
    if (crouch) pelvis.position.y = 0.5;
    this.tilt('pelvis', 0);
    this.tilt('spine_01', crouch ? 0.4 : sitting ? 0.08 : -0.03);
    this.tilt('spine_02', crouch ? 0.2 : 0);
    this.tilt('spine_03', 0);
    // A sip or a mouthful: up for part of every cycle.
    const cycle = (this.time % 1.6) / 1.6, lift = action === 'water' ? 1 : THREE.MathUtils.smoothstep(Math.sin(cycle * Math.PI * 2), -0.2, 0.7);
    this.tilt('neck_01', action === 'water' ? -0.35 : crouch ? -0.2 : action === 'sit' ? 0 : 0.18 - lift * 0.2);
    ['l', 'r'].forEach((s, k) => {
      const x = k === 0 ? 1 : -1;
      if (sitting) this.reach('thigh_' + s, 'calf_' + s, 'foot_' + s, v(-x * 0.1, 0.09, 0.3 + k * 0.06), v(x, 0.25, 0.25));
      else if (crouch) this.reach('thigh_' + s, 'calf_' + s, 'foot_' + s, v(x * 0.2, 0.1, k ? -0.2 : 0.18), v(x * 0.2, 0.2, 1));
      else this.reach('thigh_' + s, 'calf_' + s, 'foot_' + s, v(x * 0.12, 0.09, 0), v(0, 0, 1));
      this.tilt('foot_' + s, 0);
      this.rig.bone('foot_' + s).quaternion.copy(this.turned(this.rig.bone('calf_' + s)).invert());
      let hand = sitting ? v(x * 0.26, 0.34, 0.3) : v(x * 0.24, 0.85, 0.08);
      if (crouch) hand = v(x * 0.14, 0.42 + Math.sin(this.time * 9 + k * 2) * 0.07, 0.56);
      else if (action === 'sit') hand = v(x * 0.2, 0.36, 0.4);
      else if (k === 1) {   // the right hand carries food or drink
        const low = action === 'thali' ? v(-0.12, 0.32, 0.38) : v(-0.18, 0.5, 0.34);
        const mouth = action === 'water' ? v(-0.09, 1.5, 0.2) : v(-0.07, 0.72, 0.21);
        hand = action === 'water' ? mouth : low.lerp(mouth, lift);
      }
      this.reach('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, hand, v(x, -0.7, -0.3));
      this.tilt('hand_' + s, 0.1);
    });
    this.ease(dt);
    const grip = () => this.where('hand_r').add(v(0.02, 0.06, 0.05));
    if (action === 'thali') { const p = this.prop('plate'); p.visible = true; p.position.set(0.02, 0.22, 0.45); }
    if (action === 'chai') { const p = this.prop('cup'); p.visible = true; p.position.copy(grip()); p.rotation.x = -lift * 0.7; }
    if (action === 'water') { const p = this.prop('bottle'); p.visible = true; p.position.copy(grip()); p.rotation.x = -1.9; }
  }

  animateOnFoot(speed: number, dt: number) {
    this.hideProps();
    this.helmet.visible = this.pack.visible = false;
    const stride = speed > 2.5 ? 2.3 : 1.45;   // metres per full cycle, keeps feet from skating
    this.phase += (speed / stride) * Math.PI * 2 * dt;
    this.swing += (clamp(speed / 4.8, 0, 1) - this.swing) * damp(10, dt);
    const amp = speed > 0.05 ? 0.38 + this.swing * 0.5 : 0;
    const pelvis = this.rig.bone('pelvis');
    pelvis.position.copy(this.pelvisRest);
    pelvis.position.y += Math.abs(Math.cos(this.phase)) * amp * 0.04 - amp * 0.02;
    this.tilt('pelvis', 0, Math.sin(this.phase) * amp * 0.08);
    this.tilt('spine_01', this.swing * 0.12, -Math.sin(this.phase) * amp * 0.12);
    this.tilt('spine_03', this.swing * 0.08);
    this.tilt('neck_01', -this.swing * 0.12);
    ['l', 'r'].forEach((s, k) => {
      const x = k === 0 ? 1 : -1, p = this.phase + k * Math.PI;
      const hip = Math.sin(p) * amp, knee = Math.max(0, -Math.cos(p)) * amp * 1.5;
      // Negative rotation about X swings a hanging limb forwards.
      this.aim('thigh_' + s, 'calf_' + s, v(x * 0.02, -Math.cos(hip), -Math.sin(hip)));
      this.aim('calf_' + s, 'foot_' + s, v(x * 0.01, -Math.cos(hip + knee), -Math.sin(hip + knee)));
      this.tilt('foot_' + s, 0);
      const arm = Math.sin(this.phase + (1 - k) * Math.PI) * amp * 0.8, bent = -0.12 - this.swing * 1.2;
      this.aim('upperarm_' + s, 'lowerarm_' + s, v(x * 0.13, -Math.cos(arm), -Math.sin(arm)));
      this.aim('lowerarm_' + s, 'hand_' + s, v(x * 0.08, -Math.cos(arm + bent), -Math.sin(arm + bent)));
    });
    this.breath += dt;
    if (amp === 0) this.tilt('spine_02', Math.sin(this.breath * 1.8) * 0.012);
    this.ease(dt);
  }

  private shown = new Map<THREE.Bone, THREE.Quaternion>();
  private shownAt = new THREE.Vector3();

  /** Blends from what was on screen to the new pose, so changes never snap. */
  private ease(dt: number) {
    const k = dt >= 0.5 || !this.shown.size ? 1 : damp(16, dt);
    for (const b of this.rig.bones) {
      let q = this.shown.get(b);
      if (!q) this.shown.set(b, (q = b.quaternion.clone()));
      b.quaternion.copy(q.slerp(b.quaternion, k));
    }
    const pelvis = this.rig.bone('pelvis').position;
    pelvis.copy(this.shownAt.lerp(pelvis, k));
  }

  /** Seated at the wheel of the car. `steer` moves the hands round the wheel. */
  poseDriving(steer: number, dt = 1) {
    this.hideProps();
    this.helmet.visible = this.pack.visible = false;
    this.rig.bone('pelvis').position.set(-0.4, 0.67, -0.42);
    this.tilt('pelvis', -0.12);
    this.tilt('spine_01', 0.02);
    this.tilt('spine_02', 0);
    this.tilt('spine_03', 0);
    this.tilt('neck_01', 0.08);
    ['l', 'r'].forEach((s, k) => {
      const x = k === 0 ? 1 : -1, a = -steer * 4 + (k === 0 ? 0 : Math.PI);
      this.reach('thigh_' + s, 'calf_' + s, 'foot_' + s, v(-0.4 + x * 0.13, 0.45, 0.33), v(x * 0.2, 1, 0.3));
      this.rig.bone('foot_' + s).quaternion.copy(this.turned(this.rig.bone('calf_' + s)).invert());
      this.reach('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s,
        v(-0.4 + Math.cos(a) * 0.17, 0.96 + Math.sin(a) * 0.15, 0.27), v(x, -0.8, -0.2));
      this.tilt('hand_' + s, 0.15);
    });
    this.ease(dt);
  }

  /** Seated pose. footDown (0..1) puts the left foot on the ground when stopped. */
  poseRiding(footDown: number, dt = 1, sport = false) {
    this.hideProps();
    this.helmet.visible = !this.firstPerson;
    this.pack.visible = !this.firstPerson;
    this.rig.bone('pelvis').position.copy(this.pelvisRest).add(v(0, 0.89, -0.25).sub(v(0, this.pelvisRest.y, 0)));
    const tuck = sport ? 0.11 : 0;   // the sports bike asks for a lower crouch
    this.tilt('pelvis', 0.1 + tuck);
    this.tilt('spine_01', 0.16 + tuck);
    this.tilt('spine_02', 0.08 + tuck / 2);
    this.tilt('spine_03', 0.06);
    this.tilt('neck_01', -0.3 - tuck * 2);
    ['l', 'r'].forEach((s, k) => {
      const x = k === 0 ? 1 : -1, down = k === 0 ? footDown : 0;
      const foot = v(x * 0.2, 0.37, 0.14).lerp(v(x * 0.37, 0.09, -0.02), down);
      this.reach('thigh_' + s, 'calf_' + s, 'foot_' + s, foot, v(x * 0.35, 0.4, 1));
      this.tilt('foot_' + s, 0);
      // Feet stay level however the leg bends.
      this.rig.bone('foot_' + s).quaternion.copy(this.turned(this.rig.bone('calf_' + s)).invert());
      this.reach('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, v(x * 0.31, 1.045, 0.37), v(x, -0.6, -0.4));
      this.tilt('hand_' + s, 0.2);
    });
    this.ease(dt);
  }

  /** A frozen, low-polygon copy of the current pose, for riders in traffic. */
  frozen(shirt: number) {
    const mesh = new THREE.SkinnedMesh(lowHuman(shirt), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    this.root.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.rig.bones, this.rig.bones.map((_, i) => new THREE.Matrix4().makeTranslation(...(HUMAN.bones[i].head as [number, number, number])).invert())), new THREE.Matrix4());
    mesh.skeleton.update();
    const g = mesh.geometry, p = g.attributes.position, at = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      mesh.applyBoneTransform(i, at.fromBufferAttribute(p, i));
      p.setXYZ(i, at.x, at.y, at.z);
    }
    g.deleteAttribute('skinIndex');
    g.deleteAttribute('skinWeight');
    g.computeVertexNormals();
    return new THREE.Mesh(g, mesh.material);
  }

  standUp() {
    for (const b of this.rig.bones) b.quaternion.identity();
    this.rig.bone('pelvis').position.copy(this.pelvisRest);
    this.shown.clear();
    this.shownAt.copy(this.pelvisRest);
    this.animateOnFoot(0, 1);
  }
}
