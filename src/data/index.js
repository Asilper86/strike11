import {
  COUNTRIES,
  COUNTRY_ORDER,
  LEAGUES,
  LEAGUE_ORDER,
  TOP_LEAGUE_ORDER,
  SECOND_LEAGUE_ORDER,
  ALL_LEAGUE_ORDER,
  EUROPEAN_COMPETITIONS,
  EUROPE_ORDER,
  DIFFICULTY_PRESETS
} from './leagues.js';
import { CLUBS_LALIGA } from './clubs-laliga.js';
import { CLUBS_LALIGA2 } from './clubs-laliga2.js';
import { CLUBS_PREMIER } from './clubs-premier.js';
import { CLUBS_CHAMPIONSHIP } from './clubs-championship.js';
import { CLUBS_SERIEA } from './clubs-seriea.js';
import { CLUBS_SERIEB } from './clubs-serieb.js';
import { CLUBS_BUNDESLIGA } from './clubs-bundesliga.js';
import { CLUBS_BUNDESLIGA2 } from './clubs-bundesliga2.js';
import { CLUBS_LIGUE1 } from './clubs-ligue1.js';
import { CLUBS_LIGUE2 } from './clubs-ligue2.js';
import { CLUBS_EUROPE } from './clubs-europe.js';

export {
  COUNTRIES,
  COUNTRY_ORDER,
  LEAGUES,
  LEAGUE_ORDER,
  TOP_LEAGUE_ORDER,
  SECOND_LEAGUE_ORDER,
  ALL_LEAGUE_ORDER,
  EUROPEAN_COMPETITIONS,
  EUROPE_ORDER,
  DIFFICULTY_PRESETS
};

export const CLUBS_BY_LEAGUE = {
  laliga: CLUBS_LALIGA,
  laliga2: CLUBS_LALIGA2,
  premier: CLUBS_PREMIER,
  championship: CLUBS_CHAMPIONSHIP,
  seriea: CLUBS_SERIEA,
  serieb: CLUBS_SERIEB,
  bundesliga: CLUBS_BUNDESLIGA,
  bundesliga2: CLUBS_BUNDESLIGA2,
  ligue1: CLUBS_LIGUE1,
  ligue2: CLUBS_LIGUE2,
  europe: CLUBS_EUROPE
};

export const ALL_CLUBS = [
  ...CLUBS_LALIGA,
  ...CLUBS_LALIGA2,
  ...CLUBS_PREMIER,
  ...CLUBS_CHAMPIONSHIP,
  ...CLUBS_SERIEA,
  ...CLUBS_SERIEB,
  ...CLUBS_BUNDESLIGA,
  ...CLUBS_BUNDESLIGA2,
  ...CLUBS_LIGUE1,
  ...CLUBS_LIGUE2,
  ...CLUBS_EUROPE
];

export const TEAM_MAP = Object.fromEntries(ALL_CLUBS.map(club => [club.id, club]));

/**
 * Clasificados iniciales 2026/27 a Competiciones Europeas (16 equipos por torneo)
 * En Temporada 2+, todos los clasificados se calculan dinámicamente desde la tabla de 1ª División de las 5 ligas.
 */
export const INITIAL_EUROPEAN_SEEDS_2026 = {
  ucl: [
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
  return LEAGUES[club.league] || { id: 'europe', name: 'Resto de Europa', shortName: 'Europa', flag: '🌍', accent: '#38bdf8', tier: 1 };
}
