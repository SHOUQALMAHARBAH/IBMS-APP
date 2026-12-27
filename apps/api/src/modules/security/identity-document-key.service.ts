import { Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { KeyRegistryService } from './key-registry.service';

/**
 * MODULE 3 (owner decision 213/1) — a keyed one-way fingerprint of an identity number.
 *
 * ## Why one exists
 *
 * A passport number is stored encrypted with a random IV, so the same number written twice is two
 * different ciphertexts and nothing can compare them. The owner asked for duplicate detection and
 * for screening to read the passport: this is what lets the database answer «the same passport?»
 * without opening either record.
 *
 * The NATIONAL number is compared the same way since owner decision 234 (question 1), under a
 * purpose of its own, so the two fingerprints can never be checked against one another. ⛔ It is for
 * refusing a second customer only: no search reads it.
 *
 * ## The key
 *
 * Derived from the PII encryption keys, never the encryption key itself: a fingerprint and a
 * ciphertext must not be checkable against one another. The stored value names the key it was made
 * with (`keyId:hex`), so a key rotation does not silently stop matching — a lookup asks for the
 * fingerprint under EVERY key this process still holds.
 */
@Injectable()
export class IdentityDocumentKeyService {
  constructor(private readonly keys: KeyRegistryService) {}

  /** What is written beside a newly encrypted passport number. */
  forStorage(passportNumber: string): string {
    const { keyId, key } = this.keys.getActiveKey();
    return fingerprint(PASSPORT, keyId, key, passportNumber);
  }

  /** Every value an already-stored copy of this number could carry. */
  forLookup(passportNumber: string): string[] {
    return this.underEveryKey(PASSPORT, passportNumber);
  }

  nationalNumberForStorage(nationalNumber: string): string {
    const { keyId, key } = this.keys.getActiveKey();
    return fingerprint(NATIONAL_NUMBER, keyId, key, nationalNumber);
  }

  nationalNumberForLookup(nationalNumber: string): string[] {
    return this.underEveryKey(NATIONAL_NUMBER, nationalNumber);
  }

  private underEveryKey(purpose: string, value: string): string[] {
    return this.keys
      .listKeyMetadata()
      .map(({ keyId }) =>
        fingerprint(purpose, keyId, this.keys.getKey(keyId), value),
      );
  }
}

const PASSPORT = 'ibms/passport-number/v1';
const NATIONAL_NUMBER = 'ibms/national-number/v1';

function fingerprint(
  purpose: string,
  keyId: string,
  key: Buffer,
  value: string,
): string {
  const derived = createHmac('sha256', key).update(purpose).digest();
  const hex = createHmac('sha256', derived)
    .update(normalizeDocumentNumber(value))
    .digest('hex');
  return `${keyId}:${hex}`;
}

/**
 * One spelling for one document: upper case, Arabic-Indic digits folded, spaces and dashes dropped.
 * «n 123-456» and «N123456» are the same passport typed by two people.
 */
export function normalizeDocumentNumber(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}
