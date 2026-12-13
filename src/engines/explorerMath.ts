import { resolveSpecies } from '../data/registry';
import { getBreedingGraph, type BreedingRecipe } from './breedingMath';
import type { ParsedPal } from '../types/palworld';

export interface OwnedSpeciesBucket {
  speciesId: string;
  total: number;
  males: ParsedPal[];
  females: ParsedPal[];
  unknownGender: ParsedPal[];
  all: ParsedPal[];
}

export type OwnedSpeciesIndex = Map<string, OwnedSpeciesBucket>;

function palSortScore(p: ParsedPal): number {
  const ivAvg = p.ivs ? (p.ivs.hp + p.ivs.attack + p.ivs.defense) / 3 : 50;
  return p.condenseRank * 25 + p.level * 1.2 + ivAvg * 0.4 + p.passives.length * 4;
}

/**
 * Indexes owned Pals by resolved speciesId, sorting each gender bucket best-first
 * so breeding recommendations immediately display the most useful Palbox coordinates.
 */
export function buildOwnedSpeciesIndex(pals: ParsedPal[]): OwnedSpeciesIndex {
  const map: OwnedSpeciesIndex = new Map();
  for (const p of pals) {
    const sp = resolveSpecies(p.speciesId);
    let bucket = map.get(sp.id);
    if (!bucket) {
      bucket = { speciesId: sp.id, total: 0, males: [], females: [], unknownGender: [], all: [] };
      map.set(sp.id, bucket);
    }
    bucket.total += 1;
    bucket.all.push(p);
    if (p.gender === 'Male') bucket.males.push(p);
    else if (p.gender === 'Female') bucket.females.push(p);
    else bucket.unknownGender.push(p);
  }

  for (const b of map.values()) {
    b.males.sort((a, c) => palSortScore(c) - palSortScore(a));
    b.females.sort((a, c) => palSortScore(c) - palSortScore(a));
    b.unknownGender.sort((a, c) => palSortScore(c) - palSortScore(a));
    b.all.sort((a, c) => palSortScore(c) - palSortScore(a));
  }
  return map;
}

export type RecipeOwnershipStatus = 'ready' | 'needs_reverser' | 'partial' | 'missing';

export interface EvaluatedBreedingRecipe {
  recipe: BreedingRecipe;
  status: RecipeOwnershipStatus;
  needsPalReverser: boolean;
  ownedA: boolean;
  ownedB: boolean;
  suggestedParentA?: ParsedPal;
  suggestedParentB?: ParsedPal;
}

/**
 * Evaluates whether a breeding recipe can be brewed directly from the player's owned Pals,
 * checking male + female availability and picking concrete Palbox instances with coords.
 */
export function evaluateRecipeOwnership(
  recipe: BreedingRecipe,
  ownedIndex: OwnedSpeciesIndex,
): EvaluatedBreedingRecipe {
  const bA = ownedIndex.get(recipe.parentA);
  const bB = ownedIndex.get(recipe.parentB);

  if (recipe.parentA === recipe.parentB) {
    if (!bA || bA.total === 0) {
      return { recipe, status: 'missing', needsPalReverser: false, ownedA: false, ownedB: false };
    }
    if (bA.males.length > 0 && bA.females.length > 0) {
      return {
        recipe,
        status: 'ready',
        needsPalReverser: false,
        ownedA: true,
        ownedB: true,
        suggestedParentA: bA.males[0],
        suggestedParentB: bA.females[0],
      };
    }
    if (bA.total >= 2) {
      return {
        recipe,
        status: 'needs_reverser',
        needsPalReverser: true,
        ownedA: true,
        ownedB: true,
        suggestedParentA: bA.all[0],
        suggestedParentB: bA.all[1],
      };
    }
    return {
      recipe,
      status: 'partial',
      needsPalReverser: false,
      ownedA: true,
      ownedB: false,
      suggestedParentA: bA.all[0],
    };
  }

  const ownedA = Boolean(bA && bA.total > 0);
  const ownedB = Boolean(bB && bB.total > 0);

  if (!ownedA && !ownedB) {
    return { recipe, status: 'missing', needsPalReverser: false, ownedA: false, ownedB: false };
  }
  if (!ownedA || !ownedB) {
    return {
      recipe,
      status: 'partial',
      needsPalReverser: false,
      ownedA,
      ownedB,
      suggestedParentA: bA?.all[0],
      suggestedParentB: bB?.all[0],
    };
  }

  // Both species owned — check opposite genders
  if (bA!.males.length > 0 && bB!.females.length > 0) {
    return {
      recipe,
      status: 'ready',
      needsPalReverser: false,
      ownedA: true,
      ownedB: true,
      suggestedParentA: bA!.males[0],
      suggestedParentB: bB!.females[0],
    };
  }
  if (bA!.females.length > 0 && bB!.males.length > 0) {
    return {
      recipe,
      status: 'ready',
      needsPalReverser: false,
      ownedA: true,
      ownedB: true,
      suggestedParentA: bA!.females[0],
      suggestedParentB: bB!.males[0],
    };
  }

  // Same gender only -> needs Pal Reverser (or Surgery gender swap)
  return {
    recipe,
    status: 'needs_reverser',
    needsPalReverser: true,
    ownedA: true,
    ownedB: true,
    suggestedParentA: bA!.all[0],
    suggestedParentB: bB!.all[0],
  };
}

export interface TwoStepBreedingPath {
  targetSpeciesId: string;
  intermediateSpeciesId: string;
  step1: EvaluatedBreedingRecipe;
  step2: {
    recipe: BreedingRecipe;
    ownedPartnerSpeciesId: string;
    suggestedPartner?: ParsedPal;
    neededIntermediateGender?: 'Male' | 'Female';
  };
}

/**
 * Finds clean 2-step breeding chains (`Owned A + Owned B -> Mid`, then `Mid + Owned C -> Target`)
 * sorted by fewest Pal Reversers needed and preferring unique/high-relevance intermediates.
 */
export function findTwoStepRecipesForTarget(
  targetSpeciesId: string,
  ownedIndex: OwnedSpeciesIndex,
  limit = 12,
): TwoStepBreedingPath[] {
  if (ownedIndex.size === 0) return [];
  const targetId = resolveSpecies(targetSpeciesId).id;
  const graph = getBreedingGraph();
  const step2Candidates = graph.recipesByChild.get(targetId) ?? [];

  const paths: TwoStepBreedingPath[] = [];
  const seenKey = new Set<string>();

  for (const r2 of step2Candidates) {
    if (r2.parentA === targetId || r2.parentB === targetId) continue;

    // Try both orientations: one parent is already owned, the other is bred in Step 1
    const orientations: Array<{ midId: string; partnerId: string }> = [
      { midId: r2.parentA, partnerId: r2.parentB },
      ...(r2.parentA !== r2.parentB ? [{ midId: r2.parentB, partnerId: r2.parentA }] : []),
    ];

    for (const { midId, partnerId } of orientations) {
      const partnerBucket = ownedIndex.get(partnerId);
      if (!partnerBucket || partnerBucket.total === 0) continue;
      if (ownedIndex.has(midId)) continue; // Already 1-step possible

      const step1Recipes = graph.recipesByChild.get(midId) ?? [];
      let bestStep1: EvaluatedBreedingRecipe | undefined;
      for (const r1 of step1Recipes) {
        if (r1.parentA === midId || r1.parentB === midId) continue;
        const ev1 = evaluateRecipeOwnership(r1, ownedIndex);
        if (ev1.status === 'ready') {
          bestStep1 = ev1;
          break;
        }
        if (ev1.status === 'needs_reverser' && !bestStep1) {
          bestStep1 = ev1;
        }
      }
      if (!bestStep1) continue;

      const dedupeKey = `${midId}|${partnerId}|${bestStep1.recipe.parentA}|${bestStep1.recipe.parentB}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);

      const partnerPal = partnerBucket.all[0];
      const neededIntermediateGender =
        partnerBucket.males.length > 0 && partnerBucket.females.length > 0
          ? undefined
          : partnerBucket.males.length > 0
            ? 'Female'
            : partnerBucket.females.length > 0
              ? 'Male'
              : undefined;

      paths.push({
        targetSpeciesId: targetId,
        intermediateSpeciesId: midId,
        step1: bestStep1,
        step2: {
          recipe: r2,
          ownedPartnerSpeciesId: partnerId,
          suggestedPartner: partnerPal,
          neededIntermediateGender,
        },
      });
    }
  }

  paths.sort((a, b) => {
    const revA = a.step1.needsPalReverser ? 1 : 0;
    const revB = b.step1.needsPalReverser ? 1 : 0;
    if (revA !== revB) return revA - revB;
    const flexA = a.step2.neededIntermediateGender ? 1 : 0;
    const flexB = b.step2.neededIntermediateGender ? 1 : 0;
    if (flexA !== flexB) return flexA - flexB;
    return resolveSpecies(a.intermediateSpeciesId).name.localeCompare(
      resolveSpecies(b.intermediateSpeciesId).name,
    );
  });

  return paths.slice(0, limit);
}

export interface QuickBreedSuggestion {
  targetSpeciesId: string;
  kind: 'one_step' | 'two_step';
  oneStep?: EvaluatedBreedingRecipe;
  twoStep?: TwoStepBreedingPath;
}

/**
 * Finds the easiest 1-step (or fallback 2-step) breeding recipe for a target Pal
 * from the player's owned roster.
 */
export function findQuickBreedSuggestion(
  targetSpeciesId: string,
  ownedIndex: OwnedSpeciesIndex,
): QuickBreedSuggestion | undefined {
  if (ownedIndex.size === 0) return undefined;
  const targetId = resolveSpecies(targetSpeciesId).id;
  const graph = getBreedingGraph();
  const recipes = graph.recipesByChild.get(targetId) ?? [];

  let bestReady: EvaluatedBreedingRecipe | undefined;
  let bestReverser: EvaluatedBreedingRecipe | undefined;

  for (const r of recipes) {
    if (r.parentA === targetId && r.parentB === targetId) continue;
    const ev = evaluateRecipeOwnership(r, ownedIndex);
    if (ev.status === 'ready') {
      if (!bestReady || (r.isUniqueCombo && !bestReady.recipe.isUniqueCombo)) {
        bestReady = ev;
      }
    } else if (ev.status === 'needs_reverser' && !bestReverser) {
      bestReverser = ev;
    }
  }

  if (bestReady) return { targetSpeciesId: targetId, kind: 'one_step', oneStep: bestReady };
  if (bestReverser) return { targetSpeciesId: targetId, kind: 'one_step', oneStep: bestReverser };

  const twoSteps = findTwoStepRecipesForTarget(targetId, ownedIndex, 1);
  if (twoSteps[0]) {
    return { targetSpeciesId: targetId, kind: 'two_step', twoStep: twoSteps[0] };
  }

  return undefined;
}
