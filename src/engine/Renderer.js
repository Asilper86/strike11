import { LEAGUES, EUROPEAN_COMPETITIONS } from '../data/index.js';

/**
 * Renderizador gráfico profesional 2.5D/3D para Penalty Fever Pro
 * Soporta ambientación dinámica por competición (UCL, UEL, UECL y las 5 Grandes Ligas)
 */
export class MatchRenderer {
  constructor(engine) {
    this.e = engine;
    this.stars = Array.from({ length: 58 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.36,
      r: 0.7 + Math.random() * 1.4,
      tw: Math.random() * Math.PI * 2
    }));
    this.flashes = Array.from({ length: 18 }, () => ({
      x: 0.05 + Math.random() * 0.9,
      row: Math.random(),
      phase: Math.random() * 10
    }));
  }

  getTheme() {
    const compId = this.e.competitionTheme || 'laliga';
    if (EUROPEAN_COMPETITIONS[compId]) {
      return { isEuro: true, ...EUROPEAN_COMPETITIONS[compId] };
    }
    const lg = LEAGUES[compId] || LEAGUES.laliga;
    return {
      isEuro: false,
      id: lg.id,
      name: lg.name,
      accent: lg.accent,
      accent2: lg.accent2,
      skyTop: '#040814',
      skyMid: '#0d1b38',
      skyLow: '#1b315c',
      floodlight: 'rgba(255, 250, 226, 0.5)',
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

    // Depth-sorted entities (Ball, Keeper, Kicker)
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

    // Overlays & Aiming Aids
    if (e.hintVisible && !e.isUserShooting()) this.drawTargetHint(ctx);
    if (e.tapMarker.timer > 0) this.drawTapFeedback(ctx);
    if (
      !e.isUserShooting() &&
      e.hasHoverPointer &&
      (e.phase === 'cpu_prepare' || e.phase === 'cpu_runup')
    ) {
      this.drawGloveReticle(ctx);
    }
    if (e.phase === 'user_shoot_aim') this.drawShootMeters(ctx, w, h, theme);

    this.drawParticles(ctx);
    this.drawImpactFlash(ctx, w, h);
    this.drawBroadcastTag(ctx, w, h, theme);
    this.drawBanner(ctx, w, h);

    // Cinematic subtle vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.38, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,6,18,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  drawStadium(ctx, w, h, theme) {
    const e = this.e;
    const isPortrait = h > w * 0.92;
    const horizonY = h * (isPortrait ? 0.41 : 0.42);
    const now = performance.now() * 0.001;

    // 1. Night Sky Gradient
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyMid);
    sky.addColorStop(1, theme.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 8);

    // 2. Twinkling stars (more vivid in UCL / night matches)
    const starAlphaBase = theme.id === 'ucl' ? 0.85 : 0.45;
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const alpha = starAlphaBase * (0.4 + 0.6 * Math.sin(now * 2.1 + st.tw));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Stadium Roof Silhouette & Trusses
    const standTop = horizonY - h * (isPortrait ? 0.21 : 0.24);
    const roofY = standTop - h * 0.055;
    ctx.fillStyle = '#070d1d';
    ctx.beginPath();
    ctx.moveTo(0, roofY + 12);
    ctx.quadraticCurveTo(w * 0.5, roofY - 14, w, roofY + 12);
    ctx.lineTo(w, standTop + 2);
    ctx.lineTo(0, standTop + 2);
    ctx.closePath();
    ctx.fill();

    // Accent strip along stadium roof fascia
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, standTop + 1);
    ctx.lineTo(w, standTop + 1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 4. Volumetric Floodlight Towers & Cones
    const lightPositions = [w * 0.14, w * 0.36, w * 0.64, w * 0.86];
    lightPositions.forEach((lx, idx) => {
      const ly = roofY + (idx === 0 || idx === 3 ? 6 : -3);
      // Volumetric cone
      const cone = ctx.createRadialGradient(lx, ly, 4, lx, ly + h * 0.15, w * 0.28);
      cone.addColorStop(0, theme.floodlight);
      cone.addColorStop(0.35, 'rgba(186, 224, 255, 0.08)');
      cone.addColorStop(1, 'rgba(186, 224, 255, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, w, horizonY + 55);

      // Lamp bank housing
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.roundRect(lx - 18, ly - 5, 36, 9, 3);
      ctx.fill();
    });

    // 5. Multi-Tier Stadium Stands
    ctx.fillStyle = '#0a1224';
    ctx.fillRect(0, standTop, w, horizonY - standTop);

    const tiers = 6;
    const tierH = (horizonY - standTop - 16) / tiers;
    for (let r = 0; r < tiers; r++) {
      const ry = standTop + 3 + r * tierH;
      ctx.fillStyle = r % 2 === 0 ? '#111d36' : '#0c1528';
      ctx.fillRect(0, ry, w, tierH - 1);
    }

    // Club-colored ultras banners on mid-tier balcony
    const midTierY = standTop + tierH * 3;
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, midTierY - 2, w, 5);
    if (e.homeTeam && e.awayTeam) {
      ctx.fillStyle = e.homeTeam.primary;
      ctx.fillRect(w * 0.05, midTierY - 2, w * 0.36, 4);
      ctx.fillStyle = e.awayTeam.primary;
      ctx.fillRect(w * 0.59, midTierY - 2, w * 0.36, 4);
    }

    // 6. Animated Crowd with Home/Away color bias + Celebration Jumps
    const crowdT = now * 6.5;
    for (let i = 0; i < e.crowdSeeds.length; i++) {
      const c = e.crowdSeeds[i];
      const cx = c.x * w;
      const jump = e.crowdExcitement > 0
        ? Math.abs(Math.sin(crowdT * 2.4 + c.phase)) * 10 * e.crowdExcitement
        : Math.sin(crowdT * 0.45 + c.phase) * 1.1;
      const cy = standTop + 8 + c.row * ((horizonY - standTop - 22) / 5) - jump;

      // Color crowd partially with home/away club colors
      let col = c.color;
      if (c.clubTint === 1 && e.homeTeam) col = c.x < 0.65 ? e.homeTeam.primary : e.awayTeam.primary;
      else if (c.clubTint === 2 && e.homeTeam) col = c.x < 0.65 ? e.homeTeam.secondary : e.awayTeam.secondary;

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, isPortrait ? 2.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Camera flashes in the stands
    for (let i = 0; i < this.flashes.length; i++) {
      const fl = this.flashes[i];
      const pulse = Math.sin(now * 3.1 + fl.phase);
      if (pulse > 0.96) {
        const fx = fl.x * w;
        const fy = standTop + 10 + fl.row * (horizonY - standTop - 28);
        const a = (pulse - 0.96) * 25;
        ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 7. Animated Pitchside LED Advertising Boards
    const boardH = isPortrait ? 15 : 18;
    const boardY = horizonY - boardH;
    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, boardY, w, boardH + 2);

    const segs = 10;
    const segW = w / segs;
    const shift = (now * 42) % (segW * 2);
    for (let i = -2; i < segs + 2; i++) {
      const sx = i * segW - shift;
      ctx.fillStyle = ((i + 10) % 2 === 0) ? theme.ledColors[0] : theme.ledColors[1];
      ctx.fillRect(sx + 1, boardY + 2, segW - 2, boardH - 3);
    }

    // Glowing LED top edge
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, boardY + 1, w, 1.5);
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = `800 ${isPortrait ? 8.5 : 10}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const stadiumLbl = e.homeTeam && e.homeTeam.stadium ? `  ·  ${e.homeTeam.stadium.toUpperCase()}` : '';
    ctx.fillText(theme.ledText + stadiumLbl, w * 0.5, boardY + boardH * 0.54);
  }

  drawPitch(ctx, w, h, theme) {
    const e = this.e;
    const isPortrait = h > w * 0.92;
    const horizonY = h * (isPortrait ? 0.41 : 0.42);

    // Rich sunlit/floodlit turf base
    const grass = ctx.createLinearGradient(0, horizonY, 0, h);
    grass.addColorStop(0, '#0f3f24');
    grass.addColorStop(0.28, '#14532d');
    grass.addColorStop(0.68, '#166534');
    grass.addColorStop(1, '#15803d');
    ctx.fillStyle = grass;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Perspective mowed horizontal grass bands
    for (let z = 14.5; z >= -3.5; z -= 2.0) {
      const p1 = e.project(0, 0, z);
      const p2 = e.project(0, 0, z - 1.0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(0, p1.y, w, Math.max(0, p2.y - p1.y));
    }

    // Subtle center floodlight sheen on the turf
    const turfGlow = ctx.createRadialGradient(w * 0.5, horizonY + (h - horizonY) * 0.25, 10, w * 0.5, horizonY + (h - horizonY) * 0.4, w * 0.65);
    turfGlow.addColorStop(0, theme.id === 'ucl' ? 'rgba(96, 165, 250, 0.08)' : 'rgba(254, 249, 195, 0.08)');
    turfGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = turfGlow;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Crisp White Pitch Markings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 2.2;

    // Goal line
    const glL = e.project(-18, 0, e.GOAL_Z);
    const glR = e.project(18, 0, e.GOAL_Z);
    ctx.beginPath();
    ctx.moveTo(glL.x, glL.y);
    ctx.lineTo(glR.x, glR.y);
    ctx.stroke();

    // 6-yard box (Área pequeña)
    const smL1 = e.project(-9.16, 0, e.GOAL_Z);
    const smL2 = e.project(-9.16, 0, e.GOAL_Z - 5.5);
    const smR2 = e.project(9.16, 0, e.GOAL_Z - 5.5);
    const smR1 = e.project(9.16, 0, e.GOAL_Z);
    ctx.beginPath();
    ctx.moveTo(smL1.x, smL1.y);
    ctx.lineTo(smL2.x, smL2.y);
    ctx.lineTo(smR2.x, smR2.y);
    ctx.lineTo(smR1.x, smR1.y);
    ctx.stroke();

    // 18-yard penalty area (visible side lines)
    const penL1 = e.project(-20.16, 0, e.GOAL_Z);
    const penL2 = e.project(-20.16, 0, -5.5);
    const penR1 = e.project(20.16, 0, e.GOAL_Z);
    const penR2 = e.project(20.16, 0, -5.5);
    ctx.beginPath();
    ctx.moveTo(penL1.x, penL1.y);
    ctx.lineTo(penL2.x, penL2.y);
    ctx.moveTo(penR1.x, penR1.y);
    ctx.lineTo(penR2.x, penR2.y);
    ctx.stroke();

    // Penalty Spot with subtle wear patch
    const pen = e.project(0, 0, 0);
    ctx.fillStyle = 'rgba(120, 82, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(pen.x, pen.y, 16, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.ellipse(pen.x, pen.y, 7.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGoal(ctx, theme) {
    const e = this.e;
    const hw = e.GOAL_W * 0.5;
    const gh = e.GOAL_H;
    const gz = e.GOAL_Z;
    const bz = gz + e.GOAL_DEPTH;
    const vib = e.postVib > 0 ? Math.sin(performance.now() * 0.085) * e.postVib * 2.8 : 0;

    const proj = (x, y, z) => {
      const p = e.project(x, y, z);
      return { x: p.x + vib, y: p.y };
    };

    const fBL = proj(-hw, 0, gz), fTL = proj(-hw, gh, gz), fTR = proj(hw, gh, gz), fBR = proj(hw, 0, gz);
    const bBL = proj(-hw, 0, bz), bTL = proj(-hw, gh * 0.94, bz), bTR = proj(hw, gh * 0.94, bz), bBR = proj(hw, 0, bz);

    // Goal interior turf shadow
    ctx.fillStyle = 'rgba(2, 10, 18, 0.34)';
    ctx.beginPath();
    ctx.moveTo(fBL.x, fBL.y);
    ctx.lineTo(bBL.x, bBL.y);
    ctx.lineTo(bBR.x, bBR.y);
    ctx.lineTo(fBR.x, fBR.y);
    ctx.closePath();
    ctx.fill();

    // Deformable 3D spring-mass net
    const netTint = theme.id === 'ucl' ? 'rgba(219, 234, 254, 0.44)' : 'rgba(241, 248, 255, 0.4)';
    e.net.draw(ctx, (x, y, z) => proj(x, y, z), netTint);

    // Rear stanchions / net support frame (tinted subtly by competition accent)
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fTL.x, fTL.y); ctx.lineTo(bTL.x, bTL.y); ctx.lineTo(bBL.x, bBL.y);
    ctx.moveTo(fTR.x, fTR.y); ctx.lineTo(bTR.x, bTR.y); ctx.lineTo(bBR.x, bBR.y);
    ctx.moveTo(bTL.x, bTL.y); ctx.lineTo(bTR.x, bTR.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Metallic 3D Goalposts & Crossbar (layered shadow + aluminum core + specular highlight)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer shadow stroke
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 10.5;
    ctx.beginPath();
    ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y);
    ctx.stroke();

    // Base metallic silver
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y);
    ctx.stroke();

    // Bright floodlit white core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(fBL.x, fBL.y); ctx.lineTo(fTL.x, fTL.y); ctx.lineTo(fTR.x, fTR.y); ctx.lineTo(fBR.x, fBR.y);
    ctx.stroke();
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
    const s = base.scale * 0.0118;

    // Ground shadow
    const shW = (gk.diving ? 44 : 26) * s * Math.max(0.45, 1 - gk.y * 0.16);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, shW, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    const readyBounce = !gk.diving ? Math.abs(Math.sin(performance.now() * 0.0085)) * 4.2 * s : 0;
    const pivotY = gk.sliding ? 26 * s : 64 * s;
    ctx.translate(base.x, base.y - pivotY + readyBounce);
    ctx.rotate(gk.angle);

    const ext = gk.diving ? gk.reachExt : 0;
    const kneeBend = !gk.diving ? 10 * s : 3 * s;

    // Articulated legs
    this.drawLimb(ctx, -10 * s, 20 * s, -15 * s, 40 * s + kneeBend * 0.5, -13 * s - ext * 9 * s, 60 * s, 9.5 * s, 8 * s, '#111827', def.gk);
    this.drawLimb(ctx, 10 * s, 20 * s, 15 * s, 40 * s + kneeBend * 0.5, 13 * s + ext * 9 * s, 60 * s, 9.5 * s, 8 * s, '#111827', def.gk);

    // Boots with accents
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(-13 * s - ext * 9 * s, 62 * s, 7.5 * s, 4.2 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13 * s + ext * 9 * s, 62 * s, 7.5 * s, 4.2 * s, 0, 0, Math.PI * 2); ctx.fill();

    // Goalkeeper shorts
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(-16 * s, 12 * s, 32 * s, 18 * s, 5 * s); ctx.fill();

    // Goalkeeper jersey with athletic shoulder shading
    ctx.fillStyle = def.gk;
    ctx.beginPath(); ctx.roundRect(-18.5 * s, -29 * s, 37 * s, 44 * s, 8 * s); ctx.fill();
    // Subtle chest graphic band
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(-18.5 * s, -7 * s, 37 * s, 8 * s);
    // Collar & highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath(); ctx.roundRect(-16 * s, -27 * s, 32 * s, 7 * s, 4 * s); ctx.fill();

    // Arms reaching toward dive / celebration
    let lHandX = -34 * s, lHandY = -5 * s;
    let rHandX = 34 * s, rHandY = -5 * s;
    if (gk.diving) {
      lHandX = -15 * s; lHandY = (-57 - ext * 15) * s;
      rHandX = 15 * s; rHandY = (-57 - ext * 15) * s;
    } else if (gk.reaction > 0) {
      lHandX = -26 * s; lHandY = -54 * s;
      rHandX = 26 * s; rHandY = -54 * s;
    } else if (gk.reaction < 0) {
      lHandX = -22 * s; lHandY = 12 * s;
      rHandX = 22 * s; rHandY = 12 * s;
    }
    this.drawLimb(ctx, -17 * s, -20 * s, (lHandX - 17 * s) * 0.52, (lHandY - 12 * s) * 0.52, lHandX, lHandY, 8.2 * s, 7 * s, def.gk, def.gk);
    this.drawLimb(ctx, 17 * s, -20 * s, (rHandX + 17 * s) * 0.52, (rHandY - 12 * s) * 0.52, rHandX, rHandY, 8.2 * s, 7 * s, def.gk, def.gk);

    // High-contrast Pro Goalkeeper Gloves
    [[lHandX, lHandY], [rHandX, rHandY]].forEach(([gx, gy]) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.arc(gx, gy, 7.8 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath(); ctx.arc(gx, gy, 3.1 * s, 0, Math.PI * 2); ctx.fill();
    });

    // Head & Hair
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath(); ctx.arc(0, -40 * s, 11.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(0, -43.5 * s, 11.2 * s, Math.PI, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  drawKicker(ctx) {
    const e = this.e;
    const team = e.getKickingTeam();
    const k = e.kicker;
    const base = e.project(k.x, 0, k.z);
    const s = base.scale * 0.0118;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 25 * s, 7.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    let jumpY = 0;
    if (k.reaction > 0) jumpY = Math.abs(Math.sin(performance.now() * 0.012)) * 18 * s;
    ctx.translate(base.x, base.y - 74 * s - jumpY);
    ctx.rotate(k.lean + (k.state === 'followthrough' ? Math.sin(k.kickT * Math.PI) * 0.24 * k.power : 0));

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

    // Legs (skin + club socks)
    this.drawLimb(ctx, -10 * s, 22 * s, lKneeX, lKneeY, lFootX, lFootY, 10.5 * s, 9.5 * s, '#e0ac69', team.socks);
    this.drawLimb(ctx, 10 * s, 22 * s, rKneeX, rKneeY, rFootX, rFootY, 10.5 * s, 9.5 * s, '#e0ac69', team.socks);

    // Boots
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(lFootX, lFootY + 2 * s, 7.6 * s, 4.3 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(rFootX, rFootY + 2 * s, 7.6 * s, 4.3 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Bright boot accent stripe
    ctx.fillStyle = team.secondary;
    ctx.fillRect(lFootX - 3 * s, lFootY + 1 * s, 6 * s, 2 * s);
    ctx.fillRect(rFootX - 3 * s, rFootY + 1 * s, 6 * s, 2 * s);

    // Official shorts
    ctx.fillStyle = team.shorts;
    ctx.beginPath(); ctx.roundRect(-19.5 * s, 11 * s, 39 * s, 21 * s, 5 * s); ctx.fill();

    // Arms
    let lElbX = -27 * s, lElbY = -6 * s, lHandX = -31 * s, lHandY = 10 * s;
    let rElbX = 27 * s, rElbY = -6 * s, rHandX = 31 * s, rHandY = 10 * s;
    if (k.state === 'runup') {
      lHandY += str * 14 * s;
      rHandY -= str * 14 * s;
    } else if (k.state === 'followthrough' && k.reaction === 0) {
      lElbX = -34 * s; lElbY = -18 * s; lHandX = -44 * s; lHandY = -28 * s;
      rElbX = 24 * s; rElbY = 4 * s; rHandX = 18 * s; rHandY = 16 * s;
    } else if (k.reaction > 0) {
      lElbX = -28 * s; lElbY = -36 * s; lHandX = -24 * s; lHandY = -58 * s;
      rElbX = 28 * s; rElbY = -36 * s; rHandX = 24 * s; rHandY = -58 * s;
    } else if (k.reaction < 0) {
      lElbX = -26 * s; lElbY = -34 * s; lHandX = -10 * s; lHandY = -48 * s;
      rElbX = 26 * s; rElbY = -34 * s; rHandX = 10 * s; rHandY = -48 * s;
    }
    const sleeveCol = team.pattern === 'sleeves' ? team.secondary : team.primary;
    this.drawLimb(ctx, -19 * s, -24 * s, lElbX, lElbY, lHandX, lHandY, 9 * s, 7.2 * s, sleeveCol, '#e0ac69');
    this.drawLimb(ctx, 19 * s, -24 * s, rElbX, rElbY, rHandX, rHandY, 9 * s, 7.2 * s, sleeveCol, '#e0ac69');

    // Official Rear Jersey with kit pattern + athletic shading
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-20.5 * s, -34 * s, 41 * s, 47 * s, 9 * s);
    ctx.clip();

    ctx.fillStyle = team.primary;
    ctx.fillRect(-22 * s, -35 * s, 44 * s, 50 * s);
    ctx.fillStyle = team.secondary;
    if (team.pattern === 'stripes') {
      ctx.fillRect(-14 * s, -35 * s, 7 * s, 50 * s);
      ctx.fillRect(-3.5 * s, -35 * s, 7 * s, 50 * s);
      ctx.fillRect(7 * s, -35 * s, 7 * s, 50 * s);
    } else if (team.pattern === 'hoops') {
      ctx.fillRect(-22 * s, -22 * s, 44 * s, 10 * s);
      ctx.fillRect(-22 * s, -4 * s, 44 * s, 10 * s);
    } else if (team.pattern === 'sash') {
      ctx.beginPath();
      ctx.moveTo(-22 * s, 10 * s); ctx.lineTo(12 * s, -35 * s);
      ctx.lineTo(22 * s, -35 * s); ctx.lineTo(-10 * s, 15 * s);
      ctx.closePath(); ctx.fill();
    } else if (team.pattern === 'halves') {
      ctx.fillRect(0, -35 * s, 22 * s, 25 * s);
      ctx.fillRect(-22 * s, -10 * s, 22 * s, 25 * s);
    }

    // Subtle shoulder shadow/depth gradient
    const jerseyShade = ctx.createLinearGradient(-20 * s, 0, 20 * s, 0);
    jerseyShade.addColorStop(0, 'rgba(0,0,0,0.22)');
    jerseyShade.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    jerseyShade.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = jerseyShade;
    ctx.fillRect(-22 * s, -35 * s, 44 * s, 50 * s);
    ctx.restore();

    // Jersey Number (varies per kick in shootout: 9, 10, 7, 11, 8, 20...)
    const shirtNums = ['9', '10', '7', '11', '8', '19', '6', '4'];
    const numTxt = shirtNums[Math.floor(e.turnIndex / 2) % shirtNums.length];
    const lightPrimary = team.primary === '#ffffff' || team.primary === '#facc15' || team.primary === '#fde100' || team.primary === '#7dd3fc';
    ctx.font = `900 ${Math.max(10, Math.round(15 * s))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1.5, 2.5 * s);
    ctx.strokeStyle = lightPrimary ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.65)';
    ctx.strokeText(numTxt, 0, -9 * s);
    ctx.fillStyle = lightPrimary ? '#0f172a' : '#ffffff';
    ctx.fillText(numTxt, 0, -9 * s);

    // Head (rear view)
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath(); ctx.arc(0, -45 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(0, -46.5 * s, 12 * s, 0.22, Math.PI * 2 - 0.22); ctx.fill();

    ctx.restore();
  }

  drawBall(ctx, theme) {
    const e = this.e;
    const b = e.ball;
    const p = e.project(b.x, b.y, b.z);
    const r = Math.max(4.5, e.BALL_R * p.scale);

    // Glowing aerodynamic trail
    if (b.trail.length > 2 && !b.held) {
      const trailCol = theme.id === 'ucl'
        ? '96, 165, 250'
        : theme.id === 'uel'
          ? '251, 146, 60'
          : theme.id === 'uecl'
            ? '52, 211, 153'
            : '255, 255, 255';
      for (let i = 0; i < b.trail.length; i++) {
        const tp = e.project(b.trail[i].x, b.trail[i].y, b.trail[i].z);
        const frac = i / b.trail.length;
        const tr = Math.max(2, 0.17 * tp.scale * frac);
        ctx.fillStyle = `rgba(${trailCol}, ${(frac * 0.28).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground shadow
    const sh = e.project(b.x, 0, b.z);
    const shS = Math.max(0.28, 1 - b.y * 0.23);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, r * 1.18 * shS, r * 0.38 * shS, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D sphere shading
    const grad = ctx.createRadialGradient(p.x - r * 0.32, p.y - r * 0.34, r * 0.08, p.x, p.y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#e2e8f0');
    grad.addColorStop(1, '#475569');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating competition panels
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(p.x, p.y);
    ctx.rotate(b.rot);

    const panelColor = theme.ballTheme === 'ucl'
      ? '#1d4ed8'
      : theme.ballTheme === 'uel'
        ? '#ea580c'
        : theme.ballTheme === 'uecl'
          ? '#059669'
          : '#0f172a';

    ctx.fillStyle = panelColor;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const px = Math.cos(a) * r * 0.54;
      const py = Math.sin(a) * r * 0.54;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.23, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = theme.ballTheme === 'ucl' ? '#60a5fa' : panelColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawTargetHint(ctx) {
    const e = this.e;
    const t = e.cpuShotTarget;
    const p = e.project(t.x, t.y, e.GOAL_Z);
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.026);
    const rad = 22 + pulse * 9;

    ctx.save();
    // Outer pulsing ring
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.64 + pulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.stroke();

    // Inner target dot
    ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();

    // Crosshair arms
    ctx.beginPath();
    ctx.moveTo(p.x - rad - 8, p.y); ctx.lineTo(p.x + rad + 8, p.y);
    ctx.moveTo(p.x, p.y - rad - 8); ctx.lineTo(p.x, p.y + rad + 8);
    ctx.stroke();
    ctx.restore();
  }

  drawTapFeedback(ctx) {
    const e = this.e;
    const p = e.project(e.tapMarker.x, e.tapMarker.y, e.GOAL_Z);
    const alpha = e.tapMarker.timer / 0.45;
    const rad = 16 + (1 - alpha) * 28;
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
    const panelW = Math.min(430, w - 22);
    const panelX = (w - panelW) * 0.5;
    const panelY = h - 78;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 11, 24, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, 66, 14);
    ctx.fill();
    ctx.stroke();

    const barX = panelX + 16;
    const barW = panelW - 32;
    const barY = panelY + 35;
    const barH = 18;

    ctx.font = '800 11.5px system-ui';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    if (e.shootStep === 0) {
      ctx.fillText('1/3 · DIRECCIÓN (Izq — Centro — Der)', barX, panelY + 22);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#ef4444');
      g.addColorStop(0.14, '#22c55e');
      g.addColorStop(0.5, '#38bdf8');
      g.addColorStop(0.86, '#22c55e');
      g.addColorStop(1, '#ef4444');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9); ctx.fill();

      // Live vertical laser line on goal plane
      const aimX = (e.meterPos - 0.5) * 2 * (e.GOAL_W * 0.5 + 0.52);
      const gpTop = e.project(aimX, e.GOAL_H + 0.15, e.GOAL_Z);
      const gpBot = e.project(aimX, 0.08, e.GOAL_Z);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.92)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(gpTop.x, gpTop.y); ctx.lineTo(gpBot.x, gpBot.y); ctx.stroke();
      ctx.setLineDash([]);
    } else if (e.shootStep === 1) {
      ctx.fillText('2/3 · ALTURA (Raso — Escuadra — Alto)', barX, panelY + 22);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#38bdf8');
      g.addColorStop(0.56, '#22c55e');
      g.addColorStop(0.82, '#f59e0b');
      g.addColorStop(1, '#ef4444');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9); ctx.fill();

      // Live target crosshair on goal plane
      const aimX = e.chosenAimX * (e.GOAL_W * 0.5 + 0.52);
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
      ctx.fillText('3/3 · POTENCIA (Zona Verde = Tiro Perfecto)', barX, panelY + 22);
      const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      g.addColorStop(0, '#64748b');
      g.addColorStop(0.35, '#facc15');
      g.addColorStop(0.60, '#22c55e');
      g.addColorStop(0.84, '#22c55e');
      g.addColorStop(0.87, '#ef4444');
      g.addColorStop(1, '#b91c1c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(barX, barY, barW, barH, 9); ctx.fill();

      // Locked aim reticle on goal
      const aimX = e.chosenAimX * (e.GOAL_W * 0.5 + 0.52);
      const aimY = 0.24 + e.chosenAimY * (e.GOAL_H + 0.34);
      const gp = e.project(aimX, aimY, e.GOAL_Z);
      ctx.strokeStyle = theme.accent2 || '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(gp.x, gp.y, 12, 0, Math.PI * 2); ctx.stroke();
    }

    // Precision Cursor
    const cx = barX + e.meterPos * barW;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(cx - 5.5, barY - 4, 11, barH + 8, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx) {
    const pts = this.e.particles;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.72);
      ctx.restore();
    }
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
    const padX = 10;
    ctx.font = '800 10.5px system-ui';
    const txt = this.e.matchLabel.toUpperCase();
    const tw = ctx.measureText(txt).width;
    const bx = 10;
    const by = 10;
    ctx.fillStyle = 'rgba(6, 11, 24, 0.72)';
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + padX * 2 + 10, 24, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(bx + 10, by + 12, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + 19, by + 12.5);
    ctx.restore();
  }

  drawBanner(ctx, w, h) {
    const e = this.e;
    if (e.banner.timer <= 0) return;
    ctx.save();
    const alpha = Math.min(1, e.banner.timer * 2.2);
    const pop = Math.min(1, (1.4 - e.banner.timer) * 6);
    const scale = 0.85 + 0.15 * Math.sin(pop * Math.PI * 0.5);
    ctx.globalAlpha = alpha;
    ctx.translate(w * 0.5, h * 0.27);
    ctx.scale(scale, scale);

    ctx.font = `900 ${Math.round(Math.min(58, w * 0.1))}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 9, 20, 0.82)';
    ctx.strokeText(e.banner.text, 0, 0);
    ctx.fillStyle = e.banner.color;
    ctx.fillText(e.banner.text, 0, 0);

    if (e.banner.sub) {
      ctx.font = `800 ${Math.round(Math.min(16, w * 0.036))}px system-ui`;
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(e.banner.sub, 0, 36);
    }
    ctx.restore();
  }
}
