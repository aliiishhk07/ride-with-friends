import type { Action } from './entities/character';
import { Camp } from './entities/camp';
import { enjoy, fixPuncture, slips, newTrip, stepTrip, type Trip } from './sim/trip';
import { SEGMENT, localZ, nearestCopy, segmentAt, surfaceAt } from './sim/layout';
import * as THREE from 'three';
import { FollowCamera } from './core/camera';
import { spawn, type ClientMsg, type PlayerInfo, type PlayerState, type ServerMsg } from './net/protocol';
import type { Input } from './core/input';
import { clamp, wrapAngle } from './core/math';
import { Character } from './entities/character';
import { makeRide, seatDriver, type Ride } from './entities/ride';
import { PAINTS, SPECS, type VehicleKind } from './sim/garage';
import { Remote } from './entities/remote';
import { TrafficView } from './entities/vehicles';
import { newBike, stepBike, type BikeState } from './sim/bike';
import { burn, damage, enginePower, engineOn, newCare, refuel, repair, roadsideHelp, type Care } from './sim/care';
import { resolve, type Circle } from './sim/collision';
import { startMission, stepMission, type Run } from './sim/missions';
import { DHABA, GARAGE, near, PUMP } from './sim/stations';
import { gripFactor, newWeather, nextWeather, stepWeather, type Weather } from './sim/weather';
import { advance, darkness } from './sim/time';
import { circles, LOOP, newTraffic, stepTraffic, type Vehicle } from './sim/traffic';
import { stepWalker, type WalkerState } from './sim/walker';
import { Effects } from './world/effects';
import { Sky } from './world/sky';
import { buildWorld, type World } from './world/world';
import { REGION_NAMES, REGIONS, THEMES, type Region } from './world/themes';

export type Mode = 'walking' | 'mounting' | 'riding' | 'dismounting';
const TRANSITION = 0.55;

/** Positions from the previous physics step, so drawing can blend between steps. */
interface Snap { bx: number; bz: number; bh: number; lean: number; steer: number; front: number; rear: number; wx: number; wz: number; wh: number; t: number; cars: number[] }

export class Game {
  readonly scene = new THREE.Scene();
  readonly follow: FollowCamera;
  mode: Mode = 'walking';
  walker!: WalkerState;
  bike!: BikeState;
  message = '';
  private messageTime = 0;
  private t = 0;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private world!: World;
  private places = new Map<Region, { root: THREE.Group; world: World }>();
  region: Region = 'gujarat';
  private sky: Sky;
  private effects: Effects;
  /** Drawing height in pixels, used to size dust and smoke. */
  viewHeight = 720;
  get sun() { return { dir: this.sky.sunDir, glare: this.sky.glare }; }
  hour = 9;
  traffic: Vehicle[] = newTraffic();
  private trafficView: TrafficView;
  private obstacles: Circle[] = [];
  private character = new Character();
  private motorcycle!: Ride;
  kind: VehicleKind = 'bike';
  colour = 0;
  care: Care = { ...newCare(), money: Infinity };
  weather: Weather = newWeather();
  run: Run | null = null;
  completed = new Set<string>();
  /** Set while in a multiplayer room. The server then owns time, weather and traffic. */
  online: { id: number; slot: number; host: boolean; send: (m: ClientMsg) => void } | null = null;
  readonly others = new Map<number, Remote>();
  private horn = false;
  private braking = false;
  private prev!: Snap;
  private beacon = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 7, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.follow = new FollowCamera(camera, dom);
    this.world = this.build(0).world;
    this.sky = new Sky(this.scene, this.world.noise);
    this.effects = new Effects(this.scene);
    this.trafficView = new TrafficView(this.scene, this.traffic);
    this.scene.add(this.character.root, this.beacon);
    try {
      const saved = JSON.parse(localStorage.getItem('ir-garage') ?? '{}') as { k?: VehicleKind; c?: number };
      if (saved.k && SPECS[saved.k]) this.kind = saved.k;
      if (saved.c !== undefined && PAINTS[saved.c] !== undefined) this.colour = saved.c;
    } catch { /* storage may be unavailable */ }
    this.buildRide();
    this.reset();
  }

  private clutter: { mesh: THREE.Object3D; z: number }[] = [];
  private roomRegion: Region = 'gujarat';

  /** Builds one stretch of highway the first time it comes into view. */
  private build(i: number) {
    const region = REGIONS[i];
    let place = this.places.get(region);
    if (!place) {
      const root = new THREE.Group(), base = i * SEGMENT;
      root.position.z = base;
      this.scene.add(root);
      const world = buildWorld(root, region);
      for (const o of world.obstacles) o.z += base;
      this.places.set(region, (place = { root, world }));
      root.traverse((o) => { if (o.userData.chunkZ !== undefined) this.clutter.push({ mesh: o, z: o.userData.chunkZ + base }); });
    }
    return place;
  }

  /** Shows the stretches around `z` and switches sky and place name to the one underneath. */
  private stream(z: number) {
    const here = segmentAt(z);
    REGIONS.forEach((region, i) => {
      const close = Math.abs(z - i * SEGMENT) - SEGMENT / 2 < 300;
      const place = close || i === here ? this.build(i) : this.places.get(region);
      if (place) place.root.visible = close || i === here;
    });
    const region = REGIONS[here];
    this.world = this.places.get(region)!.world;
    if (region === this.region) return;
    this.region = region;
    this.sky.setDesert(THEMES[region].desert);
    this.sky.haze = THEMES[region].haze;
    this.say(`Welcome to ${REGION_NAMES[region]}`);
  }

  /** Solid things of the stretches near `z`. */
  private solids(z: number) {
    const list: Circle[] = [];
    REGIONS.forEach((_, i) => {
      if (Math.abs(z - i * SEGMENT) < SEGMENT / 2 + 30) list.push(...this.build(i).world.obstacles);
    });
    return list;
  }

  /** Fast travel: puts this player at the start of a stretch. */
  private moveTo(region: Region) {
    this.place(REGIONS.indexOf(region) * SEGMENT);
    this.render(1, 1);
  }

  travel(region: Region) {
    if (!this.online) return this.moveTo(region);
    if (this.online.host) this.online.send({ t: 'world', region }); else this.say('Only the host can change the destination');
  }

  get spec() { return SPECS[this.kind]; }

  /** The same spot measured within its own stretch, where the stations are. */
  private local(p: { x: number; z: number }) { return { x: p.x, z: localZ(p.z) }; }

  trip: Trip = newTrip();
  /** Bike lying on its side after a crash. */
  down = false;
  private fallTime = 0;
  private slide = 0;
  camp: { x: number; z: number; h: number } | null = null;
  fire = false;
  private tentModel: Camp | null = null;
  private busy: { left: number; done: () => void; act: Action } | null = null;
  /** Sitting by the campfire until the rider moves. */
  private sitting = false;
  /** Seconds of black screen left while asleep. */
  sleeping = 0;

  /** What can be done right here; the screen shows one button for each. */
  actions(): { id: string; label: string }[] {
    const list: { id: string; label: string }[] = [];
    if (this.busy || this.fallTime > 0 || this.mode === 'mounting' || this.mode === 'dismounting') return list;
    const walking = this.mode === 'walking', at = walking ? this.walker : this.bike;
    const t = this.trip;
    const add = (id: string, label: string) => list.push({ id, label });
    if (walking && near(this.local(at), DHABA, 10)) { add('thali', '🍛 Eat thali'); add('chai', '☕ Chai break'); }
    if (walking && t.water < 90) add('water', '💧 Drink water');
    if (walking && t.puncture && this.nearBike) add('puncture', '🔧 Fix puncture');
    if (walking) {
      if (!this.camp) add('tent', '⛺ Pitch tent');
      else if (near(at, this.camp, 6)) {
        add('sleep', '😴 Sleep');
        add('fire', this.fire ? '💨 Put out fire' : '🔥 Campfire');
        add('pack', '🎒 Pack tent');
        add('sit', this.sitting ? '🧍 Stand up' : '🪵 Sit down');
      }
    }
    return list;
  }

  act(id: string) {
    if (!this.actions().some((a) => a.id === id)) return;
    const t = this.trip;
    const wait = (act: Action, seconds: number, text: string, done: () => void) => {
      this.sitting = false;
      this.busy = { left: seconds, done, act };
      // Turn towards the camera so the rider can be seen doing it.
      if (act !== 'puncture') this.walker.heading = this.follow.yaw + Math.PI;
      this.walker.speed = 0;
      this.say(text);
      this.messageTime = seconds;
    };
    if (id === 'thali') wait('thali', 6, 'Enjoying a hot thali…', () => { enjoy(t, 'thali'); this.say('Full and happy'); });
    else if (id === 'chai') wait('chai', 5, 'Sipping chai with the gang…', () => { enjoy(t, 'chai'); this.say('Refreshed'); });
    else if (id === 'water') wait('water', 2.5, 'Drinking water…', () => enjoy(t, 'water'));
    else if (id === 'puncture') wait('puncture', 5, 'Fixing the puncture…', () => { fixPuncture(t); this.say('Tyre fixed'); });
    else if (id === 'tent') this.pitch();
    else if (id === 'pack') { this.camp = null; this.fire = false; }
    else if (id === 'fire') this.fire = !this.fire;
    else if (id === 'sit') {
      this.sitting = !this.sitting;
      if (this.sitting) this.walker.heading = this.follow.yaw + Math.PI;
    } else if (id === 'sleep') {
      this.sitting = false;
      this.sleeping = 5.5;
      this.walker.speed = 0;
    }
  }

  private pitch() {
    const h = this.walker.heading, x = this.walker.x + Math.sin(h) * 2.6, z = this.walker.z + Math.cos(h) * 2.6;
    if (surfaceAt(x, z) === 'road' || resolve(x, z, 1.8, this.obstacles).hit) return this.say('Find a clear spot away from the road');
    // The door and the fire face back towards the rider.
    this.camp = { x, z, h: h + Math.PI };
    this.say('Tent is up');
  }

  private wake() {
    enjoy(this.trip, 'sleep');
    if (!this.online) this.hour = 6;
    else if (this.online.host) this.online.send({ t: 'world', morning: true });
    this.say(this.online && !this.online.host ? 'Well rested. The host decides when morning comes' : 'Good morning!');
  }

  /** A hard hit on two wheels: the bike slips, both slide to a stop, and the rider gets up. */
  private fall(impact: number) {
    if (!slips(impact) || this.kind === 'car') return;
    const h = this.bike.heading, spot = [1, -1].map((s) => ({ x: this.bike.x + Math.cos(h) * 1.1 * s, z: this.bike.z - Math.sin(h) * 1.1 * s }))
      .find((p) => !resolve(p.x, p.z, 0.3, this.obstacles).hit) ?? { x: this.bike.x, z: this.bike.z };
    this.slide = Math.min(8, impact * 0.6);
    this.bike.speed = this.bike.lean = this.bike.accel = 0;
    this.mode = 'walking';
    this.walker = { x: spot.x, z: spot.z, heading: h, speed: 0 };
    this.scene.add(this.character.root);
    this.character.standUp();
    this.down = true;
    this.fallTime = 1.8;
    this.say('Bike slipped! Press E beside it to pick it up');
    this.messageTime = 4;
  }

  /** Bike and rider keep sliding along the way they were facing, away from what they hit. */
  private skid(dt: number) {
    if (this.slide <= 0) return;
    const move = (p: { x: number; z: number }, radius: number) => {
      const to = resolve(p.x - Math.sin(this.bike.heading) * this.slide * dt, p.z - Math.cos(this.bike.heading) * this.slide * dt, radius, this.obstacles);
      p.x = to.x; p.z = to.z;
    };
    move(this.bike, 0.5);
    move(this.walker, 0.3);
    this.slide -= 9 * dt;
  }

  /** What the rider is visibly doing, if anything. */
  get acting(): Action | '' {
    if (this.mode !== 'walking') return '';
    return this.sleeping > 0 ? 'sleep' : this.busy?.act ?? (this.sitting ? 'sit' : '');
  }

  /** Positions for the map. */
  get mapData() {
    const me = this.mode === 'walking' ? this.walker : this.bike;
    return {
      me: { x: me.x, z: me.z, h: me.heading },
      friends: [...this.others.values()].flatMap((o) => (o.latest ? [{ name: o.name,
        x: o.latest.mode === 'walking' ? o.latest.x : o.latest.bx, z: o.latest.mode === 'walking' ? o.latest.z : o.latest.bz }] : [])),
    };
  }

  private buildRide() {
    this.motorcycle?.root.removeFromParent();
    this.motorcycle = makeRide(this.kind, PAINTS[this.colour], true);
    this.scene.add(this.motorcycle.root);
  }

  /** Swaps the vehicle where the old one stands. Only possible on foot. */
  choose(kind: VehicleKind, colour: number): boolean {
    if (this.mode !== 'walking') { this.say('Get off before changing vehicle'); return false; }
    this.kind = kind;
    this.colour = colour;
    this.buildRide();
    // Do not leave the walker inside a bigger vehicle.
    const d = Math.hypot(this.walker.x - this.bike.x, this.walker.z - this.bike.z);
    if (kind === 'car' && d < 1.6) {
      const h = this.bike.heading;
      this.walker.x = this.bike.x - Math.cos(h) * 1.8;
      this.walker.z = this.bike.z + Math.sin(h) * 1.8;
      this.prev = this.snapshot();
    }
    try { localStorage.setItem('ir-garage', JSON.stringify({ k: kind, c: colour })); } catch { /* fine */ }
    this.render(1, 1);
    return true;
  }

  /** Puts character and bike at the start of this player's slot. */
  private place(base: number) {
    this.stream(base);
    this.down = false;
    this.fallTime = this.sleeping = this.slide = 0;
    this.busy = null;
    this.sitting = false;
    const s = spawn(this.online?.slot ?? 0, base);
    this.bike = newBike(s.bx, s.bz, s.bh);
    this.walker = { x: s.x, z: s.z, heading: s.h, speed: 0 };
    this.mode = 'walking';
    this.message = '';
    this.braking = false;
    this.scene.add(this.character.root);
    this.character.standUp();
    this.follow.snap(this.walker.x, this.walker.z, 0);
    this.obstacles = this.solids(this.walker.z);
    this.prev = this.snapshot();
  }

  reset() {
    if (this.online) {
      // In a room only the position restarts; fuel, money and the shared world carry on.
      this.online.send({ t: 'respawn' });
      this.place(segmentAt(this.bike.z) * SEGMENT);
      return;
    }
    this.hour = 9;
    this.traffic = newTraffic();
    this.care = { ...newCare(), money: Infinity };   // trip money never runs out
    this.weather = newWeather();
    this.run = null;
    this.completed.clear();
    this.trip = newTrip();
    this.camp = null;
    this.fire = false;
    this.place(this.bike ? segmentAt(this.bike.z) * SEGMENT : 0);
    // Place models and camera now, so the menu behind PLAY shows a correct scene.
    this.render(1, 1);
  }

  joinRoom(id: number, slot: number, send: (m: ClientMsg) => void) {
    this.clearOthers();
    this.online = null;
    this.reset();
    this.online = { id, slot, host: false, send };
    this.roomRegion = 'gujarat';
    this.place(0);
  }

  leaveRoom() {
    if (!this.online) return;
    this.online = null;
    this.clearOthers();
    this.reset();
  }

  private clearOthers() {
    this.others.forEach((o) => o.dispose());
    this.others.clear();
  }

  setPlayers(list: PlayerInfo[]) {
    if (!this.online) return;
    this.online.host = list.some((p) => p.id === this.online!.id && p.host);
    for (const [id, o] of this.others) if (!list.some((p) => p.id === id)) { o.dispose(); this.others.delete(id); }
    for (const p of list) if (p.id !== this.online.id && !this.others.has(p.id)) this.others.set(p.id, new Remote(this.scene, p));
  }

  applySnapshot(m: Extract<ServerMsg, { t: 'snap' }>) {
    if (!this.online) return;
    this.hour = m.hour;
    this.weather = m.weather;
    if (m.region !== this.roomRegion) { this.roomRegion = m.region; this.moveTo(m.region); }
    m.cars.forEach(([z, speed, honk], i) => Object.assign(this.traffic[i], { z, speed, honk }));
    for (const [id, s] of m.players) this.others.get(id)?.push(s);
  }

  /** The server rejected a move: go back to the last position it accepted. */
  correct(s: PlayerState) {
    Object.assign(this.bike, { x: s.bx, z: s.bz, heading: s.bh, speed: 0 });
    Object.assign(this.walker, { x: s.x, z: s.z, speed: 0 });
    this.prev = this.snapshot();
  }

  get netState(): PlayerState {
    const onBike = this.mode !== 'walking', b = this.bike, w = this.walker;
    return { mode: this.mode, x: onBike ? b.x : w.x, z: onBike ? b.z : w.z, h: w.heading, ws: w.speed,
      bx: b.x, bz: b.z, bh: b.heading, v: b.speed, lean: b.lean, steer: b.steer, brake: this.braking, horn: this.horn, k: this.kind, c: this.colour,
      act: this.acting, down: this.down, camp: this.camp, fire: this.fire };
  }

  private snapshot(): Snap {
    const b = this.bike, w = this.walker;
    return { bx: b.x, bz: b.z, bh: b.heading, lean: b.lean, steer: b.steer, front: b.front.x, rear: b.rear.x,
      wx: w.x, wz: w.z, wh: w.heading, t: this.t, cars: this.traffic.map((v) => v.z) };
  }

  start(id: string) {
    this.run = startMission(id);
    this.say(`Mission started: ${this.run.def.title}`);
  }
  cancelMission() { this.run = null; }

  /** F at the pump or garage, B for roadside help. */
  private service(input: Input, dt: number) {
    const parked = Math.abs(this.bike.speed) < 0.5;
    // A quick tap can be released before the next step, so check the press as well as the hold.
    const pressed = input.take('KeyF');
    if (pressed || input.held('KeyF')) {
      if (parked && near(this.local(this.bike), PUMP)) {
        if (refuel(this.care, dt) > 0) this.say(`Refuelling… ${Math.round(this.care.fuel)}%`);
        else this.say(this.care.fuel >= 99.9 ? 'Tank is full' : 'No money left. Finish a mission to earn');
      } else if (parked && near(this.local(this.bike), GARAGE)) {
        if (pressed) this.say(repair(this.care) > 0 ? `Repaired to ${Math.round(this.care.condition)}%` : 'Nothing to repair, or no money');
      } else if (pressed) this.say('Stop at the petrol pump or garage first');
    }
    if (input.take('KeyB')) {
      this.say(roadsideHelp(this.care) ? 'Roadside help arrived: a little fuel and a quick fix' : 'Roadside help is only for a stranded bike');
    }
  }

  get nearBike() { return Math.hypot(this.walker.x - this.bike.x, this.walker.z - this.bike.z) < (this.kind === 'car' ? 2.6 : 2); }

  say(text: string) { this.message = text; this.messageTime = 2.5; }

  private seatPoint() { return new THREE.Vector3(this.bike.x, 0, this.bike.z); }

  private interact() {
    if (this.mode === 'walking') {
      if (!this.nearBike) return this.say(this.kind === 'car' ? 'Walk closer to the car first' : 'Walk closer to the motorcycle first');
      if (this.down) { this.down = false; return this.say('Bike is back on its wheels'); }
      this.mode = 'mounting';
      this.t = 0;
      this.walker.speed = 0;
      this.from.set(this.walker.x, 0, this.walker.z);
      this.to.copy(this.seatPoint());
    } else if (this.mode === 'riding') {
      if (Math.abs(this.bike.speed) > 0.5) return this.say('Stop before getting off');
      // Bikes: left side first (+X when facing +Z). The car has its driver's door on the right.
      const h = this.bike.heading, car = this.kind === 'car', first = car ? -1 : 1;
      const spots = [h + first * Math.PI / 2, h - first * Math.PI / 2, h + Math.PI].map((a, i) => {
        const d = i === 2 ? (car ? 3 : 1.6) : car ? 1.55 : 0.95;
        return { x: this.bike.x + Math.sin(a) * d, z: this.bike.z + Math.cos(a) * d };
      });
      const spot = spots.find((p) => !resolve(p.x, p.z, 0.3, this.obstacles).hit);
      if (!spot) return this.say('No room to get off here');
      this.bike.speed = this.bike.lean = this.bike.accel = 0;
      this.mode = 'dismounting';
      this.t = 0;
      this.from.copy(this.seatPoint());
      this.to.set(spot.x, 0, spot.z);
      this.scene.add(this.character.root);
      this.character.standUp();
    }
  }

  /** One fixed simulation step. */
  update(input: Input, dt: number) {
    this.prev = this.snapshot();
    if (this.sitting && (input.forward || input.back || input.stick || input.stickY || input.turn || this.mode !== 'walking')) this.sitting = false;
    const locked = this.fallTime > 0 || this.sleeping > 0 || !!this.busy;
    if (locked) { input.take('KeyE'); this.walker.speed = 0; }
    this.fallTime = Math.max(0, this.fallTime - dt);
    this.skid(dt);
    if (this.sleeping > 0 && (this.sleeping -= dt) <= 0) this.wake();
    if (this.busy && (this.busy.left -= dt) <= 0) { const { done } = this.busy; this.busy = null; done(); }
    if (stepTrip(this.trip, dt, this.mode === 'riding' ? Math.abs(this.bike.speed) * dt : 0)) this.say('Puncture! Stop, get off and fix it');
    if (input.take('KeyE')) this.interact();
    if (input.take('KeyR')) this.reset();
    if (input.take('KeyV')) {
      this.follow.toggle(this.mode === 'walking' ? this.walker.heading : this.bike.heading);
      this.character.setFirstPerson(this.follow.firstPerson);
    }
    if ((this.messageTime -= dt) <= 0) this.message = '';
    this.braking = false;
    if (input.take('KeyG')) this.changeWorld({ t: 'world', nextWeather: true });
    if (!this.online) stepWeather(this.weather, dt);
    this.service(input, dt);

    // T jumps three hours ahead, to see the other times of day without waiting.
    if (input.take('KeyT')) this.changeWorld({ t: 'world', skipHours: true });
    if (!this.online) this.hour = advance(this.hour, dt);
    this.horn = this.mode === 'riding' && input.held('KeyH');

    const me = this.mode === 'walking' ? this.walker : this.bike;
    const people = this.mode === 'walking' ? [this.walker, this.bike] : [this.bike];
    if (!this.online) stepTraffic(this.traffic, people, dt);
    else {
      // Keep cars moving smoothly between server updates.
      for (const v of this.traffic) {
        v.z += v.dir * v.speed * dt;
        if (Math.abs(v.z) > LOOP) v.z -= Math.sign(v.z) * 2 * LOOP;
      }
    }
    // Static world plus any vehicle close enough to touch.
    this.obstacles = this.solids(me.z).concat(
      this.traffic.map((v) => ({ ...v, z: nearestCopy(v.z, me.z) })).filter((v) => Math.abs(v.z - me.z) < 20).flatMap(circles),
      // Other players' bikes are solid.
      [...this.others.values()].flatMap((o) => (o.latest ? footprint(o.latest.k, o.latest.bx, o.latest.bz, o.latest.bh) : [])));

    if (this.mode === 'walking' && !locked) {
      const f = (input.forward ? 1 : 0) - (input.back ? 1 : 0) + input.stickY, r = -input.turn, y = this.follow.yaw;
      stepWalker(this.walker, Math.sin(y) * f - Math.cos(y) * r, Math.cos(y) * f + Math.sin(y) * r,
        input.held('ShiftLeft', 'ShiftRight') || Math.hypot(input.stick, input.stickY) > 0.93, dt,
        // The parked bike is solid too.
        [...this.obstacles, ...footprint(this.kind, this.bike.x, this.bike.z, this.bike.heading)]);
    } else if (this.mode === 'riding') {
      this.braking = input.back || input.held('Space');
      const impact = stepBike(this.bike,
        { throttle: input.forward, brake: input.back, handbrake: input.held('Space'), turn: input.turn }, dt, this.obstacles,
        // Four wheels keep more of their grip in the wet.
        { grip: this.kind === 'car' ? (1 + gripFactor(this.weather)) / 2 : gripFactor(this.weather), power: enginePower(this.care) * (this.trip.energy < 15 ? 0.6 : 1) }, this.spec);
      // A flat tyre limits you to a crawl.
      if (this.trip.puncture) this.bike.speed = Math.min(this.bike.speed, 6);
      const wasOn = engineOn(this.care);
      burn(this.care, this.bike.speed, input.forward, dt * this.spec.burn);
      damage(this.care, impact);
      if (impact > 3) this.say(`Crash! Hit at ${Math.round(impact * 3.6)} km/h. Hold S to back away`);
      this.fall(impact);
      if (wasOn && !engineOn(this.care)) this.say(this.care.fuel <= 0 ? 'Out of fuel! Press B for roadside help' : 'Breakdown! Press B for roadside help');
    } else if (this.mode !== 'walking') {
      this.t = Math.min(1, this.t + dt / TRANSITION);
      if (this.t === 1) {
        if (this.mode === 'mounting') {
          this.mode = 'riding';
          this.motorcycle.lean.add(this.character.root);
          this.character.root.position.set(0, 0, 0);
          this.character.root.rotation.set(0, 0, 0);
        } else {
          this.mode = 'walking';
          this.walker = { x: this.to.x, z: this.to.z, heading: this.bike.heading, speed: 0 };
        }
      }
    }
    this.mission(dt);
  }

  private changeWorld(m: Extract<ClientMsg, { t: 'world' }>) {
    if (this.online) {
      if (this.online.host) this.online.send(m); else this.say('Only the host can change time or weather');
    } else if (m.skipHours) this.hour = (this.hour + 3) % 24;
    else nextWeather(this.weather);
  }

  private mission(dt: number) {
    if (!this.run) return;
    const riding = this.mode === 'riding';
    const at = this.mode === 'walking' ? this.walker : this.bike;
    const e = stepMission(this.run, { x: at.x, z: at.z, riding, speed: this.bike.speed, fuel: this.care.fuel }, dt);
    if (e === 'progress') this.say(`Reached ${this.run.def.points[this.run.step - 1].name}`);
    else if (e === 'done') {
      this.care.money += this.run.def.reward;
      this.completed.add(this.run.def.id);
      this.say(`Mission complete: ${this.run.def.title}  +₹${this.run.def.reward}`);
      this.run = null;
    } else if (e === 'failed') {
      this.say('Time up! Press J to try again');
      this.run = null;
    }
  }

  /** Draws the world blended `alpha` of the way from the previous physics step to the current one. */
  render(alpha: number, dt: number) {
    const p = this.prev, real = this.bike, walker = this.walker;
    const mix = (a: number, b: number) => (Math.abs(b - a) > 10 ? b : a + (b - a) * alpha);   // no blending across teleports
    const angle = (a: number, b: number) => a + wrapAngle(b - a) * alpha;
    const bike: BikeState = { ...real, x: mix(p.bx, real.x), z: mix(p.bz, real.z), heading: angle(p.bh, real.heading),
      lean: mix(p.lean, real.lean), steer: mix(p.steer, real.steer),
      front: { x: mix(p.front, real.front.x), v: 0 }, rear: { x: mix(p.rear, real.rear.x), v: 0 } };
    const foot = { ...walker, x: mix(p.wx, walker.x), z: mix(p.wz, walker.z), heading: angle(p.wh, walker.heading) };
    const eyeZ = this.mode === 'walking' ? this.walker.z : this.bike.z;
    const cars = this.traffic.map((v, i) => ({ ...v, z: nearestCopy(mix(p.cars[i], v.z), eyeZ) }));

    const riding = this.mode === 'riding';
    const dark = Math.max(darkness(this.hour), this.weather.fog * 0.7);   // lamps come on in fog too
    this.motorcycle.sync(bike, this.mode !== 'walking', this.braking, dt, dark);
    this.motorcycle.root.rotation.z = this.down ? 1.35 : 0;
    this.tentModel ??= new Camp(this.scene, true);
    this.tentModel.update(this.camp, this.fire);
    this.trafficView.sync(cars, dark);
    this.others.forEach((o) => o.render(dt, dark));
    for (const { world } of this.places.values()) world.setDarkness(darkness(this.hour));
    for (const { world } of this.places.values()) world.setWet(this.weather.wet);
    let fx = bike.x, fz = bike.z;
    this.character.root.visible = true;
    if (riding) {
      seatDriver(this.character, this.kind, bike.speed, bike.steer, dt);
    } else if (this.mode === 'walking') {
      this.character.root.position.set(foot.x, 0, foot.z);
      this.character.root.rotation.set(0, foot.heading, 0, 'XYZ');
      const act = this.acting;
      if (act) {
        this.character.pose(act, dt);
        if (act === 'sleep' && this.camp) {   // on a sleeping bag beside the tent
          const h = this.camp.h, bx = this.camp.x + Math.cos(h) * 2, bz = this.camp.z - Math.sin(h) * 2;
          this.character.root.position.set(bx + Math.sin(h) * 0.9, 0.22, bz + Math.cos(h) * 0.9);
          this.character.root.rotation.set(-Math.PI / 2, h, 0, 'YXZ');
        }
      } else this.character.animateOnFoot(foot.speed, dt);
      if (this.fallTime > 0) {   // lying on the road
        this.character.root.rotation.set(-Math.PI / 2, foot.heading, 0, 'YXZ');
        this.character.root.position.y = 0.22;
      }
      fx = foot.x; fz = foot.z;
    } else {
      const t = mix(p.t, this.t), k = t * t * (3 - 2 * t);
      this.character.root.position.lerpVectors(this.from, this.to, k);
      this.character.root.position.y = Math.sin(k * Math.PI) * 0.25;
      this.character.root.rotation.set(0, this.bike.heading, 0);
      this.character.animateOnFoot(1, dt);
      // Stepping into the car, the driver disappears behind the door for the last part.
      this.character.root.visible = this.kind !== 'car' || (this.mode === 'mounting' ? k < 0.6 : k > 0.4);
      fx = this.character.root.position.x; fz = this.character.root.position.z;
    }
    if (this.follow.firstPerson) {
      this.scene.updateMatrixWorld();
      const car = riding && this.kind === 'car';
      const seat = car ? new THREE.Vector3(-0.4, 1.31, -0.3) : new THREE.Vector3(0, riding ? (this.kind === 'sport' ? 1.53 : 1.62) : 1.66, riding ? -0.1 : 0.12);
      const eye = this.character.root.localToWorld(seat);
      this.follow.updateEyes(eye, bike.heading, bike.lean, riding, dt, car ? -0.1 : 0);
    } else {
      this.follow.update(fx, fz, riding ? bike.heading : foot.heading, bike.speed, riding, dt, riding && this.kind === 'car' ? 1.5 : 0);
    }
    this.stream(this.follow.camera.position.z);
    // Level of detail: tufts, crops and stones are invisible specks beyond about 200 m.
    for (const o of this.clutter) o.mesh.visible = Math.abs(this.follow.camera.position.z - o.z) < 260;
    this.sky.update(this.hour, fx, fz, this.weather, this.follow.camera.position, dt);
    this.effects.update(bike, this.mode === 'riding', dt, this.viewHeight, 1 - darkness(this.hour));

    const target = this.run?.def.points[this.run.step];
    this.beacon.visible = !!target;
    if (target) {
      this.beacon.position.set(target.x, 3.5, target.z);
      this.beacon.scale.set(1.2, 1, 1.2);
      // Fade out on approach so it never blocks the view.
      const dist = Math.hypot(target.x - fx, target.z - fz);
      (this.beacon.material as THREE.MeshBasicMaterial).opacity = 0.4 * clamp((dist - 3) / 12, 0.15, 1);
    }
  }

  /** Loudness 0..1 of the nearest traffic horn. */
  get trafficHorn() {
    const p = this.mode === 'walking' ? this.walker : this.bike;
    const horns = [...this.traffic.filter((v) => v.honk > 0).map((v) => nearestCopy(v.z, p.z)),
      ...[...this.others.values()].flatMap((o) => (o.latest?.horn ? [o.latest.bz] : []))];
    return Math.max(0, ...horns.map((z) => 1 - Math.abs(z - p.z) / 60));
  }

  /** Objective line with direction relative to where the camera looks. */
  get objective() {
    if (!this.run) return '';
    const { def, step, time } = this.run, p = def.points[step];
    const at = this.mode === 'walking' ? this.walker : this.bike;
    const turn = wrapAngle(Math.atan2(p.x - at.x, p.z - at.z) - this.follow.yaw);
    const arrow = '↑↖←↙↓↘→↗'[((Math.round(turn / (Math.PI / 4)) % 8) + 8) % 8];
    const left = def.limit && step > 0 ? ` • ${Math.ceil(def.limit - time)}s` : '';
    const count = def.points.length > 1 ? ` (${step + 1}/${def.points.length})` : '';
    return `${def.title}${count}: ${arrow} ${p.name} ${Math.round(Math.hypot(p.x - at.x, p.z - at.z))} m${left}`;
  }

  get speedKmh() { return Math.round(Math.abs(this.mode === 'riding' ? this.bike.speed : this.walker.speed) * 3.6); }
  get maxKmh() { return this.spec.maxSpeed * 3.6; }

  get prompt() {
    if (this.message) return this.message;
    if (this.mode === 'riding' && !engineOn(this.care)) return 'Engine off. Press B for roadside help';
    if (this.mode === 'riding' && Math.abs(this.bike.speed) <= 0.5 && near(this.local(this.bike), PUMP)) return 'Hold F to refuel';
    if (this.mode === 'riding' && Math.abs(this.bike.speed) <= 0.5 && near(this.local(this.bike), GARAGE)) return 'Press F to repair';
    if (this.mode === 'riding' && this.care.fuel < 15) return 'Low fuel: petrol pump is north of the village';
    if (this.mode === 'walking' && this.nearBike) return 'Press E to ride';
    if (this.mode === 'riding' && Math.abs(this.bike.speed) <= 0.5) return 'W to ride  •  E to get off';
    return '';
  }
}

/** Circles covering a parked vehicle, so nobody walks or rides through it. */
function footprint(kind: VehicleKind, x: number, z: number, heading: number): Circle[] {
  const s = SPECS[kind];
  return s.probes.map((p) => ({ x: x + Math.sin(heading) * p, z: z + Math.cos(heading) * p, r: kind === 'car' ? 0.95 : 0.45 }));
}
