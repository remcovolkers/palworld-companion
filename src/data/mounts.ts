import { canonicalPassiveId, resolveSpecies } from './registry';
import type { PalSpeciesDef, ParsedPal } from '../types/palworld';

export interface MountMeta {
  speed: number;
  sprint: number;
  tech: number;
  stamina: number;
  note?: string;
}

// Verified Palworld v1.0.5 Flying Mount speeds & Saddle Tech Levels
export const FLYING_MOUNTS: Record<string, MountMeta> = {
  JetDragon: { speed: 1700, sprint: 3300, tech: 70, stamina: 110, note: 'Endgame #1 raket' },
  BlueSkyDragon: { speed: 1400, sprint: 2800, tech: 77, stamina: 100, note: 'v1.0 World Tree' },
  GhostDragon: { speed: 1400, sprint: 2750, tech: 68, stamina: 130, note: '+4~6% speed per Dragon/Dark' },
  GhostDragon_Fire: { speed: 1400, sprint: 2750, tech: 76, stamina: 130 },
  DarkMechaDragon: { speed: 1700, sprint: 2700, tech: 66, stamina: 300, note: 'Raid Boss' },
  IceHorse: { speed: 1200, sprint: 1800, tech: 62, stamina: 300 },
  IceHorse_Dark: { speed: 1200, sprint: 1800, tech: 62, stamina: 300 },
  BlackGriffon: { speed: 1100, sprint: 1600, tech: 47, stamina: 250, note: 'Top mid-late vlieger' },
  MoonQueen: { speed: 1000, sprint: 1600, tech: 53, stamina: 300 },
  Horus: { speed: 1000, sprint: 1400, tech: 60, stamina: 230 },
  Horus_Water: { speed: 1000, sprint: 1400, tech: 60, stamina: 230 },
  SkyDragon: { speed: 900, sprint: 1400, tech: 38, stamina: 220 },
  SkyDragon_Grass: { speed: 900, sprint: 1400, tech: 45, stamina: 220 },
  ThiefBird: { speed: 950, sprint: 1350, tech: 72, stamina: 200 },
  RedArmorBird: { speed: 800, sprint: 1300, tech: 33, stamina: 150, note: 'Compact & snel op mid-level' },
  ThunderBird: { speed: 750, sprint: 1200, tech: 29, stamina: 160 },
  ThunderBird_Ice: { speed: 750, sprint: 1200, tech: 71, stamina: 160 },
  Suzaku: { speed: 850, sprint: 1100, tech: 43, stamina: 350 },
  Suzaku_Water: { speed: 850, sprint: 1100, tech: 44, stamina: 350 },
  HadesBird: { speed: 700, sprint: 1100, tech: 25, stamina: 170 },
  BlackMetalDragon: { speed: 700, sprint: 1100, tech: 39, stamina: 300 },
  HadesBird_Electric: { speed: 700, sprint: 1100, tech: 47, stamina: 170 },
  FairyDragon: { speed: 700, sprint: 1000, tech: 20, stamina: 130 },
  FairyDragon_Water: { speed: 700, sprint: 1000, tech: 32, stamina: 130 },
  BirdDragon: { speed: 700, sprint: 850, tech: 21, stamina: 150 },
  BirdDragon_Ice: { speed: 700, sprint: 850, tech: 22, stamina: 150 },
  HawkBird: { speed: 600, sprint: 750, tech: 15, stamina: 100 },
};

// Verified Palworld v1.0.5 Swimming Mount speeds & Saddle Tech Levels
export const SWIMMING_MOUNTS: Record<string, MountMeta> = {
  PoseidonOrca: { speed: 1800, sprint: 2000, tech: 64, stamina: 410, note: 'Endgame #1 zwemmer' },
  LotusDragon: { speed: 1600, sprint: 1900, tech: 72, stamina: 100 },
  WeaselDragon: { speed: 1350, sprint: 1890, tech: 11, stamina: 100, note: 'Verrassend snel op Lv. 11!' },
  Umihebi: { speed: 1080, sprint: 1800, tech: 40, stamina: 150, note: 'Top dash + Watering' },
  LazyDragon: { speed: 1170, sprint: 1800, tech: 45, stamina: 200 },
  FairyDragon_Water: { speed: 1134, sprint: 1440, tech: 32, stamina: 130 },
  Serpent: { speed: 900, sprint: 1440, tech: 16, stamina: 100, note: '0 zwem-stamina' },
  GhostAnglerfish: { speed: 1200, sprint: 1350, tech: 31, stamina: 320, note: 'Compact + Water/Dark speed-boost' },
  GhostAnglerfish_Fire: { speed: 1200, sprint: 1350, tech: 42, stamina: 320, note: 'Compact + hoge stamina' },
  KingSunfish: { speed: 1100, sprint: 1300, tech: 65, stamina: 220 },
  KingSunfish_Thunder: { speed: 1100, sprint: 1300, tech: 66, stamina: 220 },
  BlueDragon: { speed: 920, sprint: 1000, tech: 24, stamina: 160 },
  BlueDragon_Ice: { speed: 920, sprint: 1000, tech: 27, stamina: 160 },
  IceNarwhal: { speed: 850, sprint: 950, tech: 42, stamina: 200 },
  IceNarwhal_Fire: { speed: 850, sprint: 950, tech: 71, stamina: 200 },
  Suzaku_Water: { speed: 850, sprint: 850, tech: 44, stamina: 350 },
};

const MOVE_SPEED_PASSIVE_BONUS: Record<string, number> = {
  MoveSpeed_up_3: 0.30, // Swift
  MoveSpeed_up_2: 0.20, // Runner
  MoveSpeed_up_1: 0.10, // Nimble
  Legend: 0.15,         // Legend
};

export interface RankedOwnedMount {
  pal: ParsedPal;
  species: PalSpeciesDef;
  meta: MountMeta;
  speedBonusPct: number;
  effectiveSprint: number;
  effectiveCruise: number;
  matchedSpeedTraits: string[];
}

export interface UnownedMountTarget {
  species: PalSpeciesDef;
  meta: MountMeta;
}

export function getMoveSpeedBonus(passives: string[]): { bonusPct: number; matched: string[] } {
  let bonus = 0;
  const matched: string[] = [];
  const seen = new Set<string>();
  for (const pid of passives) {
    const cid = canonicalPassiveId(pid);
    if (seen.has(cid)) continue;
    const b = MOVE_SPEED_PASSIVE_BONUS[cid];
    if (b) {
      seen.add(cid);
      bonus += b;
      matched.push(cid);
    }
  }
  return { bonusPct: Math.round(bonus * 100), matched };
}

export function rankOwnedMounts(
  pals: ParsedPal[],
  table: Record<string, MountMeta>,
): RankedOwnedMount[] {
  const results: RankedOwnedMount[] = [];
  for (const pal of pals) {
    const sp = resolveSpecies(pal.speciesId);
    const meta = table[sp.id];
    if (!meta) continue;
    const { bonusPct, matched } = getMoveSpeedBonus(pal.passives);
    const mult = 1 + bonusPct / 100;
    results.push({
      pal,
      species: sp,
      meta,
      speedBonusPct: bonusPct,
      effectiveSprint: Math.round(meta.sprint * mult),
      effectiveCruise: Math.round(meta.speed * mult),
      matchedSpeedTraits: matched,
    });
  }
  return results.sort(
    (a, b) =>
      b.effectiveSprint - a.effectiveSprint ||
      b.effectiveCruise - a.effectiveCruise ||
      b.pal.level - a.pal.level,
  );
}

export function getTopMountUpgrades(
  ownedPals: ParsedPal[],
  table: Record<string, MountMeta>,
  limit = 6,
): UnownedMountTarget[] {
  const ownedIds = new Set(ownedPals.map((p) => resolveSpecies(p.speciesId).id));
  const bestOwnedBaseSprint = ownedPals.reduce((max, p) => {
    const m = table[resolveSpecies(p.speciesId).id];
    return m && m.sprint > max ? m.sprint : max;
  }, 0);

  return Object.entries(table)
    .filter(([id, meta]) => !ownedIds.has(id) && meta.sprint >= bestOwnedBaseSprint)
    .map(([id, meta]) => ({ species: resolveSpecies(id), meta }))
    .sort((a, b) => b.meta.sprint - a.meta.sprint || a.meta.tech - b.meta.tech)
    .slice(0, limit);
}
