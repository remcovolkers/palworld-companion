import { canonicalPassiveId, resolvePassive, resolveSpecies } from '../data/registry';
import { buildOwnedSpeciesIndex, type OwnedSpeciesIndex } from './explorerMath';
import type {
  ActiveBreedingPen,
  ActiveBreedingPenStep,
  DesiredGender,
  EasyUpgradeOpportunity,
  EggLocationCounts,
  EggsBySpeciesMap,
  ParsedPal,
} from '../types/palworld';

export const MIN_EGG_GOAL = 1;
export const MAX_EGG_GOAL = 999;

export const EGG_GOAL_PRESETS: Array<{ value: number; label: string; hint?: string }> = [
  { value: 1, label: '1' },
  { value: 4, label: '4', hint: '1★' },
  { value: 10, label: '10' },
  { value: 20, label: '20', hint: '2★' },
  { value: 52, label: '52', hint: '3★' },
  { value: 116, label: '116', hint: '4★' },
];

export const POPULAR_DESIRED_PASSIVE_IDS: string[] = [
  'CraftSpeed_up3',          // Remarkable Craftsmanship
  'CraftSpeed_up2',          // Artisan
  'PAL_CorporateSlave',      // Work Slave
  'CraftSpeed_up1',          // Serious
  'Nocturnal',               // Nocturnal
  'Vampiric',                // Vampiric
  'PAL_Sanity_Down_2',       // Workaholic
  'HeartOfTheImmovableKing', // Heart of the Immovable King
  'MoveSpeed_up_3',          // Swift
  'MoveSpeed_up_2',          // Runner
  'Legend',                  // Legend
  'DemonGod',                // Demon God
  'PAL_ALLAttack_up2',       // Musclehead
  'CoolTimeReduction_up2',   // Serenity
  'PAL_ALLAttack_up1',       // Ferocious
  'Deffence_up3',            // Diamond Body
  'Philanthropist',          // Philanthropist
];

export function clampEggGoal(value: number): number {
  if (!Number.isFinite(value)) return MIN_EGG_GOAL;
  return Math.max(MIN_EGG_GOAL, Math.min(MAX_EGG_GOAL, Math.round(value)));
}

function makePenId(speciesId: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `pen_${Date.now()}_${rand}_${speciesId}`;
}

function getBaselineIds(speciesId: string, ownedPals: ParsedPal[]): string[] {
  const targetId = resolveSpecies(speciesId).id;
  return ownedPals
    .filter((p) => resolveSpecies(p.speciesId).id === targetId)
    .map((p) => p.instanceId);
}

export function createOneStepPen(params: {
  parentASpeciesId: string;
  parentBSpeciesId: string;
  childSpeciesId: string;
  ownedPals: ParsedPal[];
  parentA?: ParsedPal;
  parentB?: ParsedPal;
  isUniqueCombo?: boolean;
  needsPalReverser?: boolean;
  targetEggCount?: number;
  desiredPassives?: string[];
  desiredGender?: DesiredGender;
  label?: string;
}): ActiveBreedingPen {
  const childId = resolveSpecies(params.childSpeciesId).id;
  const pAId = resolveSpecies(params.parentASpeciesId).id;
  const pBId = resolveSpecies(params.parentBSpeciesId).id;

  return {
    id: makePenId(childId),
    createdAt: new Date().toISOString(),
    label: params.label,
    finalTargetSpeciesId: childId,
    currentStepIndex: 0,
    targetEggCount: clampEggGoal(params.targetEggCount ?? 1),
    desiredGender: params.desiredGender ?? 'any',
    desiredPassives: (params.desiredPassives ?? []).map((p) => canonicalPassiveId(p)),
    baselineInstanceIds: getBaselineIds(childId, params.ownedPals),
    steps: [
      {
        parentASpeciesId: pAId,
        parentBSpeciesId: pBId,
        childSpeciesId: childId,
        parentAInstanceId: params.parentA?.instanceId,
        parentBInstanceId: params.parentB?.instanceId,
        parentACoord: params.parentA?.location.label,
        parentBCoord: params.parentB?.location.label,
        isUniqueCombo: params.isUniqueCombo,
        needsPalReverser: params.needsPalReverser,
      },
    ],
  };
}

export function createTwoStepPen(params: {
  step1ParentAId: string;
  step1ParentBId: string;
  intermediateSpeciesId: string;
  step2PartnerId: string;
  finalSpeciesId: string;
  ownedPals: ParsedPal[];
  step1ParentA?: ParsedPal;
  step1ParentB?: ParsedPal;
  step2Partner?: ParsedPal;
  step1NeedsReverser?: boolean;
  neededIntermediateGender?: DesiredGender;
  targetEggCount?: number;
  desiredPassives?: string[];
  label?: string;
}): ActiveBreedingPen {
  const midId = resolveSpecies(params.intermediateSpeciesId).id;
  const finalId = resolveSpecies(params.finalSpeciesId).id;
  const s1A = resolveSpecies(params.step1ParentAId).id;
  const s1B = resolveSpecies(params.step1ParentBId).id;
  const s2Partner = resolveSpecies(params.step2PartnerId).id;

  const steps: ActiveBreedingPenStep[] = [
    {
      parentASpeciesId: s1A,
      parentBSpeciesId: s1B,
      childSpeciesId: midId,
      parentAInstanceId: params.step1ParentA?.instanceId,
      parentBInstanceId: params.step1ParentB?.instanceId,
      parentACoord: params.step1ParentA?.location.label,
      parentBCoord: params.step1ParentB?.location.label,
      needsPalReverser: params.step1NeedsReverser,
    },
    {
      parentASpeciesId: midId,
      parentBSpeciesId: s2Partner,
      childSpeciesId: finalId,
      parentBInstanceId: params.step2Partner?.instanceId,
      parentBCoord: params.step2Partner?.location.label,
    },
  ];

  return {
    id: makePenId(finalId),
    createdAt: new Date().toISOString(),
    label: params.label,
    finalTargetSpeciesId: finalId,
    currentStepIndex: 0,
    targetEggCount: clampEggGoal(params.targetEggCount ?? 1),
    desiredGender: params.neededIntermediateGender ?? 'any',
    desiredPassives: (params.desiredPassives ?? []).map((p) => canonicalPassiveId(p)),
    baselineInstanceIds: getBaselineIds(midId, params.ownedPals),
    steps,
  };
}

/**
 * Converts an Easy Upgrade Opportunity (1-step or 2-step) straight into an ActiveBreedingPen.
 */
export function createPenFromUpgradeOpportunity(
  opp: EasyUpgradeOpportunity,
  ownedPals: ParsedPal[],
): ActiveBreedingPen | null {
  if (opp.steps.length === 0) return null;

  const extractStepParent = (
    p: EasyUpgradeOpportunity['steps'][number]['parentA'] | EasyUpgradeOpportunity['steps'][number]['parentB'],
  ): { speciesId: string; pal?: ParsedPal } => {
    if ('instanceId' in p) {
      return { speciesId: resolveSpecies(p.speciesId).id, pal: p };
    }
    if ('syntheticFromStep' in p) {
      return { speciesId: resolveSpecies(p.speciesId).id };
    }
    return { speciesId: resolveSpecies(p.wildCatch.speciesId).id };
  };

  if (opp.steps.length === 1) {
    const s = opp.steps[0]!;
    const pA = extractStepParent(s.parentA);
    const pB = extractStepParent(s.parentB);
    return createOneStepPen({
      parentASpeciesId: pA.speciesId,
      parentBSpeciesId: pB.speciesId,
      childSpeciesId: s.resultSpeciesId,
      ownedPals,
      parentA: pA.pal,
      parentB: pB.pal,
      isUniqueCombo: s.isUniqueCombo,
      needsPalReverser: s.genderCheck === 'same_gender_needs_reverser',
      desiredPassives: opp.breedRequiredTraits,
      label: `${opp.baseName} · ${opp.roleLabel}`,
    });
  }

  const s1 = opp.steps[0]!;
  const s2 = opp.steps[1]!;
  const s1A = extractStepParent(s1.parentA);
  const s1B = extractStepParent(s1.parentB);
  const s2A = extractStepParent(s2.parentA);
  const s2B = extractStepParent(s2.parentB);
  const midId = resolveSpecies(s1.resultSpeciesId).id;
  const step2Partner = s2A.speciesId === midId ? s2B : s2A;

  return createTwoStepPen({
    step1ParentAId: s1A.speciesId,
    step1ParentBId: s1B.speciesId,
    intermediateSpeciesId: midId,
    step2PartnerId: step2Partner.speciesId,
    finalSpeciesId: s2.resultSpeciesId,
    ownedPals,
    step1ParentA: s1A.pal,
    step1ParentB: s1B.pal,
    step2Partner: step2Partner.pal,
    step1NeedsReverser: s1.genderCheck === 'same_gender_needs_reverser',
    desiredPassives: opp.breedRequiredTraits,
    label: `${opp.baseName} · ${opp.roleLabel}`,
  });
}

export function buildStep2TransitionPatch(
  pen: ActiveBreedingPen,
  ownedPals: ParsedPal[],
): Partial<ActiveBreedingPen> {
  if (pen.steps.length < 2) return {};
  const step2 = pen.steps[1]!;
  return {
    currentStepIndex: 1,
    desiredGender: 'any',
    baselineInstanceIds: getBaselineIds(step2.childSpeciesId, ownedPals),
  };
}

export interface EvaluatedHatchPal {
  pal: ParsedPal;
  isNew: boolean;
  matchedPassives: string[];
  missingPassives: string[];
  genderOk: boolean;
  passivesOk: boolean;
  meetsCriteria: boolean;
  qualifiesForGoal: boolean;
  ivAvg: number | null;
}

export interface ActivePenEvaluation {
  pen: ActiveBreedingPen;
  activeStep: ActiveBreedingPenStep;
  isTwoStep: boolean;
  stepNumber: 1 | 2;
  targetEggCount: number;
  qualifyingNewCount: number;
  remainingEggs: number;
  progressPct: number;
  isStepComplete: boolean;
  canAdvanceToStep2: boolean;
  isFinalComplete: boolean;
  liveEggs?: EggLocationCounts;
  candidates: EvaluatedHatchPal[];
  newHatchesCount: number;
  parentPassiveSuggestions: Array<{ passiveId: string; onParentA: boolean; onParentB: boolean }>;
  liveParentA?: ParsedPal;
  liveParentB?: ParsedPal;
}

export function evaluateActivePen(
  pen: ActiveBreedingPen,
  ownedPals: ParsedPal[],
  eggsBySpecies?: EggsBySpeciesMap,
  precomputedIndex?: OwnedSpeciesIndex,
): ActivePenEvaluation {
  const ownedIndex = precomputedIndex ?? buildOwnedSpeciesIndex(ownedPals);
  const safeIdx = Math.min(Math.max(0, pen.currentStepIndex), Math.max(0, pen.steps.length - 1));
  const activeStep = pen.steps[safeIdx] ?? pen.steps[0]!;
  const isTwoStep = pen.steps.length >= 2;
  const stepNumber: 1 | 2 = safeIdx === 1 ? 2 : 1;

  const childId = resolveSpecies(activeStep.childSpeciesId).id;
  const childBucket = ownedIndex.get(childId);
  const childPals = childBucket?.all ?? [];
  const baselineSet = new Set(pen.baselineInstanceIds);
  const desiredPassives = pen.desiredPassives.map((p) => canonicalPassiveId(p));

  const candidates: EvaluatedHatchPal[] = childPals.map((pal) => {
    const isNew = !baselineSet.has(pal.instanceId);
    const palPassivesCanonical = pal.passives.map((p) => canonicalPassiveId(p));
    const matchedPassives = desiredPassives.filter((req) => palPassivesCanonical.includes(req));
    const missingPassives = desiredPassives.filter((req) => !palPassivesCanonical.includes(req));
    const passivesOk = missingPassives.length === 0;
    const genderOk =
      pen.desiredGender === 'any' || pal.gender === pen.desiredGender;
    const meetsCriteria = passivesOk && genderOk;
    const qualifiesForGoal = meetsCriteria && isNew;
    const ivAvg = pal.ivs
      ? Math.round((pal.ivs.hp + pal.ivs.attack + pal.ivs.defense) / 3)
      : null;

    return {
      pal,
      isNew,
      matchedPassives,
      missingPassives,
      genderOk,
      passivesOk,
      meetsCriteria,
      qualifiesForGoal,
      ivAvg,
    };
  });

  candidates.sort((a, b) => {
    if (a.qualifiesForGoal !== b.qualifiesForGoal) return a.qualifiesForGoal ? -1 : 1;
    if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
    if (a.matchedPassives.length !== b.matchedPassives.length) {
      return b.matchedPassives.length - a.matchedPassives.length;
    }
    if (a.genderOk !== b.genderOk) return a.genderOk ? -1 : 1;
    return (b.ivAvg ?? -1) - (a.ivAvg ?? -1) || a.pal.level - b.pal.level;
  });

  // For Step 1 of a 2-step pen, goal is 1 matching intermediate Pal; Step 2 (or 1-step) uses targetEggCount
  const effectiveGoal = isTwoStep && stepNumber === 1 ? 1 : clampEggGoal(pen.targetEggCount);
  const qualifyingNewCount = candidates.filter((c) => c.qualifiesForGoal).length;
  const newHatchesCount = candidates.filter((c) => c.isNew).length;
  const isStepComplete = qualifyingNewCount >= effectiveGoal;
  const remainingEggs = Math.max(0, effectiveGoal - qualifyingNewCount);
  const progressPct = Math.min(100, Math.round((qualifyingNewCount / Math.max(1, effectiveGoal)) * 100));

  const canAdvanceToStep2 = isTwoStep && stepNumber === 1 && isStepComplete;
  const isFinalComplete = (!isTwoStep || stepNumber === 2) && isStepComplete;

  // Live egg counts (spoiler-free!) for active step child
  let liveEggs: EggLocationCounts | undefined;
  if (eggsBySpecies) {
    const exact = eggsBySpecies[childId];
    if (exact) {
      liveEggs = exact;
    } else {
      const lowerKey = childId.toLowerCase();
      for (const [k, v] of Object.entries(eggsBySpecies)) {
        if (k.toLowerCase() === lowerKey) {
          liveEggs = v;
          break;
        }
      }
    }
  }

  // Live parent resolution (exact instance if still exists, else best owned of species)
  const palById = new Map(ownedPals.map((p) => [p.instanceId, p]));
  const pABucket = ownedIndex.get(resolveSpecies(activeStep.parentASpeciesId).id);
  const pBBucket = ownedIndex.get(resolveSpecies(activeStep.parentBSpeciesId).id);
  const liveParentA =
    (activeStep.parentAInstanceId ? palById.get(activeStep.parentAInstanceId) : undefined) ??
    pABucket?.all[0];
  const liveParentB =
    (activeStep.parentBInstanceId ? palById.get(activeStep.parentBInstanceId) : undefined) ??
    pBBucket?.all[0];

  // Collect passive suggestions present on Parent A and Parent B
  const pASet = new Set<string>();
  const pBSet = new Set<string>();
  for (const p of pABucket?.all ?? []) {
    for (const pid of p.passives) pASet.add(canonicalPassiveId(pid));
  }
  for (const p of pBBucket?.all ?? []) {
    for (const pid of p.passives) pBSet.add(canonicalPassiveId(pid));
  }
  const allParentPassives = Array.from(new Set([...pASet, ...pBSet])).filter(
    (pid) => resolvePassive(pid).tier !== 'negative',
  );
  const popularRank = new Map(POPULAR_DESIRED_PASSIVE_IDS.map((id, idx) => [id, idx]));

  const parentPassiveSuggestions = allParentPassives
    .map((passiveId) => ({
      passiveId,
      onParentA: pASet.has(passiveId),
      onParentB: pBSet.has(passiveId),
    }))
    .sort((a, b) => {
      const rA = popularRank.get(a.passiveId) ?? 999;
      const rB = popularRank.get(b.passiveId) ?? 999;
      if (rA !== rB) return rA - rB;
      return (b.onParentA && b.onParentB ? 1 : 0) - (a.onParentA && a.onParentB ? 1 : 0);
    })
    .slice(0, 14);

  return {
    pen,
    activeStep,
    isTwoStep,
    stepNumber,
    targetEggCount: effectiveGoal,
    qualifyingNewCount,
    remainingEggs,
    progressPct,
    isStepComplete,
    canAdvanceToStep2,
    isFinalComplete,
    liveEggs,
    candidates,
    newHatchesCount,
    parentPassiveSuggestions,
    liveParentA,
    liveParentB,
  };
}

export function evaluateAllActivePens(
  pens: ActiveBreedingPen[],
  ownedPals: ParsedPal[],
  eggsBySpecies?: EggsBySpeciesMap,
): {
  evaluations: ActivePenEvaluation[];
  totalCakesNeeded: number;
  completedCount: number;
  readyCount: number;
} {
  const ownedIndex = buildOwnedSpeciesIndex(ownedPals);
  const evaluations = pens.map((pen) =>
    evaluateActivePen(pen, ownedPals, eggsBySpecies, ownedIndex),
  );
  let totalCakesNeeded = 0;
  let completedCount = 0;
  let readyCount = 0;
  for (const ev of evaluations) {
    // Include Step 2 cakes too if currently on Step 1 of a 2-step pen
    const extraStep2Cakes =
      ev.isTwoStep && ev.stepNumber === 1 ? clampEggGoal(ev.pen.targetEggCount) : 0;
    totalCakesNeeded += ev.remainingEggs + extraStep2Cakes;
    if (ev.isFinalComplete) completedCount += 1;
    if (ev.isFinalComplete || ev.canAdvanceToStep2) readyCount += 1;
  }
  return { evaluations, totalCakesNeeded, completedCount, readyCount };
}
