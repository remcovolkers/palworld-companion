import { BinaryReader } from './binaryReader';

export interface GvasProperty {
  name: string;
  type: string;
  value: unknown;
}

export type PropertyDict = Record<string, unknown>;

export interface GvasHeader {
  saveGameVersion: number;
  packageVersionUE4: number;
  packageVersionUE5: number;
  saveGameClassName: string;
}

/**
 * Parses the standard Unreal Engine 4/5 GVAS file header.
 */
export function readGvasHeader(reader: BinaryReader): GvasHeader {
  const magic = reader.readAscii(4);
  if (magic !== 'GVAS') {
    throw new Error(`Invalid GVAS magic: expected 'GVAS', got '${magic}'`);
  }
  const saveGameVersion = reader.readInt32();
  const packageVersionUE4 = reader.readInt32();
  const packageVersionUE5 = saveGameVersion >= 3 ? reader.readInt32() : 0;

  // Engine version: major(u16), minor(u16), patch(u16), changelist(u32), branch(FString)
  reader.skip(2 + 2 + 2 + 4);
  reader.readFString();

  // Custom version format + custom version array (count * (16B GUID + 4B int32))
  reader.readInt32();
  const customCount = reader.readInt32();
  if (customCount < 0 || customCount > 100_000) {
    throw new RangeError(`Corrupt GVAS customVersions count: ${customCount}`);
  }
  reader.skip(customCount * 20);

  const saveGameClassName = reader.readFString();
  return { saveGameVersion, packageVersionUE4, packageVersionUE5, saveGameClassName };
}

/**
 * Reads a GVAS property map (tagged property list terminated by 'None').
 * If `whitelist` is provided, any property whose name is NOT in `whitelist`
 * is skipped in O(1) via its 64-bit byte size without allocating JS objects.
 */
export function readTaggedProperties(
  reader: BinaryReader,
  whitelist?: ReadonlySet<string>,
  onPropertySeen?: (propName: string, skipped: boolean, offset: number) => void,
): PropertyDict {
  const out: PropertyDict = {};

  while (!reader.eof) {
    const name = reader.readFString();
    if (name === 'None' || name === '') {
      break;
    }

    const typeName = reader.readFString();
    const propSize = reader.readUint64AsNumber();
    const shouldParse = !whitelist || whitelist.has(name);

    onPropertySeen?.(name, !shouldParse, reader.offset);

    switch (typeName) {
      case 'BoolProperty': {
        const val = reader.readUint8() !== 0;
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);
        if (shouldParse) out[name] = val;
        break;
      }

      case 'StructProperty': {
        const structType = reader.readFString();
        reader.skip(16); // structId GUID
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);

        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = readStructValue(sub, structType);
        }
        break;
      }

      case 'MapProperty': {
        const keyType = reader.readFString();
        const valueType = reader.readFString();
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);

        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = readMapValue(sub, keyType, valueType);
        }
        break;
      }

      case 'ArrayProperty': {
        const innerType = reader.readFString();
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);

        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = readArrayValue(sub, innerType);
        }
        break;
      }

      case 'SetProperty': {
        const innerType = reader.readFString();
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);

        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = readSetValue(sub, innerType);
        }
        break;
      }

      case 'ByteProperty': {
        const enumType = reader.readFString();
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);
        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = enumType === 'None' ? sub.readUint8() : sub.readFString();
        }
        break;
      }

      case 'EnumProperty': {
        reader.readFString(); // enumType
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);
        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = sub.readFString();
        }
        break;
      }

      default: {
        const hasGuid = reader.readUint8();
        if (hasGuid !== 0) reader.skip(16);
        if (!shouldParse) {
          reader.skip(propSize);
        } else {
          const sub = reader.sliceReader(propSize);
          out[name] = readPrimitiveValue(sub, typeName);
        }
        break;
      }
    }
  }

  return out;
}

function readPrimitiveValue(reader: BinaryReader, typeName: string): unknown {
  switch (typeName) {
    case 'IntProperty':
      return reader.readInt32();
    case 'UInt32Property':
      return reader.readUint32();
    case 'Int8Property':
      return reader.readInt8();
    case 'Int16Property':
      return reader.readInt16();
    case 'UInt16Property':
      return reader.readUint16();
    case 'Int64Property':
      return reader.readInt64AsNumber();
    case 'UInt64Property':
      return reader.readUint64AsNumber();
    case 'FloatProperty':
      return reader.readFloat32();
    case 'DoubleProperty':
      return reader.readFloat64();
    case 'StrProperty':
    case 'NameProperty':
    case 'ObjectProperty':
      return reader.readFString();
    case 'SoftObjectProperty': {
      const path = reader.readFString();
      if (reader.remaining >= 4) reader.readFString();
      return path;
    }
    default:
      return reader.readBytes(reader.remaining);
  }
}

export function readStructValue(
  reader: BinaryReader,
  structType: string,
  expectedElementSize?: number,
): unknown {
  const sizeHint = expectedElementSize ?? reader.remaining;
  switch (structType) {
    case 'Guid':
      return reader.readGuid();
    case 'Vector': {
      if (sizeHint === 24 || (expectedElementSize === undefined && reader.remaining >= 24 && reader.remaining !== 12)) {
        return { x: reader.readFloat64(), y: reader.readFloat64(), z: reader.readFloat64() };
      }
      return { x: reader.readFloat32(), y: reader.readFloat32(), z: reader.readFloat32() };
    }
    case 'Quat': {
      if (sizeHint === 32 || (expectedElementSize === undefined && reader.remaining >= 32 && reader.remaining !== 16)) {
        return {
          x: reader.readFloat64(),
          y: reader.readFloat64(),
          z: reader.readFloat64(),
          w: reader.readFloat64(),
        };
      }
      return {
        x: reader.readFloat32(),
        y: reader.readFloat32(),
        z: reader.readFloat32(),
        w: reader.readFloat32(),
      };
    }
    case 'LinearColor':
      return {
        r: reader.readFloat32(),
        g: reader.readFloat32(),
        b: reader.readFloat32(),
        a: reader.readFloat32(),
      };
    case 'DateTime':
    case 'Timespan':
      return reader.readInt64AsNumber();
    case 'FixedPoint64':
      return readTaggedProperties(reader);
    default:
      return readTaggedProperties(reader);
  }
}

function readArrayValue(reader: BinaryReader, innerType: string): unknown {
  const count = reader.readUint32();
  if (count === 0) {
    return innerType === 'ByteProperty' ? new Uint8Array(0) : [];
  }

  if (innerType === 'ByteProperty') {
    // Copy-free subarray view into RawData
    return reader.readBytes(count);
  }

  if (innerType === 'StructProperty') {
    // UE array of structs has an inline property header before elements
    reader.readFString(); // propName
    reader.readFString(); // 'StructProperty'
    const totalSize = reader.readUint64AsNumber();
    const structType = reader.readFString();
    reader.skip(16); // structGuid
    const hasGuid = reader.readUint8();
    if (hasGuid !== 0) reader.skip(16);

    const sub = reader.sliceReader(totalSize);
    const fixedElementSize =
      structType === 'Vector' || structType === 'Quat' || structType === 'Guid' || structType === 'LinearColor'
        ? Math.floor(totalSize / count)
        : undefined;
    const items: unknown[] = [];
    for (let i = 0; i < count; i++) {
      items.push(readStructValue(sub, structType, fixedElementSize));
    }
    return items;
  }

  const items: unknown[] = [];
  for (let i = 0; i < count; i++) {
    items.push(readMapOrArrayElement(reader, innerType));
  }
  return items;
}

function readSetValue(reader: BinaryReader, innerType: string): unknown[] {
  reader.skip(4); // removed elements count (usually 0)
  const count = reader.readUint32();
  const items: unknown[] = [];
  for (let i = 0; i < count; i++) {
    items.push(readMapOrArrayElement(reader, innerType));
  }
  return items;
}

function readMapValue(reader: BinaryReader, keyType: string, valueType: string): Array<{ key: unknown; value: unknown }> {
  reader.skip(4); // zeroed header int32
  const count = reader.readUint32();
  const entries: Array<{ key: unknown; value: unknown }> = [];

  for (let i = 0; i < count; i++) {
    const key = readMapOrArrayElement(reader, keyType);
    const value = readMapOrArrayElement(reader, valueType);
    entries.push({ key, value });
  }
  return entries;
}

function readMapOrArrayElement(reader: BinaryReader, elemType: string): unknown {
  switch (elemType) {
    case 'StructProperty':
      // In Palworld MapProperty, struct keys/values are either raw Guid (16 bytes for known ID maps)
      // or tagged property structs. We distinguish by peeking FString length validity.
      return readDynamicMapStruct(reader);
    case 'IntProperty':
      return reader.readInt32();
    case 'UInt32Property':
      return reader.readUint32();
    case 'Int64Property':
      return reader.readInt64AsNumber();
    case 'UInt64Property':
      return reader.readUint64AsNumber();
    case 'FloatProperty':
      return reader.readFloat32();
    case 'DoubleProperty':
      return reader.readFloat64();
    case 'BoolProperty':
      return reader.readUint8() !== 0;
    case 'ByteProperty':
      return reader.readUint8();
    case 'StrProperty':
    case 'NameProperty':
    case 'EnumProperty':
    case 'ObjectProperty':
      return reader.readFString();
    default:
      return readTaggedProperties(reader);
  }
}

/**
 * Distinguishes between raw 16-byte FGuid map keys (used by BaseCampSaveData, GroupSaveDataMap)
 * and tagged property structs (used by CharacterSaveParameterMap, CharacterContainerSaveData).
 * Verifies not only a valid ASCII property name FString, but also that either the name is 'None'
 * or the immediately following FString is a valid UE '*Property' type name (zero false positives).
 */
function readDynamicMapStruct(reader: BinaryReader): unknown {
  const start = reader.offset;
  if (reader.remaining >= 8) {
    const candidateLen = reader.readInt32();
    if (candidateLen >= 2 && candidateLen <= 80 && candidateLen <= reader.remaining) {
      const bytes = reader.readBytes(candidateLen);
      const isNullTerminatedPrintable =
        bytes[candidateLen - 1] === 0 &&
        bytes.subarray(0, candidateLen - 1).every((b) => b >= 32 && b <= 126);

      if (isNullTerminatedPrintable) {
        const nameStr = String.fromCharCode(...bytes.subarray(0, candidateLen - 1));
        if (nameStr === 'None') {
          reader.seek(start);
          return readTaggedProperties(reader);
        }
        // Check that the immediately following FString looks like a UE property type ('*Property')
        if (reader.remaining >= 12) {
          const typeLen = reader.readInt32();
          if (typeLen >= 9 && typeLen <= 40 && typeLen <= reader.remaining) {
            const typeBytes = reader.readBytes(typeLen);
            const isTypePrintable =
              typeBytes[typeLen - 1] === 0 &&
              typeBytes.subarray(0, typeLen - 1).every((b) => b >= 65 && b <= 122);
            if (isTypePrintable) {
              const typeStr = String.fromCharCode(...typeBytes.subarray(0, typeLen - 1));
              if (typeStr.endsWith('Property')) {
                reader.seek(start);
                return readTaggedProperties(reader);
              }
            }
          }
        }
      }
    }
    reader.seek(start);
  }
  return reader.readGuid();
}

export interface DetectedMapBreedFarm {
  mapObjectId: string;
  baseCampId?: unknown;
}

const MAP_OBJECT_LIGHT_WHITELIST = new Set(['MapObjectId', 'BaseCampId']);

/**
 * Zero-OOM streaming scanner for MapObjectSaveData.
 * Supports both real Palworld StructProperty { values: ArrayProperty<StructProperty> }
 * and direct ArrayProperty<StructProperty>, skipping heavy Model/ConcreteModel blobs in O(1)
 * and retaining ONLY BreedFarm entries.
 */
function scanMapObjectBreedingPens(
  reader: BinaryReader,
  outerTypeName: string,
): DetectedMapBreedFarm[] {
  const farms: DetectedMapBreedFarm[] = [];

  const scanStructArray = (arrReader: BinaryReader) => {
    if (arrReader.remaining < 4) return;
    const count = arrReader.readUint32();
    if (count === 0 || count > 500_000) return;

    // Inline StructProperty array header
    arrReader.readFString(); // propName
    arrReader.readFString(); // 'StructProperty'
    const totalSize = arrReader.readUint64AsNumber();
    arrReader.readFString(); // structType
    arrReader.skip(16); // structGuid
    if (arrReader.readUint8() !== 0) arrReader.skip(16);

    const sub = arrReader.sliceReader(totalSize);
    for (let i = 0; i < count && !sub.eof; i++) {
      // Only decode MapObjectId & BaseCampId; skip all heavy Model/ConcreteModel blobs in O(1)!
      const light = readTaggedProperties(sub, MAP_OBJECT_LIGHT_WHITELIST);
      const objId = String(light.MapObjectId ?? '');
      if (/breedfarm/i.test(objId)) {
        farms.push({ mapObjectId: objId, baseCampId: light.BaseCampId });
      }
    }
  };

  try {
    if (outerTypeName === 'ArrayProperty') {
      scanStructArray(reader);
      return farms;
    }

    // Real Palworld Level.sav: MapObjectSaveData is a StructProperty containing a `values` ArrayProperty
    while (!reader.eof) {
      const propName = reader.readFString();
      if (propName === 'None' || propName === '') break;
      const typeName = reader.readFString();
      const propSize = reader.readUint64AsNumber();

      if (propName === 'values' && typeName === 'ArrayProperty') {
        const innerType = reader.readFString();
        if (reader.readUint8() !== 0) reader.skip(16);
        const sub = reader.sliceReader(propSize);
        if (innerType === 'StructProperty') {
          scanStructArray(sub);
        }
      } else {
        skipPropertyMetadataAndBody(reader, typeName, propSize);
      }
    }
  } catch {
    // Graceful fallback: never abort Level.sav parsing over optional breeding-pen metadata
  }

  return farms;
}

/**
 * Streaming selective parser for Palworld Level.sav:
 * skips ~85% of top-level worldSaveData sections in O(1) without allocating JS memory,
 * and scans MapObjectSaveData in streaming mode without instantiating thousands of building objects.
 */
export function parseSelectiveLevelGvas(
  gvasBytes: Uint8Array,
  onProgress?: (pct: number, msg: string) => void,
): PropertyDict {
  const reader = new BinaryReader(gvasBytes);
  readGvasHeader(reader);

  const WORLD_WHITELIST = new Set([
    'CharacterSaveParameterMap',
    'CharacterContainerSaveData',
    'BaseCampSaveData',
    'GroupSaveDataMap',
  ]);

  const totalBytes = gvasBytes.length;
  const result: PropertyDict = {};

  while (!reader.eof) {
    const propName = reader.readFString();
    if (propName === 'None' || propName === '') break;

    const typeName = reader.readFString();
    const propSize = reader.readUint64AsNumber();

    if (propName === 'worldSaveData' && typeName === 'StructProperty') {
      reader.readFString(); // structType
      reader.skip(16); // structId
      const hasGuid = reader.readUint8();
      if (hasGuid !== 0) reader.skip(16);

      const worldReader = reader.sliceReader(propSize);
      const worldDict: PropertyDict = {};

      while (!worldReader.eof) {
        const wName = worldReader.readFString();
        if (wName === 'None' || wName === '') break;

        const wType = worldReader.readFString();
        const wSize = worldReader.readUint64AsNumber();
        const pct = Math.min(82, 20 + Math.round((worldReader.offset / Math.max(1, totalBytes)) * 62));

        if (wName === 'MapObjectSaveData') {
          onProgress?.(pct, 'Scannen op Breeding Farms (streaming)...');
          if (wType === 'StructProperty') {
            worldReader.readFString(); // structType
            worldReader.skip(16);
            if (worldReader.readUint8() !== 0) worldReader.skip(16);
            const sub = worldReader.sliceReader(wSize);
            worldDict.DetectedBreedFarms = scanMapObjectBreedingPens(sub, 'StructProperty');
          } else if (wType === 'ArrayProperty') {
            const innerType = worldReader.readFString();
            if (worldReader.readUint8() !== 0) worldReader.skip(16);
            const sub = worldReader.sliceReader(wSize);
            worldDict.DetectedBreedFarms =
              innerType === 'StructProperty' ? scanMapObjectBreedingPens(sub, 'ArrayProperty') : [];
          } else {
            skipPropertyMetadataAndBody(worldReader, wType, wSize);
          }
          continue;
        }

        if (!WORLD_WHITELIST.has(wName)) {
          skipPropertyMetadataAndBody(worldReader, wType, wSize);
          continue;
        }

        onProgress?.(pct, `Uitlezen: ${wName}...`);
        if (wType === 'MapProperty') {
          const keyType = worldReader.readFString();
          const valueType = worldReader.readFString();
          if (worldReader.readUint8() !== 0) worldReader.skip(16);
          const sub = worldReader.sliceReader(wSize);
          worldDict[wName] = readMapValue(sub, keyType, valueType);
        } else if (wType === 'StructProperty') {
          const sType = worldReader.readFString();
          worldReader.skip(16);
          if (worldReader.readUint8() !== 0) worldReader.skip(16);
          const sub = worldReader.sliceReader(wSize);
          worldDict[wName] = readStructValue(sub, sType);
        } else if (wType === 'ArrayProperty') {
          const innerType = worldReader.readFString();
          if (worldReader.readUint8() !== 0) worldReader.skip(16);
          const sub = worldReader.sliceReader(wSize);
          worldDict[wName] = readArrayValue(sub, innerType);
        } else {
          skipPropertyMetadataAndBody(worldReader, wType, wSize);
        }
      }

      result.worldSaveData = worldDict;
      break;
    }

    // Skip any other root properties
    skipPropertyMetadataAndBody(reader, typeName, propSize);
  }

  return result;
}

function skipPropertyMetadataAndBody(reader: BinaryReader, typeName: string, propSize: number): void {
  switch (typeName) {
    case 'BoolProperty': {
      reader.skip(1);
      if (reader.readUint8() !== 0) reader.skip(16);
      return;
    }
    case 'StructProperty': {
      reader.readFString();
      reader.skip(16);
      if (reader.readUint8() !== 0) reader.skip(16);
      reader.skip(propSize);
      return;
    }
    case 'MapProperty': {
      reader.readFString();
      reader.readFString();
      if (reader.readUint8() !== 0) reader.skip(16);
      reader.skip(propSize);
      return;
    }
    case 'ArrayProperty':
    case 'SetProperty':
    case 'ByteProperty':
    case 'EnumProperty': {
      reader.readFString();
      if (reader.readUint8() !== 0) reader.skip(16);
      reader.skip(propSize);
      return;
    }
    default: {
      if (reader.readUint8() !== 0) reader.skip(16);
      reader.skip(propSize);
    }
  }
}

/**
 * Full parse for small files (Players/<GUID>.sav, <GUID>_dps.sav, GlobalPalStorage.sav).
 */
export function parseFullSmallGvas(gvasBytes: Uint8Array): PropertyDict {
  const reader = new BinaryReader(gvasBytes);
  readGvasHeader(reader);
  return readTaggedProperties(reader);
}
