import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { DEFAULT_PAGE_SIZE } from '../../common/pagination';
import { AuditTrailService } from './audit-trail.service';
import type { AuditTrailRepository } from '../../repositories/audit-trail.repository';
import type { AuditService } from '../audit/audit.service';
import type { AuditTextVault } from '../audit/audit-text-vault.service';
import type { UserRepository } from '../../repositories/user.repository';
import type {
  AuditLogEntryRow,
  DocumentVersionRow,
} from './audit-trail.config';

const reader = (...codes: string[]) => ({
  id: 'u-auditor',
  permissions: new Set(codes),
});
const AUDITOR = reader('audit-log.read', 'customer.read');

function logRow(over: Partial<AuditLogEntryRow> = {}): AuditLogEntryRow {
  return {
    id: 'audit-1',
    userId: 'user-1',
    action: 'UPDATE',
    entityType: 'Policy',
    entityId: 'policy-1',
    beforeValue: null,
    afterValue: { status: 'VERIFIED' },
    isSensitiveDataAccess: false,
    actorRoleIds: [],
    actorRoleNames: [],
    occurredAt: new Date('2026-09-07T08:00:00.000Z'),
    ...over,
  };
}

function docVersion(
  over: Partial<DocumentVersionRow> = {},
): DocumentVersionRow {
  return {
    id: 'doc-1',
    versionNumber: 1,
    fileName: 'policy-schedule.pdf',
    category: 'POLICY',
    classification: 'CONFIDENTIAL',
    uploadedByUserId: 'user-1',
    deletionLocked: true,
    deletionOverrideByUserId: null,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    previousVersionId: null,
    ...over,
  };
}

function makeService(
  over: {
    repo?: Record<string, unknown>;
    users?: Record<string, unknown>;
  } = {},
) {
  const repo = {
    findAuditLog: vi.fn().mockResolvedValue([logRow()]),
    countAuditLog: vi.fn().mockResolvedValue(1),
    findWorkflowHistory: vi
      .fn()
      .mockResolvedValue([logRow({ action: 'TRANSITION' })]),
    findDocumentAuditTrail: vi
      .fn()
      .mockResolvedValue([
        logRow({ entityType: 'Document', entityId: 'doc-1' }),
      ]),
    findDocumentVersionChain: vi.fn().mockResolvedValue([docVersion()]),
    findAuditEntry: vi.fn().mockResolvedValue(logRow()),
    customersBehind: vi.fn().mockResolvedValue(new Map()),
    findCustomers: vi.fn().mockResolvedValue([]),
    findCustomerByNumber: vi.fn().mockResolvedValue(null),
    recordsOf: vi.fn().mockResolvedValue([]),
    ...over.repo,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // Resolves the page's actor ids to names. Empty by default, so the existing cases assert the
  // unresolvable path — which is a real state (a seed, a scheduled sweep) and must render the id.
  const users = {
    findSummariesByIds: vi.fn().mockResolvedValue([]),
    /*
     * Item 1 — the DOCUMENT-VERSION uploader's name comes from decision 48's resolver, while
     * `findSummariesByIds` above still supplies the AUDIT ROW's stored actor name. Both doubles
     * exist in this one file on purpose: it is the one service where both sides of that boundary
     * are exercised ten lines apart.
     */
    displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
    ...over.users,
  };
  const vault = { textsOf: vi.fn().mockResolvedValue(new Map()) };
  const service = new AuditTrailService(
    repo as unknown as AuditTrailRepository,
    audit as unknown as AuditService,
    users as unknown as UserRepository,
    vault as unknown as AuditTextVault,
  );
  return { service, repo, audit, users, vault };
}

describe('AuditTrailService.browseAuditLog (Process 57)', () => {
  it('passes filters through to the repository and audits the read', async () => {
    const { service, repo, audit } = makeService();
    const rows = await service.browseAuditLog(
      { entityType: 'Policy', entityId: 'policy-1' },
      AUDITOR,
    );
    // The page query and the count run on the SAME filter, so "of N" can
    // never contradict the rows on screen.
    const expectedFilter = expect.objectContaining({
      entityType: 'Policy',
      entityId: 'policy-1',
    }) as unknown;
    expect(repo.findAuditLog).toHaveBeenCalledWith(
      expectedFilter,
      DEFAULT_PAGE_SIZE,
      0,
    );
    expect(repo.countAuditLog).toHaveBeenCalledWith(expectedFilter);
    expect(rows.items).toHaveLength(1);
    expect(rows.total).toBe(1);
    expect(rows.page).toBe(0);
    expect(rows.pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-auditor',
        action: 'READ',
        entityType: 'AuditLogEntry',
        entityId: 'browse',
        isSensitiveDataAccess: true,
      }),
    );
  });

  it('converts from/to query strings into Date filters', async () => {
    const { service, repo } = makeService();
    await service.browseAuditLog(
      { from: '2026-01-01T00:00:00.000Z', to: '2026-02-01T00:00:00.000Z' },
      AUDITOR,
    );
    const [filterArg] = repo.findAuditLog.mock.calls[0] as [
      { from?: Date; to?: Date },
    ];
    expect(filterArg.from).toBeInstanceOf(Date);
    expect(filterArg.to).toBeInstanceOf(Date);
  });

  it('does not fail the read if the audit write itself fails', async () => {
    const { service, audit } = makeService();
    audit.record.mockRejectedValueOnce(new Error('audit down'));
    const page = await service.browseAuditLog({}, AUDITOR);
    expect(page.items).toHaveLength(1);
  });
});

describe('AuditTrailService.documentHistory (Process 57)', () => {
  it('404s when the document does not exist', async () => {
    const { service } = makeService({
      repo: { findDocumentVersionChain: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.documentHistory('nope', AUDITOR),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the ordered version chain plus its audit trail, and audits the read', async () => {
    const { service, repo, audit } = makeService({
      repo: {
        findDocumentVersionChain: vi.fn().mockResolvedValue([
          docVersion({ id: 'doc-1', versionNumber: 1 }),
          docVersion({
            id: 'doc-2',
            versionNumber: 2,
            previousVersionId: 'doc-1',
          }),
        ]),
      },
    });
    const history = await service.documentHistory('doc-2', AUDITOR);
    expect(history.requestedDocumentId).toBe('doc-2');
    expect(history.versions.map((v) => v.id)).toEqual(['doc-1', 'doc-2']);
    expect(
      history.versions.find((v) => v.id === 'doc-2')?.isRequestedVersion,
    ).toBe(true);
    expect(repo.findDocumentAuditTrail).toHaveBeenCalledWith(
      ['doc-1', 'doc-2'],
      expect.any(Number),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-auditor',
        action: 'READ',
        entityType: 'Document',
        entityId: 'doc-2',
        isSensitiveDataAccess: true,
      }),
    );
  });
});

describe('AuditTrailService.workflowHistory (Process 57)', () => {
  it('queries TRANSITION rows for the given entity and audits the read against that entity', async () => {
    const { service, repo, audit } = makeService();
    const rows = await service.workflowHistory(
      { entityType: 'Claim', entityId: 'claim-1' },
      AUDITOR,
    );
    expect(repo.findWorkflowHistory).toHaveBeenCalledWith(
      'Claim',
      'claim-1',
      expect.any(Number),
    );
    expect(rows).toHaveLength(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-auditor',
        action: 'READ',
        entityType: 'Claim',
        entityId: 'claim-1',
        isSensitiveDataAccess: true,
      }),
    );
  });
});

const SAMER = {
  id: 'cus-1',
  customerNumber: 50,
  legalName: 'سامر الحوراني',
  identityErasedAt: null as Date | null,
};

describe('whose record a row is about (decision 240/1)', () => {
  const behind = (row = SAMER, over: Partial<AuditLogEntryRow> = {}) =>
    makeService({
      repo: {
        findAuditLog: vi.fn().mockResolvedValue([logRow(over)]),
        customersBehind: vi
          .fn()
          .mockResolvedValue(new Map([['Policy:policy-1', row.id]])),
        findCustomers: vi.fn().mockResolvedValue([row]),
      },
    });

  it('names him from his live file', async () => {
    const page = await behind().service.browseAuditLog({}, AUDITOR);
    expect(page.items[0].customer).toEqual({
      id: 'cus-1',
      customerNumber: 50,
      name: 'سامر الحوراني',
      erased: false,
    });
  });

  it('after the erasure the number stays and there is no name to send', async () => {
    const page = await behind({
      ...SAMER,
      legalName: 'عميل مُحيت بياناته',
      identityErasedAt: new Date(),
    }).service.browseAuditLog({}, AUDITOR);
    expect(page.items[0].customer).toMatchObject({
      customerNumber: 50,
      name: null,
      erased: true,
    });
  });

  it.each(['SuspicionReport', 'CustomerMedicalReport'])(
    'a row about a %s names nobody to a reader of the log alone',
    async (entityType) => {
      const { service, repo } = behind(SAMER, { entityType });
      const page = await service.browseAuditLog({}, AUDITOR);
      expect(page.items[0].customer).toBeNull();
      expect(repo.customersBehind).not.toHaveBeenCalled();
    },
  );

  it('«العميل رقم 50» reads his records, and a number nobody has reads none', async () => {
    const { service, repo } = makeService();
    repo.findCustomerByNumber.mockResolvedValueOnce(SAMER);
    repo.recordsOf.mockResolvedValueOnce([
      { entityType: 'Policy', ids: ['policy-1'] },
    ]);
    const page = await service.browseAuditLog({ customerNumber: 50 }, AUDITOR);
    expect(page.customer).toMatchObject({ customerNumber: 50 });
    expect(repo.findAuditLog.mock.calls[0][0]).toMatchObject({
      records: [{ entityType: 'Policy', ids: ['policy-1'] }],
    });
    // Nor does the filter say what the name beside the row would not.
    const shown = repo.recordsOf.mock.calls[0][1] as (k: string) => boolean;
    expect([
      shown('Policy'),
      shown('SuspicionReport'),
      shown('CustomerMedicalReport'),
    ]).toEqual([true, false, false]);

    const none = await service.browseAuditLog({ customerNumber: 51 }, AUDITOR);
    expect(none.customer).toBeNull();
    expect(repo.findAuditLog.mock.calls[1][0]).toMatchObject({ records: [] });
  });

  it('without the filter the answer says nothing about a customer it was not asked for', async () => {
    const page = await makeService().service.browseAuditLog({}, AUDITOR);
    expect(page).not.toHaveProperty('customer');
  });
});

describe('one entry, opened', () => {
  it('404s when it does not exist', async () => {
    const { service } = makeService({
      repo: { findAuditEntry: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.entry('nope', AUDITOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('is recorded before a text leaves, and nothing leaves when that fails', async () => {
    const { service, audit, vault } = makeService();
    vault.textsOf.mockResolvedValue(
      new Map([
        [
          'audit-1',
          { BEFORE: [], AFTER: [{ field: 'reason', text: 'اتصل اليوم' }] },
        ],
      ]),
    );
    const opened = await service.entry('audit-1', AUDITOR);
    expect(opened.changes).toContainEqual({
      field: 'reason',
      before: [],
      after: [{ kind: 'TEXT', value: 'اتصل اليوم' }],
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'AuditLogEntry',
        entityId: 'audit-1',
        isSensitiveDataAccess: true,
        afterValue: { view: 'entry', fieldsOpened: ['reason'] },
      }),
    );
    audit.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.entry('audit-1', AUDITOR)).rejects.toThrow(
      'audit down',
    );
  });
});
