export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Off while a menu is open during multiplayer, where the world keeps running. */
  enabled = true;
  /** Phone joystick, -1..1, positive = left like `turn`. */
  stick = 0;
  /** Joystick forwards (+) and back, used on foot. */
  stickY = 0;
  /** Below 1 gives gentler steering. */
  steering = 1;

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
  }

  /** On-screen buttons act as these keys. */
  press(code: string) { this.pressed.add(code); this.down.add(code); }
  release(code: string) { this.down.delete(code); }

  held(...codes: string[]) { return this.enabled && codes.some((c) => this.down.has(c)); }
  /** True once per physical key press. */
  take(code: string) { return this.pressed.delete(code) && this.enabled; }
  endFrame() { this.pressed.clear(); }
  clear() { this.down.clear(); this.pressed.clear(); this.stick = this.stickY = 0; }

  get forward() { return this.held('KeyW', 'ArrowUp'); }
  get back() { return this.held('KeyS', 'ArrowDown'); }
  /** -1 = right, +1 = left (matches a positive yaw). */
  get turn() {
    if (!this.enabled) return 0;
    const keys = (this.held('KeyA', 'ArrowLeft') ? 1 : 0) - (this.held('KeyD', 'ArrowRight') ? 1 : 0);
    return Math.max(-1, Math.min(1, keys + this.stick)) * this.steering;
  }
}
