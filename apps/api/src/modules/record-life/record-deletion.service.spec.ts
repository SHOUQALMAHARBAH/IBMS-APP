import { describe, expect, it, vi } from 'vitest';
import { RecordDeletionService } from './record-deletion.service';

const NOW = new Date('2027-02-10T01:00:00Z');
const report = (id: string, replacedAt = new Date('2027-01-01T01:00:00Z')) => ({
  id,
  organizationId: 'org',
  customerId: `customer-of-${id}`,
  documentId: `doc-${id}`,
  replacedAt,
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
      {
        daysByStart: () => Promise.resolve({ for: () => 7, fewest: 7 }),
      } as never,
      { run: eraseUnderRule } as never,
      { record: () => Promise.resolve() } as never,
      { waiting: () => Promise.resolve([]) } as never,
    );
    const result = await service.sweep('system', NOW);
    expect(eraseUnderRule).toHaveBeenCalledTimes(3);
    expect(result.reportsDeleted).toBe(2);
  });

  it('a report replaced before the office lengthened its days goes by the days of that day', async () => {
    const changed = new Date('2027-02-01T00:00:00Z');
    const eraseUnderRule = vi.fn((...asked: [string, string]) =>
      Promise.resolve({ erased: asked.length === 2 }),
    );
    const service = new RecordDeletionService(
      {
        loosePapers: () => Promise.resolve([]),
        activeUserIds: () => Promise.resolve(new Set<string>()),
        replacedReports: () =>
          Promise.resolve([
            report('before', new Date('2027-01-31T01:00:00Z')),
            report('after', new Date('2027-02-02T01:00:00Z')),
          ]),
        refusedRows: () => Promise.resolve([]),
        officeCopiesPastTheirPeriod: () => Promise.resolve([]),
      } as never,
      {
        daysByStart: () =>
          Promise.resolve({
            for: (at: Date) => (at < changed ? 7 : 30),
            fewest: 7,
          }),
      } as never,
      { run: eraseUnderRule } as never,
      { record: () => Promise.resolve() } as never,
      { waiting: () => Promise.resolve([]) } as never,
    );
    await service.sweep('system', NOW);
    expect(eraseUnderRule.mock.calls.map(([, id]) => id)).toEqual(['before']);
  });
});
