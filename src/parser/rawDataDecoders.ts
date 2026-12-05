import { BinaryReader, ZERO_GUID } from './binaryReader';
import { readTaggedProperties, PropertyDict } from './gvasReader';
import type { Gender, WorkType } from '../types/palworld';

export interface DecodedCharacterParam {
  instanceId: string;
  isPlayer: boolean;
  playerUid?: string;
  playerName?: string;
  speciesId: string;
  nickname?: string;
  gender: Gender;
  level: number;
  isAlpha: boolean;
  isLucky: boolean;
  condenseRank: number;
  workSpeedSoulRank: number;
  passives: string[];
  appliedBooks: Partial<Record<WorkType, number>>;
  ownerPlayerUid?: string;
  groupId?: string;
  slotContainerId?: string;
  slotIndex?: number;
}

export interface DecodedContainerSlot {
  playerUid: string;
  instanceId: string;
}

export interface DecodedBaseCamp {
  baseId: string;
  name: string;
  guildId?: string;
  workerContainerId?: string;
  coordinates?: { x: number; y: number; z: number };
}

export interface DecodedGuild {
  guildId: string;
  guildName: string;
  baseIds: string[];
  baseCampLevel?: number;
  players: Array<{ playerUid: string; playerName: string }>;
}

const UE_WORK_TYPE_MAP: Record<string, WorkType> = {
  'EPalWorkSuitability::EmitFlame': 'kindling',
  'EPalWorkSuitability::Watering': 'watering',
  'EPalWorkSuitability::Seeding': 'planting',
  'EPalWorkSuitability::GenerateElectricity': 'generating_electricity',
  'EPalWorkSuitability::Handcraft': 'handiwork',
  'EPalWorkSuitability::Collection': 'gathering',
  'EPalWorkSuitability::Deforest': 'lumbering',
  'EPalWorkSuitability::Mining': 'mining',
  'EPalWorkSuitability::ProductMedicine': 'medicine_production',
  'EPalWorkSuitability::Cool': 'cooling',
  'EPalWorkSuitability::Transport': 'transporting',
  'EPalWorkSuitability::MonsterFarm': 'farming',
  EmitFlame: 'kindling',
  Watering: 'watering',
  Seeding: 'planting',
  GenerateElectricity: 'generating_electricity',
  Handcraft: 'handiwork',
  Collection: 'gathering',
  Deforest: 'lumbering',
  Mining: 'mining',
  ProductMedicine: 'medicine_production',
  Cool: 'cooling',
  Transport: 'transporting',
  MonsterFarm: 'farming',
};

export function mapUeWorkType(raw: string): WorkType | null {
  return UE_WORK_TYPE_MAP[raw] ?? null;
}

function parseGender(raw: unknown): Gender {
  if (typeof raw !== 'string') return 'Unknown';
  if (raw.includes('Female')) return 'Female';
  if (raw.includes('Male')) return 'Male';
  return 'Unknown';
}

function deepUnwrap(v: unknown, maxDepth = 4): unknown {
  let cur = v;
  for (let i = 0; i < maxDepth; i++) {
    if (cur && typeof cur === 'object' && !Array.isArray(cur) && !(cur instanceof Uint8Array) && 'value' in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>).value;
    } else {
      break;
    }
  }
  return cur;
}

function extractAppliedBooks(rawList: unknown): Partial<Record<WorkType, number>> {
  const books: Partial<Record<WorkType, number>> = {};
  if (!Array.isArray(rawList)) return books;

  for (const item of rawList) {
    const unwrappedItem = deepUnwrap(item);
    if (!unwrappedItem || typeof unwrappedItem !== 'object') continue;
    const obj = unwrappedItem as PropertyDict;
    const rawType = String(deepUnwrap(obj.WorkSuitability ?? obj.work_suitability) ?? '');
    const addRank = Number(deepUnwrap(obj.Rank ?? obj.rank) ?? 0);
    const mapped = mapUeWorkType(rawType);
    if (mapped && Number.isFinite(addRank) && addRank > 0) {
      books[mapped] = (books[mapped] ?? 0) + addRank;
    }
  }
  return books;
}

/**
 * Decodes CharacterSaveParameterMap value RawData bytes into a compact Pal or Player record.
 * Also reads the trailing 16-byte group_id (Guild GUID) stored after SaveParameter's 'None' terminator.
 */
export function decodeCharacterRawData(
  instanceId: string,
  playerUidFromKey: string | undefined,
  rawData: Uint8Array,
): DecodedCharacterParam | null {
  if (!rawData || rawData.length < 8) return null;
  try {
    const reader = new BinaryReader(rawData);
    const props = readTaggedProperties(reader);
    const saveParam = (props.SaveParameter ?? props) as PropertyDict;
    const decoded = extractCharacterFromObject(instanceId, playerUidFromKey, saveParam);
    if (decoded && !decoded.groupId && reader.remaining >= 20) {
      reader.skip(4); // unknown_bytes (4B)
      const gid = reader.readGuid();
      if (gid !== ZERO_GUID) {
        decoded.groupId = gid;
      }
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Shared extractor used for both binary GVAS RawData AND pre-converted JSON (`palworld-save-tools`).
 */
export function extractCharacterFromObject(
  instanceId: string,
  playerUidFromKey: string | undefined,
  rawObj: PropertyDict,
): DecodedCharacterParam | null {
  const unwrap = (v: unknown): unknown => deepUnwrap(v);

  const isPlayer = Boolean(unwrap(rawObj.IsPlayer));
  const rawCharId = String(unwrap(rawObj.CharacterID) ?? '');
  const nickname = String(unwrap(rawObj.NickName) ?? '').trim() || undefined;

  if (isPlayer) {
    return {
      instanceId,
      isPlayer: true,
      playerUid: playerUidFromKey && playerUidFromKey !== ZERO_GUID ? playerUidFromKey : instanceId,
      playerName: nickname ?? 'Player',
      speciesId: 'Player',
      gender: parseGender(unwrap(rawObj.Gender)),
      level: Math.max(1, Number(unwrap(rawObj.Level) ?? 1)),
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
    };
  }

  if (!rawCharId) return null;

  const isBossPrefix = rawCharId.startsWith('BOSS_') || rawCharId.startsWith('boss_');
  const speciesId = isBossPrefix ? rawCharId.slice(5) : rawCharId;
  const isLucky = Boolean(unwrap(rawObj.IsRarePal));

  // Palworld UE Rank is 1..5 -> 0..4 condense stars
  const rawRank = Number(unwrap(rawObj.Rank) ?? 1);
  const condenseRank = Math.max(0, Math.min(4, rawRank >= 1 ? rawRank - 1 : 0));

  const workSpeedSoulRank = Math.max(
    0,
    Math.min(20, Number(unwrap(rawObj.Rank_CraftSpeed) ?? 0)),
  );

  // Passive skills array
  const rawPassiveContainer = unwrap(rawObj.PassiveSkillList);
  let passives: string[] = [];
  if (Array.isArray(rawPassiveContainer)) {
    passives = rawPassiveContainer.map((p) => String(p)).filter(Boolean);
  } else if (
    rawPassiveContainer &&
    typeof rawPassiveContainer === 'object' &&
    Array.isArray((rawPassiveContainer as Record<string, unknown>).values)
  ) {
    passives = ((rawPassiveContainer as Record<string, unknown>).values as unknown[])
      .map((p) => String(p))
      .filter(Boolean);
  }

  // Applied Work Suitability Books
  const rawBooks =
    unwrap(rawObj.GotWorkSuitabilityAddRankList) ??
    unwrap(rawObj.WorkSuitabilityAddRankList) ??
    unwrap(rawObj.CraftSpeedAddRankList);
  const booksArray =
    rawBooks && typeof rawBooks === 'object' && Array.isArray((rawBooks as Record<string, unknown>).values)
      ? ((rawBooks as Record<string, unknown>).values as unknown[])
      : rawBooks;

  const ownerPlayerUidRaw = String(unwrap(rawObj.OwnerPlayerUId) ?? '');
  const ownerPlayerUid =
    ownerPlayerUidRaw && ownerPlayerUidRaw !== ZERO_GUID ? ownerPlayerUidRaw : undefined;

  // SlotID struct
  const slotIdStruct = unwrap(rawObj.SlotID) as PropertyDict | undefined;
  let slotContainerId: string | undefined;
  let slotIndex: number | undefined;
  if (slotIdStruct && typeof slotIdStruct === 'object') {
    const cidStruct = unwrap(slotIdStruct.ContainerId) as PropertyDict | string | undefined;
    if (typeof cidStruct === 'string') {
      slotContainerId = cidStruct;
    } else if (cidStruct && typeof cidStruct === 'object') {
      const idVal = unwrap(cidStruct.ID);
      if (typeof idVal === 'string' && idVal !== ZERO_GUID) slotContainerId = idVal;
    }
    const idxVal = unwrap(slotIdStruct.SlotIndex);
    if (typeof idxVal === 'number') slotIndex = idxVal;
  }

  return {
    instanceId,
    isPlayer: false,
    speciesId,
    nickname,
    gender: parseGender(unwrap(rawObj.Gender)),
    level: Math.max(1, Number(unwrap(rawObj.Level) ?? 1)),
    isAlpha: isBossPrefix && !isLucky,
    isLucky,
    condenseRank,
    workSpeedSoulRank,
    passives,
    appliedBooks: extractAppliedBooks(booksArray),
    ownerPlayerUid,
    slotContainerId,
    slotIndex,
  };
}

/**
 * Decodes CharacterContainerSaveData slot RawData (33 bytes: PlayerUId 16B + InstanceId 16B + PermissionTribeID 1B).
 */
export function decodeContainerSlotRawData(rawData: Uint8Array): DecodedContainerSlot | null {
  if (!rawData || rawData.length < 32) return null;
  try {
    const reader = new BinaryReader(rawData);
    const playerUid = reader.readGuid();
    const instanceId = reader.readGuid();
    if (instanceId === ZERO_GUID) return null;
    return { playerUid, instanceId };
  } catch {
    return null;
  }
}

/**
 * Decodes BaseCampSaveData RawData & WorkerDirector RawData.
 */
export function decodeBaseCampRawData(
  baseId: string,
  campRaw: Uint8Array | undefined,
  workerDirectorRaw: Uint8Array | undefined,
): DecodedBaseCamp {
  let name = `Base ${baseId.slice(0, 6)}`;
  let guildId: string | undefined;
  let coordinates: { x: number; y: number; z: number } | undefined;
  let workerContainerId: string | undefined;

  if (campRaw && campRaw.length >= 20) {
    try {
      const r = new BinaryReader(campRaw);
      r.readGuid(); // id
      const parsedName = r.readFString().trim();
      if (parsedName) name = parsedName;
      r.skip(1); // state byte
      // Transform: rotation (4 * float64 = 32B), translation (3 * float64 = 24B), scale (3 * float64 = 24B)
      if (r.remaining >= 80) {
        r.skip(32);
        coordinates = {
          x: Math.round(r.readFloat64()),
          y: Math.round(r.readFloat64()),
          z: Math.round(r.readFloat64()),
        };
        r.skip(24);
        if (r.remaining >= 4 + 16) {
          r.skip(4); // area_range float32
          const gid = r.readGuid();
          if (gid !== ZERO_GUID) guildId = gid;
        }
      }
    } catch {
      // Keep graceful fallback name
    }
  }

  if (workerDirectorRaw && workerDirectorRaw.length >= 16) {
    try {
      const r = new BinaryReader(workerDirectorRaw);
      // Palworld WorkerDirector RawData ends with container_id (16B GUID)
      // Layout: id(16B) + spawn_transform(80B) + order(1B) + battle(1B) + container_id(16B)
      if (workerDirectorRaw.length >= 114) {
        r.seek(16 + 80 + 2);
        const cid = r.readGuid();
        if (cid !== ZERO_GUID) workerContainerId = cid;
      } else {
        // Fallback: last 16 bytes
        r.seek(workerDirectorRaw.length - 16);
        const cid = r.readGuid();
        if (cid !== ZERO_GUID) workerContainerId = cid;
      }
    } catch {
      // Ignore malformed worker director
    }
  }

  return { baseId, name, guildId, workerContainerId, coordinates };
}

const UTF8_DECODER = new TextDecoder('utf-8');
const UTF16_DECODER = new TextDecoder('utf-16le');

/**
 * Validates and reads a strict UE FString without throwing or returning garbage binary strings.
 */
function tryReadSafeFString(r: BinaryReader, maxChars = 128): string | null {
  if (r.remaining < 4) return null;
  const saved = r.offset;
  const rawLen = r.readInt32();
  if (rawLen === 0) return '';

  if (rawLen > 0) {
    if (rawLen > maxChars + 1 || rawLen > r.remaining) {
      r.seek(saved);
      return null;
    }
    const bytes = r.readBytes(rawLen);
    if (bytes[rawLen - 1] !== 0) {
      r.seek(saved);
      return null;
    }
    const body = bytes.subarray(0, rawLen - 1);
    // Reject control characters (except tab) that indicate misaligned binary reads
    for (let i = 0; i < body.length; i++) {
      const b = body[i]!;
      if (b < 0x20 && b !== 0x09) {
        r.seek(saved);
        return null;
      }
    }
    return UTF8_DECODER.decode(body);
  }

  // UTF-16LE negative length
  const charCount = -rawLen;
  const byteLen = charCount * 2;
  if (charCount > maxChars + 1 || byteLen > r.remaining) {
    r.seek(saved);
    return null;
  }
  const bytes = r.readBytes(byteLen);
  if (bytes[byteLen - 2] !== 0 || bytes[byteLen - 1] !== 0) {
    r.seek(saved);
    return null;
  }
  const decoded = UTF16_DECODER.decode(bytes.subarray(0, byteLen - 2));
  for (let i = 0; i < decoded.length; i++) {
    const code = decoded.charCodeAt(i);
    if (code < 0x20 && code !== 0x09) {
      r.seek(saved);
      return null;
    }
  }
  return decoded;
}

interface ScannedAdminPlayers {
  players: Array<{ playerUid: string; playerName: string }>;
  score: number;
}

/**
 * Scans the variable v0.2–v1.0.5 tail after `last_guild_name_modifier_player_uid` to locate
 * `admin_player_uid` (16B) + `players` (`u32 count * [playerUid 16B, lastOnline i64, playerName FString]`).
 * Supports both zero-trailing legacy format (v0.2–v0.5) and Palworld v0.6+/v1.0.5 guild-rank extensions.
 */
function scanGuildAdminAndPlayers(raw: Uint8Array, startOffset: number): ScannedAdminPlayers | null {
  let best: ScannedAdminPlayers | null = null;
  const maxStart = raw.length - 20;

  for (let pos = startOffset; pos <= maxStart; pos++) {
    const r = new BinaryReader(raw);
    r.seek(pos);

    const adminUid = r.readGuid();
    if (adminUid === ZERO_GUID) continue;
    const playerCount = r.readUint32();
    if (playerCount > 128) continue;

    // Try both player entry layouts: standard (0 extra bytes) and v1.0 rank-byte (1 extra byte after name)
    const extraByteModes = playerCount <= 1 ? [0] : [0, 1];
    for (const extraByte of extraByteModes) {
      const pr = new BinaryReader(raw);
      pr.seek(r.offset);
      const players: Array<{ playerUid: string; playerName: string }> = [];
      let valid = true;

      for (let i = 0; i < playerCount; i++) {
        if (pr.remaining < 28) {
          valid = false;
          break;
        }
        const playerUid = pr.readGuid();
        if (playerUid === ZERO_GUID) {
          valid = false;
          break;
        }
        pr.skip(8); // last_online_real_time (i64)
        const rawName = tryReadSafeFString(pr, 96);
        if (rawName === null || rawName.trim().length === 0) {
          valid = false;
          break;
        }
        if (extraByte > 0) {
          if (pr.remaining < extraByte) {
            valid = false;
            break;
          }
          pr.skip(extraByte);
        }
        players.push({ playerUid, playerName: rawName.trim() });
      }

      if (!valid) continue;
      // Trailing bytes should be reasonable (0 for legacy, ~20-180B for v1.0 guild rank permissions)
      if (pr.remaining > 512) continue;

      let score = 0;
      const adminInPlayers = players.some((p) => p.playerUid === adminUid);
      if (playerCount > 0 && adminInPlayers) score += 120;
      else if (playerCount === 0 && pr.remaining === 0) score += 60;
      else if (playerCount === 0) continue;

      if (pr.remaining === 0) score += 40;
      else if (pr.remaining <= 160) score += 20;

      // Prefer earlier match (delta 0 for legacy, smallest header gap for v1.0)
      if (pos === startOffset) score += 15;
      else score -= Math.min(20, Math.floor((pos - startOffset) / 8));

      if (!best || score > best.score) {
        best = { players, score };
      }
    }
  }

  return best;
}

interface GuildTailCandidate {
  guildName: string;
  baseIds: string[];
  baseCampLevel?: number;
  players: Array<{ playerUid: string; playerName: string }>;
  score: number;
}

function tryParseGuildTail(
  raw: Uint8Array,
  tailOffset: number,
  fallbackName: string,
  variant: 'modern_v1' | 'legacy',
): GuildTailCandidate | null {
  try {
    const r = new BinaryReader(raw);
    r.seek(tailOffset);

    if (variant === 'modern_v1') {
      if (r.remaining < 4) return null;
      r.skip(4); // leading_bytes added in Palworld v0.5+/v1.0
    }

    if (r.remaining < 4) return null;
    const baseCount = r.readUint32();
    if (baseCount > 500 || r.remaining < baseCount * 16) return null;

    const baseIds: string[] = [];
    for (let i = 0; i < baseCount; i++) {
      const bid = r.readGuid();
      if (bid === ZERO_GUID) return null;
      baseIds.push(bid);
    }

    let score = 10 + (baseCount > 0 ? 15 : 0);
    let baseCampLevel: number | undefined;

    if (variant === 'modern_v1') {
      if (r.remaining < 12) return null;
      r.skip(4); // unknown_bytes (4B) before base_camp_level
    }

    if (r.remaining >= 8) {
      const lvl = r.readInt32();
      if (lvl < 0 || lvl > 100) return null;
      if (lvl >= 1 && lvl <= 50) {
        baseCampLevel = lvl;
        score += 35;
      }

      const pointCount = r.readUint32();
      if (pointCount > 500 || r.remaining < pointCount * 16) return null;
      if (pointCount === baseCount) score += 25;
      r.skip(pointCount * 16);
    }

    let finalName = fallbackName;
    let players: Array<{ playerUid: string; playerName: string }> = [];

    if (r.remaining >= 20) {
      const displayGuildName = tryReadSafeFString(r, 128);
      if (displayGuildName === null) return null;
      if (displayGuildName.trim()) {
        finalName = displayGuildName.trim();
        score += 20;
      }
      if (r.remaining < 16) return null;
      r.skip(16); // last_guild_name_modifier_player_uid

      const scanned = scanGuildAdminAndPlayers(raw, r.offset);
      if (scanned) {
        players = scanned.players;
        score += scanned.score;
      } else if (r.remaining >= 20) {
        // Legacy fallback without strict admin-in-players match
        r.skip(16); // admin_player_uid
        const pCount = r.readUint32();
        if (pCount <= 200) {
          for (let i = 0; i < pCount && r.remaining >= 28; i++) {
            const pUid = r.readGuid();
            r.skip(8);
            const pName = tryReadSafeFString(r, 96);
            if (pName === null) break;
            players.push({
              playerUid: pUid,
              playerName: pName.trim() || `Player ${pUid.slice(0, 6)}`,
            });
          }
        }
      }
    }

    return { guildName: finalName, baseIds, baseCampLevel, players, score };
  } catch {
    return null;
  }
}

/**
 * Decodes GroupSaveDataMap Guild RawData across Palworld v0.2–v1.0.5 using dual-format scoring.
 */
export function decodeGuildRawData(guildId: string, raw: Uint8Array): DecodedGuild | null {
  if (!raw || raw.length < 24) return null;
  try {
    const r = new BinaryReader(raw);
    r.readGuid(); // group_id
    const rawGroupName = r.readFString().trim();
    const fallbackName = rawGroupName || `Guild ${guildId.slice(0, 6)}`;

    // individual_character_handle_ids: count (u32) * (guid 16B + instance_id 16B)
    const handleCount = r.readUint32();
    if (handleCount > 50_000 || r.remaining < handleCount * 32 + 1) {
      return { guildId, guildName: fallbackName, baseIds: [], players: [] };
    }
    r.skip(handleCount * 32);

    // org_type (1B)
    r.skip(1);
    const tailOffset = r.offset;

    const modern = tryParseGuildTail(raw, tailOffset, fallbackName, 'modern_v1');
    const legacy = tryParseGuildTail(raw, tailOffset, fallbackName, 'legacy');

    const winner =
      modern && legacy
        ? modern.score >= legacy.score
          ? modern
          : legacy
        : modern ?? legacy;

    if (!winner) {
      return { guildId, guildName: fallbackName, baseIds: [], players: [] };
    }

    return {
      guildId,
      guildName: winner.guildName,
      baseIds: winner.baseIds,
      baseCampLevel: winner.baseCampLevel,
      players: winner.players,
    };
  } catch {
    return null;
  }
}
