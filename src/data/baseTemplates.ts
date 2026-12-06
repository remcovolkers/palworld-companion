import type {
  BaseConfig,
  BaseRoleSlotConfig,
  BaseRoleType,
  BaseTemplateKey,
  ParsedBaseCamp,
  PassiveSkillDef,
  TraitProfile,
} from '../types/palworld';

export const DEFAULT_ROLE_PROFILES: Record<BaseRoleType, TraitProfile> = {
  mining: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  handiwork: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  kindling: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  watering: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  planting: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  gathering: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  lumbering: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  generating_electricity: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  medicine_production: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
    requireNocturnal: true,
    weightWorkSpeed: 1.0,
    weightMoveSpeed: 0,
    weightSanity: 0.15,
    weightCondense: 0.3,
  },
  transporting: {
    desiredTraits: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'MoveSpeed_up_1', 'Legend'],
    requireNocturnal: true,
    weightWorkSpeed: 0,
    weightMoveSpeed: 1.0,
    weightSanity: 0.1,
    weightCondense: 0.25,
  },
  cooling: {
    desiredTraits: ['PAL_FullStomach_Down_3', 'PAL_Sanity_Down_3', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_2'],
    requireNocturnal: true,
    weightWorkSpeed: 0.2,
    weightMoveSpeed: 0,
    weightSanity: 0.85,
    weightCondense: 0.2,
  },
  farming: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
    requireNocturnal: true,
    weightWorkSpeed: 0.45,
    weightMoveSpeed: 0,
    weightSanity: 0.3,
    weightCondense: 1.0,
  },
  ranch_specific: {
    desiredTraits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
    requireNocturnal: true,
    weightWorkSpeed: 0.45,
    weightMoveSpeed: 0,
    weightSanity: 0.3,
    weightCondense: 1.0,
  },
  breeding_pen: {
    desiredTraits: ['Philanthropist', 'Nocturnal', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_2'],
    requireNocturnal: true,
    weightWorkSpeed: 0,
    weightMoveSpeed: 0,
    weightSanity: 0.2,
    weightCondense: 0,
  },
  aura_support: {
    desiredTraits: ['PAL_Sanity_Down_3', 'PAL_FullStomach_Down_3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
    requireNocturnal: true,
    weightWorkSpeed: 0.35,
    weightMoveSpeed: 0,
    weightSanity: 0.8,
    weightCondense: 0.8,
  },
};

export type BaseModuleKey = 'self_food' | 'cake_ranch';

export interface BaseModuleRoleSpec {
  role: BaseRoleType;
  label: string;
  count: number;
  requiredSpeciesIds?: string[];
}

export interface BaseModuleDef {
  key: BaseModuleKey;
  title: string;
  subtitle: string;
  totalSlots: number;
  roles: BaseModuleRoleSpec[];
}

export interface BaseTraitPresetDef {
  id: string;
  label: string;
  description: string;
  traits: string[] | undefined;
}

/**
 * Specialist roles that keep their own Palworld-specific scoring profile
 * (Movement Speed for Transporting, 24/7 + SAN/Hunger for Cooling, etc.)
 * unless explicitly overridden on the individual role via `role.customTraits`.
 */
export const ROLE_SPECIFIC_TRAIT_EXEMPT_ROLES: ReadonlySet<BaseRoleType> = new Set<BaseRoleType>([
  'transporting',
  'cooling',
  'breeding_pen',
  'aura_support',
]);

export function usesBaseDefaultWorkTraits(role: BaseRoleType): boolean {
  return !ROLE_SPECIFIC_TRAIT_EXEMPT_ROLES.has(role);
}

/**
 * Single source of truth for desired traits on a base slot:
 * 1. Explicit per-role override (`roleCfg.customTraits`)
 * 2. Base-wide preference (`base.defaultWorkTraits`) for all work/production roles
 * 3. `undefined` -> falls back to `DEFAULT_ROLE_PROFILES[role].desiredTraits`
 */
export function resolveDesiredTraitsForSlot(
  base: Pick<BaseConfig, 'defaultWorkTraits'>,
  roleCfg: Pick<BaseRoleSlotConfig, 'role' | 'customTraits'>,
): string[] | undefined {
  if (roleCfg.customTraits && roleCfg.customTraits.length > 0) {
    return roleCfg.customTraits;
  }
  if (
    base.defaultWorkTraits &&
    base.defaultWorkTraits.length > 0 &&
    usesBaseDefaultWorkTraits(roleCfg.role)
  ) {
    return base.defaultWorkTraits;
  }
  return undefined;
}

/**
 * Resolves base-wide desired traits for a multi-skill requirement set on a free worker:
 * - If ALL required skills are specialist-exempt (e.g. only Transporting or Cooling), preserves role defaults.
 * - As soon as at least one production/farming skill is included, applies `base.defaultWorkTraits` if set.
 */
export function resolveDesiredTraitsForWorkSet(
  base: Pick<BaseConfig, 'defaultWorkTraits'>,
  workTypes: BaseRoleType[],
): string[] | undefined {
  if (!base.defaultWorkTraits || base.defaultWorkTraits.length === 0) return undefined;
  if (workTypes.length === 0) return undefined;
  const hasProductionRole = workTypes.some((wt) => usesBaseDefaultWorkTraits(wt));
  return hasProductionRole ? base.defaultWorkTraits : undefined;
}

export function getEffectiveRoleTraitSource(
  base: Pick<BaseConfig, 'defaultWorkTraits'>,
  roleCfg: Pick<BaseRoleSlotConfig, 'role' | 'customTraits'>,
): 'role_custom' | 'base_default' | 'role_profile' {
  if (roleCfg.customTraits && roleCfg.customTraits.length > 0) return 'role_custom';
  if (
    base.defaultWorkTraits &&
    base.defaultWorkTraits.length > 0 &&
    usesBaseDefaultWorkTraits(roleCfg.role)
  ) {
    return 'base_default';
  }
  return 'role_profile';
}

export const BASE_TRAIT_PRESETS: BaseTraitPresetDef[] = [
  {
    id: 'smart_default',
    label: 'Slim per rol',
    description: 'Standaard Palworld-profiel per rol',
    traits: undefined,
  },
  {
    id: 'midgame_surgery',
    label: 'Mid-game / Surgery',
    description: 'Artisan, Work Slave, Serious, Nocturnal',
    traits: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Nocturnal'],
  },
  {
    id: 'endgame_ws',
    label: 'Endgame Work Speed',
    description: 'Remarkable, Artisan, Work Slave, Serious',
    traits: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
  },
  {
    id: 'chill_san',
    label: 'Lage SAN / Chill',
    description: 'Artisan, Workaholic, Diet Lover, Nocturnal',
    traits: ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'],
  },
];

export function formatTraitEffectTag(def: PassiveSkillDef): string {
  const parts: string[] = [];
  if (def.workSpeedBonus > 0) parts.push(`+${Math.round(def.workSpeedBonus * 100)}% WS`);
  if (def.moveSpeedBonus > 0) parts.push(`+${Math.round(def.moveSpeedBonus * 100)}% SPD`);
  if (def.breedingSpeedBonus > 0) parts.push(`+${Math.round(def.breedingSpeedBonus * 100)}% Breed`);
  if (def.isNocturnal) parts.push('24/7');
  if (def.sanDrainReduction > 0) parts.push(`-${Math.round(def.sanDrainReduction * 100)}% SAN`);
  if (def.hungerReduction > 0) parts.push(`-${Math.round(def.hungerReduction * 100)}% Honger`);
  return parts.slice(0, 2).join(' · ');
}

export const BASE_MODULES: Record<BaseModuleKey, BaseModuleDef> = {
  self_food: {
    key: 'self_food',
    title: 'Eigen food productie',
    subtitle: 'Zelfvoorzienende Salad/Berry-loop (Planting, Watering, Gathering & Cooking)',
    totalSlots: 4,
    roles: [
      { role: 'planting', label: 'Planting · Food Crops', count: 1 },
      { role: 'watering', label: 'Watering · Food Crops', count: 1 },
      { role: 'gathering', label: 'Gathering · Food Harvest', count: 1 },
      { role: 'kindling', label: 'Kindling · Food Cooking', count: 1 },
    ],
  },
  cake_ranch: {
    key: 'cake_ranch',
    title: 'Cake & Ranch',
    subtitle: 'Melk (Mozzarina), Eieren (Chikipi) & Honing (Beegarde)',
    totalSlots: 3,
    roles: [
      { role: 'ranch_specific', label: 'Ranch · Milk (Mozzarina)', count: 1, requiredSpeciesIds: ['CowPal'] },
      { role: 'ranch_specific', label: 'Ranch · Eggs (Chikipi)', count: 1, requiredSpeciesIds: ['ChickenPal'] },
      { role: 'ranch_specific', label: 'Ranch · Honey (Beegarde)', count: 1, requiredSpeciesIds: ['SoldierBee'] },
    ],
  },
};

function matchesModuleSpec(existing: BaseRoleSlotConfig, spec: BaseModuleRoleSpec): boolean {
  if (existing.role !== spec.role) return false;
  if (spec.requiredSpeciesIds && spec.requiredSpeciesIds.length > 0) {
    if (!existing.requiredSpeciesIds || existing.requiredSpeciesIds.length === 0) return false;
    const reqSet = new Set(spec.requiredSpeciesIds.map((s) => s.toLowerCase()));
    return existing.requiredSpeciesIds.some((s) => reqSet.has(s.toLowerCase()));
  }
  return true;
}

export function getModuleStatus(
  existingRoles: BaseRoleSlotConfig[],
  moduleKey: BaseModuleKey,
): { active: boolean; missingSlots: number; missingSpecs: BaseModuleRoleSpec[] } {
  const def = BASE_MODULES[moduleKey];
  const missingSpecs = def.roles.filter(
    (spec) => !existingRoles.some((r) => r.count > 0 && matchesModuleSpec(r, spec)),
  );
  const missingSlots = missingSpecs.reduce((sum, s) => sum + s.count, 0);
  return {
    active: missingSpecs.length === 0,
    missingSlots,
    missingSpecs,
  };
}

/**
 * Idempotently merges a modular role preset into an existing base role list.
 * Existing roles matching a spec with count > 0 are left untouched (zero duplicates);
 * matching roles with count === 0 are reactivated to spec.count only if no active match exists;
 * missing specs are appended.
 */
export function mergeBaseModuleRoles(
  baseId: string,
  existingRoles: BaseRoleSlotConfig[],
  moduleKey: BaseModuleKey,
): BaseRoleSlotConfig[] {
  const def = BASE_MODULES[moduleKey];
  const nextRoles = existingRoles.map((r) => ({ ...r }));
  const stamp = Date.now();

  def.roles.forEach((spec, idx) => {
    // Already satisfied by an active role (count > 0) -> strictly idempotent no-op
    if (nextRoles.some((r) => r.count > 0 && matchesModuleSpec(r, spec))) {
      return;
    }

    const inactiveIdx = nextRoles.findIndex((r) => matchesModuleSpec(r, spec));
    if (inactiveIdx >= 0) {
      nextRoles[inactiveIdx] = { ...nextRoles[inactiveIdx]!, count: spec.count };
      return;
    }

    nextRoles.push({
      id: `${baseId}-${moduleKey}-${spec.role}-${idx}-${stamp}`,
      role: spec.role,
      label: spec.label,
      count: spec.count,
      ...(spec.requiredSpeciesIds ? { requiredSpeciesIds: [...spec.requiredSpeciesIds] } : {}),
      pinnedPalIds: {},
    });
  });

  return nextRoles;
}

export function createBaseFromTemplate(
  template: BaseTemplateKey,
  priority: number,
  customId?: string,
  linkedSaveBaseId?: string,
  defaultMaxSlots?: number,
): BaseConfig {
  const id = customId ?? `base-${template}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  switch (template) {
    case 'main_production':
      return {
        id,
        name: 'Main Production Base',
        template,
        linkedSaveBaseId,
        maxSlots: 15,
        breedingPens: 0,
        priority,
        roles: [
          { id: `${id}-handiwork`, role: 'handiwork', label: 'Handiwork · Production', count: 5, pinnedPalIds: {} },
          { id: `${id}-kindling`, role: 'kindling', label: 'Kindling · Smelting', count: 3, pinnedPalIds: {} },
          { id: `${id}-electric`, role: 'generating_electricity', label: 'Electricity · Power', count: 2, pinnedPalIds: {} },
          { id: `${id}-transport`, role: 'transporting', label: 'Transporting · Logistics', count: 3, pinnedPalIds: {} },
          { id: `${id}-cooling`, role: 'cooling', label: 'Cooling · Fridge/Crusher', count: 1, pinnedPalIds: {} },
          { id: `${id}-aura`, role: 'aura_support', label: 'SAN Aura Support', count: 1, requiredSpeciesIds: ['MushroomDragon_Dark', 'MushroomDragon'], pinnedPalIds: {} },
        ],
      };

    case 'mining':
      return {
        id,
        name: 'Mining Outpost',
        template,
        linkedSaveBaseId,
        maxSlots: 15,
        breedingPens: 0,
        priority,
        roles: [
          { id: `${id}-mining`, role: 'mining', label: 'Mining · Ore & Coal', count: 8, pinnedPalIds: {} },
          { id: `${id}-transport`, role: 'transporting', label: 'Transporting · Ore Hauling', count: 4, pinnedPalIds: {} },
          { id: `${id}-cooling`, role: 'cooling', label: 'Cooling · Food Box', count: 1, pinnedPalIds: {} },
          { id: `${id}-electric`, role: 'generating_electricity', label: 'Electricity · Oil/Power', count: 1, pinnedPalIds: {} },
          { id: `${id}-aura`, role: 'aura_support', label: 'SAN Aura Support', count: 1, requiredSpeciesIds: ['MushroomDragon_Dark', 'MushroomDragon'], pinnedPalIds: {} },
        ],
      };

    case 'farm_breed_ranch':
      return {
        id,
        name: 'Farm, Breed & Ranch',
        template,
        linkedSaveBaseId,
        maxSlots: 15,
        breedingPens: 2, // Reserves 4 slots for 2 Breeding Pens
        priority,
        roles: [
          { id: `${id}-milk`, role: 'ranch_specific', label: 'Ranch · Milk (Mozzarina)', count: 1, requiredSpeciesIds: ['CowPal'], pinnedPalIds: {} },
          { id: `${id}-egg`, role: 'ranch_specific', label: 'Ranch · Eggs (Chikipi)', count: 1, requiredSpeciesIds: ['ChickenPal'], pinnedPalIds: {} },
          { id: `${id}-honey`, role: 'ranch_specific', label: 'Ranch · Honey (Beegarde)', count: 1, requiredSpeciesIds: ['SoldierBee'], pinnedPalIds: {} },
          { id: `${id}-planting`, role: 'planting', label: 'Planting · Crops', count: 2, pinnedPalIds: {} },
          { id: `${id}-watering`, role: 'watering', label: 'Watering · Mill & Crops', count: 2, pinnedPalIds: {} },
          { id: `${id}-gathering`, role: 'gathering', label: 'Gathering · Harvest', count: 1, pinnedPalIds: {} },
          { id: `${id}-cooking`, role: 'kindling', label: 'Kindling · Cake Cooking', count: 1, pinnedPalIds: {} },
          { id: `${id}-cooling`, role: 'cooling', label: 'Cooling · Cake Fridge', count: 1, pinnedPalIds: {} },
          { id: `${id}-transport`, role: 'transporting', label: 'Transporting · Harvest', count: 1, pinnedPalIds: {} },
        ],
      };

    default:
      return {
        id,
        name: `Custom Base #${priority}`,
        template: 'custom',
        linkedSaveBaseId,
        maxSlots: Math.max(1, Math.min(50, defaultMaxSlots ?? 15)),
        breedingPens: 0,
        priority,
        roles: [],
      };
  }
}

/**
 * Creates a capacity-aware BaseConfig for an imported save base:
 * - Uses actual `baseCampLevel` (or worker count if higher) instead of hardcoded 15
 * - Omits species-locked `aura_support` (Shroomer) when the player owns none yet
 * - Scales role counts proportionally so `sum(roles) === availableWorkerSlots` (zero truncated roles)
 */
export function createScaledBaseForSaveCamp(
  saveBase: ParsedBaseCamp,
  priority: number,
  template: BaseTemplateKey,
  ownedSpeciesIds?: ReadonlySet<string>,
): BaseConfig {
  const cfg = createBaseFromTemplate(template, priority, `base-${saveBase.baseId}`, saveBase.baseId);
  cfg.name = saveBase.name;
  cfg.mapCoords = saveBase.mapCoords;

  const detectedPens = saveBase.detectedBreedingPens > 0 ? saveBase.detectedBreedingPens : cfg.breedingPens;
  // Don't default to 2 breeding pens on small early-game bases unless detected in save
  const effectiveMaxSlots = saveBase.baseCampLevel
    ? Math.max(1, Math.min(50, Math.max(saveBase.baseCampLevel, saveBase.workerInstanceIds.length)))
    : Math.max(15, Math.min(50, saveBase.workerInstanceIds.length));

  cfg.maxSlots = effectiveMaxSlots;
  cfg.breedingPens =
    saveBase.detectedBreedingPens > 0
      ? Math.min(Math.floor((effectiveMaxSlots - 1) / 2), detectedPens)
      : template === 'farm_breed_ranch' && effectiveMaxSlots >= 12
        ? cfg.breedingPens
        : 0;

  const availableWorkerSlots = Math.max(1, cfg.maxSlots - cfg.breedingPens * 2);

  // Drop species-locked SAN Aura Support if player owns neither Shroomer nor Shroomer Noct
  let roles: BaseRoleSlotConfig[] = cfg.roles;
  if (ownedSpeciesIds && ownedSpeciesIds.size > 0) {
    const filtered = roles.filter((r) => {
      if (r.role !== 'aura_support' || !r.requiredSpeciesIds?.length) return true;
      return r.requiredSpeciesIds.some((req) => ownedSpeciesIds.has(req.toLowerCase()));
    });
    if (filtered.length > 0) roles = filtered;
  }

  // Proportionally scale role slot counts to match availableWorkerSlots exactly (largest remainder)
  const totalBase = roles.reduce((sum, r) => sum + r.count, 0);
  if (totalBase !== availableWorkerSlots && roles.length > 0) {
    // If more roles than slots, keep the highest-weight roles
    const workingRoles =
      roles.length > availableWorkerSlots ? roles.slice(0, availableWorkerSlots) : roles;
    const workingSum = workingRoles.reduce((sum, r) => sum + r.count, 0);
    const remainingBudget = availableWorkerSlots - workingRoles.length; // Reserve >=1 slot per role

    const exactExtras = workingRoles.map((r) => (r.count / Math.max(1, workingSum)) * remainingBudget);
    const floorExtras = exactExtras.map((v) => Math.floor(v));
    let leftover = remainingBudget - floorExtras.reduce((a, b) => a + b, 0);

    const remainders = exactExtras
      .map((v, idx) => ({ idx, rem: v - floorExtras[idx]! }))
      .sort((a, b) => b.rem - a.rem);

    for (let i = 0; i < leftover && i < remainders.length; i++) {
      floorExtras[remainders[i]!.idx] = (floorExtras[remainders[i]!.idx] ?? 0) + 1;
    }

    roles = workingRoles.map((r, idx) => ({
      ...r,
      count: 1 + (floorExtras[idx] ?? 0),
    }));
  }

  cfg.roles = roles;
  return cfg;
}

export function getRoleProfileDescription(role: BaseRoleType): string {
  switch (role) {
    case 'transporting':
      return 'Movement Speed profiel (Work Speed telt niet)';
    case 'ranch_specific':
    case 'farming':
      return 'Condense ★-rank primair + Work Speed + 24/7';
    case 'cooling':
      return '24/7 uptime + lage SAN/honger (voorkomt bederf)';
    case 'breeding_pen':
      return 'Philanthropist + 24/7 (Work Speed telt niet)';
    case 'aura_support':
      return 'Base-aura support + SAN/honger stabiliteit';
    default:
      return 'Work Speed profiel + Suitability Lv + 24/7';
  }
}
