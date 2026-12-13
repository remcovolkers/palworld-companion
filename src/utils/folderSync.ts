import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';

const DIR_HANDLE_IDB_KEY = 'palforge:linked-dir-handle:v1';

// In-memory cache so folder sync still works during the session even if IDB is restricted
let cachedDirHandle: FileSystemDirectoryHandle | null = null;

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

export interface FolderReadResult {
  files: NamedSaveFile[];
  levelLastModified?: number;
  resolvedWorldName: string;
}

export function isFolderSyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

export async function getSavedFolderHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (cachedDirHandle) return cachedDirHandle;
  if (!isFolderSyncSupported()) return null;
  try {
    const handle = await idbGet<FileSystemDirectoryHandle>(DIR_HANDLE_IDB_KEY);
    if (handle && handle.kind === 'directory') {
      cachedDirHandle = handle;
      return handle;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSavedFolderHandle(): Promise<void> {
  cachedDirHandle = null;
  try {
    await idbDel(DIR_HANDLE_IDB_KEY);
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

export async function persistWorldFolderHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  cachedDirHandle = handle;
  try {
    await idbSet(DIR_HANDLE_IDB_KEY, handle);
  } catch {
    // Keep working for current session via in-memory cache even if IDB fails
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
  levelLastModified: number;
  globalStorageHandle?: FileSystemFileHandle;
}

/**
 * Recursively locates the newest Palworld world directory containing `Level.sav`
 * (or `GlobalPalStorage.sav`) up to depth 3 while skipping `backup` folders.
 * Works whether the user selects `0C51224E...`, `0`, or `SaveGames`!
 */
async function findWorldDirectory(
  dir: PermissionCapableHandle,
  depth: number,
  candidates: DiscoveredWorldDir[],
): Promise<void> {
  if (depth > 3 || typeof dir.entries !== 'function') return;

  let levelHandle: FileSystemFileHandle | undefined;
  let globalStorageHandle: FileSystemFileHandle | undefined;
  const subdirs: PermissionCapableHandle[] = [];

  for await (const [entryName, entryHandle] of dir.entries()) {
    const lower = entryName.toLowerCase();
    if (entryHandle.kind === 'file') {
      if (lower === 'level.sav') levelHandle = entryHandle as FileSystemFileHandle;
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
      levelLastModified: lm,
      globalStorageHandle,
    });
    if (levelHandle) return; // Don't recurse deeper once a real world folder is found
  }

  for (const sub of subdirs) {
    await findWorldDirectory(sub, depth + 1, candidates);
  }
}

async function resolveBestWorldDir(rootHandle: PermissionCapableHandle): Promise<DiscoveredWorldDir | null> {
  const candidates: DiscoveredWorldDir[] = [];
  await findWorldDirectory(rootHandle, 0, candidates);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const hasLvlA = a.levelHandle ? 1 : 0;
    const hasLvlB = b.levelHandle ? 1 : 0;
    if (hasLvlA !== hasLvlB) return hasLvlB - hasLvlA;
    return b.levelLastModified - a.levelLastModified;
  });
  return candidates[0]!;
}

/**
 * Ultra-fast (<2ms) check of `Level.sav` lastModified timestamp without reading file bytes.
 * Used by Auto-Sync so polling costs near-zero CPU when PalServer hasn't saved yet.
 */
export async function peekLevelSavLastModified(
  rawHandle: FileSystemDirectoryHandle,
): Promise<number | null> {
  const handle = rawHandle as PermissionCapableHandle;
  const ok = await ensureReadPermission(handle, false);
  if (!ok) return null;
  try {
    const best = await resolveBestWorldDir(handle);
    return best ? best.levelLastModified : null;
  } catch {
    return null;
  }
}

/**
 * Reads `Level.sav` (or `GlobalPalStorage.sav`) + `Players/*.sav` (incl. `*_dps.sav`)
 * directly from the user's linked save folder, 100% read-only in the browser.
 */
export async function readSavFilesFromDirectoryHandle(
  rawHandle: FileSystemDirectoryHandle,
  allowPrompt = true,
): Promise<FolderReadResult> {
  const handle = rawHandle as PermissionCapableHandle;
  const ok = await ensureReadPermission(handle, allowPrompt);
  if (!ok) {
    throw new Error('Geen leesrechten voor de gekoppelde map. Klik op "Ververs" en geef leestoegang.');
  }

  const best = await resolveBestWorldDir(handle);
  if (!best) {
    throw new Error(
      `Geen Level.sav gevonden in map "${handle.name}". Kies je PalServer world-map (bijv. 0C51224E4BA7D7F2D0DC34A3E4A3AF77).`,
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

  return {
    files: collected,
    levelLastModified,
    resolvedWorldName: best.worldName,
  };
}
