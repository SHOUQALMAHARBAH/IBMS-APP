/**
 * THE DASHBOARD PAYLOADS message 75 row 3's captures are taken against.
 *
 * ## 🔴 WHY THESE ARE FULL AND NOT MINIMAL
 *
 * The first attempt routed every dashboard read with `[]` and every screen rendered «This page
 * couldn't load» — a dashboard summary is an OBJECT, and `summary.leads.newLeadsCount` over an
 * array throws before a chart can draw. ⚠️ A thin fixture is a DIFFERENT payload, not a smaller
 * one (message 74 row 7i), and nowhere is that truer than here: these screens exist to read a
 * shape.
 *
 * ## ⚠️ AND THE NUMBERS VARY ON PURPOSE
 *
 * Owner decision 204 ruling 3's own instruction for this row is to READ the picture — «a chart
 * with one bar or a flat line on the seeded data is a seeding gap». A fixture of equal values
 * would draw a flat line on every screen and prove nothing about whether the chart can SHOW a
 * difference. ⛔ So every series moves, and a capture that still looks flat is a real finding.
 */

const PERIOD = {
  periodLabel: '2026-Q4',
  periodStart: '2026-10-01T00:00:00.000Z',
  periodEnd: '2027-01-01T00:00:00.000Z',
  generatedAt: '2026-12-17T09:00:00.000Z',
};

export const SALES_DASHBOARD = {
  ...PERIOD,
  metricScope: {
    leads: 'period',
    premiumWritten: 'period',
    commissionIncomeJod: 'period',
    crossSell: 'period',
    upSell: 'period',
  },
  leads: {
    newLeadsCount: 148,
    convertedToProspectCount: 61,
    conversionRatePercent: 41,
  },
  premiumWritten: {
    newJod: '184500.000',
    renewalJod: '326750.000',
    totalJod: '511250.000',
  },
  commissionIncomeJod: '61350.000',
  crossSell: { totalCount: 37, convertedCount: 12, conversionRatePercent: 32 },
  upSell: { totalCount: 21, convertedCount: 9, conversionRatePercent: 43 },
};

export const POLICY_DASHBOARD = {
  ...PERIOD,
  metricScope: {
    activePoliciesCount: 'asOf',
    expiringPoliciesCount: 'asOf',
    newPoliciesIssuedCount: 'period',
    cancelledPolicies: 'period',
  },
  renewalWindowDays: 60,
  activePoliciesCount: 412,
  expiringPoliciesCount: 57,
  newPoliciesIssuedCount: 38,
  cancelledPolicies: [
    {
      policyId: 'p1',
      policyNumber: 'POL-1001',
      customerName: 'شركة البتراء التجارية',
      insuranceLine: 'تأمين المركبات الشامل',
      reason: 'طلب العميل',
      cancelledAt: '2026-11-04T00:00:00.000Z',
    },
    {
      policyId: 'p2',
      policyNumber: 'POL-1002',
      customerName: 'مؤسسة النهضة',
      insuranceLine: 'تأمين المركبات الشامل',
      reason: 'طلب العميل',
      cancelledAt: '2026-11-11T00:00:00.000Z',
    },
    {
      policyId: 'p3',
      policyNumber: 'POL-1003',
      customerName: 'شركة الأمل',
      insuranceLine: 'التأمين الصحي',
      reason: 'عدم السداد',
      cancelledAt: '2026-11-18T00:00:00.000Z',
    },
    {
      policyId: 'p4',
      policyNumber: 'POL-1004',
      customerName: 'شركة اليرموك',
      insuranceLine: 'تأمين الحريق',
      reason: 'عدم السداد',
      cancelledAt: '2026-12-02T00:00:00.000Z',
    },
    {
      policyId: 'p5',
      policyNumber: 'POL-1005',
      customerName: 'مكتب الرواد',
      insuranceLine: 'التأمين الصحي',
      reason: 'انتقال إلى وسيط آخر',
      cancelledAt: '2026-12-09T00:00:00.000Z',
    },
  ],
};

const lossRatioRow = (
  key: string,
  label: string,
  labelAr: string | null,
  ratio: string,
  claims: string,
  premium: string,
) => ({
  key,
  label,
  labelAr,
  periodClaims: claims,
  periodPremium: premium,
  ratio,
  ratioCapped: false,
  claimCount: 7,
  policyCount: 41,
});

export const CLAIMS_DASHBOARD = {
  generatedAt: PERIOD.generatedAt,
  asOf: '2026-12-17T00:00:00.000Z',
  openClaimsCount: 34,
  closedClaimsCount: 96,
  outstandingClaimsValueJod: '218400.000',
  ageing: {
    d0_30: { count: 14, valueJod: '46200.000' },
    d31_60: { count: 11, valueJod: '72800.000' },
    d61_90: { count: 6, valueJod: '58100.000' },
    d90_plus: { count: 3, valueJod: '41300.000' },
  },
  lossRatioByClient: [
    lossRatioRow('c1', 'Petra Trading', 'شركة البتراء التجارية', '0.4200', '42000.000', '100000.000'),
    lossRatioRow('c2', 'Al Amal', 'شركة الأمل', '0.7100', '71000.000', '100000.000'),
  ],
  lossRatioByLine: [
    lossRatioRow('l1', 'Motor Comprehensive', 'تأمين المركبات الشامل', '0.6800', '136000.000', '200000.000'),
    lossRatioRow('l2', 'Medical', 'التأمين الصحي', '0.9100', '91000.000', '100000.000'),
    lossRatioRow('l3', 'Fire', 'تأمين الحريق', '0.2400', '12000.000', '50000.000'),
    lossRatioRow('l4', 'Marine', 'التأمين البحري', '0.3900', '15600.000', '40000.000'),
  ],
  lossRatioByInsurer: [
    lossRatioRow('i1', 'Al-Yarmouk', 'شركة اليرموك للتأمين', '0.5500', '55000.000', '100000.000'),
  ],
};

export const FINANCIAL_DASHBOARD = {
  asOf: '2026-12-17T00:00:00.000Z',
  currency: 'JOD',
  receivables: {
    asOf: '2026-12-17T00:00:00.000Z',
    currency: 'JOD',
    rows: [],
    totals: {
      current: '84200.000',
      d1_30: '41600.000',
      d31_60: '23900.000',
      d61_90: '11400.000',
      d90_plus: '6800.000',
      outstandingTotal: '167900.000',
      invoiceCount: 73,
      customerCount: 29,
    },
  },
  payables: {
    asOf: '2026-12-17T00:00:00.000Z',
    currency: 'JOD',
    rows: [],
    totals: {
      outstandingAmount: '98300.000',
      outstandingCount: 18,
      remittedAmount: '214600.000',
      remittedCount: 44,
    },
  },
  /* ⚠️ THE WHOLE `CommissionRollup`, not three of its fields: the screen reads `vat`, `gross`,
     `netEarned`, `reversed` and `entryCount` too, and a fixture missing one renders «This page
     couldn't load» — which is how the first attempt failed. */
  commission: {
    earned: '61350.000',
    vat: '9802.500',
    gross: '71152.500',
    netEarned: '61350.000',
    paid: '41550.000',
    reversed: '0.000',
    outstanding: '19800.000',
    entryCount: 128,
    partnerShare: '0.000',
    officeNet: '61350.000',
    byInsurer: [],
  },
  profitability: {
    byLine: [
      {
        key: 'l1',
        label: 'Motor Comprehensive',
        labelAr: 'تأمين المركبات الشامل',
        premiumWritten: '248000.000',
        claimsPaid: '136000.000',
        commissionEarned: '29760.000',
        netPosition: '11360.000',
        policyCount: 186,
        claimCount: 21,
      },
    ],
    bySegment: [],
    totals: {
      labelAr: null,
      premiumWritten: '511250.000',
      claimsPaid: '218400.000',
      commissionEarned: '61350.000',
      netPosition: '17600.000',
      policyCount: 389,
      claimCount: 34,
    },
  },
};

export const COMPLIANCE_DASHBOARD = {
  generatedAt: PERIOD.generatedAt,
  kyc: { byStatus: { PENDING: 12, IN_REVIEW: 7, APPROVED: 64, REJECTED: 3 } },
  complaints: {
    byStatus: { OPEN: 9, IN_PROGRESS: 5, RESOLVED: 31, CLOSED: 18 },
    byCategory: { SERVICE: 14, CLAIM: 22, PREMIUM: 8, OTHER: 4 },
  },
  complianceExceptions: {
    openAmlAlertsCount: 6,
    amlByPatternType: { STRUCTURING: 4, RAPID_MOVEMENT: 7, HIGH_RISK_COUNTRY: 2 },
    lastSelfApprovalScan: { asOf: '2026-12-16T00:00:00.000Z', violationCount: 0 },
  },
  regulatoryFilings: {
    totalCount: 12,
    submittedCount: 9,
    overdueCount: 1,
    pendingCount: 2,
  },
  dsr: { openCount: 4, byStatus: { RECEIVED: 2, IN_PROGRESS: 1, FULFILLED: 9 } },
  breachRegister: { openCount: 2, byStatus: { OPEN: 2, CONTAINED: 3, CLOSED: 6 } },
  /* ⚠️ `pendingReviewCount` IS REQUIRED and the first fixture omitted it, so a KPI tile
     rendered the literal string «undefined» — found by READING the capture, which is the
     step this row exists for. ⛔ Not a product defect: the field is non-optional on the
     wire, so only a fixture can be missing it. */
  dpiaBacklog: {
    pendingReviewCount: 3,
    byOutcome: { PROCEED: 5, PROCEED_WITH_CONTROLS: 3, REJECT: 1 },
  },
};

export const EXECUTIVE_DASHBOARD = {
  ...PERIOD,
  metricScope: {
    newLeadsCount: 'period',
    leadConversionRatePercent: 'period',
    commissionIncomeJod: 'period',
    activePoliciesCount: 'asOf',
    expiringPoliciesCount: 'asOf',
    openClaimsCount: 'asOf',
    outstandingClaimsValueJod: 'asOf',
    receivablesOutstandingJod: 'asOf',
    payablesOutstandingJod: 'asOf',
    openDsrCount: 'asOf',
    openComplianceExceptionsCount: 'asOf',
  },
  asOf: '2026-12-17T00:00:00.000Z',
  /* ⚠️ THE HEADLINES ARE NESTED, which the first fixture got wrong by spreading them flat —
     the screen reads `summary.headlines.newLeadsCount`, and a flat object threw. */
  headlines: {
    newLeadsCount: 148,
    leadConversionRatePercent: 41,
    commissionIncomeJod: '61350.000',
    activePoliciesCount: 412,
    expiringPoliciesCount: 57,
    openClaimsCount: 34,
    outstandingClaimsValueJod: '218400.000',
    receivablesOutstandingJod: '167900.000',
    payablesOutstandingJod: '98300.000',
    openDsrCount: 4,
    openComplianceExceptionsCount: 6,
  },
  sales: { premiumWritten: { newJod: '184500.000', renewalJod: '326750.000' } },
  policy: {
    cancelledPolicies: [
      { policyId: 'p1', reason: 'طلب العميل' },
      { policyId: 'p3', reason: 'عدم السداد' },
    ],
  },
  claims: {
    lossRatioByLine: [
      { label: 'تأمين المركبات الشامل', ratio: '0.6800' },
      { label: 'التأمين الصحي', ratio: '0.9100' },
    ],
  },
  financial: { receivables: { totals: { invoiceCount: 73 } } },
  compliance: { kyc: { byStatus: { PENDING: 12, APPROVED: 64 } } },
};

const breakdown = (key: string, count: number, premium: string) => ({
  key,
  policyCount: count,
  totalIssuedPremiumJod: premium,
});

export const PORTFOLIO_ANALYSIS = {
  generatedAt: PERIOD.generatedAt,
  byLine: [
    breakdown('تأمين المركبات الشامل', 186, '248000.000'),
    breakdown('التأمين الصحي', 94, '131500.000'),
    breakdown('تأمين الحريق', 71, '86200.000'),
    breakdown('التأمين البحري', 38, '45550.000'),
  ],
  byInsurer: [
    breakdown('شركة اليرموك للتأمين', 142, '196400.000'),
    breakdown('الشركة الأردنية للتأمين', 118, '154300.000'),
    breakdown('شركة الشرق الأوسط', 87, '98700.000'),
    breakdown('شركة البحر الأبيض', 42, '61850.000'),
  ],
  byClientSegment: [
    breakdown('CORPORATE', 221, '389200.000'),
    breakdown('INDIVIDUAL', 168, '122050.000'),
  ],
  byGeography: [
    breakdown('عمّان', 248, '341900.000'),
    breakdown('إربد', 86, '94600.000'),
    breakdown('الزرقاء', 55, '74750.000'),
  ],
};

const profitRow = (
  key: string,
  keyAr: string | null,
  income: string,
  cost: string,
  net: string,
) => ({
  key,
  keyAr,
  commissionIncomeJod: income,
  costToServeJod: cost,
  netProfitabilityJod: net,
  policyCount: 41,
  claimCount: 7,
});

export const PROFITABILITY_ANALYSIS = {
  generatedAt: PERIOD.generatedAt,
  byLine: [
    profitRow('Motor Comprehensive', 'تأمين المركبات الشامل', '29760.000', '18400.000', '11360.000'),
    profitRow('Medical', 'التأمين الصحي', '15780.000', '19100.000', '-3320.000'),
    profitRow('Fire', 'تأمين الحريق', '10344.000', '4200.000', '6144.000'),
    profitRow('Marine', 'التأمين البحري', '5466.000', '2050.000', '3416.000'),
  ],
  bySegment: [
    profitRow('CORPORATE', null, '46704.000', '31200.000', '15504.000'),
    profitRow('INDIVIDUAL', null, '14646.000', '12550.000', '2096.000'),
  ],
  totals: {
    commissionIncomeJod: '61350.000',
    costToServeJod: '43750.000',
    netProfitabilityJod: '17600.000',
    policyCount: 389,
    claimCount: 34,
  },
};

export const SALES_PERFORMANCE = {
  scope: { ownerUserId: 'user-1' },
  target: {
    id: 't1',
    ownerUserId: 'user-1',
    branchId: null,
    periodLabel: '2026-Q4',
    periodStart: '2026-10-01T00:00:00.000Z',
    periodEnd: '2027-01-01T00:00:00.000Z',
    targetNewProspects: 80,
    createdByUserId: 'user-2',
    createdAt: PERIOD.generatedAt,
    updatedAt: PERIOD.generatedAt,
  },
  actual: { newLeads: 148, newProspects: 61 },
  achievementPercent: 76,
};

export const INSURER_SCORES = [
  {
    id: 's1',
    insurerId: 'ins-1',
    insurerName: 'شركة اليرموك للتأمين',
    quoteResponseScore: 4,
    claimsServiceScore: 3,
    priceScore: 5,
    serviceQualityScore: 4,
  },
  {
    id: 's2',
    insurerId: 'ins-2',
    insurerName: 'الشركة الأردنية للتأمين',
    quoteResponseScore: 3,
    claimsServiceScore: 5,
    priceScore: 2,
    serviceQualityScore: 4,
  },
  {
    id: 's3',
    insurerId: 'ins-3',
    insurerName: 'شركة الشرق الأوسط',
    quoteResponseScore: 5,
    claimsServiceScore: 2,
    priceScore: 4,
    serviceQualityScore: 3,
  },
];

export const EMPLOYEE_RECORDS = [
  {
    id: 'e1',
    employeeId: 'emp-1',
    employeeName: 'سامر الخطيب',
    newClients: 14,
    premiumWrittenJod: '186400.000',
    commissionEarnedJod: '22368.000',
    renewalRatePercent: '82.00',
    crossSellRatePercent: '31.00',
  },
  {
    id: 'e2',
    employeeId: 'emp-2',
    employeeName: 'ميساء العلي',
    newClients: 9,
    premiumWrittenJod: '141200.000',
    commissionEarnedJod: '16944.000',
    renewalRatePercent: '67.00',
    crossSellRatePercent: '44.00',
  },
  {
    id: 'e3',
    employeeId: 'emp-3',
    employeeName: 'خالد النجار',
    newClients: 6,
    premiumWrittenJod: '98750.000',
    commissionEarnedJod: '11850.000',
    renewalRatePercent: '55.00',
    crossSellRatePercent: '18.00',
  },
];
