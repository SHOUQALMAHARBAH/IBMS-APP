import { noOfficeHolidayMovedAnything } from '../calendar/deadline-extension.double';
import { describe, expect, it, vi } from 'vitest';
import {
  DSR_QUEUE_TAKE,
  INCIDENT_REGISTER_TAKE,
  DpoWorkspaceService,
} from './dpo-workspace.service';
import type { ConsentRecordRepository } from '../../repositories/consent-record.repository';
import type { DsrRepository } from '../../repositories/dsr.repository';
import type { IncidentRepository } from '../../repositories/incident.repository';
import type { DpiaScreeningRepository } from '../../repositories/dpia-screening.repository';
import type { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import type { CrossBorderTransferRepository } from '../../repositories/cross-border-transfer.repository';
import type { AuditService } from '../audit/audit.service';
import type { LegalValueService } from '../compliance-risk/legal-value.service';
import type { UserRepository } from '../../repositories/user.repository';

const dsrRow = (over: Record<string, unknown> = {}) => ({
  id: 'dsr-1',
  customerId: 'cust-1',
  insuredPersonId: null,
  type: 'ACCESS',
  status: 'IN_PROGRESS',
  receivedAt: new Date('2026-09-01T00:00:00.000Z'),
  identityVerifiedAt: new Date('2026-09-01T00:00:00.000Z'),
  slaDueAt: new Date('2026-09-25T00:00:00.000Z'),
  accessExtensionAppliedAt: null,
  extensionReason: null,
  retentionScheduleReference: null,
  partialFulfilmentJustification: null,
  closedAt: null,
  dpoHandlerUserId: 'u-dpo',
  processedByUserId: null,
  closedByUserId: null,
  rejectionReason: null,
  noOpenRetentionHoldConfirmedAt: null,
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
  ...over,
});

const incidentRow = (over: Record<string, unknown> = {}) => ({
  id: 'inc-1',
  title: 'Phishing attempt',
  description: 'A phishing email targeted staff.',
  severity: 'HIGH',
  status: 'CONTAINED',
  reportedAt: new Date('2026-09-01T00:00:00.000Z'),
  containedAt: new Date('2026-09-01T00:00:00.000Z'),
  impactAssessedAt: null,
  classification: 'NON_MATERIAL',
  classifiedByDpoUserId: null,
  seniorManagementCoSignUserId: null,
  seniorManagementNotifiedAt: null,
  notifiedRegulators: [],
  notifiedAt: null,
  affectedDataSubjectsNotifiedAt: null,
  rootCauseAnalysis: null,
  recoveredAt: null,
  closedAt: null,
  /* OWNER DECISION 56. A CONTAINED incident with an EMPTY log is the historical state the
   * migration's NOT VALID CHECK leaves readable — so it is the honest fixture here, and it
   * is also the state that caught this file: `flatMap` over an absent array threw, because
   * this helper is typed `Record<string, unknown>` and the compiler could not name it. */
  containmentActions: [],
  touchesPersonalData: null,
  dataCategoriesAffected: null,
  subjectsAffectedEstimate: null,
  occurredAt: null,
  reportedByUserId: null,
  discoveredAt: null,
  seriousHarmLikely: null,
  seriousHarmReason: null,
  notices: [],
  ...over,
});

const legalHoldRow = (over: Record<string, unknown> = {}) => ({
  id: 'lh-1',
  scope: 'Customer XYZ file',
  reason: 'Litigation pending.',
  placedAt: new Date('2026-09-01T00:00:00.000Z'),
  nextReviewDueAt: new Date('2027-03-01T00:00:00.000Z'),
  releasedAt: null,
  retentionScheduleItemId: null,
  ...over,
});

const cbtRow = (over: Record<string, unknown> = {}) => ({
  id: 'cbt-1',
  description: 'x',
  destinationCountry: 'UK',
  legalBasis: 'standard_contractual_clauses',
  legalBasisEvidenceRef: null,
  approvedByUserId: 'u-dpo',
  transferredAt: new Date('2026-09-01T00:00:00.000Z'),
  ...over,
});

const dpiaRow = (over: Record<string, unknown> = {}) => ({
  id: 'dpia-1',
  subjectDescription: 'x',
  qSensitiveData: true,
  qLargeScaleProcessing: false,
  qCrossBorderTransfer: false,
  qNewTechnologyMonitoring: false,
  qNewDigitalChannel: false,
  outcome: 'DPO_REVIEW_REQUIRED',
  dpoReviewDueAt: new Date('2026-09-14T00:00:00.000Z'),
  dpoReviewedAt: null,
  dpoSpotCheckedAt: null,
  escalatedToFullDpiaAt: null,
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
  ...over,
});

function makeService() {
  // The closed rows these mocks used to include are gone on purpose: excluding
  // them is the DATABASE's job now, not the service's. A mock that still
  // handed back a CLOSED row would be asserting against a query that can no
  // longer return one, and would quietly re-authorise the in-memory filter
  // whose removal is the entire fix.
  const consentRecords = {
    countByConsentState: vi.fn().mockResolvedValue({
      activeCount: 1,
      withdrawnCount: 0,
      declinedCount: 0,
    }),
  };
  const dsr = {
    findOpenQueue: vi.fn().mockResolvedValue([dsrRow()]),
  };
  const incidents = {
    findOpenRegister: vi.fn().mockResolvedValue([incidentRow()]),
  };
  const dpia = { findMany: vi.fn().mockResolvedValue([dpiaRow()]) };
  const legalHolds = { findMany: vi.fn().mockResolvedValue([legalHoldRow()]) };
  const crossBorderTransfers = {
    findMany: vi.fn().mockResolvedValue([cbtRow()]),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };

  const service = new DpoWorkspaceService(
    consentRecords as unknown as ConsentRecordRepository,
    dsr as unknown as DsrRepository,
    incidents as unknown as IncidentRepository,
    dpia as unknown as DpiaScreeningRepository,
    legalHolds as unknown as LegalHoldRepository,
    crossBorderTransfers as unknown as CrossBorderTransferRepository,
    audit as unknown as AuditService,
    // Item 2 / decision 48 — the cross-border register's approver, by name.
    {
      displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
    } as unknown as UserRepository,
    { history: vi.fn().mockResolvedValue([]) } as unknown as LegalValueService,
    noOfficeHolidayMovedAnything(),
  );
  return {
    service,
    consentRecords,
    dsr,
    incidents,
    dpia,
    legalHolds,
    crossBorderTransfers,
    audit,
  };
}

describe('DpoWorkspaceService.getSummary', () => {
  it('aggregates all six registers', async () => {
    const { service } = makeService();
    const summary = await service.getSummary('u-dpo');

    expect(summary.dsrQueue).toHaveLength(1);
    expect(summary.dsrQueue[0].id).toBe('dsr-1');
    expect(typeof summary.dsrQueue[0].daysUntilDue).toBe('number');

    expect(summary.incidentRegister).toHaveLength(1);
    expect(summary.incidentRegister[0].id).toBe('inc-1');

    expect(summary.consentStatus).toEqual({
      activeCount: 1,
      withdrawnCount: 0,
      declinedCount: 0,
    });
    expect(summary.dpiaRegister).toHaveLength(1);
    expect(summary.legalHoldRegister).toHaveLength(1);
    expect(summary.crossBorderTransferRegister).toHaveLength(1);
  });

  it('requests only DPO_REVIEW_REQUIRED DPIA screenings and only active Legal Holds', async () => {
    const { service, dpia, legalHolds } = makeService();
    await service.getSummary('u-dpo');
    expect(dpia.findMany).toHaveBeenCalledWith(
      { outcome: 'DPO_REVIEW_REQUIRED' },
      expect.any(Number),
    );
    expect(legalHolds.findMany).toHaveBeenCalledWith({ active: true });
  });

  it('asks the database for the OPEN sets, and for consent asks for a count', async () => {
    // The unit-level half of the 2026-09-13 fix. Reading a recent window and
    // filtering afterwards meant an open item older than the window never
    // reached the DPO at all, and a consent figure that described a page
    // rather than the table. The service must therefore delegate both, and
    // these are the calls that prove it does.
    const { service, dsr, incidents, consentRecords } = makeService();
    await service.getSummary('u-dpo');
    expect(dsr.findOpenQueue).toHaveBeenCalledWith(DSR_QUEUE_TAKE);
    expect(incidents.findOpenRegister).toHaveBeenCalledWith(
      INCIDENT_REGISTER_TAKE,
    );
    expect(consentRecords.countByConsentState).toHaveBeenCalledTimes(1);
  });

  it('records a sensitive READ audit row with per-register counts, not the underlying data', async () => {
    const { service, audit } = makeService();
    await service.getSummary('u-dpo');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-dpo',
        action: 'READ',
        entityType: 'DpoWorkspace',
        isSensitiveDataAccess: true,
      }),
    );
  });
});
