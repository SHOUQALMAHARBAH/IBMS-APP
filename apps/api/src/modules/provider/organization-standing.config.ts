import type { OrgStatus } from '@ibms/db';

/**
 * 🔴 OWNER DECISION 168 — AN OFFICE OR AN INSURANCE COMPANY IS DEACTIVATED, NEVER DELETED.
 *
 * «تعطيل» and «إعادة تفعيل» for the platform operator: the record stays, a deactivated office
 * cannot be entered, a deactivated company keeps its history, every act carries a WRITTEN REASON
 * and is audited.
 *
 * ## 🔴 AND THE GUARD CAME FIRST, BECAUSE WITHOUT IT THE ACT IS A LABEL
 *
 * `OrgStatus` has existed since the multi-tenancy work with `schema.prisma` saying SUSPENDED
 * «blocks login». Measured at message 56 §2 and re-measured here: **zero writers outside the seed,
 * zero routes, and NO sign-in gate** — `login` adopted the organization without inspecting it,
 * `issueSession` never loaded the row, and `TenantMatchGuard` held the whole row and compared only
 * `id`. So «a deactivated office cannot be entered» was unbuilt end to end, and shipping the two
 * buttons first would have given the platform operator a control that changed a column and
 * nothing else.
 *
 * ⟶ The predicate below is read in TWO places and that is the whole mechanism:
 *
 *   * `AuthService.login` — nobody from that office can sign in;
 *   * `SessionService.validateAndTouch` — an ALREADY-OPEN session is refused on its next request.
 *
 * The second is the half that is easy to leave out and is the one that matters: without it a
 * deactivation takes effect only for people who happen to be signed out, and anybody working at
 * the moment it lands keeps working for up to twelve hours.
 *
 * ## ⚠️ WHERE THE CHECK SITS IN `login`, AND WHY IT IS NOT FIRST
 *
 * AFTER the password is verified, in the same place as `user.isActive`. Checking before would
 * answer «this office is deactivated» to anybody who can guess an email address — turning the
 * sign-in screen into a way to enumerate which offices have left the platform. A caller who has
 * already proved the password learns nothing they did not know.
 *
 * ## ⛔ AND IT IS NOT A PERMISSION CHECK
 *
 * Nothing about this consults a role. An office administrator of a deactivated office is refused
 * exactly as everybody else is, which is the point: the status is a property of the TENANT, and a
 * tenant that has left the platform has no privileged inhabitants.
 */

/**
 * PURE. May anybody of this organization work in the system?
 *
 * ⚠️ Written over the CLOSED enum with an exhaustive switch rather than `status === 'ACTIVE'`, so
 * a fourth member added to `OrgStatus` is a compile error here — the one place that has to have an
 * opinion about it — instead of silently falling into «may not sign in» or «may».
 */
export function organizationMayBeEntered(status: OrgStatus): boolean {
  switch (status) {
    case 'ACTIVE':
      return true;
    case 'SUSPENDED':
    case 'DEACTIVATED':
      return false;
  }
}

/**
 * The reason a deactivation or reactivation carries.
 *
 * ⚠️ TEN CHARACTERS, the floor decision 129 section 5 sets for every written reason in this
 * product, and the same one the duty-segregation declaration and the screening clearance use. One
 * number, stated once, named wherever it is enforced.
 */
export const ORGANIZATION_STANDING_REASON_MIN_LENGTH = 10;

/** What a deactivation or reactivation may be asked to do, and nothing else. */
export type OrganizationStandingAct = 'DEACTIVATE' | 'REACTIVATE';

/**
 * The status an act moves an organization to.
 *
 * ⛔ DEACTIVATED, never SUSPENDED. The two differ in `schema.prisma`'s own words — SUSPENDED is
 * «e.g. non-payment», DEACTIVATED is «has left the platform» — and her ruling is about an office
 * the operator is taking off the platform. SUSPENDED stays unreachable by any route, which is
 * honest: nothing in this product bills anybody, so there is no act that would set it.
 */
export function statusAfter(act: OrganizationStandingAct): OrgStatus {
  return act === 'DEACTIVATE' ? 'DEACTIVATED' : 'ACTIVE';
}

/**
 * Whether an act is a no-op against the current status.
 *
 * ⚠️ A NO-OP IS REFUSED RATHER THAN SWALLOWED, because the act writes a REASON into an audit
 * trail: silently accepting «deactivate» on an already-deactivated office would put a second
 * reason on the record for something that did not happen, and a reader of that trail would see
 * two deactivations where there was one.
 */
export function actWouldChangeNothing(
  current: OrgStatus,
  act: OrganizationStandingAct,
): boolean {
  return current === statusAfter(act);
}
