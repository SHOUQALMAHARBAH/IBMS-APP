/**
 * 🔴 OWNER DECISION 167/8 — AN ACTIVE CUSTOMER WITH NO ONBOARDING CONSENT GETS A YELLOW WARNING ON
 * THEIR FILE. «مسموح بتنبيه أصفر على الملف · للمستشار».
 *
 * ## IT WARNS. IT NEVER BLOCKS — AND THAT IS HER RULING, NOT A CONVENIENCE
 *
 * Her standing answer wherever the legal reading is in doubt (167/2 and 167/8 both) is a yellow
 * warning with the reason recorded and the question referred to the adviser. ⛔ So nothing here
 * refuses a read, a write, or any act on the customer. A block would stop an office working a file
 * it is already contractually inside, on a question nobody has answered yet.
 *
 * ## WHAT «موافقة تهيئة» IS, MEASURED RATHER THAN ASSUMED
 *
 * The onboarding touchpoint is `onboarding_kyc` (Part D §5.1), and the consent the customer file
 * captures at it is `purpose: 'KYC_AML'` — `ConsentCaptureWidget purpose="KYC_AML"` on
 * `/customers/[id]`. So an onboarding consent is a GRANTED, UN-WITHDRAWN `KYC_AML` record naming
 * that customer.
 *
 * ⚠️ AND THE MEASUREMENT IS WORTH READING BEFORE ANYBODY CALLS THE WARNING NOISY. On dev,
 * 30 November 2026: **697 ACTIVE customers, and 0 with a granted KYC_AML consent.** All 82 consent
 * rows in the database are MARKETING (81) and UNDERWRITING (1). So this warning fires on every
 * active customer file in the demo — which is not the warning being wrong, it is the warning being
 * the first thing to say that the onboarding consent has never been captured.
 *
 * ## WHY IT IS A FLAG ON THE CUSTOMER AND NOT A SECOND CALL FROM THE SCREEN
 *
 * `GET /consent-records` is gated on `consent.manage` (Sales, Placement, Claims, DPO). The customer
 * file is `customer.360-view.read`, which Compliance, the Auditor, the Manager and the Executive
 * also hold — so a screen that fetched the consents itself would show the warning to some readers
 * and silently not to others, which is worse than not showing it. ⟶ It travels WITH the customer,
 * which is decision 170's own shape and the `findByIdWithNames` precedent.
 *
 * ⛔ AND IT IS A BOOLEAN, NEVER THE CONSENT RECORDS. The file does not need to know which record,
 * when, or by whom — only that one is missing. Putting the rows on this payload would widen what
 * four roles can read about a customer's consents, on a route added for a warning.
 */

/** The consent purpose that IS the onboarding consent — see the header. */
export const ONBOARDING_CONSENT_PURPOSE = 'KYC_AML' as const;

/**
 * PURE: should the file warn?
 *
 * Both halves matter and neither is redundant:
 *   * ACTIVE only — a PROSPECTIVE or CLOSED customer is not in the position her ruling is about,
 *     and a warning on a file nobody is working is the noise that teaches a reader to click past
 *     the one that matters (the `dpo-designation.config.ts` reasoning about the compliance-officer
 *     pairing, which is excluded for the same reason).
 *   * NO onboarding consent — granted and un-withdrawn. ⚠️ A WITHDRAWN consent counts as none:
 *     the office is processing without one today, which is the fact the adviser needs, and
 *     "there was one once" is a different claim.
 */
export function onboardingConsentWarningApplies(input: {
  status: string;
  hasOnboardingConsent: boolean;
}): boolean {
  return input.status === 'ACTIVE' && !input.hasOnboardingConsent;
}
