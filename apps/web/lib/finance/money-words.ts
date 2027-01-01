import { ltrIsolate } from '../i18n/bidi';
import type { Language } from '../i18n/translations';
import { lineDisplayName } from '../i18n/names';
import type { TranslationKey } from '../i18n/translations';
import type {
  CarriedWay,
  ChequeDirection,
  ChequeDue,
  ChequeStatus,
  NumberSeries,
  TrustAccount,
  TrustHolder,
  VoucherBook,
  VoucherPurpose,
} from './money-api';

type Words = (key: TranslationKey, values?: Record<string, string>) => string;

export const SERIES_LABEL: Record<NumberSeries, TranslationKey> = {
  GENERAL: 'm8SeriesGeneral',
  LIFE: 'm8SeriesLife',
};
export const SERVES_LABEL: Record<TrustAccount['serves'], TranslationKey> = {
  ...SERIES_LABEL,
  BOTH: 'm8SeriesBoth',
};
export const HOLDER_LABEL: Record<TrustHolder, TranslationKey> = {
  CUSTOMER: 'm8HolderCustomers',
  INSURER: 'm8HolderInsurers',
  OFFICE: 'm8HolderOffice',
};
export const BOOK_LABEL: Record<VoucherBook, TranslationKey> = {
  RECEIPT: 'm8BookReceipt',
  PAYMENT: 'm8BookPayment',
};
/** What a paper is for; a surplus and another purpose say which way they went. */
export const PURPOSE_LABEL: Record<
  VoucherPurpose,
  Record<VoucherBook, TranslationKey>
> = {
  PREMIUM_RECEIPT: oneWord('m7MovReceipt'),
  INSURER_TRANSFER: oneWord('m7MovRemittance'),
  REFUND_PAYOUT: oneWord('m7MovRefund'),
  REFUND_FROM_INSURER: oneWord('m8MovRefundFromInsurer'),
  CLAIM_MONEY_RECEIVED: oneWord('m8MovClaimIn'),
  CLAIM_MONEY_HANDED_OVER: oneWord('m8MovClaimOut'),
  INSURER_SURPLUS: { RECEIPT: 'm8MovSurplusIn', PAYMENT: 'm8MovSurplusOut' },
  OTHER_PURPOSE: { RECEIPT: 'm8MovOtherIn', PAYMENT: 'm8MovOtherOut' },
  PREMIUM_TAKEN_TO_OFFICE: oneWord('m14vMovToOffice'),
  PARTNER_SHARE: { RECEIPT: 'm13sPurposeBack', PAYMENT: 'm13sPurposePaid' },
  CURRENCY_EXCHANGE: { RECEIPT: 'c1CurPurpose', PAYMENT: 'c1CurPurpose' },
};
function oneWord(key: TranslationKey): Record<VoucherBook, TranslationKey> {
  return { RECEIPT: key, PAYMENT: key };
}
export function voucherPurposeLabel(paper: {
  purpose: VoucherPurpose;
  book: VoucherBook;
}): TranslationKey {
  return PURPOSE_LABEL[paper.purpose][paper.book];
}
export const DIRECTION_LABEL: Record<ChequeDirection, TranslationKey> = {
  INCOMING: 'm8ChIn',
  OUTGOING: 'm8ChOut',
};
export const CHEQUE_STATUS_LABEL: Record<ChequeStatus, TranslationKey> = {
  RECEIVED: 'm8ChReceived',
  DEPOSITED: 'm8ChDeposited',
  COLLECTED: 'm8ChCollected',
  RETURNED: 'm8ChReturned',
  WRITTEN: 'm8ChWritten',
  HANDED_OVER: 'm8ChHandedOver',
  CASHED: 'm8ChCashed',
  VOIDED: 'm8ChVoided',
};
/** The act that takes a cheque to a state, as its button reads. */
export const CHEQUE_STEP_LABEL: Record<ChequeStatus, TranslationKey> = {
  ...CHEQUE_STATUS_LABEL,
  DEPOSITED: 'm8ChDoDeposit',
  COLLECTED: 'm8ChDoCollect',
  RETURNED: 'm8ChDoReturn',
  HANDED_OVER: 'm8ChDoHandOver',
  CASHED: 'm8ChDoCash',
  VOIDED: 'm8ChDoVoid',
};
export const CHEQUE_DUE_LABEL: Record<ChequeDue, TranslationKey> = {
  OVERDUE: 'm8ChDueOverdue',
  TODAY: 'm8ChDueToday',
  SOON: 'm8ChDueSoon',
  LATER: 'm8ChDueLater',
};
export const CARRIED_LABEL: Record<CarriedWay, TranslationKey> = {
  OFFICE_DEBT: 'm8CarryOfficeDebt',
  SET_AGAINST_COMMISSION: 'm8CarryCommission',
};

export const DIFFERENCE_LABEL: Record<string, TranslationKey> = {
  BANK_LINE_WITHOUT_PAPER: 'm8DiffNoPaper',
  BANK_LINE_AMOUNT_DIFFERS: 'm8DiffAmount',
  INSURER_OVERPAID: 'm8DiffOverpaid',
  INSURER_UNDERPAID: 'm8DiffUnderpaid',
  INSURER_SAYS_IT_DIFFERS: 'm17DiffInsurerSays',
};
export function differenceKindText(t: Words, kind: string): string {
  return t(DIFFERENCE_LABEL[kind] ?? 'm8DiffOther');
}

/** The policy's line in the reader's language, or nothing where the debt has no policy behind it. */
export function policyLineText(
  row: { insuranceLine: string | null; insuranceLineAr: string | null },
  language: Language,
): string | null {
  return row.insuranceLine === null
    ? null
    : lineDisplayName(
        {
          insuranceLine: row.insuranceLine,
          insuranceLineAr: row.insuranceLineAr,
        },
        language,
      );
}

/** Why a refund was raised: the api's own four words (`REFUND_REASONS`). */
export const REFUND_REASON_LABEL: Record<string, TranslationKey> = {
  cancellation: 'm8RfReasonCancellation',
  premium_reduction: 'm8RfReasonPremiumReduction',
  coverage_change: 'm8RfReasonCoverageChange',
  overpayment: 'm8RfReasonOverpayment',
};

/** «سند قبض عام 2026/14». The figure is isolated, so an Arabic line does not turn it round. */
export function voucherText(
  t: Words,
  paper: {
    book: VoucherBook | null;
    series: NumberSeries | null;
    number: string | null;
  },
): string {
  if (paper.number === null || paper.book === null || paper.series === null) {
    return t('m8VoucherNone');
  }
  return t('m8VoucherName', {
    السند: t(BOOK_LABEL[paper.book]),
    النوع: t(SERIES_LABEL[paper.series]),
    الرقم: ltrIsolate(paper.number),
  });
}

/** An account by its bank and the last four of its IBAN. */
export function accountText(account: {
  bankName: string;
  ibanLast4: string;
}): string {
  return `${account.bankName} ${ltrIsolate(`•••• ${account.ibanLast4}`)}`;
}
