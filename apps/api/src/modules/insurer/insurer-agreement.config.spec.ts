import { describe, expect, it } from 'vitest';
import type { InsurerAgreement } from '@ibms/db';
import type { InsurerAgreementWithCopy } from '../../repositories/insurer-agreement.repository';
import {
  agreementStatus,
  COMMISSION_SETTLEMENT_CYCLES,
  deriveAgreementView,
  deriveDpaView,
  EMPTY_TERMS,
  sameTerms,
  signedCopyContentType,
  termsOf,
} from './insurer-agreement.config';

/**
 * MODULE 5, OWNER DECISION 211 — the pure rules of the office's agreement with an insurer.
 *
 * What is proven over HTTP and against the database (the dated-row chain, the append-only
 * trigger, three insurers each reading back its own durations, both sides of the rate rule by
 * role name) is in `test/insurer-agreement.e2e-spec.ts`. What is here is what needs no database.
 */

function row(
  over: Partial<InsurerAgreementWithCopy> = {},
): InsurerAgreementWithCopy {
  return {
    id: 'agr-1',
    organizationId: 'org-1',
    insurerId: 'ins-1',
    agreementReference: 'AGR-2026-014',
    startsOn: new Date('2026-01-01T00:00:00.000Z'),
    endsOn: new Date('2026-12-31T00:00:00.000Z'),
    signedFileRef: null,
    signedCopyDocumentId: null,
    signedCopyDocument: null,
    suspended: false,
    suspensionNote: null,
    premiumCollectionBy: 'BROKER',
    remittanceDays: 30,
    remittanceBasis: 'FROM_MONTH_END',
    maxClientCreditDays: 45,
    quoteResponseDays: 5,
    // MODULE 10 item 8 — the company's own period for answering a CLAIM. NULL: this agreement
    // names none, which is the state every agreement written before module 10 is in.
    claimResponseDays: null,
    commissionPaymentDays: 60,
    commissionSettlementCycle: 'QUARTERLY',
    commissionEarning: null,
    changeNote: null,
    effectiveFrom: new Date('2026-01-05T09:00:00.000Z'),
    effectiveTo: null,
    createdByUserId: 'user-1',
    createdAt: new Date('2026-01-05T09:00:00.000Z'),
    ...over,
  };
}

describe('the settlement cycle is the list she gave — answer 4', () => {
  it('is exactly four members, in her order: monthly, every three months, every six, yearly', () => {
    expect([...COMMISSION_SETTLEMENT_CYCLES]).toEqual([
      'MONTHLY',
      'QUARTERLY',
      'SEMI_ANNUAL',
      'ANNUAL',
    ]);
  });
});

describe('the agreement status is DERIVED from its end date and never stored', () => {
  const end = new Date('2026-12-31T00:00:00.000Z');

  it('is in effect on the last day itself — a boundary with a fixture on each side', () => {
    expect(agreementStatus(end, new Date('2026-12-30T23:00:00.000Z'))).toBe(
      'IN_EFFECT',
    );
    expect(agreementStatus(end, new Date('2026-12-31T23:59:00.000Z'))).toBe(
      'IN_EFFECT',
    );
    expect(agreementStatus(end, new Date('2027-01-01T00:00:00.000Z'))).toBe(
      'ENDED',
    );
  });

  it('says NOTHING when no end date is recorded — absence is not «in effect»', () => {
    expect(agreementStatus(null, new Date('2030-01-01T00:00:00.000Z'))).toBe(
      null,
    );
  });
});

describe('⛔ the agreement view carries no commission rate — answer 7', () => {
  it('has exactly these keys, so a rate cannot be appended without failing here', () => {
    expect(
      Object.keys(deriveAgreementView(row(), new Date('2026-06-01'))).sort(),
    ).toEqual(
      [
        'agreementReference',
        'changeNote',
        // MODULE 10 item 8 — the company's own period for answering a CLAIM. A count of days,
        // not a rate: the next test still holds for it.
        'claimResponseDays',
        'commissionPaymentDays',
        'commissionSettlementCycle',
        'commissionEarning',
        'effectiveFrom',
        'effectiveTo',
        'endsOn',
        'id',
        'maxClientCreditDays',
        'premiumCollectionBy',
        'quoteResponseDays',
        'remittanceBasis',
        'remittanceDays',
        'signedCopy',
        'signedFileRef',
        'startsOn',
        'status',
        'suspended',
        'suspensionAct',
        'suspensionNote',
      ].sort(),
    );
  });

  it('and no key of it reads like a rate, a percentage or an amount', () => {
    for (const key of Object.keys(deriveAgreementView(row(), new Date()))) {
      expect(key).not.toMatch(/rate|percent|amount|bonus|override/i);
    }
  });

  it('does not serve who recorded the row — an internal id is not a name', () => {
    expect(deriveAgreementView(row(), new Date())).not.toHaveProperty(
      'createdByUserId',
    );
    expect(deriveAgreementView(row(), new Date())).not.toHaveProperty(
      'organizationId',
    );
  });

  it('serves contract dates as calendar days, not instants', () => {
    const view = deriveAgreementView(row(), new Date('2026-06-01'));
    expect(view.startsOn).toBe('2026-01-01');
    expect(view.endsOn).toBe('2026-12-31');
  });
});

describe('a change is a change of TERMS — the no-op rule behind «adds a dated row»', () => {
  it('equal terms are equal whatever the row around them says', () => {
    expect(
      sameTerms(termsOf(row()), termsOf(row({ id: 'other', changeNote: 'x' }))),
    ).toBe(true);
  });

  it('every single term, changed alone, is a change — none is ignored', () => {
    const base = termsOf(row());
    const variants: Partial<InsurerAgreement>[] = [
      { agreementReference: 'AGR-2027-001' },
      { startsOn: new Date('2026-02-01T00:00:00.000Z') },
      { endsOn: new Date('2027-12-31T00:00:00.000Z') },
      { signedFileRef: 'doc-9' },
      { premiumCollectionBy: 'INSURER' },
      { remittanceDays: 31 },
      { remittanceBasis: 'FROM_COLLECTION_DATE' },
      { maxClientCreditDays: 46 },
      { quoteResponseDays: 6 },
      // MODULE 10 item 8 — from «none named» (the fixture) to a figure.
      { claimResponseDays: 7 },
      { commissionPaymentDays: 61 },
      { commissionSettlementCycle: 'ANNUAL' },
      { commissionEarning: 'WHOLE_ON_FIRST_INSTALMENT' },
    ];
    // One variant per term: the list and the terms object cannot drift apart unnoticed.
    expect(variants.length).toBe(Object.keys(EMPTY_TERMS).length);
    for (const change of variants) {
      expect(
        sameTerms(base, termsOf(row(change))),
        `changing ${Object.keys(change)[0]} alone was not seen as a change`,
      ).toBe(false);
    }
  });

  it('clearing a term to «not recorded» is a change too', () => {
    expect(
      sameTerms(termsOf(row()), termsOf(row({ remittanceDays: null }))),
    ).toBe(false);
  });

  it('zero days is a figure, and is NOT «not recorded»', () => {
    expect(
      sameTerms(
        termsOf(row({ maxClientCreditDays: 0 })),
        termsOf(row({ maxClientCreditDays: null })),
      ),
    ).toBe(false);
  });

  it('an empty submission against no agreement is NOT a change — nothing is written', () => {
    expect(sameTerms(EMPTY_TERMS, EMPTY_TERMS)).toBe(true);
  });
});

describe("the insurer's data-processing agreement — stated, and it never blocks", () => {
  it('NO_VENDOR when the company is not registered as a vendor at all', () => {
    expect(deriveDpaView(null, null)).toEqual({
      state: 'NO_VENDOR',
      vendorId: null,
      signedAt: null,
      expiresAt: null,
      dpoApproved: false,
    });
  });

  it('NOT_IN_FORCE when it is a vendor and no agreement is active', () => {
    expect(deriveDpaView({ id: 'v-1' }, null).state).toBe('NOT_IN_FORCE');
    expect(deriveDpaView({ id: 'v-1' }, null).vendorId).toBe('v-1');
  });

  it('IN_FORCE with its dates when one is active', () => {
    expect(
      deriveDpaView(
        { id: 'v-1' },
        {
          signedAt: new Date('2026-03-01T00:00:00.000Z'),
          expiresAt: new Date('2027-03-01T00:00:00.000Z'),
          dpoApprovedByUserId: 'dpo-1',
        },
      ),
    ).toEqual({
      state: 'IN_FORCE',
      vendorId: 'v-1',
      signedAt: '2026-03-01T00:00:00.000Z',
      expiresAt: '2027-03-01T00:00:00.000Z',
      dpoApproved: true,
    });
  });

  it('⛔ no state of it is a refusal: the function returns a view in every case and throws in none', () => {
    for (const args of [
      [null, null],
      [{ id: 'v' }, null],
      [
        { id: 'v' },
        { signedAt: null, expiresAt: null, dpoApprovedByUserId: null },
      ],
    ] as const) {
      expect(() => deriveDpaView(args[0], args[1])).not.toThrow();
    }
  });
});

describe('«موقوفة» — owner decision 217', () => {
  it('names what each row DID about suspension, against the row it superseded', () => {
    const today = new Date('2026-06-01T00:00:00.000Z');
    const plain = row();
    const suspended = row({
      suspended: true,
      suspensionNote: 'نزاع على العمولة',
    });
    const lifted = row({ suspended: false, suspensionNote: 'سُوّي النزاع' });

    // suspended against a plain row: this row is the suspension
    expect(deriveAgreementView(suspended, today, plain)).toMatchObject({
      suspended: true,
      suspensionAct: 'SUSPENDED',
      suspensionNote: 'نزاع على العمولة',
    });
    // an ordinary change made WHILE suspended stays suspended and is not a second suspension
    expect(deriveAgreementView(suspended, today, suspended)).toMatchObject({
      suspended: true,
      suspensionAct: null,
    });
    // not suspended against a suspended row: this row is the lifting
    expect(deriveAgreementView(lifted, today, suspended)).toMatchObject({
      suspended: false,
      suspensionAct: 'LIFTED',
      suspensionNote: 'سُوّي النزاع',
    });
    // the first row of a chain has nothing before it
    expect(deriveAgreementView(plain, today, null).suspensionAct).toBeNull();
  });

  it('is NOT a status: a suspended agreement that has ended is both', () => {
    const view = deriveAgreementView(
      row({
        suspended: true,
        suspensionNote: 'x',
        endsOn: new Date('2026-01-31T00:00:00.000Z'),
      }),
      new Date('2026-06-01T00:00:00.000Z'),
    );
    expect(view.status).toBe('ENDED');
    expect(view.suspended).toBe(true);
  });
});

describe('the signed copy is recognised by its first bytes — owner decision 215 item 6', () => {
  it.each([
    ['a PDF', Buffer.from('%PDF-1.7\n…', 'latin1'), 'application/pdf'],
    [
      'a PNG',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]),
      'image/png',
    ],
    ['a JPEG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]), 'image/jpeg'],
  ])('%s', (_name, bytes, type) => {
    expect(signedCopyContentType(bytes)).toBe(type);
  });

  it.each([
    ['a Word file (a zip)', Buffer.from([0x50, 0x4b, 0x03, 0x04])],
    ['a script', Buffer.from('<script>alert(1)</script>')],
    [
      'an SVG image, which can carry script',
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    ],
    ['a GIF', Buffer.from('GIF89a')],
    ['nothing', Buffer.alloc(0)],
  ])('refuses %s', (_name, bytes) => {
    expect(signedCopyContentType(bytes)).toBeNull();
  });
});
