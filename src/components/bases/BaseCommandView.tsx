import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Lock,
  MapPin,
  Moon,
  Plus,
  Sliders,
  Unlock,
  UtensilsCrossed,
  Wheat,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { resolveSpecies } from '../../data/registry';
import { getRoleProfileDescription } from '../../data/baseTemplates';
import { formatRoiGain } from '../../utils/formatters';
import { EfficiencyRing } from '../common/EfficiencyRing';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { AddBaseTemplateModal, BaseSettingsModal } from './BaseConfigModal';
import { LiveActionQueue } from './LiveActionQueue';
import type {
  AssignedSlotResult,
  BaseOptimizationResult,
  EasyUpgradeOpportunity,
  GlobalOptimizationResult,
} from '../../types/palworld';

interface BaseCommandViewProps {
  optimization: GlobalOptimizationResult;
  sameSpeciesUpgrades: EasyUpgradeOpportunity[];
}

function computeLiveEfficiencyPct(
  res: BaseOptimizationResult,
  appliedSet: ReadonlySet<string>,
): { pendingCount: number; liveEfficiencyPct: number } {
  const pendingCount = res.swaps.filter((s) => !appliedSet.has(s.id)).length;
  const appliedRatio =
    res.swaps.length > 0 ? (res.swaps.length - pendingCount) / res.swaps.length : 1;
  const liveEfficiencyPct = Math.round(
    res.currentEfficiencyPct +
      (res.projectedEfficiencyPct - res.currentEfficiencyPct) * appliedRatio,
  );
  return { pendingCount, liveEfficiencyPct };
}

export const BaseCommandView: React.FC<BaseCommandViewProps> = ({
  optimization,
  sameSpeciesUpgrades,
}) => {
  const bases = useAppStore((s) => s.bases);
  const selectedBaseId = useAppStore((s) => s.selectedBaseId);
  const setSelectedBaseId = useAppStore((s) => s.setSelectedBaseId);
  const moveBasePriority = useAppStore((s) => s.moveBasePriority);
  const applyBaseModule = useAppStore((s) => s.applyBaseModule);
  const togglePinPal = useAppStore((s) => s.togglePinPal);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);
  const appliedSwapIds = useAppStore((s) => s.appliedSwapIds);
  const mobileQueueOpen = useAppStore((s) => s.mobileQueueOpen);
  const setMobileQueueOpen = useAppStore((s) => s.setMobileQueueOpen);
  const surgery = useAppStore((s) => s.surgery);
  const setSurgeryEnabled = useAppStore((s) => s.setSurgeryEnabled);

  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocusRoleId, setSettingsFocusRoleId] = useState<string | null>(null);

  const appliedSet = useMemo(() => new Set(appliedSwapIds), [appliedSwapIds]);

  const sortedBases = useMemo(
    () => [...bases].sort((a, b) => a.priority - b.priority),
    [bases],
  );

  const activeBaseConfig =
    sortedBases.find((b) => b.id === selectedBaseId) ?? sortedBases[0] ?? null;

  const activeBaseResult =
    optimization.bases.find((b) => b.baseId === activeBaseConfig?.id) ??
    optimization.bases[0] ??
    null;

  const baseUpgrades = useMemo(() => {
    if (!activeBaseResult) return [];
    return sameSpeciesUpgrades.filter((u) => u.baseId === activeBaseResult.baseId);
  }, [sameSpeciesUpgrades, activeBaseResult]);

  // Guard against stale roleFilter if the previously filtered role was removed or cleared
  const effectiveRoleFilter =
    roleFilter === 'all' || Boolean(activeBaseConfig?.roles.some((r) => r.id === roleFilter))
      ? roleFilter
      : 'all';

  // Group slots by roleConfigId so section headers always stay clear & honest
  const groupedSlots = useMemo(() => {
    if (!activeBaseResult || !activeBaseConfig) return [];
    const groups: Array<{
      roleConfigId: string;
      role: AssignedSlotResult['role'];
      label: string;
      profileHint: string;
      slots: AssignedSlotResult[];
    }> = [];

    for (const rc of activeBaseConfig.roles) {
      if (effectiveRoleFilter !== 'all' && rc.id !== effectiveRoleFilter) continue;
      const slots = activeBaseResult.slots.filter((s) => s.roleConfigId === rc.id);
      if (slots.length === 0 && rc.count === 0) continue;
      groups.push({
        roleConfigId: rc.id,
        role: rc.role,
        label: rc.label,
        profileHint: getRoleProfileDescription(rc.role),
        slots,
      });
    }
    return groups;
  }, [activeBaseResult, activeBaseConfig, effectiveRoleFilter]);

  if (!activeBaseConfig || !activeBaseResult) {
    return null;
  }

  const { pendingCount: pendingSwapsCount, liveEfficiencyPct: activeLiveEfficiencyPct } =
    computeLiveEfficiencyPct(activeBaseResult, appliedSet);

  return (
    <div className="space-y-5 pb-36 lg:pb-0" data-testid="base-command-view">
      {/* Top Section Header + Add Template */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Base Priority Index · {sortedBases.length} Actieve Bases · {optimization.totalAssigned}/{optimization.totalCapacity} Slots
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Multi-Base Command
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="open-base-settings"
            onClick={() => {
              setSettingsFocusRoleId(null);
              setSettingsOpen(true);
            }}
            className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sliders className="h-4 w-4 text-[var(--text-secondary)]" />
            <span>Base &amp; Traits</span>
          </button>

          <button
            type="button"
            data-testid="open-add-base-modal"
            onClick={() => setAddModalOpen(true)}
            className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[var(--sem-paldium)]" />
            <span>Base Template</span>
          </button>
        </div>
      </div>

      {/* Adaptive Multi-Base Priority Overview Strip (1->max-w-xl, 2 or 4->2-col 2x2 symmetry, 3 or >=5->3-col) */}
      <div
        data-testid="base-priority-strip"
        className={`grid gap-3 ${
          sortedBases.length === 1
            ? 'grid-cols-1 max-w-xl'
            : sortedBases.length === 2 || sortedBases.length === 4
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {sortedBases.map((baseCfg, index) => {
          const res = optimization.bases.find((b) => b.baseId === baseCfg.id);
          if (!res) return null;
          const isSelected = baseCfg.id === activeBaseConfig.id;
          const isEmptyBase = res.configuredSlotCount === 0;
          const { pendingCount, liveEfficiencyPct } = computeLiveEfficiencyPct(res, appliedSet);
          const ranchSpecies = baseCfg.roles
            .filter(
              (r) =>
                r.requiredSpeciesIds &&
                r.requiredSpeciesIds.length > 0 &&
                r.role === 'ranch_specific',
            )
            .map((r) => resolveSpecies(r.requiredSpeciesIds![0]!).name);

          const avgLvLabel =
            res.avgSuitabilityLevel && res.avgSuitabilityLevel > 0
              ? `Gem. Lv ${res.avgSuitabilityLevel.toFixed(1)}`
              : undefined;

          const ringTooltip = `Roster Fit: ${liveEfficiencyPct}% van optimaal uit jouw eigen Pals${
            res.endgamePotentialPct !== undefined
              ? ` · Endgame plafond: ${res.endgamePotentialPct}%`
              : ''
          }`;

          return (
            <div
              key={baseCfg.id}
              data-testid={`base-card-${baseCfg.id}`}
              onClick={() => {
                setSelectedBaseId(baseCfg.id);
                setRoleFilter('all');
              }}
              className={`rounded-xl border p-4 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                isSelected
                  ? 'border-[var(--sem-accent)] bg-[var(--bg-surface)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                {/* Priority Rank + Status Pill + Touch Reorder */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    #{baseCfg.priority}
                  </span>

                  {isEmptyBase ? (
                    <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      Leeg
                    </span>
                  ) : pendingCount === 0 ? (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--sem-optimal-soft)',
                        color: 'var(--sem-optimal)',
                      }}
                    >
                      Optimal
                    </span>
                  ) : (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--sem-action-soft)',
                        color: 'var(--sem-action)',
                      }}
                    >
                      {pendingCount} swap{pendingCount === 1 ? '' : 's'}
                    </span>
                  )}

                  {baseCfg.breedingPens > 0 && (
                    <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                      {baseCfg.breedingPens} Pens
                    </span>
                  )}

                  {/* Reorder Up/Down (Accessible on Desktop & Mobile Touch!) */}
                  <div
                    className="ml-auto inline-flex items-center gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      data-testid={`priority-up-${baseCfg.id}`}
                      disabled={index === 0}
                      aria-label={`Verhoog prioriteit van ${baseCfg.name}`}
                      onClick={() => moveBasePriority(baseCfg.id, 'up')}
                      className="min-h-9 min-w-9 sm:min-h-7 sm:min-w-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`priority-down-${baseCfg.id}`}
                      disabled={index === sortedBases.length - 1}
                      aria-label={`Verlaag prioriteit van ${baseCfg.name}`}
                      onClick={() => moveBasePriority(baseCfg.id, 'down')}
                      className="min-h-9 min-w-9 sm:min-h-7 sm:min-w-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Base Name */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedBaseId(baseCfg.id);
                    setRoleFilter('all');
                  }}
                  aria-pressed={isSelected}
                  className="block w-full text-left font-display font-semibold text-base text-[var(--text-primary)] truncate cursor-pointer focus:outline-none focus-visible:underline"
                >
                  {baseCfg.name}
                </button>

                {/* Capacity + Projected Roster Fit + Map Coords Hint */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular text-[var(--text-secondary)]">
                  <span>
                    {isEmptyBase
                      ? `0 rollen · ${res.maxSlots - res.reservedBreedingSlots} slots vrij`
                      : `${res.assignedCount}/${res.maxSlots - res.reservedBreedingSlots} workers`}
                  </span>
                  {!isEmptyBase && res.projectedEfficiencyPct > liveEfficiencyPct && (
                    <span style={{ color: 'var(--sem-optimal)' }} className="font-semibold">
                      → {res.projectedEfficiencyPct}%
                    </span>
                  )}
                  {baseCfg.mapCoords && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-muted)]"
                      title="Geschatte Palworld kaartcoördinaten"
                    >
                      <MapPin className="h-3 w-3 shrink-0" />
                      {baseCfg.mapCoords.x}, {baseCfg.mapCoords.y}
                    </span>
                  )}
                </div>

                {ranchSpecies.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {ranchSpecies.map((name) => (
                      <span
                        key={name}
                        className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <EfficiencyRing
                value={liveEfficiencyPct}
                size={56}
                subtitle={isEmptyBase ? undefined : avgLvLabel}
                emptyLabel={isEmptyBase ? '0 rollen' : undefined}
                tooltip={isEmptyBase ? 'Nog geen rollen ingesteld voor deze base' : ringTooltip}
              />
            </div>
          );
        })}
      </div>

      {/* Main Split Workspace: Left Roster (64%) + Right Docked Live Action Queue (36%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Role Filter + Grouped Pal Worker Cards (or Empty-Base Onboarding) */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {activeBaseResult.configuredSlotCount === 0 ? (
            <section
              data-testid="empty-base-state"
              className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 text-center space-y-4"
            >
              <div className="mx-auto h-12 w-12 rounded-xl border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)] flex items-center justify-center">
                <Sliders className="h-6 w-6" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {activeBaseConfig.name} heeft nog geen rollen
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  Bouw deze base precies op zoals jij wilt — zonder verplichte miners. Kies je eigen gewenste traits, voeg een kant-en-klare module zoals <strong>Eigen food productie</strong> toe of klik losse rollen aan.
                </p>
              </div>

              {activeBaseConfig.defaultWorkTraits && activeBaseConfig.defaultWorkTraits.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] mr-1">
                    Base trait-voorkeur:
                  </span>
                  {activeBaseConfig.defaultWorkTraits.map((tid) => (
                    <TraitPill key={tid} passiveId={tid} />
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  data-testid="empty-base-configure-btn"
                  onClick={() => {
                    setSettingsFocusRoleId(null);
                    setSettingsOpen(true);
                  }}
                  className="min-h-11 px-4 rounded-lg font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sem-accent)',
                    color: 'var(--sem-accent-fg)',
                  }}
                >
                  <Sliders className="h-4 w-4" /> Base inrichten
                </button>
                <button
                  type="button"
                  data-testid="empty-base-add-food-btn"
                  onClick={() => applyBaseModule(activeBaseConfig.id, 'self_food')}
                  className="min-h-11 px-3.5 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)] hover:brightness-110 font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UtensilsCrossed className="h-4 w-4" /> + Eigen food productie (4 slots)
                </button>
                <button
                  type="button"
                  data-testid="empty-base-add-ranch-btn"
                  onClick={() => applyBaseModule(activeBaseConfig.id, 'cake_ranch')}
                  className="min-h-11 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-[var(--text-primary)] font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Wheat className="h-4 w-4 text-[var(--sem-gold)]" /> + Cake &amp; Ranch (3 slots)
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* Role Filter Pills: flex-wrap on desktop (no clipped pill!), horizontal scroll + right fade on mobile */}
              <div className="relative">
                <div className="flex items-center gap-1.5 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 md:pb-0 pr-6 md:pr-0">
                  <button
                    type="button"
                    onClick={() => setRoleFilter('all')}
                    className={`min-h-9 px-3 rounded-md text-xs font-mono-tabular font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                      effectiveRoleFilter === 'all'
                        ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Alle rollen ({activeBaseResult.slots.length})
                  </button>
                  {activeBaseConfig.roles.map((rc) => {
                    const isAct = effectiveRoleFilter === rc.id;
                    return (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => setRoleFilter(rc.id)}
                        className={`min-h-9 px-3 rounded-md text-xs font-mono-tabular font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isAct
                            ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)] font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <WorkIcon role={rc.role} size={13} />
                        <span>
                          {rc.label.split(' · ')[0]} ({rc.count})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div
                  aria-hidden="true"
                  className="md:hidden pointer-events-none absolute right-0 top-0 bottom-1 w-8 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
                />
              </div>

              {/* Role Sections */}
              {groupedSlots.map((group) => (
                <section
                  key={group.roleConfigId}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-center shrink-0">
                        <WorkIcon role={group.role} size={17} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                          {group.label}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">{group.profileHint}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSettingsFocusRoleId(group.roleConfigId);
                        setSettingsOpen(true);
                      }}
                      className="min-h-8 px-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs font-mono-tabular text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      Traits &amp; Slots ✎
                    </button>
                  </div>

                  {/* Fluid Mobile-Ready Equal-Height 2-Col Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    {group.slots.map((slot) => {
                      const slotSwapId = slot.recommendedPal
                        ? `${slot.baseId}:${slot.displaySlotNumber}:${slot.currentPal?.instanceId ?? 'empty'}:${slot.recommendedPal.instanceId}`
                        : '';
                      const isSwapApplied = Boolean(slotSwapId && appliedSet.has(slotSwapId));
                      return (
                        <WorkerSlotCard
                          key={`${slot.roleConfigId}-${slot.slotIndex}`}
                          slot={slot}
                          isSwapApplied={isSwapApplied}
                          onTogglePin={(palId) =>
                            togglePinPal(slot.baseId, slot.roleConfigId, slot.slotIndex, palId)
                          }
                          onUpgrade={(palId) => openUpgradeForPal(palId)}
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>

        {/* RIGHT COLUMN (Desktop >=1024px): Sticky Docked Live Action Queue */}
        <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
          <LiveActionQueue
            baseResult={activeBaseResult}
            baseUpgrades={baseUpgrades}
            onOpenBaseSettings={() => {
              setSettingsFocusRoleId(null);
              setSettingsOpen(true);
            }}
          />
        </aside>
      </div>

      {/* MOBILE / TABLET (<1024px): Sticky Floating Bar + Bottom Sheet Action Queue */}
      <div className="lg:hidden fixed bottom-[4.4rem] md:bottom-4 inset-x-3 z-30">
        {activeBaseResult.configuredSlotCount === 0 ? (
          <button
            type="button"
            data-testid="mobile-queue-trigger"
            onClick={() => {
              setSettingsFocusRoleId(null);
              setSettingsOpen(true);
            }}
            className="w-full min-h-12 px-4 rounded-xl border border-[var(--border-strong)] shadow-xl flex items-center justify-between gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-header)',
              color: 'var(--text-on-header)',
            }}
          >
            <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold min-w-0">
              <span className="h-2.5 w-2.5 rounded-full shrink-0 bg-[var(--sem-paldium)]" />
              <span className="truncate">Base nog leeg · 0 rollen</span>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white/12 whitespace-nowrap shrink-0">
              Inrichten
            </span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="mobile-queue-trigger"
            onClick={() => setMobileQueueOpen(true)}
            className="w-full min-h-12 px-4 rounded-xl border border-[var(--border-strong)] shadow-xl flex items-center justify-between gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-header)',
              color: 'var(--text-on-header)',
            }}
          >
            <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    pendingSwapsCount > 0 ? 'var(--sem-action)' : 'var(--sem-optimal)',
                }}
              />
              <span className="truncate">
                {pendingSwapsCount > 0
                  ? `${pendingSwapsCount} Swaps Ready`
                  : 'Base Optimaal'}
              </span>
              <span className="opacity-60">·</span>
              <span className="text-[#57DF8D] whitespace-nowrap">
                {activeLiveEfficiencyPct}% → {activeBaseResult.projectedEfficiencyPct}%
              </span>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white/12 whitespace-nowrap shrink-0">
              Open Queue
            </span>
          </button>
        )}
      </div>

      {/* Mobile Action Queue Bottom-Sheet Dialog (single unified header + flex-1 scroll + pinned CTA footer) */}
      <Dialog.Root open={mobileQueueOpen} onOpenChange={setMobileQueueOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="lg:hidden fixed inset-0 z-50 bg-black/65" />
          <Dialog.Content
            data-testid="mobile-queue-drawer"
            className="lg:hidden fixed inset-x-0 bottom-0 z-50 max-h-[86dvh] flex flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <Dialog.Title className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                  Action Queue — {activeBaseResult.baseName}
                </Dialog.Title>
                <Dialog.Description className="sr-only">
                  Directe Palbox swaps en upgrade-voorstellen voor {activeBaseResult.baseName}
                </Dialog.Description>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSurgeryEnabled(!surgery.enabled)}
                  className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    surgery.enabled
                      ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Surgery {surgery.enabled ? 'ON' : 'OFF'}</span>
                </button>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Sluit Action Queue"
                    className="min-h-9 min-w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Dialog.Close>
              </div>
            </div>
            <LiveActionQueue
              embeddedInDrawer
              baseResult={activeBaseResult}
              baseUpgrades={baseUpgrades}
              onAfterNavigate={() => setMobileQueueOpen(false)}
              onOpenBaseSettings={() => {
                setMobileQueueOpen(false);
                setSettingsFocusRoleId(null);
                requestAnimationFrame(() => setSettingsOpen(true));
              }}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Modals */}
      <AddBaseTemplateModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        onBaseCreated={(_baseId, template) => {
          setRoleFilter('all');
          if (template === 'custom') {
            setSettingsFocusRoleId(null);
            requestAnimationFrame(() => setSettingsOpen(true));
          }
        }}
      />
      <BaseSettingsModal
        key={`${activeBaseConfig.id}-${settingsFocusRoleId ?? 'all'}`}
        base={activeBaseConfig}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initialRoleId={settingsFocusRoleId}
      />
    </div>
  );
};

interface WorkerSlotCardProps {
  slot: AssignedSlotResult;
  isSwapApplied: boolean;
  onTogglePin: (palInstanceId: string) => void;
  onUpgrade: (palInstanceId: string) => void;
}

const WorkerSlotCard: React.FC<WorkerSlotCardProps> = ({
  slot,
  isSwapApplied,
  onTogglePin,
  onUpgrade,
}) => {
  const displayPal = slot.recommendedPal;
  const displayScore = slot.recommendedScore;

  // Explicit Open Slot card (dashed outline)
  if (!displayPal || !displayScore) {
    return (
      <div className="h-full rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5 flex flex-col justify-center min-h-[144px]">
        <div className="font-mono-tabular text-xs font-semibold text-[var(--text-muted)]">
          Slot {slot.displaySlotNumber} · Open
        </div>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Geen vrije geschikte Pal in je collectie voor deze rol. Vang of fok een kandidaat in Easy Upgrade.
        </p>
      </div>
    );
  }

  const sp = resolveSpecies(displayPal.speciesId);
  // Amber accent border ONLY for pending swaps (not for already-deployed workers!)
  const hasPendingSwap = !isSwapApplied && slot.status === 'swap_recommended';
  const hasBooks = Object.values(displayPal.appliedBooks).some((v) => (v ?? 0) > 0);
  const currentHasBooks =
    slot.currentPal &&
    Object.values(slot.currentPal.appliedBooks).some((v) => (v ?? 0) > 0);
  const showBookAlert = hasBooks || (hasPendingSwap && currentHasBooks);

  const swapDeltaDisplay =
    slot.gainLabel ?? (slot.deltaPct > 0 ? formatRoiGain(slot.deltaPct) : 'Vult slot');

  return (
    <div
      data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
      className={`h-full rounded-lg border p-3.5 flex flex-col gap-2.5 ${
        hasPendingSwap ? 'border-l-[3px]' : ''
      }`}
      style={{
        backgroundColor: hasPendingSwap ? 'var(--bg-worker-swap)' : 'var(--bg-worker-card)',
        borderColor: isSwapApplied
          ? 'var(--sem-optimal-border)'
          : hasPendingSwap
            ? 'var(--sem-action-border)'
            : 'var(--border-subtle)',
        ...(hasPendingSwap ? { borderLeftColor: 'var(--sem-action)' } : {}),
      }}
    >
      {/* Layer 1: Pal Avatar + Name + Elements + Condense + Pin/Lock */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <PalAvatar
            speciesId={displayPal.speciesId}
            size="md"
            isAlpha={displayPal.isAlpha}
            isLucky={displayPal.isLucky}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                {sp.name}
              </span>
              {displayPal.nickname && (
                <span className="text-xs text-[var(--text-muted)] truncate">
                  &ldquo;{displayPal.nickname}&rdquo;
                </span>
              )}
              {displayPal.condenseRank > 0 && (
                <span
                  className="font-mono-tabular text-xs font-bold"
                  style={{ color: 'var(--sem-gold)' }}
                  title={`Condense Rank ${displayPal.condenseRank} sterren`}
                >
                  ★{displayPal.condenseRank}
                </span>
              )}
              <span className="text-xs text-[var(--text-muted)]">
                {displayPal.gender === 'Male' ? '♂' : displayPal.gender === 'Female' ? '♀' : ''}
              </span>
              <div className="inline-flex items-center gap-0.5">
                {sp.elements.slice(0, 2).map((el) => (
                  <ElementBadge key={el} element={el} size="xs" />
                ))}
              </div>
              {showBookAlert && (
                <span
                  title="Bevat Applied Work Suitability Books — opletten bij vervangen!"
                  className="inline-flex items-center gap-0.5 font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                  style={{
                    backgroundColor: 'var(--sem-action-soft)',
                    borderColor: 'var(--sem-action-border)',
                    color: 'var(--sem-action)',
                  }}
                >
                  <AlertTriangle className="h-3 w-3" /> Book
                </span>
              )}
            </div>

            {/* Swap notice if recommended differs from current base Pal */}
            {hasPendingSwap && (
              <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] font-mono-tabular">
                <span style={{ color: 'var(--sem-action)' }}>
                  {slot.currentPal
                    ? `Vervang ${resolveSpecies(slot.currentPal.speciesId).name}`
                    : 'Vul leeg slot'}
                </span>
                <CoordPill label={displayPal.location.label} size="sm" />
                <span style={{ color: 'var(--sem-optimal)' }} className="font-semibold whitespace-nowrap">
                  {swapDeltaDisplay}
                </span>
              </div>
            )}
            {slot.status === 'swap_recommended' && isSwapApplied && (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono-tabular">
                <span
                  className="px-1.5 py-0.5 rounded font-semibold"
                  style={{
                    backgroundColor: 'var(--sem-optimal-soft)',
                    color: 'var(--sem-optimal)',
                  }}
                >
                  Swap uitgevoerd ✓
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Pin/Lock toggle button */}
        <button
          type="button"
          data-testid={`pin-pal-${displayPal.instanceId}`}
          aria-pressed={slot.isPinned}
          onClick={() => onTogglePin(displayPal.instanceId)}
          aria-label={slot.isPinned ? 'Ontgrendel Pal op dit slot' : 'Zet Pal vast op dit slot'}
          title={slot.isPinned ? 'Gepind op dit slot' : 'Pin op dit slot'}
          className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer ${
            slot.isPinned
              ? 'border-[var(--sem-accent)] bg-[var(--sem-action-soft)] text-[var(--sem-accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          {slot.isPinned ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Layer 2: Unambiguous Suitability Badge with WorkIcon + Pal Lv + 24/7 Active */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-xs font-mono-tabular">
        <div className="flex items-center gap-1.5 flex-wrap">
          {displayScore.badges[0] && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
              <WorkIcon role={slot.role} size={13} />
              <span>{displayScore.badges[0]}</span>
            </span>
          )}
          <span className="text-[var(--text-muted)]">Pal Lv.{displayPal.level}</span>
        </div>

        {displayScore.is247 && (
          <span
            className="inline-flex items-center gap-1 font-semibold text-[11px]"
            style={{ color: 'var(--sem-optimal)' }}
          >
            <Moon className="h-3 w-3" />
            {displayScore.isDarkFree247 ? 'Dark 24/7' : '24/7'}
          </span>
        )}
      </div>

      {/* Layer 3: Non-redundant output metric breakdown */}
      <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">
        {displayScore.metricDetail ?? displayScore.whySummary}
      </div>

      {/* Layer 4 (Footer pinned cleanly to bottom for uniform 2-col row heights) */}
      <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] space-y-2">
        <div className="flex flex-wrap gap-1 min-w-0">
          {displayPal.passives.length === 0 ? (
            <span className="text-[11px] text-[var(--text-muted)] italic">Geen passives</span>
          ) : (
            displayPal.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
          )}
        </div>

        {displayScore.missingTraits.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              data-testid={`upgrade-btn-${displayPal.instanceId}`}
              onClick={() => onUpgrade((slot.currentPal ?? displayPal).instanceId)}
              className="min-h-8 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: 'var(--sem-action-soft)',
                color: 'var(--sem-action)',
                border: '1px solid var(--sem-action-border)',
              }}
            >
              <span>Easy Upgrade</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
