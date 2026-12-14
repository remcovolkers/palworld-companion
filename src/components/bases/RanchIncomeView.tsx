import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Home,
  Moon,
  Package,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  evaluateRanchOverview,
  type RanchItemCategory,
  type RanchItemEvaluation,
  type RanchItemStatus,
} from '../../data/ranchCatalog';
import { resolveSpecies, WORK_TYPE_LABELS } from '../../data/registry';
import { useAppStore } from '../../store/useAppStore';
import { isPalExcludedByPrefix } from '../../utils/palFilters';
import { PalAvatar } from '../common/PalAvatar';
import { CoordPill } from '../common/TraitPill';
import { WorkIcon } from '../common/PalworldIcons';
import { MetricFilterBar } from '../common/CalmPrimitives';
import type { ParsedPal, RanchOverview, WorkType } from '../../types/palworld';

interface RanchIncomeViewProps {
  ownedPals: ParsedPal[];
  ranchOverview?: RanchOverview;
}

type StatusFilter = 'all' | 'inactive' | 'active' | 'upgradeable';
type CategoryFilter = 'all' | RanchItemCategory;

const STATUS_BADGE: Record<
  RanchItemStatus,
  { label: string; style: React.CSSProperties }
> = {
  active: {
    label: 'Actief',
    style: {
      backgroundColor: 'var(--sem-optimal-soft)',
      borderColor: 'var(--sem-optimal-border)',
      color: 'var(--sem-optimal)',
    },
  },
  disabled_in_base: {
    label: 'Farming UIT!',
    style: {
      backgroundColor: 'var(--sem-negative-soft)',
      borderColor: 'var(--sem-negative-border)',
      color: 'var(--sem-negative)',
    },
  },
  in_palbox: {
    label: 'In Palbox',
    style: {
      backgroundColor: 'var(--sem-gold-soft)',
      borderColor: 'var(--sem-gold-border)',
      color: 'var(--sem-gold)',
    },
  },
  missing: {
    label: 'Niet in bezit',
    style: {
      backgroundColor: 'var(--bg-surface-elevated)',
      borderColor: 'var(--border-strong)',
      color: 'var(--text-secondary)',
    },
  },
};

function formatStock(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1_000)}k`;
  return n.toLocaleString('nl-NL');
}

function workLabel(w: WorkType): string {
  return WORK_TYPE_LABELS[w] ?? w;
}

export const RanchIncomeView: React.FC<RanchIncomeViewProps> = ({
  ownedPals,
  ranchOverview,
}) => {
  const openBreedingExplorer = useAppStore((s) => s.openBreedingExplorer);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);
  const bases = useAppStore((s) => s.bases);
  const excludedNicknamePrefixes = useAppStore((s) => s.excludedNicknamePrefixes);
  const toggleFreeWorkerRequirement = useAppStore((s) => s.toggleFreeWorkerRequirement);

  const ranchEligiblePals = useMemo(() => {
    if (excludedNicknamePrefixes.length === 0) return ownedPals;
    return ownedPals.filter(
      (p) => p.location.type === 'base' || !isPalExcludedByPrefix(p, excludedNicknamePrefixes),
    );
  }, [ownedPals, excludedNicknamePrefixes]);

  const handleOpenRanchPalUpgrade = (palInstanceId: string) => {
    const pal = ownedPals.find((p) => p.instanceId === palInstanceId);
    if (pal?.location.type === 'base' && pal.location.baseId) {
      const linkedBase = bases.find((b) => b.linkedSaveBaseId === pal.location.baseId);
      if (linkedBase && linkedBase.roles.length === 0) {
        const existingReqs = linkedBase.freeWorkerRequirements?.[palInstanceId] ?? [];
        if (existingReqs.length === 0) {
          toggleFreeWorkerRequirement(linkedBase.id, palInstanceId, 'farming');
        }
      }
    }
    openUpgradeForPal(palInstanceId, 'same_species');
  };

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [basesExpanded, setBasesExpanded] = useState(false);

  const evaluation = useMemo(
    () => evaluateRanchOverview(ranchEligiblePals, ranchOverview),
    [ranchEligiblePals, ranchOverview],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluation.items.filter((ev) => {
      if (categoryFilter !== 'all' && ev.item.category !== categoryFilter) return false;
      if (statusFilter === 'active' && ev.status !== 'active') return false;
      if (statusFilter === 'inactive' && ev.status === 'active') return false;
      if (statusFilter === 'upgradeable' && !ev.upgradeCandidate) return false;
      if (!q) return true;
      if (ev.item.name.toLowerCase().includes(q) || ev.item.purpose.toLowerCase().includes(q)) {
        return true;
      }
      return ev.candidates.some(
        (c) =>
          c.species.name.toLowerCase().includes(q) ||
          c.species.id.toLowerCase().includes(q),
      );
    });
  }, [evaluation.items, categoryFilter, statusFilter, search]);

  const sortedItems = useMemo(() => {
    const statusPriority: Record<RanchItemStatus, number> = {
      disabled_in_base: 0,
      in_palbox: 1,
      missing: 2,
      active: 3,
    };
    return [...filteredItems].sort((a, b) => {
      if (a.item.category !== b.item.category) {
        return a.item.category === 'essential' ? -1 : 1;
      }
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      return a.item.name.localeCompare(b.item.name);
    });
  }, [filteredItems]);

  const freeRanchSlots = Math.max(0, evaluation.totalRanchSlots - evaluation.occupiedRanchSlots);
  const ranchSlotPct =
    evaluation.totalRanchSlots > 0
      ? Math.min(100, Math.round((evaluation.occupiedRanchSlots / evaluation.totalRanchSlots) * 100))
      : 0;
  const inactiveCount = evaluation.counts.total - evaluation.counts.active;
  const basesWithRanch = evaluation.bases.filter((b) => b.ranchCount > 0);

  return (
    <div className="space-y-3.5" data-testid="ranch-income-view">
      {/* Compact Single Summary & Filter Card (keeps Ranch item cards above the fold on mobile!) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Compact Telemetry Strip + Expandable Per-Base Ranch Capacity */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono-tabular">
            <span className="inline-flex items-center gap-1.5" data-testid="ranch-kpi-essential">
              <span className="text-[var(--text-secondary)]">Essentieel</span>
              <strong
                style={{
                  color:
                    evaluation.counts.essentialMissingOrInactive === 0
                      ? 'var(--sem-optimal)'
                      : 'var(--sem-gold)',
                }}
              >
                {evaluation.counts.essentialActive}/{evaluation.counts.essentialTotal}
              </strong>
            </span>

            <span className="inline-flex items-center gap-2">
              <span className="text-[var(--text-secondary)]">Ranch-slots</span>
              <strong className="text-[var(--text-primary)]">
                {evaluation.occupiedRanchSlots}/{evaluation.totalRanchSlots}
              </strong>
              <span
                className="hidden sm:inline-block h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                role="progressbar"
                aria-valuenow={ranchSlotPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Ranch bezetting"
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${ranchSlotPct}%`,
                    backgroundColor:
                      evaluation.occupiedRanchSlots > evaluation.totalRanchSlots
                        ? 'var(--sem-negative)'
                        : 'var(--sem-optimal)',
                  }}
                />
              </span>
              <span className="text-[var(--text-muted)]">({freeRanchSlots} vrij)</span>
            </span>

            {evaluation.counts.inPalbox > 0 && (
              <span className="inline-flex items-center gap-1 text-[var(--sem-paldium-text)]">
                <strong>{evaluation.counts.inPalbox}</strong> klaar in Palbox
              </span>
            )}
            {evaluation.counts.disabledInBase > 0 && (
              <span
                className="inline-flex items-center gap-1 font-semibold"
                style={{ color: 'var(--sem-negative)' }}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {evaluation.counts.disabledInBase} met Farming UIT
              </span>
            )}
          </div>

          {evaluation.bases.length > 0 && (
            <button
              type="button"
              data-testid="ranch-toggle-bases"
              aria-expanded={basesExpanded}
              onClick={() => setBasesExpanded((v) => !v)}
              className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-xs font-mono-tabular text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {basesWithRanch.length}{' '}
                {basesWithRanch.length === 1 ? 'base met Ranch' : 'bases met Ranch'}
              </span>
              {basesExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Progressive Disclosure: Per-Base Ranch breakdown */}
        {basesExpanded && evaluation.bases.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
            {evaluation.bases.map((b) => {
              const activeInBase = b.activeRanchPals.filter((p) => !p.farmingDisabled).length;
              const capacity = b.ranchCount * 4;
              const overCap = capacity > 0 && activeInBase > capacity;
              return (
                <div
                  key={b.baseId}
                  className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular"
                  style={
                    b.ranchCount === 0
                      ? {
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-canvas)',
                          color: 'var(--text-muted)',
                        }
                      : overCap
                        ? {
                            borderColor: 'var(--sem-negative-border)',
                            backgroundColor: 'var(--sem-negative-soft)',
                            color: 'var(--sem-negative)',
                          }
                        : {
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-surface-elevated)',
                            color: 'var(--text-primary)',
                          }
                  }
                >
                  <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-semibold">{b.baseLabel}</span>
                  <span className="opacity-60">·</span>
                  <span>
                    {b.ranchCount === 0
                      ? 'Geen Ranch'
                      : `${b.ranchCount} ${b.ranchCount === 1 ? 'Ranch' : 'Ranches'} (${activeInBase}/${capacity})`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Row 2: Unified MetricFilterBar + Category + Search */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <MetricFilterBar<StatusFilter>
              ariaLabel="Filter op ranch status"
              activeId={statusFilter}
              onSelect={setStatusFilter}
              items={[
                { id: 'all', label: 'Alles', count: evaluation.counts.total, testId: 'ranch-filter-all' },
                {
                  id: 'inactive',
                  label: 'Niet actief',
                  count: inactiveCount,
                  tone: inactiveCount > 0 ? 'gold' : 'default',
                  testId: 'ranch-filter-inactive',
                },
                {
                  id: 'active',
                  label: 'Actief',
                  count: evaluation.counts.active,
                  tone: 'optimal',
                  testId: 'ranch-filter-active',
                },
                {
                  id: 'upgradeable',
                  label: 'Upgradebaar',
                  count: evaluation.counts.upgradeable,
                  tone: evaluation.counts.upgradeable > 0 ? 'paldium' : 'default',
                  testId: 'ranch-filter-upgradeable',
                },
              ]}
            />

            <label htmlFor="ranch-category-select" className="sr-only">
              Filter op categorie
            </label>
            <select
              id="ranch-category-select"
              data-testid="ranch-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              className="min-h-11 sm:min-h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-mono-tabular font-medium text-[var(--text-primary)] cursor-pointer focus:outline-none focus:border-[var(--border-strong)]"
            >
              <option value="all" className="bg-[var(--bg-surface)]">
                Alle categorieën ({evaluation.counts.total})
              </option>
              <option value="essential" className="bg-[var(--bg-surface)]">
                Essentieel ({evaluation.counts.essentialTotal})
              </option>
              <option value="extra" className="bg-[var(--bg-surface)]">
                Extra &amp; Inkomen ({evaluation.counts.total - evaluation.counts.essentialTotal})
              </option>
            </select>
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <label htmlFor="ranch-search-input" className="sr-only">
              Zoek Ranch-item of Pal
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="ranch-search-input"
              data-testid="ranch-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek item of Pal (bijv. Milk)..."
              className="min-h-11 sm:min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Zoektekst wissen"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Ranch Item Cards Grid */}
      {sortedItems.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
          <Package className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <div className="font-display text-base font-bold">Geen Ranch-items gevonden</div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Pas het filter of de zoekterm aan om alle {evaluation.counts.total} items weer te zien.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setCategoryFilter('all');
              setSearch('');
            }}
            className="mt-2 inline-flex min-h-11 items-center rounded-lg px-4 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {sortedItems.map((ev) => (
            <RanchItemCard
              key={ev.item.id}
              ev={ev}
              onOpenRecipe={(speciesId) => openBreedingExplorer(speciesId)}
              onOpenPalUpgrade={handleOpenRanchPalUpgrade}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface RanchItemCardProps {
  ev: RanchItemEvaluation;
  onOpenRecipe: (speciesId: string) => void;
  onOpenPalUpgrade: (palInstanceId: string) => void;
}

const RanchItemCard: React.FC<RanchItemCardProps> = ({ ev, onOpenRecipe, onOpenPalUpgrade }) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const badge = STATUS_BADGE[ev.status];
  const topCandidate = ev.candidates.find((c) => !c.isSecondary) ?? ev.candidates[0];
  const bestOwned = ev.ownedCandidates[0];
  const hasSecondaryDetails =
    Boolean(ev.breedSuggestion) || ev.ownedCandidates.length > 1 || ev.candidates.length > 1;

  return (
    <article
      data-testid={`ranch-card-${ev.item.id}`}
      className="min-w-0 rounded-xl border bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3"
      style={{
        borderColor:
          ev.status === 'disabled_in_base'
            ? 'var(--sem-negative-border)'
            : ev.isLowStock && ev.status !== 'active'
              ? 'var(--sem-gold-border)'
              : 'var(--border-subtle)',
      }}
    >
      <div className="space-y-2.5">
        {/* Card Header: Item + Status + Stock */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                {ev.item.name}
              </h2>
              {ev.item.category === 'essential' && (
                <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Essentieel
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ev.item.purpose}</p>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span
              className="rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold"
              style={badge.style}
            >
              {badge.label}
            </span>
            {ev.stock !== undefined && (
              <span
                className="font-mono-tabular text-[11px]"
                style={ev.isLowStock ? { color: 'var(--sem-action)', fontWeight: 600 } : undefined}
              >
                {formatStock(ev.stock)} op voorraad{ev.isLowStock ? ' (laag)' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Active Ranch Workers */}
        {ev.activePals.length > 0 && (
          <div className="space-y-1.5">
            {ev.activePals.map((w, idx) => (
              <div
                key={`${w.instanceId}_${idx}`}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PalAvatar speciesId={w.species.id} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                          {w.species.name}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          <WorkIcon role="farming" size={12} /> Lv.{w.farmingLevel}
                        </span>
                        {w.isDark && (
                          <span
                            className="inline-flex items-center gap-0.5 font-mono-tabular text-[10px] font-semibold"
                            style={{ color: 'var(--el-dark)' }}
                          >
                            <Moon className="h-2.5 w-2.5" aria-hidden="true" /> 24/7
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                        Actief in {w.baseLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`ranch-active-upgrade-${w.instanceId}`}
                      onClick={() => onOpenPalUpgrade(w.instanceId)}
                      title={`Bekijk directe passive- en Surgery-upgrades voor ${w.species.name}`}
                      className="min-h-9 px-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <span>Upgrade</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--sem-optimal)' }}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {w.distractingWorksEnabled.length > 0 && (
                  <div
                    className="rounded-md border px-2.5 py-1.5 text-[11px] flex items-start gap-1.5"
                    style={{
                      backgroundColor: 'var(--sem-gold-soft)',
                      borderColor: 'var(--sem-gold-border)',
                      color: 'var(--sem-gold)',
                    }}
                  >
                    <Wrench className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Monitoring Stand:</strong> zet{' '}
                      {w.distractingWorksEnabled.map(workLabel).join(', ')} uit.
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Farming Disabled on Monitoring Stand Alert */}
        {ev.disabledInBasePals.length > 0 && (
          <div className="space-y-1.5">
            {ev.disabledInBasePals.map((w, idx) => (
              <div
                key={`dis_${w.instanceId}_${idx}`}
                className="rounded-lg border p-2.5 flex items-start gap-2 text-xs"
                style={{
                  backgroundColor: 'var(--sem-negative-soft)',
                  borderColor: 'var(--sem-negative-border)',
                  color: 'var(--sem-negative)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>{w.species.name}</strong> in <strong>{w.baseLabel}</strong> heeft{' '}
                  <strong>Farming UIT</strong> op de Monitoring Stand.
                </div>
              </div>
            ))}
          </div>
        )}

        {/* In Palbox — Ready to Deploy */}
        {ev.status === 'in_palbox' && bestOwned && bestOwned.ownedBucket && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <PalAvatar speciesId={bestOwned.species.id} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                    {bestOwned.species.name}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    Lv.{bestOwned.farmingLevel}
                    {bestOwned.isDark ? ' · 24/7' : ''}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  {bestOwned.note}
                </div>
              </div>
            </div>
            {bestOwned.ownedBucket.all[0] && (
              <CoordPill label={bestOwned.ownedBucket.all[0].location.label} size="sm" />
            )}
          </div>
        )}

        {/* Missing — Top Recommendation */}
        {ev.status === 'missing' && topCandidate && (
          <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 flex items-center gap-2.5">
            <PalAvatar speciesId={topCandidate.species.id} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                  Aanrader: {topCandidate.species.name}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  Farming Lv.{topCandidate.farmingLevel}
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                {topCandidate.note}
              </div>
            </div>
          </div>
        )}

        {/* Upgrade Banner (only when genuinely upgradeable) */}
        {ev.upgradeCandidate && (
          <div
            className="rounded-lg border px-2.5 py-2 text-xs flex items-center gap-2"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: 'var(--sem-paldium-text)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong>Upgrade:</strong> {ev.upgradeCandidate.species.name} (Lv.
              {ev.upgradeCandidate.farmingLevel}
              {ev.upgradeCandidate.isDark ? ' · 24/7' : ''})
              {ev.upgradeCandidate.ownedBucket?.all[0]
                ? ` · ${ev.upgradeCandidate.ownedBucket.all[0].location.label}`
                : ''}
            </span>
          </div>
        )}

        {/* Progressive Disclosure Details: Breed hint + other owned candidates */}
        {detailsOpen && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
            {ev.breedSuggestion && (
              <div>
                {ev.breedSuggestion.kind === 'one_step' && ev.breedSuggestion.oneStep ? (
                  <span>
                    <strong className="text-[var(--text-primary)]">Direct te fokken (1 stap):</strong>{' '}
                    {resolveSpecies(ev.breedSuggestion.oneStep.recipe.parentA).name} +{' '}
                    {resolveSpecies(ev.breedSuggestion.oneStep.recipe.parentB).name} →{' '}
                    <strong>{resolveSpecies(ev.breedSuggestion.targetSpeciesId).name}</strong>
                  </span>
                ) : ev.breedSuggestion.twoStep ? (
                  <span>
                    <strong className="text-[var(--text-primary)]">Te fokken (2 stappen):</strong>{' '}
                    via {resolveSpecies(ev.breedSuggestion.twoStep.intermediateSpeciesId).name} +{' '}
                    {resolveSpecies(ev.breedSuggestion.twoStep.step2.ownedPartnerSpeciesId).name} →{' '}
                    <strong>{resolveSpecies(ev.breedSuggestion.targetSpeciesId).name}</strong>
                  </span>
                ) : null}
              </div>
            )}
            {ev.ownedCandidates.length > 1 && (
              <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                Ook in bezit:{' '}
                {ev.ownedCandidates
                  .slice(1)
                  .map((c) => `${c.species.name} (${c.ownedBucket?.total ?? 0}×)`)
                  .join(', ')}
              </div>
            )}
            <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
              Alle geschikte soorten: {ev.candidates.map((c) => c.species.name).join(', ')}
            </div>
          </div>
        )}
      </div>

      {/* Card Footer: Disclosure Toggle (left) + Single Clear Action (right) */}
      {(ev.upgradeCandidate || ev.status === 'missing' || ev.candidates.length > 0) && (
        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          {hasSecondaryDetails ? (
            <button
              type="button"
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen((v) => !v)}
              className="min-h-9 px-2 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>
                {ev.breedSuggestion ? 'Fok-hint & opties' : `${ev.candidates.length} opties`}
              </span>
              {detailsOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
              {ev.candidates.length} geschikte Pal
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenRecipe(
                ev.upgradeCandidate?.species.id ??
                  bestOwned?.species.id ??
                  topCandidate?.species.id ??
                  ev.candidates[0]!.species.id,
              )
            }
            className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {ev.upgradeCandidate || ev.status === 'missing' ? (
              <>
                <span>Fok-recept</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Bekijk Pal</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      )}
    </article>
  );
};
