import { LEAGUES, EUROPEAN_COMPETITIONS, INTERNATIONAL_COMPETITIONS } from '../data/index.js';
import { GLOVE_SKINS } from '../data/extras.js';
import { badgeService } from '../ui/BadgeService.js';
import { getTrophyBitmap } from '../ui/TrophyArt.js';

const HAIR_TONES = ['#1e293b', '#451a03', '#713f12', '#0f172a', '#78350f', '#334155', '#a16207', '#1c1917'];
const SKIN_TONES = ['#f1c27d', '#e0ac69', '#c68642', '#f3cfa4', '#8d5524', '#d9a468'];

/**
 * Renderizador gráfico profesional 2.5D/3D (STRIKE11 Broadcast Edition)
 * - Estadios temáticos con atmósfera dinámica (noche, atardecer, estrellas UCL y lluvia fina)
 * - Videomarcador HD en grada con escudos oficiales, marcador y serie de penaltis en vivo
 * - Vallas LED reactivas que celebran cada gol con los colores del club
 * - Césped con arco del área, desgaste realista, red 3D densa, balón con estela curva y telemetría
 */
export class MatchRenderer {
  constructor(engine) {
    this.e = engine;
    this.stars = Array.from({ length: 78 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.34,
      r: 0.65 + Math.random() * 1.45,
      tw: Math.random() * Math.PI * 2
    }));
    this.flashes = Array.from({ length: 28 }, () => ({
      x: 0.04 + Math.random() * 0.92,
      row: Math.random(),
      phase: Math.random() * 14
    }));
    this.flags = Array.from({ length: 16 }, (_, i) => ({
      x: 0.05 + (i / 15) * 0.9,
      phase: Math.random() * Math.PI * 2,
      side: i < 8 ? 'home' : 'away'
    }));
    this.raindrops = Array.from({ length: 58 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.9 + Math.random() * 0.7,
      len: 10 + Math.random() * 14
    }));
    this.phoneSeeds = Array.from({ length: 74 }, () => ({
      x: 0.03 + Math.random() * 0.94,
      y: 0.12 + Math.random() * 0.74,
      phase: Math.random() * Math.PI * 2,
      warm: Math.random() < 0.7
    }));
    this.snowflakes = Array.from({ length: 64 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.2,
      speed: 0.14 + Math.random() * 0.18,
      sway: Math.random() * Math.PI * 2
    }));
    this.turfPattern = this.createTurfGrainPattern();
  }

  createTurfGrainPattern() {
    try {
      if (typeof document === 'undefined') return null;
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const g = c.getContext('2d');
      if (!g) return null;
      // Micro-briznas orgánicas de césped pre-renderizadas (coste cero por frame)
      for (let i = 0; i < 420; i++) {
        const x = Math.random() * 96;
        const y = Math.random() * 96;
        const light = i % 2 === 0;
        g.fillStyle = light ? 'rgba(210, 255, 220, 0.085)' : 'rgba(4, 24, 12, 0.11)';
        g.fillRect(x, y, 1.3 + Math.random() * 1.4, 2.2 + Math.random() * 2.4);
      }
      return this.e.ctx?.createPattern ? this.e.ctx.createPattern(c, 'repeat') : null;
    } catch (_) {
      return null;
    }
  }

  getTheme() {
    const compId = this.e.competitionTheme || 'laliga';
    if (EUROPEAN_COMPETITIONS[compId]) {
      return { isEuro: true, ...EUROPEAN_COMPETITIONS[compId] };
    }
    if (INTERNATIONAL_COMPETITIONS[compId]) {
      return { isEuro: true, ...INTERNATIONAL_COMPETITIONS[compId] };
    }
    const lg = LEAGUES[compId] || LEAGUES.laliga;
    const isTwilight = this.e.atmosphere === 'twilight';
    return {
      isEuro: false,
      id: lg.id,
      name: lg.name,
      accent: lg.accent,
      accent2: lg.accent2,
      skyTop: isTwilight ? '#12132e' : '#030712',
      skyMid: isTwilight ? '#3b244e' : '#0b1834',
      skyLow: isTwilight ? '#9a4d3c' : '#192e58',
      floodlight: isTwilight ? 'rgba(255, 224, 178, 0.52)' : 'rgba(255, 250, 224, 0.58)',
      ledColors: lg.ledColors,
      ledText: lg.ledText,
      ballTheme: 'league'
    };
  }

  draw() {
    const e = this.e;
    const ctx = e.ctx;
    const w = e.width;
    const h = e.height;
    const theme = this.getTheme();

    ctx.save();
    if (e.cam.shake > 0.12) {
      ctx.translate(
        (Math.random() - 0.5) * e.cam.shake,
        (Math.random() - 0.5) * e.cam.shake
      );
    }

    this.drawStadium(ctx, w, h, theme);
    this.drawPitch(ctx, w, h, theme);
    this.drawGoal(ctx, theme);

    // Depth-sorted entities
    if (e.ball.z > e.keeper.z) {
      this.drawBall(ctx, theme);
      this.drawKeeper(ctx);
      this.drawKicker(ctx);
    } else {
      this.drawKeeper(ctx);
      if (e.ball.z > 2.2) {
        this.drawBall(ctx, theme);
        this.drawKicker(ctx);
      } else {
        this.drawKicker(ctx);
        this.drawBall(ctx, theme);
      }
    }

    if (!e.isLightGraphics?.()) {
      if (e.atmosphere === 'drizzle') this.drawRain(ctx, w, h);
      else if (e.atmosphere === 'snow') this.drawSnow(ctx, w, h);
    }

    if (!e.replayMode && e.hintVisible && !e.isUserShooting()) this.drawTargetHint(ctx);
    if (!e.replayMode && e.tapMarker.timer > 0) this.drawTapFeedback(ctx);
    if (
      !e.replayMode &&
      !e.isUserShooting() &&
      e.hasHoverPointer &&
      (e.phase === 'cpu_prepare' || e.phase === 'cpu_runup')
    ) {
      this.drawGloveReticle(ctx);
    }
    if (!e.replayMode && !e.trophyCeremony && e.phase === 'user_shoot_aim') this.drawShootMeters(ctx, w, h, theme);
    if (!e.replayMode && !e.trophyCeremony && !e.isUserShooting() && e.cpuBottleNote && (e.phase === 'cpu_prepare' || e.phase === 'cpu_runup')) {
      this.drawBottleNote(ctx, w, h);
    }

    this.drawParticles(ctx);
    this.drawImpactFlash(ctx, w, h);
    this.drawBroadcastTag(ctx, w, h, theme);
    if (!e.trophyCeremony) {
      this.drawWeatherChip(ctx, w, h);
      this.drawTelemetryChip(ctx, w, h);
      this.drawMatchPointPill(ctx, w, h);
      this.drawCommentaryBar(ctx, w, h);
    }
    if (e.trophyCeremony) this.drawTrophyCeremony(ctx, w, h);
    else if (e.replayMode) this.drawReplayOverlay(ctx, w, h);
    else this.drawBanner(ctx, w, h);

    // Broadcast cinematic vignette
    const vig = ctx.createRadialGradient(
      w * 0.5, h * 0.52, Math.min(w, h) * 0.36,
      w * 0.5, h * 0.52, Math.max(w, h) * 0.82
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,5,16,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  drawRain(ctx, w, h) {
    const now = performance.now() * 0.001;
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 224, 255, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < this.raindrops.length; i++) {
      const r = this.raindrops[i];
      const ry = ((r.y + now * r.speed) % 1) * h;
      const rx = ((r.x - now * 0.14 + 10) % 1) * w;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3.5, ry + r.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSnow(ctx, w, h) {
    const now = performance.now() * 0.001;
    const windDrift = (this.e.windSpeed || 0) * 0.004;
    ctx.save();
    for (let i = 0; i < this.snowflakes.length; i++) {
      const sf = this.snowflakes[i];
      const sy = ((sf.y + now * sf.speed) % 1) * h;
      const sx = (((sf.x + now * windDrift + Math.sin(now * 1.4 + sf.sway) * 0.015) % 1) + 1) % 1 * w;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
      ctx.beginPath();
      ctx.arc(sx, sy, sf.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawStadium(ctx, w, h, theme) {
    const e = this.e;
    const isPortrait = h > w * 0.92;
    const horizonY = h * (isPortrait ? 0.41 : 0.42);
    const now = performance.now() * 0.001;

    // 1. Atmospheric Sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.54, theme.skyMid);
    sky.addColorStop(1, theme.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 8);

    // Subtle horizon glow
    const hGlow = ctx.createRadialGradient(w * 0.5, horizonY, 20, w * 0.5, horizonY, w * 0.65);
    hGlow.addColorStop(0, e.atmosphere === 'twilight' ? 'rgba(251, 146, 60, 0.25)' : 'rgba(59, 130, 246, 0.16)');
    hGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, 0, w, horizonY + 6);

    // 2. Stars + Sky Fireworks + Aerial Drone Banner
    const starAlphaBase = theme.id === 'ucl' ? 0.95 : e.atmosphere === 'twilight' ? 0.25 : 0.5;
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const alpha = starAlphaBase * (0.35 + 0.65 * Math.sin(now * 2.2 + st.tw));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const se = e.stadiumEffects || {};
    if (e.fireworkParticles && e.fireworkParticles.length) {
      this.drawSkyFireworks(ctx);
    }
    if (se.skyBanner) {
      this.drawSkyBanner(ctx, w, h, horizonY, now, isPortrait);
    }

    // 3. Arched Stadium Roof & Architectural Trusses
    const standTop = horizonY - h * (isPortrait ? 0.21 : 0.245);
    const roofY = standTop - h * 0.068;

    ctx.fillStyle = '#060c1a';
    ctx.beginPath();
    ctx.moveTo(0, roofY + 18);
    ctx.quadraticCurveTo(w * 0.5, roofY - 18, w, roofY + 18);
    ctx.lineTo(w, standTop + 2);
    ctx.lineTo(0, standTop + 2);
    ctx.closePath();
    ctx.fill();

    // Diagonal + vertical steel roof trusses
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 1.25;
    for (let i = 1; i < 14; i++) {
      const rx = (w / 14) * i;
      ctx.beginPath();
      ctx.moveTo(rx, roofY + 4);
      ctx.lineTo(rx, standTop);
      if (i < 13) {
        ctx.moveTo(rx, roofY + 6);
        ctx.lineTo(rx + w / 14, standTop);
      }
      ctx.stroke();
    }

    // Illuminated roof fascia rim
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, standTop + 1);
    ctx.lineTo(w, standTop + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 4. Volumetric Floodlight Shafts (God Rays) & Lamp Arrays
    const lightPositions = [w * 0.12, w * 0.34, w * 0.66, w * 0.88];
    lightPositions.forEach((lx, idx) => {
      const ly = roofY + (idx === 0 || idx === 3 ? 11 : 0);
      const aimX = w * 0.5 + (lx - w * 0.5) * 0.32;

      const shaft = ctx.createLinearGradient(lx, ly, aimX, horizonY + h * 0.22);
      shaft.addColorStop(0, theme.id === 'ucl' ? 'rgba(147, 197, 253, 0.26)' : 'rgba(255, 251, 235, 0.21)');
      shaft.addColorStop(0.55, 'rgba(186, 224, 255, 0.055)');
      shaft.addColorStop(1, 'rgba(186, 224, 255, 0)');
      ctx.fillStyle = shaft;
      ctx.beginPath();
      ctx.moveTo(lx - 18, ly + 4);
      ctx.lineTo(lx + 18, ly + 4);
      ctx.lineTo(aimX + w * 0.15, horizonY + h * 0.24);
      ctx.lineTo(aimX - w * 0.15, horizonY + h * 0.24);
      ctx.closePath();
      ctx.fill();

      const bloom = ctx.createRadialGradient(lx, ly, 2, lx, ly, w * 0.15);
      bloom.addColorStop(0, theme.floodlight);
      bloom.addColorStop(0.45, 'rgba(255, 255, 255, 0.09)');
      bloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(lx, ly, w * 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Subtle horizontal anamorphic lens flare
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      ctx.fillRect(lx - 42, ly - 0.8, 84, 1.6);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(lx - 22, ly - 6, 44, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      for (let b = 0; b < 5; b++) {
        ctx.fillRect(lx - 18 + b * 7.5, ly - 3.5, 5.2, 6);
      }
    });

    // Volumetric Sweeping Laser Show from stadium roof
    if (se.laserShow) {
      this.drawLaserShow(ctx, w, roofY, horizonY, now, theme);
    }

    // 5. Giant HD Digital Jumbotron Scoreboard (with real API crests + live kick dots)
    const jbW = Math.min(224, w * (isPortrait ? 0.56 : 0.48));
    const jbH = isPortrait ? 32 : 42;
    const jbX = (w - jbW) * 0.5;
    const jbY = Math.max(isPortrait ? 32 : 6, roofY - 5);
    this._lastJbBottom = jbY + jbH;

    ctx.save();
    if (!e.isLightGraphics?.()) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = 'rgba(4, 9, 22, 0.94)';
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(jbX, jbY, jbW, jbH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (e.homeTeam && e.awayTeam) {
      const score = e.getScore();
      const midY = jbY + jbH * 0.44;
      const imgSize = isPortrait ? 18 : 22;

      const hImg = badgeService.getCanvasImage(e.homeTeam.id);
      const aImg = badgeService.getCanvasImage(e.awayTeam.id);
      if (hImg) ctx.drawImage(hImg, jbX + 8, midY - imgSize * 0.5, imgSize, imgSize);
      else if (e.homeTeam.isNational && e.homeTeam.flag) {
        ctx.font = `${imgSize - 2}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.homeTeam.flag, jbX + 8 + imgSize * 0.5, midY);
      }
      if (aImg) ctx.drawImage(aImg, jbX + jbW - imgSize - 8, midY - imgSize * 0.5, imgSize, imgSize);
      else if (e.awayTeam.isNational && e.awayTeam.flag) {
        ctx.font = `${imgSize - 2}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.awayTeam.flag, jbX + jbW - imgSize * 0.5 - 8, midY);
      }

      // Team color accents on jumbotron sides
      ctx.fillStyle = e.homeTeam.primary;
      ctx.fillRect(jbX + 2, jbY + 5, 3, jbH - 10);
      ctx.fillStyle = e.awayTeam.primary;
      ctx.fillRect(jbX + jbW - 5, jbY + 5, 3, jbH - 10);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = `900 ${isPortrait ? 10 : 12}px system-ui`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(e.homeTeam.abbr, jbX + (hImg ? imgSize + 13 : 12), midY);
      ctx.textAlign = 'right';
      ctx.fillText(e.awayTeam.abbr, jbX + jbW - (aImg ? imgSize + 13 : 12), midY);

      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${isPortrait ? 13 : 15}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(`${score.home} - ${score.away}`, w * 0.5, midY);

      // Mini penalty kick dots inside jumbotron footer
      const dotY = jbY + jbH - 7;
      const drawMiniDots = (kicks, startX, dir) => {
        const count = Math.max(5, kicks.length);
        for (let i = 0; i < Math.min(7, count); i++) {
          const dx = startX + dir * i * 7.5;
          ctx.fillStyle = i < kicks.length ? (kicks[i] ? '#22c55e' : '#ef4444') : 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.arc(dx, dotY, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawMiniDots(e.homeKicks, w * 0.5 - 18, -1);
      drawMiniDots(e.awayKicks, w * 0.5 + 18, 1);
    }
    ctx.restore();

    // 6. Two-Tier Stadium Stands
    ctx.fillStyle = '#091122';
    ctx.fillRect(0, standTop, w, horizonY - standTop);

    const tiers = 6;
    const tierH = (horizonY - standTop - 16) / tiers;
    for (let r = 0; r < tiers; r++) {
      const ry = standTop + 3 + r * tierH;
      ctx.fillStyle = r % 2 === 0 ? '#111d36' : '#0b1427';
      ctx.fillRect(0, ry, w, tierH - 1);
    }

    // Vertical stadium aisle staircases
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let a = 1; a <= 5; a++) {
      ctx.fillRect((w / 6) * a - 3, standTop + 2, 6, horizonY - standTop - 18);
    }

    // Balcony divider + club-colored ultras banners
    const midTierY = standTop + tierH * 3;
    ctx.fillStyle = '#040812';
    ctx.fillRect(0, midTierY - 3, w, 6.5);
    if (e.homeTeam && e.awayTeam) {
      ctx.fillStyle = e.homeTeam.primary;
      ctx.fillRect(w * 0.04, midTierY - 2, w * 0.39, 4.5);
      ctx.fillStyle = e.awayTeam.primary;
      ctx.fillRect(w * 0.57, midTierY - 2, w * 0.39, 4.5);
    }

    // Animated crowd OR Choreographed Club Mosaic (Mosaico Épico / Caldera Total)
    if (se.tifoMosaic && e.getUserTeam()) {
      this.drawStadiumMosaic(ctx, w, h, standTop, horizonY, now, isPortrait);
    }

    const crowdT = now * 6.5;
    const waveOn = e.waveActiveTimer > 0;
    for (let i = 0; i < e.crowdSeeds.length; i++) {
      const c = e.crowdSeeds[i];
      const cx = c.x * w;
      let waveBoost = 0;
      if (waveOn) {
        const dist = Math.min(Math.abs(c.x - e.wavePhase), 1 - Math.abs(c.x - e.wavePhase));
        if (dist < 0.14) {
          waveBoost = Math.cos((dist / 0.14) * Math.PI * 0.5) * 14.5;
        }
      }
      const jump = (e.crowdExcitement > 0
        ? Math.abs(Math.sin(crowdT * 2.5 + c.phase)) * 11.5 * e.crowdExcitement
        : Math.sin(crowdT * 0.45 + c.phase) * 1.1) + waveBoost;
      const cy = standTop + 8 + c.row * ((horizonY - standTop - 22) / 5) - jump;

      let col = c.color;
      if (waveBoost > 6 && e.getUserTeam()) {
        col = '#facc15';
      } else if (se.tifoMosaic && e.getUserTeam()) {
        const uTeam = e.getUserTeam();
        col = i % 2 === 0 ? uTeam.primary : (uTeam.secondary || '#facc15');
      } else if (c.clubTint === 1 && e.homeTeam) {
        col = c.x < 0.62 ? e.homeTeam.primary : e.awayTeam.primary;
      } else if (c.clubTint === 2 && e.homeTeam) {
        col = c.x < 0.62 ? e.homeTeam.secondary : e.awayTeam.secondary;
      }

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, isPortrait ? 2.2 : 2.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Raised club scarves wall + Smartphone lights sea
    if (se.scarfWall && e.homeTeam) {
      this.drawScarfWall(ctx, w, standTop, horizonY, now, isPortrait);
    }
    if (se.phoneLights) {
      this.drawPhoneLights(ctx, w, standTop, horizonY, now);
    }

    // Waving supporter flags in the stands (extra intensity during Tifo Mosaic)
    if (e.homeTeam && e.awayTeam) {
      const uTeam = e.getUserTeam();
      for (let i = 0; i < this.flags.length; i++) {
        const fl = this.flags[i];
        const fx = fl.x * w;
        const fy = standTop + (horizonY - standTop) * (se.tifoMosaic ? 0.56 : 0.45);
        const wave = Math.sin(now * (3.5 + e.crowdExcitement * 4.2) + fl.phase) * (se.tifoMosaic ? 8.5 : 6.5);
        const team = se.tifoMosaic && uTeam ? uTeam : (fl.side === 'home' ? e.homeTeam : e.awayTeam);
        ctx.strokeStyle = 'rgba(255,255,255,0.46)';
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(fx, fy + 10); ctx.lineTo(fx, fy - 8); ctx.stroke();
        ctx.fillStyle = (se.tifoMosaic && i % 2 === 1) ? (team.secondary || team.primary) : team.primary;
        ctx.beginPath();
        ctx.moveTo(fx, fy - 8);
        ctx.quadraticCurveTo(fx + 7.5, fy - 8 + wave * 0.5, fx + 15, fy - 4.5 + wave * 0.35);
        ctx.lineTo(fx + 15, fy + 2.5 + wave * 0.35);
        ctx.lineTo(fx, fy + 1.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Giant Unfurling Central Tifo Banner & Light Flares (Bengalas de luz)
    if (se.tifoMosaic && e.getUserTeam()) {
      this.drawGiantTifoBanner(ctx, w, standTop, horizonY, now, isPortrait);
    }
    if (se.flares && e.getUserTeam()) {
      this.drawStadiumFlares(ctx, w, standTop, horizonY, now, isPortrait);
    }
    if (e.tickerParticles && e.tickerParticles.length) {
      this.drawTickerTape(ctx);
    }
    if (e.pyroTimer > 0) {
      this.drawGoalPyro(ctx, w, horizonY, now, isPortrait);
    }

    // Camera flashes (more frequent on goals/saves)
    const flashThresh = e.crowdExcitement > 0.6 ? 0.9 : 0.96;
    for (let i = 0; i < this.flashes.length; i++) {
      const fl = this.flashes[i];
      const pulse = Math.sin(now * 3.4 + fl.phase);
      if (pulse > flashThresh) {
        const fx = fl.x * w;
        const fy = standTop + 10 + fl.row * (horizonY - standTop - 28);
        const a = Math.min(1, (pulse - flashThresh) / (1 - flashThresh));
        ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 4.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Atmospheric stadium mist above pitch
    const haze = ctx.createLinearGradient(0, horizonY - 28, 0, horizonY + 14);
    haze.addColorStop(0, 'rgba(148, 197, 255, 0)');
    haze.addColorStop(0.6, theme.id === 'ucl' ? 'rgba(59, 130, 246, 0.16)' : 'rgba(255, 255, 255, 0.09)');
    haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizonY - 28, w, 42);

    // 7. Pitchside Reactive LED Advertising Boards
    const boardH = isPortrait ? 16 : 20;
    const boardY = horizonY - boardH;
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, boardY, w, boardH + 2);

    const isGoalLed = e.goalCelebTimer > 0 && e.lastGoalTeam;
    const uTeam = e.getUserTeam();
    const isTifoLed = !isGoalLed && se.tifoMosaic && uTeam && Math.floor(now * 0.45) % 2 === 0;
    const isGkLed = !isGoalLed && !isTifoLed && se.gkTribute && uTeam && Math.floor(now * 0.5) % 2 === 0;
    const ledC0 = isGoalLed
      ? e.lastGoalTeam.primary
      : isTifoLed
        ? uTeam.primary
        : isGkLed
          ? '#0284c7'
          : theme.ledColors[0];
    const ledC1 = isGoalLed
      ? (e.lastGoalTeam.secondary || '#facc15')
      : isTifoLed
        ? (uTeam.secondary || '#facc15')
        : isGkLed
          ? '#0f172a'
          : theme.ledColors[1];

    const segs = 10;
    const segW = w / segs;
    const shift = (now * (isGoalLed ? 135 : isTifoLed ? 82 : 46)) % (segW * 2);
    for (let i = -2; i < segs + 2; i++) {
      const sx = i * segW - shift;
      ctx.fillStyle = ((i + 10) % 2 === 0) ? ledC0 : ledC1;
      ctx.fillRect(sx + 1, boardY + 2, segW - 2, boardH - 3);
    }

    // Subtle dark readability band behind LED text
    ctx.fillStyle = 'rgba(2, 6, 18, 0.44)';
    ctx.fillRect(0, boardY + 2, w, boardH - 3);

    ctx.fillStyle = isGoalLed || isTifoLed ? '#facc15' : theme.accent;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(0, boardY + 1, w, 1.8);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${isPortrait ? 8.8 : 10.5}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const stadiumLbl = e.homeTeam && e.homeTeam.stadium ? `  ·  ${e.homeTeam.stadium.toUpperCase()}` : '';
    const ledMsg = isGoalLed
      ? `★  ¡GOOOL!  ★  ${e.lastGoalTeam.name.toUpperCase()}  ★  ¡GOOOL!  ★`
      : isTifoLed
        ? `🔥  ${(se.bannerText || 'MOSAICO ÉPICO').toUpperCase()}  ·  ¡VAMOS ${uTeam.name.toUpperCase()}!  🔥`
        : isGkLed
          ? `🧤  OVACIÓN AL GUARDAMETA  ·  ${uTeam.name.toUpperCase()}  🧤`
          : theme.ledText + stadiumLbl;
    ctx.fillText(ledMsg, w * 0.5, boardY + boardH * 0.54);
  }

  /**
   * Mosaico coreografiado animado en toda la grada con los colores del club del usuario
   */
  drawStadiumMosaic(ctx, w, h, standTop, horizonY, now, isPortrait) {
    const e = this.e;
    const team = e.getUserTeam();
    if (!team) return;

    const reveal = Math.min(1, e.matchElapsed / 1.15);
    const cols = isPortrait ? 22 : 34;
    const rows = 5;
    const usableH = horizonY - standTop - 20;
    const cellW = w / cols;
    const cellH = usableH / rows;
    const primary = team.primary || '#ff4d1c';
    const secondary = team.secondary || '#ffffff';

    ctx.save();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Revelado desde el centro hacia los laterales como una coreografía real
        const distFromCenter = Math.abs((c + 0.5) / cols - 0.5) * 2;
        if (distFromCenter > reveal * 1.15) continue;

        const wave = Math.sin(now * 4.2 - c * 0.36 + r * 0.45);
        const liftY = wave * 2.6;
        const cx = c * cellW + 1.5;
        const cy = standTop + 4 + r * cellH + liftY;
        const cw = Math.max(3, cellW - 3);
        const ch = Math.max(3, cellH - 3.5);

        // Patrón del mosaico: franjas verticales alternas con rombo dorado en el centro
        const isCenterBand = Math.abs((c + 0.5) / cols - 0.5) < 0.16;
        let tileColor;
        if (isCenterBand && (r === 1 || r === 2 || r === 3)) {
          tileColor = (c + r) % 2 === 0 ? primary : '#facc15';
        } else {
          tileColor = Math.floor(c / 2) % 2 === 0 ? primary : secondary;
        }

        ctx.globalAlpha = (0.44 + 0.24 * (0.5 + 0.5 * wave)) * Math.min(1, (reveal * 1.15 - distFromCenter) * 4);
        ctx.fillStyle = tileColor;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cw, ch, 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Tifo gigante desplegable en el centro de la grada con el escudo oficial y lema del club
   */
  drawGiantTifoBanner(ctx, w, standTop, horizonY, now, isPortrait) {
    const e = this.e;
    const team = e.getUserTeam();
    if (!team) return;

    const standH = horizonY - standTop - 18;
    const unfurl = Math.min(1, Math.max(0, (e.matchElapsed - 0.15) / 1.1));
    const easeUnfurl = 1 - Math.pow(1 - unfurl, 3);
    if (easeUnfurl <= 0.02) return;

    const tifoW = Math.min(isPortrait ? w * 0.52 : w * 0.34, 300);
    const fullH = Math.max(38, standH * 0.84);
    const tifoH = fullH * easeUnfurl;
    const sway = Math.sin(now * 2.5) * 2.4;
    const tx = (w - tifoW) * 0.5 + sway;
    const ty = standTop + 3;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(tx, ty, tifoW, tifoH, 5);
    ctx.clip();

    // Base oscura + franjas diagonales animadas con los colores del club
    ctx.fillStyle = 'rgba(8, 11, 20, 0.9)';
    ctx.fillRect(tx, ty, tifoW, tifoH);

    ctx.fillStyle = team.primary;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + tifoW * 0.28, ty);
    ctx.lineTo(tx + tifoW * 0.14, ty + tifoH);
    ctx.lineTo(tx, ty + tifoH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tx + tifoW, ty);
    ctx.lineTo(tx + tifoW * 0.72, ty);
    ctx.lineTo(tx + tifoW * 0.86, ty + tifoH);
    ctx.lineTo(tx + tifoW, ty + tifoH);
    ctx.closePath();
    ctx.fill();

    // Franja secundaria fina
    ctx.fillStyle = team.secondary || '#facc15';
    ctx.globalAlpha = 0.85;
    ctx.fillRect(tx, ty + tifoH - 3.5, tifoW, 3.5);
    ctx.fillRect(tx, ty, tifoW, 2.5);
    ctx.globalAlpha = 1;

    // Escudo oficial del club en el centro del tifo + lema
    const crestImg = badgeService.getCanvasImage(team.id);
    const crestSize = Math.min(tifoH * 0.66, isPortrait ? 26 : 36);
    if (crestImg && easeUnfurl > 0.45) {
      ctx.drawImage(crestImg, tx + tifoW * 0.5 - crestSize * 0.5, ty + 4, crestSize, crestSize);
    }

    if (easeUnfurl > 0.65) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${isPortrait ? 8.5 : 10.5}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      ctx.fillText(`¡VAMOS ${team.name.toUpperCase()}!`, tx + tifoW * 0.5, ty + tifoH - 5.5);
      ctx.shadowBlur = 0;
    }

    // Ondulación sutil de tela al viento
    const clothSheen = ctx.createLinearGradient(tx, ty, tx + tifoW, ty);
    const wavePos = 0.5 + 0.32 * Math.sin(now * 2.2);
    clothSheen.addColorStop(0, 'rgba(0,0,0,0.22)');
    clothSheen.addColorStop(wavePos, 'rgba(255,255,255,0.14)');
    clothSheen.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = clothSheen;
    ctx.fillRect(tx, ty, tifoW, tifoH);
    ctx.restore();

    // Borde brillante del tifo
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tifoW, tifoH, 5);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Bengalas de luz animadas, columnas de humo y chispas ascendentes en la grada
   */
  drawStadiumFlares(ctx, w, standTop, horizonY, now, isPortrait) {
    const e = this.e;
    const team = e.getUserTeam();
    const flareY = horizonY - (isPortrait ? 20 : 25);
    const positions = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];

    ctx.save();
    for (let i = 0; i < positions.length; i++) {
      const fx = w * positions[i];
      const flicker = 0.75 + 0.25 * Math.sin(now * 16 + i * 2.7);
      const smokeDrift = Math.sin(now * 1.9 + i * 1.4) * 9;

      // Columna de humo luminoso subiendo desde la grada
      const smokeR = (isPortrait ? 22 : 30) * (0.9 + 0.14 * flicker);
      const smoke = ctx.createRadialGradient(fx + smokeDrift, flareY - 18, 2, fx + smokeDrift, flareY - 22, smokeR);
      smoke.addColorStop(0, i % 2 === 0 ? 'rgba(255, 106, 43, 0.26)' : 'rgba(250, 204, 21, 0.22)');
      smoke.addColorStop(0.55, 'rgba(255, 255, 255, 0.08)');
      smoke.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = smoke;
      ctx.beginPath();
      ctx.arc(fx + smokeDrift, flareY - 18, smokeR, 0, Math.PI * 2);
      ctx.fill();

      // Halo radial brillante de la bengala
      const haloR = (isPortrait ? 14 : 20) * flicker;
      const halo = ctx.createRadialGradient(fx, flareY, 1, fx, flareY, haloR);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.35, i % 2 === 0 ? 'rgba(255, 77, 28, 0.78)' : (team?.primary || '#facc15'));
      halo.addColorStop(1, 'rgba(255, 77, 28, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(fx, flareY, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Núcleo incandescente
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx, flareY, 2.6 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chispas ascendentes flotando sobre el estadio
    const embers = e.emberParticles || [];
    for (let i = 0; i < embers.length; i++) {
      const ep = embers[i];
      ctx.globalAlpha = Math.max(0, Math.min(0.95, ep.life / (ep.maxLife || 1.8)));
      ctx.fillStyle = ep.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Fuegos artificiales en el cielo nocturno detrás de la cubierta del estadio
   */
  drawSkyFireworks(ctx) {
    const fps = this.e.fireworkParticles || [];
    if (!fps.length) return;
    ctx.save();
    for (let i = 0; i < fps.length; i++) {
      const fp = fps[i];
      const alpha = Math.max(0, Math.min(1, fp.life / (fp.maxLife || 1.2)));
      // Halo ligero sin shadowBlur (10x más rápido en GPUs móviles)
      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = fp.color;
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, fp.size * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, fp.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Show de haces láser de colores cruzando el estadio desde el techo
   */
  drawLaserShow(ctx, w, roofY, horizonY, now, theme) {
    const uTeam = this.e.getUserTeam();
    const colors = [
      theme.accent || '#38bdf8',
      uTeam?.primary || '#ff4d1c',
      '#facc15',
      theme.accent2 || '#60a5fa'
    ];
    const origins = [w * 0.14, w * 0.36, w * 0.64, w * 0.86];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < origins.length; i++) {
      const ox = origins[i];
      const oy = roofY + 6;
      const sweep = Math.sin(now * (1.35 + i * 0.28) + i * 1.6) * w * 0.32;
      const tx = w * 0.5 + sweep;
      const ty = horizonY + 16;
      const grad = ctx.createLinearGradient(ox, oy, tx, ty);
      grad.addColorStop(0, colors[i % colors.length]);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ox - 2, oy);
      ctx.lineTo(ox + 2, oy);
      ctx.lineTo(tx + 24, ty);
      ctx.lineTo(tx - 24, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Dron / pancarta aérea luminosa cruzando la parte superior del estadio
   */
  drawSkyBanner(ctx, w, h, horizonY, now, isPortrait) {
    const e = this.e;
    const text = e.stadiumEffects?.skyBannerText || '★ STRIKE11 LIVE ★';
    const x = e.skyBannerPos * w;
    const y = Math.max(16, horizonY * 0.22) + Math.sin(now * 2.4) * 3.5;

    ctx.save();
    ctx.font = `800 ${isPortrait ? 8 : 9.5}px system-ui`;
    const tw = ctx.measureText(text).width;
    const bw = tw + 18;
    const bh = isPortrait ? 15 : 17;

    // Cable + pequeño dron con luz roja/verde parpadeante delante de la pancarta
    const droneX = x + bw + 14;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + bw, y + bh * 0.5);
    ctx.lineTo(droneX - 5, y + bh * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(droneX - 5, y + bh * 0.5 - 2, 10, 4);
    ctx.fillStyle = Math.sin(now * 14) > 0 ? '#ef4444' : '#22c55e';
    ctx.beginPath();
    ctx.arc(droneX, y + bh * 0.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Pancarta iluminada
    ctx.fillStyle = 'rgba(6, 10, 24, 0.84)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + bw * 0.5, y + bh * 0.54);
    ctx.restore();
  }

  /**
   * Marea de linternas de teléfonos móviles titilando en toda la grada
   */
  drawPhoneLights(ctx, w, standTop, horizonY, now) {
    const standH = horizonY - standTop - 18;
    ctx.save();
    for (let i = 0; i < this.phoneSeeds.length; i++) {
      const ph = this.phoneSeeds[i];
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(now * 2.8 + ph.phase));
      const px = ph.x * w;
      const py = standTop + 6 + ph.y * standH;
      const col = ph.warm ? `rgba(255, 248, 214, ${(twinkle * 0.85).toFixed(2)})` : `rgba(219, 234, 254, ${(twinkle * 0.85).toFixed(2)})`;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + twinkle * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Muro de bufandas ondeando sincronizadas en los laterales de la grada
   */
  drawScarfWall(ctx, w, standTop, horizonY, now, isPortrait) {
    const team = this.e.getUserTeam() || this.e.homeTeam;
    if (!team) return;
    const count = isPortrait ? 14 : 22;
    const baseY = standTop + (horizonY - standTop) * 0.30;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const frac = (i + 0.5) / count;
      const sx = frac * w;
      const sway = Math.sin(now * 4.2 + i * 0.55) * 4.5;
      const sw = isPortrait ? 14 : 18;
      const sh = 4.2;
      ctx.fillStyle = i % 2 === 0 ? team.primary : (team.secondary || '#facc15');
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.roundRect(sx - sw * 0.5, baseY + sway, sw, sh, 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? (team.secondary || '#ffffff') : team.primary;
      ctx.fillRect(sx - 2, baseY + sway, 4, sh);
    }
    ctx.restore();
  }

  /**
   * Lluvia de papelillos / serpentinas cayendo sobre la grada
   */
  drawTickerTape(ctx) {
    const tps = this.e.tickerParticles || [];
    ctx.save();
    for (let i = 0; i < tps.length; i++) {
      const tp = tps[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(0.92, tp.life / (tp.maxLife || 3.0)));
      ctx.translate(tp.x, tp.y);
      ctx.rotate(tp.rot);
      ctx.fillStyle = tp.color;
      ctx.fillRect(-tp.w * 0.5, -tp.h * 0.5, tp.w, tp.h);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Columnas de pirotecnia / fuego celebrando tras las vallas LED
   */
  drawGoalPyro(ctx, w, horizonY, now, isPortrait) {
    const e = this.e;
    const intensity = Math.min(1, e.pyroTimer / 1.4);
    const slots = [0.16, 0.30, 0.70, 0.84];
    const baseY = horizonY - (isPortrait ? 15 : 19);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < slots.length; i++) {
      const px = w * slots[i];
      const flick = 0.8 + 0.25 * Math.sin(now * 26 + i * 2.1);
      const jetH = (isPortrait ? 44 : 62) * intensity * flick;
      const jetW = (isPortrait ? 11 : 15) * flick;
      const g = ctx.createLinearGradient(px, baseY, px, baseY - jetH);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      g.addColorStop(0.32, 'rgba(250, 204, 21, 0.82)');
      g.addColorStop(0.7, 'rgba(255, 77, 28, 0.58)');
      g.addColorStop(1, 'rgba(255, 77, 28, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(px - jetW * 0.45, baseY);
      ctx.quadraticCurveTo(px - jetW * 0.7, baseY - jetH * 0.55, px, baseY - jetH);
      ctx.quadraticCurveTo(px + jetW * 0.7, baseY - jetH * 0.55, px + jetW * 0.45, baseY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawPitch(ctx, w, h, theme) {
    const e = this.e;
    const isPortrait = h > w * 0.92;
    const horizonY = h * (isPortrait ? 0.41 : 0.42);

    // Rich lush turf base gradient
    const grass = ctx.createLinearGradient(0, horizonY, 0, h);
    grass.addColorStop(0, '#0a331d');
    grass.addColorStop(0.24, '#124d29');
    grass.addColorStop(0.62, '#166534');
    grass.addColorStop(1, '#15803d');
    ctx.fillStyle = grass;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    const turfPattern = e.stadiumCustom?.turfPattern || 'stripes';

    if (turfPattern === 'circles') {
      // Anillos concéntricos centrados en el punto de penalti
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizonY, w, h - horizonY);
      ctx.clip();
      const spot = e.project(0, 0, 2.2);
      for (let i = 9; i >= 1; i--) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.068)' : 'rgba(0, 0, 0, 0.045)';
        ctx.beginPath();
        ctx.ellipse(spot.x, spot.y, i * (w * 0.095), i * (h * 0.036), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (turfPattern === 'checkers') {
      // Tablero ajedrezado Premier de alto contraste
      for (let z = 14.5; z >= -3.5; z -= 1.8) {
        const p1 = e.project(0, 0, z);
        const p2 = e.project(0, 0, z - 0.9);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(0, p1.y, w, Math.max(0, p2.y - p1.y));
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.085)';
      for (let x = -14; x <= 14; x += 4) {
        const a = e.project(x, 0, 14);
        const b = e.project(x + 2, 0, 14);
        const c = e.project(x + 2, 0, -4);
        const d = e.project(x, 0, -4);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Alternating mowed grass bands (horizontal)
      for (let z = 14.5; z >= -3.5; z -= 2.0) {
        const p1 = e.project(0, 0, z);
        const p2 = e.project(0, 0, z - 1.0);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.058)';
        ctx.fillRect(0, p1.y, w, Math.max(0, p2.y - p1.y));
      }

      // Perspective vertical mowing lanes (subtle)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.048)';
      for (let x = -12; x <= 12; x += 6) {
        const a = e.project(x, 0, 14);
        const b = e.project(x + 3, 0, 14);
        const c = e.project(x + 3, 0, -4);
        const d = e.project(x, 0, -4);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Floodlight spotlight sheen on penalty area
    const turfGlow = ctx.createRadialGradient(
      w * 0.5, horizonY + (h - horizonY) * 0.28, 14,
      w * 0.5, horizonY + (h - horizonY) * 0.44, w * 0.68
    );
    turfGlow.addColorStop(0, theme.id === 'ucl' ? 'rgba(96, 165, 250, 0.16)' : 'rgba(254, 249, 195, 0.14)');
    turfGlow.addColorStop(0.6, 'rgba(34, 197, 94, 0.04)');
    turfGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = turfGlow;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Organic grass blade grain texture (offscreen pre-rendered pattern, zero per-frame loop cost)
    if (this.turfPattern && !e.isLightGraphics?.()) {
      ctx.save();
      ctx.fillStyle = this.turfPattern;
      ctx.fillRect(0, horizonY, w, h - horizonY);
      ctx.restore();
    }

    // Broadcast pitchside cameras & photographers behind goal line wings
    if (!e.isLightGraphics?.()) {
      const camSpots = [-10.6, -7.8, 7.8, 10.6];
      ctx.save();
      for (let i = 0; i < camSpots.length; i++) {
        const cp = e.project(camSpots[i], 0, e.GOAL_Z + 1.6);
        const cs = Math.max(0.55, cp.scale * 0.011);
        ctx.fillStyle = 'rgba(2, 6, 18, 0.72)';
        ctx.beginPath();
        ctx.ellipse(cp.x, cp.y + 1, 8 * cs, 2.5 * cs, 0, 0, Math.PI * 2);
        ctx.fill();
        // Photographer vest + camera lens
        ctx.fillStyle = i % 2 === 0 ? '#1e293b' : '#334155';
        ctx.beginPath();
        ctx.roundRect(cp.x - 5.5 * cs, cp.y - 12 * cs, 11 * cs, 12 * cs, 3 * cs);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cp.x - 2.5 * cs, cp.y - 10 * cs, 5 * cs, 4 * cs);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cp.x, cp.y - 8 * cs, 1.3 * cs, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp Chalk Pitch Markings with soft glow (skip blur on low-power GPUs)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    if (!e.isLightGraphics?.()) {
      ctx.shadowColor = 'rgba(255, 255, 255, 0.28)';
      ctx.shadowBlur = 4;
    }
    ctx.lineWidth = 2.5;

    // Goal line
    const glL = e.project(-18, 0, e.GOAL_Z);
    const glR = e.project(18, 0, e.GOAL_Z);
    ctx.beginPath(); ctx.moveTo(glL.x, glL.y); ctx.lineTo(glR.x, glR.y); ctx.stroke();

    // 6-yard goal area box
    const smL1 = e.project(-9.16, 0, e.GOAL_Z);
    const smL2 = e.project(-9.16, 0, e.GOAL_Z - 5.5);
    const smR2 = e.project(9.16, 0, e.GOAL_Z - 5.5);
    const smR1 = e.project(9.16, 0, e.GOAL_Z);
    ctx.beginPath();
    ctx.moveTo(smL1.x, smL1.y); ctx.lineTo(smL2.x, smL2.y); ctx.lineTo(smR2.x, smR2.y); ctx.lineTo(smR1.x, smR1.y);
    ctx.stroke();

    // 18-yard penalty area sidelines
    const penL1 = e.project(-20.16, 0, e.GOAL_Z);
    const penL2 = e.project(-20.16, 0, -5.5);
    const penR1 = e.project(20.16, 0, e.GOAL_Z);
    const penR2 = e.project(20.16, 0, -5.5);
    ctx.beginPath();
    ctx.moveTo(penL1.x, penL1.y); ctx.lineTo(penL2.x, penL2.y);
    ctx.moveTo(penR1.x, penR1.y); ctx.lineTo(penR2.x, penR2.y);
    ctx.stroke();

    // 18-yard line & penalty arc (D) behind the penalty spot
    ctx.beginPath();
    ctx.moveTo(penL2.x, penL2.y);
    ctx.lineTo(penR2.x, penR2.y);
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const ang = -0.92 + (i / 18) * 1.84;
      const ax = Math.sin(ang) * 9.15;
      const az = -Math.cos(ang) * 9.15;
      if (az < -5.5) {
        const ap = e.project(ax, 0, az);
        if (i === 0) ctx.moveTo(ap.x, ap.y);
        else ctx.lineTo(ap.x, ap.y);
      }
    }
    ctx.stroke();
    ctx.restore();

    // Soft cast shadows from goalposts & crossbar on the turf (stadium floodlight angle)
    const hw = e.GOAL_W * 0.5;
    const shBL = e.project(-hw, 0, e.GOAL_Z);
    const shBR = e.project(hw, 0, e.GOAL_Z);
    const shTL = e.project(-hw - 0.55, 0, e.GOAL_Z - 1.55);
    const shTR = e.project(hw + 0.55, 0, e.GOAL_Z - 1.55);
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 12, 8, 0.24)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shBL.x, shBL.y); ctx.lineTo(shTL.x, shTL.y); ctx.lineTo(shTR.x, shTR.y); ctx.lineTo(shBR.x, shBR.y);
    ctx.stroke();
    ctx.restore();

    // Goalkeeper line wear strip
    const gkWear = e.project(0, 0, e.GOAL_Z - 0.35);
    ctx.fillStyle = 'rgba(92, 62, 28, 0.2)';
    ctx.beginPath();
    ctx.ellipse(gkWear.x, gkWear.y, 48, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Goalkeeper slide divot marks
    for (let i = 0; i < e.slideMarks.length; i++) {
      const sm = e.slideMarks[i];
      const sp = e.project(sm.x, 0, sm.z);
      ctx.fillStyle = `rgba(82, 54, 24, ${(sm.alpha * 0.48).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, 14, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Penalty Spot with realistic worn turf ring + cleat scuffs + crisp chalk mound
    const pen = e.project(0, 0, 0);
    const wearGrad = ctx.createRadialGradient(pen.x, pen.y, 4, pen.x, pen.y, 24);
    wearGrad.addColorStop(0, 'rgba(98, 66, 30, 0.38)');
    wearGrad.addColorStop(0.65, 'rgba(98, 66, 30, 0.16)');
    wearGrad.addColorStop(1, 'rgba(98, 66, 30, 0)');
    ctx.fillStyle = wearGrad;
    ctx.beginPath();
    ctx.ellipse(pen.x, pen.y, 24, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
    ctx.beginPath();
    ctx.ellipse(pen.x, pen.y, 8.4, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawGoal(ctx, theme) {
    const e = this.e;
    const hw = e.GOAL_W * 0.5;
    const gh = e.GOAL_H;
    const gz = e.GOAL_Z;
    const bz = gz + e.GOAL_DEPTH;
    const vib = e.postVib > 0 ? Math.sin(performance.now() * 0.085) * e.postVib * 2.9 : 0;

    const proj = (x, y, z) => {
      const p = e.project(x, y, z);
      return { x: p.x + vib, y: p.y };
    };

    const fBL = proj(-hw, 0, gz), fTL = proj(-hw, gh, gz), fTR = proj(hw, gh, gz), fBR = proj(hw, 0, gz);
    const bBL = proj(-hw, 0, bz), bTL = proj(-hw, gh * 0.94, bz), bTR = proj(hw, gh * 0.94, bz), bBR = proj(hw, 0, bz);

    // Goal interior ground shadow gradient
    const floorSh = ctx.createLinearGradient(0, fBL.y, 0, bBL.y);
    floorSh.addColorStop(0, 'rgba(2, 12, 18, 0.34)');
    floorSh.addColorStop(1, 'rgba(2, 8, 16, 0.56)');
    ctx.fillStyle = floorSh;
    ctx.beginPath();
    ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(bBL.x, bBL.y); ctx.lineTo(bBR.x, bBR.y); ctx.lineTo(fBR.x, fBR.y);
    ctx.closePath();
    ctx.fill();

    // 3D Spring-Mass Deformable Net (personalizable en Modo Carrera: blanca, club u oro)
    const netStyle = e.stadiumCustom?.netStyle || 'white';
    let netTint = theme.id === 'ucl' ? 'rgba(219, 234, 254, 0.56)' : 'rgba(241, 248, 255, 0.52)';
    let stanchionColor = theme.accent;
    if (netStyle === 'gold') {
      netTint = 'rgba(250, 204, 21, 0.72)';
      stanchionColor = '#facc15';
    } else if (netStyle === 'club' && e.homeTeam?.primary) {
      netTint = `${e.homeTeam.primary}aa`;
      stanchionColor = e.homeTeam.primary;
    }
    e.net.draw(ctx, (x, y, z) => proj(x, y, z), netTint);

    // Rear stanchions + base rail accented by competition or club/gold stadium
    ctx.strokeStyle = stanchionColor;
    ctx.globalAlpha = 0.68;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(fTL.x, fTL.y); ctx.lineTo(bTL.x, bTL.y); ctx.lineTo(bBL.x, bBL.y);
    ctx.moveTo(fTR.x, fTR.y); ctx.lineTo(bTR.x, bTR.y); ctx.lineTo(bBR.x, bBR.y);
    ctx.moveTo(bTL.x, bTL.y); ctx.lineTo(bTR.x, bTR.y);
    ctx.moveTo(bBL.x, bBL.y); ctx.lineTo(bBR.x, bBR.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Ground sockets at base of posts
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(fBL.x, fBL.y + 1.2, 8.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(fBR.x, fBR.y + 1.2, 8.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();

    // Metallic 3D Cylindrical Goalposts & Crossbar with multi-pass specular shading
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer ambient occlusion outline
    ctx.strokeStyle = 'rgba(6, 12, 26, 0.82)';
    ctx.lineWidth = 12.4;
    ctx.beginPath(); ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y); ctx.stroke();

    // Mid-tone brushed aluminum cylinder body
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 9.4;
    ctx.beginPath(); ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y); ctx.stroke();

    // Bright stadium-lit enamel coat
    ctx.strokeStyle = e.postVib > 0.2 ? '#fef08a' : '#f1f5f9';
    ctx.lineWidth = 6.2;
    ctx.beginPath(); ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y); ctx.stroke();

    // Crisp off-center specular tubular highlight
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(fBL.x - 1.2, fBL.y);
    ctx.lineTo(fTL.x - 1.2, fTL.y - 1.2);
    ctx.lineTo(fTR.x + 1.2, fTR.y - 1.2);
    ctx.lineTo(fBR.x - 1.2, fBR.y);
    ctx.stroke();

    // Net fastening clips along crossbar & inner posts
    if (!e.isLightGraphics?.()) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      for (let i = 1; i < 14; i++) {
        const u = i / 14;
        const cx = fTL.x + (fTR.x - fTL.x) * u;
        const cy = fTL.y + (fTR.y - fTL.y) * u + 3.2;
        ctx.fillRect(cx - 1.2, cy - 1, 2.4, 2.6);
      }
    }
  }

  drawLimb(ctx, x1, y1, mx, my, x2, y2, w1, w2, col1, col2) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = col1;
    ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx, my); ctx.stroke();
    ctx.strokeStyle = col2;
    ctx.lineWidth = w2;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();
  }

  drawKeeper(ctx) {
    const e = this.e;
    const def = e.getDefendingTeam();
    const gk = e.keeper;
    const base = e.project(gk.x, gk.y, gk.z);
    const sh = e.project(gk.x, 0, gk.z);
    const s = base.scale * 0.0121;

    const shW = (gk.diving ? 52 : 30) * s * Math.max(0.45, 1 - gk.y * 0.16);
    if (e.stadiumEffects?.gkTribute && !e.isUserShooting()) {
      ctx.save();
      const beam = ctx.createLinearGradient(sh.x, 0, sh.x, sh.y + 10);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
      beam.addColorStop(0.65, 'rgba(56, 189, 248, 0.16)');
      beam.addColorStop(1, 'rgba(250, 204, 21, 0.24)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sh.x - 14, 0);
      ctx.lineTo(sh.x + 14, 0);
      ctx.lineTo(sh.x + shW * 1.9, sh.y + 8);
      ctx.lineTo(sh.x - shW * 1.9, sh.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const aura = ctx.createRadialGradient(sh.x, sh.y, 4, sh.x, sh.y, shW * 1.85);
      aura.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
      aura.addColorStop(0.55, 'rgba(250, 204, 21, 0.24)');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, shW * 1.85, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft diffused contact shadow on turf
    const shGrad = ctx.createRadialGradient(sh.x, sh.y, 2, sh.x, sh.y, shW * 1.15);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.54)');
    shGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.26)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, shW * 1.15, 9.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    const readyBounce = !gk.diving ? Math.abs(Math.sin(performance.now() * 0.0085)) * 4.4 * s : 0;
    const pivotY = gk.sliding ? 26 * s : 64 * s;
    ctx.translate(base.x, base.y - pivotY + readyBounce);
    ctx.rotate(gk.angle);

    const ext = gk.diving ? gk.reachExt : 0;
    const kneeBend = !gk.diving ? 10 * s : 3 * s;

    this.drawLimb(ctx, -10 * s, 20 * s, -15.5 * s, 40 * s + kneeBend * 0.5, -13.5 * s - ext * 9 * s, 60 * s, 10.6 * s, 8.6 * s, '#111827', def.gk);
    this.drawLimb(ctx, 10 * s, 20 * s, 15.5 * s, 40 * s + kneeBend * 0.5, 13.5 * s + ext * 9 * s, 60 * s, 10.6 * s, 8.6 * s, '#111827', def.gk);

    // Sock top stripes
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(-18 * s, 44 * s + kneeBend * 0.4); ctx.lineTo(-12 * s, 44 * s + kneeBend * 0.4);
    ctx.moveTo(12 * s, 44 * s + kneeBend * 0.4); ctx.lineTo(18 * s, 44 * s + kneeBend * 0.4);
    ctx.stroke();

    // Sculpted pro cleats with metallic soleplate + accent stripe
    [[-13.5 * s - ext * 9 * s, -1], [13.5 * s + ext * 9 * s, 1]].forEach(([fx, dir]) => {
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.ellipse(fx + dir * 1.4 * s, 62 * s, 8.8 * s, 4.6 * s, dir * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.ellipse(fx + dir * 2.2 * s, 61.2 * s, 4.6 * s, 1.8 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(fx - 4 * s, 65 * s, 8 * s, 1.2 * s);
    });

    // Athletic shorts with side panel trim
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(-17.5 * s, 12 * s, 35 * s, 18.5 * s, 5.5 * s); ctx.fill();
    ctx.fillStyle = def.gk;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(-17.5 * s, 14 * s, 2.5 * s, 14 * s);
    ctx.fillRect(15 * s, 14 * s, 2.5 * s, 14 * s);
    ctx.globalAlpha = 1;

    // Sculpted athletic V-taper goalkeeper jersey + crest + 3D lighting
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-21.5 * s, -27 * s);
    ctx.quadraticCurveTo(0, -32 * s, 21.5 * s, -27 * s);
    ctx.lineTo(18.5 * s, 15 * s);
    ctx.quadraticCurveTo(0, 17 * s, -18.5 * s, 15 * s);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = def.gk;
    ctx.fillRect(-23 * s, -34 * s, 46 * s, 54 * s);
    // Subtle modern chevron chest graphic
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-23 * s, -12 * s); ctx.lineTo(0, -3 * s); ctx.lineTo(23 * s, -12 * s);
    ctx.lineTo(23 * s, -2 * s); ctx.lineTo(0, 7 * s); ctx.lineTo(-23 * s, -2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(-23 * s, -15 * s, 46 * s, 2.2 * s);

    // Club badge on keeper chest
    const defImg = badgeService.getCanvasImage(def.id);
    if (defImg) {
      ctx.drawImage(defImg, 4.5 * s, -24.5 * s, 10.5 * s, 10.5 * s);
    }
    // V-neck collar
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-7.5 * s, -30 * s); ctx.lineTo(0, -22 * s); ctx.lineTo(7.5 * s, -30 * s);
    ctx.closePath();
    ctx.fill();

    // 3D cylindrical fabric shading
    const gShade = ctx.createLinearGradient(-22 * s, 0, 22 * s, 0);
    gShade.addColorStop(0, 'rgba(0,0,0,0.34)');
    gShade.addColorStop(0.32, 'rgba(255,255,255,0.22)');
    gShade.addColorStop(0.68, 'rgba(255,255,255,0.04)');
    gShade.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = gShade;
    ctx.fillRect(-23 * s, -34 * s, 46 * s, 54 * s);
    ctx.restore();

    let lHandX = -35 * s, lHandY = -5 * s;
    let rHandX = 35 * s, rHandY = -5 * s;
    if (gk.diving) {
      lHandX = -15 * s; lHandY = (-60 - ext * 16) * s;
      rHandX = 15 * s; rHandY = (-60 - ext * 16) * s;
    } else if (gk.reaction > 0) {
      lHandX = -28 * s; lHandY = -56 * s;
      rHandX = 28 * s; rHandY = -56 * s;
    } else if (gk.reaction < 0) {
      lHandX = -22 * s; lHandY = 12 * s;
      rHandX = 22 * s; rHandY = 12 * s;
    }
    this.drawLimb(ctx, -18 * s, -21 * s, (lHandX - 18 * s) * 0.52, (lHandY - 12 * s) * 0.52, lHandX, lHandY, 9.0 * s, 7.6 * s, def.gk, def.gk);
    this.drawLimb(ctx, 18 * s, -21 * s, (rHandX + 18 * s) * 0.52, (rHandY - 12 * s) * 0.52, rHandX, rHandY, 9.0 * s, 7.6 * s, def.gk, def.gk);

    // Pro anatomical goalkeeper gloves with wrist strap, palm grip & thumb
    const isUserDef = !e.isUserShooting();
    const gloveSkin = isUserDef
      ? (GLOVE_SKINS.find(g => g.id === e.cosmetics?.gloves) || GLOVE_SKINS[0])
      : GLOVE_SKINS[0];
    [[lHandX, lHandY, -1], [rHandX, rHandY, 1]].forEach(([gx, gy, side]) => {
      // Wrist cuff
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.roundRect(gx - 5 * s, gy + 3.5 * s, 10 * s, 5.5 * s, 2 * s); ctx.fill();
      ctx.fillStyle = gloveSkin.accent;
      ctx.fillRect(gx - 4.2 * s, gy + 5.2 * s, 8.4 * s, 1.8 * s);
      // Thumb
      ctx.fillStyle = gloveSkin.primary;
      ctx.beginPath(); ctx.ellipse(gx - side * 7.2 * s, gy + 0.8 * s, 4.2 * s, 2.5 * s, side * 0.5, 0, Math.PI * 2); ctx.fill();
      // Main padded palm
      ctx.fillStyle = gloveSkin.primary;
      ctx.strokeStyle = gloveSkin.accent;
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(gx - 7.8 * s, gy - 9.2 * s, 15.6 * s, 14.5 * s, 6.2 * s); ctx.fill(); ctx.stroke();
      // Grip latex zone + finger dividers
      ctx.fillStyle = gloveSkin.palm;
      ctx.beginPath(); ctx.roundRect(gx - 4.8 * s, gy - 6.2 * s, 9.6 * s, 8.2 * s, 3.2 * s); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx - 2.4 * s, gy - 8.5 * s); ctx.lineTo(gx - 2.4 * s, gy - 3.5 * s);
      ctx.moveTo(gx + 2.4 * s, gy - 8.5 * s); ctx.lineTo(gx + 2.4 * s, gy - 3.5 * s);
      ctx.stroke();
    });

    // Neck + sculpted head + focused eyes/brows + styled hair
    ctx.fillStyle = '#cfa06b';
    ctx.fillRect(-4.2 * s, -34 * s, 8.4 * s, 7 * s);
    // Ears
    ctx.fillStyle = '#e4b37a';
    ctx.beginPath(); ctx.arc(-11.4 * s, -40.5 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(11.4 * s, -40.5 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
    // Face
    const headG = ctx.createRadialGradient(-3 * s, -43 * s, 2 * s, 0, -40.5 * s, 12.5 * s);
    headG.addColorStop(0, '#f7d3a3');
    headG.addColorStop(1, '#cf965c');
    ctx.fillStyle = headG;
    ctx.beginPath(); ctx.arc(0, -40.8 * s, 11.6 * s, 0, Math.PI * 2); ctx.fill();
    // Focused eyes & brows
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(-3.8 * s, -40.2 * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.8 * s, -40.2 * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(-6.2 * s, -43 * s); ctx.lineTo(-1.8 * s, -42.2 * s);
    ctx.moveTo(6.2 * s, -43 * s); ctx.lineTo(1.8 * s, -42.2 * s);
    ctx.stroke();
    // Hair with subtle stadium light sheen
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(0, -44.2 * s, 11.8 * s, Math.PI * 0.96, Math.PI * 2.04); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.ellipse(-3 * s, -50.5 * s, 4.5 * s, 1.8 * s, -0.25, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  drawKicker(ctx) {
    const e = this.e;
    const team = e.getKickingTeam();
    const k = e.kicker;
    const base = e.project(k.x, 0, k.z);
    const s = base.scale * 0.0121;
    const takerIdx = Math.floor(e.turnIndex / 2);
    const hairCol = HAIR_TONES[takerIdx % HAIR_TONES.length];
    const skinCol = SKIN_TONES[(takerIdx + (team.id.charCodeAt(0) % 4)) % SKIN_TONES.length];

    // Soft radial turf shadow
    const shGrad = ctx.createRadialGradient(base.x, base.y, 2, base.x, base.y, 32 * s);
    shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.54)');
    shGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.24)');
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 32 * s, 9.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    let jumpY = 0;
    if (k.reaction > 0) jumpY = Math.abs(Math.sin(performance.now() * 0.012)) * 20 * s;
    ctx.translate(base.x, base.y - 74 * s - jumpY);
    ctx.rotate(k.lean + (k.state === 'followthrough' ? Math.sin(k.kickT * Math.PI) * 0.25 * k.power : 0));

    const str = Math.sin(k.stride);
    const runAmp = k.state === 'runup' ? 1 : 0;

    let lKneeX = -11 * s, lKneeY = 42 * s, lFootX = -13 * s, lFootY = 70 * s;
    let rKneeX = 11 * s, rKneeY = 42 * s, rFootX = 13 * s, rFootY = 70 * s;

    if (k.state === 'runup') {
      lKneeY += -str * 8 * s * runAmp;
      lFootY += Math.min(0, -str * 18 * s * runAmp);
      rKneeY += str * 8 * s * runAmp;
      rFootY += Math.min(0, str * 18 * s * runAmp);
    } else if (k.state === 'followthrough') {
      const swing = Math.sin(Math.min(1, k.kickT) * Math.PI * 0.85);
      rKneeX = (10 - swing * 22) * s;
      rKneeY = (42 - swing * (12 + k.height * 14)) * s;
      rFootX = (12 - swing * 36) * s;
      rFootY = (68 - swing * (26 + k.power * 22)) * s;
    }

    this.drawLimb(ctx, -10.5 * s, 22 * s, lKneeX, lKneeY, lFootX, lFootY, 11.4 * s, 9.8 * s, skinCol, team.socks);
    this.drawLimb(ctx, 10.5 * s, 22 * s, rKneeX, rKneeY, rFootX, rFootY, 11.4 * s, 9.8 * s, skinCol, team.socks);

    // Double pro sock trim bands
    ctx.strokeStyle = team.secondary;
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(lKneeX - 4.2 * s, lKneeY + 4 * s); ctx.lineTo(lKneeX + 4.2 * s, lKneeY + 4 * s);
    ctx.moveTo(rKneeX - 4.2 * s, rKneeY + 4 * s); ctx.lineTo(rKneeX + 4.2 * s, rKneeY + 4 * s);
    ctx.stroke();

    // Sculpted pro boots with heel counter & soleplate
    [[lFootX, lFootY], [rFootX, rFootY]].forEach(([fx, fy]) => {
      ctx.fillStyle = '#090d16';
      ctx.beginPath(); ctx.ellipse(fx, fy + 2 * s, 9.0 * s, 4.9 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = team.secondary;
      ctx.beginPath(); ctx.ellipse(fx, fy + 1.2 * s, 4.8 * s, 2.0 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(fx - 4.5 * s, fy + 5.2 * s, 9 * s, 1.3 * s);
    });

    // Shorts with hem stripe & side contrast piping
    ctx.fillStyle = team.shorts;
    ctx.beginPath(); ctx.roundRect(-20 * s, 11 * s, 40 * s, 22 * s, 6 * s); ctx.fill();
    ctx.fillStyle = team.secondary;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(-20 * s, 29.5 * s, 40 * s, 2.2 * s);
    ctx.fillRect(-20 * s, 13 * s, 2.4 * s, 16 * s);
    ctx.fillRect(17.6 * s, 13 * s, 2.4 * s, 16 * s);
    ctx.globalAlpha = 1;

    let lElbX = -28 * s, lElbY = -6 * s, lHandX = -32 * s, lHandY = 10 * s;
    let rElbX = 28 * s, rElbY = -6 * s, rHandX = 32 * s, rHandY = 10 * s;
    if (k.state === 'runup') {
      lHandY += str * 14 * s;
      rHandY -= str * 14 * s;
    } else if (k.state === 'followthrough' && k.reaction === 0) {
      lElbX = -35 * s; lElbY = -18 * s; lHandX = -45 * s; lHandY = -28 * s;
      rElbX = 24 * s; rElbY = 4 * s; rHandX = 18 * s; rHandY = 16 * s;
    } else if (k.reaction > 0) {
      lElbX = -29 * s; lElbY = -37 * s; lHandX = -25 * s; lHandY = -60 * s;
      rElbX = 29 * s; rElbY = -37 * s; rHandX = 25 * s; rHandY = -60 * s;
    } else if (k.reaction < 0) {
      lElbX = -26 * s; lElbY = -34 * s; lHandX = -10 * s; lHandY = -48 * s;
      rElbX = 26 * s; rElbY = -34 * s; rHandX = 10 * s; rHandY = -48 * s;
    }
    const sleeveCol = team.pattern === 'sleeves' ? team.secondary : team.primary;
    this.drawLimb(ctx, -20 * s, -24 * s, lElbX, lElbY, lHandX, lHandY, 9.8 * s, 7.2 * s, sleeveCol, skinCol);
    this.drawLimb(ctx, 20 * s, -24 * s, rElbX, rElbY, rHandX, rHandY, 9.8 * s, 7.2 * s, sleeveCol, skinCol);

    // Athletic tapered rear jersey with kit patterns + 3D lighting + collar trim
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-23.5 * s, -31 * s);
    ctx.quadraticCurveTo(0, -37 * s, 23.5 * s, -31 * s);
    ctx.lineTo(19.5 * s, 14 * s);
    ctx.quadraticCurveTo(0, 16.5 * s, -19.5 * s, 14 * s);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = team.primary;
    ctx.fillRect(-25 * s, -38 * s, 50 * s, 56 * s);
    ctx.fillStyle = team.secondary;
    if (team.pattern === 'stripes') {
      ctx.fillRect(-15 * s, -38 * s, 7.2 * s, 56 * s);
      ctx.fillRect(-3.6 * s, -38 * s, 7.2 * s, 56 * s);
      ctx.fillRect(7.8 * s, -38 * s, 7.2 * s, 56 * s);
    } else if (team.pattern === 'hoops') {
      ctx.fillRect(-25 * s, -22 * s, 50 * s, 10 * s);
      ctx.fillRect(-25 * s, -4 * s, 50 * s, 10 * s);
    } else if (team.pattern === 'sash') {
      ctx.beginPath();
      ctx.moveTo(-24 * s, 10 * s); ctx.lineTo(12 * s, -38 * s);
      ctx.lineTo(24 * s, -38 * s); ctx.lineTo(-10 * s, 16 * s);
      ctx.closePath(); ctx.fill();
    } else if (team.pattern === 'halves') {
      ctx.fillRect(0, -38 * s, 25 * s, 28 * s);
      ctx.fillRect(-25 * s, -10 * s, 25 * s, 28 * s);
    }

    // Rear collar rib
    ctx.fillStyle = team.secondary;
    ctx.beginPath(); ctx.roundRect(-9 * s, -35.5 * s, 18 * s, 4.6 * s, 2 * s); ctx.fill();

    // 3D cylindrical muscle & floodlight shading
    const jerseyShade = ctx.createLinearGradient(-23.5 * s, 0, 23.5 * s, 0);
    jerseyShade.addColorStop(0, 'rgba(0,0,0,0.34)');
    jerseyShade.addColorStop(0.36, 'rgba(255,255,255,0.16)');
    jerseyShade.addColorStop(0.68, 'rgba(255,255,255,0.03)');
    jerseyShade.addColorStop(1, 'rgba(0,0,0,0.36)');
    ctx.fillStyle = jerseyShade;
    ctx.fillRect(-25 * s, -38 * s, 50 * s, 56 * s);
    ctx.restore();

    const shirtNums = ['9', '10', '7', '11', '8', '19', '6', '4'];
    const activeSpec = e.isUserShooting() ? e.getCurrentSpecialist() : null;
    const numTxt = activeSpec ? activeSpec.number : shirtNums[takerIdx % shirtNums.length];
    const lightPrimary = ['#ffffff', '#f8fafc', '#fef3c7', '#fef9c3', '#facc15', '#fde100', '#7dd3fc', '#fff200', '#fbee23'].includes((team.primary || '').toLowerCase());
    ctx.font = `900 ${Math.max(10, Math.round(16 * s))}px "Barlow Condensed", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1.5, 2.8 * s);
    ctx.strokeStyle = lightPrimary ? 'rgba(255,255,255,0.75)' : 'rgba(0,0,0,0.78)';
    ctx.strokeText(numTxt, 0, -9 * s);
    ctx.fillStyle = lightPrimary ? '#0f172a' : '#ffffff';
    ctx.fillText(numTxt, 0, -9 * s);

    // Neck, ears & styled head with stadium top highlight
    ctx.fillStyle = skinCol;
    ctx.fillRect(-4.4 * s, -38 * s, 8.8 * s, 6 * s);
    ctx.beginPath(); ctx.arc(-11.8 * s, -45.5 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(11.8 * s, -45.5 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -45.8 * s, 12.2 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hairCol;
    ctx.beginPath(); ctx.arc(0, -47.2 * s, 12.4 * s, 0.2, Math.PI * 2 - 0.2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath(); ctx.ellipse(-2.5 * s, -53.2 * s, 5.2 * s, 2.0 * s, -0.2, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  drawBall(ctx, theme) {
    const e = this.e;
    const b = e.ball;
    const p = e.project(b.x, b.y, b.z);
    const r = Math.max(4.5, e.BALL_R * p.scale);

    // Smooth aerodynamic ribbon trail (blazing gold for Sweet Spot, ice blue for Panenka)
    if (b.trail.length > 2 && !b.held) {
      const trailCol = b.isSweetSpot
        ? '250, 204, 21'
        : b.isPanenka
          ? '56, 189, 248'
          : theme.id === 'ucl'
            ? '96, 165, 250'
            : theme.id === 'uel'
              ? '251, 146, 60'
              : theme.id === 'uecl'
                ? '52, 211, 153'
                : '255, 255, 255';
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < b.trail.length; i++) {
        const p0 = e.project(b.trail[i - 1].x, b.trail[i - 1].y, b.trail[i - 1].z);
        const p1 = e.project(b.trail[i].x, b.trail[i].y, b.trail[i].z);
        const frac = i / b.trail.length;
        const wOuter = Math.max(2.2, (b.isSweetSpot ? 0.42 : 0.32) * p1.scale * frac);
        ctx.strokeStyle = `rgba(${trailCol}, ${(frac * frac * (b.isSweetSpot ? 0.56 : 0.34)).toFixed(2)})`;
        ctx.lineWidth = wOuter;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        if (b.isSweetSpot || b.isPanenka) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${(frac * frac * 0.42).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, wOuter * 0.36);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Soft radial grounded shadow (expands & fades smoothly with ball altitude)
    const sh = e.project(b.x, 0, b.z);
    const shS = Math.max(0.28, 1 - b.y * 0.22);
    const shRadX = r * (1.28 + b.y * 0.14) * shS;
    const shGrad = ctx.createRadialGradient(sh.x, sh.y, 1, sh.x, sh.y, Math.max(2, shRadX));
    shGrad.addColorStop(0, `rgba(0, 0, 0, ${(0.56 * shS).toFixed(2)})`);
    shGrad.addColorStop(0.65, `rgba(0, 0, 0, ${(0.24 * shS).toFixed(2)})`);
    shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, shRadX, r * 0.44 * shS, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D Lit Sphere (equipped custom ball skin OR high-visibility winter orange ball in snow!)
    const isSnowBall = e.atmosphere === 'snow';
    const ballSkin = e.cosmetics?.ball || 'official';
    const grad = ctx.createRadialGradient(p.x - r * 0.34, p.y - r * 0.38, r * 0.06, p.x, p.y, r * 1.05);
    if (isSnowBall) {
      grad.addColorStop(0, '#fef08a'); grad.addColorStop(0.55, '#f97316'); grad.addColorStop(1, '#7c2d12');
    } else if (ballSkin === 'gold') {
      grad.addColorStop(0, '#fefce8'); grad.addColorStop(0.5, '#facc15'); grad.addColorStop(1, '#713f12');
    } else if (ballSkin === 'ember') {
      grad.addColorStop(0, '#ffedd5'); grad.addColorStop(0.5, '#ea580c'); grad.addColorStop(1, '#18181b');
    } else if (ballSkin === 'neon') {
      grad.addColorStop(0, '#ecfeff'); grad.addColorStop(0.52, '#22d3ee'); grad.addColorStop(1, '#082f49');
    } else if (ballSkin === 'retro70') {
      grad.addColorStop(0, '#fef3c7'); grad.addColorStop(0.6, '#d6b384'); grad.addColorStop(1, '#451a03');
    } else {
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.58, '#e2e8f0'); grad.addColorStop(1, '#334155');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(p.x, p.y);
    ctx.rotate(b.rot);

    const panelColor = theme.ballTheme === 'ucl'
      ? '#1e40af'
      : theme.ballTheme === 'uel'
        ? '#ea580c'
        : theme.ballTheme === 'uecl'
          ? '#047857'
          : '#0f172a';

    const drawPoly = (cx, cy, rad, sides, isStar = false, rotOff = 0) => {
      ctx.beginPath();
      const total = isStar ? sides * 2 : sides;
      for (let i = 0; i < total; i++) {
        const ang = rotOff + (i * Math.PI * 2) / total - Math.PI * 0.5;
        const rr = isStar && i % 2 === 1 ? rad * 0.48 : rad;
        const vx = cx + Math.cos(ang) * rr;
        const vy = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
    };

    const isUCLBall = theme.ballTheme === 'ucl';
    // Panel seam lines connecting central pentagon to outer panels
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = Math.max(0.7, r * 0.055);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
      ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.stroke();
    }

    // 5 peripheral pentagons or UCL 5-point stars
    ctx.fillStyle = panelColor;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      drawPoly(Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, r * (isUCLBall ? 0.34 : 0.28), 5, isUCLBall, a);
      ctx.fill();
    }
    // Center pentagon / UCL star
    ctx.fillStyle = isUCLBall ? '#3b82f6' : panelColor;
    drawPoly(0, 0, r * (isUCLBall ? 0.32 : 0.26), 5, isUCLBall, 0);
    ctx.fill();

    // Subtle green turf bounce light on lower hemisphere when ball is close to grass
    if (b.y < 1.2) {
      ctx.rotate(-b.rot);
      const bounce = ctx.createRadialGradient(0, r * 0.88, r * 0.1, 0, r * 0.72, r * 0.85);
      bounce.addColorStop(0, `rgba(74, 222, 128, ${((1.2 - b.y) * 0.22).toFixed(2)})`);
      bounce.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = bounce;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.rotate(b.rot);
    }

    // Crisp stadium specular light glint (unrotated in world light space)
    ctx.rotate(-b.rot);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.31, -r * 0.34, r * 0.27, r * 0.14, -0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rim outline for ultra-crisp contrast against dark stands or bright floodlights
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.lineWidth = Math.max(0.8, r * 0.05);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawTargetHint(ctx) {
    const e = this.e;
    const t = e.cpuShotTarget;
    const hx = t.hintX ?? t.x;
    const hy = t.hintY ?? t.y;
    const p = e.project(hx, hy, e.GOAL_Z);
    const scale = e.profile?.hintScale ?? 1.0;
    const noise = e.profile?.hintNoise ?? 0.22;
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.026);
    const rad = (19 + pulse * 8.0) * scale;

    ctx.save();
    if (noise > 0.30) {
      const zoneRad = rad + noise * 28;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, zoneRad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.66 + pulse * 0.34).toFixed(2)})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = t.panenka ? 'rgba(56, 189, 248, 0.45)' : 'rgba(239, 68, 68, 0.44)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 9.5 * scale, 0, Math.PI * 2); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(p.x - rad - 7, p.y); ctx.lineTo(p.x + rad + 7, p.y);
    ctx.moveTo(p.x, p.y - rad - 7); ctx.lineTo(p.x, p.y + rad + 7);
    ctx.stroke();
    ctx.restore();
  }

  drawTapFeedback(ctx) {
    const e = this.e;
    const p = e.project(e.tapMarker.x, e.tapMarker.y, e.GOAL_Z);
    const alpha = e.tapMarker.timer / 0.45;
    const rad = 16 + (1 - alpha) * 30;
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  drawGloveReticle(ctx) {
    const e = this.e;
    const p = e.project(e.pointerX, e.pointerY, e.GOAL_Z);
    ctx.save();
    ctx.translate(p.x, p.y);
    [-13, 13].forEach(ox => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(ox - 9, -12, 18, 22, 7); ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  }

  drawShootMeters(ctx, w, h, theme) {
    const e = this.e;
    const prof = e.profile;
    const sMin = prof?.sweetMin ?? 0.6;
    const sMax = prof?.sweetMax ?? 0.84;

    const panelW = Math.min(450, w - 16);
    const panelX = (w - panelW) * 0.5;
    const isNarrow = w < 460;
    const panelY = h - (isNarrow ? 76 : 82);

    ctx.save();
    // Píldora del especialista encima del panel de disparo (sin solaparse jamás en móvil)
    const spec = e.getCurrentSpecialist();
    if (spec) {
      const starTag = spec.isStar ? '⭐ ' : '';
      const formTag = spec.form?.id === 'hot' ? ' 🔥' : spec.form?.id === 'cold' ? ' 🧊' : '';
      const spTxt = `${starTag}#${spec.number} ${spec.name} · ${spec.trait.icon} ${spec.trait.label}${formTag}`;
      ctx.font = `800 ${isNarrow ? 9.5 : 10.5}px system-ui`;
      const spW = Math.min(panelW, ctx.measureText(spTxt).width + 20);
      const spX = (w - spW) * 0.5;
      const spY = panelY - 24;
      ctx.fillStyle = 'rgba(5, 10, 24, 0.88)';
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(spX, spY, spW, 20, 99);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spTxt, w * 0.5, spY + 10.5);
    }

    ctx.fillStyle = 'rgba(5, 10, 24, 0.92)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, isNarrow ? 66 : 70, 15);
    ctx.fill();
    ctx.stroke();

    const barX = panelX + 14;
    const barW = panelW - 28;
    const barY = panelY + (isNarrow ? 34 : 37);
    const barH = isNarrow ? 18 : 19;

    ctx.font = `800 ${isNarrow ? 10.2 : 11.5}px system-ui`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    const cb = Boolean(e.settings?.colorblindMode);
    const colGood = cb ? '#0072B2' : '#22c55e';
    const colBad = cb ? '#D55E00' : '#ef4444';
    const colMid = cb ? '#F0E442' : '#38bdf8';

    // Step dots top-right of meter card
    for (let st = 0; st < 3; st++) {
      ctx.fillStyle = st < e.shootStep ? colGood : st === e.shootStep ? '#facc15' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(panelX + panelW - 40 + st * 12, panelY + 16, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const stylePrefix = e.shotStyle === 'panenka'
      ? '🎩 '
      : e.shotStyle === 'paradinha'
        ? '🕺 '
        : '';

    if (e.shootStep === 0) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(isNarrow ? `${stylePrefix}1/3 · DIRECCIÓN` : `${stylePrefix}1/3 · DIRECCIÓN (Izq — Centro — Der)`, barX, panelY + 21);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, colBad);
      g.addColorStop(0.14, colGood);
      g.addColorStop(0.5, colMid);
      g.addColorStop(0.86, colGood);
      g.addColorStop(1, colBad);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9.5); ctx.fill();

      const aimX = (e.meterPos - 0.5) * 2 * (e.GOAL_W * 0.5 + 0.5);
      const gpTop = e.project(aimX, e.GOAL_H + 0.15, e.GOAL_Z);
      const gpBot = e.project(aimX, 0.08, e.GOAL_Z);
      ctx.strokeStyle = cb ? 'rgba(86, 180, 233, 0.96)' : 'rgba(34, 197, 94, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(gpTop.x, gpTop.y); ctx.lineTo(gpBot.x, gpBot.y); ctx.stroke();
      ctx.setLineDash([]);
    } else if (e.shootStep === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('2/3 · ALTURA (Raso — Escuadra — Alto)', barX, panelY + 22);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, colMid);
      g.addColorStop(0.56, colGood);
      g.addColorStop(0.82, '#f59e0b');
      g.addColorStop(1, colBad);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9.5); ctx.fill();

      const aimX = e.chosenAimX * (e.GOAL_W * 0.5 + 0.5);
      const aimY = 0.24 + e.meterPos * (e.GOAL_H + 0.34);
      const gp = e.project(aimX, aimY, e.GOAL_Z);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(gp.x, gp.y, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gp.x - 19, gp.y); ctx.lineTo(gp.x + 19, gp.y);
      ctx.moveTo(gp.x, gp.y - 19); ctx.lineTo(gp.x, gp.y + 19);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(cb ? '3/3 · POTENCIA (Zona Azul = Tiro Perfecto ⚡)' : '3/3 · POTENCIA (Zona Verde = Tiro Perfecto ⚡)', barX, panelY + 22);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#64748b');
      g.addColorStop(Math.max(0.05, sMin - 0.14), '#facc15');
      g.addColorStop(sMin, colGood);
      g.addColorStop(sMax, colGood);
      g.addColorStop(Math.min(0.98, sMax + 0.03), colBad);
      g.addColorStop(1, cb ? '#7c2d12' : '#991b1b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9.5); ctx.fill();

      // Highlight brackets around the adaptive Sweet Spot zone
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(barX + sMin * barW, barY - 1, (sMax - sMin) * barW, barH + 2, 4);
      ctx.stroke();

      const aimX = e.chosenAimX * (e.GOAL_W * 0.5 + 0.5);
      const aimY = 0.24 + e.chosenAimY * (e.GOAL_H + 0.34);
      const gp = e.project(aimX, aimY, e.GOAL_Z);
      ctx.strokeStyle = theme.accent2 || '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(gp.x, gp.y, 12, 0, Math.PI * 2); ctx.stroke();
    }

    const cx = barX + e.meterPos * barW;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(cx - 5.5, barY - 4.5, 11, barH + 9, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx) {
    const pts = this.e.particles;
    if (!pts.length) return;
    ctx.save();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      ctx.globalAlpha = p.life > 1 ? 1 : p.life < 0 ? 0 : p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.72);
    }
    ctx.restore();
  }

  drawImpactFlash(ctx, w, h) {
    if (this.e.impactFlash <= 0) return;
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${(this.e.impactFlash * 0.26).toFixed(2)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  drawBroadcastTag(ctx, w, h, theme) {
    if (!this.e.matchLabel) return;
    ctx.save();
    const isNarrow = w < 480;
    const padX = isNarrow ? 7 : 10;
    ctx.font = `800 ${isNarrow ? 8.8 : 10}px system-ui`;
    let txt = this.e.matchLabel.toUpperCase();
    const maxTxtW = isNarrow ? w * 0.35 : w * 0.44;
    while (txt.length > 8 && ctx.measureText(txt).width > maxTxtW) {
      txt = txt.slice(0, -3) + '…';
    }
    const tw = ctx.measureText(txt).width;
    const bx = 8;
    const by = 8;
    const bh = isNarrow ? 20 : 23;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.82)';
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + padX * 2 + 10, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(bx + 9, by + bh * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + 17, by + bh * 0.52);
    ctx.restore();
  }

  drawWeatherChip(ctx, w, h) {
    const e = this.e;
    const parts = [];
    if (e.windSpeed && Math.abs(e.windSpeed) >= 5) {
      const dir = e.windSpeed > 0 ? '→' : '←';
      parts.push(`💨 ${Math.abs(e.windSpeed)} km/h ${dir}`);
    }
    if (e.atmosphere === 'drizzle') parts.push('🌧️ Mojado');
    else if (e.atmosphere === 'snow') parts.push('❄️ Nieve');
    if (!parts.length) return;

    const txt = parts.join(' · ');
    ctx.save();
    ctx.font = '800 9.5px system-ui';
    const tw = ctx.measureText(txt).width;
    const bx = 10;
    const by = 37;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.78)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + 16, 20, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + 8, by + 10.5);
    ctx.restore();
  }

  drawCommentaryBar(ctx, w, h) {
    const c = this.e.commentary;
    if (!c || c.timer <= 0 || !c.text) return;
    ctx.save();
    const alpha = Math.min(1, c.timer * 1.8);
    ctx.globalAlpha = alpha;
    const isPortrait = h > w * 0.92;
    ctx.font = `700 ${isPortrait ? 9.5 : 11}px system-ui`;
    const maxW = w - 24;
    let txt = c.text;
    while (txt.length > 18 && ctx.measureText(txt).width > maxW - 22) {
      txt = txt.slice(0, -4) + '…';
    }
    const bw = Math.min(maxW, ctx.measureText(txt).width + 24);
    const bx = (w - bw) * 0.5;
    // Colocar limpiamente encima del panel de disparo + píldora de especialista si está activo
    const by = this.e.phase === 'user_shoot_aim' ? (w < 460 ? h - 126 : h - 134) : h - 32;

    ctx.fillStyle = 'rgba(6, 10, 22, 0.84)';
    ctx.strokeStyle = 'rgba(255, 77, 28, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 22, 99);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, w * 0.5, by + 11.5);
    ctx.restore();
  }

  drawReplayOverlay(ctx, w, h) {
    ctx.save();
    // Marco cinematográfico broadcast en cámara lenta
    ctx.strokeStyle = 'rgba(255, 77, 28, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.01);
    const label = '📹 REPETICIÓN · CÁMARA LENTA';
    ctx.font = '900 11px system-ui';
    const tw = ctx.measureText(label).width;
    const bw = tw + 26;
    const bx = (w - bw) * 0.5;
    const by = 48;
    ctx.fillStyle = 'rgba(8, 10, 20, 0.9)';
    ctx.strokeStyle = `rgba(255, 77, 28, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 24, 99);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w * 0.5, by + 12.5);
    ctx.restore();
  }

  drawTelemetryChip(ctx, w, h) {
    const tel = this.e.telemetry;
    if (!tel || tel.timer <= 0) return;
    ctx.save();
    const isNarrow = w < 480;
    const alpha = Math.min(1, tel.timer * 2.4);
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${isNarrow ? 9 : 10.5}px system-ui`;
    let txt = tel.text;
    const maxW = isNarrow ? w * 0.38 : w * 0.46;
    while (txt.length > 8 && ctx.measureText(txt).width > maxW - 18) {
      txt = txt.slice(0, -3) + '…';
    }
    const tw = ctx.measureText(txt).width;
    const bw = tw + (isNarrow ? 14 : 20);
    const bh = isNarrow ? 21 : 24;
    const bx = w - bw - 8;
    const by = 8;
    ctx.fillStyle = 'rgba(5, 10, 24, 0.88)';
    ctx.strokeStyle = tel.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + bw * 0.5, by + bh * 0.52);
    ctx.restore();
  }

  drawMatchPointPill(ctx, w, h) {
    const mp = this.e.matchPointInfo;
    if (!mp || this.e.banner.timer > 0) return;
    ctx.save();
    const pulse = mp.urgent ? 0.78 + 0.22 * Math.sin(performance.now() * 0.011) : 0.92;
    ctx.globalAlpha = pulse;
    ctx.font = '900 10.5px system-ui';
    const tw = ctx.measureText(mp.label).width;
    const bw = Math.min(w - 20, tw + 22);
    const bx = (w - bw) * 0.5;
    const by = Math.max((this._lastJbBottom || 52) + 5, h > w * 0.92 ? 68 : 54);
    ctx.fillStyle = 'rgba(5, 10, 24, 0.88)';
    ctx.strokeStyle = mp.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 22, 99);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mp.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mp.label, w * 0.5, by + 11.5);
    ctx.restore();
  }

  drawBanner(ctx, w, h) {
    const e = this.e;
    if (e.banner.timer <= 0) return;
    ctx.save();
    const alpha = Math.min(1, e.banner.timer * 2.2);
    const pop = Math.min(1, (1.45 - e.banner.timer) * 6);
    const scale = 0.84 + 0.16 * Math.sin(pop * Math.PI * 0.5);
    ctx.globalAlpha = alpha;
    ctx.translate(w * 0.5, h * 0.28);
    ctx.scale(scale, scale);

    ctx.font = `900 ${Math.round(Math.min(58, w * 0.1))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7.5;
    ctx.strokeStyle = 'rgba(4, 9, 20, 0.88)';
    ctx.strokeText(e.banner.text, 0, 0);
    ctx.fillStyle = e.banner.color;
    ctx.fillText(e.banner.text, 0, 0);

    if (e.banner.sub) {
      ctx.font = `800 ${Math.round(Math.min(15.5, w * 0.035))}px system-ui`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(4, 9, 20, 0.85)';
      ctx.strokeText(e.banner.sub, 0, 36);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(e.banner.sub, 0, 36);
    }
    ctx.restore();
  }

  drawBottleNote(ctx, w, h) {
    const txt = this.e.cpuBottleNote;
    if (!txt) return;
    ctx.save();
    const isNarrow = w < 480;
    ctx.font = `800 ${isNarrow ? 9.5 : 11}px system-ui`;
    const bw = Math.min(w - 22, ctx.measureText(txt).width + 24);
    const bx = (w - bw) * 0.5;
    const by = h - 56;
    ctx.fillStyle = 'rgba(8, 15, 32, 0.88)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 24, 99);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, w * 0.5, by + 12.5);
    ctx.restore();
  }

  drawTrophyCeremony(ctx, w, h) {
    const tc = this.e.trophyCeremony;
    if (!tc) return;
    const t = this.e.matchElapsed;
    const team = tc.team;

    ctx.save();
    // Foco dorado cenital desde el estadio
    const beam = ctx.createRadialGradient(w * 0.5, h * 0.44, 14, w * 0.5, h * 0.44, Math.min(w, h) * 0.52);
    beam.addColorStop(0, 'rgba(250, 204, 21, 0.36)');
    beam.addColorStop(0.55, `${team?.primary || '#ff4d1c'}24`);
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);

    // Si ya se abrió el escenario interactivo 2D encima, el estadio queda limpio lanzando fuegos y focos detrás
    if (tc.keepAlive && tc.readyFired) {
      ctx.restore();
      return;
    }

    const prog = Math.min(1, (tc.maxTimer - tc.timer) / 0.65);
    const scale = 0.65 + 0.35 * Math.sin(prog * Math.PI * 0.5);

    // Rayos giratorios dorados detrás del trofeo
    ctx.save();
    ctx.translate(w * 0.5, h * 0.45);
    ctx.rotate(t * 0.75);
    for (let i = 0; i < 12; i++) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.09)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-16, -Math.min(w, h) * 0.38);
      ctx.lineTo(16, -Math.min(w, h) * 0.38);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Dibujo 2D real del trofeo flotando en el estadio
    const trophyEntry = getTrophyBitmap(tc.trophyKey || tc.title, team);
    const trophyH = Math.min(200, Math.min(w, h) * 0.44) * scale;
    const trophyW = trophyH * (240 / 260);
    if (trophyEntry?.loaded) {
      ctx.drawImage(
        trophyEntry.img,
        w * 0.5 - trophyW * 0.5,
        h * 0.45 - trophyH * 0.5 + Math.sin(t * 4.2) * 5,
        trophyW,
        trophyH
      );
    }

    // Titular ¡CAMPEONES!
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(Math.min(50, w * 0.088))}px "Barlow Condensed", system-ui`;
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 9, 20, 0.9)';
    ctx.strokeText('¡CAMPEONES!', w * 0.5, h * 0.19);
    ctx.fillStyle = '#facc15';
    ctx.fillText('¡CAMPEONES!', w * 0.5, h * 0.19);

    ctx.font = `800 ${Math.round(Math.min(20, w * 0.042))}px "Space Grotesk", system-ui`;
    ctx.lineWidth = 4;
    ctx.strokeText(`${(team?.name || '').toUpperCase()} · ${tc.title}`, w * 0.5, h * 0.72);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${(team?.name || '').toUpperCase()} · ${tc.title}`, w * 0.5, h * 0.72);
    ctx.restore();
  }
}
