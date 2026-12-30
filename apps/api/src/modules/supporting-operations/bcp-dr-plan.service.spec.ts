import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { BcpDrPlanService } from './bcp-dr-plan.service';
import type { BcpDrPlanRepository } from '../../repositories/bcp-dr-plan.repository';
import type { PaperService } from '../paper/paper.service';
import type { AuditService } from '../audit/audit.service';

function basePlan(over: Record<string, unknown> = {}) {
  return {
    id: 'plan-1',
    scenario: 'system_outage',
    planDocumentId: null,
    rtoHours: 4,
    rpoHours: 24,
    lastTestedAt: null,
    nextTestDueAt: null,
    ...over,
  };
}

function makeService(
  over: {
    repo?: Record<string, unknown>;
    papers?: Record<string, unknown>;
  } = {},
) {
  const repo = {
    create: vi.fn().mockResolvedValue(basePlan()),
    findById: vi.fn().mockResolvedValue(basePlan()),
    findMany: vi.fn().mockResolvedValue([basePlan()]),
    findPlanDocuments: vi.fn((ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({
          id,
          fileName: 'continuity-plan.pdf',
          storageRef: `db:documentContent/${id}`,
        })),
      ),
    ),
    update: vi.fn().mockResolvedValue(basePlan({ rtoHours: 8 })),
    recordTest: vi.fn().mockResolvedValue(
      basePlan({
        lastTestedAt: new Date('2026-09-06T09:00:00.000Z'),
        nextTestDueAt: new Date('2027-09-06T09:00:00.000Z'),
      }),
    ),
    ...over.repo,
  };
  const papers = {
    open: vi.fn().mockResolvedValue({
      bytes: Buffer.from('%PDF-1.4'),
      contentType: 'application/pdf',
      byteSize: 8,
      sha256: 'x',
    }),
    ...over.papers,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new BcpDrPlanService(
    repo as unknown as BcpDrPlanRepository,
    papers as unknown as PaperService,
    audit as unknown as AuditService,
  );
  return { service, repo, papers, audit };
}

describe('BcpDrPlanService.create', () => {
  it('creates a plan and writes a CREATE audit row', async () => {
    const { service, repo, audit } = makeService();
    const result = await service.create(
      { scenario: 'system_outage', rtoHours: 4, rpoHours: 24 },
      'actor-1',
    );
    expect(repo.create).toHaveBeenCalledWith({
      scenario: 'system_outage',
      planPaper: null,
      rtoHours: 4,
      rpoHours: 24,
    });
    expect(result.id).toBe('plan-1');
    // No document: said as null, never as an empty name.
    expect(result.planDocument).toBeNull();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE', entityType: 'BcpDrPlan' }),
    );
  });

  /*
   * OWNER DECISION 242 — REPOINTED. This asserted «404s when planDocumentId does not reference a
   * real Document»: the service looked the id up in the document register. The plan's document
   * is an uploaded paper now, named with WHO uploaded it, and the store's own conditional write
   * decides whether it may be filed (`module-18-left-c.e2e-spec.ts` proves that on a database).
   */
  it('names the uploaded paper with the person who uploaded it, and answers with its name', async () => {
    const { service, repo } = makeService({
      repo: {
        create: vi
          .fn()
          .mockResolvedValue(basePlan({ planDocumentId: 'paper-1' })),
      },
    });
    const result = await service.create(
      { scenario: 'system_outage', planPaperId: 'paper-1' },
      'actor-1',
    );
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        planPaper: { paperId: 'paper-1', uploadedByUserId: 'actor-1' },
      }),
    );
    expect(result.planDocument).toEqual({
      id: 'paper-1',
      fileName: 'continuity-plan.pdf',
      storageRef: 'db:documentContent/paper-1',
    });
  });
});

describe('BcpDrPlanService.list / get', () => {
  it('passes the optional scenario filter through', async () => {
    const { service, repo } = makeService();
    await service.list({ scenario: 'cyberattack_ransomware' });
    expect(repo.findMany).toHaveBeenCalledWith({
      scenario: 'cyberattack_ransomware',
    });
  });

  it('404s for an unknown plan', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.get('nope')).rejects.toThrow(NotFoundException);
  });
});

describe('BcpDrPlanService.coverage', () => {
  it('returns coverage across all five scenarios', async () => {
    const { service, repo } = makeService({
      repo: { findMany: vi.fn().mockResolvedValue([basePlan()]) },
    });
    const coverage = await service.coverage();
    expect(repo.findMany).toHaveBeenCalledWith({});
    expect(coverage).toHaveLength(5);
    expect(coverage.find((c) => c.scenario === 'system_outage')?.hasPlan).toBe(
      true,
    );
  });
});

describe('BcpDrPlanService.update', () => {
  it('updates the plan and writes an UPDATE audit row', async () => {
    const { service, repo, audit } = makeService();
    const result = await service.update('plan-1', { rtoHours: 8 }, 'actor-1');
    // No paper named: the plan keeps the document it has.
    expect(repo.update).toHaveBeenCalledWith('plan-1', {
      planPaper: undefined,
      rtoHours: 8,
      rpoHours: undefined,
    });
    expect(result.rtoHours).toBe(8);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE', entityType: 'BcpDrPlan' }),
    );
  });

  it('404s updating an unknown plan', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.update('nope', { rtoHours: 1 }, 'actor-1'),
    ).rejects.toThrow(NotFoundException);
  });

  // OWNER DECISION 242 — repointed from «404s reassigning to a non-existent plan document».
  it('a newly uploaded paper is named with the person who uploaded it', async () => {
    const { service, repo } = makeService();
    await service.update('plan-1', { planPaperId: 'paper-2' }, 'actor-1');
    expect(repo.update).toHaveBeenCalledWith(
      'plan-1',
      expect.objectContaining({
        planPaper: { paperId: 'paper-2', uploadedByUserId: 'actor-1' },
      }),
    );
  });
});

describe('BcpDrPlanService.openDocument (owner decision 242)', () => {
  it('opens the document the plan points at, through the store, as the reader', async () => {
    const { service, papers } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(basePlan({ planDocumentId: 'paper-1' })),
      },
    });
    const opened = await service.openDocument('plan-1', 'reader-1');
    expect(papers.open).toHaveBeenCalledWith('paper-1', 'reader-1');
    expect(opened.fileName).toBe('continuity-plan.pdf');
  });

  it('a plan with no document opens nothing, and the store is not asked', async () => {
    const { service, papers } = makeService();
    await expect(service.openDocument('plan-1', 'reader-1')).rejects.toThrow(
      NotFoundException,
    );
    expect(papers.open).not.toHaveBeenCalled();
  });

  it('a document with no stored file answers the same 404', async () => {
    const { service } = makeService({
      repo: {
        findById: vi
          .fn()
          .mockResolvedValue(basePlan({ planDocumentId: 'pointer-1' })),
      },
      papers: { open: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.openDocument('plan-1', 'reader-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('BcpDrPlanService.recordTest', () => {
  it('records the test and the next-due date, and writes an audit row', async () => {
    const { service, repo, audit } = makeService();
    const result = await service.recordTest(
      'plan-1',
      { nextTestDueAt: '2027-09-06T09:00:00.000Z' },
      'actor-1',
    );
    expect(repo.recordTest).toHaveBeenCalledWith(
      'plan-1',
      expect.any(Date),
      new Date('2027-09-06T09:00:00.000Z'),
    );
    expect(result.lastTestedAt).toBeTruthy();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE', entityType: 'BcpDrPlan' }),
    );
  });

  it('404s recording a test for an unknown plan', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.recordTest(
        'nope',
        { nextTestDueAt: '2027-09-06T09:00:00.000Z' },
        'actor-1',
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
