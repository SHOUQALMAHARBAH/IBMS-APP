// Module 0 item (c) — this OFFICE's CBJ licence, as a SERIES OF TERMS.
//
// It used to be a singleton, and the correction matters: the id it was keyed by was the table's
// PRIMARY KEY, so there was one licence row for the whole platform rather than one per office. The
// second office to create one collided on the primary key and could never hold a licence, while its
// own new-business gate then read the absence as "not blocked".
//
// ⚠️ THESE INTERFACES ARE HAND-COPIED OVER AN HTTP RESPONSE AND TYPESCRIPT CANNOT CHECK THEM.
// That is the drift class that broke the customer-import result panel: the API replaced two fields
// with one, the web kept reading the old names, both were `undefined`, and the screen threw during
// render with nothing failing at compile time. When `BrokerLicenseView` or the `GET /broker-license`
// envelope changes in apps/api, this file has to change in the same commit.

import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';

// `BrokerLicenseStatus` IS GONE: the api stopped sending it when the column was dropped, and a
// hand-copied type for a field nothing sends is how a screen starts indexing on `undefined`.

/** ONE TERM. */
export interface BrokerLicense {
  id: string;
  licenseNumber: string;
  scopeOfAuthorization: string | null;
  issuedAt: string | null;
  expiresAt: string;
  isCurrentlyLapsed: boolean;
  /** Mandatory — a term cannot exist without its certificate. */
  certificateDocumentId: string;
  /** When the renewal application for the NEXT term was filed, or null. */
  renewalRequestedAt: string | null;
  /** Module 0 item (d) — art. 11's deadline for this term's renewal application (45 calendar
   *  days before expiry). */
  renewalDueBy: string;
  /** Whether the application was filed by that deadline. False when none was filed. */
  renewalFiledOnTime: boolean;
  /** Past its printed expiry yet STILL VALID, because a timely application is pending a decision.
   *  NOT art. 11 — that article contains no extension; this is the owner's decision.
   *  See `RENEWAL_PENDING_RULE_BASIS` in the api's broker-license.config.ts.
   *  Its own field rather than folded into `isCurrentlyLapsed`, because a screen showing an expiry
   *  in the past has to be able to explain why the system is content. */
  validPendingRenewalDecision: boolean;
  /** Art. 10/b — false means the entered expiry is not a 31 December. A WARNING TO VERIFY, never
   *  a block: the date is entered as printed on the certificate and the certificate is the
   *  authority. */
  expiryIsEndOfCalendarYear: boolean;
  /** Informational only. Nothing refuses on it — see the api config for why three-calendar-years
   *  is not a second warning condition. */
  expectedExpiryForThreeYearTerm: string | null;
  /** Art. 10/b — whether the entered expiry matches the three-year term. NULL means no issue
   *  date on record, which is NOT a mismatch. A warning on screen; nothing is blocked. */
  expiryMatchesThreeYearTerm: boolean | null;
}

/**
 * What `GET /broker-license` answers.
 *
 * `current` is null for an office holding no licence, and the route does NOT 404 on that any more:
 * it is a real state the screen has to render, and it is also the state that BLOCKS new business
 * (CBJ Instructions No. 9 of 2026, art. 21/a/9).
 */
export interface BrokerLicenseSeries {
  current: BrokerLicense | null;
  terms: BrokerLicense[];
  /**
   * THE ONE ANSWER the api derives and the gate enforces — six states plus `mayPractise`.
   *
   * It replaces the stored `status` this file used to carry. That field was the third of three
   * answers to "is this office licensed", and the screen rendered it BESIDE the live-derived
   * `isCurrentlyLapsed`, so a reader saw two answers on one row.
   *
   * HAND-COPIED over HTTP like everything else here, so when the api view changes this type, the
   * screen and every Playwright mock move in the SAME commit.
   */
  /**
   * The renewal notice, derived by the api from the current term's own expiry — 45 days out, again
   * at 30, then continuing until the date passes.
   *
   * Nothing is stored behind it, so there is no "already notified" state to go stale, and
   * `renewalFiled` is reported BESIDE the stage rather than suppressing it: a filing is not a
   * decision, and the block lifts on the new term being recorded with its certificate.
   */
  /**
   * OWNER DECISION 242 — the current term's filing proof, by name, and the Central Bank's number
   * for it. `null` where the term holds none: beside a recorded filing date, that is the state in
   * which the proof may still be attached, once (`attachRenewalProof`).
   */
  renewalProof: {
    document: { id: string; fileName: string; storageRef: string };
    referenceNumber: string;
  } | null;
  renewalNotice: {
    stage: 'NONE' | 'FIRST' | 'SECOND' | 'CONTINUING' | 'EXPIRED';
    daysToExpiry: number | null;
    expiresAt: string | null;
    applicationDueBy: string | null;
    renewalFiled: boolean;
  };
  standing: {
    status:
      | 'NO_TERM_ON_RECORD'
      | 'ACTIVE'
      | 'RENEWAL_PENDING'
      | 'EXPIRED'
      | 'SUSPENDED'
      | 'CANCELLED';
    mayPractise: boolean;
    standingActDecisionRef: string | null;
    deemedCancelledUnderArticle14C: boolean;
    /**
     * 🔴 OWNER DECISION 128 — WHERE THIS OFFICE STANDS ON ITS RENEWAL, past the printed expiry.
     *
     * A DISCRIMINATED UNION rather than a boolean, mirroring the api's own `RenewalUnderStudy`.
     * Two of the states are the office being refused for reasons it can still fix, and the
     * screen has to say WHICH — `AWAITING_DECLARATION` in particular is the one decision 136(ب)'s
     * sentence exists for. A boolean would collapse «one more act by your administrator» into
     * «your licence has expired».
     *
     * ⛔ The web NEVER derives this. It is computed once by `deriveRenewalUnderStudy` from four
     * conditions, one of which is a regulatory act the screen cannot see.
     */
    renewalUnderStudy:
      | { state: 'NOT_PAST_EXPIRY' }
      | { state: 'NOT_FILED_ON_TIME' }
      | { state: 'NO_PROOF' }
      | { state: 'ENDED_BY_ACT'; kind: 'DEFICIENCY_NOTICE' | 'RENEWAL_REFUSAL' }
      | { state: 'AWAITING_DECLARATION' }
      /**
       * 🔴 OWNER DECISION 159 RULING 3 — who declared, and when, on the one state that has an
       * answer. `declaredByName` is the name AS IT STOOD on the day; `declaredAt` is an ISO
       * instant and goes through `formatDate` (decision 156), never a slice.
       */
      | {
          state: 'UNDER_STUDY';
          declaredByName: string;
          declaredAt: string;
        };
  };
  /**
   * 🔴 OWNER DECISION 173 ROWS 18-20 — «حالة الإيقاف», ART. 21/b/5's PARTIAL SUSPENSION, NAMED.
   *
   * ## SEPARATE FROM `standing`, AND THAT IS NOT DUPLICATION
   *
   * `standing` mirrors the api's PURE derivation — the exact value `LicenseGateService` decides
   * on, with no database behind it. A branch's NAME is not derivable: it lives in one of two
   * catalogues and arrives with the regulatory acts. So pushing names into `standing` would put a
   * field on a pure type that only a repository can fill.
   *
   * `key` is what joins the two, and `broker-license.service.spec.ts` asserts the api's own two
   * lists agree — so this screen cannot report a branch the gate permits, or miss one it refuses.
   *
   * ## AND IT IS EMPTY ON ALMOST EVERY OFFICE
   *
   * Measured on dev: `RegulatoryAction` holds 0 rows, so `branches` is `[]` everywhere today and
   * the screen renders her row 20 as a sentence. ⛔ Not an empty table — an empty table cannot
   * tell a reader «nothing is stopped» apart from «I could not find out».
   */
  suspensionState: {
    branches: {
      /** `std:<id>` or `off:<id>`. ⛔ NEVER RENDERED — decision 182 forbids an internal id on a
       *  broker's screen; it is the React key and the join to the gate's own list. */
      key: string;
      nameAr: string;
      nameEn: string;
      /** A calendar DAY (`YYYY-MM-DD`), already narrowed by the server. Goes through `formatDate`
       *  (decision 156 ruling 1) — ⛔ never a slice, which prints a UTC day. */
      since: string;
      /** Her row 19 words SUSPENSION. A scoped CANCELLATION reaches the same list because the gate
       *  refuses both, and the screen can tell them apart rather than calling one the other. */
      kind: 'SUSPENSION' | 'CANCELLATION';
      /** The CBJ decision reference, so a screen can cite rather than assert. */
      decisionRef: string;
    }[];
    /**
     * 🔴 ART. 21/b/6 — the OFFICE branches stopped. Message 74 row 9b.
     *
     * ⚠️ ONE `name`, not a pair: `Branch.name` is a single column where an insurance
     * branch carries its catalogue's `nameAr`/`nameEn`.
     */
    geographicBranches: {
      key: string;
      name: string;
      since: string;
      kind: 'SUSPENSION' | 'CANCELLATION';
      decisionRef: string;
    }[];
  };
}

export interface CreateOrRenewBrokerLicenseInput {
  licenseNumber: string;
  scopeOfAuthorization?: string;
  issuedAt?: string;
  expiresAt: string;
  /** Required. The API refuses a term with no certificate, and so does the column behind it. */
  certificatePaperId: string;
}

export function getBrokerLicense(): Promise<BrokerLicenseSeries> {
  return apiGet('/broker-license');
}

export function createBrokerLicense(
  input: CreateOrRenewBrokerLicenseInput,
): Promise<BrokerLicense> {
  return apiPost('/broker-license', input);
}

/** APPENDS the next term. It does not overwrite the current one. */
export function renewBrokerLicense(
  input: CreateOrRenewBrokerLicenseInput,
): Promise<BrokerLicense> {
  return apiPost('/broker-license/renew', input);
}

/** Records that the renewal application has been filed. Write-once: art. 11 measures lateness from
 *  this date, so the API refuses a second call rather than moving it. Omit the date for today. */
/**
 * 🔴 OWNER DECISION 128 — the standing declaration, once per licence term.
 *
 * No body: the sentence, the permission code, the actor's name as it stands and the network
 * address are all decided by the SERVER. A caller that could pass its own wording could record a
 * sentence nobody was shown, which is exactly what `declared-act.config.ts` refuses for the same
 * reason.
 */
export function declareRenewalStanding(): Promise<{
  declaredAt: string;
  actorNameShown: string;
}> {
  return apiPost('/broker-license/renewal-declaration', {});
}

export function recordRenewalRequest(input: {
  requestedAt?: string;
  /**
   * 🔴 OWNER DECISION 128 condition 2 — the proof and its reference, and they travel TOGETHER.
   *
   * Both optional here because a filing may still be recorded with neither (the old behaviour,
   * which is what an office that has not yet scanned its stamped copy needs). The api refuses
   * ONE without the other with a 422, and a CHECK makes the half-state unreachable — so the
   * pairing is enforced where it cannot be forgotten rather than by this type.
   */
  /** OWNER DECISION 242 — the id `POST /papers` answered with for the uploaded proof. */
  proofPaperId?: string;
  referenceNumber?: string;
}): Promise<BrokerLicense> {
  return apiPost('/broker-license/renewal-requested', input);
}

/**
 * OWNER DECISION 242 — the proof of a filing that was recorded without one, attached later.
 *
 * ONCE: the api answers `BROKER_RENEWAL_PROOF_ALREADY_HELD` for a term that holds a proof, and
 * `BROKER_RENEWAL_NOT_FILED_YET` before a filing is recorded. Both halves are required here.
 * ⚠️ The office's own licence renewal with the Central Bank — never a policy's renewal.
 */
export function attachRenewalProof(input: {
  proofPaperId: string;
  referenceNumber: string;
}): Promise<BrokerLicense> {
  return apiPost('/broker-license/renewal-proof', input);
}

/** OWNER DECISION 242 — one term's filing proof, opened from the licence screen (`license.manage`). */
export function openRenewalProof(termId: string): Promise<Blob> {
  return apiFetchBlob(
    `/broker-license/terms/${encodeURIComponent(termId)}/renewal-proof`,
  );
}

/**
 * The office records a decision the REGULATOR took about its licence.
 *
 * This replaces `markBrokerLicenseLapsed`, which posted an EMPTY BODY to `/broker-license/mark-lapsed`
 * and flipped a two-value column — so the office record of a CBJ suspension carried no basis, no
 * effective date, no decision reference and no letter.
 *
 * THERE IS NO REGULATOR IN THIS SYSTEM. The CBJ acts outside this product; what this writes is the
 * office own record of a letter it received.
 *
 * Returns the RECOMPUTED standing, so a caller never has to guess what the act did to it.
 */
export function recordRegulatoryAction(input: {
  kind: 'SUSPENSION' | 'CANCELLATION' | 'REINSTATEMENT';
  basis: 'BROKER_REQUEST' | 'SANCTION';
  effectiveFrom: string;
  decisionRef: string;
  documentId?: string;
  suspendedUntil?: string;
}): Promise<BrokerLicenseSeries['standing']> {
  return apiPost('/broker-license/regulatory-actions', input);
}
