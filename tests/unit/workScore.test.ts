import { describe, expect, it } from 'vitest';
import { evaluatePalForRole, getEffectiveTargetTraits } from '../../src/engines/workScore';
import { ALL_SPECIES, resolvePassive, resolveSpecies } from '../../src/data/registry';
import { formatRoiGain, ueToPalworldMapCoords } from '../../src/utils/formatters';
import { splitCoordLabel } from '../../src/components/common/TraitPill';
import type { PalElement, ParsedPal } from '../../src/types/palworld';

function makePal(overrides: Partial<ParsedPal> = {}): ParsedPal {
  return {
    instanceId: 'pal-1',
    speciesId: 'Anubis',
    gender: 'Male',
    level: 50,
    isAlpha: false,
    isLucky: false,
    condenseRank: 0,
    workSpeedSoulRank: 0,
    passives: [],
    appliedBooks: {},
    location: { type: 'palbox', page: 1, slot: 1, label: 'P.1 · S.01' },
    ...overrides,
  };
}

describe('Role-Specific Effective Output Engine (workScore.ts)', () => {
  it('gives Dark-type Pals free 24/7 uptime without requiring Nocturnal', () => {
    const darkTargets = getEffectiveTargetTraits('mining', true, true);
    expect(darkTargets).not.toContain('Nocturnal');

    const nonDarkTargets = getEffectiveTargetTraits('mining', false, true);
    expect(nonDarkTargets).toContain('Nocturnal');

    const astegon = makePal({ speciesId: 'BlackMetalDragon', passives: ['CraftSpeed_up2'] });
    const score = evaluatePalForRole(astegon, 'mining', { nightMode247: true });
    expect(score.isDarkFree247).toBe(true);
    expect(score.is247).toBe(true);
    expect(score.uptimeFactor).toBe(1.0);
  });

  it('scores Transporting strictly on Movement Speed & Transport Lv — NOT Work Speed', () => {
    const workSpeedTransporter = makePal({
      speciesId: 'WingGolem',
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
    });
    const moveSpeedTransporter = makePal({
      speciesId: 'WingGolem',
      passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'MoveSpeed_up_1'],
    });

    const wsScore = evaluatePalForRole(workSpeedTransporter, 'transporting', { nightMode247: false });
    const msScore = evaluatePalForRole(moveSpeedTransporter, 'transporting', { nightMode247: false });

    expect(msScore.totalScore).toBeGreaterThan(wsScore.totalScore * 1.5);
    expect(wsScore.moveSpeedMultiplier).toBe(1);
    expect(msScore.moveSpeedMultiplier).toBe(1.6);
  });

  it('accurately scales 4★ condense (+1 Lv) and Applied Work Suitability Books beyond Lv 5', () => {
    const baseWorker = makePal({
      speciesId: 'BlackMetalDragon',
      condenseRank: 0,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
    });
    const condensedAndBooked = makePal({
      speciesId: 'BlackMetalDragon',
      condenseRank: 4, // +1 Lv -> Lv 5
      appliedBooks: { mining: 1 }, // +1 Book -> Lv 6
      passives: ['CraftSpeed_up2'],
    });

    const sBase = evaluatePalForRole(baseWorker, 'mining', { nightMode247: true });
    const sMax = evaluatePalForRole(condensedAndBooked, 'mining', { nightMode247: true });

    const astegonBaseMining = resolveSpecies('BlackMetalDragon').workSuitabilities.mining ?? 4;
    expect(sBase.effectiveLevel).toBe(astegonBaseMining);
    expect(sMax.effectiveLevel).toBe(astegonBaseMining + 2);
    expect(sMax.totalScore).toBeGreaterThan(sBase.totalScore);
  });

  it('ranks Ranchers primarily by Condense Stars (0★ vs 4★)', () => {
    const zeroStarCow = makePal({
      speciesId: 'CowPal',
      condenseRank: 0,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Nocturnal'],
    });
    const fourStarCow = makePal({
      speciesId: 'CowPal',
      condenseRank: 4,
      passives: ['Nocturnal'],
    });

    const s0 = evaluatePalForRole(zeroStarCow, 'ranch_specific', {
      nightMode247: true,
      requiredSpeciesIds: ['CowPal'],
    });
    const s4 = evaluatePalForRole(fourStarCow, 'ranch_specific', {
      nightMode247: true,
      requiredSpeciesIds: ['CowPal'],
    });

    expect(s4.totalScore).toBeGreaterThan(s0.totalScore * 2.5);
  });

  it('handles unknown future patch species & passive IDs gracefully without crashing', () => {
    const sp = resolveSpecies('FuturePatchDragon_X99');
    expect(sp.isUnknownFallback).toBe(true);
    expect(sp.name).toContain('Future Patch Dragon');

    const passive = resolvePassive('FuturePassive_HyperWork');
    expect(passive.isUnknownFallback).toBe(true);
    expect(passive.name).toContain('Future Passive');

    // Real UE internal ID alias for Demon God
    const demonGod = resolvePassive('PAL_ALLAttack_up3');
    expect(demonGod.isUnknownFallback).toBeUndefined();
    expect(demonGod.name).toBe('Demon God');
  });

  it('calibrates endgame efficiency realistically (4★ meta worker >= 85%, weak worker < 45%) without altering ranking', () => {
    const maxedAnubis = makePal({
      speciesId: 'Anubis',
      condenseRank: 4,
      workSpeedSoulRank: 12,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
    });
    const weakDigtoise = makePal({
      speciesId: 'DrillGame',
      condenseRank: 1,
      passives: ['CraftSpeed_up1'],
    });
    const topSolenne = makePal({
      speciesId: 'Solenne',
      condenseRank: 4,
      workSpeedSoulRank: 12,
      passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
    });

    const anubisScore = evaluatePalForRole(maxedAnubis, 'handiwork', { nightMode247: true });
    const solenneScore = evaluatePalForRole(topSolenne, 'handiwork', { nightMode247: true });
    const digtoiseScore = evaluatePalForRole(weakDigtoise, 'mining', { nightMode247: true });

    expect(anubisScore.efficiencyPct).toBeGreaterThanOrEqual(85);
    expect(digtoiseScore.efficiencyPct).toBeLessThan(45);
    // Ranking accuracy: higher-tier Lv 8 Solenne strictly outscores Lv 6 Anubis on totalScore
    expect(solenneScore.totalScore).toBeGreaterThan(anubisScore.totalScore);
  });

  it('keeps pals.json free of cut dexNo 000 entries and uses strictly normalized PalElements', () => {
    const validElements = new Set<PalElement>([
      'Neutral',
      'Fire',
      'Water',
      'Grass',
      'Electric',
      'Ice',
      'Ground',
      'Dark',
      'Dragon',
    ]);
    expect(ALL_SPECIES.length).toBe(288);
    for (const sp of ALL_SPECIES) {
      expect(sp.dexNo).not.toBe('000');
      expect(sp.elements.length).toBeGreaterThan(0);
      for (const el of sp.elements) {
        expect(validElements.has(el)).toBe(true);
      }
    }
  });

  it('resolves all real Palworld v1.0.5 passive IDs & aliases accurately without unknown fallbacks', () => {
    const phil = resolvePassive('Test_PalEgg_HatchingSpeed_Up');
    expect(phil.isUnknownFallback).toBeUndefined();
    expect(phil.name).toBe('Philanthropist');
    expect(phil.breedingSpeedBonus).toBe(1.0);

    const hooligan = resolvePassive('PAL_rude');
    expect(hooligan.isUnknownFallback).toBeUndefined();
    expect(hooligan.name).toBe('Hooligan');
    expect(hooligan.workSpeedBonus).toBe(-0.1);

    const nightOwl = resolvePassive('NightOwl');
    expect(nightOwl.isUnknownFallback).toBeUndefined();
    expect(nightOwl.name).toBe('Night Owl');
    expect(nightOwl.isNocturnal).toBe(false);

    const nocturnal = resolvePassive('Nocturnal');
    expect(nocturnal.isNocturnal).toBe(true);

    const samples = [
      ['PAL_oraora', 'Aggressive'],
      ['NonKilling', 'Mercy Hit'],
      ['Deffence_up2_2', 'Heavyweight'],
      ['SalePrice_Down_1', 'Shabby'],
      ['TrainerMining_up1', 'Mine Foreman'],
      ['ElementResist_Aqua_1_PAL', 'Waterproof'],
      ['CoolTimeReduction_Up_1', 'Impatient'],
      ['PlayerSP_DecreaseRate_Passive', 'Wellness Watcher'],
    ] as const;

    for (const [id, expectedName] of samples) {
      const def = resolvePassive(id);
      expect(def.isUnknownFallback, `Unexpected fallback for ${id}`).toBeUndefined();
      expect(def.name).toBe(expectedName);
    }
  });

  it('formats extreme ROI percentages as clean multipliers above 500% and converts UE coords', () => {
    expect(formatRoiGain(45, 'ROI')).toBe('+45% ROI');
    expect(formatRoiGain(500)).toBe('+500%');
    expect(formatRoiGain(520, 'output')).toBe('6.2× output');
    expect(formatRoiGain(13374, 'ROI')).toBe('135× ROI');

    const coords = ueToPalworldMapCoords(-142093, 245621);
    expect(Number.isFinite(coords.x)).toBe(true);
    expect(Number.isFinite(coords.y)).toBe(true);
  });

  it('splits CoordPill labels on the last " · " so slot suffixes are never truncated away', () => {
    expect(splitCoordLabel('Main Production Base · S.12')).toEqual({
      prefix: 'Main Production Base',
      suffix: ' · S.12',
    });
    expect(splitCoordLabel('P.4 · S.08')).toEqual({
      prefix: 'P.4',
      suffix: ' · S.08',
    });
    expect(splitCoordLabel('DPS P.1 · S.03')).toEqual({
      prefix: 'DPS P.1',
      suffix: ' · S.03',
    });
    expect(splitCoordLabel('Global')).toEqual({
      prefix: 'Global',
      suffix: null,
    });
  });

  it('produces non-redundant metricDetail without repeating the suitability badge or 24/7 tag', () => {
    const worker = makePal({
      speciesId: 'Anubis',
      condenseRank: 4,
      workSpeedSoulRank: 10,
      passives: ['CraftSpeed_up2', 'Nocturnal'],
    });
    const bd = evaluatePalForRole(worker, 'handiwork', { nightMode247: true });
    expect(bd.metricDetail).toBeDefined();
    expect(bd.metricDetail).not.toContain('Handiwork Lv');
    expect(bd.metricDetail).not.toContain('24/7');
    expect(bd.metricDetail).toContain('+80% WS');
  });
});
