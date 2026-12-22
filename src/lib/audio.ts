"use client";

import type { TierId } from "@/lib/types";

export type MusicMode = "ambient" | "play" | "urgent";

/**
 * Zero-MP3 procedural Web Audio synthesizer & adaptive cosmic soundtrack.
 * Starts muted by default (per user preference) with independent SFX & Music
 * toggles persisted in localStorage.
 */
class GoogolAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxEnabled = false;
  private musicEnabled = false;
  private musicMode: MusicMode = "ambient";
  private loopTimer: number | null = null;
  private step = 0;
  private hydrated = false;

  // Dreamy cosmic chord progression (MIDI notes: Cmaj9 -> Am9 -> Fmaj9 -> G6)
  private readonly chords: number[][] = [
    [48, 55, 59, 62, 64],
    [45, 52, 55, 59, 62],
    [41, 48, 52, 55, 57],
    [43, 50, 52, 55, 59],
  ];

  // Sparkling pentatonic sky notes
  private readonly melody = [72, 74, 76, 79, 81, 84, 86, 88];

  hydrate() {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      this.sfxEnabled = localStorage.getItem("googol-sfx") === "1";
      this.musicEnabled = localStorage.getItem("googol-music") === "1";
    } catch {
      this.sfxEnabled = false;
      this.musicEnabled = false;
    }
  }

  getState() {
    this.hydrate();
    return { sfxEnabled: this.sfxEnabled, musicEnabled: this.musicEnabled };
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
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.28 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.55 : 0;
      this.sfxGain.connect(this.masterGain);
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
      this.sfxGain.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.04);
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
    this.musicGain.gain.setTargetAtTime(on ? 0.28 : 0, ctx.currentTime, 0.12);
    if (on) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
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

  private startLoop() {
    if (this.loopTimer !== null || typeof window === "undefined") return;
    const tickMs =
      this.musicMode === "urgent"
        ? 210
        : this.musicMode === "play"
          ? 275
          : 550;

    const runStep = () => {
      if (!this.musicEnabled) {
        this.stopLoop();
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx || !this.musicGain) return;
      const now = ctx.currentTime;
      const chordIdx = Math.floor(this.step / 8) % this.chords.length;
      const chord = this.chords[chordIdx];

      // Lush warm pad every chord start
      if (this.step % 8 === 0) {
        for (const note of chord.slice(0, 4)) {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = this.midiToFreq(note);
          filter.type = "lowpass";
          filter.frequency.value =
            this.musicMode === "urgent"
              ? 1250
              : this.musicMode === "play"
                ? 880
                : 580;

          const dur = (tickMs * 8) / 1000;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.11, now + 0.35);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          osc.connect(filter);
          filter.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + dur + 0.05);
        }
      }

      // Energetic cosmic arpeggio during play & urgent modes
      if (this.musicMode === "play" || this.musicMode === "urgent") {
        const arpNote = chord[this.step % chord.length] + 12;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = this.musicMode === "urgent" ? "sawtooth" : "sine";
        osc.frequency.value = this.midiToFreq(arpNote);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = this.musicMode === "urgent" ? 1600 : 1200;

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(
          this.musicMode === "urgent" ? 0.09 : 0.12,
          now + 0.015,
        );
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.28);

        // Soft sub pulse bass
        if (this.step % 4 === 0 || (this.musicMode === "urgent" && this.step % 2 === 0)) {
          const kick = ctx.createOscillator();
          const kg = ctx.createGain();
          kick.type = "sine";
          kick.frequency.setValueAtTime(115, now);
          kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          kg.gain.setValueAtTime(this.musicMode === "urgent" ? 0.28 : 0.18, now);
          kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          kick.connect(kg);
          kg.connect(this.musicGain);
          kick.start(now);
          kick.stop(now + 0.18);
        }
      } else if (this.step % 2 === 0 && Math.random() > 0.35) {
        // Glassy starlight plucks in ambient mode
        const mNote =
          this.melody[Math.floor(Math.random() * this.melody.length)];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = this.midiToFreq(mNote);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 1.2);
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
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol = 0.28,
    delay = 0,
    slideTo?: number,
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
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  playClick() {
    this.tone(720, 0.055, "sine", 0.14, 0, 960);
  }

  playSubmit() {
    this.tone(420, 0.12, "triangle", 0.22, 0, 740);
  }

  playUrgentTick() {
    this.tone(980, 0.06, "square", 0.08);
  }

  playReject() {
    // Playful rubbery low double boop
    this.tone(240, 0.12, "sawtooth", 0.18, 0, 175);
    this.tone(175, 0.16, "sawtooth", 0.16, 0.09, 130);
  }

  playJoin() {
    this.tone(523.25, 0.1, "sine", 0.2, 0);
    this.tone(659.25, 0.14, "sine", 0.2, 0.07);
  }

  playReact() {
    this.tone(660, 0.08, "sine", 0.16, 0, 880);
  }

  playCollision() {
    // Dramatic Supernova Collision smash!
    this.tone(180, 0.32, "sawtooth", 0.32, 0, 58);
    this.tone(360, 0.25, "square", 0.2, 0.02, 110);
    this.tone(120, 0.4, "triangle", 0.3, 0.04, 48);
  }

  playTierReveal(tier: TierId) {
    if (tier === "stall") {
      this.tone(220, 0.25, "triangle", 0.22, 0, 140);
    } else if (tier === "echo") {
      this.tone(392, 0.18, "sine", 0.24, 0);
    } else if (tier === "decoy") {
      // Cheeky trap slide!
      this.tone(540, 0.16, "triangle", 0.24, 0, 320);
      this.tone(310, 0.24, "sawtooth", 0.15, 0.12, 195);
    } else if (tier === "drifter") {
      this.tone(392, 0.18, "sine", 0.22, 0);
      this.tone(587.33, 0.28, "triangle", 0.24, 0.09);
    } else if (tier === "comet") {
      [523.25, 659.25, 783.99].forEach((f, i) =>
        this.tone(f, 0.28, "triangle", 0.24, i * 0.075),
      );
    } else if (tier === "nebula") {
      [440, 554.37, 659.25, 880].forEach((f, i) =>
        this.tone(f, 0.36, "sine", 0.24, i * 0.07),
      );
    } else {
      // One in a Googol golden shimmering fanfare + cosmic sub!
      this.tone(130.81, 0.65, "sine", 0.32, 0, 98);
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) =>
        this.tone(f, 0.48, "triangle", 0.24, i * 0.065),
      );
    }
  }

  playVictory() {
    this.tone(130.81, 0.8, "sine", 0.28, 0);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.55, "triangle", 0.25, i * 0.1),
    );
  }
}

export const soundEngine = new GoogolAudioEngine();
