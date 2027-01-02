import { DeadlineExtensionService } from '../calendar/deadline-extension.service';
import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { DataSubjectRequest } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
} from '../../common/plain-workbook';
import {
  CustomerCopyRepository,
  type CustomerCopyData,
} from '../../repositories/customer-copy.repository';
import { DsrRepository } from '../../repositories/dsr.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  openedPayload,
  type SealedDisability,
} from '../customer/customer-disability.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { isoDay } from '../regulatory-returns/regulatory-returns.config';
import { EncryptionService } from '../security/encryption.service';
import { ConsentService } from './consent.service';
import {
  COPY_SECTIONS,
  customerCopySheets,
  type OpenedForCopy,
} from './customer-copy.config';
import { isDsrClosed, isDsrProcessed } from './dsr.config';
import {
  endsConsents,
  keepingYears,
  standsToday,
  type ErasureAnswer,
} from './dsr-handling.config';

export interface DsrOutcomeView {
  outcome: string;
  reason: string;
  touched: string[];
  recordedByName: string | null;
  recordedAt: string;
}

export interface DsrHandlingView {
  id: string;
  type: string;
  status: string;
  requestText: string | null;
  receivedAt: string;
  slaDueAt: string;
  /** Owner decision 200/5 — a holiday the office declared moved that day. */
  extendedByOfficeHoliday: boolean;
  identityVerified: boolean;
  /** Null for a request of an insured person, whose own file this office does not keep. */
  customer: {
    id: string;
    customerNumber: number;
    legalName: string;
    erased: boolean;
  } | null;
  insuredPersonName: string | null;
  outcomes: DsrOutcomeView[];
  /** ACCESS: what the file contains — the same list for everybody — and when it was last handed over. */
  copy: {
    sections: string[];
    takenAt: string | null;
    /** Owner decision 242/7 — how the copy was handed over, where the office wrote it. */
    handedOverNote: string | null;
  } | null;
  /** CORRECTION: how many corrections of the customer's file name this request. */
  correctionsRecorded: number | null;
  erasure: { answer: ErasureAnswer; keptYears: number } | null;
  /** OBJECTION, RESTRICTION, CONSENT_WITHDRAWAL: his consents that stand, and those taken back since. */
  consents:
    | {
        id: string;
        purpose: string;
        isMarketing: boolean;
        stands: boolean;
        grantedAt: string | null;
        withdrawnAt: string | null;
      }[]
    | null;
}

/**
 * MODULE 11 ITEM 12 — answering a data-subject request: the read behind the request's own page, the
 * customer's copy, and taking back a consent because he asked.
 *
 * The request's states, its clock and its two-person closure stay in `DsrService`.
 */
@Injectable()
export class DsrHandlingService {
  constructor(
    private readonly repo: DsrRepository,
    private readonly copies: CustomerCopyRepository,
    private readonly organizations: OrganizationRepository,
    private readonly consents: ConsentService,
    private readonly users: UserRepository,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly extensions: DeadlineExtensionService,
  ) {}

  async read(id: string, actor: AuthenticatedUser): Promise<DsrHandlingView> {
    const dsr = await this.load(id);
    const customer = dsr.customerId
      ? await this.repo.customerFile(dsr.customerId)
      : null;
    const outcomes = await this.repo.outcomesOf(id);
    const names = await this.users.displayNamesForUserIds(
      outcomes.map((o) => o.recordedByUserId),
    );
    const copyTakenAt =
      dsr.type === 'ACCESS' ? await this.repo.copyTakenAt(id) : null;
    const consents = endsConsents(dsr.type)
      ? await this.repo.consentsOfSubject(dsr)
      : null;
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'DataSubjectRequest',
      entityId: id,
      customerId: dsr.customerId,
      isSensitiveDataAccess: true,
    });
    return {
      id: dsr.id,
      type: dsr.type,
      status: dsr.status,
      requestText: dsr.requestText,
      receivedAt: dsr.receivedAt.toISOString(),
      slaDueAt: dsr.slaDueAt.toISOString(),
      extendedByOfficeHoliday: (
        await this.extensions.extendedRecords('DataSubjectRequest', [id])
      ).has(id),
      identityVerified: dsr.identityVerifiedAt !== null,
      customer: customer && {
        id: customer.id,
        customerNumber: customer.customerNumber,
        legalName: customer.legalName,
        erased: customer.identityErasedAt !== null,
      },
      insuredPersonName: dsr.insuredPersonId
        ? await this.repo.insuredPersonName(dsr.insuredPersonId)
        : null,
      outcomes: outcomes.map((o) => ({
        outcome: o.outcome,
        reason: o.reason,
        touched: o.touched,
        recordedByName: names.get(o.recordedByUserId) ?? null,
        recordedAt: o.recordedAt.toISOString(),
      })),
      copy:
        dsr.type === 'ACCESS'
          ? {
              sections: [...COPY_SECTIONS],
              takenAt: copyTakenAt?.toISOString() ?? null,
              handedOverNote: dsr.copyHandedOverNote,
            }
          : null,
      correctionsRecorded:
        dsr.type === 'CORRECTION' ? await this.repo.correctionsFor(id) : null,
      erasure:
        dsr.type === 'DELETION' && customer
          ? await this.erasureAnswer(customer, actor.organizationId)
          : null,
      consents:
        consents
          ?.filter((c) => c.granted)
          .map((c) => ({
            id: c.id,
            purpose: c.purpose,
            isMarketing: c.isMarketing,
            stands: standsToday(c),
            grantedAt: c.grantedAt?.toISOString() ?? null,
            withdrawnAt: c.withdrawnAt?.toISOString() ?? null,
          })) ?? null,
    };
  }

  private async erasureAnswer(
    customer: { id: string; identityErasedAt: Date | null },
    organizationId: string,
  ): Promise<{ answer: ErasureAnswer; keptYears: number }> {
    const keptYears = keepingYears(await this.repo.customerFilePeriod());
    if (customer.identityErasedAt !== null) {
      return { answer: 'ERASED', keptYears };
    }
    const standing = await this.repo.erasureStanding(
      organizationId,
      customer.id,
    );
    return {
      // Anything the function may one day answer that is not one of these reads as «not yet», which
      // is the answer that promises nothing.
      answer:
        standing === 'DUE' || standing === 'COURT_HOLD' ? standing : 'NOT_DUE',
      keptYears,
    };
  }

  /**
   * The file the office hands him. Made when asked for and streamed, never stored: a stored copy is
   * one more place his data would have to be erased from.
   */
  async copy(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
    const dsr = await this.load(id);
    if (dsr.type !== 'ACCESS') {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_IS_FOR_ACCESS_ONLY',
          `Request ${id} is ${dsr.type}: a copy of his data answers a request to see it.`,
        ),
      );
    }
    this.assertIdentityVerified(dsr);
    if (dsr.customerId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_NEEDS_A_CUSTOMER',
          `Request ${id} is an insured person's: his data stands on another customer's file.`,
        ),
      );
    }
    const customer = await this.repo.customerFile(dsr.customerId);
    if (!customer) {
      throw new NotFoundException(`Customer ${dsr.customerId} not found.`);
    }
    if (customer.identityErasedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'CUSTOMER_IDENTITY_ERASED',
          `Customer number ${customer.customerNumber} had his identity erased. There is nothing left to copy.`,
        ),
      );
    }

    const data = await this.copies.everythingAbout(dsr.customerId);
    const office = await this.organizations.findById(actor.organizationId);
    const today = todayInJordan();
    const bytes = buildPlainWorkbook(
      customerCopySheets(
        data,
        await this.open(data, actor),
        office?.legalNameAr ?? '',
        today,
      ),
    );
    // Before the bytes leave, and without a catch: a copy that cannot be recorded is not given.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'DataSubjectRequest',
      entityId: id,
      afterValue: { customerId: dsr.customerId, byteSize: bytes.byteLength },
      customerId: dsr.customerId,
      isSensitiveDataAccess: true,
    });
    return {
      bytes,
      contentType: XLSX_CONTENT_TYPE,
      fileName: `نسخة-بيانات-العميل-${customer.customerNumber}-${isoDay(today)}.xlsx`,
    };
  }

  /** Takes back one consent because this request asked. The register's own two steps, both kept. */
  async withdrawConsent(
    id: string,
    consentId: string,
    actor: AuthenticatedUser,
  ): Promise<DsrHandlingView> {
    const dsr = await this.load(id);
    if (isDsrClosed(dsr.status) || isDsrProcessed(dsr.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_STATE_FORBIDS_THAT_STEP',
          `Request ${id} is ${dsr.status}: its outcome is already recorded.`,
        ),
      );
    }
    const rows = endsConsents(dsr.type)
      ? await this.repo.consentsOfSubject(dsr)
      : [];
    if (!rows.some((row) => row.id === consentId)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_CONSENT_NOT_OF_THIS_REQUEST',
          `Consent ${consentId} is not one that request ${id} may take back.`,
        ),
      );
    }
    this.assertIdentityVerified(dsr);
    await this.consents.requestWithdrawal(consentId, actor.id);
    await this.consents.confirmWithdrawal(consentId, actor.id);
    return this.read(id, actor);
  }

  /** Every sealed value the file prints, with one key-use row for the lot. */
  private async open(
    data: CustomerCopyData,
    actor: AuthenticatedUser,
  ): Promise<OpenedForCopy> {
    const c = data.customer;
    const [nationalNumber, passportNumber, phone, email, disability, ...rest] =
      await this.encryption.decryptMany(
        'pii',
        [
          c.nationalIdEnc,
          c.passportNumberEnc,
          c.contactPhoneEnc,
          c.contactEmailEnc,
          data.disability?.payloadEnc ?? null,
          ...data.corrections.flatMap((row) => [
            row.beforeValueEnc,
            row.afterValueEnc,
          ]),
        ],
        {
          userId: actor.id,
          entityType: 'Customer',
          entityId: c.id,
          field: 'customerCopy',
        },
      );
    return {
      nationalNumber,
      passportNumber,
      phone,
      email,
      disability:
        disability === null
          ? null
          : openedPayload(JSON.parse(disability) as SealedDisability),
      corrections: data.corrections.map((_, i) => ({
        before: rest[i * 2] ?? null,
        after: rest[i * 2 + 1] ?? null,
      })),
    };
  }

  private assertIdentityVerified(dsr: DataSubjectRequest): void {
    if (dsr.identityVerifiedAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_IDENTITY_NOT_VERIFIED_YET',
          `Request ${dsr.id}: who asked has not been verified, so nothing is given or changed on his word.`,
        ),
      );
    }
  }

  private async load(id: string) {
    const dsr = await this.repo.findById(id);
    if (!dsr) {
      throw new NotFoundException(`Data Subject Request ${id} not found.`);
    }
    return dsr;
  }
}
