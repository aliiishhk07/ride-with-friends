// Turns the packed CC0 MakeHuman data into three.js geometry and materials.
import * as THREE from 'three';
import { HUMAN, type Packed } from './humanData';

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

function geometry(p: Packed) {
  const g = new THREE.BufferGeometry();
  const pos = Float32Array.from(new Int16Array(bytes(p.pos)), (v) => v / 10000);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(p.nor)), 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bytes(p.si)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bytes(p.sw)), 4, true));
  if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(p.uv)), 2, true));
  if (p.col) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bytes(p.col)), 3, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(p.index)), 1));
  return g;
}

const texture = (url: string) => {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

let shared: ReturnType<typeof build> | undefined;
function build() {
  const atlas = texture(HUMAN.atlas);
  return {
    body: geometry(HUMAN.groups.body), shirt: geometry(HUMAN.groups.shirt), eyes: geometry(HUMAN.groups.eyes),
    atlas,
    bodyMat: new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.72 }),
    eyeMat: new THREE.MeshStandardMaterial({ map: texture(HUMAN.eyeMap), roughness: 0.2 }),
  };
}
export const human = () => (shared ??= build());

/** Vertex-coloured, low-polygon standing geometry for riders in traffic. `shirt` tints the shirt. */
export function lowHuman(shirt: number) {
  const p = HUMAN.groups.low, g = geometry(p);
  const tint = new Uint8Array(bytes(p.tint!)), col = g.attributes.color, c = new THREE.Color(shirt);
  const out = new Float32Array(col.count * 3), v = new THREE.Color();
  for (let i = 0; i < col.count; i++) {
    v.setRGB(col.getX(i), col.getY(i), col.getZ(i), THREE.SRGBColorSpace);
    if (tint[i]) v.multiply(c);
    v.toArray(out, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** A new skeleton in the rest pose. Bones have no rest rotation, so posing works in body axes. */
export function skeleton() {
  const bones = HUMAN.bones.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
  HUMAN.bones.forEach((b, i) => {
    const parent = HUMAN.bones[b.parent];
    bones[i].position.set(...(b.head as [number, number, number]));
    if (parent) {
      bones[i].position.sub(new THREE.Vector3(...(parent.head as [number, number, number])));
      bones[b.parent].add(bones[i]);
    }
  });
  const index = new Map(HUMAN.bones.map((b, i) => [b.name, i]));
  const bone = (name: string) => bones[index.get(name)!];
  const head = (name: string) => new THREE.Vector3(...(HUMAN.bones[index.get(name)!].head as [number, number, number]));
  return { bones, bone, head };
}
