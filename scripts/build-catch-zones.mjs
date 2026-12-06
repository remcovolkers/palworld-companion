import fs from 'node:fs';
import path from 'node:path';

const PALPAGOS_PATH =
  process.env.PALPAGOS_SPAWNS_PATH ||
  'C:/Users/mragr/.gemini/antigravity/brain/997ff1b9-48ae-482b-a920-0a8c722b28f9/scratch/atlas-spawns/palpagos-spawns.json';
const TREE_PATH =
  process.env.TREE_SPAWNS_PATH ||
  'C:/Users/mragr/.gemini/antigravity/brain/997ff1b9-48ae-482b-a920-0a8c722b28f9/scratch/atlas-spawns/tree-spawns.json';
const PALS_PATH = path.resolve('src/data/pals.json');
const OUT_PATH = path.resolve('src/data/catchZones.json');

const pals = JSON.parse(fs.readFileSync(PALS_PATH, 'utf8'));
const validPalIds = new Set(pals.map((p) => p.id));

const palpagosPayload = JSON.parse(fs.readFileSync(PALPAGOS_PATH, 'utf8'));
const treePayload = JSON.parse(fs.readFileSync(TREE_PATH, 'utf8'));

/**
 * 15 recognizable Palworld 1.0 progression zones:
 * - 12 geographic Palpagos regions with strict comfortMaxLevel (no Lv 38-55 boss leaks into starter zones!)
 * - 2 transparent Overworld High-Level / Alpha Boss tiers catching over-leveled spawns WITH their real `areaHint`
 * - 1 World Tree endgame region (Lv 65-80)
 */
const ZONE_DEFS = [
  {
    id: 'windswept_hills',
    name: 'Windswept Hills',
    subtitle: 'Startgebied · Plateau of Beginnings & heuvels',
    minLevel: 1,
    maxLevel: 18,
    comfortMaxLevel: 20,
    tier: 'early',
  },
  {
    id: 'sea_breeze_marsh',
    name: 'Starteilanden & Archipel',
    subtitle: 'Sea Breeze, Marsh, Eastern Wild & Forgotten Island',
    minLevel: 1,
    maxLevel: 24,
    comfortMaxLevel: 25,
    tier: 'early',
  },
  {
    id: 'bamboo_groves',
    name: 'Bamboo Groves',
    subtitle: 'Bamboebossen, rivierdalen & westelijke heuvels',
    minLevel: 10,
    maxLevel: 28,
    comfortMaxLevel: 29,
    tier: 'mid',
  },
  {
    id: 'verdant_brook',
    name: 'Verdant Brook',
    subtitle: 'Groene vallei, watervallen & centrale bossen',
    minLevel: 14,
    maxLevel: 34,
    comfortMaxLevel: 35,
    tier: 'mid',
  },
  {
    id: 'sanctuary_1',
    name: 'Wildlife Sanctuary No. 1',
    subtitle: 'Zuidelijk reservaat-eiland (zeldzame Pals)',
    minLevel: 18,
    maxLevel: 30,
    comfortMaxLevel: 35,
    tier: 'mid',
  },
  {
    id: 'twilight_dunes',
    name: 'Twilight Dunes',
    subtitle: 'Centrale woestijn & oases',
    minLevel: 18,
    maxLevel: 36,
    comfortMaxLevel: 38,
    tier: 'mid',
  },
  {
    id: 'overworld_alphas_mid',
    name: 'Overworld Alphas · Mid-Game',
    subtitle: 'Sterke veld-Alphas (Lv 28–45) in start- & mid-regio’s',
    minLevel: 28,
    maxLevel: 45,
    comfortMaxLevel: 45,
    tier: 'mid_alpha',
  },
  {
    id: 'mount_obsidian',
    name: 'Mount Obsidian',
    subtitle: 'Vulkaangebied · hittebestendige gear nodig',
    minLevel: 28,
    maxLevel: 50,
    comfortMaxLevel: 52,
    tier: 'late',
  },
  {
    id: 'dessicated_desert',
    name: 'Dessicated Desert',
    subtitle: 'Noordoostelijke grote woestijn',
    minLevel: 28,
    maxLevel: 50,
    comfortMaxLevel: 52,
    tier: 'late',
  },
  {
    id: 'sanctuary_2_3',
    name: 'Wildlife Sanctuaries No. 2 & 3',
    subtitle: 'Noordwest- & noordoostelijke reservaten',
    minLevel: 35,
    maxLevel: 55,
    comfortMaxLevel: 60,
    tier: 'late',
  },
  {
    id: 'astral_mountains',
    name: 'Astral Mountains',
    subtitle: 'Sneeuwtoppen · koudebestendige gear nodig',
    minLevel: 35,
    maxLevel: 55,
    comfortMaxLevel: 56,
    tier: 'late',
  },
  {
    id: 'sakurajima',
    name: 'Sakurajima',
    subtitle: 'Kersenbloesem-eiland ten noordwesten',
    minLevel: 40,
    maxLevel: 58,
    comfortMaxLevel: 60,
    tier: 'late',
  },
  {
    id: 'overworld_alphas_high',
    name: 'Overworld Bosses & High-Level',
    subtitle: 'Lv 46–70 Alphas & zeldzame high-level spawns op Palpagos',
    minLevel: 46,
    maxLevel: 70,
    comfortMaxLevel: 72,
    tier: 'endgame_alpha',
  },
  {
    id: 'feybreak_island',
    name: 'Feybreak Island',
    subtitle: 'Zuidwestelijk uitbreidingseiland (Lv 50–72)',
    minLevel: 50,
    maxLevel: 72,
    comfortMaxLevel: 75,
    tier: 'endgame',
  },
  {
    id: 'world_tree',
    name: 'The World Tree',
    subtitle: 'Endgame-regio rond de Wereldboom (Lv 65–80)',
    minLevel: 65,
    maxLevel: 80,
    comfortMaxLevel: 85,
    tier: 'endgame',
  },
];

const ZONE_BY_ID = new Map(ZONE_DEFS.map((z) => [z.id, z]));

/**
 * Classifies a Palpagos `(mapX, mapY, minLevel)` spawn into its geographic Palworld 1.0 region.
 * Isolated islands (Feybreak, Sanctuaries, Forgotten Island, Sakurajima) are checked first.
 */
function classifyPalpagosRegion(x, y, minLevel) {
  // 1. Feybreak Island & far southwestern isles (incl. northern Anubis peninsula x <= -1020)
  if ((x <= -580 && y <= -780) || x <= -1020) return 'feybreak_island';
  // 2. Wildlife Sanctuary No. 1 (small island south of Windswept/Sea Breeze)
  if (x >= 0 && x <= 165 && y >= -790 && y <= -630) return 'sanctuary_1';
  // 3. Wildlife Sanctuary No. 2 (northwest of Mount Obsidian)
  if (x >= -770 && x <= -590 && y >= -200 && y <= -40) return 'sanctuary_2_3';
  // 4. Wildlife Sanctuary No. 3 (far northeast off Dessicated Desert)
  if (x >= 575 && y >= 520) return 'sanctuary_2_3';
  // 5. Forgotten Island & Ice Wind Island (northwest starter islands Lv 1-22 between Obsidian & Sakurajima)
  if (x >= -520 && x <= -240 && y >= -120 && y <= 110 && minLevel <= 25) return 'sea_breeze_marsh';
  // 6. Sakurajima Island (northwest cherry-blossom island)
  if ((x <= -510 && y > -100 && y <= 480) || (x <= -320 && y > 80 && y <= 460 && minLevel >= 38)) {
    return 'sakurajima';
  }
  // 7. Astral Mountains (northern snow peaks)
  if (x > -520 && x <= 170 && y >= 140) return 'astral_mountains';
  // 8. Dessicated Desert (northeast desert & shores)
  if (x > 170 && y >= 65) return 'dessicated_desert';
  // 9. Mount Obsidian (western volcanic island)
  if (x <= -280 && y <= -40 && y > -820) return 'mount_obsidian';
  // 10. Windswept Hills (core starting hills)
  if (x >= -100 && x <= 260 && y >= -590 && y <= -300) return 'windswept_hills';
  // 11. Sea Breeze Archipelago & Marsh / Eastern Wild Islands
  if ((x > -340 && x < -100 && y <= -510) || (x > 260 && y <= -110) || (x >= -100 && x <= 260 && y < -590)) {
    return 'sea_breeze_marsh';
  }
  // 12. Bamboo Groves (central-west bamboo valleys)
  if (x > -280 && x <= 30 && y > -510 && y <= -140) return 'bamboo_groves';
  // 13. Twilight Dunes (central desert)
  if (x > -280 && x <= 170 && y > -140 && y < 140) return 'twilight_dunes';
  // 14. Verdant Brook (central-east forests & rivers)
  if (x > 30 && y > -300 && y < 65) return 'verdant_brook';

  if (x < -280) return 'mount_obsidian';
  if (y > 100) return 'dessicated_desert';
  return 'sea_breeze_marsh';
}

// Deduplicate UE wild entries that sit directly on top of an Alpha Boss point
const alphaCoordsByPal = new Set();
for (const s of palpagosPayload.spawns) {
  if (s.kind !== 'alpha') continue;
  alphaCoordsByPal.add(`${s.palId}|${Math.round(s.mapX)}|${Math.round(s.mapY)}|${s.minLevel}`);
}

const zoneBuckets = new Map();
for (const z of ZONE_DEFS) {
  zoneBuckets.set(z.id, new Map());
}

function addToBucket(zoneId, areaHint, speciesId, kind, minLevel, maxLevel, availability, mapCoords) {
  const spMap = zoneBuckets.get(zoneId);
  if (!spMap) return;
  let rec = spMap.get(speciesId);
  if (!rec) {
    rec = { wild: null, alpha: null };
    spMap.set(speciesId, rec);
  }
  const slot = kind === 'alpha' ? 'alpha' : 'wild';
  let agg = rec[slot];
  if (!agg) {
    agg = {
      minLevel,
      maxLevel,
      hasDay: false,
      hasNight: false,
      areaHintCounts: new Map(),
      bestCoord: mapCoords ?? null,
      bestCoordLevel: minLevel,
    };
    rec[slot] = agg;
  }
  agg.minLevel = Math.min(agg.minLevel, minLevel);
  agg.maxLevel = Math.max(agg.maxLevel, maxLevel);
  if (availability === 'day' || availability === 'both') agg.hasDay = true;
  if (availability === 'night' || availability === 'both') agg.hasNight = true;
  if (mapCoords && minLevel < agg.bestCoordLevel) {
    agg.bestCoordLevel = minLevel;
    agg.bestCoord = mapCoords;
  }
  if (areaHint) {
    agg.areaHintCounts.set(areaHint, (agg.areaHintCounts.get(areaHint) ?? 0) + 1);
  }
}

for (const s of palpagosPayload.spawns) {
  if (!validPalIds.has(s.palId)) continue;
  const rx = Math.round(s.mapX);
  const ry = Math.round(s.mapY);
  const dupKey = `${s.palId}|${rx}|${ry}|${s.minLevel}`;
  if (s.kind === 'wild' && alphaCoordsByPal.has(dupKey)) continue;

  const geoZoneId = classifyPalpagosRegion(s.mapX, s.mapY, s.minLevel);
  const geoZone = ZONE_BY_ID.get(geoZoneId);
  let targetZoneId = geoZoneId;
  let areaHint = undefined;

  if (s.minLevel > geoZone.comfortMaxLevel) {
    if (s.minLevel < 28) {
      // Gently promote Lv 21-27 border spawns to Bamboo Groves (Lv 10-28) rather than Mid-Game Alphas
      targetZoneId = 'bamboo_groves';
    } else if (s.minLevel <= 45) {
      targetZoneId = 'overworld_alphas_mid';
      areaHint = geoZone.name;
    } else {
      targetZoneId = 'overworld_alphas_high';
      areaHint = geoZone.name;
    }
  }

  addToBucket(
    targetZoneId,
    areaHint,
    s.palId,
    s.kind,
    s.minLevel,
    s.maxLevel,
    s.availability || 'both',
    { x: rx, y: ry },
  );
}

for (const s of treePayload.spawns) {
  if (!validPalIds.has(s.palId)) continue;
  addToBucket(
    'world_tree',
    undefined,
    s.palId,
    s.kind || 'wild',
    s.minLevel,
    s.maxLevel,
    s.availability || 'both',
    undefined,
  );
}

function finalizeAgg(speciesId, kind, agg, isAlphaTier) {
  const availability = agg.hasDay && agg.hasNight ? 'both' : agg.hasNight ? 'night' : 'day';
  let areaHint = undefined;
  if (isAlphaTier && agg.areaHintCounts.size > 0) {
    areaHint = Array.from(agg.areaHintCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  return {
    id: speciesId,
    minLv: agg.minLevel,
    maxLv: agg.maxLevel,
    ...(kind === 'alpha' ? { kind: 'alpha' } : {}),
    ...(availability !== 'both' ? { av: availability } : {}),
    ...(agg.bestCoord ? { x: agg.bestCoord.x, y: agg.bestCoord.y } : {}),
    ...(areaHint ? { area: areaHint } : {}),
  };
}

const outZones = ZONE_DEFS.map((z) => {
  const spMap = zoneBuckets.get(z.id);
  const isAlphaTier = z.tier === 'mid_alpha' || z.tier === 'endgame_alpha';
  const spawns = [];
  for (const [speciesId, rec] of spMap.entries()) {
    // Prefer wild spawns over alpha boss spawns within the same zone
    if (rec.wild) {
      spawns.push(finalizeAgg(speciesId, 'wild', rec.wild, isAlphaTier));
    } else if (rec.alpha) {
      spawns.push(finalizeAgg(speciesId, 'alpha', rec.alpha, isAlphaTier));
    }
  }
  spawns.sort((a, b) => a.minLv - b.minLv || a.id.localeCompare(b.id));
  return {
    id: z.id,
    name: z.name,
    subtitle: z.subtitle,
    minLevel: z.minLevel,
    maxLevel: z.maxLevel,
    tier: z.tier,
    spawns,
  };
});

const payload = {
  gameVersion: '1.0.5',
  source: 'palworld-atlas-data (steamBuildId 25247047)',
  zones: outZones,
};

const jsonStr = JSON.stringify(payload);
fs.writeFileSync(OUT_PATH, jsonStr);

const allCovered = new Set();
for (const z of outZones) {
  for (const sp of z.spawns) allCovered.add(sp.id);
  const maxActualMin = z.spawns.reduce((m, s) => Math.max(m, s.minLv), 0);
  console.log(
    `${z.id.padEnd(22)} | Lv ${String(z.minLevel).padStart(2)}-${String(z.maxLevel).padEnd(2)} (maxMin=${String(maxActualMin).padStart(2)}) | ${String(z.spawns.length).padStart(3)} sp | ${z.spawns.slice(0, 3).map((s) => `${s.id}(${s.kind ? 'a' : 'w'}:${s.minLv})`).join(', ')}`,
  );
}
console.log(`\nWrote ${OUT_PATH} (${(jsonStr.length / 1024).toFixed(1)} KB) — covered ${allCovered.size}/${validPalIds.size} species.`);

for (const checkId of ['SakuraSaurus_Water', 'Anubis', 'Manticore', 'BlackMetalDragon', 'GrassMammoth', 'BluePlatypus', 'FlameBuffalo', 'FoxMage', 'IceHorse']) {
  const hits = outZones
    .map((z) => {
      const hit = z.spawns.find((s) => s.id === checkId);
      return hit ? `${z.id}(${hit.kind || 'wild'} Lv${hit.minLv}-${hit.maxLv}${hit.area ? ' @' + hit.area : ''})` : null;
    })
    .filter(Boolean);
  console.log(`  check ${checkId.padEnd(20)} -> ${hits.join(', ')}`);
}
