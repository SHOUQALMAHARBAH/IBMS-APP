import { randomInt, randomUUID } from 'node:crypto';
import { Prisma } from '@ibms/db';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service';
import { OrgContextService } from '../../common/org-context/org-context.service';
import type { AuditAnomalyDetectionService } from './audit-anomaly-detection.service';
import {
  fieldNameOf,
  isOwnEntityType,
  isOwnFieldName,
  isOwnRecordId,
  mayStandInTheTrail,
  withoutText,
  withText,
} from './audit-safe-value';
import type { AuditTextVault } from './audit-text-vault.service';
import { AuditService } from './audit.service';

/**
 * OWNER DECISION 240/1 — «لا اسم ولا عنوان ولا بريد ولا مستلم ولا نص حر». The one place that decides, tried
 * against what a person can type rather than against the call sites that exist today.
 */
const LATIN = 'abcdefghijklmnopqrstuvwxyz';
const ARABIC = 'ابتثجحخدذرزسشصضطظعغفقكلمنهويءةى';
const pick = (from: string, n: number) =>
  Array.from({ length: n }, () => from[randomInt(from.length)]).join('');
const digits = (n: number) => `${randomInt(1, 10)}${pick('0123456789', n - 1)}`;
const upperFirst = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Every shape of text a person types that this code could mistake for its own. */
const TYPED: Record<string, () => string> = {
  'an Arabic name': () => `${pick(ARABIC, 5)} ${pick(ARABIC, 7)}`,
  'one Arabic word': () => pick(ARABIC, 6),
  'one Latin word': () => upperFirst(pick(LATIN, 11)),
  'one Latin word in small letters': () => pick(LATIN, 11),
  'one Latin word in capitals': () => pick(LATIN, 11).toUpperCase(),
  'two Latin words joined': () =>
    `${pick(LATIN, 6)}_${pick(LATIN, 6)}`.toUpperCase(),
  'an e-mail': () => `${pick(LATIN, 7)}.${pick(LATIN, 5)}@example.test`,
  'the first half of an e-mail': () => `${pick(LATIN, 7)}.${pick(LATIN, 5)}`,
  'a telephone': () => `+9627${digits(8)}`,
  'a telephone without its plus': () => `07${digits(8)}`,
  'a national number': () => digits(10),
  'a passport number': () => `${pick(LATIN, 1).toUpperCase()}${digits(7)}`,
  'a policy number': () => `P-${digits(4)}/${digits(5)}`,
  'the last four of a card': () => `${randomInt(3, 10)}${digits(3)}`,
  'a sentence': () => `${pick(ARABIC, 4)}، ${pick(LATIN, 5)} ${digits(3)}.`,
};

function service() {
  const written: unknown[] = [];
  const withheldTexts: string[] = [];
  const create = vi.fn((args: { data: unknown }) => {
    written.push(args.data);
    return Promise.resolve({
      ...(args.data as object),
      occurredAt: new Date(),
    });
  });
  const client = {
    auditLogEntry: { create },
    recordHistoryText: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  const vault = {
    rowsFor: vi.fn(
      (_entry: unknown, sides: { withheld: { text: string }[] }[]) => {
        withheldTexts.push(
          ...sides.flatMap((s) => s.withheld.map((w) => w.text)),
        );
        return [{ sealed: true }];
      },
    ),
  };
  return {
    written,
    withheldTexts,
    client,
    vault,
    audit: new AuditService(
      { client } as unknown as PrismaService,
      {
        evaluate: vi.fn().mockResolvedValue(undefined),
      } as unknown as AuditAnomalyDetectionService,
      new OrgContextService(),
      vault as unknown as AuditTextVault,
    ),
  };
}

describe('nothing a person typed stands in an audit row', () => {
  for (const [what, make] of Object.entries(TYPED)) {
    it(`${what}: not as a value, a list entry, a key, a kind or an id`, async () => {
      const { audit, written, withheldTexts } = service();
      const planted: string[] = [];
      const plant = () => {
        const text = make();
        planted.push(text);
        return text;
      };
      for (let round = 0; round < 25; round += 1) {
        await audit.record({
          userId: randomUUID(),
          action: 'UPDATE',
          entityType: plant(),
          entityId: plant(),
          customerId: randomUUID(),
          beforeValue: { registeredAddress: plant(), note: null },
          afterValue: {
            reason: plant(),
            customerToldOn: plant(),
            status: plant(),
            fields: [plant(), 'legalName'],
            nested: { deeper: [{ name: plant() }] },
            [plant()]: { [plant()]: true },
          },
        });
      }
      const rows = JSON.stringify(written);
      expect(planted.length).toBeGreaterThan(200);
      // Four digits also happen inside a random id, so a short plant is looked for on its own.
      const stands = (text: string) =>
        rows.includes(text.length > 6 ? text : `"${text}"`);
      expect(planted.filter(stands)).toEqual([]);
      // Taken out is not thrown away: every one of them reached the encrypted record.
      expect(planted.filter((text) => !withheldTexts.includes(text))).toEqual(
        [],
      );
    });
  }

  it('a number that could be a telephone or an identity card is a text too, and a count is not', () => {
    const { value, withheld } = withoutText({
      matching: 12_345_678,
      amount: 962_791_234_567,
      nationalNumber: 9_991_234_567,
      phoneLast4: 4321,
      nationalNumbersFilled: 41,
    });
    expect(value).toEqual({
      matching: 12_345_678,
      nationalNumbersFilled: 41,
      changedFields: ['amount', 'nationalNumber', 'phoneLast4'],
    });
    expect(withheld).toHaveLength(3);
  });

  it('a date of birth is withheld under any name, and a date of business is kept', () => {
    const { value } = withoutText({
      dateOfBirth: '1980-02-03',
      decidedOn: '2026-12-28',
      identityCorrection: {
        field: 'dateOfBirth',
        before: '1980-02-03',
        after: '1981-02-03',
      },
    });
    expect(JSON.stringify(value)).not.toMatch(/198[01]/);
    expect(value).toMatchObject({
      decidedOn: '2026-12-28',
      identityCorrection: { field: 'dateOfBirth' },
    });
  });

  it('a fingerprint of a national number points at him for good, and the digest of a file does not', () => {
    const digest = 'a'.repeat(64);
    const { value } = withoutText({ nationalIdKey: digest, sha256: digest });
    expect(value).toEqual({
      sha256: digest,
      changedFields: ['nationalIdKey'],
    });
  });
});

describe('what the row keeps', () => {
  it('ids, dates, amounts, counts, our own words, and the names of the fields', () => {
    const id = randomUUID();
    const kept = {
      policyId: id,
      status: 'ISSUED',
      issuedOn: '2026-12-28',
      sentAt: '2026-12-28T10:00:00.000Z',
      premium: '125.500',
      page: 3,
      isMedical: true,
      fieldsCorrected: ['registeredAddress', 'legalName'],
    };
    expect(withoutText(kept)).toEqual({ value: kept, withheld: [] });
  });

  it('an amount is one by its type; the same digits typed as a text are not', () => {
    expect(
      withoutText({ premium: new Prisma.Decimal('125') as never }),
    ).toEqual({ value: { premium: new Prisma.Decimal('125') }, withheld: [] });
    expect(withoutText({ premium: '125' }).value).toEqual({
      changedFields: ['premium'],
    });
  });

  it('a word of ours is a word where a state stands, and a name where a name stands', () => {
    expect(withoutText({ status: 'resolved', method: 'cash' })).toEqual({
      value: { status: 'resolved', method: 'cash' },
      withheld: [],
    });
    expect(
      withoutText({
        legalName: 'photo',
        to: 'cash',
        workflowName: 'dpia_review',
      }),
    ).toEqual({
      value: {
        workflowName: 'dpia_review',
        changedFields: ['legalName', 'to'],
      },
      withheld: [
        { field: 'legalName', text: 'photo' },
        { field: 'to', text: 'cash' },
      ],
    });
  });

  it('a permission code is kept where a role’s change is written, and an e-mail’s first half is not', () => {
    expect(mayStandInTheTrail('permissionCodes.0', 'claim.read')).toBe(true);
    expect(mayStandInTheTrail('removed.3', 'customer.360-view.read')).toBe(
      true,
    );
    expect(mayStandInTheTrail('reason', 'samer.khatib')).toBe(false);
    expect(mayStandInTheTrail('permissionCodes.0', 'samer')).toBe(false);
    const climbing = 'dsr_access_deletion::data_protection_officer';
    expect(mayStandInTheTrail('workflowName', climbing)).toBe(true);
    expect(mayStandInTheTrail('workflowName', 'dpia_review::samer')).toBe(
      false,
    );
  });

  it('says which field changed by its own name, however deep it stood', () => {
    expect(
      withoutText({
        after: { registeredAddress: 'شارع الجامعة', notes: ['أ ب', 'ج د'] },
      }).value,
    ).toEqual({
      after: { notes: [] },
      changedFields: ['registeredAddress', 'notes'],
    });
    expect(fieldNameOf('after.notes.1')).toBe('notes');
    expect(fieldNameOf('field_1')).toBe('');
  });

  it('the text goes back to its own place for whoever may read it', () => {
    const typed = {
      before: { registeredAddress: 'شارع الجامعة' },
      after: { registeredAddress: 'شارع المدينة', customerType: 'CORPORATE' },
    };
    const { value, withheld } = withoutText(typed);
    expect(withText(value as Prisma.JsonValue, withheld)).toEqual(typed);
  });

  it('a kind or an id is ours only when it is on a list', () => {
    expect(isOwnEntityType('Policy')).toBe(true);
    expect(isOwnEntityType('CustomerSearch')).toBe(true);
    expect(isOwnEntityType('Ahmad')).toBe(false);
    const id = randomUUID();
    for (const own of [
      id,
      `${id}:${id}`,
      `PolicyChecking:${id}`,
      'queue:book-wide',
      'branch:' + id,
      '2026-12',
      '2026-Q4',
      '2026-12-28T10:00:00.000Z',
    ]) {
      expect(isOwnRecordId(own), own).toBe(true);
    }
    for (const typed of ['ahmad', 'P-77', '9991234567', `${id}:ahmad`]) {
      expect(isOwnRecordId(typed), typed).toBe(false);
    }
    expect(isOwnFieldName('customerToldOn')).toBe(true);
    expect(isOwnFieldName('ahmad')).toBe(false);
    expect(isOwnFieldName('Ahmad')).toBe(false);
    expect(isOwnFieldName('SMITH')).toBe(false);
  });
});

describe('whose text it is', () => {
  it('the customer is found from the record when the caller did not name him', async () => {
    const { audit, client, vault } = service();
    const claimId = randomUUID();
    const customerId = randomUUID();
    client.$queryRaw.mockResolvedValueOnce([{ id: claimId, customerId }]);
    await audit.record({
      userId: randomUUID(),
      action: 'UPDATE',
      entityType: 'Claim',
      entityId: claimId,
      afterValue: { reason: 'اتصل سامر' },
    });
    expect(vault.rowsFor).toHaveBeenCalledWith(
      expect.objectContaining({ customerId }),
      expect.anything(),
    );
  });

  it('a word searched for and not found belongs to nobody, so it is not kept', async () => {
    const { audit, client, vault, written } = service();
    const userId = randomUUID();
    const search = {
      userId,
      action: 'READ' as const,
      entityType: 'CustomerSearch',
      entityId: userId,
    };
    await audit.record({
      ...search,
      afterValue: { term: 'سامر', matchedCustomerIds: [] },
    });
    expect(vault.rowsFor).not.toHaveBeenCalled();
    expect(client.recordHistoryText.createMany).not.toHaveBeenCalled();
    expect(written).toEqual([
      expect.objectContaining({
        afterValue: { matchedCustomerIds: [], changedFields: ['term'] },
      }),
    ]);
    // Found: the text hangs on whom it found, and goes with him.
    await audit.record({
      ...search,
      afterValue: { term: 'سامر', matchedCustomerIds: [randomUUID()] },
    });
    expect(vault.rowsFor).toHaveBeenCalledTimes(1);
    // A colleague looked for and not found is kept: that is how «who was he after» is answered.
    await audit.record({
      ...search,
      entityType: 'EmployeeSearch',
      afterValue: { term: 'سامر', matchedEmployeeIds: [] },
    });
    expect(vault.rowsFor).toHaveBeenCalledTimes(2);
  });
});
