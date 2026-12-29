import * as THREE from 'three';
import { clamp, damp, wrapAngle } from './math';

/** Third-person follow camera. Drag to orbit, wheel to zoom. */
export class FollowCamera {
  yaw = 0;
  private pitch = 0.22;
  private zoom = 1;
  private idle = 10;
  private dragging = false;
  private distance = 4.5;
  private look = new THREE.Vector3();
  firstPerson = false;
  private eyePitch = 0.08;
  private lookOffset = 0;

  constructor(readonly camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    // Position differences are used because phones do not report movementX reliably.
    let id = -1, px = 0, py = 0;
    dom.addEventListener('pointerdown', (e) => {
      if (this.dragging) return;
      this.dragging = true; id = e.pointerId; px = e.clientX; py = e.clientY;
      dom.setPointerCapture(id);
    });
    const end = (e: PointerEvent) => { if (e.pointerId === id) this.dragging = false; };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== id) return;
      const dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY;
      this.yaw -= dx * 0.005;
      this.lookOffset = clamp(this.lookOffset - dx * 0.005, -2.2, 2.2);
      this.eyePitch = clamp(this.eyePitch + dy * 0.003, -0.6, 0.8);
      this.pitch = clamp(this.pitch + dy * 0.004, 0.05, 1.1);
      this.idle = 0;
    });
    dom.addEventListener('wheel', (e) => { this.zoom = clamp(this.zoom * (1 + Math.sign(e.deltaY) * 0.1), 0.6, 2); }, { passive: true });
  }

  snap(x: number, z: number, yaw: number) {
    this.yaw = yaw;
    this.look.set(x, 1.3, z);
  }

  toggle(heading: number) {
    this.firstPerson = !this.firstPerson;
    this.yaw = heading;
    this.lookOffset = 0;
    this.camera.fov = this.firstPerson ? 72 : 58;
    this.camera.updateProjectionMatrix();
  }

  /** View from the rider's or walker's eyes. Riding: looks along the bike and rolls with half its lean. */
  updateEyes(eye: THREE.Vector3, heading: number, lean: number, riding: boolean, dt: number, tip = 0) {
    this.idle += dt;
    if (this.idle > 1) this.lookOffset -= this.lookOffset * damp(4, dt);
    if (riding) this.yaw = heading + this.lookOffset;
    const pitch = this.eyePitch + (riding ? 0.18 + tip : 0);
    const flat = Math.cos(pitch);
    this.camera.position.copy(eye);
    this.camera.lookAt(eye.x + Math.sin(this.yaw) * flat, eye.y - Math.sin(pitch), eye.z + Math.cos(this.yaw) * flat);
    if (riding) this.camera.rotateZ(lean * 0.25);
  }

  update(x: number, z: number, heading: number, speed: number, riding: boolean, dt: number, extra = 0) {
    this.idle += dt;
    // Swing back behind the bike once it moves and the mouse has been left alone.
    if (riding && this.idle > 1 && Math.abs(speed) > 0.5) this.yaw += wrapAngle(heading - this.yaw) * damp(3.5, dt);
    const want = (riding ? 5 + extra + Math.abs(speed) * 0.06 : 4.2) * this.zoom;
    this.distance += (want - this.distance) * damp(5, dt);
    this.look.lerp(new THREE.Vector3(x, riding ? 1.2 : 1.35, z), damp(14, dt));
    const flat = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(this.look.x - Math.sin(this.yaw) * flat,
      this.look.y + Math.sin(this.pitch) * this.distance, this.look.z - Math.cos(this.yaw) * flat);
    this.camera.lookAt(this.look);
  }
}
