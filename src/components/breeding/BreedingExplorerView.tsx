import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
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
import {
  ALL_SPECIES,
  resolveSpecies,
  WORK_TYPE_LABELS,
} from '../../data/registry';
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

  // Sync external navigation jumps (from Eggs, Ranch, Mounts) into "Hoe maak ik X?"
  useEffect(() => {
    if (explorerTargetSpeciesId) {
      setTargetId(resolveSpecies(explorerTargetSpeciesId).id);
      setMode('target');
    }
  }, [explorerTargetSpeciesId]);

  const ownedIndex = useMemo(() => buildOwnedSpeciesIndex(ownedPals), [ownedPals]);
  const graph = useMemo(() => getBreedingGraph(), []);

  // Egg lookup helper (case-insensitive)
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
        if (ownershipFilter === 'owned_ready' && ev.status !== 'ready' && ev.status !== 'needs_reverser') {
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
        if (ownershipFilter === 'owned_ready' && ev.status !== 'ready' && ev.status !== 'needs_reverser') {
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
    <div className="space-y-5" data-testid="breeding-explorer-view">
      {/* Mode Switcher */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Vrije Breeding Calculator · Palworld v1.0.5 ({ALL_SPECIES.length} Pals)
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight mt-0.5">
              Breeding Explorer
            </h2>
          </div>

          <div
            role="group"
            aria-label="Explorer modus"
            className="grid grid-cols-3 sm:inline-flex gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1 w-full sm:w-auto"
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
                  className={`min-h-11 px-2 sm:px-3 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">{m.shortLabel}</span>
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Picker Controls by Mode */}
        {mode === 'target' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <PalSearchSelect
                id="explorer-target-select"
                label="Kies doel-Pal"
                value={targetId}
                onChange={setTargetId}
                ownedIndex={ownedIndex}
              />
              <div>
                <label
                  htmlFor="explorer-parent-filter"
                  className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-1"
                >
                  Filter combinaties op ouder-naam
                </label>
                <div className="relative">
                  <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="explorer-parent-filter"
                    type="text"
                    value={parentQuery}
                    onChange={(e) => setParentQuery(e.target.value)}
                    placeholder="Bijv. Anubis, Grizzbolt..."
                    className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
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

            {/* Quick Pick Popular Targets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] mr-1">
                Snelkeuze:
              </span>
              {QUICK_PICKS.map((id) => {
                const sp = resolveSpecies(id);
                const selected = resolveSpecies(targetId).id === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setTargetId(sp.id)}
                    className={`min-h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{sp.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {mode === 'pair' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <PalSearchSelect
              id="explorer-pair-a"
              label="Ouder A"
              value={pairAId}
              onChange={setPairAId}
              ownedIndex={ownedIndex}
            />
            <PalSearchSelect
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
            <PalSearchSelect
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
                  className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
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

      {/* Focused Pal Detail Card (Works, Ranch Drop, Eggs, Wild Eggs & Wildlife Sanctuaries) */}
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
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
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

      {/* ==================== RESULTS FOR MODE 1 & MODE 3 ==================== */}
      {(mode === 'target' || mode === 'one_parent') && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex gap-1.5">
              <button
                type="button"
                data-testid="explorer-filter-owned"
                onClick={() => setOwnershipFilter('owned_ready')}
                aria-pressed={ownershipFilter === 'owned_ready'}
                className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer transition-colors ${
                  ownershipFilter === 'owned_ready'
                    ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Met mijn Pals ({mode === 'target' ? readyOrReverserCount : oneParentRecipes.length})
              </button>
              <button
                type="button"
                data-testid="explorer-filter-all"
                onClick={() => setOwnershipFilter('all')}
                aria-pressed={ownershipFilter === 'all'}
                className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer transition-colors ${
                  ownershipFilter === 'all'
                    ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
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
                className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--sem-paldium)] text-xs font-semibold inline-flex items-center gap-1.5 text-[var(--text-primary)] cursor-pointer"
              >
                <GitBranch className="h-3.5 w-3.5 text-[var(--sem-paldium)]" aria-hidden="true" />
                <span>{showTwoStep ? 'Verberg 2-staps paden' : 'Toon 2-staps paden'}</span>
              </button>
            )}
          </div>

          {/* 1-Step Recipe Cards */}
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
                className="mt-1 min-h-10 px-3.5 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--sem-paldium-text)' }}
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
                  onSelectSpecies={(id) => {
                    setTargetId(id);
                    setMode('target');
                  }}
                  onPin={() => pinOneStep(ev)}
                />
              ))}
            </div>
          )}

          {/* 2-Step Breeding Chains (automatically shown when 0 1-step owned combos or when toggled on) */}
          {mode === 'target' && (showTwoStep || readyOrReverserCount === 0) && twoStepPaths.length > 0 && (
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
                          <span className="font-semibold text-[var(--text-primary)]">{p1A.name}</span>
                          {path.step1.suggestedParentA && (
                            <CoordPill label={path.step1.suggestedParentA.location.label} size="sm" />
                          )}
                          <span className="text-[var(--text-muted)]">+</span>
                          <span className="font-semibold text-[var(--text-primary)]">{p1B.name}</span>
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
                          <span className="font-semibold text-[var(--text-primary)]">{p2Partner.name}</span>
                          {path.step2.suggestedPartner && (
                            <CoordPill label={path.step2.suggestedPartner.location.label} size="sm" />
                          )}
                          <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                          <span className="font-bold text-[var(--sem-optimal)]">{finalSp.name}</span>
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
                          className="min-h-10 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--sem-accent)',
                            color: 'var(--sem-accent-fg)',
                          }}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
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

interface PalSearchSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (speciesId: string) => void;
  ownedIndex: ReturnType<typeof buildOwnedSpeciesIndex>;
}

const PalSearchSelect: React.FC<PalSearchSelectProps> = ({
  id,
  label,
  value,
  onChange,
  ownedIndex,
}) => {
  const [filter, setFilter] = useState('');
  const filteredSpecies = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return SORTED_ALL_SPECIES;
    return SORTED_ALL_SPECIES.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.dexNo.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q),
    );
  }, [filter]);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]"
      >
        {label}
      </label>
      <div className="flex gap-1.5">
        <input
          type="text"
          value={filter}
          onChange={(e) => {
            const next = e.target.value;
            setFilter(next);
            const exact = SORTED_ALL_SPECIES.find(
              (s) => s.name.toLowerCase() === next.trim().toLowerCase(),
            );
            if (exact) onChange(exact.id);
          }}
          placeholder="Filter..."
          aria-label={`${label} filteren`}
          className="min-h-11 w-28 sm:w-32 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
        />
        <select
          id={id}
          value={resolveSpecies(value).id}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 flex-1 min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--sem-accent)] cursor-pointer"
        >
          {filteredSpecies.map((sp) => {
            const cnt = ownedIndex.get(sp.id)?.total ?? 0;
            return (
              <option key={sp.id} value={sp.id} className="bg-[var(--bg-surface)]">
                {sp.name} (#{sp.dexNo}){cnt > 0 ? ` — ${cnt}× in bezit` : ''}
              </option>
            );
          })}
        </select>
      </div>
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
  const sp = resolveSpecies(speciesId);
  const acq = getAcquisitionForSpecies(sp.id);
  const ranchInfo = getRanchDropInfoForSpecies(sp.id, ranchOverview);
  const workEntries = Object.entries(sp.workSuitabilities).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));

  return (
    <section className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 space-y-3">
      {pairBanner}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <PalAvatar speciesId={sp.id} size="lg" />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {sp.name}
              </h3>
              <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                #{sp.dexNo} · Rank {sp.combiRank}
              </span>
              {sp.elements.map((el) => (
                <ElementBadge key={el} element={el} size="xs" />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                style={
                  ownedCount > 0
                    ? {
                        backgroundColor: 'var(--sem-optimal-soft)',
                        borderColor: 'var(--sem-optimal-border)',
                        color: 'var(--sem-optimal)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }
                }
              >
                {ownedCount > 0 ? `${ownedCount}× in bezit` : 'Nog niet in bezit'}
              </span>

              {eggCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenEggs}
                  className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sem-gold-soft)',
                    borderColor: 'var(--sem-gold-border)',
                    color: 'var(--sem-gold)',
                  }}
                >
                  <Egg className="h-3 w-3" aria-hidden="true" />
                  <span>{eggCount} eieren in save</span>
                </button>
              )}

              {ranchInfo && (
                <span
                  className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                  style={{
                    backgroundColor: 'var(--sem-paldium-soft)',
                    borderColor: 'var(--sem-paldium-border)',
                    color: 'var(--sem-paldium-text)',
                  }}
                >
                  <Coins className="h-3 w-3" aria-hidden="true" />
                  Ranch: {ranchInfo.items.map((i) => i.name).join(' + ')}
                </span>
              )}
            </div>
          </div>
        </div>

        {pairAction && <div className="shrink-0">{pairAction}</div>}
      </div>

      {/* Work Suitabilities */}
      {workEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs font-mono-tabular">
          {workEntries.map(([wt, lvl]) => (
            <span
              key={wt}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            >
              <WorkIcon role={wt as WorkType} size={13} />
              <span>
                {WORK_TYPE_LABELS[wt as WorkType] ?? wt} Lv.{lvl}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Wild Eggs & Wildlife Sanctuaries (v1.0.5) */}
      {acq && ((acq.eggs && acq.eggs.length > 0) || (acq.sanctuaries && acq.sanctuaries.length > 0)) && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-2 text-xs">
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
    </section>
  );
};

interface RecipeRowCardProps {
  ev: EvaluatedBreedingRecipe;
  showChild: boolean;
  onSelectSpecies: (speciesId: string) => void;
  onPin: () => void;
}

const RecipeRowCard: React.FC<RecipeRowCardProps> = ({
  ev,
  showChild,
  onSelectSpecies,
  onPin,
}) => {
  const spA = resolveSpecies(ev.recipe.parentA);
  const spB = resolveSpecies(ev.recipe.parentB);
  const spChild = resolveSpecies(ev.recipe.child);

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectSpecies(spA.id)}
            className="inline-flex items-center gap-1.5 hover:underline cursor-pointer"
          >
            <PalAvatar speciesId={spA.id} size="sm" />
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
              {spA.name}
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
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Direct klaar (♂+♀)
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
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Pal Reverser nodig
            </span>
          )}
          {ev.status === 'partial' && (
            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
              1 van 2 ouders in bezit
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
              Unieke combo
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onPin}
          className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Pin className="h-3.5 w-3.5 text-[var(--sem-accent)]" aria-hidden="true" />
          <span>Zet in Pen</span>
        </button>
      </div>
    </div>
  );
};
