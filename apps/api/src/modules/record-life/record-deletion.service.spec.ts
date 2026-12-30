import { describe, expect, it, vi } from 'vitest';
import { RecordDeletionService } from './record-deletion.service';

const NOW = new Date('2027-02-10T01:00:00Z');
const report = (id: string) => ({
  id,
  organizationId: 'org',
  customerId: `customer-of-${id}`,
  documentId: `doc-${id}`,
});

describe('the nightly deletions', () => {
  it('one record that fails is tried again tomorrow, and the others go on', async () => {
    const eraseUnderRule = vi.fn((_kind: string, id: string) =>
      id === 'broken'
        ? Promise.reject(new Error('the file store did not answer'))
        : Promise.resolve({ erased: true }),
    );
    const service = new RecordDeletionService(
      {
        loosePapers: () => Promise.resolve([]),
        activeUserIds: () => Promise.resolve(new Set<string>()),
        replacedReports: () =>
          Promise.resolve([report('one'), report('broken'), report('three')]),
        refusedRows: () => Promise.resolve([]),
        officeCopiesPastTheirPeriod: () => Promise.resolve([]),
      } as never,
      { getPolicy: () => Promise.resolve({ durationValue: 7 }) } as never,
      { run: eraseUnderRule } as never,
      { record: () => Promise.resolve() } as never,
      { waiting: () => Promise.resolve([]) } as never,
    );
    vi.spyOn(
      service as unknown as { days: () => Promise<number> },
      'days',
    ).mockResolvedValue(7);
    const result = await service.sweep('system', NOW);
    expect(eraseUnderRule).toHaveBeenCalledTimes(3);
    expect(result.reportsDeleted).toBe(2);
  });
});
