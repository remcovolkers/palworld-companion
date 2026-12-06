import React, { useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Compass, Crown, MapPin, X } from 'lucide-react';
import {
  ALL_CATCH_ZONES,
  CATCH_ZONE_PRESETS,
  resolveCatchableSpeciesMap,
} from '../../data/catchZones';
import { resolveSpecies } from '../../data/registry';
import { useAppStore } from '../../store/useAppStore';

interface CatchZoneSelectorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ownedSpeciesIds: ReadonlySet<string>;
}

export const CatchZoneSelectorModal: React.FC<CatchZoneSelectorModalProps> = ({
  open,
  onOpenChange,
  ownedSpeciesIds,
}) => {
  const comfortableZoneIds = useAppStore((s) => s.comfortableZoneIds);
  const toggleComfortableZone = useAppStore((s) => s.toggleComfortableZone);
  const setComfortableZoneIds = useAppStore((s) => s.setComfortableZoneIds);

  const selectedSet = useMemo(() => new Set(comfortableZoneIds), [comfortableZoneIds]);

  const summary = useMemo(() => {
    const map = resolveCatchableSpeciesMap(comfortableZoneIds);
    let newSpeciesCount = 0;
    for (const spId of map.keys()) {
      if (!ownedSpeciesIds.has(resolveSpecies(spId).id)) {
        newSpeciesCount += 1;
      }
    }
    return {
      zoneCount: comfortableZoneIds.length,
      totalCatchable: map.size,
      newSpeciesCount,
    };
  }, [comfortableZoneIds, ownedSpeciesIds]);

  const activePresetId = useMemo(() => {
    for (const preset of CATCH_ZONE_PRESETS) {
      if (
        preset.zoneIds.length === comfortableZoneIds.length &&
        preset.zoneIds.every((id) => selectedSet.has(id))
      ) {
        return preset.id;
      }
    }
    return null;
  }, [comfortableZoneIds.length, selectedSet]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65" />
        <Dialog.Content
          data-testid="catch-zone-modal"
          className="fixed inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-50 w-full sm:w-[min(94vw,48rem)] max-h-[90dvh] sm:max-h-[85dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        >
          {/* Sticky Header */}
          <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--sem-paldium-text)] inline-flex items-center gap-1">
                <Compass className="h-3 w-3" /> Wereld-progressie · Palworld 1.0
              </div>
              <Dialog.Title className="font-display font-bold text-base sm:text-lg text-[var(--text-primary)] mt-0.5">
                Comfortabele Vangzones
              </Dialog.Title>
              <Dialog.Description className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Kies de regio&apos;s waar je makkelijk Pals vangt. Easy Upgrade neemt die soorten dan mee als{' '}
                <strong className="text-[var(--text-primary)]">1-op-1 Direct Vangen</strong> of als{' '}
                <strong className="text-[var(--text-primary)]">1 wilde ouder + 1 fokstap</strong>.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Sluit Vangzones"
                className="min-h-9 min-w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer hover:border-[var(--border-strong)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Preset Bar + Live Summary (single row on 390px mobile, instant state swap with zero transition ghosting!) */}
          <div className="shrink-0 px-4 sm:px-5 py-3 bg-[var(--bg-surface-elevated)] border-b border-[var(--border-subtle)] space-y-2.5">
            <div
              className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0"
              role="group"
              aria-label="Vangzone presets"
            >
              {CATCH_ZONE_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`zone-preset-${preset.id}`}
                    aria-pressed={isActive}
                    title={preset.description}
                    onClick={() => setComfortableZoneIds(preset.zoneIds)}
                    className={`min-h-9 px-2 sm:px-3 rounded-md border text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-active-bg)] text-[var(--sem-paldium-text)] ring-1 ring-[var(--sem-paldium-border)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div
              data-testid="catch-zone-summary"
              className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--text-secondary)] flex-wrap"
            >
              <span>
                {summary.zoneCount === 0 ? (
                  '0 zones actief — alleen eigen Palbox & Bases'
                ) : (
                  <>
                    <strong className="text-[var(--text-primary)]">{summary.zoneCount}</strong>{' '}
                    {summary.zoneCount === 1 ? 'zone' : 'zones'} ·{' '}
                    <strong className="text-[var(--text-primary)]">{summary.totalCatchable}</strong>{' '}
                    vangbare soorten
                    {summary.newSpeciesCount > 0 && (
                      <span className="text-[var(--sem-optimal)] font-semibold">
                        {' '}
                        ({summary.newSpeciesCount} nieuw)
                      </span>
                    )}
                  </>
                )}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Over-leveled bosses staan in aparte Alpha-tiers
              </span>
            </div>
          </div>

          {/* Scrollable Zone Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ALL_CATCH_ZONES.map((zone) => {
                const isSelected = selectedSet.has(zone.id);
                const isAlphaTier = zone.tier === 'mid_alpha' || zone.tier === 'endgame_alpha';
                const newInZone = zone.spawns.reduce(
                  (acc, s) => acc + (ownedSpeciesIds.has(resolveSpecies(s.id).id) ? 0 : 1),
                  0,
                );

                return (
                  <button
                    key={zone.id}
                    type="button"
                    data-testid={`catch-zone-card-${zone.id}`}
                    aria-pressed={isSelected}
                    onClick={() => toggleComfortableZone(zone.id)}
                    className={`min-h-14 w-full text-left rounded-xl border p-3 cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)] ring-1 ring-[var(--sem-paldium-border)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-[var(--sem-paldium)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                      }`}
                      style={
                        isSelected
                          ? { backgroundColor: 'var(--sem-paldium)', color: 'var(--bg-surface)' }
                          : undefined
                      }
                    >
                      {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display font-semibold text-sm text-[var(--text-primary)] leading-snug inline-flex items-start gap-1.5 min-w-0">
                          {isAlphaTier ? (
                            <Crown className="h-3.5 w-3.5 mt-0.5 text-[var(--sem-gold)] shrink-0" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5 mt-0.5 text-[var(--sem-paldium-text)] shrink-0" />
                          )}
                          <span>{zone.name}</span>
                        </span>
                        <span className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0 whitespace-nowrap">
                          Lv {zone.minLevel}–{zone.maxLevel}
                        </span>
                      </div>

                      <div className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">
                        {zone.subtitle}
                      </div>

                      <div className="font-mono-tabular text-[11px] text-[var(--text-muted)] flex items-center gap-2 flex-wrap">
                        <span>{zone.spawns.length} soorten</span>
                        {newInZone > 0 && (
                          <span className="text-[var(--sem-optimal)] font-semibold">
                            +{newInZone} nieuw
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 px-4 sm:px-5 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={comfortableZoneIds.length === 0}
              onClick={() => setComfortableZoneIds([])}
              className={`min-h-10 px-3 rounded-lg border text-xs font-medium transition-colors ${
                comfortableZoneIds.length > 0
                  ? 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer'
                  : 'border-transparent text-[var(--text-muted)] opacity-50 cursor-not-allowed'
              }`}
            >
              Alles wissen
            </button>
            <button
              type="button"
              data-testid="catch-zones-done-btn"
              onClick={() => onOpenChange(false)}
              className="min-h-10 px-5 rounded-lg font-semibold text-sm cursor-pointer transition-opacity hover:opacity-95"
              style={{
                backgroundColor: 'var(--sem-accent)',
                color: 'var(--sem-accent-fg)',
              }}
            >
              Klaar
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
