import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FolderOpen,
  FolderSync,
  Globe,
  HardDrive,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useFolderSync, useSaveParser } from '../../hooks/useSaveParser';
import { isFolderSyncSupported } from '../../utils/folderSync';
import { PalSphereMark } from '../common/PalforgeLogo';
import { HelpSectionButton } from '../common/CalmPrimitives';
import { ExcludedPrefixControl } from '../common/ExcludedPrefixControl';

const SAVE_PATHS = [
  {
    label: 'Steam Singleplayer / Local Co-op (Windows)',
    path: '%LOCALAPPDATA%\\Pal\\Saved\\SaveGames',
    hint: 'Open jouw <SteamID>\\<WorldID> map voor Level.sav + Players\\',
  },
  {
    label: 'Dedicated Server (Op de server-host, NIET lokaal)',
    path: 'Pal/Saved/SaveGames/0/<WorldID>/',
    hint: 'Bevat Level.sav + Players/<PlayerGUID>.sav + <PlayerGUID>_dps.sav',
  },
  {
    label: 'Global Palbox (Lokaal, ook voor Dedicated Server spelers)',
    path: '%LOCALAPPDATA%\\Pal\\Saved\\SaveGames\\<SteamID>\\GlobalPalStorage.sav',
    hint: 'Werkt direct zonder server admin-toegang voor Pals in je Global Palbox',
  },
];

export const SaveSyncView: React.FC = () => {
  const worldProfiles = useAppStore((s) => s.worldProfiles);
  const activeWorldId = useAppStore((s) => s.activeWorldId);
  const discoveredFolderWorlds = useAppStore((s) => s.discoveredFolderWorlds);
  const switchWorldProfile = useAppStore((s) => s.switchWorldProfile);
  const renameWorldProfile = useAppStore((s) => s.renameWorldProfile);
  const deleteWorldProfile = useAppStore((s) => s.deleteWorldProfile);
  const snapshot = useAppStore((s) => s.snapshot);
  const parseProgress = useAppStore((s) => s.parseProgress);
  const parseError = useAppStore((s) => s.parseError);
  const loadDemoSave = useAppStore((s) => s.loadDemoSave);
  const clearSnapshot = useAppStore((s) => s.clearSnapshot);
  const selectedPlayerUid = useAppStore((s) => s.selectedPlayerUid);
  const setSelectedPlayerUid = useAppStore((s) => s.setSelectedPlayerUid);
  const includeGuildPals = useAppStore((s) => s.includeGuildPals);
  const setIncludeGuildPals = useAppStore((s) => s.setIncludeGuildPals);
  const excludePartyPals = useAppStore((s) => s.excludePartyPals);
  const setExcludePartyPals = useAppStore((s) => s.setExcludePartyPals);
  const nightMode247 = useAppStore((s) => s.nightMode247);
  const setNightMode247 = useAppStore((s) => s.setNightMode247);
  const surgery = useAppStore((s) => s.surgery);
  const setSurgeryEnabled = useAppStore((s) => s.setSurgeryEnabled);
  const exportPortableJson = useAppStore((s) => s.exportPortableJson);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const folderRefreshing = useAppStore((s) => s.folderRefreshing);
  const autoSyncEnabled = useAppStore((s) => s.autoSyncEnabled);
  const setAutoSyncEnabled = useAppStore((s) => s.setAutoSyncEnabled);
  const folderPermissionState = useAppStore((s) => s.folderPermissionState);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const lastSaveFileModifiedAt = useAppStore((s) => s.lastSaveFileModifiedAt);

  const { parseFiles } = useSaveParser();
  const { linkFolder, loadDiscoveredWorld, refreshLinkedFolder, unlinkFolder } = useFolderSync(false);
  const folderSyncSupported = isFolderSyncSupported();
  const formatTime = (ts: number | null) =>
    ts
      ? new Date(ts).toLocaleTimeString('nl-NL', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : null;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const newWorldFileInputRef = useRef<HTMLInputElement>(null);
  const newWorldFolderInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [pathsOpen, setPathsOpen] = useState(!snapshot);
  const [addWorldOpen, setAddWorldOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const activeProfile = worldProfiles.find((p) => p.id === activeWorldId) ?? null;

  const unloadedDiscoveredWorlds = discoveredFolderWorlds.filter(
    (dw) =>
      !worldProfiles.some(
        (p) =>
          p.worldDirName?.toLowerCase() === dw.worldDirName.toLowerCase() ||
          p.linkedSubDirName?.toLowerCase() === dw.worldDirName.toLowerCase(),
      ),
  );

  const handleCopyPath = async (idx: number, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleExportPortable = () => {
    const json = exportPortableJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (activeProfile?.name ?? 'snapshot')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    a.download = `palforge-${slug || 'snapshot'}-${new Date().toISOString().slice(0, 10)}.palcomp.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startRename = (id: string, currentName: string) => {
    setRenamingId(id);
    setRenameDraft(currentName);
  };

  const commitRename = () => {
    if (renamingId && renameDraft.trim()) {
      renameWorldProfile(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const isLiveLinked = Boolean(linkedFolderName && folderSyncSupported);

  return (
    <div className="space-y-4" data-testid="save-sync-view">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight">
            Save &amp; Sync
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            100% lokaal in je browser — elke wereld bewaart zijn eigen bases, pennen en regels.
          </p>
        </div>
        <HelpSectionButton section="quickstart" label="Uitleg over Save laden en Live Map-Sync" />
      </div>

      {/* Multi-World Selector (calm per-world profile switcher) */}
      {(worldProfiles.length > 0 || unloadedDiscoveredWorlds.length > 0) && (
        <section
          data-testid="world-switcher-section"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="h-4 w-4 text-[var(--sem-paldium)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Mijn Werelden ({worldProfiles.length})
              </h2>
            </div>

            <button
              type="button"
              data-testid="add-world-btn"
              aria-expanded={addWorldOpen}
              onClick={() => setAddWorldOpen((v) => !v)}
              className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wereld toevoegen</span>
            </button>
          </div>

          {/* Hidden inputs specifically for adding a new world profile (never overwrites active world) */}
          <input
            ref={newWorldFileInputRef}
            type="file"
            data-testid="add-world-file-input"
            multiple
            accept=".sav,.zip,.json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                setAddWorldOpen(false);
                void parseFiles(e.target.files, { forceNewProfile: true });
                e.target.value = '';
              }
            }}
          />
          <input
            ref={newWorldFolderInputRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                setAddWorldOpen(false);
                void parseFiles(e.target.files, { forceNewProfile: true });
                e.target.value = '';
              }
            }}
          />

          {addWorldOpen && (
            <div
              data-testid="add-world-panel"
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Voeg een extra wereld toe als eigen profiel (je huidige wereld blijft bewaard):
                </span>
                <button
                  type="button"
                  onClick={() => setAddWorldOpen(false)}
                  aria-label="Sluit wereld toevoegen"
                  className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => newWorldFileInputRef.current?.click()}
                  className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Kies .sav / .zip / .json</span>
                </button>
                <button
                  type="button"
                  onClick={() => newWorldFolderInputRef.current?.click()}
                  className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span>Hele World-Map</span>
                </button>
                {folderSyncSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddWorldOpen(false);
                      void linkFolder({ asNewWorld: true });
                    }}
                    className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderSync className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                    <span>Koppel nieuwe map 1×</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Saved World Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {worldProfiles.map((profile) => {
              const isActive = profile.id === activeWorldId;
              const isRenaming = renamingId === profile.id;
              return (
                <div
                  key={profile.id}
                  data-testid={`world-profile-card-${profile.id}`}
                  className={`rounded-xl border p-3 transition-colors flex items-start justify-between gap-2 ${
                    isActive
                      ? 'border-[var(--text-primary)] bg-[var(--bg-surface-elevated)] shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {isRenaming ? (
                    <form
                      className="flex-1 min-w-0 flex items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                    >
                      <label htmlFor={`rename-world-${profile.id}`} className="sr-only">
                        Nieuwe wereldnaam
                      </label>
                      <input
                        id={`rename-world-${profile.id}`}
                        data-testid="world-rename-input"
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        autoFocus
                        className="flex-1 min-w-0 min-h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                      />
                      <button
                        type="submit"
                        data-testid="world-rename-save-btn"
                        aria-label="Naam opslaan"
                        className="min-h-10 min-w-10 rounded-lg border border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        aria-label="Annuleren"
                        className="min-h-10 min-w-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid={`select-world-${profile.id}`}
                        aria-pressed={isActive}
                        onClick={() => void switchWorldProfile(profile.id)}
                        className="flex-1 min-w-0 text-left space-y-1 cursor-pointer min-h-11"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-display text-sm font-bold text-[var(--text-primary)] truncate max-w-[200px]">
                            {profile.name}
                          </span>
                          {isActive && (
                            <span
                              className="rounded-full border px-2 py-0.5 font-mono-tabular text-[10px] font-bold"
                              style={{
                                backgroundColor: 'var(--sem-optimal-soft)',
                                borderColor: 'var(--sem-optimal-border)',
                                color: 'var(--sem-optimal)',
                              }}
                            >
                              Actief
                            </span>
                          )}
                          {profile.isDemo && (
                            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-muted)]">
                              Demo
                            </span>
                          )}
                          {profile.linkedFolderName && !profile.isDemo && (
                            <span
                              className="rounded-full border px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--sem-paldium-soft)',
                                borderColor: 'var(--sem-paldium-border)',
                                color: 'var(--sem-paldium-text)',
                              }}
                            >
                              Live
                            </span>
                          )}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {profile.palCount} Pals · {profile.baseCount} bases
                          {profile.eggCount > 0 ? ` · ${profile.eggCount} eieren` : ''}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-[var(--text-muted)] truncate">
                          {profile.linkedFolderName
                            ? `Map: ${profile.linkedFolderName}`
                            : profile.fileName}
                          {profile.lastSyncedAt ? ` · ${formatTime(profile.lastSyncedAt)}` : ''}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid={`rename-world-${profile.id}`}
                          onClick={() => startRename(profile.id, profile.name)}
                          aria-label={`Hernoem ${profile.name}`}
                          title="Wereld hernoemen"
                          className="min-h-10 min-w-10 rounded-lg border border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          data-testid={`delete-world-${profile.id}`}
                          onClick={() => void deleteWorldProfile(profile.id)}
                          aria-label={`Verwijder ${profile.name}`}
                          title="Wereld verwijderen"
                          className="min-h-10 min-w-10 rounded-lg border border-transparent hover:border-[var(--sem-negative-border)] hover:bg-[var(--sem-negative-soft)] text-[var(--text-muted)] hover:text-[var(--sem-negative)] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Unloaded Sibling Worlds Auto-Discovered in Linked SaveGames Parent Folder */}
          {unloadedDiscoveredWorlds.length > 0 && (
            <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
              <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Ook gevonden in gekoppelde SaveGames-map ({unloadedDiscoveredWorlds.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {unloadedDiscoveredWorlds.map((dw) => (
                  <button
                    key={dw.worldDirName}
                    type="button"
                    data-testid={`load-discovered-world-${dw.worldDirName}`}
                    disabled={folderRefreshing}
                    onClick={() => void loadDiscoveredWorld(dw.worldDirName)}
                    className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-mono-tabular text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--sem-paldium)] shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[180px]">{dw.worldDirName}</span>
                    <span className="text-[var(--text-secondary)] font-sans font-semibold">Laden →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Drag & Drop Upload + Folder Sync Card (Strictly 1 Primary Amber CTA!) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length > 0) {
            void parseFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-5 sm:p-6 text-center transition-colors ${
          dragging
            ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex justify-center mb-2.5">
          <PalSphereMark size={36} />
        </div>
        <h2 className="font-display font-semibold text-base">
          Sleep je <code className="font-mono-tabular">Level.sav</code>, world{' '}
          <code className="font-mono-tabular">.zip</code>,{' '}
          <code className="font-mono-tabular">GlobalPalStorage.sav</code> of{' '}
          <code className="font-mono-tabular">.palcomp.json</code> hierheen
        </h2>

        {/* Action Buttons: only 1 primary amber CTA (Upload when not linked, Refresh when linked) */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            data-testid="save-file-input"
            multiple
            accept=".sav,.zip,.json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void parseFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`min-h-11 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
              isLiveLinked
                ? 'border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-[var(--text-primary)]'
                : ''
            }`}
            style={
              !isLiveLinked
                ? { backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }
                : undefined
            }
          >
            <Upload className="h-4 w-4" /> Kies .sav / .zip / .json
          </button>

          <input
            ref={folderInputRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void parseFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="min-h-11 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
          >
            <FolderOpen className="h-4 w-4 text-[var(--text-secondary)]" /> Hele World-Map
          </button>

          <button
            type="button"
            data-testid="load-demo-save-btn"
            onClick={async () => {
              await loadDemoSave();
              setActiveTab('bases');
            }}
            className="min-h-11 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--border-strong)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" /> Laad Demo-Save
          </button>
        </div>

        {/* Live Folder Sync Panel */}
        <div
          data-testid="folder-sync-panel"
          className="mt-4 max-w-2xl mx-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 text-left space-y-2.5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <FolderSync
                className="h-4 w-4 shrink-0 mt-0.5"
                style={{
                  color:
                    linkedFolderName && folderPermissionState === 'granted'
                      ? 'var(--sem-optimal)'
                      : 'var(--text-secondary)',
                }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                  <span>Live Map-Koppeling</span>
                  {linkedFolderName && (
                    <span
                      className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-full border"
                      style={
                        folderPermissionState === 'prompt'
                          ? {
                              backgroundColor: 'var(--sem-gold-soft)',
                              borderColor: 'var(--sem-gold-border)',
                              color: 'var(--sem-gold)',
                            }
                          : {
                              backgroundColor: 'var(--sem-optimal-soft)',
                              borderColor: 'var(--sem-optimal-border)',
                              color: 'var(--sem-optimal)',
                            }
                      }
                    >
                      {folderPermissionState === 'prompt'
                        ? `Heractiveer: ${linkedFolderName}`
                        : `Gekoppeld: ${linkedFolderName}`}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                  {folderSyncSupported
                    ? linkedFolderName
                      ? folderPermissionState === 'prompt'
                        ? 'Klik 1× om leestoegang te heractiveren na browser-herstart.'
                        : autoSyncEnabled
                          ? 'Auto-sync checkt elke 15s op een nieuwere Level.sav.'
                          : 'Ververs handmatig hier of via de bovenbalk.'
                      : 'Koppel 1× je World-map of SaveGames-map (detecteert ook meerdere werelden automatisch).'
                    : 'Niet ondersteund in deze browser (werkt in desktop Chrome / Edge / Brave).'}
                </p>
              </div>
            </div>

            {folderSyncSupported && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {linkedFolderName ? (
                  <>
                    <button
                      type="button"
                      data-testid="refresh-linked-folder-btn"
                      onClick={() => void refreshLinkedFolder()}
                      disabled={folderRefreshing}
                      className="min-h-10 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      style={{
                        backgroundColor: 'var(--sem-accent)',
                        color: 'var(--sem-accent-fg)',
                      }}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${folderRefreshing ? 'animate-spin' : ''}`} />
                      <span>
                        {folderRefreshing
                          ? 'Verversen...'
                          : folderPermissionState === 'prompt'
                            ? 'Heractiveer map'
                            : 'Ververs nu'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="unlink-folder-btn"
                      onClick={() => void unlinkFolder()}
                      className="min-h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                      title="Map-koppeling verwijderen"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>Ontkoppel</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    data-testid="link-world-folder-btn"
                    onClick={() => void linkFolder()}
                    disabled={folderRefreshing}
                    className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderSync className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    <span>Koppel World-map 1×</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {linkedFolderName && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[var(--text-secondary)]">
                <span>
                  Gesynct:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatTime(lastSyncedAt) ?? 'Nog niet'}
                  </strong>
                </span>
                {lastSaveFileModifiedAt && (
                  <span>
                    Op schijf:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatTime(lastSaveFileModifiedAt)}
                    </strong>
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="auto-sync-toggle"
                  checked={autoSyncEnabled}
                  onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                />
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  Auto-sync (15s)
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Live Parse Progress Bar */}
        {parseProgress && (
          <div className="mt-4 max-w-md mx-auto space-y-1.5" data-testid="parse-progress">
            <div className="flex items-center justify-between text-xs font-mono-tabular text-[var(--text-secondary)]">
              <span>{parseProgress.message}</span>
              <span>{parseProgress.progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${parseProgress.progressPct}%`,
                  backgroundColor: 'var(--sem-optimal)',
                }}
              />
            </div>
          </div>
        )}

        {/* Typed Parse Error Banner */}
        {parseError && (
          <div
            data-testid="parse-error"
            className="mt-4 max-w-xl mx-auto rounded-lg border p-3.5 text-left text-xs flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--sem-action-soft)',
              borderColor: 'var(--sem-action-border)',
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--sem-action-coral)]" />
            <div className="space-y-1">
              <div className="font-semibold text-[var(--sem-action-coral)]">
                Kon save-bestand niet volledig uitlezen
              </div>
              <div className="text-[var(--text-primary)]">{parseError}</div>
            </div>
          </div>
        )}
      </div>

      {/* Parser Warnings */}
      {snapshot && snapshot.warnings.length > 0 && (
        <div
          data-testid="snapshot-warnings"
          className="rounded-xl border p-3.5 flex items-start gap-2.5 text-xs"
          style={{
            backgroundColor: 'var(--sem-action-soft)',
            borderColor: 'var(--sem-action-border)',
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--sem-action)]" />
          <div className="space-y-1">
            <div className="font-semibold text-[var(--sem-action)]">
              Aandachtspunten bij geïmporteerde save
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-primary)]">
              {snapshot.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Active Save Details + Player/Guild/World Rules */}
      {snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {snapshot.isDedicatedServer ? (
                  <Server className="h-4 w-4 text-[var(--sem-optimal)]" />
                ) : (
                  <HardDrive className="h-4 w-4 text-[var(--sem-optimal)]" />
                )}
                <h2 className="font-display font-semibold text-base">Actieve Save-Snapshot</h2>
              </div>
              <button
                type="button"
                onClick={() => void clearSnapshot()}
                className="min-h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--sem-negative)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Wissen
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
              <div className="p-2.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">BESTAND</dt>
                <dd className="text-[var(--text-primary)] font-semibold truncate mt-0.5">
                  {snapshot.fileName}
                </dd>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">FORMAAT / TYPE</dt>
                <dd className="text-[var(--text-primary)] font-semibold truncate mt-0.5">
                  {snapshot.compressionDetected ?? snapshot.sourceType}
                </dd>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">TOTAAL PALS</dt>
                <dd className="text-[var(--sem-optimal)] font-bold text-sm mt-0.5">
                  {snapshot.pals.length}
                </dd>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">BASES IN SAVE</dt>
                <dd className="text-[var(--text-primary)] font-bold text-sm mt-0.5">
                  {snapshot.bases.length}
                </dd>
              </div>
            </dl>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-secondary)]">
                Lichte export voor mobiel zonder 40 MB{' '}
                <code className="font-mono-tabular px-1 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
                  .sav
                </code>
              </span>
              <button
                type="button"
                data-testid="export-portable-json"
                onClick={handleExportPortable}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--text-secondary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export .palcomp.json
              </button>
            </div>
          </section>

          {/* Speler, Guild & Wereldregels */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--text-secondary)]" />
              <h2 className="font-display font-semibold text-base">Speler, Guild &amp; Wereldregels</h2>
            </div>

            {snapshot.players.length > 0 && (
              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Actieve Speler</span>
                <select
                  data-testid="player-selector"
                  value={selectedPlayerUid ?? ''}
                  onChange={(e) => setSelectedPlayerUid(e.target.value || null)}
                  className="mt-1 w-full min-h-10 pl-3 pr-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm text-[var(--text-primary)]"
                >
                  {snapshot.players.map((p) => (
                    <option key={p.playerUid} value={p.playerUid}>
                      {p.playerName} {p.guildName ? `(${p.guildName})` : ''} — {p.palCount} Pals
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <span className="text-xs sm:text-sm font-medium">Hele Guild meenemen</span>
                <input
                  type="checkbox"
                  data-testid="toggle-guild-pals"
                  checked={includeGuildPals}
                  onChange={(e) => setIncludeGuildPals(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <span className="text-xs sm:text-sm font-medium">Party-Pals uitsluiten van bases</span>
                <input
                  type="checkbox"
                  data-testid="toggle-exclude-party"
                  checked={excludePartyPals}
                  onChange={(e) => setExcludePartyPals(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>

              <ExcludedPrefixControl testIdPrefix="sync-prefix" />

              <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <span className="text-xs sm:text-sm font-medium">24/7 Server Nacht-modus</span>
                <input
                  type="checkbox"
                  checked={nightMode247}
                  onChange={(e) => setNightMode247(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <span className="text-xs sm:text-sm font-medium">Pal Surgery Table (Tech Lv 38+)</span>
                <input
                  type="checkbox"
                  checked={surgery.enabled}
                  onChange={(e) => setSurgeryEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* Progressive Disclosure: Save-Locatie Copy-Helper (collapsed by default once a save is loaded) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <button
          type="button"
          aria-expanded={pathsOpen}
          onClick={() => setPathsOpen((v) => !v)}
          className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-surface-elevated)] transition-colors"
        >
          <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
            Waar vind ik mijn Palworld save-bestanden? (1-klik kopiëren)
          </span>
          {pathsOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          )}
        </button>

        {pathsOpen && (
          <div className="p-4 pt-2 border-t border-[var(--border-subtle)] grid grid-cols-1 md:grid-cols-3 gap-3">
            {SAVE_PATHS.map((item, idx) => (
              <div
                key={item.label}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{item.hint}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 min-w-0 truncate font-mono-tabular text-[11px] px-2 py-1.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                    {item.path}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyPath(idx, item.path)}
                    aria-label={`Kopieer pad voor ${item.label}`}
                    className="min-h-8 min-w-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {copiedIdx === idx ? (
                      <Check className="h-3.5 w-3.5 text-[var(--sem-optimal)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
