import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  deriveRenewalCaseView,
  isOpenRenewalStatus,
  renewalDueAt,
  workingDaysUntil,
  type RenewalViewContext,
} from './renewal.config';
import type { RenewalCaseWithContext } from '../../repositories/renewal-case.repository';

const d = (v: string) => new Prisma.Decimal(v);

function caseFixture(
  over: Record<string, unknown> = {},
): RenewalCaseWithContext {
  return {
    id: 'rc-1',
    policyId: 'pol-1',
    status: 'RENEWAL_DUE',
    leadTimeDays: 90,
    triggeredAt: new Date('2026-09-01T00:00:00.000Z'),
    riskChangedSinceLastRenewal: false,
    insurerTermsWorsened: false,
    retentionEscalatedAt: null,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    statements: [],
    policy: {
      id: 'pol-1',
      customerId: 'cust-1',
      policyNumber: 'POL-0001',
      insuranceLine: 'Property All Risks',
      insurerId: 'ins-1',
      status: 'ACTIVE',
      inceptionDate: new Date('2026-01-01T00:00:00.000Z'),
      expiryDate: new Date('2026-12-31T00:00:00.000Z'),
      issuedPremium: d('1000.000'),
      requestedPremium: d('1000.000'),
      customer: {
        legalName: 'Acme Ltd',
        customerNumber: 41,
        ownerUserId: 'user-owner',
        blockedOn: null,
        identityErasedAt: null,
      },
      insuranceLine_managed: {
        nameEn: 'Property All Risks',
        nameAr: 'جميع أخطار الممتلكات',
        code: 'PROPERTY_ALL_RISKS',
      },
      officeInsuranceLine: null,
      insurer: {
        id: 'ins-1',
        financialStrengthRating: null,
        insuranceCompany: null,
        insurerMaster: null,
        legalName: 'Sample Insurance',
        legalNameAr: 'شركة التأمين التجريبية',
        isActive: true,
      },
      contractContent: null,
      schedules: [],
      endNotices: [],
      ...((over.policy as object | undefined) ?? {}),
    },
    lossRatio: null,
    insurerNotices: [],
    opportunity: null,
    renewedPolicy: null,
    responsibleUserId: 'user-owner',
    outcome: null,
    outcomeReason: null,
    outcomeNote: null,
    outcomeAt: null,
    outcomeByUserId: null,
    renewedPolicyId: null,
    notRemarketedReason: null,
    renewalRequestedOn: null,
    requestReachedInsurerOn: null,
    insurerAnswer: null,
    insurerAnsweredOn: null,
    agreedOtherwise: false,
    ...Object.fromEntries(
      Object.entries(over).filter(([key]) => key !== 'policy'),
    ),
  } as unknown as RenewalCaseWithContext;
}

const TODAY = new Date('2026-11-01T00:00:00.000Z');
const figure = (value: number, article: string) => ({
  value,
  article,
  instrument: 'CBJ_INSTRUCTIONS_9_2026',
  effectiveFrom: null,
});
/** The register as it stands, and a Friday+Saturday week with no holiday. */
function context(over: Partial<RenewalViewContext> = {}): RenewalViewContext {
  return {
    today: TODAY,
    calendar: { weekendDays: [5, 6], holidays: new Set<string>() },
    figures: {
      customerNoticeMonths: figure(1, 'المادة ١٥/ن'),
      insurerNoticeDays: figure(45, 'المادة ١٩/أ/٦'),
      requestMinDays: figure(30, 'المادة ٢٩/ج'),
      deemedAcceptanceDays: figure(15, 'المادة ٢٩/ج'),
    },
    names: new Map([['user-owner', 'سلمى العبدالله']]),
    ...over,
  };
}

describe('renewalDueAt (Part 3.9 lead time)', () => {
  it('counts the lead time BACK from expiry, not forward from now', () => {
    const due = renewalDueAt(new Date('2026-12-31T00:00:00.000Z'), 90);
    // 2026-12-31 minus 90 days = 2026-10-02.
    expect(due?.toISOString()).toBe('2026-10-02T00:00:00.000Z');
  });

  it('honours a non-default lead time', () => {
    const due = renewalDueAt(new Date('2026-12-31T00:00:00.000Z'), 30);
    expect(due?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('is null for a policy with no expiry date — nothing to renew against', () => {
    expect(renewalDueAt(null, 90)).toBeNull();
  });
});

describe('isOpenRenewalStatus', () => {
  it('treats every pre-conclusion status as open', () => {
    for (const s of [
      'RENEWAL_DUE',
      'IN_PROGRESS',
      'QUOTES_OBTAINED',
      'RECOMMENDED',
      'CLIENT_DECISION',
    ] as const) {
      expect(isOpenRenewalStatus(s)).toBe(true);
    }
  });

  it('treats the three terminal statuses as closed', () => {
    for (const s of ['RENEWED', 'LAPSED', 'CANCELLED'] as const) {
      expect(isOpenRenewalStatus(s)).toBe(false);
    }
  });
});

describe('deriveRenewalCaseView', () => {
  it('projects the policy context and flags the case as open', () => {
    const v = deriveRenewalCaseView(caseFixture(), context());
    expect(v.customerLegalName).toBe('Acme Ltd');
    expect(v.policyNumber).toBe('POL-0001');
    expect(v.open).toBe(true);
    expect(v.requiresRemarketing).toBe(false);
    expect(v.lossRatio).toBeNull();
  });

  it('derives requiresRemarketing from either trigger flag', () => {
    expect(
      deriveRenewalCaseView(
        caseFixture({ riskChangedSinceLastRenewal: true }),
        context(),
      ).requiresRemarketing,
    ).toBe(true);
    expect(
      deriveRenewalCaseView(
        caseFixture({ insurerTermsWorsened: true }),
        context(),
      ).requiresRemarketing,
    ).toBe(true);
  });

  it('renders the loss ratio at the precision its Decimal(7,4) column carries', () => {
    const v = deriveRenewalCaseView(
      caseFixture({
        lossRatio: {
          id: 'lr-1',
          renewalCaseId: 'rc-1',
          periodClaims: d('250.000'),
          periodPremium: d('1000.000'),
          ratio: new Prisma.Decimal('0.25'),
        },
      }),
      context(),
    );
    expect(v.lossRatio).toEqual({
      periodClaims: '250.000',
      periodPremium: '1000.000',
      ratio: '0.2500',
    });
  });

  it('marks a RENEWED case closed', () => {
    expect(
      deriveRenewalCaseView(caseFixture({ status: 'RENEWED' }), context()).open,
    ).toBe(false);
  });
});

describe('deriveRenewalCaseView — module 18', () => {
  it('shows the customer by his number beside his name, and the responsible employee by name', () => {
    const v = deriveRenewalCaseView(caseFixture(), context());
    expect(v.customerNumber).toBe(41);
    expect(v.responsibleName).toBe('سلمى العبدالله');
    expect(v.insurerNameAr).toBe('شركة التأمين التجريبية');
  });

  it("item 3: the law's two dates are counted BACK from the end, and the office's window moves neither", () => {
    const narrow = deriveRenewalCaseView(
      caseFixture({ leadTimeDays: 30 }),
      context(),
    );
    const wide = deriveRenewalCaseView(
      caseFixture({ leadTimeDays: 180 }),
      context(),
    );
    // End 31 December: one month before is 30 November; forty-five days before is 16 November.
    expect(narrow.lawDates.customerNotice.lastDay).toBe('2026-11-30');
    expect(narrow.lawDates.insurerNotice.lastDay).toBe('2026-11-16');
    expect(wide.lawDates).toEqual(narrow.lawDates);
  });

  it('item 3: with no row in the register the date is not entered — no figure of the code stands in', () => {
    const v = deriveRenewalCaseView(
      caseFixture(),
      context({
        figures: {
          customerNoticeMonths: null,
          insurerNoticeDays: null,
          requestMinDays: null,
          deemedAcceptanceDays: null,
        },
      }),
    );
    expect(v.lawDates.customerNotice.lastDay).toBeNull();
    expect(v.insurerNotice.state).toBe('NO_FIGURE');
    expect(v.request.state).toBe('NO_FIGURE');
  });

  it("item 10: the days left are counted on the office's own working calendar", () => {
    // 1 November 2026 is a Sunday. Up to Thursday 5 November: Mon, Tue, Wed, Thu = 4 working days.
    const end = new Date('2026-11-05T00:00:00.000Z');
    expect(
      workingDaysUntil(TODAY, end, {
        weekendDays: [5, 6],
        holidays: new Set(),
      }),
    ).toBe(4);
    // The same span for an office that also rests on Sunday and closes on the 3rd.
    expect(
      workingDaysUntil(TODAY, end, {
        weekendDays: [5, 6, 0],
        holidays: new Set(['2026-11-03']),
      }),
    ).toBe(3);
  });

  it('item 10: the next step of a new case is to tell the customer his end date', () => {
    expect(deriveRenewalCaseView(caseFixture(), context()).nextStep).toBe(
      'TELL_END_DATE',
    );
  });

  it('item 10: a case whose new policy is issued asks for its outcome', () => {
    const v = deriveRenewalCaseView(
      caseFixture({
        opportunity: {
          id: 'opp-1',
          status: 'PLACEMENT',
          policy: {
            id: 'pol-2',
            policyNumber: 'POL-0002',
            insurerId: 'ins-1',
            status: 'ACTIVE',
            discardedAt: null,
          },
          rfqs: [{ id: 'rfq-1', _count: { insurerSubmissions: 3 } }],
        },
      }),
      context(),
    );
    expect(v.nextStep).toBe('RECORD_OUTCOME');
    expect(v.newPolicy).toEqual({ id: 'pol-2', policyNumber: 'POL-0002' });
    expect(v.insurersAsked).toBe(3);
  });
});
