import { TEAM_MAP, ALL_CLUBS } from './index.js';
import { getUnlockedAchievements, getSurvivalBest } from '../career/ClubProgression.js';

const COSMETICS_KEY = 'strike11_cosmetics_v1';
const LEGENDS_DONE_KEY = 'strike11_legends_done_v1';
const DAILY_DONE_KEY = 'strike11_daily_done_v1';
const LOCAL_RANK_KEY = 'strike11_survival_board_v1';

/* ==================== 1. ESPECIALISTAS (5 LANZADORES POR CLUB) ==================== */

export const SPECIALIST_TRAITS = [
  { id: 'cannon', icon: '💥', label: 'Cañonero', desc: '+8% potencia y velocidad de balón' },
  { id: 'sniper', icon: '🎯', label: 'Francotirador', desc: '-30% dispersión al buscar escuadras' },
  { id: 'panenka', icon: '🎩', label: 'Maestro Panenka', desc: 'Engaña mucho mejor al picarla' },
  { id: 'feint', icon: '🕺', label: 'Rey del Amago', desc: 'Paradinha más efectiva contra porteros' },
  { id: 'clutch', icon: '🧊', label: 'Sangre Fría', desc: '+Zona verde y calma en tiros decisivos' }
];

export const STAR_SPECIALISTS_MARKET = [
  {
    id: 'star_cannon',
    name: 'Viktor Kovačević',
    number: '9',
    cost: 6.5,
    traitId: 'cannon',
    tier: 'ESTRELLA',
    bonusPower: 0.13,
    desc: 'Misil imparable (+13% potencia y velocidad de balón)'
  },
  {
    id: 'star_sniper',
    name: 'Álvaro Valdés',
    number: '10',
    cost: 7.0,
    traitId: 'sniper',
    tier: 'ESTRELLA',
    bonusSpread: 0.54,
    desc: 'Precisión quirúrgica (-46% dispersión hacia escuadras)'
  },
  {
    id: 'star_panenka',
    name: 'Andrea Bellini',
    number: '21',
    cost: 6.0,
    traitId: 'panenka',
    tier: 'ESTRELLA',
    bonusPanenka: 0.34,
    desc: 'Genio del toque picado (engaña casi siempre al portero)'
  },
  {
    id: 'star_feint',
    name: 'Thiago Mendonça',
    number: '11',
    cost: 6.5,
    traitId: 'feint',
    tier: 'ESTRELLA',
    bonusFeint: 0.18,
    desc: 'Paradinha eléctrica que descoloca a porteros élite'
  },
  {
    id: 'star_clutch',
    name: 'Soren Lindqvist',
    number: '8',
    cost: 7.5,
    traitId: 'clutch',
    tier: 'ESTRELLA',
    bonusClutch: 0.048,
    desc: 'Hielo puro: zona verde ampliada en muerte súbita'
  }
];

export const KEEPER_SPECIALISTS_MARKET = [
  {
    id: 'gk_wall',
    name: 'Jan Oblakovic',
    icon: '🧤',
    cost: 8.5,
    ratingBonus: 2,
    reachBonus: 0.14,
    desc: 'Portero parapenaltis élite (+2★ club y +14% alcance de guantes)'
  },
  {
    id: 'gk_mind',
    name: 'Emiliano "El Loco" Paz',
    icon: '🔥',
    cost: 11.0,
    ratingBonus: 3,
    reachBonus: 0.20,
    desc: 'Especialista mundial en tandas (+3★ club, +20% alcance y lectura superior)'
  }
];

const FIRST_NAMES = ['Lucas', 'Mateo', 'Hugo', 'Leo', 'Marco', 'Dani', 'Nico', 'Bruno', 'Enzo', 'Alex', 'Samu', 'Gabi', 'Kilian', 'Jude', 'Luka', 'Florian', 'Rafael', 'Noah'];
const LAST_NAMES = ['Vega', 'Silva', 'Méndez', 'Costa', 'Rossi', 'Keller', 'Moreau', 'Santos', 'Navarro', 'Bauer', 'Conti', 'Reyes', 'Serrano', 'Ferreira', 'Molina', 'Vidal', 'Pardo', 'Alonso'];
const SHIRT_NUMBERS = ['9', '10', '7', '11', '8'];

function hashString(str = 's11') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Genera 5 especialistas consistentes por club (ordenables y ampliables con fichajes/estadísticas en Carrera)
 */
export function getClubSpecialists(teamId = 'rma', customOrder = null, careerExtras = null) {
  const seed = hashString(teamId);
  const signedMap = careerExtras?.signedSpecialists || {};
  const statsMap = careerExtras?.specialistStats || {};

  const baseList = SPECIALIST_TRAITS.map((trait, i) => {
    const signed = signedMap[i];
    const fn = FIRST_NAMES[(seed + i * 7) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(seed + i * 11 + 3) % LAST_NAMES.length];
    const activeTrait = signed
      ? (SPECIALIST_TRAITS.find(t => t.id === signed.traitId) || trait)
      : trait;
    const st = statsMap[i] || { goals: 0, shots: 0, streak: 0 };
    const form = st.streak >= 2
      ? { id: 'hot', icon: '🔥', label: 'En racha' }
      : st.streak <= -2
        ? { id: 'cold', icon: '🧊', label: 'Frío' }
        : { id: 'steady', icon: '⚖️', label: 'Estable' };

    return {
      slot: i,
      number: signed ? signed.number : SHIRT_NUMBERS[i],
      name: signed ? signed.name : `${fn} ${ln}`,
      isStar: Boolean(signed),
      starData: signed || null,
      trait: activeTrait,
      stats: st,
      form
    };
  });

  if (Array.isArray(customOrder) && customOrder.length === 5) {
    return customOrder.map(idx => baseList[idx] || baseList[0]);
  }
  return baseList;
}

export function ensureSpecialistCareerState(career) {
  if (!career) return;
  if (!Array.isArray(career.specialistOrder) || career.specialistOrder.length !== 5) {
    career.specialistOrder = [0, 1, 2, 3, 4];
  }
  if (!career.specialistStats || typeof career.specialistStats !== 'object') {
    career.specialistStats = {};
  }
  if (!career.signedSpecialists || typeof career.signedSpecialists !== 'object') {
    career.signedSpecialists = {};
  }
  if (career.signedKeeper === undefined) {
    career.signedKeeper = null;
  }
}

export function recordSpecialistKickResult(career, slotIdx, scored) {
  if (!career || typeof slotIdx !== 'number') return;
  ensureSpecialistCareerState(career);
  const cur = career.specialistStats[slotIdx] || { goals: 0, shots: 0, streak: 0 };
  cur.shots = (cur.shots || 0) + 1;
  if (scored) {
    cur.goals = (cur.goals || 0) + 1;
    cur.streak = cur.streak >= 0 ? cur.streak + 1 : 1;
  } else {
    cur.streak = cur.streak <= 0 ? cur.streak - 1 : -1;
  }
  career.specialistStats[slotIdx] = cur;
}

export function signMarketSpecialist(career, marketId, targetSlot = 0) {
  if (!career) return { ok: false, reason: 'Sin carrera activa' };
  ensureSpecialistCareerState(career);
  const def = STAR_SPECIALISTS_MARKET.find(m => m.id === marketId);
  if (!def) return { ok: false, reason: 'Especialista no encontrado' };
  if ((career.clubBudget || 0) < def.cost) {
    return { ok: false, reason: `Necesitas ${def.cost.toFixed(1)} M€` };
  }
  const alreadySigned = Object.values(career.signedSpecialists).some(s => s && s.id === def.id);
  if (alreadySigned) return { ok: false, reason: 'Ya forma parte de tu plantilla' };

  career.clubBudget = Number((career.clubBudget - def.cost).toFixed(1));
  career.signedSpecialists[targetSlot] = { ...def };
  career.specialistStats[targetSlot] = { goals: 0, shots: 0, streak: 1 };
  return { ok: true, def, slot: targetSlot };
}

export function signMarketKeeper(career, gkId) {
  if (!career) return { ok: false, reason: 'Sin carrera activa' };
  ensureSpecialistCareerState(career);
  const def = KEEPER_SPECIALISTS_MARKET.find(k => k.id === gkId);
  if (!def) return { ok: false, reason: 'Portero no encontrado' };
  if (career.signedKeeper?.id === def.id) return { ok: false, reason: 'Ya es tu portero titular' };
  if ((career.clubBudget || 0) < def.cost) {
    return { ok: false, reason: `Necesitas ${def.cost.toFixed(1)} M€` };
  }
  career.clubBudget = Number((career.clubBudget - def.cost).toFixed(1));
  career.signedKeeper = { ...def };
  return { ok: true, def };
}

/* ==================== 2. COSMÉTICOS DESBLOQUEABLES (BALONES Y GUANTES) ==================== */

export const BALL_SKINS = [
  { id: 'official', name: 'Oficial STRIKE11', icon: '⚽', unlockDesc: 'Disponible desde el inicio', isUnlocked: () => true },
  { id: 'retro70', name: 'Retro Clásico 1970', icon: '🏟️', unlockDesc: 'Gana tu primera tanda', isUnlocked: ach => Boolean(ach.first_win) },
  { id: 'neon', name: 'Neón Nocturno', icon: '⚡', unlockDesc: 'Marca un gol a la escuadra o Panenka', isUnlocked: ach => Boolean(ach.top_corner_sniper || ach.panenka_master) },
  { id: 'ember', name: 'Carbono y Fuego', icon: '🔥', unlockDesc: 'Gana un derbi o racha 3+ en Supervivencia', isUnlocked: (ach, best) => Boolean(ach.derby_hero) || best >= 3 },
  { id: 'gold', name: 'Balón de Oro', icon: '🏆', unlockDesc: 'Gana Copa Nacional, Europa o Leyenda', isUnlocked: ach => Boolean(ach.cup_champion || ach.euro_champion || ach.legend_win) }
];

export const GLOVE_SKINS = [
  { id: 'pro_blue', name: 'Pro Celeste', icon: '🧤', primary: '#ffffff', accent: '#0ea5e9', palm: '#38bdf8', unlockDesc: 'Disponible desde el inicio', isUnlocked: () => true },
  { id: 'fire_gloves', name: 'Guantes Fuego', icon: '🔥', primary: '#18181b', accent: '#ff4d1c', palm: '#f97316', unlockDesc: 'Gana tu primera tanda', isUnlocked: ach => Boolean(ach.first_win) },
  { id: 'neon_gloves', name: 'Neón Eléctrico', icon: '⚡', primary: '#0f172a', accent: '#22c55e', palm: '#4ade80', unlockDesc: 'Haz 3 paradas en una tanda o Supervivencia 5+', isUnlocked: (ach, best) => Boolean(ach.wall_keeper || ach.survival_5) || best >= 5 },
  { id: 'gold_gloves', name: 'Guante de Oro', icon: '👑', primary: '#fef08a', accent: '#f59e0b', palm: '#eab308', unlockDesc: 'Gana un título de Copa o Europa', isUnlocked: ach => Boolean(ach.cup_champion || ach.euro_champion) }
];

export function getEquippedCosmetics() {
  try {
    const raw = localStorage.getItem(COSMETICS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      ball: BALL_SKINS.some(b => b.id === parsed.ball) ? parsed.ball : 'official',
      gloves: GLOVE_SKINS.some(g => g.id === parsed.gloves) ? parsed.gloves : 'pro_blue'
    };
  } catch (_) {
    return { ball: 'official', gloves: 'pro_blue' };
  }
}

export function setEquippedCosmetic(kind, id) {
  const cur = getEquippedCosmetics();
  cur[kind] = id;
  try { localStorage.setItem(COSMETICS_KEY, JSON.stringify(cur)); } catch (_) {}
  return cur;
}

export function isCosmeticUnlocked(skin) {
  const ach = getUnlockedAchievements();
  const best = getSurvivalBest();
  return skin.isUnlocked(ach, best);
}

/* ==================== 3. ESCENARIOS HISTÓRICOS ("MOMENTOS DE LEYENDA") ==================== */

export const LEGEND_SCENARIOS = [
  {
    id: 'ucl_comeback',
    icon: '⭐',
    title: 'Milagro en la Final UCL',
    subtitle: 'Vas 1-3 abajo tras 3 tiros. ¡Remonta hasta la muerte súbita!',
    badge: 'ÉPICO · PRO',
    homeId: 'rma',
    awayId: 'mci',
    userSide: 'home',
    competitionTheme: 'ucl',
    difficulty: 'pro',
    atmosphere: 'ucl_starlight',
    windSpeed: 10,
    initialState: {
      homeKicks: [true, false, false],
      awayKicks: [true, true, true],
      turnIndex: 6
    }
  },
  {
    id: 'northern_storm',
    icon: '❄️',
    title: 'Tormenta en el Norte',
    subtitle: 'Muerte súbita 4-4 bajo nieve intensa y viento lateral de 22 km/h.',
    badge: 'CLIMA EXTREMO · PRO',
    homeId: 'bay',
    awayId: 'bvb',
    userSide: 'home',
    competitionTheme: 'bundesliga',
    difficulty: 'pro',
    atmosphere: 'snow',
    windSpeed: 22,
    initialState: {
      homeKicks: [true, true, false, true, true],
      awayKicks: [true, false, true, true, true],
      turnIndex: 10
    }
  },
  {
    id: 'clasico_panenka',
    icon: '🎩',
    title: 'Solo Panenkas en El Clásico',
    subtitle: 'Vence a tu eterno rival marcando únicamente a lo Panenka.',
    badge: 'RETO TÉCNICO · PRO',
    homeId: 'bar',
    awayId: 'rma',
    userSide: 'home',
    competitionTheme: 'laliga',
    difficulty: 'pro',
    atmosphere: 'night',
    windSpeed: 0,
    ruleFlags: { panenkaOnly: true },
    initialState: {
      homeKicks: [true, true],
      awayKicks: [true, true],
      turnIndex: 4
    }
  },
  {
    id: 'promotion_last_kick',
    icon: '🔥',
    title: 'El Penalti del Ascenso',
    subtitle: 'Final Playoff 2ª División: 3-4 abajo en el 5º turno. ¡Marca y para!',
    badge: 'TENSIÓN · PRO',
    homeId: 'ovi',
    awayId: 'spo2',
    userSide: 'home',
    competitionTheme: 'laliga2',
    difficulty: 'pro',
    atmosphere: 'drizzle',
    windSpeed: -14,
    initialState: {
      homeKicks: [true, false, true, true],
      awayKicks: [true, true, true, true],
      turnIndex: 8
    }
  },
  {
    id: 'giant_killer_cup',
    icon: '⚔️',
    title: 'Matagigantes de Copa',
    subtitle: 'Lleva al modesto Ceuta (★70) a tumbar al Liverpool (★90) desde el 0-0.',
    badge: 'LEYENDA · +20★',
    homeId: 'ceu',
    awayId: 'liv',
    userSide: 'home',
    competitionTheme: 'uel',
    difficulty: 'legend',
    atmosphere: 'drizzle',
    windSpeed: 16,
    initialState: null
  },
  {
    id: 'san_siro_wall',
    icon: '🧤',
    title: 'Noche de Porteros en San Siro',
    subtitle: 'Derby della Madonnina 4-4 en muerte súbita. Dificultad Leyenda.',
    badge: 'DERBI · LEYENDA',
    homeId: 'int',
    awayId: 'mil',
    userSide: 'home',
    competitionTheme: 'seriea',
    difficulty: 'legend',
    atmosphere: 'night',
    windSpeed: -12,
    initialState: {
      homeKicks: [true, true, true, false, true],
      awayKicks: [true, false, true, true, true],
      turnIndex: 10
    }
  }
];

export function getCompletedLegends() {
  try {
    const raw = localStorage.getItem(LEGENDS_DONE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

export function markLegendCompleted(id) {
  const map = getCompletedLegends();
  map[id] = new Date().toISOString();
  try { localStorage.setItem(LEGENDS_DONE_KEY, JSON.stringify(map)); } catch (_) {}
  return map;
}

/* ==================== 4. RETO DIARIO (DETERMINISTA POR FECHA) ==================== */

export function getTodayDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getDailyChallenge(dateKey = getTodayDateKey()) {
  const seed = hashString(`daily_${dateKey}`);
  const elites = ALL_CLUBS.filter(c => c.rating >= 82);
  const challengers = ALL_CLUBS.filter(c => c.rating >= 74 && c.rating <= 85);
  const userClub = challengers[seed % challengers.length] || TEAM_MAP.bet;
  let rivalClub = elites[(seed * 3 + 7) % elites.length] || TEAM_MAP.rma;
  if (rivalClub.id === userClub.id) rivalClub = elites[(seed * 3 + 8) % elites.length];

  const atmospheres = ['night', 'drizzle', 'ucl_starlight', 'snow', 'twilight'];
  const atmo = atmospheres[seed % atmospheres.length];
  const windDir = (seed % 2 === 0 ? 1 : -1);
  const windSpeed = (seed % 3 === 0) ? 0 : windDir * (10 + (seed % 12));
  const comps = ['ucl', 'uel', 'laliga', 'premier', 'seriea'];
  const compTheme = comps[(seed >> 2) % comps.length];
  const difficulty = seed % 3 === 0 ? 'legend' : 'pro';

  return {
    dateKey,
    userTeam: userClub,
    rivalTeam: rivalClub,
    atmosphere: atmo,
    windSpeed,
    competitionTheme: compTheme,
    difficulty,
    label: `Reto Diario · ${dateKey}`
  };
}

export function getDailyChallengeRecord() {
  try {
    const raw = localStorage.getItem(DAILY_DONE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

export function saveDailyChallengeResult(dateKey, { won, scoreStr, points }) {
  const rec = getDailyChallengeRecord();
  const prev = rec[dateKey];
  if (!prev || points > (prev.points || 0)) {
    rec[dateKey] = { won, scoreStr, points, playedAt: new Date().toISOString() };
    try { localStorage.setItem(DAILY_DONE_KEY, JSON.stringify(rec)); } catch (_) {}
  }
  return rec[dateKey];
}

/* ==================== 5. RANKING LOCAL DE SUPERVIVENCIA (RESPALDO + MERGE CON NUBE) ==================== */

const SEED_LEADERBOARD = [
  { name: 'Míster Panenka', teamId: 'rma', streak: 12, seed: true },
  { name: 'El Muro San Siro', teamId: 'int', streak: 9, seed: true },
  { name: 'Furia Roja 11', teamId: 'ath', streak: 7, seed: true },
  { name: 'Anfield Kop', teamId: 'liv', streak: 6, seed: true },
  { name: 'Nordic Ice', teamId: 'bay', streak: 5, seed: true },
  { name: 'Héroe de 2ª', teamId: 'ovi', streak: 4, seed: true }
];

export function recordLocalSurvivalEntry(name, teamId, streak) {
  if (!streak || streak <= 0) return;
  try {
    const raw = localStorage.getItem(LOCAL_RANK_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const entry = {
      name: (name || 'Tú').slice(0, 22),
      teamId,
      streak,
      isYou: true,
      at: new Date().toISOString()
    };
    const filtered = list.filter(x => !(x.name === entry.name && x.teamId === entry.teamId && x.streak <= entry.streak));
    filtered.push(entry);
    filtered.sort((a, b) => b.streak - a.streak);
    localStorage.setItem(LOCAL_RANK_KEY, JSON.stringify(filtered.slice(0, 15)));
  } catch (_) {}
}

export function getMergedLeaderboard(cloudRows = []) {
  let local = [];
  try {
    const raw = localStorage.getItem(LOCAL_RANK_KEY);
    if (raw) local = JSON.parse(raw);
  } catch (_) {}

  const combined = [...(Array.isArray(cloudRows) ? cloudRows : []), ...local, ...SEED_LEADERBOARD];
  const seen = new Set();
  const deduped = [];
  combined
    .sort((a, b) => (b.streak || 0) - (a.streak || 0))
    .forEach(item => {
      const k = `${(item.name || '').toLowerCase()}_${item.teamId}_${item.streak}`;
      if (!seen.has(k)) {
        seen.add(k);
        deduped.push(item);
      }
    });
  return deduped.slice(0, 10);
}
