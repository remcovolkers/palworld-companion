import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  detectNicknamePrefixSuggestions,
  getMatchingExcludedPrefix,
  isPalExcludedByPrefix,
} from '../../utils/palFilters';

interface ExcludedPrefixControlProps {
  /** Compact collapsible row for the header Wereldregels popover (zero clutter when unused). */
  compact?: boolean;
  /** Test-id namespace so desktop popover and Save & Sync controls stay uniquely addressable. */
  testIdPrefix?: string;
}

export const ExcludedPrefixControl: React.FC<ExcludedPrefixControlProps> = ({
  compact = false,
  testIdPrefix = 'prefix-exclude',
}) => {
  const snapshot = useAppStore((s) => s.snapshot);
  const excludedNicknamePrefixes = useAppStore((s) => s.excludedNicknamePrefixes);
  const excludePrefixesFromBreeding = useAppStore((s) => s.excludePrefixesFromBreeding);
  const addExcludedNicknamePrefix = useAppStore((s) => s.addExcludedNicknamePrefix);
  const removeExcludedNicknamePrefix = useAppStore((s) => s.removeExcludedNicknamePrefix);
  const setExcludePrefixesFromBreeding = useAppStore((s) => s.setExcludePrefixesFromBreeding);

  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(!compact || excludedNicknamePrefixes.length > 0);

  const pals = snapshot?.pals ?? [];

  const matchedCount = useMemo(() => {
    if (excludedNicknamePrefixes.length === 0 || pals.length === 0) return 0;
    let c = 0;
    for (const p of pals) {
      if (isPalExcludedByPrefix(p, excludedNicknamePrefixes)) c += 1;
    }
    return c;
  }, [pals, excludedNicknamePrefixes]);

  const countByPrefix = useMemo(() => {
    const map = new Map<string, number>();
    if (excludedNicknamePrefixes.length === 0 || pals.length === 0) return map;
    for (const p of pals) {
      const m = getMatchingExcludedPrefix(p, excludedNicknamePrefixes);
      if (m) map.set(m, (map.get(m) ?? 0) + 1);
    }
    return map;
  }, [pals, excludedNicknamePrefixes]);

  const suggestions = useMemo(
    () => detectNicknamePrefixSuggestions(pals, excludedNicknamePrefixes, 2),
    [pals, excludedNicknamePrefixes],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    addExcludedNicknamePrefix(draft);
    setDraft('');
  };

  const summaryText =
    excludedNicknamePrefixes.length === 0
      ? 'Geen'
      : matchedCount > 0
        ? `${excludedNicknamePrefixes.join(', ')} · ${matchedCount}`
        : excludedNicknamePrefixes.join(', ');

  return (
    <div
      data-testid={`${testIdPrefix}-section`}
      className={
        compact
          ? 'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] overflow-hidden'
          : 'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 space-y-2.5'
      }
    >
      {compact ? (
        <button
          type="button"
          data-testid={`${testIdPrefix}-toggle`}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="w-full min-h-10 px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
        >
          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
            Naam-prefixes uitsluiten
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
            <span className="max-w-[120px] truncate">{summaryText}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            )}
          </span>
        </button>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
              Naam-prefixes uitsluiten van bases
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Pals waarvan de bijnaam met deze tekst begint (bijv.{' '}
              <code className="font-mono-tabular">EXP</code>) blijven buiten bases &amp; fodder.
            </div>
          </div>
          {excludedNicknamePrefixes.length > 0 && (
            <span
              data-testid={`${testIdPrefix}-count`}
              className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              {matchedCount} {matchedCount === 1 ? 'Pal' : 'Pals'}
            </span>
          )}
        </div>
      )}

      {expanded && (
        <div className={compact ? 'px-2.5 pb-2.5 pt-1 border-t border-[var(--border-subtle)] space-y-2' : 'space-y-2'}>
          {compact && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>Sluit bijnamen met deze start uit van bases &amp; fodder.</span>
              {excludedNicknamePrefixes.length > 0 && (
                <span
                  data-testid={`${testIdPrefix}-count`}
                  className="font-mono-tabular font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {matchedCount} Pals
                </span>
              )}
            </div>
          )}

          {/* Compact Input + Neutral Add Button */}
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
            <label htmlFor={`${testIdPrefix}-input`} className="sr-only">
              Naam-prefix toevoegen
            </label>
            <input
              id={`${testIdPrefix}-input`}
              data-testid={`${testIdPrefix}-input`}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="bijv. EXP"
              maxLength={24}
              className="min-w-0 flex-1 min-h-10 sm:min-h-9 px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
            />
            <button
              type="submit"
              data-testid={`${testIdPrefix}-add`}
              disabled={!draft.trim()}
              title="Voeg naam-prefix toe"
              className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Voeg toe</span>
            </button>
          </form>

          {/* Active Prefix Chips */}
          {excludedNicknamePrefixes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {excludedNicknamePrefixes.map((prefix) => {
                const hits = countByPrefix.get(prefix) ?? 0;
                return (
                  <button
                    key={prefix}
                    type="button"
                    data-testid={`${testIdPrefix}-chip-${prefix.toLowerCase()}`}
                    onClick={() => removeExcludedNicknamePrefix(prefix)}
                    aria-label={`Verwijder prefix ${prefix}`}
                    title={`Klik om prefix "${prefix}" te verwijderen`}
                    className="min-h-9 sm:min-h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--sem-action-coral)] text-xs font-mono-tabular font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{prefix}</span>
                    {pals.length > 0 && (
                      <span className="text-[11px] font-normal text-[var(--text-muted)]">
                        ({hits})
                      </span>
                    )}
                    <X className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Auto-detected recurring nickname prefixes from save (max 3, 1-click add) */}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Gevonden:</span>
              {suggestions.map((sug) => (
                <button
                  key={sug.prefix}
                  type="button"
                  data-testid={`${testIdPrefix}-suggest-${sug.prefix.toLowerCase()}`}
                  onClick={() => addExcludedNicknamePrefix(sug.prefix)}
                  className="min-h-9 sm:min-h-8 px-2 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-solid hover:border-[var(--text-secondary)] text-[11px] font-mono-tabular text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>{sug.prefix}</span>
                  <span className="text-[var(--text-muted)]">({sug.count})</span>
                </button>
              ))}
            </div>
          )}

          {/* Progressive disclosure: only show Breeding toggle once >= 1 prefix is active */}
          {excludedNicknamePrefixes.length > 0 && (
            <label className="pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs cursor-pointer select-none">
              <span className="text-[var(--text-secondary)]">
                Ook uitsluiten van Breeding
              </span>
              <input
                type="checkbox"
                data-testid={`${testIdPrefix}-breeding-toggle`}
                checked={excludePrefixesFromBreeding}
                onChange={(e) => setExcludePrefixesFromBreeding(e.target.checked)}
                className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
};
