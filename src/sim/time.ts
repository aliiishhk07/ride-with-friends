/** Game clock. One full day takes DAY_SECONDS of real time. */
export const DAY_SECONDS = 480;
export const advance = (hour: number, dt: number) => (hour + (dt * 24) / DAY_SECONDS) % 24;
/** 0 in full day, 1 in full night, smooth over dawn (5–7) and dusk (18–20). */
export function darkness(hour: number) {
  const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (hour - a) / (b - a)));
  return hour < 12 ? 1 - ramp(5, 7) : ramp(18, 20);
}
export const clockText = (h: number) =>
  `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
export const dayPart = (h: number) =>
  h >= 5 && h < 12 ? 'Morning' : h >= 12 && h < 17 ? 'Afternoon' : h >= 17 && h < 20 ? 'Evening' : 'Night';
