import rawPals from './pals.json';
import rawPassives from './passives.json';
import rawCombos from './breedingCombos.json';
import rawScaling from './workScaling.json';
import type {
  PalSpeciesDef,
  PassiveSkillDef,
  SurgeryConfig,
  UniqueBreedingCombo,
  WorkType,
} from '../types/palworld';

export interface WorkScalingConfig {
  workSuitabilityScale: Record<string, number>;
  transportStackSize: Record<string, number>;
  ranchCondenseMultiplier: Record<string, number>;
  palSoulCraftSpeedPerRank: number;
  maxPalSoulCraftRank: number;
  daytimeOnlyUptimeFactor: number;
  coolingDaytimePenaltyFactor: number;
}

export const WORK_SCALING = rawScaling as WorkScalingConfig;
export const ALL_SPECIES: PalSpeciesDef[] = rawPals as PalSpeciesDef[];
export const ALL_PASSIVES: PassiveSkillDef[] = rawPassives as PassiveSkillDef[];
export const UNIQUE_BREEDING_COMBOS: UniqueBreedingCombo[] = rawCombos.uniqueCombos as UniqueBreedingCombo[];
export const SELF_ONLY_SPECIES = new Set<string>(rawCombos.selfOnlySpecies as string[]);

const speciesById = new Map<string, PalSpeciesDef>();
const speciesByNormName = new Map<string, PalSpeciesDef>();

for (const sp of ALL_SPECIES) {
  speciesById.set(sp.id.toLowerCase(), sp);
  speciesByNormName.set(normalizeKey(sp.name), sp);
  if (SELF_ONLY_SPECIES.has(sp.id)) {
    sp.selfOnlyBreed = true;
  }
}

const passiveById = new Map<string, PassiveSkillDef>();
for (const p of ALL_PASSIVES) {
  passiveById.set(p.id.toLowerCase(), p);
  passiveById.set(normalizeKey(p.name), p);
  if (p.aliases) {
    for (const alias of p.aliases) {
      passiveById.set(alias.toLowerCase(), p);
      passiveById.set(normalizeKey(alias), p);
    }
  }
}

function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function prettifyId(rawId: string): string {
  return rawId
    .replace(/^PAL_/i, '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
}

export function resolveSpecies(speciesId: string): PalSpeciesDef {
  const exact = speciesById.get(speciesId.toLowerCase());
  if (exact) return exact;

  const byNorm = speciesByNormName.get(normalizeKey(speciesId));
  if (byNorm) return byNorm;

  return {
    id: speciesId,
    dexNo: '???',
    name: prettifyId(speciesId) || speciesId,
    elements: ['Neutral'],
    isDark: /_dark$|noct/i.test(speciesId),
    workSuitabilities: {},
    combiRank: 900,
    indexOrder: 9999,
    maleProbability: 50,
    transportSpeed: 450,
    isUnknownFallback: true,
  };
}

export function resolvePassive(passiveId: string): PassiveSkillDef {
  const exact = passiveById.get(passiveId.toLowerCase());
  if (exact) return exact;

  const byNorm = passiveById.get(normalizeKey(passiveId));
  if (byNorm) return byNorm;

  return {
    id: passiveId,
    name: prettifyId(passiveId) || passiveId,
    tier: 'white',
    workSpeedBonus: 0,
    moveSpeedBonus: 0,
    sanDrainReduction: 0,
    hungerReduction: 0,
    breedingSpeedBonus: 0,
    isNocturnal: false,
    surgerySource: 'breed_only',
    description: 'Onbekende passive uit nieuwere patch',
    isUnknownFallback: true,
  };
}

export function canonicalPassiveId(passiveId: string): string {
  return resolvePassive(passiveId).id;
}

export function isSurgeryImplantAvailable(passiveId: string, surgery: SurgeryConfig): boolean {
  if (!surgery.enabled) return false;
  const def = resolvePassive(passiveId);
  if (def.surgerySource === 'default') return true;
  if (def.surgerySource === 'vendor_bounty' || def.surgerySource === 'vendor_arena') {
    return surgery.unlockedVendorImplants.some(
      (id) => canonicalPassiveId(id) === def.id,
    );
  }
  return false;
}

export function getWorkSuitabilityScale(level: number): number {
  if (level <= 0) return 0;
  const clamped = Math.min(10, Math.max(1, Math.round(level)));
  return WORK_SCALING.workSuitabilityScale[String(clamped)] ?? clamped * 2;
}

export function getTransportStackSize(level: number): number {
  if (level <= 0) return 0;
  const clamped = Math.min(10, Math.max(1, Math.round(level)));
  return WORK_SCALING.transportStackSize[String(clamped)] ?? clamped * 5;
}

export function getRanchCondenseMultiplier(condenseRank: number): number {
  const clamped = Math.min(4, Math.max(0, Math.round(condenseRank)));
  return WORK_SCALING.ranchCondenseMultiplier[String(clamped)] ?? 1.0;
}

/**
 * Palworld Ranch compatibility rule:
 * Replacing a Rancher (e.g. Mozzarina -> Milk) with a different-drop Rancher (e.g. Depresso -> Venom Gland)
 * is NOT an upgrade — it's a totally different resource!
 * A candidate species is compatible ONLY if it is the same species OR produces ALL ranch drops
 * that the current species produces (e.g. Lamball [Wool] -> Melpaca [Wool], Dumud [Oil] -> Dumud Gild [Oil, Gold]).
 */
export function areRanchDropsCompatible(
  currentSpeciesId: string,
  candidateSpeciesId: string,
): boolean {
  const curSp = resolveSpecies(currentSpeciesId);
  const candSp = resolveSpecies(candidateSpeciesId);
  if (curSp.id.toLowerCase() === candSp.id.toLowerCase()) return true;

  const curDrops = curSp.ranchDrops ?? [];
  const candDrops = candSp.ranchDrops ?? [];
  if (curDrops.length === 0 || candDrops.length === 0) return false;

  const candSet = new Set(candDrops.map((d) => d.toLowerCase()));
  return curDrops.every((drop) => candSet.has(drop.toLowerCase()));
}

export function getRanchDropLabel(speciesId: string): string | undefined {
  const drops = resolveSpecies(speciesId).ranchDrops;
  if (!drops || drops.length === 0) return undefined;
  return drops.join(' / ');
}

export const WORK_TYPE_LABELS: Record<WorkType, string> = {
  kindling: 'Kindling',
  watering: 'Watering',
  planting: 'Planting',
  generating_electricity: 'Electricity',
  handiwork: 'Handiwork',
  gathering: 'Gathering',
  lumbering: 'Lumbering',
  mining: 'Mining',
  medicine_production: 'Medicine',
  cooling: 'Cooling',
  transporting: 'Transporting',
  farming: 'Ranching',
};

export const WORK_TYPE_SHORT_LABELS: Record<WorkType, string> = {
  kindling: 'Kindling',
  watering: 'Watering',
  planting: 'Planting',
  generating_electricity: 'Electric',
  handiwork: 'Handiwork',
  gathering: 'Gathering',
  lumbering: 'Lumbering',
  mining: 'Mining',
  medicine_production: 'Medicine',
  cooling: 'Cooling',
  transporting: 'Transport',
  farming: 'Ranch',
};
