import { LEAGUES, TEAM_MAP } from '../data/index.js';

export function formatSeasonLabel(yearStart) {
  return `${yearStart}/${String((yearStart + 1) % 100).padStart(2, '0')}`;
}

export function shuffleArray(arr) {
  const list = [...arr];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * Generador round-robin (sistema Berger) para ligas de tamaño par (18, 20, 22 o 24 equipos)
 */
export function generateSchedule(teamIds, doubleRound = false) {
  const list = shuffleArray(teamIds);
  const n = list.length;
  const rounds = [];
  const arr = [...list];
  const half = n / 2;

  for (let r = 0; r < n - 1; r++) {
    const matches = [];
    for (let i = 0; i < half; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      const flip = (r + i) % 2 === 1;
      matches.push({
        home: flip ? t2 : t1,
        away: flip ? t1 : t2,
        homeGoals: null,
        awayGoals: null,
        played: false
      });
    }
    rounds.push(matches);
    arr.splice(1, 0, arr.pop());
  }

  if (doubleRound) {
    const second = rounds.map(rm =>
      rm.map(m => ({
        home: m.away,
        away: m.home,
        homeGoals: null,
        awayGoals: null,
        played: false
      }))
    );
    return [...rounds, ...second];
  }
  return rounds;
}

/**
 * Simula una tanda de penaltis ponderada por valoración de ambos clubes + factor local
 */
export function simulatePenaltyMatch(homeId, awayId, suddenDeath = false) {
  const h = TEAM_MAP[homeId];
  const a = TEAM_MAP[awayId];
  const hr = h ? h.rating : 76;
  const ar = a ? a.rating : 76;

  // Diferencia de nivel real: clubes élite y favoritos mantienen un ritmo de puntos exigente
  const hp = Math.min(0.92, Math.max(0.54, 0.75 + (hr - ar) * 0.0095 + 0.018));
  const ap = Math.min(0.91, Math.max(0.52, 0.74 + (ar - hr) * 0.0095));

  let hg = 0;
  let ag = 0;
  for (let i = 0; i < 5; i++) {
    if (Math.random() < hp) hg++;
    if (Math.random() < ap) ag++;
  }

  if (suddenDeath) {
    let guard = 0;
    while (hg === ag && guard < 24) {
      if (Math.random() < hp) hg++;
      if (Math.random() < ap) ag++;
      guard++;
    }
    if (hg === ag) {
      if (Math.random() < 0.5) hg++;
      else ag++;
    }
  }
  return { homeGoals: hg, awayGoals: ag };
}

/**
 * Calcula la clasificación de una liga o grupo
 */
export function computeStandings(teamIds, schedule) {
  const rows = {};
  teamIds.forEach(id => {
    rows[id] = {
      id,
      team: TEAM_MAP[id],
      pj: 0, g: 0, e: 0, p: 0,
      gf: 0, gc: 0, dg: 0, pts: 0
    };
  });

  schedule.forEach(round => {
    round.forEach(m => {
      if (!m.played) return;
      const hr = rows[m.home];
      const ar = rows[m.away];
      if (!hr || !ar) return;
      hr.pj++; ar.pj++;
      hr.gf += m.homeGoals; hr.gc += m.awayGoals;
      ar.gf += m.awayGoals; ar.gc += m.homeGoals;
      if (m.homeGoals > m.awayGoals) {
        hr.g++; hr.pts += 3; ar.p++;
      } else if (m.homeGoals < m.awayGoals) {
        ar.g++; ar.pts += 3; hr.p++;
      } else {
        hr.e++; ar.e++; hr.pts += 1; ar.pts += 1;
      }
    });
  });

  return Object.values(rows)
    .map(r => {
      r.dg = r.gf - r.gc;
      return r;
    })
    .sort((a, b) =>
      b.pts - a.pts ||
      b.dg - a.dg ||
      b.gf - a.gf ||
      a.team.name.localeCompare(b.team.name, 'es')
    );
}

/**
 * Zonas de clasificación tanto para 1ª División (Europa/Descenso) como para 2ª División (Ascenso/Playoff)
 */
export function getLeagueZoneInfo(leagueId, pos) {
  const lg = LEAGUES[leagueId];
  if (!lg) return { cls: '', label: 'Permanencia' };

  if (lg.tier === 1) {
    const uclEnd = lg.uclSpots;
    const uelEnd = uclEnd + lg.uelSpots;
    const ueclEnd = uelEnd + lg.ueclSpots;
    const relStart = lg.teamCount - lg.relegationCount + 1;

    if (pos <= uclEnd) return { cls: 'z-champions', label: 'Champions League' };
    if (pos <= uelEnd) return { cls: 'z-europa', label: 'Europa League' };
    if (pos <= ueclEnd) return { cls: 'z-conference', label: 'Conference League' };
    if (pos >= relStart) return { cls: 'z-relegation', label: 'Descenso a 2ª' };
    return { cls: '', label: 'Permanencia' };
  }

  // 2ª División
  const directEnd = lg.directPromo || 2;
  const poEnd = directEnd + (lg.playoffSpots || 4);
  const relStart = lg.teamCount - (lg.relegationCount || 3) + 1;

  if (pos <= directEnd) return { cls: 'z-promo', label: 'Ascenso directo a 1ª' };
  if (pos <= poEnd) return { cls: 'z-playoff', label: 'Playoff de Ascenso' };
  if (pos >= relStart) return { cls: 'z-relegation', label: 'Zona baja' };
  return { cls: '', label: 'Media tabla' };
}
