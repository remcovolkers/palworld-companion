import React from 'react';
import { resolvePassive } from '../../data/registry';

interface TraitPillProps {
  passiveId: string;
  compact?: boolean;
  highlightMissing?: boolean;
}

/**
 * Palworld-authentic passive tier chip:
 * - Rainbow (Tier 4): subtle prismatic cyan-gold-violet sheen + ✦ pip
 * - Gold (Tier 3): warm gold tint + ▲ pip
 * - Silver (Tier 2): crisp elevated border + silver dot
 * - White (Tier 1): clean neutral chip
 * - Negative: readable coral-tinted chip + ▼ pip (no hard-to-read strikethrough)
 * - Unknown future patch passive: discreet '?' marker with tooltip instead of noisy 'NEW'
 */
export const TraitPill: React.FC<TraitPillProps> = ({
  passiveId,
  compact = false,
  highlightMissing = false,
}) => {
  const def = resolvePassive(passiveId);
  const isRainbow = def.tier === 'rainbow';
  const isGold = def.tier === 'gold';
  const isSilver = def.tier === 'silver';
  const isNegative = def.tier === 'negative';
  const isPositiveWhiteBaseTrait =
    def.tier === 'white' &&
    !def.isUnknownFallback &&
    (def.workSpeedBonus > 0 ||
      def.moveSpeedBonus > 0 ||
      def.sanDrainReduction > 0 ||
      def.hungerReduction > 0 ||
      def.breedingSpeedBonus > 0 ||
      def.isNocturnal);

  let styleClass =
    'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]';
  let inlineStyle: React.CSSProperties | undefined;

  if (highlightMissing) {
    styleClass =
      'bg-[var(--sem-action-soft)] border-[var(--sem-action-border)] text-[var(--sem-action)] border-dashed font-medium';
  } else if (isRainbow) {
    styleClass = 'font-semibold';
    inlineStyle = {
      background: 'var(--sem-rainbow-bg)',
      borderColor: 'var(--sem-rainbow-border)',
      color: 'var(--sem-rainbow-text)',
    };
  } else if (isGold) {
    styleClass = 'font-medium';
    inlineStyle = {
      backgroundColor: 'var(--sem-gold-soft)',
      borderColor: 'var(--sem-gold-border)',
      color: 'var(--sem-gold)',
    };
  } else if (isSilver || isPositiveWhiteBaseTrait) {
    styleClass =
      'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium';
  } else if (isNegative) {
    styleClass = 'font-medium';
    inlineStyle = {
      backgroundColor: 'var(--sem-negative-soft)',
      borderColor: 'var(--sem-negative-border)',
      color: 'var(--sem-negative)',
    };
  }

  return (
    <span
      title={`${def.name}: ${def.description}`}
      style={inlineStyle}
      className={`inline-flex items-center gap-1 rounded border leading-snug whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
      } ${styleClass}`}
    >
      {isRainbow && !highlightMissing && (
        <span className="text-[10px] leading-none shrink-0" aria-hidden="true">
          ✦
        </span>
      )}
      {isGold && !highlightMissing && (
        <span className="text-[8px] leading-none shrink-0" aria-hidden="true">
          ▲
        </span>
      )}
      {(isSilver || isPositiveWhiteBaseTrait) && !highlightMissing && (
        <span
          className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${
            isSilver ? 'bg-[var(--text-secondary)]' : 'bg-[var(--sem-paldium)]'
          }`}
          aria-hidden="true"
        />
      )}
      {isNegative && !highlightMissing && (
        <span className="text-[8px] leading-none shrink-0" aria-hidden="true">
          ▼
        </span>
      )}
      <span className="truncate max-w-[175px] leading-snug">{def.name}</span>
      {def.isUnknownFallback && (
        <span
          className="text-[10px] opacity-65 font-mono-tabular"
          title="Onbekende passive uit nieuwere Palworld-patch"
        >
          ?
        </span>
      )}
    </span>
  );
};

/**
 * Splits coordinate labels such as `Main Production Base · S.12` on the last ` · `
 * so the trailing slot identifier (` · S.12`) is NEVER truncated away on narrow badges.
 */
export function splitCoordLabel(label: string): { prefix: string; suffix: string | null } {
  const sepIdx = label.lastIndexOf(' · ');
  if (sepIdx > 0 && sepIdx + 3 < label.length) {
    return {
      prefix: label.slice(0, sepIdx),
      suffix: label.slice(sepIdx),
    };
  }
  return { prefix: label, suffix: null };
}

interface CoordPillProps {
  label: string;
  size?: 'sm' | 'md';
}

/**
 * High-contrast inverted Palbox / Base coordinate pill (e.g. `P.4 · S.12` or `Main Production… · S.12`)
 * engineered so the slot number suffix ALWAYS stays intact and legible at 80cm distance.
 */
export const CoordPill: React.FC<CoordPillProps> = ({ label, size = 'md' }) => {
  const { prefix, suffix } = splitCoordLabel(label);
  return (
    <span
      title={label}
      className={`inline-flex items-center rounded font-mono-tabular font-semibold tracking-tight whitespace-nowrap min-w-0 max-w-[min(100%,196px)] overflow-hidden leading-snug ${
        size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      }`}
      style={{
        backgroundColor: 'var(--sem-coord-bg)',
        color: 'var(--sem-coord-text)',
      }}
    >
      <span className="truncate min-w-0">{prefix}</span>
      {suffix && <span className="shrink-0 whitespace-pre">{suffix}</span>}
    </span>
  );
};
