/**
 * Procedural Web Audio synthesizer for the 3D Dreamcore World ("Cloud Mirror Lake & Glass Jellyfish Sea").
 * Generates ultra-gentle airy dream white/pink noise, warm harmonic pad breath, and ethereal pentatonic
 * crystal wind chimes with one-click mute and complete zero-CPU teardown when waking up.
 */

import type { DreamRealmId } from './dreamTypes';

const DREAM_MUTE_STORAGE_KEY = 'villa_150_dream_audio_muted';

// Ethereal high-octave Lydian/Pentatonic crystal chime frequencies (Hz)
const CHIME_NOTES_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  987.77, // B5
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
];

// Pentatonic water-drop notes for glass jellyfish interaction (C5 major pentatonic)
const JELLY_PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
];

// Warm starry library celesta notes (D major pentatonic / dreamy nocturnal)
const LIBRARY_CHIME_NOTES_HZ = [
  440.0,  // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
  1174.66, // D6
];

export class DreamAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private noiseSource: AudioBufferSourceNode | null = null;
  private breezeLfo: OscillatorNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padLfo: OscillatorNode | null = null;

  private chimeTimer: number | null = null;
  private active = false;
  private muted = false;
  private realmMood: DreamRealmId = 'mirror_lake';
  private jellyNoteCursor = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(DREAM_MUTE_STORAGE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(DREAM_MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted || !this.active ? 0 : 0.72, now, 0.12);
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted && this.active) {
      this.playCrystalChime(783.99, 0.065);
    }
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain && this.ctx) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);

      // Gentle stereo-like feedback echo for ethereal wind chimes
      this.delayNode = this.ctx.createDelay(1.2);
      this.delayNode.delayTime.value = 0.41;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.34;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0.36;

      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 2600;

      this.delayNode.connect(echoFilter);
      echoFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      echoFilter.connect(this.delayWet);
      this.delayWet.connect(this.masterGain);
    }
    return this.ctx;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec = 5): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
        b6 = white * 0.115926;
        // Crossfade loop seam smoothly over 0.25s
        const fadeSamples = Math.floor(ctx.sampleRate * 0.25);
        let env = 1;
        if (i < fadeSamples) env = i / fadeSamples;
        else if (i > length - fadeSamples) env = (length - i) / fadeSamples;
        data[i] = pink * (0.7 + 0.3 * env);
      }
    }
    return buffer;
  }

  /**
   * Starts the continuous dream soundscape (soft cloud-sea white/pink noise + warm harmonic pad + random chimes).
   */
  public start(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (this.active) return;
    this.active = true;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.55);

    // 1. Ultra-soft Cloud & Mirror-Sea Breeze White/Pink Noise
    const noiseBuf = this.createPinkNoiseBuffer(ctx, 5);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 390;
    lp.Q.value = 0.7;

    const airyBp = ctx.createBiquadFilter();
    airyBp.type = 'bandpass';
    airyBp.frequency.value = 640;
    airyBp.Q.value = 1.1;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.18;

    const airyGain = ctx.createGain();
    airyGain.gain.value = 0.045;

    // Slow breathing LFO (11.5s cycle) modulating breeze filter cutoff
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 140;
    lfo.connect(lfoDepth);
    lfoDepth.connect(lp.frequency);

    noiseSrc.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(this.masterGain);

    noiseSrc.connect(airyBp);
    airyBp.connect(airyGain);
    airyGain.connect(this.masterGain);

    noiseSrc.start(now);
    lfo.start(now);
    this.noiseSource = noiseSrc;
    this.breezeLfo = lfo;

    // 2. Ethereal Warm Fmaj9 Dream Pad (F3, C4, E4, G4, A4) at whisper-soft volume
    const padFreqs = [174.61, 261.63, 329.63, 392.0, 440.0];
    const padBus = ctx.createGain();
    padBus.gain.value = 0.032;

    const padLp = ctx.createBiquadFilter();
    padLp.type = 'lowpass';
    padLp.frequency.value = 920;

    const padLfo = ctx.createOscillator();
    padLfo.type = 'sine';
    padLfo.frequency.value = 0.06;
    const padLfoGain = ctx.createGain();
    padLfoGain.gain.value = 0.012;
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padBus.gain);
    padLfo.start(now);
    this.padLfo = padLfo;

    this.padOscs = padFreqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 2) * 3.5;
      const g = ctx.createGain();
      g.gain.value = 1 / padFreqs.length;
      osc.connect(g);
      g.connect(padLp);
      osc.start(now);
      return osc;
    });

    padLp.connect(padBus);
    padBus.connect(this.masterGain);

    // 3. Periodic Pentatonic Crystal Wind Chimes
    this.scheduleNextChime(1400);
  }

  private scheduleNextChime(delayMs?: number): void {
    if (!this.active) return;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
    }
    const wait = delayMs ?? 2300 + Math.random() * 3100;
    this.chimeTimer = window.setTimeout(() => {
      if (!this.active) return;
      if (!this.muted) {
        const pool = this.realmMood === 'starry_library' ? LIBRARY_CHIME_NOTES_HZ : CHIME_NOTES_HZ;
        const f1 = pool[Math.floor(Math.random() * pool.length)];
        this.playCrystalChime(f1, 0.052 + Math.random() * 0.022);
        // 35% chance of a gentle companion harmonic chime 220ms later
        if (Math.random() < 0.38) {
          const f2 = pool[Math.floor(Math.random() * pool.length)];
          window.setTimeout(() => {
            if (this.active && !this.muted) {
              this.playCrystalChime(f2, 0.038);
            }
          }, 210 + Math.random() * 140);
        }
      }
      this.scheduleNextChime();
    }, wait);
  }

  private playCrystalChime(freq: number, peakGain = 0.06, delayOffsetSec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const t0 = ctx.currentTime + delayOffsetSec;

    // Pure fundamental sine + delicate glass bell harmonic (2.756x)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.756, t0);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(peakGain, t0 + 0.018);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(peakGain * 0.22, t0 + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.masterGain);
    g2.connect(this.masterGain);
    if (this.delayNode) {
      g1.connect(this.delayNode);
    }

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + 2.7);
    osc2.stop(t0 + 0.9);
  }

  /**
   * 1.5s portal shimmer chime cascade when drifting off into the dream.
   */
  public playDreamTransitionIn(): void {
    this.ensureContext();
    if (this.muted) return;
    const cascade = [523.25, 659.25, 783.99, 987.77, 1318.51];
    cascade.forEach((hz, idx) => {
      this.playCrystalChime(hz, 0.052 - idx * 0.006, idx * 0.16);
    });
  }

  /**
   * Gentle warm morning bell chord when waking up back to the villa bedroom.
   */
  public playWakeTransitionOut(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    // Play directly to destination with gentle envelope so stop() can fade ambient cleanly
    const t0 = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0 + i * 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + i * 0.09);
      g.gain.linearRampToValueAtTime(0.045, t0 + i * 0.09 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.09 + 1.5);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0 + i * 0.09);
      osc.stop(t0 + i * 0.09 + 1.6);
    });
  }

  /**
   * Feather-light low-gravity jump harmonic swell.
   */
  public playLowGravJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392, t0);
    osc.frequency.exponentialRampToValueAtTime(784, t0 + 0.32);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.055, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);

    osc.connect(g);
    g.connect(this.masterGain);
    if (this.delayNode) g.connect(this.delayNode);
    osc.start(t0);
    osc.stop(t0 + 0.45);
  }

  /**
   * Delicate mirror-water ripple droplet sound on footsteps or landing.
   */
  public playWaterRipple(isLanding = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const t0 = ctx.currentTime;
    const baseHz = isLanding ? 587.33 : 880 + Math.random() * 260;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz * 0.86, t0);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.32, t0 + 0.11);

    const g = ctx.createGain();
    const peak = isLanding ? 0.055 : 0.022;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (isLanding ? 0.55 : 0.24));

    osc.connect(g);
    g.connect(this.masterGain);
    if (isLanding && this.delayNode) g.connect(this.delayNode);
    osc.start(t0);
    osc.stop(t0 + 0.6);
  }

  /**
   * Shifts harmonic pad subtly between Mirror Lake (Fmaj9) and Starry Floating Library (Dmaj9).
   */
  public setRealmMood(realm: DreamRealmId): void {
    this.realmMood = realm;
    if (!this.ctx || !this.active || this.padOscs.length === 0) return;
    const now = this.ctx.currentTime;
    const targetFreqs =
      realm === 'starry_library'
        ? [146.83, 220.0, 293.66, 369.99, 440.0] // Warm Dmaj9 nocturnal pad
        : [174.61, 261.63, 329.63, 392.0, 440.0]; // Airy Fmaj9 mirror-lake pad
    this.padOscs.forEach((osc, i) => {
      const f = targetFreqs[i] ?? targetFreqs[0];
      osc.frequency.cancelScheduledValues(now);
      osc.frequency.setTargetAtTime(f, now, 0.85);
    });
  }

  /**
   * Ethereal pentatonic water-drop note when touching or tapping a glass jellyfish.
   */
  public playJellyfishDroplet(preferredIndex?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const idx =
      preferredIndex !== undefined
        ? Math.abs(preferredIndex) % JELLY_PENTATONIC_HZ.length
        : this.jellyNoteCursor++ % JELLY_PENTATONIC_HZ.length;
    const freq = JELLY_PENTATONIC_HZ[idx];
    const t0 = ctx.currentTime;

    // Liquid upward pitch-scoop droplet body
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.84, t0);
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.048);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, t0 + 0.36);

    // Delicate glassy octave overtone
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, t0);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(0.085, t0 + 0.014);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.45);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(0.024, t0 + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);

    osc.connect(g1);
    overtone.connect(g2);
    g1.connect(this.masterGain);
    g2.connect(this.masterGain);
    if (this.delayNode) {
      g1.connect(this.delayNode);
    }

    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + 1.55);
    overtone.stop(t0 + 0.58);
  }

  /**
   * Warm 3-note celestial chime when collecting a drift bottle / memory fragment.
   */
  public playFragmentCollect(): void {
    if (this.muted) return;
    const chord = [587.33, 880.0, 1174.66];
    chord.forEach((hz, i) => {
      this.playCrystalChime(hz, 0.062 - i * 0.008, i * 0.095);
    });
  }

  /**
   * Shimmering mirror-ripple & rainbow bubble cast sound.
   */
  public playBubbleRippleSkill(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const t0 = ctx.currentTime;

    // Soft resonant water-ring swell
    const swell = ctx.createOscillator();
    swell.type = 'sine';
    swell.frequency.setValueAtTime(293.66, t0);
    swell.frequency.exponentialRampToValueAtTime(587.33, t0 + 0.42);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(0.068, t0 + 0.04);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
    swell.connect(sg);
    sg.connect(this.masterGain);
    if (this.delayNode) sg.connect(this.delayNode);
    swell.start(t0);
    swell.stop(t0 + 0.9);

    // 3 quick playful iridescent bubble pops
    const pops = [659.25, 880.0, 1046.5];
    pops.forEach((hz, idx) => {
      const pt = t0 + 0.07 + idx * 0.085;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(hz * 0.78, pt);
      o.frequency.exponentialRampToValueAtTime(hz * 1.28, pt + 0.065);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, pt);
      g.gain.linearRampToValueAtTime(0.042, pt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, pt + 0.24);
      o.connect(g);
      g.connect(this.masterGain!);
      if (this.delayNode) g.connect(this.delayNode);
      o.start(pt);
      o.stop(pt + 0.28);
    });
  }

  /**
   * Soft ethereal resonance chord when the hidden reflection arch rift reveals itself.
   */
  public playRiftResonance(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const t0 = ctx.currentTime;
    const freqs = [220.0, 329.63, 493.88, 659.25];
    freqs.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, t0 + i * 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + i * 0.08);
      g.gain.linearRampToValueAtTime(0.036, t0 + i * 0.08 + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.08 + 2.4);
      osc.connect(g);
      g.connect(this.masterGain!);
      if (this.delayNode) g.connect(this.delayNode);
      osc.start(t0 + i * 0.08);
      osc.stop(t0 + i * 0.08 + 2.5);
    });
  }

  /**
   * Dreamy cross-realm shimmer when stepping through the reflection fissure into another dream.
   */
  public playRealmTransition(): void {
    if (this.muted) return;
    const notes = [440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((hz, i) => {
      this.playCrystalChime(hz, 0.048 - i * 0.004, i * 0.12);
    });
  }

  /**
   * Ascending celesta sparkle when releasing a wish bubble into the starry sky.
   */
  public playWishBubbleFly(): void {
    if (this.muted) return;
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((hz, i) => {
      this.playCrystalChime(hz, 0.058, i * 0.1);
    });
  }

  /**
   * Completely stops all oscillators, noise sources, and timers when returning to reality villa.
   */
  public stop(): void {
    this.active = false;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.08);
    }
    const stopNode = (node: AudioScheduledSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    };
    window.setTimeout(() => {
      if (this.active) return;
      stopNode(this.noiseSource);
      stopNode(this.breezeLfo);
      stopNode(this.padLfo);
      this.padOscs.forEach((o) => stopNode(o));
      this.noiseSource = null;
      this.breezeLfo = null;
      this.padLfo = null;
      this.padOscs = [];
    }, 260);
  }
}
