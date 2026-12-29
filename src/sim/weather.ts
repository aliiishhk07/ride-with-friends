export type WeatherKind = 'sunny' | 'cloudy' | 'rain' | 'fog';
export interface Weather { kind: WeatherKind; left: number; cloud: number; rain: number; fog: number; wet: number; seed: number }

const TARGET: Record<WeatherKind, [cloud: number, rain: number, fog: number]> = {
  sunny: [0, 0, 0], cloudy: [0.7, 0, 0.05], rain: [1, 1, 0.2], fog: [0.5, 0, 1],
};
const ORDER: WeatherKind[] = ['sunny', 'cloudy', 'rain', 'fog'];

export const newWeather = (): Weather => ({ kind: 'sunny', left: 120, cloud: 0, rain: 0, fog: 0, wet: 0, seed: 5 });

export function setWeather(w: Weather, kind: WeatherKind) {
  w.kind = kind;
  w.seed = (w.seed * 16807) % 2147483647;
  w.left = 90 + (w.seed % 90);
}
export const nextWeather = (w: Weather) => setWeather(w, ORDER[(ORDER.indexOf(w.kind) + 1) % ORDER.length]);

export function stepWeather(w: Weather, dt: number) {
  if ((w.left -= dt) <= 0) {
    const others = ORDER.filter((k) => k !== w.kind);
    // Sunny spells are the most common.
    const pick = w.kind !== 'sunny' && w.seed % 2 === 0 ? 'sunny' : others[w.seed % others.length];
    setWeather(w, pick);
  }
  const [c, r, f] = TARGET[w.kind];
  const toward = (v: number, t: number) => v + Math.sign(t - v) * Math.min(Math.abs(t - v), 0.25 * dt);
  w.cloud = toward(w.cloud, c);
  w.rain = toward(w.rain, r);
  w.fog = toward(w.fog, f);
  // Roads get wet in about 20 s of rain and take a minute to dry.
  w.wet = Math.min(1, Math.max(0, w.wet + (w.rain > 0.5 ? dt / 20 : -dt / 60)));
}
export const gripFactor = (w: Weather) => 1 - 0.35 * w.wet;
