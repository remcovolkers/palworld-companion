import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import { decompressPalworldSav, SaveDecompressionError } from '../../src/parser/decompress';
import { parseFullSmallGvas, parseSelectiveLevelGvas } from '../../src/parser/gvasReader';
import {
  decodeCharacterRawData,
  decodeDynamicEggRawData,
  decodeGuildRawData,
  decodeItemSlotRawData,
} from '../../src/parser/rawDataDecoders';
import {
  isPlaceholderBaseName,
  parseSaveFiles,
  sanitizeBaseCampName,
  sanitizeSaveSnapshot,
} from '../../src/parser/snapshotBuilder';
import { sanitizePersistedBases } from '../../src/store/useAppStore';
import { createBaseFromTemplate } from '../../src/data/baseTemplates';
import type { SaveSnapshot } from '../../src/types/palworld';

// Minimal GVAS binary builder for deterministic parser contract tests
class BinWriter {
  private chunks: Uint8Array[] = [];
  private len = 0;

  writeBytes(b: Uint8Array) {
    this.chunks.push(b);
    this.len += b.length;
  }
  writeUint8(v: number) {
    const b = new Uint8Array(1);
    b[0] = v;
    this.writeBytes(b);
  }
  writeUint16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v, true);
    this.writeBytes(b);
  }
  writeInt32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v, true);
    this.writeBytes(b);
  }
  writeUint32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v, true);
    this.writeBytes(b);
  }
  writeUint64(v: number) {
    const b = new Uint8Array(8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, v >>> 0, true);
    dv.setUint32(4, Math.floor(v / 4294967296) >>> 0, true);
    this.writeBytes(b);
  }
  writeAscii(s: string) {
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    this.writeBytes(b);
  }
  writeFString(s: string) {
    const enc = new TextEncoder().encode(s);
    this.writeInt32(enc.length + 1);
    this.writeBytes(enc);
    this.writeUint8(0);
  }
  writeGuid(words: [number, number, number, number]) {
    for (const w of words) this.writeUint32(w);
  }
  toBytes(): Uint8Array {
    const out = new Uint8Array(this.len);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }
}

function buildSyntheticLevelGvas(): Uint8Array {
  // Build Character SaveParameter inner GVAS bytes (BOSS_Anubis, Rank 5 -> 4★, Applied Mining Book)
  const charInner = new BinWriter();
  // SaveParameter StructProperty
  const spBody = new BinWriter();
  // CharacterID = BOSS_Anubis
  const cidBytes = new BinWriter();
  cidBytes.writeFString('BOSS_Anubis');
  const cidBuf = cidBytes.toBytes();
  spBody.writeFString('CharacterID');
  spBody.writeFString('NameProperty');
  spBody.writeUint64(cidBuf.length);
  spBody.writeUint8(0);
  spBody.writeBytes(cidBuf);

  // Gender = EPalGenderType::Female
  spBody.writeFString('Gender');
  spBody.writeFString('EnumProperty');
  const genderStr = new BinWriter();
  genderStr.writeFString('EPalGenderType::Female');
  const genderBuf = genderStr.toBytes();
  spBody.writeUint64(genderBuf.length);
  spBody.writeFString('EPalGenderType');
  spBody.writeUint8(0);
  spBody.writeBytes(genderBuf);

  // Level = 54
  spBody.writeFString('Level');
  spBody.writeFString('IntProperty');
  spBody.writeUint64(4);
  spBody.writeUint8(0);
  spBody.writeInt32(54);

  // Rank = 5 (4★ condense)
  spBody.writeFString('Rank');
  spBody.writeFString('IntProperty');
  spBody.writeUint64(4);
  spBody.writeUint8(0);
  spBody.writeInt32(5);

  // Rank_CraftSpeed = 10 (Pal Souls +30%)
  spBody.writeFString('Rank_CraftSpeed');
  spBody.writeFString('IntProperty');
  spBody.writeUint64(4);
  spBody.writeUint8(0);
  spBody.writeInt32(10);

  // PassiveSkillList = ['CraftSpeed_up3', 'CraftSpeed_up2']
  const passivesArr = new BinWriter();
  passivesArr.writeUint32(2);
  passivesArr.writeFString('CraftSpeed_up3');
  passivesArr.writeFString('CraftSpeed_up2');
  const passivesBuf = passivesArr.toBytes();
  spBody.writeFString('PassiveSkillList');
  spBody.writeFString('ArrayProperty');
  spBody.writeUint64(passivesBuf.length);
  spBody.writeFString('NameProperty');
  spBody.writeUint8(0);
  spBody.writeBytes(passivesBuf);

  // OwnerPlayerUId = 00000000-0000-0000-0000-000000000001
  spBody.writeFString('OwnerPlayerUId');
  spBody.writeFString('StructProperty');
  spBody.writeUint64(16);
  spBody.writeFString('Guid');
  spBody.writeGuid([0, 0, 0, 0]);
  spBody.writeUint8(0);
  spBody.writeGuid([0, 0, 0, 1]);

  spBody.writeFString('None');
  const spBodyBytes = spBody.toBytes();

  charInner.writeFString('SaveParameter');
  charInner.writeFString('StructProperty');
  charInner.writeUint64(spBodyBytes.length);
  charInner.writeFString('PalIndividualCharacterSaveParameter');
  charInner.writeGuid([0, 0, 0, 0]);
  charInner.writeUint8(0);
  charInner.writeBytes(spBodyBytes);
  charInner.writeFString('None');
  const charRawBytes = charInner.toBytes();

  // Build worldSaveData struct with a huge dummy FoliageGridSaveDataMap that MUST be skipped in O(1)
  const world = new BinWriter();

  // 1. Dummy huge foliage section (512 KB of garbage bytes — proves O(1) skip doesn't try to parse it!)
  const dummyJunk = new Uint8Array(512 * 1024).fill(0xab);
  world.writeFString('FoliageGridSaveDataMap');
  world.writeFString('MapProperty');
  world.writeUint64(dummyJunk.length);
  world.writeFString('StructProperty');
  world.writeFString('StructProperty');
  world.writeUint8(0);
  world.writeBytes(dummyJunk);

  // 2. CharacterSaveParameterMap with 1 entry
  const cmap = new BinWriter();
  cmap.writeUint32(0); // header
  cmap.writeUint32(1); // 1 entry
  // Key struct: PlayerUId + InstanceId + None
  cmap.writeFString('PlayerUId');
  cmap.writeFString('StructProperty');
  cmap.writeUint64(16);
  cmap.writeFString('Guid');
  cmap.writeGuid([0, 0, 0, 0]);
  cmap.writeUint8(0);
  cmap.writeGuid([0, 0, 0, 1]);
  cmap.writeFString('InstanceId');
  cmap.writeFString('StructProperty');
  cmap.writeUint64(16);
  cmap.writeFString('Guid');
  cmap.writeGuid([0, 0, 0, 0]);
  cmap.writeUint8(0);
  cmap.writeGuid([0x11111111, 0x22222222, 0x33333333, 0x44444444]);
  cmap.writeFString('None');

  // Value struct: RawData ByteProperty Array + None
  const rawArr = new BinWriter();
  rawArr.writeUint32(charRawBytes.length);
  rawArr.writeBytes(charRawBytes);
  const rawArrBytes = rawArr.toBytes();
  cmap.writeFString('RawData');
  cmap.writeFString('ArrayProperty');
  cmap.writeUint64(rawArrBytes.length);
  cmap.writeFString('ByteProperty');
  cmap.writeUint8(0);
  cmap.writeBytes(rawArrBytes);
  cmap.writeFString('None');

  const cmapBytes = cmap.toBytes();
  world.writeFString('CharacterSaveParameterMap');
  world.writeFString('MapProperty');
  world.writeUint64(cmapBytes.length);
  world.writeFString('StructProperty');
  world.writeFString('StructProperty');
  world.writeUint8(0);
  world.writeBytes(cmapBytes);
  world.writeFString('None');

  const worldBytes = world.toBytes();

  // Root GVAS file
  const root = new BinWriter();
  root.writeAscii('GVAS');
  root.writeInt32(3); // saveGameVersion
  root.writeInt32(522);
  root.writeInt32(1008);
  root.writeUint16(5);
  root.writeUint16(1);
  root.writeUint16(1);
  root.writeUint32(0);
  root.writeFString('++UE5+Release-5.1');
  root.writeInt32(3);
  root.writeInt32(0); // 0 custom versions
  root.writeFString('/Script/Pal.PalWorldSaveGame');

  root.writeFString('worldSaveData');
  root.writeFString('StructProperty');
  root.writeUint64(worldBytes.length);
  root.writeFString('PalWorldSaveData');
  root.writeGuid([0, 0, 0, 0]);
  root.writeUint8(0);
  root.writeBytes(worldBytes);
  root.writeFString('None');

  return root.toBytes();
}

function wrapPlZ(gvas: Uint8Array, doublePass: boolean): Uint8Array {
  const pass1 = zlibSync(gvas);
  const payload = doublePass ? zlibSync(pass1) : pass1;
  const w = new BinWriter();
  w.writeUint32(gvas.length);
  w.writeUint32(payload.length);
  w.writeAscii('PlZ');
  w.writeUint8(doublePass ? 0x32 : 0x31);
  w.writeBytes(payload);
  return w.toBytes();
}

describe('Palworld Binary .sav Decompressor & Selective Skip-Parser', () => {
  it('decompresses PlZ single (0x31) and double (0x32) saves cleanly', async () => {
    const gvas = buildSyntheticLevelGvas();
    const single = wrapPlZ(gvas, false);
    const dbl = wrapPlZ(gvas, true);

    const res1 = await decompressPalworldSav(single);
    expect(res1.compressionLabel).toContain('PlZ');
    expect(res1.gvasBytes.length).toBe(gvas.length);

    const res2 = await decompressPalworldSav(dbl);
    expect(res2.compressionLabel).toContain('double zlib');
    expect(res2.gvasBytes.length).toBe(gvas.length);
  });

  it('routes PlM (Oodle Kraken) headers to Oodle decoder and copies output safely', async () => {
    const gvas = buildSyntheticLevelGvas();
    const w = new BinWriter();
    w.writeUint32(gvas.length);
    w.writeUint32(16);
    w.writeAscii('PlM');
    w.writeUint8(0x31);
    w.writeBytes(new Uint8Array(16).fill(1));

    let oodleCalled = false;
    const res = await decompressPalworldSav(w.toBytes(), () => {
      oodleCalled = true;
      return gvas;
    });
    expect(oodleCalled).toBe(true);
    expect(res.compressionLabel).toContain('PlM');
    expect(res.gvasBytes.length).toBe(gvas.length);
  });

  it('detects Xbox/Game Pass CNK0 containers with a clear typed error', async () => {
    const cnk = new Uint8Array(32);
    cnk.set([0x43, 0x4e, 0x4b, 0x30], 0); // CNK0
    await expect(decompressPalworldSav(cnk)).rejects.toThrow(SaveDecompressionError);
    try {
      await decompressPalworldSav(cnk);
    } catch (e) {
      expect((e as SaveDecompressionError).code).toBe('XBOX_CNK0_UNSUPPORTED');
    }
  });

  it('skips massive FoliageGridSaveDataMap in O(1) and extracts BOSS_Anubis attributes accurately', async () => {
    const gvas = buildSyntheticLevelGvas();
    const parsed = parseSelectiveLevelGvas(gvas);
    expect((parsed.worldSaveData as Record<string, unknown>).FoliageGridSaveDataMap).toBeUndefined();

    const sav = wrapPlZ(gvas, true);
    const snapshot = await parseSaveFiles([{ name: 'Level.sav', data: sav }]);
    expect(snapshot.pals).toHaveLength(1);
    const pal = snapshot.pals[0]!;
    expect(pal.speciesId).toBe('Anubis');
    expect(pal.isAlpha).toBe(true);
    expect(pal.gender).toBe('Female');
    expect(pal.level).toBe(54);
    expect(pal.condenseRank).toBe(4); // Rank 5 -> 4★
    expect(pal.workSpeedSoulRank).toBe(10);
    expect(pal.passives).toEqual(['CraftSpeed_up3', 'CraftSpeed_up2']);
  });

  it('decodes signed Int16Property and multi-element UE5 float64 Vector arrays without desync', () => {
    const w = new BinWriter();
    w.writeAscii('GVAS');
    w.writeInt32(3);
    w.writeInt32(522);
    w.writeInt32(1008);
    w.writeUint16(5);
    w.writeUint16(1);
    w.writeUint16(1);
    w.writeUint32(0);
    w.writeFString('++UE5');
    w.writeInt32(3);
    w.writeInt32(0);
    w.writeFString('/Script/Pal.Test');

    // Negative Int16Property (-42)
    const i16Buf = new Uint8Array(2);
    new DataView(i16Buf.buffer).setInt16(0, -42, true);
    w.writeFString('SignedTemp');
    w.writeFString('Int16Property');
    w.writeUint64(2);
    w.writeUint8(0);
    w.writeBytes(i16Buf);

    // ArrayProperty<StructProperty: Vector> with 2 UE5 float64 vectors (48 bytes total)
    const vecBody = new Uint8Array(48);
    const dv = new DataView(vecBody.buffer);
    dv.setFloat64(0, 100.5, true);
    dv.setFloat64(8, -200.25, true);
    dv.setFloat64(16, 300.75, true);
    dv.setFloat64(24, 10.0, true);
    dv.setFloat64(32, 20.0, true);
    dv.setFloat64(40, 30.0, true);

    const arrInner = new BinWriter();
    arrInner.writeUint32(2); // count = 2
    arrInner.writeFString('Points');
    arrInner.writeFString('StructProperty');
    arrInner.writeUint64(48);
    arrInner.writeFString('Vector');
    arrInner.writeGuid([0, 0, 0, 0]);
    arrInner.writeUint8(0);
    arrInner.writeBytes(vecBody);
    const arrBytes = arrInner.toBytes();

    w.writeFString('Points');
    w.writeFString('ArrayProperty');
    w.writeUint64(arrBytes.length);
    w.writeFString('StructProperty');
    w.writeUint8(0);
    w.writeBytes(arrBytes);

    // Trailing IntProperty proves stream stayed perfectly aligned after Vector array!
    w.writeFString('Sentinel');
    w.writeFString('IntProperty');
    w.writeUint64(4);
    w.writeUint8(0);
    w.writeInt32(777);
    w.writeFString('None');

    const props = parseFullSmallGvas(w.toBytes());
    expect(props.SignedTemp).toBe(-42);
    expect(props.Sentinel).toBe(777);
    expect(props.Points).toEqual([
      { x: 100.5, y: -200.25, z: 300.75 },
      { x: 10, y: 20, z: 30 },
    ]);
  });

  it('unwraps double-nested palworld-save-tools JSON Gender, Applied Books, and updates player palCount', async () => {
    const jsonPayload = {
      properties: {
        worldSaveData: {
          value: {
            CharacterSaveParameterMap: {
              value: [
                {
                  key: {
                    InstanceId: { value: '000000000000000000000000000000A1' },
                    PlayerUId: { value: '000000000000000000000000000000A1' },
                  },
                  value: {
                    RawData: {
                      value: {
                        object: {
                          SaveParameter: {
                            value: {
                              IsPlayer: { value: true },
                              NickName: { value: 'BuilderOne' },
                            },
                          },
                        },
                      },
                    },
                  },
                },
                {
                  key: {
                    InstanceId: { value: 'AABBCCDD000000000000000000000001' },
                    PlayerUId: { value: '00000000000000000000000000000000' },
                  },
                  value: {
                    RawData: {
                      value: {
                        object: {
                          SaveParameter: {
                            value: {
                              CharacterID: { value: 'DrillGame' },
                              Gender: { value: { type: 'EPalGenderType', value: 'EPalGenderType::Female' } },
                              Level: { value: 48 },
                              Rank: { value: 3 },
                              OwnerPlayerUId: { value: '00000000-0000-0000-0000-0000000000A1' },
                              PassiveSkillList: { value: { values: ['CraftSpeed_up3'] } },
                              GotWorkSuitabilityAddRankList: {
                                value: {
                                  values: [
                                    {
                                      WorkSuitability: { value: { value: 'EPalWorkSuitability::Mining' } },
                                      Rank: { value: 2 },
                                    },
                                  ],
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    };

    const bytes = new TextEncoder().encode(JSON.stringify(jsonPayload));
    const snap = await parseSaveFiles([{ name: 'Level.sav.json', data: bytes }]);

    expect(snap.players).toHaveLength(1);
    expect(snap.players[0]!.palCount).toBe(1);
    expect(snap.pals).toHaveLength(1);
    const pal = snap.pals[0]!;
    expect(pal.gender).toBe('Female');
    expect(pal.appliedBooks.mining).toBe(2);
    expect(pal.ownerPlayerName).toBe('BuilderOne');
    expect(pal.ownerPlayerUid).toBe('00000000-0000-0000-0000-0000000000a1');
  });

  it('prevents duplicate instanceId collisions across multiple player *_dps.sav files', async () => {
    const buildDps = (species: string): Uint8Array => {
      const spBody = new BinWriter();
      const cid = new BinWriter();
      cid.writeFString(species);
      const cidBuf = cid.toBytes();
      spBody.writeFString('CharacterID');
      spBody.writeFString('NameProperty');
      spBody.writeUint64(cidBuf.length);
      spBody.writeUint8(0);
      spBody.writeBytes(cidBuf);
      spBody.writeFString('None');
      const spBytes = spBody.toBytes();

      const charRaw = new BinWriter();
      charRaw.writeFString('SaveParameter');
      charRaw.writeFString('StructProperty');
      charRaw.writeUint64(spBytes.length);
      charRaw.writeFString('PalIndividualCharacterSaveParameter');
      charRaw.writeGuid([0, 0, 0, 0]);
      charRaw.writeUint8(0);
      charRaw.writeBytes(spBytes);
      charRaw.writeFString('None');
      const rawBytes = charRaw.toBytes();

      const slotStruct = new BinWriter();
      const rawArr = new BinWriter();
      rawArr.writeUint32(rawBytes.length);
      rawArr.writeBytes(rawBytes);
      const rawArrBytes = rawArr.toBytes();
      slotStruct.writeFString('RawData');
      slotStruct.writeFString('ArrayProperty');
      slotStruct.writeUint64(rawArrBytes.length);
      slotStruct.writeFString('ByteProperty');
      slotStruct.writeUint8(0);
      slotStruct.writeBytes(rawArrBytes);
      slotStruct.writeFString('None');
      const slotBytes = slotStruct.toBytes();

      const arr = new BinWriter();
      arr.writeUint32(1);
      arr.writeFString('Slots');
      arr.writeFString('StructProperty');
      arr.writeUint64(slotBytes.length);
      arr.writeFString('PalDimensionSlot');
      arr.writeGuid([0, 0, 0, 0]);
      arr.writeUint8(0);
      arr.writeBytes(slotBytes);
      const arrBytes = arr.toBytes();

      const root = new BinWriter();
      root.writeAscii('GVAS');
      root.writeInt32(3);
      root.writeInt32(522);
      root.writeInt32(1008);
      root.writeUint16(5);
      root.writeUint16(1);
      root.writeUint16(1);
      root.writeUint32(0);
      root.writeFString('++UE5');
      root.writeInt32(3);
      root.writeInt32(0);
      root.writeFString('/Script/Pal.PalDimensionStorageSaveGame');
      root.writeFString('Slots');
      root.writeFString('ArrayProperty');
      root.writeUint64(arrBytes.length);
      root.writeFString('StructProperty');
      root.writeUint8(0);
      root.writeBytes(arrBytes);
      root.writeFString('None');
      return wrapPlZ(root.toBytes(), false);
    };

    const levelSav = wrapPlZ(buildSyntheticLevelGvas(), false);
    const dpsA = buildDps('Anubis');
    const dpsB = buildDps('BlackMetalDragon');

    const snap = await parseSaveFiles([
      { name: 'Level.sav', data: levelSav },
      { name: 'Players/00000000000000000000000000000001_dps.sav', data: dpsA },
      { name: 'Players/00000000000000000000000000000002_dps.sav', data: dpsB },
    ]);

    const dpsPals = snap.pals.filter((p) => p.location.type === 'dps');
    expect(dpsPals).toHaveLength(2);
    expect(dpsPals[0]!.instanceId).not.toBe(dpsPals[1]!.instanceId);
    expect(dpsPals[0]!.ownerPlayerUid).toBe('00000000-0000-0000-0000-000000000001');
    expect(dpsPals[1]!.ownerPlayerUid).toBe('00000000-0000-0000-0000-000000000002');
  });

  it('streams MapObjectSaveData (StructProperty.values) to detect BreedFarms while skipping heavy wall/model blobs', () => {
    const buildMapObjEntry = (mapObjId: string, heavyBytes: number): Uint8Array => {
      const e = new BinWriter();
      const idVal = new BinWriter();
      idVal.writeFString(mapObjId);
      const idBuf = idVal.toBytes();
      e.writeFString('MapObjectId');
      e.writeFString('NameProperty');
      e.writeUint64(idBuf.length);
      e.writeUint8(0);
      e.writeBytes(idBuf);

      // Heavy ConcreteModel StructProperty filled with arbitrary garbage -> MUST be skipped in O(1)!
      const heavyJunk = new Uint8Array(heavyBytes).fill(0xcd);
      e.writeFString('ConcreteModel');
      e.writeFString('StructProperty');
      e.writeUint64(heavyJunk.length);
      e.writeFString('PalMapObjectConcreteModelSaveData');
      e.writeGuid([0, 0, 0, 0]);
      e.writeUint8(0);
      e.writeBytes(heavyJunk);

      e.writeFString('None');
      return e.toBytes();
    };

    const wall = buildMapObjEntry('WoodWall', 4096);
    const farm1 = buildMapObjEntry('BreedFarm', 2048);
    const farm2 = buildMapObjEntry('PalBreedFarm_Large', 2048);

    const elems = new BinWriter();
    elems.writeBytes(wall);
    elems.writeBytes(farm1);
    elems.writeBytes(farm2);
    const elemsBytes = elems.toBytes();

    const arrInner = new BinWriter();
    arrInner.writeUint32(3);
    arrInner.writeFString('values');
    arrInner.writeFString('StructProperty');
    arrInner.writeUint64(elemsBytes.length);
    arrInner.writeFString('PalMapObjectSaveData');
    arrInner.writeGuid([0, 0, 0, 0]);
    arrInner.writeUint8(0);
    arrInner.writeBytes(elemsBytes);
    const arrBytes = arrInner.toBytes();

    const mapObjStruct = new BinWriter();
    mapObjStruct.writeFString('values');
    mapObjStruct.writeFString('ArrayProperty');
    mapObjStruct.writeUint64(arrBytes.length);
    mapObjStruct.writeFString('StructProperty');
    mapObjStruct.writeUint8(0);
    mapObjStruct.writeBytes(arrBytes);
    mapObjStruct.writeFString('None');
    const mapObjStructBytes = mapObjStruct.toBytes();

    const world = new BinWriter();
    world.writeFString('MapObjectSaveData');
    world.writeFString('StructProperty');
    world.writeUint64(mapObjStructBytes.length);
    world.writeFString('PalMapObjectSaveDataArray');
    world.writeGuid([0, 0, 0, 0]);
    world.writeUint8(0);
    world.writeBytes(mapObjStructBytes);
    world.writeFString('None');
    const worldBytes = world.toBytes();

    const root = new BinWriter();
    root.writeAscii('GVAS');
    root.writeInt32(3);
    root.writeInt32(522);
    root.writeInt32(1008);
    root.writeUint16(5);
    root.writeUint16(1);
    root.writeUint16(1);
    root.writeUint32(0);
    root.writeFString('++UE5');
    root.writeInt32(3);
    root.writeInt32(0);
    root.writeFString('/Script/Pal.PalWorldSaveGame');
    root.writeFString('worldSaveData');
    root.writeFString('StructProperty');
    root.writeUint64(worldBytes.length);
    root.writeFString('PalWorldSaveData');
    root.writeGuid([0, 0, 0, 0]);
    root.writeUint8(0);
    root.writeBytes(worldBytes);
    root.writeFString('None');

    const parsed = parseSelectiveLevelGvas(root.toBytes());
    const ws = parsed.worldSaveData as Record<string, unknown>;
    expect(ws.MapObjectSaveData).toBeUndefined(); // Never materialized in full!
    const detected = ws.DetectedBreedFarms as Array<{ mapObjectId: string }>;
    expect(detected).toHaveLength(2);
    expect(detected.map((d) => d.mapObjectId)).toEqual(['BreedFarm', 'PalBreedFarm_Large']);
  });

  it('decodes Palworld v1.0.5 Guild RawData (leading_bytes, base_camp_level, extra v1.0 rank bytes) AND legacy v0.2-v0.4 layout', () => {
    // 1. Real Palworld v1.0.5 Guild layout (mirrors exact bytes observed in live v1.0.5 Level.sav)
    const modern = new BinWriter();
    modern.writeGuid([0xf18288a5, 0x4024357c, 0x4e717292, 0x7196a65e]); // group_id
    modern.writeFString('00000000000000000000000000000001'); // group_name
    modern.writeUint32(1); // 1 character handle
    modern.writeGuid([0, 0, 0, 1]);
    modern.writeGuid([0x11111111, 0x22222222, 0x33333333, 0x44444444]);
    modern.writeUint8(0); // org_type
    modern.writeUint32(0); // leading_bytes (4B added in v0.5+/v1.0)
    modern.writeUint32(2); // 2 base_ids
    modern.writeGuid([0x49c5d670, 0x4b9ab65a, 0xf52d1d94, 0x4144eec2]);
    modern.writeGuid([0xa341bda2, 0x4809462f, 0x788fe5b0, 0xeceb9a6e]);
    modern.writeUint32(0); // unknown_bytes (4B)
    modern.writeInt32(10); // base_camp_level = 10
    modern.writeUint32(2); // 2 base camp points
    modern.writeGuid([1, 2, 3, 4]);
    modern.writeGuid([5, 6, 7, 8]);
    modern.writeFString('Unnamed Guild');
    modern.writeGuid([0, 0, 0, 0]); // last_modifier_uid
    // v1.0 extra header bytes before admin_player_uid (11 bytes)
    modern.writeBytes(new Uint8Array([0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 3]));
    modern.writeGuid([0, 0, 0, 1]); // admin_player_uid
    modern.writeUint32(1); // playerCount = 1
    modern.writeGuid([0, 0, 0, 1]); // player[0].uid
    modern.writeUint64(452930000000); // last_online_real_time
    modern.writeFString('v0lky1');
    // Trailing v1.0 guild rank permissions table
    modern.writeBytes(new Uint8Array([1, 3, 0, 0, 0, 2, 2, 0, 0, 0, 4, 7, 0, 0, 0, 0]));

    const decModern = decodeGuildRawData('f18288a5-4024-357c-4e71-72927196a65e', modern.toBytes());
    expect(decModern).not.toBeNull();
    expect(decModern!.guildName).toBe('Unnamed Guild');
    expect(decModern!.baseCampLevel).toBe(10);
    expect(decModern!.baseIds).toHaveLength(2);
    expect(decModern!.players).toEqual([
      { playerUid: '00000000-0000-0000-0000-000000000001', playerName: 'v0lky1' },
    ]);

    // 2. Legacy v0.2–v0.4 Guild layout (no leading_bytes, exact EOF after players)
    const legacy = new BinWriter();
    legacy.writeGuid([0xaaaaaaaa, 0xbbbbbbbb, 0xcccccccc, 0xdddddddd]);
    legacy.writeFString('OldGuildRaw');
    legacy.writeUint32(0); // 0 handles
    legacy.writeUint8(0); // org_type
    legacy.writeUint32(1); // 1 base_id
    legacy.writeGuid([0x12345678, 0x12345678, 0x12345678, 0x12345678]);
    legacy.writeInt32(15); // base_camp_level = 15
    legacy.writeUint32(1); // 1 point
    legacy.writeGuid([9, 9, 9, 9]);
    legacy.writeFString('IronPals');
    legacy.writeGuid([0, 0, 0, 0]); // modifier
    legacy.writeGuid([0, 0, 0, 2]); // admin
    legacy.writeUint32(1);
    legacy.writeGuid([0, 0, 0, 2]);
    legacy.writeUint64(123456);
    legacy.writeFString('LegacyPlayer');

    const decLegacy = decodeGuildRawData('aaaaaaaa-bbbb-bbbb-cccc-ccccdddddddd', legacy.toBytes());
    expect(decLegacy).not.toBeNull();
    expect(decLegacy!.guildName).toBe('IronPals');
    expect(decLegacy!.baseCampLevel).toBe(15);
    expect(decLegacy!.baseIds).toHaveLength(1);
    expect(decLegacy!.players).toEqual([
      { playerUid: '00000000-0000-0000-0000-000000000002', playerName: 'LegacyPlayer' },
    ]);
  });

  it('sanitizes Japanese default Palworld base names while preserving custom names and deduplicating', () => {
    expect(sanitizeBaseCampName('新規生成拠点テンプレート名1(仮)', 0)).toBe('Base 1');
    expect(sanitizeBaseCampName('新規生成拠点テンプレート名1(仮)', 1)).toBe('Base 2');
    expect(sanitizeBaseCampName('', 2)).toBe('Base 3');
    expect(sanitizeBaseCampName('Base a341bd', 0)).toBe('Base 1');
    expect(sanitizeBaseCampName('Oil & Quartz Hub', 0)).toBe('Oil & Quartz Hub');
    // Deduplication: if user already has a custom base called "Base 2", placeholder at index 1 becomes "Base 3"
    expect(sanitizeBaseCampName('新規生成拠点テンプレート名1(仮)', 1, new Set(['base 2']))).toBe('Base 3');
    expect(isPlaceholderBaseName('何か(仮)')).toBe(true);
    expect(isPlaceholderBaseName('My Custom Hub')).toBe(false);
  });

  it('auto-heals stale persisted Japanese placeholder bases and cached IndexedDB snapshots across upgrades', () => {
    const staleSnapshot: SaveSnapshot = {
      version: 1,
      sourceType: 'level_sav',
      fileName: 'Level.sav',
      importedAt: new Date().toISOString(),
      isDedicatedServer: false,
      players: [{ playerUid: 'p1', playerName: 'v0lky1', palCount: 1 }],
      guilds: [],
      bases: [
        {
          baseId: 'b-1',
          name: '新規生成拠点テンプレート名1(仮)',
          workerInstanceIds: ['w1'],
          detectedBreedingPens: 0,
          baseCampLevel: 10,
          coordinates: { x: -142093, y: 245621, z: 14190 },
        },
        {
          baseId: 'b-2',
          name: '新規生成拠点テンプレート名1(仮)',
          workerInstanceIds: [],
          detectedBreedingPens: 0,
          baseCampLevel: 10,
          coordinates: { x: -157081, y: 13794, z: -1896 },
        },
      ],
      pals: [
        {
          instanceId: 'w1',
          speciesId: 'Baphomet',
          gender: 'Male',
          level: 14,
          isAlpha: false,
          isLucky: false,
          condenseRank: 0,
          workSpeedSoulRank: 0,
          passives: [],
          appliedBooks: {},
          location: {
            type: 'base',
            baseId: 'b-1',
            baseName: '新規生成拠点テンプレート名1(仮)',
            slot: 7,
            label: '新規生成拠点テンプレート名1(仮) · S.7',
          },
        },
      ],
      warnings: [],
    };

    const healedSnap = sanitizeSaveSnapshot(staleSnapshot);
    expect(healedSnap.bases.map((b) => b.name)).toEqual(['Base 1', 'Base 2']);
    expect(healedSnap.pals[0]!.location.baseName).toBe('Base 1');
    expect(healedSnap.pals[0]!.location.label).toBe('Base 1 · S.07');

    // Simulate legacy v1 localStorage BaseConfigs still holding Japanese placeholder names + 15 slots
    const legacyBases = [
      { ...createBaseFromTemplate('main_production', 1, 'base-b-1', 'b-1'), name: '新規生成拠点テンプレート名1(仮)', maxSlots: 15 },
      { ...createBaseFromTemplate('mining', 2, 'base-b-2', 'b-2'), name: '新規生成拠点テンプレート名1(仮)', maxSlots: 15 },
    ];
    const healedBases = sanitizePersistedBases(legacyBases, healedSnap);
    expect(healedBases.map((b) => b.name)).toEqual(['Base 1', 'Base 2']);
    expect(healedBases[0]!.maxSlots).toBe(10);
    expect(healedBases[1]!.maxSlots).toBe(10);
    expect(healedBases[0]!.roles.some((r) => r.role === 'aura_support')).toBe(false);
    expect(healedBases[0]!.mapCoords).toBeDefined();
  });

  it('guides the user clearly when uploading ONLY a standalone <32-hex>.sav player file without Level.sav', async () => {
    const dummy = wrapPlZ(buildSyntheticLevelGvas(), false);
    await expect(
      parseSaveFiles([{ name: '00000000000000000000000000000001.sav', data: dummy }]),
    ).rejects.toThrow(/zonder Level\.sav/i);
  });

  it('decodes DynamicEgg RawData strictly spoiler-free (bred species only, never wild species or passives/IVs)', () => {
    const buildEggRaw = (staticId: string, charId: string, includeSaveParam: boolean): Uint8Array => {
      const w = new BinWriter();
      w.writeGuid([1, 2, 3, 4]); // created_world_id
      w.writeGuid([0xaaaaaaaa, 0xbbbbbbbb, 0xcccccccc, 0xdddddddd]); // local_id
      w.writeFString(staticId);
      w.writeUint32(0); // leading_bytes
      w.writeFString(charId);

      if (includeSaveParam) {
        const spInner = new BinWriter();
        const cidBuf = new BinWriter();
        cidBuf.writeFString(charId);
        const cidBytes = cidBuf.toBytes();
        spInner.writeFString('CharacterID');
        spInner.writeFString('NameProperty');
        spInner.writeUint64(cidBytes.length);
        spInner.writeUint8(0);
        spInner.writeBytes(cidBytes);
        spInner.writeFString('None');
        const spBytes = spInner.toBytes();

        w.writeFString('SaveParameter');
        w.writeFString('StructProperty');
        w.writeUint64(spBytes.length);
        w.writeFString('PalIndividualCharacterSaveParameter');
        w.writeGuid([0, 0, 0, 0]);
        w.writeUint8(0);
        w.writeBytes(spBytes);
      }
      w.writeFString('None');
      w.writeBytes(new Uint8Array(28)); // trailing
      return w.toBytes();
    };

    const bred = decodeDynamicEggRawData(buildEggRaw('PalEgg_Earth_02', 'BOSS_Anubis', true));
    expect(bred).not.toBeNull();
    expect(bred!.isWild).toBe(false);
    expect(bred!.speciesId).toBe('Anubis');
    // Spoiler-free contract: no passives/ivs/gender/isAlpha keys exist on decoded egg
    expect(Object.keys(bred!).sort()).toEqual(['isWild', 'localId', 'speciesId', 'staticId']);

    const wild = decodeDynamicEggRawData(buildEggRaw('PalEgg_Fire_03', 'JormuntideIgnis', false));
    expect(wild).not.toBeNull();
    expect(wild!.isWild).toBe(true);
    expect(wild!.speciesId).toBeUndefined();

    // Non-egg dynamic items are ignored
    const weapon = decodeDynamicEggRawData(buildEggRaw('AssaultRifle', '', false));
    expect(weapon).toBeNull();
  });

  it('decodes ItemContainer slot RawData for dynamic eggs and Ranch stock items', () => {
    const w = new BinWriter();
    w.writeInt32(3); // slot_index
    w.writeInt32(250); // count
    w.writeFString('Milk');
    w.writeGuid([0, 0, 0, 0]);
    w.writeGuid([0, 0, 0, 0]);
    const stock = decodeItemSlotRawData(w.toBytes());
    expect(stock).toEqual({
      slotIndex: 3,
      count: 250,
      staticId: 'Milk',
      dynamicLocalId: undefined,
    });

    const e = new BinWriter();
    e.writeInt32(0);
    e.writeInt32(1);
    e.writeFString('PalEgg_Dark_02');
    e.writeGuid([1, 1, 1, 1]);
    e.writeGuid([0x12345678, 0x9abcdef0, 0x11112222, 0x33334444]);
    const eggSlot = decodeItemSlotRawData(e.toBytes());
    expect(eggSlot?.staticId).toBe('PalEgg_Dark_02');
    expect(eggSlot?.dynamicLocalId).toBe('12345678-9abc-def0-1111-222233334444');
  });

  it('extracts IVs (Talent_HP/Shot/Defense) and Monitoring Stand disabledWorks from CharacterSaveParameter', () => {
    const sp = new BinWriter();
    const writeNameProp = (name: string, val: string) => {
      const b = new BinWriter();
      b.writeFString(val);
      const bytes = b.toBytes();
      sp.writeFString(name);
      sp.writeFString('NameProperty');
      sp.writeUint64(bytes.length);
      sp.writeUint8(0);
      sp.writeBytes(bytes);
    };
    const writeIntProp = (name: string, val: number) => {
      sp.writeFString(name);
      sp.writeFString('IntProperty');
      sp.writeUint64(4);
      sp.writeUint8(0);
      sp.writeInt32(val);
    };

    writeNameProp('CharacterID', 'CowPal');
    writeIntProp('Level', 35);
    writeIntProp('Talent_HP', 92);
    writeIntProp('Talent_Shot', 88);
    writeIntProp('Talent_Defense', 76);

    // WorkSuitabilityOptionInfo -> OffWorkSuitabilityList = [EPalWorkSuitability::MonsterFarm, EPalWorkSuitability::Transport]
    const offArr = new BinWriter();
    offArr.writeUint32(2);
    offArr.writeFString('EPalWorkSuitability::MonsterFarm');
    offArr.writeFString('EPalWorkSuitability::Transport');
    const offArrBytes = offArr.toBytes();

    const optStruct = new BinWriter();
    optStruct.writeFString('OffWorkSuitabilityList');
    optStruct.writeFString('ArrayProperty');
    optStruct.writeUint64(offArrBytes.length);
    optStruct.writeFString('EnumProperty');
    optStruct.writeUint8(0);
    optStruct.writeBytes(offArrBytes);
    optStruct.writeFString('None');
    const optStructBytes = optStruct.toBytes();

    sp.writeFString('WorkSuitabilityOptionInfo');
    sp.writeFString('StructProperty');
    sp.writeUint64(optStructBytes.length);
    sp.writeFString('PalWorkSuitabilityOptionInfo');
    sp.writeGuid([0, 0, 0, 0]);
    sp.writeUint8(0);
    sp.writeBytes(optStructBytes);
    sp.writeFString('None');
    const spBytes = sp.toBytes();

    const raw = new BinWriter();
    raw.writeFString('SaveParameter');
    raw.writeFString('StructProperty');
    raw.writeUint64(spBytes.length);
    raw.writeFString('PalIndividualCharacterSaveParameter');
    raw.writeGuid([0, 0, 0, 0]);
    raw.writeUint8(0);
    raw.writeBytes(spBytes);
    raw.writeFString('None');

    const decoded = decodeCharacterRawData('11111111-1111-1111-1111-111111111111', '', raw.toBytes());
    expect(decoded).not.toBeNull();
    expect(decoded!.ivs).toEqual({ hp: 92, attack: 88, defense: 76 });
    expect(decoded!.disabledWorks).toEqual(['farming', 'transporting']);
  });

  it('parses real Palworld Dimensional Pal Storage (*_dps.sav) SaveParameterArray with inline SaveParameter structs & skips empty slots', async () => {
    const buildSaveParamEntry = (species: string | null, talentHp?: number): Uint8Array => {
      const spBody = new BinWriter();
      if (species) {
        const cid = new BinWriter();
        cid.writeFString(species);
        const cidBuf = cid.toBytes();
        spBody.writeFString('CharacterID');
        spBody.writeFString('NameProperty');
        spBody.writeUint64(cidBuf.length);
        spBody.writeUint8(0);
        spBody.writeBytes(cidBuf);

        if (talentHp !== undefined) {
          const hp = new BinWriter();
          hp.writeInt32(talentHp);
          const hpBuf = hp.toBytes();
          spBody.writeFString('Talent_HP');
          spBody.writeFString('IntProperty');
          spBody.writeUint64(hpBuf.length);
          spBody.writeUint8(0);
          spBody.writeBytes(hpBuf);
        }
      }
      spBody.writeFString('None');
      const spBytes = spBody.toBytes();

      const slotStruct = new BinWriter();
      slotStruct.writeFString('SaveParameter');
      slotStruct.writeFString('StructProperty');
      slotStruct.writeUint64(spBytes.length);
      slotStruct.writeFString('PalIndividualCharacterSaveParameter');
      slotStruct.writeGuid([0, 0, 0, 0]);
      slotStruct.writeUint8(0);
      slotStruct.writeBytes(spBytes);
      slotStruct.writeFString('None');
      return slotStruct.toBytes();
    };

    const emptySlot = buildSaveParamEntry(null);
    const filledSlot = buildSaveParamEntry('BlueDragon', 94); // Azurobe in slot index 1 (P.1 · S.02)
    const body = new BinWriter();
    body.writeBytes(emptySlot);
    body.writeBytes(filledSlot);
    const bodyBytes = body.toBytes();

    const arr = new BinWriter();
    arr.writeUint32(2);
    arr.writeFString('SaveParameterArray');
    arr.writeFString('StructProperty');
    arr.writeUint64(bodyBytes.length);
    arr.writeFString('PalDimensionPalStorageSaveParameter');
    arr.writeGuid([0, 0, 0, 0]);
    arr.writeUint8(0);
    arr.writeBytes(bodyBytes);
    const arrBytes = arr.toBytes();

    const root = new BinWriter();
    root.writeAscii('GVAS');
    root.writeInt32(3);
    root.writeInt32(522);
    root.writeInt32(1008);
    root.writeUint16(5);
    root.writeUint16(1);
    root.writeUint16(1);
    root.writeUint32(0);
    root.writeFString('++UE5');
    root.writeInt32(3);
    root.writeInt32(0);
    root.writeFString('/Script/Pal.PalDimensionStorageSaveGame');
    root.writeFString('SaveParameterArray');
    root.writeFString('ArrayProperty');
    root.writeUint64(arrBytes.length);
    root.writeFString('StructProperty');
    root.writeUint8(0);
    root.writeBytes(arrBytes);
    root.writeFString('None');

    const dpsSav = wrapPlZ(root.toBytes(), false);
    const levelSav = wrapPlZ(buildSyntheticLevelGvas(), false);

    const snap = await parseSaveFiles([
      { name: 'World/Level.sav', data: levelSav },
      { name: 'World/Players/00000000000000000000000000000002_dps.sav', data: dpsSav },
    ]);

    const dpsPals = snap.pals.filter((p) => p.location.type === 'dps');
    expect(dpsPals).toHaveLength(1);
    expect(dpsPals[0]!.speciesId).toBe('BlueDragon');
    expect(dpsPals[0]!.location.label).toBe('DPS P.1 · S.02');
    expect(dpsPals[0]!.ivs?.hp).toBe(94);
    expect(dpsPals[0]!.ownerPlayerUid).toBe('00000000-0000-0000-0000-000000000002');
  });

  it('extracts player UID from basename (not 32-hex World dir) so multi-player *_dps.sav files never collide or lose guild ownership', async () => {
    // Build a synthetic Level.sav with a 2-player Guild ("Blue Guild": Remco + Mel)
    const guildRaw = new BinWriter();
    guildRaw.writeGuid([0xaaaaaaaa, 0xbbbbbbbb, 0xcccccccc, 0xdddddddd]); // group_id
    guildRaw.writeFString('BlueGuildRaw');
    guildRaw.writeUint32(0); // 0 character handles
    guildRaw.writeUint8(0); // org_type
    guildRaw.writeUint32(0); // 0 base_ids
    guildRaw.writeInt32(12); // base_camp_level
    guildRaw.writeUint32(0); // 0 points
    guildRaw.writeFString('Blue Guild');
    guildRaw.writeGuid([0, 0, 0, 0]); // modifier
    guildRaw.writeGuid([0, 0, 0, 1]); // admin_player_uid (Remco)
    guildRaw.writeUint32(2); // 2 players
    guildRaw.writeGuid([0, 0, 0, 1]); // Remco
    guildRaw.writeUint64(100000);
    guildRaw.writeFString('Remco');
    guildRaw.writeGuid([0, 0, 0, 2]); // Mel
    guildRaw.writeUint64(100001);
    guildRaw.writeFString('Mel');
    const guildRawBytes = guildRaw.toBytes();

    const gmap = new BinWriter();
    gmap.writeUint32(0);
    gmap.writeUint32(1); // 1 guild entry
    gmap.writeGuid([0xaaaaaaaa, 0xbbbbbbbb, 0xcccccccc, 0xdddddddd]); // key GUID

    const gTypeStr = new BinWriter();
    gTypeStr.writeFString('EPalGroupType::Guild');
    const gTypeBuf = gTypeStr.toBytes();
    gmap.writeFString('GroupType');
    gmap.writeFString('EnumProperty');
    gmap.writeUint64(gTypeBuf.length);
    gmap.writeFString('EPalGroupType');
    gmap.writeUint8(0);
    gmap.writeBytes(gTypeBuf);

    const gRawArr = new BinWriter();
    gRawArr.writeUint32(guildRawBytes.length);
    gRawArr.writeBytes(guildRawBytes);
    const gRawArrBytes = gRawArr.toBytes();
    gmap.writeFString('RawData');
    gmap.writeFString('ArrayProperty');
    gmap.writeUint64(gRawArrBytes.length);
    gmap.writeFString('ByteProperty');
    gmap.writeUint8(0);
    gmap.writeBytes(gRawArrBytes);
    gmap.writeFString('None');
    const gmapBytes = gmap.toBytes();

    const world = new BinWriter();
    world.writeFString('GroupSaveDataMap');
    world.writeFString('MapProperty');
    world.writeUint64(gmapBytes.length);
    world.writeFString('StructProperty');
    world.writeFString('StructProperty');
    world.writeUint8(0);
    world.writeBytes(gmapBytes);
    world.writeFString('None');
    const worldBytes = world.toBytes();

    const levelRoot = new BinWriter();
    levelRoot.writeAscii('GVAS');
    levelRoot.writeInt32(3);
    levelRoot.writeInt32(522);
    levelRoot.writeInt32(1008);
    levelRoot.writeUint16(5);
    levelRoot.writeUint16(1);
    levelRoot.writeUint16(1);
    levelRoot.writeUint32(0);
    levelRoot.writeFString('++UE5');
    levelRoot.writeInt32(3);
    levelRoot.writeInt32(0);
    levelRoot.writeFString('/Script/Pal.PalWorldSaveGame');
    levelRoot.writeFString('worldSaveData');
    levelRoot.writeFString('StructProperty');
    levelRoot.writeUint64(worldBytes.length);
    levelRoot.writeFString('PalWorldSaveData');
    levelRoot.writeGuid([0, 0, 0, 0]);
    levelRoot.writeUint8(0);
    levelRoot.writeBytes(worldBytes);
    levelRoot.writeFString('None');

    const buildRealDps = (species: string, filteredNick?: string): Uint8Array => {
      const spBody = new BinWriter();
      const cid = new BinWriter();
      cid.writeFString(species);
      const cidBuf = cid.toBytes();
      spBody.writeFString('CharacterID');
      spBody.writeFString('NameProperty');
      spBody.writeUint64(cidBuf.length);
      spBody.writeUint8(0);
      spBody.writeBytes(cidBuf);

      if (filteredNick) {
        const emptyNick = new BinWriter();
        emptyNick.writeFString('');
        const emptyBuf = emptyNick.toBytes();
        spBody.writeFString('NickName');
        spBody.writeFString('StrProperty');
        spBody.writeUint64(emptyBuf.length);
        spBody.writeUint8(0);
        spBody.writeBytes(emptyBuf);

        const fn = new BinWriter();
        fn.writeFString(filteredNick);
        const fnBuf = fn.toBytes();
        spBody.writeFString('FilteredNickName');
        spBody.writeFString('StrProperty');
        spBody.writeUint64(fnBuf.length);
        spBody.writeUint8(0);
        spBody.writeBytes(fnBuf);
      }

      spBody.writeFString('None');
      const spBytes = spBody.toBytes();

      const slotStruct = new BinWriter();
      slotStruct.writeFString('SaveParameter');
      slotStruct.writeFString('StructProperty');
      slotStruct.writeUint64(spBytes.length);
      slotStruct.writeFString('PalIndividualCharacterSaveParameter');
      slotStruct.writeGuid([0, 0, 0, 0]);
      slotStruct.writeUint8(0);
      slotStruct.writeBytes(spBytes);
      slotStruct.writeFString('None');
      const slotBytes = slotStruct.toBytes();

      const arr = new BinWriter();
      arr.writeUint32(1);
      arr.writeFString('SaveParameterArray');
      arr.writeFString('StructProperty');
      arr.writeUint64(slotBytes.length);
      arr.writeFString('PalDimensionPalStorageSaveParameter');
      arr.writeGuid([0, 0, 0, 0]);
      arr.writeUint8(0);
      arr.writeBytes(slotBytes);
      const arrBytes = arr.toBytes();

      const root = new BinWriter();
      root.writeAscii('GVAS');
      root.writeInt32(3);
      root.writeInt32(522);
      root.writeInt32(1008);
      root.writeUint16(5);
      root.writeUint16(1);
      root.writeUint16(1);
      root.writeUint32(0);
      root.writeFString('++UE5');
      root.writeInt32(3);
      root.writeInt32(0);
      root.writeFString('/Script/Pal.PalDimensionStorageSaveGame');
      root.writeFString('SaveParameterArray');
      root.writeFString('ArrayProperty');
      root.writeUint64(arrBytes.length);
      root.writeFString('StructProperty');
      root.writeUint8(0);
      root.writeBytes(arrBytes);
      root.writeFString('None');
      return wrapPlZ(root.toBytes(), false);
    };

    const snap = await parseSaveFiles([
      { name: '0C51224E4BA7D7F2D0DC34A3E4A3AF77/Level.sav', data: wrapPlZ(levelRoot.toBytes(), false) },
      {
        name: '0C51224E4BA7D7F2D0DC34A3E4A3AF77/Players/00000000000000000000000000000001_dps.sav',
        data: buildRealDps('Anubis', 'EXP Anubis'),
      },
      {
        name: '0C51224E4BA7D7F2D0DC34A3E4A3AF77/Players/00000000000000000000000000000002_dps.sav',
        data: buildRealDps('HerculesBeetle'),
      },
    ]);

    const dpsPals = snap.pals.filter((p) => p.location.type === 'dps');
    expect(dpsPals).toHaveLength(2);

    const remcoPal = dpsPals.find((p) => p.speciesId === 'Anubis')!;
    const melPal = dpsPals.find((p) => p.speciesId === 'HerculesBeetle')!;

    expect(remcoPal.ownerPlayerUid).toBe('00000000-0000-0000-0000-000000000001');
    expect(remcoPal.ownerPlayerName).toBe('Remco');
    expect(remcoPal.guildId).toBe('aaaaaaaa-bbbb-bbbb-cccc-ccccdddddddd');
    expect(remcoPal.location.label).toBe('DPS (Remco) P.1 · S.01');
    expect(remcoPal.nickname).toBe('EXP Anubis');

    expect(melPal.ownerPlayerUid).toBe('00000000-0000-0000-0000-000000000002');
    expect(melPal.ownerPlayerName).toBe('Mel');
    expect(melPal.guildId).toBe('aaaaaaaa-bbbb-bbbb-cccc-ccccdddddddd');
    expect(melPal.location.label).toBe('DPS (Mel) P.1 · S.01');
    expect(melPal.instanceId).not.toBe(remcoPal.instanceId);
  });
});
