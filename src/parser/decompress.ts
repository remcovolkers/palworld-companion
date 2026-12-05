import { unzlibSync } from 'fflate';

export type SaveDecompressionErrorCode =
  | 'INVALID_HEADER'
  | 'XBOX_CNK0_UNSUPPORTED'
  | 'OODLE_SIMD_UNSUPPORTED'
  | 'OODLE_OOM'
  | 'OODLE_FAILED'
  | 'ZLIB_FAILED'
  | 'UNKNOWN_MAGIC';

export class SaveDecompressionError extends Error {
  readonly code: SaveDecompressionErrorCode;

  constructor(code: SaveDecompressionErrorCode, message: string) {
    super(message);
    this.name = 'SaveDecompressionError';
    this.code = code;
  }
}

export interface DecompressResult {
  gvasBytes: Uint8Array;
  compressionLabel: string;
}

function readAscii(bytes: Uint8Array, offset: number, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

function hasGvasMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x47 && // G
    bytes[1] === 0x56 && // V
    bytes[2] === 0x41 && // A
    bytes[3] === 0x53    // S
  );
}

/**
 * Peels Palworld outer save wrappers (PlZ zlib single/double, PlM Oodle Kraken single/double)
 * until raw Unreal GVAS bytes are reached.
 *
 * Uses dynamic lazy import for `ooz-wasm` so PlZ/Demo users pay zero WASM startup cost,
 * and always copies out of WASM linear memory via `.slice()`.
 */
export async function decompressPalworldSav(
  input: Uint8Array,
  oodleDecompressOverride?: (compressed: Uint8Array, uncompressedSize: number) => Uint8Array,
): Promise<DecompressResult> {
  if (input.length < 12) {
    throw new SaveDecompressionError('INVALID_HEADER', 'Bestand is te klein om een geldig Palworld .sav bestand te zijn.');
  }

  if (hasGvasMagic(input)) {
    return { gvasBytes: input, compressionLabel: 'Raw GVAS' };
  }

  // Detect Xbox / Microsoft Store Game Pass CNK0 container
  const firstFour = readAscii(input, 0, 4);
  if (firstFour === 'CNK0') {
    throw new SaveDecompressionError(
      'XBOX_CNK0_UNSUPPORTED',
      'Dit is een Xbox / Game Pass chunked save container (CNK0). Exporteer eerst de losse Level.sav via een Xbox-save extractor of gebruik de JSON-import.',
    );
  }

  let current = input;
  const labels: string[] = [];

  for (let pass = 0; pass < 4; pass++) {
    if (hasGvasMagic(current)) {
      return {
        gvasBytes: current,
        compressionLabel: labels.length > 0 ? labels.join(' → ') : 'Raw GVAS',
      };
    }

    if (current.length < 12) {
      throw new SaveDecompressionError('INVALID_HEADER', 'Onvolledige Palworld save-header tijdens uitpakken.');
    }

    const view = new DataView(current.buffer, current.byteOffset, current.byteLength);
    const uncompressedSize = view.getUint32(0, true);
    const compressedSize = view.getUint32(4, true);
    const magic = readAscii(current, 8, 3);
    const saveType = current[11] ?? 0;

    if (magic === 'CNK') {
      throw new SaveDecompressionError(
        'XBOX_CNK0_UNSUPPORTED',
        'Xbox/Game Pass CNK container gedetecteerd. Gebruik een uitgepakte Level.sav of JSON-import.',
      );
    }

    const rawRemaining = current.length - 12;
    const payload =
      compressedSize > 0 && compressedSize <= rawRemaining
        ? current.subarray(12, 12 + compressedSize)
        : current.subarray(12);

    if (magic === 'PlZ') {
      if (saveType === 0x30) {
        current = payload;
        labels.push('PlZ (raw)');
        continue;
      }
      try {
        let out = unzlibSync(payload);
        if (saveType === 0x32 && !hasGvasMagic(out)) {
          // Double zlib pass (standard Palworld Level.sav)
          const innerMagic = out.length >= 12 ? readAscii(out, 8, 3) : '';
          if (innerMagic === 'PlZ' || innerMagic === 'PlM') {
            current = out;
            labels.push('PlZ (nested)');
            continue;
          }
          out = unzlibSync(out);
          labels.push('PlZ (double zlib)');
        } else {
          labels.push('PlZ (zlib)');
        }
        current = out;
        continue;
      } catch (err) {
        throw new SaveDecompressionError(
          'ZLIB_FAILED',
          `PlZ (zlib) decompressie mislukt: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (magic === 'PlM') {
      if (saveType === 0x30) {
        current = payload;
        labels.push('PlM (raw)');
        continue;
      }
      if (uncompressedSize <= 0 || uncompressedSize > 650_000_000) {
        throw new SaveDecompressionError(
          'OODLE_OOM',
          `Onverwachte of te grote Oodle-omvang (${Math.round(uncompressedSize / 1_048_576)} MB) voor browser-geheugen. Gebruik de JSON-import fallback (palworld-save-tools).`,
        );
      }
      try {
        let decompressed: Uint8Array;
        if (oodleDecompressOverride) {
          const rawOut = oodleDecompressOverride(payload, uncompressedSize);
          if (!(rawOut instanceof Uint8Array) || rawOut.length === 0) {
            throw new Error('Oodle decoder gaf een lege buffer terug.');
          }
          decompressed = rawOut.slice();
        } else {
          const oozMod = (await import('ooz-wasm')) as {
            decompress?: (data: Uint8Array, rawSize: number) => Uint8Array;
            default?: { decompress?: (data: Uint8Array, rawSize: number) => Uint8Array };
          };
          const decompressFn = oozMod.decompress ?? oozMod.default?.decompress;
          if (typeof decompressFn !== 'function') {
            throw new Error('ooz-wasm module exporteert geen decompress-functie.');
          }
          // Always return an owned copy independent of WASM linear memory
          const rawOut = decompressFn(payload, uncompressedSize);
          if (!(rawOut instanceof Uint8Array) || rawOut.length === 0) {
            throw new Error('Oodle Kraken decompressie gaf een lege buffer terug.');
          }
          decompressed = rawOut.slice();
        }
        labels.push(saveType === 0x32 ? 'PlM (Oodle x2)' : 'PlM (Oodle Kraken)');
        current = decompressed;
        continue;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/simd|wasm/i.test(msg)) {
          throw new SaveDecompressionError(
            'OODLE_SIMD_UNSUPPORTED',
            `Browser ondersteunt geen WebAssembly SIMD voor Oodle (PlM): ${msg}. Gebruik een moderne Chrome/Edge/Firefox of de JSON-import.`,
          );
        }
        throw new SaveDecompressionError(
          'OODLE_FAILED',
          `PlM (Oodle Kraken) decompressie mislukt: ${msg}. Je kunt ook een uitgepakte Level.sav.json importeren.`,
        );
      }
    }

    // Some saves double-wrap raw zlib without a second 12-byte PlZ header
    if ((current[0] === 0x78 && (current[1] === 0x9c || current[1] === 0x01 || current[1] === 0xda)) && pass > 0) {
      try {
        current = unzlibSync(current);
        labels.push('zlib');
        continue;
      } catch {
        // Fall through to unknown magic
      }
    }

    throw new SaveDecompressionError(
      'UNKNOWN_MAGIC',
      `Onbekende Palworld save-header ('${magic}', type 0x${saveType.toString(16)}). Ondersteund: PlZ (zlib), PlM (Oodle Kraken), raw GVAS of JSON.`,
    );
  }

  if (!hasGvasMagic(current)) {
    throw new SaveDecompressionError(
      'UNKNOWN_MAGIC',
      'Geen geldige GVAS-structuur gevonden na decompressie.',
    );
  }

  return {
    gvasBytes: current,
    compressionLabel: labels.join(' → ') || 'Raw GVAS',
  };
}
