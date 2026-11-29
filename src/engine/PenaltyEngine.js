import { DIFFICULTY_PRESETS } from '../data/index.js';
import { audio, vibrate } from './AudioEngine.js';
import { DeformableNet } from './DeformableNet.js';
import { MatchRenderer } from './Renderer.js';

/**
 * Motor físico y jugable de tandas de penaltis (60 FPS + 2x substeps)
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

    this.cam = { z: -5.4, y: 2.0, targetZ: -5.4, targetY: 2.0, shake: 0 };
    this.postVib = 0;
    this.crowdExcitement = 0;
    this.impactFlash = 0;
    this.slowMoTimer = 0;

    this.mode = 'league'; // 'league' | 'knockout' | 'quick'
    this.competitionTheme = 'laliga';
    this.matchLabel = '';
    this.difficulty = DIFFICULTY_PRESETS.pro;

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
    this.cpuShotTarget = { x: 0, y: 1.2, power: 0.75, spinY: 0, missOut: false };
    this.hintVisible = false;
    this.shotResolved = false;

    this.kicker = { x: -1.6, z: -3.4, speed: 0, stride: 0, lean: 0, state: 'idle', kickT: 0, power: 0.7, height: 0.5, reaction: 0 };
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
      active: false, held: false, netHit: false, trail: []
    };

    this.banner = { text: '', sub: '', color: '#fff', timer: 0 };
    this.particles = [];
    this.slideMarks = [];
    this.lastShotKmh = 0;
    this.crowdSeeds = Array.from({ length: 195 }, () => ({
      x: Math.random(),
      row: Math.floor(Math.random() * 5),
      color: ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f8fafc', '#fb923c', '#a855f7'][Math.floor(Math.random() * 7)],
      clubTint: Math.random() < 0.45 ? 1 : Math.random() < 0.25 ? 2 : 0,
      phase: Math.random() * Math.PI * 2
    }));

    this.bindEvents();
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
      x: this.width * 0.5 + x * scale,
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

  startMatch({ mode, homeTeam, awayTeam, userSide, competitionTheme = 'laliga', matchLabel = '', difficulty = 'pro' }) {
    this.mode = mode;
    this.homeTeam = homeTeam;
    this.awayTeam = awayTeam;
    this.userSide = userSide;
    this.competitionTheme = competitionTheme;
    this.matchLabel = matchLabel;
    this.difficulty = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.pro;

    this.homeKicks = [];
    this.awayKicks = [];
    this.turnIndex = 0;
    this.particles = [];
    this.slideMarks = [];
    this.banner.timer = 0;
    this.impactFlash = 0;
    this.slowMoTimer = 0;
    this.running = true;

    this.resize();
    this.setupNextTurn();
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);

    const loop = now => {
      if (!this.running) return;
      const rawDt = Math.min(0.035, (now - this.lastTime) / 1000);
      this.lastTime = now;
      const dt = this.slowMoTimer > 0 ? rawDt * 0.35 : rawDt;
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

  setupNextTurn() {
    this.net.reset();
    this.ball = {
      x: 0, y: this.BALL_R, z: 0,
      vx: 0, vy: 0, vz: 0,
      spinX: 0, spinY: 0, rot: 0,
      active: false, held: false, netHit: false, trail: []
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
    this.cam.targetZ = -5.4;
    this.cam.targetY = 2.0;
    this.playerDived = false;
    this.hintVisible = false;
    this.shotResolved = false;

    audio.playWhistle();

    if (this.isUserShooting()) {
      this.phase = 'user_shoot_aim';
      this.shootStep = 0;
      this.meterPos = 0.5;
      this.meterDir = 1;
    } else {
      this.phase = 'cpu_prepare';
      this.phaseTimer = 0;
      this.prepareCpuShot();
    }
    this.notifyHud();
  }

  prepareCpuShot() {
    const kicker = this.getKickingTeam();
    const skill = Math.max(0, Math.min(1, (kicker.rating - 70) / 22));
    const missChance = Math.max(0.03, 0.095 - skill * 0.05 + this.difficulty.cpuMissBonus);
    const missOut = Math.random() < missChance;
    let tx, ty;
    if (missOut) {
      const s = Math.random() < 0.5 ? -1 : 1;
      tx = s * (this.GOAL_W * 0.5 + 0.25 + Math.random() * 0.65);
      ty = 1.45 + Math.random() * 1.4;
    } else {
      const roll = Math.random();
      if (roll < 0.42) tx = -(1.25 + Math.random() * 2.1);
      else if (roll < 0.84) tx = 1.25 + Math.random() * 2.1;
      else tx = (Math.random() - 0.5) * 2.0;
      ty = 0.34 + Math.random() * 1.86;
    }
    this.cpuShotTarget = {
      x: tx,
      y: ty,
      power: 0.66 + Math.random() * 0.27,
      spinY: (Math.random() - 0.5) * 4.4,
      missOut
    };
  }

  triggerKeeperDive(tx, ty) {
    const gk = this.keeper;
    if (gk.diving) return;
    gk.diving = true;
    gk.airborne = true;
    gk.sliding = false;
    gk.targetX = Math.max(-3.6, Math.min(3.6, tx));
    gk.targetY = Math.max(0.32, Math.min(2.38, ty));
    gk.side = gk.targetX >= gk.x ? 1 : -1;

    const dx = gk.targetX - gk.x;
    const dy = Math.max(0, gk.targetY - 1.05);
    const flightT = 0.37;
    gk.vx = Math.max(-9.4, Math.min(9.4, dx / flightT));
    gk.vy = Math.max(1.4, Math.min(6.0, (dy + 0.5 * 11.5 * flightT * flightT) / flightT));
    gk.targetAngle = gk.side * Math.min(1.42, Math.abs(dx) * 0.42 + (ty < 0.9 ? 0.52 : 0.24));
  }

  quickDive(zone) {
    if (!this.running || this.isUserShooting() || this.playerDived) return;
    if (!this.hintVisible && this.phase !== 'ball_flight') return;
    const t = this.cpuShotTarget;
    let tx = 0;
    let ty = Math.max(0.45, Math.min(2.05, t.y));
    if (zone === 'left') tx = -2.45;
    else if (zone === 'right') tx = 2.45;
    else tx = 0;

    this.playerDived = true;
    this.tapMarker = { x: tx, y: ty, timer: 0.45 };
    this.triggerKeeperDive(tx, ty);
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
        if (this.chosenPower >= 0.6 && this.chosenPower <= 0.84) {
          audio.playPerfectLock();
        } else {
          audio.playClick(780);
        }
        this.phase = 'user_runup';
        this.phaseTimer = 0;
        this.kicker.state = 'runup';
        this.kicker.power = this.chosenPower;
        this.kicker.height = this.chosenAimY;
        this.cam.targetZ = -4.2;
        this.cam.targetY = 1.85;
      }
      this.notifyHud();
    } else if (!this.isUserShooting() && (this.phase === 'cpu_prepare' || this.phase === 'cpu_runup' || this.phase === 'ball_flight')) {
      if (!this.playerDived && (this.hintVisible || this.phase === 'ball_flight')) {
        this.playerDived = true;
        this.tapMarker = { x: this.pointerX, y: this.pointerY, timer: 0.45 };
        this.triggerKeeperDive(this.pointerX, this.pointerY);
        audio.playClick(430);
        vibrate(16);
      } else if (!fromPointer && this.hintVisible && !this.playerDived) {
        this.playerDived = true;
        this.triggerKeeperDive(this.pointerX, this.pointerY);
      }
    }
  }

  launchUserBall() {
    const hw = this.GOAL_W * 0.5;
    let targetX = this.chosenAimX * (hw + 0.52);
    let targetY = 0.24 + this.chosenAimY * (this.GOAL_H + 0.34);

    if (this.chosenPower > 0.84) {
      const excess = (this.chosenPower - 0.84) / 0.16;
      targetY += 0.52 + excess * 1.38;
      targetX += (Math.random() - 0.5) * 0.65 * excess;
    } else if (this.chosenPower < 0.24) {
      targetY *= 0.62;
    }

    const flightT = 0.74 - this.chosenPower * 0.26;
    const g = 9.81;
    const spinY = -this.chosenAimX * (2.6 + this.chosenPower * 3.0);
    const magnusX = spinY * 0.42;

    const b = this.ball;
    b.active = true;
    b.x = 0; b.y = this.BALL_R; b.z = 0;
    b.spinY = spinY;
    b.spinX = 8 + this.chosenPower * 12;
    b.vz = this.GOAL_Z / flightT;
    b.vx = (targetX - 0.5 * magnusX * flightT * flightT) / flightT;
    b.vy = (targetY - this.BALL_R + 0.5 * g * flightT * flightT) / flightT;
    b.trail = [];
    b.isSweetSpot = this.chosenPower >= 0.6 && this.chosenPower <= 0.84;
    this.lastShotKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);

    audio.playKick(this.chosenPower);
    vibrate(this.chosenPower > 0.72 ? 26 : 16);
    this.cam.shake = 2.6 + this.chosenPower * 4.8;
    this.cam.targetZ = -2.6;
    this.cam.targetY = 1.72;
    this.spawnTurf(0, 0, 14);

    // AI goalkeeper decision based on defending club rating + difficulty
    const def = this.getDefendingTeam();
    const ratingNorm = Math.max(0, Math.min(1, (def.rating - 70) / 22));
    const gkSkill = Math.max(0.32, Math.min(0.84, 0.44 + ratingNorm * 0.28 + this.difficulty.gkSkillBonus));
    const readsRight = Math.random() < gkSkill;

    let dx, dy;
    if (readsRight) {
      const err = (1 - gkSkill) * 1.45;
      dx = targetX + (Math.random() - 0.5) * err;
      dy = Math.max(0.35, Math.min(2.25, targetY + (Math.random() - 0.5) * err * 0.7));
    } else {
      dx = (targetX >= 0 ? -1 : 1) * (1.25 + Math.random() * 1.9);
      dy = 0.48 + Math.random() * 1.25;
    }
    this.triggerKeeperDive(dx, dy);

    this.kicker.state = 'followthrough';
    this.kicker.kickT = 0;
    this.phase = 'ball_flight';
    this.phaseTimer = 0;
    this.shotResolved = false;
  }

  launchCpuBall() {
    const t = this.cpuShotTarget;
    const flightT = 0.71 - t.power * 0.19;
    const g = 9.81;
    const magnusX = t.spinY * 0.42;

    const b = this.ball;
    b.active = true;
    b.x = 0; b.y = this.BALL_R; b.z = 0;
    b.spinY = t.spinY;
    b.spinX = 12;
    b.vz = this.GOAL_Z / flightT;
    b.vx = (t.x - 0.5 * magnusX * flightT * flightT) / flightT;
    b.vy = (t.y - this.BALL_R + 0.5 * g * flightT * flightT) / flightT;
    b.trail = [];
    b.isSweetSpot = false;
    this.lastShotKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);

    audio.playKick(t.power);
    vibrate(14);
    this.cam.shake = 3.0;
    this.cam.targetZ = -2.75;
    this.spawnTurf(0, 0, 12);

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
        vx: (Math.random() - 0.5) * 125,
        vy: -45 - Math.random() * 98,
        size: 2.5 + Math.random() * 3,
        color: i % 3 === 0 ? '#92400e' : color,
        life: 0.35 + Math.random() * 0.35
      });
    }
  }

  spawnSparks(wx, wy, wz) {
    const p = this.project(wx, wy, wz);
    for (let i = 0; i < 22; i++) {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 280,
        vy: (Math.random() - 0.5) * 260,
        size: 3 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#fef08a' : '#ffffff',
        life: 0.35 + Math.random() * 0.28
      });
    }
  }

  spawnConfetti(team) {
    const colors = [team.primary, team.secondary, '#facc15', '#ffffff'];
    for (let i = 0; i < 56; i++) {
      this.particles.push({
        x: this.width * (0.14 + Math.random() * 0.72),
        y: this.height * 0.24,
        vx: (Math.random() - 0.5) * 320,
        vy: -140 - Math.random() * 200,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 1.15 + Math.random() * 0.7
      });
    }
  }

  update(dt) {
    this.cam.z += (this.cam.targetZ - this.cam.z) * Math.min(1, dt * 4.6);
    this.cam.y += (this.cam.targetY - this.cam.y) * Math.min(1, dt * 4.6);
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 26);
    if (this.postVib > 0) this.postVib = Math.max(0, this.postVib - dt * 18);
    if (this.impactFlash > 0) this.impactFlash = Math.max(0, this.impactFlash - dt * 4.5);
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.72);
    if (this.banner.timer > 0) this.banner.timer = Math.max(0, this.banner.timer - dt);
    if (this.tapMarker.timer > 0) this.tapMarker.timer = Math.max(0, this.tapMarker.timer - dt);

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
      const speeds = this.difficulty.meterSpeeds;
      this.meterPos += this.meterDir * speeds[this.shootStep] * dt;
      if (this.meterPos >= 1) { this.meterPos = 1; this.meterDir = -1; }
      if (this.meterPos <= 0) { this.meterPos = 0; this.meterDir = 1; }
      this.keeper.x = Math.sin(performance.now() * 0.0033) * 0.28;
    } else if (this.phase === 'user_runup') {
      this.phaseTimer += dt;
      this.updateKickerRunup(this.phaseTimer / 0.56, dt);
      if (this.phaseTimer >= 0.56) this.launchUserBall();
    } else if (this.phase === 'cpu_prepare') {
      this.phaseTimer += dt;
      this.keeper.x += (Math.max(-0.55, Math.min(0.55, this.pointerX * 0.15)) - this.keeper.x) * dt * 4;
      if (this.phaseTimer >= 0.52) {
        this.hintVisible = true;
        this.phase = 'cpu_runup';
        this.phaseTimer = 0;
        this.kicker.state = 'runup';
        this.kicker.power = this.cpuShotTarget.power;
        this.kicker.height = Math.min(1, this.cpuShotTarget.y / this.GOAL_H);
        this.cam.targetZ = -4.2;
        this.notifyHud();
      }
    } else if (this.phase === 'cpu_runup') {
      this.phaseTimer += dt;
      const runDur = this.difficulty.hintLeadTime;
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
      if (this.phaseTimer >= 0.92) this.setupNextTurn();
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

    gk.reachExt = Math.min(1, gk.reachExt + dt * 5.2);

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
        this.spawnTurf(gk.x, gk.z, 9, '#4ade80');
      }
    } else if (gk.sliding) {
      gk.x += gk.vx * dt;
      gk.vx *= Math.pow(0.04, dt);
      gk.angle += (gk.side * 1.48 - gk.angle) * Math.min(1, dt * 8);
      if (Math.abs(gk.vx) > 0.9 && Math.random() < dt * 16) {
        this.spawnTurf(gk.x, gk.z, 2, '#86efac');
        this.slideMarks.push({ x: gk.x, z: gk.z, alpha: 1 });
        if (this.slideMarks.length > 18) this.slideMarks.shift();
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
    const reach = 0.84 + gk.reachExt * 0.44;
    return {
      torso: { x: gk.x + upX * 0.25, y: torsoY + upY * 0.18, z: gk.z, r: 0.44 },
      gloves: {
        x: gk.x + upX * reach,
        y: Math.max(0.24, torsoY + upY * reach),
        z: gk.z,
        r: this.isUserShooting() ? 0.45 : (this.playerDived ? 0.64 : 0.42)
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
    if (b.trail.length > 16) b.trail.shift();

    // 1. Goalkeeper collision
    if (!this.shotResolved && Math.abs(b.z - this.keeper.z) < 0.72 && b.vz > 0) {
      const hs = this.getKeeperHitSpheres();
      const dGloves = Math.hypot(b.x - hs.gloves.x, b.y - hs.gloves.y);
      const dTorso = Math.hypot(b.x - hs.torso.x, b.y - hs.torso.y);
      const speed = Math.hypot(b.vx, b.vy, b.vz);

      if (dGloves <= hs.gloves.r + this.BALL_R || dTorso <= hs.torso.r + this.BALL_R) {
        this.shotResolved = true;
        this.phaseTimer = 0;
        this.slowMoTimer = 0.22;
        this.impactFlash = 0.85;
        audio.playSave();
        vibrate([22, 30, 18]);
        this.cam.shake = 7.0;
        this.keeper.reaction = 1;
        this.kicker.reaction = -1;

        if (speed < 15.5 && dGloves < 0.38 && Math.abs(b.x - this.keeper.x) < 0.85) {
          b.held = true;
          this.keeper.caughtBall = true;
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
          this.registerOutcome(false, '¡PARADÓN!', '#38bdf8', 'Estirada salvadora');
        }
        return;
      }
    }

    // 2. Post & Crossbar collision
    const hw = this.GOAL_W * 0.5;
    const postR = 0.085;
    if (Math.abs(b.z - this.GOAL_Z) < 0.38) {
      const hitLeft = b.y <= this.GOAL_H + 0.12 && Math.hypot(b.x + hw, b.z - this.GOAL_Z) <= postR + this.BALL_R;
      const hitRight = b.y <= this.GOAL_H + 0.12 && Math.hypot(b.x - hw, b.z - this.GOAL_Z) <= postR + this.BALL_R;
      const hitBar = Math.abs(b.x) <= hw + 0.14 && Math.hypot(b.y - this.GOAL_H, b.z - this.GOAL_Z) <= postR + this.BALL_R;

      if (hitLeft || hitRight || hitBar) {
        audio.playPost();
        vibrate([30, 20, 35]);
        this.cam.shake = 10.5;
        this.postVib = 1;
        this.impactFlash = 1;
        this.slowMoTimer = 0.2;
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
          this.registerOutcome(false, hitBar ? '¡AL LARGUERO!' : '¡AL PALO!', '#f59e0b', '¡Por milímetros!');
          return;
        }
      }
    }

    // 3. Goal line crossing
    if (!this.shotResolved && prevZ < this.GOAL_Z && b.z >= this.GOAL_Z) {
      this.shotResolved = true;
      this.phaseTimer = 0;
      const insideX = Math.abs(b.x) < hw - postR;
      const insideY = b.y < this.GOAL_H - postR && b.y >= 0;

      if (insideX && insideY) {
        const isTopCorner = Math.abs(b.x) > hw * 0.65 && b.y > this.GOAL_H * 0.66;
        audio.playCrowdGoal();
        vibrate([25, 35, 55]);
        this.crowdExcitement = isTopCorner ? 2.0 : 1.65;
        this.impactFlash = isTopCorner ? 0.65 : 0.35;
        if (isTopCorner) this.slowMoTimer = 0.2;
        this.kicker.reaction = 1;
        this.keeper.reaction = -1;
        this.spawnConfetti(this.getKickingTeam());
        const speedTxt = this.lastShotKmh > 0 ? ` · ${this.lastShotKmh} km/h` : '';
        this.registerOutcome(
          true,
          isTopCorner ? '¡A LA ESCUADRA!' : '¡GOOOL!',
          '#22c55e',
          `${this.getKickingTeam().name}${speedTxt}`
        );
      } else {
        audio.playMissCrowd();
        vibrate(20);
        this.kicker.reaction = -1;
        this.keeper.reaction = 1;
        this.registerOutcome(false, '¡FUERA!', '#ef4444', 'Se marchó desviado');
      }
    }

    // 4. Net physics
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
    this.banner = { text: label, sub, color, timer: 1.4 };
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

    // League & European Group matches allow draws after 5 kicks each
    if (this.mode === 'league') {
      return hTaken >= 5 && aTaken >= 5;
    }

    // Knockout & Quick matches use official FIFA/UEFA sudden-death shootout rules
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
        awayKicks: [...this.awayKicks]
      });
      return;
    }
    this.turnIndex++;
    this.phase = 'turn_pause';
    this.phaseTimer = 0.55;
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
        : '<span>TU PORTERO:</span> Mantente atento a la diana amarilla del lanzador...';
      actionLabel = '🧤 Toca portería';
      actionEnabled = false;
    } else {
      hint = 'Balón en juego...';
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
      canQuickDive: isDefending && !this.playerDived && (this.hintVisible || this.phase === 'ball_flight')
    });
  }
}
