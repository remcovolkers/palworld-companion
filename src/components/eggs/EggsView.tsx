import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Backpack,
  Box,
  Egg,
  EyeOff,
  Flame,
  Home,
  Layers,
  MapPin,
  Pin,
  RefreshCw,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import { resolveSpecies } from '../../data/registry';
import { useAppStore } from '../../store/useAppStore';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge } from '../common/PalworldIcons';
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

export const EggsView: React.FC<EggsViewProps> = ({ eggOverview, onRefreshFolder }) => {
  const activePens = useAppStore((s) => s.activePens);
  const openBreedingExplorer = useAppStore((s) => s.openBreedingExplorer);
  const openActivePen = useAppStore((s) => s.openActivePen);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const folderRefreshing = useAppStore((s) => s.folderRefreshing);
  const snapshot = useAppStore((s) => s.snapshot);

  const [groupMode, setGroupMode] = useState<GroupMode>('pal');
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('all');
  const [search, setSearch] = useState('');

  const overview: EggOverview = eggOverview ?? {
    incubatorsTotal: 0,
    incubatorsOccupied: 0,
    bredTotal: 0,
    bredLocations: [],
    wildEggs: { total: 0, byLocation: [] },
  };

  // Map speciesId (lowercase) -> ActiveBreedingPen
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

  // Group 1: By Pal species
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

  // Group 2: By Place (Base + Container)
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

  const uniqueBredSpecies = useMemo(
    () => new Set(overview.bredLocations.map((l) => l.speciesId.toLowerCase())).size,
    [overview.bredLocations],
  );

  const incubatorsFree = Math.max(0, overview.incubatorsTotal - overview.incubatorsOccupied);
  const incPct =
    overview.incubatorsTotal > 0
      ? Math.min(100, Math.round((overview.incubatorsOccupied / overview.incubatorsTotal) * 100))
      : 0;
  const filteredWildTotal = filteredWildLocations.reduce((acc, w) => acc + w.count, 0);
  const isLegacyCachedSave = !eggOverview && Boolean(snapshot);

  return (
    <div className="space-y-5" data-testid="eggs-view">
      {/* Header & KPI Summary */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Breeding Farms · Incubators · Kisten &amp; Guild Chest
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                Eieren Overzicht
              </h1>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  borderColor: 'var(--sem-optimal-border)',
                  color: 'var(--sem-optimal)',
                }}
              >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                100% spoiler-vrij
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              Overzicht van al jouw <strong className="text-[var(--text-primary)]">zelf gebroede eieren</strong> per Pal en per opslagplek — passives, IV&apos;s, geslacht, Alpha en wilde eiersoorten worden bewust nooit getoond.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {linkedFolderName && onRefreshFolder ? (
              <button
                type="button"
                onClick={onRefreshFolder}
                disabled={folderRefreshing}
                data-testid="eggs-refresh-folder-btn"
                className="min-h-11 px-4 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  borderColor: 'var(--sem-optimal-border)',
                  color: 'var(--sem-optimal)',
                }}
              >
                <RefreshCw className={`h-4 w-4 ${folderRefreshing ? 'animate-spin' : ''}`} />
                <span>{folderRefreshing ? 'Verversen...' : 'Ververs save'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('save_sync')}
                className="min-h-11 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <UploadCloud className="h-4 w-4 text-[var(--sem-paldium)]" />
                <span>Save bijwerken</span>
              </button>
            )}
          </div>
        </div>

        {/* Legacy cached snapshot hint */}
        {isLegacyCachedSave && (
          <div
            className="rounded-lg border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: 'var(--sem-paldium-text)',
            }}
          >
            <span>
              Je huidige cached save is geladen vóór de eier-scanner update. Laad je <code className="font-mono-tabular font-semibold">Level.sav</code> opnieuw in onder Save &amp; Sync om al je eieren en incubators direct zichtbaar te maken.
            </span>
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Gefokte eieren</div>
            <div
              className="mt-1 font-display text-2xl font-bold font-mono-tabular"
              style={{ color: 'var(--sem-gold)' }}
              data-testid="eggs-kpi-bred-total"
            >
              {overview.bredTotal}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)] font-mono-tabular">
              {uniqueBredSpecies} {uniqueBredSpecies === 1 ? 'Pal-soort' : 'Pal-soorten'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="flex items-center justify-between gap-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Incubators</span>
              <span className="font-mono-tabular font-semibold" style={{ color: 'var(--sem-paldium)' }}>
                {incubatorsFree} vrij
              </span>
            </div>
            <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
              {overview.incubatorsOccupied}{' '}
              <span className="text-sm font-medium text-[var(--text-muted)]">
                / {overview.incubatorsTotal}
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
              role="progressbar"
              aria-valuenow={incPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Incubator bezetting"
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${incPct}%`,
                  backgroundColor: incPct >= 90 ? 'var(--sem-action)' : 'var(--sem-paldium)',
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">In Breeding Pen</div>
            <div
              className="mt-1 font-display text-2xl font-bold font-mono-tabular"
              style={{
                color: bucketTotals.maxSinglePen >= 18 ? 'var(--sem-negative)' : 'var(--text-primary)',
              }}
            >
              {bucketTotals.pen}
            </div>
            <div
              className="mt-0.5 text-xs font-mono-tabular"
              style={{
                color: bucketTotals.maxSinglePen >= 18 ? 'var(--sem-negative)' : 'var(--text-muted)',
              }}
            >
              {bucketTotals.maxSinglePen >= 20
                ? 'Let op: pen vol (20/20)!'
                : bucketTotals.maxSinglePen >= 18
                  ? `Pen bijna vol (${bucketTotals.maxSinglePen}/${MAX_BREEDING_FARM_EGGS})`
                  : `Max ${MAX_BREEDING_FARM_EGGS} per pen`}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Kisten &amp; Eigen tas</div>
            <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
              {bucketTotals.chest + bucketTotals.inventory}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)] font-mono-tabular">
              {bucketTotals.chest} kist · {bucketTotals.inventory} tas
              {overview.wildEggs.total > 0 ? ` (+${overview.wildEggs.total} wild)` : ''}
            </div>
          </div>
        </div>
      </section>

      {/* Controls: View Mode Switcher + Search + Bucket Filters */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Group Mode Toggle */}
          <div
            className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1"
            role="group"
            aria-label="Groepering eieren"
          >
            <button
              type="button"
              data-testid="eggs-group-pal"
              onClick={() => setGroupMode('pal')}
              aria-pressed={groupMode === 'pal'}
              className={`min-h-11 flex-1 md:flex-initial px-3.5 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                groupMode === 'pal'
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Egg className="h-4 w-4" aria-hidden="true" />
              <span>Per Pal</span>
            </button>
            <button
              type="button"
              data-testid="eggs-group-place"
              onClick={() => setGroupMode('place')}
              aria-pressed={groupMode === 'place'}
              className={`min-h-11 flex-1 md:flex-initial px-3.5 rounded-md text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                groupMode === 'place'
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>Per Plek / Kist</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 md:max-w-sm">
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
              placeholder="Zoek Pal, base of kist..."
              className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Zoektekst wissen"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Location Filter Pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter op plek">
          {(
            [
              { id: 'all', label: `Alles (${overview.bredTotal})` },
              { id: 'pen', label: `Breeding Pen (${bucketTotals.pen})` },
              { id: 'incubator', label: `Incubator (${bucketTotals.incubator})` },
              { id: 'chest', label: `Kisten & Guild (${bucketTotals.chest})` },
              { id: 'inventory', label: `Eigen tas (${bucketTotals.inventory})` },
            ] as Array<{ id: BucketFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`eggs-filter-${f.id}`}
              onClick={() => setBucketFilter(f.id)}
              aria-pressed={bucketFilter === f.id}
              className={`min-h-11 rounded-lg border px-3 text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                bucketFilter === f.id
                  ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ==================== VIEW 1: GROUPED BY PAL ==================== */}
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
                  : 'Zodra je ouders eieren leggen in een Breeding Farm verschijnen ze hier na het laden van je save.'}
              </p>
              {(bucketFilter !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setBucketFilter('all');
                    setSearch('');
                  }}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer"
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
                    className={`min-w-0 flex flex-col justify-between rounded-xl border p-4 bg-[var(--bg-surface)] transition-colors ${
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
                            <h2 className="truncate font-display text-base sm:text-lg font-bold text-[var(--text-primary)]">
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

                      {/* Exact Container & Base breakdown */}
                      <ul className="mt-3 space-y-1.5">
                        {locations.map((loc, idx) => {
                          const meta = BUCKET_META[loc.bucket];
                          const Icon = meta.icon;
                          return (
                            <li
                              key={`${loc.bucket}_${loc.containerLabel}_${loc.baseLabel}_${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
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
                                  <MapPin className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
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

                    {/* Actions */}
                    <div className="mt-3.5 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-end gap-2">
                      {activePen && (
                        <button
                          type="button"
                          onClick={() => openActivePen(activePen.id)}
                          className="min-h-11 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: 'var(--sem-optimal-soft)',
                            borderColor: 'var(--sem-optimal-border)',
                            color: 'var(--sem-optimal)',
                          }}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open actieve pen</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openBreedingExplorer(speciesId)}
                        className="min-h-11 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        style={{
                          backgroundColor: 'var(--sem-paldium-soft)',
                          borderColor: 'var(--sem-paldium-border)',
                          color: 'var(--sem-paldium-text)',
                        }}
                      >
                        <span>Bekijk recept</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Neutral Spoiler-Free Wild Eggs Card */}
          {filteredWildTotal > 0 && (
            <section
              aria-label="Wilde gevonden eieren (soort verborgen)"
              data-testid="wild-eggs-card"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  <h2 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    Wilde gevonden eieren ({filteredWildTotal}) — soort bewust verborgen
                  </h2>
                </div>
                <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--text-secondary)]">
                  Geen spoilers
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Deze eieren zijn in de open wereld geraapt (niet uit een Breeding Farm) en liggen in je opslag:
              </p>
              <div className="flex flex-wrap gap-2">
                {filteredWildLocations.map((wloc: WildEggLocation, idx: number) => (
                  <span
                    key={`wild_${wloc.bucket}_${wloc.containerLabel}_${wloc.baseLabel}_${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-1.5 text-xs text-[var(--text-secondary)] font-mono-tabular"
                  >
                    <strong className="text-[var(--text-primary)]">{wloc.count}×</strong>
                    <span>{wloc.containerLabel}</span>
                    <span className="text-[var(--text-muted)]">· {wloc.baseLabel}</span>
                  </span>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        /* ==================== VIEW 2: GROUPED BY PLACE / CHEST ==================== */
        placeGroups.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
            <Box className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
            <div className="font-display text-base font-bold">Geen eieren op deze plekken gevonden</div>
            <button
              type="button"
              onClick={() => {
                setBucketFilter('all');
                setSearch('');
              }}
              className="mt-2 inline-flex min-h-11 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer"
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
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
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
                    <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2.5 py-0.5 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
                      {place.bredTotal + place.wildCount} totaal
                    </span>
                  </div>

                  <ul className="mt-3 space-y-1.5">
                    {place.pals.map(({ speciesId, name, count }) => (
                      <li key={`${place.key}_${speciesId}`}>
                        <button
                          type="button"
                          onClick={() => openBreedingExplorer(speciesId)}
                          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)] px-3 py-1.5 text-left transition-colors cursor-pointer"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PalAvatar speciesId={speciesId} size="sm" />
                            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {name}
                            </span>
                          </div>
                          <span
                            className="shrink-0 rounded-md border px-2 py-0.5 font-mono-tabular text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--sem-gold-soft)',
                              borderColor: 'var(--sem-gold-border)',
                              color: 'var(--sem-gold)',
                            }}
                          >
                            {count}× gebroed
                          </span>
                        </button>
                      </li>
                    ))}
                    {place.wildCount > 0 && (
                      <li className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                          Wilde eieren (soort verborgen)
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
        )
      )}
    </div>
  );
};
