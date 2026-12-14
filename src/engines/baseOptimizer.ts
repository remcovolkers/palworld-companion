import { evaluatePalForRole, evaluatePalForWorkSet, WORK_TYPE_PRIORITY } from './workScore';
import { resolveDesiredTraitsForSlot, resolveDesiredTraitsForWorkSet } from '../data/baseTemplates';
import {
  areRanchDropsCompatible,
  getRanchDropLabel,
  resolveSpecies,
  WORK_TYPE_LABELS,
} from '../data/registry';
import { formatRoiGain } from '../utils/formatters';
import { isPalExcludedByPrefix } from '../utils/palFilters';
import type {
  AssignedSlotResult,
  BaseConfig,
  BaseOptimizationResult,
  BaseRoleSlotConfig,
  BaseRoleType,
  FreeBaseWorker,
  FreeWorkerReason,
  GlobalOptimizationResult,
  ParsedPal,
  ScoreBreakdown,
  SwapActionItem,
  WorkType,
} from '../types/palworld';

export interface OptimizerOptions {
  nightMode247: boolean;
  excludePartyPals: boolean;
  protectedPalIds: Set<string>;
  excludedNicknamePrefixes?: readonly string[];
  antiChurnBonusPct?: number; // Default 0.03 (+3% stickiness for already-deployed Pals)
}

interface ExpandedSlot {
  roleConfig: BaseRoleSlotConfig;
  slotIndex: number;
  displaySlotNumber: number;
  pinnedPalId?: string;
}

/**
 * Solves Maximum Weight Bipartite Matching via the Hungarian algorithm (O(N^2 * M))
 * where N = number of open slots (<= 50) and M = candidate Pals (<= N + 30).
 * Ensures scarce specialists (e.g., Lv 4 Kindling or Ranch Mozzarina) are never
 * greedily wasted on generic slots like Transporting.
 */
function solveMaxWeightMatching(weights: number[][]): number[] {
  const numRows = weights.length;
  if (numRows === 0) return [];
  const numCols = weights[0]?.length ?? 0;
  if (numCols === 0) return new Array<number>(numRows).fill(-1);

  const dim = Math.max(numRows, numCols);
  let maxVal = 0;
  for (let i = 0; i < numRows; i++) {
    const row = weights[i]!;
    for (let j = 0; j < numCols; j++) {
      if ((row[j] ?? 0) > maxVal) maxVal = row[j]!;
    }
  }

  // Convert max-weight to min-cost square matrix (1-indexed for Hungarian)
  const cost: number[][] = Array.from({ length: dim + 1 }, () => new Array<number>(dim + 1).fill(maxVal));
  for (let i = 0; i < numRows; i++) {
    const row = weights[i]!;
    for (let j = 0; j < numCols; j++) {
      cost[i + 1]![j + 1] = maxVal - Math.max(0, row[j] ?? 0);
    }
  }

  const u = new Float64Array(dim + 1);
  const v = new Float64Array(dim + 1);
  const p = new Int32Array(dim + 1);
  const way = new Int32Array(dim + 1);

  for (let i = 1; i <= dim; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(dim + 1).fill(Infinity);
    const used = new Uint8Array(dim + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0]!;
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= dim; j++) {
        if (!used[j]) {
          const cur = cost[i0]![j]! - u[i0]! - v[j]!;
          if (cur < minv[j]!) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j]! < delta) {
            delta = minv[j]!;
            j1 = j;
          }
        }
      }

      for (let j = 0; j <= dim; j++) {
        if (used[j]) {
          u[p[j]!] = u[p[j]!]! + delta;
          v[j] = v[j]! - delta;
        } else {
          minv[j] = minv[j]! - delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0]!;
      p[j0] = p[j1]!;
      j0 = j1;
    } while (j0 !== 0);
  }

  const rowToCol = new Array<number>(numRows).fill(-1);
  for (let j = 1; j <= numCols; j++) {
    const row = p[j]! - 1;
    if (row >= 0 && row < numRows) {
      if ((weights[row]![j - 1] ?? 0) > 0) {
        rowToCol[row] = j - 1;
      }
    }
  }

  return rowToCol;
}

const WORK_TIE_PRIORITY = WORK_TYPE_PRIORITY;

/**
 * Infers a Pal's primary work role and top 3 effective suitabilities (incl. ★4 condense + Applied Books)
 * for quota-free active base workers so they display accurate capabilities and work with Easy Upgrade.
 */
export function inferPrimaryRoleForPal(pal: ParsedPal): {
  inferredRole: BaseRoleType;
  allSuitabilities: Array<{ workType: WorkType; effectiveLevel: number }>;
  topSuitabilities: Array<{ workType: WorkType; effectiveLevel: number }>;
} {
  const sp = resolveSpecies(pal.speciesId);
  const condenseBonus = pal.condenseRank >= 4 ? 1 : 0;
  const entries: Array<{ workType: WorkType; effectiveLevel: number }> = [];

  for (const [k, rawBase] of Object.entries(sp.workSuitabilities)) {
    if (typeof rawBase === 'number' && rawBase > 0) {
      const wt = k as WorkType;
      const books = pal.appliedBooks[wt] ?? 0;
      entries.push({
        workType: wt,
        effectiveLevel: rawBase + condenseBonus + books,
      });
    }
  }

  // Sort by effective level desc; on equal level prefer primary production roles over gathering/lumbering/transporting
  entries.sort((a, b) => {
    if (b.effectiveLevel !== a.effectiveLevel) return b.effectiveLevel - a.effectiveLevel;
    return (WORK_TIE_PRIORITY[a.workType] ?? 99) - (WORK_TIE_PRIORITY[b.workType] ?? 99);
  });

  const topSuitabilities = entries.slice(0, 3);

  let inferredRole: BaseRoleType;
  if (sp.auraEffect && /san/i.test(sp.auraEffect)) {
    // Signature SAN-aura specialists (Shroomer / Shroomer Noct) always evaluate as aura_support
    inferredRole = 'aura_support';
  } else if (topSuitabilities[0]) {
    inferredRole = topSuitabilities[0].workType;
  } else if (sp.auraEffect) {
    inferredRole = 'aura_support';
  } else {
    inferredRole = 'handiwork';
  }

  return { inferredRole, allSuitabilities: entries, topSuitabilities };
}

/**
 * Globally optimizes Pal deployment across multiple bases with zero double-assignments.
 * Processes bases in strict user priority order (`priority` ascending).
 */
export function optimizeMultiBase(
  bases: BaseConfig[],
  allPals: ParsedPal[],
  options: OptimizerOptions,
): GlobalOptimizationResult {
  const antiChurn = options.antiChurnBonusPct ?? 0.03;

  // Filter eligible pool
  const excludedPrefixes = options.excludedNicknamePrefixes ?? [];
  const eligiblePool = allPals.filter((pal) => {
    if (options.excludePartyPals && pal.location.type === 'party') return false;
    if (options.protectedPalIds.has(pal.instanceId)) return false;
    if (excludedPrefixes.length > 0 && isPalExcludedByPrefix(pal, excludedPrefixes)) return false;
    return true;
  });

  const palById = new Map<string, ParsedPal>(eligiblePool.map((p) => [p.instanceId, p]));
  const sortedBases = [...bases].sort((a, b) => a.priority - b.priority);

  const usedPalIds = new Set<string>();
  const assignedPalIds: Record<string, string> = {};
  const baseResults: BaseOptimizationResult[] = [];
  let totalAssigned = 0;
  let totalCapacity = 0;
  let totalSwaps = 0;

  // Step 0 (Global Pre-Pass): Reserve ALL explicitly pinned Pals across every base first
  // (in priority order) so a higher-priority base can never steal a Pal the user explicitly
  // locked into a lower-priority base.
  const expandedByBaseId = new Map<string, ExpandedSlot[]>();
  const reservedPinsByBaseId = new Map<
    string,
    Map<number, { pal: ParsedPal; score: ScoreBreakdown; isPinned: boolean }>
  >();

  for (const base of sortedBases) {
    const reservedBreedingSlots = Math.min(base.maxSlots, Math.max(0, base.breedingPens * 2));
    const availableWorkerSlots = Math.max(0, base.maxSlots - reservedBreedingSlots);
    const expandedSlots: ExpandedSlot[] = [];
    let displayCounter = 1;
    for (const roleCfg of base.roles) {
      for (let i = 0; i < roleCfg.count && expandedSlots.length < availableWorkerSlots; i++) {
        expandedSlots.push({
          roleConfig: roleCfg,
          slotIndex: i,
          displaySlotNumber: displayCounter++,
          pinnedPalId: roleCfg.pinnedPalIds[i],
        });
      }
    }
    expandedByBaseId.set(base.id, expandedSlots);

    const basePins = new Map<number, { pal: ParsedPal; score: ScoreBreakdown; isPinned: boolean }>();
    for (let idx = 0; idx < expandedSlots.length; idx++) {
      const slot = expandedSlots[idx]!;
      const pinnedId = slot.pinnedPalId;
      if (pinnedId && !usedPalIds.has(pinnedId)) {
        const pinnedPal = palById.get(pinnedId);
        if (pinnedPal) {
          const score = evaluatePalForRole(pinnedPal, slot.roleConfig.role, {
            nightMode247: options.nightMode247,
            customDesiredTraits: resolveDesiredTraitsForSlot(base, slot.roleConfig),
            requiredSpeciesIds: slot.roleConfig.requiredSpeciesIds,
          });
          basePins.set(idx, { pal: pinnedPal, score, isPinned: true });
          usedPalIds.add(pinnedPal.instanceId);
          assignedPalIds[pinnedPal.instanceId] = base.id;
        }
      }
    }
    reservedPinsByBaseId.set(base.id, basePins);
  }

  for (const base of sortedBases) {
    const reservedBreedingSlots = Math.min(base.maxSlots, Math.max(0, base.breedingPens * 2));
    const availableWorkerSlots = Math.max(0, base.maxSlots - reservedBreedingSlots);
    totalCapacity += availableWorkerSlots;

    const expandedSlots = expandedByBaseId.get(base.id) ?? [];

    // Track Pals currently deployed in THIS save-linked base for Current vs Recommended Diff
    const currentBaseWorkers = base.linkedSaveBaseId
      ? eligiblePool.filter(
          (p) => p.location.type === 'base' && p.location.baseId === base.linkedSaveBaseId,
        )
      : [];
    const currentBaseWorkerIdSet = new Set(currentBaseWorkers.map((p) => p.instanceId));

    // Step 1: Hydrate pre-reserved pinned slots and collect remaining open slots
    const slotAssignments = new Map<number, { pal: ParsedPal; score: ScoreBreakdown; isPinned: boolean }>(
      reservedPinsByBaseId.get(base.id) ?? [],
    );
    const openSlotIndices: number[] = [];

    for (let idx = 0; idx < expandedSlots.length; idx++) {
      if (!slotAssignments.has(idx)) {
        openSlotIndices.push(idx);
      }
    }

    // Step 2: Gather bounded candidate pool for open slots (top K per unique role config)
    const remainingPool = eligiblePool.filter((p) => !usedPalIds.has(p.instanceId));
    const candidateIdSet = new Set<string>();
    const roleScoreCache = new Map<string, Map<string, ScoreBreakdown>>();

    const uniqueRoleKeys = new Map<string, BaseRoleSlotConfig>();
    for (const idx of openSlotIndices) {
      const rc = expandedSlots[idx]!.roleConfig;
      uniqueRoleKeys.set(rc.id, rc);
    }

    const perRoleTopK = Math.max(openSlotIndices.length + 12, 25);

    for (const [roleCfgId, rc] of uniqueRoleKeys.entries()) {
      const scoreMap = new Map<string, ScoreBreakdown>();
      const scored: Array<{ id: string; adjusted: number }> = [];
      const reqSpeciesLower =
        rc.requiredSpeciesIds && rc.requiredSpeciesIds.length > 0
          ? rc.requiredSpeciesIds.map((s) => s.toLowerCase())
          : null;
      const workKey: WorkType | null =
        rc.role === 'ranch_specific' || rc.role === 'farming'
          ? 'farming'
          : rc.role !== 'breeding_pen' && rc.role !== 'aura_support'
            ? rc.role
            : null;

      const desiredTraitsForRole = resolveDesiredTraitsForSlot(base, rc);

      for (const pal of remainingPool) {
        const sp = resolveSpecies(pal.speciesId);
        if (reqSpeciesLower && !reqSpeciesLower.includes(sp.id.toLowerCase())) continue;
        if (workKey && (sp.workSuitabilities[workKey] ?? 0) <= 0) continue;

        const bd = evaluatePalForRole(pal, rc.role, {
          nightMode247: options.nightMode247,
          customDesiredTraits: desiredTraitsForRole,
          requiredSpeciesIds: rc.requiredSpeciesIds,
        });
        if (bd.totalScore > 0) {
          scoreMap.set(pal.instanceId, bd);
          const sticky = currentBaseWorkerIdSet.has(pal.instanceId) ? 1 + antiChurn : 1;
          scored.push({ id: pal.instanceId, adjusted: bd.totalScore * sticky });
        }
      }

      scored.sort((a, b) => b.adjusted - a.adjusted);
      for (const item of scored.slice(0, perRoleTopK)) {
        candidateIdSet.add(item.id);
      }
      roleScoreCache.set(roleCfgId, scoreMap);
    }

    const candidates = Array.from(candidateIdSet)
      .map((id) => palById.get(id)!)
      .filter(Boolean);

    // Build bipartite weight matrix [openSlotIndices.length x candidates.length]
    const weights: number[][] = openSlotIndices.map((slotIdx) => {
      const rc = expandedSlots[slotIdx]!.roleConfig;
      const scoreMap = roleScoreCache.get(rc.id);
      return candidates.map((pal) => {
        const bd = scoreMap?.get(pal.instanceId);
        if (!bd || bd.totalScore <= 0) return 0;
        const sticky = currentBaseWorkerIdSet.has(pal.instanceId) ? 1 + antiChurn : 1;
        return bd.totalScore * sticky;
      });
    });

    const matchCols = solveMaxWeightMatching(weights);

    for (let r = 0; r < openSlotIndices.length; r++) {
      const slotIdx = openSlotIndices[r]!;
      const col = matchCols[r] ?? -1;
      if (col >= 0 && col < candidates.length) {
        const chosenPal = candidates[col]!;
        const rc = expandedSlots[slotIdx]!.roleConfig;
        const score = roleScoreCache.get(rc.id)?.get(chosenPal.instanceId);
        if (score && score.totalScore > 0) {
          slotAssignments.set(slotIdx, { pal: chosenPal, score, isPinned: false });
          usedPalIds.add(chosenPal.instanceId);
          assignedPalIds[chosenPal.instanceId] = base.id;
        }
      }
    }

    // Step 3: Map currently deployed Pals in THIS base onto slots to generate Current vs Recommended Diff
    const currentMatchedToSlot = matchCurrentWorkersToSlots(
      base,
      expandedSlots,
      currentBaseWorkers,
      slotAssignments,
      options.nightMode247,
    );

    // Step 3A: Ranch drop compatibility pre-guard on generic `farming` slots of a save-linked base:
    // Never suggest replacing a Rancher (e.g. Mozzarina -> Milk) with a different-drop Rancher (e.g. Depresso -> Venom Gland).
    // First release ALL incompatible recommendations on this base so sibling farming slots can see released compatible Ranchers,
    // and never double-assign a `cur` Pal already claimed by a higher-priority base or global pin!
    if (base.linkedSaveBaseId) {
      const incompatibleFarmingIndices: number[] = [];
      for (let idx = 0; idx < expandedSlots.length; idx++) {
        const exp = expandedSlots[idx]!;
        const rec = slotAssignments.get(idx) ?? null;
        const cur = currentMatchedToSlot.get(idx) ?? null;
        if (
          exp.roleConfig.role === 'farming' &&
          (!exp.roleConfig.requiredSpeciesIds || exp.roleConfig.requiredSpeciesIds.length === 0) &&
          cur &&
          cur.score.totalScore > 0 &&
          rec &&
          !rec.isPinned &&
          rec.pal.instanceId !== cur.pal.instanceId &&
          !areRanchDropsCompatible(cur.pal.speciesId, rec.pal.speciesId)
        ) {
          usedPalIds.delete(rec.pal.instanceId);
          if (assignedPalIds[rec.pal.instanceId] === base.id) {
            delete assignedPalIds[rec.pal.instanceId];
          }
          slotAssignments.delete(idx);
          incompatibleFarmingIndices.push(idx);
        }
      }

      for (const idx of incompatibleFarmingIndices) {
        const exp = expandedSlots[idx]!;
        const cur = currentMatchedToSlot.get(idx)!;
        const curClaimedElsewhere = usedPalIds.has(cur.pal.instanceId);
        const desiredForFarming = resolveDesiredTraitsForSlot(base, exp.roleConfig);

        let bestCompat: { pal: ParsedPal; score: ScoreBreakdown } | null = null;
        for (const cand of eligiblePool) {
          if (cand.instanceId === cur.pal.instanceId) continue;
          if (usedPalIds.has(cand.instanceId)) continue;
          if (!areRanchDropsCompatible(cur.pal.speciesId, cand.speciesId)) continue;
          const spCand = resolveSpecies(cand.speciesId);
          if ((spCand.workSuitabilities.farming ?? 0) <= 0) continue;
          const bd = evaluatePalForRole(cand, 'farming', {
            nightMode247: options.nightMode247,
            customDesiredTraits: desiredForFarming,
          });
          const minRequiredScore = curClaimedElsewhere ? 0 : cur.score.totalScore * (1 + antiChurn);
          if (bd.totalScore > minRequiredScore && (!bestCompat || bd.totalScore > bestCompat.score.totalScore)) {
            bestCompat = { pal: cand, score: bd };
          }
        }

        if (bestCompat) {
          slotAssignments.set(idx, { pal: bestCompat.pal, score: bestCompat.score, isPinned: false });
          usedPalIds.add(bestCompat.pal.instanceId);
          assignedPalIds[bestCompat.pal.instanceId] = base.id;
        } else if (!curClaimedElsewhere) {
          slotAssignments.set(idx, { pal: cur.pal, score: cur.score, isPinned: false });
          usedPalIds.add(cur.pal.instanceId);
          assignedPalIds[cur.pal.instanceId] = base.id;
        }
        // If curClaimedElsewhere && !bestCompat: slot remains unassigned (rec = null) -> zero double-assignment and zero wrong-drop swap
      }
    }

    const slotResults: AssignedSlotResult[] = [];
    const swaps: SwapActionItem[] = [];
    let currentScoreSum = 0;
    let recommendedScoreSum = 0;
    let endgameEffSum = 0;
    let suitabilityLvlSum = 0;
    let suitabilityLvlCount = 0;
    let assignedCount = 0;
    let openCount = 0;

    for (let idx = 0; idx < expandedSlots.length; idx++) {
      const exp = expandedSlots[idx]!;
      const rec = slotAssignments.get(idx) ?? null;
      const cur = currentMatchedToSlot.get(idx) ?? null;

      if (rec) {
        assignedCount += 1;
        recommendedScoreSum += rec.score.totalScore;
        endgameEffSum += rec.score.efficiencyPct;
        if (rec.score.effectiveLevel > 0) {
          suitabilityLvlSum += rec.score.effectiveLevel;
          suitabilityLvlCount += 1;
        }
      } else {
        openCount += 1;
      }

      if (cur) {
        currentScoreSum += cur.score.totalScore;
      }

      let status: AssignedSlotResult['status'] = 'open_slot';
      let deltaPct = 0;
      let gainLabel: string | undefined;
      let swapId: string | undefined;
      let swapActionType: 'replace' | 'deploy_empty' | undefined;
      let swapReasonLine: string | undefined;

      if (!rec) {
        status = 'open_slot';
      } else if (cur && cur.pal.instanceId === rec.pal.instanceId) {
        status = rec.score.missingTraits.length > 0 ? 'upgrade_opportunity' : 'optimal';
      } else if (base.linkedSaveBaseId) {
        // Recommended Pal differs from what's currently in this base slot!
        const curTotal = cur?.score.totalScore ?? 0;
        const absGain = Math.max(0, rec.score.totalScore - curTotal);

        if (!cur) {
          deltaPct = 0;
          gainLabel = 'Vult slot';
        } else if (curTotal <= 0) {
          deltaPct = 100;
          gainLabel = 'Geschikte rol';
        } else {
          deltaPct = Math.round(((rec.score.totalScore - curTotal) / curTotal) * 100);
          gainLabel = formatRoiGain(deltaPct, 'output');
        }

        if (deltaPct >= 4 || !cur || curTotal <= 0) {
          status = 'swap_recommended';
          const deploySpecies = resolveSpecies(rec.pal.speciesId);
          const removeSpecies = cur ? resolveSpecies(cur.pal.speciesId) : null;
          const reasonLine = buildSwapReasonLine(
            exp.roleConfig.role,
            cur?.score ?? null,
            rec.score,
            deploySpecies.name,
            removeSpecies?.name ?? null,
          );
          const actionType: 'replace' | 'deploy_empty' = cur ? 'replace' : 'deploy_empty';
          const computedSwapId = `${base.id}:${exp.displaySlotNumber}:${cur?.pal.instanceId ?? 'empty'}:${rec.pal.instanceId}`;

          swapId = computedSwapId;
          swapActionType = actionType;
          swapReasonLine = reasonLine;

          swaps.push({
            id: computedSwapId,
            baseId: base.id,
            baseName: base.name,
            roleLabel: exp.roleConfig.label,
            slotNumber: exp.displaySlotNumber,
            actionType,
            removePal: cur?.pal ?? null,
            deployPal: rec.pal,
            deployScore: rec.score,
            removeScore: cur?.score ?? null,
            gainPct: Math.max(0, deltaPct),
            absoluteGain: Math.round(absGain * 100) / 100,
            gainLabel,
            reasonLine,
            sourceCoord: rec.pal.location.label,
          });
        } else {
          status = rec.score.missingTraits.length > 0 ? 'upgrade_opportunity' : 'optimal';
        }
      } else {
        // Unlinked template base: show optimal vs upgrade opportunity
        status = rec.score.missingTraits.length > 0 ? 'upgrade_opportunity' : 'optimal';
      }

      slotResults.push({
        baseId: base.id,
        roleConfigId: exp.roleConfig.id,
        role: exp.roleConfig.role,
        roleLabel: exp.roleConfig.label,
        slotIndex: exp.slotIndex,
        displaySlotNumber: exp.displaySlotNumber,
        isPinned: rec?.isPinned ?? false,
        desiredTraits: resolveDesiredTraitsForSlot(base, exp.roleConfig),
        recommendedPal: rec?.pal ?? null,
        recommendedScore: rec?.score ?? null,
        currentPal: cur?.pal ?? null,
        currentScore: cur?.score ?? null,
        status,
        deltaPct,
        gainLabel,
        swapId,
        swapActionType,
        swapReasonLine,
      });
    }

    swaps.sort((a, b) => (b.absoluteGain ?? 0) - (a.absoluteGain ?? 0) || b.gainPct - a.gainPct);
    totalAssigned += assignedCount;
    totalSwaps += swaps.length;

    const denom = Math.max(1, expandedSlots.length);
    const fillRatio = assignedCount / denom;
    // Honest Roster Fit %: how close this base is to the optimal setup from YOUR owned roster!
    const projectedEfficiencyPct = recommendedScoreSum > 0 ? Math.round(fillRatio * 100) : 0;
    let currentEfficiencyPct = base.linkedSaveBaseId
      ? recommendedScoreSum > 0
        ? Math.max(
            0,
            Math.min(
              projectedEfficiencyPct,
              Math.round((currentScoreSum / recommendedScoreSum) * projectedEfficiencyPct),
            ),
          )
        : 0
      : projectedEfficiencyPct;

    // Never contradict open swaps by showing 100% Roster Fit while swaps are still pending
    if (base.linkedSaveBaseId && swaps.length > 0 && projectedEfficiencyPct > 0) {
      currentEfficiencyPct = Math.max(
        0,
        Math.min(currentEfficiencyPct, Math.min(99, projectedEfficiencyPct - 1)),
      );
    }

    const avgSuitabilityLevel =
      suitabilityLvlCount > 0
        ? Math.round((suitabilityLvlSum / suitabilityLvlCount) * 10) / 10
        : 0;
    const endgamePotentialPct = Math.round(endgameEffSum / denom);

    // Collect ALL real in-game active base Pals from `allPals` (including protected Pals!)
    // that are NOT matched to any fixed role slot on this base -> quota-free active workers!
    const allActiveInSaveBase = base.linkedSaveBaseId
      ? allPals.filter(
          (p) => p.location.type === 'base' && p.location.baseId === base.linkedSaveBaseId,
        )
      : [];
    const matchedCurrentIds = new Set<string>();
    for (const cur of currentMatchedToSlot.values()) {
      matchedCurrentIds.add(cur.pal.instanceId);
    }

    const freeActiveWorkers: FreeBaseWorker[] = allActiveInSaveBase
      .filter((p) => !matchedCurrentIds.has(p.instanceId))
      .sort(
        (a, b) =>
          (a.location.slot ?? 999) - (b.location.slot ?? 999) ||
          a.instanceId.localeCompare(b.instanceId),
      )
      .map((pal) => {
        const sp = resolveSpecies(pal.speciesId);
        const { inferredRole, allSuitabilities, topSuitabilities } = inferPrimaryRoleForPal(pal);
        const ownedWorkSet = new Set<WorkType>(allSuitabilities.map((s) => s.workType));
        const availableExtraReasons: Array<'aura_support' | 'breeding_pen'> = [
          ...(sp.auraEffect ? (['aura_support'] as const) : []),
          'breeding_pen',
        ];
        const rawReqs = base.freeWorkerRequirements?.[pal.instanceId] ?? [];
        const requiredWorkTypes = Array.from(
          new Set(rawReqs.filter((wt): wt is WorkType => ownedWorkSet.has(wt as WorkType))),
        ).sort((a, b) => (WORK_TIE_PRIORITY[a] ?? 99) - (WORK_TIE_PRIORITY[b] ?? 99));
        const extraReqs: Array<'aura_support' | 'breeding_pen'> = [];
        if (rawReqs.includes('aura_support') && sp.auraEffect) extraReqs.push('aura_support');
        if (rawReqs.includes('breeding_pen')) extraReqs.push('breeding_pen');
        const requiredReasons: FreeWorkerReason[] = [...requiredWorkTypes, ...extraReqs];
        const hasExplicitReason = requiredReasons.length > 0;
        const isProtected = options.protectedPalIds.has(pal.instanceId);

        const isRanchPalProtectedWithoutReason =
          !hasExplicitReason &&
          isProtected &&
          (sp.workSuitabilities.farming ?? 0) > 0 &&
          (sp.ranchDrops?.length ?? 0) > 0 &&
          !pal.disabledWorks?.includes('farming');

        const activeRole: BaseRoleType =
          requiredWorkTypes.length > 0
            ? requiredWorkTypes[0]!
            : requiredReasons.includes('aura_support')
              ? 'aura_support'
              : requiredReasons.includes('breeding_pen')
                ? 'breeding_pen'
                : isRanchPalProtectedWithoutReason
                  ? 'farming'
                  : inferredRole;
        const desiredTraits =
          requiredWorkTypes.length > 0
            ? resolveDesiredTraitsForWorkSet(base, requiredWorkTypes)
            : resolveDesiredTraitsForSlot(base, { role: activeRole });
        const inferredScore =
          requiredWorkTypes.length > 0
            ? evaluatePalForWorkSet(pal, requiredWorkTypes, {
                nightMode247: options.nightMode247,
                customDesiredTraits: desiredTraits,
              })
            : evaluatePalForRole(pal, activeRole, {
                nightMode247: options.nightMode247,
                customDesiredTraits: desiredTraits,
              });

        return {
          pal,
          inferredRole: activeRole,
          inferredScore,
          desiredTraits,
          allSuitabilities,
          topSuitabilities,
          requiredReasons,
          requiredWorkTypes,
          hasExplicitReason,
          availableExtraReasons,
          isProtected,
        };
      });

    // Step 4: Targeted swap matching for free active workers:
    // - Workers with explicit reasons (`hasExplicitReason`): strict AND across work skills, same-drop compatibility for Ranch,
    //   same-aura for SAN Aura, same-species+gender for Breeding Pen.
    // - Workers marked "Blijft hier" (`isProtected`): protected from other bases & cross-species swaps,
    //   yet STILL receive direct SAME-SPECIES Palbox upgrades (better passives / ★-condense / output >= +4%)!
    // - Anti-self-cannibalization: never recruit another active Pal from THIS same base.
    // - Conflict-free Hungarian matching so 2 free workers never claim the same Palbox replacement.
    const reqWorkers = freeActiveWorkers.filter(
      (fw) => (fw.hasExplicitReason || fw.isProtected) && fw.inferredScore.totalScore > 0,
    );
    if (reqWorkers.length > 0) {
      const externalCandidates = eligiblePool.filter(
        (p) =>
          !usedPalIds.has(p.instanceId) &&
          !(p.location.type === 'base' && p.location.baseId === base.linkedSaveBaseId),
      );
      const reqSelfIds = new Set(reqWorkers.map((fw) => fw.pal.instanceId));
      const reqCandidateScoreCache = new Map<number, Map<string, ScoreBreakdown>>();
      const shortListIds = new Set<string>();

      reqWorkers.forEach((fw, rowIdx) => {
        shortListIds.add(fw.pal.instanceId);
        const rowMap = new Map<string, ScoreBreakdown>();
        rowMap.set(fw.pal.instanceId, fw.inferredScore);

        const scoredExt: Array<{ id: string; score: number }> = [];
        const curSp = resolveSpecies(fw.pal.speciesId);
        const isBreedingPenReason =
          fw.requiredWorkTypes.length === 0 && fw.requiredReasons.includes('breeding_pen');
        const isAuraReason =
          fw.requiredWorkTypes.length === 0 && fw.requiredReasons.includes('aura_support');
        const isSameSpeciesOnly = fw.isProtected || isBreedingPenReason;
        const requiresSameGender =
          isBreedingPenReason && !fw.isProtected && fw.pal.gender !== 'Unknown';
        const requiresFarming =
          fw.requiredWorkTypes.includes('farming') ||
          (fw.requiredWorkTypes.length === 0 && fw.inferredRole === 'farming');

        for (const cand of externalCandidates) {
          const spCand = resolveSpecies(cand.speciesId);
          if (isSameSpeciesOnly && spCand.id !== curSp.id) {
            continue;
          }
          if (requiresSameGender && cand.gender !== fw.pal.gender) {
            continue;
          }
          if (fw.requiredWorkTypes.length > 0) {
            if (!fw.requiredWorkTypes.every((wt) => (spCand.workSuitabilities[wt] ?? 0) > 0)) {
              continue;
            }
            if (requiresFarming && !areRanchDropsCompatible(fw.pal.speciesId, cand.speciesId)) {
              continue;
            }
          } else if (isAuraReason) {
            if (!spCand.auraEffect) continue;
            if (curSp.auraEffect && spCand.auraEffect !== curSp.auraEffect) continue;
          } else if (requiresFarming && !areRanchDropsCompatible(fw.pal.speciesId, cand.speciesId)) {
            continue;
          }

          const bd =
            fw.requiredWorkTypes.length > 0
              ? evaluatePalForWorkSet(cand, fw.requiredWorkTypes, {
                  nightMode247: options.nightMode247,
                  customDesiredTraits: fw.desiredTraits,
                })
              : evaluatePalForRole(cand, fw.inferredRole, {
                  nightMode247: options.nightMode247,
                  customDesiredTraits: fw.desiredTraits,
                });
          if (bd.totalScore > 0) {
            rowMap.set(cand.instanceId, bd);
            scoredExt.push({ id: cand.instanceId, score: bd.totalScore });
          }
        }

        scoredExt.sort((a, b) => b.score - a.score);
        for (const item of scoredExt.slice(0, Math.max(reqWorkers.length + 10, 20))) {
          shortListIds.add(item.id);
        }
        reqCandidateScoreCache.set(rowIdx, rowMap);
      });

      const candidatePoolForReq: ParsedPal[] = [
        ...reqWorkers.map((fw) => fw.pal),
        ...externalCandidates.filter(
          (p) => shortListIds.has(p.instanceId) && !reqSelfIds.has(p.instanceId),
        ),
      ];

      const reqWeights: number[][] = reqWorkers.map((fw, rowIdx) => {
        const rowMap = reqCandidateScoreCache.get(rowIdx);
        const curTotal = fw.inferredScore.totalScore;
        return candidatePoolForReq.map((cand) => {
          if (reqSelfIds.has(cand.instanceId) && cand.instanceId !== fw.pal.instanceId) {
            return 0; // Anti-self-cannibalization across sibling free workers on same base
          }
          const bd = rowMap?.get(cand.instanceId);
          if (!bd || bd.totalScore <= 0) return 0;
          if (cand.instanceId === fw.pal.instanceId) {
            return bd.totalScore * (1 + antiChurn);
          }
          // Only compete for an external Pal if it genuinely clears the >= 4% swap commit threshold,
          // so a sub-threshold (<4%) match can never steal a Palbox candidate from a sibling worker!
          const deltaPct =
            curTotal > 0 ? Math.round(((bd.totalScore - curTotal) / curTotal) * 100) : 100;
          if (deltaPct < 4) return 0;
          return bd.totalScore;
        });
      });

      const matchedCols = solveMaxWeightMatching(reqWeights);

      for (let r = 0; r < reqWorkers.length; r++) {
        const fw = reqWorkers[r]!;
        const col = matchedCols[r] ?? -1;
        const chosen = col >= 0 ? candidatePoolForReq[col] : undefined;
        const chosenScore = chosen ? reqCandidateScoreCache.get(r)?.get(chosen.instanceId) : undefined;

        if (chosen && chosenScore && chosen.instanceId !== fw.pal.instanceId && chosenScore.totalScore > 0) {
          const curTotal = fw.inferredScore.totalScore;
          const deltaPct =
            curTotal > 0
              ? Math.round(((chosenScore.totalScore - curTotal) / curTotal) * 100)
              : 100;

          if (deltaPct >= 4) {
            usedPalIds.add(chosen.instanceId);
            assignedPalIds[chosen.instanceId] = base.id;

            const gainLabel = formatRoiGain(deltaPct, 'output');
            const swapId = `${base.id}:free:${fw.pal.instanceId}:${chosen.instanceId}`;
            const curSp = resolveSpecies(fw.pal.speciesId);
            const chosenSp = resolveSpecies(chosen.speciesId);
            const reasonLine =
              fw.requiredWorkTypes.length > 0
                ? buildMultiSkillSwapReasonLine(
                    fw.requiredWorkTypes,
                    fw.pal,
                    chosen,
                    fw.inferredScore,
                    chosenScore,
                  )
                : buildSwapReasonLine(
                    fw.inferredRole,
                    fw.inferredScore,
                    chosenScore,
                    chosenSp.name,
                    curSp.name,
                  );
            const roleLabel = buildFreeWorkerRoleLabel(fw);
            const isSameSpeciesSwap = fw.isProtected || chosenSp.id === curSp.id;

            fw.recommendedReplacement = chosen;
            fw.recommendedScore = chosenScore;
            fw.isSameSpeciesSwap = isSameSpeciesSwap;
            fw.swapId = swapId;
            fw.swapGainPct = deltaPct;
            fw.swapGainLabel = gainLabel;
            fw.swapReasonLine = reasonLine;

            swaps.push({
              id: swapId,
              baseId: base.id,
              baseName: base.name,
              roleLabel,
              slotNumber: fw.pal.location.slot ?? expandedSlots.length + r + 1,
              actionType: 'replace',
              removePal: fw.pal,
              deployPal: chosen,
              deployScore: chosenScore,
              removeScore: fw.inferredScore,
              gainPct: deltaPct,
              absoluteGain: Math.round(Math.max(0, chosenScore.totalScore - curTotal) * 100) / 100,
              gainLabel,
              reasonLine,
              sourceCoord: chosen.location.label,
              ...(fw.isProtected ? { isSameSpeciesUpgrade: true } : {}),
            });
            totalSwaps += 1;
            continue;
          }
        }

        // Keep current free worker reserved for this base so lower-priority bases don't steal it
        if (!fw.isProtected && !usedPalIds.has(fw.pal.instanceId)) {
          usedPalIds.add(fw.pal.instanceId);
          assignedPalIds[fw.pal.instanceId] = base.id;
        }
      }

      if (swaps.length > 1) {
        swaps.sort((a, b) => (b.absoluteGain ?? 0) - (a.absoluteGain ?? 0) || b.gainPct - a.gainPct);
      }
    }

    baseResults.push({
      baseId: base.id,
      baseName: base.name,
      priority: base.priority,
      maxSlots: base.maxSlots,
      reservedBreedingSlots,
      configuredSlotCount: expandedSlots.length,
      assignedCount,
      openCount,
      activeInSaveCount: allActiveInSaveBase.length,
      currentEfficiencyPct,
      projectedEfficiencyPct,
      avgSuitabilityLevel,
      endgamePotentialPct,
      slots: slotResults,
      freeActiveWorkers,
      swaps,
    });
  }

  // Second pass: mark free active workers that another base with fixed quotas wants to recruit
  const baseNameById = new Map(baseResults.map((b) => [b.baseId, b.baseName]));
  for (const res of baseResults) {
    for (const fw of res.freeActiveWorkers) {
      const targetBaseId = assignedPalIds[fw.pal.instanceId];
      if (targetBaseId && targetBaseId !== res.baseId) {
        fw.claimedByBaseId = targetBaseId;
        fw.claimedByBaseName = baseNameById.get(targetBaseId) ?? 'Andere base';
      }
    }
  }

  return {
    bases: baseResults,
    assignedPalIds,
    totalAssigned,
    totalCapacity,
    totalSwaps,
  };
}

function matchCurrentWorkersToSlots(
  base: BaseConfig,
  expandedSlots: ExpandedSlot[],
  currentWorkers: ParsedPal[],
  recommended: Map<number, { pal: ParsedPal; score: ScoreBreakdown; isPinned: boolean }>,
  nightMode247: boolean,
): Map<number, { pal: ParsedPal; score: ScoreBreakdown }> {
  const result = new Map<number, { pal: ParsedPal; score: ScoreBreakdown }>();
  if (currentWorkers.length === 0) return result;

  const remainingWorkers = new Map<string, ParsedPal>(currentWorkers.map((w) => [w.instanceId, w]));

  // First keep any Pal that is ALREADY recommended for a slot on that exact slot
  for (const [slotIdx, rec] of recommended.entries()) {
    if (remainingWorkers.has(rec.pal.instanceId)) {
      result.set(slotIdx, { pal: rec.pal, score: rec.score });
      remainingWorkers.delete(rec.pal.instanceId);
    }
  }

  // Next map leftover current workers to remaining unmatched slots by best fit
  const unmatchedSlotIndices = expandedSlots
    .map((_, idx) => idx)
    .filter((idx) => !result.has(idx));
  const leftoverList = Array.from(remainingWorkers.values());

  if (unmatchedSlotIndices.length > 0 && leftoverList.length > 0) {
    const scoreMatrix: number[][] = unmatchedSlotIndices.map((slotIdx) => {
      const rc = expandedSlots[slotIdx]!.roleConfig;
      return leftoverList.map((pal) => {
        const bd = evaluatePalForRole(pal, rc.role, {
          nightMode247,
          customDesiredTraits: resolveDesiredTraitsForSlot(base, rc),
          requiredSpeciesIds: rc.requiredSpeciesIds,
        });
        return bd.totalScore > 0 ? bd.totalScore : 0.01; // Allow mapping even suboptimal current worker
      });
    });

    const matched = solveMaxWeightMatching(scoreMatrix);
    for (let r = 0; r < unmatchedSlotIndices.length; r++) {
      const col = matched[r] ?? -1;
      if (col >= 0 && col < leftoverList.length) {
        const slotIdx = unmatchedSlotIndices[r]!;
        const pal = leftoverList[col]!;
        const rc = expandedSlots[slotIdx]!.roleConfig;
        const score = evaluatePalForRole(pal, rc.role, {
          nightMode247,
          customDesiredTraits: resolveDesiredTraitsForSlot(base, rc),
          requiredSpeciesIds: rc.requiredSpeciesIds,
        });
        result.set(slotIdx, { pal, score });
      }
    }
  }

  return result;
}

function fmtSignedPct(val: number): string {
  return val > 0 ? `+${val}%` : `${val}%`;
}

export function buildSwapReasonLine(
  role: BaseRoleSlotConfig['role'],
  cur: ScoreBreakdown | null,
  rec: ScoreBreakdown,
  deployName: string,
  _removeName: string | null,
): string {
  const parts: string[] = [];
  let hasExplicitDelta = false;

  const roleShortLabel =
    role === 'ranch_specific' || role === 'farming'
      ? 'Ranch'
      : role === 'breeding_pen'
        ? 'Breeding'
        : role === 'aura_support'
          ? 'Aura'
          : WORK_TYPE_LABELS[role as WorkType] ?? role;

  const curEligible = Boolean(cur && cur.totalScore > 0);

  if (role === 'ranch_specific' || role === 'farming') {
    if (cur && !curEligible) {
      parts.push(`Geen ${role === 'ranch_specific' ? deployName : 'Ranch'} → ${rec.badges[0] ?? 'Ranch'}`);
      hasExplicitDelta = true;
    } else if (cur && cur.badges[0] && rec.badges[0] && cur.badges[0] !== rec.badges[0]) {
      parts.push(`${cur.badges[0]} → ${rec.badges[0]}`);
      hasExplicitDelta = true;
    } else {
      parts.push(rec.badges[0] ?? 'Ranch upgrade');
    }
  } else if (role === 'aura_support') {
    if (cur && !curEligible) {
      parts.push(`Geen aura → ${rec.badges[0] ?? `${deployName} aura`}`);
      hasExplicitDelta = true;
    } else {
      parts.push(rec.badges[0] ?? `${deployName} aura`);
      const curStar = cur?.badges.find((b) => b.startsWith('★')) ?? '★0';
      const recStar = rec.badges.find((b) => b.startsWith('★')) ?? '★0';
      if (curEligible && curStar !== recStar) {
        parts.push(`${curStar} → ${recStar}`);
        hasExplicitDelta = true;
      }
    }
  } else if (cur && (!curEligible || cur.effectiveLevel <= 0) && rec.effectiveLevel > 0) {
    parts.push(`Geen ${roleShortLabel} → ${roleShortLabel} Lv ${rec.effectiveLevel}`);
    hasExplicitDelta = true;
  } else if (cur && cur.effectiveLevel > 0 && rec.effectiveLevel > 0 && cur.effectiveLevel !== rec.effectiveLevel) {
    parts.push(`${roleShortLabel} Lv ${cur.effectiveLevel} → Lv ${rec.effectiveLevel}`);
    hasExplicitDelta = true;
  } else if (rec.effectiveLevel > 0) {
    parts.push(`${roleShortLabel} Lv ${rec.effectiveLevel}`);
  }

  let speedDroppedForCustomTraits = false;
  if (role === 'transporting') {
    const recSpd = Math.round((rec.moveSpeedMultiplier - 1) * 100);
    const curSpd = curEligible && cur ? Math.round((cur.moveSpeedMultiplier - 1) * 100) : null;
    if (curSpd !== null && curSpd !== recSpd) {
      parts.push(`${fmtSignedPct(curSpd)} → ${fmtSignedPct(recSpd)} Move Speed`);
      hasExplicitDelta = true;
      if (recSpd < curSpd) speedDroppedForCustomTraits = true;
    } else if (curSpd === null && recSpd > 0) {
      parts.push(`+${recSpd}% Move Speed`);
    }
  } else if (role === 'ranch_specific' || role === 'farming') {
    const recWs = Math.round((rec.workSpeedMultiplier - 1) * 100);
    const curWs = curEligible && cur ? Math.round((cur.workSpeedMultiplier - 1) * 100) : null;
    if (curWs !== null && curWs !== recWs) {
      parts.push(`${fmtSignedPct(curWs)} → ${fmtSignedPct(recWs)} WS`);
      hasExplicitDelta = true;
      if (recWs < curWs) speedDroppedForCustomTraits = true;
    } else if (curWs === null && recWs > 0) {
      parts.push(`+${recWs}% WS`);
    }
  } else if (role !== 'aura_support' && role !== 'breeding_pen') {
    const recWs = Math.round((rec.workSpeedMultiplier - 1) * 100);
    const curWs = curEligible && cur ? Math.round((cur.workSpeedMultiplier - 1) * 100) : null;
    if (curWs !== null && curWs !== recWs) {
      parts.push(`${fmtSignedPct(curWs)} → ${fmtSignedPct(recWs)} WS`);
      hasExplicitDelta = true;
      if (recWs < curWs) speedDroppedForCustomTraits = true;
    } else if (curWs === null && recWs > 0) {
      parts.push(`+${recWs}% WS`);
    }
  }

  if (rec.is247 && (!cur || !cur.is247)) {
    parts.push(rec.isDarkFree247 ? '24/7 Dark' : '24/7 Nocturnal');
    hasExplicitDelta = true;
  }

  if (curEligible && cur) {
    const traitDiff = rec.matchedTraits.length - cur.matchedTraits.length;
    if (traitDiff > 0 && (!hasExplicitDelta || speedDroppedForCustomTraits)) {
      parts.push(`+${traitDiff} gewenste trait${traitDiff === 1 ? '' : 's'}`);
    } else if (!hasExplicitDelta && role === 'cooling' && rec.totalScore > cur.totalScore) {
      parts.push('Betere SAN/honger-sustain');
    } else if (!hasExplicitDelta && role === 'transporting' && rec.totalScore > cur.totalScore) {
      parts.push('Hogere basis-loopsnelheid');
    }
  }

  return parts.join(' · ') || rec.whySummary;
}

export function buildFreeWorkerRoleLabel(fw: Pick<FreeBaseWorker, 'pal' | 'inferredRole' | 'requiredReasons' | 'requiredWorkTypes' | 'isProtected'>): string {
  const dropLabel = getRanchDropLabel(fw.pal.speciesId);
  let baseLabel: string;
  if (fw.requiredWorkTypes.length > 0) {
    baseLabel = fw.requiredWorkTypes
      .map((wt) => (wt === 'farming' && dropLabel ? `Ranch (${dropLabel})` : WORK_TYPE_LABELS[wt]))
      .join(' + ');
  } else if (fw.requiredReasons.includes('aura_support')) {
    baseLabel = 'SAN Aura';
  } else if (fw.requiredReasons.includes('breeding_pen')) {
    baseLabel = 'Breeding Pen';
  } else if (fw.inferredRole === 'farming' || fw.inferredRole === 'ranch_specific') {
    baseLabel = dropLabel ? `Ranch (${dropLabel})` : 'Ranch';
  } else if (fw.inferredRole === 'aura_support') {
    baseLabel = 'SAN Aura';
  } else if (fw.inferredRole === 'breeding_pen') {
    baseLabel = 'Breeding Pen';
  } else {
    baseLabel = WORK_TYPE_LABELS[fw.inferredRole as WorkType] ?? fw.inferredRole;
  }
  return fw.isProtected ? `${baseLabel} · Blijft hier` : `${baseLabel} · Vereist`;
}

export function buildMultiSkillSwapReasonLine(
  requiredWorkTypes: WorkType[],
  curPal: ParsedPal,
  recPal: ParsedPal,
  curScore: ScoreBreakdown,
  recScore: ScoreBreakdown,
): string {
  if (requiredWorkTypes.length === 1) {
    const wt = requiredWorkTypes[0]!;
    return buildSwapReasonLine(
      wt,
      curScore,
      recScore,
      resolveSpecies(recPal.speciesId).name,
      resolveSpecies(curPal.speciesId).name,
    );
  }

  const curSp = resolveSpecies(curPal.speciesId);
  const recSp = resolveSpecies(recPal.speciesId);
  const parts: string[] = [];
  let hasExplicitDelta = false;

  for (const wt of requiredWorkTypes) {
    const curLv = (curSp.workSuitabilities[wt] ?? 0) + (curPal.condenseRank >= 4 ? 1 : 0) + (curPal.appliedBooks[wt] ?? 0);
    const recLv = (recSp.workSuitabilities[wt] ?? 0) + (recPal.condenseRank >= 4 ? 1 : 0) + (recPal.appliedBooks[wt] ?? 0);
    const label = WORK_TYPE_LABELS[wt];
    if (curLv !== recLv) {
      parts.push(`${label} Lv ${curLv} → Lv ${recLv}`);
      hasExplicitDelta = true;
    } else {
      parts.push(`${label} Lv ${recLv}`);
    }
  }

  if (requiredWorkTypes.includes('farming') && curPal.condenseRank !== recPal.condenseRank) {
    parts.push(`★${curPal.condenseRank} → ★${recPal.condenseRank}`);
    hasExplicitDelta = true;
  }

  const usesWorkSpeed = requiredWorkTypes.some((wt) => wt !== 'transporting' && wt !== 'cooling');
  const curWs = Math.round((curScore.workSpeedMultiplier - 1) * 100);
  const recWs = Math.round((recScore.workSpeedMultiplier - 1) * 100);
  if (usesWorkSpeed && curWs !== recWs) {
    parts.push(`${fmtSignedPct(curWs)} → ${fmtSignedPct(recWs)} WS`);
    hasExplicitDelta = true;
  }

  if (requiredWorkTypes.includes('transporting')) {
    const curSpd = Math.round((curScore.moveSpeedMultiplier - 1) * 100);
    const recSpd = Math.round((recScore.moveSpeedMultiplier - 1) * 100);
    if (curSpd !== recSpd) {
      parts.push(`${fmtSignedPct(curSpd)} → ${fmtSignedPct(recSpd)} Move Speed`);
      hasExplicitDelta = true;
    }
  }

  if (recScore.is247 && !curScore.is247) {
    parts.push(recScore.isDarkFree247 ? '24/7 Dark' : '24/7 Nocturnal');
    hasExplicitDelta = true;
  }

  const traitDiff = recScore.matchedTraits.length - curScore.matchedTraits.length;
  if (traitDiff > 0 && (!hasExplicitDelta || (usesWorkSpeed && recWs < curWs))) {
    parts.push(`+${traitDiff} gewenste trait${traitDiff === 1 ? '' : 's'}`);
  }

  return parts.join(' · ') || recScore.whySummary;
}
