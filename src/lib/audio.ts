"use client";

import type { TierId } from "@/lib/types";
import { getFxSettings } from "@/lib/fx-settings";

export type MusicMode = "ambient" | "play" | "urgent" | "launch" | "victory";

/**
 * Zero-MP3 studio procedural Web Audio engine & altitude-reactive cosmic soundtrack.
 * Signal path: Voices -> SFX/Music buses -> optional synthetic hall reverb ->
 * DynamicsCompressorNode -> masterGain -> AudioDestination.
 *
 * Starts muted by default with independent SFX & Music toggles and volumes
 * persisted in localStorage.
 */
class GoogolAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;

  private sfxEnabled = false;
  private musicEnabled = false;
  private masterVolume = 0.9;
  private sfxVolume = 0.8;
  private musicVolume = 0.65;
  private musicMode: MusicMode = "ambient";
  private altitude = 0; // 0..100
  private loopTimer: number | null = null;
  private sfxTimers: number[] = [];
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneLfo: OscillatorNode | null = null;
  private step = 0;
  private hydrated = false;

  // Alternating non-repetitive lush cosmic progressions (Lydian/Maj9 shimmer)
  private readonly chordBanks: number[][][] = [
    [
      [48, 55, 59, 62, 64],
      [45, 52, 55, 59, 62],
      [41, 48, 52, 55, 57],
      [43, 50, 52, 55, 59],
    ],
    [
      [48, 55, 62, 66, 71],
      [50, 57, 60, 64, 67],
      [45, 52, 59, 62, 64],
      [41, 48, 55, 57, 60],
    ],
  ];

  // Sparkling pentatonic upper sky notes
  private readonly melody = [72, 74, 76, 79, 81, 84, 86, 88];

  hydrate() {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      this.sfxEnabled = localStorage.getItem("googol-sfx") === "1";
      this.musicEnabled = localStorage.getItem("googol-music") === "1";
      const fx = getFxSettings();
      this.masterVolume = fx.masterVolume;
      this.sfxVolume = fx.sfxVolume;
      this.musicVolume = fx.musicVolume;
    } catch {
      this.sfxEnabled = false;
      this.musicEnabled = false;
    }
  }

  getState() {
    this.hydrate();
    return {
      sfxEnabled: this.sfxEnabled,
      musicEnabled: this.musicEnabled,
      masterVolume: this.masterVolume,
      sfxVolume: this.sfxVolume,
      musicVolume: this.musicVolume,
      musicMode: this.musicMode,
      altitude: this.altitude,
    };
  }

  private createNoiseBuffers(ctx: AudioContext) {
    const length = ctx.sampleRate * 2;
    const white = ctx.createBuffer(1, length, ctx.sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < length; i++) wData[i] = Math.random() * 2 - 1;
    this.whiteNoise = white;

    // Voss-style 7-pole pink noise for deep warm rocket roar
    const pink = ctx.createBuffer(1, length, ctx.sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.08;
      b6 = wn * 0.115926;
    }
    this.pinkNoise = pink;
  }

  private createReverbIR(ctx: AudioContext, duration = 2.0, decay = 2.5): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.78 * this.masterVolume;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Synthetic stereo hall reverb send
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createReverbIR(this.ctx);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.24;
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.compressor);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 * this.musicVolume : 0;
      this.musicGain.connect(this.compressor);
      this.musicGain.connect(this.reverbNode);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.7 * this.sfxVolume : 0;
      this.sfxGain.connect(this.compressor);

      this.createNoiseBuffers(this.ctx);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private midiToFreq(m: number): number {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  setSfxEnabled(on: boolean) {
    this.hydrate();
    this.sfxEnabled = on;
    try {
      localStorage.setItem("googol-sfx", on ? "1" : "0");
    } catch {}
    const ctx = this.ensureContext();
    if (ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(on ? 0.7 * this.sfxVolume : 0, ctx.currentTime, 0.04);
      if (on) this.playClick();
    }
  }

  setMusicEnabled(on: boolean) {
    this.hydrate();
    this.musicEnabled = on;
    try {
      localStorage.setItem("googol-music", on ? "1" : "0");
    } catch {}
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(on ? 0.34 * this.musicVolume : 0, ctx.currentTime, 0.12);
    if (on) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  setMasterVolume(vol: number) {
    this.hydrate();
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.78 * this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  setSfxVolume(vol: number) {
    this.hydrate();
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.sfxGain && this.sfxEnabled) {
      this.sfxGain.gain.setTargetAtTime(0.7 * this.sfxVolume, this.ctx.currentTime, 0.03);
    }
  }

  setMusicVolume(vol: number) {
    this.hydrate();
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.musicGain && this.musicEnabled) {
      this.musicGain.gain.setTargetAtTime(0.34 * this.musicVolume, this.ctx.currentTime, 0.04);
    }
  }

  setAltitude(exp0to100: number) {
    this.altitude = Math.max(0, Math.min(100, exp0to100));
  }

  setMusicMode(mode: MusicMode) {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    if (this.musicEnabled) {
      this.stopLoop();
      this.startLoop();
    }
  }

  resumeIfNeeded() {
    this.hydrate();
    if (this.musicEnabled) {
      this.ensureContext();
      this.startLoop();
    }
  }

  private startDrone() {
    if (this.droneOscA || !this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();

    oscA.type = "sine";
    oscA.frequency.value = 65.41; // C2 deep sub bed
    oscB.type = "triangle";
    oscB.frequency.value = 98.0; // G2 fifth harmonic drone
    oscB.detune.value = 4;

    filter.type = "lowpass";
    filter.frequency.value = 180;
    filter.Q.value = 0.7;

    lfo.type = "sine";
    lfo.frequency.value = 0.09; // slow 11s breathing cycle
    lfoDepth.gain.value = 75;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);

    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.065, ctx.currentTime + 1.8);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);

    oscA.start();
    oscB.start();
    lfo.start();
    this.droneOscA = oscA;
    this.droneOscB = oscB;
    this.droneFilter = filter;
    this.droneGain = g;
    this.droneLfo = lfo;
  }

  private stopDrone() {
    if (!this.droneOscA) return;
    const ctx = this.ctx;
    const a = this.droneOscA;
    const b = this.droneOscB;
    const l = this.droneLfo;
    const g = this.droneGain;
    this.droneOscA = null;
    this.droneOscB = null;
    this.droneLfo = null;
    this.droneGain = null;
    this.droneFilter = null;
    try {
      if (ctx && g) {
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
      }
      window.setTimeout(() => {
        try { a.stop(); } catch {}
        try { b?.stop(); } catch {}
        try { l?.stop(); } catch {}
      }, 650);
    } catch {}
  }

  private startLoop() {
    if (this.loopTimer !== null || typeof window === "undefined") return;
    this.startDrone();
    const tickMs =
      this.musicMode === "urgent"
        ? 195
        : this.musicMode === "launch"
          ? 165
          : this.musicMode === "victory"
            ? 240
            : this.musicMode === "play"
              ? 265
              : 540;

    const runStep = () => {
      if (!this.musicEnabled) {
        this.stopLoop();
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx || !this.musicGain) return;
      const now = ctx.currentTime;
      const bankIdx = Math.floor(this.step / 32) % this.chordBanks.length;
      const bank = this.chordBanks[bankIdx];
      const chordIdx = Math.floor(this.step / 8) % bank.length;
      const chord = bank[chordIdx];
      // Altitude opens filter cutoff from warm pad (460Hz) to bright orbit (2200Hz)
      const altBright = this.altitude * 16;
      if (this.droneFilter) {
        this.droneFilter.frequency.setTargetAtTime(160 + this.altitude * 2.2, now, 0.5);
      }

      // Lush warm pad every chord start
      if (this.step % 8 === 0) {
        const voices = this.altitude >= 45 ? chord : chord.slice(0, 4);
        for (const note of voices) {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = this.midiToFreq(note);
          filter.type = "lowpass";
          filter.frequency.value =
            (this.musicMode === "urgent"
              ? 1350
              : this.musicMode === "launch"
                ? 1850
                : this.musicMode === "victory"
                  ? 1650
                  : this.musicMode === "play"
                    ? 820
                    : 520) + altBright * 0.5;

          const dur = (tickMs * 8) / 1000;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.09, now + 0.28);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          osc.connect(filter);
          filter.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + dur + 0.05);
        }
      }

      // Driving arpeggio during play / urgent / launch / victory
      if (this.musicMode !== "ambient") {
        const octave = this.musicMode === "victory" || this.altitude >= 75 ? 24 : 12;
        const arpNote = chord[this.step % chord.length] + octave;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = this.musicMode === "urgent" || this.musicMode === "launch" ? "sawtooth" : "sine";
        osc.frequency.value = this.midiToFreq(arpNote);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value =
          (this.musicMode === "urgent" ? 1650 : 1150) + altBright * 0.45;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(
          this.musicMode === "urgent" ? 0.075 : this.musicMode === "launch" ? 0.085 : 0.1,
          now + 0.012,
        );
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.26);

        // Kick sub pulse
        if (
          this.step % 4 === 0 ||
          ((this.musicMode === "urgent" || this.musicMode === "launch") && this.step % 2 === 0)
        ) {
          const kick = ctx.createOscillator();
          const kg = ctx.createGain();
          kick.type = "sine";
          kick.frequency.setValueAtTime(118, now);
          kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          kg.gain.setValueAtTime(this.musicMode === "urgent" ? 0.28 : 0.19, now);
          kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          kick.connect(kg);
          kg.connect(this.musicGain);
          kick.start(now);
          kick.stop(now + 0.18);
        }

        // Crisp filtered hi-hat pulse in urgent / launch modes
        if (
          this.whiteNoise &&
          (this.musicMode === "urgent" || this.musicMode === "launch") &&
          this.step % 2 === 1
        ) {
          const src = ctx.createBufferSource();
          src.buffer = this.whiteNoise;
          const hp = ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = 6500;
          const hg = ctx.createGain();
          hg.gain.setValueAtTime(0.045, now);
          hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
          src.connect(hp);
          hp.connect(hg);
          hg.connect(this.musicGain);
          src.start(now, Math.random() * 1.5, 0.06);
        }
      } else if (this.step % 2 === 0 && Math.random() > 0.35) {
        // Stereo-panned glassy starlight plucks in ambient mode
        const mNote = this.melody[Math.floor(Math.random() * this.melody.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = this.midiToFreq(mNote);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
        osc.connect(g);
        if (typeof ctx.createStereoPanner === "function") {
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() - 0.5) * 1.1;
          g.connect(pan);
          pan.connect(this.musicGain);
        } else {
          g.connect(this.musicGain);
        }
        osc.start(now);
        osc.stop(now + 1.3);
      }

      // Soaring fifth shimmer when orbiting high (altitude >= 70)
      if (this.altitude >= 70 && this.step % 8 === 4) {
        const high = chord[0] + 24 + (this.step % 16 === 4 ? 7 : 0);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = this.midiToFreq(high);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.05, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.95);
      }

      this.step += 1;
    };

    runStep();
    this.loopTimer = window.setInterval(runStep, tickMs);
  }

  private stopLoop() {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (!this.musicEnabled) {
      this.stopDrone();
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol = 0.25,
    delay = 0,
    slideTo?: number,
    wet = false,
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    if (wet && this.reverbNode) g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  private noiseBurst(
    dur: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    vol = 0.24,
    delay = 0,
    usePink = true,
    q = 1.1,
    wet = false,
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const buf = usePink ? this.pinkNoise : this.whiteNoise;
    if (!buf) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(0.08, dur * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    if (wet && this.reverbNode) g.connect(this.reverbNode);
    src.start(now, Math.random() * 0.6, dur + 0.05);
  }

  playClick() {
    this.tone(720, 0.055, "sine", 0.14, 0, 960);
  }

  playKeyClick() {
    if (!this.sfxEnabled || !getFxSettings().keyClicks) return;
    this.noiseBurst(0.025, "highpass", 2800, 4200, 0.05, 0, false, 0.8);
    this.tone(540 + Math.random() * 120, 0.022, "triangle", 0.032, 0, 380);
  }

  playIgnitionStart() {
    // Pad clamp release clunk + soft pre-burn hiss
    this.tone(180, 0.08, "triangle", 0.18, 0, 90);
    this.noiseBurst(0.32, "bandpass", 320, 950, 0.14, 0.02, true, 0.9);
  }

  playSubmit() {
    this.tone(420, 0.12, "triangle", 0.2, 0, 740);
  }

  playUrgentTick() {
    this.tone(980, 0.06, "square", 0.075);
  }

  playReject() {
    this.tone(240, 0.12, "sawtooth", 0.17, 0, 175);
    this.tone(175, 0.16, "sawtooth", 0.15, 0.09, 130);
  }

  playJoin() {
    this.tone(523.25, 0.1, "sine", 0.19, 0, undefined, true);
    this.tone(659.25, 0.14, "sine", 0.19, 0.07, undefined, true);
  }

  playReact() {
    this.tone(660, 0.08, "sine", 0.15, 0, 880);
  }

  playSonicBoom() {
    // Crisp transient crack + booming sub shockwave
    this.noiseBurst(0.14, "bandpass", 1800, 260, 0.36, 0, false, 1.4, true);
    this.tone(145, 0.42, "sine", 0.34, 0, 36, true);
  }

  playStageSeparation() {
    // Metallic latch click + brief pneumatic puff
    this.tone(1120, 0.045, "square", 0.11, 0, 460);
    this.noiseBurst(0.22, "highpass", 1600, 3800, 0.13, 0.03, false, 0.7, true);
  }

  playDecoyImpact() {
    // Rising chirp slammed into a red crowd-spike barrier!
    this.tone(320, 0.22, "triangle", 0.18, 0, 720);
    this.noiseBurst(0.18, "bandpass", 900, 180, 0.28, 0.22, false, 1.2);
    this.tone(190, 0.22, "sawtooth", 0.2, 0.22, 68);
    this.tone(420, 0.28, "triangle", 0.16, 0.34, 210);
  }

  playStallFizzle() {
    this.noiseBurst(0.45, "lowpass", 950, 110, 0.18, 0, true, 1.5);
    this.tone(210, 0.32, "triangle", 0.14, 0.05, 88);
  }

  playRarityTick(progress01: number) {
    const f = 520 + Math.max(0, Math.min(1, progress01)) * 680;
    this.tone(f, 0.035, "sine", 0.065);
  }

  playRocketLaunch(tier: TierId) {
    if (tier === "stall") {
      this.playStallFizzle();
      return;
    }
    const dur =
      tier === "googol"
        ? 1.5
        : tier === "nebula"
          ? 1.25
          : tier === "comet"
            ? 1.0
            : tier === "drifter"
              ? 0.8
              : 0.55;
    const peak =
      tier === "googol"
        ? 0.42
        : tier === "nebula"
          ? 0.34
          : tier === "comet"
            ? 0.28
            : 0.2;
    // Deep pink-noise thrust roar sweeping upward as rocket accelerates
    this.noiseBurst(dur, "lowpass", 160, 1650, peak, 0, true, 0.9, tier === "googol");
    // Sub-bass rocket motor rumble
    this.tone(54, dur * 0.85, "sine", peak * 0.72, 0, tier === "googol" ? 96 : 78);
    this.sfxTimers.forEach(clearTimeout);
    this.sfxTimers = [];
    if (tier === "comet" || tier === "nebula" || tier === "googol") {
      this.sfxTimers.push(window.setTimeout(() => this.playSonicBoom(), Math.round(dur * 340)));
    }
    if (tier === "nebula" || tier === "googol") {
      this.sfxTimers.push(window.setTimeout(() => this.playStageSeparation(), Math.round(dur * 560)));
    }
  }

  playCollision() {
    // Dramatic Supernova Collision smash: metallic clang + noise blast + sub drop
    this.noiseBurst(0.28, "bandpass", 1400, 160, 0.38, 0, false, 1.3, true);
    this.tone(220, 0.35, "sawtooth", 0.28, 0, 52, true);
    this.tone(510, 0.22, "square", 0.14, 0.01, 140);
    this.tone(110, 0.45, "triangle", 0.3, 0.03, 40);
  }

  playTierReveal(tier: TierId) {
    if (tier === "stall") {
      this.playStallFizzle();
    } else if (tier === "echo") {
      this.tone(392, 0.2, "sine", 0.22, 0);
    } else if (tier === "decoy") {
      this.tone(540, 0.16, "triangle", 0.22, 0, 310);
      this.tone(300, 0.26, "sawtooth", 0.14, 0.11, 185);
    } else if (tier === "drifter") {
      this.tone(392, 0.18, "sine", 0.22, 0, undefined, true);
      this.tone(587.33, 0.28, "triangle", 0.22, 0.08, undefined, true);
    } else if (tier === "comet") {
      [523.25, 659.25, 783.99].forEach((f, i) =>
        this.tone(f, 0.32, "triangle", 0.22, i * 0.07, undefined, true),
      );
    } else if (tier === "nebula") {
      [440, 554.37, 659.25, 880].forEach((f, i) =>
        this.tone(f, 0.42, "sine", 0.22, i * 0.068, undefined, true),
      );
    } else {
      // One in a Googol golden reverb-drenched fanfare + cosmic sub!
      this.tone(130.81, 0.78, "sine", 0.32, 0, 98, true);
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) =>
        this.tone(f, 0.56, "triangle", 0.22, i * 0.062, undefined, true),
      );
      this.tone(2093, 0.65, "sine", 0.08, 0.42, undefined, true);
    }
  }

  playVictory() {
    this.tone(130.81, 0.9, "sine", 0.28, 0, undefined, true);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.tone(f, 0.62, "triangle", 0.24, i * 0.095, undefined, true),
    );
  }
}

export const soundEngine = new GoogolAudioEngine();
