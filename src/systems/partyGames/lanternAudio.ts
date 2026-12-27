/**
 * Dedicated Web Audio atmosphere engine for 《雨夜守灯 · Penjaga Lentera》.
 * Strictly zero jump-scares or harsh screeches:
 * - Soft continuous tropical rain (filtered pink/brown noise + gentle eaves droplets)
 * - Regular antique pendulum clock tick-tock
 * - Faint Javanese gamelan (Pelog-inspired) & windchime overtones
 * - Signature 3-second sudden silence drop on key puzzle breakthroughs
 * - Smooth transition to warm golden morning piano + gamelan harmony at the ending
 */
export class LanternAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private tickTimer: number | null = null;
  private chimeTimer: number | null = null;
  private dropTimer: number | null = null;
  private endingTimer: number | null = null;
  private silenceRestoreTimer: number | null = null;

  private active = false;
  private muted = false;
  private isEnding = false;
  private isSilenced = false;
  private tickParity = false;
  private endingStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 1;
      this.ambientGain.connect(this.masterGain);

      this.setupRain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createRainBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
      b6 = w * 0.115926;
    }
    return buffer;
  }

  private setupRain(ctx: AudioContext): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createRainBuffer(ctx, 5);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 340;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1650;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain!);
    src.start();
    this.rainSource = src;
  }

  public start(): void {
    this.active = true;
    this.isEnding = false;
    this.isSilenced = false;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.ambientGain?.gain.cancelScheduledValues(now);
    this.ambientGain?.gain.setValueAtTime(this.ambientGain.gain.value, now);
    this.ambientGain?.gain.linearRampToValueAtTime(1, now + 0.6);

    this.rainGain?.gain.cancelScheduledValues(now);
    this.rainGain?.gain.setValueAtTime(this.rainGain.gain.value, now);
    this.rainGain?.gain.linearRampToValueAtTime(0.32, now + 1.4);

    this.clearLoops();
    this.tickTimer = window.setInterval(() => this.playClockTick(), 1000);
    this.dropTimer = window.setInterval(() => {
      if (Math.random() < 0.62) this.playRainDrop();
    }, 1150);
    this.chimeTimer = window.setInterval(() => {
      if (Math.random() < 0.58) this.playGamelanWhisper();
    }, 4600);
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.08);
  }

  private clearLoops(): void {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    if (this.chimeTimer !== null) window.clearInterval(this.chimeTimer);
    if (this.dropTimer !== null) window.clearInterval(this.dropTimer);
    if (this.endingTimer !== null) window.clearInterval(this.endingTimer);
    if (this.silenceRestoreTimer !== null) window.clearTimeout(this.silenceRestoreTimer);
    this.tickTimer = null;
    this.chimeTimer = null;
    this.dropTimer = null;
    this.endingTimer = null;
    this.silenceRestoreTimer = null;
  }

  /** Soft wooden pendulum wall clock tick-tock */
  private playClockTick(): void {
    if (!this.active || this.isEnding || this.isSilenced || this.muted || !this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.tickParity = !this.tickParity;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = this.tickParity ? 760 : 590;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.032);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = this.tickParity ? 1120 : 880;
    bp.Q.value = 3.2;

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Occasional soft raindrop hitting bamboo / ceramic eaves */
  private playRainDrop(): void {
    if (!this.active || this.isEnding || this.isSilenced || this.muted || !this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const f = 980 + Math.random() * 620;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.68, now + 0.09);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018 + Math.random() * 0.014, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(g);
    g.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Faint hauntingly warm Pelog-like bronze gamelan / windchime overtone */
  private playGamelanWhisper(): void {
    if (!this.active || this.isEnding || this.isSilenced || this.muted || !this.ctx || !this.ambientGain) return;
    // Soft Pelog bem subset (D4, Eb4, G4, A4, Bb4, D5)
    const freqs = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33];
    const f = freqs[Math.floor(Math.random() * freqs.length)];
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(f, now);
    osc2.frequency.setValueAtTime(f * 2.008, now); // gentle bronze shimmer detune

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.036, now + 0.08);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.012, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.ambientGain);
    g2.connect(this.ambientGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 3.5);
    osc2.stop(now + 1.8);
  }

  /**
   * Signature psychological space: rain, clock ticks, and chimes drop to stillness for 3 seconds,
   * then swell warmly back in (unless transitioning into the morning ending).
   */
  public triggerSilenceDrop(durationMs = 3000, goToEndingAfter = false): void {
    const ctx = this.ensureContext();
    this.isSilenced = true;
    if (this.silenceRestoreTimer !== null) window.clearTimeout(this.silenceRestoreTimer);

    if (ctx && this.ambientGain) {
      const now = ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(0.0001, now + 0.09);

      // One resonant soft low bronze bell fading into the silence
      if (!this.muted) {
        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(220, now);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(0.08, now + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
        bell.connect(bg);
        bg.connect(this.masterGain!);
        bell.start(now);
        bell.stop(now + 2.0);
      }
    }

    this.silenceRestoreTimer = window.setTimeout(() => {
      this.silenceRestoreTimer = null;
      this.isSilenced = false;
      if (!this.active) return;
      if (goToEndingAfter) {
        this.switchToMorningHarmony();
      } else if (this.ctx && this.ambientGain && !this.isEnding) {
        const now = this.ctx.currentTime;
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setValueAtTime(0.0001, now);
        this.ambientGain.gain.linearRampToValueAtTime(0.95, now + 1.8);
      }
    }, durationMs);
  }

  /** Transition audio smoothly into gentle warm sunrise piano + gamelan harmony */
  public switchToMorningHarmony(): void {
    this.isEnding = true;
    this.isSilenced = false;
    this.clearLoops();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (this.rainGain) {
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setValueAtTime(this.rainGain.gain.value, now);
      this.rainGain.gain.linearRampToValueAtTime(0.0001, now + 1.6);
    }
    if (this.ambientGain) {
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(0.0001, now + 1.2);
    }

    // Warm D major / Slendro-inspired sunrise progression
    const chords: number[][] = [
      [293.66, 369.99, 440.0, 587.33], // Dmaj
      [246.94, 369.99, 440.0, 587.33], // Bm7sus
      [196.0, 293.66, 392.0, 493.88],  // Gmaj
      [220.0, 329.63, 440.0, 554.37],  // A
    ];
    this.endingStep = 0;
    const playStep = () => {
      if (!this.active || !this.isEnding || this.muted || !this.ctx || !this.masterGain) return;
      const chord = chords[this.endingStep % chords.length];
      this.endingStep += 1;
      const t = this.ctx.currentTime;
      chord.forEach((freq, idx) => {
        const delay = idx * 0.14;
        const osc = this.ctx!.createOscillator();
        const overtone = this.ctx!.createOscillator();
        osc.type = 'sine';
        overtone.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + delay);
        overtone.frequency.setValueAtTime(freq * 2, t + delay);

        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(0.0001, t + delay);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.048, t + delay + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 2.9);

        const og = this.ctx!.createGain();
        og.gain.setValueAtTime(0.0001, t + delay);
        og.gain.linearRampToValueAtTime(0.011, t + delay + 0.02);
        og.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.2);

        osc.connect(g);
        overtone.connect(og);
        g.connect(this.masterGain!);
        og.connect(this.masterGain!);
        osc.start(t + delay);
        overtone.start(t + delay);
        osc.stop(t + delay + 3.0);
        overtone.stop(t + delay + 1.3);
      });
    };

    playStep();
    this.endingTimer = window.setInterval(playStep, 2800);
  }

  /** Soft wooden abacus bead click */
  public playWoodClick(pitch = 520): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.52, now + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Gentle brass lock / teakwood ratchet chime */
  public playBrassChime(freq = 660): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  /** Soft leather puppet tap / parchment rustle */
  public playPaperTap(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 0.09;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = 0.08;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Soft muted double thud when a mechanism doesn't match yet */
  public playMismatchSoft(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || !this.masterGain) return;
    const now = ctx.currentTime;
    [220, 185].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.11);
      g.gain.linearRampToValueAtTime(0.065, now + i * 0.11 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.2);
    });
  }

  public stop(): void {
    this.active = false;
    this.isEnding = false;
    this.isSilenced = false;
    this.clearLoops();
    if (this.ctx && this.rainGain) {
      const now = this.ctx.currentTime;
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  public dispose(): void {
    this.stop();
    try {
      this.rainSource?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.rainGain = null;
    this.rainSource = null;
    this.ambientGain = null;
  }
}
