/**
 * Definición de las 5 Grandes Ligas Europeas y Competiciones UEFA (Temporada 2026/27)
 */

export const LEAGUES = {
  laliga: {
    id: 'laliga',
    name: 'LaLiga EA Sports',
    shortName: 'LaLiga',
    country: 'España',
    flag: '🇪🇸',
    teamCount: 20,
    uclSpots: 4,
    uelSpots: 2,
    ueclSpots: 1,
    relegationCount: 3,
    accent: '#ef4444',
    accent2: '#f59e0b',
    ledColors: ['#dc2626', '#111827'],
    ledText: 'LALIGA EA SPORTS  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  premier: {
    id: 'premier',
    name: 'Premier League',
    shortName: 'Premier',
    country: 'Inglaterra',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    teamCount: 20,
    uclSpots: 4,
    uelSpots: 2,
    ueclSpots: 1,
    relegationCount: 3,
    accent: '#a855f7',
    accent2: '#38bdf8',
    ledColors: ['#3b0764', '#06b6d4'],
    ledText: 'PREMIER LEAGUE  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  seriea: {
    id: 'seriea',
    name: 'Serie A Enilive',
    shortName: 'Serie A',
    country: 'Italia',
    flag: '🇮🇹',
    teamCount: 20,
    uclSpots: 4,
    uelSpots: 2,
    ueclSpots: 1,
    relegationCount: 3,
    accent: '#0ea5e9',
    accent2: '#22c55e',
    ledColors: ['#0369a1', '#0f172a'],
    ledText: 'SERIE A ENILIVE  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  bundesliga: {
    id: 'bundesliga',
    name: 'Bundesliga',
    shortName: 'Bundesliga',
    country: 'Alemania',
    flag: '🇩🇪',
    teamCount: 18,
    uclSpots: 4,
    uelSpots: 2,
    ueclSpots: 1,
    relegationCount: 3,
    accent: '#e11d48',
    accent2: '#facc15',
    ledColors: ['#be123c', '#18181b'],
    ledText: 'BUNDESLIGA  ·  2026/27  ·  PENALTY FEVER PRO'
  },
  ligue1: {
    id: 'ligue1',
    name: "Ligue 1 McDonald's",
    shortName: 'Ligue 1',
    country: 'Francia',
    flag: '🇫🇷',
    teamCount: 18,
    uclSpots: 3,
    uelSpots: 2,
    ueclSpots: 1,
    relegationCount: 3,
    accent: '#3b82f6',
    accent2: '#f43f5e',
    ledColors: ['#1d4ed8', '#0f172a'],
    ledText: "LIGUE 1 MCDONALD'S  ·  2026/27  ·  PENALTY FEVER PRO"
  }
};

export const LEAGUE_ORDER = ['laliga', 'premier', 'seriea', 'bundesliga', 'ligue1'];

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
    skyTop: '#03081c',
    skyMid: '#0b1d4d',
    skyLow: '#1b3a84',
    floodlight: 'rgba(147, 197, 253, 0.56)',
    ledColors: ['#0f256e', '#1d4ed8'],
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
    skyTop: '#110703',
    skyMid: '#2a1208',
    skyLow: '#4f200b',
    floodlight: 'rgba(253, 186, 116, 0.52)',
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
    skyMid: '#0a291d',
    skyLow: '#114732',
    floodlight: 'rgba(110, 231, 183, 0.48)',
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
    meterSpeeds: [1.35, 1.62, 1.88],
    gkSkillBonus: -0.05,
    cpuMissBonus: 0.03,
    hintLeadTime: 0.72
  },
  pro: {
    id: 'pro',
    label: 'Profesional',
    meterSpeeds: [1.56, 1.88, 2.16],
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
