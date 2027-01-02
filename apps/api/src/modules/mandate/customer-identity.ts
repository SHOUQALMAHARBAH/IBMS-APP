import { timingSafeEqual } from 'node:crypto';
import { hashToken } from '../../common/crypto.util';
import { normalizeDocumentNumber } from '../security/identity-document-key.service';
import { IDENTITY_TAIL_LENGTH } from './mandate.config';

/**
 * ITEM 6 — which number the customer proves himself by: the national number, the passport number of a
 * non-Jordanian, the registration number of a company, and the establishment's national number of an
 * entity that has no registration number (a government body).
 */
export function identityFieldOf(customer: {
  customerType: string;
  nationalIdEnc: string | null;
  passportNumberEnc: string | null;
  registrationNumber: string | null;
  establishmentNationalNumber: string | null;
}):
  | { kind: 'ENCRYPTED'; field: string; value: string }
  | { kind: 'PLAIN'; value: string }
  | null {
  if (customer.customerType === 'CORPORATE') {
    // The one number of the three with no floor on its length: too short, it can prove nothing.
    const value =
      customer.registrationNumber || customer.establishmentNationalNumber;
    return value && identityTail(value) !== null
      ? { kind: 'PLAIN', value }
      : null;
  }
  if (customer.nationalIdEnc) {
    return {
      kind: 'ENCRYPTED',
      field: 'nationalIdEnc',
      value: customer.nationalIdEnc,
    };
  }
  if (customer.passportNumberEnc) {
    return {
      kind: 'ENCRYPTED',
      field: 'passportNumberEnc',
      value: customer.passportNumberEnc,
    };
  }
  return null;
}

/** The last four characters, or `null` when the number is too short to prove anything. */
export function identityTail(value: string): string | null {
  const normal = normalizeDocumentNumber(value);
  return normal.length < IDENTITY_TAIL_LENGTH
    ? null
    : normal.slice(-IDENTITY_TAIL_LENGTH);
}

/** Compared through a hash of each, so the time taken says nothing about either. */
export function sameTail(typed: string, tail: string): boolean {
  return timingSafeEqual(
    Buffer.from(hashToken(normalizeDocumentNumber(typed)), 'hex'),
    Buffer.from(hashToken(tail), 'hex'),
  );
}
