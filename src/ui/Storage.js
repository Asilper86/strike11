import { TEAM_MAP, ALL_LEAGUE_ORDER } from '../data/index.js';

const AUTO_KEY = 'once_metros_career_auto_v5';
const SLOT_PREFIX = 'once_metros_career_slot_v5_';
const LEGACY_AUTO_KEY = 'pf_pro_career_auto_v4';
const LEGACY_SLOT_PREFIX = 'pf_pro_career_slot_v4_';
const MENU_STYLE_KEY = 'once_metros_menu_style_v1';

export const MENU_STYLES = [
  { id: 'broadcast', name: 'Broadcast Nocturno', short: 'Broadcast', icon: '📺', desc: 'Estadio nocturno, cristal táctico y acento eléctrico' },
  { id: 'editorial', name: 'Estadio Día', short: 'Editorial', icon: '☀️', desc: 'Diseño claro deportivo, alto contraste y tablas nítidas' },
  { id: 'gold', name: 'Noche Dorada', short: 'Gala Oro', icon: '👑', desc: 'Carbono mate y oro Champions con geometría de gala' }
];

export function loadMenuStyle() {
  try {
    const val = localStorage.getItem(MENU_STYLE_KEY);
    if (MENU_STYLES.some(s => s.id === val)) return val;
  } catch (_) {}
  return 'broadcast';
}

export function saveMenuStyle(styleId) {
  try {
    if (MENU_STYLES.some(s => s.id === styleId)) {
      localStorage.setItem(MENU_STYLE_KEY, styleId);
    }
  } catch (_) {}
}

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
    const raw = localStorage.getItem(AUTO_KEY) || localStorage.getItem(LEGACY_AUTO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateCareer(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

export function readSlot(slotNum) {
  try {
    const raw = localStorage.getItem(SLOT_PREFIX + slotNum) || localStorage.getItem(LEGACY_SLOT_PREFIX + slotNum);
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
    localStorage.removeItem(LEGACY_SLOT_PREFIX + slotNum);
  } catch (_) {}
}
