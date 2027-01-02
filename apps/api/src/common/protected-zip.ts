import {
  createCipheriv,
  createHmac,
  pbkdf2Sync,
  randomBytes,
  randomInt,
} from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

/*
 * OWNER DECISION 253, ط٢٠٢ — A PACKAGE THAT LEAVES THE OFFICE BY HAND IS A LOCKED ZIP.
 *
 * WinZip's AES-256 format (AE-2, extra field 0x9901), which 7-Zip, WinRAR and WinZip open. The old
 * zip cipher is never written. What is locked is the CONTENT: the names inside stay readable, so a
 * caller never puts anything about a customer in one.
 */

/** No letter or digit that is mistaken for another when it is read out on the telephone. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 5;
const GROUP_LENGTH = 4;

const SALT = 16;
const KEY = 32;
const MAC = 10;
const ITERATIONS = 1000;

/** Twenty characters of thirty-one: the format's own key stretching is weak, so the word is not. */
export function newPackagePassword(): string {
  return Array.from({ length: GROUPS }, () =>
    Array.from(
      { length: GROUP_LENGTH },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join(''),
  ).join('-');
}

/** AES in counter mode with the counter LITTLE-endian from 1, which Node has no cipher for. */
function aesCounter(key: Buffer, data: Buffer): Buffer {
  const blocks = Math.ceil(data.length / 16);
  const counters = Buffer.alloc(blocks * 16);
  for (let i = 0; i < blocks; i += 1) counters.writeUInt32LE(i + 1, i * 16);
  const ecb = createCipheriv('aes-256-ecb', key, null).setAutoPadding(false);
  const stream = Buffer.concat([ecb.update(counters), ecb.final()]);
  const out = Buffer.allocUnsafe(data.length);
  for (let i = 0; i < data.length; i += 1) out[i] = data[i] ^ stream[i];
  return out;
}

function lock(bytes: Buffer, password: string): Buffer {
  const salt = randomBytes(SALT);
  const keys = pbkdf2Sync(password, salt, ITERATIONS, KEY * 2 + 2, 'sha1');
  const sealed = aesCounter(keys.subarray(0, KEY), deflateRawSync(bytes));
  const mac = createHmac('sha1', keys.subarray(KEY, KEY * 2))
    .update(sealed)
    .digest()
    .subarray(0, MAC);
  return Buffer.concat([salt, keys.subarray(KEY * 2), sealed, mac]);
}

/** Vendor version 2 (no checksum of the plain file is written), AES-256, deflated inside. */
const AES_EXTRA = Buffer.from([0x01, 0x99, 7, 0, 2, 0, 0x41, 0x45, 3, 8, 0]);
const NEEDS = 51;
const ENCRYPTED_UTF8 = 0x0801;
const AES_METHOD = 99;
const FIXED_STAMP = 0x00210000;

export function writeProtectedZip(
  files: ReadonlyMap<string, Buffer>,
  password: string,
): Buffer {
  const chunks: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, bytes] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const sealed = lock(bytes, password);
    // The same twenty-six bytes stand in the local header and in the directory.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(NEEDS, 0);
    common.writeUInt16LE(ENCRYPTED_UTF8, 2);
    common.writeUInt16LE(AES_METHOD, 4);
    common.writeUInt32LE(FIXED_STAMP, 6);
    common.writeUInt32LE(sealed.length, 14);
    common.writeUInt32LE(bytes.length, 18);
    common.writeUInt16LE(nameBytes.length, 22);
    common.writeUInt16LE(AES_EXTRA.length, 24);
    const local = Buffer.concat([
      Buffer.from([0x50, 0x4b, 3, 4]),
      common,
      nameBytes,
      AES_EXTRA,
    ]);
    chunks.push(local, sealed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(
      Buffer.from([0x50, 0x4b, 1, 2, NEEDS, 0]),
      common,
      tail,
      nameBytes,
      AES_EXTRA,
    );
    offset += local.length + sealed.length;
  }
  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directoryBytes, end]);
}

/** A file's name on any machine: a stroke inside a zip would make a folder of it. */
export function plainFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-');
}

/** What the browser is answered once. Nothing else in the system ever holds the password. */
export interface HandedPackage {
  fileName: string;
  contentBase64: string;
  password: string;
}

/**
 * ⛔ The password is made here, goes back in the body of this one answer and is kept nowhere: not in
 * a row, not in the audit, not in the log. A lost one is answered by downloading the package again.
 */
export function handPackage(
  fileName: string,
  files: ReadonlyMap<string, Buffer>,
): HandedPackage {
  const password = newPackagePassword();
  return {
    fileName,
    contentBase64: writeProtectedZip(files, password).toString('base64'),
    password,
  };
}
