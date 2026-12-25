/**
 * WHAT A CLAIM IS CALLED — ONE FUNCTION, EVERY SCREEN.
 *
 * A claim has two numbers and may have neither: the office's own (`claimNumber`, written by the
 * old registration step and by nothing since module 10) and the company's (`insurerClaimReference`,
 * typed when the claim is sent). The claims list read both and the customer's file read only the
 * first, so ONE claim was «INS-REF-…-400» on one screen and «لم يُسجَّل رقم مطالبة بعد» on the
 * other — two answers to one question, found in the module's own pictures.
 *
 * ⟶ Every screen that names a claim asks here. The api's twin is `claimNumberOrReference` in
 * `claim.config.ts`, which the day home and the claim picker read.
 */
import { ENUM_LABEL } from '../i18n/enum-labels';
import type { TranslationKey } from '../i18n/translations';
import type { ClaimStatus } from './claim-api';

type Named = {
  claimNumber?: string | null;
  insurerClaimReference?: string | null;
};

/** The number a claim goes by, or `null` while it has none. */
export function claimNumberOrReference(claim: Named): string | null {
  const own = claim.claimNumber?.trim();
  if (own) return own;
  const companys = claim.insurerClaimReference?.trim();
  return companys ? companys : null;
}

/** The same, worded for a list: a claim with no number yet SAYS so. */
export function claimName(
  claim: Named,
  t: (key: TranslationKey) => string,
): string {
  return claimNumberOrReference(claim) ?? t('claimsQueueNoNumberYet');
}

type Stated = {
  status: ClaimStatus;
  follow?: {
    statusBeforeModule10?: ClaimStatus | null;
    decisionInForce?: unknown;
    closedWithoutTellingCustomer?: boolean;
  } | null;
};

/**
 * THE WORD FOR A CLAIM'S STATE — one function, for the list, the record and the customer's file.
 *
 * Two states read differently from their enum word, both by decision 229:
 *
 *  - answer 5: a claim closed because the customer could not be reached reads «أُغلقت بلا تبليغ
 *    العميل» — never plain «مغلقة», which would hide that he was not told.
 *  - answer 2: a claim SETTLED before module 10, on which the office has recorded no decision
 *    since, keeps its old word. It sits at «company decided» in the data because no stamp says
 *    the customer was told; calling it «قرّرت الشركة» on screen would say something new about an
 *    old record.
 */
export function claimStateKey(claim: Stated): TranslationKey {
  if (
    claim.status === 'CLOSED' &&
    claim.follow?.closedWithoutTellingCustomer === true
  ) {
    return 'm10StateClosedUntold';
  }
  if (
    claim.status === 'COMPANY_DECIDED' &&
    claim.follow?.statusBeforeModule10 === 'SETTLED' &&
    (claim.follow.decisionInForce ?? null) === null
  ) {
    return ENUM_LABEL.ClaimStatus.SETTLED;
  }
  return ENUM_LABEL.ClaimStatus[claim.status];
}
