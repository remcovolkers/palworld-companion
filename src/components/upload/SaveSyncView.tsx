import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  Download,
  FolderOpen,
  FolderSync,
  HardDrive,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  Users,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useFolderSync, useSaveParser } from '../../hooks/useSaveParser';
import { isFolderSyncSupported } from '../../utils/folderSync';
import { PalSphereMark } from '../common/PalforgeLogo';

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
  const { linkFolder, refreshLinkedFolder, unlinkFolder } = useFolderSync(false);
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
  const [dragging, setDragging] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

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
    a.download = `palforge-snapshot-${new Date().toISOString().slice(0, 10)}.palcomp.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5" data-testid="save-sync-view">
      <div>
        <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          100% Client-Side Web Worker · PlZ (zlib) &amp; PlM (Oodle Kraken) · Zero Upload naar Servers
        </div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
          Save Import &amp; Server Sync
        </h1>
      </div>

      {/* Main Drag & Drop Upload Card */}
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
        className={`palworld-hero-surface rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          dragging
            ? 'border-[var(--sem-paldium)] bg-[var(--sem-paldium-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex justify-center mb-3">
          <PalSphereMark size={44} />
        </div>
        <h2 className="font-display font-semibold text-base sm:text-lg">
          Sleep je <code className="font-mono-tabular">Level.sav</code>, world <code className="font-mono-tabular">.zip</code>,{' '}
          <code className="font-mono-tabular">GlobalPalStorage.sav</code> of <code className="font-mono-tabular">.palcomp.json</code> hierheen
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-xl mx-auto mt-1.5 leading-relaxed">
          Alles wordt 100% lokaal in je browser geparsed via een Web Worker — jouw server-save verlaat nooit je PC. Her-uploaden behoudt je bases, prioriteiten en gepinde Pals.
        </p>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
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
            className="min-h-11 px-4 rounded-lg font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: 'var(--sem-accent)', color: 'var(--sem-accent-fg)' }}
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
            className="min-h-11 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <FolderOpen className="h-4 w-4" /> Hele World-Map kiezen
          </button>

          <button
            type="button"
            data-testid="load-demo-save-btn"
            onClick={async () => {
              await loadDemoSave();
              setActiveTab('bases');
            }}
            className="min-h-11 px-4 rounded-lg border border-[var(--sem-optimal-border)] bg-[var(--sem-optimal-soft)] text-[var(--sem-optimal)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" /> Laad Endgame Demo-Save
          </button>
        </div>

        {/* 1-Click Local Folder Live-Refresh + Auto-Sync (File System Access API — Chrome/Edge desktop) */}
        <div
          data-testid="folder-sync-panel"
          className="mt-5 max-w-2xl mx-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5 text-left space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor:
                    linkedFolderName && folderPermissionState === 'granted'
                      ? 'var(--sem-optimal-soft)'
                      : linkedFolderName && folderPermissionState === 'prompt'
                        ? 'var(--sem-gold-soft)'
                        : 'var(--sem-paldium-soft)',
                  borderColor:
                    linkedFolderName && folderPermissionState === 'granted'
                      ? 'var(--sem-optimal-border)'
                      : linkedFolderName && folderPermissionState === 'prompt'
                        ? 'var(--sem-gold-border)'
                        : 'var(--sem-paldium-border)',
                  color:
                    linkedFolderName && folderPermissionState === 'granted'
                      ? 'var(--sem-optimal)'
                      : linkedFolderName && folderPermissionState === 'prompt'
                        ? 'var(--sem-gold)'
                        : 'var(--sem-paldium)',
                }}
              >
                <FolderSync className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                  <span>Live Map-Koppeling (Auto-Sync &amp; 1-Klik Ververs)</span>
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
                        : `Live gekoppeld: ${linkedFolderName}`}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                  {folderSyncSupported
                    ? linkedFolderName
                      ? folderPermissionState === 'prompt'
                        ? 'Na het heropenen van je browser is 1 klik nodig om leestoegang te heractiveren. Daarna synct de app weer automatisch.'
                        : autoSyncEnabled
                          ? 'Auto-sync checkt elke 15 sec of PalServer een nieuwere Level.sav heeft geschreven — of klik direct op "Ververs nu".'
                          : 'Klik op "Ververs nu" (hier of rechtsboven in de header) om Level.sav + Players/*.sav direct opnieuw uit te lezen.'
                      : 'Koppel 1× je PalServer World-map (bijv. 0C51224E... of de map "0") — daarna leest PALFORGE nieuwe saves automatisch bij zonder scripts.'
                    : 'Niet ondersteund in deze browser (werkt in desktop Chrome / Edge / Brave). Gebruik hierboven "Hele World-Map kiezen".'}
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
                      className="min-h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      style={
                        folderPermissionState === 'prompt'
                          ? {
                              backgroundColor: 'var(--sem-accent)',
                              borderColor: 'var(--sem-accent)',
                              color: 'var(--sem-accent-fg)',
                            }
                          : {
                              backgroundColor: 'var(--sem-optimal)',
                              borderColor: 'var(--sem-optimal)',
                              color: 'var(--sem-optimal-fg)',
                            }
                      }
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
                      className="min-h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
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
                    className="min-h-10 px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--sem-paldium-soft)',
                      borderColor: 'var(--sem-paldium-border)',
                      color: 'var(--sem-paldium-text)',
                    }}
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    <span>Koppel World-map 1×</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Live Sync Telemetry + Auto-Sync Toggle when linked */}
          {linkedFolderName && (
            <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[var(--text-secondary)]">
                <span>
                  Laatst gesynct:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatTime(lastSyncedAt) ?? 'Nog niet in deze sessie'}
                  </strong>
                </span>
                {lastSaveFileModifiedAt && (
                  <span>
                    Level.sav op schijf:{' '}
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
                  Auto-sync (elke 15s)
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Live Parse Progress Bar */}
        {parseProgress && (
          <div className="mt-5 max-w-md mx-auto space-y-1.5" data-testid="parse-progress">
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
            className="mt-5 max-w-xl mx-auto rounded-lg border p-3.5 text-left text-xs flex items-start gap-2.5"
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

      {/* Parser Warnings Banner (when non-fatal warnings exist on snapshot) */}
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

      {/* Active Save Details + Player/Guild Selector + Portable Snapshot Export */}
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
                className="min-h-8 px-2.5 rounded border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--sem-action-coral)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Wissen
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
              <div className="p-2.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">BESTAND</dt>
                <dd className="text-[var(--text-primary)] font-semibold truncate mt-0.5">
                  {snapshot.fileName}
                </dd>
              </div>
              <div className="p-2.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">FORMAAT / TYPE</dt>
                <dd className="text-[var(--text-primary)] font-semibold truncate mt-0.5">
                  {snapshot.compressionDetected ?? snapshot.sourceType}
                </dd>
              </div>
              <div className="p-2.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">TOTAAL PALS</dt>
                <dd className="text-[var(--sem-optimal)] font-bold text-sm mt-0.5">
                  {snapshot.pals.length}
                </dd>
              </div>
              <div className="p-2.5 rounded bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]">
                <dt className="text-[var(--text-muted)]">BASES IN SAVE</dt>
                <dd className="text-[var(--text-primary)] font-bold text-sm mt-0.5">
                  {snapshot.bases.length}
                </dd>
              </div>
            </dl>

            {/* Portable .palcomp.json Export for Mobile */}
            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--text-secondary)]">
                Open je checklist op mobiel zonder 40 MB{' '}
                <code className="font-mono-tabular px-1 py-0.5 rounded bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
                  .sav
                </code>
                :
              </div>
              <button
                type="button"
                data-testid="export-portable-json"
                onClick={handleExportPortable}
                className="min-h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--sem-accent)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export .palcomp.json
              </button>
            </div>
          </section>

          {/* Player / Guild Filter & Exclusions */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--sem-accent)]" />
              <h2 className="font-display font-semibold text-base">Speler, Guild &amp; Uitsluitingen</h2>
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

            <div className="space-y-2">
              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Hele Guild meenemen</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Inclusief gedeelde base-workers en guildgenoten
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="toggle-guild-pals"
                  checked={includeGuildPals}
                  onChange={(e) => setIncludeGuildPals(e.target.checked)}
                  className="h-5 w-5 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Party-Pals uitsluiten van bases</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Voorkomt dat je mounts/fighters als base-worker worden ingepland
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="toggle-exclude-party"
                  checked={excludePartyPals}
                  onChange={(e) => setExcludePartyPals(e.target.checked)}
                  className="h-5 w-5 accent-[var(--sem-optimal)] cursor-pointer"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* Save-Locatie Copy-Helper */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="font-display font-semibold text-sm">
          Waar vind ik mijn Palworld save-bestanden? (1-klik kopiëren)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SAVE_PATHS.map((item, idx) => (
            <div
              key={item.label}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</div>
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
                  className="min-h-8 min-w-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--sem-accent)] inline-flex items-center justify-center shrink-0 cursor-pointer"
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
      </section>
    </div>
  );
};
