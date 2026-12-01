import { TEAM_MAP } from '../data/index.js';
import { OFFICIAL_BADGES } from '../data/badges.js';

/**
 * Servicio de Escudos Oficiales (214/214 clubes verificados vía ESPN Soccer API + CDN con CORS *)
 * - Carga inmediata sin bloqueos CORS ni límites de peticiones
 * - Fallback automático a TheSportsDB v1/123 si en el futuro se añade un club sin entrada precargada
 * - Caché de HTMLImageElement para pintar los escudos oficiales en el videomarcador 3D del estadio
 */
const CACHE_KEY = 'once_metros_badges_v4';
const TSDB_BASE = 'https://www.thesportsdb.com/api/v1/json/123';

class BadgeService {
  constructor() {
    this.cache = { ...OFFICIAL_BADGES };
    this.imageObjects = new Map();
    this.requestedIndividually = new Set();
    this.individualQueue = [];
    this.queueRunning = false;
    this.loadCache();
  }

  loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.cache = { ...parsed, ...OFFICIAL_BADGES };
        }
      }
    } catch (_) {}
  }

  saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.cache));
    } catch (_) {}
  }

  getBadgeUrl(teamId) {
    return this.cache[teamId] || null;
  }

  /**
   * Devuelve un HTMLImageElement listo para dibujar en el Canvas 3D (videomarcador)
   */
  getCanvasImage(teamId) {
    const url = this.cache[teamId];
    if (!url) return null;
    if (this.imageObjects.has(teamId)) {
      const img = this.imageObjects.get(teamId);
      return img.complete && img.naturalWidth > 0 ? img : null;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.src = url;
    this.imageObjects.set(teamId, img);
    return null;
  }

  setBadgeUrl(teamId, url) {
    if (!url || !teamId) return;
    if (this.cache[teamId] === url) return;
    this.cache[teamId] = url;
    this.saveCache();
    this.patchDomForTeam(teamId, url);
  }

  patchDomForTeam(teamId, url) {
    if (typeof document === 'undefined') return;
    const nodes = document.querySelectorAll(`[data-club-badge="${teamId}"]`);
    nodes.forEach(wrap => {
      if (wrap.dataset.badgeLoaded === url) return;
      const size = Number(wrap.dataset.badgeSize) || 30;
      const club = TEAM_MAP[teamId];
      const img = document.createElement('img');
      img.className = 'club-badge-img';
      img.src = url;
      img.alt = club ? club.abbr : teamId;
      img.width = size;
      img.height = size;
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        wrap.dataset.badgeLoaded = url;
        wrap.innerHTML = '';
        wrap.appendChild(img);
      };
      img.onerror = () => {};
    });
  }

  startBackgroundSync() {
    // Los 214 clubes oficiales ya están precargados con URLs HD verificadas; no hace peticiones CORS bloqueadas
    return Promise.resolve();
  }

  requestTeamBadge(teamId) {
    if (this.cache[teamId] || this.requestedIndividually.has(teamId) || typeof fetch !== 'function') return;
    if (!TEAM_MAP[teamId]) return;
    this.requestedIndividually.add(teamId);
    this.individualQueue.push(teamId);
    if (!this.queueRunning) this.drainFallbackQueue();
  }

  async drainFallbackQueue() {
    this.queueRunning = true;
    while (this.individualQueue.length > 0) {
      const id = this.individualQueue.shift();
      if (this.cache[id]) continue;
      const club = TEAM_MAP[id];
      if (!club) continue;
      const q = club.apiName || club.name;
      try {
        const res = await fetch(`${TSDB_BASE}/searchteams.php?t=${encodeURIComponent(q)}`);
        if (res.ok && res.headers.get('content-type')?.includes('json')) {
          const data = await res.json();
          const soccer = data?.teams?.find(t => (t.strSport === 'Soccer' || !t.strSport) && (t.strBadge || t.strTeamBadge));
          if (soccer) this.setBadgeUrl(id, soccer.strBadge || soccer.strTeamBadge);
        }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 1100));
    }
    this.queueRunning = false;
  }
}

export const badgeService = new BadgeService();
