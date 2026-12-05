import React from 'react';

interface EfficiencyRingProps {
  value: number; // 0..100 (Roster Fit % or occupancy % in paldium mode)
  size?: number;
  strokeWidth?: number;
  subtitle?: string;
  tooltip?: string;
  emptyLabel?: string; // Renders neutral placeholder ring when a base has 0 roles & 0 active Pals
  centerLabel?: string; // Optional custom center text (e.g. '10/15' for Vrij beheer)
  tone?: 'auto' | 'paldium';
}

export const EfficiencyRing: React.FC<EfficiencyRingProps> = ({
  value,
  size = 54,
  strokeWidth = 4.5,
  subtitle,
  tooltip,
  emptyLabel,
  centerLabel,
  tone = 'auto',
}) => {
  const isEmpty = Boolean(emptyLabel);
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = isEmpty ? circumference : circumference * (1 - clamped / 100);

  // Strict color semantics: emerald for optimal >=80%, amber for action needed 55..79%, coral <55%
  const strokeColor = isEmpty
    ? 'var(--border-strong)'
    : tone === 'paldium'
      ? 'var(--sem-paldium)'
      : clamped >= 80
        ? 'var(--sem-optimal)'
        : clamped >= 55
          ? 'var(--sem-action)'
          : 'var(--sem-action-coral)';

  return (
    <div
      className="inline-flex flex-col items-center gap-1 shrink-0"
      title={tooltip ?? (isEmpty ? 'Nog geen rollen ingesteld' : `Roster Fit ${clamped}%`)}
    >
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        aria-label={
          isEmpty
            ? 'Geen rollen ingesteld'
            : centerLabel
              ? `${centerLabel} ${subtitle ?? ''}`.trim()
              : `Roster Fit ${clamped}%`
        }
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={strokeWidth}
          />
          {!isEmpty && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-300"
            />
          )}
        </svg>
        <span
          className={`absolute font-mono-tabular font-bold ${
            centerLabel ? 'text-[11px]' : 'text-xs'
          } ${isEmpty ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}
        >
          {isEmpty ? '—' : (centerLabel ?? `${clamped}%`)}
        </span>
      </div>
      {(emptyLabel || subtitle) && (
        <span className="font-mono-tabular text-[10px] leading-none text-[var(--text-muted)] whitespace-nowrap">
          {emptyLabel ?? subtitle}
        </span>
      )}
    </div>
  );
};
