import rawCatchZones from './catchZones.json';
import { resolveSpecies } from './registry';
import type { CatchSourceInfo, CatchZoneDef } from '../types/palworld';

interface RawCatchZonesPayload {
  gameVersion: string;
  source: string;
  zones: CatchZoneDef[];
}

const payload = rawCatchZones as RawCatchZonesPayload;

export const ALL_CATCH_ZONES: CatchZoneDef[] = payload.zones;

export const CATCH_ZONE_BY_ID = new Map<string, CatchZoneDef>(
  ALL_CATCH_ZONES.map((z) => [z.id, z]),
);

export interface CatchZonePreset {
  id: 'none' | 'up_to_20' | 'up_to_35' | 'up_to_50' | 'all';
  label: string;
  description: string;
  zoneIds: string[];
}

export const CATCH_ZONE_PRESETS: CatchZonePreset[] = [
  {
    id: 'none',
    label: 'Geen',
    description: 'Alleen eigen Palbox & Bases',
    zoneIds: [],
  },
  {
    id: 'up_to_20',
    label: 'Tot Lv 20',
    description: 'Startgebieden & lage eilanden',
    zoneIds: ALL_CATCH_ZONES.filter((z) => z.maxLevel <= 24).map((z) => z.id),
  },
  {
    id: 'up_to_35',
    label: 'Tot Lv 35',
    description: 'T/m Verdant Brook, Sanctuary 1 & Twilight Dunes',
    zoneIds: ALL_CATCH_ZONES.filter((z) => z.maxLevel <= 36).map((z) => z.id),
  },
  {
    id: 'up_to_50',
    label: 'Tot Lv 50',
    description: 'T/m Mount Obsidian, Dessicated Desert & Mid-Alphas',
    zoneIds: ALL_CATCH_ZONES.filter((z) => z.maxLevel <= 50).map((z) => z.id),
  },
  {
    id: 'all',
    label: 'Alle zones',
    description: 'Hele Palpagos + Sakurajima, Feybreak & World Tree',
    zoneIds: ALL_CATCH_ZONES.map((z) => z.id),
  },
];

export function sanitizeComfortableZoneIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && CATCH_ZONE_BY_ID.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

/**
 * Ranks catch friction (lower is easier to catch in-game):
 * wild spawns beat alpha bosses, 24/7 beats night/day-only, lower level beats higher level.
 */
function catchEntryEaseScore(info: CatchSourceInfo): number {
  const kindPenalty = info.kind === 'alpha' ? 1000 : 0;
  const timePenalty = info.availability === 'both' ? 0 : 120;
  return kindPenalty + timePenalty + info.minLevel;
}

/**
 * Builds a Map<speciesId, CatchSourceInfo> of the easiest catch location across all
 * user-selected comfortable zones. Returns an empty map immediately when zoneIds is empty.
 */
export function resolveCatchableSpeciesMap(zoneIds?: readonly string[]): Map<string, CatchSourceInfo> {
  const result = new Map<string, CatchSourceInfo>();
  if (!zoneIds || zoneIds.length === 0) return result;

  for (const zid of zoneIds) {
    const zone = CATCH_ZONE_BY_ID.get(zid);
    if (!zone) continue;

    for (const spEntry of zone.spawns) {
      const sp = resolveSpecies(spEntry.id);
      const info: CatchSourceInfo = {
        speciesId: sp.id,
        speciesName: sp.name,
        zoneId: zone.id,
        zoneName: zone.name,
        ...(spEntry.area ? { areaHint: spEntry.area } : {}),
        minLevel: spEntry.minLv,
        maxLevel: spEntry.maxLv,
        kind: spEntry.kind === 'alpha' ? 'alpha' : 'wild',
        availability: spEntry.av ?? 'both',
        ...(typeof spEntry.x === 'number' && typeof spEntry.y === 'number'
          ? { mapCoords: { x: spEntry.x, y: spEntry.y } }
          : {}),
      };

      const prev = result.get(sp.id);
      if (!prev || catchEntryEaseScore(info) < catchEntryEaseScore(prev)) {
        result.set(sp.id, info);
      }
    }
  }

  return result;
}
