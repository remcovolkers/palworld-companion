import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  MessageSquarePlus,
  MoreHorizontal,
  Search,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_PAGES,
  buildBulkFeedbackPrompt,
  buildGitHubIssueUrl,
  buildSingleFeedbackPrompt,
  copyTextToClipboard,
  formatContextSummary,
  formatFeedbackDate,
  formatStatusLabel,
  selectPromptTargetItems,
} from '../../engines/feedbackPrompts';
import { useAppStore } from '../../store/useAppStore';
import { MetricFilterBar } from '../common/CalmPrimitives';
import type {
  FeedbackCategory,
  FeedbackItem,
  FeedbackPage,
  FeedbackStatus,
} from '../../types/palworld';

type StatusFilter = 'all' | FeedbackStatus;

function categoryPillStyle(cat: FeedbackCategory): React.CSSProperties {
  if (cat === 'Bug') {
    return {
      backgroundColor: 'var(--sem-negative-soft)',
      borderColor: 'var(--sem-negative-border)',
      color: 'var(--sem-negative)',
    };
  }
  if (cat === 'Idee') {
    return {
      backgroundColor: 'var(--sem-paldium-soft)',
      borderColor: 'var(--sem-paldium-border)',
      color: 'var(--sem-paldium-text)',
    };
  }
  if (cat === 'Verbetering') {
    return {
      backgroundColor: 'var(--sem-gold-soft)',
      borderColor: 'var(--sem-gold-border)',
      color: 'var(--sem-gold)',
    };
  }
  return {
    backgroundColor: 'var(--el-dark-soft)',
    borderColor: 'var(--el-dark-border)',
    color: 'var(--el-dark)',
  };
}

export const FeedbackHubView: React.FC = () => {
  const feedbackItems = useAppStore((s) => s.feedbackItems);
  const openFeedbackComposer = useAppStore((s) => s.openFeedbackComposer);
  const openFeedbackEditor = useAppStore((s) => s.openFeedbackEditor);
  const cycleFeedbackStatus = useAppStore((s) => s.cycleFeedbackStatus);
  const markFeedbackItemsInProgress = useAppStore((s) => s.markFeedbackItemsInProgress);
  const deleteFeedbackItem = useAppStore((s) => s.deleteFeedbackItem);
  const clearDoneFeedbackItems = useAppStore((s) => s.clearDoneFeedbackItems);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [pageFilter, setPageFilter] = useState<'ALL' | FeedbackPage>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FeedbackCategory>('ALL');
  const [search, setSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastBulkCopiedOpenIds, setLastBulkCopiedOpenIds] = useState<string[]>([]);
  const [lightboxItem, setLightboxItem] = useState<FeedbackItem | null>(null);
  const [openMenuItemId, setOpenMenuItemId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (!openMenuItemId) return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-feedback-item-menu]')) {
        setOpenMenuItemId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openMenuItemId) {
        setOpenMenuItemId(null);
        return;
      }
      if (lightboxItem) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if (!isEditable && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, [lightboxItem, openMenuItemId]);

  const sortedItems = useMemo(() => {
    const statusOrder: Record<FeedbackStatus, number> = { in_progress: 0, open: 1, done: 2 };
    return [...feedbackItems].sort((a, b) => {
      const s = statusOrder[a.status] - statusOrder[b.status];
      if (s !== 0) return s;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [feedbackItems]);

  const stats = useMemo(() => {
    const open = feedbackItems.filter((i) => i.status === 'open').length;
    const inProgress = feedbackItems.filter((i) => i.status === 'in_progress').length;
    const done = feedbackItems.filter((i) => i.status === 'done').length;
    const total = feedbackItems.length;
    const donePct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, open, inProgress, done, donePct };
  }, [feedbackItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (pageFilter !== 'ALL' && item.page !== pageFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.description} ${item.page} ${item.category} ${
        item.context ? formatContextSummary(item.context) : ''
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [sortedItems, statusFilter, pageFilter, categoryFilter, search]);

  const promptTargetItems = useMemo(
    () => selectPromptTargetItems(filteredItems, statusFilter),
    [filteredItems, statusFilter],
  );

  const triggerCopiedBadge = (key: string) => {
    setCopiedKey(key);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
      copyTimerRef.current = null;
    }, 2200);
  };

  const handleCopySingle = async (item: FeedbackItem) => {
    const ok = await copyTextToClipboard(buildSingleFeedbackPrompt(item));
    if (ok) triggerCopiedBadge(item.id);
  };

  const handleCopyBulk = async () => {
    const text = buildBulkFeedbackPrompt(promptTargetItems);
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      triggerCopiedBadge('bulk');
      const openIds = promptTargetItems.filter((i) => i.status === 'open').map((i) => i.id);
      setLastBulkCopiedOpenIds(openIds);
    }
  };

  const handleMarkCopiedInProgress = () => {
    if (lastBulkCopiedOpenIds.length === 0) return;
    markFeedbackItemsInProgress(lastBulkCopiedOpenIds);
    setLastBulkCopiedOpenIds([]);
  };

  const handleOpenNew = () => {
    openFeedbackComposer(pageFilter !== 'ALL' ? pageFilter : 'Algemeen / Hele app');
  };

  const hasPromptTargets = promptTargetItems.length > 0;

  return (
    <div className="space-y-4" data-testid="feedback-hub-view">
      {/* Compact Header + Single Primary CTA + Thin Progress Bar */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              Feedback Hub &amp; To-Do
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Lokaal opgeslagen met schermcontext &amp; screenshots · sneltoetsen{' '}
              <kbd className="font-mono-tabular">F</kbd> en <kbd className="font-mono-tabular">/</kbd>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasPromptTargets && (
              <button
                type="button"
                data-testid="hub-copy-bulk-prompt-btn"
                onClick={() => void handleCopyBulk()}
                className="min-h-11 px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={
                  copiedKey === 'bulk'
                    ? {
                        backgroundColor: 'var(--sem-optimal)',
                        color: 'var(--sem-optimal-fg)',
                      }
                    : {
                        backgroundColor: 'var(--sem-accent)',
                        color: 'var(--sem-accent-fg)',
                      }
                }
                title="Kopieer alle openstaande/zichtbare feedback-items als één prompt voor in de chat"
              >
                {copiedKey === 'bulk' ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {copiedKey === 'bulk'
                    ? 'Gekopieerd!'
                    : `Copy to prompt (${promptTargetItems.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="hub-new-feedback-btn"
              onClick={handleOpenNew}
              className={`min-h-11 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                hasPromptTargets
                  ? 'border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)]'
                  : ''
              }`}
              style={
                !hasPromptTargets
                  ? {
                      backgroundColor: 'var(--sem-accent)',
                      color: 'var(--sem-accent-fg)',
                    }
                  : undefined
              }
            >
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              <span>Nieuwe feedback</span>
            </button>

            {stats.done > 0 && (
              <button
                type="button"
                data-testid="hub-clear-done-btn"
                onClick={clearDoneFeedbackItems}
                className="min-h-11 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-negative-border)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--sem-negative)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Wis afgeronde ({stats.done})</span>
              </button>
            )}
          </div>
        </div>

        {/* Post-bulk-copy quick action */}
        {lastBulkCopiedOpenIds.length > 0 && (
          <div
            data-testid="hub-mark-copied-in-progress-bar"
            className="rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: 'var(--sem-optimal-soft)',
              borderColor: 'var(--sem-optimal-border)',
            }}
          >
            <span className="font-medium text-[var(--text-primary)]">
              <strong style={{ color: 'var(--sem-optimal)' }}>Prompt gekopieerd!</strong>{' '}
              {lastBulkCopiedOpenIds.length} open{' '}
              {lastBulkCopiedOpenIds.length === 1 ? 'melding' : 'meldingen'} op <strong>Bezig</strong>{' '}
              zetten?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="hub-mark-copied-in-progress-btn"
                onClick={handleMarkCopiedInProgress}
                className="min-h-10 sm:min-h-9 px-3 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--sem-optimal)',
                  color: 'var(--sem-optimal-fg)',
                }}
              >
                Markeer als Bezig ({lastBulkCopiedOpenIds.length})
              </button>
              <button
                type="button"
                onClick={() => setLastBulkCopiedOpenIds([])}
                aria-label="Sluit suggestie"
                className="h-10 w-10 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Slim Progress Line + Unified Clickable Metric-Filter Bar */}
        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 text-xs font-mono-tabular">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
              role="progressbar"
              aria-valuenow={stats.donePct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Voortgang feedback to-do lijst"
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${stats.donePct}%`,
                  backgroundColor: 'var(--sem-optimal)',
                }}
              />
            </div>
            <span className="font-semibold shrink-0" style={{ color: 'var(--sem-optimal)' }}>
              {stats.donePct}% afgerond
            </span>
          </div>

          <MetricFilterBar<StatusFilter>
            ariaLabel="Filter op status"
            activeId={statusFilter}
            onSelect={setStatusFilter}
            items={[
              { id: 'all', label: 'Alle', count: stats.total, testId: 'hub-status-all' },
              { id: 'open', label: 'Open', count: stats.open, testId: 'hub-status-open' },
              {
                id: 'in_progress',
                label: 'Bezig',
                count: stats.inProgress,
                tone: stats.inProgress > 0 ? 'gold' : 'default',
                testId: 'hub-status-in_progress',
              },
              {
                id: 'done',
                label: 'Afgerond',
                count: stats.done,
                tone: stats.done > 0 ? 'optimal' : 'default',
                testId: 'hub-status-done',
              },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className="relative">
              <label htmlFor="feedback-hub-search" className="sr-only">
                Zoek in Feedback Hub
              </label>
              <Search
                className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="feedback-hub-search"
                data-testid="hub-search-input"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Zoek (druk /)..."
                className="min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-9 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Zoektekst wissen"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 h-10 w-10 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div>
              <label htmlFor="hub-page-filter" className="sr-only">
                Filter op scherm
              </label>
              <select
                id="hub-page-filter"
                data-testid="hub-page-filter"
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value as 'ALL' | FeedbackPage)}
                className="min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
              >
                <option value="ALL" className="bg-[var(--bg-surface)]">
                  Alle schermen
                </option>
                {FEEDBACK_PAGES.map((p) => (
                  <option key={p} value={p} className="bg-[var(--bg-surface)]">
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hub-cat-filter" className="sr-only">
                Filter op categorie
              </label>
              <select
                id="hub-cat-filter"
                data-testid="hub-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | FeedbackCategory)}
                className="min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs sm:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] cursor-pointer"
              >
                <option value="ALL" className="bg-[var(--bg-surface)]">
                  Alle categorieën
                </option>
                {FEEDBACK_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[var(--bg-surface)]">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* To-Do Items List (single status control + compact ⋯ overflow menu per item) */}
      {filteredItems.length === 0 ? (
        <section
          data-testid="hub-empty-state"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3"
        >
          <CheckCircle2 className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
            Geen feedback-items gevonden
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {feedbackItems.length === 0
              ? 'Druk overal in de app op F (of open het Menu) om direct feedback met schermcontext vast te leggen.'
              : 'Pas je filters of zoekterm aan om andere items te zien.'}
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const menuIsOpen = openMenuItemId === item.id;
            return (
              <article
                key={item.id}
                data-testid={`feedback-item-${item.id}`}
                className={`rounded-xl border p-4 flex items-start gap-3 ${
                  item.status === 'done'
                    ? 'border-[var(--sem-optimal-border)] bg-[var(--bg-surface-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                {/* Single Status Control: 1-Click Status Cycle (Open → Bezig → Afgerond) */}
                <button
                  type="button"
                  data-testid={`feedback-cycle-${item.id}`}
                  onClick={() => cycleFeedbackStatus(item.id)}
                  aria-label={`Status wisselen voor ${item.title} (nu ${formatStatusLabel(item.status)})`}
                  title={`Status: ${formatStatusLabel(item.status)} — klik om te wisselen`}
                  className="min-h-11 min-w-11 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  style={
                    item.status === 'done'
                      ? {
                          backgroundColor: 'var(--sem-optimal)',
                          borderColor: 'var(--sem-optimal)',
                          color: 'var(--sem-optimal-fg)',
                        }
                      : item.status === 'in_progress'
                        ? {
                            backgroundColor: 'var(--sem-gold-soft)',
                            borderColor: 'var(--sem-gold-border)',
                            color: 'var(--sem-gold)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface-elevated)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--text-muted)',
                          }
                  }
                >
                  {item.status === 'done' ? (
                    <Check className="h-5 w-5" aria-hidden="true" />
                  ) : item.status === 'in_progress' ? (
                    <Clock className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <span
                      className="h-3.5 w-3.5 rounded-full border-2 border-current"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {/* Content */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-full border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold"
                      style={categoryPillStyle(item.category)}
                    >
                      {item.category}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      {item.page}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                      · {formatStatusLabel(item.status)}
                    </span>
                  </div>

                  <h2
                    className={`font-display text-base font-bold text-[var(--text-primary)] ${
                      item.status === 'done' ? 'line-through' : ''
                    }`}
                  >
                    {item.title}
                  </h2>

                  {item.description && (
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  {item.context && (
                    <div className="inline-flex items-start gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-2.5 py-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      <Sparkles
                        className="h-3.5 w-3.5 text-[var(--sem-paldium)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{formatContextSummary(item.context)}</span>
                    </div>
                  )}

                  {item.screenshotDataUrl && (
                    <div>
                      <button
                        type="button"
                        data-testid={`feedback-thumb-${item.id}`}
                        onClick={() => setLightboxItem(item)}
                        className="group relative inline-flex rounded-lg overflow-hidden border border-[var(--border-strong)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sem-paldium)]"
                        title="Klik om screenshot groot te bekijken"
                      >
                        <img
                          src={item.screenshotDataUrl}
                          alt={`Screenshot bij ${item.title}`}
                          className="h-24 w-40 object-cover"
                        />
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-white inline-flex items-center gap-1">
                          <ZoomIn className="h-3 w-3" aria-hidden="true" />
                          <span>Vergroot</span>
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Clean Footer: Timestamp + Prompt Button + Compact Overflow Menu */}
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                      {formatFeedbackDate(item.createdAt)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`feedback-copy-prompt-${item.id}`}
                        onClick={() => void handleCopySingle(item)}
                        className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] font-mono-tabular text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                        style={
                          copiedKey === item.id
                            ? {
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }
                            : undefined
                        }
                      >
                        {copiedKey === item.id ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedKey === item.id ? 'Gekopieerd' : 'Prompt'}</span>
                      </button>

                      {/* Progressive Disclosure Overflow Menu (Bewerk, GitHub Issue, Verwijder) */}
                      <div className="relative" data-feedback-item-menu>
                        <button
                          type="button"
                          aria-label={`Meer acties voor ${item.title}`}
                          aria-expanded={menuIsOpen}
                          aria-haspopup="menu"
                          onClick={() => setOpenMenuItemId(menuIsOpen ? null : item.id)}
                          className="min-h-10 min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </button>

                        {menuIsOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 bottom-full mb-1.5 w-48 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-1.5 space-y-0.5 z-30"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuItemId(null);
                                openFeedbackEditor(item.id);
                              }}
                              className="w-full min-h-10 px-2.5 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs font-medium text-[var(--text-primary)] flex items-center gap-2 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                              <span>Bewerken</span>
                            </button>

                            <a
                              role="menuitem"
                              href={buildGitHubIssueUrl(item)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setOpenMenuItemId(null)}
                              className="w-full min-h-10 px-2.5 rounded-lg hover:bg-[var(--bg-surface-elevated)] text-left text-xs font-medium text-[var(--text-primary)] flex items-center gap-2"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                              <span>Open GitHub Issue</span>
                            </a>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuItemId(null);
                                deleteFeedbackItem(item.id);
                              }}
                              className="w-full min-h-10 px-2.5 rounded-lg hover:bg-[var(--sem-negative-soft)] text-left text-xs font-medium text-[var(--sem-negative)] flex items-center gap-2 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Verwijderen</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Screenshot Lightbox Modal */}
      <Dialog.Root
        open={Boolean(lightboxItem)}
        onOpenChange={(next) => {
          if (!next) setLightboxItem(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            data-feedback-capture-ignore="true"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px]"
          />
          <Dialog.Content
            data-testid="feedback-lightbox-modal"
            data-feedback-capture-ignore="true"
            className="fixed z-50 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-1.5rem)] max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
          >
            {lightboxItem && (
              <>
                <div className="shrink-0 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Dialog.Title className="font-display font-bold text-sm sm:text-base truncate">
                      {lightboxItem.title}
                    </Dialog.Title>
                    <Dialog.Description className="font-mono-tabular text-xs text-[var(--text-secondary)] truncate">
                      {lightboxItem.page} · {lightboxItem.screenshotName ?? 'screenshot.jpg'}
                    </Dialog.Description>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Sluit screenshot"
                      className="min-h-11 min-w-11 sm:min-h-10 sm:min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="flex-1 min-h-0 overflow-auto p-4 bg-[var(--bg-canvas)] flex items-center justify-center">
                  {lightboxItem.screenshotDataUrl && (
                    <img
                      src={lightboxItem.screenshotDataUrl}
                      alt={`Screenshot bij ${lightboxItem.title}`}
                      className="max-w-full max-h-[68dvh] rounded-lg border border-[var(--border-subtle)] object-contain"
                    />
                  )}
                </div>

                <div className="shrink-0 px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-end gap-2">
                  {lightboxItem.screenshotDataUrl && (
                    <a
                      href={lightboxItem.screenshotDataUrl}
                      download={lightboxItem.screenshotName ?? 'palforge-feedback.jpg'}
                      className="min-h-11 sm:min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                    >
                      <Download className="h-4 w-4 text-[var(--sem-paldium)]" aria-hidden="true" />
                      <span>Download afbeelding</span>
                    </a>
                  )}
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="min-h-11 sm:min-h-10 px-4 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--sem-accent)',
                        color: 'var(--sem-accent-fg)',
                      }}
                    >
                      Sluiten
                    </button>
                  </Dialog.Close>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
