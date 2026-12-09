import { DIFFICULTY_PRESETS } from '../data/index.js';
import { findDerbyInfo, WINTER_SNOW_CLUBS } from '../data/derbies.js';
import { getClubSpecialists, getEquippedCosmetics } from '../data/extras.js';
import { resolveMatchKits } from '../data/kits.js';
import { audio, vibrate } from './AudioEngine.js';
import { DeformableNet } from './DeformableNet.js';
import { MatchRenderer } from './Renderer.js';
import { computeAdaptiveMatchProfile } from './DifficultyProfile.js';
import {
  getUserSettings,
  recordHeatmapShot,
  recordHeatmapDive,
  getUserShotHabit
} from './UserProfileStore.js';
import { detectDeviceProfile } from './DeviceCompat.js';

/**
 * Motor físico y jugable de tandas de penaltis (60 FPS + 2x substeps)
 * - Dificultad 100% adaptativa al nivel (★ rating) de tu club y del rival
 * - Cámara dinámica con seguimiento lateral, slow-motion en momentos clave y tensión en tiros decisivos
 * - Lanzamientos con efecto Magnus, zona dulce dinámica y tiros Panenka de clubes élite
 */
export class PenaltyEngine {
  constructor(canvas, onHudUpdate, onMatchEnd) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.deviceProfile = detectDeviceProfile();
    this.autoLowQuality = this.deviceProfile.isLowEnd;
    this.slowFrameCount = 0;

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
    this.stadiumEffects = {
      tifoMosaic: false,
      flares: false,
      gkTribute: false,
      laserShow: false,
      fireworks: false,
      tickerTape: false,
      mexicanWave: false,
      phoneLights: false,
      scarfWall: false,
      goalPyro: false,
      skyBanner: false,
      bannerText: '',
      skyBannerText: ''
    };
    this.matchElapsed = 0;
    this.emberParticles = [];
    this.fireworkParticles = [];
    this.tickerParticles = [];
    this.pyroTimer = 0;
    this.waveActiveTimer = 0;
    this.wavePhase = 0;
    this.skyBannerPos = -0.35;
    this.lastStadiumEventTurn = -1;
    this.liveStadiumEventQueue = [];

    this.homeTeam = null;
    this.awayTeam = null;
    this.userSide = 'home';
    this.homeKicks = [];
    this.awayKicks = [];
    this.turnIndex = 0;
    this.phase = 'idle';
    this.phaseTimer = 0;

    this.shootStep = 0;
    this.shotStyle = 'normal'; // 'normal' | 'panenka' | 'paradinha'
    this.userPanenkaCount = 0;
    this.userParadinhaCount = 0;
    this.windSpeed = 0; // km/h (-24..+24)
    this.derbyInfo = null;
    this.rivalTendency = { gkSide: 0, label: '' };
    this.userSpecialists = [];
    this.ruleFlags = {};
    this.cosmetics = getEquippedCosmetics();
    this.settings = getUserSettings();
    this.matchUserShotSides = [];
    this.cpuBottleNote = '';
    this.lastUserTarget = { x: 0, y: 1.2 };
    this.lastUserSpecialistSlot = null;
    this.specialistKickLog = [];
    this.lastOutcomeWasSave = false;
    this.signedKeeperReachBonus = 0;
    this.trophyCeremony = null;
    // Instant Slow-Mo Replay buffer
    this.currentShotFrames = [];
    this.lastReplayFrames = [];
    this.replayMode = false;
    this.replayIndex = 0;
    this.replayAccum = 0;
    this.replaySavedState = null;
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
    this.commentary = { text: '', timer: 0 };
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
      topCorners: 0,
      panenkaGoals: 0,
      paradinhaGoals: 0
    };
  }

  setShotStyle(style) {
    if (!this.running || this.phase !== 'user_shoot_aim') return;
    if (this.ruleFlags?.panenkaOnly && style !== 'panenka') return;
    if (!['normal', 'panenka', 'paradinha'].includes(style)) return;
    this.shotStyle = style;
    audio.playClick(style === 'panenka' ? 680 : style === 'paradinha' ? 600 : 500);
    if (style === 'panenka') {
      this.setCommentary('🎩 MODO PANENKA: toque picado al centro para engañar al portero.');
    } else if (style === 'paradinha') {
      this.setCommentary('🕺 MODO PARADINHA: amago en carrera que confunde al portero rival.');
    } else {
      this.setCommentary('⚽ DISPARO POTENTE: busca la escuadra en la zona verde.');
    }
    this.notifyHud();
  }

  getCurrentSpecialist() {
    if (!this.userSpecialists || !this.userSpecialists.length) return null;
    const kicksSoFar = this.userSide === 'home' ? this.homeKicks.length : this.awayKicks.length;
    return this.userSpecialists[kicksSoFar % this.userSpecialists.length];
  }

  playLastReplay() {
    if (!this.running || !this.lastReplayFrames || this.lastReplayFrames.length < 8) return;
    if (this.replayMode) {
      this.endReplay();
      return;
    }
    this.replaySavedState = {
      ball: { ...this.ball, trail: [...this.ball.trail] },
      keeper: { ...this.keeper },
      kicker: { ...this.kicker },
      cam: { ...this.cam }
    };
    this.replayMode = true;
    this.replayIndex = 0;
    this.replayAccum = 0;
    const lastF = this.lastReplayFrames[this.lastReplayFrames.length - 1];
    const side = (lastF?.ball?.x ?? 0) >= 0 ? -1 : 1;
    // Ángulo dramático bajo desde el lateral hacia la portería y la red
    this.cam.x = side * 3.1;
    this.cam.y = 1.05;
    this.cam.z = 3.5;
    this.cam.targetX = side * 2.5;
    this.cam.targetY = 1.1;
    this.cam.targetZ = 4.2;
    this.applyReplayFrame(0);
    audio.playClick(640);
    this.notifyHud();
  }

  applyReplayFrame(idx) {
    const f = this.lastReplayFrames[idx];
    if (!f) return;
    this.ball = { ...f.ball, trail: [...f.ball.trail] };
    this.keeper = { ...f.keeper };
    this.kicker = { ...f.kicker };
  }

  endReplay() {
    if (!this.replayMode) return;
    this.replayMode = false;
    if (this.replaySavedState) {
      this.ball = this.replaySavedState.ball;
      this.keeper = this.replaySavedState.keeper;
      this.kicker = this.replaySavedState.kicker;
      this.cam = this.replaySavedState.cam;
      this.replaySavedState = null;
    }
    this.notifyHud();
  }

  setCommentary(text, duration = 3.8) {
    this.commentary = { text, timer: duration };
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

    this.canvas.addEventListener('contextmenu', e => e.preventDefault());

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.stageObserver = new ResizeObserver(() => {
        if (this.running) this.resize();
      });
      this.stageObserver.observe(this.canvas.parentElement);
    }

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
      } else if (this.phase === 'user_shoot_aim') {
        if (e.code === 'Digit1') this.setShotStyle('normal');
        else if (e.code === 'Digit2') this.setShotStyle('panenka');
        else if (e.code === 'Digit3') this.setShotStyle('paradinha');
      } else if (!this.isUserShooting()) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.quickDive('left');
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.quickDive('center');
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.quickDive('right');
      }
    });
  }

  isLightGraphics() {
    return Boolean(this.settings?.lowPowerMode || this.autoLowQuality);
  }

  resize() {
    const stage = this.canvas.parentElement;
    if (!stage) return;
    this.settings = getUserSettings();
    const maxDpr = this.isLightGraphics() ? 1.15 : (this.deviceProfile?.recommendedMaxDpr || 2);
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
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
    if (WINTER_SNOW_CLUBS.has(homeTeam?.id) && Math.random() < 0.34) return 'snow';
    if (themeId === 'ucl') return 'ucl_starlight';
    if (themeId === 'uel' || themeId === 'uecl') return 'night';
    const seed = (homeTeam?.id || 'rma').split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) + Math.floor(Math.random() * 5);
    const roll = seed % 7;
    if (roll === 0 || (themeId === 'premier' && roll === 1)) return 'drizzle';
    if (roll === 2) return 'twilight';
    if (roll === 6 && Math.random() < 0.25) return 'snow';
    return 'night';
  }

  startMatch({
    mode,
    homeTeam,
    awayTeam,
    userSide,
    competitionTheme = 'laliga',
    matchLabel = '',
    difficulty = 'pro',
    careerMods = null,
    specialistOrder = null,
    careerExtras = null,
    initialState = null,
    forcedAtmosphere = null,
    forcedWind = null,
    ruleFlags = null
  }) {
    const { homeKit, awayKit } = resolveMatchKits(homeTeam, awayTeam);
    this.mode = mode;
    this.homeTeam = homeKit;
    this.awayTeam = awayKit;
    this.userSide = userSide;
    this.competitionTheme = competitionTheme;
    this.matchLabel = matchLabel;
    this.difficultyId = difficulty;
    this.difficulty = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.pro;
    this.ruleFlags = ruleFlags || {};
    this.cosmetics = getEquippedCosmetics();
    this.settings = getUserSettings();
    this.matchUserShotSides = [];
    this.cpuBottleNote = '';
    this.specialistKickLog = [];
    this.lastOutcomeWasSave = false;
    this.signedKeeperReachBonus = careerExtras?.signedKeeper?.reachBonus || 0;
    this.stadiumCustom = (userSide === 'home' && careerExtras?.stadiumCustom) ? careerExtras.stadiumCustom : null;
    this.trophyCeremony = null;

    const userTeam = userSide === 'home' ? homeKit : awayKit;
    const rivalTeam = userSide === 'home' ? awayKit : homeKit;
    this.userSpecialists = getClubSpecialists(userTeam?.id || 'rma', specialistOrder, careerExtras);
    this.derbyInfo = findDerbyInfo(homeTeam?.id, awayTeam?.id);
    if (this.derbyInfo && !this.matchLabel.toUpperCase().includes(this.derbyInfo.name)) {
      this.matchLabel = `${this.derbyInfo.name} · ${this.matchLabel}`;
    }

    this.profile = computeAdaptiveMatchProfile(userTeam, rivalTeam, difficulty, {
      isKnockout: mode === 'knockout',
      isAway: userSide === 'away',
      competitionTheme,
      careerMods
    });
    this.atmosphere = forcedAtmosphere || this.pickAtmosphere(competitionTheme, homeTeam);
    this.userPanenkaCount = 0;
    this.userParadinhaCount = 0;
    this.shotStyle = this.ruleFlags.panenkaOnly ? 'panenka' : 'normal';
    this.currentShotFrames = [];
    this.lastReplayFrames = [];
    this.replayMode = false;
    this.replaySavedState = null;

    // Viento lateral realista (0 en calma, o racha lateral de 8–22 km/h)
    if (typeof forcedWind === 'number') {
      this.windSpeed = forcedWind;
    } else {
      const windRoll = Math.random();
      if (windRoll < 0.36) this.windSpeed = 0;
      else this.windSpeed = (Math.random() < 0.5 ? -1 : 1) * Math.round(8 + Math.random() * 14);
    }

    // Tendencia táctica del rival para el dossier de scouting en directo
    const gkFavSide = Math.random() < 0.5 ? -1 : 1;
    this.rivalTendency = {
      gkSide: gkFavSide,
      label: gkFavSide < 0
        ? `📋 Ojeador: el portero de ${rivalTeam.abbr} suele lanzarse a su izquierda.`
        : `📋 Ojeador: el portero de ${rivalTeam.abbr} suele lanzarse a su derecha.`
    };

    const se = careerMods?.stadiumEffects || {};
    const customShow = this.stadiumCustom?.homeShow || 'auto';
    const isEuro = competitionTheme === 'ucl' || competitionTheme === 'uel' || competitionTheme === 'uecl';
    const isBigFinal = mode === 'knockout' && /final/i.test(matchLabel);
    const isBigClash = Boolean(this.derbyInfo) || (homeTeam?.rating >= 84 && awayTeam?.rating >= 84) || mode === 'knockout';
    const roll = Math.random();

    this.stadiumEffects = {
      tifoMosaic: Boolean(se.tifoMosaic || customShow === 'tifoMosaic' || this.derbyInfo || isBigFinal || (isBigClash && roll < 0.45)),
      flares: Boolean(se.flares || customShow === 'flares' || this.derbyInfo || isBigFinal || competitionTheme === 'uel' || (isBigClash && roll >= 0.45 && roll < 0.78)),
      gkTribute: Boolean(se.gkTribute),
      laserShow: Boolean(se.laserShow || customShow === 'laserShow' || competitionTheme === 'ucl' || isBigFinal || (isEuro && roll < 0.65) || roll < 0.25),
      fireworks: Boolean(se.fireworks || this.derbyInfo || competitionTheme === 'ucl' || isBigFinal || (isEuro && roll < 0.55)),
      tickerTape: Boolean(se.tickerTape || customShow === 'tickerTape' || this.derbyInfo || isBigFinal || isBigClash || roll < 0.45),
      mexicanWave: Boolean(se.mexicanWave || roll < 0.42),
      phoneLights: Boolean(se.phoneLights || competitionTheme === 'ucl' || (isEuro && roll >= 0.5)),
      scarfWall: Boolean(se.scarfWall || customShow === 'tickerTape' || this.derbyInfo || isEuro || isBigClash || roll >= 0.35),
      goalPyro: Boolean(se.goalPyro || customShow === 'flares' || this.derbyInfo || isEuro || isBigClash || roll < 0.55),
      skyBanner: Boolean(se.skyBanner || this.derbyInfo || isEuro || isBigFinal || roll < 0.48),
      bannerText: se.bannerText || (
        this.derbyInfo ? `${this.derbyInfo.name} EN DIRECTO`
          : isBigFinal ? 'AMBIENTE DE GRAN FINAL'
            : competitionTheme === 'ucl' ? 'NOCHE MÁGICA DE CHAMPIONS'
              : competitionTheme === 'uel' ? 'CALDERA DE EUROPA LEAGUE'
                : competitionTheme === 'uecl' ? 'NOCHE DE CONFERENCE LEAGUE'
                  : isBigClash ? 'PARTIDAZO EN EL ESTADIO' : ''
      ),
      skyBannerText: this.derbyInfo
        ? `${this.derbyInfo.badge} · ${homeTeam?.abbr || 'LOC'} vs ${awayTeam?.abbr || 'VIS'}`
        : competitionTheme === 'ucl'
          ? `★ NOCHE DE CHAMPIONS · ${homeTeam?.abbr || 'S11'} vs ${awayTeam?.abbr || 'RIV'} ★`
          : isBigFinal
            ? `🏆 GRAN FINAL · ¡VAMOS ${(userTeam?.name || '').toUpperCase()}!`
            : `🔥 ¡A POR LA VICTORIA, ${(userTeam?.abbr || 'S11').toUpperCase()}! · STRIKE11`
    };
    this.matchElapsed = 0;
    this.emberParticles = [];
    this.fireworkParticles = [];
    this.tickerParticles = [];
    this.pyroTimer = this.stadiumEffects.flares || this.stadiumEffects.goalPyro ? 1.5 : 0;
    this.waveActiveTimer = this.stadiumEffects.mexicanWave ? 5.2 : 0;
    this.wavePhase = 0;
    this.skyBannerPos = -0.35;
    this.lastStadiumEventTurn = -1;
    this.liveStadiumEventQueue = ['wave', 'tickertape', 'lasers', 'lights', 'fireworks', 'scarves', 'skybanner', 'pyro']
      .sort(() => Math.random() - 0.5);

    this.homeKicks = initialState?.homeKicks ? [...initialState.homeKicks] : [];
    this.awayKicks = initialState?.awayKicks ? [...initialState.awayKicks] : [];
    this.turnIndex = typeof initialState?.turnIndex === 'number' ? initialState.turnIndex : 0;
    this.particles = [];
    this.slideMarks = [];
    this.banner.timer = 0;
    const introChip = this.stadiumEffects.tifoMosaic
      ? { text: `🏟️ ${this.stadiumEffects.bannerText || 'MOSAICO ÉPICO'}`, accent: '#ff4d1c', timer: 3.6 }
      : this.stadiumEffects.laserShow
        ? { text: '⚡ SHOW DE LÁSERES EN EL ESTADIO', accent: '#60a5fa', timer: 3.4 }
        : this.stadiumEffects.tickerTape
          ? { text: '🎊 LLUVIA DE PAPELILLOS EN LA GRADA', accent: '#facc15', timer: 3.2 }
          : this.stadiumEffects.gkTribute
            ? { text: '🧤 OVACIÓN AL GUARDAMETA', accent: '#38bdf8', timer: 3.2 }
            : { text: '🧣 AMBIENTE ELÉCTRICO EN EL ESTADIO', accent: '#f97316', timer: 2.8 };
    this.telemetry = introChip;
    this.impactFlash = 0;
    this.slowMoTimer = 0;
    this.goalCelebTimer = 0;
    this.lastGoalTeam = null;
    this.stats = this.createEmptyStats();
    this.matchEnded = false;
    this.running = true;

    this.resize();
    audio.startStadiumAmbience({ atmosphere: this.atmosphere, windSpeed: this.windSpeed });
    this.setupNextTurn();
    const introCommentary = this.derbyInfo
      ? `${this.derbyInfo.badge}: ¡Tensión máxima en ${homeTeam?.stadium || 'el estadio'}!`
      : this.atmosphere === 'snow'
        ? `❄️ Noche gélida con nieve en ${homeTeam?.stadium || 'el estadio'}. ${this.rivalTendency.label}`
        : this.atmosphere === 'drizzle'
          ? `🌧️ Césped mojado y rápido hoy. ${this.rivalTendency.label}`
          : this.rivalTendency.label;
    this.setCommentary(introCommentary, 4.8);
    if (!this.settings?.lowPowerMode) {
      if (this.stadiumEffects.fireworks) this.spawnSkyFirework(3);
      if (this.stadiumEffects.tickerTape) this.spawnTickerTape(36);
    }
    if (this.stadiumEffects.tifoMosaic || this.stadiumEffects.laserShow) {
      this.crowdExcitement = 1.35;
      audio.playCrowdGoal(false);
    }
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);

    this.slowFrameCount = 0;
    const sessionId = (this._loopSessionId = (this._loopSessionId || 0) + 1);
    const loop = now => {
      if (!this.running || this._loopSessionId !== sessionId) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.lastTime = now;
        this.rafId = requestAnimationFrame(loop);
        return;
      }
      const rawDt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      // Auto-optimización adaptativa si el dispositivo baja de ~31 FPS sostenidos
      if (!this.autoLowQuality && !this.settings?.lowPowerMode) {
        if (rawDt > 0.032) {
          this.slowFrameCount++;
          if (this.slowFrameCount >= 45) {
            this.autoLowQuality = true;
            this.resize();
          }
        } else if (this.slowFrameCount > 0) {
          this.slowFrameCount--;
        }
      }

      const dt = this.slowMoTimer > 0 ? rawDt * 0.34 : rawDt;
      if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);

      this.update(dt);
      // Si update() finalizó el partido o cambió a ceremonia, detener inmediatamente este bucle viejo
      if (!this.running || this._loopSessionId !== sessionId) return;
      this.renderer.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  startTrophyCeremony({ title, team, trophyKey = 'generic', duration = 3.1, keepAlive = false, onReady = null, onDone = null }) {
    if (this._ceremonyFallbackTimer) {
      clearTimeout(this._ceremonyFallbackTimer);
      this._ceremonyFallbackTimer = null;
    }
    const sessionId = (this._loopSessionId = (this._loopSessionId || 0) + 1);
    this.trophyCeremony = {
      title: title || '¡CAMPEONES!',
      team: team || this.getUserTeam(),
      trophyKey,
      timer: duration,
      maxTimer: duration,
      keepAlive: Boolean(keepAlive),
      readyFired: false,
      onReady,
      onDone
    };
    this.running = true;
    this.crowdExcitement = 2.4;
    this.stadiumEffects.fireworks = true;
    this.stadiumEffects.laserShow = true;
    this.stadiumEffects.tickerTape = true;
    this.stadiumEffects.flares = true;
    this.pyroTimer = 2.6;
    this.particles = this.particles.slice(-40);
    this.spawnConfetti(this.trophyCeremony.team, 44);
    this.spawnSkyFirework(3);
    this.spawnTickerTape(28);
    audio.playTrophyFanfare();
    audio.playCrowdGoal(true);
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);

    const fireReady = () => {
      if (!this.trophyCeremony || this.trophyCeremony.readyFired) return;
      this.trophyCeremony.readyFired = true;
      if (this._ceremonyFallbackTimer) {
        clearTimeout(this._ceremonyFallbackTimer);
        this._ceremonyFallbackTimer = null;
      }
      if (typeof this.trophyCeremony.onReady === 'function') this.trophyCeremony.onReady();
    };

    // Respaldo garantizado para que el modal de ceremonia SIEMPRE abra aunque la pestaña pierda foco
    if (keepAlive && typeof onReady === 'function') {
      this._ceremonyFallbackTimer = setTimeout(fireReady, 920);
    }

    let confettiCooldown = 0.7;
    const loop = now => {
      if (!this.running || !this.trophyCeremony || this._loopSessionId !== sessionId) return;
      const dt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.matchElapsed += dt;
      this.trophyCeremony.timer -= dt;
      if (this.pyroTimer > 0) this.pyroTimer = Math.max(0, this.pyroTimer - dt * 0.5);

      confettiCooldown -= dt;
      if (confettiCooldown <= 0 && !this.isLightGraphics()) {
        confettiCooldown = this.trophyCeremony.readyFired ? 1.15 : 0.75;
        this.spawnSkyFirework(1);
        this.spawnConfetti(this.trophyCeremony.team, 14);
      }

      this.updateParticlesAndStadium(dt);
      this.renderer.draw();

      if (this.trophyCeremony.keepAlive) {
        if (!this.trophyCeremony.readyFired && (this.trophyCeremony.maxTimer - this.trophyCeremony.timer) >= 0.78) {
          fireReady();
        }
      } else if (this.trophyCeremony.timer <= 0) {
        this.finishTrophyCeremony();
        return;
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  triggerCeremonyBurst() {
    if (!this.trophyCeremony) return;
    this.pyroTimer = 2.4;
    this.crowdExcitement = 2.6;
    this.spawnConfetti(this.trophyCeremony.team, 38);
    this.spawnSkyFirework(3);
    this.spawnTickerTape(22);
    audio.playTrophyFanfare();
    audio.playCrowdGoal(true);
  }

  finishTrophyCeremony() {
    if (this._ceremonyFallbackTimer) {
      clearTimeout(this._ceremonyFallbackTimer);
      this._ceremonyFallbackTimer = null;
    }
    const cb = this.trophyCeremony?.onDone;
    this.trophyCeremony = null;
    this.stop();
    if (typeof cb === 'function') cb();
  }

  updateParticlesAndStadium(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.fireworkParticles.length - 1; i >= 0; i--) {
      const f = this.fireworkParticles[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 46 * dt;
      f.life -= dt;
      if (f.life <= 0) this.fireworkParticles.splice(i, 1);
    }
    for (let i = this.tickerParticles.length - 1; i >= 0; i--) {
      const t = this.tickerParticles[i];
      t.x += (t.vx + Math.sin(this.matchElapsed * 4 + t.rot) * 18) * dt;
      t.y += t.vy * dt;
      t.rot += t.vrot * dt;
      t.life -= dt;
      if (t.life <= 0) this.tickerParticles.splice(i, 1);
    }
  }

  stop() {
    this._loopSessionId = (this._loopSessionId || 0) + 1;
    if (this._ceremonyFallbackTimer) {
      clearTimeout(this._ceremonyFallbackTimer);
      this._ceremonyFallbackTimer = null;
    }
    this.running = false;
    this.trophyCeremony = null;
    audio.stopStadiumAmbience();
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
    const roundNumNow = Math.floor(this.turnIndex / 2) + 1;
    const ambTension = this.matchPointInfo?.urgent ? 0.95 : (roundNumNow > 5 ? 0.82 : Math.min(0.65, this.turnIndex * 0.065));
    audio.setAmbienceIntensity(ambTension);

    if (this.matchPointInfo?.urgent) {
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.95);
      setTimeout(() => { if (this.running) audio.playTensionPulse(); }, 280);
      this.triggerLiveStadiumEvent('clutch');
    } else if (this.turnIndex >= 2 && this.turnIndex % 2 === 0 && this.turnIndex !== this.lastStadiumEventTurn) {
      this.lastStadiumEventTurn = this.turnIndex;
      const nextEv = this.liveStadiumEventQueue.shift();
      if (nextEv) {
        this.liveStadiumEventQueue.push(nextEv);
        this.triggerLiveStadiumEvent(nextEv);
      }
    }

    if (this.isUserShooting()) {
      this.phase = 'user_shoot_aim';
      this.shootStep = 0;
      this.shotStyle = this.ruleFlags?.panenkaOnly ? 'panenka' : 'normal';
      this.meterPos = 0.5;
      this.meterDir = Math.random() < 0.5 ? 1 : -1;
      this.cpuBottleNote = '';
      if (this.userSide === 'away') {
        setTimeout(() => { if (this.running && this.phase === 'user_shoot_aim') audio.playAwayWhistles(); }, 340);
      }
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

    // Incertidumbre de lectura para el portero del usuario (mayor ante delanteros élite o con portero de 2ª)
    const noise = p.hintNoise ?? 0.25;
    const hAngle = Math.random() * Math.PI * 2;
    const hDist = (0.35 + Math.random() * 0.65) * noise;
    const hintX = Math.max(-hw + 0.15, Math.min(hw - 0.15, tx + Math.cos(hAngle) * hDist));
    const hintY = Math.max(0.24, Math.min(this.GOAL_H - 0.16, ty + Math.sin(hAngle) * hDist * 0.72));

    this.cpuShotTarget = { x: tx, y: ty, hintX, hintY, power, spinY, missOut, panenka: isPanenka };

    // Libreta / Botella del Portero (#5): pista táctica sobre la tendencia del lanzador rival
    const honest = Math.random() < 0.74;
    const clueSide = isPanenka
      ? (honest ? 'CENTRO (posible picada)' : (Math.random() < 0.5 ? 'IZQUIERDA' : 'DERECHA'))
      : (honest
          ? (tx < -0.9 ? 'IZQUIERDA' : tx > 0.9 ? 'DERECHA' : 'CENTRO')
          : (tx < 0 ? 'DERECHA' : 'IZQUIERDA'));
    const clueHeight = ty >= 1.38 ? 'ALTO' : 'RASO';
    this.cpuBottleNote = `📓 Botella del Portero: suele buscar ${clueSide}${isPanenka && honest ? '' : ` · ${clueHeight}`}`;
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
    const userNorm = this.profile?.userNorm ?? 0.5;
    let tx = 0;
    // Sin auto-altura exacta: el botón rápido cubre altura media con un leve ajuste por reflejos de tu portero
    const instinct = 0.18 + userNorm * 0.34;
    let ty = Math.max(0.55, Math.min(1.92, 1.06 + (t.y - 1.06) * instinct));
    if (zone === 'left') tx = -(2.25 + userNorm * 0.42);
    else if (zone === 'right') tx = 2.25 + userNorm * 0.42;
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
    const spec = this.getCurrentSpecialist();
    const traitId = spec?.trait?.id || '';
    const isPanenka = this.shotStyle === 'panenka' || Boolean(this.ruleFlags?.panenkaOnly);
    const isParadinha = !isPanenka && this.shotStyle === 'paradinha';
    const star = spec?.starData || null;
    const formBonus = spec?.form?.id === 'hot' ? 0.018 : spec?.form?.id === 'cold' ? -0.012 : 0;
    const clutchBonus = (traitId === 'clutch' && (this.matchPointInfo?.urgent || this.turnIndex >= 8))
      ? (star?.bonusClutch || 0.028)
      : 0;
    const isSweetSpot = this.chosenPower >= (p.sweetMin - clutchBonus - Math.max(0, formBonus))
      && this.chosenPower <= (p.sweetMax + clutchBonus + Math.max(0, formBonus));

    let targetX = this.chosenAimX * (hw + 0.5);
    let targetY = 0.24 + this.chosenAimY * (this.GOAL_H + 0.34);

    // Dispersión técnica real del lanzador según ★ del club + rasgo/estrella + estado de forma
    const sniperMult = traitId === 'sniper' ? (star?.bonusSpread || 0.68) : 1.0;
    const formSpreadMult = spec?.form?.id === 'hot' ? 0.85 : spec?.form?.id === 'cold' ? 1.15 : 1.0;
    const spreadBase = (p.userShotSpread ?? 0.2) * sniperMult * formSpreadMult;
    const spreadMult = isSweetSpot ? 0.32 : (this.chosenPower < 0.35 ? 1.25 : 1.0);

    if (isPanenka) {
      // Toque sutil picado hacia zona central/media-alta
      targetX = Math.max(-1.25, Math.min(1.25, targetX * 0.32)) + (Math.random() - 0.5) * spreadBase * 0.55;
      targetY = 1.38 + this.chosenAimY * 0.64;
      if (this.chosenPower > p.sweetMax + 0.08) targetY += 0.65;
      this.userPanenkaCount++;
    } else {
      targetX += (Math.random() - 0.5) * 2 * spreadBase * spreadMult;
      targetY += (Math.random() - 0.5) * 2 * spreadBase * 0.58 * spreadMult;

      if (this.chosenPower > p.sweetMax + 0.025) {
        const excess = (this.chosenPower - (p.sweetMax + 0.025)) / Math.max(0.08, 1 - (p.sweetMax + 0.025));
        targetY += 0.54 + excess * (1.48 + (p.lowTierPenalty || 0) * 0.42);
        targetX += (Math.random() - 0.5) * (0.78 + spreadBase * 0.6) * excess;
      } else if (this.chosenPower < 0.24) {
        targetY *= 0.62;
      }
      if (isParadinha) this.userParadinhaCount++;
    }

    const cannonMult = traitId === 'cannon' ? (1 + (star?.bonusPower || 0.09)) : 1.0;
    const speedMult = (p.userShotSpeedMult ?? 1.0) * cannonMult;
    const flightT = isPanenka
      ? 0.96
      : (((0.74 - this.chosenPower * 0.27) * (isSweetSpot ? 0.94 : 1.0)) / speedMult);
    const g = 9.81;
    const spinY = isPanenka ? ((Math.random() - 0.5) * 0.6) : (-this.chosenAimX * (2.6 + this.chosenPower * 3.2));
    const magnusX = spinY * 0.42;

    const b = this.ball;
    b.active = true;
    b.x = 0; b.y = this.BALL_R; b.z = 0;
    b.spinY = spinY;
    b.spinX = isPanenka ? -7 : (8 + this.chosenPower * 13);
    b.vz = this.GOAL_Z / flightT;
    b.vx = (targetX - 0.5 * magnusX * flightT * flightT) / flightT;
    b.vy = (targetY - this.BALL_R + 0.5 * g * flightT * flightT) / flightT;
    b.trail = [];
    b.isSweetSpot = isSweetSpot && !isPanenka;
    b.isPanenka = isPanenka;
    b.isParadinha = isParadinha;

    this.lastUserTarget = { x: targetX, y: targetY };
    this.lastUserSpecialistSlot = typeof spec?.slot === 'number' ? spec.slot : null;

    // Registro de hábitos en partido para scouting adaptativo del portero IA (#5)
    const curSide = targetX < -0.9 ? -1 : targetX > 0.9 ? 1 : 0;
    const prevSameSide = this.matchUserShotSides.length >= 2
      && curSide !== 0
      && this.matchUserShotSides[this.matchUserShotSides.length - 1] === curSide
      && this.matchUserShotSides[this.matchUserShotSides.length - 2] === curSide;
    const careerHabit = getUserShotHabit();
    const matchesHabit = Boolean(careerHabit && curSide !== 0 && careerHabit.side === curSide && p.rivalNorm >= 0.52);
    const habitReadBoost = (prevSameSide ? 0.16 : 0) + (matchesHabit ? 0.08 : 0);
    this.matchUserShotSides.push(curSide);

    this.lastShotKmh = Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6);
    this.stats.userShots++;
    if (b.isSweetSpot) this.stats.sweetSpotHits++;
    if (this.lastShotKmh > this.stats.maxShotKmh) this.stats.maxShotKmh = this.lastShotKmh;

    audio.playKick(isPanenka ? 0.34 : this.chosenPower, isPanenka);
    vibrate(b.isSweetSpot ? [18, 16, 26] : (this.chosenPower > 0.72 ? 24 : 15));
    this.cam.shake = isPanenka ? 1.5 : ((b.isSweetSpot ? 4.2 : 2.6) + this.chosenPower * 4.8);
    this.cam.targetZ = -2.35;
    this.cam.targetY = 1.7;
    this.cam.targetX = Math.max(-0.85, Math.min(0.85, targetX * 0.2));
    this.spawnTurf(0, 0, isPanenka ? 6 : (b.isSweetSpot ? 18 : 13));

    // Decisión del portero IA adaptada al estilo (Panenka / Paradinha), especialista y scouting de hábitos
    let dx, dy;
    if (isPanenka) {
      const panenkaSpecBonus = traitId === 'panenka' ? (star?.bonusPanenka || 0.24) : 0;
      const suspicion = Math.max(0.08, Math.min(0.85, p.gkReadChance * 0.42 + Math.max(0, this.userPanenkaCount - 1) * 0.30 - panenkaSpecBonus));
      if (Math.random() < suspicion) {
        dx = targetX * 0.5;
        dy = 1.35;
      } else {
        const diveSide = Math.random() < 0.65 ? (this.rivalTendency.gkSide || 1) : -1;
        dx = diveSide * (2.4 + Math.random() * 1.1);
        dy = 0.75 + Math.random() * 0.8;
      }
    } else {
      const feintSpecBonus = traitId === 'feint' ? (star?.bonusFeint || 0.10) : 0;
      const paradinhaPenalty = isParadinha ? ((this.userParadinhaCount > 1 ? 0.10 : 0.22) + feintSpecBonus) : 0;
      const readBonus = (!isSweetSpot ? 0.08 : 0) + (Math.abs(targetX) < 1.35 ? 0.10 : 0) + habitReadBoost - paradinhaPenalty;
      const readsRight = Math.random() < Math.max(0.18, Math.min(0.96, p.gkReadChance + readBonus));
      if (readsRight) {
        if (habitReadBoost >= 0.16) {
          this.setCommentary('📓 ¡El portero rival te tenía estudiado en la libreta!');
        }
        const err = p.gkErrorSpread * (isSweetSpot ? 1.15 : 0.82) * (isParadinha ? 1.25 : 1.0);
        dx = targetX + (Math.random() - 0.5) * err;
        dy = Math.max(0.32, Math.min(2.28, targetY + (Math.random() - 0.5) * err * 0.65));
      } else {
        const wrongDir = targetX >= 0 ? -1 : 1;
        dx = wrongDir * (1.25 + Math.random() * 1.95);
        dy = 0.45 + Math.random() * 1.3;
      }
    }
    this.triggerKeeperDive(dx, dy, p.gkDiveSpeedMult);
    this.currentShotFrames = [];

    this.kicker.state = 'followthrough';
    this.kicker.kickT = 0;
    this.phase = 'ball_flight';
    this.phaseTimer = 0;
    this.shotResolved = false;
    this.currentShotFrames = [];
  }

  launchCpuBall() {
    const t = this.cpuShotTarget;
    const isPanenka = Boolean(t.panenka);
    const rivalBoost = 1 + (this.profile?.rivalNorm ?? 0.5) * 0.08 + (this.profile?.underdogGap ?? 0) * 0.04;
    const flightT = isPanenka ? 0.94 : ((0.69 - t.power * 0.215) / rivalBoost);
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
    this.currentShotFrames = [];
  }

  spawnTurf(wx, wz, count = 8, color = '#4ade80') {
    const p = this.project(wx, 0.05, wz);
    const isSpot = Math.abs(wx) < 0.25 && Math.abs(wz) < 0.25;
    const isWet = this.atmosphere === 'drizzle';
    const realCount = this.isLightGraphics() ? Math.max(3, Math.round(count * 0.5)) : count;
    for (let i = 0; i < realCount; i++) {
      let col = color;
      if (isSpot && i % 3 === 0) col = '#f8fafc'; // polvo de cal del punto de penalti
      else if (isWet && i % 4 === 1) col = '#bae6fd'; // spray de agua en césped mojado
      else if (i % 4 === 0) col = '#78350f'; // tierra
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 16,
        y: p.y,
        vx: (Math.random() - 0.5) * (isSpot ? 175 : 135),
        vy: -55 - Math.random() * (isSpot ? 120 : 102),
        size: isSpot && col === '#f8fafc' ? (3.2 + Math.random() * 3.6) : (2.4 + Math.random() * 3.2),
        color: col,
        life: 0.4 + Math.random() * 0.42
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

  spawnConfetti(team, count = 52) {
    const maxParticles = this.isLightGraphics() ? 65 : 140;
    const colors = [team?.primary || '#ff4d1c', team?.secondary || '#ffffff', '#facc15', '#ffffff'];
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= maxParticles) this.particles.shift();
      this.particles.push({
        x: this.width * (0.1 + Math.random() * 0.8),
        y: this.height * 0.22,
        vx: (Math.random() - 0.5) * 340,
        vy: -145 - Math.random() * 195,
        size: 4 + Math.random() * 4.8,
        color: colors[i % colors.length],
        life: 1.15 + Math.random() * 0.65
      });
    }
  }

  spawnSkyFirework(burstCount = 1) {
    const uTeam = this.getUserTeam();
    const palette = [uTeam?.primary || '#ff4d1c', uTeam?.secondary || '#ffffff', '#facc15', '#38bdf8', '#fb7185', '#4ade80'];
    const isPortrait = this.height > this.width * 0.92;
    const horizonY = this.height * (isPortrait ? 0.41 : 0.42);
    for (let b = 0; b < burstCount; b++) {
      const cx = this.width * (0.14 + Math.random() * 0.72);
      const cy = Math.max(22, horizonY * (0.16 + Math.random() * 0.34));
      const baseCol = palette[Math.floor(Math.random() * palette.length)];
      const altCol = palette[(Math.floor(Math.random() * palette.length) + 2) % palette.length];
      const sparks = 22;
      for (let i = 0; i < sparks; i++) {
        if (this.fireworkParticles.length >= 140) break;
        const ang = (i / sparks) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const spd = 34 + Math.random() * 76;
        this.fireworkParticles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 12,
          size: 1.8 + Math.random() * 2.1,
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? baseCol : altCol,
          life: 0.75 + Math.random() * 0.65,
          maxLife: 1.4
        });
      }
    }
  }

  spawnTickerTape(count = 28) {
    const home = this.homeTeam;
    const uTeam = this.getUserTeam();
    const cols = ['#ffffff', '#f8fafc', home?.primary || '#ff4d1c', uTeam?.secondary || '#facc15'];
    const isPortrait = this.height > this.width * 0.92;
    const horizonY = this.height * (isPortrait ? 0.41 : 0.42);
    for (let i = 0; i < count; i++) {
      if (this.tickerParticles.length >= 85) break;
      this.tickerParticles.push({
        x: this.width * (0.04 + Math.random() * 0.92),
        y: Math.max(8, horizonY * (0.28 + Math.random() * 0.32)),
        vx: (Math.random() - 0.5) * 28,
        vy: 18 + Math.random() * 34,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        w: 3 + Math.random() * 3.5,
        h: 7 + Math.random() * 6,
        color: cols[i % cols.length],
        life: 2.2 + Math.random() * 1.8,
        maxLife: 4.0
      });
    }
  }

  triggerLiveStadiumEvent(kind) {
    const se = this.stadiumEffects;
    if (kind === 'clutch') {
      se.phoneLights = true;
      se.flares = true;
      se.skyBanner = true;
      se.skyBannerText = '🔥 MOMENTO DECISIVO · TENSIÓN MÁXIMA EN EL ESTADIO 🔥';
      this.skyBannerPos = -0.35;
      this.pyroTimer = Math.max(this.pyroTimer, 1.4);
      this.telemetry = { text: '🔦 MAREA DE LINTERNAS · MOMENTO CLAVE', accent: '#facc15', timer: 3.1 };
      return;
    }
    if (kind === 'wave') {
      se.mexicanWave = true;
      this.waveActiveTimer = 4.8;
      this.wavePhase = 0;
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.95);
      this.telemetry = { text: '🌊 ¡OLA MEXICANA EN LA GRADA!', accent: '#38bdf8', timer: 3.0 };
    } else if (kind === 'tickertape') {
      se.tickerTape = true;
      this.spawnTickerTape(34);
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.9);
      this.telemetry = { text: '🎊 LLUVIA DE PAPELILLOS EN EL FONDO', accent: '#facc15', timer: 3.0 };
    } else if (kind === 'lasers') {
      se.laserShow = true;
      this.telemetry = { text: '⚡ SHOW DE LÁSERES EN EL ESTADIO', accent: '#60a5fa', timer: 3.0 };
    } else if (kind === 'lights') {
      se.phoneLights = true;
      this.telemetry = { text: '🔦 MAREA DE LINTERNAS EN LA GRADA', accent: '#fde047', timer: 3.0 };
    } else if (kind === 'fireworks') {
      se.fireworks = true;
      this.spawnSkyFirework(2);
      this.crowdExcitement = Math.max(this.crowdExcitement, 1.0);
      this.telemetry = { text: '🎆 FUEGOS ARTIFICIALES EN EL CIELO', accent: '#fb7185', timer: 3.0 };
    } else if (kind === 'scarves') {
      se.scarfWall = true;
      this.crowdExcitement = Math.max(this.crowdExcitement, 0.9);
      this.telemetry = { text: '🧣 MURO DE BUFANDAS AL VIENTO', accent: '#ff4d1c', timer: 3.0 };
    } else if (kind === 'skybanner') {
      se.skyBanner = true;
      this.skyBannerPos = -0.35;
      this.telemetry = { text: '🚁 PANCARTA AÉREA SOBRE EL ESTADIO', accent: '#34d399', timer: 3.0 };
    } else if (kind === 'pyro') {
      se.flares = true;
      se.goalPyro = true;
      this.pyroTimer = 1.8;
      this.crowdExcitement = Math.max(this.crowdExcitement, 1.05);
      this.telemetry = { text: '🔥 PIROTECNIA Y BENGALAS EN LA GRADA', accent: '#f97316', timer: 3.0 };
    }
  }

  update(dt) {
    this.matchElapsed += dt;

    // Reproducción en cámara lenta desde ángulo de portería (Instant Replay)
    if (this.replayMode) {
      this.cam.x += (this.cam.targetX - this.cam.x) * Math.min(1, dt * 3.5);
      this.cam.z += (this.cam.targetZ - this.cam.z) * Math.min(1, dt * 3.5);
      this.cam.y += (this.cam.targetY - this.cam.y) * Math.min(1, dt * 3.5);
      this.replayAccum += dt * 24; // ~0.4x slow-mo
      const nextIdx = Math.floor(this.replayAccum);
      if (nextIdx >= this.lastReplayFrames.length) {
        this.endReplay();
      } else if (nextIdx !== this.replayIndex) {
        this.replayIndex = nextIdx;
        this.applyReplayFrame(nextIdx);
      }
      this.net.update(dt * 0.5);
      return;
    }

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
    if (this.commentary.timer > 0) this.commentary.timer = Math.max(0, this.commentary.timer - dt);
    if (this.tapMarker.timer > 0) this.tapMarker.timer = Math.max(0, this.tapMarker.timer - dt);
    if (this.pyroTimer > 0) this.pyroTimer = Math.max(0, this.pyroTimer - dt);

    if (this.waveActiveTimer > 0) {
      this.waveActiveTimer = Math.max(0, this.waveActiveTimer - dt);
      this.wavePhase = (this.wavePhase + dt * 0.42) % 1;
    } else if (this.stadiumEffects.mexicanWave && Math.random() < dt * 0.12) {
      this.waveActiveTimer = 3.8;
      this.wavePhase = 0;
    }

    if (this.stadiumEffects.skyBanner) {
      this.skyBannerPos += dt * 0.09;
      if (this.skyBannerPos > 1.35) this.skyBannerPos = -0.35;
    }

    // Fuegos artificiales ocasionales si el espectáculo está activo
    if (this.stadiumEffects.fireworks && Math.random() < dt * 0.26) {
      this.spawnSkyFirework(1);
    }
    for (let i = this.fireworkParticles.length - 1; i >= 0; i--) {
      const fp = this.fireworkParticles[i];
      fp.x += fp.vx * dt;
      fp.y += fp.vy * dt;
      fp.vy += 42 * dt;
      fp.vx *= Math.pow(0.45, dt);
      fp.life -= dt;
      if (fp.life <= 0) this.fireworkParticles.splice(i, 1);
    }

    // Lluvia de papelillos / confeti de grada
    if (this.stadiumEffects.tickerTape && this.tickerParticles.length < 36 && Math.random() < dt * 8) {
      this.spawnTickerTape(2);
    }
    for (let i = this.tickerParticles.length - 1; i >= 0; i--) {
      const tp = this.tickerParticles[i];
      tp.x += (tp.vx + Math.sin(this.matchElapsed * 2.8 + i) * 18) * dt;
      tp.y += tp.vy * dt;
      tp.rot += tp.vrot * dt;
      tp.life -= dt;
      if (tp.life <= 0 || tp.y > this.height * 0.56) this.tickerParticles.splice(i, 1);
    }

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
      const styleMult = this.shotStyle === 'paradinha' && this.shootStep === 2 ? 1.12 : 1.0;
      const speeds = this.profile.meterSpeeds;
      this.meterPos += this.meterDir * speeds[this.shootStep] * clutchMult * styleMult * dt;
      if (this.meterPos >= 1) { this.meterPos = 1; this.meterDir = -1; }
      if (this.meterPos <= 0) { this.meterPos = 0; this.meterDir = 1; }
      // Porteros de élite se mueven e intimidan más en la línea de gol
      const feintFreq = 0.003 + this.profile.rivalNorm * 0.0022;
      this.keeper.x = Math.sin(performance.now() * feintFreq) * this.profile.gkFeintAmp;
    } else if (this.phase === 'user_runup') {
      this.phaseTimer += dt;
      const isParadinha = this.shotStyle === 'paradinha';
      const runDur = isParadinha ? 0.78 : 0.56;
      let rawP = Math.min(1, this.phaseTimer / runDur);
      // Efecto visual de frenada (Paradinha) a mitad de carrera
      if (isParadinha && rawP > 0.38 && rawP < 0.62) {
        rawP = 0.38 + (rawP - 0.38) * 0.16;
      } else if (isParadinha && rawP >= 0.62) {
        rawP = 0.42 + ((rawP - 0.62) / 0.38) * 0.58;
      }
      this.updateKickerRunup(rawP, dt);
      if (this.phaseTimer >= runDur) this.launchUserBall();
    } else if (this.phase === 'cpu_prepare') {
      this.phaseTimer += dt;
      this.keeper.x += (Math.max(-0.55, Math.min(0.55, this.pointerX * 0.16)) - this.keeper.x) * dt * 4.5;
      if (this.phaseTimer >= 0.48) {
        const delayFrac = this.profile?.hintDelayFrac ?? 0.15;
        this.hintVisible = delayFrac <= 0.02;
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
      const delayFrac = this.profile?.hintDelayFrac ?? 0.15;
      if (!this.hintVisible && this.phaseTimer >= runDur * delayFrac) {
        this.hintVisible = true;
        this.notifyHud();
      }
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
      if (this.currentShotFrames.length < 95) {
        this.currentShotFrames.push({
          ball: { ...this.ball, trail: this.ball.trail.slice(-14) },
          keeper: { ...this.keeper },
          kicker: { ...this.kicker }
        });
      }

      if (this.shotResolved && this.phaseTimer > 1.38) {
        if (this.currentShotFrames.length >= 10) {
          this.lastReplayFrames = this.currentShotFrames;
        }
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
      const wetSlide = this.atmosphere === 'drizzle' || this.atmosphere === 'snow';
      gk.vx *= Math.pow(wetSlide ? 0.14 : 0.04, dt);
      gk.angle += (gk.side * 1.48 - gk.angle) * Math.min(1, dt * 8);
      if (Math.abs(gk.vx) > 0.9 && Math.random() < dt * 16) {
        this.spawnTurf(gk.x, gk.z, 2, wetSlide ? '#bae6fd' : '#86efac');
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
    const userSignedReach = !this.isUserShooting() ? (this.signedKeeperReachBonus || 0) : 0;
    const reach = (0.84 + gk.reachExt * 0.45) * (1 + userSignedReach);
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
    const windAx = (this.windSpeed || 0) * 0.048;
    const drag = Math.pow(0.88, dt);
    b.vx = (b.vx + (magnusAx + windAx) * dt) * drag;
    b.vz *= drag;
    b.vy -= 9.81 * dt;

    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.rot += (Math.hypot(b.vx, b.vy, b.vz) * 0.95 + Math.abs(b.spinY)) * dt;

    if (b.y < this.BALL_R) {
      b.y = this.BALL_R;
      const wetTurf = this.atmosphere === 'drizzle';
      if (Math.abs(b.vy) > 1.2) {
        b.vy = -b.vy * (wetTurf ? 0.58 : 0.52);
        this.spawnTurf(b.x, b.z, 4, wetTurf ? '#bae6fd' : '#4ade80');
      } else {
        b.vy = 0;
      }
      b.vx *= wetTurf ? 0.94 : 0.86;
      b.vz *= wetTurf ? 0.94 : 0.86;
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
        if (!this.isUserShooting()) {
          this.stats.userSaves++;
          this.lastOutcomeWasSave = true;
        }

        if (speed < 16.0 && dGloves < 0.42 && Math.abs(b.x - this.keeper.x) < 0.9) {
          b.held = true;
          this.keeper.caughtBall = true;
          this.telemetry = { text: `🧤 BLOCADA · ${this.lastShotKmh} km/h`, accent: '#38bdf8', timer: 1.65 };
          this.setCommentary(b.isPanenka ? '🧤 ¡LE ADIVINÓ LA PANENKA! El guardameta se quedó firme y atrapó el balón.' : '🧤 ¡BLOCADA SEGURA! Manos de hierro bajo los tres palos.');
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
          this.setCommentary('🧤 ¡PARADÓN MILAGROSO! Vuelo espectacular para desviar el lanzamiento.');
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
        const isParadinhaGoal = Boolean(b.isParadinha);
        const kickerTeam = this.getKickingTeam();

        if (this.isUserShooting()) {
          this.stats.userGoals++;
          if (isTopCorner) this.stats.topCorners++;
          if (isPanenkaGoal) this.stats.panenkaGoals++;
          if (isParadinhaGoal) this.stats.paradinhaGoals++;
        }

        audio.playCrowdGoal(isTopCorner || isPanenkaGoal || isParadinhaGoal || Boolean(this.matchPointInfo?.urgent));
        vibrate([25, 35, 55]);
        this.crowdExcitement = isTopCorner || isPanenkaGoal ? 2.15 : 1.7;
        this.impactFlash = isTopCorner ? 0.65 : 0.35;
        this.goalCelebTimer = 1.65;
        this.lastGoalTeam = kickerTeam;
        if (isTopCorner || isPanenkaGoal) this.slowMoTimer = 0.24;
        this.kicker.reaction = 1;
        this.keeper.reaction = -1;
        this.spawnConfetti(kickerTeam);
        if (this.stadiumEffects.goalPyro || isTopCorner || isPanenkaGoal) {
          this.pyroTimer = 1.95;
        }
        if (this.stadiumEffects.fireworks || isTopCorner || isPanenkaGoal || this.matchPointInfo?.urgent) {
          this.spawnSkyFirework(isTopCorner || this.matchPointInfo?.urgent ? 3 : 2);
        }
        if (this.stadiumEffects.tickerTape || isTopCorner) {
          this.spawnTickerTape(24);
        }

        const speedTxt = this.lastShotKmh > 0 ? `${this.lastShotKmh} km/h` : '';
        const headline = isPanenkaGoal
          ? '¡A LO PANENKA!'
          : isParadinhaGoal
            ? '¡PARADINHA Y GOL!'
            : isTopCorner
              ? '¡A LA ESCUADRA!'
              : '¡GOOOL!';
        const badgeTxt = isPanenkaGoal
          ? `🎩 PANENKA · ${speedTxt}`
          : isParadinhaGoal
            ? `🕺 PARADINHA · ${speedTxt}`
            : isTopCorner
              ? `🎯 ESCUADRA · ${speedTxt}`
              : b.isSweetSpot
                ? `⚡ PERFECTO · ${speedTxt}`
                : `⚽ GOL · ${speedTxt}`;

        if (isPanenkaGoal) {
          this.setCommentary(`🎩 ¡QUÉ SANGRE FRÍA DE ${kickerTeam.name.toUpperCase()}! ¡A lo Panenka con clase mundial!`);
        } else if (isParadinhaGoal) {
          this.setCommentary(`🕺 ¡PARADINHA MAGISTRAL! Engañó al portero y la mandó a la red.`);
        } else if (isTopCorner) {
          this.setCommentary(`🎯 ¡MISIL A LA ESCUADRA A ${speedTxt}! Imposible para cualquier portero.`);
        } else if (this.matchPointInfo?.urgent) {
          this.setCommentary(`🔥 ¡TEMPLE DE ACERO EN EL MOMENTO DECISIVO PARA ${kickerTeam.abbr}!`);
        }

        this.telemetry = { text: badgeTxt, accent: '#22c55e', timer: 1.7 };
        this.registerOutcome(
          true,
          headline,
          isTopCorner || isPanenkaGoal || isParadinhaGoal ? '#facc15' : '#22c55e',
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
    if (this.isUserShooting()) {
      recordHeatmapShot(this.lastUserTarget.x, this.lastUserTarget.y, isGoal);
      if (this.lastUserSpecialistSlot !== null) {
        this.specialistKickLog.push({ slot: this.lastUserSpecialistSlot, scored: isGoal });
      }
    } else {
      recordHeatmapDive(this.keeper.targetX, this.keeper.targetY, !isGoal && this.lastOutcomeWasSave);
    }
    this.lastOutcomeWasSave = false;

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
    if (this.matchEnded) return;
    if (this.checkMatchOver()) {
      this.matchEnded = true;
      this.phase = 'match_over';
      this.stop();
      const { home, away } = this.getScore();
      this.onMatchEnd({
        homeGoals: home,
        awayGoals: away,
        homeKicks: [...this.homeKicks],
        awayKicks: [...this.awayKicks],
        stats: { ...this.stats },
        specialistKickLog: [...this.specialistKickLog],
        profile: this.profile,
        derbyInfo: this.derbyInfo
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
      shotStyle: this.shotStyle,
      canSelectShotStyle: this.phase === 'user_shoot_aim' && !this.ruleFlags?.panenkaOnly && !this.replayMode,
      hasReplay: !this.replayMode && this.lastReplayFrames && this.lastReplayFrames.length >= 10 && this.phase !== 'ball_flight',
      replayMode: this.replayMode,
      specialist: this.isUserShooting() ? this.getCurrentSpecialist() : null,
      canQuickDive: isDefending && !this.playerDived && (this.hintVisible || this.phase === 'ball_flight')
    });
  }
}
