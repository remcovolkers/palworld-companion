import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  Box,
  ChevronDown,
  ChevronUp,
  Egg,
  EyeOff,
  Flame,
  Home,
  Layers,
  MapPin,
  Pin,
  Search,
  X,
} from 'lucide-react';
import { resolveSpecies } from '../../data/registry';
import { useAppStore } from '../../store/useAppStore';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge } from '../common/PalworldIcons';
import { HelpSectionButton } from '../common/CalmPrimitives';
import type {
  ActiveBreedingPen,
  BredEggLocation,
  EggBucket,
  EggOverview,
  WildEggLocation,
} from '../../types/palworld';

const MAX_BREEDING_FARM_EGGS = 20;

interface EggsViewProps {
  eggOverview?: EggOverview;
  onRefreshFolder?: () => void;
}

type GroupMode = 'pal' | 'place';
type BucketFilter = 'all' | EggBucket;

const BUCKET_META: Record<
  EggBucket,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    style: React.CSSProperties;
  }
> = {
  pen: {
    label: 'Breeding Pen',
    shortLabel: 'Pen',
    icon: Home,
    style: {
      backgroundColor: 'var(--sem-gold-soft)',
      borderColor: 'var(--sem-gold-border)',
      color: 'var(--sem-gold)',
    },
  },
  incubator: {
    label: 'Incubator',
    shortLabel: 'Incubator',
    icon: Flame,
    style: {
      backgroundColor: 'var(--sem-paldium-soft)',
      borderColor: 'var(--sem-paldium-border)',
      color: 'var(--sem-paldium)',
    },
  },
  chest: {
    label: 'Kisten & Guild Chest',
    shortLabel: 'Kist',
    icon: Box,
    style: {
      backgroundColor: 'var(--el-dark-soft)',
      borderColor: 'var(--el-dark-border)',
      color: 'var(--el-dark)',
    },
  },
  inventory: {
    label: 'Eigen tas',
    shortLabel: 'Tas',
    icon: Backpack,
    style: {
      backgroundColor: 'var(--sem-optimal-soft)',
      borderColor: 'var(--sem-optimal-border)',
      color: 'var(--sem-optimal)',
    },
  },
};

export const EggsView: React.FC<EggsViewProps> = ({ eggOverview }) => {
  const activePens = useAppStore((s) => s.activePens);
  const openBreedingExplorer = useAppStore((s) => s.openBreedingExplorer);
  const openActivePen = useAppStore((s) => s.openActivePen);
  const snapshot = useAppStore((s) => s.snapshot);

  const [groupMode, setGroupMode] = useState<GroupMode>('pal');
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('all');
  const [search, setSearch] = useState('');
  const [wildExpanded, setWildExpanded] = useState(false);

  const overview: EggOverview = eggOverview ?? {
    incubatorsTotal: 0,
    incubatorsOccupied: 0,
    bredTotal: 0,
    bredLocations: [],
    wildEggs: { total: 0, byLocation: [] },
  };

  const activePenBySpecies = useMemo(() => {
    const map = new Map<string, ActiveBreedingPen>();
    for (const pen of activePens) {
      const curStep = pen.steps[pen.currentStepIndex] ?? pen.steps[0];
      if (curStep) map.set(curStep.childSpeciesId.toLowerCase(), pen);
      if (!map.has(pen.finalTargetSpeciesId.toLowerCase())) {
        map.set(pen.finalTargetSpeciesId.toLowerCase(), pen);
      }
    }
    return map;
  }, [activePens]);

  const bucketTotals = useMemo(() => {
    const totals: Record<EggBucket, number> = { pen: 0, incubator: 0, chest: 0, inventory: 0 };
    const penBySpecies = new Map<string, number>();
    for (const loc of overview.bredLocations) {
      totals[loc.bucket] += loc.count;
      if (loc.bucket === 'pen') {
        const k = loc.speciesId.toLowerCase();
        penBySpecies.set(k, (penBySpecies.get(k) ?? 0) + loc.count);
      }
    }
    const maxSinglePen = penBySpecies.size > 0 ? Math.max(...penBySpecies.values()) : 0;
    return { ...totals, maxSinglePen };
  }, [overview.bredLocations]);

  const filteredBredLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.bredLocations.filter((loc) => {
      if (bucketFilter !== 'all' && loc.bucket !== bucketFilter) return false;
      if (!q) return true;
      const sp = resolveSpecies(loc.speciesId);
      return (
        sp.name.toLowerCase().includes(q) ||
        loc.speciesId.toLowerCase().includes(q) ||
        loc.containerLabel.toLowerCase().includes(q) ||
        loc.baseLabel.toLowerCase().includes(q)
      );
    });
  }, [overview.bredLocations, bucketFilter, search]);

  const filteredWildLocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.wildEggs.byLocation.filter((loc) => {
      if (bucketFilter !== 'all' && loc.bucket !== bucketFilter) return false;
      if (!q) return true;
      return (
        'wild'.includes(q) ||
        'wilde'.includes(q) ||
        loc.containerLabel.toLowerCase().includes(q) ||
        loc.baseLabel.toLowerCase().includes(q)
      );
    });
  }, [overview.wildEggs.byLocation, bucketFilter, search]);

  const palGroups = useMemo(() => {
    const byId = new Map<
      string,
      {
        speciesId: string;
        name: string;
        dexNo: string;
        elements: ReturnType<typeof resolveSpecies>['elements'];
        total: number;
        penCount: number;
        locations: BredEggLocation[];
      }
    >();
    for (const loc of filteredBredLocations) {
      const sp = resolveSpecies(loc.speciesId);
      const key = sp.id;
      let group = byId.get(key);
      if (!group) {
        group = {
          speciesId: sp.id,
          name: sp.name,
          dexNo: sp.dexNo,
          elements: sp.elements,
          total: 0,
          penCount: 0,
          locations: [],
        };
        byId.set(key, group);
      }
      group.total += loc.count;
      if (loc.bucket === 'pen') group.penCount += loc.count;
      group.locations.push(loc);
    }
    return Array.from(byId.values()).sort((a, b) => {
      const aWarn = a.penCount >= 18 ? 1 : 0;
      const bWarn = b.penCount >= 18 ? 1 : 0;
      if (aWarn !== bWarn) return bWarn - aWarn;
      return b.total - a.total || a.name.localeCompare(b.name);
    });
  }, [filteredBredLocations]);

  const placeGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        bucket: EggBucket;
        containerLabel: string;
        baseLabel: string;
        bredTotal: number;
        wildCount: number;
        pals: Array<{ speciesId: string; name: string; count: number }>;
      }
    >();

    const getOrCreate = (bucket: EggBucket, containerLabel: string, baseLabel: string) => {
      const key = `${bucket}__${containerLabel}__${baseLabel}`;
      let g = map.get(key);
      if (!g) {
        g = { key, bucket, containerLabel, baseLabel, bredTotal: 0, wildCount: 0, pals: [] };
        map.set(key, g);
      }
      return g;
    };

    for (const loc of filteredBredLocations) {
      const sp = resolveSpecies(loc.speciesId);
      const g = getOrCreate(loc.bucket, loc.containerLabel, loc.baseLabel);
      g.bredTotal += loc.count;
      const existing = g.pals.find((p) => p.speciesId === sp.id);
      if (existing) existing.count += loc.count;
      else g.pals.push({ speciesId: sp.id, name: sp.name, count: loc.count });
    }

    for (const wloc of filteredWildLocations) {
      const g = getOrCreate(wloc.bucket, wloc.containerLabel, wloc.baseLabel);
      g.wildCount += wloc.count;
    }

    const rank: Record<EggBucket, number> = { pen: 0, incubator: 1, chest: 2, inventory: 3 };
    return Array.from(map.values())
      .map((g) => ({
        ...g,
        pals: g.pals.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      }))
      .sort(
        (a, b) =>
          rank[a.bucket] - rank[b.bucket] ||
          b.bredTotal + b.wildCount - (a.bredTotal + a.wildCount) ||
          a.containerLabel.localeCompare(b.containerLabel),
      );
  }, [filteredBredLocations, filteredWildLocations]);

  const incubatorsFree = Math.max(0, overview.incubatorsTotal - overview.incubatorsOccupied);
  const incPct =
    overview.incubatorsTotal > 0
      ? Math.min(100, Math.round((overview.incubatorsOccupied / overview.incubatorsTotal) * 100))
      : 0;
  const filteredWildTotal = filteredWildLocations.reduce((acc, w) => acc + w.count, 0);
  const isLegacyCachedSave = !eggOverview && Boolean(snapshot);

  return (
    <div className="space-y-4" data-testid="eggs-view">
      {/* Unified Summary & Metric-Filter Bar (no duplicate KPI cards + filter pills!) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Compact Telemetry + Pen Warning + Help */}
        <div className="flex items-start sm:items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-x-3.5 sm:gap-x-4 gap-y-1.5 text-xs font-mono-tabular min-w-0 flex-1">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] font-sans">
              Eieren
            </h1>

            <span className="inline-flex items-center gap-1.5">
              <span className="text-[var(--text-secondary)]">Gefokt</span>
              <strong
                data-testid="eggs-kpi-bred-total"
                style={{ color: 'var(--sem-gold)' }}
              >
                {overview.bredTotal}
              </strong>
            </span>

            <span className="inline-flex items-center gap-2">
              <span className="text-[var(--text-secondary)]">Incubators</span>
              <strong className="text-[var(--text-primary)]">
                {overview.incubatorsOccupied}/{overview.incubatorsTotal}
              </strong>
              <span
                className="hidden sm:inline-block h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                role="progressbar"
                aria-valuenow={incPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Incubator bezetting"
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${incPct}%`,
                    backgroundColor: incPct >= 90 ? 'var(--sem-action)' : 'var(--sem-paldium)',
                  }}
                />
              </span>
              <span className="text-[var(--text-muted)]">({incubatorsFree} vrij)</span>
            </span>

            {bucketTotals.maxSinglePen >= 18 && (
              <span
                className="inline-flex items-center gap-1 font-semibold"
                style={{ color: 'var(--sem-negative)' }}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {bucketTotals.maxSinglePen >= 20
                  ? 'Pen vol (20/20)!'
                  : `Pen bijna vol (${bucketTotals.maxSinglePen}/${MAX_BREEDING_FARM_EGGS})`}
              </span>
            )}
          </div>

          <HelpSectionButton section="eggs" label="Uitleg over spoiler-vrij Eieren Overzicht" />
        </div>

        {isLegacyCachedSave && (
          <div
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: 'var(--sem-paldium-text)',
            }}
          >
            Laad je <code className="font-mono-tabular font-semibold">Level.sav</code> opnieuw in onder Save &amp; Sync om eieren en incubators zichtbaar te maken.
          </div>
        )}

        {/* Row 2: Clickable Location Metric-Filters + Group Toggle + Search */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter op plek">
            {(
              [
                { id: 'all', label: 'Alles', count: overview.bredTotal },
                {
                  id: 'pen',
                  label: 'Pen',
                  count: bucketTotals.pen,
                  warn: bucketTotals.maxSinglePen >= 18,
                },
                { id: 'incubator', label: 'Incubator', count: bucketTotals.incubator },
                { id: 'chest', label: 'Kisten', count: bucketTotals.chest },
                { id: 'inventory', label: 'Tas', count: bucketTotals.inventory },
              ] as Array<{ id: BucketFilter; label: string; count: number; warn?: boolean }>
            ).map((f) => {
              const active = bucketFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`eggs-filter-${f.id}`}
                  onClick={() => setBucketFilter(f.id)}
                  aria-pressed={active}
                  className={`min-h-10 rounded-lg border px-2.5 text-xs font-mono-tabular inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className="font-bold"
                    style={f.warn ? { color: 'var(--sem-negative)' } : undefined}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {/* Neutral Group Mode Toggle */}
            <div
              className="grid grid-cols-2 sm:inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 shrink-0"
              role="group"
              aria-label="Groepering eieren"
            >
              <button
                type="button"
                data-testid="eggs-group-pal"
                onClick={() => setGroupMode('pal')}
                aria-pressed={groupMode === 'pal'}
                className={`min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  groupMode === 'pal'
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Egg className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Per Pal</span>
              </button>
              <button
                type="button"
                data-testid="eggs-group-place"
                onClick={() => setGroupMode('place')}
                aria-pressed={groupMode === 'place'}
                className={`min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  groupMode === 'place'
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Per Plek</span>
              </button>
            </div>

            <div className="relative flex-1 sm:w-56">
              <label htmlFor="eggs-search-input" className="sr-only">
                Zoek op Pal, base of kist
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                id="eggs-search-input"
                data-testid="eggs-search-input"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Zoek Pal of plek..."
                className="min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Zoektekst wissen"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* VIEW 1: GROUPED BY PAL */}
      {groupMode === 'pal' ? (
        <>
          {palGroups.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
              <Egg className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
              <div className="font-display text-base font-bold">
                Geen gebroede eieren in deze selectie
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                {bucketFilter !== 'all' || search
                  ? 'Wis het filter of de zoekterm om al je gebroede eieren te zien.'
                  : 'Zodra je ouders eieren leggen in een Breeding Farm verschijnen ze hier.'}
              </p>
              {(bucketFilter !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setBucketFilter('all');
                    setSearch('');
                  }}
                  className="mt-2 inline-flex min-h-10 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sem-accent)',
                    color: 'var(--sem-accent-fg)',
                  }}
                >
                  Toon alle eieren
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {palGroups.map(({ speciesId, name, dexNo, elements, total, penCount, locations }) => {
                const activePen = activePenBySpecies.get(speciesId.toLowerCase());
                const isPenFullWarn = penCount >= 18;
                return (
                  <article
                    key={speciesId}
                    data-testid={`egg-pal-card-${speciesId}`}
                    className={`min-w-0 flex flex-col justify-between rounded-xl border p-4 bg-[var(--bg-surface)] ${
                      isPenFullWarn ? 'border-l-[3px]' : ''
                    }`}
                    style={
                      isPenFullWarn
                        ? {
                            borderColor: 'var(--sem-negative-border)',
                            borderLeftColor: 'var(--sem-negative)',
                          }
                        : { borderColor: 'var(--border-subtle)' }
                    }
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <PalAvatar speciesId={speciesId} size="md" />
                          <div className="min-w-0">
                            <h2 className="truncate font-display text-base font-bold text-[var(--text-primary)]">
                              {name}
                            </h2>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                                #{dexNo}
                              </span>
                              {elements.slice(0, 2).map((el) => (
                                <ElementBadge key={el} element={el} size="xs" />
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tabular text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--sem-gold-soft)',
                              borderColor: 'var(--sem-gold-border)',
                              color: 'var(--sem-gold)',
                            }}
                          >
                            <Egg className="h-3.5 w-3.5" aria-hidden="true" />
                            {total} {total === 1 ? 'ei' : 'eieren'}
                          </span>
                          {isPenFullWarn && (
                            <span
                              className="rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-bold"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--sem-negative-border)',
                                color: 'var(--sem-negative)',
                              }}
                            >
                              Pen {penCount}/{MAX_BREEDING_FARM_EGGS}!
                            </span>
                          )}
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1.5">
                        {locations.map((loc, idx) => {
                          const meta = BUCKET_META[loc.bucket];
                          const Icon = meta.icon;
                          return (
                            <li
                              key={`${loc.bucket}_${loc.containerLabel}_${loc.baseLabel}_${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular font-semibold"
                                  style={meta.style}
                                >
                                  <Icon className="h-3 w-3" aria-hidden="true" />
                                  {loc.containerLabel}
                                </span>
                                <span className="inline-flex min-w-0 items-center gap-1 truncate text-[var(--text-secondary)]">
                                  <MapPin
                                    className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{loc.baseLabel}</span>
                                </span>
                              </div>
                              <span className="shrink-0 font-mono-tabular font-bold text-[var(--text-primary)]">
                                {loc.count}×
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2">
                      {activePen ? (
                        <button
                          type="button"
                          onClick={() => openActivePen(activePen.id)}
                          className="min-h-10 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--sem-accent)',
                            color: 'var(--sem-accent-fg)',
                          }}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open actieve pen</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openBreedingExplorer(speciesId)}
                          className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <span>Bekijk recept</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Collapsible Spoiler-Free Wild Eggs Card */}
          {filteredWildTotal > 0 && (
            <section
              aria-label="Wilde gevonden eieren (soort verborgen)"
              data-testid="wild-eggs-card"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={wildExpanded}
                onClick={() => setWildExpanded((v) => !v)}
                className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-elevated)] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <EyeOff className="h-4 w-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                    Wilde gevonden eieren ({filteredWildTotal}) — soort verborgen
                  </span>
                </div>
                {wildExpanded ? (
                  <ChevronUp className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                )}
              </button>

              {wildExpanded && (
                <div className="px-4 pb-3.5 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
                  {filteredWildLocations.map((wloc: WildEggLocation, idx: number) => (
                    <span
                      key={`wild_${wloc.bucket}_${wloc.containerLabel}_${wloc.baseLabel}_${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 text-xs text-[var(--text-secondary)] font-mono-tabular"
                    >
                      <strong className="text-[var(--text-primary)]">{wloc.count}×</strong>
                      <span>{wloc.containerLabel}</span>
                      <span className="text-[var(--text-muted)]">· {wloc.baseLabel}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      ) : placeGroups.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
          <Box className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="font-display text-base font-bold">Geen eieren op deze plekken</div>
          <button
            type="button"
            onClick={() => {
              setBucketFilter('all');
              setSearch('');
            }}
            className="mt-2 inline-flex min-h-10 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--sem-accent)',
              color: 'var(--sem-accent-fg)',
            }}
          >
            Toon alle plekken
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {placeGroups.map((place) => {
            const meta = BUCKET_META[place.bucket];
            const Icon = meta.icon;
            return (
              <article
                key={place.key}
                className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0">
                    <span
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular text-xs font-bold"
                      style={meta.style}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {place.containerLabel}
                    </span>
                    <div className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                      <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                      <span>{place.baseLabel}</span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[var(--text-secondary)]">
                    {place.bredTotal + place.wildCount} totaal
                  </span>
                </div>

                <ul className="mt-2.5 space-y-1.5">
                  {place.pals.map(({ speciesId, name, count }) => (
                    <li key={`${place.key}_${speciesId}`}>
                      <button
                        type="button"
                        onClick={() => openBreedingExplorer(speciesId)}
                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] px-3 py-1.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PalAvatar speciesId={speciesId} size="sm" />
                          <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
                          {count}×
                        </span>
                      </button>
                    </li>
                  ))}
                  {place.wildCount > 0 && (
                    <li className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        Wilde gevonden eieren (soort verborgen)
                      </span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {place.wildCount}×
                      </span>
                    </li>
                  )}
                </ul>
              </article>
            );
          })}
        </div>
      )}

      {/* Subtle 1-Line Spoiler-Free Footnote */}
      <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 px-1">
        <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          100% spoiler-vrij: passives, IV&apos;s, geslacht, Alpha en wilde eiersoorten worden nooit uit eieren uitgelezen.
        </span>
      </p>
    </div>
  );
};
