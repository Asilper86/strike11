import { badgeService } from './BadgeService.js';
import { loadTrophyBitmapAsync, resolveTrophyKey } from './TrophyArt.js';

/**
 * Generador de Tarjeta Compartible (PNG 1200×630) estilo retransmisión TV STRIKE11
 * Soporta Web Share API (móvil/Safari) con fallback automático a descarga PNG.
 */

function loadBadgeBitmap(team) {
  return new Promise(resolve => {
    if (!team || team.isNational) {
      resolve(null);
      return;
    }
    const existing = badgeService.getCanvasImage(team.id);
    if (existing) {
      resolve(existing);
      return;
    }
    const url = badgeService.getBadgeUrl(team.id);
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timer = setTimeout(() => resolve(null), 1600);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

function drawCrestOrFlag(ctx, team, img, cx, cy, size) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = team?.primary || '#ff4d1c';
  ctx.stroke();

  if (team?.isNational && team.flag) {
    ctx.font = `${Math.round(size * 0.64)}px -apple-system, BlinkMacSystemFont, "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.flag, cx, cy + 4);
  } else if (img) {
    try {
      ctx.drawImage(img, cx - size * 0.44, cy - size * 0.44, size * 0.88, size * 0.88);
    } catch (_) {
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(size * 0.34)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(team?.abbr || 'S11', cx, cy);
    }
  } else {
    ctx.fillStyle = team?.primary || '#ff4d1c';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(size * 0.32)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team?.abbr || 'S11', cx, cy);
  }
  ctx.restore();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateMatchShareBlob({
  homeTeam,
  awayTeam,
  homeGoals,
  awayGoals,
  matchLabel = 'STRIKE11',
  headline = 'FINAL DE TANDA',
  subtitle = '',
  stats = {},
  trophyTitle = null,
  trophyKey = null
}) {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Fondo Carbono y Fuego
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#09090c');
  bg.addColorStop(0.55, '#13131b');
  bg.addColorStop(1, '#1f1010');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Resplandores de los dos equipos
  const glowL = ctx.createRadialGradient(220, 290, 20, 220, 290, 360);
  glowL.addColorStop(0, `${homeTeam?.primary || '#ff4d1c'}44`);
  glowL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowL;
  ctx.fillRect(0, 0, W, H);

  const glowR = ctx.createRadialGradient(W - 220, 290, 20, W - 220, 290, 360);
  glowR.addColorStop(0, `${awayTeam?.primary || '#38bdf8'}44`);
  glowR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowR;
  ctx.fillRect(0, 0, W, H);

  // Marco editorial
  ctx.strokeStyle = trophyTitle ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255, 77, 28, 0.45)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 24, 24, W - 48, H - 48, 26);
  ctx.stroke();

  // Cabecera STRIKE11 + Competición
  ctx.fillStyle = '#ff4d1c';
  drawRoundedRect(ctx, 56, 52, 66, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S11', 89, 73);

  ctx.textAlign = 'left';
  ctx.font = '800 28px "Barlow Condensed", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('STRIKE11', 136, 73);

  ctx.textAlign = 'right';
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  ctx.fillStyle = trophyTitle ? '#facc15' : '#94a3b8';
  ctx.fillText(String(matchLabel || '2026/27').toUpperCase(), W - 56, 73);

  // Titular / Trofeo
  ctx.textAlign = 'center';
  if (trophyTitle) {
    ctx.fillStyle = '#facc15';
    ctx.font = '800 32px "Barlow Condensed", sans-serif';
    ctx.fillText(`🏆 ${String(trophyTitle).toUpperCase()} 🏆`, W / 2, 134);
  } else {
    ctx.fillStyle = '#ff8a5b';
    ctx.font = '800 26px "Barlow Condensed", sans-serif';
    ctx.fillText(String(headline).toUpperCase(), W / 2, 134);
  }

  // Cargar escudos + trofeo 2D real si hay título
  const champTeam = homeGoals >= awayGoals ? homeTeam : awayTeam;
  const resolvedTrophy = trophyTitle ? resolveTrophyKey({ trophyKey, title: trophyTitle }) : null;
  const [hImg, aImg, trophyImg] = await Promise.all([
    loadBadgeBitmap(homeTeam),
    loadBadgeBitmap(awayTeam),
    resolvedTrophy ? loadTrophyBitmapAsync(resolvedTrophy, champTeam) : Promise.resolve(null)
  ]);
  drawCrestOrFlag(ctx, homeTeam, hImg, 250, 295, 138);
  drawCrestOrFlag(ctx, awayTeam, aImg, W - 250, 295, 138);

  if (trophyImg) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.drawImage(trophyImg, W / 2 - 96, 152, 192, 208);
    ctx.restore();
    // Mini trofeo nítido al lado derecho del titular
    ctx.drawImage(trophyImg, W / 2 - 22, 148, 44, 48);
  }

  // Nombres equipos
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((homeTeam?.name || 'Local').slice(0, 20), 250, 412);
  ctx.fillText((awayTeam?.name || 'Visitante').slice(0, 20), W - 250, 412);

  // Marcador central gigante
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 132px "Barlow Condensed", sans-serif';
  ctx.fillText(`${homeGoals} - ${awayGoals}`, W / 2, 305);

  if (subtitle) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px "Space Grotesk", sans-serif';
    ctx.fillText(String(subtitle).slice(0, 68), W / 2, 396);
  }

  // Barra inferior de estadísticas
  const pills = [
    { lbl: 'TIRO MÁX', val: stats?.maxShotKmh > 0 ? `${stats.maxShotKmh} km/h` : '--' },
    { lbl: 'PARADAS', val: String(stats?.userSaves ?? 0) },
    { lbl: 'ESCUADRAS', val: String(stats?.topCorners ?? 0) },
    { lbl: 'PANENKAS', val: String(stats?.panenkaGoals ?? 0) }
  ];
  const pillW = 230;
  const gap = 24;
  const startX = (W - (pillW * pills.length + gap * (pills.length - 1))) / 2;
  pills.forEach((p, i) => {
    const px = startX + i * (pillW + gap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    drawRoundedRect(ctx, px, 468, pillW, 82, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px "Barlow Condensed", sans-serif';
    ctx.fillText(p.val, px + pillW / 2, 500);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "Space Grotesk", sans-serif';
    ctx.fillText(p.lbl, px + pillW / 2, 530);
  });

  // Pie de página
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STRIKE11 · TEMPORADA 2026/27 · asilper86.github.io/strike11', W / 2, H - 46);

  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), 'image/png', 0.95);
  });
}

export async function shareMatchCard(options) {
  const blob = await generateMatchShareBlob(options);
  if (!blob) return { ok: false, method: 'error' };
  const fileName = `strike11-${options.homeTeam?.abbr || 'match'}-${options.awayTeam?.abbr || 'end'}.png`.toLowerCase();

  try {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `STRIKE11: ${options.homeTeam?.name} ${options.homeGoals}-${options.awayGoals} ${options.awayTeam?.name}`,
        text: options.trophyTitle
          ? `🏆 ¡Campeón en STRIKE11! ${options.trophyTitle}`
          : `⚽ ${options.homeTeam?.name} ${options.homeGoals}-${options.awayGoals} ${options.awayTeam?.name} en STRIKE11`,
        files: [file]
      });
      return { ok: true, method: 'share' };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return { ok: false, method: 'cancelled' };
  }

  // Fallback: descarga directa de la imagen PNG
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, method: 'download' };
}
