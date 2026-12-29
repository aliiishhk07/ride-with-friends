/** Player preferences, remembered in this browser. */
export const OPTIONS = {
  steer: ['Normal', 'Soft'], size: ['Medium', 'Large', 'Small'], help: ['Hide', 'Show'], fps: ['Hide', 'Show'],
} as const;
export type Settings = { [K in keyof typeof OPTIONS]: (typeof OPTIONS)[K][number] };

export function setupSettings(changed: (s: Settings) => void) {
  const s = Object.fromEntries(Object.entries(OPTIONS).map(([k, v]) => [k, v[0]])) as Settings;
  try {
    const saved = JSON.parse(localStorage.getItem('rwf-settings') ?? '{}') as Record<string, string>;
    for (const k of Object.keys(OPTIONS) as (keyof Settings)[])
      if ((OPTIONS[k] as readonly string[]).includes(saved[k])) Object.assign(s, { [k]: saved[k] });
  } catch { /* storage may be unavailable */ }
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-set]');
  const show = () => {
    buttons.forEach((b) => (b.textContent = s[b.dataset.set as keyof Settings]));
    changed(s);
  };
  buttons.forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.set as keyof Settings, list = OPTIONS[k] as readonly string[];
    Object.assign(s, { [k]: list[(list.indexOf(s[k]) + 1) % list.length] });
    try { localStorage.setItem('rwf-settings', JSON.stringify(s)); } catch { /* fine */ }
    show();
  }));
  show();
  return s;
}
