import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAYMENT_MEANS, type PaymentMeans } from './payment-means';
import { PAYMENT_MEANS_WORDS, paymentMeansWord } from './payment-means-words';

const web = ['policy', 'module8'].map((file) =>
  readFileSync(
    join(__dirname, `../../../../web/lib/i18n/translations/${file}.ts`),
    'utf8',
  ),
);
/** The key's two values, Arabic first, as the dictionaries hold them. */
const wordsOf = (key: string) =>
  web.flatMap((text) =>
    [...text.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map(
      (m) => m[1],
    ),
  );

const KEY: Record<PaymentMeans, string> = {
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

describe('how money moved, on a paper and on the screen', () => {
  it.each(PAYMENT_MEANS)('says %s in the same words in both', (means) => {
    expect(wordsOf(KEY[means])).toEqual([
      PAYMENT_MEANS_WORDS.ar[means],
      PAYMENT_MEANS_WORDS.en[means],
    ]);
  });

  it('prints a word it does not know as it is stored', () => {
    expect(paymentMeansWord('barter', 'ar')).toBe('barter');
  });
});
