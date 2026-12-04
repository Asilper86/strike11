import { TEAM_MAP, ALL_LEAGUE_ORDER } from '../data/index.js';
import { cloudService } from './CloudService.js';

const AUTO_KEY = 'strike11_career_auto_v6';
const SLOT_PREFIX = 'strike11_career_slot_v6_';
const EURO_CUP_KEY = 'strike11_euro_cup_v1';
const LEGACY_AUTO_KEYS = ['once_metros_career_auto_v5', 'pf_pro_career_auto_v4'];
const LEGACY_SLOT_PREFIXES = ['once_metros_career_slot_v5_', 'pf_pro_career_slot_v4_'];
const OWNER_UID_KEY = 'strike11_local_owner_uid_v1';

export function validateCareer(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!obj.userTeamId || !TEAM_MAP[obj.userTeamId]) return false;
  if (!obj.userLeague || !ALL_LEAGUE_ORDER.includes(obj.userLeague)) return false;
  if (!obj.rosters || !obj.schedules || !obj.europe) return false;
  return ALL_LEAGUE_ORDER.every(lg => Array.isArray(obj.rosters[lg]) && Array.isArray(obj.schedules[lg]));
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
    return validateCareer(parsed) ? parsed : null;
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
    return parsed && validateCareer(parsed.career) ? parsed : null;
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
  const cloudAutoValid = validateCareer(cloudAutoCareer);

  if (cloudAutoValid && !localAuto) {
    cloudAutoCareer.updatedAt = cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at || new Date().toISOString();
    setLocalAutoRaw(cloudAutoCareer);
    updatedAuto = true;
  } else if (cloudAutoValid && localAuto) {
    const cTime = getTimeMs(cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at || cloudAutoCareer.updatedAt);
    const lTime = getTimeMs(localAuto.updatedAt);
    if (cTime > lTime) {
      cloudAutoCareer.updatedAt = cloudAutoEntry.payload?.savedAt || cloudAutoEntry.updated_at;
      setLocalAutoRaw(cloudAutoCareer);
      updatedAuto = true;
    } else if (lTime > cTime) {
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
    const cloudValid = Boolean(cloudPayload && validateCareer(cloudPayload.career));

    if (cloudValid && !localSlot) {
      setLocalSlotRaw(i, {
        savedAt: cloudPayload.savedAt || cloudEntry.updated_at || new Date().toISOString(),
        career: cloudPayload.career
      });
    } else if (cloudValid && localSlot) {
      const cTime = getTimeMs(cloudPayload.savedAt || cloudEntry.updated_at);
      const lTime = getTimeMs(localSlot.savedAt);
      if (cTime > lTime) {
        setLocalSlotRaw(i, { savedAt: cloudPayload.savedAt || cloudEntry.updated_at, career: cloudPayload.career });
      } else if (lTime > cTime) {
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
