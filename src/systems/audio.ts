import type { RadioState } from '../types';

/**
 * Cozy Web Audio ambient synthesizer + local audio file player + WebRTC MediaStream bridge.
 * Produces rich procedural rain, crackling fireplace, and soft library page-turn audio
 * with zero external audio CDN dependencies, plus local MP3/WAV/OGG streaming to peer.
 */
export class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private pageGain: GainNode | null = null;
  private pageTimer: number | null = null;
  private crackleTimer: number | null = null;

  // Local music file playback + WebRTC outgoing stream
  private localAudioEl: HTMLAudioElement | null = null;
  private localSourceNode: MediaElementAudioSourceNode | null = null;
  private localMusicGain: GainNode | null = null;
  private rtcDestNode: MediaStreamAudioDestinationNode | null = null;
  private currentObjectUrl: string | null = null;

  // Remote partner WebRTC incoming audio stream
  private remoteAudioEl: HTMLAudioElement | null = null;

  private state: RadioState = {
    rain: 0,
    fireplace: 0,
    pages: 0,
    xmasMusicBox: 0,
    masterMute: false,
    trackName: null,
    trackPlaying: false,
    sharedBy: null,
  };
  private musicBoxTimer: number | null = null;
  private musicBoxStep = 0;
  private treeMusicPlaying = false;

  // Scooter engine gentle synthesized hum
  private scooterOsc: OscillatorNode | null = null;
  private scooterSubOsc: OscillatorNode | null = null;
  private scooterGain: GainNode | null = null;
  private scooterFilter: BiquadFilterNode | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.state.masterMute ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.setupRainGraph(this.ctx);
      this.setupFireplaceGraph(this.ctx);
      this.setupPageGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, color: 'pink' | 'brown' | 'white'): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (color === 'white') {
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } else if (color === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.8;
      }
    }
    return buffer;
  }

  private setupRainGraph(ctx: AudioContext): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 4, 'pink');
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 260;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;

    src.connect(hp);
    hp.connect(lp);
    lp.connect(this.rainGain);
    this.rainGain.connect(this.masterGain!);
    src.start();
  }

  private setupFireplaceGraph(ctx: AudioContext): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 4, 'brown');
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;

    this.fireGain = ctx.createGain();
    this.fireGain.gain.value = 0;

    src.connect(lp);
    lp.connect(this.fireGain);
    this.fireGain.connect(this.masterGain!);
    src.start();

    this.crackleTimer = window.setInterval(() => {
      if (!this.ctx || !this.fireGain || this.state.fireplace <= 0.02 || this.state.masterMute) return;
      if (Math.random() > 0.42) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createBufferSource();
      const len = Math.floor(this.ctx.sampleRate * (0.012 + Math.random() * 0.025));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
      osc.buffer = buf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600 + Math.random() * 2600;
      bp.Q.value = 2.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28 * this.state.fireplace, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
    }, 180);
  }

  private setupPageGraph(ctx: AudioContext): void {
    this.pageGain = ctx.createGain();
    this.pageGain.gain.value = 0;
    this.pageGain.connect(this.masterGain!);

    this.pageTimer = window.setInterval(() => {
      if (!this.ctx || !this.pageGain || this.state.pages <= 0.02 || this.state.masterMute) return;
      if (Math.random() > 0.35) return;
      this.triggerPageRustle(this.state.pages * 0.45);
    }, 1450);
  }

  public triggerPageRustle(volume = 0.22): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const dur = 0.22 + Math.random() * 0.14;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(t * Math.PI * 5));
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, now);
    bp.frequency.linearRampToValueAtTime(2800, now + dur * 0.7);
    bp.Q.value = 1.4;

    const g = ctx.createGain();
    g.gain.value = this.state.masterMute ? 0 : volume;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
  }

  public playCatPurr(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Soft melodic "meow" chirp + warm purr
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.32);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playPop(pitch = 620): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Crisp mechanical Polaroid shutter click (two-stage noise + soft mirror return) */
  public playCameraShutter(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const triggerClick = (offset: number, freq: number, gainPeak: number, dur: number) => {
      const t = now + offset;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(gainPeak, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain!);
      src.start(t);
    };
    // Stage 1: shutter release snap
    triggerClick(0, 2600, 0.34, 0.032);
    // Stage 2: soft curtain close
    triggerClick(0.048, 1800, 0.2, 0.042);
  }

  /** 捉迷藏（家具伪装模式）：敲错真家具的低沉闷响 */
  public playLowThud(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  /** Memory Card Game ascending combo chord (pitch rises with combo count) */
  public playComboChord(combo: number): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Pentatonic major root steps rising with combo (capped at +12 semitones)
    const semitones = [0, 2, 4, 7, 9, 12];
    const step = semitones[Math.min(Math.max(0, combo - 1), semitones.length - 1)];
    const base = 523.25 * Math.pow(2, step / 12); // C5 upward
    const chord = combo >= 3 ? [base, base * 1.25, base * 1.5, base * 2] : [base, base * 1.25, base * 1.5];
    chord.forEach((freq, idx) => {
      const t0 = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = combo >= 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public playCelebration(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const start = now + idx * 0.08;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  /** 捉迷藏「小动静」：两声俏皮猫叫 */
  public playMeow(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    [0, 0.42].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = idx === 0 ? 620 : 700;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.12);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.36);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  /** 捉迷藏「小动静」：一小段叮咚八音盒旋律 */
  public playMusicBoxTinkle(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const notes = [1318.5, 1174.7, 1046.5, 1174.7, 1318.5, 1318.5, 1318.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.2;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /** 捉迷藏「小动静」：轻巧打喷嚏「阿嚏！」 */
  public playSneeze(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Soft "ah-" inhale pitch rise
    const pre = ctx.createOscillator();
    pre.type = 'sine';
    pre.frequency.setValueAtTime(380, now);
    pre.frequency.exponentialRampToValueAtTime(640, now + 0.11);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.001, now);
    pg.gain.linearRampToValueAtTime(0.06, now + 0.05);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    pre.connect(pg);
    pg.connect(this.masterGain!);
    pre.start(now);
    pre.stop(now + 0.14);

    // Crisp "-choo!" filtered noise burst
    const t0 = now + 0.14;
    const dur = 0.22;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-k * 5.2) * (k < 0.08 ? k / 0.08 : 1);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t0);
    bp.frequency.exponentialRampToValueAtTime(950, t0 + dur);
    bp.Q.value = 1.3;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18, t0);
    ng.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t0);
  }

  /** 捉迷藏「小动静」：两声轻微木头敲击「笃笃」 */
  public playWoodKnock(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    [0, 0.16].forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const base = idx === 0 ? 310 : 355;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(145, t0 + 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.19, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.09);
    });
  }

  /** 捉迷藏「小动静」：清脆哑铃金属轻碰声 */
  public playDumbbellClink(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    [0, 0.13].forEach((offset, idx) => {
      const t0 = now + offset;
      const base = idx === 0 ? 1420 : 1680;
      [1, 1.62].forEach((ratio, pIdx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * ratio, t0);
        osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.96, t0 + 0.14);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0008, t0);
        g.gain.linearRampToValueAtTime(pIdx === 0 ? 0.11 : 0.055, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.15);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t0);
        osc.stop(t0 + 0.16);
      });
    });
  }

  /** 捉迷藏「小动静」：轻快两音口哨声 */
  public playWhistle(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1520, now);
    osc.frequency.exponentialRampToValueAtTime(2180, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(1780, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(2260, now + 0.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.04);
    g.gain.setValueAtTime(0.08, now + 0.32);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.44);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  /** 终局最后 20s Fever Time：轻快紧凑滴答提醒音 */
  public playFeverTick(urgent = false): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const beats = urgent ? [0, 0.14] : [0];
    beats.forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const freq = urgent ? (idx === 0 ? 1120 : 1380) : 880;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t0 + 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(urgent ? 0.095 : 0.065, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.05);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.055);
    });
  }

  /** 寻找方本地「区域探测」声呐提示音 */
  public playRadarPing(detected: boolean): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const notes = detected ? [740, 1110] : [520, 440];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.13;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public playElevatorDing(arrived = true): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Warm vintage brass mechanical chime (two-tone ding-dong on arrival, soft call bell on open)
    const notes = arrived
      ? [
          { f: 783.99, delay: 0, dur: 0.42, vol: 0.14 },
          { f: 1046.5, delay: 0.15, dur: 0.62, vol: 0.16 },
        ]
      : [
          { f: 659.25, delay: 0, dur: 0.36, vol: 0.11 },
          { f: 880.0, delay: 0.11, dur: 0.42, vol: 0.12 },
        ];
    notes.forEach(({ f, delay, dur, vol }) => {
      const t0 = now + delay;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.value = f * 2;
      const g = ctx.createGain();
      const og = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      og.gain.setValueAtTime(0.001, t0);
      og.gain.linearRampToValueAtTime(vol * 0.24, t0 + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0008, t0 + dur * 0.55);
      osc.connect(g);
      overtone.connect(og);
      g.connect(this.masterGain!);
      og.connect(this.masterGain!);
      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + dur + 0.02);
      overtone.stop(t0 + dur * 0.6);
    });
  }

  public playPigOink(excited = false): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const bursts = excited ? [0, 0.14] : [0];
    bursts.forEach((offset, idx) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(excited ? 190 + idx * 35 : 175, t0);
      osc.frequency.exponentialRampToValueAtTime(excited ? 310 + idx * 40 : 245, t0 + 0.08);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  public playPigBathBubbles(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    [520, 680, 840, 1020, 1240].forEach((f, i) => {
      const t0 = now + i * 0.07;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.35, t0 + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.08, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    });
  }

  public playWaterSplash(entering = true): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const dur = entering ? 0.38 : 0.24;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI) * (1 - t * 0.45);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(entering ? 1200 : 880, now);
    bp.frequency.exponentialRampToValueAtTime(entering ? 420 : 1400, now + dur);
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    // Soft bubble plop chime
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(entering ? 340 : 480, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(entering ? 620 : 720, now + 0.15);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now + 0.04);
    og.gain.linearRampToValueAtTime(0.075, now + 0.06);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(this.masterGain!);
    osc.start(now + 0.04);
    osc.stop(now + 0.19);
  }

  public playBathSoak(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Gentle warm bubble cascade
    [390, 510, 640, 790, 920].forEach((f, i) => {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.38, t0 + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.065, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
    this.playWaterSplash(true);
  }

  public playElevatorDoorSlide(opening = true): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    const dur = 0.32;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 480 : 720, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 760 : 420, now + dur);
    filter.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
  }

  public playCraftStep(kind: 'grind' | 'steam' | 'mix' | 'bake'): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    if (kind === 'steam' || kind === 'grind') {
      const dur = 0.45;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = kind === 'steam' ? 2800 : 620;
      filter.Q.value = kind === 'steam' ? 1.8 : 3.2;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      src.start(now);
    } else {
      const seq = kind === 'mix' ? [440, 523.25, 587.33] : [587.33, 739.99, 880];
      seq.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        const t0 = now + idx * 0.09;
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t0);
        osc.stop(t0 + 0.22);
      });
    }
  }

  public playFireworkBurst(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute) return;
    const now = ctx.currentTime;
    // Soft upward whistle + shimmering pixel sparkle pop + gentle bass bloom
    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(520, now);
    whistle.frequency.exponentialRampToValueAtTime(1480, now + 0.22);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(0.06, now + 0.05);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    whistle.connect(wg);
    wg.connect(this.masterGain!);
    whistle.start(now);
    whistle.stop(now + 0.25);

    const sparkleNotes = [1046.5, 1318.5, 1567.98, 2093.0];
    sparkleNotes.forEach((f, idx) => {
      const t0 = now + 0.22 + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /** Restrained, cozy New Year pixel firework bloom (soft launch + crackle + warm shimmer) */
  public playNewYearFirework(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    // Gentle upward whistle
    const whistle = ctx.createOscillator();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(480, now);
    whistle.frequency.exponentialRampToValueAtTime(1260, now + 0.2);
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(0.045, now + 0.05);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    whistle.connect(wg);
    wg.connect(this.masterGain);
    whistle.start(now);
    whistle.stop(now + 0.23);

    // Soft filtered air-pop burst
    const burstAt = now + 0.21;
    const dur = 0.26;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.2);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, burstAt);
    bp.frequency.exponentialRampToValueAtTime(520, burstAt + dur);
    bp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.09, burstAt);
    ng.gain.exponentialRampToValueAtTime(0.001, burstAt + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(burstAt);

    // Warm pentatonic sparkle chimes
    const notes = [880, 1174.66, 1318.51, 1760];
    notes.forEach((f, idx) => {
      const t0 = burstAt + 0.02 + idx * 0.04;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.075, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  /** Crisp celebratory glass clink sound for 「干杯 / Bersulang」 */
  public playToastClink(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const partials = [
      { freq: 2217.46, gain: 0.11, dur: 0.42 },
      { freq: 3322.44, gain: 0.065, dur: 0.34 },
      { freq: 4434.92, gain: 0.035, dur: 0.22 },
      { freq: 2489.02, gain: 0.08, dur: 0.38, delay: 0.055 },
    ];
    for (const p of partials) {
      const t0 = now + (p.delay ?? 0);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.992, t0 + p.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(p.gain, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + p.dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + p.dur + 0.02);
    }
  }

  /** Subtle warm chime tick for the final 10 seconds of New Year countdown */
  public playCountdownTick(isFinal = false): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    if (isFinal) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        const t0 = now + i * 0.06;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      });
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.06);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Soft bamboo rattle for shaking the Lucky Fortune Tube */
  public playFortuneShake(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [0, 0.08, 0.17, 0.25].forEach((off, i) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const base = 420 + (i % 2) * 90 + Math.random() * 45;
      osc.frequency.setValueAtTime(base, t0);
      osc.frequency.exponentialRampToValueAtTime(base * 0.55, t0 + 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.06);
    });
  }

  /** Bright festive coin & pentatonic chime when opening a Pixel Red Envelope (Angpao) */
  public playAngpaoOpen(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.052;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.095, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /** Crisp cheerful bite & warm chime for tasting New Year / Reunion Dinner dishes */
  public playFestiveCrunch(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    // Soft crisp crunch pop
    [0, 0.075].forEach((off, idx) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 540 : 720, t0);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 300 : 420, t0 + 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.065);
    });
    // Cheerful festive sparkle note
    const bell = ctx.createOscillator();
    bell.type = 'sine';
    bell.frequency.value = 1174.66;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, now + 0.12);
    bg.gain.linearRampToValueAtTime(0.065, now + 0.135);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    bell.connect(bg);
    bg.connect(this.masterGain);
    bell.start(now + 0.12);
    bell.stop(now + 0.38);
  }

  public playBombExplosion(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.32, now + 0.015);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.44);

    const dur = 0.42;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }

  public playScooterLaneWhoosh(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 0.14;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, now);
    bp.frequency.exponentialRampToValueAtTime(1950, now + dur);
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.value = 0.14;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playSatePickup(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  }

  public playNitroBoost(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.35);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(600, now);
    lp.frequency.exponentialRampToValueAtTime(3400, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playScooterCrash(kind: 'puddle' | 'hard'): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    if (kind === 'puddle') {
      this.playWaterSplash(true);
      return;
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Energy Clash: rising warm harmonic charge hum */
  public playEnergyCharge(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(240, now);
    osc1.frequency.exponentialRampToValueAtTime(560, now + 0.28);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(360, now);
    osc2.frequency.exponentialRampToValueAtTime(840, now + 0.28);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.001, now);
    g1.gain.linearRampToValueAtTime(0.16, now + 0.06);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.linearRampToValueAtTime(0.08, now + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.masterGain);
    g2.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  }

  /** Energy Clash: punch whoosh + crisp impact snap */
  public playEnergyPunch(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    const dur = 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.5);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + dur);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.13);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.24, now + 0.01);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Energy Clash: metallic shield block clang */
  public playEnergyBlock(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const partials = [
      { f: 980, g: 0.14, d: 0.24 },
      { f: 1475, g: 0.1, d: 0.2 },
      { f: 2210, g: 0.06, d: 0.14 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.f, now);
      osc.frequency.exponentialRampToValueAtTime(p.f * 0.94, now + p.d);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(p.g, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + p.d);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + p.d + 0.02);
    }
  }

  /** Energy Clash: guard-break heavy shatter + sub-bass boom */
  public playEnergyBreak(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.3, now + 0.012);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);

    const dur = 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.4);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }

  /** Pillow Duel: soft fluffy fabric whoosh */
  public playPillowWhoosh(heavy = false): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.24 : 0.13;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.sin(t * Math.PI) * (1 - t * 0.35);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 680 : 1250, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 240 : 480, now + dur);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  /** Pillow Duel: layered zero-violence soft thump + fluffy feather poof + cute pop */
  public playPillowHit(kind: 'light' | 'heavy' | 'giant' | 'special'): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const isBig = kind === 'heavy' || kind === 'giant' || kind === 'special';

    // Layer 1: warm muffled pillow thump
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(isBig ? 175 : 230, now);
    thump.frequency.exponentialRampToValueAtTime(isBig ? 52 : 84, now + (isBig ? 0.19 : 0.11));
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(isBig ? 0.32 : 0.22, now + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.001, now + (isBig ? 0.21 : 0.13));
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.23);

    // Layer 2: fluffy air/feather poof noise
    const dur = isBig ? 0.22 : 0.12;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isBig ? 1900 : 2400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isBig ? 0.24 : 0.15, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Layer 3: cute comic bonk/sparkle overtone
    const bonk = ctx.createOscillator();
    bonk.type = 'triangle';
    const startF = kind === 'special' ? 660 : kind === 'giant' ? 520 : kind === 'heavy' ? 420 : 540;
    bonk.frequency.setValueAtTime(startF, now);
    bonk.frequency.exponentialRampToValueAtTime(startF * 0.62, now + 0.09);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.11, now + 0.006);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    bonk.connect(bg);
    bg.connect(this.masterGain);
    bonk.start(now);
    bonk.stop(now + 0.12);
  }

  /** Pillow Duel: sparkling perfect parry chime + elastic boing */
  public playPillowParry(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = [784, 1174.66, 1567.98];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.025);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.025);
      g.gain.linearRampToValueAtTime(0.14 - idx * 0.025, now + idx * 0.025 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.3);
    });
    // elastic bounce underneath
    const boing = ctx.createOscillator();
    boing.type = 'triangle';
    boing.frequency.setValueAtTime(220, now);
    boing.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.14, now + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    boing.connect(bg);
    bg.connect(this.masterGain);
    boing.start(now);
    boing.stop(now + 0.18);
  }

  /** Pillow Duel: light bouncy jump */
  public playPillowJump(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Pillow Duel: balloon pop + cozy item pickup chime */
  public playPillowPickup(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.045);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.045 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.2);
    });
  }

  /** Pillow Duel: comical dizzy KO whistle */
  public playPillowKo(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.34);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.54);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  /** Pure Badminton: crisp cork-on-taut-strings impact (soft / normal / sweet-spot / smash) */
  public playBadmintonHit(kind: 'soft' | 'normal' | 'sweet' | 'smash'): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    const isSmash = kind === 'smash';
    const isSweet = kind === 'sweet';
    const isSoft = kind === 'soft';

    // Layer 1: Crisp taut badminton string-bed snap (bandpass noise burst)
    const snapDur = isSmash ? 0.095 : isSweet ? 0.08 : isSoft ? 0.045 : 0.065;
    const snapLen = Math.max(64, Math.floor(ctx.sampleRate * snapDur));
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      const t = i / snapLen;
      snapData[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, isSoft ? 2.6 : 1.9);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = snapBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isSmash ? 2450 : isSweet ? 2750 : isSoft ? 1480 : 1950, now);
    bp.Q.value = isSweet ? 2.4 : 1.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isSmash ? 0.34 : isSweet ? 0.28 : isSoft ? 0.13 : 0.21, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + snapDur);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Layer 2: Solid cork "pock" resonant body
    const cork = ctx.createOscillator();
    cork.type = 'triangle';
    const baseFreq = isSmash ? 520 : isSweet ? 640 : isSoft ? 360 : 460;
    cork.frequency.setValueAtTime(baseFreq, now);
    cork.frequency.exponentialRampToValueAtTime(baseFreq * 0.36, now + (isSmash ? 0.085 : 0.055));
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(isSmash ? 0.3 : isSweet ? 0.24 : isSoft ? 0.12 : 0.19, now + 0.004);
    cg.gain.exponentialRampToValueAtTime(0.001, now + (isSmash ? 0.095 : 0.065));
    cork.connect(cg);
    cg.connect(this.masterGain);
    cork.start(now);
    cork.stop(now + 0.11);

    // Layer 3: Crisp sweet-spot string harmonic ring (clean, restrained athletic ping!)
    if (isSweet || isSmash) {
      const ping = ctx.createOscillator();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(isSmash ? 1320 : 1560, now);
      ping.frequency.exponentialRampToValueAtTime(isSmash ? 980 : 1240, now + 0.085);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.001, now);
      pg.gain.linearRampToValueAtTime(isSweet ? 0.13 : 0.11, now + 0.005);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      ping.connect(pg);
      pg.connect(this.masterGain);
      ping.start(now);
      ping.stop(now + 0.11);
    }
  }

  /** Pure Badminton: nylon net cord brush & elastic twang */
  public playBadmintonNetClip(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);

    // Short nylon rustle
    const dur = 0.08;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const n = ctx.createBufferSource();
    n.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.09, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now);
  }

  /** Pure Badminton: light athletic shoe-squeak / jump push-off */
  public playBadmintonJump(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** Pure Badminton: warm crisp point chime */
  public playBadmintonPoint(won: boolean): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = won ? [587.33, 880] : [392, 311.13];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.26);
    });
  }

  /** Mastermind Lounge: crisp wooden-board metallic peg "click-clack" */
  public playMastermindPegClick(pitchShift = 0): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;

    // Crisp transient click
    const len = Math.floor(ctx.sampleRate * 0.028);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400 + pitchShift * 140, now);
    bp.Q.value = 2.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    // Warm walnut resonance body
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const f0 = 720 + pitchShift * 45;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.42, now + 0.055);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.18, now + 0.004);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /** Card / Tabletop: crisp paper-wood card flip snap */
  public playCardFlip(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.042);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2);
    }
    const n = ctx.createBufferSource();
    n.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.045);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.11, now + 0.006);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Card / Tabletop: brisk papery card deal / draw flick */
  public playCardDeal(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * (1 - t * 0.35);
    }
    const n = ctx.createBufferSource();
    n.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2700, now);
    hp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.19, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    n.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    n.start(now);
  }

  /** Card / Tabletop: solid felt slap when playing cards (stronger for bombs/specials) */
  public playCardPlay(strong = false): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = strong ? 0.085 : 0.05;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, strong ? 1.8 : 2.6);
    }
    const n = ctx.createBufferSource();
    n.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(strong ? 1450 : 1850, now);
    bp.Q.value = 1.3;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(strong ? 0.3 : 0.2, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    n.start(now);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(strong ? 310 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(strong ? 110 : 170, now + (strong ? 0.11 : 0.065));
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(strong ? 0.24 : 0.15, now + 0.005);
    og.gain.exponentialRampToValueAtTime(0.001, now + (strong ? 0.12 : 0.075));
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);

    if (strong) {
      const hi = ctx.createOscillator();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(740, now + 0.02);
      hi.frequency.exponentialRampToValueAtTime(1120, now + 0.11);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.001, now + 0.02);
      hg.gain.linearRampToValueAtTime(0.11, now + 0.03);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      hi.connect(hg);
      hg.connect(this.masterGain);
      hi.start(now + 0.02);
      hi.stop(now + 0.15);
    }
  }

  /** Card / Tabletop: warm golden coin chime when capturing points */
  public playCardScore(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [587.33, 783.99, 1046.5].forEach((f, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  /** Card / Tabletop: soft muted wooden double-tap for pass */
  public playCardPass(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [0, 0.085].forEach((off, idx) => {
      const t0 = now + off;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 270 : 210, t0);
      osc.frequency.exponentialRampToValueAtTime(115, t0 + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.13, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.08);
    });
  }

  /** UNO: sparkling color-shift shimmer */
  public playWildColor(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, idx) => {
      const t0 = now + idx * 0.036;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /** UNO: bright upbeat shout horn chime */
  public playUnoShout(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(idx === 2 ? 0.2 : 0.14, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (idx === 2 ? 0.36 : 0.18));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  }

  /** Pillow Duel: special move swirl fanfare */
  public playPillowSpecial(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.04);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.04 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.36);
    });
  }

  /** Pillow Duel: grand golden PERFECT (no-damage victory) fanfare */
  public playPillowPerfect(): void {
    const ctx = this.ensureContext();
    if (this.state.masterMute || !this.masterGain) return;
    const now = ctx.currentTime;
    // Ascending heroic major-9th golden chime cascade
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.058;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.17 : 0.13, t0 + 0.016);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (idx === notes.length - 1 ? 0.95 : 0.42));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + (idx === notes.length - 1 ? 0.98 : 0.45));
    });
    // Warm golden harmonic shimmer tail
    [1046.5, 1318.51, 1567.98].forEach((f) => {
      const t0 = now + 0.32;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.075, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.05);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 1.1);
    });
  }

  public setScooterEngineActive(active: boolean, speedRatio = 0.5, boosting = false): void {
    if (!active || this.state.masterMute) {
      if (this.scooterGain && this.ctx) {
        try {
          this.scooterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        } catch {
          // ignore
        }
      }
      if (!active && this.scooterOsc) {
        const o1 = this.scooterOsc;
        const o2 = this.scooterSubOsc;
        this.scooterOsc = null;
        this.scooterSubOsc = null;
        this.scooterGain = null;
        this.scooterFilter = null;
        window.setTimeout(() => {
          try { o1.stop(); o1.disconnect(); } catch { /* ignore */ }
          try { o2?.stop(); o2?.disconnect(); } catch { /* ignore */ }
        }, 120);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    if (!this.scooterOsc) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 68;
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 34;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      sub.start();
      this.scooterOsc = osc;
      this.scooterSubOsc = sub;
      this.scooterFilter = filter;
      this.scooterGain = gain;
    }
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.6, speedRatio));
    const baseHz = 58 + clamped * 54 + (boosting ? 32 : 0);
    this.scooterOsc.frequency.setTargetAtTime(baseHz, now, 0.07);
    this.scooterSubOsc?.frequency.setTargetAtTime(baseHz * 0.5, now, 0.07);
    this.scooterFilter?.frequency.setTargetAtTime(boosting ? 640 : 240 + clamped * 160, now, 0.08);
    this.scooterGain?.gain.setTargetAtTime(boosting ? 0.065 : 0.036, now, 0.08);
  }

  public isContextRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  public async unlockAndPlayTreeMusic(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    this.setChristmasTreeMusic(true);
    return ctx.state === 'running';
  }

  public setChristmasTreeMusic(playing: boolean): boolean {
    this.treeMusicPlaying = playing;
    if (playing) {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.musicBoxStep = 0;
      this.ensureMusicBoxLoop();
      return ctx.state === 'running';
    }
    return true;
  }

  private ensureMusicBoxLoop(): void {
    if (this.musicBoxTimer !== null) return;
    // Full 3/4 waltz wooden music-box arrangement of "We Wish You a Merry Christmas" (verse + chorus, looping):
    // Each step = 1 beat (380ms -> ~158 BPM 3/4 waltz); [melodyHz, waltzBassHz?]
    const melody: Array<[number, number?]> = [
      // Pickup: We (G4)
      [392.0],
      // Wish you a mer-ry (C5, C5-D5, C5-B4) -> 3/4: beat1 C5+C3, beat2 C5/D5, beat3 C5/B4
      [523.25, 130.81], [523.25, 196.0], [587.33, 196.0], [523.25], [493.88],
      // Christ-mas (A4, A4, A4)
      [440.0, 174.61], [440.0, 220.0], [440.0, 220.0],
      // We wish you a mer-ry (D5, D5-E5, D5-C5)
      [587.33, 146.83], [587.33, 220.0], [659.25, 220.0], [587.33], [523.25],
      // Christ-mas (B4, G4, G4)
      [493.88, 196.0], [392.0, 246.94], [392.0, 246.94],
      // We wish you a mer-ry (E5, E5-F5, E5-D5)
      [659.25, 164.81], [659.25, 246.94], [698.46, 246.94], [659.25], [587.33],
      // Christ-mas and a (C5, A4, G4-G4)
      [523.25, 174.61], [440.0, 220.0], [392.0, 220.0], [392.0],
      // hap-py new year! (A4, D5, B4, C5---)
      [440.0, 174.61], [587.33, 196.0], [493.88, 196.0],
      [523.25, 130.81], [0, 196.0], [0, 196.0],
      // Chorus: Good tid-ings we bring (G4 | C5, C5, C5, B4--)
      [392.0],
      [523.25, 130.81], [523.25, 196.0], [523.25, 196.0],
      [493.88, 196.0], [0, 246.94], [493.88, 246.94],
      // to you and your kin (C5, B4, A4, G4--)
      [523.25, 174.61], [493.88, 220.0], [440.0, 220.0],
      [392.0, 130.81], [0, 196.0], [587.33, 196.0],
      // Good tid-ings for Christ-mas (E5, D5-D5, C5, G5, G4)
      [659.25, 130.81], [587.33, 196.0], [523.25, 196.0],
      [783.99, 196.0], [392.0, 246.94], [392.0, 246.94],
      // and a hap-py new year! (G4-G4, A4, D5, B4, C5---)
      [392.0], [440.0, 174.61], [587.33, 196.0], [493.88, 196.0],
      [523.25, 130.81], [0, 196.0], [0, 196.0],
    ];

    this.musicBoxTimer = window.setInterval(() => {
      const vol = this.treeMusicPlaying ? 0.92 : (this.state.xmasMusicBox ?? 0);
      if (!this.ctx || !this.masterGain || vol <= 0.02 || this.state.masterMute) return;
      if (this.ctx.state !== 'running') return;

      const chord = melody[this.musicBoxStep % melody.length];
      this.musicBoxStep = (this.musicBoxStep + 1) % melody.length;
      const now = this.ctx.currentTime;

      chord.forEach((freq, i) => {
        if (!freq || !this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        if (i === 0) {
          // Warm wooden music-box tine: crisp celesta sine + subtle wooden triangle warmth
          osc.type = 'sine';
          osc.frequency.value = freq * 2;
          const wood = this.ctx.createOscillator();
          wood.type = 'triangle';
          wood.frequency.value = freq;
          const wg = this.ctx.createGain();
          wg.gain.setValueAtTime(0.0006, now);
          wg.gain.linearRampToValueAtTime(0.038 * vol, now + 0.01);
          wg.gain.exponentialRampToValueAtTime(0.0006, now + 0.42);
          wood.connect(wg);
          wg.connect(this.masterGain);
          wood.start(now);
          wood.stop(now + 0.44);

          g.gain.setValueAtTime(0.0008, now);
          g.gain.linearRampToValueAtTime(0.095 * vol, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.68);
        } else {
          // Soft 3/4 waltz wooden accompaniment
          osc.type = 'triangle';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(0.0006, now);
          g.gain.linearRampToValueAtTime(0.045 * vol, now + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0006, now + 0.48);
        }
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.7);
      });
    }, 380);
  }

  public applyRadioState(next: RadioState): void {
    this.state = { ...next, xmasMusicBox: next.xmasMusicBox ?? 0 };
    const anyOn =
      next.rain > 0 || next.fireplace > 0 || next.pages > 0 || (next.xmasMusicBox ?? 0) > 0;
    if (anyOn && !this.ctx) {
      this.ensureContext();
    }
    if ((next.xmasMusicBox ?? 0) > 0.02) {
      this.ensureMusicBoxLoop();
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(next.masterMute ? 0 : 0.85, now, 0.08);
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(next.rain * 0.45, now, 0.1);
    if (this.fireGain) this.fireGain.gain.setTargetAtTime(next.fireplace * 0.55, now, 0.1);
    if (this.pageGain) this.pageGain.gain.setTargetAtTime(next.pages * 0.4, now, 0.1);
    if (this.remoteAudioEl) {
      this.remoteAudioEl.muted = next.masterMute;
    }
  }

  /**
   * Loads a local MP3/WAV/OGG file and returns an outgoing MediaStream that can be sent via peer.call().
   */
  public async loadLocalAudioFile(file: File): Promise<MediaStream> {
    const ctx = this.ensureContext();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
    }
    this.currentObjectUrl = URL.createObjectURL(file);

    if (!this.localAudioEl) {
      this.localAudioEl = new Audio();
      this.localAudioEl.loop = true;
      this.localAudioEl.crossOrigin = 'anonymous';
      this.localSourceNode = ctx.createMediaElementSource(this.localAudioEl);
      this.localMusicGain = ctx.createGain();
      this.localMusicGain.gain.value = 0.72;
      this.rtcDestNode = ctx.createMediaStreamDestination();

      this.localSourceNode.connect(this.localMusicGain);
      this.localMusicGain.connect(this.masterGain!);
      this.localMusicGain.connect(this.rtcDestNode);
    }

    this.localAudioEl.src = this.currentObjectUrl;
    await this.localAudioEl.play();
    return this.rtcDestNode!.stream;
  }

  public setLocalTrackPlaying(playing: boolean): void {
    if (!this.localAudioEl) return;
    if (playing) {
      void this.localAudioEl.play();
    } else {
      this.localAudioEl.pause();
    }
  }

  public getOutgoingMusicStream(): MediaStream | null {
    return this.rtcDestNode?.stream ?? null;
  }

  public attachRemoteStream(stream: MediaStream): void {
    if (!this.remoteAudioEl) {
      this.remoteAudioEl = new Audio();
      this.remoteAudioEl.autoplay = true;
    }
    this.remoteAudioEl.srcObject = stream;
    this.remoteAudioEl.muted = this.state.masterMute;
    this.remoteAudioEl.volume = 0.78;
    void this.remoteAudioEl.play().catch(() => {
      // Autoplay may wait for next user gesture; resume on click
      const resume = () => {
        void this.remoteAudioEl?.play();
        window.removeEventListener('pointerdown', resume);
      };
      window.addEventListener('pointerdown', resume, { once: true });
    });
  }

  public destroy(): void {
    this.setScooterEngineActive(false);
    if (this.pageTimer) clearInterval(this.pageTimer);
    if (this.crackleTimer) clearInterval(this.crackleTimer);
    if (this.musicBoxTimer) clearInterval(this.musicBoxTimer);
    if (this.currentObjectUrl) URL.revokeObjectURL(this.currentObjectUrl);
  }
}
