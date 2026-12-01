/**
 * 🔴 OWNER DECISION 167/8 — WHEN THE CUSTOMER FILE WARNS, as a PURE predicate.
 *
 * ## MIRRORED FROM THE api, AND COMPARED AT TEST TIME
 *
 * `apps/web` does not depend on `apps/api`, so this is a hand-copy of
 * `onboardingConsentWarningApplies` in
 * `apps/api/src/modules/customer/onboarding-consent.config.ts`.
 * `customer-consent-warning.test.ts` reads BOTH sources and compares their behaviour over every
 * combination — the shape `email-gap-code.test.ts` established, for the same reason: a mirror with
 * nothing checking it is a second source of truth that goes stale silently.
 *
 * ## ⛔ WHY THE SCREEN HOLDS THE PREDICATE AND NOT THE DATA
 *
 * The api owns the CONSENT half — whether a granted, un-withdrawn `KYC_AML` record exists — because
 * `GET /consent-records` is `consent.manage`'s and four holders of `customer.360-view.read` do not
 * have it. What the screen owns is WHEN TO SHOW THE WARNING, which is two facts it already has on
 * the payload. Putting that decision on the api as a second boolean would mean the wire carried
 * «warn» rather than the facts, and a screen that wanted to show the same thing differently could
 * not.
 */
export function onboardingConsentWarningApplies(input: {
  status: string;
  hasOnboardingConsent: boolean;
}): boolean {
  return input.status === 'ACTIVE' && !input.hasOnboardingConsent;
}
