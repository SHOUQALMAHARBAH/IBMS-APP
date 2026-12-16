import { UnprocessableEntityException } from '@nestjs/common';
import type { DerivedLicenseStanding } from './license-standing.config';
import {
  refusal,
  type LicenceGatedAct,
  type LicenseGateService,
} from './license-gate.service';

/**
 * A `LicenseGateService` standing in for an office that MAY practise — which is the state every
 * existing service spec is about.
 *
 * ## WHY THIS IS SHARED RATHER THAN WRITTEN PER SPEC
 *
 * Four service specs need it today (renewal, RFQ, recommendation, endorsement) and a fifth builds
 * the real gate over its own licence mock (`policy.service.spec.ts`, which has licence assertions of
 * its own and must keep exercising the real derivation).
 *
 * A hand-written `{ assertMayPractise: vi.fn() }` in each would be four mocks that PERMIT every act
 * — correct today, because none of those files asserts anything about the licence, and a trap the
 * moment one does. That is the `duty-segregation.double.ts` lesson with the names changed: fifteen
 * permissive mocks would have left fifteen self-approval assertions passing on the mock rather than
 * on the code.
 *
 * So the permitting double is named for what it stands in for, and its refusing sibling exists
 * beside it — through the REAL `refusal()`, so a spec that wants the refused path gets the actual
 * sentence rather than an approximation of it.
 */
export function licensedOffice(): LicenseGateService {
  const standing: DerivedLicenseStanding = {
    status: 'ACTIVE',
    mayPractise: true,
    standingActDecisionRef: null,
    deemedCancelledUnderArticle14C: false,
    // A licensed office is inside its printed dates, so decision 128 has nothing to say.
    renewalUnderStudy: { state: 'NOT_PAST_EXPIRY' as const },
    // Art. 21/b/5 — no branch is blocked, which is what "licensed office" means, and this must stay
    // the unrestricted case: a double that blocked a branch would refuse every call site that has
    // not yet learned to name one, and the specs would be asserting the double.
    //
    // There is deliberately no partially-suspended double. The branch logic is tested against the
    // REAL service with fake repositories (`license-gate.service.spec.ts`), because a double that
    // reimplemented "is this branch blocked" would be the second answer to the question the gate
    // exists to answer once.
    blockedInsuranceBranches: [],
    // MESSAGE 74 ROW 9b — art. 21/b/6. ⚠️ EMPTY on a licensed office, like its sibling: a
    // double that carried a branch block would make every spec using it test a suspension.
    blockedGeographicBranches: [],
  };
  return {
    // Resolved promises, not bare values: the real engine is async, and a synchronous double would
    // let a missing `await` at a call site pass here and fail in production.
    standing: () => Promise.resolve(standing),
    /* OWNER DECISION 128 — a licensed office issues UNSTAMPED, which is the ordinary case.
       Returning `undefined` here would crash every caller that destructures the stamp, so the
       double returns the real shape rather than a convenient nothing.

       🔴 AND `currentLicenseNumber` IS A STRING HERE, NOT NULL — decision 153 ruling 2, 2026-11-19.
       This object is cast `as unknown as LicenseGateService` below, so the COMPILER cannot catch
       a field missing from it; a double that fell behind `IssuanceStamp` would hand every caller
       `undefined` and, on the certificate, would silently drop the licence line the ruling adds.
       Null would be no better: an office that MAY PRACTISE always has a term, because the state
       with no term refuses, so a licensed double answering null is a state the product cannot be
       in. The value is obviously synthetic on purpose — a test reading it should know where it
       came from. */
    assertMayPractise: () =>
      Promise.resolve({
        issuedUnderStudyLicenseId: null,
        currentLicenseNumber: 'CBJ-DOUBLE-LICENSED',
      }),
  } as unknown as LicenseGateService;
}

/**
 * The refusing sibling — an office that may NOT practise, in one of the four blocking states.
 *
 * It throws through the real `refusal()`, so a spec asserting the message is asserting the shipped
 * wording. `standingActDecisionRef` defaults to null, which is the state a suspension recorded
 * without a CBJ reference is in and the one the derivation calls "the finding".
 */
export function unlicensedOffice(
  status: 'NO_TERM_ON_RECORD' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED',
  over: Partial<DerivedLicenseStanding> = {},
): LicenseGateService {
  const standing: DerivedLicenseStanding = {
    status,
    mayPractise: false,
    standingActDecisionRef: null,
    deemedCancelledUnderArticle14C: false,
    // Overridable through `over`, so a spec can ask for decision 128's AWAITING_DECLARATION
    // refusal specifically rather than a generic expired one.
    renewalUnderStudy: { state: 'NOT_PAST_EXPIRY' as const },
    // Empty, and NOT overridable into something meaningful: a branch block is only reported while
    // the licence as a whole permits practice, so an office that may not practise at all has no
    // branch list. `deriveLicenseStanding` enforces the same thing.
    ...over,
    /*
     * ⚠️ AFTER THE SPREAD, WHICH MAKES THE COMMENT ABOVE TRUE RATHER THAN ASPIRATIONAL. It said
     * «NOT overridable into something meaningful» while sitting BEFORE `...over`, so a spec
     * could set either list and the double would carry it — and `tsc` named it the moment the
     * second field arrived (`Partial<T>` makes every spread property possibly-undefined).
     *
     * ⛔ A branch block is only reported while the licence as a whole permits practice, so an
     * office that may not practise at all has no branch list. `deriveLicenseStanding` enforces
     * the same thing, and this double must not be able to describe a state it cannot produce.
     */
    blockedInsuranceBranches: [],
    blockedGeographicBranches: [],
  };
  return {
    standing: () => Promise.resolve(standing),
    assertMayPractise: (act: LicenceGatedAct) =>
      Promise.reject(new UnprocessableEntityException(refusal(act, standing))),
  } as unknown as LicenseGateService;
}
