import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  ENTITY_FIELDS,
  ENTITY_KIND_RULES,
  fileKindOf,
  kindHoldsField,
  Prisma,
  type Customer,
  type CustomerEntityKindCode,
  type InsuredPerson,
} from '@ibms/db';
import { CountryRepository } from '../../repositories/country.repository';
import {
  CustomerRepository,
  type CustomerFileDetails,
} from '../../repositories/customer.repository';
import { KycRecordRepository } from '../../repositories/kyc-record.repository';
import { refusal } from '../../common/domain-refusal-codes';
import { duplicatePersonConflict } from '../../common/duplicate-person-conflict';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EncryptionService } from '../security/encryption.service';
import { SensitiveFieldRevealService } from '../security/sensitive-field-reveal.service';
import {
  assertTenDigits,
  cleanNames,
  CustomerService,
  parseDateOnly,
  type MaskedCustomer,
  type MaskedUbo,
} from './customer.service';
import type {
  CreateInsuredPersonDto,
  CustomerFileDetailsDto,
  UpdateUboDto,
} from './dto/customer-file-details.dto';
import { ScreeningService } from './screening.service';
import type { NamedCodeRow } from '../../repositories/reference-row.repository';

/** Which kind of customer each field belongs to; a field on the other kind is refused rather than
 * stored where no screen shows it. */
const PERSON_ONLY = [
  'placeOfBirth',
  'currentAddress',
  'permanentAddress',
  'nationalId',
] as const;
const COMPANY_ONLY = [
  ...ENTITY_FIELDS.filter((f) => f !== 'registeredAddress'),
  'entityKind',
] as const;

/** The columns of an entity that the kind has no place for, emptied. */
function withoutFieldsOfAnother(
  kind: CustomerEntityKindCode,
): CustomerFileDetails {
  const gone = ENTITY_FIELDS.filter(
    (field) => field !== 'registeredAddress' && !kindHoldsField(kind, field),
  );
  return Object.fromEntries(
    gone.map((field) => [field, field === 'seniorManagementNames' ? [] : null]),
  );
}

export type InsuredPersonView = Omit<
  InsuredPerson,
  | 'organizationId'
  | 'nationalIdEnc'
  | 'passportNumberEnc'
  | 'passportNumberKey'
  | 'classification'
> & {
  nationalId: string | null;
  passportNumber: string | null;
  nationalityNameAr: string | null;
};

/**
 * MODULE 3 PART 1 — completing the customer's file after it is saved: the descriptive fields, the
 * owners' missing details, and the people insured under the customer.
 *
 * Beside `CustomerService` rather than inside it, and through its public pieces (visibility, the
 * passport seal, the one masked view), so there is one answer to each of those questions.
 */
@Injectable()
export class CustomerFileDetailsService {
  private readonly logger = new Logger(CustomerFileDetailsService.name);

  constructor(
    private readonly customerService: CustomerService,
    private readonly customers: CustomerRepository,
    private readonly countries: CountryRepository,
    private readonly kycRecords: KycRecordRepository,
    private readonly screening: ScreeningService,
    private readonly encryption: EncryptionService,
    private readonly reveal: SensitiveFieldRevealService,
    private readonly audit: AuditService,
  ) {}

  /** The lists the customer forms choose from, by Arabic name. A stopped row is marked: it names what
   * an old file holds and is not offered. */
  async formLists(): Promise<{
    countries: NamedCodeRow[];
    legalForms: NamedCodeRow[];
  }> {
    const [countries, legalForms] = await Promise.all([
      this.countries.list(),
      this.customers.listLegalForms(),
    ]);
    return { countries, legalForms };
  }

  async update(
    customerId: string,
    dto: CustomerFileDetailsDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedCustomer> {
    const customer = await this.customerService.findOwnedOrVisible(
      customerId,
      actor,
    );
    const { openedAt, nationalId, registrationNumber, ...rest } = dto;
    const sent = Object.entries({ ...rest, nationalId, registrationNumber })
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field);
    if (sent.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_FILE_NOTHING_TO_SAVE',
          `Customer ${customerId}: no field was sent.`,
        ),
      );
    }
    const before = fileKindOf(customer);
    const kind = before === 'INDIVIDUAL' ? before : (dto.entityKind ?? before);
    const misplaced = sent.filter((field) =>
      kind === 'INDIVIDUAL'
        ? COMPANY_ONLY.some((f) => f === field)
        : PERSON_ONLY.some((f) => f === field) ||
          (ENTITY_FIELDS.some((f) => f === field) &&
            dto[field as keyof CustomerFileDetailsDto] !== null &&
            !kindHoldsField(kind, field)),
    );
    if (misplaced.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_FIELD_NOT_FOR_THIS_KIND',
          `Customer ${customerId} is ${kind}: ${misplaced.join(', ')} do not apply.`,
        ),
      );
    }
    await this.customerService.assertCountriesKnown(
      [dto.country],
      [customer.country],
    );
    await this.customerService.assertCompanyFields(dto, customer.legalFormCode);

    const kindChanges = kind !== before && kind !== 'INDIVIDUAL';
    if (kindChanges) await this.assertKindMayChange(customer, kind, actor);

    // Refused BEFORE anything is written, so a refusal never leaves half the form saved. The write
    // below repeats the question, which is what makes it hold for two people at once.
    if (
      (nationalId !== undefined && customer.nationalIdEnc) ||
      (registrationNumber !== undefined && customer.registrationNumber)
    ) {
      throw this.alreadyRecorded(`Customer ${customerId}`);
    }
    await this.customerService.assertNationalNumber(
      nationalId,
      customer.nationality,
      customerId,
    );

    const details: CustomerFileDetails = {
      placeOfBirth: rest.placeOfBirth,
      currentAddress: rest.currentAddress,
      permanentAddress: rest.permanentAddress,
      relationshipPurpose: rest.relationshipPurpose,
      country: rest.country,
      legalFormCode: rest.legalFormCode,
      capitalAmount:
        rest.capitalAmount == null
          ? rest.capitalAmount
          : new Prisma.Decimal(rest.capitalAmount),
      registrationDate:
        rest.registrationDate == null
          ? rest.registrationDate
          : parseDateOnly(rest.registrationDate),
      establishmentNationalNumber: rest.establishmentNationalNumber,
      seniorManagementNames:
        rest.seniorManagementNames === undefined
          ? undefined
          : cleanNames(rest.seniorManagementNames),
      natureOfBusiness: rest.natureOfBusiness,
      taxRegistrationNumber: rest.taxRegistrationNumber,
      foundingInstrument: rest.foundingInstrument,
      registrationAuthority: rest.registrationAuthority,
      fundingSources: rest.fundingSources,
      authorizedSignatory: rest.authorizedSignatory,
      entityDescription: rest.entityDescription,
      // Last: what the new kind has no place for leaves the file with the old one.
      ...(kindChanges
        ? { entityKind: kind, ...withoutFieldsOfAnother(kind) }
        : {}),
    };
    const saved = await this.customers.updateFileDetails(
      customerId,
      details,
      openedAt ? new Date(openedAt) : undefined,
    );
    if (!saved) throw this.changedMeanwhile(customerId);
    await this.fillIdentifiers(
      customer,
      { nationalId, registrationNumber, entityKind: dto.entityKind },
      actor,
    );

    await this.record(actor, 'UPDATE', customerId, {
      // WHICH fields, never their values: an audit row can never be erased, and an address is
      // personal data an erasure request has to be able to reach.
      fileDetailsChanged: sent,
      ...(kindChanges ? { entityKind: kind, previousKind: before } : {}),
    });
    return this.customerService.get(customerId, actor);
  }

  async updateUbo(
    customerId: string,
    uboId: string,
    dto: UpdateUboDto,
    actor: AuthenticatedUser,
  ): Promise<MaskedUbo & { rescreened: boolean }> {
    await this.customerService.findOwnedOrVisible(customerId, actor);
    const ubo = await this.customers.findUbo(customerId, uboId);
    if (!ubo) throw new NotFoundException('Beneficial owner not found');

    const sent = Object.entries(dto)
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field);
    if (sent.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_FILE_NOTHING_TO_SAVE',
          `Owner ${uboId}: no field was sent.`,
        ),
      );
    }
    if (
      (dto.nationality !== undefined && ubo.nationality !== null) ||
      (dto.dateOfBirth !== undefined && ubo.dateOfBirth !== null) ||
      (dto.nationalId !== undefined && ubo.nationalIdEnc !== null) ||
      (dto.passportNumber !== undefined && ubo.passportNumberEnc !== null)
    ) {
      throw this.alreadyRecorded(`Owner ${uboId}`);
    }
    await this.customerService.assertCountriesKnown([dto.nationality]);
    assertTenDigits(dto.nationalId, dto.nationality ?? ubo.nationality);
    await this.customerService.assertUboPassportFree(
      customerId,
      dto.passportNumber,
      dto.nationality ?? ubo.nationality,
      uboId,
    );

    const context = {
      userId: actor.id,
      entityType: 'UltimateBeneficialOwner',
      entityId: uboId,
    };
    try {
      await this.customers.updateUbo(uboId, {
        address: dto.address,
        nationality: dto.nationality,
        dateOfBirth: parseDateOnly(dto.dateOfBirth),
        nationalIdEnc: dto.nationalId
          ? await this.encryption.encrypt('pii', dto.nationalId, {
              ...context,
              field: 'nationalIdEnc',
            })
          : undefined,
        ...(await this.customerService.sealPassport(
          dto.passportNumber,
          context,
        )),
      });
    } catch (err) {
      const conflict = duplicatePersonConflict(err);
      if (conflict) throw conflict;
      throw err;
    }

    const identityChanged = sent.some((field) => field !== 'address');
    const rescreened = identityChanged
      ? await this.rescreen(customerId, actor.id)
      : false;
    await this.record(actor, 'UPDATE', customerId, {
      uboId,
      ownerFieldsChanged: sent,
      rescreened,
    });
    const after = await this.customers.findUbo(customerId, uboId);
    if (!after) throw new NotFoundException('Beneficial owner not found');
    return {
      ...(await this.customerService.toMaskedUbo(after, actor.id)),
      rescreened,
    };
  }

  async listInsuredPersons(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<InsuredPersonView[]> {
    await this.customerService.findOwnedOrVisible(customerId, actor);
    const people = await this.customers.findInsuredPersons(customerId);
    return Promise.all(people.map((p) => this.presentInsured(p, actor.id)));
  }

  async addInsuredPerson(
    customerId: string,
    dto: CreateInsuredPersonDto,
    actor: AuthenticatedUser,
  ): Promise<InsuredPersonView & { rescreened: boolean }> {
    await this.customerService.findOwnedOrVisible(customerId, actor);
    await this.customerService.assertCountriesKnown([dto.nationality]);
    assertTenDigits(dto.nationalId, dto.nationality);
    const id = randomUUID();
    const context = {
      userId: actor.id,
      entityType: 'InsuredPerson',
      entityId: id,
    };
    const person = await this.customers.createInsuredPerson({
      id,
      customerId,
      role: dto.role,
      fullName: dto.fullName,
      nationality: dto.nationality,
      dateOfBirth: parseDateOnly(dto.dateOfBirth),
      nationalIdEnc: dto.nationalId
        ? await this.encryption.encrypt('pii', dto.nationalId, {
            ...context,
            field: 'nationalIdEnc',
          })
        : undefined,
      ...(await this.customerService.sealPassport(dto.passportNumber, context)),
    });
    const rescreened = await this.rescreen(customerId, actor.id);
    await this.record(actor, 'CREATE', customerId, {
      insuredPersonId: id,
      role: dto.role,
      rescreened,
    });
    return { ...(await this.presentInsured(person, actor.id)), rescreened };
  }

  /** Request 185 — an owner already recorded is not hidden by calling the customer a government body,
   * and a number another customer of the new kind holds is not taken by the change. */
  private async assertKindMayChange(
    customer: Customer,
    kind: CustomerEntityKindCode,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (ENTITY_KIND_RULES[kind].owners === 'NONE') {
      const owners = await this.customers.findUbosByCustomerId(customer.id);
      if (owners.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'CUSTOMER_KIND_CHANGE_HAS_OWNERS',
            `Customer ${customer.id} has a recorded beneficial owner and cannot become ${kind}.`,
            { name: owners[0].fullName },
          ),
        );
      }
    }
    if (
      customer.registrationNumber &&
      kindHoldsField(kind, 'registrationNumber')
    ) {
      await this.assertNumberFree(
        customer,
        customer.registrationNumber,
        kind,
        actor,
      );
    }
  }

  private async assertNumberFree(
    customer: Customer,
    registrationNumber: string,
    entityKind: CustomerEntityKindCode | null,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const holder = await this.customers.findCanonicalCollision(
      actor.organizationId,
      { customerType: 'CORPORATE', registrationNumber, entityKind },
    );
    if (!holder || holder.id === customer.id) return;
    throw new ConflictException(
      refusal(
        'CUSTOMER_REGISTRATION_NUMBER_ALREADY_RECORDED',
        `This registration number is already recorded on customer ${holder.id}.`,
        { name: holder.legalName },
      ),
    );
  }

  private async fillIdentifiers(
    customer: Customer,
    dto: {
      nationalId?: string;
      registrationNumber?: string;
      entityKind?: CustomerEntityKindCode;
    },
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (dto.nationalId !== undefined) {
      const sealed = await this.customerService.sealNationalNumber(
        dto.nationalId,
        { userId: actor.id, entityType: 'Customer', entityId: customer.id },
      );
      try {
        if (
          !(await this.customers.fillEmptyIdentifier(
            customer.id,
            'nationalIdEnc',
            sealed.nationalIdEnc!,
            sealed.nationalIdKey,
          ))
        ) {
          throw this.alreadyRecorded(`Customer ${customer.id}`);
        }
      } catch (err) {
        const conflict = duplicatePersonConflict(err);
        if (conflict) throw conflict;
        throw err;
      }
    }
    if (dto.registrationNumber !== undefined) {
      await this.assertNumberFree(
        customer,
        dto.registrationNumber,
        dto.entityKind ?? customer.entityKind,
        actor,
      );
      try {
        if (
          !(await this.customers.fillEmptyIdentifier(
            customer.id,
            'registrationNumber',
            dto.registrationNumber,
          ))
        ) {
          throw this.alreadyRecorded(`Customer ${customer.id}`);
        }
      } catch (err) {
        const conflict = duplicatePersonConflict(err);
        if (conflict) throw conflict;
        throw err;
      }
    }
  }

  /** Best-effort, as in `CustomerService.correctIdentifiers`: a file whose people changed and whose
   * screening did not re-run raises `IDENTITY_CHANGED_SINCE_SCREENING`, so its next decision is held. */
  private async rescreen(
    customerId: string,
    actorUserId: string,
  ): Promise<boolean> {
    const kyc = await this.kycRecords.findLatestByCustomerId(customerId);
    if (!kyc) return false;
    try {
      await this.screening.run(kyc.id, actorUserId);
      return true;
    } catch (err) {
      this.logger.error(
        `Customer ${customerId}: re-screening KYC file ${kyc.id} failed: ${(err as Error).message}. The screening hold will refuse the next decision on that file.`,
      );
      return false;
    }
  }

  private async presentInsured(
    person: InsuredPerson,
    actorUserId: string,
  ): Promise<InsuredPersonView> {
    const masked = async (
      field: 'nationalIdEnc' | 'passportNumberEnc',
    ): Promise<string | null> => {
      const cipher = person[field];
      if (!cipher) return null;
      return this.reveal.mask(
        await this.encryption.decrypt('pii', cipher, {
          userId: actorUserId,
          entityType: 'InsuredPerson',
          entityId: person.id,
          field,
        }),
      );
    };
    return {
      id: person.id,
      customerId: person.customerId,
      policyId: person.policyId,
      role: person.role,
      fullName: person.fullName,
      dateOfBirth: person.dateOfBirth,
      nationality: person.nationality,
      nationalityNameAr: await this.countries.nameArForCode(person.nationality),
      createdAt: person.createdAt,
      nationalId: await masked('nationalIdEnc'),
      passportNumber: await masked('passportNumberEnc'),
    };
  }

  private alreadyRecorded(subject: string): ConflictException {
    return new ConflictException(
      refusal(
        'CUSTOMER_IDENTIFIER_ALREADY_RECORDED',
        `${subject}: this identity number is already on record; it can be filled in only where there is none.`,
      ),
    );
  }

  private changedMeanwhile(customerId: string): ConflictException {
    return new ConflictException(
      refusal(
        'CUSTOMER_FILE_CHANGED_MEANWHILE',
        `Customer ${customerId} was changed after this form was opened.`,
      ),
    );
  }

  private async record(
    actor: AuthenticatedUser,
    action: 'CREATE' | 'UPDATE',
    customerId: string,
    afterValue: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.record({
        userId: actor.id,
        action,
        entityType: 'Customer',
        entityId: customerId,
        afterValue: afterValue as Prisma.InputJsonObject,
      });
    } catch {
      // Best-effort, as every audit call in `CustomerService`: the work is already committed.
    }
  }
}
