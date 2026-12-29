import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { KeyRegistryService } from './key-registry.service';
import { AuditService } from '../audit/audit.service';

const ALGORITHM = 'aes-256-gcm';

/** Typed as a union rather than a bare string so a new purpose is a
 * deliberate addition here, not a typo anywhere it's called from.
 *
 * - `pii`  — the `-- ENCRYPT` field-level encryption of personal data.
 * - `oauth` — Part I §6: an Organization's mailbox refresh token. Separated
 *   from `pii` because it is not personal data and its key-use audit trail
 *   should be distinguishable from a national ID being read. */
export type EncryptionPurpose = 'pii' | 'oauth';

export interface KeyUseContext {
  /** Acting user — required so key-use logging (below) attributes to
   * someone, same as every other AuditLogEntry (Part 10.3). */
  userId: string;
  entityType: string;
  entityId: string;
  field: string;
}

/**
 * Field-level encryption service for every schema field flagged `-- ENCRYPT`
 * (Part 10.2): Customer.nationalIdEnc/contactPhoneEnc/contactEmailEnc,
 * UltimateBeneficialOwner.nationalIdEnc, InsuredPerson.nationalIdEnc,
 * Employee.nationalIdEnc, ThirdPartyClaimant.contactDetailsEnc — see
 * encrypted-fields.ts for the field map and the entity-level helpers built
 * on top of this service.
 *
 * AES-256-GCM, random 12-byte IV per call, auth tag appended so tampering
 * is detected on decrypt rather than silently accepted. Ciphertext is
 * `keyId:iv:authTag:ciphertext` (base64) — the embedded key id is what
 * makes key rotation possible: a value encrypted under a retired key still
 * decrypts as long as KeyRegistryService still knows that id.
 *
 * Every call logs a key-use AuditLogEntry (centralized key management —
 * "logging of every key use") recording which key/purpose/field/operation
 * was involved, never the plaintext or ciphertext itself.
 */
@Injectable()
export class EncryptionService {
  constructor(
    private readonly keys: KeyRegistryService,
    private readonly audit: AuditService,
  ) {}

  async encrypt(
    purpose: EncryptionPurpose,
    plaintext: string,
    ctx: KeyUseContext,
  ): Promise<string> {
    const { keyId, key } = this.keys.getActiveKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    const encoded = [
      keyId,
      iv.toString('base64'),
      authTag.toString('base64'),
      ciphertext.toString('base64'),
    ].join(':');
    await this.logKeyUse('encrypt', keyId, purpose, ctx);
    return encoded;
  }

  /** Reverses {@link encrypt}. Throws if the value was tampered with, is
   * malformed, or names a key id this process no longer holds. */
  async decrypt(
    purpose: EncryptionPurpose,
    encoded: string,
    ctx: KeyUseContext,
  ): Promise<string> {
    const { keyId, plaintext } = this.open(encoded);
    await this.logKeyUse('decrypt', keyId, purpose, ctx);
    return plaintext;
  }

  private open(encoded: string): { keyId: string; plaintext: string } {
    const [keyId, ivB64, authTagB64, ciphertextB64] = encoded.split(':');
    if (!keyId || !ivB64 || !authTagB64 || !ciphertextB64) {
      throw new Error('Malformed encrypted field value');
    }
    const key = this.keys.getKey(keyId);
    const decipher = createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(ivB64, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(authTagB64, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, 'base64')),
      decipher.final(),
    ]);
    return { keyId, plaintext: plaintext.toString('utf8') };
  }

  /** A stored FILE: iv(12) + tag(16) + ciphertext, with the key id kept beside it by the caller. */
  /**
   * Several short values for ONE screen, with one key-use row for the lot. For a page of search results
   * only: a caller opening a record uses `decrypt`, whose row names that record.
   */
  async decryptMany(
    purpose: EncryptionPurpose,
    encoded: readonly (string | null)[],
    ctx: KeyUseContext,
  ): Promise<(string | null)[]> {
    const out: (string | null)[] = [];
    let keyId: string | null = null;
    for (const value of encoded) {
      if (value === null) {
        out.push(null);
        continue;
      }
      const opened = this.open(value);
      keyId = opened.keyId;
      out.push(opened.plaintext);
    }
    if (keyId !== null) await this.logKeyUse('decrypt', keyId, purpose, ctx);
    return out;
  }

  async encryptBytes(
    purpose: EncryptionPurpose,
    plain: Buffer,
    ctx: KeyUseContext,
  ): Promise<{ keyId: string; bytes: Buffer }> {
    const { keyId, key } = this.keys.getActiveKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    await this.logKeyUse('encrypt', keyId, purpose, ctx);
    return {
      keyId,
      bytes: Buffer.concat([iv, cipher.getAuthTag(), ciphertext]),
    };
  }

  /** Reverses {@link encryptBytes}. Throws if one byte of it was changed. */
  async decryptBytes(
    purpose: EncryptionPurpose,
    stored: { keyId: string; bytes: Buffer },
    ctx: KeyUseContext,
  ): Promise<Buffer> {
    const decipher = createDecipheriv(
      ALGORITHM,
      this.keys.getKey(stored.keyId),
      stored.bytes.subarray(0, 12),
    );
    decipher.setAuthTag(stored.bytes.subarray(12, 28));
    const plain = Buffer.concat([
      decipher.update(stored.bytes.subarray(28)),
      decipher.final(),
    ]);
    await this.logKeyUse('decrypt', stored.keyId, purpose, ctx);
    return plain;
  }

  private async logKeyUse(
    operation: 'encrypt' | 'decrypt',
    keyId: string,
    purpose: EncryptionPurpose,
    ctx: KeyUseContext,
  ): Promise<void> {
    await this.audit.record({
      userId: ctx.userId,
      action: 'ENCRYPTION_KEY_USED',
      entityType: ctx.entityType,
      entityId: ctx.entityId,
      afterValue: { keyId, purpose, field: ctx.field, operation },
      // A decrypt is a read of Highly Confidential/Confidential data —
      // Part 10.3 requires those specifically flagged, not just logged.
      isSensitiveDataAccess: operation === 'decrypt',
    });
  }
}
