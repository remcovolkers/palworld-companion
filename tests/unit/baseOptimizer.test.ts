import { describe, expect, it } from 'vitest';
import { buildSwapReasonLine, optimizeMultiBase } from '../../src/engines/baseOptimizer';
import { evaluatePalForRole } from '../../src/engines/workScore';
import { createBaseFromTemplate, createScaledBaseForSaveCamp } from '../../src/data/baseTemplates';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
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
});
