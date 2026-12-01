import { DIFFICULTY_PRESETS } from '../data/index.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Clasificación de nivel del club según su valoración (70 a 91)
 */
export function getClubTier(rating = 76) {
  if (rating >= 86) return { key: 'elite', label: 'Élite Mundial', stars: 5, color: '#f59e0b' };
  if (rating >= 81) return { key: 'euro', label: 'Nivel Europeo', stars: 4, color: '#3b82f6' };
  if (rating >= 76) return { key: 'solid', label: 'Competitivo', stars: 3, color: '#10b981' };
  return { key: 'ascenso', label: 'Promesa / 2ª', stars: 2, color: '#94a3b8' };
}

/**
 * Calcula un perfil de dificultad completamente adaptativo en función de:
 * - Nivel real (★ rating 70–91) del club rival (portero y lanzadores)
 * - Nivel real del club del usuario (templanza al tirar + reflejos de tu portero)
 * - Dificultad base elegida (Normal / Pro / Leyenda)
 * - Contexto del partido (Liga, Eliminatoria/Playoff, Champions/Europa, visitante)
 */
export function computeAdaptiveMatchProfile(
  userTeam,
  rivalTeam,
  difficultyId = 'pro',
  { isKnockout = false, isAway = false, competitionTheme = 'laliga', careerMods = null } = {}
) {
  const base = DIFFICULTY_PRESETS[difficultyId] || DIFFICULTY_PRESETS.pro;
  const uRating = userTeam?.rating ?? 78;
  const rRating = rivalTeam?.rating ?? 78;

  const rivalNorm = clamp((rRating - 70) / 21, 0, 1);
  const userNorm = clamp((uRating - 70) / 21, 0, 1);
  const gapNorm = clamp((rRating - uRating) / 18, -1, 1);

  const compPressure =
    competitionTheme === 'ucl' ? 0.055 :
    competitionTheme === 'uel' ? 0.03 :
    competitionTheme === 'uecl' ? 0.015 : 0;
  const knockoutPressure = isKnockout ? 0.04 : 0;
  const awayPressure = isAway ? 0.02 : 0;
  const contextPressure = compPressure + knockoutPressure + awayPressure;

  const cm = careerMods || {};

  // 1. Velocidad de medidores y zona verde (Sweet Spot) adaptadas al rival, tu tirador y moral/buffs
  const meterFactor = clamp(
    (0.85 + rivalNorm * 0.25 + gapNorm * 0.085 + contextPressure * 0.5 - userNorm * 0.065) * (1 - (cm.meterCalmBonus || 0)),
    0.72,
    1.28
  );
  const meterSpeeds = base.meterSpeeds.map(s => Number((s * meterFactor).toFixed(3)));

  // Zona verde de disparo perfecto (más amplia ante rivales flojos o con buffs de prensa/entreno)
  const sweetHalfWidth = clamp(
    0.145 - rivalNorm * 0.045 + userNorm * 0.018 - (difficultyId === 'legend' ? 0.015 : 0) + (cm.sweetSpotBonus || 0),
    0.075,
    0.205
  );
  const sweetCenter = 0.72;
  const sweetMin = Number((sweetCenter - sweetHalfWidth).toFixed(3));
  const sweetMax = Number((sweetCenter + sweetHalfWidth).toFixed(3));

  // 2. Portero IA rival (cuando ataca el usuario)
  const gkReadChance = clamp(
    0.31 + rivalNorm * 0.38 + base.gkSkillBonus + contextPressure * 0.25 - (cm.rivalGkReadPenalty || 0),
    0.20,
    0.87
  );
  const gkErrorSpread = clamp((1 - gkReadChance) * 1.28 + (1 - rivalNorm) * 0.34, 0.16, 1.38);
  const gkDiveSpeedMult = clamp(0.84 + rivalNorm * 0.28 + (difficultyId === 'legend' ? 0.06 : 0), 0.82, 1.2);
  const gkGloveRadius = clamp(0.38 + rivalNorm * 0.11 + (difficultyId === 'legend' ? 0.02 : 0), 0.37, 0.52);
  const gkFeintAmp = 0.18 + rivalNorm * 0.36;

  // 3. Lanzadores IA rivales (cuando defiende el usuario)
  const cpuMissChance = clamp(0.12 - rivalNorm * 0.09 + base.cpuMissBonus + (cm.rivalMissBonus || 0), 0.015, 0.20);
  const cpuCornerBias = clamp(0.30 + rivalNorm * 0.58 + (difficultyId === 'legend' ? 0.06 : 0), 0.28, 0.92);
  const cpuTopCornerRate = clamp(0.12 + rivalNorm * 0.36, 0.10, 0.54);
  const cpuPowerMin = clamp(0.54 + rivalNorm * 0.17, 0.52, 0.74);
  const cpuPowerMax = clamp(0.76 + rivalNorm * 0.19, 0.74, 0.96);
  const cpuCurveMax = clamp(1.6 + rivalNorm * 3.8, 1.5, 5.6);
  const cpuPanenkaChance = rivalNorm >= 0.5 ? clamp((rivalNorm - 0.45) * 0.24, 0.03, 0.14) : 0.02;

  // Ventana de lectura para el portero del usuario (más tiempo con ojeador/entrenamiento)
  const hintLeadTime = clamp(
    base.hintLeadTime + (0.48 - rivalNorm) * 0.26 - contextPressure * 0.16 + (cm.hintLeadBonus || 0),
    0.36,
    0.98
  );
  const hintScale = clamp(1.12 - rivalNorm * 0.34, 0.76, 1.14);

  // 4. Atributos de tu propio portero según rating de tu club + buffs de entrenamiento
  const userGkDiveMult = clamp(0.93 + userNorm * 0.17 + (cm.userGkReachBonus ? 0.04 : 0), 0.92, 1.16);
  const userGkGloveRadius = clamp(0.57 + userNorm * 0.11 + (cm.userGkReachBonus || 0), 0.55, 0.75);

  // 5. Índice visual de reto para mostrar en menús y HUD
  const diffOffset = difficultyId === 'legend' ? 16 : difficultyId === 'normal' ? -12 : 2;
  const challengeScore = Math.round(
    clamp(22 + rivalNorm * 54 + gapNorm * 16 + contextPressure * 70 + diffOffset, 10, 99)
  );

  let challengeLabel = 'Equilibrada';
  let challengeColor = '#38bdf8';
  if (challengeScore < 34) {
    challengeLabel = 'Accesible';
    challengeColor = '#22c55e';
  } else if (challengeScore < 54) {
    challengeLabel = 'Equilibrada';
    challengeColor = '#38bdf8';
  } else if (challengeScore < 72) {
    challengeLabel = 'Exigente';
    challengeColor = '#f59e0b';
  } else if (challengeScore < 86) {
    challengeLabel = 'Muy Alta';
    challengeColor = '#f97316';
  } else {
    challengeLabel = 'Élite Máxima';
    challengeColor = '#ef4444';
  }

  return {
    base,
    userRating: uRating,
    rivalRating: rRating,
    userTier: getClubTier(uRating),
    rivalTier: getClubTier(rRating),
    rivalNorm,
    userNorm,
    gapNorm,
    meterSpeeds,
    sweetMin,
    sweetMax,
    gkReadChance,
    gkErrorSpread,
    gkDiveSpeedMult,
    gkGloveRadius,
    gkFeintAmp,
    cpuMissChance,
    cpuCornerBias,
    cpuTopCornerRate,
    cpuPowerMin,
    cpuPowerMax,
    cpuCurveMax,
    cpuPanenkaChance,
    hintLeadTime,
    hintScale,
    userGkDiveMult,
    userGkGloveRadius,
    challengeScore,
    challengeLabel,
    challengeColor,
    activeBuffLabels: cm.activeLabels || []
  };
}
