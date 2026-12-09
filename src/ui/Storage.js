import { TEAM_MAP, ALL_LEAGUE_ORDER } from '../data/index.js';
import { cloudService } from './CloudService.js';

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
    if (repaired) setLocalAutoRaw(parsed);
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
    if (repaired) setLocalSlotRaw(slotNum, parsed);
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

  return {
    synced: true,
    updatedAuto,
    uploadedLocal,
    autoCareer: loadAutoCareer()
  };
}
