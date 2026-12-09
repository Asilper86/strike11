import { TEAM_MAP, ALL_LEAGUE_ORDER } from '../data/index.js';
import { cloudService } from './CloudService.js';
import { getUnlockedAchievements, getSurvivalBest, updateSurvivalBest } from '../career/ClubProgression.js';
import { getEquippedCosmetics, getCompletedLegends, getDailyChallengeRecord } from '../data/extras.js';
import { getUserSettings, saveUserSettings, getShotHeatmap, saveShotHeatmap } from '../engine/UserProfileStore.js';
import { loadIntlCup, saveIntlCup } from '../career/InternationalEngine.js';

const AUTO_KEY = 'strike11_career_auto_v6';
const SLOT_PREFIX = 'strike11_career_slot_v6_';
const EURO_CUP_KEY = 'strike11_euro_cup_v1';
const LEGACY_AUTO_KEYS = ['once_metros_career_auto_v5', 'pf_pro_career_auto_v4'];
const LEGACY_SLOT_PREFIXES = ['once_metros_career_slot_v5_', 'pf_pro_career_slot_v4_'];
const OWNER_UID_KEY = 'strike11_local_owner_uid_v1';

const EN_LEAGUES = new Set(['premier', 'championship']);

function replaceBolInMatch(m) {
  if (!m || typeof m !== 'object') return false;
  let changed = false;
  if (m.home === 'bol') { m.home = 'bol2'; changed = true; }
  if (m.away === 'bol') { m.away = 'bol2'; changed = true; }
  if (m.winner === 'bol') { m.winner = 'bol2'; changed = true; }
  return changed;
}

function replaceBolInArray(arr) {
  if (!Array.isArray(arr)) return false;
  let changed = false;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === 'bol') {
      arr[i] = 'bol2';
      changed = true;
    }
  }
  return changed;
}

/**
 * Repara partidas guardadas previas a la corrección de colisión de ID ('bol'):
 * Bolton Wanderers (Inglaterra) compartía ID 'bol' con Bologna (Italia),
 * provocando que Bologna apareciera en Championship o ascendido a Premier League.
 */
export function repairCareerData(career) {
  if (!career || typeof career !== 'object') return false;
  let changed = false;

  const isEnUser = EN_LEAGUES.has(career.userLeague);
  if (isEnUser && career.userTeamId === 'bol') {
    career.userTeamId = 'bol2';
    changed = true;
  }

  for (const lg of EN_LEAGUES) {
    if (career.rosters && Array.isArray(career.rosters[lg])) {
      if (replaceBolInArray(career.rosters[lg])) changed = true;
    }
    if (career.schedules && Array.isArray(career.schedules[lg])) {
      career.schedules[lg].forEach(round => {
        if (Array.isArray(round)) {
          round.forEach(m => { if (replaceBolInMatch(m)) changed = true; });
        }
      });
    }
  }

  const enPo = career.playoffs?.en;
  if (enPo) {
    if (replaceBolInArray(enPo.directPromo)) changed = true;
    if (replaceBolInArray(enPo.seeds)) changed = true;
    if (Array.isArray(enPo.semis)) enPo.semis.forEach(m => { if (replaceBolInMatch(m)) changed = true; });
    if (replaceBolInMatch(enPo.final)) changed = true;
    if (enPo.winner === 'bol') { enPo.winner = 'bol2'; changed = true; }
  }

  if (career.nationalCup && career.nationalCup.countryId === 'en') {
    if (replaceBolInArray(career.nationalCup.teams)) changed = true;
    if (career.nationalCup.champion === 'bol') { career.nationalCup.champion = 'bol2'; changed = true; }
    if (Array.isArray(career.nationalCup.rounds)) {
      career.nationalCup.rounds.forEach(r => {
        if (Array.isArray(r)) r.forEach(m => { if (replaceBolInMatch(m)) changed = true; });
      });
    }
  }

  if (career.seasonSummary) {
    const sum = career.seasonSummary;
    if (EN_LEAGUES.has(sum.userLeague) && sum.userTeamId === 'bol') { sum.userTeamId = 'bol2'; changed = true; }
    for (const lg of EN_LEAGUES) {
      if (sum.nextRosters && replaceBolInArray(sum.nextRosters[lg])) changed = true;
      if (sum.leagueChampions && sum.leagueChampions[lg] === 'bol') { sum.leagueChampions[lg] = 'bol2'; changed = true; }
    }
    if (sum.countryMovements?.en) {
      if (replaceBolInArray(sum.countryMovements.en.promoted)) changed = true;
      if (replaceBolInArray(sum.countryMovements.en.relegated)) changed = true;
    }
    if (Array.isArray(sum.managerOffers)) {
      sum.managerOffers.forEach(o => {
        if (o && EN_LEAGUES.has(o.leagueId) && o.clubId === 'bol') { o.clubId = 'bol2'; changed = true; }
      });
    }
    if (isEnUser) {
      if (sum.countryTier1Champ === 'bol') { sum.countryTier1Champ = 'bol2'; changed = true; }
      if (sum.countryTier1Runner === 'bol') { sum.countryTier1Runner = 'bol2'; changed = true; }
      if (sum.cupChampion === 'bol') { sum.cupChampion = 'bol2'; changed = true; }
    }
  }

  if (isEnUser && Array.isArray(career.supercups)) {
    career.supercups.forEach(sc => {
      if (sc && String(sc.id || '').startsWith('supercup_nat_') && replaceBolInMatch(sc)) changed = true;
    });
  }

  if (Array.isArray(career.history)) {
    career.history.forEach(rec => {
      if (!rec) return;
      if (EN_LEAGUES.has(rec.userLeague) && rec.userTeamId === 'bol') { rec.userTeamId = 'bol2'; changed = true; }
      if (rec.leagueChampions?.premier === 'bol') { rec.leagueChampions.premier = 'bol2'; changed = true; }
      if (rec.leagueChampions?.championship === 'bol') { rec.leagueChampions.championship = 'bol2'; changed = true; }
    });
  }

  // Reparación automática de partidas afectadas por el antiguo bucle de fin de partido en ceremonias
  // (que inflaba el presupuesto a miles de M€ y duplicaba estadísticas de mánager / H2H / especialistas)
  const seasonsDone = Array.isArray(career.history) ? career.history.length : 0;
  const totalSeasons = Math.max(1, seasonsDone + 1);

  if (typeof career.clubBudget === 'number' && (!Number.isFinite(career.clubBudget) || career.clubBudget > 220)) {
    const baseCash = Math.min(36, 12 + seasonsDone * 2.5);
    const cupBonus = career.nationalCup?.champion === career.userTeamId ? 8.5 : 0;
    const euroBonus = (career.europe && Object.values(career.europe).some(t => t?.champion === career.userTeamId)) ? 12.0 : 0;
    career.clubBudget = Number((baseCash + cupBonus + euroBonus).toFixed(1));
    changed = true;
  }

  const maxRealisticMatches = totalSeasons * 44;
  if (career.managerStats && typeof career.managerStats === 'object') {
    const ms = career.managerStats;
    if ((ms.played || 0) > maxRealisticMatches || (ms.wins || 0) > maxRealisticMatches) {
      const curRounds = career.roundsPlayed?.[career.userLeague] || 0;
      const estPlayed = Math.max(1, seasonsDone * 26 + curRounds + (career.cupStagesTriggered || 0) + (career.euroStagesTriggered || 0));
      const winRatio = ms.played > 0 ? Math.min(0.88, Math.max(0.45, (ms.wins || 0) / ms.played)) : 0.72;
      ms.played = estPlayed;
      ms.wins = Math.round(estPlayed * winRatio);
      ms.goals = Math.round(estPlayed * 4.1);
      ms.saves = Math.round(estPlayed * 1.45);
      changed = true;
    }
  }

  if (career.h2h && typeof career.h2h === 'object') {
    const maxVsOne = totalSeasons * 10;
    for (const entry of Object.values(career.h2h)) {
      if (!entry || typeof entry !== 'object') continue;
      const tot = (entry.w || 0) + (entry.d || 0) + (entry.l || 0);
      if (tot > maxVsOne) {
        const cleanW = Math.min(entry.w || 0, Math.max(1, totalSeasons * 2));
        const cleanD = Math.min(entry.d || 0, totalSeasons);
        const cleanL = Math.min(entry.l || 0, totalSeasons * 2);
        const cleanTot = Math.max(1, cleanW + cleanD + cleanL);
        entry.w = cleanW;
        entry.d = cleanD;
        entry.l = cleanL;
        entry.gf = Math.min(entry.gf || cleanTot * 4, cleanTot * 5);
        entry.ga = Math.min(entry.ga || cleanTot * 3, cleanTot * 4);
        changed = true;
      }
    }
  }

  if (career.specialistStats && typeof career.specialistStats === 'object') {
    const maxKicks = totalSeasons * 45;
    for (const st of Object.values(career.specialistStats)) {
      if (!st || typeof st !== 'object') continue;
      if ((st.taken || 0) > maxKicks) {
        const rate = st.taken > 0 ? Math.min(0.95, Math.max(0.55, (st.goals || 0) / st.taken)) : 0.8;
        st.taken = Math.max(5, totalSeasons * 16);
        st.goals = Math.round(st.taken * rate);
        st.streak = Math.min(st.streak || 0, 10);
        changed = true;
      }
    }
  }

  if (career.records && typeof career.records === 'object') {
    const maxStreak = totalSeasons * 24;
    if ((career.records.longestWinStreak || 0) > maxStreak) {
      career.records.longestWinStreak = Math.min(18, totalSeasons * 6);
      changed = true;
    }
    if ((career.records.currentWinStreak || 0) > maxStreak) {
      career.records.currentWinStreak = Math.min(8, career.records.longestWinStreak || 6);
      changed = true;
    }
  }

  if (Array.isArray(career.seasonMissions)) {
    career.seasonMissions.forEach(m => {
      if (m && typeof m.target === 'number' && typeof m.progress === 'number' && m.progress > m.target * 4) {
        m.progress = m.target;
        changed = true;
      }
    });
  }

  return changed;
}

export function validateCareer(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!obj.userLeague || !ALL_LEAGUE_ORDER.includes(obj.userLeague)) return false;
  if (!obj.rosters || !obj.schedules || !obj.europe) return false;
  if (!ALL_LEAGUE_ORDER.every(lg => Array.isArray(obj.rosters[lg]) && Array.isArray(obj.schedules[lg]))) return false;
  repairCareerData(obj);
  if (!obj.userTeamId || !TEAM_MAP[obj.userTeamId]) return false;
  return true;
}

function getTimeMs(iso) {
  const t = iso ? Date.parse(iso) : 0;
  return Number.isFinite(t) ? t : 0;
}

function setLocalAutoRaw(career) {
  try {
    if (career) localStorage.setItem(AUTO_KEY, JSON.stringify(career));
    else {
      localStorage.removeItem(AUTO_KEY);
      LEGACY_AUTO_KEYS.forEach(k => localStorage.removeItem(k));
    }
  } catch (_) {}
}

function setLocalSlotRaw(slotNum, payload) {
  try {
    if (payload) localStorage.setItem(SLOT_PREFIX + slotNum, JSON.stringify(payload));
    else {
      localStorage.removeItem(SLOT_PREFIX + slotNum);
      LEGACY_SLOT_PREFIXES.forEach(p => localStorage.removeItem(p + slotNum));
    }
  } catch (_) {}
}

export function clearLocalSavesForAccountSwitch() {
  setLocalAutoRaw(null);
  for (let i = 1; i <= 3; i++) setLocalSlotRaw(i, null);
  try { localStorage.removeItem(OWNER_UID_KEY); } catch (_) {}
}

export function autoSaveCareer(career, { skipCloud = false } = {}) {
  if (!career) return;
  career.updatedAt = new Date().toISOString();
  setLocalAutoRaw(career);

  if (!skipCloud && cloudService.isLoggedIn()) {
    try { localStorage.setItem(OWNER_UID_KEY, cloudService.getUser().id); } catch (_) {}
    cloudService.upsertSave('auto', { savedAt: career.updatedAt, career }).catch(() => {});
  }
}

export function loadAutoCareer() {
  try {
    const raw =
      localStorage.getItem(AUTO_KEY) ||
      LEGACY_AUTO_KEYS.map(k => localStorage.getItem(k)).find(Boolean);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const repaired = repairCareerData(parsed);
    if (!validateCareer(parsed)) return null;
    if (repaired) {
      parsed.updatedAt = new Date().toISOString();
      setLocalAutoRaw(parsed);
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

export function readSlot(slotNum) {
  try {
    const raw =
      localStorage.getItem(SLOT_PREFIX + slotNum) ||
      LEGACY_SLOT_PREFIXES.map(p => localStorage.getItem(p + slotNum)).find(Boolean);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.career) return null;
    const repaired = repairCareerData(parsed.career);
    if (!validateCareer(parsed.career)) return null;
    if (repaired) {
      parsed.savedAt = new Date().toISOString();
      parsed.career.updatedAt = parsed.savedAt;
      setLocalSlotRaw(slotNum, parsed);
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

export function writeSlot(slotNum, career, { skipCloud = false } = {}) {
  if (!career) return false;
  try {
    const payload = { savedAt: new Date().toISOString(), career };
    setLocalSlotRaw(slotNum, payload);
    if (!skipCloud && cloudService.isLoggedIn()) {
      try { localStorage.setItem(OWNER_UID_KEY, cloudService.getUser().id); } catch (_) {}
      cloudService.upsertSave(`slot_${slotNum}`, payload).catch(() => {});
    }
    return true;
  } catch (_) {
    return false;
  }
}

export function deleteSlot(slotNum, { skipCloud = false } = {}) {
  setLocalSlotRaw(slotNum, null);
  if (!skipCloud && cloudService.isLoggedIn()) {
    cloudService.deleteSave(`slot_${slotNum}`).catch(() => {});
  }
}

export function saveEuroCup(cup) {
  try {
    if (cup) localStorage.setItem(EURO_CUP_KEY, JSON.stringify(cup));
    else localStorage.removeItem(EURO_CUP_KEY);
  } catch (_) {}
}

export function loadEuroCup() {
  try {
    const raw = localStorage.getItem(EURO_CUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.type !== 'european_cup' || !TEAM_MAP[parsed.userTeamId] || !parsed.tournament) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

/**
 * Sincroniza autoguardado y las 3 ranuras manuales entre este dispositivo y Supabase.
 * - Si cambias de cuenta en el mismo navegador, aísla las partidas para no mezclar usuarios.
 * - Si entras desde invitado, migra tu carrera local a la nube si aún no tenías una en tu cuenta.
 */
export async function syncCloudSaves() {
  if (!cloudService.isLoggedIn()) return { synced: false };
  const user = cloudService.getUser();
  const cloudMap = await cloudService.fetchAllSaves();
  if (!cloudMap) return { synced: false };

  let lastOwner = null;
  try { lastOwner = localStorage.getItem(OWNER_UID_KEY); } catch (_) {}
  const differentUser = Boolean(lastOwner && lastOwner !== user.id);

  if (differentUser) {
    clearLocalSavesForAccountSwitch();
  }
  try { localStorage.setItem(OWNER_UID_KEY, user.id); } catch (_) {}

  let updatedAuto = false;
  let uploadedLocal = false;

  // 1. Sincronizar autoguardado ('auto')
  const localAuto = differentUser ? null : loadAutoCareer();
  const cloudAutoEntry = cloudMap.auto;
  const cloudAutoCareer = cloudAutoEntry?.payload?.career || cloudAutoEntry?.payload || null;
  const cloudAutoRepaired = repairCareerData(cloudAutoCareer);
  const cloudAutoValid = validateCareer(cloudAutoCareer);

  if (cloudAutoValid && !localAuto) {
    cloudAutoCareer.updatedAt = cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at || new Date().toISOString();
    setLocalAutoRaw(cloudAutoCareer);
    if (cloudAutoRepaired) {
      await cloudService.upsertSave('auto', { savedAt: cloudAutoCareer.updatedAt, career: cloudAutoCareer });
    }
    updatedAuto = true;
  } else if (cloudAutoValid && localAuto) {
    const cTime = getTimeMs(cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at || cloudAutoCareer.updatedAt);
    const lTime = getTimeMs(localAuto.updatedAt);
    if (cTime > lTime) {
      cloudAutoCareer.updatedAt = cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at;
      setLocalAutoRaw(cloudAutoCareer);
      if (cloudAutoRepaired) {
        await cloudService.upsertSave('auto', { savedAt: cloudAutoCareer.updatedAt, career: cloudAutoCareer });
      }
      updatedAuto = true;
    } else if (lTime > cTime || cloudAutoRepaired) {
      await cloudService.upsertSave('auto', { savedAt: localAuto.updatedAt || new Date().toISOString(), career: localAuto });
      uploadedLocal = true;
    }
  } else if (!cloudAutoValid && localAuto) {
    localAuto.updatedAt = localAuto.updatedAt || new Date().toISOString();
    setLocalAutoRaw(localAuto);
    await cloudService.upsertSave('auto', { savedAt: localAuto.updatedAt, career: localAuto });
    uploadedLocal = true;
  }

  // 2. Sincronizar las 3 ranuras manuales ('slot_1', 'slot_2', 'slot_3')
  for (let i = 1; i <= 3; i++) {
    const key = `slot_${i}`;
    const localSlot = differentUser ? null : readSlot(i);
    const cloudEntry = cloudMap[key];
    const cloudPayload = cloudEntry?.payload;
    const cloudSlotRepaired = Boolean(cloudPayload?.career && repairCareerData(cloudPayload.career));
    const cloudValid = Boolean(cloudPayload && validateCareer(cloudPayload.career));

    if (cloudValid && !localSlot) {
      const savedObj = {
        savedAt: cloudPayload.savedAt || cloudEntry.updated_at || new Date().toISOString(),
        career: cloudPayload.career
      };
      setLocalSlotRaw(i, savedObj);
      if (cloudSlotRepaired) {
        await cloudService.upsertSave(key, savedObj);
      }
    } else if (cloudValid && localSlot) {
      const cTime = getTimeMs(cloudPayload.savedAt || cloudEntry.updated_at);
      const lTime = getTimeMs(localSlot.savedAt);
      if (cTime > lTime) {
        const savedObj = { savedAt: cloudPayload.savedAt || cloudEntry.updated_at, career: cloudPayload.career };
        setLocalSlotRaw(i, savedObj);
        if (cloudSlotRepaired) {
          await cloudService.upsertSave(key, savedObj);
        }
      } else if (lTime > cTime || cloudSlotRepaired) {
        await cloudService.upsertSave(key, localSlot);
        uploadedLocal = true;
      }
    } else if (!cloudValid && localSlot) {
      await cloudService.upsertSave(key, localSlot);
      uploadedLocal = true;
    }
  }

  // 3. Sincronizar Perfil Global ('profile'): logros, cosméticos, leyendas, reto diario, supervivencia, mapa de calor, ajustes y mundial
  const profileMerged = await syncCloudProfile(cloudMap, differentUser);

  return {
    synced: true,
    updatedAuto,
    uploadedLocal: uploadedLocal || profileMerged.uploaded,
    autoCareer: loadAutoCareer()
  };
}

function mergeZoneCounts(a = {}, b = {}) {
  const keys = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
  const out = {};
  keys.forEach(k => { out[k] = Math.max(Number(a[k] || 0), Number(b[k] || 0)); });
  return out;
}

export function collectLocalProfileSnapshot() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    achievements: getUnlockedAchievements(),
    cosmetics: getEquippedCosmetics(),
    survivalBest: getSurvivalBest(),
    legendsDone: getCompletedLegends(),
    dailyDone: getDailyChallengeRecord(),
    heatmap: getShotHeatmap(),
    settings: getUserSettings(),
    intlCup: loadIntlCup()
  };
}

export function pushProfileToCloud() {
  if (!cloudService.isLoggedIn()) return;
  const snap = collectLocalProfileSnapshot();
  cloudService.upsertSave('profile', snap).catch(() => {});
}

async function syncCloudProfile(cloudMap, differentUser = false) {
  const cloudEntry = cloudMap?.profile;
  const cp = cloudEntry?.payload || null;
  const lp = differentUser ? null : collectLocalProfileSnapshot();

  if (!cp && !lp) return { uploaded: false };

  const mergedAch = { ...(lp?.achievements || {}), ...(cp?.achievements || {}) };
  const mergedLegends = { ...(lp?.legendsDone || {}), ...(cp?.legendsDone || {}) };
  const mergedDaily = { ...(lp?.dailyDone || {}) };
  Object.entries(cp?.dailyDone || {}).forEach(([k, v]) => {
    if (!mergedDaily[k] || (v?.points || 0) > (mergedDaily[k]?.points || 0)) {
      mergedDaily[k] = v;
    }
  });
  const mergedBest = Math.max(Number(lp?.survivalBest || 0), Number(cp?.survivalBest || 0));
  const mergedHeatmap = {
    shots: mergeZoneCounts(lp?.heatmap?.shots, cp?.heatmap?.shots),
    goals: mergeZoneCounts(lp?.heatmap?.goals, cp?.heatmap?.goals),
    dives: mergeZoneCounts(lp?.heatmap?.dives, cp?.heatmap?.dives),
    saves: mergeZoneCounts(lp?.heatmap?.saves, cp?.heatmap?.saves)
  };

  const cTime = getTimeMs(cp?.updatedAt || cloudEntry?.updated_at);
  const lTime = getTimeMs(lp?.updatedAt);
  const preferCloud = Boolean(cp && (!lp || cTime >= lTime));

  const mergedCosmetics = preferCloud ? (cp.cosmetics || lp?.cosmetics) : (lp?.cosmetics || cp?.cosmetics);
  const mergedSettings = preferCloud ? (cp.settings || lp?.settings) : (lp?.settings || cp?.settings);

  const cIntlTime = getTimeMs(cp?.intlCup?.updatedAt);
  const lIntlTime = getTimeMs(lp?.intlCup?.updatedAt);
  const mergedIntl = cIntlTime > lIntlTime ? cp.intlCup : (lp?.intlCup || cp?.intlCup || null);

  // Persistir perfil fusionado en local
  try { localStorage.setItem('strike11_achievements_v1', JSON.stringify(mergedAch)); } catch (_) {}
  try { localStorage.setItem('strike11_legends_done_v1', JSON.stringify(mergedLegends)); } catch (_) {}
  try { localStorage.setItem('strike11_daily_done_v1', JSON.stringify(mergedDaily)); } catch (_) {}
  if (mergedCosmetics) {
    try { localStorage.setItem('strike11_cosmetics_v1', JSON.stringify(mergedCosmetics)); } catch (_) {}
  }
  updateSurvivalBest(mergedBest);
  saveShotHeatmap(mergedHeatmap);
  if (mergedSettings) saveUserSettings(mergedSettings);
  if (mergedIntl) saveIntlCup(mergedIntl);

  const mergedSnapshot = {
    version: 1,
    updatedAt: new Date().toISOString(),
    achievements: mergedAch,
    cosmetics: mergedCosmetics || getEquippedCosmetics(),
    survivalBest: mergedBest,
    legendsDone: mergedLegends,
    dailyDone: mergedDaily,
    heatmap: mergedHeatmap,
    settings: mergedSettings || getUserSettings(),
    intlCup: mergedIntl
  };

  const needsUpload = !cp || Object.keys(mergedAch).length > Object.keys(cp.achievements || {}).length
    || Object.keys(mergedLegends).length > Object.keys(cp.legendsDone || {}).length
    || mergedBest > Number(cp.survivalBest || 0)
    || lTime > cTime;

  if (needsUpload) {
    await cloudService.upsertSave('profile', mergedSnapshot);
    return { uploaded: true };
  }
  return { uploaded: false };
}
