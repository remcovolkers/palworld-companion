import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Egg,
  FlaskConical,
  GitBranch,
  MapPin,
  Pin,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ALL_SPECIES, resolveSpecies, WORK_TYPE_LABELS } from '../../data/registry';
import { getAcquisitionForSpecies } from '../../data/acquisition';
import { getRanchDropInfoForSpecies } from '../../data/ranchCatalog';
import { calculateOffspring, getBreedingGraph } from '../../engines/breedingMath';
import {
  buildOwnedSpeciesIndex,
  evaluateRecipeOwnership,
  findTwoStepRecipesForTarget,
  type EvaluatedBreedingRecipe,
  type TwoStepBreedingPath,
} from '../../engines/explorerMath';
import { createOneStepPen, createTwoStepPen } from '../../engines/activePens';
import { useAppStore } from '../../store/useAppStore';
import { PalAvatar } from '../common/PalAvatar';
import { CoordPill } from '../common/TraitPill';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import type { EggsBySpeciesMap, ParsedPal, RanchOverview, WorkType } from '../../types/palworld';

interface BreedingExplorerViewProps {
  ownedPals: ParsedPal[];
  eggsBySpecies?: EggsBySpeciesMap;
  ranchOverview?: RanchOverview;
}

type ExplorerMode = 'target' | 'pair' | 'one_parent';
type OwnershipFilter = 'owned_ready' | 'all';

const QUICK_PICKS = [
  'Anubis',
  'Umihebi_Fire',
  'ThunderDragonMan',
  'BlackMetalDragon',
  'GhostDragon',
  'LazyCatfish_Gold',
  'IceFox',
  'WhiteMoth_Neutral',
];

const SORTED_ALL_SPECIES = [...ALL_SPECIES].sort((a, b) => a.name.localeCompare(b.name));

export const BreedingExplorerView: React.FC<BreedingExplorerViewProps> = ({
  ownedPals,
  eggsBySpecies,
  ranchOverview,
}) => {
  const explorerTargetSpeciesId = useAppStore((s) => s.explorerTargetSpeciesId);
  const addActivePen = useAppStore((s) => s.addActivePen);
  const openActivePen = useAppStore((s) => s.openActivePen);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [mode, setMode] = useState<ExplorerMode>('target');
  const [targetId, setTargetId] = useState<string>(explorerTargetSpeciesId || 'Anubis');
  const [pairAId, setPairAId] = useState<string>('Anubis');
  const [pairBId, setPairBId] = useState<string>('BlackMetalDragon');
  const [oneParentId, setOneParentId] = useState<string>('Anubis');

  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('owned_ready');
  const [parentQuery, setParentQuery] = useState('');
  const [oneParentChildQuery, setOneParentChildQuery] = useState('');
  const [showTwoStep, setShowTwoStep] = useState(false);

  useEffect(() => {
    if (explorerTargetSpeciesId) {
      setTargetId(resolveSpecies(explorerTargetSpeciesId).id);
      setMode('target');
    }
  }, [explorerTargetSpeciesId]);

  const ownedIndex = useMemo(() => buildOwnedSpeciesIndex(ownedPals), [ownedPals]);
  const graph = useMemo(() => getBreedingGraph(), []);

  const getEggCount = (speciesId: string): number => {
    if (!eggsBySpecies) return 0;
    const direct = eggsBySpecies[speciesId];
    if (direct) return direct.total;
    const low = speciesId.toLowerCase();
    for (const [k, v] of Object.entries(eggsBySpecies)) {
      if (k.toLowerCase() === low) return v.total;
    }
    return 0;
  };

  // Mode 1: Recipes for target species
  const targetRecipes = useMemo(() => {
    const sp = resolveSpecies(targetId);
    const raw = graph.recipesByChild.get(sp.id) ?? [];
    const evaluated = raw.map((r) => evaluateRecipeOwnership(r, ownedIndex));
    const statusOrder = { ready: 0, needs_reverser: 1, partial: 2, missing: 3 };
    return evaluated.sort((a, b) => {
      const sDiff = statusOrder[a.status] - statusOrder[b.status];
      if (sDiff !== 0) return sDiff;
      if (a.recipe.isUniqueCombo !== b.recipe.isUniqueCombo) {
        return a.recipe.isUniqueCombo ? -1 : 1;
      }
      const sameA = a.recipe.parentA === a.recipe.parentB ? 1 : 0;
      const sameB = b.recipe.parentA === b.recipe.parentB ? 1 : 0;
      if (sameA !== sameB) return sameA - sameB;
      return resolveSpecies(a.recipe.parentA).name.localeCompare(
        resolveSpecies(b.recipe.parentA).name,
      );
    });
  }, [targetId, graph, ownedIndex]);

  const readyOrReverserCount = useMemo(
    () => targetRecipes.filter((r) => r.status === 'ready' || r.status === 'needs_reverser').length,
    [targetRecipes],
  );

  const visibleTargetRecipes = useMemo(() => {
    const q = parentQuery.trim().toLowerCase();
    return targetRecipes
      .filter((ev) => {
        if (
          ownershipFilter === 'owned_ready' &&
          ev.status !== 'ready' &&
          ev.status !== 'needs_reverser'
        ) {
          return false;
        }
        if (!q) return true;
        const pA = resolveSpecies(ev.recipe.parentA).name.toLowerCase();
        const pB = resolveSpecies(ev.recipe.parentB).name.toLowerCase();
        return pA.includes(q) || pB.includes(q);
      })
      .slice(0, 60);
  }, [targetRecipes, ownershipFilter, parentQuery]);

  const twoStepPaths = useMemo(() => {
    if (!showTwoStep && readyOrReverserCount > 0) return [];
    return findTwoStepRecipesForTarget(targetId, ownedIndex, 10);
  }, [targetId, ownedIndex, showTwoStep, readyOrReverserCount]);

  // Mode 2: Pair A + B -> Child
  const pairResult = useMemo(() => {
    const calc = calculateOffspring(pairAId, pairBId);
    const recipe = {
      parentA: resolveSpecies(pairAId).id,
      parentB: resolveSpecies(pairBId).id,
      child: calc.childId,
      isUniqueCombo: calc.isUniqueCombo,
    };
    return evaluateRecipeOwnership(recipe, ownedIndex);
  }, [pairAId, pairBId, ownedIndex]);

  // Mode 3: One parent -> All offspring
  const oneParentRecipes = useMemo(() => {
    const pId = resolveSpecies(oneParentId).id;
    const raw = graph.recipesByParent.get(pId) ?? [];
    const q = oneParentChildQuery.trim().toLowerCase();
    const evaluated = raw
      .map((r) => {
        const normalized =
          r.parentA === pId ? r : { ...r, parentA: r.parentB, parentB: r.parentA };
        return evaluateRecipeOwnership(normalized, ownedIndex);
      })
      .filter((ev) => {
        if (
          ownershipFilter === 'owned_ready' &&
          ev.status !== 'ready' &&
          ev.status !== 'needs_reverser'
        ) {
          return false;
        }
        if (!q) return true;
        const ch = resolveSpecies(ev.recipe.child);
        const pB = resolveSpecies(ev.recipe.parentB);
        return (
          ch.name.toLowerCase().includes(q) ||
          pB.name.toLowerCase().includes(q) ||
          Object.keys(ch.workSuitabilities).some((w) =>
            (WORK_TYPE_LABELS[w as WorkType] ?? w).toLowerCase().includes(q),
          )
        );
      });

    const statusOrder = { ready: 0, needs_reverser: 1, partial: 2, missing: 3 };
    return evaluated
      .sort((a, b) => {
        const sDiff = statusOrder[a.status] - statusOrder[b.status];
        if (sDiff !== 0) return sDiff;
        const cA = resolveSpecies(a.recipe.child);
        const cB = resolveSpecies(b.recipe.child);
        return cA.combiRank - cB.combiRank || cA.name.localeCompare(cB.name);
      })
      .slice(0, 60);
  }, [oneParentId, graph, ownedIndex, ownershipFilter, oneParentChildQuery]);

  const pinOneStep = (ev: EvaluatedBreedingRecipe) => {
    const pen = createOneStepPen({
      parentASpeciesId: ev.recipe.parentA,
      parentBSpeciesId: ev.recipe.parentB,
      childSpeciesId: ev.recipe.child,
      ownedPals,
      parentA: ev.suggestedParentA,
      parentB: ev.suggestedParentB,
      isUniqueCombo: ev.recipe.isUniqueCombo,
      needsPalReverser: ev.needsPalReverser,
    });
    addActivePen(pen);
    openActivePen(pen.id);
  };

  const pinTwoStep = (path: TwoStepBreedingPath) => {
    const pen = createTwoStepPen({
      step1ParentAId: path.step1.recipe.parentA,
      step1ParentBId: path.step1.recipe.parentB,
      intermediateSpeciesId: path.intermediateSpeciesId,
      step2PartnerId: path.step2.ownedPartnerSpeciesId,
      finalSpeciesId: path.targetSpeciesId,
      ownedPals,
      step1ParentA: path.step1.suggestedParentA,
      step1ParentB: path.step1.suggestedParentB,
      step2Partner: path.step2.suggestedPartner,
      step1NeedsReverser: path.step1.needsPalReverser,
      neededIntermediateGender: path.step2.neededIntermediateGender ?? 'any',
    });
    addActivePen(pen);
    openActivePen(pen.id);
  };

  const detailSpeciesId =
    mode === 'target' ? targetId : mode === 'pair' ? pairResult.recipe.child : oneParentId;

  return (
    <div className="space-y-4" data-testid="breeding-explorer-view">
      {/* Compact Picker & Neutral Mode Switcher (single searchable combobox per Pal!) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3.5">
        <div
          role="group"
          aria-label="Explorer modus"
          className="grid grid-cols-3 sm:inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 w-full sm:w-auto"
        >
          {(
            [
              { id: 'target', label: 'Hoe maak ik X?', shortLabel: 'Doel-Pal', icon: Compass },
              { id: 'pair', label: 'Pal A + Pal B', shortLabel: 'A + B', icon: FlaskConical },
              { id: 'one_parent', label: 'Met 1 ouder', shortLabel: '1 ouder', icon: Users },
            ] as Array<{
              id: ExplorerMode;
              label: string;
              shortLabel: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`explorer-mode-${m.id}`}
                aria-pressed={active}
                onClick={() => setMode(m.id)}
                className={`min-h-10 sm:min-h-9 px-2.5 sm:px-3 rounded-md border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{m.shortLabel}</span>
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mode Pickers */}
        {mode === 'target' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <SearchablePalCombobox
              id="explorer-target-select"
              label="Doel-Pal"
              value={targetId}
              onChange={setTargetId}
              ownedIndex={ownedIndex}
            />
            <div>
              <label
                htmlFor="explorer-parent-filter"
                className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Filter op ouder-naam
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="explorer-parent-filter"
                  type="text"
                  value={parentQuery}
                  onChange={(e) => setParentQuery(e.target.value)}
                  placeholder="Bijv. Anubis, Grizzbolt..."
                  className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
                {parentQuery && (
                  <button
                    type="button"
                    onClick={() => setParentQuery('')}
                    aria-label="Filter wissen"
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 h-11 w-11 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {mode === 'pair' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <SearchablePalCombobox
              id="explorer-pair-a"
              label="Ouder A"
              value={pairAId}
              onChange={setPairAId}
              ownedIndex={ownedIndex}
            />
            <SearchablePalCombobox
              id="explorer-pair-b"
              label="Ouder B"
              value={pairBId}
              onChange={setPairBId}
              ownedIndex={ownedIndex}
            />
          </div>
        )}

        {mode === 'one_parent' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <SearchablePalCombobox
              id="explorer-one-parent"
              label="Vaste ouder"
              value={oneParentId}
              onChange={setOneParentId}
              ownedIndex={ownedIndex}
            />
            <div>
              <label
                htmlFor="explorer-child-filter"
                className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-1"
              >
                Filter uitkomst op Pal of werk-skill
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="explorer-child-filter"
                  type="text"
                  value={oneParentChildQuery}
                  onChange={(e) => setOneParentChildQuery(e.target.value)}
                  placeholder="Bijv. Kindling, Mining, Orserk..."
                  className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
                {oneParentChildQuery && (
                  <button
                    type="button"
                    onClick={() => setOneParentChildQuery('')}
                    aria-label="Filter wissen"
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 h-11 w-11 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Compact Pal Spotlight Strip with Progressive Disclosure for Details & Locations */}
      <PalSpotlightCard
        speciesId={detailSpeciesId}
        ownedCount={ownedIndex.get(resolveSpecies(detailSpeciesId).id)?.total ?? 0}
        eggCount={getEggCount(resolveSpecies(detailSpeciesId).id)}
        ranchOverview={ranchOverview}
        onOpenEggs={() => setActiveTab('eggs')}
        pairAction={
          mode === 'pair' ? (
            <button
              type="button"
              data-testid="explorer-pair-pin-btn"
              onClick={() => pinOneStep(pairResult)}
              className="min-h-11 px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--sem-accent)',
                color: 'var(--sem-accent-fg)',
              }}
            >
              <Pin className="h-4 w-4" aria-hidden="true" />
              <span>Zet in Pen</span>
            </button>
          ) : undefined
        }
        pairBanner={
          mode === 'pair' ? (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--text-primary)]">
                  {resolveSpecies(pairResult.recipe.parentA).name}
                </span>
                {pairResult.suggestedParentA && (
                  <CoordPill label={pairResult.suggestedParentA.location.label} size="sm" />
                )}
                <span className="text-[var(--text-muted)] font-bold">+</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {resolveSpecies(pairResult.recipe.parentB).name}
                </span>
                {pairResult.suggestedParentB && (
                  <CoordPill label={pairResult.suggestedParentB.location.label} size="sm" />
                )}
                <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span className="font-bold text-[var(--sem-optimal)]">
                  {resolveSpecies(pairResult.recipe.child).name}
                </span>
              </div>
              {pairResult.recipe.isUniqueCombo && (
                <span
                  className="rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--sem-gold-soft)',
                    borderColor: 'var(--sem-gold-border)',
                    color: 'var(--sem-gold)',
                  }}
                >
                  Unieke combinatie
                </span>
              )}
            </div>
          ) : undefined
        }
      />

      {/* RESULTS FOR MODE 1 & MODE 3 */}
      {(mode === 'target' || mode === 'one_parent') && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex gap-1.5">
              <button
                type="button"
                data-testid="explorer-filter-owned"
                onClick={() => setOwnershipFilter('owned_ready')}
                aria-pressed={ownershipFilter === 'owned_ready'}
                className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular cursor-pointer transition-colors ${
                  ownershipFilter === 'owned_ready'
                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Met mijn Pals ({mode === 'target' ? readyOrReverserCount : oneParentRecipes.length})
              </button>
              <button
                type="button"
                data-testid="explorer-filter-all"
                onClick={() => setOwnershipFilter('all')}
                aria-pressed={ownershipFilter === 'all'}
                className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular cursor-pointer transition-colors ${
                  ownershipFilter === 'all'
                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Alle recepten
              </button>
            </div>

            {mode === 'target' && (
              <button
                type="button"
                data-testid="explorer-toggle-2step"
                onClick={() => setShowTwoStep((v) => !v)}
                className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showTwoStep ? 'Verberg 2-staps paden' : 'Toon 2-staps paden'}</span>
              </button>
            )}
          </div>

          {(mode === 'target' ? visibleTargetRecipes : oneParentRecipes).length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-2">
              <div className="font-display text-sm font-bold">
                Geen directe 1-staps combinaties met je huidige Pals gevonden
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Schakel naar &ldquo;Alle recepten&rdquo; of bekijk de 2-staps paden hieronder.
              </p>
              <button
                type="button"
                onClick={() => setOwnershipFilter('all')}
                className="mt-1 min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                Toon alle recepten
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(mode === 'target' ? visibleTargetRecipes : oneParentRecipes).map((ev, idx) => (
                <RecipeRowCard
                  key={`${ev.recipe.parentA}_${ev.recipe.parentB}_${ev.recipe.child}_${idx}`}
                  ev={ev}
                  showChild={mode === 'one_parent'}
                  isPrimaryCard={idx === 0}
                  onSelectSpecies={(id) => {
                    setTargetId(id);
                    setMode('target');
                  }}
                  onPin={() => pinOneStep(ev)}
                />
              ))}
            </div>
          )}

          {mode === 'target' &&
            (showTwoStep || readyOrReverserCount === 0) &&
            twoStepPaths.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  <GitBranch className="h-4 w-4 text-[var(--sem-paldium)]" aria-hidden="true" />
                  <span>2-staps paden uit jouw huidige Palbox ({twoStepPaths.length})</span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {twoStepPaths.map((path, idx) => {
                    const p1A = resolveSpecies(path.step1.recipe.parentA);
                    const p1B = resolveSpecies(path.step1.recipe.parentB);
                    const mid = resolveSpecies(path.intermediateSpeciesId);
                    const p2Partner = resolveSpecies(path.step2.ownedPartnerSpeciesId);
                    const finalSp = resolveSpecies(path.targetSpeciesId);
                    return (
                      <div
                        key={`${mid.id}_${p2Partner.id}_${idx}`}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5"
                      >
                        <div className="space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold border"
                              style={{
                                backgroundColor: 'var(--sem-paldium-soft)',
                                borderColor: 'var(--sem-paldium-border)',
                                color: 'var(--sem-paldium-text)',
                              }}
                            >
                              Stap 1
                            </span>
                            <span className="font-semibold text-[var(--text-primary)]">
                              {p1A.name}
                              {path.step1.suggestedParentA?.gender === 'Male'
                                ? ' ♂'
                                : path.step1.suggestedParentA?.gender === 'Female'
                                  ? ' ♀'
                                  : ''}
                            </span>
                            {path.step1.suggestedParentA && (
                              <CoordPill label={path.step1.suggestedParentA.location.label} size="sm" />
                            )}
                            <span className="text-[var(--text-muted)]">+</span>
                            <span className="font-semibold text-[var(--text-primary)]">
                              {p1B.name}
                              {path.step1.suggestedParentB?.gender === 'Male'
                                ? ' ♂'
                                : path.step1.suggestedParentB?.gender === 'Female'
                                  ? ' ♀'
                                  : ''}
                            </span>
                            {path.step1.suggestedParentB && (
                              <CoordPill label={path.step1.suggestedParentB.location.label} size="sm" />
                            )}
                            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                            <span className="font-bold text-[var(--sem-gold)]">{mid.name}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold border"
                              style={{
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }}
                            >
                              Stap 2
                            </span>
                            <span className="font-bold text-[var(--sem-gold)]">{mid.name}</span>
                            <span className="text-[var(--text-muted)]">+</span>
                            <span className="font-semibold text-[var(--text-primary)]">
                              {p2Partner.name}
                              {path.step2.suggestedPartner?.gender === 'Male'
                                ? ' ♂'
                                : path.step2.suggestedPartner?.gender === 'Female'
                                  ? ' ♀'
                                  : ''}
                            </span>
                            {path.step2.suggestedPartner && (
                              <CoordPill label={path.step2.suggestedPartner.location.label} size="sm" />
                            )}
                            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                            <span className="font-bold text-[var(--sem-optimal)]">
                              {finalSp.name}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {path.step2.neededIntermediateGender
                              ? `Broed Stap 1 als ${path.step2.neededIntermediateGender === 'Male' ? '♂ Man' : '♀ Vrouw'}`
                              : 'Elk geslacht in Stap 1 werkt'}
                          </span>
                          <button
                            type="button"
                            onClick={() => pinTwoStep(path)}
                            className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pin className="h-3.5 w-3.5 text-[var(--sem-accent)]" aria-hidden="true" />
                            <span>Zet in Pen</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
        </section>
      )}
    </div>
  );
};

interface SearchablePalComboboxProps {
  id: string;
  label: string;
  value: string;
  onChange: (speciesId: string) => void;
  ownedIndex: ReturnType<typeof buildOwnedSpeciesIndex>;
}

const SearchablePalCombobox: React.FC<SearchablePalComboboxProps> = ({
  id,
  label,
  value,
  onChange,
  ownedIndex,
}) => {
  const currentSpecies = resolveSpecies(value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SORTED_ALL_SPECIES.slice(0, 40);
    return SORTED_ALL_SPECIES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.dexNo.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q),
    ).slice(0, 40);
  }, [query]);

  const selectSpecies = (speciesId: string) => {
    onChange(speciesId);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={wrapperRef} className="relative space-y-1">
      <label
        htmlFor={id}
        className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          value={open ? query : currentSpecies.name}
          placeholder={`Zoek ${label.toLowerCase()}...`}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery('');
            } else if (e.key === 'Enter' && open && matches[0]) {
              e.preventDefault();
              selectSpecies(matches[0].id);
            }
          }}
          className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-3 pr-10 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Open ${label} lijst`}
          onClick={() => {
            setOpen((v) => !v);
            setQuery('');
          }}
          className="absolute right-0.5 top-1/2 -translate-y-1/2 h-10 w-10 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label={`${label} opties`}
          className="absolute left-0 right-0 mt-1 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl z-40 p-2 space-y-2"
        >
          {!query.trim() && (
            <div className="space-y-1.5 pb-2 border-b border-[var(--border-subtle)]">
              <div className="px-1.5 font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Snelkeuze
              </div>
              <div className="flex flex-wrap gap-1">
                {QUICK_PICKS.map((qid) => {
                  const qsp = resolveSpecies(qid);
                  return (
                    <button
                      key={qsp.id}
                      type="button"
                      onClick={() => selectSpecies(qsp.id)}
                      className="min-h-8 px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      {qsp.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-0.5">
            {matches.length === 0 ? (
              <div className="px-2 py-3 text-xs text-[var(--text-muted)] text-center">
                Geen Pal gevonden voor &ldquo;{query}&rdquo;
              </div>
            ) : (
              matches.map((sp) => {
                const cnt = ownedIndex.get(sp.id)?.total ?? 0;
                const isSelected = sp.id === currentSpecies.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectSpecies(sp.id)}
                    className={`w-full min-h-9 px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-surface-elevated)] font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <PalAvatar speciesId={sp.id} size="xs" />
                      <span className="truncate">{sp.name}</span>
                      <span className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                        #{sp.dexNo}
                      </span>
                    </span>
                    {cnt > 0 && (
                      <span className="font-mono-tabular text-[10px] font-semibold text-[var(--sem-optimal)] shrink-0">
                        {cnt}×
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface PalSpotlightCardProps {
  speciesId: string;
  ownedCount: number;
  eggCount: number;
  ranchOverview?: RanchOverview;
  onOpenEggs: () => void;
  pairAction?: React.ReactNode;
  pairBanner?: React.ReactNode;
}

const PalSpotlightCard: React.FC<PalSpotlightCardProps> = ({
  speciesId,
  ownedCount,
  eggCount,
  ranchOverview,
  onOpenEggs,
  pairAction,
  pairBanner,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const sp = resolveSpecies(speciesId);
  const acq = getAcquisitionForSpecies(sp.id);
  const ranchInfo = getRanchDropInfoForSpecies(sp.id, ranchOverview);
  const workEntries = Object.entries(sp.workSuitabilities).sort(
    (a, b) => (b[1] ?? 0) - (a[1] ?? 0),
  );
  const hasAcq = Boolean(
    acq && ((acq.eggs && acq.eggs.length > 0) || (acq.sanctuaries && acq.sanctuaries.length > 0)),
  );
  const hasDetails = workEntries.length > 0 || Boolean(ranchInfo) || hasAcq;

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
      {pairBanner}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <PalAvatar speciesId={sp.id} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
                {sp.name}
              </h2>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                #{sp.dexNo}
              </span>
              {sp.elements.map((el) => (
                <ElementBadge key={el} element={el} size="xs" />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs font-mono-tabular">
              <span
                style={{
                  color: ownedCount > 0 ? 'var(--sem-optimal)' : 'var(--text-muted)',
                  fontWeight: ownedCount > 0 ? 600 : 400,
                }}
              >
                {ownedCount > 0 ? `${ownedCount}× in bezit` : 'Nog niet in bezit'}
              </span>

              {eggCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenEggs}
                  className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                  style={{ color: 'var(--sem-gold)' }}
                >
                  <Egg className="h-3 w-3" aria-hidden="true" />
                  <span>{eggCount} eieren</span>
                </button>
              )}

              {ranchInfo && (
                <span className="inline-flex items-center gap-1 text-[var(--sem-paldium-text)]">
                  <Coins className="h-3 w-3" aria-hidden="true" />
                  {ranchInfo.items.map((i) => i.name).join(' + ')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasDetails && (
            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((v) => !v)}
              className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Pal-details</span>
              {detailsOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {pairAction}
        </div>
      </div>

      {/* Progressive Disclosure: Work Suitabilities, Rank, Wild Eggs & Sanctuaries */}
      {detailsOpen && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-tabular">
            <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
              CombiRank {sp.combiRank}
            </span>
            {workEntries.map(([wt, lvl]) => (
              <span
                key={wt}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                <WorkIcon role={wt as WorkType} size={12} />
                <span>
                  {WORK_TYPE_LABELS[wt as WorkType] ?? wt} Lv.{lvl}
                </span>
              </span>
            ))}
          </div>

          {hasAcq && acq && (
            <div className="flex flex-wrap gap-2 text-xs">
              {acq.sanctuaries?.slice(0, 2).map((s, i) => (
                <span
                  key={`sanc_${i}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono-tabular"
                  style={{
                    backgroundColor: 'var(--sem-optimal-soft)',
                    borderColor: 'var(--sem-optimal-border)',
                    color: 'var(--sem-optimal)',
                  }}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {s.name} (Lv.{s.minLv}–{s.maxLv} · {s.chancePct}%)
                  </span>
                </span>
              ))}
              {acq.eggs?.slice(0, 2).map((e, i) => (
                <span
                  key={`egg_${i}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-[var(--text-secondary)] font-mono-tabular"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--sem-gold)]" aria-hidden="true" />
                  <span>
                    Wild {e.egg} · {e.zone} ({e.chancePct}%{e.isAlpha ? ' Alpha' : ''})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

interface RecipeRowCardProps {
  ev: EvaluatedBreedingRecipe;
  showChild: boolean;
  isPrimaryCard?: boolean;
  onSelectSpecies: (speciesId: string) => void;
  onPin: () => void;
}

const RecipeRowCard: React.FC<RecipeRowCardProps> = ({
  ev,
  showChild,
  isPrimaryCard = false,
  onSelectSpecies,
  onPin,
}) => {
  const spA = resolveSpecies(ev.recipe.parentA);
  const spB = resolveSpecies(ev.recipe.parentB);
  const spChild = resolveSpecies(ev.recipe.child);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onSelectSpecies(spA.id)}
          className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          <PalAvatar speciesId={spA.id} size="sm" />
          <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
            {spA.name}
            {ev.suggestedParentA?.gender === 'Male'
              ? ' ♂'
              : ev.suggestedParentA?.gender === 'Female'
                ? ' ♀'
                : ''}
          </span>
        </button>
        {ev.suggestedParentA && <CoordPill label={ev.suggestedParentA.location.label} size="sm" />}

        <span className="text-xs font-bold text-[var(--text-muted)]">+</span>

        <button
          type="button"
          onClick={() => onSelectSpecies(spB.id)}
          className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          <PalAvatar speciesId={spB.id} size="sm" />
          <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
            {spB.name}
            {ev.suggestedParentB?.gender === 'Male'
              ? ' ♂'
              : ev.suggestedParentB?.gender === 'Female'
                ? ' ♀'
                : ''}
          </span>
        </button>
        {ev.suggestedParentB && <CoordPill label={ev.suggestedParentB.location.label} size="sm" />}

        {showChild && (
          <>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <button
              type="button"
              onClick={() => onSelectSpecies(spChild.id)}
              className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
            >
              <PalAvatar speciesId={spChild.id} size="sm" />
              <span className="text-xs sm:text-sm font-bold text-[var(--sem-optimal)]">
                {spChild.name}
              </span>
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {ev.status === 'ready' && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                borderColor: 'var(--sem-optimal-border)',
                color: 'var(--sem-optimal)',
              }}
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Klaar (♂+♀)
            </span>
          )}
          {ev.status === 'needs_reverser' && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--sem-gold-soft)',
                borderColor: 'var(--sem-gold-border)',
                color: 'var(--sem-gold)',
              }}
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Pal Reverser
            </span>
          )}
          {ev.status === 'partial' && (
            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
              1 van 2 ouders
            </span>
          )}
          {ev.recipe.isUniqueCombo && (
            <span
              className="rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--sem-paldium-soft)',
                borderColor: 'var(--sem-paldium-border)',
                color: 'var(--sem-paldium-text)',
              }}
            >
              Uniek
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onPin}
          className={`min-h-10 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            isPrimaryCard
              ? ''
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)]'
          }`}
          style={
            isPrimaryCard
              ? { backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }
              : undefined
          }
        >
          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Zet in Pen</span>
        </button>
      </div>
    </div>
  );
};
