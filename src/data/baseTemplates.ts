import type {
  BaseConfig,
  BaseRoleSlotConfig,
  BaseRoleType,
  BaseTemplateKey,
  ParsedBaseCamp,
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

export function createBaseFromTemplate(
  template: BaseTemplateKey,
  priority: number,
  customId?: string,
  linkedSaveBaseId?: string,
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
        maxSlots: 15,
        breedingPens: 0,
        priority,
        roles: [
          { id: `${id}-mining`, role: 'mining', label: 'Mining', count: 4, pinnedPalIds: {} },
          { id: `${id}-handiwork`, role: 'handiwork', label: 'Handiwork', count: 4, pinnedPalIds: {} },
          { id: `${id}-transport`, role: 'transporting', label: 'Transporting', count: 3, pinnedPalIds: {} },
        ],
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
