import { unzipSync } from 'fflate';
import { decompressPalworldSav } from './decompress';
import {
  parseFullSmallGvas,
  parseSelectiveLevelGvas,
  RANCH_STOCK_ITEM_IDS,
  type DetectedMapBreedFarm,
  type PropertyDict,
  type StreamedItemContainerEntry,
  type StreamedMapObjectsSummary,
} from './gvasReader';
import {
  decodeBaseCampRawData,
  decodeCharacterRawData,
  decodeContainerSlotRawData,
  decodeFirstGuidFromRawData,
  decodeGuildRawData,
  DecodedCharacterParam,
  extractCharacterFromObject,
  type DecodedDynamicEgg,
} from './rawDataDecoders';
import { ZERO_GUID } from './binaryReader';
import { resolveSpecies } from '../data/registry';
import { ueToPalworldMapCoords } from '../utils/formatters';
import type {
  ActiveRanchPalSnapshot,
  BredEggLocation,
  EggBucket,
  EggLocationCounts,
  EggOverview,
  EggsBySpeciesMap,
  PalLocation,
  ParsedBaseCamp,
  ParsedGuild,
  ParsedPal,
  ParsedPlayer,
  RanchBaseSnapshot,
  RanchOverview,
  SaveSnapshot,
  WildEggLocation,
  WorkType,
} from '../types/palworld';

export interface SaveInputFile {
  name: string;
  data: Uint8Array;
}

export type ProgressCallback = (pct: number, message: string) => void;

const PALBOX_SLOTS_PER_PAGE = 30;
const SINGLEPLAYER_HOST_UID = '00000000-0000-0000-0000-000000000001';

export function formatPalboxCoordinate(page: number, slot: number): string {
  return `P.${page} · S.${String(slot).padStart(2, '0')}`;
}

export function formatSlotNumber(slot: number): string {
  return `S.${String(slot).padStart(2, '0')}`;
}

const PLACEHOLDER_BASE_NAME_RE =
  /^(?:新規(?:生成)?拠点|拠点テンプレート|DefaultBaseCamp|Unnamed\s*Base|Base\s+[0-9a-f]{6}$)|(?:テンプレート名|\(仮\)|（仮）)/i;

/**
 * Returns true if a base name is empty or an internal Palworld dev placeholder
 * (e.g. Pocketpair's Japanese default `新規生成拠点テンプレート名1(仮)`).
 */
export function isPlaceholderBaseName(rawName: string | undefined): boolean {
  const trimmed = (rawName ?? '').trim();
  return !trimmed || PLACEHOLDER_BASE_NAME_RE.test(trimmed);
}

/**
 * Replaces Palworld's default internal Japanese placeholder base names
 * (e.g. `新規生成拠点テンプレート名1(仮)`) or empty names with clean, unique labels (`Base 1`, `Base 2`).
 * Custom player-chosen base names are preserved verbatim; deduplicates against `usedNames` if provided.
 */
export function sanitizeBaseCampName(
  rawName: string | undefined,
  index: number,
  usedNames?: ReadonlySet<string>,
): string {
  const trimmed = (rawName ?? '').trim();
  if (isPlaceholderBaseName(trimmed)) {
    let n = index + 1;
    let candidate = `Base ${n}`;
    if (usedNames) {
      while (usedNames.has(candidate.toLowerCase())) {
        n += 1;
        candidate = `Base ${n}`;
      }
    }
    return candidate;
  }
  return trimmed;
}

/**
 * Auto-heals any previously cached SaveSnapshot (from IndexedDB or older .palcomp.json exports)
 * so stale Japanese placeholder base names never leak back into base cards or Pal locations.
 */
export function sanitizeSaveSnapshot(snapshot: SaveSnapshot): SaveSnapshot {
  const usedBaseNames = new Set<string>();
  const baseNameById = new Map<string, string>();
  let changed = false;

  const cleanBases = snapshot.bases.map((b, idx) => {
    const cleanName = sanitizeBaseCampName(b.name, idx, usedBaseNames);
    usedBaseNames.add(cleanName.toLowerCase());
    baseNameById.set(b.baseId, cleanName);
    const mapCoords =
      b.mapCoords ??
      (b.coordinates ? ueToPalworldMapCoords(b.coordinates.x, b.coordinates.y) : undefined);
    if (cleanName !== b.name || mapCoords !== b.mapCoords) {
      changed = true;
      return { ...b, name: cleanName, mapCoords };
    }
    return b;
  });

  const cleanPals = snapshot.pals.map((pal) => {
    if (pal.location.type !== 'base') return pal;
    const mappedName = pal.location.baseId ? baseNameById.get(pal.location.baseId) : undefined;
    const nextBaseName =
      mappedName ??
      (isPlaceholderBaseName(pal.location.baseName)
        ? sanitizeBaseCampName(pal.location.baseName, 0)
        : pal.location.baseName);
    const slotNum = pal.location.slot ?? 1;
    const nextLabel = nextBaseName
      ? `${nextBaseName} · ${formatSlotNumber(slotNum)}`
      : pal.location.label;
    if (nextBaseName !== pal.location.baseName || nextLabel !== pal.location.label) {
      changed = true;
      return {
        ...pal,
        location: {
          ...pal.location,
          baseName: nextBaseName,
          label: nextLabel,
        },
      };
    }
    return pal;
  });

  if (!changed) return snapshot;
  return { ...snapshot, bases: cleanBases, pals: cleanPals };
}

const STANDALONE_PLAYER_SAV_RE = /(^|[\\/])[0-9a-f]{32}\.sav$/i;

/**
 * Main entry point for parsing any supported upload:
 * - Single `Level.sav`
 * - Folder selection or `.zip` containing `Level.sav` + `Players/*.sav` + `*_dps.sav` + `GlobalPalStorage.sav`
 * - Standalone `GlobalPalStorage.sav`
 * - `.palcomp.json` snapshot or pre-converted `palworld-save-tools` JSON
 */
export async function parseSaveFiles(
  files: SaveInputFile[],
  onProgress?: ProgressCallback,
): Promise<SaveSnapshot> {
  if (files.length === 0) {
    throw new Error('Geen bestanden geselecteerd.');
  }

  onProgress?.(5, 'Bestanden inspecteren...');

  // Flatten .zip uploads via fflate
  const expanded: SaveInputFile[] = [];
  let wasZip = false;

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.zip')) {
      wasZip = true;
      onProgress?.(10, `ZIP-archief uitpakken: ${file.name}...`);
      const entries = unzipSync(file.data);
      for (const [entryPath, bytes] of Object.entries(entries)) {
        const lowerEntry = entryPath.toLowerCase();
        if (
          lowerEntry.endsWith('.sav') ||
          lowerEntry.endsWith('.json')
        ) {
          expanded.push({ name: entryPath, data: bytes });
        }
      }
    } else {
      expanded.push(file);
    }
  }

  // Check JSON import (.palcomp.json OR palworld-save-tools Level.sav.json)
  const jsonFile = expanded.find((f) => f.name.toLowerCase().endsWith('.json'));
  const levelFile = expanded.find((f) => /(^|[\\/])level\.sav$/i.test(f.name));
  const levelMetaFile = expanded.find((f) => /(^|[\\/])levelmeta\.sav$/i.test(f.name));
  const globalPalboxFile = expanded.find((f) => /globalpalstorage\.sav$/i.test(f.name));
  const playerSavFiles = expanded.filter(
    (f) =>
      (/players[\\/][^\\/]+(?<!_dps)\.sav$/i.test(f.name) ||
        STANDALONE_PLAYER_SAV_RE.test(f.name)) &&
      !/_dps\.sav$/i.test(f.name) &&
      !/(^|[\\/])(level|levelmeta|localdata|worldoption|globalpalstorage)\.sav$/i.test(f.name),
  );
  const dpsSavFiles = expanded.filter((f) => /_dps\.sav$/i.test(f.name));

  if (jsonFile && !levelFile && !globalPalboxFile) {
    onProgress?.(40, `JSON-bestand inlezen: ${jsonFile.name}...`);
    const text = new TextDecoder('utf-8').decode(jsonFile.data);
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(text) as unknown;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('JSON-root is geen geldig object.');
      }
      parsed = raw as Record<string, unknown>;
    } catch (err) {
      throw new Error(
        `Ongeldig JSON-bestand (${jsonFile.name}): ${err instanceof Error ? err.message : 'kon JSON niet parsen'}`,
      );
    }
    return parseJsonImport(parsed, jsonFile.name, onProgress);
  }

  if (!levelFile && globalPalboxFile) {
    return parseStandaloneGlobalPalbox(globalPalboxFile, onProgress);
  }

  // If user uploaded only a Players/<GUID>.sav without Level.sav, guide them clearly
  if (!levelFile && playerSavFiles.length > 0 && expanded.every((f) => playerSavFiles.includes(f) || dpsSavFiles.includes(f))) {
    throw new Error(
      'Je hebt alleen een spelerbestand (<GUID>.sav) geselecteerd zonder Level.sav. Selecteer Level.sav erbij (of kies de hele world-map) om al je Pals en bases uit te lezen.',
    );
  }

  // Fallback: if user picked a single .sav not named Level.sav
  const primarySav =
    levelFile ??
    expanded.find(
      (f) =>
        f.name.toLowerCase().endsWith('.sav') &&
        !playerSavFiles.includes(f) &&
        !dpsSavFiles.includes(f),
    );
  if (!primarySav) {
    throw new Error(
      'Geen geldig Level.sav, GlobalPalStorage.sav of JSON-bestand gevonden in de selectie.',
    );
  }

  onProgress?.(15, `Decompresseren van ${primarySav.name}...`);
  const { gvasBytes, compressionLabel } = await decompressPalworldSav(primarySav.data);

  onProgress?.(25, 'GVAS selectief scannen (zero-OOM skip-parsing)...');
  const rootProps = parseSelectiveLevelGvas(gvasBytes, onProgress);
  const worldSaveData = (rootProps.worldSaveData ?? rootProps) as PropertyDict;

  onProgress?.(84, 'Containers, Bases, Guilds en Spelers koppelen...');

  const warnings: string[] = [];

  // 0. Optional LevelMeta.sav for authentic in-game WorldName (never blocks Level.sav parsing)
  let worldName: string | undefined;
  if (levelMetaFile) {
    worldName = await parseLevelMetaWorldName(levelMetaFile.data);
  }
  const worldDirName = extractWorldDirName(primarySav.name);

  // 1. Parse optional Players/<GUID>.sav for exact Party, Palbox & Inventory ContainerIds
  const playerContainerMap = new Map<
    string,
    { palboxContainerId?: string; partyContainerId?: string; inventoryContainerIds: string[] }
  >();
  for (const pf of playerSavFiles) {
    try {
      const { gvasBytes: pGvas } = await decompressPalworldSav(pf.data);
      const pProps = parseFullSmallGvas(pGvas);
      const saveData = (pProps.SaveData ?? pProps) as PropertyDict;
      const uid = extractGuidField(saveData.PlayerUId) ?? extractUidFromFileName(pf.name);
      const palboxCid = extractNestedId(saveData.PalStorageContainerId);
      const partyCid = extractNestedId(saveData.OtomoCharacterContainerId);
      const invIds: string[] = [];
      const invInfo = saveData.InventoryInfo as PropertyDict | undefined;
      if (invInfo && typeof invInfo === 'object') {
        for (const key of ['CommonContainerId', 'EssentialContainerId', 'FoodEquipContainerId']) {
          const icid = extractNestedId(invInfo[key]);
          if (icid && !invIds.includes(icid)) invIds.push(icid);
        }
      }
      if (uid) {
        playerContainerMap.set(uid, {
          palboxContainerId: palboxCid,
          partyContainerId: partyCid,
          inventoryContainerIds: invIds,
        });
      }
    } catch {
      warnings.push(`Spelerbestand ${pf.name} kon niet worden uitgelezen (fallback actief).`);
    }
  }

  // 2. Parse CharacterContainerSaveData: ContainerId -> Map<InstanceId, SlotIndex>
  const instanceToSlot = new Map<string, { containerId: string; slotIndex: number; containerSize: number }>();
  const containerEntries = asMapEntries(worldSaveData.CharacterContainerSaveData);
  for (const entry of containerEntries) {
    const cid = extractNestedId(entry.key);
    if (!cid) continue;
    const valObj = entry.value as PropertyDict;
    const slots = Array.isArray(valObj?.Slots) ? (valObj.Slots as PropertyDict[]) : [];
    for (let idx = 0; idx < slots.length; idx++) {
      const slot = slots[idx];
      if (!slot) continue;
      const rawData = slot.RawData;
      if (rawData instanceof Uint8Array) {
        const decoded = decodeContainerSlotRawData(rawData);
        if (decoded) {
          instanceToSlot.set(decoded.instanceId, {
            containerId: cid,
            slotIndex: idx,
            containerSize: slots.length,
          });
        }
      }
    }
  }

  // 3. Parse GroupSaveDataMap (Guilds & player names)
  const guilds: ParsedGuild[] = [];
  const playerUidToGuild = new Map<string, { guildId: string; guildName: string; playerName: string }>();
  const groupEntries = asMapEntries(worldSaveData.GroupSaveDataMap);
  for (const entry of groupEntries) {
    const gid = typeof entry.key === 'string' ? entry.key : extractNestedId(entry.key);
    const valObj = entry.value as PropertyDict;
    const groupType = String(valObj?.GroupType ?? '');
    if (!gid || !groupType.includes('Guild')) continue;
    const raw = valObj?.RawData;
    if (raw instanceof Uint8Array) {
      const decoded = decodeGuildRawData(gid, raw);
      if (decoded) {
        guilds.push({
          guildId: decoded.guildId,
          guildName: decoded.guildName,
          playerUids: decoded.players.map((p) => p.playerUid),
          baseIds: decoded.baseIds,
          baseCampLevel: decoded.baseCampLevel,
        });
        for (const pl of decoded.players) {
          playerUidToGuild.set(pl.playerUid, {
            guildId: decoded.guildId,
            guildName: decoded.guildName,
            playerName: pl.playerName,
          });
        }
      }
    }
  }

  // 4. Parse BaseCampSaveData (sanitize placeholder names & cross-link Guild metadata)
  const guildById = new Map(guilds.map((g) => [g.guildId, g]));
  const baseIdToGuild = new Map<string, ParsedGuild>();
  for (const g of guilds) {
    for (const bid of g.baseIds) {
      baseIdToGuild.set(bid, g);
    }
  }

  const baseCamps: ParsedBaseCamp[] = [];
  const usedBaseNames = new Set<string>();
  const workerContainerToBase = new Map<string, ParsedBaseCamp>();
  const baseEntries = asMapEntries(worldSaveData.BaseCampSaveData);
  for (let bIdx = 0; bIdx < baseEntries.length; bIdx++) {
    const entry = baseEntries[bIdx]!;
    const bid = typeof entry.key === 'string' ? entry.key : extractNestedId(entry.key);
    if (!bid) continue;
    const valObj = entry.value as PropertyDict;
    const campRaw = valObj?.RawData instanceof Uint8Array ? valObj.RawData : undefined;
    const wdObj = valObj?.WorkerDirector as PropertyDict | undefined;
    const wdRaw = wdObj?.RawData instanceof Uint8Array ? wdObj.RawData : undefined;
    const decoded = decodeBaseCampRawData(bid, campRaw, wdRaw);
    const linkedGuild =
      (decoded.guildId ? guildById.get(decoded.guildId) : undefined) ?? baseIdToGuild.get(bid);
    const cleanName = sanitizeBaseCampName(decoded.name, baseCamps.length, usedBaseNames);
    usedBaseNames.add(cleanName.toLowerCase());
    const mapCoords = decoded.coordinates
      ? ueToPalworldMapCoords(decoded.coordinates.x, decoded.coordinates.y)
      : undefined;

    const baseCamp: ParsedBaseCamp = {
      baseId: decoded.baseId,
      name: cleanName,
      guildId: decoded.guildId ?? linkedGuild?.guildId,
      workerContainerId: decoded.workerContainerId,
      workerInstanceIds: [],
      detectedBreedingPens: 0,
      detectedRanches: 0,
      baseCampLevel: linkedGuild?.baseCampLevel,
      coordinates: decoded.coordinates,
      mapCoords,
    };
    baseCamps.push(baseCamp);
    if (decoded.workerContainerId) {
      workerContainerToBase.set(decoded.workerContainerId, baseCamp);
    }
  }

  // 5. Consume zero-OOM streaming MapObject detections (BreedFarms, Ranches, Incubators & Chests)
  const mapSummary = worldSaveData.DetectedMapObjects as StreamedMapObjectsSummary | undefined;
  const detectedFarms = Array.isArray(worldSaveData.DetectedBreedFarms)
    ? (worldSaveData.DetectedBreedFarms as DetectedMapBreedFarm[])
    : [];
  for (const farm of detectedFarms) {
    if (baseCamps.length > 0) {
      const campId = extractNestedId(farm.baseCampId);
      const targetBase = (campId ? baseCamps.find((b) => b.baseId === campId) : undefined) ?? baseCamps[0];
      if (targetBase) targetBase.detectedBreedingPens += 1;
    }
  }
  if (mapSummary) {
    for (const ranch of mapSummary.ranches) {
      const campId = extractNestedId(ranch.baseCampId);
      const targetBase = campId ? baseCamps.find((b) => b.baseId === campId) : undefined;
      if (targetBase) {
        targetBase.detectedRanches = (targetBase.detectedRanches ?? 0) + 1;
      }
    }
  }

  // 6. Parse CharacterSaveParameterMap
  const decodedChars: DecodedCharacterParam[] = [];
  const charEntries = asMapEntries(worldSaveData.CharacterSaveParameterMap);
  for (const entry of charEntries) {
    const keyObj = entry.key as PropertyDict;
    const valObj = entry.value as PropertyDict;
    const instanceId = extractGuidField(keyObj?.InstanceId);
    const playerUidKey = extractGuidField(keyObj?.PlayerUId);
    if (!instanceId) continue;

    const raw = valObj?.RawData;
    if (raw instanceof Uint8Array) {
      const dec = decodeCharacterRawData(instanceId, playerUidKey, raw);
      if (dec) decodedChars.push(dec);
    }
  }

  // Build player registry
  const playerMap = new Map<string, ParsedPlayer>();
  for (const ch of decodedChars) {
    if (!ch.isPlayer || !ch.playerUid) continue;
    const guildMeta = playerUidToGuild.get(ch.playerUid);
    const cMeta = playerContainerMap.get(ch.playerUid);
    playerMap.set(ch.playerUid, {
      playerUid: ch.playerUid,
      playerName: guildMeta?.playerName ?? ch.playerName ?? `Player ${ch.playerUid.slice(0, 6)}`,
      guildId: guildMeta?.guildId,
      guildName: guildMeta?.guildName,
      palboxContainerId: cMeta?.palboxContainerId,
      partyContainerId: cMeta?.partyContainerId,
      palCount: 0,
    });
  }
  for (const [uid, gMeta] of playerUidToGuild.entries()) {
    if (!playerMap.has(uid)) {
      const cMeta = playerContainerMap.get(uid);
      playerMap.set(uid, {
        playerUid: uid,
        playerName: gMeta.playerName,
        guildId: gMeta.guildId,
        guildName: gMeta.guildName,
        palboxContainerId: cMeta?.palboxContainerId,
        partyContainerId: cMeta?.partyContainerId,
        palCount: 0,
      });
    }
  }

  // Reverse lookups for container classification
  const partyContainerIds = new Set<string>();
  const palboxContainerIds = new Set<string>();
  for (const p of playerMap.values()) {
    if (p.partyContainerId) partyContainerIds.add(p.partyContainerId);
    if (p.palboxContainerId) palboxContainerIds.add(p.palboxContainerId);
  }

  // Link base-bound CharacterContainers (e.g. Viewing Cages / shared base Pal displays) to their base & guild
  const characterContainerToBase = new Map<string, ParsedBaseCamp>();
  if (mapSummary) {
    const baseByLowerId = new Map(baseCamps.map((b) => [b.baseId.toLowerCase(), b]));
    for (const obj of mapSummary.containers) {
      if (!obj.baseCampId || !obj.characterContainerIds?.length) continue;
      const camp = baseByLowerId.get(obj.baseCampId.toLowerCase());
      if (!camp) continue;
      for (const ccid of obj.characterContainerIds) {
        if (!workerContainerToBase.has(ccid)) {
          characterContainerToBase.set(ccid, camp);
        }
      }
    }
  }

  // Assemble ParsedPal[]
  const pals: ParsedPal[] = [];
  const seenInstanceIds = new Set<string>();
  for (const ch of decodedChars) {
    if (ch.isPlayer) continue;
    // Skip wild/unowned Pals that are not in any container or base
    const slotInfo = instanceToSlot.get(ch.instanceId);
    const cid = slotInfo?.containerId ?? ch.slotContainerId;
    const sIdx = slotInfo?.slotIndex ?? ch.slotIndex ?? 0;

    if (!ch.ownerPlayerUid && !cid) continue;

    const location = classifyPalLocation(
      cid,
      sIdx,
      slotInfo?.containerSize,
      workerContainerToBase,
      partyContainerIds,
      palboxContainerIds,
      characterContainerToBase,
    );

    if (location.type === 'base' && location.baseId) {
      const camp = baseCamps.find((b) => b.baseId === location.baseId);
      if (camp && !camp.workerInstanceIds.includes(ch.instanceId)) {
        camp.workerInstanceIds.push(ch.instanceId);
      }
    }

    const ownerInfo = ch.ownerPlayerUid ? playerMap.get(ch.ownerPlayerUid) : undefined;
    if (ownerInfo) ownerInfo.palCount += 1;

    seenInstanceIds.add(ch.instanceId);
    pals.push({
      instanceId: ch.instanceId,
      speciesId: ch.speciesId,
      nickname: ch.nickname,
      gender: ch.gender,
      level: ch.level,
      isAlpha: ch.isAlpha,
      isLucky: ch.isLucky,
      condenseRank: ch.condenseRank,
      workSpeedSoulRank: ch.workSpeedSoulRank,
      passives: ch.passives,
      ivs: ch.ivs,
      disabledWorks: ch.disabledWorks,
      appliedBooks: ch.appliedBooks,
      ownerPlayerUid: ch.ownerPlayerUid,
      ownerPlayerName: ownerInfo?.playerName,
      guildId:
        ownerInfo?.guildId ??
        ch.groupId ??
        (location.baseId ? baseCamps.find((b) => b.baseId === location.baseId)?.guildId : undefined),
      location,
    });
  }

  // 7. Parse optional Dimensional Pal Storage (*_dps.sav) & GlobalPalStorage.sav
  const multiDpsFiles = dpsSavFiles.length > 1;
  const showDpsOwnerLabel = multiDpsFiles || playerMap.size > 1;
  for (let dpsIdx = 0; dpsIdx < dpsSavFiles.length; dpsIdx++) {
    const dpsFile = dpsSavFiles[dpsIdx]!;
    try {
      const { gvasBytes: dpsGvas } = await decompressPalworldSav(dpsFile.data);
      const ownerFromFile = extractUidFromFileName(dpsFile.name);
      const ownerInfo = ownerFromFile ? playerMap.get(ownerFromFile) : undefined;
      const extraPals = parseSidecarStorageGvas(dpsGvas, 'dps', {
        fileKey: ownerFromFile ? `${ownerFromFile}-${dpsIdx}` : `file${dpsIdx}`,
        fallbackOwnerUid: ownerFromFile,
        fallbackOwnerName: ownerInfo?.playerName,
        fallbackGuildId: ownerInfo?.guildId,
        storageOwnerLabel: showDpsOwnerLabel && ownerInfo?.playerName ? ownerInfo.playerName : undefined,
        playerMap,
        seenInstanceIds,
      });
      for (const ep of extraPals) {
        const pOwner = ep.ownerPlayerUid ? playerMap.get(ep.ownerPlayerUid) : ownerInfo;
        if (pOwner) pOwner.palCount += 1;
        seenInstanceIds.add(ep.instanceId);
        pals.push(ep);
      }
    } catch (err) {
      const detail = err instanceof Error && err.message ? `: ${err.message}` : '.';
      warnings.push(`Dimensional Pal Storage (${dpsFile.name}) kon niet worden gelezen${detail}`);
    }
  }
  if (globalPalboxFile) {
    try {
      const { gvasBytes: globalGvas } = await decompressPalworldSav(globalPalboxFile.data);
      const extraPals = parseSidecarStorageGvas(globalGvas, 'global_palbox', {
        fileKey: 'global',
        playerMap,
        seenInstanceIds,
      });
      for (const ep of extraPals) {
        seenInstanceIds.add(ep.instanceId);
        pals.push(ep);
      }
    } catch {
      warnings.push(`GlobalPalStorage.sav kon niet worden gelezen.`);
    }
  }

  const players = Array.from(playerMap.values());
  const isDedicatedServer =
    players.length > 1 ||
    (players.length === 1 && players[0]?.playerUid !== SINGLEPLAYER_HOST_UID);

  // Reconcile player palCount & guildId consistently with base-workers and base Viewing Cages
  const baseCampGuildById = new Map(baseCamps.map((b) => [b.baseId, b.guildId]));
  for (const pal of pals) {
    if (!pal.ownerPlayerUid && (pal.location.type === 'base' || pal.location.type === 'viewing_cage')) {
      const baseGid = pal.location.baseId ? baseCampGuildById.get(pal.location.baseId) : undefined;
      if (!pal.guildId && baseGid) pal.guildId = baseGid;

      if (!isDedicatedServer && players.length === 1) {
        const solo = players[0]!;
        if (!pal.guildId && solo.guildId) pal.guildId = solo.guildId;
        solo.palCount += 1;
      } else if (pal.guildId) {
        const guildMembers = players.filter((pl) => pl.guildId === pal.guildId);
        if (guildMembers.length === 1) {
          guildMembers[0]!.palCount += 1;
        }
      }
    }
  }

  if (pals.length === 0) {
    warnings.push(
      'Geen bezeten Pals aangetroffen in deze save. Controleer of dit de juiste Level.sav is of test met de Demo Save.',
    );
  }

  // 8. Build Spoiler-Free Egg Overview & Ranch Passive Income Overview (100% client-side)
  const { eggsBySpecies, eggOverview, ranchOverview } = buildEggAndRanchOverviews({
    baseCamps,
    pals,
    players,
    playerContainerMap,
    mapSummary,
    guildExtraSaveDataMap: worldSaveData.GuildExtraSaveDataMap,
    streamedEggs: worldSaveData.StreamedDynamicEggs as DecodedDynamicEgg[] | undefined,
    streamedContainers: worldSaveData.StreamedItemContainers as StreamedItemContainerEntry[] | undefined,
  });

  onProgress?.(100, `Klaar! ${pals.length} Pals en ${baseCamps.length} bases geladen.`);

  return {
    version: 1,
    sourceType: wasZip ? 'world_zip' : 'level_sav',
    fileName: primarySav.name,
    ...(worldName ? { worldName } : {}),
    ...(worldDirName ? { worldDirName } : {}),
    importedAt: new Date().toISOString(),
    compressionDetected: compressionLabel,
    isDedicatedServer,
    players,
    guilds,
    bases: baseCamps,
    pals,
    eggsBySpecies,
    eggOverview,
    ranchOverview,
    warnings,
  };
}

function formatContainerLabel(mapObjectId: string, bucket: EggBucket): string {
  const low = mapObjectId.toLowerCase();
  if (low.includes('guildchest')) return 'Guild Chest';
  if (low.includes('multihatch') || (low.includes('large') && (low.includes('hatch') || low.includes('incubat')))) {
    return 'Large-Scale Incubator';
  }
  if (low.includes('electric') && (low.includes('hatch') || low.includes('incubat'))) {
    return 'Electric Egg Incubator';
  }
  if (bucket === 'incubator') return 'Egg Incubator';
  if (bucket === 'pen') return 'Breeding Pen';

  const chestNames: Record<string, string> = {
    ItemChest_01: 'Wooden Chest',
    ItemChest_02: 'Metal Chest',
    ItemChest_03: 'Refined Metal Chest',
    ItemChest_04: 'Advanced Chest',
    ItemChest_05: 'Hexolite Chest',
    CoolerBox: 'Cooler Box',
    Refrigerator: 'Refrigerator',
  };
  if (chestNames[mapObjectId]) return chestNames[mapObjectId]!;
  if (low.includes('chest') || low.includes('storage') || low.includes('box')) return 'Kist';
  return 'Opslag';
}

function formatBaseDisplayLabel(camp: ParsedBaseCamp): string {
  if (camp.mapCoords) {
    return `${camp.name} (${camp.mapCoords.x}, ${camp.mapCoords.y})`;
  }
  return camp.name;
}

function buildEggAndRanchOverviews(params: {
  baseCamps: ParsedBaseCamp[];
  pals: ParsedPal[];
  players: ParsedPlayer[];
  playerContainerMap: Map<string, { palboxContainerId?: string; partyContainerId?: string; inventoryContainerIds: string[] }>;
  mapSummary?: StreamedMapObjectsSummary;
  guildExtraSaveDataMap?: unknown;
  streamedEggs?: DecodedDynamicEgg[];
  streamedContainers?: StreamedItemContainerEntry[];
}): {
  eggsBySpecies: EggsBySpeciesMap;
  eggOverview: EggOverview;
  ranchOverview: RanchOverview;
} {
  const {
    baseCamps,
    pals,
    players,
    playerContainerMap,
    mapSummary,
    guildExtraSaveDataMap,
    streamedEggs,
    streamedContainers,
  } = params;

  const baseLabelById = new Map<string, string>(
    baseCamps.map((b) => [b.baseId.toLowerCase(), formatBaseDisplayLabel(b)]),
  );

  // Map containerId (lowercase) -> classification metadata
  const containerMeta = new Map<
    string,
    { bucket: EggBucket; containerLabel: string; baseLabel: string; isPlayerOwned: boolean }
  >();

  // 1. Player inventory containers
  const playerNameByUid = new Map(players.map((p) => [p.playerUid.toLowerCase(), p.playerName]));
  for (const [uid, cinfo] of playerContainerMap.entries()) {
    const pname = playerNameByUid.get(uid.toLowerCase()) ?? 'Speler';
    for (const icid of cinfo.inventoryContainerIds) {
      containerMeta.set(icid.toLowerCase(), {
        bucket: 'inventory',
        containerLabel: 'Eigen tas',
        baseLabel: pname,
        isPlayerOwned: true,
      });
    }
  }

  // 2. Guild Chest containers from GuildExtraSaveDataMap
  for (const entry of asMapEntries(guildExtraSaveDataMap)) {
    const valObj = entry.value as PropertyDict | undefined;
    const gs = valObj?.GuildItemStorage as PropertyDict | undefined;
    const raw = gs?.RawData;
    if (raw instanceof Uint8Array) {
      const gcid = decodeFirstGuidFromRawData(raw);
      if (gcid) {
        containerMeta.set(gcid.toLowerCase(), {
          bucket: 'chest',
          containerLabel: 'Guild Chest',
          baseLabel: 'Gedeeld (alle bases)',
          isPlayerOwned: true,
        });
      }
    }
  }

  // 3. Map objects: Incubators, Pen Eggs, Guild Chests, Base Chests
  let incubatorsTotal = 0;
  for (const obj of mapSummary?.containers ?? []) {
    const low = obj.mapObjectId.toLowerCase();
    const isIncubator = low.includes('hatch') || low.includes('incubat');
    const isPenEgg = obj.mapObjectId.startsWith('PalEgg_');
    const isGuildChest = low.includes('guildchest');
    const bidLower = obj.baseCampId?.toLowerCase();
    const hasKnownBase = Boolean(bidLower && baseLabelById.has(bidLower));

    let bucket: EggBucket;
    if (isIncubator) {
      bucket = 'incubator';
      incubatorsTotal += low.includes('multi') ? 10 : 1;
    } else if (isPenEgg) {
      bucket = 'pen';
    } else {
      bucket = 'chest';
    }

    const containerLabel = formatContainerLabel(obj.mapObjectId, bucket);
    const baseLabel = isGuildChest
      ? 'Gedeeld (alle bases)'
      : bidLower
        ? baseLabelById.get(bidLower) ?? 'Base'
        : 'Base';
    const isPlayerOwned = isGuildChest || hasKnownBase || isIncubator;

    for (const tcid of obj.itemContainerIds) {
      containerMeta.set(tcid.toLowerCase(), {
        bucket,
        containerLabel,
        baseLabel,
        isPlayerOwned,
      });
    }
  }

  // 4. Egg index from DynamicItemSaveData (100% spoiler-free!)
  const bredSpeciesByEggId = new Map<string, string>();
  const wildEggIds = new Set<string>();
  for (const egg of streamedEggs ?? []) {
    const lid = egg.localId.toLowerCase();
    if (egg.isWild || !egg.speciesId) {
      wildEggIds.add(lid);
    } else {
      const sp = resolveSpecies(egg.speciesId);
      bredSpeciesByEggId.set(lid, sp.id);
    }
  }

  const eggsBySpecies: EggsBySpeciesMap = {};
  const bredLocMap = new Map<string, BredEggLocation>();
  const wildLocMap = new Map<string, WildEggLocation>();
  const seenEggIds = new Set<string>();
  const itemStock: Record<string, number> = {};
  let incubatorsOccupied = 0;
  let bredTotal = 0;
  let wildTotal = 0;

  for (const cont of streamedContainers ?? []) {
    const meta = containerMeta.get(cont.containerId.toLowerCase());
    const isOwned = Boolean(meta?.isPlayerOwned);

    for (const sl of cont.slots) {
      if (isOwned && RANCH_STOCK_ITEM_IDS.has(sl.staticId) && sl.count > 0) {
        itemStock[sl.staticId] = (itemStock[sl.staticId] ?? 0) + sl.count;
      }

      const lid = sl.dynamicLocalId?.toLowerCase();
      if (!lid || seenEggIds.has(lid)) continue;

      if (bredSpeciesByEggId.has(lid)) {
        seenEggIds.add(lid);
        const speciesId = bredSpeciesByEggId.get(lid)!;
        const bucket: EggBucket = meta?.bucket ?? 'chest';
        const containerLabel = meta?.containerLabel ?? 'Kist';
        const baseLabel = meta?.baseLabel ?? 'Base';

        const counts: EggLocationCounts = eggsBySpecies[speciesId] ?? {
          pen: 0,
          incubator: 0,
          chest: 0,
          inventory: 0,
          total: 0,
        };
        counts[bucket] += 1;
        counts.total += 1;
        eggsBySpecies[speciesId] = counts;
        bredTotal += 1;
        if (bucket === 'incubator') incubatorsOccupied += 1;

        const key = `${speciesId}|${bucket}|${containerLabel}|${baseLabel}`;
        const prev = bredLocMap.get(key);
        if (prev) prev.count += 1;
        else bredLocMap.set(key, { speciesId, bucket, containerLabel, baseLabel, count: 1 });
      } else if (wildEggIds.has(lid) && isOwned && meta) {
        // Count wild eggs ONLY inside player/base storage (never uncollected world eggs)
        seenEggIds.add(lid);
        wildTotal += 1;
        if (meta.bucket === 'incubator') incubatorsOccupied += 1;
        const key = `${meta.bucket}|${meta.containerLabel}|${meta.baseLabel}`;
        const prev = wildLocMap.get(key);
        if (prev) prev.count += 1;
        else {
          wildLocMap.set(key, {
            bucket: meta.bucket,
            containerLabel: meta.containerLabel,
            baseLabel: meta.baseLabel,
            count: 1,
          });
        }
      }
    }
  }

  const bucketRank: Record<EggBucket, number> = { pen: 0, incubator: 1, chest: 2, inventory: 3 };
  const bredLocations = Array.from(bredLocMap.values()).sort(
    (a, b) =>
      a.speciesId.localeCompare(b.speciesId) ||
      bucketRank[a.bucket] - bucketRank[b.bucket] ||
      b.count - a.count ||
      a.containerLabel.localeCompare(b.containerLabel),
  );
  const wildLocations = Array.from(wildLocMap.values()).sort(
    (a, b) =>
      bucketRank[a.bucket] - bucketRank[b.bucket] ||
      b.count - a.count ||
      a.containerLabel.localeCompare(b.containerLabel),
  );

  // 5. Ranch Passive Income Overview per base
  const activeRanchByBase = new Map<string, ActiveRanchPalSnapshot[]>();
  for (const pal of pals) {
    if (pal.location.type !== 'base' || !pal.location.baseId) continue;
    const sp = resolveSpecies(pal.speciesId);
    const farmingLv = sp.workSuitabilities.farming ?? 0;
    if (farmingLv <= 0) continue;

    const offSet = new Set<WorkType>(pal.disabledWorks ?? []);
    const farmingDisabled = offSet.has('farming');
    const distractingWorksEnabled = (Object.keys(sp.workSuitabilities) as WorkType[]).filter(
      (wt) => wt !== 'farming' && (sp.workSuitabilities[wt] ?? 0) > 0 && !offSet.has(wt),
    );

    const bKey = pal.location.baseId.toLowerCase();
    const list = activeRanchByBase.get(bKey) ?? [];
    list.push({
      instanceId: pal.instanceId,
      speciesId: sp.id,
      level: pal.level,
      condenseRank: pal.condenseRank,
      passives: pal.passives,
      farmingLevel: farmingLv,
      farmingDisabled,
      distractingWorksEnabled,
    });
    activeRanchByBase.set(bKey, list);
  }

  let totalRanches = 0;
  const ranchBases: RanchBaseSnapshot[] = baseCamps.map((camp) => {
    const rcount = camp.detectedRanches ?? 0;
    totalRanches += rcount;
    const activeRanchPals = (activeRanchByBase.get(camp.baseId.toLowerCase()) ?? []).sort(
      (a, b) =>
        b.farmingLevel - a.farmingLevel ||
        b.condenseRank - a.condenseRank ||
        b.level - a.level ||
        a.speciesId.localeCompare(b.speciesId),
    );
    return {
      baseId: camp.baseId,
      baseLabel: formatBaseDisplayLabel(camp),
      ranchCount: rcount,
      ranchSlots: rcount * 4,
      activeRanchPals,
    };
  });
  ranchBases.sort(
    (a, b) =>
      b.ranchCount - a.ranchCount ||
      b.activeRanchPals.length - a.activeRanchPals.length ||
      a.baseLabel.localeCompare(b.baseLabel),
  );

  return {
    eggsBySpecies,
    eggOverview: {
      incubatorsTotal,
      incubatorsOccupied,
      bredTotal,
      bredLocations,
      wildEggs: {
        total: wildTotal,
        byLocation: wildLocations,
      },
    },
    ranchOverview: {
      totalRanches,
      totalRanchSlots: totalRanches * 4,
      bases: ranchBases,
      itemStock,
    },
  };
}

function classifyPalLocation(
  containerId: string | undefined,
  slotIndex: number,
  containerSize: number | undefined,
  workerContainerToBase: Map<string, ParsedBaseCamp>,
  partyContainerIds: Set<string>,
  palboxContainerIds: Set<string>,
  characterContainerToBase?: Map<string, ParsedBaseCamp>,
): PalLocation {
  if (containerId) {
    const camp = workerContainerToBase.get(containerId);
    if (camp) {
      return {
        type: 'base',
        baseId: camp.baseId,
        baseName: camp.name,
        slot: slotIndex + 1,
        containerId,
        label: `${camp.name} · ${formatSlotNumber(slotIndex + 1)}`,
      };
    }
    const cageCamp = characterContainerToBase?.get(containerId);
    if (cageCamp) {
      return {
        type: 'viewing_cage',
        baseId: cageCamp.baseId,
        baseName: cageCamp.name,
        slot: slotIndex + 1,
        containerId,
        label: `Cage (${cageCamp.name}) · ${formatSlotNumber(slotIndex + 1)}`,
      };
    }
    if (partyContainerIds.has(containerId) || (containerSize !== undefined && containerSize <= 5)) {
      return {
        type: 'party',
        slot: slotIndex + 1,
        containerId,
        label: `Party · ${formatSlotNumber(slotIndex + 1)}`,
      };
    }
    if (palboxContainerIds.has(containerId) || (containerSize !== undefined && containerSize >= 100)) {
      const page = Math.floor(slotIndex / PALBOX_SLOTS_PER_PAGE) + 1;
      const slot = (slotIndex % PALBOX_SLOTS_PER_PAGE) + 1;
      return {
        type: 'palbox',
        page,
        slot,
        containerId,
        label: formatPalboxCoordinate(page, slot),
      };
    }
    if (containerSize !== undefined && containerSize >= 35 && containerSize <= 50) {
      return {
        type: 'viewing_cage',
        slot: slotIndex + 1,
        containerId,
        label: `Cage · ${formatSlotNumber(slotIndex + 1)}`,
      };
    }
  }

  const page = Math.floor(slotIndex / PALBOX_SLOTS_PER_PAGE) + 1;
  const slot = (slotIndex % PALBOX_SLOTS_PER_PAGE) + 1;
  return {
    type: 'palbox',
    page,
    slot,
    containerId,
    label: formatPalboxCoordinate(page, slot),
  };
}

async function parseStandaloneGlobalPalbox(
  file: SaveInputFile,
  onProgress?: ProgressCallback,
): Promise<SaveSnapshot> {
  onProgress?.(20, `Uitpakken van ${file.name}...`);
  const { gvasBytes, compressionLabel } = await decompressPalworldSav(file.data);
  onProgress?.(60, 'Global Palbox Pals uitlezen...');
  const pals = parseSidecarStorageGvas(gvasBytes, 'global_palbox', { fileKey: 'global' });
  onProgress?.(100, `${pals.length} Global Palbox Pals geladen.`);

  return {
    version: 1,
    sourceType: 'global_palbox',
    fileName: file.name,
    importedAt: new Date().toISOString(),
    compressionDetected: compressionLabel,
    isDedicatedServer: false,
    players: [
      {
        playerUid: 'global-local',
        playerName: 'Global Palbox (Lokaal)',
        palCount: pals.length,
      },
    ],
    guilds: [],
    bases: [],
    pals,
    warnings: [
      'Alleen GlobalPalStorage.sav geladen: bestaande bases worden niet automatisch geïmporteerd. Gebruik de 1-klik Base Templates om direct je bases in te richten.',
    ],
  };
}

function extractSidecarSlotArray(val: unknown): PropertyDict[] {
  if (Array.isArray(val)) return val as PropertyDict[];
  if (val && typeof val === 'object') {
    const rec = val as PropertyDict;
    if (Array.isArray(rec.values)) return rec.values as PropertyDict[];
    for (const key of ['SaveParameterArray', 'Slots', 'PalDataArray', 'DataList']) {
      const candidate = rec[key];
      if (Array.isArray(candidate)) return candidate as PropertyDict[];
      if (
        candidate &&
        typeof candidate === 'object' &&
        Array.isArray((candidate as PropertyDict).values)
      ) {
        return (candidate as PropertyDict).values as PropertyDict[];
      }
    }
  }
  return [];
}

function parseSidecarStorageGvas(
  gvasBytes: Uint8Array,
  locationType: 'dps' | 'global_palbox',
  meta: {
    fileKey: string;
    fallbackOwnerUid?: string;
    fallbackOwnerName?: string;
    fallbackGuildId?: string;
    storageOwnerLabel?: string;
    playerMap?: Map<string, ParsedPlayer>;
    seenInstanceIds?: ReadonlySet<string>;
  },
): ParsedPal[] {
  const props = parseFullSmallGvas(gvasBytes);
  // Real Palworld `*_dps.sav` (Dimensional Pal Storage) stores up to 9,600 entries in `SaveParameterArray`
  // (at root or under `SaveData`), while `GlobalPalStorage.sav` uses `GlobalPalStorageData` / `SaveData` / `Slots`.
  const candidateContainers = [props.SaveData, props.GlobalPalStorageData, props];
  let slots: PropertyDict[] = [];
  for (const container of candidateContainers) {
    const found = extractSidecarSlotArray(container);
    if (found.length > 0) {
      slots = found;
      break;
    }
  }

  const prefix =
    locationType === 'dps'
      ? meta.storageOwnerLabel
        ? `DPS (${meta.storageOwnerLabel})`
        : 'DPS'
      : 'Global';
  const pals: ParsedPal[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || typeof slot !== 'object') continue;

    const individualIdObj =
      slot.IndividualId && typeof slot.IndividualId === 'object'
        ? (slot.IndividualId as PropertyDict)
        : undefined;
    const slotInstanceId =
      extractGuidField(individualIdObj?.InstanceId) ??
      extractGuidField(slot.InstanceId) ??
      extractNestedId(slot.CharacterId) ??
      `${locationType}-${meta.fileKey}-${i}`;
    const slotPlayerUid =
      extractGuidField(individualIdObj?.PlayerUId) ?? meta.fallbackOwnerUid;

    const saveParamField = slot.SaveParameter;
    const nestedSaveParam =
      saveParamField &&
      typeof saveParamField === 'object' &&
      !(saveParamField instanceof Uint8Array)
        ? (saveParamField as PropertyDict).SaveParameter
        : undefined;
    const rawField =
      slot.RawData ??
      (saveParamField && typeof saveParamField === 'object' && !(saveParamField instanceof Uint8Array)
        ? (saveParamField as PropertyDict).RawData
        : undefined) ??
      (nestedSaveParam &&
      typeof nestedSaveParam === 'object' &&
      !(nestedSaveParam instanceof Uint8Array)
        ? (nestedSaveParam as PropertyDict).RawData
        : undefined);

    let dec: DecodedCharacterParam | null = null;
    if (rawField instanceof Uint8Array) {
      dec = decodeCharacterRawData(slotInstanceId, slotPlayerUid, rawField);
    } else if (saveParamField instanceof Uint8Array) {
      dec = decodeCharacterRawData(slotInstanceId, slotPlayerUid, saveParamField);
    } else if (saveParamField && typeof saveParamField === 'object') {
      const spObj = saveParamField as PropertyDict;
      const innerSp =
        spObj.SaveParameter && typeof spObj.SaveParameter === 'object' && !(spObj.SaveParameter instanceof Uint8Array)
          ? (spObj.SaveParameter as PropertyDict)
          : spObj;
      dec = extractCharacterFromObject(slotInstanceId, slotPlayerUid, innerSp);
    } else if ('CharacterID' in slot) {
      dec = extractCharacterFromObject(slotInstanceId, slotPlayerUid, slot);
    }

    if (!dec || dec.isPlayer) continue;
    if (meta.seenInstanceIds?.has(dec.instanceId)) continue;

    const page = Math.floor(i / PALBOX_SLOTS_PER_PAGE) + 1;
    const slotNum = (i % PALBOX_SLOTS_PER_PAGE) + 1;
    const effectiveOwnerUid =
      normalizeGuid(dec.ownerPlayerUid) ?? normalizeGuid(slotPlayerUid) ?? meta.fallbackOwnerUid;
    const ownerInfo = effectiveOwnerUid ? meta.playerMap?.get(effectiveOwnerUid) : undefined;

    pals.push({
      instanceId: dec.instanceId,
      speciesId: dec.speciesId,
      nickname: dec.nickname,
      gender: dec.gender,
      level: dec.level,
      isAlpha: dec.isAlpha,
      isLucky: dec.isLucky,
      condenseRank: dec.condenseRank,
      workSpeedSoulRank: dec.workSpeedSoulRank,
      passives: dec.passives,
      ivs: dec.ivs,
      disabledWorks: dec.disabledWorks,
      appliedBooks: dec.appliedBooks,
      ownerPlayerUid: effectiveOwnerUid,
      ownerPlayerName: ownerInfo?.playerName ?? meta.fallbackOwnerName,
      guildId: dec.groupId ?? ownerInfo?.guildId ?? meta.fallbackGuildId,
      location: {
        type: locationType,
        page,
        slot: slotNum,
        label: `${prefix} ${formatPalboxCoordinate(page, slotNum)}`,
      },
    });
  }

  return pals;
}

/**
 * Accepts BOTH our portable `.palcomp.json` snapshots AND raw `palworld-save-tools` `Level.sav.json` exports!
 */
function parseJsonImport(
  json: Record<string, unknown>,
  fileName: string,
  onProgress?: ProgressCallback,
): SaveSnapshot {
  // Format A: Our own portable snapshot
  if (json.format === 'palforge-snapshot' && json.snapshot && typeof json.snapshot === 'object') {
    const snap = json.snapshot as Partial<SaveSnapshot>;
    if (!Array.isArray(snap.pals) || !Array.isArray(snap.bases)) {
      throw new Error('Ongeldige palforge-snapshot: pals/bases ontbreken.');
    }
    onProgress?.(100, 'Portable snapshot geladen.');
    return snap as SaveSnapshot;
  }
  if (Array.isArray(json.pals) && Array.isArray(json.bases) && typeof json.sourceType === 'string') {
    onProgress?.(100, 'Snapshot geladen.');
    return json as unknown as SaveSnapshot;
  }

  // Format B: palworld-save-tools `Level.sav.json`
  const props = (json.properties ?? json) as Record<string, unknown>;
  const worldWrap = (props.worldSaveData ?? props) as Record<string, unknown>;
  const worldVal = (worldWrap.value ?? worldWrap) as Record<string, unknown>;
  const charMapWrap = worldVal.CharacterSaveParameterMap as Record<string, unknown> | undefined;
  const charEntries = Array.isArray(charMapWrap?.value) ? (charMapWrap.value as Array<Record<string, unknown>>) : [];

  const pals: ParsedPal[] = [];
  const playerMap = new Map<string, ParsedPlayer>();
  let slotCounter = 0;

  for (const item of charEntries) {
    const keyObj = item.key as Record<string, unknown> | undefined;
    const valObj = item.value as Record<string, unknown> | undefined;
    const rawInstanceId = String((keyObj?.InstanceId as Record<string, unknown>)?.value ?? `pal-${slotCounter}`);
    const instanceId = normalizeGuid(rawInstanceId) ?? rawInstanceId;
    const rawPlayerUid = String((keyObj?.PlayerUId as Record<string, unknown>)?.value ?? '');
    const playerUid = normalizeGuid(rawPlayerUid) ?? rawPlayerUid;
    const rawData = (valObj?.RawData as Record<string, unknown>)?.value as Record<string, unknown> | undefined;
    const saveParam = ((rawData?.object as Record<string, unknown>)?.SaveParameter as Record<string, unknown>)?.value as
      | PropertyDict
      | undefined;

    if (!saveParam) continue;
    const dec = extractCharacterFromObject(instanceId, playerUid, saveParam);
    if (!dec) continue;

    if (dec.isPlayer && dec.playerUid) {
      const normUid = normalizeGuid(dec.playerUid) ?? dec.playerUid;
      playerMap.set(normUid, {
        playerUid: normUid,
        playerName: dec.playerName ?? 'Player',
        palCount: 0,
      });
    } else if (dec.ownerPlayerUid) {
      const normOwner = normalizeGuid(dec.ownerPlayerUid) ?? dec.ownerPlayerUid;
      const page = Math.floor(slotCounter / PALBOX_SLOTS_PER_PAGE) + 1;
      const slot = (slotCounter % PALBOX_SLOTS_PER_PAGE) + 1;
      slotCounter += 1;
      pals.push({
        instanceId: dec.instanceId,
        speciesId: dec.speciesId,
        nickname: dec.nickname,
        gender: dec.gender,
        level: dec.level,
        isAlpha: dec.isAlpha,
        isLucky: dec.isLucky,
        condenseRank: dec.condenseRank,
        workSpeedSoulRank: dec.workSpeedSoulRank,
        passives: dec.passives,
        appliedBooks: dec.appliedBooks,
        ownerPlayerUid: normOwner,
        location: {
          type: 'palbox',
          page,
          slot,
          label: formatPalboxCoordinate(page, slot),
        },
      });
    }
  }

  for (const pal of pals) {
    if (pal.ownerPlayerUid) {
      const pl = playerMap.get(pal.ownerPlayerUid);
      if (pl) {
        pl.palCount += 1;
        pal.ownerPlayerName = pl.playerName;
      }
    }
  }

  const players = Array.from(playerMap.values());
  onProgress?.(100, `JSON geladen: ${pals.length} Pals gevonden.`);

  return {
    version: 1,
    sourceType: 'json_import',
    fileName,
    importedAt: new Date().toISOString(),
    compressionDetected: 'JSON (palworld-save-tools)',
    isDedicatedServer: players.length > 1,
    players,
    guilds: [],
    bases: [],
    pals,
    warnings:
      pals.length === 0
        ? ['Geen Pals herkend in dit JSON-bestand. Controleer of het een Level.sav.json of .palcomp.json is.']
        : [],
  };
}

function asMapEntries(val: unknown): Array<{ key: unknown; value: unknown }> {
  return Array.isArray(val) ? (val as Array<{ key: unknown; value: unknown }>) : [];
}

function normalizeGuid(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  if (cleaned.length !== 32) return undefined;
  const formatted = `${cleaned.slice(0, 8)}-${cleaned.slice(8, 12)}-${cleaned.slice(12, 16)}-${cleaned.slice(16, 20)}-${cleaned.slice(20, 32)}`;
  return formatted === ZERO_GUID ? undefined : formatted;
}

function extractGuidField(val: unknown): string | undefined {
  if (typeof val === 'string') return normalizeGuid(val);
  if (val && typeof val === 'object' && 'ID' in (val as Record<string, unknown>)) {
    return extractGuidField((val as Record<string, unknown>).ID);
  }
  return undefined;
}

function extractNestedId(val: unknown): string | undefined {
  if (typeof val === 'string') return normalizeGuid(val);
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    return extractGuidField(rec.ID ?? rec.Id ?? rec.id ?? rec.value);
  }
  return undefined;
}

function extractUidFromFileName(fileName: string): string | undefined {
  // Always inspect only the basename so a 32-hex World directory ID
  // (e.g. `0C51224E4BA7D7F2D0DC34A3E4A3AF77/Players/<PlayerUID>_dps.sav`) never shadows the Player UID.
  const baseName = fileName.replace(/\\/g, '/').split('/').pop() ?? fileName;
  const m = baseName.match(/([0-9a-f]{32})/i);
  if (!m?.[1]) return undefined;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function extractWorldDirName(filePath: string): string | undefined {
  const normalized = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
  if (normalized.length < 2) return undefined;
  const dir = normalized[normalized.length - 2]?.trim();
  if (!dir || /^(players|backup|backups|savegames)$/i.test(dir)) return undefined;
  return dir;
}

/**
 * Extracts the player-chosen in-game `WorldName` from Palworld's small `LevelMeta.sav` file.
 * Returns undefined gracefully if missing, unreadable, or empty.
 */
export async function parseLevelMetaWorldName(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const { gvasBytes } = await decompressPalworldSav(bytes);
    const props = parseFullSmallGvas(gvasBytes);
    const saveData = (props.SaveData ?? props) as PropertyDict;
    const raw = saveData.WorldName ?? props.WorldName;
    if (typeof raw === 'string') {
      const cleaned = raw.trim();
      if (cleaned && cleaned.toLowerCase() !== 'none') return cleaned;
    }
  } catch {
    // Graceful fallback: LevelMeta.sav is optional metadata
  }
  return undefined;
}
