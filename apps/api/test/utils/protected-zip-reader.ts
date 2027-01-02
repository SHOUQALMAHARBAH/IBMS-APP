import { createCipheriv, createHmac, pbkdf2Sync } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

/**
 * Opens a WinZip AES-256 archive the way the company's program does, from the published format and
 * without one line of the code that writes ours. `protected-zip.spec.ts` proves this reader on an
 * archive that another tool made.
 */
export class WrongPassword extends Error {}

const BLOCK = 16;

function counterBlock(n: number): Buffer {
  const block = Buffer.alloc(BLOCK);
  block.writeBigUInt64LE(BigInt(n), 0);
  return block;
}

export function readProtectedZip(
  file: Buffer,
  password: string,
): Map<string, Buffer> {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const count = file.readUInt16LE(end + 10);
  let at = file.readUInt32LE(end + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i += 1) {
    const flags = file.readUInt16LE(at + 8);
    const method = file.readUInt16LE(at + 10);
    const size = file.readUInt32LE(at + 20);
    const plainSize = file.readUInt32LE(at + 24);
    const nameLength = file.readUInt16LE(at + 28);
    const extraLength = file.readUInt16LE(at + 30);
    const local = file.readUInt32LE(at + 42);
    const name = file.toString('utf8', at + 46, at + 46 + nameLength);
    const extra = file.subarray(
      at + 46 + nameLength,
      at + 46 + nameLength + extraLength,
    );
    if ((flags & 1) === 0 || method !== 99) {
      throw new Error(`${name} is not locked with AES`);
    }
    if (extra.readUInt16LE(0) !== 0x9901 || extra[8] !== 3) {
      throw new Error(`${name} is not AES-256`);
    }
    const inner = extra.readUInt16LE(9);
    const from =
      local +
      30 +
      file.readUInt16LE(local + 26) +
      file.readUInt16LE(local + 28);
    const sealed = file.subarray(from, from + size);
    const keys = pbkdf2Sync(password, sealed.subarray(0, 16), 1000, 66, 'sha1');
    if (!keys.subarray(64).equals(sealed.subarray(16, 18))) {
      throw new WrongPassword(name);
    }
    const body = sealed.subarray(18, size - 10);
    const mac = createHmac('sha1', keys.subarray(32, 64)).update(body).digest();
    if (!mac.subarray(0, 10).equals(sealed.subarray(size - 10))) {
      throw new WrongPassword(name);
    }
    const open = Buffer.alloc(body.length);
    for (let b = 0; b * BLOCK < body.length; b += 1) {
      const aes = createCipheriv('aes-256-ecb', keys.subarray(0, 32), null);
      const key = aes.update(counterBlock(b + 1));
      for (let j = b * BLOCK; j < Math.min((b + 1) * BLOCK, body.length); j++) {
        open[j] = body[j] ^ key[j % BLOCK];
      }
    }
    const plain = inner === 8 ? inflateRawSync(open) : open;
    if (plain.length !== plainSize) throw new Error(`${name} is cut short`);
    out.set(name, plain);
    at += 46 + nameLength + extraLength + file.readUInt16LE(at + 32);
  }
  return out;
}
