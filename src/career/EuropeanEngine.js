import {
  TEAM_MAP,
  CLUBS_BY_LEAGUE,
  LEAGUES,
  LEAGUE_ORDER,
  EUROPEAN_COMPETITIONS
} from '../data/index.js';
import { shuffleArray, simulatePenaltyMatch, computeStandings } from './Simulation.js';

/**
 * Etapas ordenadas de cada Competición Europea UEFA (16 equipos -> 4 Grupos de 4 -> Cuartos -> Semis -> Final)
 */
export const EURO_STAGES = ['group_1', 'group_2', 'group_3', 'qf', 'sf', 'final'];

export const EURO_STAGE_LABELS = {
  group_1: 'Fase de Grupos · J1',
  group_2: 'Fase de Grupos · J2',
  group_3: 'Fase de Grupos · J3',
  qf: 'Cuartos de Final',
  sf: 'Semifinales',
  final: 'Gran Final',
  finished: 'Finalizada'
};

/**
 * Crea un torneo europeo completo con 16 clubes (4 grupos de 4) o 24 clubes (6 grupos de 4) con cabezas de serie
 */
export function createEuropeanTournament(compId, teamIds) {
  const uniqueIds = [...new Set((teamIds || []).filter(id => Boolean(TEAM_MAP[id])))];
  const targetSize = uniqueIds.length >= 24 ? 24 : 16;
  const groupCount = targetSize / 4; // 6 para 24 clubes (UCL), 4 para 16 clubes (UEL/UECL)

  // Relleno de seguridad si llegaran menos equipos de los esperados
  if (uniqueIds.length < targetSize) {
    const fallback = Object.keys(TEAM_MAP)
      .filter(id => !uniqueIds.includes(id) && !TEAM_MAP[id]?.isNational)
      .sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75));
    while (uniqueIds.length < targetSize && fallback.length) {
      uniqueIds.push(fallback.shift());
    }
  }
  const finalIds = uniqueIds.slice(0, targetSize);

  // Ordenar por rating para crear 4 bombos equilibrados
  const sorted = [...finalIds].sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75));
  const pots = [
    shuffleArray(sorted.slice(0, groupCount)),
    shuffleArray(sorted.slice(groupCount, groupCount * 2)),
    shuffleArray(sorted.slice(groupCount * 2, groupCount * 3)),
    shuffleArray(sorted.slice(groupCount * 3, groupCount * 4))
  ];

  const groupNames = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, groupCount);
  const groups = groupNames.map((name, idx) => {
    const teams = [pots[0][idx], pots[1][idx], pots[2][idx], pots[3][idx]];
    // 3 jornadas exactas por grupo con localías equilibradas (2L/1V o 1L/2V)
    const rounds = [
      [
        { home: teams[0], away: teams[3], homeGoals: null, awayGoals: null, played: false },
        { home: teams[1], away: teams[2], homeGoals: null, awayGoals: null, played: false }
      ],
      [
        { home: teams[2], away: teams[0], homeGoals: null, awayGoals: null, played: false },
        { home: teams[3], away: teams[1], homeGoals: null, awayGoals: null, played: false }
      ],
      [
        { home: teams[0], away: teams[1], homeGoals: null, awayGoals: null, played: false },
        { home: teams[2], away: teams[3], homeGoals: null, awayGoals: null, played: false }
      ]
    ];
    return { name, teams, rounds };
  });

  return {
    compId,
    teams: [...finalIds],
    groups,
    stageIndex: 0, // 0..5 -> EURO_STAGES, 6 -> finished
    qf: null,
    sf: null,
    final: null,
    champion: null
  };
}

export function getTournamentStage(tourney) {
  if (!tourney) return 'finished';
  return tourney.stageIndex >= EURO_STAGES.length ? 'finished' : EURO_STAGES[tourney.stageIndex];
}

export function getGroupStandings(group) {
  return computeStandings(group.teams, group.rounds);
}

function sortGroupRows(a, b) {
  return b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || a.team.name.localeCompare(b.team.name, 'es');
}

/**
 * Devuelve el conjunto de IDs de los 2 mejores segundos (solo relevante en formato de 6 grupos / 24 equipos)
 */
export function getBestRunnersUpIds(tourney) {
  if (!tourney || !tourney.groups || tourney.groups.length !== 6) return new Set();
  const runners = tourney.groups
    .map(g => {
      const st = getGroupStandings(g);
      return { ...st[1], groupName: g.name };
    })
    .sort(sortGroupRows);
  return new Set(runners.slice(0, 2).map(r => r.id));
}

/**
 * Construye los cruces de Cuartos de Final una vez terminada la Fase de Grupos
 * - 4 grupos (16 equipos): pasan los 2 primeros de cada grupo (1A v 2B, 1C v 2D, 1B v 2A, 1D v 2C)
 * - 6 grupos (24 equipos): pasan los 6 campeones de grupo + los 2 mejores segundos
 */
function buildQuarterFinals(tourney) {
  const st = tourney.groups.map(g => ({ name: g.name, rows: getGroupStandings(g) }));

  if (tourney.groups.length === 4) {
    tourney.qf = [
      { home: st[0].rows[0].id, away: st[1].rows[1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: st[2].rows[0].id, away: st[3].rows[1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: st[1].rows[0].id, away: st[0].rows[1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: st[3].rows[0].id, away: st[2].rows[1].id, homeGoals: null, awayGoals: null, played: false, winner: null }
    ];
    return;
  }

  // 6 grupos -> 6 líderes + 2 mejores segundos = 8 cuartofinalistas
  const winners = st.map(g => ({ ...g.rows[0], groupName: g.name })).sort(sortGroupRows);
  const runners = st.map(g => ({ ...g.rows[1], groupName: g.name })).sort(sortGroupRows);
  const topSeeds = winners.slice(0, 4);
  const challengers = [winners[4], winners[5], runners[0], runners[1]];

  // Emparejar evitando cruces del mismo grupo siempre que sea posible
  const remaining = [...challengers];
  const pairs = topSeeds.map(seed => {
    let pickIdx = remaining.findIndex(c => c.groupName !== seed.groupName);
    if (pickIdx < 0) pickIdx = 0;
    const opp = remaining.splice(pickIdx, 1)[0];
    return {
      home: seed.id,
      away: opp.id,
      homeGoals: null,
      awayGoals: null,
      played: false,
      winner: null
    };
  });
  tourney.qf = pairs;
}

function buildSemiFinals(tourney) {
  tourney.sf = [
    { home: tourney.qf[0].winner, away: tourney.qf[1].winner, homeGoals: null, awayGoals: null, played: false, winner: null },
    { home: tourney.qf[2].winner, away: tourney.qf[3].winner, homeGoals: null, awayGoals: null, played: false, winner: null }
  ];
}

function buildFinal(tourney) {
  tourney.final = {
    home: tourney.sf[0].winner,
    away: tourney.sf[1].winner,
    homeGoals: null,
    awayGoals: null,
    played: false,
    winner: null
  };
}

/**
 * Devuelve la lista de partidos de la etapa actual de un torneo europeo
 */
export function getCurrentStageMatches(tourney) {
  const stage = getTournamentStage(tourney);
  if (stage === 'finished') return [];
  if (stage.startsWith('group_')) {
    const rIdx = Number(stage.split('_')[1]) - 1;
    const all = [];
    tourney.groups.forEach(g => {
      g.rounds[rIdx].forEach(m => all.push({ ...m, groupName: g.name, ref: m }));
    });
    return all;
  }
  if (stage === 'qf' && tourney.qf) return tourney.qf.map(m => ({ ...m, ref: m }));
  if (stage === 'sf' && tourney.sf) return tourney.sf.map(m => ({ ...m, ref: m }));
  if (stage === 'final' && tourney.final) return [{ ...tourney.final, ref: tourney.final }];
  return [];
}

/**
 * Busca si `teamId` tiene un partido pendiente en la etapa actual del torneo
 */
export function findTeamMatchInCurrentStage(tourney, teamId) {
  if (!tourney || !teamId) return null;
  const stage = getTournamentStage(tourney);
  if (stage === 'finished') return null;

  const matches = getCurrentStageMatches(tourney);
  const found = matches.find(m => !m.played && (m.home === teamId || m.away === teamId));
  if (!found) return null;

  return {
    compId: tourney.compId,
    compInfo: EUROPEAN_COMPETITIONS[tourney.compId],
    stage,
    stageLabel: EURO_STAGE_LABELS[stage],
    groupName: found.groupName || null,
    isKnockout: !stage.startsWith('group_'),
    match: found.ref
  };
}

/**
 * Resuelve la etapa actual completa del torneo (aplicando un resultado opcional del usuario y simulando el resto)
 * y avanza automáticamente el cuadro a la siguiente ronda.
 */
export function resolveEuropeanStage(tourney, userMatchResult = null) {
  const stage = getTournamentStage(tourney);
  if (stage === 'finished') return [];

  const isKnockout = !stage.startsWith('group_');
  const stageMatches = getCurrentStageMatches(tourney);
  const resultsSummary = [];

  stageMatches.forEach(item => {
    const m = item.ref;
    if (
      userMatchResult &&
      m.home === userMatchResult.homeId &&
      m.away === userMatchResult.awayId
    ) {
      m.homeGoals = userMatchResult.homeGoals;
      m.awayGoals = userMatchResult.awayGoals;
      m.played = true;
      if (isKnockout) m.winner = m.homeGoals > m.awayGoals ? m.home : m.away;
    } else if (!m.played) {
      const sim = simulatePenaltyMatch(m.home, m.away, isKnockout);
      m.homeGoals = sim.homeGoals;
      m.awayGoals = sim.awayGoals;
      m.played = true;
      if (isKnockout) m.winner = m.homeGoals > m.awayGoals ? m.home : m.away;
    }
    resultsSummary.push({
      home: m.home,
      away: m.away,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
      groupName: item.groupName || null
    });
  });

  // Avanzar estado y generar llaves eliminatorias
  if (stage === 'group_3') buildQuarterFinals(tourney);
  else if (stage === 'qf') buildSemiFinals(tourney);
  else if (stage === 'sf') buildFinal(tourney);
  else if (stage === 'final') tourney.champion = tourney.final.winner;

  tourney.stageIndex++;
  return resultsSummary;
}

/**
 * Informa del estado real de un club dentro de un torneo europeo (activo, eliminado, campeón, grupo y próximo rival)
 */
export function getTeamEuropeanStatus(tourney, teamId) {
  if (!tourney || !teamId || !tourney.teams.includes(teamId)) {
    return { participating: false, alive: false, label: '' };
  }
  const comp = EUROPEAN_COMPETITIONS[tourney.compId];
  const stage = getTournamentStage(tourney);

  if (tourney.champion === teamId) {
    return { participating: true, alive: true, champion: true, stage: 'finished', label: `🏆 ¡CAMPEÓN DE LA ${comp.name.toUpperCase()}!` };
  }

  const group = tourney.groups.find(g => g.teams.includes(teamId));
  let groupPos = null;
  if (group) {
    const st = getGroupStandings(group);
    groupPos = st.findIndex(r => r.id === teamId) + 1;
  }

  const pending = findTeamMatchInCurrentStage(tourney, teamId);
  if (pending) {
    const rivalId = pending.match.home === teamId ? pending.match.away : pending.match.home;
    const rivalName = TEAM_MAP[rivalId]?.name || 'Rival';
    const where = pending.groupName ? `Grupo ${pending.groupName} (${groupPos}º)` : pending.stageLabel;
    return {
      participating: true,
      alive: true,
      champion: false,
      stage,
      groupName: pending.groupName,
      groupPos,
      nextRivalId: rivalId,
      label: `${comp.icon} En carrera (${where}) · Siguiente duelo: vs ${rivalName}`
    };
  }

  // No tiene partido en la etapa actual -> fue eliminado
  let elimWhere = 'Fase de Grupos';
  if (tourney.final && (tourney.final.home === teamId || tourney.final.away === teamId)) {
    elimWhere = 'Gran Final (Subcampeón)';
  } else if (tourney.sf && tourney.sf.some(m => m.home === teamId || m.away === teamId)) {
    elimWhere = 'Semifinales';
  } else if (tourney.qf && tourney.qf.some(m => m.home === teamId || m.away === teamId)) {
    elimWhere = 'Cuartos de Final';
  }

  return {
    participating: true,
    alive: false,
    champion: false,
    stage,
    groupName: group?.name || null,
    groupPos,
    label: `Eliminado en ${elimWhere}`
  };
}

/**
 * Calcula los clasificados a UCL (24), UEL (16) y UECL (16) para la siguiente temporada
 * respetando al 100% las plazas de cada 1ª División (4+4+4+4+3 UCL, 2x5 UEL, 1x5 UECL)
 * más la clasificación automática de los campeones vigentes de UCL, UEL y UECL.
 */
export function buildNextSeasonEuropeanSeeds(leagueStandingsMap, { euroChampions = null, cupChampions = null } = {}) {
  const ucl = [];
  const uel = [];
  const uecl = [];
  const used = new Set();

  const pick = (target, id, limit) => {
    if (id && TEAM_MAP[id] && !used.has(id) && target.length < limit) {
      used.add(id);
      target.push(id);
      return true;
    }
    return false;
  };

  // 1. Champions League (24 clubes):
  // - Campeón vigente de UCL y campeón vigente de UEL tienen plaza garantizada en UCL
  if (euroChampions?.ucl) pick(ucl, euroChampions.ucl, 24);
  if (euroChampions?.uel) pick(ucl, euroChampions.uel, 24);

  // - Todas las plazas exactas de Champions de las 5 Grandes Ligas (4+4+4+4+3 = 19)
  LEAGUE_ORDER.forEach(lgId => {
    const lg = LEAGUES[lgId];
    const table = leagueStandingsMap[lgId] || [];
    const spots = lg?.uclSpots ?? 3;
    for (let i = 0; i < spots && i < table.length; i++) {
      pick(ucl, table[i].id, 24);
    }
  });

  // - Resto de Europa fuertes para completar los 24 en UCL
  const euroClubs = shuffleArray(CLUBS_BY_LEAGUE.europe.map(c => c.id))
    .sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75));
  for (const id of euroClubs) {
    if (ucl.length >= 24) break;
    pick(ucl, id, 24);
  }

  // 2. Europa League (16 clubes):
  // - Campeón vigente de Conference League y Campeón de Copa Nacional entran en Europa League
  if (euroChampions?.uecl) pick(uel, euroChampions.uecl, 16);
  if (Array.isArray(cupChampions)) {
    cupChampions.forEach(id => pick(uel, id, 16));
  }

  // - Plazas exactas de Europa League de las 5 Grandes Ligas (2 por liga = 10)
  LEAGUE_ORDER.forEach(lgId => {
    const lg = LEAGUES[lgId];
    const table = leagueStandingsMap[lgId] || [];
    const uelSpots = lg?.uelSpots ?? 2;
    let added = 0;
    for (let i = 0; i < table.length && added < uelSpots; i++) {
      if (!used.has(table[i].id)) {
        if (pick(uel, table[i].id, 16)) added++;
      }
    }
  });
  for (const id of euroClubs) {
    if (uel.length >= 16) break;
    pick(uel, id, 16);
  }

  // 3. Conference League (16 clubes):
  // - Plazas exactas de Conference League de las 5 Grandes Ligas (1 por liga = 5)
  LEAGUE_ORDER.forEach(lgId => {
    const lg = LEAGUES[lgId];
    const table = leagueStandingsMap[lgId] || [];
    const ueclSpots = lg?.ueclSpots ?? 1;
    let added = 0;
    for (let i = 0; i < table.length && added < ueclSpots; i++) {
      if (!used.has(table[i].id)) {
        if (pick(uecl, table[i].id, 16)) added++;
      }
    }
  });
  // - Resto de Europa disponibles
  for (const id of euroClubs) {
    if (uecl.length >= 16) break;
    pick(uecl, id, 16);
  }
  // - Completar hasta 16 con los siguientes mejores clasificados de las 5 Grandes Ligas (sin descendidos)
  let safetyPass = 0;
  while (uecl.length < 16 && safetyPass < 5) {
    for (const lgId of LEAGUE_ORDER) {
      if (uecl.length >= 16) break;
      const lg = LEAGUES[lgId];
      const table = leagueStandingsMap[lgId] || [];
      const maxNonRel = Math.max(1, table.length - (lg?.relegationCount || 3));
      for (let i = 0; i < maxNonRel; i++) {
        if (!used.has(table[i].id)) {
          pick(uecl, table[i].id, 16);
          break;
        }
      }
    }
    safetyPass++;
  }

  return { ucl, uel, uecl };
}

/**
 * Crea un Torneo Europeo Independiente (Modo Copa Europea) incluyendo siempre el club elegido por el usuario
 */
export function createStandaloneEuropeanCup(compId, userTeamId, difficulty = 'pro') {
  const targetSize = compId === 'ucl' ? 24 : 16;
  const needRivals = targetSize - 1;
  const pool = Object.values(TEAM_MAP).map(t => t.id).filter(id => id !== userTeamId);
  const tierSorted = pool.sort((a, b) => (TEAM_MAP[b].rating - TEAM_MAP[a].rating));

  let candidates;
  if (compId === 'ucl') {
    candidates = shuffleArray(tierSorted.slice(0, 38)).slice(0, needRivals);
  } else if (compId === 'uel') {
    candidates = shuffleArray(tierSorted.slice(14, 58)).slice(0, needRivals);
  } else {
    candidates = shuffleArray(tierSorted.slice(28, 92)).slice(0, needRivals);
  }

  const participants = [userTeamId, ...candidates];
  const tournament = createEuropeanTournament(compId, participants);
  return {
    type: 'european_cup',
    compId,
    userTeamId,
    difficulty,
    tournament
  };
}
