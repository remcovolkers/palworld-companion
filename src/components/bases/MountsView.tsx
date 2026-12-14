import React, { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Gauge, Shield, Waves, Wind } from 'lucide-react';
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
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="mounts-view">
      <MountCategorySection
        title="Vliegende Mounts"
        icon={Wind}
        accentColor="var(--sem-paldium)"
        owned={flyingOwned}
        upgrades={flyingUpgrades}
        onBreed={(speciesId) => openBreedingExplorer(speciesId)}
        testId="mounts-flying-section"
      />
      <MountCategorySection
        title="Zwemmende Mounts"
        icon={Waves}
        accentColor="var(--el-water)"
        owned={swimmingOwned}
        upgrades={swimmingUpgrades}
        onBreed={(speciesId) => openBreedingExplorer(speciesId)}
        testId="mounts-swimming-section"
      />
    </div>
  );
};

interface MountCategorySectionProps {
  title: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  accentColor: string;
  owned: RankedOwnedMount[];
  upgrades: UnownedMountTarget[];
  onBreed: (speciesId: string) => void;
  testId: string;
}

const MountCategorySection: React.FC<MountCategorySectionProps> = ({
  title,
  icon: Icon,
  accentColor,
  owned,
  upgrades,
  onBreed,
  testId,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  const champion = topOwned[0] ?? null;
  const runnersUp = topOwned.slice(1);

  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" style={{ color: accentColor }} aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">{title}</h2>
        </div>
        <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
          {owned.length} in bezit
        </span>
      </div>

      {/* #1 Featured Fastest Owned Mount + Compact #2-#5 Rows */}
      {!champion ? (
        <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-secondary)] text-center">
          Nog geen {title.toLowerCase()} in je huidige save. Bekijk de snellere opties hieronder.
        </div>
      ) : (
        <div className="space-y-2">
          {/* #1 Champion Card */}
          <MountRow
            entry={champion}
            rank={1}
            featured
            expanded={expandedId === champion.pal.instanceId}
            onToggle={() =>
              setExpandedId((cur) =>
                cur === champion.pal.instanceId ? null : champion.pal.instanceId,
              )
            }
          />

          {/* #2-#5 Compact Rows */}
          {runnersUp.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
              {runnersUp.map((entry, idx) => (
                <MountRow
                  key={entry.pal.instanceId}
                  entry={entry}
                  rank={idx + 2}
                  expanded={expandedId === entry.pal.instanceId}
                  onToggle={() =>
                    setExpandedId((cur) =>
                      cur === entry.pal.instanceId ? null : entry.pal.instanceId,
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Faster Unowned Mount Upgrades */}
      {upgrades.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Snellere upgrades</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {upgrades.map((u) => (
              <div
                key={u.species.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 flex items-center justify-between gap-2"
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
                  className="min-h-9 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)] text-[11px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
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

interface MountRowProps {
  entry: RankedOwnedMount;
  rank: number;
  featured?: boolean;
  expanded: boolean;
  onToggle: () => void;
}

const MountRow: React.FC<MountRowProps> = ({
  entry,
  rank,
  featured = false,
  expanded,
  onToggle,
}) => (
  <div
    className={
      featured
        ? 'rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3 space-y-2'
        : 'p-2.5 space-y-2'
    }
  >
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative shrink-0">
          <PalAvatar
            speciesId={entry.species.id}
            size={featured ? 'md' : 'sm'}
            isAlpha={entry.pal.isAlpha}
            isLucky={entry.pal.isLucky}
          />
          <span
            className="absolute -top-1 -left-1 h-4 min-w-4 px-1 rounded-full font-mono-tabular text-[10px] font-bold flex items-center justify-center border"
            style={
              featured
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
            #{rank}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-display font-bold text-sm text-[var(--text-primary)] truncate">
              {entry.species.name}
            </span>
            <CoordPill label={entry.pal.location.label} size="sm" />
          </div>

          {entry.matchedSpeedTraits.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1">
              {entry.matchedSpeedTraits.map((tid) => (
                <TraitPill key={tid} passiveId={tid} compact />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <div
            className="font-mono-tabular text-sm font-bold inline-flex items-center gap-1"
            style={{ color: featured ? 'var(--sem-optimal)' : 'var(--text-primary)' }}
          >
            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
            {entry.effectiveSprint}
          </div>
          <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
            {entry.speedBonusPct > 0 ? `+${entry.speedBonusPct}% speed` : 'basis'}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`Details van ${entry.species.name}`}
          className="min-h-9 min-w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center justify-center cursor-pointer"
        >
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>

    {/* Progressive Disclosure: Cruise, Stamina, Saddle Tech Level, Elements & Note */}
    {expanded && (
      <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <span>Lv.{entry.pal.level}</span>
          <span>·</span>
          <span>Saddle Tech Lv.{entry.meta.tech}</span>
          <span>·</span>
          <span>Cruise {entry.effectiveCruise}</span>
          <span>·</span>
          <span>Stamina {entry.meta.stamina}</span>
          <span className="inline-flex items-center gap-1">
            {entry.species.elements.slice(0, 2).map((el) => (
              <ElementBadge key={el} element={el} size="xs" />
            ))}
          </span>
        </div>
        {entry.meta.note && <span className="font-sans text-[var(--text-muted)]">{entry.meta.note}</span>}
      </div>
    )}
  </div>
);
