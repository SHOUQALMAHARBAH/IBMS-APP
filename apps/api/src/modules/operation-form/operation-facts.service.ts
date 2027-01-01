import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  Customer,
  DataSharingChannel,
  DsrType,
  FormOperation,
  InsuredPerson,
  OfficeFormFieldType,
} from '@ibms/db';
import type { OperationRecord } from '../../repositories/filled-form.repository';
import { OperationRecordRepository } from '../../repositories/operation-record.repository';
import { insurerPrintedName } from '../../repositories/insurer-identity';
import { UserRepository } from '../../repositories/user.repository';
import { isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { REGISTER_TIME_ZONE } from '../customer-service/complaint-register.config';
import { EncryptionService } from '../security/encryption.service';
import { decryptEntityFields } from '../security/encrypted-fields';
import { factInBox, FormFactsService } from '../office-form/form-facts.service';
import {
  CORRECTED_FIELD_AR,
  RETENTION_CATEGORY_AR,
} from './operation-paper-words';

/** What the record says for a box: its words, and, where the box is a choice, which of them it is. */
export type RecordFact = string | { text: string; choice: RegExp };

export interface RecordFacts {
  facts: Map<string, RecordFact>;
  /** Whose data the paper speaks of: it goes with his erasure. */
  customerId: string | null;
  link: OperationRecord;
  /** An identity number inside a box that may also hold a name: covered on the screen, whole on the paper. */
  covered?: ReadonlySet<string>;
}

/** Which of its own permissions a record asks of whoever opens, and of whoever fills, its paper. */
export const PAPER_OF: Record<
  FormOperation,
  { read: readonly string[]; fill: readonly string[] }
> = {
  ACCESS_REQUEST: { read: ['dsr.log', 'dsr.handle'], fill: ['dsr.handle'] },
  CORRECTION_REQUEST: { read: ['dsr.log', 'dsr.handle'], fill: ['dsr.handle'] },
  ERASURE_REQUEST: { read: ['dsr.log', 'dsr.handle'], fill: ['dsr.handle'] },
  CONSENT: { read: ['consent.manage'], fill: ['consent.manage'] },
  CONSENT_WITHDRAWAL: { read: ['consent.manage'], fill: ['consent.manage'] },
  INCIDENT: {
    read: ['incident.report'],
    fill: ['incident.report', 'incident.contain'],
  },
  THIRD_PARTY: { read: ['vendor.read'], fill: ['vendor.update'] },
  IMPACT_ASSESSMENT: { read: ['dpia.review'], fill: ['dpia.review'] },
  DATA_SHARING: {
    read: ['data-sharing.request', 'data-sharing.approve'],
    fill: ['data-sharing.request', 'data-sharing.approve'],
  },
  DESTRUCTION: {
    read: ['retention.dispose.nominate', 'retention.dispose.approve'],
    fill: ['retention.dispose.approve'],
  },
};
export const EVERY_PAPER_CODE = [
  ...new Set(Object.values(PAPER_OF).flatMap((p) => [...p.read, ...p.fill])),
];

const REQUEST_OF: Partial<Record<FormOperation, DsrType>> = {
  ACCESS_REQUEST: 'ACCESS',
  CORRECTION_REQUEST: 'CORRECTION',
  ERASURE_REQUEST: 'DELETION',
};

const PURPOSE: Record<string, string> = {
  UNDERWRITING: 'الاكتتاب',
  CLAIMS: 'المطالبات',
  MARKETING: 'التسويق',
  KYC_AML: 'اعرف عميلك ومكافحة غسل الأموال',
  SHARING_WITH_INSURER: 'المشاركة مع شركة التأمين',
  KEEPING_RECORDS_LONGER: 'حفظ السجلات مدة أطول',
  OTHER: 'أخرى',
};
const SERVICE: Record<string, string> = {
  insurer: 'شركة تأمين',
  reinsurer: 'شركة إعادة تأمين',
  loss_adjuster: 'خبير معاينة',
  it_cloud: 'تقنية المعلومات والحوسبة السحابية',
  printing_archiving: 'طباعة وأرشفة',
  marketing_call_centre: 'تسويق ومركز اتصال',
  other: 'أخرى',
};
const TIER: Record<string, RecordFact> = {
  low: { text: 'منخفضة', choice: /منخفض/u },
  medium: { text: 'متوسطة', choice: /متوسط/u },
  high: { text: 'مرتفعة', choice: /مرتفع/u },
  // The paper has three degrees and the register four: a critical one is the paper's highest.
  critical: { text: 'حرج', choice: /مرتفع/u },
};
const CHANNEL: Record<DataSharingChannel, RecordFact> = {
  SECURE_SFTP: { text: 'SFTP', choice: /SFTP/u },
  ENCRYPTED_EMAIL: { text: 'بريد إلكتروني مشفّر', choice: /بريد/u },
  VENDOR_SECURE_PORTAL: { text: 'بوابة آمنة', choice: /بوابة/u },
  CBJ_REGULATORY_PORTAL: {
    text: 'بوابة البنك المركزي الأردني',
    choice: /بوابة/u,
  },
  IN_PERSON_ENCRYPTED_MEDIA: {
    text: 'تسليم باليد على وسيط مشفّر',
    choice: /أخرى/u,
  },
  UNENCRYPTED_EMAIL: { text: 'بريد إلكتروني غير مشفّر', choice: /أخرى/u },
  POSTAL_MAIL: { text: 'البريد العادي', choice: /أخرى/u },
  OTHER_UNSECURED: { text: 'قناة أخرى غير آمنة', choice: /أخرى/u },
};
const METHOD: Record<string, RecordFact> = {
  certified_secure_wipe_nist_800_88: {
    text: 'مسح إلكتروني آمن',
    choice: /إلكتروني/u,
  },
  physical_destruction: { text: 'إتلاف مادي للوسيط', choice: /مادي/u },
  certified_shredding: { text: 'تمزيق ورقي', choice: /تمزيق/u },
};
const yesNo = (value: boolean | null): RecordFact | null =>
  value === null
    ? null
    : value
      ? { text: 'نعم', choice: /^نعم/u }
      : { text: 'لا', choice: /^لا/u };

const TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: REGISTER_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const moment = (at: Date | null): string | null =>
  at && TIME.format(at).replace(', ', ' ');
/** The office's own day of an instant. */
const dayOf = (at: Date | null): string | null =>
  at && isoDay(todayInJordan(at));

/** One fact as one box takes it: a day, a choice of its own, or the words. */
export function factOnPaper(
  item: {
    dataType: OfficeFormFieldType | null;
    options: readonly string[];
    meaning: string | null;
  },
  fact: RecordFact | undefined,
): string {
  if (fact === undefined) return '';
  if (typeof fact === 'string') return factInBox(item, fact);
  if (item.options.length === 0) return fact.text;
  return item.options.find((o) => fact.choice.test(o)) ?? '';
}

/** OWNER DECISION 245, PART 2 — each of the ten prints from its record, filled. */
@Injectable()
export class OperationFactsService {
  constructor(
    private readonly records: OperationRecordRepository,
    private readonly people: FormFactsService,
    private readonly users: UserRepository,
    private readonly encryption: EncryptionService,
  ) {}

  async of(
    operation: FormOperation,
    id: string,
    actorId: string,
  ): Promise<RecordFacts> {
    switch (operation) {
      case 'ACCESS_REQUEST':
      case 'CORRECTION_REQUEST':
      case 'ERASURE_REQUEST':
        return this.request(operation, id, actorId);
      case 'CONSENT':
      case 'CONSENT_WITHDRAWAL':
        return this.consent(operation, id, actorId);
      case 'INCIDENT':
        return this.incident(id);
      case 'THIRD_PARTY':
        return this.vendor(id);
      case 'IMPACT_ASSESSMENT':
        return this.screening(id);
      case 'DATA_SHARING':
        return this.sharing(id);
      case 'DESTRUCTION':
        return this.disposal(id);
    }
  }

  private async names(...ids: (string | null)[]) {
    const names = await this.users.displayNamesForUserIds(ids);
    return (id: string | null) => (id === null ? null : names.get(id));
  }

  /** Whose data it is, as the first section of the five papers of a person asks. */
  private async subject(
    row: {
      customer: Customer | null;
      insuredPerson: InsuredPerson | null;
      customerId: string | null;
    },
    named: {
      name?: string | null;
      phone?: string | null;
      email?: string | null;
    },
    actorId: string,
  ): Promise<Record<string, string | null | undefined>> {
    if (row.insuredPerson !== null) {
      const open = await decryptEntityFields(
        this.encryption,
        'InsuredPerson',
        { nationalIdEnc: row.insuredPerson.nationalIdEnc },
        {
          userId: actorId,
          entityType: 'InsuredPerson',
          entityId: row.insuredPerson.id,
        },
      );
      return {
        'subject.name': row.insuredPerson.fullName,
        'subject.nationalNumber': open.nationalIdEnc,
      };
    }
    if (row.customer === null)
      return {
        'subject.name': named.name,
        'subject.phone': named.phone,
        'subject.email': named.email,
      };
    const held = await this.people.customer(
      row.customer,
      new Set([
        'customer.name',
        'customer.nationalNumber',
        'customer.mobile',
        'customer.email',
      ]),
      actorId,
    );
    return {
      'subject.name': held.get('customer.name'),
      'subject.nationalNumber': held.get('customer.nationalNumber'),
      'subject.policyOrNumber': String(row.customer.customerNumber),
      'subject.phone': held.get('customer.mobile'),
      'subject.email': held.get('customer.email'),
    };
  }

  private async request(
    operation: FormOperation,
    id: string,
    actorId: string,
  ): Promise<RecordFacts> {
    const row = await this.records.request(id);
    if (row === null || row.type !== REQUEST_OF[operation])
      throw new NotFoundException('No such request.');
    const name = await this.names(
      row.verifiedByUserId,
      row.closedByUserId,
      row.dpoHandlerUserId,
      row.processedByUserId,
    );
    const correction = row.corrections.at(0) ?? null;
    const corrected =
      correction === null
        ? null
        : await decryptEntityFields(
            this.encryption,
            'CustomerIdentifierCorrection',
            {
              beforeValueEnc: correction.beforeValueEnc,
              afterValueEnc: correction.afterValueEnc,
            },
            {
              userId: actorId,
              entityType: 'CustomerIdentifierCorrection',
              entityId: correction.id,
            },
          );
    const outcome = row.outcomes.at(0) ?? null;
    const partly = outcome?.outcome === 'PARTLY_DONE';
    const refused = row.status === 'REJECTED' || outcome?.outcome === 'REFUSED';
    const done =
      partly || refused
        ? false
        : row.status === 'FULFILLED' ||
          (row.status === 'CLOSED' && row.rejectionReason === null);
    const why =
      outcome?.reason ??
      row.rejectionReason ??
      row.partialFulfilmentJustification;
    const closer = row.closedByUserId ?? row.dpoHandlerUserId;
    return {
      covered: new Set(
        correction && /nationalId|passportNumber/u.test(correction.field)
          ? ['correction.before', 'correction.after']
          : [],
      ),
      link: { dataSubjectRequestId: id },
      customerId: row.customerId ?? row.insuredPerson?.customerId ?? null,
      facts: known({
        ...(await this.subject(row, { name: row.otherSubjectName }, actorId)),
        'request.capacity': this.capacity(row),
        'request.text': row.requestText,
        'request.verificationMeans': row.verificationMeans,
        'request.verifiedOn': dayOf(row.identityVerifiedAt),
        'request.verifiedBy': name(row.verifiedByUserId),
        'request.decision': partly
          ? { text: 'مُنفَّذ جزئياً', choice: /جزئي/u }
          : refused
            ? { text: 'مرفوض', choice: /مرفوض/u }
            : done
              ? { text: 'مُنفَّذ بالكامل', choice: /بالكامل/u }
              : null,
        'request.decisionReason': partly || refused ? why : null,
        'request.answeredOn': row.answeredOn && isoDay(row.answeredOn),
        'request.extension':
          row.accessExtensionAppliedAt &&
          `نعم، ${moment(row.accessExtensionAppliedAt)?.slice(0, 10)}`,
        'correction.field': correction && CORRECTED_FIELD_AR[correction.field],
        'correction.before': corrected?.beforeValueEnc,
        'correction.after': corrected?.afterValueEnc,
        'correction.reason': correction?.reason,
        'correction.doneOn': dayOf(correction?.correctedAt ?? null),
        'erasure.retentionCheck':
          row.noOpenRetentionHoldConfirmedAt === null
            ? null
            : {
                text: 'لا توجد فترة احتفاظ قانونية سارية',
                choice: /^لا توجد/u,
              },
        'erasure.retentionDetails':
          operation === 'ERASURE_REQUEST'
            ? row.retentionScheduleReference
            : null,
        'erasure.decision': partly
          ? { text: 'تنفيذ جزئي', choice: /جزئي/u }
          : done
            ? { text: 'تنفيذ الحذف بالكامل', choice: /بالكامل/u }
            : null,
        'erasure.doneOn':
          done || partly
            ? dayOf(outcome?.recordedAt ?? row.closedAt ?? null)
            : null,
        'officer.name': name(closer),
        'officer.date': dayOf(row.closedAt),
        'executor.name': name(
          correction?.correctedByUserId ?? row.processedByUserId,
        ),
        'executor.date': dayOf(
          correction?.correctedAt ?? outcome?.recordedAt ?? null,
        ),
        'subject.signer.name': row.requesterName,
      }),
    };
  }

  private capacity(row: {
    customer: Customer | null;
    otherSubjectKind: string | null;
  }): RecordFact | null {
    if (row.otherSubjectKind === 'EMPLOYEE')
      return { text: 'موظف حالي', choice: /موظف حالي/u };
    if (row.otherSubjectKind === 'FORMER_EMPLOYEE')
      return { text: 'موظف سابق', choice: /موظف سابق/u };
    if (row.otherSubjectKind === 'BENEFICIARY')
      return { text: 'مستفيد', choice: /^أخرى/u };
    if (row.customer === null) return { text: 'أخرى', choice: /^أخرى/u };
    return row.customer.blockedOn === null
      ? { text: 'عميل حالي', choice: /عميل حالي/u }
      : { text: 'عميل سابق', choice: /عميل سابق/u };
  }

  private async consent(
    operation: FormOperation,
    id: string,
    actorId: string,
  ): Promise<RecordFacts> {
    const row = await this.records.consent(id);
    if (
      row === null ||
      // Nothing is opened or written about a lead whose identity was erased.
      row.lead?.identityErasedAt ||
      (operation === 'CONSENT_WITHDRAWAL' && row.withdrawnAt === null)
    )
      throw new NotFoundException('No such consent.');
    const name = await this.names(row.capturedByUserId, row.withdrawnByUserId);
    const person = await this.subject(
      row,
      {
        name: row.lead?.fullName,
        phone: row.lead?.contactPhone,
        email: row.lead?.contactEmail,
      },
      actorId,
    );
    const text = row.consentTextVersionRow;
    const marketing = row.purpose === 'MARKETING';
    const leaving = operation === 'CONSENT_WITHDRAWAL';
    return {
      link: { consentRecordId: id },
      customerId: row.customerId ?? row.insuredPerson?.customerId ?? null,
      facts: known({
        ...person,
        'consent.purpose': row.statedPurpose ?? PURPOSE[row.purpose],
        'consent.dataCategories': text?.dataCategoriesAr,
        'consent.recipients':
          row.insurer === null
            ? text?.sharingPartiesAr
            : insurerPrintedName(row.insurer),
        // The two boxes of the paper are two consents here: each record ticks its own and no other.
        'consent.granted': row.granted && !marketing ? 'true' : null,
        'consent.marketing': row.granted && marketing ? 'true' : null,
        'consent.grantedOn': dayOf(row.grantedAt),
        'consent.taker.name': name(row.capturedByUserId),
        'consent.taker.date': dayOf(row.grantedAt),
        'subject.signer.name': person['subject.name'],
        'subject.signer.date': leaving
          ? dayOf(row.withdrawnAt)
          : dayOf(row.grantedAt),
        // One consent is withdrawn at a time, and the paper's other choice is «all of them».
        'withdrawal.receivedOn': dayOf(row.withdrawnAt),
        'withdrawal.receiver.date': dayOf(row.withdrawnAt),
        'withdrawal.scope': { text: 'سحب جزئي لغرض محدد', choice: /جزئي/u },
        'withdrawal.scopePurpose': row.statedPurpose ?? PURPOSE[row.purpose],
        'withdrawal.reason': row.withdrawalReason,
        'withdrawal.doneOn': dayOf(row.withdrawnAt),
        'withdrawal.doneBy': name(row.withdrawnByUserId),
        'withdrawal.receiver.name': name(row.withdrawnByUserId),
      }),
    };
  }

  private async incident(id: string): Promise<RecordFacts> {
    const row = await this.records.incident(id);
    if (row === null) throw new NotFoundException('No such incident.');
    const reporter =
      row.reportedByUser?.employee?.fullName ?? row.reportedByUser?.fullName;
    const name = await this.names(row.classifiedByDpoUserId);
    return {
      link: { incidentReportId: id },
      customerId: null,
      facts: known({
        'incident.reporterName': reporter,
        'incident.reporterDepartment':
          row.reportedByUser?.employee?.department?.nameAr,
        'incident.reportedAt': moment(row.reportedAt),
        'incident.discoveredAt': moment(row.discoveredAt),
        'incident.occurredAt': moment(row.occurredAt),
        'incident.reporterPhone': row.reporterPhone,
        'incident.officerToldAt': moment(row.officerToldAt),
        'incident.itToldAt': moment(row.technicalToldAt),
        'incident.description': row.description,
        'incident.affected': row.dataCategoriesAffected,
        'incident.subjectsCount':
          row.subjectsAffectedEstimate === null
            ? null
            : String(row.subjectsAffectedEstimate),
        'incident.containment': row.containmentActions
          .map((a) => a.description)
          .join('\n'),
        'incident.severity': TIER[row.severity],
        'incident.reporter.name': reporter,
        'incident.reporter.date': dayOf(row.reportedAt),
        'officer.name': name(row.classifiedByDpoUserId),
      }),
    };
  }

  private async vendor(id: string): Promise<RecordFacts> {
    const row = await this.records.vendor(id);
    if (row === null) throw new NotFoundException('No such third party.');
    const agreement = row.dataProcessingAgreements.at(0) ?? null;
    const name = await this.names(
      agreement?.assessedByUserId ?? null,
      agreement?.dpoApprovedByUserId ?? null,
    );
    return {
      link: { vendorId: id },
      customerId: null,
      facts: known({
        'vendor.name': row.name,
        'vendor.service': SERVICE[row.vendorType],
        'vendor.crossBorder':
          row.crossBorderTransfer === null
            ? null
            : row.crossBorderTransfer
              ? { text: 'نعم', choice: /^سي/u }
              : { text: 'لا', choice: /^لن/u },
        'vendor.subProcessors':
          row.usesSubProcessors === false
            ? 'لا'
            : row.subProcessors.length > 0
              ? `نعم: ${row.subProcessors.map((s) => `${s.name} (${s.service})`).join('، ')}`
              : null,
        'vendor.riskTier': TIER[row.riskTier ?? ''],
        // PRIV-STD-04, 6.4: asked of the medium and the high.
        'vendor.agreementNeeded': yesNo(
          row.riskTier === null ? null : row.riskTier !== 'low',
        ),
        'vendor.decision':
          agreement?.dpoApprovedByUserId != null
            ? { text: 'مُعتمَد للتعامل', choice: /معتمد|مُعتمَد/u }
            : null,
        'vendor.owner.name': name(agreement?.assessedByUserId ?? null),
        'officer.name': name(agreement?.dpoApprovedByUserId ?? null),
      }),
    };
  }

  private async screening(id: string): Promise<RecordFacts> {
    const row = await this.records.screening(id);
    if (row === null) throw new NotFoundException('No such screening.');
    return {
      link: { dpiaScreeningId: id },
      customerId: null,
      facts: known({
        'assessment.name': row.subjectDescription,
        'assessment.sensitive': yesNo(row.qSensitiveData),
        'assessment.largeScale': yesNo(row.qLargeScaleProcessing),
        'assessment.crossBorder': yesNo(row.qCrossBorderTransfer),
        'assessment.newTechnology': yesNo(row.qNewTechnologyMonitoring),
        'assessment.newChannel': yesNo(row.qNewDigitalChannel),
        'assessment.result':
          row.outcome === 'AUTO_APPROVED' ||
          (row.outcome === 'DPO_REVIEW_REQUIRED' && row.dpoReviewedAt !== null)
            ? { text: 'مخاطر منخفضة', choice: /منخفضة/u }
            : row.outcome === 'ESCALATED_FULL_DPIA'
              ? { text: 'مخاطر مرتفعة', choice: /مرتفعة/u }
              : null,
        'officer.date': dayOf(row.dpoReviewedAt ?? row.dpoSpotCheckedAt),
      }),
    };
  }

  private async sharing(id: string): Promise<RecordFacts> {
    const row = await this.records.sharing(id);
    if (row === null) throw new NotFoundException('No such sharing.');
    const name = await this.names(row.requestedByUserId, row.approvedByUserId);
    const channel = CHANNEL[row.channel];
    const abroad = row.vendor?.crossBorderTransfer ?? null;
    return {
      link: { dataSharingApprovalId: id },
      customerId: null,
      facts: known({
        'sharing.recipient':
          row.vendor?.name ??
          (row.isRegulatoryChannel ? 'البنك المركزي الأردني' : null),
        'sharing.purpose': row.description,
        'sharing.place':
          abroad === null
            ? null
            : abroad
              ? { text: 'خارج الأردن', choice: /خارج/u }
              : { text: 'داخل الأردن', choice: /داخل/u },
        'sharing.legalBasis': row.isRegulatoryChannel
          ? { text: 'التزام قانوني', choice: /قانوني/u }
          : null,
        'sharing.channel': channel,
        'sharing.channelOther':
          typeof channel !== 'string' && channel.choice.test('أخرى')
            ? channel.text
            : null,
        'sharing.decision':
          row.decidedAt === null
            ? null
            : row.approvedByUserId === null
              ? { text: 'مرفوض', choice: /مرفوض/u }
              : { text: 'مُعتمَد', choice: /معتمد|مُعتمَد/u },
        'sharing.requester.name': name(row.requestedByUserId),
        'sharing.requester.date': dayOf(row.createdAt),
        'officer.name': name(row.approvedByUserId),
        'officer.date': dayOf(row.decidedAt),
      }),
    };
  }

  private async disposal(id: string): Promise<RecordFacts> {
    const row = await this.records.disposal(id);
    if (row === null) throw new NotFoundException('No such batch.');
    const name = await this.names(
      row.managerApprovedByUserId,
      row.dpoApprovedByUserId,
      row.certificateOfDestruction?.issuedByUserId ?? null,
    );
    return {
      link: { disposalBatchId: id },
      customerId: null,
      facts: known({
        'destruction.category':
          RETENTION_CATEGORY_AR[
            row.retentionScheduleItem?.recordCategory ?? ''
          ] ?? row.retentionScheduleItem?.recordCategory,
        'destruction.quantity':
          row._count.items === 0 ? null : String(row._count.items),
        'destruction.method': METHOD[row.method ?? ''],
        'destruction.doneOn': dayOf(row.executedAt),
        'destruction.executorSigner.name': name(
          row.certificateOfDestruction?.issuedByUserId ?? null,
        ),
        'destruction.executorSigner.date': dayOf(row.executedAt),
        'destruction.manager.name': name(row.managerApprovedByUserId),
        'destruction.manager.date': dayOf(row.managerApprovedAt),
        'officer.name': name(row.dpoApprovedByUserId),
        'officer.date': dayOf(row.dpoApprovedAt),
      }),
    };
  }
}

const known = (
  facts: Record<string, RecordFact | null | undefined>,
): Map<string, RecordFact> =>
  new Map(
    Object.entries(facts).flatMap(([meaning, fact]) =>
      fact === null || fact === undefined || fact === ''
        ? []
        : [[meaning, fact]],
    ),
  );
