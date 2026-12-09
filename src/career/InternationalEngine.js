import { TEAM_MAP } from '../data/index.js';
import {
  INTERNATIONAL_COMPETITIONS,
  WORLD_CUP_DEFAULT_IDS,
  EURO_DEFAULT_IDS,
  NATIONAL_TEAMS
} from '../data/national-teams.js';
import { shuffleArray, simulatePenaltyMatch, computeStandings } from './Simulation.js';

const INTL_CUP_KEY = 'strike11_intl_cup_v1';

export const INTL_STAGES_WC = ['group_1', 'group_2', 'group_3', 'r16', 'qf', 'sf', 'final'];
export const INTL_STAGES_EURO = ['group_1', 'group_2', 'group_3', 'qf', 'sf', 'final'];

export const INTL_STAGE_LABELS = {
  group_1: 'Fase de Grupos · J1',
  group_2: 'Fase de Grupos · J2',
  group_3: 'Fase de Grupos · J3',
  r16: 'Octavos de Final',
  qf: 'Cuartos de Final',
  sf: 'Semifinales',
  final: 'Gran Final',
  finished: 'Finalizada'
};

function getStagesForComp(compId) {
  return compId === 'worldcup' ? INTL_STAGES_WC : INTL_STAGES_EURO;
}

export function getIntlStage(tourney) {
  if (!tourney) return 'finished';
  const stages = getStagesForComp(tourney.compId);
  return tourney.stageIndex >= stages.length ? 'finished' : stages[tourney.stageIndex];
}

export function getIntlGroupStandings(group) {
  return computeStandings(group.teams, group.rounds);
}

function sortGroupRows(a, b) {
  return b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || a.team.name.localeCompare(b.team.name, 'es');
}

export function getIntlBestRunnersUpIds(tourney) {
  if (!tourney || !tourney.groups || tourney.groups.length !== 6) return new Set();
  const runners = tourney.groups
    .map(g => {
      const st = getIntlGroupStandings(g);
      return { ...st[1], groupName: g.name };
    })
    .sort(sortGroupRows);
  return new Set(runners.slice(0, 2).map(r => r.id));
}

export function createInternationalCup(compId, userTeamId, difficulty = 'pro') {
  const isWc = compId === 'worldcup';
  const basePool = isWc ? [...WORLD_CUP_DEFAULT_IDS] : [...EURO_DEFAULT_IDS];
  const targetSize = isWc ? 32 : 24;
  const groupCount = targetSize / 4; // 8 para Mundial, 6 para Eurocopa

  if (userTeamId && !basePool.includes(userTeamId) && TEAM_MAP[userTeamId]) {
    basePool[basePool.length - 1] = userTeamId;
  }

  const finalIds = [...new Set(basePool)].slice(0, targetSize);
  const sorted = [...finalIds].sort((a, b) => (TEAM_MAP[b]?.rating || 80) - (TEAM_MAP[a]?.rating || 80));
  const pots = [
    shuffleArray(sorted.slice(0, groupCount)),
    shuffleArray(sorted.slice(groupCount, groupCount * 2)),
    shuffleArray(sorted.slice(groupCount * 2, groupCount * 3)),
    shuffleArray(sorted.slice(groupCount * 3, groupCount * 4))
  ];

  const groupNames = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, groupCount);
  const groups = groupNames.map((name, idx) => {
    const teams = [pots[0][idx], pots[1][idx], pots[2][idx], pots[3][idx]];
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
    type: 'international_cup',
    compId,
    userTeamId,
    difficulty,
    updatedAt: new Date().toISOString(),
    tournament: {
      compId,
      teams: finalIds,
      groups,
      stageIndex: 0,
      r16: null,
      qf: null,
      sf: null,
      final: null,
      champion: null
    }
  };
}

function buildRoundOf16(tourney) {
  const st = tourney.groups.map(g => ({ name: g.name, rows: getIntlGroupStandings(g) }));
  const pairs = [
    [st[0].rows[0].id, st[1].rows[1].id],
    [st[2].rows[0].id, st[3].rows[1].id],
    [st[4].rows[0].id, st[5].rows[1].id],
    [st[6].rows[0].id, st[7].rows[1].id],
    [st[1].rows[0].id, st[0].rows[1].id],
    [st[3].rows[0].id, st[2].rows[1].id],
    [st[5].rows[0].id, st[4].rows[1].id],
    [st[7].rows[0].id, st[6].rows[1].id]
  ];
  tourney.r16 = pairs.map(([home, away]) => ({
    home, away, homeGoals: null, awayGoals: null, played: false, winner: null
  }));
}

function buildQuarterFinalsFromGroups(tourney) {
  const st = tourney.groups.map(g => ({ name: g.name, rows: getIntlGroupStandings(g) }));
  const winners = st.map(g => ({ ...g.rows[0], groupName: g.name })).sort(sortGroupRows);
  const runners = st.map(g => ({ ...g.rows[1], groupName: g.name })).sort(sortGroupRows).slice(0, 2);
  const pairs = [
    [winners[0].id, runners[1].id],
    [winners[1].id, runners[0].id],
    [winners[2].id, winners[5].id],
    [winners[3].id, winners[4].id]
  ];
  tourney.qf = pairs.map(([home, away]) => ({
    home, away, homeGoals: null, awayGoals: null, played: false, winner: null
  }));
}

function buildNextKnockout(matches) {
  const res = [];
  for (let i = 0; i < matches.length; i += 2) {
    res.push({
      home: matches[i].winner,
      away: matches[i + 1].winner,
      homeGoals: null,
      awayGoals: null,
      played: false,
      winner: null
    });
  }
  return res;
}

export function findTeamMatchInIntlStage(tourney, teamId) {
  const stage = getIntlStage(tourney);
  if (stage === 'finished') return null;
  const compInfo = INTERNATIONAL_COMPETITIONS[tourney.compId];

  if (stage.startsWith('group_')) {
    const rIdx = Number(stage.split('_')[1]) - 1;
    for (const g of tourney.groups) {
      const m = g.rounds[rIdx]?.find(x => !x.played && (x.home === teamId || x.away === teamId));
      if (m) {
        return { stage, stageLabel: `${INTL_STAGE_LABELS[stage]} · Grupo ${g.name}`, isKnockout: false, match: m, compInfo };
      }
    }
    return null;
  }

  const list = stage === 'final' ? (tourney.final ? [tourney.final] : []) : (tourney[stage] || []);
  const m = list.find(x => !x.played && (x.home === teamId || x.away === teamId));
  if (!m) return null;
  return { stage, stageLabel: INTL_STAGE_LABELS[stage], isKnockout: true, match: m, compInfo };
}

export function resolveIntlStage(tourney, userMatchOutcome = null) {
  const stage = getIntlStage(tourney);
  if (stage === 'finished') return { stage: 'finished', results: [] };
  const results = [];

  const applyMatch = (m, isKo) => {
    if (m.played) return;
    if (userMatchOutcome && userMatchOutcome.match === m) {
      m.homeGoals = userMatchOutcome.homeGoals;
      m.awayGoals = userMatchOutcome.awayGoals;
    } else {
      const sim = simulatePenaltyMatch(m.home, m.away, isKo);
      m.homeGoals = sim.homeGoals;
      m.awayGoals = sim.awayGoals;
    }
    m.played = true;
    if (isKo) m.winner = m.homeGoals >= m.awayGoals ? m.home : m.away;
    results.push({ home: m.home, away: m.away, homeGoals: m.homeGoals, awayGoals: m.awayGoals });
  };

  if (stage.startsWith('group_')) {
    const rIdx = Number(stage.split('_')[1]) - 1;
    tourney.groups.forEach(g => g.rounds[rIdx].forEach(m => applyMatch(m, false)));
    tourney.stageIndex++;
    if (stage === 'group_3') {
      if (tourney.compId === 'worldcup') buildRoundOf16(tourney);
      else buildQuarterFinalsFromGroups(tourney);
    }
  } else if (stage === 'r16') {
    tourney.r16.forEach(m => applyMatch(m, true));
    tourney.qf = buildNextKnockout(tourney.r16);
    tourney.stageIndex++;
  } else if (stage === 'qf') {
    tourney.qf.forEach(m => applyMatch(m, true));
    tourney.sf = buildNextKnockout(tourney.qf);
    tourney.stageIndex++;
  } else if (stage === 'sf') {
    tourney.sf.forEach(m => applyMatch(m, true));
    const finalArr = buildNextKnockout(tourney.sf);
    tourney.final = finalArr[0];
    tourney.stageIndex++;
  } else if (stage === 'final') {
    applyMatch(tourney.final, true);
    tourney.champion = tourney.final.winner;
    tourney.stageIndex++;
  }

  return { stage, results, champion: tourney.champion };
}

export function saveIntlCup(cup) {
  try {
    if (cup) {
      cup.updatedAt = new Date().toISOString();
      localStorage.setItem(INTL_CUP_KEY, JSON.stringify(cup));
    } else {
      localStorage.removeItem(INTL_CUP_KEY);
    }
  } catch (_) {}
}

export function loadIntlCup() {
  try {
    const raw = localStorage.getItem(INTL_CUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.type !== 'international_cup' || !TEAM_MAP[parsed.userTeamId] || !parsed.tournament) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

export { INTERNATIONAL_COMPETITIONS, NATIONAL_TEAMS };
