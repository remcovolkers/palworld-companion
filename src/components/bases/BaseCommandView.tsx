import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Coins,
  Compass,
  Info,
  Lock,
  Moon,
  Plus,
  Sliders,
  Sun,
  Unlock,
  Users,
  UtensilsCrossed,
  Wheat,
  Wind,
  X,
} from 'lucide-react';
import { useAppStore, type BaseSubTab } from '../../store/useAppStore';
import {
  getRanchDropLabel,
  resolveSpecies,
  WORK_TYPE_LABELS,
  WORK_TYPE_SHORT_LABELS,
} from '../../data/registry';
import { getRoleProfileDescription } from '../../data/baseTemplates';
import { evaluateRanchOverview } from '../../data/ranchCatalog';
import { formatRoiGain } from '../../utils/formatters';
import { isPalExcludedByPrefix } from '../../utils/palFilters';
import { EfficiencyRing } from '../common/EfficiencyRing';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { HelpSectionButton } from '../common/CalmPrimitives';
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
  FreeWorkerReason,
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

function formatCardMetricLine(metric: string): string {
  const cleaned = metric
    .replace(/\s*·\s*(?:Alleen overdag|Slaapt\s+['’]?s\s+nachts|Overdag)$/i, '')
    .trim();
  return cleaned || metric;
}

function extractCompactMetricSummary(metric: string): string {
  const cleaned = formatCardMetricLine(metric);
  const wsMatch = cleaned.match(/[+-]\d+%\s*(?:WS|Move|Speed)/i);
  if (wsMatch) return wsMatch[0];
  const parts = cleaned.split('·').map((s) => s.trim()).filter(Boolean);
  return parts[0] ?? cleaned;
}

export const BaseCommandView: React.FC<BaseCommandViewProps> = ({
  optimization,
  sameSpeciesUpgrades,
  ownedPals = [],
  ranchOverview,
}) => {
  const bases = useAppStore((s) => s.bases);
  const baseSubTab = useAppStore((s) => s.baseSubTab);
  const setBaseSubTab = useAppStore((s) => s.setBaseSubTab);
  const selectedBaseId = useAppStore((s) => s.selectedBaseId);
  const setSelectedBaseId = useAppStore((s) => s.setSelectedBaseId);
  const moveBasePriority = useAppStore((s) => s.moveBasePriority);
  const applyBaseModule = useAppStore((s) => s.applyBaseModule);
  const clearBaseRoles = useAppStore((s) => s.clearBaseRoles);
  const convertAllBasesToFreeManage = useAppStore((s) => s.convertAllBasesToFreeManage);
  const togglePinPal = useAppStore((s) => s.togglePinPal);
  const toggleProtectedPal = useAppStore((s) => s.toggleProtectedPal);
  const toggleFreeWorkerRequirement = useAppStore((s) => s.toggleFreeWorkerRequirement);
  const clearFreeWorkerRequirements = useAppStore((s) => s.clearFreeWorkerRequirements);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);
  const appliedSwapIds = useAppStore((s) => s.appliedSwapIds);
  const mobileQueueOpen = useAppStore((s) => s.mobileQueueOpen);
  const setMobileQueueOpen = useAppStore((s) => s.setMobileQueueOpen);
  const setHighlightedSwapId = useAppStore((s) => s.setHighlightedSwapId);
  const excludedNicknamePrefixes = useAppStore((s) => s.excludedNicknamePrefixes);

  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [onlyMissingReason, setOnlyMissingReason] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFocusRoleId, setSettingsFocusRoleId] = useState<string | null>(null);
  const [manageMenuOpen, setManageMenuOpen] = useState(false);
  const manageMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!manageMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (manageMenuRef.current && !manageMenuRef.current.contains(e.target as Node)) {
        setManageMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setManageMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [manageMenuOpen]);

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

  const hasFreeWorkers = (activeBaseResult?.freeActiveWorkers.length ?? 0) > 0;
  const effectiveRoleFilter =
    roleFilter === 'all' ||
    (roleFilter === '__free__' && hasFreeWorkers) ||
    Boolean(activeBaseConfig?.roles.some((r) => r.id === roleFilter))
      ? roleFilter
      : 'all';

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
    const ranchPals =
      excludedNicknamePrefixes.length === 0
        ? ownedPals
        : ownedPals.filter(
            (p) => p.location.type === 'base' || !isPalExcludedByPrefix(p, excludedNicknamePrefixes),
          );
    const ev = evaluateRanchOverview(ranchPals, ranchOverview);
    return {
      essentialActive: ev.counts.essentialActive,
      essentialTotal: ev.counts.essentialTotal,
    };
  }, [ownedPals, ranchOverview, excludedNicknamePrefixes]);

  const handleInspectSwap = (swapId?: string) => {
    if (!swapId) return;
    setHighlightedSwapId(swapId);
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
      setMobileQueueOpen(true);
    }
  };

  if (!activeBaseConfig || !activeBaseResult) {
    return null;
  }

  const { pendingCount: pendingSwapsCount, liveEfficiencyPct: activeLiveEfficiencyPct } =
    computeLiveEfficiencyPct(activeBaseResult, appliedSet);

  const isActiveFreeOnlyBase =
    activeBaseResult.configuredSlotCount === 0 && activeBaseResult.freeActiveWorkers.length > 0;
  const isActiveTrulyEmptyBase =
    activeBaseResult.configuredSlotCount === 0 && activeBaseResult.freeActiveWorkers.length === 0;

  const totalFreeWorkersCount = activeBaseResult.freeActiveWorkers.length;
  const configuredFreeWorkersCount = activeBaseResult.freeActiveWorkers.filter(
    (fw) => fw.hasExplicitReason || fw.isProtected,
  ).length;
  const missingReasonCount = totalFreeWorkersCount - configuredFreeWorkersCount;
  const effectiveOnlyMissingReason = onlyMissingReason && missingReasonCount > 0;
  const visibleFreeActiveWorkers = effectiveOnlyMissingReason
    ? activeBaseResult.freeActiveWorkers.filter((fw) => !fw.hasExplicitReason && !fw.isProtected)
    : activeBaseResult.freeActiveWorkers;

  const basesWithFixedRolesCount = sortedBases.filter((b) => b.roles.length > 0).length;

  return (
    <div className="space-y-4" data-testid="base-command-view">
      {/* Unified Single Top Bar: Neutral Sub-Tabs (left) + Single Manage Menu & Contextual Help (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Base Command onderdelen"
          data-testid="base-subtabs"
          className={`grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 ${
            baseSubTab === 'bases' ? 'w-full sm:w-auto' : 'flex-1 sm:flex-initial'
          }`}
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
                className={`min-h-11 sm:min-h-10 px-2.5 sm:px-3.5 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.pill && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                    {tab.pill}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div
          className={`flex items-center gap-1.5 shrink-0 ${
            baseSubTab === 'bases' ? 'w-full sm:w-auto justify-between sm:justify-end' : ''
          }`}
        >
          {baseSubTab === 'bases' && (
            <span className="sm:hidden font-mono-tabular text-[11px] text-[var(--text-muted)]">
              {sortedBases.length} actieve bases
            </span>
          )}
          <div className="flex items-center gap-1.5">
          {baseSubTab === 'bases' && (
            <div ref={manageMenuRef} className="relative">
              <button
                type="button"
                data-testid="base-manage-menu-trigger"
                aria-expanded={manageMenuOpen}
                aria-haspopup="menu"
                onClick={() => setManageMenuOpen((v) => !v)}
                className="min-h-11 sm:min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs sm:text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Beheren</span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              </button>

              {manageMenuOpen && (
                <div
                  role="menu"
                  data-testid="base-manage-popover"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden z-40"
                >
                  <div className="p-2 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="open-base-settings"
                      onClick={() => {
                        setManageMenuOpen(false);
                        setSettingsFocusRoleId(null);
                        setSettingsOpen(true);
                      }}
                      className="w-full min-h-11 px-3 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs sm:text-sm font-medium text-[var(--text-primary)] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Sliders className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                      <div className="min-w-0">
                        <div>Base &amp; Traits instellen</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {activeBaseConfig.name}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="open-add-base-modal"
                      onClick={() => {
                        setManageMenuOpen(false);
                        setAddModalOpen(true);
                      }}
                      className="w-full min-h-11 px-3 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs sm:text-sm font-medium text-[var(--text-primary)] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Plus className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" />
                      <span>Nieuwe Base toevoegen</span>
                    </button>

                    {activeBaseConfig.roles.length > 0 && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="convert-active-base-free"
                        onClick={() => {
                          setManageMenuOpen(false);
                          clearBaseRoles(activeBaseConfig.id);
                          setRoleFilter('all');
                          setOnlyMissingReason(false);
                        }}
                        className="w-full min-h-11 px-3 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs sm:text-sm font-medium text-[var(--text-primary)] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Users className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" />
                        <div className="min-w-0">
                          <div>Omzetten naar Zelf instellen</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            Template loslaten voor {activeBaseConfig.name}
                          </div>
                        </div>
                      </button>
                    )}

                    {basesWithFixedRolesCount > 1 && (
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="convert-all-bases-free"
                        onClick={() => {
                          setManageMenuOpen(false);
                          convertAllBasesToFreeManage();
                          setRoleFilter('all');
                          setOnlyMissingReason(false);
                        }}
                        className="w-full min-h-11 px-3 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs sm:text-sm font-medium text-[var(--text-primary)] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Users className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                        <div className="min-w-0">
                          <div>Alle bases naar Zelf instellen</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            Zet {basesWithFixedRolesCount} template-bases om
                          </div>
                        </div>
                      </button>
                    )}
                  </div>

                  {sortedBases.length > 1 && (
                    <div className="px-3 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] space-y-1.5">
                      <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        Base-prioriteit (Pal-verdeling)
                      </div>
                      {sortedBases.map((b, idx) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 text-xs py-0.5"
                        >
                          <span className="truncate text-[var(--text-primary)]">
                            <span className="font-mono-tabular text-[var(--text-muted)] mr-1.5">
                              #{b.priority}
                            </span>
                            {b.name}
                          </span>
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              data-testid={`priority-up-${b.id}`}
                              disabled={idx === 0}
                              aria-label={`Verhoog prioriteit van ${b.name}`}
                              onClick={() => moveBasePriority(b.id, 'up')}
                              className="min-h-8 min-w-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              data-testid={`priority-down-${b.id}`}
                              disabled={idx === sortedBases.length - 1}
                              aria-label={`Verlaag prioriteit van ${b.name}`}
                              onClick={() => moveBasePriority(b.id, 'down')}
                              className="min-h-8 min-w-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <HelpSectionButton
            section="base_command"
            label="Uitleg over Base Command, Ranch & Mounts"
          />
          </div>
        </div>
      </div>

      {baseSubTab === 'ranch' ? (
        <RanchIncomeView ownedPals={ownedPals} ranchOverview={ranchOverview} />
      ) : baseSubTab === 'mounts' ? (
        <MountsView ownedPals={ownedPals} />
      ) : (
        <>
          {/* Compact Base Selector Strip: horizontal scrollable on mobile (keeps workers above fold!), clean grid on desktop */}
          <div
            data-testid="base-priority-strip"
            className={`flex md:grid gap-2.5 overflow-x-auto md:overflow-visible pb-1 md:pb-0 snap-x ${
              sortedBases.length === 1
                ? 'md:grid-cols-1 md:max-w-md'
                : sortedBases.length === 2 || sortedBases.length === 4
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-3'
            }`}
          >
            {sortedBases.map((baseCfg) => {
              const res = optimization.bases.find((b) => b.baseId === baseCfg.id);
              if (!res) return null;
              const isSelected = baseCfg.id === activeBaseConfig.id;
              const freeCount = res.freeActiveWorkers.length;
              const isFreeManageBase = res.configuredSlotCount === 0 && freeCount > 0;
              const isEmptyBase = res.configuredSlotCount === 0 && freeCount === 0;
              const availableSlots = Math.max(0, res.maxSlots - res.reservedBreedingSlots);
              const { pendingCount, liveEfficiencyPct } = computeLiveEfficiencyPct(res, appliedSet);

              const ringTooltip = isFreeManageBase
                ? `Vrij beheer: ${freeCount} van ${availableSlots} slots actief`
                : `Roster Fit: ${liveEfficiencyPct}% uit jouw eigen Pals${
                    res.endgamePotentialPct !== undefined
                      ? ` · Endgame plafond: ${res.endgamePotentialPct}%`
                      : ''
                  }`;

              return (
                <button
                  key={baseCfg.id}
                  type="button"
                  data-testid={`base-card-${baseCfg.id}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedBaseId(baseCfg.id);
                    setRoleFilter('all');
                    setOnlyMissingReason(false);
                  }}
                  className={`snap-start min-w-[235px] md:min-w-0 text-left rounded-xl border px-3.5 py-3 cursor-pointer flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-[var(--text-primary)] bg-[var(--bg-surface)] shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] opacity-90 hover:opacity-100'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-muted)]">
                        #{baseCfg.priority}
                      </span>

                      {isEmptyBase ? (
                        <span className="font-mono-tabular text-[11px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
                          Leeg
                        </span>
                      ) : isFreeManageBase && pendingCount > 0 ? (
                        <span
                          className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--sem-action-soft)',
                            color: 'var(--sem-action)',
                          }}
                        >
                          Vrij · {pendingCount} swap{pendingCount === 1 ? '' : 's'}
                        </span>
                      ) : isFreeManageBase ? (
                        <span
                          className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--sem-paldium-soft)',
                            color: 'var(--sem-paldium-text)',
                          }}
                        >
                          Vrij · {freeCount} actief
                        </span>
                      ) : pendingCount === 0 ? (
                        <span
                          className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--sem-optimal-soft)',
                            color: 'var(--sem-optimal)',
                          }}
                        >
                          Optimaal
                        </span>
                      ) : (
                        <span
                          className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: 'var(--sem-action-soft)',
                            color: 'var(--sem-action)',
                          }}
                        >
                          {pendingCount} swap{pendingCount === 1 ? '' : 's'}
                        </span>
                      )}

                      {baseCfg.breedingPens > 0 && (
                        <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                          · {baseCfg.breedingPens} Pens
                        </span>
                      )}
                    </div>

                    <div className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
                      {baseCfg.name}
                    </div>

                    <div className="flex items-center gap-x-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                      <span>
                        {isEmptyBase
                          ? `0 rollen · ${availableSlots} vrij`
                          : isFreeManageBase
                            ? `${freeCount}/${availableSlots} actief`
                            : `${res.assignedCount}/${availableSlots} workers`}
                      </span>
                      {!isEmptyBase &&
                        !isFreeManageBase &&
                        res.projectedEfficiencyPct > liveEfficiencyPct && (
                          <span style={{ color: 'var(--sem-optimal)' }} className="font-semibold">
                            → {res.projectedEfficiencyPct}%
                          </span>
                        )}
                    </div>
                  </div>

                  <EfficiencyRing
                    value={
                      isFreeManageBase
                        ? Math.round((freeCount / Math.max(1, availableSlots)) * 100)
                        : liveEfficiencyPct
                    }
                    size={46}
                    tone={isFreeManageBase ? 'paldium' : 'auto'}
                    centerLabel={isFreeManageBase ? `${freeCount}/${availableSlots}` : undefined}
                    emptyLabel={isEmptyBase ? '0' : undefined}
                    tooltip={isEmptyBase ? 'Nog geen rollen ingesteld' : ringTooltip}
                  />
                </button>
              );
            })}
          </div>

          {/* MOBILE / TABLET (<1024px): Inline Action Queue Banner (no floating overlay stacked on top of bottom-nav!) */}
          <div className="lg:hidden">
            {isActiveTrulyEmptyBase ? (
              <button
                type="button"
                data-testid="mobile-queue-trigger"
                onClick={() => {
                  setSettingsFocusRoleId(null);
                  setSettingsOpen(true);
                }}
                className="w-full min-h-12 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold min-w-0 text-[var(--text-primary)]">
                  <span className="h-2 w-2 rounded-full shrink-0 bg-[var(--sem-paldium)]" />
                  <span className="truncate">Base nog leeg · 0 rollen</span>
                </div>
                <span
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--sem-accent)',
                    color: 'var(--sem-accent-fg)',
                  }}
                >
                  Base inrichten
                </span>
              </button>
            ) : isActiveFreeOnlyBase ? (
              <button
                type="button"
                data-testid="mobile-queue-trigger"
                onClick={() => setMobileQueueOpen(true)}
                className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold min-w-0 text-[var(--text-primary)]">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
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
                <span
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0"
                  style={
                    pendingSwapsCount > 0
                      ? { backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }
                      : {
                          backgroundColor: 'var(--bg-surface-elevated)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  Queue
                </span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="mobile-queue-trigger"
                onClick={() => setMobileQueueOpen(true)}
                className="w-full min-h-12 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold min-w-0 text-[var(--text-primary)]">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        pendingSwapsCount > 0 ? 'var(--sem-action)' : 'var(--sem-optimal)',
                    }}
                  />
                  <span className="truncate">
                    {pendingSwapsCount > 0 ? `${pendingSwapsCount} Swaps klaar` : 'Base Optimaal'}
                  </span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span style={{ color: 'var(--sem-optimal)' }} className="whitespace-nowrap">
                    {activeLiveEfficiencyPct}% → {activeBaseResult.projectedEfficiencyPct}%
                  </span>
                </div>
                <span
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0"
                  style={
                    pendingSwapsCount > 0
                      ? { backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }
                      : {
                          backgroundColor: 'var(--bg-surface-elevated)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  Open Queue
                </span>
              </button>
            )}
          </div>

          {/* Main Split Workspace: Left Roster (8 cols) + Right Sticky Live Action Queue (4 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-4 min-w-0">
              {isActiveTrulyEmptyBase ? (
                <section
                  data-testid="empty-base-state"
                  className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 sm:p-8 text-center space-y-4"
                >
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      {activeBaseConfig.name} heeft nog geen rollen
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      Stel je gewenste traits en rollen in, of start direct met een 1-klik bouwsteen.
                    </p>
                  </div>

                  {activeBaseConfig.defaultWorkTraits &&
                    activeBaseConfig.defaultWorkTraits.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] mr-1">
                          Trait-voorkeur:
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
                      className="min-h-11 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)] font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UtensilsCrossed className="h-4 w-4 text-[var(--text-secondary)]" /> + Eigen food (4)
                    </button>
                    <button
                      type="button"
                      data-testid="empty-base-add-ranch-btn"
                      onClick={() => applyBaseModule(activeBaseConfig.id, 'cake_ranch')}
                      className="min-h-11 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)] font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wheat className="h-4 w-4 text-[var(--text-secondary)]" /> + Cake &amp; Ranch (3)
                    </button>
                  </div>
                </section>
              ) : isActiveFreeOnlyBase ? (
                <>
                  {/* Slim 1-Row Free Manage Strip (no duplicate Base & Traits button — lives in Beheren ▾) */}
                  <div
                    data-testid="free-manage-banner"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                        Zelf instellen
                      </span>
                      <span
                        data-testid="free-configured-progress"
                        className="font-mono-tabular text-xs text-[var(--text-secondary)]"
                      >
                        Ingesteld: {configuredFreeWorkersCount}/{totalFreeWorkersCount}
                      </span>
                      {missingReasonCount > 0 && (
                        <button
                          type="button"
                          data-testid="filter-missing-reason"
                          aria-pressed={effectiveOnlyMissingReason}
                          onClick={() => setOnlyMissingReason((v) => !v)}
                          className={`min-h-9 sm:min-h-8 px-2.5 rounded-lg border text-xs font-mono-tabular transition-colors whitespace-nowrap cursor-pointer ${
                            effectiveOnlyMissingReason
                              ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          Zonder reden ({missingReasonCount})
                        </button>
                      )}
                      {activeBaseConfig.defaultWorkTraits &&
                        activeBaseConfig.defaultWorkTraits.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {activeBaseConfig.defaultWorkTraits.map((tid) => (
                              <TraitPill key={tid} passiveId={tid} compact />
                            ))}
                          </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid="free-banner-add-food-btn"
                        onClick={() => applyBaseModule(activeBaseConfig.id, 'self_food')}
                        className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-medium text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <UtensilsCrossed className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" /> + Eigen food
                      </button>
                      <button
                        type="button"
                        data-testid="free-banner-add-ranch-btn"
                        onClick={() => applyBaseModule(activeBaseConfig.id, 'cake_ranch')}
                        className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-[var(--text-primary)] font-medium text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Wheat className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" /> + Cake &amp; Ranch
                      </button>
                    </div>
                  </div>

                  {/* Active Pals Without Fixed Quota */}
                  <section
                    data-testid="free-workers-section"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                      <div className="min-w-0">
                        <h2 className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                          Actieve Pals ({visibleFreeActiveWorkers.length}
                          {effectiveOnlyMissingReason ? ` van ${totalFreeWorkersCount}` : ''})
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Geef per Pal aan waarom hij hier staat voor gerichte swaps &amp; breed-upgrades ·{' '}
                          <Lock
                            className="inline h-3 w-3 align-text-bottom mx-0.5 text-[var(--text-primary)]"
                            aria-hidden="true"
                          />{' '}
                          behoudt de soort maar toont wel directe upgrades
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                      {visibleFreeActiveWorkers.map((fw) => (
                        <FreeWorkerCard
                          key={fw.pal.instanceId}
                          worker={fw}
                          isSwapApplied={Boolean(fw.swapId && appliedSet.has(fw.swapId))}
                          onToggleRequirement={(palId, reason) =>
                            toggleFreeWorkerRequirement(activeBaseConfig.id, palId, reason)
                          }
                          onClearRequirements={(palId) =>
                            clearFreeWorkerRequirements(activeBaseConfig.id, palId)
                          }
                          onToggleProtect={(palId) => toggleProtectedPal(palId)}
                          onUpgrade={(palId, preferredMode) =>
                            openUpgradeForPal(palId, preferredMode)
                          }
                          onInspectSwap={() => handleInspectSwap(fw.swapId)}
                          onNavigateToBase={(baseId) => {
                            setSelectedBaseId(baseId);
                            setRoleFilter('all');
                            setOnlyMissingReason(false);
                          }}
                        />
                      ))}
                    </div>
                  </section>
                </>
              ) : (
                <>
                  {/* Neutral Role Filter Pills */}
                  <div className="relative">
                    <div className="flex items-center gap-1.5 overflow-x-auto md:overflow-visible md:flex-wrap pb-1 md:pb-0 pr-6 md:pr-0">
                      <button
                        type="button"
                        onClick={() => setRoleFilter('all')}
                        className={`min-h-9 px-3 rounded-lg text-xs font-mono-tabular whitespace-nowrap border transition-colors cursor-pointer ${
                          effectiveRoleFilter === 'all'
                            ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Alle rollen (
                        {activeBaseResult.slots.length + activeBaseResult.freeActiveWorkers.length})
                      </button>
                      {activeBaseConfig.roles.map((rc) => {
                        const isAct = effectiveRoleFilter === rc.id;
                        return (
                          <button
                            key={rc.id}
                            type="button"
                            onClick={() => setRoleFilter(rc.id)}
                            className={`min-h-9 px-3 rounded-lg text-xs font-mono-tabular whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isAct
                                ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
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
                          className={`min-h-9 px-3 rounded-lg text-xs font-mono-tabular whitespace-nowrap border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            effectiveRoleFilter === '__free__'
                              ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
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

                  {/* Clean Role Sections (no repetitive Traits & Slots buttons on every section) */}
                  {groupedSlots.map((group) => (
                    <section
                      key={group.roleConfigId}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-center shrink-0">
                            <WorkIcon role={group.role} size={16} />
                          </div>
                          <div className="min-w-0">
                            <h2 className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
                              {group.label}
                            </h2>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {group.profileHint}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSettingsFocusRoleId(group.roleConfigId);
                            setSettingsOpen(true);
                          }}
                          aria-label={`Bewerk ${group.label} traits en slots`}
                          title={`Bewerk ${group.label} traits en slots`}
                          className="min-h-9 min-w-9 rounded-lg border border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        >
                          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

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
                              onInspectSwap={() => handleInspectSwap(slot.swapId)}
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
                        <div className="flex items-center gap-2.5 pb-2.5 border-b border-[var(--border-subtle)]">
                          <div className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                            <Users className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <h2 className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
                              Overige actieve Pals · Zonder vast quota (
                              {activeBaseResult.freeActiveWorkers.length})
                            </h2>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Klik werkskills als vereiste voor gerichte swaps · klik{' '}
                              <Lock
                                className="inline h-3 w-3 align-text-bottom mx-0.5 text-[var(--text-primary)]"
                                aria-hidden="true"
                              />{' '}
                              om te behouden
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                          {activeBaseResult.freeActiveWorkers.map((fw) => (
                            <FreeWorkerCard
                              key={fw.pal.instanceId}
                              worker={fw}
                              isSwapApplied={Boolean(fw.swapId && appliedSet.has(fw.swapId))}
                              onToggleRequirement={(palId, reason) =>
                                toggleFreeWorkerRequirement(activeBaseConfig.id, palId, reason)
                              }
                              onClearRequirements={(palId) =>
                                clearFreeWorkerRequirements(activeBaseConfig.id, palId)
                              }
                              onToggleProtect={(palId) => toggleProtectedPal(palId)}
                              onUpgrade={(palId, preferredMode) =>
                                openUpgradeForPal(palId, preferredMode)
                              }
                              onInspectSwap={() => handleInspectSwap(fw.swapId)}
                              onNavigateToBase={(baseId) => {
                                setSelectedBaseId(baseId);
                                setRoleFilter('all');
                                setOnlyMissingReason(false);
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

          {/* Mobile Action Queue Bottom-Sheet Dialog (clean header, no duplicate Surgery toggle) */}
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
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Sluit Action Queue"
                      className="min-h-10 min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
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

interface WorkerSlotCardProps {
  slot: AssignedSlotResult;
  isLinkedBase: boolean;
  isSwapApplied: boolean;
  onTogglePin: (palInstanceId: string) => void;
  onUpgrade: (palInstanceId: string) => void;
  onInspectSwap: () => void;
}

const WorkerSlotCard: React.FC<WorkerSlotCardProps> = ({
  slot,
  isLinkedBase,
  isSwapApplied,
  onTogglePin,
  onUpgrade,
  onInspectSwap,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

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

  // Truly empty open slot
  if (!slot.recommendedPal && !slot.currentPal) {
    return (
      <div
        data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
        className="h-full rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5 flex flex-col justify-center min-h-[120px]"
      >
        <div className="font-mono-tabular text-xs font-semibold text-[var(--text-muted)]">
          Slot {slot.displaySlotNumber} · Open
        </div>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Geen vrije geschikte Pal in je collectie voor deze rol.
        </p>
      </div>
    );
  }

  // Empty base slot with a Pal ready to deploy -> compact clickable chip pointing to Queue
  if (isPendingDeployEmpty && slot.recommendedPal) {
    const recPal = slot.recommendedPal;
    const recSp = resolveSpecies(recPal.speciesId);

    return (
      <div
        data-testid={`worker-card-slot-${slot.displaySlotNumber}`}
        className="h-full rounded-lg border border-dashed border-l-[3px] p-3.5 flex flex-col justify-between gap-3"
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
            Geen actieve worker op dit slot in je save.
          </p>
        </div>

        <button
          type="button"
          data-testid="swap-deploy-panel"
          onClick={onInspectSwap}
          className="mt-auto w-full min-h-10 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--sem-action)] px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5 min-w-0 text-xs">
            <span className="font-mono-tabular font-semibold uppercase" style={{ color: 'var(--sem-action)' }}>
              Plaats
            </span>
            <span className="font-semibold text-[var(--text-primary)] truncate">{recSp.name}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span
              className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                color: 'var(--sem-optimal)',
              }}
            >
              {swapDeltaDisplay}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
          </span>
        </button>
      </div>
    );
  }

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

  const fullMetricLine = formatCardMetricLine(primaryScore.metricDetail ?? primaryScore.whySummary);
  const compactMetric = extractCompactMetricSummary(fullMetricLine);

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
      {/* Layer 1: Identity (Avatar + Name + Rank + Status/Slot) + Pin/Lock */}
      <div className="flex items-start justify-between gap-2">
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
                Actief op base{primarySlotTag ? ` · ${primarySlotTag}` : ''} · Lv.{primaryPal.level}
              </div>
            ) : null}
          </div>
        </div>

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

      {/* Layer 2: Suitability + Compact Expandable Metric + Uptime */}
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

          {/* Progressive Disclosure Telemetry Chip */}
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
            title="Klik voor volledige score-opbouw en elementen"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
          >
            <span>{compactMetric}</span>
            <Info className="h-3 w-3 opacity-70" aria-hidden="true" />
          </button>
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

      {/* Expanded Telemetry Details (on demand) */}
      {detailsOpen && (
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 space-y-1.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
          <div>{fullMetricLine}</div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span>Elementen:</span>
            {sp.elements.slice(0, 2).map((el) => (
              <ElementBadge key={el} element={el} size="xs" showLabel />
            ))}
          </div>
        </div>
      )}

      {/* Layer 3: Passives */}
      <div className="flex flex-wrap gap-1 min-w-0">
        {primaryPal.passives.length === 0 ? (
          <span className="text-[11px] text-[var(--text-muted)] italic">Geen passives</span>
        ) : (
          primaryPal.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
        )}
      </div>

      {/* Bottom Action Area: Compact 1-Line Clickable Swap Chip (jumps to Queue) OR Calm Ghost Easy Upgrade */}
      {isPendingReplace && replacementPal && replacementSp ? (
        <div className="mt-auto space-y-1.5">
          <button
            type="button"
            data-testid="swap-replace-panel"
            onClick={onInspectSwap}
            className="w-full min-h-10 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--sem-action)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            title="Bekijk en vink deze swap aan in de Action Queue"
          >
            <span className="flex items-center gap-1.5 min-w-0 text-xs">
              <span
                className="font-mono-tabular font-semibold uppercase shrink-0"
                style={{ color: 'var(--sem-action)' }}
              >
                Vervang door
              </span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {replacementSp.name}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span
                className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  color: 'var(--sem-optimal)',
                }}
              >
                {swapDeltaDisplay}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            </span>
          </button>

          {primaryHasBooks && (
            <div
              className="text-[11px] font-medium flex items-center gap-1"
              style={{ color: 'var(--sem-action)' }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Huidige Pal heeft Applied Books — opletten bij vervangen</span>
            </div>
          )}
        </div>
      ) : !slot.recommendedPal && slot.currentPal ? (
        <div className="mt-auto pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
          Geen betere geschikte Pal vrij in je collectie.
        </div>
      ) : primaryScore.totalScore > 0 && primaryScore.missingTraits.length > 0 ? (
        <div className="mt-auto pt-1.5 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            data-testid={`upgrade-btn-${primaryPal.instanceId}`}
            onClick={() => onUpgrade(primaryPal.instanceId)}
            className="min-h-8 px-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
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
  onToggleRequirement: (palInstanceId: string, reason: FreeWorkerReason) => void;
  onClearRequirements: (palInstanceId: string) => void;
  onToggleProtect: (palInstanceId: string) => void;
  onUpgrade: (palInstanceId: string, preferredMode?: 'same_species' | 'better_species') => void;
  onInspectSwap: () => void;
  onNavigateToBase: (baseId: string) => void;
}

const FreeWorkerCard: React.FC<FreeWorkerCardProps> = ({
  worker,
  isSwapApplied,
  onToggleRequirement,
  onClearRequirements,
  onToggleProtect,
  onUpgrade,
  onInspectSwap,
  onNavigateToBase,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const {
    pal,
    inferredRole,
    inferredScore,
    allSuitabilities,
    requiredReasons,
    hasExplicitReason,
    availableExtraReasons,
    isProtected,
    claimedByBaseId,
    claimedByBaseName,
    recommendedReplacement,
    recommendedScore,
    isSameSpeciesSwap,
    swapGainLabel,
  } = worker;

  const isPendingReplace = Boolean(recommendedReplacement && !isSwapApplied);
  const showAppliedReplacement = Boolean(
    recommendedReplacement && recommendedScore && isSwapApplied,
  );

  const displayPal = showAppliedReplacement ? recommendedReplacement! : pal;
  const displayScore = showAppliedReplacement ? recommendedScore! : inferredScore;
  const sp = resolveSpecies(displayPal.speciesId);
  const ranchDropLabel = getRanchDropLabel(displayPal.speciesId);
  const hasBooks = Object.values(displayPal.appliedBooks).some((v) => (v ?? 0) > 0);
  const slotTag =
    pal.location.type === 'base' && pal.location.slot
      ? `S.${String(pal.location.slot).padStart(2, '0')}`
      : null;

  const reqSet = new Set<FreeWorkerReason>(requiredReasons);
  const disabledWorkSet = new Set<WorkType>(displayPal.disabledWorks ?? []);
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

  const replacementSp = recommendedReplacement
    ? resolveSpecies(recommendedReplacement.speciesId)
    : null;
  const fullMetricLine = formatCardMetricLine(displayScore.metricDetail ?? displayScore.whySummary);
  const compactMetric = extractCompactMetricSummary(fullMetricLine);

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
            : isProtected || hasExplicitReason
              ? 'var(--sem-paldium-border)'
              : 'var(--border-subtle)',
        ...(isPendingReplace ? { borderLeftColor: 'var(--sem-action)' } : {}),
      }}
    >
      {/* Layer 1: Avatar + Name + Slot + Protect Lock */}
      <div className="flex items-start justify-between gap-2">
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

        {!showAppliedReplacement && (
          <button
            type="button"
            data-testid={`protect-free-pal-${pal.instanceId}`}
            aria-pressed={isProtected}
            onClick={() => onToggleProtect(pal.instanceId)}
            aria-label={
              isProtected
                ? `Geef ${sp.name} weer vrij voor andere soorten en bases`
                : isPendingReplace
                  ? `Behoud ${sp.name} op deze base (blokkeer andere soorten, toon nog wel betere kopieën)`
                  : `Behoud ${sp.name} op deze base (niet uitlenen aan andere bases, toont wel directe upgrades)`
            }
            title={
              isProtected
                ? 'Blijft hier (soort behouden — toont nog wel betere kopieën & passives) — klik om los te maken'
                : 'Blijft hier — behoud deze soort op deze base (toont nog wel directe upgrades)'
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

      {/* Mobile meta + right-aligned uptime */}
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
            >
              <Sun className="h-3 w-3" style={{ color: 'var(--sem-gold)' }} />
              <span>Overdag</span>
            </span>
          ))}
      </div>

      {/* Cross-Base Claim Badge */}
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
          >
            <span className="truncate">Gevraagd op {claimedByBaseName}</span>
            <ArrowUpRight className="h-3 w-3 shrink-0" />
          </button>
        </div>
      )}

      {/* Layer 2: Clickable Reasons ("Waarom staat deze Pal hier?") + Desktop Right-Aligned Uptime */}
      <div className="space-y-1.5">
        {!hasExplicitReason && !isProtected && !showAppliedReplacement && (
          <div
            data-testid={`reason-prompt-${pal.instanceId}`}
            className="text-[11px] font-medium text-[var(--text-secondary)]"
          >
            Waarom staat deze Pal hier?
          </div>
        )}

        <div className="flex items-start justify-between gap-2 text-xs font-mono-tabular">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1 sm:flex-initial">
            {displaySuitabilities.length > 0 ? (
              displaySuitabilities.map((s) => {
                const isReq = reqSet.has(s.workType);
                const isDisabledInGame = disabledWorkSet.has(s.workType);
                const shortLbl = WORK_TYPE_SHORT_LABELS[s.workType] ?? WORK_TYPE_LABELS[s.workType];
                const chipLabel =
                  s.workType === 'farming' && ranchDropLabel
                    ? `Ranch · ${ranchDropLabel}`
                    : `${shortLbl} Lv ${s.effectiveLevel}`;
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
                      <span>{chipLabel}</span>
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
                        ? `${WORK_TYPE_LABELS[s.workType]} (Lv ${s.effectiveLevel}) gekozen — klik om los te laten`
                        : isDisabledInGame
                          ? `${WORK_TYPE_LABELS[s.workType]} (Lv ${s.effectiveLevel}) staat UIT op de Monitoring Stand in-game — klik als je deze taak toch wilt kiezen`
                          : `Klik om ${WORK_TYPE_LABELS[s.workType]} (Lv ${s.effectiveLevel}) als reden te kiezen`
                    }
                    className={`group min-h-10 sm:min-h-8 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border whitespace-nowrap transition-colors cursor-pointer ${
                      isReq
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] ring-1 ring-[var(--sem-paldium-border)] font-semibold'
                        : isDisabledInGame
                          ? 'border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-65 line-through hover:opacity-100 hover:border-solid hover:border-[var(--sem-paldium)]'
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
                    <span>{chipLabel}</span>
                  </button>
                );
              })
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] font-semibold text-[var(--text-primary)]">
                <WorkIcon role={inferredRole} size={13} />
                <span>{displayScore.badges[0] ?? 'Base Support'}</span>
              </span>
            )}

            {/* Extra non-WorkType reasons: SAN Aura (when Pal has auraEffect) & Breeding Pen */}
            {!showAppliedReplacement &&
              availableExtraReasons.map((extra) => {
                const isReq = reqSet.has(extra);
                const label = extra === 'aura_support' ? 'SAN Aura' : 'Breeding';
                const tooltip =
                  extra === 'aura_support'
                    ? isReq
                      ? 'SAN Aura gekozen — klik om los te laten'
                      : `Klik als deze Pal hier staat voor zijn base-aura (${sp.auraEffect ?? 'SAN Aura'})`
                    : isReq
                      ? 'Breeding Pen gekozen — klik om los te laten'
                      : 'Klik als deze Pal hier staat om te fokken (Breeding Pen)';
                return (
                  <button
                    key={extra}
                    type="button"
                    data-testid={`req-skill-${pal.instanceId}-${extra}`}
                    aria-pressed={isReq}
                    onClick={() => onToggleRequirement(pal.instanceId, extra)}
                    title={tooltip}
                    className={`group min-h-10 sm:min-h-8 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border whitespace-nowrap transition-colors cursor-pointer ${
                      isReq
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] ring-1 ring-[var(--sem-paldium-border)] font-semibold'
                        : 'border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-solid hover:border-[var(--sem-paldium)] hover:bg-[var(--bg-surface-hover)]'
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
                    <WorkIcon role={extra} size={13} />
                    <span>{label}</span>
                  </button>
                );
              })}

            {!showAppliedReplacement && requiredReasons.length > 0 && (
              <button
                type="button"
                data-testid={`clear-req-${pal.instanceId}`}
                onClick={() => onClearRequirements(pal.instanceId)}
                className="min-h-10 sm:min-h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--sem-action-coral)] hover:bg-[var(--sem-negative-soft)] text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                title="Wis gekozen redenen voor deze Pal"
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
              >
                <Sun className="h-3 w-3" style={{ color: 'var(--sem-gold)' }} />
                <span>Overdag</span>
              </span>
            ))}
        </div>
      </div>

      {/* Layer 3: Compact Metric Toggle + Passives */}
      <div className="flex flex-wrap items-center gap-1 min-w-0">
        {displayPal.passives.length === 0 ? (
          <span className="text-[11px] text-[var(--text-muted)] italic">Geen passives</span>
        ) : (
          displayPal.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
        )}
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-tabular text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          title="Toon score-opbouw"
        >
          <span>{compactMetric}</span>
          <Info className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {detailsOpen && (
        <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 space-y-1.5 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
          <div>{fullMetricLine}</div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span>Elementen:</span>
            {sp.elements.slice(0, 2).map((el) => (
              <ElementBadge key={el} element={el} size="xs" showLabel />
            ))}
          </div>
        </div>
      )}

      {/* Layer 4: Compact Swap Chip OR Calm Ghost Easy Upgrade OR Reason Hint */}
      {isPendingReplace && recommendedReplacement && replacementSp ? (
        <div className="mt-auto space-y-1.5">
          <button
            type="button"
            data-testid="free-swap-replace-panel"
            onClick={onInspectSwap}
            className="w-full min-h-10 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--sem-action)] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0 text-xs">
              <span
                className="font-mono-tabular font-semibold uppercase shrink-0"
                style={{ color: 'var(--sem-action)' }}
              >
                {isProtected && isSameSpeciesSwap ? 'Betere kopie' : 'Vervang door'}
              </span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {replacementSp.name}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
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
              <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            </span>
          </button>

          {hasBooks && (
            <div
              className="text-[11px] font-medium flex items-center gap-1"
              style={{ color: 'var(--sem-action)' }}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Huidige Pal heeft Applied Books — opletten bij vervangen</span>
            </div>
          )}
        </div>
      ) : (hasExplicitReason || isProtected) &&
        displayScore.totalScore > 0 &&
        displayScore.missingTraits.length > 0 ? (
        <div className="mt-auto pt-1.5 border-t border-[var(--border-subtle)] flex justify-end">
          <button
            type="button"
            data-testid={`free-upgrade-btn-${displayPal.instanceId}`}
            onClick={() => onUpgrade(displayPal.instanceId, isProtected ? 'same_species' : undefined)}
            className="min-h-8 px-2 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
          >
            <span>{isProtected ? 'Directe upgrade' : 'Easy Upgrade'}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : !hasExplicitReason && !isProtected && !showAppliedReplacement ? (
        <div className="mt-auto pt-1.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
          Kies een taak hierboven voor swaps &amp; breed-upgrades
        </div>
      ) : null}
    </div>
  );
};
