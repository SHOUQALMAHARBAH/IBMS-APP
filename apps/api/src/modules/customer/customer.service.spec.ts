import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DEFAULT_PAGE_SIZE } from '../../common/pagination';
import { CustomerService } from './customer.service';
import type { CustomerRepository } from '../../repositories/customer.repository';
import type { ProspectRepository } from '../../repositories/prospect.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { PaperService } from '../paper/paper.service';
import type { AuditService } from '../audit/audit.service';
import type { EncryptionService } from '../security/encryption.service';
import type { SensitiveFieldRevealService } from '../security/sensitive-field-reveal.service';
import type { DuplicateNameWarningRepository } from '../../repositories/duplicate-name-warning.repository';
import type { KycRecordRepository } from '../../repositories/kyc-record.repository';
import type { IdentityDocumentKeyService } from '../security/identity-document-key.service';
import type { CountryRepository } from '../../repositories/country.repository';
import type { ScreeningService } from './screening.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateCustomerDto } from './dto/create-customer.dto';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

function makeUser(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sales-1',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 'session-1',
    ...overrides,
  });
}

function makeDeps() {
  const create = vi.fn().mockImplementation((input: { id: string }) =>
    Promise.resolve({
      status: 'PENDING_KYC',
      classification: 'CONFIDENTIAL',
      ...input,
    }),
  );
  const findById = vi.fn();
  const findMany = vi.fn().mockResolvedValue([]);
  // list() runs the page read and its count together, so the mock needs both.
  const countMany = vi.fn().mockResolvedValue(0);
  const createUbo = vi
    .fn()
    .mockImplementation((input) => Promise.resolve({ ...input }));
  const findUbosByCustomerId = vi.fn().mockResolvedValue([]);
  const paperKindsOf = vi.fn().mockResolvedValue([]);
  // THE PRE-CHECKS. Default to "no collision" — the duplicate paths are asserted end to end in
  // `duplicate-name-warning.e2e-spec.ts`, against the real indexes, because a unit test over a mocked
  // collision proves the mock. What matters here is that every OTHER test is not changed by them.
  const findUboByCanonicalPersonName = vi.fn().mockResolvedValue(null);
  const findCanonicalCollision = vi.fn().mockResolvedValue(null);
  const createDocument = vi
    .fn()
    .mockImplementation((input) => Promise.resolve({ id: 'doc-1', ...input }));
  const findDocumentsByCustomerId = vi.fn().mockResolvedValue([]);
  /*
   * OWNER DECISION 167/8 — the onboarding-consent flag.
   *
   * DEFAULTED TO FALSE, which is the honest default and also the measured one: dev holds 697 ACTIVE
   * customers and 0 with a granted KYC_AML consent, so «no onboarding consent» is the state every
   * real customer file is in today. The tests that are about the FLAG override it.
   */
  const hasOnboardingConsent = vi.fn().mockResolvedValue(false);
  // Module 3 — nobody else holds the passport unless a test says so.
  const findByPassport = vi.fn().mockResolvedValue(null);
  const findByNationalNumber = vi.fn().mockResolvedValue(null);
  const findUboByPassport = vi.fn().mockResolvedValue(null);
  const findLegalForm = vi.fn().mockResolvedValue({ nameAr: 'شركة تضامن' });
  const customers = {
    hasOnboardingConsent,
    create,
    findById,
    findMany,
    countMany,
    createUbo,
    findUbosByCustomerId,
    paperKindsOf,
    findUboByCanonicalPersonName,
    findCanonicalCollision,
    createDocument,
    findDocumentsByCustomerId,
    findByPassport,
    findByNationalNumber,
    findLegalForm,
    findUboByPassport,
    latestKycStatusFor: () => Promise.resolve(new Map<string, string>()),
  } as unknown as CustomerRepository;

  const findProspectById = vi.fn();
  // OWNER DECISION 242/1 — whether the lead a prospect file was opened for was erased.
  const leadWasErased = vi.fn().mockResolvedValue(false);
  const prospects = {
    findById: findProspectById,
    leadWasErased,
  } as unknown as ProspectRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  // Deterministic reversible "encryption" for assertions — real
  // EncryptionService/KeyRegistryService are exercised by their own specs.
  const encrypt = vi
    .fn()
    .mockImplementation((_purpose: string, plaintext: string) =>
      Promise.resolve(`enc:${plaintext}`),
    );
  const decrypt = vi
    .fn()
    .mockImplementation((_purpose: string, encoded: string) =>
      Promise.resolve(encoded.replace(/^enc:/, '')),
    );
  const encryption = { encrypt, decrypt } as unknown as EncryptionService;

  const mask = vi.fn().mockImplementation((value: string) => `masked:${value}`);
  const revealFn = vi.fn().mockResolvedValue('plaintext-value');
  const reveal = {
    mask,
    reveal: revealFn,
  } as unknown as SensitiveFieldRevealService;

  // LAYER 1's record. A double rather than `undefined`: `create()` writes a warning row whenever the
  // body carries an answer, and a missing collaborator would make every such test fail on a TypeError
  // instead of on the behaviour it is about.
  const recordWarning = vi.fn().mockResolvedValue({ id: 'warning-1' });
  const duplicateWarnings = {
    record: recordWarning,
  } as unknown as DuplicateNameWarningRepository;

  // THE IDENTIFIER-CORRECTION COLLABORATORS (the owner's 2026-10-28 strike).
  //
  // Doubles rather than `undefined`, and the default is NO KYC FILE — which is the commonest real
  // state by a wide margin: measured, dev holds 1,538 customers and 2 KYC records. A correction on a
  // customer with no file re-screens nothing, so every pre-existing test in this file is unaffected,
  // and a test that wants the re-screen says so by pointing `findLatestByCustomerId` at a file.
  const findLatestKyc = vi.fn().mockResolvedValue(null);
  const findScreeningResults = vi.fn().mockResolvedValue([]);
  const kycRecords = {
    findLatestByCustomerId: findLatestKyc,
    findScreeningResultsByKycRecordId: findScreeningResults,
  } as unknown as KycRecordRepository;
  const screeningRun = vi
    .fn()
    .mockResolvedValue({ results: [{ id: 'screening-new' }] });
  const screening = {
    run: screeningRun,
  } as unknown as ScreeningService;
  /* Contents §ج row ٢٠ — the nationality's Arabic country name. Returns a REAL name by default
     (not null), so an assertion that the view carries it is non-vacuous; the measured-empty case
     has its own test, which points this at null. */
  const countryNameAr = vi.fn().mockResolvedValue('الأردن');
  const countryExists = vi.fn().mockResolvedValue(true);
  const countries = {
    nameArForCode: countryNameAr,
    exists: countryExists,
    stoppedAmong: vi.fn().mockResolvedValue([]),
    namesArForCodes: () => Promise.resolve(new Map([['JO', 'الأردن']])),
  } as unknown as CountryRepository;

  return {
    service: new CustomerService(
      customers,
      prospects,
      audit,
      encryption,
      reveal,
      duplicateWarnings,
      /*
       * Owner decision 183 ruling 2 — the responsible employee's NAME on the customer list.
       * ⚠️ `displayNamesForUserIds` returns a MAP, and a stub returning undefined would make
       * `ownerNames.get(...)` throw inside `list()` — which reads as a product defect. An empty
       * Map is the honest default: every row's `ownerName` is then null, which is the real state
       * for a deactivated owner.
       */
      {
        displayNamesForUserIds: () =>
          Promise.resolve(new Map<string, string>()),
      } as unknown as UserRepository,
      kycRecords,
      screening,
      countries,
      {
        forStorage: (n: string) => `k1:${n}`,
        forLookup: (n: string) => [`k1:${n}`],
        nationalNumberForStorage: (n: string) => `n1:${n}`,
        nationalNumberForLookup: (n: string) => [`n1:${n}`],
      } as unknown as IdentityDocumentKeyService,
      {} as unknown as PaperService,
    ),
    mocks: {
      findLatestKyc,
      findScreeningResults,
      screeningRun,
      countryNameAr,
      create,
      findById,
      findMany,
      countMany,
      createUbo,
      findUbosByCustomerId,
      findUboByCanonicalPersonName,
      findCanonicalCollision,
      createDocument,
      findDocumentsByCustomerId,
      hasOnboardingConsent,
      findByPassport,
      findByNationalNumber,
      findUboByPassport,
      findLegalForm,
      countryExists,
      findProspectById,
      leadWasErased,
      record,
      recordWarning,
      encrypt,
      decrypt,
      mask,
      revealFn,
    },
  };
}

const INDIVIDUAL_DTO: CreateCustomerDto = {
  customerType: 'INDIVIDUAL',
  givenName: 'Ahmad',
  familyName: 'Test',
  nationalId: '9901012345',
  dateOfBirth: '1990-01-01',
  nationality: 'JO',
  contactPhone: '+962-7-9000-0000',
  contactEmail: 'ahmad@example.test',
  languagePreference: 'AR',
};

describe('CustomerService', () => {
  describe('create', () => {
    it('encrypts the three -- ENCRYPT fields before persisting, never the raw plaintext', async () => {
      const { service, mocks } = makeDeps();

      const customer = await service.create(INDIVIDUAL_DTO, makeUser());

      expect(mocks.encrypt).toHaveBeenCalledTimes(3);
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({
          nationalIdEnc: 'enc:9901012345',
          contactPhoneEnc: 'enc:+962-7-9000-0000',
          contactEmailEnc: 'enc:ahmad@example.test',
          ownerUserId: 'sales-1',
        }),
      );
      expect(customer.ownerUserId).toBe('sales-1');
      expect(mocks.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'Customer' }),
      );

      // The response itself must be masked, the same as get() — never the
      // bare row with its raw ciphertext fields.
      expect(customer).not.toHaveProperty('nationalIdEnc');
      expect(customer).not.toHaveProperty('contactPhoneEnc');
      expect(customer).not.toHaveProperty('contactEmailEnc');
      expect(customer.nationalId).toBe('masked:9901012345');
    });

    it("throws NotFoundException for another officer's prospectId, without creating a Customer", async () => {
      const { service, mocks } = makeDeps();
      mocks.findProspectById.mockResolvedValue({
        id: 'prospect-1',
        salesOwnerUserId: 'sales-2',
      });

      await expect(
        service.create(
          { ...INDIVIDUAL_DTO, prospectId: 'prospect-1' },
          makeUser(),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('creates from an owned prospectId', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProspectById.mockResolvedValue({
        id: 'prospect-1',
        salesOwnerUserId: 'sales-1',
      });

      await service.create(
        { ...INDIVIDUAL_DTO, prospectId: 'prospect-1' },
        makeUser(),
      );

      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ prospectId: 'prospect-1' }),
      );
    });

    it('refuses by name a prospect file whose lead was erased, and writes nothing (owner decision 242/1)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProspectById.mockResolvedValue({
        id: 'prospect-1',
        salesOwnerUserId: 'sales-1',
      });
      mocks.leadWasErased.mockResolvedValue(true);

      await expect(
        service.create(
          { ...INDIVIDUAL_DTO, prospectId: 'prospect-1' },
          makeUser(),
        ),
      ).rejects.toMatchObject({
        response: { code: 'PROSPECT_OF_AN_ERASED_LEAD' },
      });
      expect(mocks.create).not.toHaveBeenCalled();
    });

    it('gives the same refusal when the lead was erased between the read and the write, whatever the database said', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProspectById.mockResolvedValue({
        id: 'prospect-1',
        salesOwnerUserId: 'sales-1',
      });
      // Alive when it was read, erased by the time the database refused the row.
      mocks.leadWasErased
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(true);
      mocks.create.mockRejectedValue(new Error('refused by the database'));

      await expect(
        service.create(
          { ...INDIVIDUAL_DTO, prospectId: 'prospect-1' },
          makeUser(),
        ),
      ).rejects.toMatchObject({
        response: { code: 'PROSPECT_OF_AN_ERASED_LEAD' },
      });
    });

    it('leaves a failed write as it was when the lead is alive', async () => {
      const { service, mocks } = makeDeps();
      mocks.findProspectById.mockResolvedValue({
        id: 'prospect-1',
        salesOwnerUserId: 'sales-1',
      });
      mocks.create.mockRejectedValue(new Error('refused by the database'));

      await expect(
        service.create(
          { ...INDIVIDUAL_DTO, prospectId: 'prospect-1' },
          makeUser(),
        ),
      ).rejects.toThrow('refused by the database');
    });
  });

  describe('list', () => {
    it('forces a Sales Officer to their own book of customers', async () => {
      const { service, mocks } = makeDeps();

      await service.list(
        { ownerUserId: 'sales-2' },
        makeUser({ id: 'sales-1' }),
      );

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: 'sales-1' }),
        // The page window is now part of the call — an unwindowed list read
        // is the bug this endpoint was paginated to remove.
        expect.objectContaining({ take: DEFAULT_PAGE_SIZE, skip: 0 }),
      );
    });

    it('lets a Compliance Officer see every owner', async () => {
      const { service, mocks } = makeDeps();

      await service.list(
        { ownerUserId: 'sales-2' },
        makeUser({ id: 'compliance-1', roles: ['COMPLIANCE_OFFICER'] }),
      );

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ ownerUserId: 'sales-2' }),
        expect.objectContaining({ take: DEFAULT_PAGE_SIZE, skip: 0 }),
      );
    });

    it('never returns the raw encrypted fields, and never decrypts them either', async () => {
      const { service, mocks } = makeDeps();
      mocks.findMany.mockResolvedValue([
        {
          id: 'cust-1',
          ownerUserId: 'sales-1',
          nationalIdEnc: 'enc:9901012345',
          contactPhoneEnc: 'enc:+962-7-9000-0000',
          contactEmailEnc: 'enc:ahmad@example.test',
          ubos: [],
          seniorManagementNames: [],
        },
      ]);

      const { items } = await service.list({}, makeUser({ id: 'sales-1' }));
      const [customer] = items;

      expect(customer).not.toHaveProperty('nationalIdEnc');
      expect(customer).not.toHaveProperty('contactPhoneEnc');
      expect(customer).not.toHaveProperty('contactEmailEnc');
      expect(mocks.decrypt).not.toHaveBeenCalled();
    });
  });

  describe('owner decision 167/8 — the onboarding-consent flag', () => {
    const OWNED = {
      id: 'cust-1',
      ownerUserId: 'sales-1',
      customerType: 'INDIVIDUAL',
      status: 'ACTIVE',
      nationality: 'JO',
    };

    it('travels on the customer the file reads, and is FALSE when none is on record', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue(OWNED);
      mocks.hasOnboardingConsent.mockResolvedValue(false);

      const view = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(view.hasOnboardingConsent).toBe(false);
      // Asked about THIS customer, not about something else that happens to be false.
      expect(mocks.hasOnboardingConsent).toHaveBeenCalledWith('cust-1');
    });

    it('and TRUE when one is — the direction a constant would not satisfy', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue(OWNED);
      mocks.hasOnboardingConsent.mockResolvedValue(true);

      const view = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(view.hasOnboardingConsent).toBe(true);
    });

    it('⛔ and it reaches `create()`s response too, because `toMasked` is the one builder', async () => {
      /*
       * The reason the resolve lives at the top of `toMasked` rather than inside `get()`. A flag on
       * one response and not the other is the state that method's own comment exists about: the
       * officer who has just created a customer lands on the file, and a missing field would make
       * the warning absent on exactly that visit.
       */
      const { service, mocks } = makeDeps();
      mocks.hasOnboardingConsent.mockResolvedValue(false);

      const created = await service.create(INDIVIDUAL_DTO, makeUser());

      expect(created).toHaveProperty('hasOnboardingConsent', false);
    });

    it('⛔ and it is a BOOLEAN, not the consent records', async () => {
      // `GET /consent-records` is `consent.manage`'s, and four holders of `customer.360-view.read`
      // do not have it. Putting the rows here would widen what those four read about a customer's
      // consents, on a field added for a warning.
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue(OWNED);
      mocks.hasOnboardingConsent.mockResolvedValue(true);

      const view = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(typeof view.hasOnboardingConsent).toBe('boolean');
      expect(view).not.toHaveProperty('consentRecords');
      expect(view).not.toHaveProperty('consents');
    });
  });

  describe('get', () => {
    /**
     * 🔴 CONTENTS §ج ROW ٢٠ — THE NATIONALITY'S ARABIC COUNTRY NAME TRAVELS WITH THE RECORD.
     *
     * The customer file printed «JO» on a screen whose other half is Arabic. The screen cannot
     * resolve it: `GET /reference-data` is gated on `provider.office.register`, a PROVIDER
     * capability that no customer-file reader holds, and ⛔ widening that gate to make a screen
     * work is not available.
     */
    it('contents §ج row ٢٠ — resolves the nationality to its Arabic country name', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        customerType: 'INDIVIDUAL',
        nationality: 'JO',
      });

      const view = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(mocks.countryNameAr).toHaveBeenCalledWith('JO');
      expect(view.nationalityNameAr).toBe('الأردن');
      // ⛔ And the stored CODE is still sent beside it: the screen falls back to it, and an edit
      // form has to seed its input from the code rather than from a translated name.
      expect(view.nationality).toBe('JO');
    });

    /**
     * ⚠️ AND A CODE THE REFERENCE TABLE DOES NOT CARRY IS AN EMPTY CELL, NOT A BLANK FIELD.
     *
     * Measured 2026-11-25: the provider's `Country` table holds ONE row (`JO`), while
     * `nationality` is a free two-letter code typed into a text input with no picker. So this is
     * the COMMON case rather than an edge, and `null` is what makes the screen show the stored
     * code — ⛔ an empty string would render as nothing at all, which is decision 148's defect.
     */
    it('contents §ج row ٢٠ — sends null for a code the reference table does not carry', async () => {
      const { service, mocks } = makeDeps();
      mocks.countryNameAr.mockResolvedValue(null);
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        customerType: 'INDIVIDUAL',
        nationality: 'FR',
      });

      const view = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(view.nationalityNameAr).toBeNull();
      expect(view.nationality).toBe('FR');
    });

    it("hides another officer's customer behind NotFoundException", async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });

      await expect(
        service.get('cust-1', makeUser({ id: 'sales-1' })),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns masked (not raw) sensitive fields, decrypted only for display', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        nationalIdEnc: 'enc:9901012345',
        contactPhoneEnc: 'enc:+962-7-9000-0000',
        contactEmailEnc: 'enc:ahmad@example.test',
        seniorManagementNames: [],
      });

      const profile = await service.get('cust-1', makeUser({ id: 'sales-1' }));

      expect(profile).not.toHaveProperty('nationalIdEnc');
      expect(profile.nationalId).toBe('masked:9901012345');
      expect(mocks.decrypt).toHaveBeenCalledTimes(3);
    });

    it('lets an External Auditor read any customer, read-only', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
        seniorManagementNames: [],
      });

      const profile = await service.get(
        'cust-1',
        makeUser({ id: 'auditor-1', roles: ['EXTERNAL_AUDITOR'] }),
      );
      expect(profile.id).toBe('cust-1');
    });
  });

  describe('revealField', () => {
    // Phase 3 split `customer.national-id.reveal` out of `customer.360-view.read`.
    // These first two exercise delegation and the missing-value path, so their
    // actor is Compliance — the role that holds the reveal. The gate itself is
    // the two tests after them.
    it('requires a written reason via SensitiveFieldRevealService.reveal (delegated, not re-implemented)', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        nationalIdEnc: 'enc:9901012345',
      });

      const result = await service.revealField(
        'cust-1',
        {
          field: 'nationalId',
          reason: 'verifying against a photo ID on a call',
        },
        makeUser({ id: 'compliance-1', roles: ['COMPLIANCE_OFFICER'] }),
      );

      expect(mocks.revealFn).toHaveBeenCalledWith(
        expect.objectContaining({
          field: 'nationalId',
          encryptedValue: 'enc:9901012345',
          reason: 'verifying against a photo ID on a call',
        }),
      );
      expect(result.value).toBe('plaintext-value');
    });

    it('throws NotFoundException for a field with no value set', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        nationalIdEnc: null,
      });

      await expect(
        service.revealField(
          'cust-1',
          { field: 'nationalId', reason: 'verifying against a photo ID' },
          makeUser({ id: 'compliance-1', roles: ['COMPLIANCE_OFFICER'] }),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('refuses the national ID without customer.national-id.reveal, even to the owner', async () => {
      // Part 10.2. `customer.360-view.read` gated both reading the customer and
      // revealing their national identity number; five roles held it. The owner
      // reaching their own customer is the strongest case for the old behaviour
      // and it is still refused — the permission, not the ownership, is what
      // this field turns on.
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        nationalIdEnc: 'enc:9901012345',
      });

      await expect(
        service.revealField(
          'cust-1',
          { field: 'nationalId', reason: 'curious about the ID number' },
          makeUser({ id: 'sales-1' }),
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(
        mocks.revealFn,
        'a refused reveal must never reach the decryption service',
      ).not.toHaveBeenCalled();
    });

    it('still reveals the contact fields to the owner without that permission', async () => {
      // Why this split is per FIELD and not per route. The same endpoint reveals
      // a phone number, which a Sales/Relationship Officer needs for ordinary
      // work on a customer they own; gating the route to Compliance would have
      // stopped an officer phoning their own client.
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
        contactPhoneEnc: 'enc:+962-7-9111-2222',
      });

      const result = await service.revealField(
        'cust-1',
        { field: 'contactPhone', reason: 'returning the client a missed call' },
        makeUser({ id: 'sales-1' }),
      );
      expect(result.value).toBe('plaintext-value');
    });
  });

  describe('addUbo', () => {
    it("hides another officer's customer behind NotFoundException, same as get()", async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        customerType: 'CORPORATE',
        ownerUserId: 'sales-2',
      });

      await expect(
        service.addUbo(
          'cust-1',
          {
            givenName: 'Someone',
            familyName: 'Person',
            nationalId: '123',
            isPep: false,
          },
          makeUser({ id: 'sales-1' }),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.createUbo).not.toHaveBeenCalled();
    });

    it('lets a Compliance Officer add a UBO to a customer they do not own', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        customerType: 'CORPORATE',
        ownerUserId: 'sales-2',
      });

      await service.addUbo(
        'cust-1',
        {
          givenName: 'Someone',
          familyName: 'Person',
          nationalId: '9901012345',
          isPep: false,
        },
        makeUser({ id: 'compliance-1', roles: ['COMPLIANCE_OFFICER'] }),
      );

      expect(mocks.createUbo).toHaveBeenCalled();
    });

    it('rejects a UBO on an INDIVIDUAL customer', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        customerType: 'INDIVIDUAL',
        ownerUserId: 'sales-1',
      });

      await expect(
        service.addUbo(
          'cust-1',
          {
            givenName: 'Someone',
            familyName: 'Person',
            nationalId: '123',
            isPep: false,
          },
          makeUser({ id: 'sales-1' }),
        ),
      ).rejects.toThrow(UnprocessableEntityException);
      expect(mocks.createUbo).not.toHaveBeenCalled();
    });

    it('encrypts the UBO nationalId before persisting, and never returns the raw ciphertext', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        customerType: 'CORPORATE',
        ownerUserId: 'sales-1',
      });

      const ubo = await service.addUbo(
        'cust-1',
        {
          givenName: 'Someone',
          familyName: 'Person',
          nationalId: '9901012345',
          isPep: true,
        },
        makeUser({ id: 'sales-1' }),
      );

      expect(mocks.createUbo).toHaveBeenCalledWith(
        expect.objectContaining({
          nationalIdEnc: 'enc:9901012345',
          isPep: true,
        }),
      );
      expect(ubo).not.toHaveProperty('nationalIdEnc');
      expect(ubo.nationalId).toBe('masked:9901012345');
    });
  });

  describe('addDocument', () => {
    it("hides another officer's customer behind NotFoundException", async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-2',
      });

      await expect(
        service.addDocument(
          'cust-1',
          {
            classification: 'CONFIDENTIAL',
            paperId: 'paper-1',
            kind: 'OTHER',
          },
          makeUser({ id: 'sales-1' }),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(mocks.createDocument).not.toHaveBeenCalled();
    });

    it('always fixes category to CUSTOMER_PAPER, regardless of caller input', async () => {
      const { service, mocks } = makeDeps();
      mocks.findById.mockResolvedValue({
        id: 'cust-1',
        ownerUserId: 'sales-1',
      });

      const document = await service.addDocument(
        'cust-1',
        {
          classification: 'HIGHLY_CONFIDENTIAL',
          paperId: 'paper-1',
          kind: 'PASSPORT',
        },
        makeUser({ id: 'sales-1' }),
      );

      expect(mocks.createDocument).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'CUSTOMER_PAPER',
          customerPaperKind: 'PASSPORT',
        }),
      );
      expect(document.category).toBe('CUSTOMER_PAPER');
    });
  });
});
