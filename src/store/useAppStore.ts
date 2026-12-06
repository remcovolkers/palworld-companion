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
import type {
  BaseConfig,
  BaseRoleSlotConfig,
  BaseTemplateKey,
  ParserProgressEvent,
  SaveSnapshot,
  SurgeryConfig,
  UpgradeGoalPreference,
  WorkType,
} from '../types/palworld';

export type ActiveTab = 'bases' | 'upgrade_lab' | 'palbox' | 'save_sync';
export type ThemeMode = 'dark' | 'light';

const SNAPSHOT_IDB_KEY = 'palforge:save-snapshot:v1';

export interface AppState {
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
  protectedPalIds: string[];
  surgery: SurgeryConfig;
  checkedSwapIds: string[];
  appliedSwapIds: string[];
  pinnedUpgradeIds: string[];
  comfortableZoneIds: string[];

  // --- UI Slice ---
  activeTab: ActiveTab;
  theme: ThemeMode;
  selectedUpgradePalId: string | null;
  upgradeModeTab: 'same_species' | 'better_species';
  upgradeGoalProfile: UpgradeGoalPreference;
  mobileQueueOpen: boolean;

  // --- Actions ---
  hydrateSnapshotFromIdb: () => Promise<void>;
  loadDemoSave: () => Promise<void>;
  applyParsedSnapshot: (snapshot: SaveSnapshot, autoSyncBases?: boolean) => Promise<void>;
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
  clearBaseRoles: (id: string) => void;
  toggleFreeWorkerRequirement: (baseId: string, palInstanceId: string, workType: WorkType) => void;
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
  toggleProtectedPal: (instanceId: string) => void;
  setSurgeryEnabled: (val: boolean) => void;
  toggleVendorImplant: (passiveId: string) => void;
  toggleSwapChecked: (swapId: string) => void;
  applySelectedSwaps: (swapIds: string[]) => void;
  resetAppliedSwaps: () => void;
  togglePinnedUpgrade: (upgradeId: string) => void;
  toggleComfortableZone: (zoneId: string) => void;
  setComfortableZoneIds: (zoneIds: string[]) => void;

  // UI navigation
  setActiveTab: (tab: ActiveTab) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  openUpgradeForPal: (palInstanceId: string | null) => void;
  setUpgradeModeTab: (mode: 'same_species' | 'better_species') => void;
  setUpgradeGoalProfile: (profile: UpgradeGoalPreference) => void;
  setMobileQueueOpen: (open: boolean) => void;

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
  const templates: BaseTemplateKey[] = ['main_production', 'mining', 'farm_breed_ranch'];
  if (snapshot.bases.length === 0) {
    return templates.map((t, i) => createBaseFromTemplate(t, i + 1, `base-default-${i + 1}`));
  }

  const ownedSpeciesIds = new Set(snapshot.pals.map((p) => p.speciesId.toLowerCase()));

  return snapshot.bases.map((sb, idx) => {
    const lower = sb.name.toLowerCase();
    let tpl: BaseTemplateKey = templates[idx % templates.length] ?? 'custom';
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

const VALID_WORK_TYPES = new Set<string>(Object.keys(WORK_TYPE_LABELS));

function sanitizeFreeWorkerRequirements(
  raw: unknown,
): Record<string, WorkType[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, WorkType[]> = {};
  let count = 0;
  for (const [palId, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!palId || !Array.isArray(list)) continue;
    const cleaned: WorkType[] = [];
    const seen = new Set<string>();
    for (const wt of list) {
      if (typeof wt === 'string' && VALID_WORK_TYPES.has(wt) && !seen.has(wt)) {
        seen.add(wt);
        cleaned.push(wt as WorkType);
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
  a: Record<string, WorkType[]> | undefined,
  b: Record<string, WorkType[]> | undefined,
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
      protectedPalIds: [],
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'], // Artisan + Runner unlocked by default in endgame
      },
      checkedSwapIds: [],
      appliedSwapIds: [],
      pinnedUpgradeIds: [],
      comfortableZoneIds: [],

      activeTab: 'bases',
      theme: 'dark',
      selectedUpgradePalId: null,
      upgradeModeTab: 'same_species',
      upgradeGoalProfile: 'auto',
      mobileQueueOpen: false,

      hydrateSnapshotFromIdb: async () => {
        try {
          const saved = await idbGet<SaveSnapshot>(SNAPSHOT_IDB_KEY);
          if (saved && Array.isArray(saved.pals)) {
            const cleanSnapshot = sanitizeSaveSnapshot(saved);
            if (cleanSnapshot !== saved) {
              void idbSet(SNAPSHOT_IDB_KEY, cleanSnapshot).catch(() => undefined);
            }
            set((state) => ({
              snapshot: cleanSnapshot,
              snapshotHydrated: true,
              bases: sanitizePersistedBases(state.bases, cleanSnapshot),
              selectedPlayerUid: state.selectedPlayerUid ?? cleanSnapshot.players[0]?.playerUid ?? null,
            }));
          } else {
            set((state) => ({
              snapshotHydrated: true,
              bases: sanitizePersistedBases(state.bases, null),
            }));
          }
        } catch {
          set((state) => ({
            snapshotHydrated: true,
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

      applyParsedSnapshot: async (rawSnapshot, autoSyncBases = false) => {
        const snapshot = sanitizeSaveSnapshot(rawSnapshot);
        try {
          await idbSet(SNAPSHOT_IDB_KEY, snapshot);
        } catch {
          // Ignore IDB quota/private-mode errors gracefully
        }

        const prevState = get();
        let nextBases = sanitizePersistedBases(prevState.bases, snapshot);

        // Re-upload preserves user bases, priorities & pins unless autoSyncBases or no linked bases match
        const hasAnyLinkedBase = nextBases.some((b) =>
          snapshot.bases.some((sb) => sb.baseId === b.linkedSaveBaseId),
        );

        if (autoSyncBases || !hasAnyLinkedBase) {
          if (snapshot.bases.length > 0) {
            nextBases = buildDefaultBasesForSnapshot(snapshot);
          }
        } else if (snapshot.bases.length > 0) {
          // Preserve existing linked bases, priorities & pins while appending any brand-new save bases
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

        const validPlayer = snapshot.players.some((p) => p.playerUid === prevState.selectedPlayerUid)
          ? prevState.selectedPlayerUid
          : snapshot.players[0]?.playerUid ?? null;

        const validBaseId = nextBases.some((b) => b.id === prevState.selectedBaseId)
          ? prevState.selectedBaseId
          : nextBases[0]?.id ?? null;

        const isDifferentWorld = autoSyncBases || !hasAnyLinkedBase;
        set({
          snapshot,
          snapshotHydrated: true,
          parseError: null,
          parseProgress: null,
          selectedPlayerUid: validPlayer,
          bases: nextBases,
          selectedBaseId: validBaseId,
          checkedSwapIds: [],
          appliedSwapIds: [],
          ...(isDifferentWorld ? { upgradeGoalProfile: 'auto' as const } : {}),
        });
      },

      clearSnapshot: async () => {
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

      clearBaseRoles: (id) =>
        set((state) => ({
          bases: state.bases.map((b) => (b.id === id ? { ...b, roles: [] } : b)),
        })),

      toggleFreeWorkerRequirement: (baseId, palInstanceId, workType) =>
        set((state) => ({
          bases: state.bases.map((b) => {
            if (b.id !== baseId) return b;
            const prevMap = b.freeWorkerRequirements ?? {};
            const prevList = prevMap[palInstanceId] ?? [];
            const exists = prevList.includes(workType);
            const nextList = exists
              ? prevList.filter((w) => w !== workType)
              : [...prevList, workType];
            const nextMap: Record<string, WorkType[]> = { ...prevMap };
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

      openUpgradeForPal: (palInstanceId) =>
        set({
          selectedUpgradePalId: palInstanceId,
          activeTab: 'upgrade_lab',
        }),

      setUpgradeModeTab: (mode) => set({ upgradeModeTab: mode }),
      setUpgradeGoalProfile: (profile) => set({ upgradeGoalProfile: profile }),
      setMobileQueueOpen: (open) => set({ mobileQueueOpen: open }),

      exportPortableJson: () => {
        const s = get();
        const payload = {
          format: 'palforge-snapshot',
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          snapshot: s.snapshot,
          config: {
            bases: s.bases,
            nightMode247: s.nightMode247,
            excludePartyPals: s.excludePartyPals,
            protectedPalIds: s.protectedPalIds,
            surgery: s.surgery,
            appliedSwapIds: s.appliedSwapIds,
            pinnedUpgradeIds: s.pinnedUpgradeIds,
            comfortableZoneIds: s.comfortableZoneIds,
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
        try {
          await idbSet(SNAPSHOT_IDB_KEY, snap);
        } catch {
          // Ignore IDB quota/private-mode/SSR errors gracefully
        }

        const cfg = (parsed.config ?? {}) as Record<string, unknown>;
        set((state) => {
          const importedBases = Array.isArray(cfg.bases)
            ? sanitizePersistedBases(cfg.bases as BaseConfig[], snap)
            : sanitizePersistedBases(state.bases, snap);
          return {
            snapshot: snap,
            snapshotHydrated: true,
            bases: importedBases,
            selectedBaseId: importedBases[0]?.id ?? state.selectedBaseId,
          nightMode247: typeof cfg.nightMode247 === 'boolean' ? cfg.nightMode247 : state.nightMode247,
          excludePartyPals:
            typeof cfg.excludePartyPals === 'boolean' ? cfg.excludePartyPals : state.excludePartyPals,
          protectedPalIds: Array.isArray(cfg.protectedPalIds)
            ? (cfg.protectedPalIds as string[])
            : state.protectedPalIds,
          surgery: cfg.surgery ? (cfg.surgery as SurgeryConfig) : state.surgery,
          appliedSwapIds: Array.isArray(cfg.appliedSwapIds)
            ? (cfg.appliedSwapIds as string[])
            : [],
          pinnedUpgradeIds: Array.isArray(cfg.pinnedUpgradeIds)
            ? (cfg.pinnedUpgradeIds as string[])
            : [],
          comfortableZoneIds: Array.isArray(cfg.comfortableZoneIds)
            ? sanitizeComfortableZoneIds(cfg.comfortableZoneIds)
            : state.comfortableZoneIds,
          selectedPlayerUid:
            typeof cfg.selectedPlayerUid === 'string' ? cfg.selectedPlayerUid : snap.players[0]?.playerUid ?? null,
          includeGuildPals:
            typeof cfg.includeGuildPals === 'boolean' ? cfg.includeGuildPals : state.includeGuildPals,
          upgradeGoalProfile:
            cfg.upgradeGoalProfile === 'auto' ||
            cfg.upgradeGoalProfile === 'achievable_now' ||
            cfg.upgradeGoalProfile === 'endgame_bis'
              ? cfg.upgradeGoalProfile
              : state.upgradeGoalProfile,
          parseError: null,
        };
        });
      },
    }),
    {
      name: 'palforge-config-v1',
      version: 2,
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
        return rec as AppState;
      },
      partialize: (state) => ({
        bases: state.bases,
        selectedBaseId: state.selectedBaseId,
        nightMode247: state.nightMode247,
        excludePartyPals: state.excludePartyPals,
        protectedPalIds: state.protectedPalIds,
        surgery: state.surgery,
        checkedSwapIds: state.checkedSwapIds,
        appliedSwapIds: state.appliedSwapIds,
        pinnedUpgradeIds: state.pinnedUpgradeIds,
        comfortableZoneIds: state.comfortableZoneIds,
        selectedPlayerUid: state.selectedPlayerUid,
        includeGuildPals: state.includeGuildPals,
        upgradeGoalProfile: state.upgradeGoalProfile,
        theme: state.theme,
      }),
    },
  ),
);
