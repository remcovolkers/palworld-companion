import {
  ALL_SPECIES,
  canonicalPassiveId,
  getRanchCondenseMultiplier,
  getTransportStackSize,
  getWorkSuitabilityScale,
  isSurgeryImplantAvailable,
  resolvePassive,
  resolveSpecies,
  WORK_SCALING,
  WORK_TYPE_LABELS,
} from '../data/registry';
import { DEFAULT_ROLE_PROFILES } from '../data/baseTemplates';
import type { BaseRoleType, ParsedPal, ScoreBreakdown, SurgeryConfig, WorkType } from '../types/palworld';

export interface WorkScoreOptions {
  nightMode247: boolean;
  customDesiredTraits?: string[];
  requiredSpeciesIds?: string[];
}

function isStandardWorkType(role: BaseRoleType): role is WorkType {
  return role !== 'breeding_pen' && role !== 'ranch_specific' && role !== 'aura_support';
}

// Calibrate endgame efficiency benchmarks against the realistic top-meta tier
// (3rd-highest species suitability per role, avoiding single Lv 8-9 raid-boss outliers
// distorting strong endgame bases down to 50-60%). Ranking (`totalScore`) is unaffected.
const metaBenchmarkBaseByWorkType = new Map<WorkType, number>();
{
  const levelsByRole = new Map<WorkType, number[]>();
  for (const sp of ALL_SPECIES) {
    if (sp.isUnknownFallback) continue;
    for (const [k, v] of Object.entries(sp.workSuitabilities)) {
      if (typeof v === 'number' && v > 0) {
        const wt = k as WorkType;
        const arr = levelsByRole.get(wt) ?? [];
        arr.push(v);
        levelsByRole.set(wt, arr);
      }
    }
  }
  for (const [wt, arr] of levelsByRole.entries()) {
    arr.sort((a, b) => b - a);
    // Use 3rd-highest species (or 2nd/1st if fewer exist) as the realistic endgame meta baseline
    const metaBase = arr[Math.min(2, arr.length - 1)] ?? 4;
    metaBenchmarkBaseByWorkType.set(wt, metaBase);
  }
}

function getRoleBenchmarkLevel(role: WorkType): number {
  const metaBase = metaBenchmarkBaseByWorkType.get(role) ?? 5;
  return Math.min(10, metaBase + 1); // Meta endgame species + 4★ condense bonus
}

const defaultTargetTraitsCache = new Map<string, string[]>();

/**
 * Computes the effective desired 4-trait set for a role and species.
 * Crucial Palworld rule: Dark-type Pals already work 24/7 for free,
 * so Nocturnal/Vampiric is NEVER added as a required trait for Dark species!
 */
export function getEffectiveTargetTraits(
  role: BaseRoleType,
  isDarkSpecies: boolean,
  nightMode247: boolean,
  customDesiredTraits?: string[],
): string[] {
  const useCache = !customDesiredTraits || customDesiredTraits.length === 0;
  const cacheKey = useCache ? `${role}|${isDarkSpecies ? 1 : 0}|${nightMode247 ? 1 : 0}` : '';
  if (useCache) {
    const cached = defaultTargetTraitsCache.get(cacheKey);
    if (cached) return cached;
  }

  const profile = DEFAULT_ROLE_PROFILES[role];
  const baseList =
    customDesiredTraits && customDesiredTraits.length > 0
      ? Array.from(new Set(customDesiredTraits.map(canonicalPassiveId)))
      : [...profile.desiredTraits];

  // Filter out nocturnal traits if Dark-type (free 24/7) or nightMode247 is disabled
  const filtered = baseList.filter((id) => {
    const p = resolvePassive(id);
    if (p.isNocturnal && (isDarkSpecies || !nightMode247)) return false;
    return true;
  });

  // If non-Dark and 24/7 mode is ON and role needs nocturnal, ensure Nocturnal is included (replacing 4th slot)
  const hasNocturnalInList = filtered.some((id) => resolvePassive(id).isNocturnal);
  let result: string[];
  if (!isDarkSpecies && nightMode247 && profile.requireNocturnal && !hasNocturnalInList) {
    const trimmed = filtered.slice(0, 3);
    trimmed.push('Nocturnal');
    result = trimmed;
  } else {
    result = filtered.slice(0, 4);
  }

  if (useCache) defaultTargetTraitsCache.set(cacheKey, result);
  return result;
}

const ROLE_ACHIEVABLE_TRAIT_POOL: Record<BaseRoleType, string[]> = {
  mining: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  handiwork: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  kindling: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  watering: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  planting: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  gathering: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  lumbering: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  generating_electricity: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  medicine_production: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Rare', 'PAL_Conceited', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  transporting: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Legend', 'MoveSpeed_up_1', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  cooling: ['PAL_FullStomach_Down_3', 'PAL_Sanity_Down_3', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_1', 'PAL_Sanity_Down_1', 'CraftSpeed_up2'],
  farming: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_1', 'PAL_FullStomach_Down_1'],
  ranch_specific: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_1', 'PAL_FullStomach_Down_1'],
  breeding_pen: ['Philanthropist', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_1', 'PAL_Sanity_Down_1'],
  aura_support: ['PAL_Sanity_Down_3', 'PAL_FullStomach_Down_3', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
};

/**
 * Selects the strongest 4-trait build actually achievable RIGHT NOW from the player's
 * owned Palbox traits plus enabled Pal Surgery Table implants.
 * Prevents early/mid-game saves without Rainbow traits from hitting a 100% "Trait ontbreekt" wall.
 */
export function getAchievableTargetTraits(
  role: BaseRoleType,
  isDarkSpecies: boolean,
  nightMode247: boolean,
  ownedCanonicalTraits: ReadonlySet<string>,
  surgery: SurgeryConfig,
  customDesiredTraits?: string[],
): string[] {
  const profile = DEFAULT_ROLE_PROFILES[role];
  const needsNocturnalSlot = !isDarkSpecies && nightMode247 && profile.requireNocturnal;

  const hasCustom = Boolean(customDesiredTraits && customDesiredTraits.length > 0);
  const customCanonical = hasCustom
    ? Array.from(new Set(customDesiredTraits!.map(canonicalPassiveId)))
    : [];

  const preferredOrder = [
    ...customCanonical,
    ...(ROLE_ACHIEVABLE_TRAIT_POOL[role] ?? profile.desiredTraits),
  ];

  const seen = new Set<string>();
  const availableNonNocturnal: string[] = [];

  for (const rawId of preferredOrder) {
    const cid = canonicalPassiveId(rawId);
    if (seen.has(cid)) continue;
    seen.add(cid);
    const def = resolvePassive(cid);
    if (def.isNocturnal) continue;
    if (isSurgeryImplantAvailable(cid, surgery) || ownedCanonicalTraits.has(cid)) {
      availableNonNocturnal.push(cid);
    }
  }

  let nocturnalChoice: string | null = null;
  if (needsNocturnalSlot) {
    const customPrefersNocturnal =
      customCanonical.includes('Nocturnal') && !customCanonical.includes('Vampire');
    const nocturnalAvailable =
      isSurgeryImplantAvailable('Nocturnal', surgery) || ownedCanonicalTraits.has('Nocturnal');
    const vampireAvailable = ownedCanonicalTraits.has('Vampire');

    if (customPrefersNocturnal && nocturnalAvailable) {
      nocturnalChoice = 'Nocturnal';
    } else if (vampireAvailable) {
      nocturnalChoice = 'Vampire';
    } else if (nocturnalAvailable) {
      nocturnalChoice = 'Nocturnal';
    }
  }

  const requestedRegularCount = hasCustom
    ? customCanonical.filter((cid) => !resolvePassive(cid).isNocturnal).length
    : 4;
  const maxRegular = Math.min(nocturnalChoice ? 3 : 4, requestedRegularCount);
  const chosen = availableNonNocturnal.slice(0, maxRegular);
  if (nocturnalChoice) chosen.push(nocturnalChoice);

  if (chosen.length === 0) {
    return getEffectiveTargetTraits(role, isDarkSpecies, nightMode247, customDesiredTraits);
  }
  return chosen;
}

/**
 * Evaluates a single Pal's realistic effective output for a given base role.
 * Accounts for:
 * - Base Suitability + Condense ★4 (+1 work level) + Applied Work Suitability Books
 * - Role-specific mechanics (Transporting = Movement Speed, Ranching = Condense ★, Cooling = 24/7 + SAN/Hunger)
 * - Dark-type free 24/7 vs Nocturnal/Vampiric
 * - Pal Soul Work Speed bonus (+3% per rank, 0..60%)
 */
export function evaluatePalForRole(
  pal: ParsedPal,
  role: BaseRoleType,
  options: WorkScoreOptions,
): ScoreBreakdown {
  const species = resolveSpecies(pal.speciesId);

  // Enforce species lock (e.g. Ranch Milk -> CowPal, SAN Aura -> Shroomer Noct)
  if (options.requiredSpeciesIds && options.requiredSpeciesIds.length > 0) {
    const matchSpecies = options.requiredSpeciesIds.some(
      (req) => req.toLowerCase() === species.id.toLowerCase(),
    );
    if (!matchSpecies) {
      return zeroScoreBreakdown(role, species.isDark, options);
    }
  }

  // Fast early exit before allocating passive sets/arrays when base suitability is 0
  if (role === 'ranch_specific' || role === 'farming') {
    if ((species.workSuitabilities.farming ?? 0) <= 0) {
      return zeroScoreBreakdown(role, species.isDark, options);
    }
  } else if (isStandardWorkType(role)) {
    if ((species.workSuitabilities[role] ?? 0) <= 0) {
      return zeroScoreBreakdown(role, species.isDark, options);
    }
  }

  const passiveDefs = pal.passives.map(resolvePassive);
  const palPassiveCanonical = new Set(passiveDefs.map((p) => p.id));

  const hasNocturnalTrait = passiveDefs.some((p) => p.isNocturnal);
  const isDarkFree247 = species.isDark;
  const is247 = isDarkFree247 || hasNocturnalTrait;

  const uptimeFactor = !options.nightMode247
    ? 1.0
    : is247
      ? 1.0
      : role === 'cooling'
        ? WORK_SCALING.coolingDaytimePenaltyFactor
        : WORK_SCALING.daytimeOnlyUptimeFactor;

  const workSpeedPassives = passiveDefs.reduce((sum, p) => sum + p.workSpeedBonus, 0);
  const soulBonus = Math.min(WORK_SCALING.maxPalSoulCraftRank, pal.workSpeedSoulRank) * WORK_SCALING.palSoulCraftSpeedPerRank;
  const workSpeedMultiplier = Math.max(0.2, 1 + workSpeedPassives + soulBonus);

  const moveSpeedPassives = passiveDefs.reduce((sum, p) => sum + p.moveSpeedBonus, 0);
  const moveSpeedMultiplier = Math.max(0.5, 1 + moveSpeedPassives);

  const sanBonus = passiveDefs.reduce((sum, p) => sum + p.sanDrainReduction, 0);
  const hungerBonus = passiveDefs.reduce((sum, p) => sum + p.hungerReduction, 0);
  const sustainMultiplier = Math.max(0.65, 1 + sanBonus * 0.6 + hungerBonus * 0.6);

  const breedingSpeedMultiplier = 1 + passiveDefs.reduce((sum, p) => sum + p.breedingSpeedBonus, 0);

  const targetTraits = getEffectiveTargetTraits(
    role,
    species.isDark,
    options.nightMode247,
    options.customDesiredTraits,
  );

  // Match traits cleanly (Vampiric also satisfies a Nocturnal requirement!)
  const matchedTraits: string[] = [];
  const missingTraits: string[] = [];
  for (const tid of targetTraits) {
    const tDef = resolvePassive(tid);
    const matched =
      palPassiveCanonical.has(tDef.id) ||
      (tDef.isNocturnal && hasNocturnalTrait);
    if (matched) matchedTraits.push(tDef.id);
    else missingTraits.push(tDef.id);
  }

  let baseSuitability = 0;
  let condenseBonus = 0;
  let appliedBookBonus = 0;
  let effectiveLevel = 0;
  let totalScore = 0;
  let theoreticalMaxScore = 100;
  const badges: string[] = [];
  let whySummary = '';
  let metricDetail = '';

  if (role === 'ranch_specific' || role === 'farming') {
    baseSuitability = species.workSuitabilities.farming ?? 0;
    if (baseSuitability <= 0) return zeroScoreBreakdown(role, species.isDark, options);
    condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
    appliedBookBonus = pal.appliedBooks.farming ?? 0;
    effectiveLevel = baseSuitability + condenseBonus + appliedBookBonus;

    const ranchMult = getRanchCondenseMultiplier(pal.condenseRank);
    // Scale with both Condense ★ (primary drop count multiplier) and Farming Lv (e.g. Melpaca Lv 2 > Lamball Lv 1 for Wool)
    const levelFactor = 0.65 + 0.35 * effectiveLevel;
    const benchLevelFactor = 0.65 + 0.35 * Math.min(5, getRoleBenchmarkLevel('farming'));
    totalScore = ranchMult * levelFactor * (0.7 + 0.3 * workSpeedMultiplier) * sustainMultiplier * uptimeFactor * 10;
    theoreticalMaxScore = 4.0 * benchLevelFactor * (0.7 + 0.3 * 2.55) * 1.15 * 1.0 * 10;

    const dropLabel = species.ranchDrops && species.ranchDrops.length > 0 ? species.ranchDrops.join(' / ') : undefined;
    badges.push(`Ranch Lv ${effectiveLevel}${pal.condenseRank > 0 ? ` ★${pal.condenseRank}` : ''}`);
    const pctWs = Math.round((workSpeedPassives + soulBonus) * 100);
    if (pctWs !== 0) {
      badges.push(`${pctWs > 0 ? '+' : ''}${pctWs}% WS`);
    }
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');
    whySummary = `${dropLabel ? `${dropLabel} · ` : ''}Ranch Lv ${effectiveLevel} ★${pal.condenseRank} (${ranchMult.toFixed(1)}× drops) · ${is247 ? '24/7 actief' : 'Alleen overdag'}`;
    const ranchParts = [
      ...(dropLabel ? [dropLabel] : []),
      `${ranchMult.toFixed(1)}× drops`,
    ];
    if (pctWs !== 0) ranchParts.push(`${pctWs > 0 ? '+' : ''}${pctWs}% WS`);
    if (!is247) ranchParts.push('Alleen overdag');
    metricDetail = ranchParts.join(' · ');
  } else if (role === 'breeding_pen') {
    totalScore = breedingSpeedMultiplier * uptimeFactor * sustainMultiplier * 50;
    theoreticalMaxScore = 2.0 * 1.0 * 1.15 * 50;
    badges.push(breedingSpeedMultiplier > 1 ? '+100% Breed' : 'Standard Breed');
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');
    const breedPct = Math.round((breedingSpeedMultiplier - 1) * 100);
    whySummary = `Breeding ${breedPct}% bonus · ${is247 ? '24/7 eieren' : 'Slaapt s nachts'}`;
    metricDetail =
      (breedPct > 0 ? `+${breedPct}% eiersnelheid` : 'Standaard eiersnelheid') +
      (!is247 ? " · Slaapt 's nachts" : '');
  } else if (role === 'aura_support') {
    if (!species.auraEffect && (!options.requiredSpeciesIds || options.requiredSpeciesIds.length === 0)) {
      return zeroScoreBreakdown(role, species.isDark, options);
    }
    const auraBase = species.auraEffect ? 4.0 : 1.0;
    const starScale = 1 + pal.condenseRank * 0.25; // e.g. Shroomer Noct scales SAN reduction by stars
    totalScore = auraBase * starScale * sustainMultiplier * uptimeFactor * 10;
    theoreticalMaxScore = 4.0 * 2.0 * 1.2 * 1.0 * 10;
    badges.push(species.auraEffect ? species.auraEffect : 'Base Support');
    if (pal.condenseRank > 0) badges.push(`★${pal.condenseRank}`);
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');
    whySummary = `${species.auraEffect ?? 'Support'} · ★${pal.condenseRank} · ${is247 ? '24/7' : 'Overdag'}`;
    const auraParts = [`Aura schaal ${starScale.toFixed(2).replace(/\.00$/, '')}×`, `Sustain ${Math.round(sustainMultiplier * 100)}%`];
    if (!is247) auraParts.push('Alleen overdag');
    metricDetail = auraParts.join(' · ');
  } else if (role === 'transporting') {
    baseSuitability = species.workSuitabilities.transporting ?? 0;
    if (baseSuitability <= 0) return zeroScoreBreakdown(role, species.isDark, options);
    condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
    appliedBookBonus = pal.appliedBooks.transporting ?? 0;
    effectiveLevel = baseSuitability + condenseBonus + appliedBookBonus;

    const stackSize = getTransportStackSize(effectiveLevel);
    const speedNorm = (species.transportSpeed || 450) / 500;
    // Transporting scales with Stack Size (Suitability) * Movement Speed * 24/7 — NEVER Work Speed!
    totalScore = stackSize * speedNorm * moveSpeedMultiplier * uptimeFactor;
    // Endgame benchmark based on realistic meta Transport Lv + 4★ + Runner/Swift
    const benchStack = getTransportStackSize(getRoleBenchmarkLevel('transporting'));
    theoreticalMaxScore = benchStack * 1.0 * 1.45 * 1.0;

    badges.push(`Transport Lv ${effectiveLevel}`);
    const pctSpd = Math.round((moveSpeedMultiplier - 1) * 100);
    if (pctSpd !== 0) badges.push(`${pctSpd > 0 ? '+' : ''}${pctSpd}% SPD`);
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');
    whySummary = `Transport Lv ${effectiveLevel} (${stackSize} items) · ${pctSpd >= 0 ? '+' : ''}${pctSpd}% Move Speed · ${is247 ? '24/7' : 'Overdag'}`;
    const trParts = [`${stackSize} items/run`, `${pctSpd >= 0 ? '+' : ''}${pctSpd}% Move Speed`];
    if (!is247) trParts.push('Alleen overdag');
    metricDetail = trParts.join(' · ');
  } else if (role === 'cooling') {
    baseSuitability = species.workSuitabilities.cooling ?? 0;
    if (baseSuitability <= 0) return zeroScoreBreakdown(role, species.isDark, options);
    condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
    appliedBookBonus = pal.appliedBooks.cooling ?? 0;
    effectiveLevel = baseSuitability + condenseBonus + appliedBookBonus;

    const suitScale = getWorkSuitabilityScale(effectiveLevel);
    // For food-box cooling, 24/7 + low hunger/SAN matter heavily; work speed matters moderately (crusher)
    totalScore = suitScale * (0.65 + 0.35 * workSpeedMultiplier) * (sustainMultiplier ** 1.6) * uptimeFactor;
    theoreticalMaxScore =
      getWorkSuitabilityScale(getRoleBenchmarkLevel('cooling')) *
      (0.65 + 0.35 * 1.8) *
      (1.18 ** 1.6) *
      1.0;

    badges.push(`Cooling Lv ${effectiveLevel}`);
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');
    if (sanBonus + hungerBonus > 0) badges.push('Low Drain');
    whySummary = `Cooling Lv ${effectiveLevel} · ${is247 ? '24/7 geen bederf' : 'Slaapt s nachts'} · Sustain ${Math.round(sustainMultiplier * 100)}%`;
    metricDetail = `Sustain ${Math.round(sustainMultiplier * 100)}% · ${is247 ? 'Geen nachtbederf' : "Slaapt 's nachts"}`;
  } else if (isStandardWorkType(role)) {
    baseSuitability = species.workSuitabilities[role] ?? 0;
    if (baseSuitability <= 0) return zeroScoreBreakdown(role, species.isDark, options);
    condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
    appliedBookBonus = pal.appliedBooks[role] ?? 0;
    effectiveLevel = baseSuitability + condenseBonus + appliedBookBonus;

    const suitScale = getWorkSuitabilityScale(effectiveLevel);
    totalScore = suitScale * workSpeedMultiplier * uptimeFactor * (0.92 + 0.08 * sustainMultiplier);
    // Endgame benchmark calibrated to realistic 4★ meta worker with strong passives (~+125% WS)
    theoreticalMaxScore = getWorkSuitabilityScale(getRoleBenchmarkLevel(role)) * 2.25 * 1.0;

    const workLabel = WORK_TYPE_LABELS[role];
    badges.push(`${workLabel} Lv ${effectiveLevel}`);
    const pctWs = Math.round((workSpeedMultiplier - 1) * 100);
    if (pctWs !== 0) badges.push(`${pctWs > 0 ? '+' : ''}${pctWs}% WS`);
    if (is247) badges.push(isDarkFree247 ? 'Dark 24/7' : '24/7');

    const lvlDetail =
      condenseBonus > 0 || appliedBookBonus > 0
        ? ` (basis ${baseSuitability}${condenseBonus ? '+★4' : ''}${appliedBookBonus ? `+${appliedBookBonus} Book` : ''})`
        : '';
    whySummary = `${workLabel} Lv ${effectiveLevel}${lvlDetail} · ${pctWs >= 0 ? '+' : ''}${pctWs}% WS · ${is247 ? '24/7' : 'Overdag'}`;

    const detailParts: string[] = [];
    if (condenseBonus > 0 || appliedBookBonus > 0) {
      detailParts.push(
        `Basis ${baseSuitability}${condenseBonus ? '+★4' : ''}${appliedBookBonus ? `+${appliedBookBonus} Book` : ''}`,
      );
    }
    const soulPct = Math.round(soulBonus * 100);
    detailParts.push(
      pctWs === 0
        ? 'Standaard speed (+0% WS)'
        : `${pctWs > 0 ? '+' : ''}${pctWs}% WS${soulPct > 0 ? ` (incl. +${soulPct}% Souls)` : ''}`,
    );
    if (!is247) detailParts.push('Alleen overdag');
    metricDetail = detailParts.join(' · ');
  }

  // Slight bonus if user specified explicit custom desired traits
  if (options.customDesiredTraits && options.customDesiredTraits.length > 0 && targetTraits.length > 0) {
    const matchRatio = matchedTraits.length / targetTraits.length;
    totalScore *= 0.85 + 0.30 * matchRatio;
  }

  const efficiencyPct = Math.max(
    0,
    Math.min(100, Math.round((totalScore / Math.max(0.001, theoreticalMaxScore)) * 100)),
  );

  return {
    totalScore: Math.round(totalScore * 100) / 100,
    effectiveLevel,
    baseSuitability,
    condenseBonus,
    appliedBookBonus,
    workSpeedMultiplier: Math.round(workSpeedMultiplier * 100) / 100,
    moveSpeedMultiplier: Math.round(moveSpeedMultiplier * 100) / 100,
    uptimeFactor,
    is247,
    isDarkFree247,
    matchedTraits,
    missingTraits,
    theoreticalMaxScore: Math.round(theoreticalMaxScore * 100) / 100,
    efficiencyPct,
    badges,
    whySummary,
    metricDetail: metricDetail || whySummary,
  };
}

export const WORK_TYPE_PRIORITY: Record<WorkType, number> = {
  mining: 1,
  kindling: 2,
  watering: 3,
  planting: 4,
  generating_electricity: 5,
  handiwork: 6,
  medicine_production: 7,
  cooling: 8,
  farming: 9,
  gathering: 10,
  lumbering: 11,
  transporting: 12,
};

/**
 * Picks a canonical, order-independent profile WorkType for a multi-skill requirement set:
 * sorts canonically by `WORK_TYPE_PRIORITY` and prefers any Work-Speed/Ranch production skill
 * over specialist-exempt `cooling`/`transporting` so click order never changes trait profiles or scoring.
 */
export function pickPrimaryProfileWorkType(workTypes: WorkType[]): WorkType {
  if (workTypes.length === 0) return 'handiwork';
  const sorted = Array.from(new Set(workTypes)).sort(
    (a, b) => (WORK_TYPE_PRIORITY[a] ?? 99) - (WORK_TYPE_PRIORITY[b] ?? 99),
  );
  return sorted.find((wt) => wt !== 'transporting' && wt !== 'cooling') ?? sorted[0]!;
}

/**
 * Evaluates a Pal against a multi-skill AND requirement set (e.g. ['mining', 'kindling']).
 * - For 1 workType: delegates directly to `evaluatePalForRole`.
 * - For 2+ workTypes: strict AND condition (every required WorkType must have score > 0)
 *   with order-independent normalized equal-weight scoring across different skill scales
 *   (e.g. Mining + Transporting or Mining + Kindling).
 */
export function evaluatePalForWorkSet(
  pal: ParsedPal,
  workTypes: WorkType[],
  options: WorkScoreOptions,
): ScoreBreakdown {
  const unique = Array.from(new Set(workTypes)).sort(
    (a, b) => (WORK_TYPE_PRIORITY[a] ?? 99) - (WORK_TYPE_PRIORITY[b] ?? 99),
  );
  if (unique.length === 0) {
    return evaluatePalForRole(pal, 'handiwork', options);
  }
  if (unique.length === 1) {
    return evaluatePalForRole(pal, unique[0]!, options);
  }

  const species = resolveSpecies(pal.speciesId);
  // Deterministic, order-independent profile role (e.g. mining before farming, cooling before transporting)
  const profileRole: WorkType = pickPrimaryProfileWorkType(unique);

  // Evaluate each required WorkType without per-sub-role customDesiredTraits multiplier (applied once below)
  const subBreakdowns: Array<{ wt: WorkType; bd: ScoreBreakdown }> = [];
  for (const wt of unique) {
    const bd = evaluatePalForRole(pal, wt, {
      nightMode247: options.nightMode247,
      requiredSpeciesIds: options.requiredSpeciesIds,
    });
    if (bd.totalScore <= 0) {
      return zeroScoreBreakdown(profileRole, species.isDark, options);
    }
    subBreakdowns.push({ wt, bd });
  }

  // Equal-weight normalized average across all required skills (0..100+ scale)
  let normSum = 0;
  for (const { bd } of subBreakdowns) {
    normSum += bd.totalScore / Math.max(0.001, bd.theoreticalMaxScore);
  }
  let combinedScore = (normSum / subBreakdowns.length) * 100;

  // Evaluate traits once against profileRole (keeps customDesiredTraits consistent and order-independent)
  const profileBd = evaluatePalForRole(pal, profileRole, {
    nightMode247: options.nightMode247,
    customDesiredTraits: options.customDesiredTraits,
    requiredSpeciesIds: options.requiredSpeciesIds,
  });

  if (options.customDesiredTraits && options.customDesiredTraits.length > 0) {
    const totalTarget = profileBd.matchedTraits.length + profileBd.missingTraits.length;
    if (totalTarget > 0) {
      const matchRatio = profileBd.matchedTraits.length / totalTarget;
      combinedScore *= 0.85 + 0.30 * matchRatio;
    }
  }

  const efficiencyPct = Math.max(0, Math.min(100, Math.round(combinedScore)));
  const levelParts = subBreakdowns.map(({ wt, bd }) => `${WORK_TYPE_LABELS[wt]} Lv ${bd.effectiveLevel}`);

  const usesWorkSpeed = unique.some((wt) => wt !== 'transporting' && wt !== 'cooling');
  const detailParts: string[] = [];
  if (unique.includes('farming') && species.ranchDrops && species.ranchDrops.length > 0) {
    detailParts.push(species.ranchDrops.join(' / '));
  }
  if (usesWorkSpeed) {
    const pctWs = Math.round((profileBd.workSpeedMultiplier - 1) * 100);
    detailParts.push(
      pctWs === 0 ? 'Standaard speed (+0% WS)' : `${pctWs > 0 ? '+' : ''}${pctWs}% WS`,
    );
  }
  if (unique.includes('transporting')) {
    const pctSpd = Math.round((profileBd.moveSpeedMultiplier - 1) * 100);
    if (pctSpd !== 0) {
      detailParts.push(`${pctSpd > 0 ? '+' : ''}${pctSpd}% Move Speed`);
    } else if (!usesWorkSpeed) {
      detailParts.push('Standaard Move Speed');
    }
  }
  if (unique.includes('cooling') && !usesWorkSpeed) {
    detailParts.push(profileBd.is247 ? '24/7 koeling' : 'Koeling');
  }
  if (!profileBd.is247) detailParts.push('Alleen overdag');

  return {
    ...profileBd,
    totalScore: Math.round(combinedScore * 100) / 100,
    theoreticalMaxScore: 100,
    efficiencyPct,
    badges: levelParts,
    whySummary: `${levelParts.join(' + ')} · ${detailParts.join(' · ')}`,
    metricDetail: detailParts.join(' · '),
  };
}

function zeroScoreBreakdown(
  role: BaseRoleType,
  isDarkSpecies: boolean,
  options: WorkScoreOptions,
): ScoreBreakdown {
  const targetTraits = getEffectiveTargetTraits(role, isDarkSpecies, options.nightMode247, options.customDesiredTraits);
  return {
    totalScore: 0,
    effectiveLevel: 0,
    baseSuitability: 0,
    condenseBonus: 0,
    appliedBookBonus: 0,
    workSpeedMultiplier: 1,
    moveSpeedMultiplier: 1,
    uptimeFactor: 1,
    is247: isDarkSpecies,
    isDarkFree247: isDarkSpecies,
    matchedTraits: [],
    missingTraits: targetTraits,
    theoreticalMaxScore: 100,
    efficiencyPct: 0,
    badges: [],
    whySummary: 'Niet geschikt voor deze rol',
  };
}
