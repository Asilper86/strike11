/**
 * Catálogo de Ilustraciones 2D de Trofeos Reales (SVG de alta fidelidad metálica)
 * Incluye cintas dinámicas con los colores del club/selección campeón y conversión a Bitmap para Canvas/PNG.
 */

const _bitmapCache = new Map();

function escXml(str) {
  return String(str || '').replace(/[<>&'"]/g, c => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;'
  }[c]));
}

function getRibbonColors(team) {
  const c1 = team?.primary || '#ff4d1c';
  const c2 = team?.secondary && team.secondary.toLowerCase() !== c1.toLowerCase()
    ? team.secondary
    : '#facc15';
  return [c1, c2];
}

/**
 * Resuelve el identificador exacto del trofeo a partir de un ID de competición, liga, copa o texto.
 */
export function resolveTrophyKey({ trophyKey, compId, leagueId, countryId, title } = {}) {
  if (trophyKey) return trophyKey;
  const raw = String(compId || leagueId || '').toLowerCase();
  if (['ucl', 'uel', 'uecl', 'worldcup', 'euro', 'laliga', 'premier', 'seriea', 'bundesliga', 'ligue1'].includes(raw)) {
    return raw;
  }
  if (['laliga2', 'championship', 'serieb', 'bundesliga2', 'ligue2'].includes(raw)) {
    return 'promotion';
  }
  if (raw.startsWith('copa_')) return raw;
  if (countryId && ['es', 'en', 'it', 'de', 'fr'].includes(countryId) && /copa|cup|pokal|coupe/i.test(title || '')) {
    return `copa_${countryId}`;
  }

  const t = String(title || '').toLowerCase();
  if (t.includes('balón de oro') || t.includes('balon de oro') || t.includes('ballon')) return 'ballon_dor';
  if (t.includes('mejor entrenador') || t.includes('entrenador del año') || t.includes('best coach')) return 'best_coach';
  if (t.includes('mejor club') || t.includes('mejor equipo') || t.includes('club del año') || t.includes('best club')) return 'best_club';
  if (t.includes('champions')) return 'ucl';
  if (t.includes('conference')) return 'uecl';
  if (t.includes('europa league')) return 'uel';
  if (t.includes('supercopa de europa')) return 'supercup_euro';
  if (t.includes('supercopa')) return 'supercup';
  if (t.includes('mundo') || t.includes('mundial') || t.includes('world')) return 'worldcup';
  if (t.includes('eurocopa') || /\beuro\b/.test(t)) return 'euro';
  if (t.includes('hypermotion') || t.includes('championship') || t.includes('serie b') || t.includes('2. bundesliga') || t.includes('ligue 2') || t.includes('ascenso') || t.includes('playoff')) {
    return 'promotion';
  }
  if (t.includes('premier')) return 'premier';
  if (t.includes('laliga') || t.includes('la liga')) return 'laliga';
  if (t.includes('serie a')) return 'seriea';
  if (t.includes('bundesliga')) return 'bundesliga';
  if (t.includes('ligue 1')) return 'ligue1';
  if (t.includes('copa del rey')) return 'copa_es';
  if (t.includes('fa cup')) return 'copa_en';
  if (t.includes('coppa italia')) return 'copa_it';
  if (t.includes('dfb') || t.includes('pokal')) return 'copa_de';
  if (t.includes('coupe de france')) return 'copa_fr';
  return 'generic';
}

export function getTrophyMeta(trophyKey) {
  const map = {
    ucl: { subtitle: 'LA OREJONA · REY DE EUROPA', accent: '#60a5fa', glow: 'rgba(59, 130, 246, 0.45)', metal: 'silver' },
    uel: { subtitle: 'UEFA EUROPA LEAGUE', accent: '#fb923c', glow: 'rgba(249, 115, 22, 0.45)', metal: 'silver' },
    uecl: { subtitle: 'UEFA CONFERENCE LEAGUE', accent: '#34d399', glow: 'rgba(16, 185, 129, 0.45)', metal: 'silver' },
    worldcup: { subtitle: 'CAMPEÓN DEL MUNDO 2026', accent: '#facc15', glow: 'rgba(250, 204, 21, 0.55)', metal: 'gold' },
    euro: { subtitle: 'TROFEO HENRI DELAUNAY', accent: '#60a5fa', glow: 'rgba(59, 130, 246, 0.48)', metal: 'silver' },
    premier: { subtitle: 'CAMPEÓN DE INGLATERRA', accent: '#c084fc', glow: 'rgba(168, 85, 247, 0.45)', metal: 'silver' },
    laliga: { subtitle: 'CAMPEÓN DE ESPAÑA', accent: '#f87171', glow: 'rgba(239, 68, 68, 0.45)', metal: 'silver' },
    seriea: { subtitle: "COPPA CAMPIONI D'ITALIA", accent: '#38bdf8', glow: 'rgba(14, 165, 233, 0.45)', metal: 'gold' },
    bundesliga: { subtitle: 'MEISTERSCHALE · CAMPEÓN DE ALEMANIA', accent: '#fb7185', glow: 'rgba(225, 29, 72, 0.45)', metal: 'silver' },
    ligue1: { subtitle: 'HEXAGOAL · CAMPEÓN DE FRANCIA', accent: '#60a5fa', glow: 'rgba(59, 130, 246, 0.45)', metal: 'gold' },
    copa_es: { subtitle: 'CAMPEÓN DE LA COPA DEL REY', accent: '#fbbf24', glow: 'rgba(245, 158, 11, 0.45)', metal: 'silver' },
    copa_en: { subtitle: 'EMIRATES FA CUP WINNER', accent: '#f87171', glow: 'rgba(239, 68, 68, 0.45)', metal: 'silver' },
    copa_it: { subtitle: 'VINCITORE COPPA ITALIA', accent: '#4ade80', glow: 'rgba(34, 197, 94, 0.45)', metal: 'gold' },
    copa_de: { subtitle: 'DFB-POKAL SIEGER', accent: '#facc15', glow: 'rgba(250, 204, 21, 0.45)', metal: 'gold' },
    copa_fr: { subtitle: 'VAINQUEUR COUPE DE FRANCE', accent: '#60a5fa', glow: 'rgba(59, 130, 246, 0.45)', metal: 'silver' },
    supercup_euro: { subtitle: 'UEFA SUPER CUP', accent: '#60a5fa', glow: 'rgba(59, 130, 246, 0.45)', metal: 'silver' },
    supercup: { subtitle: 'SUPERCAMPEÓN OFICIAL', accent: '#facc15', glow: 'rgba(250, 204, 21, 0.45)', metal: 'gold' },
    promotion: { subtitle: '¡OBJETIVO CUMPLIDO · PRIMERA DIVISIÓN!', accent: '#4ade80', glow: 'rgba(34, 197, 94, 0.48)', metal: 'gold' },
    ballon_dor: { subtitle: 'GALA BALLON D\'OR · MEJOR JUGADOR DEL MUNDO', accent: '#facc15', glow: 'rgba(250, 204, 21, 0.6)', metal: 'gold' },
    best_coach: { subtitle: 'TROFEO JOHAN CRUYFF · MEJOR ENTRENADOR DEL AÑO', accent: '#fbbf24', glow: 'rgba(251, 191, 36, 0.56)', metal: 'gold' },
    best_club: { subtitle: 'GALA BALLON D\'OR · MEJOR CLUB DEL MUNDO', accent: '#38bdf8', glow: 'rgba(56, 189, 248, 0.52)', metal: 'gold' },
    generic: { subtitle: 'CAMPEÓN OFICIAL STRIKE11', accent: '#facc15', glow: 'rgba(250, 204, 21, 0.48)', metal: 'gold' }
  };
  return map[trophyKey] || map.generic;
}

function commonDefs(uid, c1, c2) {
  return `
    <defs>
      <linearGradient id="gold_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#92400e"/>
        <stop offset="18%" stop-color="#f59e0b"/>
        <stop offset="36%" stop-color="#fef08a"/>
        <stop offset="52%" stop-color="#ffffff"/>
        <stop offset="68%" stop-color="#eab308"/>
        <stop offset="86%" stop-color="#b45309"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
      <linearGradient id="goldV_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fef9c3"/>
        <stop offset="45%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#92400e"/>
      </linearGradient>
      <linearGradient id="silver_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#475569"/>
        <stop offset="18%" stop-color="#cbd5e1"/>
        <stop offset="38%" stop-color="#ffffff"/>
        <stop offset="54%" stop-color="#e2e8f0"/>
        <stop offset="74%" stop-color="#94a3b8"/>
        <stop offset="90%" stop-color="#64748b"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="silverDark_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#1e293b"/>
        <stop offset="35%" stop-color="#94a3b8"/>
        <stop offset="65%" stop-color="#64748b"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
      <linearGradient id="baseDark_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#090d16"/>
        <stop offset="35%" stop-color="#273244"/>
        <stop offset="55%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#070a12"/>
      </linearGradient>
      <linearGradient id="wood_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#2e1508"/>
        <stop offset="35%" stop-color="#6b3214"/>
        <stop offset="65%" stop-color="#4a210c"/>
        <stop offset="100%" stop-color="#1f0d05"/>
      </linearGradient>
      <linearGradient id="malachite_${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#064e3b"/>
        <stop offset="35%" stop-color="#10b981"/>
        <stop offset="55%" stop-color="#047857"/>
        <stop offset="80%" stop-color="#34d399"/>
        <stop offset="100%" stop-color="#022c22"/>
      </linearGradient>
      <linearGradient id="sheen_${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="ribA_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${escXml(c1)}"/>
        <stop offset="100%" stop-color="${escXml(c1)}" stop-opacity="0.75"/>
      </linearGradient>
      <linearGradient id="ribB_${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${escXml(c2)}"/>
        <stop offset="100%" stop-color="${escXml(c2)}" stop-opacity="0.78"/>
      </linearGradient>
      <filter id="drop_${uid}" x="-20%" y="-15%" width="140%" height="135%">
        <feDropShadow dx="0" dy="10" stdDeviation="7" flood-color="#000000" flood-opacity="0.55"/>
      </filter>
    </defs>`;
}

function ribbonsAt(uid, lx, ly, rx, ry) {
  return `
    <g opacity="0.96">
      <path d="M ${lx} ${ly} C ${lx - 14} ${ly + 18}, ${lx - 22} ${ly + 42}, ${lx - 12} ${ly + 66} L ${lx - 5} ${ly + 57} L ${lx + 1} ${ly + 67} C ${lx - 7} ${ly + 44}, ${lx - 2} ${ly + 20}, ${lx + 5} ${ly + 4} Z" fill="url(#ribA_${uid})"/>
      <path d="M ${lx - 2} ${ly + 2} C ${lx - 20} ${ly + 20}, ${lx - 30} ${ly + 40}, ${lx - 25} ${ly + 60} L ${lx - 18} ${ly + 52} L ${lx - 13} ${ly + 60} C ${lx - 17} ${ly + 41}, ${lx - 10} ${ly + 22}, ${lx + 2} ${ly + 5} Z" fill="url(#ribB_${uid})"/>
      <path d="M ${rx} ${ry} C ${rx + 14} ${ry + 18}, ${rx + 22} ${ry + 42}, ${rx + 12} ${ry + 66} L ${rx + 5} ${ry + 57} L ${rx - 1} ${ry + 67} C ${rx + 7} ${ry + 44}, ${rx + 2} ${ry + 20}, ${rx - 5} ${ry + 4} Z" fill="url(#ribA_${uid})"/>
      <path d="M ${rx + 2} ${ry + 2} C ${rx + 20} ${ry + 20}, ${rx + 30} ${ry + 40}, ${rx + 25} ${ry + 60} L ${rx + 18} ${ry + 52} L ${rx + 13} ${ry + 60} C ${rx + 17} ${ry + 41}, ${rx + 10} ${ry + 22}, ${rx - 2} ${ry + 5} Z" fill="url(#ribB_${uid})"/>
    </g>`;
}

function sparkleStars() {
  return `
    <g fill="#ffffff" opacity="0.9">
      <path d="M 46 54 L 48.5 60.5 L 55 63 L 48.5 65.5 L 46 72 L 43.5 65.5 L 37 63 L 43.5 60.5 Z"/>
      <path d="M 196 76 L 198 81 L 203 83 L 198 85 L 196 90 L 194 85 L 189 83 L 194 81 Z" fill="#fef08a"/>
      <circle cx="176" cy="44" r="2.2" fill="#ffffff"/>
      <circle cx="66" cy="128" r="1.8" fill="#fef08a"/>
    </g>`;
}

/**
 * 1. UEFA CHAMPIONS LEAGUE ("LA OREJONA")
 */
function svgUCL(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 56, 86, 184, 86)}
    <g filter="url(#drop_${uid})">
      <!-- Orejas grandes icónicas -->
      <path d="M 76 68 C 30 58, 22 108, 44 134 C 58 150, 74 146, 86 132" fill="none" stroke="url(#silver_${uid})" stroke-width="11" stroke-linecap="round"/>
      <path d="M 76 68 C 30 58, 22 108, 44 134 C 58 150, 74 146, 86 132" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M 164 68 C 210 58, 218 108, 196 134 C 182 150, 166 146, 154 132" fill="none" stroke="url(#silver_${uid})" stroke-width="11" stroke-linecap="round"/>
      <path d="M 164 68 C 210 58, 218 108, 196 134 C 182 150, 166 146, 154 132" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3.2" stroke-linecap="round"/>
      <!-- Borde interior boca del cáliz -->
      <ellipse cx="120" cy="42" rx="46" ry="10" fill="#1e293b" stroke="url(#silver_${uid})" stroke-width="3.5"/>
      <!-- Cuerpo estilizado de La Orejona -->
      <path d="M 74 42 C 74 96, 84 144, 102 178 L 138 178 C 156 144, 166 96, 166 42 Z" fill="url(#silver_${uid})" stroke="#e2e8f0" stroke-width="1.2"/>
      <!-- Anillo superior e inferior del cuerpo -->
      <ellipse cx="120" cy="42" rx="46" ry="9" fill="none" stroke="#ffffff" stroke-width="2.6" opacity="0.85"/>
      <path d="M 86 138 Q 120 148 154 138" fill="none" stroke="#64748b" stroke-width="2" opacity="0.5"/>
      <!-- Estrellas grabadas UCL sutiles -->
      <g fill="#ffffff" opacity="0.55">
        <circle cx="120" cy="96" r="4.5"/>
        <circle cx="107" cy="105" r="3"/>
        <circle cx="133" cy="105" r="3"/>
        <circle cx="111" cy="84" r="3"/>
        <circle cx="129" cy="84" r="3"/>
      </g>
      <!-- Reflejo vertical brillante -->
      <path d="M 96 52 C 97 100, 103 140, 111 174 L 119 174 C 113 138, 109 98, 108 52 Z" fill="url(#sheen_${uid})"/>
      <!-- Cuello + Pie escalonado -->
      <rect x="100" y="176" width="40" height="12" rx="4" fill="url(#silverDark_${uid})"/>
      <path d="M 92 188 L 148 188 L 158 214 L 82 214 Z" fill="url(#silver_${uid})"/>
      <rect x="74" y="212" width="92" height="14" rx="4" fill="url(#baseDark_${uid})" stroke="#94a3b8" stroke-width="1.5"/>
      <rect x="64" y="226" width="112" height="16" rx="5" fill="url(#baseDark_${uid})" stroke="#cbd5e1" stroke-width="1.5"/>
      <rect x="94" y="230" width="52" height="8" rx="2" fill="url(#silver_${uid})" opacity="0.85"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 2. UEFA EUROPA LEAGUE (Copa plateada acanalada sin asas sobre pedestal oscuro con acento naranja)
 */
function svgUEL(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 76, 178, 164, 178)}
    <g filter="url(#drop_${uid})">
      <!-- Copa cónica estriada sin asas -->
      <path d="M 68 38 L 172 38 L 154 156 L 86 156 Z" fill="url(#silver_${uid})" stroke="#f8fafc" stroke-width="1.5"/>
      <ellipse cx="120" cy="38" rx="52" ry="9" fill="#1e293b" stroke="#f8fafc" stroke-width="2.8"/>
      <!-- Estrías verticales esculpidas -->
      <g stroke="#475569" stroke-opacity="0.45" stroke-width="2.4">
        <line x1="84" y1="48" x2="96" y2="152"/>
        <line x1="100" y1="48" x2="107" y2="152"/>
        <line x1="120" y1="48" x2="120" y2="152"/>
        <line x1="140" y1="48" x2="133" y2="152"/>
        <line x1="156" y1="48" x2="144" y2="152"/>
      </g>
      <!-- Banda energética naranja UEL -->
      <path d="M 79 112 L 161 112 L 158 124 L 82 124 Z" fill="#f97316" opacity="0.85"/>
      <path d="M 96 48 L 114 48 L 112 152 L 102 152 Z" fill="url(#sheen_${uid})"/>
      <!-- Figuras/soporte escultórico central -->
      <path d="M 88 156 L 152 156 L 144 190 L 96 190 Z" fill="url(#silverDark_${uid})"/>
      <path d="M 102 160 L 114 188 M 120 160 L 120 188 M 138 160 L 126 188" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/>
      <!-- Base de mármol amarillo-oscuro con detalle naranja -->
      <path d="M 82 190 L 158 190 L 168 232 L 72 232 Z" fill="url(#baseDark_${uid})" stroke="#f97316" stroke-width="2"/>
      <rect x="64" y="230" width="112" height="13" rx="3" fill="#0f172a" stroke="#fb923c" stroke-width="1.6"/>
      <rect x="92" y="205" width="56" height="12" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 3. UEFA CONFERENCE LEAGUE (Columnas helicoidales en espiral)
 */
function svgUECL(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 76, 186, 164, 186)}
    <g filter="url(#drop_${uid})">
      <!-- Anillo superior plateado -->
      <ellipse cx="120" cy="44" rx="48" ry="10" fill="#064e3b" stroke="url(#silver_${uid})" stroke-width="5"/>
      <!-- Cuerpo de barras en hélice -->
      <path d="M 74 48 C 72 110, 88 156, 94 194 L 146 194 C 152 156, 168 110, 166 48 Z" fill="url(#silverDark_${uid})" opacity="0.32"/>
      <g fill="none" stroke="url(#silver_${uid})" stroke-width="4.2" stroke-linecap="round">
        <path d="M 78 48 C 82 100, 118 140, 144 192"/>
        <path d="M 94 50 C 98 102, 130 142, 152 192"/>
        <path d="M 110 51 C 114 102, 140 142, 136 192"/>
        <path d="M 126 51 C 122 102, 100 142, 102 192"/>
        <path d="M 142 50 C 138 102, 108 142, 90 192"/>
        <path d="M 160 48 C 154 100, 120 140, 96 192"/>
      </g>
      <!-- Núcleo luminoso verde esmeralda -->
      <ellipse cx="120" cy="118" rx="18" ry="44" fill="#10b981" opacity="0.22"/>
      <!-- Base cilíndrica verde-oscura con ribete plateado -->
      <rect x="82" y="192" width="76" height="14" rx="4" fill="url(#silver_${uid})"/>
      <rect x="74" y="206" width="92" height="24" rx="5" fill="url(#baseDark_${uid})" stroke="#34d399" stroke-width="2"/>
      <rect x="64" y="228" width="112" height="14" rx="4" fill="#064e3b" stroke="#6ee7b7" stroke-width="1.5"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 4. COPA DEL MUNDO 2026 (Silueta dorada en espiral + Globo terráqueo + Base de malaquita verde)
 */
function svgWorldCup(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 78, 194, 162, 194)}
    <g filter="url(#drop_${uid})">
      <!-- Globo terráqueo dorado en la cima -->
      <circle cx="120" cy="64" r="34" fill="url(#gold_${uid})" stroke="#fef08a" stroke-width="1.8"/>
      <!-- Relieves de continentes esculpidos en oro -->
      <path d="M 102 48 C 109 44, 118 48, 116 58 C 113 66, 104 72, 108 82 C 101 80, 96 70, 96 60 Z" fill="#b45309" opacity="0.48"/>
      <path d="M 124 44 C 136 46, 145 55, 142 66 C 138 74, 130 78, 126 70 C 122 62, 128 54, 122 48 Z" fill="#b45309" opacity="0.48"/>
      <ellipse cx="109" cy="52" rx="11" ry="6" transform="rotate(-28 109 52)" fill="#ffffff" opacity="0.5"/>
      <!-- Figuras/espirales ascendentes doradas sosteniendo el mundo -->
      <path d="M 94 82 C 88 108, 96 142, 92 188 L 148 188 C 144 142, 152 108, 146 82 C 136 96, 104 96, 94 82 Z" fill="url(#gold_${uid})"/>
      <!-- Surcos en espiral característicos -->
      <path d="M 96 92 C 114 114, 132 140, 142 186" fill="none" stroke="#78350f" stroke-width="3.2" opacity="0.48"/>
      <path d="M 144 92 C 128 116, 112 144, 100 186" fill="none" stroke="#fef9c3" stroke-width="3.2" opacity="0.62"/>
      <path d="M 108 98 C 118 122, 126 150, 122 186" fill="none" stroke="#92400e" stroke-width="2.5" opacity="0.4"/>
      <!-- Pedestal con los dos anillos verdes de malaquita -->
      <rect x="86" y="186" width="68" height="10" rx="3" fill="url(#gold_${uid})"/>
      <rect x="82" y="196" width="76" height="11" rx="2" fill="url(#malachite_${uid})" stroke="#34d399" stroke-width="1"/>
      <rect x="78" y="207" width="84" height="12" rx="2" fill="url(#gold_${uid})"/>
      <rect x="74" y="219" width="92" height="11" rx="2" fill="url(#malachite_${uid})" stroke="#34d399" stroke-width="1"/>
      <rect x="68" y="230" width="104" height="13" rx="4" fill="url(#gold_${uid})" stroke="#fef08a" stroke-width="1.2"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 5. EUROCOPA UEFA (Trofeo Henri Delaunay — ánfora plateada estilizada)
 */
function svgEuro(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 66, 84, 174, 84)}
    <g filter="url(#drop_${uid})">
      <!-- Asas finas en voluta -->
      <path d="M 88 64 C 54 62, 52 102, 76 116 C 84 120, 92 118, 96 112" fill="none" stroke="url(#silver_${uid})" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M 152 64 C 186 62, 188 102, 164 116 C 156 120, 148 118, 144 112" fill="none" stroke="url(#silver_${uid})" stroke-width="6.5" stroke-linecap="round"/>
      <!-- Boca y cuello clásico de ánfora -->
      <ellipse cx="120" cy="40" rx="36" ry="7.5" fill="#1e293b" stroke="url(#silver_${uid})" stroke-width="3.5"/>
      <path d="M 86 42 C 92 64, 82 96, 88 128 C 94 156, 108 172, 110 192 L 130 192 C 132 172, 146 156, 152 128 C 158 96, 148 64, 154 42 Z" fill="url(#silver_${uid})" stroke="#f8fafc" stroke-width="1.2"/>
      <!-- Reflejo vertical -->
      <path d="M 103 48 C 102 88, 104 134, 113 186 L 120 186 C 114 134, 114 88, 115 48 Z" fill="url(#sheen_${uid})"/>
      <!-- Pie estrecho + pedestal plateado -->
      <ellipse cx="120" cy="193" rx="18" ry="5" fill="url(#silverDark_${uid})"/>
      <path d="M 96 196 L 144 196 L 154 220 L 86 220 Z" fill="url(#silver_${uid})"/>
      <rect x="74" y="218" width="92" height="22" rx="4" fill="url(#baseDark_${uid})" stroke="#cbd5e1" stroke-width="1.6"/>
      <rect x="92" y="224" width="56" height="10" rx="2" fill="url(#silver_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 6. PREMIER LEAGUE (Copa plateada + Corona Dorada + Base oscura/verde con cintas)
 */
function svgPremier(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 58, 96, 182, 96)}
    <g filter="url(#drop_${uid})">
      <!-- Corona dorada icónica superior -->
      <path d="M 88 54 L 82 32 L 102 42 L 120 22 L 138 42 L 158 32 L 152 54 Z" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="82" cy="30" r="3.5" fill="#fef08a"/>
      <circle cx="120" cy="20" r="4.5" fill="#fef08a"/>
      <circle cx="158" cy="30" r="3.5" fill="#fef08a"/>
      <rect x="86" y="52" width="68" height="8" rx="3" fill="url(#gold_${uid})"/>
      <!-- Asas laterales estilizadas -->
      <path d="M 78 72 C 42 74, 42 124, 80 132" fill="none" stroke="url(#silver_${uid})" stroke-width="8" stroke-linecap="round"/>
      <path d="M 162 72 C 198 74, 198 124, 160 132" fill="none" stroke="url(#silver_${uid})" stroke-width="8" stroke-linecap="round"/>
      <!-- Cáliz plateado Premier -->
      <path d="M 76 60 L 164 60 C 162 114, 148 148, 134 166 L 106 166 C 92 148, 78 114, 76 60 Z" fill="url(#silver_${uid})" stroke="#f8fafc" stroke-width="1.3"/>
      <!-- Escudo/león dorado central -->
      <circle cx="120" cy="104" r="14" fill="url(#gold_${uid})" opacity="0.88"/>
      <text x="120" y="109" text-anchor="middle" font-size="14" font-weight="900" fill="#3b0764">👑</text>
      <path d="M 94 64 L 108 64 L 114 162 L 106 162 Z" fill="url(#sheen_${uid})"/>
      <!-- Pie + Base de malaquita verde Premier -->
      <rect x="104" y="166" width="32" height="18" rx="3" fill="url(#silverDark_${uid})"/>
      <path d="M 90 184 L 150 184 L 160 202 L 80 202 Z" fill="url(#silver_${uid})"/>
      <rect x="70" y="202" width="100" height="34" rx="5" fill="url(#malachite_${uid})" stroke="#facc15" stroke-width="1.8"/>
      <rect x="84" y="212" width="72" height="14" rx="2" fill="url(#silver_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 7. LALIGA EA SPORTS (Copa plateada elegante con doble asa y pedestal oscuro)
 */
function svgLaLiga(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 58, 92, 182, 92)}
    <g filter="url(#drop_${uid})">
      <!-- Remate superior -->
      <path d="M 102 42 L 120 26 L 138 42 Z" fill="url(#silver_${uid})"/>
      <circle cx="120" cy="24" r="4.5" fill="url(#gold_${uid})"/>
      <!-- Asas curvas clásicas -->
      <path d="M 80 68 C 44 64, 40 116, 78 134 C 86 138, 94 136, 98 130" fill="none" stroke="url(#silver_${uid})" stroke-width="7.5" stroke-linecap="round"/>
      <path d="M 160 68 C 196 64, 200 116, 162 134 C 154 138, 146 136, 142 130" fill="none" stroke="url(#silver_${uid})" stroke-width="7.5" stroke-linecap="round"/>
      <!-- Copa acampanada -->
      <path d="M 74 48 L 166 48 C 164 104, 148 142, 134 162 L 106 162 C 92 142, 76 104, 74 48 Z" fill="url(#silver_${uid})" stroke="#f8fafc" stroke-width="1.4"/>
      <ellipse cx="120" cy="48" rx="46" ry="7.5" fill="#1e293b" stroke="#f8fafc" stroke-width="2.4"/>
      <!-- Detalle coral LaLiga -->
      <path d="M 86 96 L 154 96 L 151 106 L 89 106 Z" fill="#ef4444" opacity="0.82"/>
      <path d="M 96 54 L 110 54 L 114 158 L 105 158 Z" fill="url(#sheen_${uid})"/>
      <!-- Tallo torneado -->
      <ellipse cx="120" cy="168" rx="18" ry="7" fill="url(#silver_${uid})"/>
      <rect x="110" y="170" width="20" height="22" fill="url(#silverDark_${uid})"/>
      <path d="M 88 192 L 152 192 L 162 206 L 78 206 Z" fill="url(#silver_${uid})"/>
      <!-- Base de madera noble con placa dorada -->
      <rect x="70" y="206" width="100" height="32" rx="4" fill="url(#wood_${uid})" stroke="#f59e0b" stroke-width="1.6"/>
      <rect x="90" y="216" width="60" height="12" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 8. SERIE A (Coppa Campioni d'Italia — escultura cónica en espiral dorada)
 */
function svgSerieA(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 76, 188, 164, 188)}
    <g filter="url(#drop_${uid})">
      <!-- Cono exterior dorado en espiral -->
      <path d="M 68 42 L 172 42 L 138 188 L 102 188 Z" fill="url(#gold_${uid})" stroke="#fef08a" stroke-width="1.4"/>
      <!-- Aros helicoidales característicos de la Coppa Campioni -->
      <g fill="none" stroke="#78350f" stroke-width="3.2" opacity="0.58">
        <path d="M 72 58 Q 120 72 168 58"/>
        <path d="M 78 82 Q 120 96 162 82"/>
        <path d="M 84 106 Q 120 120 156 106"/>
        <path d="M 90 130 Q 120 144 150 130"/>
        <path d="M 96 154 Q 120 166 144 154"/>
      </g>
      <g fill="none" stroke="#fef9c3" stroke-width="2" opacity="0.8">
        <path d="M 72 54 Q 120 68 168 54"/>
        <path d="M 78 78 Q 120 92 162 78"/>
        <path d="M 84 102 Q 120 116 156 102"/>
        <path d="M 90 126 Q 120 140 150 126"/>
      </g>
      <ellipse cx="120" cy="42" rx="52" ry="9" fill="#0f172a" stroke="#fef08a" stroke-width="2.6"/>
      <!-- Pedestal azul piedra sodalita -->
      <path d="M 90 188 L 150 188 L 164 234 L 76 234 Z" fill="#0c4a6e" stroke="#38bdf8" stroke-width="1.8"/>
      <rect x="68" y="232" width="104" height="10" rx="3" fill="url(#gold_${uid})"/>
      <rect x="94" y="204" width="52" height="14" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 9. BUNDESLIGA (Meisterschale — el plato plateado con gemas verdes y anillos grabados)
 */
function svgBundesliga(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 64, 190, 176, 190)}
    <g filter="url(#drop_${uid})">
      <!-- Plato circular monumental -->
      <circle cx="120" cy="122" r="88" fill="url(#silver_${uid})" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="120" cy="122" r="76" fill="none" stroke="#475569" stroke-width="2.2" stroke-dasharray="10 4"/>
      <circle cx="120" cy="122" r="62" fill="url(#silverDark_${uid})" opacity="0.28"/>
      <circle cx="120" cy="122" r="56" fill="url(#silver_${uid})" stroke="#e2e8f0" stroke-width="2"/>
      <circle cx="120" cy="122" r="30" fill="url(#silver_${uid})" stroke="#94a3b8" stroke-width="2"/>
      <!-- 5 turmalinas verdes / doradas engarzadas como en el Meisterschale real -->
      <g>
        <circle cx="120" cy="54" r="7.5" fill="url(#malachite_${uid})" stroke="#fef08a" stroke-width="2"/>
        <circle cx="184" cy="100" r="7.5" fill="url(#malachite_${uid})" stroke="#fef08a" stroke-width="2"/>
        <circle cx="160" cy="176" r="7.5" fill="url(#malachite_${uid})" stroke="#fef08a" stroke-width="2"/>
        <circle cx="80" cy="176" r="7.5" fill="url(#malachite_${uid})" stroke="#fef08a" stroke-width="2"/>
        <circle cx="56" cy="100" r="7.5" fill="url(#malachite_${uid})" stroke="#fef08a" stroke-width="2"/>
      </g>
      <!-- Medallón central grabado -->
      <circle cx="120" cy="122" r="17" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.5"/>
      <text x="120" y="128" text-anchor="middle" font-size="14" font-weight="900" fill="#18181b">★</text>
      <!-- Destello diagonal sobre el plato -->
      <path d="M 62 72 L 96 52 L 166 178 L 138 196 Z" fill="url(#sheen_${uid})" opacity="0.5"/>
      <!-- Peana discreta de soporte -->
      <rect x="86" y="216" width="68" height="18" rx="4" fill="url(#baseDark_${uid})" stroke="#cbd5e1" stroke-width="1.4"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 10. LIGUE 1 (Hexagoal — aro hexagonal geométrico dorado/plateado)
 */
function svgLigue1(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 76, 188, 164, 188)}
    <g filter="url(#drop_${uid})">
      <!-- Aro exterior hexagonal estilizado -->
      <polygon points="120,30 178,66 178,136 120,172 62,136 62,66" fill="none" stroke="url(#gold_${uid})" stroke-width="14" stroke-linejoin="round"/>
      <polygon points="120,44 166,73 166,129 120,158 74,129 74,73" fill="none" stroke="url(#silver_${uid})" stroke-width="5" stroke-linejoin="round"/>
      <!-- Núcleo central estilizado -->
      <polygon points="120,74 146,90 146,118 120,134 94,118 94,90" fill="url(#gold_${uid})" opacity="0.9"/>
      <circle cx="120" cy="104" r="14" fill="#0f172a" stroke="#fef08a" stroke-width="2"/>
      <!-- Pedestal moderno -->
      <rect x="106" y="170" width="28" height="24" fill="url(#silver_${uid})"/>
      <path d="M 80 194 L 160 194 L 168 232 L 72 232 Z" fill="url(#baseDark_${uid})" stroke="#60a5fa" stroke-width="1.8"/>
      <rect x="92" y="208" width="56" height="12" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 11. COPAS NACIONALES (Copa del Rey, FA Cup, Coppa Italia, DFB-Pokal, Coupe de France)
 */
function svgNationalCup(uid, key, c1, c2) {
  const isGold = key === 'copa_de' || key === 'copa_it';
  const bodyGrad = isGold ? `url(#gold_${uid})` : `url(#silver_${uid})`;
  const trim = key === 'copa_es' ? '#facc15' : key === 'copa_en' ? '#ef4444' : key === 'copa_it' ? '#22c55e' : key === 'copa_fr' ? '#3b82f6' : '#facc15';
  const hasCrown = key === 'copa_es' || key === 'copa_en';

  return `
    ${ribbonsAt(uid, 56, 94, 184, 94)}
    <g filter="url(#drop_${uid})">
      ${hasCrown ? `
        <path d="M 94 52 L 90 34 L 106 42 L 120 26 L 134 42 L 150 34 L 146 52 Z" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.3"/>
      ` : `
        <ellipse cx="120" cy="48" rx="44" ry="8" fill="#0f172a" stroke="${trim}" stroke-width="2.5"/>
      `}
      <!-- Asas ornamentales -->
      <path d="M 78 72 C 40 70, 38 124, 78 138" fill="none" stroke="${bodyGrad}" stroke-width="8.5" stroke-linecap="round"/>
      <path d="M 162 72 C 200 70, 202 124, 162 138" fill="none" stroke="${bodyGrad}" stroke-width="8.5" stroke-linecap="round"/>
      <!-- Cáliz principal -->
      <path d="M 74 52 L 166 52 C 164 114, 148 150, 132 168 L 108 168 C 92 150, 76 114, 74 52 Z" fill="${bodyGrad}" stroke="#ffffff" stroke-width="1.3"/>
      <circle cx="120" cy="104" r="16" fill="${key === 'copa_de' ? `url(#malachite_${uid})` : '#0f172a'}" stroke="${trim}" stroke-width="2.2"/>
      <text x="120" y="110" text-anchor="middle" font-size="14" font-weight="900" fill="#facc15">${key === 'copa_es' ? '👑' : key === 'copa_de' ? '★' : key === 'copa_fr' ? '⚜' : '🏆'}</text>
      <path d="M 94 58 L 108 58 L 114 162 L 105 162 Z" fill="url(#sheen_${uid})"/>
      <!-- Pie y zócalo -->
      <rect x="108" y="168" width="24" height="24" fill="${bodyGrad}"/>
      <path d="M 86 192 L 154 192 L 164 208 L 76 208 Z" fill="${bodyGrad}"/>
      <rect x="68" y="208" width="104" height="30" rx="4" fill="url(#baseDark_${uid})" stroke="${trim}" stroke-width="1.8"/>
      <rect x="90" y="218" width="60" height="10" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 12. TROFEO DE ASCENSO A 1ª DIVISIÓN (Copa Dorada + Corona de Laurel + Flecha Ascendente)
 */
function svgPromotion(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 56, 94, 184, 94)}
    <g filter="url(#drop_${uid})">
      <!-- Corona de laurel verde/oro detrás -->
      <path d="M 62 156 C 42 122, 48 74, 80 48" fill="none" stroke="#4ade80" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="9 6"/>
      <path d="M 178 156 C 198 122, 192 74, 160 48" fill="none" stroke="#4ade80" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="9 6"/>
      <!-- Asas -->
      <path d="M 80 70 C 48 68, 48 118, 84 130" fill="none" stroke="url(#gold_${uid})" stroke-width="7.5" stroke-linecap="round"/>
      <path d="M 160 70 C 192 68, 192 118, 156 130" fill="none" stroke="url(#gold_${uid})" stroke-width="7.5" stroke-linecap="round"/>
      <!-- Copa dorada moderna -->
      <path d="M 76 50 L 164 50 C 160 112, 144 148, 132 166 L 108 166 C 96 148, 80 112, 76 50 Z" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.5"/>
      <ellipse cx="120" cy="50" rx="44" ry="8" fill="#14532d" stroke="#fef08a" stroke-width="2.4"/>
      <!-- Emblema central de Ascenso (Flecha 1ª) -->
      <circle cx="120" cy="102" r="24" fill="#052e16" stroke="#4ade80" stroke-width="2.8"/>
      <path d="M 120 84 L 134 102 L 125 102 L 125 118 L 115 118 L 115 102 L 106 102 Z" fill="#4ade80"/>
      <path d="M 94 56 L 106 56 L 112 160 L 104 160 Z" fill="url(#sheen_${uid})"/>
      <!-- Pedestal -->
      <rect x="108" y="166" width="24" height="24" fill="url(#gold_${uid})"/>
      <path d="M 86 190 L 154 190 L 162 206 L 78 206 Z" fill="url(#silver_${uid})"/>
      <rect x="68" y="206" width="104" height="32" rx="5" fill="url(#baseDark_${uid})" stroke="#4ade80" stroke-width="2"/>
      <rect x="86" y="216" width="68" height="12" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 13. SUPERCOPA / GENÉRICO
 */
function svgSupercup(uid, isEuro, c1, c2) {
  const g = isEuro ? `url(#silver_${uid})` : `url(#gold_${uid})`;
  const accent = isEuro ? '#60a5fa' : '#facc15';
  return `
    ${ribbonsAt(uid, 64, 98, 176, 98)}
    <g filter="url(#drop_${uid})">
      <path d="M 82 68 C 52 72, 52 118, 86 128" fill="none" stroke="${g}" stroke-width="7" stroke-linecap="round"/>
      <path d="M 158 68 C 188 72, 188 118, 154 128" fill="none" stroke="${g}" stroke-width="7" stroke-linecap="round"/>
      <path d="M 74 44 L 166 44 C 160 108, 146 146, 132 166 L 108 166 C 94 146, 80 108, 74 44 Z" fill="${g}" stroke="#ffffff" stroke-width="1.4"/>
      <ellipse cx="120" cy="44" rx="46" ry="8" fill="#0f172a" stroke="${accent}" stroke-width="2.4"/>
      <polygon points="120,76 126,93 144,93 130,103 135,120 120,110 105,120 110,103 96,93 114,93" fill="${accent}" stroke="#ffffff" stroke-width="1.2"/>
      <path d="M 94 52 L 108 52 L 114 162 L 105 162 Z" fill="url(#sheen_${uid})"/>
      <rect x="108" y="166" width="24" height="24" fill="${g}"/>
      <path d="M 84 190 L 156 190 L 164 206 L 76 206 Z" fill="${g}"/>
      <rect x="68" y="206" width="104" height="32" rx="5" fill="url(#baseDark_${uid})" stroke="${accent}" stroke-width="1.8"/>
      <rect x="90" y="216" width="60" height="12" rx="2" fill="url(#gold_${uid})"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 14. BALÓN DE ORO (Ballon d'Or — Esfera dorada de fútbol con paneles grabados sobre bloque de pirita)
 */
function svgBallonDor(uid, c1, c2) {
  return `
    <g filter="url(#drop_${uid})">
      <!-- Halo de rayos detrás del Balón de Oro -->
      <circle cx="120" cy="96" r="64" fill="#facc15" opacity="0.14"/>
      <!-- Esfera dorada icónica -->
      <circle cx="120" cy="94" r="56" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="2"/>
      <!-- Costuras clásicas del balón grabadas en bajorrelieve de oro -->
      <g fill="none" stroke="#92400e" stroke-width="2.2" opacity="0.58">
        <path d="M 86 50 C 102 74, 102 114, 86 138"/>
        <path d="M 154 50 C 138 74, 138 114, 154 138"/>
        <path d="M 66 84 C 98 76, 142 76, 174 84"/>
        <path d="M 66 106 C 98 114, 142 114, 174 106"/>
        <line x1="120" y1="38" x2="120" y2="150"/>
      </g>
      <g fill="none" stroke="#fef9c3" stroke-width="1.3" opacity="0.55">
        <path d="M 88 50 C 104 74, 104 114, 88 138"/>
        <path d="M 152 50 C 136 74, 136 114, 152 138"/>
      </g>
      <!-- Brillo especular de oro puro -->
      <ellipse cx="100" cy="72" rx="18" ry="11" transform="rotate(-28 100 72)" fill="#ffffff" opacity="0.58"/>
      <!-- Cuello dorado -->
      <path d="M 104 148 L 136 148 L 144 166 L 96 166 Z" fill="url(#gold_${uid})"/>
      <!-- Bloque escultórico de pirita dorada oscura (icónico del Balón de Oro real) -->
      <polygon points="78,166 162,166 174,196 166,226 74,226 66,196" fill="url(#goldV_${uid})" stroke="#fef08a" stroke-width="1.4"/>
      <polygon points="78,166 120,166 106,198 66,196" fill="#78350f" opacity="0.48"/>
      <polygon points="120,166 162,166 174,196 134,198" fill="#fef08a" opacity="0.28"/>
      <polygon points="66,196 106,198 120,226 74,226" fill="#451a03" opacity="0.52"/>
      <polygon points="134,198 174,196 166,226 120,226" fill="#92400e" opacity="0.45"/>
      <!-- Placa frontal grabada -->
      <rect x="86" y="188" width="68" height="22" rx="3" fill="#0f172a" stroke="#facc15" stroke-width="1.6"/>
      <text x="120" y="203" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fef08a" letter-spacing="0.8">BALLON D'OR</text>
      <!-- Base final -->
      <rect x="64" y="226" width="112" height="14" rx="4" fill="url(#baseDark_${uid})" stroke="#facc15" stroke-width="1.4"/>
    </g>
    ${sparkleStars()}`;
}

/**
 * 15. PREMIO MEJOR ENTRENADOR DEL AÑO (Trofeo Johan Cruyff / Best Coach)
 */
function svgBestCoach(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 76, 186, 164, 186)}
    <g filter="url(#drop_${uid})">
      <!-- Corona de laurel dorada alrededor de la escultura -->
      <path d="M 66 154 C 46 116, 52 68, 86 42" fill="none" stroke="url(#gold_${uid})" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 5"/>
      <path d="M 174 154 C 194 116, 188 68, 154 42" fill="none" stroke="url(#gold_${uid})" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 5"/>
      <!-- Esfera superior de plata/oro -->
      <circle cx="120" cy="58" r="24" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.6"/>
      <polygon points="120,44 124,54 135,54 126,60 129,71 120,64 111,71 114,60 105,54 116,54" fill="#0f172a"/>
      <!-- Columna escultórica en doble hélice platino + oro -->
      <path d="M 96 82 C 88 120, 108 150, 94 192 L 146 192 C 132 150, 152 120, 144 82 Z" fill="url(#silver_${uid})" stroke="#ffffff" stroke-width="1.2"/>
      <path d="M 98 84 C 118 112, 134 146, 142 190" fill="none" stroke="url(#gold_${uid})" stroke-width="7" stroke-linecap="round"/>
      <path d="M 142 84 C 122 112, 106 146, 98 190" fill="none" stroke="url(#gold_${uid})" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
      <!-- Pedestal de mármol negro con placa dorada -->
      <rect x="76" y="192" width="88" height="10" rx="3" fill="url(#gold_${uid})"/>
      <rect x="68" y="202" width="104" height="36" rx="5" fill="url(#baseDark_${uid})" stroke="#facc15" stroke-width="1.8"/>
      <rect x="82" y="211" width="76" height="18" rx="3" fill="url(#gold_${uid})"/>
      <text x="120" y="223" text-anchor="middle" font-size="9" font-weight="900" fill="#09090c" letter-spacing="0.6">COACH OF YEAR</text>
    </g>
    ${sparkleStars()}`;
}

/**
 * 16. PREMIO MEJOR CLUB DEL AÑO (Club of the Year — Escudo Monumental Dorado + Estrella)
 */
function svgBestClub(uid, c1, c2) {
  return `
    ${ribbonsAt(uid, 62, 108, 178, 108)}
    <g filter="url(#drop_${uid})">
      <!-- Corona superior -->
      <path d="M 96 44 L 92 28 L 108 36 L 120 22 L 132 36 L 148 28 L 144 44 Z" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="1.3"/>
      <!-- Escudo monumental dorado con acentos del club -->
      <path d="M 68 48 L 172 48 L 166 122 C 162 152, 140 174, 120 184 C 100 174, 78 152, 74 122 Z" fill="url(#gold_${uid})" stroke="#fef9c3" stroke-width="2"/>
      <path d="M 80 58 L 160 58 L 155 118 C 152 142, 134 160, 120 169 C 106 160, 88 142, 85 118 Z" fill="#0f172a" stroke="${escXml(c1)}" stroke-width="3"/>
      <!-- Franja diagonal con colores del club -->
      <path d="M 85 118 L 155 76 L 155 96 L 88 136 Z" fill="${escXml(c1)}" opacity="0.88"/>
      <path d="M 88 136 L 155 96 L 155 104 L 92 142 Z" fill="${escXml(c2)}" opacity="0.85"/>
      <!-- Estrella dorada central -->
      <polygon points="120,76 126,95 146,95 130,107 136,126 120,114 104,126 110,107 94,95 114,95" fill="url(#gold_${uid})" stroke="#ffffff" stroke-width="1.4"/>
      <!-- Base -->
      <rect x="104" y="182" width="32" height="16" fill="url(#silver_${uid})"/>
      <rect x="68" y="198" width="104" height="38" rx="5" fill="url(#baseDark_${uid})" stroke="#facc15" stroke-width="1.8"/>
      <rect x="82" y="208" width="76" height="18" rx="3" fill="url(#gold_${uid})"/>
      <text x="120" y="220" text-anchor="middle" font-size="9" font-weight="900" fill="#09090c" letter-spacing="0.6">CLUB OF YEAR</text>
    </g>
    ${sparkleStars()}`;
}

/**
 * Devuelve un SVG 2D de alta calidad del trofeo real solicitado.
 */
export function createTrophySVG(trophyKey, { team = null, size = 190 } = {}) {
  const key = resolveTrophyKey({ trophyKey });
  const [c1, c2] = getRibbonColors(team);
  const uid = `${key}_${Math.abs((c1 + c2).split('').reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 7)) % 9999}`;

  let inner = '';
  switch (key) {
    case 'ucl': inner = svgUCL(uid, c1, c2); break;
    case 'uel': inner = svgUEL(uid, c1, c2); break;
    case 'uecl': inner = svgUECL(uid, c1, c2); break;
    case 'worldcup': inner = svgWorldCup(uid, c1, c2); break;
    case 'euro': inner = svgEuro(uid, c1, c2); break;
    case 'premier': inner = svgPremier(uid, c1, c2); break;
    case 'laliga': inner = svgLaLiga(uid, c1, c2); break;
    case 'seriea': inner = svgSerieA(uid, c1, c2); break;
    case 'bundesliga': inner = svgBundesliga(uid, c1, c2); break;
    case 'ligue1': inner = svgLigue1(uid, c1, c2); break;
    case 'copa_es':
    case 'copa_en':
    case 'copa_it':
    case 'copa_de':
    case 'copa_fr':
      inner = svgNationalCup(uid, key, c1, c2); break;
    case 'promotion': inner = svgPromotion(uid, c1, c2); break;
    case 'supercup_euro': inner = svgSupercup(uid, true, c1, c2); break;
    case 'ballon_dor': inner = svgBallonDor(uid, c1, c2); break;
    case 'best_coach': inner = svgBestCoach(uid, c1, c2); break;
    case 'best_club': inner = svgBestClub(uid, c1, c2); break;
    default: inner = svgSupercup(uid, false, c1, c2); break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260" width="${size}" height="${Math.round(size * 260 / 240)}" class="trophy-art-svg" aria-hidden="true">${commonDefs(uid, c1, c2)}${inner}</svg>`;
}

/**
 * Carga y cachea el SVG 2D como HTMLImageElement para dibujarlo en Canvas 2D y tarjetas PNG.
 */
export function getTrophyBitmap(trophyKey, team = null) {
  const key = resolveTrophyKey({ trophyKey });
  const [c1, c2] = getRibbonColors(team);
  const cacheKey = `${key}|${c1}|${c2}`;
  if (_bitmapCache.has(cacheKey)) return _bitmapCache.get(cacheKey);

  if (typeof Image === 'undefined') return null;
  const svg = createTrophySVG(key, { team, size: 240 });
  const img = new Image();
  const entry = { img, loaded: false };
  img.onload = () => { entry.loaded = true; };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  _bitmapCache.set(cacheKey, entry);
  return entry;
}

export function loadTrophyBitmapAsync(trophyKey, team = null) {
  return new Promise(resolve => {
    const entry = getTrophyBitmap(trophyKey, team);
    if (!entry) { resolve(null); return; }
    if (entry.loaded) { resolve(entry.img); return; }
    const timer = setTimeout(() => resolve(entry.loaded ? entry.img : null), 1200);
    const prevOnload = entry.img.onload;
    entry.img.onload = () => {
      if (prevOnload) prevOnload();
      clearTimeout(timer);
      resolve(entry.img);
    };
    entry.img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
  });
}
