import {
  COUNTRIES,
  COUNTRY_ORDER,
  LEAGUES,
  TOP_LEAGUE_ORDER,
  ALL_LEAGUE_ORDER,
  EUROPE_ORDER,
  EUROPEAN_COMPETITIONS,
  CLUBS_BY_LEAGUE,
  TEAM_MAP,
  INITIAL_EUROPEAN_SEEDS_2026
} from '../data/index.js';
import {
  formatSeasonLabel,
  generateSchedule,
  simulatePenaltyMatch,
  computeStandings,
  shuffleArray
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
import {
  ensureCareerEventsState,
  createIntroPressEvent,
  pushCareerNews
} from './CareerEvents.js';
import {
  CUP_STAGES,
  createNationalCup,
  findTeamMatchInCupStage,
  resolveNationalCupStage
} from './NationalCupEngine.js';
import { NATIONAL_CUPS } from '../data/derbies.js';
import { ensureClubProgressionState } from './ClubProgression.js';
import { ensureCareerExtrasState, generateSeasonMissions } from './CareerExtras.js';
import { getClubSpecialists } from '../data/extras.js';

/**
 * Hitos de progreso de liga en los que se disputan las 6 rondas europeas:
 * Grupos J1, J2, J3, Cuartos, Semifinales y Gran Final
 */
export const EURO_MILESTONES = [0.16, 0.32, 0.48, 0.65, 0.82, 0.96];

/**
 * Hitos de progreso de liga en los que se disputan las 4 rondas de Copa Nacional:
 * Octavos, Cuartos, Semifinales y Gran Final
 */
export const CUP_MILESTONES = [0.22, 0.45, 0.72, 0.90];

export function ensureNationalCupState(career) {
  if (!career) return;
  const lg = LEAGUES[career.userLeague];
  if (!lg) return;
  if (!career.nationalCup) {
    career.nationalCup = createNationalCup(lg.countryId, career.rosters, career.userTeamId);
    career.cupStagesTriggered = 0;
  }
  if (typeof career.cupStagesTriggered !== 'number') {
    career.cupStagesTriggered = career.nationalCup?.stageIndex || 0;
  }
}

/**
 * Devuelve información clara de cuándo toca la próxima noche europea del usuario en la liga
 */
export function getNextEuropeanScheduleHint(career) {
  if (!career || career.stage === 'season_end') return null;
  const compId = getClubEuropeanComp(career, career.userTeamId);
  if (!compId) return null;
  const tourney = career.europe[compId];
  const pending = findTeamMatchInCurrentStage(tourney, career.userTeamId);
  if (!pending) return null;

  const totalRounds = career.schedules[career.userLeague]?.length || 19;
  const playedRounds = career.roundsPlayed[career.userLeague] || 0;
  const stageIdx = Math.min(tourney.stageIndex, EURO_MILESTONES.length - 1);
  const triggerRound = Math.min(totalRounds, Math.ceil(EURO_MILESTONES[stageIdx] * totalRounds));
  const roundsLeft = Math.max(0, triggerRound - playedRounds);

  return {
    compId,
    compInfo: EUROPEAN_COMPETITIONS[compId],
    stageLabel: pending.stageLabel,
    triggerRound,
    roundsLeft,
    dueNow: roundsLeft === 0
  };
}

/**
 * Crea una Carrera Profesional completa:
 * - 5 Países × 2 Divisiones (10 ligas activas en paralelo)
 * - Ascensos directos, Playoff de Ascenso jugable y Descensos entre 1ª y 2ª de cada país
 * - Competiciones Europeas UEFA (UCL, UEL, UECL) integradas por clasificación en 1ª División
 */
export function createCareer({ leagueId, userTeamId, format = 'single', difficulty = 'pro' }) {
  const doubleRound = format === 'double';
  const rosters = {};
  const schedules = {};
  const roundsPlayed = {};

  ALL_LEAGUE_ORDER.forEach(lgId => {
    const ids = CLUBS_BY_LEAGUE[lgId].map(c => c.id);
    rosters[lgId] = ids;
    schedules[lgId] = generateSchedule(ids, doubleRound);
    roundsPlayed[lgId] = 0;
  });

  const europe = {};
  EUROPE_ORDER.forEach(compId => {
    europe[compId] = createEuropeanTournament(compId, INITIAL_EUROPEAN_SEEDS_2026[compId]);
  });

  const userCountryId = LEAGUES[leagueId]?.countryId || 'es';
  const career = {
    version: 5,
    seasonYear: 2026,
    format,
    difficulty,
    userLeague: leagueId,
    userTeamId,
    rosters,
    schedules,
    roundsPlayed,
    europe,
    euroStagesTriggered: 0,
    nationalCup: createNationalCup(userCountryId, rosters, userTeamId),
    cupStagesTriggered: 0,
    supercups: [],
    seasonSupercupTrophies: [],
    specialistOrder: [0, 1, 2, 3, 4],
    boardUltimatum: false,
    stage: 'active', // 'active' | 'playoff_semi' | 'playoff_final' | 'season_end'
    playoffs: null, // mapa countryId -> { directPromo, seeds, semis, final, winner }
    seasonSummary: null,
    trophyCabinet: [],
    history: []
  };
  ensureClubProgressionState(career);
  ensureCareerEventsState(career);
  ensureCareerExtrasState(career);
  career.pendingEvent = createIntroPressEvent(career);
  return career;
}

export function getClubEuropeanComp(career, teamId) {
  if (!career || !career.europe) return null;
  for (const compId of EUROPE_ORDER) {
    if (career.europe[compId]?.teams.includes(teamId)) return compId;
  }
  return null;
}

/**
 * Mensaje de estado y objetivo actual del usuario (Camino a Europa o Camino a 1ª División)
 */
export function getClubCareerObjective(career) {
  const lg = LEAGUES[career.userLeague];
  const table = computeStandings(career.rosters[career.userLeague], career.schedules[career.userLeague]);
  const idx = table.findIndex(r => r.id === career.userTeamId);
  if (idx < 0) return '';
  const pos = idx + 1;
  const pts = table[idx].pts;

  if (lg.tier === 2) {
    if (pos <= 2) {
      const gap = table[2] ? pts - table[2].pts : 0;
      return `⬆ En ascenso directo a ${LEAGUES[lg.partner].shortName} (+${gap} pts sobre Playoff)`;
    }
    if (pos <= 6) {
      const toDirect = table[1] ? table[1].pts - pts : 0;
      return `🔥 En zona de Playoff de Ascenso (a ${toDirect} pts del ascenso directo)`;
    }
    const toPo = table[5] ? table[5].pts - pts : 0;
    return `🎯 Objetivo: entrar en Playoff de Ascenso (a ${toPo} pts del 6º)`;
  }

  // Tier 1: Camino a Europa
  const uclEnd = lg.uclSpots;
  const uelEnd = uclEnd + lg.uelSpots;
  const ueclEnd = uelEnd + lg.ueclSpots;
  const relStart = lg.teamCount - lg.relegationCount + 1;

  if (pos <= uclEnd) return `⭐ Clasificándote para Champions League ${formatSeasonLabel(career.seasonYear + 1)}`;
  if (pos <= uelEnd) {
    const toUcl = table[uclEnd - 1] ? table[uclEnd - 1].pts - pts : 0;
    return `🔥 En zona Europa League (a ${toUcl} pts de Champions)`;
  }
  if (pos <= ueclEnd) {
    const toUel = table[uelEnd - 1] ? table[uelEnd - 1].pts - pts : 0;
    return `🟢 En zona Conference League (a ${toUel} pts de Europa League)`;
  }
  if (pos >= relStart) {
    const safePts = table[relStart - 2] ? table[relStart - 2].pts - pts : 0;
    return `⚠ Zona de descenso a ${LEAGUES[lg.partner].shortName} (a ${safePts} pts de salvación)`;
  }
  const toEuro = table[ueclEnd - 1] ? table[ueclEnd - 1].pts - pts : 0;
  return `🌍 A ${toEuro} pts de clasificarte para competiciones europeas`;
}

/**
 * Determina el próximo partido que le toca jugar al usuario:
 * Liga doméstica (1ª o 2ª), Noche Europea (UCL/UEL/UECL), Playoff de Ascenso o Fin de Temporada
 */
export function getNextUserAction(career) {
  if (!career || career.stage === 'season_end') {
    return { type: 'season_end' };
  }

  const userLg = LEAGUES[career.userLeague];

  // -1. Supercopas de pretemporada (Supercopa de Europa / Supercopa Nacional)
  if (Array.isArray(career.supercups) && career.supercups.length) {
    const pendingSc = career.supercups.find(s => !s.played);
    if (pendingSc) {
      return {
        type: 'supercup',
        supercupId: pendingSc.id,
        title: pendingSc.title,
        shortTitle: pendingSc.shortTitle,
        icon: pendingSc.icon,
        theme: pendingSc.theme,
        homeId: pendingSc.home,
        awayId: pendingSc.away,
        userSide: pendingSc.home === career.userTeamId ? 'home' : 'away'
      };
    }
  }

  // 0. Playoff de Ascenso en 2ª División
  if (career.stage === 'playoff_semi' || career.stage === 'playoff_final') {
    const po = career.playoffs?.[userLg.countryId];
    if (po) {
      const isSemi = career.stage === 'playoff_semi';
      const m = isSemi
        ? po.semis.find(s => s.home === career.userTeamId || s.away === career.userTeamId)
        : po.final;
      if (m && !m.played) {
        return {
          type: 'playoff',
          stage: career.stage,
          countryId: userLg.countryId,
          leagueId: career.userLeague,
          leagueInfo: userLg,
          targetLeagueInfo: LEAGUES[userLg.partner],
          stageLabel: isSemi ? 'Semifinal Playoff Ascenso' : 'Gran Final Playoff Ascenso',
          homeId: m.home,
          awayId: m.away,
          userSide: m.home === career.userTeamId ? 'home' : 'away'
        };
      }
    }
  }

  const totalLeagueRounds = career.schedules[career.userLeague].length;
  const playedLeagueRounds = career.roundsPlayed[career.userLeague];
  const progress = totalLeagueRounds > 0 ? playedLeagueRounds / totalLeagueRounds : 1;

  // 1. Jornada europea según hitos o al acabar fase regular
  const userCompId = getClubEuropeanComp(career, career.userTeamId);
  const userTourney = userCompId ? career.europe[userCompId] : null;
  // Evitar cualquier desincronización entre euroStagesTriggered y la fase real del torneo del usuario
  if (userTourney && userTourney.stageIndex < career.euroStagesTriggered) {
    career.euroStagesTriggered = userTourney.stageIndex;
  }

  const nextEuroIdx = career.euroStagesTriggered;
  const euroDue =
    nextEuroIdx < EURO_STAGES.length &&
    (progress >= EURO_MILESTONES[nextEuroIdx] || playedLeagueRounds >= totalLeagueRounds);

  if (euroDue) {
    if (userCompId && userTourney) {
      const euroMatch = findTeamMatchInCurrentStage(userTourney, career.userTeamId);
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
    simulateAllEuropeanStagesTo(career, nextEuroIdx + 1);
    return getNextUserAction(career);
  }

  // 1b. Ronda de Copa Nacional (Octavos -> Cuartos -> Semis -> Final)
  ensureNationalCupState(career);
  if (career.nationalCup && career.nationalCup.stageIndex < career.cupStagesTriggered) {
    career.cupStagesTriggered = career.nationalCup.stageIndex;
  }
  const nextCupIdx = career.cupStagesTriggered;
  const cupDue =
    career.nationalCup &&
    nextCupIdx < CUP_STAGES.length &&
    (progress >= CUP_MILESTONES[nextCupIdx] || playedLeagueRounds >= totalLeagueRounds);

  if (cupDue) {
    const cupMatch = findTeamMatchInCupStage(career.nationalCup, career.userTeamId);
    if (cupMatch) {
      return {
        type: 'cup',
        cupId: cupMatch.cupId,
        countryId: cupMatch.countryId,
        cupInfo: cupMatch.cupInfo,
        stage: cupMatch.stage,
        stageLabel: cupMatch.stageLabel,
        homeId: cupMatch.match.home,
        awayId: cupMatch.match.away,
        userSide: cupMatch.match.home === career.userTeamId ? 'home' : 'away'
      };
    }
    simulateNationalCupTo(career, nextCupIdx + 1);
    return getNextUserAction(career);
  }

  // 2. Partido de Liga doméstica (1ª o 2ª)
  if (playedLeagueRounds < totalLeagueRounds) {
    const round = career.schedules[career.userLeague][playedLeagueRounds];
    const m = round.find(x => x.home === career.userTeamId || x.away === career.userTeamId);
    return {
      type: 'league',
      leagueId: career.userLeague,
      leagueInfo: userLg,
      roundIndex: playedLeagueRounds,
      totalRounds: totalLeagueRounds,
      homeId: m.home,
      awayId: m.away,
      userSide: m.home === career.userTeamId ? 'home' : 'away'
    };
  }

  // 3. Fin de fase regular: configurar Playoffs de Ascenso en los 5 países
  if (!career.playoffs) {
    setupEndOfRegularSeason(career);
    return getNextUserAction(career);
  }

  finalizeCareerSeason(career);
  return { type: 'season_end' };
}

export function syncOtherLeagues(career) {
  const userTotal = career.schedules[career.userLeague].length;
  const ratio = userTotal > 0 ? career.roundsPlayed[career.userLeague] / userTotal : 1;

  ALL_LEAGUE_ORDER.forEach(lgId => {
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

function simulateNationalCupTo(career, targetStageCount) {
  ensureNationalCupState(career);
  const cup = career.nationalCup;
  if (!cup) return;
  while (career.cupStagesTriggered < targetStageCount && career.cupStagesTriggered < CUP_STAGES.length) {
    if (cup.stageIndex <= career.cupStagesTriggered) {
      resolveNationalCupStage(cup, null);
    }
    career.cupStagesTriggered++;
  }
}

function finishAllRegularRounds(career) {
  ALL_LEAGUE_ORDER.forEach(lgId => {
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
  simulateNationalCupTo(career, CUP_STAGES.length);
}

/**
 * Configura los Playoffs de Ascenso (3º-6º) de las 5 segundas divisiones al acabar la liga regular
 */
function setupEndOfRegularSeason(career) {
  finishAllRegularRounds(career);
  career.playoffs = {};

  const userLg = LEAGUES[career.userLeague];
  let userEntersPlayoff = false;

  COUNTRY_ORDER.forEach(countryId => {
    const country = COUNTRIES[countryId];
    const t2Table = computeStandings(career.rosters[country.tier2], career.schedules[country.tier2]);
    const directPromo = t2Table.slice(0, 2).map(r => r.id);
    const seeds = t2Table.slice(2, 6).map(r => r.id);

    const po = {
      countryId,
      directPromo,
      seeds,
      semis: [
        { home: seeds[0], away: seeds[3], homeGoals: null, awayGoals: null, played: false, winner: null },
        { home: seeds[1], away: seeds[2], homeGoals: null, awayGoals: null, played: false, winner: null }
      ],
      final: null,
      winner: null
    };

    const userInThisPlayoff = userLg.tier === 2 && userLg.countryId === countryId && seeds.includes(career.userTeamId);
    if (userInThisPlayoff) {
      userEntersPlayoff = true;
    } else {
      // Simular playoff completo para el resto de países
      po.semis.forEach(s => {
        const res = simulatePenaltyMatch(s.home, s.away, true);
        s.homeGoals = res.homeGoals;
        s.awayGoals = res.awayGoals;
        s.played = true;
        s.winner = res.homeGoals > res.awayGoals ? s.home : s.away;
      });
      const fRes = simulatePenaltyMatch(po.semis[0].winner, po.semis[1].winner, true);
      po.final = {
        home: po.semis[0].winner,
        away: po.semis[1].winner,
        homeGoals: fRes.homeGoals,
        awayGoals: fRes.awayGoals,
        played: true,
        winner: fRes.homeGoals > fRes.awayGoals ? po.semis[0].winner : po.semis[1].winner
      };
      po.winner = po.final.winner;
    }
    career.playoffs[countryId] = po;
  });

  if (userEntersPlayoff) {
    career.stage = 'playoff_semi';
  } else {
    finalizeCareerSeason(career);
  }
}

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
  getNextUserAction(career);
  return roundMatches;
}

export function completeUserEuropeanMatch(career, compId, homeId, awayId, homeGoals, awayGoals) {
  let userCompResults = [];
  const userTourney = career.europe[compId];
  const prevStageIdx = userTourney ? userTourney.stageIndex : career.euroStagesTriggered;

  if (userTourney) {
    userCompResults = resolveEuropeanStage(userTourney, { homeId, awayId, homeGoals, awayGoals });
  }
  const targetStage = userTourney ? userTourney.stageIndex : prevStageIdx + 1;

  EUROPE_ORDER.forEach(cId => {
    if (cId === compId) return;
    const t = career.europe[cId];
    while (t && t.stageIndex < targetStage && t.stageIndex < EURO_STAGES.length) {
      resolveEuropeanStage(t, null);
    }
  });

  career.euroStagesTriggered = Math.max(career.euroStagesTriggered + 1, targetStage);
  getNextUserAction(career);
  return userCompResults;
}

export function completeUserCupMatch(career, homeId, awayId, homeGoals, awayGoals) {
  ensureNationalCupState(career);
  const cup = career.nationalCup;
  const results = cup ? resolveNationalCupStage(cup, { homeId, awayId, homeGoals, awayGoals }) : [];
  const targetStage = cup ? cup.stageIndex : career.cupStagesTriggered + 1;
  career.cupStagesTriggered = Math.max(career.cupStagesTriggered + 1, targetStage);
  getNextUserAction(career);
  return results;
}

export function completeUserSupercupMatch(career, supercupId, homeGoals, awayGoals) {
  if (!Array.isArray(career.supercups)) return { won: false };
  const sc = career.supercups.find(s => s.id === supercupId);
  if (!sc) return { won: false };
  sc.homeGoals = homeGoals;
  sc.awayGoals = awayGoals;
  sc.played = true;
  sc.winner = homeGoals > awayGoals ? sc.home : sc.away;
  const won = sc.winner === career.userTeamId;
  if (won) {
    if (!Array.isArray(career.seasonSupercupTrophies)) career.seasonSupercupTrophies = [];
    career.seasonSupercupTrophies.push(`Campeón ${sc.shortTitle}`);
    pushCareerNews(career, {
      tag: 'SUPERCOPA',
      icon: sc.icon || '🏆',
      headline: `¡${TEAM_MAP[career.userTeamId].name} levanta la ${sc.title}!`,
      body: `Arranque de temporada de ensueño venciendo ${homeGoals}-${awayGoals} en la gran final de Supercopa.`,
      impact: 'Trofeo oficial al palmarés'
    });
  }
  getNextUserAction(career);
  return { won, supercup: sc };
}

/**
 * Evalúa el ultimátum de la directiva tras un partido de carrera.
 * Si la confianza cae <= 24 se activa el ultimátum; si pierdes bajo ultimátum, te destituyen y recibes un club de rescate.
 */
export function evaluateBoardUltimatum(career, won) {
  ensureCareerEventsState(career);
  if (career.stage === 'season_end') return { fired: false, ultimatumActive: false };

  if (career.boardUltimatum) {
    if (won) {
      career.boardUltimatum = false;
      career.clubPulse.board = Math.min(100, career.clubPulse.board + 16);
      pushCareerNews(career, {
        tag: 'DIRECTIVA',
        icon: '🤝',
        headline: `${TEAM_MAP[career.userTeamId].name} salva el ultimátum y ratifica al míster`,
        body: 'La victoria disipa las dudas en el palco presidencial y devuelve la calma al vestuario.',
        impact: '+16 Directiva · Ultimátum superado'
      });
      return { fired: false, savedJob: true, ultimatumActive: false };
    }
    // Destitución y rescate por un club modesto del mismo país para continuar tu carrera de mánager
    const oldTeam = TEAM_MAP[career.userTeamId];
    const curLg = LEAGUES[career.userLeague];
    const country = COUNTRIES[curLg.countryId];
    const rescuePool = (career.rosters[country.tier2] || []).filter(id => id !== career.userTeamId);
    const rescueId = rescuePool.length
      ? rescuePool[Math.floor(Math.random() * rescuePool.length)]
      : career.userTeamId;

    career.boardUltimatum = false;
    career.userTeamId = rescueId;
    career.userLeague = country.tier2;
    career.clubPulse = { morale: 68, fans: 66, board: 68 };
    career.activeBuffs = [];
    career.streak = 0;
    pushCareerNews(career, {
      tag: 'ÚLTIMA HORA',
      icon: '🚨',
      headline: `Destitución en ${oldTeam.name}: ${TEAM_MAP[rescueId].name} ficha al míster`,
      body: `Tras perder el ultimátum de la directiva, el banquillo cambia de aires para liderar el nuevo reto en ${TEAM_MAP[rescueId].name}.`,
      impact: 'Nuevo banquillo en tu carrera'
    });
    return { fired: true, oldTeamName: oldTeam.name, newTeam: TEAM_MAP[rescueId], ultimatumActive: false };
  }

  if (career.clubPulse.board <= 24) {
    career.boardUltimatum = true;
    pushCareerNews(career, {
      tag: 'ULTIMÁTUM',
      icon: '⚠️',
      headline: `¡Ultimátum oficial en ${TEAM_MAP[career.userTeamId].name}!`,
      body: 'La junta directiva exige ganar el próximo partido o habrá cambio inmediato en el banquillo.',
      impact: 'Gana el próximo duelo para seguir'
    });
    return { fired: false, ultimatumTriggered: true, ultimatumActive: true };
  }

  return { fired: false, ultimatumActive: false };
}

export function completeUserPlayoffMatch(career, homeId, awayId, homeGoals, awayGoals) {
  const userLg = LEAGUES[career.userLeague];
  const po = career.playoffs[userLg.countryId];
  const winnerId = homeGoals > awayGoals ? homeId : awayId;

  if (career.stage === 'playoff_semi') {
    po.semis.forEach(s => {
      if (s.home === homeId && s.away === awayId) {
        s.homeGoals = homeGoals;
        s.awayGoals = awayGoals;
        s.played = true;
        s.winner = winnerId;
      } else if (!s.played) {
        const sim = simulatePenaltyMatch(s.home, s.away, true);
        s.homeGoals = sim.homeGoals;
        s.awayGoals = sim.awayGoals;
        s.played = true;
        s.winner = sim.homeGoals > sim.awayGoals ? s.home : s.away;
      }
    });
    po.final = {
      home: po.semis[0].winner,
      away: po.semis[1].winner,
      homeGoals: null,
      awayGoals: null,
      played: false,
      winner: null
    };

    if (winnerId === career.userTeamId) {
      career.stage = 'playoff_final';
    } else {
      const fSim = simulatePenaltyMatch(po.final.home, po.final.away, true);
      po.final.homeGoals = fSim.homeGoals;
      po.final.awayGoals = fSim.awayGoals;
      po.final.played = true;
      po.final.winner = fSim.homeGoals > fSim.awayGoals ? po.final.home : po.final.away;
      po.winner = po.final.winner;
      finalizeCareerSeason(career);
    }
  } else if (career.stage === 'playoff_final') {
    po.final.homeGoals = homeGoals;
    po.final.awayGoals = awayGoals;
    po.final.played = true;
    po.final.winner = winnerId;
    po.winner = winnerId;
    finalizeCareerSeason(career);
  }

  return { winnerId, stage: career.stage };
}

/**
 * Cierra la temporada: procesa ascensos y descensos de los 5 países + clasificados europeos para la próxima temporada
 */
export function finalizeCareerSeason(career) {
  if (career.stage === 'season_end') return;
  finishAllRegularRounds(career);
  if (!career.playoffs) {
    setupEndOfRegularSeason(career);
    if (career.stage === 'season_end') return;
  }

  const standingsMap = {};
  const leagueChampions = {};
  ALL_LEAGUE_ORDER.forEach(lgId => {
    standingsMap[lgId] = computeStandings(career.rosters[lgId], career.schedules[lgId]);
    leagueChampions[lgId] = standingsMap[lgId][0].id;
  });

  // Calcular nuevos rosters (ascensos y descensos 1ª <-> 2ª en cada país)
  const nextRosters = {};
  const countryMovements = {};

  COUNTRY_ORDER.forEach(cId => {
    const c = COUNTRIES[cId];
    const t1Table = standingsMap[c.tier1];
    const t2Table = standingsMap[c.tier2];
    const po = career.playoffs[cId];

    const relegated = t1Table.slice(t1Table.length - 3).map(r => r.id);
    const stayingT1 = t1Table.slice(0, t1Table.length - 3).map(r => r.id);
    const promoted = [...po.directPromo, po.winner];
    const stayingT2 = t2Table.map(r => r.id).filter(id => !promoted.includes(id));

    nextRosters[c.tier1] = [...stayingT1, ...promoted];
    nextRosters[c.tier2] = [...stayingT2, ...relegated];
    countryMovements[cId] = { promoted, relegated, playoffWinner: po.winner };
  });

  const euroChampions = {
    ucl: career.europe.ucl.champion,
    uel: career.europe.uel.champion,
    uecl: career.europe.uecl.champion
  };

  // Estado final del usuario
  const userLg = LEAGUES[career.userLeague];
  const userTable = standingsMap[career.userLeague];
  const userPos = userTable.findIndex(r => r.id === career.userTeamId) + 1;
  const userRow = userTable[userPos - 1];
  const userCountryMov = countryMovements[userLg.countryId];

  let nextUserLeague = career.userLeague;
  let userOutcome = 'Permanencia';
  if (userLg.tier === 2 && userCountryMov.promoted.includes(career.userTeamId)) {
    nextUserLeague = userLg.partner;
    userOutcome = userCountryMov.playoffWinner === career.userTeamId ? '¡Ascenso por Playoff!' : '¡Ascenso directo a 1ª!';
  } else if (userLg.tier === 1 && userCountryMov.relegated.includes(career.userTeamId)) {
    nextUserLeague = userLg.partner;
    userOutcome = `Descenso a ${LEAGUES[userLg.partner].shortName}`;
  }

  const trophies = [];
  if (leagueChampions[career.userLeague] === career.userTeamId) {
    trophies.push(`Campeón ${userLg.shortName}`);
  }
  if (userLg.tier === 2 && userCountryMov.playoffWinner === career.userTeamId) {
    trophies.push('Campeón Playoff');
  }
  EUROPE_ORDER.forEach(compId => {
    if (euroChampions[compId] === career.userTeamId) {
      trophies.push(`Campeón ${EUROPEAN_COMPETITIONS[compId].shortName}`);
    }
  });
  const cupChamp = career.nationalCup?.champion || null;
  const cupInfo = NATIONAL_CUPS[userLg.countryId];
  if (cupChamp === career.userTeamId && cupInfo) {
    trophies.push(`Campeón ${cupInfo.shortName}`);
  }
  if (Array.isArray(career.seasonSupercupTrophies) && career.seasonSupercupTrophies.length) {
    trophies.push(...career.seasonSupercupTrophies);
  }

  // Clasificados a Europa para la próxima temporada (respetando 100% plazas de 1ª + campeones UEFA + Copa Nacional)
  const topStandingsOnly = {};
  TOP_LEAGUE_ORDER.forEach(lgId => { topStandingsOnly[lgId] = standingsMap[lgId]; });
  const nextEuroSeeds = buildNextSeasonEuropeanSeeds(topStandingsOnly, {
    euroChampions,
    cupChampions: cupChamp ? [cupChamp] : []
  });

  // Generar 3 ofertas de banquillo (Mercado de Entrenadores) según reputación de la temporada
  const curRating = TEAM_MAP[career.userTeamId]?.rating ?? 76;
  const repBoost = trophies.length * 4 + (userOutcome.includes('Ascenso') ? 4 : 0) + (userPos <= 4 && userLg.tier === 1 ? 3 : 0);
  const targetRating = Math.min(91, curRating + Math.max(1, repBoost));
  const offerCandidates = [];
  ALL_LEAGUE_ORDER.forEach(lgId => {
    (nextRosters[lgId] || []).forEach(id => {
      if (id === career.userTeamId) return;
      const t = TEAM_MAP[id];
      if (!t) return;
      if (t.rating >= Math.max(71, curRating - 2) && t.rating <= targetRating + 3) {
        offerCandidates.push({ clubId: id, leagueId: lgId, rating: t.rating });
      }
    });
  });
  const pickedOffers = [];
  const shuffledOffers = shuffleArray(offerCandidates);
  // 1 oferta ambiciosa (rating superior), 1 de otro país, 1 alternativa
  const upgradeCand = shuffledOffers.find(o => o.rating > curRating && LEAGUES[o.leagueId].tier === 1);
  if (upgradeCand) pickedOffers.push(upgradeCand);
  const foreignCand = shuffledOffers.find(o =>
    !pickedOffers.some(p => p.clubId === o.clubId) &&
    LEAGUES[o.leagueId].countryId !== userLg.countryId &&
    LEAGUES[o.leagueId].tier === 1
  );
  if (foreignCand) pickedOffers.push(foreignCand);
  for (const o of shuffledOffers) {
    if (pickedOffers.length >= 3) break;
    if (!pickedOffers.some(p => p.clubId === o.clubId)) pickedOffers.push(o);
  }
  const managerOffers = pickedOffers.map(o => {
    const t = TEAM_MAP[o.clubId];
    const lg = LEAGUES[o.leagueId];
    const inEuro = EUROPE_ORDER.find(cid => nextEuroSeeds[cid].includes(o.clubId));
    return {
      clubId: o.clubId,
      leagueId: o.leagueId,
      budget: Number((t.rating >= 85 ? 14.0 : t.rating >= 79 ? 9.0 : 6.0).toFixed(1)),
      reason: inEuro
        ? `Proyecto con ${EUROPEAN_COMPETITIONS[inEuro].shortName} en ${lg.shortName}`
        : lg.tier === 1
          ? `Reto en 1ª División (${lg.shortName})`
          : `Proyecto de ascenso en ${lg.shortName}`
    };
  });

  // Subcampeón de liga de 1ª del país del usuario (por si hace doblete Liga+Copa -> Supercopa Nacional)
  const userCountryObj = COUNTRIES[userLg.countryId];
  const t1CountryTable = standingsMap[userCountryObj.tier1] || [];
  const countryTier1Champ = t1CountryTable[0]?.id || null;
  const countryTier1Runner = t1CountryTable[1]?.id || null;

  let nextEuroQual = null;
  for (const compId of EUROPE_ORDER) {
    if (nextEuroSeeds[compId].includes(career.userTeamId)) {
      nextEuroQual = compId;
      break;
    }
  }

  // ===== GALA ANUAL BALÓN DE ORO (Jugador, Mejor Entrenador y Mejor Club del Año) =====
  const seasonLbl = formatSeasonLabel(career.seasonYear);
  const seasonAwards = computeSeasonBallonDorAwards(career, {
    standingsMap,
    leagueChampions,
    euroChampions,
    cupChamp,
    userPos,
    userPts: userRow.pts,
    userOutcome,
    trophies,
    userLg
  });

  // Guardar todos los títulos y premios en el historial persistente del entrenador (career.trophyCabinet)
  if (!Array.isArray(career.trophyCabinet)) career.trophyCabinet = [];
  const pushCabinetItem = (entry) => {
    const id = `${entry.category}|${entry.trophyKey}|${entry.season}|${entry.teamId || ''}`;
    if (!career.trophyCabinet.some(x => x.id === id)) {
      career.trophyCabinet.unshift({ id, ...entry });
    }
  };
  const uTeamObj = TEAM_MAP[career.userTeamId];
  if (leagueChampions[career.userLeague] === career.userTeamId) {
    pushCabinetItem({
      category: 'trophy',
      trophyKey: userLg.tier === 1 ? userLg.id : 'promotion',
      title: userLg.name,
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }
  if (userLg.tier === 2 && userOutcome.includes('Ascenso') && leagueChampions[career.userLeague] !== career.userTeamId) {
    const targetLg = LEAGUES[userLg.partner];
    pushCabinetItem({
      category: 'trophy',
      trophyKey: 'promotion',
      title: `Ascenso a ${targetLg?.name || '1ª División'}`,
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }
  EUROPE_ORDER.forEach(compId => {
    if (euroChampions[compId] === career.userTeamId) {
      pushCabinetItem({
        category: 'trophy',
        trophyKey: compId,
        title: EUROPEAN_COMPETITIONS[compId].name,
        season: seasonLbl,
        teamId: career.userTeamId,
        teamName: uTeamObj?.name || ''
      });
    }
  });
  if (cupChamp === career.userTeamId && cupInfo) {
    pushCabinetItem({
      category: 'trophy',
      trophyKey: cupInfo.id,
      title: cupInfo.name,
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }
  if (Array.isArray(career.seasonSupercupTrophies)) {
    career.seasonSupercupTrophies.forEach(scTitle => {
      pushCabinetItem({
        category: 'trophy',
        trophyKey: scTitle.toLowerCase().includes('europa') ? 'supercup_euro' : 'supercup',
        title: scTitle.replace(/^Campeón\s+/i, ''),
        season: seasonLbl,
        teamId: career.userTeamId,
        teamName: uTeamObj?.name || ''
      });
    });
  }
  if (seasonAwards.ballonDor.isUser) {
    pushCabinetItem({
      category: 'award',
      trophyKey: 'ballon_dor',
      title: 'Balón de Oro',
      recipient: seasonAwards.ballonDor.playerName,
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }
  if (seasonAwards.bestCoach.isUser) {
    pushCabinetItem({
      category: 'award',
      trophyKey: 'best_coach',
      title: 'Mejor Entrenador del Año',
      recipient: 'Tú (Mánager)',
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }
  if (seasonAwards.bestClub.isUser) {
    pushCabinetItem({
      category: 'award',
      trophyKey: 'best_club',
      title: 'Mejor Club del Año',
      recipient: uTeamObj?.name || '',
      season: seasonLbl,
      teamId: career.userTeamId,
      teamName: uTeamObj?.name || ''
    });
  }

  const record = {
    season: seasonLbl,
    userTeamId: career.userTeamId,
    userLeague: career.userLeague,
    userPos,
    userPts: userRow.pts,
    userOutcome,
    leagueChampions,
    euroChampions,
    cupChampion: cupChamp,
    trophies,
    seasonAwards,
    nextEuroQual
  };

  career.history.unshift(record);
  career.seasonSummary = {
    ...record,
    nextRosters,
    nextUserLeague,
    countryMovements,
    nextEuroSeeds,
    managerOffers,
    countryTier1Champ,
    countryTier1Runner
  };
  career.stage = 'season_end';
}

export function advanceCareerSeason(career, { acceptedOffer = null } = {}) {
  const sum = career.seasonSummary;
  if (!sum) return;

  career.seasonYear++;
  career.rosters = sum.nextRosters;

  const switchedClub = Boolean(acceptedOffer && TEAM_MAP[acceptedOffer.clubId]);
  if (switchedClub) {
    career.userTeamId = acceptedOffer.clubId;
    career.userLeague = acceptedOffer.leagueId;
    career.clubBudget = acceptedOffer.budget || 8.0;
    career.clubUpgrades = { strikers: 0, keeper: 0, mentality: 0, stadium: 0 };
    career.specialistOrder = [0, 1, 2, 3, 4];
    career.specialistStats = {};
    career.signedSpecialists = {};
    career.signedKeeper = null;
  } else {
    career.userLeague = sum.nextUserLeague;
  }

  const doubleRound = career.format === 'double';

  ALL_LEAGUE_ORDER.forEach(lgId => {
    career.schedules[lgId] = generateSchedule(career.rosters[lgId], doubleRound);
    career.roundsPlayed[lgId] = 0;
  });

  EUROPE_ORDER.forEach(compId => {
    career.europe[compId] = createEuropeanTournament(compId, sum.nextEuroSeeds[compId]);
  });

  career.euroStagesTriggered = 0;
  const nextCountryId = LEAGUES[career.userLeague]?.countryId || 'es';
  career.nationalCup = createNationalCup(nextCountryId, career.rosters, career.userTeamId);
  career.cupStagesTriggered = 0;
  career.playoffs = null;
  career.stage = 'active';
  career.boardUltimatum = false;
  career.seasonSupercupTrophies = [];

  // Configurar Supercopas oficiales de pretemporada si el club del usuario ganó título
  const supercups = [];
  const uId = career.userTeamId;
  if (sum.euroChampions?.ucl && sum.euroChampions?.uel && (uId === sum.euroChampions.ucl || uId === sum.euroChampions.uel)) {
    const opp = uId === sum.euroChampions.ucl ? sum.euroChampions.uel : sum.euroChampions.ucl;
    if (opp && opp !== uId) {
      supercups.push({
        id: `supercup_euro_${career.seasonYear}`,
        title: 'Supercopa de Europa UEFA',
        shortTitle: 'Supercopa de Europa',
        icon: '⭐',
        theme: 'ucl',
        home: sum.euroChampions.ucl,
        away: sum.euroChampions.uel,
        played: false,
        homeGoals: null,
        awayGoals: null,
        winner: null
      });
    }
  }
  if (!switchedClub && (uId === sum.countryTier1Champ || uId === sum.cupChampion)) {
    const opp = sum.countryTier1Champ === sum.cupChampion
      ? sum.countryTier1Runner
      : (uId === sum.countryTier1Champ ? sum.cupChampion : sum.countryTier1Champ);
    if (opp && opp !== uId) {
      const cObj = COUNTRIES[nextCountryId];
      supercups.push({
        id: `supercup_nat_${career.seasonYear}`,
        title: `Supercopa de ${cObj.name}`,
        shortTitle: `Supercopa ${cObj.name}`,
        icon: '👑',
        theme: cObj.tier1,
        home: uId,
        away: opp,
        played: false,
        homeGoals: null,
        awayGoals: null,
        winner: null
      });
    }
  }
  career.supercups = supercups;
  career.seasonSummary = null;

  // Prima de fin de temporada para invertir en mejoras del club (si sigues en tu club)
  ensureClubProgressionState(career);
  if (!switchedClub) {
    const seasonBonus = (sum.trophies?.length || 0) * 4.5 + (sum.userOutcome?.includes('Ascenso') ? 6.0 : 2.5);
    career.clubBudget = Number((career.clubBudget + seasonBonus).toFixed(1));
  }

  ensureCareerEventsState(career);
  ensureCareerExtrasState(career);
  career.positionHistory = [];
  career.seasonMissions = generateSeasonMissions(career);
  if (LEAGUES[career.userLeague]?.tier === 1) career.records.seasonsTier1 = (career.records.seasonsTier1 || 0) + 1;
  else career.records.seasonsTier2 = (career.records.seasonsTier2 || 0) + 1;
  career.activeBuffs = [];
  career.streak = 0;
  career.clubPulse.morale = switchedClub ? 76 : Math.min(90, Math.max(62, Math.round((career.clubPulse.morale + 74) / 2)));
  career.clubPulse.board = switchedClub ? 76 : Math.max(60, career.clubPulse.board);
  career.pendingEvent = createIntroPressEvent(career);
}

/**
 * Calcula los 3 Premios Oficiales de la Gala Balón de Oro al final de la temporada:
 * - Balón de Oro (Mejor Jugador / Estrella)
 * - Mejor Entrenador del Año (Coach of the Year)
 * - Mejor Club del Año (Club of the Year)
 */
function computeSeasonBallonDorAwards(career, {
  standingsMap,
  leagueChampions,
  euroChampions,
  cupChamp,
  userPos,
  userPts,
  userOutcome,
  trophies,
  userLg
}) {
  const uId = career.userTeamId;
  const clubScores = new Map();

  const addClubScore = (id, pts, reason) => {
    if (!id || !TEAM_MAP[id]) return;
    const prev = clubScores.get(id) || { id, score: 0, reasons: [] };
    prev.score += pts;
    if (reason && !prev.reasons.includes(reason)) prev.reasons.push(reason);
    clubScores.set(id, prev);
  };

  // Puntuación base para campeones europeos y de las 5 grandes ligas
  if (euroChampions.ucl) addClubScore(euroChampions.ucl, 44, 'Campeón Champions League');
  if (euroChampions.uel) addClubScore(euroChampions.uel, 28, 'Campeón Europa League');
  if (euroChampions.uecl) addClubScore(euroChampions.uecl, 20, 'Campeón Conference League');
  TOP_LEAGUE_ORDER.forEach(lgId => {
    const chId = leagueChampions[lgId];
    if (chId) addClubScore(chId, 30, `Campeón ${LEAGUES[lgId].shortName}`);
  });
  if (cupChamp) {
    const cupInfo = NATIONAL_CUPS[userLg.countryId];
    addClubScore(cupChamp, 22, `Campeón ${cupInfo?.shortName || 'Copa Nacional'}`);
  }
  if (Array.isArray(career.seasonSupercupTrophies) && career.seasonSupercupTrophies.length) {
    addClubScore(uId, career.seasonSupercupTrophies.length * 12, 'Campeón de Supercopa');
  }

  // Méritos especiales del club/entrenador del usuario (ascensos, podio, rendimiento heroico)
  const uTeam = TEAM_MAP[uId];
  const uRating = uTeam?.rating || 78;
  const promoted = userLg.tier === 2 && userOutcome.includes('Ascenso');
  if (promoted) {
    const promoBonus = leagueChampions[career.userLeague] === uId ? 36 : 28;
    addClubScore(uId, promoBonus, userOutcome);
  } else if (userLg.tier === 1 && userPos <= 4) {
    addClubScore(uId, (5 - userPos) * 5, `${userPos}º en ${userLg.shortName}`);
  }

  // Factor de mérito del entrenador (hazaña con club modesto + títulos)
  const coachScores = new Map();
  clubScores.forEach((v, id) => {
    const t = TEAM_MAP[id];
    const underdogBonus = id === uId ? Math.max(0, 88 - uRating) * 1.15 : Math.max(0, 86 - (t?.rating || 82)) * 0.4;
    const trophyCountBonus = id === uId ? trophies.length * 8 : 0;
    coachScores.set(id, {
      id,
      score: v.score + underdogBonus + trophyCountBonus,
      reasons: v.reasons
    });
  });
  if (!coachScores.has(uId)) {
    coachScores.set(uId, { id: uId, score: Math.max(6, userPts * 0.35), reasons: [`${userPos}º en ${userLg.shortName}`] });
  }

  // Ordenar candidatos
  const sortedClubs = [...clubScores.values()].sort((a, b) => b.score - a.score);
  const sortedCoaches = [...coachScores.values()].sort((a, b) => b.score - a.score);

  const bestClubEntry = sortedClubs[0] || { id: uId, reasons: ['Gran temporada'] };
  const bestCoachEntry = sortedCoaches[0] || { id: uId, reasons: ['Gran temporada'] };

  // Candidato al Balón de Oro (estrella del club ganador de Champions o del Mejor Club del Año, con bonus a especialistas del usuario)
  const bdoPool = sortedClubs.slice(0, 4).map(c => {
    let bdoScore = c.score + (TEAM_MAP[c.id]?.rating || 80) * 0.35;
    if (c.id === euroChampions.ucl) bdoScore += 14;
    if (c.id === uId && career.specialistStats) {
      const topGoals = Math.max(0, ...Object.values(career.specialistStats).map(s => s?.goals || 0));
      bdoScore += Math.min(18, topGoals * 1.4);
    }
    return { ...c, bdoScore };
  }).sort((a, b) => b.bdoScore - a.bdoScore);

  const bdoClubEntry = bdoPool[0] || bestClubEntry;
  const bdoClub = TEAM_MAP[bdoClubEntry.id] || uTeam;
  let bdoPlayerName = '';
  if (bdoClubEntry.id === uId) {
    const specs = getClubSpecialists(bdoClub, career);
    const bestSpec = [...specs].sort((a, b) => (b.stats?.goals || 0) - (a.stats?.goals || 0))[0];
    bdoPlayerName = bestSpec?.name || `Estrella de ${bdoClub.name}`;
  } else {
    const rivalSpecs = getClubSpecialists(bdoClub, null);
    bdoPlayerName = rivalSpecs[0]?.name || `Estrella de ${bdoClub.name}`;
  }

  const rivalCoachNames = [
    'C. Ancelotti', 'P. Guardiola', 'L. Enrique', 'X. Alonso', 'S. Inzaghi',
    'M. Arteta', 'H. Flick', 'A. Slot', 'D. Simeone', 'U. Emery'
  ];
  const coachClub = TEAM_MAP[bestCoachEntry.id] || uTeam;
  const clubWinner = TEAM_MAP[bestClubEntry.id] || uTeam;
  const rivalCoach = rivalCoachNames[(career.seasonYear + (coachClub?.id?.charCodeAt(0) || 0)) % rivalCoachNames.length];

  return {
    ballonDor: {
      playerName: bdoPlayerName,
      clubId: bdoClub.id,
      clubName: bdoClub.name,
      isUser: bdoClub.id === uId,
      reason: bdoClubEntry.reasons.slice(0, 2).join(' · ') || 'Temporada legendaria'
    },
    bestCoach: {
      coachName: bestCoachEntry.id === uId ? 'Tú (Mánager)' : rivalCoach,
      clubId: coachClub.id,
      clubName: coachClub.name,
      isUser: bestCoachEntry.id === uId,
      reason: bestCoachEntry.reasons.slice(0, 2).join(' · ') || 'Dirección magistral'
    },
    bestClub: {
      clubId: clubWinner.id,
      clubName: clubWinner.name,
      isUser: clubWinner.id === uId,
      reason: bestClubEntry.reasons.slice(0, 2).join(' · ') || 'Equipo del año'
    }
  };
}

export { EURO_STAGE_LABELS, getTournamentStage };
