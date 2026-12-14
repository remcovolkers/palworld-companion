import { canonicalPassiveId, resolvePassive, resolveSpecies } from '../data/registry';
import { buildOwnedSpeciesIndex, type OwnedSpeciesIndex } from './explorerMath';
import type {
  ActiveBreedingPen,
  ActiveBreedingPenStep,
  DesiredGender,
  EasyUpgradeOpportunity,
  EggLocationCounts,
  EggsBySpeciesMap,
  Gender,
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
  'Vampire',                 // Vampiric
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

export function oppositeGender(gender?: Gender): DesiredGender {
  if (gender === 'Male') return 'Female';
  if (gender === 'Female') return 'Male';
  return 'any';
}

function normalizePassives(list?: string[]): string[] {
  if (!list || list.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const cid = canonicalPassiveId(raw);
    if (!seen.has(cid)) {
      seen.add(cid);
      out.push(cid);
    }
  }
  return out;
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
  const passives = normalizePassives(params.desiredPassives);
  const desiredGender = params.desiredGender ?? 'any';

  return {
    id: makePenId(childId),
    createdAt: new Date().toISOString(),
    label: params.label,
    finalTargetSpeciesId: childId,
    currentStepIndex: 0,
    targetEggCount: clampEggGoal(params.targetEggCount ?? 1),
    desiredGender,
    desiredPassives: passives,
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
        targetPassives: passives,
        neededChildGender: desiredGender,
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
  /** Legacy/fallback desired passives (used for Step 2 if step2DesiredPassives is omitted, and Step 1 if step1DesiredPassives is omitted) */
  desiredPassives?: string[];
  /** Passives required specifically on the Step 1 intermediate Pal (e.g. 2 of 4 final traits) */
  step1DesiredPassives?: string[];
  /** Full target passives required on the Step 2 final Pal */
  step2DesiredPassives?: string[];
  label?: string;
}): ActiveBreedingPen {
  const midId = resolveSpecies(params.intermediateSpeciesId).id;
  const finalId = resolveSpecies(params.finalSpeciesId).id;
  const s1A = resolveSpecies(params.step1ParentAId).id;
  const s1B = resolveSpecies(params.step1ParentBId).id;
  const s2Partner = resolveSpecies(params.step2PartnerId).id;

  const s1Passives = normalizePassives(
    params.step1DesiredPassives !== undefined ? params.step1DesiredPassives : params.desiredPassives,
  );
  const s2Passives = normalizePassives(
    params.step2DesiredPassives !== undefined ? params.step2DesiredPassives : params.desiredPassives,
  );

  // Infer required gender for Step 1 child from the Step 2 partner's gender if not explicitly provided
  let inferredStep1Gender: DesiredGender = params.neededIntermediateGender ?? 'any';
  if (inferredStep1Gender === 'any' && params.step2Partner) {
    inferredStep1Gender = oppositeGender(params.step2Partner.gender);
  }
  if (inferredStep1Gender === 'any' && !params.step2Partner) {
    const ownedPartner = params.ownedPals.filter(
      (p) => resolveSpecies(p.speciesId).id === s2Partner,
    );
    const hasMale = ownedPartner.some((p) => p.gender === 'Male');
    const hasFemale = ownedPartner.some((p) => p.gender === 'Female');
    if (hasMale && !hasFemale) inferredStep1Gender = 'Female';
    else if (hasFemale && !hasMale) inferredStep1Gender = 'Male';
  }

  const steps: ActiveBreedingPenStep[] = [
    {
      parentASpeciesId: s1A,
      parentBSpeciesId: s1B,
      childSpeciesId: midId,
      parentAInstanceId: params.step1ParentA?.instanceId,
      parentBInstanceId: params.step1ParentB?.instanceId,
      parentACoord: params.step1ParentA?.location.label,
      parentBCoord: params.step1ParentB?.location.label,
      targetPassives: s1Passives,
      neededChildGender: inferredStep1Gender,
      needsPalReverser: params.step1NeedsReverser,
    },
    {
      parentASpeciesId: midId,
      parentBSpeciesId: s2Partner,
      childSpeciesId: finalId,
      parentBInstanceId: params.step2Partner?.instanceId,
      parentBCoord: params.step2Partner?.location.label,
      targetPassives: s2Passives,
      neededChildGender: 'any',
    },
  ];

  return {
    id: makePenId(finalId),
    createdAt: new Date().toISOString(),
    label: params.label,
    finalTargetSpeciesId: finalId,
    currentStepIndex: 0,
    targetEggCount: clampEggGoal(params.targetEggCount ?? 1),
    desiredGender: inferredStep1Gender,
    desiredPassives: s1Passives,
    baselineInstanceIds: getBaselineIds(midId, params.ownedPals),
    steps,
  };
}

/**
 * Converts an Easy Upgrade Opportunity (1-step or 2-step) straight into an ActiveBreedingPen.
 * Preserves per-step passives (Step 1 only asks for the intermediate subset!) and infers the
 * exact opposite gender needed for Step 1 to pair with Step 2's partner.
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
    const stepTraits =
      s.targetTraitsOnChild.length > 0 ? s.targetTraitsOnChild : opp.breedRequiredTraits;
    return createOneStepPen({
      parentASpeciesId: pA.speciesId,
      parentBSpeciesId: pB.speciesId,
      childSpeciesId: s.resultSpeciesId,
      ownedPals,
      parentA: pA.pal,
      parentB: pB.pal,
      isUniqueCombo: s.isUniqueCombo,
      needsPalReverser: s.genderCheck === 'same_gender_needs_reverser',
      desiredPassives: stepTraits,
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

  // Step 1 ONLY expects the traits Step 1's parents actually pass to the intermediate Pal,
  // while Step 2 expects the full final traits!
  const step1Passives = normalizePassives(s1.targetTraitsOnChild);
  const step2Passives = normalizePassives(
    s2.targetTraitsOnChild.length > 0 ? s2.targetTraitsOnChild : opp.breedRequiredTraits,
  );
  const neededStep1Gender = oppositeGender(step2Partner.pal?.gender);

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
    neededIntermediateGender: neededStep1Gender,
    step1DesiredPassives: step1Passives,
    step2DesiredPassives: step2Passives,
    label: `${opp.baseName} · ${opp.roleLabel}`,
  });
}

export function buildStep2TransitionPatch(
  pen: ActiveBreedingPen,
  ownedPals: ParsedPal[],
): Partial<ActiveBreedingPen> {
  if (pen.steps.length < 2) return {};
  const step1 = pen.steps[0]!;
  const step2 = pen.steps[1]!;

  // Pick the best qualifying newly hatched intermediate Pal from Step 1 so Step 2 immediately
  // pins the exact Pal with the bred passives & opposite gender (never a random Party Pal!).
  const step1Eval = evaluateActivePen(
    { ...pen, currentStepIndex: 0 },
    ownedPals,
  );
  const chosenMid =
    step1Eval.candidates.find((c) => c.qualifiesForGoal)?.pal ??
    step1Eval.candidates.find((c) => c.meetsCriteria)?.pal;

  const nextStep2: ActiveBreedingPenStep = {
    ...step2,
    ...(chosenMid
      ? {
          parentAInstanceId: chosenMid.instanceId,
          parentACoord: chosenMid.location.label,
        }
      : {}),
  };

  const nextDesiredPassives =
    step2.targetPassives !== undefined
      ? normalizePassives(step2.targetPassives)
      : normalizePassives(pen.desiredPassives);

  return {
    currentStepIndex: 1,
    steps: [step1, nextStep2],
    desiredPassives: nextDesiredPassives,
    desiredGender: step2.neededChildGender ?? 'any',
    baselineInstanceIds: getBaselineIds(step2.childSpeciesId, ownedPals),
  };
}

export type ActivePenParentGenderStatus = 'valid' | 'same_gender' | 'unknown' | 'missing';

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
  parentGenderStatus: ActivePenParentGenderStatus;
  parentAOptions: ParsedPal[];
  parentBOptions: ParsedPal[];
  /** On Step 1 of a 2-step pen, the owned Step 2 partner (explains needed gender & Step 2 passives) */
  step2Partner?: ParsedPal;
  /** On Step 1 of a 2-step pen, the final Step 2 desired passives */
  step2TargetPassives?: string[];
}

function scoreParentCandidate(
  cand: ParsedPal,
  desiredPassives: string[],
  partner?: ParsedPal,
): number {
  const desiredSet = new Set(desiredPassives);
  const partnerPassives = new Set(
    (partner?.passives ?? []).map((p) => canonicalPassiveId(p)),
  );
  const candCanonicals = cand.passives.map((p) => canonicalPassiveId(p));
  const candSet = new Set(candCanonicals);

  let newlyCovered = 0;
  let totalMatched = 0;
  for (const req of desiredSet) {
    const hasExact = candSet.has(req);
    const hasNocturnalMatch =
      !hasExact &&
      resolvePassive(req).isNocturnal &&
      candCanonicals.some((c) => resolvePassive(c).isNocturnal);
    if (hasExact || hasNocturnalMatch) {
      totalMatched += 1;
      if (!partnerPassives.has(req)) {
        newlyCovered += 1;
      }
    }
  }

  let junkCount = 0;
  if (desiredSet.size > 0) {
    for (const c of candCanonicals) {
      if (!desiredSet.has(c)) junkCount += 1;
    }
  }

  let genderScore = 0;
  if (partner && partner.gender !== 'Unknown' && cand.gender !== 'Unknown') {
    genderScore = partner.gender !== cand.gender ? 600 : -600;
  }

  const storageBonus = cand.location.type === 'party' ? 0 : 15;
  const ivAvg = cand.ivs ? (cand.ivs.hp + cand.ivs.attack + cand.ivs.defense) / 3 : 50;

  return (
    newlyCovered * 1000 +
    totalMatched * 250 +
    genderScore -
    junkCount * 30 +
    storageBonus +
    ivAvg * 0.2 +
    cand.condenseRank * 5
  );
}

function checkParentGenderStatus(
  parentA?: ParsedPal,
  parentB?: ParsedPal,
): ActivePenParentGenderStatus {
  if (!parentA || !parentB) return 'missing';
  if (parentA.gender === 'Unknown' || parentB.gender === 'Unknown') return 'unknown';
  return parentA.gender !== parentB.gender ? 'valid' : 'same_gender';
}

/**
 * Resolves the concrete live Parent A & Parent B instances for an Active Pen step.
 * Respects explicitly pinned `parentAInstanceId` / `parentBInstanceId` when still present in the save;
 * for any unpinned parent, selects the best owned candidate by **desired-passive coverage + opposite gender**
 * (never blindly grabbing a random high-level Party Pal with wrong passives or same gender!).
 */
function resolveActivePenParents(
  activeStep: ActiveBreedingPenStep,
  ownedPals: ParsedPal[],
  ownedIndex: OwnedSpeciesIndex,
  desiredPassives: string[],
): {
  liveParentA?: ParsedPal;
  liveParentB?: ParsedPal;
  parentAOptions: ParsedPal[];
  parentBOptions: ParsedPal[];
  parentGenderStatus: ActivePenParentGenderStatus;
} {
  const palById = new Map(ownedPals.map((p) => [p.instanceId, p]));
  const pAId = resolveSpecies(activeStep.parentASpeciesId).id;
  const pBId = resolveSpecies(activeStep.parentBSpeciesId).id;
  const poolA = ownedIndex.get(pAId)?.all ?? [];
  const poolB = ownedIndex.get(pBId)?.all ?? [];

  const pinnedA = activeStep.parentAInstanceId ? palById.get(activeStep.parentAInstanceId) : undefined;
  const pinnedB = activeStep.parentBInstanceId ? palById.get(activeStep.parentBInstanceId) : undefined;

  let liveParentA: ParsedPal | undefined = pinnedA;
  let liveParentB: ParsedPal | undefined = pinnedB;

  if (pinnedA && !pinnedB && poolB.length > 0) {
    const candidatesB = poolB.filter((p) => p.instanceId !== pinnedA.instanceId);
    liveParentB = [...candidatesB].sort(
      (x, y) =>
        scoreParentCandidate(y, desiredPassives, pinnedA) -
        scoreParentCandidate(x, desiredPassives, pinnedA),
    )[0];
  } else if (!pinnedA && pinnedB && poolA.length > 0) {
    const candidatesA = poolA.filter((p) => p.instanceId !== pinnedB.instanceId);
    liveParentA = [...candidatesA].sort(
      (x, y) =>
        scoreParentCandidate(y, desiredPassives, pinnedB) -
        scoreParentCandidate(x, desiredPassives, pinnedB),
    )[0];
  } else if (!pinnedA && !pinnedB) {
    if (poolA.length > 0 && poolB.length > 0) {
      // Evaluate best pair (a, b) maximizing combined desired passives + opposite gender - junk
      const topA =
        poolA.length <= 20
          ? poolA
          : [...poolA]
              .sort(
                (x, y) =>
                  scoreParentCandidate(y, desiredPassives) - scoreParentCandidate(x, desiredPassives),
              )
              .slice(0, 20);
      const topB =
        poolB.length <= 20
          ? poolB
          : [...poolB]
              .sort(
                (x, y) =>
                  scoreParentCandidate(y, desiredPassives) - scoreParentCandidate(x, desiredPassives),
              )
              .slice(0, 20);

      let bestScore = -Infinity;
      for (const a of topA) {
        const aPass = new Set(a.passives.map((p) => canonicalPassiveId(p)));
        for (const b of topB) {
          if (a.instanceId === b.instanceId) continue;
          const bPass = new Set(b.passives.map((p) => canonicalPassiveId(p)));
          let covered = 0;
          for (const req of desiredPassives) {
            if (aPass.has(req) || bPass.has(req)) covered += 1;
          }
          const genderScore =
            a.gender !== 'Unknown' && b.gender !== 'Unknown'
              ? a.gender !== b.gender
                ? 600
                : -600
              : 0;
          const desiredSet = new Set(desiredPassives);
          const junkA =
            desiredSet.size > 0
              ? a.passives.filter((p) => !desiredSet.has(canonicalPassiveId(p))).length
              : 0;
          const junkB =
            desiredSet.size > 0
              ? b.passives.filter((p) => !desiredSet.has(canonicalPassiveId(p))).length
              : 0;
          const nonParty =
            (a.location.type === 'party' ? 0 : 10) + (b.location.type === 'party' ? 0 : 10);
          const pairScore = covered * 1000 + genderScore - (junkA + junkB) * 25 + nonParty;
          if (pairScore > bestScore) {
            bestScore = pairScore;
            liveParentA = a;
            liveParentB = b;
          }
        }
      }
      if (!liveParentA) liveParentA = poolA[0];
      if (!liveParentB) liveParentB = poolB.find((p) => p.instanceId !== liveParentA?.instanceId) ?? poolB[0];
    } else {
      liveParentA = poolA[0];
      liveParentB = poolB[0];
    }
  }

  const parentAOptions = [...poolA].sort(
    (x, y) =>
      scoreParentCandidate(y, desiredPassives, liveParentB) -
      scoreParentCandidate(x, desiredPassives, liveParentB),
  );
  const parentBOptions = [...poolB].sort(
    (x, y) =>
      scoreParentCandidate(y, desiredPassives, liveParentA) -
      scoreParentCandidate(x, desiredPassives, liveParentA),
  );

  return {
    liveParentA,
    liveParentB,
    parentAOptions,
    parentBOptions,
    parentGenderStatus: checkParentGenderStatus(liveParentA, liveParentB),
  };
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
  const desiredPassives = normalizePassives(pen.desiredPassives);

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

  // Passive-aware & gender-compatible live parent resolution
  const { liveParentA, liveParentB, parentAOptions, parentBOptions, parentGenderStatus } =
    resolveActivePenParents(activeStep, ownedPals, ownedIndex, desiredPassives);

  // On Step 1 of a 2-step pen, also resolve Step 2's partner & final passives for clear context
  let step2Partner: ParsedPal | undefined;
  let step2TargetPassives: string[] | undefined;
  if (isTwoStep && stepNumber === 1 && pen.steps[1]) {
    const s2 = pen.steps[1]!;
    const palById = new Map(ownedPals.map((p) => [p.instanceId, p]));
    step2Partner =
      (s2.parentBInstanceId ? palById.get(s2.parentBInstanceId) : undefined) ??
      ownedIndex.get(resolveSpecies(s2.parentBSpeciesId).id)?.all[0];
    if (s2.targetPassives && s2.targetPassives.length > 0) {
      step2TargetPassives = normalizePassives(s2.targetPassives);
    }
  }

  // Collect passive suggestions present on the selected parents first (falling back to species bucket)
  const pASet = new Set<string>();
  const pBSet = new Set<string>();
  const sourceA = liveParentA ? [liveParentA] : parentAOptions;
  const sourceB = liveParentB ? [liveParentB] : parentBOptions;
  for (const p of sourceA) {
    for (const pid of p.passives) pASet.add(canonicalPassiveId(pid));
  }
  for (const p of sourceB) {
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
    parentGenderStatus,
    parentAOptions,
    parentBOptions,
    step2Partner,
    step2TargetPassives,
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
