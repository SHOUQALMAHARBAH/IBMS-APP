import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { RopaEntryService } from './ropa-entry.service';
import type { RopaEntryRepository } from '../../repositories/ropa-entry.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuditService } from '../audit/audit.service';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'ropa-1',
  processingActivity: 'KYC identity verification',
  categoriesOfData: ['national_id'],
  purpose: 'Regulatory KYC compliance',
  recipients: ['Internal Compliance team'],
  retentionPeriodMonths: 120,
  updatedAt: new Date('2026-09-07T00:00:00.000Z'),
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
  ownerDepartment: null,
  subjectCategories: ['العملاء'],
  legalBasis: 'CONTRACT',
  crossBorderTransfer: false,
  securityControls: 'تشفير',
  lastReviewedOn: null,
  lastReviewedByUserId: null,
  ...over,
});

function makeService(over: { repo?: Record<string, unknown> } = {}) {
  const repo = {
    create: vi.fn().mockResolvedValue(row()),
    findById: vi.fn().mockResolvedValue(row()),
    findMany: vi.fn().mockResolvedValue([row()]),
    placeOf: vi.fn().mockResolvedValue(1),
    departmentExists: vi.fn().mockResolvedValue(true),
    update: vi
      .fn()
      .mockImplementation((id: string, data: Record<string, unknown>) =>
        Promise.resolve(row({ id, ...data })),
      ),
    ...over.repo,
  };
  const users = {
    displayNamesForUserIds: vi.fn().mockResolvedValue(new Map()),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new RopaEntryService(
    repo as unknown as RopaEntryRepository,
    users as unknown as UserRepository,
    audit as unknown as AuditService,
  );
  return { service, repo, audit };
}

describe('RopaEntryService.create/update', () => {
  it('refuses a department the office does not have', async () => {
    const { service, repo } = makeService({
      repo: { departmentExists: vi.fn().mockResolvedValue(false) },
    });
    await expect(
      service.update('ropa-1', { ownerDepartmentId: 'd-1' }, 'u-dpo'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('a review writes its day and who did it', async () => {
    const { service, repo } = makeService();
    await service.review('ropa-1', 'u-dpo');
    expect(repo.update).toHaveBeenCalledWith(
      'ropa-1',
      expect.objectContaining({ lastReviewedByUserId: 'u-dpo' }),
    );
  });

  it('404s updating an unknown entry', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      service.update('nope', { purpose: 'x' }, 'u-dpo'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('RopaEntryService.get/list', () => {
  it('404s an unknown id', async () => {
    const { service } = makeService({
      repo: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(service.get('nope')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists every entry', async () => {
    const { service } = makeService();
    const rows = await service.list();
    expect(rows).toHaveLength(1);
  });
});
