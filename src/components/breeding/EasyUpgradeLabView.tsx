import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Compass,
  Crown,
  Egg,
  MapPin,
  Moon,
  Pin,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  getRanchDropLabel,
  resolvePassive,
  resolveSpecies,
  WORK_TYPE_SHORT_LABELS,
} from '../../data/registry';
import { formatRoiGain } from '../../utils/formatters';
import { CoordPill, TraitPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import { ElementBadge, WorkIcon } from '../common/PalworldIcons';
import { CatchZoneSelectorModal } from './CatchZoneSelectorModal';
import { createPenFromUpgradeOpportunity } from '../../engines/activePens';
import type {
  CatchSourceInfo,
  EasyUpgradeOpportunity,
  GlobalOptimizationResult,
  ParsedPal,
  UpgradeGoalProfile,
} from '../../types/palworld';

interface EasyUpgradeLabViewProps {
  upgrades: EasyUpgradeOpportunity[];
  ownedPals?: ParsedPal[];
  effectiveGoalProfile: UpgradeGoalProfile;
  hasAnyBaseRainbowTrait: boolean;
  optimization?: GlobalOptimizationResult | null;
}

export const EasyUpgradeLabView: React.FC<EasyUpgradeLabViewProps> = ({
  upgrades,
  ownedPals = [],
  effectiveGoalProfile,
  optimization,
}) => {
  const bases = useAppStore((s) => s.bases);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setBaseSubTab = useAppStore((s) => s.setBaseSubTab);
  const setSelectedBaseId = useAppStore((s) => s.setSelectedBaseId);
  const upgradeModeTab = useAppStore((s) => s.upgradeModeTab);
  const setUpgradeModeTab = useAppStore((s) => s.setUpgradeModeTab);
  const setUpgradeGoalProfile = useAppStore((s) => s.setUpgradeGoalProfile);
  const selectedUpgradePalId = useAppStore((s) => s.selectedUpgradePalId);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);
  const surgery = useAppStore((s) => s.surgery);
  const pinnedUpgradeIds = useAppStore((s) => s.pinnedUpgradeIds);
  const togglePinnedUpgrade = useAppStore((s) => s.togglePinnedUpgrade);
  const comfortableZoneIds = useAppStore((s) => s.comfortableZoneIds);

  const [baseFilter, setBaseFilter] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [catchZonesModalOpen, setCatchZonesModalOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!optionsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (optionsRef.current && !optionsRef.current.contains(e.target as Node)) {
        setOptionsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOptionsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [optionsOpen]);

  const ownedSpeciesIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of ownedPals) {
      set.add(resolveSpecies(p.speciesId).id);
    }
    return set;
  }, [ownedPals]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileInspectorOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleSelectOpportunity = (palInstanceId: string) => {
    openUpgradeForPal(palInstanceId);
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1023px)').matches) {
      setMobileInspectorOpen(true);
    }
  };

  const effectiveBaseFilter =
    baseFilter === 'all' || bases.some((b) => b.id === baseFilter) ? baseFilter : 'all';

  const pinnedCountInView = useMemo(
    () => upgrades.filter((u) => pinnedUpgradeIds.includes(u.id)).length,
    [upgrades, pinnedUpgradeIds],
  );

  const filteredUpgrades = useMemo(() => {
    return upgrades.filter((u) => {
      if (effectiveBaseFilter !== 'all' && u.baseId !== effectiveBaseFilter) return false;
      if (onlyFavorites && !pinnedUpgradeIds.includes(u.id)) return false;
      return true;
    });
  }, [upgrades, effectiveBaseFilter, onlyFavorites, pinnedUpgradeIds]);

  const activeOpp =
    filteredUpgrades.find((u) => u.currentPal.instanceId === selectedUpgradePalId) ??
    filteredUpgrades[0] ??
    null;

  const activeFiltersCount =
    (effectiveBaseFilter !== 'all' ? 1 : 0) + (onlyFavorites ? 1 : 0);

  const activeBaseLabel =
    effectiveBaseFilter === 'all'
      ? `Alle bases (${upgrades.length})`
      : bases.find((b) => b.id === effectiveBaseFilter)?.name ?? `Alle bases (${upgrades.length})`;

  const unconfiguredWorkersCount = useMemo(() => {
    if (!optimization) return 0;
    let count = 0;
    for (const b of optimization.bases) {
      if (effectiveBaseFilter !== 'all' && b.baseId !== effectiveBaseFilter) continue;
      for (const fw of b.freeActiveWorkers) {
        if (!fw.hasExplicitReason && !fw.isProtected) count += 1;
      }
    }
    return count;
  }, [optimization, effectiveBaseFilter]);

  const handleGoConfigureReasons = () => {
    if (effectiveBaseFilter !== 'all') {
      setSelectedBaseId(effectiveBaseFilter);
    }
    setBaseSubTab('bases');
    setActiveTab('bases');
  };

  return (
    <div className="space-y-4" data-testid="easy-upgrade-lab-view">
      {/* Slim Single Control Toolbar: Neutral Mode Switcher + Catch Zones + Filters & Opties Popover */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2">
        {/* Mode Switcher (Neutral surface contrast — leaves amber exclusively for primary CTA) */}
        <div
          className="grid grid-cols-2 sm:inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 gap-1 w-full sm:w-auto"
          role="tablist"
          aria-label="Upgrade modus"
        >
          <button
            type="button"
            role="tab"
            aria-selected={upgradeModeTab === 'same_species'}
            data-testid="upgrade-mode-same"
            onClick={() => setUpgradeModeTab('same_species')}
            className={`min-h-10 sm:min-h-9 px-3 rounded-md border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              upgradeModeTab === 'same_species'
                ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Huidige soort
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={upgradeModeTab === 'better_species'}
            data-testid="upgrade-mode-better"
            onClick={() => setUpgradeModeTab('better_species')}
            className={`min-h-10 sm:min-h-9 px-3 rounded-md border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              upgradeModeTab === 'better_species'
                ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Betere soort
          </button>
        </div>

        {/* Right Controls: Catch Zones + Filters & Opties Popover */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] sm:flex items-center gap-2 w-full sm:w-auto sm:justify-end">
          <button
            type="button"
            data-testid="open-catch-zones-btn"
            aria-pressed={comfortableZoneIds.length > 0}
            onClick={() => setCatchZonesModalOpen(true)}
            className={`min-h-10 sm:min-h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-mono-tabular font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              comfortableZoneIds.length > 0
                ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>
              Vangzones{comfortableZoneIds.length > 0 ? ` (${comfortableZoneIds.length})` : ''}
            </span>
          </button>

          <div ref={optionsRef} className="relative min-w-0">
            <button
              type="button"
              data-testid="mobile-lab-filters-toggle"
              aria-expanded={optionsOpen}
              aria-haspopup="dialog"
              onClick={() => setOptionsOpen((v) => !v)}
              className={`w-full sm:w-auto min-w-0 min-h-10 sm:min-h-9 px-2.5 sm:px-3 rounded-lg border text-xs font-mono-tabular inline-flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer transition-colors ${
                optionsOpen || activeFiltersCount > 0
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="shrink-0">
                {effectiveGoalProfile === 'achievable_now' ? 'Haalbaar Nu' : 'Endgame BiS'}
              </span>
              <span className="text-[var(--text-muted)] shrink-0">·</span>
              <span className="truncate">{activeBaseLabel}</span>
            </button>

            {optionsOpen && (
              <div
                role="dialog"
                aria-label="Easy Upgrade filters en opties"
                data-testid="easy-upgrade-options-popover"
                className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-3.5 space-y-3.5 z-40"
              >
                {/* Goal Profile */}
                <div className="space-y-1.5">
                  <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Doelprofiel
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1.5"
                    role="group"
                    aria-label="Doelprofiel"
                  >
                    <button
                      type="button"
                      data-testid="goal-profile-achievable"
                      aria-pressed={effectiveGoalProfile === 'achievable_now'}
                      onClick={() => setUpgradeGoalProfile('achievable_now')}
                      className={`min-h-10 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        effectiveGoalProfile === 'achievable_now'
                          ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>Haalbaar Nu</span>
                    </button>
                    <button
                      type="button"
                      data-testid="goal-profile-endgame"
                      aria-pressed={effectiveGoalProfile === 'endgame_bis'}
                      onClick={() => setUpgradeGoalProfile('endgame_bis')}
                      className={`min-h-10 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        effectiveGoalProfile === 'endgame_bis'
                          ? 'border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Endgame BiS</span>
                    </button>
                  </div>
                </div>

                {/* Base Filter */}
                <div className="space-y-1.5">
                  <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Filter op base
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBaseFilter('all')}
                      className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular cursor-pointer ${
                        effectiveBaseFilter === 'all'
                          ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      Alle ({upgrades.length})
                    </button>
                    {bases.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBaseFilter(b.id)}
                        className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular cursor-pointer ${
                          effectiveBaseFilter === b.id
                            ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Favorites Filter */}
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="filter-pinned-upgrades"
                      checked={onlyFavorites}
                      onChange={(e) => setOnlyFavorites(e.target.checked)}
                      className="h-4 w-4 accent-[var(--sem-gold)] cursor-pointer"
                    />
                    <Bookmark className="h-3.5 w-3.5 text-[var(--sem-gold)]" aria-hidden="true" />
                    <span>Alleen favorieten ({pinnedCountInView})</span>
                  </label>
                </div>

                {/* Subtle status note pointing to global Wereldregels */}
                <div className="pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  Surgery Table staat nu{' '}
                  <strong className="text-[var(--text-primary)]">
                    {surgery.enabled ? 'AAN' : 'UIT'}
                  </strong>{' '}
                  — aanpasbaar via <strong>Regels</strong> in de bovenbalk.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Master-Detail Split */}
      {filteredUpgrades.length === 0 ? (
        <div
          data-testid="upgrade-empty-state"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3"
        >
          <CheckCircle2 className="h-8 w-8 mx-auto text-[var(--sem-optimal)]" />
          <div className="font-display font-semibold text-base text-[var(--text-primary)]">
            {onlyFavorites
              ? 'Geen favoriete upgrades in deze selectie'
              : unconfiguredWorkersCount > 0 && upgrades.length === 0
                ? 'Geef eerst per Pal aan waarom hij in je base staat'
                : effectiveGoalProfile === 'achievable_now'
                  ? 'Geen direct uitvoerbare upgrades in Haalbaar Nu'
                  : 'Geen grote upgrades meer open voor deze selectie'}
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            {onlyFavorites
              ? 'Pin een upgrade-route als favoriet in de Inspector of zet het favorietenfilter uit.'
              : unconfiguredWorkersCount > 0 && upgrades.length === 0
                ? `Nog ${unconfiguredWorkersCount} actieve ${unconfiguredWorkersCount === 1 ? 'Pal heeft' : 'Pals hebben'} geen gekozen reden. Klik op Bases & Werkers aan waarvoor ze er staan (werkskill, Ranch-drop of Breeding) voor gerichte breed-upgrades.`
                : effectiveGoalProfile === 'achievable_now'
                  ? surgery.enabled
                    ? 'Geen 1- of 2-staps upgrades uit je eigen Palbox met voldoende output-winst. Bekijk Endgame BiS of kies extra Vangzones.'
                    : 'Met Pal Surgery Table UIT zijn er geen direct fokbare routes. Bekijk Endgame BiS, kies Vangzones of zet Surgery AAN via Regels.'
                  : 'Je huidige base-workers zitten al dicht tegen het maximum voor hun rol.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!onlyFavorites && unconfiguredWorkersCount > 0 && (
              <button
                type="button"
                data-testid="empty-go-base-command"
                onClick={handleGoConfigureReasons}
                className="min-h-10 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
              >
                <Compass className="h-3.5 w-3.5" /> Taken kiezen op Base Command ({unconfiguredWorkersCount})
              </button>
            )}
            {onlyFavorites && (
              <button
                type="button"
                onClick={() => setOnlyFavorites(false)}
                className="min-h-10 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
              >
                Toon alle upgrades
              </button>
            )}
            {!onlyFavorites && effectiveGoalProfile === 'achievable_now' && comfortableZoneIds.length === 0 && (
              <button
                type="button"
                data-testid="empty-open-catch-zones"
                onClick={() => setCatchZonesModalOpen(true)}
                className="min-h-10 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
              >
                <MapPin className="h-3.5 w-3.5" /> Vangzones kiezen
              </button>
            )}
            {!onlyFavorites && effectiveGoalProfile === 'achievable_now' && (
              <button
                type="button"
                data-testid="empty-switch-endgame"
                onClick={() => setUpgradeGoalProfile('endgame_bis')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Bekijk Endgame BiS
              </button>
            )}
            {!onlyFavorites && upgradeModeTab === 'same_species' && (
              <button
                type="button"
                data-testid="empty-switch-better"
                onClick={() => setUpgradeModeTab('better_species')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" /> Betere soort
              </button>
            )}
            {effectiveBaseFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBaseFilter('all')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] text-xs font-medium cursor-pointer"
              >
                Alle bases ({upgrades.length})
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Calm ROI-Ranked List (Bookmark moved to Inspector Header!) */}
          <div className="lg:col-span-5 space-y-2" data-testid="upgrade-roi-list">
            {filteredUpgrades.map((opp) => {
              const isSelected = activeOpp?.id === opp.id;
              const curSp = resolveSpecies(opp.currentPal.speciesId);
              const isPinned = pinnedUpgradeIds.includes(opp.id);
              const isSpeciesUpgrade = opp.targetSpeciesId !== opp.currentPal.speciesId;
              const conciseRole = opp.roleLabel.includes(' · ')
                ? opp.roleLabel.split(' · ').slice(1).join(' · ')
                : opp.roleLabel;

              return (
                <button
                  key={opp.id}
                  type="button"
                  data-testid={`upgrade-row-${opp.currentPal.instanceId}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectOpportunity(opp.currentPal.instanceId)}
                  className={`w-full text-left rounded-xl border p-3 cursor-pointer space-y-2 transition-colors ${
                    isSelected
                      ? 'border-[var(--text-primary)] bg-[var(--bg-surface)] shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <RouteBadge opp={opp} />
                      {isPinned && (
                        <Bookmark
                          className="h-3.5 w-3.5 text-[var(--sem-gold)] fill-current"
                          aria-label="Favoriet"
                        />
                      )}
                    </div>
                    <span
                      className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--sem-optimal-soft)',
                        color: 'var(--sem-optimal)',
                      }}
                    >
                      {formatRoiGain(opp.roiGainPct, 'ROI')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1 shrink-0">
                      <PalAvatar
                        speciesId={opp.currentPal.speciesId}
                        size="sm"
                        isAlpha={opp.currentPal.isAlpha}
                        isLucky={opp.currentPal.isLucky}
                      />
                      {isSpeciesUpgrade && (
                        <>
                          <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <PalAvatar speciesId={opp.targetSpeciesId} size="sm" />
                        </>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap text-sm font-semibold text-[var(--text-primary)]">
                        <span>{curSp.name}</span>
                        {opp.currentPal.nickname && (
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            &ldquo;{opp.currentPal.nickname}&rdquo;
                          </span>
                        )}
                        {isSpeciesUpgrade && (
                          <>
                            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            <span style={{ color: 'var(--sem-optimal)' }}>
                              {opp.targetSpeciesName}
                            </span>
                          </>
                        )}
                        {opp.hasAppliedBooksWarning && (
                          <span
                            className="inline-flex items-center gap-0.5 font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--sem-action-soft)',
                              color: 'var(--sem-action)',
                            }}
                          >
                            <AlertTriangle className="h-3 w-3" /> Books
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-mono-tabular text-[var(--text-secondary)] flex items-center justify-between gap-x-2 gap-y-1 flex-wrap mt-1">
                        <span className="truncate max-w-full">
                          {opp.baseName} · {conciseRole}
                        </span>
                        {opp.suitabilityJumpLabel ? (
                          (() => {
                            const hasPrimaryDowngrade = Boolean(
                              opp.targetSuitabilities?.some(
                                (s) =>
                                  s.isPrimaryRole &&
                                  s.prevLevel !== undefined &&
                                  s.effectiveLevel < s.prevLevel,
                              ),
                            );
                            return (
                              <span
                                data-testid="card-suitability-jump"
                                className="inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded max-w-full"
                                style={
                                  hasPrimaryDowngrade
                                    ? {
                                        backgroundColor: 'var(--sem-action-soft)',
                                        color: 'var(--sem-action)',
                                      }
                                    : {
                                        backgroundColor: 'var(--sem-optimal-soft)',
                                        color: 'var(--sem-optimal)',
                                      }
                                }
                              >
                                <WorkIcon role={opp.role} size={12} />
                                <span className="truncate">{opp.suitabilityJumpLabel}</span>
                              </span>
                            );
                          })()
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)] shrink-0">
                            <WorkIcon role={opp.role} size={12} />
                            {opp.currentScore.badges[0]}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
            {!onlyFavorites && unconfiguredWorkersCount > 0 && (
              <div
                data-testid="unconfigured-workers-footnote"
                className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]"
              >
                <span>
                  {unconfiguredWorkersCount} actieve{' '}
                  {unconfiguredWorkersCount === 1 ? 'Pal heeft' : 'Pals hebben'} nog geen gekozen reden
                </span>
                <button
                  type="button"
                  onClick={handleGoConfigureReasons}
                  className="font-semibold text-[var(--sem-paldium-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Instellen →
                </button>
              </div>
            )}
          </div>

          {/* RIGHT (Desktop >= 1024px): Sticky Easy Upgrade Inspector */}
          {activeOpp && (
            <div
              data-testid="easy-upgrade-inspector"
              className="hidden lg:block lg:col-span-7 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 lg:sticky lg:top-20"
            >
              <UpgradeInspectorBody
                activeOpp={activeOpp}
                isPinned={pinnedUpgradeIds.includes(activeOpp.id)}
                onTogglePin={() => togglePinnedUpgrade(activeOpp.id)}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile / Tablet (< 1024px) Bottom-Sheet Inspector Dialog */}
      <Dialog.Root
        open={mobileInspectorOpen && Boolean(activeOpp)}
        onOpenChange={setMobileInspectorOpen}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="lg:hidden fixed inset-0 z-50 bg-black/65" />
          {activeOpp && (
            <Dialog.Content
              data-testid="mobile-upgrade-inspector"
              className="lg:hidden fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] flex flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
            >
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <Dialog.Title className="font-display font-semibold text-sm text-[var(--text-primary)] truncate">
                    Upgrade Route — {resolveSpecies(activeOpp.currentPal.speciesId).name}
                    {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId
                      ? ` → ${activeOpp.targetSpeciesName}`
                      : ''}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    Gedetailleerde breeding- en surgery-stappen voor deze worker
                  </Dialog.Description>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={
                      pinnedUpgradeIds.includes(activeOpp.id)
                        ? 'Verwijder uit favorieten'
                        : 'Bewaar als favoriet'
                    }
                    aria-pressed={pinnedUpgradeIds.includes(activeOpp.id)}
                    onClick={() => togglePinnedUpgrade(activeOpp.id)}
                    className={`min-h-9 min-w-9 rounded-md border inline-flex items-center justify-center cursor-pointer ${
                      pinnedUpgradeIds.includes(activeOpp.id)
                        ? 'border-[var(--sem-gold-border)] bg-[var(--sem-gold-soft)] text-[var(--sem-gold)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      data-testid="close-mobile-inspector"
                      aria-label="Sluit Upgrade Inspector"
                      className="min-h-9 min-w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </Dialog.Close>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
                <UpgradeInspectorBody
                  activeOpp={activeOpp}
                  isPinned={pinnedUpgradeIds.includes(activeOpp.id)}
                  onTogglePin={() => togglePinnedUpgrade(activeOpp.id)}
                  compactMobileHeader
                />
              </div>
            </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>

      {/* Comfortable Catch Zones Selector Modal */}
      <CatchZoneSelectorModal
        open={catchZonesModalOpen}
        onOpenChange={setCatchZonesModalOpen}
        ownedSpeciesIds={ownedSpeciesIds}
      />
    </div>
  );
};

const UpgradeInspectorBody: React.FC<{
  activeOpp: EasyUpgradeOpportunity;
  isPinned: boolean;
  onTogglePin: () => void;
  compactMobileHeader?: boolean;
}> = ({ activeOpp, isPinned, onTogglePin, compactMobileHeader = false }) => {
  const addActivePen = useAppStore((s) => s.addActivePen);
  const openActivePen = useAppStore((s) => s.openActivePen);
  const snapshotPals = useAppStore((s) => s.snapshot?.pals ?? []);
  const targetSp = resolveSpecies(activeOpp.targetSpeciesId);
  const targetHasNocturnal = activeOpp.targetTraits.some((tid) => resolvePassive(tid).isNocturnal);
  const targetUptimeLabel = targetSp.isDark
    ? 'Dark 24/7'
    : targetHasNocturnal
      ? '24/7 Nocturnal'
      : 'Overdag';
  const isRanchRole =
    activeOpp.role === 'farming' ||
    activeOpp.role === 'ranch_specific' ||
    Boolean(
      activeOpp.currentSuitabilities?.some((s) => s.isPrimaryRole && s.workType === 'farming'),
    );
  const curRanchDrop = isRanchRole ? getRanchDropLabel(activeOpp.currentPal.speciesId) : undefined;
  const tgtRanchDrop = isRanchRole ? getRanchDropLabel(activeOpp.targetSpeciesId) : undefined;

  return (
    <>
      {/* Inspector Header */}
      {compactMobileHeader ? (
        <div className="space-y-1.5 pb-2.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1 shrink-0">
                <PalAvatar
                  speciesId={activeOpp.currentPal.speciesId}
                  size="sm"
                  isAlpha={activeOpp.currentPal.isAlpha}
                  isLucky={activeOpp.currentPal.isLucky}
                />
                {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId && (
                  <>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <PalAvatar speciesId={activeOpp.targetSpeciesId} size="sm" />
                  </>
                )}
              </div>
              <span className="inline-flex items-center gap-0.5 shrink-0">
                {targetSp.elements.map((el) => (
                  <ElementBadge key={el} element={el} size="xs" />
                ))}
              </span>
            </div>

            <div className="text-right shrink-0">
              <div
                className="leading-tight whitespace-nowrap inline-flex items-baseline gap-1"
                style={{ color: 'var(--sem-optimal)' }}
              >
                <span className="font-mono-tabular text-base font-bold">
                  {formatRoiGain(activeOpp.roiGainPct)}
                </span>
                <span className="font-sans text-xs font-semibold">output</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs min-w-0">
            <div className="inline-flex items-center gap-1 text-[var(--text-secondary)] min-w-0">
              <WorkIcon role={activeOpp.role} size={12} />
              <span className="truncate">{activeOpp.roleLabel}</span>
            </div>
            <span
              data-testid="mobile-inspector-location"
              className="font-mono-tabular text-[11px] text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              {activeOpp.currentPal.location.label}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <PalAvatar
                speciesId={activeOpp.currentPal.speciesId}
                size="md"
                isAlpha={activeOpp.currentPal.isAlpha}
                isLucky={activeOpp.currentPal.isLucky}
              />
              {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId && (
                <>
                  <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
                  <PalAvatar speciesId={activeOpp.targetSpeciesId} size="md" />
                </>
              )}
            </div>

            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold flex items-center gap-2 flex-wrap">
                <span>{resolveSpecies(activeOpp.currentPal.speciesId).name}</span>
                {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId && (
                  <>
                    <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
                    <span style={{ color: 'var(--sem-optimal)' }}>
                      {activeOpp.targetSpeciesName}
                    </span>
                  </>
                )}
              </h2>
              <div className="flex items-center gap-1.5 flex-wrap text-xs text-[var(--text-secondary)] mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <WorkIcon role={activeOpp.role} size={13} />
                  <span>
                    {activeOpp.baseName} · {activeOpp.roleLabel} · {activeOpp.currentPal.location.label}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <div
                className="font-mono-tabular text-base font-bold whitespace-nowrap"
                style={{ color: 'var(--sem-optimal)' }}
              >
                {formatRoiGain(activeOpp.roiGainPct, 'output')}
              </div>
              <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                {activeOpp.currentScore.totalScore.toFixed(1)} → {activeOpp.projectedScore.toFixed(1)}
              </div>
            </div>
            <button
              type="button"
              data-testid="inspector-bookmark-btn"
              aria-label={isPinned ? 'Verwijder uit favorieten' : 'Bewaar als favoriet'}
              title={isPinned ? 'Verwijder uit favorieten' : 'Bewaar als favoriet'}
              aria-pressed={isPinned}
              onClick={onTogglePin}
              className={`min-h-10 min-w-10 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                isPinned
                  ? 'border-[var(--sem-gold-border)] bg-[var(--sem-gold-soft)] text-[var(--sem-gold)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bookmark className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Current vs Target Comparison */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${compactMobileHeader ? 'gap-2.5' : 'gap-3'}`}>
        <div
          data-testid="inspector-current-worker"
          className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] ${
            compactMobileHeader ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--text-muted)]">
            <span>HUIDIGE WORKER</span>
            <span>
              Lv.{activeOpp.currentPal.level} · ★{activeOpp.currentPal.condenseRank}
            </span>
          </div>

          <div className="space-y-1.5" data-testid="inspector-current-suitabilities">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Werkskills
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeOpp.currentSuitabilities && activeOpp.currentSuitabilities.length > 0 ? (
                activeOpp.currentSuitabilities.map((s) => (
                  <span
                    key={s.workType}
                    className={`inline-flex items-center gap-1 font-mono-tabular text-[11px] px-2 py-0.5 rounded border ${
                      s.isPrimaryRole
                        ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)]'
                    }`}
                  >
                    <WorkIcon role={s.workType} size={12} />
                    <span>
                      {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.effectiveLevel}
                      {s.workType === 'farming' && curRanchDrop ? ` · ${curRanchDrop}` : ''}
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-[var(--text-muted)] italic">
                  {activeOpp.currentScore.badges[0] ?? 'Geen werkskills'}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Passives
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeOpp.currentPal.passives.length === 0 ? (
                <span className="text-xs text-[var(--text-muted)] italic">Geen passives</span>
              ) : (
                activeOpp.currentPal.passives.map((pid, idx) => (
                  <TraitPill key={`${pid}-${idx}`} passiveId={pid} />
                ))
              )}
            </div>
          </div>
        </div>

        <div
          data-testid="inspector-target-build"
          className={`rounded-lg border border-[var(--sem-optimal-border)] bg-[var(--bg-surface-elevated)] ${
            compactMobileHeader ? 'p-3 space-y-2' : 'p-3.5 space-y-2.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
            <span style={{ color: 'var(--sem-optimal)' }} className="font-semibold truncate">
              DOEL BUILD ({activeOpp.targetSpeciesName})
            </span>
            <span className="text-[var(--text-muted)] shrink-0">{targetUptimeLabel}</span>
          </div>

          <div className="space-y-1.5" data-testid="inspector-target-suitabilities">
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Werkskills
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeOpp.targetSuitabilities && activeOpp.targetSuitabilities.length > 0 ? (
                activeOpp.targetSuitabilities.map((s) => {
                  const isPrimaryJumpUp =
                    s.isPrimaryRole && s.prevLevel !== undefined && s.effectiveLevel > s.prevLevel;
                  const isPrimaryJumpDown =
                    s.isPrimaryRole && s.prevLevel !== undefined && s.effectiveLevel < s.prevLevel;
                  const ranchSuffix =
                    s.workType === 'farming' && tgtRanchDrop ? ` · ${tgtRanchDrop}` : '';

                  if (isPrimaryJumpUp) {
                    return (
                      <span
                        key={s.workType}
                        data-testid={`target-suit-jump-${s.workType}`}
                        className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
                        style={{
                          backgroundColor: 'var(--sem-optimal-soft)',
                          borderColor: 'var(--sem-optimal-border)',
                          color: 'var(--sem-optimal)',
                        }}
                      >
                        <WorkIcon role={s.workType} size={12} />
                        <span>
                          {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.prevLevel} → Lv{' '}
                          {s.effectiveLevel}
                          {ranchSuffix}
                        </span>
                      </span>
                    );
                  }
                  if (isPrimaryJumpDown) {
                    return (
                      <span
                        key={s.workType}
                        data-testid={`target-suit-jump-${s.workType}`}
                        className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
                        style={{
                          backgroundColor: 'var(--sem-action-soft)',
                          borderColor: 'var(--sem-action-border)',
                          color: 'var(--sem-action)',
                        }}
                      >
                        <WorkIcon role={s.workType} size={12} />
                        <span>
                          {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.prevLevel} → Lv{' '}
                          {s.effectiveLevel}
                          {ranchSuffix}
                        </span>
                      </span>
                    );
                  }

                  return (
                    <span
                      key={s.workType}
                      className={`inline-flex items-center gap-1 font-mono-tabular text-[11px] px-2 py-0.5 rounded border ${
                        s.isPrimaryRole
                          ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)]'
                      }`}
                    >
                      <WorkIcon role={s.workType} size={12} />
                      <span>
                        {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.effectiveLevel}
                        {ranchSuffix}
                      </span>
                    </span>
                  );
                })
              ) : (
                <span className="text-xs text-[var(--text-muted)] italic">
                  {activeOpp.currentScore.badges[0] ?? 'Geen werkskills'}
                </span>
              )}
            </div>
          </div>

          <div
            data-testid="inspector-target-passives"
            className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]"
          >
            <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Doel Passives
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeOpp.targetTraits.length > 0 ? (
                activeOpp.targetTraits.map((tid) => (
                  <TraitPill
                    key={tid}
                    passiveId={tid}
                    highlightMissing={activeOpp.missingFromCollectionTraits.includes(tid)}
                  />
                ))
              ) : (
                <span className="text-xs text-[var(--text-secondary)] italic">
                  Pure soort-upgrade · geen extra passives vereist
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* EXECUTION PIPELINE with Single Primary Action (Zet in Pen) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Uitvoeringsroute
          </div>
          {activeOpp.steps.length > 0 && (
            <button
              type="button"
              data-testid="upgrade-pin-to-pen-btn"
              onClick={() => {
                const pen = createPenFromUpgradeOpportunity(activeOpp, snapshotPals);
                if (pen) {
                  addActivePen(pen);
                  openActivePen(pen.id);
                }
              }}
              className="min-h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--sem-accent)',
                color: 'var(--sem-accent-fg)',
              }}
            >
              <Pin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Zet in Pen</span>
            </button>
          )}
        </div>

        {/* Instant Surgery Box */}
        {activeOpp.routeType === 'instant_surgery' && (
          <div
            data-testid="instant-surgery-callout"
            className="rounded-lg border p-3.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--sem-optimal-soft)',
              borderColor: 'var(--sem-optimal-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="font-display font-semibold text-sm inline-flex items-center gap-1.5"
                style={{ color: 'var(--sem-optimal)' }}
              >
                <Zap className="h-4 w-4" /> Directe Pal Surgery Table Fix (0 eieren)
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--sem-optimal-border)] text-[var(--sem-optimal)]">
                ~20 SEC
              </span>
            </div>
            <p className="text-xs text-[var(--text-primary)] leading-relaxed">
              Implanteer direct op de <strong>Pal Surgery Table</strong>:{' '}
              <strong>
                {activeOpp.surgeryTraitsToApply
                  .map((id) => resolvePassive(id).name)
                  .join(' + ') || 'Geen extra traits nodig'}
              </strong>
              . Behoudt 100% van je ★-sterren en Applied Books.
            </p>
          </div>
        )}

        {/* Direct Catch Box */}
        {activeOpp.catchSource &&
          (activeOpp.routeType === 'direct_catch' ||
            activeOpp.routeType === 'direct_catch_plus_surgery') && (
            <div className="space-y-2.5">
              <div
                data-testid="direct-catch-callout"
                className="rounded-lg border p-3.5 space-y-2"
                style={{
                  backgroundColor: 'var(--sem-paldium-soft)',
                  borderColor: 'var(--sem-paldium-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-display font-semibold text-sm inline-flex items-center gap-2 text-[var(--sem-paldium-text)]">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>Stap 1: Vang {activeOpp.targetSpeciesName}</span>
                    <PalAvatar speciesId={activeOpp.targetSpeciesId} size="xs" />
                  </div>
                  <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--sem-paldium-border)] text-[var(--sem-paldium-text)]">
                    0 EIEREN
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono-tabular text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold">
                    {activeOpp.catchSource.zoneName}
                    {activeOpp.catchSource.areaHint ? ` · ${activeOpp.catchSource.areaHint}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {activeOpp.catchSource.minLevel === activeOpp.catchSource.maxLevel
                      ? `Lv ${activeOpp.catchSource.minLevel}`
                      : `Lv ${activeOpp.catchSource.minLevel}–${activeOpp.catchSource.maxLevel}`}
                  </span>
                  {activeOpp.catchSource.kind === 'alpha' && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold"
                      style={{
                        backgroundColor: 'var(--sem-gold-soft)',
                        color: 'var(--sem-gold)',
                      }}
                    >
                      <Crown className="h-3 w-3" /> Alpha Boss
                    </span>
                  )}
                  {activeOpp.catchSource.availability === 'night' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                      <Moon className="h-3 w-3" /> Alleen &apos;s nachts
                    </span>
                  )}
                  {activeOpp.catchSource.availability === 'day' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                      <Sun className="h-3 w-3" /> Alleen overdag
                    </span>
                  )}
                  {activeOpp.catchSource.mapCoords && (
                    <CoordPill
                      label={`(${activeOpp.catchSource.mapCoords.x}, ${activeOpp.catchSource.mapCoords.y})`}
                      size="sm"
                    />
                  )}
                </div>
              </div>

              {activeOpp.surgeryTraitsToApply.length > 0 && (
                <div
                  className="rounded-lg border p-3 flex items-start gap-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--sem-optimal-soft)',
                    borderColor: 'var(--sem-optimal-border)',
                  }}
                >
                  <Wrench
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: 'var(--sem-optimal)' }}
                  />
                  <div>
                    <span className="font-semibold" style={{ color: 'var(--sem-optimal)' }}>
                      Stap 2 · Surgery Finish:
                    </span>{' '}
                    implanteer{' '}
                    <strong>
                      {activeOpp.surgeryTraitsToApply
                        .map((id) => resolvePassive(id).name)
                        .join(', ')}
                    </strong>
                    .
                  </div>
                </div>
              )}
            </div>
          )}

        {/* Breeding Steps */}
        {activeOpp.steps.length > 0 && (
          <div className="space-y-2.5">
            {activeOpp.steps.map((step) => (
              <div
                key={step.stepNumber}
                data-testid={`breeding-step-${step.stepNumber}`}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-display font-semibold text-sm inline-flex items-center gap-2 text-[var(--text-primary)]">
                    <Egg className="h-4 w-4 text-[var(--text-secondary)]" />
                    <span>
                      Stap {step.stepNumber}: Fok{' '}
                      <span style={{ color: 'var(--sem-optimal)' }}>{step.resultSpeciesName}</span>
                    </span>
                    <PalAvatar speciesId={step.resultSpeciesId} size="xs" />
                  </div>

                  <div className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                    {step.isUniqueCombo && (
                      <span className="px-2 py-0.5 rounded bg-[var(--sem-gold-soft)] text-[var(--sem-gold)] font-semibold">
                        Uniek
                      </span>
                    )}
                    <span className="text-[var(--text-muted)]">
                      {step.junkTraitCount === 0
                        ? '0 stoor-traits'
                        : `${step.junkTraitCount} stoor-trait${step.junkTraitCount === 1 ? '' : 's'}`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ParentCard parent={step.parentA} slotLabel="Ouder A" />
                  <ParentCard parent={step.parentB} slotLabel="Ouder B" />
                </div>

                <div
                  data-testid={`breeding-step-goal-${step.stepNumber}`}
                  className="text-xs font-mono-tabular text-[var(--text-secondary)] flex items-center gap-1.5 flex-wrap"
                >
                  <span>Zoek nakomeling met:</span>
                  {step.targetTraitsOnChild.length > 0 ? (
                    step.targetTraitsOnChild.map((tid) => (
                      <TraitPill key={tid} passiveId={tid} compact />
                    ))
                  ) : (
                    <span className="text-[var(--text-primary)]">
                      {step.stepNumber === 1 && activeOpp.steps.length === 2
                        ? `${step.resultSpeciesName} (tegenovergesteld geslacht voor Stap 2)`
                        : activeOpp.surgeryTraitsToApply.length > 0
                          ? `${step.resultSpeciesName} (schoon voor Surgery Finish)`
                          : `${step.resultSpeciesName} (soort-upgrade)`}
                    </span>
                  )}
                </div>

                {step.genderCheck === 'same_gender_needs_reverser' && (
                  <div className="text-xs px-3 py-1.5 rounded border border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] text-[var(--sem-action)] inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Zelfde geslacht — gebruik een <strong>Pal Reverser</strong> (♂↔♀).
                    </span>
                  </div>
                )}
              </div>
            ))}

            {activeOpp.surgeryTraitsToApply.length > 0 && (
              <div
                className="rounded-lg border p-3 flex items-start gap-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  borderColor: 'var(--sem-optimal-border)',
                }}
              >
                <Wrench
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--sem-optimal)' }}
                />
                <div>
                  <span className="font-semibold" style={{ color: 'var(--sem-optimal)' }}>
                    Stap {activeOpp.steps.length + 1} · Surgery Table Finish:
                  </span>{' '}
                  implanteer na het uitbroeden{' '}
                  <strong>
                    {activeOpp.surgeryTraitsToApply
                      .map((id) => resolvePassive(id).name)
                      .join(', ')}
                  </strong>
                  .
                </div>
              </div>
            )}
          </div>
        )}

        {activeOpp.missingTraitTip && (
          <div className="rounded-lg border border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] p-3 text-xs text-[var(--text-primary)] leading-relaxed">
            <div className="font-semibold text-[var(--sem-action)] mb-0.5">
              Ontbrekende schakel in collectie
            </div>
            {activeOpp.missingTraitTip}
          </div>
        )}
      </div>

      {/* Domain Safety Callouts (only rendered when applicable) */}
      {(activeOpp.hasAppliedBooksWarning || activeOpp.canTransferCondenseStars) && (
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          {activeOpp.hasAppliedBooksWarning && (
            <div
              data-testid="applied-books-warning"
              className="rounded-lg border p-3 flex items-start gap-2 text-xs"
              style={{
                backgroundColor: 'var(--sem-action-soft)',
                borderColor: 'var(--sem-action-border)',
              }}
            >
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5"
                style={{ color: 'var(--sem-action)' }}
              />
              <div className="leading-relaxed">
                <strong style={{ color: 'var(--sem-action)' }}>
                  Applied Books gedetecteerd ({activeOpp.appliedBooksDetail})
                </strong>{' '}
                — gaan verloren bij vervanging. Overweeg eerst Surgery Table op de huidige Pal.
              </div>
            </div>
          )}

          {activeOpp.canTransferCondenseStars && (
            <div
              className="rounded-lg border p-2.5 flex items-center gap-2 text-xs"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                borderColor: 'var(--sem-optimal-border)',
              }}
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--sem-optimal)' }}
              />
              <span>
                <strong style={{ color: 'var(--sem-optimal)' }}>
                  ★{activeOpp.currentPal.condenseRank} blijft behouden:
                </strong>{' '}
                je kunt de oude {activeOpp.targetSpeciesName} 1-op-1 in de nieuwe condensen.
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
};

const RouteBadge: React.FC<{ opp: EasyUpgradeOpportunity }> = ({ opp }) => {
  if (opp.routeType === 'instant_surgery') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
        style={{
          backgroundColor: 'var(--sem-optimal-soft)',
          borderColor: 'var(--sem-optimal-border)',
          color: 'var(--sem-optimal)',
        }}
      >
        <Zap className="h-3 w-3" /> Instant Surgery
      </span>
    );
  }
  if (
    opp.routeType === 'direct_catch' ||
    opp.routeType === 'direct_catch_plus_surgery' ||
    opp.routeType === 'catch_1parent_breed_pure' ||
    opp.routeType === 'catch_1parent_breed_plus_surgery'
  ) {
    const isDirect =
      opp.routeType === 'direct_catch' || opp.routeType === 'direct_catch_plus_surgery';
    const label =
      opp.routeType === 'direct_catch_plus_surgery'
        ? 'Direct Vangen + Surgery'
        : opp.routeType === 'direct_catch'
          ? 'Direct Vangen'
          : opp.routeType === 'catch_1parent_breed_plus_surgery'
            ? 'Vang 1 + Breed + Surgery'
            : 'Vang 1 Ouder + Breed';
    return (
      <span
        data-testid="route-badge-catch"
        className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
        style={{
          backgroundColor: 'var(--sem-paldium-soft)',
          borderColor: 'var(--sem-paldium-border)',
          color: 'var(--sem-paldium-text)',
        }}
      >
        {isDirect ? <MapPin className="h-3 w-3" /> : <Compass className="h-3 w-3" />} {label}
      </span>
    );
  }
  if (opp.routeType === 'missing_trait') {
    const label =
      opp.missingFromCollectionTraits.length > 0 ? 'Trait ontbreekt' : 'Geen fokroute';
    return (
      <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]">
        {label}
      </span>
    );
  }
  const label =
    opp.routeType === 'breed_1step_plus_surgery'
      ? '1-Step Breed + Surgery'
      : opp.routeType === 'breed_2step_plus_surgery'
        ? '2-Step Breed + Surgery'
        : opp.routeType === 'breed_1step_pure'
          ? '1-Step Breed'
          : '2-Step Breed';

  return (
    <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
      <Sparkles className="h-3 w-3 text-[var(--text-secondary)]" /> {label}
    </span>
  );
};

const ParentCard: React.FC<{
  parent:
    | ParsedPal
    | { syntheticFromStep: 1; speciesId: string; speciesName: string; neededTraits: string[] }
    | { wildCatch: CatchSourceInfo };
  slotLabel: string;
}> = ({ parent, slotLabel }) => {
  if ('wildCatch' in parent) {
    const wc = parent.wildCatch;
    return (
      <div
        data-testid="wild-catch-parent-card"
        className="rounded-md border border-dashed p-3 flex items-start gap-2.5"
        style={{
          backgroundColor: 'var(--sem-paldium-soft)',
          borderColor: 'var(--sem-paldium-border)',
        }}
      >
        <PalAvatar speciesId={wc.speciesId} size="sm" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono-tabular text-[10px] uppercase font-semibold text-[var(--sem-paldium-text)] inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {slotLabel} · Wild
            </span>
            {wc.mapCoords && (
              <CoordPill label={`(${wc.mapCoords.x}, ${wc.mapCoords.y})`} size="sm" />
            )}
          </div>

          <div className="font-display font-semibold text-sm text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
            <span className="truncate">{wc.speciesName}</span>
            {wc.neededGender && (
              <span
                data-testid="wild-catch-needed-gender"
                className="font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--sem-paldium-border)] text-[var(--sem-paldium-text)]"
              >
                Vang {wc.neededGender === 'Male' ? '♂' : '♀'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 font-mono-tabular text-[10px]">
            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
              {wc.zoneName}
              {wc.areaHint ? ` · ${wc.areaHint}` : ''}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {wc.minLevel === wc.maxLevel ? `Lv ${wc.minLevel}` : `Lv ${wc.minLevel}–${wc.maxLevel}`}
            </span>
            {wc.kind === 'alpha' && (
              <span
                className="px-1.5 py-0.5 rounded font-semibold"
                style={{ backgroundColor: 'var(--sem-gold-soft)', color: 'var(--sem-gold)' }}
              >
                Alpha
              </span>
            )}
            {wc.availability === 'night' && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                &apos;s nachts
              </span>
            )}
            {wc.availability === 'day' && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                Overdag
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  if ('syntheticFromStep' in parent) {
    return (
      <div className="rounded-md border border-dashed border-[var(--sem-action-border)] bg-[var(--bg-surface)] p-3 flex items-start gap-2.5">
        <PalAvatar speciesId={parent.speciesId} size="sm" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="font-mono-tabular text-[10px] uppercase text-[var(--sem-action)]">
            {slotLabel} · Uitkomst Stap 1
          </div>
          <div className="font-display font-semibold text-sm text-[var(--text-primary)]">
            {parent.speciesName} (ei uit Stap 1)
          </div>
          <div className="flex flex-wrap gap-1">
            {parent.neededTraits.length > 0 ? (
              parent.neededTraits.map((tid) => <TraitPill key={tid} passiveId={tid} compact />)
            ) : (
              <span className="text-[11px] text-[var(--text-muted)] italic">
                Elke schone nakomeling (tegenovergesteld geslacht)
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sp = resolveSpecies(parent.speciesId);
  return (
    <div
      data-testid="breeding-parent-card"
      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex items-start gap-2.5"
    >
      <PalAvatar
        speciesId={parent.speciesId}
        size="sm"
        isAlpha={parent.isAlpha}
        isLucky={parent.isLucky}
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-[10px] uppercase text-[var(--text-muted)]">
            {slotLabel}
          </span>
          <CoordPill label={parent.location.label} size="sm" />
        </div>
        <div className="font-display font-semibold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
          <span className="truncate">{sp.name}</span>
          <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
            {parent.gender === 'Male' ? '♂' : parent.gender === 'Female' ? '♀' : '?'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {parent.passives.length === 0 ? (
            <span className="text-[11px] text-[var(--text-muted)] italic">0 passives (schoon)</span>
          ) : (
            parent.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
          )}
        </div>
      </div>
    </div>
  );
};
