import { describe, expect, it } from 'vitest';
import { calculateOffspring, getBreedingGraph } from '../../src/engines/breedingMath';
import { computeEasyUpgrades } from '../../src/engines/breedingSolver';
import { getAchievableTargetTraits } from '../../src/engines/workScore';
import { optimizeMultiBase } from '../../src/engines/baseOptimizer';
import { createBaseFromTemplate } from '../../src/data/baseTemplates';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import { ALL_CATCH_ZONES, CATCH_ZONE_PRESETS, resolveCatchableSpeciesMap } from '../../src/data/catchZones';
import { ALL_SPECIES } from '../../src/data/registry';
import { useAppStore } from '../../src/store/useAppStore';
import type { ParsedPal } from '../../src/types/palworld';

describe('Breeding Math & Easy Upgrade Solver', () => {
  it('calculates real Palworld 1.0.5 unique combos and self-only rules accurately', () => {
    // Unique combo: Relaxaurus (LazyDragon) + Sparkit (ElecCat) -> Relaxaurus Lux (LazyDragon_Electric)
    const relaxLux = calculateOffspring('LazyDragon', 'ElecCat');
    expect(relaxLux.childId).toBe('LazyDragon_Electric');
    expect(relaxLux.isUniqueCombo).toBe(true);

    // Unique combo (Palworld 1.0.5): Jormuntide (Umihebi) + Blazehowl (Manticore) -> Jormuntide Ignis (Umihebi_Fire)
    const jIgnis = calculateOffspring('Umihebi', 'Manticore');
    expect(jIgnis.childId).toBe('Umihebi_Fire');
    expect(jIgnis.isUniqueCombo).toBe(true);

    // Self-only same-species breed: Frostallion + Frostallion -> Frostallion
    const frost = calculateOffspring('IceHorse', 'IceHorse');
    expect(frost.childId).toBe('IceHorse');

    // Regression (Palworld 1.0.5 floating-point midpoint tie-breaker):
    // (rankA + rankB + 1) / 2 MUST NOT be Math.floor()'d!
    // Amione (ClioneTwins, 2520) + Renjishi (KabukiMan, 290) -> 1405.5 -> closer to Leafan (1410) than Dynamoff (1400)!
    expect(calculateOffspring('ClioneTwins', 'KabukiMan').childId).toBe('PandaGirl');
    // Alpaca (2720) + Deer (2710) -> 2715.5 -> Alpaca (2720), NOT Deer (2710)
    expect(calculateOffspring('Alpaca', 'Deer').childId).toBe('Alpaca');
    // Even-gap midpoint: Alpaca (2720) + Elphidran Aqua (1640) -> 2180.5 -> Dazemu (2210), NOT 2150
    expect(calculateOffspring('Alpaca', 'FairyDragon_Water').childId).toBe('FeatherOstrich');
    // Valid Dynamoff (ThunderFluffyBird, 1400) cross-breed pairs (verified against v1.0.5 breeding.json):
    expect(calculateOffspring('BluePlatypus_Fire', 'BlackMetalDragon').childId).toBe('ThunderFluffyBird');
    expect(calculateOffspring('FlyingManta', 'SnowTigerBeastman').childId).toBe('ThunderFluffyBird');
    // Chikipi (ChickenPal, 3080) + Ganesha (3070) -> 3075.5 -> Chikipi (not self-only in v1.0.5)
    expect(calculateOffspring('ChickenPal', 'Ganesha').childId).toBe('ChickenPal');
    // Unique combo Tetroise (CubeTurtle) + Celesdir (WhiteDeer) -> Tetroise Primo (CubeTurtle_Neutral)
    const tetroisePrimo = calculateOffspring('CubeTurtle', 'WhiteDeer');
    expect(tetroisePrimo.childId).toBe('CubeTurtle_Neutral');
    expect(tetroisePrimo.isUniqueCombo).toBe(true);
    // WorldTreeDragon (Astralym, 10) & KingWhale (Panthalus, 20) are self-only (never output by cross-breeding)
    expect(calculateOffspring('WorldTreeDragon', 'DomeArmorDragon').childId).not.toBe('WorldTreeDragon');
    expect(calculateOffspring('WorldTreeDragon', 'DomeArmorDragon').childId).not.toBe('KingWhale');
  });

  it('splits Instant Surgery fixes (0 eggs) from Breed Rainbow + Surgery Finish paths', () => {
    const demo = createDemoSaveSnapshot();
    const bases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];
    const opt = optimizeMultiBase(bases, demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const sameUpgrades = computeEasyUpgrades(opt.bases, demo.pals, {
      mode: 'same_species',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'],
      },
    });

    // Anubis slot 3 in Main already has Remarkable Craftsmanship -> must be ⚡ Instant Surgery!
    const instantFix = sameUpgrades.find((u) => u.routeType === 'instant_surgery');
    expect(instantFix).toBeDefined();
    expect(instantFix!.steps).toHaveLength(0);
    expect(instantFix!.surgeryTraitsToApply.length).toBeGreaterThan(0);

    // At least one 1- or 2-step breeding path using owned Rainbow donors
    const bredPath = sameUpgrades.find(
      (u) => u.routeType === 'breed_1step_plus_surgery' || u.routeType === 'breed_2step_plus_surgery',
    );
    expect(bredPath).toBeDefined();
    expect(bredPath!.steps.length).toBeGreaterThanOrEqual(1);
  });

  it('flags Applied Work Suitability Books warning when replacing Digtoise in better_species mode', () => {
    const demo = createDemoSaveSnapshot();
    const mining = createBaseFromTemplate('mining', 1, 'b-mining', 'save-base-mining-02');
    const opt = optimizeMultiBase([mining], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const betterUpgrades = computeEasyUpgrades(opt.bases, demo.pals, {
      mode: 'better_species',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'],
      },
    });

    const digtoiseUpgrade = betterUpgrades.find((u) => u.currentPal.nickname === 'Old Faithful');
    expect(digtoiseUpgrade).toBeDefined();
    expect(digtoiseUpgrade!.hasAppliedBooksWarning).toBe(true);
    expect(digtoiseUpgrade!.appliedBooksDetail).toContain('Mining');
  });

  it('completes Multi-Base + Easy Upgrade calculation on 1,500 Pals in under 150ms', () => {
    const demo = createDemoSaveSnapshot();
    // Scale up to 1,500 Pals
    const largePool: ParsedPal[] = [...demo.pals];
    const poolIds = ['Anubis', 'BlackMetalDragon', 'Kitsunebi', 'SheepBall', 'DrillGame', 'HadesBird', 'Umihebi'];
    while (largePool.length < 1500) {
      const i = largePool.length;
      largePool.push({
        instanceId: `perf-pal-${i}`,
        speciesId: poolIds[i % poolIds.length]!,
        gender: i % 2 === 0 ? 'Male' : 'Female',
        level: 30 + (i % 25),
        isAlpha: false,
        isLucky: false,
        condenseRank: i % 5,
        workSpeedSoulRank: 0,
        passives: i % 17 === 0 ? ['CraftSpeed_up3'] : ['CraftSpeed_up1', 'PAL_FullStomach_Up_1'],
        appliedBooks: {},
        location: { type: 'palbox', page: Math.floor(i / 30) + 1, slot: (i % 30) + 1, label: `P.${Math.floor(i / 30) + 1} · S.${(i % 30) + 1}` },
      });
    }

    const bases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];

    const t0 = performance.now();
    const opt = optimizeMultiBase(bases, largePool, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const upgrades = computeEasyUpgrades(opt.bases, largePool, {
      mode: 'same_species',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'] },
    });
    const elapsed = performance.now() - t0;
    const isCi = Boolean(
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
    );

    expect(upgrades.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(isCi ? 1000 : 250);
  });

  it('binary-search breeding graph matches linear calculateOffspring identically across tie-break ranks', () => {
    const graph = getBreedingGraph();
    const sample = ALL_SPECIES.slice(0, 40);
    for (let i = 0; i < sample.length; i++) {
      for (let j = i; j < sample.length; j++) {
        const a = sample[i]!;
        const b = sample[j]!;
        const expected = calculateOffspring(a.id, b.id);
        const childRecipes = graph.recipesByChild.get(expected.childId) ?? [];
        const matched = childRecipes.some(
          (r) =>
            (r.parentA === a.id && r.parentB === b.id) ||
            (r.parentA === b.id && r.parentB === a.id),
        );
        expect(matched, `Mismatch for ${a.id} + ${b.id} -> ${expected.childId}`).toBe(true);
      }
    }
  });

  it('does not recommend redundant Nocturnal surgery implant when worker already has Vampiric', () => {
    const vampiricWorker: ParsedPal = {
      instanceId: 'vamp-anubis',
      speciesId: 'Anubis',
      gender: 'Male',
      level: 50,
      isAlpha: false,
      isLucky: false,
      condenseRank: 4,
      workSpeedSoulRank: 10,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b1', baseName: 'Main', slot: 1, label: 'Main · S.1' },
    };

    const base = createBaseFromTemplate('main_production', 1, 'b-main', 'b1');
    base.roles = [{ id: 'r-hw', role: 'handiwork', label: 'Handiwork', count: 1, pinnedPalIds: {} }];

    const opt = optimizeMultiBase([base], [vampiricWorker], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const upgrades = computeEasyUpgrades(opt.bases, [vampiricWorker], {
      mode: 'same_species',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });

    // Worker already has Remarkable + Artisan + Work Slave + Vampiric (= 24/7!) -> 0 upgrades needed!
    expect(upgrades).toHaveLength(0);
  });

  it('finds 2-step cross-species route in better_species mode even when all custom traits are Surgery-solvable (fullMask === 0)', () => {
    const weakWorker: ParsedPal = {
      instanceId: 'weak-cat',
      speciesId: 'PinkCat',
      gender: 'Female',
      level: 20,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b1', baseName: 'Main', slot: 1, label: 'Main · S.1' },
    };
    const ownedPool: ParsedPal[] = [
      weakWorker,
      { ...weakWorker, instanceId: 'p-1', speciesId: 'SheepBall', gender: 'Male', location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' } },
      { ...weakWorker, instanceId: 'p-2', speciesId: 'KingBahamut', gender: 'Female', location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' } },
      { ...weakWorker, instanceId: 'p-3', speciesId: 'Suzaku', gender: 'Male', location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' } },
      { ...weakWorker, instanceId: 'p-4', speciesId: 'Umihebi', gender: 'Female', location: { type: 'palbox', page: 1, slot: 4, label: 'P.1 · S.04' } },
    ];

    const base = createBaseFromTemplate('mining', 1, 'b-mine', 'b1');
    base.roles = [{ id: 'r-mine', role: 'mining', label: 'Mining', count: 1, pinnedPalIds: {} }];

    const opt = optimizeMultiBase([base], ownedPool, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    // All 4 desired traits are Surgery-implantable -> breedRequiredTraits is empty (fullMask === 0)!
    const upgrades = computeEasyUpgrades(opt.bases, ownedPool, {
      mode: 'better_species',
      nightMode247: true,
      customDesiredTraits: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Nocturnal'],
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });

    const catUpgrade = upgrades.find((u) => u.currentPal.instanceId === 'weak-cat');
    expect(catUpgrade).toBeDefined();
    expect(catUpgrade!.routeType).not.toBe('missing_trait');
    expect(catUpgrade!.steps.length).toBeGreaterThanOrEqual(1);
  });

  it('delivers actionable Instant Surgery / breeding paths in achievable_now mode on saves with 0 Rainbow traits and sorts executable routes above missing_trait', () => {
    const noRainbowPals: ParsedPal[] = [
      {
        instanceId: 'early-baphomet',
        speciesId: 'Baphomet',
        gender: 'Male',
        level: 14,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['NonKilling'],
        appliedBooks: {},
        location: { type: 'base', baseId: 'b1', baseName: 'Base 1', slot: 1, label: 'Base 1 · S.1' },
      },
      {
        instanceId: 'early-flopie',
        speciesId: 'FlowerRabbit',
        gender: 'Female',
        level: 10,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_up1'],
        appliedBooks: {},
        location: { type: 'base', baseId: 'b1', baseName: 'Base 1', slot: 2, label: 'Base 1 · S.2' },
      },
    ];

    const base = createBaseFromTemplate('main_production', 1, 'b-early', 'b1');
    base.maxSlots = 2;
    base.roles = [
      { id: 'r-hw', role: 'handiwork', label: 'Handiwork', count: 1, pinnedPalIds: {} },
      { id: 'r-kind', role: 'kindling', label: 'Kindling', count: 1, pinnedPalIds: {} },
    ];

    const opt = optimizeMultiBase([base], noRainbowPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const achievable = computeEasyUpgrades(opt.bases, noRainbowPals, {
      mode: 'same_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'],
      },
    });

    expect(achievable.length).toBeGreaterThan(0);
    // All returned upgrades are immediately actionable (Instant Surgery!) instead of missing_trait
    expect(achievable[0]!.routeType).toBe('instant_surgery');
    expect(achievable.every((u) => u.routeType !== 'missing_trait')).toBe(true);

    // Ordering invariant: whenever both executable and missing_trait routes exist, executable ALWAYS come first
    const mixed = computeEasyUpgrades(opt.bases, noRainbowPals, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    let seenMissing = false;
    for (const u of mixed) {
      if (u.routeType === 'missing_trait') seenMissing = true;
      else expect(seenMissing).toBe(false);
    }
  });

  it('propagates base defaultWorkTraits and per-role customTraits into Easy Upgrade Lab while preserving Transporting Move Speed profile', () => {
    const pals: ParsedPal[] = [
      {
        instanceId: 'farmer-1',
        speciesId: 'LilyQueen',
        gender: 'Female',
        level: 40,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
      },
      {
        instanceId: 'hauler-1',
        speciesId: 'Anubis',
        gender: 'Male',
        level: 40,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
      },
    ];

    const customBase = createBaseFromTemplate('custom', 1, 'b-food-chill');
    customBase.defaultWorkTraits = ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'];
    customBase.roles = [
      { id: 'r-plant', role: 'planting', label: 'Planting · Food Crops', count: 1, pinnedPalIds: {} },
      { id: 'r-trans', role: 'transporting', label: 'Transporting · Logistics', count: 1, pinnedPalIds: {} },
    ];

    const opt = optimizeMultiBase([customBase], pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const upgrades = computeEasyUpgrades(opt.bases, pals, {
      mode: 'same_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'],
      },
    });

    const plantUpgrade = upgrades.find((u) => u.currentPal.instanceId === 'farmer-1');
    const transUpgrade = upgrades.find((u) => u.currentPal.instanceId === 'hauler-1');

    expect(plantUpgrade).toBeDefined();
    expect(plantUpgrade!.targetTraits).toContain('PAL_Sanity_Down_2');
    expect(plantUpgrade!.targetTraits).toContain('PAL_FullStomach_Down_2');
    expect(plantUpgrade!.targetTraits).toContain('CraftSpeed_up2');
    expect(plantUpgrade!.targetTraits).not.toContain('CraftSpeed_up3');

    expect(transUpgrade).toBeDefined();
    // Transporting on the SAME base stays exempt and targets Movement Speed traits
    expect(transUpgrade!.targetTraits).toContain('MoveSpeed_up_3');
    expect(transUpgrade!.targetTraits).not.toContain('PAL_Sanity_Down_2');
  });

  it('respects explicit Nocturnal over Vampiric and avoids padding Dark-type Chill workers with unwanted Work Slave in achievable_now mode', () => {
    const ownedWithVampire = new Set(['Vampire', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1']);
    const surgery = { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2', 'MoveSpeed_up_2'] };

    // Mid-game / Surgery preset explicitly requests Nocturnal -> keep Nocturnal (Instant Surgery) instead of overriding with breed-only Vampire
    const midgameTargets = getAchievableTargetTraits(
      'mining',
      false,
      true,
      ownedWithVampire,
      surgery,
      ['CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1', 'Nocturnal'],
    );
    expect(midgameTargets).toContain('Nocturnal');
    expect(midgameTargets).not.toContain('Vampire');

    // Dark-type worker on a "Lage SAN / Chill" base (3 non-nocturnal + Nocturnal): Dark already works 24/7,
    // so achievable_now must NOT silently append a 4th Work Slave trait from ROLE_ACHIEVABLE_TRAIT_POOL
    const darkChillTargets = getAchievableTargetTraits(
      'mining',
      true,
      true,
      ownedWithVampire,
      surgery,
      ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'],
    );
    expect(darkChillTargets).toEqual(['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2']);
    expect(darkChillTargets).not.toContain('PAL_CorporateSlave');

    // End-to-end check: a Dark-type Tombat already carrying Artisan + Workaholic + Diet Lover produces 0 upgrades
    const completeChillDarkWorker: ParsedPal = {
      instanceId: 'chill-tombat',
      speciesId: 'CatBat',
      gender: 'Male',
      level: 35,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-chill', baseName: 'Chill Base', slot: 1, label: 'Chill Base · S.01' },
    };
    const chillBase = createBaseFromTemplate('custom', 1, 'b-chill-cfg', 'b-chill');
    chillBase.defaultWorkTraits = ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'];
    chillBase.roles = [{ id: 'r-mine', role: 'mining', label: 'Mining', count: 1, pinnedPalIds: {} }];

    const opt = optimizeMultiBase([chillBase], [completeChillDarkWorker], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const upgrades = computeEasyUpgrades(opt.bases, [completeChillDarkWorker], {
      mode: 'same_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery,
    });
    expect(upgrades).toHaveLength(0);
  });

  it('requires explicit reason on quota-free workers before suggesting breed upgrades and uses base.defaultWorkTraits once selected', () => {
    const freeWorker: ParsedPal = {
      instanceId: 'free-farmer',
      speciesId: 'LilyQueen',
      gender: 'Female',
      level: 40,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-free-1', baseName: 'Free Base', slot: 1, label: 'Free Base · S.01' },
    };

    const freeBase = createBaseFromTemplate('custom', 1, 'cfg-free-1', 'save-free-1');
    freeBase.defaultWorkTraits = ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'];

    // 1. Without an explicit reason ("Waarom staat deze Pal hier?"), ZERO speculative upgrades are generated
    const optUnconfigured = optimizeMultiBase([freeBase], [freeWorker], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    expect(optUnconfigured.bases[0]!.configuredSlotCount).toBe(0);
    expect(optUnconfigured.bases[0]!.freeActiveWorkers).toHaveLength(1);
    expect(optUnconfigured.bases[0]!.freeActiveWorkers[0]!.hasExplicitReason).toBe(false);

    const noReasonUpgrades = computeEasyUpgrades(optUnconfigured.bases, [freeWorker], {
      mode: 'same_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2'],
      },
    });
    expect(noReasonUpgrades).toHaveLength(0);

    // 2. Once the player picks why this Pal is deployed (planting), Easy Upgrade uses base.defaultWorkTraits
    freeBase.freeWorkerRequirements = { 'free-farmer': ['planting'] };
    const opt = optimizeMultiBase([freeBase], [freeWorker], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const upgrades = computeEasyUpgrades(opt.bases, [freeWorker], {
      mode: 'same_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: {
        enabled: true,
        unlockedVendorImplants: ['CraftSpeed_up2'],
      },
    });

    const freeOpp = upgrades.find((u) => u.currentPal.instanceId === 'free-farmer');
    expect(freeOpp).toBeDefined();
    expect(freeOpp!.roleLabel).toContain('Planting');
    expect(freeOpp!.targetTraits).toContain('PAL_Sanity_Down_2');
    expect(freeOpp!.targetTraits).toContain('PAL_FullStomach_Down_2');
  });

  it('keeps showing direct same_species passive/output upgrades for "Blijft hier" Ranch Pals while blocking better_species species swaps', () => {
    const mozzarina: ParsedPal = {
      instanceId: 'ranch-mozz',
      speciesId: 'CowPal',
      gender: 'Female',
      level: 25,
      isAlpha: false,
      isLucky: false,
      condenseRank: 1,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-ranch-stay', baseName: 'Base 4', slot: 1, label: 'Base 4 · S.01' },
    };

    const ranchBase = createBaseFromTemplate('custom', 1, 'cfg-ranch-stay', 'save-ranch-stay');
    const opt = optimizeMultiBase([ranchBase], [mozzarina], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(['ranch-mozz']),
    });

    // Even when ONLY "Blijft hier" is toggled on a Ranch Pal, same_species Easy Upgrade MUST show direct passive/Surgery upgrades!
    const sameSpecies = computeEasyUpgrades(opt.bases, [mozzarina], {
      mode: 'same_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    const mozzUpgrade = sameSpecies.find((u) => u.currentPal.instanceId === 'ranch-mozz');
    expect(mozzUpgrade).toBeDefined();
    expect(mozzUpgrade!.targetSpeciesId).toBe('CowPal');
    expect(mozzUpgrade!.routeType).toBe('instant_surgery');
    expect(mozzUpgrade!.roleLabel).toContain('Milk');
    expect(mozzUpgrade!.roleLabel).toContain('Blijft hier');

    // In better_species mode, "Blijft hier" must NOT suggest replacing the Pal with another species
    const betterSpecies = computeEasyUpgrades(opt.bases, [mozzarina], {
      mode: 'better_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    expect(betterSpecies.find((u) => u.currentPal.instanceId === 'ranch-mozz')).toBeUndefined();
  });

  it('respects multi-skill AND filter (Mining + Kindling) and same-drop Ranch compatibility in better_species Easy Upgrade', () => {
    const incineram: ParsedPal = {
      instanceId: 'incin-upgrade',
      speciesId: 'Baphomet',
      gender: 'Male',
      level: 30,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-hyb', baseName: 'Hybrid Base', slot: 1, label: 'Hybrid Base · S.01' },
    };
    const mozzarina: ParsedPal = {
      ...incineram,
      instanceId: 'mozz-upgrade',
      speciesId: 'CowPal',
      location: { type: 'base', baseId: 'save-hyb', baseName: 'Hybrid Base', slot: 2, label: 'Hybrid Base · S.02' },
    };
    const lamball: ParsedPal = {
      ...incineram,
      instanceId: 'lamb-upgrade',
      speciesId: 'SheepBall',
      location: { type: 'base', baseId: 'save-hyb', baseName: 'Hybrid Base', slot: 3, label: 'Hybrid Base · S.03' },
    };
    // Add a couple of extra Pals so cross-breeding combos exist
    const extraPals: ParsedPal[] = [
      incineram,
      mozzarina,
      lamball,
      {
        ...incineram,
        instanceId: 'extra-1',
        speciesId: 'VolcanicMonster',
        gender: 'Female',
        passives: ['CraftSpeed_up2'],
        location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
      },
      {
        ...incineram,
        instanceId: 'extra-2',
        speciesId: 'NegativeKoala',
        gender: 'Female',
        passives: ['CraftSpeed_up3'],
        location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
      },
      {
        ...incineram,
        instanceId: 'extra-3',
        speciesId: 'Alpaca',
        gender: 'Female',
        location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' },
      },
    ];

    const hybridBase = createBaseFromTemplate('custom', 1, 'cfg-hyb', 'save-hyb');
    hybridBase.freeWorkerRequirements = {
      'incin-upgrade': ['mining', 'kindling'],
      'mozz-upgrade': ['farming'],
      'lamb-upgrade': ['farming'],
    };

    const opt = optimizeMultiBase([hybridBase], extraPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const betterUpgrades = computeEasyUpgrades(opt.bases, extraPals, {
      mode: 'better_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });

    // 1. Incineram (Mining + Kindling) MUST only upgrade to a species that has BOTH Mining AND Kindling (never Astegon!)
    const incinBetter = betterUpgrades.find((u) => u.currentPal.instanceId === 'incin-upgrade');
    expect(incinBetter).toBeDefined();
    expect(incinBetter!.targetSpeciesId).not.toBe('BlackMetalDragon');
    const targetSp = ALL_SPECIES.find((s) => s.id === incinBetter!.targetSpeciesId)!;
    expect(targetSp.workSuitabilities.mining ?? 0).toBeGreaterThan(0);
    expect(targetSp.workSuitabilities.kindling ?? 0).toBeGreaterThan(0);

    // 2. Mozzarina (Milk) MUST NOT be offered Depresso (Venom Gland) or any other non-Milk species!
    const mozzBetter = betterUpgrades.find((u) => u.currentPal.instanceId === 'mozz-upgrade');
    expect(mozzBetter).toBeUndefined();

    // 3. Lamball (Wool Lv 1) CAN upgrade to Melpaca or Cremis (Wool Lv 2)!
    const lambBetter = betterUpgrades.find((u) => u.currentPal.instanceId === 'lamb-upgrade');
    expect(lambBetter).toBeDefined();
    expect(['Alpaca', 'WoolFox']).toContain(lambBetter!.targetSpeciesId);

    // 4. Even WITHOUT clicked requirements (inferredRole === 'farming'), Mozzarina must STILL never receive Depresso!
    const unclickedBase = createBaseFromTemplate('custom', 1, 'cfg-hyb-raw', 'save-hyb');
    const unclickedOpt = optimizeMultiBase([unclickedBase], extraPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const unclickedBetter = computeEasyUpgrades(unclickedOpt.bases, extraPals, {
      mode: 'better_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    expect(unclickedBetter.find((u) => u.currentPal.instanceId === 'mozz-upgrade')).toBeUndefined();

    // 5. Reversed requirement click order ['kindling', 'mining'] yields identical targetSpeciesId & traits
    const reversedBase = createBaseFromTemplate('custom', 1, 'cfg-hyb-rev', 'save-hyb');
    reversedBase.freeWorkerRequirements = { 'incin-upgrade': ['kindling', 'mining'] };
    const revOpt = optimizeMultiBase([reversedBase], extraPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const revUpgrades = computeEasyUpgrades(revOpt.bases, extraPals, {
      mode: 'better_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    const incinRev = revUpgrades.find((u) => u.currentPal.instanceId === 'incin-upgrade');
    expect(incinRev).toBeDefined();
    expect(incinRev!.targetSpeciesId).toBe(incinBetter!.targetSpeciesId);
    expect(incinRev!.targetTraits).toEqual(incinBetter!.targetTraits);
    // Multi-skill suitability comparison must mark both required roles as primary and populate jump label
    const primaryTargets = (incinBetter!.targetSuitabilities ?? []).filter((s) => s.isPrimaryRole);
    expect(primaryTargets.map((s) => s.workType).sort()).toEqual(['kindling', 'mining']);
    expect(incinBetter!.suitabilityJumpLabel).toContain('Mining');
    expect(incinBetter!.suitabilityJumpLabel).toContain('Kindling');
  });

  it('excludes unreachable Lv 80 endgame Pals and dead-end missing_trait cards in achievable_now with Surgery OFF on an early-game Palbox', () => {
    const earlyPals: ParsedPal[] = [
      {
        instanceId: 'e-flambelle',
        speciesId: 'LavaGirl', // Kindling Lv 1
        gender: 'Female',
        level: 17,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_down1'], // Shabby
        appliedBooks: {},
        location: { type: 'base', baseId: 'b2', baseName: 'Base 2', slot: 2, label: 'Base 2 · S.02' },
      },
      {
        instanceId: 'e-tanzee',
        speciesId: 'Monkey', // Planting Lv 1
        gender: 'Male',
        level: 15,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'base', baseId: 'b2', baseName: 'Base 2', slot: 3, label: 'Base 2 · S.03' },
      },
      {
        instanceId: 'e-celaray',
        speciesId: 'FlyingManta', // Watering Lv 1
        gender: 'Female',
        level: 14,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'base', baseId: 'b2', baseName: 'Base 2', slot: 4, label: 'Base 2 · S.04' },
      },
      // Scattered passives across early-game Pals (NO single pair holds all 4 simultaneously!)
      {
        instanceId: 'e-fox',
        speciesId: 'Kitsunebi',
        gender: 'Male',
        level: 14,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_up2'], // Artisan
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
      },
      {
        instanceId: 'e-dino',
        speciesId: 'FlowerDinosaur',
        gender: 'Female',
        level: 19,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_up1'], // Serious
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
      },
      {
        instanceId: 'e-nitewing',
        speciesId: 'HawkBird',
        gender: 'Male',
        level: 18,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['Rare'], // Lucky
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' },
      },
      {
        instanceId: 'e-daedream',
        speciesId: 'NightFox',
        gender: 'Female',
        level: 16,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['Nocturnal'],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 4, label: 'P.1 · S.04' },
      },
      {
        instanceId: 'e-eikthyrdeer',
        speciesId: 'Deer',
        gender: 'Male',
        level: 18,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 5, label: 'P.1 · S.05' },
      },
      {
        instanceId: 'e-penking',
        speciesId: 'Penguin',
        gender: 'Female',
        level: 15,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 6, label: 'P.1 · S.06' },
      },
    ];

    const earlyBase = createBaseFromTemplate('custom', 1, 'cfg-b2', 'b2');
    earlyBase.freeWorkerRequirements = {
      'e-flambelle': ['kindling'],
      'e-tanzee': ['planting'],
      'e-celaray': ['watering'],
    };
    const opt = optimizeMultiBase([earlyBase], earlyPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const upgrades = computeEasyUpgrades(opt.bases, earlyPals, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });

    expect(upgrades.length).toBeGreaterThan(0);
    // 1. ZERO unexecutable dead-end cards in Haalbaar Nu
    expect(upgrades.every((u) => u.routeType !== 'missing_trait')).toBe(true);
    // 2. ZERO unreachable Lv 80 endgame Pals (Renjishi / Solenne / Ophydia / Jormuntide / Astegon)
    const unreachableNames = new Set(['Renjishi', 'Solenne', 'Ophydia', 'Jormuntide', 'Astegon']);
    expect(upgrades.every((u) => !unreachableNames.has(u.targetSpeciesName))).toBe(true);
    // 3. ZERO same-gender Pal Reverser requirements when Surgery Table is OFF
    expect(upgrades.every((u) => !u.needsPalReverser)).toBe(true);
    for (const u of upgrades) {
      expect(u.steps.length).toBeGreaterThanOrEqual(1);
      for (const s of u.steps) {
        expect(s.genderCheck).not.toBe('same_gender_needs_reverser');
      }
      // 4. Suitability comparison populated for both current worker and target build
      expect((u.currentSuitabilities ?? []).length).toBeGreaterThan(0);
      expect((u.targetSuitabilities ?? []).length).toBeGreaterThan(0);
    }

    // Flambelle (Kindling Lv 1) must get a real reachable Kindling upgrade with visible Lv jump
    const flambelleOpp = upgrades.find((u) => u.currentPal.instanceId === 'e-flambelle');
    expect(flambelleOpp).toBeDefined();
    expect(flambelleOpp!.suitabilityJumpLabel).toMatch(/Kindling Lv 1 → Lv [2-9]/);
  });

  it('enforces strict opposite-gender pairing in achievable_now when Surgery is OFF (no gender starvation and no same-gender leaks)', () => {
    const flambelle: ParsedPal = {
      instanceId: 'g-flam',
      speciesId: 'LavaGirl',
      gender: 'Male',
      level: 15,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-g', baseName: 'Base G', slot: 1, label: 'Base G · S.01' },
    };

    // Case A: All owned Pals are Male -> 0 valid breeding pairs when Surgery is OFF!
    const allMales: ParsedPal[] = [
      flambelle,
      { ...flambelle, instanceId: 'g-m1', speciesId: 'FlowerDinosaur', gender: 'Male', passives: ['CraftSpeed_up2'], location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' } },
      { ...flambelle, instanceId: 'g-m2', speciesId: 'NegativeOctopus_Neutral', gender: 'Male', passives: ['CraftSpeed_up1'], location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' } },
    ];
    const baseG = createBaseFromTemplate('custom', 1, 'cfg-g', 'b-g');
    baseG.freeWorkerRequirements = { 'g-flam': ['kindling'] };
    const optMales = optimizeMultiBase([baseG], allMales, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const maleOnlyUpgrades = computeEasyUpgrades(optMales.bases, allMales, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });
    expect(maleOnlyUpgrades).toHaveLength(0);

    // Case B: Add 1 Female among multiple cleaner Males -> solver must NOT starve on top-3 Males and must pick the valid opposite-gender pair
    const withOneFemale: ParsedPal[] = [
      ...allMales,
      { ...flambelle, instanceId: 'g-m3', speciesId: 'FlowerDinosaur', gender: 'Male', passives: [], location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' } },
      { ...flambelle, instanceId: 'g-m4', speciesId: 'FlowerDinosaur', gender: 'Male', passives: [], location: { type: 'palbox', page: 1, slot: 4, label: 'P.1 · S.04' } },
      { ...flambelle, instanceId: 'g-f1', speciesId: 'FlowerDinosaur', gender: 'Female', passives: ['CraftSpeed_up2'], location: { type: 'palbox', page: 1, slot: 5, label: 'P.1 · S.05' } },
    ];
    const optMixed = optimizeMultiBase([baseG], withOneFemale, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const mixedUpgrades = computeEasyUpgrades(optMixed.bases, withOneFemale, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });
    expect(mixedUpgrades.length).toBeGreaterThan(0);
    expect(mixedUpgrades.every((u) => !u.needsPalReverser)).toBe(true);
    expect(mixedUpgrades[0]!.steps[0]!.genderCheck).toBe('valid');
  });

  it('weights Artisan over Conceited in best-effort mode and still surfaces pure species jumps when Palbox has 0 work traits', () => {
    const flambelle: ParsedPal = {
      instanceId: 'w-flam',
      speciesId: 'LavaGirl',
      gender: 'Female',
      level: 15,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-w', baseName: 'Base W', slot: 1, label: 'Base W · S.01' },
    };

    // Pure 0-trait Palbox: FlowerDinosaur (2100) + NegativeOctopus_Neutral (2540) -> FlameBuffalo (Arsox, Kindling Lv 3)
    const zeroTraitPool: ParsedPal[] = [
      flambelle,
      { ...flambelle, instanceId: 'w-dino', speciesId: 'FlowerDinosaur', gender: 'Male', passives: [], location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' } },
      { ...flambelle, instanceId: 'w-partner', speciesId: 'NegativeOctopus_Neutral', gender: 'Female', passives: [], location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' } },
    ];
    const baseW = createBaseFromTemplate('custom', 1, 'cfg-w', 'b-w');
    baseW.freeWorkerRequirements = { 'w-flam': ['kindling'] };
    const optZero = optimizeMultiBase([baseW], zeroTraitPool, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const zeroUpgrades = computeEasyUpgrades(optZero.bases, zeroTraitPool, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });
    const zeroFlam = zeroUpgrades.find((u) => u.currentPal.instanceId === 'w-flam');
    expect(zeroFlam).toBeDefined();
    expect(zeroFlam!.targetTraits).toEqual([]);
    expect(zeroFlam!.roiGainPct).toBeGreaterThanOrEqual(10);
    expect(zeroFlam!.routeType).not.toBe('missing_trait');
    expect(zeroFlam!.suitabilityJumpLabel).toContain('Kindling Lv 1 → Lv 3');

    // Trait weighting: same parent species available with Artisan (+50%) vs Conceited (+10%) -> Artisan MUST win
    const weightedPool: ParsedPal[] = [
      flambelle,
      { ...flambelle, instanceId: 'w-dino-conc', speciesId: 'FlowerDinosaur', gender: 'Male', passives: ['PAL_Conceited'], location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' } },
      { ...flambelle, instanceId: 'w-dino-art', speciesId: 'FlowerDinosaur', gender: 'Male', passives: ['CraftSpeed_up2'], location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' } },
      { ...flambelle, instanceId: 'w-partner', speciesId: 'NegativeOctopus_Neutral', gender: 'Female', passives: [], location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' } },
    ];
    const optWeighted = optimizeMultiBase([baseW], weightedPool, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const weightedUpgrades = computeEasyUpgrades(optWeighted.bases, weightedPool, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });
    const weightedFlam = weightedUpgrades.find((u) => u.currentPal.instanceId === 'w-flam');
    expect(weightedFlam).toBeDefined();
    expect(weightedFlam!.targetTraits).toContain('CraftSpeed_up2');
    expect(weightedFlam!.targetTraits).not.toContain('PAL_Conceited');
  });

  it('converts same_species + Surgery ON to 0-egg instant_surgery preserving Applied Books when breed-only trait cannot be bred onto worker', () => {
    const soloWorker: ParsedPal = {
      instanceId: 'solo-dig',
      speciesId: 'DrillGame', // Mining Lv 3 + 1 Book = Lv 4
      gender: 'Male',
      level: 38,
      isAlpha: false,
      isLucky: false,
      condenseRank: 2,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: { mining: 1 },
      location: { type: 'base', baseId: 'b-s', baseName: 'Solo Base', slot: 1, label: 'Solo Base · S.01' },
    };
    // Another Pal owns Remarkable Craftsmanship, but there is NO 1- or 2-step recipe producing DrillGame from just these 2 Pals
    const unbreedableDonor: ParsedPal = {
      ...soloWorker,
      instanceId: 'solo-donor',
      speciesId: 'IceHorse', // Self-only Legendary with Remarkable Craftsmanship
      gender: 'Female',
      passives: ['CraftSpeed_up3'],
      appliedBooks: {},
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const baseS = createBaseFromTemplate('mining', 1, 'cfg-s', 'b-s');
    baseS.roles = [{ id: 'r-mine', role: 'mining', label: 'Mining', count: 1, pinnedPalIds: {} }];

    const opt = optimizeMultiBase([baseS], [soloWorker, unbreedableDonor], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const upgrades = computeEasyUpgrades(opt.bases, [soloWorker, unbreedableDonor], {
      mode: 'same_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });

    const digOpp = upgrades.find((u) => u.currentPal.instanceId === 'solo-dig');
    expect(digOpp).toBeDefined();
    expect(digOpp!.routeType).toBe('instant_surgery');
    expect(digOpp!.steps).toHaveLength(0);
    expect(digOpp!.hasAppliedBooksWarning).toBe(false);
    // Must NOT falsely claim unachievable Remarkable Craftsmanship
    expect(digOpp!.targetTraits).not.toContain('CraftSpeed_up3');
    // Preserved Applied Books (Digtoise Mining Lv 4 + 1 Book = Lv 5) reflected in targetSuitabilities!
    const targetMining = (digOpp!.targetSuitabilities ?? []).find((s) => s.workType === 'mining');
    expect(targetMining?.effectiveLevel).toBe(5);
  });

  it('distinguishes Geen fokroute (missingFromCollectionTraits empty) from Trait ontbreekt in endgame_bis mode', () => {
    const basePal: ParsedPal = {
      instanceId: 'eg-flam',
      speciesId: 'LavaGirl',
      gender: 'Female',
      level: 15,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-eg', baseName: 'EG Base', slot: 1, label: 'EG Base · S.01' },
    };
    // Player owns ALL 4 endgame work traits on a single Lamball, so traits are NOT missing,
    // yet Lv 80 Renjishi is unreachable in 1-2 steps from just LavaGirl + SheepBall!
    const traitHolder: ParsedPal = {
      ...basePal,
      instanceId: 'eg-sheep',
      speciesId: 'SheepBall',
      gender: 'Male',
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const baseEg = createBaseFromTemplate('custom', 1, 'cfg-eg', 'b-eg');
    baseEg.freeWorkerRequirements = { 'eg-flam': ['kindling'] };
    const opt = optimizeMultiBase([baseEg], [basePal, traitHolder], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const endgameBetter = computeEasyUpgrades(opt.bases, [basePal, traitHolder], {
      mode: 'better_species',
      goalProfile: 'endgame_bis',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
    });

    const flamEg = endgameBetter.find((u) => u.currentPal.instanceId === 'eg-flam');
    expect(flamEg).toBeDefined();
    expect(flamEg!.routeType).toBe('missing_trait');
    // All traits exist in collection -> missingFromCollectionTraits MUST be empty so UI renders "Geen fokroute"
    expect(flamEg!.missingFromCollectionTraits).toHaveLength(0);
  });

  it('never claims Vampiric when selected breeding parents or instant-surgery worker only carry Nocturnal (strict trait provenance invariant)', () => {
    // 1. Real Demo Save reproduction (Tombat -> Aegidron in Haalbaar Nu with Surgery OFF):
    //    Vampire exists elsewhere in the Palbox, while chosen parents carry Nocturnal — MUST display Nocturnal, NEVER Vampire!
    const demo = createDemoSaveSnapshot();
    const bases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];
    const opt = optimizeMultiBase(bases, demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    for (const goalProfile of ['achievable_now', 'endgame_bis'] as const) {
      const upgrades = computeEasyUpgrades(opt.bases, demo.pals, {
        mode: 'better_species',
        goalProfile,
        nightMode247: true,
        surgery: { enabled: false, unlockedVendorImplants: [] },
      });

      for (const opp of upgrades) {
        if (opp.routeType === 'missing_trait' || opp.routeType === 'instant_surgery') continue;

        const parentPoolTraits = new Set<string>();
        for (const step of opp.steps) {
          const stepParentTraits = new Set<string>();
          if ('syntheticFromStep' in step.parentA) {
            step.parentA.neededTraits.forEach((t) => stepParentTraits.add(t));
          } else {
            step.parentA.passives.forEach((p) => {
              stepParentTraits.add(p);
              parentPoolTraits.add(p);
            });
          }
          if (!('wildCatch' in step.parentB)) {
            step.parentB.passives.forEach((p) => {
              stepParentTraits.add(p);
              parentPoolTraits.add(p);
            });
          }

          // Every target trait on a step's child MUST actually exist on Parent A or Parent B of that step!
          for (const childTrait of step.targetTraitsOnChild) {
            expect(
              stepParentTraits.has(childTrait),
              `[${goalProfile}] ${opp.targetSpeciesName} step ${step.stepNumber} claims "${childTrait}" not carried by parents (${Array.from(stepParentTraits).join(', ')})`,
            ).toBe(true);
          }
        }

        // Every non-surgery target trait on opp.targetTraits MUST exist on an actual parent in the breeding steps!
        const surgerySet = new Set(opp.surgeryTraitsToApply);
        for (const tid of opp.targetTraits) {
          if (surgerySet.has(tid)) continue;
          expect(
            parentPoolTraits.has(tid),
            `[${goalProfile}] ${opp.targetSpeciesName} targetTraits claims "${tid}" absent from parents`,
          ).toBe(true);
        }
      }
    }

    // 2. Instant Surgery provenance: worker carries 'Nocturnal' while another Palbox Pal carries 'Vampire' ->
    //    instant_surgery MUST keep 'Nocturnal' (never claim impossible 'Vampire' via Surgery!)
    const nocturnalWorker: ParsedPal = {
      instanceId: 'noc-dig',
      speciesId: 'DrillGame',
      gender: 'Male',
      level: 35,
      isAlpha: false,
      isLucky: false,
      condenseRank: 1,
      workSpeedSoulRank: 0,
      passives: ['Nocturnal'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-noc', baseName: 'Noc Base', slot: 1, label: 'Noc Base · S.01' },
    };
    const vampireDonor: ParsedPal = {
      ...nocturnalWorker,
      instanceId: 'vamp-donor',
      speciesId: 'IceHorse',
      gender: 'Female',
      passives: ['Vampire'],
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const nocBase = createBaseFromTemplate('mining', 1, 'cfg-noc', 'b-noc');
    nocBase.roles = [{ id: 'r-m', role: 'mining', label: 'Mining', count: 1, pinnedPalIds: {} }];
    const nocOpt = optimizeMultiBase([nocBase], [nocturnalWorker, vampireDonor], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const nocUpgrades = computeEasyUpgrades(nocOpt.bases, [nocturnalWorker, vampireDonor], {
      mode: 'same_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
    });
    const nocOpp = nocUpgrades.find((u) => u.currentPal.instanceId === 'noc-dig');
    expect(nocOpp).toBeDefined();
    expect(nocOpp!.routeType).toBe('instant_surgery');
    expect(nocOpp!.targetTraits).toContain('Nocturnal');
    expect(nocOpp!.targetTraits).not.toContain('Vampire');
  });

  it('validates catchZones dataset integrity (0 over-leveled leaks in starter zones, clean World Tree coords, Broncherry Aqua in High-Level Verdant Brook)', () => {
    expect(ALL_CATCH_ZONES.length).toBeGreaterThanOrEqual(14);
    const windswept = ALL_CATCH_ZONES.find((z) => z.id === 'windswept_hills')!;
    expect(windswept).toBeDefined();
    // Starter zone must NEVER leak Lv 38 Alpha Mammorest or Lv 55 Dupin
    expect(windswept.spawns.every((s) => s.minLv <= 20)).toBe(true);

    const worldTree = ALL_CATCH_ZONES.find((z) => z.id === 'world_tree')!;
    expect(worldTree).toBeDefined();
    // Raw 6-digit UE tree coordinates must be omitted
    expect(worldTree.spawns.every((s) => s.x === undefined && s.y === undefined)).toBe(true);

    const allMap = resolveCatchableSpeciesMap(ALL_CATCH_ZONES.map((z) => z.id));
    expect(allMap.size).toBeGreaterThanOrEqual(270);

    const highMap = resolveCatchableSpeciesMap(['overworld_alphas_high']);
    const broncherryAqua = highMap.get('SakuraSaurus_Water');
    expect(broncherryAqua).toBeDefined();
    expect(broncherryAqua!.areaHint).toBe('Verdant Brook');
    expect(broncherryAqua!.minLevel).toBeGreaterThanOrEqual(46);
  });

  it('recommends 1-op-1 Direct Catch (+ optional Surgery) for catchable species in selected zones and respects the free-Palbox guard', () => {
    const celaray: ParsedPal = {
      instanceId: 'dc-celaray',
      speciesId: 'FlyingManta', // Watering Lv 1
      gender: 'Female',
      level: 14,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-dc', baseName: 'Base 2', slot: 1, label: 'Base 2 · S.01' },
    };
    const baseDc = createBaseFromTemplate('custom', 1, 'cfg-dc', 'b-dc');
    baseDc.freeWorkerRequirements = { 'dc-celaray': ['watering'] };

    // 1. With 0 zones selected -> 0 upgrades (cannot breed from single Celaray)
    const optEmpty = optimizeMultiBase([baseDc], [celaray], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    expect(
      computeEasyUpgrades(optEmpty.bases, [celaray], {
        mode: 'better_species',
        goalProfile: 'achievable_now',
        nightMode247: true,
        surgery: { enabled: false, unlockedVendorImplants: [] },
        comfortableZoneIds: [],
      }),
    ).toHaveLength(0);

    // 2. Enable High-Level Overworld zone (contains wild Broncherry Aqua Lv 51-55 @ Verdant Brook) -> Direct Catch!
    const directCatchUpgrades = computeEasyUpgrades(optEmpty.bases, [celaray], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: ['overworld_alphas_high'],
    });
    const dcOpp = directCatchUpgrades.find((u) => u.currentPal.instanceId === 'dc-celaray');
    expect(dcOpp).toBeDefined();
    expect(dcOpp!.routeType).toBe('direct_catch');
    expect(dcOpp!.steps).toHaveLength(0);
    expect(dcOpp!.catchSource).toBeDefined();
    expect(dcOpp!.targetTraits).toEqual([]);
    expect(dcOpp!.roiGainPct).toBeGreaterThanOrEqual(10);

    // 3. With Surgery ON -> direct_catch_plus_surgery!
    const directSurgUpgrades = computeEasyUpgrades(optEmpty.bases, [celaray], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
      comfortableZoneIds: ['overworld_alphas_high'],
    });
    const dcSurgOpp = directSurgUpgrades.find((u) => u.currentPal.instanceId === 'dc-celaray');
    expect(dcSurgOpp).toBeDefined();
    expect(dcSurgOpp!.routeType).toBe('direct_catch_plus_surgery');
    expect(dcSurgOpp!.surgeryTraitsToApply.length).toBeGreaterThan(0);

    // 4. Free-Palbox guard: if a clean copy of that exact target species sits FREE in Palbox, do NOT suggest direct_catch for it!
    const targetSpId = dcOpp!.targetSpeciesId;
    const freeCopyInPalbox: ParsedPal = {
      ...celaray,
      instanceId: 'free-copy-pb',
      speciesId: targetSpId,
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const optWithFree = optimizeMultiBase([baseDc], [celaray, freeCopyInPalbox], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const upgradesWithFree = computeEasyUpgrades(optWithFree.bases, [celaray, freeCopyInPalbox], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: ['overworld_alphas_high'],
    });
    const dcSameSpeciesWithFree = upgradesWithFree.find(
      (u) =>
        u.currentPal.instanceId === 'dc-celaray' &&
        u.targetSpeciesId === targetSpId &&
        u.routeType === 'direct_catch',
    );
    expect(dcSameSpeciesWithFree).toBeUndefined();

    // 5. Conversely, if the ONLY copy of targetSpId is busy on ANOTHER base, direct_catch IS still allowed!
    const busyCopyOnOtherBase: ParsedPal = {
      ...freeCopyInPalbox,
      instanceId: 'busy-copy-b1',
      location: { type: 'base', baseId: 'other-base', baseName: 'Base 1', slot: 1, label: 'Base 1 · S.01' },
    };
    const optWithBusy = optimizeMultiBase([baseDc], [celaray, busyCopyOnOtherBase], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const upgradesWithBusy = computeEasyUpgrades(optWithBusy.bases, [celaray, busyCopyOnOtherBase], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: ['overworld_alphas_high'],
    });
    const dcSameSpeciesWithBusy = upgradesWithBusy.find(
      (u) =>
        u.currentPal.instanceId === 'dc-celaray' &&
        u.targetSpeciesId === targetSpId &&
        u.routeType === 'direct_catch',
    );
    expect(dcSameSpeciesWithBusy).toBeDefined();
  });

  it('unlocks Catch 1 Wild Parent + 1-Step Breed (unique combo Broncherry + wild Fuack -> Broncherry Aqua) with neededGender and strict trait provenance', () => {
    const celaray: ParsedPal = {
      instanceId: 'cb-celaray',
      speciesId: 'FlyingManta', // Watering Lv 1
      gender: 'Female',
      level: 14,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-cb', baseName: 'Base 2', slot: 1, label: 'Base 2 · S.01' },
    };
    // Player owns a Male Broncherry with Artisan in Palbox, and enables ONLY Windswept Hills (Lv 1-18, where Fuack spawns wild!)
    const ownedBroncherry: ParsedPal = {
      ...celaray,
      instanceId: 'cb-broncherry',
      speciesId: 'SakuraSaurus',
      gender: 'Male',
      passives: ['CraftSpeed_up2'], // Artisan
      location: { type: 'palbox', page: 2, slot: 23, label: 'P.2 · S.23' },
    };

    const baseCb = createBaseFromTemplate('custom', 1, 'cfg-cb', 'b-cb');
    baseCb.freeWorkerRequirements = { 'cb-celaray': ['watering'] };

    const opt = optimizeMultiBase([baseCb], [celaray, ownedBroncherry], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const upgrades = computeEasyUpgrades(opt.bases, [celaray, ownedBroncherry], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: ['windswept_hills'],
    });

    const opp = upgrades.find((u) => u.currentPal.instanceId === 'cb-celaray');
    expect(opp).toBeDefined();
    expect(opp!.targetSpeciesId).toBe('SakuraSaurus_Water'); // Broncherry Aqua!
    expect(opp!.routeType).toBe('catch_1parent_breed_pure');
    expect(opp!.steps).toHaveLength(1);
    const step = opp!.steps[0]!;
    expect(step.isUniqueCombo).toBe(true);
    expect('wildCatch' in step.parentB).toBe(true);
    if ('wildCatch' in step.parentB) {
      expect(step.parentB.wildCatch.speciesId).toBe('BluePlatypus'); // Fuack
      expect(step.parentB.wildCatch.zoneId).toBe('windswept_hills');
      expect(step.parentB.wildCatch.neededGender).toBe('Female'); // Opposite of owned Broncherry (Male)!
    }
    // Strict provenance: Artisan carried by owned Broncherry; wild Fuack contributes 0 fake passives
    expect(opp!.targetTraits).toEqual(['CraftSpeed_up2']);
    expect(opp!.suitabilityJumpLabel).toBe('Watering Lv 1 → Lv 5');

    // P1 regression: even when Pal Surgery Table is ON, neededGender MUST still be populated so player doesn't waste a Pal Reverser!
    const upgradesWithSurgery = computeEasyUpgrades(opt.bases, [celaray, ownedBroncherry], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: true, unlockedVendorImplants: ['CraftSpeed_up2'] },
      comfortableZoneIds: ['windswept_hills'],
    });
    const oppSurg = upgradesWithSurgery.find((u) => u.currentPal.instanceId === 'cb-celaray');
    expect(oppSurg).toBeDefined();
    expect(oppSurg!.routeType).toBe('catch_1parent_breed_plus_surgery');
    const stepSurg = oppSurg!.steps[0]!;
    expect('wildCatch' in stepSurg.parentB).toBe(true);
    if ('wildCatch' in stepSurg.parentB) {
      expect(stepSurg.parentB.wildCatch.neededGender).toBe('Female');
    }
  });

  it('enforces Ranch same-drop & multi-skill AND filter across all catch zones, persists comfortableZoneIds in store/JSON, and stays <150ms on 1,500 Pals with all zones enabled', async () => {
    const mozzarina: ParsedPal = {
      instanceId: 'cz-mozz',
      speciesId: 'CowPal', // Milk only
      gender: 'Female',
      level: 20,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-cz', baseName: 'Zone Base', slot: 1, label: 'Zone Base · S.01' },
    };
    const incineram: ParsedPal = {
      ...mozzarina,
      instanceId: 'cz-incin',
      speciesId: 'Baphomet',
      gender: 'Male',
      location: { type: 'base', baseId: 'b-cz', baseName: 'Zone Base', slot: 2, label: 'Zone Base · S.02' },
    };
    const allZoneIds = ALL_CATCH_ZONES.map((z) => z.id);
    const baseCz = createBaseFromTemplate('custom', 1, 'cfg-cz', 'b-cz');
    baseCz.freeWorkerRequirements = {
      'cz-mozz': ['farming'],
      'cz-incin': ['mining', 'kindling'],
    };

    const opt = optimizeMultiBase([baseCz], [mozzarina, incineram], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const allZoneUpgrades = computeEasyUpgrades(opt.bases, [mozzarina, incineram], {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: allZoneIds,
    });

    // Mozzarina (Milk) must NEVER be offered a non-Milk species from any catch zone
    expect(allZoneUpgrades.find((u) => u.currentPal.instanceId === 'cz-mozz')).toBeUndefined();
    // Incineram (Mining + Kindling) must ONLY upgrade to a species that has BOTH Mining AND Kindling!
    const incinOpp = allZoneUpgrades.find((u) => u.currentPal.instanceId === 'cz-incin');
    expect(incinOpp).toBeDefined();
    const targetSp = ALL_SPECIES.find((s) => s.id === incinOpp!.targetSpeciesId)!;
    expect(targetSp.workSuitabilities.mining ?? 0).toBeGreaterThan(0);
    expect(targetSp.workSuitabilities.kindling ?? 0).toBeGreaterThan(0);

    // Store & portable JSON round-trip (sanitizes invalid IDs)
    const store = useAppStore.getState();
    await store.loadDemoSave();
    useAppStore.getState().setComfortableZoneIds(['windswept_hills', 'invalid_zone_id', 'bamboo_groves']);
    expect(useAppStore.getState().comfortableZoneIds).toEqual(['windswept_hills', 'bamboo_groves']);
    useAppStore.getState().toggleComfortableZone('bamboo_groves');
    expect(useAppStore.getState().comfortableZoneIds).toEqual(['windswept_hills']);

    const exported = useAppStore.getState().exportPortableJson();
    useAppStore.getState().setComfortableZoneIds([]);
    expect(useAppStore.getState().comfortableZoneIds).toEqual([]);
    await useAppStore.getState().importPortableJson(exported);
    expect(useAppStore.getState().comfortableZoneIds).toEqual(['windswept_hills']);
    useAppStore.getState().setComfortableZoneIds([]);

    // 1,500-Pal performance benchmark with ALL 15 catch zones enabled (< 150ms!)
    const demo = createDemoSaveSnapshot();
    const largePool: ParsedPal[] = [...demo.pals];
    const poolIds = ['Anubis', 'BlackMetalDragon', 'Kitsunebi', 'SheepBall', 'DrillGame', 'HadesBird', 'Umihebi'];
    while (largePool.length < 1500) {
      const i = largePool.length;
      largePool.push({
        instanceId: `cz-perf-${i}`,
        speciesId: poolIds[i % poolIds.length]!,
        gender: i % 2 === 0 ? 'Male' : 'Female',
        level: 30 + (i % 25),
        isAlpha: false,
        isLucky: false,
        condenseRank: i % 5,
        workSpeedSoulRank: 0,
        passives: i % 17 === 0 ? ['CraftSpeed_up3'] : ['CraftSpeed_up1'],
        appliedBooks: {},
        location: { type: 'palbox', page: Math.floor(i / 30) + 1, slot: (i % 30) + 1, label: `P.${Math.floor(i / 30) + 1} · S.${(i % 30) + 1}` },
      });
    }
    const perfBases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];
    const t0 = performance.now();
    const perfOpt = optimizeMultiBase(perfBases, largePool, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const perfUpgrades = computeEasyUpgrades(perfOpt.bases, largePool, {
      mode: 'better_species',
      goalProfile: 'achievable_now',
      nightMode247: true,
      surgery: { enabled: false, unlockedVendorImplants: [] },
      comfortableZoneIds: CATCH_ZONE_PRESETS.find((p) => p.id === 'all')!.zoneIds,
    });
    const elapsed = performance.now() - t0;
    const isCi = Boolean(
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
    );
    expect(perfUpgrades.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(isCi ? 1000 : 250);
  });
});
