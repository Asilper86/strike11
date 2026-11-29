import {
  LEAGUES,
  LEAGUE_ORDER,
  EUROPE_ORDER,
  EUROPEAN_COMPETITIONS,
  CLUBS_BY_LEAGUE,
  INITIAL_EUROPEAN_SEEDS_2026,
  TEAM_MAP
} from '../data/index.js';
import {
  formatSeasonLabel,
  generateSchedule,
  simulatePenaltyMatch,
  computeStandings
} from './Simulation.js';
import {
  EURO_STAGES,
  EURO_STAGE_LABELS,
  createEuropeanTournament,
  getTournamentStage,
  findTeamMatchInCurrentStage,
  resolveEuropeanStage,
  buildNextSeasonEuropeanSeeds
} from './EuropeanEngine.js';

/**
 * Hitos de progreso de liga en los que se desbloquean las 6 jornadas europeas:
 * Grupos J1, J2, J3, Cuartos, Semifinales y Gran Final
 */
const EURO_MILESTONES = [0.16, 0.32, 0.48, 0.65, 0.82, 0.96];

/**
 * Crea una nueva Carrera profesional con las 5 Grandes Ligas + las 3 Competiciones Europeas en paralelo
 */
export function createCareer({ leagueId, userTeamId, format = 'single', difficulty = 'pro' }) {
  const doubleRound = format === 'double';
  const rosters = {};
  const schedules = {};
  const roundsPlayed = {};

  LEAGUE_ORDER.forEach(lgId => {
    const ids = CLUBS_BY_LEAGUE[lgId].map(c => c.id);
    rosters[lgId] = ids;
    schedules[lgId] = generateSchedule(ids, doubleRound);
    roundsPlayed[lgId] = 0;
  });

  const europe = {};
  EUROPE_ORDER.forEach(compId => {
    europe[compId] = createEuropeanTournament(compId, INITIAL_EUROPEAN_SEEDS_2026[compId]);
  });

  return {
    version: 3,
    seasonYear: 2026,
    format,
    difficulty,
    userLeague: leagueId,
    userTeamId,
    rosters,
    schedules,
    roundsPlayed,
    europe,
    euroStagesTriggered: 0, // cuántas rondas europeas (0..6) se han completado esta temporada
    stage: 'active', // 'active' | 'season_end'
    seasonSummary: null,
    history: []
  };
}

/**
 * Devuelve qué competición europea (ucl/uel/uecl) está disputando un club esta temporada, si aplica
 */
export function getClubEuropeanComp(career, teamId) {
  if (!career || !career.europe) return null;
  for (const compId of EUROPE_ORDER) {
    if (career.europe[compId]?.teams.includes(teamId)) return compId;
  }
  return null;
}

/**
 * Determina el próximo partido que le toca jugar al usuario (Liga o Competición Europea)
 */
export function getNextUserAction(career) {
  if (!career || career.stage === 'season_end') {
    return { type: 'season_end' };
  }

  const totalLeagueRounds = career.schedules[career.userLeague].length;
  const playedLeagueRounds = career.roundsPlayed[career.userLeague];
  const progress = totalLeagueRounds > 0 ? playedLeagueRounds / totalLeagueRounds : 1;

  // 1. Comprobar si toca jornada europea según hitos o al acabar la liga
  const nextEuroIdx = career.euroStagesTriggered;
  const euroDue =
    nextEuroIdx < EURO_STAGES.length &&
    (progress >= EURO_MILESTONES[nextEuroIdx] || playedLeagueRounds >= totalLeagueRounds);

  if (euroDue) {
    const userCompId = getClubEuropeanComp(career, career.userTeamId);
    if (userCompId) {
      const tourney = career.europe[userCompId];
      const euroMatch = findTeamMatchInCurrentStage(tourney, career.userTeamId);
      if (euroMatch) {
        return {
          type: 'europe',
          compId: userCompId,
          compInfo: euroMatch.compInfo,
          stage: euroMatch.stage,
          stageLabel: euroMatch.stageLabel,
          groupName: euroMatch.groupName,
          isKnockout: euroMatch.isKnockout,
          homeId: euroMatch.match.home,
          awayId: euroMatch.match.away,
          userSide: euroMatch.match.home === career.userTeamId ? 'home' : 'away'
        };
      }
    }
    // Si el usuario no participa o fue eliminado, simular automáticamente esta ronda europea en las 3 copas
    simulateAllEuropeanStagesTo(career, nextEuroIdx + 1);
    return getNextUserAction(career);
  }

  // 2. Partido de Liga doméstica
  if (playedLeagueRounds < totalLeagueRounds) {
    const round = career.schedules[career.userLeague][playedLeagueRounds];
    const m = round.find(x => x.home === career.userTeamId || x.away === career.userTeamId);
    return {
      type: 'league',
      leagueId: career.userLeague,
      leagueInfo: LEAGUES[career.userLeague],
      roundIndex: playedLeagueRounds,
      totalRounds: totalLeagueRounds,
      homeId: m.home,
      awayId: m.away,
      userSide: m.home === career.userTeamId ? 'home' : 'away'
    };
  }

  // 3. Si tanto la liga como Europa han finalizado, cerrar temporada
  finalizeCareerSeason(career);
  return { type: 'season_end' };
}

/**
 * Sincroniza las otras 4 ligas al mismo porcentaje de avance que la liga del usuario
 */
export function syncOtherLeagues(career) {
  const userTotal = career.schedules[career.userLeague].length;
  const ratio = userTotal > 0 ? career.roundsPlayed[career.userLeague] / userTotal : 1;

  LEAGUE_ORDER.forEach(lgId => {
    if (lgId === career.userLeague) return;
    const total = career.schedules[lgId].length;
    const target = Math.min(total, Math.round(ratio * total));
    while (career.roundsPlayed[lgId] < target) {
      const rIdx = career.roundsPlayed[lgId];
      career.schedules[lgId][rIdx].forEach(m => {
        if (!m.played) {
          const sim = simulatePenaltyMatch(m.home, m.away, false);
          m.homeGoals = sim.homeGoals;
          m.awayGoals = sim.awayGoals;
          m.played = true;
        }
      });
      career.roundsPlayed[lgId]++;
    }
  });
}

function simulateAllEuropeanStagesTo(career, targetStageCount) {
  while (career.euroStagesTriggered < targetStageCount && career.euroStagesTriggered < EURO_STAGES.length) {
    EUROPE_ORDER.forEach(compId => {
      const t = career.europe[compId];
      if (t && t.stageIndex <= career.euroStagesTriggered) {
        resolveEuropeanStage(t, null);
      }
    });
    career.euroStagesTriggered++;
  }
}

/**
 * Registra el resultado de un partido de Liga del usuario, simula el resto de la jornada
 * y sincroniza las otras 4 grandes ligas.
 */
export function completeUserLeagueMatch(career, roundIndex, homeId, awayId, homeGoals, awayGoals) {
  const roundMatches = career.schedules[career.userLeague][roundIndex];
  roundMatches.forEach(m => {
    if (m.home === homeId && m.away === awayId) {
      m.homeGoals = homeGoals;
      m.awayGoals = awayGoals;
      m.played = true;
    } else if (!m.played) {
      const sim = simulatePenaltyMatch(m.home, m.away, false);
      m.homeGoals = sim.homeGoals;
      m.awayGoals = sim.awayGoals;
      m.played = true;
    }
  });

  career.roundsPlayed[career.userLeague]++;
  syncOtherLeagues(career);

  // Comprobar si toca avanzar automáticamente alguna etapa europea o cerrar temporada
  getNextUserAction(career);
  return roundMatches;
}

/**
 * Registra el resultado de un partido Europeo del usuario y resuelve la misma etapa en UCL/UEL/UECL
 */
export function completeUserEuropeanMatch(career, compId, homeId, awayId, homeGoals, awayGoals) {
  let userCompResults = [];
  EUROPE_ORDER.forEach(cId => {
    const t = career.europe[cId];
    if (!t) return;
    if (cId === compId) {
      userCompResults = resolveEuropeanStage(t, { homeId, awayId, homeGoals, awayGoals });
    } else if (t.stageIndex <= career.euroStagesTriggered) {
      resolveEuropeanStage(t, null);
    }
  });

  career.euroStagesTriggered++;
  getNextUserAction(career);
  return userCompResults;
}

/**
 * Cierra la temporada actual, genera campeones de las 5 ligas + 3 copas europeas y guarda en Palmarés
 */
export function finalizeCareerSeason(career) {
  if (career.stage === 'season_end') return;

  // Garantizar que todas las ligas y competiciones europeas están 100% terminadas
  LEAGUE_ORDER.forEach(lgId => {
    while (career.roundsPlayed[lgId] < career.schedules[lgId].length) {
      const rIdx = career.roundsPlayed[lgId];
      career.schedules[lgId][rIdx].forEach(m => {
        if (!m.played) {
          const sim = simulatePenaltyMatch(m.home, m.away, false);
          m.homeGoals = sim.homeGoals;
          m.awayGoals = sim.awayGoals;
          m.played = true;
        }
      });
      career.roundsPlayed[lgId]++;
    }
  });
  simulateAllEuropeanStagesTo(career, EURO_STAGES.length);

  const standingsMap = {};
  const leagueChampions = {};
  LEAGUE_ORDER.forEach(lgId => {
    standingsMap[lgId] = computeStandings(career.rosters[lgId], career.schedules[lgId]);
    leagueChampions[lgId] = standingsMap[lgId][0].id;
  });

  const euroChampions = {
    ucl: career.europe.ucl.champion,
    uel: career.europe.uel.champion,
    uecl: career.europe.uecl.champion
  };

  const userTable = standingsMap[career.userLeague];
  const userPos = userTable.findIndex(r => r.id === career.userTeamId) + 1;
  const userRow = userTable[userPos - 1];

  const trophies = [];
  if (leagueChampions[career.userLeague] === career.userTeamId) {
    trophies.push(`Campeón ${LEAGUES[career.userLeague].shortName}`);
  }
  EUROPE_ORDER.forEach(compId => {
    if (euroChampions[compId] === career.userTeamId) {
      trophies.push(`Campeón ${EUROPEAN_COMPETITIONS[compId].shortName}`);
    }
  });

  const nextEuroSeeds = buildNextSeasonEuropeanSeeds(standingsMap);
  let nextEuroQual = null;
  for (const compId of EUROPE_ORDER) {
    if (nextEuroSeeds[compId].includes(career.userTeamId)) {
      nextEuroQual = compId;
      break;
    }
  }

  const record = {
    season: formatSeasonLabel(career.seasonYear),
    userTeamId: career.userTeamId,
    userLeague: career.userLeague,
    userPos,
    userPts: userRow.pts,
    leagueChampions,
    euroChampions,
    trophies,
    nextEuroQual
  };

  career.history.unshift(record);
  career.seasonSummary = {
    ...record,
    nextEuroSeeds
  };
  career.stage = 'season_end';
}

/**
 * Arranca la siguiente temporada con nuevos calendarios y las plazas europeas recién ganadas
 */
export function advanceCareerSeason(career) {
  const sum = career.seasonSummary;
  if (!sum) return;

  career.seasonYear++;
  const doubleRound = career.format === 'double';

  LEAGUE_ORDER.forEach(lgId => {
    career.schedules[lgId] = generateSchedule(career.rosters[lgId], doubleRound);
    career.roundsPlayed[lgId] = 0;
  });

  EUROPE_ORDER.forEach(compId => {
    career.europe[compId] = createEuropeanTournament(compId, sum.nextEuroSeeds[compId]);
  });

  career.euroStagesTriggered = 0;
  career.stage = 'active';
  career.seasonSummary = null;
}

export { EURO_STAGE_LABELS, getTournamentStage };
