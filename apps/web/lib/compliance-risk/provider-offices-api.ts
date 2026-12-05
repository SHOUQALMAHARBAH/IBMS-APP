// MODULE 0 ITEM (j) — the provider dashboard's client.
//
// ⚠️ HAND-COPIED OVER AN HTTP RESPONSE, AND TYPESCRIPT CANNOT CHECK IT. The same drift class that
// broke the customer-import result panel: when `ProviderOfficeStateView` changes in apps/api, this
// file changes in the SAME commit, and `provider-office-state.e2e-spec.ts` asserts these fields on
// the response body for exactly that reason.
//
// This is a CROSS-OFFICE read. Nothing here is customer, policy, premium or commission data, and
// nothing identifies a person — `lastActivityAt` is an office-level MAX. See the api service and
// migration 20261116100000 before adding a field.

import { apiGet } from '../auth/api-client';

/**
 * 🔴 OWNER DECISION 191 — closure B items 13 and 22: this field was rendered AS STORED.
 *
 * `/provider-offices` printed `{office.organizationStatus}` into the «حالة المكتب» column, so the
 * platform operator read `ACTIVE` — a database token — in an Arabic table. It was typed `string`
 * here, which is why nothing could catch it: a bare `string` cannot be the key of a total map, so
 * the compiler had no opinion about whether a word existed.
 *
 * NARROWED to the three members of `OrgStatus` in `schema.prisma`, which is a CLOSED set, so
 * `ORGANIZATION_STATUS_LABEL` on the screen is a TOTAL `Record` and a fourth status is a compile
 * error rather than a raw token at a reader. Same shape as `standing.status` below, and the same
 * reason decision 49 gives: name a closed set, declare an open one.
 */
export type OrganizationStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

export interface ProviderOfficeState {
  organizationId: string;
  legalName: string;
  legalNameAr: string | null;
  subdomain: string;
  organizationType: string;
  brokerKind: string | null;
  organizationStatus: OrganizationStatus;
  onboardedAt: string;
  licenseNumber: string | null;
  licenseIssuedAt: string | null;
  licenseExpiresAt: string | null;
  renewalRequestedAt: string | null;
  /** DERIVED by the api from the regulatory rule, never by SQL. `null` = the office holds NO licence
   *  term, which is a THIRD state: it blocks new business (art. 21/a/9) and is not "lapsed". */
  /**
   * 🔴 THE SIX-STATE STANDING — the SAME value `/regulatory-compliance` prints. The full walk
   * §A item 10, decision 167/17.
   *
   * REPLACED `isCurrentlyLapsed`, which was the DATE-ONLY lapse: past expiry that boolean is
   * `!renewalFiledOnTime`, and its `false` covered four renewal states — three of them EXPIRED and
   * barred — which is why this screen printed «ساري» for an office whose licence had run out.
   *
   * `null` ONLY where there is no licence term: for a brokerage office that is «no term on record»
   * and blocks new business under art. 21/a/9, and for a registered INSURANCE COMPANY it is simply
   * what having no broker licence looks like. The screen tells those apart by `organizationType`,
   * not by this field — collapsing them would report a company as being in regulatory default.
   *
   * ⚠️ `status` can never be SUSPENDED or CANCELLED here: the provider's derivation is given no
   * regulatory acts (register entry 97), so `mayNotIssue` is the one bit that reports that half.
   */
  standing: {
    status:
      | 'NO_TERM_ON_RECORD'
      | 'ACTIVE'
      | 'RENEWAL_PENDING'
      | 'EXPIRED'
      | 'SUSPENDED'
      | 'CANCELLED';
    /** What the issuance gate reads. `assertMayPractise` throws on `!mayPractise` and on nothing
     *  else, so this is the new-business block itself rather than a label for it. */
    mayPractise: boolean;
  } | null;
  /**
   * THE ONE REGULATORY FACT — register entry 97, closed. *This office may not issue.*
   *
   * TRUE when a suspension or a cancellation is standing today. Nothing behind it reaches this
   * client and nothing should: not the decision reference, the basis, the dates, the letter or the
   * kind. A sanction's contents are the office's own.
   *
   * NOT the same question as `isCurrentlyLapsed`, which is the term ARITHMETIC. A bar on a licence
   * whose dates are still valid therefore reads as `mayNotIssue` beside a future expiry, which is
   * the intent: the provider should KNOW there is a bar.
   */
  mayNotIssue: boolean;
  renewalDueBy: string | null;
  renewalFiledOnTime: boolean | null;
  licensedBranches: number;
  dormantLicensedBranches: number;
  users: number;
  activeUsers: number;
  /** THE FULL WALK §A item 11 — how many accounts have ever been used, the SAME predicate
   *  `resolveInvitationTarget` tests. The invite control reads it so it cannot be a 403.
   *  ⚠️ NOT `lastActivityAt === null`, which is a session MAX and misses somebody who set their
   *  password through the invitation link and never signed in. */
  enteredUsers: number;
  /** An OFFICE-level maximum. Never a person's sign-in. */
  lastActivityAt: string | null;
}

export function listProviderOffices(): Promise<ProviderOfficeState[]> {
  return apiGet<ProviderOfficeState[]>('/provider/offices');
}

/**
 * 🔴 OWNER DECISION 173 ROW 22 — «رقم مجمّع من كل المكاتب، بلا أسماء ولا تفاصيل.»
 *
 * Three platform-wide counts of decision 126's declared acts. Decision 126 element 8 is the source
 * of the split: «يظهر في تقريرِ امتثالِ المكتبِ مفصَّلاً، وعند المزوّدِ رقماً مجمَّعاً فقط».
 *
 * ⛔ THERE IS NOTHING TO OMIT HERE. These three numbers come from `DeclaredActPlatformTotal`, a
 * view whose relation has no `organizationId`, actor, reason or entity column — so her «بلا أسماء
 * ولا تفاصيل» holds because there is no such column to ask for, not because this file chose three
 * fields. Migration `20270102140000` proves that in its own DO block.
 */
export interface DeclaredActPlatformTotal {
  declarations: number;
  acts: number;
  /** How many DISTINCT offices have declared. ⚠️ A count and never a list — see the migration. */
  offices: number;
}

/**
 * ⚠️ A SECOND ROUTE RATHER THAN A FIELD ON THE LIST ABOVE, and the reason is measured.
 *
 * `GET /provider/offices` answers a bare array, and 15 places depend on that shape — this client,
 * 2 Playwright route mocks, and 12 assertions across two api e2e spec files that cannot run on the
 * authoring machine. An envelope would be a wire-shape change reaching CI unverified, which message
 * 66 recorded the cost of twice in one batch (43 Playwright failures, then three api e2e specs).
 */
export function getDeclaredActPlatformTotal(): Promise<DeclaredActPlatformTotal> {
  return apiGet<DeclaredActPlatformTotal>('/provider/offices/declared-act-total');
}
