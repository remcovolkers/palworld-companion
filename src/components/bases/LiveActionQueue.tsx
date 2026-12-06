import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { ArrowRight, Check, CheckCircle2, Compass, MapPin, RotateCcw, Sliders, Sparkles, Users, Wrench, Zap } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { resolveSpecies } from '../../data/registry';
import { formatRoiGain, formatSwapGainBadge } from '../../utils/formatters';
import { CoordPill } from '../common/TraitPill';
import { PalAvatar } from '../common/PalAvatar';
import type { BaseOptimizationResult, EasyUpgradeOpportunity } from '../../types/palworld';

interface LiveActionQueueProps {
  baseResult: BaseOptimizationResult;
  baseUpgrades: EasyUpgradeOpportunity[];
  onAfterNavigate?: () => void;
  onOpenBaseSettings?: () => void;
  embeddedInDrawer?: boolean;
}

export const LiveActionQueue: React.FC<LiveActionQueueProps> = ({
  baseResult,
  baseUpgrades,
  onAfterNavigate,
  onOpenBaseSettings,
  embeddedInDrawer = false,
}) => {
  const checkedSwapIds = useAppStore((s) => s.checkedSwapIds);
  const appliedSwapIds = useAppStore((s) => s.appliedSwapIds);
  const toggleSwapChecked = useAppStore((s) => s.toggleSwapChecked);
  const applySelectedSwaps = useAppStore((s) => s.applySelectedSwaps);
  const resetAppliedSwaps = useAppStore((s) => s.resetAppliedSwaps);
  const surgery = useAppStore((s) => s.surgery);
  const setSurgeryEnabled = useAppStore((s) => s.setSurgeryEnabled);
  const openUpgradeForPal = useAppStore((s) => s.openUpgradeForPal);

  const pendingSwaps = baseResult.swaps.filter((s) => !appliedSwapIds.includes(s.id));
  const completedSwaps = baseResult.swaps.filter((s) => appliedSwapIds.includes(s.id));
  const selectedPendingIds = pendingSwaps
    .filter((s) => checkedSwapIds.includes(s.id))
    .map((s) => s.id);

  const appliedRatio =
    baseResult.swaps.length > 0
      ? (baseResult.swaps.length - pendingSwaps.length) / baseResult.swaps.length
      : 1;
  const liveEfficiencyPct = Math.round(
    baseResult.currentEfficiencyPct +
      (baseResult.projectedEfficiencyPct - baseResult.currentEfficiencyPct) * appliedRatio,
  );

  return (
    <div
      data-testid="live-action-queue"
      className={
        embeddedInDrawer
          ? 'flex flex-col flex-1 min-h-0 overflow-hidden bg-[var(--bg-surface)]'
          : 'rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col overflow-hidden'
      }
    >
      {/* Queue Header (omitted when embedded inside mobile Drawer which owns the single header) */}
      {!embeddedInDrawer && (
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-base text-[var(--text-primary)]">
              Live Action Queue
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
              {baseResult.baseName}
            </p>
          </div>

          {/* Inline Surgery Table Shortcut Toggle */}
          <button
            type="button"
            onClick={() => setSurgeryEnabled(!surgery.enabled)}
            className={`min-h-9 px-2.5 rounded-md border text-xs font-mono-tabular inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
              surgery.enabled
                ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>Surgery {surgery.enabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      )}

      {/* Strict Separated Tabs: Swaps vs Easy Upgrades */}
      <Tabs.Root defaultValue="swaps" className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <Tabs.List className="shrink-0 grid grid-cols-2 p-2 gap-1.5 bg-[var(--bg-surface-elevated)] border-b border-[var(--border-subtle)]">
          <Tabs.Trigger
            value="swaps"
            data-testid="queue-tab-swaps"
            className="min-h-10 rounded-md text-xs font-semibold font-mono-tabular transition-colors cursor-pointer text-[var(--text-secondary)] data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:border data-[state=active]:border-[var(--border-strong)]"
          >
            Swaps ({pendingSwaps.length})
          </Tabs.Trigger>
          <Tabs.Trigger
            value="upgrades"
            data-testid="queue-tab-upgrades"
            className="min-h-10 rounded-md text-xs font-semibold font-mono-tabular transition-colors cursor-pointer text-[var(--text-secondary)] data-[state=active]:bg-[var(--bg-surface)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:border data-[state=active]:border-[var(--border-strong)]"
          >
            Easy Upgrades ({baseUpgrades.length})
          </Tabs.Trigger>
        </Tabs.List>

        {/* TAB 1: Direct Palbox Swaps Checklist */}
        <Tabs.Content
          value="swaps"
          className={
            embeddedInDrawer
              ? 'flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden'
              : 'p-3.5 space-y-2.5 flex-1 data-[state=inactive]:hidden'
          }
        >
          {baseResult.configuredSlotCount === 0 &&
          baseResult.freeActiveWorkers.length > 0 &&
          baseResult.swaps.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2.5" data-testid="queue-free-manage-state">
              <Users className="h-8 w-8 mx-auto text-[var(--sem-paldium)]" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Vrij beheer actief ({baseResult.freeActiveWorkers.length} Pals)
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-[270px] mx-auto leading-relaxed">
                Klik werkskills op je actieve Pals aan als vereiste voor gerichte swaps, check &quot;Easy Upgrades&quot;, of voeg optioneel vaste rollen toe.
              </p>
              {onOpenBaseSettings && (
                <button
                  type="button"
                  data-testid="queue-free-configure-btn"
                  onClick={onOpenBaseSettings}
                  className="mt-1 min-h-9 px-3.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--sem-accent)] font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Optioneel rollen toevoegen
                </button>
              )}
            </div>
          ) : baseResult.configuredSlotCount === 0 && baseResult.swaps.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2.5" data-testid="queue-empty-base-state">
              <Sliders className="h-8 w-8 mx-auto text-[var(--sem-paldium)]" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Base heeft nog geen rollen
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-[260px] mx-auto">
                Voeg eerst rollen of een bouwsteen (zoals Eigen food productie) toe om swaps en upgrades voor deze base te berekenen.
              </p>
              {onOpenBaseSettings && (
                <button
                  type="button"
                  data-testid="queue-empty-configure-btn"
                  onClick={onOpenBaseSettings}
                  className="mt-1 min-h-9 px-3.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--sem-accent)] font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Base inrichten
                </button>
              )}
            </div>
          ) : pendingSwaps.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 mx-auto text-[var(--sem-optimal)]" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Alle directe swaps uitgevoerd!
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-[260px] mx-auto">
                Deze base gebruikt nu je sterkste beschikbare Pals uit de save. Check &quot;Easy Upgrades&quot; voor trait-groei.
              </p>
              {completedSwaps.length > 0 && (
                <button
                  type="button"
                  onClick={resetAppliedSwaps}
                  className="mt-2 min-h-9 px-3 rounded border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset afgevinkte swaps ({completedSwaps.length})
                </button>
              )}
            </div>
          ) : (
            <>
              <div
                className={
                  embeddedInDrawer
                    ? 'flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2'
                    : 'space-y-2 max-h-[54dvh] overflow-y-auto pr-0.5'
                }
              >
                {pendingSwaps.map((swap) => {
                  const isChecked = checkedSwapIds.includes(swap.id);
                  const deploySp = resolveSpecies(swap.deployPal.speciesId);
                  const removeSp = swap.removePal ? resolveSpecies(swap.removePal.speciesId) : null;

                  return (
                    <div
                      key={swap.id}
                      data-testid={`swap-card-${swap.slotNumber}`}
                      onClick={() => toggleSwapChecked(swap.id)}
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSwapChecked(swap.id);
                        }
                      }}
                      className={`p-3 rounded-lg border transition-colors cursor-pointer select-none ${
                        isChecked
                          ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {/* Touch-friendly custom checkbox */}
                        <div
                          className={`mt-1 h-5 w-5 rounded border flex items-center justify-center shrink-0 ${
                            isChecked
                              ? 'border-[var(--sem-optimal)] bg-[var(--sem-optimal)] text-[var(--sem-optimal-fg)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
                          }`}
                        >
                          {isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </div>

                        <PalAvatar
                          speciesId={swap.deployPal.speciesId}
                          size="sm"
                          isAlpha={swap.deployPal.isAlpha}
                          isLucky={swap.deployPal.isLucky}
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          {/* Row 1: High-Contrast Coordinate Pill + Honest Gain Badge */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <CoordPill label={swap.sourceCoord} size="sm" />
                            <span
                              className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor: 'var(--sem-optimal-soft)',
                                color: 'var(--sem-optimal)',
                              }}
                            >
                              {formatSwapGainBadge(swap)}
                            </span>
                          </div>

                          {/* Row 2: Concrete Action Line */}
                          <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center flex-wrap gap-1 leading-snug">
                            <span className="text-[var(--text-secondary)] font-normal text-xs">
                              {removeSp ? removeSp.name : `Open Slot ${swap.slotNumber}`}
                            </span>
                            <ArrowRight className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
                            <span>
                              {deploySp.name}{' '}
                              <span className="font-mono-tabular text-xs font-normal text-[var(--text-secondary)]">
                                Lv.{swap.deployPal.level}
                              </span>
                            </span>
                          </div>

                          {/* Row 3: Transparent 1-line why */}
                          <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                            {swap.reasonLine}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Primary Apply Selected Action (pinned footer with safe-area padding inside drawer) */}
              <div
                className={
                  embeddedInDrawer
                    ? 'shrink-0 px-3.5 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2'
                    : 'pt-2 border-t border-[var(--border-subtle)] space-y-2.5'
                }
              >
                <div className="flex items-center justify-between text-xs font-mono-tabular">
                  {baseResult.configuredSlotCount === 0 ? (
                    <>
                      <span className="text-[var(--text-secondary)]">Gerichte swaps</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {completedSwaps.length}/{baseResult.swaps.length} uitgevoerd
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[var(--text-secondary)]">Roster Fit</span>
                      <span className="font-semibold">
                        <span className="text-[var(--text-secondary)]">{liveEfficiencyPct}%</span>
                        <span className="mx-1.5 text-[var(--text-muted)]">→</span>
                        <span style={{ color: 'var(--sem-optimal)' }}>
                          {baseResult.projectedEfficiencyPct}%
                        </span>
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="apply-selected-swaps"
                  disabled={selectedPendingIds.length === 0}
                  onClick={() => applySelectedSwaps(selectedPendingIds)}
                  className={`w-full min-h-11 px-4 rounded-lg font-semibold text-sm transition-colors ${
                    selectedPendingIds.length > 0
                      ? 'cursor-pointer'
                      : 'bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] border border-[var(--border-strong)] cursor-not-allowed'
                  }`}
                  style={
                    selectedPendingIds.length > 0
                      ? {
                          backgroundColor: 'var(--sem-optimal)',
                          color: 'var(--sem-optimal-fg)',
                        }
                      : undefined
                  }
                >
                  {selectedPendingIds.length > 0
                    ? `Markeer als uitgevoerd (${selectedPendingIds.length})`
                    : 'Selecteer swaps om toe te passen'}
                </button>
              </div>
            </>
          )}
        </Tabs.Content>

        {/* TAB 2: Base Easy Upgrades Preview */}
        <Tabs.Content
          value="upgrades"
          className={
            embeddedInDrawer
              ? 'flex-1 min-h-0 overflow-y-auto p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5 data-[state=inactive]:hidden'
              : 'p-3.5 space-y-2.5 flex-1 data-[state=inactive]:hidden'
          }
        >
          {baseUpgrades.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Geen openstaande trait-upgrades voor deze base gevonden.
            </div>
          ) : (
            baseUpgrades.slice(0, 6).map((opp) => {
              const isInstant = opp.routeType === 'instant_surgery';
              const isDirectCatch =
                opp.routeType === 'direct_catch' || opp.routeType === 'direct_catch_plus_surgery';
              const isCatchBreed =
                opp.routeType === 'catch_1parent_breed_pure' ||
                opp.routeType === 'catch_1parent_breed_plus_surgery';
              const isMissing = opp.routeType === 'missing_trait';
              const curSp = resolveSpecies(opp.currentPal.speciesId);

              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => {
                    openUpgradeForPal(opp.currentPal.instanceId);
                    onAfterNavigate?.();
                  }}
                  className="w-full text-left p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <PalAvatar
                    speciesId={opp.currentPal.speciesId}
                    size="sm"
                    isAlpha={opp.currentPal.isAlpha}
                    isLucky={opp.currentPal.isLucky}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded border"
                        style={
                          isInstant
                            ? {
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }
                            : isDirectCatch || isCatchBreed
                              ? {
                                  backgroundColor: 'var(--sem-paldium-soft)',
                                  borderColor: 'var(--sem-paldium-border)',
                                  color: 'var(--sem-paldium-text)',
                                }
                              : isMissing
                                ? {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--text-secondary)',
                                  }
                                : {
                                    backgroundColor: 'var(--sem-action-soft)',
                                    borderColor: 'var(--sem-action-border)',
                                    color: 'var(--sem-action)',
                                  }
                        }
                      >
                        {isInstant ? (
                          <>
                            <Zap className="h-3 w-3" /> Instant Surgery
                          </>
                        ) : isDirectCatch ? (
                          <>
                            <MapPin className="h-3 w-3" /> Direct Vangen
                          </>
                        ) : isCatchBreed ? (
                          <>
                            <Compass className="h-3 w-3" /> Vang 1 + Breed
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3" />{' '}
                            {opp.steps.length === 2
                              ? '2-Step Breed'
                              : opp.steps.length === 1
                                ? '1-Step Breed'
                                : opp.missingFromCollectionTraits.length > 0
                                  ? 'Trait ontbreekt'
                                  : 'Geen fokroute'}
                          </>
                        )}
                      </span>
                      <span
                        className="font-mono-tabular text-xs font-semibold whitespace-nowrap"
                        style={{ color: 'var(--sem-optimal)' }}
                      >
                        {formatRoiGain(opp.roiGainPct, 'ROI')}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {curSp.name}
                      {opp.targetSpeciesId !== opp.currentPal.speciesId && (
                        <span className="text-[var(--text-secondary)]"> → {opp.targetSpeciesName}</span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">{opp.roleLabel}</div>
                  </div>
                </button>
              );
            })
          )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
};
