import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  Camera,
  ExternalLink,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_PAGES,
  buildGitHubIssueUrl,
  formatContextSummary,
} from '../../engines/feedbackPrompts';
import {
  capturePalforgeViewport,
  compressScreenshotFile,
  type ProcessedScreenshot,
} from '../../utils/screenshotUtils';
import { useAppStore } from '../../store/useAppStore';
import type { FeedbackCategory, FeedbackPage } from '../../types/palworld';

export const FeedbackComposerModal: React.FC = () => {
  const open = useAppStore((s) => s.feedbackComposerOpen);
  const editingItemId = useAppStore((s) => s.feedbackEditingItemId);
  const defaultPage = useAppStore((s) => s.feedbackDefaultPage);
  const contextDraft = useAppStore((s) => s.feedbackContextDraft);
  const feedbackItems = useAppStore((s) => s.feedbackItems);
  const activeTab = useAppStore((s) => s.activeTab);
  const closeComposer = useAppStore((s) => s.closeFeedbackComposer);
  const addFeedbackItem = useAppStore((s) => s.addFeedbackItem);
  const updateFeedbackItem = useAppStore((s) => s.updateFeedbackItem);
  const setActiveTab = useAppStore((s) => s.setActiveTab);

  const editingItem = editingItemId
    ? feedbackItems.find((x) => x.id === editingItemId) ?? null
    : null;
  const isEditMode = editingItem !== null;

  const [page, setPage] = useState<FeedbackPage>(defaultPage);
  const [category, setCategory] = useState<FeedbackCategory>('Idee');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [screenshot, setScreenshot] = useState<ProcessedScreenshot | null>(null);
  const [isProcessingShot, setIsProcessingShot] = useState(false);
  const [shotError, setShotError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Sync form state whenever the composer opens
  useEffect(() => {
    if (!open) return;
    setShotError(null);
    setIsDragOver(false);
    if (editingItem) {
      setPage(editingItem.page);
      setCategory(editingItem.category);
      setTitle(editingItem.title);
      setDescription(editingItem.description);
      setIncludeContext(Boolean(editingItem.context));
      setScreenshot(
        editingItem.screenshotDataUrl
          ? {
              dataUrl: editingItem.screenshotDataUrl,
              fileName: editingItem.screenshotName ?? 'screenshot.jpg',
              sizeKb: editingItem.screenshotSizeKb ?? 0,
            }
          : null,
      );
    } else {
      setPage(defaultPage);
      setCategory('Idee');
      setTitle('');
      setDescription('');
      setIncludeContext(true);
      setScreenshot(null);
    }
  }, [open, editingItem, defaultPage]);

  // Global Ctrl+V screenshot paste while modal is open
  useEffect(() => {
    if (!open) return;
    const onPaste = async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        if (entry && entry.type.startsWith('image/')) {
          const file = entry.getAsFile();
          if (file) {
            event.preventDefault();
            await handleFileAttach(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]);

  const handleFileAttach = async (file: File) => {
    setShotError(null);
    setIsProcessingShot(true);
    try {
      const processed = await compressScreenshotFile(file);
      setScreenshot(processed);
    } catch (err) {
      setShotError(err instanceof Error ? err.message : 'Kon screenshot niet verwerken.');
    } finally {
      setIsProcessingShot(false);
    }
  };

  const handleAutoScreenshot = async () => {
    setShotError(null);
    setIsProcessingShot(true);
    try {
      const captured = await capturePalforgeViewport();
      setScreenshot(captured);
    } catch (err) {
      setShotError(
        err instanceof Error
          ? err.message
          : 'Auto-screenshot mislukt — plak handmatig met Ctrl+V.',
      );
    } finally {
      setIsProcessingShot(false);
    }
  };

  const handleSubmit = (openGitHubIssue: boolean) => {
    const cleanTitle = title.trim();
    if (!cleanTitle || isProcessingShot) return;

    if (editingItem) {
      updateFeedbackItem(editingItem.id, {
        page,
        category,
        title: cleanTitle,
        description,
        screenshotDataUrl: screenshot?.dataUrl,
        screenshotName: screenshot?.fileName,
        screenshotSizeKb: screenshot?.sizeKb,
      });
    } else {
      const created = addFeedbackItem({
        page,
        category,
        title: cleanTitle,
        description,
        includeContext,
        screenshotDataUrl: screenshot?.dataUrl,
        screenshotName: screenshot?.fileName,
        screenshotSizeKb: screenshot?.sizeKb,
      });
      if (openGitHubIssue && typeof window !== 'undefined') {
        window.open(buildGitHubIssueUrl(created), '_blank', 'noopener,noreferrer');
      }
    }

    closeComposer();
  };

  const openCount = feedbackItems.filter((i) => i.status !== 'done').length;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) closeComposer();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          data-feedback-capture-ignore="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[1.5px]"
        />
        <Dialog.Content
          data-testid="feedback-composer-modal"
          data-feedback-capture-ignore="true"
          className="fixed z-50 inset-x-0 bottom-0 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-2xl md:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
        >
          {/* Sticky Header */}
          <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: 'var(--sem-paldium-soft)',
                  borderColor: 'var(--sem-paldium-border)',
                  color: 'var(--sem-paldium)',
                }}
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <Dialog.Title className="font-display text-base sm:text-lg font-bold leading-tight">
                  {isEditMode ? 'Feedback bewerken' : 'Feedback geven'}
                </Dialog.Title>
                <Dialog.Description className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {isEditMode
                    ? 'Pas titel, pagina, categorie, toelichting of screenshot aan.'
                    : 'Leg een bug, idee of UX-punt vast met automatische PALFORGE-context.'}
                </Dialog.Description>
              </div>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                data-testid="close-feedback-composer-btn"
                aria-label="Sluit feedback venster"
                className="min-h-11 min-w-11 sm:min-h-10 sm:min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          {/* Scrollable Form Body */}
          <form
            id="palforge-feedback-form"
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit(false);
            }}
          >
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Page Dropdown */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fb-page-select"
                  className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold"
                >
                  Over welk scherm gaat je feedback?
                </label>
                <select
                  id="fb-page-select"
                  data-testid="feedback-page-select"
                  value={page}
                  onChange={(e) => setPage(e.target.value as FeedbackPage)}
                  className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--sem-accent)] cursor-pointer"
                >
                  {FEEDBACK_PAGES.map((p) => (
                    <option key={p} value={p} className="bg-[var(--bg-surface)]">
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Category Pills */}
              <div className="space-y-1.5">
                <span className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                  Categorie
                </span>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kies categorie">
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        data-testid={`feedback-cat-${cat}`}
                        aria-pressed={active}
                        onClick={() => setCategory(cat)}
                        className={`min-h-11 sm:min-h-10 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'border-[var(--sem-accent)] bg-[var(--sem-accent)] text-[var(--sem-accent-fg)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fb-title-input"
                  className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold"
                >
                  Korte titel *
                </label>
                <input
                  id="fb-title-input"
                  data-testid="feedback-title-input"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="bijv. Sorteer Ranch-items ook op laagste voorraad"
                  className="min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)]"
                />
              </div>

              {/* Description Textarea */}
              <div className="space-y-1.5">
                <label
                  htmlFor="fb-desc-input"
                  className="block font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold"
                >
                  Toelichting / stappen (optioneel)
                </label>
                <textarea
                  id="fb-desc-input"
                  data-testid="feedback-desc-input"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Beschrijf wat je merkte, verwachtte of graag verbeterd ziet..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--sem-accent)] resize-y"
                />
              </div>

              {/* Automatic PALFORGE Context Snapshot */}
              {!isEditMode && contextDraft && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 space-y-1.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="feedback-include-context-checkbox"
                      checked={includeContext}
                      onChange={(e) => setIncludeContext(e.target.checked)}
                      className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                    />
                    <Sparkles className="h-3.5 w-3.5 text-[var(--sem-paldium)] shrink-0" aria-hidden="true" />
                    <span>Automatische PALFORGE context meesturen in prompt</span>
                  </label>
                  {includeContext && (
                    <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)] leading-relaxed pl-6">
                      {formatContextSummary(contextDraft)}
                    </div>
                  )}
                </div>
              )}

              {/* Screenshot Section: 1-Click Auto-Screenshot + Ctrl+V + Dropzone */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Screenshot (optioneel)
                  </span>
                  <button
                    type="button"
                    data-testid="feedback-auto-screenshot-btn"
                    disabled={isProcessingShot}
                    onClick={() => void handleAutoScreenshot()}
                    className="min-h-11 sm:min-h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--sem-paldium-soft)',
                      borderColor: 'var(--sem-paldium-border)',
                      color: 'var(--sem-paldium-text)',
                    }}
                  >
                    {isProcessingShot ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{isProcessingShot ? 'Vastleggen...' : 'Auto-screenshot van scherm'}</span>
                  </button>
                </div>

                {screenshot ? (
                  <div
                    data-testid="feedback-screenshot-preview"
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 flex items-center gap-3"
                  >
                    <img
                      src={screenshot.dataUrl}
                      alt="Voorbeeld bijgevoegde screenshot"
                      className="h-16 w-24 sm:h-20 sm:w-32 object-cover rounded-md border border-[var(--border-subtle)] shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)] truncate">
                        {screenshot.fileName}
                        {screenshot.sizeKb > 0 ? ` · ${screenshot.sizeKb} KB` : ''}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <label className="min-h-11 sm:min-h-9 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Vervangen</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleFileAttach(f);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setScreenshot(null)}
                          className="min-h-11 sm:min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--sem-negative-soft)',
                            borderColor: 'var(--sem-negative-border)',
                            color: 'var(--sem-negative)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verwijderen</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleFileAttach(f);
                    }}
                    className={`flex items-center justify-center gap-2.5 rounded-lg border-2 border-dashed p-3.5 text-xs cursor-pointer transition-colors ${
                      isDragOver
                        ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--sem-paldium)]'
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleFileAttach(f);
                      }}
                    />
                    <ImagePlus className="h-4 w-4 shrink-0 text-[var(--sem-paldium)]" aria-hidden="true" />
                    <span>Klik om te kiezen, sleep een afbeelding of plak met Ctrl+V</span>
                  </label>
                )}

                {shotError && (
                  <p className="text-xs font-medium" style={{ color: 'var(--sem-negative)' }}>
                    {shotError}
                  </p>
                )}
              </div>
            </div>

            {/* Sticky Footer Actions */}
            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="submit"
                  data-testid="feedback-submit-btn"
                  disabled={!title.trim() || isProcessingShot}
                  className="min-h-11 flex-1 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--sem-accent)',
                    color: 'var(--sem-accent-fg)',
                  }}
                >
                  {isEditMode ? (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>Wijzigingen opslaan</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Opslaan in Feedback Hub</span>
                    </>
                  )}
                </button>

                {isEditMode ? (
                  <button
                    type="button"
                    onClick={closeComposer}
                    className="min-h-11 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-primary)] cursor-pointer"
                  >
                    Annuleren
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!title.trim() || isProcessingShot}
                    onClick={() => handleSubmit(true)}
                    className="min-h-11 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--sem-paldium)] text-xs sm:text-sm font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="Sla lokaal op én open vooringevuld als GitHub Issue"
                  >
                    <ExternalLink className="h-4 w-4 text-[var(--sem-paldium)]" aria-hidden="true" />
                    <span>+ GitHub Issue</span>
                  </button>
                )}
              </div>

              {!isEditMode && activeTab !== 'feedback' && (
                <button
                  type="button"
                  data-testid="feedback-open-hub-from-composer"
                  onClick={() => {
                    closeComposer();
                    setActiveTab('feedback');
                  }}
                  className="w-full min-h-11 sm:min-h-9 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 text-[var(--sem-paldium-text)] hover:underline cursor-pointer"
                >
                  <span>
                    Bekijk alle punten in de Feedback Hub{openCount > 0 ? ` (${openCount} open)` : ''}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
