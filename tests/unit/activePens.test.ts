import { describe, expect, it } from 'vitest';
import {
  buildStep2TransitionPatch,
  clampEggGoal,
  createOneStepPen,
  createPenFromUpgradeOpportunity,
  createTwoStepPen,
  evaluateActivePen,
  evaluateAllActivePens,
} from '../../src/engines/activePens';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import type { EasyUpgradeOpportunity, ParsedPal } from '../../src/types/palworld';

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

  it('selects passive-matching & opposite-gender parent over high-level Party Pal without passives', () => {
    const partyArsox: ParsedPal = {
      instanceId: 'arsox-party-wrong',
      speciesId: 'FlameBuffalo', // Arsox
      gender: 'Male', // Same gender as partner + wrong passives!
      level: 50,
      isAlpha: false,
      isLucky: false,
      condenseRank: 4,
      workSpeedSoulRank: 20,
      passives: ['PAL_ALLAttack_up1'],
      ivs: { hp: 100, attack: 100, defense: 100 },
      appliedBooks: {},
      location: { type: 'party', slot: 2, label: 'Party · S.02' },
    };
    const breedArsox: ParsedPal = {
      instanceId: 'arsox-palbox-right',
      speciesId: 'FlameBuffalo', // Arsox
      gender: 'Female', // Opposite gender to Male Turtacle Terra + carries Artisan & Work Slave!
      level: 1,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
      ivs: { hp: 50, attack: 50, defense: 50 },
      appliedBooks: {},
      location: { type: 'palbox', page: 3, slot: 12, label: 'P.3 · S.12' },
    };
    const partnerTurtacle: ParsedPal = {
      instanceId: 'turtacle-b1',
      speciesId: 'BluePlatypus',
      gender: 'Male',
      level: 25,
      isAlpha: false,
      isLucky: false,
      condenseRank: 0,
      workSpeedSoulRank: 0,
      passives: ['Rare', 'Vampire'],
      appliedBooks: {},
      location: { type: 'base', baseId: 'b1', baseName: 'Base 1', slot: 8, label: 'Base 1 · S.08' },
    };

    const owned = [partyArsox, breedArsox, partnerTurtacle];
    const pen = createOneStepPen({
      parentASpeciesId: 'FlameBuffalo',
      parentBSpeciesId: 'BluePlatypus',
      childSpeciesId: 'BlueDragon',
      ownedPals: owned,
      parentB: partnerTurtacle, // Parent A unpinned (just like legacy Step 2!)
      desiredPassives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Rare', 'Vampire'],
    });

    const ev = evaluateActivePen(pen, owned);
    expect(ev.liveParentA?.instanceId).toBe('arsox-palbox-right');
    expect(ev.liveParentB?.instanceId).toBe('turtacle-b1');
    expect(ev.parentGenderStatus).toBe('valid');
  });

  it('uses Step 1 subset passives & opposite gender of Step 2 partner, then promotes hatched Pal + full 4 passives into Step 2', () => {
    const step1A = makeHatch('s1-a', 'Anubis', 'Male', ['CraftSpeed_up2']); // Artisan
    const step1B = makeHatch('s1-b', 'CowPal', 'Female', ['PAL_CorporateSlave']); // Work Slave
    const step2Partner = makeHatch('s2-c', 'LilyQueen', 'Male', ['Rare', 'Vampire']); // Lucky + Vampiric (Male!)
    const partyDistractor: ParsedPal = {
      ...makeHatch('mid-party-distractor', 'IceFox', 'Male', ['MoveSpeed_up_1']),
      level: 50,
      condenseRank: 4,
      location: { type: 'party', slot: 2, label: 'Party · S.02' },
    };

    const fakeOpp = {
      id: 'opp-2step',
      mode: 'better_species',
      baseId: 'b2',
      baseName: 'Base 2',
      role: 'watering',
      roleLabel: 'Watering · Vereist',
      currentPal: step1A,
      currentScore: {} as EasyUpgradeOpportunity['currentScore'],
      targetSpeciesId: 'Bastet_Ice',
      targetSpeciesName: 'Mau Cryst',
      targetTraits: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Rare', 'Vampire'],
      projectedScore: 10,
      roiGainPct: 200,
      routeType: 'breed_2step_pure',
      surgeryTraitsToApply: [],
      breedRequiredTraits: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Rare', 'Vampire'],
      missingFromCollectionTraits: [],
      steps: [
        {
          stepNumber: 1,
          parentA: step1A,
          parentB: step1B,
          resultSpeciesId: 'IceFox',
          resultSpeciesName: 'Foxcicle',
          targetTraitsOnChild: ['CraftSpeed_up2', 'PAL_CorporateSlave'], // ONLY 2 traits for Step 1!
          genderCheck: 'valid',
          junkTraitCount: 0,
          isUniqueCombo: false,
        },
        {
          stepNumber: 2,
          parentA: {
            syntheticFromStep: 1,
            speciesId: 'IceFox',
            speciesName: 'Foxcicle',
            neededTraits: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
          },
          parentB: step2Partner,
          resultSpeciesId: 'Bastet_Ice',
          resultSpeciesName: 'Mau Cryst',
          targetTraitsOnChild: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Rare', 'Vampire'], // ALL 4 traits for Step 2!
          genderCheck: 'valid',
          junkTraitCount: 0,
          isUniqueCombo: false,
        },
      ],
      estimatedDifficultyScore: 55,
      hasAppliedBooksWarning: false,
      canTransferCondenseStars: false,
      needsPalReverser: false,
    } as EasyUpgradeOpportunity;

    const initialOwned = [step1A, step1B, step2Partner, partyDistractor];
    const pen = createPenFromUpgradeOpportunity(fakeOpp, initialOwned)!;
    expect(pen).not.toBeNull();

    // Step 1 MUST ask ONLY for the 2 intermediate passives AND Female (opposite of Male step2Partner)!
    expect(pen.desiredPassives).toEqual(['CraftSpeed_up2', 'PAL_CorporateSlave']);
    expect(pen.desiredGender).toBe('Female');
    expect(pen.steps[0]!.targetPassives).toEqual(['CraftSpeed_up2', 'PAL_CorporateSlave']);
    expect(pen.steps[1]!.targetPassives).toEqual([
      'CraftSpeed_up2',
      'PAL_CorporateSlave',
      'Rare',
      'Vampire',
    ]);

    // Wrong gender hatch (Male with the 2 passives) does NOT unlock Step 2
    const wrongGenderHatch = makeHatch('mid-hatch-wrong-gender', 'IceFox', 'Male', [
      'CraftSpeed_up2',
      'PAL_CorporateSlave',
    ]);
    const evWrongGender = evaluateActivePen(pen, [...initialOwned, wrongGenderHatch]);
    expect(evWrongGender.canAdvanceToStep2).toBe(false);

    // Matching Female hatch with ONLY the 2 Step 1 passives immediately unlocks Step 2!
    const rightStep1Hatch = makeHatch('mid-hatch-right-female', 'IceFox', 'Female', [
      'CraftSpeed_up2',
      'PAL_CorporateSlave',
    ]);
    const ownedAfterStep1 = [...initialOwned, wrongGenderHatch, rightStep1Hatch];
    const evReady = evaluateActivePen(pen, ownedAfterStep1);
    expect(evReady.canAdvanceToStep2).toBe(true);

    // Transition to Step 2 pins `rightStep1Hatch`, switches to all 4 final passives, and validates ♀ + ♂!
    const patch = buildStep2TransitionPatch(pen, ownedAfterStep1);
    const penStep2 = { ...pen, ...patch };
    expect(penStep2.currentStepIndex).toBe(1);
    expect(penStep2.desiredPassives).toEqual([
      'CraftSpeed_up2',
      'PAL_CorporateSlave',
      'Rare',
      'Vampire',
    ]);
    expect(penStep2.desiredGender).toBe('any');
    expect(penStep2.steps[1]!.parentAInstanceId).toBe('mid-hatch-right-female');

    const evStep2 = evaluateActivePen(penStep2, ownedAfterStep1);
    expect(evStep2.liveParentA?.instanceId).toBe('mid-hatch-right-female');
    expect(evStep2.liveParentB?.instanceId).toBe('s2-c');
    expect(evStep2.parentGenderStatus).toBe('valid');
  });

  it('flags same_gender when both selected parents have the same gender', () => {
    const maleA = makeHatch('m-a', 'Anubis', 'Male', ['CraftSpeed_up2']);
    const maleB = makeHatch('m-b', 'CowPal', 'Male', ['PAL_CorporateSlave']);
    const pen = createOneStepPen({
      parentASpeciesId: 'Anubis',
      parentBSpeciesId: 'CowPal',
      childSpeciesId: 'IceFox',
      ownedPals: [maleA, maleB],
      parentA: maleA,
      parentB: maleB,
    });
    const ev = evaluateActivePen(pen, [maleA, maleB]);
    expect(ev.parentGenderStatus).toBe('same_gender');
  });
});
