import React, { useMemo } from 'react';
import { ArrowUpRight, Gauge, Shield, Waves, Wind, Zap } from 'lucide-react';
import {
  FLYING_MOUNTS,
  SWIMMING_MOUNTS,
  getTopMountUpgrades,
  rankOwnedMounts,
  type RankedOwnedMount,
  type UnownedMountTarget,
} from '../../data/mounts';
import { useAppStore } from '../../store/useAppStore';
import { PalAvatar } from '../common/PalAvatar';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { ElementBadge } from '../common/PalworldIcons';
import type { ParsedPal } from '../../types/palworld';

interface MountsViewProps {
  ownedPals: ParsedPal[];
}

export const MountsView: React.FC<MountsViewProps> = ({ ownedPals }) => {
  const openBreedingExplorer = useAppStore((s) => s.openBreedingExplorer);

  const flyingOwned = useMemo(
    () => rankOwnedMounts(ownedPals, FLYING_MOUNTS),
    [ownedPals],
  );
  const swimmingOwned = useMemo(
    () => rankOwnedMounts(ownedPals, SWIMMING_MOUNTS),
    [ownedPals],
  );

  const flyingUpgrades = useMemo(
    () => getTopMountUpgrades(ownedPals, FLYING_MOUNTS, 4),
    [ownedPals],
  );
  const swimmingUpgrades = useMemo(
    () => getTopMountUpgrades(ownedPals, SWIMMING_MOUNTS, 4),
    [ownedPals],
  );

  return (
    <div className="space-y-5" data-testid="mounts-view">
      {/* Header */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          Palworld v1.0.5 Snelheidstabel · Saddle Tech Levels · Speed-Passives
        </div>
        <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight mt-0.5">
          Snelste Mounts uit jouw Save
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
          Vergelijkt je snelste <strong className="text-[var(--text-primary)]">Vliegende</strong> en{' '}
          <strong className="text-[var(--text-primary)]">Zwemmende</strong> mounts inclusief eventuele snelheidspassives (Swift +30%, Runner +20%, Legend +15%, Nimble +10%), stamina en het benodigde Saddle Tech-level.
        </p>
      </section>

      {/* Two-Column Mount Category Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <MountCategorySection
          title="Vliegende Mounts"
          subtitle="Snelste verkenning & Oil Rig / Feybreak reizen"
          icon={Wind}
          accentColor="var(--sem-paldium)"
          owned={flyingOwned}
          upgrades={flyingUpgrades}
          onBreed={(speciesId) => openBreedingExplorer(speciesId)}
          testId="mounts-flying-section"
        />
        <MountCategorySection
          title="Zwemmende Mounts"
          subtitle="Oceaan-oversteek & v1.0.5 zee-eilanden"
          icon={Waves}
          accentColor="var(--el-water)"
          owned={swimmingOwned}
          upgrades={swimmingUpgrades}
          onBreed={(speciesId) => openBreedingExplorer(speciesId)}
          testId="mounts-swimming-section"
        />
      </div>
    </div>
  );
};

interface MountCategorySectionProps {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  owned: RankedOwnedMount[];
  upgrades: UnownedMountTarget[];
  onBreed: (speciesId: string) => void;
  testId: string;
}

const MountCategorySection: React.FC<MountCategorySectionProps> = ({
  title,
  subtitle,
  icon: Icon,
  accentColor,
  owned,
  upgrades,
  onBreed,
  testId,
}) => {
  // Deduplicate top species while showing best instance per species (up to 5)
  const topOwned = useMemo(() => {
    const seen = new Set<string>();
    const out: RankedOwnedMount[] = [];
    for (const item of owned) {
      if (seen.has(item.species.id)) continue;
      seen.add(item.species.id);
      out.push(item);
      if (out.length >= 5) break;
    }
    return out;
  }, [owned]);

  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4"
    >
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <div
            className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--sem-paldium-soft)',
              borderColor: 'var(--sem-paldium-border)',
              color: accentColor,
            }}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{title}</h3>
            <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
          </div>
        </div>
        <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
          {owned.length} in bezit
        </span>
      </div>

      {/* Owned Mounts Ranking */}
      {topOwned.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-secondary)] text-center">
          Nog geen {title.toLowerCase()} gevonden in je huidige save. Bekijk de upgrades hieronder om er direct één te fokken!
        </div>
      ) : (
        <div className="space-y-2.5">
          {topOwned.map((entry, idx) => (
            <div
              key={entry.pal.instanceId}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="relative">
                    <PalAvatar
                      speciesId={entry.species.id}
                      size="md"
                      isAlpha={entry.pal.isAlpha}
                      isLucky={entry.pal.isLucky}
                    />
                    <span
                      className="absolute -top-1.5 -left-1.5 h-5 min-w-5 px-1 rounded-full font-mono-tabular text-[10px] font-bold flex items-center justify-center border"
                      style={
                        idx === 0
                          ? {
                              backgroundColor: 'var(--sem-gold)',
                              borderColor: 'var(--sem-gold-border)',
                              color: 'var(--sem-gold-fg)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-display font-bold text-sm text-[var(--text-primary)]">
                        {entry.species.name}
                      </span>
                      <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
                        Lv.{entry.pal.level}
                      </span>
                      {entry.species.elements.slice(0, 2).map((el) => (
                        <ElementBadge key={el} element={el} size="xs" />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                      <CoordPill label={entry.pal.location.label} size="sm" />
                      <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] whitespace-nowrap">
                        Tech Lv.{entry.meta.tech}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Speed Telemetry */}
                <div className="text-right shrink-0">
                  <div
                    className="font-mono-tabular text-sm font-bold inline-flex items-center gap-1"
                    style={{ color: idx === 0 ? 'var(--sem-optimal)' : 'var(--text-primary)' }}
                  >
                    <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                    {entry.effectiveSprint}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                    sprint {entry.speedBonusPct > 0 ? `(+${entry.speedBonusPct}%)` : '(basis)'}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                    cruise {entry.effectiveCruise} · stam {entry.meta.stamina}
                  </div>
                </div>
              </div>

              {(entry.matchedSpeedTraits.length > 0 || entry.meta.note) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
                  <div className="flex flex-wrap gap-1">
                    {entry.matchedSpeedTraits.map((tid) => (
                      <TraitPill key={tid} passiveId={tid} compact />
                    ))}
                    {entry.matchedSpeedTraits.length === 0 && (
                      <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                        <Zap className="h-3 w-3" aria-hidden="true" /> Tip: fok met Swift/Runner (+50% snelheid)
                      </span>
                    )}
                  </div>
                  {entry.meta.note && (
                    <span className="text-[11px] text-[var(--text-secondary)]">{entry.meta.note}</span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Faster Unowned Mount Upgrades */}
      {upgrades.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Snellere upgrades om te vangen of fokken</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {upgrades.map((u) => (
              <div
                key={u.species.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PalAvatar speciesId={u.species.id} size="sm" />
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-xs text-[var(--text-primary)] truncate">
                      {u.species.name}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                      Sprint {u.meta.sprint} · Tech Lv.{u.meta.tech}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onBreed(u.species.id)}
                  className="min-h-9 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sem-paldium-soft)',
                    borderColor: 'var(--sem-paldium-border)',
                    color: 'var(--sem-paldium-text)',
                  }}
                >
                  <span>Recept</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
