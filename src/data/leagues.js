/**
 * Definición de los 5 Países Top (1ª y 2ª División) y Competiciones UEFA — Temporada 2026/27
 */

export const COUNTRIES = {
  es: { id: 'es', name: 'España', flag: '🇪🇸', tier1: 'laliga', tier2: 'laliga2', promotedCount: 3 },
  en: { id: 'en', name: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', tier1: 'premier', tier2: 'championship', promotedCount: 3 },
  it: { id: 'it', name: 'Italia', flag: '🇮🇹', tier1: 'seriea', tier2: 'serieb', promotedCount: 3 },
  de: { id: 'de', name: 'Alemania', flag: '🇩🇪', tier1: 'bundesliga', tier2: 'bundesliga2', promotedCount: 3 },
  fr: { id: 'fr', name: 'Francia', flag: '🇫🇷', tier1: 'ligue1', tier2: 'ligue2', promotedCount: 3 }
};

export const COUNTRY_ORDER = ['es', 'en', 'it', 'de', 'fr'];

export const LEAGUES = {
  laliga: {
    id: 'laliga', countryId: 'es', tier: 1, partner: 'laliga2',
    name: 'LaLiga EA Sports', shortName: 'LaLiga', country: 'España', flag: '🇪🇸',
    teamCount: 20, uclSpots: 4, uelSpots: 2, ueclSpots: 1, relegationCount: 3,
    apiLeague: 'Spanish La Liga',
    accent: '#ef4444', accent2: '#f59e0b',
    ledColors: ['#dc2626', '#111827'],
    ledText: 'LALIGA EA SPORTS  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  laliga2: {
    id: 'laliga2', countryId: 'es', tier: 2, partner: 'laliga',
    name: 'LaLiga Hypermotion', shortName: '2ª España', country: 'España', flag: '🇪🇸',
    teamCount: 22, directPromo: 2, playoffSpots: 4, relegationCount: 4,
    apiLeague: 'Spanish La Liga 2',
    accent: '#22c55e', accent2: '#38bdf8',
    ledColors: ['#15803d', '#0f172a'],
    ledText: 'LALIGA HYPERMOTION  ·  CAMINO A PRIMERA  ·  2026/27'
  },
  premier: {
    id: 'premier', countryId: 'en', tier: 1, partner: 'championship',
    name: 'Premier League', shortName: 'Premier', country: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    teamCount: 20, uclSpots: 4, uelSpots: 2, ueclSpots: 1, relegationCount: 3,
    apiLeague: 'English Premier League',
    accent: '#a855f7', accent2: '#38bdf8',
    ledColors: ['#3b0764', '#06b6d4'],
    ledText: 'PREMIER LEAGUE  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  championship: {
    id: 'championship', countryId: 'en', tier: 2, partner: 'premier',
    name: 'EFL Championship', shortName: 'Championship', country: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    teamCount: 24, directPromo: 2, playoffSpots: 4, relegationCount: 3,
    apiLeague: 'English League Championship',
    accent: '#f59e0b', accent2: '#38bdf8',
    ledColors: ['#1e3a8a', '#b45309'],
    ledText: 'EFL CHAMPIONSHIP  ·  ROAD TO PREMIER LEAGUE  ·  2026/27'
  },
  seriea: {
    id: 'seriea', countryId: 'it', tier: 1, partner: 'serieb',
    name: 'Serie A Enilive', shortName: 'Serie A', country: 'Italia', flag: '🇮🇹',
    teamCount: 20, uclSpots: 4, uelSpots: 2, ueclSpots: 1, relegationCount: 3,
    apiLeague: 'Italian Serie A',
    accent: '#0ea5e9', accent2: '#22c55e',
    ledColors: ['#0369a1', '#0f172a'],
    ledText: 'SERIE A ENILIVE  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  serieb: {
    id: 'serieb', countryId: 'it', tier: 2, partner: 'seriea',
    name: 'Serie BKT', shortName: 'Serie B', country: 'Italia', flag: '🇮🇹',
    teamCount: 20, directPromo: 2, playoffSpots: 4, relegationCount: 3,
    apiLeague: 'Italian Serie B',
    accent: '#06b6d4', accent2: '#22c55e',
    ledColors: ['#0e7490', '#111827'],
    ledText: 'SERIE BKT  ·  VERSO LA SERIE A  ·  2026/27'
  },
  bundesliga: {
    id: 'bundesliga', countryId: 'de', tier: 1, partner: 'bundesliga2',
    name: 'Bundesliga', shortName: 'Bundesliga', country: 'Alemania', flag: '🇩🇪',
    teamCount: 18, uclSpots: 4, uelSpots: 2, ueclSpots: 1, relegationCount: 3,
    apiLeague: 'German Bundesliga',
    accent: '#e11d48', accent2: '#facc15',
    ledColors: ['#be123c', '#18181b'],
    ledText: 'BUNDESLIGA  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  bundesliga2: {
    id: 'bundesliga2', countryId: 'de', tier: 2, partner: 'bundesliga',
    name: '2. Bundesliga', shortName: '2. Bundesliga', country: 'Alemania', flag: '🇩🇪',
    teamCount: 18, directPromo: 2, playoffSpots: 4, relegationCount: 3,
    apiLeague: 'German 2. Bundesliga',
    accent: '#f43f5e', accent2: '#f59e0b',
    ledColors: ['#9f1239', '#18181b'],
    ledText: '2. BUNDESLIGA  ·  AUFSTIEG 2026/27  ·  PENALTY FEVER PRO'
  },
  ligue1: {
    id: 'ligue1', countryId: 'fr', tier: 1, partner: 'ligue2',
    name: "Ligue 1 McDonald's", shortName: 'Ligue 1', country: 'Francia', flag: '🇫🇷',
    teamCount: 18, uclSpots: 3, uelSpots: 2, ueclSpots: 1, relegationCount: 3,
    apiLeague: 'French Ligue 1',
    accent: '#3b82f6', accent2: '#f43f5e',
    ledColors: ['#1d4ed8', '#0f172a'],
    ledText: "LIGUE 1 MCDONALD'S  ·  2026/27  ·  PENALTY FEVER PRO"
  },
  ligue2: {
    id: 'ligue2', countryId: 'fr', tier: 2, partner: 'ligue1',
    name: 'Ligue 2 BKT', shortName: 'Ligue 2', country: 'Francia', flag: '🇫🇷',
    teamCount: 18, directPromo: 2, playoffSpots: 4, relegationCount: 3,
    apiLeague: 'French Ligue 2',
    accent: '#38bdf8', accent2: '#22c55e',
    ledColors: ['#0284c7', '#0f172a'],
    ledText: 'LIGUE 2 BKT  ·  OBJECTIF LIGUE 1  ·  2026/27'
  }
};

export const TOP_LEAGUE_ORDER = ['laliga', 'premier', 'seriea', 'bundesliga', 'ligue1'];
export const SECOND_LEAGUE_ORDER = ['laliga2', 'championship', 'serieb', 'bundesliga2', 'ligue2'];
export const ALL_LEAGUE_ORDER = [
  'laliga', 'laliga2',
  'premier', 'championship',
  'seriea', 'serieb',
  'bundesliga', 'bundesliga2',
  'ligue1', 'ligue2'
];

// Alias de compatibilidad
export const LEAGUE_ORDER = TOP_LEAGUE_ORDER;

export const EUROPEAN_COMPETITIONS = {
  ucl: {
    id: 'ucl',
    name: 'UEFA Champions League',
    shortName: 'Champions League',
    abbr: 'UCL',
    icon: '⭐',
    tier: 1,
    accent: '#3b82f6',
    accent2: '#60a5fa',
    skyTop: '#020618',
    skyMid: '#0a1b4a',
    skyLow: '#1b3b88',
    floodlight: 'rgba(147, 197, 253, 0.62)',
    ledColors: ['#0f256e', '#2563eb'],
    ledText: '★  UEFA CHAMPIONS LEAGUE  ★  2026/27  ★  THE CHAMPIONS  ★',
    ballTheme: 'ucl'
  },
  uel: {
    id: 'uel',
    name: 'UEFA Europa League',
    shortName: 'Europa League',
    abbr: 'UEL',
    icon: '🔥',
    tier: 2,
    accent: '#f97316',
    accent2: '#fb923c',
    skyTop: '#120703',
    skyMid: '#2d1206',
    skyLow: '#57220a',
    floodlight: 'rgba(253, 186, 116, 0.56)',
    ledColors: ['#ea580c', '#18181b'],
    ledText: 'UEFA EUROPA LEAGUE  ·  2026/27  ·  ROAD TO THE FINAL',
    ballTheme: 'uel'
  },
  uecl: {
    id: 'uecl',
    name: 'UEFA Conference League',
    shortName: 'Conference League',
    abbr: 'UECL',
    icon: '🟢',
    tier: 3,
    accent: '#10b981',
    accent2: '#34d399',
    skyTop: '#03120c',
    skyMid: '#0a2c1f',
    skyLow: '#124d36',
    floodlight: 'rgba(110, 231, 183, 0.52)',
    ledColors: ['#059669', '#090d16'],
    ledText: 'UEFA CONFERENCE LEAGUE  ·  2026/27  ·  EUROPEAN GLORY',
    ballTheme: 'uecl'
  }
};

export const EUROPE_ORDER = ['ucl', 'uel', 'uecl'];

export const DIFFICULTY_PRESETS = {
  normal: {
    id: 'normal',
    label: 'Normal',
    meterSpeeds: [1.34, 1.60, 1.86],
    gkSkillBonus: -0.05,
    cpuMissBonus: 0.03,
    hintLeadTime: 0.72
  },
  pro: {
    id: 'pro',
    label: 'Profesional',
    meterSpeeds: [1.56, 1.86, 2.15],
    gkSkillBonus: 0.04,
    cpuMissBonus: 0,
    hintLeadTime: 0.62
  },
  legend: {
    id: 'legend',
    label: 'Leyenda',
    meterSpeeds: [1.82, 2.15, 2.46],
    gkSkillBonus: 0.13,
    cpuMissBonus: -0.025,
    hintLeadTime: 0.52
  }
};
