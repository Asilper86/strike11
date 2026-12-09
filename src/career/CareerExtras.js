import { TEAM_MAP, LEAGUES } from '../data/index.js';
import { computeStandings, formatSeasonLabel } from './Simulation.js';
import { findDerbyInfo } from '../data/derbies.js';

/**
 * Extras profundos de Modo Carrera:
 * - Gráfica de Evolución de Posición por jornada
 * - Racha de últimos 5 partidos (G-E-P) e Historial Cara a Cara (H2H)
 * - 3 Misiones de Directiva por temporada con recompensas (+M€ y Confianza)
 * - Personalización del Estadio (césped, color de redes y espectáculo local)
 * - Muro de Récords Históricos de Carrera
 */

export const TURF_PATTERNS = [
  { id: 'stripes', icon: '🟩', name: 'Franjas Clásicas', desc: 'Corte horizontal tradicional europeo' },
  { id: 'checkers', icon: '🏁', name: 'Cuadros Premier', desc: 'Tablero ajedrezado de alta precisión' },
  { id: 'circles', icon: '🎯', name: 'Círculos Concéntricos', desc: 'Anillos espectaculares desde el punto de penalti' }
];

export const NET_STYLES = [
  { id: 'white', icon: '🥅', name: 'Blanco Oficial', desc: 'Red profesional clásica de gran visibilidad', requiresTrophy: false },
  { id: 'club', icon: '🎨', name: 'Colores del Club', desc: 'Teñida con el color principal de tu equipo', requiresTrophy: false },
  { id: 'gold', icon: '🏆', name: 'Oro de Campeón', desc: 'Red dorada exclusiva (gana 1 título en Carrera)', requiresTrophy: true }
];

export const HOME_SHOW_OPTIONS = [
  { id: 'auto', icon: '🎲', name: 'Automático', desc: 'El estadio varía el espectáculo cada jornada' },
  { id: 'tifoMosaic', icon: '🏟️', name: 'Mosaico Gigante', desc: 'Tifo con los colores de tu club en la grada' },
  { id: 'flares', icon: '🔥', name: 'Bengalas y Fuego', desc: 'Caldera encendida y pirotecnia en cada gol' },
  { id: 'laserShow', icon: '⚡', name: 'Show de Láseres', desc: 'Haces de luz nocturnos tipo gran final' },
  { id: 'tickerTape', icon: '🎊', name: 'Lluvia de Papelillos', desc: 'Recibimiento clásico con confeti y bufandas' }
];

export function hasAnyCareerTrophy(career) {
  if (!career) return false;
  if ((career.seasonSupercupTrophies?.length || 0) > 0) return true;
  return Array.isArray(career.history) && career.history.some(h => (h.trophies?.length || 0) > 0);
}

export function ensureCareerExtrasState(career) {
  if (!career) return;

  if (!Array.isArray(career.positionHistory)) {
    career.positionHistory = [];
    // Sembrar punto actual si ya hay jornadas jugadas
    const lgId = career.userLeague;
    const played = career.roundsPlayed?.[lgId] || 0;
    if (played > 0 && career.rosters?.[lgId] && career.schedules?.[lgId]) {
      const tbl = computeStandings(career.rosters[lgId], career.schedules[lgId]);
      const pos = tbl.findIndex(r => r.id === career.userTeamId) + 1;
      if (pos > 0) career.positionHistory.push({ round: played, pos, total: tbl.length });
    }
  }

  if (!career.h2h || typeof career.h2h !== 'object') {
    career.h2h = {};
  }

  if (!career.stadiumCustom || typeof career.stadiumCustom !== 'object') {
    career.stadiumCustom = { turfPattern: 'stripes', netStyle: 'white', homeShow: 'auto' };
  }

  if (!career.records || typeof career.records !== 'object') {
    const hist = Array.isArray(career.history) ? career.history : [];
    const t1Count = hist.filter(h => LEAGUES[h.userLeague]?.tier === 1).length + (LEAGUES[career.userLeague]?.tier === 1 ? 1 : 0);
    const t2Count = hist.filter(h => LEAGUES[h.userLeague]?.tier === 2).length + (LEAGUES[career.userLeague]?.tier === 2 ? 1 : 0);
    career.records = {
      currentUnbeaten: 0,
      bestUnbeaten: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      longestShootoutKicks: 0,
      longestShootoutLabel: '',
      biggestWinDiff: 0,
      biggestWinLabel: '',
      fastestShotKmh: career.managerStats?.bestKmh || 0,
      finalsPlayed: 0,
      finalsWon: 0,
      seasonsTier1: t1Count,
      seasonsTier2: t2Count
    };
  }

  if (!Array.isArray(career.seasonMissions) || career.seasonMissions.length === 0) {
    career.seasonMissions = generateSeasonMissions(career);
  }
}

/* ==================== 1. GRÁFICA DE EVOLUCIÓN DE POSICIÓN ==================== */

export function recordLeaguePositionSnapshot(career) {
  if (!career) return;
  ensureCareerExtrasState(career);
  const lgId = career.userLeague;
  const played = career.roundsPlayed?.[lgId] || 0;
  if (played <= 0) return;
  const tbl = computeStandings(career.rosters[lgId], career.schedules[lgId]);
  const pos = tbl.findIndex(r => r.id === career.userTeamId) + 1;
  if (pos <= 0) return;
  const existingIdx = career.positionHistory.findIndex(p => p.round === played);
  const entry = { round: played, pos, total: tbl.length };
  if (existingIdx >= 0) career.positionHistory[existingIdx] = entry;
  else career.positionHistory.push(entry);
  career.positionHistory.sort((a, b) => a.round - b.round);
}

export function renderPositionChartHTML(career) {
  if (!career) return '';
  ensureCareerExtrasState(career);
  const lg = LEAGUES[career.userLeague];
  const pts = career.positionHistory || [];
  const totalTeams = lg?.teamCount || 20;
  const totalRounds = career.schedules?.[career.userLeague]?.length || 19;

  if (!pts.length) {
    return `
      <div class="evo-chart-card">
        <div class="evo-chart-head">
          <div>
            <span class="section-kicker" style="margin-bottom:1px;">Temporada ${formatSeasonLabel(career.seasonYear)}</span>
            <div class="heatmap-title">📈 Evolución en ${lg?.shortName || 'Liga'}</div>
          </div>
          <span class="hm-pill hm-pill-fire">J0 / ${totalRounds}</span>
        </div>
        <p style="color:var(--muted);font-size:0.78rem;margin:8px 0 2px;">Juega tu primera jornada de liga para ver la curva de evolución de posición del club.</p>
      </div>`;
  }

  const W = 540;
  const H = 166;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxR = Math.max(totalRounds, pts[pts.length - 1].round, 5);
  const xFor = r => padL + ((r - 1) / Math.max(1, maxR - 1)) * plotW;
  const yFor = pos => padT + ((pos - 1) / Math.max(1, totalTeams - 1)) * plotH;

  // Zonas visuales (Champions / Ascenso arriba, Descenso abajo)
  const topZoneCount = lg?.tier === 1 ? (lg.uclSpots || 4) : (lg?.directPromo || 2);
  const relCount = lg?.relegationCount || 3;
  const topBandH = Math.max(8, yFor(topZoneCount + 0.5) - padT);
  const relTopY = yFor(totalTeams - relCount + 0.5);
  const relBandH = Math.max(8, padT + plotH - relTopY);

  const coords = pts.map(p => ({ x: xFor(p.round), y: yFor(p.pos), ...p }));
  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = coords.length > 1
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';

  const bestPos = Math.min(...pts.map(p => p.pos));
  const curPos = pts[pts.length - 1].pos;
  const yTicks = [1, Math.round(totalTeams * 0.35), Math.round(totalTeams * 0.7), totalTeams];

  return `
    <div class="evo-chart-card">
      <div class="evo-chart-head">
        <div>
          <span class="section-kicker" style="margin-bottom:1px;">Temporada ${formatSeasonLabel(career.seasonYear)}</span>
          <div class="heatmap-title">📈 Evolución en ${lg?.shortName || 'Liga'}</div>
        </div>
        <div class="hm-totals-pills">
          <span class="hm-pill hm-pill-fire">Actual: ${curPos}º</span>
          <span class="hm-pill hm-pill-gold">Mejor: ${bestPos}º</span>
        </div>
      </div>
      <div class="evo-svg-wrap">
        <svg viewBox="0 0 ${W} ${H}" class="evo-svg" role="img" aria-label="Evolución de posición por jornada">
          <defs>
            <linearGradient id="evoAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ff4d1c" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#ff4d1c" stop-opacity="0.02"/>
            </linearGradient>
          </defs>
          <rect x="${padL}" y="${padT}" width="${plotW}" height="${topBandH.toFixed(1)}" fill="rgba(34,197,94,0.09)"/>
          <rect x="${padL}" y="${relTopY.toFixed(1)}" width="${plotW}" height="${relBandH.toFixed(1)}" fill="rgba(239,68,68,0.10)"/>
          ${yTicks.map(t => {
            const yy = yFor(t).toFixed(1);
            return `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3"/>
                    <text x="${padL - 6}" y="${(Number(yy) + 3).toFixed(1)}" text-anchor="end" fill="#94a3b8" font-size="9.5" font-weight="700">${t}º</text>`;
          }).join('')}
          ${areaPath ? `<path d="${areaPath}" fill="url(#evoAreaGrad)"/>` : ''}
          ${coords.length > 1 ? `<path d="${linePath}" fill="none" stroke="#ff6a2b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
          ${coords.map((c, idx) => {
            const isLast = idx === coords.length - 1;
            return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isLast ? 4.8 : 2.8}" fill="${isLast ? '#facc15' : '#ff4d1c'}" stroke="#09090c" stroke-width="1.5">
              <title>J${c.round}: ${c.pos}º</title>
            </circle>`;
          }).join('')}
          <text x="${padL}" y="${H - 6}" fill="#94a3b8" font-size="9" font-weight="700">J1</text>
          <text x="${(padL + plotW * 0.5).toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#94a3b8" font-size="9" font-weight="700">J${Math.round(maxR * 0.5)}</text>
          <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="#94a3b8" font-size="9" font-weight="700">J${maxR}</text>
        </svg>
      </div>
    </div>`;
}

/* ==================== 2. RACHA ÚLTIMOS 5 & CARA A CARA (H2H) ==================== */

export function getTeamRecentForm(schedule, teamId, limit = 5) {
  if (!Array.isArray(schedule)) return [];
  const res = [];
  for (const round of schedule) {
    if (!Array.isArray(round)) continue;
    for (const m of round) {
      if (!m || !m.played) continue;
      if (m.home === teamId) {
        res.push(m.homeGoals > m.awayGoals ? 'W' : m.homeGoals < m.awayGoals ? 'L' : 'D');
      } else if (m.away === teamId) {
        res.push(m.awayGoals > m.homeGoals ? 'W' : m.awayGoals < m.homeGoals ? 'L' : 'D');
      }
    }
  }
  return res.slice(-limit);
}

export function renderFormDotsHTML(form = []) {
  if (!form.length) return '<span class="form-empty">—</span>';
  const lbl = { W: 'G', D: 'E', L: 'P' };
  return `<span class="form-dots-row">${form.map(r => `<span class="form-dot f-${r.toLowerCase()}" title="${r === 'W' ? 'Victoria' : r === 'D' ? 'Empate' : 'Derrota'}">${lbl[r] || r}</span>`).join('')}</span>`;
}

export function recordHeadToHead(career, rivalId, userGoals, rivalGoals, compLabel = '') {
  if (!career || !rivalId) return;
  ensureCareerExtrasState(career);
  const cur = career.h2h[rivalId] || { played: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, lastScore: '', lastComp: '' };
  cur.played++;
  cur.gf += userGoals;
  cur.ga += rivalGoals;
  if (userGoals > rivalGoals) cur.wins++;
  else if (userGoals < rivalGoals) cur.losses++;
  else cur.draws++;
  cur.lastScore = `${userGoals}-${rivalGoals}`;
  cur.lastComp = compLabel || '';
  career.h2h[rivalId] = cur;
}

/* ==================== 3. MISIONES DE DIRECTIVA POR TEMPORADA ==================== */

export function generateSeasonMissions(career) {
  const lg = LEAGUES[career?.userLeague];
  const isTier1 = lg?.tier === 1;
  const pool = [
    {
      id: 'm_win_streak',
      icon: '🔥',
      title: 'Racha Imparable',
      desc: 'Encadena 3 victorias seguidas en cualquier competición',
      target: 3,
      progress: 0,
      rewardBudget: 3.5,
      rewardBoard: 8,
      claimed: false
    },
    {
      id: 'm_panenka_goals',
      icon: '🎩',
      title: 'Clase desde los 11 Metros',
      desc: 'Marca 2 goles a lo Panenka esta temporada',
      target: 2,
      progress: 0,
      rewardBudget: 3.0,
      rewardBoard: 6,
      claimed: false
    },
    {
      id: 'm_top_corners',
      icon: '🎯',
      title: 'Cirujano de Escuadras',
      desc: 'Clava 3 disparos en la escuadra esta temporada',
      target: 3,
      progress: 0,
      rewardBudget: 3.5,
      rewardBoard: 7,
      claimed: false
    },
    {
      id: 'm_keeper_saves',
      icon: '🧤',
      title: 'Cerrojo bajo Palos',
      desc: 'Suma 10 paradas con tu portero durante el curso',
      target: 10,
      progress: 0,
      rewardBudget: 4.0,
      rewardBoard: 8,
      claimed: false
    },
    {
      id: 'm_cup_euro_wins',
      icon: isTier1 ? '⭐' : '👑',
      title: isTier1 ? 'Noches de Gloria' : 'Matagigantes de Copa',
      desc: isTier1 ? 'Gana 2 partidos de Copa Nacional o Europa' : 'Gana 2 eliminatorias de Copa o Playoff',
      target: 2,
      progress: 0,
      rewardBudget: 4.5,
      rewardBoard: 10,
      claimed: false
    },
    {
      id: 'm_goals_season',
      icon: '⚽',
      title: 'Máquina de Penaltis',
      desc: 'Anota 25 goles en partidos oficiales esta temporada',
      target: 25,
      progress: 0,
      rewardBudget: 3.5,
      rewardBoard: 6,
      claimed: false
    }
  ];

  // Elegir 3 misiones variadas según año de temporada
  const seed = (career?.seasonYear || 2026) % pool.length;
  const picked = [];
  for (let i = 0; i < 3; i++) {
    picked.push({ ...pool[(seed + i * 2) % pool.length] });
  }
  return picked;
}

export function updateCareerExtrasAfterMatch(career, {
  rivalId,
  userGoals,
  rivalGoals,
  source,
  compLabel = '',
  stats = {},
  totalKicksInMatch = 10,
  isFinal = false
}) {
  if (!career) return { completedMissions: [] };
  ensureCareerExtrasState(career);

  const won = userGoals > rivalGoals;
  const drew = userGoals === rivalGoals;
  const rivalTeam = TEAM_MAP[rivalId];
  const userTeam = TEAM_MAP[career.userTeamId];

  // 1. Head-to-Head
  recordHeadToHead(career, rivalId, userGoals, rivalGoals, compLabel);

  // 2. Récords históricos
  const rec = career.records;
  if (won) {
    rec.currentWinStreak = (rec.currentWinStreak || 0) + 1;
    rec.currentUnbeaten = (rec.currentUnbeaten || 0) + 1;
    if (rec.currentWinStreak > (rec.bestWinStreak || 0)) rec.bestWinStreak = rec.currentWinStreak;
    if (rec.currentUnbeaten > (rec.bestUnbeaten || 0)) rec.bestUnbeaten = rec.currentUnbeaten;
    const diff = userGoals - rivalGoals;
    if (diff > (rec.biggestWinDiff || 0)) {
      rec.biggestWinDiff = diff;
      rec.biggestWinLabel = `${userGoals}-${rivalGoals} vs ${rivalTeam?.abbr || rivalId}`;
    }
    if (totalKicksInMatch > (rec.longestShootoutKicks || 0)) {
      rec.longestShootoutKicks = totalKicksInMatch;
      rec.longestShootoutLabel = `${userGoals}-${rivalGoals} vs ${rivalTeam?.abbr || rivalId}`;
    }
  } else if (drew) {
    rec.currentWinStreak = 0;
    rec.currentUnbeaten = (rec.currentUnbeaten || 0) + 1;
    if (rec.currentUnbeaten > (rec.bestUnbeaten || 0)) rec.bestUnbeaten = rec.currentUnbeaten;
  } else {
    rec.currentWinStreak = 0;
    rec.currentUnbeaten = 0;
  }

  if ((stats.maxShotKmh || 0) > (rec.fastestShotKmh || 0)) {
    rec.fastestShotKmh = stats.maxShotKmh;
  }
  if (isFinal) {
    rec.finalsPlayed = (rec.finalsPlayed || 0) + 1;
    if (won) rec.finalsWon = (rec.finalsWon || 0) + 1;
  }

  // 3. Misiones de Directiva
  const completedMissions = [];
  for (const m of career.seasonMissions || []) {
    if (m.claimed) continue;
    if (m.id === 'm_win_streak') {
      m.progress = Math.max(m.progress, rec.currentWinStreak);
    } else if (m.id === 'm_panenka_goals') {
      m.progress += (stats.panenkaGoals || 0);
    } else if (m.id === 'm_top_corners') {
      m.progress += (stats.topCorners || 0);
    } else if (m.id === 'm_keeper_saves') {
      m.progress += (stats.userSaves || 0);
    } else if (m.id === 'm_cup_euro_wins') {
      if (won && (source === 'career_cup' || source === 'career_europe' || source === 'career_playoff' || source === 'career_supercup')) {
        m.progress += 1;
      }
    } else if (m.id === 'm_goals_season') {
      m.progress += userGoals;
    }

    if (m.progress >= m.target) {
      m.progress = m.target;
      m.claimed = true;
      career.clubBudget = Number(((career.clubBudget || 0) + m.rewardBudget).toFixed(1));
      if (career.clubPulse) {
        career.clubPulse.board = Math.min(100, (career.clubPulse.board || 70) + m.rewardBoard);
      }
      completedMissions.push(m);
    }
  }

  // 4. Si fue partido de liga, guardar punto en la gráfica de evolución
  if (source === 'career_league') {
    recordLeaguePositionSnapshot(career);
  }

  // Detectar derbi solo para info auxiliar
  const derby = findDerbyInfo(userTeam?.id, rivalTeam?.id);
  return { completedMissions, derby };
}

export function renderMissionsStripHTML(career) {
  if (!career) return '';
  ensureCareerExtrasState(career);
  const missions = career.seasonMissions || [];
  if (!missions.length) return '';
  const doneCount = missions.filter(m => m.claimed).length;

  return `
    <div class="missions-panel">
      <div class="missions-panel-head">
        <span class="field-label" style="margin:0;">🎯 Misiones de Directiva (${doneCount}/${missions.length})</span>
        <span class="missions-hint">Recompensas en presupuesto + confianza</span>
      </div>
      <div class="missions-grid">
        ${missions.map(m => {
          const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
          return `
            <div class="mission-card ${m.claimed ? 'is-done' : ''}">
              <div class="mission-top">
                <strong>${m.icon} ${m.title}</strong>
                <span class="mission-reward">${m.claimed ? '✓ Cobrado' : `+${m.rewardBudget.toFixed(1)} M€`}</span>
              </div>
              <small>${m.desc}</small>
              <div class="mission-prog-row">
                <div class="pulse-track" style="flex:1;"><div class="pulse-fill" style="width:${pct}%;background:${m.claimed ? '#22c55e' : 'linear-gradient(90deg,#ff4d1c,#facc15)'};"></div></div>
                <span>${m.progress}/${m.target}</span>
              </div>
            </div>`;
        }).join('')}
      </div>
    </div>`;
}

/* ==================== 4. MURO DE RÉCORDS HISTÓRICOS ==================== */

export function renderRecordsWallHTML(career) {
  if (!career) return '';
  ensureCareerExtrasState(career);
  const r = career.records;
  const bestKmh = Math.max(r.fastestShotKmh || 0, career.managerStats?.bestKmh || 0);
  const finalsStr = r.finalsPlayed > 0 ? `${r.finalsWon}G / ${r.finalsPlayed}` : '0';

  return `
    <div class="records-wall-card">
      <div class="evo-chart-head" style="margin-bottom:8px;">
        <div>
          <span class="section-kicker" style="margin-bottom:1px;">Salón de la Fama</span>
          <div class="heatmap-title">🏆 Muro de Récords de Carrera</div>
        </div>
        <span class="hm-pill hm-pill-gold">${r.seasonsTier1}T en 1ª · ${r.seasonsTier2}T en 2ª</span>
      </div>
      <div class="records-grid">
        <div class="record-tile">
          <span class="record-ico">🔥</span>
          <strong>${r.bestWinStreak || 0}</strong>
          <small>Mejor Racha Victorias</small>
        </div>
        <div class="record-tile">
          <span class="record-ico">🛡️</span>
          <strong>${r.bestUnbeaten || 0}</strong>
          <small>Partidos Invicto</small>
        </div>
        <div class="record-tile">
          <span class="record-ico">⚡</span>
          <strong>${bestKmh > 0 ? `${bestKmh} km/h` : '--'}</strong>
          <small>Disparo Más Potente</small>
        </div>
        <div class="record-tile">
          <span class="record-ico">🎯</span>
          <strong>${r.biggestWinLabel || '--'}</strong>
          <small>Mayor Victoria</small>
        </div>
        <div class="record-tile">
          <span class="record-ico">⏱️</span>
          <strong>${r.longestShootoutKicks > 0 ? `${r.longestShootoutKicks} tiros` : '--'}</strong>
          <small>${r.longestShootoutLabel || 'Tanda Más Larga'}</small>
        </div>
        <div class="record-tile">
          <span class="record-ico">👑</span>
          <strong>${finalsStr}</strong>
          <small>Balance en Finales</small>
        </div>
      </div>
    </div>`;
}
