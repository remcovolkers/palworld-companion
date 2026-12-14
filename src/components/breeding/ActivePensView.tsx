import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cake,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Egg,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { canonicalPassiveId, resolvePassive, resolveSpecies } from '../../data/registry';
import {
  EGG_GOAL_PRESETS,
  POPULAR_DESIRED_PASSIVE_IDS,
  buildStep2TransitionPatch,
  clampEggGoal,
  evaluateAllActivePens,
} from '../../engines/activePens';
import { useAppStore } from '../../store/useAppStore';
import { PalAvatar } from '../common/PalAvatar';
import { CoordPill, TraitPill } from '../common/TraitPill';
import type { DesiredGender, EggsBySpeciesMap, ParsedPal } from '../../types/palworld';

interface ActivePensViewProps {
  ownedPals: ParsedPal[];
  eggsBySpecies?: EggsBySpeciesMap;
}

export const ActivePensView: React.FC<ActivePensViewProps> = ({
  ownedPals,
  eggsBySpecies,
}) => {
  const activePens = useAppStore((s) => s.activePens);
  const selectedActivePenId = useAppStore((s) => s.selectedActivePenId);
  const openActivePen = useAppStore((s) => s.openActivePen);
  const updateActivePen = useAppStore((s) => s.updateActivePen);
  const removeActivePen = useAppStore((s) => s.removeActivePen);
  const setBreedingSubTab = useAppStore((s) => s.setBreedingSubTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const [goalEditorOpen, setGoalEditorOpen] = useState(false);
  const [showAllCandidates, setShowAllCandidates] = useState(false);

  const summary = useMemo(
    () => evaluateAllActivePens(activePens, ownedPals, eggsBySpecies),
    [activePens, ownedPals, eggsBySpecies],
  );

  const selectedEval =
    summary.evaluations.find((ev) => ev.pen.id === selectedActivePenId) ??
    summary.evaluations[0] ??
    null;

  if (activePens.length === 0) {
    return (
      <section
        data-testid="active-pens-empty"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3"
      >
        <Egg className="mx-auto h-8 w-8 text-[var(--sem-gold)]" aria-hidden="true" />
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
          Nog geen actieve Breeding Pennen
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
          Pin een recept vanuit Easy Upgrade of Breeding Explorer met &ldquo;Zet in Pen&rdquo; om Cakes, eieren en nieuwe hatches live bij te houden.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setBreedingSubTab('explorer')}
            className="min-h-11 px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Open Breeding Explorer</span>
          </button>
          <button
            type="button"
            onClick={() => setBreedingSubTab('easy_upgrade')}
            className="min-h-11 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-xs sm:text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Kies uit Easy Upgrade</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4" data-testid="active-pens-view">
      {/* Compact Pen Selector Bar + Single Total Cakes Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Actieve fokpennen">
          {summary.evaluations.map((ev, idx) => {
            const targetSp = resolveSpecies(ev.pen.finalTargetSpeciesId);
            const active = selectedEval?.pen.id === ev.pen.id;
            return (
              <div
                key={ev.pen.id}
                className={`inline-flex items-center rounded-lg border transition-colors ${
                  active
                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface)] shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-85 hover:opacity-100'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => openActivePen(ev.pen.id)}
                  className="min-h-11 px-3 py-1.5 inline-flex items-center gap-2 text-left cursor-pointer"
                >
                  <PalAvatar speciesId={targetSp.id} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate max-w-[140px]">
                      Pen {idx + 1}: {targetSp.name}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-[var(--text-muted)]">
                      {ev.isFinalComplete
                        ? 'Klaar!'
                        : ev.canAdvanceToStep2
                          ? 'Stap 1 klaar →'
                          : `${ev.qualifyingNewCount}/${ev.targetEggCount} gehatcht`}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeActivePen(ev.pen.id)}
                  aria-label={`Verwijder pen voor ${targetSp.name}`}
                  className="min-h-11 w-9 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--sem-negative)] cursor-pointer border-l border-[var(--border-subtle)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        <div
          className="rounded-lg border px-3 py-2 font-mono-tabular text-xs inline-flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--sem-gold-soft)',
            borderColor: 'var(--sem-gold-border)',
            color: 'var(--sem-gold)',
          }}
          data-testid="active-pens-total-cakes"
        >
          <Cake className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Totaal <strong>{summary.totalCakesNeeded} Cakes</strong> nodig
          </span>
        </div>
      </div>

      {/* Selected Pen Detail Workspace */}
      {selectedEval &&
        (() => {
          const { pen, activeStep } = selectedEval;
          const pASp = resolveSpecies(activeStep.parentASpeciesId);
          const pBSp = resolveSpecies(activeStep.parentBSpeciesId);
          const childSp = resolveSpecies(activeStep.childSpeciesId);
          const finalSp = resolveSpecies(pen.finalTargetSpeciesId);

          const safeStepIdx = Math.min(
            Math.max(0, pen.currentStepIndex),
            Math.max(0, pen.steps.length - 1),
          );

          const updateStepPassives = (nextPassives: string[]) => {
            const nextSteps = pen.steps.map((st, idx) =>
              idx === safeStepIdx ? { ...st, targetPassives: nextPassives } : st,
            );
            updateActivePen(pen.id, {
              desiredPassives: nextPassives,
              steps: nextSteps,
            });
          };

          const updateStepGender = (nextGender: DesiredGender) => {
            const nextSteps = pen.steps.map((st, idx) =>
              idx === safeStepIdx ? { ...st, neededChildGender: nextGender } : st,
            );
            updateActivePen(pen.id, {
              desiredGender: nextGender,
              steps: nextSteps,
            });
          };

          const selectParentInstance = (side: 'A' | 'B', palId: string) => {
            const chosen = ownedPals.find((p) => p.instanceId === palId);
            if (!chosen) return;
            const nextSteps = pen.steps.map((st, idx) => {
              if (idx !== safeStepIdx) return st;
              return side === 'A'
                ? {
                    ...st,
                    parentAInstanceId: chosen.instanceId,
                    parentACoord: chosen.location.label,
                  }
                : {
                    ...st,
                    parentBInstanceId: chosen.instanceId,
                    parentBCoord: chosen.location.label,
                  };
            });
            updateActivePen(pen.id, { steps: nextSteps });
          };

          const toggleDesiredPassive = (passiveId: string) => {
            const cid = canonicalPassiveId(passiveId);
            const currentNorm = pen.desiredPassives.map((p) => canonicalPassiveId(p));
            const exists = currentNorm.includes(cid);
            const next = exists
              ? currentNorm.filter((p) => p !== cid)
              : currentNorm.length < 4
                ? [...currentNorm, cid]
                : currentNorm;
            updateStepPassives(next);
          };

          const handleResetBaseline = () => {
            const currentIds = ownedPals
              .filter((p) => resolveSpecies(p.speciesId).id === childSp.id)
              .map((p) => p.instanceId);
            updateActivePen(pen.id, { baselineInstanceIds: currentIds });
          };

          const genderSummary =
            pen.desiredGender === 'Male'
              ? '♂ Man'
              : pen.desiredGender === 'Female'
                ? '♀ Vrouw'
                : 'Elk geslacht';
          const presetMatch = EGG_GOAL_PRESETS.find((p) => p.value === pen.targetEggCount);
          const goalSummaryLabel =
            selectedEval.isTwoStep && selectedEval.stepNumber === 1
              ? '1 tussen-Pal'
              : presetMatch?.hint
                ? `${pen.targetEggCount} (${presetMatch.hint})`
                : `${pen.targetEggCount} eieren`;

          const formatParentOptionLabel = (pal: ParsedPal): string => {
            const gSym = pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '?';
            const traitNames =
              pal.passives.length > 0
                ? pal.passives.map((pid) => resolvePassive(pid).name).join(', ')
                : '0 passives';
            return `${gSym} ${pal.location.label} · ${traitNames}`;
          };

          const newOrMatching = selectedEval.candidates.filter(
            (c) => c.isNew || c.qualifiesForGoal,
          );
          const olderCandidates = selectedEval.candidates.filter(
            (c) => !c.isNew && !c.qualifiesForGoal,
          );
          const visibleCandidates =
            showAllCandidates || newOrMatching.length === 0
              ? selectedEval.candidates.slice(0, 8)
              : newOrMatching.slice(0, 8);

          const renderParentGenderBadge = (pal?: ParsedPal) => {
            if (!pal || pal.gender === 'Unknown') return null;
            const isMale = pal.gender === 'Male';
            return (
              <span
                className="font-mono-tabular text-xs font-bold shrink-0"
                style={{ color: isMale ? 'var(--sem-paldium-text)' : 'var(--sem-negative)' }}
                aria-label={isMale ? 'Mannetje' : 'Vrouwtje'}
                title={isMale ? 'Mannetje (♂)' : 'Vrouwtje (♀)'}
              >
                {isMale ? '♂' : '♀'}
              </span>
            );
          };

          return (
            <section
              data-testid="active-pen-detail"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4"
            >
              {/* Top: Visual Recipe + Gender Status + Progress + Eggs Pill */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedEval.isTwoStep && (
                      <span
                        className="rounded-full border px-2.5 py-0.5 font-mono-tabular text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--sem-paldium-soft)',
                          borderColor: 'var(--sem-paldium-border)',
                          color: 'var(--sem-paldium-text)',
                        }}
                      >
                        Stap {selectedEval.stepNumber} van 2 → {finalSp.name}
                      </span>
                    )}
                    {pen.label && (
                      <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                        {pen.label}
                      </span>
                    )}
                    {selectedEval.parentGenderStatus === 'valid' && (
                      <span
                        data-testid="pen-gender-status-valid"
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--sem-optimal-soft)',
                          borderColor: 'var(--sem-optimal-border)',
                          color: 'var(--sem-optimal)',
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>♂ + ♀</span>
                      </span>
                    )}
                    {selectedEval.parentGenderStatus === 'same_gender' && (
                      <span
                        data-testid="pen-gender-status-same"
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--sem-negative-soft)',
                          borderColor: 'var(--sem-negative-border)',
                          color: 'var(--sem-negative)',
                        }}
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          Beide {selectedEval.liveParentA?.gender === 'Male' ? '♂' : '♀'} — Pal Reverser of andere ouder nodig
                        </span>
                      </span>
                    )}
                  </div>

                  {selectedEval.liveEggs && selectedEval.liveEggs.total > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('eggs')}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-tabular text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--sem-gold-soft)',
                        borderColor: 'var(--sem-gold-border)',
                        color: 'var(--sem-gold)',
                      }}
                    >
                      <Egg className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {selectedEval.liveEggs.total} eieren ({selectedEval.liveEggs.pen} pen ·{' '}
                        {selectedEval.liveEggs.incubator} inc · {selectedEval.liveEggs.chest} kist)
                      </span>
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 flex flex-col lg:flex-row lg:items-center gap-3">
                  {/* Parent A */}
                  <div className="flex-1 min-w-0 space-y-1.5" data-testid="pen-parent-a">
                    <div className="flex items-start gap-2.5">
                      <PalAvatar speciesId={pASp.id} size="md" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-bold text-sm text-[var(--text-primary)]">
                            {pASp.name}
                          </span>
                          {renderParentGenderBadge(selectedEval.liveParentA)}
                          {(selectedEval.liveParentA?.location.label ?? activeStep.parentACoord) && (
                            <CoordPill
                              label={selectedEval.liveParentA?.location.label ?? activeStep.parentACoord!}
                              size="sm"
                            />
                          )}
                        </div>
                        {selectedEval.liveParentA && selectedEval.liveParentA.passives.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {selectedEval.liveParentA.passives.map((pid, i) => (
                              <TraitPill key={`pa-${pid}-${i}`} passiveId={pid} compact />
                            ))}
                          </div>
                        )}
                        {selectedEval.parentAOptions.length > 1 && selectedEval.liveParentA && (
                          <div className="pt-0.5">
                            <label htmlFor={`pen-select-a-${pen.id}`} className="sr-only">
                              Kies specifieke {pASp.name} (Ouder A)
                            </label>
                            <select
                              id={`pen-select-a-${pen.id}`}
                              data-testid="pen-parent-a-select"
                              value={selectedEval.liveParentA.instanceId}
                              onChange={(e) => selectParentInstance('A', e.target.value)}
                              className="max-w-full min-h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-mono-tabular text-[var(--text-secondary)] cursor-pointer hover:border-[var(--border-strong)]"
                            >
                              {selectedEval.parentAOptions.map((opt) => (
                                <option key={opt.instanceId} value={opt.instanceId}>
                                  {formatParentOptionLabel(opt)}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="font-display text-lg font-bold text-[var(--text-muted)] self-center shrink-0">
                    +
                  </span>

                  {/* Parent B */}
                  <div className="flex-1 min-w-0 space-y-1.5" data-testid="pen-parent-b">
                    <div className="flex items-start gap-2.5">
                      <PalAvatar speciesId={pBSp.id} size="md" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display font-bold text-sm text-[var(--text-primary)]">
                            {pBSp.name}
                          </span>
                          {renderParentGenderBadge(selectedEval.liveParentB)}
                          {(selectedEval.liveParentB?.location.label ?? activeStep.parentBCoord) && (
                            <CoordPill
                              label={selectedEval.liveParentB?.location.label ?? activeStep.parentBCoord!}
                              size="sm"
                            />
                          )}
                        </div>
                        {selectedEval.liveParentB && selectedEval.liveParentB.passives.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {selectedEval.liveParentB.passives.map((pid, i) => (
                              <TraitPill key={`pb-${pid}-${i}`} passiveId={pid} compact />
                            ))}
                          </div>
                        )}
                        {selectedEval.parentBOptions.length > 1 && selectedEval.liveParentB && (
                          <div className="pt-0.5">
                            <label htmlFor={`pen-select-b-${pen.id}`} className="sr-only">
                              Kies specifieke {pBSp.name} (Ouder B)
                            </label>
                            <select
                              id={`pen-select-b-${pen.id}`}
                              data-testid="pen-parent-b-select"
                              value={selectedEval.liveParentB.instanceId}
                              onChange={(e) => selectParentInstance('B', e.target.value)}
                              className="max-w-full min-h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-mono-tabular text-[var(--text-secondary)] cursor-pointer hover:border-[var(--border-strong)]"
                            >
                              {selectedEval.parentBOptions.map((opt) => (
                                <option key={opt.instanceId} value={opt.instanceId}>
                                  {formatParentOptionLabel(opt)}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="h-5 w-5 text-[var(--text-muted)] self-center shrink-0 hidden lg:block" aria-hidden="true" />

                  {/* Child Result */}
                  <div className="flex items-center gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
                    <PalAvatar speciesId={childSp.id} size="md" />
                    <div>
                      <div className="font-display font-bold text-base text-[var(--sem-optimal)]">
                        {childSp.name}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {selectedEval.qualifyingNewCount} / {selectedEval.targetEggCount} nieuw gehatcht
                      </div>
                      {selectedEval.isTwoStep && selectedEval.stepNumber === 1 && selectedEval.step2Partner && (
                        <div className="font-mono-tabular text-[10px] text-[var(--text-muted)] mt-0.5">
                          Stap 2 partner: {resolveSpecies(selectedEval.step2Partner.speciesId).name}{' '}
                          {selectedEval.step2Partner.gender === 'Male'
                            ? '♂'
                            : selectedEval.step2Partner.gender === 'Female'
                              ? '♀'
                              : ''}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                  role="progressbar"
                  aria-valuenow={selectedEval.progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Voortgang fokdoel"
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${selectedEval.progressPct}%`,
                      backgroundColor: selectedEval.isStepComplete
                        ? 'var(--sem-optimal)'
                        : 'var(--sem-paldium)',
                    }}
                  />
                </div>

                {/* Single Primary Action when Step 1 is done */}
                {selectedEval.canAdvanceToStep2 && (
                  <div
                    className="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--sem-optimal-soft)',
                      borderColor: 'var(--sem-optimal-border)',
                      color: 'var(--sem-optimal)',
                    }}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Stap 1 ({childSp.name}) is binnen! Klaar om door te schakelen naar Stap 2.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateActivePen(pen.id, buildStep2TransitionPatch(pen, ownedPals))
                      }
                      className="min-h-10 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--sem-accent)',
                        color: 'var(--sem-accent-fg)',
                      }}
                    >
                      <span>Door naar Stap 2</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Progressive Disclosure: Compact Goal Summary Row (expands full presets, gender & 18 passives on click) */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] overflow-hidden">
                <button
                  type="button"
                  data-testid="pen-goal-toggle"
                  aria-expanded={goalEditorOpen}
                  onClick={() => setGoalEditorOpen((v) => !v)}
                  className="w-full min-h-11 px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular min-w-0">
                    <Sliders className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span className="font-semibold text-[var(--text-primary)]">
                      Doel: {goalSummaryLabel}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">{genderSummary}</span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">
                      {pen.desiredPassives.length} passives
                      {selectedEval.isTwoStep &&
                      selectedEval.stepNumber === 1 &&
                      selectedEval.step2TargetPassives &&
                      selectedEval.step2TargetPassives.length > pen.desiredPassives.length
                        ? ` (Einddoel Stap 2: ${selectedEval.step2TargetPassives.length})`
                        : ''}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1 shrink-0">
                    <span>{goalEditorOpen ? 'Sluit' : 'Doel aanpassen'}</span>
                    {goalEditorOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                </button>

                {goalEditorOpen && (
                  <div className="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* Egg Count Presets */}
                      <div className="space-y-2">
                        <span className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          Aantal eieren (Condense doel)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {EGG_GOAL_PRESETS.map((preset) => {
                            const active = pen.targetEggCount === preset.value;
                            return (
                              <button
                                key={preset.value}
                                type="button"
                                data-testid={`pen-goal-preset-${preset.value}`}
                                onClick={() =>
                                  updateActivePen(pen.id, { targetEggCount: preset.value })
                                }
                                className={`min-h-10 px-2.5 rounded-lg border font-mono-tabular text-xs cursor-pointer transition-colors ${
                                  active
                                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {preset.label}
                                {preset.hint ? ` (${preset.hint})` : ''}
                              </button>
                            );
                          })}
                          <label htmlFor="pen-custom-goal" className="sr-only">
                            Vrij aantal eieren (1-999)
                          </label>
                          <input
                            id="pen-custom-goal"
                            type="number"
                            min={1}
                            max={999}
                            value={pen.targetEggCount}
                            onChange={(e) =>
                              updateActivePen(pen.id, {
                                targetEggCount: clampEggGoal(Number(e.target.value)),
                              })
                            }
                            className="min-h-10 w-20 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs font-mono-tabular font-bold text-[var(--text-primary)] text-center"
                          />
                        </div>
                      </div>

                      {/* Desired Gender */}
                      <div className="space-y-2">
                        <span className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          Gewenst geslacht
                        </span>
                        <div className="inline-flex gap-1.5">
                          {(
                            [
                              { id: 'any', label: 'Maakt niet uit' },
                              { id: 'Male', label: '♂ Man' },
                              { id: 'Female', label: '♀ Vrouw' },
                            ] as Array<{ id: DesiredGender; label: string }>
                          ).map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => updateStepGender(g.id)}
                              aria-pressed={pen.desiredGender === g.id}
                              className={`min-h-10 px-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                                pen.desiredGender === g.id
                                  ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {g.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Desired Passives */}
                    <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          Gewenste passives op hatch ({pen.desiredPassives.length}/4)
                        </span>
                        {pen.desiredPassives.length > 0 && (
                          <button
                            type="button"
                            onClick={() => updateStepPassives([])}
                            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline cursor-pointer"
                          >
                            Wis passives
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from(
                          new Set([
                            ...pen.desiredPassives.map((p) => canonicalPassiveId(p)),
                            ...selectedEval.parentPassiveSuggestions.map((s) => s.passiveId),
                            ...POPULAR_DESIRED_PASSIVE_IDS.slice(0, 10),
                          ]),
                        )
                          .slice(0, 18)
                          .map((pid) => {
                            const selected = pen.desiredPassives
                              .map((p) => canonicalPassiveId(p))
                              .includes(pid);
                            return (
                              <button
                                key={pid}
                                type="button"
                                onClick={() => toggleDesiredPassive(pid)}
                                aria-pressed={selected}
                                className={`min-h-10 px-2 py-1 rounded-lg border transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-[var(--sem-optimal)] bg-[var(--sem-optimal-soft)] ring-1 ring-[var(--sem-optimal)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                                }`}
                              >
                                <TraitPill passiveId={pid} compact />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Primary Focus While Playing: Live Hatch Verification */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[var(--sem-paldium)]" aria-hidden="true" />
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      Live Hatch Verificatie ({selectedEval.newHatchesCount} nieuw sinds start)
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    {olderCandidates.length > 0 && newOrMatching.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCandidates((v) => !v)}
                        className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {showAllCandidates
                          ? 'Verberg oudere Pals'
                          : `Toon ook oudere (${olderCandidates.length})`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetBaseline}
                      className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5 cursor-pointer"
                      title="Zet huidige bezit als nieuw startpunt voor nieuwe hatches"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset baseline</span>
                    </button>
                  </div>
                </div>

                {selectedEval.candidates.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--text-secondary)] text-center">
                    Nog geen {childSp.name} in je save. Ververs je save via de bovenbalk zodra je eieren hebt uitgebroed.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {visibleCandidates.map((c) => (
                      <div
                        key={c.pal.instanceId}
                        className="rounded-lg border p-2.5 space-y-1.5"
                        style={
                          c.qualifiesForGoal
                            ? {
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                              }
                            : {
                                backgroundColor: 'var(--bg-surface-elevated)',
                                borderColor: 'var(--border-subtle)',
                              }
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
                              Lv.{c.pal.level}{' '}
                              {c.pal.gender === 'Male' ? '♂' : c.pal.gender === 'Female' ? '♀' : ''}
                            </span>
                            <CoordPill label={c.pal.location.label} size="sm" />
                            {c.isNew && (
                              <span
                                className="rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold"
                                style={{
                                  backgroundColor: 'var(--sem-paldium-soft)',
                                  color: 'var(--sem-paldium-text)',
                                }}
                              >
                                NIEUW
                              </span>
                            )}
                            {c.qualifiesForGoal && (
                              <span
                                className="rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold"
                                style={{
                                  backgroundColor: 'var(--sem-optimal)',
                                  color: 'var(--sem-optimal-fg)',
                                }}
                              >
                                MATCH!
                              </span>
                            )}
                          </div>
                          {c.pal.ivs && c.ivAvg !== null && (
                            <span className="font-mono-tabular text-[10px] font-semibold text-[var(--text-secondary)]">
                              IV {c.ivAvg} ({c.pal.ivs.hp}/{c.pal.ivs.attack}/{c.pal.ivs.defense})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {c.pal.passives.length === 0 ? (
                            <span className="text-[11px] text-[var(--text-muted)] italic">
                              0 passives
                            </span>
                          ) : (
                            c.pal.passives.map((pid, i) => (
                              <TraitPill key={`${pid}-${i}`} passiveId={pid} compact />
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })()}
    </div>
  );
};
