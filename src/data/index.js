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
import { NATIONAL_TEAMS, INTERNATIONAL_COMPETITIONS } from './national-teams.js';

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
  DIFFICULTY_PRESETS,
  NATIONAL_TEAMS,
  INTERNATIONAL_COMPETITIONS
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

export const TEAM_MAP = Object.fromEntries([...ALL_CLUBS, ...NATIONAL_TEAMS].map(team => [team.id, team]));

/**
 * Clasificados iniciales 2026/27 a Competiciones Europeas:
 * - Champions League: 24 clubes (6 grupos de 4 — 4 LaLiga, 4 Premier, 4 Serie A, 4 Bundesliga, 3 Ligue 1 + 5 Resto de Europa)
 * - Europa League: 16 clubes (4 grupos de 4 — 2 de cada gran liga + 6 Resto de Europa)
 * - Conference League: 16 clubes (4 grupos de 4 — clasificados 7º/6º + coeficiente + Resto de Europa)
 * En Temporada 2+, todos los clasificados se calculan dinámicamente respetando al 100% las plazas de liga y campeones UEFA.
 */
export const INITIAL_EUROPEAN_SEEDS_2026 = {
  ucl: [
    'rma', 'bar', 'atm', 'ath',
    'mci', 'ars', 'liv', 'che',
    'int', 'nap', 'mil', 'juv',
    'bay', 'b04', 'bvb', 'rbl',
    'psg', 'asm', 'om',
    'spo', 'ben', 'por', 'psv', 'gal'
  ],
  uel: [
    'vil', 'bet',
    'avl', 'mun',
    'ata', 'rom',
    'sge', 'vfb',
    'los', 'ol',
    'fen', 'fey', 'ajx', 'bru', 'sha', 'bod'
  ],
  uecl: [
    'rso', 'sev',
    'new', 'tot', 'bha',
    'laz', 'fio',
    'scf', 'm05',
    'nic', 'rcl',
    'slp', 'cel2', 'oly', 'aek', 'sal'
  ]
};

export function getClubLeagueInfo(teamId) {
  const club = TEAM_MAP[teamId];
  if (!club) return null;
  if (club.isNational) {
    return { id: 'international', name: 'Selección Nacional', shortName: club.confed || 'Selección', flag: club.flag || '🌍', accent: '#f59e0b', tier: 1 };
  }
  return LEAGUES[club.league] || { id: 'europe', name: 'Resto de Europa', shortName: 'Europa', flag: '🌍', accent: '#38bdf8', tier: 1 };
}
