/**
 * Low-level little-endian BinaryReader over Uint8Array / DataView
 * engineered for zero-allocation O(1) skip-parsing on large Palworld GVAS saves.
 */
export class BinaryReader {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  private pos: number;
  private readonly end: number;
  private static readonly utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  private static readonly utf16Decoder = new TextDecoder('utf-16le', { fatal: false });

  constructor(buffer: Uint8Array, offset = 0, length?: number) {
    this.bytes = buffer;
    this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    this.pos = offset;
    this.end = length !== undefined ? Math.min(buffer.byteLength, offset + length) : buffer.byteLength;
  }

  get offset(): number {
    return this.pos;
  }

  get remaining(): number {
    return Math.max(0, this.end - this.pos);
  }

  get eof(): boolean {
    return this.pos >= this.end;
  }

  seek(offset: number): void {
    if (offset < 0 || offset > this.end) {
      throw new RangeError(`BinaryReader.seek out of bounds: ${offset} (end=${this.end})`);
    }
    this.pos = offset;
  }

  skip(byteLength: number): void {
    const next = this.pos + byteLength;
    if (byteLength < 0 || next > this.end) {
      throw new RangeError(`BinaryReader.skip out of bounds: +${byteLength} at ${this.pos} (end=${this.end})`);
    }
    this.pos = next;
  }

  private ensure(n: number): void {
    if (this.pos + n > this.end) {
      throw new RangeError(`Unexpected EOF: needed ${n} bytes at ${this.pos}, remaining ${this.remaining}`);
    }
  }

  readUint8(): number {
    this.ensure(1);
    const v = this.view.getUint8(this.pos);
    this.pos += 1;
    return v;
  }

  readInt8(): number {
    this.ensure(1);
    const v = this.view.getInt8(this.pos);
    this.pos += 1;
    return v;
  }

  readInt16(): number {
    this.ensure(2);
    const v = this.view.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  }

  readUint16(): number {
    this.ensure(2);
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  readInt32(): number {
    this.ensure(4);
    const v = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readUint32(): number {
    this.ensure(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readInt64AsNumber(): number {
    this.ensure(8);
    const lo = this.view.getUint32(this.pos, true);
    const hi = this.view.getInt32(this.pos + 4, true);
    this.pos += 8;
    return hi * 4294967296 + lo;
  }

  readUint64AsNumber(): number {
    this.ensure(8);
    const lo = this.view.getUint32(this.pos, true);
    const hi = this.view.getUint32(this.pos + 4, true);
    this.pos += 8;
    return hi * 4294967296 + lo;
  }

  readFloat32(): number {
    this.ensure(4);
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readFloat64(): number {
    this.ensure(8);
    const v = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return v;
  }

  readBytes(length: number): Uint8Array {
    this.ensure(length);
    const slice = this.bytes.subarray(this.pos, this.pos + length);
    this.pos += length;
    return slice;
  }

  readAscii(length: number): string {
    const raw = this.readBytes(length);
    let out = '';
    for (let i = 0; i < raw.length; i++) {
      out += String.fromCharCode(raw[i] ?? 0);
    }
    return out;
  }

  /**
   * Unreal FString: signed int32 length.
   * > 0: ASCII/UTF-8 null-terminated byte count
   * < 0: UTF-16LE null-terminated char count (-len * 2 bytes)
   */
  readFString(): string {
    const len = this.readInt32();
    if (len === 0) return '';
    if (len > 0) {
      if (len > this.remaining || len > 10_000_000) {
        throw new RangeError(`Invalid FString UTF-8 length: ${len} at ${this.pos}`);
      }
      const raw = this.readBytes(len);
      const trimmed = raw.length > 0 && raw[raw.length - 1] === 0 ? raw.subarray(0, raw.length - 1) : raw;
      return BinaryReader.utf8Decoder.decode(trimmed);
    } else {
      const charCount = -len;
      const byteLen = charCount * 2;
      if (byteLen > this.remaining || byteLen > 20_000_000) {
        throw new RangeError(`Invalid FString UTF-16 length: ${byteLen} at ${this.pos}`);
      }
      const raw = this.readBytes(byteLen);
      const trimmed =
        raw.length >= 2 && raw[raw.length - 1] === 0 && raw[raw.length - 2] === 0
          ? raw.subarray(0, raw.length - 2)
          : raw;
      return BinaryReader.utf16Decoder.decode(trimmed);
    }
  }

  /**
   * Unreal FGuid (16 bytes stored as 4 little-endian uint32 words) formatted as lowercase 8-4-4-4-12 UUID.
   */
  readGuid(): string {
    this.ensure(16);
    const a = this.view.getUint32(this.pos, true);
    const b = this.view.getUint32(this.pos + 4, true);
    const c = this.view.getUint32(this.pos + 8, true);
    const d = this.view.getUint32(this.pos + 12, true);
    this.pos += 16;

    const hex =
      a.toString(16).padStart(8, '0') +
      b.toString(16).padStart(8, '0') +
      c.toString(16).padStart(8, '0') +
      d.toString(16).padStart(8, '0');

    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }

  sliceReader(length: number): BinaryReader {
    this.ensure(length);
    const sub = new BinaryReader(this.bytes, this.pos, length);
    this.pos += length;
    return sub;
  }
}

export const ZERO_GUID = '00000000-0000-0000-0000-000000000000';
