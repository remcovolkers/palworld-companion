import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import { parseLevelMetaWorldName } from '../../src/parser/snapshotBuilder';
import { useAppStore } from '../../src/store/useAppStore';
import { createDemoSaveSnapshot } from '../../src/data/demoSave';
import type { SaveSnapshot } from '../../src/types/palworld';

function makeSyntheticWorld(params: {
  worldDirName: string;
  worldName: string;
  baseId: string;
  baseName: string;
  playerUid: string;
  playerName: string;
}): SaveSnapshot {
  return {
    version: 1,
    sourceType: 'level_sav',
    fileName: `${params.worldDirName}/Level.sav`,
    worldName: params.worldName,
    worldDirName: params.worldDirName,
    importedAt: new Date().toISOString(),
    isDedicatedServer: false,
    players: [
      {
        playerUid: params.playerUid,
        playerName: params.playerName,
        palCount: 1,
      },
    ],
    guilds: [],
    bases: [
      {
        baseId: params.baseId,
        name: params.baseName,
        workerInstanceIds: [`pal-${params.worldDirName}`],
        detectedBreedingPens: 1,
        baseCampLevel: 15,
      },
    ],
    pals: [
      {
        instanceId: `pal-${params.worldDirName}`,
        speciesId: 'Anubis',
        gender: 'Male',
        level: 35,
        isAlpha: false,
        isLucky: false,
        condenseRank: 1,
        workSpeedSoulRank: 0,
        passives: ['CraftSpeed_up2'],
        appliedBooks: {},
        ownerPlayerUid: params.playerUid,
        ownerPlayerName: params.playerName,
        location: {
          type: 'base',
          baseId: params.baseId,
          baseName: params.baseName,
          slot: 1,
          label: `${params.baseName} · S.01`,
        },
      },
    ],
    warnings: [],
  };
}

function buildMinimalLevelMetaSav(worldName: string): Uint8Array {
  const chunks: Uint8Array[] = [];
  const pushBytes = (arr: number[]) => chunks.push(new Uint8Array(arr));
  const pushU32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, true);
    chunks.push(b);
  };
  const pushU64 = (n: number) => {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigUint64(0, BigInt(n), true);
    chunks.push(b);
  };
  const encodeFString = (str: string): Uint8Array => {
    const enc = new TextEncoder().encode(str);
    const out = new Uint8Array(4 + enc.length + 1);
    new DataView(out.buffer).setInt32(0, enc.length + 1, true);
    out.set(enc, 4);
    out[4 + enc.length] = 0;
    return out;
  };
  const pushStr = (s: string) => chunks.push(encodeFString(s));

  // GVAS header
  chunks.push(new TextEncoder().encode('GVAS'));
  pushU32(3);
  pushU32(522);
  pushU32(1008);
  pushBytes([5, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
  pushStr('++UE5');
  pushU32(3);
  pushU32(0);
  pushStr('/Script/Pal.PalLevelMetaSaveGame');

  // WorldName StrProperty
  const valBytes = encodeFString(worldName);
  pushStr('WorldName');
  pushStr('StrProperty');
  pushU64(valBytes.length);
  pushBytes([0]);
  chunks.push(valBytes);
  pushStr('None');

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const gvas = new Uint8Array(totalLen);
  let off = 0;
  for (const c of chunks) {
    gvas.set(c, off);
    off += c.length;
  }

  const compressed = zlibSync(gvas);
  const out = new Uint8Array(12 + compressed.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, gvas.length, true);
  dv.setUint32(4, compressed.length, true);
  out[8] = 'P'.charCodeAt(0);
  out[9] = 'l'.charCodeAt(0);
  out[10] = 'Z'.charCodeAt(0);
  out[11] = 0x31; // single zlib
  out.set(compressed, 12);
  return out;
}

describe('Multi-World Save Switcher & LevelMeta.sav', () => {
  it('extracts authentic in-game WorldName from LevelMeta.sav', async () => {
    const metaBytes = buildMinimalLevelMetaSav('Valky Guild Server');
    const name = await parseLevelMetaWorldName(metaBytes);
    expect(name).toBe('Valky Guild Server');
  });

  it('isolates bases, activePens, catch zones, and world rules across 2 worlds + dedicated Demo profile', async () => {
    // Reset store to clean slate
    useAppStore.setState({
      worldProfiles: [],
      activeWorldId: null,
      worldConfigsById: {},
      snapshot: null,
      bases: [],
      activePens: [],
      comfortableZoneIds: [],
    });

    const worldA = makeSyntheticWorld({
      worldDirName: 'AAAA1111AAAA1111AAAA1111AAAA1111',
      worldName: 'Guild Co-op',
      baseId: 'base-a-1',
      baseName: 'Guild Hub',
      playerUid: 'p-a',
      playerName: 'Valky',
    });
    const worldB = makeSyntheticWorld({
      worldDirName: 'BBBB2222BBBB2222BBBB2222BBBB2222',
      worldName: 'Solo Hardcore',
      baseId: 'base-b-1',
      baseName: 'Solo Camp',
      playerUid: 'p-b',
      playerName: 'SoloHero',
    });

    // Load World A -> real saves default to Zelf instellen (custom, roles: []) with real slots & detected breeding pens!
    const idA = await useAppStore.getState().applyParsedSnapshot(worldA);
    expect(useAppStore.getState().bases[0]!.template).toBe('custom');
    expect(useAppStore.getState().bases[0]!.roles).toEqual([]);
    expect(useAppStore.getState().bases[0]!.maxSlots).toBe(15);
    expect(useAppStore.getState().bases[0]!.breedingPens).toBe(1);
    useAppStore.getState().setSurgeryEnabled(false);
    useAppStore.getState().setComfortableZoneIds(['windswept_hills']);
    useAppStore.getState().addExcludedNicknamePrefix('EXP');
    useAppStore.getState().setExcludePrefixesFromBreeding(true);
    useAppStore.getState().renameWorldProfile(idA, 'Mijn Guild Wereld');
    const baseAId = useAppStore.getState().bases[0]!.id;
    useAppStore.getState().renameBase(baseAId, 'Guild Hoofdbasis');

    // Load World B -> automatically becomes profile #2 (also Zelf instellen by default!) without touching World A!
    const idB = await useAppStore.getState().applyParsedSnapshot(worldB);
    expect(idB).not.toBe(idA);
    expect(useAppStore.getState().bases[0]!.template).toBe('custom');
    expect(useAppStore.getState().bases[0]!.roles).toEqual([]);
    expect(useAppStore.getState().worldProfiles).toHaveLength(2);
    expect(useAppStore.getState().surgery.enabled).toBe(true);
    expect(useAppStore.getState().comfortableZoneIds).toEqual([]);
    expect(useAppStore.getState().excludedNicknamePrefixes).toEqual([]);
    expect(useAppStore.getState().excludePrefixesFromBreeding).toBe(false);
    useAppStore.getState().setNightMode247(false);
    useAppStore.getState().setComfortableZoneIds(['world_tree']);

    // Load Demo -> dedicated Demo profile #3 keeps its 3 showcase templates, does NOT overwrite World A or B!
    const demoSnap = createDemoSaveSnapshot();
    const idDemo = await useAppStore.getState().applyParsedSnapshot(demoSnap, true);
    expect(useAppStore.getState().worldProfiles).toHaveLength(3);
    expect(idDemo).toBe('world-demo');
    expect(useAppStore.getState().bases.every((b) => b.roles.length > 0)).toBe(true);

    // Switch back to World A -> verify ALL World A settings & renamed base survived intact!
    const switchedA = await useAppStore.getState().switchWorldProfile(idA);
    expect(switchedA).toBe(true);
    expect(useAppStore.getState().activeWorldId).toBe(idA);
    expect(useAppStore.getState().surgery.enabled).toBe(false);
    expect(useAppStore.getState().nightMode247).toBe(true);
    expect(useAppStore.getState().comfortableZoneIds).toEqual(['windswept_hills']);
    expect(useAppStore.getState().excludedNicknamePrefixes).toEqual(['EXP']);
    expect(useAppStore.getState().excludePrefixesFromBreeding).toBe(true);
    expect(useAppStore.getState().bases[0]!.name).toBe('Guild Hoofdbasis');

    // Re-upload World A -> smart matching updates profile A in-place, keeping customName & base name!
    const reuploadedId = await useAppStore.getState().applyParsedSnapshot({
      ...worldA,
      importedAt: new Date().toISOString(),
    });
    expect(reuploadedId).toBe(idA);
    expect(useAppStore.getState().worldProfiles).toHaveLength(3);
    expect(useAppStore.getState().worldProfiles.find((p) => p.id === idA)?.name).toBe(
      'Mijn Guild Wereld',
    );
    expect(useAppStore.getState().bases[0]!.name).toBe('Guild Hoofdbasis');

    // Switch to World B -> verify World B kept nightMode247=false & feybreak catch zone!
    const switchedB = await useAppStore.getState().switchWorldProfile(idB);
    expect(switchedB).toBe(true);
    expect(useAppStore.getState().nightMode247).toBe(false);
    expect(useAppStore.getState().comfortableZoneIds).toEqual(['world_tree']);

    // Delete active World B -> falls back cleanly to remaining profile!
    await useAppStore.getState().deleteWorldProfile(idB);
    expect(useAppStore.getState().worldProfiles).toHaveLength(2);
    expect(useAppStore.getState().activeWorldId).toBe(idA);
    expect(useAppStore.getState().snapshot?.worldDirName).toBe('AAAA1111AAAA1111AAAA1111AAAA1111');
  });
});
