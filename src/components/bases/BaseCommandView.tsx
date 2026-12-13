import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Coins,
  Compass,
  Lock,
  MapPin,
  Moon,
  Plus,
  Sliders,
  Sun,
  Unlock,
  Users,
  UtensilsCrossed,
  Wheat,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore, type BaseSubTab } from '../../store/useAppStore';
import { resolveSpecies, WORK_TYPE_LABELS, WORK_TYPE_SHORT_LABELS } from '../../data/registry';
import { getRoleProfileDescription } from '../../data/baseTemplates';
import { evaluateRanchOverview } from '../../data/ranchCatalog';
import { formatRoiGain } from '../../utils/formatters';
import { EfficiencyRing } from '../common/EfficiencyRing';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { AddBaseTemplateModal, BaseSettingsModal } from './BaseConfigModal';
import { LiveActionQueue } from './LiveActionQueue';
import { RanchIncomeView } from './RanchIncomeView';
import { MountsView } from './MountsView';
import type {
  AssignedSlotResult,
  BaseOptimizationResult,
  BaseRoleType,
  EasyUpgradeOpportunity,
  FreeBaseWorker,
  GlobalOptimizationResult,
  ParsedPal,
  RanchOverview,
  WorkType,
} from '../../types/palworld';

interface BaseCommandViewProps {
  optimization: GlobalOptimizationResult;
  sameSpeciesUpgrades: EasyUpgradeOpportunity[];
  ownedPals?: ParsedPal[];
  ranchOverview?: RanchOverview;
  onRefreshFolder?: () => void;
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
  ownedPals = [],
  ranchOverview,
  onRefreshFolder,
}) => {
  const bases = useAppStore((s) => s.bases);
  const baseSubTab = useAppStore((s) => s.baseSubTab);
  const setBaseSubTab = useAppStore((s) => s.setBaseSubTab);
  const selectedBaseId = useAppStore((s) => s.selectedBaseId);
  const setSelectedBaseId = useAppStore((s) => s.setSelectedBaseId);
  const moveBasePriority = useAppStore((s) => s.moveBasePriority);
  const applyBaseModule = useAppStore((s) => s.applyBaseModule);
  const togglePinPal = useAppStore((s) => s.togglePinPal);
  const toggleProtectedPal = useAppStore((s) => s.toggleProtectedPal);
  const toggleFreeWorkerRequirement = useAppStore((s) => s.toggleFreeWorkerRequirement);
  const clearFreeWorkerRequirements = useAppStore((s) => s.clearFreeWorkerRequirements);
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
  const hasFreeWorkers = (activeBaseResult?.freeActiveWorkers.length ?? 0) > 0;
  const effectiveRoleFilter =
    roleFilter === 'all' ||
    (roleFilter === '__free__' && hasFreeWorkers) ||
    Boolean(activeBaseConfig?.roles.some((r) => r.id === roleFilter))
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

  const ranchBadgeCounts = useMemo(() => {
    const ev = evaluateRanchOverview(ownedPals, ranchOverview);
    return {
      essentialActive: ev.counts.essentialActive,
      essentialTotal: ev.counts.essentialTotal,
    };
  }, [ownedPals, ranchOverview]);

  if (!activeBaseConfig || !activeBaseResult) {
    return null;
  }

  const { pendingCount: pendingSwapsCount, liveEfficiencyPct: activeLiveEfficiencyPct } =
    computeLiveEfficiencyPct(activeBaseResult, appliedSet);

  const isActiveFreeOnlyBase =
    activeBaseResult.configuredSlotCount === 0 && activeBaseResult.freeActiveWorkers.length > 0;
  const isActiveTrulyEmptyBase =
    activeBaseResult.configuredSlotCount === 0 && activeBaseResult.freeActiveWorkers.length === 0;

  const totalDisplayedWorkers = optimization.bases.reduce(
    (sum, b) => sum + b.assignedCount + b.freeActiveWorkers.length,
    0,
  );
  const totalAvailableSlots = optimization.bases.reduce(
    (sum, b) => sum + Math.max(0, b.maxSlots - b.reservedBreedingSlots),
    0,
  );

  return (
    <div
      className={`space-y-5 ${baseSubTab === 'bases' ? 'pb-36 lg:pb-0' : ''}`}
      data-testid="base-command-view"
    >
      {/* Top Section Header + Add Template */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Base Priority Index · {sortedBases.length} Actieve Bases · {totalDisplayedWorkers}/{totalAvailableSlots} Slots
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Multi-Base Command
          </h1>
        </div>

        {baseSubTab === 'bases' && (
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
        )}
      </div>

      {/* Base Command Sub-Tab Switcher: Bases | Ranch & Inkomen | Mounts */}
      <div
        role="tablist"
        aria-label="Base Command onderdelen"
        data-testid="base-subtabs"
        className="grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 w-full sm:w-auto"
      >
        {(
          [
            { id: 'bases', label: 'Bases & Werkers', shortLabel: 'Bases', icon: Compass },
            {
              id: 'ranch',
              label: 'Ranch & Inkomen',
              shortLabel: 'Ranch',
              icon: Coins,
              pill: `${ranchBadgeCounts.essentialActive}/${ranchBadgeCounts.essentialTotal}`,
            },
            { id: 'mounts', label: 'Mounts', shortLabel: 'Mounts', icon: Wind },
          ] as Array<{
            id: BaseSubTab;
            label: string;
            shortLabel: string;
            icon: React.ComponentType<{ className?: string }>;
            pill?: string;
          }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = baseSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`base-subtab-${tab.id}`}
              onClick={() => setBaseSubTab(tab.id)}
              className={`min-h-11 px-2 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.pill && (
                <span
                  className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none"
                  style={
                    active
                      ? { backgroundColor: 'rgba(0,0,0,0.2)', color: 'inherit' }
                      : {
                          backgroundColor: 'var(--sem-gold-soft)',
                          color: 'var(--sem-gold)',
                        }
                  }
                >
                  {tab.pill}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {baseSubTab === 'ranch' ? (
        <RanchIncomeView
          ownedPals={ownedPals}
          ranchOverview={ranchOverview}
          onRefreshFolder={onRefreshFolder}
        />
      ) : baseSubTab === 'mounts' ? (
        <MountsView ownedPals={ownedPals} />
      ) : (
        <>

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
          const freeCount = res.freeActiveWorkers.length;
          const isFreeManageBase = res.configuredSlotCount === 0 && freeCount > 0;
          const isEmptyBase = res.configuredSlotCount === 0 && freeCount === 0;
          const availableSlots = Math.max(0, res.maxSlots - res.reservedBreedingSlots);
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

          const ringTooltip = isFreeManageBase
            ? `Vrij beheer: ${freeCount} van ${availableSlots} slots actief zonder vast rol-quota`
            : `Roster Fit: ${liveEfficiencyPct}% van optimaal uit jouw eigen Pals${
                freeCount > 0 ? ` · +${freeCount} vrij actief` : ''
              }${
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
                  ) : isFreeManageBase && pendingCount > 0 ? (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: 'var(--sem-action-soft)',
                        color: 'var(--sem-action)',
                      }}
                    >
                      Vrij · {pendingCount} swap{pendingCount === 1 ? '' : 's'}
                    </span>
                  ) : isFreeManageBase ? (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: 'var(--sem-paldium-soft)',
                        borderColor: 'var(--sem-paldium-border)',
                        color: 'var(--sem-paldium-text)',
                      }}
                    >
                      Vrij · {freeCount} actief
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
                      ? `0 rollen · ${availableSlots} slots vrij`
                      : isFreeManageBase
                        ? `${freeCount}/${availableSlots} actief · vrij beheer`
                        : freeCount > 0
                          ? `${res.assignedCount} vast + ${freeCount} vrij / ${availableSlots}`
                          : `${res.assignedCount}/${availableSlots} workers`}
                  </span>
                  {!isEmptyBase && !isFreeManageBase && res.projectedEfficiencyPct > liveEfficiencyPct && (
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
                value={
                  isFreeManageBase
                    ? Math.round((freeCount / Math.max(1, availableSlots)) * 100)
                    : liveEfficiencyPct
                }
                size={56}
                tone={isFreeManageBase ? 'paldium' : 'auto'}
                centerLabel={isFreeManageBase ? `${freeCount}/${availableSlots}` : undefined}
                subtitle={isEmptyBase ? undefined : isFreeManageBase ? 'Vrij beheer' : avgLvLabel}
                emptyLabel={isEmptyBase ? '0 rollen' : undefined}
                tooltip={isEmptyBase ? 'Nog geen rollen ingesteld voor deze base' : ringTooltip}
              />
            </div>
          );
        })}
      </div>

      {/* Main Split Workspace: Left Roster (64%) + Right Docked Live Action Queue (36%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Role Filter + Grouped Pal Worker Cards / Free Active Workers / Empty Onboarding */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {isActiveTrulyEmptyBase ? (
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
                  className="min-h-11 px-3.5 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] hover:brightness-110 font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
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
          ) : isActiveFreeOnlyBase ? (
            <>
              {/* Slim Single-Row Optional Action Strip for Vrij Beheer (keeps active Pals right in view!) */}
              <div
                data-testid="free-manage-banner"
                className="rounded-xl border border-[var(--sem-paldium-border)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-display font-semibold text-sm text-[var(--text-primary)] whitespace-nowrap">
                      Vrij beheer
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      {activeBaseResult.freeActiveWorkers.length} Pals zonder vast rol-quota
                    </span>
                  </div>
                  {activeBaseConfig.defaultWorkTraits && activeBaseConfig.defaultWorkTraits.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] mr-0.5">
                        Base-traits:
                      </span>
                      {activeBaseConfig.defaultWorkTraits.map((tid) => (
                        <TraitPill key={tid} passiveId={tid} compact />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full xl:shrink-0">
                  <button
                    type="button"
                    data-testid="free-banner-add-food-btn"
                    onClick={() => applyBaseModule(activeBaseConfig.id, 'self_food')}
                    className="min-h-9 px-2.5 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] hover:brightness-110 font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" /> + Eigen food productie
                  </button>
                  <button
                    type="button"
                    data-testid="free-banner-add-ranch-btn"
                    onClick={() => applyBaseModule(activeBaseConfig.id, 'cake_ranch')}
                    className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-medium text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Wheat className="h-3.5 w-3.5 text-[var(--sem-gold)] shrink-0" /> + Cake &amp; Ranch
                  </button>
                  <button
                    type="button"
                    data-testid="free-banner-configure-btn"
                    onClick={() => {
                      setSettingsFocusRoleId(null);
                      setSettingsOpen(true);
                    }}
                    className="min-h-9 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-[var(--text-primary)] font-medium text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Sliders className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" /> Base &amp; Traits
                  </button>
                </div>
              </div>

              {/* Active Pals Without Fixed Quota */}
              <section
                data-testid="free-workers-section"
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)] flex items-center justify-center shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                        Actieve Pals op deze base ({activeBaseResult.freeActiveWorkers.length})
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Klik werkskills aan als vereiste voor gerichte swaps &amp; upgrades · klik op{' '}
                        <Lock
                          className="inline h-3 w-3 align-text-bottom mx-0.5 text-[var(--text-primary)]"
                          aria-hidden="true"
                        />{' '}
                        om te behouden
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                  {activeBaseResult.freeActiveWorkers.map((fw) => (
                    <FreeWorkerCard
                      key={fw.pal.instanceId}
                      worker={fw}
                      isSwapApplied={Boolean(fw.swapId && appliedSet.has(fw.swapId))}
                      onToggleRequirement={(palId, wt) =>
                        toggleFreeWorkerRequirement(activeBaseConfig.id, palId, wt)
                      }
                      onClearRequirements={(palId) =>
                        clearFreeWorkerRequirements(activeBaseConfig.id, palId)
                      }
                      onToggleProtect={(palId) => toggleProtectedPal(palId)}
                      onUpgrade={(palId) => openUpgradeForPal(palId)}
                      onNavigateToBase={(baseId) => {
                        setSelectedBaseId(baseId);
                        setRoleFilter('all');
                      }}
                    />
                  ))}
                </div>
              </section>
            </>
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
                    Alle rollen ({activeBaseResult.slots.length + activeBaseResult.freeActiveWorkers.length})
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
                  {activeBaseResult.freeActiveWorkers.length > 0 && (
                    <button
                      type="button"
                      data-testid="role-filter-free"
                      onClick={() => setRoleFilter('__free__')}
                      className={`min-h-9 px-3 rounded-md text-xs font-mono-tabular font-medium whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        effectiveRoleFilter === '__free__'
                          ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Vrij actief ({activeBaseResult.freeActiveWorkers.length})</span>
                    </button>
                  )}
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
                      const isSwapApplied = Boolean(slot.swapId && appliedSet.has(slot.swapId));
                      return (
                        <WorkerSlotCard
                          key={`${slot.roleConfigId}-${slot.slotIndex}`}
                          slot={slot}
                          isLinkedBase={Boolean(activeBaseConfig.linkedSaveBaseId)}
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

              {/* Remaining Free Active Workers on Partial-Quota Bases */}
              {activeBaseResult.freeActiveWorkers.length > 0 &&
                (effectiveRoleFilter === 'all' || effectiveRoleFilter === '__free__') && (
                  <section
                    data-testid="free-workers-section"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium)] flex items-center justify-center shrink-0">
                          <Users className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                            Overige actieve Pals · Zonder vast quota ({activeBaseResult.freeActiveWorkers.length})
                          </h2>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Klik werkskills aan als vereiste voor gerichte swaps &amp; upgrades · klik op{' '}
                            <Lock
                              className="inline h-3 w-3 align-text-bottom mx-0.5 text-[var(--text-primary)]"
                              aria-hidden="true"
                            />{' '}
                            om te behouden
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                      {activeBaseResult.freeActiveWorkers.map((fw) => (
                        <FreeWorkerCard
                          key={fw.pal.instanceId}
                          worker={fw}
                          isSwapApplied={Boolean(fw.swapId && appliedSet.has(fw.swapId))}
                          onToggleRequirement={(palId, wt) =>
                            toggleFreeWorkerRequirement(activeBaseConfig.id, palId, wt)
                          }
                          onClearRequirements={(palId) =>
                            clearFreeWorkerRequirements(activeBaseConfig.id, palId)
                          }
                          onToggleProtect={(palId) => toggleProtectedPal(palId)}
                          onUpgrade={(palId) => openUpgradeForPal(palId)}
                          onNavigateToBase={(baseId) => {
                            setSelectedBaseId(baseId);
                            setRoleFilter('all');
                          }}
                        />
                      ))}
                    </div>
                  </section>
                )}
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
        {isActiveTrulyEmptyBase ? (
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
        ) : isActiveFreeOnlyBase ? (
          <button
            type="button"
            data-testid="mobile-queue-trigger"
            onClick={() => setMobileQueueOpen(true)}
            className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-strong)] shadow-xl flex items-center justify-between gap-2 cursor-pointer"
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
                    pendingSwapsCount > 0 ? 'var(--sem-action)' : 'var(--sem-paldium)',
                }}
              />
              <span data-testid="mobile-free-bar-label" className="truncate">
                {pendingSwapsCount > 0
                  ? `Vrij · ${pendingSwapsCount} Swap${pendingSwapsCount === 1 ? '' : 's'} Ready`
                  : `Vrij · ${activeBaseResult.freeActiveWorkers.length} actief${
                      baseUpgrades.length > 0 ? ` · ${baseUpgrades.length} Upgrades` : ''
                    }`}
              </span>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded bg-white/12 whitespace-nowrap shrink-0">
              Queue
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
        </>
      )}
    </div>
  );
};

function getRoleShortName(role: BaseRoleType): string {
  if (role === 'ranch_specific' || role === 'farming') return 'Ranch';
  if (role === 'breeding_pen') return 'Breeding';
  if (role === 'aura_support') return 'Aura';
  return WORK_TYPE_LABELS[role as WorkType] ?? role;
}

/**
 * Removes trailing daytime-only text from `metricDetail` because WorkerSlotCard
 * already renders an explicit right-aligned `☀ Overdag` / `🌙 24/7` indicator.
 */
function formatCardMetricLine(metric: string): string {
  const cleaned = metric
    .replace(/\s*·\s*(?:Alleen overdag|Slaapt\s+['’]?s\s+nachts|Overdag)$/i, '')
    .trim();
  return cleaned || metric;
}

interface WorkerSlotCardProps {
  slot: AssignedSlotResult;
  isLinkedBase: boolean;
  isSwapApplied: boolean;
  onTogglePin: (palInstanceId: string) => void;
  onUpgrade: (palInstanceId: string) => void;
}

const WorkerSlotCard: React.FC<WorkerSlotCardProps> = ({
  slot,
  isLinkedBase,
  isSwapApplied,
  onTogglePin,
  onUpgrade,
}) => {
  const isPendingSwap = !isSwapApplied && slot.status === 'swap_recommended';
  const isPendingReplace =
    isLinkedBase &&
    isPendingSwap &&
    slot.swapActionType === 'replace' &&
    Boolean(slot.currentPal && slot.currentScore && slot.recommendedPal);
  const isPendingDeployEmpty =
    isLinkedBase &&
    isPendingSwap &&
    slot.swapActionType === 'deploy_empty' &&
    !slot.currentPal &&
    Boolean(slot.recommendedPal);

  const swapDeltaDisplay =
    slot.gainLabel ?? (slot.deltaPct > 0 ? formatRoiGain(slot.deltaPct) : 'Vult slot');

  // State 6A: Truly empty open slot (no current Pal and no recommended Pal)
  if (!slot.recommendedPal && !slot.currentPal) {
    return (
      <div
        data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
        className="h-full rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5 flex flex-col justify-center min-h-[144px]"
      >
        <div className="font-mono-tabular text-xs font-semibold text-[var(--text-muted)]">
          Slot {slot.displaySlotNumber} · Open
        </div>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Geen vrije geschikte Pal in je collectie voor deze rol. Vang of fok een kandidaat in Easy Upgrade.
        </p>
      </div>
    );
  }

  // State 3: Save-linked base slot that is currently EMPTY in-game, with a Pal ready to deploy
  if (isPendingDeployEmpty && slot.recommendedPal) {
    const recPal = slot.recommendedPal;
    const recSp = resolveSpecies(recPal.speciesId);

    return (
      <div
        data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
        className="h-full rounded-lg border border-dashed border-l-[3px] p-3.5 flex flex-col gap-3"
        style={{
          backgroundColor: 'var(--bg-worker-swap)',
          borderColor: 'var(--sem-action-border)',
          borderLeftColor: 'var(--sem-action)',
        }}
      >
        <div className="space-y-0.5">
          <div className="font-mono-tabular text-xs font-semibold text-[var(--text-primary)]">
            Leeg base-slot · Slot {slot.displaySlotNumber}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Nog geen actieve worker op dit slot in je save.
          </p>
        </div>

        {/* Compact "Plaats" Inset Panel */}
        <div
          data-testid="swap-deploy-panel"
          className="mt-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--sem-action)' }}
            >
              Plaats
            </span>
            <span
              className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                color: 'var(--sem-optimal)',
              }}
            >
              {swapDeltaDisplay}
            </span>
          </div>

          <div className="flex items-center justify-between gap-x-2 gap-y-1.5 flex-wrap min-w-0">
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <PalAvatar
                speciesId={recPal.speciesId}
                size="xs"
                isAlpha={recPal.isAlpha}
                isLucky={recPal.isLucky}
              />
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="font-display font-semibold text-xs text-[var(--text-primary)] truncate">
                  {recSp.name}
                </span>
                {recPal.condenseRank > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold shrink-0" style={{ color: 'var(--sem-gold)' }}>
                    ★{recPal.condenseRank}
                  </span>
                )}
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                  Lv.{recPal.level}
                </span>
              </div>
            </div>
            {recPal.location.label && (
              <div className="min-w-0 max-w-full">
                <CoordPill label={recPal.location.label} size="sm" />
              </div>
            )}
          </div>

          {slot.swapReasonLine && (
            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] leading-snug">
              {slot.swapReasonLine}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active-First Primary Pal Selection:
  // - Save-linked replace swap (not yet applied): show currently active worker (`currentPal`) on top
  // - Swap applied: flip cleanly to the new active worker (`recommendedPal`)
  // - Save-linked kept / pinned / State 6B (`currentPal` present, no pending swap): show `currentPal`
  // - Unlinked custom/template base: show `recommendedPal`
  const primaryPal = isPendingReplace
    ? slot.currentPal!
    : slot.status === 'swap_recommended' && isSwapApplied && slot.recommendedPal
      ? slot.recommendedPal
      : isLinkedBase && slot.currentPal && slot.currentScore
        ? slot.currentPal
        : slot.recommendedPal!;

  const primaryScore = isPendingReplace
    ? slot.currentScore!
    : slot.status === 'swap_recommended' && isSwapApplied && slot.recommendedScore
      ? slot.recommendedScore
      : isLinkedBase && slot.currentPal && slot.currentScore
        ? slot.currentScore
        : slot.recommendedScore!;

  const sp = resolveSpecies(primaryPal.speciesId);
  const primaryHasBooks = Object.values(primaryPal.appliedBooks).some((v) => (v ?? 0) > 0);
  const replacementPal = isPendingReplace ? slot.recommendedPal : null;
  const replacementSp = replacementPal ? resolveSpecies(replacementPal.speciesId) : null;
  const roleShortName = getRoleShortName(slot.role);
  const isPrimaryPinned = slot.isPinned && slot.recommendedPal?.instanceId === primaryPal.instanceId;
  const primarySlotTag =
    primaryPal.location.type === 'base' && primaryPal.location.slot
      ? `S.${String(primaryPal.location.slot).padStart(2, '0')}`
      : null;

  return (
    <div
      data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
      className={`h-full rounded-lg border p-3.5 flex flex-col gap-2.5 ${
        isPendingReplace ? 'border-l-[3px]' : ''
      }`}
      style={{
        backgroundColor: isPendingReplace ? 'var(--bg-worker-swap)' : 'var(--bg-worker-card)',
        borderColor: isSwapApplied
          ? 'var(--sem-optimal-border)'
          : isPendingReplace
            ? 'var(--sem-action-border)'
            : 'var(--border-subtle)',
        ...(isPendingReplace ? { borderLeftColor: 'var(--sem-action)' } : {}),
      }}
    >
      {/* Layer 1: Primary (Active) Pal Avatar + Name + Elements + Condense + Pin/Lock */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <PalAvatar
            speciesId={primaryPal.speciesId}
            size="md"
            isAlpha={primaryPal.isAlpha}
            isLucky={primaryPal.isLucky}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                {sp.name}
              </span>
              {primaryPal.nickname && (
                <span className="text-xs text-[var(--text-muted)] truncate">
                  &ldquo;{primaryPal.nickname}&rdquo;
                </span>
              )}
              {primaryPal.condenseRank > 0 && (
                <span
                  className="font-mono-tabular text-xs font-bold"
                  style={{ color: 'var(--sem-gold)' }}
                  title={`Condense Rank ${primaryPal.condenseRank} sterren`}
                >
                  ★{primaryPal.condenseRank}
                </span>
              )}
              <span className="text-xs text-[var(--text-muted)]">
                {primaryPal.gender === 'Male' ? '♂' : primaryPal.gender === 'Female' ? '♀' : ''}
              </span>
              <div className="inline-flex items-center gap-0.5">
                {sp.elements.slice(0, 2).map((el) => (
                  <ElementBadge key={el} element={el} size="xs" />
                ))}
              </div>
              {primaryHasBooks && (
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

            {/* Honest Sub-line: Applied Swap / Active on Base / Unlinked Source Coord */}
            {slot.status === 'swap_recommended' && isSwapApplied ? (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono-tabular">
                <span
                  className="px-1.5 py-0.5 rounded font-semibold"
                  style={{
                    backgroundColor: 'var(--sem-optimal-soft)',
                    color: 'var(--sem-optimal)',
                  }}
                >
                  {slot.swapActionType === 'deploy_empty' ? 'Geplaatst ✓' : 'Swap uitgevoerd ✓'}
                </span>
              </div>
            ) : !isLinkedBase && primaryPal.location.label ? (
              <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px] font-mono-tabular">
                <span className="text-[var(--text-muted)]">Uit</span>
                <CoordPill label={primaryPal.location.label} size="sm" />
              </div>
            ) : isLinkedBase && primaryPal.location.type === 'base' ? (
              <div className="mt-0.5 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                Actief op base{primarySlotTag ? ` · ${primarySlotTag}` : ''}
              </div>
            ) : null}
          </div>
        </div>

        {/* Pin/Lock toggle button (locks active Pal in place — on replace-swap, keeps current worker!) */}
        <button
          type="button"
          data-testid={`pin-pal-${primaryPal.instanceId}`}
          aria-pressed={isPrimaryPinned}
          onClick={() => onTogglePin(primaryPal.instanceId)}
          aria-label={
            isPrimaryPinned
              ? `Ontgrendel ${sp.name} op dit slot`
              : isPendingReplace
                ? `Houd ${sp.name} vast op dit slot (niet vervangen)`
                : `Zet ${sp.name} vast op dit slot`
          }
          title={
            isPrimaryPinned
              ? 'Gepind op dit slot — klik om los te maken'
              : isPendingReplace
                ? `Houd ${sp.name} vast op dit slot (niet vervangen)`
                : 'Pin op dit slot'
          }
          className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer ${
            isPrimaryPinned
              ? 'border-[var(--sem-accent)] bg-[var(--sem-action-soft)] text-[var(--sem-accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          {isPrimaryPinned ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Layer 2: Unambiguous Suitability Badge (or honest 'Geen <Rol>' fallback) + Pal Lv + Uptime */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-xs font-mono-tabular">
        <div className="flex items-center gap-1.5 flex-wrap">
          {primaryScore.badges[0] ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
              <WorkIcon role={slot.role} size={13} />
              <span>{primaryScore.badges[0]}</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-semibold"
              style={{
                backgroundColor: 'var(--sem-negative-soft)',
                borderColor: 'var(--sem-negative-border)',
                color: 'var(--sem-negative)',
              }}
            >
              <WorkIcon role={slot.role} size={13} />
              <span>Geen {roleShortName}</span>
            </span>
          )}
          <span className="text-[var(--text-muted)]">Pal Lv.{primaryPal.level}</span>
        </div>

        {primaryScore.totalScore > 0 &&
          (primaryScore.is247 ? (
            <span
              data-testid="uptime-indicator-247"
              className="inline-flex items-center gap-1 font-semibold text-[11px] shrink-0"
              style={{ color: 'var(--sem-optimal)' }}
            >
              <Moon className="h-3 w-3" />
              {primaryScore.isDarkFree247 ? 'Dark 24/7' : '24/7'}
            </span>
          ) : (
            <span
              data-testid="uptime-indicator-daytime"
              className="inline-flex items-center gap-1 font-medium text-[11px] text-[var(--text-secondary)] shrink-0"
              title="Werkt alleen overdag (slaapt 's nachts)"
            >
              <Sun className="h-3 w-3" style={{ color: 'var(--sem-gold)' }} />
              <span>Overdag</span>
            </span>
          ))}
      </div>

      {/* Layer 3: Current Pal Metric Breakdown + Passives */}
      <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">
        {formatCardMetricLine(primaryScore.metricDetail ?? primaryScore.whySummary)}
      </div>

      <div className="flex flex-wrap gap-1 min-w-0">
        {primaryPal.passives.length === 0 ? (
          <span className="text-[11px] text-[var(--text-muted)] italic">Geen passives</span>
        ) : (
          primaryPal.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
        )}
      </div>

      {/* Layer 4 (Bottom Action Area — pinned cleanly with mt-auto for uniform 2-col heights) */}
      {isPendingReplace && replacementPal && replacementSp ? (
        <div
          data-testid="swap-replace-panel"
          className="mt-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--sem-action)' }}
            >
              Vervang door
            </span>
            <span
              className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                color: 'var(--sem-optimal)',
              }}
            >
              {swapDeltaDisplay}
            </span>
          </div>

          <div className="flex items-center justify-between gap-x-2 gap-y-1.5 flex-wrap min-w-0">
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <PalAvatar
                speciesId={replacementPal.speciesId}
                size="xs"
                isAlpha={replacementPal.isAlpha}
                isLucky={replacementPal.isLucky}
              />
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="font-display font-semibold text-xs text-[var(--text-primary)] truncate">
                  {replacementSp.name}
                </span>
                {replacementPal.condenseRank > 0 && (
                  <span
                    className="font-mono-tabular text-[11px] font-bold shrink-0"
                    style={{ color: 'var(--sem-gold)' }}
                  >
                    ★{replacementPal.condenseRank}
                  </span>
                )}
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                  Lv.{replacementPal.level}
                </span>
              </div>
            </div>
            {replacementPal.location.label && (
              <div className="min-w-0 max-w-full">
                <CoordPill label={replacementPal.location.label} size="sm" />
              </div>
            )}
          </div>

          {slot.swapReasonLine && (
            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] leading-snug">
              {slot.swapReasonLine}
            </div>
          )}

          {primaryHasBooks && (
            <div
              className="text-[11px] font-medium flex items-center gap-1 pt-0.5"
              style={{ color: 'var(--sem-action)' }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Huidige Pal heeft Applied Books — opletten bij vervangen</span>
            </div>
          )}
        </div>
      ) : !slot.recommendedPal && slot.currentPal ? (
        <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
          Geen betere geschikte Pal vrij in je collectie voor deze rol.
        </div>
      ) : primaryScore.totalScore > 0 && primaryScore.missingTraits.length > 0 ? (
        <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            data-testid={`upgrade-btn-${primaryPal.instanceId}`}
            onClick={() => onUpgrade(primaryPal.instanceId)}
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
      ) : null}
    </div>
  );
};

interface FreeWorkerCardProps {
  worker: FreeBaseWorker;
  isSwapApplied: boolean;
  onToggleRequirement: (palInstanceId: string, workType: WorkType) => void;
  onClearRequirements: (palInstanceId: string) => void;
  onToggleProtect: (palInstanceId: string) => void;
  onUpgrade: (palInstanceId: string) => void;
  onNavigateToBase: (baseId: string) => void;
}

const FreeWorkerCard: React.FC<FreeWorkerCardProps> = ({
  worker,
  isSwapApplied,
  onToggleRequirement,
  onClearRequirements,
  onToggleProtect,
  onUpgrade,
  onNavigateToBase,
}) => {
  const {
    pal,
    inferredRole,
    inferredScore,
    allSuitabilities,
    requiredWorkTypes,
    isProtected,
    claimedByBaseId,
    claimedByBaseName,
    recommendedReplacement,
    recommendedScore,
    swapGainLabel,
    swapReasonLine,
  } = worker;

  const isPendingReplace = Boolean(recommendedReplacement && !isSwapApplied);
  const showAppliedReplacement = Boolean(recommendedReplacement && recommendedScore && isSwapApplied);

  const displayPal = showAppliedReplacement ? recommendedReplacement! : pal;
  const displayScore = showAppliedReplacement ? recommendedScore! : inferredScore;
  const sp = resolveSpecies(displayPal.speciesId);
  const hasBooks = Object.values(displayPal.appliedBooks).some((v) => (v ?? 0) > 0);
  const slotTag =
    pal.location.type === 'base' && pal.location.slot
      ? `S.${String(pal.location.slot).padStart(2, '0')}`
      : null;

  const reqSet = new Set<WorkType>(requiredWorkTypes);
  const displaySuitabilities = showAppliedReplacement
    ? Object.entries(sp.workSuitabilities)
        .filter(([, lv]) => typeof lv === 'number' && lv > 0)
        .map(([wt, lv]) => ({
          workType: wt as WorkType,
          effectiveLevel:
            (lv as number) +
            (displayPal.condenseRank >= 4 ? 1 : 0) +
            (displayPal.appliedBooks[wt as WorkType] ?? 0),
        }))
        .sort((a, b) => b.effectiveLevel - a.effectiveLevel)
    : allSuitabilities;

  const replacementSp = recommendedReplacement ? resolveSpecies(recommendedReplacement.speciesId) : null;

  return (
    <div
      data-testid={`free-worker-card-${pal.instanceId}`}
      className={`h-full rounded-lg border p-3.5 flex flex-col gap-2.5 ${
        isPendingReplace ? 'border-l-[3px]' : ''
      }`}
      style={{
        backgroundColor: isPendingReplace ? 'var(--bg-worker-swap)' : 'var(--bg-worker-card)',
        borderColor: showAppliedReplacement
          ? 'var(--sem-optimal-border)'
          : isPendingReplace
            ? 'var(--sem-action-border)'
            : isProtected || requiredWorkTypes.length > 0
              ? 'var(--sem-paldium-border)'
              : 'var(--border-subtle)',
        ...(isPendingReplace ? { borderLeftColor: 'var(--sem-action)' } : {}),
      }}
    >
      {/* Layer 1: Avatar + Name + Elements + Active Slot + Lock Protect */}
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
              {hasBooks && (
                <span
                  title="Bevat Applied Work Suitability Books"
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

            {/* Desktop (>=sm): inline meta line beside avatar to preserve compact 2-col height */}
            <div className="hidden sm:flex mt-0.5 items-center gap-1.5 flex-wrap text-[11px] font-mono-tabular text-[var(--text-muted)]">
              {showAppliedReplacement ? (
                <span
                  className="px-1.5 py-0.5 rounded font-semibold"
                  style={{
                    backgroundColor: 'var(--sem-optimal-soft)',
                    color: 'var(--sem-optimal)',
                  }}
                >
                  Swap uitgevoerd ✓
                </span>
              ) : (
                <span>
                  Actief op base{slotTag ? ` · ${slotTag}` : ''} · Lv.{displayPal.level}
                </span>
              )}
              {isProtected && !showAppliedReplacement && (
                <span
                  className="px-1.5 py-0.5 rounded font-semibold"
                  style={{
                    backgroundColor: 'var(--sem-paldium-soft)',
                    color: 'var(--sem-paldium-text)',
                  }}
                >
                  Blijft hier
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Protect Lock: keeps this free worker on this base (blocks swaps & cross-base recruitment) */}
        {!showAppliedReplacement && (
          <button
            type="button"
            data-testid={`protect-free-pal-${pal.instanceId}`}
            aria-pressed={isProtected}
            onClick={() => onToggleProtect(pal.instanceId)}
            aria-label={
              isProtected
                ? `Geef ${sp.name} weer vrij voor swaps en andere bases`
                : isPendingReplace
                  ? `Houd ${sp.name} op deze base (niet vervangen)`
                  : `Houd ${sp.name} op deze base (niet uitlenen aan andere bases)`
            }
            title={
              isProtected
                ? 'Beschermd op deze base — klik om weer vrij te geven'
                : isPendingReplace
                  ? `Houd ${sp.name} op deze base (niet vervangen)`
                  : `Houd ${sp.name} op deze base (niet uitlenen aan andere bases)`
            }
            className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center shrink-0 cursor-pointer ${
              isProtected
                ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isProtected ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* Mobile (<sm): full-width meta + right-aligned 24/7 / Overdag so skill chips below get 100% card width */}
      <div className="sm:hidden flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 text-[var(--text-muted)]">
          {showAppliedReplacement ? (
            <span
              className="px-1.5 py-0.5 rounded font-semibold"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                color: 'var(--sem-optimal)',
              }}
            >
              Swap uitgevoerd ✓
            </span>
          ) : (
            <span className="truncate">
              Actief op base{slotTag ? ` · ${slotTag}` : ''} · Lv.{displayPal.level}
            </span>
          )}
          {isProtected && !showAppliedReplacement && (
            <span
              className="px-1.5 py-0.5 rounded font-semibold shrink-0"
              style={{
                backgroundColor: 'var(--sem-paldium-soft)',
                color: 'var(--sem-paldium-text)',
              }}
            >
              Blijft hier
            </span>
          )}
        </div>

        {displayScore.totalScore > 0 &&
          (displayScore.is247 ? (
            <span
              data-testid="uptime-indicator-247"
              className="inline-flex items-center gap-1 font-semibold text-[11px] shrink-0 whitespace-nowrap"
              style={{ color: 'var(--sem-optimal)' }}
            >
              <Moon className="h-3 w-3" />
              {displayScore.isDarkFree247 ? 'Dark 24/7' : '24/7'}
            </span>
          ) : (
            <span
              data-testid="uptime-indicator-daytime"
              className="inline-flex items-center gap-1 font-medium text-[11px] text-[var(--text-secondary)] shrink-0 whitespace-nowrap"
              title="Werkt alleen overdag (slaapt 's nachts)"
            >
              <Sun className="h-3 w-3" style={{ color: 'var(--sem-gold)' }} />
              <span>Overdag</span>
            </span>
          ))}
      </div>

      {/* Optional Clickable Cross-Base Claim Badge */}
      {!isPendingReplace && !showAppliedReplacement && claimedByBaseId && claimedByBaseName && (
        <div className="flex items-center min-w-0">
          <button
            type="button"
            data-testid="claimed-by-base-pill"
            onClick={() => onNavigateToBase(claimedByBaseId)}
            className="min-h-7 max-w-full px-2 py-0.5 rounded-md border text-[11px] font-mono-tabular font-semibold inline-flex items-center gap-1 hover:brightness-110 cursor-pointer"
            style={{
              backgroundColor: 'var(--sem-action-soft)',
              borderColor: 'var(--sem-action-border)',
              color: 'var(--sem-action)',
            }}
            title={`Deze vrije Pal wordt voorgesteld als swap op ${claimedByBaseName}. Klik om te bekijken of klik op het slotje om hem hier te houden.`}
          >
            <span className="truncate">Gevraagd op {claimedByBaseName}</span>
            <ArrowUpRight className="h-3 w-3 shrink-0" />
          </button>
        </div>
      )}

      {/* Layer 2: ALL Work Suitabilities as 1-Click Requirement Toggles + Desktop Fixed Right 24/7 / Overdag */}
      <div className="flex items-start justify-between gap-2 text-xs font-mono-tabular">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1 sm:flex-initial">
          {displaySuitabilities.length > 0 ? (
            displaySuitabilities.map((s) => {
              const isReq = reqSet.has(s.workType);
              const shortLbl = WORK_TYPE_SHORT_LABELS[s.workType] ?? WORK_TYPE_LABELS[s.workType];
              if (showAppliedReplacement) {
                return (
                  <span
                    key={s.workType}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border whitespace-nowrap ${
                      isReq
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] font-semibold'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {isReq && (
                      <span
                        className="h-3.5 w-3.5 rounded-[3px] inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--sem-paldium)', color: 'var(--bg-surface)' }}
                        aria-hidden="true"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3.25]" />
                      </span>
                    )}
                    <WorkIcon role={s.workType} size={13} />
                    <span>
                      {shortLbl} Lv {s.effectiveLevel}
                    </span>
                  </span>
                );
              }
              return (
                <button
                  key={s.workType}
                  type="button"
                  data-testid={`req-skill-${pal.instanceId}-${s.workType}`}
                  aria-pressed={isReq}
                  onClick={() => onToggleRequirement(pal.instanceId, s.workType)}
                  title={
                    isReq
                      ? `${WORK_TYPE_LABELS[s.workType]} vereist — klik om los te laten`
                      : `Klik om ${WORK_TYPE_LABELS[s.workType]} als vereiste te markeren`
                  }
                  className={`group min-h-9 sm:min-h-8 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border whitespace-nowrap transition-colors cursor-pointer ${
                    isReq
                      ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] ring-1 ring-[var(--sem-paldium-border)] font-semibold'
                      : 'border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-solid hover:border-[var(--sem-paldium)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {isReq ? (
                    <span
                      className="h-3.5 w-3.5 rounded-[3px] inline-flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--sem-paldium)', color: 'var(--bg-surface)' }}
                      aria-hidden="true"
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3.25]" />
                    </span>
                  ) : (
                    <Plus
                      className="h-3 w-3 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--sem-paldium)] transition-colors"
                      aria-hidden="true"
                    />
                  )}
                  <WorkIcon role={s.workType} size={13} />
                  <span>
                    {shortLbl} Lv {s.effectiveLevel}
                  </span>
                </button>
              );
            })
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
              <WorkIcon role={inferredRole} size={13} />
              <span>{displayScore.badges[0] ?? 'Base Support'}</span>
            </span>
          )}
          {!showAppliedReplacement && requiredWorkTypes.length > 0 && (
            <button
              type="button"
              data-testid={`clear-req-${pal.instanceId}`}
              onClick={() => onClearRequirements(pal.instanceId)}
              className="min-h-9 sm:min-h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--sem-action-coral)] hover:bg-[var(--sem-negative-soft)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              title="Wis geselecteerde skill-vereisten voor deze Pal"
            >
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Wis</span>
            </button>
          )}
        </div>

        {displayScore.totalScore > 0 &&
          (displayScore.is247 ? (
            <span
              data-testid="uptime-indicator-247"
              className="hidden sm:inline-flex items-center gap-1 font-semibold text-[11px] shrink-0 pt-1 whitespace-nowrap"
              style={{ color: 'var(--sem-optimal)' }}
            >
              <Moon className="h-3 w-3" />
              {displayScore.isDarkFree247 ? 'Dark 24/7' : '24/7'}
            </span>
          ) : (
            <span
              data-testid="uptime-indicator-daytime"
              className="hidden sm:inline-flex items-center gap-1 font-medium text-[11px] text-[var(--text-secondary)] shrink-0 pt-1 whitespace-nowrap"
              title="Werkt alleen overdag (slaapt 's nachts)"
            >
              <Sun className="h-3 w-3" style={{ color: 'var(--sem-gold)' }} />
              <span>Overdag</span>
            </span>
          ))}
      </div>

      {/* Layer 3: Metric Breakdown + Passives */}
      <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">
        {formatCardMetricLine(displayScore.metricDetail ?? displayScore.whySummary)}
      </div>

      <div className="flex flex-wrap gap-1 min-w-0">
        {displayPal.passives.length === 0 ? (
          <span className="text-[11px] text-[var(--text-muted)] italic">Geen passives</span>
        ) : (
          displayPal.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
        )}
      </div>

      {/* Layer 4: Targeted "VERVANG DOOR" Swap Inset OR Easy Upgrade CTA */}
      {isPendingReplace && recommendedReplacement && replacementSp ? (
        <div
          data-testid="free-swap-replace-panel"
          className="mt-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-tabular text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--sem-action)' }}
            >
              Vervang door
            </span>
            {swapGainLabel && (
              <span
                className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  color: 'var(--sem-optimal)',
                }}
              >
                {swapGainLabel}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-x-2 gap-y-1.5 flex-wrap min-w-0">
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <PalAvatar
                speciesId={recommendedReplacement.speciesId}
                size="xs"
                isAlpha={recommendedReplacement.isAlpha}
                isLucky={recommendedReplacement.isLucky}
              />
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span className="font-display font-semibold text-xs text-[var(--text-primary)] truncate">
                  {replacementSp.name}
                </span>
                {recommendedReplacement.condenseRank > 0 && (
                  <span
                    className="font-mono-tabular text-[11px] font-bold shrink-0"
                    style={{ color: 'var(--sem-gold)' }}
                  >
                    ★{recommendedReplacement.condenseRank}
                  </span>
                )}
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                  Lv.{recommendedReplacement.level}
                </span>
              </div>
            </div>
            {recommendedReplacement.location.label && (
              <div className="min-w-0 max-w-full">
                <CoordPill label={recommendedReplacement.location.label} size="sm" />
              </div>
            )}
          </div>

          {swapReasonLine && (
            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] leading-snug">
              {swapReasonLine}
            </div>
          )}

          {hasBooks && (
            <div
              className="text-[11px] font-medium flex items-center gap-1 pt-0.5"
              style={{ color: 'var(--sem-action)' }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Huidige Pal heeft Applied Books — opletten bij vervangen</span>
            </div>
          )}
        </div>
      ) : displayScore.totalScore > 0 && displayScore.missingTraits.length > 0 ? (
        <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            data-testid={`free-upgrade-btn-${displayPal.instanceId}`}
            onClick={() => onUpgrade(displayPal.instanceId)}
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
      ) : null}
    </div>
  );
};
