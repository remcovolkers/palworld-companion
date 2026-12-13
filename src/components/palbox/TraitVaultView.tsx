import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Egg, Lock, Search, Shield, ShieldAlert, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { resolvePassive, resolveSpecies, WORK_TYPE_LABELS } from '../../data/registry';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import type { EggsBySpeciesMap, PalIvs, ParsedPal, WorkType } from '../../types/palworld';

interface TraitVaultViewProps {
  pals: ParsedPal[];
  assignedPalIds: Record<string, string>;
  traitDonorMap: Map<string, string[]>;
  safeFodderBySpecies: Map<string, number>;
  eggsBySpecies?: EggsBySpeciesMap;
}

type LocationFilter = 'all' | 'donors' | 'base' | 'palbox' | 'dps' | 'party';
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
  const toggleProtectedPal = useAppStore((s) => s.toggleProtectedPal);
  const bases = useAppStore((s) => s.bases);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [query, setQuery] = useState('');
  const [locFilter, setLocFilter] = useState<LocationFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');

  const baseById = useMemo(
    () => new Map(bases.map((b) => [b.id, b])),
    [bases],
  );

  // Quick Win: Live location counts on every filter tab for instant transparency
  const locationCounts = useMemo(() => {
    const counts = { base: 0, palbox: 0, dps: 0, party: 0 };
    for (const p of pals) {
      if (p.location.type === 'base') counts.base += 1;
      else if (p.location.type === 'palbox') counts.palbox += 1;
      else if (p.location.type === 'dps') counts.dps += 1;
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = pals.filter((pal) => {
      if (locFilter === 'donors' && !traitDonorMap.has(pal.instanceId)) return false;
      if (locFilter !== 'all' && locFilter !== 'donors' && pal.location.type !== locFilter) {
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
  }, [pals, query, locFilter, traitDonorMap, sortMode]);

  const donorCount = traitDonorMap.size;

  return (
    <div className="space-y-5" data-testid="trait-vault-view">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Palbox · DPS · Bases · Trait Donor Radar
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Trait Vault &amp; Palbox ({filtered.length})
          </h1>
        </div>

        {/* Trait Donor Radar summary pill (calm neutral when 0 donors, gold shield when active) */}
        <div
          className={`rounded-lg border px-3 py-2 text-xs font-mono-tabular inline-flex items-center gap-2 ${
            donorCount === 0
              ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              : ''
          }`}
          style={
            donorCount > 0
              ? {
                  backgroundColor: 'var(--sem-gold-soft)',
                  borderColor: 'var(--sem-gold-border)',
                  color: 'var(--sem-gold)',
                }
              : undefined
          }
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            {donorCount > 0 ? (
              <>
                <strong>{donorCount} Trait Donors</strong> gemarkeerd (niet condensen!)
              </>
            ) : (
              <>Geen Rainbow Trait Donors gevonden</>
            )}
          </span>
        </div>
      </div>

      {/* Search + Sort + Location Filter Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="palbox-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek Pal, passive, rol of P.4..."
              className="w-full min-h-11 pl-9 pr-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Zoektekst wissen"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 shrink-0">
            <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            <label htmlFor="vault-sort-select" className="sr-only">
              Sorteer Pals
            </label>
            <select
              id="vault-sort-select"
              data-testid="vault-sort-select"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-9 bg-transparent text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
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
        </div>

        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 pr-6 sm:pr-0">
            {(
              [
                { id: 'all', label: `Alle (${pals.length})` },
                { id: 'donors', label: `Trait Donors (${donorCount})` },
                { id: 'base', label: `Bases (${locationCounts.base})` },
                { id: 'palbox', label: `Palbox (${locationCounts.palbox})` },
                { id: 'party', label: `Party (${locationCounts.party})` },
                { id: 'dps', label: `DPS (${locationCounts.dps})` },
              ] as Array<{ id: LocationFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`vault-filter-${f.id}`}
                onClick={() => setLocFilter(f.id)}
                className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular whitespace-nowrap cursor-pointer transition-colors ${
                  locFilter === f.id
                    ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-1 w-8 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
          />
        </div>
      </div>

      {/* Responsive Card Grid (1 col mobile, 2 col tablet, 3 col desktop) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
        {filtered.slice(0, 120).map((pal) => {
          const sp = resolveSpecies(pal.speciesId);
          const isProtected = protectedPalIds.includes(pal.instanceId);
          const donorTraits = traitDonorMap.get(pal.instanceId);
          const assignedBaseId = assignedPalIds[pal.instanceId];
          const assignedBase = assignedBaseId ? baseById.get(assignedBaseId) : undefined;
          const isDeployedInAssignedBase =
            pal.location.type === 'base' &&
            Boolean(assignedBase?.linkedSaveBaseId && pal.location.baseId === assignedBase.linkedSaveBaseId);
          const safeFodder = safeFodderBySpecies.get(pal.speciesId) ?? 0;
          const speciesEggCount = eggCountBySpeciesLower.get(pal.speciesId.toLowerCase()) ?? 0;
          const avgIv = ivAverage(pal.ivs);

          const topWorkEntries = Object.entries(sp.workSuitabilities)
            .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
            .slice(0, 3);

          return (
            <div
              key={pal.instanceId}
              className="h-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <PalAvatar
                    speciesId={pal.speciesId}
                    size="md"
                    isAlpha={pal.isAlpha}
                    isLucky={pal.isLucky}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                        {sp.name}
                      </span>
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
                      <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                        Lv.{pal.level}
                      </span>
                      <div className="inline-flex items-center gap-0.5">
                        {sp.elements.slice(0, 2).map((el) => (
                          <ElementBadge key={el} element={el} size="xs" />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <CoordPill label={pal.location.label} size="sm" />
                      {assignedBase && (
                        <span
                          className="font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border"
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
                                  color: 'var(--sem-paldium)',
                                }
                          }
                          title={
                            isDeployedInAssignedBase
                              ? `Actief ingezet in ${assignedBase.name}`
                              : `Door Base Command gepland voor ${assignedBase.name} (nog niet verplaatst)`
                          }
                        >
                          {isDeployedInAssignedBase ? 'Actief' : 'Gepland'}: {assignedBase.name}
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
                          <ShieldAlert className="h-3 w-3" /> Niet condensen (Donor)
                        </span>
                      )}
                      {pal.ivs && (
                        <span
                          data-testid={`pal-iv-badge-${pal.instanceId}`}
                          className="inline-flex items-center font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                          style={
                            avgIv >= 85
                              ? {
                                  backgroundColor: 'var(--sem-optimal-soft)',
                                  borderColor: 'var(--sem-optimal-border)',
                                  color: 'var(--sem-optimal)',
                                }
                              : avgIv >= 65
                                ? {
                                    backgroundColor: 'var(--sem-paldium-soft)',
                                    borderColor: 'var(--sem-paldium-border)',
                                    color: 'var(--sem-paldium-text)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface-elevated)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }
                          }
                          title={`IV's — HP: ${pal.ivs.hp} · ATK: ${pal.ivs.attack} · DEF: ${pal.ivs.defense} (gemiddeld ${avgIv})`}
                        >
                          IV {avgIv} · {pal.ivs.hp}/{pal.ivs.attack}/{pal.ivs.defense}
                        </span>
                      )}
                      {speciesEggCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('eggs')}
                          className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer transition-opacity hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--sem-gold-soft)',
                            borderColor: 'var(--sem-gold-border)',
                            color: 'var(--sem-gold)',
                          }}
                          title={`Je hebt ${speciesEggCount} zelf gebroede eieren van ${sp.name} (klik voor Eieren Overzicht)`}
                        >
                          <Egg className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>
                            {speciesEggCount} {speciesEggCount === 1 ? 'ei' : 'eieren'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Protect / Combat Exclusion Toggle */}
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
                      : 'Markeer als Beschermd/Combat om uit te sluiten van bases'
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

              {/* Suitabilities with WorkIcons */}
              <div className="flex flex-wrap gap-1.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                {topWorkEntries.map(([wt, lvl]) => (
                  <span
                    key={wt}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]"
                  >
                    <WorkIcon role={wt as WorkType} size={12} />
                    <span>
                      {WORK_TYPE_LABELS[wt as WorkType] ?? wt} Lv{' '}
                      {(lvl ?? 0) + (pal.condenseRank >= 4 ? 1 : 0) + (pal.appliedBooks[wt as WorkType] ?? 0)}
                    </span>
                  </span>
                ))}
              </div>

              {/* Footer: Passives (left) + Fixed Safe Condense Fodder slot (right) */}
              <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] flex items-end justify-between gap-2">
                <div className="flex flex-wrap gap-1 min-w-0">
                  {pal.passives.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)] italic">0 passives</span>
                  ) : (
                    pal.passives.map((pid, idx) => <TraitPill key={`${pid}-${idx}`} passiveId={pid} compact />)
                  )}
                </div>
                {safeFodder > 0 && (
                  <span
                    className="font-mono-tabular text-[10px] text-[var(--text-muted)] whitespace-nowrap shrink-0"
                    title="Veilige ongebruikte duplicaten voor de Pal Condenser"
                  >
                    {safeFodder} fodder
                  </span>
                )}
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
    </div>
  );
};
