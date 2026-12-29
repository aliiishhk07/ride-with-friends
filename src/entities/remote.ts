import * as THREE from 'three';
import { clamp, wrapAngle } from '../core/math';
import type { PlayerInfo, PlayerState } from '../net/protocol';
import { newBike } from '../sim/bike';
import { PAINTS, type VehicleKind } from '../sim/garage';
import { Camp } from './camp';
import { Character, type Action } from './character';
import { makeRide, seatDriver, type Ride } from './ride';

const COLOURS = [0x1f6f8b, 0x2e8b57, 0xb8860b, 0x7d3c98, 0xc0392b, 0x34495e];
const DELAY = 0.12;   // seconds drawn in the past, so there is usually a newer sample to blend towards

function nameTag(name: string) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10,16,24,.7)'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, 128, 34, 240);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  s.scale.set(1.6, 0.4, 1);
  return s;
}

/** Another player: their own character and motorcycle, smoothed between server updates. */
export class Remote {
  private character: Character;
  private motorcycle!: Ride;
  private built = '';
  private tag: THREE.Sprite;
  private samples: { at: number; s: PlayerState }[] = [];
  private seated = false;
  private clock = 0;
  private camp: Camp;

  readonly name: string;

  constructor(private scene: THREE.Scene, info: PlayerInfo) {
    this.name = info.name;
    const colour = COLOURS[info.slot % COLOURS.length];
    this.character = new Character(colour);
    this.tag = nameTag(info.name);
    this.camp = new Camp(scene, false, colour);
    scene.add(this.character.root, this.tag);
    this.build('bike', 0);
    this.setVisible(false);
  }

  private build(kind: VehicleKind, colour: number) {
    const key = `${kind}${colour}`;
    if (key === this.built) return;
    this.built = key;
    if (this.motorcycle) {
      this.scene.add(this.character.root);
      this.character.standUp();
      this.seated = false;
      this.motorcycle.root.removeFromParent();
    }
    this.motorcycle = makeRide(kind, PAINTS[colour], false);
    this.scene.add(this.motorcycle.root);
  }

  private setVisible(v: boolean) { this.character.root.visible = this.motorcycle.root.visible = this.tag.visible = v; }

  push(s: PlayerState) {
    this.samples.push({ at: this.clock, s });
    if (this.samples.length > 12) this.samples.shift();
  }

  get latest() { return this.samples[this.samples.length - 1]?.s; }

  render(dt: number, dark: number) {
    this.clock += dt;
    const list = this.samples;
    if (!list.length) return;
    const when = this.clock - DELAY;
    let i = list.length - 1;
    while (i > 0 && list[i - 1].at > when) i--;
    const b = list[i], a = list[Math.max(0, i - 1)];
    const k = b.at > a.at ? clamp((when - a.at) / (b.at - a.at), 0, 1) : 1;
    const jump = Math.hypot(b.s.bx - a.s.bx, b.s.bz - a.s.bz) > 10;
    const mix = (p: number, q: number) => (jump ? q : p + (q - p) * k);
    const turn = (p: number, q: number) => p + wrapAngle(q - p) * k;
    const s = b.s, riding = s.mode === 'riding';
    this.build(s.k, s.c);
    const bike = { ...newBike(mix(a.s.bx, s.bx), mix(a.s.bz, s.bz), turn(a.s.bh, s.bh)), speed: s.v, lean: mix(a.s.lean, s.lean), steer: mix(a.s.steer, s.steer) };
    this.motorcycle.sync(bike, s.mode !== 'walking', s.brake, dt, dark);
    this.motorcycle.root.rotation.z = s.down ? 1.35 : 0;
    this.camp.update(s.camp, s.fire);
    this.setVisible(true);

    if (riding !== this.seated) {
      this.seated = riding;
      if (riding) {
        this.motorcycle.lean.add(this.character.root);
        this.character.root.position.set(0, 0, 0);
        this.character.root.rotation.set(0, 0, 0);
      } else {
        this.scene.add(this.character.root);
        this.character.standUp();
      }
    }
    const x = riding ? bike.x : mix(a.s.x, s.x), z = riding ? bike.z : mix(a.s.z, s.z);
    if (riding) seatDriver(this.character, s.k, s.v, s.steer, dt);
    else if (s.act) {
      this.character.root.position.set(x, s.act === 'sleep' ? 0.22 : 0, z);
      this.character.root.rotation.set(s.act === 'sleep' ? -Math.PI / 2 : 0, s.h, 0, 'YXZ');
      this.character.pose(s.act as Action, dt);
    } else {
      this.character.root.position.set(x, 0, z);
      this.character.root.rotation.set(0, turn(a.s.h, s.h), 0, 'XYZ');
      this.character.animateOnFoot(s.mode === 'walking' ? s.ws : 1, dt);
    }
    this.tag.position.set(x, riding ? 2.2 : 2.15, z);
  }

  dispose() {
    this.camp.dispose();
    this.character.root.removeFromParent();
    this.motorcycle.root.removeFromParent();
    this.tag.removeFromParent();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
  }
}
