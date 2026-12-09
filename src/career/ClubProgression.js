import { TEAM_MAP, LEAGUES } from '../data/index.js';
import { ACHIEVEMENTS_CATALOG } from '../data/derbies.js';

const ACH_STORAGE_KEY = 'strike11_achievements_v1';
const SURVIVAL_BEST_KEY = 'strike11_survival_best_v1';

/**
 * Catálogo de mejoras permanentes del club durante el Modo Carrera
 * Permiten hacer crecer a un equipo humilde de 2ª (★70) hasta convertirlo en un gigante europeo (★88+)
 */
export const CLUB_UPGRADE_CATALOG = [
  {
    id: 'strikers',
    icon: '🎯',
    name: 'Academia de Lanzadores',
    desc: '+1★ valor real por nivel · Reduce dispersión al disparar y amplía la zona verde.',
    maxLevel: 5,
    baseCost: 4.5,
    costStep: 3.5,
    ratingPerLevel: 1.2
  },
  {
    id: 'keeper',
    icon: '🧤',
    name: 'Escuela de Porteros',
    desc: '+1★ valor real por nivel · Más alcance de guantes, velocidad de estirada y lectura.',
    maxLevel: 5,
    baseCost: 4.5,
    costStep: 3.5,
    ratingPerLevel: 1.2
  },
  {
    id: 'mentality',
    icon: '🧠',
    name: 'Cuerpo Técnico y Temple',
    desc: '+1★ valor real por nivel · Medidores más estables bajo presión en Europa y Playoffs.',
    maxLevel: 4,
    baseCost: 5.0,
    costStep: 4.0,
    ratingPerLevel: 1.0
  },
  {
    id: 'stadium',
    icon: '🏟️',
    name: 'Ampliación del Estadio',
    desc: '+30% ingresos por partido en casa y más espectáculos de grada por nivel.',
    maxLevel: 4,
    baseCost: 4.0,
    costStep: 3.2,
    ratingPerLevel: 0.4
  }
];

export function ensureClubProgressionState(career) {
  if (!career) return;
  if (typeof career.clubBudget !== 'number' || Number.isNaN(career.clubBudget)) {
    const baseRating = TEAM_MAP[career.userTeamId]?.rating ?? 75;
    // Clubes humildes arrancan con un presupuesto realista pero suficiente para crecer pronto
    career.clubBudget = Number((baseRating >= 85 ? 12.0 : baseRating >= 78 ? 7.5 : 5.0).toFixed(1));
  }
  if (!career.clubUpgrades || typeof career.clubUpgrades !== 'object') {
    career.clubUpgrades = { strikers: 0, keeper: 0, mentality: 0, stadium: 0 };
  }
}

export function getUpgradeCost(upgradeDef, currentLevel) {
  return Number((upgradeDef.baseCost + currentLevel * upgradeDef.costStep).toFixed(1));
}

export function getClubRatingBonus(career) {
  if (!career) return 0;
  ensureClubProgressionState(career);
  const u = career.clubUpgrades;
  let total = 0;
  for (const def of CLUB_UPGRADE_CATALOG) {
    total += (u[def.id] || 0) * def.ratingPerLevel;
  }
  if (career.signedKeeper?.ratingBonus) {
    total += career.signedKeeper.ratingBonus;
  }
  return Math.round(total);
}

/**
 * Devuelve una copia del club del usuario con su valoración (★) mejorada por las inversiones de carrera
 */
export function getEffectiveClub(career, teamId) {
  const base = TEAM_MAP[teamId];
  if (!base) return null;
  if (!career || career.userTeamId !== teamId) return base;
  const bonus = getClubRatingBonus(career);
  if (bonus <= 0) return base;
  return {
    ...base,
    baseRating: base.rating,
    rating: Math.min(93, base.rating + bonus),
    ratingBonus: bonus
  };
}

/**
 * Compra una mejora del club si hay presupuesto y no ha alcanzado el nivel máximo
 */
export function purchaseClubUpgrade(career, upgradeId) {
  ensureClubProgressionState(career);
  const def = CLUB_UPGRADE_CATALOG.find(u => u.id === upgradeId);
  if (!def) return { ok: false, reason: 'Mejora no encontrada' };
  const cur = career.clubUpgrades[upgradeId] || 0;
  if (cur >= def.maxLevel) return { ok: false, reason: 'Nivel máximo alcanzado' };
  const cost = getUpgradeCost(def, cur);
  if (career.clubBudget < cost) return { ok: false, reason: `Necesitas ${cost.toFixed(1)} M€` };

  career.clubBudget = Number((career.clubBudget - cost).toFixed(1));
  career.clubUpgrades[upgradeId] = cur + 1;
  return {
    ok: true,
    def,
    newLevel: cur + 1,
    cost,
    newRating: getEffectiveClub(career, career.userTeamId).rating
  };
}

/**
 * Calcula y añade ingresos tras cada partido de carrera (victorias, goles, ronda europea/copa y estadio)
 */
export function awardPostMatchBudget(career, { won, drew, source, compId = null, isHome = false, wonTrophy = false }) {
  ensureClubProgressionState(career);
  const lg = LEAGUES[career.userLeague];
  const stadiumLvl = career.clubUpgrades.stadium || 0;
  const homeMult = isHome ? (1 + stadiumLvl * 0.3) : 1.0;

  let base = lg?.tier === 1 ? 1.4 : 0.9;
  if (source === 'career_europe') {
    base = compId === 'ucl' ? 3.2 : compId === 'uel' ? 2.2 : 1.6;
  } else if (source === 'career_cup') {
    base = 1.8;
  } else if (source === 'career_playoff') {
    base = 2.4;
  }

  let earned = won ? base : drew ? base * 0.45 : base * 0.2;
  earned *= homeMult;
  if (wonTrophy) earned += source === 'career_europe' ? 9.0 : 5.0;

  earned = Number(earned.toFixed(1));
  career.clubBudget = Number((career.clubBudget + earned).toFixed(1));
  return earned;
}

/* ==================== LOGROS Y RÉCORD DE SUPERVIVENCIA ==================== */

export function getUnlockedAchievements() {
  try {
    const raw = localStorage.getItem(ACH_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function unlockAchievement(id) {
  const def = ACHIEVEMENTS_CATALOG.find(a => a.id === id);
  if (!def) return null;
  const map = getUnlockedAchievements();
  if (map[id]) return null;
  map[id] = new Date().toISOString();
  try {
    localStorage.setItem(ACH_STORAGE_KEY, JSON.stringify(map));
  } catch (_) {}
  return def;
}

export function getSurvivalBest() {
  try {
    const n = Number(localStorage.getItem(SURVIVAL_BEST_KEY) || 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

export function updateSurvivalBest(streak) {
  const prev = getSurvivalBest();
  if (streak > prev) {
    try { localStorage.setItem(SURVIVAL_BEST_KEY, String(streak)); } catch (_) {}
    return streak;
  }
  return prev;
}
