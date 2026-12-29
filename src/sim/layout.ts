import { REGIONS } from '../world/themes';
// World layout shared by physics and rendering. Units are metres.
// Divided highway: a 2 m central strip, four 3.5 m lanes each way and a 2 m paved shoulder.
export const MEDIAN_HALF = 1;
export const LANE_WIDTH = 3.5;
export const LANES = 4;
export const ROAD_HALF_WIDTH = 17;
/** How much further from the centre roadside things stand than they did beside the old two-lane road. */
export const SHIFT = ROAD_HALF_WIDTH - 3.5;
/** Centre of lane `i` (0 = next to the median) measured from the road centre. */
export const laneOffset = (i: number) => MEDIAN_HALF + LANE_WIDTH * (i + 0.5);
/** Each region is one stretch of the highway; stretch `i` is centred on z = i * SEGMENT. */
export const SEGMENT = 800;
export const WORLD_HALF_LENGTH = SEGMENT / 2;
export const MAP_END = WORLD_HALF_LENGTH + (REGIONS.length - 1) * SEGMENT;
export const segmentAt = (z: number) => Math.min(REGIONS.length - 1, Math.max(0, Math.round(z / SEGMENT)));
export const regionAt = (z: number) => REGIONS[segmentAt(z)];
/** Distance from the middle of the stretch containing `z`. */
export const localZ = (z: number) => z - segmentAt(z) * SEGMENT;
/** The copy of `z` (repeating every stretch) closest to `ref`. */
export const nearestCopy = (z: number, ref: number) => z + SEGMENT * Math.round((ref - z) / SEGMENT);

// The bends repeat twice in every stretch, so the stretches join without a step.
const BEND = (Math.PI * 4) / SEGMENT, SWING = 12;
export const roadCenterX = (z: number) => SWING * Math.sin(z * BEND);
export const roadHeading = (z: number) => Math.atan(SWING * BEND * Math.cos(z * BEND));

export type Surface = 'road' | 'dirt';
/** Paved forecourts (petrol pump, garage) on the +X side of the road, by their z position. */
const FORECOURTS = [232, -165];
export const surfaceAt = (x: number, z: number): Surface => {
  const lateral = (x - roadCenterX(z)) * Math.cos(roadHeading(z));
  if (Math.abs(lateral) <= ROAD_HALF_WIDTH) return 'road';
  return lateral > 0 && lateral < 14 + SHIFT && FORECOURTS.some((f) => Math.abs(localZ(z) - f) < 9) ? 'road' : 'dirt';
};
