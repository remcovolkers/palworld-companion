import { useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import {
  clearSavedFolderHandle,
  discoverWorldsInFolderHandle,
  getSavedFolderHandle,
  getSharedParentFolderHandle,
  peekLevelSavLastModified,
  persistSharedParentFolderHandle,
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
    async (
      fileList: FileList | File[] | NamedSaveFile[],
      opts?: {
        forceNewProfile?: boolean;
        profileId?: string;
        profileName?: string;
        linkedFolderName?: string | null;
        linkedSubDirName?: string | null;
        lastSyncedAt?: number | null;
        lastSaveFileModifiedAt?: number | null;
      },
    ): Promise<SaveSnapshot | null> => {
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
              await applyParsedSnapshot(data.snapshot, false, opts);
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
  const activeWorldId = useAppStore((s) => s.activeWorldId);
  const linkedFolderName = useAppStore((s) => s.linkedFolderName);
  const autoSyncEnabled = useAppStore((s) => s.autoSyncEnabled);
  const folderPermissionState = useAppStore((s) => s.folderPermissionState);
  const setLinkedFolderName = useAppStore((s) => s.setLinkedFolderName);
  const setFolderRefreshing = useAppStore((s) => s.setFolderRefreshing);
  const setFolderPermissionState = useAppStore((s) => s.setFolderPermissionState);
  const setLastSyncTimestamps = useAppStore((s) => s.setLastSyncTimestamps);
  const setSyncToast = useAppStore((s) => s.setSyncToast);
  const setParseError = useAppStore((s) => s.setParseError);
  const setDiscoveredFolderWorlds = useAppStore((s) => s.setDiscoveredFolderWorlds);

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

  // Hydrate saved directory handle & check read permission for the active world profile
  useEffect(() => {
    if (!enableBackgroundRunner) return;
    let cancelled = false;

    const hydrate = async () => {
      const state = useAppStore.getState();
      const activeProfile = state.worldProfiles.find((p) => p.id === state.activeWorldId);
      const profileHandle = await getSavedFolderHandle(state.activeWorldId);
      const parentHandle = await getSharedParentFolderHandle();

      if (cancelled) return;

      if (profileHandle && (activeProfile?.linkedFolderName || !state.activeWorldId)) {
        const perm = await queryFolderReadPermission(profileHandle);
        if (!cancelled) {
          setLinkedFolderName(activeProfile?.linkedFolderName ?? profileHandle.name);
          setFolderPermissionState(perm === 'granted' ? 'granted' : 'prompt');
          if (perm === 'granted') {
            const worlds = await discoverWorldsInFolderHandle(profileHandle);
            if (!cancelled && worlds.length > 1) {
              setDiscoveredFolderWorlds(worlds);
            }
          }
        }
      } else if (activeProfile && !activeProfile.linkedFolderName) {
        setFolderPermissionState('unknown');
      }

      if (parentHandle && !cancelled) {
        const parentPerm = await queryFolderReadPermission(parentHandle);
        if (!cancelled && parentPerm === 'granted') {
          const worlds = await discoverWorldsInFolderHandle(parentHandle);
          if (!cancelled && worlds.length > 1) {
            setDiscoveredFolderWorlds(worlds);
          }
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [
    enableBackgroundRunner,
    activeWorldId,
    setDiscoveredFolderWorlds,
    setFolderPermissionState,
    setLinkedFolderName,
  ]);

  const linkFolder = useCallback(
    async (opts?: { asNewWorld?: boolean }) => {
      setParseError(null);
      try {
        const handle = await pickWorldFolder();
        if (!handle) return;

        setFolderRefreshing(true);
        const res = await readSavFilesFromDirectoryHandle(handle, true);
        const now = Date.now();
        const folderLabel = res.resolvedWorldName || handle.name;

        const snap = await parseFiles(res.files, {
          forceNewProfile: opts?.asNewWorld,
          linkedFolderName: folderLabel,
          linkedSubDirName: res.resolvedWorldName,
          lastSyncedAt: now,
          lastSaveFileModifiedAt: res.levelLastModified ?? null,
        });

        const newActiveId = useAppStore.getState().activeWorldId;
        await persistWorldFolderHandle(handle, newActiveId);
        if (res.discoveredWorlds.length > 1) {
          await persistSharedParentFolderHandle(handle);
          setDiscoveredFolderWorlds(res.discoveredWorlds);
        }

        setLinkedFolderName(folderLabel);
        setFolderPermissionState('granted');
        setLastSyncTimestamps(now, res.levelLastModified ?? null);

        if (snap) {
          const eggTotal = snap.eggOverview?.bredTotal ?? 0;
          const saveTime = res.levelLastModified ? ` · save van ${formatHMS(res.levelLastModified)}` : '';
          const extraMsg =
            res.discoveredWorlds.length > 1
              ? ` (+ ${res.discoveredWorlds.length - 1} andere wereld(en) gevonden!)`
              : '';
          showToast(
            'success',
            `Map gekoppeld! ${snap.pals.length} Pals · ${eggTotal} eieren${saveTime}${extraMsg}`,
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
    },
    [
      parseFiles,
      setDiscoveredFolderWorlds,
      setFolderPermissionState,
      setFolderRefreshing,
      setLastSyncTimestamps,
      setLinkedFolderName,
      setParseError,
      showToast,
    ],
  );

  const loadDiscoveredWorld = useCallback(
    async (worldDirName: string) => {
      setParseError(null);
      try {
        const state = useAppStore.getState();
        const handle =
          (await getSharedParentFolderHandle()) ??
          (await getSavedFolderHandle(state.activeWorldId));
        if (!handle) {
          const msg = 'Gekoppelde SaveGames-map niet gevonden. Koppel de map opnieuw.';
          setParseError(msg);
          showToast('error', msg, 7000);
          return;
        }

        setFolderRefreshing(true);
        const res = await readSavFilesFromDirectoryHandle(handle, true, worldDirName);
        const now = Date.now();
        const folderLabel = res.resolvedWorldName || worldDirName;

        const snap = await parseFiles(res.files, {
          linkedFolderName: folderLabel,
          linkedSubDirName: res.resolvedWorldName,
          lastSyncedAt: now,
          lastSaveFileModifiedAt: res.levelLastModified ?? null,
        });

        const newActiveId = useAppStore.getState().activeWorldId;
        await persistWorldFolderHandle(handle, newActiveId);
        if (res.discoveredWorlds.length > 1) {
          await persistSharedParentFolderHandle(handle);
          setDiscoveredFolderWorlds(res.discoveredWorlds);
        }

        setLinkedFolderName(folderLabel);
        setFolderPermissionState('granted');
        setLastSyncTimestamps(now, res.levelLastModified ?? null);

        if (snap) {
          const worldTitle =
            useAppStore.getState().worldProfiles.find((p) => p.id === newActiveId)?.name ??
            folderLabel;
          showToast(
            'success',
            `Wereld "${worldTitle}" geladen (${snap.pals.length} Pals · ${snap.bases.length} bases)`,
            5500,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Kon wereld niet uit gekoppelde map laden.';
        setParseError(msg);
        showToast('error', msg, 8000);
      } finally {
        setFolderRefreshing(false);
      }
    },
    [
      parseFiles,
      setDiscoveredFolderWorlds,
      setFolderPermissionState,
      setFolderRefreshing,
      setLastSyncTimestamps,
      setLinkedFolderName,
      setParseError,
      showToast,
    ],
  );

  const refreshLinkedFolder = useCallback(
    async (opts?: { silentAuto?: boolean }) => {
      if (useAppStore.getState().folderRefreshing) return;
      const isAuto = Boolean(opts?.silentAuto);
      if (!isAuto) setParseError(null);

      try {
        const state = useAppStore.getState();
        const activeId = state.activeWorldId;
        const activeProfile = state.worldProfiles.find((p) => p.id === activeId);
        const preferredSubDir = activeProfile?.linkedSubDirName ?? activeProfile?.worldDirName ?? null;

        const handle = await getSavedFolderHandle(activeId);
        if (!handle) {
          setLinkedFolderName(null);
          setFolderPermissionState('unknown');
          if (!isAuto) {
            const msg = 'Geen gekoppelde world-map gevonden voor deze wereld. Koppel je map opnieuw onder Save & Sync.';
            setParseError(msg);
            showToast('error', msg, 7000);
          }
          return;
        }

        // For background auto-sync, peek Level.sav + *_dps.sav lastModified in <2ms and skip if unchanged
        if (isAuto) {
          const perm = await queryFolderReadPermission(handle);
          if (perm !== 'granted') {
            setFolderPermissionState('prompt');
            return;
          }
          const latestMod = await peekLevelSavLastModified(handle, preferredSubDir);
          const prevMod = useAppStore.getState().lastSaveFileModifiedAt;
          if (!latestMod || (prevMod !== null && latestMod <= prevMod)) {
            return;
          }
        }

        setFolderRefreshing(true);
        const prevMod = useAppStore.getState().lastSaveFileModifiedAt;
        const res = await readSavFilesFromDirectoryHandle(handle, !isAuto, preferredSubDir);
        const folderLabel = res.resolvedWorldName || handle.name;
        setLinkedFolderName(folderLabel);
        setFolderPermissionState('granted');
        if (res.discoveredWorlds.length > 1) {
          await persistSharedParentFolderHandle(handle);
          setDiscoveredFolderWorlds(res.discoveredWorlds);
        }

        const now = Date.now();
        const snap = await parseFiles(res.files, {
          profileId: activeId ?? undefined,
          linkedFolderName: folderLabel,
          linkedSubDirName: res.resolvedWorldName,
          lastSyncedAt: now,
          lastSaveFileModifiedAt: res.levelLastModified ?? null,
        });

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
      setDiscoveredFolderWorlds,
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
    const activeId = useAppStore.getState().activeWorldId;
    await clearSavedFolderHandle(activeId);
    setLinkedFolderName(null);
    setFolderPermissionState('unknown');
    setLastSyncTimestamps(null, null);
    showToast('info', 'Map-koppeling verwijderd voor deze wereld.', 3500);
  }, [setFolderPermissionState, setLastSyncTimestamps, setLinkedFolderName, showToast]);

  return { linkFolder, loadDiscoveredWorld, refreshLinkedFolder, unlinkFolder };
}
