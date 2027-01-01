import type {
  PartnerBalance,
  PartnerBalances,
  PartnerLine,
  PartnerStatement,
  PolicyShares,
} from '../../lib/partner-share/partner-share-api';
import { LONG, paged } from './money-fixtures';

/** MODULE 13 part 2 — the partners' accounts as the api sends them, typed with the wire types. */
export const PARTNER_READ = ['partner-share.read'];
export const PARTNER_PAY = ['partner-share.read', 'partner-share.pay'];

export const partnerBalance = (
  over: Partial<PartnerBalance> = {},
): PartnerBalance => ({
  partner: {
    id: 'pb-1',
    name: 'الأمانة للوساطة (تجريبي)',
    licenseNumber: 'DEMO-0101',
    taxNumber: null,
  },
  policies: 2,
  owed: '48.000',
  paid: '20.000',
  left: '28.000',
  toGiveBack: '0.000',
  ...over,
});
export const balances = (
  items: PartnerBalance[] = [partnerBalance()],
): PartnerBalances => ({
  series: 'GENERAL',
  asOf: '2027-01-01',
  mayPay: true,
  totals: {
    owed: '48.000',
    paid: '20.000',
    left: '28.000',
    toGiveBack: '0.000',
  },
  items,
});
export const shareLine = (over: Partial<PartnerLine> = {}): PartnerLine => ({
  id: 's-1',
  kind: 'DUE',
  occurredOn: '2026-12-20',
  policyId: 'pol-1',
  policyNumber: 'POL-2026-0001',
  insuranceLine: 'Property All Risks',
  insuranceLineAr: 'التأمين على الممتلكات ضد كل الأخطار',
  insurer: { name: 'Jordan Insurance Company', nameAr: LONG },
  settlementNumber: { series: 'GENERAL', year: 2026, sequence: 3 },
  commissionAmount: '120.000',
  sharePercent: '40',
  officeAmount: '72.000',
  voucherId: null,
  voucherNumber: null,
  means: null,
  reference: null,
  recordedByName: null,
  change: '48.000',
  balance: '48.000',
  payment: null,
  ...over,
});
export const paymentLine = (
  payment: Partial<NonNullable<PartnerLine['payment']>> = {},
): PartnerLine =>
  shareLine({
    id: 's-2',
    kind: 'PARTNER_SHARE_PAID',
    occurredOn: '2026-12-28',
    policyId: null,
    policyNumber: null,
    insuranceLine: null,
    insuranceLineAr: null,
    insurer: null,
    settlementNumber: null,
    commissionAmount: null,
    sharePercent: null,
    officeAmount: null,
    voucherId: 'v-9',
    voucherNumber: 'ص-عام-2026-9',
    means: 'bank_transfer',
    reference: 'TRF-9',
    change: '-20.000',
    balance: '28.000',
    payment: {
      id: 'pay-1',
      cancelled: false,
      returned: false,
      cancellationWaits: false,
      invoice: null,
      ...payment,
    },
  });
export const partnerStatement = (
  items: PartnerLine[] = [paymentLine(), shareLine()],
  over: Partial<PartnerStatement> = {},
): PartnerStatement => ({
  ...paged(items),
  partner: partnerBalance().partner,
  series: 'GENERAL',
  asOf: '2027-01-01',
  mayPay: true,
  totals: {
    commissionReceived: '120.000',
    officeShare: '72.000',
    owed: '48.000',
    paid: '20.000',
    left: '28.000',
    toGiveBack: '0.000',
    withoutInvoice: 1,
  },
  ...over,
});
export const policyShares = (
  over: Partial<PolicyShares> = {},
): PolicyShares => ({
  issued: true,
  series: 'LIFE',
  splits: [
    {
      id: 'split-1',
      agreementId: 'co-1',
      subject: 'عمل مشترك',
      partner: { id: 'pb-1', name: 'الأمانة للوساطة (تجريبي)' },
      signedOn: '2026-11-20',
      ourSharePercent: '60',
      otherSharePercent: '40',
      governsFrom: null,
      replaced: false,
    },
  ],
  money: {
    commissionReceived: '120.000',
    partnerShare: '48.000',
    officeShare: '72.000',
  },
  ...over,
});
