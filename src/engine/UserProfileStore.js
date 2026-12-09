/**
 * Almacén global de Ajustes de Usuario (Audio, Rendimiento, Accesibilidad)
 * y Libreta del Portero (Mapa de Calor de Tiros y Paradas 3x2)
 */

const SETTINGS_KEY = 'strike11_settings_v1';
const HEATMAP_KEY = 'strike11_heatmap_v1';
const CABINET_KEY = 'strike11_manager_cabinet_v1';

export const DEFAULT_SETTINGS = {
  sfxVolume: 0.85,
  ambientVolume: 0.55,
  lowPowerMode: false,
  colorblindMode: false
};

export const GOAL_ZONES = [
  { id: 'tl', label: 'Escuadra Izq', short: 'Esc. Izq', row: 0, col: 0 },
  { id: 'tc', label: 'Centro Alto', short: 'Alto', row: 0, col: 1 },
  { id: 'tr', label: 'Escuadra Der', short: 'Esc. Der', row: 0, col: 2 },
  { id: 'bl', label: 'Raso Izq', short: 'Raso Izq', row: 1, col: 0 },
  { id: 'bc', label: 'Raso Centro', short: 'Centro', row: 1, col: 1 },
  { id: 'br', label: 'Raso Der', short: 'Raso Der', row: 1, col: 2 }
];

function createEmptyZoneMap() {
  return { tl: 0, tc: 0, tr: 0, bl: 0, bc: 0, br: 0 };
}

export function createEmptyHeatmap() {
  return {
    shots: createEmptyZoneMap(),
    goals: createEmptyZoneMap(),
    dives: createEmptyZoneMap(),
    saves: createEmptyZoneMap()
  };
}

export function getUserSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume,
      ambientVolume: typeof parsed.ambientVolume === 'number' ? Math.max(0, Math.min(1, parsed.ambientVolume)) : DEFAULT_SETTINGS.ambientVolume,
      lowPowerMode: Boolean(parsed.lowPowerMode),
      colorblindMode: Boolean(parsed.colorblindMode)
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveUserSettings(partial) {
  const next = { ...getUserSettings(), ...partial };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (_) {}
  applyGlobalVisualSettings(next);
  return next;
}

export function applyGlobalVisualSettings(settings = getUserSettings()) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('colorblind-mode', Boolean(settings.colorblindMode));
  document.documentElement.classList.toggle('low-power-mode', Boolean(settings.lowPowerMode));
}

export function classifyGoalZone(x, y, goalW = 7.32, goalH = 2.44) {
  const hw = goalW * 0.5;
  const col = x < -hw * 0.34 ? 'l' : x > hw * 0.34 ? 'r' : 'c';
  const row = y >= goalH * 0.52 ? 't' : 'b';
  return `${row}${col}`;
}

export function getShotHeatmap() {
  try {
    const raw = localStorage.getItem(HEATMAP_KEY);
    if (!raw) return createEmptyHeatmap();
    const p = JSON.parse(raw);
    return {
      shots: { ...createEmptyZoneMap(), ...(p.shots || {}) },
      goals: { ...createEmptyZoneMap(), ...(p.goals || {}) },
      dives: { ...createEmptyZoneMap(), ...(p.dives || {}) },
      saves: { ...createEmptyZoneMap(), ...(p.saves || {}) }
    };
  } catch (_) {
    return createEmptyHeatmap();
  }
}

export function saveShotHeatmap(hm) {
  try {
    localStorage.setItem(HEATMAP_KEY, JSON.stringify(hm));
  } catch (_) {}
}

export function recordHeatmapShot(x, y, scored) {
  const hm = getShotHeatmap();
  const z = classifyGoalZone(x, y);
  hm.shots[z] = (hm.shots[z] || 0) + 1;
  if (scored) hm.goals[z] = (hm.goals[z] || 0) + 1;
  saveShotHeatmap(hm);
  return z;
}

export function recordHeatmapDive(x, y, saved) {
  const hm = getShotHeatmap();
  const z = classifyGoalZone(x, y);
  hm.dives[z] = (hm.dives[z] || 0) + 1;
  if (saved) hm.saves[z] = (hm.saves[z] || 0) + 1;
  saveShotHeatmap(hm);
  return z;
}

/**
 * Devuelve la zona dominante del usuario si tiene historial suficiente (para que la IA élite se adapte)
 */
export function getUserShotHabit() {
  const hm = getShotHeatmap();
  const total = Object.values(hm.shots).reduce((a, b) => a + b, 0);
  if (total < 6) return null;
  let bestZ = null;
  let bestCount = 0;
  for (const [z, count] of Object.entries(hm.shots)) {
    if (count > bestCount) {
      bestCount = count;
      bestZ = z;
    }
  }
  const share = bestCount / total;
  if (share < 0.30 || !bestZ) return null;
  const side = bestZ[1] === 'l' ? -1 : bestZ[1] === 'r' ? 1 : 0;
  const high = bestZ[0] === 't';
  const def = GOAL_ZONES.find(g => g.id === bestZ);
  return { zone: bestZ, side, high, share, label: def?.label || bestZ };
}

/**
 * Genera el HTML del Mapa de Calor visual de portería (Tiros + Paradas)
 */
export function renderHeatmapCardHTML(hm = getShotHeatmap()) {
  const totalShots = Object.values(hm.shots).reduce((a, b) => a + b, 0);
  const totalGoals = Object.values(hm.goals).reduce((a, b) => a + b, 0);
  const totalDives = Object.values(hm.dives).reduce((a, b) => a + b, 0);
  const totalSaves = Object.values(hm.saves).reduce((a, b) => a + b, 0);
  const maxShot = Math.max(1, ...Object.values(hm.shots));
  const maxDive = Math.max(1, ...Object.values(hm.dives));

  const buildGrid = (counts, hits, maxVal, kind) => {
    return `<div class="heatmap-goal-frame">
      ${GOAL_ZONES.map(z => {
        const c = counts[z.id] || 0;
        const h = hits[z.id] || 0;
        const pct = c > 0 ? Math.round((h / c) * 100) : 0;
        const intensity = Math.min(1, c / maxVal);
        const bg = kind === 'shot'
          ? `rgba(255, 77, 28, ${(0.08 + intensity * 0.56).toFixed(2)})`
          : `rgba(56, 189, 248, ${(0.08 + intensity * 0.56).toFixed(2)})`;
        return `<div class="heatmap-cell" style="background:${bg};">
          <span class="hm-zone">${z.short}</span>
          <strong>${c > 0 ? `${pct}%` : '—'}</strong>
          <small>${h}/${c}</small>
        </div>`;
      }).join('')}
    </div>`;
  };

  return `
    <div class="heatmap-notebook-card">
      <div class="heatmap-head">
        <div>
          <span class="section-kicker" style="margin-bottom:1px;">Scouting &amp; Telemetría</span>
          <div class="heatmap-title">📓 Libreta del Portero · Mapa de Calor</div>
        </div>
        <div class="hm-totals-pills">
          <span class="hm-pill hm-pill-fire">🎯 ${totalGoals}/${totalShots} goles</span>
          <span class="hm-pill hm-pill-ice">🧤 ${totalSaves}/${totalDives} paradas</span>
        </div>
      </div>
      <div class="heatmap-dual-grid">
        <div class="heatmap-col">
          <div class="hm-col-title">🎯 Tus Disparos (% Acierto)</div>
          ${buildGrid(hm.shots, hm.goals, maxShot, 'shot')}
        </div>
        <div class="heatmap-col">
          <div class="hm-col-title">🧤 Tus Estiradas (% Parada)</div>
          ${buildGrid(hm.dives, hm.saves, maxDive, 'dive')}
        </div>
      </div>
    </div>`;
}

/**
 * Vitrina Persistente del Entrenador (Títulos Oficiales + Premios Gala Balón de Oro)
 * Guarda cada trofeo/premio con: { id, trophyKey, title, category: 'trophy'|'award', season, teamId, teamName, recipient, date }
 */
export function getManagerCabinet() {
  try {
    const raw = localStorage.getItem(CABINET_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function saveManagerCabinet(list) {
  try {
    localStorage.setItem(CABINET_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch (_) {}
}

export function recordManagerTrophy({
  trophyKey,
  title,
  category = 'trophy',
  season = '2026/27',
  teamId = null,
  teamName = '',
  recipient = ''
}) {
  if (!trophyKey || !title) return null;
  const list = getManagerCabinet();
  const dedupId = `${category}|${trophyKey}|${season}|${teamId || ''}|${recipient || ''}`;
  const exists = list.find(x => x.id === dedupId);
  if (exists) return exists;
  const entry = {
    id: dedupId,
    trophyKey,
    title,
    category,
    season,
    teamId,
    teamName,
    recipient,
    date: new Date().toISOString()
  };
  list.unshift(entry);
  saveManagerCabinet(list);
  return entry;
}
