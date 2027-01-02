/**
 * THE «جديدة» MARK AND WHAT THE NOTIFICATION SAYS — OWNER DECISION 131.
 *
 * «إحنا بنطلّع كل صلاحيات النظام بالمصفوفة وما بنعطي ولا وحدة لحدا؛ الصلاحية الجديدة بتنزل معلَّمة
 * بالأخضر إنها جديدة ويوصل إشعار للأدمن، وهو بيقرر لمين يعطيها وعلى أي دور.»
 *
 * Pure functions and one declared map. No database, no clock — the date and the office's own
 * `createdAt` are PARAMETERS, for the same reason `article-15-d.config.ts` takes its figures:
 * a rule that reads `new Date()` cannot be asked what an office saw last week.
 */

/**
 * Is this code marked «جديدة» for this office?
 *
 * THREE CONDITIONS, and each exists because of something that would otherwise go wrong:
 *
 *   1. the code HAS an arrival date and it is later than the office's own `createdAt`.
 *      Without the second half, an office registered today meets its whole 232-code catalogue
 *      as "new" on its first login, which teaches its administrator to dismiss the mark — and
 *      the mark only works while it is rare.
 *
 *   2. NO role in this office holds it. Granting it to a role is one of the two ways the owner
 *      named to decide («يعطيها لدور»), and it is already recorded as a `RolePermission` row,
 *      so it needs no second record. ⟶ This is also criterion 4, for free: the moment the
 *      administrator grants the code, `grantedHere` goes true and the mark clears — in THIS
 *      office, because `RolePermission` is tenant-scoped.
 *
 *   3. NO dismissal row. The other way she named, «أو يقرّر فيها»: the administrator looked and
 *      chose not to grant it. That is the one state nothing else in the schema can express.
 *
 * ⚠️ `introducedAt` NULL means the code PREDATES the mark, and that is never «new» for anybody.
 */
export function isMarkedNew(input: {
  introducedAt: Date | null;
  officeCreatedAt: Date;
  grantedHere: boolean;
  dismissedHere: boolean;
}): boolean {
  if (input.introducedAt === null) return false;
  if (input.introducedAt.getTime() <= input.officeCreatedAt.getTime()) {
    return false;
  }
  if (input.grantedHere) return false;
  if (input.dismissedHere) return false;
  return true;
}

/**
 * WHAT A CODE CONTROLS — the «تتحكّم في: [الشاشة أو الزر]» slot of decision 133's sentence.
 *
 * ## 🔴 WHY THIS IS A DECLARED MAP AND NOT A DERIVATION AT RUNTIME
 *
 * `scripts/measurements/screen-route-permission-fit.py` already derives route↔permission pairs by
 * reading the controllers, and the nav map in `apps/web/components/app/destinations.ts` already
 * carries screen↔permission. Both are the right sources and NEITHER is readable at runtime: the
 * api cannot read a web source file (the docker image does not contain `apps/web`), and a
 * decorator is not introspectable as a route table without booting Nest.
 *
 * So the map is DECLARED here and CHECKED against those two sources by
 * `new-permission-mark.config.spec.ts`, which re-derives both and fails on any disagreement. That
 * is the same arrangement `permission-catalogue-parity.spec.ts` uses to stop the web fixture
 * drifting from the seed: declared where it is needed, proven against where it is defined.
 *
 * ⚠️ AND IT ONLY COVERS CODES THAT CAN BE MARKED. A code with no `introducedAt` is never shown
 * in this sentence, so an entry for it would be a line nobody reads that still has to be
 * maintained. The spec asserts the map's key set is EXACTLY the dated codes, in both directions.
 *
 * ## THE SCREEN AND THE ROUTE ARE DIFFERENT ANSWERS AND THE DIFFERENCE IS REPORTED, NOT HIDDEN
 *
 * Decision 131 §5 asks for «أيّ شاشة أو زرّ» — which screen or button. Where a screen's nav entry
 * names the code, that IS the answer and `screen` carries its href; the web renders that screen's
 * own already-shipping title, so no Arabic is invented.
 *
 * Where no screen names it, `screen` is null and the notification says the ROUTE instead. That is
 * weaker and it is honest: naming a screen that does not exist would be a guess, and this is the
 * one sentence an administrator reads before deciding who may do something.
 *
 * ⟶ MEASURED 2026-11-14: BOTH codes that can be marked today are route-only. `legal-value.read`
 *   and `legal-value.declare` have no entry in `destinations.ts` at all, because module 1 built
 *   the legal-values API and its screen is not built. So the first two marks this product ever
 *   shows will both say a route. `docs/module-1-new-permission-mark.md` records that by name.
 */
export interface PermissionControls {
  /** The screen's href, when a nav entry names this code. NULL when none does. */
  screen: string | null;
  /** The api routes this code guards, `METHOD /path`. Never empty — a code that guards no route
   *  and no screen controls nothing, and the spec refuses one. */
  routes: readonly string[];
}

export const PERMISSION_CONTROLS: Readonly<Record<string, PermissionControls>> =
  {
    /*
     * ✅ BOTH GAINED THEIR SCREEN ON 2026-12-02 — OWNER DECISION 138, and the note above this
     * pair said this would happen in these words: *«The day `/legal-values` ships, this test fails
     * and the map gains its screen.»* `new-permission-mark.config.spec.ts` failed by name the
     * moment `/office-legal-values` named either code in the nav map, which is the third time a
     * declaration in this repository has died on its own stated condition.
     *
     * ⚠️ ONE SCREEN FOR BOTH, and that is not a shortcut: `/office-legal-values` is gated on an OR
     * of the two, so a holder of EITHER really does open it. The read gets the table; the declare
     * adds «عبّئه الآن» to each unfilled row. Naming the same screen for both is therefore true of
     * both — unlike `provider.organization.deactivate` below, whose controls sit on a screen gated
     * on a DIFFERENT code and which must stay `screen: null` for exactly that reason.
     */
    'legal-value.read': {
      screen: '/office-legal-values',
      routes: ['GET /legal-values', 'GET /legal-values/:code/history'],
    },
    'legal-value.declare': {
      screen: '/office-legal-values',
      routes: ['POST /legal-values'],
    },
    /*
     * 🔴 THE FIRST CODE IN THIS PRODUCT'S LIFE THAT CLOSES A PATH, so this entry is the one the
     * notification was built for.
     *
     * It has no screen of its own, and it is not simply route-only either: what it guards is a
     * BRANCH of `POST /rfqs` — the declaration an employee makes when a request goes to fewer
     * than three insurers with no exemption. The ROUTE is gated on `rfq.create`, a different
     * code, so naming `POST /rfqs` flat would tell an administrator this code guards the whole
     * of quote requesting. It does not: 84.3% of requests never meet it.
     *
     * ⟶ So the route is named WITH its branch, and the spec exempts this entry from the
     *   decorator comparison BY NAME while asserting the branch text instead — a branch is not a
     *   decorator, and comparing it to one would be a category error that the spec would then
     *   have to be weakened to tolerate.
     */
    'declared-act.article-15-d.declare': {
      screen: null,
      routes: ['POST /rfqs (the art. 15/d declaration branch)'],
    },
    /*
     * 🔴 OWNER DECISION 128 — THE SECOND CODE THAT CLOSES A PATH, and the first with a SCREEN.
     *
     * Unlike the two `legal-value.*` codes, this one's screen is built in the same batch, so the
     * notification names a destination rather than falling back to a route. The spec below
     * asserts that from the nav map in both directions: a `screen` here that the nav map does
     * not carry fails, and so does a code the nav map carries with `screen: null`.
     *
     * The route is named TOO. An administrator deciding who may swear this needs to know it is
     * one act on one screen, and the route is what an inspector reading the audit trail sees.
     */
    'license-renewal.declare': {
      screen: '/regulatory-compliance',
      routes: ['POST /broker-license/renewal-declaration'],
    },
    /*
     * 🔴 OWNER DECISION 167/7 — the READING half of the commission-rate window, split out so
     * «الالتزام يرى النسب ولا يغيّرها» could be expressed at all.
     *
     * It has a screen, and the screen was already there: `/commission` renders the table for
     * anybody the ROUTE admits and gates its «add» form separately on the manage code. So an
     * administrator granting this is granting a read of a screen that already exists.
     */
    'commission-rate.read': {
      screen: '/commission',
      routes: [
        'GET /commission/agreements',
        'GET /commission/awaiting-rate',
        'GET /commission/insurers',
      ],
    },
    /*
     * 🔴 OWNER DECISIONS 185 AND 187 — «نقل العميل لموظف آخر», and this entry is the one thing
     * that makes the mark informative rather than an alert about a string.
     *
     * ⚠️ ITS «الشاشة أو الزر» IS A **BUTTON, NOT A SCREEN** — and it is the first entry in this
     * map where that is true. Every other row names a screen the code opens; this code opens
     * nothing. It puts a «نقل العميل» button on three EXISTING record screens, and an
     * administrator told «it controls /customers/[id]» would reasonably conclude the code was
     * needed to OPEN a customer file, which is false and alarming.
     *
     * ⟶ So `screen` is `null` and the ROUTES carry the answer, which is this map's own declared
     *   fallback: *«rendered only when `screen` is null — the route as the api declares it, which
     *   is the honest answer when no screen exists»*. A transfer IS a route and nothing else.
     *
     * ⛔ And the GET is listed beside the POST deliberately: the history read is on the SAME code
     * (measured — BRANCH_DEPARTMENT_MANAGER holds no audit-reading code, so this is the only
     * place that trail is visible), and an administrator deciding who may move a book is also
     * deciding who may read what colleagues wrote about one.
     */
    // A tab inside the customer's file, which is not a navigation entry of its own.
    'customer.disability.manage': {
      screen: null,
      routes: [
        'GET /customers/:id/disability',
        'PUT /customers/:id/disability',
        'POST /customers/:id/disability/report-seen',
        'POST /customers/:id/disability/report',
        'GET /customers/:id/disability/report',
      ],
    },
    // A tab inside the customer's file, and the list of mandates.
    'mandate.read': {
      screen: '/mandates',
      routes: [
        'GET /mandates',
        'GET /mandates/customers/:customerId',
        'GET /mandates/:id/signed-paper',
        'GET /mandate-text',
      ],
    },
    'mandate.request': {
      screen: null,
      routes: [
        'POST /mandates',
        'POST /mandates/signed-papers',
        'POST /mandates/:id/link',
        'POST /mandates/:id/cancellation',
        'POST /mandates/warnings/:id/reason',
      ],
    },
    'mandate.withdraw': {
      screen: null,
      routes: ['POST /mandates/:id/withdrawal'],
    },
    'mandate-text.publish': {
      screen: '/consent-text',
      routes: ['GET /mandate-text', 'POST /mandate-text/versions'],
    },
    'privacy-notice.notify': {
      screen: '/privacy-notices',
      routes: [
        'POST /privacy-notice-deliveries/:noticeId/customers/:customerId/told',
        'GET /privacy-notice-deliveries',
        'GET /privacy-notice-deliveries/:noticeId/customers',
        'POST /privacy-notice-deliveries/:noticeId/send',
      ],
    },
    'customer-import.correct': {
      screen: '/settings/customer-import',
      routes: [
        'GET /imports/customers/batches',
        'GET /imports/customers/batches/:id',
        'GET /imports/customers/batches/:id/rows',
        'GET /imports/customers/batches/:id/refused',
        'GET /imports/customers/rows/:rowId',
        'POST /imports/customers/rows/:rowId/correct',
        'POST /imports/customers/rows/:rowId/drop',
      ],
    },
    'customer.owner.transfer': {
      screen: null,
      routes: [
        'POST /owner-transfers/:kind/:id',
        'GET /owner-transfers/:kind/:id',
      ],
    },
    /*
     * 🔴 OWNER DECISION 167/9 — reading the retention schedule, and the one code this batch
     * GRANTS to a role (the manager's ready-made one), by her explicit single exception.
     *
     * ⚠️ Marked «جديدة» anyway. The mark is about a code being NEW, not about it being
     * ungranted: an administrator opening the matrix after this ships should see that a row
     * appeared, whoever already holds it.
     */
    'retention-schedule.read': {
      screen: '/retention-disposal',
      routes: ['GET /retention-schedule', 'GET /retention-schedule/:id'],
    },
    /*
     * 🔴 WALK FINDING S7 — «إعادة ضبط المصادقة» for somebody who lost their authenticator.
     *
     * ⚠️ AND THE NOTICE IS THE WHOLE DELIVERY MECHANISM HERE, more than for any code before it.
     * The owner's answer is *«كل مكتب يقرّر … أخضر، بلا دور»*, so NOBODY holds it on the day it
     * ships: an office administrator learns the repair exists from this notification and from the
     * «جديدة» mark, or they do not learn it at all — and the gap S7 reported («من فقد تطبيقه لا
     * طريق له») stays open with the fix sitting in the product unreachable.
     */
    'user.mfa.reset': {
      /*
       * 🔴 A ROUTE AND NOT A SCREEN, AND THE GATE IS WHAT SAID SO — in its own words: *«user.mfa.reset
       * now appears in the nav map, so the notification can name a SCREEN instead of a route»*, in
       * the reverse direction. It does NOT appear there: `/settings/users` is gated on
       * `user.manage`, and this code is a second one the pane's reset control asks for on top.
       *
       * ⚠️ WHICH CARRIES A CONSEQUENCE AN OFFICE SHOULD KNOW, and it is recorded for the owner
       * rather than decided here: a role granted `user.mfa.reset` WITHOUT `user.manage` cannot
       * reach the pane the control lives in, so the grant gives them nothing. ⛔ Widening
       * `/settings/users` to admit the reset code alone would put the whole user list in front of a
       * reader the office only meant to let repair a phone — a list widening, which is the owner's
       * call and not an engineer's (decision 170 ruling 1).
       *
       * ⚠️ `screen: null` IS WRITTEN RATHER THAN OMITTED, and the gate asked for it in that
       * direction too: it compares `namedInNav` against `controls.screen !== null`, so an omitted
       * field reads as «there is a screen» by being `undefined`. The absence is DECLARED.
       */
      screen: null,
      routes: ['POST /admin/users/:id/mfa/reset'],
    },
    /*
     * 🔴 OWNER DECISION 168 — «تعطيل» / «إعادة تفعيل» for an office or an insurance company,
     * held by the PLATFORM-OPERATOR role alone (decision 180 ruling 7).
     *
     * ⚠️ AND NO OFFICE ADMINISTRATOR WILL EVER SEE THIS NOTICE, which is right and is worth
     * saying: the code is PLATFORM-scoped, so the office role builder does not offer it and the
     * mark cannot appear in any office. The entry exists because the map must cover every
     * markable code in BOTH directions — the spec compares the two sets — and because the
     * provider's own administrator is an administrator too.
     */
    'provider.organization.deactivate': {
      /*
       * ⛔ NO SCREEN, AND THAT IS THE TRUTHFUL ANSWER RATHER THAN A GAP. The controls live on
       * `/provider-offices`, but that destination is gated on `provider.office-state.read` and
       * NOT on this code — so holding this alone opens nothing. Naming the screen would tell an
       * administrator that granting this gives somebody a page, and it does not.
       *
       * ⚠️ And it must NOT be added to the destination's gate to make the screen name true: a
       * holder of this code alone would then reach a page whose table they cannot load, which is
       * «تطلعله فاضية» — the defect decision 170 exists to stop. The platform operator holds
       * both codes, which is why the control is reachable in practice.
       */
      screen: null,
      routes: [
        'GET /provider/brokerage-offices/:officeId/affected',
        'GET /provider/insurance-companies/:companyId/affected',
        'POST /provider/brokerage-offices/:officeId/deactivate',
        'POST /provider/brokerage-offices/:officeId/reactivate',
        'POST /provider/insurance-companies/:companyId/deactivate',
        'POST /provider/insurance-companies/:companyId/reactivate',
      ],
    },
    /*
     * 🔴 OWNER DECISION 135 — and this one DOES name a screen, which is the contrast with the
     * entry above it worth reading.
     *
     * `/provider-legal-values` is gated on THIS CODE and on nothing else, and all three of its
     * routes carry it too. So holding this code alone really does open that page, with its table
     * and both its controls — which is what makes naming the screen true rather than flattering.
     *
     * ⚠️ IT IS ALSO WHY THE READ CARRIES A WRITE CODE. The controller states the reasoning: the
     * read is of the whole dated history INCLUDING corrected rows, which is the correction
     * screen's own working set. An office reads instrument figures through `legal-value.read` on
     * `GET /legal-values`, which answers in-force rows only.
     */
    'provider.legal-value.declare': {
      screen: '/provider-legal-values',
      routes: [
        'GET /legal-values/instrument',
        'POST /legal-values/instrument',
        'POST /legal-values/instrument/:id/correction',
      ],
    },
    /*
     * 🔴 OWNER DECISION 189 RULING 4 — AND THIS IS THE ONE ENTRY WHOSE NOTIFICATION UNBLOCKS A
     * WORKFLOW RATHER THAN ANNOUNCING A CONTROL.
     *
     * Until an office grants this, no consent can be recorded at any touchpoint, because there is
     * no published text to show. 82 consent rows exist (measured), so the office was already
     * running that workflow — and the bell plus the «جديدة» mark are the only way an administrator
     * learns which control ends the stoppage. Decision 173's rows 28 and 29 are what the staff and
     * the administrator read in the meantime.
     *
     * ⚠️ THE SCREEN IS `/consent-text` AND IT IS REACHABLE BY THE READER. The href on a §2.1
     * notification had to be HOME because `/provider-legal-values` carries a PLATFORM code no
     * office role holds — every recipient would have pressed it and been refused. Here the
     * destination is gated on `consent.manage`, which the capture roles hold, and an administrator
     * granted this code holds it too; the screen's EDITOR is what the publish code gates. So the
     * link goes where the work is.
     */
    'consent-text.publish': {
      screen: '/consent-text',
      /*
       * ⚠️ THE READ IS HERE TOO SINCE OWNER DECISION 199 RULING 2, ITEM 9. `GET /consent-text` is
       * an ANY-OF on `consent.manage` OR this code, because decision 196 granted this one to the
       * office administrator — a role that does not hold `consent.manage` — and the reader who
       * can PUBLISH the office's consent text was being refused the read of it.
       *
       * ⛔ Both routes are listed because this file's own claim is DERIVED rather than authored:
       * its spec reads every controller and fails when a declared list disagrees with the
       * decorators, which is exactly how this row was caught.
       */
      routes: ['GET /consent-text', 'POST /consent-text'],
    },
    /*
     * 🔴 OWNER DECISION 200 RULING 1 — THE OFFICE'S OWN WEEKLY REST DAYS, message 73 row 9.
     *
     * *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*. Granted to no role, so the «جديدة» mark and the
     * bell are the whole of how an administrator learns the control exists — which is what makes a
     * no-roles grant safe rather than a capability nobody can find.
     *
     * ⚠️ AND THE SCREEN IS REACHABLE BY THE READER, which is the trap `provider.legal-value.declare`
     * records: `/settings/working-calendar` is gated on `sla.policy.read`, held by five roles, so
     * an administrator pressing this link arrives at the week in force rather than at a refusal.
     * The DECLARE control on it is what this code opens.
     *
     * ⛔ ONLY THE POST IS LISTED. The GET carries `sla.policy.read` and is not this code's — a
     * route list that claimed it would be a claim about what the code opens, and this file's spec
     * reads the decorators and would say so.
     */
    /*
     * 🔴 MODULE 5, OWNER DECISION 211 — THE OFFICE'S AGREEMENT WITH AN INSURER, read and manage.
     *
     * Granted to no role in any real office (her answer 6), so the «جديدة» mark and the bell are
     * the whole of how an administrator learns the two codes exist.
     *
     * ⚠️ THE SCREEN IS `/insurers` AND THE HOLDER CAN OPEN IT: the nav entry and `GET /insurers`
     * both admit these codes beside `insurer.read`, so the link lands on the list of companies —
     * each of whose files carries the agreement as its fourth tab — rather than on a refusal.
     * That is the trap `provider.legal-value.declare` records, avoided the same way.
     *
     * Each code lists every route whose decorator names it, because this list is DERIVED: the
     * spec reads the decorators and refuses a list that disagrees with them.
     */
    /*
     * 2026-12-24, the module's last part (owner decisions 215 and 217): the signed copy's
     * download and the list's «موقوفة» mark for either code; suspending, lifting and attaching
     * the signed copy for the manage code alone. No new code — these are more routes under the
     * same two.
     */
    'insurer-agreement.read': {
      screen: '/insurers',
      routes: [
        'GET /insurers',
        'GET /insurers/:id',
        'GET /insurers/:insurerId/agreement',
        'GET /insurers/:insurerId/agreement/rows/:rowId/signed-copy',
        'GET /insurer-agreements/suspended',
      ],
    },
    'insurer-agreement.manage': {
      screen: '/insurers',
      routes: [
        'GET /insurers',
        'GET /insurers/:id',
        'GET /insurers/:insurerId/agreement',
        'POST /insurers/:insurerId/agreement',
        'POST /insurers/:insurerId/agreement/suspend',
        'POST /insurers/:insurerId/agreement/lift-suspension',
        'POST /insurers/:insurerId/agreement/signed-copy',
        'GET /insurers/:insurerId/agreement/rows/:rowId/signed-copy',
        'GET /insurer-agreements/suspended',
      ],
    },
    /*
     * MODULE 6 (2026-12-24) — five codes, each with the screen its holder can open: the nav
     * entry of each screen admits the code, so the link lands on the screen and not a refusal.
     */
    'data-transfer.read': {
      screen: '/data-transfers',
      routes: ['GET /data-transfers'],
    },
    'insurance-application.read': {
      screen: '/insurance-applications',
      routes: [
        'GET /insurance-applications',
        'GET /insurance-applications/choice',
        'GET /quotation-letters',
        'GET /quotation-letters/:id/file',
      ],
    },
    'insurance-application.manage': {
      screen: '/insurance-applications',
      routes: [
        'GET /insurance-applications',
        'GET /insurance-applications/choice',
        'POST /insurance-applications',
        'POST /insurance-applications/:id/responses',
        // Module 19 part 0 item 5 — the two corrections, held by the same code.
        'POST /insurance-applications/:id/receipt-date-corrections',
        'POST /insurance-applications/:id/responses/:responseId/withdrawals',
        'GET /quotation-letters',
        'POST /quotation-letters',
        'GET /quotation-letters/:id/file',
      ],
    },
    // CLOSING STAGE 1 — the application forms the office fills with its customers.
    'office-application.read': {
      screen: '/insurance-applications',
      routes: [
        'GET /application-forms',
        'GET /application-forms/choices',
        'GET /application-forms/:id',
        'POST /application-forms/:id/attachments/:answerId/open',
        'POST /application-forms/:id/signed/open',
        'POST /application-forms/:id/open',
        'POST /application-forms/:id/print',
      ],
    },
    'office-application.fill': {
      screen: '/insurance-applications',
      routes: [
        'GET /application-forms',
        'GET /application-forms/choices',
        'GET /application-forms/:id',
        'POST /application-forms/:id/attachments/:answerId/open',
        'POST /application-forms/:id/signed/open',
        'POST /application-forms/:id/open',
        'POST /application-forms/:id/print',
        'POST /application-forms',
        // The empty paper of the form he is about to fill.
        'GET /office-forms/versions/:versionId/blank',
        'PUT /application-forms/:id/answers',
        'POST /application-forms/:id/attachments',
        'DELETE /application-forms/:id/attachments/:answerId',
        'POST /application-forms/:id/complete',
        'POST /application-forms/:id/reopen',
        'POST /application-forms/:id/signed',
        'POST /application-forms/:id/cancel',
        'POST /application-forms/:id/share',
        'GET /insurers/search',
        // A paper of the form, and its signed copy.
        'POST /papers',
        'GET /papers/unsaved',
        'DELETE /papers/:id',
      ],
    },
    'cover-note.read': {
      screen: '/insurance-applications',
      routes: ['GET /cover-notes', 'GET /cover-notes/:id/file'],
    },
    'cover-note.manage': {
      screen: '/insurance-applications',
      routes: [
        'GET /cover-notes',
        'POST /cover-notes',
        'GET /cover-notes/:id/file',
      ],
    },
    /* MODULE 10 (2026-12-25) — six codes for following a claim; the demo offices only.
       Four act on the claim's own record, which `claim.read` opens — so they name a route and no
       screen; the two the nav map names open the office's claim settings. */
    'claim.decision.record': {
      screen: null,
      routes: ['GET /mandates/standing', 'POST /claims/:id/company-decisions'],
    },
    'claim.customer.inform': {
      screen: null,
      routes: ['POST /claims/:id/customer-notices'],
    },
    // Module 13 — customers moving between brokers, co-brokerage, and the contracts served
    // after the licence stops.
    'broker-move.read': {
      screen: '/broker-moves',
      routes: ['GET /broker-moves', 'GET /broker-moves/papers/:documentId'],
    },
    'broker-move.manage': {
      screen: '/broker-moves',
      routes: [
        'GET /broker-moves',
        'GET /broker-moves/papers/:documentId',
        'POST /broker-moves/arrivals',
        'PATCH /broker-moves/arrivals/:id/company',
        'POST /broker-moves/held-policies',
        'POST /broker-moves/departures',
        'POST /broker-moves/appointments',
      ],
    },
    'co-brokerage.read': {
      screen: '/co-brokerage',
      routes: [
        'GET /co-brokerage-agreements',
        'GET /co-brokerage-agreements/papers/:documentId',
        'GET /co-brokerage-agreements/papers/unattached',
        'GET /partner-shares/policies/:policyId',
      ],
    },
    'co-brokerage.manage': {
      screen: '/co-brokerage',
      routes: [
        'GET /co-brokerage-agreements',
        'GET /co-brokerage-agreements/:agreementId/policies',
        'GET /co-brokerage-agreements/papers/:documentId',
        'GET /co-brokerage-agreements/papers/unattached',
        'GET /partner-shares/policies/:policyId',
        'PATCH /co-brokerage-agreements/:id',
        'POST /co-brokerage-agreements',
        'POST /co-brokerage-agreements/:agreementId/policies',
        'POST /co-brokerage-agreements/:agreementId/policies/:splitId/withdraw',
        'POST /co-brokerage-agreements/papers',
      ],
    },
    'license.wind-down.read': {
      screen: '/license-wind-down',
      routes: [
        'GET /license-wind-down',
        'GET /license-wind-down/papers/:documentId',
      ],
    },
    'license.wind-down.manage': {
      screen: '/license-wind-down',
      routes: [
        'GET /license-wind-down',
        'GET /license-wind-down/papers/:documentId',
        'POST /license-wind-down/:policyId/arrangements',
      ],
    },
    // Module 15 parts 0–2. `aml.alert.close` is the half of the old monitoring code that
    // closes an alert; whoever held the old code holds both halves (the migration copied the
    // grant), and a new holder is the office's choice.
    'aml.alert.close': {
      screen: null,
      routes: ['POST /transaction-monitoring-alerts/:id/close'],
    },
    'watchlist.national.import': {
      screen: '/watchlist-national',
      routes: [
        'GET /watchlist-national/imports',
        'POST /watchlist-national/imports',
        'GET /watchlist-national/imports/:id',
        'POST /watchlist-national/imports/:id/publish',
        'POST /watchlist-national/imports/:id/reject',
        'GET /screening-list-age',
      ],
    },
    'screening.list-age.manage': {
      screen: '/watchlist-national',
      routes: ['GET /screening-list-age', 'PATCH /screening-list-age'],
    },
    'customer.pep.declare': {
      screen: null,
      routes: ['GET /pep-declarations', 'POST /pep-declarations'],
    },
    'risk-rating.review': {
      screen: null,
      routes: ['GET /risk-rating-reviews', 'POST /risk-rating-reviews'],
    },
    // Module 15 part 3 — the notification officer and his deputy, the yearly risk assessment,
    // and the suspicion register. ⛔ `POST /suspicion-reports` is under NO code (art. 16/أ: any
    // employee reports), so it is named by none of these.
    // MODULE 12 — complaints, training and what the Central Bank is given.
    'complaint.mechanism.manage': {
      screen: '/complaints',
      routes: [
        'GET /complaint-mechanism',
        'GET /complaint-mechanism/page',
        'PUT /complaint-mechanism/contact',
      ],
    },
    'training.read': {
      screen: '/training',
      routes: ['GET /training', 'GET /training/courses/:id/certificate'],
    },
    'regulator-submission.read': {
      screen: '/regulator-returns',
      routes: [
        'GET /regulator-submissions',
        'GET /regulator-submissions/idle-lines',
        'GET /regulator-submissions/:id/paper',
      ],
    },
    'regulator-submission.manage': {
      screen: '/regulator-returns',
      routes: [
        'GET /regulator-submissions',
        'GET /regulator-submissions/idle-lines',
        'POST /regulator-submissions',
        'PUT /regulator-submissions/year-end',
        'GET /regulator-submissions/:id/paper',
      ],
    },
    'brokerage-statement.read': {
      screen: '/regulator-returns',
      routes: [
        'GET /brokerage-statement',
        'GET /brokerage-statement/records',
        'GET /brokerage-statement/file',
        'GET /brokerage-statement/concentration',
      ],
    },
    'brokerage-statement.manage': {
      screen: '/regulator-returns',
      routes: [
        'GET /brokerage-statement',
        'GET /brokerage-statement/records',
        'GET /brokerage-statement/file',
        'GET /brokerage-statement/concentration',
        'POST /brokerage-statement/concentration-reasons',
        'PUT /brokerage-statement/concentration-threshold',
      ],
    },
    'insurer-violation.read': {
      screen: '/regulator-returns',
      routes: ['GET /insurer-violations', 'GET /insurer-violations/:id/paper'],
    },
    'insurer-violation.manage': {
      screen: '/regulator-returns',
      routes: [
        'GET /insurer-violations',
        'GET /insurer-violations/insurers',
        'POST /insurer-violations',
        'POST /insurer-violations/:id/report',
        'GET /insurer-violations/:id/paper',
      ],
    },
    'regulator-correspondence.record': {
      screen: '/regulator-correspondence',
      routes: ['POST /regulator-correspondence'],
    },
    'regulator-correspondence.read': {
      screen: '/regulator-correspondence',
      routes: [
        'GET /regulator-correspondence',
        'GET /regulator-correspondence/:id/paper',
      ],
    },
    'audit.daily-report.read': {
      screen: '/daily-activity-report',
      routes: ['GET /daily-activity-report'],
    },
    'customer-fee.record': {
      screen: null,
      routes: [
        'GET /commission/customer-fees',
        'GET /money-settings/declarations/:kind',
        'POST /commission/customer-fees',
      ],
    },
    'opening-balance.record': {
      screen: null,
      routes: ['GET /insurers/search', 'POST /opening-balances'],
    },
    'invoice.cancel': {
      screen: null,
      routes: ['POST /invoices/:id/cancellation'],
    },
    // MODULE 16 — staff: the employee's file, vacancies, the data-protection officer, leaving.
    'job-title.manage': {
      screen: '/settings/job-titles',
      routes: [
        'GET /job-titles',
        'POST /job-titles',
        'PATCH /job-titles/:id',
        'POST /job-titles/:id/retirement',
        'POST /job-titles/:id/return',
      ],
    },
    'employee.fitness.read': {
      screen: null,
      routes: [
        'GET /employees/:id/fitness',
        'GET /employees/:id/fitness/papers/:documentId',
      ],
    },
    'employee.fitness.manage': {
      screen: null,
      routes: [
        'PATCH /employees/:id/fitness/standing',
        'POST /employees/:id/fitness/papers',
        'POST /employees/:id/fitness/qualifications',
        'POST /employees/:id/fitness/experiences',
        'POST /employees/:id/fitness/exams',
        'POST /employees/:id/fitness/declarations',
        'POST /employees/:id/fitness/entry-papers',
        'POST /employees/:id/fitness/withdrawals',
      ],
    },
    'office-vacancy.read': {
      screen: '/office-staff',
      routes: [
        'GET /office-staff',
        'GET /office-vacancies/:id/papers/:documentId',
      ],
    },
    'office-vacancy.manage': {
      screen: null,
      routes: [
        'POST /office-vacancies',
        'POST /office-vacancies/papers',
        'POST /office-vacancies/:id/substitute',
        'POST /office-vacancies/:id/central-bank-notice',
        'POST /office-vacancies/:id/extension',
        'POST /office-vacancies/:id/filling',
        'POST /office-vacancies/:id/withdrawal',
      ],
    },
    'declared-act.staff-vacancy.declare': {
      screen: null,
      routes: [
        'GET /office-vacancies/declarations/window',
        'POST /office-vacancies/declarations',
      ],
    },
    'declared-act.two-types.declare': {
      screen: null,
      routes: ['POST /employees/:id/cbj-approval/branches/declared'],
    },
    'dpo-officer.read': {
      screen: '/office-staff',
      routes: [
        'GET /data-protection-officers',
        'GET /data-protection-officers/:id/papers/:documentId',
      ],
    },
    'dpo-officer.manage': {
      screen: null,
      routes: [
        'POST /data-protection-officers',
        'GET /data-protection-officers/accounts',
        'POST /data-protection-officers/papers',
        'PATCH /data-protection-officers/:id',
        'POST /data-protection-officers/:id/conditions',
        'POST /data-protection-officers/:id/ending',
      ],
    },
    'employee.hand-over': {
      screen: null,
      routes: [
        'GET /employees/:id/leaving',
        'POST /employees/:id/leaving/hand-over',
      ],
    },
    'aml.program.read': {
      screen: '/aml-program',
      routes: [
        'GET /aml-program/instruction-figures',
        'GET /aml-program/officers',
        'GET /aml-program/officers/:id/paper',
        'GET /aml-program/assessments',
        'GET /aml-program/assessments/:id/paper',
      ],
    },
    'aml.program.manage': {
      screen: '/aml-program',
      routes: [
        'GET /aml-program/instruction-figures',
        'GET /aml-program/officers',
        'GET /aml-program/assignable-users',
        'POST /aml-program/officers',
        'PATCH /aml-program/officers/:id',
        'GET /aml-program/officers/:id/paper',
        'GET /aml-program/assessments',
        'POST /aml-program/assessments',
        'PATCH /aml-program/assessments/:id',
        'GET /aml-program/assessments/:id/paper',
      ],
    },
    /*
     * ⚠️ NO SCREEN, ON PURPOSE. `/suspicion-reports` is in the menu for EVERY employee of a
     * brokerage office (reporting is everybody's duty, art. 16/أ), so the menu names no code for
     * it — and the rule below this map is «a screen exactly when the nav map names the code».
     * The notification therefore names the routes this code opens.
     */
    'suspicion.manage': {
      screen: null,
      routes: [
        'GET /suspicion-reports',
        'GET /suspicion-reports/:id',
        'POST /suspicion-reports/:id/decision',
        'POST /suspicion-reports/:id/unit-notice',
        'GET /suspicion-reports/:id/unit-form',
      ],
    },
    'claim.reassign': {
      screen: '/settings/claims',
      routes: [
        'POST /claims/:id/responsible',
        'GET /claim-settings/assignable-users',
        'GET /claim-settings/open-claim-holders',
        'POST /claim-settings/hand-over',
      ],
    },
    'claim.medical-document.read': {
      screen: null,
      routes: ['GET /claims/:id/papers/:paperId/file'],
    },
    'claim.required-papers.manage': {
      screen: '/settings/claims',
      routes: [
        'GET /claim-settings/required-papers',
        'POST /claim-settings/required-papers',
        'DELETE /claim-settings/required-papers/:id',
      ],
    },
    'claim.adjuster.record': {
      screen: null,
      routes: ['PUT /claims/:id/adjuster'],
    },
    'gate.request.read': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'GET /company-gate/requests/:id/issuance',
        'GET /company-gate/documents/:id/file',
      ],
    },
    'gate.request.handle': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'POST /company-gate/requests/:id/move',
        'POST /company-gate/requests/:id/information-requests',
        'POST /company-gate/requests/:id/notes',
        'GET /company-gate/documents/:id/file',
      ],
    },
    'gate.quotation.prepare': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'GET /company-gate/pricing-mode',
        'POST /company-gate/requests/:id/quotation-drafts',
        'POST /company-gate/requests/:id/extend',
        'PATCH /company-gate/quotation-drafts/:draftId',
        'POST /company-gate/quotation-drafts/:draftId/submit',
      ],
    },
    'gate.quotation.approve': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'GET /company-gate/pricing-mode',
        'POST /company-gate/quotation-drafts/:draftId/approve',
        'POST /company-gate/quotation-drafts/:draftId/return',
      ],
    },
    'gate.application.handle': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'POST /company-gate/applications/:id/open',
        'POST /company-gate/applications/:id/respond',
      ],
    },
    'gate.figures.read': {
      screen: '/company-gate',
      routes: ['GET /company-gate/figures', 'GET /company-gate/policy-figures'],
    },
    'gate.pricing-mode.declare': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/pricing-mode',
        'POST /company-gate/pricing-mode',
        'GET /company-gate/change-mode',
        'POST /company-gate/change-mode',
      ],
    },
    'gate.policy.issue': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/documents/:id/file',
        'GET /company-gate/requests',
        'GET /company-gate/requests/:id',
        'GET /company-gate/requests/:id/issuance',
        'POST /company-gate/requests/:id/issuance/start',
        'PUT /company-gate/requests/:id/issuance/draft',
        'POST /company-gate/requests/:id/issuance/issue',
        'POST /company-gate/policies/:id/send-again',
        'POST /company-gate/changes/:id/answer',
        'POST /company-gate/policies/:id/change-notices',
        'GET /company-gate/change-drafts',
        'POST /company-gate/change-drafts/:id/confirmation',
        'POST /company-gate/change-drafts/:id/return',
        'POST /company-gate/change-drafts/:id/seen',
        'GET /company-gate/change-mode',
        'GET /company-gate/policies',
        'POST /papers',
        'GET /papers/unsaved',
        'DELETE /papers/:id',
      ],
    },
    // It opens a button on the portal, not the portal itself: `gate.request.read` does that.
    'gate.medical-document.read': {
      screen: null,
      routes: [
        'GET /company-gate/documents/:id/file (the medical paper branch)',
      ],
    },
    'gate.renewal-notice.send': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/policies',
        'POST /company-gate/policies/:id/renewal-notices',
      ],
    },
    'gate.receivable.record': {
      screen: '/company-gate',
      routes: [
        'GET /company-gate/policies',
        'GET /company-gate/transfers',
        'POST /company-gate/transfers/:id/answer',
        'POST /company-gate/policies/:id/receipts',
        'POST /company-gate/receipts/:id/withdrawal',
      ],
    },
    'gate.company-profile.manage': {
      screen: '/company-gate',
      routes: ['GET /company-gate/card', 'PUT /company-gate/card'],
    },
    'backup-deletion.request': {
      screen: '/office-records',
      routes: ['GET /backup-deletions', 'POST /backup-deletions'],
    },
    'backup-deletion.approve': {
      screen: '/office-records',
      routes: ['GET /backup-deletions', 'POST /backup-deletions/:id/decision'],
    },
    'dpia-assessment.read': {
      screen: '/dpia-assessments',
      routes: [
        'GET /dpia-assessments',
        'GET /dpia-assessments/official-form',
        'GET /dpia-assessments/:id',
        'GET /dpia-assessments/:id/sheet',
        'GET /dpia-assessments/:id/officer-paper',
      ],
    },
    'dpia-assessment.manage': {
      screen: '/dpia-assessments',
      routes: [
        'GET /dpia-assessments',
        'GET /dpia-assessments/official-form',
        'GET /dpia-assessments/:id',
        'GET /dpia-assessments/:id/sheet',
        'GET /dpia-assessments/:id/officer-paper',
        'POST /dpia-assessments',
        'PATCH /dpia-assessments/:id',
        'POST /dpia-assessments/:id/complete',
        'POST /dpia-assessments/:id/copy',
      ],
    },
    'dpia-assessment.sign': {
      screen: '/dpia-assessments',
      routes: [
        'GET /dpia-assessments',
        'GET /dpia-assessments/official-form',
        'GET /dpia-assessments/:id',
        'GET /dpia-assessments/:id/sheet',
        'GET /dpia-assessments/:id/officer-paper',
        'POST /dpia-assessments/:id/signatures',
        'POST /dpia-assessments/:id/officer-paper',
        'DELETE /papers/:id',
        'GET /papers/unsaved',
        'POST /papers',
      ],
    },
    'office-data.export': {
      screen: '/settings/office-copy',
      routes: [
        'GET /office-data-exports',
        'POST /office-data-exports',
        'PATCH /office-data-exports/settings',
        'GET /office-data-exports/:id/parts/:partId',
      ],
    },
    // MODULE 17 — three codes for what the customer receives.
    'customer-statement.prepare': {
      screen: '/customer-statements',
      routes: [
        'GET /customer-statements',
        'POST /customer-statements',
        'GET /customer-statements/:id',
        'GET /customer-statements/:id/file',
        'POST /customer-statements/:id/send',
        'POST /customer-statements/:id/hand-overs',
        'POST /customer-statements/customers/:customerId/email-consent',
        'POST /customer-statements/customers/:customerId/email-consent/withdrawal',
      ],
    },
    'customer-message.read': {
      screen: '/customer-messages',
      routes: ['GET /customer-messages'],
    },
    'customer-statement.schedule.manage': {
      screen: '/customer-statements',
      routes: [
        'GET /customer-statements/schedule',
        'PUT /customer-statements/schedule',
      ],
    },
    // MODULE 18 — three codes for renewal.
    'renewal.window.manage': {
      screen: '/settings/renewal',
      routes: [
        'GET /renewal-settings',
        'PUT /renewal-settings/lines/:insuranceLineId',
        'DELETE /renewal-settings/lines/:insuranceLineId',
      ],
    },
    'renewal.notice.record': {
      screen: '/renewal-cases',
      routes: [
        'GET /renewal-cases/work',
        'GET /renewal-cases/:id',
        'POST /renewal-cases/:id/insurer-notices',
        'GET /policies/:policyId/end-notices',
        'POST /policies/:policyId/end-notices',
        'GET /policies/:policyId/end-notices/message',
        'POST /policies/:policyId/end-notices/send',
        'DELETE /papers/:id',
        'GET /papers/unsaved',
        'POST /papers',
      ],
    },
    'renewal.rate.read': {
      screen: '/renewal-rate',
      routes: ['GET /renewal-cases/rate'],
    },
    // MODULE 8 — nine codes for the money that is not the office's.
    'trust-account.read': {
      screen: '/trust-account',
      routes: [
        'GET /trust-account',
        'GET /trust-account/ledger',
        'GET /trust-account/ledger/party',
        'GET /trust-account/statements',
        'GET /trust-account/statements/:id',
        'GET /trust-account/statements/:id/file',
        'GET /trust-account/vouchers',
      ],
    },
    'trust-account.manage': {
      screen: '/trust-account',
      routes: [
        'GET /insurers/search',
        'GET /money-settings/payment-means',
        'POST /trust-account/accounts',
        'POST /trust-account/accounts/:id/closing',
        'POST /trust-account/accounts/:id/statements',
        'POST /trust-account/currency-exchanges',
        'POST /trust-account/other-movements',
        'POST /trust-account/statement-lines/:id/match',
        'POST /trust-account/statements/:id/matching',
        'POST /trust-account/statements/preview',
      ],
    },
    'money-settings.manage': {
      screen: '/settings/money',
      routes: [
        'GET /money-settings/barred-kinds',
        'GET /money-settings/payment-means',
        'PATCH /money-settings/barred-kinds/:id',
        'POST /money-settings/barred-kinds',
        'PUT /money-settings/payment-means/:code',
      ],
    },
    'cheque.record': {
      screen: '/cheques',
      routes: [
        'GET /insurers/search',
        'DELETE /papers/:id',
        'GET /cheques',
        'GET /cheques/:id/picture',
        'GET /cheques/instalments',
        'GET /money-settings/declarations/:kind',
        'GET /money-settings/payment-means',
        'GET /papers/unsaved',
        'POST /cheques',
        'POST /cheques/:id/steps',
        'POST /papers',
      ],
    },
    'claim-money.record': {
      screen: '/refunds',
      routes: [
        'DELETE /papers/:id',
        'GET /claim-money',
        'GET /claim-money/:claimId/proof',
        'GET /money-settings/payment-means',
        'GET /papers/unsaved',
        'POST /claim-money/:claimId/direct',
        'POST /claim-money/:claimId/hand-over',
        'POST /claim-money/:claimId/receipt',
        'POST /papers',
      ],
    },
    // CLOSING STAGE 1 — the office's forms.
    'office-form.manage': {
      screen: '/settings/forms',
      routes: [
        'DELETE /office-forms/versions/:versionId',
        'GET /office-forms',
        'GET /office-forms/:id',
        'GET /office-forms/grade',
        'GET /office-forms/uses',
        'GET /office-forms/versions/:versionId',
        'GET /office-forms/versions/:versionId/blank',
        'GET /office-forms/versions/:versionId/file',
        'GET /office-forms/versions/:versionId/page',
        'PATCH /office-forms/:id',
        'POST /office-forms/:id/versions',
        'POST /office-forms/built',
        'POST /office-forms/upload',
        'POST /office-forms/versions/:versionId/activate',
        'PUT /office-forms/uses',
        'PUT /office-forms/versions/:versionId',
      ],
    },
    // CLOSING 1.
    'needs-questionnaire.manage': {
      screen: '/settings/needs-questionnaire',
      routes: [
        'GET /needs-questionnaires/:kind',
        'GET /needs-questionnaires/versions/:id',
        'POST /needs-questionnaires/:kind/versions',
      ],
    },
    // CLOSING 1.
    'carried-premium.pay.request': {
      screen: '/unpaid-premiums',
      routes: [
        'GET /money-settings/payment-means',
        'GET /unpaid-premiums',
        'POST /unpaid-premiums/:instalmentId/insurer-payments',
        'POST /unpaid-premiums/insurer-payments/:id/payment',
      ],
    },
    // CLOSING 1.
    'carried-premium.pay.approve': {
      screen: '/unpaid-premiums',
      routes: [
        'GET /unpaid-premiums',
        'POST /unpaid-premiums/insurer-payments/:id/decision',
      ],
    },
    // MODULE 13 part 2 — another broker's share of a commission.
    'partner-share.read': {
      screen: '/partner-shares',
      routes: [
        'GET /partner-shares',
        'GET /partner-shares/partners/:partnerId',
        'GET /partner-shares/partners/:partnerId/file',
        'GET /partner-shares/payments/:paymentId/invoice/file',
        'GET /partner-shares/policies/:policyId',
      ],
    },
    'partner-share.pay': {
      screen: '/partner-shares',
      routes: [
        'GET /partner-shares',
        'GET /partner-shares/partners/:partnerId',
        'GET /partner-shares/partners/:partnerId/file',
        'GET /partner-shares/payments/:paymentId/invoice/file',
        'GET /partner-shares/policies/:policyId',
        'POST /partner-shares/partners/:partnerId/given-back',
        'POST /partner-shares/partners/:partnerId/payments',
        'POST /partner-shares/payments/:paymentId/invoice',
        'PUT /partner-shares/partners/:partnerId/tax-number',
      ],
    },
    // CLOSING STAGE 1, part 3 — the privacy rounds, temporary permissions, requests for access.
    'privacy-round.record': {
      screen: '/privacy-rounds',
      routes: [
        'GET /access-recertification/cycles',
        'GET /application-forms/:id',
        'GET /privacy-rounds',
        'GET /privacy-rounds/history',
        'GET /privacy-rounds/samples',
        'POST /access-recertification/cycles/:id/close',
        'POST /application-forms/:id/signed/open',
        'POST /privacy-rounds',
        'POST /privacy-rounds/samples',
        'POST /privacy-rounds/samples/items/:id/check',
      ],
    },
    'access.temporary.grant': {
      screen: '/access-requests',
      routes: [
        'GET /temporary-permissions',
        'GET /temporary-permissions/choices',
        'GET /temporary-permissions/choices/:userId',
        'POST /temporary-permissions',
        'POST /temporary-permissions/:id/end',
      ],
    },
    'access.request': {
      screen: '/access-requests',
      routes: [
        'GET /access-requests',
        'GET /access-requests/choices',
        'GET /access-requests/staff-changes',
        'POST /access-requests',
      ],
    },
    'voucher.cancel.request': {
      screen: '/trust-account',
      routes: [
        'GET /trust-account/voucher-cancellations',
        'GET /trust-account/vouchers',
        'POST /trust-account/vouchers/:id/cancellation',
      ],
    },
    'voucher.cancel.approve': {
      screen: '/trust-account',
      routes: [
        'GET /trust-account/voucher-cancellations',
        'POST /trust-account/voucher-cancellations/:id/decision',
      ],
    },
    'ledger.read': {
      screen: '/ledger',
      routes: [
        'GET /ledger/accounts',
        'GET /ledger/accounts/:id/file',
        'GET /ledger/accounts/:id/lines',
        'GET /ledger/entries',
        'GET /ledger/entries/:id',
        'GET /ledger/insurers',
        'GET /ledger/insurers/:id/statement',
        'GET /ledger/insurers/:id/statement/file',
        'GET /ledger/net-equity',
        'GET /ledger/periods',
        'GET /ledger/reports/balance-sheet',
        'GET /ledger/reports/file',
        'GET /ledger/reports/income-statement',
        'GET /ledger/reports/trial-balance',
        'GET /ledger/rules',
        'GET /ledger/waiting',
      ],
    },
    'ledger.accounts.manage': {
      screen: '/ledger/setup',
      routes: [
        'DELETE /ledger/accounts/:id',
        'DELETE /ledger/years/:id',
        'GET /ledger/accounts',
        'GET /ledger/accounts/template',
        'GET /ledger/periods',
        'GET /ledger/rules',
        'POST /ledger/accounts',
        'POST /ledger/accounts/:id/restore',
        'POST /ledger/accounts/:id/retire',
        'POST /ledger/accounts/import',
        'POST /ledger/years',
        'PUT /ledger/accounts/:id',
        'PUT /ledger/rules/:eventKind/:part',
      ],
    },
    'ledger.entry.prepare': {
      screen: '/ledger',
      routes: [
        'GET /ledger/accounts',
        'GET /ledger/opening/template',
        'GET /ledger/requests',
        'POST /ledger/entries/:id/reversal',
        'POST /ledger/opening',
        'POST /ledger/requests',
      ],
    },
    'ledger.entry.approve': {
      screen: '/ledger',
      routes: ['GET /ledger/requests', 'POST /ledger/requests/:id/decision'],
    },
    'ledger.period.close': {
      screen: '/ledger/setup',
      routes: [
        'GET /ledger/accounts',
        'GET /ledger/periods',
        'POST /ledger/periods/close',
        'POST /ledger/periods/reopen',
        'POST /ledger/required-capital',
        'POST /ledger/years/:id/close',
      ],
    },
    'ledger.period.reopen': {
      screen: '/ledger/setup',
      routes: [
        'GET /ledger/periods',
        'GET /ledger/requests',
        'POST /ledger/periods/reopen',
        'POST /ledger/requests/:id/decision',
      ],
    },
    'uncollected-debt.close.request': {
      screen: '/unpaid-premiums',
      routes: [
        'GET /unpaid-premiums',
        'GET /unpaid-premiums/:instalmentId/papers/:documentId',
        'POST /unpaid-premiums/:instalmentId/closures',
      ],
    },
    'uncollected-debt.close.approve': {
      screen: '/unpaid-premiums',
      routes: [
        'GET /unpaid-premiums',
        'GET /unpaid-premiums/:instalmentId/papers/:documentId',
        'POST /unpaid-premiums/closures/:id/decision',
      ],
    },
    'declared-act.barred-premium.declare': {
      screen: null,
      routes: ['GET /money-settings/declarations/:kind'],
    },
    'declared-act.unpaid-premium.declare': {
      screen: null,
      routes: [
        'GET /money-settings/declarations/:kind',
        'POST /unpaid-premiums/:instalmentId/carrying',
      ],
    },
    'field-grade.read': {
      screen: '/field-grades',
      routes: ['GET /field-grades', 'GET /field-grades/file'],
    },
    'privacy-report.issue': {
      screen: '/privacy-report',
      routes: [
        'GET /privacy-report',
        'POST /privacy-report',
        'GET /privacy-report/:id',
        'GET /privacy-report/:id/file',
      ],
    },
    'office-standard.read': {
      screen: '/office-standards',
      routes: [
        'GET /office-standards',
        'GET /office-standards/:key',
        'GET /office-standards/:key/file',
        'POST /office-standards/:key/acknowledgements',
      ],
    },
    'office-standard.manage': {
      screen: '/office-standards',
      routes: [
        'GET /office-standards',
        'GET /office-standards/:key',
        'GET /office-standards/:key/acknowledgements',
        'GET /office-standards/:key/file',
        'POST /office-standards/versions',
      ],
    },
    'calendar.working-week.declare': {
      screen: '/settings/working-calendar',
      /*
       * ⚠️ BOTH ROUTES, because the GET is an ANY-OF that names this code too — and this list is
       * DERIVED rather than authored: the spec reads the decorators and refused a one-route
       * declaration by name. The POST is what the code OPENS; the GET is what it also admits.
       */
      routes: ['GET /calendar/working-week', 'POST /calendar/working-week'],
    },
  };

/** The item the bell carries for one marked code. The api returns KEYS and never a sentence —
 *  `notification.config.ts`'s own rule, so one payload serves both languages. */
export interface NewPermissionNotice {
  code: string;
  /** The screen's href, or null when the notification must fall back to the route. */
  screen: string | null;
  /** Rendered by the web only when `screen` is null. */
  routes: readonly string[];
}

/** Build the notice for a marked code. A code with no declared controls still produces a notice —
 *  with no screen and no routes — because leaving it OUT of the bell entirely would mean an
 *  administrator is never told the code exists, which is the one outcome decision 131 forbids. */
export function noticeFor(code: string): NewPermissionNotice {
  const controls = PERMISSION_CONTROLS[code];
  return {
    code,
    screen: controls?.screen ?? null,
    routes: controls?.routes ?? [],
  };
}
