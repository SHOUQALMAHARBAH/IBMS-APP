import { inflateRawSync } from 'node:zlib';

/**
 * A ZIP READER THAT EXISTS TO SAY NO (owner decision 215 ruling 5).
 *
 * An insurer's Word form arrives from outside the office, so the archive is read by code whose
 * every limit is in this file rather than in a library's defaults: how many entries it may list,
 * how many bytes they may unpack to, and which storage methods it will touch at all.
 *
 * ⛔ THE DECLARED SIZE IS NEVER TRUSTED. A central-directory record states an uncompressed size,
 * and a hostile archive states a small one over a stream that inflates to gigabytes. So the
 * declared total is checked FIRST (it is free, and it refuses the honest oversize file without
 * inflating a byte), and then every entry is inflated under `maxOutputLength` set to what is
 * left of the budget — the real bytes are what the limit is enforced on.
 *
 * ⛔ AND NOTHING IS WRITTEN ANYWHERE. Entries are returned as buffers keyed by the name the
 * archive gave; no name becomes a path, so a `../../` entry is a refused NAME and not a file.
 */

export type ZipRefusal = 'NOT_A_ZIP' | 'TOO_MANY_ENTRIES' | 'UNPACKS_TOO_LARGE';

export class ZipRefused extends Error {
  constructor(readonly reason: ZipRefusal) {
    super(reason);
  }
}

export interface ZipLimits {
  maxEntries: number;
  maxUnpackedBytes: number;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
/** The end-of-central-directory record is 22 bytes plus a comment of at most 65535. */
const EOCD_MIN = 22;
const EOCD_SEARCH = EOCD_MIN + 0xffff;

interface CentralRecord {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

function findEndOfCentralDirectory(file: Buffer): number {
  const from = Math.max(0, file.length - EOCD_SEARCH);
  for (let at = file.length - EOCD_MIN; at >= from; at -= 1) {
    if (file.readUInt32LE(at) === EOCD_SIGNATURE) return at;
  }
  return -1;
}

function unsafeName(name: string): boolean {
  return (
    name === '' ||
    name.includes('\\') ||
    name.includes('\0') ||
    name.startsWith('/') ||
    /^[A-Za-z]:/.test(name) ||
    name.split('/').includes('..')
  );
}

/**
 * Every entry of `file`, inflated, or a `ZipRefused` naming why not.
 *
 * Directory entries (a name ending in `/`) are listed by some writers and carry no bytes; they
 * count toward the entry limit, because the limit is about what the archive makes a reader walk.
 */
export function readZip(file: Buffer, limits: ZipLimits): Map<string, Buffer> {
  if (file.length < EOCD_MIN || file.readUInt32LE(0) !== LOCAL_SIGNATURE) {
    throw new ZipRefused('NOT_A_ZIP');
  }
  const eocd = findEndOfCentralDirectory(file);
  if (eocd < 0) throw new ZipRefused('NOT_A_ZIP');

  const diskNumber = file.readUInt16LE(eocd + 4);
  const entriesOnDisk = file.readUInt16LE(eocd + 8);
  const entryCount = file.readUInt16LE(eocd + 10);
  const directorySize = file.readUInt32LE(eocd + 12);
  const directoryOffset = file.readUInt32LE(eocd + 16);
  // Multi-disk and ZIP64 archives are not what Word writes for a form, and both move the real
  // counts out of the fields read above — so they are refused rather than half-understood.
  if (
    diskNumber !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount === 0xffff ||
    directoryOffset === 0xffffffff ||
    directorySize === 0xffffffff
  ) {
    throw new ZipRefused('NOT_A_ZIP');
  }
  if (entryCount === 0) throw new ZipRefused('NOT_A_ZIP');
  if (entryCount > limits.maxEntries) throw new ZipRefused('TOO_MANY_ENTRIES');
  if (directoryOffset + directorySize > eocd) throw new ZipRefused('NOT_A_ZIP');

  const records: CentralRecord[] = [];
  let at = directoryOffset;
  let declaredTotal = 0;
  for (let i = 0; i < entryCount; i += 1) {
    if (at + 46 > eocd || file.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      throw new ZipRefused('NOT_A_ZIP');
    }
    const flags = file.readUInt16LE(at + 8);
    const method = file.readUInt16LE(at + 10);
    const compressedSize = file.readUInt32LE(at + 20);
    const uncompressedSize = file.readUInt32LE(at + 24);
    const nameLength = file.readUInt16LE(at + 28);
    const extraLength = file.readUInt16LE(at + 30);
    const commentLength = file.readUInt16LE(at + 32);
    const localOffset = file.readUInt32LE(at + 42);
    const nameEnd = at + 46 + nameLength;
    if (nameEnd > eocd) throw new ZipRefused('NOT_A_ZIP');
    const name = file.subarray(at + 46, nameEnd).toString('utf8');
    // Bit 0 is encryption. An encrypted part cannot be checked, so it cannot be accepted.
    if ((flags & 0x1) !== 0) throw new ZipRefused('NOT_A_ZIP');
    if (method !== 0 && method !== 8) throw new ZipRefused('NOT_A_ZIP');
    if (
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      throw new ZipRefused('NOT_A_ZIP');
    }
    if (unsafeName(name)) throw new ZipRefused('NOT_A_ZIP');
    declaredTotal += uncompressedSize;
    if (declaredTotal > limits.maxUnpackedBytes) {
      throw new ZipRefused('UNPACKS_TOO_LARGE');
    }
    records.push({
      name,
      method,
      flags,
      compressedSize,
      uncompressedSize,
      localOffset,
    });
    at = nameEnd + extraLength + commentLength;
  }
  // The directory holds EXACTLY the entries its own end record counts. A file that declares
  // three and carries a fourth is asking this reader to inspect less than another reader — one
  // that walks the directory by its size — would open.
  if (at !== directoryOffset + directorySize) throw new ZipRefused('NOT_A_ZIP');

  const entries = new Map<string, Buffer>();
  let unpacked = 0;
  for (const record of records) {
    const local = record.localOffset;
    if (
      local + 30 > file.length ||
      file.readUInt32LE(local) !== LOCAL_SIGNATURE
    ) {
      throw new ZipRefused('NOT_A_ZIP');
    }
    const dataStart =
      local +
      30 +
      file.readUInt16LE(local + 26) +
      file.readUInt16LE(local + 28);
    const dataEnd = dataStart + record.compressedSize;
    if (dataEnd > file.length) throw new ZipRefused('NOT_A_ZIP');
    const raw = file.subarray(dataStart, dataEnd);

    let bytes: Buffer;
    if (record.method === 0) {
      bytes = Buffer.from(raw);
    } else {
      const budget = limits.maxUnpackedBytes - unpacked;
      try {
        // One byte past the budget is allowed out so that «exactly at the limit» and «over it»
        // are told apart by length rather than by which error zlib happened to raise.
        bytes = inflateRawSync(raw, { maxOutputLength: budget + 1 });
      } catch (err) {
        if (
          err instanceof RangeError ||
          (err as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE'
        ) {
          throw new ZipRefused('UNPACKS_TOO_LARGE');
        }
        throw new ZipRefused('NOT_A_ZIP');
      }
    }
    unpacked += bytes.length;
    if (unpacked > limits.maxUnpackedBytes) {
      throw new ZipRefused('UNPACKS_TOO_LARGE');
    }
    if (entries.has(record.name)) throw new ZipRefused('NOT_A_ZIP');
    entries.set(record.name, bytes);
  }
  return entries;
}
