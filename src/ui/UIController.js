import {
  COUNTRIES,
  COUNTRY_ORDER,
  LEAGUES,
  TOP_LEAGUE_ORDER,
  ALL_LEAGUE_ORDER,
  EUROPEAN_COMPETITIONS,
  EUROPE_ORDER,
  CLUBS_BY_LEAGUE,
  TEAM_MAP,
  INITIAL_EUROPEAN_SEEDS_2026,
  NATIONAL_TEAMS,
  INTERNATIONAL_COMPETITIONS
} from '../data/index.js';
import { audio } from '../engine/AudioEngine.js';
import { PenaltyEngine } from '../engine/PenaltyEngine.js';
import { CelebrationScene } from '../engine/CelebrationScene.js';
import { computeAdaptiveMatchProfile } from '../engine/DifficultyProfile.js';
import {
  getUserSettings,
  saveUserSettings,
  renderHeatmapCardHTML
} from '../engine/UserProfileStore.js';
import {
  formatSeasonLabel,
  computeStandings,
  getLeagueZoneInfo
} from '../career/Simulation.js';
import {
  EURO_STAGE_LABELS,
  getTournamentStage,
  getGroupStandings,
  getBestRunnersUpIds,
  getTeamEuropeanStatus,
  findTeamMatchInCurrentStage,
  resolveEuropeanStage,
  createStandaloneEuropeanCup
} from '../career/EuropeanEngine.js';
import {
  INTL_STAGE_LABELS,
  getIntlStage,
  getIntlGroupStandings,
  getIntlBestRunnersUpIds,
  createInternationalCup,
  findTeamMatchInIntlStage,
  resolveIntlStage,
  saveIntlCup,
  loadIntlCup
} from '../career/InternationalEngine.js';
import {
  createCareer,
  getClubEuropeanComp,
  getClubCareerObjective,
  getNextEuropeanScheduleHint,
  getNextUserAction,
  ensureNationalCupState,
  completeUserLeagueMatch,
  completeUserEuropeanMatch,
  completeUserCupMatch,
  completeUserSupercupMatch,
  completeUserPlayoffMatch,
  evaluateBoardUltimatum,
  advanceCareerSeason
} from '../career/CareerManager.js';
import {
  getClubSpecialists,
  STAR_SPECIALISTS_MARKET,
  KEEPER_SPECIALISTS_MARKET,
  ensureSpecialistCareerState,
  recordSpecialistKickResult,
  signMarketSpecialist,
  signMarketKeeper,
  BALL_SKINS,
  GLOVE_SKINS,
  getEquippedCosmetics,
  setEquippedCosmetic,
  isCosmeticUnlocked,
  LEGEND_SCENARIOS,
  getCompletedLegends,
  markLegendCompleted,
  getTodayDateKey,
  getDailyChallenge,
  getDailyChallengeRecord,
  saveDailyChallengeResult,
  recordLocalSurvivalEntry,
  getMergedLeaderboard
} from '../data/extras.js';
import {
  NATIONAL_CUPS,
  findDerbyInfo,
  ACHIEVEMENTS_CATALOG
} from '../data/derbies.js';
import {
  CUP_STAGE_LABELS,
  getNationalCupStage,
  getTeamNationalCupStatus
} from '../career/NationalCupEngine.js';
import {
  CLUB_UPGRADE_CATALOG,
  ensureClubProgressionState,
  getUpgradeCost,
  getClubRatingBonus,
  getEffectiveClub,
  purchaseClubUpgrade,
  awardPostMatchBudget,
  getUnlockedAchievements,
  unlockAchievement,
  getSurvivalBest,
  updateSurvivalBest
} from '../career/ClubProgression.js';
import {
  ensureCareerEventsState,
  getCareerMatchModifiers,
  processPostMatchCareerPulse,
  generateContextualCareerEvent,
  resolveCareerEventChoice
} from '../career/CareerEvents.js';
import {
  TURF_PATTERNS,
  NET_STYLES,
  HOME_SHOW_OPTIONS,
  hasAnyCareerTrophy,
  ensureCareerExtrasState,
  renderPositionChartHTML,
  getTeamRecentForm,
  renderFormDotsHTML,
  updateCareerExtrasAfterMatch,
  renderMissionsStripHTML,
  renderRecordsWallHTML
} from '../career/CareerExtras.js';
import {
  resolveMatchKits,
  renderMiniKitSVG
} from '../data/kits.js';
import { createShieldSVG } from './Shields.js';
import { createTrophySVG, getTrophyMeta, resolveTrophyKey } from './TrophyArt.js';
import { badgeService } from './BadgeService.js';
import { cloudService } from './CloudService.js';
import { shareMatchCard } from './ShareCardService.js';
import {
  validateCareer,
  autoSaveCareer,
  loadAutoCareer,
  readSlot,
  writeSlot,
  deleteSlot,
  saveEuroCup,
  loadEuroCup,
  syncCloudSaves,
  pushProfileToCloud,
  clearLocalSavesForAccountSwitch
} from './Storage.js';

const $ = id => document.getElementById(id);

export class UIController {
  constructor() {
    this.state = {
      career: null,
      euroCup: null,
      intlCup: null,
      // International (Mundial / Eurocopa) setup
      intlSetupComp: 'worldcup',
      intlSetupDiff: 'pro',
      intlSetupConfed: 'ALL',
      intlSetupTeamId: 'nt_esp',
      intlSetupSearch: '',
      // Career setup
      setupCountry: 'es',
      setupTier: 1,
      setupFmt: 'single',
      setupDiff: 'pro',
      setupTeamId: 'rma',
      setupSearch: '',
      // Standalone Copa Europea setup
      euroSetupComp: 'ucl',
      euroSetupDiff: 'pro',
      euroSetupLeague: 'laliga',
      euroSetupTeamId: 'rma',
      euroSetupSearch: '',
      // Career hub views
      hubTab: 'standings',
      hubCountryView: 'es',
      hubTierView: 1,
      hubEuroView: 'ucl',
      fixturesViewRound: 0,
      tableDetailed: false,
      // Quick match setup
      quickP1League: 'laliga',
      quickCpuLeague: 'premier',
      quickP1Id: 'rma',
      quickCpuId: 'mci',
      quickTheme: 'auto',
      quickDiff: 'pro',
      quickUserSide: 'home',
      quickMobileSide: 'p1',
      // Survival mode ("Rey de los 11 Metros")
      survivalLeague: 'laliga',
      survivalTeamId: 'rma',
      survivalSearch: '',
      survivalRun: null,
      authMode: 'login',
      activeMatchContext: null
    };

    this.toastTimer = null;

    this.engine = new PenaltyEngine(
      $('game-canvas'),
      hud => this.updateMatchHud(hud),
      res => this.handleMatchFinished(res)
    );
  }

  init() {
    badgeService.startBackgroundSync();
    this.updateSoundButtons();
    this.bindEvents();
    cloudService.subscribe(() => this.updateCloudAccountUI());
    this.state.career = loadAutoCareer();
    this.state.euroCup = loadEuroCup();
    this.state.intlCup = loadIntlCup();
    this.updateCloudAccountUI();
    this.renderHome();
    this.initCloudSession();
  }

  handleBackOnline() {
    if (cloudService.isLoggedIn()) {
      this.performCloudSync(false);
      pushProfileToCloud();
      this.showToast('📶 Conexión recuperada · Sincronizando con la nube');
    }
  }

  async initCloudSession() {
    const res = await cloudService.initFromUrlOrStorage();
    this.updateCloudAccountUI();
    if (cloudService.isLoggedIn()) {
      await this.performCloudSync(Boolean(res?.restoredFromHash));
      if (res?.isRecovery) {
        this.openPasswordRecoveryModal();
      } else if (res?.restoredFromHash) {
        this.showToast('☁️ ¡Email confirmado! Sesión iniciada y sincronizada.');
      }
    }
  }

  async performCloudSync(notifyUser = false) {
    if (!cloudService.isLoggedIn()) return;
    const res = await syncCloudSaves();
    this.updateCloudAccountUI();
    if (res.synced) {
      if (res.autoCareer) {
        this.state.career = res.autoCareer;
      }
      this.state.intlCup = loadIntlCup();
      const s = getUserSettings();
      audio.setVolumes(s);
      const homeActive = $('view-home').classList.contains('active');
      const hubActive = $('view-career-hub').classList.contains('active');
      if (homeActive) this.renderHome();
      else if (hubActive && this.state.career) this.renderCareerHub();
      if ($('modal-saves').classList.contains('open')) this.renderSaveSlots();

      if (notifyUser) {
        this.showToast(
          res.updatedAuto
            ? '☁️ Partida sincronizada desde tu cuenta en la nube'
            : res.uploadedLocal
              ? '☁️ Tu partida local se ha subido a tu cuenta'
              : '☁️ Cuenta sincronizada al día'
        );
      }
    } else if (notifyUser) {
      this.showToast('⚠️ No se pudo sincronizar ahora. Inténtalo más tarde.');
    }
  }

  updateCloudAccountUI() {
    const st = cloudService.getStatus();
    const accBtn = $('btn-account');
    const accIco = $('account-btn-ico');
    const accLbl = $('account-btn-lbl');
    const homeStrip = $('home-cloud-strip');
    const homeTxt = $('home-cloud-text');
    const homeBtn = $('btn-home-account');

    if (st.loggedIn && st.user) {
      const shortName = st.user.displayName.slice(0, 14);
      accBtn?.classList.add('logged-in');
      if (accIco) accIco.textContent = st.syncState === 'syncing' ? '🔄' : '☁️';
      if (accLbl) accLbl.textContent = shortName;

      homeStrip?.classList.add('connected');
      if (homeTxt) {
        const syncLbl = st.syncState === 'syncing'
          ? 'Sincronizando...'
          : st.syncState === 'error'
            ? 'Modo local (reintentará al conectar)'
            : 'Partidas sincronizadas en todos tus dispositivos';
        homeTxt.textContent = `☁️ ${st.user.displayName} · ${syncLbl}`;
      }
      if (homeBtn) homeBtn.textContent = '👤 Cuenta';

      // Actualizar panel interno del modal de cuenta si está abierto
      const initials = st.user.displayName.slice(0, 2).toUpperCase() || 'S11';
      if ($('auth-avatar')) $('auth-avatar').textContent = initials;
      if ($('auth-user-name')) $('auth-user-name').textContent = st.user.displayName;
      if ($('auth-user-email')) $('auth-user-email').textContent = st.user.email;
      if ($('auth-sync-pill')) {
        $('auth-sync-pill').textContent = st.syncState === 'syncing'
          ? '🔄 Sincronizando con la nube...'
          : st.lastSyncedAt
            ? `☁️ Sincronizado · ${this.formatDateShort(st.lastSyncedAt)}`
            : '☁️ Nube conectada';
      }
    } else {
      accBtn?.classList.remove('logged-in');
      if (accIco) accIco.textContent = '👤';
      if (accLbl) accLbl.textContent = 'Entrar';

      homeStrip?.classList.remove('connected');
      if (homeTxt) homeTxt.textContent = '☁️ Inicia sesión para guardar y continuar tus partidas en todos tus dispositivos';
      if (homeBtn) homeBtn.textContent = '👤 Entrar';
    }
  }

  setAuthMode(mode) {
    this.state.authMode = mode;
    $('auth-mode-tabs').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    const isSignup = mode === 'signup';
    $('auth-name-group').style.display = isSignup ? 'flex' : 'none';
    $('auth-password').setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
    $('btn-auth-submit').textContent = isSignup ? '🔥 Crear Cuenta Gratis' : '🔥 Entrar y Sincronizar';
    const fb = $('auth-feedback');
    fb.style.display = 'none';
    fb.textContent = '';
  }

  openAuthModal(preferredMode = 'login') {
    const logged = cloudService.isLoggedIn();
    $('auth-guest-panel').style.display = logged ? 'none' : 'block';
    $('auth-user-panel').style.display = logged ? 'block' : 'none';
    if ($('auth-recovery-panel')) $('auth-recovery-panel').style.display = 'none';
    if (!logged) {
      this.setAuthMode(preferredMode);
      $('auth-password').value = '';
    }
    this.updateCloudAccountUI();
    $('modal-auth').classList.add('open');
  }

  openPasswordRecoveryModal() {
    $('auth-guest-panel').style.display = 'none';
    $('auth-user-panel').style.display = 'none';
    if ($('auth-recovery-panel')) $('auth-recovery-panel').style.display = 'block';
    if ($('auth-new-password')) $('auth-new-password').value = '';
    if ($('auth-recovery-feedback')) {
      $('auth-recovery-feedback').style.display = 'none';
      $('auth-recovery-feedback').textContent = '';
    }
    $('modal-auth').classList.add('open');
  }

  openSettingsModal() {
    const s = getUserSettings();
    const sfxPct = Math.round(s.sfxVolume * 100);
    const ambPct = Math.round(s.ambientVolume * 100);
    if ($('set-sfx-vol')) $('set-sfx-vol').value = String(sfxPct);
    if ($('set-sfx-val')) $('set-sfx-val').textContent = `${sfxPct}%`;
    if ($('set-amb-vol')) $('set-amb-vol').value = String(ambPct);
    if ($('set-amb-val')) $('set-amb-val').textContent = `${ambPct}%`;
    const lpBtn = $('btn-toggle-lowpower');
    if (lpBtn) {
      lpBtn.classList.toggle('active', s.lowPowerMode);
      lpBtn.textContent = s.lowPowerMode ? 'ON' : 'OFF';
    }
    const cbBtn = $('btn-toggle-colorblind');
    if (cbBtn) {
      cbBtn.classList.toggle('active', s.colorblindMode);
      cbBtn.textContent = s.colorblindMode ? 'ON' : 'OFF';
    }
    const pwaSt = $('settings-pwa-status');
    if (pwaSt) {
      pwaSt.textContent = navigator.onLine
        ? '📶 En línea · Caché PWA activa para jugar sin cobertura y sincronizar al reconectar.'
        : '✈️ Modo Sin Conexión activo · Tus partidas se guardan en local y subirán al volver a tener red.';
    }
    $('modal-settings').classList.add('open');
  }

  renderAdaptiveStripHTML(userTeam, rivalTeam, difficultyId, opts = {}) {
    if (!userTeam || !rivalTeam) return '';
    const prof = computeAdaptiveMatchProfile(userTeam, rivalTeam, difficultyId, opts);
    const gap = prof.rivalRating - prof.userRating;
    const gapTag = gap >= 6
      ? ` · ⚠️ Desventaja -${gap}★`
      : gap <= -6
        ? ` · 💪 Ventaja +${Math.abs(gap)}★`
        : '';
    const buffNote = prof.activeBuffLabels && prof.activeBuffLabels.length
      ? `<div class="adaptive-buff-note">🔥 Activo: ${prof.activeBuffLabels.join(' · ')}</div>`
      : '';
    return `
      <div class="adaptive-strip-top">
        <span>Rival: ★${prof.rivalRating} (${prof.rivalTier.label})</span>
        <span style="color:${prof.challengeColor};">Reto: ${prof.challengeLabel} (${prof.challengeScore}/100)</span>
      </div>
      <div class="adaptive-bar-track">
        <div class="adaptive-bar-fill" style="width:${prof.challengeScore}%;background:${prof.challengeColor};"></div>
      </div>
      <div class="adaptive-strip-meta">
        GK rival lee ${Math.round(prof.gkReadChance * 100)}% · Reacción ${(prof.hintLeadTime * 1000).toFixed(0)} ms · Tu club ★${prof.userRating}${gapTag}
      </div>${buffNote}`;
  }

  showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2700);
  }

  updateSoundButtons() {
    const icon = audio.muted ? '🔇' : '🔊';
    $('btn-sound').textContent = icon;
    $('btn-match-sound').textContent = icon;
  }

  showView(viewId) {
    document.body.classList.toggle('in-match', viewId === 'view-match');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    $(viewId).classList.add('active');
    const inMatch = viewId === 'view-match';
    const homeNav = $('btn-nav-home');
    if (homeNav) {
      homeNav.style.display = (viewId !== 'view-home' && !inMatch) ? 'inline-flex' : 'none';
    }
    $('btn-nav-career').style.display = (this.state.career && viewId !== 'view-career-hub' && !inMatch) ? 'inline-flex' : 'none';
    const cupNav = $('btn-nav-cup');
    if (cupNav) {
      cupNav.style.display = (this.state.euroCup && viewId !== 'view-euro-hub' && !inMatch) ? 'inline-flex' : 'none';
    }
    const intlNav = $('btn-nav-intl');
    if (intlNav) {
      intlNav.style.display = (this.state.intlCup && viewId !== 'view-intl-hub' && !inMatch) ? 'inline-flex' : 'none';
    }
    if (!inMatch) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  showConfirm(title, text, onOk) {
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('modal-confirm').classList.add('open');
    const ok = $('confirm-ok');
    const cancel = $('confirm-cancel');
    const close = () => {
      $('modal-confirm').classList.remove('open');
      ok.onclick = null;
      cancel.onclick = null;
    };
    ok.onclick = () => { close(); onOk(); };
    cancel.onclick = close;
  }

  /* ==================== HOME ==================== */
  renderHome() {
    const showcaseIds = ['rma', 'bar', 'mci', 'liv', 'int', 'bay', 'psg'];
    $('home-crest-showcase').innerHTML = showcaseIds
      .map(id => `<div class="hero-crest-chip" title="${TEAM_MAP[id].name}">${createShieldSVG(TEAM_MAP[id], 28)}</div>`)
      .join('');

    const survSub = $('home-survival-sub');
    if (survSub) {
      const best = getSurvivalBest();
      survSub.textContent = best > 0 ? `3 vidas · Récord: ${best}G` : '3 vidas · Racha infinita';
    }
    const dailySub = $('home-daily-sub');
    if (dailySub) {
      const doneDaily = Boolean(getDailyChallengeRecord()[getTodayDateKey()]?.won);
      const legCount = Object.keys(getCompletedLegends()).length;
      dailySub.textContent = `${doneDaily ? '✓ Diario superado' : 'Reto de hoy'} · ${legCount}/${LEGEND_SCENARIOS.length} Leyendas`;
    }

    const box = $('saved-career-box');
    const c = this.state.career;
    if (c) {
      const t = TEAM_MAP[c.userTeamId];
      const lg = LEAGUES[c.userLeague];
      const total = c.schedules[c.userLeague].length;
      const cur = Math.min(c.roundsPlayed[c.userLeague] + 1, total);
      $('saved-shield').innerHTML = createShieldSVG(t, 42);
      $('saved-title').textContent = `${t.name} · ${lg.flag} ${lg.shortName}`;
      $('saved-subtitle').textContent = c.stage === 'season_end'
        ? `Temporada ${formatSeasonLabel(c.seasonYear)} finalizada`
        : c.stage.startsWith('playoff')
          ? `Temporada ${formatSeasonLabel(c.seasonYear)} · 🔥 Playoff de Ascenso`
          : `Temp. ${formatSeasonLabel(c.seasonYear)} · Jornada ${cur}/${total}`;
      box.style.display = 'flex';
    } else {
      box.style.display = 'none';
    }
    this.showView('view-home');
  }

  /* ==================== COUNTRY & LEAGUE TABS HELPERS ==================== */
  formatTierPillLabel(tier, lg) {
    if (tier === 1) return `1ª · ${lg.shortName}`;
    if (lg.id === 'laliga2') return '2ª · Hypermotion';
    if (lg.shortName.startsWith('2.') || lg.shortName.startsWith('2ª')) return lg.shortName;
    return `2ª · ${lg.shortName}`;
  }

  renderCountryTabs(containerId, activeCountryId, onSelect) {
    const el = $(containerId);
    const shortLabels = { es: 'ESP', en: 'ING', it: 'ITA', de: 'ALE', fr: 'FRA' };
    el.classList.add('country-tabs-bar');
    el.innerHTML = COUNTRY_ORDER.map(cId => {
      const c = COUNTRIES[cId];
      return `
        <button class="league-tab-btn country-tab-btn ${activeCountryId === cId ? 'active' : ''}" data-country="${cId}" aria-label="${c.name}">
          <span class="country-flag">${c.flag}</span>
          <span class="country-name-full">${c.name}</span>
          <span class="country-name-short">${shortLabels[cId] || c.name}</span>
        </button>`;
    }).join('');
    el.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => { audio.playClick(540); onSelect(btn.dataset.country); };
    });
  }

  renderAllLeagueTabs(containerId, activeLgId, includeEurope, onSelect, includeNational = false) {
    const el = $(containerId);
    const items = ALL_LEAGUE_ORDER.map(id => {
      const lg = LEAGUES[id];
      return { id, label: `${lg.flag} ${lg.shortName}` };
    });
    if (includeEurope) items.push({ id: 'europe', label: '🌍 Europa' });
    if (includeNational) items.push({ id: 'international', label: '🏆 Selecciones' });

    el.innerHTML = items.map(it =>
      `<button class="league-tab-btn ${activeLgId === it.id ? 'active' : ''}" data-lg="${it.id}">${it.label}</button>`
    ).join('');
    el.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => { audio.playClick(540); onSelect(btn.dataset.lg); };
    });
  }

  getInitialEuroBadgeForTeam(teamId) {
    for (const compId of EUROPE_ORDER) {
      if (INITIAL_EUROPEAN_SEEDS_2026[compId].includes(teamId)) {
        const comp = EUROPEAN_COMPETITIONS[compId];
        return `<span class="badge badge-${compId}">${comp.icon} ${comp.abbr}</span>`;
      }
    }
    const club = TEAM_MAP[teamId];
    if (club && LEAGUES[club.league]?.tier === 2) {
      return `<span class="badge badge-tier2">2ª</span>`;
    }
    return '';
  }

  getActiveHubLeagueId() {
    const country = COUNTRIES[this.state.hubCountryView] || COUNTRIES.es;
    return this.state.hubTierView === 1 ? country.tier1 : country.tier2;
  }

  switchHubTab(tab) {
    this.state.hubTab = tab;
    $('hub-tabs').querySelectorAll('button').forEach(x => x.classList.toggle('active', x.dataset.tab === tab));
    $('hub-mobile-nav').querySelectorAll('button').forEach(x => x.classList.toggle('active', x.dataset.tab === tab));
    $('tab-standings').style.display = tab === 'standings' ? 'block' : 'none';
    $('tab-fixtures').style.display = tab === 'fixtures' ? 'block' : 'none';
    $('tab-europe').style.display = tab === 'europe' ? 'block' : 'none';
    $('tab-press').style.display = tab === 'press' ? 'block' : 'none';
    if ($('tab-cabinet')) $('tab-cabinet').style.display = tab === 'cabinet' ? 'block' : 'none';
    $('tab-history').style.display = tab === 'history' ? 'block' : 'none';
    if (tab === 'cabinet') this.renderTrophyRoomView();
    this.renderHubSubFilters();
  }

  /* ==================== CAREER SETUP ==================== */
  renderCareerSetup() {
    const st = this.state;
    this.renderCountryTabs('career-country-tabs', st.setupCountry, cId => {
      st.setupCountry = cId;
      st.setupSearch = '';
      $('career-search').value = '';
      this.renderCareerSetup();
    });

    const cObj = COUNTRIES[st.setupCountry];
    $('career-tier-seg').querySelectorAll('button').forEach(b => {
      const t = Number(b.dataset.tier);
      const lg = LEAGUES[t === 1 ? cObj.tier1 : cObj.tier2];
      b.textContent = this.formatTierPillLabel(t, lg);
      b.classList.toggle('active', st.setupTier === t);
    });

    const activeLgId = st.setupTier === 1 ? cObj.tier1 : cObj.tier2;
    const activeLg = LEAGUES[activeLgId];
    const q = st.setupSearch.trim().toLowerCase();
    const pool = q
      ? ALL_LEAGUE_ORDER.flatMap(lg => CLUBS_BY_LEAGUE[lg]).filter(t => t.name.toLowerCase().includes(q) || t.abbr.toLowerCase().includes(q))
      : CLUBS_BY_LEAGUE[activeLgId];

    $('career-grid-title').textContent = q
      ? `Resultados de búsqueda (${pool.length})`
      : `2. Elige club · ${activeLg.flag} ${activeLg.name} (${pool.length})`;

    const grid = $('career-team-grid');
    grid.innerHTML = pool.map(t => {
      const badge = this.getInitialEuroBadgeForTeam(t.id);
      return `
        <button class="team-card ${st.setupTeamId === t.id ? 'selected' : ''}" data-id="${t.id}">
          ${createShieldSVG(t, 32)}
          <div class="team-card-info">
            <div class="team-card-name">${t.name}</div>
            <div class="team-card-meta"><span>★ ${t.rating}</span>${badge}</div>
          </div>
        </button>`;
    }).join('');

    grid.querySelectorAll('.team-card').forEach(btn => {
      btn.onclick = () => {
        audio.playClick(600);
        st.setupTeamId = btn.dataset.id;
        const club = TEAM_MAP[st.setupTeamId];
        if (club && LEAGUES[club.league]) {
          st.setupCountry = LEAGUES[club.league].countryId;
          st.setupTier = LEAGUES[club.league].tier;
        }
        this.renderCareerSetup();
      };
    });

    const preview = $('career-selected-preview');
    const confirmBtn = $('btn-confirm-career');
    if (st.setupTeamId && TEAM_MAP[st.setupTeamId]) {
      const t = TEAM_MAP[st.setupTeamId];
      const lg = LEAGUES[t.league];
      const rounds = (lg.teamCount - 1) * (st.setupFmt === 'double' ? 2 : 1);
      preview.innerHTML = `
        ${createShieldSVG(t, 30)}
        <div class="selected-preview-text">
          <div style="font-weight:800;">${t.name}</div>
          <div style="font-size:0.72rem;color:var(--muted);">${lg.flag} ${lg.shortName} · ★${t.rating} · ${rounds} J</div>
        </div>`;
      confirmBtn.disabled = false;
    } else {
      preview.textContent = 'Selecciona tu club para empezar';
      confirmBtn.disabled = true;
    }
  }

  /* ==================== CAREER HUB ==================== */
  renderCareerHub() {
    const c = this.state.career;
    if (!c) { this.renderHome(); return; }
    ensureCareerEventsState(c);
    ensureClubProgressionState(c);
    ensureNationalCupState(c);

    // Banner de Ultimátum de Directiva
    const ultBanner = $('hub-ultimatum-banner');
    if (ultBanner) {
      ultBanner.style.display = (c.boardUltimatum && c.stage !== 'season_end') ? 'flex' : 'none';
    }

    // Banner de evento pendiente (Rueda de prensa / Vestuario / Directiva / Afición)
    const evBanner = $('hub-event-banner');
    const mobPressBtn = $('mob-nav-press');
    if (c.pendingEvent && c.stage !== 'season_end') {
      evBanner.style.display = 'flex';
      $('hub-event-kicker').innerHTML = `<i class="live-beacon"></i> ${c.pendingEvent.badge}`;
      $('hub-event-title').textContent = c.pendingEvent.title;
      mobPressBtn?.classList.add('has-unread');
    } else {
      evBanner.style.display = 'none';
      mobPressBtn?.classList.remove('has-unread');
    }

    const userTable = computeStandings(c.rosters[c.userLeague], c.schedules[c.userLeague]);
    const userIdx = userTable.findIndex(r => r.id === c.userTeamId);
    const userRow = userTable[userIdx];
    const userTeam = getEffectiveClub(c, c.userTeamId);
    const lg = LEAGUES[c.userLeague];
    const zone = getLeagueZoneInfo(c.userLeague, userIdx + 1);
    const seasonLbl = formatSeasonLabel(c.seasonYear);
    const ratingBonus = getClubRatingBonus(c);

    $('hub-user-shield').innerHTML = createShieldSVG(userTeam, 44);
    $('hub-user-name').textContent = ratingBonus > 0 ? `${userTeam.name} (★${userTeam.rating})` : userTeam.name;
    $('hub-user-zone').textContent = `${lg.flag} ${lg.shortName} ${seasonLbl} · ${userIdx + 1}º (${zone.label})`;

    const upgBtn = $('btn-open-club-upgrades');
    if (upgBtn) upgBtn.textContent = `⚡ ${c.clubBudget.toFixed(1)} M€`;
    const cupTabBtn = $('btn-hub-national-cup');
    const cupInfo = NATIONAL_CUPS[lg.countryId];
    if (cupTabBtn && cupInfo) cupTabBtn.textContent = `${cupInfo.icon} ${cupInfo.shortName}`;

    const userEuroId = getClubEuropeanComp(c, c.userTeamId);
    if (userEuroId) {
      const comp = EUROPEAN_COMPETITIONS[userEuroId];
      $('hub-user-euro-badge').innerHTML = `<span class="badge badge-${userEuroId}">${comp.icon} Jugando ${comp.shortName}</span>`;
    } else if (lg.tier === 2) {
      $('hub-user-euro-badge').innerHTML = `<span class="badge badge-tier2">2ª · Objetivo ${LEAGUES[lg.partner].shortName}</span>`;
    } else {
      $('hub-user-euro-badge').innerHTML = '';
    }

    const objEl = $('hub-objective-strip');
    const objText = getClubCareerObjective(c);
    objEl.textContent = objText;
    objEl.className = 'objective-strip';
    if (zone.cls === 'z-champions' || zone.cls === 'z-promo') objEl.classList.add('obj-good');
    else if (zone.cls === 'z-relegation') objEl.classList.add('obj-warn');

    $('stat-pos').textContent = `${userIdx + 1}º`;
    $('stat-pts').textContent = userRow.pts;
    $('stat-record').textContent = `${userRow.g}-${userRow.e}-${userRow.p}`;
    $('stat-gd').textContent = userRow.dg > 0 ? `+${userRow.dg}` : userRow.dg;

    // Medidores de Moral, Afición y Directiva + Buffs activos
    const p = c.clubPulse;
    const pulseCol = v => v >= 75 ? '#22c55e' : v >= 50 ? '#facc15' : '#ef4444';
    $('hub-club-pulse').innerHTML = [
      ['🔥 Moral', p.morale],
      ['🏟️ Afición', p.fans],
      ['💼 Directiva', p.board]
    ].map(([lbl, val]) => `
      <div class="pulse-meter">
        <div class="pulse-meter-head"><span>${lbl}</span><strong style="color:${pulseCol(val)};">${val}</strong></div>
        <div class="pulse-track"><div class="pulse-fill" style="width:${val}%;background:${pulseCol(val)};"></div></div>
      </div>`).join('');

    const buffsEl = $('hub-active-buffs');
    if (c.activeBuffs && c.activeBuffs.length) {
      buffsEl.style.display = 'flex';
      buffsEl.innerHTML = c.activeBuffs.map(b => `<span class="buff-chip">${b.label}</span>`).join('');
    } else {
      buffsEl.style.display = 'none';
      buffsEl.innerHTML = '';
    }

    ensureCareerExtrasState(c);
    const missionsSlot = $('hub-missions-slot');
    if (missionsSlot) missionsSlot.innerHTML = renderMissionsStripHTML(c);

    // Next Match Card
    const nextAction = getNextUserAction(c);
    const card = $('hub-match-card');
    card.className = 'next-match-card';
    const playBtn = $('btn-play-next');
    const summaryBtn = $('btn-view-season-summary');
    const stadiumEl = $('hub-match-stadium');
    const adaptiveEl = $('hub-adaptive-strip');

    const renderMatchup = (home, away) => {
      const hEff = getEffectiveClub(c, home.id) || home;
      const aEff = getEffectiveClub(c, away.id) || away;
      const { homeKit, awayKit } = resolveMatchKits(hEff, aEff);
      const derby = findDerbyInfo(hEff.id, aEff.id);
      const derbyHtml = derby ? `<div style="grid-column:1/-1;text-align:center;"><span class="derby-callout-chip">${derby.badge}</span></div>` : '';
      const rivalId = hEff.id === c.userTeamId ? aEff.id : hEff.id;
      const h2h = c.h2h?.[rivalId];
      const h2hHtml = h2h && h2h.played > 0
        ? `<div style="grid-column:1/-1;text-align:center;"><span class="h2h-callout-chip">⚔️ Cara a cara: ${h2h.wins}G · ${h2h.draws}E · ${h2h.losses}P (Últ: ${h2h.lastScore})</span></div>`
        : '';
      return `
      ${derbyHtml}
      ${h2hHtml}
      <div class="matchup-team">
        <div class="matchup-crest-ring">${createShieldSVG(hEff, 42)}</div>
        <strong>${hEff.name}</strong>
        <span>${hEff.id === c.userTeamId ? 'Local (Tú)' : 'Local'} · ★${hEff.rating}</span>
        <span class="kit-tag-inline">${renderMiniKitSVG(homeKit, 16)} 1ª Eq.</span>
      </div>
      <div class="vs-pill">VS</div>
      <div class="matchup-team">
        <div class="matchup-crest-ring">${createShieldSVG(aEff, 42)}</div>
        <strong>${aEff.name}</strong>
        <span>${aEff.id === c.userTeamId ? 'Visitante (Tú)' : 'Visitante'} · ★${aEff.rating}</span>
        <span class="kit-tag-inline is-away">${renderMiniKitSVG(awayKit, 16)} 2ª Eq.</span>
      </div>`;
    };

    if (nextAction.type === 'season_end') {
      $('hub-comp-badge').textContent = `Fin de Temporada ${seasonLbl}`;
      $('hub-comp-badge').style.color = 'var(--gold)';
      $('hub-round-badge').textContent = 'Resumen Final';
      const champ = TEAM_MAP[c.seasonSummary.leagueChampions[c.userLeague]];
      const uclChamp = TEAM_MAP[c.seasonSummary.euroChampions.ucl];
      $('hub-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(champ, 44)}</div>
          <strong>Campeón ${lg.shortName}: ${champ.name}</strong>
          <span>UCL: ${uclChamp.name} · ${c.seasonSummary.userOutcome}</span>
        </div>`;
      stadiumEl.textContent = '';
      adaptiveEl.style.display = 'none';
      playBtn.style.display = 'none';
      summaryBtn.style.display = 'inline-flex';
    } else if (nextAction.type === 'playoff') {
      card.classList.add('theme-playoff');
      const h = TEAM_MAP[nextAction.homeId];
      const a = TEAM_MAP[nextAction.awayId];
      const rival = nextAction.userSide === 'home' ? a : h;
      $('hub-comp-badge').textContent = `🔥 Playoff Ascenso · ${nextAction.targetLeagueInfo.shortName}`;
      $('hub-comp-badge').style.color = '#facc15';
      $('hub-round-badge').textContent = nextAction.stage === 'playoff_semi' ? 'Semifinal' : 'Gran Final';
      $('hub-next-matchup').innerHTML = renderMatchup(h, a);
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium} · Muerte súbita` : 'Muerte súbita';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, c.difficulty, {
        isKnockout: true, isAway: nextAction.userSide === 'away', competitionTheme: nextAction.leagueId,
        careerMods: getCareerMatchModifiers(c, nextAction.userSide === 'home')
      });
      playBtn.className = 'btn-gold';
      playBtn.textContent = nextAction.stage === 'playoff_semi' ? '🔥 Jugar Semifinal Playoff' : '🏆 Jugar Gran Final Playoff';
      playBtn.style.display = 'inline-flex';
      summaryBtn.style.display = 'none';
    } else if (nextAction.type === 'europe') {
      card.classList.add(`theme-${nextAction.compId}`);
      const h = TEAM_MAP[nextAction.homeId];
      const a = TEAM_MAP[nextAction.awayId];
      const rival = nextAction.userSide === 'home' ? a : h;
      $('hub-comp-badge').textContent = `${nextAction.compInfo.icon} ${nextAction.compInfo.name}`;
      $('hub-comp-badge').style.color = nextAction.compInfo.accent2;
      $('hub-round-badge').textContent = nextAction.groupName
        ? `Grupo ${nextAction.groupName} · ${nextAction.stageLabel.replace('Fase de Grupos · ', '')}`
        : nextAction.stageLabel;
      $('hub-next-matchup').innerHTML = renderMatchup(h, a);
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium}` : '';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, c.difficulty, {
        isKnockout: nextAction.isKnockout, isAway: nextAction.userSide === 'away', competitionTheme: nextAction.compId,
        careerMods: getCareerMatchModifiers(c, nextAction.userSide === 'home')
      });
      playBtn.className = 'btn-ucl';
      playBtn.textContent = `${nextAction.compInfo.icon} Jugar ${nextAction.compInfo.abbr}`;
      playBtn.style.display = 'inline-flex';
      summaryBtn.style.display = 'none';
    } else if (nextAction.type === 'cup') {
      card.classList.add('theme-playoff');
      const h = TEAM_MAP[nextAction.homeId];
      const a = TEAM_MAP[nextAction.awayId];
      const rival = nextAction.userSide === 'home' ? a : h;
      $('hub-comp-badge').textContent = `${nextAction.cupInfo.icon} ${nextAction.cupInfo.name}`;
      $('hub-comp-badge').style.color = '#facc15';
      $('hub-round-badge').textContent = nextAction.stageLabel;
      $('hub-next-matchup').innerHTML = renderMatchup(h, a);
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium} · Eliminatoria a muerte súbita` : 'Eliminatoria a muerte súbita';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, c.difficulty, {
        isKnockout: true, isAway: nextAction.userSide === 'away', competitionTheme: c.userLeague,
        careerMods: getCareerMatchModifiers(c, nextAction.userSide === 'home')
      });
      playBtn.className = 'btn-gold';
      playBtn.textContent = `${nextAction.cupInfo.icon} Jugar ${nextAction.cupInfo.shortName}`;
      playBtn.style.display = 'inline-flex';
      summaryBtn.style.display = 'none';
    } else if (nextAction.type === 'supercup') {
      card.classList.add(nextAction.theme === 'ucl' ? 'theme-ucl' : 'theme-playoff');
      const h = TEAM_MAP[nextAction.homeId];
      const a = TEAM_MAP[nextAction.awayId];
      const rival = nextAction.userSide === 'home' ? a : h;
      $('hub-comp-badge').textContent = `${nextAction.icon} ${nextAction.title}`;
      $('hub-comp-badge').style.color = '#fde047';
      $('hub-round-badge').textContent = 'Final Única · Título';
      $('hub-next-matchup').innerHTML = renderMatchup(h, a);
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium} · Muerte súbita por el título` : 'Muerte súbita por el título';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, c.difficulty, {
        isKnockout: true, isAway: nextAction.userSide === 'away', competitionTheme: nextAction.theme,
        careerMods: getCareerMatchModifiers(c, nextAction.userSide === 'home')
      });
      playBtn.className = 'btn-gold';
      playBtn.textContent = `🏆 Jugar ${nextAction.shortTitle}`;
      playBtn.style.display = 'inline-flex';
      summaryBtn.style.display = 'none';
    } else {
      const h = TEAM_MAP[nextAction.homeId];
      const a = TEAM_MAP[nextAction.awayId];
      const rival = nextAction.userSide === 'home' ? a : h;
      $('hub-comp-badge').textContent = `${lg.flag} ${lg.name}`;
      $('hub-comp-badge').style.color = 'var(--accent)';
      $('hub-round-badge').textContent = `Jornada ${nextAction.roundIndex + 1} / ${nextAction.totalRounds}`;
      $('hub-next-matchup').innerHTML = renderMatchup(h, a);
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium}` : '';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, c.difficulty, {
        isKnockout: false, isAway: nextAction.userSide === 'away', competitionTheme: nextAction.leagueId,
        careerMods: getCareerMatchModifiers(c, nextAction.userSide === 'home')
      });
      playBtn.className = 'btn-primary';
      playBtn.textContent = `⚽ Jugar Jornada ${nextAction.roundIndex + 1}`;
      playBtn.style.display = 'inline-flex';
      summaryBtn.style.display = 'none';
    }

    const hubCabBtn = $('btn-hub-trophy-room');
    if (hubCabBtn) {
      const cnt = this.collectAllManagerCabinetItems().length;
      hubCabBtn.textContent = cnt > 0 ? `🏛️ ${cnt}` : '🏛️';
    }
    this.switchHubTab(this.state.hubTab);
    this.renderStandingsTable();
    this.renderFixturesRound();
    this.renderCareerEuropeTab();
    this.renderPressTab();
    this.renderTrophyRoomView();
    this.renderHistoryTab();
    this.showView('view-career-hub');
  }

  renderHubSubFilters() {
    const tab = this.state.hubTab;
    $('hub-league-controls').style.display = (tab === 'standings' || tab === 'fixtures') ? 'flex' : 'none';
    $('hub-euro-filter').style.display = tab === 'europe' ? 'grid' : 'none';

    this.renderCountryTabs('hub-country-filter', this.state.hubCountryView, cId => {
      this.state.hubCountryView = cId;
      const lgId = this.getActiveHubLeagueId();
      const c = this.state.career;
      this.state.fixturesViewRound = Math.min(c.roundsPlayed[lgId], c.schedules[lgId].length - 1);
      this.renderHubSubFilters();
      this.renderStandingsTable();
      this.renderFixturesRound();
    });

    $('hub-tier-filter').querySelectorAll('button').forEach(b => {
      const t = Number(b.dataset.tier);
      const co = COUNTRIES[this.state.hubCountryView];
      const lg = LEAGUES[t === 1 ? co.tier1 : co.tier2];
      b.textContent = this.formatTierPillLabel(t, lg);
      b.classList.toggle('active', this.state.hubTierView === t);
    });

    $('hub-euro-filter').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.comp === this.state.hubEuroView);
    });
  }

  renderStandingsTable() {
    const c = this.state.career;
    const lgId = this.getActiveHubLeagueId();
    const lg = LEAGUES[lgId];
    const standings = computeStandings(c.rosters[lgId], c.schedules[lgId]);
    const totalR = c.schedules[lgId].length;
    const playedR = c.roundsPlayed[lgId];

    $('standings-league-title').textContent = `${lg.flag} ${lg.name} · J${Math.min(playedR, totalR)}/${totalR}`;
    const tbl = $('standings-table');
    tbl.classList.toggle('table-detailed', this.state.tableDetailed);
    $('btn-toggle-table-mode').textContent = this.state.tableDetailed ? 'Vista compacta' : 'Ver detalle ↔';

    $('standings-body').innerHTML = standings.map((r, i) => {
      const pos = i + 1;
      const z = getLeagueZoneInfo(lgId, pos);
      const isUser = r.id === c.userTeamId;
      const form = getTeamRecentForm(c.schedules[lgId], r.id, 5);
      return `
        <tr class="club-row-clickable ${isUser ? 'user-row' : ''}" data-club-id="${r.id}" title="Ver ficha y cara a cara">
          <td class="col-pos">${z.cls ? `<span class="zone-bar ${z.cls}"></span>` : ''}${pos}</td>
          <td class="col-team">
            <div class="team-cell-flex">${createShieldSVG(r.team, 21)}<span>${r.team.name}</span></div>
          </td>
          <td>${r.pj}</td>
          <td class="col-extra">${r.g}</td>
          <td class="col-extra">${r.e}</td>
          <td class="col-extra">${r.p}</td>
          <td class="col-extra">${r.gf}</td>
          <td class="col-extra">${r.gc}</td>
          <td>${r.dg > 0 ? '+' + r.dg : r.dg}</td>
          <td class="col-form">${renderFormDotsHTML(form)}</td>
          <td class="col-pts"><span class="pts-chip">${r.pts}</span></td>
        </tr>`;
    }).join('');

    $('standings-body').querySelectorAll('tr[data-club-id]').forEach(tr => {
      tr.onclick = () => {
        audio.playClick(560);
        this.openClubProfileModal(tr.dataset.clubId, lgId);
      };
    });

    if (lg.tier === 1) {
      const uclEnd = lg.uclSpots;
      const uelStart = uclEnd + 1;
      const uelEnd = uclEnd + lg.uelSpots;
      const ueclPos = uelEnd + 1;
      const relStart = lg.teamCount - lg.relegationCount + 1;
      $('standings-legend').innerHTML = `
        <span class="legend-item"><span class="legend-dot z-champions"></span>1-${uclEnd} Champions</span>
        <span class="legend-item"><span class="legend-dot z-europa"></span>${uelStart}-${uelEnd} Europa</span>
        <span class="legend-item"><span class="legend-dot z-conference"></span>${ueclPos} Conference</span>
        <span class="legend-item"><span class="legend-dot z-relegation"></span>${relStart}-${lg.teamCount} Descenso</span>`;
    } else {
      const relStart = lg.teamCount - lg.relegationCount + 1;
      $('standings-legend').innerHTML = `
        <span class="legend-item"><span class="legend-dot z-promo"></span>1-2 Ascenso directo</span>
        <span class="legend-item"><span class="legend-dot z-playoff"></span>3-6 Playoff Ascenso</span>
        <span class="legend-item"><span class="legend-dot z-relegation"></span>${relStart}-${lg.teamCount} Zona baja</span>`;
    }
  }

  renderFixturesRound() {
    const c = this.state.career;
    const lgId = this.getActiveHubLeagueId();
    const lg = LEAGUES[lgId];
    const sched = c.schedules[lgId];
    const total = sched.length;
    this.state.fixturesViewRound = Math.max(0, Math.min(this.state.fixturesViewRound, total - 1));
    const r = this.state.fixturesViewRound;

    $('fixtures-round-label').textContent = `${lg.flag} ${lg.shortName} · J${r + 1}/${total}`;
    $('btn-prev-round').disabled = r <= 0;
    $('btn-next-round').disabled = r >= total - 1;

    $('fixtures-list').innerHTML = sched[r].map(m => {
      const h = TEAM_MAP[m.home], a = TEAM_MAP[m.away];
      const isUser = m.home === c.userTeamId || m.away === c.userTeamId;
      return `
        <div class="fixture-item ${isUser ? 'user-fixture' : ''}">
          <div class="fix-team home"><span>${h.name}</span>${createShieldSVG(h, 20)}</div>
          <div class="fix-score">${m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}</div>
          <div class="fix-team away">${createShieldSVG(a, 20)}<span>${a.name}</span></div>
        </div>`;
    }).join('');
  }

  renderEuropeanTournamentHTML(tourney, highlightTeamId, scheduleHint = null) {
    if (!tourney) return '';
    const comp = EUROPEAN_COMPETITIONS[tourney.compId];
    const stage = getTournamentStage(tourney);
    const stageTxt = EURO_STAGE_LABELS[stage] || 'Finalizada';
    const status = getTeamEuropeanStatus(tourney, highlightTeamId);
    const isSixGroups = tourney.groups.length === 6;
    const bestRunners = isSixGroups ? getBestRunnersUpIds(tourney) : new Set();

    let statusStripHtml = '';
    if (status.participating) {
      const stripCls = status.champion || status.alive ? 'obj-good' : 'obj-warn';
      const scheduleLine = scheduleHint && status.alive
        ? (scheduleHint.dueNow
          ? `<div class="objective-strip obj-good">🔥 ¡Noche Europea AHORA! Pulsa el botón superior para disputar ${scheduleHint.stageLabel}</div>`
          : `<div class="objective-strip">📅 Próxima noche UEFA (${scheduleHint.stageLabel}): tras la Jornada ${scheduleHint.triggerRound} de liga (faltan ${scheduleHint.roundsLeft} J)</div>`)
        : '';
      statusStripHtml = `<div class="euro-status-bar"><div class="objective-strip ${stripCls}">${status.label}</div>${scheduleLine}</div>`;
    }

    const champBanner = tourney.champion
      ? `<div class="saved-banner" style="margin:0 0 14px;background:rgba(245,158,11,0.16);border-color:rgba(245,158,11,0.55);">
           <div class="saved-info">
             ${createShieldSVG(TEAM_MAP[tourney.champion], 40)}
             <div class="saved-meta-text">
               <span class="saved-kicker" style="color:#fde047;">Campeón ${comp.abbr}</span>
               <strong>🏆 ${TEAM_MAP[tourney.champion].name}</strong>
               <small>${comp.name}</small>
             </div>
           </div>
         </div>
         ${statusStripHtml}`
      : `<div class="league-banner-row" style="margin-bottom:10px;">
           <div class="league-banner-title">${comp.icon} ${comp.shortName} (${tourney.teams.length} clubes)</div>
           <span class="badge badge-${tourney.compId}">${stageTxt}</span>
         </div>
         ${statusStripHtml}`;

    const groupsHtml = tourney.groups.map(g => {
      const rows = getGroupStandings(g);
      const fixturesHtml = g.rounds.map((rnd, rIdx) =>
        rnd.map(m => {
          const hm = TEAM_MAP[m.home];
          const am = TEAM_MAP[m.away];
          const isUserM = m.home === highlightTeamId || m.away === highlightTeamId;
          return `
            <div class="group-fix-row ${isUserM ? 'is-user' : ''}">
              <span class="gf-j">J${rIdx + 1}</span>
              <span class="gf-home">${hm ? hm.abbr : m.home}</span>
              <span class="gf-sc">${m.played ? `${m.homeGoals}-${m.awayGoals}` : 'vs'}</span>
              <span class="gf-away">${am ? am.abbr : m.away}</span>
            </div>`;
        }).join('')
      ).join('');

      return `
        <div class="group-card">
          <h5>Grupo ${g.name}</h5>
          <div class="table-wrap">
            <table class="standings compact-group">
              <thead><tr><th class="col-pos">#</th><th class="col-team">Club</th><th>PJ</th><th>DG</th><th class="col-pts-h">Pts</th></tr></thead>
              <tbody>
                ${rows.map((r, idx) => {
                  const qualifies = isSixGroups
                    ? (idx === 0 || (idx === 1 && bestRunners.has(r.id)))
                    : idx < 2;
                  return `
                  <tr class="${r.id === highlightTeamId ? 'user-row' : ''}">
                    <td class="col-pos">${qualifies ? `<span class="zone-bar z-champions"></span>` : ''}${idx + 1}</td>
                    <td class="col-team"><div class="team-cell-flex">${createShieldSVG(r.team, 18)}<span>${r.team.name}</span></div></td>
                    <td>${r.pj}</td>
                    <td>${r.dg > 0 ? '+' + r.dg : r.dg}</td>
                    <td class="col-pts"><span class="pts-chip">${r.pts}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="group-fixtures-mini">${fixturesHtml}</div>
        </div>`;
    }).join('');

    const groupRuleText = isSixGroups
      ? 'Fase de Grupos (6 líderes + 2 mejores segundos pasan a Cuartos)'
      : 'Fase de Grupos (Top 2 de cada grupo pasan a Cuartos)';

    return `
      ${champBanner}
      <div class="field-label" style="margin-bottom:6px;">${groupRuleText}</div>
      <div class="euro-groups-grid">${groupsHtml}</div>
      <div class="field-label" style="margin-bottom:6px;">Cuadro Eliminatorio · Muerte Súbita</div>
      ${this.renderSymmetricBracketHTML({
        qf: tourney.qf,
        sf: tourney.sf,
        final: tourney.final,
        champion: tourney.champion,
        highlightTeamId,
        trophyKey: tourney.compId,
        accent: comp.accent
      })}`;
  }

  renderSymmetricBracketHTML({
    r16 = null,
    qf = null,
    sf = null,
    final = null,
    champion = null,
    highlightTeamId = null,
    trophyKey = 'generic',
    accent = '#facc15'
  }) {
    const hasR16 = Array.isArray(r16) && r16.length === 8;
    const r16List = hasR16 ? r16 : null;
    const qfList = Array.isArray(qf) && qf.length === 4 ? qf : [null, null, null, null];
    const sfList = Array.isArray(sf) && sf.length === 2 ? sf : [null, null];
    const champTeam = champion ? TEAM_MAP[champion] : null;

    const renderMatchCard = (m, { isFinal = false } = {}) => {
      if (!m || !TEAM_MAP[m.home] || !TEAM_MAP[m.away]) {
        return `
          <div class="pb-card pb-tbd ${isFinal ? 'pb-card-final' : ''}">
            <div class="pb-row pb-row-tbd"><span class="pb-tbd-dot"></span><span class="pb-tbd-txt">Por definir</span><strong class="pb-score">-</strong></div>
            <div class="pb-row pb-row-tbd"><span class="pb-tbd-dot"></span><span class="pb-tbd-txt">Por definir</span><strong class="pb-score">-</strong></div>
          </div>`;
      }
      const h = TEAM_MAP[m.home];
      const a = TEAM_MAP[m.away];
      const isUser = m.home === highlightTeamId || m.away === highlightTeamId;
      const hWin = m.played && m.winner === m.home;
      const aWin = m.played && m.winner === m.away;
      const hLose = m.played && m.winner && m.winner !== m.home;
      const aLose = m.played && m.winner && m.winner !== m.away;
      const shieldSize = isFinal ? 19 : 16;

      return `
        <div class="pb-card ${isUser ? 'user-fixture' : ''} ${isFinal ? 'pb-card-final' : ''}">
          <div class="pb-row ${hWin ? 'winner' : ''} ${hLose ? 'loser' : ''}" title="${h.name}">
            <div class="pb-team">${createShieldSVG(h, shieldSize)}<span>${h.name}</span></div>
            <strong class="pb-score ${hWin ? 'winner' : ''}">${m.played ? m.homeGoals : '-'}</strong>
          </div>
          <div class="pb-row ${aWin ? 'winner' : ''} ${aLose ? 'loser' : ''}" title="${a.name}">
            <div class="pb-team">${createShieldSVG(a, shieldSize)}<span>${a.name}</span></div>
            <strong class="pb-score ${aWin ? 'winner' : ''}">${m.played ? m.awayGoals : '-'}</strong>
          </div>
        </div>`;
    };

    const renderPair = (mA, mB, { hasIn = false } = {}) => `
      <div class="pb-pair">
        <div class="pb-slot ${hasIn ? 'pb-has-in' : ''}">${renderMatchCard(mA)}</div>
        <div class="pb-slot ${hasIn ? 'pb-has-in' : ''}">${renderMatchCard(mB)}</div>
      </div>`;

    const leftCols = hasR16
      ? `
        <div class="pb-round pb-side-left">
          <div class="pb-round-hdr">Octavos</div>
          <div class="pb-slots">
            ${renderPair(r16List[0], r16List[1])}
            ${renderPair(r16List[2], r16List[3])}
          </div>
        </div>
        <div class="pb-round pb-side-left">
          <div class="pb-round-hdr">Cuartos</div>
          <div class="pb-slots">
            ${renderPair(qfList[0], qfList[1], { hasIn: true })}
          </div>
        </div>
        <div class="pb-round pb-side-left">
          <div class="pb-round-hdr">Semifinal</div>
          <div class="pb-slots">
            <div class="pb-slot pb-has-in pb-to-final">${renderMatchCard(sfList[0])}</div>
          </div>
        </div>`
      : `
        <div class="pb-round pb-side-left">
          <div class="pb-round-hdr">Cuartos</div>
          <div class="pb-slots">
            ${renderPair(qfList[0], qfList[1])}
          </div>
        </div>
        <div class="pb-round pb-side-left">
          <div class="pb-round-hdr">Semifinal</div>
          <div class="pb-slots">
            <div class="pb-slot pb-has-in pb-to-final">${renderMatchCard(sfList[0])}</div>
          </div>
        </div>`;

    const rightCols = hasR16
      ? `
        <div class="pb-round pb-side-right">
          <div class="pb-round-hdr">Semifinal</div>
          <div class="pb-slots">
            <div class="pb-slot pb-has-in pb-to-final">${renderMatchCard(sfList[1])}</div>
          </div>
        </div>
        <div class="pb-round pb-side-right">
          <div class="pb-round-hdr">Cuartos</div>
          <div class="pb-slots">
            ${renderPair(qfList[2], qfList[3], { hasIn: true })}
          </div>
        </div>
        <div class="pb-round pb-side-right">
          <div class="pb-round-hdr">Octavos</div>
          <div class="pb-slots">
            ${renderPair(r16List[4], r16List[5])}
            ${renderPair(r16List[6], r16List[7])}
          </div>
        </div>`
      : `
        <div class="pb-round pb-side-right">
          <div class="pb-round-hdr">Semifinal</div>
          <div class="pb-slots">
            <div class="pb-slot pb-has-in pb-to-final">${renderMatchCard(sfList[1])}</div>
          </div>
        </div>
        <div class="pb-round pb-side-right">
          <div class="pb-round-hdr">Cuartos</div>
          <div class="pb-slots">
            ${renderPair(qfList[2], qfList[3])}
          </div>
        </div>`;

    const champBadgeHtml = champTeam
      ? `<div class="pb-champ-pill">${createShieldSVG(champTeam, 18)}<span>🏆 ${champTeam.name}</span></div>`
      : '';

    return `
      <div class="pro-bracket-shell" style="--pb-accent:${accent};">
        <div class="pb-nav-bar">
          <button type="button" class="pb-nav-btn" data-bracket-jump="left">◀ Lado Izq.</button>
          <button type="button" class="pb-nav-btn pb-nav-center" data-bracket-jump="center">🏆 Gran Final</button>
          <button type="button" class="pb-nav-btn" data-bracket-jump="right">Lado Der. ▶</button>
        </div>
        <div class="pro-bracket-scroll">
          <div class="pro-bracket ${hasR16 ? 'pb-cols-7' : 'pb-cols-5'}">
            ${leftCols}
            <div class="pb-round pb-final-col">
              <div class="pb-round-hdr pb-final-hdr">🏆 Gran Final</div>
              <div class="pb-slots pb-final-slots">
                <div class="pb-final-stage">
                  <div class="pb-trophy-glow">
                    ${createTrophySVG(trophyKey, { team: champTeam, size: 70 })}
                  </div>
                  <div class="pb-final-card-wrap">
                    ${renderMatchCard(final, { isFinal: true })}
                  </div>
                  ${champBadgeHtml}
                </div>
              </div>
            </div>
            ${rightCols}
          </div>
        </div>
      </div>`;
  }

  renderNationalCupHTML(cup, highlightTeamId) {
    if (!cup) return '';
    const cupInfo = NATIONAL_CUPS[cup.countryId];
    const stage = getNationalCupStage(cup);
    const stageTxt = CUP_STAGE_LABELS[stage] || 'Finalizada';
    const status = getTeamNationalCupStatus(cup, highlightTeamId);

    const statusHtml = status.participating
      ? `<div class="objective-strip ${status.champion || status.alive ? 'obj-good' : 'obj-warn'}" style="margin-bottom:12px;">${status.label}</div>`
      : '';

    const champBanner = cup.champion
      ? `<div class="saved-banner" style="margin:0 0 14px;background:rgba(245,158,11,0.16);border-color:rgba(245,158,11,0.55);">
           <div class="saved-info">
             ${createShieldSVG(TEAM_MAP[cup.champion], 40)}
             <div class="saved-meta-text">
               <span class="saved-kicker" style="color:#fde047;">Campeón ${cupInfo.shortName}</span>
               <strong>🏆 ${TEAM_MAP[cup.champion].name}</strong>
               <small>${cupInfo.flag} ${cupInfo.name} · Clasificado a Europa League</small>
             </div>
           </div>
         </div>${statusHtml}`
      : `<div class="league-banner-row" style="margin-bottom:10px;">
           <div class="league-banner-title">${cupInfo.icon} ${cupInfo.name} (1ª y 2ª Div.)</div>
           <span class="badge badge-uel">${stageTxt}</span>
         </div>${statusHtml}`;

    return `
      ${champBanner}
      <div class="field-label" style="margin-bottom:6px;">Cuadro a Partido Único · Muerte Súbita (Campeón → Europa League)</div>
      ${this.renderSymmetricBracketHTML({
        r16: cup.r16,
        qf: cup.qf,
        sf: cup.sf,
        final: cup.final,
        champion: cup.champion,
        highlightTeamId,
        trophyKey: cupInfo.id,
        accent: cupInfo.accent
      })}`;
  }

  renderCareerEuropeTab() {
    const c = this.state.career;
    if (!c) return;
    if (this.state.hubEuroView === 'national_cup') {
      ensureNationalCupState(c);
      $('career-europe-content').innerHTML = this.renderNationalCupHTML(c.nationalCup, c.userTeamId);
      return;
    }
    const tourney = c.europe[this.state.hubEuroView];
    const hint = getClubEuropeanComp(c, c.userTeamId) === this.state.hubEuroView
      ? getNextEuropeanScheduleHint(c)
      : null;
    $('career-europe-content').innerHTML = this.renderEuropeanTournamentHTML(tourney, c.userTeamId, hint);
  }

  /* ==================== MEJORAS DEL CLUB & LOGROS ==================== */
  grantAchievement(id) {
    const unlocked = unlockAchievement(id);
    if (unlocked) {
      audio.playPerfectLock();
      pushProfileToCloud();
      this.showToast(`🏅 Logro: ${unlocked.icon} ${unlocked.title}`);
    }
  }

  evaluateMatchAchievements(ctx, result, uGoals, cGoals) {
    const won = uGoals > cGoals;
    const st = result.stats || {};
    if (st.panenkaGoals > 0) this.grantAchievement('panenka_master');
    if (st.paradinhaGoals > 0) this.grantAchievement('paradinha_pro');
    if (st.topCorners > 0) this.grantAchievement('top_corner_sniper');
    if (st.userSaves >= 3) this.grantAchievement('wall_keeper');
    if (won) {
      this.grantAchievement('first_win');
      if (ctx.difficulty === 'legend') this.grantAchievement('legend_win');
      if (result.derbyInfo) this.grantAchievement('derby_hero');
      const userT = ctx.userSide === 'home' ? ctx.homeTeam : ctx.awayTeam;
      const rivalT = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      if (rivalT && userT && (rivalT.rating - userT.rating) >= 8) {
        this.grantAchievement('giant_killer');
      }
    }
  }

  renderClubUpgradesModal() {
    const c = this.state.career;
    if (!c) return;
    ensureClubProgressionState(c);
    const eff = getEffectiveClub(c, c.userTeamId);
    const bonus = getClubRatingBonus(c);

    $('upgrades-modal-title').textContent = `${eff.name} · ★${eff.rating}${bonus > 0 ? ` (+${bonus})` : ''}`;
    $('upgrades-modal-sub').innerHTML = `Presupuesto disponible: <strong style="color:#facc15;">${c.clubBudget.toFixed(1)} M€</strong> · Gana partidos, copas y rondas europeas para hacer crecer a tu club.`;

    const list = $('upgrades-list');
    list.innerHTML = CLUB_UPGRADE_CATALOG.map(def => {
      const cur = c.clubUpgrades[def.id] || 0;
      const maxed = cur >= def.maxLevel;
      const cost = getUpgradeCost(def, cur);
      const canBuy = !maxed && c.clubBudget >= cost;
      const pips = Array.from({ length: def.maxLevel }, (_, i) =>
        `<span class="upgrade-pip ${i < cur ? 'filled' : ''}"></span>`
      ).join('');
      return `
        <div class="upgrade-card">
          <div class="upgrade-info">
            <strong>${def.icon} ${def.name} (Nv. ${cur}/${def.maxLevel})</strong>
            <small>${def.desc}</small>
            <div class="upgrade-pips">${pips}</div>
          </div>
          <button type="button" class="${maxed ? 'btn-ghost' : 'btn-gold'} btn-compact" data-upg="${def.id}" ${canBuy ? '' : 'disabled'}>
            ${maxed ? '✓ Máx' : `${cost.toFixed(1)} M€`}
          </button>
        </div>`;
    }).join('');

    list.querySelectorAll('[data-upg]').forEach(btn => {
      btn.onclick = () => {
        const res = purchaseClubUpgrade(c, btn.dataset.upg);
        if (!res.ok) {
          this.showToast(res.reason);
          return;
        }
        audio.playPerfectLock();
        this.grantAchievement('club_upgrade');
        autoSaveCareer(c);
        this.renderClubUpgradesModal();
        this.renderCareerHub();
        this.showToast(`⚡ ${res.def.name} Nv.${res.newLevel} · Tu club sube a ★${res.newRating}`);
      };
    });
    this.renderSpecialistsTab();
    this.renderSpecialistMarketTab();
    this.renderStadiumCustomTab();
  }

  openClubProfileModal(teamId, leagueId) {
    const c = this.state.career;
    if (!c) return;
    ensureCareerExtrasState(c);
    const club = getEffectiveClub(c, teamId) || TEAM_MAP[teamId];
    if (!club) return;
    const lg = LEAGUES[leagueId] || LEAGUES[club.league];
    const table = computeStandings(c.rosters[leagueId], c.schedules[leagueId]);
    const idx = table.findIndex(r => r.id === teamId);
    const row = table[idx];
    const form = getTeamRecentForm(c.schedules[leagueId], teamId, 5);
    const isUser = teamId === c.userTeamId;
    const h2h = !isUser ? c.h2h?.[teamId] : null;
    const euroComp = getClubEuropeanComp(c, teamId);

    // Títulos ganados por este club en el historial de esta carrera
    const clubTrophies = [];
    (c.history || []).forEach(h => {
      Object.entries(h.leagueChampions || {}).forEach(([lgK, champId]) => {
        if (champId === teamId) clubTrophies.push(`${LEAGUES[lgK]?.shortName || lgK} ${h.season}`);
      });
      Object.entries(h.euroChampions || {}).forEach(([eK, champId]) => {
        if (champId === teamId) clubTrophies.push(`${EUROPEAN_COMPETITIONS[eK]?.abbr || eK} ${h.season}`);
      });
      if (h.cupChampion === teamId) clubTrophies.push(`Copa ${h.season}`);
    });

    const h2hBlock = isUser
      ? `<div class="saves-cloud-bar connected" style="margin-top:10px;">🏆 Este es tu club actual en Modo Carrera.</div>`
      : h2h && h2h.played > 0
        ? `<div class="club-h2h-box">
             <div class="field-label" style="margin-bottom:6px;">⚔️ Tu Historial Cara a Cara vs ${club.abbr}</div>
             <div class="club-stats-mini" style="margin-bottom:6px;">
               <div class="stat-pill"><strong style="color:#86efac;">${h2h.wins}</strong><span>Victorias</span></div>
               <div class="stat-pill"><strong style="color:#fde047;">${h2h.draws}</strong><span>Empates</span></div>
               <div class="stat-pill"><strong style="color:#fca5a5;">${h2h.losses}</strong><span>Derrotas</span></div>
               <div class="stat-pill"><strong>${h2h.gf}-${h2h.ga}</strong><span>Goles</span></div>
             </div>
             <small style="color:var(--muted);font-size:0.74rem;">Último enfrentamiento: <strong style="color:#fff;">${h2h.lastScore}</strong>${h2h.lastComp ? ` · ${h2h.lastComp}` : ''}</small>
           </div>`
        : `<div class="saves-cloud-bar" style="margin-top:10px;">⚔️ Aún no te has enfrentado a ${club.name} en esta carrera.</div>`;

    $('club-profile-body').innerHTML = `
      <div class="event-modal-badge">${lg ? `${lg.flag} ${lg.name.toUpperCase()}` : '🏟️ FICHA DE CLUB'}</div>
      <div class="club-profile-hero">
        <div class="matchup-crest-ring">${createShieldSVG(club, 46)}</div>
        <div class="club-profile-meta">
          <h3 style="margin:0;text-align:left;">${club.name}</h3>
          <small>🏟️ ${club.stadium || 'Estadio'} · Valoración <strong style="color:#fde047;">★${club.rating}</strong></small>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
            ${row ? `<span class="hm-pill hm-pill-fire">${idx + 1}º · ${row.pts} pts (${row.g}G-${row.e}E-${row.p}P)</span>` : ''}
            ${euroComp ? `<span class="badge badge-${euroComp}">${EUROPEAN_COMPETITIONS[euroComp].icon} ${EUROPEAN_COMPETITIONS[euroComp].abbr}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="club-profile-row">
        <span class="field-label" style="margin:0;">📈 Racha Últimos 5 Partidos</span>
        ${renderFormDotsHTML(form)}
      </div>
      ${h2hBlock}
      ${clubTrophies.length ? `<div class="club-profile-trophies"><span class="field-label" style="margin-bottom:4px;">🏅 Títulos en esta Carrera</span><div class="hm-totals-pills">${clubTrophies.slice(0, 6).map(t => `<span class="hm-pill hm-pill-gold">🏆 ${t}</span>`).join('')}</div></div>` : ''}
    `;
    $('modal-club-profile').classList.add('open');
  }

  renderStadiumCustomTab() {
    const c = this.state.career;
    if (!c) return;
    ensureCareerExtrasState(c);
    const sc = c.stadiumCustom;
    const hasTrophy = hasAnyCareerTrophy(c);

    const renderGroup = (elId, items, activeId, key, checkLocked = null) => {
      const el = $(elId);
      if (!el) return;
      el.innerHTML = items.map(it => {
        const locked = checkLocked ? checkLocked(it) : false;
        const active = !locked && activeId === it.id;
        return `
          <button type="button" class="stadium-opt-card ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-st-key="${key}" data-st-val="${it.id}">
            <span class="st-opt-ico">${locked ? '🔒' : it.icon}</span>
            <div class="st-opt-copy">
              <strong>${it.name}${active ? ' ✓' : ''}</strong>
              <small>${it.desc}</small>
            </div>
          </button>`;
      }).join('');
      el.querySelectorAll('.stadium-opt-card').forEach(btn => {
        btn.onclick = () => {
          const item = items.find(x => x.id === btn.dataset.stVal);
          if (checkLocked && checkLocked(item)) {
            this.showToast('🔒 Gana al menos 1 título en Carrera para desbloquear la Red de Oro');
            return;
          }
          c.stadiumCustom[key] = item.id;
          audio.playPerfectLock();
          autoSaveCareer(c);
          this.renderStadiumCustomTab();
          this.showToast(`${item.icon} Estadio actualizado: ${item.name}`);
        };
      });
    };

    renderGroup('stadium-turf-list', TURF_PATTERNS, sc.turfPattern, 'turfPattern');
    renderGroup('stadium-net-list', NET_STYLES, sc.netStyle, 'netStyle', it => Boolean(it.requiresTrophy && !hasTrophy));
    renderGroup('stadium-show-list', HOME_SHOW_OPTIONS, sc.homeShow, 'homeShow');
  }

  renderSpecialistsTab() {
    const c = this.state.career;
    if (!c) return;
    ensureSpecialistCareerState(c);
    const specs = getClubSpecialists(c.userTeamId, c.specialistOrder, c);
    const list = $('specialists-list');
    if (!list) return;
    list.innerHTML = specs.map((sp, idx) => {
      const pct = sp.stats.shots > 0 ? Math.round((sp.stats.goals / sp.stats.shots) * 100) : null;
      const statsStr = sp.stats.shots > 0 ? `${sp.stats.goals}/${sp.stats.shots} goles (${pct}%)` : 'Sin tiros registrados';
      const formCls = sp.form.id === 'hot' ? 'form-hot' : sp.form.id === 'cold' ? 'form-cold' : '';
      const barCol = pct === null ? 'rgba(255,255,255,0.2)' : pct >= 75 ? 'linear-gradient(90deg,#f59e0b,#ff4d1c)' : pct >= 50 ? '#38bdf8' : '#ef4444';
      return `
      <div class="upgrade-card specialist-card ${sp.isStar ? 'market-star-card' : ''}">
        <div class="spec-card-left">
          <div class="spec-num-badge ${sp.isStar ? 'is-star' : ''}">#${sp.number}</div>
          <div class="upgrade-info">
            <div class="spec-title-line">
              <strong>${idx + 1}º · ${sp.name}</strong>
              ${sp.isStar ? '<span class="spec-star-tag">⭐ ESTRELLA</span>' : ''}
              <span class="spec-form-pill ${formCls}">${sp.form.icon} ${sp.form.label}</span>
            </div>
            <small>${sp.trait.icon} <strong>${sp.trait.label}:</strong> ${sp.starData?.desc || sp.trait.desc}</small>
            <div class="spec-stat-line">
              <span>📊 ${statsStr}</span>
              <div class="pulse-track" style="flex:1;max-width:110px;"><div class="pulse-fill" style="width:${pct ?? 0}%;background:${barCol};"></div></div>
            </div>
          </div>
        </div>
        <div class="spec-order-btns">
          <button type="button" class="btn-ghost btn-compact" data-sp-up="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Subir turno">⬆</button>
          <button type="button" class="btn-ghost btn-compact" data-sp-dn="${idx}" ${idx === 4 ? 'disabled' : ''} aria-label="Bajar turno">⬇</button>
        </div>
      </div>`;
    }).join('');

    list.querySelectorAll('[data-sp-up]').forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.dataset.spUp);
        if (i <= 0) return;
        [c.specialistOrder[i - 1], c.specialistOrder[i]] = [c.specialistOrder[i], c.specialistOrder[i - 1]];
        audio.playClick(560);
        autoSaveCareer(c);
        this.renderSpecialistsTab();
      };
    });
    list.querySelectorAll('[data-sp-dn]').forEach(btn => {
      btn.onclick = () => {
        const i = Number(btn.dataset.spDn);
        if (i >= 4) return;
        [c.specialistOrder[i + 1], c.specialistOrder[i]] = [c.specialistOrder[i], c.specialistOrder[i + 1]];
        audio.playClick(520);
        autoSaveCareer(c);
        this.renderSpecialistsTab();
      };
    });
  }

  renderSpecialistMarketTab() {
    const c = this.state.career;
    if (!c) return;
    ensureSpecialistCareerState(c);
    const gkList = $('keeper-market-list');
    const spList = $('specialist-market-list');
    if (gkList) {
      gkList.innerHTML = KEEPER_SPECIALISTS_MARKET.map(gk => {
        const owned = c.signedKeeper?.id === gk.id;
        const canBuy = !owned && (c.clubBudget || 0) >= gk.cost;
        return `
          <div class="upgrade-card market-star-card ${owned ? 'is-owned' : ''}">
            <div class="spec-card-left">
              <div class="spec-num-badge is-star">${gk.icon}</div>
              <div class="upgrade-info">
                <div class="spec-title-line">
                  <strong>${gk.name}</strong>
                  ${owned ? '<span class="spec-star-tag">✓ TITULAR</span>' : `<span class="spec-form-pill form-hot">+${gk.ratingBonus}★ Club</span>`}
                </div>
                <small>${gk.desc}</small>
              </div>
            </div>
            <button type="button" class="${owned ? 'btn-ghost' : 'btn-gold'} btn-compact" data-buy-gk="${gk.id}" ${canBuy ? '' : 'disabled'}>
              ${owned ? '✓ Fichado' : `${gk.cost.toFixed(1)} M€`}
            </button>
          </div>`;
      }).join('');
      gkList.querySelectorAll('[data-buy-gk]').forEach(btn => {
        btn.onclick = () => {
          const res = signMarketKeeper(c, btn.dataset.buyGk);
          if (!res.ok) { this.showToast(res.reason); return; }
          audio.playTrophyFanfare();
          autoSaveCareer(c);
          this.renderClubUpgradesModal();
          this.renderCareerHub();
          this.showToast(`🧤 ¡${res.def.name} ficha como portero parapenaltis!`);
        };
      });
    }
    if (spList) {
      const signedIds = new Set(Object.values(c.signedSpecialists || {}).filter(Boolean).map(s => s.id));
      spList.innerHTML = STAR_SPECIALISTS_MARKET.map((sp, idx) => {
        const owned = signedIds.has(sp.id);
        const canBuy = !owned && (c.clubBudget || 0) >= sp.cost;
        const targetSlot = idx % 5;
        return `
          <div class="upgrade-card market-star-card ${owned ? 'is-owned' : ''}">
            <div class="spec-card-left">
              <div class="spec-num-badge is-star">#${sp.number}</div>
              <div class="upgrade-info">
                <div class="spec-title-line">
                  <strong>${sp.name}</strong>
                  <span class="spec-star-tag">Turno ${targetSlot + 1}º</span>
                </div>
                <small>${sp.desc}</small>
              </div>
            </div>
            <button type="button" class="${owned ? 'btn-ghost' : 'btn-gold'} btn-compact" data-buy-sp="${sp.id}" data-buy-slot="${targetSlot}" ${canBuy ? '' : 'disabled'}>
              ${owned ? '✓ En plantilla' : `${sp.cost.toFixed(1)} M€`}
            </button>
          </div>`;
      }).join('');
      spList.querySelectorAll('[data-buy-sp]').forEach(btn => {
        btn.onclick = () => {
          const res = signMarketSpecialist(c, btn.dataset.buySp, Number(btn.dataset.buySlot));
          if (!res.ok) { this.showToast(res.reason); return; }
          audio.playPerfectLock();
          autoSaveCareer(c);
          this.renderClubUpgradesModal();
          this.renderCareerHub();
          this.showToast(`⭐ ¡${res.def.name} se une a tus 5 lanzadores!`);
        };
      });
    }
  }

  renderAchievementsModal() {
    const unlocked = getUnlockedAchievements();
    const count = Object.keys(unlocked).length;
    $('ach-modal-sub').textContent = `${count} / ${ACHIEVEMENTS_CATALOG.length} logros conseguidos`;
    $('achievements-list').innerHTML = ACHIEVEMENTS_CATALOG.map(a => {
      const isOk = Boolean(unlocked[a.id]);
      return `
        <div class="ach-card ${isOk ? 'unlocked' : ''}">
          <span class="ach-ico">${isOk ? a.icon : '🔒'}</span>
          <div>
            <strong>${a.title}</strong>
            <small>${a.desc}</small>
          </div>
        </div>`;
    }).join('');
    this.renderCosmeticsTab();
    const hmSlot = $('vitrina-heatmap-slot');
    if (hmSlot) hmSlot.innerHTML = renderHeatmapCardHTML();
  }

  renderCosmeticsTab() {
    const eq = getEquippedCosmetics();
    const renderList = (elId, skins, kind) => {
      const el = $(elId);
      if (!el) return;
      el.innerHTML = skins.map(s => {
        const ok = isCosmeticUnlocked(s);
        const active = eq[kind] === s.id;
        return `
          <div class="ach-card skin-card ${ok ? 'unlocked' : ''} ${active ? 'equipped' : ''}" data-skin-kind="${kind}" data-skin-id="${s.id}">
            <span class="ach-ico">${ok ? s.icon : '🔒'}</span>
            <div>
              <strong>${s.name}${active ? ' ✓' : ''}</strong>
              <small>${ok ? (active ? 'Equipado' : 'Pulsa para equipar') : s.unlockDesc}</small>
            </div>
          </div>`;
      }).join('');
      el.querySelectorAll('.skin-card').forEach(card => {
        card.onclick = () => {
          const skin = skins.find(x => x.id === card.dataset.skinId);
          if (!skin || !isCosmeticUnlocked(skin)) {
            this.showToast(`🔒 ${skin?.unlockDesc || 'Bloqueado'}`);
            return;
          }
          setEquippedCosmetic(kind, skin.id);
          pushProfileToCloud();
          audio.playPerfectLock();
          this.renderCosmeticsTab();
          this.showToast(`${skin.icon} ${skin.name} equipado`);
        };
      });
    };
    renderList('ball-skins-list', BALL_SKINS, 'ball');
    renderList('glove-skins-list', GLOVE_SKINS, 'gloves');
  }

  /* ==================== RETO DIARIO Y MOMENTOS DE LEYENDA ==================== */
  renderChallengesView() {
    const daily = getDailyChallenge();
    const dailyRec = getDailyChallengeRecord()[daily.dateKey];
    $('daily-date-kicker').textContent = `Reto Oficial del Día · ${daily.dateKey}`;

    const weatherLbl = daily.atmosphere === 'snow' ? '❄️ Nieve'
      : daily.atmosphere === 'drizzle' ? '🌧️ Lluvia'
        : daily.atmosphere === 'ucl_starlight' ? '⭐ Noche UCL' : '🌙 Noche';
    const windLbl = daily.windSpeed ? `💨 ${Math.abs(daily.windSpeed)} km/h ${daily.windSpeed > 0 ? '→' : '←'}` : 'Calma';

    $('daily-challenge-card').innerHTML = `
      <div class="next-match-card theme-${daily.competitionTheme === 'ucl' ? 'ucl' : 'playoff'}" style="margin:0;">
        <div class="match-card-head">
          <span class="match-comp-pill" style="color:#fde047;">🌍 Reto Diario · ${daily.difficulty === 'legend' ? 'Leyenda' : 'Pro'}</span>
          <span class="match-round-pill">${weatherLbl} · ${windLbl}</span>
        </div>
        <div class="matchup-row">
          <div class="matchup-team">
            <div class="matchup-crest-ring">${createShieldSVG(daily.userTeam, 42)}</div>
            <strong>${daily.userTeam.name}</strong>
            <span>Tú · ★${daily.userTeam.rating}</span>
          </div>
          <div class="vs-pill">VS</div>
          <div class="matchup-team">
            <div class="matchup-crest-ring">${createShieldSVG(daily.rivalTeam, 42)}</div>
            <strong>${daily.rivalTeam.name}</strong>
            <span>Rival · ★${daily.rivalTeam.rating}</span>
          </div>
        </div>
        ${dailyRec ? `<div class="objective-strip ${dailyRec.won ? 'obj-good' : 'obj-warn'}" style="margin:8px 0;">${dailyRec.won ? `✅ Superado hoy (${dailyRec.scoreStr}) · ${dailyRec.points} pts` : `Último intento hoy: ${dailyRec.scoreStr} · ¡Vuelve a intentarlo!`}</div>` : ''}
        <button class="btn-gold" id="btn-play-daily-challenge" style="width:100%;">🌍 Jugar Reto de Hoy</button>
      </div>`;

    $('btn-play-daily-challenge').onclick = () => {
      this.launchMatch({
        source: 'daily',
        mode: 'knockout',
        homeTeam: daily.userTeam,
        awayTeam: daily.rivalTeam,
        userSide: 'home',
        competitionTheme: daily.competitionTheme,
        matchLabel: daily.label,
        difficulty: daily.difficulty,
        forcedAtmosphere: daily.atmosphere,
        forcedWind: daily.windSpeed,
        dailyDateKey: daily.dateKey
      });
    };

    const doneMap = getCompletedLegends();
    const doneCount = Object.keys(doneMap).length;
    $('legends-progress-badge').textContent = `${doneCount} / ${LEGEND_SCENARIOS.length}`;
    $('legends-grid').innerHTML = LEGEND_SCENARIOS.map(sc => {
      const done = Boolean(doneMap[sc.id]);
      const h = TEAM_MAP[sc.homeId];
      const a = TEAM_MAP[sc.awayId];
      return `
        <div class="legend-card ${done ? 'completed' : ''}">
          <div>
            <div class="legend-head">
              <span class="badge ${done ? 'badge-uecl' : 'badge-ucl'}">${done ? '✅ COMPLETADO' : sc.badge}</span>
              <span style="font-size:1.15rem;">${sc.icon}</span>
            </div>
            <h4>${sc.title}</h4>
            <p>${sc.subtitle}</p>
            <div style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:0.75rem;font-weight:800;">
              ${createShieldSVG(h, 20)} <span>${h.abbr}</span>
              <span style="color:var(--muted);">vs</span>
              ${createShieldSVG(a, 20)} <span>${a.abbr}</span>
            </div>
          </div>
          <button type="button" class="${done ? 'btn-secondary' : 'btn-primary'} btn-compact" data-legend="${sc.id}" style="width:100%;">
            ${done ? '🔄 Rejugar Escenario' : '⚡ Aceptar Desafío →'}
          </button>
        </div>`;
    }).join('');

    $('legends-grid').querySelectorAll('[data-legend]').forEach(btn => {
      btn.onclick = () => {
        const sc = LEGEND_SCENARIOS.find(x => x.id === btn.dataset.legend);
        if (!sc) return;
        this.launchMatch({
          source: 'legend',
          legendId: sc.id,
          legendTitle: sc.title,
          mode: 'knockout',
          homeTeam: TEAM_MAP[sc.homeId],
          awayTeam: TEAM_MAP[sc.awayId],
          userSide: sc.userSide,
          competitionTheme: sc.competitionTheme,
          matchLabel: `${sc.icon} ${sc.title}`,
          difficulty: sc.difficulty,
          forcedAtmosphere: sc.atmosphere,
          forcedWind: sc.windSpeed,
          ruleFlags: sc.ruleFlags || null,
          initialState: sc.initialState || null
        });
      };
    });

    this.showView('view-challenges');
  }

  async renderSurvivalLeaderboard() {
    const el = $('survival-leaderboard-list');
    if (!el) return;
    const renderRows = rows => {
      el.innerHTML = rows.map((r, idx) => {
        const t = TEAM_MAP[r.teamId] || TEAM_MAP.rma;
        return `
          <div class="lb-row ${r.isYou ? 'is-you' : ''}">
            <div class="lb-left">
              <span class="lb-rank">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}</span>
              ${createShieldSVG(t, 20)}
              <strong>${r.name}</strong>
              <span style="font-size:0.7rem;color:var(--muted);">${t.abbr}</span>
            </div>
            <span class="pts-chip">${r.streak}G</span>
          </div>`;
      }).join('');
    };
    renderRows(getMergedLeaderboard([]));
    const cloudRows = await cloudService.fetchGlobalLeaderboard();
    if (cloudRows && cloudRows.length) {
      renderRows(getMergedLeaderboard(cloudRows));
    }
  }

  /* ==================== MODO SUPERVIVENCIA ==================== */
  pickNextSurvivalRival(userTeamId, streak) {
    const pool = Object.values(TEAM_MAP).filter(t => t.id !== userTeamId);
    let minR = 70, maxR = 76;
    if (streak >= 6) { minR = 87; maxR = 92; }
    else if (streak >= 4) { minR = 83; maxR = 88; }
    else if (streak >= 2) { minR = 77; maxR = 83; }
    const tier = pool.filter(t => t.rating >= minR && t.rating <= maxR);
    const list = tier.length ? tier : pool;
    return list[Math.floor(Math.random() * list.length)].id;
  }

  startSurvivalRun(teamId) {
    const rivalId = this.pickNextSurvivalRival(teamId, 0);
    this.state.survivalRun = {
      userTeamId: teamId,
      streak: 0,
      lives: 3,
      nextRivalId: rivalId,
      difficulty: 'normal',
      over: false
    };
    this.renderSurvivalView();
  }

  renderSurvivalView() {
    const st = this.state;
    const run = st.survivalRun;
    const best = getSurvivalBest();
    $('survival-best-strip').textContent = `🏆 Tu mejor racha histórica: ${best} ${best === 1 ? 'victoria' : 'victorias'}`;

    if (!run) {
      $('survival-setup-card').style.display = 'block';
      $('survival-run-panel').style.display = 'none';

      this.renderAllLeagueTabs('survival-league-tabs', st.survivalLeague, true, lg => {
        st.survivalLeague = lg;
        st.survivalSearch = '';
        $('survival-search').value = '';
        this.renderSurvivalView();
      });

      const q = st.survivalSearch.trim().toLowerCase();
      const pool = q
        ? Object.values(TEAM_MAP).filter(t => t.name.toLowerCase().includes(q) || t.abbr.toLowerCase().includes(q))
        : CLUBS_BY_LEAGUE[st.survivalLeague] || [];

      const grid = $('survival-team-grid');
      grid.innerHTML = pool.map(t => `
        <button class="team-card ${st.survivalTeamId === t.id ? 'selected' : ''}" data-id="${t.id}">
          ${createShieldSVG(t, 28)}
          <div class="team-card-info"><div class="team-card-name">${t.name}</div><div class="team-card-meta"><span>${t.abbr}</span><span>★ ${t.rating}</span></div></div>
        </button>`).join('');
      grid.querySelectorAll('.team-card').forEach(b => {
        b.onclick = () => { audio.playClick(580); st.survivalTeamId = b.dataset.id; this.renderSurvivalView(); };
      });
      this.renderSurvivalLeaderboard();
    } else {
      $('survival-setup-card').style.display = 'none';
      $('survival-run-panel').style.display = 'grid';

      const userTeam = TEAM_MAP[run.userTeamId];
      const rival = TEAM_MAP[run.nextRivalId];
      const hearts = '❤️'.repeat(run.lives) + '🖤'.repeat(Math.max(0, 3 - run.lives));
      const diffLbl = run.difficulty === 'legend' ? 'Leyenda' : run.difficulty === 'pro' ? 'Pro' : 'Normal';

      $('survival-user-shield').innerHTML = createShieldSVG(userTeam, 42);
      $('survival-user-name').textContent = userTeam.name;
      $('survival-run-meta').textContent = run.over ? '¡Racha terminada!' : `Siguiente rival: ★${rival.rating}`;
      $('surv-stat-streak').textContent = run.streak;
      $('surv-stat-best').textContent = best;
      $('surv-stat-lives').textContent = run.lives;
      $('surv-stat-diff').textContent = diffLbl;

      $('survival-round-pill').textContent = run.over ? '💀 Fin de la Racha' : `💀 Ronda ${run.streak + 1} · Supervivencia`;
      $('survival-lives-pill').textContent = hearts;

      if (run.over) {
        $('survival-next-matchup').innerHTML = `
          <div class="matchup-team">
            <div class="matchup-crest-ring">${createShieldSVG(userTeam, 44)}</div>
            <strong>Racha final: ${run.streak} victorias</strong>
            <span>Récord personal: ${best}</span>
          </div>`;
        $('survival-match-stadium').textContent = 'Te has quedado sin vidas. ¡Intenta batir tu récord!';
        $('survival-adaptive-strip').style.display = 'none';
        $('btn-play-survival-match').style.display = 'none';
        $('btn-restart-survival').style.display = 'inline-flex';
      } else {
        $('survival-next-matchup').innerHTML = `
          <div class="matchup-team">
            <div class="matchup-crest-ring">${createShieldSVG(userTeam, 42)}</div>
            <strong>${userTeam.name}</strong>
            <span>Tú · ★${userTeam.rating}</span>
          </div>
          <div class="vs-pill">VS</div>
          <div class="matchup-team">
            <div class="matchup-crest-ring">${createShieldSVG(rival, 42)}</div>
            <strong>${rival.name}</strong>
            <span>Rival · ★${rival.rating}</span>
          </div>`;
        $('survival-match-stadium').textContent = rival.stadium ? `🏟️ ${rival.stadium} · Muerte súbita` : 'Muerte súbita';
        $('survival-adaptive-strip').style.display = 'flex';
        $('survival-adaptive-strip').innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, run.difficulty, {
          isKnockout: true, isAway: false, competitionTheme: run.streak >= 4 ? 'ucl' : 'laliga'
        });
        $('btn-play-survival-match').style.display = 'inline-flex';
        $('btn-restart-survival').style.display = 'none';
      }
    }
    this.showView('view-survival');
  }

  /* ==================== COPA EUROPEA INDEPENDIENTE ==================== */
  renderEuroSetup() {
    const st = this.state;
    $('euro-setup-comp-seg').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.comp === st.euroSetupComp);
    });
    $('euro-setup-diff-seg').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.diff === st.euroSetupDiff);
    });

    this.renderAllLeagueTabs('euro-setup-league-tabs', st.euroSetupLeague, true, lg => {
      st.euroSetupLeague = lg;
      st.euroSetupSearch = '';
      $('euro-search').value = '';
      this.renderEuroSetup();
    });

    const q = st.euroSetupSearch.trim().toLowerCase();
    const pool = q
      ? Object.values(TEAM_MAP).filter(t => t.name.toLowerCase().includes(q) || t.abbr.toLowerCase().includes(q))
      : CLUBS_BY_LEAGUE[st.euroSetupLeague] || [];

    const grid = $('euro-team-grid');
    grid.innerHTML = pool.map(t => `
      <button class="team-card ${st.euroSetupTeamId === t.id ? 'selected' : ''}" data-id="${t.id}">
        ${createShieldSVG(t, 30)}
        <div class="team-card-info">
          <div class="team-card-name">${t.name}</div>
          <div class="team-card-meta"><span>${t.abbr}</span><span>★ ${t.rating}</span></div>
        </div>
      </button>`).join('');

    grid.querySelectorAll('.team-card').forEach(btn => {
      btn.onclick = () => {
        audio.playClick(580);
        st.euroSetupTeamId = btn.dataset.id;
        this.renderEuroSetup();
      };
    });

    const preview = $('euro-selected-preview');
    const confirmBtn = $('btn-confirm-euro');
    const comp = EUROPEAN_COMPETITIONS[st.euroSetupComp];
    const team = TEAM_MAP[st.euroSetupTeamId];
    if (team && comp) {
      preview.innerHTML = `
        ${createShieldSVG(team, 28)}
        <div class="selected-preview-text">
          <div style="font-weight:800;">${team.name} (★${team.rating})</div>
          <div style="font-size:0.72rem;color:var(--muted);">${comp.icon} ${comp.shortName} · ${st.euroSetupComp === 'ucl' ? '24 clubes' : '16 clubes'}</div>
        </div>`;
      confirmBtn.disabled = false;
    } else {
      preview.textContent = 'Elige un club para el sorteo europeo';
      confirmBtn.disabled = true;
    }
  }

  renderEuroCupHub() {
    const cup = this.state.euroCup;
    if (!cup) {
      this.renderEuroSetup();
      this.showView('view-euro-setup');
      return;
    }
    const tourney = cup.tournament;
    const comp = EUROPEAN_COMPETITIONS[cup.compId];
    const userTeam = TEAM_MAP[cup.userTeamId];
    const stage = getTournamentStage(tourney);
    const stageLabel = EURO_STAGE_LABELS[stage] || 'Finalizada';
    const pending = findTeamMatchInCurrentStage(tourney, cup.userTeamId);
    const status = getTeamEuropeanStatus(tourney, cup.userTeamId);

    $('euro-cup-user-shield').innerHTML = createShieldSVG(userTeam, 42);
    $('euro-cup-user-name').textContent = userTeam.name;
    $('euro-cup-user-meta').textContent = `${comp.icon} ${comp.name} · ★${userTeam.rating}`;

    const stEl = $('euro-cup-status-strip');
    stEl.textContent = status.label || `${comp.icon} ${stageLabel}`;
    stEl.className = `objective-strip ${status.champion || status.alive ? 'obj-good' : 'obj-warn'}`;

    const card = $('euro-cup-match-card');
    card.className = `next-match-card theme-${cup.compId}`;
    $('euro-cup-comp-badge').textContent = `${comp.icon} ${comp.name}`;
    $('euro-cup-comp-badge').style.color = comp.accent2;

    const playBtn = $('btn-play-euro-cup-match');
    const simBtn = $('btn-sim-euro-cup-rest');
    const newBtn = $('btn-new-euro-cup-done');
    const adaptiveEl = $('euro-cup-adaptive-strip');
    const stadiumEl = $('euro-cup-match-stadium');

    if (pending) {
      const h = TEAM_MAP[pending.match.home];
      const a = TEAM_MAP[pending.match.away];
      const { homeKit, awayKit } = resolveMatchKits(h, a);
      const userSide = pending.match.home === cup.userTeamId ? 'home' : 'away';
      const rival = userSide === 'home' ? a : h;
      $('euro-cup-stage-badge').textContent = pending.groupName
        ? `Grupo ${pending.groupName} · ${pending.stageLabel.replace('Fase de Grupos · ', '')}`
        : pending.stageLabel;
      $('euro-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(h, 42)}</div>
          <strong>${h.name}</strong>
          <span>${h.id === cup.userTeamId ? 'Local (Tú)' : 'Local'} · ★${h.rating}</span>
          <span class="kit-tag-inline">${renderMiniKitSVG(homeKit, 16)} 1ª Eq.</span>
        </div>
        <div class="vs-pill">VS</div>
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(a, 42)}</div>
          <strong>${a.name}</strong>
          <span>${a.id === cup.userTeamId ? 'Visitante (Tú)' : 'Visitante'} · ★${a.rating}</span>
          <span class="kit-tag-inline is-away">${renderMiniKitSVG(awayKit, 16)} 2ª Eq.</span>
        </div>`;
      stadiumEl.textContent = h.stadium ? `🏟️ ${h.stadium}${pending.isKnockout ? ' · Muerte súbita' : ''}` : '';
      adaptiveEl.style.display = 'flex';
      adaptiveEl.innerHTML = this.renderAdaptiveStripHTML(userTeam, rival, cup.difficulty, {
        isKnockout: pending.isKnockout,
        isAway: userSide === 'away',
        competitionTheme: cup.compId
      });
      playBtn.style.display = 'inline-flex';
      playBtn.textContent = `${comp.icon} Jugar ${pending.stageLabel}`;
      simBtn.style.display = 'none';
      newBtn.style.display = 'none';
    } else if (stage !== 'finished') {
      $('euro-cup-stage-badge').textContent = stageLabel;
      $('euro-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(userTeam, 42)}</div>
          <strong>${userTeam.name}</strong>
          <span>${status.label}</span>
        </div>`;
      stadiumEl.textContent = 'Puedes simular el resto del torneo para conocer al campeón.';
      adaptiveEl.style.display = 'none';
      playBtn.style.display = 'none';
      simBtn.style.display = 'inline-flex';
      newBtn.style.display = 'none';
    } else {
      const champ = TEAM_MAP[tourney.champion];
      $('euro-cup-stage-badge').textContent = 'Finalizada';
      $('euro-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(champ, 44)}</div>
          <strong>🏆 Campeón: ${champ.name}</strong>
          <span>${champ.id === cup.userTeamId ? '¡Has levantado el trofeo europeo!' : status.label}</span>
        </div>`;
      stadiumEl.textContent = '';
      adaptiveEl.style.display = 'none';
      playBtn.style.display = 'none';
      simBtn.style.display = 'none';
      newBtn.style.display = 'inline-flex';
    }

    $('standalone-europe-content').innerHTML = this.renderEuropeanTournamentHTML(tourney, cup.userTeamId);
    this.showView('view-euro-hub');
  }

  /* ==================== MUNDIAL 2026 & EUROCOPA (SELECCIONES) ==================== */
  renderIntlSetup() {
    const st = this.state;
    const isEuro = st.intlSetupComp === 'euro';
    $('intl-setup-comp-seg').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.comp === st.intlSetupComp);
    });
    $('intl-setup-diff-seg').querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.diff === st.intlSetupDiff);
    });

    const confeds = isEuro
      ? [{ id: 'UEFA', label: '🇪🇺 UEFA (24)' }]
      : [
          { id: 'ALL', label: '🌍 Todas (39)' },
          { id: 'UEFA', label: '🇪🇺 UEFA' },
          { id: 'CONMEBOL', label: '🌎 Sudamérica' },
          { id: 'CAF', label: '🌍 África' },
          { id: 'CONCACAF', label: '🌎 Concacaf' },
          { id: 'AFC', label: '🌏 Asia/Oceanía' }
        ];
    if (isEuro) st.intlSetupConfed = 'UEFA';

    const tabsEl = $('intl-confed-tabs');
    tabsEl.innerHTML = confeds.map(c =>
      `<button class="league-tab-btn ${st.intlSetupConfed === c.id ? 'active' : ''}" data-cf="${c.id}">${c.label}</button>`
    ).join('');
    tabsEl.querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        st.intlSetupConfed = b.dataset.cf;
        this.renderIntlSetup();
      };
    });

    const q = (st.intlSetupSearch || '').trim().toLowerCase();
    let pool = isEuro
      ? NATIONAL_TEAMS.filter(t => t.confed === 'UEFA')
      : (st.intlSetupConfed === 'ALL' ? NATIONAL_TEAMS : NATIONAL_TEAMS.filter(t => t.confed === st.intlSetupConfed));
    if (q) {
      pool = NATIONAL_TEAMS.filter(t =>
        (!isEuro || t.confed === 'UEFA') &&
        (t.name.toLowerCase().includes(q) || t.abbr.toLowerCase().includes(q) || t.confed.toLowerCase().includes(q))
      );
    }

    if (isEuro && TEAM_MAP[st.intlSetupTeamId]?.confed !== 'UEFA') {
      st.intlSetupTeamId = 'nt_esp';
    }

    const grid = $('intl-team-grid');
    grid.innerHTML = pool.map(t => `
      <button class="team-card ${st.intlSetupTeamId === t.id ? 'selected' : ''}" data-id="${t.id}">
        ${createShieldSVG(t, 28)}
        <div class="team-card-info">
          <div class="team-card-name">${t.name}</div>
          <div class="team-card-meta"><span>${t.abbr} · ${t.confed}</span><span>★ ${t.rating}</span></div>
        </div>
      </button>`).join('');
    grid.querySelectorAll('.team-card').forEach(b => {
      b.onclick = () => {
        audio.playClick(580);
        st.intlSetupTeamId = b.dataset.id;
        this.renderIntlSetup();
      };
    });

    const sel = TEAM_MAP[st.intlSetupTeamId];
    $('btn-confirm-intl').disabled = !sel;
    $('intl-selected-preview').innerHTML = sel
      ? `${createShieldSVG(sel, 24)} <span class="selected-preview-text"><strong>${sel.name}</strong> (★${sel.rating})</span>`
      : 'Elige una selección para el sorteo';
  }

  renderIntlTournamentHTML(tourney, highlightTeamId) {
    if (!tourney) return '';
    const comp = INTERNATIONAL_COMPETITIONS[tourney.compId];
    const stage = getIntlStage(tourney);
    const stageTxt = INTL_STAGE_LABELS[stage] || 'Finalizada';
    const bestRunners = getIntlBestRunnersUpIds(tourney);
    const isWc = tourney.compId === 'worldcup';

    const champBanner = tourney.champion
      ? `<div class="saved-banner" style="margin:0 0 14px;background:linear-gradient(135deg, rgba(245,158,11,0.2), rgba(16,15,20,0.96));border-color:rgba(250,204,21,0.58);">
           <div class="saved-info">
             ${createShieldSVG(TEAM_MAP[tourney.champion], 40)}
             <div class="saved-meta-text">
               <span class="saved-kicker" style="color:#fde047;">Campeón ${comp.abbr}</span>
               <strong>🏆 ${TEAM_MAP[tourney.champion].name}</strong>
               <small>${comp.name}</small>
             </div>
           </div>
         </div>`
      : `<div class="league-banner-row" style="margin-bottom:10px;">
           <div class="league-banner-title">${comp.icon} ${comp.name} (${tourney.teams.length} selecciones)</div>
           <span class="badge ${isWc ? 'badge-uel' : 'badge-ucl'}">${stageTxt}</span>
         </div>`;

    const groupsHtml = tourney.groups.map(g => {
      const rows = getIntlGroupStandings(g);
      const fixturesHtml = g.rounds.map((rnd, rIdx) =>
        rnd.map(m => {
          const hm = TEAM_MAP[m.home];
          const am = TEAM_MAP[m.away];
          const isUserM = m.home === highlightTeamId || m.away === highlightTeamId;
          return `
            <div class="group-fix-row ${isUserM ? 'is-user' : ''}">
              <span class="gf-j">J${rIdx + 1}</span>
              <span class="gf-home">${hm ? hm.abbr : m.home}</span>
              <span class="gf-sc">${m.played ? `${m.homeGoals}-${m.awayGoals}` : 'vs'}</span>
              <span class="gf-away">${am ? am.abbr : m.away}</span>
            </div>`;
        }).join('')
      ).join('');

      return `
        <div class="group-card">
          <h5>Grupo ${g.name}</h5>
          <div class="table-wrap">
            <table class="standings compact-group">
              <thead><tr><th class="col-pos">#</th><th class="col-team">Selección</th><th>PJ</th><th>DG</th><th class="col-pts-h">Pts</th></tr></thead>
              <tbody>
                ${rows.map((r, idx) => {
                  const q = isWc ? idx < 2 : (idx === 0 || (idx === 1 && bestRunners.has(r.id)));
                  return `
                  <tr class="${r.id === highlightTeamId ? 'user-row' : ''}">
                    <td class="col-pos">${q ? '<span class="zone-bar z-champions"></span>' : ''}${idx + 1}</td>
                    <td class="col-team"><div class="team-cell-flex">${createShieldSVG(r.team, 18)}<span>${r.team.name}</span></div></td>
                    <td>${r.pj}</td>
                    <td>${r.dg > 0 ? '+' + r.dg : r.dg}</td>
                    <td class="col-pts"><span class="pts-chip">${r.pts}</span></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="group-fixtures-mini">${fixturesHtml}</div>
        </div>`;
    }).join('');

    const groupRuleText = isWc
      ? 'Fase de Grupos (Top 2 de cada grupo pasan a Octavos de Final)'
      : 'Fase de Grupos (6 líderes + 2 mejores segundos pasan a Cuartos)';

    const bracketHtml = this.renderSymmetricBracketHTML({
      r16: isWc ? (tourney.r16 || Array(8).fill(null)) : null,
      qf: tourney.qf,
      sf: tourney.sf,
      final: tourney.final,
      champion: tourney.champion,
      highlightTeamId,
      trophyKey: tourney.compId,
      accent: comp.accent
    });

    return `
      ${champBanner}
      <div class="field-label" style="margin-bottom:6px;">${groupRuleText}</div>
      <div class="euro-groups-grid">${groupsHtml}</div>
      <div class="field-label" style="margin-bottom:6px;">Cuadro Eliminatorio · Muerte Súbita</div>
      ${bracketHtml}`;
  }

  renderIntlHub() {
    const cup = this.state.intlCup;
    if (!cup) {
      this.renderIntlSetup();
      this.showView('view-intl-setup');
      return;
    }
    const comp = INTERNATIONAL_COMPETITIONS[cup.compId];
    const tourney = cup.tournament;
    const uTeam = TEAM_MAP[cup.userTeamId];
    const stage = getIntlStage(tourney);
    const pending = findTeamMatchInIntlStage(tourney, cup.userTeamId);

    $('intl-cup-user-shield').innerHTML = createShieldSVG(uTeam, 42);
    $('intl-cup-user-name').textContent = uTeam.name;
    $('intl-cup-user-meta').textContent = `${comp.icon} ${comp.name} · ★${uTeam.rating}`;
    $('intl-cup-comp-badge').textContent = `${comp.icon} ${comp.name}`;
    $('intl-cup-stage-badge').textContent = INTL_STAGE_LABELS[stage] || 'Torneo';

    const playBtn = $('btn-play-intl-match');
    const simBtn = $('btn-sim-intl-rest');
    const newBtn = $('btn-new-intl-done');
    const strip = $('intl-cup-adaptive-strip');
    const matchCard = $('intl-cup-match-card');
    if (matchCard) {
      matchCard.className = `next-match-card ${cup.compId === 'euro' ? 'theme-ucl' : 'theme-playoff'}`;
    }

    if (pending) {
      const h = TEAM_MAP[pending.match.home];
      const a = TEAM_MAP[pending.match.away];
      const isHome = h.id === cup.userTeamId;
      const rival = isHome ? a : h;
      const { homeKit, awayKit } = resolveMatchKits(h, a);
      $('intl-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(h, 42)}</div>
          <strong>${h.name}</strong>
          <span>${h.id === cup.userTeamId ? 'Local (Tú)' : 'Local'} · ★${h.rating}</span>
          <span class="kit-tag-inline">${renderMiniKitSVG(homeKit, 16)} 1ª Eq.</span>
        </div>
        <div class="vs-pill">VS</div>
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(a, 42)}</div>
          <strong>${a.name}</strong>
          <span>${a.id === cup.userTeamId ? 'Visitante (Tú)' : 'Visitante'} · ★${a.rating}</span>
          <span class="kit-tag-inline is-away">${renderMiniKitSVG(awayKit, 16)} 2ª Eq.</span>
        </div>`;
      $('intl-cup-match-stadium').textContent = `🏟️ ${h.stadium}${pending.isKnockout ? ' · Muerte súbita' : ''}`;
      strip.style.display = 'flex';
      strip.innerHTML = this.renderAdaptiveStripHTML(uTeam, rival, cup.difficulty, {
        isKnockout: pending.isKnockout, isAway: !isHome, competitionTheme: cup.compId
      });
      $('intl-cup-status-strip').textContent = `En competición · ${pending.stageLabel}`;
      playBtn.style.display = 'inline-flex';
      playBtn.textContent = `${comp.icon} Jugar ${pending.stageLabel}`;
      simBtn.style.display = 'none';
      newBtn.style.display = 'none';
    } else if (stage !== 'finished') {
      $('intl-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(uTeam, 42)}</div>
          <strong>${uTeam.name}</strong>
          <span>Eliminado del torneo</span>
        </div>`;
      $('intl-cup-match-stadium').textContent = 'Puedes simular el resto del torneo para conocer al campeón.';
      strip.style.display = 'none';
      $('intl-cup-status-strip').textContent = 'Eliminado del torneo';
      playBtn.style.display = 'none';
      simBtn.style.display = 'inline-flex';
      newBtn.style.display = 'none';
    } else {
      const champ = TEAM_MAP[tourney.champion];
      const won = tourney.champion === cup.userTeamId;
      $('intl-cup-next-matchup').innerHTML = `
        <div class="matchup-team">
          <div class="matchup-crest-ring">${createShieldSVG(champ, 44)}</div>
          <strong>🏆 Campeón: ${champ.name}</strong>
          <span>${won ? `¡Has levantado ${comp.name}!` : `${comp.name} finalizada`}</span>
        </div>`;
      $('intl-cup-match-stadium').textContent = '';
      strip.style.display = 'none';
      $('intl-cup-status-strip').textContent = won ? `🏆 ¡CAMPEÓN DE ${comp.name.toUpperCase()}!` : `Campeón: ${champ.name}`;
      playBtn.style.display = 'none';
      simBtn.style.display = 'none';
      newBtn.style.display = 'inline-flex';
    }

    $('standalone-intl-content').innerHTML = this.renderIntlTournamentHTML(tourney, cup.userTeamId);
    this.showView('view-intl-hub');
  }

  renderPressTab() {
    const c = this.state.career;
    if (!c) return;
    ensureCareerEventsState(c);

    const canCallVoluntary = !c.pendingEvent && c.stage !== 'season_end' && c.lastVoluntaryEventMatch !== c.matchesPlayedCount;
    const callBtn = $('btn-trigger-press');
    if (callBtn) {
      callBtn.disabled = !canCallVoluntary;
      callBtn.textContent = c.pendingEvent
        ? '🎙️ Tienes evento pendiente'
        : canCallVoluntary
          ? '🎙️ Convocar Prensa / Entreno'
          : '✓ Acción realizada esta jornada';
    }

    const slot = $('press-pending-slot');
    if (c.pendingEvent && c.stage !== 'season_end') {
      slot.innerHTML = `
        <div class="press-pending-card">
          <div class="press-pending-meta">${c.pendingEvent.badge} · ${c.pendingEvent.source}</div>
          <strong>${c.pendingEvent.title}</strong>
          <p>${c.pendingEvent.desc}</p>
          <button class="btn-primary btn-compact" id="btn-press-open-ev">🎙️ Responder Ahora →</button>
        </div>`;
      $('btn-press-open-ev').onclick = () => this.openPendingEventModal();
    } else {
      slot.innerHTML = '';
    }

    const list = $('press-feed-list');
    if (!c.newsFeed.length) {
      list.innerHTML = `<p style="color:var(--muted);text-align:center;padding:20px 8px;font-size:0.85rem;">Aún no hay titulares de prensa. Juega jornadas o convoca una rueda de prensa para activar noticias y bonificaciones del club.</p>`;
      return;
    }

    list.innerHTML = c.newsFeed.map(n => `
      <article class="news-card">
        <div class="news-card-head">
          <span class="news-tag">${n.icon || '📰'} ${n.tag}</span>
          <span class="news-stamp">${n.stamp}</span>
        </div>
        <h4>${n.headline}</h4>
        <p>${n.body}</p>
        ${n.impact ? `<div class="news-impact">${n.impact}</div>` : ''}
      </article>`).join('');
  }

  openPendingEventModal() {
    const c = this.state.career;
    if (!c || !c.pendingEvent) return;
    const ev = c.pendingEvent;
    $('event-modal-badge').textContent = ev.badge;
    $('event-modal-source').textContent = ev.source;
    $('event-modal-title').textContent = ev.title;
    $('event-modal-desc').textContent = ev.desc;

    const list = $('event-modal-choices');
    list.innerHTML = ev.choices.map(ch => `
      <button type="button" class="event-choice-btn tone-${ch.tone || 'fire'}" data-choice="${ch.id}">
        <span class="event-choice-quote">${ch.label}</span>
        <span class="event-choice-hint">${ch.hint}</span>
      </button>`).join('');

    list.querySelectorAll('.event-choice-btn').forEach(btn => {
      btn.onclick = () => {
        const res = resolveCareerEventChoice(c, btn.dataset.choice);
        if (!res) return;
        audio.playPerfectLock();
        autoSaveCareer(c);
        $('modal-career-event').classList.remove('open');
        this.renderCareerHub();
        this.showToast(res.impactSummary ? `📰 ${res.impactSummary}` : '📰 Decisión registrada en prensa');
      };
    });

    $('modal-career-event').classList.add('open');
  }

  /* ==================== VITRINA DEL ENTRENADOR (PROPIA DE CADA PARTIDA) ==================== */
  collectAllManagerCabinetItems() {
    const c = this.state.career;
    if (!c) return [];

    const map = new Map();
    const add = (it) => {
      if (!it || !it.trophyKey) return;
      const key = `${it.category || 'trophy'}|${it.trophyKey}|${it.season || ''}|${it.teamId || ''}`;
      if (!map.has(key)) map.set(key, { category: 'trophy', ...it, id: key });
    };

    // 1. Registro propio guardado dentro de esta partida (cada nueva carrera parte de [])
    if (Array.isArray(c.trophyCabinet)) c.trophyCabinet.forEach(add);

    // 2. Títulos ya conquistados en la temporada actual (antes del cierre de temporada)
    const curSeason = formatSeasonLabel(c.seasonYear);
    const curTeam = TEAM_MAP[c.userTeamId];
    const curLg = LEAGUES[c.userLeague];
    if (c.nationalCup?.champion === c.userTeamId && curLg) {
      const cupInfo = NATIONAL_CUPS[curLg.countryId];
      if (cupInfo) {
        add({ category: 'trophy', trophyKey: cupInfo.id, title: cupInfo.name, season: curSeason, teamId: c.userTeamId, teamName: curTeam?.name || '' });
      }
    }
    EUROPE_ORDER.forEach(compId => {
      if (c.europe?.[compId]?.champion === c.userTeamId) {
        add({ category: 'trophy', trophyKey: compId, title: EUROPEAN_COMPETITIONS[compId].name, season: curSeason, teamId: c.userTeamId, teamName: curTeam?.name || '' });
      }
    });
    if (Array.isArray(c.seasonSupercupTrophies)) {
      c.seasonSupercupTrophies.forEach(scTitle => {
        add({
          category: 'trophy',
          trophyKey: scTitle.toLowerCase().includes('europa') ? 'supercup_euro' : 'supercup',
          title: scTitle.replace(/^Campeón\s+/i, ''),
          season: curSeason,
          teamId: c.userTeamId,
          teamName: curTeam?.name || ''
        });
      });
    }

    // 3. Historial de temporadas anteriores de ESTA misma partida
    (c.history || []).forEach(h => {
      const hTeam = TEAM_MAP[h.userTeamId];
      const hLg = LEAGUES[h.userLeague];
      if (h.leagueChampions?.[h.userLeague] === h.userTeamId && hLg) {
        add({
          category: 'trophy',
          trophyKey: hLg.tier === 1 ? hLg.id : 'promotion',
          title: hLg.name,
          season: h.season,
          teamId: h.userTeamId,
          teamName: hTeam?.name || ''
        });
      } else if (hLg?.tier === 2 && h.userOutcome?.includes('Ascenso')) {
        const target = LEAGUES[hLg.partner];
        add({
          category: 'trophy',
          trophyKey: 'promotion',
          title: `Ascenso a ${target?.name || '1ª División'}`,
          season: h.season,
          teamId: h.userTeamId,
          teamName: hTeam?.name || ''
        });
      }
      EUROPE_ORDER.forEach(compId => {
        if (h.euroChampions?.[compId] === h.userTeamId) {
          add({ category: 'trophy', trophyKey: compId, title: EUROPEAN_COMPETITIONS[compId].name, season: h.season, teamId: h.userTeamId, teamName: hTeam?.name || '' });
        }
      });
      if (h.cupChampion === h.userTeamId && hLg) {
        const cupInfo = NATIONAL_CUPS[hLg.countryId];
        if (cupInfo) add({ category: 'trophy', trophyKey: cupInfo.id, title: cupInfo.name, season: h.season, teamId: h.userTeamId, teamName: hTeam?.name || '' });
      }
      if (h.seasonAwards?.ballonDor?.isUser) {
        add({ category: 'award', trophyKey: 'ballon_dor', title: 'Balón de Oro', recipient: h.seasonAwards.ballonDor.playerName, season: h.season, teamId: h.userTeamId, teamName: hTeam?.name || '' });
      }
      if (h.seasonAwards?.bestCoach?.isUser) {
        add({ category: 'award', trophyKey: 'best_coach', title: 'Mejor Entrenador del Año', recipient: 'Tú (Mánager)', season: h.season, teamId: h.userTeamId, teamName: hTeam?.name || '' });
      }
      if (h.seasonAwards?.bestClub?.isUser) {
        add({ category: 'award', trophyKey: 'best_club', title: 'Mejor Club del Año', recipient: hTeam?.name || '', season: h.season, teamId: h.userTeamId, teamName: hTeam?.name || '' });
      }
    });

    return [...map.values()];
  }

  openTrophyRoom() {
    if (!this.state.career) return;
    this.switchHubTab('cabinet');
    $('tab-cabinet')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  renderTrophyRoomView() {
    const c = this.state.career;
    if (!c || !$('tr-hero-summary')) return;
    const allItems = this.collectAllManagerCabinetItems();
    const trophies = allItems.filter(x => x.category === 'trophy');
    const awards = allItems.filter(x => x.category === 'award');
    const ms = c.managerStats || { played: 0, wins: 0 };
    const winRate = ms.played > 0 ? Math.round((ms.wins / ms.played) * 100) : 0;
    const managerName = cloudService.getUser()?.displayName || 'Míster STRIKE11';
    const curTeam = TEAM_MAP[c.userTeamId];

    const filterMode = this.state.trophyRoomFilter || 'won';
    $('tr-filter-seg')?.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.trFilter === filterMode);
    });

    // 1. Cabecera del Mánager en esta partida
    $('tr-hero-summary').innerHTML = `
      <div class="tr-manager-identity">
        <div class="tr-manager-badge">${curTeam ? createShieldSVG(curTeam, 46) : '<span style="font-size:1.8rem;">👔</span>'}</div>
        <div class="tr-manager-copy">
          <strong>${managerName}</strong>
          <small>Vitrina de esta carrera · ${curTeam?.name || ''} · Temp. ${formatSeasonLabel(c.seasonYear)}</small>
        </div>
      </div>
      <div class="tr-kpi-strip">
        <div class="tr-kpi tr-kpi-gold"><strong>${trophies.length}</strong><span>Títulos</span></div>
        <div class="tr-kpi tr-kpi-award"><strong>${awards.length}</strong><span>B. de Oro</span></div>
        <div class="tr-kpi"><strong>${c.history?.length || 0}</strong><span>Temporadas</span></div>
        <div class="tr-kpi"><strong>${winRate}%</strong><span>Victorias</span></div>
      </div>`;

    // 2. Gala Balón de Oro (Balón de Oro, Mejor Entrenador del Año y Mejor Club del Año)
    const awardCatalog = [
      { key: 'ballon_dor', title: 'Balón de Oro', desc: 'Mejor Jugador del Mundo (estrella de tu plantilla)' },
      { key: 'best_coach', title: 'Mejor Entrenador del Año', desc: 'Premio Johan Cruyff a tu dirección técnica en el banquillo' },
      { key: 'best_club', title: 'Mejor Club del Año', desc: 'Reconocimiento mundial al mejor equipo de la temporada' }
    ];
    $('tr-awards-grid').innerHTML = awardCatalog.map(ac => {
      const wonList = awards.filter(a => a.trophyKey === ac.key);
      const latest = wonList[0] || null;
      const latestTeam = latest?.teamId ? TEAM_MAP[latest.teamId] : curTeam;
      const unlocked = wonList.length > 0;
      return `
        <button type="button" class="tr-award-card ${unlocked ? 'unlocked' : 'locked'}" data-tr-inspect="${ac.key}" data-tr-cat="award">
          <div class="tr-count-pill ${unlocked ? 'won' : ''}">${unlocked ? `×${wonList.length}` : 'Por ganar'}</div>
          <div class="tr-svg-stage">${createTrophySVG(ac.key, { team: latestTeam, size: 112 })}</div>
          <strong class="tr-card-title">${ac.title}</strong>
          <small class="tr-card-sub">${unlocked
            ? wonList.slice(0, 3).map(w => `${w.season}${w.recipient ? ` · ${w.recipient}` : ''}`).join(' • ')
            : ac.desc}</small>
          ${unlocked ? '<span class="tr-inspect-hint">✨ Tocar para ver ceremonia</span>' : ''}
        </button>`;
    }).join('');

    // 3. Estantería de los 16 Trofeos Oficiales de Carrera
    const trophyCatalog = [
      { key: 'ucl', title: 'UEFA Champions League' },
      { key: 'uel', title: 'UEFA Europa League' },
      { key: 'uecl', title: 'UEFA Conference League' },
      { key: 'supercup_euro', title: 'Supercopa de Europa' },
      { key: 'laliga', title: 'LaLiga EA Sports' },
      { key: 'premier', title: 'Premier League' },
      { key: 'seriea', title: 'Serie A Enilive' },
      { key: 'bundesliga', title: 'Bundesliga' },
      { key: 'ligue1', title: "Ligue 1 McDonald's" },
      { key: 'copa_es', title: 'Copa del Rey' },
      { key: 'copa_en', title: 'Emirates FA Cup' },
      { key: 'copa_it', title: 'Coppa Italia' },
      { key: 'copa_de', title: 'DFB-Pokal' },
      { key: 'copa_fr', title: 'Coupe de France' },
      { key: 'supercup', title: 'Supercopa Nacional' },
      { key: 'promotion', title: 'Ascenso a 1ª División' }
    ];

    const shelfToShow = filterMode === 'all'
      ? trophyCatalog
      : trophyCatalog.filter(tc => trophies.some(t => resolveTrophyKey({ trophyKey: t.trophyKey, title: t.title }) === tc.key));

    const shelfEl = $('tr-shelf-grid');
    if (!shelfToShow.length) {
      shelfEl.innerHTML = `
        <div class="tr-empty-state">
          <div class="tr-empty-icon">🏆</div>
          <strong>Esta vitrina empieza desde cero</strong>
          <p>Gana una Liga, Copa Nacional, Playoff de Ascenso, Supercopa o título UEFA en esta partida y aparecerá aquí con su dibujo 2D oficial. Pulsa <strong>"Todos (16)"</strong> para ver el catálogo completo.</p>
        </div>`;
    } else {
      shelfEl.innerHTML = shelfToShow.map(tc => {
        const wonList = trophies.filter(t => resolveTrophyKey({ trophyKey: t.trophyKey, title: t.title }) === tc.key);
        const unlocked = wonList.length > 0;
        const latest = wonList[0] || null;
        const latestTeam = latest?.teamId ? TEAM_MAP[latest.teamId] : curTeam;
        const seasonsHtml = unlocked
          ? wonList.slice(0, 3).map(w => {
              const tm = w.teamId ? TEAM_MAP[w.teamId] : null;
              return `<span class="tr-win-chip">${tm ? createShieldSVG(tm, 14) : ''}<span>${w.season}</span></span>`;
            }).join('')
          : '<span class="tr-locked-lbl">Aún por conquistar</span>';
        return `
          <button type="button" class="tr-shelf-card ${unlocked ? 'unlocked' : 'locked'}" data-tr-inspect="${tc.key}" data-tr-cat="trophy">
            <div class="tr-count-pill ${unlocked ? 'won' : ''}">${unlocked ? `×${wonList.length}` : '0'}</div>
            <div class="tr-svg-stage">${createTrophySVG(tc.key, { team: latestTeam, size: 96 })}</div>
            <strong class="tr-card-title">${tc.title}</strong>
            <div class="tr-wins-row">${seasonsHtml}</div>
          </button>`;
      }).join('');
    }

    // Click en cualquier trofeo o premio ganado → revivir su Ceremonia Oficial 2D
    const bindInspect = container => {
      container?.querySelectorAll('[data-tr-inspect]').forEach(btn => {
        btn.onclick = () => {
          const key = btn.dataset.trInspect;
          const cat = btn.dataset.trCat;
          const matches = allItems.filter(x => x.category === cat && resolveTrophyKey({ trophyKey: x.trophyKey, title: x.title }) === key);
          if (!matches.length) {
            this.showToast('🔒 Conquista este trofeo para desbloquear su ceremonia');
            return;
          }
          const latest = matches[0];
          const team = latest.teamId ? TEAM_MAP[latest.teamId] : curTeam;
          const meta = getTrophyMeta(key);
          this.openTrophyCeremony({
            trophyKey: key,
            title: latest.title,
            headline: cat === 'award' ? '¡GALA BALÓN DE ORO!' : key === 'promotion' ? '¡ASCENSO A PRIMERA!' : '¡CAMPEONES!',
            subtitle: latest.recipient ? `${latest.recipient} · ${meta.subtitle}` : meta.subtitle,
            team,
            seasonLabel: latest.season || '2026/27',
            badgeText: `🏛️ VITRINA DEL ENTRENADOR · ×${matches.length}`
          }, { fromMatch: false });
        };
      });
    };
    bindInspect($('tr-awards-grid'));
    bindInspect(shelfEl);

    // 4. Historial de Galas del Balón de Oro por temporada
    const galaWrap = $('tr-gala-history-wrap');
    const galaEl = $('tr-gala-history');
    const galaSeasons = (c?.history || []).filter(h => h.seasonAwards);
    if (galaWrap && galaEl) {
      if (galaSeasons.length) {
        galaWrap.style.display = 'block';
        galaEl.innerHTML = galaSeasons.map(h => {
          const aw = h.seasonAwards;
          const bClub = TEAM_MAP[aw.ballonDor.clubId];
          const cClub = TEAM_MAP[aw.bestCoach.clubId];
          const tClub = TEAM_MAP[aw.bestClub.clubId];
          return `
            <div class="tr-gala-season-card">
              <div class="tr-gala-season-hdr"><span>✨ Gala Temporada ${h.season}</span></div>
              <div class="tr-gala-rows">
                <div class="tr-gala-row ${aw.ballonDor.isUser ? 'is-user' : ''}">
                  <span class="tr-gala-tag">🥇 Balón de Oro</span>
                  <div class="tr-gala-winner">${bClub ? createShieldSVG(bClub, 18) : ''}<strong>${aw.ballonDor.playerName}</strong><small>${aw.ballonDor.clubName}</small></div>
                </div>
                <div class="tr-gala-row ${aw.bestCoach.isUser ? 'is-user' : ''}">
                  <span class="tr-gala-tag">👔 Mejor Entrenador</span>
                  <div class="tr-gala-winner">${cClub ? createShieldSVG(cClub, 18) : ''}<strong>${aw.bestCoach.coachName}</strong><small>${aw.bestCoach.clubName}</small></div>
                </div>
                <div class="tr-gala-row ${aw.bestClub.isUser ? 'is-user' : ''}">
                  <span class="tr-gala-tag">🏟️ Mejor Club</span>
                  <div class="tr-gala-winner">${tClub ? createShieldSVG(tClub, 18) : ''}<strong>${aw.bestClub.clubName}</strong><small>${aw.bestClub.reason}</small></div>
                </div>
              </div>
            </div>`;
        }).join('');
      } else {
        galaWrap.style.display = 'none';
      }
    }
  }

  renderHistoryTab() {
    const c = this.state.career;
    const box = $('history-content');
    const ms = c.managerStats || { played: 0, wins: 0, goals: 0, saves: 0, bestKmh: 0 };
    const winRate = ms.played > 0 ? Math.round((ms.wins / ms.played) * 100) : 0;
    const allCab = this.collectAllManagerCabinetItems();
    const totalTrophies = allCab.filter(x => x.category === 'trophy').length;
    const totalAwards = allCab.filter(x => x.category === 'award').length;
    const statsHtml = `
      <div class="manager-stats-card">
        <div class="tr-history-head-row">
          <div class="field-label" style="margin:0;">📊 Estadísticas de tu Carrera de Mánager</div>
          <button type="button" class="btn-gold btn-compact" id="btn-history-open-cabinet">🏛️ Abrir Vitrina 2D (${totalTrophies + totalAwards}) →</button>
        </div>
        <div class="manager-stats-grid">
          <div class="stat-pill"><strong>${ms.played}</strong><span>Partidos</span></div>
          <div class="stat-pill"><strong>${winRate}%</strong><span>Victorias</span></div>
          <div class="stat-pill"><strong>${ms.goals}</strong><span>Goles</span></div>
          <div class="stat-pill"><strong>${ms.saves}</strong><span>Paradas</span></div>
          <div class="stat-pill"><strong style="color:#facc15;">${totalTrophies}</strong><span>Títulos</span></div>
          <div class="stat-pill"><strong style="color:#fbbf24;">${totalAwards}</strong><span>B. de Oro</span></div>
        </div>
      </div>` + renderPositionChartHTML(c) + renderRecordsWallHTML(c) + renderHeatmapCardHTML();

    if (!c.history.length) {
      box.innerHTML = statsHtml + `<p style="color:var(--muted);text-align:center;padding:18px 8px;font-size:0.86rem;line-height:1.5;">Aún no has completado ninguna temporada. Aquí aparecerán los campeones de las 5 Grandes Ligas, Champions, Europa, Conference, ascensos, la Gala del Balón de Oro y tus trofeos al cerrar el curso ${formatSeasonLabel(c.seasonYear)}.</p>`;
      const cabBtn = $('btn-history-open-cabinet');
      if (cabBtn) cabBtn.onclick = () => this.openTrophyRoom('view-career-hub');
      return;
    }

    box.innerHTML = statsHtml + `<div class="history-grid">` + c.history.map(h => {
      const u = TEAM_MAP[h.userTeamId];
      const lg = LEAGUES[h.userLeague];
      const trophyText = h.trophies && h.trophies.length ? '🏆 ' + h.trophies.join(' · ') : h.userOutcome;
      const aw = h.seasonAwards;
      const awardsMini = aw ? `
        <div style="margin-top:5px;padding-top:5px;border-top:1px solid var(--border);display:grid;gap:2px;font-size:0.72rem;">
          <div>🥇 Balón de Oro: <strong style="color:${aw.ballonDor.isUser ? '#fde047' : '#e2e8f0'};">${aw.ballonDor.playerName} (${aw.ballonDor.clubName})</strong></div>
          <div>👔 Mejor Entrenador: <strong style="color:${aw.bestCoach.isUser ? '#fde047' : '#e2e8f0'};">${aw.bestCoach.coachName}</strong></div>
          <div>🏟️ Mejor Club: <strong style="color:${aw.bestClub.isUser ? '#fde047' : '#e2e8f0'};">${aw.bestClub.clubName}</strong></div>
        </div>` : '';
      return `
        <div class="history-card">
          <div class="history-card-head">
            <span>Temp. ${h.season}</span>
            <span>${trophyText}</span>
          </div>
          <div class="summary-team-line">${createShieldSVG(u, 22)}<span>${u.name} (${lg.shortName} · ${h.userPos}º · ${h.userPts} pts)</span></div>
          <div style="font-size:0.76rem;color:var(--muted);display:grid;gap:3px;">
            <div>⭐ UCL: <strong style="color:#fff;">${TEAM_MAP[h.euroChampions.ucl].name}</strong></div>
            <div>🔥 UEL: <strong style="color:#fff;">${TEAM_MAP[h.euroChampions.uel].name}</strong></div>
            <div>🟢 UECL: <strong style="color:#fff;">${TEAM_MAP[h.euroChampions.uecl].name}</strong></div>
            <div style="margin-top:4px;border-top:1px solid var(--border);padding-top:4px;">
              ${TOP_LEAGUE_ORDER.map(id => `${LEAGUES[id].flag} ${TEAM_MAP[h.leagueChampions[id]].abbr}`).join(' · ')}
            </div>
            ${awardsMini}
          </div>
        </div>`;
    }).join('') + `</div>`;
    const cabBtn = $('btn-history-open-cabinet');
    if (cabBtn) cabBtn.onclick = () => this.openTrophyRoom('view-career-hub');
  }

  buildSeasonEndCeremonyItems(c, { includeLeague = true, includePromotion = true, includeAllTrophies = false } = {}) {
    const sum = c?.seasonSummary;
    if (!sum) return [];
    const uTeam = TEAM_MAP[c.userTeamId];
    const uLg = LEAGUES[c.userLeague];
    const seasonLabel = formatSeasonLabel(c.seasonYear);
    const items = [];

    const wonLeague = sum.leagueChampions?.[c.userLeague] === c.userTeamId;
    const promoted = uLg?.tier === 2 && Boolean(sum.userOutcome?.includes('Ascenso'));
    const targetLg = uLg?.partner ? LEAGUES[uLg.partner] : null;

    if (includeLeague && wonLeague && uLg?.tier === 1) {
      items.push({
        trophyKey: uLg.id,
        title: uLg.name,
        headline: '¡CAMPEONES DE LIGA!',
        subtitle: getTrophyMeta(uLg.id).subtitle,
        team: uTeam,
        seasonLabel,
        badgeText: `${uLg.flag} ${uLg.shortName} · ${sum.userPts} PTS`
      });
    }

    if (includePromotion && promoted) {
      const viaPlayoff = sum.userOutcome?.includes('Playoff');
      items.push({
        trophyKey: 'promotion',
        title: wonLeague ? `${uLg.name} & Ascenso` : `Ascenso a ${targetLg?.name || '1ª División'}`,
        headline: wonLeague ? '¡CAMPEÓN Y ASCENSO!' : '¡ASCENSO A PRIMERA!',
        subtitle: viaPlayoff
          ? `¡Campeón del Playoff! Rumbo a ${targetLg?.name || '1ª División'}`
          : wonLeague
            ? `¡Líder indiscutible! Bienvenido a ${targetLg?.name || '1ª División'}`
            : `¡Ascenso directo a ${targetLg?.name || '1ª División'}!`,
        team: uTeam,
        seasonLabel,
        badgeText: `${uLg.flag} ${targetLg?.shortName || '1ª División'} · ${sum.userPos}º (${sum.userPts} PTS)`
      });
    }

    if (includeAllTrophies) {
      EUROPE_ORDER.forEach(compId => {
        if (sum.euroChampions?.[compId] === c.userTeamId) {
          const comp = EUROPEAN_COMPETITIONS[compId];
          items.push({
            trophyKey: compId,
            title: comp.name,
            headline: '¡CAMPEONES DE EUROPA!',
            subtitle: getTrophyMeta(compId).subtitle,
            team: uTeam,
            seasonLabel,
            badgeText: `${comp.icon} ${comp.abbr} · TEMPORADA ${seasonLabel}`
          });
        }
      });
      const cupInfo = NATIONAL_CUPS[uLg?.countryId];
      if (sum.cupChampion === c.userTeamId && cupInfo) {
        items.push({
          trophyKey: cupInfo.id,
          title: cupInfo.name,
          headline: '¡CAMPEONES DE COPA!',
          subtitle: getTrophyMeta(cupInfo.id).subtitle,
          team: uTeam,
          seasonLabel,
          badgeText: `${cupInfo.flag} ${cupInfo.shortName} · ${seasonLabel}`
        });
      }
    }

    // Premios Gala Balón de Oro ganados por tu jugador, por ti (Entrenador) o por tu Club
    const aw = sum.seasonAwards;
    if (aw) {
      if (aw.ballonDor?.isUser) {
        items.push({
          category: 'award',
          trophyKey: 'ballon_dor',
          title: 'Balón de Oro',
          recipient: aw.ballonDor.playerName,
          headline: '¡BALÓN DE ORO!',
          subtitle: `${aw.ballonDor.playerName} · ${aw.ballonDor.reason}`,
          team: uTeam,
          seasonLabel,
          badgeText: `🥇 GALA BALLON D'OR · ${seasonLabel}`
        });
      }
      if (aw.bestCoach?.isUser) {
        items.push({
          category: 'award',
          trophyKey: 'best_coach',
          title: 'Mejor Entrenador del Año',
          recipient: 'Tú (Mánager)',
          headline: '¡MEJOR ENTRENADOR!',
          subtitle: `Premio Johan Cruyff · ${aw.bestCoach.reason}`,
          team: uTeam,
          seasonLabel,
          badgeText: `👔 GALA BALLON D'OR · ${seasonLabel}`
        });
      }
      if (aw.bestClub?.isUser) {
        items.push({
          category: 'award',
          trophyKey: 'best_club',
          title: 'Mejor Club del Año',
          recipient: uTeam?.name || '',
          headline: '¡MEJOR CLUB DEL AÑO!',
          subtitle: `${uTeam?.name || ''} · ${aw.bestClub.reason}`,
          team: uTeam,
          seasonLabel,
          badgeText: `🏟️ GALA BALLON D'OR · ${seasonLabel}`
        });
      }
    }

    return items;
  }

  openTrophyCeremony(itemsOrItem, { onClose = null, shareOptions = null, fromMatch = false } = {}) {
    const list = (Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem]).filter(Boolean);
    if (!list.length) {
      if (typeof onClose === 'function') onClose();
      return;
    }

    const modal = $('modal-trophy-ceremony');
    if (!modal) {
      if (typeof onClose === 'function') onClose();
      return;
    }

    let idx = 0;

    const spawnModalConfetti = (team) => {
      const layer = $('ceremony-confetti-layer');
      if (!layer) return;
      layer.innerHTML = '';
      const palette = [team?.primary || '#ff4d1c', team?.secondary || '#ffffff', '#facc15', '#38bdf8', '#4ade80'];
      const count = window.innerWidth < 540 ? 28 : 48;
      for (let i = 0; i < count; i++) {
        const piece = document.createElement('span');
        piece.className = 'ceremony-confetti-piece';
        piece.style.left = `${(Math.random() * 100).toFixed(1)}%`;
        piece.style.background = palette[i % palette.length];
        piece.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
        piece.style.animationDuration = `${(2.4 + Math.random() * 2.1).toFixed(2)}s`;
        piece.style.width = `${6 + Math.round(Math.random() * 6)}px`;
        piece.style.height = `${10 + Math.round(Math.random() * 8)}px`;
        layer.appendChild(piece);
      }
    };

    const renderCurrent = () => {
      const item = list[idx];
      const team = item.team || null;
      const key = resolveTrophyKey({ trophyKey: item.trophyKey, title: item.title });
      const meta = getTrophyMeta(key);
      const seasonLbl = item.seasonLabel || '2026/27';

      modal.style.setProperty('--ceremony-accent', meta.accent);
      modal.style.setProperty('--ceremony-glow', meta.glow);
      modal.style.setProperty('--ceremony-club', team?.primary || '#ff4d1c');
      modal.classList.toggle('over-stadium', Boolean(fromMatch));

      $('ceremony-kicker').textContent = item.badgeText || `🏆 CEREMONIA OFICIAL · ${seasonLbl}`;
      $('ceremony-headline').textContent = item.headline || '¡CAMPEONES!';
      $('ceremony-trophy-title').textContent = item.title || 'Trofeo Oficial';
      $('ceremony-subtitle').textContent = item.subtitle || meta.subtitle;

      const stage = $('ceremony-trophy-stage');
      stage.classList.remove('lift-pop');
      stage.innerHTML = `
        <div class="ceremony-rays"></div>
        <div class="ceremony-trophy-wrap">${createTrophySVG(key, { team, size: window.innerWidth < 480 ? 168 : 206 })}</div>`;
      // Force reflow to replay triumphant lift animation
      void stage.offsetWidth;
      stage.classList.add('lift-pop');

      $('ceremony-podium').innerHTML = `
        <div class="ceremony-podium-crest">${team ? createShieldSVG(team, 42) : '🏆'}</div>
        <div class="ceremony-podium-plaque">
          <strong>${(team?.name || 'Campeón').toUpperCase()}</strong>
          <span>${item.title} · ${seasonLbl}</span>
        </div>`;

      const stepEl = $('ceremony-step-indicator');
      if (stepEl) {
        stepEl.style.display = list.length > 1 ? 'inline-flex' : 'none';
        stepEl.textContent = `TROFEO ${idx + 1} DE ${list.length}`;
      }

      const nextBtn = $('btn-ceremony-next');
      if (nextBtn) {
        nextBtn.textContent = idx < list.length - 1
          ? `Siguiente Trofeo (${idx + 1}/${list.length}) 🏆 →`
          : 'Continuar →';
      }

      const shareBtn = $('btn-ceremony-share');
      if (shareBtn) {
        shareBtn.style.display = shareOptions ? 'inline-flex' : 'none';
        shareBtn.onclick = async () => {
          audio.playClick(620);
          shareBtn.disabled = true;
          shareBtn.textContent = '⏳ Creando...';
          try {
            const res = await shareMatchCard({
              ...shareOptions,
              trophyTitle: item.title,
              trophyKey: key
            });
            if (res.ok) {
              this.showToast(res.method === 'share' ? '📸 Tarjeta de campeón compartida' : '📸 Tarjeta PNG descargada');
            }
          } catch (_) {
            this.showToast('⚠️ No se pudo generar la tarjeta');
          } finally {
            shareBtn.disabled = false;
            shareBtn.textContent = '📸 Compartir';
          }
        };
      }

      const celebBtn = $('btn-ceremony-celebrate');
      if (celebBtn) {
        celebBtn.onclick = () => {
          audio.playClick(640);
          this.openTeamCelebration({
            team: team || (this.state.career ? TEAM_MAP[this.state.career.userTeamId] : null),
            title: item.title || '¡CAMPEONES!',
            trophyKey: key,
            seasonLabel: seasonLbl
          });
        };
      }

      spawnModalConfetti(team);
    };

    $('btn-ceremony-next').onclick = () => {
      audio.playClick(620);
      if (idx < list.length - 1) {
        idx++;
        renderCurrent();
        audio.playTrophyFanfare();
        if (fromMatch && this.engine?.trophyCeremony) this.engine.triggerCeremonyBurst();
        return;
      }
      modal.classList.remove('open', 'over-stadium');
      if (typeof onClose === 'function') onClose();
    };

    renderCurrent();
    if (!fromMatch) {
      audio.playTrophyFanfare();
      audio.playCrowdGoal(true);
    }
    modal.classList.add('open');
  }

  openTeamCelebration({ team, title = '¡CAMPEONES!', trophyKey = 'generic', seasonLabel = '2026/27' } = {}) {
    const modal = $('modal-celebration-stage');
    const canvas = $('celebration-canvas');
    if (!modal || !canvas) return;

    const activeTeam = team || (this.state.career ? TEAM_MAP[this.state.career.userTeamId] : null);
    const titleEl = $('celeb-stage-title');
    if (titleEl) {
      titleEl.textContent = `🏆 ${(activeTeam?.name || 'Tu Equipo')} · ${title}`;
    }

    if (!this.celebrationScene) {
      this.celebrationScene = new CelebrationScene(canvas);
    }

    const specs = activeTeam ? getClubSpecialists(activeTeam, this.state.career) : [];
    const playerNumbers = specs.map(sp => String(sp.number || '10'));

    const closeStage = () => {
      audio.playClick(520);
      this.celebrationScene?.stop();
      modal.classList.remove('open');
    };

    const triggerBurst = () => {
      this.celebrationScene?.triggerLiftBurst(true);
    };

    modal.classList.add('open');
    // Arrancar tras abrir el modal para que clientWidth/Height estén calculados
    requestAnimationFrame(() => {
      this.celebrationScene.start({
        team: activeTeam,
        title,
        trophyKey,
        seasonLabel,
        playerNumbers
      });
    });

    canvas.onclick = triggerBurst;
    if ($('btn-celeb-lift')) $('btn-celeb-lift').onclick = triggerBurst;
    if ($('btn-celeb-close')) $('btn-celeb-close').onclick = closeStage;
    if ($('btn-celeb-done')) $('btn-celeb-done').onclick = closeStage;

    const photoBtn = $('btn-celeb-photo');
    if (photoBtn) {
      photoBtn.onclick = async () => {
        audio.playClick(620);
        photoBtn.disabled = true;
        photoBtn.textContent = '⏳ Guardando...';
        try {
          const blob = await this.celebrationScene.capturePhoto();
          if (blob) {
            const fname = `strike11-celebracion-${(activeTeam?.abbr || 'champ').toLowerCase()}.png`;
            const file = new File([blob], fname, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({ title: `¡Campeones! ${activeTeam?.name || ''}`, files: [file] });
              this.showToast('📸 Foto de celebración compartida');
            } else {
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = fname;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(() => URL.revokeObjectURL(url), 1500);
              this.showToast('📸 Foto de celebración descargada');
            }
          }
        } catch (err) {
          if (!err || err.name !== 'AbortError') this.showToast('⚠️ No se pudo guardar la foto');
        } finally {
          photoBtn.disabled = false;
          photoBtn.textContent = '📸 Foto del Equipo';
        }
      };
    }
  }

  showSeasonSummaryModal({ skipCeremony = false } = {}) {
    const c = this.state.career;
    const sum = c?.seasonSummary;
    if (!sum) return;

    if (!skipCeremony && !sum._ceremonyShown) {
      const pendingItems = this.buildSeasonEndCeremonyItems(c, { includeLeague: true, includePromotion: true });
      if (pendingItems.length) {
        sum._ceremonyShown = true;
        autoSaveCareer(c);
        this.openTrophyCeremony(pendingItems, {
          fromMatch: false,
          onClose: () => this.showSeasonSummaryModal({ skipCeremony: true })
        });
        return;
      }
    }

    const uTeam = TEAM_MAP[c.userTeamId];
    const uLg = LEAGUES[c.userLeague];
    const lbl = formatSeasonLabel(c.seasonYear);
    const nextLbl = formatSeasonLabel(c.seasonYear + 1);
    const userMov = sum.countryMovements[uLg.countryId];

    if (sum.trophies.length || sum.userOutcome.includes('Ascenso')) audio.playTrophyFanfare();
    if (sum.userOutcome.includes('Ascenso')) this.grantAchievement('promotion_hero');

    const allCelebrationItems = this.buildSeasonEndCeremonyItems(c, {
      includeLeague: true,
      includePromotion: true,
      includeAllTrophies: true
    });
    const heroSlot = $('season-end-trophies-hero');
    if (heroSlot) {
      if (allCelebrationItems.length) {
        heroSlot.innerHTML = `
          <div class="season-trophies-showcase">
            ${allCelebrationItems.map(it => `
              <div class="season-trophy-chip">
                ${createTrophySVG(it.trophyKey, { team: uTeam, size: 68 })}
                <span>${it.title}</span>
              </div>`).join('')}
          </div>
          <button type="button" class="btn-gold btn-compact" id="btn-replay-season-ceremony" style="margin:6px auto 4px;">🏆 Repetir Ceremonia de Entrega</button>`;
        const repBtn = $('btn-replay-season-ceremony');
        if (repBtn) {
          repBtn.onclick = () => {
            $('modal-season-end').classList.remove('open');
            this.openTrophyCeremony(allCelebrationItems, {
              fromMatch: false,
              onClose: () => $('modal-season-end').classList.add('open')
            });
          };
        }
      } else {
        heroSlot.innerHTML = `<div style="font-size:2.3rem;margin-bottom:4px;">🏆</div>`;
      }
    }

    $('season-end-title').textContent = `Resumen Temporada ${lbl}`;
    const nextEuroTxt = sum.nextEuroQual
      ? `¡Clasificado a ${EUROPEAN_COMPETITIONS[sum.nextEuroQual].name} ${nextLbl}!`
      : `Temporada ${nextLbl} en ${LEAGUES[sum.nextUserLeague].name}.`;
    $('season-end-desc').textContent = `${uTeam.name} terminó ${sum.userPos}º (${sum.userPts} pts) — ${sum.userOutcome}. ${nextEuroTxt}`;

    const leagueRows = TOP_LEAGUE_ORDER.map(id => {
      const ch = TEAM_MAP[sum.leagueChampions[id]];
      return `<div class="summary-team-line">${createShieldSVG(ch, 18)}<span>${LEAGUES[id].flag} ${LEAGUES[id].shortName}: ${ch.name}</span></div>`;
    }).join('');

    const euroRows = EUROPE_ORDER.map(id => {
      const ch = TEAM_MAP[sum.euroChampions[id]];
      return `<div class="summary-team-line">${createShieldSVG(ch, 18)}<span>${EUROPEAN_COMPETITIONS[id].icon} ${EUROPEAN_COMPETITIONS[id].abbr}: ${ch.name}</span></div>`;
    }).join('');

    const promoRows = userMov.promoted.map(id =>
      `<div class="summary-team-line">${createShieldSVG(TEAM_MAP[id], 18)}<span>${TEAM_MAP[id].name}</span></div>`
    ).join('');

    const relRows = userMov.relegated.map(id =>
      `<div class="summary-team-line">${createShieldSVG(TEAM_MAP[id], 18)}<span>${TEAM_MAP[id].name}</span></div>`
    ).join('');

    const aw = sum.seasonAwards;
    const galaBoxHtml = aw ? `
      <div class="season-gala-box">
        <h5>🥇 Gala Balón de Oro · Temporada ${lbl}</h5>
        <div class="season-gala-grid">
          <div class="season-gala-item ${aw.ballonDor.isUser ? 'is-user' : ''}">
            ${createTrophySVG('ballon_dor', { team: TEAM_MAP[aw.ballonDor.clubId], size: 46 })}
            <div>
              <small>Balón de Oro</small>
              <strong>${aw.ballonDor.playerName}</strong>
              <span>${aw.ballonDor.clubName}</span>
            </div>
          </div>
          <div class="season-gala-item ${aw.bestCoach.isUser ? 'is-user' : ''}">
            ${createTrophySVG('best_coach', { team: TEAM_MAP[aw.bestCoach.clubId], size: 46 })}
            <div>
              <small>Mejor Entrenador</small>
              <strong>${aw.bestCoach.coachName}</strong>
              <span>${aw.bestCoach.clubName}</span>
            </div>
          </div>
          <div class="season-gala-item ${aw.bestClub.isUser ? 'is-user' : ''}">
            ${createTrophySVG('best_club', { team: TEAM_MAP[aw.bestClub.clubId], size: 46 })}
            <div>
              <small>Mejor Club</small>
              <strong>${aw.bestClub.clubName}</strong>
              <span>${aw.bestClub.reason}</span>
            </div>
          </div>
        </div>
      </div>` : '';

    $('season-end-details').innerHTML = `
      ${galaBoxHtml}
      <div class="summary-pill-grid">
        <div class="summary-box"><h5>🏆 Campeones 1ª División</h5>${leagueRows}</div>
        <div class="summary-box"><h5>⭐ Campeones de Europa</h5>${euroRows}
          ${sum.trophies.length ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--border);color:#86efac;font-weight:800;">Tus trofeos: ${sum.trophies.join(', ')}</div>` : ''}
        </div>
        <div class="summary-box"><h5>⬆ Ascienden (${uLg.flag} ${uLg.country})</h5>${promoRows}</div>
        <div class="summary-box"><h5>⬇ Descienden (${uLg.flag} ${uLg.country})</h5>${relRows}</div>
      </div>`;

    $('btn-season-next').textContent = `Seguir en ${uTeam.name} (${nextLbl}) →`;

    const offersSlot = $('season-offers-slot');
    if (offersSlot) {
      const offers = sum.managerOffers || [];
      if (offers.length) {
        offersSlot.innerHTML = `
          <div class="offers-section">
            <div class="field-label" style="margin-bottom:4px;">💼 Mercado de Entrenadores · Ofertas de Banquillo</div>
            ${offers.map((of, idx) => {
              const t = TEAM_MAP[of.clubId];
              const lg = LEAGUES[of.leagueId];
              return `
                <div class="offer-row">
                  <div class="offer-left">
                    ${createShieldSVG(t, 28)}
                    <div>
                      <strong>${t.name} (★${t.rating})</strong>
                      <small>${lg.flag} ${of.reason} · 💰 ${of.budget.toFixed(1)} M€</small>
                    </div>
                  </div>
                  <button type="button" class="btn-secondary btn-compact" data-accept-offer="${idx}">Fichar →</button>
                </div>`;
            }).join('')}
          </div>`;
        offersSlot.querySelectorAll('[data-accept-offer]').forEach(btn => {
          btn.onclick = () => {
            const offer = offers[Number(btn.dataset.acceptOffer)];
            if (!offer) return;
            advanceCareerSeason(c, { acceptedOffer: offer });
            autoSaveCareer(c);
            $('modal-season-end').classList.remove('open');
            const newLg = LEAGUES[c.userLeague];
            this.state.hubCountryView = newLg.countryId;
            this.state.hubTierView = newLg.tier;
            this.state.fixturesViewRound = 0;
            const userEuro = getClubEuropeanComp(c, c.userTeamId);
            if (userEuro) this.state.hubEuroView = userEuro;
            this.renderCareerHub();
            this.showToast(`💼 ¡Nuevo banquillo! Fichas por ${TEAM_MAP[c.userTeamId].name}`);
          };
        });
      } else {
        offersSlot.innerHTML = '';
      }
    }

    $('modal-season-end').classList.add('open');
  }

  /* ==================== QUICK MATCH SETUP ==================== */
  renderQuickSetup() {
    const st = this.state;
    const p1 = TEAM_MAP[st.quickP1Id];
    const cpu = TEAM_MAP[st.quickCpuId];

    // Mobile side switcher tabs
    $('quick-mobile-side').querySelectorAll('button').forEach(b => {
      const isP1 = b.dataset.side === 'p1';
      b.classList.toggle('active', st.quickMobileSide === b.dataset.side);
      b.textContent = isP1
        ? `1. Tú: ${p1 ? p1.abbr : '---'}`
        : `2. Rival: ${cpu ? cpu.abbr : '---'}`;
    });
    $('quick-col-p1').classList.toggle('active-col', st.quickMobileSide === 'p1');
    $('quick-col-cpu').classList.toggle('active-col', st.quickMobileSide === 'cpu');

    this.renderAllLeagueTabs('quick-p1-tabs', st.quickP1League, true, lg => {
      st.quickP1League = lg;
      this.renderQuickSetup();
    }, true);
    this.renderAllLeagueTabs('quick-cpu-tabs', st.quickCpuLeague, true, lg => {
      st.quickCpuLeague = lg;
      this.renderQuickSetup();
    }, true);

    const renderCol = (lgKey, selId, elId, onSel) => {
      const el = $(elId);
      const list = lgKey === 'international' ? NATIONAL_TEAMS : CLUBS_BY_LEAGUE[lgKey];
      el.innerHTML = list.map(t => `
        <button class="team-card ${selId === t.id ? 'selected' : ''}" data-id="${t.id}">
          ${createShieldSVG(t, 28)}
          <div class="team-card-info"><div class="team-card-name">${t.name}</div><div class="team-card-meta"><span>${t.abbr}</span><span>★ ${t.rating}</span></div></div>
        </button>`).join('');
      el.querySelectorAll('.team-card').forEach(b => {
        b.onclick = () => { audio.playClick(580); onSel(b.dataset.id); this.renderQuickSetup(); };
      });
    };

    renderCol(st.quickP1League, st.quickP1Id, 'quick-p1-grid', id => { st.quickP1Id = id; });
    renderCol(st.quickCpuLeague, st.quickCpuId, 'quick-cpu-grid', id => { st.quickCpuId = id; });

    const ok = p1 && cpu && p1.id !== cpu.id;
    const isAwayQuick = st.quickUserSide === 'away';
    const swapBtn = $('btn-quick-swap-side');
    if (swapBtn) {
      swapBtn.textContent = isAwayQuick
        ? '✈️ Juegas Fuera (2ª Equipación) · Cambiar 🔄'
        : '🏟️ Juegas en Casa (1ª Equipación) · Cambiar 🔄';
    }
    $('btn-start-quick-match').disabled = !ok;
    if (ok) {
      const homeClub = isAwayQuick ? cpu : p1;
      const awayClub = isAwayQuick ? p1 : cpu;
      const { homeKit, awayKit } = resolveMatchKits(homeClub, awayClub);
      const p1Kit = isAwayQuick ? awayKit : homeKit;
      const cpuKit = isAwayQuick ? homeKit : awayKit;
      $('quick-matchup-preview').innerHTML = `${createShieldSVG(p1, 22)}${renderMiniKitSVG(p1Kit, 18)} <span class="selected-preview-text">${p1.abbr} vs ${cpu.abbr}</span> ${renderMiniKitSVG(cpuKit, 18)}${createShieldSVG(cpu, 22)}`;
    } else {
      $('quick-matchup-preview').textContent = 'Elige dos clubes distintos';
    }

    const quickStrip = $('quick-adaptive-strip');
    if (ok && quickStrip) {
      const theme = st.quickTheme === 'auto' ? (LEAGUES[p1.league] ? p1.league : 'ucl') : st.quickTheme;
      quickStrip.style.display = 'flex';
      quickStrip.innerHTML = this.renderAdaptiveStripHTML(p1, cpu, st.quickDiff, {
        isKnockout: true, isAway: isAwayQuick, competitionTheme: theme
      });
    } else if (quickStrip) {
      quickStrip.style.display = 'none';
    }
  }

  /* ==================== MATCH EXECUTION ==================== */
  launchMatch(ctx) {
    this._matchEndHandled = false;
    const fullCtx = ctx.source?.startsWith('career_') && this.state.career
      ? { ...ctx, careerExtras: this.state.career }
      : ctx;
    this.state.activeMatchContext = fullCtx;
    badgeService.getCanvasImage(fullCtx.homeTeam.id);
    badgeService.getCanvasImage(fullCtx.awayTeam.id);

    $('hud-home-shield').innerHTML = createShieldSVG(fullCtx.homeTeam, 30);
    $('hud-home-abbr').textContent = fullCtx.homeTeam.abbr;
    $('hud-home-rating').textContent = `★${fullCtx.homeTeam.rating}`;
    $('hud-home-name').textContent = fullCtx.homeTeam.name;
    $('hud-away-shield').innerHTML = createShieldSVG(fullCtx.awayTeam, 30);
    $('hud-away-abbr').textContent = fullCtx.awayTeam.abbr;
    $('hud-away-rating').textContent = `★${fullCtx.awayTeam.rating}`;
    $('hud-away-name').textContent = fullCtx.awayTeam.name;
    this.showView('view-match');
    this.engine.startMatch(fullCtx);
  }

  updateMatchHud(hud) {
    $('hud-score').textContent = `${hud.homeScore} - ${hud.awayScore}`;
    $('hud-meta').textContent = hud.suddenDeath
      ? `Muerte Súbita · Tiro ${hud.roundNum}`
      : `Tanda · Tiro ${Math.min(5, hud.roundNum)}/5`;

    const dots = (kicks, isNow) => {
      const count = Math.max(5, kicks.length + (isNow ? 1 : 0));
      let s = '';
      for (let i = 0; i < count; i++) {
        let cls = 'kick-dot';
        if (i < kicks.length) cls += kicks[i] ? ' goal' : ' miss';
        else if (i === kicks.length && isNow) cls += ' current';
        s += `<span class="${cls}"></span>`;
      }
      return s;
    };

    $('hud-home-dots').innerHTML = dots(hud.homeKicks, hud.isHomeTurn);
    $('hud-away-dots').innerHTML = dots(hud.awayKicks, !hud.isHomeTurn);
    $('match-hint').innerHTML = hud.hint;

    const actBtn = $('btn-match-action');
    const divePad = $('dive-pad');
    const stylePad = $('shot-style-pad');
    const replayBtn = $('btn-match-replay');
    if (replayBtn) {
      replayBtn.style.display = (hud.hasReplay || hud.replayMode) ? 'inline-flex' : 'none';
      replayBtn.textContent = hud.replayMode ? '⏹' : '📹';
    }
    if (stylePad) {
      stylePad.classList.toggle('visible', Boolean(hud.canSelectShotStyle));
      stylePad.querySelectorAll('button').forEach(b => {
        b.classList.toggle('active', b.dataset.style === hud.shotStyle);
      });
    }
    if (hud.isDefending) {
      actBtn.style.display = 'none';
      divePad.classList.add('visible');
      $('btn-dive-left').disabled = !hud.canQuickDive;
      $('btn-dive-center').disabled = !hud.canQuickDive;
      $('btn-dive-right').disabled = !hud.canQuickDive;
    } else {
      divePad.classList.remove('visible');
      actBtn.style.display = 'inline-flex';
      actBtn.textContent = hud.actionLabel;
      actBtn.disabled = !hud.actionEnabled;
    }
  }

  handleMatchFinished(result) {
    if (this._matchEndHandled) return;
    this._matchEndHandled = true;
    const ctx = this.state.activeMatchContext;
    if (!ctx) return;
    const uGoals = ctx.userSide === 'home' ? result.homeGoals : result.awayGoals;
    const cGoals = ctx.userSide === 'home' ? result.awayGoals : result.homeGoals;
    this.evaluateMatchAchievements(ctx, result, uGoals, cGoals);

    $('end-title').textContent = uGoals > cGoals ? '¡Victoria!' : uGoals < cGoals ? 'Derrota' : 'Empate';
    $('end-score-box').innerHTML = `
      <div style="text-align:center;">
        <div style="display:flex;justify-content:center;margin-bottom:4px;">${createShieldSVG(ctx.homeTeam, 44)}</div>
        <strong style="font-size:0.84rem;">${ctx.homeTeam.abbr}</strong>
      </div>
      <div class="modal-score-num">${result.homeGoals} - ${result.awayGoals}</div>
      <div style="text-align:center;">
        <div style="display:flex;justify-content:center;margin-bottom:4px;">${createShieldSVG(ctx.awayTeam, 44)}</div>
        <strong style="font-size:0.84rem;">${ctx.awayTeam.abbr}</strong>
      </div>`;

    const statsEl = $('end-match-stats');
    if (statsEl && result.stats) {
      const st = result.stats;
      const prof = result.profile;
      statsEl.innerHTML = `
        <div class="end-stat-chip">
          <strong>${st.maxShotKmh > 0 ? st.maxShotKmh + ' km/h' : '--'}</strong>
          <span>Tiro máx</span>
        </div>
        <div class="end-stat-chip">
          <strong>${st.userSaves}</strong>
          <span>Paradas</span>
        </div>
        <div class="end-stat-chip">
          <strong style="color:${prof?.challengeColor || 'var(--accent)'};">${prof ? prof.challengeLabel : st.sweetSpotHits}</strong>
          <span>Nivel Rival</span>
        </div>`;

      const hlEl = $('end-match-highlights');
      if (hlEl) {
        const chips = [];
        if (st.panenkaGoals > 0) chips.push(`🎩 ${st.panenkaGoals} Panenka`);
        if (st.paradinhaGoals > 0) chips.push(`🕺 ${st.paradinhaGoals} Paradinha`);
        if (st.topCorners > 0) chips.push(`🎯 ${st.topCorners} Escuadra`);
        if (st.userSaves >= 2) chips.push(`🧤 ${st.userSaves} Paradones`);
        if (result.derbyInfo) chips.push(result.derbyInfo.badge);
        if (chips.length) {
          hlEl.style.display = 'flex';
          hlEl.innerHTML = chips.map(t => `<span class="highlight-chip">${t}</span>`).join('');
        } else {
          hlEl.style.display = 'none';
          hlEl.innerHTML = '';
        }
      }
    }

    // Actualizar estadísticas globales de mánager y especialistas si es partido de Modo Carrera
    const ceremonyItems = [];
    const userTeamForCeremony = ctx.userSide === 'home' ? ctx.homeTeam : ctx.awayTeam;
    const careerSeasonLbl = this.state.career ? formatSeasonLabel(this.state.career.seasonYear) : '2026/27';
    if (ctx.source?.startsWith('career_') && this.state.career) {
      const c = this.state.career;
      if (!c.managerStats) c.managerStats = { played: 0, wins: 0, goals: 0, saves: 0, bestKmh: 0 };
      c.managerStats.played++;
      if (uGoals > cGoals) c.managerStats.wins++;
      if (Array.isArray(result.specialistKickLog)) {
        result.specialistKickLog.forEach(item => recordSpecialistKickResult(c, item.slot, item.scored));
      }
      c.managerStats.goals += uGoals;
      c.managerStats.saves += (result.stats?.userSaves || 0);
      if ((result.stats?.maxShotKmh || 0) > c.managerStats.bestKmh) {
        c.managerStats.bestKmh = result.stats.maxShotKmh;
      }
    }

    const resList = $('end-round-results');
    const actions = $('end-actions');

    if (ctx.source === 'career_league') {
      const c = this.state.career;
      const rivalTeam = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      const roundMatches = completeUserLeagueMatch(
        c, ctx.roundIndex, ctx.homeTeam.id, ctx.awayTeam.id, result.homeGoals, result.awayGoals
      );
      const nextAct = getNextUserAction(c);
      const earned = awardPostMatchBudget(c, {
        won: uGoals > cGoals,
        drew: uGoals === cGoals,
        source: 'career_league',
        isHome: ctx.userSide === 'home'
      });
      processPostMatchCareerPulse(c, { userGoals: uGoals, rivalGoals: cGoals, rivalTeam, source: 'career_league', nextAction: nextAct });
      const ult = evaluateBoardUltimatum(c, uGoals > cGoals);
      if (c.stage === 'season_end' && c.seasonSummary && !c.seasonSummary._ceremonyShown) {
        const endItems = this.buildSeasonEndCeremonyItems(c, { includeLeague: true, includePromotion: true });
        if (endItems.length) {
          ceremonyItems.push(...endItems);
          c.seasonSummary._ceremonyShown = true;
          if (c.seasonSummary.userOutcome?.includes('Ascenso')) this.grantAchievement('promotion_hero');
        }
      }
      autoSaveCareer(c);

      const ultNote = ult.fired
        ? ` · 🚨 Destituido: fichas por ${ult.newTeam.name}`
        : ult.ultimatumTriggered
          ? ' · ⚠️ ¡Ultimátum de la directiva!'
          : ult.savedJob
            ? ' · 🤝 ¡Ultimátum superado!'
            : '';
      $('end-subtitle').textContent = `${LEAGUES[c.userLeague].name} · J${ctx.roundIndex + 1} (${uGoals > cGoals ? '+3 pts' : uGoals === cGoals ? '+1 pt' : '0 pts'}) · 💰 +${earned.toFixed(1)} M€${ultNote}`;
      resList.style.display = 'block';
      resList.innerHTML = `<div style="font-weight:800;margin-bottom:5px;color:var(--muted);">Resultados Jornada ${ctx.roundIndex + 1}</div>` +
        roundMatches.map(m => `<div class="mini-res-row"><span>${TEAM_MAP[m.home].name} vs ${TEAM_MAP[m.away].name}</span><strong>${m.homeGoals} - ${m.awayGoals}</strong></div>`).join('');

      const btnTxt = c.stage === 'season_end'
        ? 'Ver Resumen de Temporada 🏆'
        : c.stage === 'playoff_semi'
          ? '¡Clasificado al Playoff de Ascenso! 🔥'
          : c.pendingEvent
            ? '🎙️ Ir a Sala de Prensa →'
            : 'Volver a la Carrera →';
      actions.innerHTML = `<button class="btn-primary" id="btn-end-next">${btnTxt}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        const userLg = LEAGUES[c.userLeague];
        this.state.hubCountryView = userLg.countryId;
        this.state.hubTierView = userLg.tier;
        this.state.fixturesViewRound = ctx.roundIndex;
        this.renderCareerHub();
        if (c.stage === 'season_end') this.showSeasonSummaryModal();
        else if (c.pendingEvent) setTimeout(() => this.openPendingEventModal(), 220);
      };
    } else if (ctx.source === 'career_europe') {
      const c = this.state.career;
      const comp = EUROPEAN_COMPETITIONS[ctx.compId];
      const rivalTeam = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      const stageResults = completeUserEuropeanMatch(
        c, ctx.compId, ctx.homeTeam.id, ctx.awayTeam.id, result.homeGoals, result.awayGoals
      );
      const nextAct = getNextUserAction(c);
      const wonTrophy = c.europe[ctx.compId].champion === c.userTeamId;
      const earned = awardPostMatchBudget(c, {
        won: uGoals > cGoals,
        drew: uGoals === cGoals,
        source: 'career_europe',
        compId: ctx.compId,
        isHome: ctx.userSide === 'home',
        wonTrophy
      });
      processPostMatchCareerPulse(c, { userGoals: uGoals, rivalGoals: cGoals, rivalTeam, source: 'career_europe', compId: ctx.compId, nextAction: nextAct });
      autoSaveCareer(c);

      if (wonTrophy) {
        ceremonyItems.push({
          trophyKey: ctx.compId,
          title: comp.name,
          headline: '¡CAMPEONES DE EUROPA!',
          subtitle: getTrophyMeta(ctx.compId).subtitle,
          team: userTeamForCeremony,
          seasonLabel: careerSeasonLbl,
          badgeText: `${comp.icon} ${comp.abbr} · TEMPORADA ${careerSeasonLbl}`
        });
        this.grantAchievement('euro_champion');
      }
      if (c.stage === 'season_end' && c.seasonSummary && !c.seasonSummary._ceremonyShown) {
        const endItems = this.buildSeasonEndCeremonyItems(c, { includeLeague: true, includePromotion: true });
        if (endItems.length) {
          ceremonyItems.push(...endItems);
          c.seasonSummary._ceremonyShown = true;
        }
      }

      $('end-subtitle').textContent = wonTrophy
        ? `🏆 ¡CAMPEÓN DE LA ${comp.name.toUpperCase()}! · 💰 +${earned.toFixed(1)} M€`
        : `${comp.icon} ${comp.name} · ${ctx.stageLabel} · 💰 +${earned.toFixed(1)} M€`;
      resList.style.display = 'block';
      resList.innerHTML = `<div style="font-weight:800;margin-bottom:5px;color:var(--muted);">Resultados · ${ctx.stageLabel}</div>` +
        stageResults.map(m => `<div class="mini-res-row"><span>${TEAM_MAP[m.home].name} vs ${TEAM_MAP[m.away].name}</span><strong>${m.homeGoals} - ${m.awayGoals}</strong></div>`).join('');

      actions.innerHTML = `<button class="btn-ucl" id="btn-end-next">${c.stage === 'season_end' ? 'Ver Resumen de Temporada 🏆' : c.pendingEvent ? '🎙️ Sala de Prensa UEFA →' : 'Continuar Carrera →'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.state.hubEuroView = ctx.compId;
        this.renderCareerHub();
        if (c.stage === 'season_end') this.showSeasonSummaryModal();
        else if (c.pendingEvent) setTimeout(() => this.openPendingEventModal(), 220);
      };
    } else if (ctx.source === 'career_cup') {
      const c = this.state.career;
      const cupInfo = NATIONAL_CUPS[ctx.countryId];
      const rivalTeam = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      const stageResults = completeUserCupMatch(c, ctx.homeTeam.id, ctx.awayTeam.id, result.homeGoals, result.awayGoals);
      const wonTrophy = c.nationalCup?.champion === c.userTeamId;
      const earned = awardPostMatchBudget(c, {
        won: uGoals > cGoals,
        drew: false,
        source: 'career_cup',
        isHome: ctx.userSide === 'home',
        wonTrophy
      });
      const nextAct = getNextUserAction(c);
      processPostMatchCareerPulse(c, { userGoals: uGoals, rivalGoals: cGoals, rivalTeam, source: 'career_cup', nextAction: nextAct });
      autoSaveCareer(c);

      if (wonTrophy) {
        ceremonyItems.push({
          trophyKey: cupInfo.id,
          title: cupInfo.name,
          headline: '¡CAMPEONES DE COPA!',
          subtitle: getTrophyMeta(cupInfo.id).subtitle,
          team: userTeamForCeremony,
          seasonLabel: careerSeasonLbl,
          badgeText: `${cupInfo.flag} ${cupInfo.shortName} · TEMPORADA ${careerSeasonLbl}`
        });
        this.grantAchievement('cup_champion');
      }
      if (c.stage === 'season_end' && c.seasonSummary && !c.seasonSummary._ceremonyShown) {
        const endItems = this.buildSeasonEndCeremonyItems(c, { includeLeague: true, includePromotion: true });
        if (endItems.length) {
          ceremonyItems.push(...endItems);
          c.seasonSummary._ceremonyShown = true;
        }
      }

      $('end-subtitle').textContent = wonTrophy
        ? `🏆 ¡CAMPEÓN DE LA ${cupInfo.name.toUpperCase()}! (+Europa League · 💰 +${earned.toFixed(1)} M€)`
        : `${cupInfo.icon} ${cupInfo.name} · ${ctx.stageLabel} · 💰 +${earned.toFixed(1)} M€`;
      resList.style.display = 'block';
      resList.innerHTML = `<div style="font-weight:800;margin-bottom:5px;color:var(--muted);">Resultados · ${ctx.stageLabel}</div>` +
        stageResults.map(m => `<div class="mini-res-row"><span>${TEAM_MAP[m.home].name} vs ${TEAM_MAP[m.away].name}</span><strong>${m.homeGoals} - ${m.awayGoals}</strong></div>`).join('');

      actions.innerHTML = `<button class="btn-gold" id="btn-end-next">${c.stage === 'season_end' ? 'Ver Resumen de Temporada 🏆' : c.pendingEvent ? '🎙️ Sala de Prensa →' : 'Continuar Carrera →'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.state.hubEuroView = 'national_cup';
        this.renderCareerHub();
        if (c.stage === 'season_end') this.showSeasonSummaryModal();
        else if (c.pendingEvent) setTimeout(() => this.openPendingEventModal(), 220);
      };
    } else if (ctx.source === 'career_supercup') {
      const c = this.state.career;
      const scRes = completeUserSupercupMatch(c, ctx.supercupId, result.homeGoals, result.awayGoals);
      const earned = awardPostMatchBudget(c, {
        won: scRes.won,
        drew: false,
        source: ctx.competitionTheme === 'ucl' ? 'career_europe' : 'career_cup',
        compId: ctx.competitionTheme === 'ucl' ? 'ucl' : null,
        isHome: ctx.userSide === 'home',
        wonTrophy: scRes.won
      });
      autoSaveCareer(c);
      if (scRes.won) {
        const scKey = ctx.competitionTheme === 'ucl' ? 'supercup_euro' : 'supercup';
        ceremonyItems.push({
          trophyKey: scKey,
          title: ctx.supercupTitle,
          headline: '¡SUPERCAMPEONES!',
          subtitle: getTrophyMeta(scKey).subtitle,
          team: userTeamForCeremony,
          seasonLabel: careerSeasonLbl,
          badgeText: `🏆 ${ctx.supercupTitle.toUpperCase()} · ${careerSeasonLbl}`
        });
        this.grantAchievement('cup_champion');
      }
      $('end-subtitle').textContent = scRes.won
        ? `🏆 ¡CAMPEÓN DE LA ${ctx.supercupTitle.toUpperCase()}! · 💰 +${earned.toFixed(1)} M€`
        : `Subcampeón · ${ctx.supercupTitle} · 💰 +${earned.toFixed(1)} M€`;
      resList.style.display = 'none';
      actions.innerHTML = `<button class="btn-gold" id="btn-end-next">Continuar Temporada →</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderCareerHub();
      };
    } else if (ctx.source === 'career_playoff') {
      const c = this.state.career;
      const rivalTeam = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      const res = completeUserPlayoffMatch(c, ctx.homeTeam.id, ctx.awayTeam.id, result.homeGoals, result.awayGoals);
      const nextAct = getNextUserAction(c);
      const won = res.winnerId === c.userTeamId;
      const earned = awardPostMatchBudget(c, {
        won,
        drew: false,
        source: 'career_playoff',
        isHome: ctx.userSide === 'home',
        wonTrophy: won && c.stage === 'season_end'
      });
      processPostMatchCareerPulse(c, { userGoals: uGoals, rivalGoals: cGoals, rivalTeam, source: 'career_playoff', nextAction: nextAct });
      autoSaveCareer(c);

      if (won && c.stage === 'season_end') {
        const uLg = LEAGUES[c.userLeague];
        const targetLg = uLg?.partner ? LEAGUES[uLg.partner] : null;
        ceremonyItems.push({
          trophyKey: 'promotion',
          title: `Ascenso a ${targetLg?.name || '1ª División'}`,
          headline: '¡ASCENSO A PRIMERA!',
          subtitle: `¡Campeón del Playoff! Bienvenido a ${targetLg?.name || '1ª División'}`,
          team: userTeamForCeremony,
          seasonLabel: careerSeasonLbl,
          badgeText: `${uLg?.flag || '⬆️'} PLAYOFF DE ASCENSO · ${careerSeasonLbl}`
        });
        if (c.seasonSummary) c.seasonSummary._ceremonyShown = true;
        this.grantAchievement('promotion_hero');
      }

      $('end-subtitle').textContent = c.stage === 'playoff_final'
        ? `🔥 ¡A la Gran Final del Playoff! · 💰 +${earned.toFixed(1)} M€`
        : won
          ? `🏆 ¡CAMPEÓN DEL PLAYOFF! ¡ASCIENDES A 1ª! · 💰 +${earned.toFixed(1)} M€`
          : 'Eliminado en el Playoff de Ascenso.';
      resList.style.display = 'none';
      actions.innerHTML = `<button class="btn-gold" id="btn-end-next">${c.stage === 'playoff_final' ? 'Ir a la Gran Final 🔥' : 'Ver Resumen Final 🏆'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderCareerHub();
        if (c.stage === 'season_end') this.showSeasonSummaryModal();
        else if (c.pendingEvent) setTimeout(() => this.openPendingEventModal(), 220);
      };
    } else if (ctx.source === 'euro_cup') {
      const cup = this.state.euroCup;
      const comp = EUROPEAN_COMPETITIONS[cup.compId];
      const stageResults = resolveEuropeanStage(cup.tournament, {
        homeId: ctx.homeTeam.id,
        awayId: ctx.awayTeam.id,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals
      });
      saveEuroCup(cup);

      const wonTrophy = cup.tournament.champion === cup.userTeamId;
      if (wonTrophy) {
        ceremonyItems.push({
          trophyKey: cup.compId,
          title: comp.name,
          headline: '¡CAMPEONES DE EUROPA!',
          subtitle: getTrophyMeta(cup.compId).subtitle,
          team: userTeamForCeremony,
          seasonLabel: '2026/27',
          badgeText: `${comp.icon} ${comp.abbr} · CAMPEÓN OFICIAL`
        });
        this.grantAchievement('euro_champion');
      }

      $('end-subtitle').textContent = wonTrophy
        ? `🏆 ¡CAMPEÓN DE LA ${comp.name.toUpperCase()}!`
        : `${comp.icon} ${comp.name} · ${ctx.stageLabel}`;
      resList.style.display = 'block';
      resList.innerHTML = `<div style="font-weight:800;margin-bottom:5px;color:var(--muted);">Resultados · ${ctx.stageLabel}</div>` +
        stageResults.map(m => `<div class="mini-res-row"><span>${TEAM_MAP[m.home].name} vs ${TEAM_MAP[m.away].name}</span><strong>${m.homeGoals} - ${m.awayGoals}</strong></div>`).join('');

      actions.innerHTML = `<button class="btn-ucl" id="btn-end-next">${wonTrophy ? 'Ver Trofeo y Cuadro 🏆' : 'Volver a la Copa Europea →'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderEuroCupHub();
      };
    } else if (ctx.source === 'intl_cup') {
      const cup = this.state.intlCup;
      const comp = INTERNATIONAL_COMPETITIONS[cup.compId];
      const pending = findTeamMatchInIntlStage(cup.tournament, cup.userTeamId);
      const { results: stageResults } = resolveIntlStage(cup.tournament, pending ? {
        match: pending.match,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals
      } : null);
      saveIntlCup(cup);

      const wonTrophy = cup.tournament.champion === cup.userTeamId;
      if (wonTrophy) {
        ceremonyItems.push({
          trophyKey: cup.compId,
          title: comp.name,
          headline: cup.compId === 'worldcup' ? '¡CAMPEONES DEL MUNDO!' : '¡CAMPEONES DE EUROPA!',
          subtitle: getTrophyMeta(cup.compId).subtitle,
          team: userTeamForCeremony,
          seasonLabel: '2026',
          badgeText: `${comp.icon} ${comp.shortName.toUpperCase()} · FINAL`
        });
        this.grantAchievement('euro_champion');
      }

      $('end-subtitle').textContent = wonTrophy
        ? `🏆 ¡CAMPEÓN DE ${comp.name.toUpperCase()}!`
        : `${comp.icon} ${comp.name} · ${ctx.stageLabel}`;
      resList.style.display = 'block';
      resList.innerHTML = `<div style="font-weight:800;margin-bottom:5px;color:var(--muted);">Resultados · ${ctx.stageLabel}</div>` +
        stageResults.map(m => `<div class="mini-res-row"><span>${TEAM_MAP[m.home].name} vs ${TEAM_MAP[m.away].name}</span><strong>${m.homeGoals} - ${m.awayGoals}</strong></div>`).join('');

      actions.innerHTML = `<button class="btn-intl" id="btn-end-next">${wonTrophy ? 'Ver Trofeo y Cuadro 🏆' : 'Volver al Torneo →'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderIntlHub();
      };
    } else if (ctx.source === 'survival') {
      const run = this.state.survivalRun;
      const won = uGoals > cGoals;
      if (run) {
        const playerName = cloudService.getUser()?.displayName || 'Tú';
        if (won) {
          run.streak++;
          updateSurvivalBest(run.streak);
          recordLocalSurvivalEntry(playerName, run.userTeamId, run.streak);
          cloudService.submitLeaderboardScore(run.userTeamId, run.streak).catch(() => {});
          if (run.streak >= 5) this.grantAchievement('survival_5');
          run.difficulty = run.streak >= 5 ? 'legend' : run.streak >= 2 ? 'pro' : 'normal';
          run.nextRivalId = this.pickNextSurvivalRival(run.userTeamId, run.streak);
        } else {
          run.lives = Math.max(0, run.lives - 1);
          if (run.lives <= 0) {
            run.over = true;
            if (run.streak > 0) {
              recordLocalSurvivalEntry(playerName, run.userTeamId, run.streak);
              cloudService.submitLeaderboardScore(run.userTeamId, run.streak).catch(() => {});
            }
          }
        }
      }
      $('end-subtitle').textContent = won
        ? `💀 ¡Sigues vivo! Racha actual: ${run?.streak || 0} victorias`
        : run?.over
          ? `💀 Fin de la racha (${run.streak} victorias). Sin vidas restantes.`
          : `💔 Pierdes una vida · Quedan ${run?.lives || 0}`;
      resList.style.display = 'none';
      actions.innerHTML = `<button class="btn-gold" id="btn-end-next">${run?.over ? 'Ver Resumen Final' : 'Siguiente Rival 💀'}</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderSurvivalView();
      };
    } else if (ctx.source === 'daily') {
      const won = uGoals > cGoals;
      const st = result.stats || {};
      const pts = (won ? 500 : 100) + uGoals * 40 + (st.userSaves || 0) * 60 + (st.topCorners || 0) * 50 + (st.panenkaGoals || 0) * 75;
      saveDailyChallengeResult(ctx.dailyDateKey || getTodayDateKey(), {
        won,
        scoreStr: `${result.homeGoals}-${result.awayGoals}`,
        points: pts
      });
      if (won) audio.playTrophyFanfare();
      $('end-subtitle').textContent = won
        ? `🌍 ¡Reto Diario superado! Puntuación: ${pts} pts`
        : `Reto Diario · ${pts} pts (¡Puedes volver a intentarlo!)`;
      resList.style.display = 'none';
      actions.innerHTML = `
        <button class="btn-gold" id="btn-end-next">Volver a Retos 🌍</button>
        <button class="btn-ghost" id="btn-quick-rematch">🔄 Reintentar</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderChallengesView();
      };
      $('btn-quick-rematch').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.launchMatch(ctx);
      };
    } else if (ctx.source === 'legend') {
      const won = uGoals > cGoals;
      if (won) {
        markLegendCompleted(ctx.legendId);
        audio.playTrophyFanfare();
      }
      $('end-subtitle').textContent = won
        ? `⚡ ¡Momento de Leyenda completado! (${ctx.legendTitle})`
        : `No superado · ${ctx.legendTitle}`;
      resList.style.display = 'none';
      actions.innerHTML = `
        <button class="btn-primary" id="btn-end-next">Volver a Leyendas ⚡</button>
        <button class="btn-ghost" id="btn-quick-rematch">🔄 Reintentar</button>`;
      $('btn-end-next').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderChallengesView();
      };
      $('btn-quick-rematch').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.launchMatch(ctx);
      };
    } else {
      $('end-subtitle').textContent = 'Partido Rápido finalizado';
      resList.style.display = 'none';
      actions.innerHTML = `
        <button class="btn-primary" id="btn-quick-rematch">🔄 Revancha</button>
        <button class="btn-ghost" id="btn-quick-home">Menú Principal</button>`;
      $('btn-quick-rematch').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.launchMatch(ctx);
      };
      $('btn-quick-home').onclick = () => {
        $('modal-match-end').classList.remove('open');
        this.renderHome();
      };
    }

    // Actualizar H2H, Gráfica de Evolución, Misiones de Directiva y Muro de Récords en Carrera
    if (ctx.source?.startsWith('career_') && this.state.career) {
      const c = this.state.career;
      const rivalTeam = ctx.userSide === 'home' ? ctx.awayTeam : ctx.homeTeam;
      const isFinalMatch = Boolean(
        ctx.source === 'career_supercup' ||
        /final/i.test(ctx.stageLabel || ctx.matchLabel || '')
      );
      const extrasRes = updateCareerExtrasAfterMatch(c, {
        rivalId: rivalTeam?.id,
        userGoals: uGoals,
        rivalGoals: cGoals,
        source: ctx.source,
        compLabel: ctx.matchLabel || '',
        stats: result.stats || {},
        totalKicksInMatch: (result.homeKicks?.length || 0) + (result.awayKicks?.length || 0),
        isFinal: isFinalMatch
      });
      if (extrasRes.completedMissions?.length) {
        extrasRes.completedMissions.forEach(m => {
          this.showToast(`🎯 ¡Misión cumplida: ${m.title}! (+${m.rewardBudget.toFixed(1)} M€)`);
        });
      }
      autoSaveCareer(c);
    }

    // Añadir botón Compartir Resultado PNG en todos los partidos (#8)
    const primaryCeremony = ceremonyItems[0] || null;
    const baseShareOptions = {
      homeTeam: ctx.homeTeam,
      awayTeam: ctx.awayTeam,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      matchLabel: ctx.matchLabel || 'STRIKE11 2026/27',
      headline: $('end-title').textContent,
      subtitle: $('end-subtitle').textContent,
      stats: result.stats,
      trophyTitle: primaryCeremony?.title || null,
      trophyKey: primaryCeremony?.trophyKey || null
    };
    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'btn-secondary';
    shareBtn.textContent = '📸 Compartir';
    shareBtn.onclick = async () => {
      audio.playClick(600);
      shareBtn.disabled = true;
      shareBtn.textContent = '⏳ Creando...';
      try {
        const res = await shareMatchCard(baseShareOptions);
        if (res.ok) {
          this.showToast(res.method === 'share' ? '📸 Tarjeta compartida' : '📸 Tarjeta PNG descargada');
        }
      } catch (_) {
        this.showToast('⚠️ No se pudo generar la imagen');
      } finally {
        shareBtn.disabled = false;
        shareBtn.textContent = '📸 Compartir';
      }
    };
    actions.appendChild(shareBtn);

    // Sincronizar perfil global (logros, mapa de calor, récords, mundial) con Supabase
    pushProfileToCloud();

    // Si ganó un trofeo, ascenso o premio Balón de Oro en Modo Carrera, guardarlo en la Vitrina propia de esta partida
    if (ceremonyItems.length > 0) {
      if (ctx.source?.startsWith('career_') && this.state.career) {
        const c = this.state.career;
        if (!Array.isArray(c.trophyCabinet)) c.trophyCabinet = [];
        ceremonyItems.forEach(it => {
          const tm = it.team || userTeamForCeremony;
          const id = `${it.category || 'trophy'}|${it.trophyKey}|${it.seasonLabel || careerSeasonLbl}|${tm?.id || ''}`;
          if (!c.trophyCabinet.some(x => x.id === id)) {
            c.trophyCabinet.unshift({
              id,
              category: it.category || 'trophy',
              trophyKey: it.trophyKey,
              title: it.title,
              recipient: it.recipient || '',
              season: it.seasonLabel || careerSeasonLbl,
              teamId: tm?.id || null,
              teamName: tm?.name || ''
            });
          }
        });
        autoSaveCareer(c);
      }

      const first = ceremonyItems[0];
      this.engine.startTrophyCeremony({
        title: first.title,
        trophyKey: first.trophyKey,
        team: first.team || userTeamForCeremony,
        duration: 60,
        keepAlive: true,
        onReady: () => {
          this.openTrophyCeremony(ceremonyItems, {
            fromMatch: true,
            shareOptions: baseShareOptions,
            onClose: () => {
              this.engine.finishTrophyCeremony();
              $('modal-match-end').classList.add('open');
            }
          });
        }
      });
    } else {
      $('modal-match-end').classList.add('open');
    }
  }

  /* ==================== SAVES MODAL ==================== */
  formatDateShort(iso) {
    try {
      return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (_) { return ''; }
  }

  renderSaveSlots() {
    const cloudBar = $('saves-cloud-status');
    if (cloudBar) {
      if (cloudService.isLoggedIn()) {
        const u = cloudService.getUser();
        cloudBar.className = 'saves-cloud-bar connected';
        cloudBar.innerHTML = `
          <span>☁️ Nube activa (${u.email})</span>
          <button type="button" class="btn-ghost btn-compact" id="btn-saves-sync">🔄 Sincronizar</button>`;
        $('btn-saves-sync').onclick = () => this.performCloudSync(true);
      } else {
        cloudBar.className = 'saves-cloud-bar';
        cloudBar.innerHTML = `
          <span>📱 Solo en este dispositivo</span>
          <button type="button" class="btn-primary btn-compact" id="btn-saves-login">☁️ Entrar</button>`;
        $('btn-saves-login').onclick = () => {
          $('modal-saves').classList.remove('open');
          this.openAuthModal('login');
        };
      }
    }

    const list = $('save-slots-list');
    let html = '';
    for (let i = 1; i <= 3; i++) {
      const slot = readSlot(i);
      if (slot) {
        const c = slot.career;
        const t = TEAM_MAP[c.userTeamId];
        const lg = LEAGUES[c.userLeague];
        const rPlayed = c.roundsPlayed[c.userLeague];
        const rTotal = c.schedules[c.userLeague].length;
        html += `
          <div class="slot-card">
            <div class="slot-meta">
              ${createShieldSVG(t, 36)}
              <div>
                <strong>Ranura ${i} · ${t.name}</strong>
                <small>${lg.flag} ${lg.shortName} · ${formatSeasonLabel(c.seasonYear)} · J${Math.min(rPlayed + 1, rTotal)}/${rTotal} · ${this.formatDateShort(slot.savedAt)}</small>
              </div>
            </div>
            <div class="slot-actions">
              <button class="btn-primary" data-load="${i}">Cargar</button>
              ${this.state.career ? `<button class="btn-secondary" data-save="${i}">Sobrescribir</button>` : ''}
              <button class="btn-danger" data-del="${i}">Borrar</button>
            </div>
          </div>`;
      } else {
        html += `
          <div class="slot-card">
            <div class="slot-meta">
              <div>
                <strong>Ranura ${i} · Vacía</strong>
                <small>Disponible para guardado manual</small>
              </div>
            </div>
            <div class="slot-actions">
              <button class="btn-secondary" data-save="${i}" ${this.state.career ? '' : 'disabled'}>Guardar aquí</button>
            </div>
          </div>`;
      }
    }
    list.innerHTML = html;

    list.querySelectorAll('[data-save]').forEach(b => {
      b.onclick = () => {
        const idx = Number(b.dataset.save);
        if (writeSlot(idx, this.state.career)) {
          this.showToast(`Carrera guardada en Ranura ${idx}`);
          this.renderSaveSlots();
        } else {
          this.showToast('No se pudo guardar en localStorage');
        }
      };
    });
    list.querySelectorAll('[data-load]').forEach(b => {
      b.onclick = () => {
        const idx = Number(b.dataset.load);
        const s = readSlot(idx);
        if (!s) return;
        this.state.career = s.career;
        autoSaveCareer(this.state.career);
        $('modal-saves').classList.remove('open');
        const userLg = LEAGUES[s.career.userLeague];
        this.state.hubCountryView = userLg.countryId;
        this.state.hubTierView = userLg.tier;
        this.state.fixturesViewRound = Math.min(s.career.roundsPlayed[s.career.userLeague], s.career.schedules[s.career.userLeague].length - 1);
        const loadedEuro = getClubEuropeanComp(s.career, s.career.userTeamId);
        if (loadedEuro) this.state.hubEuroView = loadedEuro;
        this.renderCareerHub();
        this.showToast(`Ranura ${idx} cargada`);
      };
    });
    list.querySelectorAll('[data-del]').forEach(b => {
      b.onclick = () => {
        const idx = Number(b.dataset.del);
        deleteSlot(idx);
        this.showToast(`Ranura ${idx} borrada`);
        this.renderSaveSlots();
      };
    });
    $('btn-export-json').disabled = !this.state.career;
  }

  openSavesModal() {
    this.renderSaveSlots();
    $('modal-saves').classList.add('open');
  }

  /* ==================== EVENT BINDINGS ==================== */
  bindEvents() {
    $('btn-brand-home').onclick = () => {
      if (this.engine.running) {
        this.showConfirm('Salir del partido', 'Si sales ahora, perderás el progreso de esta tanda.', () => {
          this.engine.stop();
          this.renderHome();
        });
      } else {
        this.renderHome();
      }
    };

    if ($('btn-nav-home')) {
      $('btn-nav-home').onclick = () => {
        audio.playClick(540);
        this.renderHome();
      };
    }

    // Navegación rápida (Lado Izq / Gran Final / Lado Der) en cuadros eliminatorios en móvil/tablet
    document.addEventListener('click', e => {
      const btn = e.target.closest?.('[data-bracket-jump]');
      if (!btn) return;
      const shell = btn.closest('.pro-bracket-shell');
      const scroller = shell?.querySelector('.pro-bracket-scroll');
      if (!scroller) return;
      const dir = btn.dataset.bracketJump;
      const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const target = dir === 'left' ? 0 : dir === 'right' ? maxScroll : Math.round(maxScroll * 0.5);
      scroller.scrollTo({ left: target, behavior: 'smooth' });
      shell.querySelectorAll('.pb-nav-btn').forEach(b => b.classList.toggle('active', b === btn));
    });
    $('btn-nav-career').onclick = () => this.renderCareerHub();
    if ($('btn-nav-cup')) $('btn-nav-cup').onclick = () => this.renderEuroCupHub();
    if ($('btn-nav-intl')) $('btn-nav-intl').onclick = () => this.renderIntlHub();
    $('btn-open-achievements').onclick = () => {
      audio.playClick(560);
      this.renderAchievementsModal();
      $('modal-achievements').classList.add('open');
    };
    if ($('btn-hub-trophy-room')) {
      $('btn-hub-trophy-room').onclick = () => {
        audio.playClick(600);
        this.openTrophyRoom();
      };
    }
    $('tr-filter-seg')?.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        audio.playClick(560);
        this.state.trophyRoomFilter = btn.dataset.trFilter || 'won';
        this.renderTrophyRoomView();
      };
    });
    $('btn-close-achievements').onclick = () => $('modal-achievements').classList.remove('open');
    $('ach-modal-tabs').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(520);
        $('ach-modal-tabs').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        const tab = b.dataset.atab;
        $('ach-tab-achievements').style.display = tab === 'achievements' ? 'block' : 'none';
        $('ach-tab-cosmetics').style.display = tab === 'cosmetics' ? 'block' : 'none';
        if ($('ach-tab-heatmap')) {
          $('ach-tab-heatmap').style.display = tab === 'heatmap' ? 'block' : 'none';
          if (tab === 'heatmap' && $('vitrina-heatmap-slot')) {
            $('vitrina-heatmap-slot').innerHTML = renderHeatmapCardHTML();
          }
        }
      };
    });
    $('btn-open-club-upgrades').onclick = () => {
      audio.playClick(560);
      this.renderClubUpgradesModal();
      $('modal-club-upgrades').classList.add('open');
    };
    $('btn-close-upgrades').onclick = () => $('modal-club-upgrades').classList.remove('open');
    $('club-modal-tabs').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(520);
        $('club-modal-tabs').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        const tab = b.dataset.ctab;
        $('club-tab-upgrades').style.display = tab === 'upgrades' ? 'block' : 'none';
        $('club-tab-specialists').style.display = tab === 'specialists' ? 'block' : 'none';
        if ($('club-tab-market')) $('club-tab-market').style.display = tab === 'market' ? 'block' : 'none';
        if ($('club-tab-stadium')) $('club-tab-stadium').style.display = tab === 'stadium' ? 'block' : 'none';
      };
    });
    if ($('btn-close-club-profile')) {
      $('btn-close-club-profile').onclick = () => $('modal-club-profile').classList.remove('open');
    }

    // Ajustes (Audio SFX/Ambiente, Ahorro Batería, Daltónico y PWA Offline)
    const openSet = () => { audio.playClick(540); this.openSettingsModal(); };
    if ($('btn-open-settings')) $('btn-open-settings').onclick = openSet;
    if ($('btn-match-settings')) $('btn-match-settings').onclick = openSet;
    if ($('btn-close-settings')) {
      $('btn-close-settings').onclick = () => {
        $('modal-settings').classList.remove('open');
        pushProfileToCloud();
      };
    }
    if ($('set-sfx-vol')) {
      $('set-sfx-vol').oninput = e => {
        const pct = Number(e.target.value);
        if ($('set-sfx-val')) $('set-sfx-val').textContent = `${pct}%`;
        const next = saveUserSettings({ sfxVolume: pct / 100 });
        audio.setVolumes(next);
      };
      $('set-sfx-vol').onchange = () => audio.playClick(620);
    }
    if ($('set-amb-vol')) {
      $('set-amb-vol').oninput = e => {
        const pct = Number(e.target.value);
        if ($('set-amb-val')) $('set-amb-val').textContent = `${pct}%`;
        const next = saveUserSettings({ ambientVolume: pct / 100 });
        audio.setVolumes(next);
      };
    }
    if ($('btn-toggle-lowpower')) {
      $('btn-toggle-lowpower').onclick = () => {
        const cur = getUserSettings();
        const next = saveUserSettings({ lowPowerMode: !cur.lowPowerMode });
        audio.playClick(540);
        this.engine.settings = next;
        if (this.engine.running) this.engine.resize();
        this.openSettingsModal();
        this.showToast(next.lowPowerMode ? '🔋 Ahorro de batería activado' : '⚡ Gráficos completos activados');
      };
    }
    if ($('btn-toggle-colorblind')) {
      $('btn-toggle-colorblind').onclick = () => {
        const cur = getUserSettings();
        const next = saveUserSettings({ colorblindMode: !cur.colorblindMode });
        audio.playClick(540);
        this.engine.settings = next;
        this.openSettingsModal();
        this.showToast(next.colorblindMode ? '👁️ Modo Daltónico (Alto Contraste) activado' : '👁️ Colores estándar restaurados');
      };
    }

    // Mundial 2026 & Eurocopa (Selecciones Nacionales)
    if ($('btn-open-intl')) {
      $('btn-open-intl').onclick = () => {
        audio.playClick(580);
        if (this.state.intlCup) this.renderIntlHub();
        else {
          this.renderIntlSetup();
          this.showView('view-intl-setup');
        }
      };
    }
    if ($('btn-back-home-intl')) $('btn-back-home-intl').onclick = () => this.renderHome();
    if ($('btn-intl-hub-home')) $('btn-intl-hub-home').onclick = () => this.renderHome();
    if ($('intl-setup-comp-seg')) {
      $('intl-setup-comp-seg').querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          audio.playClick(540);
          this.state.intlSetupComp = b.dataset.comp;
          this.renderIntlSetup();
        };
      });
    }
    if ($('intl-setup-diff-seg')) {
      $('intl-setup-diff-seg').querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          audio.playClick(540);
          this.state.intlSetupDiff = b.dataset.diff;
          this.renderIntlSetup();
        };
      });
    }
    if ($('intl-search')) {
      $('intl-search').oninput = e => {
        this.state.intlSetupSearch = e.target.value;
        this.renderIntlSetup();
      };
    }
    if ($('btn-confirm-intl')) {
      $('btn-confirm-intl').onclick = () => {
        const team = TEAM_MAP[this.state.intlSetupTeamId];
        if (!team) return;
        this.state.intlCup = createInternationalCup(
          this.state.intlSetupComp,
          team.id,
          this.state.intlSetupDiff
        );
        saveIntlCup(this.state.intlCup);
        pushProfileToCloud();
        audio.playPerfectLock();
        this.renderIntlHub();
        this.showToast(`🌍 Sorteo de ${INTERNATIONAL_COMPETITIONS[this.state.intlSetupComp].name} completado`);
      };
    }
    if ($('btn-play-intl-match')) {
      $('btn-play-intl-match').onclick = () => {
        const cup = this.state.intlCup;
        if (!cup) return;
        const pending = findTeamMatchInIntlStage(cup.tournament, cup.userTeamId);
        if (!pending) return;
        const userSide = pending.match.home === cup.userTeamId ? 'home' : 'away';
        this.launchMatch({
          source: 'intl_cup',
          mode: pending.isKnockout ? 'knockout' : 'league',
          homeTeam: TEAM_MAP[pending.match.home],
          awayTeam: TEAM_MAP[pending.match.away],
          userSide,
          compId: cup.compId,
          stageLabel: pending.stageLabel,
          competitionTheme: cup.compId,
          matchLabel: `${pending.compInfo.abbr} · ${pending.stageLabel}`,
          difficulty: cup.difficulty
        });
      };
    }
    if ($('btn-sim-intl-rest')) {
      $('btn-sim-intl-rest').onclick = () => {
        const cup = this.state.intlCup;
        if (!cup) return;
        while (getIntlStage(cup.tournament) !== 'finished') {
          resolveIntlStage(cup.tournament, null);
        }
        saveIntlCup(cup);
        pushProfileToCloud();
        this.renderIntlHub();
        this.showToast(`🏆 Campeón: ${TEAM_MAP[cup.tournament.champion].name}`);
      };
    }
    const resetIntl = () => {
      this.renderIntlSetup();
      this.showView('view-intl-setup');
    };
    if ($('btn-reset-intl')) {
      $('btn-reset-intl').onclick = () => {
        this.showConfirm('Nuevo Torneo de Selecciones', '¿Sortear un nuevo Mundial o Eurocopa? Se sustituirá el torneo actual.', resetIntl);
      };
    }
    if ($('btn-new-intl-done')) $('btn-new-intl-done').onclick = resetIntl;

    // Recuperar contraseña en Auth (#9)
    if ($('btn-auth-forgot')) {
      $('btn-auth-forgot').onclick = async () => {
        const email = $('auth-email').value.trim();
        const fb = $('auth-feedback');
        fb.style.display = 'none';
        try {
          await cloudService.sendPasswordReset(email);
          fb.className = 'auth-feedback ok';
          fb.textContent = '📧 ¡Enlace enviado! Revisa tu correo (y Spam) para elegir una nueva contraseña.';
          fb.style.display = 'block';
        } catch (err) {
          fb.className = 'auth-feedback err';
          fb.textContent = err?.message || 'Introduce tu email para recuperar la contraseña.';
          fb.style.display = 'block';
        }
      };
    }
    if ($('btn-close-auth-recovery')) {
      $('btn-close-auth-recovery').onclick = () => $('modal-auth').classList.remove('open');
    }
    if ($('auth-recovery-form')) {
      $('auth-recovery-form').onsubmit = async e => {
        e.preventDefault();
        const pw = $('auth-new-password').value;
        const fb = $('auth-recovery-feedback');
        const btn = $('btn-auth-save-password');
        fb.style.display = 'none';
        btn.disabled = true;
        try {
          await cloudService.updatePassword(pw);
          fb.className = 'auth-feedback ok';
          fb.textContent = '✅ Contraseña actualizada correctamente.';
          fb.style.display = 'block';
          this.showToast('🔑 Contraseña actualizada');
          setTimeout(() => $('modal-auth').classList.remove('open'), 1100);
        } catch (err) {
          fb.className = 'auth-feedback err';
          fb.textContent = err?.message || 'Error al actualizar la contraseña.';
          fb.style.display = 'block';
        } finally {
          btn.disabled = false;
        }
      };
    }
    $('btn-account').onclick = () => { audio.playClick(560); this.openAuthModal('login'); };
    $('btn-home-account').onclick = () => { audio.playClick(560); this.openAuthModal('login'); };
    $('btn-close-auth-guest').onclick = () => $('modal-auth').classList.remove('open');
    $('btn-close-auth-user').onclick = () => $('modal-auth').classList.remove('open');

    $('auth-mode-tabs').querySelectorAll('button').forEach(b => {
      b.onclick = () => { audio.playClick(520); this.setAuthMode(b.dataset.mode); };
    });

    $('auth-form').onsubmit = async e => {
      e.preventDefault();
      const email = $('auth-email').value.trim();
      const password = $('auth-password').value;
      const displayName = $('auth-name').value.trim();
      const submitBtn = $('btn-auth-submit');
      const fb = $('auth-feedback');

      fb.style.display = 'none';
      submitBtn.disabled = true;
      const origTxt = submitBtn.textContent;
      submitBtn.textContent = '⏳ Conectando...';

      try {
        if (this.state.authMode === 'signup') {
          const res = await cloudService.signUp(email, password, displayName);
          if (res.needsEmailConfirm) {
            fb.className = 'auth-feedback ok';
            fb.textContent = '✅ ¡Cuenta creada! Revisa tu correo (también Spam) y pulsa el enlace de confirmación para entrar.';
            fb.style.display = 'block';
          } else {
            await this.performCloudSync(true);
            $('modal-auth').classList.remove('open');
          }
        } else {
          await cloudService.signIn(email, password);
          await this.performCloudSync(true);
          $('modal-auth').classList.remove('open');
        }
      } catch (err) {
        fb.className = 'auth-feedback err';
        fb.textContent = err?.message || 'Error al iniciar sesión.';
        fb.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = origTxt;
      }
    };

    $('btn-cloud-sync-now').onclick = async () => {
      audio.playClick(560);
      await this.performCloudSync(true);
    };
    $('btn-auth-open-saves').onclick = () => {
      $('modal-auth').classList.remove('open');
      this.openSavesModal();
    };
    $('btn-auth-logout').onclick = async () => {
      audio.playClick(460);
      await cloudService.signOut();
      clearLocalSavesForAccountSwitch();
      this.state.career = null;
      $('modal-auth').classList.remove('open');
      this.updateCloudAccountUI();
      this.renderHome();
      this.showToast('Sesión cerrada correctamente');
    };

    window.addEventListener('online', () => {
      if (cloudService.isLoggedIn()) this.performCloudSync(false);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && cloudService.isLoggedIn() && !this.engine.running) {
        this.performCloudSync(false);
      }
    });

    $('btn-open-saves').onclick = () => this.openSavesModal();
    $('btn-home-saves').onclick = () => this.openSavesModal();
    $('btn-hub-saves').onclick = () => this.openSavesModal();
    $('btn-close-saves').onclick = () => $('modal-saves').classList.remove('open');

    const toggleSound = () => { audio.toggleMute(); this.updateSoundButtons(); };
    $('btn-sound').onclick = toggleSound;
    $('btn-match-sound').onclick = toggleSound;

    // Export / Import JSON
    $('btn-export-json').onclick = () => {
      if (!this.state.career) return;
      const data = JSON.stringify({ exportedAt: new Date().toISOString(), career: this.state.career }, null, 2);
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `strike11_${this.state.career.userTeamId}_${this.state.career.seasonYear}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.showToast('Archivo JSON exportado');
    };

    $('btn-import-json').onclick = () => $('input-import-json').click();
    $('input-import-json').onchange = e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const cand = parsed.career || parsed;
          if (!validateCareer(cand)) throw new Error('invalid');
          this.state.career = cand;
          autoSaveCareer(cand);
          $('modal-saves').classList.remove('open');
          const userLg = LEAGUES[cand.userLeague];
          this.state.hubCountryView = userLg.countryId;
          this.state.hubTierView = userLg.tier;
          this.renderCareerHub();
          this.showToast('Carrera importada correctamente');
        } catch (_) {
          this.showToast('Archivo JSON no válido para esta versión');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    };

    // Home navigation
    $('btn-start-career').onclick = () => {
      const go = () => { this.renderCareerSetup(); this.showView('view-career-setup'); };
      if (this.state.career) {
        this.showConfirm('Nueva Carrera', 'Ya tienes una carrera en autoguardado. ¿Deseas empezar una nueva?', go);
      } else {
        go();
      }
    };
    $('btn-continue-career').onclick = () => {
      if (!this.state.career) return;
      const userLg = LEAGUES[this.state.career.userLeague];
      this.state.hubCountryView = userLg.countryId;
      this.state.hubTierView = userLg.tier;
      this.state.fixturesViewRound = Math.min(
        this.state.career.roundsPlayed[this.state.career.userLeague],
        this.state.career.schedules[this.state.career.userLeague].length - 1
      );
      const userEuro = getClubEuropeanComp(this.state.career, this.state.career.userTeamId);
      if (userEuro) this.state.hubEuroView = userEuro;
      this.renderCareerHub();
    };
    $('btn-open-euro-cup').onclick = () => {
      audio.playClick(580);
      if (this.state.euroCup && getTournamentStage(this.state.euroCup.tournament) !== 'finished') {
        this.renderEuroCupHub();
      } else {
        this.renderEuroSetup();
        this.showView('view-euro-setup');
      }
    };
    $('btn-back-home-euro').onclick = () => this.renderHome();
    $('btn-euro-hub-home').onclick = () => this.renderHome();
    $('btn-open-quick').onclick = () => { this.renderQuickSetup(); this.showView('view-quick-setup'); };
    $('btn-open-survival').onclick = () => {
      audio.playClick(580);
      this.renderSurvivalView();
    };
    $('btn-open-challenges').onclick = () => {
      audio.playClick(580);
      this.renderChallengesView();
    };
    $('btn-back-home-challenges').onclick = () => this.renderHome();
    $('btn-back-home-survival').onclick = () => this.renderHome();
    $('survival-search').oninput = e => {
      this.state.survivalSearch = e.target.value;
      this.renderSurvivalView();
    };
    $('btn-start-survival-run').onclick = () => {
      audio.playPerfectLock();
      this.startSurvivalRun(this.state.survivalTeamId);
    };
    $('btn-play-survival-match').onclick = () => {
      const run = this.state.survivalRun;
      if (!run || run.over) return;
      const home = TEAM_MAP[run.userTeamId];
      const away = TEAM_MAP[run.nextRivalId];
      this.launchMatch({
        source: 'survival',
        mode: 'knockout',
        homeTeam: home,
        awayTeam: away,
        userSide: 'home',
        competitionTheme: run.streak >= 4 ? 'ucl' : (LEAGUES[home.league] ? home.league : 'ucl'),
        matchLabel: `Supervivencia · Ronda ${run.streak + 1}`,
        difficulty: run.difficulty
      });
    };
    $('btn-restart-survival').onclick = () => {
      const teamId = this.state.survivalRun?.userTeamId || this.state.survivalTeamId;
      this.startSurvivalRun(teamId);
    };
    $('btn-quit-survival').onclick = () => {
      this.state.survivalRun = null;
      this.renderHome();
    };

    // Standalone Copa Europea setup & hub controls
    $('euro-setup-comp-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.euroSetupComp = b.dataset.comp;
        this.renderEuroSetup();
      };
    });
    $('euro-setup-diff-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.euroSetupDiff = b.dataset.diff;
        this.renderEuroSetup();
      };
    });
    $('euro-search').oninput = e => {
      this.state.euroSetupSearch = e.target.value;
      this.renderEuroSetup();
    };
    $('btn-confirm-euro').onclick = () => {
      const team = TEAM_MAP[this.state.euroSetupTeamId];
      if (!team) return;
      this.state.euroCup = createStandaloneEuropeanCup(
        this.state.euroSetupComp,
        team.id,
        this.state.euroSetupDiff
      );
      saveEuroCup(this.state.euroCup);
      audio.playPerfectLock();
      this.renderEuroCupHub();
      this.showToast(`⭐ Sorteo de ${EUROPEAN_COMPETITIONS[this.state.euroSetupComp].shortName} completado`);
    };
    $('btn-play-euro-cup-match').onclick = () => {
      const cup = this.state.euroCup;
      if (!cup) return;
      const pending = findTeamMatchInCurrentStage(cup.tournament, cup.userTeamId);
      if (!pending) return;
      const userSide = pending.match.home === cup.userTeamId ? 'home' : 'away';
      this.launchMatch({
        source: 'euro_cup',
        mode: pending.isKnockout ? 'knockout' : 'league',
        homeTeam: TEAM_MAP[pending.match.home],
        awayTeam: TEAM_MAP[pending.match.away],
        userSide,
        compId: cup.compId,
        stageLabel: pending.stageLabel,
        competitionTheme: cup.compId,
        matchLabel: `${pending.compInfo.abbr} · ${pending.stageLabel}`,
        difficulty: cup.difficulty
      });
    };
    $('btn-sim-euro-cup-rest').onclick = () => {
      const cup = this.state.euroCup;
      if (!cup) return;
      while (getTournamentStage(cup.tournament) !== 'finished') {
        resolveEuropeanStage(cup.tournament, null);
      }
      saveEuroCup(cup);
      this.renderEuroCupHub();
      this.showToast(`🏆 Campeón: ${TEAM_MAP[cup.tournament.champion].name}`);
    };
    const resetEuroCup = () => {
      this.renderEuroSetup();
      this.showView('view-euro-setup');
    };
    $('btn-reset-euro-cup').onclick = () => {
      this.showConfirm('Nueva Copa Europea', '¿Sortear una nueva edición europea? Se sustituirá el torneo actual.', resetEuroCup);
    };
    $('btn-new-euro-cup-done').onclick = resetEuroCup;
    $('btn-back-home-1').onclick = () => this.renderHome();
    $('btn-back-home-2').onclick = () => this.renderHome();

    // Career setup controls
    $('career-tier-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.setupTier = Number(b.dataset.tier);
        this.state.setupSearch = '';
        $('career-search').value = '';
        this.renderCareerSetup();
      };
    });
    $('career-search').oninput = e => {
      this.state.setupSearch = e.target.value;
      this.renderCareerSetup();
    };
    $('career-format-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        $('career-format-seg').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        this.state.setupFmt = b.dataset.fmt;
        this.renderCareerSetup();
      };
    });
    $('career-diff-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        $('career-diff-seg').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        this.state.setupDiff = b.dataset.diff;
      };
    });
    $('btn-confirm-career').onclick = () => {
      const club = TEAM_MAP[this.state.setupTeamId];
      if (!club || !LEAGUES[club.league]) return;
      this.state.career = createCareer({
        leagueId: club.league,
        userTeamId: club.id,
        format: this.state.setupFmt,
        difficulty: this.state.setupDiff
      });
      const lg = LEAGUES[club.league];
      this.state.hubCountryView = lg.countryId;
      this.state.hubTierView = lg.tier;
      this.state.fixturesViewRound = 0;
      const userEuro = getClubEuropeanComp(this.state.career, club.id);
      if (userEuro) this.state.hubEuroView = userEuro;
      autoSaveCareer(this.state.career);
      this.renderCareerHub();
      if (this.state.career.pendingEvent) {
        setTimeout(() => this.openPendingEventModal(), 260);
      }
    };

    // Eventos de prensa / vestuario / directiva
    $('btn-open-pending-event').onclick = () => {
      audio.playClick(580);
      this.openPendingEventModal();
    };
    $('btn-event-later').onclick = () => {
      $('modal-career-event').classList.remove('open');
    };
    $('btn-trigger-press').onclick = () => {
      const c = this.state.career;
      if (!c || c.pendingEvent || c.stage === 'season_end') return;
      ensureCareerEventsState(c);
      if (c.lastVoluntaryEventMatch === c.matchesPlayedCount) return;
      const nextAct = getNextUserAction(c);
      const ev = generateContextualCareerEvent(c, { nextAction: nextAct, voluntary: true });
      if (ev) {
        c.pendingEvent = ev;
        c.lastVoluntaryEventMatch = c.matchesPlayedCount;
        autoSaveCareer(c);
        this.renderCareerHub();
        this.openPendingEventModal();
      }
    };

    // Career Hub tabs (Desktop + Mobile bottom nav synced)
    $('hub-tabs').querySelectorAll('button').forEach(b => {
      b.onclick = () => { audio.playClick(540); this.switchHubTab(b.dataset.tab); };
    });
    $('hub-mobile-nav').querySelectorAll('button').forEach(b => {
      b.onclick = () => { audio.playClick(540); this.switchHubTab(b.dataset.tab); };
    });

    $('btn-toggle-table-mode').onclick = () => {
      audio.playClick(520);
      this.state.tableDetailed = !this.state.tableDetailed;
      this.renderStandingsTable();
    };

    $('hub-tier-filter').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.hubTierView = Number(b.dataset.tier);
        const lgId = this.getActiveHubLeagueId();
        const c = this.state.career;
        this.state.fixturesViewRound = Math.min(c.roundsPlayed[lgId], c.schedules[lgId].length - 1);
        this.renderHubSubFilters();
        this.renderStandingsTable();
        this.renderFixturesRound();
      };
    });

    $('hub-euro-filter').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.hubEuroView = b.dataset.comp;
        this.renderHubSubFilters();
        this.renderCareerEuropeTab();
      };
    });

    $('btn-prev-round').onclick = () => { if (this.state.fixturesViewRound > 0) { this.state.fixturesViewRound--; this.renderFixturesRound(); } };
    $('btn-next-round').onclick = () => { this.state.fixturesViewRound++; this.renderFixturesRound(); };

    $('btn-play-next').onclick = () => {
      const c = this.state.career;
      if (!c) return;
      const act = getNextUserAction(c);
      const getClub = id => getEffectiveClub(c, id) || TEAM_MAP[id];
      const specOrder = c.specialistOrder || [0, 1, 2, 3, 4];
      if (act.type === 'league') {
        this.launchMatch({
          source: 'career_league',
          mode: 'league',
          homeTeam: getClub(act.homeId),
          awayTeam: getClub(act.awayId),
          userSide: act.userSide,
          roundIndex: act.roundIndex,
          competitionTheme: act.leagueId,
          matchLabel: `${act.leagueInfo.shortName} · J${act.roundIndex + 1}`,
          difficulty: c.difficulty,
          specialistOrder: specOrder,
          careerMods: getCareerMatchModifiers(c, act.userSide === 'home')
        });
      } else if (act.type === 'europe') {
        this.launchMatch({
          source: 'career_europe',
          mode: act.isKnockout ? 'knockout' : 'league',
          homeTeam: getClub(act.homeId),
          awayTeam: getClub(act.awayId),
          userSide: act.userSide,
          compId: act.compId,
          stageLabel: act.stageLabel,
          competitionTheme: act.compId,
          matchLabel: `${act.compInfo.abbr} · ${act.stageLabel}`,
          difficulty: c.difficulty,
          specialistOrder: specOrder,
          careerMods: getCareerMatchModifiers(c, act.userSide === 'home')
        });
      } else if (act.type === 'cup') {
        this.launchMatch({
          source: 'career_cup',
          mode: 'knockout',
          homeTeam: getClub(act.homeId),
          awayTeam: getClub(act.awayId),
          userSide: act.userSide,
          countryId: act.countryId,
          stageLabel: act.stageLabel,
          competitionTheme: c.userLeague,
          matchLabel: `${act.cupInfo.abbr} · ${act.stageLabel}`,
          difficulty: c.difficulty,
          specialistOrder: specOrder,
          careerMods: getCareerMatchModifiers(c, act.userSide === 'home')
        });
      } else if (act.type === 'supercup') {
        this.launchMatch({
          source: 'career_supercup',
          mode: 'knockout',
          homeTeam: getClub(act.homeId),
          awayTeam: getClub(act.awayId),
          userSide: act.userSide,
          supercupId: act.supercupId,
          supercupTitle: act.title,
          competitionTheme: act.theme,
          matchLabel: `${act.icon} ${act.shortTitle}`,
          difficulty: c.difficulty,
          specialistOrder: specOrder,
          careerMods: getCareerMatchModifiers(c, act.userSide === 'home')
        });
      } else if (act.type === 'playoff') {
        this.launchMatch({
          source: 'career_playoff',
          mode: 'knockout',
          homeTeam: getClub(act.homeId),
          awayTeam: getClub(act.awayId),
          userSide: act.userSide,
          competitionTheme: act.leagueId,
          matchLabel: `Playoff Ascenso · ${act.targetLeagueInfo.shortName}`,
          difficulty: c.difficulty,
          specialistOrder: specOrder,
          careerMods: getCareerMatchModifiers(c, act.userSide === 'home')
        });
      }
    };

    $('btn-view-season-summary').onclick = () => this.showSeasonSummaryModal();
    $('btn-season-close').onclick = () => $('modal-season-end').classList.remove('open');
    $('btn-season-next').onclick = () => {
      const c = this.state.career;
      advanceCareerSeason(c);
      autoSaveCareer(c);
      $('modal-season-end').classList.remove('open');
      const userLg = LEAGUES[c.userLeague];
      this.state.hubCountryView = userLg.countryId;
      this.state.hubTierView = userLg.tier;
      this.state.fixturesViewRound = 0;
      const userEuro = getClubEuropeanComp(c, c.userTeamId);
      if (userEuro) this.state.hubEuroView = userEuro;
      this.renderCareerHub();
      this.showToast(`¡Arranca la temporada ${formatSeasonLabel(c.seasonYear)}!`);
    };

    $('btn-reset-career').onclick = () => {
      this.showConfirm('Nueva Carrera', '¿Configurar una nueva carrera 2026/27?', () => {
        this.renderCareerSetup();
        this.showView('view-career-setup');
      });
    };

    // Quick Match controls
    $('quick-mobile-side').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        audio.playClick(540);
        this.state.quickMobileSide = b.dataset.side;
        this.renderQuickSetup();
      };
    });
    $('quick-theme-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        $('quick-theme-seg').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        this.state.quickTheme = b.dataset.theme;
        this.renderQuickSetup();
      };
    });
    $('quick-diff-seg').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        $('quick-diff-seg').querySelectorAll('button').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        this.state.quickDiff = b.dataset.diff;
        this.renderQuickSetup();
      };
    });
    $('btn-quick-swap-side').onclick = () => {
      audio.playClick(560);
      this.state.quickUserSide = this.state.quickUserSide === 'home' ? 'away' : 'home';
      this.renderQuickSetup();
    };
    $('btn-start-quick-match').onclick = () => {
      const p1 = TEAM_MAP[this.state.quickP1Id];
      const cpu = TEAM_MAP[this.state.quickCpuId];
      const isAway = this.state.quickUserSide === 'away';
      const home = isAway ? cpu : p1;
      const away = isAway ? p1 : cpu;
      const theme = this.state.quickTheme === 'auto'
        ? (LEAGUES[home.league] ? home.league : 'ucl')
        : this.state.quickTheme;
      const lbl = EUROPEAN_COMPETITIONS[theme]
        ? EUROPEAN_COMPETITIONS[theme].shortName
        : (LEAGUES[theme]?.shortName || 'Amistoso');
      this.launchMatch({
        source: 'quick',
        mode: 'quick',
        homeTeam: home,
        awayTeam: away,
        userSide: isAway ? 'away' : 'home',
        competitionTheme: theme,
        matchLabel: `${lbl} · Partido Rápido`,
        difficulty: this.state.quickDiff
      });
    };

    // Cerrar modales con tecla Escape
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        ['modal-saves', 'modal-auth', 'modal-club-upgrades', 'modal-achievements', 'modal-confirm'].forEach(id => {
          $(id)?.classList.remove('open');
        });
      }
    });

    // Match screen controls
    $('shot-style-pad').querySelectorAll('button').forEach(b => {
      b.onclick = () => this.engine.setShotStyle(b.dataset.style);
    });
    $('btn-match-replay').onclick = () => this.engine.playLastReplay();
    $('btn-match-action').onclick = () => this.engine.handleActionInput(false);
    $('btn-dive-left').onclick = () => this.engine.quickDive('left');
    $('btn-dive-center').onclick = () => this.engine.quickDive('center');
    $('btn-dive-right').onclick = () => this.engine.quickDive('right');

    $('btn-exit-match').onclick = () => {
      this.showConfirm('Abandonar partido', 'Si sales ahora, esta tanda no se guardará.', () => {
        this.engine.stop();
        const src = this.state.activeMatchContext?.source;
        if (src === 'career_league' || src === 'career_europe' || src === 'career_playoff' || src === 'career_cup' || src === 'career_supercup') this.renderCareerHub();
        else if (src === 'euro_cup') this.renderEuroCupHub();
        else if (src === 'survival') this.renderSurvivalView();
        else if (src === 'daily' || src === 'legend') this.renderChallengesView();
        else this.renderHome();
      });
    };
  }
}
