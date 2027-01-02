import { workScope } from '../../common/work-cover';
import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
  Logger,
} from '@nestjs/common';
import {
  entityRuleOf,
  Prisma,
  type Customer,
  type CustomerPaperKind,
  type CustomerStatus,
  type CustomerType,
  type Document,
  type KycStatus,
  type UltimateBeneficialOwner,
} from '@ibms/db';
import {
  CustomerRepository,
  type CustomerFilter,
} from '../../repositories/customer.repository';
import { ProspectRepository } from '../../repositories/prospect.repository';
import { UserRepository } from '../../repositories/user.repository';

import { AuditService } from '../audit/audit.service';
import { EncryptionService } from '../security/encryption.service';
import { SensitiveFieldRevealService } from '../security/sensitive-field-reveal.service';
import { DuplicateNameWarningRepository } from '../../repositories/duplicate-name-warning.repository';
import { KycRecordRepository } from '../../repositories/kyc-record.repository';
import { CountryRepository } from '../../repositories/country.repository';
import { ScreeningService } from './screening.service';
import { duplicatePersonConflict } from '../../common/duplicate-person-conflict';
import {
  encryptEntityFields,
  decryptEntityFields,
} from '../security/encrypted-fields';
import {
  holdsLead,
  canReadAllCustomerOwners,
  answersDataRights,
  canReadCustomerFile,
  isCustomerVisibleTo,
} from '../../common/rbac-visibility.util';
import { composeFullName } from '../../common/person-name.util';
import { pageWindow, type Paginated } from '../../common/pagination';
import { PaperService, type OpenedPaper } from '../paper/paper.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateCustomerDto } from './dto/create-customer.dto';
import type { UpdateCustomerContactDto } from './dto/update-customer-contact.dto';
import type { CorrectCustomerIdentifiersDto } from './dto/correct-customer-identifiers.dto';
import type { ListCustomersQueryDto } from './dto/list-customers-query.dto';
import type { SearchCustomersDto } from './dto/search-customers.dto';
import type { CreateUboDto } from './dto/create-ubo.dto';
import type { CreateCustomerDocumentDto } from './dto/create-customer-document.dto';
import { showsTheNationalNumber } from './customer-paper-kind';
import { requireRevealReason } from '../security/reveal-reason';
import type { RevealFieldDto } from './dto/reveal-field.dto';
import { refusal } from '../../common/domain-refusal-codes';
import { IdentityDocumentKeyService } from '../security/identity-document-key.service';
import {
  isForeignNationality,
  isJordanianNationalNumber,
} from './dto/screening-identity.dto-parts';
import {
  incompleteFileWhere,
  missingFileFields,
  type MissingFileField,
} from './customer-completeness.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { refuseStopped } from '../../common/stopped-reference';

/** Part 10.2 — revealing a national ID is a separate decision from being able to
 *  open the customer's file, and only this field is behind it. See
 *  `revealField` for why the customer split is per-field where the employee one
 *  is per-route. Exported for the unit-test fixture that derives an actor's
 *  permissions from their roles. */
export const CUSTOMER_NATIONAL_ID_REVEAL = 'customer.national-id.reveal';

/**
 * The owner's condition 2 — a bounded number of results, never the whole set.
 *
 * Ten, against the employee search's twenty-five, and the smaller number is the point: this field
 * completes names as somebody types, so the list is read at a glance rather than scrolled. A result set
 * long enough to scroll is a page of the customer book, which is what the bound exists to refuse.
 *
 * `truncated` is reported on the audit row and to the screen, because a silently cut list reads as a
 * complete answer — "these are the only three customers called Ahmad" when there are forty.
 */
export const CUSTOMER_SEARCH_MAX_RESULTS = 10;

/**
 * How many same-name customers the create screen shows an officer.
 *
 * Bounded for the same reason the search is: a name shared by forty people is a list nobody reads, and
 * the officer needs enough to RECOGNISE the person rather than a complete census.
 */
export const DUPLICATE_NAME_MATCH_LIMIT = 5;

/**
 * What a narrow customer search returns. Narrower than a list row, on purpose.
 *
 * No contact fields, no screening discriminators, no owner. The two identifier columns are here because
 * they are what tells two companies of the same name apart, and they are the only customer identifiers
 * stored in the clear — the national ID is `nationalIdEnc` and is not reachable from a search at all.
 */
export interface CustomerSearchResultView {
  id: string;
  customerNumber: number;
  legalName: string;
  customerType: CustomerType;
  status: CustomerStatus;
  registrationNumber: string | null;
  taxRegistrationNumber: string | null;
  /** An individual's, for whoever may open his file. Null for a company and for anybody else. */
  birthYear: number | null;
  maskedIdentity: string | null;
}

/** Masked view of a Customer's own `-- ENCRYPT` fields for the profile
 * screen (Part 10.6 — masked-by-default, full reveal only via
 * SensitiveFieldRevealService.reveal()).
 *
 * `organizationId` is omitted alongside the encrypted columns, for a
 * different reason: it is multi-tenancy plumbing (spec §3.2), not customer
 * data. A user only ever reaches customers inside their own Organization, so
 * echoing the tenant id back tells the client nothing it does not already
 * know — and keeping it off the wire means this response shape is byte-for-
 * byte what it was before multi-tenancy, which is what Phase 1 requires. */
export interface MaskedCustomer extends Omit<
  Customer,
  | 'organizationId'
  | 'nationalIdEnc'
  | 'nationalIdKey'
  | 'nationalNumberSharedBefore'
  | 'passportNumberEnc'
  | 'passportNumberKey'
  | 'contactPhoneEnc'
  | 'contactEmailEnc'
  | 'capitalAmount'
  | 'noBeneficialOwnerReason'
  | 'noBeneficialOwnerReasonByUserId'
  | 'noBeneficialOwnerReasonAt'
> {
  /**
   * MODULE 12 leftovers (decision 234/2) — why this COMPANY has no recorded beneficial owner, with
   * who wrote it and when. Null when no reason was written. The writer travels as a NAME, never
   * as an id a screen could print.
   */
  noBeneficialOwner: {
    reason: string;
    recordedBy: string | null;
    recordedAt: Date | null;
  } | null;
  nationalId: string | null;
  passportNumber: string | null;
  /** Money crosses the wire as a string, three places. */
  capitalAmount: string | null;
  countryNameAr: string | null;
  legalFormNameAr: string | null;
  /** Module 3 — what this file still lacks before KYC approval, as field names. The same list the
   * approval refuses on (`customer-completeness.config.ts`). Empty means complete. */
  missingFields: MissingFileField[];
  contactPhone: string | null;
  contactEmail: string | null;
  /**
   * The nationality code's Arabic country name, or null when the provider's `Country` table does
   * not carry it — contents §ج row ٢٠.
   *
   * ⚠️ NULL IS THE COMMON CASE AND NOT AN ERROR: that table holds ONE row on dev (`JO`), while
   * `nationality` is a free two-letter code with no picker. The screen then shows the code it
   * stored, which is honest — no Arabic name is KNOWN for it. See `CountryRepository`.
   */
  nationalityNameAr: string | null;
  /**
   * 🔴 OWNER DECISION 167/8 — whether this customer has a granted, un-withdrawn ONBOARDING consent
   * (`KYC_AML`). The file shows a yellow WARNING when an ACTIVE customer has none.
   *
   * ⛔ A BOOLEAN, never the consent records: `GET /consent-records` is `consent.manage`'s, and the
   * customer file is `customer.360-view.read` — four of whose holders do not hold the first. A
   * screen that fetched the consents itself would show the warning to some readers and silently
   * not to others, which is worse than not showing it at all. It travels WITH the customer,
   * decision 170's own shape.
   *
   * ⚠️ MEASURED ON DEV 30 NOVEMBER 2026: 697 ACTIVE customers, 0 with a granted KYC_AML consent.
   * The warning fires on every active file in the demo, which is the warning working.
   */
  hasOnboardingConsent: boolean;
}

/** An owner as every route returns one: both identity numbers masked, no ciphertext, no fingerprint. */
export type MaskedUbo = Omit<
  UltimateBeneficialOwner,
  'nationalIdEnc' | 'passportNumberEnc' | 'passportNumberKey'
> & {
  nationalId: string | null;
  passportNumber: string | null;
  nationalityNameAr: string | null;
};

/** A Jordanian's number is ten digits. An unknown nationality is asked for the national number, so it
 * is held to the same rule. A number already on a record is never measured. */
export function assertTenDigits(
  nationalNumber: string | undefined,
  nationality: string | null | undefined,
): void {
  if (
    nationalNumber &&
    !isForeignNationality(nationality) &&
    !isJordanianNationalNumber(nationalNumber)
  ) {
    throw new UnprocessableEntityException(
      refusal(
        'NATIONAL_NUMBER_NOT_TEN_DIGITS',
        "A Jordanian's national number is ten digits.",
      ),
    );
  }
}

/** Process 3-4 (Customer Acquisition/Onboarding, Domain A). Every Customer
 * is owned by the Sales/Relationship Officer who created it, same ownership
 * shape as Lead/Prospect — `customer.360-view.read` additionally grants
 * Compliance/Auditor/Manager/Exec cross-owner visibility (they need to see
 * a customer to work its KYC file, not just their own pipeline). */
@Injectable()
export class CustomerService {
  private readonly logger = new Logger(CustomerService.name);

  constructor(
    private readonly customers: CustomerRepository,
    private readonly prospects: ProspectRepository,
    private readonly audit: AuditService,
    private readonly encryption: EncryptionService,
    private readonly reveal: SensitiveFieldRevealService,
    private readonly duplicateWarnings: DuplicateNameWarningRepository,
    /*
     * Owner decision 183 ruling 2 — the responsible employee's NAME on the list. A REPOSITORY, so
     * the house rule («share the repository, never the service») holds, and `UserRepository` is
     * already exported by `AuthModule`, which this module imports.
     */
    private readonly users: UserRepository,
    /**
     * Both added for `correctIdentifiers`, and both are WITHIN THIS MODULE — `ScreeningService` lives
     * in `modules/customer/` beside this file. This codebase shares repositories across modules and
     * never services, with the sole exception of a `@Global()` engine; neither half of that rule is
     * bent here.
     *
     * NO CYCLE, measured rather than assumed: `ScreeningService` injects five repositories plus
     * `SlaTimerService`, `ProviderScreeningService` and `AuditService`, and imports nothing from this
     * file — so `CustomerService -> ScreeningService` is a one-way edge and Nest resolves it without
     * a `forwardRef`.
     */
    private readonly kycRecords: KycRecordRepository,
    private readonly screening: ScreeningService,
    /** Contents §ج row ٢٠ — the nationality's Arabic country name, which the screen cannot
     *  resolve for itself: `GET /reference-data` is gated on `provider.office.register`. */
    private readonly countries: CountryRepository,
    /** Module 3 — the passport's keyed fingerprint. */
    private readonly documentKeys: IdentityDocumentKeyService,
    private readonly papers: PaperService,
  ) {}

  /**
   * A passport number as it is stored: the ciphertext and the fingerprint, together or not at all.
   */
  async sealPassport(
    passportNumber: string | undefined,
    context: { userId: string; entityType: string; entityId: string },
  ): Promise<{ passportNumberEnc?: string; passportNumberKey?: string }> {
    if (!passportNumber) return {};
    return {
      passportNumberEnc: await this.encryption.encrypt('pii', passportNumber, {
        ...context,
        field: 'passportNumberEnc',
      }),
      passportNumberKey: this.documentKeys.forStorage(passportNumber),
    };
  }

  /**
   * A national number as it is stored on a CUSTOMER: the ciphertext and the fingerprint together
   * (decision 234, question 1). An owner's or an insured person's number has no fingerprint — one
   * person may own two companies.
   */
  async sealNationalNumber(
    nationalNumber: string | undefined,
    context: { userId: string; entityType: string; entityId: string },
  ): Promise<{ nationalIdEnc?: string; nationalIdKey?: string }> {
    if (!nationalNumber) return {};
    return {
      nationalIdEnc: await this.encryption.encrypt('pii', nationalNumber, {
        ...context,
        field: 'nationalIdEnc',
      }),
      nationalIdKey: this.documentKeys.nationalNumberForStorage(nationalNumber),
    };
  }

  /** Decision 234: ten digits for a Jordanian, and one customer of the office per number. */
  async assertNationalNumber(
    nationalNumber: string | undefined,
    nationality: string | null | undefined,
    exceptCustomerId?: string,
  ): Promise<void> {
    if (!nationalNumber) return;
    assertTenDigits(nationalNumber, nationality);
    const holder = await this.customers.findByNationalNumber({
      nationalNumberKeys:
        this.documentKeys.nationalNumberForLookup(nationalNumber),
      exceptCustomerId,
    });
    if (holder) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_NATIONAL_NUMBER_ALREADY_RECORDED',
          `This national number is already recorded on another customer (${holder.id}).`,
          { name: holder.legalName },
        ),
      );
    }
  }

  /** The nationality and the country are chosen from the countries table; a code it does not carry
   * would print as two letters on every screen. */
  async assertCountriesKnown(
    codes: readonly (string | null | undefined)[],
    held: readonly (string | null)[] = [],
  ): Promise<void> {
    for (const code of codes) {
      if (code && !(await this.countries.exists(code))) {
        throw new UnprocessableEntityException(
          refusal(
            'COUNTRY_NOT_KNOWN',
            `Country code ${code} is not in the countries table.`,
          ),
        );
      }
    }
    refuseStopped(await this.countries.stoppedAmong(codes), held);
  }

  /** The same passport of the same nationality is the same person (module 3 item 2). The unique index
   * is the invariant; this is what lets the refusal name who already holds it. */
  async assertPassportFree(
    passportNumber: string | undefined,
    nationality: string | null | undefined,
    exceptCustomerId?: string,
  ): Promise<void> {
    if (!passportNumber || !nationality) return;
    const holder = await this.customers.findByPassport({
      nationality,
      passportKeys: this.documentKeys.forLookup(passportNumber),
      exceptCustomerId,
    });
    if (holder) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_PASSPORT_ALREADY_RECORDED',
          `This passport is already recorded on another customer (${holder.id}).`,
          { name: holder.legalName },
        ),
      );
    }
  }

  /** Decrypts and masks the four `-- ENCRYPT` fields for API responses —
   * the ONE place that builds a `MaskedCustomer`, called by both create()
   * and get() so a raw ciphertext value can never round-trip out of either
   * response by omission (see the code-review finding this fixed: create()
   * originally returned the bare Prisma `Customer` row, leaking
   * `nationalIdEnc` etc. verbatim — caught by customer.e2e-spec.ts).
   * EncryptionService.decrypt() itself logs an isSensitiveDataAccess audit
   * row per field, per call (Part 10.3). */
  private async toMasked(
    customer: Customer,
    actorUserId: string,
  ): Promise<MaskedCustomer> {
    // OWNER DECISION 167/8 — one COUNT, resolved here so every builder of a `MaskedCustomer`
    // carries it. `toMasked` is the ONE place this shape is built (create() and get() both go
    // through it), which is what stops the flag reaching one response and not the other.
    const hasOnboardingConsent = await this.customers.hasOnboardingConsent(
      customer.id,
    );
    const decrypted = await decryptEntityFields(
      this.encryption,
      'Customer',
      {
        nationalIdEnc: customer.nationalIdEnc,
        passportNumberEnc: customer.passportNumberEnc,
        contactPhoneEnc: customer.contactPhoneEnc,
        contactEmailEnc: customer.contactEmailEnc,
      },
      { userId: actorUserId, entityType: 'Customer', entityId: customer.id },
    );

    // An explicit field allow-list, not a destructure-and-strip: the raw
    // `-- ENCRYPT` columns must never round-trip into the response even
    // accidentally, so what IS returned is spelled out rather than
    // inferred from what was removed.
    return {
      id: customer.id,
      customerNumber: customer.customerNumber,
      blockedOn: customer.blockedOn,
      identityErasedAt: customer.identityErasedAt,
      prospectId: customer.prospectId,
      customerType: customer.customerType,
      entityKind: customer.entityKind,
      foundingInstrument: customer.foundingInstrument,
      registrationAuthority: customer.registrationAuthority,
      fundingSources: customer.fundingSources,
      authorizedSignatory: customer.authorizedSignatory,
      entityDescription: customer.entityDescription,
      legalName: customer.legalName,
      givenName: customer.givenName,
      fatherName: customer.fatherName,
      grandfatherName: customer.grandfatherName,
      familyName: customer.familyName,
      // Part B §11 — screening discriminators. Returned in the clear
      // deliberately (unlike the `-- ENCRYPT` columns above): they exist to be
      // compared against a sanctions/PEP list entry, and a reviewer working a
      // match needs to see them.
      dateOfBirth: customer.dateOfBirth,
      nationality: customer.nationality,
      registrationNumber: customer.registrationNumber,
      taxRegistrationNumber: customer.taxRegistrationNumber,
      registeredAddress: customer.registeredAddress,
      natureOfBusiness: customer.natureOfBusiness,
      languagePreference: customer.languagePreference,
      preferredContactChannel: customer.preferredContactChannel,
      status: customer.status,
      // Part III §7 — provenance travels with the record. A reader has to be
      // able to tell a LEGACY_IMPORT row from one that came through intake.
      source: customer.source,
      classification: customer.classification,
      ownerUserId: customer.ownerUserId,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
      placeOfBirth: customer.placeOfBirth,
      currentAddress: customer.currentAddress,
      permanentAddress: customer.permanentAddress,
      relationshipPurpose: customer.relationshipPurpose,
      country: customer.country,
      countryNameAr: await this.countries.nameArForCode(customer.country),
      legalFormCode: customer.legalFormCode,
      legalFormNameAr: customer.legalFormCode
        ? ((await this.customers.findLegalForm(customer.legalFormCode))
            ?.nameAr ?? null)
        : null,
      capitalAmount: customer.capitalAmount?.toFixed(3) ?? null,
      registrationDate: customer.registrationDate,
      establishmentNationalNumber: customer.establishmentNationalNumber,
      seniorManagementNames: customer.seniorManagementNames,
      noBeneficialOwner: customer.noBeneficialOwnerReason
        ? {
            reason: customer.noBeneficialOwnerReason,
            recordedBy: await this.users.displayNameForUserId(
              customer.noBeneficialOwnerReasonByUserId,
            ),
            recordedAt: customer.noBeneficialOwnerReasonAt,
          }
        : null,
      missingFields: missingFileFields(
        customer,
        customer.customerType === 'CORPORATE'
          ? await this.customers.findUbosByCustomerId(customer.id)
          : [],
        await this.customers.paperKindsOf(customer),
      ),
      nationalId: decrypted.nationalIdEnc
        ? this.reveal.mask(decrypted.nationalIdEnc)
        : null,
      passportNumber: decrypted.passportNumberEnc
        ? this.reveal.mask(decrypted.passportNumberEnc)
        : null,
      contactPhone: decrypted.contactPhoneEnc
        ? this.reveal.mask(decrypted.contactPhoneEnc)
        : null,
      contactEmail: decrypted.contactEmailEnc
        ? this.reveal.mask(decrypted.contactEmailEnc)
        : null,
      /*
       * Contents §ج row ٢٠ — resolved HERE, in the one place that builds this view, so the detail
       * route and `create()` cannot answer differently about one customer's nationality.
       *
       * ⛔ NOT added to `list()`'s own view, which is measured rather than skipped: no screen
       * renders a nationality from the list, and a per-row country lookup over a page of
       * customers is the N+1 shape message 51 §5 recorded for `displayNameForUserId`. If a list
       * ever needs it, it needs a BULK resolver, not this call in a loop.
       */
      nationalityNameAr: await this.countries.nameArForCode(
        customer.nationality,
      ),
      // OWNER DECISION 167/8 — resolved once at the top of this method, so it reaches BOTH
      // `create()`'s response and `get()`'s. See the field's own note on `MaskedCustomer`.
      hasOnboardingConsent,
    };
  }

  /**
   * LAYER 1: does a customer with this person's ORDERED canonical name already exist?
   *
   * Called by the create screen BEFORE it submits, so the officer is asked while they can still act on
   * the answer. Returns the matches rather than a boolean, because "a duplicate exists" gives somebody
   * nothing to judge and the judgement is the whole mechanism.
   *
   * INDIVIDUAL only. A company is keyed on its public registration number by a HARD unique index
   * (migration 20261107100000), so there is nothing to ask about — the write is simply refused, which
   * is the right behaviour for a key that cannot have two legitimate holders.
   */
  async checkDuplicateName(
    legalName: string,
    actor: AuthenticatedUser,
  ): Promise<{
    canonicalKey: string;
    matches: { id: string; legalName: string; status: string }[];
  }> {
    const trimmed = legalName.trim();
    if (trimmed === '') return { canonicalKey: '', matches: [] };
    const [canonicalKey, matches] = await Promise.all([
      this.customers.canonicalPersonKey(trimmed),
      this.customers.findByCanonicalPersonName(
        actor.organizationId,
        trimmed,
        DUPLICATE_NAME_MATCH_LIMIT,
      ),
    ]);
    return { canonicalKey, matches };
  }

  /**
   * Takes the ACTOR rather than a bare user id, as of 2026-10-02.
   *
   * The duplicate-registration-number pre-check needs the office, and `organizationId` is not derivable
   * from a user id without a second query. Every other write on this service already takes the actor;
   * `create` was the outlier because it predates them.
   */
  async create(
    dto: CreateCustomerDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedCustomer> {
    const actorUserId = actor.id;
    // ط١٧٨ — a customer made from the file of a colleague who is away is that colleague's.
    let ownerUserId = actorUserId;
    if (dto.prospectId) {
      const prospect = await this.prospects.findById(dto.prospectId);
      // Same ownership-hiding NotFoundException pattern as
      // ProspectService.convert() for a Lead — a response here can't be
      // used as an existence oracle for another officer's prospect id.
      if (
        !prospect ||
        !holdsLead(
          { id: prospect.leadId, ownerUserId: prospect.salesOwnerUserId },
          actor,
        )
      ) {
        throw new NotFoundException('Prospect not found');
      }
      ownerUserId = prospect.salesOwnerUserId;
      // OWNER DECISION 242/1 — a lead who was erased never becomes a customer through his old file.
      if (await this.prospects.leadWasErased(dto.prospectId)) {
        throw prospectOfAnErasedLead();
      }
    }

    // Belt-and-braces with CreateCustomerDto's CustomerTypeFieldCoherence
    // validator: never let a field from the *other* form reach the row (or,
    // for nationalId, the encryption pass) even if a future DTO change or a
    // caller bypassing validation slips one through. `nationalId` is the
    // one that matters most — a corporate record must never carry an
    // encrypted personal ID.
    const isIndividual = dto.customerType === 'INDIVIDUAL';
    // Part F item #4 — an individual's legalName is computed from the 4
    // national-ID-convention parts, never accepted directly (see
    // CustomerTypeFieldCoherence); a corporate customer keeps sending its
    // registered legal name as-is.
    const legalName = isIndividual
      ? composeFullName({
          givenName: dto.givenName!,
          fatherName: dto.fatherName,
          grandfatherName: dto.grandfatherName,
          familyName: dto.familyName!,
        })
      : dto.legalName!;

    /**
     * THE PRECISE 409 FOR A DUPLICATE REGISTRATION NUMBER, and it has to be a pre-check.
     *
     * `Customer_one_company_per_registration_number` already refuses this row — that index is the real
     * invariant per `race-safe-invariants.md` and this does not replace it. What a pre-check can do and
     * the index cannot is SAY WHICH COMPANY: measured, a P2002 arriving through the tenant-extended
     * client carries `target: null` and the message `Unique constraint failed on the (not available)`,
     * so from inside a service there is no way to tell this constraint from any other on the table.
     *
     * CORPORATE ONLY. The individual key is a WARNING rather than a refusal — two real people share a
     * name, and 7 of dev's 1,634 individuals collide on the ordered key — so an individual duplicate is
     * answered by the create screen's question (`checkDuplicateName`), not by a 409. A company's
     * registration number has exactly one holder, which is why that half is hard.
     *
     * Same pattern as `SlaPolicyService.createHoliday`: pre-check for the message, constraint for the
     * truth.
     */
    if (!isIndividual) {
      const collision = await this.customers.findCanonicalCollision(
        actor.organizationId,
        {
          customerType: 'CORPORATE',
          registrationNumber: dto.registrationNumber,
          entityKind: dto.entityKind,
        },
      );
      if (collision) {
        throw new ConflictException(
          refusal(
            'CUSTOMER_REGISTRATION_NUMBER_ALREADY_RECORDED',
            `A company with commercial registration number ${dto.registrationNumber} is already recorded in this office: ${collision.legalName}. Open that customer rather than creating a second record — a registration number identifies exactly one company.`,
            { name: collision.legalName },
          ),
        );
      }
    }

    await this.assertCountriesKnown([dto.nationality, dto.country]);
    if (isIndividual) {
      await this.assertNationalNumber(dto.nationalId, dto.nationality);
      await this.assertPassportFree(dto.passportNumber, dto.nationality);
    } else {
      await this.assertCompanyFields(dto);
    }

    const id = randomUUID();
    const sealedPassport = await this.sealPassport(
      isIndividual ? dto.passportNumber : undefined,
      { userId: actorUserId, entityType: 'Customer', entityId: id },
    );
    const sealedNationalNumber = await this.sealNationalNumber(
      isIndividual ? dto.nationalId : undefined,
      { userId: actorUserId, entityType: 'Customer', entityId: id },
    );
    const encrypted = await encryptEntityFields(
      this.encryption,
      'Customer',
      {
        contactPhoneEnc: dto.contactPhone,
        contactEmailEnc: dto.contactEmail,
      },
      { userId: actorUserId, entityType: 'Customer', entityId: id },
    );

    let customer: Customer;
    try {
      customer = await this.customers.create({
        id,
        prospectId: dto.prospectId,
        customerType: dto.customerType,
        legalName,
        givenName: isIndividual ? dto.givenName : undefined,
        fatherName: isIndividual ? dto.fatherName : undefined,
        grandfatherName: isIndividual ? dto.grandfatherName : undefined,
        familyName: isIndividual ? dto.familyName : undefined,
        registrationNumber: isIndividual ? undefined : dto.registrationNumber,
        // Part B §11 — screening discriminators. A company has no date of
        // birth of its own; its NATIONALITY is recorded since module 3.
        dateOfBirth: isIndividual ? parseDateOnly(dto.dateOfBirth) : undefined,
        nationality: dto.nationality,
        ...sealedNationalNumber,
        ...sealedPassport,
        placeOfBirth: isIndividual ? dto.placeOfBirth : undefined,
        currentAddress: isIndividual ? dto.currentAddress : undefined,
        permanentAddress: isIndividual ? dto.permanentAddress : undefined,
        relationshipPurpose: dto.relationshipPurpose,
        country: dto.country,
        legalFormCode: isIndividual ? undefined : dto.legalFormCode,
        capitalAmount:
          isIndividual || dto.capitalAmount === undefined
            ? undefined
            : new Prisma.Decimal(dto.capitalAmount),
        registrationDate: isIndividual
          ? undefined
          : parseDateOnly(dto.registrationDate),
        establishmentNationalNumber: isIndividual
          ? undefined
          : dto.establishmentNationalNumber,
        seniorManagementNames: isIndividual
          ? undefined
          : cleanNames(dto.seniorManagementNames),
        taxRegistrationNumber: dto.taxRegistrationNumber,
        registeredAddress: isIndividual ? undefined : dto.registeredAddress,
        natureOfBusiness: isIndividual ? undefined : dto.natureOfBusiness,
        ...(isIndividual
          ? {}
          : {
              entityKind: dto.entityKind ?? 'COMPANY',
              foundingInstrument: dto.foundingInstrument,
              registrationAuthority: dto.registrationAuthority,
              fundingSources: dto.fundingSources,
              authorizedSignatory: dto.authorizedSignatory,
              entityDescription: dto.entityDescription,
            }),
        contactPhoneEnc: encrypted.contactPhoneEnc,
        contactEmailEnc: encrypted.contactEmailEnc,
        languagePreference: dto.languagePreference,
        preferredContactChannel: dto.preferredContactChannel,
        ownerUserId,
      });
    } catch (err) {
      /**
       * THE ORDER IS THE FIX, and it runs prospect-first.
       *
       * This catch used to report *"Prospect <id> has already been converted to a Customer"* for ANY
       * P2002 — correct while `Customer.prospectId @unique` was the table's only unique constraint, and
       * wrong the moment `Customer_one_company_per_registration_number` landed with migration
       * 20261107100000: a duplicate registration number was reported as a prospect-conversion conflict,
       * and as `Prospect undefined` when no prospect was involved. Found by the api e2e suite's own
       * fixtures the day the index shipped.
       *
       * The prospect branch stays FIRST because it is the precise one and it is conditional on
       * `dto.prospectId` being present. `duplicatePersonConflict` is the generic backstop beneath it —
       * it can name the entity and not the constraint, because a P2002 arriving through the tenant
       * extension carries `target: null`. The PRECISE registration-number message comes from the
       * pre-check above the write, not from here.
       */
      if (
        dto.prospectId &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `Prospect ${dto.prospectId} has already been converted to a Customer.`,
        );
      }
      /*
       * OWNER DECISION 242/1 — the lead was erased between the read above and this write: the
       * database held the write until the erasure ended and then refused it
       * ("Customer_is_not_made_from_an_erased_lead"). The refusal is not read from the error's
       * text: whatever failed, a file whose lead is erased now gives the same answer as above.
       */
      if (
        dto.prospectId &&
        (await this.prospects.leadWasErased(dto.prospectId))
      ) {
        throw prospectOfAnErasedLead();
      }

      const duplicatePerson = duplicatePersonConflict(err);
      if (duplicatePerson) throw duplicatePerson;
      throw err;
    }

    // Logged, not thrown — same "already-committed work must not become a
    // reported failure" philosophy as ProspectService.convert(). Never
    // includes the encrypted values themselves (sensitive-data-handling.md
    // — log identifiers, not content).
    try {
      await this.audit.record({
        userId: actorUserId,
        action: 'CREATE',
        entityType: 'Customer',
        entityId: customer.id,
        afterValue: {
          customerType: customer.customerType,
          entityKind: customer.entityKind,
          legalName: customer.legalName,
          status: customer.status,
          prospectId: customer.prospectId,
        },
      });
    } catch {
      // best-effort — see comment above
    }

    // LAYER 1's RECORD. Written only when the screen actually asked — `undefined` means no warning
    // fired, and recording a row for every ordinary create would make the measurement meaningless.
    //
    // Best-effort for the same reason as the audit row above: the customer is already written, and
    // failing the request now would report a failure for work that succeeded. The cost of losing one is
    // one data point in a measurement, which is the right thing to lose here.
    if (dto.duplicateNameSamePerson !== undefined) {
      try {
        await this.duplicateWarnings.record({
          actorUserId,
          canonicalKey: await this.customers.canonicalPersonKey(legalName),
          matchCount: dto.duplicateNameMatchCount ?? 0,
          samePerson: dto.duplicateNameSamePerson,
          createdCustomerId: customer.id,
        });
      } catch {
        // best-effort — see above
      }
    }

    return this.toMasked(customer, actorUserId);
  }

  /** A company's list-backed and dated fields. */
  async assertCompanyFields(
    input: {
      legalFormCode?: string | null;
      registrationDate?: string | null;
    },
    heldLegalForm: string | null = null,
  ): Promise<void> {
    if (
      input.legalFormCode &&
      !(await this.customers.findLegalForm(input.legalFormCode))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEGAL_FORM_NOT_KNOWN',
          `Legal form ${input.legalFormCode} is not in the legal forms table.`,
        ),
      );
    }
    if (input.legalFormCode) {
      refuseStopped(
        await this.customers.stoppedLegalForm(input.legalFormCode),
        [heldLegalForm],
      );
    }
    // The office's own day, as the database's rule reads it.
    if (
      input.registrationDate &&
      input.registrationDate > todayInJordan().toISOString().slice(0, 10)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_REGISTRATION_DATE_IN_FUTURE',
          'registrationDate cannot be in the future.',
        ),
      );
    }
  }

  /**
   * LAYER 1's OTHER HALF: the officer saw the warning and did NOT create the customer.
   *
   * This is the outcome the warning exists to produce, and it is the one a flag on `Customer` could
   * never record — there is no customer row to carry it. Without this route the measurement would count
   * only the times the warning was ignored, which inverts what it is for: a high "ignored" count with no
   * "heeded" count reads as a useless warning when it may be a working one.
   */
  async recordAbandonedDuplicate(
    input: { legalName: string; matchCount: number },
    actorUserId: string,
  ): Promise<{ recorded: true }> {
    await this.duplicateWarnings.record({
      actorUserId,
      canonicalKey: await this.customers.canonicalPersonKey(
        input.legalName.trim(),
      ),
      matchCount: input.matchCount,
      samePerson: true,
      // No `createdCustomerId` — that null IS the finding.
    });
    return { recorded: true };
  }

  /** A Sales Officer sees only their own book of customers regardless of
   * what `ownerUserId` they pass; Compliance/Manager/Exec/Auditor (the
   * `customer.360-view.read` roles) get the org-wide view — same pattern as
   * lead.service.ts's list(). Sensitive fields are never DECRYPTED for a
   * list endpoint — decrypting a field means logging a sensitive-data-access
   * row per field per row, which for a list of many Customers is exactly
   * the "bulk export"/routine-bulk-decrypt pattern Part 10.3's anomaly
   * detection watches for — but the raw ciphertext columns are still
   * stripped from every row before it leaves this method: a value nobody
   * decrypted is not a value that gets to round-trip into the response
   * either. Only the single-record profile (get()) decrypts-then-masks, and
   * only for that one record. */
  /**
   * The NARROW search behind `GET /customers/search` — the one field that finds a named customer.
   *
   * The owner's four conditions, each enforced here or in the DTO rather than in the screen, because a
   * condition a client enforces is a condition the next client forgets:
   *
   *   1. nothing before three characters   `SearchCustomersDto` — mandatory `q`, trimmed, `@MinLength(3)`
   *   2. a bounded result set              `CUSTOMER_SEARCH_MAX_RESULTS`, a required repository argument
   *   3. nothing at all on an empty query  the same mandatory `q` — there IS no unfiltered mode
   *   4. every search recorded             the audit row below
   *
   * ## The audit row is NOT best-effort
   *
   * Every other audit call on this service is `safeAudit`, because losing the record of a contact
   * correction is worse than failing the correction. Here the record of who searched for whom IS the
   * control — a field that completes customer names is closer to a directory by nature, and the record
   * is what makes using it as one visible — so a failure to write it fails the request. Same decision as
   * `EmployeeService.search`, same sentence.
   *
   * ## What it returns is narrower than the list row
   *
   * A name, a type, a status, and the two cleartext identifier columns. NOT the contact fields, not the
   * screening discriminators, not the owner — a picker needs enough to tell two entries apart and
   * nothing else, and this is reachable by every holder of `customer.read`, which is ten roles.
   */
  async search(
    dto: SearchCustomersDto,
    actor: AuthenticatedUser,
  ): Promise<CustomerSearchResultView[]> {
    const rows = await this.customers.searchForPicker(
      dto.q,
      CUSTOMER_SEARCH_MAX_RESULTS,
      canReadAllCustomerOwners(actor)
        ? undefined
        : workScope(actor, 'customers'),
      dto.purpose === 'data-rights' && answersDataRights(actor),
    );

    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'CustomerSearch',
      // The actor, not a customer: this row is about a person SEARCHING, and there is no single
      // customer it happened to. Same shape as the employee search.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedCustomerIds: rows.map((r) => r.id),
        matchCount: rows.length,
        truncated: rows.length === CUSTOMER_SEARCH_MAX_RESULTS,
      },
      isSensitiveDataAccess: true,
    });

    // A blocked file is found by its name and number and shows nothing more of itself.
    const marks = await this.identityMarks(
      rows.filter((r) => r.blockedOn === null),
      actor,
    );
    return rows.map((r) => ({
      id: r.id,
      customerNumber: r.customerNumber,
      legalName: r.legalName,
      customerType: r.customerType,
      status: r.status,
      registrationNumber: r.registrationNumber,
      taxRegistrationNumber: r.taxRegistrationNumber,
      birthYear: marks.get(r.id)?.birthYear ?? null,
      maskedIdentity: marks.get(r.id)?.maskedIdentity ?? null,
    }));
  }

  /**
   * Owner decision 239 — two customers of one name are told apart by the birth year and the last four
   * characters of the national number or passport. For whoever may open the customer's file, where the
   * same masked value already stands; anybody else tells them apart by the customer number.
   *
   * One key-use row for the page of results and not one per customer: five searches of one name would
   * otherwise read as five unjustified openings of the same person.
   */
  private async identityMarks(
    rows: readonly Customer[],
    actor: AuthenticatedUser,
  ): Promise<
    Map<string, { birthYear: number | null; maskedIdentity: string | null }>
  > {
    const people = rows.filter((r) => r.customerType === 'INDIVIDUAL');
    if (people.length === 0 || !canReadCustomerFile(actor)) return new Map();
    const open = await this.encryption.decryptMany(
      'pii',
      people.map((r) => r.nationalIdEnc ?? r.passportNumberEnc),
      {
        userId: actor.id,
        entityType: 'CustomerSearch',
        entityId: actor.id,
        field: 'nationalIdEnc',
      },
    );
    return new Map(
      people.map((r, i) => {
        const value = open[i];
        return [
          r.id,
          {
            birthYear: r.dateOfBirth?.getUTCFullYear() ?? null,
            maskedIdentity: value === null ? null : this.reveal.mask(value),
          },
        ];
      }),
    );
  }

  async list(
    query: ListCustomersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<
    Paginated<
      Omit<
        Customer,
        // `organizationId` omitted for the same reason as on MaskedCustomer —
        // tenancy plumbing, not customer data, and keeping it out preserves
        // the pre-multi-tenancy row shape exactly.
        | 'organizationId'
        | 'nationalIdEnc'
        | 'nationalIdKey'
        | 'nationalNumberSharedBefore'
        | 'passportNumberEnc'
        | 'passportNumberKey'
        | 'contactPhoneEnc'
        | 'contactEmailEnc'
        // The file's own details: read on the file, never on a page of customers.
        | 'placeOfBirth'
        | 'currentAddress'
        | 'permanentAddress'
        | 'relationshipPurpose'
        | 'foundingInstrument'
        | 'registrationAuthority'
        | 'fundingSources'
        | 'authorizedSignatory'
        | 'entityDescription'
        | 'legalFormCode'
        | 'capitalAmount'
        | 'registrationDate'
        | 'establishmentNationalNumber'
        | 'seniorManagementNames'
        | 'noBeneficialOwnerReason'
        | 'noBeneficialOwnerReasonByUserId'
        | 'noBeneficialOwnerReasonAt'
        // Neither is ever set on a row this list returns.
        | 'blockedOn'
        | 'identityErasedAt'
      > & {
        nationalityNameAr: string | null;
        countryNameAr: string | null;
        kycStatus: KycStatus | null;
        isFileIncomplete: boolean;
      }
    >
  > {
    const canViewAllOwners = canReadAllCustomerOwners(actor);
    // Part F item #6 — resolve the search term to a set of ids first, then
    // filter the existing Prisma query by them, rather than duplicating
    // ownerUserId/status filtering logic in raw SQL.
    const filter: CustomerFilter = {
      status: query.status,
      ownerUserId: canViewAllOwners
        ? query.ownerUserId
        : workScope(actor, 'customers'),
      id: query.search
        ? await this.customers.searchIds(query.search)
        : undefined,
      // Owner decision 232/3 — five more, every one answered by the DATABASE so it survives paging.
      customerType: query.customerType,
      entityKind: query.entityKind,
      nationality: query.nationality,
      country: query.country,
      kycStatus: query.kycStatus,
      // `false` is an answer too — the complete files — and NOT is safe over the nullable columns: a
      // null in any of them is itself one of the missing things.
      incomplete:
        query.incomplete === undefined
          ? undefined
          : query.incomplete
            ? incompleteFileWhere()
            : { NOT: incompleteFileWhere() },
    };
    // One window, used by both queries below: a page read and a count that
    // disagreed about the filter would render "51 of 12".
    const window = pageWindow(query.page, query.pageSize);
    const [customers, total] = await Promise.all([
      this.customers.findMany(filter, window),
      this.customers.countMany(filter),
    ]);
    /*
     * THE RESPONSIBLE EMPLOYEE'S NAME — owner decision 183 ruling 2: *«يظهر باسمه (لا برمز) … و
     * عموداً في قائمتَي العملاء والفرص»*.
     *
     * ⚠️ ONE QUERY FOR THE WHOLE PAGE, through the mechanism that already exists
     * (`displayNamesForUserIds`). A per-row lookup would be a query per row — the
     * `deriveInvoiceView` ruling this repository has now made three times.
     *
     * ⚠️ AND `Customer.ownerUserId` IS A BARE COLUMN, not a relation — measured against the
     * schema, which is why this is a second read rather than an `include`. The schema's own
     * comment says so («`ownerUserId`/`branchId` are bare»).
     */
    const ownerNames = await this.users.displayNamesForUserIds(
      customers.map((c) => c.ownerUserId),
    );
    // One read each for the whole page, never one per row.
    const [kycStates, countryNames] = await Promise.all([
      this.customers.latestKycStatusFor(customers.map((c) => c.id)),
      this.countries.namesArForCodes(
        customers.flatMap((c) => [c.nationality, c.country]),
      ),
    ]);
    // Explicit allow-list, not destructure-and-strip — same reasoning as
    // toMasked() above: what's returned is spelled out, not inferred from
    // what was removed.
    const items = customers.map((customer) => ({
      id: customer.id,
      customerNumber: customer.customerNumber,
      prospectId: customer.prospectId,
      customerType: customer.customerType,
      entityKind: customer.entityKind,
      legalName: customer.legalName,
      givenName: customer.givenName,
      fatherName: customer.fatherName,
      grandfatherName: customer.grandfatherName,
      familyName: customer.familyName,
      // Part B §11 — screening discriminators. Returned in the clear
      // deliberately (unlike the `-- ENCRYPT` columns above): they exist to be
      // compared against a sanctions/PEP list entry, and a reviewer working a
      // match needs to see them.
      dateOfBirth: customer.dateOfBirth,
      nationality: customer.nationality,
      registrationNumber: customer.registrationNumber,
      taxRegistrationNumber: customer.taxRegistrationNumber,
      registeredAddress: customer.registeredAddress,
      natureOfBusiness: customer.natureOfBusiness,
      languagePreference: customer.languagePreference,
      preferredContactChannel: customer.preferredContactChannel,
      status: customer.status,
      // Part III §7 — provenance travels with the record. A reader has to be
      // able to tell a LEGACY_IMPORT row from one that came through intake.
      source: customer.source,
      classification: customer.classification,
      ownerUserId: customer.ownerUserId,
      /*
       * ⛔ BESIDE the id rather than instead of it, and that is deliberate: the owner FILTER
       * posts `ownerUserId` back, so the list still needs it on the wire. What changed is that
       * the COLUMN renders the name — `check:rendered-identifiers` is the gate that keeps the
       * two apart, and its budget is why the id is never what a reader sees.
       *
       * `null` when the owner's user row is gone, which is a real state: a `User` can be
       * deactivated while the customers they signed up keep their `ownerUserId`.
       */
      ownerName: ownerNames.get(customer.ownerUserId) ?? null,
      nationalityNameAr: countryNames.get(customer.nationality ?? '') ?? null,
      country: customer.country,
      countryNameAr: countryNames.get(customer.country ?? '') ?? null,
      kycStatus: kycStates.get(customer.id) ?? null,
      isFileIncomplete:
        missingFileFields(customer, customer.ubos, customer.documents).length >
        0,
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt,
    }));
    return { items, total, page: window.page, pageSize: window.pageSize };
  }

  /** The customer, or a 404 that does not say whether it exists. Shared with the file's own service. */
  async findOwnedOrVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Customer> {
    const customer = await this.customers.findById(id);
    if (!customer || !isCustomerVisibleTo(customer, actor)) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  /** Profile view — decrypts and masks the three `-- ENCRYPT` fields
   * (EncryptionService.decrypt() itself logs an isSensitiveDataAccess audit
   * row per field, per call, satisfying Part 10.3's read-logging
   * requirement independent of this method's own bookkeeping). The full
   * unmasked value is available only through revealField() below, with a
   * written justification. */
  async get(id: string, actor: AuthenticatedUser): Promise<MaskedCustomer> {
    const customer = await this.findOwnedOrVisible(id, actor);
    return this.toMasked(customer, actor.id);
  }

  /**
   * Full, unmasked drill-down on one field — requires a written reason, gated the
   * same as get() for visibility, additionally logged by
   * SensitiveFieldRevealService.reveal() with that reason attached.
   *
   * ## The national ID needs its own permission, and only the national ID
   *
   * This endpoint was gated on `customer.360-view.read` alone — the same code that
   * gates reading the customer at all — so all five holders of that could reveal a
   * national identity number. Part 10.2 classifies that field Highly
   * Confidential, and "can open this customer's file" is not the same decision as
   * "may read their national ID".
   *
   * Enforced PER FIELD rather than at the route, which is where this differs from
   * the employee split. `RevealEmployeeFieldDto` accepts only `nationalId`, so
   * there the route gate is the field gate. Here the same endpoint also reveals
   * `contactPhone` and `contactEmail`, which a Sales/Relationship Officer needs
   * for ordinary work on a customer they own — moving the whole route to Compliance
   * would have stopped an officer phoning their own client. So visibility and the
   * contact fields stay under `customer.360-view.read`, and the national ID
   * additionally requires `customer.national-id.reveal`.
   */
  async revealField(
    id: string,
    dto: RevealFieldDto,
    actor: AuthenticatedUser,
  ): Promise<{ field: string; value: string }> {
    if (dto.field === 'nationalId' || dto.field === 'passportNumber') {
      this.requireNationalIdReveal(actor);
    }
    const customer = await this.findOwnedOrVisible(id, actor);
    const fieldMap: Record<typeof dto.field, string | null> = {
      nationalId: customer.nationalIdEnc,
      passportNumber: customer.passportNumberEnc,
      contactPhone: customer.contactPhoneEnc,
      contactEmail: customer.contactEmailEnc,
    };
    const encryptedValue = fieldMap[dto.field];
    if (!encryptedValue) {
      throw new NotFoundException(
        `Customer ${id} has no value set for ${dto.field}`,
      );
    }
    const value = await this.reveal.reveal({
      userId: actor.id,
      entityType: 'Customer',
      entityId: id,
      field: dto.field,
      encryptedValue,
      reason: dto.reason,
    });
    return { field: dto.field, value };
  }

  /** The national number, the passport number, and the picture that shows either (decision 241/6). */
  private requireNationalIdReveal(actor: AuthenticatedUser): void {
    if (actor.permissions.has(CUSTOMER_NATIONAL_ID_REVEAL)) return;
    throw new ForbiddenException(
      refusal(
        'NATIONAL_ID_REVEAL_NEEDS_PERMISSION',
        'Revealing a national ID or a passport number, or opening the picture of either, requires the customer.national-id.reveal permission.',
      ),
    );
  }

  /** Decrypts-then-masks a single UBO's nationalIdEnc — the UBO counterpart
   * of toMasked() above, shared by addUbo() and listUbos() so a raw
   * ciphertext value can't round-trip out of either response by omission
   * (the same class of bug toMasked()'s own header comment documents being
   * fixed for Customer itself). Decrypting every UBO on a profile view is a
   * bounded, single-customer read (typically a handful of rows), not the
   * cross-customer bulk-decrypt list()'s own comment warns against — this
   * is the "single-record profile" case, just with a nested collection
   * instead of scalar fields. */
  async toMaskedUbo(
    ubo: UltimateBeneficialOwner,
    actorUserId: string,
  ): Promise<MaskedUbo> {
    // The fingerprint is dropped with the ciphertexts: it never leaves the api.
    const { nationalIdEnc, passportNumberEnc, passportNumberKey, ...rest } =
      ubo;
    void passportNumberKey;
    return {
      ...rest,
      nationalityNameAr: await this.countries.nameArForCode(ubo.nationality),
      passportNumber: passportNumberEnc
        ? this.reveal.mask(
            await this.encryption.decrypt('pii', passportNumberEnc, {
              userId: actorUserId,
              entityType: 'UltimateBeneficialOwner',
              entityId: ubo.id,
              field: 'passportNumberEnc',
            }),
          )
        : null,
      nationalId: nationalIdEnc
        ? this.reveal.mask(
            await this.encryption.decrypt('pii', nationalIdEnc, {
              userId: actorUserId,
              entityType: 'UltimateBeneficialOwner',
              entityId: ubo.id,
              field: 'nationalIdEnc',
            }),
          )
        : null,
    };
  }

  /**
   * Correct a customer's CONTACT details — phone, email, registered address.
   *
   * THE FIRST WRITE TO A CUSTOMER ROW THIS PRODUCT HAS EVER HAD other than the create, which is what
   * `IMPROVEMENTS.md` § 3.14 measured: a misspelled name or a changed phone number could not be fixed, and
   * a PDPL CORRECTION request — a statutory right with a ten-working-day clock and a two-person closure —
   * could only be closed by a staff member attesting to a change the system gave them no way to make.
   *
   * ## What this deliberately cannot do
   *
   * Name, date of birth, nationality, place of birth, identity numbers and beneficial owner are not
   * accepted; `UpdateCustomerContactDto` omits them and `forbidNonWhitelisted` refuses them with a 400.
   * Jordan's AMLU requires screening "Upon KYC reviews or CHANGES TO A CUSTOMER'S INFORMATION" and requires
   * the other identifiers — full name, date of birth, nationality — to resolve a potential match:
   *
   *   https://amlu.gov.jo/EN/Pages/Frequently_Asked_Questions
   *
   * So those are screening events, not edits, and the owner's ruling is that the re-screening mechanism is
   * the precondition for editing them at all. This method covers the three fields that trigger nothing.
   */
  async openCorrectionRequests(customerId: string, actor: AuthenticatedUser) {
    await this.findOwnedOrVisible(customerId, actor);
    return this.customers.openCorrectionRequests(customerId);
  }

  /** Asked BEFORE anything is written: a correction that names a request nobody can find would be
   * saved and leave the request unanswered. */
  private async assertAnswersARequest(
    customerId: string,
    requestId: string | undefined,
  ): Promise<void> {
    if (
      requestId &&
      !(await this.customers.isCorrectionRequestOf(customerId, requestId))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CORRECTION_REQUEST_NOT_THIS_CUSTOMERS',
          `Customer ${customerId} has no correction request ${requestId}.`,
        ),
      );
    }
  }

  async updateContactDetails(
    customerId: string,
    dto: UpdateCustomerContactDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedCustomer> {
    const customer = await this.findOwnedOrVisible(customerId, actor);
    await this.assertAnswersARequest(customerId, dto.answersRequestId);

    // Mirrors the create path, where `registeredAddress` is written only for a corporate customer. An
    // individual has no such column, so accepting it and silently dropping it would be a field that looks
    // saved and is not.
    if (
      dto.registeredAddress !== undefined &&
      customer.customerType !== 'CORPORATE'
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_ADDRESS_IS_CORPORATE_ONLY',
          `Customer ${customerId}: registeredAddress applies to a CORPORATE customer (this one is ${customer.customerType}). An individual's address is not a field this record has.`,
        ),
      );
    }

    const changed = (
      ['contactPhone', 'contactEmail', 'registeredAddress'] as const
    ).filter((field) => dto[field] !== undefined);
    if (changed.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_CONTACT_NOTHING_TO_CORRECT',
          `Customer ${customerId}: nothing to correct — send at least one of contactPhone, contactEmail or registeredAddress.`,
        ),
      );
    }

    const encrypted = await encryptEntityFields(
      this.encryption,
      'Customer',
      {
        contactPhoneEnc: dto.contactPhone,
        contactEmailEnc: dto.contactEmail,
      },
      { userId: actor.id, entityType: 'Customer', entityId: customerId },
    );

    const updated = await this.customers.updateContactDetails(customerId, {
      contactPhoneEnc: encrypted.contactPhoneEnc,
      contactEmailEnc: encrypted.contactEmailEnc,
      registeredAddress: dto.registeredAddress,
    });

    // ONE CORRECTION ROW PER FIELD CHANGED, and it is what lets a statutory request be shown to have been
    // ANSWERED rather than merely attested to.
    //
    // `DsrService.fulfil` refuses to close a CORRECTION request with no correction recorded against it
    // (the owner's requirement 4), and the only link it can read is `dsrId` here. An audit row cannot
    // serve: it is not queryable as "was this request answered", which is why this table covers the
    // contact fields as well as the screening identifiers.
    //
    // Best-effort, like the audit call below and for the same reason: the customer's details are already
    // corrected and the client believes so. A failure here costs the DSR link, which surfaces as the
    // closure gate refusing — the safe direction, because it asks somebody to look rather than closing a
    // request on a record that is not there.
    const dsrId =
      dto.answersRequestType === 'dsr' ? dto.answersRequestId : undefined;
    for (const field of changed) {
      try {
        const values = await encryptEntityFields(
          this.encryption,
          'CustomerIdentifierCorrection',
          {
            // The BEFORE value is not read back for the contact fields: they are encrypted at rest and
            // decrypting the old one to re-encrypt it into the correction would put the plaintext through
            // a second round trip for no gain. The AFTER value is what the officer just typed.
            afterValueEnc:
              field === 'registeredAddress' ? undefined : dto[field],
          },
          {
            userId: actor.id,
            entityType: 'CustomerIdentifierCorrection',
            entityId: customerId,
          },
        );
        await this.customers.recordCorrection({
          id: randomUUID(),
          customerId,
          field,
          afterValueEnc: values.afterValueEnc,
          reason: dto.reason ?? 'Contact detail corrected',
          correctedByUserId: actor.id,
          dsrId,
        });
      } catch (err) {
        this.logger.error(
          `Customer ${customerId}: failed to record the ${field} correction${dsrId ? ` against DSR ${dsrId}` : ''}: ${(err as Error).message}`,
        );
      }
    }

    try {
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: customerId,
        // WHICH FIELDS CHANGED, NEVER THEIR VALUES for the encrypted two.
        //
        // `contactPhoneEnc` and `contactEmailEnc` exist so the plaintext is not at rest in the clear;
        // writing it into an audit row would defeat the column. `sensitive-data-handling.md` is the rule —
        // metadata not body — and the create path's own audit row follows it, recording customerType,
        // legalName, status and prospectId and none of the contact details.
        //
        // The ADDRESS is recorded before and after, because it is not an encrypted column and a correction
        // history that cannot say what the address was is not a history. The AMLU's requirement to retain
        // "the verification mechanism and actions taken" is about screening, and the identifier corrections
        // that carry it are a separate piece of work — see § 3.14.
        beforeValue: { registeredAddress: customer.registeredAddress },
        afterValue: {
          fieldsCorrected: changed,
          registeredAddress: updated.registeredAddress,
          hasReason: dto.reason !== undefined,
          answersRequestType: dto.answersRequestType ?? null,
          answersRequestId: dto.answersRequestId ?? null,
        },
      });
    } catch {
      // Best-effort, the same treatment every other audit call in this service gets: a failed audit row
      // must not undo a correction the client already believes was made.
    }

    return this.toMasked(updated, actor.id);
  }

  /**
   * CORRECT A CUSTOMER'S DATE OF BIRTH OR NATIONALITY — the owner's narrow strike of her own
   * 2026-09-28 deferral, and the two halves ship together by her instruction.
   *
   * ## WHAT HER STRIKE RESTS ON, AND THE THREE PARTICULARS THAT DID NOT EXIST
   *
   * Her reason for striking it: *"What exists now records who changed it and when, keeps the encrypted
   * before and after, demands a written reason, re-screens, and knocks the KYC file back out of its
   * approved state. That is the guarded edit she was holding out for, not the one she refused."*
   *
   * Measured against the repository before a line was written, because the whole strike rests on it:
   *
   *   who and when            EXISTS. `correctedByUserId`/`correctedAt`, written by the contact path.
   *   the before and after    COLUMNS EXIST, and the contact path deliberately does not read the BEFORE
   *                           back (it would decrypt and re-encrypt for no gain). Written here.
   *   a written reason        DID NOT EXIST. `reason?` is `@IsOptional()` on the contact DTO and the
   *                           service defaults it to `'Contact detail corrected'`; that DTO's own comment
   *                           says of the identifiers *"it will be mandatory"*, future tense.
   *   re-screens              DID NOT EXIST AS A WRITER. `priorScreeningResultId` and `kycStatusBefore`
   *                           appeared exactly once each in the whole api — in the repository signature,
   *                           with no caller — and `newScreeningResultId` was not even in the signature.
   *   knocks it out of        NOT REPRESENTABLE, AND NOT SOMETHING THIS SYSTEM DOES FOR ANY TRIGGER.
   *   APPROVED                See the next block, because it is the one that changes the design.
   *
   * So the guarded edit she was holding out for was a TABLE SHAPED TO RECEIVE ONE. Four of the five are
   * built here; the fifth is answered by the system's own established behaviour rather than by a new
   * mechanism.
   *
   * ## THE FILE IS NOT KNOCKED OUT OF `APPROVED`, AND THAT IS NOT A GAP IN THIS PATH
   *
   * `WORKFLOW_TRANSITIONS.KYCRecord` reads `APPROVED: ['PERIODIC_REVIEW_DUE']` and is transcribed verbatim
   * from the `KYCRecord` model comment's own chain. There is NO backward edge out of `APPROVED`, so moving
   * a file back would mean adding one to a compliance state machine — and `PERIODIC_REVIEW_DUE`'s own
   * comment says what re-KYC is here: *"the actual re-KYC cycle is a new KYCRecord for the same Customer,
   * not a loop back onto this one."*
   *
   * And the system already answers *"a new sanctions hit on an already-approved, active customer"*:
   * `ScreeningService.runRecurringBatch` re-screens every ACTIVE customer whose latest file is APPROVED or
   * PERIODIC_REVIEW_DUE, every four hours, records the results, queues any match for review — and leaves
   * the file APPROVED. A correction-triggered re-screen behaving the same way is CONSISTENT with that; a
   * knockback here would be the only place in the product where a hit moves a file backwards.
   *
   * What makes that safe is a mechanism built in anticipation of exactly this and already shipped:
   * `evaluateScreeningHold` recomputes the subject fingerprint from live rows and raises
   * `IDENTITY_CHANGED_SINCE_SCREENING`, whose own message reads *"The identity details on this file changed
   * after it was screened — a subject was added, removed, or CORRECTED. Re-run screening before
   * deciding."* So if the re-screen below does not complete, the next decision on that file is BLOCKED.
   * That is the backstop, and it is why the re-screen is best-effort rather than transactional.
   *
   * ## WHY THE PRIOR RESULT IS READ FIRST AND KEPT
   *
   * `priorScreeningResultId` is `onDelete: Restrict` — *"The prior one is the evidence; RESTRICT keeps
   * it."* If a corrected date of birth makes a previously-matching subject stop matching, the row records
   * who changed what to what, why, and which screening answer that replaced. The evasion is not prevented;
   * it is RECORDED, which is what the AMLU requires retained and what the deferral was waiting for.
   */
  async correctIdentifiers(
    customerId: string,
    dto: CorrectCustomerIdentifiersDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedCustomer & { rescreened: boolean }> {
    const customer = await this.findOwnedOrVisible(customerId, actor);
    await this.assertAnswersARequest(customerId, dto.answersRequestId);

    // A company has no date of birth or passport of its own — those belong to the natural persons
    // behind it, which is what the UBO records carry. Its NATIONALITY is its own since module 3.
    if (
      customer.customerType !== 'INDIVIDUAL' &&
      (dto.dateOfBirth !== undefined || dto.passportNumber !== undefined)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_IDENTIFIERS_ARE_INDIVIDUAL_ONLY',
          `Customer ${customerId}: dateOfBirth and passportNumber apply to an INDIVIDUAL customer (this one is ${customer.customerType}). A company's own identity discriminators are its beneficial owners' — correct those on the UBO record.`,
        ),
      );
    }

    const wantedDateOfBirth = parseDateOnly(dto.dateOfBirth);
    const before = {
      dateOfBirth: customer.dateOfBirth
        ? customer.dateOfBirth.toISOString().slice(0, 10)
        : null,
      nationality: customer.nationality,
    };
    const samePassport =
      dto.passportNumber !== undefined &&
      customer.passportNumberKey !== null &&
      this.documentKeys
        .forLookup(dto.passportNumber)
        .includes(customer.passportNumberKey);

    // NOTHING SENT and NOTHING CHANGED are two different refusals, deliberately.
    //
    // A correction that re-sends the value already on the row is not a correction: it would write a row
    // reading "corrected dateOfBirth from 1990-01-01 to 1990-01-01", which is a false record in the one
    // table that exists to be justifiable, and it would re-screen for an answer that cannot differ. The
    // contact path has no equivalent check because re-sending a phone number costs nothing; here it costs
    // a misleading evidence row.
    const sent = (
      ['dateOfBirth', 'nationality', 'passportNumber'] as const
    ).filter((field) => dto[field] !== undefined);
    if (sent.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_IDENTIFIERS_NOTHING_TO_CORRECT',
          `Customer ${customerId}: nothing to correct — send dateOfBirth, nationality or passportNumber.`,
        ),
      );
    }
    const changed = sent.filter((field) =>
      field === 'dateOfBirth'
        ? dto.dateOfBirth !== before.dateOfBirth
        : field === 'nationality'
          ? dto.nationality !== before.nationality
          : !samePassport,
    );
    if (changed.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_CORRECTION_CHANGES_NOTHING',
          `Customer ${customerId}: every value sent is already the value on record (${sent.join(', ')}), so there is nothing to correct and nothing to re-screen.`,
        ),
      );
    }

    // READ BEFORE THE WRITE. The latest file and the screening answer this correction supersedes — once
    // the re-screen below runs it adds newer rows, and `[0]` would then be the NEW result rather than the
    // prior one.
    const kyc = await this.kycRecords.findLatestByCustomerId(customerId);
    const priorResults = kyc
      ? await this.kycRecords.findScreeningResultsByKycRecordId(kyc.id)
      : [];

    await this.assertCountriesKnown([dto.nationality], [customer.nationality]);
    const context = {
      userId: actor.id,
      entityType: 'Customer',
      entityId: customerId,
    };
    const passportNow =
      customer.passportNumberEnc === null
        ? null
        : changed.includes('passportNumber') || changed.includes('nationality')
          ? await this.encryption.decrypt('pii', customer.passportNumberEnc, {
              ...context,
              field: 'passportNumberEnc',
            })
          : null;
    // A changed NATIONALITY can make a passport collide just as a changed number can.
    await this.assertPassportFree(
      dto.passportNumber ?? passportNow ?? undefined,
      dto.nationality ?? customer.nationality,
      customerId,
    );
    const beforeText: Record<(typeof changed)[number], string | null> = {
      ...before,
      passportNumber: passportNow,
    };

    let updated: Customer;
    try {
      updated = await this.customers.updateIdentifiers(customerId, {
        dateOfBirth: wantedDateOfBirth,
        nationality: dto.nationality,
        ...(changed.includes('passportNumber')
          ? await this.sealPassport(dto.passportNumber, context)
          : {}),
      });
    } catch (err) {
      const conflict = duplicatePersonConflict(err);
      if (conflict) throw conflict;
      throw err;
    }

    // ONE CORRECTION ROW PER FIELD CHANGED, written BEFORE the re-screen — see
    // `CustomerRepository.linkNewScreeningResult` for why that order, which is the same argument
    // `ScreeningHoldService.assertClearToProceed` makes about its own release row.
    //
    // NOT best-effort, unlike the contact path's. There the row buys a DSR link and the details are
    // already corrected; here the row IS the record the AMLU requires retained for a screening
    // identifier, so a correction whose evidence cannot be written must fail loudly rather than succeed
    // quietly — a changed discriminator with no record is the thing the deferral refused.
    const correctionIds: string[] = [];
    const dsrId =
      dto.answersRequestType === 'dsr' ? dto.answersRequestId : undefined;
    for (const field of changed) {
      const values = await encryptEntityFields(
        this.encryption,
        'CustomerIdentifierCorrection',
        {
          beforeValueEnc: beforeText[field] ?? undefined,
          afterValueEnc: dto[field],
        },
        {
          userId: actor.id,
          entityType: 'CustomerIdentifierCorrection',
          entityId: customerId,
        },
      );
      const id = randomUUID();
      await this.customers.recordCorrection({
        id,
        customerId,
        field,
        beforeValueEnc: values.beforeValueEnc,
        afterValueEnc: values.afterValueEnc,
        reason: dto.reason,
        correctedByUserId: actor.id,
        dsrId,
        kycRecordId: kyc?.id,
        kycStatusBefore: kyc?.status,
        priorScreeningResultId: priorResults[0]?.id,
      });
      correctionIds.push(id);
    }

    // THE RE-SCREEN. Jordan's AMLU requires screening "Upon KYC reviews or CHANGES TO A CUSTOMER'S
    // INFORMATION", and since `buildScreeningSubjects` carries both discriminators this is a genuinely
    // different question rather than a re-run of the same one: until those columns had a producer every
    // match this system raised agreed on NAME ALONE.
    //
    // Best-effort, and the backstop is what makes that honest rather than convenient: a file whose
    // identity changed and whose screening did not re-run raises `IDENTITY_CHANGED_SINCE_SCREENING`, so
    // the next decision on it is held. `rescreened: false` is reported to the caller rather than
    // swallowed, because a screen saying "corrected" while the re-screen failed is the overclaiming shape
    // — and the correction row's null `newScreeningResultId` is the queryable half of the same fact.
    let rescreened = false;
    if (kyc) {
      try {
        const run = await this.screening.run(
          kyc.id,
          actor.id,
          'IDENTITY_CHANGED',
        );
        rescreened = true;
        const newest = run.results[0];
        if (newest) {
          await this.customers.linkNewScreeningResult(correctionIds, newest.id);
        }
      } catch (err) {
        this.logger.error(
          `Customer ${customerId}: identifier correction recorded, but re-screening KYC file ${kyc.id} failed: ${(err as Error).message}. The screening hold will refuse the next decision on that file (IDENTITY_CHANGED_SINCE_SCREENING).`,
        );
      }
    }

    try {
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'Customer',
        entityId: customerId,
        // WHICH FIELDS CHANGED, NEVER THEIR VALUES — and that is the opposite treatment from the ADDRESS
        // one field over, for a reason about the LOG rather than about the column.
        //
        // `dateOfBirth` and `nationality` are NOT encrypted columns, so the contact path's argument
        // ("writing the plaintext into an audit row would defeat the column") does not apply here. The
        // one that does is the DSR intake's: `AuditLogEntry` is immutable by trigger, so a date of birth
        // written there is personal data an ERASURE REQUEST CAN NEVER REACH. The values live on the
        // Customer row and on the correction row, both of which an erasure can reach.
        beforeValue: { fieldsBeforeCorrection: changed },
        afterValue: {
          fieldsCorrected: changed,
          reasonLength: dto.reason.length,
          kycRecordId: kyc?.id ?? null,
          kycStatusBefore: kyc?.status ?? null,
          rescreened,
          answersRequestType: dto.answersRequestType ?? null,
          answersRequestId: dto.answersRequestId ?? null,
        },
      });
    } catch {
      // Best-effort, the same treatment every other audit call in this service gets.
    }

    return { ...(await this.toMasked(updated, actor.id)), rescreened };
  }

  async assertUboPassportFree(
    customerId: string,
    passportNumber: string | undefined,
    nationality: string | null | undefined,
    exceptUboId?: string,
  ): Promise<void> {
    if (!passportNumber || !nationality) return;
    const holder = await this.customers.findUboByPassport({
      customerId,
      nationality,
      passportKeys: this.documentKeys.forLookup(passportNumber),
      exceptUboId,
    });
    if (holder) {
      throw new ConflictException(
        refusal(
          'UBO_PASSPORT_ALREADY_RECORDED',
          `This passport is already recorded on another owner of customer ${customerId}.`,
          { name: holder.fullName },
        ),
      );
    }
  }

  /** Request 185 — a government body has no beneficial owner; the database refuses the row too. */
  private assertKindHasOwners(customer: Customer): void {
    if (entityRuleOf(customer)?.owners !== 'NONE') return;
    throw new UnprocessableEntityException(
      refusal(
        'CUSTOMER_GOVERNMENT_BODY_HAS_NO_OWNERS',
        `Customer ${customer.id} is a ${customer.entityKind}: it has no beneficial owner.`,
      ),
    );
  }

  async addUbo(
    customerId: string,
    dto: CreateUboDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedUbo> {
    const customer = await this.findOwnedOrVisible(customerId, actor);
    if (customer.customerType !== 'CORPORATE') {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_UBO_IS_CORPORATE_ONLY',
          `Customer ${customerId}: UBOs only apply to a CORPORATE customer (this one is ${customer.customerType})`,
        ),
      );
    }
    this.assertKindHasOwners(customer);

    const id = randomUUID();
    const encrypted = await encryptEntityFields(
      this.encryption,
      'UltimateBeneficialOwner',
      { nationalIdEnc: dto.nationalId },
      { userId: actor.id, entityType: 'Customer', entityId: customerId },
    );
    await this.assertCountriesKnown([dto.nationality]);
    assertTenDigits(dto.nationalId, dto.nationality);
    await this.assertUboPassportFree(
      customerId,
      dto.passportNumber,
      dto.nationality,
    );
    const sealedPassport = await this.sealPassport(dto.passportNumber, {
      userId: actor.id,
      entityType: 'UltimateBeneficialOwner',
      entityId: id,
    });

    // Part F item #4 — a UBO is always a real individual, so the 4
    // national-ID-convention parts always apply (unlike Customer, which
    // branches on customerType).
    const fullName = composeFullName({
      givenName: dto.givenName,
      fatherName: dto.fatherName,
      grandfatherName: dto.grandfatherName,
      familyName: dto.familyName,
    });

    // THE PRECISE 409 FOR A DUPLICATE BENEFICIAL OWNER. Pre-check for the message, index for the truth
    // — the same split as the registration number above, and for the same measured reason.
    const existingUbo = await this.customers.findUboByCanonicalPersonName(
      customerId,
      fullName,
    );
    if (existingUbo) {
      throw new ConflictException(
        `${existingUbo.fullName} is already recorded as a beneficial owner of this customer. Check that entry rather than adding a second one.`,
      );
    }

    // THE UBO INDEX MUST NOT SURFACE AS A 500 EITHER.
    // `UltimateBeneficialOwner_one_person_per_customer` (migration 20261107100000) refuses a second
    // beneficial owner whose ordered canonical name matches one already recorded against this customer
    // — and a 500 tells an officer the system is broken when the answer is "that person is already
    // listed". Same treatment as the employee create; see `common/duplicate-person-conflict.ts`.
    let ubo: UltimateBeneficialOwner;
    try {
      ubo = await this.customers.createUbo({
        id,
        customerId,
        fullName,
        givenName: dto.givenName,
        fatherName: dto.fatherName,
        grandfatherName: dto.grandfatherName,
        familyName: dto.familyName,
        nationalIdEnc: encrypted.nationalIdEnc,
        ...sealedPassport,
        address: dto.address,
        ownershipPercent:
          dto.ownershipPercent !== undefined
            ? new Prisma.Decimal(dto.ownershipPercent)
            : undefined,
        isAuthorizedSignatory: dto.isAuthorizedSignatory ?? false,
        isPep: dto.isPep,
        // Part B §11 — screening discriminators.
        dateOfBirth: parseDateOnly(dto.dateOfBirth),
        nationality: dto.nationality,
      });
    } catch (err) {
      const conflict = duplicatePersonConflict(err);
      if (conflict) throw conflict;
      throw err;
    }

    try {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Customer',
        entityId: customerId,
        afterValue: {
          uboId: ubo.id,
          fullName: ubo.fullName,
          isPep: ubo.isPep,
        },
      });
    } catch {
      // best-effort, same as create() above
    }

    /*
     * ⛔ MODULE 15 item 6 DOES NOT RE-SCREEN HERE, AND THE FIRST DRAFT DID.
     *
     * The brief names three changes that screen a customer again — the name, the birth date, the
     * nationality — and a new beneficial owner is not one of them. What a new owner does was
     * decided long before (Part B §12): the file is HELD with `IDENTITY_CHANGED_SINCE_SCREENING`
     * until a person screens it again, so somebody looks at the new name instead of a batch
     * clearing it unseen. The first draft screened automatically, which removed that hold, and
     * `kyc-screening-hold.e2e-spec.ts` refused it by name in CI. The built behaviour stands.
     */

    return this.toMaskedUbo(ubo, actor.id);
  }

  /**
   * MODULE 12 leftovers (owner decision 234/2) — a company with NO recorded beneficial owner says
   * why there is none. `KycService.decide` refuses to approve such a company's file until an owner
   * is recorded or this reason is written (`KYC_COMPANY_NEEDS_OWNER_OR_REASON`).
   *
   * Written beside the owners, under the code that records an owner. A later reason replaces the
   * one on the file; each is in the audit trail with who wrote it and when.
   */
  async recordNoBeneficialOwnerReason(
    customerId: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<MaskedCustomer> {
    const customer = await this.findOwnedOrVisible(customerId, actor);
    if (customer.customerType !== 'CORPORATE') {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_UBO_IS_CORPORATE_ONLY',
          `Customer ${customerId}: beneficial owners only apply to a CORPORATE customer (this one is ${customer.customerType})`,
        ),
      );
    }
    this.assertKindHasOwners(customer);
    const owners = await this.customers.findUbosByCustomerId(customerId);
    if (owners.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_HAS_A_BENEFICIAL_OWNER',
          `Customer ${customerId} has a recorded beneficial owner, so there is no absence to explain.`,
        ),
      );
    }
    const text = reason.trim();
    const updated = await this.customers.recordNoBeneficialOwnerReason(
      customerId,
      text,
      actor.id,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Customer',
      entityId: customerId,
      beforeValue: {
        noBeneficialOwnerReason: customer.noBeneficialOwnerReason,
      },
      afterValue: { noBeneficialOwnerReason: text },
    });
    return this.toMasked(updated, actor.id);
  }

  async listUbos(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<Array<MaskedUbo>> {
    await this.findOwnedOrVisible(customerId, actor);
    const ubos = await this.customers.findUbosByCustomerId(customerId);
    return Promise.all(ubos.map((ubo) => this.toMaskedUbo(ubo, actor.id)));
  }

  async addDocument(
    customerId: string,
    dto: CreateCustomerDocumentDto,
    actor: AuthenticatedUser,
  ): Promise<CustomerPaperView> {
    await this.findOwnedOrVisible(customerId, actor);

    const document = await this.customers.createDocument({
      customerId,
      category: 'CUSTOMER_PAPER',
      customerPaperKind: dto.kind,
      classification: dto.classification,
      paperId: dto.paperId,
      uploadedByUserId: actor.id,
    });

    try {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Document',
        entityId: document.id,
        afterValue: {
          customerId,
          category: document.category,
          customerPaperKind: document.customerPaperKind,
          classification: document.classification,
          // ⛔ Not the file's name: it may name the person, and this trail is never corrected.
        },
      });
    } catch {
      // best-effort, same as create() above
    }

    return paperView(document);
  }

  async listDocuments(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<CustomerPaperView[]> {
    await this.findOwnedOrVisible(customerId, actor);
    const documents =
      await this.customers.findDocumentsByCustomerId(customerId);
    return documents.map(paperView);
  }

  /**
   * What a paper is: said where nobody has said, or corrected where somebody said it wrong.
   *
   * ⛔ Saying that a paper shows no national number opens it to everyone who reads the file, so whoever
   * takes the paper out of the identity papers holds the code that opens one (decision 241/6). The other
   * way, an identity card filed under another name, closes it and asks nothing more.
   */
  async sayDocumentKind(
    customerId: string,
    documentId: string,
    kind: CustomerPaperKind,
    actor: AuthenticatedUser,
  ): Promise<CustomerPaperView> {
    await this.findOwnedOrVisible(customerId, actor);
    const before = await this.customers.findCustomerDocument(
      customerId,
      documentId,
    );
    if (before === null || before.category !== 'CUSTOMER_PAPER') {
      throw this.noStoredFile(customerId, documentId);
    }
    if (before.customerPaperKind === kind) return paperView(before);
    const after = { ...before, customerPaperKind: kind };
    if (showsTheNationalNumber(before) && !showsTheNationalNumber(after)) {
      this.requireNationalIdReveal(actor);
    }
    const said = await this.customers.sayDocumentKind(
      customerId,
      documentId,
      before.customerPaperKind,
      kind,
    );
    if (!said) {
      throw new ConflictException(
        refusal(
          'CUSTOMER_PAPER_KIND_ALREADY_RECORDED',
          'Somebody else said what this paper is a moment ago.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Document',
      entityId: documentId,
      customerId,
      beforeValue: { customerPaperKind: before.customerPaperKind },
      afterValue: { customerPaperKind: kind },
    });
    return paperView(after);
  }

  private noStoredFile(customerId: string, documentId: string) {
    return new NotFoundException(
      `Customer ${customerId} has no stored file ${documentId}.`,
    );
  }

  /**
   * The paper itself, for whoever reads this customer's file. ⛔ Not an identity card or a passport:
   * the picture shows the national number, so it opens through `revealDocument` alone (decision 241/6).
   */
  async openDocument(
    customerId: string,
    documentId: string,
    actor: AuthenticatedUser,
  ): Promise<OpenedPaper & { fileName: string }> {
    await this.findOwnedOrVisible(customerId, actor);
    const document = await this.customers.findCustomerDocument(
      customerId,
      documentId,
    );
    if (document === null) throw this.noStoredFile(customerId, documentId);
    if (showsTheNationalNumber(document)) {
      this.requireNationalIdReveal(actor);
      // This address carries no reason, and a holder of the code still gives one.
      requireRevealReason('', 'an identity paper');
    }
    const opened = await this.papers.open(document.id, actor.id);
    if (opened === null) throw this.noStoredFile(customerId, documentId);
    return { ...opened, fileName: document.fileName };
  }

  /**
   * An identity card or a passport, opened as the national number is revealed: under the same code and
   * for a written reason, and the opening is on the record before the bytes leave.
   */
  async revealDocument(
    customerId: string,
    documentId: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<OpenedPaper & { fileName: string }> {
    this.requireNationalIdReveal(actor);
    requireRevealReason(reason, 'an identity paper');
    await this.findOwnedOrVisible(customerId, actor);
    const document = await this.customers.findCustomerDocument(
      customerId,
      documentId,
    );
    const opened = document
      ? await this.papers.open(document.id, actor.id, { reason })
      : null;
    if (document === null || opened === null) {
      throw this.noStoredFile(customerId, documentId);
    }
    return { ...opened, fileName: document.fileName };
  }
}

/** A paper of the customer's file as the screen is given it. */
export type CustomerPaperView = Document & {
  /** True where it opens only under the national number's code, for a written reason. */
  opensWithReason: boolean;
};

function paperView(document: Document): CustomerPaperView {
  return {
    ...document,
    opensWithReason: showsTheNationalNumber(document),
  };
}

/**
 * `YYYY-MM-DD` -> a `Date` at midnight UTC.
 *
 * `new Date('1990-05-14')` already parses as midnight UTC, and the column is a
 * Postgres DATE, so no timezone shift is possible. Written out rather than
 * inlined because getting this wrong silently moves a date of birth by a day
 * — and a screening discriminator that is one day out is worse than an absent
 * one: it makes a true match look contradicted.
 */
export function parseDateOnly(value: string | undefined): Date | undefined {
  return value ? new Date(`${value}T00:00:00.000Z`) : undefined;
}

/** One name per line, blanks dropped — the shape both the create and the edit send. */
export function cleanNames(names: readonly string[] | undefined): string[] {
  return (names ?? []).map((name) => name.trim()).filter((name) => name !== '');
}

/** OWNER DECISION 242/1 — the one answer for a prospect file whose lead was erased. */
function prospectOfAnErasedLead(): ConflictException {
  return new ConflictException(
    refusal(
      'PROSPECT_OF_AN_ERASED_LEAD',
      'The lead this prospect file was opened for was erased: no customer is made from it.',
    ),
  );
}
