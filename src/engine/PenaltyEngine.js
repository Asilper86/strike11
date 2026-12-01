import { DIFFICULTY_PRESETS } from '../data/index.js';
import { audio, vibrate } from './AudioEngine.js';
import { DeformableNet } from './DeformableNet.js';
import { MatchRenderer } from './Renderer.js';
import { computeAdaptiveMatchProfile } from './DifficultyProfile.js';

/**
 * Motor físico y jugable de tandas de penaltis (60 FPS + 2x substeps)
 * - Dificultad 100% adaptativa al nivel (★ rating) de tu club y del rival
 * - Cámara dinámica con seguimiento lateral, slow-motion en momentos clave y tensión en tiros decisivos
 * - Lanzamientos con efecto Magnus, zona dulce dinámica y tiros Panenka de clubes élite
 */
export class PenaltyEngine {
  constructor(canvas, onHudUpdate, onMatchEnd) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;

    this.GOAL_W = 7.32;
    this.GOAL_H = 2.44;
    this.GOAL_Z = 11.0;
    this.GOAL_DEPTH = 2.25;
    this.BALL_R = 0.22;

    this.net = new DeformableNet(this.GOAL_W, this.GOAL_H, this.GOAL_Z, this.GOAL_DEPTH);
    this.renderer = new MatchRenderer(this);

    this.rafId = null;
    this.lastTime = 0;
    this.running = false;
    this.width = 900;
    this.height = 560;

    this.cam = { x: 0, z: -5.4, y: 2.0, targetX: 0, targetZ: -5.4, targetY: 2.0, shake: 0 };
    this.postVib = 0;
    this.crowdExcitement = 0;
    this.impactFlash = 0;
    this.slowMoTimer = 0;
    this.goalCelebTimer = 0;
    this.lastGoalTeam = null;

    this.mode = 'league'; // 'league' | 'knockout' | 'quick'
    this.competitionTheme = 'laliga';
    this.matchLabel = '';
    this.difficultyId = 'pro';
    this.difficulty = DIFFICULTY_PRESETS.pro;
    this.profile = null;
    this.atmosphere = 'night'; // 'night' | 'twilight' | 'ucl_starlight' | 'drizzle'
    this.stadiumEffects = { tifoMosaic: false, flares: false, gkTribute: false, bannerText: '' };
    this.matchElapsed = 0;
    this.emberParticles = [];

    this.homeTeam = null;
    this.awayTeam = null;
    this.userSide = 'home';
    this.homeKicks = [];
    this.awayKicks = [];
    this.turnIndex = 0;
    this.phase = 'idle';
    this.phaseTimer = 0;

    this.shootStep = 0;
    this.meterPos = 0.5;
    this.meterDir = 1;
    this.chosenAimX = 0;
    this.chosenAimY = 0.5;
    this.chosenPower = 0.72;

    this.pointerX = 0;
    this.pointerY = 1.15;
    this.hasHoverPointer = false;
    this.playerDived = false;
    this.tapMarker = { x: 0, y: 1.15, timer: 0 };
    this.cpuShotTarget = { x: 0, y: 1.2, power: 0.75, spinY: 0, missOut: false, panenka: false };
    this.hintVisible = false;
    this.shotResolved = false;
    this.matchPointInfo = null;

    this.kicker = {
      x: -1.6, z: -3.4, speed: 0, stride: 0, lean: 0,
      state: 'idle', kickT: 0, power: 0.7, height: 0.5, reaction: 0
    };
    this.keeper = {
      x: 0, y: 0, z: this.GOAL_Z - 0.48,
      vx: 0, vy: 0,
      airborne: false, sliding: false, diving: false,
      angle: 0, targetAngle: 0, side: 0,
      targetX: 0, targetY: 1.1,
      reachExt: 0, reaction: 0, caughtBall: false
    };
    this.ball = {
      x: 0, y: this.BALL_R, z: 0,
      vx: 0, vy: 0, vz: 0,
      spinX: 0, spinY: 0, rot: 0,
      active: false, held: false, netHit: false, isSweetSpot: false, isPanenka: false, trail: []
    };

    this.banner = { text: '', sub: '', color: '#fff', timer: 0 };
    this.telemetry = { text: '', accent: '#38bdf8', timer: 0 };
    this.particles = [];
    this.slideMarks = [];
    this.lastShotKmh = 0;
    this.stats = this.createEmptyStats();

    this.crowdSeeds = Array.from({ length: 220 }, () => ({
      x: Math.random(),
      row: Math.floor(Math.random() * 5),
      color: ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f8fafc', '#fb923c', '#a855f7'][Math.floor(Math.random() * 7)],
      clubTint: Math.random() < 0.48 ? 1 : Math.random() < 0.25 ? 2 : 0,
      phase: Math.random() * Math.PI * 2
    }));

    this.bindEvents();
  }

  createEmptyStats() {
    return {
      userGoals: 0,
      userShots: 0,
      userSaves: 0,
      cpuShots: 0,
      maxShotKmh: 0,
      sweetSpotHits: 0,
      topCorners: 0
    };
  }

  bindEvents() {
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', () => setTimeout(this.resize, 160));

    const toGoalPlane = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = (clientX - rect.left) * (this.width / rect.width);
      const sy = (clientY - rect.top) * (this.height / rect.height);
      return this.screenToGoalPlane(sx, sy);
    };

    this.canvas.addEventListener('pointermove', e => {
      if (!this.running) return;
      if (e.pointerType === 'mouse') this.hasHoverPointer = true;
      const p = toGoalPlane(e.clientX, e.clientY);
      this.pointerX = Math.max(-4.4, Math.min(4.4, p.x));
      this.pointerY = Math.max(0.15, Math.min(2.9, p.y));
    });

    this.canvas.addEventListener('pointerdown', e => {
      if (!this.running) return;
      e.preventDefault();
      const p = toGoalPlane(e.clientX, e.clientY);
      this.pointerX = Math.max(-4.4, Math.min(4.4, p.x));
      this.pointerY = Math.max(0.15, Math.min(2.9, p.y));
      this.handleActionInput(true);
    });

    window.addEventListener('keydown', e => {
      if (!this.running) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.handleActionInput(false);
      } else if (!this.isUserShooting()) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.quickDive('left');
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.quickDive('center');
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.quickDive('right');
      }
    });
  }

  resize() {
    const stage = this.canvas.parentElement;
    if (!stage) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = stage.getBoundingClientRect();
    this.width = Math.max(280, rect.width);
    this.height = Math.max(220, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  project(x, y, z) {
    const isPortrait = this.height > this.width * 0.92;
    const fov = isPortrait ? this.width * 1.15 : Math.min(this.width * 0.92, this.height * 1.5);
    const dz = Math.max(0.55, z - this.cam.z);
    const scale = fov / dz;
    const horizonY = this.height * (isPortrait ? 0.41 : 0.42);
    return {
      x: this.width * 0.5 + (x - this.cam.x) * scale,
      y: horizonY + (this.cam.y - y) * scale,
      scale
    };
  }

  screenToGoalPlane(sx, sy) {
    const p0 = this.project(0, 0, this.GOAL_Z);
    const p1 = this.project(1, 1, this.GOAL_Z);
    const pxPerM = p1.x - p0.x;
    return { x: (sx - p0.x) / pxPerM, y: (p0.y - sy) / pxPerM };
  }

  pickAtmosphere(themeId, homeTeam) {
    if (themeId === 'ucl') return 'ucl_starlight';
    if (themeId === 'uel' || themeId === 'uecl') return 'night';
    const seed = (homeTeam?.id || 'rma').split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) + Math.floor(Math.random() * 5);
    const roll = seed % 6;
    if (roll === 0 || (themeId === 'premier' && roll === 1)) return 'drizzle';
    if (roll === 2) return 'twilight';
    return 'night';
  }

  startMatch({ mode, homeTeam, awayTeam, userSide, competitionTheme = 'laliga', matchLabel = '', difficulty = 'pro', careerMods = null }) {
    this.mode = mode;
    this.homeTeam = homeTeam;
    this.awayTeam = awayTeam;
    this.userSide = userSide;
    this.competitionTheme = competitionTheme;
    this.matchLabel = matchLabel;
    this.difficultyId = difficulty;
    this.difficulty = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.pro;

    const userTeam = userSide === 'home' ? homeTeam : awayTeam;
    const rivalTeam = userSide === 'home' ? awayTeam : homeTeam;
    this.profile = computeAdaptiveMatchProfile(userTeam, rivalTeam, difficulty, {
      isKnockout: mode === 'knockout',
      isAway: userSide === 'away',
      competitionTheme,
      careerMods
    });
    this.atmosphere = this.pickAtmosphere(competitionTheme, homeTeam);

    const se = careerMods?.stadiumEffects || {};
    const isBigFinal = mode === 'knockout' && /final/i.test(matchLabel);
    this.stadiumEffects = {
      tifoMosaic: Boolean(se.tifoMosaic || isBigFinal),
      flares: Boolean(se.flares || isBigFinal),
      gkTribute: Boolean(se.gkTribute),
      bannerText: se.bannerText || (isBigFinal ? 'AMBIENTE DE GRAN FINAL' : '')
    };
    this.matchElapsed = 0;
    this.emberParticles = [];

    this.homeKicks = [];
    this.awayKicks = [];
    this.turnIndex = 0;
    this.particles = [];
    this.slideMarks = [];
    this.banner.timer = 0;
    this.telemetry = this.stadiumEffects.tifoMosaic
      ? { text: `🏟️ ${this.stadiumEffects.bannerText || 'MOSAICO ÉPICO'}`, accent: '#ff4d1c', timer: 3.6 }
      : this.stadiumEffects.gkTribute
        ? { text: '🧤 OVACIÓN AL GUARDAMETA', accent: '#38bdf8', timer: 3.2 }
        : { text: '', accent: '#38bdf8', timer: 0 };
    this.impactFlash = 0;
    this.slowMoTimer = 0;
    this.goalCelebTimer = 0;
    this.lastGoalTeam = null;
    this.stats = this.createEmptyStats();
    this.running = true;

    this.resize();
    this.setupNextTurn();
    if (this.stadiumEffects.tifoMosaic) {
      this.crowdExcitement = 1.35;
      audio.playCrowdGoal(false);
    }
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);

    const loop = now => {
      if (!this.running) return;
      const rawDt = Math.min(0.035, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const dt = this.slowMoTimer > 0 ? rawDt * 0.34 : rawDt;
      if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);

      this.update(dt);
      this.renderer.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  isHomeTurn() { return this.turnIndex % 2 === 0; }
  isUserShooting() {
    return (this.isHomeTurn() && this.userSide === 'home') || (!this.isHomeTurn() && this.userSide === 'away');
  }
  getKickingTeam() { return this.isHomeTurn() ? this.homeTeam : this.awayTeam; }
  getDefendingTeam() { return this.isHomeTurn() ? this.awayTeam : this.homeTeam; }
  getUserTeam() { return this.userSide === 'home' ? this.homeTeam : this.awayTeam; }
  getRivalTeam() { return this.userSide === 'home' ? this.awayTeam : this.homeTeam; }

  /**
   * Detecta si el lanzamiento actual es decisivo (match point, obligación de marcar o muerte súbita)
   */
  computeMatchPointInfo() {
    const hTaken = this.homeKicks.length;
    const aTaken = this.awayKicks.length;
    const { home, away } = this.getScore();
    const roundNum = Math.floor(this.turnIndex / 2) + 1;
    const shooting = this.isUserShooting();

    if (this.mode !== 'league' && roundNum > 5) {
      if (hTaken !== aTaken) {
        const kickingScore = this.isHomeTurn() ? home : away;
        const otherScore = this.isHomeTurn() ? away : home;
        if (kickingScore < otherScore) {
          return {
            urgent: true,
            label: shooting ? '¡OBLIGADO A MARCAR!' : '¡SI PARAS, GANAS!',
            color: shooting ? '#ef4444' : '#22c55e'
          };
        }
        if (kickingScore > otherScore) {
          return {
            urgent: true,
            label: shooting ? '¡SI MARCAS, GANAS!' : '¡PARADA O DERROTA!',
            color: shooting ? '#facc15' : '#ef4444'
          };
        }
      }
      return { urgent: true, label: `MUERTE SÚBITA · R${roundNum}`, color: '#f59e0b' };
    }

    if (this.mode !== 'league') {
      const kTaken = this.isHomeTurn() ? hTaken : aTaken;
      const oTaken = this.isHomeTurn() ? aTaken : hTaken;
      const kScore = this.isHomeTurn() ? home : away;
      const oScore = this.isHomeTurn() ? away : home;
      const kRemAfter = Math.max(0, 5 - (kTaken + 1));
      const oRem = Math.max(0, 5 - oTaken);

      if (kScore + 1 > oScore + oRem) {
        return {
          urgent: true,
          label: shooting ? '¡SI MARCAS, GANAS!' : '¡PARADA O DERROTA!',
          color: shooting ? '#facc15' : '#ef4444'
        };
      }
      if (kScore + kRemAfter < oScore) {
        return {
          urgent: true,
          label: shooting ? '¡OBLIGADO A MARCAR!' : '¡SI PARAS, GANAS!',
          color: shooting ? '#ef4444' : '#22c55e'
        };
      }
    } else if (roundNum === 5) {
      return { urgent: false, label: 'ÚLTIMA RONDA DE TANDA', color: '#38bdf8' };
    }

    return null;
  }

  setupNextTurn() {
    this.net.reset();
    this.ball = {
      x: 0, y: this.BALL_R, z: 0,
      vx: 0, vy: 0, vz: 0,
      spinX: 0, spinY: 0, rot: 0,
      active: false, held: false, netHit: false, isSweetSpot: false, isPanenka: false, trail: []
    };
    this.kicker = {
      x: -1.55, z: -3.4, speed: 0, stride: 0, lean: 0,
      state: 'idle', kickT: 0, power: 0.72, height: 0.5, reaction: 0
    };
    this.keeper = {
      x: 0, y: 0, z: this.GOAL_Z - 0.48,
      vx: 0, vy: 0, airborne: false, sliding: false, diving: false,
      angle: 0, targetAngle: 0, side: 0, targetX: 0, targetY: 1.1,
      reachExt: 0, reaction: 0, caughtBall: false
    };
    this.cam.targetX = 0;
    this.cam.targetZ = -5.4;
    this.cam.targetY = 2.0;
    this.playerDived = false;
    this.hintVisible = false;
    this.shotResolved = false;
    this.matchPointInfo = this.computeMatchPointInfo();

    audio.playWhistle();
    if (this.matchPointInfo?.urgent) {
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.7);
      setTimeout(() => { if (this.running) audio.playTensionPulse(); }, 280);
    }

    if (this.isUserShooting()) {
      this.phase = 'user_shoot_aim';
      this.shootStep = 0;
      this.meterPos = 0.5;
      this.meterDir = Math.random() < 0.5 ? 1 : -1;
    } else {
      this.phase = 'cpu_prepare';
      this.phaseTimer = 0;
      this.prepareCpuShot();
    }
    this.notifyHud();
  }

  prepareCpuShot() {
    const p = this.profile;
    const hw = this.GOAL_W * 0.5;
    const missOut = Math.random() < p.cpuMissChance;
    const isPanenka = !missOut && Math.random() < p.cpuPanenkaChance;

    let tx, ty, power, spinY;
    if (missOut) {
      const s = Math.random() < 0.5 ? -1 : 1;
      tx = s * (hw + 0.22 + Math.random() * 0.68);
      ty = 1.45 + Math.random() * 1.38;
      power = p.cpuPowerMin + Math.random() * (p.cpuPowerMax - p.cpuPowerMin);
      spinY = (Math.random() - 0.5) * p.cpuCurveMax;
    } else if (isPanenka) {
      tx = (Math.random() - 0.5) * 0.95;
      ty = 1.38 + Math.random() * 0.62;
      power = 0.32 + Math.random() * 0.08;
      spinY = (Math.random() - 0.5) * 0.7;
    } else {
      const aimCorner = Math.random() < p.cpuCornerBias;
      if (aimCorner) {
        const side = Math.random() < 0.5 ? -1 : 1;
        // Equipos élite ajustan mucho más al palo y la escuadra
        const minEdge = 1.55 + p.rivalNorm * 1.15;
        const maxEdge = hw - 0.22;
        tx = side * (minEdge + Math.random() * Math.max(0.25, maxEdge - minEdge));
        if (Math.random() < p.cpuTopCornerRate) {
          ty = 1.58 + Math.random() * 0.66; // Escuadra
        } else {
          ty = 0.28 + Math.random() * 1.32; // Raso o media altura ajustado
        }
      } else {
        tx = (Math.random() - 0.5) * 2.4;
        ty = 0.36 + Math.random() * 1.65;
      }
      power = p.cpuPowerMin + Math.random() * (p.cpuPowerMax - p.cpuPowerMin);
      // Curva hacia adentro o abriendo hacia el palo en equipos de alto nivel
      spinY = (Math.random() - 0.5) * 2 * p.cpuCurveMax;
    }

    this.cpuShotTarget = { x: tx, y: ty, power, spinY, missOut, panenka: isPanenka };
  }

  triggerKeeperDive(tx, ty, speedMult = 1.0) {
    const gk = this.keeper;
    if (gk.diving) return;
    gk.diving = true;
    gk.airborne = true;
    gk.sliding = false;
    gk.targetX = Math.max(-3.65, Math.min(3.65, tx));
    gk.targetY = Math.max(0.32, Math.min(2.38, ty));
    gk.side = gk.targetX >= gk.x ? 1 : -1;

    const dx = gk.targetX - gk.x;
    const dy = Math.max(0, gk.targetY - 1.05);
    const flightT = 0.37 / Math.max(0.8, speedMult);
    const maxVx = 9.4 * speedMult;
    gk.vx = Math.max(-maxVx, Math.min(maxVx, dx / flightT));
    gk.vy = Math.max(1.4, Math.min(6.35, (dy + 0.5 * 11.5 * flightT * flightT) / flightT));
    gk.targetAngle = gk.side * Math.min(1.42, Math.abs(dx) * 0.42 + (ty < 0.9 ? 0.52 : 0.24));
  }

  quickDive(zone) {
    if (!this.running || this.isUserShooting() || this.playerDived) return;
    if (!this.hintVisible && this.phase !== 'ball_flight') return;
    const t = this.cpuShotTarget;
    let tx = 0;
    let ty = Math.max(0.45, Math.min(2.05, t.y));
    if (zone === 'left') tx = -2.55;
    else if (zone === 'right') tx = 2.55;
    else tx = 0;

    this.playerDived = true;
    this.tapMarker = { x: tx, y: ty, timer: 0.45 };
    this.triggerKeeperDive(tx, ty, this.profile?.userGkDiveMult || 1.0);
    audio.playClick(430);
    vibrate(16);
  }

  handleActionInput(fromPointer) {
    if (!this.running) return;

    if (this.phase === 'user_shoot_aim') {
      vibrate(12);
      if (this.shootStep === 0) {
        audio.playClick(520);
        this.chosenAimX = (this.meterPos - 0.5) * 2;
        this.shootStep = 1;
        this.meterPos = 0.14;
        this.meterDir = 1;
      } else if (this.shootStep === 1) {
        audio.playClick(660);
        this.chosenAimY = this.meterPos;
        this.shootStep = 2;
        this.meterPos = 0.08;
        this.meterDir = 1;
      } else {
        this.chosenPower = this.meterPos;
        const p = this.profile;
        if (this.chosenPower >= p.sweetMin && this.chosenPower <= p.sweetMax) {
          audio.playPerfectLock();
        } else {
          audio.playClick(780);
        }
        this.phase = 'user_runup';
        this.phaseTimer = 0;
        this.kicker.state = 'runup';
        this.kicker.power = this.chosenPower;
        this.kicker.height = this.chosenAimY;
        this.cam.targetZ = -4.1;
        this.cam.targetY = 1.84;
      }
      this.notifyHud();
    } else if (!this.isUserShooting() && (this.phase === 'cpu_prepare' || this.phase === 'cpu_runup' || this.phase === 'ball_flight')) {
      if (!this.playerDived && (this.hintVisible || this.phase === 'ball_flight')) {
        this.playerDived = true;
        this.tapMarker = { x: this.pointerX, y: this.pointerY, timer: 0.45 };
        this.triggerKeeperDive(this.pointerX, this.pointerY, this.profile?.userGkDiveMult || 1.0);
        audio.playClick(430);
        vibrate(16);
      } else if (!fromPointer && this.hintVisible && !this.playerDived) {
        this.playerDived = true;
        this.triggerKeeperDive(this.pointerX, this.pointerY, this.profile?.userGkDiveMult || 1.0);
      }
    }
  }

  launchUserBall() {
    const p = this.profile;
    const hw = this.GOAL_W * 0.5;
    let targetX = this.chosenAimX * (hw + 0.5);
    let targetY = 0.24 + this.chosenAimY * (this.GOAL_H + 0.34);
    const isSweetSpot = this.chosenPower >= p.sweetMin && this.chosenPower <= p.sweetMax;

    if (this.chosenPower > p.sweetMax + 0.03) {
      const excess = (this.chosenPower - (p.sweetMax + 0.03)) / Math.max(0.08, 1 - (p.sweetMax + 0.03));
      targetY += 0.48 + excess * 1.42;
      targetX += (Math.random() - 0.5) * 0.68 * excess;
    } else if (this.chosenPower < 0.24) {
      targetY *= 0.62;
    }

    const flightT = (0.74 - this.chosenPower * 0.27) * (isSweetSpot ? 0.94 : 1.0);
    const g = 9.81;
    const spinY = -this.chosenAimX * (2.6 + this.chosenPower * 3.2);
    const magnusX = spinY * 0.42;

    const b = this.ball;
    b.active = true;
    b.x = 0; b.y = this.BALL_R; b.z = 0;
    b.spinY = spinY;
    b.spinX = 8 + this.chosenPower * 13;
    b.vz = this.GOAL_Z / flightT;
    b.vx = (targetX - 0.5 * magnusX * flightT * flightT) / flightT;
    b.vy = (targetY - this.BALL_R + 0.5 * g * flightT * flightT) / flightT;
    b.trail = [];
    b.isSweetSpot = isSweetSpot;
    b.isPanenka = false;

    this.lastShotKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);
    this.stats.userShots++;
    if (isSweetSpot) this.stats.sweetSpotHits++;
    if (this.lastShotKmh > this.stats.maxShotKmh) this.stats.maxShotKmh = this.lastShotKmh;

    audio.playKick(this.chosenPower, false);
    vibrate(isSweetSpot ? [18, 16, 26] : (this.chosenPower > 0.72 ? 24 : 15));
    this.cam.shake = (isSweetSpot ? 4.2 : 2.6) + this.chosenPower * 4.8;
    this.cam.targetZ = -2.35;
    this.cam.targetY = 1.7;
    this.cam.targetX = Math.max(-0.85, Math.min(0.85, targetX * 0.2));
    this.spawnTurf(0, 0, isSweetSpot ? 18 : 13);

    // Decisión del portero IA completamente adaptada al nivel del club rival
    const readsRight = Math.random() < p.gkReadChance;
    let dx, dy;
    if (readsRight) {
      // Un tiro Sweet Spot dificulta ligeramente la precisión de lectura del portero
      const err = p.gkErrorSpread * (isSweetSpot ? 1.18 : 1.0);
      dx = targetX + (Math.random() - 0.5) * err;
      dy = Math.max(0.32, Math.min(2.28, targetY + (Math.random() - 0.5) * err * 0.7));
    } else {
      dx = (targetX >= 0 ? -1 : 1) * (1.25 + Math.random() * 1.95);
      dy = 0.45 + Math.random() * 1.3;
    }
    this.triggerKeeperDive(dx, dy, p.gkDiveSpeedMult);

    this.kicker.state = 'followthrough';
    this.kicker.kickT = 0;
    this.phase = 'ball_flight';
    this.phaseTimer = 0;
    this.shotResolved = false;
  }

  launchCpuBall() {
    const t = this.cpuShotTarget;
    const isPanenka = Boolean(t.panenka);
    const flightT = isPanenka ? 0.96 : (0.71 - t.power * 0.205);
    const g = 9.81;
    const magnusX = t.spinY * 0.42;

    const b = this.ball;
    b.active = true;
    b.x = 0; b.y = this.BALL_R; b.z = 0;
    b.spinY = t.spinY;
    b.spinX = isPanenka ? -6 : 12;
    b.vz = this.GOAL_Z / flightT;
    b.vx = (t.x - 0.5 * magnusX * flightT * flightT) / flightT;
    b.vy = (t.y - this.BALL_R + 0.5 * g * flightT * flightT) / flightT;
    b.trail = [];
    b.isSweetSpot = false;
    b.isPanenka = isPanenka;
    this.lastShotKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);
    this.stats.cpuShots++;

    audio.playKick(t.power, isPanenka);
    vibrate(14);
    this.cam.shake = isPanenka ? 1.5 : 3.2;
    this.cam.targetZ = -2.6;
    this.cam.targetX = Math.max(-0.75, Math.min(0.75, t.x * 0.16));
    this.spawnTurf(0, 0, isPanenka ? 6 : 12);

    this.kicker.state = 'followthrough';
    this.kicker.kickT = 0;
    this.phase = 'ball_flight';
    this.phaseTimer = 0;
    this.shotResolved = false;
  }

  spawnTurf(wx, wz, count = 8, color = '#4ade80') {
    const p = this.project(wx, 0.05, wz);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 14,
        y: p.y,
        vx: (Math.random() - 0.5) * 130,
        vy: -48 - Math.random() * 102,
        size: 2.5 + Math.random() * 3.2,
        color: i % 3 === 0 ? '#92400e' : color,
        life: 0.38 + Math.random() * 0.36
      });
    }
  }

  spawnSparks(wx, wy, wz) {
    const p = this.project(wx, wy, wz);
    for (let i = 0; i < 28; i++) {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 310,
        vy: (Math.random() - 0.5) * 280,
        size: 2.8 + Math.random() * 3.8,
        color: i % 3 === 0 ? '#facc15' : i % 3 === 1 ? '#fef08a' : '#ffffff',
        life: 0.36 + Math.random() * 0.32
      });
    }
  }

  spawnConfetti(team) {
    const colors = [team.primary, team.secondary, '#facc15', '#ffffff'];
    for (let i = 0; i < 72; i++) {
      this.particles.push({
        x: this.width * (0.1 + Math.random() * 0.8),
        y: this.height * 0.22,
        vx: (Math.random() - 0.5) * 360,
        vy: -155 - Math.random() * 215,
        size: 4 + Math.random() * 5.2,
        color: colors[i % colors.length],
        life: 1.25 + Math.random() * 0.78
      });
    }
  }

  update(dt) {
    this.matchElapsed += dt;
    this.cam.x += (this.cam.targetX - this.cam.x) * Math.min(1, dt * 4.5);
    this.cam.z += (this.cam.targetZ - this.cam.z) * Math.min(1, dt * 4.6);
    this.cam.y += (this.cam.targetY - this.cam.y) * Math.min(1, dt * 4.6);
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 26);
    if (this.postVib > 0) this.postVib = Math.max(0, this.postVib - dt * 18);
    if (this.impactFlash > 0) this.impactFlash = Math.max(0, this.impactFlash - dt * 4.5);
    if (this.goalCelebTimer > 0) this.goalCelebTimer = Math.max(0, this.goalCelebTimer - dt);
    const minCrowd = this.stadiumEffects.tifoMosaic ? 0.65 : 0;
    this.crowdExcitement = Math.max(minCrowd, this.crowdExcitement - dt * 0.68);
    if (this.banner.timer > 0) this.banner.timer = Math.max(0, this.banner.timer - dt);
    if (this.telemetry.timer > 0) this.telemetry.timer = Math.max(0, this.telemetry.timer - dt);
    if (this.tapMarker.timer > 0) this.tapMarker.timer = Math.max(0, this.tapMarker.timer - dt);

    // Chispas y brillos ascendentes de las bengalas de luz en grada (Mosaico Épico / Caldera)
    if (this.stadiumEffects.flares) {
      if (this.emberParticles.length < 42 && Math.random() < dt * 22) {
        const uTeam = this.getUserTeam();
        const isPortrait = this.height > this.width * 0.92;
        const horizonY = this.height * (isPortrait ? 0.41 : 0.42);
        const flareSlot = Math.floor(Math.random() * 6);
        const fx = this.width * (0.1 + flareSlot * 0.16) + (Math.random() - 0.5) * 18;
        this.emberParticles.push({
          x: fx,
          y: horizonY - 22 - Math.random() * 24,
          vx: (Math.random() - 0.5) * 26,
          vy: -24 - Math.random() * 38,
          size: 1.8 + Math.random() * 2.6,
          color: Math.random() < 0.45 ? '#facc15' : (Math.random() < 0.7 ? '#ff6a2b' : (uTeam?.primary || '#ffffff')),
          life: 1.0 + Math.random() * 1.1,
          maxLife: 2.1
        });
      }
      for (let i = this.emberParticles.length - 1; i >= 0; i--) {
        const ep = this.emberParticles[i];
        ep.x += (ep.vx + Math.sin(this.matchElapsed * 3.5 + i) * 14) * dt;
        ep.y += ep.vy * dt;
        ep.life -= dt;
        if (ep.life <= 0) this.emberParticles.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 340 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    this.net.update(dt);

    if (this.phase === 'user_shoot_aim') {
      const clutchMult = this.matchPointInfo?.urgent ? 1.05 : 1.0;
      const speeds = this.profile.meterSpeeds;
      this.meterPos += this.meterDir * speeds[this.shootStep] * clutchMult * dt;
      if (this.meterPos >= 1) { this.meterPos = 1; this.meterDir = -1; }
      if (this.meterPos <= 0) { this.meterPos = 0; this.meterDir = 1; }
      // Porteros de élite se mueven e intimidan más en la línea de gol
      const feintFreq = 0.003 + this.profile.rivalNorm * 0.0022;
      this.keeper.x = Math.sin(performance.now() * feintFreq) * this.profile.gkFeintAmp;
    } else if (this.phase === 'user_runup') {
      this.phaseTimer += dt;
      this.updateKickerRunup(this.phaseTimer / 0.56, dt);
      if (this.phaseTimer >= 0.56) this.launchUserBall();
    } else if (this.phase === 'cpu_prepare') {
      this.phaseTimer += dt;
      this.keeper.x += (Math.max(-0.55, Math.min(0.55, this.pointerX * 0.16)) - this.keeper.x) * dt * 4.5;
      if (this.phaseTimer >= 0.5) {
        this.hintVisible = true;
        this.phase = 'cpu_runup';
        this.phaseTimer = 0;
        this.kicker.state = 'runup';
        this.kicker.power = this.cpuShotTarget.power;
        this.kicker.height = Math.min(1, this.cpuShotTarget.y / this.GOAL_H);
        this.cam.targetZ = -4.15;
        this.notifyHud();
      }
    } else if (this.phase === 'cpu_runup') {
      this.phaseTimer += dt;
      const runDur = this.profile.hintLeadTime;
      this.updateKickerRunup(this.phaseTimer / runDur, dt);
      if (this.phaseTimer >= runDur) this.launchCpuBall();
    } else if (this.phase === 'ball_flight') {
      this.phaseTimer += dt;
      this.kicker.kickT = Math.min(1, this.kicker.kickT + dt * 3.8);

      const subDt = dt * 0.5;
      for (let s = 0; s < 2; s++) {
        this.updateKeeperPhysics(subDt);
        this.updateBallPhysics(subDt);
      }

      if (this.shotResolved && this.phaseTimer > 1.38) {
        this.finishTurn();
      }
    } else if (this.phase === 'turn_pause') {
      this.phaseTimer += dt;
      if (this.phaseTimer >= 0.88) this.setupNextTurn();
    }
  }

  updateKickerRunup(progress, dt) {
    const t = Math.min(1, progress);
    const ease = t * t * (1.85 - 0.85 * t);
    const p0x = -1.55, p0z = -3.4;
    const c1x = -1.75, c1z = -1.35;
    const p2x = -0.28, p2z = -0.32;
    const u = 1 - ease;
    const nx = u * u * p0x + 2 * u * ease * c1x + ease * ease * p2x;
    const nz = u * u * p0z + 2 * u * ease * c1z + ease * ease * p2z;
    const spd = Math.hypot(nx - this.kicker.x, nz - this.kicker.z) / Math.max(0.001, dt);
    this.kicker.x = nx;
    this.kicker.z = nz;
    this.kicker.speed = spd;
    this.kicker.stride += spd * dt * 2.55;
    this.kicker.lean = Math.sin(t * Math.PI) * 0.24;
    if (Math.random() < dt * 11 && t > 0.2) this.spawnTurf(nx, nz, 2, '#22c55e');

    if (!this.keeper.diving) {
      this.keeper.x += (nx * 0.22 - this.keeper.x) * dt * 5;
    }
  }

  updateKeeperPhysics(dt) {
    const gk = this.keeper;
    if (!gk.diving) return;

    gk.reachExt = Math.min(1, gk.reachExt + dt * 5.4);

    if (gk.airborne) {
      gk.x += gk.vx * dt;
      gk.y += gk.vy * dt;
      gk.vy -= 11.5 * dt;
      gk.angle += (gk.targetAngle - gk.angle) * Math.min(1, dt * 9.5);

      if (gk.y <= 0 && gk.vy < 0) {
        gk.y = 0;
        if (Math.abs(gk.vy) > 2.2) {
          gk.vy = -gk.vy * 0.2;
        } else {
          gk.vy = 0;
          gk.airborne = false;
          gk.sliding = true;
        }
        this.spawnTurf(gk.x, gk.z, 10, '#4ade80');
      }
    } else if (gk.sliding) {
      gk.x += gk.vx * dt;
      gk.vx *= Math.pow(0.04, dt);
      gk.angle += (gk.side * 1.48 - gk.angle) * Math.min(1, dt * 8);
      if (Math.abs(gk.vx) > 0.9 && Math.random() < dt * 16) {
        this.spawnTurf(gk.x, gk.z, 2, '#86efac');
        this.slideMarks.push({ x: gk.x, z: gk.z, alpha: 1 });
        if (this.slideMarks.length > 20) this.slideMarks.shift();
      }
      if (Math.abs(gk.vx) < 0.15) {
        gk.vx = 0;
        gk.sliding = false;
      }
    }
    gk.x = Math.max(-4.3, Math.min(4.3, gk.x));
  }

  getKeeperHitSpheres() {
    const gk = this.keeper;
    const torsoY = gk.y + (gk.sliding ? 0.36 : 0.92);
    const ang = gk.angle;
    const upX = Math.sin(ang);
    const upY = Math.cos(ang);
    const reach = 0.84 + gk.reachExt * 0.45;
    const gloveR = this.isUserShooting()
      ? (this.profile?.gkGloveRadius ?? 0.44)
      : (this.playerDived ? (this.profile?.userGkGloveRadius ?? 0.63) : 0.42);
    return {
      torso: { x: gk.x + upX * 0.25, y: torsoY + upY * 0.18, z: gk.z, r: 0.44 },
      gloves: {
        x: gk.x + upX * reach,
        y: Math.max(0.24, torsoY + upY * reach),
        z: gk.z,
        r: gloveR
      }
    };
  }

  updateBallPhysics(dt) {
    const b = this.ball;
    if (!b.active) return;

    if (b.held) {
      const hs = this.getKeeperHitSpheres();
      b.x = hs.gloves.x;
      b.y = hs.gloves.y;
      b.z = hs.gloves.z - 0.15;
      return;
    }

    const prevZ = b.z;
    const magnusAx = b.spinY * 0.42;
    const drag = Math.pow(0.88, dt);
    b.vx = (b.vx + magnusAx * dt) * drag;
    b.vz *= drag;
    b.vy -= 9.81 * dt;

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.rot += (Math.hypot(b.vx, b.vy, b.vz) * 0.95 + Math.abs(b.spinY)) * dt;

    if (b.y < this.BALL_R) {
      b.y = this.BALL_R;
      if (Math.abs(b.vy) > 1.2) {
        b.vy = -b.vy * 0.52;
        this.spawnTurf(b.x, b.z, 4);
      } else {
        b.vy = 0;
      }
      b.vx *= 0.86;
      b.vz *= 0.86;
    }

    b.trail.push({ x: b.x, y: b.y, z: b.z });
    if (b.trail.length > 20) b.trail.shift();

    // 1. Colisión con portero
    if (!this.shotResolved && Math.abs(b.z - this.keeper.z) < 0.72 && b.vz > 0) {
      const hs = this.getKeeperHitSpheres();
      const dGloves = Math.hypot(b.x - hs.gloves.x, b.y - hs.gloves.y);
      const dTorso = Math.hypot(b.x - hs.torso.x, b.y - hs.torso.y);
      const speed = Math.hypot(b.vx, b.vy, b.vz);

      if (dGloves <= hs.gloves.r + this.BALL_R || dTorso <= hs.torso.r + this.BALL_R) {
        this.shotResolved = true;
        this.phaseTimer = 0;
        this.slowMoTimer = 0.24;
        this.impactFlash = 0.85;
        audio.playSave();
        vibrate([22, 30, 18]);
        this.cam.shake = 7.2;
        this.keeper.reaction = 1;
        this.kicker.reaction = -1;
        if (!this.isUserShooting()) this.stats.userSaves++;

        if (speed < 16.0 && dGloves < 0.42 && Math.abs(b.x - this.keeper.x) < 0.9) {
          b.held = true;
          this.keeper.caughtBall = true;
          this.telemetry = { text: `🧤 BLOCADA · ${this.lastShotKmh} km/h`, accent: '#38bdf8', timer: 1.65 };
          this.registerOutcome(false, '¡BLOCADA!', '#38bdf8', 'Manos seguras del portero');
        } else {
          const hitCenter = dGloves <= dTorso ? hs.gloves : hs.torso;
          const nx = b.x - hitCenter.x;
          const ny = (b.y - hitCenter.y) + 0.32;
          const nLen = Math.hypot(nx, ny) || 1;
          b.vz = -Math.abs(b.vz) * 0.34;
          b.vx = (nx / nLen) * (4.5 + speed * 0.16) + this.keeper.vx * 0.35;
          b.vy = Math.max(2.2, (ny / nLen) * 5.2);
          b.spinY = -b.spinY * 1.3;
          this.telemetry = { text: `🧤 PARADÓN · ${this.lastShotKmh} km/h`, accent: '#38bdf8', timer: 1.65 };
          this.registerOutcome(false, '¡PARADÓN!', '#38bdf8', 'Estirada salvadora');
        }
        return;
      }
    }

    // 2. Colisión con postes y larguero
    const hw = this.GOAL_W * 0.5;
    const postR = 0.085;
    if (Math.abs(b.z - this.GOAL_Z) < 0.38) {
      const hitLeft = b.y <= this.GOAL_H + 0.12 && Math.hypot(b.x + hw, b.z - this.GOAL_Z) <= postR + this.BALL_R;
      const hitRight = b.y <= this.GOAL_H + 0.12 && Math.hypot(b.x - hw, b.z - this.GOAL_Z) <= postR + this.BALL_R;
      const hitBar = Math.abs(b.x) <= hw + 0.14 && Math.hypot(b.y - this.GOAL_H, b.z - this.GOAL_Z) <= postR + this.BALL_R;

      if (hitLeft || hitRight || hitBar) {
        audio.playPost();
        vibrate([30, 20, 35]);
        this.cam.shake = 11.0;
        this.postVib = 1;
        this.impactFlash = 1;
        this.slowMoTimer = 0.22;
        this.spawnSparks(b.x, b.y, this.GOAL_Z);

        if (hitLeft || hitRight) {
          const px = hitLeft ? -hw : hw;
          const nx = b.x - px;
          const nz = b.z - this.GOAL_Z;
          const len = Math.hypot(nx, nz) || 1;
          const dot = (b.vx * nx + b.vz * nz) / len;
          b.vx -= 1.65 * dot * (nx / len);
          b.vz -= 1.65 * dot * (nz / len);
          b.z = this.GOAL_Z + (nz / len) * (postR + this.BALL_R + 0.03);
        } else {
          const ny = b.y - this.GOAL_H;
          const nz = b.z - this.GOAL_Z;
          const len = Math.hypot(ny, nz) || 1;
          const dot = (b.vy * ny + b.vz * nz) / len;
          b.vy -= 1.65 * dot * (ny / len);
          b.vz -= 1.65 * dot * (nz / len);
          b.z = this.GOAL_Z + (nz / len) * (postR + this.BALL_R + 0.03);
        }

        if (!this.shotResolved && b.vz < 0) {
          this.shotResolved = true;
          this.phaseTimer = 0;
          this.kicker.reaction = -1;
          this.keeper.reaction = 1;
          this.telemetry = { text: `💥 MADERA · ${this.lastShotKmh} km/h`, accent: '#f59e0b', timer: 1.65 };
          this.registerOutcome(false, hitBar ? '¡AL LARGUERO!' : '¡AL PALO!', '#f59e0b', '¡Por milímetros!');
          return;
        }
      }
    }

    // 3. Cruce de línea de gol
    if (!this.shotResolved && prevZ < this.GOAL_Z && b.z >= this.GOAL_Z) {
      this.shotResolved = true;
      this.phaseTimer = 0;
      const insideX = Math.abs(b.x) < hw - postR;
      const insideY = b.y < this.GOAL_H - postR && b.y >= 0;

      if (insideX && insideY) {
        const isTopCorner = Math.abs(b.x) > hw * 0.64 && b.y > this.GOAL_H * 0.65;
        const isPanenkaGoal = b.isPanenka;
        const kickerTeam = this.getKickingTeam();

        if (this.isUserShooting()) {
          this.stats.userGoals++;
          if (isTopCorner) this.stats.topCorners++;
        }

        audio.playCrowdGoal(isTopCorner || isPanenkaGoal || Boolean(this.matchPointInfo?.urgent));
        vibrate([25, 35, 55]);
        this.crowdExcitement = isTopCorner ? 2.15 : 1.7;
        this.impactFlash = isTopCorner ? 0.65 : 0.35;
        this.goalCelebTimer = 1.65;
        this.lastGoalTeam = kickerTeam;
        if (isTopCorner || isPanenkaGoal) this.slowMoTimer = 0.22;
        this.kicker.reaction = 1;
        this.keeper.reaction = -1;
        this.spawnConfetti(kickerTeam);

        const speedTxt = this.lastShotKmh > 0 ? `${this.lastShotKmh} km/h` : '';
        const headline = isPanenkaGoal ? '¡A LO PANENKA!' : isTopCorner ? '¡A LA ESCUADRA!' : '¡GOOOL!';
        const badgeTxt = isPanenkaGoal
          ? `🎩 PANENKA · ${speedTxt}`
          : isTopCorner
            ? `🎯 ESCUADRA · ${speedTxt}`
            : b.isSweetSpot
              ? `⚡ PERFECTO · ${speedTxt}`
              : `⚽ GOL · ${speedTxt}`;

        this.telemetry = { text: badgeTxt, accent: '#22c55e', timer: 1.7 };
        this.registerOutcome(
          true,
          headline,
          isTopCorner || isPanenkaGoal ? '#facc15' : '#22c55e',
          `${kickerTeam.name}${speedTxt ? ' · ' + speedTxt : ''}`
        );
      } else {
        audio.playMissCrowd();
        vibrate(20);
        this.kicker.reaction = -1;
        this.keeper.reaction = 1;
        this.telemetry = { text: `✖ FUERA · ${this.lastShotKmh} km/h`, accent: '#ef4444', timer: 1.55 };
        this.registerOutcome(false, '¡FUERA!', '#ef4444', 'Se marchó desviado');
      }
    }

    // 4. Física de la red
    const inGoalBox =
      b.z > this.GOAL_Z + 0.1 &&
      b.z < this.GOAL_Z + this.GOAL_DEPTH + 0.45 &&
      Math.abs(b.x) < hw + 0.15 &&
      b.y < this.GOAL_H + 0.15;
    if (inGoalBox) {
      const hitNet = this.net.applyBallImpact(b);
      if (hitNet && !b.netHit) {
        b.netHit = true;
        audio.playNetSwish();
      }
      if (b.z > this.GOAL_Z + this.GOAL_DEPTH - this.BALL_R) {
        b.z = this.GOAL_Z + this.GOAL_DEPTH - this.BALL_R;
        b.vz *= -0.18;
        b.vx *= 0.45;
        b.vy *= 0.5;
      }
      if (Math.abs(b.x) > hw - this.BALL_R) {
        b.x = Math.sign(b.x) * (hw - this.BALL_R);
        b.vx *= -0.25;
      }
      if (b.y > this.GOAL_H * 0.96 - this.BALL_R) {
        b.y = this.GOAL_H * 0.96 - this.BALL_R;
        b.vy *= -0.25;
      }
    }
  }

  registerOutcome(isGoal, label, color, sub = '') {
    if (this.isHomeTurn()) this.homeKicks.push(isGoal);
    else this.awayKicks.push(isGoal);
    this.banner = { text: label, sub, color, timer: 1.45 };
    this.hintVisible = false;
    this.notifyHud();
  }

  getScore() {
    return {
      home: this.homeKicks.filter(Boolean).length,
      away: this.awayKicks.filter(Boolean).length
    };
  }

  checkMatchOver() {
    const hTaken = this.homeKicks.length;
    const aTaken = this.awayKicks.length;
    const { home, away } = this.getScore();

    if (this.mode === 'league') {
      return hTaken >= 5 && aTaken >= 5;
    }

    if (hTaken <= 5 && aTaken <= 5) {
      const hRem = 5 - hTaken;
      const aRem = 5 - aTaken;
      if (home > away + aRem) return true;
      if (away > home + hRem) return true;
      if (hTaken === 5 && aTaken === 5 && home !== away) return true;
      return false;
    }
    return hTaken === aTaken && home !== away;
  }

  finishTurn() {
    if (this.checkMatchOver()) {
      this.stop();
      const { home, away } = this.getScore();
      this.onMatchEnd({
        homeGoals: home,
        awayGoals: away,
        homeKicks: [...this.homeKicks],
        awayKicks: [...this.awayKicks],
        stats: { ...this.stats },
        profile: this.profile
      });
      return;
    }
    this.turnIndex++;
    this.phase = 'turn_pause';
    this.phaseTimer = 0.52;
  }

  notifyHud() {
    const { home, away } = this.getScore();
    const roundNum = Math.floor(this.turnIndex / 2) + 1;
    const suddenDeath = this.mode !== 'league' && roundNum > 5;
    let hint = '';
    let actionLabel = '🎯 Fijar';
    let actionEnabled = false;
    let isDefending = false;

    if (this.phase === 'user_shoot_aim') {
      actionEnabled = true;
      if (this.shootStep === 0) {
        hint = '<span>DISPARO (1/3):</span> Toca el campo o el botón para fijar <span>DIRECCIÓN</span>.';
        actionLabel = '🎯 1. Fijar Dirección';
      } else if (this.shootStep === 1) {
        hint = '<span>DISPARO (2/3):</span> Fija la <span>ALTURA</span> hacia la escuadra o raso.';
        actionLabel = '⬆ 2. Fijar Altura';
      } else {
        hint = '<span>DISPARO (3/3):</span> ¡Para en la zona <span>VERDE</span> para disparo perfecto!';
        actionLabel = '💥 3. ¡CHUTAR!';
      }
    } else if (!this.isUserShooting()) {
      isDefending = true;
      hint = this.hintVisible
        ? '<span>¡ESTÍRATE YA!</span> Toca la diana en la portería o usa los botones ⬅ ⬆ ➡.'
        : '<span>TU PORTERO:</span> Lee el cuerpo del rival y prepárate para volar...';
      actionLabel = '🧤 Toca portería';
      actionEnabled = false;
    } else {
      hint = 'Balón en vuelo...';
      actionLabel = '⚽ En curso';
    }

    this.onHudUpdate({
      homeScore: home,
      awayScore: away,
      homeKicks: this.homeKicks,
      awayKicks: this.awayKicks,
      isHomeTurn: this.isHomeTurn(),
      roundNum,
      suddenDeath,
      hint,
      actionLabel,
      actionEnabled,
      isDefending,
      profile: this.profile,
      matchPointInfo: this.matchPointInfo,
      canQuickDive: isDefending && !this.playerDived && (this.hintVisible || this.phase === 'ball_flight')
    });
  }
}
