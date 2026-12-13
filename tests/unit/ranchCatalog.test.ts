import { describe, expect, it } from 'vitest';
import { ALL_SPECIES, resolveSpecies } from '../../src/data/registry';
import { RANCH_DROP_ITEMS, evaluateRanchOverview, getRanchDropInfoForSpecies } from '../../src/data/ranchCatalog';
import { FLYING_MOUNTS, SWIMMING_MOUNTS, rankOwnedMounts } from '../../src/data/mounts';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';

describe('Ranch & Inkomen Catalog + Mounts (v1.0.5)', () => {
  it('covers every Farming-capable Pal in pals.json with valid species IDs', () => {
    const covered = new Set<string>();
    for (const item of RANCH_DROP_ITEMS) {
      for (const p of item.pals) {
        const sp = resolveSpecies(p.speciesId);
        expect(sp.workSuitabilities.farming ?? 0).toBeGreaterThan(0);
        covered.add(sp.id);
      }
    }

    const farmingPalsInDb = ALL_SPECIES.filter((s) => (s.workSuitabilities.farming ?? 0) > 0);
    for (const sp of farmingPalsInDb) {
      expect(covered.has(sp.id), `Missing Ranch Pal ${sp.id} (${sp.name}) in RANCH_DROP_ITEMS`).toBe(true);
    }
    expect(RANCH_DROP_ITEMS).toHaveLength(18);
  });

  it('evaluates live Ranch workers, Monitoring Stand distractions, low stock, and Palbox readiness on Demo Save', () => {
    const demo = createDemoSaveSnapshot();
    const evalRes = evaluateRanchOverview(demo.pals, demo.ranchOverview);

    expect(evalRes.hasLiveRanchData).toBe(true);
    expect(evalRes.totalRanches).toBe(4);
    expect(evalRes.totalRanchSlots).toBe(16);
    expect(evalRes.counts.active).toBeGreaterThanOrEqual(4);

    // Milk is active via Mozzarina (CowPal)
    const milk = evalRes.items.find((i) => i.item.id === 'milk');
    expect(milk?.status).toBe('active');
    expect(milk?.stock).toBe(420);
    expect(milk?.isLowStock).toBe(false);

    // Honey is active via Beegarde (SoldierBee) with distracting works enabled on Monitoring Stand
    const honey = evalRes.items.find((i) => i.item.id === 'honey');
    expect(honey?.status).toBe('active');
    expect(honey?.hasDistractingWorks).toBe(true);
    expect(honey?.stock).toBe(1240);

    // Electric Organ has low stock (72 < 150)
    const elec = evalRes.items.find((i) => i.item.id === 'electric_organ');
    expect(elec?.isLowStock).toBe(true);

    // Mau Cryst (Bastet_Ice) drops Ice Organ in v1.0.5!
    const mauCrystInfo = getRanchDropInfoForSpecies('Bastet_Ice', demo.ranchOverview);
    expect(mauCrystInfo?.items.map((x) => x.id)).toEqual(['ice_organ']);
  });

  it('ranks owned Flying & Swimming mounts accurately with movement speed passives', () => {
    const demo = createDemoSaveSnapshot();
    const flying = rankOwnedMounts(demo.pals, FLYING_MOUNTS);
    expect(flying.length).toBeGreaterThan(0);
    // Verify descending sort order by effectiveSprint
    for (let i = 1; i < flying.length; i++) {
      expect(flying[i - 1]!.effectiveSprint).toBeGreaterThanOrEqual(flying[i]!.effectiveSprint);
    }
    expect(Object.keys(SWIMMING_MOUNTS).length).toBeGreaterThanOrEqual(14);
  });
});
