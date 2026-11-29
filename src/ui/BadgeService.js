import { ALL_CLUBS, TEAM_MAP } from '../data/index.js';

/**
 * Servicio de Escudos Oficiales vía API pública de ESPN Soccer (HD 500x500 PNG sin API key)
 * + fallback secundario en TheSportsDB (v1/123) y caché persistente en localStorage.
 * También mantiene caché de HTMLImageElement para pintar los escudos reales en el videomarcador 3D.
 */
const CACHE_KEY = 'pf_pro_espn_badges_v2';
const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const TSDB_BASE = 'https://www.thesportsdb.com/api/v1/json/123';

const ESPN_LEAGUE_CODES = [
  'esp.1', 'esp.2',
  'eng.1', 'eng.2',
  'ita.1', 'ita.2',
  'ger.1', 'ger.2',
  'fra.1', 'fra.2',
  'uefa.champions', 'uefa.europa', 'uefa.europa.conf',
  'por.1', 'ned.1', 'tur.1', 'sco.1', 'bel.1', 'gre.1', 'aut.1', 'eng.3', 'esp.copa_del_rey'
];

function cleanStr(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function coreName(str) {
  return cleanStr(str)
    .replace(/\b(fc|cf|cd|ud|rcd|rc|ca|ad|sd|sc|ac|as|us|ss|uc|sv|vfl|vfb|tsg|rb|osc|ogc|aj|es|sl|afc|bfc|bsc|fsv|ksc|spvgg|usl|ea|lr|calcio|club|deportivo|real|atletico|olympique|stade|borussia|eintracht|sporting|racing|balompie|foot|united|city|town|rovers|wanderers|athletic|albion|hotspur|1|04|05|07|96|98|29|38|1846|1907|1911)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Alias exactos para garantizar 100% de coincidencia en casos especiales o clubes con nombres cortos
const EXACT_ALIASES = {
  rma: ['real madrid'],
  bar: ['barcelona', 'fc barcelona'],
  atm: ['atletico madrid', 'atletico de madrid'],
  ath: ['athletic club', 'athletic bilbao'],
  vil: ['villarreal'],
  bet: ['real betis'],
  rso: ['real sociedad'],
  sev: ['sevilla'],
  val: ['valencia'],
  cel: ['celta vigo', 'rc celta'],
  osa: ['osasuna'],
  ray: ['rayo vallecano'],
  esp: ['espanyol'],
  get: ['getafe'],
  ala: ['alaves', 'deportivo alaves'],
  dep: ['deportivo la coruna', 'deportivo de la coruna'],
  rac: ['racing santander', 'racing de santander'],
  lev: ['levante'],
  mal: ['malaga'],
  elc: ['elche'],
  spo2: ['sporting gijon', 'sporting de gijon'],
  mci: ['manchester city'],
  ars: ['arsenal'],
  liv: ['liverpool'],
  che: ['chelsea'],
  avl: ['aston villa'],
  mun: ['manchester united'],
  new: ['newcastle united', 'newcastle'],
  tot: ['tottenham hotspur', 'tottenham'],
  bha: ['brighton hove albion', 'brighton'],
  nfo: ['nottingham forest'],
  bou: ['afc bournemouth', 'bournemouth'],
  cry: ['crystal palace'],
  ful: ['fulham'],
  bre: ['brentford'],
  eve: ['everton'],
  lee: ['leeds united', 'leeds'],
  sun: ['sunderland'],
  ips: ['ipswich town', 'ipswich'],
  cov: ['coventry city', 'coventry'],
  hul: ['hull city', 'hull'],
  whu: ['west ham united', 'west ham'],
  wol: ['wolverhampton wanderers', 'wolves'],
  bur2: ['burnley'],
  mil2: ['millwall'],
  car2: ['cardiff city', 'cardiff'],
  wba: ['west bromwich albion', 'west brom'],
  qpr: ['queens park rangers', 'qpr'],
  int: ['internazionale', 'inter milan', 'inter'],
  mil: ['ac milan', 'milan'],
  juv: ['juventus'],
  nap: ['napoli'],
  ata: ['atalanta'],
  rom: ['as roma', 'roma'],
  laz: ['lazio'],
  fio: ['fiorentina'],
  bol: ['bologna'],
  com: ['como'],
  ver: ['hellas verona', 'verona'],
  sam: ['sampdoria'],
  jst: ['juve stabia'],
  ben2: ['benevento'],
  car3: ['carrarese'],
  bay: ['bayern munich', 'fc bayern munchen'],
  b04: ['bayer leverkusen'],
  bvb: ['borussia dortmund', 'dortmund'],
  rbl: ['rb leipzig'],
  sge: ['eintracht frankfurt', 'frankfurt'],
  vfb: ['vfb stuttgart', 'stuttgart'],
  scf: ['sc freiburg', 'freiburg'],
  m05: ['mainz', '1 fsv mainz 05'],
  bmg: ['borussia monchengladbach', 'monchengladbach'],
  svw: ['werder bremen'],
  tsg: ['tsg hoffenheim', 'hoffenheim'],
  fcu: ['1 fc union berlin', 'union berlin'],
  fca: ['fc augsburg', 'augsburg'],
  koe: ['fc cologne', '1 fc koln', 'koln'],
  hsv: ['hamburg sv', 'hamburger sv'],
  s04: ['schalke 04', 'fc schalke 04'],
  scp: ['sc paderborn 07', 'paderborn'],
  elv: ['sv elversberg', 'elversberg'],
  wob: ['vfl wolfsburg', 'wolfsburg'],
  bsc: ['hertha berlin', 'hertha bsc'],
  stp: ['st pauli', 'fc st pauli'],
  sgf: ['greuther furth', 'spvgg greuther furth'],
  ebs: ['eintracht braunschweig', 'braunschweig'],
  psg: ['paris saint germain', 'paris sg'],
  asm: ['as monaco', 'monaco'],
  om: ['marseille', 'olympique marseille'],
  los: ['lille', 'losc lille'],
  ol: ['lyon', 'olympique lyonnais'],
  nic: ['nice', 'ogc nice'],
  rcl: ['lens', 'rc lens'],
  ren: ['stade rennais', 'rennes'],
  str: ['strasbourg', 'rc strasbourg'],
  sb2: ['brest', 'stade brestois'],
  tfc: ['toulouse'],
  pfc: ['paris fc'],
  fcn2: ['nantes', 'fc nantes'],
  fcm2: ['metz', 'fc metz'],
  ass: ['saint etienne', 'as saint etienne'],
  bou2: ['boulogne', 'us boulogne'],
  spo: ['sporting cp', 'sporting lisbon'],
  por: ['fc porto', 'porto'],
  ben: ['benfica', 'sl benfica'],
  psv: ['psv eindhoven', 'psv'],
  fey: ['feyenoord'],
  ajx: ['ajax', 'afc ajax'],
  bru: ['club brugge'],
  gal: ['galatasaray'],
  fen: ['fenerbahce'],
  sha: ['shakhtar donetsk'],
  bod: ['bodo glimt', 'fk bodo glimt'],
  slp: ['slavia prague', 'slavia praha'],
  cel2: ['celtic'],
  oly: ['olympiacos', 'olympiakos'],
  aek: ['aek athens'],
  sal: ['red bull salzburg', 'fc salzburg', 'salzburg']
};

class BadgeService {
  constructor() {
    this.cache = {};
    this.imageObjects = new Map();
    this.requestedIndividually = new Set();
    this.individualQueue = [];
    this.queueRunning = false;
    this.syncPromise = null;
    this.loadCache();
  }

  loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') this.cache = parsed;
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
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        wrap.dataset.badgeLoaded = url;
        wrap.innerHTML = '';
        wrap.appendChild(img);
      };
      img.onerror = () => {};
    });
  }

  matchEspnTeams(espnTeamEntries) {
    if (!Array.isArray(espnTeamEntries) || !espnTeamEntries.length) return;

    const indexed = espnTeamEntries
      .map(entry => entry.team || entry)
      .filter(t => t && t.logos && t.logos[0]?.href)
      .map(t => ({
        href: t.logos[0].href,
        names: [
          cleanStr(t.displayName),
          cleanStr(t.shortDisplayName),
          cleanStr(t.name),
          cleanStr(t.location)
        ].filter(Boolean),
        cores: [
          coreName(t.displayName),
          coreName(t.shortDisplayName),
          coreName(t.name)
        ].filter(s => s.length >= 3)
      }));

    let updated = false;
    for (const club of ALL_CLUBS) {
      if (this.cache[club.id]) continue;
      const aliases = (EXACT_ALIASES[club.id] || [club.apiName || club.name, club.name]).map(cleanStr);
      const cCores = aliases.map(coreName).filter(s => s.length >= 3);

      // 1. Coincidencia exacta primero
      let hit = indexed.find(a => a.names.some(n => aliases.includes(n)));
      // 2. Coincidencia por núcleo de nombre (sin FC/CF/UD/etc.)
      if (!hit && cCores.length) {
        hit = indexed.find(a => a.cores.some(ac => cCores.includes(ac)));
      }
      // 3. Coincidencia por inclusión segura (>= 5 caracteres)
      if (!hit) {
        const longAliases = aliases.filter(x => x.length >= 5);
        hit = indexed.find(a =>
          a.names.some(n => longAliases.some(al => n.includes(al) || (n.length >= 5 && al.includes(n))))
        );
      }

      if (hit) {
        this.cache[club.id] = hit.href;
        this.patchDomForTeam(club.id, hit.href);
        updated = true;
      }
    }
    if (updated) this.saveCache();
  }

  /**
   * Descarga los escudos de todas las ligas desde la API pública de ESPN en paralelo
   */
  startBackgroundSync() {
    if (this.syncPromise || typeof fetch !== 'function') return this.syncPromise;

    if (Object.keys(this.cache).length >= ALL_CLUBS.length) {
      this.syncPromise = Promise.resolve();
      return this.syncPromise;
    }

    this.syncPromise = (async () => {
      // Lotes de 5 ligas en paralelo (rápido y amable con el navegador)
      for (let i = 0; i < ESPN_LEAGUE_CODES.length; i += 5) {
        const slice = ESPN_LEAGUE_CODES.slice(i, i + 5);
        await Promise.all(
          slice.map(async code => {
            try {
              const res = await fetch(`${ESPN_BASE}/${code}/teams`);
              if (!res.ok) return;
              const data = await res.json();
              const teams = data?.sports?.[0]?.leagues?.[0]?.teams || [];
              if (teams.length) this.matchEspnTeams(teams);
            } catch (_) {}
          })
        );
      }
    })();
    return this.syncPromise;
  }

  /**
   * Fallback individual en TheSportsDB sólo si algún club concreto no vino en las ligas de ESPN
   */
  requestTeamBadge(teamId) {
    if (this.cache[teamId] || this.requestedIndividually.has(teamId) || typeof fetch !== 'function') return;
    if (!TEAM_MAP[teamId]) return;
    this.requestedIndividually.add(teamId);
    this.individualQueue.push(teamId);
    if (!this.queueRunning) this.drainFallbackQueue();
  }

  async drainFallbackQueue() {
    this.queueRunning = true;
    // Esperar a que termine la carga masiva de ESPN antes de hacer peticiones individuales
    if (this.syncPromise) {
      try { await this.syncPromise; } catch (_) {}
    }

    while (this.individualQueue.length > 0) {
      const id = this.individualQueue.shift();
      if (this.cache[id]) continue;
      const club = TEAM_MAP[id];
      if (!club) continue;
      const q = (EXACT_ALIASES[id] && EXACT_ALIASES[id][0]) || club.apiName || club.name;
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
