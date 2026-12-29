// Regenerates ../humanData.ts from the CC0 MakeHuman/MPFB base mesh (see CREDITS-entities.md).
// usage: node build-human.mjs <mpfb2 checkout> <makehuman checkout> <node_modules with meshoptimizer, jpeg-js, pngjs>
// Nothing here ships in the game; only the generated data file does.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const [mpfb, mh, modules] = process.argv.slice(2);
const require = createRequire(path.resolve(modules) + '/x.js');
const { MeshoptSimplifier } = require('meshoptimizer');
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');
await MeshoptSimplifier.ready;
const data = path.join(mpfb, 'src/mpfb/data');

// ---- base mesh and body shape ----
const V = [], VT = [], faces = {};
let grp = '';
for (const l of fs.readFileSync(path.join(data, '3dobjs/base.obj'), 'utf8').split('\n')) {
  const p = l.trim().split(/\s+/);
  if (p[0] === 'v') V.push([+p[1], +p[2], +p[3]]);
  else if (p[0] === 'vt') VT.push([+p[1], +p[2]]);
  else if (p[0] === 'g') grp = p[1];
  else if (p[0] === 'f') (faces[grp] ??= []).push(p.slice(1).map((s) => s.split('/').map((n) => +n - 1)));
}
function target(name, w) {
  const text = zlib.gunzipSync(fs.readFileSync(path.join(data, 'targets/macrodetails', name + '.target.gz'))).toString();
  for (const l of text.split('\n')) {
    const p = l.trim().split(/\s+/);
    if (p.length === 4 && p[0][0] !== '#') for (let k = 0; k < 3; k++) V[+p[0]][k] += +p[k + 1] * w;
  }
}
// A South Asian man is not a MakeHuman preset; this mix of the three reads closest.
target('caucasian-male-young', 0.6); target('asian-male-young', 0.2); target('african-male-young', 0.2);
target('universal-male-young-averagemuscle-averageweight', 1);

const bodyIds = new Set(faces.body.flatMap((f) => f.map((c) => c[0])));
let minY = Infinity, maxY = -Infinity;
for (const i of bodyIds) { minY = Math.min(minY, V[i][1]); maxY = Math.max(maxY, V[i][1]); }
const SCALE = 1.73 / (maxY - minY);
const P = V.map((v) => [v[0] * SCALE, (v[1] - minY) * SCALE, v[2] * SCALE]);

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => add(a, b, -1);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (ids) => ids.reduce((s, i) => add(s, P[i]), [0, 0, 0]).map((v) => v / ids.length);
const groupCentre = (g) => mean([...new Set(faces[g].flatMap((f) => f.map((c) => c[0])))]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- skeleton and weights ----
const rig = JSON.parse(fs.readFileSync(path.join(data, 'rigs/standard/rig.game_engine.json')));
const wj = JSON.parse(fs.readFileSync(path.join(data, 'rigs/standard/weights.game_engine.json'))).weights;
const names = ['Root'];
for (let k = 0; k < names.length; k++) for (const n in rig) if (rig[n].parent === names[k]) names.push(n);
const bones = names.map((n) => ({ n, p: names.indexOf(rig[n].parent), h: rig[n].head.cube_name ? groupCentre(rig[n].head.cube_name) : [0, 0, 0] }));
const W = V.map(() => []);
for (const n in wj) for (const [i, w] of wj[n]) if (w > 0.001) W[i].push([names.indexOf(n), w]);
const bone = (n) => names.indexOf(n);
const headBone = bone('head');

// ---- body as triangles of welded vertices ----
const verts = [], index = new Map();
function vert(vi, ti) {
  const key = vi + '/' + ti;
  let id = index.get(key);
  if (id === undefined) { id = verts.length; verts.push({ vi, p: [...P[vi]], uv: [...VT[ti]], w: W[vi] }); index.set(key, id); }
  return id;
}
let tris = [];
for (const f of faces.body) for (let k = 2; k < f.length; k++) tris.push([vert(...f[0]), vert(...f[k - 1]), vert(...f[k])]);

function normals(list, pos) {
  const n = new Map();
  for (const t of list) {
    const [a, b, c] = t.map((i) => pos(i));
    const fn = cross(sub(b, a), sub(c, a));
    for (const i of t) { const key = verts[i].vi ?? 'n' + i; n.set(key, add(n.get(key) ?? [0, 0, 0], fn)); }
  }
  for (const t of list) for (const i of t) verts[i].n = norm(n.get(verts[i].vi ?? 'n' + i));
}
normals(tris, (i) => verts[i].p);
const skinPos = new Map([...bodyIds].map((i) => [i, P[i]]));

// Landmarks.
const eyeL = groupCentre('helper-l-eye'), eyeY = eyeL[1], eyeX = Math.abs(eyeL[0]), eyeZ = eyeL[2];
const mouthY = (groupCentre('helper-upper-teeth')[1] + groupCentre('helper-lower-teeth')[1]) / 2;
const neckY = bones[bone('neck_01')].h[1];
const headZ = bones[headBone].h[1] && eyeZ - 0.085;
const armBones = new Set(names.map((n, i) => (/upperarm|lowerarm|hand|index|middle|ring|pinky|thumb/.test(n) ? i : -1)).filter((i) => i >= 0));
const arm = {};
for (const s of ['l', 'r']) arm[s] = { a: bones[bone('upperarm_' + s)].h, b: bones[bone('lowerarm_' + s)].h };
const WAIST = 0.955, BELT = 0.995, ANKLE = 0.085;
for (const v of verts) {
  v.arm = v.w.reduce((s, [b, w]) => s + (armBones.has(b) ? w : 0), 0);
  const { a, b } = arm[v.p[0] > 0 ? 'l' : 'r'];
  v.armT = v.arm > 0.35 ? dot(sub(v.p, a), sub(b, a)) / dot(sub(b, a), sub(b, a)) : -1;
  v.headW = v.w.reduce((s, [bn, w]) => s + (bn === headBone ? w : 0), 0);
}

// Cuts triangles along field = 0, so every clothing edge is a clean line.
function cut(field) {
  const made = new Map(), out = [];
  const mid = (i, j, fi, fj) => {
    const key = i < j ? i + ':' + j : j + ':' + i;
    let id = made.get(key);
    if (id !== undefined) return id;
    const t = fi / (fi - fj), a = verts[i], b = verts[j], lerp = (x, y) => x + (y - x) * t;
    const w = new Map();
    for (const [bn, x] of a.w) w.set(bn, (w.get(bn) ?? 0) + x * (1 - t));
    for (const [bn, x] of b.w) w.set(bn, (w.get(bn) ?? 0) + x * t);
    const v = { vi: `c${Math.min(a.seam ?? i, b.seam ?? j)}`, p: a.p.map((x, k) => lerp(x, b.p[k])), n: norm(a.n.map((x, k) => lerp(x, b.n[k]))),
      uv: a.uv.map((x, k) => lerp(x, b.uv[k])), w: [...w], arm: lerp(a.arm, b.arm), armT: lerp(a.armT, b.armT), headW: lerp(a.headW, b.headW) };
    // Same 3D edge on both sides of a UV seam must weld to one point.
    v.vi = 'c' + [a.vi, b.vi].sort().join('|');
    id = verts.push(v) - 1;
    made.set(key, id);
    return id;
  };
  const f = (i) => { const x = field(verts[i]); return Math.abs(x) < 1e-5 ? 1e-5 : x; };
  for (const t of tris) {
    const s = t.map(f), pos = s.filter((x) => x > 0).length;
    if (pos === 0 || pos === 3) { out.push(t); continue; }
    const k = s.findIndex((x) => (x > 0) === (pos === 1));
    const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], [fa, fb, fc] = [s[k], s[(k + 1) % 3], s[(k + 2) % 3]];
    const ab = mid(a, b, fa, fb), ac = mid(a, c, fa, fc);
    out.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  tris = out;
}
const neckline = (v) => v.p[1] - (neckY - 0.012 - 0.05 * smooth(-0.01, 0.07, v.p[2]) * (1 - smooth(0.0, 0.06, Math.abs(v.p[0]))) - 0.012 * smooth(-0.02, 0.05, v.p[2]));
const SLEEVE = 0.78;
// Hair line, as a height that depends on the direction around the head.
const hairline = (v) => {
  const a = Math.abs(Math.atan2(v.p[0], v.p[2] - headZ));   // 0 = front, pi = back
  const keys = [[0, 0.07], [0.55, 0.068], [0.95, 0.04], [1.25, 0.012], [1.55, 0.03], [1.95, 0.02], [2.35, -0.05], [3.15, -0.062]];
  let k = 1;
  while (k < keys.length - 1 && keys[k][0] < a) k++;
  const [a0, y0] = keys[k - 1], [a1, y1] = keys[k];
  return v.p[1] - eyeY - (y0 + (y1 - y0) * Math.min(1, Math.max(0, (a - a0) / (a1 - a0))));
};
cut((v) => v.p[1] - WAIST);
cut(neckline);
cut((v) => (v.armT < 0 ? -1 : v.armT - SLEEVE));
cut((v) => v.p[1] - ANKLE);
cut((v) => (v.headW > 0.4 ? hairline(v) : -1));

function region(t) {
  const c = { p: [0, 0, 0], arm: 0, armT: 0, headW: 0 };
  for (const i of t) { const v = verts[i]; c.p = add(c.p, v.p, 1 / 3); c.arm += v.arm / 3; c.armT += v.armT / 3; c.headW += v.headW / 3; }
  if (c.arm > 0.5) return c.armT < SLEEVE ? 'shirt' : 'skin';
  if (c.headW > 0.4) return hairline(c) > 0 ? 'hair' : 'head';
  if (c.p[1] < ANKLE) return 'foot';
  if (c.p[1] < WAIST) return 'jeans';
  return neckline(c) < 0 ? 'shirt' : 'head';
}
const parts = {};
for (const t of tris) (parts[region(t)] ??= []).push(t);

// ---- turn skin into clothes: relax anatomy, then push outwards ----
const keyOf = (i) => String(verts[i].vi);
function relax(list, iterations, amount) {
  const near = new Map(), pos = new Map(), edge = new Map();
  for (const t of list) for (let k = 0; k < 3; k++) {
    const a = keyOf(t[k]), b = keyOf(t[(k + 1) % 3]);
    pos.set(a, verts[t[k]].p);
    if (!near.has(a)) near.set(a, new Set());
    if (!near.has(b)) near.set(b, new Set());
    near.get(a).add(b); near.get(b).add(a);
    const e = a < b ? a + ' ' + b : b + ' ' + a;
    edge.set(e, (edge.get(e) ?? 0) + 1);
  }
  const fixed = new Set();
  for (const [e, n] of edge) if (n === 1) e.split(' ').forEach((k) => fixed.add(k));
  for (let it = 0; it < iterations; it++) {
    const next = new Map();
    for (const [k, p] of pos) {
      if (fixed.has(k)) continue;
      let s = [0, 0, 0];
      for (const o of near.get(k)) s = add(s, pos.get(o));
      next.set(k, add(p, sub(s.map((x) => x / near.get(k).size), p), amount));
    }
    for (const [k, p] of next) pos.set(k, p);
  }
  for (const t of list) for (const i of t) verts[i].p = [...pos.get(keyOf(i))];
}
const before = new Map(tris.flat().map((i) => [i, verts[i].p]));
relax(parts.shirt, 14, 0.55);
relax(parts.jeans, 10, 0.5);
const allNow = Object.values(parts).flat();
normals(allNow, (i) => verts[i].p);
const offset = {
  shirt: (v) => {
    // Hangs straight and loose: fuller at the waist and stomach than a second skin.
    const torso = v.arm < 0.5 ? 1 : 0;
    return 0.013 + torso * (0.012 * (1 - smooth(1.02, 1.3, v.p[1]))) + 0.002 * Math.sin(v.p[1] * 90 + v.p[0] * 40) * (1 - smooth(1.05, 1.2, v.p[1]));
  },
  jeans: (v) => 0.009 + 0.008 * (1 - smooth(0.15, 0.5, v.p[1])) + 0.002 * Math.sin(v.p[1] * 110) * (1 - smooth(0.12, 0.28, v.p[1])),
  hair: (v) => 0.004 + 0.012 * smooth(eyeY + 0.05, eyeY + 0.11, v.p[1]) + 0.003 * Math.sin(v.p[0] * 310) * Math.sin(v.p[2] * 270),
};
const final = {}, walls = {};
for (const r in parts) {
  if (r === 'foot') continue;
  final[r] = parts[r];
  if (!offset[r]) continue;
  const moved = new Map();
  for (const t of parts[r]) for (const i of t) if (!moved.has(i)) moved.set(i, add(verts[i].p, verts[i].n, offset[r](verts[i])));
  const edge = new Map();
  for (const t of parts[r]) for (let k = 0; k < 3; k++) {
    const a = t[k], b = t[(k + 1) % 3], e = [keyOf(a), keyOf(b)].sort().join(' ');
    edge.set(e, edge.has(e) ? null : [a, b]);
  }
  // Hem walls close the gap between a garment's edge and the body underneath.
  walls[r] = [];
  const inner = new Map();
  const under = (i) => { if (!inner.has(i)) inner.set(i, verts.push({ ...verts[i], vi: 'u' + keyOf(i), p: add(verts[i].p, verts[i].n, -0.002) }) - 1); return inner.get(i); };
  for (const e of edge.values()) if (e) walls[r].push([e[1], e[0], under(e[0])], [e[1], under(e[0]), under(e[1])]);
  for (const [i, p] of moved) verts[i].p = p;
}
normals(Object.values(final).flat(), (i) => verts[i].p);

// ---- simplify ----
function simplify(list, keep, error = 0.01) {
  const flat = new Uint32Array(list.flat());
  const pos = new Float32Array(verts.length * 3), attr = new Float32Array(verts.length * 5);
  for (const i of flat) { pos.set(verts[i].p, i * 3); attr.set([...verts[i].n, ...verts[i].uv], i * 5); }
  const [out] = MeshoptSimplifier.simplifyWithAttributes(flat, pos, 3, attr, 5, [0.01, 0.01, 0.01, 0.4, 0.4], null,
    Math.floor((flat.length * keep) / 3) * 3, error, ['LockBorder']);
  const t = [];
  for (let k = 0; k < out.length; k += 3) t.push([out[k], out[k + 1], out[k + 2]]);
  return t;
}
const keep = { skin: 0.85, head: 1, shirt: 0.95, jeans: 0.85, hair: 1 };
const lod0 = {};
for (const r in final) lod0[r] = simplify(final[r], keep[r]).concat(walls[r] ?? []);

// ---- shoes: a lofted leather shoe fitted around each foot ----
function shoes(rings, sides, list) {
  for (const s of ['l', 'r']) {
    const sign = s === 'l' ? 1 : -1;
    const foot = [...bodyIds].filter((i) => P[i][1] < ANKLE && P[i][0] * sign > 0);
    const xs = foot.map((i) => P[i][0]), zs = foot.map((i) => P[i][2]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, z0 = Math.min(...zs) - 0.012, z1 = Math.max(...zs) + 0.014;
    const half = (Math.max(...xs) - Math.min(...xs)) / 2 + 0.006;
    const fb = bone('foot_' + s), bb = bone('ball_' + s), grid = [];
    const made = (p, col, u) => verts.push({ vi: undefined, p, uv: [0.998, 0.998], col,
      w: [[fb, 1 - smooth(0.62, 0.8, u)], [bb, smooth(0.62, 0.8, u)]].filter((x) => x[1] > 0.001) }) - 1;
    for (let k = 0; k <= rings; k++) {
      const u = k / rings, z = z0 + (z1 - z0) * u;
      const width = half * Math.sqrt(Math.max(0.05, 1 - Math.abs(2 * u - 0.96) ** 3.2)) * (u < 0.45 ? 0.88 : 1);
      const top = u < 0.38 ? 0.118 : 0.118 - 0.062 * smooth(0.38, 0.95, u) - (u > 0.95 ? 0.012 : 0);
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const x = cx + width * Math.sign(c) * Math.abs(c) ** 0.7;
        const y = sn >= 0 ? 0.03 + (top - 0.03) * sn ** 0.8 : 0.03 - 0.03 * (-sn) ** 0.35;
        ring.push(made([x, y, z], y < 0.022 ? [0.12, 0.09, 0.07] : [0.17, 0.075, 0.035], u));
      }
      grid.push(ring);
    }
    for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) {
      const a = grid[k][j], b = grid[k][(j + 1) % sides], c = grid[k + 1][(j + 1) % sides], d = grid[k + 1][j];
      list.push([a, b, c], [a, c, d]);
    }
    for (const [ring, u, flip] of [[grid[0], 0, true], [grid[rings], 1, false]]) {
      const m = made(ring.reduce((t, i) => add(t, verts[i].p, 1 / sides), [0, 0, 0]), verts[ring[2]].col, u);
      for (let j = 0; j < sides; j++) list.push(flip ? [m, ring[(j + 1) % sides], ring[j]] : [m, ring[j], ring[(j + 1) % sides]]);
    }
  }
  normals(list, (i) => verts[i].p);
  return list;
}
lod0.shoes = shoes(12, 14, []);

// ---- texture atlas, painted per texel from the 3D position ----
const SIZE = 1024, img = Buffer.alloc(SIZE * SIZE * 4), done = new Uint8Array(SIZE * SIZE);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(p, f) {
  const x = p[0] * f, y = p[1] * f, z = p[2] * f, ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const t = [x - ix, y - iy, z - iz].map((v) => v * v * (3 - 2 * v));
  let s = 0;
  for (let k = 0; k < 8; k++) s += hash(ix + (k & 1), iy + ((k >> 1) & 1), iz + (k >> 2)) * (k & 1 ? t[0] : 1 - t[0]) * (k & 2 ? t[1] : 1 - t[1]) * (k & 4 ? t[2] : 1 - t[2]);
  return s;
}
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const SKIN = [164, 111, 80], DARK = [38, 27, 22];
function skin(p, head) {
  let c = SKIN.map((v) => v * (0.93 + 0.1 * noise(p, 45) + 0.06 * noise(p, 420)));
  if (!head) return c;
  const [x, y, z] = p, ax = Math.abs(x), front = smooth(eyeZ - 0.035, eyeZ - 0.005, z);
  const blush = Math.exp(-(((ax - 0.045) ** 2 + (y - eyeY + 0.035) ** 2) / 0.0006)) + Math.exp(-((x * x + (y - eyeY + 0.038) ** 2) / 0.0002));
  c = mix(c, [170, 92, 72], 0.3 * blush * front);
  // shadow round the eye sockets and a lash line
  const eye = ((ax - eyeX) / 0.019) ** 2 + ((y - eyeY) / 0.0115) ** 2;
  c = mix(c, [105, 66, 52], 0.5 * (1 - smooth(1, 2.6, eye)) * front);
  c = mix(c, DARK, 0.75 * (1 - smooth(0.12, 0.45, Math.abs(Math.sqrt(eye) - 0.98))) * smooth(-0.004, 0.002, y - eyeY) * front);
  // eyebrows
  const bx = (ax - eyeX - 0.003) / 0.027, brow = y - eyeY - 0.0235 + 0.006 * bx * bx;
  if (Math.abs(bx) < 1) c = mix(c, DARK, front * (1 - smooth(0.0025, 0.0055, Math.abs(brow))) * (1 - smooth(0.7, 1, Math.abs(bx))) * (0.7 + 0.3 * noise(p, 900)));
  // short beard along the jaw, moustache, lips
  const jaw = smooth(eyeZ - 0.085, eyeZ - 0.05, z) * (1 - smooth(mouthY + 0.0, mouthY + 0.03, y - 0.45 * Math.max(0, ax - 0.03))) * smooth(mouthY - 0.085, mouthY - 0.06, y);
  c = mix(c, DARK, jaw * (0.5 + 0.35 * noise(p, 1100)));
  const must = (1 - smooth(0.55, 1, (ax / 0.033) ** 2)) * (1 - smooth(0.003, 0.0075, Math.abs(y - mouthY - 0.0125 + 2.5 * x * x))) * front;
  c = mix(c, DARK, must * (0.75 + 0.2 * noise(p, 1200)));
  const lip = (x / 0.026) ** 2 + ((y - mouthY + 0.001) / 0.0095) ** 2;
  c = mix(c, [132, 68, 62], (1 - smooth(0.7, 1.15, lip)) * front);
  c = mix(c, [70, 32, 30], (1 - smooth(0.0008, 0.0022, Math.abs(y - mouthY))) * (1 - smooth(0.6, 1, (x / 0.025) ** 2)) * front);
  return c;
}
function paint(r, p) {
  const [x, y, z] = p;
  if (r === 'skin') return skin(p, false);
  if (r === 'head') return skin(p, y > neckY);
  if (r === 'hair') return mix([22, 16, 13], [62, 46, 36], noise([x * 3, y * 0.5, z * 3], 260) * 0.8);
  if (r === 'shirt') {
    // Grey, so that each player's colour can tint it.
    let v = 225 + 22 * noise(p, 500) + 14 * noise(p, 14) - 14;
    const front = z > 0.02 && Math.abs(x) < 0.2;
    if (front && Math.abs(x) < 0.017) { v += 14; if (Math.abs(Math.abs(x) - 0.017) < 0.003) v -= 70; if ((x * x + ((((y % 0.085) + 0.085) % 0.085) - 0.04) ** 2) < 0.000045) v = 80; }
    if (front && x > 0.045 && x < 0.125 && y > 1.24 && y < 1.34 && (Math.abs(y - 1.33) < 0.004 || Math.abs(y - 1.242) < 0.003 || Math.abs(x - 0.047) < 0.003 || Math.abs(x - 0.123) < 0.003)) v -= 60;
    if (y < WAIST + 0.014) v -= 40;
    return [v, v, v];
  }
  // jeans and belt
  if (y > WAIST - 0.045) return Math.abs(x) < 0.028 && z > 0.05 ? [178, 160, 110] : [52, 34, 22].map((v) => v * (0.85 + 0.3 * noise(p, 300)));
  let c = [46, 64, 96].map((v) => v * (0.82 + 0.25 * noise(p, 600) + 0.14 * noise(p, 22)));
  const thighFade = Math.exp(-((y - 0.68) ** 2) / 0.02) * smooth(0.0, 0.08, z);
  c = mix(c, [112, 132, 160], 0.35 * thighFade + 0.25 * Math.exp(-((y - 0.5) ** 2) / 0.002) * smooth(0, 0.05, z));
  if (Math.abs(x) < 0.006 && y > 0.82 && z > 0) c = mix(c, [150, 120, 70], 0.6);
  if (y < ANKLE + 0.022) c = c.map((v) => v * 0.7);
  return c;
}
function put(x, y, c) {
  const o = (y * SIZE + x) * 4;
  img[o] = Math.min(255, c[0]); img[o + 1] = Math.min(255, c[1]); img[o + 2] = Math.min(255, c[2]); img[o + 3] = 255;
  done[y * SIZE + x] = 1;
}
// Paint from the unsimplified triangles for the finest positions.
for (const r in final) for (const t of final[r]) {
  const q = t.map((i) => [verts[i].uv[0] * SIZE, (1 - verts[i].uv[1]) * SIZE]);
  const den = (q[1][1] - q[2][1]) * (q[0][0] - q[2][0]) + (q[2][0] - q[1][0]) * (q[0][1] - q[2][1]);
  if (Math.abs(den) < 1e-9) continue;
  const lo = [0, 1].map((k) => Math.max(0, Math.floor(Math.min(...q.map((p) => p[k])) - 1)));
  const hi = [0, 1].map((k) => Math.min(SIZE - 1, Math.ceil(Math.max(...q.map((p) => p[k])) + 1)));
  for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
    const a = ((q[1][1] - q[2][1]) * (x + 0.5 - q[2][0]) + (q[2][0] - q[1][0]) * (y + 0.5 - q[2][1])) / den;
    const b = ((q[2][1] - q[0][1]) * (x + 0.5 - q[2][0]) + (q[0][0] - q[2][0]) * (y + 0.5 - q[2][1])) / den;
    const c = 1 - a - b;
    if (a < -0.02 || b < -0.02 || c < -0.02) continue;
    // Original positions (before clothing offsets) keep painted lines straight.
    const p = [0, 1, 2].map((k) => a * verts[t[0]].p[k] + b * verts[t[1]].p[k] + c * verts[t[2]].p[k]);
    put(x, y, paint(r, p));
  }
}
for (let it = 0; it < 6; it++) {   // grow islands so mipmaps do not bleed black
  const fill = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!done[y * SIZE + x]) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const u = x + dx, v = y + dy;
      if (u >= 0 && v >= 0 && u < SIZE && v < SIZE && done[v * SIZE + u]) { const o = (v * SIZE + u) * 4; fill.push([x, y, [img[o], img[o + 1], img[o + 2]]]); break; }
    }
  }
  fill.forEach((f) => put(...f));
}
for (let y = 0; y < 6; y++) for (let x = SIZE - 6; x < SIZE; x++) put(x, y, [255, 255, 255]);   // white patch for vertex-coloured parts

// ---- eyes ----
const eyes = [];
const eyeVert = new Map();
for (const g of ['helper-l-eye', 'helper-r-eye']) for (const f of faces[g]) {
  const ids = f.map(([vi, ti]) => {
    const key = vi + '/' + ti;
    if (!eyeVert.has(key)) eyeVert.set(key, verts.push({ vi: 'e' + vi, p: P[vi], uv: VT[ti], w: [[headBone, 1]] }) - 1);
    return eyeVert.get(key);
  });
  for (let k = 2; k < ids.length; k++) eyes.push([ids[0], ids[k - 1], ids[k]]);
}
normals(eyes, (i) => verts[i].p);
lod0.eyes = eyes;
const png = PNG.sync.read(fs.readFileSync(path.join(mh, 'makehuman/data/eyes/materials/brown_eye.png')));
const E = 256, eyeImg = Buffer.alloc(E * E * 4), step = png.width / E;
for (let y = 0; y < E; y++) for (let x = 0; x < E; x++) {
  const s = [0, 0, 0, 0];
  for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) for (let k = 0; k < 4; k++) s[k] += png.data[((y * step + j) * png.width + x * step + i) * 4 + k];
  const a = s[3] / (step * step) / 255;
  for (let k = 0; k < 3; k++) eyeImg[(y * E + x) * 4 + k] = (s[k] / (step * step)) * a + 200 * (1 - a);
  eyeImg[(y * E + x) * 4 + 3] = 255;
}

// ---- low detail copy (riders in traffic): vertex colours, no texture ----
const lowColour = { skin: SKIN, head: SKIN, hair: [28, 20, 16], shirt: [255, 255, 255], jeans: [46, 62, 92] };
const low = [];
for (const r in final) {
  const t = r === 'head' ? simplify(final[r], 0.07, 0.08) : simplify(final[r], r === 'skin' ? 0.05 : 0.07, 0.08);
  const own = new Map();
  for (const tri of t) low.push(tri.map((i) => {
    if (!own.has(i)) own.set(i, verts.push({ ...verts[i], col: lowColour[r].map((v) => v / 255), tint: r === 'shirt' ? 1 : 0 }) - 1);
    return own.get(i);
  }));
}
shoes(4, 6, low);

// ---- write ----
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
function pack(list, coloured) {
  const order = [...new Set(list.flat())], at = new Map(order.map((i, k) => [i, k]));
  const n = order.length;
  if (n > 65535) throw new Error('too many vertices');
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), uv = new Uint16Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), col = new Uint8Array(n * 3);
  order.forEach((i, k) => {
    const v = verts[i];
    pos.set(v.p.map((x) => Math.round(x * 10000)), k * 3);
    nor.set(v.n.map((x) => Math.round(x * 127)), k * 3);
    uv.set(v.uv.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 65535)), k * 2);
    const w = [...v.w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s, x) => s + x[1], 0);
    w.forEach(([b, x], j) => { si[k * 4 + j] = b; sw[k * 4 + j] = Math.round((x / sum) * 255); });
    col.set((v.col ?? [1, 1, 1]).map((x) => Math.round(x * 255)), k * 3);
  });
  const out = { pos: b64(pos), nor: b64(nor), uv: b64(uv), si: b64(si), sw: b64(sw), index: b64(Uint16Array.from(list.flat(), (i) => at.get(i))) };
  if (coloured) { out.col = b64(col); out.tint = b64(Uint8Array.from(order, (i) => verts[i].tint ?? 0)); delete out.uv; }
  return out;
}
const groups = {
  body: pack([...lod0.skin, ...lod0.head, ...lod0.hair, ...lod0.jeans, ...lod0.shoes], true),
  shirt: pack(lod0.shirt), eyes: pack(lod0.eyes), low: pack(low, true),
};
// The body needs texture coordinates as well as vertex colours.
{
  const list = [...lod0.skin, ...lod0.head, ...lod0.hair, ...lod0.jeans, ...lod0.shoes];
  groups.body.uv = pack(list).uv;
}
for (const r of ['body', 'shirt', 'eyes', 'low']) console.log(r, Buffer.from(groups[r].index, 'base64').length / 6, 'triangles');
const out = {
  bones: bones.map((b) => ({ name: b.n, parent: b.p, head: b.h.map((x) => +x.toFixed(4)) })),
  groups,
  atlas: 'data:image/jpeg;base64,' + jpeg.encode({ data: img, width: SIZE, height: SIZE }, 86).data.toString('base64'),
  eyeMap: 'data:image/jpeg;base64,' + jpeg.encode({ data: eyeImg, width: E, height: E }, 85).data.toString('base64'),
};
const dest = new URL('../humanData.ts', import.meta.url);
fs.writeFileSync(dest, '// Generated by tools/build-human.mjs from the CC0 MakeHuman base mesh. Do not edit. See CREDITS-entities.md.\n' +
  'export interface Packed { pos: string; nor: string; si: string; sw: string; index: string; uv?: string; col?: string; tint?: string }\n' +
  'export const HUMAN: { bones: { name: string; parent: number; head: number[] }[]; groups: Record<\'body\' | \'shirt\' | \'eyes\' | \'low\', Packed>; atlas: string; eyeMap: string } =\n' +
  JSON.stringify(out) + ';\n');
console.log('bytes', fs.statSync(dest).size);
if (process.env.ATLAS) fs.writeFileSync(process.env.ATLAS, jpeg.encode({ data: img, width: SIZE, height: SIZE }, 90).data);
