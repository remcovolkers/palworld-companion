import { resolveCatchableSpeciesMap } from '../data/catchZones';
import {
  ALL_SPECIES,
  areRanchDropsCompatible,
  canonicalPassiveId,
  getRanchDropLabel,
  isSurgeryImplantAvailable,
  resolvePassive,
  resolveSpecies,
  WORK_TYPE_LABELS,
  WORK_TYPE_SHORT_LABELS,
} from '../data/registry';
import {
  evaluatePalForRole,
  evaluatePalForWorkSet,
  getAchievableTargetTraits,
  getEffectiveTargetTraits,
  pickPrimaryProfileWorkType,
  WORK_TYPE_PRIORITY,
} from './workScore';
import { getBreedingGraph, type BreedingRecipe } from './breedingMath';
import type {
  AssignedSlotResult,
  BaseOptimizationResult,
  BaseRoleType,
  BreedingStep,
  CatchSourceInfo,
  EasyUpgradeOpportunity,
  ParsedPal,
  SurgeryConfig,
  UpgradeGoalProfile,
  UpgradeRouteType,
  UpgradeSuitabilityEntry,
  WorkType,
} from '../types/palworld';

export interface EasyUpgradeOptions {
  mode: 'same_species' | 'better_species';
  goalProfile?: UpgradeGoalProfile;
  nightMode247: boolean;
  surgery: SurgeryConfig;
  customDesiredTraits?: string[];
  comfortableZoneIds?: string[];
  maxResults?: number;
}

interface PrunedParentCandidate {
  pal: ParsedPal;
  speciesId: string;
  mask: number; // Bitmask of matched breedRequiredTraits
  junkCount: number;
  hasPhilanthropist: boolean;
  purityScore: number; // Higher is cleaner/better
}

interface SpeciesGenderStats {
  total: number;
  male: number;
  female: number;
  unknown: number;
}

interface CatchPlusBreedPair {
  ownedSpecies: string;
  wildSpecies: string;
  isUniqueCombo: boolean;
}

interface ReachabilityIndex {
  ownedStats: Map<string, SpeciesGenderStats>;
  directBreedable: Set<string>;
  twoStepBreedable: Set<string>;
  validDirectPairsByChild: Map<string, BreedingRecipe[]>;
  catchableMap: Map<string, CatchSourceInfo>;
  catchPlusBreedByChild: Map<string, CatchPlusBreedPair[]>;
  freePalboxBySpecies: Map<string, ParsedPal[]>;
}

function getTraitBitmaskPrecomputed(
  pal: ParsedPal,
  reqCanonicals: string[],
  reqIsNocturnal: boolean[],
): { mask: number; exactMatches: number; junkCount: number } {
  const passives = pal.passives;
  const pLen = passives.length;
  if (pLen === 0) {
    return { mask: 0, exactMatches: 0, junkCount: 0 };
  }
  const canonicals = new Array<string>(pLen);
  let palHasNocturnal = false;
  for (let j = 0; j < pLen; j++) {
    const cid = canonicalPassiveId(passives[j]!);
    canonicals[j] = cid;
    if (cid === 'Nocturnal' || cid === 'Vampire') palHasNocturnal = true;
  }

  let mask = 0;
  let matchedCount = 0;
  let exactMatches = 0;

  for (let i = 0; i < reqCanonicals.length; i++) {
    const req = reqCanonicals[i]!;
    const hasExact = canonicals.includes(req);
    const has = hasExact || (reqIsNocturnal[i]! && palHasNocturnal);
    if (has) {
      mask |= 1 << i;
      matchedCount += 1;
      if (hasExact) exactMatches += 1;
    }
  }

  // Junk traits = passives on this Pal NOT in requiredTraits
  const junkCount = Math.max(0, pLen - matchedCount);
  return { mask, exactMatches, junkCount };
}

function getTraitBitmask(
  pal: ParsedPal,
  requiredTraits: string[],
): { mask: number; exactMatches: number; junkCount: number } {
  const reqCanonicals = requiredTraits.map(canonicalPassiveId);
  const reqIsNocturnal = reqCanonicals.map((cid) => resolvePassive(cid).isNocturnal);
  return getTraitBitmaskPrecomputed(pal, reqCanonicals, reqIsNocturnal);
}

/**
 * Resolves a bitmask of requested traits into the EXACT canonical passive IDs actually carried
 * by `sourcePals`. Crucial data-honesty invariant: if `requestedTraits` asked for `'Vampire'`
 * (which satisfies `isNocturnal`) but the chosen parents only carry `'Nocturnal'`, this resolves
 * to `'Nocturnal'` so the UI never claims an impossible `'Vampiric'` child!
 */
function resolveConcreteTraitsFromPals(
  requestedTraits: string[],
  mask: number,
  sourcePals: ParsedPal[],
): string[] {
  const carriedCanonicals = new Set<string>();
  let carriedNocturnalId: string | null = null;
  for (const pal of sourcePals) {
    for (const rawPid of pal.passives) {
      const cid = canonicalPassiveId(rawPid);
      carriedCanonicals.add(cid);
      if (resolvePassive(cid).isNocturnal) {
        if (cid === 'Vampire' || !carriedNocturnalId) {
          carriedNocturnalId = cid;
        }
      }
    }
  }

  const resolved: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < requestedTraits.length; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const req = canonicalPassiveId(requestedTraits[i]!);
    const reqDef = resolvePassive(req);
    let concrete = req;
    if (reqDef.isNocturnal && !carriedCanonicals.has(req) && carriedNocturnalId) {
      concrete = carriedNocturnalId;
    }
    if (!seen.has(concrete)) {
      seen.add(concrete);
      resolved.push(concrete);
    }
  }
  return resolved;
}

function checkGenderPair(a: ParsedPal, b: ParsedPal): BreedingStep['genderCheck'] {
  if (a.gender === 'Unknown' || b.gender === 'Unknown') return 'unknown_gender';
  if (a.gender !== b.gender) return 'valid';
  return 'same_gender_needs_reverser';
}

function formatAppliedBooksDetail(pal: ParsedPal): string | undefined {
  const entries = Object.entries(pal.appliedBooks).filter(([, v]) => (v ?? 0) > 0);
  if (entries.length === 0) return undefined;
  return entries
    .map(([wt, count]) => `+${count} ${WORK_TYPE_LABELS[wt as WorkType] ?? wt}`)
    .join(', ');
}

function canPairSpecies(
  spA: string,
  spB: string,
  ownedStats: Map<string, SpeciesGenderStats>,
  strictGender: boolean,
): boolean {
  const sa = ownedStats.get(spA);
  const sb = ownedStats.get(spB);
  if (!sa || !sb) return false;

  if (spA === spB) {
    if (sa.total < 2) return false;
    if (!strictGender) return true;
    return (sa.male > 0 && sa.female > 0) || (sa.unknown >= 1 && sa.total >= 2);
  }

  if (!strictGender) return true;
  return (
    (sa.male > 0 && sb.female > 0) ||
    (sa.female > 0 && sb.male > 0) ||
    sa.unknown > 0 ||
    sb.unknown > 0
  );
}

/**
 * Precomputes exact 1-step & 2-step Palbox breeding reachability once per `computeEasyUpgrades` run (~1-3ms).
 * When `strictGender` is true (e.g. `Haalbaar Nu` with `Pal Surgery Table: UIT`), only gender-compatible
 * Step 1 pairs are considered reachable — guaranteeing 0 unreachable endgame Pals and 0 Pal Reverser dead-ends.
 */
function buildReachabilityIndex(
  ownedPals: ParsedPal[],
  strictGender: boolean,
  comfortableZoneIds?: readonly string[],
): ReachabilityIndex {
  const ownedStats = new Map<string, SpeciesGenderStats>();
  const freePalboxBySpecies = new Map<string, ParsedPal[]>();

  for (const p of ownedPals) {
    const spId = resolveSpecies(p.speciesId).id;
    let stat = ownedStats.get(spId);
    if (!stat) {
      stat = { total: 0, male: 0, female: 0, unknown: 0 };
      ownedStats.set(spId, stat);
    }
    stat.total += 1;
    if (p.gender === 'Male') stat.male += 1;
    else if (p.gender === 'Female') stat.female += 1;
    else stat.unknown += 1;

    if (
      p.location.type === 'palbox' ||
      p.location.type === 'dps' ||
      p.location.type === 'viewing_cage' ||
      p.location.type === 'global_palbox'
    ) {
      const arr = freePalboxBySpecies.get(spId);
      if (arr) arr.push(p);
      else freePalboxBySpecies.set(spId, [p]);
    }
  }

  const graph = getBreedingGraph();
  const directBreedable = new Set<string>();
  const validDirectPairsByChild = new Map<string, BreedingRecipe[]>();

  for (const spA of ownedStats.keys()) {
    const recipes = graph.recipesByParent.get(spA);
    if (!recipes) continue;
    for (const r of recipes) {
      // Every recipe in graph has a unique (parentA, parentB); visit each owned pair exactly once
      if (r.parentA !== spA) continue;
      if (!canPairSpecies(r.parentA, r.parentB, ownedStats, strictGender)) continue;
      directBreedable.add(r.child);
      const list = validDirectPairsByChild.get(r.child);
      if (list) list.push(r);
      else validDirectPairsByChild.set(r.child, [r]);
    }
  }

  // 2-step reachability: (A + B -> Mid) + C -> Target, where Mid is 1-step breedable and C is owned.
  // Because the player selects the opposite gender of C from Step 1 eggs, Step 2 is always gender-valid.
  const twoStepBreedable = new Set<string>();
  for (const mid of directBreedable) {
    const recipes = graph.recipesByParent.get(mid);
    if (!recipes) continue;
    for (const r of recipes) {
      const partnerC = r.parentA === mid ? r.parentB : r.parentA;
      if (!ownedStats.has(partnerC)) continue;
      if (!directBreedable.has(r.child)) {
        twoStepBreedable.add(r.child);
      }
    }
  }

  // Catch-zone reachability (0ms overhead when user has 0 zones selected)
  const catchableMap = resolveCatchableSpeciesMap(comfortableZoneIds);
  const catchPlusBreedByChild = new Map<string, CatchPlusBreedPair[]>();
  if (catchableMap.size > 0) {
    for (const wildSp of catchableMap.keys()) {
      const recipes = graph.recipesByParent.get(wildSp);
      if (!recipes) continue;
      for (const r of recipes) {
        const ownedSp = r.parentA === wildSp ? r.parentB : r.parentA;
        if (!ownedStats.has(ownedSp)) continue;
        const pair: CatchPlusBreedPair = {
          ownedSpecies: ownedSp,
          wildSpecies: wildSp,
          isUniqueCombo: r.isUniqueCombo,
        };
        const list = catchPlusBreedByChild.get(r.child);
        if (list) list.push(pair);
        else catchPlusBreedByChild.set(r.child, [pair]);
      }
    }
  }

  return {
    ownedStats,
    directBreedable,
    twoStepBreedable,
    validDirectPairsByChild,
    catchableMap,
    catchPlusBreedByChild,
    freePalboxBySpecies,
  };
}

function computeTraitWeights(
  breedRequiredTraits: string[],
  profileRole: BaseRoleType,
  nightMode247: boolean,
): number[] {
  return breedRequiredTraits.map((tid) => {
    const def = resolvePassive(tid);
    if (profileRole === 'transporting') {
      return (
        def.moveSpeedBonus * 200 +
        (def.isNocturnal && nightMode247 ? 65 : 0) +
        (def.sanDrainReduction + def.hungerReduction) * 40 +
        10
      );
    }
    if (profileRole === 'cooling') {
      return (
        (def.isNocturnal && nightMode247 ? 90 : 0) +
        (def.sanDrainReduction + def.hungerReduction) * 140 +
        def.workSpeedBonus * 50 +
        10
      );
    }
    if (profileRole === 'breeding_pen') {
      return (
        def.breedingSpeedBonus * 120 +
        (def.isNocturnal && nightMode247 ? 60 : 0) +
        (def.sanDrainReduction + def.hungerReduction) * 50 +
        10
      );
    }
    return (
      def.workSpeedBonus * 160 +
      (def.isNocturnal && nightMode247 ? 70 : 0) +
      (def.sanDrainReduction + def.hungerReduction) * 45 +
      10
    );
  });
}

function buildMaskWeightTable(weights: number[]): Float64Array {
  const len = weights.length;
  const size = 1 << len;
  const table = new Float64Array(size);
  for (let m = 1; m < size; m++) {
    const lsb = m & -m;
    const bit = 31 - Math.clz32(lsb);
    table[m] = table[m ^ lsb]! + (weights[bit] ?? 0);
  }
  return table;
}

function extractEffectiveSuitabilities(
  pal: ParsedPal,
  primarySet: ReadonlySet<WorkType>,
): UpgradeSuitabilityEntry[] {
  const sp = resolveSpecies(pal.speciesId);
  const condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
  const entries: UpgradeSuitabilityEntry[] = [];

  for (const [wtKey, baseLvl] of Object.entries(sp.workSuitabilities)) {
    if (typeof baseLvl !== 'number' || baseLvl <= 0) continue;
    const wt = wtKey as WorkType;
    const effectiveLevel = baseLvl + condenseBonus + (pal.appliedBooks[wt] ?? 0);
    entries.push({
      workType: wt,
      effectiveLevel,
      isPrimaryRole: primarySet.has(wt),
    });
  }

  entries.sort((a, b) => {
    if (a.isPrimaryRole !== b.isPrimaryRole) return a.isPrimaryRole ? -1 : 1;
    if (a.isPrimaryRole && b.isPrimaryRole) {
      return (WORK_TYPE_PRIORITY[a.workType] ?? 99) - (WORK_TYPE_PRIORITY[b.workType] ?? 99);
    }
    if (b.effectiveLevel !== a.effectiveLevel) return b.effectiveLevel - a.effectiveLevel;
    return (WORK_TYPE_PRIORITY[a.workType] ?? 99) - (WORK_TYPE_PRIORITY[b.workType] ?? 99);
  });

  return entries;
}

function buildSuitabilityComparison(
  currentPal: ParsedPal,
  targetPal: ParsedPal,
  role: BaseRoleType,
  activeWorkSet?: WorkType[],
): {
  currentSuitabilities: UpgradeSuitabilityEntry[];
  targetSuitabilities: UpgradeSuitabilityEntry[];
  suitabilityJumpLabel?: string;
} {
  let primaryWorkTypes: WorkType[] = [];
  if (activeWorkSet && activeWorkSet.length > 0) {
    primaryWorkTypes = Array.from(new Set(activeWorkSet)).sort(
      (a, b) => (WORK_TYPE_PRIORITY[a] ?? 99) - (WORK_TYPE_PRIORITY[b] ?? 99),
    );
  } else if (role === 'ranch_specific' || role === 'farming') {
    primaryWorkTypes = ['farming'];
  } else if (role !== 'breeding_pen' && role !== 'aura_support') {
    primaryWorkTypes = [role];
  }

  const primarySet = new Set<WorkType>(primaryWorkTypes);
  const currentSuitabilities = extractEffectiveSuitabilities(currentPal, primarySet);
  const rawTargetSuitabilities = extractEffectiveSuitabilities(targetPal, primarySet);

  const curLevelMap = new Map<WorkType, number>(
    currentSuitabilities.map((e) => [e.workType, e.effectiveLevel]),
  );
  const targetLevelMap = new Map<WorkType, number>(
    rawTargetSuitabilities.map((e) => [e.workType, e.effectiveLevel]),
  );

  const targetSuitabilities: UpgradeSuitabilityEntry[] = rawTargetSuitabilities.map((e) => ({
    ...e,
    prevLevel: curLevelMap.get(e.workType) ?? 0,
  }));

  const jumpParts: string[] = [];
  for (const wt of primaryWorkTypes) {
    const curLvl = curLevelMap.get(wt) ?? 0;
    const tgtLvl = targetLevelMap.get(wt) ?? 0;
    if (tgtLvl > 0 && tgtLvl !== curLvl) {
      jumpParts.push(`${WORK_TYPE_SHORT_LABELS[wt]} Lv ${curLvl} → Lv ${tgtLvl}`);
    }
  }

  return {
    currentSuitabilities,
    targetSuitabilities,
    suitabilityJumpLabel: jumpParts.length > 0 ? jumpParts.join(' · ') : undefined,
  };
}

/**
 * Pareto-prunes a player's Pal collection (up to 1,500+ Pals) down to the cleanest
 * parent candidates per (species, gender, traitBitmask) so 1- & 2-step
 * cross-species search executes in < 30ms.
 */
function buildPrunedParentIndex(
  ownedPals: ParsedPal[],
  breedRequiredTraits: string[],
): {
  bySpecies: Map<string, PrunedParentCandidate[]>;
  speciesWithCarriers: Set<string>;
  ownedRequiredMask: number;
} {
  const groups = new Map<string, PrunedParentCandidate[]>();
  let ownedRequiredMask = 0;
  const reqCanonicals = breedRequiredTraits.map(canonicalPassiveId);
  const reqIsNocturnal = reqCanonicals.map((cid) => resolvePassive(cid).isNocturnal);

  for (const pal of ownedPals) {
    const sp = resolveSpecies(pal.speciesId);
    const { mask, exactMatches, junkCount } = getTraitBitmaskPrecomputed(
      pal,
      reqCanonicals,
      reqIsNocturnal,
    );
    ownedRequiredMask |= mask;

    const hasPhilanthropist = pal.passives.some((p) => canonicalPassiveId(p) === 'Philanthropist');
    // Clean parents (0 junk traits) dominate polluted parents; slight bonus for exact trait match (e.g. true Vampire over Nocturnal)
    const purityScore =
      100 - junkCount * 22 + exactMatches * 2 + (hasPhilanthropist ? 8 : 0) + pal.condenseRank;

    const key = `${sp.id}|${pal.gender}|${mask}`;
    const list = groups.get(key) ?? [];
    list.push({
      pal,
      speciesId: sp.id,
      mask,
      junkCount,
      hasPhilanthropist,
      purityScore,
    });
    groups.set(key, list);
  }

  const bySpecies = new Map<string, PrunedParentCandidate[]>();
  const speciesWithCarriers = new Set<string>();

  for (const list of groups.values()) {
    list.sort((a, b) => b.purityScore - a.purityScore);
    const top = list.slice(0, 2); // Keep cleanest 2 per (species, gender, mask)
    for (const cand of top) {
      const spList = bySpecies.get(cand.speciesId);
      if (spList) spList.push(cand);
      else bySpecies.set(cand.speciesId, [cand]);

      if (cand.mask > 0) {
        speciesWithCarriers.add(cand.speciesId);
      }
    }
  }

  for (const list of bySpecies.values()) {
    list.sort((a, b) => {
      const bitsDiff = popcount(b.mask) - popcount(a.mask);
      if (bitsDiff !== 0) return bitsDiff;
      return b.purityScore - a.purityScore;
    });
  }

  return { bySpecies, speciesWithCarriers, ownedRequiredMask };
}

function popcount(n: number): number {
  let c = 0;
  let v = n;
  while (v > 0) {
    c += v & 1;
    v >>= 1;
  }
  return c;
}

/**
 * Finds the best candidate superior species for a role when mode === 'better_species'.
 * - In `achievable_now`: strictly limited to species reachable in 1 or 2 breeding steps from the
 *   player's own Palbox (respecting gender rules when Surgery Table is OFF), completely excluding
 *   unreachable endgame Pals (e.g. Lv 80 Renjishi / Solenne / Ophydia).
 * - In `endgame_bis`: considers top species across the Paldex (excluding unowned self-only species).
 */
function pickBetterTargetSpecies(
  currentPal: ParsedPal,
  role: BaseRoleType,
  ownedSpeciesCounts: Map<string, number>,
  ownedCanonicalTraits: ReadonlySet<string>,
  reachability: ReachabilityIndex,
  options: EasyUpgradeOptions,
  requiredWorkTypes?: WorkType[],
): string[] {
  const activeWorkSet = requiredWorkTypes && requiredWorkTypes.length > 0 ? requiredWorkTypes : null;
  if (!activeWorkSet && (role === 'ranch_specific' || role === 'breeding_pen' || role === 'aura_support')) {
    return [resolveSpecies(currentPal.speciesId).id];
  }

  const isAchievableNow = options.goalProfile === 'achievable_now';
  const graph = getBreedingGraph();
  const currentSp = resolveSpecies(currentPal.speciesId);
  const requiresSameRanchDrop =
    role === 'farming' ||
    role === 'ranch_specific' ||
    Boolean(activeWorkSet?.includes('farming'));

  const scored: Array<{
    id: string;
    score: number;
    isDirect: boolean;
    isTwoStep: boolean;
    isDirectCatch: boolean;
    isCatchPlusBreed: boolean;
  }> = [];

  for (const sp of ALL_SPECIES) {
    if (sp.id === currentSp.id) continue;
    if (sp.isUnknownFallback) continue;

    // Strict reachability gate in `Haalbaar Nu` BEFORE scoring — never leak unreachable endgame species!
    const isDirect = reachability.directBreedable.has(sp.id);
    const isTwoStep = !isDirect && reachability.twoStepBreedable.has(sp.id);
    const isDirectCatch = reachability.catchableMap.has(sp.id);
    const isCatchPlusBreed = reachability.catchPlusBreedByChild.has(sp.id);
    if (isAchievableNow && !isDirect && !isTwoStep && !isDirectCatch && !isCatchPlusBreed) continue;

    if (activeWorkSet) {
      // Strict multi-skill AND filter (e.g. Mining + Kindling -> Blazamut/Reptyro, NEVER Astegon)
      if (!activeWorkSet.every((wt) => (sp.workSuitabilities[wt] ?? 0) > 0)) continue;
    } else {
      const baseLvl =
        role === 'farming'
          ? sp.workSuitabilities.farming ?? 0
          : sp.workSuitabilities[role as WorkType] ?? 0;
      if (baseLvl <= 0) continue;
    }

    // Ranch drop compatibility rule: never upgrade a Rancher to a species with different drops (e.g. Mozzarina -> Depresso)
    if (requiresSameRanchDrop && !areRanchDropsCompatible(currentSp.id, sp.id)) {
      continue;
    }

    if (!isAchievableNow) {
      // Skip species that ONLY breed via X + X if the player owns fewer than 2 of them — UNLESS directly catchable in a selected zone!
      const recipes = graph.recipesByChild.get(sp.id) ?? [];
      const hasCrossRecipe = recipes.some((r) => r.parentA !== sp.id || r.parentB !== sp.id);
      if (!hasCrossRecipe && !isDirectCatch && !isCatchPlusBreed && (ownedSpeciesCounts.get(sp.id) ?? 0) < 2) {
        continue;
      }
    }

    const evalRole: BaseRoleType =
      activeWorkSet && activeWorkSet.length > 0
        ? pickPrimaryProfileWorkType(activeWorkSet)
        : role;

    // Synthesize an ideal 0-star version (only same-species preserves condense stars) with target traits
    const idealTraits = isAchievableNow
      ? getAchievableTargetTraits(
          evalRole,
          sp.isDark,
          options.nightMode247,
          ownedCanonicalTraits,
          options.surgery,
          options.customDesiredTraits,
        )
      : getEffectiveTargetTraits(evalRole, sp.isDark, options.nightMode247, options.customDesiredTraits);

    const synthPal: ParsedPal = {
      instanceId: `synth-${sp.id}`,
      speciesId: sp.id,
      gender: 'Male',
      level: 50,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: currentPal.workSpeedSoulRank,
      passives: idealTraits,
      appliedBooks: {},
      location: { type: 'unknown', label: '' },
    };
    const bd =
      activeWorkSet && activeWorkSet.length >= 2
        ? evaluatePalForWorkSet(synthPal, activeWorkSet, {
            nightMode247: options.nightMode247,
            customDesiredTraits: options.customDesiredTraits,
          })
        : evaluatePalForRole(synthPal, evalRole, {
            nightMode247: options.nightMode247,
            customDesiredTraits: options.customDesiredTraits,
          });

    scored.push({ id: sp.id, score: bd.totalScore, isDirect, isTwoStep, isDirectCatch, isCatchPlusBreed });
  }

  scored.sort((a, b) => b.score - a.score);

  if (isAchievableNow) {
    // Strictly reachable species only (own Palbox 1-/2-step + user-selected catch zones)
    const directTop = scored.filter((s) => s.isDirect).slice(0, 6);
    const catchTop = scored.filter((s) => s.isDirectCatch).slice(0, 5);
    const catchBreedTop = scored.filter((s) => s.isCatchPlusBreed).slice(0, 4);
    const twoStepTop = scored.filter((s) => s.isTwoStep).slice(0, 4);
    const combined = new Set<string>();
    for (const s of [...directTop, ...catchTop, ...catchBreedTop, ...twoStepTop]) {
      combined.add(s.id);
    }
    return Array.from(combined).slice(0, 14);
  }

  return scored.slice(0, 8).map((s) => s.id);
}

/**
 * Searches 1-step & 2-step collection-aware breeding paths for `targetSpeciesId`
 * carrying `breedRequiredTraits`, returning the lowest-friction route.
 * - When `bestEffort === true` (`Haalbaar Nu`), returns the highest-utility executable 1- or 2-step
 *   combo carrying the best achievable subset of owned traits (or a clean pure-species jump).
 * - When `strictGender === true` (`Haalbaar Nu` + `Surgery: UIT`), rejects `same_gender_needs_reverser`.
 */
function findBestBreedingPath(
  targetSpeciesId: string,
  breedRequiredTraits: string[],
  ownedPals: ParsedPal[],
  surgery: SurgeryConfig,
  reachability: ReachabilityIndex,
  prunedIndexCache: Map<string, ReturnType<typeof buildPrunedParentIndex>>,
  searchOpts: {
    bestEffort: boolean;
    strictGender: boolean;
    traitWeights: number[];
  },
): {
  steps: BreedingStep[];
  routeKind: '1step' | '2step' | 'missing';
  difficulty: number;
  missingTraits: string[];
  needsReverser: boolean;
  achievedMask: number;
  achievedTraits: string[];
} {
  const fullMask = (1 << breedRequiredTraits.length) - 1;
  const cacheKey = breedRequiredTraits.join('|');
  let pruned = prunedIndexCache.get(cacheKey);
  if (!pruned) {
    pruned = buildPrunedParentIndex(ownedPals, breedRequiredTraits);
    prunedIndexCache.set(cacheKey, pruned);
  }
  const { bySpecies, speciesWithCarriers, ownedRequiredMask } = pruned;

  // Check if any breed-required trait does not exist anywhere in the player's collection
  const missingTraits: string[] = [];
  for (let i = 0; i < breedRequiredTraits.length; i++) {
    if ((ownedRequiredMask & (1 << i)) === 0) {
      missingTraits.push(breedRequiredTraits[i]!);
    }
  }
  if (!searchOpts.bestEffort && missingTraits.length > 0) {
    return {
      steps: [],
      routeKind: 'missing',
      difficulty: 999,
      missingTraits,
      needsReverser: false,
      achievedMask: 0,
      achievedTraits: [],
    };
  }

  const graph = getBreedingGraph();
  const targetRecipes = graph.recipesByChild.get(targetSpeciesId) ?? [];
  const targetSp = resolveSpecies(targetSpeciesId);

  const maskWeights = buildMaskWeightTable(searchOpts.traitWeights);

  // --- 1-STEP DIRECT SEARCH: Parent A + Parent B -> Target ---
  let best1StepRaw: {
    cost: number;
    rankScore: number;
    achievedMask: number;
    a: PrunedParentCandidate;
    b: PrunedParentCandidate;
    genderCheck: BreedingStep['genderCheck'];
    junkTotal: number;
    isUniqueCombo: boolean;
  } | null = null;

  const directRecipes = reachability.validDirectPairsByChild.get(targetSpeciesId) ?? [];

  for (const recipe of directRecipes) {
    const poolA = bySpecies.get(recipe.parentA);
    const poolB = bySpecies.get(recipe.parentB);
    if (!poolA || !poolB) continue;

    for (const a of poolA) {
      for (const b of poolB) {
        if (a.pal.instanceId === b.pal.instanceId) continue;

        const genderCheck = checkGenderPair(a.pal, b.pal);
        if (searchOpts.strictGender && genderCheck === 'same_gender_needs_reverser') {
          continue;
        }

        const achievedMask = a.mask | b.mask;
        if (!searchOpts.bestEffort && achievedMask !== fullMask) continue;

        const genderPenalty =
          genderCheck === 'valid'
            ? 0
            : genderCheck === 'same_gender_needs_reverser'
              ? surgery.enabled
                ? 14
                : 90
              : 10;

        const junkTotal = a.junkCount + b.junkCount;
        const philBonus = (a.hasPhilanthropist ? 4 : 0) + (b.hasPhilanthropist ? 4 : 0);
        const sameSpeciesBonus =
          recipe.parentA === targetSpeciesId && recipe.parentB === targetSpeciesId ? 4 : 0;
        const cost = 20 + junkTotal * 12 + genderPenalty - philBonus - sameSpeciesBonus;
        const rankScore = (maskWeights[achievedMask] ?? 0) * 3 - cost;

        if (
          !best1StepRaw ||
          rankScore > best1StepRaw.rankScore ||
          (rankScore === best1StepRaw.rankScore && cost < best1StepRaw.cost)
        ) {
          best1StepRaw = {
            cost,
            rankScore,
            achievedMask,
            a,
            b,
            genderCheck,
            junkTotal,
            isUniqueCombo: recipe.isUniqueCombo,
          };
        }
      }
    }
  }

  let best1Step: {
    step: BreedingStep;
    cost: number;
    rankScore: number;
    achievedMask: number;
    achievedTraits: string[];
    needsReverser: boolean;
  } | null = null;

  if (best1StepRaw) {
    const achievedTraits = resolveConcreteTraitsFromPals(
      breedRequiredTraits,
      best1StepRaw.achievedMask,
      [best1StepRaw.a.pal, best1StepRaw.b.pal],
    );
    best1Step = {
      cost: best1StepRaw.cost,
      rankScore: best1StepRaw.rankScore,
      achievedMask: best1StepRaw.achievedMask,
      achievedTraits,
      needsReverser: best1StepRaw.genderCheck === 'same_gender_needs_reverser',
      step: {
        stepNumber: 1,
        parentA: best1StepRaw.a.pal,
        parentB: best1StepRaw.b.pal,
        resultSpeciesId: targetSpeciesId,
        resultSpeciesName: targetSp.name,
        targetTraitsOnChild: achievedTraits,
        genderCheck: best1StepRaw.genderCheck,
        junkTraitCount: best1StepRaw.junkTotal,
        isUniqueCombo: best1StepRaw.isUniqueCombo,
      },
    };
  }

  if (best1Step && best1Step.achievedMask === fullMask && best1Step.cost <= 65) {
    return {
      steps: [best1Step.step],
      routeKind: '1step',
      difficulty: best1Step.cost,
      missingTraits: [],
      needsReverser: best1Step.needsReverser,
      achievedMask: best1Step.achievedMask,
      achievedTraits: best1Step.achievedTraits,
    };
  }

  // --- 2-STEP MEET-IN-THE-MIDDLE SEARCH: (A + B -> Mid) + C -> Target ---
  // Pre-collapse Step 2 partner C options per (midSpecies, candC.mask) by Pareto dominance
  const midToBestCByMask = new Map<
    string,
    Map<number, { candC: PrunedParentCandidate; isUnique: boolean }>
  >();

  const registerMidPartner = (midSp: string, partnerCSp: string, isUnique: boolean) => {
    if (!reachability.directBreedable.has(midSp)) return;
    const poolC = bySpecies.get(partnerCSp);
    if (!poolC || poolC.length === 0) return;

    let maskMap = midToBestCByMask.get(midSp);
    if (!maskMap) {
      maskMap = new Map();
      midToBestCByMask.set(midSp, maskMap);
    }

    for (const candC of poolC) {
      const existing = maskMap.get(candC.mask);
      if (
        !existing ||
        candC.junkCount < existing.candC.junkCount ||
        (candC.junkCount === existing.candC.junkCount &&
          candC.purityScore > existing.candC.purityScore)
      ) {
        maskMap.set(candC.mask, { candC, isUnique });
      }
    }
  };

  for (const r of targetRecipes) {
    registerMidPartner(r.parentA, r.parentB, r.isUniqueCombo);
    if (r.parentB !== r.parentA) {
      registerMidPartner(r.parentB, r.parentA, r.isUniqueCombo);
    }
  }

  let best2StepRaw: {
    cost: number;
    rankScore: number;
    achievedMask: number;
    midMask: number;
    midSpecies: string;
    a: PrunedParentCandidate;
    b: PrunedParentCandidate;
    optC: { candC: PrunedParentCandidate; isUnique: boolean };
    g1: BreedingStep['genderCheck'];
    r1Unique: boolean;
  } | null = null;

  for (const [midSpecies, bestCByMask] of midToBestCByMask.entries()) {
    const rawStep1Recipes = reachability.validDirectPairsByChild.get(midSpecies);
    if (!rawStep1Recipes || rawStep1Recipes.length === 0) continue;

    // On huge saves, prioritize Step 1 recipes where both or one parent carries target traits (<150ms budget)
    let step1Recipes = rawStep1Recipes;
    if (rawStep1Recipes.length > 28) {
      const bothCarriers: BreedingRecipe[] = [];
      const oneCarrier: BreedingRecipe[] = [];
      const cleanOnly: BreedingRecipe[] = [];
      for (const r1 of rawStep1Recipes) {
        const hasA = speciesWithCarriers.has(r1.parentA);
        const hasB = speciesWithCarriers.has(r1.parentB);
        if (hasA && hasB) bothCarriers.push(r1);
        else if (hasA || hasB) oneCarrier.push(r1);
        else cleanOnly.push(r1);
      }
      step1Recipes = [...bothCarriers, ...oneCarrier].slice(0, 22).concat(cleanOnly.slice(0, 6));
    }

    const bestCList = Array.from(bestCByMask.values());

    for (const r1 of step1Recipes) {
      const poolA = bySpecies.get(r1.parentA);
      const poolB = bySpecies.get(r1.parentB);
      if (!poolA || !poolB) continue;

      for (const a of poolA) {
        for (const b of poolB) {
          if (a.pal.instanceId === b.pal.instanceId) continue;

          const g1 = checkGenderPair(a.pal, b.pal);
          if (searchOpts.strictGender && g1 === 'same_gender_needs_reverser') {
            continue;
          }

          const midMask = a.mask | b.mask;
          const g1Penalty =
            g1 === 'valid'
              ? 0
              : g1 === 'same_gender_needs_reverser'
                ? surgery.enabled
                  ? 14
                  : 90
                : 10;

          for (const optC of bestCList) {
            const achievedMask = midMask | optC.candC.mask;
            if (!searchOpts.bestEffort && achievedMask !== fullMask) continue;

            const junkTotal = a.junkCount + b.junkCount + optC.candC.junkCount;
            const cost = 55 + junkTotal * 10 + g1Penalty;
            const rankScore = (maskWeights[achievedMask] ?? 0) * 3 - cost;

            if (
              !best2StepRaw ||
              rankScore > best2StepRaw.rankScore ||
              (rankScore === best2StepRaw.rankScore && cost < best2StepRaw.cost)
            ) {
              best2StepRaw = {
                cost,
                rankScore,
                achievedMask,
                midMask,
                midSpecies,
                a,
                b,
                optC,
                g1,
                r1Unique: r1.isUniqueCombo,
              };
            }
          }
        }
      }
    }
  }

  let best2Step: {
    steps: BreedingStep[];
    cost: number;
    rankScore: number;
    achievedMask: number;
    achievedTraits: string[];
    needsReverser: boolean;
  } | null = null;

  if (best2StepRaw) {
    const { cost, rankScore, achievedMask, midMask, midSpecies, a, b, optC, g1, r1Unique } =
      best2StepRaw;
    const midSp = resolveSpecies(midSpecies);
    // Step 1 ONLY needs to pass traits that Step 2's Partner C does NOT already supply
    // (preserving exact Vampire on Step 1 if Partner C only carries lower-tier Nocturnal).
    const candCCanonicals = new Set(optC.candC.pal.passives.map(canonicalPassiveId));
    let step1Mask = midMask & ~optC.candC.mask;
    for (let i = 0; i < breedRequiredTraits.length; i++) {
      if ((midMask & (1 << i)) === 0) continue;
      if ((optC.candC.mask & (1 << i)) === 0) continue;
      const req = canonicalPassiveId(breedRequiredTraits[i]!);
      if (resolvePassive(req).isNocturnal && !candCCanonicals.has(req)) {
        const abHasExact =
          a.pal.passives.some((p) => canonicalPassiveId(p) === req) ||
          b.pal.passives.some((p) => canonicalPassiveId(p) === req);
        if (abHasExact) {
          step1Mask |= 1 << i;
        }
      }
    }
    const midNeededTraits = resolveConcreteTraitsFromPals(
      breedRequiredTraits,
      step1Mask,
      [a.pal, b.pal],
    );
    const finalNeededTraits = resolveConcreteTraitsFromPals(
      breedRequiredTraits,
      achievedMask,
      [a.pal, b.pal, optC.candC.pal],
    );

    best2Step = {
      cost,
      rankScore,
      achievedMask,
      achievedTraits: finalNeededTraits,
      needsReverser: g1 === 'same_gender_needs_reverser',
      steps: [
        {
          stepNumber: 1,
          parentA: a.pal,
          parentB: b.pal,
          resultSpeciesId: midSpecies,
          resultSpeciesName: midSp.name,
          targetTraitsOnChild: midNeededTraits,
          genderCheck: g1,
          junkTraitCount: a.junkCount + b.junkCount,
          isUniqueCombo: r1Unique,
        },
        {
          stepNumber: 2,
          parentA: {
            syntheticFromStep: 1,
            speciesId: midSpecies,
            speciesName: midSp.name,
            neededTraits: midNeededTraits,
          },
          parentB: optC.candC.pal,
          resultSpeciesId: targetSpeciesId,
          resultSpeciesName: targetSp.name,
          targetTraitsOnChild: finalNeededTraits,
          genderCheck: 'valid', // User selects opposite gender of candC from Step 1 eggs
          junkTraitCount: optC.candC.junkCount,
          isUniqueCombo: optC.isUnique,
        },
      ],
    };
  }

  if (
    best1Step &&
    (!best2Step ||
      best1Step.rankScore > best2Step.rankScore ||
      (best1Step.rankScore === best2Step.rankScore && best1Step.cost <= best2Step.cost))
  ) {
    return {
      steps: [best1Step.step],
      routeKind: '1step',
      difficulty: best1Step.cost,
      missingTraits: [],
      needsReverser: best1Step.needsReverser,
      achievedMask: best1Step.achievedMask,
      achievedTraits: best1Step.achievedTraits,
    };
  }

  if (best2Step) {
    return {
      steps: best2Step.steps,
      routeKind: '2step',
      difficulty: best2Step.cost,
      missingTraits: [],
      needsReverser: best2Step.needsReverser,
      achievedMask: best2Step.achievedMask,
      achievedTraits: best2Step.achievedTraits,
    };
  }

  return {
    steps: [],
    routeKind: 'missing',
    difficulty: 999,
    missingTraits: [],
    needsReverser: false,
    achievedMask: 0,
    achievedTraits: [],
  };
}

/**
 * Searches 1-step breeding routes combining 1 real owned Palbox parent (`parentA`)
 * with 1 wild catchable Pal from user-selected comfortable zones (`parentB: { wildCatch }`).
 * Structurally capped at max 1 wild catch + 1 breeding step; wild Pal contributes 0 guaranteed passives.
 */
function findBestCatchPlusBreedPath(
  targetSpeciesId: string,
  breedRequiredTraits: string[],
  ownedPals: ParsedPal[],
  reachability: ReachabilityIndex,
  prunedIndexCache: Map<string, ReturnType<typeof buildPrunedParentIndex>>,
  searchOpts: {
    bestEffort: boolean;
    traitWeights: number[];
  },
): {
  step: BreedingStep;
  difficulty: number;
  achievedMask: number;
  achievedTraits: string[];
} | null {
  const rawPairs = reachability.catchPlusBreedByChild.get(targetSpeciesId);
  if (!rawPairs || rawPairs.length === 0) return null;

  const fullMask = (1 << breedRequiredTraits.length) - 1;
  const cacheKey = breedRequiredTraits.join('|');
  let pruned = prunedIndexCache.get(cacheKey);
  if (!pruned) {
    pruned = buildPrunedParentIndex(ownedPals, breedRequiredTraits);
    prunedIndexCache.set(cacheKey, pruned);
  }
  const { bySpecies, speciesWithCarriers } = pruned;

  // Budget to <= 24 pairs prioritizing trait carriers & wild (non-alpha) catches (<0.3ms)
  let pairs = rawPairs;
  if (rawPairs.length > 24) {
    const carrierWild: CatchPlusBreedPair[] = [];
    const carrierAlpha: CatchPlusBreedPair[] = [];
    const cleanWild: CatchPlusBreedPair[] = [];
    const cleanAlpha: CatchPlusBreedPair[] = [];
    for (const p of rawPairs) {
      const hasCarrier = speciesWithCarriers.has(p.ownedSpecies);
      const isAlpha = reachability.catchableMap.get(p.wildSpecies)?.kind === 'alpha';
      if (hasCarrier && !isAlpha) carrierWild.push(p);
      else if (hasCarrier) carrierAlpha.push(p);
      else if (!isAlpha) cleanWild.push(p);
      else cleanAlpha.push(p);
    }
    pairs = [...carrierWild, ...carrierAlpha, ...cleanWild, ...cleanAlpha].slice(0, 24);
  }

  const targetSp = resolveSpecies(targetSpeciesId);
  const maskWeights = buildMaskWeightTable(searchOpts.traitWeights);
  let best: {
    step: BreedingStep;
    difficulty: number;
    rankScore: number;
    achievedMask: number;
    achievedTraits: string[];
  } | null = null;

  for (const pair of pairs) {
    const wildInfo = reachability.catchableMap.get(pair.wildSpecies);
    const poolOwned = bySpecies.get(pair.ownedSpecies);
    if (!wildInfo || !poolOwned || poolOwned.length === 0) continue;

    // Evaluate cleanest top 2 owned parents per species
    for (const a of poolOwned.slice(0, 2)) {
      const achievedMask = a.mask; // Wild catch contributes 0 guaranteed passives
      if (!searchOpts.bestEffort && achievedMask !== fullMask) continue;

      const alphaPenalty = wildInfo.kind === 'alpha' ? 10 : 0;
      const timePenalty = wildInfo.availability !== 'both' ? 4 : 0;
      const philBonus = a.hasPhilanthropist ? 4 : 0;
      const cost = 34 + a.junkCount * 12 + alphaPenalty + timePenalty - philBonus;
      const rankScore = (maskWeights[achievedMask] ?? 0) * 3 - cost;

      if (
        !best ||
        rankScore > best.rankScore ||
        (rankScore === best.rankScore && cost < best.difficulty)
      ) {
        const achievedTraits = resolveConcreteTraitsFromPals(breedRequiredTraits, achievedMask, [a.pal]);
        // Always hint the opposite gender whenever parentA's gender is known so the player never wastes a Pal Reverser (even with Surgery ON!)
        const neededGender: 'Male' | 'Female' | undefined =
          a.pal.gender === 'Male'
            ? 'Female'
            : a.pal.gender === 'Female'
              ? 'Male'
              : undefined;

        const wildCatchWithGender: CatchSourceInfo = neededGender
          ? { ...wildInfo, neededGender }
          : wildInfo;

        best = {
          difficulty: cost,
          rankScore,
          achievedMask,
          achievedTraits,
          step: {
            stepNumber: 1,
            parentA: a.pal,
            parentB: { wildCatch: wildCatchWithGender },
            resultSpeciesId: targetSpeciesId,
            resultSpeciesName: targetSp.name,
            targetTraitsOnChild: achievedTraits,
            genderCheck: 'valid',
            junkTraitCount: a.junkCount,
            isUniqueCombo: pair.isUniqueCombo,
          },
        };
      }
    }
  }

  return best
    ? {
        step: best.step,
        difficulty: best.difficulty,
        achievedMask: best.achievedMask,
        achievedTraits: best.achievedTraits,
      }
    : null;
}

/**
 * Generates ROI-ranked Easy Upgrade Opportunities directly from deployed/recommended base workers.
 */
export function computeEasyUpgrades(
  baseResults: BaseOptimizationResult[],
  ownedPals: ParsedPal[],
  options: EasyUpgradeOptions,
): EasyUpgradeOpportunity[] {
  const opportunities: EasyUpgradeOpportunity[] = [];
  const seenWorkerIds = new Set<string>();
  const seenSlotPalIds = new Set<string>();
  const ownedSpeciesCounts = new Map<string, number>();
  const ownedCanonicalTraits = new Set<string>();
  const prunedIndexCache = new Map<string, ReturnType<typeof buildPrunedParentIndex>>();

  for (const p of ownedPals) {
    const spId = resolveSpecies(p.speciesId).id;
    ownedSpeciesCounts.set(spId, (ownedSpeciesCounts.get(spId) ?? 0) + 1);
    for (const rawPid of p.passives) {
      ownedCanonicalTraits.add(canonicalPassiveId(rawPid));
    }
  }

  const isAchievableNow = options.goalProfile === 'achievable_now';
  const strictGender = isAchievableNow && !options.surgery.enabled;
  const reachability = buildReachabilityIndex(ownedPals, strictGender, options.comfortableZoneIds);

  // Pass 1: Fixed-quota base worker slots
  for (const base of baseResults) {
    for (const slot of base.slots) {
      const worker = slot.currentPal ?? slot.recommendedPal;
      const workerScore = slot.currentScore ?? slot.recommendedScore;
      if (!worker || !workerScore) continue;
      if (seenWorkerIds.has(`${base.baseId}:${worker.instanceId}:${slot.role}`)) continue;
      seenWorkerIds.add(`${base.baseId}:${worker.instanceId}:${slot.role}`);
      seenSlotPalIds.add(worker.instanceId);

      const opp = buildUpgradeForSlot(
        base.baseId,
        base.baseName,
        slot,
        worker,
        workerScore,
        ownedPals,
        ownedSpeciesCounts,
        ownedCanonicalTraits,
        reachability,
        prunedIndexCache,
        options,
      );
      if (opp && opp.roiGainPct >= 5) {
        opportunities.push(opp);
      }
    }
  }

  // Pass 2: Quota-free active base workers
  // - Only include workers where the user explicitly indicated WHY the Pal is deployed here
  //   (`hasExplicitReason`), OR workers marked "Blijft hier" (`isProtected`) in `same_species` mode
  //   so Ranch/pinned Pals always keep receiving direct passive/output upgrades without guessing roles.
  for (const base of baseResults) {
    for (const fw of base.freeActiveWorkers ?? []) {
      if (fw.inferredScore.totalScore <= 0) continue;
      if (seenSlotPalIds.has(fw.pal.instanceId)) continue;

      const hasExplicitReason = Boolean(
        fw.hasExplicitReason ||
          (fw.requiredReasons && fw.requiredReasons.length > 0) ||
          (fw.requiredWorkTypes && fw.requiredWorkTypes.length > 0),
      );
      if (!hasExplicitReason && !fw.isProtected) continue;
      if (fw.isProtected && options.mode === 'better_species') continue;
      if (fw.requiredReasons?.includes('breeding_pen') && options.mode === 'better_species') continue;

      const dedupKey = `${base.baseId}:${fw.pal.instanceId}:${fw.inferredRole}`;
      if (seenWorkerIds.has(dedupKey)) continue;
      seenWorkerIds.add(dedupKey);

      const dropLabel = getRanchDropLabel(fw.pal.speciesId);
      const roleShort =
        fw.inferredRole === 'ranch_specific' || fw.inferredRole === 'farming'
          ? dropLabel
            ? `Ranch (${dropLabel})`
            : 'Ranch'
          : fw.inferredRole === 'aura_support'
            ? 'SAN Aura'
            : fw.inferredRole === 'breeding_pen'
              ? 'Breeding Pen'
              : WORK_TYPE_LABELS[fw.inferredRole as WorkType] ?? fw.inferredRole;

      const hasWorkReqs = fw.requiredWorkTypes && fw.requiredWorkTypes.length > 0;
      const baseRolePart = hasWorkReqs
        ? fw.requiredWorkTypes
            .map((wt) => (wt === 'farming' && dropLabel ? `Ranch (${dropLabel})` : WORK_TYPE_LABELS[wt]))
            .join(' + ')
        : roleShort;
      const roleLabel = fw.isProtected ? `${baseRolePart} · Blijft hier` : `${baseRolePart} · Vereist`;

      const opp = buildUpgradeForSlot(
        base.baseId,
        base.baseName,
        {
          role: fw.inferredRole,
          roleLabel,
          desiredTraits: fw.desiredTraits,
          requiredWorkTypes: hasWorkReqs ? fw.requiredWorkTypes : undefined,
        },
        fw.pal,
        fw.inferredScore,
        ownedPals,
        ownedSpeciesCounts,
        ownedCanonicalTraits,
        reachability,
        prunedIndexCache,
        options,
      );
      if (opp && opp.roiGainPct >= 5) {
        opportunities.push(opp);
      }
    }
  }

  // Strict ordering invariant: executable routes ALWAYS sort above missing_trait,
  // then rank by ROI Gain % favoring instant surgery / lower-friction breeding paths.
  opportunities.sort((a, b) => {
    const aExec = a.routeType !== 'missing_trait' ? 1 : 0;
    const bExec = b.routeType !== 'missing_trait' ? 1 : 0;
    if (aExec !== bExec) return bExec - aExec;
    const scoreA = a.roiGainPct - a.estimatedDifficultyScore * 0.15;
    const scoreB = b.roiGainPct - b.estimatedDifficultyScore * 0.15;
    return scoreB - scoreA;
  });

  return opportunities.slice(0, options.maxResults ?? 20);
}

function evaluateCandidatePal(
  pal: ParsedPal,
  profileRole: BaseRoleType,
  activeWorkSet: WorkType[] | undefined,
  nightMode247: boolean,
  customDesiredTraits: string[] | undefined,
): ReturnType<typeof evaluatePalForRole> {
  return activeWorkSet && activeWorkSet.length >= 2
    ? evaluatePalForWorkSet(pal, activeWorkSet, {
        nightMode247,
        customDesiredTraits,
      })
    : evaluatePalForRole(pal, profileRole, {
        nightMode247,
        customDesiredTraits,
      });
}

function buildUpgradeForSlot(
  baseId: string,
  baseName: string,
  slot: Pick<AssignedSlotResult, 'role' | 'roleLabel' | 'desiredTraits'> & {
    requiredWorkTypes?: WorkType[];
  },
  worker: ParsedPal,
  workerScore: ReturnType<typeof evaluatePalForRole>,
  ownedPals: ParsedPal[],
  ownedSpeciesCounts: Map<string, number>,
  ownedCanonicalTraits: ReadonlySet<string>,
  reachability: ReachabilityIndex,
  prunedIndexCache: Map<string, ReturnType<typeof buildPrunedParentIndex>>,
  options: EasyUpgradeOptions,
): EasyUpgradeOpportunity | null {
  const isAchievableNow = options.goalProfile === 'achievable_now';
  const strictGender = isAchievableNow && !options.surgery.enabled;
  const currentSp = resolveSpecies(worker.speciesId);
  const activeWorkSet =
    slot.requiredWorkTypes && slot.requiredWorkTypes.length > 0 ? slot.requiredWorkTypes : undefined;
  const effectiveCustomTraits = slot.desiredTraits ?? options.customDesiredTraits;
  const effectiveOptions: EasyUpgradeOptions =
    effectiveCustomTraits === options.customDesiredTraits
      ? options
      : { ...options, customDesiredTraits: effectiveCustomTraits };

  const candidateTargetSpecies =
    options.mode === 'same_species'
      ? [currentSp.id]
      : pickBetterTargetSpecies(
          worker,
          slot.role,
          ownedSpeciesCounts,
          ownedCanonicalTraits,
          reachability,
          effectiveOptions,
          activeWorkSet,
        );

  const profileRole: BaseRoleType =
    activeWorkSet && activeWorkSet.length > 0
      ? pickPrimaryProfileWorkType(activeWorkSet)
      : slot.role;

  let bestOpp: EasyUpgradeOpportunity | null = null;
  const workerCanonicalPassives = new Set(worker.passives.map(canonicalPassiveId));
  const workerNocturnalId =
    worker.passives.map(canonicalPassiveId).find((cid) => cid === 'Vampire') ??
    worker.passives.map(canonicalPassiveId).find((cid) => resolvePassive(cid).isNocturnal) ??
    null;
  const workerHasNocturnal = Boolean(workerNocturnalId);
  const appliedBooksDetail = formatAppliedBooksDetail(worker);

  const buildInstantSurgeryOpp = (
    targetSp: ReturnType<typeof resolveSpecies>,
    instantTargetTraits: string[],
    surgeryTraitsToApply: string[],
  ): EasyUpgradeOpportunity | null => {
    const missingSurgeryOnly = surgeryTraitsToApply.filter((tid) => {
      const tDef = resolvePassive(tid);
      if (workerCanonicalPassives.has(tDef.id)) return false;
      if (tDef.isNocturnal && workerHasNocturnal) return false;
      return true;
    });
    if (missingSurgeryOnly.length === 0) return null;

    // Preserve the exact nocturnal variant the worker already owns (never claim 'Vampire' if worker holds 'Nocturnal', or vice versa)
    const missingSurgerySet = new Set(missingSurgeryOnly.map(canonicalPassiveId));
    const honestInstantTargetTraits = Array.from(
      new Set(
        instantTargetTraits.map((rawTid) => {
          const cid = canonicalPassiveId(rawTid);
          if (
            resolvePassive(cid).isNocturnal &&
            !missingSurgerySet.has(cid) &&
            workerNocturnalId
          ) {
            return workerNocturnalId;
          }
          return cid;
        }),
      ),
    );

    // Instant surgery operates directly on the existing Pal -> preserves ★ stars AND Applied Books!
    const projectedPal: ParsedPal = { ...worker, passives: honestInstantTargetTraits };
    const projectedBd = evaluateCandidatePal(
      projectedPal,
      profileRole,
      activeWorkSet,
      options.nightMode247,
      effectiveCustomTraits,
    );
    const roiGainPct =
      workerScore.totalScore > 0
        ? Math.round(((projectedBd.totalScore - workerScore.totalScore) / workerScore.totalScore) * 100)
        : projectedBd.efficiencyPct;
    if (roiGainPct < 5) return null;

    const suitComp = buildSuitabilityComparison(worker, projectedPal, slot.role, activeWorkSet);

    return {
      id: `${baseId}:${worker.instanceId}:${targetSp.id}:${options.mode}`,
      mode: options.mode,
      baseId,
      baseName,
      role: slot.role,
      roleLabel: slot.roleLabel,
      currentPal: worker,
      currentScore: workerScore,
      targetSpeciesId: targetSp.id,
      targetSpeciesName: targetSp.name,
      targetTraits: honestInstantTargetTraits,
      projectedScore: projectedBd.totalScore,
      roiGainPct,
      routeType: 'instant_surgery',
      surgeryTraitsToApply: missingSurgeryOnly,
      breedRequiredTraits: [],
      missingFromCollectionTraits: [],
      steps: [],
      estimatedDifficultyScore: 0,
      hasAppliedBooksWarning: false,
      appliedBooksDetail,
      canTransferCondenseStars: false,
      needsPalReverser: false,
      ...suitComp,
    };
  };

  const considerOpp = (opp: EasyUpgradeOpportunity) => {
    const oppUtility = opp.roiGainPct - opp.estimatedDifficultyScore * 0.35;
    const bestUtility = bestOpp
      ? bestOpp.roiGainPct - bestOpp.estimatedDifficultyScore * 0.35
      : -Infinity;

    if (
      !bestOpp ||
      (opp.routeType !== 'missing_trait' && bestOpp.routeType === 'missing_trait') ||
      (opp.routeType !== 'missing_trait' && bestOpp.routeType !== 'missing_trait' && oppUtility > bestUtility) ||
      (opp.routeType === 'missing_trait' && bestOpp.routeType === 'missing_trait' && opp.roiGainPct > bestOpp.roiGainPct)
    ) {
      bestOpp = opp;
    }
  };

  for (const targetSpeciesId of candidateTargetSpecies) {
    const targetSp = resolveSpecies(targetSpeciesId);
    const desiredTargetTraits = isAchievableNow
      ? getAchievableTargetTraits(
          profileRole,
          targetSp.isDark,
          options.nightMode247,
          ownedCanonicalTraits,
          options.surgery,
          effectiveCustomTraits,
        )
      : getEffectiveTargetTraits(
          profileRole,
          targetSp.isDark,
          options.nightMode247,
          effectiveCustomTraits,
        );

    const isSameSpecies = targetSp.id === currentSp.id;
    if (isSameSpecies && desiredTargetTraits.length === 0) continue;

    // Split desired traits into Surgery-solvable vs Breed-required
    const surgeryTraitsToApply: string[] = [];
    const breedRequiredTraits: string[] = [];

    for (const tid of desiredTargetTraits) {
      if (isSurgeryImplantAvailable(tid, options.surgery)) {
        surgeryTraitsToApply.push(tid);
      } else {
        breedRequiredTraits.push(tid);
      }
    }

    const workerBreedMask = getTraitBitmask(worker, breedRequiredTraits).mask;
    const workerOwnedBreedTraits = resolveConcreteTraitsFromPals(
      breedRequiredTraits,
      workerBreedMask,
      [worker],
    );
    const workerAlreadyHasAllBreedTraits =
      popcount(workerBreedMask) === breedRequiredTraits.length;

    // Fast path: existing worker already has all required breed-only traits -> 0-egg Instant Surgery!
    if (isSameSpecies && options.surgery.enabled && workerAlreadyHasAllBreedTraits) {
      const instantOpp = buildInstantSurgeryOpp(targetSp, desiredTargetTraits, surgeryTraitsToApply);
      if (instantOpp) considerOpp(instantOpp);
      continue;
    }

    const traitWeights = computeTraitWeights(breedRequiredTraits, profileRole, options.nightMode247);

    // --- ROUTE OPTION A: Own Palbox Breeding (1-step or 2-step) ---
    const searchResult = findBestBreedingPath(
      targetSp.id,
      breedRequiredTraits,
      ownedPals,
      options.surgery,
      reachability,
      prunedIndexCache,
      {
        bestEffort: isAchievableNow,
        strictGender,
        traitWeights,
      },
    );

    // Use the EXACT concrete traits carried by the selected parents whenever an executable route exists
    const achievedBreedTraits =
      searchResult.routeKind !== 'missing'
        ? searchResult.achievedTraits
        : breedRequiredTraits;

    // Sanity guard (Haalbaar Nu + same_species + Surgery ON): if breeding adds NO new breed traits beyond
    // what the current worker already holds, convert directly to 0-egg Instant Surgery instead of wasting eggs!
    const shouldFallbackToInstantSurgery =
      isAchievableNow &&
      isSameSpecies &&
      options.surgery.enabled &&
      surgeryTraitsToApply.length > 0 &&
      (searchResult.routeKind === 'missing' ||
        achievedBreedTraits.every((tid) => {
          const def = resolvePassive(tid);
          return (
            workerOwnedBreedTraits.includes(def.id) ||
            (def.isNocturnal && workerHasNocturnal)
          );
        }));

    if (shouldFallbackToInstantSurgery) {
      const instantTargetTraits = Array.from(
        new Set([...workerOwnedBreedTraits, ...surgeryTraitsToApply]),
      ).slice(0, 4);
      const instantOpp = buildInstantSurgeryOpp(targetSp, instantTargetTraits, surgeryTraitsToApply);
      if (instantOpp) considerOpp(instantOpp);
    } else if (!(isAchievableNow && searchResult.routeKind === 'missing')) {
      const actualTargetTraits =
        searchResult.routeKind !== 'missing'
          ? Array.from(new Set([...achievedBreedTraits, ...surgeryTraitsToApply])).slice(0, 4)
          : desiredTargetTraits;

      if (!(isSameSpecies && actualTargetTraits.length === 0)) {
        const projectedPal: ParsedPal = {
          ...worker,
          speciesId: targetSp.id,
          condenseRank: isSameSpecies ? worker.condenseRank : 0,
          appliedBooks: {},
          passives: actualTargetTraits,
        };
        const projectedBd = evaluateCandidatePal(
          projectedPal,
          profileRole,
          activeWorkSet,
          options.nightMode247,
          effectiveCustomTraits,
        );
        const roiGainPct =
          workerScore.totalScore > 0
            ? Math.round(((projectedBd.totalScore - workerScore.totalScore) / workerScore.totalScore) * 100)
            : projectedBd.efficiencyPct;

        const hasTraitGain = actualTargetTraits.some((tid) => {
          const def = resolvePassive(tid);
          if (workerCanonicalPassives.has(def.id)) return false;
          if (def.isNocturnal && workerHasNocturnal) return false;
          return true;
        });
        const minRoiThreshold = !isSameSpecies && !hasTraitGain ? 10 : 5;

        if (roiGainPct >= minRoiThreshold) {
          let routeType: UpgradeRouteType;
          if (searchResult.routeKind === 'missing') {
            routeType = 'missing_trait';
          } else if (searchResult.routeKind === '1step') {
            routeType = surgeryTraitsToApply.length > 0 ? 'breed_1step_plus_surgery' : 'breed_1step_pure';
          } else {
            routeType = surgeryTraitsToApply.length > 0 ? 'breed_2step_plus_surgery' : 'breed_2step_pure';
          }

          const missingNames = searchResult.missingTraits.map((id) => resolvePassive(id).name);
          const missingTraitTip =
            missingNames.length > 0
              ? `Niet in je Palbox gevonden: ${missingNames.join(', ')}. Tip: vang wilde Pals met een Yakumo (Partner Skill) of zoek Disposable Implants.`
              : searchResult.routeKind === 'missing'
                ? `Geen directe 1- of 2-staps oudercombinatie in je huidige Palbox voor ${targetSp.name}. Vang 1 exemplaar van ${targetSp.name} om 1-staps upgrades vrij te spelen.`
                : undefined;

          const suitComp = buildSuitabilityComparison(worker, projectedPal, slot.role, activeWorkSet);

          considerOpp({
            id: `${baseId}:${worker.instanceId}:${targetSp.id}:${options.mode}`,
            mode: options.mode,
            baseId,
            baseName,
            role: slot.role,
            roleLabel: slot.roleLabel,
            currentPal: worker,
            currentScore: workerScore,
            targetSpeciesId: targetSp.id,
            targetSpeciesName: targetSp.name,
            targetTraits: actualTargetTraits,
            projectedScore: projectedBd.totalScore,
            roiGainPct,
            routeType,
            surgeryTraitsToApply,
            breedRequiredTraits: achievedBreedTraits,
            missingFromCollectionTraits: searchResult.missingTraits,
            steps: searchResult.steps,
            estimatedDifficultyScore: searchResult.difficulty,
            hasAppliedBooksWarning: Boolean(appliedBooksDetail),
            appliedBooksDetail,
            canTransferCondenseStars: isSameSpecies && worker.condenseRank > 0,
            needsPalReverser: searchResult.needsReverser,
            missingTraitTip,
            ...suitComp,
          });
        }
      }
    }

    // --- ROUTE OPTION B: 1-op-1 Direct Catch (0 eggs) from user-selected comfortable zones ---
    const directCatchInfo = !isSameSpecies ? reachability.catchableMap.get(targetSp.id) : undefined;
    const canEvaluateDirectCatch =
      Boolean(directCatchInfo) && (isAchievableNow || breedRequiredTraits.length === 0);

    if (directCatchInfo && canEvaluateDirectCatch) {
      // Guard: skip direct catch if player ALREADY has a free Palbox/DPS copy of targetSp at least as strong as a clean wild catch
      const cleanWildPal: ParsedPal = {
        ...worker,
        speciesId: targetSp.id,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        appliedBooks: {},
        passives: [],
      };
      const cleanWildScore = evaluateCandidatePal(
        cleanWildPal,
        profileRole,
        activeWorkSet,
        options.nightMode247,
        effectiveCustomTraits,
      ).totalScore;

      const freeCopies = reachability.freePalboxBySpecies.get(targetSp.id) ?? [];
      const hasStrongerFreeCopy = freeCopies.some((fp) => {
        if (fp.instanceId === worker.instanceId) return false;
        const fpScore = evaluateCandidatePal(
          fp,
          profileRole,
          activeWorkSet,
          options.nightMode247,
          effectiveCustomTraits,
        ).totalScore;
        return fpScore >= cleanWildScore;
      });

      if (!hasStrongerFreeCopy) {
        const directCatchTraits = options.surgery.enabled ? surgeryTraitsToApply.slice(0, 4) : [];
        // Preserve worker.workSpeedSoulRank for apples-to-apples comparison with breeding routes (Pal Souls are refundable at Statue of Power)
        const projectedWildPal: ParsedPal = {
          ...cleanWildPal,
          workSpeedSoulRank: worker.workSpeedSoulRank,
          passives: directCatchTraits,
        };
        const projectedWildBd = evaluateCandidatePal(
          projectedWildPal,
          profileRole,
          activeWorkSet,
          options.nightMode247,
          effectiveCustomTraits,
        );
        const wildRoiPct =
          workerScore.totalScore > 0
            ? Math.round(
                ((projectedWildBd.totalScore - workerScore.totalScore) / workerScore.totalScore) * 100,
              )
            : projectedWildBd.efficiencyPct;

        const minWildRoi = directCatchTraits.length === 0 ? 10 : 5;
        if (wildRoiPct >= minWildRoi) {
          const difficulty =
            14 +
            (directCatchInfo.kind === 'alpha' ? 10 : 0) +
            (directCatchInfo.availability !== 'both' ? 4 : 0);
          const suitComp = buildSuitabilityComparison(worker, projectedWildPal, slot.role, activeWorkSet);

          considerOpp({
            id: `${baseId}:${worker.instanceId}:${targetSp.id}:${options.mode}`,
            mode: options.mode,
            baseId,
            baseName,
            role: slot.role,
            roleLabel: slot.roleLabel,
            currentPal: worker,
            currentScore: workerScore,
            targetSpeciesId: targetSp.id,
            targetSpeciesName: targetSp.name,
            targetTraits: directCatchTraits,
            projectedScore: projectedWildBd.totalScore,
            roiGainPct: wildRoiPct,
            routeType:
              directCatchTraits.length > 0 ? 'direct_catch_plus_surgery' : 'direct_catch',
            surgeryTraitsToApply: directCatchTraits,
            breedRequiredTraits: [],
            missingFromCollectionTraits: [],
            steps: [],
            catchSource: directCatchInfo,
            estimatedDifficultyScore: difficulty,
            hasAppliedBooksWarning: Boolean(appliedBooksDetail),
            appliedBooksDetail,
            canTransferCondenseStars: false,
            needsPalReverser: false,
            ...suitComp,
          });
        }
      }
    }

    // --- ROUTE OPTION C: Catch 1 Wild Parent + 1-Step Breed with Owned Palbox Parent ---
    if (reachability.catchPlusBreedByChild.has(targetSp.id)) {
      const catchBreed = findBestCatchPlusBreedPath(
        targetSp.id,
        breedRequiredTraits,
        ownedPals,
        reachability,
        prunedIndexCache,
        {
          bestEffort: isAchievableNow,
          traitWeights,
        },
      );

      if (catchBreed) {
        const cbTraits = Array.from(
          new Set([...catchBreed.achievedTraits, ...surgeryTraitsToApply]),
        ).slice(0, 4);

        // Sanity guard: don't suggest catching + breeding same_species if no new breed traits are gained
        const addsNewBreedTrait = catchBreed.achievedTraits.some((tid) => {
          const def = resolvePassive(tid);
          return !workerOwnedBreedTraits.includes(def.id) && !(def.isNocturnal && workerHasNocturnal);
        });
        const redundantSameSpecies =
          isSameSpecies && (cbTraits.length === 0 || (options.surgery.enabled && !addsNewBreedTrait));

        if (!redundantSameSpecies) {
          const projectedCbPal: ParsedPal = {
            ...worker,
            speciesId: targetSp.id,
            condenseRank: isSameSpecies ? worker.condenseRank : 0,
            appliedBooks: {},
            passives: cbTraits,
          };
          const projectedCbBd = evaluateCandidatePal(
            projectedCbPal,
            profileRole,
            activeWorkSet,
            options.nightMode247,
            effectiveCustomTraits,
          );
          const cbRoiPct =
            workerScore.totalScore > 0
              ? Math.round(
                  ((projectedCbBd.totalScore - workerScore.totalScore) / workerScore.totalScore) * 100,
                )
              : projectedCbBd.efficiencyPct;

          const hasCbTraitGain = cbTraits.some((tid) => {
            const def = resolvePassive(tid);
            if (workerCanonicalPassives.has(def.id)) return false;
            if (def.isNocturnal && workerHasNocturnal) return false;
            return true;
          });
          const minCbRoi = !isSameSpecies && !hasCbTraitGain ? 10 : 5;

          if (cbRoiPct >= minCbRoi) {
            const suitComp = buildSuitabilityComparison(
              worker,
              projectedCbPal,
              slot.role,
              activeWorkSet,
            );
            considerOpp({
              id: `${baseId}:${worker.instanceId}:${targetSp.id}:${options.mode}`,
              mode: options.mode,
              baseId,
              baseName,
              role: slot.role,
              roleLabel: slot.roleLabel,
              currentPal: worker,
              currentScore: workerScore,
              targetSpeciesId: targetSp.id,
              targetSpeciesName: targetSp.name,
              targetTraits: cbTraits,
              projectedScore: projectedCbBd.totalScore,
              roiGainPct: cbRoiPct,
              routeType:
                surgeryTraitsToApply.length > 0
                  ? 'catch_1parent_breed_plus_surgery'
                  : 'catch_1parent_breed_pure',
              surgeryTraitsToApply,
              breedRequiredTraits: catchBreed.achievedTraits,
              missingFromCollectionTraits: [],
              steps: [catchBreed.step],
              estimatedDifficultyScore: catchBreed.difficulty,
              hasAppliedBooksWarning: Boolean(appliedBooksDetail),
              appliedBooksDetail,
              canTransferCondenseStars: isSameSpecies && worker.condenseRank > 0,
              needsPalReverser: false,
              ...suitComp,
            });
          }
        }
      }
    }
  }

  return bestOpp;
}
