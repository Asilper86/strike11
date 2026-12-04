/**
 * Rivalidades y Derbis históricos, Copas Nacionales de los 5 países y Catálogo de Logros de STRIKE11
 */

export const NATIONAL_CUPS = {
  es: {
    id: 'copa_es',
    countryId: 'es',
    name: 'Copa del Rey',
    shortName: 'Copa del Rey',
    abbr: 'CDR',
    icon: '👑',
    flag: '🇪🇸',
    accent: '#f59e0b',
    accent2: '#ef4444'
  },
  en: {
    id: 'copa_en',
    countryId: 'en',
    name: 'Emirates FA Cup',
    shortName: 'FA Cup',
    abbr: 'FAC',
    icon: '🏆',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    accent: '#ef4444',
    accent2: '#f8fafc'
  },
  it: {
    id: 'copa_it',
    countryId: 'it',
    name: 'Coppa Italia Frecciarossa',
    shortName: 'Coppa Italia',
    abbr: 'CIT',
    icon: '🇮🇹',
    flag: '🇮🇹',
    accent: '#22c55e',
    accent2: '#ef4444'
  },
  de: {
    id: 'copa_de',
    countryId: 'de',
    name: 'DFB-Pokal',
    shortName: 'DFB-Pokal',
    abbr: 'POK',
    icon: '🦅',
    flag: '🇩🇪',
    accent: '#facc15',
    accent2: '#ef4444'
  },
  fr: {
    id: 'copa_fr',
    countryId: 'fr',
    name: 'Coupe de France',
    shortName: 'Coupe de France',
    abbr: 'CDF',
    icon: '⚜️',
    flag: '🇫🇷',
    accent: '#3b82f6',
    accent2: '#ef4444'
  }
};

export const DERBIES = [
  // España
  { teams: ['rma', 'bar'], name: 'EL CLÁSICO', badge: '🔥 EL CLÁSICO' },
  { teams: ['rma', 'atm'], name: 'DERBI MADRILEÑO', badge: '🔥 DERBI MADRILEÑO' },
  { teams: ['sev', 'bet'], name: 'EL GRAN DERBI SEVILLANO', badge: '🔥 EL GRAN DERBI' },
  { teams: ['ath', 'rso'], name: 'DERBI VASCO', badge: '🔥 DERBI VASCO' },
  { teams: ['bar', 'esp'], name: 'DERBI BARCELONÉS', badge: '🔥 DERBI CATALÁN' },
  { teams: ['val', 'lev'], name: 'DERBI VALENCIANO', badge: '🔥 DERBI VALENCIANO' },
  { teams: ['ovi', 'spo2'], name: 'DERBI ASTURIANO', badge: '🔥 DERBI ASTURIANO' },
  // Inglaterra
  { teams: ['liv', 'mun'], name: 'NORTH-WEST DERBY', badge: '🔥 NORTH-WEST DERBY' },
  { teams: ['mci', 'mun'], name: 'MANCHESTER DERBY', badge: '🔥 MANCHESTER DERBY' },
  { teams: ['ars', 'tot'], name: 'NORTH LONDON DERBY', badge: '🔥 NORTH LONDON DERBY' },
  { teams: ['liv', 'eve'], name: 'MERSEYSIDE DERBY', badge: '🔥 MERSEYSIDE DERBY' },
  { teams: ['ars', 'che'], name: 'LONDON DERBY', badge: '🔥 LONDON DERBY' },
  { teams: ['che', 'tot'], name: 'LONDON DERBY', badge: '🔥 LONDON DERBY' },
  // Italia
  { teams: ['int', 'mil'], name: 'DERBY DELLA MADONNINA', badge: '🔥 DERBY DELLA MADONNINA' },
  { teams: ['int', 'juv'], name: "DERBY D'ITALIA", badge: "🔥 DERBY D'ITALIA" },
  { teams: ['rom', 'laz'], name: 'DERBY DELLA CAPITALE', badge: '🔥 DERBY DELLA CAPITALE' },
  { teams: ['juv', 'tor'], name: 'DERBY DELLA MOLE', badge: '🔥 DERBY DELLA MOLE' },
  { teams: ['mil', 'juv'], name: 'CLÁSICO ITALIANO', badge: '🔥 CLÁSICO ITALIANO' },
  // Alemania
  { teams: ['bay', 'bvb'], name: 'DER KLASSIKER', badge: '🔥 DER KLASSIKER' },
  { teams: ['bay', 'b04'], name: 'DUELO POR EL TÍTULO', badge: '🔥 DUELO ALEMÁN' },
  { teams: ['bvb', 's04'], name: 'REVIERDERBY', badge: '🔥 REVIERDERBY' },
  // Francia
  { teams: ['psg', 'om'], name: 'LE CLASSIQUE', badge: '🔥 LE CLASSIQUE' },
  { teams: ['om', 'ol'], name: 'CHOC DES OLYMPIQUES', badge: '🔥 CHOC DES OLYMPIQUES' },
  { teams: ['los', 'rcl'], name: 'DERBY DU NORD', badge: '🔥 DERBY DU NORD' },
  // Europa
  { teams: ['ben', 'spo'], name: 'DERBY DE LISBOA', badge: '🔥 DERBY DE LISBOA' },
  { teams: ['ben', 'por'], name: 'O CLÁSSICO', badge: '🔥 O CLÁSSICO' },
  { teams: ['ajx', 'fey'], name: 'DE KLASSIEKER', badge: '🔥 DE KLASSIEKER' },
  { teams: ['gal', 'fen'], name: 'DERBI DE ESTAMBUL', badge: '🔥 DERBI DE ESTAMBUL' }
];

export function findDerbyInfo(homeId, awayId) {
  if (!homeId || !awayId) return null;
  return DERBIES.find(d =>
    (d.teams[0] === homeId && d.teams[1] === awayId) ||
    (d.teams[0] === awayId && d.teams[1] === homeId)
  ) || null;
}

export const WINTER_SNOW_CLUBS = new Set([
  'bay', 'bvb', 'rbl', 'b04', 'vfb', 'sge', 'scf', 'm05', 'bmg', 'svw',
  'sal', 'bod', 'slp', 'sha', 'hsv', 's04', 'koe', 'her', 'f95', 'hann'
]);

export const ACHIEVEMENTS_CATALOG = [
  { id: 'first_win', icon: '⚽', title: 'Primera Sangre Fría', desc: 'Gana tu primera tanda de penaltis.' },
  { id: 'panenka_master', icon: '🎩', title: 'Maestro de la Panenka', desc: 'Marca un gol a lo Panenka.' },
  { id: 'paradinha_pro', icon: '🕺', title: 'Engaño Perfecto', desc: 'Marca un penalti usando la Paradinha.' },
  { id: 'top_corner_sniper', icon: '🎯', title: 'Francotirador de Escuadra', desc: 'Clava un disparo imparable a la escuadra.' },
  { id: 'wall_keeper', icon: '🧤', title: 'Muro Infranqueable', desc: 'Realiza 3 o más paradas en una misma tanda.' },
  { id: 'giant_killer', icon: '⚔️', title: 'Matagigantes', desc: 'Vence a un club con al menos +8★ más de valoración.' },
  { id: 'legend_win', icon: '👑', title: 'Victoria de Leyenda', desc: 'Gana una tanda en dificultad Leyenda.' },
  { id: 'derby_hero', icon: '🔥', title: 'Héroe del Derbi', desc: 'Gana un gran derbi histórico.' },
  { id: 'club_upgrade', icon: '⚡', title: 'Proyecto Ambicioso', desc: 'Realiza tu primera mejora de club en Modo Carrera.' },
  { id: 'promotion_hero', icon: '⬆️', title: 'Ascenso a Primera', desc: 'Consigue ascender desde 2ª División.' },
  { id: 'cup_champion', icon: '🏆', title: 'Rey de Copas', desc: 'Conquista una Copa Nacional.' },
  { id: 'euro_champion', icon: '⭐', title: 'Gloria Continental', desc: 'Levanta un título europeo UEFA.' },
  { id: 'survival_5', icon: '💀', title: 'Rey de los 11 Metros', desc: 'Alcanza una racha de 5 victorias en Modo Supervivencia.' }
];
