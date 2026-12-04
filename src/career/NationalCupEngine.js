import { COUNTRIES, TEAM_MAP } from '../data/index.js';
import { NATIONAL_CUPS } from '../data/derbies.js';
import { shuffleArray, simulatePenaltyMatch } from './Simulation.js';

/**
 * Copa Nacional de 16 clubes por país (mezclando 1ª y 2ª División):
 * Octavos -> Cuartos -> Semifinales -> Gran Final (Muerte Súbita)
 * El campeón obtiene un trofeo, prima económica y plaza automática en Europa League.
 */
export const CUP_STAGES = ['r16', 'qf', 'sf', 'final'];

export const CUP_STAGE_LABELS = {
  r16: 'Octavos de Final',
  qf: 'Cuartos de Final',
  sf: 'Semifinales',
  final: 'Gran Final',
  finished: 'Finalizada'
};

export function createNationalCup(countryId, rosters, userTeamId) {
  const country = COUNTRIES[countryId];
  const cupInfo = NATIONAL_CUPS[countryId];
  if (!country || !cupInfo) return null;

  const t1 = [...(rosters[country.tier1] || [])];
  const t2 = [...(rosters[country.tier2] || [])];

  // Seleccionar 10 clubes de 1ª y 6 de 2ª (asegurando siempre al club del usuario)
  const selected = new Set();
  if (userTeamId && (t1.includes(userTeamId) || t2.includes(userTeamId))) {
    selected.add(userTeamId);
  }

  const topT1 = [...t1]
    .sort((a, b) => (TEAM_MAP[b]?.rating || 75) - (TEAM_MAP[a]?.rating || 75))
    .slice(0, 6);
  topT1.forEach(id => { if (selected.size < 16) selected.add(id); });

  const restT1 = shuffleArray(t1.filter(id => !selected.has(id)));
  for (const id of restT1) {
    if ([...selected].filter(x => t1.includes(x)).length >= 10) break;
    selected.add(id);
  }

  const poolT2 = shuffleArray(t2.filter(id => !selected.has(id)));
  for (const id of poolT2) {
    if (selected.size >= 16) break;
    selected.add(id);
  }

  // Relleno de seguridad si faltara alguno
  for (const id of restT1) {
    if (selected.size >= 16) break;
    selected.add(id);
  }

  const participants = shuffleArray([...selected]).slice(0, 16);
  const r16 = [];
  for (let i = 0; i < 16; i += 2) {
    // En Copa, si un 2ª se cruza con un 1ª, el equipo de menor categoría juega en casa (formato real!)
    let home = participants[i];
    let away = participants[i + 1];
    const hIsT2 = t2.includes(home);
    const aIsT2 = t2.includes(away);
    if (aIsT2 && !hIsT2) [home, away] = [away, home];
    r16.push({ home, away, homeGoals: null, awayGoals: null, played: false, winner: null });
  }

  return {
    cupId: cupInfo.id,
    countryId,
    teams: participants,
    stageIndex: 0, // 0..3 -> CUP_STAGES, 4 -> finished
    r16,
    qf: null,
    sf: null,
    final: null,
    champion: null
  };
}

export function getNationalCupStage(cup) {
  if (!cup) return 'finished';
  return cup.stageIndex >= CUP_STAGES.length ? 'finished' : CUP_STAGES[cup.stageIndex];
}

export function getCupCurrentStageMatches(cup) {
  const stage = getNationalCupStage(cup);
  if (stage === 'finished') return [];
  if (stage === 'r16' && cup.r16) return cup.r16;
  if (stage === 'qf' && cup.qf) return cup.qf;
  if (stage === 'sf' && cup.sf) return cup.sf;
  if (stage === 'final' && cup.final) return [cup.final];
  return [];
}

export function findTeamMatchInCupStage(cup, teamId) {
  if (!cup || !teamId) return null;
  const stage = getNationalCupStage(cup);
  if (stage === 'finished') return null;
  const matches = getCupCurrentStageMatches(cup);
  const m = matches.find(x => !x.played && (x.home === teamId || x.away === teamId));
  if (!m) return null;
  const cupInfo = NATIONAL_CUPS[cup.countryId];
  return {
    cupId: cup.cupId,
    countryId: cup.countryId,
    cupInfo,
    stage,
    stageLabel: CUP_STAGE_LABELS[stage],
    match: m
  };
}

function buildNextCupRound(cup, stage) {
  if (stage === 'r16') {
    cup.qf = [
      { home: cup.r16[0].winner, away: cup.r16[1].winner, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: cup.r16[2].winner, away: cup.r16[3].winner, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: cup.r16[4].winner, away: cup.r16[5].winner, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: cup.r16[6].winner, away: cup.r16[7].winner, homeGoals: null, awayGoals: null, played: false, winner: null }
    ];
  } else if (stage === 'qf') {
    cup.sf = [
      { home: cup.qf[0].winner, away: cup.qf[1].winner, homeGoals: null, awayGoals: null, played: false, winner: null },
      { home: cup.qf[2].winner, away: cup.qf[3].winner, homeGoals: null, awayGoals: null, played: false, winner: null }
    ];
  } else if (stage === 'sf') {
    cup.final = {
      home: cup.sf[0].winner,
      away: cup.sf[1].winner,
      homeGoals: null,
      awayGoals: null,
      played: false,
      winner: null
    };
  } else if (stage === 'final') {
    cup.champion = cup.final.winner;
  }
}

export function resolveNationalCupStage(cup, userMatchResult = null) {
  const stage = getNationalCupStage(cup);
  if (stage === 'finished') return [];
  const matches = getCupCurrentStageMatches(cup);
  const summary = [];

  matches.forEach(m => {
    if (userMatchResult && m.home === userMatchResult.homeId && m.away === userMatchResult.awayId) {
      m.homeGoals = userMatchResult.homeGoals;
      m.awayGoals = userMatchResult.awayGoals;
      m.played = true;
      m.winner = m.homeGoals > m.awayGoals ? m.home : m.away;
    } else if (!m.played) {
      const sim = simulatePenaltyMatch(m.home, m.away, true);
      m.homeGoals = sim.homeGoals;
      m.awayGoals = sim.awayGoals;
      m.played = true;
      m.winner = m.homeGoals > m.awayGoals ? m.home : m.away;
    }
    summary.push({
      home: m.home,
      away: m.away,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals
    });
  });

  buildNextCupRound(cup, stage);
  cup.stageIndex++;
  return summary;
}

export function getTeamNationalCupStatus(cup, teamId) {
  if (!cup || !teamId) return { participating: false, alive: false, label: '' };
  const cupInfo = NATIONAL_CUPS[cup.countryId];
  if (cup.champion === teamId) {
    return { participating: true, alive: true, champion: true, label: `🏆 ¡CAMPEÓN DE LA ${cupInfo.name.toUpperCase()}! (+Plaza Europa League)` };
  }
  const pending = findTeamMatchInCupStage(cup, teamId);
  if (pending) {
    const rivalId = pending.match.home === teamId ? pending.match.away : pending.match.home;
    const rivalName = TEAM_MAP[rivalId]?.name || 'Rival';
    return { participating: true, alive: true, champion: false, label: `${cupInfo.icon} En ${pending.stageLabel} · vs ${rivalName}` };
  }
  let where = 'Octavos de Final';
  if (cup.final && (cup.final.home === teamId || cup.final.away === teamId)) where = 'Gran Final (Subcampeón)';
  else if (cup.sf && cup.sf.some(m => m.home === teamId || m.away === teamId)) where = 'Semifinales';
  else if (cup.qf && cup.qf.some(m => m.home === teamId || m.away === teamId)) where = 'Cuartos de Final';
  return { participating: true, alive: false, champion: false, label: `Eliminado en ${where}` };
}
