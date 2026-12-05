import { unzipSync } from 'fflate';
import { decompressPalworldSav } from './decompress';
import {
  parseFullSmallGvas,
  parseSelectiveLevelGvas,
  type DetectedMapBreedFarm,
  type PropertyDict,
} from './gvasReader';
import {
  decodeBaseCampRawData,
  decodeCharacterRawData,
  decodeContainerSlotRawData,
  decodeGuildRawData,
  DecodedCharacterParam,
  extractCharacterFromObject,
} from './rawDataDecoders';
import { ZERO_GUID } from './binaryReader';
import { ueToPalworldMapCoords } from '../utils/formatters';
import type {
  PalLocation,
  ParsedBaseCamp,
  ParsedGuild,
  ParsedPal,
  ParsedPlayer,
  SaveSnapshot,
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

  // 1. Parse optional Players/<GUID>.sav for exact Party & Palbox ContainerIds
  const playerContainerMap = new Map<
    string,
    { palboxContainerId?: string; partyContainerId?: string }
  >();
  for (const pf of playerSavFiles) {
    try {
      const { gvasBytes: pGvas } = await decompressPalworldSav(pf.data);
      const pProps = parseFullSmallGvas(pGvas);
      const saveData = (pProps.SaveData ?? pProps) as PropertyDict;
      const uid = extractGuidField(saveData.PlayerUId) ?? extractUidFromFileName(pf.name);
      const palboxCid = extractNestedId(saveData.PalStorageContainerId);
      const partyCid = extractNestedId(saveData.OtomoCharacterContainerId);
      if (uid) {
        playerContainerMap.set(uid, {
          palboxContainerId: palboxCid,
          partyContainerId: partyCid,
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
      baseCampLevel: linkedGuild?.baseCampLevel,
      coordinates: decoded.coordinates,
      mapCoords,
    };
    baseCamps.push(baseCamp);
    if (decoded.workerContainerId) {
      workerContainerToBase.set(decoded.workerContainerId, baseCamp);
    }
  }

  // 5. Consume zero-OOM streaming BreedFarm detections from MapObjectSaveData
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

  // Assemble ParsedPal[]
  const pals: ParsedPal[] = [];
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
    );

    if (location.type === 'base' && location.baseId) {
      const camp = baseCamps.find((b) => b.baseId === location.baseId);
      if (camp && !camp.workerInstanceIds.includes(ch.instanceId)) {
        camp.workerInstanceIds.push(ch.instanceId);
      }
    }

    const ownerInfo = ch.ownerPlayerUid ? playerMap.get(ch.ownerPlayerUid) : undefined;
    if (ownerInfo) ownerInfo.palCount += 1;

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
  for (let dpsIdx = 0; dpsIdx < dpsSavFiles.length; dpsIdx++) {
    const dpsFile = dpsSavFiles[dpsIdx]!;
    try {
      const { gvasBytes: dpsGvas } = await decompressPalworldSav(dpsFile.data);
      const ownerFromFile = extractUidFromFileName(dpsFile.name);
      const ownerInfo = ownerFromFile ? playerMap.get(ownerFromFile) : undefined;
      const extraPals = parseSidecarStorageGvas(dpsGvas, 'dps', {
        fileKey: ownerFromFile ?? `file${dpsIdx}`,
        fallbackOwnerUid: ownerFromFile,
        fallbackOwnerName: ownerInfo?.playerName,
        fallbackGuildId: ownerInfo?.guildId,
      });
      if (ownerInfo) ownerInfo.palCount += extraPals.length;
      pals.push(...extraPals);
    } catch {
      warnings.push(`Dimensional Pal Storage (${dpsFile.name}) kon niet worden gelezen.`);
    }
  }
  if (globalPalboxFile) {
    try {
      const { gvasBytes: globalGvas } = await decompressPalworldSav(globalPalboxFile.data);
      const extraPals = parseSidecarStorageGvas(globalGvas, 'global_palbox', {
        fileKey: 'global',
      });
      pals.push(...extraPals);
    } catch {
      warnings.push(`GlobalPalStorage.sav kon niet worden gelezen.`);
    }
  }

  const players = Array.from(playerMap.values());
  const isDedicatedServer =
    players.length > 1 ||
    (players.length === 1 && players[0]?.playerUid !== SINGLEPLAYER_HOST_UID);

  // Reconcile player palCount consistently with guild/singleplayer base-workers
  const baseCampGuildById = new Map(baseCamps.map((b) => [b.baseId, b.guildId]));
  for (const pal of pals) {
    if (!pal.ownerPlayerUid && pal.location.type === 'base') {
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

  onProgress?.(100, `Klaar! ${pals.length} Pals en ${baseCamps.length} bases geladen.`);

  return {
    version: 1,
    sourceType: wasZip ? 'world_zip' : 'level_sav',
    fileName: primarySav.name,
    importedAt: new Date().toISOString(),
    compressionDetected: compressionLabel,
    isDedicatedServer,
    players,
    guilds,
    bases: baseCamps,
    pals,
    warnings,
  };
}

function classifyPalLocation(
  containerId: string | undefined,
  slotIndex: number,
  containerSize: number | undefined,
  workerContainerToBase: Map<string, ParsedBaseCamp>,
  partyContainerIds: Set<string>,
  palboxContainerIds: Set<string>,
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

function parseSidecarStorageGvas(
  gvasBytes: Uint8Array,
  locationType: 'dps' | 'global_palbox',
  meta: {
    fileKey: string;
    fallbackOwnerUid?: string;
    fallbackOwnerName?: string;
    fallbackGuildId?: string;
  },
): ParsedPal[] {
  const props = parseFullSmallGvas(gvasBytes);
  const entries = (props.SaveData ?? props.GlobalPalStorageData ?? props) as PropertyDict;
  const slots = Array.isArray(entries?.Slots)
    ? (entries.Slots as PropertyDict[])
    : Array.isArray(props.Slots)
      ? (props.Slots as PropertyDict[])
      : [];

  const prefix = locationType === 'dps' ? 'DPS' : 'Global';
  const pals: ParsedPal[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot) continue;
    const raw = slot.RawData ?? slot.SaveParameter;
    const slotInstanceId =
      extractGuidField(slot.InstanceId) ??
      extractNestedId(slot.CharacterId) ??
      `${locationType}-${meta.fileKey}-${i}`;
    const dec =
      raw instanceof Uint8Array
        ? decodeCharacterRawData(slotInstanceId, meta.fallbackOwnerUid, raw)
        : raw && typeof raw === 'object'
          ? extractCharacterFromObject(slotInstanceId, meta.fallbackOwnerUid, raw as PropertyDict)
          : null;
    if (!dec || dec.isPlayer) continue;

    const page = Math.floor(i / PALBOX_SLOTS_PER_PAGE) + 1;
    const slotNum = (i % PALBOX_SLOTS_PER_PAGE) + 1;
    const effectiveOwnerUid = normalizeGuid(dec.ownerPlayerUid) ?? meta.fallbackOwnerUid;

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
      ownerPlayerUid: effectiveOwnerUid,
      ownerPlayerName: meta.fallbackOwnerName,
      guildId: dec.groupId ?? meta.fallbackGuildId,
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
  const m = fileName.match(/([0-9a-f]{32})/i);
  if (!m?.[1]) return undefined;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
