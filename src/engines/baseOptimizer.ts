import { evaluatePalForRole } from './workScore';
import { resolveDesiredTraitsForSlot } from '../data/baseTemplates';
import { resolveSpecies, WORK_TYPE_LABELS } from '../data/registry';
import { formatRoiGain } from '../utils/formatters';
import type {
  AssignedSlotResult,
  BaseConfig,
  BaseOptimizationResult,
  BaseRoleSlotConfig,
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
  const eligiblePool = allPals.filter((pal) => {
    if (options.excludePartyPals && pal.location.type === 'party') return false;
    if (options.protectedPalIds.has(pal.instanceId)) return false;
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

          swaps.push({
            id: `${base.id}:${exp.displaySlotNumber}:${cur?.pal.instanceId ?? 'empty'}:${rec.pal.instanceId}`,
            baseId: base.id,
            baseName: base.name,
            roleLabel: exp.roleConfig.label,
            slotNumber: exp.displaySlotNumber,
            actionType: cur ? 'replace' : 'deploy_empty',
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

    baseResults.push({
      baseId: base.id,
      baseName: base.name,
      priority: base.priority,
      maxSlots: base.maxSlots,
      reservedBreedingSlots,
      configuredSlotCount: expandedSlots.length,
      assignedCount,
      openCount,
      currentEfficiencyPct,
      projectedEfficiencyPct,
      avgSuitabilityLevel,
      endgamePotentialPct,
      slots: slotResults,
      swaps,
    });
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

export function buildSwapReasonLine(
  role: BaseRoleSlotConfig['role'],
  cur: ScoreBreakdown | null,
  rec: ScoreBreakdown,
  deployName: string,
  _removeName: string | null,
): string {
  const parts: string[] = [];
  const roleShortLabel =
    role === 'ranch_specific' || role === 'farming'
      ? 'Ranch'
      : role === 'breeding_pen'
        ? 'Breeding'
        : role === 'aura_support'
          ? 'Aura'
          : WORK_TYPE_LABELS[role as WorkType] ?? role;

  if (role === 'ranch_specific' || role === 'farming') {
    parts.push(rec.badges[0] ?? 'Ranch upgrade');
  } else if (role === 'aura_support') {
    parts.push(rec.badges[0] ?? `${deployName} aura`);
  } else if (cur && cur.effectiveLevel > 0 && rec.effectiveLevel > 0 && cur.effectiveLevel !== rec.effectiveLevel) {
    parts.push(`${roleShortLabel} Lv ${cur.effectiveLevel} → Lv ${rec.effectiveLevel}`);
  } else if (rec.effectiveLevel > 0) {
    parts.push(`${roleShortLabel} Lv ${rec.effectiveLevel}`);
  }

  if (role === 'transporting') {
    const spd = Math.round((rec.moveSpeedMultiplier - 1) * 100);
    if (spd > 0) parts.push(`+${spd}% Move Speed`);
  } else if (role !== 'ranch_specific' && role !== 'farming' && role !== 'aura_support') {
    const ws = Math.round((rec.workSpeedMultiplier - 1) * 100);
    if (ws > 0) parts.push(`+${ws}% WS`);
  }

  if (rec.is247 && (!cur || !cur.is247)) {
    parts.push(rec.isDarkFree247 ? '24/7 Dark' : '24/7 Nocturnal');
  }

  return parts.join(' · ') || rec.whySummary;
}
