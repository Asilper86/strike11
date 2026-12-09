/**
 * STRIKE11 Service Worker — PWA 100% Offline
 * - Network-First para el shell y módulos JS/CSS (siempre actualizado con conexión, jugable sin cobertura)
 * - Cache-First para escudos oficiales de ESPN ya cargados
 * - Nunca intercepta peticiones a Supabase
 */
const CACHE_NAME = 'strike11-pwa-v4.4.2';
const BADGE_CACHE = 'strike11-badges-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/favicon.svg',
  './styles/tokens.css',
  './styles/base.css',
  './styles/views.css',
  './styles/match.css',
  './styles/themes.css',
  './src/main.js',
  './src/ui/UIController.js',
  './src/ui/Storage.js',
  './src/ui/CloudService.js',
  './src/ui/BadgeService.js',
  './src/ui/Shields.js',
  './src/ui/TrophyArt.js',
  './src/ui/ShareCardService.js',
  './src/engine/AudioEngine.js',
  './src/engine/CelebrationScene.js',
  './src/engine/DeformableNet.js',
  './src/engine/DeviceCompat.js',
  './src/engine/DifficultyProfile.js',
  './src/engine/PenaltyEngine.js',
  './src/engine/Renderer.js',
  './src/engine/UserProfileStore.js',
  './src/career/CareerEvents.js',
  './src/career/CareerExtras.js',
  './src/career/CareerManager.js',
  './src/career/ClubProgression.js',
  './src/career/EuropeanEngine.js',
  './src/career/InternationalEngine.js',
  './src/career/NationalCupEngine.js',
  './src/career/Simulation.js',
  './src/data/index.js',
  './src/data/leagues.js',
  './src/data/badges.js',
  './src/data/kits.js',
  './src/data/derbies.js',
  './src/data/extras.js',
  './src/data/national-teams.js',
  './src/data/clubs-laliga.js',
  './src/data/clubs-laliga2.js',
  './src/data/clubs-premier.js',
  './src/data/clubs-championship.js',
  './src/data/clubs-seriea.js',
  './src/data/clubs-serieb.js',
  './src/data/clubs-bundesliga.js',
  './src/data/clubs-bundesliga2.js',
  './src/data/clubs-ligue1.js',
  './src/data/clubs-ligue2.js',
  './src/data/clubs-europe.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS.map(u => new Request(u, { cache: 'reload' }))).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== BADGE_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Nunca cachear Supabase Auth/REST
  if (url.hostname.includes('supabase.co')) return;

  // Escudos oficiales ESPN -> Cache-First con actualización en segundo plano
  if (url.hostname.includes('espncdn.com')) {
    event.respondWith(
      caches.open(BADGE_CACHE).then(async cache => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) cache.put(req, fresh.clone());
          return fresh;
        } catch (_) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Archivos del mismo origen -> Network-First con fallback offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const exact = await cache.match(req);
          if (exact) return exact;
          // Quitar query string (?v=...) si estaba cacheado sin query
          const cleanUrl = url.origin + url.pathname;
          const cleanMatch = await cache.match(cleanUrl);
          if (cleanMatch) return cleanMatch;
          if (req.mode === 'navigate') {
            return cache.match('./index.html');
          }
          return Response.error();
        })
    );
  }
});
