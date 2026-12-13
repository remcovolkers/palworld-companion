import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import {
  clearSavedFolderHandle,
  getSavedFolderHandle,
  peekLevelSavLastModified,
  persistWorldFolderHandle,
  pickWorldFolder,
  queryFolderReadPermission,
  readSavFilesFromDirectoryHandle,
  type NamedSaveFile,
} from '../utils/folderSync';
import type { SaveSnapshot } from '../types/palworld';
import type { ParseWorkerRequest, ParseWorkerResponse } from '../workers/saveParser.worker';

// Module-scoped singleton worker + generation token so tab switches never orphan/leak workers
// and overlapping uploads cleanly cancel previous runs.
let activeWorker: Worker | null = null;
let activeParseGeneration = 0;

function terminateActiveWorker(): void {
  if (activeWorker) {
    activeWorker.terminate();
    activeWorker = null;
  }
}

function formatHMS(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Runs 100% client-side Palworld .sav/.zip/JSON parsing in a dedicated Web Worker
 * using Transferable ArrayBuffers so 30-50+ MB dedicated server saves never freeze the UI.
 * Resolves only after the Worker completes and the snapshot is applied to the store.
 */
export function useSaveParser() {
  const setParseProgress = useAppStore((s) => s.setParseProgress);
  const setParseError = useAppStore((s) => s.setParseError);
  const applyParsedSnapshot = useAppStore((s) => s.applyParsedSnapshot);
  const importPortableJson = useAppStore((s) => s.importPortableJson);

  const parseFiles = useCallback(
    async (fileList: FileList | File[] | NamedSaveFile[]): Promise<SaveSnapshot | null> => {
      const rawItems = Array.from(fileList as ArrayLike<File | NamedSaveFile>);
      if (rawItems.length === 0) return null;

      const entries: NamedSaveFile[] = rawItems.map((item) => {
        if ('file' in item && item.file instanceof File) {
          return item;
        }
        const f = item as File & { webkitRelativePath?: string };
        return { name: f.webkitRelativePath || f.name, file: f };
      });

      const myGeneration = ++activeParseGeneration;
      terminateActiveWorker();
      setParseError(null);

      // Fast path for portable .palcomp.json snapshots
      if (entries.length === 1 && entries[0]!.name.toLowerCase().endsWith('.palcomp.json')) {
        try {
          setParseProgress({ stage: 'reading', progressPct: 35, message: 'Portable snapshot laden...' });
          const text = await entries[0]!.file.text();
          if (myGeneration !== activeParseGeneration) return null;
          await importPortableJson(text);
          if (myGeneration === activeParseGeneration) {
            setParseProgress(null);
          }
          return useAppStore.getState().snapshot;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Kon .palcomp.json niet laden.';
          if (myGeneration === activeParseGeneration) {
            setParseError(msg);
          }
          throw new Error(msg);
        }
      }

      setParseProgress({ stage: 'reading', progressPct: 5, message: `${entries.length} bestand(en) inlezen...` });

      try {
        const buffers: Array<{ name: string; buffer: ArrayBuffer }> = [];
        const transferables: ArrayBuffer[] = [];

        for (const entry of entries) {
          const buf = await entry.file.arrayBuffer();
          if (myGeneration !== activeParseGeneration) return null;
          buffers.push({ name: entry.name, buffer: buf });
          transferables.push(buf);
        }

        const worker = new Worker(
          new URL('../workers/saveParser.worker.ts', import.meta.url),
          { type: 'module' },
        );
        activeWorker = worker;

        return await new Promise<SaveSnapshot | null>((resolve, reject) => {
          worker.onmessage = async (ev: MessageEvent<ParseWorkerResponse>) => {
            if (myGeneration !== activeParseGeneration) {
              worker.terminate();
              resolve(null);
              return;
            }
            const data = ev.data;
            if (data.type === 'progress') {
              setParseProgress(data.event);
            } else if (data.type === 'success') {
              terminateActiveWorker();
              await applyParsedSnapshot(data.snapshot, false);
              resolve(data.snapshot);
            } else if (data.type === 'error') {
              terminateActiveWorker();
              setParseError(data.message);
              reject(new Error(data.message));
            }
          };

          worker.onerror = (err) => {
            if (myGeneration !== activeParseGeneration) {
              worker.terminate();
              resolve(null);
              return;
            }
            terminateActiveWorker();
            const msg = `Parser Worker fout: ${err.message || 'Onbekende fout'}`;
            setParseError(msg);
            reject(new Error(msg));
          };

          const req: ParseWorkerRequest = { files: buffers };
          worker.postMessage(req, transferables);
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Fout bij lezen van bestand.';
        if (myGeneration === activeParseGeneration) {
          terminateActiveWorker();
          setParseError(msg);
        }
        throw new Error(msg);
      }
    },
    [applyParsedSnapshot, importPortableJson, setParseError, setParseProgress],
  );

  return { parseFiles };
}

const AUTO_SYNC_INTERVAL_MS = 15_000;

/**
 * Manages 1-click File System Access API live-refresh + optional automatic 15s polling
 * (triggered ONLY when `Level.sav` lastModified changes on disk).
 * 100% client-side, read-only, persists directory handle in IndexedDB.
 */
export function useFolderSync(enableBackgroundRunner = false) {
  const { parseFiles } = useSaveParser();
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const autoSyncEnabled = useAppStore((s) => s.autoSyncEnabled);
  const folderPermissionState = useAppStore((s) => s.folderPermissionState);
  const setLinkedFolderName = useAppStore((s) => s.setLinkedFolderName);
  const setFolderRefreshing = useAppStore((s) => s.setFolderRefreshing);
  const setFolderPermissionState = useAppStore((s) => s.setFolderPermissionState);
  const setLastSyncTimestamps = useAppStore((s) => s.setLastSyncTimestamps);
  const setSyncToast = useAppStore((s) => s.setSyncToast);
  const setParseError = useAppStore((s) => s.setParseError);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (kind: 'success' | 'info' | 'error', message: string, durationMs = 5500) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setSyncToast({ kind, message });
      toastTimerRef.current = window.setTimeout(() => {
        setSyncToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    [setSyncToast],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Hydrate saved directory handle & check read permission once at app root
  useEffect(() => {
    if (!enableBackgroundRunner) return;
    let cancelled = false;
    void getSavedFolderHandle().then(async (h) => {
      if (cancelled || !h) return;
      setLinkedFolderName(h.name);
      const perm = await queryFolderReadPermission(h);
      if (!cancelled) {
        setFolderPermissionState(perm === 'granted' ? 'granted' : 'prompt');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enableBackgroundRunner, setFolderPermissionState, setLinkedFolderName]);

  const linkFolder = useCallback(async () => {
    setParseError(null);
    try {
      const handle = await pickWorldFolder();
      if (!handle) return;

      setFolderRefreshing(true);
      const res = await readSavFilesFromDirectoryHandle(handle, true);
      await persistWorldFolderHandle(handle);
      setLinkedFolderName(res.resolvedWorldName || handle.name);
      setFolderPermissionState('granted');

      const snap = await parseFiles(res.files);
      const now = Date.now();
      setLastSyncTimestamps(now, res.levelLastModified ?? null);
      if (snap) {
        const eggTotal = snap.eggOverview?.bredTotal ?? 0;
        const saveTime = res.levelLastModified ? ` · save van ${formatHMS(res.levelLastModified)}` : '';
        showToast(
          'success',
          `Map gekoppeld! ${snap.pals.length} Pals · ${eggTotal} eieren${saveTime}`,
          7000,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kon world-map niet koppelen.';
      setParseError(msg);
      showToast('error', msg, 8000);
    } finally {
      setFolderRefreshing(false);
    }
  }, [
    parseFiles,
    setFolderPermissionState,
    setFolderRefreshing,
    setLastSyncTimestamps,
    setLinkedFolderName,
    setParseError,
    showToast,
  ]);

  const refreshLinkedFolder = useCallback(
    async (opts?: { silentAuto?: boolean }) => {
      if (useAppStore.getState().folderRefreshing) return;
      const isAuto = Boolean(opts?.silentAuto);
      if (!isAuto) setParseError(null);

      try {
        const handle = await getSavedFolderHandle();
        if (!handle) {
          setLinkedFolderName(null);
          setFolderPermissionState('unknown');
          if (!isAuto) {
            const msg = 'Geen gekoppelde world-map gevonden. Koppel je map opnieuw onder Save & Sync.';
            setParseError(msg);
            showToast('error', msg, 7000);
          }
          return;
        }

        // For background auto-sync, peek Level.sav lastModified in <2ms and skip if unchanged
        if (isAuto) {
          const perm = await queryFolderReadPermission(handle);
          if (perm !== 'granted') {
            setFolderPermissionState('prompt');
            return;
          }
          const latestMod = await peekLevelSavLastModified(handle);
          const prevMod = useAppStore.getState().lastSaveFileModifiedAt;
          if (!latestMod || (prevMod !== null && latestMod <= prevMod)) {
            return;
          }
        }

        setFolderRefreshing(true);
        const prevMod = useAppStore.getState().lastSaveFileModifiedAt;
        const res = await readSavFilesFromDirectoryHandle(handle, !isAuto);
        setLinkedFolderName(res.resolvedWorldName || handle.name);
        setFolderPermissionState('granted');

        const snap = await parseFiles(res.files);
        const now = Date.now();
        const isUnchanged =
          !isAuto &&
          prevMod !== null &&
          res.levelLastModified !== undefined &&
          res.levelLastModified === prevMod;

        setLastSyncTimestamps(now, res.levelLastModified ?? null);

        if (snap) {
          const eggTotal = snap.eggOverview?.bredTotal ?? 0;
          const saveTime = res.levelLastModified ? formatHMS(res.levelLastModified) : formatHMS(now);
          if (isUnchanged) {
            showToast(
              'info',
              `Al up-to-date (Level.sav op schijf is nog van ${saveTime}) · ${snap.pals.length} Pals · ${eggTotal} eieren`,
              5500,
            );
          } else {
            showToast(
              'success',
              `${isAuto ? 'Auto-sync' : 'Bijgewerkt'} (save ${saveTime}) · ${snap.pals.length} Pals · ${eggTotal} eieren`,
              5500,
            );
          }
        }
      } catch (err) {
        if (!isAuto) {
          const msg = err instanceof Error ? err.message : 'Verversen uit gekoppelde map mislukt.';
          setParseError(msg);
          showToast('error', msg, 8000);
        }
      } finally {
        setFolderRefreshing(false);
      }
    },
    [
      parseFiles,
      setFolderPermissionState,
      setFolderRefreshing,
      setLastSyncTimestamps,
      setLinkedFolderName,
      setParseError,
      showToast,
    ],
  );

  // Automatic 15-second live-sync watcher when enabled & permission granted
  useEffect(() => {
    if (!enableBackgroundRunner) return;
    if (!linkedFolderName || !autoSyncEnabled || folderPermissionState !== 'granted') return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLinkedFolder({ silentAuto: true });
      }
    }, AUTO_SYNC_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [
    enableBackgroundRunner,
    linkedFolderName,
    autoSyncEnabled,
    folderPermissionState,
    refreshLinkedFolder,
  ]);

  const unlinkFolder = useCallback(async () => {
    await clearSavedFolderHandle();
    setLinkedFolderName(null);
    setFolderPermissionState('unknown');
    setLastSyncTimestamps(null, null);
    showToast('info', 'Map-koppeling verwijderd.', 3500);
  }, [setFolderPermissionState, setLastSyncTimestamps, setLinkedFolderName, showToast]);

  return { linkFolder, refreshLinkedFolder, unlinkFolder };
}
