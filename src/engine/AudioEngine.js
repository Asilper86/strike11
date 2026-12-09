import { getUserSettings } from './UserProfileStore.js';

/**
 * Motor de Audio Sintetizado Broadcast (Web Audio API — iOS/Android/Desktop)
 * - Mezclador independiente: Efectos (SFX) y Ambiente de Estadio (Grada, Lluvia, Viento, Pitidos)
 */
const MUTE_KEY = 'strike11_muted_v5';
const LEGACY_MUTE_KEY = 'once_metros_muted_v4';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxBus = null;
    this.ambientBus = null;
    this.ambienceNodes = null;
    this.muted = false;
    const s = getUserSettings();
    this.sfxVolume = s.sfxVolume;
    this.ambientVolume = s.ambientVolume;

    try {
      const saved = localStorage.getItem(MUTE_KEY) ?? localStorage.getItem(LEGACY_MUTE_KEY);
      this.muted = saved === '1';
    } catch (_) {}

    const unlock = () => {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.ctx = new AC();
          this.setupBuses();
        }
      }
      if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        this.ctx.resume().catch(() => {});
      }
    };

    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(ev => {
      window.addEventListener(ev, unlock, { passive: true });
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          this.ctx.suspend().catch(() => {});
        } else if (!this.muted) {
          this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  setupBuses() {
    if (!this.ctx) return;
    this.sfxBus = this.ctx.createGain();
    this.ambientBus = this.ctx.createGain();
    this.sfxBus.connect(this.ctx.destination);
    this.ambientBus.connect(this.ctx.destination);
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx || !this.sfxBus || !this.ambientBus) return;
    const t = this.ctx.currentTime;
    const sfxVal = this.muted ? 0 : this.sfxVolume;
    const ambVal = this.muted ? 0 : this.ambientVolume;
    this.sfxBus.gain.setTargetAtTime(sfxVal, t, 0.04);
    this.ambientBus.gain.setTargetAtTime(ambVal, t, 0.08);
  }

  setVolumes({ sfxVolume, ambientVolume }) {
    if (typeof sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (typeof ambientVolume === 'number') this.ambientVolume = Math.max(0, Math.min(1, ambientVolume));
    this.applyVolumes();
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.setupBuses();
    }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getSfxOut() {
    return this.sfxBus || this.ctx.destination;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch (_) {}
    this.applyVolumes();
    return this.muted;
  }

  /* ==================== AMBIENTE CONTINUO DE ESTADIO ==================== */
  startStadiumAmbience({ atmosphere = 'night', windSpeed = 0 } = {}) {
    this.stopStadiumAmbience();
    const ctx = this.ensure();
    if (!ctx || !this.ambientBus) return;
    const t = ctx.currentTime;

    // 1. Murmullo continuo de grada (pink/brown noise loop 3s)
    const dur = 3.0;
    const len = Math.floor(ctx.sampleRate * dur);
    const crowdBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const cd = crowdBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + w * 0.024;
      b1 = 0.982 * b1 + w * 0.028;
      b2 = 0.945 * b2 + w * 0.036;
      const env = 0.92 + 0.08 * Math.sin((i / len) * Math.PI * 2);
      cd[i] = (b0 + b1 + b2) * 0.65 * env;
    }

    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = crowdBuf;
    crowdSrc.loop = true;

    const crowdFilt = ctx.createBiquadFilter();
    crowdFilt.type = 'bandpass';
    crowdFilt.frequency.setValueAtTime(520, t);
    crowdFilt.Q.setValueAtTime(0.8, t);

    const crowdGain = ctx.createGain();
    crowdGain.gain.setValueAtTime(0.001, t);
    crowdGain.gain.linearRampToValueAtTime(0.11, t + 0.8);

    crowdSrc.connect(crowdFilt).connect(crowdGain).connect(this.ambientBus);
    crowdSrc.start(t);

    // 2. Capa opcional de lluvia o viento fuerte
    let weatherSrc = null;
    let weatherGain = null;
    const hasRain = atmosphere === 'drizzle';
    const hasWind = Math.abs(windSpeed) >= 12 || atmosphere === 'snow';
    if (hasRain || hasWind) {
      const wBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const wd = wBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        wd[i] = (Math.random() * 2 - 1) * (hasRain ? 0.55 : 0.35);
      }
      weatherSrc = ctx.createBufferSource();
      weatherSrc.buffer = wBuf;
      weatherSrc.loop = true;

      const wFilt = ctx.createBiquadFilter();
      wFilt.type = hasRain ? 'highpass' : 'bandpass';
      wFilt.frequency.setValueAtTime(hasRain ? 2400 : 380, t);
      if (!hasRain) wFilt.Q.setValueAtTime(2.2, t);

      weatherGain = ctx.createGain();
      weatherGain.gain.setValueAtTime(0.001, t);
      weatherGain.gain.linearRampToValueAtTime(hasRain ? 0.055 : 0.045, t + 1.0);

      weatherSrc.connect(wFilt).connect(weatherGain).connect(this.ambientBus);
      weatherSrc.start(t);
    }

    this.ambienceNodes = { crowdSrc, crowdFilt, crowdGain, weatherSrc, weatherGain };
  }

  setAmbienceIntensity(tension = 0) {
    if (!this.ambienceNodes || !this.ctx) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, tension));
    this.ambienceNodes.crowdGain.gain.setTargetAtTime(0.10 + clamped * 0.14, t, 0.25);
    this.ambienceNodes.crowdFilt.frequency.setTargetAtTime(500 + clamped * 480, t, 0.25);
  }

  stopStadiumAmbience() {
    if (!this.ambienceNodes) return;
    const { crowdSrc, weatherSrc, crowdGain, weatherGain } = this.ambienceNodes;
    this.ambienceNodes = null;
    try {
      const t = this.ctx?.currentTime || 0;
      if (crowdGain) crowdGain.gain.setTargetAtTime(0.0001, t, 0.08);
      if (weatherGain) weatherGain.gain.setTargetAtTime(0.0001, t, 0.08);
      setTimeout(() => {
        try { crowdSrc?.stop(); crowdSrc?.disconnect(); } catch (_) {}
        try { weatherSrc?.stop(); weatherSrc?.disconnect(); } catch (_) {}
      }, 220);
    } catch (_) {}
  }

  /**
   * Pitidos de la grada local cuando tiras como visitante en un estadio rival
   */
  playAwayWhistles() {
    const ctx = this.ensure();
    if (!ctx || this.ambientVolume <= 0.02) return;
    const t = ctx.currentTime;
    const freqs = [1840, 2120, 2410];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const st = t + idx * 0.08;
      osc.frequency.setValueAtTime(f + Math.random() * 140, st);
      osc.frequency.linearRampToValueAtTime(f - 190, st + 0.55);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.028, st + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, st + 0.62);
      osc.connect(gain).connect(this.ambientBus || ctx.destination);
      osc.start(st);
      osc.stop(st + 0.66);
    });
  }

  /* ==================== EFECTOS DE SONIDO (SFX) ==================== */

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
    osc.connect(gain).connect(this.getSfxOut());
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
      osc.connect(gain).connect(this.getSfxOut());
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
      osc.connect(gain).connect(this.getSfxOut());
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
    osc.connect(gain).connect(this.getSfxOut());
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
    osc.connect(gain).connect(this.getSfxOut());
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
    src.connect(filt).connect(ng).connect(this.getSfxOut());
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
      osc.connect(gain).connect(this.getSfxOut());
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  playSave() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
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
    src.connect(filt).connect(gain).connect(this.getSfxOut());
    src.start(t);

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
    gSrc.connect(gFilt).connect(gGain).connect(this.getSfxOut());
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
    src.connect(filt).connect(gain).connect(this.getSfxOut());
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
    src.connect(filt).connect(gain).connect(this.getSfxOut());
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
        osc.connect(og).connect(this.getSfxOut());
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
    osc.connect(filt).connect(gain).connect(this.getSfxOut());
    osc.start(t);
    osc.stop(t + 0.62);
  }

  playTrophyFanfare() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.105;
      osc.frequency.setValueAtTime(f, st);
      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.13, st + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
      osc.connect(gain).connect(this.getSfxOut());
      osc.start(st);
      osc.stop(st + 0.58);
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
