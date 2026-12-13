import { resolveSpecies } from './registry';
import {
  buildOwnedSpeciesIndex,
  findQuickBreedSuggestion,
  type OwnedSpeciesBucket,
  type OwnedSpeciesIndex,
  type QuickBreedSuggestion,
} from '../engines/explorerMath';
import type {
  ActiveRanchPalSnapshot,
  PalSpeciesDef,
  ParsedPal,
  RanchBaseSnapshot,
  RanchOverview,
} from '../types/palworld';

export type RanchItemCategory = 'essential' | 'extra';

export interface RanchPalCandidateSpec {
  speciesId: string;
  note: string;
  /** True for incidental secondary drop (e.g. Vixy Bone) where dedicated pals are far stronger */
  isSecondary?: boolean;
}

export interface RanchDropItemSpec {
  id: string;
  name: string;
  category: RanchItemCategory;
  purpose: string;
  stockIds: string[];
  lowStockThreshold?: number;
  pals: RanchPalCandidateSpec[];
}

/**
 * Verified Palworld v1.0.5 Ranch (MonsterFarm) drop table covering all 29 Ranch-capable Pals.
 */
export const RANCH_DROP_ITEMS: RanchDropItemSpec[] = [
  // ==================== ESSENTIEEL (CAKE & CORE CRAFTING) ====================
  {
    id: 'milk',
    name: 'Milk',
    category: 'essential',
    purpose: 'Onmisbaar voor Cake (Breeding).',
    stockIds: ['Milk'],
    lowStockThreshold: 200,
    pals: [{ speciesId: 'CowPal', note: 'Pure Milk-rancher (loopt niet weg)' }],
  },
  {
    id: 'egg',
    name: 'Egg',
    category: 'essential',
    purpose: 'Onmisbaar voor Cake (Breeding).',
    stockIds: ['Egg'],
    lowStockThreshold: 200,
    pals: [{ speciesId: 'ChickenPal', note: 'Enige Egg-rancher voor Cake' }],
  },
  {
    id: 'honey',
    name: 'Honey',
    category: 'essential',
    purpose: 'Cake-ingrediënt + Feed Box slots blokkeren.',
    stockIds: ['Honey'],
    lowStockThreshold: 150,
    pals: [{ speciesId: 'SoldierBee', note: 'Enige Honey-rancher (zet neventaken uit!)' }],
  },
  {
    id: 'pal_oil',
    name: 'High Quality Pal Oil',
    category: 'essential',
    purpose: 'Polymer, Circuit Boards & Assembly Lines.',
    stockIds: ['PalOil'],
    lowStockThreshold: 200,
    pals: [
      { speciesId: 'LazyCatfish_Gold', note: 'Farming Lv. 4 · dropt ook Gold Coins!' },
      { speciesId: 'LazyCatfish', note: 'Goede starter voor High Quality Pal Oil' },
    ],
  },
  {
    id: 'leather',
    name: 'Leather',
    category: 'essential',
    purpose: 'Armor, zadels & inventory pouches (nieuw in v1.0!).',
    stockIds: ['Leather'],
    lowStockThreshold: 150,
    pals: [{ speciesId: 'Serpent', note: 'Farming Lv. 2 · enige Leather-rancher in v1.0' }],
  },
  {
    id: 'electric_organ',
    name: 'Electric Organ',
    category: 'essential',
    purpose: 'Bio Batteries, Large Power Generators & Laser Ammo.',
    stockIds: ['ElectricOrgan'],
    lowStockThreshold: 150,
    pals: [{ speciesId: 'ElecCat', note: 'Zet Handiwork/Electricity uit op Monitoring Stand' }],
  },
  {
    id: 'ice_organ',
    name: 'Ice Organ',
    category: 'essential',
    purpose: 'Koelkasten, Coolers & Cryo-recepten.',
    stockIds: ['IceOrgan'],
    lowStockThreshold: 100,
    pals: [
      { speciesId: 'IceFox', note: 'Farming Lv. 3 · #1 Ice Organ-rancher (zet Cooling uit)' },
      { speciesId: 'Bastet_Ice', note: 'Farming Lv. 1 · prima tijdelijke starter' },
    ],
  },
  {
    id: 'flame_organ',
    name: 'Flame Organ',
    category: 'essential',
    purpose: 'Ovens, Electric Kitchens & vuur-munitie.',
    stockIds: ['FireOrgan'],
    lowStockThreshold: 150,
    pals: [
      { speciesId: 'Kelpie_Fire', note: 'Alleen Kindling als neventaak (minste afleiding)' },
      { speciesId: 'FlameBambi', note: 'Alleen Kindling als neventaak' },
      { speciesId: 'LavaGirl', note: 'Zet Kindling/Handiwork/Transport uit op Monitoring Stand' },
    ],
  },
  {
    id: 'venom_gland',
    name: 'Venom Gland',
    category: 'essential',
    purpose: 'Corrosive Solvent (v1.0.5 late-game gear & Meteor Launcher).',
    stockIds: ['Venom'],
    lowStockThreshold: 100,
    pals: [
      { speciesId: 'BerryGoat_Dark', note: 'Dark 24/7 · zet Planting uit voor pure Ranch-focus' },
      { speciesId: 'NegativeKoala', note: 'Dark 24/7 · zet Handiwork/Mining/Transport uit' },
    ],
  },
  {
    id: 'pal_fluids',
    name: 'Pal Fluids',
    category: 'essential',
    purpose: 'Cement, Hot Springs & water-structuren.',
    stockIds: ['PalFluid'],
    lowStockThreshold: 150,
    pals: [{ speciesId: 'Kelpie', note: 'Enige Pal Fluids-rancher (zet Watering uit)' }],
  },
  {
    id: 'bone',
    name: 'Bone',
    category: 'essential',
    purpose: 'Cement & Recovery Meds.',
    stockIds: ['bone'],
    lowStockThreshold: 150,
    pals: [
      { speciesId: 'CandleGhost', note: 'Dark 24/7 · Farming Lv. 2 (zet Kindling/Mining/Handiwork uit)' },
      { speciesId: 'DarkCrow', note: 'Dark 24/7 · Farming Lv. 1 (alleen Lumbering als neventaak)' },
      { speciesId: 'CuteFox', note: 'Alleen kleine kans als bijvangst naast Spheres/Gold', isSecondary: true },
    ],
  },

  // ==================== EXTRA / LUXE & PASSIEF INKOMEN ====================
  {
    id: 'high_quality_cloth',
    name: 'High Quality Cloth',
    category: 'extra',
    purpose: 'Late-game armor/zadels én ~264 Gold per stuk waard bij verkoop!',
    stockIds: ['Cloth2'],
    pals: [
      { speciesId: 'WhiteMoth_Neutral', note: 'Farming Lv. 4 · hoogste High Quality Cloth opbrengst' },
      { speciesId: 'WhiteMoth', note: 'Farming Lv. 3 · top passieve inkomstenbron' },
    ],
  },
  {
    id: 'gold_coins',
    name: 'Gold Coins',
    category: 'extra',
    purpose: 'Direct passief goud in de Ranch.',
    stockIds: ['Money'],
    pals: [
      { speciesId: 'LazyCatfish_Gold', note: 'Farming Lv. 4 · Gold Coins + High Quality Pal Oil!' },
      { speciesId: 'Bastet', note: 'Dark 24/7 · graaft dag en nacht Gold Coins op' },
      { speciesId: 'CuteFox', note: 'Graaft Gold Coins, Spheres & pijlen op' },
    ],
  },
  {
    id: 'mushrooms',
    name: 'Mushrooms & Cavern Mushrooms',
    category: 'extra',
    purpose: 'Recovery Meds, elixers & sterk eten.',
    stockIds: ['Mushroom', 'CaveMushroom'],
    pals: [{ speciesId: 'MushroomDragon', note: 'Farming Lv. 3 · dropt beide paddenstoelsoorten' }],
  },
  {
    id: 'wool',
    name: 'Wool',
    category: 'extra',
    purpose: 'Cloth & Pal-bedden.',
    stockIds: ['Wool'],
    lowStockThreshold: 50,
    pals: [
      { speciesId: 'Alpaca', note: 'Farming Lv. 2 · pure Wool-rancher (loopt nooit weg)' },
      { speciesId: 'WoolFox', note: 'Farming Lv. 2 · alleen Gathering als neventaak' },
      { speciesId: 'SheepBall', note: 'Farming Lv. 1 · veel neventaken' },
    ],
  },
  {
    id: 'seeds',
    name: 'Groente-zaden',
    category: 'extra',
    purpose: 'Lettuce, Potato, Carrot & Onion Seeds voor nieuwe akkers.',
    stockIds: ['LettuceSeeds', 'PotatoSeeds', 'CarrotSeeds', 'OnionSeeds'],
    pals: [{ speciesId: 'VioletFairy', note: 'Farming Lv. 2 · dropt 4 soorten groentezaden' }],
  },
  {
    id: 'cotton_candy',
    name: 'Cotton Candy / Caramel',
    category: 'extra',
    purpose: 'Bederft nooit · ideaal SAN-voer (Terra remt ook honger!).',
    stockIds: ['Sweet', 'Sweet_Caramel'],
    pals: [
      { speciesId: 'SweetsSheep_Ground', note: 'Caramel Cotton Candy + vertraagt honger van base-Pals' },
      { speciesId: 'SweetsSheep', note: 'Gewone Cotton Candy (bederft nooit)' },
    ],
  },
  {
    id: 'berries',
    name: 'Red Berries',
    category: 'extra',
    purpose: 'Extra bessen (meestal sneller via Berry Plantations).',
    stockIds: ['Berries'],
    pals: [{ speciesId: 'BerryGoat', note: 'Farming Lv. 1 · dropt Red Berries in de Ranch' }],
  },
];

export type RanchItemStatus = 'active' | 'disabled_in_base' | 'in_palbox' | 'missing';

export interface ActiveRanchPalEval extends ActiveRanchPalSnapshot {
  baseLabel: string;
  baseHasRanch: boolean;
  species: PalSpeciesDef;
  isDark: boolean;
  note: string;
}

export interface RankedRanchCandidate {
  species: PalSpeciesDef;
  farmingLevel: number;
  isDark: boolean;
  note: string;
  isSecondary: boolean;
  ownedBucket?: OwnedSpeciesBucket;
  score: number;
}

export interface RanchItemEvaluation {
  item: RanchDropItemSpec;
  status: RanchItemStatus;
  activePals: ActiveRanchPalEval[];
  disabledInBasePals: ActiveRanchPalEval[];
  inBaseWithoutRanchPals: ActiveRanchPalEval[];
  candidates: RankedRanchCandidate[];
  ownedCandidates: RankedRanchCandidate[];
  upgradeCandidate?: RankedRanchCandidate;
  breedSuggestion?: QuickBreedSuggestion;
  stock?: number;
  isLowStock: boolean;
  hasDistractingWorks: boolean;
}

export interface RanchOverviewEvaluation {
  hasLiveRanchData: boolean;
  totalRanches: number;
  totalRanchSlots: number;
  occupiedRanchSlots: number;
  bases: RanchBaseSnapshot[];
  items: RanchItemEvaluation[];
  counts: {
    total: number;
    active: number;
    disabledInBase: number;
    inPalbox: number;
    missing: number;
    upgradeable: number;
    essentialTotal: number;
    essentialActive: number;
    essentialMissingOrInactive: number;
  };
}

function scoreCandidate(species: PalSpeciesDef, isSecondary: boolean): number {
  const farmingLv = species.workSuitabilities.farming ?? 1;
  const isDark = species.elements.includes('Dark');
  const otherWorks = Object.keys(species.workSuitabilities).filter((w) => w !== 'farming').length;
  const secondaryPenalty = isSecondary ? -500 : 0;
  return farmingLv * 100 + (isDark ? 35 : 0) - otherWorks * 4 + secondaryPenalty;
}

export function evaluateRanchOverview(
  ownedPals: ParsedPal[],
  ranchOverview?: RanchOverview | null,
  precomputedOwnedIndex?: OwnedSpeciesIndex,
): RanchOverviewEvaluation {
  const ownedIndex = precomputedOwnedIndex ?? buildOwnedSpeciesIndex(ownedPals);
  const hasLiveRanchData = Boolean(ranchOverview);
  const bases = ranchOverview?.bases ?? [];
  const itemStock = ranchOverview?.itemStock;

  const activeBySpeciesId = new Map<string, ActiveRanchPalEval[]>();
  let occupiedRanchSlots = 0;

  for (const base of bases) {
    const hasRanch = base.ranchCount > 0;
    for (const worker of base.activeRanchPals) {
      const species = resolveSpecies(worker.speciesId);
      if (hasRanch && !worker.farmingDisabled) {
        occupiedRanchSlots += 1;
      }
      const entry: ActiveRanchPalEval = {
        ...worker,
        baseLabel: base.baseLabel,
        baseHasRanch: hasRanch,
        species,
        isDark: species.elements.includes('Dark'),
        note: '',
      };
      const arr = activeBySpeciesId.get(species.id);
      if (arr) arr.push(entry);
      else activeBySpeciesId.set(species.id, [entry]);
    }
  }

  const items: RanchItemEvaluation[] = RANCH_DROP_ITEMS.map((item) => {
    const noteById = new Map(item.pals.map((c) => [resolveSpecies(c.speciesId).id, c.note]));
    const candidates: RankedRanchCandidate[] = item.pals
      .map((c): RankedRanchCandidate => {
        const species = resolveSpecies(c.speciesId);
        return {
          species,
          farmingLevel: species.workSuitabilities.farming ?? 1,
          isDark: species.elements.includes('Dark'),
          note: c.note,
          isSecondary: Boolean(c.isSecondary),
          ownedBucket: ownedIndex.get(species.id),
          score: scoreCandidate(species, Boolean(c.isSecondary)),
        };
      })
      .sort((a, b) => b.score - a.score);

    const activePals: ActiveRanchPalEval[] = [];
    const disabledInBasePals: ActiveRanchPalEval[] = [];
    const inBaseWithoutRanchPals: ActiveRanchPalEval[] = [];

    for (const cand of candidates) {
      const workers = activeBySpeciesId.get(cand.species.id) ?? [];
      for (const w of workers) {
        const withNote: ActiveRanchPalEval = {
          ...w,
          note: noteById.get(cand.species.id) ?? '',
        };
        if (w.baseHasRanch) {
          if (w.farmingDisabled) disabledInBasePals.push(withNote);
          else activePals.push(withNote);
        } else {
          inBaseWithoutRanchPals.push(withNote);
        }
      }
    }

    const ownedCandidates = candidates.filter((c) => Boolean(c.ownedBucket && c.ownedBucket.total > 0));

    let status: RanchItemStatus;
    if (activePals.length > 0) status = 'active';
    else if (disabledInBasePals.length > 0) status = 'disabled_in_base';
    else if (ownedCandidates.length > 0) status = 'in_palbox';
    else status = 'missing';

    let upgradeCandidate: RankedRanchCandidate | undefined;
    const topPrimary = candidates.find((c) => !c.isSecondary) ?? candidates[0];
    if (status === 'active' && topPrimary) {
      const bestActive = activePals.reduce((best, cur) => {
        const curSec = item.pals.find((p) => resolveSpecies(p.speciesId).id === cur.species.id)?.isSecondary ?? false;
        const bestSec = item.pals.find((p) => resolveSpecies(p.speciesId).id === best.species.id)?.isSecondary ?? false;
        return scoreCandidate(cur.species, curSec) > scoreCandidate(best.species, bestSec) ? cur : best;
      }, activePals[0]!);
      const bestActiveIsSecondary =
        item.pals.find((p) => resolveSpecies(p.speciesId).id === bestActive.species.id)?.isSecondary ?? false;
      const isBetterLevel = topPrimary.farmingLevel > bestActive.farmingLevel;
      const isDarkUpgrade =
        topPrimary.isDark && !bestActive.isDark && topPrimary.farmingLevel >= bestActive.farmingLevel;
      if (bestActiveIsSecondary || isBetterLevel || isDarkUpgrade) {
        upgradeCandidate = topPrimary;
      }
    }

    let breedSuggestion: QuickBreedSuggestion | undefined;
    if (status === 'missing' && topPrimary) {
      breedSuggestion = findQuickBreedSuggestion(topPrimary.species.id, ownedIndex);
    } else if (upgradeCandidate && !upgradeCandidate.ownedBucket) {
      breedSuggestion = findQuickBreedSuggestion(upgradeCandidate.species.id, ownedIndex);
    }

    const stock =
      itemStock !== undefined
        ? item.stockIds.reduce((sum, id) => sum + (itemStock[id] ?? 0), 0)
        : undefined;
    const isLowStock =
      stock !== undefined &&
      item.lowStockThreshold !== undefined &&
      stock < item.lowStockThreshold;

    const hasDistractingWorks = activePals.some((p) => p.distractingWorksEnabled.length > 0);

    return {
      item,
      status,
      activePals,
      disabledInBasePals,
      inBaseWithoutRanchPals,
      candidates,
      ownedCandidates,
      upgradeCandidate,
      breedSuggestion,
      stock,
      isLowStock,
      hasDistractingWorks,
    };
  });

  const essentialItems = items.filter((x) => x.item.category === 'essential');

  return {
    hasLiveRanchData,
    totalRanches: ranchOverview?.totalRanches ?? 0,
    totalRanchSlots: ranchOverview?.totalRanchSlots ?? 0,
    occupiedRanchSlots,
    bases,
    items,
    counts: {
      total: items.length,
      active: items.filter((x) => x.status === 'active').length,
      disabledInBase: items.filter((x) => x.status === 'disabled_in_base').length,
      inPalbox: items.filter((x) => x.status === 'in_palbox').length,
      missing: items.filter((x) => x.status === 'missing').length,
      upgradeable: items.filter((x) => Boolean(x.upgradeCandidate)).length,
      essentialTotal: essentialItems.length,
      essentialActive: essentialItems.filter((x) => x.status === 'active').length,
      essentialMissingOrInactive: essentialItems.filter((x) => x.status !== 'active').length,
    },
  };
}

export interface PalRanchDropBadgeInfo {
  items: RanchDropItemSpec[];
  farmingLevel: number;
  activeBases: string[];
  farmingDisabledBases: string[];
}

export function getRanchDropInfoForSpecies(
  speciesId: string,
  ranchOverview?: RanchOverview | null,
): PalRanchDropBadgeInfo | null {
  const sp = resolveSpecies(speciesId);
  const farmingLevel = sp.workSuitabilities.farming ?? 0;
  const matched = RANCH_DROP_ITEMS.filter((it) =>
    it.pals.some((p) => resolveSpecies(p.speciesId).id === sp.id),
  );
  if (matched.length === 0 || farmingLevel <= 0) return null;

  const activeBases: string[] = [];
  const farmingDisabledBases: string[] = [];
  if (ranchOverview) {
    for (const base of ranchOverview.bases) {
      if (base.ranchCount <= 0) continue;
      for (const w of base.activeRanchPals) {
        if (resolveSpecies(w.speciesId).id !== sp.id) continue;
        if (w.farmingDisabled) {
          if (!farmingDisabledBases.includes(base.baseLabel)) {
            farmingDisabledBases.push(base.baseLabel);
          }
        } else if (!activeBases.includes(base.baseLabel)) {
          activeBases.push(base.baseLabel);
        }
      }
    }
  }

  return { items: matched, farmingLevel, activeBases, farmingDisabledBases };
}
