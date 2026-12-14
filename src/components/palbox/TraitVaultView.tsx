import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowUpDown,
  ChevronRight,
  Egg,
  Lock,
  Search,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { resolvePassive, resolveSpecies, WORK_TYPE_LABELS } from '../../data/registry';
import { getMatchingExcludedPrefix } from '../../utils/palFilters';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { HelpSectionButton } from '../common/CalmPrimitives';
import type { EggsBySpeciesMap, PalIvs, ParsedPal, WorkType } from '../../types/palworld';

interface TraitVaultViewProps {
  pals: ParsedPal[];
  assignedPalIds: Record<string, string>;
  traitDonorMap: Map<string, string[]>;
  safeFodderBySpecies: Map<string, number>;
  eggsBySpecies?: EggsBySpeciesMap;
}

type LocationFilter = 'all' | 'donors' | 'excluded' | 'base' | 'palbox' | 'dps' | 'viewing_cage' | 'party';
type SortMode = 'default' | 'iv_desc' | 'level_desc';

function ivAverage(ivs?: PalIvs): number {
  if (!ivs) return -1;
  return Math.round((ivs.hp + ivs.attack + ivs.defense) / 3);
}

export const TraitVaultView: React.FC<TraitVaultViewProps> = ({
  pals,
  assignedPalIds,
  traitDonorMap,
  safeFodderBySpecies,
  eggsBySpecies,
}) => {
  const protectedPalIds = useAppStore((s) => s.protectedPalIds);
  const excludedNicknamePrefixes = useAppStore((s) => s.excludedNicknamePrefixes);
  const excludePrefixesFromBreeding = useAppStore((s) => s.excludePrefixesFromBreeding);
  const toggleProtectedPal = useAppStore((s) => s.toggleProtectedPal);
  const bases = useAppStore((s) => s.bases);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [query, setQuery] = useState('');
  const [locFilter, setLocFilter] = useState<LocationFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [selectedPalId, setSelectedPalId] = useState<string | null>(null);

  const baseById = useMemo(() => new Map(bases.map((b) => [b.id, b])), [bases]);

  const locationCounts = useMemo(() => {
    const counts = { base: 0, palbox: 0, dps: 0, viewing_cage: 0, party: 0 };
    for (const p of pals) {
      if (p.location.type === 'base') counts.base += 1;
      else if (p.location.type === 'palbox') counts.palbox += 1;
      else if (p.location.type === 'dps') counts.dps += 1;
      else if (p.location.type === 'viewing_cage') counts.viewing_cage += 1;
      else if (p.location.type === 'party') counts.party += 1;
    }
    return counts;
  }, [pals]);

  const eggCountBySpeciesLower = useMemo(() => {
    const map = new Map<string, number>();
    if (!eggsBySpecies) return map;
    for (const [spId, counts] of Object.entries(eggsBySpecies)) {
      if (counts.total > 0) map.set(spId.toLowerCase(), counts.total);
    }
    return map;
  }, [eggsBySpecies]);

  const hasAnyIvs = useMemo(() => pals.some((p) => Boolean(p.ivs)), [pals]);

  const excludedPrefixByPalId = useMemo(() => {
    const map = new Map<string, string>();
    if (excludedNicknamePrefixes.length === 0) return map;
    for (const p of pals) {
      const matched = getMatchingExcludedPrefix(p, excludedNicknamePrefixes);
      if (matched) map.set(p.instanceId, matched);
    }
    return map;
  }, [pals, excludedNicknamePrefixes]);

  const excludedCount = excludedPrefixByPalId.size;
  const effectiveLocFilter: LocationFilter =
    locFilter === 'excluded' && excludedCount === 0 ? 'all' : locFilter;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pals.filter((pal) => {
      if (effectiveLocFilter === 'donors' && !traitDonorMap.has(pal.instanceId)) return false;
      if (effectiveLocFilter === 'excluded' && !excludedPrefixByPalId.has(pal.instanceId)) return false;
      if (
        effectiveLocFilter !== 'all' &&
        effectiveLocFilter !== 'donors' &&
        effectiveLocFilter !== 'excluded' &&
        pal.location.type !== effectiveLocFilter
      ) {
        return false;
      }
      if (!q) return true;

      const sp = resolveSpecies(pal.speciesId);
      if (sp.name.toLowerCase().includes(q)) return true;
      if (pal.nickname?.toLowerCase().includes(q)) return true;
      if (pal.location.label.toLowerCase().includes(q)) return true;
      if (pal.passives.some((pid) => resolvePassive(pid).name.toLowerCase().includes(q))) {
        return true;
      }
      return Object.keys(sp.workSuitabilities).some((wt) =>
        (WORK_TYPE_LABELS[wt as WorkType] ?? wt).toLowerCase().includes(q),
      );
    });

    if (sortMode === 'iv_desc') {
      return [...list].sort((a, b) => ivAverage(b.ivs) - ivAverage(a.ivs) || b.level - a.level);
    }
    if (sortMode === 'level_desc') {
      return [...list].sort((a, b) => b.level - a.level || ivAverage(b.ivs) - ivAverage(a.ivs));
    }
    return list;
  }, [pals, query, effectiveLocFilter, traitDonorMap, excludedPrefixByPalId, sortMode]);

  const donorCount = traitDonorMap.size;
  const selectedPal = selectedPalId
    ? pals.find((p) => p.instanceId === selectedPalId) ?? null
    : null;

  return (
    <div className="space-y-4" data-testid="trait-vault-view">
      {/* Compact Unified Search + Sort + Metric-Filter Bar */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="palbox-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Zoek in ${pals.length} Pals op naam, passive, rol of P.4...`}
              className="w-full min-h-11 sm:min-h-10 pl-9 pr-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Zoektekst wissen"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex-1 sm:flex-initial inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1">
              <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
              <label htmlFor="vault-sort-select" className="sr-only">
                Sorteer Pals
              </label>
              <select
                id="vault-sort-select"
                data-testid="vault-sort-select"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="min-h-9 sm:min-h-8 bg-transparent text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer w-full"
              >
                <option value="default" className="bg-[var(--bg-surface)]">
                  Volgorde: Standaard
                </option>
                {hasAnyIvs && (
                  <option value="iv_desc" className="bg-[var(--bg-surface)]">
                    Sorteer: Hoogste IV
                  </option>
                )}
                <option value="level_desc" className="bg-[var(--bg-surface)]">
                  Sorteer: Hoogste Level
                </option>
              </select>
            </div>

            <HelpSectionButton section="trait_vault" label="Uitleg over Trait Vault & Donor Radar" />
          </div>
        </div>

        {/* Neutral Location + Donor Metric Filter Strip */}
        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 pr-6 sm:pr-0">
            {(
              [
                { id: 'all', label: `Alle (${pals.length})` },
                { id: 'donors', label: `Trait Donors (${donorCount})`, isDonor: donorCount > 0 },
                ...(excludedCount > 0
                  ? [{ id: 'excluded' as const, label: `Uitgesloten (${excludedCount})` }]
                  : []),
                { id: 'base', label: `Bases (${locationCounts.base})` },
                { id: 'palbox', label: `Palbox (${locationCounts.palbox})` },
                { id: 'party', label: `Party (${locationCounts.party})` },
                { id: 'dps', label: `DPS (${locationCounts.dps})` },
                ...(locationCounts.viewing_cage > 0
                  ? [{ id: 'viewing_cage' as const, label: `Cages (${locationCounts.viewing_cage})` }]
                  : []),
              ] as Array<{ id: LocationFilter; label: string; isDonor?: boolean }>
            ).map((f) => {
              const active = effectiveLocFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`vault-filter-${f.id}`}
                  aria-pressed={active}
                  onClick={() => setLocFilter(f.id)}
                  className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.isDonor && (
                    <ShieldAlert
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--sem-gold)' }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-1 w-8 bg-gradient-to-l from-[var(--bg-surface)] to-transparent"
          />
        </div>
      </section>

      {/* Calm 3-Layer Pal Card Grid (click card for full Pal-Detail Drawer!) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
        {filtered.slice(0, 120).map((pal) => {
          const sp = resolveSpecies(pal.speciesId);
          const isProtected = protectedPalIds.includes(pal.instanceId);
          const matchedPrefix = excludedPrefixByPalId.get(pal.instanceId);
          const donorTraits = traitDonorMap.get(pal.instanceId);
          const assignedBaseId = assignedPalIds[pal.instanceId];
          const assignedBase = assignedBaseId ? baseById.get(assignedBaseId) : undefined;
          const isDeployedInAssignedBase =
            pal.location.type === 'base' &&
            Boolean(
              assignedBase?.linkedSaveBaseId &&
                pal.location.baseId === assignedBase.linkedSaveBaseId,
            );
          const avgIv = ivAverage(pal.ivs);

          const topWork = Object.entries(sp.workSuitabilities).sort(
            (a, b) => (b[1] ?? 0) - (a[1] ?? 0),
          )[0];

          return (
            <div
              key={pal.instanceId}
              className="h-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] p-3.5 flex flex-col justify-between gap-2.5 transition-colors"
            >
              {/* Layer 1: Identity + Coord + Protect Toggle */}
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPalId(pal.instanceId)}
                  className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer group focus:outline-none"
                >
                  <PalAvatar
                    speciesId={pal.speciesId}
                    size="md"
                    isAlpha={pal.isAlpha}
                    isLucky={pal.isLucky}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-semibold text-sm text-[var(--text-primary)] group-hover:underline truncate">
                        {sp.name}
                      </span>
                      {pal.nickname && (
                        <span className="text-xs text-[var(--text-muted)] truncate">
                          &ldquo;{pal.nickname}&rdquo;
                        </span>
                      )}
                      {pal.condenseRank > 0 && (
                        <span
                          className="font-mono-tabular text-xs font-bold"
                          style={{ color: 'var(--sem-gold)' }}
                        >
                          ★{pal.condenseRank}
                        </span>
                      )}
                      <span className="text-xs text-[var(--text-muted)]">
                        {pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <CoordPill label={pal.location.label} size="sm" />
                      {matchedPrefix && (
                        <span
                          data-testid={`pal-excluded-badge-${pal.instanceId}`}
                          title={`Uitgesloten van bases door naam-prefix "${matchedPrefix}"${excludePrefixesFromBreeding ? ' (ook van Breeding)' : ''}`}
                          className="font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                        >
                          {matchedPrefix}
                        </span>
                      )}
                      {donorTraits && (
                        <span
                          className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                          style={{
                            backgroundColor: 'var(--sem-gold-soft)',
                            borderColor: 'var(--sem-gold-border)',
                            color: 'var(--sem-gold)',
                          }}
                        >
                          <ShieldAlert className="h-3 w-3" /> Donor
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleProtectedPal(pal.instanceId)}
                  aria-pressed={isProtected}
                  aria-label={
                    isProtected
                      ? `Hef bescherming op voor ${sp.name}`
                      : `Markeer ${sp.name} als beschermd tegen base-inzet`
                  }
                  title={
                    isProtected
                      ? 'Beschermd/Combat: uitgesloten van Base Helper'
                      : 'Markeer als Beschermd/Combat'
                  }
                  className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                    isProtected
                      ? 'border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] text-[var(--sem-action)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isProtected ? <Lock className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                </button>
              </div>

              {/* Layer 2: Key Signal Strip (Top Work + Compact IV + Base Assignment) */}
              <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  {topWork && (
                    <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                      <WorkIcon role={topWork[0] as WorkType} size={12} />
                      <span>
                        {WORK_TYPE_LABELS[topWork[0] as WorkType] ?? topWork[0]} Lv{' '}
                        {(topWork[1] ?? 0) +
                          (pal.condenseRank >= 4 ? 1 : 0) +
                          (pal.appliedBooks[topWork[0] as WorkType] ?? 0)}
                      </span>
                    </span>
                  )}

                  {pal.ivs && (
                    <span
                      data-testid={`pal-iv-badge-${pal.instanceId}`}
                      className="font-semibold"
                      style={
                        avgIv >= 85
                          ? { color: 'var(--sem-optimal)' }
                          : avgIv >= 65
                            ? { color: 'var(--sem-paldium-text)' }
                            : undefined
                      }
                    >
                      IV {avgIv}
                    </span>
                  )}
                </div>

                {assignedBase && (
                  <span
                    className="truncate max-w-[160px]"
                    style={{
                      color: isDeployedInAssignedBase
                        ? 'var(--sem-optimal)'
                        : 'var(--sem-paldium-text)',
                    }}
                  >
                    {isDeployedInAssignedBase ? 'Actief' : 'Gepland'}: {assignedBase.name}
                  </span>
                )}
              </div>

              {/* Layer 3: Passives + Subtle Details Trigger */}
              <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] flex items-end justify-between gap-2">
                <div className="flex flex-wrap gap-1 min-w-0">
                  {pal.passives.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)] italic">0 passives</span>
                  ) : (
                    pal.passives.map((pid, idx) => (
                      <TraitPill key={`${pid}-${idx}`} passiveId={pid} compact />
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPalId(pal.instanceId)}
                  aria-label={`Bekijk details van ${sp.name}`}
                  className="min-h-8 px-1.5 rounded text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <span>Details</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length > 120 && (
        <div className="text-center text-xs font-mono-tabular text-[var(--text-muted)]">
          Toont eerste 120 van {filtered.length} Pals — gebruik de zoekbalk om specifieker te filteren.
        </div>
      )}

      {/* Progressive Disclosure: Pal Detail Drawer (full IVs, all works, elements, fodder, eggs) */}
      <Dialog.Root
        open={Boolean(selectedPal)}
        onOpenChange={(open) => {
          if (!open) setSelectedPalId(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
          {selectedPal && (() => {
            const sp = resolveSpecies(selectedPal.speciesId);
            const isProtected = protectedPalIds.includes(selectedPal.instanceId);
            const selectedMatchedPrefix = excludedPrefixByPalId.get(selectedPal.instanceId);
            const donorTraits = traitDonorMap.get(selectedPal.instanceId);
            const assignedBaseId = assignedPalIds[selectedPal.instanceId];
            const assignedBase = assignedBaseId ? baseById.get(assignedBaseId) : undefined;
            const isDeployedInAssignedBase =
              selectedPal.location.type === 'base' &&
              Boolean(
                assignedBase?.linkedSaveBaseId &&
                  selectedPal.location.baseId === assignedBase.linkedSaveBaseId,
              );
            const safeFodder = safeFodderBySpecies.get(selectedPal.speciesId) ?? 0;
            const speciesEggCount =
              eggCountBySpeciesLower.get(selectedPal.speciesId.toLowerCase()) ?? 0;
            const avgIv = ivAverage(selectedPal.ivs);
            const allWorks = Object.entries(sp.workSuitabilities).sort(
              (a, b) => (b[1] ?? 0) - (a[1] ?? 0),
            );

            return (
              <Dialog.Content
                data-testid="pal-detail-drawer"
                className="fixed z-50 inset-x-0 bottom-0 md:inset-y-0 md:left-auto md:right-0 w-full md:w-[420px] max-h-[88dvh] md:max-h-dvh flex flex-col overflow-hidden rounded-t-2xl md:rounded-none md:border-l border-t md:border-t-0 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
              >
                <div className="shrink-0 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PalAvatar
                      speciesId={selectedPal.speciesId}
                      size="md"
                      isAlpha={selectedPal.isAlpha}
                      isLucky={selectedPal.isLucky}
                    />
                    <div className="min-w-0">
                      <Dialog.Title className="font-display font-bold text-base truncate flex items-center gap-1.5">
                        <span>{sp.name}</span>
                        {selectedPal.condenseRank > 0 && (
                          <span style={{ color: 'var(--sem-gold)' }} className="font-mono-tabular text-xs">
                            ★{selectedPal.condenseRank}
                          </span>
                        )}
                      </Dialog.Title>
                      <Dialog.Description className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                        Lv.{selectedPal.level}{' '}
                        {selectedPal.gender === 'Male'
                          ? '♂'
                          : selectedPal.gender === 'Female'
                            ? '♀'
                            : ''}{' '}
                        · #{sp.dexNo}
                      </Dialog.Description>
                    </div>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Sluit Pal details"
                      className="min-h-10 min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                  {/* Location, Base & Elements */}
                  <div className="flex flex-wrap items-center gap-2">
                    <CoordPill label={selectedPal.location.label} size="sm" />
                    {sp.elements.map((el) => (
                      <ElementBadge key={el} element={el} size="xs" showLabel />
                    ))}
                    {selectedMatchedPrefix && (
                      <span
                        data-testid="drawer-excluded-prefix-badge"
                        className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                      >
                        Uitgesloten ({selectedMatchedPrefix}
                        {excludePrefixesFromBreeding ? ' · ook Breeding' : ''})
                      </span>
                    )}
                    {assignedBase && (
                      <span
                        className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
                        style={
                          isDeployedInAssignedBase
                            ? {
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }
                            : {
                                backgroundColor: 'var(--sem-paldium-soft)',
                                borderColor: 'var(--sem-paldium-border)',
                                color: 'var(--sem-paldium-text)',
                              }
                        }
                      >
                        {isDeployedInAssignedBase ? 'Actief' : 'Gepland'}: {assignedBase.name}
                      </span>
                    )}
                  </div>

                  {/* Donor Alert */}
                  {donorTraits && (
                    <div
                      className="rounded-lg border p-3 text-xs flex items-start gap-2"
                      style={{
                        backgroundColor: 'var(--sem-gold-soft)',
                        borderColor: 'var(--sem-gold-border)',
                        color: 'var(--sem-gold)',
                      }}
                    >
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>Trait Donor — niet condensen!</strong> Zeldzame drager voor:{' '}
                        {donorTraits.map((tid) => resolvePassive(tid).name).join(', ')}.
                      </div>
                    </div>
                  )}

                  {/* Full IV Breakdown */}
                  {selectedPal.ivs && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono-tabular">
                        <span className="text-[var(--text-muted)] uppercase">IV Talenten</span>
                        <strong style={{ color: avgIv >= 85 ? 'var(--sem-optimal)' : 'var(--text-primary)' }}>
                          Gemiddeld {avgIv}
                        </strong>
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono-tabular text-xs">
                        <div className="rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 text-center">
                          <div className="text-[10px] text-[var(--text-muted)]">HP</div>
                          <div className="font-bold text-sm">{selectedPal.ivs.hp}</div>
                        </div>
                        <div className="rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 text-center">
                          <div className="text-[10px] text-[var(--text-muted)]">ATK</div>
                          <div className="font-bold text-sm">{selectedPal.ivs.attack}</div>
                        </div>
                        <div className="rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2 text-center">
                          <div className="text-[10px] text-[var(--text-muted)]">DEF</div>
                          <div className="font-bold text-sm">{selectedPal.ivs.defense}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* All Work Suitabilities */}
                  <div className="space-y-1.5">
                    <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      Alle werkskills
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs font-mono-tabular">
                      {allWorks.map(([wt, lvl]) => (
                        <span
                          key={wt}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                        >
                          <WorkIcon role={wt as WorkType} size={13} />
                          <span>
                            {WORK_TYPE_LABELS[wt as WorkType] ?? wt} Lv{' '}
                            {(lvl ?? 0) +
                              (selectedPal.condenseRank >= 4 ? 1 : 0) +
                              (selectedPal.appliedBooks[wt as WorkType] ?? 0)}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Passives */}
                  <div className="space-y-1.5">
                    <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      Passive Skills
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPal.passives.length === 0 ? (
                        <span className="text-xs text-[var(--text-muted)] italic">0 passives</span>
                      ) : (
                        selectedPal.passives.map((pid, idx) => (
                          <TraitPill key={`${pid}-${idx}`} passiveId={pid} />
                        ))
                      )}
                    </div>
                  </div>

                  {/* Condense Fodder & Eggs */}
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                    <span>
                      Veilige Condense Fodder:{' '}
                      <strong className="text-[var(--text-primary)]">{safeFodder}</strong>
                    </span>
                    {speciesEggCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPalId(null);
                          setActiveTab('eggs');
                        }}
                        className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                        style={{ color: 'var(--sem-gold)' }}
                      >
                        <Egg className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {speciesEggCount} {speciesEggCount === 1 ? 'ei' : 'eieren'} bekijken
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="shrink-0 px-4 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleProtectedPal(selectedPal.instanceId)}
                    className={`min-h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isProtected
                        ? 'border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] text-[var(--sem-action)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isProtected ? <Lock className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                    <span>{isProtected ? 'Beschermd (Combat)' : 'Bescherm tegen bases'}</span>
                  </button>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="min-h-10 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold cursor-pointer"
                    >
                      Sluiten
                    </button>
                  </Dialog.Close>
                </div>
              </Dialog.Content>
            );
          })()}
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
