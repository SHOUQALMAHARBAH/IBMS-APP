import { Prisma } from '@ibms/db';
import { describe, expect, it, vi } from 'vitest';

import { MAKER_CHECKER_REGISTRY } from '../common/maker-checker-pairs.config';
import { SLA_REGISTRY } from '../modules/sla/sla-registry.config';
import type { PrismaService } from '../prisma/prisma.service';
import {
  RECORD_NAME_SOURCES,
  RecordNamesRepository,
} from './record-names.repository';

describe('a record is shown by its own number or its day, never by its id (module 7 item 17)', () => {
  it('knows every type a timer or a maker/checker pair is about', () => {
    const types = [
      ...SLA_REGISTRY.map((w) => w.entityType),
      ...MAKER_CHECKER_REGISTRY.map((p) => p.entityType),
    ];
    expect(types.length).toBeGreaterThan(20);
    for (const type of types) {
      expect(Object.keys(RECORD_NAME_SOURCES)).toContain(type);
    }
  });

  it('asks only for columns that exist', () => {
    const models = new Map(
      Prisma.dmmf.datamodel.models.map((m) => [m.name, m.fields]),
    );
    for (const [type, source] of Object.entries(RECORD_NAME_SOURCES)) {
      const fields = (models.get(type) ?? []).map((f) => f.name);
      expect(source.model).toBe(type[0].toLowerCase() + type.slice(1));
      for (const column of Object.keys(source.select)) {
        expect(fields, type).toContain(column);
      }
    }
  });

  it('gives a settlement its claim’s number, a survey its day, and says nothing of a lost record', async () => {
    const settlement = vi.fn().mockResolvedValue([
      {
        id: 's1',
        claim: { claimNumber: null, insurerClaimReference: 'JI-77' },
        createdAt: new Date('2026-03-01T00:00:00Z'),
      },
    ]);
    const needs = vi
      .fn()
      .mockResolvedValue([
        { id: 'n1', createdAt: new Date('2026-04-02T00:00:00Z') },
      ]);
    const repo = new RecordNamesRepository({
      client: {
        settlement: { findMany: settlement },
        needsAssessment: { findMany: needs },
      },
    } as unknown as PrismaService);

    const names = await repo.namesFor([
      { entityType: 'Settlement', entityId: 's1' },
      { entityType: 'Settlement', entityId: 'gone' },
      { entityType: 'NeedsAssessment', entityId: 'n1' },
      { entityType: 'SomethingNew', entityId: 'x' },
    ]);

    expect(names.get('s1')?.reference).toBe('JI-77');
    expect(names.get('n1')).toEqual({
      reference: null,
      at: '2026-04-02T00:00:00.000Z',
    });
    expect(names.has('gone')).toBe(false);
    expect(settlement).toHaveBeenCalledTimes(1);
  });
});
