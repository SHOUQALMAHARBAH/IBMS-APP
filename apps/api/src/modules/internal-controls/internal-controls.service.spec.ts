import { describe, expect, it, vi, type Mock } from 'vitest';
import { InternalControlsService } from './internal-controls.service';
import type { Prisma } from '@ibms/db';
import { withoutText } from '../audit/audit-safe-value';
import { opensNothing } from '../rbac/codes-that-open-nothing.config';
import { MAKER_CHECKER_REGISTRY } from './internal-controls.config';
import type { PrismaService } from '../../prisma/prisma.service';
import type { RecordNamesRepository } from '../../repositories/record-names.repository';
import type { AuditService } from '../audit/audit.service';
import type { UserRepository } from '../../repositories/user.repository';

const USER_A = '6f1b0a52-3c1d-4d5e-8a11-0c2f7b9e4d10';

function makeService(
  rowsByModel: Record<string, Array<Record<string, unknown>>> = {},
  policyCheckingCrossTableRows: Array<Record<string, unknown>> = [],
) {
  const client: Record<string, unknown> = {};
  for (const pair of MAKER_CHECKER_REGISTRY) {
    // policyChecking is special-cased below because it also serves the
    // cross-table query — every other model gets one plain findMany mock.
    if (pair.modelProperty === 'policyChecking') continue;
    client[pair.modelProperty] = {
      findMany: vi
        .fn()
        .mockResolvedValue(rowsByModel[pair.modelProperty] ?? []),
    };
  }
  // policyChecking.findMany is called TWICE per run (the registry's own
  // placedByUserId/checkedByUserId pair, then the cross-table issuer
  // check) — mockResolvedValueOnce lets each call return its own fixture,
  // falling back to the cross-table rows for every call after that.
  const policyCheckingFindMany = vi.fn();
  policyCheckingFindMany
    .mockResolvedValueOnce(rowsByModel['policyChecking'] ?? [])
    .mockResolvedValue(policyCheckingCrossTableRows);
  client['policyChecking'] = { findMany: policyCheckingFindMany };

  const auditRows = { findMany: vi.fn().mockResolvedValue([]) };
  client['auditLogEntry'] = auditRows;

  const prisma = { client } as unknown as PrismaService;
  const audit = {
    record: vi.fn().mockResolvedValue(undefined),
    recordMany: vi.fn().mockResolvedValue(undefined),
  };
  /* Item 1 — decision 48's resolver. A REAL Map, so a test asserting the violating colleague's
   * name is observing the code rather than an empty double. */
  const users = {
    displayNamesForUserIds: vi
      .fn()
      .mockResolvedValue(new Map([['u-1', 'سامر عبدالله الحوراني']])),
  };
  const service = new InternalControlsService(
    prisma,
    users as unknown as UserRepository,
    audit as unknown as AuditService,
    {
      namesFor: vi.fn().mockResolvedValue(new Map()),
    } as unknown as RecordNamesRepository,
  );
  return { service, audit, client, users };
}

describe('InternalControlsService.runSelfApprovalAudit (Process 56)', () => {
  it('scans every registered pair plus the cross-table PolicyChecking/Policy pair, finding nothing on clean data', async () => {
    const { service, audit } = makeService();

    const report = await service.runSelfApprovalAudit('user-1');

    // The settlement pair is closed (239/23): an office with no settlement does not see it.
    expect(report.pairsScanned).toBe(
      MAKER_CHECKER_REGISTRY.filter((p) => !opensNothing(p.checkerPermission))
        .length + 1,
    );
    expect(report.byPair.map((p) => p.entityType)).not.toContain('Settlement');
    expect(report.violations).toEqual([]);
    expect(report.totalRowsChecked).toBe(0);

    // a clean run still writes the best-effort READ row...
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        action: 'READ',
        entityType: 'InternalControlsAuditReport',
        entityId: 'self-approval-audit',
      }),
    );
    // ...but never writes a violation row when there is nothing to report.
    expect(audit.recordMany).not.toHaveBeenCalled();
  });

  it('detects a same-table self-approval violation (KYCRecord)', async () => {
    const { service, audit } = makeService({
      kYCRecord: [
        { id: 'kyc-1', createdByUserId: 'user-a', approvedByUserId: 'user-a' },
      ],
    });

    const report = await service.runSelfApprovalAudit('auditor-1');

    expect(report.violations).toEqual([
      expect.objectContaining({
        entityType: 'KYCRecord',
        entityId: 'kyc-1',
        userId: 'user-a',
        dbCheckConstraint: 'KYCRecord_maker_checker_distinct',
      }),
    ]);
    // a violation is loud: one CREATE InternalControlsViolation row per hit.
    expect(audit.recordMany).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 'auditor-1',
        action: 'CREATE',
        entityType: 'InternalControlsViolation',
        entityId: 'KYCRecord:kyc-1',
      }),
    ]);
  });

  it('detects the cross-table PolicyChecking.checkedByUserId vs Policy.issuedByUserId violation — the one pair no DB CHECK can express', async () => {
    const { service } = makeService({}, [
      {
        id: 'pc-1',
        checkedByUserId: 'user-x',
        policy: { issuedByUserId: 'user-x' },
      },
    ]);

    const report = await service.runSelfApprovalAudit('user-1');

    expect(report.violations).toEqual([
      expect.objectContaining({
        entityType: 'PolicyChecking',
        entityId: 'pc-1',
        makerField: 'issuedByUserId',
        checkerField: 'checkedByUserId',
        userId: 'user-x',
        dbCheckConstraint: null,
      }),
    ]);
  });

  it('reports rowsChecked per pair even when a pair has zero rows (the mocked findMany returns none)', async () => {
    const { service } = makeService();
    const report = await service.runSelfApprovalAudit('user-1');
    const disposalBatchRow = report.byPair.find(
      (p) => p.entityType === 'DisposalBatch',
    );
    // DisposalBatch/DataSharingApproval/DataProcessingAgreement all gained a
    // real writer this session (M06/M07/M08) — none of MAKER_CHECKER_REGISTRY's
    // pairs remain `dormant: true` today; this row's rowsChecked is 0 only
    // because the mocked repo below returns no rows, not because the pair is
    // still dormant.
    expect(disposalBatchRow).toEqual(
      expect.objectContaining({
        rowsChecked: 0,
        violationCount: 0,
        dormant: false,
      }),
    );
  });

  it('does not fail the whole scan if the READ audit row fails to write', async () => {
    const { service, audit } = makeService();
    audit.record.mockRejectedValueOnce(new Error('audit down'));

    const report = await service.runSelfApprovalAudit('user-1');
    expect(report.violations).toEqual([]);
  });

  it('walk 3, part 2, row 1 — a second run writes no second row for the same violation, and still reports it', async () => {
    const { service, audit, client } = makeService({
      kYCRecord: [
        { id: 'kyc-1', createdByUserId: 'user-a', approvedByUserId: 'user-a' },
      ],
    });
    (client['auditLogEntry'] as { findMany: Mock }).findMany.mockResolvedValue([
      {
        entityId: 'KYCRecord:kyc-1',
        afterValue: {
          pairLabel: 'createdByUserId / approvedByUserId',
          makerField: 'createdByUserId',
          checkerField: 'approvedByUserId',
          userId: 'user-a',
        },
      },
    ]);
    const report = await service.runSelfApprovalAudit('auditor-1');
    expect(report.violations).toHaveLength(1);
    expect(audit.recordMany).not.toHaveBeenCalled();
  });

  it('an office that recorded settlements keeps the closed pair, and a violation in it, by name (239/23)', async () => {
    const { service } = makeService({
      settlement: [
        {
          id: 's-1',
          approvedByUserId: 'user-a',
          secondApproverUserId: 'user-a',
        },
        {
          id: 's-2',
          approvedByUserId: 'user-a',
          secondApproverUserId: 'user-b',
        },
      ],
    });
    const report = await service.runSelfApprovalAudit('auditor-1');
    expect(report.byPair).toContainEqual(
      expect.objectContaining({
        entityType: 'Settlement',
        pairLabel: 'approvedByUserId / secondApproverUserId',
        rowsChecked: 2,
        violationCount: 1,
      }),
    );
  });

  it('module 11 — what is written now, passed through the trail itself, is recognised on the next run', async () => {
    const rows = {
      kYCRecord: [
        { id: 'kyc-1', createdByUserId: USER_A, approvedByUserId: USER_A },
      ],
      // Two pairs of one table: the first being written down must not hide the second.
      needsAssessment: [
        {
          id: 'na-1',
          createdByUserId: USER_A,
          reviewedByUserId: USER_A,
          approvedByUserId: USER_A,
        },
      ],
    };
    const first = makeService(rows);
    await first.service.runSelfApprovalAudit('auditor-1');
    const written = (
      first.audit.recordMany.mock.calls[0][0] as Array<{
        entityId: string;
        afterValue: Prisma.InputJsonValue;
      }>
    ).map((row) => ({
      entityId: row.entityId,
      afterValue: withoutText(row.afterValue).value,
    }));
    expect(written).toHaveLength(4);
    // The label is a text and the trail takes it out: that is why the pair is read by its two field names.
    expect(JSON.stringify(written)).not.toContain('createdByUserId / ');

    const second = makeService(rows);
    (
      second.client['auditLogEntry'] as { findMany: Mock }
    ).findMany.mockResolvedValue(written);
    await second.service.runSelfApprovalAudit('auditor-1');
    expect(second.audit.recordMany).not.toHaveBeenCalled();

    // One of the four was not written down yet: that one, and no other, is.
    const third = makeService(rows);
    (
      third.client['auditLogEntry'] as { findMany: Mock }
    ).findMany.mockResolvedValue(written.slice(1));
    await third.service.runSelfApprovalAudit('auditor-1');
    expect(third.audit.recordMany).toHaveBeenCalledTimes(1);
    expect(third.audit.recordMany.mock.calls[0][0]).toHaveLength(1);
  });

  it('the trail keeps both field names of every pair', () => {
    for (const pair of [
      ...MAKER_CHECKER_REGISTRY,
      {
        makerField: 'issuedByUserId',
        checkerField: 'checkedByUserId',
      },
    ]) {
      const { withheld } = withoutText({
        makerField: pair.makerField,
        checkerField: pair.checkerField,
      });
      expect(withheld).toEqual([]);
    }
  });

  it('runScheduledAudit delegates to the same scan with the system account id', async () => {
    const { service, audit } = makeService({
      kYCRecord: [
        { id: 'kyc-1', createdByUserId: 'user-a', approvedByUserId: 'user-a' },
      ],
    });

    await service.runScheduledAudit('system-user-1');

    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'system-user-1' }),
    );
    expect(audit.recordMany).toHaveBeenCalledWith([
      expect.objectContaining({ userId: 'system-user-1' }),
    ]);
  });
});
