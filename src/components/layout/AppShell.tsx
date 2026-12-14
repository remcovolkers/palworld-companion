import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ClipboardList,
  Compass,
  Egg,
  FlaskConical,
  Globe,
  LayoutGrid,
  Menu,
  MessageSquarePlus,
  Moon,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UploadCloud,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore, type ActiveTab } from '../../store/useAppStore';
import type { GuideSectionId } from '../../data/userGuide';
import { PalforgeLogo, PalSphereMark } from '../common/PalforgeLogo';
import { ExcludedPrefixControl } from '../common/ExcludedPrefixControl';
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

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'bases', label: 'Base Command', shortLabel: 'Bases', icon: Compass },
  { id: 'upgrade_lab', label: 'Breeding', shortLabel: 'Breed', icon: FlaskConical },
  { id: 'eggs', label: 'Eieren', shortLabel: 'Eieren', icon: Egg },
  { id: 'palbox', label: 'Trait Vault', shortLabel: 'Vault', icon: LayoutGrid },
  { id: 'save_sync', label: 'Save & Sync', shortLabel: 'Save', icon: UploadCloud },
];

const VENDOR_IMPLANTS = [
  { id: 'CraftSpeed_up2', name: 'Artisan (+50% WS)', vendor: 'Bounty Officer' },
  { id: 'MoveSpeed_up_2', name: 'Runner (+20% Move)', vendor: 'Arena Merchant' },
];

function mapTabToGuideSection(activeTab: ActiveTab): GuideSectionId {
  if (activeTab === 'bases') return 'base_command';
  if (activeTab === 'upgrade_lab') return 'easy_upgrade';
  if (activeTab === 'eggs') return 'eggs';
  if (activeTab === 'palbox') return 'trait_vault';
  return 'quickstart';
}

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
  const toggleVendorImplant = useAppStore((s) => s.toggleVendorImplant);
  const includeGuildPals = useAppStore((s) => s.includeGuildPals);
  const setIncludeGuildPals = useAppStore((s) => s.setIncludeGuildPals);
  const excludePartyPals = useAppStore((s) => s.excludePartyPals);
  const setExcludePartyPals = useAppStore((s) => s.setExcludePartyPals);
  const snapshot = useAppStore((s) => s.snapshot);
  const worldProfiles = useAppStore((s) => s.worldProfiles);
  const activeWorldId = useAppStore((s) => s.activeWorldId);
  const switchWorldProfile = useAppStore((s) => s.switchWorldProfile);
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
  const guideModalOpen = useAppStore((s) => s.guideModalOpen);
  const guideModalSection = useAppStore((s) => s.guideModalSection);
  const openUserGuide = useAppStore((s) => s.openUserGuide);
  const closeUserGuide = useAppStore((s) => s.closeUserGuide);

  const openFeedbackCount = feedbackItems.filter((item) => item.status !== 'done').length;

  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const rulesContainerRef = useRef<HTMLDivElement>(null);

  const activeWorldName =
    worldProfiles.find((p) => p.id === activeWorldId)?.name ?? null;
  const activePlayerName =
    snapshot?.players.find((p) => p.playerUid === selectedPlayerUid)?.playerName ??
    snapshot?.players[0]?.playerName ??
    snapshot?.guilds[0]?.guildName ??
    'Save';

  const activeRulesCount = (nightMode247 ? 1 : 0) + (surgery.enabled ? 1 : 0);

  // Close popovers on outside click or Escape; open contextual Handleiding on '?' and Quick Feedback on 'F'
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const node = e.target as Node;
      if (menuOpen && menuContainerRef.current && !menuContainerRef.current.contains(node)) {
        setMenuOpen(false);
      }
      if (rulesOpen && rulesContainerRef.current && !rulesContainerRef.current.contains(node)) {
        setRulesOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false);
          return;
        }
        if (rulesOpen) {
          setRulesOpen(false);
          return;
        }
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

      if (e.key === '?' && !guideModalOpen && !feedbackComposerOpen) {
        e.preventDefault();
        setMenuOpen(false);
        setRulesOpen(false);
        openUserGuide(mapTabToGuideSection(activeTab));
        return;
      }
      if (e.key.toLowerCase() === 'f' && !guideModalOpen && !feedbackComposerOpen) {
        e.preventDefault();
        setMenuOpen(false);
        setRulesOpen(false);
        openFeedbackComposer();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    menuOpen,
    rulesOpen,
    guideModalOpen,
    feedbackComposerOpen,
    openFeedbackComposer,
    openUserGuide,
    activeTab,
  ]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Top Command Bar — calm navigation + 1-click refresh + Wereldregels popover + Menu */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border-subtle)]"
        style={{ backgroundColor: 'var(--bg-header)', color: 'var(--text-on-header)' }}
      >
        <div className="max-w-[1480px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          {/* Brand Wordmark */}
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
                      ? 'bg-white/15 border-white/25 text-white shadow-xs'
                      : 'border-transparent text-white/75 hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none bg-black/35 text-white/85"
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Refresh (conditional) + Wereldregels Popover + Hamburger Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* 1-Click Linked Folder Refresh (single source of truth when linked) */}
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
                    : 'border-white/25 bg-white/10 text-white hover:bg-white/18'
                }`}
              >
                {folderPermissionState === 'granted' && autoSyncEnabled && !folderRefreshing && (
                  <span
                    className="h-2 w-2 rounded-full bg-[#2FBF71] shrink-0"
                    title="Auto-sync actief (elke 15s)"
                    aria-hidden="true"
                  />
                )}
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${folderRefreshing ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">
                  {folderRefreshing
                    ? 'Bezig...'
                    : folderPermissionState === 'prompt'
                      ? 'Heractiveer'
                      : 'Ververs'}
                </span>
              </button>
            )}

            {/* Unified Wereldregels Popover (24/7 + Surgery + Implants + Guild/Party) */}
            <div ref={rulesContainerRef} className="relative">
              <button
                type="button"
                data-testid="world-rules-trigger"
                aria-expanded={rulesOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  setMenuOpen(false);
                  setRulesOpen((prev) => !prev);
                }}
                title={`Wereldregels: 24/7 ${nightMode247 ? 'AAN' : 'UIT'} · Surgery ${surgery.enabled ? 'AAN' : 'UIT'}`}
                className={`min-h-10 sm:min-h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  rulesOpen
                    ? 'border-white/45 bg-white/20 text-white'
                    : 'border-white/20 bg-white/8 text-white/90 hover:text-white hover:bg-white/16'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Regels</span>
                <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-white/85">
                  {activeRulesCount}/2
                </span>
              </button>

              {rulesOpen && (
                <div
                  role="dialog"
                  aria-label="Wereldregels"
                  data-testid="world-rules-popover"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] max-h-[82dvh] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl z-50"
                >
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-sm">Wereldregels</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Geldt direct voor Base Command &amp; Breeding
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRulesOpen(false)}
                      aria-label="Sluit Wereldregels"
                      className="min-h-9 min-w-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="p-3 space-y-2.5">
                    {/* 24/7 Server Night Toggle */}
                    <button
                      type="button"
                      data-testid="toggle-night-247"
                      aria-pressed={nightMode247}
                      onClick={() => setNightMode247(!nightMode247)}
                      className="w-full min-h-12 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-left flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          24/7 Server Nacht-modus
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] leading-snug">
                          Dark-types &amp; Nocturnal krijgen 24/7 uptime-bonus
                        </div>
                      </div>
                      <span
                        className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0"
                        style={
                          nightMode247
                            ? {
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }
                            : {
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {nightMode247 ? 'AAN' : 'UIT'}
                      </span>
                    </button>

                    {/* Pal Surgery Table Toggle */}
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-2.5 space-y-2">
                      <button
                        type="button"
                        data-testid="toggle-surgery-global"
                        aria-pressed={surgery.enabled}
                        onClick={() => setSurgeryEnabled(!surgery.enabled)}
                        className="w-full min-h-10 text-left flex items-center justify-between gap-2.5 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                            <span>Pal Surgery Table (Tech Lv 38+)</span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] leading-snug">
                            Scheidt 20-sec implant-fixes van Rainbow breeding
                          </div>
                        </div>
                        <span
                          className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0"
                          style={
                            surgery.enabled
                              ? {
                                  backgroundColor: 'var(--sem-optimal-soft)',
                                  borderColor: 'var(--sem-optimal-border)',
                                  color: 'var(--sem-optimal)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-secondary)',
                                }
                          }
                        >
                          {surgery.enabled ? 'AAN' : 'UIT'}
                        </span>
                      </button>

                      {surgery.enabled && (
                        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                          <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                            Vrijgespeelde vendor implants
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {VENDOR_IMPLANTS.map((imp) => {
                              const active = surgery.unlockedVendorImplants.includes(imp.id);
                              return (
                                <button
                                  key={imp.id}
                                  type="button"
                                  data-testid={`rules-implant-${imp.id}`}
                                  aria-pressed={active}
                                  onClick={() => toggleVendorImplant(imp.id)}
                                  className={`min-h-9 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                                    active
                                      ? 'border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)] font-semibold'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {imp.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Save-level inclusions when snapshot is loaded */}
                    {snapshot && (
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                        <label className="flex items-center justify-between gap-2 px-1 py-1 text-xs cursor-pointer">
                          <span className="text-[var(--text-secondary)]">Hele Guild meenemen</span>
                          <input
                            type="checkbox"
                            checked={includeGuildPals}
                            onChange={(e) => setIncludeGuildPals(e.target.checked)}
                            className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 px-1 py-1 text-xs cursor-pointer">
                          <span className="text-[var(--text-secondary)]">
                            Party-Pals uitsluiten van bases
                          </span>
                          <input
                            type="checkbox"
                            checked={excludePartyPals}
                            onChange={(e) => setExcludePartyPals(e.target.checked)}
                            className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                          />
                        </label>
                        <div className="pt-1">
                          <ExcludedPrefixControl compact testIdPrefix="rules-prefix" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Hamburger Menu (Save status + Feedback + Handleiding + Theme Switcher) */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                data-testid="hamburger-menu-trigger"
                aria-label={
                  menuOpen
                    ? 'Menu sluiten'
                    : openFeedbackCount > 0
                      ? `Menu openen (${openFeedbackCount} open feedback)`
                      : 'Menu openen'
                }
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setRulesOpen(false);
                  setMenuOpen((prev) => !prev);
                }}
                className={`relative min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 rounded-md border inline-flex items-center justify-center text-white transition-colors cursor-pointer ${
                  menuOpen
                    ? 'border-white/45 bg-white/20'
                    : 'border-white/20 bg-white/8 hover:bg-white/16'
                }`}
              >
                {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                {openFeedbackCount > 0 && !menuOpen && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#38bdf8]"
                  />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  data-testid="hamburger-menu-popover"
                  className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden z-50"
                >
                  {/* Popover Brand / Active Save Header */}
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PalSphereMark size={22} />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-xs tracking-tight truncate">
                          PALFORGE
                        </div>
                        {snapshot && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              setActiveTab('save_sync');
                            }}
                            className="block font-mono-tabular text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate cursor-pointer"
                          >
                            {activeWorldName ?? activePlayerName} · {totalPals} Pals
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 space-y-2">
                    {/* Quick World Switcher (visible when >= 2 saved worlds exist) */}
                    {worldProfiles.length >= 2 && (
                      <div
                        data-testid="menu-world-switcher"
                        className="pb-2 mb-1 border-b border-[var(--border-subtle)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between px-0.5">
                          <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            <span>Wissel van wereld</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              setActiveTab('save_sync');
                            }}
                            className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                          >
                            Beheer
                          </button>
                        </div>
                        <div className="space-y-1 max-h-40 overflow-y-auto">
                          {worldProfiles.map((wp) => {
                            const active = wp.id === activeWorldId;
                            return (
                              <button
                                key={wp.id}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                data-testid={`menu-switch-world-${wp.id}`}
                                onClick={() => {
                                  setMenuOpen(false);
                                  void switchWorldProfile(wp.id);
                                }}
                                className={`w-full min-h-10 px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  active
                                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] font-semibold text-[var(--text-primary)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                                }`}
                              >
                                <span className="text-xs truncate">{wp.name}</span>
                                <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[10px] text-[var(--text-muted)] shrink-0">
                                  <span>{wp.palCount}</span>
                                  {active && (
                                    <Check
                                      className="h-3.5 w-3.5 text-[var(--sem-optimal)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {/* Quick Feedback Composer Entry (shortcut: F) */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="quick-feedback-trigger"
                      onClick={() => {
                        setMenuOpen(false);
                        openFeedbackComposer();
                      }}
                      className="w-full min-h-11 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <MessageSquarePlus
                        className="h-4 w-4 text-[var(--sem-paldium)] shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
                          Feedback geven
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          Bug, idee of screenshot vastleggen (F)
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
                      className={`w-full min-h-11 p-2.5 rounded-lg border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                        activeTab === 'feedback'
                          ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <ClipboardList
                        className="h-4 w-4 text-[var(--sem-optimal)] shrink-0"
                        aria-hidden="true"
                      />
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
                          Overzicht &amp; Copy to Prompt
                        </div>
                      </div>
                    </button>

                    {/* Handleiding & Uitleg Entry */}
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="open-guide-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        openUserGuide('quickstart');
                      }}
                      className="w-full min-h-11 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <BookOpen
                        className="h-4 w-4 text-[var(--text-secondary)] shrink-0"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
                          Handleiding &amp; Legenda
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                          Features, iconen &amp; rol-regels (?)
                        </div>
                      </div>
                    </button>

                    {/* Sliding Segmented Theme Switcher */}
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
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

                  <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--sem-optimal)]" />
                      100% Lokaal
                    </span>
                    <span>? · F</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-[1480px] mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Floating error toast (sync errors only) */}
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

      {/* Mobile Bottom Tab Bar (<768px) — >=44px touch targets, calm neutral badges */}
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
                    ? 'text-[var(--text-primary)] bg-[var(--bg-surface-elevated)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                {badgeCount > 0 && (
                  <span className="absolute top-1 right-1.5 font-mono-tabular text-[10px] font-semibold px-1 rounded-full leading-tight bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-secondary)]">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full Formatted User Guide Modal (context-aware via store) */}
      <UserGuideModal
        open={guideModalOpen}
        onOpenChange={(open) => {
          if (!open) closeUserGuide();
        }}
        initialSection={guideModalSection}
      />
    </div>
  );
};
