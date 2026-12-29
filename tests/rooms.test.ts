import { describe, expect, it } from 'vitest';
import { Hub, type Client } from '../server/rooms';
import { MAX_PLAYERS, type ServerMsg } from '../src/net/protocol';
import { socketUrl } from '../src/net/client';

function setup() {
  let time = 100;
  const hub = new Hub(() => [], () => time);
  const join = (code?: string) => {
    const inbox: ServerMsg[] = [];
    const c = hub.connect((m) => inbox.push(structuredClone(m)));
    hub.handle(c, code ? { t: 'join', name: 'B', code } : { t: 'create', name: 'A' });
    return { c, inbox, last: <T extends ServerMsg['t']>(t: T) => inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined };
  };
  return { hub, join, wait: (s: number) => (time += s) };
}
const code = (c: Client) => c.room!.code;

describe('rooms', () => {
  it('creates a private room, lets a friend join with the code and lists both', () => {
    const { join } = setup(), a = join(), b = join(code(a.c).toLowerCase());
    expect(code(a.c)).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(a.last('players')!.list.map((p) => p.host)).toEqual([true, false]);
    expect(b.c.slot).toBe(1);
    // Side by side, far enough apart not to collide, and each can walk to their own bike.
    expect(Math.hypot(a.c.state.bx - b.c.state.bx, a.c.state.bz - b.c.state.bz)).toBeGreaterThan(1.3);
  });
  it('rejects wrong codes, drops a guesser and limits room size', () => {
    const { hub, join } = setup(), a = join();
    const x = hub.connect(() => {});
    const results = Array.from({ length: 5 }, () => hub.handle(x, { t: 'join', name: 'x', code: 'ZZZZZZ' }));
    expect(results).toEqual([true, true, true, true, false]);
    for (let i = 1; i < MAX_PLAYERS; i++) join(code(a.c));
    expect(join(code(a.c)).last('error')!.message).toBe('Room is full');
  });
  it('only the host can close; host role passes on when the host leaves', () => {
    const { hub, join } = setup(), a = join(), b = join(code(a.c)), c = join(code(a.c));
    hub.handle(b.c, { t: 'close' });
    expect(hub.rooms.size).toBe(1);
    hub.handle(a.c, { t: 'leave' });
    expect(b.c.room!.host).toBe(b.c);
    hub.handle(b.c, { t: 'close' });
    expect(c.last('closed')).toBeTruthy();
    expect(hub.rooms.size).toBe(0);
  });
  it('accepts normal riding and sends back teleports and bad numbers', () => {
    const { hub, join, wait } = setup(), a = join();
    const s = { ...a.c.state };
    wait(1); hub.handle(a.c, { t: 'state', s: { ...s, mode: 'mounting' } });   // too far from the bike
    expect(a.last('correct')).toBeTruthy();
    const near = { ...s, x: s.bx + 1, z: s.bz };
    wait(2); hub.handle(a.c, { t: 'state', s: near });
    let ride = { ...near, mode: 'riding' as const, x: s.bx, z: s.bz };
    for (let i = 0; i < 40; i++) {
      wait(0.05);
      ride = { ...ride, bz: ride.bz + 1.4, z: ride.bz + 1.4, v: 28 };
      hub.handle(a.c, { t: 'state', s: ride });
    }
    expect(a.c.state.bz).toBeCloseTo(s.bz + 56);
    wait(0.05); hub.handle(a.c, { t: 'state', s: { ...ride, bz: 300, z: 300 } });
    expect(a.c.state.bz).toBeCloseTo(s.bz + 56);
    hub.handle(a.c, { t: 'state', s: { ...ride, bx: NaN } });
    hub.handle(a.c, { t: 'state', s: { ...ride, v: 500 } });
    expect(a.c.state.v).toBe(28);
  });
  it('sends both players one shared world, which only the host can change', () => {
    const { hub, join } = setup(), a = join(), b = join(code(a.c));
    hub.handle(b.c, { t: 'world', skipHours: true });
    hub.tick(0.05);
    expect(b.last('snap')!.hour).toBeLessThan(10);
    hub.handle(a.c, { t: 'world', skipHours: true, nextWeather: true });
    hub.tick(0.05);
    expect(a.last('snap')!.cars).toEqual(b.last('snap')!.cars);
    expect(b.last('snap')!.hour).toBeGreaterThan(12);
    expect(b.last('snap')!.weather.kind).toBe('cloudy');
    expect(b.last('snap')!.players).toHaveLength(2);
  });
  it('builds the right socket address', () => {
    expect(socketUrl('192.168.1.5:8080')).toBe('ws://192.168.1.5:8080/ws');
    expect(socketUrl('https://abc.trycloudflare.com/?room=X')).toBe('wss://abc.trycloudflare.com/ws');
    expect(socketUrl('abc.onrender.com')).toBe('wss://abc.onrender.com/ws');
  });
});
