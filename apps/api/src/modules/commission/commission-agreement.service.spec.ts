import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@ibms/db';
import { CommissionAgreementService } from './commission-agreement.service';
import type { CommissionRepository } from '../../repositories/commission.repository';
import type { CommissionSettlementRepository } from '../../repositories/commission-settlement.repository';
import type { CommissionAccrualService } from './commission-accrual.service';
import type { AuditService } from '../audit/audit.service';
import type { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import type { AuthenticatedUser } from '../auth/auth.types';

const d = (v: string) => new Prisma.Decimal(v);

function makeService(over: Partial<Record<string, unknown>> = {}) {
  const commission = {
    insurerExists: vi.fn().mockResolvedValue(true),
    listInsurers: vi.fn().mockResolvedValue([]),
    findOpenAgreement: vi.fn().mockResolvedValue(null),
    firstWindowOf: vi.fn().mockResolvedValue(null),
    findAgreements: vi.fn().mockResolvedValue([]),
    findAgreementsForPair: vi.fn().mockResolvedValue([]),
    supersedeAndCreateAgreement: vi.fn(),
    ...over,
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // The managed catalogue the service resolves a typed line against. Real codes and names so the
  // resolver is exercised as written; the ids are fabricated because which uuid a database seeded
  // is not what these tests are about.
  // Both names, because the resolver matches either — and every test in this file was written in
  // English, which is how an Arabic-only 422 survived until somebody read the screen.
  const listStandard = vi.fn().mockResolvedValue([
    {
      id: 'line-property',
      code: 'PROPERTY_ALL_RISKS',
      nameEn: 'Property All Risks',
      nameAr: 'تأمين جميع أخطار الممتلكات',
    },
    {
      id: 'line-cyber',
      code: 'CYBER',
      nameEn: 'Cyber',
      nameAr: 'التأمين السيبراني',
    },
  ]);
  const lines = { listStandard, stoppedLines: vi.fn().mockResolvedValue([]) };
  const settlements = {
    policiesAwaitingRate: vi.fn().mockResolvedValue([]),
  };
  const accrual = { bringQuietly: vi.fn() };
  const service = new CommissionAgreementService(
    commission as unknown as CommissionRepository,
    audit as unknown as AuditService,
    lines as unknown as InsuranceLineRepository,
    settlements as unknown as CommissionSettlementRepository,
    accrual as unknown as CommissionAccrualService,
  );
  return { service, commission, audit, lines, settlements, accrual };
}

const agreementRow = (over: Record<string, unknown> = {}) => ({
  id: 'ag-new',
  insurerId: 'ins-1',
  insuranceLine: 'Property All Risks',
  ratePercent: d('15'),
  vatRatePercent: d('0'),
  effectiveFrom: new Date('2026-09-03T00:00:00.000Z'),
  effectiveTo: null,
  // Post Part I §5 split: the name lives on the global InsurerMaster.
  insurer: { insurerMaster: { legalName: 'Acme Insurance' } },
  ...over,
});

/**
 * MODULE 0 ITEM (h) widened `create`'s second parameter from `actorId: string` to the full caller,
 * because the role SCOPE lives on the caller's roles and an id alone cannot answer the question.
 *
 * ONE constant rather than eleven inline objects: eleven copies of a fixture is eleven places for
 * the next widening to be missed, and this spec is where that would show up.
 *
 * `roleScopes: []` is UNRESTRICTED — the ordinary case for every office that has not configured a
 * scope, and what keeps these tests about commission rather than about item (h).
 */
const ACTOR = {
  id: 'mgr-1',
  organizationId: 'org-1',
  email: 'manager@ibms.test',
  roleIds: ['role-1'],
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
  permissions: new Set<string>(['commission-rate.manage']),
  roleScopes: [],
} as unknown as AuthenticatedUser;

describe('CommissionAgreementService.create (Process 35)', () => {
  it('opens a new window for a pair with none, and audits it', async () => {
    const { service, commission, audit } = makeService({
      supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
    });

    const v = await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
      },
      ACTOR,
    );

    expect(v).toMatchObject({
      insurerId: 'ins-1',
      ratePercent: '15.00',
      isOpen: true,
    });
    expect(commission.supersedeAndCreateAgreement).toHaveBeenCalledWith(
      expect.objectContaining({ supersedeId: null }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CREATE',
        entityType: 'CommissionAgreement',
      }),
    );
  });

  it('supersedes the open window (its id is passed + an UPDATE audit row is written)', async () => {
    const open = {
      id: 'ag-old',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      ratePercent: d('12'),
    };
    const { service, commission, audit } = makeService({
      findOpenAgreement: vi.fn().mockResolvedValue(open),
      supersedeAndCreateAgreement: vi
        .fn()
        .mockResolvedValue(agreementRow({ id: 'ag-new2' })),
    });

    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
        effectiveFrom: '2026-09-03',
      },
      ACTOR,
    );

    expect(commission.supersedeAndCreateAgreement).toHaveBeenCalledWith(
      expect.objectContaining({ supersedeId: 'ag-old' }),
    );
    const updateCall = audit.record.mock.calls.find(
      (c) => (c[0] as { action: string }).action === 'UPDATE',
    );
    expect(updateCall?.[0]).toMatchObject({
      entityType: 'CommissionAgreement',
      entityId: 'ag-old',
    });
  });

  it('422s a rate outside 0..100', async () => {
    const { service } = makeService();
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          ratePercent: '150',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/0\.\.100/);
  });

  it('422s a vatRatePercent outside 0..100 (Process 36)', async () => {
    const { service } = makeService();
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          ratePercent: '12',
          vatRatePercent: '150',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/vatRatePercent .* 0\.\.100/);
  });

  it('carries vatRatePercent onto the created window (Process 36)', async () => {
    const { service, commission } = makeService({
      supersedeAndCreateAgreement: vi
        .fn()
        .mockResolvedValue(agreementRow({ vatRatePercent: d('16') })),
    });
    const v = await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
        vatRatePercent: '16',
      },
      ACTOR,
    );
    expect(v.vatRatePercent).toBe('16.00');
    const arg = commission.supersedeAndCreateAgreement.mock.calls[0]?.[0] as {
      create: { vatRatePercent: Prisma.Decimal };
    };
    expect(arg.create.vatRatePercent.toFixed(2)).toBe('16.00');
  });

  it('422s an effectiveFrom earlier than the window it would supersede', async () => {
    const { service } = makeService({
      findOpenAgreement: vi.fn().mockResolvedValue({
        id: 'ag-old',
        effectiveFrom: new Date('2026-06-01T00:00:00.000Z'),
        ratePercent: d('12'),
      }),
      // That day has a rate already, from a window before the open one.
      firstWindowOf: vi
        .fn()
        .mockResolvedValue(new Date('2025-06-01T00:00:00.000Z')),
    });
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          ratePercent: '15',
          effectiveFrom: '2026-01-01',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/earlier/i);
  });

  it('module 9 items 11 and 13: a rate for the days before the first window is a closed window, changes no other, and the policies that waited are counted', async () => {
    const first = new Date('2026-06-01T00:00:00.000Z');
    const { service, commission, settlements, accrual } = makeService({
      findOpenAgreement: vi.fn().mockResolvedValue({
        id: 'ag-old',
        effectiveFrom: first,
        ratePercent: d('12'),
      }),
      firstWindowOf: vi.fn().mockResolvedValue(first),
      supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
    });
    settlements.policiesAwaitingRate.mockResolvedValue(['pol-1', 'pol-2']);
    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
        effectiveFrom: '2026-01-01',
      },
      ACTOR,
    );
    expect(commission.supersedeAndCreateAgreement).toHaveBeenCalledWith({
      create: expect.objectContaining({
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: first,
      }) as unknown,
      supersedeId: null,
    });
    expect(accrual.bringQuietly.mock.calls).toEqual([
      ['pol-1', ACTOR.id],
      ['pol-2', ACTOR.id],
    ]);
  });

  it('refuses an effectiveFrom that is shaped like a date but is not one', async () => {
    // `2026-02-30` is the case a NaN check misses: it parses cleanly to 2 MARCH.
    // On this field that decides which agreement governs a policy — what the
    // broker is PAID — so a silent rollover sets the rate's start date to a day
    // nobody typed. The other three are refused too, and were already.
    const { service } = makeService();
    for (const bad of [
      '2026-02-30',
      '2026-04-31',
      '2026-13-01',
      '2032-04-00',
    ]) {
      await expect(
        service.create(
          {
            insurerId: 'ins-1',
            insuranceLine: 'Property All Risks',
            ratePercent: '15',
            effectiveFrom: bad,
          },
          ACTOR,
        ),
      ).rejects.toThrow(/not a valid calendar date/i);
    }
  });

  it('404s an unknown insurer', async () => {
    const { service } = makeService({
      insurerExists: vi.fn().mockResolvedValue(false),
    });
    await expect(
      service.create(
        {
          insurerId: 'nope',
          insuranceLine: 'Property All Risks',
          ratePercent: '15',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/not found/i);
  });

  it('maps a concurrent-open P2002 to a 409', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('unique', {
      code: 'P2002',
      clientVersion: 'x',
    });
    const { service } = makeService({
      supersedeAndCreateAgreement: vi.fn().mockRejectedValue(p2002),
    });
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          ratePercent: '15',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/concurrently/i);
  });

  it('🔴 an omitted effectiveFrom is the office’s own today, half an hour after its midnight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T21:30:00.000Z'));
    try {
      const { service, commission } = makeService({
        supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
      });
      await service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks',
          ratePercent: '15',
        },
        ACTOR,
      );
      expect(
        commission.supersedeAndCreateAgreement.mock.calls[0]?.[0],
      ).toMatchObject({
        create: { effectiveFrom: new Date('2027-01-01T00:00:00.000Z') },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('an omitted effectiveFrom opens at UTC midnight (so the no-date idempotency guard can engage)', async () => {
    const { service, commission } = makeService({
      supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
    });
    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
      },
      ACTOR,
    );
    const arg = commission.supersedeAndCreateAgreement.mock.calls[0]?.[0] as {
      create: { effectiveFrom: Date };
    };
    const ef = arg.create.effectiveFrom;
    expect(ef.getUTCHours()).toBe(0);
    expect(ef.getUTCMinutes()).toBe(0);
    expect(ef.getUTCSeconds()).toBe(0);
    expect(ef.getUTCMilliseconds()).toBe(0);
  });

  it('idempotently returns the existing open window on a same-rate same-date re-post', async () => {
    const open = {
      id: 'ag-open',
      effectiveFrom: new Date('2026-09-03T00:00:00.000Z'),
      ratePercent: d('15'),
      vatRatePercent: d('0'),
    };
    const { service, commission } = makeService({
      findOpenAgreement: vi.fn().mockResolvedValue(open),
      findAgreementsForPair: vi
        .fn()
        .mockResolvedValue([agreementRow({ id: 'ag-open' })]),
    });
    const v = await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'Property All Risks',
        ratePercent: '15',
        effectiveFrom: '2026-09-03',
      },
      ACTOR,
    );
    expect(v.id).toBe('ag-open');
    expect(commission.supersedeAndCreateAgreement).not.toHaveBeenCalled();
  });
});

describe('CommissionAgreementService.create — the managed line is resolved, not trusted', () => {
  it('REFUSES a line the catalogue does not have, rather than writing a rate nothing can match', async () => {
    // This is the table that decides what the broker is paid, matched to a Policy by line. A rate
    // recorded against a line no Policy can carry is a rate that will never be applied — so the
    // write is refused at the boundary instead of producing a row with a NULL identity. That
    // refusal is what stops the unmapped set growing (IMPROVEMENTS.md § 1.40).
    const { service, commission } = makeService();
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Moter Comprehensiv',
          ratePercent: '15',
          effectiveFrom: '2026-01-01',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/not a line in the managed catalogue/i);
    // And nothing was superseded: the refusal comes before any window is touched.
    expect(commission.supersedeAndCreateAgreement).not.toHaveBeenCalled();
  });

  it('accepts a catalogue CODE as well as a catalogue name, and stores the resolved id and name', async () => {
    const { service, commission } = makeService({
      supersedeAndCreateAgreement: vi
        .fn()
        .mockResolvedValue(agreementRow({ insuranceLine: 'CYBER' })),
    });
    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'CYBER',
        ratePercent: '12',
        effectiveFrom: '2026-01-01',
      },
      ACTOR,
    );
    const call = (
      commission.supersedeAndCreateAgreement as unknown as {
        mock: { calls: { 0: { create: Record<string, unknown> } }[] };
      }
    ).mock.calls[0][0];
    // The FK is the resolved catalogue id, and the name stored is the catalogue's own: stored as typed, a
    // code and a name were two lines, and a rate could not be changed from the screen (module 9).
    expect(call.create.insuranceLineId).toBe('line-cyber');
    expect(call.create.insuranceLine).toBe('Cyber');
  });

  it('matches a catalogue NAME case-insensitively but never by similarity', async () => {
    const { service, commission } = makeService({
      supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
    });
    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: '  property all RISKS  ',
        ratePercent: '10',
        effectiveFrom: '2026-01-01',
      },
      ACTOR,
    );
    const call = (
      commission.supersedeAndCreateAgreement as unknown as {
        mock: { calls: { 0: { create: Record<string, unknown> } }[] };
      }
    ).mock.calls[0][0];
    expect(call.create.insuranceLineId).toBe('line-property');

    // "Property All Risks (Fire)" is a VARIANT, not this line — and it must not resolve to it.
    // Silently folding a fire-only rate onto the all-risks line would reprice real business.
    await expect(
      service.create(
        {
          insurerId: 'ins-1',
          insuranceLine: 'Property All Risks (Fire)',
          ratePercent: '10',
          effectiveFrom: '2026-01-01',
        },
        ACTOR,
      ),
    ).rejects.toThrow(/not a line in the managed catalogue/i);
  });
});

describe('CommissionAgreementService.create — the line can be named in Arabic', () => {
  it('resolves the ARABIC catalogue name, because this platform is Arabic-primary', async () => {
    // Not an edge case: an administrator reading the Arabic rate screen types the Arabic line
    // name, and the screen's own Arabic placeholder was a line name. The first version of the
    // resolver matched `code` and `nameEn` only, so that ordinary path was a 422 — found by
    // reading the caller, not by a test, because the tests were all in English.
    const { service, commission } = makeService({
      supersedeAndCreateAgreement: vi.fn().mockResolvedValue(agreementRow()),
    });
    await service.create(
      {
        insurerId: 'ins-1',
        insuranceLine: 'تأمين جميع أخطار الممتلكات',
        ratePercent: '14',
        effectiveFrom: '2026-01-01',
      },
      ACTOR,
    );
    const call = (
      commission.supersedeAndCreateAgreement as unknown as {
        mock: { calls: { 0: { create: Record<string, unknown> } }[] };
      }
    ).mock.calls[0][0];
    expect(call.create.insuranceLineId).toBe('line-property');
  });
});
