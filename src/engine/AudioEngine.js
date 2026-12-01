/**
 * Motor de Audio Sintetizado Broadcast (Web Audio API — compatible con iOS/Android/Desktop)
 */
const MUTE_KEY = 'strike11_muted_v5';
const LEGACY_MUTE_KEY = 'once_metros_muted_v4';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      const saved = localStorage.getItem(MUTE_KEY) ?? localStorage.getItem(LEGACY_MUTE_KEY);
      this.muted = saved === '1';
    } catch (_) {}

    const unlock = () => {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };

    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(ev => {
      window.addEventListener(ev, unlock, { passive: true });
    });
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch (_) {}
    return this.muted;
  }

  playClick(freq = 540) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.32, t + 0.042);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  playPerfectLock() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [660, 880, 1175].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const st = t + idx * 0.032;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.085, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.15);
    });
  }

  playTensionPulse() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 0.19].forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, t + delay);
      osc.frequency.exponentialRampToValueAtTime(34, t + delay + 0.15);
      gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.1, t + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.17);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.18);
    });
  }

  playWhistle() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2780, t);
    lfo.frequency.setValueAtTime(35, t);
    lfoGain.gain.setValueAtTime(118, t);
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.105, t + 0.028);
    gain.gain.setValueAtTime(0.105, t + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.38);
    lfo.stop(t + 0.38);
  }

  playKick(power = 0.8, isPanenka = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = isPanenka ? 0.34 : power;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isPanenka ? 210 : (155 + p * 82), t);
    osc.frequency.exponentialRampToValueAtTime(isPanenka ? 75 : 32, t + 0.15);
    gain.gain.setValueAtTime(0.24 + p * 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);

    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.26));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(isPanenka ? 1400 : (920 + p * 560), t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16 + p * 0.15, t);
    src.connect(filt).connect(ng).connect(ctx.destination);
    src.start(t);
  }

  playPost() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [320, 685, 1255, 1910].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.22 / (i + 1), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  playSave() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Glove slap impact
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.2));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(640, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, t);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(t);

    // Subtle crowd reaction gasp/applause
    const gLen = Math.floor(ctx.sampleRate * 0.72);
    const gBuf = ctx.createBuffer(1, gLen, ctx.sampleRate);
    const gd = gBuf.getChannelData(0);
    for (let i = 0; i < gLen; i++) {
      gd[i] = (Math.random() * 2 - 1) * Math.sin((i / gLen) * Math.PI);
    }
    const gSrc = ctx.createBufferSource();
    gSrc.buffer = gBuf;
    const gFilt = ctx.createBiquadFilter();
    gFilt.type = 'bandpass';
    gFilt.frequency.setValueAtTime(980, t + 0.05);
    gFilt.Q.setValueAtTime(1.1, t + 0.05);
    const gGain = ctx.createGain();
    gGain.gain.setValueAtTime(0.11, t + 0.05);
    gSrc.connect(gFilt).connect(gGain).connect(ctx.destination);
    gSrc.start(t + 0.05);
  }

  playNetSwish() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(1550, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.19, t);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(t);
  }

  playCrowdGoal(isBig = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = isBig ? 2.0 : 1.65;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2 + w * 0.07) * 1.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(640, t);
    filt.frequency.linearRampToValueAtTime(isBig ? 1420 : 1240, t + 0.42);
    filt.Q.setValueAtTime(0.7, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(isBig ? 0.34 : 0.28, t + 0.14);
    gain.gain.setValueAtTime(isBig ? 0.3 : 0.25, t + 0.95);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt).connect(gain).connect(ctx.destination);
    src.start(t);

    if (isBig) {
      [523.25, 659.25].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + 0.06 + idx * 0.04);
        og.gain.setValueAtTime(0.001, t + 0.06);
        og.gain.linearRampToValueAtTime(0.065, t + 0.14);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
        osc.connect(og).connect(ctx.destination);
        osc.start(t + 0.06);
        osc.stop(t + 0.65);
      });
    }
  }

  playMissCrowd() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(128, t + 0.56);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(520, t);
    gain.gain.setValueAtTime(0.085, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(filt).connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.62);
  }

  playTrophyFanfare() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.11;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.12, st + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.48);
      osc.connect(gain).connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.5);
    });
  }
}

export const audio = new AudioEngine();

export function vibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch (_) {}
}
