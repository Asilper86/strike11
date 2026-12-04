import { LEAGUES, EUROPEAN_COMPETITIONS, TEAM_MAP } from '../data/index.js';
import { findDerbyInfo, NATIONAL_CUPS } from '../data/derbies.js';
import { computeStandings } from './Simulation.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const REPORTERS = [
  'Marca Deportiva · Sala de Prensa',
  'Radio Estadio · Zona Mixta',
  'Diario STRIKE11 · Portada',
  'TV Broadcast · Micrófono a pie de campo',
  'El Vestuario · Informe Interno'
];

/**
 * Inicializa (de forma retrocompatible con partidas ya guardadas) los datos de prensa,
 * moral, afición, directiva, buffs activos y feed de noticias de la carrera.
 */
export function ensureCareerEventsState(career) {
  if (!career) return;
  if (!career.clubPulse) {
    career.clubPulse = { morale: 72, fans: 70, board: 72 };
  }
  if (!Array.isArray(career.activeBuffs)) career.activeBuffs = [];
  if (!Array.isArray(career.newsFeed)) career.newsFeed = [];
  if (typeof career.streak !== 'number') career.streak = 0;
  if (typeof career.matchesPlayedCount !== 'number') career.matchesPlayedCount = 0;
  if (typeof career.lastVoluntaryEventMatch !== 'number') career.lastVoluntaryEventMatch = -1;
  if (!('pendingEvent' in career)) career.pendingEvent = null;
}

/**
 * Agrega un titular al periódico de la carrera (máximo 18 entradas recientes)
 */
export function pushCareerNews(career, { tag, icon, headline, body, impact = '' }) {
  ensureCareerEventsState(career);
  const lg = LEAGUES[career.userLeague];
  const rNum = (career.roundsPlayed?.[career.userLeague] ?? 0);
  career.newsFeed.unshift({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tag,
    icon,
    headline,
    body,
    impact,
    stamp: lg ? `${lg.shortName} · J${Math.max(1, rNum)}` : 'Carrera'
  });
  if (career.newsFeed.length > 18) career.newsFeed.length = 18;
}

/**
 * Construye los modificadores reales de partido a partir de la moral, afición y buffs activos
 */
export function getCareerMatchModifiers(career, isHome = true) {
  ensureCareerEventsState(career);
  const pulse = career.clubPulse;

  // Moral: 70 es neutro; >80 da calma y zona verde; <48 añade presión
  const moraleDelta = (pulse.morale - 68) / 100;
  // Afición en casa: grada encendida presiona ligeramente al rival
  const homeFansDelta = isHome ? (pulse.fans - 65) / 100 : 0;

  const upg = career.clubUpgrades || {};
  const stadiumLvl = upg.stadium || 0;

  let sweetSpotBonus = clamp(moraleDelta * 0.032 + (upg.strikers || 0) * 0.003, -0.02, 0.022);
  let meterCalmBonus = clamp(moraleDelta * 0.10 + (upg.mentality || 0) * 0.012, -0.05, 0.065);
  let userGkReachBonus = (upg.keeper || 0) * 0.006;
  let hintLeadBonus = (upg.mentality || 0) * 0.01;
  let rivalMissBonus = clamp(homeFansDelta * 0.026, -0.008, 0.016);
  let rivalGkReadPenalty = 0;

  const activeLabels = [];
  const stadiumEffects = {
    tifoMosaic: isHome && (pulse.fans >= 86 || stadiumLvl >= 3),
    flares: isHome && (pulse.fans >= 88 || stadiumLvl >= 4),
    gkTribute: false,
    laserShow: isHome && (pulse.fans >= 84 || stadiumLvl >= 2),
    fireworks: isHome && (career.streak >= 3 || stadiumLvl >= 3),
    tickerTape: isHome && (pulse.fans >= 78 || stadiumLvl >= 1),
    mexicanWave: isHome && (pulse.fans >= 74 || stadiumLvl >= 1),
    phoneLights: false,
    scarfWall: isHome && (pulse.fans >= 76 || stadiumLvl >= 2),
    goalPyro: isHome && (pulse.fans >= 75 || career.streak >= 2 || stadiumLvl >= 2),
    skyBanner: isHome && stadiumLvl >= 3,
    bannerText: isHome && (pulse.fans >= 86 || stadiumLvl >= 3) ? 'LA GRADA RUGE CONTIGO' : ''
  };

  for (const buff of career.activeBuffs) {
    activeLabels.push(buff.label);
    if (buff.sweetSpotBonus) sweetSpotBonus += buff.sweetSpotBonus * 0.72;
    if (buff.meterCalmBonus) meterCalmBonus += buff.meterCalmBonus * 0.72;
    if (buff.userGkReachBonus) userGkReachBonus += buff.userGkReachBonus * 0.72;
    if (buff.hintLeadBonus) hintLeadBonus += buff.hintLeadBonus * 0.72;
    if (buff.rivalMissBonus) rivalMissBonus += buff.rivalMissBonus * 0.72;
    if (buff.rivalGkReadPenalty) rivalGkReadPenalty += buff.rivalGkReadPenalty * 0.72;

    if (buff.id === 'fn_atmos' || buff.id === 'po_roar' || buff.id === 'cr_fans' || buff.id === 'st_tickertape') {
      stadiumEffects.tifoMosaic = true;
      stadiumEffects.flares = buff.id === 'fn_atmos' || buff.id === 'po_roar';
      stadiumEffects.tickerTape = true;
      stadiumEffects.scarfWall = true;
      stadiumEffects.bannerText = buff.id === 'po_roar'
        ? 'CALDERA TOTAL EN LA GRADA'
        : buff.id === 'cr_fans'
          ? 'LA AFICIÓN EMPUJA AL EQUIPO'
          : buff.id === 'st_tickertape'
            ? 'LLUVIA DE PAPELILLOS Y BUFANDAS'
            : 'MOSAICO ÉPICO EN LA GRADA';
    }
    if (buff.id === 'fn_gk' || buff.id === 'eu_gk' || buff.id === 'str_gk' || buff.id === 'gk_intro' || buff.id === 'tr_gk' || buff.id === 'st_socios_gk') {
      stadiumEffects.gkTribute = true;
    }
    if (buff.id === 'st_gala_laser' || buff.id === 'eu_fire' || buff.id === 'str_fire') {
      stadiumEffects.laserShow = true;
      stadiumEffects.fireworks = true;
      stadiumEffects.goalPyro = true;
      if (!stadiumEffects.bannerText) stadiumEffects.bannerText = 'NOCHE DE GALA Y LÁSERES';
    }
    if (buff.id === 'st_lights' || buff.id === 'po_calm' || buff.id === 'mg_calm') {
      stadiumEffects.phoneLights = true;
      stadiumEffects.mexicanWave = true;
      if (!stadiumEffects.bannerText) stadiumEffects.bannerText = 'MAREA DE LINTERNAS EN LA GRADA';
    }
    if (buff.id === 'st_pyro' || buff.id === 'mg_feint') {
      stadiumEffects.flares = true;
      stadiumEffects.goalPyro = true;
      stadiumEffects.skyBanner = true;
      if (!stadiumEffects.bannerText) stadiumEffects.bannerText = 'INFIERNO EN EL ESTADIO';
    }
    if (buff.id === 'st_wave' || buff.id === 'st_socios_wave') {
      stadiumEffects.mexicanWave = true;
      stadiumEffects.tickerTape = true;
      stadiumEffects.scarfWall = true;
      stadiumEffects.skyBanner = true;
      if (!stadiumEffects.bannerText) stadiumEffects.bannerText = 'ESTADIO LLENO · OLA GIGANTE';
    }
  }

  return {
    morale: pulse.morale,
    fans: pulse.fans,
    board: pulse.board,
    sweetSpotBonus: clamp(sweetSpotBonus, -0.025, 0.032),
    meterCalmBonus: clamp(meterCalmBonus, -0.07, 0.085),
    userGkReachBonus: clamp(userGkReachBonus, -0.03, 0.048),
    hintLeadBonus: clamp(hintLeadBonus, -0.04, 0.075),
    rivalMissBonus: clamp(rivalMissBonus, -0.02, 0.032),
    rivalGkReadPenalty: clamp(rivalGkReadPenalty, -0.04, 0.055),
    activeLabels,
    stadiumEffects
  };
}

/**
 * Consume los buffs de 1 partido y actualiza moral/afición/directiva según el resultado del partido
 */
export function processPostMatchCareerPulse(career, {
  userGoals,
  rivalGoals,
  rivalTeam,
  source,
  compId = null,
  nextAction = null
}) {
  ensureCareerEventsState(career);
  const userTeam = TEAM_MAP[career.userTeamId];
  const won = userGoals > rivalGoals;
  const drew = userGoals === rivalGoals;

  career.matchesPlayedCount++;
  if (won) career.streak = career.streak >= 0 ? career.streak + 1 : 1;
  else if (drew) career.streak = 0;
  else career.streak = career.streak <= 0 ? career.streak - 1 : -1;

  // Evaluar primas o buffs con condición de victoria antes de consumirlos
  let extraBoard = 0;
  let extraMorale = 0;
  for (const b of career.activeBuffs) {
    if (b.winBonusBoard && won) extraBoard += b.winBonusBoard;
    if (b.winBonusMorale && won) extraMorale += b.winBonusMorale;
  }

  // Decrementar duración de buffs activos
  career.activeBuffs = career.activeBuffs
    .map(b => ({ ...b, matchesLeft: (b.matchesLeft ?? 1) - 1 }))
    .filter(b => b.matchesLeft > 0);

  // Actualizar pulsos del club según resultado y entidad del rival
  const bigRival = rivalTeam && rivalTeam.rating >= 85;
  const euroMult = source === 'career_europe' || source === 'career_playoff' ? 1.4 : 1.0;

  if (won) {
    career.clubPulse.morale = clamp(Math.round(career.clubPulse.morale + (bigRival ? 7 : 4) * euroMult + extraMorale), 15, 100);
    career.clubPulse.fans = clamp(Math.round(career.clubPulse.fans + (bigRival ? 8 : 4) * euroMult), 15, 100);
    career.clubPulse.board = clamp(Math.round(career.clubPulse.board + (bigRival ? 6 : 3) * euroMult + extraBoard), 15, 100);
  } else if (drew) {
    career.clubPulse.morale = clamp(career.clubPulse.morale + (bigRival ? 2 : -1), 15, 100);
    career.clubPulse.fans = clamp(career.clubPulse.fans + (bigRival ? 2 : 0), 15, 100);
  } else {
    career.clubPulse.morale = clamp(Math.round(career.clubPulse.morale - (bigRival ? 3 : 6) * euroMult), 15, 100);
    career.clubPulse.fans = clamp(Math.round(career.clubPulse.fans - (bigRival ? 2 : 5) * euroMult), 15, 100);
    career.clubPulse.board = clamp(Math.round(career.clubPulse.board - (bigRival ? 2 : 5) * euroMult), 15, 100);
  }

  // Titular automático del partido en prensa
  const scoreStr = `${userGoals}-${rivalGoals}`;
  const userLg = LEAGUES[career.userLeague];
  const compTag = source === 'career_playoff'
    ? 'PLAYOFF'
    : source === 'career_cup'
      ? (NATIONAL_CUPS[userLg?.countryId]?.abbr || 'COPA')
      : source === 'career_europe' && compId
        ? EUROPEAN_COMPETITIONS[compId].abbr
        : userLg.shortName;

  const derby = rivalTeam ? findDerbyInfo(career.userTeamId, rivalTeam.id) : null;
  if (won && derby) {
    pushCareerNews(career, {
      tag: derby.name,
      icon: '🔥',
      headline: `¡${userTeam.name} conquista ${derby.name} (${scoreStr}) ante ${rivalTeam.name}!`,
      body: `Triunfo inolvidable en la máxima rivalidad. La afición celebra por todo lo alto una victoria histórica.`,
      impact: 'Euforia total en la ciudad'
    });
  } else if (won && bigRival) {
    pushCareerNews(career, {
      tag: compTag,
      icon: '🔥',
      headline: `¡Golpe de autoridad! ${userTeam.name} tumba a ${rivalTeam.name} (${scoreStr})`,
      body: `La prensa europea elogia la sangre fría de ${userTeam.name} desde los once metros ante un gigante (★${rivalTeam.rating}).`,
      impact: 'Moral y Afición al alza'
    });
  } else if (won && career.streak >= 3) {
    pushCareerNews(career, {
      tag: compTag,
      icon: '🚀',
      headline: `${userTeam.name} encadena ${career.streak} victorias consecutivas`,
      body: `Victoria ${scoreStr} ante ${rivalTeam.name}. El vestuario rebosa confianza en la tanda.`,
      impact: `Racha: +${career.streak}G`
    });
  } else if (!won && !drew && career.streak <= -2) {
    pushCareerNews(career, {
      tag: compTag,
      icon: '⚠️',
      headline: `Alarma en ${userTeam.name} tras caer ${scoreStr} ante ${rivalTeam.name}`,
      body: `La afición exige reacción inmediata tras ${Math.abs(career.streak)} derrotas seguidas.`,
      impact: 'Presión sobre el banquillo'
    });
  }

  // Generar un nuevo evento contextual de prensa/estadio/carrera para el siguiente tramo
  if (career.stage !== 'season_end') {
    career.pendingEvent = generateContextualCareerEvent(career, {
      lastWon: won,
      lastDrew: drew,
      lastRival: rivalTeam,
      lastSource: source,
      nextAction,
      voluntary: false
    });
  } else {
    career.pendingEvent = null;
  }
}

/**
 * Crea el evento inicial de Rueda de Prensa de Presentación al iniciar una Carrera nueva
 */
export function createIntroPressEvent(career) {
  ensureCareerEventsState(career);
  const team = TEAM_MAP[career.userTeamId];
  const lg = LEAGUES[career.userLeague];

  pushCareerNews(career, {
    tag: 'OFICIAL',
    icon: '🎙️',
    headline: `${team.name} presenta su proyecto 2026/27 en ${lg.shortName}`,
    body: `Arranca una nueva temporada en ${team.stadium || 'el estadio'}. Los aficionados esperan precisión letal desde los once metros.`,
    impact: 'Inicio de Carrera'
  });

  return {
    id: `intro_${career.seasonYear}`,
    category: 'press',
    badge: '🎙️ RUEDA DE PRENSA DE PRESENTACIÓN',
    source: 'Sala de Prensa · Retransmisión en Directo',
    title: `Primeras palabras al frente de ${team.name}`,
    desc: `La sala está llena en ${team.stadium || 'el club'}. Los periodistas preguntan cuál será la seña de identidad de tu equipo en las tandas de ${lg.name}.`,
    choices: [
      {
        id: 'intro_attack',
        label: '“Vamos a ser letales desde los 11 metros”',
        hint: '+6 Moral · ⚡ Zona Verde ampliada (1 partido)',
        tone: 'fire',
        effects: { morale: 6, fans: 4, board: 0 },
        buff: { id: 'sweet_intro', label: '⚡ Confianza al Tirar (+Zona Verde)', sweetSpotBonus: 0.032, matchesLeft: 1 },
        newsHeadline: `${team.name} promete espectáculo y puntería desde el punto fatídico`,
        newsBody: 'El técnico envía un mensaje ambicioso a toda la liga en su presentación.'
      },
      {
        id: 'intro_gk',
        label: '“Nuestro portero será un muro infranqueable”',
        hint: '+5 Moral · 🧤 +Alcance de guantes (1 partido)',
        tone: 'blue',
        effects: { morale: 5, fans: 3, board: 2 },
        buff: { id: 'gk_intro', label: '🧤 Muro bajo palos (+Alcance GK)', userGkReachBonus: 0.055, matchesLeft: 1 },
        newsHeadline: `El banquillo de ${team.name} blinda la portería como prioridad`,
        newsBody: 'Refuerzo anímico total para el guardameta antes del debut oficial.'
      },
      {
        id: 'intro_board',
        label: '“Trabajo silencioso, partido a partido”',
        hint: '+7 Directiva · 🎯 Medidor más sereno (1 partido)',
        tone: 'gold',
        effects: { morale: 2, fans: 1, board: 7 },
        buff: { id: 'calm_intro', label: '🎯 Serenidad Táctica (Medidor más calmo)', meterCalmBonus: 0.08, matchesLeft: 1 },
        newsHeadline: `Mensaje de calma y ambición medida en la presentación de ${team.name}`,
        newsBody: 'La directiva aplaude el enfoque disciplinado y profesional del cuerpo técnico.'
      }
    ]
  };
}

/**
 * Genera un evento interactivo (Prensa, Vestuario, Afición, Directiva u Ojeador)
 * adaptado a la situación real de la clasificación, racha y próximo rival.
 */
export function generateContextualCareerEvent(career, {
  lastWon = null,
  lastDrew = false,
  lastRival = null,
  nextAction = null,
  voluntary = false
} = {}) {
  ensureCareerEventsState(career);
  const userTeam = TEAM_MAP[career.userTeamId];
  const lg = LEAGUES[career.userLeague];
  const table = computeStandings(career.rosters[career.userLeague], career.schedules[career.userLeague]);
  const pos = Math.max(1, table.findIndex(r => r.id === career.userTeamId) + 1);

  // Si no es voluntario, disparamos eventos en ~90% de las jornadas (siempre en momentos clave)
  const isHotMoment =
    voluntary ||
    career.stage === 'playoff_semi' ||
    career.stage === 'playoff_final' ||
    career.streak >= 3 ||
    career.streak <= -2 ||
    (nextAction && nextAction.type === 'europe') ||
    (lastRival && lastRival.rating >= 85);

  if (!isHotMoment && Math.random() > 0.90) return null;

  const rivalId = nextAction
    ? (nextAction.userSide === 'home' ? nextAction.awayId : nextAction.homeId)
    : lastRival?.id;
  const rivalTeam = (rivalId && TEAM_MAP[rivalId]) || lastRival || { name: 'el próximo rival', rating: 78, abbr: 'RIV' };

  const pool = [];

  // 1. Playoff de Ascenso (Prioridad máxima)
  if (career.stage === 'playoff_semi' || career.stage === 'playoff_final') {
    const isFinal = career.stage === 'playoff_final';
    return {
      id: `po_${career.stage}_${career.seasonYear}`,
      category: 'press',
      badge: '🔥 RUEDA DE PRENSA · PLAYOFF',
      source: 'Especial Ascenso · Directo',
      title: isFinal
        ? `¡A una tanda de 1ª División frente a ${rivalTeam.name}!`
        : `Tensión máxima antes de la Semifinal de Playoff`,
      desc: `Toda la ciudad contiene la respiración. La prensa te pregunta cómo preparará ${userTeam.name} los nervios de la muerte súbita.`,
      choices: [
        {
          id: 'po_ice',
          label: '“Hielo en las venas: entrenaremos la calma”',
          hint: '+6 Moral · 🎯 Medidor más calmo + Zona Verde',
          tone: 'fire',
          effects: { morale: 6, fans: 4, board: 4 },
          buff: { id: 'po_calm', label: '🧊 Sangre Fría (+Calma & Zona Verde)', meterCalmBonus: 0.08, sweetSpotBonus: 0.025, matchesLeft: 1 },
          newsHeadline: `${userTeam.name} conjura sangre fría antes de la batalla del Playoff`,
          newsBody: 'El equipo cierra filas con una sesión mental específica para la muerte súbita.'
        },
        {
          id: 'po_fans',
          label: '“Que el estadio ruja: jugamos con 12”',
          hint: '+10 Afición · 🏟️ Más presión sobre el rival',
          tone: 'gold',
          effects: { morale: 4, fans: 10, board: 2 },
          buff: { id: 'po_roar', label: '🏟️ Caldera Total (Rival bajo presión)', rivalMissBonus: 0.04, rivalGkReadPenalty: 0.05, matchesLeft: 1 },
          newsHeadline: `Llamamiento épico de ${userTeam.name}: el estadio será una caldera`,
          newsBody: 'La afición agota las entradas y prepara un recibimiento histórico.'
        },
        {
          id: 'po_scout',
          label: '“Tenemos estudiado cada penalti rival”',
          hint: '+4 Directiva · 👁 +90ms lectura de tiro rival',
          tone: 'blue',
          effects: { morale: 3, fans: 2, board: 5 },
          buff: { id: 'po_read', label: '👁 Informe Secreto (+Lectura de tiro)', hintLeadBonus: 0.09, matchesLeft: 1 },
          newsHeadline: `El cuerpo técnico de ${userTeam.name} prepara un dossier secreto de penaltis`,
          newsBody: 'El portero estudiará uno a uno los patrones de los lanzadores rivales.'
        }
      ]
    };
  }

  // 2. Rueda de prensa previa a Noche Europea
  if (nextAction && nextAction.type === 'europe') {
    const comp = nextAction.compInfo;
    pool.push({
      id: `euro_press_${career.matchesPlayedCount}`,
      category: 'press',
      badge: `${comp.icon} RUEDA DE PRENSA UEFA`,
      source: 'Prensa Internacional · Sala UEFA',
      title: `Foco continental: ${userTeam.name} vs ${rivalTeam.name}`,
      desc: `Los medios europeos destacan el duelo ante ${rivalTeam.name} (★${rivalTeam.rating}) en la ${comp.name}. ¿Cuál es tu titular de portada?`,
      choices: [
        {
          id: 'eu_bold',
          label: '“No tememos a ningún gigante de Europa”',
          hint: '+7 Moral · +6 Afición · ⚡ Zona Verde extra',
          tone: 'fire',
          effects: { morale: 7, fans: 6, board: 1 },
          buff: { id: 'eu_fire', label: '🔥 Espíritu Europeo (+Zona Verde)', sweetSpotBonus: 0.032, matchesLeft: 1 },
          newsHeadline: `Desafío valiente de ${userTeam.name} en la previa de ${comp.abbr}`,
          newsBody: `El vestuario sale enchufado ante ${rivalTeam.name}.`
        },
        {
          id: 'eu_tactic',
          label: '“Estudiaremos al milímetro a sus tiradores”',
          hint: '+5 Directiva · 👁 +85ms lectura del portero',
          tone: 'blue',
          effects: { morale: 3, fans: 2, board: 5 },
          buff: { id: 'eu_read', label: '👁 Análisis UEFA (+Lectura GK)', hintLeadBonus: 0.085, matchesLeft: 1 },
          newsHeadline: `${userTeam.name} prepara una trampa táctica bajo palos en Europa`,
          newsBody: 'El analista de porteros entrega los patrones de tiro del rival.'
        },
        {
          id: 'eu_gk',
          label: '“Hoy será la noche de nuestro guardameta”',
          hint: '+5 Moral · 🧤 +Alcance de guantes',
          tone: 'gold',
          effects: { morale: 5, fans: 4, board: 2 },
          buff: { id: 'eu_gk', label: '🧤 Noche de Portero (+Alcance GK)', userGkReachBonus: 0.06, matchesLeft: 1 },
          newsHeadline: `Confianza ciega en la portería de ${userTeam.name} para la noche europea`,
          newsBody: 'El guardameta responde en el entrenamiento con estiradas imposibles.'
        }
      ]
    });
  }

  // 3. Rueda de prensa por racha de victorias (3+)
  if (career.streak >= 3) {
    pool.push({
      id: `press_streak_${career.matchesPlayedCount}`,
      category: 'press',
      badge: '🎙️ RUEDA DE PRENSA · EUFORIA',
      source: REPORTERS[0],
      title: `¿Es imparable ${userTeam.name}? (${career.streak} victorias seguidas)`,
      desc: `Los tertulianos ya colocan a ${userTeam.name} en todas las quinielas tras encadenar ${career.streak} triunfos. ¿Cómo gestionas el foco mediático?`,
      choices: [
        {
          id: 'str_hype',
          label: '“Queremos ganarlo todo esta temporada”',
          hint: '+8 Afición · +4 Moral · -3 Directiva si tropiezas',
          tone: 'fire',
          effects: { morale: 4, fans: 8, board: 1 },
          buff: { id: 'str_fire', label: '🔥 Inercia Ganadora (+Zona Verde)', sweetSpotBonus: 0.028, winBonusBoard: 4, matchesLeft: 1 },
          newsHeadline: `${userTeam.name} desata la locura: “Queremos ganarlo todo”`,
          newsBody: 'La afición se ilusiona al máximo con el estado de forma del equipo.'
        },
        {
          id: 'str_humble',
          label: '“Pies en el suelo: aún no hemos ganado nada”',
          hint: '+7 Directiva · 🎯 Medidor más estable',
          tone: 'gold',
          effects: { morale: 2, fans: 1, board: 7 },
          buff: { id: 'str_calm', label: '🎯 Foco Total (+Estabilidad Medidor)', meterCalmBonus: 0.085, matchesLeft: 1 },
          newsHeadline: `Cautela ejemplar en ${userTeam.name} pese a su racha triunfal`,
          newsBody: 'La junta directiva destaca la madurez del vestuario.'
        },
        {
          id: 'str_team',
          label: '“El mérito es del trabajo diario del portero”',
          hint: '+6 Moral · 🧤 +Alcance de guantes',
          tone: 'blue',
          effects: { morale: 6, fans: 4, board: 2 },
          buff: { id: 'str_gk', label: '🧤 Portero Enchufado (+Alcance GK)', userGkReachBonus: 0.055, matchesLeft: 1 },
          newsHeadline: `El vestuario de ${userTeam.name} ovaciona el papel decisivo de su portero`,
          newsBody: 'Gran química interna antes de la siguiente jornada.'
        }
      ]
    });
  }

  // 4. Crisis / Mala racha (2+ derrotas)
  if (career.streak <= -2) {
    pool.push({
      id: `crisis_board_${career.matchesPlayedCount}`,
      category: 'board',
      badge: '💼 REUNIÓN DE URGENCIA · DIRECTIVA',
      source: 'Despacho Presidencial · Club',
      title: `Tensión tras ${Math.abs(career.streak)} derrotas seguidas`,
      desc: `La prensa presiona y el presidente pide explicaciones sobre la dinámica de ${userTeam.name}. ¿Qué medida tomas hoy?`,
      choices: [
        {
          id: 'cr_double',
          label: 'Doble sesión de penaltis a puerta cerrada',
          hint: '+6 Directiva · ⚡ +Zona Verde & Calma (1 partido)',
          tone: 'fire',
          effects: { morale: -2, fans: 4, board: 6 },
          buff: { id: 'cr_drill', label: '🏋️ Sesión Intensiva (+Zona Verde & Calma)', sweetSpotBonus: 0.035, meterCalmBonus: 0.07, matchesLeft: 1 },
          newsHeadline: `${userTeam.name} se encierra a entrenar penaltis tras el bache`,
          newsBody: 'Trabajo extra buscando recuperar la pegada de inmediato.'
        },
        {
          id: 'cr_shield',
          label: 'Defender a los jugadores en rueda de prensa',
          hint: '+9 Moral · -3 Directiva · 🧤 Portero motivado',
          tone: 'blue',
          effects: { morale: 9, fans: 3, board: -3 },
          buff: { id: 'cr_unity', label: '🤝 Vestuario Unido (+Alcance GK)', userGkReachBonus: 0.05, matchesLeft: 1 },
          newsHeadline: `“La culpa es mía, no de los jugadores”: cierre de filas en ${userTeam.name}`,
          newsBody: 'El vestuario agradece el respaldo público ante las críticas.'
        },
        {
          id: 'cr_open',
          label: 'Entrenamiento abierto con la afición',
          hint: '+8 Afición · +5 Moral · Rival más presionado',
          tone: 'gold',
          effects: { morale: 5, fans: 8, board: 2 },
          buff: { id: 'cr_fans', label: '🏟️ Empuje de la Grada (Rival presionado)', rivalMissBonus: 0.035, matchesLeft: 1 },
          newsHeadline: `La grada arropa a ${userTeam.name} en una mañana emotiva`,
          newsBody: 'Afición y equipo firman un pacto para remontar el vuelo.'
        }
      ]
    });
  }

  // 5. Rueda de prensa picante pre-partido (siempre disponible)
  pool.push({
    id: `press_mindgames_${career.matchesPlayedCount}`,
    category: 'press',
    badge: '🎙️ RUEDA DE PRENSA',
    source: REPORTERS[1],
    title: `Guerra psicológica antes de medirse a ${rivalTeam.name}`,
    desc: `Un periodista te recuerda que ${rivalTeam.name} (★${rivalTeam.rating}) presume de estudiar cada esquina de la portería. ¿Cómo respondes?`,
    choices: [
      {
        id: 'mg_fire',
        label: '“Si se tiran antes, les haremos una Panenka”',
        hint: '+7 Afición · Confunde al portero rival (-6% lectura)',
        tone: 'fire',
        effects: { morale: 4, fans: 7, board: -1 },
        buff: { id: 'mg_feint', label: '🎭 Guerra Psicológica (Portero rival dudoso)', rivalGkReadPenalty: 0.06, matchesLeft: 1 },
        newsHeadline: `Dardo en sala de prensa: ${userTeam.name} calienta el duelo ante ${rivalTeam.name}`,
        newsBody: 'Las declaraciones incendian las redes y ponen presión extra sobre el meta rival.'
      },
      {
        id: 'mg_pro',
        label: '“Respeto máximo, decidiremos en el césped”',
        hint: '+5 Directiva · 🎯 Medidor más sereno',
        tone: 'gold',
        effects: { morale: 3, fans: 1, board: 5 },
        buff: { id: 'mg_calm', label: '🎯 Temple Profesional (+Calma Medidor)', meterCalmBonus: 0.08, matchesLeft: 1 },
        newsHeadline: `Elegancia y foco total en ${userTeam.name} antes de jugar`,
        newsBody: 'Sin distracciones externas de cara a una tanda exigente.'
      },
      {
        id: 'mg_counter',
        label: '“Nosotros también conocemos sus puntos débiles”',
        hint: '+4 Moral · 👁 +75ms lectura del disparo rival',
        tone: 'blue',
        effects: { morale: 4, fans: 3, board: 2 },
        buff: { id: 'mg_read', label: '👁 Lectura Afinada (+75ms reacción)', hintLeadBonus: 0.075, matchesLeft: 1 },
        newsHeadline: `${userTeam.name} avisa: tiene analizados a los especialistas de ${rivalTeam.name}`,
        newsBody: 'El portero llega al encuentro con información clave sobre los lanzadores.'
      }
    ]
  });

  // 6. Evento de Vestuario: Sesión de Entrenamiento Especializada
  pool.push({
    id: `dress_training_${career.matchesPlayedCount}`,
    category: 'training',
    badge: '🏋️ VESTUARIO · ENTRENAMIENTO',
    source: 'Ciudad Deportiva · Cuerpo Técnico',
    title: `Plan de entrenamiento específico de esta semana`,
    desc: `El preparador físico ofrece un bloque extra antes del siguiente choque de ${lg.shortName}. ¿Dónde pones el foco del equipo?`,
    choices: [
      {
        id: 'tr_corners',
        label: 'Práctica de escuadras y golpeo seco',
        hint: '⚡ +Zona Verde ampliada (1 partido) · +3 Moral',
        tone: 'fire',
        effects: { morale: 3, fans: 0, board: 2 },
        buff: { id: 'tr_sweet', label: '⚡ Especialistas de Escuadra (+Zona Verde)', sweetSpotBonus: 0.036, matchesLeft: 1 },
        newsHeadline: `Lluvia de goles a la escuadra en el entrenamiento de ${userTeam.name}`,
        newsBody: 'Los lanzadores afinan la puntería al milímetro.'
      },
      {
        id: 'tr_keeper',
        label: 'Reflejos explosivos con el entrenador de porteros',
        hint: '🧤 +Alcance guantes + 55ms lectura (1 partido)',
        tone: 'blue',
        effects: { morale: 2, fans: 1, board: 2 },
        buff: { id: 'tr_gk', label: '🧤 Reflejos Felinos (+Alcance & Lectura)', userGkReachBonus: 0.05, hintLeadBonus: 0.055, matchesLeft: 1 },
        newsHeadline: `Exhibición bajo palos en la sesión matinal de ${userTeam.name}`,
        newsBody: 'El guardameta llega en su pico de forma al partido.'
      },
      {
        id: 'tr_rest',
        label: 'Descanso activo y cena de grupo',
        hint: '+9 Moral · +3 Afición (fotos con seguidores)',
        tone: 'gold',
        effects: { morale: 9, fans: 3, board: 0 },
        buff: null,
        newsHeadline: `Gran ambiente en la cena de conjura de ${userTeam.name}`,
        newsBody: 'El vestuario rebosa unión en un momento clave del calendario.'
      }
    ]
  });

  // 7. Evento de Directiva / Patrocinador
  pool.push({
    id: `board_sponsor_${career.matchesPlayedCount}`,
    category: 'board',
    badge: '💼 DIRECTIVA · PATROCINIO',
    source: 'Dirección Comercial · Club',
    title: `Oferta de patrocinador principal para la jornada`,
    desc: `Una marca deportiva ofrece una prima especial si ${userTeam.name} gana el próximo partido, o un rodaje publicitario con los titulares.`,
    choices: [
      {
        id: 'sp_bonus',
        label: 'Aceptar prima por victoria en la tanda',
        hint: '+4 Moral · +8 Directiva extra si ganas el próximo partido',
        tone: 'fire',
        effects: { morale: 4, fans: 2, board: 2 },
        buff: { id: 'sp_win', label: '💰 Prima de Victoria (+Moral & Directiva al ganar)', winBonusBoard: 8, winBonusMorale: 5, matchesLeft: 1 },
        newsHeadline: `Motivación extra en ${userTeam.name}: prima especial por vencer en la jornada`,
        newsBody: 'El vestuario acepta el reto con hambre de victoria.'
      },
      {
        id: 'sp_ad',
        label: 'Hacer campaña publicitaria con la plantilla',
        hint: '+9 Directiva · +4 Afición · -4 Moral (fatiga)',
        tone: 'gold',
        effects: { morale: -4, fans: 4, board: 9 },
        buff: null,
        newsHeadline: `El nuevo spot de ${userTeam.name} se vuelve viral entre los aficionados`,
        newsBody: 'Éxito comercial para el club aunque el equipo entrenó menos horas.'
      },
      {
        id: 'sp_reject',
        label: 'Rechazar distracciones: solo fútbol',
        hint: '+5 Moral · 🎯 Medidor más calmo · -2 Directiva',
        tone: 'blue',
        effects: { morale: 5, fans: 3, board: -2 },
        buff: { id: 'sp_focus', label: '🎯 Cero Distracciones (+Calma Medidor)', meterCalmBonus: 0.08, matchesLeft: 1 },
        newsHeadline: `Firmeza en el banquillo: ${userTeam.name} prioriza el césped sobre el marketing`,
        newsBody: 'La afición aplaude el compromiso deportivo absoluto.'
      }
    ]
  });

  // 8. Evento de Afición / Grada
  pool.push({
    id: `fans_tifo_${career.matchesPlayedCount}`,
    category: 'fans',
    badge: '🏟️ AFICIÓN · GRADA DE ANIMACIÓN',
    source: 'Peñas Oficiales del Club',
    title: `Propuesta de mosaico gigante en el estadio`,
    desc: `Las peñas de ${userTeam.name} (actualmente ${pos}º en ${lg.shortName}) quieren desplegar un mosaico espectacular antes del pitido inicial.`,
    choices: [
      {
        id: 'fn_tifo',
        label: 'Apoyar el mosaico con bufandas y bengalas de luz',
        hint: '+9 Afición · 🏟️ Presión extra sobre tiradores rivales',
        tone: 'fire',
        effects: { morale: 4, fans: 9, board: 1 },
        buff: { id: 'fn_atmos', label: '🏟️ Mosaico Épico (Rival bajo presión)', rivalMissBonus: 0.035, matchesLeft: 1 },
        newsHeadline: `Espectacular mosaico preparado por la afición de ${userTeam.name}`,
        newsBody: 'Ambiente de gran final para empujar al equipo desde el primer lanzamiento.'
      },
      {
        id: 'fn_kids',
        label: 'Invitar a la cantera y escuelas locales',
        hint: '+6 Afición · +6 Directiva · +4 Moral',
        tone: 'gold',
        effects: { morale: 4, fans: 6, board: 6 },
        buff: null,
        newsHeadline: `Iniciativa aplaudida: ${userTeam.name} llena la grada con jóvenes canteranos`,
        newsBody: 'Imagen impecable del club en toda la prensa nacional.'
      },
      {
        id: 'fn_video',
        label: 'Homenaje al portero en el videomarcador',
        hint: '+5 Afición · 🧤 +Alcance de guantes (1 partido)',
        tone: 'blue',
        effects: { morale: 4, fans: 5, board: 1 },
        buff: { id: 'fn_gk', label: '🧤 Ovación al Guardameta (+Alcance GK)', userGkReachBonus: 0.055, matchesLeft: 1 },
        newsHeadline: `La grada prepara una ovación especial para el portero de ${userTeam.name}`,
        newsBody: 'Confianza por las nubes bajo los tres palos.'
      }
    ]
  });

  // 9. Evento de Vestuario: Duelo de Especialistas / Confianza del Tirador
  pool.push({
    id: `dress_specialist_${career.matchesPlayedCount}`,
    category: 'training',
    badge: '⚡ VESTUARIO · ESPECIALISTAS',
    source: REPORTERS[4],
    title: `Debate en el vestuario por el orden de lanzadores`,
    desc: `El dorsal 9 y el capitán quieren lanzar el penalti decisivo de la tanda. El ambiente está eléctrico en el vestuario de ${userTeam.name}.`,
    choices: [
      {
        id: 'sp_captain',
        label: 'Dar galones al capitán en el 5º lanzamiento',
        hint: '+5 Moral · +4 Directiva · 🎯 Medidor más calmo',
        tone: 'gold',
        effects: { morale: 5, fans: 2, board: 4 },
        buff: { id: 'sp_cap', label: '© Jerarquía en la Tanda (+Calma)', meterCalmBonus: 0.075, matchesLeft: 1 },
        newsHeadline: `El capitán asumirá la responsabilidad en ${userTeam.name}`,
        newsBody: 'Orden y liderazgo claro antes de una jornada importante.'
      },
      {
        id: 'sp_duel',
        label: 'Resolverlo con un reto de escuadras al final del entreno',
        hint: '+6 Moral · ⚡ Zona Verde ampliada (1 partido)',
        tone: 'fire',
        effects: { morale: 6, fans: 4, board: 0 },
        buff: { id: 'sp_duel_b', label: '⚡ Reto de Escuadras (+Zona Verde)', sweetSpotBonus: 0.034, matchesLeft: 1 },
        newsHeadline: `Pique sano y golazos en el reto de penaltis de ${userTeam.name}`,
        newsBody: 'La competencia interna eleva el nivel de todos los lanzadores.'
      },
      {
        id: 'sp_video_an',
        label: 'Usar datos del rival para elegir el orden',
        hint: '+5 Directiva · Portero rival lee -5% tiros',
        tone: 'blue',
        effects: { morale: 2, fans: 1, board: 5 },
        buff: { id: 'sp_data', label: '📊 Big Data en Penaltis (Engaña al meta rival)', rivalGkReadPenalty: 0.055, matchesLeft: 1 },
        newsHeadline: `${userTeam.name} aplica análisis de datos para sorprender al portero rival`,
        newsBody: 'Estrategia moderna que confunde los patrones defensivos.'
      }
    ]
  });

  // 10. Evento de Estadio: Noche de Gala con Show de Láseres y Fuegos Artificiales
  pool.push({
    id: `stadium_gala_${career.matchesPlayedCount}`,
    category: 'fans',
    badge: '🎆 ESTADIO · ESPECTÁCULO NOCTURNO',
    source: `${userTeam.stadium || 'Estadio Municipal'} · Dirección de Eventos`,
    title: `Espectáculo de láseres y fuegos artificiales en ${userTeam.stadium || 'el estadio'}`,
    desc: `El club propone iluminar el cielo nocturno antes de recibir a ${rivalTeam.name} con un show de luces y pirotecnia de gala. ¿Qué espectáculo apruebas?`,
    choices: [
      {
        id: 'st_gala_l',
        label: 'Activar Show de Láseres + Fuegos Artificiales en el techo',
        hint: '+8 Afición · +4 Moral · 🎆 Láseres, fuegos y pirotecnia de gol en el estadio',
        tone: 'fire',
        effects: { morale: 4, fans: 8, board: 2 },
        buff: { id: 'st_gala_laser', label: '🎆 Show Láser & Fuegos (+Zona Verde)', sweetSpotBonus: 0.025, matchesLeft: 1 },
        newsHeadline: `${userTeam.stadium || 'El estadio'} vibrará con show de láseres y fuegos artificiales`,
        newsBody: 'Las cámaras de televisión preparan planos aéreos de una noche mágica.'
      },
      {
        id: 'st_gala_lights',
        label: 'Apagón de gradas con marea de linternas móviles',
        hint: '+7 Afición · +5 Moral · 🔦 Marea de linternas y ola en la grada',
        tone: 'blue',
        effects: { morale: 5, fans: 7, board: 1 },
        buff: { id: 'st_lights', label: '🔦 Marea de Linternas (+Calma)', meterCalmBonus: 0.07, matchesLeft: 1 },
        newsHeadline: `Miles de linternas iluminarán ${userTeam.stadium || 'la grada'} antes de la tanda`,
        newsBody: 'Ambiente hipnótico y emocionante para arropar a los lanzadores.'
      },
      {
        id: 'st_gala_pyro',
        label: 'Pirotecnia de fondo + pancarta aérea sobre el estadio',
        hint: '+9 Afición · 🔥 Bengalas, pirotecnia de gol y dron con pancarta',
        tone: 'gold',
        effects: { morale: 3, fans: 9, board: 0 },
        buff: { id: 'st_pyro', label: '🔥 Infierno y Pancarta Aérea (Presión rival)', rivalMissBonus: 0.03, rivalGkReadPenalty: 0.04, matchesLeft: 1 },
        newsHeadline: `Recibimiento volcánico en ${userTeam.stadium || 'el estadio'} con pirotecnia y pancarta aérea`,
        newsBody: 'La afición convierte la tanda en una auténtica olla a presión.'
      }
    ]
  });

  // 11. Evento de Estadio: Recibimiento Histórico con Papelillos y Muro de Bufandas
  pool.push({
    id: `stadium_tickertape_${career.matchesPlayedCount}`,
    category: 'fans',
    badge: '🎊 ESTADIO · RECIBIMIENTO HISTÓRICO',
    source: 'Grada de Animación · Fondo Norte',
    title: `Lluvia de papelillos y muro de bufandas en la grada`,
    desc: `Miles de seguidores han preparado rollos de papel y bufandas del ${userTeam.name} para recibir a los equipos en ${userTeam.stadium || 'el estadio'}.`,
    choices: [
      {
        id: 'st_tt_full',
        label: 'Desatar lluvia de papelillos, tifo y muro de bufandas',
        hint: '+9 Afición · 🎊 Papelillos, mosaico y muro de bufandas en vivo',
        tone: 'fire',
        effects: { morale: 4, fans: 9, board: 1 },
        buff: { id: 'st_tickertape', label: '🎊 Lluvia de Papelillos & Bufandas (Presión rival)', rivalMissBonus: 0.032, matchesLeft: 1 },
        newsHeadline: `Espectacular lluvia de papelillos teñirá de fiesta ${userTeam.stadium || 'el estadio'}`,
        newsBody: 'Las gradas lucirán como las grandes noches clásicas del fútbol.'
      },
      {
        id: 'st_tt_wave',
        label: 'Organizar una Ola Mexicana gigante + pancarta aérea',
        hint: '+7 Afición · +4 Moral · 🌊 Ola en la grada y dron en directo',
        tone: 'gold',
        effects: { morale: 4, fans: 7, board: 3 },
        buff: { id: 'st_wave', label: '🌊 Ola Gigante en el Estadio (+Calma)', meterCalmBonus: 0.065, matchesLeft: 1 },
        newsHeadline: `Fiesta total en la grada de ${userTeam.name}: ola gigante anunciada`,
        newsBody: 'Comunión absoluta entre el césped y los cuatro costados del estadio.'
      },
      {
        id: 'st_tt_gk',
        label: 'Foco gigante y ovación especial al guardameta',
        hint: '+6 Afición · 🧤 Foco de estadio sobre tu portero (+Alcance GK)',
        tone: 'blue',
        effects: { morale: 4, fans: 6, board: 2 },
        buff: { id: 'st_socios_gk', label: '🧤 Foco y Ovación al Portero (+Alcance GK)', userGkReachBonus: 0.048, matchesLeft: 1 },
        newsHeadline: `Ovación cerrada de todo ${userTeam.stadium || 'el estadio'} para su portero`,
        newsBody: 'El guardameta salta al campo con un impulso anímico enorme.'
      }
    ]
  });

  // 12. Evento de Estadio: Día del Socio y Lleno Absoluto
  pool.push({
    id: `stadium_socios_${career.matchesPlayedCount}`,
    category: 'fans',
    badge: '🏟️ ESTADIO · LLENO ABSOLUTO',
    source: 'Taquillas del Club · Entradas Agotadas',
    title: `¡No hay billetes en ${userTeam.stadium || 'el estadio'}!`,
    desc: `Se han agotado las entradas para el choque de ${lg.shortName}. La directiva y las peñas te dejan elegir cómo encender el ambiente desde el minuto uno.`,
    choices: [
      {
        id: 'st_soc_wave',
        label: 'Abrir puertas temprano: ola, bufandas y confeti',
        hint: '+8 Afición · +5 Directiva · 🌊 Ola, bufandas y papelillos',
        tone: 'gold',
        effects: { morale: 4, fans: 8, board: 5 },
        buff: { id: 'st_socios_wave', label: '🏟️ Lleno Histórico (+Zona Verde)', sweetSpotBonus: 0.024, matchesLeft: 1 },
        newsHeadline: `Lleno hasta la bandera en ${userTeam.stadium || 'el estadio'} para arropar a ${userTeam.name}`,
        newsBody: 'Ambiente eléctrico con la mejor entrada de la temporada.'
      },
      {
        id: 'st_soc_pyro',
        label: 'Activar bengalas de luz y cañones de fuego en cada gol',
        hint: '+9 Afición · 🔥 Bengalas y pirotecnia de gol activa',
        tone: 'fire',
        effects: { morale: 5, fans: 9, board: 0 },
        buff: { id: 'st_pyro', label: '🔥 Caldera y Pirotecnia (Presión rival)', rivalGkReadPenalty: 0.045, matchesLeft: 1 },
        newsHeadline: `Fuego y pasión: ${userTeam.stadium || 'el estadio'} se prepara para una caldera`,
        newsBody: 'Cada penalti celebrado desatará columnas de fuego tras las vallas LED.'
      },
      {
        id: 'st_soc_lights',
        label: 'Marea de linternas y cántico a capela antes de tirar',
        hint: '+6 Moral · +6 Afición · 🔦 Linternas y foco mental',
        tone: 'blue',
        effects: { morale: 6, fans: 6, board: 2 },
        buff: { id: 'st_lights', label: '🔦 Cántico y Linternas (+Lectura GK)', hintLeadBonus: 0.065, matchesLeft: 1 },
        newsHeadline: `Piel de gallina: cántico a capela con linternas en ${userTeam.stadium || 'el estadio'}`,
        newsBody: 'Silencio respetuoso y concentración máxima en el punto fatídico.'
      }
    ]
  });

  // Elegir aleatoriamente priorizando los primeros si hay contexto fuerte (Europa/Racha/Crisis)
  const weightedMax = (career.streak >= 3 || career.streak <= -2 || (nextAction && nextAction.type === 'europe'))
    ? Math.min(2, pool.length)
    : pool.length;
  return pool[Math.floor(Math.random() * weightedMax)];
}

/**
 * Aplica la elección del usuario en un evento de prensa/carrera
 */
export function resolveCareerEventChoice(career, choiceId) {
  ensureCareerEventsState(career);
  const ev = career.pendingEvent;
  if (!ev) return null;
  const choice = ev.choices.find(c => c.id === choiceId);
  if (!choice) return null;

  const eff = choice.effects || {};
  career.clubPulse.morale = clamp(career.clubPulse.morale + (eff.morale || 0), 15, 100);
  career.clubPulse.fans = clamp(career.clubPulse.fans + (eff.fans || 0), 15, 100);
  career.clubPulse.board = clamp(career.clubPulse.board + (eff.board || 0), 15, 100);

  if (choice.buff) {
    // Evitar duplicados exactos y limitar a 2 buffs simultáneos
    career.activeBuffs = career.activeBuffs.filter(b => b.id !== choice.buff.id);
    career.activeBuffs.push({ ...choice.buff });
    if (career.activeBuffs.length > 2) career.activeBuffs.shift();
  }

  const impactParts = [];
  if (eff.morale) impactParts.push(`${eff.morale > 0 ? '+' : ''}${eff.morale} Moral`);
  if (eff.fans) impactParts.push(`${eff.fans > 0 ? '+' : ''}${eff.fans} Afición`);
  if (eff.board) impactParts.push(`${eff.board > 0 ? '+' : ''}${eff.board} Directiva`);
  if (choice.buff) impactParts.push(choice.buff.label);

  pushCareerNews(career, {
    tag: ev.category === 'press' ? 'PRENSA' : ev.category === 'board' ? 'DIRECTIVA' : ev.category === 'fans' ? 'AFICIÓN' : 'VESTUARIO',
    icon: ev.category === 'press' ? '🎙️' : ev.category === 'board' ? '💼' : ev.category === 'fans' ? '🏟️' : '🏋️',
    headline: choice.newsHeadline,
    body: choice.newsBody,
    impact: impactParts.join(' · ')
  });

  career.pendingEvent = null;
  return {
    choice,
    impactSummary: impactParts.join(' · ')
  };
}
