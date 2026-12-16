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

  private ensureMusicBoxLoop(): void {
    if (this.musicBoxTimer !== null) return;
    // Gentle cozy music-box arrangement of "We Wish You a Merry Christmas" + "Silent Night" motif (Hz, 0 = rest)
    const melody: Array<[number, number?]> = [
      // We Wish You a Merry Christmas (warm gentle tempo)
      [392.0], [523.25], [523.25, 329.63], [587.33], [523.25], [493.88], [440.0, 261.63], [440.0],
      [440.0], [587.33], [587.33, 349.23], [659.25], [587.33], [523.25], [493.88, 293.66], [392.0],
      [392.0], [659.25], [659.25, 392.0], [698.46], [659.25], [587.33], [523.25, 329.63], [440.0],
      [392.0], [440.0], [587.33, 293.66], [493.88], [523.25, 261.63], [0], [0], [0],
      // Silent Night peaceful phrase
      [392.0, 261.63], [440.0], [392.0], [329.63], [0],
      [392.0, 261.63], [440.0], [392.0], [329.63], [0],
      [587.33, 293.66], [587.33], [493.88], [0],
      [523.25, 261.63], [523.25], [392.0], [0], [0],
    ];

    this.musicBoxTimer = window.setInterval(() => {
      const vol = this.state.xmasMusicBox ?? 0;
      if (!this.ctx || !this.masterGain || vol <= 0.02 || this.state.masterMute) return;
      const chord = melody[this.musicBoxStep % melody.length];
      this.musicBoxStep = (this.musicBoxStep + 1) % melody.length;
      const now = this.ctx.currentTime;
      chord.forEach((freq, i) => {
        if (!freq || !this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq * (i === 0 ? 2 : 1); // Celesta music-box bell shimmer!
        const g = this.ctx.createGain();
        const peak = (i === 0 ? 0.095 : 0.042) * vol;
        g.gain.setValueAtTime(0.0008, now);
        g.gain.linearRampToValueAtTime(peak, now + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.75);
      });
    }, 430);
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
    if (this.pageTimer) clearInterval(this.pageTimer);
    if (this.crackleTimer) clearInterval(this.crackleTimer);
    if (this.musicBoxTimer) clearInterval(this.musicBoxTimer);
    if (this.currentObjectUrl) URL.revokeObjectURL(this.currentObjectUrl);
  }
}
