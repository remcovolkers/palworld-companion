import { describe, expect, it } from 'vitest';
import {
  buildMultiSkillSwapReasonLine,
  buildSwapReasonLine,
  inferPrimaryRoleForPal,
  optimizeMultiBase,
} from '../../src/engines/baseOptimizer';
import { evaluatePalForRole, evaluatePalForWorkSet } from '../../src/engines/workScore';
import { ALL_SPECIES, areRanchDropsCompatible } from '../../src/data/registry';
import {
  createBaseFromTemplate,
  createScaledBaseForSaveCamp,
  getModuleStatus,
  mergeBaseModuleRoles,
  resolveDesiredTraitsForSlot,
} from '../../src/data/baseTemplates';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import { sanitizePersistedBases, useAppStore } from '../../src/store/useAppStore';
import {
  detectNicknamePrefixSuggestions,
  getMatchingExcludedPrefix,
  isPalExcludedByPrefix,
} from '../../src/utils/palFilters';
import type { ParsedPal } from '../../src/types/palworld';

describe('Global Multi-Base Allocator (baseOptimizer.ts)', () => {
  it('never assigns the same Pal to two bases simultaneously and respects strict base priority', () => {
    const demo = createDemoSaveSnapshot();
    const bases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];

    const res = optimizeMultiBase(bases, demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const seenPalIds = new Set<string>();
    for (const baseRes of res.bases) {
      for (const slot of baseRes.slots) {
        if (slot.recommendedPal) {
          expect(seenPalIds.has(slot.recommendedPal.instanceId)).toBe(false);
          seenPalIds.add(slot.recommendedPal.instanceId);
          // Party Pals must be excluded
          expect(slot.recommendedPal.location.type).not.toBe('party');
        }
      }
    }

    // Farm base has 2 breeding pens = 4 reserved slots out of 15 -> max 11 worker slots
    const farmRes = res.bases.find((b) => b.baseId === 'b-farm')!;
    expect(farmRes.reservedBreedingSlots).toBe(4);
    expect(farmRes.slots.length).toBeLessThanOrEqual(11);
  });

  it('generates actionable swap recommendations for Mining Outpost with Palbox coordinates', () => {
    const demo = createDemoSaveSnapshot();
    const bases = [
      createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01'),
      createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02'),
      createBaseFromTemplate('farm_breed_ranch', 3, 'b-farm', 'save-base-farm-03'),
    ];

    const res = optimizeMultiBase(bases, demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const mining = res.bases.find((b) => b.baseId === 'b-mining')!;
    expect(mining.swaps.length).toBeGreaterThan(0);
    expect(mining.projectedEfficiencyPct).toBeGreaterThan(mining.currentEfficiencyPct);
    expect(mining.swaps[0]!.sourceCoord).toMatch(/P\.\d+ · S\.\d+/);
  });

  it('honors pinned Pals across recalculations', () => {
    const demo = createDemoSaveSnapshot();
    const mining = createBaseFromTemplate('mining', 1, 'b-mining', 'save-base-mining-02');
    // Pin Digtoise 'Old Faithful' to slot 0 of Mining role
    const digtoise = demo.pals.find((p) => p.nickname === 'Old Faithful')!;
    mining.roles[0]!.pinnedPalIds[0] = digtoise.instanceId;

    const res = optimizeMultiBase([mining], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    expect(res.bases[0]!.slots[0]!.isPinned).toBe(true);
    expect(res.bases[0]!.slots[0]!.recommendedPal?.instanceId).toBe(digtoise.instanceId);
  });

  it('protects a Pal explicitly pinned in Base 2 from being stolen by higher-priority Base 1', () => {
    const demo = createDemoSaveSnapshot();
    const base1 = createBaseFromTemplate('main_production', 1, 'b-main', 'save-base-main-01');
    const base2 = createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02');

    // Pin the #1 maxed 4★ Anubis (which Base 1 desperately wants for Handiwork!) into Base 2 slot 0
    const bestAnubis = demo.pals.find(
      (p) => p.speciesId === 'Anubis' && p.condenseRank === 4 && p.location.type === 'base',
    )!;
    base2.roles[0]!.pinnedPalIds[0] = bestAnubis.instanceId;

    const res = optimizeMultiBase([base1, base2], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const b1Res = res.bases.find((b) => b.baseId === 'b-main')!;
    const b2Res = res.bases.find((b) => b.baseId === 'b-mining')!;

    expect(b2Res.slots[0]!.isPinned).toBe(true);
    expect(b2Res.slots[0]!.recommendedPal?.instanceId).toBe(bestAnubis.instanceId);
    expect(b1Res.slots.some((s) => s.recommendedPal?.instanceId === bestAnubis.instanceId)).toBe(false);
    // Also confirm realistic calibrated endgame efficiencies on Demo bases
    expect(b1Res.projectedEfficiencyPct).toBeGreaterThanOrEqual(75);
    expect(b2Res.projectedEfficiencyPct).toBeGreaterThanOrEqual(70);
  });

  it('computes honest Roster Fit % (up to 100%) on early-game Lv 1-2 saves without fabricated +15% empty-slot gains', () => {
    const earlyPals: ParsedPal[] = [
      {
        instanceId: 'e-1',
        speciesId: 'PinkCat',
        gender: 'Female',
        level: 8,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'base', baseId: 'save-b1', baseName: 'Base 1', slot: 1, label: 'Base 1 · S.1' },
      },
      {
        instanceId: 'e-2',
        speciesId: 'Baphomet',
        gender: 'Male',
        level: 14,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_up1'],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
      },
      {
        instanceId: 'e-3',
        speciesId: 'CatBat',
        gender: 'Male',
        level: 15,
        isAlpha: false,
        isLucky: false,
        condenseRank: 0,
        workSpeedSoulRank: 0,
        passives: [],
        appliedBooks: {},
        location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' },
      },
    ];

    const base = createBaseFromTemplate('mining', 1, 'b-early', 'save-b1');
    base.maxSlots = 2;
    base.roles = [{ id: 'r-mine', role: 'mining', label: 'Mining', count: 2, pinnedPalIds: {} }];

    const res = optimizeMultiBase([base], earlyPals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const b = res.bases[0]!;
    // All 2 slots filled by our own best miners -> Roster Fit reaches 100% (never 1%-3%!)
    expect(b.projectedEfficiencyPct).toBe(100);
    expect(b.avgSuitabilityLevel).toBeGreaterThanOrEqual(2);

    // Empty-slot deployment must never fabricate +15%
    const emptyDeploy = b.swaps.find((s) => s.actionType === 'deploy_empty');
    expect(emptyDeploy).toBeDefined();
    expect(emptyDeploy!.gainPct).toBe(0);
    expect(emptyDeploy!.gainLabel).toBe('Vult slot');
  });

  it('scales Lv 10 imported bases to exact 10/10 slots and omits aura_support when player owns no Shroomer', () => {
    const scaled = createScaledBaseForSaveCamp(
      {
        baseId: 'camp-10',
        name: 'Base 1',
        workerInstanceIds: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w10'],
        detectedBreedingPens: 0,
        baseCampLevel: 10,
      },
      1,
      'main_production',
      new Set(['baphomet', 'catbat', 'sheepball']),
    );

    expect(scaled.maxSlots).toBe(10);
    expect(scaled.roles.some((r) => r.role === 'aura_support')).toBe(false);
    const totalSlots = scaled.roles.reduce((s, r) => s + r.count, 0);
    expect(totalSlots).toBe(10);
  });

  it('caps currentEfficiencyPct <= 99 whenever pending swaps remain (never 100% + swaps contradiction)', () => {
    // 10 strong deployed miners + 1 slightly weaker worker that triggers a small swap (~0.4% base delta -> rounds to 100% without cap)
    const pals: ParsedPal[] = [];
    for (let i = 0; i < 9; i++) {
      pals.push({
        instanceId: `mine-top-${i}`,
        speciesId: 'BlackMetalDragon',
        gender: 'Male',
        level: 55,
        isAlpha: false,
        isLucky: false,
        condenseRank: 4,
        workSpeedSoulRank: 20,
        passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
        appliedBooks: {},
        location: { type: 'base', baseId: 'save-b-cap', baseName: 'Base 1', slot: i + 1, label: `Base 1 · S.0${i + 1}` },
      });
    }
    // 10th deployed slot has a tiny weak worker while a slightly better one sits in Palbox
    pals.push({
      instanceId: 'cool-weak',
      speciesId: 'Penguin',
      gender: 'Female',
      level: 10,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-b-cap', baseName: 'Base 1', slot: 10, label: 'Base 1 · S.10' },
    });
    pals.push({
      instanceId: 'cool-better',
      speciesId: 'Penguin',
      gender: 'Male',
      level: 12,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: ['CraftSpeed_up1'],
      appliedBooks: {},
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    });

    const base = createBaseFromTemplate('mining', 1, 'b-cap', 'save-b-cap');
    base.maxSlots = 10;
    base.roles = [
      { id: 'r-mine', role: 'mining', label: 'Mining', count: 9, pinnedPalIds: {} },
      { id: 'r-cool', role: 'cooling', label: 'Cooling', count: 1, pinnedPalIds: {} },
    ];

    const res = optimizeMultiBase([base], pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const b = res.bases[0]!;
    expect(b.swaps.length).toBeGreaterThan(0);
    expect(b.projectedEfficiencyPct).toBe(100);
    expect(b.currentEfficiencyPct).toBeLessThanOrEqual(99);
    expect(b.currentEfficiencyPct).toBeLessThan(b.projectedEfficiencyPct);
  });

  it('always includes the readable work role name in buildSwapReasonLine (never bare "Lv 3")', () => {
    const electricPal: ParsedPal = {
      instanceId: 'elec-1',
      speciesId: 'ThunderDragonMan',
      gender: 'Male',
      level: 9,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const score = evaluatePalForRole(electricPal, 'generating_electricity', { nightMode247: false });
    const reason = buildSwapReasonLine('generating_electricity', null, score, 'Orserk', null);
    expect(reason).toContain('Electricity Lv');
    expect(reason).not.toMatch(/^Lv \d+$/);
  });

  it('starts custom template truly empty (0 roles, no forced miners) and optimizes safely alongside populated bases', () => {
    const demo = createDemoSaveSnapshot();
    const customBase = createBaseFromTemplate('custom', 1, 'b-custom-empty', undefined, 10);
    expect(customBase.roles).toEqual([]);
    expect(customBase.maxSlots).toBe(10);

    const miningBase = createBaseFromTemplate('mining', 2, 'b-mining', 'save-base-mining-02');
    const res = optimizeMultiBase([customBase, miningBase], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const emptyRes = res.bases[0]!;
    expect(emptyRes.configuredSlotCount).toBe(0);
    expect(emptyRes.assignedCount).toBe(0);
    expect(emptyRes.slots).toEqual([]);
    expect(emptyRes.swaps).toEqual([]);
    expect(emptyRes.currentEfficiencyPct).toBe(0);
    expect(emptyRes.projectedEfficiencyPct).toBe(0);
    expect(res.bases[1]!.assignedCount).toBeGreaterThan(0);
  });

  it('idempotently merges self_food and cake_ranch modules without duplicating existing roles', () => {
    const base = createBaseFromTemplate('custom', 1, 'b-mod');
    expect(getModuleStatus(base.roles, 'self_food')).toMatchObject({ active: false, missingSlots: 4 });

    // Pre-existing Kindling role should be reused (partial merge adds only 3 missing food roles)
    const withKindling = [
      { id: 'existing-kindling', role: 'kindling' as const, label: 'Kindling · Smelting', count: 2, pinnedPalIds: {} },
    ];
    expect(getModuleStatus(withKindling, 'self_food')).toMatchObject({ active: false, missingSlots: 3 });

    const mergedOnce = mergeBaseModuleRoles(base.id, withKindling, 'self_food');
    expect(mergedOnce.length).toBe(4);
    expect(mergedOnce.filter((r) => r.role === 'kindling').length).toBe(1);
    expect(mergedOnce.find((r) => r.role === 'kindling')!.count).toBe(2);
    expect(getModuleStatus(mergedOnce, 'self_food')).toMatchObject({ active: true, missingSlots: 0 });

    // Applying self_food a second time must be 100% idempotent (zero duplicates)
    const mergedTwice = mergeBaseModuleRoles(base.id, mergedOnce, 'self_food');
    expect(mergedTwice.length).toBe(4);

    // Cake & Ranch adds 3 species-locked ranch roles idempotently
    const withRanch = mergeBaseModuleRoles(base.id, mergedTwice, 'cake_ranch');
    expect(withRanch.length).toBe(7);
    expect(getModuleStatus(withRanch, 'cake_ranch')).toMatchObject({ active: true, missingSlots: 0 });
    expect(mergeBaseModuleRoles(base.id, withRanch, 'cake_ranch').length).toBe(7);
  });

  it('applies base-wide defaultWorkTraits to production roles while preserving specialist profiles unless explicitly overridden', () => {
    const chillTraits = ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'];
    const base = createBaseFromTemplate('custom', 1, 'b-traits');
    base.defaultWorkTraits = chillTraits;

    // Work/production roles inherit base.defaultWorkTraits
    expect(resolveDesiredTraitsForSlot(base, { role: 'planting' })).toEqual(chillTraits);
    expect(resolveDesiredTraitsForSlot(base, { role: 'mining' })).toEqual(chillTraits);
    expect(resolveDesiredTraitsForSlot(base, { role: 'kindling' })).toEqual(chillTraits);

    // Specialist roles stay exempt by default (Move Speed / Cooling Sustain / Breeding / Aura)
    expect(resolveDesiredTraitsForSlot(base, { role: 'transporting' })).toBeUndefined();
    expect(resolveDesiredTraitsForSlot(base, { role: 'cooling' })).toBeUndefined();
    expect(resolveDesiredTraitsForSlot(base, { role: 'breeding_pen' })).toBeUndefined();
    expect(resolveDesiredTraitsForSlot(base, { role: 'aura_support' })).toBeUndefined();

    // Explicit per-role customTraits ALWAYS win (even on specialist roles)
    const customTransport = ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Nocturnal'];
    expect(
      resolveDesiredTraitsForSlot(base, { role: 'transporting', customTraits: customTransport }),
    ).toEqual(customTransport);
  });

  it('keeps mergeBaseModuleRoles strictly idempotent even when both inactive (count:0) and active (count:2) matching roles exist', () => {
    const roles = [
      { id: 'k-zero', role: 'kindling' as const, label: 'Kindling (old)', count: 0, pinnedPalIds: {} },
      { id: 'k-active', role: 'kindling' as const, label: 'Kindling (active)', count: 2, pinnedPalIds: {} },
      { id: 'p-1', role: 'planting' as const, label: 'Planting', count: 1, pinnedPalIds: {} },
      { id: 'w-1', role: 'watering' as const, label: 'Watering', count: 1, pinnedPalIds: {} },
      { id: 'g-1', role: 'gathering' as const, label: 'Gathering', count: 1, pinnedPalIds: {} },
    ];
    expect(getModuleStatus(roles, 'self_food')).toMatchObject({ active: true, missingSlots: 0 });
    const merged = mergeBaseModuleRoles('b-idem', roles, 'self_food');
    expect(merged.find((r) => r.id === 'k-zero')!.count).toBe(0);
    expect(merged.find((r) => r.id === 'k-active')!.count).toBe(2);
    expect(merged).toHaveLength(5);
  });

  it('never scores non-aura Pals for aura_support and deduplicates + species-locks aura_support in store actions', () => {
    const lamball: ParsedPal = {
      instanceId: 'lamb-1',
      speciesId: 'SheepBall',
      gender: 'Male',
      level: 50,
      isAlpha: false,
      isLucky: false,
      condenseRank: 4,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const shroomerNoct: ParsedPal = {
      ...lamball,
      instanceId: 'shroom-1',
      speciesId: 'MushroomDragon_Dark',
    };
    expect(evaluatePalForRole(lamball, 'aura_support', { nightMode247: true }).totalScore).toBe(0);
    expect(evaluatePalForRole(shroomerNoct, 'aura_support', { nightMode247: true }).totalScore).toBeGreaterThan(0);

    // Store regression: clicking + SAN Aura twice increments existing species-locked row instead of duplicating
    const store = useAppStore.getState();
    const customId = store.addBaseFromTemplate('custom');
    store.addRoleToBase(customId, 'aura_support', 'SAN Aura Support');
    store.addRoleToBase(customId, 'aura_support', 'SAN Aura Support');
    store.updateBaseDefaultWorkTraits(customId, [
      'Artisan',
      'CraftSpeed_up2', // duplicate alias of Artisan!
      'Workaholic',
      'Nocturnal',
      'Serious',
      'Diet Lover', // >4 cap!
    ]);

    const updated = useAppStore.getState().bases.find((b) => b.id === customId)!;
    expect(updated.roles.filter((r) => r.role === 'aura_support')).toHaveLength(1);
    expect(updated.roles[0]!.count).toBe(2);
    expect(updated.roles[0]!.requiredSpeciesIds).toEqual(['MushroomDragon_Dark', 'MushroomDragon']);
    expect(updated.defaultWorkTraits).toEqual([
      'CraftSpeed_up2',
      'PAL_Sanity_Down_2',
      'Nocturnal',
      'CraftSpeed_up1',
    ]);

    // Portable JSON round-trip + sanitizePersistedBases preserve normalized defaultWorkTraits cleanly
    const exported = JSON.parse(useAppStore.getState().exportPortableJson());
    const exportedCustom = exported.config.bases.find((b: { id: string }) => b.id === customId);
    expect(exportedCustom.defaultWorkTraits).toEqual(updated.defaultWorkTraits);
    const sanitized = sanitizePersistedBases([
      { ...updated, defaultWorkTraits: ['Artisan', 'CraftSpeed_up2'] },
    ]);
    expect(sanitized[0]!.defaultWorkTraits).toEqual(['CraftSpeed_up2']);

    // Cleanup test base
    store.removeBase(customId);
  });

  it('exposes identical swapId, swapActionType, and swapReasonLine on AssignedSlotResult as LiveActionQueue and explains edge-case deltas', () => {
    const demo = createDemoSaveSnapshot();
    const bases = [createBaseFromTemplate('mining', 1, 'b-mining', 'save-base-mining-02')];
    const opt = optimizeMultiBase(bases, demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const res = opt.bases[0]!;
    expect(res.swaps.length).toBeGreaterThan(0);
    for (const swap of res.swaps) {
      const matchingSlot = res.slots.find((s) => s.displaySlotNumber === swap.slotNumber);
      expect(matchingSlot).toBeDefined();
      expect(matchingSlot!.swapId).toBe(swap.id);
      expect(matchingSlot!.swapActionType).toBe(swap.actionType);
      expect(matchingSlot!.swapReasonLine).toBe(swap.reasonLine);
    }

    // Edge case 1: Unsuitable current Pal (Mining Lv 0) -> explicit "Geen Mining → Mining Lv X"
    const unsuitable: ParsedPal = {
      instanceId: 'no-mine',
      speciesId: 'Penguin',
      gender: 'Male',
      level: 10,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-edge', baseName: 'Base 1', slot: 1, label: 'Base 1 · S.01' },
    };
    const miner: ParsedPal = {
      ...unsuitable,
      instanceId: 'good-mine',
      speciesId: 'DrillGame',
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const curUnsuitableScore = evaluatePalForRole(unsuitable, 'mining', { nightMode247: false });
    const recMinerScore = evaluatePalForRole(miner, 'mining', { nightMode247: false });
    expect(buildSwapReasonLine('mining', curUnsuitableScore, recMinerScore, 'Digtoise', 'Pengullet')).toContain(
      'Geen Mining → Mining Lv',
    );

    // Edge case 2: Equal level, negative WS trait vs neutral -> explicit "-30% → 0% WS"
    const slackerMiner: ParsedPal = { ...miner, instanceId: 'slacker', passives: ['CraftSpeed_down2'] };
    const slackerScore = evaluatePalForRole(slackerMiner, 'mining', { nightMode247: false });
    expect(buildSwapReasonLine('mining', slackerScore, recMinerScore, 'Digtoise', 'Digtoise')).toContain(
      '-30% → 0% WS',
    );

    // Edge case 3: Equal level, Move Speed delta -> explicit "0% → +30% Move Speed"
    const slowHauler: ParsedPal = { ...miner, instanceId: 'slow-h', speciesId: 'Anubis', passives: [] };
    const fastHauler: ParsedPal = { ...slowHauler, instanceId: 'fast-h', passives: ['MoveSpeed_up_3'] };
    const slowScore = evaluatePalForRole(slowHauler, 'transporting', { nightMode247: false });
    const fastScore = evaluatePalForRole(fastHauler, 'transporting', { nightMode247: false });
    expect(buildSwapReasonLine('transporting', slowScore, fastScore, 'Anubis', 'Anubis')).toContain(
      '0% → +30% Move Speed',
    );

    // Edge case 4: Pinning an unsuitable active Pal cancels the swap and keeps isPinned === true
    const edgeBase = createBaseFromTemplate('custom', 1, 'b-pin-unsuitable', 'b-edge');
    edgeBase.roles = [
      {
        id: 'r-mine-edge',
        role: 'mining',
        label: 'Mining',
        count: 1,
        pinnedPalIds: { 0: unsuitable.instanceId },
      },
    ];
    const pinnedOpt = optimizeMultiBase([edgeBase], [unsuitable, miner], {
      nightMode247: false,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const pinnedSlot = pinnedOpt.bases[0]!.slots[0]!;
    expect(pinnedSlot.isPinned).toBe(true);
    expect(pinnedSlot.recommendedPal?.instanceId).toBe(unsuitable.instanceId);
    expect(pinnedOpt.bases[0]!.swaps).toHaveLength(0);

    // Edge case 5: Custom Chill traits win despite lower raw WS -> must explicitly mention "+2 gewenste traits"
    const chillTraits = ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2', 'Nocturnal'];
    const fastOnlyMiner: ParsedPal = { ...miner, instanceId: 'ws-only', passives: ['CraftSpeed_up1'] };
    const chillMiner: ParsedPal = {
      ...miner,
      instanceId: 'chill-miner',
      passives: ['PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
    };
    const fastOnlyScore = evaluatePalForRole(fastOnlyMiner, 'mining', {
      nightMode247: false,
      customDesiredTraits: chillTraits,
    });
    const chillScore = evaluatePalForRole(chillMiner, 'mining', {
      nightMode247: false,
      customDesiredTraits: chillTraits,
    });
    const chillReason = buildSwapReasonLine('mining', fastOnlyScore, chillScore, 'Digtoise', 'Digtoise');
    expect(chillReason).toContain('+2 gewenste traits');

    // Edge case 6: Same-species Aura ★-rank upgrade & equal-★ Ranch WS upgrade
    const shroom0: ParsedPal = { ...miner, instanceId: 'sh-0', speciesId: 'MushroomDragon_Dark', condenseRank: 0 };
    const shroom3: ParsedPal = { ...shroom0, instanceId: 'sh-3', condenseRank: 3 };
    const auraReason = buildSwapReasonLine(
      'aura_support',
      evaluatePalForRole(shroom0, 'aura_support', { nightMode247: true }),
      evaluatePalForRole(shroom3, 'aura_support', { nightMode247: true }),
      'Shroomer Noct',
      'Shroomer Noct',
    );
    expect(auraReason).toContain('★0 → ★3');

    const cowPlain: ParsedPal = { ...miner, instanceId: 'cow-0', speciesId: 'CowPal', passives: [] };
    const cowArtisan: ParsedPal = { ...cowPlain, instanceId: 'cow-1', passives: ['CraftSpeed_up2'] };
    const ranchReason = buildSwapReasonLine(
      'ranch_specific',
      evaluatePalForRole(cowPlain, 'ranch_specific', { nightMode247: false, requiredSpeciesIds: ['CowPal'] }),
      evaluatePalForRole(cowArtisan, 'ranch_specific', { nightMode247: false, requiredSpeciesIds: ['CowPal'] }),
      'Mozzarina',
      'Mozzarina',
    );
    expect(ranchReason).toContain('0% → +50% WS');
  });

  it('surfaces all active save-base Pals as freeActiveWorkers on 0-role & partial-quota bases, tracks cross-base claims, and honors protection', () => {
    const demo = createDemoSaveSnapshot();
    const miningWorkers = demo.pals.filter(
      (p) => p.location.type === 'base' && p.location.baseId === 'save-base-mining-02',
    );
    expect(miningWorkers.length).toBeGreaterThan(5);

    // 1. 0 fixed roles on a save-linked base (#1 free, #2 fixed Main Production)
    const freeBase = createBaseFromTemplate('custom', 1, 'b-free-mining', 'save-base-mining-02');
    const fixedBase = createBaseFromTemplate('main_production', 2, 'b-fixed-main', 'save-base-main-01');
    const optFree = optimizeMultiBase([freeBase, fixedBase], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });

    const freeRes = optFree.bases[0]!;
    expect(freeRes.configuredSlotCount).toBe(0);
    expect(freeRes.swaps).toHaveLength(0);
    expect(freeRes.activeInSaveCount).toBe(miningWorkers.length);
    expect(freeRes.freeActiveWorkers.length).toBe(miningWorkers.length);
    // Sorted by in-game slot ascending
    for (let i = 1; i < freeRes.freeActiveWorkers.length; i++) {
      expect(freeRes.freeActiveWorkers[i]!.pal.location.slot ?? 999).toBeGreaterThanOrEqual(
        freeRes.freeActiveWorkers[i - 1]!.pal.location.slot ?? 0,
      );
    }
    // Check inferPrimaryRoleForPal includes ★4 condense + Applied Books
    const digtoiseWithBook = miningWorkers.find((p) => p.nickname === 'Old Faithful')!;
    const inferred = inferPrimaryRoleForPal(digtoiseWithBook);
    expect(inferred.inferredRole).toBe('mining');
    expect(inferred.topSuitabilities[0]!.effectiveLevel).toBeGreaterThanOrEqual(4);

    // ★4 Shroomer Noct (base work Lv 2 -> effective Lv 3) must STILL infer aura_support, while Lv 3 base Lullu infers planting
    const shroomer4Star: ParsedPal = {
      ...digtoiseWithBook,
      instanceId: 'shroom-4star',
      speciesId: 'MushroomDragon_Dark',
      condenseRank: 4,
      appliedBooks: {},
    };
    const lulluWorker: ParsedPal = {
      ...shroomer4Star,
      instanceId: 'lullu-1',
      speciesId: 'LeafPrincess',
      condenseRank: 0,
    };
    expect(inferPrimaryRoleForPal(shroomer4Star).inferredRole).toBe('aura_support');
    expect(inferPrimaryRoleForPal(lulluWorker).inferredRole).toBe('planting');

    // 2. Partial quota (only 2 Mining slots) leaves remaining active workers in freeActiveWorkers without duplicates
    const partialBase = createBaseFromTemplate('custom', 1, 'b-partial-mining', 'save-base-mining-02');
    partialBase.roles = [{ id: 'r-m2', role: 'mining', label: 'Mining', count: 2, pinnedPalIds: {} }];
    const optPartial = optimizeMultiBase([partialBase], demo.pals, {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const partialRes = optPartial.bases[0]!;
    expect(partialRes.configuredSlotCount).toBe(2);
    expect(partialRes.freeActiveWorkers.length).toBe(miningWorkers.length - 2);
    const fixedCurrentIds = new Set(partialRes.slots.map((s) => s.currentPal?.instanceId).filter(Boolean));
    for (const fw of partialRes.freeActiveWorkers) {
      expect(fixedCurrentIds.has(fw.pal.instanceId)).toBe(false);
    }

    // 3. Cross-base claim detection & 🔒 protection keeps Pal visible on free base while blocking recruitment
    const freePal: ParsedPal = {
      instanceId: 'free-anubis',
      speciesId: 'Anubis',
      gender: 'Male',
      level: 50,
      isAlpha: false,
      isLucky: false,
      condenseRank: 4,
      workSpeedSoulRank: 0,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-free', baseName: 'Vrije Base', slot: 1, label: 'Vrije Base · S.01' },
    };
    const b1Free = createBaseFromTemplate('custom', 1, 'cfg-free', 'save-free');
    const b2Fixed = createBaseFromTemplate('custom', 2, 'cfg-fixed', 'save-fixed');
    b2Fixed.roles = [{ id: 'r-hw', role: 'handiwork', label: 'Handiwork', count: 1, pinnedPalIds: {} }];

    const claimedOpt = optimizeMultiBase([b1Free, b2Fixed], [freePal], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    expect(claimedOpt.bases[0]!.freeActiveWorkers[0]!.claimedByBaseId).toBe('cfg-fixed');
    expect(claimedOpt.bases[0]!.freeActiveWorkers[0]!.claimedByBaseName).toBe(b2Fixed.name);

    const protectedOpt = optimizeMultiBase([b1Free, b2Fixed], [freePal], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(['free-anubis']),
    });
    expect(protectedOpt.bases[0]!.freeActiveWorkers).toHaveLength(1);
    expect(protectedOpt.bases[0]!.freeActiveWorkers[0]!.isProtected).toBe(true);
    expect(protectedOpt.bases[0]!.freeActiveWorkers[0]!.claimedByBaseId).toBeUndefined();
    expect(protectedOpt.bases[1]!.assignedCount).toBe(0);
  });

  it('supports clickable multi-skill requirements in Vrij beheer with strict AND matching, anti-self-cannibalization, conflict-free swaps & protection', () => {
    const incineram1: ParsedPal = {
      instanceId: 'incin-1',
      speciesId: 'Baphomet', // Incineram: Handiwork 2, Transport 2, Mining 1, Kindling 1
      gender: 'Male',
      level: 25,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-hybrid', baseName: 'Hybrid Base', slot: 1, label: 'Hybrid Base · S.01' },
    };
    const incineram2: ParsedPal = {
      ...incineram1,
      instanceId: 'incin-2',
      location: { type: 'base', baseId: 'save-hybrid', baseName: 'Hybrid Base', slot: 2, label: 'Hybrid Base · S.02' },
    };
    // Neighbor Pal on the SAME base -> must NEVER be recommended as replacement (anti-self-cannibalization!)
    const neighborBlazamut: ParsedPal = {
      ...incineram1,
      instanceId: 'neighbor-blaza',
      speciesId: 'KingBahamut', // Blazamut: Mining 4, Kindling 3
      level: 45,
      location: { type: 'base', baseId: 'save-hybrid', baseName: 'Hybrid Base', slot: 3, label: 'Hybrid Base · S.03' },
    };
    // Palbox Astegon: Mining 4 ONLY (no Kindling!) -> eligible for Incineram #2 (Mining only), NEVER Incineram #1 (Mining + Kindling)
    const palboxAstegon: ParsedPal = {
      ...incineram1,
      instanceId: 'box-astegon',
      speciesId: 'BlackMetalDragon',
      level: 45,
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    // Palbox Reptyro: Mining 3 + Kindling 3 -> eligible for Incineram #1 (Mining + Kindling)!
    const palboxReptyro: ParsedPal = {
      ...incineram1,
      instanceId: 'box-reptyro',
      speciesId: 'VolcanicMonster',
      level: 40,
      location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
    };

    // Multi-skill scoring order-independence & strict AND check
    const mk = evaluatePalForWorkSet(palboxReptyro, ['mining', 'kindling'], { nightMode247: true });
    const km = evaluatePalForWorkSet(palboxReptyro, ['kindling', 'mining'], { nightMode247: true });
    expect(mk.totalScore).toBe(km.totalScore);
    expect(mk.totalScore).toBeGreaterThan(0);
    // Astegon lacks Kindling -> MUST score 0 on ['mining', 'kindling']
    expect(evaluatePalForWorkSet(palboxAstegon, ['mining', 'kindling'], { nightMode247: true }).totalScore).toBe(0);

    const hybridBase = createBaseFromTemplate('custom', 1, 'cfg-hybrid', 'save-hybrid');
    hybridBase.freeWorkerRequirements = {
      'incin-1': ['mining', 'kindling'],
      'incin-2': ['mining'],
    };

    const opt = optimizeMultiBase(
      [hybridBase],
      [incineram1, incineram2, neighborBlazamut, palboxAstegon, palboxReptyro],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set() },
    );

    const res = opt.bases[0]!;
    const fw1 = res.freeActiveWorkers.find((w) => w.pal.instanceId === 'incin-1')!;
    const fw2 = res.freeActiveWorkers.find((w) => w.pal.instanceId === 'incin-2')!;
    // All 4 work suitabilities of Incineram must be exposed (not truncated to 3)
    expect(fw1.allSuitabilities.length).toBeGreaterThanOrEqual(4);
    expect(fw1.recommendedReplacement?.instanceId).toBe('box-reptyro'); // NOT neighbor-blaza, NOT box-astegon!
    expect(fw1.swapReasonLine).toContain('Mining');
    expect(fw1.swapReasonLine).toContain('Kindling');
    expect(fw2.recommendedReplacement?.instanceId).toBe('box-astegon');
    expect(res.swaps).toHaveLength(2);

    // Conflict-free test: 2 free Incinerams both requiring ONLY Mining with 1 Palbox Astegon -> Astegon assigned at most once
    hybridBase.freeWorkerRequirements = { 'incin-1': ['mining'], 'incin-2': ['mining'] };
    const conflictOpt = optimizeMultiBase(
      [hybridBase],
      [incineram1, incineram2, palboxAstegon],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set() },
    );
    const chosenIds = conflictOpt.bases[0]!.freeActiveWorkers
      .map((w) => w.recommendedReplacement?.instanceId)
      .filter(Boolean);
    expect(chosenIds).toEqual(['box-astegon']);

    // Protecting incin-1 blocks its replacement swap
    const protOpt = optimizeMultiBase(
      [hybridBase],
      [incineram1, palboxAstegon],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set(['incin-1']) },
    );
    expect(protOpt.bases[0]!.freeActiveWorkers[0]!.recommendedReplacement).toBeUndefined();
    expect(protOpt.bases[0]!.swaps).toHaveLength(0);

    // Store toggle/clear + sanitizePersistedBases round-trip
    const store = useAppStore.getState();
    const cid = store.addBaseFromTemplate('custom');
    store.toggleFreeWorkerRequirement(cid, 'incin-1', 'mining');
    store.toggleFreeWorkerRequirement(cid, 'incin-1', 'kindling');
    expect(useAppStore.getState().bases.find((b) => b.id === cid)!.freeWorkerRequirements).toEqual({
      'incin-1': ['mining', 'kindling'],
    });
    store.clearFreeWorkerRequirements(cid, 'incin-1');
    expect(useAppStore.getState().bases.find((b) => b.id === cid)!.freeWorkerRequirements).toBeUndefined();
    store.removeBase(cid);
  });

  it('enforces Palworld Ranch drop compatibility: never replaces Mozzarina (Milk) with Depresso (Venom Gland), while upgrading same-drop Wool ranchers (Lamball -> Melpaca)', () => {
    // Data completeness invariant: every farming Pal in pals.json has verified ranchDrops
    const missingDrops = ALL_SPECIES.filter(
      (sp) => (sp.workSuitabilities.farming ?? 0) > 0 && (!sp.ranchDrops || sp.ranchDrops.length === 0),
    );
    expect(missingDrops).toEqual([]);

    // Compatibility matrix checks
    expect(areRanchDropsCompatible('CowPal', 'NegativeKoala')).toBe(false); // Milk vs Venom Gland
    expect(areRanchDropsCompatible('CowPal', 'CowPal')).toBe(true);
    expect(areRanchDropsCompatible('SheepBall', 'Alpaca')).toBe(true); // Wool -> Wool
    expect(areRanchDropsCompatible('SheepBall', 'WoolFox')).toBe(true); // Wool -> Wool
    expect(areRanchDropsCompatible('LazyCatfish', 'LazyCatfish_Gold')).toBe(true); // Oil -> Oil + Gold
    expect(areRanchDropsCompatible('LazyCatfish_Gold', 'LazyCatfish')).toBe(false); // Never lose Gold Coin
    expect(areRanchDropsCompatible('CuteFox', 'Bastet')).toBe(false); // Vixy must not lose Spheres/Arrows to Mau
    expect(areRanchDropsCompatible('DarkCrow', 'CandleGhost')).toBe(true); // Bone -> Bone

    const mozzarina: ParsedPal = {
      instanceId: 'base-mozz',
      speciesId: 'CowPal',
      gender: 'Female',
      level: 20,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-ranch', baseName: 'Ranch Base', slot: 1, label: 'Ranch Base · S.01' },
    };
    const depresso: ParsedPal = {
      ...mozzarina,
      instanceId: 'box-depresso',
      speciesId: 'NegativeKoala',
      condenseRank: 4, // Even a ★4 Dark Depresso must NEVER replace Mozzarina!
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const lamball: ParsedPal = {
      ...mozzarina,
      instanceId: 'base-lamball',
      speciesId: 'SheepBall',
      location: { type: 'base', baseId: 'save-ranch', baseName: 'Ranch Base', slot: 2, label: 'Ranch Base · S.02' },
    };
    const melpaca: ParsedPal = {
      ...mozzarina,
      instanceId: 'box-melpaca',
      speciesId: 'Alpaca', // Farming Lv 2 Wool > Lamball Farming Lv 1 Wool
      location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
    };

    // 1. Vrij beheer with `farming` required on Mozzarina & Lamball
    const freeRanch = createBaseFromTemplate('custom', 1, 'cfg-free-ranch', 'save-ranch');
    freeRanch.freeWorkerRequirements = {
      'base-mozz': ['farming'],
      'base-lamball': ['farming'],
    };
    const freeOpt = optimizeMultiBase(
      [freeRanch],
      [mozzarina, depresso, lamball, melpaca],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set() },
    );
    const fwMozz = freeOpt.bases[0]!.freeActiveWorkers.find((w) => w.pal.instanceId === 'base-mozz')!;
    const fwLamb = freeOpt.bases[0]!.freeActiveWorkers.find((w) => w.pal.instanceId === 'base-lamball')!;
    expect(fwMozz.recommendedReplacement).toBeUndefined(); // Depresso rejected!
    expect(fwLamb.recommendedReplacement?.instanceId).toBe('box-melpaca'); // Same-drop Wool upgrade accepted!

    // 2. Fixed generic `farming` slot on a save-linked base must ALSO never swap Mozzarina -> Depresso
    const fixedRanch = createBaseFromTemplate('custom', 1, 'cfg-fixed-ranch', 'save-ranch');
    fixedRanch.roles = [{ id: 'r-farm-gen', role: 'farming', label: 'Ranching · General', count: 1, pinnedPalIds: {} }];
    const fixedOpt = optimizeMultiBase(
      [fixedRanch],
      [mozzarina, depresso],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set() },
    );
    expect(fixedOpt.bases[0]!.swaps).toHaveLength(0);
    expect(fixedOpt.bases[0]!.slots[0]!.recommendedPal?.instanceId).toBe('base-mozz');

    // 3. Critical cross-base regression: if Priority #1 base already claimed `base-mozz`, Priority #2's generic
    //    `farming` slot must NEITHER double-assign `base-mozz` NOR fall back to incompatible `box-depresso`!
    const prio1Milk = createBaseFromTemplate('custom', 1, 'cfg-prio1-milk', 'save-other');
    prio1Milk.roles = [
      {
        id: 'r-milk-1',
        role: 'ranch_specific',
        label: 'Ranching · Milk',
        count: 1,
        requiredSpeciesIds: ['CowPal'],
        pinnedPalIds: {},
      },
    ];
    const prio2Generic = createBaseFromTemplate('custom', 2, 'cfg-prio2-gen', 'save-ranch');
    prio2Generic.roles = [{ id: 'r-farm-2', role: 'farming', label: 'Ranching · General', count: 1, pinnedPalIds: {} }];
    const crossOpt = optimizeMultiBase(
      [prio1Milk, prio2Generic],
      [mozzarina, depresso],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set() },
    );
    expect(crossOpt.bases[0]!.slots[0]!.recommendedPal?.instanceId).toBe('base-mozz');
    expect(crossOpt.bases[1]!.slots[0]!.recommendedPal).toBeNull(); // Zero double-assignment & zero Depresso!
    expect(crossOpt.assignedPalIds['base-mozz']).toBe('cfg-prio1-milk');
    expect(crossOpt.assignedPalIds['box-depresso']).toBeUndefined();
  });

  it('guarantees canonical order-independence for evaluatePalForWorkSet, prevents sub-4% candidate theft, and preserves freeWorkerRequirements on sanitize', () => {
    // 1. Order-independence for ['transporting', 'cooling'] and ['farming', 'mining']
    const vanwyrmCryst: ParsedPal = {
      instanceId: 'vc-1',
      speciesId: 'BirdDragon_Ice', // Vanwyrm Cryst: Cooling 2 + Transporting 3
      gender: 'Male',
      level: 35,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: ['CraftSpeed_up2', 'MoveSpeed_up_3'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-ord', baseName: 'Ord', slot: 1, label: 'Ord · S.01' },
    };
    const tc = evaluatePalForWorkSet(vanwyrmCryst, ['transporting', 'cooling'], { nightMode247: true });
    const ct = evaluatePalForWorkSet(vanwyrmCryst, ['cooling', 'transporting'], { nightMode247: true });
    expect(tc.totalScore).toBeGreaterThan(0);
    expect(tc.totalScore).toBe(ct.totalScore);
    expect(tc.matchedTraits).toEqual(ct.matchedTraits);
    expect(tc.missingTraits).toEqual(ct.missingTraits);
    expect(tc.badges).toEqual(ct.badges);
    // Neither transporting nor cooling scales on Work Speed -> must never emit misleading WS detail
    expect(tc.metricDetail).toBeDefined();
    expect(tc.metricDetail).not.toContain('WS');

    const vcFast: ParsedPal = { ...vanwyrmCryst, instanceId: 'vc-2', passives: ['CraftSpeed_up3', 'MoveSpeed_up_3', 'MoveSpeed_up_2'] };
    const tcReason = buildMultiSkillSwapReasonLine(
      ['cooling', 'transporting'],
      vanwyrmCryst,
      vcFast,
      ct,
      evaluatePalForWorkSet(vcFast, ['cooling', 'transporting'], { nightMode247: true }),
    );
    expect(tcReason).not.toContain('WS');
    expect(tcReason).toContain('Move Speed');

    const dumud: ParsedPal = {
      ...vanwyrmCryst,
      instanceId: 'dumud-1',
      speciesId: 'LazyCatfish', // Mining + Farming + Transporting
      passives: ['CraftSpeed_up1'],
    };
    const fm = evaluatePalForWorkSet(dumud, ['farming', 'mining'], { nightMode247: true });
    const mf = evaluatePalForWorkSet(dumud, ['mining', 'farming'], { nightMode247: true });
    expect(fm.totalScore).toBe(mf.totalScore);
    expect(fm.matchedTraits).toEqual(mf.matchedTraits);
    expect(fm.missingTraits).toEqual(mf.missingTraits);
    expect(fm.badges).toEqual(mf.badges);

    // 2. Step 4 sub-threshold (<4%) candidate release: workerA only gains ~2% from palboxCand (non-swap),
    //    while workerB gains >50% -> palboxCand MUST go to workerB (never starved by workerA!)
    const workerA: ParsedPal = {
      instanceId: 'w-a',
      speciesId: 'DrillGame', // Mining Lv 3
      gender: 'Male',
      level: 40,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 4, // +12% Souls -> nearly identical to palboxCand (+15% Souls, ~2.7% diff < 4%)
      passives: ['CraftSpeed_up2'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b-sub', baseName: 'Sub', slot: 1, label: 'Sub · S.01' },
    };
    const workerB: ParsedPal = {
      ...workerA,
      instanceId: 'w-b',
      speciesId: 'Baphomet', // Mining Lv 1 -> massive gain from DrillGame!
      workSpeedSoulRank: 0,
      passives: [],
      location: { type: 'base', baseId: 'b-sub', baseName: 'Sub', slot: 2, label: 'Sub · S.02' },
    };
    const palboxCand: ParsedPal = {
      ...workerA,
      instanceId: 'box-cand',
      workSpeedSoulRank: 5, // +15% Souls (~1.8% higher than workerA -> <4% threshold!)
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const subBase = createBaseFromTemplate('custom', 1, 'cfg-sub', 'b-sub');
    subBase.freeWorkerRequirements = { 'w-a': ['mining'], 'w-b': ['mining'] };
    const subOpt = optimizeMultiBase([subBase], [workerA, workerB, palboxCand], {
      nightMode247: false,
      excludePartyPals: true,
      protectedPalIds: new Set(),
    });
    const fwA = subOpt.bases[0]!.freeActiveWorkers.find((w) => w.pal.instanceId === 'w-a')!;
    const fwB = subOpt.bases[0]!.freeActiveWorkers.find((w) => w.pal.instanceId === 'w-b')!;
    expect(fwA.recommendedReplacement).toBeUndefined();
    expect(fwB.recommendedReplacement?.instanceId).toBe('box-cand');

    // 3. sanitizePersistedBases must NOT legacy-auto-upgrade a base that holds user freeWorkerRequirements
    const legacyBase = createBaseFromTemplate('custom', 1, 'cfg-leg', 'save-leg');
    legacyBase.name = 'Base 1';
    legacyBase.maxSlots = 15;
    legacyBase.needsCapacitySync = true;
    legacyBase.freeWorkerRequirements = { 'w-a': ['mining', 'kindling'] };
    const sanitized = sanitizePersistedBases([legacyBase], {
      version: 1,
      sourceType: 'level_sav',
      fileName: 'Level.sav',
      importedAt: new Date().toISOString(),
      isDedicatedServer: false,
      players: [],
      guilds: [],
      bases: [
        {
          baseId: 'save-leg',
          name: 'Base 1',
          baseCampLevel: 10,
          workerInstanceIds: [],
          detectedBreedingPens: 0,
        },
      ],
      pals: [],
      warnings: [],
    });
    expect(sanitized[0]!.roles).toEqual([]);
    expect(sanitized[0]!.freeWorkerRequirements).toEqual({ 'w-a': ['mining', 'kindling'] });
  });

  it('recommends direct same-species Palbox upgrades for "Blijft hier" Ranch Pals while blocking cross-species swaps and cross-base theft', () => {
    const activeMozz: ParsedPal = {
      instanceId: 'ranch-mozz-base4',
      speciesId: 'CowPal',
      gender: 'Female',
      level: 25,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      appliedBooks: {},
      location: { type: 'base', baseId: 'save-b4', baseName: 'Base 4', slot: 1, label: 'Base 4 · S.01' },
    };
    const strongerPalboxMozz: ParsedPal = {
      ...activeMozz,
      instanceId: 'box-mozz-strong',
      condenseRank: 2,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Nocturnal'],
      location: { type: 'palbox', page: 2, slot: 4, label: 'P.2 · S.04' },
    };
    const otherRanchSpecies: ParsedPal = {
      ...activeMozz,
      instanceId: 'box-depresso-strong',
      speciesId: 'NegativeKoala',
      condenseRank: 4,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
      location: { type: 'palbox', page: 2, slot: 5, label: 'P.2 · S.05' },
    };
    const base4 = createBaseFromTemplate('custom', 2, 'cfg-b4', 'save-b4');
    const prio1Base = createBaseFromTemplate('farm_breed_ranch', 1, 'cfg-b1', 'save-b1');

    // Protect activeMozz ("Blijft hier") WITHOUT even clicking a skill chip:
    // 1) Base 1 must NOT steal activeMozz (it can claim box-mozz-strong if Base 1 needs a Milk CowPal, so test isolated base4 first)
    const isolatedOpt = optimizeMultiBase(
      [base4],
      [activeMozz, strongerPalboxMozz, otherRanchSpecies],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set(['ranch-mozz-base4']) },
    );
    const fw = isolatedOpt.bases[0]!.freeActiveWorkers[0]!;
    expect(fw.isProtected).toBe(true);
    expect(fw.inferredRole).toBe('farming');
    expect(fw.recommendedReplacement?.instanceId).toBe('box-mozz-strong');
    expect(fw.isSameSpeciesSwap).toBe(true);
    expect(isolatedOpt.bases[0]!.swaps).toHaveLength(1);
    expect(isolatedOpt.bases[0]!.swaps[0]!.isSameSpeciesUpgrade).toBe(true);
    expect(isolatedOpt.bases[0]!.swaps[0]!.roleLabel).toContain('Milk');
    expect(isolatedOpt.bases[0]!.swaps[0]!.roleLabel).toContain('Blijft hier');

    // 2) Cross-species Palbox candidate alone must NEVER replace a "Blijft hier" Pal
    const crossSpeciesOnlyOpt = optimizeMultiBase(
      [base4],
      [activeMozz, otherRanchSpecies],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set(['ranch-mozz-base4']) },
    );
    expect(crossSpeciesOnlyOpt.bases[0]!.freeActiveWorkers[0]!.recommendedReplacement).toBeUndefined();
    expect(crossSpeciesOnlyOpt.bases[0]!.swaps).toHaveLength(0);

    // 3) Higher-priority Base 1 can NEVER steal protected activeMozz
    const crossBaseOpt = optimizeMultiBase(
      [prio1Base, base4],
      [activeMozz],
      { nightMode247: true, excludePartyPals: true, protectedPalIds: new Set(['ranch-mozz-base4']) },
    );
    const b4Res = crossBaseOpt.bases.find((b) => b.baseId === 'cfg-b4')!;
    expect(b4Res.freeActiveWorkers[0]!.claimedByBaseId).toBeUndefined();
    expect(crossBaseOpt.assignedPalIds['ranch-mozz-base4']).toBeUndefined();
  });

  it('supports SAN Aura & Breeding Pen as free worker reasons and 1-click template/free-manage store conversions', () => {
    const store = useAppStore.getState();
    const baseId = store.addBaseFromTemplate('mining');
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.roles.length).toBeGreaterThan(0);

    // Apply custom mode (Zelf instellen) on existing template base
    store.applyTemplateToBase(baseId, 'custom');
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.roles).toEqual([]);
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.template).toBe('custom');

    // Toggle work skill, then breeding_pen (exclusive), then aura_support (clears breeding_pen)
    store.toggleFreeWorkerRequirement(baseId, 'pal-x', 'mining');
    store.toggleFreeWorkerRequirement(baseId, 'pal-x', 'breeding_pen');
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.freeWorkerRequirements?.['pal-x']).toEqual([
      'breeding_pen',
    ]);
    store.toggleFreeWorkerRequirement(baseId, 'pal-x', 'aura_support');
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.freeWorkerRequirements?.['pal-x']).toEqual([
      'aura_support',
    ]);

    // Apply optional template back, then convertAllBasesToFreeManage
    store.applyTemplateToBase(baseId, 'farm_breed_ranch');
    expect(useAppStore.getState().bases.find((b) => b.id === baseId)!.roles.length).toBeGreaterThan(0);
    store.convertAllBasesToFreeManage();
    expect(useAppStore.getState().bases.every((b) => b.roles.length === 0 && b.template === 'custom')).toBe(true);

    store.removeBase(baseId);
  });

  it('excludes Pals matching configured nickname prefixes (e.g. EXP) from base allocation & swaps and auto-detects recurring prefixes', () => {
    const expAstegon: ParsedPal = {
      instanceId: 'exp-astegon',
      speciesId: 'BlackMetalDragon',
      nickname: 'EXP Astegon',
      gender: 'Male',
      level: 55,
      isAlpha: true,
      isLucky: false,
      condenseRank: 4,
      workSpeedSoulRank: 20,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
      appliedBooks: {},
      location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    };
    const bracketedExp: ParsedPal = {
      ...expAstegon,
      instanceId: 'exp-bracket',
      nickname: '[exp] Orserk',
      location: { type: 'palbox', page: 1, slot: 2, label: 'P.1 · S.02' },
    };
    const numberedExp: ParsedPal = {
      ...expAstegon,
      instanceId: 'exp-num',
      nickname: 'EXP03',
      location: { type: 'palbox', page: 1, slot: 3, label: 'P.1 · S.03' },
    };
    const normalDigtoise: ParsedPal = {
      ...expAstegon,
      instanceId: 'normal-dig',
      speciesId: 'DrillGame',
      nickname: 'Miner EXP', // EXP is NOT a prefix -> must NOT be excluded!
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: [],
      location: { type: 'palbox', page: 1, slot: 4, label: 'P.1 · S.04' },
    };

    expect(getMatchingExcludedPrefix(expAstegon, ['EXP'])).toBe('EXP');
    expect(getMatchingExcludedPrefix(bracketedExp, ['EXP'])).toBe('EXP');
    expect(isPalExcludedByPrefix(numberedExp, ['exp'])).toBe(true);
    expect(isPalExcludedByPrefix(normalDigtoise, ['EXP'])).toBe(false);

    // Auto-detection finds EXP with 3 matching Pals (EXP Astegon, [exp] Orserk, EXP03)
    const suggestions = detectNicknamePrefixSuggestions(
      [expAstegon, bracketedExp, numberedExp, normalDigtoise],
      [],
      2,
    );
    expect(suggestions[0]).toEqual({ prefix: 'EXP', count: 3 });
    expect(
      detectNicknamePrefixSuggestions([expAstegon, bracketedExp, numberedExp], ['exp'], 2),
    ).toEqual([]);

    // Base optimizer must skip EXP Astegon when 'EXP' is excluded, picking normalDigtoise instead
    const miningBase = createBaseFromTemplate('custom', 1, 'cfg-mine-pref', 'save-mine-pref');
    miningBase.roles = [{ id: 'r-m', role: 'mining', label: 'Mining', count: 1, pinnedPalIds: {} }];

    const optWithExp = optimizeMultiBase([miningBase], [expAstegon, normalDigtoise], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
      excludedNicknamePrefixes: [],
    });
    expect(optWithExp.bases[0]!.slots[0]!.recommendedPal?.instanceId).toBe('exp-astegon');

    const optExcluded = optimizeMultiBase([miningBase], [expAstegon, normalDigtoise], {
      nightMode247: true,
      excludePartyPals: true,
      protectedPalIds: new Set(),
      excludedNicknamePrefixes: ['EXP'],
    });
    expect(optExcluded.bases[0]!.slots[0]!.recommendedPal?.instanceId).toBe('normal-dig');
    expect(optExcluded.assignedPalIds['exp-astegon']).toBeUndefined();
  });
});
