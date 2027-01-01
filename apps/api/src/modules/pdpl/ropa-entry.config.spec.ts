import { describe, expect, it } from 'vitest';
import {
  deriveRopaEntryView,
  ropaEntryAuditSnapshot,
  type RopaEntryRow,
} from './ropa-entry.config';

const row = (over: Partial<RopaEntryRow> = {}): RopaEntryRow => ({
  id: 'ropa-1',
  processingActivity: 'KYC identity verification',
  categoriesOfData: ['national_id', 'contact_details'],
  purpose: 'Regulatory KYC compliance',
  recipients: ['Internal Compliance team'],
  retentionPeriodMonths: 120,
  updatedAt: new Date('2026-09-07T00:00:00.000Z'),
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
  ownerDepartment: null,
  subjectCategories: ['العملاء'],
  legalBasis: 'LEGAL_OBLIGATION',
  crossBorderTransfer: false,
  securityControls: null,
  lastReviewedOn: null,
  lastReviewedByUserId: null,
  ...over,
});
const naming = {
  serial: 1,
  reviewedByName: null,
  today: new Date('2026-09-08T00:00:00.000Z'),
};

describe('deriveRopaEntryView', () => {
  it('passes through arrays and serializes dates', () => {
    const v = deriveRopaEntryView(row(), naming);
    expect(v.categoriesOfData).toEqual(['national_id', 'contact_details']);
    expect(v.updatedAt).toBe('2026-09-07T00:00:00.000Z');
  });

  it('allows a null retentionPeriodMonths', () => {
    const v = deriveRopaEntryView(row({ retentionPeriodMonths: null }), naming);
    expect(v.retentionPeriodMonths).toBeNull();
  });
});

describe('a line written before the register asked for more', () => {
  it('says what is missing by saying nothing, and is due for its review', () => {
    const v = deriveRopaEntryView(row({ legalBasis: null }), naming);
    expect(v.legalBasis).toBeNull();
    expect(v.reviewDue).toBe(true);
  });
});

describe('ropaEntryAuditSnapshot', () => {
  it('includes the full processing-activity description', () => {
    const snap = ropaEntryAuditSnapshot(row());
    expect(snap).toMatchObject({
      ropaEntryId: 'ropa-1',
      processingActivity: 'KYC identity verification',
      purpose: 'Regulatory KYC compliance',
    });
  });
});
