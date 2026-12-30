import type {
  HeldPolicyWorkRow,
  RenewalCase,
  RenewalRate,
  RenewalRateCounts,
  RenewalRateGroup,
  RenewalSettings,
  RenewalWorkPage,
} from '../../lib/renewal/renewal-api';

/*
 * MODULE 18 — what the renewal screens are fed in the fixture suite.
 *
 * ⚠️ ONE TYPED BUILDER PER WIRE SHAPE, so a field the api adds to `RenewalCase` is a build
 * failure HERE and in no spec: two hand-typed rows in `part-g-core-screens.spec.ts` stopped the
 * whole web build the day module 18 gave the row its new half.
 */

export const RENEWAL_WORK_URL = 'http://localhost:4000/renewal-cases/work';
export const RENEWAL_RATE_URL = 'http://localhost:4000/renewal-cases/rate';
export const RENEWAL_SETTINGS_URL = 'http://localhost:4000/renewal-settings';

const NO_LAW_DATE = {
  lastDay: null,
  figure: null,
  article: null,
  instrument: null,
};

/** An OPEN renewal, forty days from its end, whose next step is the insurer's notice. */
export function renewalCase(over: Partial<RenewalCase> = {}): RenewalCase {
  return {
    id: 'ren-1',
    policyId: 'pol-1',
    customerId: 'cust-1',
    customerLegalName: 'شركة الأفق للتجارة',
    policyNumber: 'POL-2026-0451',
    insuranceLine: 'Property All Risks',
    insuranceLineAr: 'جميع أخطار الممتلكات',
    insurerId: 'ins-1',
    policyStatus: 'ACTIVE',
    inceptionDate: '2026-02-08',
    expiryDate: '2027-02-08',
    status: 'IN_PROGRESS',
    leadTimeDays: 90,
    triggeredAt: '2026-11-10T00:00:00.000Z',
    riskChangedSinceLastRenewal: false,
    insurerTermsWorsened: false,
    retentionEscalatedAt: null,
    open: true,
    requiresRemarketing: false,
    lossRatio: null,
    customerNumber: 50,
    insurerName: 'Jordan First Insurance',
    insurerNameAr: 'شركة الأردن الأولى للتأمين',
    responsibleUserId: 'user-2',
    responsibleName: 'رنا الخطيب',
    opportunityId: 'opp-1',
    opportunityStatus: 'OPEN',
    daysToEnd: 40,
    workingDaysToEnd: 28,
    lawDates: { customerNotice: NO_LAW_DATE, insurerNotice: NO_LAW_DATE },
    endDateTold: null,
    insurerNotice: {
      state: 'NOT_YET_DUE',
      receivedOn: null,
      daysLate: null,
      wishesToRenew: null,
    },
    customerIntent: {
      state: 'NOTHING_TO_TELL',
      toldOn: null,
      channel: null,
      daysLeft: null,
      insurerNoticeCameAfterLastDay: false,
    },
    request: {
      state: 'NO_REQUEST',
      article: null,
      instrument: null,
      lastDayToRequest: null,
      lastDayToRefuse: null,
      requestedOn: null,
      reachedInsurerOn: null,
      answer: null,
      answeredOn: null,
      agreedOtherwise: false,
      lateRefusalOn: null,
      lawAppliesFrom: null,
    },
    remarketingReasons: [],
    quotationsRequested: false,
    insurersAsked: 0,
    newPolicy: null,
    nextStep: 'RECORD_INSURER_NOTICE',
    outcome: null,
    outcomeReason: null,
    outcomeAt: null,
    outcomeByName: null,
    renewedPolicy: null,
    ...over,
  };
}

/** A renewal that ENDED as renewed with the same insurer. */
export function endedRenewalCase(over: Partial<RenewalCase> = {}): RenewalCase {
  return renewalCase({
    id: 'ren-ended-1',
    status: 'RENEWED',
    open: false,
    daysToEnd: -12,
    workingDaysToEnd: -8,
    expiryDate: '2026-12-17',
    nextStep: 'NONE',
    outcome: 'RENEWED_SAME_INSURER',
    outcomeAt: '2026-12-10T09:00:00.000Z',
    outcomeByName: 'رنا الخطيب',
    renewedPolicy: {
      id: 'pol-new-1',
      policyNumber: 'POL-2027-0007',
      insurerName: 'Jordan First Insurance',
      insurerNameAr: 'شركة الأردن الأولى للتأمين',
    },
    ...over,
  });
}

export function heldPolicy(
  over: Partial<HeldPolicyWorkRow> = {},
): HeldPolicyWorkRow {
  return {
    id: 'held-1',
    customerId: 'cust-9',
    customerLegalName: 'مؤسسة السنديان للمقاولات',
    customerNumber: 77,
    policyNumber: 'EXT-88-2026',
    insurerName: 'Petra Insurance',
    insurerNameAr: 'شركة البتراء للتأمين',
    insuranceLine: 'Motor Fleet',
    insuranceLineAr: 'أسطول المركبات',
    endsOn: '2027-03-01',
    daysToEnd: 61,
    workingDaysToEnd: 43,
    renewalOpportunityId: null,
    ...over,
  };
}

export function renewalWorkPage(
  items: RenewalCase[],
  over: Partial<RenewalWorkPage> = {},
): RenewalWorkPage {
  return {
    items,
    total: items.length,
    page: 0,
    pageSize: 25,
    counts: { open: items.length, ended: 0 },
    policiesWithoutEndDate: 0,
    heldElsewhere: [],
    ...over,
  };
}

export function rateCounts(
  over: Partial<RenewalRateCounts> = {},
): RenewalRateCounts {
  return {
    renewedSameInsurer: 0,
    renewedOtherInsurer: 0,
    lost: 0,
    notWanted: 0,
    endedWithNoOutcome: 0,
    ...over,
  };
}

export function rateGroup(
  key: string,
  name: string,
  nameAr: string | null,
  counts: Partial<RenewalRateCounts>,
  ratePercent: number | null,
  notListed = 0,
): RenewalRateGroup {
  return {
    key,
    name,
    nameAr,
    counts: rateCounts(counts),
    ratePercent,
    notListed,
  };
}

export function renewalRate(over: Partial<RenewalRate> = {}): RenewalRate {
  return {
    by: 'line',
    year: 2026,
    whole: { counts: rateCounts(), ratePercent: null, notListed: 0 },
    groups: [],
    ...over,
  };
}

export function renewalSettings(
  over: Partial<RenewalSettings> = {},
): RenewalSettings {
  return {
    officeWideDays: 90,
    lines: [],
    otherLines: [
      { insuranceLineId: 'line-motor', nameAr: 'المركبات', name: 'Motor' },
      { insuranceLineId: 'line-medical', nameAr: 'الطبي', name: 'Medical' },
    ],
    ...over,
  };
}
