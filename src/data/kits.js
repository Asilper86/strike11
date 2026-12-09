/**
 * Sistema de Equipaciones Locales y Visitantes para los 214 clubes de STRIKE11
 * - Equipaciones visitantes reales/icónicas para los grandes clubes de Europa
 * - Generador inteligente de 2ª equipación con detección automática de choque de colores para los 214 clubes
 * - Mini camiseta SVG para mostrar la equipación en las tarjetas previas de partido
 */

const CURATED_AWAY_KITS = {
  // LaLiga
  rma: { primary: '#1e293b', secondary: '#f59e0b', pattern: 'sleeves', shorts: '#0f172a', socks: '#1e293b', gk: '#38bdf8' },
  bar: { primary: '#111827', secondary: '#facc15', pattern: 'sash', shorts: '#111827', socks: '#111827', gk: '#f97316' },
  atm: { primary: '#0f172a', secondary: '#ef4444', pattern: 'sleeves', shorts: '#0f172a', socks: '#ef4444', gk: '#a3e635' },
  ath: { primary: '#1e3a8a', secondary: '#ffffff', pattern: 'solid', shorts: '#1e3a8a', socks: '#1e3a8a', gk: '#facc15' },
  vil: { primary: '#1e3a8a', secondary: '#facc15', pattern: 'sleeves', shorts: '#1e3a8a', socks: '#1e3a8a', gk: '#22c55e' },
  bet: { primary: '#0f172a', secondary: '#22c55e', pattern: 'hoops', shorts: '#0f172a', socks: '#22c55e', gk: '#f97316' },
  rso: { primary: '#18181b', secondary: '#38bdf8', pattern: 'sash', shorts: '#18181b', socks: '#18181b', gk: '#facc15' },
  sev: { primary: '#b91c1c', secondary: '#ffffff', pattern: 'solid', shorts: '#b91c1c', socks: '#b91c1c', gk: '#38bdf8' },
  val: { primary: '#f97316', secondary: '#111827', pattern: 'sleeves', shorts: '#111827', socks: '#f97316', gk: '#38bdf8' },
  cel: { primary: '#1e293b', secondary: '#75b2dd', pattern: 'solid', shorts: '#1e293b', socks: '#75b2dd', gk: '#facc15' },
  gir: { primary: '#1e3a8a', secondary: '#fb7185', pattern: 'solid', shorts: '#1e3a8a', socks: '#1e3a8a', gk: '#4ade80' },
  // Premier League
  mci: { primary: '#1e1b4b', secondary: '#facc15', pattern: 'stripes', shorts: '#1e1b4b', socks: '#1e1b4b', gk: '#f97316' },
  ars: { primary: '#111827', secondary: '#facc15', pattern: 'sleeves', shorts: '#111827', socks: '#111827', gk: '#38bdf8' },
  liv: { primary: '#f8fafc', secondary: '#065f46', pattern: 'halves', shorts: '#064e3b', socks: '#f8fafc', gk: '#facc15' },
  che: { primary: '#f8fafc', secondary: '#f97316', pattern: 'sash', shorts: '#1e293b', socks: '#f8fafc', gk: '#22c55e' },
  mun: { primary: '#1e3a8a', secondary: '#ffffff', pattern: 'solid', shorts: '#0f172a', socks: '#1e3a8a', gk: '#4ade80' },
  tot: { primary: '#0f172a', secondary: '#38bdf8', pattern: 'hoops', shorts: '#0f172a', socks: '#0f172a', gk: '#f59e0b' },
  new: { primary: '#065f46', secondary: '#ffffff', pattern: 'solid', shorts: '#064e3b', socks: '#065f46', gk: '#f97316' },
  avl: { primary: '#f8fafc', secondary: '#7c2d12', pattern: 'sleeves', shorts: '#7c2d12', socks: '#f8fafc', gk: '#22c55e' },
  // Serie A
  int: { primary: '#f8fafc', secondary: '#1d4ed8', pattern: 'sash', shorts: '#f8fafc', socks: '#1d4ed8', gk: '#f97316' },
  mil: { primary: '#f8fafc', secondary: '#dc2626', pattern: 'hoops', shorts: '#f8fafc', socks: '#f8fafc', gk: '#22c55e' },
  juv: { primary: '#facc15', secondary: '#1e3a8a', pattern: 'sleeves', shorts: '#1e3a8a', socks: '#facc15', gk: '#fb7185' },
  nap: { primary: '#f8fafc', secondary: '#0ea5e9', pattern: 'solid', shorts: '#1e3a8a', socks: '#f8fafc', gk: '#f59e0b' },
  rom: { primary: '#f8fafc', secondary: '#991b1b', pattern: 'sash', shorts: '#f8fafc', socks: '#991b1b', gk: '#38bdf8' },
  laz: { primary: '#1e293b', secondary: '#38bdf8', pattern: 'solid', shorts: '#1e293b', socks: '#1e293b', gk: '#facc15' },
  ata: { primary: '#f8fafc', secondary: '#1d4ed8', pattern: 'hoops', shorts: '#f8fafc', socks: '#f8fafc', gk: '#f97316' },
  // Bundesliga
  bay: { primary: '#f8fafc', secondary: '#dc2626', pattern: 'sash', shorts: '#111827', socks: '#f8fafc', gk: '#22c55e' },
  bvb: { primary: '#111827', secondary: '#facc15', pattern: 'stripes', shorts: '#111827', socks: '#111827', gk: '#38bdf8' },
  b04: { primary: '#f8fafc', secondary: '#dc2626', pattern: 'sash', shorts: '#111827', socks: '#f8fafc', gk: '#38bdf8' },
  rbl: { primary: '#1e3a8a', secondary: '#ef4444', pattern: 'sleeves', shorts: '#1e3a8a', socks: '#ef4444', gk: '#4ade80' },
  sge: { primary: '#f8fafc', secondary: '#111827', pattern: 'solid', shorts: '#111827', socks: '#f8fafc', gk: '#f59e0b' },
  // Ligue 1
  psg: { primary: '#f8fafc', secondary: '#1d4ed8', pattern: 'sash', shorts: '#f8fafc', socks: '#1d4ed8', gk: '#f97316' },
  om: { primary: '#0f172a', secondary: '#38bdf8', pattern: 'sleeves', shorts: '#0f172a', socks: '#38bdf8', gk: '#facc15' },
  ol: { primary: '#1e293b', secondary: '#ef4444', pattern: 'hoops', shorts: '#1e293b', socks: '#1e293b', gk: '#22c55e' },
  asm: { primary: '#0f172a', secondary: '#facc15', pattern: 'solid', shorts: '#0f172a', socks: '#0f172a', gk: '#38bdf8' },
  los: { primary: '#f8fafc', secondary: '#dc2626', pattern: 'sleeves', shorts: '#1e3a8a', socks: '#f8fafc', gk: '#4ade80' },
  // Resto de Europa
  spo: { primary: '#111827', secondary: '#22c55e', pattern: 'sleeves', shorts: '#111827', socks: '#22c55e', gk: '#facc15' },
  ben: { primary: '#111827', secondary: '#ef4444', pattern: 'solid', shorts: '#111827', socks: '#111827', gk: '#38bdf8' },
  por: { primary: '#f97316', secondary: '#0f172a', pattern: 'solid', shorts: '#0f172a', socks: '#f97316', gk: '#38bdf8' },
  psv: { primary: '#1e293b', secondary: '#38bdf8', pattern: 'hoops', shorts: '#1e293b', socks: '#1e293b', gk: '#facc15' },
  ajx: { primary: '#1e3a8a', secondary: '#facc15', pattern: 'stripes', shorts: '#1e3a8a', socks: '#1e3a8a', gk: '#4ade80' },
  fey: { primary: '#065f46', secondary: '#ffffff', pattern: 'solid', shorts: '#064e3b', socks: '#065f46', gk: '#facc15' },
  gal: { primary: '#f8fafc', secondary: '#a90432', pattern: 'sash', shorts: '#f8fafc', socks: '#a90432', gk: '#38bdf8' },
  fen: { primary: '#f8fafc', secondary: '#002d72', pattern: 'sleeves', shorts: '#002d72', socks: '#f8fafc', gk: '#22c55e' },
  // Selecciones Nacionales
  nt_esp: { primary: '#fef08a', secondary: '#c8102e', pattern: 'sleeves', shorts: '#1d4ed8', socks: '#fef08a', gk: '#22c55e' },
  nt_arg: { primary: '#1e3a8a', secondary: '#75aadb', pattern: 'solid', shorts: '#1e3a8a', socks: '#1e3a8a', gk: '#f97316' },
  nt_fra: { primary: '#f8fafc', secondary: '#1d4ed8', pattern: 'stripes', shorts: '#1d4ed8', socks: '#f8fafc', gk: '#22c55e' },
  nt_bra: { primary: '#002776', secondary: '#ffdf00', pattern: 'sleeves', shorts: '#f8fafc', socks: '#002776', gk: '#f97316' },
  nt_eng: { primary: '#1e1b4b', secondary: '#facc15', pattern: 'solid', shorts: '#1e1b4b', socks: '#1e1b4b', gk: '#38bdf8' },
  nt_ger: { primary: '#be185d', secondary: '#1e1b4b', pattern: 'hoops', shorts: '#1e1b4b', socks: '#be185d', gk: '#22c55e' },
  nt_por: { primary: '#f8fafc', secondary: '#1d4ed8', pattern: 'sash', shorts: '#1d4ed8', socks: '#f8fafc', gk: '#facc15' },
  nt_ita: { primary: '#f8fafc', secondary: '#0064b1', pattern: 'sleeves', shorts: '#0064b1', socks: '#f8fafc', gk: '#f97316' },
  nt_ned: { primary: '#0f172a', secondary: '#f97316', pattern: 'sleeves', shorts: '#0f172a', socks: '#0f172a', gk: '#38bdf8' }
};

function hexToRgb(hex = '#ffffff') {
  const clean = String(hex).replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function getLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function colorDistance(hexA, hexB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

/**
 * Construye una 2ª equipación visitante distinta a la local y sin choque cromático con el rival
 */
export function buildAwayKit(team, opponentPrimary = null) {
  if (!team) return team;
  const curated = CURATED_AWAY_KITS[team.id];
  const homeLum = getLuminance(team.primary);

  // Paleta de alternativas limpias para evitar choques
  const lightAlt = {
    primary: '#f8fafc',
    secondary: team.primary === '#ffffff' ? '#1e3a8a' : team.primary,
    pattern: 'sash',
    shorts: team.primary === '#ffffff' ? '#0f172a' : team.primary,
    socks: '#f8fafc',
    gk: '#f97316'
  };
  const darkAlt = {
    primary: '#111827',
    secondary: homeLum > 0.65 ? (team.secondary !== '#ffffff' ? team.secondary : '#facc15') : team.primary,
    pattern: 'sleeves',
    shorts: '#0f172a',
    socks: '#111827',
    gk: '#38bdf8'
  };
  const goldAlt = {
    primary: '#facc15',
    secondary: '#0f172a',
    pattern: 'hoops',
    shorts: '#0f172a',
    socks: '#facc15',
    gk: '#38bdf8'
  };
  const navyAlt = {
    primary: '#1e3a8a',
    secondary: '#38bdf8',
    pattern: 'solid',
    shorts: '#0f172a',
    socks: '#1e3a8a',
    gk: '#facc15'
  };

  let chosen = curated
    ? { ...curated }
    : (homeLum > 0.58 ? { ...darkAlt } : { ...lightAlt });

  // Si la equipación visitante elegida choca con el rival local, elegir tercera equipación sin choque
  if (opponentPrimary && colorDistance(chosen.primary, opponentPrimary) < 125) {
    const candidates = [lightAlt, darkAlt, navyAlt, goldAlt];
    chosen = candidates.reduce((best, cand) =>
      colorDistance(cand.primary, opponentPrimary) > colorDistance(best.primary, opponentPrimary) ? cand : best
    , candidates[0]);
  }

  // Evitar que el portero visitante coincida con el color de campo del rival local
  let gkCol = chosen.gk || team.gk || '#38bdf8';
  if (opponentPrimary && colorDistance(gkCol, opponentPrimary) < 110) {
    const gkOpts = ['#38bdf8', '#facc15', '#22c55e', '#f97316', '#ec4899'];
    gkCol = gkOpts.find(c => colorDistance(c, opponentPrimary) >= 130) || '#a3e635';
  }

  return {
    ...team,
    primary: chosen.primary,
    secondary: chosen.secondary,
    pattern: chosen.pattern || 'solid',
    shorts: chosen.shorts || chosen.primary,
    socks: chosen.socks || chosen.primary,
    gk: gkCol,
    kitType: 'away',
    kitLabel: 'Visitante'
  };
}

/**
 * Resuelve las equipaciones completas de Local (1ª) y Visitante (2ª sin choque cromático)
 */
export function resolveMatchKits(homeTeam, awayTeam) {
  if (!homeTeam || !awayTeam) {
    return { homeKit: homeTeam, awayKit: awayTeam };
  }
  const awayKit = buildAwayKit(awayTeam, homeTeam.primary);
  // También asegurar que el portero local contraste con la camiseta visitante
  let homeGk = homeTeam.gk || '#22c55e';
  if (colorDistance(homeGk, awayKit.primary) < 110) {
    const gkOpts = ['#22c55e', '#facc15', '#38bdf8', '#f97316', '#ec4899'];
    homeGk = gkOpts.find(c => colorDistance(c, awayKit.primary) >= 130 && colorDistance(c, homeTeam.primary) >= 100) || '#facc15';
  }
  const homeKit = {
    ...homeTeam,
    gk: homeGk,
    kitType: 'home',
    kitLabel: 'Local'
  };
  return { homeKit, awayKit };
}

/**
 * Mini camiseta SVG para previsualizar equipación Local vs Visitante en menús
 */
export function renderMiniKitSVG(kit, size = 22) {
  if (!kit) return '';
  const p = kit.primary || '#2563eb';
  const s = kit.secondary || '#ffffff';
  const pat = kit.pattern || 'solid';
  let decor = '';
  if (pat === 'stripes') {
    decor = `<rect x="11" y="6" width="3" height="22" fill="${s}"/><rect x="18" y="6" width="3" height="22" fill="${s}"/>`;
  } else if (pat === 'hoops') {
    decor = `<rect x="7" y="12" width="18" height="3.5" fill="${s}"/><rect x="7" y="19" width="18" height="3.5" fill="${s}"/>`;
  } else if (pat === 'sash') {
    decor = `<polygon points="8,26 20,6 24,6 12,26" fill="${s}"/>`;
  } else if (pat === 'halves') {
    decor = `<rect x="16" y="6" width="9" height="22" fill="${s}"/>`;
  }
  const sleeveFill = pat === 'sleeves' ? s : p;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 32 32" class="mini-kit-svg" aria-hidden="true">
      <path d="M10 6 L3 11 L6 16 L9 14 L9 27 L23 27 L23 14 L26 16 L29 11 L22 6 L19 8 C17 9 15 9 13 8 Z" fill="${p}" stroke="rgba(255,255,255,0.45)" stroke-width="1.3"/>
      <path d="M10 6 L3 11 L6 16 L9 14 Z" fill="${sleeveFill}"/>
      <path d="M22 6 L29 11 L26 16 L23 14 Z" fill="${sleeveFill}"/>
      <g clip-path="inset(0 round 2px)">${decor}</g>
      <path d="M12.5 6.5 Q16 10 19.5 6.5" fill="none" stroke="${s}" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
}
