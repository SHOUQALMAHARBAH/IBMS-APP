import type { TranslationKey } from '../../lib/i18n/translations';
import type { IconName } from '../ui/Icon';
import { hasAnyPermission } from '../../lib/auth/permissions';
import type { MeResponse } from '../../lib/auth/auth-api';

/**
 * THE destination catalogue, and THE rule that decides whether a destination renders.
 *
 * It lives here rather than inside `AppNav` because it is not the sidebar's private business.
 * Every surface that offers a route — the sidebar, the home launcher, anything added later — reads
 * this list and asks `canReach`. One mechanism, not one per surface.
 *
 * That rule exists because the alternative was measured and shipped: the sidebar assembled itself
 * from the resolved permission set (correct), while the home launcher — the FIRST screen after
 * login — carried its own hard-coded list of seven cards with no permission check at all. An office
 * administrator was shown four screens that answer 403 for her and none of the three she can
 * actually use, and concluded the role screen did not exist. It did; nothing pointed at it.
 *
 * So: a destination declared once, with its gate beside it. If you render a route from anywhere,
 * take it from here and filter it with `canReach`. Do not write a second list.
 */
export type Destination = {
  href: string;
  labelKey: TranslationKey;
  /** Holding ANY of these reveals the destination. Omitted = always visible. */
  permissions?: readonly string[];
  /**
   * ITEM (f), COMPANY HALF — reveal this destination only to these ORGANIZATION TYPES.
   *
   * A second gate rather than a wider `permissions`, because one destination genuinely has no
   * permission to be gated on: `GET /company/registry-record` asks whether the caller IS the company
   * whose record it shows, which is identity rather than capability. A code there would be a checkbox
   * an administrator could uncheck to blind their own company to its own record, and it is not even
   * expressible in the grid — see `insurance-company-administrator-grants.ts`.
   *
   * Leaving it ungated was the alternative and it is worse in both directions: `permissions` omitted
   * means ALWAYS VISIBLE, so every brokerage user would be shown a card that answers 403 — which is
   * precisely the defect the header above says was measured and shipped once already.
   *
   * Omitted = any type, so no existing destination changes. The two gates are ANDed: a destination
   * may require both a code and a type, and nothing today requires both.
   */
  organizationTypes?: readonly string[];

  /** Overrides the group's icon. Only where a destination genuinely reads differently. */
  icon?: IconName;
};

export type DestinationGroup = {
  labelKey: TranslationKey;
  /*
   * ONE ICON PER GROUP, INHERITED BY ITS ITEMS, and REQUIRED so a twelfth group cannot ship
   * without somebody deciding what it looks like.
   *
   * Per GROUP rather than per DESTINATION, and that is a measured choice rather than laziness:
   * there are 11 groups and 84 destinations, so per-destination would be 84 separate judgements
   * made in one sitting by whoever happened to be adding the field — and the reference screen's
   * own groups hold one or two links each, which is why its per-link icons read as per-group
   * ones. A destination that genuinely needs its own may override with `icon`.
   */
  icon: IconName;
  items: readonly Destination[];
};

/**
 * Hidden, not shown-then-denied. A destination whose permission the user does not hold must not
 * appear at all: a card that renders and then refuses teaches people that the product is broken,
 * and tells them which screens exist that they may not use.
 */
export function canReach(
  // The same shape `hasAnyPermission` takes, so a caller cannot pass something narrower and get a
  // quietly permissive answer.
  user: Pick<MeResponse, 'permissions' | 'organizationType'> | null | undefined,
  destination: Destination,
): boolean {
  /*
   * BOTH GATES, ANDed. `organizationType` is OPTIONAL on `MeResponse` — ~80 spec files build that
   * mock and a required field would fail every one of them over a value none of them are about — so
   * an absent type means "unknown", and a destination that NAMES types is hidden rather than shown.
   * Failing closed is the only safe default here: the alternative reveals a company-only card to
   * every brokerage user whose mock predates this field.
   */
  if (
    destination.organizationTypes &&
    !destination.organizationTypes.includes(user?.organizationType ?? '')
  ) {
    return false;
  }
  return (
    !destination.permissions || hasAnyPermission(user, destination.permissions)
  );
}

export const HOME: Destination = {
  href: '/',
  labelKey: 'navHome',
  icon: 'layout',
};

/** Declaration order is the DEFAULT group order, used by any role without an
 *  entry in NAV_ORDER_BY_ROLE. */
export const DESTINATION_GROUPS: readonly DestinationGroup[] = [
  {
    labelKey: 'navGroupNewBusiness',
    icon: 'plus',
    items: [
      {
        href: '/leads',
        icon: 'flag',
        labelKey: 'navLeads',
        permissions: ['lead.list.read'],
      },
      {
        href: '/prospects',
        icon: 'target',
        labelKey: 'navProspects',
        permissions: ['prospect.read'],
      },
      {
        href: '/needs-assessments',
        icon: 'checklist',
        labelKey: 'navNeedsAssessments',
        permissions: ['needs-assessment.read'],
      },
      {
        href: '/risk-profiles',
        icon: 'shield',
        labelKey: 'navRiskSurveys',
        permissions: ['risk-profile.read'],
      },
      {
        href: '/insurance-programs',
        icon: 'programs',
        labelKey: 'navInsurancePrograms',
        permissions: ['program.read'],
      },
      {
        /*
         * RENAMED, 2026-10-19. This entry was labelled `navRfqMarket` — "RFQ / market" — and
         * points at `/opportunities`. It was the only entry a reader would take for the RFQ screen,
         * so the door was visible in the sidebar under exactly the right name and opened somewhere
         * else; the RFQ list below had no entry at all. The label now says what it opens.
         */
        href: '/opportunities',
        icon: 'briefcase',
        labelKey: 'navOpportunitiesMarket',
        permissions: ['opportunity.read'],
      },
      {
        /*
         * THE RFQ LIST, connected. Owner's decision 12.
         *
         * THE EXACT SET THIS PRODUCES is `rfq.read`'s four holders:
         * SALES_RELATIONSHIP_OFFICER, PLACEMENT_TECHNICAL_OFFICER, BRANCH_DEPARTMENT_MANAGER,
         * EXECUTIVE_MANAGEMENT — asserted by name in `destination-organization-type.test.ts`. An
         * EXISTING code, so no key is added to anybody's set.
         *
         * COMPLIANCE_OFFICER and DATA_PROTECTION_OFFICER deliberately do NOT appear here, even
         * though `GET /rfqs` now admits them: their route is the LINK from the work that anchors
         * them — an open DSR or an open screening case — and the list they may read is ONE
         * customer's. A navigation entry would offer them a register they can only ever see a
         * single customer of, which is the shape that teaches a person the product is broken.
         */
        href: '/rfqs',
        icon: 'mail',
        labelKey: 'navRfqs',
        permissions: ['rfq.read'],
      },
      /*
       * MODULE 19 ITEM 10 — what came back from the insurance companies through the portal: a
       * quotation, a question, a decline. It is where the «رد من شركة التأمين» notice leads
       * (decision 212/أ), so it must be reachable by a click as well as by the bell. `rfq.read`
       * is the route's own code — the list is each reader's OWN sent requests, so the link
       * never shows one employee another's.
       */
      {
        href: '/rfq-gate-replies',
        icon: 'gate-reply',
        labelKey: 'navRfqGateReplies',
        // The last two: what a company began itself, for whoever records it (module 17).
        permissions: [
          'rfq.read',
          'rfq.insurer.update',
          'endorsement.create',
          'cancellation.create',
        ],
      },
      /*
       * MODULE 6 PART 3 — the formal applications and the cover notes, after the request for
       * quotes because that is where they follow in the work. Any of the four codes opens it:
       * each tab is asked for only by its own holders, and `GET` on both routes admits the
       * manage code beside the read code, so the link never leads a holder to a refusal.
       */
      {
        href: '/insurance-applications',
        icon: 'application-sent',
        labelKey: 'navInsuranceApplications',
        permissions: [
          'insurance-application.read',
          'insurance-application.manage',
          'cover-note.read',
          'cover-note.manage',
        ],
      },
      // ## Why the insurer register lives HERE and not in Operations
      //
      // It was in Operations first, beside `/vendors`, on the argument that both are counterparty
      // REGISTERS while New business is a pipeline of stages. CI refuted that argument, and the
      // refutation is the better rule: `sidebar-executive.spec.ts` asserts an Executive sees NO
      // Operations group at all, and an Executive holds `insurer.read` AND
      // `insurer.directory.read` — so the entry made an administrative group appear for a role
      // that deliberately has none of it.
      //
      // The rule that settles it is not what KIND of thing a screen is, it is WHO holds the
      // permission that gates it. A nav entry must sit in a group every holder of its permission
      // can see. `insurer.read` is broad — Sales, Placement, Manager, Executive, Compliance, the
      // external auditor — and Operations is narrow by design (`*.manage` registers). New business
      // is where every one of those roles already works, and insurers are the counterparties of
      // the market `/opportunities` takes business to.
      {
        href: '/insurers',
        icon: 'building',
        labelKey: 'navInsurers',
        // Module 5, owner decision 211 answer 6: whoever reads or records the office's agreement
        // with a company opens the company's file to do it, and `GET /insurers` admits these same
        // three codes — so the link never leads a holder to a refusal.
        permissions: [
          'insurer.read',
          'insurer-agreement.read',
          'insurer-agreement.manage',
        ],
      },
      // Its OWN entry and its own permission, never a tab on `/insurers`. They answer opposite
      // questions — "who does my office deal with, on what terms" versus "which companies exist at
      // all" — and `insurer.directory.read` is separate precisely so an office can be given the
      // market without also being given its own panel. A tab would imply one grants the other.
      {
        href: '/insurer-directory',
        icon: 'directory',
        labelKey: 'navInsurerDirectory',
        permissions: ['insurer.directory.read'],
      },
    ],
  },
  {
    labelKey: 'navGroupClients',
    icon: 'users',
    items: [
      // `customer.read`, not `customer.360-view.read`: the list moved onto the narrow code, and a nav
      // entry gated on the old one would hide a screen five roles can now open.
      /*
       * 🔴 THE DESTINATION STAYS — OWNER DECISION 199 RULING 2, ITEM 13, AND THE MEASUREMENT
       * REVERSED MY FIRST ANSWER.
       *
       * Her two options are «this role reads all customers» or «the screen is not in this role's
       * navigation», with «report which you did and why». Measured against the generated fixture:
       *
       *   `customer.read`              10 roles
       *   `customer.all-owners.read`    8 roles  — what actually unfilters the list
       *   read but NOT all-owners       OFFICE_ADMINISTRATOR, SALES_RELATIONSHIP_OFFICER,
       *                                 SYSTEM_SECURITY_ADMINISTRATOR
       *   of those three, can CREATE    SALES_RELATIONSHIP_OFFICER alone
       *
       * ⟶ On that alone I took option two and re-gated this entry, and it was WRONG.
       * `legacy-import.service.ts` stamps `ownerUserId: actorUserId`, so an administrator who
       * imports an office's back-book OWNS every row of it — which is the argument
       * `home-launcher.spec.ts` already recorded beside this destination, and which I would have
       * deleted. A role that can own customers must not be sent somewhere else to find them.
       *
       * ⛔ AND OPTION ONE IS REFUSED FOR A DIFFERENT REASON: decision 170 ruling 1 is about a
       * screen's GATE, and `customer.read` already opens this screen. `customer.all-owners.read`
       * decides the SCOPE inside it, and widening that to `customer.read` would hand a sales
       * officer the whole office's book — an access-scope change nobody asked for.
       *
       * ⟶ So what is fixed is the DEAD END she actually met: see `/customers`' own empty state,
       * which now tells a reader who owns none and cannot see others what to do about it.
       */
      {
        href: '/customers',
        icon: 'users',
        labelKey: 'navCustomers',
        permissions: ['customer.read'],
      },
      // Module 4 — who has not answered a mandate yet, and whose mandate is about to end.
      {
        href: '/mandates',
        icon: 'mandate',
        labelKey: 'navMandates',
        permissions: ['mandate.read'],
      },
      // Module 17 — every message and paper that went to a customer, and what did not go.
      {
        href: '/customer-messages',
        icon: 'sent-mail',
        labelKey: 'navCustomerMessages',
        permissions: ['customer-message.read'],
      },
      // EITHER code, because the screen serves two audiences and already says so: `crm/page.tsx`
      // deliberately tolerates a 403 on the 360° view — "a role that holds `interaction.log` but not
      // `customer.360-view.read` still logs interactions here". Gated on the read alone, the nav hid the
      // screen from the three roles it was WRITTEN for (Claims, Finance, Placement officers), who hold
      // `interaction.log` and not the 360° read. `hasAnyPermission` is an OR, so this is one line.
      // Measured by `scripts/measurements/permission-reachability.py`.
      {
        href: '/crm',
        icon: 'link',
        labelKey: 'navCrm',
        permissions: ['customer.360-view.read', 'interaction.log'],
      },
      // DEFECT 3 of `docs/kyc-path.md`. `GET /kyc-records` requires `kyc.capture` OR `kyc.approve`, and
      // this entry asked for `customer.360-view.read` — a different code. Not broken today only by
      // coincidence: both holders happen to hold the 360 read as well. It was wrong in BOTH directions.
      // Too WIDE: three roles hold the 360 read and neither KYC code (Manager, Executive, external
      // auditor), so each got a nav entry leading to a refusal. Too NARROW the moment an office defines
      // a role holding `kyc.approve` without the 360 read, which RBAC Phase 3 made possible — the queue
      // would be invisible to them while the API served it. A nav entry is gated on what its route
      // requires; `hasAnyPermission` is an OR, so this is one line.
      {
        href: '/customers/kyc-queue',
        icon: 'inbox',
        labelKey: 'navKycQueue',
        permissions: ['kyc.capture', 'kyc.approve'],
      },
      {
        href: '/cross-sell',
        icon: 'network',
        labelKey: 'navCrossSell',
        permissions: ['cross-sell.read'],
      },
      {
        href: '/up-sell',
        icon: 'upsell',
        labelKey: 'navUpSell',
        permissions: ['up-sell.read'],
      },
    ],
  },
  {
    labelKey: 'navGroupPolicies',
    icon: 'file',
    items: [
      {
        href: '/policies',
        icon: 'file',
        labelKey: 'navPolicies',
        permissions: ['policy.read'],
      },
      // The Claims desk's own landing screen. The "Claims" GROUP was dissolved
      // earlier precisely because it held only an analytics screen with no
      // operational claims screen to sit beside; the operational screen now
      // exists, and it belongs next to the policy a claim is made against —
      // Policy -> Claims -> Renewals is the lifecycle order.
      {
        href: '/claims',
        icon: 'alert',
        labelKey: 'navClaims',
        permissions: ['claim.read'],
      },
      {
        // Module 8 items 3 and 10 — the means the office uses, and the kinds whose premium is not collected.
        href: '/settings/money',
        icon: 'card-settings',
        labelKey: 'm8MsNav',
        permissions: ['money-settings.manage'],
      },
      /*
       * MODULE 10 — what the office itself decides about claims: the papers it requires per line,
       * its own «راكد» limit, and passing on the claims of an employee who left. Any of the three
       * codes opens it, and each tab is asked for only by its own holders.
       */
      {
        href: '/settings/claims',
        icon: 'settings',
        labelKey: 'navClaimSettings',
        permissions: [
          'claim.required-papers.manage',
          'claim.followup.manage',
          'claim.reassign',
        ],
      },
      /*
       * MODULE 13 — a customer arriving from another broker or leaving for one, and the
       * co-brokerage agreements (CBJ Instructions 9/2026 art. 16/ط). Each screen opens on either
       * of its two codes; the manage code alone shows the create button.
       */
      {
        href: '/broker-moves',
        icon: 'arrivals',
        labelKey: 'navBrokerMoves',
        permissions: ['broker-move.read', 'broker-move.manage'],
      },
      {
        href: '/co-brokerage',
        icon: 'partners',
        labelKey: 'navCoBrokerage',
        permissions: ['co-brokerage.read', 'co-brokerage.manage'],
      },
      {
        href: '/renewal-cases',
        icon: 'renew',
        labelKey: 'navRenewalCases',
        // Module 18 — whoever records what arrived opens the case it arrived for.
        permissions: ['renewal.read', 'renewal.notice.record'],
      },
      {
        // Module 18 item 10 — the renewal rate per line, insurer and employee.
        href: '/renewal-rate',
        icon: 'renew-rate',
        labelKey: 'navRenewalRate',
        permissions: ['renewal.rate.read'],
      },
    ],
  },
  {
    labelKey: 'navGroupFinance',
    icon: 'coins',
    items: [
      {
        /*
         * DECISION 167/13 — the finance invoice screen. FIRST in the group and beside
         * `/client-accounting`, which carries the same code: the two are the operational and the
         * reporting view of the same book, and this is the one a finance officer opens to work.
         *
         * ⛔ `client-accounting.read` is what the SCREEN and the ROUTE enforce, never widened to
         * match the link — the ROW 30 rule below: a link whose only function is to tell somebody
         * no is worse than no link.
         */
        href: '/invoices',
        icon: 'receipt',
        labelKey: 'navInvoices',
        permissions: ['client-accounting.read'],
      },
      {
        // Module 17 — what the customer is given of his own account.
        href: '/customer-statements',
        icon: 'statement',
        labelKey: 'navCustomerStatements',
        permissions: [
          'customer-statement.prepare',
          'customer-statement.schedule.manage',
        ],
      },
      {
        href: '/client-accounting',
        icon: 'ledger-client',
        labelKey: 'navClientAccounting',
        permissions: ['client-accounting.read'],
      },
      {
        href: '/insurer-accounting',
        icon: 'ledger-insurer',
        labelKey: 'navInsurerAccounting',
        permissions: ['insurer-accounting.read'],
      },
      {
        // Module 8 part 3 item 8 — what waits to go to the insurers, and one transfer for several.
        href: '/insurer-transfers',
        icon: 'transfer-out',
        labelKey: 'm8TrNav',
        permissions: ['remittance.record'],
      },
      {
        // Module 8 part 1 — the money that is not the office's: accounts, papers, statements.
        href: '/trust-account',
        icon: 'safe',
        labelKey: 'm8TaNav',
        permissions: [
          'trust-account.read',
          'trust-account.manage',
          'reconciliation-exception.investigate',
          'voucher.cancel.request',
          'voucher.cancel.approve',
        ],
      },
      {
        // Part 2 — cheques in and out, and what is due.
        href: '/cheques',
        icon: 'cheque',
        labelKey: 'm8ChNav',
        permissions: ['cheque.record'],
      },
      {
        // Part 3 items 9 and 10, part 4 item 15 — what a customer did not pay.
        href: '/unpaid-premiums',
        icon: 'calendar-x',
        labelKey: 'm8UpNav',
        permissions: [
          'receipt.record',
          'uncollected-debt.close.request',
          'uncollected-debt.close.approve',
          'carried-premium.pay.request',
          'carried-premium.pay.approve',
        ],
      },
      {
        // Part 4 items 11 and 12 — what goes back to customers.
        href: '/refunds',
        icon: 'cash-back',
        labelKey: 'm8RfNav',
        permissions: [
          'refund.disburse',
          'claim-money.record',
          'claim-money.excess.approve',
        ],
      },
      {
        href: '/commission',
        icon: 'coins',
        labelKey: 'm9cNav',
        /*
         * ROW 30 — NARROWED 2026-11-06 (module 0-c batch 6).
         *
         * This was an ANY-OF of `commission-rate.manage` and `financial-report.view`, while
         * `app/(app)/commission/page.tsx:49` requires `commission-rate.manage` alone and renders a
         * permission refusal otherwise. So anybody holding only `financial-report.view` saw
         * "Commission rates" in their sidebar and was refused on arrival — a link whose only
         * function was to tell somebody no.
         *
         * Narrowed to the code the SCREEN enforces, never widened to match the link: the directive's
         * rule is that a control a role cannot use does not exist on their screen, and widening the
         * screen would have granted the rate table to every reader of the financial report.
         *
         * ⚠️ WIDENED AGAIN 2026-11-30 (owner decision 167/7), and the narrowing above still holds: the
         * second code is the one the ROUTE now accepts for the two GET routes, so this is still «the
         * code the screen enforces» — there are two of them. The screen's own `canManage` already
         * gated the form separately, so a read-code holder sees the table and no «add» form.
         *
         * 🔴 AND WIDENED A THIRD TIME 2026-12-05 (owner decision 192/7 · closure B item 39). Her item
         * reads «لا يصل وحده إلى «حساب العمولة»» — the FINANCE officer could not reach it. MEASURED:
         * `commission.calculate` and `commission.reconcile` are FINANCE_COLLECTIONS_OFFICER's and
         * neither `commission-rate` code is, so the role that computes commission could not open the
         * governed table it computes at.
         *
         * ⛔ STILL «the codes the screen enforces», which is what keeps the 2026-11-06 narrowing
         * intact: the api's two GET routes accept the same four, and `canManage` still gates the
         * «add» form on the manage code alone — so Finance sees the table and cannot alter it, which
         * is `roles-and-segregation-of-duties.md`'s own rule. ⛔ A ROUTE WIDENING, NEVER A GRANT
         * (decision 170 ruling 2): no role received a code.
         *
         * MODULE 9 — the page is the office's commission now, with the rates as its last tab, and the
         * api's reads of the ledger accept the financial report's code. Each tab asks for its own codes.
         */
        permissions: [
          'financial-report.view',
          'commission-rate.manage',
          'commission-rate.read',
          'commission.calculate',
          'commission.reconcile',
        ],
      },
      {
        // MODULE 13 part 2 — what the office owes the brokers it shares a commission with.
        href: '/partner-shares',
        icon: 'coin-split',
        labelKey: 'm13sNav',
        permissions: ['partner-share.read', 'partner-share.pay'],
      },
      {
        href: '/payment-channels',
        icon: 'card',
        labelKey: 'navPaymentChannels',
        permissions: ['payment-channel.read'],
      },
      {
        href: '/bank-reconciliation',
        icon: 'bank',
        labelKey: 'navBankReconciliation',
        permissions: ['reconciliation-exception.investigate'],
      },
      {
        href: '/financial-report',
        icon: 'report',
        labelKey: 'navFinancialReport',
        permissions: ['financial-report.view'],
      },
      {
        // Module 14 — the entries, the ones waiting for a second person, and what has no account.
        href: '/ledger',
        icon: 'two-sides',
        labelKey: 'm14sNavLedger',
        permissions: [
          'ledger.read',
          'ledger.entry.prepare',
          'ledger.entry.approve',
          'ledger.period.reopen',
        ],
      },
      {
        href: '/ledger/setup',
        icon: 'account-tree',
        labelKey: 'm14sNavSetup',
        permissions: [
          'ledger.read',
          'ledger.accounts.manage',
          'ledger.period.close',
          'ledger.period.reopen',
        ],
      },
      {
        href: '/ledger/reports',
        icon: 'sum-sheet',
        labelKey: 'm14sNavReports',
        permissions: ['ledger.read'],
      },
    ],
  },
  {
    labelKey: 'navGroupService',
    icon: 'mail',
    items: [
      {
        href: '/service-requests',
        icon: 'headset',
        labelKey: 'navCustomerRequests',
        permissions: ['service-request.manage'],
      },
      {
        href: '/complaints',
        icon: 'speech-alert',
        labelKey: 'navComplaints',
        /*
         * MODULE 12 item 3 — AN ANY-OF. The complaints contact is written on this screen and on
         * no other, by a holder of `complaint.mechanism.manage` — a code no role holds until an
         * office grants it. Granted alone, it would be an act behind a link its holder cannot see.
         */
        permissions: ['complaint.log', 'complaint.mechanism.manage'],
      },
      {
        href: '/communications',
        icon: 'megaphone',
        labelKey: 'navCommunications',
        permissions: ['communication.send'],
      },
      {
        href: '/feedback',
        icon: 'check',
        labelKey: 'navFeedback',
        permissions: ['feedback.log'],
      },
      {
        href: '/retention-cases',
        icon: 'refresh',
        labelKey: 'navRetention',
        permissions: ['retention-case.manage'],
      },
      {
        href: '/sla-dashboard',
        icon: 'gauge',
        labelKey: 'navSlaDashboard',
        permissions: ['sla-dashboard.view'],
      },
    ],
  },
  {
    labelKey: 'navGroupDashboards',
    icon: 'bars',
    items: [
      {
        href: '/kpi-dashboard',
        icon: 'trend',
        labelKey: 'navKpiDashboard',
        permissions: ['kpi-dashboard.view'],
      },
      {
        href: '/dashboards/sales',
        icon: 'chart-bars',
        labelKey: 'navSalesDashboard',
        permissions: ['dashboard.sales.view'],
      },
      {
        href: '/dashboards/policy',
        icon: 'file-chart',
        labelKey: 'navPolicyDashboard',
        permissions: ['dashboard.policy.view'],
      },
      {
        href: '/dashboards/claims',
        icon: 'alert-chart',
        labelKey: 'navClaimsDashboard',
        permissions: ['dashboard.claims.view'],
      },
      {
        href: '/dashboards/financial',
        icon: 'coin-chart',
        labelKey: 'navFinancialDashboard',
        permissions: ['dashboard.financial.view'],
      },
      {
        href: '/dashboards/compliance',
        icon: 'scale',
        labelKey: 'navComplianceDashboard',
        permissions: ['dashboard.compliance.view'],
      },
      {
        href: '/dashboards/insurer-employee-performance',
        icon: 'people-chart',
        labelKey: 'navInsurerEmployeePerformanceDashboard',
        permissions: ['insurer-performance.view', 'employee-performance.view'],
      },
      {
        href: '/dashboards/executive',
        icon: 'crown',
        labelKey: 'navExecutiveDashboard',
        permissions: ['dashboard.executive.view'],
      },
    ],
  },
  {
    labelKey: 'navGroupPerformance',
    icon: 'trend',
    items: [
      {
        href: '/sales-performance',
        icon: 'medal',
        labelKey: 'navSalesPerformance',
        permissions: ['dashboard.sales.view', 'sales-target.manage'],
      },
      {
        href: '/employee-performance',
        icon: 'badge-person',
        labelKey: 'navEmployeePerformance',
        permissions: ['employee-performance.view'],
      },
      {
        href: '/insurer-performance',
        icon: 'building-star',
        labelKey: 'navInsurerPerformance',
        permissions: ['insurer-performance.view'],
      },
      {
        href: '/portfolio-analysis',
        icon: 'pie',
        labelKey: 'navPortfolioAnalysis',
        permissions: ['portfolio-analysis.view'],
      },
      {
        href: '/claims-analytics',
        icon: 'scatter',
        labelKey: 'navClaimsAnalytics',
        permissions: ['claims-analytics.view'],
      },
      {
        href: '/profitability-analysis',
        icon: 'coin-up',
        labelKey: 'navProfitabilityAnalysis',
        permissions: ['profitability-analysis.view'],
      },
      {
        href: '/planning-export',
        icon: 'export',
        labelKey: 'navPlanningExport',
        permissions: ['planning-export.generate'],
      },
    ],
  },
  {
    labelKey: 'navGroupPrivacy',
    icon: 'lock',
    items: [
      {
        href: '/consent',
        icon: 'signature',
        labelKey: 'navConsent',
        permissions: ['consent.manage'],
      },
      /*
       * 🔴 OWNER DECISION 189 — the office's own consent text.
       *
       * ⚠️ GATED ON `consent.manage` AND NOT ON `consent-text.publish`, which is the same choice
       * the api's controller makes and for the same reason: whoever captures a consent must be able
       * to see the text being consented to. ⛔ Gating the DESTINATION on the publish code would
       * hide the screen from all four capture roles — and since no role holds that code (her ruling
       * 4, decision 131), it would hide it from everybody, which is decision 170's
       * empty-beneath-its-own-gate defect in its most complete form: a screen nobody can reach.
       *
       * The EDITOR inside is gated on the publish code; the directive's rule applies there.
       */
      {
        href: '/consent-text',
        icon: 'scroll',
        labelKey: 'navConsentText',
        /*
         * 🔴 AN ANY-OF, AND `new-permission-mark.config.spec.ts` FOUND WHY BY REFUSING THE OTHER
         * SHAPE BY NAME.
         *
         * The first version listed `consent.manage` alone. That gate's rule is «every entry names
         * a SCREEN exactly when the nav map names its code» — and it exists because of message 66
         * §31's nine dead links: a notification whose href the recipient cannot open is worse than
         * no href, since Next answers 404 and the reader reads it as a MISSING RECORD.
         *
         * ⟶ The recipients of decision 131's mark for `consent-text.publish` are the people who
         *   HOLD that code, and an administrator granted it alone does not necessarily hold
         *   `consent.manage`. They would have been sent to a screen that refused them.
         *
         * ⛔ AND THIS IS A DESTINATION WIDENING, NEVER A GRANT (decision 170 ruling 2): no role
         * receives anything. `consent.manage` still reaches it because whoever captures a consent
         * must be able to read the text being consented to; `consent-text.publish` now reaches it
         * because whoever may WRITE the text must be able to open the screen that writes it.
         */
        permissions: [
          'consent.manage',
          'consent-text.publish',
          // Module 4 — the mandate text is a tab beside the consent text.
          'mandate-text.publish',
        ],
      },
      {
        href: '/dsr',
        icon: 'person-question',
        labelKey: 'navDsr',
        permissions: ['dsr.log'],
      },
      {
        href: '/retention-disposal',
        icon: 'archive',
        labelKey: 'navRetentionDisposal',
        permissions: [
          // The umbrella split (module 0 close, decision 3). BOTH listed: a destination gate is
          // satisfied by ANY of its codes, so a confirm-only holder must still be able to reach
          // the screen — a gate nobody can satisfy makes a destination unreachable (§ 1.62).
          // 🔴 OWNER DECISION 167/9 — the manager's ready-made role holds the READ code and
          // nothing else on this screen, so without this line the link they were given does not
          // appear and the grant does nothing.
          'retention-schedule.read',
          'retention-schedule.update',
          'retention-schedule.confirm',
          'legal-hold.manage',
          'retention.dispose.nominate',
          'retention.dispose.approve',
        ],
      },
      // MODULE 11 items 1 and 8 — the nine records of art. 17/أ and what is kept beyond its period.
      {
        href: '/office-records',
        icon: 'record-shelf',
        labelKey: 'navOfficeRecords',
        permissions: [
          'retention-schedule.read',
          'retention-schedule.update',
          'retention-schedule.confirm',
          'backup-deletion.request',
          'backup-deletion.approve',
        ],
      },
      {
        href: '/cross-border-transfers',
        icon: 'globe',
        labelKey: 'navCrossBorderTransfer',
        permissions: ['cross-border-transfer.approve'],
      },
      {
        href: '/data-sharing-approvals',
        icon: 'share',
        labelKey: 'navDataSharing',
        permissions: ['data-sharing.approve', 'data-sharing.request'],
      },
      // MODULE 6 ITEM 3 — the register of every send to an insurance company, for an inspection.
      {
        href: '/data-transfers',
        icon: 'data-out',
        labelKey: 'navDataTransfers',
        permissions: ['data-transfer.read'],
      },
      {
        href: '/dpia-screenings',
        icon: 'shield-search',
        labelKey: 'navDpiaScreening',
        permissions: ['dpia.review'],
      },
      // MODULE 11 ITEM 9 — the full assessment, on the directorate's own form.
      {
        href: '/dpia-assessments',
        icon: 'signed-form',
        labelKey: 'navDpiaAssessments',
        permissions: [
          'dpia-assessment.read',
          'dpia-assessment.manage',
          'dpia-assessment.sign',
        ],
      },
      {
        href: '/privacy-notices',
        icon: 'notice',
        labelKey: 'navNotices',
        // Module 4 item 15 — whoever tells the customers does it from a tab of this screen.
        permissions: ['privacy-notice.read', 'privacy-notice.notify'],
      },
      {
        href: '/ropa-entries',
        icon: 'book',
        labelKey: 'navRopa',
        permissions: ['ropa.manage'],
      },
      {
        href: '/dpo-workspace',
        icon: 'desk',
        labelKey: 'navDpoWorkspace',
        permissions: ['dpo-workspace.view'],
      },
    ],
  },
  {
    labelKey: 'navGroupCompliance',
    icon: 'shield',
    items: [
      {
        href: '/transaction-monitoring',
        icon: 'eye',
        labelKey: 'navAmlMonitoring',
        permissions: ['aml.alert.open'],
      },
      {
        href: '/watchlist-sync',
        icon: 'sync-list',
        labelKey: 'navWatchlistSync',
        permissions: ['sanctions.screen'],
      },
      {
        href: '/screening-matches',
        icon: 'search',
        labelKey: 'navScreeningMatches',
        permissions: ['sanctions.screen'],
      },
      {
        href: '/screening-health',
        icon: 'pulse',
        labelKey: 'navScreeningHealth',
        permissions: ['sanctions.screen'],
      },
      /*
       * MODULE 15 PARTS 0–2 — who was screened against the sanctions lists and who was not
       * (with the warnings recorded before an operation), and the national list imported by
       * hand with the age the office allows a list to reach.
       *
       * The second is an OR: the imports are read on either of the first two codes and the
       * ages also on the third, so each holder has something on that screen to read.
       */
      {
        href: '/screening-coverage',
        icon: 'people-check',
        labelKey: 'navScreeningCoverage',
        permissions: ['sanctions.screen'],
      },
      {
        href: '/watchlist-national',
        icon: 'list-import',
        labelKey: 'navWatchlistNational',
        permissions: [
          'watchlist.national.import',
          'sanctions.screen',
          'screening.list-age.manage',
        ],
      },
      /*
       * MODULE 15 PART 3 — the notification officer and his deputy with the yearly risk
       * assessment; and suspicion reports — the act EVERY employee reports with, and under it
       * the register the officer reads.
       *
       * 🔴 THE SECOND HAS NO PERMISSION ON PURPOSE (AML Instructions 2/2016 art. 16/أ: «أي موظف»
       * reports), so it is gated on the organization's TYPE instead: an insurance company signs
       * in to this product too, and `permissions` omitted would show it there. It fails closed
       * when the type is unknown, as `canReach` records. ⛔ The REGISTER on that screen is
       * `suspicion.manage` alone, refused by name to everybody else, with no request made.
       */
      {
        href: '/aml-program',
        icon: 'officer-shield',
        labelKey: 'navAmlProgram',
        permissions: ['aml.program.read', 'aml.program.manage'],
      },
      {
        href: '/suspicion-reports',
        icon: 'sealed-report',
        labelKey: 'navSuspicionReports',
        organizationTypes: ['BROKERAGE_OFFICE'],
      },
      /*
       * MODULE 12 — what the Central Bank is given each year (art. 18), the letters exchanged
       * with it, and the next-day report. ⚠️ The correspondence screen is an ANY-OF on purpose:
       * the code that FILES a letter and the code that READS the register are two, and a holder
       * of either has something to do there.
       */
      {
        href: '/regulator-returns',
        icon: 'outbox-stack',
        labelKey: 'navRegulatorReturns',
        permissions: [
          'regulator-submission.read',
          'regulator-submission.manage',
          'brokerage-statement.read',
          'brokerage-statement.manage',
          'insurer-violation.read',
          'insurer-violation.manage',
        ],
      },
      {
        href: '/regulator-correspondence',
        icon: 'letter-seal',
        labelKey: 'navRegulatorCorrespondence',
        permissions: [
          'regulator-correspondence.record',
          'regulator-correspondence.read',
        ],
      },
      {
        href: '/daily-activity-report',
        icon: 'day-sheet',
        labelKey: 'navDailyActivityReport',
        permissions: ['audit.daily-report.read'],
      },
      /*
       * MODULE 16 — the office's staff against what the instructions ask, its vacant posts and
       * their terms, what is about to end, and the data-protection officer. Two families of
       * codes and either opens the screen, on its own tabs only.
       */
      {
        href: '/office-staff',
        icon: 'empty-chair',
        labelKey: 'navOfficeStaff',
        permissions: ['office-vacancy.read', 'dpo-officer.read'],
      },
      {
        href: '/regulatory-compliance',
        icon: 'certificate',
        labelKey: 'navRegulatoryCompliance',
        /*
         * 🔴 `license-renewal.declare` IS HERE BY NECESSITY, not for symmetry — OWNER DECISION 128.
         *
         * This list is an OR: it decides who SEES the link. The declaration is made on this screen
         * and on no other, and its code is held by NO role until an office grants it (decision
         * 131). A holder granted ONLY that code — which is exactly what an office cautious about
         * `license.manage` would grant — would otherwise have a permission whose single act sits
         * behind a link they cannot see: a route built, enforced and unreachable, which is the
         * defect this repository has now recorded three times.
         */
        permissions: [
          'compliance-calendar.manage',
          'license.manage',
          'license-renewal.declare',
        ],
      },
      /*
       * MODULE 13 item 6 — the contracts served after the office's licence is suspended or
       * cancelled (CBJ Instructions 9/2026 art. 22/ي). Beside the licence screen because that is
       * where the reader learns the licence stopped.
       */
      {
        href: '/license-wind-down',
        icon: 'hourglass',
        labelKey: 'navLicenseWindDown',
        permissions: ['license.wind-down.read', 'license.wind-down.manage'],
      },
      /*
       * 🔴 OWNER DECISION 138 — «أرقام يقرّرها مكتبك», the office's own half of the legal-values
       * table.
       *
       * ⚠️ AN OR OF THE READ AND THE WRITE, for `/regulatory-compliance`'s own reason one entry
       * up: the list decides who SEES the link, and an office that granted only
       * `legal-value.declare` — which is exactly what an office cautious about a read across the
       * instrument's figures would grant — would otherwise hold a permission whose single act sits
       * behind a link they cannot see.
       *
       * ⛔ AND NEITHER CODE IS HELD BY ANY SEEDED ROLE. Measured against the fixture generated
       * from the seeded database: zero grants for both, across all twelve. So this entry is
       * invisible in every office until the office grants one — which is decision 138 ruling 4 in
       * her own words («من لا يحمل الصلاحية لا يرى التنبيه ولا الشاشة») and ⛔ not a defect to
       * close with a grant nobody authorised (decision 181 ruling 1's precedent).
       *
       * In REGULATORY COMPLIANCE rather than ADMINISTRATION because these are figures the
       * instrument defers — the same family as the licence screen above it, and a different one
       * from the provider's instrument table, which is a cross-office screen in the operator's
       * group.
       */
      {
        href: '/office-legal-values',
        icon: 'ruler',
        labelKey: 'navOfficeLegalValues',
        permissions: ['legal-value.read', 'legal-value.declare'],
      },
      {
        href: '/operational-pi-risk',
        icon: 'shield-alert',
        labelKey: 'navOperationalPiRisk',
        permissions: ['pi-policy.manage', 'risk-register.manage'],
      },
      {
        href: '/incidents',
        icon: 'siren',
        labelKey: 'navIncidentManagement',
        permissions: ['incident.report'],
      },
      {
        href: '/internal-controls',
        icon: 'clipboard-check',
        labelKey: 'navInternalControls',
        permissions: ['internal-controls.view'],
      },
      /*
       * 🔴 «دفتر الإقرارات» — OWNER DECISION 126 element 8's register, for inspection.
       *
       * ⚠️ THE SAME CODE AS `/internal-controls` ABOVE IT, AND THAT IS THE ARGUMENT RATHER THAN A
       * convenience: this register IS a record of the office's control posture, and the audience
       * decision 126 names («للتفتيش») is exactly who that code reaches — measured against the
       * fixture generated from the seeded database: COMPLIANCE_OFFICER, EXECUTIVE_MANAGEMENT and
       * EXTERNAL_AUDITOR. So every holder already sees this group, and § 1.61's rule is satisfied
       * without a grant.
       *
       * ⛔ NOT `audit-log.read`, which would also admit OFFICE_ADMINISTRATOR and
       * SYSTEM_SECURITY_ADMINISTRATOR. Every row carries `reason` — free text an employee wrote to
       * excuse an act — and a systems administrator reading all of it for every employee is a
       * different thing from reading the audit trail's own structured entries.
       */
      {
        href: '/declared-acts',
        icon: 'stamp',
        labelKey: 'navDeclaredActs',
        permissions: ['internal-controls.view'],
      },
      {
        href: '/internal-audit-findings',
        icon: 'magnifier-doc',
        labelKey: 'navInternalAuditFindings',
        permissions: ['internal-audit.record', 'internal-audit.close'],
      },
      {
        href: '/sla-policies',
        icon: 'clock',
        labelKey: 'navSlaPolicies',
        permissions: ['sla.policy.read'],
      },
      /*
       * 🔴 THE OFFICE'S WORKING CALENDAR — owner decision 200, message 73 row 9.
       *
       * ⚠️ GATED ON `sla.policy.read` AND NOT ON THE DECLARE CODE. The screen is a READ for the
       * five roles that already read deadlines; `calendar.working-week.declare` is held by nobody
       * (decision 131), so gating the destination on it would hide the week in force from
       * everybody — a screen nobody can reach is not the same thing as a control nobody can press.
       *
       * ⚠️ AND IT SITS BESIDE `/sla-policies`, which is the code's own audience rather than a
       * guess about where a calendar belongs: both are gated on the same read, so the group is
       * visible to exactly the same people.
       */
      {
        href: '/settings/working-calendar',
        icon: 'calendar-week',
        labelKey: 'navWorkingCalendar',
        /*
         * ⚠️ BOTH CODES, ANY-OF. The read is what five roles already hold; the declare code is held
         * by nobody until an office grants it, and a role granted ONLY that one must still find
         * the screen — which is also what lets the «جديدة» notification name a SCREEN rather than
         * a route string (`new-permission-mark.config.spec.ts` asserts exactly that pairing).
         */
        permissions: ['sla.policy.read', 'calendar.working-week.declare'],
      },
      {
        href: '/audit-trail',
        icon: 'trail',
        labelKey: 'navAuditTrail',
        permissions: ['audit-log.read'],
      },
      /*
       * 🔴 MESSAGE 74 ROW 3 — THE NATIONAL-ID REVEAL IS NOT A DESTINATION ANY MORE.
       *
       * Message 70: «national-ID reveal becomes an action inside the customer and employee files,
       * not a sidebar item», and her walk: «مش حاسة انو موقعها هون بالقائمة الجانبية».
       *
       * ⚠️ WHAT USED TO STAND HERE, AND WHY IT WAS RIGHT AT THE TIME. The entry read
       * «A separate entry rather than a section on `/employees`, for the same reason: that screen
       * is gated on a code its only holder does not have» — true of the nav AS IT STOOD, because
       * `employee.national-id.reveal` is COMPLIANCE_OFFICER's alone and that role holds no
       * `employee.read`.
       *
       * ⟶ Row 3 changes the NAV rather than accepting it. `/employees` is an ANY-OF below, and a
       *   reader holding only the reveal code lands on the narrow search instead of the register —
       *   decision 170 ruling 1, the same widening `/settings/working-calendar` took in message 73.
       */
    ],
  },
  {
    labelKey: 'navGroupOperations',
    icon: 'building',
    items: [
      /* MODULE 12 — one training register: professional, AML and security awareness. */
      {
        href: '/training',
        icon: 'mortarboard',
        labelKey: 'navTraining',
        permissions: ['training.read', 'training.record'],
      },
      // ط١٢١ — what waits for a second person, where it stands and whom it waits for.
      {
        href: '/approvals',
        icon: 'approval-steps',
        labelKey: 'navApprovals',
        // Whoever asks for one of the kinds that take a second person, or answers it.
        permissions: [
          'customer.bulk-import',
          'policy.check',
          'kyc.capture',
          'kyc.approve',
          'recommendation.draft',
          'recommendation.approve',
          'endorsement.apply',
          'refund.approve',
          'claim-money.record',
          'claim-money.excess.approve',
          'carried-premium.pay.request',
          'carried-premium.pay.approve',
          'uncollected-debt.close.request',
          'uncollected-debt.close.approve',
          'voucher.cancel.request',
          'voucher.cancel.approve',
          'ledger.entry.prepare',
          'ledger.entry.approve',
          'commission-override.raise',
          'commission-override.approve',
          'complaint.log',
          'complaint.close',
          'dsr.handle',
          'dsr.close',
          'data-sharing.request',
          'data-sharing.approve',
          'vendor.update',
          'dpa.approve',
          'retention-schedule.update',
          'retention-schedule.confirm',
          'retention.dispose.nominate',
          'retention.dispose.approve',
          'backup-deletion.request',
          'backup-deletion.approve',
          'sanctions.screen',
        ],
        organizationTypes: ['BROKERAGE_OFFICE'],
      },
      // ط١٧٨ — every employee's own work, so no permission.
      {
        href: '/work-hand-overs',
        icon: 'hand-over',
        labelKey: 'navWorkHandOvers',
        organizationTypes: ['BROKERAGE_OFFICE'],
      },
      {
        href: '/employees',
        icon: 'person-card',
        labelKey: 'navEmployees',
        /*
         * 🔴 AN ANY-OF — MESSAGE 74 ROW 3, DECISION 170 RULING 1.
         *
         * `employee.national-id.reveal` is held by a role with NO `employee.read`, so gating this
         * entry on the read alone left the one reader trusted with the reveal unable to find the
         * only screen that offers it. ⚠️ That is `new-permission-mark.config.spec.ts`'s defect from
         * the far end and the `consent-text` one before it: a reader who may perform the act and
         * cannot reach the page.
         *
         * ⛔ The SCREEN still refuses the register to a reader without the read — the widening is
         * about finding the door, never about what is behind it.
         */
        permissions: ['employee.read', 'employee.national-id.reveal'],
      },
      {
        href: '/vendors',
        icon: 'truck',
        labelKey: 'navVendors',
        permissions: ['vendor.read'],
      },
      {
        href: '/information-assets',
        icon: 'database',
        labelKey: 'navInformationAssets',
        permissions: ['information-asset.manage'],
      },
      {
        href: '/documents',
        icon: 'folder',
        labelKey: 'navDocuments',
        permissions: ['document.read'],
      },
      {
        href: '/bcp-dr-plans',
        icon: 'lifebuoy',
        labelKey: 'navBcpDrPlans',
        permissions: ['bcp-dr.manage'],
      },
      {
        href: '/knowledge-base',
        icon: 'lightbulb',
        labelKey: 'navKnowledgeBase',
        permissions: ['kb.publish'],
      },
    ],
  },
  {
    labelKey: 'navGroupAdmin',
    icon: 'settings',
    items: [
      {
        href: '/access-recertification',
        icon: 'recheck',
        labelKey: 'navAccessRecertification',
        // BOTH codes, because the screen carries two different people's work and the list is
        // OR-ed. Measured: of the three roles holding `access-recertification.cycle.start`, two
        // (OFFICE_ADMINISTRATOR, SYSTEM_SECURITY_ADMINISTRATOR) hold no `.review` — so with only
        // `.review` here they had no navigation route to the start-cycle control they hold, nor
        // to the administrator review record gated on the same code. Same reasoning as
        // `/settings/roles` taking `role.read` below: name the codes a screen actually serves.
        permissions: [
          'access-recertification.review',
          'access-recertification.cycle.start',
        ],
      },
      {
        href: '/settings/users',
        icon: 'user-gear',
        labelKey: 'navUserAdmin',
        permissions: ['user.manage'],
      },
      // Both holders of `customer.bulk-import` are administrator roles, and neither holds any code
      // that reads a customer — so this cannot sit on `/customers`, a screen they cannot use.
      // MODULE 3 item 11: whoever corrects the refused rows opens the same screen.
      {
        href: '/settings/customer-import',
        icon: 'download',
        labelKey: 'navCustomerImport',
        permissions: ['customer.bulk-import', 'customer-import.correct'],
      },
      // Gated on the READ, not the manage: four roles may see whether the office's mailbox works
      // and two may change it, so a Manager or an Executive gets the status and no controls.
      // Both already see this group (they hold `access-recertification.review`), so every holder
      // of the read has a route to it.
      // MODULE 0 ITEM (j) — the provider dashboard. In the ADMINISTRATION group because its only
      // holder is the systems administrator role, which already sees this group (it holds
      // `access-recertification.review`), so every holder of the code has a route to the screen —
      // § 1.61's rule, measured against the seeded grid rather than assumed.
      //
      // Not on `/regulatory-compliance`, which is the office's OWN licence: this screen is about
      // every OTHER office, and putting a cross-office table on a single-office screen is how a
      // reader stops noticing which one they are looking at.
      {
        href: '/provider-offices',
        icon: 'offices',
        labelKey: 'navProviderOffices',
        permissions: ['provider.office-state.read'],
      },
      /*
       * 🔴 OWNER DECISION 135 — «الأرقام القانونية», the platform operator's own screen.
       *
       * In ADMINISTRATION beside the provider's other screens, and gated on the PLATFORM code
       * that guards all three of its routes. MEASURED: `provider.legal-value.declare` is held by
       * `PLATFORM_OPERATOR` in the provider organization and by NO role in any brokerage office,
       * which is what makes this entry invisible to every office — § 1.61's rule, measured against
       * the seeded grid rather than assumed.
       *
       * ⚠️ IT IS NOT A SECTION ON `/provider-offices`, for that screen's own stated reason one
       * entry up: that one is about every OTHER office, and this is about the instrument. Putting
       * the law's own figures inside a cross-office table is how a reader stops noticing which of
       * the two they are looking at.
       */
      {
        href: '/provider-legal-values',
        icon: 'balance-note',
        labelKey: 'navProviderLegalValues',
        permissions: ['provider.legal-value.declare'],
      },
      // Ledger ط١٧٥ — the lists every office chooses from, which the provider keeps.
      {
        href: '/provider-reference-lists',
        icon: 'choice-list',
        labelKey: 'c2RefNav',
        permissions: ['provider.legal-value.declare'],
      },
      // Ledger ط٣١٨ — the insurance companies' general forms, which the provider keeps too.
      {
        href: '/provider-insurer-forms',
        icon: 'form-copies',
        labelKey: 'c2GfNav',
        permissions: ['provider.legal-value.declare'],
      },
      /*
       * MODULE 0-ب ITEM (f), COMPANY HALF — gated on the ORGANIZATION TYPE and on no permission,
       * because `GET /company/registry-record` has none: it asks whether the caller IS the company
       * whose record it shows. Leaving `permissions` off alone would mean ALWAYS VISIBLE, so every
       * brokerage user would be shown a card that answers 403 — the exact defect this file's header
       * records as measured and shipped once already.
       *
       * It sits in ADMINISTRATION beside the operator's own screens rather than in a group of its
       * own: a company administrator holds six self-administration codes, so this is the only other
       * destination it will ever see, and a one-item group for it would read as a product area.
       */
      /*
       * 🔴 MODULE 19, PART 1 — THE INSURANCE COMPANY'S INCOMING REQUESTS, AND BOTH GATES AT ONCE.
       *
       * The first destination here that needs a code AND a type. The `gate.*` codes are
       * INSURANCE_COMPANY-scoped, so no brokerage role can be granted one (the api refuses
       * `INSURANCE_COMPANY_CODE_CANNOT_BE_GRANTED`) — but a fixture or a stale session could
       * still carry one, and the type gate is what keeps the card off a brokerage's screen then.
       *
       * ⚠️ EVERY CODE THAT OPENS A TAB, not only those that read a request: `gate.figures.read` and
       * `gate.pricing-mode.declare` each open a TAB of this same screen, and a company's analyst
       * holding the figures code alone must still find the door. The screen itself asks for the
       * request list only on behalf of a reader who holds one of the five.
       *
       * It sits beside «سجلّ شركتنا» for that entry's own measured reason: a company sees this
       * group and no other, and a one-item group would read as a product area.
       */
      {
        href: '/company-gate',
        icon: 'gate-in',
        labelKey: 'navCompanyGate',
        permissions: [
          'gate.request.read',
          'gate.request.handle',
          'gate.quotation.prepare',
          'gate.quotation.approve',
          'gate.application.handle',
          'gate.figures.read',
          'gate.pricing-mode.declare',
          'gate.policy.issue',
          'gate.renewal-notice.send',
          'gate.receivable.record',
          'gate.company-profile.manage',
        ],
        organizationTypes: ['INSURANCE_COMPANY'],
      },
      {
        href: '/company-record',
        icon: 'id-card',
        labelKey: 'navCompanyRecord',
        organizationTypes: ['INSURANCE_COMPANY'],
      },
      // MODULE 0-ب ITEM (d) — registering an office. Beside the provider dashboard because both
      // are the platform operator's, and in ADMINISTRATION for the same measured reason: this code
      // is PLATFORM-scoped and held only by the provider, which already sees this group.
      //
      // Its own destination rather than a control on `/provider-offices`: that screen reads every
      // office's state and this one creates a tenant, and a create button on a cross-office report
      // is a control whose blast radius does not match what the reader is looking at.
      {
        href: '/provider-register-office',
        icon: 'plus',
        labelKey: 'navProviderRegisterOffice',
        permissions: ['provider.office.register'],
      },
      // MODULE 0-ب ITEM (e) — the other kind of tenant. Its own destination rather than a tab on the
      // office one: the two forms share perhaps half their fields, and a reader who has mistaken which
      // they are filling in has already made the only mistake this screen can make.
      {
        href: '/provider-register-insurer',
        icon: 'plus-building',
        labelKey: 'navProviderRegisterInsurer',
        permissions: ['provider.insurer.register'],
      },
      {
        href: '/settings/email',
        icon: 'at',
        labelKey: 'navEmailIntegration',
        permissions: ['email.integration.read'],
      },
      // `role.read`, not a write code: a caller who may look at the office's
      // roles but not change them gets the screen read-only rather than no link
      // at all. That is the whole reason the prep step split those two names.
      {
        href: '/settings/roles',
        icon: 'key',
        labelKey: 'navRoleAdmin',
        permissions: ['role.read'],
        /*
         * ITEM 7 — THE DOOR IS CLOSED TO THE PROVIDER, and a permission gate cannot close it.
         *
         * The provider holds `role.read` (and create/update/deactivate) deliberately: module 0
         * item (b) gave it self-administration over its own users and roles. So the code does not
         * separate it from an office, and withdrawing the code would take away a capability rather
         * than hide a screen.
         *
         * What makes the screen wrong for the provider is the MATRIX, not the permission.
         * `buildMatrix` skips every PLATFORM-scoped code — correct for an office, and exactly
         * inverted here: the provider is shown all the office codes it will never use and not the
         * five PLATFORM codes its own role actually holds. Inverting or parameterising that filter
         * was considered and REFUSED by decision; the screen for the provider's own capabilities
         * does not exist, which is recorded in the deferred register rather than half-built.
         *
         * An ALLOW-list rather than a new deny-list field: one mechanism for one concept, and it
         * fails CLOSED, so a fourth organization type is hidden until somebody decides it belongs.
         * The cost was measured before choosing — `canReach` hides a type-naming destination when
         * the type is unknown, and only ONE of the 116 web specs reads this destination through
         * `canReach` (`home-launcher.spec.ts`; the other three reach the screen with `page.goto`,
         * which this gate does not govern).
         */
        organizationTypes: ['BROKERAGE_OFFICE', 'INSURANCE_COMPANY'],
      },
      {
        href: '/settings/duty-segregation',
        icon: 'split',
        labelKey: 'navDutySegregation',
        // BOTH codes, and the two see different screens: the office administrator can declare the mode,
        // while Compliance / Executive / the external auditor can only read it — which is the separation the
        // API enforces and the reason the read is deliberately open to the second group. A single gate here
        // would hide the office's own posture from the people who review the acts it permits.
        permissions: [
          'duty-segregation.mode.declare',
          'internal-controls.view',
        ],
      },
      {
        href: '/settings/approval-chains',
        icon: 'chain-links',
        labelKey: 'navApprovalChains',
        permissions: [
          'duty-segregation.mode.declare',
          'internal-controls.view',
        ],
        organizationTypes: ['BROKERAGE_OFFICE'],
      },
      {
        href: '/settings/insurance-lines',
        icon: 'bars',
        labelKey: 'navInsuranceLines',
        // BOTH write codes, following org-units: today OFFICE_ADMINISTRATOR holds
        // each, and a future role holding only one still gets in with the column it
        // cannot use rendered read-only. Gating on `insurer.read` instead would put
        // the link in front of six roles that can change nothing here.
        permissions: ['insurance-line.create', 'insurance-line.update'],
      },
      {
        // Owner decision 252 item 1 — the office's own questions beside the system's.
        href: '/settings/needs-questionnaire',
        icon: 'question-list',
        labelKey: 'navNeedsQuestionnaire',
        permissions: ['needs-questionnaire.manage'],
      },
      {
        href: '/settings/job-titles',
        icon: 'name-plate',
        labelKey: 'navJobTitles',
        permissions: ['job-title.manage'],
      },
      {
        // Module 18 item 2 — how long before its end the office starts on a renewal.
        href: '/settings/renewal',
        icon: 'renew-window',
        labelKey: 'navRenewalWindow',
        permissions: ['renewal.window.manage'],
      },
      {
        // Module 11 item 13 — a copy of everything the office has, for the day it leaves.
        href: '/settings/office-copy',
        icon: 'box-out',
        labelKey: 'navOfficeCopy',
        permissions: ['office-data.export'],
      },
      {
        href: '/settings/org-units',
        icon: 'tree',
        labelKey: 'navOrgUnits',
        // Either code opens the screen; each column renders only for the one that gates it. A single
        // gate here would hide branches from someone who may read them but not departments.
        permissions: ['department.read', 'branch.read'],
      },
    ],
  },
];

/*
 * Navigation order per role — the whole of what "ordered by how often it is used"
 * means in this pass, and it is a FIXED, role-informed order rather than a
 * measured one. That is not a shortcut; it is what the data supports. There is
 * no page-view telemetry anywhere in apps/web, and AuditLogEntry's READ action
 * is written at only 27 deliberate sites, weighted towards reporting screens —
 * so ordering by it would rank dashboards top precisely because dashboards are
 * what log reads. A Manager does not even hold `audit-log.read`. Real
 * per-user ordering needs its own data-collection decision (and the DPO in the
 * room, since it is employee monitoring); see the plan.
 *
 * A role absent from this map falls back to NAV_GROUPS' declaration order.
 */
export type RoleNavOrder = {
  /** Every group key, so the order stays defined if a permission changes and
   *  a group this role cannot currently see starts rendering. */
  groups: readonly TranslationKey[];
  /**
   * Hrefs lifted to the top of THEIR OWN group for this role.
   *
   * Item order is otherwise global, deliberately — a second per-role item
   * taxonomy is exactly the duplicated structure this file's header argues
   * against. But one item genuinely changes meaning with the reader:
   * /dashboards/executive is the screen an Executive opens first and the one a
   * Manager opens last, and it cannot be both eighth and first in a single
   * global list. A short list of exceptions carried on the SAME per-role
   * entry as the group order is the smallest thing that expresses it — one
   * place to look for "what is different for this role", rather than two
   * parallel maps to keep in step.
   */
  hoist?: readonly string[];
};

/**
 * The house order, for every role.
 *
 * This was the Branch/Department Manager's own order and nobody else's. Every
 * other role except Executive fell through to the DECLARATION order of
 * `NAV_GROUPS` — which is an artefact of how the file was written, not a
 * decision about what an officer needs first. That is what made a manager's
 * sidebar look considered and everyone else's look arbitrary: not one pixel of
 * styling (there is no role-conditional styling anywhere in this component —
 * every role renders the same `sidebarStyle`, the same `<details>` groups and
 * the same link styles), purely the order the groups came out in.
 *
 * Work first, administration last. It reads correctly for a Claims Officer or
 * a Finance Officer for the same reason it reads correctly for a Manager: the
 * groups a role cannot see are filtered out before this order is applied, so a
 * role simply gets its own subset of the same sequence.
 */
export const DEFAULT_NAV_ORDER: RoleNavOrder = {
  groups: [
    'navGroupClients',
    'navGroupNewBusiness',
    'navGroupPolicies',
    'navGroupService',
    'navGroupFinance',
    'navGroupDashboards',
    'navGroupPerformance',
    'navGroupCompliance',
    'navGroupOperations',
    'navGroupPrivacy',
    'navGroupAdmin',
  ],
};

export const NAV_ORDER_BY_ROLE: Readonly<Record<string, RoleNavOrder>> = {
  // An Executive reads the numbers first and the pipeline afterwards — the
  // mirror image of the Manager, who lives in the book and checks the numbers.
  // Operations and Privacy render for neither role today; they are listed so a
  // future permission grant does not land them in an arbitrary position.
  EXECUTIVE_MANAGEMENT: {
    groups: [
      'navGroupDashboards',
      'navGroupPerformance',
      'navGroupFinance',
      'navGroupPolicies',
      'navGroupClients',
      'navGroupNewBusiness',
      'navGroupService',
      'navGroupCompliance',
      'navGroupOperations',
      'navGroupPrivacy',
      'navGroupAdmin',
    ],
    hoist: ['/dashboards/executive'],
  },
};

/** Self-service account security. Never gated — see the note above. */
export const SECURITY: Destination = {
  href: '/settings/security',
  icon: 'lock',
  labelKey: 'navSecurity',
};

/**
 * Can this reader reach a destination, named by its href?
 *
 * 🔴 IT EXISTS SO A SCREEN CAN ASK WITHOUT HOLDING A CODE — owner decision 199 ruling 2, item 13,
 * and the reason is `scripts/generate-screen-permission-sets.mjs`: it scans a page for permission
 * CODE LITERALS, and `screensWithCodes()` offers every screen with a non-empty set in the role
 * administrator's GRANT list. Writing `hasPermission(user, 'customer.bulk-import')` in
 * `/customers` put that code into `/customers`' set, so granting «the customers screen» would have
 * begun handing out the ability to import an office's entire back-book. That is an access-scope
 * change, which owner decision 195 ruling 6 names as one of the three things to stop for.
 *
 * ⟶ A screen that wants to say «you can get there from here» asks whether the DESTINATION is
 * reachable. No literal, no new slot, and the question is asked where the answer already lives.
 *
 * ⛔ Returns false for an href that is not a destination, rather than throwing: a caller naming a
 * route that was renamed should quietly stop offering a link, not break the screen it is on.
 */
export function canReachHref(
  user: Parameters<typeof canReach>[0],
  href: string,
): boolean {
  for (const group of DESTINATION_GROUPS) {
    for (const item of group.items) {
      if (item.href === href) return canReach(user, item);
    }
  }
  return false;
}
