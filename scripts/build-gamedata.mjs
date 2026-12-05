import fs from 'node:fs';
import path from 'node:path';

const rawSpeciesPath = 'C:/Users/mragr/.gemini/antigravity/brain/aa926995-32bf-4e51-8f91-5445d708a820/scratch/species.json';
const rawUniquePath = 'C:/Users/mragr/.gemini/antigravity/brain/aa926995-32bf-4e51-8f91-5445d708a820/scratch/breeding-unique.json';
const outDir = 'C:/Users/mragr/.gemini/antigravity/scratch/palworld-companion/src/data';

const speciesPayload = JSON.parse(fs.readFileSync(rawSpeciesPath, 'utf8'));
const uniquePayload = JSON.parse(fs.readFileSync(rawUniquePath, 'utf8'));

const WORK_KEY_MAP = {
  kindling: 'kindling',
  emitflame: 'kindling',
  watering: 'watering',
  planting: 'planting',
  seeding: 'planting',
  generating: 'generating_electricity',
  electricity: 'generating_electricity',
  generateelectricity: 'generating_electricity',
  handcraft: 'handiwork',
  handiwork: 'handiwork',
  gathering: 'gathering',
  collection: 'gathering',
  logging: 'lumbering',
  lumbering: 'lumbering',
  deforest: 'lumbering',
  mining: 'mining',
  medicine: 'medicine_production',
  productmedicine: 'medicine_production',
  cooling: 'cooling',
  cool: 'cooling',
  transport: 'transporting',
  transporting: 'transporting',
  farming: 'farming',
  ranching: 'farming',
  monsterfarm: 'farming',
};

const RANCH_DROPS = {
  CowPal: ['Milk'],
  ChickenPal: ['Egg'],
  SoldierBee: ['Honey'],
  SheepBall: ['Wool'],
  Alpaca: ['Wool'],
  FlameBuffalo: ['Flame Organ'],
  Kelpie: ['Pal Fluids'],
  Kelpie_Fire: ['Flame Organ'],
  LazyCatfish: ['High Quality Pal Oil'],
  Sootseer: ['Bone'],
  Bastet: ['Gold Coin'],
  Bastet_Ice: ['Gold Coin'],
  MopKing: ['Cotton Candy'],
  SweetsSheep: ['Cotton Candy'],
  BerryGoat: ['Red Berries'],
  Moth: ['High Quality Cloth'],
  WhiteMoth: ['High Quality Cloth'],
  MimicDog: ['Gold Coin'],
  Flambelle: ['Flame Organ'],
};

const AURA_EFFECTS = {
  MushroomDragon_Dark: 'SAN drain -15% aura (24/7)',
  MushroomDragon: 'SAN drain -15% aura',
  LeafPrincess: 'Crop growth speed +25% aura',
  BlueberryFairy: 'Harvest yield boost aura (24/7)',
};

const unknownWorkKeys = new Set();

const uniqueChildSet = new Set();
const uniqueCombos = [];
for (const c of uniquePayload.uniqueCombos ?? []) {
  if (!c.parentA || !c.parentB || !c.child) continue;
  uniqueChildSet.add(c.child);
  uniqueCombos.push({
    parentA: c.parentA,
    parentB: c.parentB,
    child: c.child,
  });
}

// Track self-only species: any species with isBreedable === true AND (unique-only OR Legendary/Raid/non-standard)
// In Palworld, unique-only children (those in breeding-unique.json that ONLY appear via unique combos + self-breed)
// plus classic self-only species (Frostallion, Jetragon, Paladius, Necromus, Bellanoir, Blazamut Ryu, Xenolord, Chikipi)
const EXPLICIT_SELF_ONLY = new Set([
  'IceHorse',
  'JetDragon',
  'SaintCentaur',
  'BlackCentaur',
  'NightLady',
  'NightLady_Dark',
  'KingBahamut_Dragon',
  'DarkMechaDragon',
  'MoonQueen',
  'ChickenPal',
]);

const pals = [];
const seenIds = new Set();

const ELEMENT_NORMALIZE = {
  Earth: 'Ground',
  Electricity: 'Electric',
  Leaf: 'Grass',
  Normal: 'Neutral',
  Neutral: 'Neutral',
  Fire: 'Fire',
  Water: 'Water',
  Grass: 'Grass',
  Electric: 'Electric',
  Ice: 'Ice',
  Ground: 'Ground',
  Dark: 'Dark',
  Dragon: 'Dragon',
};

for (const sp of speciesPayload.species ?? []) {
  const id = sp.codename || sp.tribeKey;
  if (!id || seenIds.has(id)) continue;
  if (!sp.isInPaldeck && !sp.isPlayable) continue;
  if (!(sp.zukanIndex > 0)) continue; // Exclude cut/unreleased dexNo 000 entries
  seenIds.add(id);

  const workSuitabilities = {};
  for (const ws of sp.workSuitability ?? []) {
    const k = String(ws.key || '').toLowerCase().replace(/[^a-z]/g, '');
    const mapped = WORK_KEY_MAP[k];
    if (mapped && ws.level > 0) {
      workSuitabilities[mapped] = ws.level;
    } else if (ws.level > 0) {
      unknownWorkKeys.add(ws.key);
    }
  }

  const elements =
    Array.isArray(sp.elements) && sp.elements.length > 0
      ? sp.elements.map((e) => ELEMENT_NORMALIZE[e] ?? 'Neutral')
      : ['Neutral'];
  const isDark = Boolean(sp.isNocturnal) || elements.includes('Dark');
  const dexNo = `${String(sp.zukanIndex).padStart(3, '0')}${sp.zukanIndexSuffix || ''}`;

  const isUniqueOnly = uniqueChildSet.has(id);
  const selfOnlyBreed = EXPLICIT_SELF_ONLY.has(id) || isUniqueOnly || sp.isBreedable === false;

  const entry = {
    id,
    dexNo,
    name: sp.displayName || id,
    elements,
    isDark,
    workSuitabilities,
    combiRank: typeof sp.combiRank === 'number' && sp.combiRank > 0 ? sp.combiRank : 9999,
    indexOrder: typeof sp.gameIndex === 'number' ? sp.gameIndex : 9999,
    maleProbability: typeof sp.genderRatio === 'number' ? sp.genderRatio : 50,
    transportSpeed: typeof sp.stats?.transportSpeed === 'number' && sp.stats.transportSpeed > 0 ? sp.stats.transportSpeed : 400,
    ...(RANCH_DROPS[id] ? { ranchDrops: RANCH_DROPS[id] } : {}),
    ...(AURA_EFFECTS[id] ? { auraEffect: AURA_EFFECTS[id] } : {}),
    ...(selfOnlyBreed ? { selfOnlyBreed: true } : {}),
  };
  pals.push(entry);
}

pals.sort((a, b) => a.dexNo.localeCompare(b.dexNo) || a.name.localeCompare(b.name));

const selfOnlySpecies = pals.filter((p) => p.selfOnlyBreed).map((p) => p.id);

fs.writeFileSync(path.join(outDir, 'pals.json'), JSON.stringify(pals, null, 2));
fs.writeFileSync(
  path.join(outDir, 'breedingCombos.json'),
  JSON.stringify(
    {
      gameVersion: speciesPayload.gameVersion || '1.0.5',
      extractedAt: speciesPayload.extractedAt,
      uniqueCombos,
      selfOnlySpecies,
    },
    null,
    2,
  ),
);

console.log(`Generated ${pals.length} species (gameVersion ${speciesPayload.gameVersion}), ${uniqueCombos.length} unique combos, ${selfOnlySpecies.length} self-only/unique-only species.`);
if (unknownWorkKeys.size > 0) {
  console.log('Unknown work keys:', Array.from(unknownWorkKeys));
}

// Verify key demo species IDs exist in generated dataset!
const demoIds = [
  'Anubis', 'Umihebi_Fire', 'ThunderDragonMan', 'WingGolem', 'HadesBird', 'IceHorse',
  'MushroomDragon_Dark', 'BlackMetalDragon', 'KingBahamut', 'DrillGame', 'CatBat',
  'HawkBird', 'WhiteTiger', 'CowPal', 'ChickenPal', 'SoldierBee', 'LilyQueen',
  'BlueberryFairy', 'Umihebi', 'Horus_Water', 'IceHorse_Dark', 'Horus', 'Kitsunebi',
  'SheepBall', 'LazyDragon', 'ElecPanda', 'Suzaku', 'CaptainPenguin', 'Ronin',
  'BirdDragon', 'BlackGriffon', 'GrassPanda', 'FlowerDoll', 'GuardianDog', 'JetDragon',
];
const missing = demoIds.filter((id) => !seenIds.has(id));
console.log('Missing demo IDs:', missing.length === 0 ? 'NONE!' : missing);
