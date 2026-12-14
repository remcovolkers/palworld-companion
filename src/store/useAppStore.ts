import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';
import {
  createBaseFromTemplate,
  createScaledBaseForSaveCamp,
  mergeBaseModuleRoles,
  type BaseModuleKey,
} from '../data/baseTemplates';
import { createDemoSaveSnapshot } from '../data/demoSave';
import { sanitizeComfortableZoneIds } from '../data/catchZones';
import { canonicalPassiveId, WORK_TYPE_LABELS } from '../data/registry';
import {
  isPlaceholderBaseName,
  sanitizeBaseCampName,
  sanitizeSaveSnapshot,
} from '../parser/snapshotBuilder';
import {
  buildFeedbackContextSnapshot,
  mapAppStateToFeedbackPage,
} from '../engines/feedbackPrompts';
import type { GuideSectionId } from '../data/userGuide';
import type {
  ActiveBreedingPen,
  BaseConfig,
  BaseRoleSlotConfig,
  BaseTemplateKey,
  FeedbackCategory,
  FeedbackContextSnapshot,
  FeedbackItem,
  FeedbackPage,
  FeedbackStatus,
  FreeWorkerReason,
  ParserProgressEvent,
  SaveSnapshot,
  SurgeryConfig,
  UpgradeGoalPreference,
  WorldProfileConfig,
  WorldProfileMeta,
} from '../types/palworld';
import { clearSavedFolderHandle, type DiscoveredWorldSummary } from '../utils/folderSync';
import {
  normalizeNicknamePrefix,
  sanitizeExcludedNicknamePrefixes,
} from '../utils/palFilters';

export type ActiveTab = 'bases' | 'upgrade_lab' | 'eggs' | 'palbox' | 'save_sync' | 'feedback';
export type BaseSubTab = 'bases' | 'ranch' | 'mounts';
export type BreedingSubTab = 'easy_upgrade' | 'explorer' | 'active_pens';
export type ThemeMode = 'dark' | 'light';

const SNAPSHOT_IDB_KEY = 'palforge:save-snapshot:v1';
const FEEDBACK_IDB_KEY = 'palforge:feedback-items:v1';

function snapshotProfileIdbKey(profileId: string): string {
  return `palforge:save-snapshot:v2:${profileId}`;
}

// In-memory snapshot cache per profileId so switching worlds is instant and works even without IndexedDB
const snapshotMemoryCache = new Map<string, SaveSnapshot>();

async function saveProfileSnapshot(profileId: string, snapshot: SaveSnapshot): Promise<void> {
  snapshotMemoryCache.set(profileId, snapshot);
  if (typeof indexedDB === 'undefined') return;
  try {
    await idbSet(snapshotProfileIdbKey(profileId), snapshot);
    await idbSet(SNAPSHOT_IDB_KEY, snapshot);
  } catch {
    // Ignore IDB quota/private-mode errors gracefully
  }
}

async function loadProfileSnapshot(profileId: string): Promise<SaveSnapshot | null> {
  const mem = snapshotMemoryCache.get(profileId);
  if (mem) return mem;
  if (typeof indexedDB === 'undefined') return null;
  try {
    const saved = await idbGet<SaveSnapshot>(snapshotProfileIdbKey(profileId));
    if (saved && Array.isArray(saved.pals)) {
      const clean = sanitizeSaveSnapshot(saved);
      snapshotMemoryCache.set(profileId, clean);
      return clean;
    }
  } catch {
    // Ignore IDB errors
  }
  return null;
}

async function deleteProfileSnapshot(profileId: string): Promise<void> {
  snapshotMemoryCache.delete(profileId);
  if (typeof indexedDB === 'undefined') return;
  try {
    await idbDel(snapshotProfileIdbKey(profileId));
  } catch {
    // Ignore IDB errors
  }
}

function makeWorldProfileId(snapshot: SaveSnapshot): string {
  if (snapshot.sourceType === 'demo') return 'world-demo';
  const rand = Math.random().toString(36).slice(2, 7);
  const slug = (snapshot.worldDirName ?? snapshot.fileName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `world-${slug || 'save'}-${Date.now().toString(36)}-${rand}`;
}

function deriveDefaultWorldName(
  snapshot: SaveSnapshot,
  existingProfiles: WorldProfileMeta[],
  overrideName?: string,
): string {
  if (overrideName?.trim()) return overrideName.trim();
  if (snapshot.sourceType === 'demo') return 'Endgame Demo';
  if (snapshot.worldName?.trim()) return snapshot.worldName.trim();
  const guildName = snapshot.guilds[0]?.guildName?.trim();
  if (guildName && !/^unnamed/i.test(guildName)) return guildName;
  const playerName = snapshot.players[0]?.playerName?.trim();
  if (playerName && !/^player\b/i.test(playerName)) {
    const candidate = `${playerName}'s Wereld`;
    if (!existingProfiles.some((p) => p.name.toLowerCase() === candidate.toLowerCase())) {
      return candidate;
    }
  }
  if (snapshot.worldDirName) {
    return `Wereld ${snapshot.worldDirName.slice(0, 8)}`;
  }
  const cleanFile = snapshot.fileName.replace(/\.(sav|zip|json|palcomp\.json)$/i, '').trim();
  if (cleanFile && !/^level$/i.test(cleanFile)) return cleanFile;
  return `Wereld ${existingProfiles.filter((p) => !p.isDemo).length + 1}`;
}

function defaultWorldConfig(snapshot: SaveSnapshot): WorldProfileConfig {
  const bases =
    snapshot.bases.length > 0
      ? buildDefaultBasesForSnapshot(snapshot)
      : [
          createBaseFromTemplate('main_production', 1, 'base-init-1'),
          createBaseFromTemplate('mining', 2, 'base-init-2'),
          createBaseFromTemplate('farm_breed_ranch', 3, 'base-init-3'),
        ];
  return {
    bases,
    selectedBaseId: bases[0]?.id ?? null,
    activePens: [],
    selectedActivePenId: null,
    comfortableZoneIds: [],
    selectedPlayerUid: snapshot.players[0]?.playerUid ?? null,
    includeGuildPals: true,
    excludePartyPals: true,
    excludedNicknamePrefixes: [],
    excludePrefixesFromBreeding: false,
    protectedPalIds: [],
    nightMode247: true,
    surgery: {
      enabled: true,
      unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'],
    },
    upgradeGoalProfile: 'auto',
    pinnedUpgradeIds: [],
    appliedSwapIds: [],
    checkedSwapIds: [],
    autoSyncEnabled: true,
  };
}

function extractCurrentWorldConfig(state: AppState): WorldProfileConfig {
  return {
    bases: state.bases,
    selectedBaseId: state.selectedBaseId,
    activePens: state.activePens,
    selectedActivePenId: state.selectedActivePenId,
    comfortableZoneIds: state.comfortableZoneIds,
    selectedPlayerUid: state.selectedPlayerUid,
    includeGuildPals: state.includeGuildPals,
    excludePartyPals: state.excludePartyPals,
    excludedNicknamePrefixes: state.excludedNicknamePrefixes,
    excludePrefixesFromBreeding: state.excludePrefixesFromBreeding,
    protectedPalIds: state.protectedPalIds,
    nightMode247: state.nightMode247,
    surgery: state.surgery,
    upgradeGoalProfile: state.upgradeGoalProfile,
    pinnedUpgradeIds: state.pinnedUpgradeIds,
    appliedSwapIds: state.appliedSwapIds,
    checkedSwapIds: state.checkedSwapIds,
    autoSyncEnabled: state.autoSyncEnabled,
  };
}

function buildProfileMeta(
  id: string,
  name: string,
  snapshot: SaveSnapshot,
  existing?: WorldProfileMeta,
  overrides?: {
    customName?: boolean;
    linkedFolderName?: string | null;
    linkedSubDirName?: string | null;
    lastSyncedAt?: number | null;
    lastSaveFileModifiedAt?: number | null;
  },
): WorldProfileMeta {
  return {
    id,
    name,
    customName: overrides?.customName ?? existing?.customName,
    worldDirName: snapshot.worldDirName ?? existing?.worldDirName,
    sourceType: snapshot.sourceType,
    fileName: snapshot.fileName,
    palCount: snapshot.pals.length,
    baseCount: snapshot.bases.length,
    eggCount: snapshot.eggOverview?.bredTotal ?? 0,
    importedAt: snapshot.importedAt,
    lastSyncedAt:
      overrides?.lastSyncedAt !== undefined
        ? overrides.lastSyncedAt
        : (existing?.lastSyncedAt ?? null),
    lastSaveFileModifiedAt:
      overrides?.lastSaveFileModifiedAt !== undefined
        ? overrides.lastSaveFileModifiedAt
        : (existing?.lastSaveFileModifiedAt ?? null),
    linkedFolderName:
      overrides?.linkedFolderName !== undefined
        ? overrides.linkedFolderName
        : (existing?.linkedFolderName ?? null),
    linkedSubDirName:
      overrides?.linkedSubDirName !== undefined
        ? overrides.linkedSubDirName
        : (existing?.linkedSubDirName ?? null),
    isDemo: snapshot.sourceType === 'demo',
  };
}

function persistFeedbackItems(items: FeedbackItem[]): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    void idbSet(FEEDBACK_IDB_KEY, items).catch(() => undefined);
  } catch {
    // Ignore persistence errors in restricted environments
  }
}

export interface AppState {
  // --- Multi-World Profiles Slice ---
  worldProfiles: WorldProfileMeta[];
  activeWorldId: string | null;
  worldConfigsById: Record<string, WorldProfileConfig>;
  discoveredFolderWorlds: DiscoveredWorldSummary[];

  // --- Save Slice ---
  snapshot: SaveSnapshot | null;
  snapshotHydrated: boolean;
  parseProgress: ParserProgressEvent | null;
  parseError: string | null;
  selectedPlayerUid: string | null;
  includeGuildPals: boolean;

  // --- Bases & Rules Slice (persisted in localStorage) ---
  bases: BaseConfig[];
  selectedBaseId: string | null;
  nightMode247: boolean;
  excludePartyPals: boolean;
  excludedNicknamePrefixes: string[];
  excludePrefixesFromBreeding: boolean;
  protectedPalIds: string[];
  surgery: SurgeryConfig;
  checkedSwapIds: string[];
  appliedSwapIds: string[];
  pinnedUpgradeIds: string[];
  comfortableZoneIds: string[];
  activePens: ActiveBreedingPen[];

  // --- UI Slice ---
  activeTab: ActiveTab;
  baseSubTab: BaseSubTab;
  breedingSubTab: BreedingSubTab;
  explorerTargetSpeciesId: string | null;
  selectedActivePenId: string | null;
  linkedFolderName: string | null;
  folderRefreshing: boolean;
  autoSyncEnabled: boolean;
  folderPermissionState: 'unknown' | 'granted' | 'prompt';
  lastSyncedAt: number | null;
  lastSaveFileModifiedAt: number | null;
  syncToast: { kind: 'success' | 'info' | 'error'; message: string } | null;
  // --- Feedback Hub Slice (persisted in IndexedDB) ---
  feedbackItems: FeedbackItem[];
  feedbackComposerOpen: boolean;
  feedbackEditingItemId: string | null;
  feedbackDefaultPage: FeedbackPage;
  feedbackContextDraft: FeedbackContextSnapshot | null;
  theme: ThemeMode;
  selectedUpgradePalId: string | null;
  upgradeModeTab: 'same_species' | 'better_species';
  upgradeGoalProfile: UpgradeGoalPreference;
  mobileQueueOpen: boolean;
  guideModalOpen: boolean;
  guideModalSection: GuideSectionId;
  highlightedSwapId: string | null;

  // --- Actions ---
  hydrateSnapshotFromIdb: () => Promise<void>;
  loadDemoSave: () => Promise<void>;
  applyParsedSnapshot: (
    snapshot: SaveSnapshot,
    autoSyncBases?: boolean,
    opts?: {
      forceNewProfile?: boolean;
      profileId?: string;
      profileName?: string;
      linkedFolderName?: string | null;
      linkedSubDirName?: string | null;
      lastSyncedAt?: number | null;
      lastSaveFileModifiedAt?: number | null;
    },
  ) => Promise<string>;
  switchWorldProfile: (profileId: string) => Promise<boolean>;
  renameWorldProfile: (profileId: string, newName: string) => void;
  deleteWorldProfile: (profileId: string) => Promise<void>;
  setDiscoveredFolderWorlds: (worlds: DiscoveredWorldSummary[]) => void;
  clearSnapshot: () => Promise<void>;
  setParseProgress: (ev: ParserProgressEvent | null) => void;
  setParseError: (err: string | null) => void;
  setSelectedPlayerUid: (uid: string | null) => void;
  setIncludeGuildPals: (val: boolean) => void;

  // Base management
  setSelectedBaseId: (id: string) => void;
  addBaseFromTemplate: (template: BaseTemplateKey) => string;
  removeBase: (id: string) => void;
  renameBase: (id: string, name: string) => void;
  updateBaseMaxSlots: (id: string, maxSlots: number) => void;
  updateBaseBreedingPens: (id: string, pens: number) => void;
  updateBaseDefaultWorkTraits: (id: string, traits: string[] | undefined) => void;
  applyBaseModule: (id: string, moduleKey: BaseModuleKey) => void;
  applyTemplateToBase: (id: string, template: BaseTemplateKey) => void;
  convertAllBasesToFreeManage: () => void;
  clearBaseRoles: (id: string) => void;
  toggleFreeWorkerRequirement: (
    baseId: string,
    palInstanceId: string,
    reason: FreeWorkerReason,
  ) => void;
  clearFreeWorkerRequirements: (baseId: string, palInstanceId: string) => void;
  moveBasePriority: (id: string, direction: 'up' | 'down') => void;
  updateRoleCount: (baseId: string, roleConfigId: string, count: number) => void;
  updateRoleCustomTraits: (baseId: string, roleConfigId: string, traits: string[] | undefined) => void;
  addRoleToBase: (
    baseId: string,
    role: BaseRoleSlotConfig['role'],
    label: string,
    opts?: { count?: number; requiredSpeciesIds?: string[] },
  ) => void;
  removeRoleFromBase: (baseId: string, roleConfigId: string) => void;
  togglePinPal: (baseId: string, roleConfigId: string, slotIndex: number, palInstanceId: string) => void;

  // Global rules & checklist
  setNightMode247: (val: boolean) => void;
  setExcludePartyPals: (val: boolean) => void;
  addExcludedNicknamePrefix: (prefix: string) => void;
  removeExcludedNicknamePrefix: (prefix: string) => void;
  setExcludePrefixesFromBreeding: (val: boolean) => void;
  toggleProtectedPal: (instanceId: string) => void;
  setSurgeryEnabled: (val: boolean) => void;
  toggleVendorImplant: (passiveId: string) => void;
  toggleSwapChecked: (swapId: string) => void;
  applySelectedSwaps: (swapIds: string[]) => void;
  resetAppliedSwaps: () => void;
  togglePinnedUpgrade: (upgradeId: string) => void;
  toggleComfortableZone: (zoneId: string) => void;
  setComfortableZoneIds: (zoneIds: string[]) => void;

  // UI navigation & Active Pens
  setActiveTab: (tab: ActiveTab) => void;
  setBaseSubTab: (sub: BaseSubTab) => void;
  setBreedingSubTab: (sub: BreedingSubTab) => void;
  openBreedingExplorer: (speciesId?: string | null) => void;
  openActivePen: (penId?: string | null) => void;
  addActivePen: (pen: ActiveBreedingPen) => void;
  updateActivePen: (penId: string, patch: Partial<ActiveBreedingPen>) => void;
  removeActivePen: (penId: string) => void;
  setLinkedFolderName: (name: string | null) => void;
  setFolderRefreshing: (val: boolean) => void;
  setAutoSyncEnabled: (val: boolean) => void;
  setFolderPermissionState: (st: 'unknown' | 'granted' | 'prompt') => void;
  setLastSyncTimestamps: (syncedAt: number | null, fileModifiedAt?: number | null) => void;
  setSyncToast: (toast: { kind: 'success' | 'info' | 'error'; message: string } | null) => void;
  // Feedback Hub Actions
  openFeedbackComposer: (overridePage?: FeedbackPage) => void;
  openFeedbackEditor: (itemId: string) => void;
  closeFeedbackComposer: () => void;
  addFeedbackItem: (input: {
    page: FeedbackPage;
    category: FeedbackCategory;
    title: string;
    description: string;
    includeContext: boolean;
    screenshotDataUrl?: string;
    screenshotName?: string;
    screenshotSizeKb?: number;
  }) => FeedbackItem;
  updateFeedbackItem: (
    itemId: string,
    patch: Partial<
      Pick<
        FeedbackItem,
        | 'page'
        | 'category'
        | 'title'
        | 'description'
        | 'status'
        | 'screenshotDataUrl'
        | 'screenshotName'
        | 'screenshotSizeKb'
      >
    >,
  ) => void;
  setFeedbackStatus: (itemId: string, status: FeedbackStatus) => void;
  cycleFeedbackStatus: (itemId: string) => void;
  markFeedbackItemsInProgress: (itemIds: string[]) => void;
  deleteFeedbackItem: (itemId: string) => void;
  clearDoneFeedbackItems: () => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  openUpgradeForPal: (
    palInstanceId: string | null,
    preferredMode?: 'same_species' | 'better_species',
  ) => void;
  setUpgradeModeTab: (mode: 'same_species' | 'better_species') => void;
  setUpgradeGoalProfile: (profile: UpgradeGoalPreference) => void;
  setMobileQueueOpen: (open: boolean) => void;
  openUserGuide: (section?: GuideSectionId) => void;
  closeUserGuide: () => void;
  setHighlightedSwapId: (swapId: string | null) => void;

  // Portable .palcomp.json export/import
  exportPortableJson: () => string;
  importPortableJson: (rawJson: string) => Promise<void>;
}

function applyThemeAtomically(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  // Force synchronous reflow so all CSS custom properties & surface backgrounds repaint immediately
  void root.offsetHeight;
  requestAnimationFrame(() => {
    root.classList.remove('theme-switching');
  });
}

function buildDefaultBasesForSnapshot(snapshot: SaveSnapshot): BaseConfig[] {
  const demoTemplates: BaseTemplateKey[] = ['main_production', 'mining', 'farm_breed_ranch'];
  if (snapshot.bases.length === 0) {
    if (snapshot.sourceType === 'demo') {
      return demoTemplates.map((t, i) => createBaseFromTemplate(t, i + 1, `base-default-${i + 1}`));
    }
    return [createBaseFromTemplate('custom', 1, 'base-default-1')];
  }

  const ownedSpeciesIds = new Set(snapshot.pals.map((p) => p.speciesId.toLowerCase()));

  // Real user saves default to Zelf instellen (Vrij beheer / custom, roles: []) so players
  // decide per Pal why it is deployed instead of receiving forced base-template quotas.
  // The built-in Endgame Demo keeps its 3 showcase templates so visitors immediately see swaps & queues.
  if (snapshot.sourceType !== 'demo') {
    return snapshot.bases.map((sb, idx) =>
      createScaledBaseForSaveCamp(sb, idx + 1, 'custom', ownedSpeciesIds),
    );
  }

  return snapshot.bases.map((sb, idx) => {
    const lower = sb.name.toLowerCase();
    let tpl: BaseTemplateKey = demoTemplates[idx % demoTemplates.length] ?? 'custom';
    if (/mine|mining|ore|coal|quartz|oil/.test(lower)) tpl = 'mining';
    else if (/farm|breed|ranch|cake|cook/.test(lower)) tpl = 'farm_breed_ranch';
    else if (/main|prod|craft|hub|factory/.test(lower)) tpl = 'main_production';

    return createScaledBaseForSaveCamp(sb, idx + 1, tpl, ownedSpeciesIds);
  });
}

/**
 * Sanitizes persisted BaseConfigs (e.g. legacy localStorage entries from before the v1.0.5 update):
 * - Replaces any Japanese/dev placeholder names (`新規生成拠点テンプレート名1(仮)`) with clean unique names
 *   (or the linked sanitized save base name), while preserving custom user-renamed bases verbatim.
 * - Syncs `mapCoords` from the linked save base.
 * - If a legacy placeholder-named base still had the old hardcoded 15-slot template while the save's
 *   `baseCampLevel` is lower (e.g. Lv 10) and no custom traits/pins were set, upgrades it cleanly to the
 *   capacity-scaled config so existing users automatically receive accurate slot budgets.
 */
const DEFAULT_AURA_SUPPORT_SPECIES = ['MushroomDragon_Dark', 'MushroomDragon'];

const VALID_FREE_WORKER_REASONS = new Set<string>([
  ...Object.keys(WORK_TYPE_LABELS),
  'aura_support',
  'breeding_pen',
]);

function sanitizeFreeWorkerRequirements(
  raw: unknown,
): Record<string, FreeWorkerReason[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, FreeWorkerReason[]> = {};
  let count = 0;
  for (const [palId, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!palId || !Array.isArray(list)) continue;
    const cleaned: FreeWorkerReason[] = [];
    const seen = new Set<string>();
    for (const wt of list) {
      if (typeof wt === 'string' && VALID_FREE_WORKER_REASONS.has(wt) && !seen.has(wt)) {
        seen.add(wt);
        cleaned.push(wt as FreeWorkerReason);
      }
    }
    if (cleaned.length > 0) {
      out[palId] = cleaned;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

function recordOfArraysEqual(
  a: Record<string, string[]> | undefined,
  b: Record<string, string[]> | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => arrayShallowEqual(a[k], b[k]));
}

function sanitizeTraitList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const cid = canonicalPassiveId(item.trim());
    if (!seen.has(cid)) {
      seen.add(cid);
      cleaned.push(cid);
      if (cleaned.length >= 4) break;
    }
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sameSpeciesLock(a: string[] | undefined, b: string[] | undefined): boolean {
  const normA = Array.from(new Set((a ?? []).map((s) => s.toLowerCase()))).sort();
  const normB = Array.from(new Set((b ?? []).map((s) => s.toLowerCase()))).sort();
  if (normA.length !== normB.length) return false;
  return normA.every((val, i) => val === normB[i]);
}

function arrayShallowEqual(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

export function sanitizePersistedBases(
  bases: BaseConfig[],
  snapshot?: SaveSnapshot | null,
): BaseConfig[] {
  const saveBaseById = new Map((snapshot?.bases ?? []).map((sb) => [sb.baseId, sb]));
  const ownedSpeciesIds = snapshot
    ? new Set(snapshot.pals.map((p) => p.speciesId.toLowerCase()))
    : undefined;
  const usedNames = new Set<string>();

  // Reserve all valid custom (non-placeholder) base names first to avoid collisions
  for (const b of bases) {
    if (!isPlaceholderBaseName(b.name)) {
      usedNames.add(b.name.trim().toLowerCase());
    }
  }

  return bases.map((b, idx) => {
    const linked = b.linkedSaveBaseId ? saveBaseById.get(b.linkedSaveBaseId) : undefined;
    const hadPlaceholderName = isPlaceholderBaseName(b.name);
    let nextName = b.name;

    if (hadPlaceholderName) {
      if (linked && !isPlaceholderBaseName(linked.name) && !usedNames.has(linked.name.toLowerCase())) {
        nextName = linked.name;
      } else {
        nextName = sanitizeBaseCampName(b.name, idx, usedNames);
      }
      usedNames.add(nextName.toLowerCase());
    }

    const nextMapCoords = b.mapCoords ?? linked?.mapCoords;
    const sanitizedDefaultWorkTraits = sanitizeTraitList(b.defaultWorkTraits);
    const sanitizedFreeReqs = sanitizeFreeWorkerRequirements(b.freeWorkerRequirements);
    let rolesChanged = false;
    const sanitizedRoles = b.roles.map((r) => {
      const cleanedCustom = sanitizeTraitList(r.customTraits);
      if (!arrayShallowEqual(cleanedCustom, r.customTraits)) {
        rolesChanged = true;
        return { ...r, customTraits: cleanedCustom };
      }
      return r;
    });

    // Auto-upgrade untouched legacy pre-v2 placeholder bases that still carried hardcoded 15 slots
    const hasAnyUserPinsOrCustomTraits =
      Boolean(sanitizedDefaultWorkTraits) ||
      Boolean(sanitizedFreeReqs) ||
      sanitizedRoles.some(
        (r) => Object.keys(r.pinnedPalIds).length > 0 || Boolean(r.customTraits),
      );
    if (
      (hadPlaceholderName || b.needsCapacitySync) &&
      linked &&
      linked.baseCampLevel &&
      linked.baseCampLevel < b.maxSlots &&
      b.maxSlots === 15 &&
      !hasAnyUserPinsOrCustomTraits
    ) {
      const upgraded = createScaledBaseForSaveCamp(linked, b.priority, b.template, ownedSpeciesIds);
      return {
        ...upgraded,
        id: b.id,
        name: nextName,
        mapCoords: nextMapCoords,
        needsCapacitySync: undefined,
      };
    }

    const traitsChanged = !arrayShallowEqual(sanitizedDefaultWorkTraits, b.defaultWorkTraits);
    const freeReqsChanged = !recordOfArraysEqual(sanitizedFreeReqs, b.freeWorkerRequirements);
    if (
      nextName !== b.name ||
      nextMapCoords !== b.mapCoords ||
      (linked && b.needsCapacitySync) ||
      traitsChanged ||
      rolesChanged ||
      freeReqsChanged
    ) {
      return {
        ...b,
        name: nextName,
        mapCoords: nextMapCoords,
        defaultWorkTraits: sanitizedDefaultWorkTraits,
        freeWorkerRequirements: sanitizedFreeReqs,
        roles: rolesChanged ? sanitizedRoles : b.roles,
        needsCapacitySync: linked ? undefined : b.needsCapacitySync,
      };
    }

    return b;
  });
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      worldProfiles: [],
      activeWorldId: null,
      worldConfigsById: {},
      discoveredFolderWorlds: [],

      snapshot: null,
      snapshotHydrated: false,
      parseProgress: null,
      parseError: null,
      selectedPlayerUid: null,
      includeGuildPals: true,

      bases: [
        createBaseFromTemplate('main_production', 1, 'base-init-1'),
        createBaseFromTemplate('mining', 2, 'base-init-2'),
        createBaseFromTemplate('farm_breed_ranch', 3, 'base-init-3'),
      ],
      selectedBaseId: 'base-init-2',
      nightMode247: true,
      excludePartyPals: true,
      excludedNicknamePrefixes: [],
      excludePrefixesFromBreeding: false,
      protectedPalIds: [],
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'], // Artisan + Runner unlocked by default in endgame
      },
      checkedSwapIds: [],
      appliedSwapIds: [],
      pinnedUpgradeIds: [],
      comfortableZoneIds: [],
      activePens: [],

      activeTab: 'bases',
      baseSubTab: 'bases',
      breedingSubTab: 'easy_upgrade',
      explorerTargetSpeciesId: null,
      selectedActivePenId: null,
      linkedFolderName: null,
      folderRefreshing: false,
      autoSyncEnabled: true,
      folderPermissionState: 'unknown',
      lastSyncedAt: null,
      lastSaveFileModifiedAt: null,
      syncToast: null,
      feedbackItems: [],
      feedbackComposerOpen: false,
      feedbackEditingItemId: null,
      feedbackDefaultPage: 'Algemeen / Hele app',
      feedbackContextDraft: null,
      theme: 'dark',
      selectedUpgradePalId: null,
      upgradeModeTab: 'same_species',
      upgradeGoalProfile: 'auto',
      mobileQueueOpen: false,
      guideModalOpen: false,
      guideModalSection: 'quickstart',
      highlightedSwapId: null,

      hydrateSnapshotFromIdb: async () => {
        let savedFeedback: FeedbackItem[] = [];
        try {
          const fb = await idbGet<FeedbackItem[]>(FEEDBACK_IDB_KEY);
          if (Array.isArray(fb)) {
            savedFeedback = fb.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string');
          }
        } catch {
          // Ignore IDB errors
        }

        const currentState = get();

        // 1. Multi-world v2 path: hydrate activeWorldId snapshot from per-profile IDB key
        if (currentState.activeWorldId && currentState.worldProfiles.length > 0) {
          const activeProfile = currentState.worldProfiles.find(
            (p) => p.id === currentState.activeWorldId,
          );
          let loaded = await loadProfileSnapshot(currentState.activeWorldId);
          if (!loaded && activeProfile?.isDemo) {
            loaded = createDemoSaveSnapshot();
            await saveProfileSnapshot(activeProfile.id, loaded);
          }
          if (!loaded) {
            try {
              const legacy = await idbGet<SaveSnapshot>(SNAPSHOT_IDB_KEY);
              if (legacy && Array.isArray(legacy.pals)) {
                loaded = sanitizeSaveSnapshot(legacy);
                await saveProfileSnapshot(currentState.activeWorldId, loaded);
              }
            } catch {
              // Ignore IDB errors
            }
          }
          if (loaded) {
            set((state) => ({
              snapshot: loaded,
              snapshotHydrated: true,
              feedbackItems: savedFeedback.length > 0 ? savedFeedback : state.feedbackItems,
              bases: sanitizePersistedBases(state.bases, loaded),
              selectedPlayerUid: state.selectedPlayerUid ?? loaded!.players[0]?.playerUid ?? null,
              linkedFolderName: activeProfile?.linkedFolderName ?? state.linkedFolderName,
              lastSyncedAt: activeProfile?.lastSyncedAt ?? state.lastSyncedAt,
              lastSaveFileModifiedAt:
                activeProfile?.lastSaveFileModifiedAt ?? state.lastSaveFileModifiedAt,
            }));
            return;
          }
        }

        // 2. Legacy v1 -> v2 auto-migration: preserve existing snapshot & all bases/pens as profile #1
        try {
          const saved = await idbGet<SaveSnapshot>(SNAPSHOT_IDB_KEY);
          if (saved && Array.isArray(saved.pals)) {
            const cleanSnapshot = sanitizeSaveSnapshot(saved);
            const migratedId = makeWorldProfileId(cleanSnapshot);
            const migratedName = deriveDefaultWorldName(cleanSnapshot, []);
            const cleanBases = sanitizePersistedBases(currentState.bases, cleanSnapshot);
            const migratedProfile = buildProfileMeta(migratedId, migratedName, cleanSnapshot, undefined, {
              linkedFolderName: currentState.linkedFolderName,
              linkedSubDirName: cleanSnapshot.worldDirName ?? currentState.linkedFolderName,
              lastSyncedAt: currentState.lastSyncedAt,
              lastSaveFileModifiedAt: currentState.lastSaveFileModifiedAt,
            });
            await saveProfileSnapshot(migratedId, cleanSnapshot);

            set((state) => {
              const cfg = {
                ...extractCurrentWorldConfig(state),
                bases: cleanBases,
                selectedPlayerUid:
                  state.selectedPlayerUid ?? cleanSnapshot.players[0]?.playerUid ?? null,
              };
              return {
                worldProfiles: [migratedProfile],
                activeWorldId: migratedId,
                worldConfigsById: { [migratedId]: cfg },
                snapshot: cleanSnapshot,
                snapshotHydrated: true,
                feedbackItems: savedFeedback.length > 0 ? savedFeedback : state.feedbackItems,
                bases: cleanBases,
                selectedPlayerUid: cfg.selectedPlayerUid,
              };
            });
          } else {
            set((state) => ({
              snapshotHydrated: true,
              feedbackItems: savedFeedback.length > 0 ? savedFeedback : state.feedbackItems,
              bases: sanitizePersistedBases(state.bases, null),
            }));
          }
        } catch {
          set((state) => ({
            snapshotHydrated: true,
            feedbackItems: savedFeedback.length > 0 ? savedFeedback : state.feedbackItems,
            bases: sanitizePersistedBases(state.bases, null),
          }));
        }
      },

      loadDemoSave: async () => {
        const demo = createDemoSaveSnapshot();
        await get().applyParsedSnapshot(demo, true);
        // Select Mining Outpost by default because it showcases rich swaps & Applied Book alerts immediately
        const miningBase = get().bases.find((b) => b.template === 'mining') ?? get().bases[0];
        if (miningBase) set({ selectedBaseId: miningBase.id });
      },

      applyParsedSnapshot: async (rawSnapshot, autoSyncBases = false, opts) => {
        const snapshot = sanitizeSaveSnapshot(rawSnapshot);
        const prevState = get();

        // Flush currently active world's live config into worldConfigsById before switching/updating
        const nextConfigsById: Record<string, WorldProfileConfig> = {
          ...prevState.worldConfigsById,
        };
        if (prevState.activeWorldId) {
          nextConfigsById[prevState.activeWorldId] = extractCurrentWorldConfig(prevState);
        }

        // Smart profile matching:
        // - `forceNewProfile` always creates a fresh profile
        // - `opts.profileId` targets a specific profile
        // - Demo saves always match the dedicated Demo profile (never overwriting real worlds!)
        // - Real saves match existing profile by worldDirName or overlapping baseIds
        let matchedProfile: WorldProfileMeta | undefined;
        if (!opts?.forceNewProfile) {
          if (opts?.profileId) {
            matchedProfile = prevState.worldProfiles.find((p) => p.id === opts.profileId);
          } else if (snapshot.sourceType === 'demo') {
            matchedProfile = prevState.worldProfiles.find((p) => p.isDemo);
          } else {
            const nonDemoProfiles = prevState.worldProfiles.filter((p) => !p.isDemo);
            if (snapshot.worldDirName) {
              const lowerDir = snapshot.worldDirName.toLowerCase();
              matchedProfile = nonDemoProfiles.find(
                (p) =>
                  p.worldDirName?.toLowerCase() === lowerDir ||
                  p.linkedSubDirName?.toLowerCase() === lowerDir,
              );
            }
            if (!matchedProfile && snapshot.bases.length > 0) {
              const snapBaseIds = new Set(snapshot.bases.map((sb) => sb.baseId));
              matchedProfile = nonDemoProfiles.find((p) => {
                const cfg = nextConfigsById[p.id];
                return cfg?.bases.some((b) => b.linkedSaveBaseId && snapBaseIds.has(b.linkedSaveBaseId));
              });
            }
            // Fallback for synthetic/JSON uploads without worldDirName or matching bases when updating same file
            if (!matchedProfile && prevState.activeWorldId) {
              const cur = prevState.worldProfiles.find((p) => p.id === prevState.activeWorldId);
              if (
                cur &&
                !cur.isDemo &&
                !snapshot.worldDirName &&
                cur.fileName === snapshot.fileName
              ) {
                matchedProfile = cur;
              }
            }
          }
        }

        const isNewProfile = !matchedProfile;
        const targetProfileId = matchedProfile?.id ?? makeWorldProfileId(snapshot);

        // Determine base config for the target profile
        const targetPrevConfig: WorldProfileConfig = matchedProfile
          ? (nextConfigsById[matchedProfile.id] ?? extractCurrentWorldConfig(prevState))
          : defaultWorldConfig(snapshot);

        // If this is the very first profile ever loaded AND prevState already had custom persisted bases
        // (e.g. legacy localStorage before first upload in tests/migrations), keep them for linked-base check
        const candidateBasesSource =
          isNewProfile && prevState.worldProfiles.length === 0
            ? prevState.bases
            : targetPrevConfig.bases;

        let nextBases = sanitizePersistedBases(candidateBasesSource, snapshot);
        const hasAnyLinkedBase = nextBases.some((b) =>
          snapshot.bases.some((sb) => sb.baseId === b.linkedSaveBaseId),
        );

        if (autoSyncBases || !hasAnyLinkedBase) {
          if (snapshot.bases.length > 0) {
            nextBases = buildDefaultBasesForSnapshot(snapshot);
          }
        } else if (snapshot.bases.length > 0) {
          const existingLinkedIds = new Set(
            nextBases.map((b) => b.linkedSaveBaseId).filter((id): id is string => Boolean(id)),
          );
          const newlyAddedSaveBases = snapshot.bases.filter((sb) => !existingLinkedIds.has(sb.baseId));
          if (newlyAddedSaveBases.length > 0) {
            const addedConfigs = buildDefaultBasesForSnapshot({
              ...snapshot,
              bases: newlyAddedSaveBases,
            }).map((cfg, i) => ({
              ...cfg,
              priority: nextBases.length + i + 1,
            }));
            nextBases = [...nextBases, ...addedConfigs];
          }
        }

        const validPlayer = snapshot.players.some((p) => p.playerUid === targetPrevConfig.selectedPlayerUid)
          ? targetPrevConfig.selectedPlayerUid
          : snapshot.players[0]?.playerUid ?? null;

        const validBaseId = nextBases.some((b) => b.id === targetPrevConfig.selectedBaseId)
          ? targetPrevConfig.selectedBaseId
          : nextBases[0]?.id ?? null;

        const isDifferentWorld = isNewProfile || autoSyncBases || !hasAnyLinkedBase;

        const resolvedName = matchedProfile?.customName
          ? matchedProfile.name
          : deriveDefaultWorldName(snapshot, prevState.worldProfiles, opts?.profileName);

        const nextProfileMeta = buildProfileMeta(
          targetProfileId,
          resolvedName,
          snapshot,
          matchedProfile,
          {
            linkedFolderName: opts?.linkedFolderName,
            linkedSubDirName: opts?.linkedSubDirName ?? snapshot.worldDirName,
            lastSyncedAt: opts?.lastSyncedAt,
            lastSaveFileModifiedAt: opts?.lastSaveFileModifiedAt,
          },
        );

        const nextConfig: WorldProfileConfig = {
          ...targetPrevConfig,
          bases: nextBases,
          selectedBaseId: validBaseId,
          selectedPlayerUid: validPlayer,
          checkedSwapIds: [],
          appliedSwapIds: [],
          upgradeGoalProfile: isDifferentWorld ? 'auto' : targetPrevConfig.upgradeGoalProfile,
        };
        nextConfigsById[targetProfileId] = nextConfig;

        const nextProfiles = matchedProfile
          ? prevState.worldProfiles.map((p) => (p.id === targetProfileId ? nextProfileMeta : p))
          : [...prevState.worldProfiles, nextProfileMeta];

        await saveProfileSnapshot(targetProfileId, snapshot);

        set({
          worldProfiles: nextProfiles,
          activeWorldId: targetProfileId,
          worldConfigsById: nextConfigsById,
          snapshot,
          snapshotHydrated: true,
          parseError: null,
          parseProgress: null,
          bases: nextConfig.bases,
          selectedBaseId: nextConfig.selectedBaseId,
          activePens: nextConfig.activePens,
          selectedActivePenId: nextConfig.selectedActivePenId,
          comfortableZoneIds: nextConfig.comfortableZoneIds,
          selectedPlayerUid: nextConfig.selectedPlayerUid,
          includeGuildPals: nextConfig.includeGuildPals,
          excludePartyPals: nextConfig.excludePartyPals,
          excludedNicknamePrefixes: sanitizeExcludedNicknamePrefixes(
            nextConfig.excludedNicknamePrefixes,
          ),
          excludePrefixesFromBreeding: Boolean(nextConfig.excludePrefixesFromBreeding),
          protectedPalIds: nextConfig.protectedPalIds,
          nightMode247: nextConfig.nightMode247,
          surgery: nextConfig.surgery,
          upgradeGoalProfile: nextConfig.upgradeGoalProfile,
          pinnedUpgradeIds: nextConfig.pinnedUpgradeIds,
          appliedSwapIds: nextConfig.appliedSwapIds,
          checkedSwapIds: nextConfig.checkedSwapIds,
          autoSyncEnabled: nextConfig.autoSyncEnabled,
          linkedFolderName: nextProfileMeta.linkedFolderName ?? null,
          lastSyncedAt: nextProfileMeta.lastSyncedAt ?? null,
          lastSaveFileModifiedAt: nextProfileMeta.lastSaveFileModifiedAt ?? null,
          selectedUpgradePalId: null,
          highlightedSwapId: null,
        });

        return targetProfileId;
      },

      switchWorldProfile: async (profileId) => {
        const prevState = get();
        if (prevState.activeWorldId === profileId && prevState.snapshot) return true;
        const targetMeta = prevState.worldProfiles.find((p) => p.id === profileId);
        if (!targetMeta) return false;

        // Flush current active world's config before switching
        const nextConfigsById: Record<string, WorldProfileConfig> = {
          ...prevState.worldConfigsById,
        };
        if (prevState.activeWorldId) {
          nextConfigsById[prevState.activeWorldId] = extractCurrentWorldConfig(prevState);
        }

        let targetSnapshot = await loadProfileSnapshot(profileId);
        if (!targetSnapshot && targetMeta.isDemo) {
          targetSnapshot = createDemoSaveSnapshot();
          await saveProfileSnapshot(profileId, targetSnapshot);
        }
        if (!targetSnapshot) {
          set({
            parseError: `Opgeslagen snapshot voor "${targetMeta.name}" niet meer gevonden in browser-opslag. Upload of ververs de map opnieuw.`,
          });
          return false;
        }

        const storedCfg = nextConfigsById[profileId] ?? defaultWorldConfig(targetSnapshot);
        const cleanBases = sanitizePersistedBases(storedCfg.bases, targetSnapshot);
        const validBaseId = cleanBases.some((b) => b.id === storedCfg.selectedBaseId)
          ? storedCfg.selectedBaseId
          : cleanBases[0]?.id ?? null;
        const validPlayer = targetSnapshot.players.some(
          (p) => p.playerUid === storedCfg.selectedPlayerUid,
        )
          ? storedCfg.selectedPlayerUid
          : targetSnapshot.players[0]?.playerUid ?? null;

        const nextCfg: WorldProfileConfig = {
          ...storedCfg,
          bases: cleanBases,
          selectedBaseId: validBaseId,
          selectedPlayerUid: validPlayer,
        };
        nextConfigsById[profileId] = nextCfg;

        // Also update legacy SNAPSHOT_IDB_KEY pointer to active world
        if (typeof indexedDB !== 'undefined') {
          void idbSet(SNAPSHOT_IDB_KEY, targetSnapshot).catch(() => undefined);
        }

        set({
          activeWorldId: profileId,
          worldConfigsById: nextConfigsById,
          snapshot: targetSnapshot,
          snapshotHydrated: true,
          parseError: null,
          bases: nextCfg.bases,
          selectedBaseId: nextCfg.selectedBaseId,
          activePens: nextCfg.activePens,
          selectedActivePenId: nextCfg.selectedActivePenId,
          comfortableZoneIds: nextCfg.comfortableZoneIds,
          selectedPlayerUid: nextCfg.selectedPlayerUid,
          includeGuildPals: nextCfg.includeGuildPals,
          excludePartyPals: nextCfg.excludePartyPals,
          excludedNicknamePrefixes: sanitizeExcludedNicknamePrefixes(
            nextCfg.excludedNicknamePrefixes,
          ),
          excludePrefixesFromBreeding: Boolean(nextCfg.excludePrefixesFromBreeding),
          protectedPalIds: nextCfg.protectedPalIds,
          nightMode247: nextCfg.nightMode247,
          surgery: nextCfg.surgery,
          upgradeGoalProfile: nextCfg.upgradeGoalProfile,
          pinnedUpgradeIds: nextCfg.pinnedUpgradeIds,
          appliedSwapIds: nextCfg.appliedSwapIds,
          checkedSwapIds: nextCfg.checkedSwapIds,
          autoSyncEnabled: nextCfg.autoSyncEnabled,
          linkedFolderName: targetMeta.linkedFolderName ?? null,
          lastSyncedAt: targetMeta.lastSyncedAt ?? null,
          lastSaveFileModifiedAt: targetMeta.lastSaveFileModifiedAt ?? null,
          selectedUpgradePalId: null,
          highlightedSwapId: null,
        });
        return true;
      },

      renameWorldProfile: (profileId, newName) => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        set((state) => ({
          worldProfiles: state.worldProfiles.map((p) =>
            p.id === profileId ? { ...p, name: trimmed, customName: true } : p,
          ),
        }));
      },

      deleteWorldProfile: async (profileId) => {
        const prevState = get();
        const remaining = prevState.worldProfiles.filter((p) => p.id !== profileId);
        const nextConfigsById = { ...prevState.worldConfigsById };
        delete nextConfigsById[profileId];

        await deleteProfileSnapshot(profileId);
        await clearSavedFolderHandle(profileId);

        if (prevState.activeWorldId !== profileId) {
          set({
            worldProfiles: remaining,
            worldConfigsById: nextConfigsById,
          });
          return;
        }

        const fallback = remaining[0];
        if (fallback) {
          set({
            worldProfiles: remaining,
            worldConfigsById: nextConfigsById,
            activeWorldId: null,
          });
          await get().switchWorldProfile(fallback.id);
          return;
        }

        try {
          await idbDel(SNAPSHOT_IDB_KEY);
        } catch {
          // Ignore
        }
        set({
          worldProfiles: [],
          activeWorldId: null,
          worldConfigsById: {},
          snapshot: null,
          selectedPlayerUid: null,
          linkedFolderName: null,
          lastSyncedAt: null,
          lastSaveFileModifiedAt: null,
          checkedSwapIds: [],
          appliedSwapIds: [],
        });
      },

      setDiscoveredFolderWorlds: (worlds) => set({ discoveredFolderWorlds: worlds }),

      clearSnapshot: async () => {
        const activeId = get().activeWorldId;
        if (activeId) {
          await get().deleteWorldProfile(activeId);
          return;
        }
        try {
          await idbDel(SNAPSHOT_IDB_KEY);
        } catch {
          // Ignore
        }
        set({
          snapshot: null,
          selectedPlayerUid: null,
          checkedSwapIds: [],
          appliedSwapIds: [],
        });
      },

      setParseProgress: (ev) => set({ parseProgress: ev }),
      setParseError: (err) => set({ parseError: err, parseProgress: null }),
      setSelectedPlayerUid: (uid) => set({ selectedPlayerUid: uid }),
      setIncludeGuildPals: (val) => set({ includeGuildPals: val }),

      setSelectedBaseId: (id) => set({ selectedBaseId: id }),

      addBaseFromTemplate: (template) => {
        const state = get();
        const nextPriority = state.bases.length + 1;
        let defaultMaxSlots: number | undefined;
        if (template === 'custom' && state.snapshot) {
          const levels = [
            ...state.snapshot.bases.map((b) => b.baseCampLevel ?? 0),
            ...state.snapshot.guilds.map((g) => g.baseCampLevel ?? 0),
          ].filter((lv) => lv > 0);
          if (levels.length > 0) {
            defaultMaxSlots = Math.max(1, Math.min(50, Math.max(...levels)));
          }
        }
        const created = createBaseFromTemplate(template, nextPriority, undefined, undefined, defaultMaxSlots);
        set((prev) => ({
          bases: [...prev.bases, created],
          selectedBaseId: created.id,
        }));
        return created.id;
      },

      removeBase: (id) =>
        set((state) => {
          if (state.bases.length <= 1) return state;
          const remaining = state.bases
            .filter((b) => b.id !== id)
            .sort((a, b) => a.priority - b.priority)
            .map((b, i) => ({ ...b, priority: i + 1 }));
          return {
            bases: remaining,
            selectedBaseId: state.selectedBaseId === id ? remaining[0]?.id ?? null : state.selectedBaseId,
          };
        }),

      renameBase: (id, name) =>
        set((state) => ({
          bases: state.bases.map((b) => (b.id === id ? { ...b, name } : b)),
        })),

      updateBaseMaxSlots: (id, maxSlots) =>
        set((state) => ({
          bases: state.bases.map((b) =>
            b.id === id ? { ...b, maxSlots: Math.max(1, Math.min(50, maxSlots)) } : b,
          ),
        })),

      updateBaseBreedingPens: (id, pens) =>
        set((state) => ({
          bases: state.bases.map((b) =>
            b.id === id ? { ...b, breedingPens: Math.max(0, Math.min(10, pens)) } : b,
          ),
        })),

      updateBaseDefaultWorkTraits: (id, traits) =>
        set((state) => {
          const normalized = sanitizeTraitList(traits);
          return {
            bases: state.bases.map((b) =>
              b.id === id ? { ...b, defaultWorkTraits: normalized } : b,
            ),
          };
        }),

      applyBaseModule: (id, moduleKey) =>
        set((state) => ({
          bases: state.bases.map((b) =>
            b.id === id
              ? { ...b, roles: mergeBaseModuleRoles(b.id, b.roles, moduleKey) }
              : b,
          ),
        })),

      applyTemplateToBase: (id, template) =>
        set((state) => {
          const ownedSpeciesIds = state.snapshot
            ? new Set(state.snapshot.pals.map((p) => p.speciesId.toLowerCase()))
            : undefined;
          return {
            bases: state.bases.map((b) => {
              if (b.id !== id) return b;
              if (template === 'custom') {
                return {
                  ...b,
                  template: 'custom',
                  roles: [],
                };
              }
              const linkedSaveBase = b.linkedSaveBaseId
                ? state.snapshot?.bases.find((sb) => sb.baseId === b.linkedSaveBaseId)
                : undefined;
              const generated = linkedSaveBase
                ? createScaledBaseForSaveCamp(linkedSaveBase, b.priority, template, ownedSpeciesIds)
                : createBaseFromTemplate(template, b.priority, b.id, b.linkedSaveBaseId, b.maxSlots);
              return {
                ...b,
                template,
                roles: generated.roles,
                breedingPens:
                  linkedSaveBase && linkedSaveBase.detectedBreedingPens > 0
                    ? b.breedingPens
                    : generated.breedingPens,
              };
            }),
          };
        }),

      convertAllBasesToFreeManage: () =>
        set((state) => ({
          bases: state.bases.map((b) => ({
            ...b,
            template: 'custom',
            roles: [],
          })),
        })),

      clearBaseRoles: (id) =>
        set((state) => ({
          bases: state.bases.map((b) =>
            b.id === id ? { ...b, template: 'custom', roles: [] } : b,
          ),
        })),

      toggleFreeWorkerRequirement: (baseId, palInstanceId, reason) =>
        set((state) => ({
          bases: state.bases.map((b) => {
            if (b.id !== baseId) return b;
            const prevMap = b.freeWorkerRequirements ?? {};
            const prevList = prevMap[palInstanceId] ?? [];
            const exists = prevList.includes(reason);
            let nextList: FreeWorkerReason[];
            if (exists) {
              nextList = prevList.filter((w) => w !== reason);
            } else if (reason === 'breeding_pen') {
              // A Pal assigned to a Breeding Pen does not perform other base jobs simultaneously
              nextList = ['breeding_pen'];
            } else {
              nextList = [...prevList.filter((w) => w !== 'breeding_pen'), reason];
            }
            const nextMap: Record<string, FreeWorkerReason[]> = { ...prevMap };
            if (nextList.length > 0) {
              nextMap[palInstanceId] = nextList;
            } else {
              delete nextMap[palInstanceId];
            }
            return {
              ...b,
              freeWorkerRequirements: Object.keys(nextMap).length > 0 ? nextMap : undefined,
            };
          }),
        })),

      clearFreeWorkerRequirements: (baseId, palInstanceId) =>
        set((state) => ({
          bases: state.bases.map((b) => {
            if (b.id !== baseId || !b.freeWorkerRequirements?.[palInstanceId]) return b;
            const nextMap = { ...b.freeWorkerRequirements };
            delete nextMap[palInstanceId];
            return {
              ...b,
              freeWorkerRequirements: Object.keys(nextMap).length > 0 ? nextMap : undefined,
            };
          }),
        })),

      moveBasePriority: (id, direction) =>
        set((state) => {
          const sorted = [...state.bases].sort((a, b) => a.priority - b.priority);
          const idx = sorted.findIndex((b) => b.id === id);
          if (idx === -1) return state;
          const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= sorted.length) return state;

          const copy = [...sorted];
          const tmp = copy[idx]!;
          copy[idx] = copy[swapIdx]!;
          copy[swapIdx] = tmp;

          return {
            bases: copy.map((b, i) => ({ ...b, priority: i + 1 })),
          };
        }),

      updateRoleCount: (baseId, roleConfigId, count) =>
        set((state) => {
          const nextCount = Math.max(0, Math.min(30, count));
          return {
            bases: state.bases.map((b) =>
              b.id !== baseId
                ? b
                : {
                    ...b,
                    roles: b.roles.map((r) => {
                      if (r.id !== roleConfigId) return r;
                      // Prune pins whose slot index is now out of range so hidden pins don't lock Pals
                      const prunedPins: Record<number, string> = {};
                      for (const [k, v] of Object.entries(r.pinnedPalIds)) {
                        const idx = Number(k);
                        if (idx >= 0 && idx < nextCount) prunedPins[idx] = v;
                      }
                      return { ...r, count: nextCount, pinnedPalIds: prunedPins };
                    }),
                  },
            ),
          };
        }),

      updateRoleCustomTraits: (baseId, roleConfigId, traits) =>
        set((state) => {
          const normalized = sanitizeTraitList(traits);
          return {
            bases: state.bases.map((b) =>
              b.id !== baseId
                ? b
                : {
                    ...b,
                    roles: b.roles.map((r) =>
                      r.id === roleConfigId ? { ...r, customTraits: normalized } : r,
                    ),
                  },
            ),
          };
        }),

      addRoleToBase: (baseId, role, label, opts) =>
        set((state) => ({
          bases: state.bases.map((b) => {
            if (b.id !== baseId) return b;
            const addCount = Math.max(1, Math.min(30, opts?.count ?? 1));
            const reqSpecies =
              opts?.requiredSpeciesIds ??
              (role === 'aura_support' ? DEFAULT_AURA_SUPPORT_SPECIES : undefined);

            // Increment existing matching role row (same role + same species lock) instead of creating duplicates
            const existingIdx = b.roles.findIndex(
              (r) => r.role === role && sameSpeciesLock(r.requiredSpeciesIds, reqSpecies),
            );
            if (existingIdx >= 0) {
              return {
                ...b,
                roles: b.roles.map((r, i) =>
                  i === existingIdx ? { ...r, count: Math.min(30, r.count + addCount) } : r,
                ),
              };
            }

            return {
              ...b,
              roles: [
                ...b.roles,
                {
                  id: `${baseId}-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  role,
                  label,
                  count: addCount,
                  ...(reqSpecies && reqSpecies.length > 0 ? { requiredSpeciesIds: [...reqSpecies] } : {}),
                  pinnedPalIds: {},
                },
              ],
            };
          }),
        })),

      removeRoleFromBase: (baseId, roleConfigId) =>
        set((state) => ({
          bases: state.bases.map((b) =>
            b.id !== baseId
              ? b
              : { ...b, roles: b.roles.filter((r) => r.id !== roleConfigId) },
          ),
        })),

      togglePinPal: (baseId, roleConfigId, slotIndex, palInstanceId) =>
        set((state) => {
          // Determine whether we are unpinning an existing pin on this exact slot
          const targetBase = state.bases.find((b) => b.id === baseId);
          const targetRole = targetBase?.roles.find((r) => r.id === roleConfigId);
          const isUnpinning = targetRole?.pinnedPalIds[slotIndex] === palInstanceId;

          return {
            bases: state.bases.map((b) => ({
              ...b,
              roles: b.roles.map((r) => {
                const nextPins = { ...r.pinnedPalIds };
                // Remove any prior duplicate pin of this same Pal anywhere before setting new pin
                for (const [k, v] of Object.entries(nextPins)) {
                  if (v === palInstanceId) {
                    delete nextPins[Number(k)];
                  }
                }
                if (!isUnpinning && b.id === baseId && r.id === roleConfigId) {
                  nextPins[slotIndex] = palInstanceId;
                }
                return { ...r, pinnedPalIds: nextPins };
              }),
            })),
          };
        }),

      setNightMode247: (val) => set({ nightMode247: val }),
      setExcludePartyPals: (val) => set({ excludePartyPals: val }),

      addExcludedNicknamePrefix: (rawPrefix) =>
        set((state) => {
          const clean = normalizeNicknamePrefix(rawPrefix);
          if (!clean) return state;
          const low = clean.toLowerCase();
          if (state.excludedNicknamePrefixes.some((p) => p.toLowerCase() === low)) {
            return state;
          }
          return {
            excludedNicknamePrefixes: [...state.excludedNicknamePrefixes, clean],
          };
        }),

      removeExcludedNicknamePrefix: (prefix) =>
        set((state) => {
          const low = prefix.toLowerCase();
          const next = state.excludedNicknamePrefixes.filter((p) => p.toLowerCase() !== low);
          return {
            excludedNicknamePrefixes: next,
            excludePrefixesFromBreeding: next.length > 0 ? state.excludePrefixesFromBreeding : false,
          };
        }),

      setExcludePrefixesFromBreeding: (val) => set({ excludePrefixesFromBreeding: val }),

      toggleProtectedPal: (instanceId) =>
        set((state) => {
          const exists = state.protectedPalIds.includes(instanceId);
          return {
            protectedPalIds: exists
              ? state.protectedPalIds.filter((id) => id !== instanceId)
              : [...state.protectedPalIds, instanceId],
          };
        }),

      setSurgeryEnabled: (val) =>
        set((state) => ({ surgery: { ...state.surgery, enabled: val } })),

      toggleVendorImplant: (passiveId) =>
        set((state) => {
          const exists = state.surgery.unlockedVendorImplants.includes(passiveId);
          return {
            surgery: {
              ...state.surgery,
              unlockedVendorImplants: exists
                ? state.surgery.unlockedVendorImplants.filter((id) => id !== passiveId)
                : [...state.surgery.unlockedVendorImplants, passiveId],
            },
          };
        }),

      toggleSwapChecked: (swapId) =>
        set((state) => {
          const exists = state.checkedSwapIds.includes(swapId);
          return {
            checkedSwapIds: exists
              ? state.checkedSwapIds.filter((id) => id !== swapId)
              : [...state.checkedSwapIds, swapId],
          };
        }),

      applySelectedSwaps: (swapIds) =>
        set((state) => {
          const nextApplied = Array.from(new Set([...state.appliedSwapIds, ...swapIds]));
          const nextChecked = state.checkedSwapIds.filter((id) => !swapIds.includes(id));
          return {
            appliedSwapIds: nextApplied,
            checkedSwapIds: nextChecked,
          };
        }),

      resetAppliedSwaps: () => set({ appliedSwapIds: [], checkedSwapIds: [] }),

      togglePinnedUpgrade: (upgradeId) =>
        set((state) => {
          const exists = state.pinnedUpgradeIds.includes(upgradeId);
          return {
            pinnedUpgradeIds: exists
              ? state.pinnedUpgradeIds.filter((id) => id !== upgradeId)
              : [...state.pinnedUpgradeIds, upgradeId],
          };
        }),

      toggleComfortableZone: (zoneId) =>
        set((state) => {
          const clean = sanitizeComfortableZoneIds([zoneId]);
          if (clean.length === 0) return state;
          const id = clean[0]!;
          const exists = state.comfortableZoneIds.includes(id);
          return {
            comfortableZoneIds: exists
              ? state.comfortableZoneIds.filter((z) => z !== id)
              : [...state.comfortableZoneIds, id],
          };
        }),

      setComfortableZoneIds: (zoneIds) =>
        set({
          comfortableZoneIds: sanitizeComfortableZoneIds(zoneIds),
        }),

      setActiveTab: (tab) => set({ activeTab: tab }),
      setBaseSubTab: (sub) => set({ baseSubTab: sub }),
      setBreedingSubTab: (sub) => set({ breedingSubTab: sub }),

      openBreedingExplorer: (speciesId) =>
        set((state) => ({
          activeTab: 'upgrade_lab',
          breedingSubTab: 'explorer',
          explorerTargetSpeciesId:
            speciesId !== undefined ? speciesId : state.explorerTargetSpeciesId,
        })),

      openActivePen: (penId) =>
        set((state) => ({
          activeTab: 'upgrade_lab',
          breedingSubTab: 'active_pens',
          selectedActivePenId: penId !== undefined ? penId : state.selectedActivePenId,
        })),

      addActivePen: (pen) =>
        set((state) => ({
          activePens: [pen, ...state.activePens],
          selectedActivePenId: pen.id,
        })),

      updateActivePen: (penId, patch) =>
        set((state) => ({
          activePens: state.activePens.map((p) => (p.id === penId ? { ...p, ...patch } : p)),
        })),

      removeActivePen: (penId) =>
        set((state) => {
          const remaining = state.activePens.filter((p) => p.id !== penId);
          return {
            activePens: remaining,
            selectedActivePenId:
              state.selectedActivePenId === penId ? (remaining[0]?.id ?? null) : state.selectedActivePenId,
          };
        }),

      setLinkedFolderName: (name) =>
        set((state) => ({
          linkedFolderName: name,
          worldProfiles: state.activeWorldId
            ? state.worldProfiles.map((p) =>
                p.id === state.activeWorldId ? { ...p, linkedFolderName: name } : p,
              )
            : state.worldProfiles,
        })),
      setFolderRefreshing: (val) => set({ folderRefreshing: val }),
      setAutoSyncEnabled: (val) => set({ autoSyncEnabled: val }),
      setFolderPermissionState: (st) => set({ folderPermissionState: st }),
      setLastSyncTimestamps: (syncedAt, fileModifiedAt) =>
        set((state) => {
          const nextMod =
            fileModifiedAt !== undefined ? fileModifiedAt : state.lastSaveFileModifiedAt;
          return {
            lastSyncedAt: syncedAt,
            lastSaveFileModifiedAt: nextMod,
            worldProfiles: state.activeWorldId
              ? state.worldProfiles.map((p) =>
                  p.id === state.activeWorldId
                    ? { ...p, lastSyncedAt: syncedAt, lastSaveFileModifiedAt: nextMod }
                    : p,
                )
              : state.worldProfiles,
          };
        }),
      setSyncToast: (toast) => set({ syncToast: toast }),

      openFeedbackComposer: (overridePage) => {
        const s = get();
        const selectedBase = s.bases.find((b) => b.id === s.selectedBaseId);
        const activeWorldName =
          s.worldProfiles.find((p) => p.id === s.activeWorldId)?.name ?? null;
        const context = buildFeedbackContextSnapshot({
          activeTab: s.activeTab,
          baseSubTab: s.baseSubTab,
          breedingSubTab: s.breedingSubTab,
          selectedBaseName: selectedBase?.name,
          explorerTargetSpeciesId: s.explorerTargetSpeciesId,
          snapshot: s.snapshot,
          activeWorldName,
          nightMode247: s.nightMode247,
          surgeryEnabled: s.surgery.enabled,
          theme: s.theme,
        });
        const defaultPage =
          overridePage ?? mapAppStateToFeedbackPage(s.activeTab, s.baseSubTab, s.breedingSubTab);
        set({
          feedbackComposerOpen: true,
          feedbackEditingItemId: null,
          feedbackDefaultPage: defaultPage,
          feedbackContextDraft: context,
        });
      },

      openFeedbackEditor: (itemId) => {
        const item = get().feedbackItems.find((x) => x.id === itemId);
        if (!item) return;
        set({
          feedbackComposerOpen: true,
          feedbackEditingItemId: item.id,
          feedbackDefaultPage: item.page,
          feedbackContextDraft: item.context ?? null,
        });
      },

      closeFeedbackComposer: () =>
        set({
          feedbackComposerOpen: false,
          feedbackEditingItemId: null,
        }),

      addFeedbackItem: (input) => {
        const s = get();
        const item: FeedbackItem = {
          id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
          page: input.page,
          category: input.category,
          title: input.title.trim(),
          description: input.description.trim(),
          status: 'open',
          context: input.includeContext ? (s.feedbackContextDraft ?? undefined) : undefined,
          screenshotDataUrl: input.screenshotDataUrl,
          screenshotName: input.screenshotName,
          screenshotSizeKb: input.screenshotSizeKb,
        };
        const next = [item, ...s.feedbackItems];
        persistFeedbackItems(next);
        set({ feedbackItems: next });
        return item;
      },

      updateFeedbackItem: (itemId, patch) => {
        const next = get().feedbackItems.map((item) =>
          item.id === itemId
            ? {
                ...item,
                ...patch,
                title: patch.title !== undefined ? patch.title.trim() : item.title,
                description:
                  patch.description !== undefined ? patch.description.trim() : item.description,
                updatedAt: new Date().toISOString(),
              }
            : item,
        );
        persistFeedbackItems(next);
        set({ feedbackItems: next });
      },

      setFeedbackStatus: (itemId, status) => {
        const next = get().feedbackItems.map((item) =>
          item.id === itemId ? { ...item, status, updatedAt: new Date().toISOString() } : item,
        );
        persistFeedbackItems(next);
        set({ feedbackItems: next });
      },

      cycleFeedbackStatus: (itemId) => {
        const current = get().feedbackItems.find((i) => i.id === itemId);
        if (!current) return;
        const nextStatus: FeedbackStatus =
          current.status === 'open'
            ? 'in_progress'
            : current.status === 'in_progress'
              ? 'done'
              : 'open';
        get().setFeedbackStatus(itemId, nextStatus);
      },

      markFeedbackItemsInProgress: (itemIds) => {
        const idSet = new Set(itemIds);
        const now = new Date().toISOString();
        const next = get().feedbackItems.map((item) =>
          idSet.has(item.id) && item.status === 'open'
            ? { ...item, status: 'in_progress' as FeedbackStatus, updatedAt: now }
            : item,
        );
        persistFeedbackItems(next);
        set({ feedbackItems: next });
      },

      deleteFeedbackItem: (itemId) => {
        const next = get().feedbackItems.filter((item) => item.id !== itemId);
        persistFeedbackItems(next);
        set({ feedbackItems: next });
      },

      clearDoneFeedbackItems: () => {
        const next = get().feedbackItems.filter((item) => item.status !== 'done');
        persistFeedbackItems(next);
        set({ feedbackItems: next });
      },

      toggleTheme: () =>
        set((state) => {
          const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
          applyThemeAtomically(next);
          return { theme: next };
        }),

      setTheme: (theme) => {
        applyThemeAtomically(theme);
        set({ theme });
      },

      openUpgradeForPal: (palInstanceId, preferredMode) =>
        set((state) => ({
          selectedUpgradePalId: palInstanceId,
          activeTab: 'upgrade_lab',
          breedingSubTab: 'easy_upgrade',
          upgradeModeTab: preferredMode ?? state.upgradeModeTab,
        })),

      setUpgradeModeTab: (mode) => set({ upgradeModeTab: mode }),
      setUpgradeGoalProfile: (profile) => set({ upgradeGoalProfile: profile }),
      setMobileQueueOpen: (open) => set({ mobileQueueOpen: open }),
      openUserGuide: (section = 'quickstart') =>
        set({ guideModalOpen: true, guideModalSection: section }),
      closeUserGuide: () => set({ guideModalOpen: false }),
      setHighlightedSwapId: (swapId) => set({ highlightedSwapId: swapId }),

      exportPortableJson: () => {
        const s = get();
        const activeProfile = s.worldProfiles.find((p) => p.id === s.activeWorldId);
        const payload = {
          format: 'palforge-snapshot',
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          snapshot: s.snapshot,
          config: {
            worldProfileName: activeProfile?.name,
            bases: s.bases,
            nightMode247: s.nightMode247,
            excludePartyPals: s.excludePartyPals,
            excludedNicknamePrefixes: s.excludedNicknamePrefixes,
            excludePrefixesFromBreeding: s.excludePrefixesFromBreeding,
            protectedPalIds: s.protectedPalIds,
            surgery: s.surgery,
            appliedSwapIds: s.appliedSwapIds,
            pinnedUpgradeIds: s.pinnedUpgradeIds,
            comfortableZoneIds: s.comfortableZoneIds,
            activePens: s.activePens,
            feedbackItems: s.feedbackItems,
            selectedPlayerUid: s.selectedPlayerUid,
            includeGuildPals: s.includeGuildPals,
            upgradeGoalProfile: s.upgradeGoalProfile,
          },
        };
        return JSON.stringify(payload, null, 2);
      },

      importPortableJson: async (rawJson: string) => {
        let parsed: Record<string, unknown>;
        try {
          const raw = JSON.parse(rawJson) as unknown;
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new Error('Root is geen JSON object.');
          }
          parsed = raw as Record<string, unknown>;
        } catch {
          throw new Error('Ongeldige JSON-syntaxis in .palcomp.json bestand.');
        }
        const rawSnap = parsed.snapshot as Partial<SaveSnapshot> | undefined;
        if (
          parsed.format !== 'palforge-snapshot' ||
          !rawSnap ||
          typeof rawSnap !== 'object' ||
          !Array.isArray(rawSnap.pals) ||
          !Array.isArray(rawSnap.bases)
        ) {
          throw new Error('Ongeldig .palcomp.json snapshot bestand (pals/bases ontbreken).');
        }
        const snap = sanitizeSaveSnapshot(rawSnap as SaveSnapshot);
        const cfg = (parsed.config ?? {}) as Record<string, unknown>;
        const importedProfileId = await get().applyParsedSnapshot(snap, false, {
          profileName: typeof cfg.worldProfileName === 'string' ? cfg.worldProfileName : undefined,
        });

        set((state) => {
          const importedBases = Array.isArray(cfg.bases)
            ? sanitizePersistedBases(cfg.bases as BaseConfig[], snap)
            : sanitizePersistedBases(state.bases, snap);
          const importedFeedback = Array.isArray(cfg.feedbackItems)
            ? (cfg.feedbackItems as FeedbackItem[]).filter(
                (x) => x && typeof x.id === 'string' && typeof x.title === 'string',
              )
            : state.feedbackItems;
          if (Array.isArray(cfg.feedbackItems)) {
            persistFeedbackItems(importedFeedback);
          }
          const nextNight =
            typeof cfg.nightMode247 === 'boolean' ? cfg.nightMode247 : state.nightMode247;
          const nextExclude =
            typeof cfg.excludePartyPals === 'boolean'
              ? cfg.excludePartyPals
              : state.excludePartyPals;
          const nextExcludedPrefixes = Array.isArray(cfg.excludedNicknamePrefixes)
            ? sanitizeExcludedNicknamePrefixes(cfg.excludedNicknamePrefixes)
            : state.excludedNicknamePrefixes;
          const nextExcludeFromBreeding =
            typeof cfg.excludePrefixesFromBreeding === 'boolean'
              ? cfg.excludePrefixesFromBreeding
              : state.excludePrefixesFromBreeding;
          const nextProtected = Array.isArray(cfg.protectedPalIds)
            ? (cfg.protectedPalIds as string[])
            : state.protectedPalIds;
          const nextSurgery = cfg.surgery ? (cfg.surgery as SurgeryConfig) : state.surgery;
          const nextApplied = Array.isArray(cfg.appliedSwapIds)
            ? (cfg.appliedSwapIds as string[])
            : [];
          const nextPinned = Array.isArray(cfg.pinnedUpgradeIds)
            ? (cfg.pinnedUpgradeIds as string[])
            : [];
          const nextZones = Array.isArray(cfg.comfortableZoneIds)
            ? sanitizeComfortableZoneIds(cfg.comfortableZoneIds)
            : state.comfortableZoneIds;
          const nextPens = Array.isArray(cfg.activePens)
            ? (cfg.activePens as ActiveBreedingPen[])
            : state.activePens;
          const nextPlayer =
            typeof cfg.selectedPlayerUid === 'string'
              ? cfg.selectedPlayerUid
              : (snap.players[0]?.playerUid ?? null);
          const nextGuild =
            typeof cfg.includeGuildPals === 'boolean'
              ? cfg.includeGuildPals
              : state.includeGuildPals;
          const nextGoal: UpgradeGoalPreference =
            cfg.upgradeGoalProfile === 'auto' ||
            cfg.upgradeGoalProfile === 'achievable_now' ||
            cfg.upgradeGoalProfile === 'endgame_bis'
              ? cfg.upgradeGoalProfile
              : state.upgradeGoalProfile;
          const nextSelectedBaseId = importedBases[0]?.id ?? state.selectedBaseId;

          const updatedConfig: WorldProfileConfig = {
            bases: importedBases,
            selectedBaseId: nextSelectedBaseId,
            activePens: nextPens,
            selectedActivePenId: nextPens[0]?.id ?? null,
            comfortableZoneIds: nextZones,
            selectedPlayerUid: nextPlayer,
            includeGuildPals: nextGuild,
            excludePartyPals: nextExclude,
            excludedNicknamePrefixes: nextExcludedPrefixes,
            excludePrefixesFromBreeding: nextExcludeFromBreeding,
            protectedPalIds: nextProtected,
            nightMode247: nextNight,
            surgery: nextSurgery,
            upgradeGoalProfile: nextGoal,
            pinnedUpgradeIds: nextPinned,
            appliedSwapIds: nextApplied,
            checkedSwapIds: [],
            autoSyncEnabled: state.autoSyncEnabled,
          };

          return {
            snapshot: snap,
            snapshotHydrated: true,
            feedbackItems: importedFeedback,
            bases: importedBases,
            selectedBaseId: nextSelectedBaseId,
            nightMode247: nextNight,
            excludePartyPals: nextExclude,
            excludedNicknamePrefixes: nextExcludedPrefixes,
            excludePrefixesFromBreeding: nextExcludeFromBreeding,
            protectedPalIds: nextProtected,
            surgery: nextSurgery,
            appliedSwapIds: nextApplied,
            pinnedUpgradeIds: nextPinned,
            comfortableZoneIds: nextZones,
            activePens: nextPens,
            selectedPlayerUid: nextPlayer,
            includeGuildPals: nextGuild,
            upgradeGoalProfile: nextGoal,
            worldConfigsById: {
              ...state.worldConfigsById,
              [importedProfileId]: updatedConfig,
            },
            parseError: null,
          };
        });
      },
    }),
    {
      name: 'palforge-config-v1',
      version: 3,
      migrate: (persistedState, fromVersion) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return persistedState as AppState;
        }
        const rec = persistedState as Partial<AppState>;
        if (Array.isArray(rec.bases)) {
          const flagged =
            fromVersion < 2
              ? rec.bases.map((b) =>
                  isPlaceholderBaseName(b.name) ? { ...b, needsCapacitySync: true } : b,
                )
              : rec.bases;
          rec.bases = sanitizePersistedBases(flagged, null);
        }
        if (Array.isArray(rec.comfortableZoneIds)) {
          rec.comfortableZoneIds = sanitizeComfortableZoneIds(rec.comfortableZoneIds);
        }
        if (!Array.isArray(rec.worldProfiles)) {
          rec.worldProfiles = [];
        }
        if (!rec.worldConfigsById || typeof rec.worldConfigsById !== 'object') {
          rec.worldConfigsById = {};
        }
        return rec as AppState;
      },
      partialize: (state) => {
        // Keep active world's config synced in worldConfigsById on every persist!
        const syncedConfigs = state.activeWorldId
          ? {
              ...state.worldConfigsById,
              [state.activeWorldId]: extractCurrentWorldConfig(state),
            }
          : state.worldConfigsById;
        return {
          worldProfiles: state.worldProfiles,
          activeWorldId: state.activeWorldId,
          worldConfigsById: syncedConfigs,
          bases: state.bases,
          selectedBaseId: state.selectedBaseId,
          nightMode247: state.nightMode247,
          excludePartyPals: state.excludePartyPals,
          excludedNicknamePrefixes: state.excludedNicknamePrefixes,
          excludePrefixesFromBreeding: state.excludePrefixesFromBreeding,
          protectedPalIds: state.protectedPalIds,
          surgery: state.surgery,
          checkedSwapIds: state.checkedSwapIds,
          appliedSwapIds: state.appliedSwapIds,
          pinnedUpgradeIds: state.pinnedUpgradeIds,
          comfortableZoneIds: state.comfortableZoneIds,
          activePens: state.activePens,
          selectedPlayerUid: state.selectedPlayerUid,
          includeGuildPals: state.includeGuildPals,
          upgradeGoalProfile: state.upgradeGoalProfile,
          autoSyncEnabled: state.autoSyncEnabled,
          theme: state.theme,
        };
      },
    },
  ),
);
