import { beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import {
  decryptEntityFields,
  encryptEntityFields,
  ENCRYPTED_FIELDS,
} from './encrypted-fields';
import { EncryptionService } from './encryption.service';
import { KeyRegistryService } from './key-registry.service';
import type { AuditService } from '../audit/audit.service';

const ctx = { userId: 'user-1', entityType: 'Customer', entityId: 'c-1' };

function buildEncryption(): EncryptionService {
  process.env.PII_ENCRYPTION_KEYS = `v1:${randomBytes(32).toString('base64')}`;
  process.env.PII_ENCRYPTION_ACTIVE_KEY_ID = 'v1';
  const audit = {
    record: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuditService;
  return new EncryptionService(new KeyRegistryService(), audit);
}

describe('ENCRYPTED_FIELDS — the exact Part 10.2 field map', () => {
  it('covers exactly the entities and fields it is meant to, and nothing else', () => {
    // Exact equality on purpose: this map is deliberately hand-kept rather than
    // derived from the Prisma DMMF, so a new `-- ENCRYPT` field has to be added
    // HERE too — and this assertion is what makes that a reviewed change
    // instead of something that silently starts, or fails to start, encrypting.
    //
    // The five A.3 entities, plus OrganizationEmailIntegration added by
    // multi-tenancy Phase 3 step 11 (Part I §6): not personal data, but the
    // same treatment, because it is the credential that sends mail as a real
    // company.
    //
    // And CustomerIdentifierCorrection (§ 3.14): the BEFORE and AFTER values of a corrected screening
    // identifier. The AMLU requires the prior value retained — "keep the verification mechanism and
    // actions taken … in internal records" — and a corrected national ID kept in the clear in a second
    // table would defeat `Customer.nationalIdEnc`. Encrypting it satisfies the retention requirement and
    // `sensitive-data-handling.md` together rather than trading one against the other.
    expect(ENCRYPTED_FIELDS).toEqual({
      // Module 3 — the passport number gets the national number's treatment, on all three.
      Customer: [
        'nationalIdEnc',
        'passportNumberEnc',
        'contactPhoneEnc',
        'contactEmailEnc',
      ],
      CustomerIdentifierCorrection: ['beforeValueEnc', 'afterValueEnc'],
      UltimateBeneficialOwner: ['nationalIdEnc', 'passportNumberEnc'],
      /*
       * MESSAGE 74 ROW 1 — the onboarding wizard's half-filled form, so «each step saved as she
       * goes» does not mean an unencrypted copy of everything the two rows above keep encrypted.
       *
       * ⚠️ ONE COLUMN FOR THE WHOLE PAYLOAD, which is stronger here than mirroring `Customer`'s
       * three: this register encrypts COLUMNS, and a draft's nested UBO array is not one — so the
       * mirrored shape would leave every beneficial owner's national ID in the clear INSIDE the
       * Json beside the three that were encrypted.
       *
       * ⚠️ AND THIS PIN IS WHAT CAUGHT IT. The addition was made in `encrypted-fields.ts` and this
       * exact-equality assertion refused the branch until it was declared here too, which is the
       * reviewed-change property the comment above promises.
       */
      CustomerOnboardingDraft: ['payloadEnc'],
      // Module 0-ب item (d). The office's own IBAN, encrypted for the same reason a national
      // ID is: an account identifier in the clear is directly actionable by anyone who reads
      // the row or a backup of it. This spec pins the map by EXACT EQUALITY on purpose, so a
      // new encrypted field is a REVIEWED change rather than one that silently starts — or
      // silently fails to start — encrypting.
      Organization: ['ibanEnc'],
      InsuredPerson: ['nationalIdEnc', 'passportNumberEnc'],
      CustomerDisability: ['payloadEnc'],
      LegacyImportIssue: ['rowDataEnc'],
      Employee: ['nationalIdEnc'],
      ThirdPartyClaimant: ['contactDetailsEnc'],
      OrganizationEmailIntegration: ['oauthRefreshTokenEnc'],
      // Module 8 item 1 — the trust account's IBAN; the screen shows its last four characters.
      TrustAccount: ['ibanEnc'],
      // Module 17 — a statement is a picture of the customer's money, kept as it was given to him.
      CustomerStatement: ['contentEnc'],
    });
  });
});

describe('encryptEntityFields / decryptEntityFields', () => {
  let encryption: EncryptionService;

  beforeEach(() => {
    encryption = buildEncryption();
  });

  it('encrypts every flagged field on Customer and decrypts back to the originals', async () => {
    const customer = {
      id: 'c-1',
      legalName: 'Ahmad Ltd',
      nationalIdEnc: '9987654321',
      contactPhoneEnc: '+962791234567',
      contactEmailEnc: 'ahmad@example.com',
    };

    const encrypted = await encryptEntityFields(
      encryption,
      'Customer',
      customer,
      ctx,
    );
    expect(encrypted.legalName).toBe('Ahmad Ltd'); // untouched, not flagged
    expect(encrypted.nationalIdEnc).not.toBe(customer.nationalIdEnc);
    expect(encrypted.contactPhoneEnc).not.toBe(customer.contactPhoneEnc);
    expect(encrypted.contactEmailEnc).not.toBe(customer.contactEmailEnc);

    const decrypted = await decryptEntityFields(
      encryption,
      'Customer',
      encrypted,
      ctx,
    );
    expect(decrypted).toEqual(customer);
  });

  it('leaves null/undefined/empty optional fields alone instead of encrypting them', async () => {
    const insuredPerson = {
      id: 'ip-1',
      fullName: 'Sara',
      nationalIdEnc: null as string | null,
    };
    const encrypted = await encryptEntityFields(
      encryption,
      'InsuredPerson',
      insuredPerson,
      ctx,
    );
    expect(encrypted.nationalIdEnc).toBeNull();
  });

  it('applies to UltimateBeneficialOwner.nationalIdEnc', async () => {
    const ubo = { id: 'ubo-1', fullName: 'Owner', nationalIdEnc: '112233' };
    const encrypted = await encryptEntityFields(
      encryption,
      'UltimateBeneficialOwner',
      ubo,
      ctx,
    );
    expect(encrypted.nationalIdEnc).not.toBe('112233');
    const decrypted = await decryptEntityFields(
      encryption,
      'UltimateBeneficialOwner',
      encrypted,
      ctx,
    );
    expect(decrypted.nationalIdEnc).toBe('112233');
  });

  it('applies to Employee.nationalIdEnc', async () => {
    const employee = { id: 'e-1', fullName: 'Employee', nationalIdEnc: '5544' };
    const encrypted = await encryptEntityFields(
      encryption,
      'Employee',
      employee,
      ctx,
    );
    expect(encrypted.nationalIdEnc).not.toBe('5544');
  });

  it('applies to ThirdPartyClaimant.contactDetailsEnc', async () => {
    const claimant = {
      id: 't-1',
      fullName: 'Third Party',
      contactDetailsEnc: 'phone: 0791112222',
    };
    const encrypted = await encryptEntityFields(
      encryption,
      'ThirdPartyClaimant',
      claimant,
      ctx,
    );
    expect(encrypted.contactDetailsEnc).not.toBe(claimant.contactDetailsEnc);
    const decrypted = await decryptEntityFields(
      encryption,
      'ThirdPartyClaimant',
      encrypted,
      ctx,
    );
    expect(decrypted.contactDetailsEnc).toBe(claimant.contactDetailsEnc);
  });
});
