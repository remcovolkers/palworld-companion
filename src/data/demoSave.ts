import { formatPalboxCoordinate, formatSlotNumber } from '../parser/snapshotBuilder';
import type { ParsedBaseCamp, ParsedPal, SaveSnapshot } from '../types/palworld';

/**
 * Generates a realistic Dedicated Server endgame Palworld save snapshot
 * ("IronPals" Guild, 2 players, 3 active bases + rich Palbox + DPS + Party)
 * so users and Playwright E2E tests can immediately experience every feature:
 * - Multi-base allocation & priority conflicts (Main, Mining, Farm/Breed/Ranch)
 * - Concrete Palbox Swaps (e.g. Digtoise -> Astegon P.4 · S.12, Helzephyr -> Knocklem/Faleris)
 * - Instant Surgery Table fixes (0 eggs) vs 1-step & 2-step Rainbow trait breeding paths
 * - Applied Work Suitability Books preservation warning (Digtoise +1 Mining)
 * - Same-species ★4 condense star transfer reassurance
 * - Ranch Cake chain (Mozzarina, Chikipi, Beegarde) + Shroomer Noct SAN Aura
 */
export function createDemoSaveSnapshot(): SaveSnapshot {
  const player1 = {
    playerUid: '31344251-0000-0000-0000-0000000000a1',
    playerName: 'Kael (Admin)',
    guildId: 'guild-ironpals-0001',
    guildName: 'IronPals',
    palCount: 0,
  };
  const player2 = {
    playerUid: '31344251-0000-0000-0000-0000000000b2',
    playerName: 'Mira',
    guildId: 'guild-ironpals-0001',
    guildName: 'IronPals',
    palCount: 0,
  };

  const baseMain: ParsedBaseCamp = {
    baseId: 'save-base-main-01',
    name: 'Main Production Base',
    guildId: 'guild-ironpals-0001',
    workerInstanceIds: [],
    detectedBreedingPens: 0,
    baseCampLevel: 15,
    mapCoords: { x: 185, y: -42 },
  };
  const baseMining: ParsedBaseCamp = {
    baseId: 'save-base-mining-02',
    name: 'Mining Outpost',
    guildId: 'guild-ironpals-0001',
    workerInstanceIds: [],
    detectedBreedingPens: 0,
    baseCampLevel: 15,
    mapCoords: { x: -248, y: 116 },
  };
  const baseFarm: ParsedBaseCamp = {
    baseId: 'save-base-farm-03',
    name: 'Farm, Breed & Ranch',
    guildId: 'guild-ironpals-0001',
    workerInstanceIds: [],
    detectedBreedingPens: 2,
    detectedRanches: 4,
    baseCampLevel: 15,
    mapCoords: { x: 94, y: -210 },
  };

  const pals: ParsedPal[] = [];
  let seq = 1;

  const addBasePal = (
    base: ParsedBaseCamp,
    slot: number,
    speciesId: string,
    opts: Partial<ParsedPal> & { owner?: 'p1' | 'p2' } = {},
  ) => {
    const owner = opts.owner === 'p2' ? player2 : player1;
    const id = `demo-pal-${String(seq++).padStart(4, '0')}`;
    base.workerInstanceIds.push(id);
    pals.push({
      instanceId: id,
      speciesId,
      nickname: opts.nickname,
      gender: opts.gender ?? (seq % 2 === 0 ? 'Male' : 'Female'),
      level: opts.level ?? 52,
      isAlpha: opts.isAlpha ?? false,
      isLucky: opts.isLucky ?? false,
      condenseRank: opts.condenseRank ?? 2,
      workSpeedSoulRank: opts.workSpeedSoulRank ?? 6,
      passives: opts.passives ?? ['CraftSpeed_up2', 'PAL_CorporateSlave'],
      ivs: opts.ivs ?? {
        hp: 68 + ((seq * 7) % 31),
        attack: 64 + ((seq * 11) % 35),
        defense: 66 + ((seq * 13) % 33),
      },
      disabledWorks: opts.disabledWorks,
      appliedBooks: opts.appliedBooks ?? {},
      ownerPlayerUid: owner.playerUid,
      ownerPlayerName: owner.playerName,
      guildId: owner.guildId,
      location: {
        type: 'base',
        baseId: base.baseId,
        baseName: base.name,
        slot,
        label: `${base.name} · ${formatSlotNumber(slot)}`,
      },
    });
  };

  const addBoxPal = (
    page: number,
    slot: number,
    speciesId: string,
    opts: Partial<ParsedPal> & { owner?: 'p1' | 'p2'; locType?: 'palbox' | 'dps' | 'party' } = {},
  ) => {
    const owner = opts.owner === 'p2' ? player2 : player1;
    const id = `demo-pal-${String(seq++).padStart(4, '0')}`;
    const locType = opts.locType ?? 'palbox';
    const label =
      locType === 'party'
        ? `Party · ${formatSlotNumber(slot)}`
        : locType === 'dps'
          ? `DPS ${formatPalboxCoordinate(page, slot)}`
          : formatPalboxCoordinate(page, slot);

    pals.push({
      instanceId: id,
      speciesId,
      nickname: opts.nickname,
      gender: opts.gender ?? (seq % 2 === 0 ? 'Male' : 'Female'),
      level: opts.level ?? 48,
      isAlpha: opts.isAlpha ?? false,
      isLucky: opts.isLucky ?? false,
      condenseRank: opts.condenseRank ?? 0,
      workSpeedSoulRank: opts.workSpeedSoulRank ?? 0,
      passives: opts.passives ?? [],
      ivs: opts.ivs ?? {
        hp: 58 + ((seq * 9) % 41),
        attack: 55 + ((seq * 13) % 44),
        defense: 60 + ((seq * 7) % 39),
      },
      disabledWorks: opts.disabledWorks,
      appliedBooks: opts.appliedBooks ?? {},
      ownerPlayerUid: owner.playerUid,
      ownerPlayerName: owner.playerName,
      guildId: owner.guildId,
      location: {
        type: locType,
        page: locType === 'party' ? undefined : page,
        slot,
        label,
      },
    });
  };

  // =========================================================================
  // BASE 1: MAIN PRODUCTION BASE (mostly strong, 1-2 upgrade targets)
  // =========================================================================
  addBasePal(baseMain, 1, 'Anubis', {
    condenseRank: 4,
    workSpeedSoulRank: 15,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 2, 'Anubis', {
    condenseRank: 4,
    workSpeedSoulRank: 12,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 3, 'Anubis', {
    condenseRank: 3,
    workSpeedSoulRank: 10,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up1'], // Instant Surgery candidate! (Already has Rainbow!)
  });
  addBasePal(baseMain, 4, 'Anubis', {
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 5, 'Anubis', {
    condenseRank: 1,
    gender: 'Male',
    passives: ['CraftSpeed_up1', 'PAL_Sanity_Down_2'],
  });
  addBasePal(baseMain, 6, 'Umihebi_Fire', {
    condenseRank: 4,
    workSpeedSoulRank: 15,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 7, 'Umihebi_Fire', {
    condenseRank: 3,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 8, 'Umihebi_Fire', {
    condenseRank: 1,
    gender: 'Female',
    passives: ['CraftSpeed_up1'],
  });
  addBasePal(baseMain, 9, 'ThunderDragonMan', {
    condenseRank: 4,
    workSpeedSoulRank: 10,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseMain, 10, 'ThunderDragonMan', {
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'Nocturnal'],
  });
  addBasePal(baseMain, 11, 'WingGolem', {
    condenseRank: 3,
    gender: 'Male',
    passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'MoveSpeed_up_1', 'Nocturnal'],
  });
  addBasePal(baseMain, 12, 'WingGolem', {
    condenseRank: 2,
    gender: 'Female',
    passives: ['MoveSpeed_up_2', 'MoveSpeed_up_1', 'Nocturnal'],
  });
  addBasePal(baseMain, 13, 'HadesBird', {
    condenseRank: 2,
    gender: 'Male',
    passives: ['MoveSpeed_up_2', 'MoveSpeed_up_1'],
  });
  addBasePal(baseMain, 14, 'IceHorse', {
    condenseRank: 3,
    gender: 'Female',
    passives: ['PAL_FullStomach_Down_2', 'PAL_Sanity_Down_2', 'Nocturnal'],
  });
  addBasePal(baseMain, 15, 'MushroomDragon_Dark', {
    condenseRank: 4,
    gender: 'Male',
    passives: ['PAL_Sanity_Down_3', 'PAL_FullStomach_Down_2', 'CraftSpeed_up2'],
  });

  // =========================================================================
  // BASE 2: MINING OUTPOST (has clear swaps + Applied Book warning on Digtoise!)
  // =========================================================================
  addBasePal(baseMining, 1, 'BlackMetalDragon', {
    condenseRank: 4,
    workSpeedSoulRank: 16,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
  });
  addBasePal(baseMining, 2, 'BlackMetalDragon', {
    condenseRank: 4,
    workSpeedSoulRank: 10,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBasePal(baseMining, 3, 'KingBahamut', {
    condenseRank: 3,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'CraftSpeed_up1', 'Nocturnal'],
  });
  addBasePal(baseMining, 4, 'KingBahamut', {
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBasePal(baseMining, 5, 'DrillGame', {
    nickname: 'Old Faithful',
    level: 44,
    condenseRank: 2,
    gender: 'Male',
    passives: ['CraftSpeed_up1', 'PAL_Sanity_Down_2'],
    appliedBooks: { mining: 1 }, // Triggers ⚠️ Applied Work Suitability Books warning!
  });
  addBasePal(baseMining, 6, 'DrillGame', {
    level: 39,
    condenseRank: 1,
    gender: 'Female',
    passives: ['PAL_FullStomach_Down_1'],
  });
  addBasePal(baseMining, 7, 'CatBat', {
    level: 36,
    condenseRank: 0,
    gender: 'Male',
    passives: ['CraftSpeed_down1'],
  });
  addBasePal(baseMining, 8, 'Anubis', {
    level: 47,
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBasePal(baseMining, 9, 'WingGolem', {
    level: 50,
    condenseRank: 3,
    gender: 'Male',
    passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Nocturnal'],
  });
  addBasePal(baseMining, 10, 'HadesBird', {
    level: 41,
    condenseRank: 1,
    gender: 'Female',
    passives: ['MoveSpeed_up_1'],
  });
  addBasePal(baseMining, 11, 'HadesBird', {
    level: 40,
    condenseRank: 0,
    gender: 'Male',
    passives: ['PAL_FullStomach_Up_1'],
  });
  addBasePal(baseMining, 12, 'HawkBird', {
    level: 38,
    condenseRank: 0,
    gender: 'Female',
    passives: ['CraftSpeed_up1'], // Common player mistake: Work Speed on a Transporter!
  });
  addBasePal(baseMining, 13, 'WhiteTiger', {
    level: 45,
    condenseRank: 1,
    gender: 'Male',
    passives: ['PAL_FullStomach_Down_2'],
  });
  addBasePal(baseMining, 14, 'ThunderDragonMan', {
    level: 46,
    condenseRank: 1,
    gender: 'Female',
    passives: ['CraftSpeed_up1'],
  });
  // Slot 15 intentionally empty -> Optimizer recommends Shroomer Noct from Palbox!

  // =========================================================================
  // BASE 3: FARM, BREED & RANCH BASE (2 Breeding Pens = 4 reserved slots + 11 workers)
  // =========================================================================
  addBasePal(baseFarm, 1, 'CowPal', {
    level: 40,
    condenseRank: 4,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_Sanity_Down_2', 'Nocturnal'],
  });
  addBasePal(baseFarm, 2, 'ChickenPal', {
    level: 35,
    condenseRank: 3,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'Nocturnal'],
  });
  addBasePal(baseFarm, 3, 'SoldierBee', {
    level: 38,
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up1', 'PAL_FullStomach_Down_2'],
  });
  addBasePal(baseFarm, 4, 'LilyQueen', {
    level: 50,
    condenseRank: 4,
    workSpeedSoulRank: 10,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseFarm, 5, 'BlueberryFairy', {
    level: 48,
    condenseRank: 3,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'], // Dark-type: already 24/7!
  });
  addBasePal(baseFarm, 6, 'Umihebi', {
    level: 51,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseFarm, 7, 'Horus_Water', {
    level: 47,
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'Nocturnal'],
  });
  addBasePal(baseFarm, 8, 'IceHorse_Dark', {
    level: 52,
    condenseRank: 3,
    gender: 'Female',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBasePal(baseFarm, 9, 'Umihebi_Fire', {
    level: 49,
    condenseRank: 2,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBasePal(baseFarm, 10, 'IceHorse', {
    level: 50,
    condenseRank: 2,
    gender: 'Male',
    passives: ['PAL_FullStomach_Down_2', 'Nocturnal'],
  });
  addBasePal(baseFarm, 11, 'WingGolem', {
    level: 48,
    condenseRank: 2,
    gender: 'Female',
    passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Nocturnal'],
  });

  // =========================================================================
  // PALBOX: HIGH-VALUE SWAP CANDIDATES + CLEAN TRAIT DONORS FOR EASY UPGRADE
  // =========================================================================
  // Better miners sitting idle in Palbox!
  addBoxPal(4, 12, 'BlackMetalDragon', {
    level: 50,
    condenseRank: 4,
    workSpeedSoulRank: 8,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
  });
  addBoxPal(4, 14, 'BlackMetalDragon', {
    level: 49,
    condenseRank: 2,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
  });
  addBoxPal(2, 8, 'BlackMetalDragon', {
    level: 47,
    condenseRank: 1,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBoxPal(3, 5, 'WingGolem', {
    level: 49,
    condenseRank: 2,
    gender: 'Male',
    passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'MoveSpeed_up_1', 'Nocturnal'],
  });
  addBoxPal(5, 19, 'Horus', {
    level: 48,
    condenseRank: 3,
    gender: 'Female',
    passives: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Nocturnal'],
  });
  addBoxPal(6, 19, 'MushroomDragon_Dark', {
    level: 45,
    condenseRank: 3,
    gender: 'Female',
    passives: ['PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2'],
  });
  addBoxPal(1, 7, 'ChickenPal', {
    level: 32,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up2', 'PAL_CorporateSlave', 'Nocturnal'],
  });
  addBoxPal(2, 18, 'SoldierBee', {
    level: 37,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Nocturnal'],
  });
  addBoxPal(3, 22, 'ThunderDragonMan', {
    level: 50,
    condenseRank: 3,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Nocturnal'],
  });
  addBoxPal(5, 4, 'WhiteTiger', {
    level: 50,
    condenseRank: 3,
    gender: 'Female',
    passives: ['PAL_FullStomach_Down_3', 'PAL_Sanity_Down_2', 'Nocturnal'],
  });

  // Clean Rainbow Trait Donors & Breeding Bridges in Palbox!
  addBoxPal(9, 3, 'Kitsunebi', {
    level: 14,
    gender: 'Female',
    passives: ['CraftSpeed_up3'], // Clean 1-trait Remarkable Craftsmanship donor!
  });
  addBoxPal(9, 4, 'SheepBall', {
    level: 8,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'Philanthropist'], // Clean Rainbow + Philanthropist donor!
  });
  addBoxPal(9, 11, 'LazyDragon', {
    level: 38,
    gender: 'Male',
    passives: ['CraftSpeed_up3'], // Clean Relaxaurus for Orserk / Jormuntide chains!
  });
  addBoxPal(9, 12, 'ElecPanda', {
    level: 41,
    gender: 'Female',
    passives: ['CraftSpeed_up2'],
  });
  addBoxPal(8, 2, 'Suzaku', {
    level: 46,
    gender: 'Female',
    passives: ['CraftSpeed_up3'], // Clean Suzaku for Astegon/Jormuntide chains!
  });
  addBoxPal(8, 6, 'KingBahamut', {
    level: 50,
    gender: 'Male',
    passives: ['CraftSpeed_up2'], // For Jormuntide Ignis unique combo!
  });
  addBoxPal(8, 7, 'Umihebi', {
    level: 49,
    gender: 'Female',
    passives: ['CraftSpeed_up3'], // Clean Jormuntide for Jormuntide Ignis unique combo!
  });
  addBoxPal(7, 15, 'CaptainPenguin', {
    level: 34,
    gender: 'Male',
    passives: ['CraftSpeed_up3'], // Clean Penking for Anubis breeding!
  });
  addBoxPal(7, 16, 'Ronin', {
    level: 36,
    gender: 'Female',
    passives: ['Philanthropist'], // Clean Bushi for Anubis breeding!
  });
  addBoxPal(7, 21, 'BirdDragon', {
    level: 33,
    gender: 'Female',
    passives: ['MoveSpeed_up_3'], // Clean Swift donor!
  });
  addBoxPal(7, 22, 'Anubis', {
    level: 44,
    gender: 'Male',
    passives: ['MoveSpeed_up_3'], // Clean Swift Anubis -> Faleris unique combo!
  });
  addBoxPal(10, 1, 'BlackGriffon', {
    level: 54,
    gender: 'Female',
    passives: ['Vampire'], // Clean Vampiric donor!
  });
  addBoxPal(10, 5, 'GrassPanda', {
    level: 35,
    gender: 'Male',
    passives: ['CraftSpeed_up3'],
  });
  addBoxPal(10, 6, 'FlowerDoll', {
    level: 32,
    gender: 'Female',
    passives: ['Philanthropist'],
  });
  addBoxPal(10, 14, 'GuardianDog', {
    nickname: 'Yakumo Catcher',
    level: 45,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'Vampire'],
  });

  // Guildmate Mira's Pals (demonstrates "Alleen mijn Pals" vs "Hele Guild" toggle!)
  addBoxPal(1, 2, 'BlackMetalDragon', {
    owner: 'p2',
    level: 51,
    condenseRank: 3,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  });
  addBoxPal(1, 5, 'Umihebi_Fire', {
    owner: 'p2',
    level: 50,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Nocturnal'],
  });
  addBoxPal(1, 9, 'BlueberryFairy', {
    owner: 'p2',
    level: 47,
    condenseRank: 4,
    gender: 'Female',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  });

  // Dimensional Pal Storage (DPS) extra Pals & safe condense fodder
  addBoxPal(1, 1, 'Anubis', { locType: 'dps', level: 1, gender: 'Male', passives: ['CraftSpeed_down1'] });
  addBoxPal(1, 2, 'Anubis', { locType: 'dps', level: 1, gender: 'Female', passives: ['PAL_FullStomach_Up_1'] });
  addBoxPal(1, 3, 'Anubis', { locType: 'dps', level: 1, gender: 'Male', passives: ['PAL_Sanity_Up_1'] });
  addBoxPal(1, 4, 'BlackMetalDragon', { locType: 'dps', level: 1, gender: 'Male', passives: ['PAL_ALLAttack_up1'] });
  addBoxPal(1, 5, 'BlackMetalDragon', { locType: 'dps', level: 1, gender: 'Female', passives: ['CraftSpeed_down2'] });
  addBoxPal(1, 6, 'DrillGame', { locType: 'dps', level: 18, gender: 'Female', passives: ['PAL_Sanity_Up_1'] });
  addBoxPal(1, 7, 'HadesBird', { locType: 'dps', level: 24, gender: 'Male', passives: ['PAL_FullStomach_Up_2'] });
  addBoxPal(1, 8, 'CowPal', { locType: 'dps', level: 12, gender: 'Male', passives: ['PAL_ALLAttack_up1'] });

  // Active Party Pals (excluded from base deployment by default!)
  addBoxPal(0, 1, 'JetDragon', {
    locType: 'party',
    level: 60,
    condenseRank: 4,
    isAlpha: true,
    gender: 'Male',
    passives: ['Legend', 'MoveSpeed_up_3', 'MoveSpeed_up_2', 'DemonGod'],
  });
  addBoxPal(0, 2, 'BlackGriffon', {
    locType: 'party',
    level: 60,
    condenseRank: 4,
    gender: 'Female',
    passives: ['Legend', 'DemonGod', 'Vampire', 'Noukin'],
  });
  addBoxPal(0, 3, 'Anubis', {
    locType: 'party',
    nickname: 'Pocket Crafter',
    level: 60,
    condenseRank: 4,
    gender: 'Male',
    passives: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Legend'],
  });

  // Update player Pal counts
  for (const p of pals) {
    if (p.ownerPlayerUid === player1.playerUid) player1.palCount += 1;
    else if (p.ownerPlayerUid === player2.playerUid) player2.palCount += 1;
  }

  return {
    version: 1,
    sourceType: 'demo',
    fileName: 'Demo_IronPals_Server_Level.sav',
    importedAt: new Date().toISOString(),
    compressionDetected: 'Demo Snapshot (PlM Oodle simulatie)',
    isDedicatedServer: true,
    players: [player1, player2],
    guilds: [
      {
        guildId: 'guild-ironpals-0001',
        guildName: 'IronPals',
        playerUids: [player1.playerUid, player2.playerUid],
        baseIds: [baseMain.baseId, baseMining.baseId, baseFarm.baseId],
      },
    ],
    bases: [baseMain, baseMining, baseFarm],
    pals,
    eggsBySpecies: {
      Anubis: { pen: 19, incubator: 4, chest: 0, inventory: 0, total: 23 },
      MushroomDragon_Dark: { pen: 3, incubator: 4, chest: 1, inventory: 1, total: 9 },
      BlackMetalDragon: { pen: 0, incubator: 2, chest: 4, inventory: 0, total: 6 },
    },
    eggOverview: {
      incubatorsTotal: 16,
      incubatorsOccupied: 10,
      bredTotal: 38,
      bredLocations: [
        { speciesId: 'Anubis', bucket: 'pen', containerLabel: 'Breeding Pen', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 19 },
        { speciesId: 'Anubis', bucket: 'incubator', containerLabel: 'Electric Egg Incubator', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 4 },
        { speciesId: 'MushroomDragon_Dark', bucket: 'pen', containerLabel: 'Breeding Pen', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 3 },
        { speciesId: 'MushroomDragon_Dark', bucket: 'incubator', containerLabel: 'Electric Egg Incubator', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 4 },
        { speciesId: 'MushroomDragon_Dark', bucket: 'chest', containerLabel: 'Guild Chest', baseLabel: 'Gedeeld (alle bases)', count: 1 },
        { speciesId: 'MushroomDragon_Dark', bucket: 'inventory', containerLabel: 'Eigen tas', baseLabel: 'Kael (Admin)', count: 1 },
        { speciesId: 'BlackMetalDragon', bucket: 'incubator', containerLabel: 'Electric Egg Incubator', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 2 },
        { speciesId: 'BlackMetalDragon', bucket: 'chest', containerLabel: 'Refined Metal Chest', baseLabel: 'Farm, Breed & Ranch (94, -210)', count: 4 },
      ],
      wildEggs: {
        total: 11,
        byLocation: [
          { bucket: 'chest', containerLabel: 'Refined Metal Chest', baseLabel: 'Main Production Base (185, -42)', count: 8 },
          { bucket: 'chest', containerLabel: 'Guild Chest', baseLabel: 'Gedeeld (alle bases)', count: 3 },
        ],
      },
    },
    ranchOverview: {
      totalRanches: 4,
      totalRanchSlots: 16,
      bases: [
        {
          baseId: baseFarm.baseId,
          baseLabel: 'Farm, Breed & Ranch (94, -210)',
          ranchCount: 4,
          ranchSlots: 16,
          activeRanchPals: [
            {
              instanceId: 'demo-ranch-milk',
              speciesId: 'CowPal',
              level: 48,
              condenseRank: 4,
              passives: ['CraftSpeed_up3', 'CraftSpeed_up2'],
              farmingLevel: 2,
              farmingDisabled: false,
              distractingWorksEnabled: [],
            },
            {
              instanceId: 'demo-ranch-egg',
              speciesId: 'ChickenPal',
              level: 45,
              condenseRank: 4,
              passives: ['CraftSpeed_up2', 'Nocturnal'],
              farmingLevel: 1,
              farmingDisabled: false,
              distractingWorksEnabled: [],
            },
            {
              instanceId: 'demo-ranch-honey',
              speciesId: 'SoldierBee',
              level: 47,
              condenseRank: 3,
              passives: ['CraftSpeed_up2'],
              farmingLevel: 3,
              farmingDisabled: false,
              distractingWorksEnabled: ['planting', 'gathering'],
            },
            {
              instanceId: 'demo-ranch-ice',
              speciesId: 'IceFox',
              level: 42,
              condenseRank: 1,
              passives: ['PAL_CorporateSlave'],
              farmingLevel: 3,
              farmingDisabled: false,
              distractingWorksEnabled: ['cooling'],
            },
            {
              instanceId: 'demo-ranch-cloth',
              speciesId: 'WhiteMoth',
              level: 46,
              condenseRank: 2,
              passives: ['CraftSpeed_up2'],
              farmingLevel: 3,
              farmingDisabled: false,
              distractingWorksEnabled: [],
            },
          ],
        },
        {
          baseId: baseMain.baseId,
          baseLabel: 'Main Production Base (185, -42)',
          ranchCount: 0,
          ranchSlots: 0,
          activeRanchPals: [],
        },
        {
          baseId: baseMining.baseId,
          baseLabel: 'Mining Outpost (-248, 116)',
          ranchCount: 0,
          ranchSlots: 0,
          activeRanchPals: [],
        },
      ],
      itemStock: {
        Milk: 420,
        Egg: 380,
        Honey: 1240,
        PalOil: 165,
        Leather: 95,
        ElectricOrgan: 72,
        IceOrgan: 210,
        FireOrgan: 640,
        Venom: 44,
        PalFluid: 510,
        bone: 58,
        Cloth2: 890,
        Wool: 35,
        Money: 245000,
      },
    },
    warnings: [],
  };
}
