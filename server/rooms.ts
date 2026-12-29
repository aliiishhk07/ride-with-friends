// Room logic with no networking in it, so it can be unit tested.
import { randomInt } from 'node:crypto';
import { MAX_PLAYERS, MODES, QUICK, spawn, type ClientMsg, type PlayerState, type ServerMsg } from '../src/net/protocol';
import { KINDS_OWN, PAINTS } from '../src/sim/garage';
import { REGIONS, type Region } from '../src/world/themes';
import { MAP_END, SEGMENT, segmentAt } from '../src/sim/layout';
import { advance } from '../src/sim/time';
import { newTraffic, stepTraffic, type Vehicle } from '../src/sim/traffic';
import { newWeather, nextWeather, stepWeather, type Weather } from '../src/sim/weather';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no look-alikes (O/0, I/1/L)
const MAX_ROOMS = 50;

export interface Client {
  send(msg: ServerMsg): void;
  room?: Room;
  id: number; name: string; slot: number;
  state: PlayerState;
  failedJoins: number;
  bikeBudget: number; footBudget: number; movedAt: number; respawnedAt: number; saidAt?: number;
}
interface Room { region: Region; code: string; clients: Client[]; host: Client; hour: number; weather: Weather; traffic: Vehicle[] }

const NUMBERS = ['x', 'z', 'h', 'ws', 'bx', 'bz', 'bh', 'v', 'lean', 'steer'] as const;

/** Rebuilds the state from known fields only; returns null for anything malformed or impossible. */
export function clean(raw: unknown): PlayerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!MODES.includes(r.mode as never) || !NUMBERS.every((k) => Number.isFinite(r[k]))) return null;
  const s = { mode: r.mode, brake: r.brake === true, horn: r.horn === true } as PlayerState;
  for (const k of NUMBERS) s[k] = r[k] as number;
  s.k = KINDS_OWN.includes(r.k as never) ? (r.k as PlayerState['k']) : 'bike';
  s.c = Number.isInteger(r.c) && (r.c as number) >= 0 && (r.c as number) < PAINTS.length ? (r.c as number) : 0;
  const inMap = (x: number, z: number) => Math.abs(x) <= 121 && z >= -401 && z <= MAP_END + 1;
  s.act = typeof r.act === 'string' && /^(thali|chai|water|puncture|sleep|sit)$/.test(r.act) ? r.act : '';
  s.down = r.down === true;
  s.fire = r.fire === true;
  const camp = r.camp as PlayerState['camp'] | undefined;
  s.camp = camp && [camp.x, camp.z, camp.h].every(Number.isFinite) && inMap(camp.x, camp.z) ? { x: camp.x, z: camp.z, h: camp.h } : null;
  if (!inMap(s.x, s.z) || !inMap(s.bx, s.bz) || Math.abs(s.v) > 42) return null;
  return s;
}

export class Hub {
  readonly rooms = new Map<string, Room>();
  private nextId = 1;
  constructor(private lan: () => string[] = () => [], private now: () => number = () => Date.now() / 1000) {}

  connect(send: (msg: ServerMsg) => void): Client {
    return { send, id: this.nextId++, name: 'Rider', slot: 0, state: spawn(0), failedJoins: 0, bikeBudget: 0, footBudget: 0, movedAt: 0, respawnedAt: -10 };
  }

  /** Returns false when the connection should be dropped. */
  handle(c: Client, msg: ClientMsg): boolean {
    if (!msg || typeof msg !== 'object') return false;
    switch (msg.t) {
      case 'create': {
        if (c.room) break;
        if (this.rooms.size >= MAX_ROOMS) { c.send({ t: 'error', message: 'Server is full' }); break; }
        let code = '';
        do code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
        while (this.rooms.has(code));
        const room: Room = { region: 'gujarat', code, clients: [], host: c, hour: 9, weather: newWeather(), traffic: newTraffic() };
        this.rooms.set(code, room);
        this.enter(c, room, msg.name);
        break;
      }
      case 'join': {
        if (c.room) break;
        const room = this.rooms.get(String(msg.code).trim().toUpperCase());
        if (!room) {
          c.send({ t: 'error', message: 'No room with that code' });
          return ++c.failedJoins < 5;                  // stops code guessing
        }
        if (room.clients.length >= MAX_PLAYERS) { c.send({ t: 'error', message: 'Room is full' }); break; }
        this.enter(c, room, msg.name);
        break;
      }
      case 'state': if (c.room) this.move(c, msg.s); break;
      case 'say': {
        const room = c.room, now = this.now();
        if (room && Number.isInteger(msg.i) && msg.i >= 0 && msg.i < QUICK.length && now - (c.saidAt ?? -9) > 1) {
          c.saidAt = now;
          for (const o of room.clients) o.send({ t: 'said', id: c.id, i: msg.i });
        }
        break;
      }
      case 'respawn':
        if (c.room && this.now() - c.respawnedAt > 1) this.place(c, segmentAt(c.state.bz) * SEGMENT);
        break;
      case 'world': {
        const room = c.room;
        if (!room || room.host !== c) break;
        if (msg.skipHours) room.hour = (room.hour + 3) % 24;
        if (msg.morning) room.hour = 6;
        if (msg.nextWeather) nextWeather(room.weather);
        if (msg.region && REGIONS.includes(msg.region)) {
          room.region = msg.region;
          for (const o of room.clients) this.place(o, REGIONS.indexOf(msg.region) * SEGMENT);
        }
        break;
      }
      case 'leave':
        this.leave(c);
        c.send({ t: 'left' });
        break;
      case 'close': {
        const room = c.room;
        if (!room) break;
        if (room.host !== c) { c.send({ t: 'error', message: 'Only the host can close the room' }); break; }
        this.rooms.delete(room.code);
        for (const o of room.clients) { o.room = undefined; o.send({ t: 'closed' }); }
        break;
      }
    }
    return true;
  }

  leave(c: Client) {
    const room = c.room;
    if (!room) return;
    c.room = undefined;
    room.clients = room.clients.filter((o) => o !== c);
    if (!room.clients.length) return void this.rooms.delete(room.code);
    if (room.host === c) room.host = room.clients[0];
    this.announce(room);
  }

  private enter(c: Client, room: Room, name: unknown) {
    c.name = String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) || 'Rider';
    let slot = 0;
    while (room.clients.some((o) => o.slot === slot)) slot++;
    c.slot = slot;
    c.room = room;
    room.clients.push(c);
    this.place(c, REGIONS.indexOf(room.region) * SEGMENT);
    c.send({ t: 'joined', code: room.code, id: c.id, slot, lan: this.lan() });
    this.announce(room);
  }

  private place(c: Client, base: number) {
    c.state = spawn(c.slot, base);
    c.movedAt = c.respawnedAt = this.now();
    c.bikeBudget = c.footBudget = 0;
  }

  private announce(room: Room) {
    const list = room.clients.map((o) => ({ id: o.id, name: o.name, slot: o.slot, host: o === room.host }));
    for (const o of room.clients) o.send({ t: 'players', list });
  }

  /** The server decides whether a move is possible; impossible ones are sent back. */
  private move(c: Client, raw: unknown) {
    const s = clean(raw);
    if (!s) return;
    const prev = c.state, dt = Math.max(0, this.now() - c.movedAt);
    c.movedAt = this.now();
    // Distance allowance grows with time and is capped, so a lag spike is fine but a teleport is not.
    c.bikeBudget = Math.min(52, c.bikeBudget + 45 * dt);
    c.footBudget = Math.min(6, c.footBudget + 6 * dt);
    const bike = Math.hypot(s.bx - prev.bx, s.bz - prev.bz), foot = Math.hypot(s.x - prev.x, s.z - prev.z);
    const onBike = s.mode !== 'walking';
    const parkedMoved = s.mode === 'walking' && prev.mode === 'walking' && bike > 0.5;
    const bad = bike > c.bikeBudget + 1.5 || parkedMoved
      || (onBike ? Math.hypot(s.x - s.bx, s.z - s.bz) > 3 : foot > c.footBudget + 2.5);
    if (bad) return c.send({ t: 'correct', s: prev });
    c.bikeBudget = Math.max(0, c.bikeBudget - bike);
    if (!onBike) c.footBudget = Math.max(0, c.footBudget - foot);
    c.state = s;
  }

  /** Time, weather and traffic are run here, so every player in a room sees the same world. */
  tick(dt: number) {
    for (const room of this.rooms.values()) {
      room.hour = advance(room.hour, dt);
      stepWeather(room.weather, dt);
      const people = room.clients.flatMap((c) => [{ x: c.state.bx, z: c.state.bz },
        ...(c.state.mode === 'walking' ? [{ x: c.state.x, z: c.state.z }] : [])]);
      stepTraffic(room.traffic, people, dt);
      const msg: ServerMsg = { t: 'snap', region: room.region, hour: room.hour, weather: room.weather,
        players: room.clients.map((c) => [c.id, c.state]),
        cars: room.traffic.map((v) => [v.z, v.speed, v.honk]) };
      for (const c of room.clients) c.send(msg);
    }
  }
}
