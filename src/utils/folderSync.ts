import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';

const LEGACY_DIR_HANDLE_IDB_KEY = 'palforge:linked-dir-handle:v1';
const SHARED_PARENT_HANDLE_IDB_KEY = 'palforge:parent-dir-handle:v2';

function profileDirHandleKey(profileId: string): string {
  return `palforge:dir-handle:v2:${profileId}`;
}

// In-memory caches so folder sync still works during the session even if IDB is restricted
let cachedLegacyDirHandle: FileSystemDirectoryHandle | null = null;
let cachedParentDirHandle: FileSystemDirectoryHandle | null = null;
const cachedProfileDirHandles = new Map<string, FileSystemDirectoryHandle>();

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (opts?: {
    id?: string;
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionCapableHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  entries?: () => AsyncIterableIterator<[string, FileSystemHandle]>;
}

export interface NamedSaveFile {
  name: string;
  file: File;
}

export interface DiscoveredWorldSummary {
  worldDirName: string;
  levelLastModified: number;
  hasLevelSav: boolean;
  hasGlobalStorage: boolean;
}

export interface FolderReadResult {
  files: NamedSaveFile[];
  levelLastModified?: number;
  resolvedWorldName: string;
  discoveredWorlds: DiscoveredWorldSummary[];
}

export function isFolderSyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

export async function getSavedFolderHandle(profileId?: string | null): Promise<FileSystemDirectoryHandle | null> {
  if (!isFolderSyncSupported()) return null;

  if (profileId) {
    const cached = cachedProfileDirHandles.get(profileId);
    if (cached) return cached;
    try {
      const handle = await idbGet<FileSystemDirectoryHandle>(profileDirHandleKey(profileId));
      if (handle && handle.kind === 'directory') {
        cachedProfileDirHandles.set(profileId, handle);
        return handle;
      }
    } catch {
      // Fall through to legacy/parent handle
    }
  }

  if (cachedLegacyDirHandle) return cachedLegacyDirHandle;
  try {
    const handle = await idbGet<FileSystemDirectoryHandle>(LEGACY_DIR_HANDLE_IDB_KEY);
    if (handle && handle.kind === 'directory') {
      cachedLegacyDirHandle = handle;
      return handle;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSharedParentFolderHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (cachedParentDirHandle) return cachedParentDirHandle;
  if (!isFolderSyncSupported()) return null;
  try {
    const handle = await idbGet<FileSystemDirectoryHandle>(SHARED_PARENT_HANDLE_IDB_KEY);
    if (handle && handle.kind === 'directory') {
      cachedParentDirHandle = handle;
      return handle;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistSharedParentFolderHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  cachedParentDirHandle = handle;
  try {
    await idbSet(SHARED_PARENT_HANDLE_IDB_KEY, handle);
  } catch {
    // Keep in-memory cache
  }
}

export async function clearSavedFolderHandle(profileId?: string | null): Promise<void> {
  if (profileId) {
    cachedProfileDirHandles.delete(profileId);
    try {
      await idbDel(profileDirHandleKey(profileId));
    } catch {
      // Ignore IDB errors gracefully
    }
    return;
  }
  cachedLegacyDirHandle = null;
  try {
    await idbDel(LEGACY_DIR_HANDLE_IDB_KEY);
  } catch {
    // Ignore IDB errors gracefully
  }
}

export async function queryFolderReadPermission(
  rawHandle: FileSystemDirectoryHandle,
): Promise<'granted' | 'prompt' | 'denied'> {
  const handle = rawHandle as PermissionCapableHandle;
  try {
    if (typeof handle.queryPermission === 'function') {
      return await handle.queryPermission({ mode: 'read' });
    }
    return 'granted';
  } catch {
    return 'prompt';
  }
}

export async function pickWorldFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!isFolderSyncSupported()) {
    throw new Error(
      '1-klik map-koppeling wordt alleen ondersteund in desktop Chromium-browsers (Chrome, Edge, Brave). Gebruik anders "Hele World-Map kiezen".',
    );
  }
  try {
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker!;
    const handle = await picker({ id: 'palforge-world-dir', mode: 'read' });
    return handle;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new Error(
        'Browser blokkeert map-koppeling op deze plek (bijv. in een ingebouwde preview of beveiligde systeemmap zoals AppData). Open de app in een normaal Chrome/Edge-tabblad en kies je PalServer-map.',
      );
    }
    throw err;
  }
}

export async function persistWorldFolderHandle(
  handle: FileSystemDirectoryHandle,
  profileId?: string | null,
): Promise<void> {
  if (profileId) {
    cachedProfileDirHandles.set(profileId, handle);
    try {
      await idbSet(profileDirHandleKey(profileId), handle);
    } catch {
      // Keep working for current session via in-memory cache even if IDB fails
    }
  }
  cachedLegacyDirHandle = handle;
  try {
    await idbSet(LEGACY_DIR_HANDLE_IDB_KEY, handle);
  } catch {
    // Ignore IDB errors
  }
}

async function ensureReadPermission(
  handle: PermissionCapableHandle,
  allowPrompt: boolean,
): Promise<boolean> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission({ mode: 'read' });
      if (current === 'granted') return true;
      if (!allowPrompt) return false;
    }
    if (allowPrompt && typeof handle.requestPermission === 'function') {
      const next = await handle.requestPermission({ mode: 'read' });
      return next === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

interface DiscoveredWorldDir {
  dirHandle: PermissionCapableHandle;
  worldName: string;
  levelHandle?: FileSystemFileHandle;
  levelMetaHandle?: FileSystemFileHandle;
  levelLastModified: number;
  globalStorageHandle?: FileSystemFileHandle;
}

/**
 * Recursively locates ALL Palworld world directories containing `Level.sav`
 * (or `GlobalPalStorage.sav`) up to depth 3 while skipping `backup` folders.
 * Works whether the user selects `<WorldID>`, `0`, `<SteamID>`, or `SaveGames`!
 */
async function findWorldDirectories(
  dir: PermissionCapableHandle,
  depth: number,
  candidates: DiscoveredWorldDir[],
): Promise<void> {
  if (depth > 3 || typeof dir.entries !== 'function') return;

  let levelHandle: FileSystemFileHandle | undefined;
  let levelMetaHandle: FileSystemFileHandle | undefined;
  let globalStorageHandle: FileSystemFileHandle | undefined;
  const subdirs: PermissionCapableHandle[] = [];

  for await (const [entryName, entryHandle] of dir.entries()) {
    const lower = entryName.toLowerCase();
    if (entryHandle.kind === 'file') {
      if (lower === 'level.sav') levelHandle = entryHandle as FileSystemFileHandle;
      else if (lower === 'levelmeta.sav') levelMetaHandle = entryHandle as FileSystemFileHandle;
      else if (lower === 'globalpalstorage.sav') globalStorageHandle = entryHandle as FileSystemFileHandle;
    } else if (entryHandle.kind === 'directory') {
      if (lower === 'backup' || lower === 'backups' || lower === 'players' || lower === 'logs') {
        continue;
      }
      subdirs.push(entryHandle as PermissionCapableHandle);
    }
  }

  if (levelHandle || globalStorageHandle) {
    let lm = 0;
    try {
      const f = await (levelHandle ?? globalStorageHandle)!.getFile();
      lm = f.lastModified || 0;
    } catch {
      lm = 0;
    }
    candidates.push({
      dirHandle: dir,
      worldName: dir.name,
      levelHandle,
      levelMetaHandle,
      levelLastModified: lm,
      globalStorageHandle,
    });
    if (levelHandle) return; // Don't recurse deeper once a real world folder is found
  }

  for (const sub of subdirs) {
    await findWorldDirectories(sub, depth + 1, candidates);
  }
}

async function resolveAllWorldDirs(rootHandle: PermissionCapableHandle): Promise<DiscoveredWorldDir[]> {
  const candidates: DiscoveredWorldDir[] = [];
  await findWorldDirectories(rootHandle, 0, candidates);
  candidates.sort((a, b) => {
    const hasLvlA = a.levelHandle ? 1 : 0;
    const hasLvlB = b.levelHandle ? 1 : 0;
    if (hasLvlA !== hasLvlB) return hasLvlB - hasLvlA;
    return b.levelLastModified - a.levelLastModified;
  });
  return candidates;
}

function pickWorldDir(
  allDirs: DiscoveredWorldDir[],
  preferredWorldName?: string | null,
): DiscoveredWorldDir | null {
  if (allDirs.length === 0) return null;
  if (preferredWorldName) {
    const exact = allDirs.find(
      (d) => d.worldName.toLowerCase() === preferredWorldName.toLowerCase(),
    );
    if (exact) return exact;
  }
  return allDirs[0]!;
}

/**
 * Discovers all world directories inside a linked folder without reading save bytes.
 */
export async function discoverWorldsInFolderHandle(
  rawHandle: FileSystemDirectoryHandle,
): Promise<DiscoveredWorldSummary[]> {
  const handle = rawHandle as PermissionCapableHandle;
  const ok = await ensureReadPermission(handle, false);
  if (!ok) return [];
  try {
    const all = await resolveAllWorldDirs(handle);
    return all
      .filter((d) => Boolean(d.levelHandle))
      .map((d) => ({
        worldDirName: d.worldName,
        levelLastModified: d.levelLastModified,
        hasLevelSav: Boolean(d.levelHandle),
        hasGlobalStorage: Boolean(d.globalStorageHandle),
      }));
  } catch {
    return [];
  }
}

/**
 * Ultra-fast (<2ms) check of `Level.sav` + sibling `Players/*_dps.sav` lastModified timestamp
 * without reading file bytes. Ensures Auto-Sync reacts when guildies move Pals in/out of
 * Dimensional Pal Storage (`_dps.sav`) as well as regular `Level.sav` updates.
 */
export async function peekLevelSavLastModified(
  rawHandle: FileSystemDirectoryHandle,
  preferredWorldName?: string | null,
): Promise<number | null> {
  const handle = rawHandle as PermissionCapableHandle;
  const ok = await ensureReadPermission(handle, false);
  if (!ok) return null;
  try {
    const all = await resolveAllWorldDirs(handle);
    const best = pickWorldDir(all, preferredWorldName);
    if (!best) return null;
    let latest = best.levelLastModified || 0;
    if (typeof best.dirHandle.entries === 'function') {
      for await (const [entryName, entryHandle] of best.dirHandle.entries()) {
        if (entryHandle.kind === 'directory' && entryName.toLowerCase() === 'players') {
          const playersDir = entryHandle as PermissionCapableHandle;
          if (typeof playersDir.entries === 'function') {
            for await (const [pName, pHandle] of playersDir.entries()) {
              if (pHandle.kind === 'file' && pName.toLowerCase().endsWith('_dps.sav')) {
                try {
                  const pf = await (pHandle as FileSystemFileHandle).getFile();
                  if (pf.lastModified > latest) latest = pf.lastModified;
                } catch {
                  // Ignore inaccessible sidecar file
                }
              }
            }
          }
          break;
        }
      }
    }
    return latest || null;
  } catch {
    return null;
  }
}

/**
 * Reads `Level.sav` (or `GlobalPalStorage.sav`) + `LevelMeta.sav` + `Players/*.sav` (incl. `*_dps.sav`)
 * directly from the user's linked save folder, 100% read-only in the browser.
 * Also reports all discovered sibling worlds when a parent `SaveGames` folder is linked!
 */
export async function readSavFilesFromDirectoryHandle(
  rawHandle: FileSystemDirectoryHandle,
  allowPrompt = true,
  preferredWorldName?: string | null,
): Promise<FolderReadResult> {
  const handle = rawHandle as PermissionCapableHandle;
  const ok = await ensureReadPermission(handle, allowPrompt);
  if (!ok) {
    throw new Error('Geen leesrechten voor de gekoppelde map. Klik op "Ververs" en geef leestoegang.');
  }

  const allDirs = await resolveAllWorldDirs(handle);
  const best = pickWorldDir(allDirs, preferredWorldName);
  if (!best) {
    throw new Error(
      `Geen Level.sav gevonden in map "${handle.name}". Kies je PalServer world-map (bijv. 0C51224E4BA7D7F2D0DC34A3E4A3AF77) of je bovenliggende SaveGames-map.`,
    );
  }

  const collected: NamedSaveFile[] = [];
  let levelLastModified = best.levelLastModified || undefined;

  if (best.levelHandle) {
    const file = await best.levelHandle.getFile();
    levelLastModified = file.lastModified || levelLastModified;
    collected.push({ name: `${best.worldName}/Level.sav`, file });
  } else if (best.globalStorageHandle) {
    const file = await best.globalStorageHandle.getFile();
    levelLastModified = file.lastModified || levelLastModified;
    collected.push({ name: 'GlobalPalStorage.sav', file });
  }

  if (best.levelMetaHandle) {
    try {
      const metaFile = await best.levelMetaHandle.getFile();
      collected.push({ name: `${best.worldName}/LevelMeta.sav`, file: metaFile });
    } catch {
      // Optional metadata file
    }
  }

  // Read sibling Players/*.sav (incl. *_dps.sav)
  if (typeof best.dirHandle.entries === 'function') {
    for await (const [entryName, entryHandle] of best.dirHandle.entries()) {
      if (entryHandle.kind === 'directory' && entryName.toLowerCase() === 'players') {
        const playersDir = entryHandle as PermissionCapableHandle;
        if (typeof playersDir.entries === 'function') {
          for await (const [pName, pHandle] of playersDir.entries()) {
            if (pHandle.kind === 'file' && pName.toLowerCase().endsWith('.sav')) {
              const pFile = await (pHandle as FileSystemFileHandle).getFile();
              collected.push({ name: `${best.worldName}/Players/${pName}`, file: pFile });
            }
          }
        }
      }
    }
  }

  const discoveredWorlds: DiscoveredWorldSummary[] = allDirs
    .filter((d) => Boolean(d.levelHandle))
    .map((d) => ({
      worldDirName: d.worldName,
      levelLastModified: d.levelLastModified,
      hasLevelSav: Boolean(d.levelHandle),
      hasGlobalStorage: Boolean(d.globalStorageHandle),
    }));

  return {
    files: collected,
    levelLastModified,
    resolvedWorldName: best.worldName,
    discoveredWorlds,
  };
}
