import React, { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { GuideSectionId } from '../../data/userGuide';

interface HelpSectionButtonProps {
  section: GuideSectionId;
  label?: string;
}

export const HelpSectionButton: React.FC<HelpSectionButtonProps> = ({
  section,
  label = 'Uitleg over dit scherm',
}) => {
  const openUserGuide = useAppStore((s) => s.openUserGuide);
  return (
    <button
      type="button"
      data-testid={`help-section-${section}`}
      onClick={() => openUserGuide(section)}
      aria-label={label}
      title={`${label} (sneltoets: ?)`}
      className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
    >
      <HelpCircle className="h-4 w-4" aria-hidden="true" />
    </button>
  );
};

export interface MetricFilterItem<T extends string> {
  id: T;
  label: string;
  count: number | string;
  tone?: 'default' | 'optimal' | 'gold' | 'negative' | 'paldium';
  testId?: string;
}

interface MetricFilterBarProps<T extends string> {
  items: Array<MetricFilterItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
}

function toneColor(tone?: MetricFilterItem<string>['tone']): string | undefined {
  switch (tone) {
    case 'optimal':
      return 'var(--sem-optimal)';
    case 'gold':
      return 'var(--sem-gold)';
    case 'negative':
      return 'var(--sem-negative)';
    case 'paldium':
      return 'var(--sem-paldium)';
    default:
      return undefined;
  }
}

export function MetricFilterBar<T extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
}: MetricFilterBarProps<T>): React.ReactElement {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1.5"
    >
      {items.map((item) => {
        const active = activeId === item.id;
        const accentText = toneColor(item.tone);
        return (
          <button
            key={item.id}
            type="button"
            data-testid={item.testId}
            aria-pressed={active}
            onClick={() => onSelect(item.id)}
            className={`min-h-11 sm:min-h-10 px-3 rounded-lg border text-xs font-mono-tabular inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] font-semibold shadow-xs'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{item.label}</span>
            <span
              className="font-bold"
              style={accentText ? { color: accentText } : undefined}
            >
              {item.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface DisclosureRowProps {
  summary: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  testId?: string;
  className?: string;
}

export const DisclosureRow: React.FC<DisclosureRowProps> = ({
  summary,
  children,
  defaultOpen = false,
  testId,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={className}>
      <button
        type="button"
        data-testid={testId}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-10 sm:min-h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="min-w-0 truncate text-left">{summary}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
};
