import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ClipboardList,
  Compass,
  Egg,
  FlaskConical,
  LayoutGrid,
  Menu,
  MessageSquarePlus,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UploadCloud,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore, type ActiveTab } from '../../store/useAppStore';
import { PalforgeLogo, PalSphereMark } from '../common/PalforgeLogo';
import { UserGuideModal } from '../guide/UserGuideModal';

interface AppShellProps {
  children: React.ReactNode;
  totalSwaps: number;
  totalUpgrades: number;
  totalEggs?: number;
  totalPals: number;
  isOnboarding?: boolean;
  onRefreshFolder?: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'bases', label: 'Base Command', shortLabel: 'Bases', icon: Compass },
  { id: 'upgrade_lab', label: 'Breeding', shortLabel: 'Breed', icon: FlaskConical },
  { id: 'eggs', label: 'Eieren', shortLabel: 'Eieren', icon: Egg },
  { id: 'palbox', label: 'Trait Vault', shortLabel: 'Vault', icon: LayoutGrid },
  { id: 'save_sync', label: 'Save & Sync', shortLabel: 'Save', icon: UploadCloud },
];

export const AppShell: React.FC<AppShellProps> = ({
  children,
  totalSwaps,
  totalUpgrades,
  totalEggs = 0,
  totalPals,
  isOnboarding = false,
  onRefreshFolder,
}) => {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const nightMode247 = useAppStore((s) => s.nightMode247);
  const setNightMode247 = useAppStore((s) => s.setNightMode247);
  const surgery = useAppStore((s) => s.surgery);
  const setSurgeryEnabled = useAppStore((s) => s.setSurgeryEnabled);
  const snapshot = useAppStore((s) => s.snapshot);
  const selectedPlayerUid = useAppStore((s) => s.selectedPlayerUid);
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const folderRefreshing = useAppStore((s) => s.folderRefreshing);
  const autoSyncEnabled = useAppStore((s) => s.autoSyncEnabled);
  const folderPermissionState = useAppStore((s) => s.folderPermissionState);
  const lastSaveFileModifiedAt = useAppStore((s) => s.lastSaveFileModifiedAt);
  const syncToast = useAppStore((s) => s.syncToast);
  const setSyncToast = useAppStore((s) => s.setSyncToast);
  const feedbackItems = useAppStore((s) => s.feedbackItems);
  const feedbackComposerOpen = useAppStore((s) => s.feedbackComposerOpen);
  const openFeedbackComposer = useAppStore((s) => s.openFeedbackComposer);

  const openFeedbackCount = feedbackItems.filter((item) => item.status !== 'done').length;

  const [menuOpen, setMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const activePlayerName =
    snapshot?.players.find((p) => p.playerUid === selectedPlayerUid)?.playerName ??
    snapshot?.players[0]?.playerName ??
    snapshot?.guilds[0]?.guildName ??
    'Save';

  // Close hamburger menu on outside click or Escape; open Handleiding on '?' and Quick Feedback on 'F'
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuOpen &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable;
      if (isEditable) return;

      if (e.key === '?' && !guideOpen && !feedbackComposerOpen) {
        e.preventDefault();
        setMenuOpen(false);
        setGuideOpen(true);
        return;
      }
      if (e.key.toLowerCase() === 'f' && !guideOpen && !feedbackComposerOpen) {
        e.preventDefault();
        setMenuOpen(false);
        openFeedbackComposer();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, guideOpen, feedbackComposerOpen, openFeedbackComposer]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Top Command Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border-subtle)]"
        style={{ backgroundColor: 'var(--bg-header)', color: 'var(--text-on-header)' }}
      >
        <div className="max-w-[1480px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          {/* Brand Wordmark (Pal Sphere + PALFORGE) */}
          <button
            type="button"
            onClick={() => setActiveTab('bases')}
            className="text-left shrink-0 cursor-pointer focus:outline-none focus-visible:opacity-90"
            title="PALFORGE — Naar Base Command"
          >
            <PalforgeLogo variant="header" />
          </button>

          {/* Desktop 5-Tab Navigation */}
          <nav
            aria-label="Hoofdnavigatie"
            className="hidden md:flex items-center gap-1"
            data-testid="desktop-nav"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = !isOnboarding && activeTab === item.id;
              const badgeCount =
                item.id === 'bases'
                  ? totalSwaps
                  : item.id === 'upgrade_lab'
                    ? totalUpgrades
                    : item.id === 'eggs'
                      ? totalEggs
                      : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-desktop-${item.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-10 px-3 py-1.5 rounded-md border text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/18 border-white/20 text-white shadow-xs'
                      : 'border-transparent text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none"
                      style={{
                        backgroundColor: 'rgba(10, 15, 22, 0.72)',
                        color:
                          item.id === 'bases'
                            ? '#FCD385'
                            : item.id === 'eggs'
                              ? '#FDE08D'
                              : '#72E8A7',
                      }}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Global Rule Toggles & Hamburger Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* 24/7 Server Night Toggle */}
            <button
              type="button"
              data-testid="toggle-night-247"
              aria-pressed={nightMode247}
              onClick={() => setNightMode247(!nightMode247)}
              title="24/7 Server Nacht-modus: Dark-types & Nocturnal krijgen volledige 24/7 uptime"
              className={`min-h-10 sm:min-h-9 px-2 sm:px-2.5 py-1 rounded-md border text-xs font-mono-tabular inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                nightMode247
                  ? 'border-[#2FBF71]/60 bg-[#2FBF71]/18 text-[#72E8A7]'
                  : 'border-dashed border-white/25 bg-black/15 text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  nightMode247
                    ? 'bg-[#2FBF71]'
                    : 'border border-white/55 bg-transparent'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold">24/7</span>
              <span className="hidden sm:inline opacity-80">{nightMode247 ? 'ON' : 'OFF'}</span>
            </button>

            {/* Pal Surgery Table Toggle */}
            <button
              type="button"
              data-testid="toggle-surgery-global"
              aria-pressed={surgery.enabled}
              onClick={() => setSurgeryEnabled(!surgery.enabled)}
              title="Pal Surgery Table: scheidt directe implant-fixes (0 eieren) van Rainbow breeding"
              className={`min-h-10 sm:min-h-9 px-2 sm:px-2.5 py-1 rounded-md border text-xs font-mono-tabular inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                surgery.enabled
                  ? 'border-[#2FBF71]/60 bg-[#2FBF71]/18 text-[#72E8A7]'
                  : 'border-dashed border-white/25 bg-black/15 text-white/65 hover:text-white hover:bg-white/10'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  surgery.enabled
                    ? 'bg-[#2FBF71]'
                    : 'border border-white/55 bg-transparent'
                }`}
                aria-hidden="true"
              />
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden font-semibold">Surg</span>
              <span className="hidden sm:inline font-semibold">Surgery</span>
              <span className="hidden lg:inline opacity-80">{surgery.enabled ? 'ON' : 'OFF'}</span>
            </button>

            {/* 1-Click Linked Folder Refresh (when user linked their save directory) */}
            {linkedFolderName && onRefreshFolder && (
              <button
                type="button"
                data-testid="header-refresh-folder-btn"
                onClick={onRefreshFolder}
                disabled={folderRefreshing}
                title={
                  folderPermissionState === 'prompt'
                    ? `Klik 1× om leesrechten te heractiveren voor map: ${linkedFolderName}`
                    : `1-klik verversen uit ${linkedFolderName}${
                        lastSaveFileModifiedAt
                          ? ` (save van ${new Date(lastSaveFileModifiedAt).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`
                          : ''
                      }`
                }
                className={`min-h-10 sm:min-h-9 px-2.5 py-1 rounded-md border text-xs font-mono-tabular font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                  folderPermissionState === 'prompt'
                    ? 'border-[#e59a38]/70 bg-[#e59a38]/20 text-[#FCD385] hover:bg-[#e59a38]/30'
                    : 'border-[#38bdf8]/55 bg-[#38bdf8]/16 text-[#bae6fd] hover:bg-[#38bdf8]/25'
                }`}
              >
                {folderPermissionState === 'granted' && autoSyncEnabled && !folderRefreshing && (
                  <span
                    className="h-2 w-2 rounded-full bg-[#2FBF71] shrink-0"
                    title="Auto-sync actief (elke 15s)"
                    aria-hidden="true"
                  />
                )}
                <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${folderRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden lg:inline">
                  {folderRefreshing
                    ? 'Bezig...'
                    : folderPermissionState === 'prompt'
                      ? 'Heractiveer'
                      : 'Ververs'}
                </span>
              </button>
            )}

            {/* Save Status Pill (wide desktop >= 1536px) */}
            {snapshot && (
              <button
                type="button"
                onClick={() => setActiveTab('save_sync')}
                className="hidden 2xl:inline-flex items-center gap-1.5 min-h-9 px-2.5 py-1 rounded-md border border-white/20 bg-white/8 text-xs font-mono-tabular text-white/90 hover:bg-white/14 cursor-pointer whitespace-nowrap"
                title={`Geladen bestand: ${snapshot.fileName}`}
              >
                <span className="h-2 w-2 rounded-full bg-[#38bdf8] shrink-0" />
                <span className="truncate max-w-[140px]">{activePlayerName}</span>
                <span className="opacity-50">·</span>
                <span>{totalPals} Pals</span>
              </button>
            )}

            {/* Quick Feedback Composer Trigger (shortcut: F) */}
            <div className="relative">
              <button
                type="button"
                data-testid="quick-feedback-trigger"
                onClick={() => {
                  setMenuOpen(false);
                  openFeedbackComposer();
                }}
                aria-label={
                  openFeedbackCount > 0
                    ? `Feedback geven — ${openFeedbackCount} open in Feedback Hub`
                    : 'Feedback geven'
                }
                title="Feedback geven met schermcontext (sneltoets: F)"
                className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center text-white transition-colors cursor-pointer ${
                  activeTab === 'feedback' || feedbackComposerOpen
                    ? 'border-[#38bdf8]/65 bg-[#38bdf8]/20 text-[#bae6fd]'
                    : 'border-white/25 bg-white/10 hover:bg-white/20'
                }`}
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              </button>
              {openFeedbackCount > 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono-tabular text-[10px] font-bold leading-none inline-flex items-center justify-center border border-[#0c131d]"
                  style={{
                    backgroundColor: '#38bdf8',
                    color: '#07131f',
                  }}
                >
                  {openFeedbackCount > 9 ? '9+' : openFeedbackCount}
                </span>
              )}
            </div>

            {/* Hamburger Menu (Handleiding + Feedback Hub + UX Best-Practice Theme Switcher) */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                data-testid="hamburger-menu-trigger"
                aria-label={menuOpen ? 'Menu sluiten' : 'Menu openen'}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center text-white transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-[#38bdf8]/65 bg-[#38bdf8]/20'
                    : 'border-white/25 bg-white/10 hover:bg-white/20'
                }`}
              >
                {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  data-testid="hamburger-menu-popover"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden z-50"
                >
                  {/* Popover Brand Header */}
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PalSphereMark size={22} />
                      <span className="font-display font-bold text-xs tracking-tight truncate">
                        PALFORGE Menu
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                      v1.0.5
                    </span>
                  </div>

                  <div className="p-3 space-y-3">
                    {/* Handleiding & Uitleg Entry */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="open-guide-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        setGuideOpen(true);
                      }}
                      className="w-full min-h-12 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-paldium)] text-left flex items-start gap-2.5 transition-colors cursor-pointer"
                    >
                      <div
                        className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: 'var(--sem-paldium-soft)',
                          borderColor: 'var(--sem-paldium-border)',
                          color: 'var(--sem-paldium)',
                        }}
                      >
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
                          Handleiding &amp; Uitleg
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          Alle features, iconen &amp; wanneer je ze gebruikt
                        </div>
                      </div>
                    </button>

                    {/* Feedback Hub & Copy-to-Prompt Entry */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="open-feedback-hub-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        setActiveTab('feedback');
                      }}
                      className={`w-full min-h-12 p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                        activeTab === 'feedback'
                          ? 'border-[var(--sem-accent)] bg-[var(--bg-surface-elevated)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)]'
                      }`}
                    >
                      <div
                        className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                        style={{
                          backgroundColor: 'var(--sem-optimal-soft)',
                          borderColor: 'var(--sem-optimal-border)',
                          color: 'var(--sem-optimal)',
                        }}
                      >
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
                            Feedback Hub &amp; To-Do
                          </span>
                          {openFeedbackCount > 0 && (
                            <span
                              className="rounded-full border px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold leading-none shrink-0"
                              style={{
                                backgroundColor: 'var(--sem-paldium-soft)',
                                borderColor: 'var(--sem-paldium-border)',
                                color: 'var(--sem-paldium-text)',
                              }}
                            >
                              {openFeedbackCount} open
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          Ideeën, bugs, screenshots &amp; Copy to Prompt
                        </div>
                      </div>
                    </button>

                    {/* UX Best-Practice Sliding Segmented Theme Switcher */}
                    <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          Weergave
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {theme === 'dark' ? 'Donker' : 'Licht'}
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="Kies thema"
                        data-testid="theme-switcher"
                        className="relative grid grid-cols-2 p-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)]"
                      >
                        {/* Smooth Sliding Pill Thumb */}
                        <div
                          aria-hidden="true"
                          className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xs transition-transform duration-200 ease-out pointer-events-none ${
                            theme === 'light' ? 'translate-x-full' : 'translate-x-0'
                          }`}
                        />

                        <button
                          type="button"
                          role="radio"
                          aria-checked={theme === 'dark'}
                          data-testid="theme-option-dark"
                          onClick={() => setTheme('dark')}
                          className={`relative z-10 min-h-10 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            theme === 'dark'
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Moon className="h-3.5 w-3.5 shrink-0" />
                          <span>Donker</span>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={theme === 'light'}
                          data-testid="theme-option-light"
                          onClick={() => setTheme('light')}
                          className={`relative z-10 min-h-10 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            theme === 'light'
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Sun className="h-3.5 w-3.5 shrink-0" />
                          <span>Licht</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Subtle Footer */}
                  <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--sem-optimal)]" />
                      100% Lokaal
                    </span>
                    <span>Sneltoetsen: ? · F</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-[1480px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-28 md:pb-10">
        {children}
      </main>

      {/* Non-layout-shifting floating error toast (only shown on actual sync errors, never on routine auto-sync) */}
      {syncToast && syncToast.kind === 'error' && (
        <div
          role="alert"
          data-testid="sync-status-toast"
          className="fixed bottom-20 md:bottom-5 right-3 sm:right-5 z-50 max-w-md rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2.5 bg-[var(--bg-surface)] shadow-xl"
          style={{
            borderColor: 'var(--sem-negative-border)',
            color: 'var(--sem-negative)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="font-mono-tabular">{syncToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncToast(null)}
            aria-label="Sluit melding"
            className="h-8 w-8 inline-flex items-center justify-center rounded hover:bg-[var(--bg-surface-elevated)] shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Mobile Bottom Tab Bar (<768px) — ≥44px touch targets, safe-area padded */}
      <nav
        aria-label="Mobiele navigatie"
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pb-safe"
      >
        <div className="grid grid-cols-5 gap-1 px-1.5 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !isOnboarding && activeTab === item.id;
            const badgeCount =
              item.id === 'bases'
                ? totalSwaps
                : item.id === 'upgrade_lab'
                  ? totalUpgrades
                  : item.id === 'eggs'
                    ? totalEggs
                    : 0;

            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-mobile-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-12 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                  isActive
                    ? 'text-[var(--sem-accent)] bg-[var(--bg-surface-elevated)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                {badgeCount > 0 && (
                  <span
                    className="absolute top-1 right-1.5 font-mono-tabular text-[10px] font-bold px-1 rounded-full leading-tight"
                    style={{
                      backgroundColor:
                        item.id === 'bases'
                          ? 'var(--sem-action)'
                          : item.id === 'eggs'
                            ? 'var(--sem-gold)'
                            : 'var(--sem-optimal)',
                      color:
                        item.id === 'bases'
                          ? 'var(--sem-action-text)'
                          : item.id === 'eggs'
                            ? 'var(--sem-gold-fg)'
                            : 'var(--sem-optimal-fg)',
                    }}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full Formatted User Guide Modal */}
      <UserGuideModal open={guideOpen} onOpenChange={setGuideOpen} />
    </div>
  );
};
