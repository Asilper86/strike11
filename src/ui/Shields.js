import { badgeService } from './BadgeService.js';

/**
 * Renderizador híbrido de escudos:
 * - Muestra al instante el escudo oficial real desde la API (TheSportsDB) si está en caché
 * - Mientras llega la API o sin conexión, muestra un escudo SVG vectorial de alta nitidez
 * - Cuando la API responde en segundo plano, reemplaza automáticamente todos los nodos visibles
 */
let uidCounter = 0;

function getCrestPath(shape) {
  switch (shape) {
    case 'round':
      return 'M20 3 A18 18 0 1 1 19.99 3 Z';
    case 'diamond':
      return 'M20 2 L37 22 L20 42 L3 22 Z';
    case 'crest':
      return 'M6 5 Q20 1 34 5 L36 16 C36 28 29 37 20 42 C11 37 4 28 4 16 Z';
    case 'modern':
      return 'M4 5 H36 V23 C36 33 28 39 20 42 C12 39 4 33 4 23 Z';
    default:
      return 'M20 2 L37 7 V22 C37 32 29 39 20 42 C11 39 3 32 3 22 V7 Z';
  }
}

export function createFallbackSVG(team, size = 30) {
  if (!team) return '';
  const uid = `sh_${team.id}_${++uidCounter}`;
  const path = getCrestPath(team.crest || 'classic');

  let pat = `<rect width="40" height="44" fill="${team.primary}"/>`;
  if (team.pattern === 'stripes') {
    pat = `<rect width="40" height="44" fill="${team.primary}"/>
      <rect x="6" width="6" height="44" fill="${team.secondary}"/>
      <rect x="17" width="6" height="44" fill="${team.secondary}"/>
      <rect x="28" width="6" height="44" fill="${team.secondary}"/>`;
  } else if (team.pattern === 'hoops') {
    pat = `<rect width="40" height="44" fill="${team.primary}"/>
      <rect y="12" width="40" height="9" fill="${team.secondary}"/>
      <rect y="28" width="40" height="8" fill="${team.secondary}"/>`;
  } else if (team.pattern === 'sash') {
    pat = `<rect width="40" height="44" fill="${team.primary}"/>
      <polygon points="0,34 32,0 40,0 40,9 9,44 0,44" fill="${team.secondary}"/>`;
  } else if (team.pattern === 'halves') {
    pat = `<rect width="20" height="22" fill="${team.primary}"/>
      <rect x="20" width="20" height="22" fill="${team.secondary}"/>
      <rect y="22" width="20" height="22" fill="${team.secondary}"/>
      <rect x="20" y="22" width="20" height="22" fill="${team.primary}"/>`;
  } else if (team.pattern === 'sleeves') {
    pat = `<rect width="40" height="44" fill="${team.primary}"/>
      <rect width="10" height="44" fill="${team.secondary}" opacity="0.92"/>
      <rect x="30" width="10" height="44" fill="${team.secondary}" opacity="0.92"/>`;
  } else {
    pat = `<rect width="40" height="44" fill="${team.primary}"/>
      <rect width="40" height="9" fill="${team.secondary}" opacity="0.92"/>`;
  }

  return `<svg class="shield-svg" width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 40 44" aria-hidden="true">
    <defs>
      <clipPath id="${uid}"><path d="${path}"/></clipPath>
      <linearGradient id="${uid}_gl" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
        <stop offset="48%" stop-color="#ffffff" stop-opacity="0.04"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.26"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#${uid})">
      ${pat}
      <rect width="40" height="44" fill="url(#${uid}_gl)"/>
    </g>
    <path d="${path}" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="2.3"/>
  </svg>`;
}

export function createShieldSVG(team, size = 30) {
  if (!team) return '';
  const h = Math.round(size * 1.1);

  if (team.isNational && team.flag) {
    const fontSize = Math.max(13, Math.round(size * 0.66));
    return `<span class="club-badge national-flag-badge" style="width:${size}px;height:${h}px;--nat-p:${team.primary};--nat-s:${team.secondary};" title="${team.name}">
      <span class="national-flag-emoji" style="font-size:${fontSize}px;line-height:1;">${team.flag}</span>
    </span>`;
  }

  const url = badgeService.getBadgeUrl(team.id);

  if (url) {
    return `<span class="club-badge" data-club-badge="${team.id}" data-badge-size="${size}" data-badge-loaded="${url}" style="width:${size}px;height:${h}px;">
      <img class="club-badge-img" src="${url}" alt="${team.abbr}" width="${size}" height="${size}" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block';">
      <span class="club-badge-fallback" style="display:none;">${createFallbackSVG(team, size)}</span>
    </span>`;
  }

  // Solicitar escudo oficial de la API en segundo plano
  badgeService.requestTeamBadge(team.id);

  return `<span class="club-badge" data-club-badge="${team.id}" data-badge-size="${size}" style="width:${size}px;height:${h}px;">
    ${createFallbackSVG(team, size)}
  </span>`;
}
