import { describe, expect, it } from 'vitest';
import { buildSwapReasonLine, inferPrimaryRoleForPal, optimizeMultiBase } from '../../src/engines/baseOptimizer';
import { evaluatePalForRole } from '../../src/engines/workScore';
import {
  createBaseFromTemplate,
  createScaledBaseForSaveCamp,
  getModuleStatus,
  mergeBaseModuleRoles,
  resolveDesiredTraitsForSlot,
} from '../../src/data/baseTemplates';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import { sanitizePersistedBases, useAppStore } from '../../src/store/useAppStore';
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
});
