/** Line icons drawn for this game, on a 24 x 24 grid. */
const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  ride: 'M6 20a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM18 20a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM6 16.5l4-6h5l3 6M10 10.500h-3M15 10.500l-1-4h3',
  horn: 'M4 10v4h3l7 4V6l-7 4zM17 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  view: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  run: 'M14 6a1.800 1.800 0 1 0 0-3.600 1.800 1.800 0 0 0 0 3.600zM6 12l4-4 4 1 2 4 3 1M13 10l-2 5 4 2v5M11 15l-3 3H4',
  fuel: 'M5 21V4h9v17M3 21h13M7 7h5v4H7zM14 9h3v8a1.500 1.500 0 0 0 3 0V8l-3-3',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5.600 5.600l3.600 3.600M14.800 14.800l3.600 3.600M18.400 5.600l-3.600 3.600M9.200 14.800l-3.600 3.600',
  flag: 'M5 22V3M5 4h13l-3 4 3 4H5',
  garage: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 17a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  close: 'M6 6l12 12M18 6L6 18',
  bike: 'M14.700 6.300a4 4 0 0 0-5.300 5.200L3 18l3 3 6.500-6.400a4 4 0 0 0 5.200-5.300l-2.600 2.600-2.500-.5-.5-2.500z',
  food: 'M7 3v7a2 2 0 0 0 2 2v9M11 3v7a2 2 0 0 1-2 2M9 3v6M17 21V3c-3 2-3 8 0 10',
  water: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  energy: 'M13 2L5 14h6l-1 8 8-12h-6z',
} as const;
export type Icon = keyof typeof PATHS;
export const icon = (name: Icon) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
/** Fills every element marked data-icon. */
export const drawIcons = (root: ParentNode = document) =>
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon as Icon)));
