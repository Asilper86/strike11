/**
 * Selecciones Nacionales (32 selecciones para Mundial 2026 y 24 europeas para Eurocopa)
 * IDs con prefijo 'nt_' para evitar cualquier colisión con los 214 clubes.
 */

export const INTERNATIONAL_COMPETITIONS = {
  worldcup: {
    id: 'worldcup',
    name: 'Copa del Mundo 2026',
    shortName: 'Mundial 2026',
    abbr: 'WC26',
    icon: '🌍',
    teamCount: 32,
    accent: '#f59e0b',
    accent2: '#38bdf8',
    skyTop: '#03081a',
    skyMid: '#0c1f4a',
    skyLow: '#1d4d7c',
    floodlight: 'rgba(253, 224, 71, 0.58)',
    ledColors: ['#b45309', '#0f172a'],
    ledText: '★  COPA DEL MUNDO 2026  ★  STRIKE11 INTERNATIONAL  ★  32 SELECCIONES  ★',
    ballTheme: 'ucl'
  },
  euro: {
    id: 'euro',
    name: 'Eurocopa UEFA',
    shortName: 'Eurocopa',
    abbr: 'EURO',
    icon: '🇪🇺',
    teamCount: 24,
    accent: '#3b82f6',
    accent2: '#ef4444',
    skyTop: '#04091e',
    skyMid: '#102458',
    skyLow: '#1f418c',
    floodlight: 'rgba(147, 197, 253, 0.6)',
    ledColors: ['#1d4ed8', '#dc2626'],
    ledText: '★  EUROCOPA UEFA  ★  STRIKE11 INTERNATIONAL  ★  24 SELECCIONES  ★',
    ballTheme: 'ucl'
  }
};

export const NATIONAL_TEAMS = [
  // UEFA (24 selecciones -> todas participan en Eurocopa y top en Mundial)
  { id: 'nt_esp', isNational: true, league: 'international', confed: 'UEFA', flag: '🇪🇸', name: 'España', abbr: 'ESP', primary: '#c8102e', secondary: '#facc15', pattern: 'solid', shorts: '#1d4ed8', socks: '#c8102e', gk: '#22c55e', rating: 91, stadium: 'Estadio Mundialista', crest: 'crest' },
  { id: 'nt_fra', isNational: true, league: 'international', confed: 'UEFA', flag: '🇫🇷', name: 'Francia', abbr: 'FRA', primary: '#002395', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#ed2939', gk: '#facc15', rating: 91, stadium: 'Stade de France', crest: 'crest' },
  { id: 'nt_eng', isNational: true, league: 'international', confed: 'UEFA', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', name: 'Inglaterra', abbr: 'ENG', primary: '#ffffff', secondary: '#002366', pattern: 'solid', shorts: '#002366', socks: '#ffffff', gk: '#22c55e', rating: 89, stadium: 'Wembley Stadium', crest: 'classic' },
  { id: 'nt_ger', isNational: true, league: 'international', confed: 'UEFA', flag: '🇩🇪', name: 'Alemania', abbr: 'GER', primary: '#ffffff', secondary: '#111827', pattern: 'sleeves', shorts: '#111827', socks: '#ffffff', gk: '#38bdf8', rating: 88, stadium: 'Olympiastadion', crest: 'round' },
  { id: 'nt_por', isNational: true, league: 'international', confed: 'UEFA', flag: '🇵🇹', name: 'Portugal', abbr: 'POR', primary: '#b5001b', secondary: '#006600', pattern: 'solid', shorts: '#006600', socks: '#b5001b', gk: '#38bdf8', rating: 88, stadium: 'Estádio Nacional', crest: 'classic' },
  { id: 'nt_ned', isNational: true, league: 'international', confed: 'UEFA', flag: '🇳🇱', name: 'Países Bajos', abbr: 'NED', primary: '#f97316', secondary: '#111827', pattern: 'solid', shorts: '#f97316', socks: '#f97316', gk: '#38bdf8', rating: 87, stadium: 'Johan Cruijff ArenA', crest: 'modern' },
  { id: 'nt_ita', isNational: true, league: 'international', confed: 'UEFA', flag: '🇮🇹', name: 'Italia', abbr: 'ITA', primary: '#0064b1', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#0064b1', gk: '#facc15', rating: 86, stadium: 'Stadio Olimpico', crest: 'crest' },
  { id: 'nt_bel', isNational: true, league: 'international', confed: 'UEFA', flag: '🇧🇪', name: 'Bélgica', abbr: 'BEL', primary: '#a60a2b', secondary: '#facc15', pattern: 'solid', shorts: '#111827', socks: '#a60a2b', gk: '#38bdf8', rating: 85, stadium: 'King Baudouin Stadium', crest: 'modern' },
  { id: 'nt_cro', isNational: true, league: 'international', confed: 'UEFA', flag: '🇭🇷', name: 'Croacia', abbr: 'CRO', primary: '#dc2626', secondary: '#ffffff', pattern: 'halves', shorts: '#ffffff', socks: '#1d4ed8', gk: '#22c55e', rating: 85, stadium: 'Stadion Maksimir', crest: 'classic' },
  { id: 'nt_sui', isNational: true, league: 'international', confed: 'UEFA', flag: '🇨🇭', name: 'Suiza', abbr: 'SUI', primary: '#da291c', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#da291c', gk: '#facc15', rating: 83, stadium: 'St. Jakob-Park', crest: 'round' },
  { id: 'nt_den', isNational: true, league: 'international', confed: 'UEFA', flag: '🇩🇰', name: 'Dinamarca', abbr: 'DEN', primary: '#c8102e', secondary: '#ffffff', pattern: 'sleeves', shorts: '#ffffff', socks: '#c8102e', gk: '#4ade80', rating: 83, stadium: 'Parken Stadium', crest: 'round' },
  { id: 'nt_aut', isNational: true, league: 'international', confed: 'UEFA', flag: '🇦🇹', name: 'Austria', abbr: 'AUT', primary: '#d90429', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#d90429', gk: '#38bdf8', rating: 82, stadium: 'Ernst-Happel-Stadion', crest: 'modern' },
  { id: 'nt_tur', isNational: true, league: 'international', confed: 'UEFA', flag: '🇹🇷', name: 'Turquía', abbr: 'TUR', primary: '#ffffff', secondary: '#e30a17', pattern: 'hoops', shorts: '#ffffff', socks: '#e30a17', gk: '#22c55e', rating: 82, stadium: 'Atatürk Olympic Stadium', crest: 'round' },
  { id: 'nt_nor', isNational: true, league: 'international', confed: 'UEFA', flag: '🇳🇴', name: 'Noruega', abbr: 'NOR', primary: '#ba0c2f', secondary: '#00205b', pattern: 'solid', shorts: '#ffffff', socks: '#00205b', gk: '#facc15', rating: 82, stadium: 'Ullevaal Stadion', crest: 'classic' },
  { id: 'nt_swe', isNational: true, league: 'international', confed: 'UEFA', flag: '🇸🇪', name: 'Suecia', abbr: 'SWE', primary: '#facc15', secondary: '#005bbb', pattern: 'solid', shorts: '#005bbb', socks: '#facc15', gk: '#ef4444', rating: 81, stadium: 'Strawberry Arena', crest: 'classic' },
  { id: 'nt_ukr', isNational: true, league: 'international', confed: 'UEFA', flag: '🇺🇦', name: 'Ucrania', abbr: 'UKR', primary: '#ffd700', secondary: '#0057b7', pattern: 'solid', shorts: '#0057b7', socks: '#ffd700', gk: '#22c55e', rating: 81, stadium: 'NSC Olimpiyskiy', crest: 'classic' },
  { id: 'nt_pol', isNational: true, league: 'international', confed: 'UEFA', flag: '🇵🇱', name: 'Polonia', abbr: 'POL', primary: '#ffffff', secondary: '#dc143c', pattern: 'solid', shorts: '#dc143c', socks: '#ffffff', gk: '#38bdf8', rating: 80, stadium: 'PGE Narodowy', crest: 'crest' },
  { id: 'nt_srb', isNational: true, league: 'international', confed: 'UEFA', flag: '🇷🇸', name: 'Serbia', abbr: 'SRB', primary: '#c6363c', secondary: '#ffffff', pattern: 'solid', shorts: '#0c4076', socks: '#c6363c', gk: '#facc15', rating: 80, stadium: 'Rajko Mitić Stadium', crest: 'classic' },
  { id: 'nt_sco', isNational: true, league: 'international', confed: 'UEFA', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', name: 'Escocia', abbr: 'SCO', primary: '#002664', secondary: '#ffffff', pattern: 'solid', shorts: '#002664', socks: '#002664', gk: '#f97316', rating: 79, stadium: 'Hampden Park', crest: 'round' },
  { id: 'nt_cze', isNational: true, league: 'international', confed: 'UEFA', flag: '🇨🇿', name: 'Rep. Checa', abbr: 'CZE', primary: '#d7141a', secondary: '#11457e', pattern: 'solid', shorts: '#11457e', socks: '#d7141a', gk: '#22c55e', rating: 79, stadium: 'Fortuna Arena', crest: 'classic' },
  { id: 'nt_hun', isNational: true, league: 'international', confed: 'UEFA', flag: '🇭🇺', name: 'Hungría', abbr: 'HUN', primary: '#ce2939', secondary: '#477050', pattern: 'solid', shorts: '#ffffff', socks: '#477050', gk: '#facc15', rating: 79, stadium: 'Puskás Aréna', crest: 'classic' },
  { id: 'nt_gre', isNational: true, league: 'international', confed: 'UEFA', flag: '🇬🇷', name: 'Grecia', abbr: 'GRE', primary: '#ffffff', secondary: '#0d5eaf', pattern: 'sash', shorts: '#0d5eaf', socks: '#ffffff', gk: '#f97316', rating: 78, stadium: 'OPAP Arena', crest: 'classic' },
  { id: 'nt_rou', isNational: true, league: 'international', confed: 'UEFA', flag: '🇷🇴', name: 'Rumanía', abbr: 'ROU', primary: '#fcd116', secondary: '#002b7f', pattern: 'solid', shorts: '#002b7f', socks: '#fcd116', gk: '#ef4444', rating: 78, stadium: 'Arena Națională', crest: 'classic' },
  { id: 'nt_wal', isNational: true, league: 'international', confed: 'UEFA', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', name: 'Gales', abbr: 'WAL', primary: '#d30731', secondary: '#00ab39', pattern: 'solid', shorts: '#ffffff', socks: '#d30731', gk: '#38bdf8', rating: 78, stadium: 'Cardiff City Stadium', crest: 'classic' },

  // CONMEBOL (5)
  { id: 'nt_arg', isNational: true, league: 'international', confed: 'CONMEBOL', flag: '🇦🇷', name: 'Argentina', abbr: 'ARG', primary: '#75aadb', secondary: '#ffffff', pattern: 'stripes', shorts: '#111827', socks: '#ffffff', gk: '#22c55e', rating: 92, stadium: 'Estadio Monumental', crest: 'crest' },
  { id: 'nt_bra', isNational: true, league: 'international', confed: 'CONMEBOL', flag: '🇧🇷', name: 'Brasil', abbr: 'BRA', primary: '#ffdf00', secondary: '#009c3b', pattern: 'solid', shorts: '#002776', socks: '#ffffff', gk: '#38bdf8', rating: 90, stadium: 'Maracanã', crest: 'crest' },
  { id: 'nt_uru', isNational: true, league: 'international', confed: 'CONMEBOL', flag: '🇺🇾', name: 'Uruguay', abbr: 'URU', primary: '#56b4e9', secondary: '#111827', pattern: 'solid', shorts: '#111827', socks: '#111827', gk: '#facc15', rating: 86, stadium: 'Estadio Centenario', crest: 'classic' },
  { id: 'nt_col', isNational: true, league: 'international', confed: 'CONMEBOL', flag: '🇨🇴', name: 'Colombia', abbr: 'COL', primary: '#fcd116', secondary: '#003893', pattern: 'solid', shorts: '#003893', socks: '#ce1126', gk: '#4ade80', rating: 86, stadium: 'Estadio Metropolitano', crest: 'round' },
  { id: 'nt_ecu', isNational: true, league: 'international', confed: 'CONMEBOL', flag: '🇪🇨', name: 'Ecuador', abbr: 'ECU', primary: '#ffdd00', secondary: '#034ea2', pattern: 'sash', shorts: '#034ea2', socks: '#ed1c24', gk: '#38bdf8', rating: 82, stadium: 'Estadio Rodrigo Paz', crest: 'classic' },

  // CAF (4)
  { id: 'nt_mar', isNational: true, league: 'international', confed: 'CAF', flag: '🇲🇦', name: 'Marruecos', abbr: 'MAR', primary: '#c1272d', secondary: '#006233', pattern: 'solid', shorts: '#006233', socks: '#c1272d', gk: '#facc15', rating: 85, stadium: 'Grand Stade de Casablanca', crest: 'classic' },
  { id: 'nt_sen', isNational: true, league: 'international', confed: 'CAF', flag: '🇸🇳', name: 'Senegal', abbr: 'SEN', primary: '#ffffff', secondary: '#00853f', pattern: 'sleeves', shorts: '#ffffff', socks: '#00853f', gk: '#f97316', rating: 83, stadium: 'Stade Abdoulaye Wade', crest: 'round' },
  { id: 'nt_nga', isNational: true, league: 'international', confed: 'CAF', flag: '🇳🇬', name: 'Nigeria', abbr: 'NGA', primary: '#008751', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#008751', gk: '#facc15', rating: 82, stadium: 'Godswill Akpabio Stadium', crest: 'round' },
  { id: 'nt_egy', isNational: true, league: 'international', confed: 'CAF', flag: '🇪🇬', name: 'Egipto', abbr: 'EGY', primary: '#ce1126', secondary: '#111827', pattern: 'solid', shorts: '#ffffff', socks: '#111827', gk: '#38bdf8', rating: 81, stadium: 'Cairo International Stadium', crest: 'classic' },

  // CONCACAF (3)
  { id: 'nt_usa', isNational: true, league: 'international', confed: 'CONCACAF', flag: '🇺🇸', name: 'Estados Unidos', abbr: 'USA', primary: '#ffffff', secondary: '#002868', pattern: 'sleeves', shorts: '#002868', socks: '#ffffff', gk: '#facc15', rating: 83, stadium: 'MetLife Stadium', crest: 'modern' },
  { id: 'nt_mex', isNational: true, league: 'international', confed: 'CONCACAF', flag: '🇲🇽', name: 'México', abbr: 'MEX', primary: '#006847', secondary: '#ce1126', pattern: 'solid', shorts: '#ffffff', socks: '#ce1126', gk: '#f97316', rating: 82, stadium: 'Estadio Azteca', crest: 'round' },
  { id: 'nt_can', isNational: true, league: 'international', confed: 'CONCACAF', flag: '🇨🇦', name: 'Canadá', abbr: 'CAN', primary: '#d80621', secondary: '#ffffff', pattern: 'solid', shorts: '#d80621', socks: '#d80621', gk: '#38bdf8', rating: 80, stadium: 'BMO Field', crest: 'modern' },

  // AFC (3)
  { id: 'nt_jpn', isNational: true, league: 'international', confed: 'AFC', flag: '🇯🇵', name: 'Japón', abbr: 'JPN', primary: '#002395', secondary: '#ffffff', pattern: 'solid', shorts: '#ffffff', socks: '#002395', gk: '#f43f5e', rating: 84, stadium: 'National Stadium Tokyo', crest: 'modern' },
  { id: 'nt_kor', isNational: true, league: 'international', confed: 'AFC', flag: '🇰🇷', name: 'Corea del Sur', abbr: 'KOR', primary: '#cd2e3a', secondary: '#0047a0', pattern: 'solid', shorts: '#111827', socks: '#cd2e3a', gk: '#22c55e', rating: 82, stadium: 'Seoul World Cup Stadium', crest: 'modern' },
  { id: 'nt_aus', isNational: true, league: 'international', confed: 'AFC', flag: '🇦🇺', name: 'Australia', abbr: 'AUS', primary: '#ffcd00', secondary: '#00843d', pattern: 'solid', shorts: '#00843d', socks: '#ffcd00', gk: '#38bdf8', rating: 79, stadium: 'Stadium Australia', crest: 'classic' }
];

export const WORLD_CUP_DEFAULT_IDS = [
  // 16 UEFA
  'nt_esp', 'nt_fra', 'nt_eng', 'nt_ger', 'nt_por', 'nt_ned', 'nt_ita', 'nt_bel',
  'nt_cro', 'nt_sui', 'nt_den', 'nt_aut', 'nt_tur', 'nt_nor', 'nt_swe', 'nt_ukr',
  // 5 CONMEBOL
  'nt_arg', 'nt_bra', 'nt_uru', 'nt_col', 'nt_ecu',
  // 4 CAF
  'nt_mar', 'nt_sen', 'nt_nga', 'nt_egy',
  // 3 CONCACAF
  'nt_usa', 'nt_mex', 'nt_can',
  // 3 AFC + 1 UEFA extra = 32
  'nt_jpn', 'nt_kor', 'nt_aus', 'nt_pol'
];

export const EURO_DEFAULT_IDS = NATIONAL_TEAMS.filter(t => t.confed === 'UEFA').slice(0, 24).map(t => t.id);
