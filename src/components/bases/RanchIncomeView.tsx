import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Home,
  Moon,
  Package,
  RefreshCw,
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
import { PalAvatar } from '../common/PalAvatar';
import { CoordPill } from '../common/TraitPill';
import { WorkIcon } from '../common/PalworldIcons';
import type { ParsedPal, RanchOverview, WorkType } from '../../types/palworld';

interface RanchIncomeViewProps {
  ownedPals: ParsedPal[];
  ranchOverview?: RanchOverview;
  onRefreshFolder?: () => void;
}

type StatusFilter = 'all' | 'inactive' | 'active' | 'upgradeable';
type CategoryFilter = 'all' | RanchItemCategory;

const STATUS_BADGE: Record<
  RanchItemStatus,
  { label: string; style: React.CSSProperties }
> = {
  active: {
    label: 'Actief in Ranch',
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
    label: 'In Palbox (zet in Ranch)',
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
  onRefreshFolder,
}) => {
  const openBreedingExplorer = useAppStore((s) => s.openBreedingExplorer);
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const folderRefreshing = useAppStore((s) => s.folderRefreshing);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');

  const evaluation = useMemo(
    () => evaluateRanchOverview(ownedPals, ranchOverview),
    [ownedPals, ranchOverview],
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

  return (
    <div className="space-y-5" data-testid="ranch-income-view">
      {/* Header & KPI Strip */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              MonsterFarm Slots · Monitoring Stand · Voorraad
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                Ranch &amp; Passief Inkomen
              </h2>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--sem-gold-soft)',
                  borderColor: 'var(--sem-gold-border)',
                  color: 'var(--sem-gold)',
                }}
              >
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                Alle {evaluation.counts.total} v1.0.5 Ranch-items
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              Direct overzicht van welke grondstoffen en passief inkomen je al farmt, wat nog klaarstaat in je Palbox (met exacte coördinaten) en waar je <strong className="text-[var(--text-primary)]">Monitoring Stand</strong> afleiding kan uitschakelen.
            </p>
          </div>

          {linkedFolderName && onRefreshFolder && (
            <button
              type="button"
              onClick={onRefreshFolder}
              disabled={folderRefreshing}
              className="min-h-11 px-4 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0 self-start cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                borderColor: 'var(--sem-optimal-border)',
                color: 'var(--sem-optimal)',
              }}
            >
              <RefreshCw className={`h-4 w-4 ${folderRefreshing ? 'animate-spin' : ''}`} />
              <span>{folderRefreshing ? 'Verversen...' : 'Ververs save'}</span>
            </button>
          )}
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Essentiële items</div>
            <div
              className="mt-1 font-display text-2xl font-bold font-mono-tabular"
              style={{
                color:
                  evaluation.counts.essentialMissingOrInactive === 0
                    ? 'var(--sem-optimal)'
                    : 'var(--sem-gold)',
              }}
              data-testid="ranch-kpi-essential"
            >
              {evaluation.counts.essentialActive}
              <span className="text-sm font-medium text-[var(--text-muted)]">
                {' '}/ {evaluation.counts.essentialTotal}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)] font-mono-tabular">
              {evaluation.counts.essentialMissingOrInactive === 0
                ? 'Alles draait!'
                : `${evaluation.counts.essentialMissingOrInactive} nog inactief`}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="flex items-center justify-between gap-1 text-xs font-medium text-[var(--text-secondary)]">
              <span>Ranch-capaciteit</span>
              <span className="font-mono-tabular font-semibold" style={{ color: 'var(--sem-paldium)' }}>
                {freeRanchSlots} vrij
              </span>
            </div>
            <div className="mt-1 font-display text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
              {evaluation.occupiedRanchSlots}
              <span className="text-sm font-medium text-[var(--text-muted)]">
                {' '}/ {evaluation.totalRanchSlots}
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
              role="progressbar"
              aria-valuenow={ranchSlotPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Ranch bezetting"
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${ranchSlotPct}%`,
                  backgroundColor:
                    evaluation.occupiedRanchSlots > evaluation.totalRanchSlots
                      ? 'var(--sem-negative)'
                      : 'var(--sem-optimal)',
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Klaar in Palbox</div>
            <div
              className="mt-1 font-display text-2xl font-bold font-mono-tabular"
              style={{ color: 'var(--sem-paldium)' }}
            >
              {evaluation.counts.inPalbox}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)] font-mono-tabular">
              {evaluation.counts.disabledInBase > 0
                ? `+ ${evaluation.counts.disabledInBase} met Farming UIT`
                : 'Direct inzetbaar'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
            <div className="text-xs font-medium text-[var(--text-secondary)]">Upgradebaar</div>
            <div
              className="mt-1 font-display text-2xl font-bold font-mono-tabular"
              style={{ color: 'var(--el-dark)' }}
            >
              {evaluation.counts.upgradeable}
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)] font-mono-tabular">
              Hogere Farming Lv. of 24/7 Dark
            </div>
          </div>
        </div>

        {/* Per-Base Ranch Strip */}
        {evaluation.bases.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {evaluation.bases.map((b) => {
              const activeInBase = b.activeRanchPals.filter((p) => !p.farmingDisabled).length;
              const capacity = b.ranchCount * 4;
              const overCap = capacity > 0 && activeInBase > capacity;
              return (
                <div
                  key={b.baseId}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono-tabular"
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
                      : `${b.ranchCount} ${b.ranchCount === 1 ? 'Ranch' : 'Ranches'} (${activeInBase}/${capacity} bezet)`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          {/* Status Filter Pills */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter op ranch status">
            {(
              [
                { id: 'all', label: `Alles (${evaluation.counts.total})` },
                { id: 'inactive', label: `Niet actief (${inactiveCount})` },
                { id: 'active', label: `Actief (${evaluation.counts.active})` },
                { id: 'upgradeable', label: `Upgradebaar (${evaluation.counts.upgradeable})` },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`ranch-filter-${f.id}`}
                onClick={() => setStatusFilter(f.id)}
                aria-pressed={statusFilter === f.id}
                className={`min-h-11 rounded-lg border px-3 text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative flex-1 md:max-w-xs">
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
              placeholder="Zoek item of Pal (bijv. Milk, IceFox)..."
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

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter op categorie">
          {(
            [
              { id: 'all', label: 'Alle categorieën' },
              { id: 'essential', label: `Essentieel (${evaluation.counts.essentialTotal})` },
              {
                id: 'extra',
                label: `Extra & Passief Inkomen (${evaluation.counts.total - evaluation.counts.essentialTotal})`,
              },
            ] as Array<{ id: CategoryFilter; label: string }>
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`ranch-cat-${c.id}`}
              onClick={() => setCategoryFilter(c.id)}
              aria-pressed={categoryFilter === c.id}
              className={`min-h-10 rounded-lg border px-3 text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                categoryFilter === c.id
                  ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {sortedItems.map((ev) => (
            <RanchItemCard
              key={ev.item.id}
              ev={ev}
              onOpenRecipe={(speciesId) => openBreedingExplorer(speciesId)}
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
}

const RanchItemCard: React.FC<RanchItemCardProps> = ({ ev, onOpenRecipe }) => {
  const badge = STATUS_BADGE[ev.status];
  const topCandidate = ev.candidates.find((c) => !c.isSecondary) ?? ev.candidates[0];
  const bestOwned = ev.ownedCandidates[0];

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
      <div className="space-y-3">
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                {ev.item.name}
              </h3>
              <span className="font-mono-tabular text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-muted)]">
                {ev.item.category === 'essential' ? 'Essentieel' : 'Extra'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ev.item.purpose}</p>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span
              className="rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold"
              style={badge.style}
            >
              {badge.label}
            </span>
            {ev.stock !== undefined && (
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold"
                style={
                  ev.isLowStock
                    ? {
                        backgroundColor: 'var(--sem-action-soft)',
                        borderColor: 'var(--sem-action-border)',
                        color: 'var(--sem-action)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <Package className="h-3 w-3" aria-hidden="true" />
                Voorraad: {formatStock(ev.stock)}
                {ev.isLowStock ? ' (laag)' : ''}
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
                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold border"
                            style={{
                              backgroundColor: 'var(--el-dark-soft)',
                              borderColor: 'var(--el-dark-border)',
                              color: 'var(--el-dark)',
                            }}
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
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    style={{ color: 'var(--sem-optimal)' }}
                    aria-hidden="true"
                  />
                </div>

                {/* Monitoring Stand Distraction Alert */}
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
                      <strong>Monitoring Stand tip:</strong> zet{' '}
                      {w.distractingWorksEnabled.map(workLabel).join(', ')} uit zodat deze Pal niet wegloopt uit je Ranch.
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
                className="rounded-lg border p-2.5 flex items-start gap-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--sem-negative-soft)',
                  borderColor: 'var(--sem-negative-border)',
                  color: 'var(--sem-negative)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>{w.species.name}</strong> staat in <strong>{w.baseLabel}</strong>, maar{' '}
                  <strong>Farming staat UIT</strong> op je Monitoring Stand! Zet Farming aan om direct {ev.item.name} te produceren.
                </div>
              </div>
            ))}
          </div>
        )}

        {/* In Palbox — Ready to Deploy with exact PALFORGE CoordPill */}
        {ev.status === 'in_palbox' && bestOwned && bestOwned.ownedBucket && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <PalAvatar speciesId={bestOwned.species.id} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                      {bestOwned.species.name}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Farming Lv.{bestOwned.farmingLevel}
                    </span>
                    {bestOwned.isDark && (
                      <span
                        className="rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold border"
                        style={{
                          backgroundColor: 'var(--el-dark-soft)',
                          borderColor: 'var(--el-dark-border)',
                          color: 'var(--el-dark)',
                        }}
                      >
                        24/7 Dark
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{bestOwned.note}</div>
                </div>
              </div>
              {bestOwned.ownedBucket.all[0] && (
                <CoordPill label={bestOwned.ownedBucket.all[0].location.label} size="sm" />
              )}
            </div>
            {ev.ownedCandidates.length > 1 && (
              <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                Ook in bezit:{' '}
                {ev.ownedCandidates
                  .slice(1)
                  .map((c) => `${c.species.name} (${c.ownedBucket?.total ?? 0}×)`)
                  .join(', ')}
              </div>
            )}
          </div>
        )}

        {/* Missing — Best Target Candidate */}
        {ev.status === 'missing' && topCandidate && (
          <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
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
                <div className="text-[11px] text-[var(--text-secondary)]">{topCandidate.note}</div>
              </div>
            </div>
          </div>
        )}

        {/* Upgrade Opportunity Banner */}
        {ev.upgradeCandidate && (
          <div
            className="rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: 'var(--sem-paldium-text)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                <strong>Upgrade:</strong> {ev.upgradeCandidate.species.name} (Farming Lv.
                {ev.upgradeCandidate.farmingLevel}
                {ev.upgradeCandidate.isDark ? ' · 24/7 Dark' : ''})
                {ev.upgradeCandidate.ownedBucket?.all[0]
                  ? ` — al in bezit (${ev.upgradeCandidate.ownedBucket.all[0].location.label})`
                  : ''}
              </span>
            </div>
          </div>
        )}

        {/* Quick Breed Hint */}
        {ev.breedSuggestion && (
          <div className="text-xs text-[var(--text-secondary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-lg px-3 py-2">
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
      </div>

      {/* Card Footer CTA */}
      {(ev.upgradeCandidate || ev.status === 'missing' || ev.candidates.length > 0) && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="text-[11px] text-[var(--text-muted)] font-mono-tabular truncate">
            {ev.candidates.length} {ev.candidates.length === 1 ? 'geschikte Pal' : 'geschikte Pals'}
          </div>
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
            className="min-h-10 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: 'var(--sem-paldium-text)',
            }}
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
