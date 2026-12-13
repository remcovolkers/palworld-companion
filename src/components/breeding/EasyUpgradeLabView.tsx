import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  ParsedPal,
  UpgradeGoalProfile,
} from '../../types/palworld';

interface EasyUpgradeLabViewProps {
  upgrades: EasyUpgradeOpportunity[];
  ownedPals?: ParsedPal[];
  effectiveGoalProfile: UpgradeGoalProfile;
  hasAnyBaseRainbowTrait: boolean;
}

const VENDOR_IMPLANT_OPTIONS = [
  { id: 'CraftSpeed_up2', name: 'Artisan (+50% WS)', vendor: 'Bounty Officer' },
  { id: 'MoveSpeed_up_2', name: 'Runner (+20% Move)', vendor: 'Arena Merchant' },
];

export const EasyUpgradeLabView: React.FC<EasyUpgradeLabViewProps> = ({
  upgrades,
  ownedPals = [],
  effectiveGoalProfile,
  hasAnyBaseRainbowTrait,
}) => {
  const bases = useAppStore((s) => s.bases);
  const upgradeModeTab = useAppStore((s) => s.upgradeModeTab);
  const setUpgradeModeTab = useAppStore((s) => s.setUpgradeModeTab);
  const upgradeGoalProfilePref = useAppStore((s) => s.upgradeGoalProfile);
  const setUpgradeGoalProfile = useAppStore((s) => s.setUpgradeGoalProfile);
  const selectedUpgradePalId = useAppStore((s) => s.selectedUpgradePalId);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);
  const surgery = useAppStore((s) => s.surgery);
  const setSurgeryEnabled = useAppStore((s) => s.setSurgeryEnabled);
  const toggleVendorImplant = useAppStore((s) => s.toggleVendorImplant);
  const pinnedUpgradeIds = useAppStore((s) => s.pinnedUpgradeIds);
  const togglePinnedUpgrade = useAppStore((s) => s.togglePinnedUpgrade);
  const comfortableZoneIds = useAppStore((s) => s.comfortableZoneIds);

  const [baseFilter, setBaseFilter] = useState<string>('all');
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [catchZonesModalOpen, setCatchZonesModalOpen] = useState(false);

  const ownedSpeciesIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of ownedPals) {
      set.add(resolveSpecies(p.speciesId).id);
    }
    return set;
  }, [ownedPals]);

  // Close mobile inspector drawer automatically if viewport widens to desktop (>= 1024px)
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

  const mobileFiltersSummary = useMemo(() => {
    const activeBaseName =
      effectiveBaseFilter === 'all'
        ? `Alle bases (${upgrades.length})`
        : bases.find((b) => b.id === effectiveBaseFilter)?.name ?? `Alle bases (${upgrades.length})`;
    if (!surgery.enabled) {
      return activeBaseName;
    }
    return effectiveBaseFilter === 'all'
      ? `Bases & Implants (${upgrades.length})`
      : `${activeBaseName} · Implants`;
  }, [effectiveBaseFilter, bases, upgrades.length, surgery.enabled]);

  const filteredUpgrades = useMemo(() => {
    if (effectiveBaseFilter === 'all') return upgrades;
    return upgrades.filter((u) => u.baseId === effectiveBaseFilter);
  }, [upgrades, effectiveBaseFilter]);

  const activeOpp =
    filteredUpgrades.find((u) => u.currentPal.instanceId === selectedUpgradePalId) ??
    filteredUpgrades[0] ??
    null;

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="easy-upgrade-lab-view">
      {/* Header + Mode Switcher + Goal Profile Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Base-Gedreven Breeding &amp; Surgery Optimizer
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Easy Upgrade Mode
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Secondary Goal Profile Switcher: restrained Paldium-tinted pill so primary Amber mode tabs stay focal */}
          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 gap-1"
            role="group"
            aria-label="Doelprofiel"
            title={
              upgradeGoalProfilePref === 'auto'
                ? hasAnyBaseRainbowTrait
                  ? 'Automatisch op Endgame BiS omdat je al Rainbow traits bezit'
                  : 'Automatisch op Haalbaar Nu omdat je nog geen Rainbow base-traits bezit'
                : undefined
            }
          >
            <button
              type="button"
              data-testid="goal-profile-achievable"
              aria-pressed={effectiveGoalProfile === 'achievable_now'}
              onClick={() => setUpgradeGoalProfile('achievable_now')}
              className={`min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                effectiveGoalProfile === 'achievable_now'
                  ? 'bg-[var(--sem-paldium-soft)] border-[var(--sem-paldium-border)] text-[var(--sem-paldium-text)] font-semibold'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
              className={`min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                effectiveGoalProfile === 'endgame_bis'
                  ? 'bg-[var(--sem-paldium-soft)] border-[var(--sem-paldium-border)] text-[var(--sem-paldium-text)] font-semibold'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Endgame BiS</span>
            </button>
          </div>

          {/* Primary Upgrade Modes */}
          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 gap-1"
            role="tablist"
            aria-label="Upgrade modus"
          >
            <button
              type="button"
              role="tab"
              aria-selected={upgradeModeTab === 'same_species'}
              data-testid="upgrade-mode-same"
              onClick={() => setUpgradeModeTab('same_species')}
              className={`min-h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                upgradeModeTab === 'same_species'
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Upgrade huidige soort
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={upgradeModeTab === 'better_species'}
              data-testid="upgrade-mode-better"
              onClick={() => setUpgradeModeTab('better_species')}
              className={`min-h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                upgradeModeTab === 'better_species'
                  ? 'bg-[var(--sem-accent)] text-[var(--sem-accent-fg)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Upgrade naar betere soort
            </button>
          </div>
        </div>
      </div>

      {/* Pal Surgery Table, Comfortable Catch Zones & Base Filter Control Strip */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 md:p-4 space-y-3 md:space-y-0 md:flex md:flex-wrap md:items-center md:justify-between md:gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap md:justify-start md:gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="lab-surgery-toggle"
              aria-pressed={surgery.enabled}
              onClick={() => setSurgeryEnabled(!surgery.enabled)}
              className={`min-h-10 px-3 md:px-3.5 rounded-lg border text-xs font-mono-tabular font-semibold inline-flex items-center gap-1.5 md:gap-2 cursor-pointer transition-colors ${
                surgery.enabled
                  ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0" />
              <span className="md:hidden">Surgery: {surgery.enabled ? 'AAN' : 'UIT'}</span>
              <span className="hidden md:inline">
                Pal Surgery Table: {surgery.enabled ? 'AAN (Tech Lv 38+)' : 'UIT'}
              </span>
            </button>

            <button
              type="button"
              data-testid="open-catch-zones-btn"
              aria-pressed={comfortableZoneIds.length > 0}
              onClick={() => setCatchZonesModalOpen(true)}
              className={`min-h-10 px-3 rounded-lg border text-xs font-mono-tabular font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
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
          </div>

          {/* Mobile Accordion Expander for Base Filters (+ Implants when Surgery ON) */}
          <button
            type="button"
            data-testid="mobile-lab-filters-toggle"
            aria-expanded={mobileControlsOpen}
            onClick={() => setMobileControlsOpen((v) => !v)}
            className="md:hidden min-h-10 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs font-mono-tabular text-[var(--text-primary)] inline-flex items-center gap-1.5 min-w-0 max-w-full cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
            <span className="truncate">{mobileFiltersSummary}</span>
            {mobileControlsOpen ? (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
            )}
          </button>

          {/* Desktop Implants inline */}
          {surgery.enabled && (
            <div className="hidden md:flex items-center gap-2 flex-wrap">
              <span className="text-xs text-[var(--text-secondary)]">Permanente implants:</span>
              {VENDOR_IMPLANT_OPTIONS.map((imp) => {
                const active = surgery.unlockedVendorImplants.includes(imp.id);
                return (
                  <button
                    key={imp.id}
                    type="button"
                    data-testid={`implant-toggle-${imp.id}`}
                    onClick={() => toggleVendorImplant(imp.id)}
                    className={`min-h-9 px-2.5 rounded-md border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-muted)]'
                    }`}
                  >
                    {imp.name} <span className="opacity-70">· {imp.vendor}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile Expanded Drawer Area (Implants + Base Filter) & Desktop Base Filter */}
        <div
          className={`${
            mobileControlsOpen ? 'flex' : 'hidden md:flex'
          } flex-col md:flex-row md:items-center gap-2.5 pt-2 md:pt-0 border-t md:border-t-0 border-[var(--border-subtle)]`}
        >
          {surgery.enabled && (
            <div className="flex md:hidden items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[var(--text-secondary)] w-full">Permanente implants:</span>
              {VENDOR_IMPLANT_OPTIONS.map((imp) => {
                const active = surgery.unlockedVendorImplants.includes(imp.id);
                return (
                  <button
                    key={imp.id}
                    type="button"
                    onClick={() => toggleVendorImplant(imp.id)}
                    className={`min-h-9 px-2.5 rounded-md border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-muted)]'
                    }`}
                  >
                    {imp.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Base filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:pb-0">
            <button
              type="button"
              onClick={() => setBaseFilter('all')}
              className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular whitespace-nowrap cursor-pointer ${
                effectiveBaseFilter === 'all'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              Alle bases ({upgrades.length})
            </button>
            {bases.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBaseFilter(b.id)}
                className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular whitespace-nowrap cursor-pointer ${
                  effectiveBaseFilter === b.id
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Master-Detail Split (Stacks cleanly into 1 column on mobile!) */}
      {filteredUpgrades.length === 0 ? (
        <div
          data-testid="upgrade-empty-state"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 sm:p-10 text-center space-y-3"
        >
          <CheckCircle2 className="h-9 w-9 mx-auto text-[var(--sem-optimal)]" />
          <div className="font-display font-semibold text-base text-[var(--text-primary)]">
            {effectiveGoalProfile === 'achievable_now'
              ? 'Geen direct uitvoerbare upgrades in Haalbaar Nu'
              : 'Geen grote upgrades meer open voor deze selectie!'}
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            {effectiveGoalProfile === 'achievable_now'
              ? surgery.enabled
                ? 'Voor deze selectie zijn er op dit moment geen 1- of 2-staps upgrades uit je eigen Palbox met voldoende output-winst. Bekijk Endgame BiS voor langetermijndoelen of wissel van modus.'
                : 'Met Pal Surgery Table UIT zijn er voor deze selectie geen direct fokbare 1- of 2-staps upgrades (met geldig ♂+♀ ouderpaar). Bekijk Endgame BiS voor vangtips, wissel van modus of zet Surgery AAN zodra je Tech Lv 38 bereikt.'
              : 'Je huidige base-workers zitten al dicht tegen het maximum voor hun rol, of probeer de tab "Upgrade naar betere soort".'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {effectiveGoalProfile === 'achievable_now' && comfortableZoneIds.length === 0 && (
              <button
                type="button"
                data-testid="empty-open-catch-zones"
                onClick={() => setCatchZonesModalOpen(true)}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--sem-paldium-border)] bg-[var(--sem-paldium-soft)] text-[var(--sem-paldium-text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
              >
                <MapPin className="h-3.5 w-3.5" /> Vangzones kiezen
              </button>
            )}
            {effectiveGoalProfile === 'achievable_now' && (
              <button
                type="button"
                data-testid="empty-switch-endgame"
                onClick={() => setUpgradeGoalProfile('endgame_bis')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--sem-paldium-border)] transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" /> Bekijk Endgame BiS
              </button>
            )}
            {upgradeModeTab === 'same_species' && (
              <button
                type="button"
                data-testid="empty-switch-better"
                onClick={() => setUpgradeModeTab('better_species')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--sem-accent)] transition-colors"
              >
                <ArrowRight className="h-3.5 w-3.5" /> Upgrade naar betere soort
              </button>
            )}
            {effectiveBaseFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setBaseFilter('all')}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] text-xs font-medium cursor-pointer hover:text-[var(--text-primary)] transition-colors"
              >
                Toon alle bases ({upgrades.length})
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: ROI-Ranked Worker Upgrade Candidates */}
          <div className="lg:col-span-5 space-y-2.5" data-testid="upgrade-roi-list">
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)] px-1 flex items-center justify-between gap-2">
              <span>Gerangschikt op uitvoerbaarheid &amp; ROI</span>
              <span className="text-[var(--sem-paldium-text)]">
                {effectiveGoalProfile === 'achievable_now' ? 'Haalbaar Nu' : 'Endgame BiS'}
              </span>
            </div>

            {filteredUpgrades.map((opp) => {
              const isSelected = activeOpp?.id === opp.id;
              const curSp = resolveSpecies(opp.currentPal.speciesId);
              const isPinned = pinnedUpgradeIds.includes(opp.id);
              const isSpeciesUpgrade = opp.targetSpeciesId !== opp.currentPal.speciesId;
              const conciseRole = opp.roleLabel.includes(' · ')
                ? opp.roleLabel.split(' · ').slice(1).join(' · ')
                : opp.roleLabel;

              return (
                <div
                  key={opp.id}
                  data-testid={`upgrade-row-${opp.currentPal.instanceId}`}
                  onClick={() => handleSelectOpportunity(opp.currentPal.instanceId)}
                  className={`rounded-xl border p-3.5 cursor-pointer space-y-2 transition-colors ${
                    isSelected
                      ? 'border-[var(--sem-accent)] bg-[var(--bg-surface)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <RouteBadge opp={opp} />
                    <div className="flex items-center gap-1.5">
                      <span
                        className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--sem-optimal-soft)',
                          color: 'var(--sem-optimal)',
                        }}
                      >
                        {formatRoiGain(opp.roiGainPct, 'ROI')}
                      </span>
                      <button
                        type="button"
                        aria-label={isPinned ? 'Project unpinnen' : 'Pin breeding project'}
                        title={isPinned ? 'Gepind project verwijderen' : 'Bewaar dit upgrade-project als favoriet'}
                        aria-pressed={isPinned}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinnedUpgrade(opp.id);
                        }}
                        className={`min-h-9 min-w-9 sm:min-h-8 sm:min-w-8 rounded border inline-flex items-center justify-center cursor-pointer ${
                          isPinned
                            ? 'border-[var(--sem-gold-border)] bg-[var(--sem-gold-soft)] text-[var(--sem-gold)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectOpportunity(opp.currentPal.instanceId);
                        }}
                        aria-pressed={isSelected}
                        className="w-full text-left flex items-center gap-1.5 flex-wrap text-sm font-semibold text-[var(--text-primary)] cursor-pointer focus:outline-none focus-visible:underline"
                      >
                        <span>{curSp.name}</span>
                        {opp.currentPal.nickname && (
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            &ldquo;{opp.currentPal.nickname}&rdquo;
                          </span>
                        )}
                        {isSpeciesUpgrade && (
                          <>
                            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            <span style={{ color: 'var(--sem-accent)' }}>{opp.targetSpeciesName}</span>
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
                      </button>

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
                </div>
              );
            })}
          </div>

          {/* RIGHT (Desktop >= 1024px): Sticky Easy Upgrade Inspector */}
          {activeOpp && (
            <div
              data-testid="easy-upgrade-inspector"
              className="hidden lg:block lg:col-span-7 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-5 lg:sticky lg:top-20"
            >
              <UpgradeInspectorBody activeOpp={activeOpp} />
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
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
                <UpgradeInspectorBody activeOpp={activeOpp} compactMobileHeader />
              </div>
            </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>
      {/* Comfortable Catch Zones Selector Modal / Mobile Bottom-Sheet */}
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
  compactMobileHeader?: boolean;
}> = ({ activeOpp, compactMobileHeader = false }) => {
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
    Boolean(activeOpp.currentSuitabilities?.some((s) => s.isPrimaryRole && s.workType === 'farming'));
  const curRanchDrop = isRanchRole ? getRanchDropLabel(activeOpp.currentPal.speciesId) : undefined;
  const tgtRanchDrop = isRanchRole ? getRanchDropLabel(activeOpp.targetSpeciesId) : undefined;

  return (
  <>
    {/* Inspector Header with Pal Portraits (compact 2-line mobile header: full slot visible + Step 1 above 844px fold!) */}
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
            <div className="font-mono-tabular text-[10px] text-[var(--text-muted)] whitespace-nowrap">
              {activeOpp.currentScore.totalScore.toFixed(1)} → {activeOpp.projectedScore.toFixed(1)} score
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
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <PalAvatar
              speciesId={activeOpp.currentPal.speciesId}
              size="lg"
              isAlpha={activeOpp.currentPal.isAlpha}
              isLucky={activeOpp.currentPal.isLucky}
            />
            {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId && (
              <>
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
                <PalAvatar speciesId={activeOpp.targetSpeciesId} size="lg" />
              </>
            )}
          </div>

          <div className="min-w-0">
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Easy Upgrade Inspector · {activeOpp.baseName}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{resolveSpecies(activeOpp.currentPal.speciesId).name}</span>
              {activeOpp.targetSpeciesId !== activeOpp.currentPal.speciesId && (
                <>
                  <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
                  <span style={{ color: 'var(--sem-accent)' }}>{activeOpp.targetSpeciesName}</span>
                </>
              )}
            </h2>
            <div className="flex items-center gap-1.5 flex-wrap text-xs text-[var(--text-secondary)] mt-1">
              <span className="inline-flex items-center gap-1">
                <WorkIcon role={activeOpp.role} size={13} />
                <span>
                  {activeOpp.roleLabel} · {activeOpp.currentPal.location.label}
                </span>
              </span>
              <span className="inline-flex items-center gap-0.5">
                {targetSp.elements.map((el) => (
                  <ElementBadge key={el} element={el} size="xs" />
                ))}
              </span>
            </div>
          </div>
        </div>

        <div className="text-right">
          <div
            className="font-mono-tabular text-lg font-bold whitespace-nowrap"
            style={{ color: 'var(--sem-optimal)' }}
          >
            {formatRoiGain(activeOpp.roiGainPct, 'output')}
          </div>
          <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
            {activeOpp.currentScore.totalScore.toFixed(1)} → {activeOpp.projectedScore.toFixed(1)} score
          </div>
        </div>
      </div>
    )}

    {/* Current Work Suitabilities + Passives vs Target Work Suitabilities + Passives */}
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
            Pal Lv.{activeOpp.currentPal.level} · ★{activeOpp.currentPal.condenseRank}
          </span>
        </div>

        {/* Work Suitabilities (Primary upgrade driver) */}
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

        {/* Passives */}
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

        {/* Target Work Suitabilities with Lv X → Lv Y jump highlight */}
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
                        {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.prevLevel} → Lv {s.effectiveLevel}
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
                        {WORK_TYPE_SHORT_LABELS[s.workType]} Lv {s.prevLevel} → Lv {s.effectiveLevel}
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

        {/* Target Passives */}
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

    {/* EXECUTION PIPELINE */}
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          Execution Pipeline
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
            className="min-h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--sem-accent)',
              borderColor: 'var(--sem-accent)',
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
          className="rounded-lg border p-4 space-y-2"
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
              <Zap className="h-4 w-4" /> Directe Pal Surgery Table Fix (0 eieren!)
            </div>
            <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--sem-optimal-border)] text-[var(--sem-optimal)]">
              ~20 SEC · INSTANT
            </span>
          </div>
          <p className="text-xs text-[var(--text-primary)] leading-relaxed">
            Zet deze Pal direct op de <strong>Pal Surgery Table</strong> en implanteer:{' '}
            <strong>
              {activeOpp.surgeryTraitsToApply
                .map((id) => resolvePassive(id).name)
                .join(' + ') || 'Geen extra traits nodig'}
            </strong>
            . Je behoudt 100% van je huidige ★-sterren en Applied Books!
          </p>
        </div>
      )}

      {/* Direct Catch Box (0 eggs! From user-selected comfortable zones) */}
      {activeOpp.catchSource &&
        (activeOpp.routeType === 'direct_catch' ||
          activeOpp.routeType === 'direct_catch_plus_surgery') && (
          <div className="space-y-3">
            <div
              data-testid="direct-catch-callout"
              className="rounded-lg border p-4 space-y-2.5"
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
                  0 EIEREN · DIRECT VANGEN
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
                {activeOpp.catchSource.kind === 'alpha' ? (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold"
                    style={{
                      backgroundColor: 'var(--sem-gold-soft)',
                      color: 'var(--sem-gold)',
                    }}
                  >
                    <Crown className="h-3 w-3" /> Alpha Boss
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    Wild spawn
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

              <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                {activeOpp.routeType === 'direct_catch_plus_surgery'
                  ? `Vang direct een ${activeOpp.targetSpeciesName} in deze comfortabele zone (0 eieren!) en werk hem daarna in 20 seconden af op de Pal Surgery Table.`
                  : `Vang direct een ${activeOpp.targetSpeciesName} in deze comfortabele zone en plaats hem direct op je base — geen fokstappen nodig.`}
              </p>
            </div>

            {activeOpp.surgeryTraitsToApply.length > 0 && (
              <div
                className="rounded-lg border p-3.5 flex items-start gap-2.5"
                style={{
                  backgroundColor: 'var(--sem-optimal-soft)',
                  borderColor: 'var(--sem-optimal-border)',
                }}
              >
                <Wrench
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--sem-optimal)' }}
                />
                <div className="text-xs space-y-1">
                  <div className="font-semibold" style={{ color: 'var(--sem-optimal)' }}>
                    Stap 2 · ⚡ Surgery Table Finish (20 sec)
                  </div>
                  <div className="text-[var(--text-primary)]">
                    Zet de gevangen {activeOpp.targetSpeciesName} direct op de Pal Surgery Table en implanteer:{' '}
                    <strong>
                      {activeOpp.surgeryTraitsToApply
                        .map((id) => resolvePassive(id).name)
                        .join(', ')}
                    </strong>
                    .
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

      {/* Breeding Steps (1-Step or 2-Step Cross-Species) */}
      {activeOpp.steps.length > 0 && (
        <div className="space-y-3">
          {activeOpp.steps.map((step) => (
            <div
              key={step.stepNumber}
              data-testid={`breeding-step-${step.stepNumber}`}
              className="rounded-lg border border-[var(--sem-action-border)] bg-[var(--bg-surface-elevated)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="font-display font-semibold text-sm inline-flex items-center gap-2 text-[var(--text-primary)]">
                  <Egg className="h-4 w-4 text-[var(--sem-action)]" />
                  <span>
                    Stap {step.stepNumber}: Fok{' '}
                    <span style={{ color: 'var(--sem-action)' }}>
                      {step.resultSpeciesName}
                    </span>
                  </span>
                  <PalAvatar speciesId={step.resultSpeciesId} size="xs" />
                </div>

                <div className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                  {step.isUniqueCombo && (
                    <span className="px-2 py-0.5 rounded bg-[var(--sem-gold-soft)] text-[var(--sem-gold)] font-semibold">
                      Uniek Recept
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {step.junkTraitCount === 0
                      ? 'Schone ouders (0 stoor-traits)'
                      : `${step.junkTraitCount} stoor-trait${step.junkTraitCount === 1 ? '' : 's'} op ouders`}
                  </span>
                </div>
              </div>

              {/* Parent Pair Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ParentCard parent={step.parentA} slotLabel="Ouder A" />
                <ParentCard parent={step.parentB} slotLabel="Ouder B" />
              </div>

              {/* Target child goal */}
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
                      ? `${step.resultSpeciesName} (kies tegenovergesteld geslacht voor Stap 2)`
                      : activeOpp.surgeryTraitsToApply.length > 0
                        ? `${step.resultSpeciesName} (schoon voor Surgery Finish)`
                        : `${step.resultSpeciesName} (soort-upgrade)`}
                  </span>
                )}
              </div>

              {/* Same-gender Pal Reverser hint */}
              {step.genderCheck === 'same_gender_needs_reverser' && (
                <div className="text-xs px-3 py-2 rounded border border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] text-[var(--sem-action)] inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Beide top-ouders hebben hetzelfde geslacht — gebruik een{' '}
                    <strong>Pal Reverser</strong> op de Surgery Table (♂↔♀).
                  </span>
                </div>
              )}
            </div>
          ))}

          {/* Surgery Finish Step after Breeding (accurate copy whether or not rare breed traits were bred!) */}
          {activeOpp.surgeryTraitsToApply.length > 0 && (
            <div
              className="rounded-lg border p-3.5 flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--sem-optimal-soft)',
                borderColor: 'var(--sem-optimal-border)',
              }}
            >
              <Wrench
                className="h-4 w-4 shrink-0 mt-0.5"
                style={{ color: 'var(--sem-optimal)' }}
              />
              <div className="text-xs space-y-1">
                <div className="font-semibold" style={{ color: 'var(--sem-optimal)' }}>
                  Stap {activeOpp.steps.length + 1} · ⚡ Surgery Table Finish (20 sec)
                </div>
                <div className="text-[var(--text-primary)]">
                  {activeOpp.breedRequiredTraits.length > 0
                    ? 'Zodra het ei met de zeldzame breed-traits uitkomt, implanteer je direct: '
                    : `Zodra het ${activeOpp.targetSpeciesName}-ei uitkomt, implanteer je direct: `}
                  <strong>
                    {activeOpp.surgeryTraitsToApply
                      .map((id) => resolvePassive(id).name)
                      .join(', ')}
                  </strong>
                  .
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Missing Trait Guidance */}
      {activeOpp.missingTraitTip && (
        <div className="rounded-lg border border-[var(--sem-action-border)] bg-[var(--sem-action-soft)] p-3.5 text-xs text-[var(--text-primary)] leading-relaxed">
          <div className="font-semibold text-[var(--sem-action)] mb-1">
            Ontbrekende schakel in collectie
          </div>
          {activeOpp.missingTraitTip}
        </div>
      )}
    </div>

    {/* Domain Safety Callouts: Applied Books Warning & Same-Species ★ Transfer */}
    <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
      {activeOpp.hasAppliedBooksWarning && (
        <div
          data-testid="applied-books-warning"
          className="rounded-lg border p-3.5 flex items-start gap-2.5 text-xs"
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
              Applied Work Suitability Books gedetecteerd ({activeOpp.appliedBooksDetail})
            </strong>{' '}
            — Boekjes gaan verloren als je deze worker vervangt door een nieuw{' '}
            {activeOpp.catchSource ? 'gevangen' : 'gefokte'} Pal. Overweeg eerst een Pal Surgery Table fix op de huidige Pal.
          </div>
        </div>
      )}

      {activeOpp.canTransferCondenseStars && (
        <div
          className="rounded-lg border p-3 flex items-start gap-2.5 text-xs"
          style={{
            backgroundColor: 'var(--sem-optimal-soft)',
            borderColor: 'var(--sem-optimal-border)',
          }}
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 mt-0.5"
            style={{ color: 'var(--sem-optimal)' }}
          />
          <div>
            <strong style={{ color: 'var(--sem-optimal)' }}>
              Condense-voortgang (★{activeOpp.currentPal.condenseRank}) blijft behouden:
            </strong>{' '}
            omdat het doel dezelfde soort ({activeOpp.targetSpeciesName}) is, kun je de oude worker 1-op-1 in de nieuwe condensen!
          </div>
        </div>
      )}
    </div>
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
        <Zap className="h-3 w-3" /> Instant Surgery (0 eieren)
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
          ? 'Direct Vangen (0 eieren)'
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
    <span
      className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
      style={{
        backgroundColor: 'var(--sem-action-soft)',
        borderColor: 'var(--sem-action-border)',
        color: 'var(--sem-action)',
      }}
    >
      <Sparkles className="h-3 w-3" /> {label}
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
              <MapPin className="h-3 w-3" /> {slotLabel} · Vang in het wild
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
                Alleen &apos;s nachts
              </span>
            )}
            {wc.availability === 'day' && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                Alleen overdag
              </span>
            )}
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] italic">
            Wilde vangst (0 gegarandeerde passives)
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
              parent.neededTraits.map((tid) => (
                <TraitPill key={tid} passiveId={tid} compact />
              ))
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
            <span className="text-[11px] text-[var(--text-muted)] italic">0 passives (schoon!)</span>
          ) : (
            parent.passives.map((pid, i) => <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />)
          )}
        </div>
      </div>
    </div>
  );
};
