import React from 'react';

interface EfficiencyRingProps {
  value: number; // 0..100 (Roster Fit %)
  size?: number;
  strokeWidth?: number;
  subtitle?: string;
  tooltip?: string;
}

export const EfficiencyRing: React.FC<EfficiencyRingProps> = ({
  value,
  size = 54,
  strokeWidth = 4.5,
  subtitle,
  tooltip,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  // Strict color semantics: emerald for optimal >=80%, amber for action needed 55..79%, coral <55%
  const strokeColor =
    clamped >= 80
      ? 'var(--sem-optimal)'
      : clamped >= 55
        ? 'var(--sem-action)'
        : 'var(--sem-action-coral)';

  return (
    <div
      className="inline-flex flex-col items-center gap-1 shrink-0"
      title={tooltip ?? `Roster Fit ${clamped}%`}
    >
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        aria-label={`Roster Fit ${clamped}%`}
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
            className="transition-all duration-300"
          />
        </svg>
        <span className="absolute font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
          {clamped}%
        </span>
      </div>
      {subtitle && (
        <span className="font-mono-tabular text-[10px] leading-none text-[var(--text-muted)] whitespace-nowrap">
          {subtitle}
        </span>
      )}
    </div>
  );
};
