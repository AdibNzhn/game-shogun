/**
 * All sound, made on the spot with the Web Audio API: chiptune effects, and
 * ambient music improvised from an in-scale koto, a breathy flute and a drum.
 */
export type SfxName =
  | 'click' | 'build' | 'coin' | 'deny' | 'level' | 'goal' | 'page' | 'bell'
  | 'clash' | 'arrow' | 'gun' | 'hoof' | 'fall' | 'gate' | 'horn' | 'skill' | 'win' | 'loss';

type Mood = 'village' | 'battle';

/** Miyako-bushi: root, flat second, fourth, fifth, flat sixth. */
const SCALE = [0, 1, 5, 7, 8];
const note = (root: number, step: number): number => root * Math.pow(2, (SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

class Audio {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private nextBeat = 0;
  private beat = 0;
  private melody = 7;
  private lastPlayed = new Map<SfxName, number>();
  private mood: Mood = 'village';
  private sfxOn = true;
  private musicOn = false;

  /** Browsers only allow sound after a click or key press; call this from one. */
  unlock(): void {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.32;
      this.sfxBus.connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      this.musicBus.connect(ctx.destination);
      const echo = ctx.createDelay(1);
      echo.delayTime.value = 0.34;
      const fade = ctx.createGain();
      fade.gain.value = 0.28;
      this.musicBus.connect(echo).connect(fade).connect(echo);
      fade.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    // A refusal here only means the browser wants another click first.
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    this.applyMusic();
  }

  configure(options: { sfx: boolean; music: boolean }): void {
    this.sfxOn = options.sfx;
    this.musicOn = options.music;
    this.applyMusic();
  }

  setMood(mood: Mood): void {
    this.mood = mood;
  }

  private applyMusic(): void {
    if (!this.ctx || !this.musicBus) return;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.2 : 0, this.ctx.currentTime, 0.4);
    if (this.musicOn && this.timer === null) {
      this.nextBeat = this.ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.schedule(), 120);
    } else if (!this.musicOn && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  // -------------------------------------------------------------- building blocks

  private tone(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number, bus = this.sfxBus): void {
    const ctx = this.ctx as AudioContext;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(bus as GainNode);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  private hiss(cutoff: number, kind: BiquadFilterType, at: number, length: number, volume: number, bus = this.sfxBus): void {
    const ctx = this.ctx as AudioContext;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = this.noise;
    filter.type = kind;
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(bus as GainNode);
    src.start(at, Math.random() * 0.5, length + 0.02);
  }

  // -------------------------------------------------------------- effects

  play(name: SfxName): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // A crowd of identical sounds at once is only noise.
    const rest = name === 'clash' || name === 'arrow' || name === 'gun' || name === 'gate' ? 0.07 : name === 'coin' ? 0.12 : 0.03;
    if (t - (this.lastPlayed.get(name) ?? -1) < rest) return;
    this.lastPlayed.set(name, t);
    const chord = (steps: number[], every: number, length: number, type: OscillatorType = 'square', volume = 0.22): void =>
      steps.forEach((s, i) => this.tone(type, note(392, s), note(392, s), t + i * every, length, volume));
    switch (name) {
      case 'click': return this.tone('square', 660, 880, t, 0.04, 0.12);
      case 'page': return this.hiss(2600, 'bandpass', t, 0.09, 0.25);
      case 'deny': return this.tone('square', 196, 130, t, 0.16, 0.18);
      case 'build':
        for (let i = 0; i < 3; i++) { this.hiss(900, 'lowpass', t + i * 0.09, 0.06, 0.7); this.tone('triangle', 220, 110, t + i * 0.09, 0.07, 0.4); }
        return;
      case 'coin': this.tone('square', 988, 988, t, 0.05, 0.1); return this.tone('square', 1319, 1319, t + 0.05, 0.13, 0.1);
      case 'level': return chord([0, 2, 3, 5], 0.07, 0.14);
      case 'goal': return chord([0, 2, 3, 5, 7, 8], 0.09, 0.3, 'triangle', 0.4);
      case 'bell': this.tone('sine', 880, 876, t, 1.4, 0.3); return this.tone('sine', 1326, 1320, t, 0.9, 0.12);
      case 'clash': this.hiss(5200, 'highpass', t, 0.06, 0.28); return this.tone('square', 1500 + Math.random() * 900, 900, t, 0.05, 0.07);
      case 'arrow': return this.hiss(3200 + Math.random() * 900, 'bandpass', t, 0.12, 0.3);
      case 'gun': this.hiss(1300, 'lowpass', t, 0.32, 1); return this.tone('triangle', 130, 40, t, 0.2, 0.6);
      case 'hoof': this.tone('triangle', 150, 60, t, 0.07, 0.6); return this.tone('triangle', 170, 70, t + 0.09, 0.07, 0.6);
      case 'fall': return this.tone('sawtooth', 240, 70, t, 0.18, 0.1);
      case 'gate': this.hiss(500, 'lowpass', t, 0.16, 0.9); return this.tone('triangle', 90, 45, t, 0.18, 0.7);
      case 'horn': this.tone('sawtooth', 174, 180, t, 0.5, 0.12); this.tone('sawtooth', 233, 240, t + 0.42, 0.8, 0.12); return this.tone('triangle', 117, 120, t + 0.42, 0.8, 0.3);
      case 'skill': this.tone('square', 300, 1300, t, 0.2, 0.14); return this.hiss(3000, 'highpass', t + 0.06, 0.25, 0.22);
      case 'win': return chord([0, 3, 5, 8, 10, 13], 0.12, 0.4, 'triangle', 0.42);
      case 'loss': return chord([5, 4, 3, 1, 0], 0.2, 0.45, 'triangle', 0.35);
    }
  }

  // -------------------------------------------------------------- music

  private pluck(freq: number, at: number, volume: number): void {
    this.tone('triangle', freq * 1.006, freq, at, 1.5, volume, this.musicBus);
    this.tone('square', freq * 2, freq * 2, at, 0.12, volume * 0.12, this.musicBus);
  }

  private flute(freq: number, at: number, length: number): void {
    const ctx = this.ctx as AudioContext;
    const osc = ctx.createOscillator();
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(freq * 0.97, at);
    osc.frequency.linearRampToValueAtTime(freq, at + 0.18);
    wobble.frequency.value = 4.6;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(freq * 0.011, at + length * 0.6);
    wobble.connect(depth).connect(osc.frequency);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.26, at + 0.25);
    gain.gain.linearRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.musicBus as GainNode);
    for (const o of [osc, wobble]) {
      o.start(at);
      o.stop(at + length + 0.05);
    }
    this.hiss(freq * 2, 'bandpass', at, length * 0.7, 0.05, this.musicBus);
  }

  private drum(at: number, volume: number): void {
    this.tone('sine', 118, 46, at, 0.42, volume, this.musicBus);
    this.hiss(420, 'lowpass', at, 0.09, volume * 0.5, this.musicBus);
  }

  /** Queue whatever falls in the next moments. Notes wander by small steps and rest often. */
  private schedule(): void {
    const ctx = this.ctx as AudioContext;
    if (this.nextBeat < ctx.currentTime - 1) this.nextBeat = ctx.currentTime;
    while (this.nextBeat < ctx.currentTime + 0.4) {
      const at = this.nextBeat;
      const war = this.mood === 'battle';
      const step = this.beat % 16;
      if (war) {
        if ([0, 3, 6, 8, 11, 12, 14].includes(step)) this.drum(at, step % 8 === 0 ? 0.95 : 0.5);
        if (step % 2 === 0 && Math.random() < 0.6) this.pluck(note(146.8, (this.melody += Math.floor(Math.random() * 3) - 1)), at, 0.4);
      } else {
        const phrase = Math.floor(this.beat / 16) % 4;
        if (step % 4 === 0 ? Math.random() < 0.85 : Math.random() < 0.28) {
          this.melody += Math.floor(Math.random() * 5) - 2;
          this.pluck(note(146.8, this.melody), at, 0.42);
        }
        if (step === 0) this.pluck(note(73.4, phrase % 2 ? 3 : 0), at, 0.5);
        if (step === 8 && phrase % 2 === 1) this.flute(note(293.7, [5, 3, 2, 7][Math.floor(Math.random() * 4)]), at, 2.4);
        if (step === 0 && phrase === 0) this.drum(at, 0.3);
      }
      if (this.melody < 2) this.melody = 5;
      if (this.melody > 14) this.melody = 10;
      this.beat++;
      this.nextBeat += war ? 0.17 : 0.3;
    }
  }
}

export const audio = new Audio();
