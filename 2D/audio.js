/**
 * Lightweight Web Audio API sound synthesizer for Bubble Jumper.
 * Requires zero external audio files and unlocks gracefully on user gesture.
 */
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = this.readMutePreference();
    this.volume = this.readVolumePreference();
  }

  readMutePreference() {
    try {
      return window.localStorage.getItem("bubble-jumper-muted") === "true";
    } catch {
      return false;
    }
  }

  readVolumePreference() {
    try {
      const saved = window.localStorage.getItem("bubble-jumper-volume");
      if (saved === null) return 0.8;
      const volume = Number(saved);
      return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.8;
    } catch {
      return 0.8;
    }
  }

  ensureContext() {
    if (this.muted || this.volume === 0) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem("bubble-jumper-muted", String(this.muted));
    } catch {}
    return this.muted;
  }

  setVolume(volume) {
    this.volume = Math.min(1, Math.max(0, Number(volume) || 0));
    try {
      window.localStorage.setItem("bubble-jumper-volume", String(this.volume));
    } catch {}
    return this.volume;
  }

  playTone(freqStart, freqEnd, duration, type = "sine", gainVal = 0.14, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal * this.volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  jump() {
    this.playTone(260, 560, 0.14, "sine", 0.14);
  }

  bubbleCreate() {
    this.playTone(320, 720, 0.12, "sine", 0.14);
    this.playTone(540, 880, 0.09, "triangle", 0.08, 0.04);
  }

  bubblePop() {
    this.playTone(520, 180, 0.08, "sine", 0.13);
  }

  gem() {
    this.playTone(660, 880, 0.09, "triangle", 0.12);
    this.playTone(990, 1320, 0.12, "triangle", 0.11, 0.06);
  }

  switchActivate() {
    this.playTone(380, 570, 0.1, "square", 0.08);
    this.playTone(570, 760, 0.15, "triangle", 0.12, 0.07);
  }

  hurt() {
    this.playTone(280, 95, 0.24, "sawtooth", 0.12);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.18, "triangle", 0.13, idx * 0.085);
    });
  }

  gameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.96, 0.22, "sawtooth", 0.08, idx * 0.12);
    });
  }
}

window.soundFX = new SoundFX();
