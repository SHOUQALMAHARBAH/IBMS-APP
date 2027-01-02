/**
 * THE (maker, checker) PERMISSION PAIRS, MIRRORED FOR THE ROLES SCREEN.
 *
 * ## Why a second copy exists at all
 *
 * `apps/web` does not depend on `apps/api` — the same reason `email-gap-code.test.ts` and
 * `insurance-company-directory-code.test.ts` each carry one — so a value the browser needs from
 * `MAKER_CHECKER_REGISTRY` has to be restated here. What makes that safe is
 * `maker-checker-pair-codes.test.ts`, which reads the api's own registry from source AT TEST TIME
 * and compares: a pair added, removed or re-keyed over there turns this red BY NAME.
 *
 * ## ⛔ What it is for, and what it is NOT for
 *
 * It is for ONE line of prose: owner decision 171 puts «give the whole screen» on the roles screen,
 * and a screen's set can contain both halves of a pair. The line under that control says the two
 * halves still need two people. Nothing here ENFORCES anything.
 *
 * ⛔ So do not reach for this to decide whether an act is allowed. The api decides that, against the
 * registry itself, with a database CHECK constraint behind it — which is the arrangement that
 * survives somebody forgetting to update a mirror.
 *
 * ## ⚠️ Two entries are not what a reader expects, and both are deliberate
 *
 *   * `access-recertification.review` has NO maker permission in the registry (`makerPermission:
 *     null`) — the maker is whoever the cycle is about, not a holder of a code. It is therefore
 *     ABSENT here: a pair with one half cannot put two halves in one role.
 *   * `sanctions.screen` appears as BOTH halves. That is the seventeenth pair (owner decision
 *     167/6): a screening match is raised by a batch, so the proposal and the clearance are two
 *     acts of the same code. It stays, because it is exactly the case the line is about — one
 *     person holding the code can propose and another must approve.
 *   * `needs-assessment.approve` appears as BOTH halves TOO, since owner decision 193 ruling 1 —
 *     the EIGHTEENTH pair. Reviewing and approving a needs assessment are both the manager's act,
 *     and nothing separated them until that ruling. ⚠️ It is a SECOND entry rather than a change
 *     to the `needs-assessment.create → needs-assessment.approve` row above: two registry pairs
 *     share that code couple and de-duplicate to one line here, and this is a different couple.
 */
export const MAKER_CHECKER_PAIR_CODES: readonly (readonly [string, string])[] =
  [
    ['kyc.capture', 'kyc.approve'],
    ['policy.create', 'policy.check'],
    ['endorsement.apply', 'refund.approve'],
    ['retention.dispose.nominate', 'retention.dispose.approve'],
    ['backup-deletion.request', 'backup-deletion.approve'],
    ['uncollected-debt.close.request', 'uncollected-debt.close.approve'],
    ['voucher.cancel.request', 'voucher.cancel.approve'],
    ['carried-premium.pay.request', 'carried-premium.pay.approve'],
    ['claim-money.record', 'claim-money.excess.approve'],
    ['customer.bulk-import', 'policy.check'],
    ['ledger.entry.prepare', 'ledger.entry.approve'],
    ['retention-schedule.update', 'retention-schedule.confirm'],
    ['data-sharing.request', 'data-sharing.approve'],
    ['vendor.update', 'dpa.approve'],
    ['claim.settle.approve', 'claim.settle.second-approve'],
    ['commission-override.raise', 'commission-override.approve'],
    ['recommendation.draft', 'recommendation.approve'],
    ['needs-assessment.create', 'needs-assessment.approve'],
    ['complaint.log', 'complaint.close'],
    ['dsr.handle', 'dsr.close'],
    ['incident.classify', 'incident.classification.co-sign'],
    ['sanctions.screen', 'sanctions.screen'],
    ['needs-assessment.approve', 'needs-assessment.approve'],
  ];
