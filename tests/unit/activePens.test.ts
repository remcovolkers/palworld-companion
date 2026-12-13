import { describe, expect, it } from 'vitest';
import {
  buildStep2TransitionPatch,
  clampEggGoal,
  createOneStepPen,
  createTwoStepPen,
  evaluateActivePen,
  evaluateAllActivePens,
} from '../../src/engines/activePens';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import type { ParsedPal } from '../../src/types/palworld';

function makeHatch(id: string, speciesId: string, gender: 'Male' | 'Female', passives: string[]): ParsedPal {
  return {
    instanceId: id,
    speciesId,
    gender,
    level: 1,
    isAlpha: false,
    isLucky: false,
    condenseRank: 0,
    workSpeedSoulRank: 0,
    passives,
    ivs: { hp: 92, attack: 88, defense: 95 },
    appliedBooks: {},
    location: { type: 'palbox', page: 2, slot: 5, label: 'P.2 · S.05' },
  };
}

describe('Active Breeding Pens Engine', () => {
  it('clamps target egg count cleanly between 1 and 999', () => {
    expect(clampEggGoal(0)).toBe(1);
    expect(clampEggGoal(116)).toBe(116);
    expect(clampEggGoal(5000)).toBe(999);
    expect(clampEggGoal(Number.NaN)).toBe(1);
  });

  it('tracks live bred eggs, baseline diffs, newly hatched matches, and Cakes needed', () => {
    const demo = createDemoSaveSnapshot();
    const pen = createOneStepPen({
      parentASpeciesId: 'Anubis',
      parentBSpeciesId: 'Anubis',
      childSpeciesId: 'Anubis',
      ownedPals: demo.pals,
      targetEggCount: 4, // 1★ condense goal
      desiredPassives: ['CraftSpeed_up2'], // Artisan
    });

    // Initially 0 new hatches since start, 4 Cakes needed, live eggs found from Demo Save!
    const ev0 = evaluateActivePen(pen, demo.pals, demo.eggsBySpecies);
    expect(ev0.qualifyingNewCount).toBe(0);
    expect(ev0.remainingEggs).toBe(4);
    expect(ev0.liveEggs?.total).toBeGreaterThan(0);

    // Simulate 2 new Lv.1 hatches: 1 matches Artisan, 1 does not
    const updatedPals: ParsedPal[] = [
      ...demo.pals,
      makeHatch('hatch-1', 'Anubis', 'Female', ['CraftSpeed_up2', 'CraftSpeed_up3']),
      makeHatch('hatch-2', 'Anubis', 'Male', ['MoveSpeed_up_1']),
    ];

    const ev1 = evaluateActivePen(pen, updatedPals, demo.eggsBySpecies);
    expect(ev1.newHatchesCount).toBe(2);
    expect(ev1.qualifyingNewCount).toBe(1);
    expect(ev1.remainingEggs).toBe(3);
    expect(ev1.progressPct).toBe(25);
    expect(ev1.candidates[0]!.pal.instanceId).toBe('hatch-1');
    expect(ev1.candidates[0]!.qualifiesForGoal).toBe(true);
    expect(ev1.candidates[0]!.ivAvg).toBe(92);
  });

  it('supports 2-step breeding chains with Step 1 completion & transition to Step 2', () => {
    const demo = createDemoSaveSnapshot();
    const twoStep = createTwoStepPen({
      step1ParentAId: 'CowPal',
      step1ParentBId: 'Anubis',
      intermediateSpeciesId: 'IceFox',
      step2PartnerId: 'LilyQueen',
      finalSpeciesId: 'Bastet_Ice',
      ownedPals: demo.pals,
      neededIntermediateGender: 'Male',
      targetEggCount: 20, // 2★ final target
    });

    const summary0 = evaluateAllActivePens([twoStep], demo.pals, demo.eggsBySpecies);
    // 1 cake for Step 1 intermediate + 20 cakes for Step 2 target
    expect(summary0.totalCakesNeeded).toBe(21);

    const palsWithStep1Hatch = [
      ...demo.pals,
      makeHatch('mid-hatch-m', 'IceFox', 'Male', []),
    ];
    const evStep1Done = evaluateActivePen(twoStep, palsWithStep1Hatch, demo.eggsBySpecies);
    expect(evStep1Done.canAdvanceToStep2).toBe(true);

    const patch = buildStep2TransitionPatch(twoStep, palsWithStep1Hatch);
    const onStep2 = { ...twoStep, ...patch };
    expect(onStep2.currentStepIndex).toBe(1);
    const evStep2 = evaluateActivePen(onStep2, palsWithStep1Hatch, demo.eggsBySpecies);
    expect(evStep2.stepNumber).toBe(2);
    expect(evStep2.targetEggCount).toBe(20);
    expect(evStep2.remainingEggs).toBe(20);
  });
});
