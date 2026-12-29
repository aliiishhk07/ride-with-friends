/** The highway runs through these in order, each one SEGMENT metres long. */
export type Region = 'gujarat' | 'rajasthan' | 'ghati' | 'manali' | 'kashmir' | 'ladakh';
export const REGIONS: readonly Region[] = ['gujarat', 'rajasthan', 'ghati', 'manali', 'kashmir', 'ladakh'];
export const REGION_NAMES: Record<Region, string> = {
  gujarat: 'Gujarat', rajasthan: 'Rajasthan (Jaipur)', ghati: 'Seema Ghati (border pass)', manali: 'Manali', kashmir: 'Kashmir', ladakh: 'Ladakh (dirt trails)',
};

export interface Theme {
  desert: boolean; snow: boolean; soil: number[]; grass: number; walls: number[]; dhaba: [string, string];
  trees: number; tree: 'mixed' | 'pine' | 'chinar';
  width: number;                 // drivable distance either side of the map's middle line
  haze: number;                  // share of the normal viewing distance
  hills: { left: number; right: number; tall: number; snowline: number; colors: [number, number, number, number] };
}

const GREEN_HILLS: [number, number, number, number] = [0x877a45, 0x46602c, 0x8a6d55, 0x5b4a40];

/** How one stretch differs from another. Road and stations are the same everywhere. */
export const THEMES: Record<Region, Theme> = {
  gujarat: {
    desert: false, snow: false, soil: [1.3, 1.13, 0.86], grass: 0.92,
    walls: [0xe9d8a6, 0xd98c5f, 0x8fb8c9, 0xf1efe6, 0xc9a0b4, 0xb7cfa0],
    dhaba: ['KATHIYAWADI DHABA', 'Rotlo • Sev Tameta • Chaas'], trees: 1, tree: 'mixed', width: 120, haze: 1,
    hills: { left: 104, right: 104, tall: 1, snowline: 999, colors: GREEN_HILLS },
  },
  rajasthan: {
    desert: true, snow: false, soil: [1.7, 1.28, 0.8], grass: 0.12,
    walls: [0xd9806a, 0xe39a78, 0xd9a85c, 0xe8c48a, 0xc96f5c, 0xf0d9b0],
    dhaba: ['MARWARI DHABA', 'Dal Baati • Ker Sangri • Lassi'], trees: 0.3, tree: 'mixed', width: 120, haze: 1,
    hills: { left: 104, right: 104, tall: 1, snowline: 999, colors: [0xc99a62, 0xb08a55, 0xa86f4c, 0x86563c] },
  },
  ghati: {
    desert: false, snow: false, soil: [1.1, 1.05, 0.85], grass: 0.95,
    walls: [0xb9a58a, 0xcdbb9c, 0xa58e74],
    dhaba: ['GHATI DHABA', 'Chai • Maggi • Parantha'], trees: 0.8, tree: 'mixed', width: 48, haze: 0.9,
    hills: { left: 50, right: 128, tall: 1.35, snowline: 999, colors: GREEN_HILLS },
  },
  manali: {
    desert: false, snow: true, soil: [2.1, 2.45, 3.0], grass: 0,
    walls: [0x8a6248, 0xa07858, 0xd8cdbb, 0x6f7f8c],
    dhaba: ['HIMACHALI DHABA', 'Siddu • Thukpa • Chai'], trees: 1, tree: 'pine', width: 48, haze: 0.65,
    hills: { left: 50, right: 52, tall: 1.6, snowline: 14, colors: [0x55635a, 0x35503f, 0x6a6468, 0x4a4648] },
  },
  kashmir: {
    desert: false, snow: false, soil: [0.8, 1.15, 0.7], grass: 1,
    walls: [0x9a6a4a, 0xd9c7a7, 0xb5523b, 0xe8e2d4],
    dhaba: ['KASHMIRI KAHWA', 'Kahwa • Noon Chai • Kulcha'], trees: 0.75, tree: 'chinar', width: 70, haze: 0.95,
    hills: { left: 90, right: 175, tall: 1.55, snowline: 46, colors: [0x6d7a46, 0x3f5c33, 0x77707a, 0x55505c] },
  },
  ladakh: {
    desert: false, snow: false, soil: [1.55, 1.3, 1.02], grass: 0,
    walls: [0xf2eee4, 0xe6dccb, 0xc9a27a],
    dhaba: ['LADAKH CAFE', 'Butter Tea • Momos • Thukpa'], trees: 0.04, tree: 'mixed', width: 100, haze: 1,
    hills: { left: 102, right: 102, tall: 1.7, snowline: 34, colors: [0xa88a63, 0x8f7350, 0x8a7768, 0x5f5049] },
  },
};
