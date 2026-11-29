import { LEAGUES, LEAGUE_ORDER, EUROPEAN_COMPETITIONS, EUROPE_ORDER, DIFFICULTY_PRESETS } from './leagues.js';
import { CLUBS_LALIGA } from './clubs-laliga.js';
import { CLUBS_PREMIER } from './clubs-premier.js';
import { CLUBS_SERIEA } from './clubs-seriea.js';
import { CLUBS_BUNDESLIGA } from './clubs-bundesliga.js';
import { CLUBS_LIGUE1 } from './clubs-ligue1.js';
import { CLUBS_EUROPE } from './clubs-europe.js';

export { LEAGUES, LEAGUE_ORDER, EUROPEAN_COMPETITIONS, EUROPE_ORDER, DIFFICULTY_PRESETS };

export const CLUBS_BY_LEAGUE = {
  laliga: CLUBS_LALIGA,
  premier: CLUBS_PREMIER,
  seriea: CLUBS_SERIEA,
  bundesliga: CLUBS_BUNDESLIGA,
  ligue1: CLUBS_LIGUE1,
  europe: CLUBS_EUROPE
};

export const ALL_CLUBS = [
  ...CLUBS_LALIGA,
  ...CLUBS_PREMIER,
  ...CLUBS_SERIEA,
  ...CLUBS_BUNDESLIGA,
  ...CLUBS_LIGUE1,
  ...CLUBS_EUROPE
];

export const TEAM_MAP = Object.fromEntries(ALL_CLUBS.map(club => [club.id, club]));

/**
 * Clasificados iniciales 2026/27 a Competiciones Europeas (16 equipos por torneo: 4 grupos de 4)
 * Basado en las plazas reales de la temporada 2026/27
 */
export const INITIAL_EUROPEAN_SEEDS_2026 = {
  ucl: [
    // Pot 1 & Top 5 leagues + Rest of Europe
    'rma', 'bar', 'atm', 'vil',
    'mci', 'ars', 'liv', 'avl',
    'int', 'nap', 'rom',
    'bay', 'bvb', 'rbl',
    'psg', 'spo'
  ],
  uel: [
    'bet', 'ath', 'rso',
    'mun', 'che', 'new',
    'mil', 'juv', 'ata',
    'b04', 'vfb', 'sge',
    'los', 'asm', 'por', 'psv'
  ],
  uecl: [
    'sev', 'cel',
    'tot', 'bha', 'nfo',
    'laz', 'fio', 'com',
    'scf', 'm05',
    'om', 'ol', 'rcl',
    'ben', 'gal', 'fey'
  ]
};

export function getClubLeagueInfo(teamId) {
  const club = TEAM_MAP[teamId];
  if (!club) return null;
  return LEAGUES[club.league] || { id: 'europe', name: 'Resto de Europa', shortName: 'Europa', flag: '🌍', accent: '#38bdf8' };
}
