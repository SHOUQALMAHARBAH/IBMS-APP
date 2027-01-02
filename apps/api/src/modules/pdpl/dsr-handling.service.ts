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
  type DsrTouched,
  type ErasureAnswer,
} from './dsr-handling.config';

import { recordNumberOf } from '../../common/record-number';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { PaperService } from '../paper/paper.service';
import { DpiaAssessmentRepository } from '../../repositories/dpia-assessment.repository';
import { buildDsrReplyHtml, type DsrReplyOutcome } from './dsr-reply.template';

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
  identityVerified: boolean;
  recordNumber: string | null;
  /** Who asked. `name` only when it is not the person himself. */
  requester: { capacity: string; name: string | null; hasPaper: boolean };
  otherSubject: { kind: string; name: string } | null;
  verification: {
    at: string;
    means: string | null;
    byName: string | null;
  } | null;
  referredToDpoAt: string | null;
  extension: {
    appliedAt: string;
    reason: string | null;
    noticeSentOn: string | null;
    noticeChannel: string | null;
  } | null;
  legalAdviceNote: string | null;
  answer: {
    answeredOn: string;
    channel: string | null;
    byName: string | null;
  } | null;
  /** For the second person's closing. */
  processedByUserId: string | null;
  closedByUserId: string | null;
  closedByName: string | null;
  closedAt: string | null;
  combinedDutyAct: CombinedDutyActView | null;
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
    private readonly papers: PaperService,
    private readonly officers: DpiaAssessmentRepository,
    private readonly pdf: PdfRendererService,
  ) {}

  async read(id: string, actor: AuthenticatedUser): Promise<DsrHandlingView> {
    const dsr = await this.load(id);
    const customer = dsr.customerId
      ? await this.repo.customerFile(dsr.customerId)
      : null;
    const outcomes = await this.repo.outcomesOf(id);
    const names = await this.users.displayNamesForUserIds([
      ...outcomes.map((o) => o.recordedByUserId),
      dsr.verifiedByUserId,
      dsr.answeredByUserId,
      dsr.closedByUserId,
    ]);
    const nameOf = (userId: string | null) =>
      userId === null ? null : (names.get(userId) ?? null);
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
      identityVerified: dsr.identityVerifiedAt !== null,
      recordNumber: recordNumberOf(dsr),
      requester: {
        capacity: dsr.requesterCapacity,
        name: dsr.requesterName,
        hasPaper: dsr.authorityDocumentId !== null,
      },
      otherSubject:
        dsr.otherSubjectKind && dsr.otherSubjectName
          ? { kind: dsr.otherSubjectKind, name: dsr.otherSubjectName }
          : null,
      verification: dsr.identityVerifiedAt && {
        at: dsr.identityVerifiedAt.toISOString(),
        means: dsr.verificationMeans,
        byName: nameOf(dsr.verifiedByUserId),
      },
      referredToDpoAt: dsr.referredToDpoAt?.toISOString() ?? null,
      extension: dsr.accessExtensionAppliedAt && {
        appliedAt: dsr.accessExtensionAppliedAt.toISOString(),
        reason: dsr.extensionReason,
        noticeSentOn:
          dsr.extensionNoticeSentOn && isoDay(dsr.extensionNoticeSentOn),
        noticeChannel: dsr.extensionNoticeChannel,
      },
      legalAdviceNote: dsr.legalAdviceNote,
      answer: dsr.answeredOn && {
        answeredOn: isoDay(dsr.answeredOn),
        channel: dsr.answeredChannel,
        byName: nameOf(dsr.answeredByUserId),
      },
      processedByUserId: dsr.processedByUserId,
      closedByUserId: dsr.closedByUserId,
      closedByName: nameOf(dsr.closedByUserId),
      closedAt: dsr.closedAt?.toISOString() ?? null,
      combinedDutyAct: combinedDutyActView(dsr.closureCombinedDutyAct),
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
      'CUSTOMER_DATA_COPY',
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

  /**
   * The answer on paper, made when it is asked for. ⛔ Recorded as a READ: an EXPORT on a request is how
   * the system knows that his copy was handed over (`DsrRepository.copyTakenAt`).
   */
  async reply(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
    const dsr = await this.load(id);
    const last = (await this.repo.outcomesOf(id)).at(-1);
    if (!last) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_ANSWER_NEEDS_AN_OUTCOME',
          `Request ${id} has no recorded outcome: there is nothing to answer yet.`,
        ),
      );
    }
    const customer = dsr.customerId
      ? await this.repo.customerFile(dsr.customerId)
      : null;
    const subjectName = customer
      ? customer.identityErasedAt
        ? `العميل رقم ${customer.customerNumber}`
        : customer.legalName
      : dsr.insuredPersonId
        ? await this.repo.insuredPersonName(dsr.insuredPersonId)
        : dsr.otherSubjectName;
    const { office, officer } = await this.officers.officeAndOfficer(
      actor.organizationId,
    );
    const officerName = officer?.fullName ?? office?.dataProtectionOfficerName;
    const recordNumber = recordNumberOf(dsr);
    const bytes = await this.pdf.renderHtmlToPdf(
      buildDsrReplyHtml({
        officeName: office?.legalNameAr ?? office?.legalName ?? '',
        recordNumber,
        writtenOn: new Date(),
        receivedOn: dsr.receivedAt,
        subjectName: subjectName ?? '',
        requester:
          dsr.requesterCapacity !== 'SELF' && dsr.requesterName
            ? { name: dsr.requesterName, capacity: dsr.requesterCapacity }
            : null,
        type: dsr.type,
        outcome: last.outcome as DsrReplyOutcome,
        reason: last.reason,
        touched: last.touched as DsrTouched[],
        officer: officerName
          ? {
              name: officerName,
              phone: officer?.phone ?? null,
              email: officer?.email ?? null,
            }
          : null,
      }),
      'DATA_SUBJECT_REPLY',
    );
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'DataSubjectRequest',
      entityId: id,
      afterValue: { replyPrinted: true },
      customerId: dsr.customerId,
      isSensitiveDataAccess: true,
    });
    return {
      bytes,
      contentType: 'application/pdf',
      fileName: `الرد-على-الطلب-${(recordNumber ?? '').replace('/', '-')}.pdf`,
    };
  }

  async authorityPaper(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
    const dsr = await this.load(id);
    const paper = await this.papers.openNamed(
      dsr.authorityDocumentId,
      actor.id,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'DataSubjectRequest',
      entityId: id,
      afterValue: { authorityPaperOpened: true },
      customerId: dsr.customerId,
      isSensitiveDataAccess: true,
    });
    return paper;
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
    await this.consents.confirmWithdrawal(consentId, {}, actor.id);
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
