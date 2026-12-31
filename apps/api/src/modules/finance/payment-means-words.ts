import type { PaymentMeans } from './payment-means';

/**
 * How the money moved, in words, on every paper a customer receives.
 *
 * 🔴 MODULE 17 item 8 — the invoice knew four of the ten means, and one paid by CliQ printed `cliq` on
 * the customer's paper. ⚠️ The words are the screens' own (`financeMethod*` and `m8Means*`), copied
 * because the two builds are separate; `payment-means-words.spec.ts` compares them.
 */
export const PAYMENT_MEANS_WORDS: Record<
  'ar' | 'en',
  Record<PaymentMeans, string>
> = {
  ar: {
    cash: 'نقد',
    cheque: 'شيك',
    post_dated_cheque: 'شيك مؤجل',
    bank_transfer: 'تحويل بنكي',
    cliq: 'كليك',
    wallet: 'محفظة إلكترونية',
    card: 'بطاقة',
    efawateercom: 'إي فواتيركم',
    salary_deduction: 'اقتطاع من الراتب',
    financing: 'تمويل',
  },
  en: {
    cash: 'Cash',
    cheque: 'Cheque',
    post_dated_cheque: 'Post-dated cheque',
    bank_transfer: 'Bank transfer',
    cliq: 'CliQ',
    wallet: 'Mobile wallet',
    card: 'Card',
    efawateercom: 'eFAWATEERcom',
    salary_deduction: 'Salary deduction',
    financing: 'Financing',
  },
};

/** A stored word that is none of the ten is printed as it is stored (owner decision 49). */
export function paymentMeansWord(means: string, language: 'ar' | 'en'): string {
  return (
    (PAYMENT_MEANS_WORDS[language] as Record<string, string>)[means] ?? means
  );
}
