import {
  ALL_SPECIES,
  areRanchDropsCompatible,
  canonicalPassiveId,
  isSurgeryImplantAvailable,
  resolvePassive,
  resolveSpecies,
  WORK_TYPE_LABELS,
} from '../data/registry';
import {
  evaluatePalForRole,
  evaluatePalForWorkSet,
  getAchievableTargetTraits,
  getEffectiveTargetTraits,
  pickPrimaryProfileWorkType,
} from './workScore';
import { getBreedingGraph } from './breedingMath';
import type {
  AssignedSlotResult,
  BaseOptimizationResult,
  BaseRoleType,
  BreedingStep,
  EasyUpgradeOpportunity,
  ParsedPal,
  SurgeryConfig,
  UpgradeGoalProfile,
  UpgradeRouteType,
  WorkType,
} from '../types/palworld';

export interface EasyUpgradeOptions {
  mode: 'same_species' | 'better_species';
  goalProfile?: UpgradeGoalProfile;
  nightMode247: boolean;
  surgery: SurgeryConfig;
  customDesiredTraits?: string[];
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

function getTraitBitmask(pal: ParsedPal, requiredTraits: string[]): { mask: number; junkCount: number } {
  const canonicals = pal.passives.map(canonicalPassiveId);
  let mask = 0;
  let matchedCount = 0;

  for (let i = 0; i < requiredTraits.length; i++) {
    const req = requiredTraits[i]!;
    const reqDef = resolvePassive(req);
    const has = canonicals.some((cid) => cid === req || (reqDef.isNocturnal && resolvePassive(cid).isNocturnal));
    if (has) {
      mask |= 1 << i;
      matchedCount += 1;
    }
  }

  // Junk traits = passives on this Pal NOT in requiredTraits (ignoring Philanthropist slightly in scoring)
  const junkCount = Math.max(0, canonicals.length - matchedCount);
  return { mask, junkCount };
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

/**
 * Pareto-prunes a player's Pal collection (up to 1,500+ Pals) down to the cleanest
 * ~150-350 parent candidates per (species, gender, traitBitmask) so 1- & 2-step
 * cross-species search executes in < 30ms.
 */
function buildPrunedParentIndex(
  ownedPals: ParsedPal[],
  breedRequiredTraits: string[],
): {
  bySpecies: Map<string, PrunedParentCandidate[]>;
  traitCarriers: PrunedParentCandidate[];
  ownedRequiredMask: number;
} {
  const groups = new Map<string, PrunedParentCandidate[]>();
  let ownedRequiredMask = 0;

  for (const pal of ownedPals) {
    const sp = resolveSpecies(pal.speciesId);
    const { mask, junkCount } = getTraitBitmask(pal, breedRequiredTraits);
    ownedRequiredMask |= mask;

    const hasPhilanthropist = pal.passives.some((p) => canonicalPassiveId(p) === 'Philanthropist');
    // Clean parents (0 junk traits) dominate polluted parents
    const purityScore = 100 - junkCount * 22 + (hasPhilanthropist ? 8 : 0) + pal.condenseRank;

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
  const traitCarriers: PrunedParentCandidate[] = [];

  for (const list of groups.values()) {
    list.sort((a, b) => b.purityScore - a.purityScore);
    const top = list.slice(0, 2); // Keep cleanest 2 per (species, gender, mask)
    for (const cand of top) {
      const spList = bySpecies.get(cand.speciesId);
      if (spList) spList.push(cand);
      else bySpecies.set(cand.speciesId, [cand]);

      if (cand.mask > 0) {
        traitCarriers.push(cand);
      }
    }
  }

  // Sort trait carriers by bit count desc, then cleanest junk count asc
  traitCarriers.sort((a, b) => {
    const bitsDiff = popcount(b.mask) - popcount(a.mask);
    if (bitsDiff !== 0) return bitsDiff;
    return b.purityScore - a.purityScore;
  });

  return { bySpecies, traitCarriers: traitCarriers.slice(0, 80), ownedRequiredMask };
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
 * Filters out unowned true self-only species (only producible via X + X) so the solver
 * always surfaces real, breedable meta upgrades instead of stalling on unowned raid bosses.
 */
function pickBetterTargetSpecies(
  currentPal: ParsedPal,
  role: BaseRoleType,
  ownedSpeciesCounts: Map<string, number>,
  ownedCanonicalTraits: ReadonlySet<string>,
  options: EasyUpgradeOptions,
  requiredWorkTypes?: WorkType[],
): string[] {
  const activeWorkSet = requiredWorkTypes && requiredWorkTypes.length > 0 ? requiredWorkTypes : null;
  if (!activeWorkSet && (role === 'ranch_specific' || role === 'breeding_pen' || role === 'aura_support')) {
    return [resolveSpecies(currentPal.speciesId).id];
  }

  const graph = getBreedingGraph();
  const currentSp = resolveSpecies(currentPal.speciesId);
  const requiresSameRanchDrop =
    role === 'farming' ||
    role === 'ranch_specific' ||
    Boolean(activeWorkSet?.includes('farming'));
  const scored: Array<{ id: string; score: number; directBreedable: boolean }> = [];

  for (const sp of ALL_SPECIES) {
    if (sp.id === currentSp.id) continue;
    if (sp.isUnknownFallback) continue;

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

    // Skip species that ONLY breed via X + X if the player owns fewer than 2 of them
    const recipes = graph.recipesByChild.get(sp.id) ?? [];
    const hasCrossRecipe = recipes.some((r) => r.parentA !== sp.id || r.parentB !== sp.id);
    if (!hasCrossRecipe && (ownedSpeciesCounts.get(sp.id) ?? 0) < 2) {
      continue;
    }

    const directBreedable = recipes.some(
      (r) =>
        (ownedSpeciesCounts.get(r.parentA) ?? 0) > 0 &&
        (ownedSpeciesCounts.get(r.parentB) ?? 0) > 0 &&
        (r.parentA !== r.parentB || (ownedSpeciesCounts.get(r.parentA) ?? 0) >= 2),
    );

    const evalRole: BaseRoleType =
      activeWorkSet && activeWorkSet.length > 0
        ? pickPrimaryProfileWorkType(activeWorkSet)
        : role;

    // Synthesize an ideal 0-star version (only same-species preserves condense stars) with target traits
    const idealTraits =
      options.goalProfile === 'achievable_now'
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
    scored.push({ id: sp.id, score: bd.totalScore, directBreedable });
  }

  scored.sort((a, b) => b.score - a.score);

  if (options.goalProfile === 'achievable_now') {
    // Prioritize top directly 1-step breedable species from the player's own Palbox + top general candidates
    const directTop = scored.filter((s) => s.directBreedable).slice(0, 8);
    const generalTop = scored.slice(0, 6);
    const combined = new Set<string>();
    for (const s of [...directTop, ...generalTop]) {
      combined.add(s.id);
    }
    return Array.from(combined).slice(0, 12);
  }

  return scored.slice(0, 8).map((s) => s.id);
}

/**
 * Searches 1-step & 2-step collection-aware breeding paths for `targetSpeciesId`
 * carrying `breedRequiredTraits`, returning the lowest-friction route.
 */
function findBestBreedingPath(
  targetSpeciesId: string,
  breedRequiredTraits: string[],
  ownedPals: ParsedPal[],
  surgery: SurgeryConfig,
  prunedIndexCache?: Map<string, ReturnType<typeof buildPrunedParentIndex>>,
): {
  steps: BreedingStep[];
  routeKind: '1step' | '2step' | 'missing';
  difficulty: number;
  missingTraits: string[];
  needsReverser: boolean;
} {
  const fullMask = (1 << breedRequiredTraits.length) - 1;
  const cacheKey = breedRequiredTraits.join('|');
  let pruned = prunedIndexCache?.get(cacheKey);
  if (!pruned) {
    pruned = buildPrunedParentIndex(ownedPals, breedRequiredTraits);
    prunedIndexCache?.set(cacheKey, pruned);
  }
  const { bySpecies, traitCarriers, ownedRequiredMask } = pruned;

  // Check if any breed-required trait does not exist anywhere in the player's collection
  const missingTraits: string[] = [];
  for (let i = 0; i < breedRequiredTraits.length; i++) {
    if ((ownedRequiredMask & (1 << i)) === 0) {
      missingTraits.push(breedRequiredTraits[i]!);
    }
  }
  if (missingTraits.length > 0) {
    return {
      steps: [],
      routeKind: 'missing',
      difficulty: 999,
      missingTraits,
      needsReverser: false,
    };
  }

  const graph = getBreedingGraph();
  const targetRecipes = graph.recipesByChild.get(targetSpeciesId) ?? [];
  const targetSp = resolveSpecies(targetSpeciesId);

  // --- 1-STEP DIRECT SEARCH: Parent A + Parent B -> Target ---
  let best1Step: { step: BreedingStep; cost: number; needsReverser: boolean } | null = null;

  for (const recipe of targetRecipes) {
    const poolA = bySpecies.get(recipe.parentA);
    const poolB = bySpecies.get(recipe.parentB);
    if (!poolA || !poolB) continue;

    for (const a of poolA) {
      for (const b of poolB) {
        if (a.pal.instanceId === b.pal.instanceId) continue;
        if ((a.mask | b.mask) !== fullMask) continue;

        const genderCheck = checkGenderPair(a.pal, b.pal);
        // Same-gender is only usable if Surgery Table (Pal Reverser) is enabled; otherwise heavily penalized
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
        const sameSpeciesBonus = recipe.parentA === targetSpeciesId && recipe.parentB === targetSpeciesId ? 4 : 0;
        const cost = 20 + junkTotal * 12 + genderPenalty - philBonus - sameSpeciesBonus;

        if (!best1Step || cost < best1Step.cost) {
          best1Step = {
            cost,
            needsReverser: genderCheck === 'same_gender_needs_reverser',
            step: {
              stepNumber: 1,
              parentA: a.pal,
              parentB: b.pal,
              resultSpeciesId: targetSpeciesId,
              resultSpeciesName: targetSp.name,
              targetTraitsOnChild: breedRequiredTraits,
              genderCheck,
              junkTraitCount: junkTotal,
              isUniqueCombo: recipe.isUniqueCombo,
            },
          };
        }
      }
    }
  }

  if (best1Step && best1Step.cost <= 65) {
    return {
      steps: [best1Step.step],
      routeKind: '1step',
      difficulty: best1Step.cost,
      missingTraits: [],
      needsReverser: best1Step.needsReverser,
    };
  }

  // --- 2-STEP MEET-IN-THE-MIDDLE SEARCH: (A + B -> Mid) + C -> Target ---
  // Build lookup: MidSpecies -> list of (C_species, isUnique) that breed Target
  const midToPartnerC = new Map<string, Array<{ partnerSpecies: string; isUnique: boolean }>>();
  for (const r of targetRecipes) {
    const listA = midToPartnerC.get(r.parentA) ?? [];
    listA.push({ partnerSpecies: r.parentB, isUnique: r.isUniqueCombo });
    midToPartnerC.set(r.parentA, listA);

    if (r.parentB !== r.parentA) {
      const listB = midToPartnerC.get(r.parentB) ?? [];
      listB.push({ partnerSpecies: r.parentA, isUnique: r.isUniqueCombo });
      midToPartnerC.set(r.parentB, listB);
    }
  }

  let best2Step: { steps: BreedingStep[]; cost: number; needsReverser: boolean } | null = null;

  // When breedRequiredTraits is empty (e.g. better_species where all 4 traits are Surgery-solvable),
  // seed Step 1 from the cleanest owned parent per species instead of an empty traitCarriers list!
  const step1Seeds: PrunedParentCandidate[] =
    fullMask > 0
      ? traitCarriers
      : Array.from(bySpecies.values())
          .map((list) => [...list].sort((a, b) => b.purityScore - a.purityScore)[0])
          .filter((c): c is PrunedParentCandidate => Boolean(c))
          .slice(0, 60);

  // Iterate over owned seed parents as Parent A of Step 1
  for (const carrierA of step1Seeds) {
    const step1Recipes = graph.recipesByParent.get(carrierA.speciesId);
    if (!step1Recipes) continue;

    for (const r1 of step1Recipes) {
      const midSpecies = r1.child;
      const step2Options = midToPartnerC.get(midSpecies);
      if (!step2Options) continue;

      const partnerBSpecies = r1.parentA === carrierA.speciesId ? r1.parentB : r1.parentA;
      const poolB = bySpecies.get(partnerBSpecies);
      if (!poolB || poolB.length === 0) continue;

      // Pick cleanest B for Step 1 (preferring opposite gender + remaining traits)
      for (const candB of poolB.slice(0, 3)) {
        if (candB.pal.instanceId === carrierA.pal.instanceId) continue;
        const midMask = carrierA.mask | candB.mask;
        if (fullMask > 0 && midMask === 0) continue;

        const g1 = checkGenderPair(carrierA.pal, candB.pal);
        const g1Penalty = g1 === 'valid' ? 0 : surgery.enabled ? 14 : 90;

        for (const opt2 of step2Options) {
          const poolC = bySpecies.get(opt2.partnerSpecies);
          if (!poolC) continue;

          for (const candC of poolC.slice(0, 3)) {
            if ((midMask | candC.mask) !== fullMask) continue;

            const junkTotal = carrierA.junkCount + candB.junkCount + candC.junkCount;
            const cost = 55 + junkTotal * 10 + g1Penalty;

            if (!best2Step || cost < best2Step.cost) {
              const midSp = resolveSpecies(midSpecies);
              const midNeededTraits = breedRequiredTraits.filter((_, i) => (midMask & (1 << i)) !== 0);

              best2Step = {
                cost,
                needsReverser: g1 === 'same_gender_needs_reverser',
                steps: [
                  {
                    stepNumber: 1,
                    parentA: carrierA.pal,
                    parentB: candB.pal,
                    resultSpeciesId: midSpecies,
                    resultSpeciesName: midSp.name,
                    targetTraitsOnChild: midNeededTraits,
                    genderCheck: g1,
                    junkTraitCount: carrierA.junkCount + candB.junkCount,
                    isUniqueCombo: r1.isUniqueCombo,
                  },
                  {
                    stepNumber: 2,
                    parentA: {
                      syntheticFromStep: 1,
                      speciesId: midSpecies,
                      speciesName: midSp.name,
                      neededTraits: midNeededTraits,
                    },
                    parentB: candC.pal,
                    resultSpeciesId: targetSpeciesId,
                    resultSpeciesName: targetSp.name,
                    targetTraitsOnChild: breedRequiredTraits,
                    genderCheck: 'valid', // User selects opposite gender of candC from Step 1 eggs
                    junkTraitCount: candC.junkCount,
                    isUniqueCombo: opt2.isUnique,
                  },
                ],
              };
            }
          }
        }
      }
    }
  }

  if (best1Step && (!best2Step || best1Step.cost <= best2Step.cost)) {
    return {
      steps: [best1Step.step],
      routeKind: '1step',
      difficulty: best1Step.cost,
      missingTraits: [],
      needsReverser: best1Step.needsReverser,
    };
  }

  if (best2Step) {
    return {
      steps: best2Step.steps,
      routeKind: '2step',
      difficulty: best2Step.cost,
      missingTraits: [],
      needsReverser: best2Step.needsReverser,
    };
  }

  return {
    steps: [],
    routeKind: 'missing',
    difficulty: 999,
    missingTraits: [],
    needsReverser: false,
  };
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
        prunedIndexCache,
        options,
      );
      if (opp && opp.roiGainPct >= 5) {
        opportunities.push(opp);
      }
    }
  }

  // Pass 2: Quota-free active base workers (inferred strongest work role + base.defaultWorkTraits)
  for (const base of baseResults) {
    for (const fw of base.freeActiveWorkers ?? []) {
      if (fw.inferredScore.totalScore <= 0) continue;
      if (seenSlotPalIds.has(fw.pal.instanceId)) continue;
      const dedupKey = `${base.baseId}:${fw.pal.instanceId}:${fw.inferredRole}`;
      if (seenWorkerIds.has(dedupKey)) continue;
      seenWorkerIds.add(dedupKey);

      const roleShort =
        fw.inferredRole === 'ranch_specific' || fw.inferredRole === 'farming'
          ? 'Ranch'
          : fw.inferredRole === 'aura_support'
            ? 'SAN Aura'
            : fw.inferredRole === 'breeding_pen'
              ? 'Breeding'
              : WORK_TYPE_LABELS[fw.inferredRole as WorkType] ?? fw.inferredRole;

      const hasCustomReqs = fw.requiredWorkTypes && fw.requiredWorkTypes.length > 0;
      const roleLabel = hasCustomReqs
        ? `${fw.requiredWorkTypes.map((wt) => WORK_TYPE_LABELS[wt]).join(' + ')} · Vereist`
        : `${roleShort} · Vrij actief`;

      const opp = buildUpgradeForSlot(
        base.baseId,
        base.baseName,
        {
          role: fw.inferredRole,
          roleLabel,
          desiredTraits: fw.desiredTraits,
          requiredWorkTypes: hasCustomReqs ? fw.requiredWorkTypes : undefined,
        },
        fw.pal,
        fw.inferredScore,
        ownedPals,
        ownedSpeciesCounts,
        ownedCanonicalTraits,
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
  prunedIndexCache: Map<string, ReturnType<typeof buildPrunedParentIndex>>,
  options: EasyUpgradeOptions,
): EasyUpgradeOpportunity | null {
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
          effectiveOptions,
          activeWorkSet,
        );

  const profileRole: BaseRoleType =
    activeWorkSet && activeWorkSet.length > 0
      ? pickPrimaryProfileWorkType(activeWorkSet)
      : slot.role;

  let bestOpp: EasyUpgradeOpportunity | null = null;

  for (const targetSpeciesId of candidateTargetSpecies) {
    const targetSp = resolveSpecies(targetSpeciesId);
    const targetTraits =
      options.goalProfile === 'achievable_now'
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

    // Evaluate projected worker (same species preserves ★ condense stars via condensing old into new!)
    const isSameSpecies = targetSp.id === currentSp.id;
    if (isSameSpecies && targetTraits.length === 0) continue;
    const synthTarget: ParsedPal = {
      ...worker,
      speciesId: targetSp.id,
      condenseRank: isSameSpecies ? worker.condenseRank : 0,
      appliedBooks: isSameSpecies ? {} : {}, // New bred Pal doesn't carry old applied books unless Surgery is used
      passives: targetTraits,
    };

    // Split traits into Surgery-solvable vs Breed-required
    const surgeryTraitsToApply: string[] = [];
    const breedRequiredTraits: string[] = [];

    for (const tid of targetTraits) {
      const canUseSurgery = isSurgeryImplantAvailable(tid, options.surgery);
      if (canUseSurgery) {
        surgeryTraitsToApply.push(tid);
      } else {
        breedRequiredTraits.push(tid);
      }
    }

    // Check if the CURRENT Pal already holds all breed-required traits (e.g. already has Remarkable Craftsmanship)
    const workerCanonicalPassives = new Set(worker.passives.map(canonicalPassiveId));
    const workerAlreadyHasBreedTraits = breedRequiredTraits.every((tid) => {
      const def = resolvePassive(tid);
      return (
        workerCanonicalPassives.has(def.id) ||
        (def.isNocturnal && worker.passives.some((p) => resolvePassive(p).isNocturnal))
      );
    });

    const isInstantSurgery = isSameSpecies && options.surgery.enabled && workerAlreadyHasBreedTraits;

    // If instant surgery, old Applied Books ARE preserved because we operate directly on the existing Pal!
    const projectedPalForEval: ParsedPal = isInstantSurgery
      ? { ...worker, passives: targetTraits }
      : synthTarget;

    const projectedBd =
      activeWorkSet && activeWorkSet.length >= 2
        ? evaluatePalForWorkSet(projectedPalForEval, activeWorkSet, {
            nightMode247: options.nightMode247,
            customDesiredTraits: effectiveCustomTraits,
          })
        : evaluatePalForRole(projectedPalForEval, profileRole, {
            nightMode247: options.nightMode247,
            customDesiredTraits: effectiveCustomTraits,
          });

    const roiGainPct =
      workerScore.totalScore > 0
        ? Math.round(((projectedBd.totalScore - workerScore.totalScore) / workerScore.totalScore) * 100)
        : projectedBd.efficiencyPct;

    if (roiGainPct < 5) continue;

    const appliedBooksDetail = formatAppliedBooksDetail(worker);
    const hasAppliedBooksWarning = !isInstantSurgery && Boolean(appliedBooksDetail);

    if (isInstantSurgery) {
      const workerHasNocturnal = worker.passives.some((p) => resolvePassive(p).isNocturnal);
      const missingSurgeryOnly = surgeryTraitsToApply.filter((tid) => {
        const tDef = resolvePassive(tid);
        if (workerCanonicalPassives.has(tDef.id)) return false;
        if (tDef.isNocturnal && workerHasNocturnal) return false;
        return true;
      });
      if (missingSurgeryOnly.length === 0) continue;
      const opp: EasyUpgradeOpportunity = {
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
        targetTraits,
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
      };
      if (!bestOpp || opp.roiGainPct > bestOpp.roiGainPct) bestOpp = opp;
      continue;
    }

    // Need breeding for either target species OR breed-required Rainbow traits
    const searchResult = findBestBreedingPath(
      targetSp.id,
      breedRequiredTraits,
      ownedPals,
      options.surgery,
      prunedIndexCache,
    );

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

    const opp: EasyUpgradeOpportunity = {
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
      targetTraits,
      projectedScore: projectedBd.totalScore,
      roiGainPct,
      routeType,
      surgeryTraitsToApply,
      breedRequiredTraits,
      missingFromCollectionTraits: searchResult.missingTraits,
      steps: searchResult.steps,
      estimatedDifficultyScore: searchResult.difficulty,
      hasAppliedBooksWarning,
      appliedBooksDetail,
      canTransferCondenseStars: isSameSpecies && worker.condenseRank > 0,
      needsPalReverser: searchResult.needsReverser,
      missingTraitTip,
    };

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
  }

  return bestOpp;
}
