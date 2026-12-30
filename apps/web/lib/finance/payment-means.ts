import type { TranslationKey } from '../i18n/translations';
import type { PaymentMeans } from './money-api';

/** MODULE 8 item 3 — the ten means of payment in the reader's words. One home for every screen. */
export const PAYMENT_MEANS_LABEL: Record<PaymentMeans, TranslationKey> = {
  cash: 'financeMethodCash',
  cheque: 'financeMethodCheque',
  post_dated_cheque: 'm8MeansPostDated',
  bank_transfer: 'financeMethodBank',
  cliq: 'm8MeansCliq',
  wallet: 'm8MeansWallet',
  card: 'financeMethodCard',
  efawateercom: 'm8MeansEfawateercom',
  salary_deduction: 'm8MeansSalary',
  financing: 'm8MeansFinancing',
};

/** Who stands behind a means that has somebody behind it. */
const PARTY_LABEL: Partial<Record<PaymentMeans, TranslationKey>> = {
  wallet: 'm8PartyWallet',
  salary_deduction: 'm8PartyEmployer',
  financing: 'm8PartyFinancer',
};
export function meansPartyLabel(means: PaymentMeans | ''): TranslationKey {
  return (means && PARTY_LABEL[means]) || 'm8PartyOther';
}

function isMeans(value: string): value is PaymentMeans {
  return Object.prototype.hasOwnProperty.call(PAYMENT_MEANS_LABEL, value);
}

/** The word of a stored means; one written before the list existed is said to be unnamed. */
export function meansText(
  t: (key: TranslationKey) => string,
  means: string | null,
): string {
  if (means === null) return t('m8MeansNone');
  return t(isMeans(means) ? PAYMENT_MEANS_LABEL[means] : 'm8MeansNone');
}
