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
 * Crea un torneo europeo completo con 16 clubes (4 grupos de 4 con cabezas de serie)
 */
export function createEuropeanTournament(compId, teamIds) {
  // Ordenar por rating para crear 4 bombos equilibrados
  const sorted = [...teamIds].sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75));
  const pots = [
    shuffleArray(sorted.slice(0, 4)),
    shuffleArray(sorted.slice(4, 8)),
    shuffleArray(sorted.slice(8, 12)),
    shuffleArray(sorted.slice(12, 16))
  ];

  const groupNames = ['A', 'B', 'C', 'D'];
  const groups = groupNames.map((name, idx) => {
    const teams = [pots[0][idx], pots[1][idx], pots[2][idx], pots[3][idx]];
    // 3 jornadas exactas por grupo
    const rounds = [
      [
        { home: teams[0], away: teams[3], homeGoals: null, awayGoals: null, played: false },
        { home: teams[1], away: teams[2], homeGoals: null, awayGoals: null, played: false }
      ],
      [
        { home: teams[0], away: teams[2], homeGoals: null, awayGoals: null, played: false },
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
    teams: [...teamIds],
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

/**
 * Construye los cruces de Cuartos de Final una vez terminada la Fase de Grupos
 */
function buildQuarterFinals(tourney) {
  const st = tourney.groups.map(g => getGroupStandings(g));
  // 1A vs 2B, 1C vs 2D, 1B vs 2A, 1D vs 2C
  tourney.qf = [
    { home: st[0][0].id, away: st[1][1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
    { home: st[2][0].id, away: st[3][1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
    { home: st[1][0].id, away: st[0][1].id, homeGoals: null, awayGoals: null, played: false, winner: null },
    { home: st[3][0].id, away: st[2][1].id, homeGoals: null, awayGoals: null, played: false, winner: null }
  ];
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
 * Calcula los clasificados a UCL, UEL y UECL para la siguiente temporada a partir
 * de las clasificaciones finales de las 5 Grandes Ligas + Resto de Europa.
 */
export function buildNextSeasonEuropeanSeeds(leagueStandingsMap) {
  const ucl = [];
  const uel = [];
  const uecl = [];
  const used = new Set();

  const pick = (target, id) => {
    if (id && !used.has(id) && target.length < 16) {
      used.add(id);
      target.push(id);
    }
  };

  // 1. Champions League: top 3 de cada una de las 5 ligas (15) + 1 del Resto de Europa = 16
  // (y los 4º de las ligas top completan o van a UEL según cupos, priorizando balance de 16 equipos)
  LEAGUE_ORDER.forEach(lgId => {
    const table = leagueStandingsMap[lgId] || [];
    const spots = lgId === 'ligue1' ? 2 : 3;
    for (let i = 0; i < spots && i < table.length; i++) pick(ucl, table[i].id);
  });
  // Resto de Europa fuertes para completar 16 en UCL
  const euroClubs = shuffleArray(CLUBS_BY_LEAGUE.europe.map(c => c.id))
    .sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75));
  for (const id of euroClubs) {
    if (ucl.length >= 16) break;
    pick(ucl, id);
  }

  // 2. Europa League: siguientes 2-3 de cada una de las 5 ligas + Resto de Europa = 16
  LEAGUE_ORDER.forEach(lgId => {
    const table = leagueStandingsMap[lgId] || [];
    let added = 0;
    for (let i = 0; i < table.length && added < 3; i++) {
      if (!used.has(table[i].id)) {
        pick(uel, table[i].id);
        added++;
      }
    }
  });
  for (const id of euroClubs) {
    if (uel.length >= 16) break;
    pick(uel, id);
  }

  // 3. Conference League: siguientes 2 de cada liga + Resto de Europa = 16
  LEAGUE_ORDER.forEach(lgId => {
    const table = leagueStandingsMap[lgId] || [];
    let added = 0;
    for (let i = 0; i < table.length && added < 2; i++) {
      if (!used.has(table[i].id)) {
        pick(uecl, table[i].id);
        added++;
      }
    }
  });
  for (const id of euroClubs) {
    if (uecl.length >= 16) break;
    pick(uecl, id);
  }

  return { ucl, uel, uecl };
}

/**
 * Crea un Torneo Europeo Independiente (Modo Copa Europea) incluyendo siempre el club elegido por el usuario
 */
export function createStandaloneEuropeanCup(compId, userTeamId, difficulty = 'pro') {
  const pool = Object.values(TEAM_MAP).map(t => t.id).filter(id => id !== userTeamId);
  // Seleccionar rivales acordes al nivel de la competición
  const tierSorted = pool.sort((a, b) => (TEAM_MAP[b].rating - TEAM_MAP[a].rating));
  let candidates;
  if (compId === 'ucl') {
    candidates = shuffleArray(tierSorted.slice(0, 32)).slice(0, 15);
  } else if (compId === 'uel') {
    candidates = shuffleArray(tierSorted.slice(12, 54)).slice(0, 15);
  } else {
    candidates = shuffleArray(tierSorted.slice(28, 84)).slice(0, 15);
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
