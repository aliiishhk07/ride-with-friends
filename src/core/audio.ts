import { clamp } from './math';

/** Engine pitch in Hz. Kept well above the sub-audio range, where raw waves sound like crackle. */
export const engineHz = (rpm: number) => 30 + rpm / 45;

/** Builds the synth on any audio context, so tests can render it offline and measure it. */
export function buildSynth(ctx: BaseAudioContext, enabled: boolean) {
  // A limiter on the way out keeps engine + horn + wind from ever clipping.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 12;
  limiter.connect(ctx.destination);
  const gain = (value: number, to: AudioNode) => {
    const g = ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const lowpass = (freq: number, to: AudioNode) => {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    f.Q.value = 0.5;
    f.connect(to);
    return f;
  };
  const osc = (type: OscillatorType, freq: number, to: AudioNode) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(to);
    o.start();
    return o;
  };
  const master = gain(enabled ? 1 : 0, limiter);
  const engine = gain(0, master);
  const filter = lowpass(500, engine);
  const oscs = [
    osc('triangle', engineHz(1200), filter),
    osc('sine', engineHz(1200) * 2, gain(0.4, filter)),
    osc('sawtooth', engineHz(1200), gain(0.18, filter)),
  ];
  const horn = gain(0, master);
  const hornTone = lowpass(1600, horn);
  osc('triangle', 392, hornTone);
  osc('triangle', 494, hornTone);
  const traffic = gain(0, master);
  osc('triangle', 310, lowpass(900, traffic));

  // Looping soft noise for wind. The end is cross-faded into the start so the loop has no click.
  const len = ctx.sampleRate * 2, fade = Math.floor(ctx.sampleRate * 0.05);
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < len; i++) data[i] = prev += (Math.random() * 2 - 1 - prev) * 0.08;
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    data[len - fade + i] = data[len - fade + i] * (1 - k) + data[i] * k;
  }
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.loopStart = fade / ctx.sampleRate;
  const wind = gain(0, master);
  src.connect(lowpass(700, wind));
  src.start();
  const rain = gain(0, master);
  const hiss = ctx.createBiquadFilter();
  hiss.type = 'highpass';
  hiss.frequency.value = 900;
  src.connect(hiss).connect(rain);
  return { master, engine, filter, oscs, horn, traffic, wind, rain };
}

/** All sound is synthesised with Web Audio, so there are no audio files to licence or download. */
export class Sound {
  enabled = true;
  private ctx?: AudioContext;
  private s?: ReturnType<typeof buildSynth>;

  /** Must be called from a click: browsers block audio before that. */
  start() {
    if (this.ctx) return void this.ctx.resume();
    this.ctx = new AudioContext({ latencyHint: 'balanced' });   // a larger buffer avoids dropouts on slow PCs
    this.s = buildSynth(this.ctx, this.enabled);
  }

  suspend() { void this.ctx?.suspend(); }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.s?.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx!.currentTime, 0.02);
  }

  update(on: boolean, rpm: number, throttle: boolean, speed: number, horn: boolean, trafficHorn: number, rain: number) {
    if (!this.ctx || !this.s) return;
    const t = this.ctx.currentTime, hz = engineHz(rpm), s = this.s;
    s.oscs.forEach((o, i) => o.frequency.setTargetAtTime(i === 1 ? hz * 2 : hz, t, 0.06));
    s.filter.frequency.setTargetAtTime(350 + rpm * 0.1 + (throttle ? 250 : 0), t, 0.08);
    s.engine.gain.setTargetAtTime(on ? (throttle ? 0.2 : 0.11) : 0, t, 0.1);
    s.wind.gain.setTargetAtTime(clamp(Math.abs(speed) / 30, 0, 1) ** 2 * 0.5, t, 0.2);
    s.horn.gain.setTargetAtTime(horn ? 0.12 : 0, t, 0.02);
    s.traffic.gain.setTargetAtTime(trafficHorn * 0.1, t, 0.02);
    s.rain.gain.setTargetAtTime(rain * 0.35, t, 0.3);
  }

  get debug() {
    const s = this.s;
    return { state: this.ctx?.state, hz: s?.oscs[0].frequency.value, engine: s?.engine.gain.value,
      horn: s?.horn.gain.value, master: s?.master.gain.value };
  }
}
