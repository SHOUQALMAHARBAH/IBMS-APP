import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  CUSTOMER_ENTITY_KINDS,
  ENTITY_KIND_RULES,
  Prisma,
  type CustomerEntityKindCode,
  type ImportSheet,
  type InteractionChannel,
  type LanguagePreference,
} from '@ibms/db';
import { composeFullName } from '../../../common/person-name.util';
import {
  CustomerRepository,
  type CreateCustomerInput,
} from '../../../repositories/customer.repository';
import { AuditService } from '../../audit/audit.service';
import { encryptEntityFields } from '../../security/encrypted-fields';
import { EncryptionService } from '../../security/encryption.service';
import { IdentityDocumentKeyService } from '../../security/identity-document-key.service';
import { CustomerService, parseDateOnly } from '../customer.service';
import { ScreeningService } from '../screening.service';
import type { ImportReason, ParsedRow } from './import-row.config';

const orUndefined = (value: string | undefined): string | undefined =>
  value ? value : undefined;

/** The kind the row chose; an empty cell is a company. */
const kindOf = (values: ParsedRow): CustomerEntityKindCode =>
  CUSTOMER_ENTITY_KINDS.find((k) => k === values.entityKind) ?? 'COMPANY';

const KINDS_WITH_OWNERS = CUSTOMER_ENTITY_KINDS.filter(
  (k) => ENTITY_KIND_RULES[k].owners !== 'NONE',
);

export interface LandedCustomer {
  customerId: string;
  kycRecordId: string;
}

/** Writing one row into the book: used by the import of a file and by the correction of a row. */
@Injectable()
export class ImportLandingService {
  private readonly logger = new Logger(ImportLandingService.name);

  constructor(
    private readonly customers: CustomerRepository,
    private readonly customerService: CustomerService,
    private readonly documentKeys: IdentityDocumentKeyService,
    private readonly encryption: EncryptionService,
    private readonly screening: ScreeningService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Who already holds this row's name, number or passport.
   *
   * A person is recognised by NAME, as the create screen does, and one passport of one nationality is
   * one person. A company is its registration number; without one, its name is all there is.
   */
  async duplicates(input: {
    sheet: ImportSheet;
    values: ParsedRow;
    organizationId: string;
    /** Somebody looked and said it is another person who shares the name. */
    differentPerson?: boolean;
  }): Promise<{ reasons: ImportReason[]; collidedWithCustomerId?: string }> {
    const { sheet, values, organizationId } = input;
    const reasons: ImportReason[] = [];
    let collidedWithCustomerId: string | undefined;
    const add = (
      code: ImportReason['code'],
      found: { id: string; legalName: string } | null,
      field?: ImportReason['field'],
    ) => {
      if (!found) return;
      reasons.push({ code, field, params: { name: found.legalName } });
      collidedWithCustomerId ??= found.id;
    };

    if (sheet === 'INDIVIDUALS') {
      const legalName = personNameOf(values);
      if (legalName !== '' && !input.differentPerson) {
        add(
          'NAME_ALREADY_RECORDED',
          await this.customers.findCanonicalCollision(organizationId, {
            customerType: 'INDIVIDUAL',
            legalName,
          }),
        );
      }
      if (values.nationalId) {
        add(
          'NATIONAL_NUMBER_ALREADY_RECORDED',
          await this.customers.findByNationalNumber({
            nationalNumberKeys: this.documentKeys.nationalNumberForLookup(
              values.nationalId,
            ),
          }),
          'nationalId',
        );
      }
      if (values.passportNumber && values.nationality) {
        add(
          'PASSPORT_ALREADY_RECORDED',
          await this.customers.findByPassport({
            nationality: values.nationality,
            passportKeys: this.documentKeys.forLookup(values.passportNumber),
          }),
        );
      }
    }
    if (sheet === 'COMPANIES') {
      const byNumber = await this.customers.findCanonicalCollision(
        organizationId,
        {
          customerType: 'CORPORATE',
          registrationNumber: orUndefined(values.registrationNumber),
          entityKind: kindOf(values),
        },
      );
      add('REGISTRATION_ALREADY_RECORDED', byNumber);
      if (!byNumber && values.legalName) {
        add(
          'COMPANY_ALREADY_RECORDED',
          await this.customers.findSameNamedCompanyWithoutNumber(
            organizationId,
            values.legalName,
            Boolean(values.registrationNumber),
            kindOf(values),
          ),
        );
      }
    }
    return { reasons, collidedWithCustomerId };
  }

  /** The company an owner row names, in the office — which includes the ones this file just landed. */
  async companyOfOwner(
    values: ParsedRow,
    organizationId: string,
  ): Promise<{ id: string } | null> {
    if (!values.companyRegistrationNumber) return null;
    // An owner's row names a number and not a kind; a company is looked for first.
    for (const entityKind of KINDS_WITH_OWNERS) {
      const found = await this.customers.findCanonicalCollision(
        organizationId,
        {
          customerType: 'CORPORATE',
          registrationNumber: values.companyRegistrationNumber,
          entityKind,
        },
      );
      if (found) return found;
    }
    return null;
  }

  async ownerDuplicates(
    values: ParsedRow,
    companyId: string,
  ): Promise<ImportReason[]> {
    const sameName = await this.customers.findUboByCanonicalPersonName(
      companyId,
      personNameOf(values),
    );
    if (sameName) {
      return [
        { code: 'OWNER_ALREADY_RECORDED', params: { name: sameName.fullName } },
      ];
    }
    if (!values.passportNumber || !values.nationality) return [];
    const samePassport = await this.customers.findUboByPassport({
      customerId: companyId,
      nationality: values.nationality,
      passportKeys: this.documentKeys.forLookup(values.passportNumber),
    });
    return samePassport
      ? [
          {
            code: 'PASSPORT_ALREADY_RECORDED',
            params: { name: samePassport.fullName },
          },
        ]
      : [];
  }

  async landCustomer(input: {
    sheet: 'INDIVIDUALS' | 'COMPANIES';
    values: ParsedRow;
    ownerUserId: string;
    actorUserId: string;
    batchId: string;
  }): Promise<LandedCustomer> {
    const { values, actorUserId } = input;
    const id = randomUUID();
    const context = {
      userId: actorUserId,
      entityType: 'Customer',
      entityId: id,
    };
    const isPerson = input.sheet === 'INDIVIDUALS';
    const sealed = await encryptEntityFields(
      this.encryption,
      'Customer',
      {
        contactPhoneEnc: orUndefined(values.contactPhone),
        contactEmailEnc: orUndefined(values.contactEmail),
      },
      context,
    );
    const shared = {
      id,
      ...sealed,
      nationality: orUndefined(values.nationality),
      country: orUndefined(values.country),
      relationshipPurpose: orUndefined(values.relationshipPurpose),
      taxRegistrationNumber: orUndefined(values.taxRegistrationNumber),
      languagePreference: (orUndefined(values.languagePreference) ??
        'AR') as LanguagePreference,
      preferredContactChannel: orUndefined(values.preferredContactChannel) as
        InteractionChannel | undefined,
      ownerUserId: input.ownerUserId,
      source: 'LEGACY_IMPORT' as const,
    };
    const data: CreateCustomerInput = isPerson
      ? {
          ...shared,
          ...(await this.customerService.sealNationalNumber(
            orUndefined(values.nationalId),
            context,
          )),
          ...(await this.customerService.sealPassport(
            orUndefined(values.passportNumber),
            context,
          )),
          customerType: 'INDIVIDUAL',
          legalName: personNameOf(values),
          ...personParts(values),
          dateOfBirth: parseDateOnly(orUndefined(values.dateOfBirth)),
          placeOfBirth: orUndefined(values.placeOfBirth),
          currentAddress: orUndefined(values.currentAddress),
          permanentAddress: orUndefined(values.permanentAddress),
        }
      : {
          ...shared,
          customerType: 'CORPORATE',
          entityKind: kindOf(values),
          legalName: values.legalName,
          registrationNumber: orUndefined(values.registrationNumber),
          establishmentNationalNumber: orUndefined(
            values.establishmentNationalNumber,
          ),
          legalFormCode: orUndefined(values.legalForm),
          capitalAmount: values.capitalAmount
            ? new Prisma.Decimal(values.capitalAmount)
            : undefined,
          registrationDate: parseDateOnly(orUndefined(values.registrationDate)),
          registeredAddress: orUndefined(values.registeredAddress),
          natureOfBusiness: orUndefined(values.natureOfBusiness),
          seniorManagementNames: values.seniorManagementNames
            ? values.seniorManagementNames.split('\n')
            : [],
        };
    const { kycRecordId } = await this.customers.createWithKycFile(
      data,
      actorUserId,
    );
    await this.record(actorUserId, id, {
      customerType: data.customerType,
      entityKind: data.entityKind,
      legalName: data.legalName,
      source: 'LEGACY_IMPORT',
      importBatchId: input.batchId,
    });
    return { customerId: id, kycRecordId };
  }

  async landOwner(input: {
    values: ParsedRow;
    companyId: string;
    actorUserId: string;
    batchId: string;
  }): Promise<void> {
    const { values, companyId, actorUserId } = input;
    const id = randomUUID();
    const context = {
      userId: actorUserId,
      entityType: 'UltimateBeneficialOwner',
      entityId: id,
    };
    const { nationalIdEnc } = await encryptEntityFields(
      this.encryption,
      'UltimateBeneficialOwner',
      { nationalIdEnc: orUndefined(values.nationalId) },
      context,
    );
    const fullName = personNameOf(values);
    const isPep = values.isPep === 'true';
    await this.customers.createUbo({
      id,
      customerId: companyId,
      fullName,
      ...personParts(values),
      nationalIdEnc,
      ...(await this.customerService.sealPassport(
        orUndefined(values.passportNumber),
        context,
      )),
      address: orUndefined(values.address),
      nationality: orUndefined(values.nationality),
      dateOfBirth: parseDateOnly(orUndefined(values.dateOfBirth)),
      ownershipPercent: values.ownershipPercent
        ? new Prisma.Decimal(values.ownershipPercent)
        : undefined,
      isAuthorizedSignatory: values.isAuthorizedSignatory === 'true',
      isPep,
    });
    await this.record(actorUserId, companyId, {
      uboId: id,
      fullName,
      isPep,
      importBatchId: input.batchId,
    });
  }

  /**
   * One screening of one customer, its owners included. A failure is REPORTED and never undoes the
   * row: the customer stays PENDING_KYC and the file says what is owed.
   */
  async screen(
    kycRecordId: string,
    actorUserId: string,
  ): Promise<{ screened: boolean; reason?: ImportReason }> {
    try {
      const run = await this.screening.run(kycRecordId, actorUserId);
      return run.matchesTruncated
        ? { screened: true, reason: { code: 'SCREENING_NOT_WHOLE' } }
        : { screened: true };
    } catch (err) {
      this.logger.error(
        `Import: KYC file ${kycRecordId} was created but NOT screened (${(err as Error).message}). The recurring re-screen batch will pick it up.`,
      );
      return { screened: false, reason: { code: 'NOT_SCREENED' } };
    }
  }

  private async record(
    userId: string,
    customerId: string,
    afterValue: Prisma.InputJsonObject,
  ): Promise<void> {
    try {
      await this.audit.record({
        userId,
        action: 'CREATE',
        entityType: 'Customer',
        entityId: customerId,
        afterValue,
      });
    } catch (err) {
      // The customer is already written; reporting a failure now would invite a second copy.
      this.logger.error(
        `Import: the audit row of customer ${customerId} failed: ${(err as Error).message}`,
      );
    }
  }
}

function personParts(values: ParsedRow) {
  return {
    givenName: values.givenName,
    fatherName: orUndefined(values.fatherName),
    grandfatherName: orUndefined(values.grandfatherName),
    familyName: values.familyName,
  };
}

function personNameOf(values: ParsedRow): string {
  return composeFullName(personParts(values));
}
