import { Injectable } from '@nestjs/common';

import { claimNumberOrReference } from '../modules/claim/claim.config';
import { recordNumberOf } from '../common/record-number';
import { PrismaService } from '../prisma/prisma.service';

/**
 * What a reader is shown in the place of a record's uuid (module 7 item 17).
 *
 * `reference` is the number or name the record already HAS: a claim's, a complaint's, its policy's.
 * No numbering is invented for the rest; they are known by their day. A person's name is never
 * sent here: these screens monitor the whole office and are read by people who may not open the
 * customer's file.
 */
export interface RecordName {
  reference: string | null;
  /** ISO, the day the record began. Null when the record is gone. */
  at: string | null;
}

interface Row {
  id: string;
  [field: string]: unknown;
}

interface Source {
  model: string;
  select: Record<string, unknown>;
  at?: string;
  reference?: (row: Row) => string | null;
}

const POLICY = { select: { policyNumber: true } };
const CLAIM = { select: { claimNumber: true, insurerClaimReference: true } };
type PolicyRef = { policyNumber: string | null } | null;
type ClaimRef = Parameters<typeof claimNumberOrReference>[0];

const byDate = (model: string, at = 'createdAt'): Source => ({
  model,
  select: { [at]: true },
  at,
});
const byColumn = (model: string, column: string, at?: string): Source => ({
  model,
  select: { [column]: true, ...(at ? { [at]: true } : {}) },
  at,
  reference: (row) => row[column] as string | null,
});
/** «2026/14»: the office's own number for it. */
const byNumberOfYear = (model: string, at: string): Source => ({
  model,
  select: { serialYear: true, serialNumber: true, [at]: true },
  at,
  reference: (row) =>
    recordNumberOf(row as unknown as Parameters<typeof recordNumberOf>[0]),
});
const byPolicy = (model: string): Source => ({
  model,
  select: { policy: POLICY, createdAt: true },
  at: 'createdAt',
  reference: (row) => (row.policy as PolicyRef)?.policyNumber ?? null,
});
const byVendor = (model: string, at: string): Source => ({
  model,
  select: { vendor: { select: { name: true } }, [at]: true },
  at,
  reference: (row) => (row.vendor as { name: string } | null)?.name ?? null,
});

/** Every type a timer or a maker/checker pair is about; `record-names.repository.spec.ts` asks. */
export const RECORD_NAME_SOURCES: Record<string, Source> = {
  AccessDeprovisioningChecklist: byDate(
    'accessDeprovisioningChecklist',
    'triggeredAt',
  ),
  AccessRecertificationCycle: byColumn(
    'accessRecertificationCycle',
    'cycleLabel',
    'startedAt',
  ),
  AccessRecertificationItem: byDate('accessRecertificationItem'),
  BackupDeletionRequest: byDate('backupDeletionRequest', 'requestedAt'),
  UncollectedDebtClosure: byDate('uncollectedDebtClosure', 'requestedAt'),
  CarriedPremiumPayment: byDate('carriedPremiumPayment', 'requestedAt'),
  VoucherCancellation: byDate('voucherCancellation', 'requestedAt'),
  JournalRequest: byDate('journalRequest', 'requestedAt'),
  Claim: {
    model: 'claim',
    select: { ...CLAIM.select, createdAt: true },
    at: 'createdAt',
    reference: (row) => claimNumberOrReference(row as unknown as ClaimRef),
  },
  Cheque: byColumn('cheque', 'chequeNumber', 'createdAt'),
  CoBrokeragePaper: byDate('coBrokeragePaper', 'uploadedAt'),
  CommissionLedgerEntry: byPolicy('commissionLedgerEntry'),
  // MODULE 18 (decision 242/1) — a lead has no number of its own: it is shown by its day, never by a name.
  Lead: byDate('lead'),
  Complaint: byNumberOfYear('complaint', 'createdAt'),
  ConsentRecord: byDate('consentRecord'),
  DataProcessingAgreement: byVendor('dataProcessingAgreement', 'signedAt'),
  DataSharingApproval: byVendor('dataSharingApproval', 'createdAt'),
  DataSubjectRequest: byNumberOfYear('dataSubjectRequest', 'receivedAt'),
  DisposalBatch: byDate('disposalBatch'),
  DisposalBatchItem: byDate('disposalBatchItem', 'addedAt'),
  DpiaScreening: byDate('dpiaScreening'),
  Employee: byDate('employee'),
  IncidentReport: byNumberOfYear('incidentReport', 'reportedAt'),
  KYCRecord: byDate('kYCRecord'),
  /* A row carries no day of its own: it is known by the day its file was brought in. */
  LegacyImportIssue: {
    model: 'legacyImportIssue',
    select: { batch: { select: { createdAt: true } } },
    at: 'batch.createdAt',
  },
  CustomerStatement: byDate('customerStatement'),
  LegalHold: byDate('legalHold', 'placedAt'),
  Mandate: byDate('mandate'),
  NeedsAssessment: byDate('needsAssessment'),
  PolicyChecking: byPolicy('policyChecking'),
  RFQ: byColumn('rFQ', 'requestNumber', 'issuedAt'),
  Recommendation: byDate('recommendation'),
  RecordDeletionNotice: byDate('recordDeletionNotice', 'writtenAt'),
  Refund: {
    model: 'refund',
    select: { endorsement: { select: { policy: POLICY } }, createdAt: true },
    at: 'createdAt',
    reference: (row) =>
      (row.endorsement as { policy: PolicyRef }).policy?.policyNumber ?? null,
  },
  RenewalCase: byPolicy('renewalCase'),
  PrivacyRound: byDate('privacyRound', 'doneOn'),
  PrivacySample: byDate('privacySample', 'drawnAt'),
  PrivacyStatusReport: byDate('privacyStatusReport', 'issuedAt'),
  TemporaryPermission: byDate('temporaryPermission', 'startsAt'),
  ReplacedMedicalReport: byDate('replacedMedicalReport', 'replacedAt'),
  UnsavedPaper: byDate('unsavedPaper', 'uploadedAt'),
  RetentionScheduleItem: byColumn('retentionScheduleItem', 'recordCategory'),
  /* A match carries no day of its own: it is known by the day the check that raised it ran. */
  ScreeningMatch: {
    model: 'screeningMatch',
    select: { screeningRequest: { select: { startedAt: true } } },
    at: 'screeningRequest.startedAt',
  },
  ServiceRequest: byDate('serviceRequest'),
  Settlement: {
    model: 'settlement',
    select: { claim: CLAIM, createdAt: true },
    at: 'createdAt',
    reference: (row) => claimNumberOrReference(row.claim as ClaimRef),
  },
  Vendor: byColumn('vendor', 'name', 'createdAt'),
};

function dayOf(row: Row, path: string | undefined): Date | null {
  if (!path) return null;
  const value = path
    .split('.')
    .reduce<unknown>((at, key) => (at as Row | null)?.[key], row);
  return value instanceof Date ? value : null;
}

type Delegate = { findMany(args: object): Promise<Row[]> };

@Injectable()
export class RecordNamesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** One read per type on the page, keyed by the record's id. A record that is gone is absent. */
  async namesFor(
    records: readonly { entityType: string; entityId: string }[],
  ): Promise<Map<string, RecordName>> {
    const ids = new Map<string, Set<string>>();
    for (const { entityType, entityId } of records) {
      if (!Object.hasOwn(RECORD_NAME_SOURCES, entityType)) continue;
      const set = ids.get(entityType) ?? new Set<string>();
      ids.set(entityType, set.add(entityId));
    }
    const client = this.prisma.client as unknown as Record<string, Delegate>;
    const names = new Map<string, RecordName>();
    await Promise.all(
      [...ids].map(async ([entityType, wanted]) => {
        const source = RECORD_NAME_SOURCES[entityType];
        const rows = await client[source.model].findMany({
          where: { id: { in: [...wanted] } },
          select: { id: true, ...source.select },
        });
        for (const row of rows) {
          const at = dayOf(row, source.at);
          names.set(row.id, {
            reference: source.reference?.(row) ?? null,
            at: at?.toISOString() ?? null,
          });
        }
      }),
    );
    return names;
  }
}

export const UNNAMED_RECORD: RecordName = { reference: null, at: null };
