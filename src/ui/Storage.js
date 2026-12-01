import { TEAM_MAP, ALL_LEAGUE_ORDER } from '../data/index.js';

const AUTO_KEY = 'strike11_career_auto_v6';
const SLOT_PREFIX = 'strike11_career_slot_v6_';
const LEGACY_AUTO_KEYS = ['once_metros_career_auto_v5', 'pf_pro_career_auto_v4'];
const LEGACY_SLOT_PREFIXES = ['once_metros_career_slot_v5_', 'pf_pro_career_slot_v4_'];

export function validateCareer(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!obj.userTeamId || !TEAM_MAP[obj.userTeamId]) return false;
  if (!obj.userLeague || !ALL_LEAGUE_ORDER.includes(obj.userLeague)) return false;
  if (!obj.rosters || !obj.schedules || !obj.europe) return false;
  return ALL_LEAGUE_ORDER.every(lg => Array.isArray(obj.rosters[lg]) && Array.isArray(obj.schedules[lg]));
}

export function autoSaveCareer(career) {
  if (!career) return;
  try {
    localStorage.setItem(AUTO_KEY, JSON.stringify(career));
  } catch (_) {}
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

export function writeSlot(slotNum, career) {
  if (!career) return false;
  try {
    const payload = { savedAt: new Date().toISOString(), career };
    localStorage.setItem(SLOT_PREFIX + slotNum, JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

export function deleteSlot(slotNum) {
  try {
    localStorage.removeItem(SLOT_PREFIX + slotNum);
    LEGACY_SLOT_PREFIXES.forEach(p => localStorage.removeItem(p + slotNum));
  } catch (_) {}
}
