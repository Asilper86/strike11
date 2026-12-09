import { audio } from './AudioEngine.js';
import { detectDeviceProfile } from './DeviceCompat.js';
import { getTrophyBitmap, resolveTrophyKey } from '../ui/TrophyArt.js';
import { badgeService } from '../ui/BadgeService.js';

const SKIN_TONES = ['#f3cfa4', '#e0ac69', '#c68642', '#f1c27d', '#8d5524', '#d9a468', '#eac086'];
const HAIR_TONES = ['#1e293b', '#451a03', '#713f12', '#0f172a', '#78350f', '#a16207', '#1c1917'];

/**
 * Escena interactiva 2D HD de Celebración en el Estadio con tus jugadores levantando el trofeo real.
 * Funciona tanto tras ganar un partido como desde la Vitrina del Entrenador o el Resumen de Temporada.
 */
export class CelebrationScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    this.profile = detectDeviceProfile();
    this.running = false;
    this.rafId = 0;
    this.sessionId = 0;
    this.width = 800;
    this.height = 450;
    this.elapsed = 0;
    this.liftPhase = 0; // 0..1 animación de alzar la copa
    this.liftBurstFired = false;
    this.pyroTimer = 0;
    this.flashAlpha = 0;
    this.confetti = [];
    this.fireworks = [];
    this.stars = Array.from({ length: 56 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.34,
      r: 0.7 + Math.random() * 1.4,
      tw: Math.random() * Math.PI * 2
    }));
    this.crowd = Array.from({ length: 130 }, (_, i) => ({
      x: (i + 0.5) / 130 + (Math.random() - 0.5) * 0.008,
      row: Math.floor(Math.random() * 5),
      phase: Math.random() * Math.PI * 2,
      tint: i % 3
    }));
    this.flashes = Array.from({ length: 24 }, () => ({
      x: 0.05 + Math.random() * 0.9,
      row: Math.random(),
      phase: Math.random() * 12
    }));
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 800));
    const h = Math.max(240, Math.round(rect.height || 440));
    const maxDpr = this.profile.recommendedMaxDpr || 1.75;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  start({ team, title = '¡CAMPEONES!', trophyKey = 'generic', seasonLabel = '2026/27', playerNumbers = null } = {}) {
    this.stop();
    this.team = team || {
      id: 's11',
      name: 'Tu Equipo',
      abbr: 'S11',
      primary: '#ff4d1c',
      secondary: '#ffffff',
      pattern: 'solid',
      shorts: '#0f172a',
      socks: '#ff4d1c',
      gk: '#22c55e'
    };
    this.title = title;
    this.trophyKey = resolveTrophyKey({ trophyKey, title });
    this.seasonLabel = seasonLabel;
    this.trophyEntry = getTrophyBitmap(this.trophyKey, this.team);
    badgeService.getCanvasImage(this.team.id);

    const nums = Array.isArray(playerNumbers) && playerNumbers.length >= 5
      ? playerNumbers
      : ['9', '10', '7', '11', '8', '4'];

    // 7 jugadores celebrando en el podio: 3 a la izquierda, el Capitán con la copa en el centro, 3 a la derecha (incluido el portero!)
    this.players = [
      { slot: -3, num: nums[4] || '8', isCaptain: false, isKeeper: true, phase: 0.4, skin: SKIN_TONES[0], hair: HAIR_TONES[0] },
      { slot: -2, num: nums[2] || '7', isCaptain: false, isKeeper: false, phase: 1.5, skin: SKIN_TONES[2], hair: HAIR_TONES[1] },
      { slot: -1, num: nums[0] || '9', isCaptain: false, isKeeper: false, phase: 2.7, skin: SKIN_TONES[1], hair: HAIR_TONES[2] },
      { slot: 0, num: nums[1] || '10', isCaptain: true, isKeeper: false, phase: 0.0, skin: SKIN_TONES[3], hair: HAIR_TONES[3] },
      { slot: 1, num: nums[3] || '11', isCaptain: false, isKeeper: false, phase: 2.1, skin: SKIN_TONES[4], hair: HAIR_TONES[4] },
      { slot: 2, num: nums[5] || '4', isCaptain: false, isKeeper: false, phase: 0.9, skin: SKIN_TONES[5], hair: HAIR_TONES[5] },
      { slot: 3, num: '19', isCaptain: false, isKeeper: false, phase: 3.3, skin: SKIN_TONES[6], hair: HAIR_TONES[6] }
    ];

    this.elapsed = 0;
    this.liftPhase = 0;
    this.liftBurstFired = false;
    this.pyroTimer = 0;
    this.flashAlpha = 0;
    this.confetti = [];
    this.fireworks = [];

    this.resize();
    this.running = true;
    const mySession = ++this.sessionId;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    // Apertura con ovación del estadio y primeros fuegos
    this.spawnFirework(2);
    audio.playCrowdGoal(true);

    let last = performance.now();
    let fwCooldown = 0.85;
    const tick = now => {
      if (!this.running || this.sessionId !== mySession) return;
      const dt = Math.min(0.035, Math.max(0.001, (now - last) / 1000));
      last = now;
      this.elapsed += dt;

      // Secuencia dramática: 0..0.65s preparación -> 0.65..1.25s ¡ALZA LA COPA AL CIELO!
      if (this.elapsed > 0.55) {
        this.liftPhase = Math.min(1, this.liftPhase + dt * 1.9);
      }
      if (!this.liftBurstFired && this.liftPhase >= 0.72) {
        this.liftBurstFired = true;
        this.triggerLiftBurst(false);
      }

      if (this.pyroTimer > 0) this.pyroTimer = Math.max(0, this.pyroTimer - dt * 0.52);
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);

      fwCooldown -= dt;
      if (fwCooldown <= 0) {
        fwCooldown = this.profile.isLowEnd ? 1.45 : 0.9;
        this.spawnFirework(1);
        this.spawnConfetti(this.profile.isLowEnd ? 8 : 14);
      }

      this.updateParticles(dt);
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  triggerLiftBurst(replayLift = true) {
    if (replayLift) {
      this.liftPhase = 0.12;
      this.liftBurstFired = true;
    }
    this.pyroTimer = 2.8;
    this.flashAlpha = 0.5;
    this.spawnFirework(this.profile.isLowEnd ? 2 : 4);
    this.spawnConfetti(this.profile.isLowEnd ? 34 : 68);
    audio.playTrophyFanfare();
    audio.playCrowdGoal(true);
  }

  stop() {
    this.running = false;
    this.sessionId++;
    cancelAnimationFrame(this.rafId);
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
      this._onResize = null;
    }
  }

  spawnConfetti(count = 40) {
    const max = this.profile.isLowEnd ? 70 : 150;
    const cols = [this.team.primary, this.team.secondary || '#ffffff', '#facc15', '#ffffff', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      if (this.confetti.length >= max) this.confetti.shift();
      const fromLeft = i % 2 === 0;
      const cannon = i < count * 0.65;
      this.confetti.push({
        x: cannon ? (fromLeft ? this.width * 0.14 : this.width * 0.86) : this.width * (0.08 + Math.random() * 0.84),
        y: cannon ? this.height * 0.72 : -10,
        vx: cannon
          ? (fromLeft ? 1 : -1) * (80 + Math.random() * 210)
          : (Math.random() - 0.5) * 90,
        vy: cannon ? (-260 - Math.random() * 220) : (65 + Math.random() * 90),
        w: 5 + Math.random() * 5,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: cols[i % cols.length],
        life: 2.2 + Math.random() * 1.4,
        maxLife: 3.6
      });
    }
  }

  spawnFirework(bursts = 1) {
    const max = this.profile.isLowEnd ? 65 : 125;
    const cols = [this.team.primary, this.team.secondary || '#ffffff', '#facc15', '#38bdf8', '#fb7185', '#4ade80'];
    for (let b = 0; b < bursts; b++) {
      const cx = this.width * (0.14 + Math.random() * 0.72);
      const cy = this.height * (0.1 + Math.random() * 0.24);
      const c1 = cols[Math.floor(Math.random() * cols.length)];
      const c2 = cols[(Math.floor(Math.random() * cols.length) + 2) % cols.length];
      const sparks = this.profile.isLowEnd ? 14 : 22;
      for (let i = 0; i < sparks; i++) {
        if (this.fireworks.length >= max) this.fireworks.shift();
        const a = (i / sparks) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const spd = 38 + Math.random() * 78;
        this.fireworks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 10,
          r: 1.8 + Math.random() * 2.1,
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? c1 : c2,
          life: 0.75 + Math.random() * 0.65,
          maxLife: 1.4
        });
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.x += (p.vx + Math.sin(this.elapsed * 5 + p.rot) * 24) * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.vx *= Math.pow(0.45, dt);
      p.rot += p.vrot * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y > this.height + 24) this.confetti.splice(i, 1);
    }
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const f = this.fireworks[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 52 * dt;
      f.life -= dt;
      if (f.life <= 0) this.fireworks.splice(i, 1);
    }
  }

  draw() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = this.elapsed;
    const horizonY = h * 0.56;
    const standTop = h * 0.25;

    // 1. Cielo nocturno de gala
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#020512');
    sky.addColorStop(0.55, '#0b1838');
    sky.addColorStop(1, '#1a2448');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizonY + 4);

    // Estrellas
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const a = 0.35 + 0.65 * Math.sin(t * 2.5 + st.tw);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fuegos artificiales en el cielo
    ctx.save();
    for (let i = 0; i < this.fireworks.length; i++) {
      const f = this.fireworks[i];
      const a = Math.max(0, Math.min(1, f.life / f.maxLife));
      ctx.globalAlpha = a * 0.28;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Cubierta del estadio + Focos volumétricos y láseres
    ctx.fillStyle = '#060a16';
    ctx.beginPath();
    ctx.moveTo(0, standTop - 16);
    ctx.quadraticCurveTo(w * 0.5, standTop - 42, w, standTop - 16);
    ctx.lineTo(w, standTop + 2);
    ctx.lineTo(0, standTop + 2);
    ctx.closePath();
    ctx.fill();

    // Haces de focos barriendo hacia el podio
    const lamps = [w * 0.14, w * 0.36, w * 0.64, w * 0.86];
    ctx.save();
    for (let i = 0; i < lamps.length; i++) {
      const lx = lamps[i];
      const ly = standTop - 22;
      const sway = Math.sin(t * (1.2 + i * 0.22) + i) * w * 0.08;
      const tx = w * 0.5 + sway;
      const grad = ctx.createLinearGradient(lx, ly, tx, horizonY + h * 0.2);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(254, 240, 138, 0.24)' : `${this.team.primary}38`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lx - 10, ly);
      ctx.lineTo(lx + 10, ly);
      ctx.lineTo(tx + w * 0.12, horizonY + h * 0.22);
      ctx.lineTo(tx - w * 0.12, horizonY + h * 0.22);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Gradas llenas celebrando + Flashes de cámaras
    ctx.fillStyle = '#0a1224';
    ctx.fillRect(0, standTop, w, horizonY - standTop);
    const tierH = (horizonY - standTop - 22) / 5;
    for (let r = 0; r < 5; r++) {
      ctx.fillStyle = r % 2 === 0 ? '#111d36' : '#0b1427';
      ctx.fillRect(0, standTop + r * tierH, w, tierH - 1);
    }

    // Público saltando con los colores del club
    const c1 = this.team.primary;
    const c2 = this.team.secondary || '#facc15';
    for (let i = 0; i < this.crowd.length; i++) {
      const c = this.crowd[i];
      const jump = Math.abs(Math.sin(t * 7.5 + c.phase)) * 6.5;
      const cx = c.x * w;
      const cy = standTop + 8 + c.row * tierH - jump;
      ctx.fillStyle = c.tint === 0 ? c1 : c.tint === 1 ? c2 : '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flashes fotográficos
    for (let i = 0; i < this.flashes.length; i++) {
      const fl = this.flashes[i];
      const p = Math.sin(t * 5.2 + fl.phase);
      if (p > 0.88) {
        const a = (p - 0.88) / 0.12;
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fl.x * w, standTop + 10 + fl.row * (horizonY - standTop - 30), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Valla LED de Campeones + Columnas de Pirotecnia
    const ledH = 22;
    const ledY = horizonY - ledH;
    ctx.fillStyle = '#050812';
    ctx.fillRect(0, ledY, w, ledH);
    const segW = w / 10;
    const shift = (t * 90) % (segW * 2);
    for (let i = -2; i < 12; i++) {
      ctx.fillStyle = ((i + 10) % 2 === 0) ? c1 : '#111827';
      ctx.fillRect(i * segW - shift + 1, ledY + 2, segW - 2, ledH - 4);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, ledY + 2, w, ledH - 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, ledY, w, 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${w < 500 ? 9.5 : 11.5}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`★ ¡CAMPEONES! ★ ${this.team.name.toUpperCase()} · ${this.title.toUpperCase()} ★`, w * 0.5, ledY + ledH * 0.55);

    // Columnas de fuego tras el podio
    if (this.pyroTimer > 0) {
      const inten = Math.min(1, this.pyroTimer / 1.4);
      const jets = [0.16, 0.28, 0.72, 0.84];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < jets.length; i++) {
        const px = w * jets[i];
        const flick = 0.82 + 0.22 * Math.sin(t * 28 + i * 2);
        const jh = h * 0.22 * inten * flick;
        const jw = 16 * flick;
        const g = ctx.createLinearGradient(px, ledY, px, ledY - jh);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.35, 'rgba(250,204,21,0.85)');
        g.addColorStop(0.75, 'rgba(255,77,28,0.6)');
        g.addColorStop(1, 'rgba(255,77,28,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(px - jw * 0.45, ledY);
        ctx.quadraticCurveTo(px - jw * 0.7, ledY - jh * 0.55, px, ledY - jh);
        ctx.quadraticCurveTo(px + jw * 0.7, ledY - jh * 0.55, px + jw * 0.45, ledY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Césped iluminado de celebración + Alfombra roja/dorada
    const grass = ctx.createLinearGradient(0, horizonY, 0, h);
    grass.addColorStop(0, '#0a331d');
    grass.addColorStop(0.4, '#14532d');
    grass.addColorStop(1, '#166534');
    ctx.fillStyle = grass;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Franjas sutiles de césped
    for (let i = 0; i < 6; i++) {
      if (i % 2 === 0) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(0, horizonY + i * ((h - horizonY) / 6), w, (h - horizonY) / 6);
    }

    // Foco dorado sobre el podio
    const stageGlow = ctx.createRadialGradient(w * 0.5, h * 0.76, 20, w * 0.5, h * 0.76, w * 0.46);
    stageGlow.addColorStop(0, 'rgba(250, 204, 21, 0.28)');
    stageGlow.addColorStop(0.6, `${c1}22`);
    stageGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = stageGlow;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // 6. Arco luminoso "CAMPEONES" detrás del podio
    const podiumW = Math.min(w * 0.84, 580);
    const podiumX = (w - podiumW) * 0.5;
    const podiumTopY = h * 0.77;
    const podiumH = h * 0.14;

    ctx.save();
    const archH = h * 0.34;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(podiumX + 26, podiumTopY - archH, podiumW - 52, archH + 6, [18, 18, 0, 0]);
    ctx.stroke();

    // Placa del arco con escudo del club + CHAMPIONS
    const bannerW = Math.min(podiumW * 0.74, 340);
    const bannerH = 26;
    const bannerX = (w - bannerW) * 0.5;
    const bannerY = podiumTopY - archH - 12;
    ctx.fillStyle = '#090d1a';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 99);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = `900 ${w < 460 ? 10 : 12}px "Barlow Condensed", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🏆 ${this.title.toUpperCase()} · ${this.seasonLabel} 🏆`, w * 0.5, bannerY + bannerH * 0.54);
    ctx.restore();

    // 7. Dibujar los 7 jugadores celebrando (primero laterales, al final el Capitán en el centro con la copa!)
    const scale = Math.min(w / 620, h / 390);
    const spacing = podiumW / 7.6;
    const order = [0, 6, 1, 5, 2, 4, 3]; // Capitán (idx 3) al frente
    for (let k = 0; k < order.length; k++) {
      const pl = this.players[order[k]];
      const px = w * 0.5 + pl.slot * spacing;
      const py = podiumTopY + (pl.isCaptain ? 3 : 7);
      this.drawCelebratingPlayer(ctx, pl, px, py, scale, t);
    }

    // 8. Tarima / Podio frontal de Campeones con Escudo + Placa dorada
    ctx.save();
    // Sombra bajo el podio
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, podiumTopY + podiumH + 4, podiumW * 0.52, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cuerpo del podio
    const podGrad = ctx.createLinearGradient(podiumX, podiumTopY, podiumX, podiumTopY + podiumH);
    podGrad.addColorStop(0, '#1e293b');
    podGrad.addColorStop(0.25, '#0f172a');
    podGrad.addColorStop(1, '#050812');
    ctx.fillStyle = podGrad;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(podiumX, podiumTopY, podiumW, podiumH, [8, 8, 5, 5]);
    ctx.fill();
    ctx.stroke();

    // Banda superior con color del club
    ctx.fillStyle = c1;
    ctx.fillRect(podiumX + 2, podiumTopY + 2, podiumW - 4, 6);

    // Escudo del club + Texto del campeón grabados en el frente del podio
    const crestImg = badgeService.getCanvasImage(this.team.id);
    const crestSize = Math.min(podiumH * 0.62, 30);
    const midPodY = podiumTopY + podiumH * 0.58;
    if (crestImg) {
      ctx.drawImage(crestImg, podiumX + 18, midPodY - crestSize * 0.5, crestSize, crestSize);
      ctx.drawImage(crestImg, podiumX + podiumW - 18 - crestSize, midPodY - crestSize * 0.5, crestSize, crestSize);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(Math.min(20, podiumH * 0.44))}px "Barlow Condensed", system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`★ ${this.team.name.toUpperCase()} · CAMPEONES ★`, w * 0.5, midPodY);
    ctx.restore();

    // 9. Lluvia de confeti en primer plano
    ctx.save();
    for (let i = 0; i < this.confetti.length; i++) {
      const p = this.confetti[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.8));
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.restore();
    }
    ctx.restore();

    // Flash breve al alzar la copa
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 250, 220, ${(this.flashAlpha * 0.45).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  drawCelebratingPlayer(ctx, pl, x, groundY, s, t) {
    const team = this.team;
    const isCap = pl.isCaptain;
    const easeLift = 1 - Math.pow(1 - this.liftPhase, 3);
    const jumpAmp = isCap ? (8 + easeLift * 10) : 13;
    const bounce = Math.abs(Math.sin(t * (isCap ? 5.6 : 6.4) + pl.phase)) * jumpAmp * s;
    const sway = Math.sin(t * 4.2 + pl.phase) * (isCap ? 0.04 : 0.08);
    const ps = s * (isCap ? 1.1 : 0.94);

    // Sombra del jugador en la tarima
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, groundY + 1, 18 * ps, 4.5 * ps, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, groundY - 62 * ps - bounce);
    ctx.rotate(sway);

    // Piernas + medias
    const legSpread = 9 * ps;
    const sockCol = pl.isKeeper ? team.gk : (team.socks || team.primary);
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.5 * ps;
    ctx.strokeStyle = pl.skin;
    ctx.beginPath();
    ctx.moveTo(-legSpread, 18 * ps); ctx.lineTo(-legSpread * 1.15, 38 * ps);
    ctx.moveTo(legSpread, 18 * ps); ctx.lineTo(legSpread * 1.15, 38 * ps);
    ctx.stroke();

    ctx.strokeStyle = sockCol;
    ctx.lineWidth = 7 * ps;
    ctx.beginPath();
    ctx.moveTo(-legSpread * 1.15, 38 * ps); ctx.lineTo(-legSpread * 1.05, 58 * ps);
    ctx.moveTo(legSpread * 1.15, 38 * ps); ctx.lineTo(legSpread * 1.05, 58 * ps);
    ctx.stroke();

    // Botas
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(-legSpread * 1.15, 60 * ps, 6.5 * ps, 3.4 * ps, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(legSpread * 1.15, 60 * ps, 6.5 * ps, 3.4 * ps, 0, 0, Math.PI * 2); ctx.fill();

    // Pantalón
    ctx.fillStyle = pl.isKeeper ? '#0f172a' : (team.shorts || '#0f172a');
    ctx.beginPath();
    ctx.roundRect(-15 * ps, 9 * ps, 30 * ps, 16 * ps, 4 * ps);
    ctx.fill();

    // Brazos levantados celebrando (el Capitán sujeta y alza la copa con las dos manos!)
    const jerseyCol = pl.isKeeper ? (team.gk || '#22c55e') : team.primary;
    const sleeveCol = !pl.isKeeper && team.pattern === 'sleeves' ? team.secondary : jerseyCol;
    const armWave = Math.sin(t * 8.5 + pl.phase) * 7 * ps;
    let lHandX = -22 * ps, lHandY = -52 * ps + armWave;
    let rHandX = 22 * ps, rHandY = -52 * ps - armWave;
    if (isCap) {
      const liftY = -28 * ps - easeLift * 36 * ps;
      lHandX = -15 * ps; lHandY = liftY;
      rHandX = 15 * ps; rHandY = liftY;
    }

    ctx.lineWidth = 7.2 * ps;
    ctx.strokeStyle = sleeveCol;
    ctx.beginPath();
    ctx.moveTo(-16 * ps, -20 * ps); ctx.lineTo(lHandX * 0.88, (lHandY - 20 * ps) * 0.45);
    ctx.moveTo(16 * ps, -20 * ps); ctx.lineTo(rHandX * 0.88, (rHandY - 20 * ps) * 0.45);
    ctx.stroke();

    ctx.lineWidth = 6 * ps;
    ctx.strokeStyle = pl.isKeeper ? jerseyCol : pl.skin;
    ctx.beginPath();
    ctx.moveTo(lHandX * 0.88, (lHandY - 20 * ps) * 0.45); ctx.lineTo(lHandX, lHandY);
    ctx.moveTo(rHandX * 0.88, (rHandY - 20 * ps) * 0.45); ctx.lineTo(rHandX, rHandY);
    ctx.stroke();

    // Guantes si es portero, manos si jugador de campo
    if (pl.isKeeper) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(lHandX, lHandY, 5.2 * ps, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(rHandX, rHandY, 5.2 * ps, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = pl.skin;
      ctx.beginPath(); ctx.arc(lHandX, lHandY, 3.6 * ps, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(rHandX, rHandY, 3.6 * ps, 0, Math.PI * 2); ctx.fill();
    }

    // Camiseta frontal con patrón real del club + escudo + brazalete de capitán
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-17 * ps, -27 * ps, 34 * ps, 39 * ps, 7 * ps);
    ctx.clip();
    ctx.fillStyle = jerseyCol;
    ctx.fillRect(-18 * ps, -28 * ps, 36 * ps, 42 * ps);

    if (!pl.isKeeper) {
      ctx.fillStyle = team.secondary || '#ffffff';
      if (team.pattern === 'stripes') {
        ctx.fillRect(-11 * ps, -28 * ps, 5.5 * ps, 42 * ps);
        ctx.fillRect(-2.7 * ps, -28 * ps, 5.5 * ps, 42 * ps);
        ctx.fillRect(5.6 * ps, -28 * ps, 5.5 * ps, 42 * ps);
      } else if (team.pattern === 'hoops') {
        ctx.fillRect(-18 * ps, -18 * ps, 36 * ps, 8 * ps);
        ctx.fillRect(-18 * ps, -3 * ps, 36 * ps, 8 * ps);
      } else if (team.pattern === 'sash') {
        ctx.beginPath();
        ctx.moveTo(-18 * ps, 8 * ps); ctx.lineTo(8 * ps, -28 * ps);
        ctx.lineTo(18 * ps, -28 * ps); ctx.lineTo(-8 * ps, 14 * ps);
        ctx.closePath(); ctx.fill();
      } else if (team.pattern === 'halves') {
        ctx.fillRect(0, -28 * ps, 18 * ps, 21 * ps);
        ctx.fillRect(-18 * ps, -7 * ps, 18 * ps, 21 * ps);
      }
    }

    // Escudo del club en el pecho
    const cImg = badgeService.getCanvasImage(team.id);
    if (cImg) ctx.drawImage(cImg, 3 * ps, -22 * ps, 9.5 * ps, 9.5 * ps);

    // Sombreado 3D
    const sh = ctx.createLinearGradient(-17 * ps, 0, 17 * ps, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0.28)');
    sh.addColorStop(0.45, 'rgba(255,255,255,0.16)');
    sh.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = sh;
    ctx.fillRect(-18 * ps, -28 * ps, 36 * ps, 42 * ps);
    ctx.restore();

    // Brazalete dorado en el Capitán
    if (isCap) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-19 * ps, -22 * ps, 5 * ps, 4.5 * ps);
    }

    // Cabeza con sonrisa de celebración
    ctx.fillStyle = pl.skin;
    ctx.fillRect(-3.4 * ps, -32 * ps, 6.8 * ps, 6 * ps);
    ctx.beginPath(); ctx.arc(0, -39 * ps, 9.6 * ps, 0, Math.PI * 2); ctx.fill();
    // Pelo
    ctx.fillStyle = pl.hair;
    ctx.beginPath(); ctx.arc(0, -41.5 * ps, 9.8 * ps, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    // Ojos y sonrisa
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(-3.2 * ps, -39 * ps, 1.2 * ps, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.2 * ps, -39 * ps, 1.2 * ps, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6 * ps;
    ctx.beginPath();
    ctx.arc(0, -36.5 * ps, 3.6 * ps, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // ¡LA COPA 2D REAL EN MANOS DEL CAPITÁN!
    if (isCap) {
      const trophyH = 74 * ps * (0.86 + 0.18 * easeLift);
      const trophyW = trophyH * (240 / 260);
      const trophyCenterY = -36 * ps - easeLift * 46 * ps;

      // Halo radiante alrededor de la copa al alzarla
      if (easeLift > 0.3) {
        const glow = ctx.createRadialGradient(0, trophyCenterY, 4, 0, trophyCenterY, trophyH * 0.72);
        glow.addColorStop(0, `rgba(254, 240, 138, ${(easeLift * 0.55).toFixed(2)})`);
        glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, trophyCenterY, trophyH * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }

      if (this.trophyEntry?.loaded) {
        ctx.drawImage(this.trophyEntry.img, -trophyW * 0.5, trophyCenterY - trophyH * 0.58, trophyW, trophyH);
      }
    }

    ctx.restore();
  }

  async capturePhoto() {
    return new Promise(resolve => {
      this.canvas.toBlob(blob => resolve(blob), 'image/png', 0.95);
    });
  }
}
