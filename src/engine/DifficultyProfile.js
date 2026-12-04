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
  // Diferencia de nivel real: >0 cuando tu equipo es inferior al rival
  const gapNorm = clamp((rRating - uRating) / 14, -1, 1);
  const underdogGap = Math.max(0, gapNorm);
  // Penalización de calidad intrínseca para equipos de 2ª o bajo nivel (★70-76)
  const lowTierPenalty = clamp((78 - uRating) / 10, 0, 1);

  const compPressure =
    competitionTheme === 'ucl' ? 0.085 :
    competitionTheme === 'uel' ? 0.05 :
    competitionTheme === 'uecl' ? 0.025 : 0;
  const knockoutPressure = isKnockout ? 0.06 : 0;
  const awayPressure = isAway ? 0.035 : 0;
  const contextPressure = compPressure + knockoutPressure + awayPressure;

  const cm = careerMods || {};
  const diffLevel = difficultyId === 'legend' ? 1 : difficultyId === 'normal' ? -1 : 0;

  // 1. Velocidad de medidores y zona verde (Sweet Spot)
  // Un club de bajo nivel tiene menos temple (medidores más rápidos y zona dulce más estrecha),
  // y si además se enfrenta a un rival superior o en Europa/Eliminatoria, la presión se dispara.
  const meterFactor = clamp(
    (0.94 + rivalNorm * 0.24 + underdogGap * 0.24 + lowTierPenalty * 0.14 + contextPressure * 0.65 - userNorm * 0.14) *
    (1 - (cm.meterCalmBonus || 0)),
    0.84,
    1.56
  );
  const meterSpeeds = base.meterSpeeds.map(s => Number((s * meterFactor).toFixed(3)));

  // Zona verde de disparo perfecto mucho más exigente para clubes de bajo nivel o ante rivales élite
  const sweetHalfWidth = clamp(
    0.112 - rivalNorm * 0.032 + userNorm * 0.038 - underdogGap * 0.024 - lowTierPenalty * 0.018 - (diffLevel > 0 ? 0.014 : diffLevel < 0 ? -0.014 : 0) + (cm.sweetSpotBonus || 0),
    0.048,
    0.155
  );
  const sweetCenter = 0.72;
  const sweetMin = Number((sweetCenter - sweetHalfWidth).toFixed(3));
  const sweetMax = Number((sweetCenter + sweetHalfWidth).toFixed(3));

  // Calidad técnica del lanzador del usuario (dispersión natural y potencia real según ★ rating)
  const userShotSpread = Number(clamp(
    0.08 + (1 - userNorm) * 0.44 + underdogGap * 0.18 + contextPressure * 0.25 + (diffLevel > 0 ? 0.06 : diffLevel < 0 ? -0.05 : 0) - (cm.sweetSpotBonus || 0) * 1.6,
    0.05,
    0.72
  ).toFixed(3));
  const userShotSpeedMult = Number(clamp(
    0.88 + userNorm * 0.16 - underdogGap * 0.04,
    0.84,
    1.06
  ).toFixed(3));

  // 2. Portero IA rival (cuando ataca el usuario)
  // Los lanzadores de menor rating telegrafían más sus tiros y el portero rival los lee mejor
  const gkReadChance = clamp(
    0.42 + rivalNorm * 0.34 + underdogGap * 0.16 + lowTierPenalty * 0.08 + base.gkSkillBonus + contextPressure * 0.26 - (cm.rivalGkReadPenalty || 0),
    0.30,
    0.93
  );
  const gkErrorSpread = clamp(
    (1 - gkReadChance) * 0.92 + (1 - rivalNorm) * 0.26 - underdogGap * 0.10,
    0.10,
    0.96
  );
  const gkDiveSpeedMult = clamp(
    0.92 + rivalNorm * 0.30 + underdogGap * 0.09 + (diffLevel > 0 ? 0.08 : diffLevel < 0 ? -0.05 : 0),
    0.88,
    1.36
  );
  const gkGloveRadius = clamp(
    0.42 + rivalNorm * 0.15 + underdogGap * 0.04 + (diffLevel > 0 ? 0.03 : diffLevel < 0 ? -0.02 : 0),
    0.40,
    0.62
  );
  const gkFeintAmp = 0.22 + rivalNorm * 0.40;

  // 3. Lanzadores IA rivales (cuando defiende el usuario)
  const cpuMissChance = clamp(
    0.075 - rivalNorm * 0.058 - underdogGap * 0.022 + base.cpuMissBonus + (cm.rivalMissBonus || 0),
    0.008,
    0.125
  );
  const cpuCornerBias = clamp(
    0.44 + rivalNorm * 0.46 + underdogGap * 0.12 + (diffLevel > 0 ? 0.07 : diffLevel < 0 ? -0.06 : 0),
    0.38,
    0.96
  );
  const cpuTopCornerRate = clamp(
    0.20 + rivalNorm * 0.38 + underdogGap * 0.10 + (diffLevel > 0 ? 0.06 : 0),
    0.16,
    0.66
  );
  const cpuPowerMin = clamp(0.60 + rivalNorm * 0.17 + underdogGap * 0.05, 0.58, 0.80);
  const cpuPowerMax = clamp(0.82 + rivalNorm * 0.16 + underdogGap * 0.04, 0.80, 0.99);
  const cpuCurveMax = clamp(2.1 + rivalNorm * 3.9 + underdogGap * 0.8, 1.8, 6.4);
  const cpuPanenkaChance = rivalNorm >= 0.45 ? clamp((rivalNorm - 0.4) * 0.24, 0.04, 0.15) : 0.025;

  // Ventana de lectura e incertidumbre de la diana defensiva para el portero del usuario
  // Un portero de 2ª División (★70) frente a un delantero top (★89) lee tarde y con margen de error
  const hintLeadTime = clamp(
    base.hintLeadTime + (0.42 - rivalNorm) * 0.20 + (userNorm - 0.45) * 0.12 - underdogGap * 0.11 - contextPressure * 0.12 + (cm.hintLeadBonus || 0),
    0.25,
    0.72
  );
  const hintDelayFrac = clamp(
    0.12 + rivalNorm * 0.22 + underdogGap * 0.16 + (diffLevel > 0 ? 0.08 : diffLevel < 0 ? -0.08 : 0) - userNorm * 0.10,
    0.0,
    0.52
  );
  const hintNoise = Number(clamp(
    0.14 + rivalNorm * 0.34 + (1 - userNorm) * 0.34 + underdogGap * 0.26 + (diffLevel > 0 ? 0.12 : diffLevel < 0 ? -0.10 : 0) - (cm.hintLeadBonus || 0) * 1.4,
    0.06,
    0.95
  ).toFixed(3));
  const hintScale = clamp(1.06 - rivalNorm * 0.28 + hintNoise * 0.22, 0.72, 1.18);

  // 4. Atributos de tu propio portero escalados de verdad a la valoración de tu club
  const userGkDiveMult = clamp(
    0.83 + userNorm * 0.26 - underdogGap * 0.05 + (cm.userGkReachBonus ? 0.03 : 0),
    0.80,
    1.14
  );
  const userGkGloveRadius = clamp(
    0.43 + userNorm * 0.15 - underdogGap * 0.04 + (diffLevel < 0 ? 0.04 : diffLevel > 0 ? -0.03 : 0) + (cm.userGkReachBonus || 0),
    0.39,
    0.62
  );

  // 5. Índice visual de reto para mostrar en menús y HUD
  const diffOffset = difficultyId === 'legend' ? 16 : difficultyId === 'normal' ? -10 : 4;
  const challengeScore = Math.round(
    clamp(28 + rivalNorm * 44 + underdogGap * 28 + lowTierPenalty * 12 + contextPressure * 65 + diffOffset, 15, 99)
  );

  let challengeLabel = 'Equilibrada';
  let challengeColor = '#38bdf8';
  if (challengeScore < 36) {
    challengeLabel = 'Accesible';
    challengeColor = '#22c55e';
  } else if (challengeScore < 54) {
    challengeLabel = 'Exigente';
    challengeColor = '#38bdf8';
  } else if (challengeScore < 72) {
    challengeLabel = 'Alta';
    challengeColor = '#f59e0b';
  } else if (challengeScore < 86) {
    challengeLabel = 'Muy Alta';
    challengeColor = '#f97316';
  } else {
    challengeLabel = 'Élite Extrema';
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
    underdogGap,
    lowTierPenalty,
    meterSpeeds,
    sweetMin,
    sweetMax,
    userShotSpread,
    userShotSpeedMult,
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
    hintDelayFrac,
    hintNoise,
    hintScale,
    userGkDiveMult,
    userGkGloveRadius,
    challengeScore,
    challengeLabel,
    challengeColor,
    activeBuffLabels: cm.activeLabels || []
  };
}
