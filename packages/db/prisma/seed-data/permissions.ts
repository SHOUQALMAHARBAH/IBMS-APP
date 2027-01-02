import { RoleName } from "@prisma/client";

/**
 * Part 5.1 / Process #40 — the full permission grid. One independent
 * permission code per sensitive action named in the Part C business-module
 * backlog (74 processes across 8 domains) plus Part D (PDPL/M-series) and
 * the admin/RBAC surface this task itself adds.
 *
 * Naming convention: `<entity>.<action>`, read/list actions end in `.read`
 * or `.view` (see the EXTERNAL_AUDITOR test in permissions.spec.ts, which
 * relies on that suffix to assert the role is read-only by construction,
 * not by a hand-maintained exclusion list).
 *
 * Role assignment follows the Can/Cannot table in
 * ibms-brain/meta/context/roles-and-segregation-of-duties.md. Where that
 * table's "Cannot" column is instance-level (e.g. "cannot approve their OWN
 * refund") rather than role-level, the permission is still granted to the
 * role — instance-level maker != checker enforcement is
 * ibms-brain/meta/lex/maker-checker-segregation.md's job (backlog item A.5),
 * not this grid's.
 *
 * Part C business modules (Lead, Policy, Claim, ...) have no application
 * code yet — these codes exist now so each module adopts an existing code
 * instead of inventing one when it lands.
 *
 * ## No code in this grid may have an effect outside the granting office
 *
 * Every permission here is granted BY an office TO its own roles, so its effect
 * must stop at that office. A code that seems to need a wider effect is a sign
 * that the MODEL it acts on is scoped wrongly — the cure belongs at the table, not
 * in a special case on the permission.
 *
 * `insurer.form.map` is the case that proved it, and it is worth knowing because
 * the wrong fix was nearly built. `InsurerFormTemplate` hung off the GLOBAL
 * `InsurerMaster`, so mapping a submission form changed what every other office
 * would submit against — and the Phase 3 permission matrix let any office grant
 * itself that code. The proposed fix was a `Permission.scope` column with a
 * server-side refusal and a matrix filter: real machinery to make one permission
 * special.
 *
 * What actually fixed it was scoping the TEMPLATE to the office, after which the
 * code's effect no longer crossed anything and the scope column had zero cases —
 * leaving only a guard testable against a fabricated violation invented so it had
 * something to refuse. If a genuinely platform-wide capability is ever needed, the
 * column is the same work then, with a real case to test against.
 *
 * ## The constructive form of the same rule: ABSENCE beats a guard
 *
 * A table the application cannot write cannot be a channel between offices.
 *
 * That is the stronger statement, and it is available more often than it looks.
 * Permission-based protection asks a guard to be right on every path, for every
 * caller, forever; absence asks nothing of anyone, and there is no code to review
 * because there is no code. So when a shared resource has to be readable by every
 * office, prefer making it UNWRITABLE by the application over making it writable
 * behind a strict code.
 *
 * `InsuranceLine` — the 32 standard insurance lines — is built that way and is the
 * reference case. It is global, every office reads it, and it has no write route at
 * all: no endpoint, no service method, no repository method. Rows arrive from
 * `seed.ts` and change in a release. An office that needs a line the list lacks adds
 * an `OfficeInsuranceLine`, which is tenant-scoped like everything else. Note what
 * did NOT have to be invented: no `insurance-line.manage` code, no platform-admin
 * surface, and no test proving a guard refuses the wrong office — because nothing
 * can reach the table to be refused.
 */
export interface PermissionSeed {
  code: string;
  module: string;
  description: string;
  /** Module 0 item (j). Omitted = OFFICE, which is the non-widening default — see the header. */
  scope?: "OFFICE" | "PLATFORM" | "INSURANCE_COMPANY";
  /**
   * 🔴 WHEN THIS CODE ARRIVED — OWNER DECISION 131's «جديدة» mark. An ISO date, `YYYY-MM-DD`.
   *
   * OMITTED means the code PREDATES the mark and is never marked. That is the right answer for
   * the catalogue as it stood when the column landed and the wrong answer for anything added
   * afterwards, so `permissions.spec.ts` pins the number of undated codes in BOTH directions:
   * ship a new code with no date and it says so by name; backdate an old one and it says that.
   *
   * ⛔ IT IS NOT «when this row was first inserted». A database stamping its own insert time
   * would make the date differ per environment, so an office on one database would see a mark
   * that an identical office on another would not. The catalogue is the authority and the seed
   * writes this on the UPDATE branch too, for the same reason `scope` is written there.
   */
  introducedAt?: string;
  /** Role machine names. Typed as `string`, not `RoleName`, because
   *  `OFFICE_ADMINISTRATOR` is a seeded role deliberately outside the legacy
   *  enum — see `roles.ts`. `permissions.spec.ts` still checks every entry
   *  against the roles actually seeded, so a typo cannot create a phantom role;
   *  that check, not the enum, is what catches it now. */
  roles: string[];
}

const SALES = RoleName.SALES_RELATIONSHIP_OFFICER;
const PLACEMENT = RoleName.PLACEMENT_TECHNICAL_OFFICER;
const POLICY_CHECK = RoleName.POLICY_CHECKING_OFFICER;
const CLAIMS = RoleName.CLAIMS_OFFICER;
const FINANCE = RoleName.FINANCE_COLLECTIONS_OFFICER;
const COMPLIANCE = RoleName.COMPLIANCE_OFFICER;
const MANAGER = RoleName.BRANCH_DEPARTMENT_MANAGER;
const DPO = RoleName.DATA_PROTECTION_OFFICER;
const ADMIN = RoleName.SYSTEM_SECURITY_ADMINISTRATOR;
const EXEC = RoleName.EXECUTIVE_MANAGEMENT;
const AUDITOR = RoleName.EXTERNAL_AUDITOR;
/** Not a `RoleName`: the office administrator is a seeded role outside the legacy
 *  enum. Its 22 grants are a strict subset of `ADMIN`'s, which is what makes the
 *  migration that hands it to every existing administrator a zero-delta change —
 *  `permissions.spec.ts` asserts that subset property. */
const OFFICE_ADMIN = "OFFICE_ADMINISTRATOR";

// ----------------------------------------------------------------------
// Domain A — Commercial / Front Office (Processes 1-10)
// ----------------------------------------------------------------------
const commercialFrontOffice: PermissionSeed[] = [
  {
    code: "lead.create",
    module: "commercial-front-office",
    description: "Create a Lead",
    roles: [SALES],
  },
  {
    code: "lead.list.read",
    module: "commercial-front-office",
    description: "List/filter leads",
    roles: [SALES, MANAGER, EXEC],
  },
  {
    code: "lead.transition",
    module: "commercial-front-office",
    description: "Transition LeadStatus",
    roles: [SALES],
  },
  {
    code: "prospect.capture",
    module: "commercial-front-office",
    description: "Convert/qualify a Lead into a Prospect",
    roles: [SALES],
  },
  {
    code: "prospect.read",
    module: "commercial-front-office",
    description: "List/read Prospect profiles",
    roles: [SALES, MANAGER, EXEC],
  },
  {
    // MODULE 3 item 5 (owner decision 213 rulings 3-4). ⛔ One code for the whole of it, held in the
    // demo offices only and named in no new-office template.
    code: "customer.disability.manage",
    module: "customer",
    introducedAt: "2026-12-27",
    description:
      "Read and record a customer's disability, and store and open the medical report behind it; every opening is written to the audit trail. It does not permit any other change to the customer's file",
    roles: [SALES],
  },
  // MODULE 4 — the mandate. Demo offices only, in no new-office template (decision 131).
  {
    code: "mandate.read",
    module: "customer",
    scope: "OFFICE",
    introducedAt: "2026-12-27",
    description:
      "Read a customer's mandates: what was agreed, its text, lines and dates, its history, the signed paper, and the acts done without one",
    roles: [SALES, PLACEMENT, CLAIMS, COMPLIANCE, MANAGER],
  },
  {
    code: "mandate.request",
    module: "customer",
    scope: "OFFICE",
    introducedAt: "2026-12-27",
    description:
      "Ask a customer for a mandate by e-mail, send its link again or cancel the request, store a mandate the customer signed on paper, and write the reason for an act done without one. It never confirms a mandate for the customer",
    roles: [SALES, CLAIMS],
  },
  {
    code: "mandate.withdraw",
    module: "customer",
    scope: "OFFICE",
    introducedAt: "2026-12-27",
    description:
      "Record that a customer withdrew a mandate. There is no condition and no fee, and the withdrawal is not undone",
    roles: [SALES, CLAIMS, COMPLIANCE],
  },
  {
    code: "mandate-text.publish",
    module: "customer",
    scope: "OFFICE",
    introducedAt: "2026-12-27",
    description:
      "Write this office's own mandate text and its claims-collection text. Every save is a new version, and mandates already given keep the text the customer saw",
    roles: [COMPLIANCE],
  },
  {
    // MODULE 3 item 11 (owner decisions 208 and 213). Demo offices only, in no new-office template.
    // SALES holds it because the service also asks for customer.create or customer.update.
    code: "customer-import.correct",
    module: "customer",
    introducedAt: "2026-12-27",
    description:
      "Correct or drop a refused row of a customer import on screen; a corrected row becomes a customer. Needs customer.create or customer.update beside it",
    roles: [SALES],
  },
  {
    code: "customer.bulk-import",
    module: "customer",
    description:
      "Load an office legacy customer file (Part III §7) — a bulk write path, distinct from creating one customer",
    // Deliberately NOT customer.create, which Sales holds. Creating one
    // customer at intake and loading an office entire back-book are different
    // acts: this one writes hundreds of rows in a single unreviewed
    // transaction and marks every one of them as never having passed KYC.
    // It is a platform-onboarding action, so it sits with the administrator
    // who onboards the office, not with the officers who work the book.
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "customer.create",
    module: "commercial-front-office",
    description: "Create a Customer (individual/corporate)",
    roles: [SALES],
  },
  // IMPROVEMENTS § 3.14 — a customer record had NO update path at all, which is also why a PDPL
  // CORRECTION request could only be closed by attestation. This covers the three fields with no
  // regulatory consequence. Name, date of birth, nationality and identity numbers are NOT here: Jordan's
  // AMLU requires screening "upon KYC reviews or changes to a customer's information", so changing one of
  // those is a screening event and ships only with the re-screening mechanism.
  // https://amlu.gov.jo/EN/Pages/Frequently_Asked_Questions
  {
    code: "customer.update",
    module: "commercial-front-office",
    description:
      "Correct a customer's contact details — phone, email and registered address. Does NOT cover name, date of birth, nationality or identity numbers: changing one of those is a screening event under the AMLU rules, not an edit",
    roles: [SALES],
  },
  {
    code: "kyc.capture",
    module: "commercial-front-office",
    description: "Capture KYC data and supporting documents",
    roles: [SALES],
  },
  {
    code: "ubo.record",
    module: "commercial-front-office",
    description: "Record Ultimate Beneficial Owners for a corporate customer",
    roles: [SALES, COMPLIANCE],
  },
  {
    code: "screening.run",
    module: "commercial-front-office",
    description: "Run a sanctions screening for a customer",
    roles: [COMPLIANCE],
  },
  {
    code: "kyc.edd.trigger",
    module: "commercial-front-office",
    description:
      "Trigger the enhanced due-diligence path on a high-risk result",
    roles: [COMPLIANCE],
  },
  {
    code: "kyc.approve",
    module: "commercial-front-office",
    description:
      "Approve a KYC file and activate the Customer (maker/checker: capturer != approver)",
    roles: [COMPLIANCE],
  },
  {
    // The PATCH route rode on `needs-assessment.create`, so correcting an assessment required the
    // permission to raise one. Held by the same role today — this splits the capability, it does not
    // move it.
    code: "needs-assessment.update",
    module: "commercial-front-office",
    description: "Correct a needs assessment before it is submitted",
    roles: [SALES],
  },
  {
    code: "needs-assessment.create",
    module: "commercial-front-office",
    description: "Capture a Needs Assessment questionnaire",
    roles: [SALES],
  },
  {
    code: "needs-assessment.read",
    module: "commercial-front-office",
    description: "List/read Needs Assessments",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "needs-assessment.approve",
    module: "commercial-front-office",
    description:
      "Review and approve a Needs Assessment before linking to an Opportunity/RFQ",
    roles: [MANAGER],
  },
  {
    // The asset routes — add, correct, remove — all rode on `risk-profile.create`. There is no
    // deactivate route for a risk profile, so no `risk-profile.deactivate` is declared: a code nothing
    // can exercise is worse than an umbrella, because it reads as a capability that exists.
    code: "risk-profile.update",
    module: "commercial-front-office",
    description: "Add, correct and remove the insured assets on a risk profile",
    roles: [SALES, PLACEMENT],
  },
  {
    code: "risk-profile.create",
    module: "commercial-front-office",
    description: "Capture a detailed risk survey (Risk Profile/Asset)",
    roles: [SALES, PLACEMENT],
  },
  {
    code: "risk-profile.read",
    module: "commercial-front-office",
    description: "List/read Risk Profiles",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "program.assemble",
    module: "commercial-front-office",
    description:
      "Assemble a multi-line Insurance Program from risk-assessment results",
    roles: [PLACEMENT],
  },
  {
    code: "program.read",
    module: "commercial-front-office",
    description: "List/read Insurance Programs",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "cross-sell.read",
    module: "commercial-front-office",
    description: "List/read cross-sell opportunities",
    roles: [SALES, MANAGER, EXEC],
  },
  {
    code: "cross-sell.detect",
    module: "commercial-front-office",
    description: "Run an on-demand cross-sell gap scan for a customer",
    roles: [SALES, MANAGER],
  },
  {
    code: "cross-sell.convert",
    module: "commercial-front-office",
    description: "Convert or dismiss a system-flagged cross-sell opportunity",
    roles: [SALES],
  },
  {
    code: "up-sell.read",
    module: "commercial-front-office",
    description: "List/read up-sell recommendations",
    roles: [SALES, MANAGER, EXEC],
  },
  {
    code: "up-sell.detect",
    module: "commercial-front-office",
    description: "Run an on-demand under-insurance scan for a customer",
    roles: [SALES, MANAGER],
  },
  {
    code: "up-sell.convert",
    module: "commercial-front-office",
    description: "Convert or dismiss a system-flagged up-sell recommendation",
    roles: [SALES],
  },
  {
    code: "interaction.log",
    module: "commercial-front-office",
    description: "Log a customer interaction (meeting/call/email/...)",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE, COMPLIANCE, MANAGER],
  },
  {
    // The customer counterpart of `employee.national-id.reveal`, and the same
    // gap: `POST /customers/:id/reveal-field` was gated on
    // `customer.360-view.read` — the same code that gates reading the customer at
    // all — so all five holders of that could reveal a national ID.
    //
    // This is enforced PER FIELD rather than per route, and the difference from
    // the employee split is deliberate. The employee route can only ever reveal a
    // national ID, so its route gate IS its field gate. The customer route also
    // reveals contactPhone and contactEmail, which a Sales/Relationship Officer
    // needs for ordinary work on their own customer — gating the whole route to
    // Compliance would have stopped an officer seeing their own customer's phone
    // number. So `customer.360-view.read` still governs the route and the contact
    // fields, and this code is additionally required for the national ID alone.
    code: "customer.national-id.reveal",
    module: "customer",
    description:
      "Reveal a customer's unmasked national ID with a written justification (Part 10.2 Highly Confidential; the contact fields on the same endpoint stay under customer.360-view.read)",
    roles: [COMPLIANCE],
  },
  {
    // FINDING A CUSTOMER IS NOT READING ONE.
    //
    // `GET /customers` was gated on `customer.360-view.read`, the same code as the aggregated view, because
    // no narrower customer read existed. So PLACEMENT/CLAIMS/FINANCE could log an interaction against a
    // customer they could not list, and the two administrator roles could bulk-import hundreds of customers
    // and then not see one.
    //
    // The rejected alternative is the instructive half: widening `customer.360-view.read` to those five
    // roles was one line and would have handed them the history, the programmes, the risk profiles, the UBO
    // register and the reveal endpoint. Same shape as `employee.national-id.reveal`'s narrow search — an
    // operational path that does not open the directory.
    //
    // Held by ten of the eleven seeded roles. The DPO is the omission and it is deliberate: the roles here
    // are exactly the three source sets (360-view holders, so nobody loses the list; interaction.log; and
    // bulk-import), and the DPO is in none of them. Migration 20261105100000 asserts all three directions.
    code: "customer.read",
    module: "commercial-front-office",
    description:
      "List customers and read a customer's basic identity — the path for finding a customer. Does NOT cover the aggregated 360° view, the UBO register, the document list or revealing a masked field, all of which stay under customer.360-view.read",
    roles: [
      SALES,
      MANAGER,
      EXEC,
      COMPLIANCE,
      AUDITOR,
      PLACEMENT,
      CLAIMS,
      FINANCE,
      ADMIN,
      OFFICE_ADMIN,
    ],
  },
  {
    /*
     * 🔴 OWNER DECISIONS 185 AND 187 — «نقل العميل لموظف آخر». THE ONE PERMISSION CODE MESSAGE 66
     * MINTS, AND ITS NAME AND DESCRIPTION ARE BOTH HERS.
     *
     * Her ruling 1 states both: the name «نقل العميل لموظف آخر» and the description «يغيّر الموظف
     * المسؤول عن العميل أو العميل المحتمل أو المرتقب، بسبب مكتوب يُسجَّل، وكل ما للعميل ينتقل معه».
     * Both are sliced from `docs/decision-187-transfer-details-and-claims-first.md` at test time
     * (`permission-names.test.ts`), so neither can be edited here.
     *
     * ## ⛔ ONE CODE FOR ALL THREE RECORDS, WHICH IS RULING 2
     *
     * «تسري على الثلاثة … صلاحية واحدة وزرّ واحد بالشكل نفسه» — the customer
     * (`Customer.ownerUserId`), the lead (`Lead.ownerUserId`) and the prospect
     * (`Prospect.salesOwnerUserId`). ⛔ Three codes would make «who may reassign a book» three
     * different answers an office has to keep in step.
     *
     * The code is `customer.owner.transfer` because her own NAME says «العميل» and the family it
     * joins is the customer's; the description is what extends it to the other two, and
     * `transfer.service.ts` asserts all three paths read this one code.
     *
     * ## ⚠️ AND THE GRANT REACHES THE DEMO OFFICE ONLY, WHICH IS DECISION 131 INTACT
     *
     * Her ruling 2: «تنزل خضراء بلا أي دور ويُشعَر الأدمن … في مكتب العرض وحده يأخذها دور جاهز».
     * Measured in message 64 §4.1 and unchanged: the eleven legacy roles are seeded into
     * `DEFAULT_ORGANIZATION_ID` ALONE, so a grant here is a property of the DEMO office and a real
     * new office still starts with `OFFICE_ADMINISTRATOR` and nothing else.
     *
     * ⛔ BRANCH_DEPARTMENT_MANAGER ALONE, AND THAT IS MEASURED RATHER THAN PREFERRED. A transfer
     * is an act about somebody ELSE's book, so its holder must already be able to SEE every
     * owner's book — otherwise they would be reassigning records they cannot read, which is
     * decision 170's defect pointed at a write. Measured over the 12 seeded roles, exactly TWO
     * hold all four of `customer.all-owners.read`, `lead.all-owners.read`,
     * `customer.360-view.read` and `prospect.read`: BRANCH_DEPARTMENT_MANAGER and
     * EXECUTIVE_MANAGEMENT.
     *
     * ⟶ The MANAGER, because reassigning an officer's book is line-management work and the
     *   branch/department manager is the role whose job is the officers in their branch.
     *   ⛔ NOT the pair: decision 181 ruling 1's precedent is that a second grant with no word
     *   behind it does not ship, and EXECUTIVE_MANAGEMENT is an oversight role that holds the
     *   dashboards — an operational write there is a wider claim than her ruling makes.
     */
    code: "customer.owner.transfer",
    module: "commercial-front-office",
    /*
     * 🔴 DECISION 131's ARRIVAL MARK, AND `permissions.spec.ts` DEMANDED IT BY NAME — «231
     * codes carry no arrival date, expected 230. If you have just added a permission, give it
     * `introducedAt`».
     *
     * ⚠️ AND IT MATTERS MORE HERE THAN IT HAS FOR ANY CODE SO FAR. Message 64's
     * `check:permission-migrations` measurement found that EIGHT OF EIGHT migrations that ever
     * added a permission also back-filled its grant — so no shipped code has ever closed a button
     * somebody was already pressing. This one grants to nobody outside the demo office, which
     * means the MARK and the bell notification are the whole of how an office learns the control
     * exists at all.
     */
    introducedAt: "2026-12-02",
    description:
      "Transfer a Customer, Lead or Prospect to another responsible employee in the same office, with a mandatory written reason (owner decisions 185 and 187)",
    roles: [MANAGER],
  },
  {
    code: "customer.360-view.read",
    module: "commercial-front-office",
    // NOT widened when `customer.read` split off the list. It keeps `GET /customers/:id`,
    // `POST /customers/:id/reveal-field`, `GET /customers/:id/ubos` and `GET /customers/:id/documents`.
    description: "Read the aggregated 360° customer view",
    roles: [SALES, MANAGER, EXEC, COMPLIANCE, AUDITOR],
  },
];

// ----------------------------------------------------------------------
// Domain B — Insurance Operations (Processes 11-22)
// ----------------------------------------------------------------------
const insuranceOperations: PermissionSeed[] = [
  // Domain B is the Placement/Technical Officer's desk — `opportunity.create`
  // and `rfq.create` are PLACEMENT-only per meta/context/policy-lifecycle.md
  // ("Placement ... Manage RFQ"). The role-catalogue's illustrative "Sales
  // Officer initiates RFQ" line is not a maker/checker pairing, so scoping
  // market submission to Placement is a deliberate choice, not a violation.
  // Sales still gets the `.read` codes (they own the customer relationship).
  {
    code: "opportunity.create",
    module: "insurance-operations",
    description: "Create an Opportunity from a finalized Insurance Program",
    roles: [PLACEMENT],
  },
  {
    code: "opportunity.read",
    module: "insurance-operations",
    description: "List/read Opportunities",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "opportunity.set-target-threshold",
    module: "insurance-operations",
    description:
      "Set/clear the Opportunity's configurable premium threshold that triggers senior-officer approval of the recommendation (Process 16)",
    roles: [MANAGER, EXEC],
  },
  {
    code: "rfq.create",
    module: "insurance-operations",
    description: "Create an RFQ and select an insurer shortlist",
    roles: [PLACEMENT],
  },
  {
    code: "rfq.read",
    module: "insurance-operations",
    description: "List/read RFQs and insurer submissions",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    // The office's OWN insurer list — its relationships, contacts, credit terms
    // and product lines. NOT the same read as the global catalogue below, and
    // deliberately not folded into it: `insurer.master.read` describes companies
    // and leaks nothing about any office, while this one exposes one office's
    // commercial terms. One code for both would mean the auditor who may see the
    // shared catalogue also sees every credit term.
    //
    // Held by the roles that actually PICK an insurer — an RFQ shortlist, a
    // quotation, a comparison, a placement — AND by the office administrator,
    // which needs it to render the screen its own management permission acts on.
    // You cannot manage records you cannot list: an administrator holding
    // an insurer write code without this would get the controls on a
    // screen that renders nothing. The Phase 3 pair is the exact precedent —
    // `OFFICE_ADMINISTRATOR` holds `role.read` alongside the role write codes for the
    // same reason, and the Role screen is built on that split.
    //
    // `GET /rfqs/selectable-insurers` moved onto this from `rfq.create` — it reads
    // office insurers, and gating it on the create permission was a shortcut from
    // when it was the only consumer.
    code: "insurer.read",
    module: "insurance-operations",
    description:
      "Read this office's own insurer relationships — contacts, credit terms, financial strength and the lines they offer",
    roles: [SALES, PLACEMENT, MANAGER, EXEC, COMPLIANCE, AUDITOR, OFFICE_ADMIN],
  },
  // `insurer.relationship.manage` split. It covered TWO entities, so an honest split is five codes and
  // not four: the office's insurer records, and the insurance LINES those records carry. Mapping a line
  // onto "update an insurer" would have been a lie about what the code gates.
  //
  // `insurer.read` already exists and is the fourth insurer action. None of these covers writing the
  // GLOBAL catalogue — that is `insurer.master.manage`, which does not exist and which nobody would
  // hold by default if it did.
  {
    code: "insurer.create",
    module: "insurance-operations",
    description:
      "Register an insurer for this office, whether it is in the global catalogue or in none",
    roles: [OFFICE_ADMIN],
  },
  {
    code: "insurer.update",
    module: "insurance-operations",
    description:
      "Maintain this office's own record of an insurer and its relationship terms",
    roles: [OFFICE_ADMIN],
  },
  {
    // Also gates the impact read that precedes it: "what breaks if I deactivate this insurer" is part of
    // the deactivation decision, and reactivation is the same capability pointed the other way —
    // splitting them would leave someone able to stop dealing with an insurer and unable to undo it.
    code: "insurer.deactivate",
    module: "insurance-operations",
    description:
      "Stop and resume dealing with an insurer, and read the live impact of doing so",
    roles: [OFFICE_ADMIN],
  },
  {
    code: "insurance-line.create",
    module: "insurance-operations",
    description: "Add a line of business to this office's vocabulary",
    roles: [OFFICE_ADMIN],
  },
  {
    code: "insurance-line.update",
    module: "insurance-operations",
    description: "Correct a line of business this office added",
    roles: [OFFICE_ADMIN],
  },
  {
    // The cross-office DIRECTORY — every company any office has registered, as a lead
    // list. Its own code and not folded into `insurer.read`, because they answer
    // opposite questions: `insurer.read` is "who does MY office deal with, on what
    // terms", and this is "which companies exist at all". One code for both would mean
    // an office could not be given the market without also being given its own panel,
    // or vice versa.
    //
    // Audience: everyone who works on quoting and placement, plus the administrator who
    // registers insurers — the match-at-registration suggestion reads the same list.
    // Deliberately NOT Compliance or the External Auditor: neither has a reason to
    // browse the market, and a code nobody needs is a code somebody eventually holds.
    //
    // What it grants access to is a SECURITY DEFINER view with no office-scoped column
    // in it. The permission gates the route; the schema is what makes the boundary real.
    code: "insurer.directory.read",
    module: "insurance-operations",
    description:
      "Search the cross-office insurer directory — companies any office has registered, with their public contact details and the lines they offer. Never shows which offices deal with a company, or any office's commercial terms.",
    roles: [SALES, PLACEMENT, MANAGER, EXEC, OFFICE_ADMIN],
  },
  {
    code: "insurer.master.read",
    module: "insurance-operations",
    description:
      "Read the GLOBAL insurer master registry and the form mappings shared across every Organization (Part I §5). Carries no per-office commercial terms — those are on the tenant-scoped Insurer row.",
    roles: [SALES, PLACEMENT, MANAGER, EXEC, AUDITOR],
  },
  {
    code: "email.integration.read",
    module: "insurance-operations",
    description:
      "See which mailbox this office sends from and whether it is working (Part I §6). Never exposes the stored credential.",
    roles: [ADMIN, MANAGER, EXEC, OFFICE_ADMIN],
  },
  {
    code: "email.integration.manage",
    module: "insurance-operations",
    description:
      "Connect, test or disconnect this office's own outbound mailbox (Part I §6). Holds the OAuth consent that lets the platform send as a real company address, so it is administrator-only.",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "insurer.form.map",
    module: "insurance-operations",
    description:
      "Map an insurer's official submission form for one product line (Part I §5). Platform-wide in effect: the mapping becomes the form every other office submits against, which is why it is not granted to the roles that merely consume it.",
    roles: [PLACEMENT, ADMIN],
  },
  {
    // The office-scoped twin of the code above, and the split is the reason both exist. That
    // one is withheld from the office administrator BECAUSE its effect crosses offices; this
    // one's does not — the row is readable by one office and no other office's submissions
    // change. Folding them together would force a choice between denying an administrator
    // their own office's forms and handing them a platform-wide write.
    code: "insurer.office-form.map",
    module: "insurance-operations",
    description:
      "Map THIS OFFICE's own copy of an insurer's submission form, for a company it deals with directly (Q9). Office-scoped in effect: the mapping is readable only by this office, takes precedence over the shared mapping for this office's own submissions, and never alters the shared one. Unlike insurer.form.map it may point at a line this office added itself.",
    roles: [PLACEMENT, ADMIN, OFFICE_ADMIN],
  },
  {
    /*
     * 🔴 MODULE 5, OWNER DECISION 211 — THE OFFICE'S AGREEMENT WITH AN INSURER: READ.
     *
     * A code of its own and NOT `insurer.read`, because the two answer different questions.
     * `insurer.read` is «who is this company and how do I reach it», held by nine roles. The
     * agreement is the office's COMMERCIAL TERMS with that company — how long it may hold a
     * premium, when its commission is paid, what credit it may extend — and the people who look
     * a phone number up are not thereby the people who read the contract.
     *
     * ## ⛔ AND IT DOES NOT SHOW THE COMMISSION RATE (her answer 7, added by her)
     *
     * «whoever reads the agreement does not see the commission rate unless he already holds the
     * existing permission to read it. The api omits the rate; hiding it on screen is not enough.»
     * So `GET /insurers/:id/agreement` carries NO RATE FOR ANYBODY — not null, not hidden: the
     * key does not exist in the response, whoever asks. A reader who may see rates gets them
     * from the route that has always served them, `GET /commission/agreements`, whose own four
     * codes (`commission-rate.manage` · `commission-rate.read` · `commission.calculate` ·
     * `commission.reconcile`) are UNTOUCHED — so «already holds the existing permission» is
     * decided by the existing guard and by nothing written here. ⛔ The stronger of the two
     * shapes on purpose: an agreement route that added the rate for some readers would be a
     * second door to it, and its test would have to be right for ever.
     * `insurer-agreement.e2e-spec.ts` asserts both sides by ROLE NAME.
     *
     * ## THE GRANT — HER ANSWER 6, WHICH DIFFERS FROM THE RECOMMENDATION PUT TO HER
     *
     * «the two new codes land green with no role in any real office and none in the new-office
     * template. Only the demo offices hold them: manage for the office manager; read for the
     * manager, placement, finance and compliance.»
     *
     * This `roles` array seeds the legacy roles of the DEFAULT office, which is a demo office,
     * and `ensureRoleMirroringDefaultOffice` copies them to the second — the
     * `customer.owner.transfer` precedent, which reaches «ONE role in the DEMO office and no
     * role in any real one» by exactly this array. ⛔ `OFFICE_ADMIN` is NOT in it and the code
     * is NOT in `office-administrator-grants.ts`, which is what a REGISTRATION writes: a real
     * office's administrator sees the code marked «جديدة» in the matrix and decides (decision
     * 131). ⛔ And no migration back-fills a grant.
     */
    code: "insurer-agreement.read",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Read this office's agreement with an insurance company: its reference and dates, who collects the premium, the remittance period and its basis, the credit period the client may be given, the company's quote-response time, the commission payment period and settlement cycle, and every earlier version of those terms. It does NOT show the commission rates — those appear only to someone who also holds the separate permission to read commission rates. It does NOT permit changing any term, which is a separate code",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-24",
    roles: [MANAGER, PLACEMENT, FINANCE, COMPLIANCE],
  },
  {
    /*
     * 🔴 MODULE 5, OWNER DECISION 211 — THE OFFICE'S AGREEMENT WITH AN INSURER: RECORD A CHANGE.
     *
     * «manage for the office manager», in the demo offices and nowhere else (THREE of them since
     * owner decision 220; see the note on `cover-note.manage` above). See the read
     * code above for where the grant lives and why the administrator is not in it.
     *
     * NOT `insurer.update`: correcting a company's phone number and changing the terms the
     * office trades on are different authorities, and `insurer.update` is held by roles
     * (placement, the administrator) her answer does not name for this.
     *
     * ⚠️ «CHANGE» NEVER MEANS «EDIT». Every save adds a dated row and closes the one before it
     * (decision 211 answer 1); the database refuses an UPDATE of a row's terms and any DELETE
     * (`InsurerAgreement_no_rewrite`). So this code cannot be used to make an old term disappear.
     */
    code: "insurer-agreement.manage",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Record this office's agreement with an insurance company and change its terms. A change never overwrites: it adds a new dated version and keeps the previous one, which can no longer be edited or removed. No term is mandatory, and none of them computes a deadline or an amount. It does NOT permit setting commission rates, which is a separate code",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-24",
    roles: [MANAGER],
  },
  {
    /*
     * 🔴 MODULE 6 — FIVE CODES, ALL DATED, ALL HELD BY THE DEMO OFFICES' SEEDED ROLES ONLY.
     *
     * The brief: «New permission codes land green with no role in any real office and none in
     * the new-office template; the two demo offices only.» (THREE since decision 220 — the third
     * is not seeded by this grid at all; see below.) This `roles` array seeds the DEFAULT
     * office (a demo office) and the demo seeder mirrors it to the second — the
     * `insurer-agreement.*` precedent directly above. ⛔ `OFFICE_ADMIN` is in none of the five
     * and none is in `office-administrator-grants.ts`: a real office's administrator sees each
     * marked «جديدة» and decides (decision 131). ⛔ No migration back-fills a grant.
     *
     * Everything else module 6 built rides on a code that already existed — sending and filling
     * a form on `rfq.insurer.update`, coverage and validity on the quotation codes, the product
     * reference number on the insurer codes, the capital split on `license.manage`.
     *
     * `data-transfer.read` — the register an inspection reads: every time a customer's data left
     * the office for an insurance company, and the consent each send relied on (item 3).
     */
    code: "data-transfer.read",
    module: "pdpl",
    scope: "OFFICE",
    description:
      "Read the register of data transfers to insurance companies: each time a request for quotes was sent, to which company, for which customer, for what purpose, which categories of data it carried, who sent it and when, and the customer's consent the send relied on. A row is written only by the send itself; this permission does not permit sending, changing or deleting anything",
    introducedAt: "2026-12-24",
    roles: [COMPLIANCE, DPO, MANAGER],
  },
  {
    code: "insurance-application.read",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Read the formal insurance applications made to insurance companies after a customer accepts a quotation: the date the company received each one, the last day it may refuse in writing, the company's answer, whether the application is deemed accepted, and the acceptance and apology letters issued. It does not permit recording an application, an answer or a letter",
    introducedAt: "2026-12-24",
    roles: [PLACEMENT, MANAGER, SALES, COMPLIANCE],
  },
  {
    code: "insurance-application.manage",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Record the formal insurance application to the company whose quotation the customer accepted, with the date the company received it; record the company's answer; and issue the acceptance letter to that company and the apology letters to the others. Nothing here issues a policy, and an application that becomes deemed accepted issues nothing by itself",
    introducedAt: "2026-12-24",
    roles: [PLACEMENT],
  },
  {
    code: "cover-note.read",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Read cover notes: the temporary cover an insurance company issues before the policy, with its number, the hour and minute it starts and ends, the quotation it belongs to, and the stamped file the office uploaded. It does not permit recording a cover note",
    introducedAt: "2026-12-24",
    roles: [PLACEMENT, MANAGER, SALES, POLICY_CHECK],
  },
  {
    code: "cover-note.manage",
    module: "insurance-operations",
    scope: "OFFICE",
    description:
      "Record a cover note issued by an insurance company for the quotation the customer accepted: upload the stamped file and enter the hour and minute it starts and ends. A recorded cover note is not edited or deleted",
    introducedAt: "2026-12-24",
    roles: [PLACEMENT],
  },
  /*
   * MODULE 19, PART 1 (2026-12-24) — THE SEVEN CODES OF AN INSURANCE COMPANY («قرارات ٩ تشرين الأول» رقم ٣٣:
   * «ولكل نوع منظّمة مجموعة صلاحيات خاصة»).
   *
   * `scope: "INSURANCE_COMPANY"` — offered on a COMPANY's role screen and refused to a brokerage
   * office by `RoleAdminService.setPermissions`. `roles: []` on every one: the grid names the
   * roles of a brokerage office, and no brokerage role may hold these. ⛔ They are in NO
   * new-organization template either — a company's administrator is born with the eight
   * administration codes and decides who prices and who approves. The two demo companies' roles
   * are built by the demo seeder through the product's own routes.
   */
  {
    code: "gate.request.read",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Read the requests for quotes sent to this insurance company through the portal, and be notified of a new one. Does not permit moving or pricing a request.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.request.handle",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Handle a request sent to this insurance company: move its state, ask the office for information, write internal notes, decline with a reason. Does not permit preparing or approving a price.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.quotation.prepare",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Prepare the price of a quotation for a request sent to this insurance company and submit it for approval; extend a sent quotation's validity. Does not permit approving it.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.quotation.approve",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Approve a prepared price so the quotation is sent to the brokerage office, or return it to its preparer with a reason. Does not permit preparing a price.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.application.handle",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Open the insurance application sent to this insurance company, which records its date of receipt, and record the company's written answer. Does not permit pricing or issuing a policy.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.figures.read",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Read this insurance company's own portal figures: response time, response rate, information-request rate, decline rate. Does not permit opening a request.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  {
    code: "gate.pricing-mode.declare",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Declare whether this insurance company prices and approves a quotation with two persons or one. Does not permit pricing or approving.",
    introducedAt: "2026-12-24",
    roles: [],
  },
  /*
   * MODULE 19, PART 2 — FIVE MORE OF A COMPANY'S CODES: issuing, and what follows a policy. The same
   * rules as the seven above: a company's matrix alone offers them, no role holds one, and no
   * new-organization template names one.
   */
  {
    code: "gate.policy.issue",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Issue the policy of a request whose quotation the customer selected, send it again when it did not arrive, and answer the endorsements and cancellations asked for afterwards. Does not permit preparing or approving a price.",
    introducedAt: "2026-12-30",
    roles: [],
  },
  {
    code: "gate.medical-document.read",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Open a medical paper a brokerage office sent to this insurance company through the portal. Does not permit reading the requests themselves.",
    introducedAt: "2026-12-30",
    roles: [],
  },
  {
    code: "gate.renewal-notice.send",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Send a brokerage office this insurance company's notice of whether it wishes to renew a policy it issued, with its terms. Does not permit issuing a policy.",
    introducedAt: "2026-12-30",
    roles: [],
  },
  {
    code: "gate.receivable.record",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Record what this insurance company received from a brokerage office for a policy it issued, withdraw an entry with a reason, and confirm to an office that its transfer arrived or say what differs. Does not permit issuing a policy.",
    introducedAt: "2026-12-30",
    roles: [],
  },
  {
    code: "gate.company-profile.manage",
    module: "insurer-portal",
    scope: "INSURANCE_COMPANY",
    description:
      "Edit this insurance company's own weekly rest days and the contact details its brokerage offices read. Does not permit changing its name, licence or lines.",
    introducedAt: "2026-12-30",
    roles: [],
  },
  {
    /*
     * MODULE 0-ب ITEM (e), DECISION 63 — LINKING THIS OFFICE'S COUNTERPARTY RECORD TO A REGISTERED
     * INSURANCE COMPANY.
     *
     * Its own code, and SEPARATE from `insurer.update`, because the act is not an edit: it changes
     * which SOURCE answers for the company's name, phone, email, website and address, and it makes
     * this office's own columns read-only. An officer who may correct a phone number has not thereby
     * been given the authority to decide that the record in front of them IS a particular licensed
     * company.
     *
     * OFFICE-scoped, not PLATFORM: the office is asserting something about ITS OWN record. Nothing is
     * written on the company's row — tenant scoping would not permit it, and nothing should be built
     * that needs it.
     */
    code: "insurer.company.link",
    module: "insurance-operations",
    description:
      "Link this office's insurer record to an insurance company registered on the platform. Changes which source answers for the company's name and published contact details — the company's own record then wins — and makes this office's own copies of those fields read-only. The office's values are kept and still shown, labelled as what the office recorded. Nothing is written on the company's record.",
    roles: [PLACEMENT, ADMIN, OFFICE_ADMIN],
  },
  {
    /*
     * UNLINKING IS ITS OWN CODE, not the same one read twice. The owner's condition is that each act
     * needs a permission, and the two are not symmetrical in consequence: linking narrows what this
     * office may edit, while unlinking RETURNS a company's published details to being whatever the
     * office last typed — which is the direction that can quietly make a screen show a stale phone
     * number as though it were current.
     */
    code: "insurer.company.unlink",
    module: "insurance-operations",
    description:
      "Remove the link between this office's insurer record and a registered insurance company. The office's own stored values answer again and become editable. Nothing on the company's record changes. Audited, because it returns a published fact to being an office note.",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "rfq.insurer.update",
    module: "insurance-operations",
    description: "Update an insurer's RFQ response status",
    roles: [PLACEMENT],
  },
  {
    code: "rfq.communication.log",
    module: "insurance-operations",
    description:
      "Record an inbound insurer query or an outbound response / additional-information note on an RFQ (Process 12). Reading the correspondence is covered by rfq.read.",
    roles: [PLACEMENT],
  },
  {
    code: "quotation.capture",
    module: "insurance-operations",
    description: "Capture an insurer's quotation",
    roles: [PLACEMENT],
  },
  {
    code: "quotation.negotiate",
    module: "insurance-operations",
    description:
      "Record a negotiation round as a new quotation version (the prior version is never deleted or replaced — Process 15)",
    roles: [PLACEMENT],
  },
  {
    code: "quotation.read",
    module: "insurance-operations",
    description: "List/read insurer quotations and their version history",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "comparison.build",
    module: "insurance-operations",
    description:
      "Build/rebuild the quote comparison matrix from the current-version quotations",
    roles: [PLACEMENT],
  },
  {
    code: "comparison.read",
    module: "insurance-operations",
    description: "List/read the quote comparison matrix",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "recommendation.discard",
    module: "insurance-operations",
    description:
      "Mark a recommendation drafted in error as discarded, before it is sent to the client — terminal, with a mandatory reason",
    roles: [PLACEMENT],
  },
  {
    code: "recommendation.draft",
    module: "insurance-operations",
    description:
      "Draft the broker recommendation with documented rationale (all six factors: coverage/price/financial strength/claims service/deductible/policy conditions)",
    roles: [PLACEMENT],
  },
  {
    code: "recommendation.read",
    module: "insurance-operations",
    description:
      "List/read broker recommendations and their approval / conflict-of-interest state",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "recommendation.approve",
    module: "insurance-operations",
    description:
      "Approve a recommendation above the configurable premium threshold before it is sent to the client (maker/checker: never the drafter)",
    roles: [MANAGER],
  },
  {
    code: "recommendation.send",
    module: "insurance-operations",
    description: "Send an approved / cleared recommendation to the client",
    roles: [PLACEMENT],
  },
  // roles-and-segregation-of-duties.md lists conflict-of-interest disclosures
  // in the Compliance Officer's column. PLACEMENT is retained here as well:
  // the structural control is `assertDifferentActors` (the acknowledger can
  // never be the conflicted drafter), and in a small brokerage a Placement
  // peer may be the only one on hand to record a disclosure the drafter
  // made to the client. maker-checker-segregation.md's covered-actions table
  // has no Recommendation-drafter -> COI-acknowledger row yet — a `/brain-gap`
  // is filed; narrow this to [COMPLIANCE] once that lands (the seed is
  // additive, so narrowing also needs an explicit grant revoke).
  {
    code: "conflict-of-interest.disclose",
    module: "insurance-operations",
    description:
      "Record the mandatory conflict-of-interest disclosure for a flagged recommendation before it can be sent (Process 16). The acknowledger must differ from the drafter (assertDifferentActors).",
    roles: [PLACEMENT, COMPLIANCE],
  },
  {
    code: "client-decision.capture",
    module: "insurance-operations",
    description:
      "Capture the client's single decision on a sent recommendation (Process 17) — routes the Opportunity to placement / close / renewed negotiation",
    roles: [SALES, PLACEMENT],
  },
  {
    code: "client-decision.read",
    module: "insurance-operations",
    description: "List/read the client decision and its routing outcome",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    // DISCARD (Class B piece 1). Granted to exactly the roles that can RAISE a policy: whoever can make the
    // mistake can withdraw it, and nobody else gains anything. A discard is terminal and only possible
    // before issuance — see `common/discard.config.ts`.
    code: "policy.discard",
    module: "insurance-operations",
    description:
      "Mark a policy raised in error as discarded, before it is issued — terminal, with a mandatory reason",
    roles: [PLACEMENT],
  },
  {
    code: "policy.create",
    module: "insurance-operations",
    description: "Create a Policy from an accepted Opportunity",
    roles: [PLACEMENT],
  },
  {
    code: "policy.issue",
    module: "insurance-operations",
    description:
      "Record the insurer-issued policy/schedule/certificates/invoice",
    roles: [PLACEMENT],
  },
  // CLAIMS added at Part C #23 (Claim Notification): a Claims Officer works
  // the claims book across the whole org and needs the underlying policy
  // context (coverage schedule in force at the loss date, insurer, period) to
  // notify and work a claim — additive, same cross-book rationale as
  // POLICY_CHECK for Process 20.
  {
    code: "policy.read",
    module: "insurance-operations",
    description:
      "List/read policies, their coverage schedules, electronic-file documents and the quality-control check result",
    roles: [SALES, PLACEMENT, POLICY_CHECK, CLAIMS, MANAGER, EXEC],
  },
  {
    code: "policy.check",
    module: "insurance-operations",
    description:
      "Independently check an issued policy against requested coverage line-by-line (maker/checker: never the officer who placed it) — a discrepancy blocks Delivery and auto-logs a PI risk event",
    roles: [POLICY_CHECK],
  },
  {
    code: "policy.deliver",
    module: "insurance-operations",
    description: "Record policy delivery date/method/recipient/acknowledgement",
    roles: [SALES, PLACEMENT],
  },
  {
    // The one this whole feature exists for. Before it, the only exit from a wrongly raised endorsement was
    // to APPLY it — changing a real policy, its premium and its commission — and then correct it with a
    // second endorsement. To undo the mistake you had to commit it.
    code: "endorsement.discard",
    module: "insurance-operations",
    description:
      "Mark an endorsement raised in error as discarded, before it is applied — terminal, with a mandatory reason",
    roles: [PLACEMENT],
  },
  {
    code: "endorsement.create",
    module: "insurance-operations",
    description: "Request a positive/negative endorsement",
    roles: [PLACEMENT],
  },
  {
    code: "endorsement.apply",
    module: "insurance-operations",
    description:
      "Advance a confirmed endorsement through the financial-adjustment / apply steps and version the policy schedule",
    roles: [PLACEMENT],
  },
  {
    code: "endorsement.read",
    module: "insurance-operations",
    description:
      "List/read endorsements, their premium adjustment, the tied commission reversal, the refund approval state and the versioned coverage schedule",
    roles: [SALES, PLACEMENT, FINANCE, MANAGER, EXEC],
  },
  {
    code: "cancellation.create",
    module: "insurance-operations",
    description: "Raise a cancellation request (short-period/pro-rata)",
    roles: [PLACEMENT],
  },
  // refund.raise is reserved for a future standalone refund-raise endpoint
  // (e.g. an overpayment refund not tied to an endorsement). The Process 22
  // endorsement-driven Refund is created transactionally with its
  // CommissionReversal inside POST /endorsements/:id/calculate-adjustment
  // (gated by endorsement.apply) because the two figures must move together —
  // it is not independently gated by refund.raise.
  {
    code: "refund.raise",
    module: "insurance-operations",
    description:
      "NOT YET ENFORCED — reserved for a standalone refund raise (an overpayment not tied to an endorsement). Granting or withdrawing this changes nothing today: an endorsement-driven refund is raised under endorsement.apply",
    roles: [PLACEMENT, FINANCE],
  },
  // maker-checker-segregation.md maps the refund checker to a "Finance
  // approver above the value threshold"; the Branch/Department Manager is
  // retained as well (a small brokerage may have no separate Finance approver
  // on hand). The structural control is assertDifferentActors + the
  // Refund_maker_checker_distinct CHECK — never the raiser.
  {
    code: "refund.approve",
    module: "insurance-operations",
    description:
      "Approve a refund at or above the configurable value threshold (maker/checker: never the raiser)",
    roles: [MANAGER, FINANCE],
  },
  // The payment-execution step (POST /refunds/:id/disburse) — a distinct
  // permission from refund.approve so the approver and the person who moves
  // the money need not be the same person, and so Finance can execute a
  // Manager-approved refund without holding the approval right itself.
  {
    code: "refund.disburse",
    module: "insurance-operations",
    description:
      "Disburse an approved refund (stamp paidAt and book the client-funds out movement)",
    roles: [FINANCE],
  },
  // Same shape as refund.raise above, and for the same reason: the reversal is written in the SAME
  // transaction as the refund, under endorsement.apply, because the two figures cannot move
  // independently. There is no route a separate code could gate.
  {
    code: "commission-reversal.create",
    module: "insurance-operations",
    description:
      "NOT YET ENFORCED — a commission reversal is recorded in the same transaction as its refund, under endorsement.apply. Granting or withdrawing this changes nothing today",
    roles: [FINANCE],
  },
];

// ----------------------------------------------------------------------
// Domain C — Claims (Processes 23-30)
// ----------------------------------------------------------------------
const claims: PermissionSeed[] = [
  {
    // The same rule: the roles that can notify a claim are the ones that can discard one before it is
    // registered with the insurer.
    code: "claim.discard",
    module: "claims",
    description:
      "Mark a claim notified in error as discarded, before it is registered with the insurer — terminal, with a mandatory reason",
    roles: [SALES, CLAIMS],
  },
  {
    code: "claim.notify",
    module: "claims",
    description:
      "Record a claim notification (loss date/location/cause/estimate)",
    roles: [SALES, CLAIMS],
  },
  {
    code: "claim.read",
    module: "claims",
    description:
      "List/read claims, their status-history trail and the coverage schedule in force at the loss date",
    roles: [SALES, CLAIMS, MANAGER, EXEC],
  },
  {
    code: "claim.register",
    module: "claims",
    description: "Register a claim with the insurer and assign the adjuster",
    roles: [CLAIMS],
  },
  {
    code: "claim.document",
    module: "claims",
    description: "Attach mandatory claim documentation",
    roles: [CLAIMS],
  },
  {
    code: "claim.assess",
    module: "claims",
    // MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — RETIRED, not removed: the code stays on the roles that
    // hold it and gates a route that answers a named refusal. Nothing is granted or withdrawn.
    description:
      "NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer tracks a claim's survey or investigation: assessing a claim is the insurance company's work. The routes it gates answer a named refusal. Granting or withdrawing it changes nothing",
    roles: [CLAIMS],
  },
  {
    code: "claim.followup.manage",
    module: "claims",
    description: "Manage claim follow-up alerts",
    roles: [CLAIMS],
  },
  {
    code: "claim.settle.approve",
    module: "claims",
    // MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — RETIRED, not removed: the code stays on the roles that
    // hold it and gates a route that answers a named refusal. Nothing is granted or withdrawn.
    description:
      "NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer records or approves a claim settlement. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing",
    roles: [CLAIMS, MANAGER],
  },
  {
    code: "claim.settle.second-approve",
    module: "claims",
    // MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣) — RETIRED, not removed: the code stays on the roles that
    // hold it and gates a route that answers a named refusal. Nothing is granted or withdrawn.
    description:
      "NO LONGER USED («قرارات ٩ تشرين الأول» رقم ٤٣) — the office no longer gives a claim settlement a second approval. Settlements recorded before this change stay readable on the claim. Granting or withdrawing it changes nothing",
    roles: [MANAGER, FINANCE],
  },
  /*
   * MODULE 10 (2026-12-25) — SIX CODES FOR FOLLOWING A CLAIM («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223).
   * ⛔ In the two DEMO offices' seeded roles only: no role in any real office, and none in the
   * new-office administrator's list. An office reads each one's name and description, marked
   * «جديدة», and decides who holds it (decision 131).
   */
  {
    code: "claim.decision.record",
    module: "claims",
    description:
      "Record the insurance company's decision on a claim as it arrived: approved, partly approved or refused, with its date, the amount approved, the company's reason and its paper. A corrected decision is recorded as a new one and the first stays. It does not permit telling the customer",
    introducedAt: "2026-12-25",
    roles: [CLAIMS],
  },
  {
    code: "claim.customer.inform",
    module: "claims",
    description:
      "Record that the customer was told of the company's decision on a claim: who told the customer, when, by which channel and what was said. It does not permit recording the company's decision itself",
    introducedAt: "2026-12-25",
    roles: [CLAIMS, SALES],
  },
  {
    code: "claim.reassign",
    module: "claims",
    description:
      "Pass a claim to another responsible employee with a written reason, and pass on all the open claims of an employee who is leaving. It does not permit any other change to a claim",
    introducedAt: "2026-12-25",
    roles: [MANAGER],
  },
  {
    code: "claim.medical-document.read",
    module: "claims",
    description:
      "Open a medical paper attached to a claim. Without it the paper's row is shown and its file is not offered. It does not permit attaching a paper",
    introducedAt: "2026-12-25",
    roles: [CLAIMS],
  },
  {
    code: "claim.required-papers.manage",
    module: "claims",
    description:
      "Edit the office's list of papers required for a claim, per line of insurance: add a paper, mark it medical, or take it off the list. It does not permit attaching papers to a claim",
    introducedAt: "2026-12-25",
    roles: [MANAGER],
  },
  /*
   * MODULE 13 PART 1 (2026-12-27) — customers moving between brokers, co-brokerage, and the
   * contracts served after a licence is suspended or cancelled. SIX codes, all dated: no role in
   * any real office and none in the new-office template; the demo offices only.
   */
  {
    code: "broker-move.read",
    module: "commercial-front-office",
    description:
      "See the records of customers who arrived from another broker or left for one: the customer's signed authorization, the policies he holds through another broker, the paper of leaving and the sole-broker appointment letters, and open their files. It does not permit recording any of them",
    introducedAt: "2026-12-27",
    roles: [SALES, MANAGER, COMPLIANCE],
  },
  {
    code: "broker-move.manage",
    module: "commercial-front-office",
    description:
      "Record that a customer arrived from another broker with the authorization he signed, record a policy he holds through another broker, record that a customer left, and upload a sole-broker appointment letter. A letter from this office is never accepted as the customer's authorization",
    introducedAt: "2026-12-27",
    roles: [SALES, MANAGER],
  },
  {
    code: "co-brokerage.read",
    module: "commercial-front-office",
    description:
      "See the co-brokerage agreements with another licensed broker: the four conditions, the evidence of each or the written reason it is missing, and the stored split. It does not permit recording or changing an agreement",
    introducedAt: "2026-12-27",
    roles: [MANAGER, COMPLIANCE, PLACEMENT],
  },
  {
    code: "co-brokerage.manage",
    module: "commercial-front-office",
    description:
      "Record a co-brokerage agreement with another licensed broker and complete its four conditions: the other broker's licence, the customer's written consent, the insurer's consent and the signed agreement. The split is stored and computes nothing",
    introducedAt: "2026-12-27",
    roles: [MANAGER],
  },
  {
    code: "license.wind-down.read",
    module: "compliance-risk",
    description:
      "See the contracts the office goes on serving after its licence was suspended or cancelled, the days left for each, and who was arranged to follow it. It does not permit recording an arrangement",
    introducedAt: "2026-12-27",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "license.wind-down.manage",
    module: "compliance-risk",
    description:
      "Record, for a contract served after the licence was suspended or cancelled, who follows it — another licensed broker or the insurer — with the customer's written consent and the date the insurer was told. It warns and records and blocks nothing",
    introducedAt: "2026-12-27",
    roles: [COMPLIANCE],
  },
  {
    code: "claim.adjuster.record",
    module: "claims",
    description:
      "Record the loss adjuster on a claim: name, firm, licence number and licence expiry. An expired licence is declared on the screen and never blocks. It does not permit any other change to a claim",
    introducedAt: "2026-12-25",
    roles: [CLAIMS],
  },
  {
    code: "claim.close",
    module: "claims",
    description:
      "Close a claim after the client's receipt of payment is confirmed",
    roles: [CLAIMS],
  },
  // "Disabled by default, logged privileged override only" described a control mechanism that exists
  // nowhere: no route deletes a claim and there is no override path to log. The capability this product
  // actually has is claim.discard — withdraw a claim raised in error and keep the row (docs/discard.md).
  {
    code: "claim.delete",
    module: "claims",
    description:
      "NOT YET ENFORCED — no route deletes a claim, and there is no privileged-override path. To withdraw a claim raised in error use claim.discard, which keeps the record",
    roles: [ADMIN],
  },
  {
    code: "claims-analytics.view",
    module: "claims",
    description: "View Loss Ratio and claims analytics",
    roles: [CLAIMS, MANAGER, EXEC, AUDITOR],
  },
];

// ----------------------------------------------------------------------
// Domain D — Finance (Processes 31-40)
// ----------------------------------------------------------------------
const finance: PermissionSeed[] = [
  {
    code: "invoice.create",
    module: "finance",
    description: "Raise a premium invoice",
    roles: [FINANCE],
  },
  {
    code: "receipt.record",
    module: "finance",
    description: "Record a collection receipt",
    roles: [FINANCE],
  },
  {
    code: "remittance.record",
    module: "finance",
    description: "Record a remittance to an insurer",
    roles: [FINANCE],
  },
  {
    code: "client-accounting.read",
    module: "finance",
    description: "View the client accounts-receivable/ageing report",
    roles: [FINANCE, MANAGER, EXEC, AUDITOR],
  },
  {
    code: "insurer-accounting.read",
    module: "finance",
    description: "View insurer accounts-payable/remittance obligations",
    roles: [FINANCE, MANAGER, EXEC, AUDITOR],
  },
  {
    code: "commission.calculate",
    module: "finance",
    description: "Apply the governed commission rate from the agreement table",
    roles: [FINANCE],
  },
  {
    /*
     * 🔴 OWNER DECISION 167/7 (27 Nov 2026) — «"فتح نافذة نسبة العمولة" تُشال من الدور الجاهز
     * للالتزام؛ الالتزام يرى النسب ولا يغيّرها، والمكتب يمنحها إن أراد. ⛔ الحساب لا يُمَسّ».
     *
     * COMPLIANCE is removed. It held this code and it was the ONLY commission-rate code it held,
     * measured across all 229 rows.
     *
     * ## 🔴 AND THAT MEANS COMPLIANCE CANNOT SEE THE RATES EITHER, WHICH IS REPORTED NOT HIDDEN
     *
     * This ONE code gated both the write (`POST /commission/agreements`) and the READ
     * (`GET /commission/agreements`). Her ruling's second clause is «الالتزام يرى النسب» — so
     * `commission-rate.read` is split out below, and the read routes take it alongside the manage
     * code so no current reader loses anything.
     *
     * ⛔ BUT IT LANDS WITH NO ROLES, by the standing rule (decision 131) and by this message's own
     * instruction that no role is granted a code except the two the owner named. ⟶ So until an
     * office grants it, Compliance sees no rates — and whether that is what she meant turns on one
     * word: if «والمكتب يمنحها إن أراد» refers to the READ, the ungranted state IS her ruling; if
     * it refers only to the manage code, then `commission-rate.read` wants `roles: [COMPLIANCE,
     * MANAGER]` and that is ONE LINE here, hers to authorise.
     */
    code: "commission-rate.manage",
    module: "finance",
    description:
      "Alter a commission rate agreement/table (Finance may never do this without approval)",
    roles: [MANAGER],
  },
  {
    /*
     * 🔴 OWNER DECISION 167/7 — READING the governed rate table, split from altering it.
     *
     * Her ruling separates seeing from changing, and one code could not express that: it gated
     * `POST /commission/agreements` and `GET /commission/agreements` alike, so removing it from a
     * role took away both halves at once.
     *
     * ⛔ And nothing about the COMPUTATION is touched — her ruling says so, and this code gates
     * two GET routes.
     *
     * ## ✅ OWNER DECISION 181 RULING 1 (30 Nov 2026) — THE ONE WORD IS ANSWERED, AND IT IS THE READ
     *
     * The note above stated the fork and refused to pick a side: *«if «والمكتب يمنحها إن أراد»
     * refers only to the manage code, then `commission-rate.read` wants `roles: [COMPLIANCE,
     * MANAGER]` and that is ONE LINE here, hers to authorise»*. She authorised it — «دور الالتزام
     * الجاهز يحمل `commission-rate.read` ولا يحمل `commission-rate.manage`» — so «الالتزام يرى
     * النسب ولا يغيّرها» has an expression for the first time since 167/7 landed.
     *
     * ⛔ AND IT IS COMPLIANCE ALONE, NOT THE `[COMPLIANCE, MANAGER]` THAT NOTE PREDICTED. Decision
     * 181 names one role. MANAGER needs nothing: both GET routes are an ANY-OF over
     * ('commission-rate.manage', 'commission-rate.read') and MANAGER holds the manage code, so it
     * has reached the rate window all along. Adding the read there would be a SECOND grant with no
     * word behind it, and 181's own ruling says «لا قياس عليه».
     *
     * ⚠️ AND IT REACHES THE DEMO OFFICE ALONE, which her ruling states: the eleven legacy roles are
     * seeded into `DEFAULT_ORGANIZATION_ID` only, so a real new office still starts with
     * `OFFICE_ADMINISTRATOR` and decides this for itself (decision 131, untouched).
     */
    code: "commission-rate.read",
    module: "finance",
    description:
      "Read the governed commission rate agreements/table (read-only; altering one is a separate permission)",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-11-30",
    roles: [COMPLIANCE],
  },
  {
    code: "commission-override.raise",
    module: "finance",
    description: "Raise a manual commission override with a mandatory reason",
    roles: [FINANCE],
  },
  {
    code: "commission-override.approve",
    module: "finance",
    description:
      "Approve a manual commission override (separately logged from the raiser)",
    roles: [MANAGER],
  },
  {
    code: "commission.reconcile",
    module: "finance",
    description:
      "Reconcile a commission ledger entry against the insurer statement and mark it paid",
    roles: [FINANCE],
  },
  // Four-action Phase 4 — the umbrella above gated three things and said so in its own description
  // ("add / disable ... and list it"). A payment channel is where client money is SENT, so adding one and
  // disabling one are not one capability. No `.update`: the controller is create, read, disable, and a
  // fourth code nothing can exercise is what Phase 1 declined three times.
  {
    code: "payment-channel.read",
    module: "finance",
    description:
      "List the approved payment channels for a customer or insurer, as needed when recording a receipt or a remittance",
    roles: [FINANCE],
  },
  {
    code: "payment-channel.create",
    module: "finance",
    description:
      "Add a payment channel to the approved list for a customer or insurer",
    roles: [FINANCE],
  },
  {
    code: "payment-channel.deactivate",
    module: "finance",
    description:
      "Disable an approved payment channel so no further money is sent to it",
    roles: [FINANCE],
  },
  {
    code: "reconciliation-exception.investigate",
    module: "finance",
    description: "Investigate a bank-reconciliation variance exception",
    roles: [FINANCE],
  },
  {
    code: "reconciliation-exception.resolve",
    module: "finance",
    description: "Close a reconciliation exception",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "financial-report.view",
    module: "finance",
    description: "View financial reporting/dashboards",
    roles: [FINANCE, MANAGER, EXEC, AUDITOR],
  },
];

// ----------------------------------------------------------------------
// Domain E — Customer Service (Processes 41-46)
// ----------------------------------------------------------------------
const customerService: PermissionSeed[] = [
  {
    code: "service-request.manage",
    module: "customer-service",
    description: "Handle a customer service request (certificate/copy/change)",
    roles: [SALES, MANAGER],
  },
  {
    code: "complaint.log",
    module: "customer-service",
    description: "Log a complaint",
    roles: [SALES, CLAIMS, FINANCE, COMPLIANCE, MANAGER],
  },
  {
    code: "complaint.close",
    module: "customer-service",
    description: "Close a complaint (mandatory supervisor sign-off)",
    roles: [MANAGER],
  },
  {
    code: "complaint.escalate",
    module: "customer-service",
    description:
      "Escalate a complaint to the Insurance Dispute Resolution Committee",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "sla-dashboard.view",
    module: "customer-service",
    description: "Monitor the SLA dashboard across modules",
    roles: [COMPLIANCE, MANAGER, EXEC, AUDITOR],
  },
  {
    code: "communication.send",
    module: "customer-service",
    description:
      "Send a logged customer communication (channel/consent-checked)",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE],
  },
  {
    code: "feedback.log",
    module: "customer-service",
    description: "Log customer feedback",
    roles: [SALES],
  },
  {
    code: "retention-case.manage",
    module: "customer-service",
    description:
      "Manage a retention case opened on renewal inactivity/lapse risk",
    roles: [SALES, MANAGER],
  },
  // Part 3.9 — Renewal Management. Sales owns the renewal conversation and
  // Placement re-markets it; both walk the case. Read is widened to the two
  // cross-book reporting roles, matching every other lifecycle read here.
  {
    code: "renewal.read",
    module: "insurance-operations",
    description:
      "List/read renewal cases, their lead-time window and loss ratio",
    roles: [SALES, PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "renewal.manage",
    module: "insurance-operations",
    description:
      "Run the renewal lead-time sweep, walk a renewal case through RenewalStatus, and set its re-marketing triggers",
    roles: [SALES, PLACEMENT, MANAGER],
  },
  // MODULE 17 (2027-01-04) — three codes for what the customer receives. Demo offices only: nothing is
  // granted to a role in a real office and nothing is in the new-office template (decision 131).
  {
    code: "customer-statement.prepare",
    module: "customer",
    scope: "OFFICE",
    description:
      "Prepare a customer's statement of account for a period, download it in normal or large type, send its link by e-mail, record that it was handed over, and record his consent to e-mail or that he took it back. The statement shows no commission and no other customer.",
    introducedAt: "2027-01-04",
    roles: [SALES, FINANCE],
  },
  {
    code: "customer-message.read",
    module: "customer",
    scope: "OFFICE",
    description:
      "Read the list of what customers were sent: which message, when, by which channel, by whom, and what failed. The list does not show what a message said.",
    introducedAt: "2027-01-04",
    roles: [SALES, FINANCE, COMPLIANCE, MANAGER],
  },
  {
    code: "customer-statement.schedule.manage",
    module: "customer",
    scope: "OFFICE",
    description:
      "Choose whether the office sends statements of account by itself, every month or every quarter. They go only to customers who agreed to receive e-mail, and only from the office's own mailbox.",
    introducedAt: "2027-01-04",
    roles: [MANAGER],
  },
  // MODULE 18 (2027-01-02) — three codes for renewal. Demo offices only: nothing is granted to a
  // role in a real office and nothing is in the new-office template (decision 131).
  {
    code: "renewal.window.manage",
    module: "insurance-operations",
    description:
      "Set how many days before a policy ends the office starts working on its renewal, for one insurance line. The office-wide figure is a row of the durations table. The law's own dates are not changed by it.",
    introducedAt: "2027-01-02",
    roles: [MANAGER],
  },
  {
    code: "renewal.notice.record",
    module: "insurance-operations",
    description:
      "Record the insurer's renewal notice with the day it arrived and the terms it offers, and record that the customer was told the end date of his policy or the insurer's wish to renew, by which channel and when.",
    introducedAt: "2027-01-02",
    roles: [SALES, PLACEMENT, MANAGER],
  },
  {
    code: "renewal.rate.read",
    module: "insurance-operations",
    description:
      "Read the renewal rate of a year by insurance line, by insurer and by employee, and open the renewals each figure counts.",
    introducedAt: "2027-01-02",
    roles: [MANAGER, EXEC],
  },
];

// ----------------------------------------------------------------------
// Domain F — Compliance & Risk (Processes 47-57)
// ----------------------------------------------------------------------
const complianceRisk: PermissionSeed[] = [
  {
    code: "aml.alert.open",
    module: "compliance-risk",
    /*
     * THE NAME STAYS, THE DESCRIPTION IS CORRECTED — 2026-10-20.
     *
     * It said "Monitor AML/CFT transaction-monitoring alerts". MEASURED: it
     * gates FIVE routes on `transaction-monitoring.controller.ts` — log an
     * alert, run the detection sweep, list alerts, read one, AND CLOSE ONE.
     * Escalation and reporting to the authority are a different code
     * (`aml.escalate`).
     *
     * "Monitor" understates it: closing an alert is a DISPOSAL DECISION about a
     * suspicious-activity finding, and an administrator ticking this box is
     * granting that.
     *
     * THE CODE STRING IS NOT CHANGED, deliberately twice over: the owner's walk
     * settles the Arabic naming of permissions (decision 94) and that governs
     * this one, so renaming now is work done twice in the wrong order; and this
     * file's own note already records that a rename is the LAST option here,
     * with a second code preferred.
     */
    /*
     * MODULE 15 part 0 item 2 (decision 144/12) — RENAMED from the code this entry used to carry
     * and SPLIT: opening (log, sweep, list, read) stays here, closing is `aml.alert.close`. The
     * migration renames the row in place, so every grant survives, and copies each grant to the
     * closing half: whoever held the one code holds both.
     */
    description:
      "Open and read AML/CFT transaction-monitoring alerts: log one, run the detection sweep, list and read alerts. Closing an alert is a separate code (aml.alert.close); escalating and reporting are aml.escalate.",
    roles: [COMPLIANCE],
  },
  {
    code: "aml.alert.close",
    module: "compliance-risk",
    description:
      "Close a transaction-monitoring alert — a disposal decision about a finding, split from opening and reading alerts so an office can give the two to different people.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  {
    code: "aml.escalate",
    module: "compliance-risk",
    description:
      "Escalate a suspicious-activity alert to the competent authority",
    roles: [COMPLIANCE],
  },
  {
    code: "sanctions.screen",
    module: "compliance-risk",
    /*
     * THE NAME STAYS, THE DESCRIPTION IS CORRECTED — 2026-10-20, and the
     * measurement corrected the brief as well as the description.
     *
     * It said "Run recurring sanctions screening batches", which names ONE of
     * SEVENTEEN routes. MEASURED across three controllers:
     *
     *   screening.controller.ts        11 — overview, the recurring batch, the
     *                                      match queue, pending count, REVIEW a
     *                                      match, reviewers, a case, assign,
     *                                      start review, escalate, notes
     *   watchlist-sync.controller.ts    4 — run a sync, status, the dataset
     *                                      generations, and ROLL A GENERATION
     *                                      BACK, which decides that screening
     *                                      runs against an older list
     *   screening-config.controller.ts  2 — the configuration and its health
     *
     * The brief for this correction said the code gates four routes on
     * `watchlist-sync` and that a holder "refreshes the list from its sources;
     * they do not screen a customer". That is NOT what it does: eleven of the
     * seventeen are the screening surface itself, including deciding a potential
     * match. Both halves — screening people, and maintaining the lists people
     * are screened against — are one code.
     *
     * THE CODE STRING IS NOT CHANGED: same two reasons as `aml.alert.open` above.
     */
    /*
     * MODULE 15 part 0 item 2 — RENAMED from a code whose name promised a check of politically
     * exposed persons that no list here performs. The row is renamed in place by migration, so
     * every grant survives. Only «فحص العقوبات» is claimed.
     */
    description:
      "Work sanctions screening: the overview, the recurring batch, the match queue and each match's case (review, assign, escalate, notes, propose and decide a clearance), the list synchronisation and its generations including rolling one back, and the screening provider's configuration and health. No check of politically exposed persons is performed or claimed.",
    roles: [COMPLIANCE],
  },
  {
    code: "watchlist.national.import",
    module: "compliance-risk",
    description:
      "Import the Jordanian national sanctions list by hand from a dated file: upload it with its issue date, read the preview, and publish it. There is no official automatic feed for this list.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  {
    code: "screening.list-age.manage",
    module: "compliance-risk",
    description:
      "Set how old a sanctions list may be before a screening result says it was older than the office allows: days for the lists that update themselves, months for the national list.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  {
    code: "customer.pep.declare",
    module: "commercial-front-office",
    description:
      "Record what the customer answered when asked whether he, a first-degree relative or a close associate holds or held a prominent public position. The system performs no check; a yes makes the file enhanced due diligence.",
    introducedAt: "2026-12-28",
    roles: [SALES, COMPLIANCE],
  },
  {
    code: "risk-rating.review",
    module: "compliance-risk",
    description:
      "Review a customer's money-laundering risk rating: record the level, why, and when the next review is due — two years at most. Every review is kept; none is overwritten.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  {
    code: "aml.program.read",
    module: "compliance-risk",
    description:
      "See the notification officer and his deputy with their dates and the Central Bank's non-objection, and the yearly money-laundering risk assessments.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "aml.program.manage",
    module: "compliance-risk",
    description:
      "Record the notification officer and his deputy — names, dates, the Central Bank's non-objection and the notices sent when either changes — and the yearly money-laundering risk assessment with its file, approval and submission date.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  {
    code: "suspicion.manage",
    module: "compliance-risk",
    description:
      "Read the suspicion reports employees send to the notification officer, decide each — notify the Unit or file it with a justified reason — and record when and how the Unit was notified. Nothing of these reports is shown anywhere else. Meant for the notification officer and his deputy.",
    introducedAt: "2026-12-28",
    roles: [COMPLIANCE],
  },
  /*
   * MODULE 12 (2026-12-29) — ELEVEN codes for complaints and what the Central Bank is given
   * (CBJ Instructions 9/2026 art. 15/ل، م، س، ص and 18). All dated; ⛔ no role in any real
   * office and none in the new-office template — the demo offices only.
   */
  {
    code: "complaint.mechanism.manage",
    module: "customer-service",
    description:
      "Write the office's own complaints contact — the name, phone, e-mail and address a customer is given on the complaint acknowledgement and on the printed page that explains how to complain.",
    introducedAt: "2026-12-29",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "training.read",
    module: "supporting-operations",
    description:
      "See the training register: every employee's courses with their hours, and how many hours each still owes for the calendar year. It does not permit recording a course.",
    introducedAt: "2026-12-29",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "regulator-submission.read",
    module: "compliance-risk",
    description:
      "See what the office gave the Central Bank for each year — final accounts, the yearly statement, the professional indemnity policy, association membership and fees — with what was sent and when, and the licensed lines that have had no business.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "regulator-submission.manage",
    module: "compliance-risk",
    description:
      "Record what was sent to the Central Bank for a year, with the file and the date, and set the last day of the office's financial year. Nothing is sent from the system.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE],
  },
  {
    code: "brokerage-statement.read",
    module: "compliance-risk",
    description:
      "See the yearly statement of brokerage business — contracts, premiums and commission by insurer, by line and by type — open the records behind each figure, and download it as Excel or PDF.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "brokerage-statement.manage",
    module: "compliance-risk",
    description:
      "Write the office's reasons when it dealt with fewer than three insurers in a year or its business was concentrated, and set the office's own percentage above which a single insurer's share counts as concentration.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE],
  },
  {
    code: "insurer-violation.read",
    module: "compliance-risk",
    description:
      "See the register of insurers' violations: what happened, when the office came to know, and when the Central Bank was told.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "insurer-violation.manage",
    module: "compliance-risk",
    description:
      "Record an insurer's violation — including a renewal notice that came late — with the day the office came to know, and later the day the Central Bank was told and the paper. Nothing is sent from the system.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE],
  },
  {
    code: "regulator-correspondence.record",
    module: "compliance-risk",
    description:
      "File a letter received from or sent to the Central Bank: its date, reference, subject and paper. The holder is told only that it was filed; reading the register is a separate code.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE],
  },
  {
    code: "regulator-correspondence.read",
    module: "compliance-risk",
    description:
      "Read the register of correspondence with the Central Bank and open each letter. Every reading is recorded in the audit trail.",
    introducedAt: "2026-12-29",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "audit.daily-report.read",
    module: "compliance-risk",
    description:
      "See, for a day that has ended, what each employee did, grouped by record: the kind of act, the record and the time. It does not show the values that changed.",
    introducedAt: "2026-12-29",
    roles: [MANAGER],
  },
  // MODULE 7 — demo offices only: no role in any real office and none in the new-office template.
  {
    code: "invoice.cancel",
    module: "finance",
    description:
      "Cancel an invoice nothing has been collected on, with a written reason. The invoice and its number stay in the register, and a new invoice can then be raised for the same policy.",
    introducedAt: "2026-12-29",
    roles: [FINANCE, MANAGER],
  },
  // MODULE 7 — demo offices only: no role in any real office and none in the new-office template.
  // MODULE 8 (2027-01-03) — nine codes for the money that is not the office's. Demo offices only:
  // nothing is granted to a role in a real office and nothing is in the new-office template.
  {
    code: "trust-account.read",
    module: "finance",
    description:
      "See the account of customers' money: the bank account, the account of every customer and insurer inside it, the numbered papers and the bank's statements.",
    introducedAt: "2027-01-03",
    roles: [FINANCE, MANAGER, EXEC, AUDITOR],
  },
  {
    code: "trust-account.manage",
    module: "finance",
    description:
      "Record the office's trust account, close it, upload the bank's statement, match its lines with the papers, and record money that left it for another purpose or back to an insurer.",
    introducedAt: "2027-01-03",
    roles: [FINANCE],
  },
  {
    code: "money-settings.manage",
    module: "finance",
    description:
      "Switch off the means of payment the office does not use, and say which insurance lines belong to each kind of premium a broker does not receive.",
    introducedAt: "2027-01-03",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "cheque.record",
    module: "finance",
    description:
      "Record a cheque received or written, and every step of it: deposited, collected, returned, handed over, cashed.",
    introducedAt: "2027-01-03",
    roles: [FINANCE],
  },
  {
    code: "claim-money.record",
    module: "finance",
    description:
      "Record which way the money of a claim went: from the insurer to the customer directly, or through the office, with the day it was received and the day it was handed over.",
    introducedAt: "2027-01-03",
    roles: [FINANCE],
  },
  {
    code: "uncollected-debt.close.request",
    module: "finance",
    description:
      "Ask for a debt nobody will collect to be closed, with a written reason. Another person answers.",
    introducedAt: "2027-01-03",
    roles: [FINANCE],
  },
  {
    code: "uncollected-debt.close.approve",
    module: "finance",
    description:
      "Approve or refuse closing a debt nobody will collect. A closed debt is never counted as collected.",
    introducedAt: "2027-01-03",
    roles: [MANAGER],
  },
  {
    code: "declared-act.barred-premium.declare",
    module: "compliance-risk",
    description:
      "Receive the premium of a kind a broker does not receive, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    introducedAt: "2027-01-03",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "declared-act.unpaid-premium.declare",
    module: "compliance-risk",
    description:
      "Record that the office carried an unpaid premium, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    introducedAt: "2027-01-03",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "customer-fee.record",
    module: "finance",
    description:
      "Record a fee taken from the customer for insurance the insurer also pays commission on, after reading the article's text, writing a reason and acknowledging it. Every such act is kept on the register of declared acts.",
    introducedAt: "2027-01-05",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "needs-questionnaire.manage",
    module: "commercial-front-office",
    description:
      "Write the office's own questions in the needs assessment: add them, order them, reword any question and stop the office's own. It removes none of the system's questions and changes no earlier assessment.",
    introducedAt: "2027-01-08",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "carried-premium.pay.request",
    module: "finance",
    description:
      "Ask for the office to pay the insurer, from its own money and never the trust account, a premium it carried for a customer, and record the payment with its day and reference after a second person approves. The customer still owes the premium.",
    introducedAt: "2027-01-08",
    roles: [FINANCE],
  },
  {
    code: "carried-premium.pay.approve",
    module: "finance",
    description:
      "Approve or refuse a request to pay the insurer a premium the office carried, from the office's own money. The payment is recorded only after the approval.",
    introducedAt: "2027-01-08",
    roles: [MANAGER],
  },
  {
    code: "partner-share.read",
    module: "finance",
    description:
      "See what the office owes each broker it shares a commission with: his share of every commission received, what was paid to him and what is left, and download his statement.",
    introducedAt: "2027-01-07",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "partner-share.pay",
    module: "finance",
    description:
      "Record a payment to a partner broker of his share of the commission, or what he gave back of it, on a numbered voucher, with the invoice he issued for it.",
    introducedAt: "2027-01-07",
    roles: [FINANCE],
  },
  {
    code: "voucher.cancel.request",
    module: "finance",
    description:
      "Ask for a receipt or payment voucher to be cancelled, with a written reason. Another person answers, and the voucher keeps its number.",
    introducedAt: "2027-01-06",
    roles: [FINANCE],
  },
  {
    code: "voucher.cancel.approve",
    module: "finance",
    description:
      "Approve or refuse cancelling a voucher. An approval writes the opposite movement, and what the voucher had settled is owed again.",
    introducedAt: "2027-01-06",
    roles: [MANAGER],
  },
  {
    code: "ledger.read",
    module: "finance",
    description:
      "See the double-entry ledger: its entries, the chart of accounts, what waits for an account, the trial balance, the income statement, the balance sheet and the statement of each insurer, and download them.",
    introducedAt: "2027-01-06",
    roles: [FINANCE, MANAGER],
  },
  {
    code: "ledger.accounts.manage",
    module: "finance",
    description:
      "Write the office chart of accounts or bring it from Excel, name the two accounts of each kind of movement, and declare a financial year with the basis of its commission income.",
    introducedAt: "2027-01-06",
    roles: [FINANCE],
  },
  {
    code: "ledger.entry.prepare",
    module: "finance",
    description:
      "Ask for a manual entry, such as rent or salaries, for the balances the office begins with from an Excel file, or for an entry to be reversed, with the reason. Nothing is posted until another person approves.",
    introducedAt: "2027-01-06",
    roles: [FINANCE],
  },
  {
    code: "ledger.entry.approve",
    module: "finance",
    description:
      "Approve or refuse a manual entry, the balances the office begins with or the reversal of an entry, with a reason for a refusal.",
    introducedAt: "2027-01-06",
    roles: [MANAGER],
  },
  {
    code: "ledger.period.close",
    module: "finance",
    description:
      "Close a month once it has ended, ask with a reason for the last closed month to be reopened, close a financial year and move its result to equity, and record the capital required of the office.",
    introducedAt: "2027-01-06",
    roles: [FINANCE],
  },
  {
    code: "ledger.period.reopen",
    module: "finance",
    description:
      "Agree or refuse to reopen the last closed month when another person asks for it with a written reason. If it was the last month of a financial year, the year reopens with it.",
    introducedAt: "2027-01-06",
    roles: [MANAGER],
  },
  {
    code: "opening-balance.record",
    module: "finance",
    description:
      "Enter the debts customers already owed the office before it began working on the system, with their past due date and a written reason. They are shown apart from new business in every report.",
    introducedAt: "2026-12-29",
    roles: [FINANCE],
  },
  /*
   * MODULE 16 (2026-12-30) — TEN codes for the staff module (CBJ Instructions 9/2026 arts. 6, 7,
   * 9/ج, 13 and 22, and the data-protection officer). All dated; ⛔ no role in any real office
   * and none in the new-office template — the demo offices only.
   */
  {
    code: "job-title.manage",
    module: "supporting-operations",
    description:
      "Write the office's own list of job titles: add one, reword it, stop using it and bring it back. It does not change anyone's regulated capacity.",
    introducedAt: "2026-12-30",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "employee.fitness.read",
    module: "supporting-operations",
    description:
      "See, on an employee's file, the qualifications, experience, exam and yearly declaration recorded, the steps of the article that apply and what the file still lacks, and open the papers. It does not permit recording anything.",
    introducedAt: "2026-12-30",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "employee.fitness.manage",
    module: "supporting-operations",
    description:
      "Record an employee's regulated capacity, residence and full-time work, qualifications, experience, exam and yearly declaration with their papers, and withdraw a mistaken entry with a written reason. The system gives no verdict of fitness; the Central Bank approves.",
    introducedAt: "2026-12-30",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "office-vacancy.read",
    module: "compliance-risk",
    description:
      "See the office's vacant posts with their time limits and who covers each, and how many approved employees the office has against what is asked. It does not permit recording a vacancy.",
    introducedAt: "2026-12-30",
    roles: [MANAGER, COMPLIANCE, EXEC],
  },
  {
    code: "office-vacancy.manage",
    module: "compliance-risk",
    description:
      "Record a vacant post: which, since when, why and who covers it, and then the notice to the Central Bank, the extension and the filling, each with its paper.",
    introducedAt: "2026-12-30",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "declared-act.staff-vacancy.declare",
    module: "compliance-risk",
    description:
      "Go on with an act of the office while the manager's or a practitioner's post is vacant with no matching substitute, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register.",
    introducedAt: "2026-12-30",
    roles: [SALES, PLACEMENT, POLICY_CHECK, MANAGER],
  },
  {
    code: "declared-act.two-types.declare",
    module: "supporting-operations",
    description:
      "Add to an employee's approval a line of the other insurance type, so that one person works in both life and general insurance, after reading the article's text, writing a reason and acknowledging. It is kept in the declared-acts register.",
    introducedAt: "2026-12-30",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "dpo-officer.read",
    module: "compliance-risk",
    description:
      "See the office's data-protection officer, inside or outside: contacts, contract, the notice to the Unit, the conditions with the evidence for each, and which papers are missing.",
    introducedAt: "2026-12-30",
    roles: [COMPLIANCE, DPO, MANAGER],
  },
  {
    code: "dpo-officer.manage",
    module: "compliance-risk",
    description:
      "Record the data-protection officer, inside or outside, with the contract, the notice to the Unit and the conditions, and end the record. An outside officer is a name and papers, not an account.",
    introducedAt: "2026-12-30",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "backup-deletion.request",
    module: "admin",
    description:
      "Ask for a backup to be deleted: which one, its date and the reason. Nothing is deleted before the office manager approves.",
    introducedAt: "2026-12-31",
    roles: [ADMIN, DPO],
  },
  {
    code: "backup-deletion.approve",
    module: "admin",
    description:
      "Read the requests to delete a backup and approve or refuse each with a written reason. The deletion itself is done where the system is hosted.",
    introducedAt: "2026-12-31",
    roles: [MANAGER],
  },
  {
    code: "dpia-assessment.read",
    module: "pdpl",
    description:
      "Open the data-protection impact assessments on the official form, with their risks, measures and signatures, and print them. It does not allow filling anything in.",
    introducedAt: "2026-12-31",
    roles: [COMPLIANCE, DPO, MANAGER],
  },
  {
    code: "dpia-assessment.manage",
    module: "pdpl",
    description:
      "Create a data-protection impact assessment, fill in the official form with its risks and measures, and close it for signature, after which its text no longer changes.",
    introducedAt: "2026-12-31",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "dpia-assessment.sign",
    module: "pdpl",
    description:
      "Sign one row of the assessment's sign-off table with one's name, job and date. A person signs two rows only in an office that declared combined duties, and the assessment says so.",
    introducedAt: "2026-12-31",
    roles: [COMPLIANCE, DPO, MANAGER],
  },
  {
    code: "office-data.export",
    module: "admin",
    description:
      "Ask for a full copy of the office's own data in the format the office chose, download it while it is available, and change the format and the period. Every request and every download is recorded.",
    introducedAt: "2026-12-31",
    roles: [MANAGER],
  },
  {
    code: "employee.hand-over",
    module: "supporting-operations",
    description:
      "See everything open in an employee's name — customers, requests, claims and complaints — and hand all of it to a colleague with a written reason, closing the account in the same step if wanted.",
    introducedAt: "2026-12-30",
    roles: [ADMIN, MANAGER],
  },
  {
    code: "license.manage",
    module: "compliance-risk",
    description: "Manage the broker's regulatory license record",
    roles: [COMPLIANCE],
  },
  /*
   * MODULE 1, OWNER DECISION 123 — THE LEGAL-VALUES TABLE.
   *
   * ## 🔴 THE GRANTS BELOW ARE THE SEED'S OWN RULE AND AWAIT THE OWNER'S RATIFICATION
   *
   * Both codes were written `roles: []` first, on the standing rule that no role is granted a new
   * code so that a screen works. **`permissions.spec.ts` refused it**, and its reason is sound:
   * *"a code granted to nobody is a checkbox that removes nothing"* — an OFFICE-scoped code must
   * reach at least one role, and only a PLATFORM-scoped code may carry an empty list.
   *
   * So the seed's rule is FOLLOWED and the grant is REPORTED rather than decided. These are
   * TEMPLATE DEFAULTS in decision 80's sense — what ships, not a lock — and an office re-grants
   * them on its own role screen. Message 35 §4.3's instruction is exactly this: if following that
   * rule hands any role a new code, list role and code for the owner's ratification.
   *
   * **WHY THESE ROLES, so the choice can be argued with rather than guessed at:**
   *
   *   * `legal-value.declare` → **BRANCH_DEPARTMENT_MANAGER**, because decision 123 says the three
   *     conditions on an office-supplied value fall «على المدير مرّةً واحدة» — on the manager, once,
   *     and never on the employee. It is SEPARATE from every permission to DO the act the value
   *     governs (module paper §٤.١: whoever may act is not thereby able to declare what the law
   *     requires), which is why a placement officer working under art. 15/d's ceiling every day
   *     cannot move it.
   *   * `legal-value.read` → **BRANCH_DEPARTMENT_MANAGER and COMPLIANCE_OFFICER**. The manager,
   *     because declaring a value one cannot read back is not a capability; the compliance officer,
   *     because `license.manage` is already theirs and these figures are what the licence rules
   *     read.
   *
   * **EXECUTIVE_MANAGEMENT is deliberately NOT included**, on the recorded rule that widening a
   * grant the owner has not named is not a tidy-up.
   *
   * ## ✅ RATIFIED — OWNER DECISION 130, ruling 5 (11 November 2026)
   *
   * `docs/decision-130-three-insurers-per-request-and-four-rulings.md`. Both grants above were the
   * owner's: `legal-value.declare` to BRANCH_DEPARTMENT_MANAGER, and `legal-value.read` to that
   * role and COMPLIANCE_OFFICER.
   *
   * ## 🔴 AND STRUCK THE NEXT DAY BY OWNER DECISION 131 — BOTH ROLE LISTS ARE EMPTY NOW
   *
   * `docs/decision-131-new-permission-shown-green-office-decides.md`. Not a reversal of her mind:
   * **the question she ratified had been put to her wrongly, and the error was mine.** It was
   * framed as the template every NEW OFFICE starts with, and that is not what these arrays are.
   *
   * MEASURED 2026-11-12, which is what settled it:
   *
   *   * `seed.ts:1222` writes these grants with `organizationId: DEFAULT_ORGANIZATION_ID` — the
   *     DEMO office, and nowhere else. The twelve seeded roles exist only there.
   *   * `office-registration.service.ts` `createAdministratorRole` gives a genuinely-registered
   *     office exactly ONE role, «مدير المكتب», from `OFFICE_ADMINISTRATOR_GRANTS`.
   *   * On dev the two registered offices (`069d420a`, `c1cd73e5`) hold exactly **47 codes on one
   *     `OFFICE_ADMINISTRATOR` role and ZERO business capabilities**; and `legal-value.*` is held
   *     by **no organization at all**, not even the demo office.
   *
   * ⟶ So ruling 5 never touched a real office, and these arrays were never the thing I described.
   * Her model is «احنا بنطلّع كل صلاحيات النظام بالمصفوفة وما بنعطي ولا وحدة لحدا» — we expose every
   * permission in the matrix and grant none of them. A new code lands marked «جديدة», the
   * administrator is notified with its name, its description and the screen or button it guards,
   * and the office decides: «احنا ما النا دخل».
   *
   * ⛔ SO DO NOT PUT A ROLE BACK IN EITHER ARRAY. `permissions.spec.ts` no longer requires one —
   * that assertion was rewritten in the same commit, and its own comment carries the reasoning.
   *
   * ## 🔴 CORRECTED 2026-11-12, SAME DAY: THERE IS NO DEFERRED DROP, AND MY FIRST NOTE HERE
   * ## HAD THE DIRECTION BACKWARDS
   *
   * This paragraph first said *these three grants are still IN the dev and db-test databases, so
   * the next seed from nothing drops the default office 519 → 516 and the web fixture must be
   * regenerated in that commit*. **Both halves are false, and the measurement that refutes them is
   * the one in §1 above.**
   *
   * MEASURED on dev, per code: `legal-value.declare` and `legal-value.read` hold **0** grants —
   * zero, in every organization, which is the same measurement that showed decision 130's ruling 5
   * never reached a real office. The grants were never written, because these two codes were minted
   * on 2026-11-11 and `db:seed` has not run on dev since. And `apps/web/e2e/fixtures/
   * role-permissions.ts` lists both codes in its CATALOGUE section and carries **no grant for
   * either** in its grid.
   *
   * ⟶ So the fixture's *12 roles, 519 grants* NEVER INCLUDED THEM. A seed from nothing BEFORE
   * this change would have written 522; after it, 519 — which is what the fixture already declares.
   * **Nothing needs regenerating, and there is no drop to meet.**
   *
   * ⚠️ The error is kept visible rather than quietly replaced, because it is the shape this
   * repository keeps paying for: 519 was read off a database seeded BEFORE the codes existed, and
   * subtracting from it assumed it contained them. A figure's UNIT includes the date it was taken.
   *
   * ⚠️ AND THE ARABIC DESCRIPTIONS ARE **NOT** RATIFIED BY THAT. Both codes stay on
   * `AWAITING_OWNER_REVIEW` in `apps/web/lib/admin/permission-descriptions.test.ts`, because the
   * two things are separate questions: *who holds this code* is answered, and *is this sentence
   * hers* is not. Both lines are COMPOSED from runs shipping elsewhere rather than sliced whole,
   * and they go to her in message 36's §6 table. Taking them off that list on the strength of the
   * grant ratification would claim she wrote a sentence she has never seen — which is exactly what
   * that list exists to prevent.
   */
  {
    code: "legal-value.read",
    module: "compliance-risk",
    description:
      "Read the legal values the system computes with: the figures Instructions No. 9 of 2026 states, each with its article and the printed page it was read on, and any value this office has itself declared for a figure the Central Bank has deferred to a decision it has not issued. Reading shows the whole dated history, not only the figure in force today, because an old transaction was computed at the value in force on its own day and the record has to be able to show which one that was",
    // OWNER DECISION 131: no role. The code lands in every office's matrix marked «جديدة» and the
    // office decides. See the note above this pair.
    roles: [],
    /*
     * AND IT IS THE DATE THAT MAKES THE MARK APPEAR — decision 131, built in message 38.
     *
     * 2026-11-11 is when this code actually arrived: migration `20261216100000_legal_values`,
     * commit `27e651b0`, measured rather than chosen. ⛔ Not the date the `introducedAt` column
     * landed, which would be a lie about when the office's catalogue changed.
     *
     * MEASURED 2026-11-14 on dev: all four brokerage offices were created before that day — the
     * latest, `069d420a`, on 2026-11-09 — so both codes are marked «جديدة» in every one of them,
     * and they are the first two codes ever to be. Neither is held by any role anywhere, which is
     * the other condition.
     */
    introducedAt: "2026-11-11",
  },
  {
    code: "legal-value.declare",
    module: "compliance-risk",
    description:
      "Declare, for this office, a legal value the instrument defers to a Central Bank decision that has not been issued — entering it with the reference it rests on and the date it takes effect, both mandatory. It does NOT permit entering or changing a figure the instrument itself states: those belong to the provider and the database refuses an office account that tries. A value already declared is never edited in place; a change is a new entry from its own date, so every transaction keeps computing at the value in force on the day it happened",
    // OWNER DECISION 131: no role. See the note above this pair.
    roles: [],
    /** Same arrival as its sibling — one migration, one commit. See the note on `legal-value.read`. */
    introducedAt: "2026-11-11",
  },
  {
    /*
     * 🔴 OWNER DECISION 189 RULING 4 — AND THE RULING HANDED THIS CHOICE TO THE ENGINEER, SO HERE
     * IS THE MEASUREMENT IT WAS MADE ON.
     *
     * Her words: «تعديل نصّ الموافقة بصلاحية إشعار الخصوصية الموجودة **إن وُجدت تحمله**؛ إن لم
     * توجد، صلاحية جديدة تنزل خضراء بلا أدوار (١٣١). يقول المهندس أيّهما.»
     *
     * ## THE EXISTING CANDIDATE, AND WHY IT IS REFUSED
     *
     * MEASURED, 3 December 2026: `privacy-notice.publish` is held by COMPLIANCE_OFFICER and
     * DATA_PROTECTION_OFFICER — exactly the audience that should author a consent text — and its
     * shipped description is *«Publish a version-controlled bilingual privacy notice»*. The ACT it
     * describes is the same act in every respect but one: it names a DIFFERENT DOCUMENT.
     *
     * ⛔ So reusing it would make a ratified description promise other than the code does. An
     * administrator granting «publish the privacy notice» would be granting authorship of the text
     * every customer is asked to consent to — which is the defect class this repository has
     * recorded twice by name, in `aml.alert.open` and `sanctions.screen`: a code named for one
     * thing that also reaches another promises other than it does. And a permission DESCRIPTION is
     * ratified text (decision 127), so it cannot simply be widened to cover both.
     *
     * ⟶ Her second branch: a NEW code, green, with no roles.
     *
     * ## ⚠️ AND THE CONSEQUENCE IS STATED RATHER THAN DISCOVERED
     *
     * With no role holding this, NO OFFICE CAN PUBLISH A CONSENT TEXT until an administrator grants
     * it — so decision 173's rows 28 and 29 are the state every office is in on day one. That is
     * not a gap: those two rows exist precisely to word it («لا يوجد نصّ موافقة منشور لمكتبك، فلا
     * تُسجَّل الموافقة الآن. أكمل الشغل، وراجع مسؤول النظام في مكتبك.»), and decision 131's
     * «جديدة» mark plus the live notification are how the administrator learns the control is
     * there.
     *
     * ⛔ AND IT IS PUBLISH-ONLY, with no sibling read code. The consent TEXT is shown to customers
     * by whoever captures consent, so gating the read would mean an officer able to take a consent
     * and unable to display the thing being consented to. `consent.manage` already reaches the
     * capture audience (4 roles, measured) and is what serves the text at the touchpoint.
     */
    code: "consent-text.publish",
    module: "pdpl",
    scope: "OFFICE",
    description:
      "Write and edit this office's own consent text — its purpose, the categories of data it covers, and the parties the data may be shared with — which is what every customer is shown before they consent. There is no built-in text: each office writes its own. Editing never overwrites: every save publishes a NEW version, the previous version can no longer be changed or removed, and each consent recorded from then on points at the exact version that was shown to that customer. Until this office publishes a first version, consent cannot be recorded at any touchpoint and the staff are told to refer to their system administrator. It does NOT permit taking or withdrawing a consent, which is a separate code",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-03",
    /*
     * EMPTY, which is her ruling 4's own instruction («تنزل خضراء بلا أدوار») and the standing rule
     * of decision 131. ⛔ Not granted to COMPLIANCE_OFFICER or the DPO even though both hold
     * `privacy-notice.publish` and both are the obvious audience: decision 181 ruling 1's precedent
     * is that a grant with no word behind it does not ship.
     *
     * ## ⚠️ AND SINCE OWNER DECISION 196 IT REACHES THE DEMO OFFICES' ADMINISTRATOR — NOBODY ELSE
     *
     * Her ruling: *«grant `consent-text.publish` to the office administrator role in the two demo
     * offices' seed only (the `customer.owner.transfer` precedent). No real office, no other
     * role.»* It unblocks decision 195 ruling 3's sample consent text, which
     * `CONSENT_TEXT_NOT_PUBLISHED` makes impossible until some role can publish one.
     *
     * ## 🔴 AND «NO REAL OFFICE» IS WHY THIS GRANT IS A DECLARED DIVERGENCE RATHER THAN A COPY
     *
     * The administrator's grant set is declared in TWO places, and they mean different things:
     * this `roles` array is what the SEED writes, and
     * `apps/api/src/modules/provider/office-administrator-grants.ts` is what a REGISTRATION writes
     * for a new office. `office-administrator-grants.parity.spec.ts` normally asserts they are
     * identical, so that a seeded office and a registered office have the same administrator.
     *
     * ⟶ Her ruling deliberately breaks that parity: the DEMO office's administrator can publish a
     *   consent text so the demo shows content, and a REAL office's administrator still cannot
     *   until that office grants it. So the code goes in the seed grid and ⛔ **NOT** in the
     *   registration list, and the divergence is DECLARED in that spec with this decision as its
     *   reason — checked in both directions, so a second divergence fails by name.
     *
     * ⚠️ AND IT HAD TO BE THE GRID RATHER THAN A GRANT BESIDE IT. Measured: `seed.ts` revokes any
     * `(seeded isSystem role, code)` couple the grid no longer gives (message 68 §4 row 23), so a
     * grant written outside the grid would be revoked by the next `db:seed`. The grid is the only
     * home a demo-office grant survives in.
     *
     * ⟶ And office B needs no second grant: `ensureRoleMirroringDefaultOffice` copies the default
     *   office's grants when it mirrors the role, so «the two demo offices» follows from this one.
     *
     * ⚠️ AND A THIRD DEMO OFFICE EXISTS SINCE OWNER DECISION 220, WHICH THIS GRID DOES NOT TOUCH.
     * Office C's one role is built by `seed-demo-office-c.ts` from the CATALOGUE — every code a
     * brokerage office may hold, derived rather than listed, so ruling 3's «يأخذ كل صلاحية جديدة
     * تلقائياً» holds without anybody editing a grid. ⛔ So «the two demo offices» is still the
     * right sentence ABOUT THIS FILE: the third is not seeded here, and nothing in the mirror
     * reaches it.
     *
     * ⛔ THE ADMINISTRATOR AND NOT THE COMPLIANCE OFFICER OR THE DPO, which is her ruling and also
     * the only reading that leaves the paragraph above standing: those two are the obvious AUTHORS
     * and granting them would be the «grant with no word behind it» decision 181 ruling 1 refuses.
     */
    roles: [OFFICE_ADMIN],
  },
  {
    /*
     * 🔴 OWNER DECISION 135 — THE PROVIDER ENTERS AN INSTRUMENT FIGURE FROM A SCREEN, AND THIS IS
     * THE «صلاحية منصّة خاصة بالإضافة، مخفية عن مصفوفة المكاتب كبقية `provider.*`» SHE ASKED FOR
     * BY NAME in that decision's «ما يُبنى» item 3.
     *
     * «بنعمل صلاحية واحدة بتكون مع الادمن هو الي بيضيف القيمة الجديدة … و بيمشي عليها المكتب زي ما
     * كان ماشي ع القديمة. احنا ليش بدنا نصيب الكود خلص.»
     *
     * ## ⛔ IT IS SEPARATE FROM `legal-value.declare`, AND THE SEPARATION IS THE WHOLE POINT
     *
     * `legal-value.declare` is an OFFICE declaring a figure the instrument DEFERRED to a Central
     * Bank decision nobody has issued — the office's own judgement, carrying the office's own
     * reference. This code enters a figure the INSTRUMENT ITSELF STATES, for every office at
     * once. Decision 123 criterion 7 is that an office may never do the second, and the database
     * refuses it in three places; one code covering both would make that refusal a matter of
     * which route somebody called.
     *
     * ## PLATFORM-SCOPED, SO IT REACHES NO BROKERAGE OFFICE AND DECISION 131 IS UNTOUCHED
     *
     * `roles: []` here and GRANTED IN `seed.ts`'s PLATFORM_OPERATOR BLOCK — this array seeds the
     * eleven legacy roles of the DEFAULT brokerage office, and a PLATFORM code belongs to the
     * provider's own role, which is built separately. The precedent is decision 180 ruling 7 for
     * `provider.organization.deactivate`: platform staff have no real office, so naming the
     * holder here grants nothing inside any brokerage.
     *
     * ## AND IT CARRIES THE CORRECTION TOO, DELIBERATELY — unlike the deactivate pair's reasoning
     *
     * Her answer of 15 ت٢ closed item 5 with «لا شخص ثانٍ يعتمد»: a correction is an ordinary edit
     * when somebody notices. So an operator who may enter a figure may fix the one they mistyped.
     * Splitting them would mean the person who made the mistake needs somebody else to repair it,
     * which is the state that leaves a wrong figure standing because the second person is away.
     */
    code: "provider.legal-value.declare",
    module: "provider",
    scope: "PLATFORM",
    description:
      "Enter, for every office at once, a figure Instructions No. 9 of 2026 itself states — with its article, the printed page it was read on, and the date it takes effect — and correct one entered in error. Adding never edits: the figure in force is closed at the new one's effective date and kept, so an old transaction still computes at the value in force on its own day. A correction does not erase either: the wrong figure stays in the history marked as corrected, with who corrected it and when. Every office administrator is notified once of each change. It does NOT permit declaring a value the instrument defers to a decision the Central Bank has not issued — that is each office's own, under its own code",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-02",
    /*
     * EMPTY, like every PLATFORM code and for the same reason: this grid is "granted BY an office
     * TO its own roles", and no office may enter a figure the instrument states (decision 123
     * criterion 7). The PROVIDER organization's `PLATFORM_OPERATOR` role holds it.
     */
    roles: [],
  },
  /*
   * 🔴 ART. 15/d's DECLARATION — ITS OWN PERMISSION, SEPARATE FROM THE PERMISSION TO SEND.
   *
   * Module paper §٤.١, element 3: whoever can ACT is not thereby able to DECLARE. A placement
   * officer who sends quote requests all day cannot admit a regulatory breach on the office's
   * behalf — that is a different act with a different consequence, and `rfq.create` must not
   * carry it.
   *
   * ## IT IS GRANTED TO NOBODY, AND THAT IS WHAT MAKES IT THE FIRST REAL TEST OF DECISION 131
   *
   * `declared-act.config.ts` has named this string since message 36 and deliberately did NOT
   * mint it, because at the time minting an OFFICE-scoped code meant granting it to at least one
   * role — `permissions.spec.ts` refused `roles: []` — and that grant was the owner's to ratify.
   *
   * OWNER DECISION 131 removed that requirement and inverted the default: we expose every
   * permission and grant none. ⟶ So this code lands held by no role anywhere, marked «جديدة» in
   * every office's matrix, with the administrator notified.
   *
   * 🔴 AND THE CONSEQUENCE IS REAL RATHER THAN THEORETICAL, which is why it is written here.
   * MEASURED 2026-11-12: every permission-adding migration before this one — 8 of 8 — backfilled
   * its grant, so no code in this product's history has ever closed a button that was open. This
   * one does: from the moment it ships, a quote request to fewer than three insurers with NO
   * exemption cannot be declared until an administrator grants it. **That is decision 131 working
   * as intended, not a regression** — and it is safe only because the notification is live and
   * names what the code guards. ⛔ Do NOT pre-grant it to keep the path open.
   *
   * An EXEMPTED request is unaffected, and so is every request reaching three or more — which is
   * 84.3% of them on the seeded distribution. The refusal reaches the minority of the minority.
   */
  {
    code: "declared-act.article-15-d.declare",
    module: "compliance-risk",
    description:
      "Declare that a quote request is going to fewer than three insurance companies with none of art. 15/d's five exemptions applying — writing the reason, ticking the acknowledgement, and recording the act against the request. SEPARATE from the permission to send a quote request, deliberately: whoever may act is not thereby able to admit a breach on the office's behalf. It does not permit editing or deleting a declaration once made, which no permission does",
    // OWNER DECISION 131: no role. See the note above.
    roles: [],
    /** The day it ships. It is the first code ever to arrive ungranted AND close a path, so the
     *  mark and the notification are the whole of how an office learns it exists. */
    introducedAt: "2026-11-14",
  },
  /**
   * 🔴 OWNER DECISION 128 — THE STANDING DECLARATION THAT OPENS ISSUANCE PAST EXPIRY.
   *
   * Past the printed expiry of its latest term, an office that filed its renewal on time and
   * attached the proof may still practise — but ONLY once a holder of this code has declared,
   * ONCE for that term, that no refusal and no deficiency notice has arrived from the Central
   * Bank. The declaration is the fourth of decision 128's four conditions.
   *
   * ⛔ `roles: []` — OWNER DECISION 131, and here it has a consequence worth stating plainly. An
   * office that is past expiry and under study ISSUES NOTHING until its administrator grants this
   * and a holder declares. **That is the decision working as intended**: the mark «جديدة» and the
   * live notification are how the administrator learns the code exists, and the refusal names
   * them — «راجع مسؤول النظام في مكتبك.» ⛔ Do NOT pre-grant it to keep the path open.
   *
   * SEPARATE FROM `license.manage`, deliberately. That code already governs the licence term and
   * is what attaches the filing proof — no code is minted for the proof. But attaching a document
   * is recording a fact; declaring that the regulator has sent nothing is swearing to one, and
   * decision 128 §3 requires the declaration be made by «حامل الصلاحية» rather than by whoever
   * can edit the licence record.
   */
  {
    code: "license-renewal.declare",
    module: "compliance-risk",
    description:
      "Declare, once for a licence term, that the office has received no renewal refusal and no deficiency notice from the Central Bank — the standing declaration that, together with a timely filing and its attached proof, lets the office keep issuing past the printed expiry while the renewal is under study. SEPARATE from the permission to maintain the licence record, deliberately: attaching the filing proof records a fact, and this swears to one. It does not permit editing or deleting a declaration once made, which no permission does",
    // OWNER DECISION 131: no role. See the note above.
    roles: [],
    /** The day it ships. Like `declared-act.article-15-d.declare`, it arrives ungranted AND
     *  closes a path, so the mark and the notification are the whole of how an office learns it
     *  exists before it needs it. */
    introducedAt: "2026-11-16",
  },
  {
    code: "compliance-calendar.manage",
    module: "compliance-risk",
    description: "Manage the regulatory compliance calendar",
    roles: [COMPLIANCE],
  },
  {
    code: "risk-register.manage",
    module: "compliance-risk",
    description:
      "Manage the operational/cyber/financial/compliance/reputational risk register",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "pi-policy.manage",
    module: "compliance-risk",
    description: "Manage the broker's own Professional Indemnity policy record",
    roles: [COMPLIANCE],
  },
  {
    code: "incident.report",
    module: "compliance-risk",
    description: "Report a security/privacy incident",
    roles: [
      SALES,
      PLACEMENT,
      CLAIMS,
      FINANCE,
      COMPLIANCE,
      MANAGER,
      ADMIN,
      DPO,
      OFFICE_ADMIN,
    ],
  },
  {
    code: "incident.contain",
    module: "compliance-risk",
    description: "Execute incident containment actions",
    roles: [ADMIN, COMPLIANCE, OFFICE_ADMIN],
  },
  // Classification and the Senior Management co-sign are two halves of one
  // control, and until Phase 2 a single code gated BOTH — so the role NAME was
  // the only thing telling them apart (`incident.service.ts` refused a
  // non-DPO classify and a non-Executive co-sign by name). A custom role was in
  // neither check and could reach neither action, and one code could not express
  // "may classify but not co-sign" at all.
  //
  // Split into three. `incident.senior-management.notify` exists because the
  // notification stamp had no role narrowing, so BOTH the DPO and Executive
  // Management could make it; narrowing `incident.classify` to the DPO alone
  // would have silently taken that from Executive Management.
  //
  // An office CAN grant both halves to one role. Instance-level independence
  // does not depend on this split: `assertDifferentActors` still refuses a
  // co-sign by whoever recorded the classification, so nobody co-signs their own
  // work however the roles are arranged. Phase 3's permission matrix warns on
  // the combination rather than refusing it — a small office may legitimately
  // want it.
  {
    code: "incident.classify",
    module: "compliance-risk",
    description:
      "Classify an incident as Material or Non-Material (the DPO half of the pair; the co-sign is a separate permission)",
    roles: [DPO],
  },
  {
    code: "incident.classification.co-sign",
    module: "compliance-risk",
    description:
      "Co-sign a Material incident classification as Senior Management — the independent second actor, never the one who classified it",
    roles: [EXEC],
  },
  {
    code: "incident.senior-management.notify",
    module: "compliance-risk",
    description:
      "Record that Senior Management was notified of a Material incident (a manual stamp, not part of the classify/co-sign pair)",
    roles: [DPO, EXEC],
  },
  {
    code: "incident.notify-regulator",
    module: "compliance-risk",
    description:
      "Send a multi-regulator incident notification (CBJ / NCSC / PDPC)",
    roles: [DPO, COMPLIANCE],
  },
  {
    // Part 4 step 4 — DECLARING that this office combines the two halves of a maker/checker pair.
    //
    // OFFICE_ADMINISTRATOR alone, and the omissions are the design. COMPLIANCE, EXECUTIVE_MANAGEMENT and
    // EXTERNAL_AUDITOR hold `internal-controls.view`, which is the self-approval report — whoever DECLARES
    // the mode must not be whoever REVIEWS the acts it permits. That is the same segregation principle one
    // level up, applied to the control that weakens a control, and it is asserted by a test rather than left
    // as a comment.
    code: "duty-segregation.mode.declare",
    module: "compliance-risk",
    description:
      "Declare whether this office separates the two halves of a maker/checker pair, with a recorded reason",
    roles: [OFFICE_ADMIN],
  },
  {
    // MODULE 0-ب, DECISION 36 — READING the conflict-of-interest disclosure register.
    //
    // THERE IS NO CODE FOR DECLARING, and that is structural rather than an omission: the discloser
    // is the SUBJECT. The same reasoning leaves `AccessRecertificationItem`'s maker permission
    // empty, where no permission exists or can — and it bites harder here, because a code an office
    // could withhold would leave the person who HAS the conflict unable to say so.
    //
    // THE HOLDER IS A TEMPLATE DEFAULT AND NOT A LOCK (decision 80). The owner's words were "the
    // OFFICE MANAGER", and MEASURED against the seeded grid there is no role of that name: the
    // twelve are SALES_RELATIONSHIP_OFFICER, PLACEMENT_TECHNICAL_OFFICER, POLICY_CHECKING_OFFICER,
    // CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, COMPLIANCE_OFFICER, BRANCH_DEPARTMENT_MANAGER,
    // DATA_PROTECTION_OFFICER, SYSTEM_SECURITY_ADMINISTRATOR, EXECUTIVE_MANAGEMENT,
    // EXTERNAL_AUDITOR and OFFICE_ADMINISTRATOR. `BRANCH_DEPARTMENT_MANAGER` is the manager role in
    // this product — the one the concentration measurement itself reports as "the MANAGER" — so it
    // is the one shipped, and an office may grant it elsewhere.
    //
    // COMPLIANCE_OFFICER IS THE OBVIOUS SECOND HOLDER and is deliberately NOT shipped: the owner
    // named one role, and widening a grant she named precisely is not a tidy-up. Reported instead.
    code: "conflict-of-interest.register.read",
    module: "compliance-risk",
    description:
      "Read the conflict-of-interest disclosure register — the conflicts this office's people have declared about themselves",
    roles: [MANAGER],
  },
  {
    code: "internal-controls.view",
    module: "compliance-risk",
    description: "View the periodic self-approval (maker/checker) audit report",
    roles: [COMPLIANCE, EXEC, AUDITOR],
  },
  {
    code: "internal-audit.record",
    module: "compliance-risk",
    description: "Record an internal audit finding",
    roles: [COMPLIANCE],
  },
  {
    code: "internal-audit.close",
    module: "compliance-risk",
    description: "Close an internal audit finding after remediation",
    roles: [COMPLIANCE, MANAGER],
  },
  {
    code: "audit-log.read",
    module: "compliance-risk",
    description: "Read the immutable audit log",
    roles: [COMPLIANCE, ADMIN, AUDITOR, OFFICE_ADMIN],
  },
  {
    code: "document-history.read",
    module: "compliance-risk",
    description: "Read document version/workflow history",
    roles: [COMPLIANCE, AUDITOR],
  },
  {
    code: "workflow-history.read",
    module: "compliance-risk",
    description: "Read workflow-state transition history for a record",
    roles: [COMPLIANCE, AUDITOR],
  },
];

// ----------------------------------------------------------------------
// Domain G — Management (Processes 58-65)
// ----------------------------------------------------------------------
const management: PermissionSeed[] = [
  {
    code: "kpi-dashboard.view",
    module: "management-reporting",
    description: "View the general KPI dashboard across every module",
    roles: [MANAGER, EXEC],
  },
  {
    code: "dashboard.sales.view",
    module: "management-reporting",
    description: "View the Sales KPI dashboard",
    roles: [SALES, MANAGER, EXEC],
  },
  {
    code: "sales-target.manage",
    module: "management-reporting",
    description: "Set and revise sales targets per employee/team",
    roles: [MANAGER, EXEC],
  },
  {
    code: "dashboard.policy.view",
    module: "management-reporting",
    description: "View the Policy dashboard",
    roles: [PLACEMENT, POLICY_CHECK, MANAGER, EXEC],
  },
  {
    code: "dashboard.claims.view",
    module: "management-reporting",
    description: "View the Claims dashboard",
    roles: [CLAIMS, MANAGER, EXEC],
  },
  {
    code: "dashboard.financial.view",
    module: "management-reporting",
    description: "View the Financial dashboard",
    roles: [FINANCE, MANAGER, EXEC],
  },
  {
    code: "dashboard.compliance.view",
    module: "management-reporting",
    description: "View the Compliance dashboard",
    roles: [COMPLIANCE, DPO, MANAGER, EXEC],
  },
  {
    code: "insurer-performance.view",
    module: "management-reporting",
    description: "View insurer performance scores",
    roles: [MANAGER, EXEC],
  },
  {
    code: "employee-performance.view",
    module: "management-reporting",
    description: "View employee performance KPIs",
    roles: [MANAGER, EXEC],
  },
  {
    code: "dashboard.executive.view",
    module: "management-reporting",
    description: "View the executive management dashboard",
    roles: [EXEC, MANAGER],
  },
  {
    code: "portfolio-analysis.view",
    module: "management-reporting",
    description: "View portfolio analysis by line/insurer/segment/geography",
    roles: [MANAGER, EXEC],
  },
  {
    code: "profitability-analysis.view",
    module: "management-reporting",
    description:
      "View profitability analysis (commission income vs. cost-to-serve)",
    roles: [EXEC, FINANCE],
  },
  {
    code: "planning-export.generate",
    module: "management-reporting",
    description: "Export portfolio/market data for strategic planning",
    roles: [EXEC],
  },
];

// ----------------------------------------------------------------------
// Domain H — Supporting Operations (Processes 66-74)
// ----------------------------------------------------------------------
const supportingOperations: PermissionSeed[] = [
  // `employee.manage` gated FOUR routes: create, list, get — and reveal an
  // employee's national ID. One code for "manage an HR record" and "read a
  // person's national identity number" is the gap this splits. Part 10.2
  // classifies that field Highly Confidential; it is encrypted at rest and every
  // reveal already needs a >=10-character justification and writes an audited
  // READ flagged `isSensitiveDataAccess`. The GATE was the part that was too
  // wide.
  //
  // Migration 20261007100000 renames `employee.manage` to `employee.read` IN
  // PLACE, so both existing grants follow it and nobody loses the ability to
  // read an employee. `create` and `update` are then granted explicitly to the
  // same two roles, preserving their reach.
  {
    code: "employee.read",
    module: "supporting-operations",
    description: "View employee records and their licensing/training history",
    roles: [ADMIN, MANAGER, OFFICE_ADMIN],
  },
  {
    code: "employee.create",
    module: "supporting-operations",
    description: "Create an employee (HR) record",
    roles: [ADMIN, MANAGER, OFFICE_ADMIN],
  },
  {
    code: "employee.update",
    module: "supporting-operations",
    description: "Correct an existing employee record",
    roles: [ADMIN, MANAGER, OFFICE_ADMIN],
  },
  {
    // COMPLIANCE ONLY, and that is the reduction this split exists for. The
    // administrator and the Branch/Department Manager both hold
    // `employee.manage` today and therefore this; neither keeps it. An
    // administrator provisions accounts — they do not need to read an employee's
    // national identity number, and the Office Administrator role Phase 3 seeds
    // deliberately does not carry this code either.
    //
    // Compliance is the holder because it already has the equivalent reach on
    // customers for KYC, so the capability sits with the function whose job
    // requires verifying an identity document.
    code: "employee.national-id.reveal",
    module: "supporting-operations",
    description:
      "Reveal an employee's unmasked national ID with a written justification (Part 10.2 Highly Confidential; every reveal is an audited sensitive read)",
    roles: [COMPLIANCE],
  },
  {
    code: "training.record",
    module: "supporting-operations",
    // OWNER DECISION 236 (M12/15) — one register of three kinds since module 12.
    description:
      "Record a training course for an employee — professional (the fifteen hours a year), anti-money-laundering or security awareness — with its dates, hours, provider and certificate",
    roles: [ADMIN, MANAGER, OFFICE_ADMIN],
  },
  {
    code: "deprovisioning.execute",
    module: "supporting-operations",
    description:
      "Execute the access de-provisioning checklist on an employment-status change",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  // `vendor.manage` split into the four actions (Phase 1 of the four-action scheme). Every role that
  // held the umbrella holds all four, so nobody lost a capability — migration 20261026100000 does the
  // same for every database, including an office's own custom roles.
  {
    code: "vendor.read",
    module: "supporting-operations",
    description:
      "View the vendor register, a vendor's record, and its data-share readiness",
    /*
     * `DPO` ADDED 2026-11-07 — an OWNER-APPROVED EXCEPTION to her own standing rule, recorded here
     * because the rule is that a role is never handed a permission to make a screen work.
     *
     * THE REASON: `dpa.approve` is the DPO's alone, and it gates
     * `POST /data-processing-agreements/:id/dpo-approve` — the approval of a data-processing
     * agreement, which lives on `/vendors/[id]`. The DPO held NO `vendor.read`, so the only role
     * permitted to give that approval could not open the screen it lives on, and no spec had ever
     * pressed the control. Measured in module 0-c batch 6b while gating that screen (row 28).
     *
     * `vendor.read` ONLY, and the narrowness is the condition: NOT `vendor.update`, NOT
     * `vendor.deactivate`. The DPO approves an agreement; the DPO does not administer vendors.
     * `vendor-screen-permissions.spec.ts` asserts the screen keeps those three codes distinct, and
     * `vendor.e2e-spec.ts` asserts both directions of this grant — that the DPO can now open and
     * approve, and that the DPO still cannot update or deactivate. **The second half is what stops
     * the exception becoming a precedent.**
     */
    roles: [COMPLIANCE, MANAGER, ADMIN, OFFICE_ADMIN, DPO],
  },
  {
    code: "vendor.create",
    module: "supporting-operations",
    description: "Register a vendor",
    roles: [COMPLIANCE, MANAGER, ADMIN, OFFICE_ADMIN],
  },
  {
    // Also gates the risk tier, the annual review, and raising or signing a data-processing agreement.
    // Signing a legal agreement is not an edit, and it wants its own code — recorded in IMPROVEMENTS
    // rather than invented here, because inventing one is a capability decision the owner has not made.
    code: "vendor.update",
    module: "supporting-operations",
    description:
      "Correct a vendor record, set its risk tier, record an annual review, raise and sign a data-processing agreement",
    roles: [COMPLIANCE, MANAGER, ADMIN, OFFICE_ADMIN],
  },
  {
    code: "vendor.deactivate",
    module: "supporting-operations",
    description: "Terminate a vendor and revoke its access",
    roles: [COMPLIANCE, MANAGER, ADMIN, OFFICE_ADMIN],
  },
  {
    code: "information-asset.manage",
    module: "supporting-operations",
    description: "Manage the ISO 27001 information asset inventory",
    roles: [ADMIN, COMPLIANCE, OFFICE_ADMIN],
  },
  {
    code: "dpa.approve",
    module: "supporting-operations",
    description: "Give High-tier DPO approval on a Data Processing Agreement",
    roles: [DPO],
  },
  {
    code: "bcp-dr.manage",
    module: "supporting-operations",
    description: "Manage Business Continuity / Disaster Recovery plans",
    roles: [ADMIN, COMPLIANCE, OFFICE_ADMIN],
  },
  {
    code: "kb.publish",
    module: "supporting-operations",
    description: "Publish a knowledge-base article",
    roles: [COMPLIANCE, MANAGER, PLACEMENT],
  },
  // `document.manage` split into the two actions that EXIST. There is no route that edits a document
  // in place — a change is a new version, which is a create — and deletion already has its own code
  // (`document.delete-override`). Declaring `document.update` and `document.deactivate` to make the set
  // look symmetrical would add two codes nothing can exercise, which is the unreachable-surface defect
  // of IMPROVEMENTS § 1.44 pointed the other way. They arrive when the capability does (Phase 2 owns
  // the "manage implies update" lie).
  {
    code: "document.read",
    module: "supporting-operations",
    description:
      "View the document register, a document, and the classification summary",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE, COMPLIANCE],
  },
  {
    code: "document.create",
    module: "supporting-operations",
    description: "Upload a document and add a new version of one",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE, COMPLIANCE],
  },
  {
    code: "document.delete-override",
    module: "supporting-operations",
    description:
      "Logged privileged override to delete a document (deletion is disabled by default)",
    roles: [ADMIN, DPO],
  },
];

// ----------------------------------------------------------------------
// Part D — Personal Data Protection / PDPL (M-series)
// ----------------------------------------------------------------------
const pdpl: PermissionSeed[] = [
  {
    code: "consent.manage",
    module: "pdpl",
    description: "Capture/withdraw consent at a defined touchpoint",
    roles: [SALES, PLACEMENT, CLAIMS, DPO],
  },
  {
    code: "dsr.log",
    module: "pdpl",
    description:
      "Log a Data Subject Request the same business day it is received",
    roles: [SALES, FINANCE, CLAIMS, COMPLIANCE, DPO],
  },
  {
    code: "dsr.handle",
    module: "pdpl",
    description: "Work a DSR as its assigned DPO handler",
    roles: [DPO],
  },
  {
    code: "dsr.close",
    module: "pdpl",
    description:
      "Close a Data Subject Request (never closeable while a retention flag is open)",
    roles: [DPO],
  },
  {
    /*
     * MODULE 0 CLOSE, DECISION 3 — THE EDIT HALF.
     *
     * `retention-schedule.manage` gated BOTH the edit and the Legal Counsel confirmation, which made
     * "a retention period one person chose and confirmed alone" unrepresentable as a defect: there
     * was one code, so there was nothing to separate.
     *
     * Splitting it is only half the work, and the owner was explicit that the other half is what
     * matters: "splitting the codes alone would leave two codes with no enforcement — separated in
     * appearance only". So migration `20261128100000` gives the table a MAKER column, a CHECKER
     * column, an escape column and a CHECK constraint, and the pair is registered in
     * `maker-checker-pairs.config.ts` — which is what makes the database, the readiness signal and
     * the office's declared separated/merged state pick it up automatically.
     *
     * WHICH OF THE TWO A PERSON HOLDS IS THE OFFICE'S CHOICE. Both successors go to both roles that
     * held the umbrella, because withdrawing one from one role here would be this product deciding
     * an office's separation of duties for it. A one-person office is covered by the declared merged
     * state, with the hat recorded per step.
     */
    code: "retention-schedule.read",
    module: "pdpl",
    description:
      "Read the office's retention schedule — each record category, its period and its legal basis (read-only)",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-11-30",
    /*
     * 🔴 OWNER DECISION 167/9 (27 Nov 2026) — «الدور الجاهز للمدير يأخذ قراءة جدول الاحتفاظ.»
     *
     * ⚠️ AND THIS IS THE OWNER'S EXPLICIT, SINGLE EXCEPTION TO A STANDING RULE, IN HER OWN WORDS:
     * «استثناء صريح بقرار الإدارة من القاعدة الدائمة "لا يُمنح دور رمز صلاحية لتعمل شاشة"، لهذه
     * الحالة وحدها، ولا يُقاس عليه».
     *
     * ⛔ SO NOTHING IS REASONED FROM IT. It is one role and one code because she said so, and the
     * next time a screen needs a grant the answer is still no.
     *
     * ## WHY A NEW CODE RATHER THAN GIVING THE MANAGER AN EXISTING ONE
     *
     * `GET /retention-schedule` was gated on `retention-schedule.update` OR
     * `retention-schedule.confirm` — a READ behind two WRITE codes. Granting the manager either
     * would have let them SET or CONFIRM a retention period, which is the maker/checker pair the
     * sixteenth constraint was built for. A read code is what her ruling actually asks for.
     *
     * ⚠️ AND IT IS ADDED TO THE GET's ANY-OF LIST rather than replacing it, so no current reader
     * loses the screen.
     */
    roles: [MANAGER],
  },
  {
    code: "retention-schedule.update",
    module: "pdpl",
    description:
      "Set a record category's retention period and its legal basis. The MAKER half of a maker/checker pair: whoever sets a period cannot also confirm it as Legal Counsel unless the office has declared merged duties, in which case the act is recorded",
    roles: [COMPLIANCE, DPO],
  },
  {
    /*
     * THE CONFIRM HALF — and it is the checker, so it is registered in `checker-roles.config.ts`
     * too. A pair added to the maker/checker registry WITHOUT a code there is a pair whose checker
     * half can be handed out silently: the database still refuses a self-confirmation, but nothing
     * reports that an office granted one role both halves. That was found on 2026-10-13 for
     * `needs-assessment.approve` and is not repeated here.
     */
    code: "retention-schedule.confirm",
    module: "pdpl",
    description:
      "Confirm a retention period as Legal Counsel, stamping the date AND the actor. The CHECKER half: refused for whoever set the period, unless the office has declared merged duties — in which case the declaration is recorded against the row",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "retention.extend",
    module: "pdpl",
    description:
      "Extend the retention of specific records past the period set for their category, on one of exactly three bases — a named legislative provision, a live legal hold or dispute, or the customer's explicit consent. Free text may accompany a basis; it may not BE one. Every extension is recorded in the register with which records, which basis, who, when and until when, so it can be justified from one place. Extending WITHOUT legislative cover and WITHOUT the customer's consent carries real liability under the PDPL, which is why the basis is a closed list rather than a field",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "retention.archive.retrieve",
    module: "pdpl",
    description:
      "Read a record that is in the BLOCKED retention phase — past the period its category was given, kept only to satisfy a statutory minimum, and otherwise out of every ongoing report and sweep. Retrieval is permitted on these bases and no others: a judicial request; an official audit by the Central Bank of Jordan; a request from the Anti-Money Laundering and Counter-Terrorist Financing Unit; or another legitimate reason that none of those covers, written out in the box. Each retrieval is recorded in an append-only register with the basis, who asked and for what, which cannot afterwards be edited or deleted. Holding this does NOT permit retrieval for the office's own purposes — that is the processing the block exists to prevent",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "retention.dispose.nominate",
    module: "pdpl",
    description: "Nominate a disposal batch (maker side of dual control)",
    roles: [MANAGER],
  },
  {
    code: "retention.dispose.approve",
    module: "pdpl",
    description:
      "Give final DPO approval on a disposal batch (checker side of dual control)",
    roles: [DPO],
  },
  {
    code: "legal-hold.manage",
    module: "pdpl",
    description: "Place/review a Legal Hold",
    roles: [DPO],
  },
  {
    code: "cross-border-transfer.approve",
    module: "pdpl",
    description: "Approve a cross-border personal-data transfer",
    roles: [DPO],
  },
  {
    code: "data-sharing.request",
    module: "pdpl",
    description: "Request a one-off data share with a third party",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE, COMPLIANCE],
  },
  {
    code: "data-sharing.approve",
    module: "pdpl",
    description: "Approve a third-party data-sharing request",
    roles: [DPO],
  },
  {
    code: "dpia.review",
    module: "pdpl",
    description: "Review a DPIA screening result / escalate to a Full DPIA",
    roles: [DPO],
  },
  {
    code: "privacy-notice.read",
    module: "pdpl",
    description:
      "Read the privacy notice applicable to a touchpoint (read-only; publishing is a separate permission)",
    // The roles that stand in front of a data subject at the moment their
    // data is collected, and therefore have to be able to show them the
    // notice: Sales at lead/customer intake, Placement at risk assessment and
    // RFQ, Claims at first notification. DPO and Compliance are here because
    // they own the notices and their own admin screen reads through the same
    // endpoints — holding publish does not imply read, the grid is flat.
    //
    // Reading was previously authorised by consent.manage, which is
    // held by the same touchpoint roles. That worked, but it made a
    // WRITE permission on a DIFFERENT resource the gate for this read, so the
    // two would silently drift apart the day either changed for its own
    // reasons. Nobody may read a notice who could not already; this only
    // names the reason correctly.
    roles: [SALES, PLACEMENT, CLAIMS, DPO, COMPLIANCE],
  },
  {
    code: "privacy-notice.publish",
    module: "pdpl",
    description: "Publish a version-controlled bilingual privacy notice",
    roles: [DPO, COMPLIANCE],
  },
  {
    code: "privacy-notice.notify",
    module: "pdpl",
    scope: "OFFICE",
    introducedAt: "2026-12-27",
    description:
      "See which customers have not yet been told of a changed privacy notice, and send it to them from the office's own mailbox. It does not permit writing or publishing a notice",
    roles: [DPO, COMPLIANCE],
  },
  {
    code: "ropa.manage",
    module: "pdpl",
    description: "Maintain the Records of Processing Activities register",
    roles: [DPO],
  },
  {
    code: "dpo-workspace.view",
    module: "pdpl",
    description:
      "View the DPO Workspace aggregate screen (consent, DSR, incident, DPIA, Legal Hold, cross-border transfer registers)",
    roles: [DPO],
  },
];

// ----------------------------------------------------------------------
// Admin / RBAC surface (this task)
// ----------------------------------------------------------------------
const admin: PermissionSeed[] = [
  // READING a catalogue and CHANGING one are different decisions, and until
  // Phase 3 both codes here gated read-only GETs while being named `.manage`.
  // A permission matrix built against a row labelled "manage" that only permits
  // reading is the kind of thing an auditor asks about, so the names are settled
  // BEFORE that screen exists rather than after.
  //
  // Migration 20261005100000 RENAMES the existing rows in place rather than
  // deleting and recreating them, so every grant follows the rename and there is
  // no window in which nobody can read the catalogue.
  {
    code: "role.read",
    module: "admin",
    description: "View the office's role catalogue",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  // `role.manage` split into three; `role.read` above is the fourth and already existed.
  {
    code: "role.create",
    module: "admin",
    description: "Define a new role in this office's catalogue",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    // Renaming a role and RE-GRANTING it are the same code here, exactly as they were under
    // `role.manage` — this split neither widens nor narrows that. It is worth knowing that they are
    // different kinds of act: one changes a label, the other can hand a role every permission in the
    // system. Separating them is a capability decision, not a rename, so it is recorded rather than
    // taken (IMPROVEMENTS § 1.53).
    code: "role.update",
    module: "admin",
    description:
      "Rename a role, change what it grants, and set its MFA attributes (behind a step-up challenge)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "role.deactivate",
    module: "admin",
    description:
      "Retire a role, reactivate a retired one, and delete one that was never used",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    // There is deliberately no `permission.manage`. `Permission` is a single
    // GLOBAL catalogue describing what the software can do — an office grants
    // permissions, it never invents one — so a write capability here would name
    // an action that cannot exist. This is a rename, not a split.
    code: "permission.read",
    module: "admin",
    description:
      "View the global permission catalogue (the codes a role can be granted)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "user.manage",
    module: "admin",
    description: "Provision/deprovision user accounts and role assignments",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    /*
     * 🔴 CLEAR ANOTHER PERSON'S SECOND FACTOR — WALK FINDING S7, OWNER ANSWER OF 22 DECEMBER 2026.
     *
     * What the coordinator read: *«S7 — «إدارة» المستخدم: منح دور وتعطيل فقط … ولا «إعادة ضبط
     * المصادقة» ولا «إعادة كلمة المرور» — فمن فقد تطبيقه لا طريق له.»* A person whose authenticator
     * is on a lost phone cannot sign in and nobody in their office can help them: the only repair
     * that existed is `npm run demo:release`/`operator:release`, which are COMMAND-LINE scripts for
     * seeded accounts, and `docs/first-run.md` §٧ has carried that gap since 26 October.
     *
     * ## ⛔ IT IS NOT `user.manage`, AND THAT IS THE WHOLE REASON IT IS A SEPARATE CODE
     *
     * `user.manage` provisions accounts and assigns roles. This clears the thing that proves a
     * person is who they say they are, and the next sign-in pairs a NEW authenticator — so between
     * the reset and the pairing, a password alone opens that account. ⟶ Whoever may create a user
     * is not thereby able to take a second factor off one, which is the same split
     * `provider.legal-value.declare` makes against `legal-value.declare` one module over.
     *
     * ## IT IS GRANTED TO NOBODY — OWNER DECISION 131 AND HER ANSWER OF 22 DECEMBER
     *
     * *«كل مكتب يقرّر (القاعدة ١٣١). أخضر، بلا دور.»* ⛔ `roles: []` is therefore the SHIPPED state
     * and not an omission: the code lands green, every office administrator is notified that it
     * exists, and each office decides who holds it. ⚠️ A grant written here would be this
     * repository deciding, for every real office at once, who can clear a second factor.
     *
     * ⚠️ AND THE SCREEN BEHIND IT IS BUILT AND REACHABLE AND WILL REFUSE EVERY READER until an
     * office grants it. That is decision 131 working rather than a defect — `check:guards` and the
     * permission fixture both pin the zero.
     */
    code: "user.mfa.reset",
    module: "admin",
    description:
      "Clear another person's paired authenticator so they can pair a new one — the repair for a lost or replaced phone. Requires a written reason, which is recorded. It deletes every second-factor credential on that account and ends every live session and refresh token it holds, so a stolen phone stops working the moment the reset is recorded. It does NOT change, read or reset a password, and it does NOT exempt anybody from pairing again: the next sign-in lands on the ordinary forced-enrolment step, and a role that must always step up still must",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-22",
    roles: [],
  },

  // ---------------------------------------------------------------------------
  // Departments and branches — THE FIRST CLEAN INSTANCE OF THE FOUR-ACTION SCHEME.
  //
  // Owner decision, 2026-09-24: each thing in the system carries four separate
  // permissions — view, create, edit, delete — as separate checkboxes, so a role can
  // be given view without edit. These two are new, nothing depends on them, and codes
  // added at birth are free while re-guarding later is rework. They are the pilot:
  // get the shape right here and the rest of the catalogue follows it.
  //
  // `.deactivate` rather than `.delete`, deliberately and by the same owner rule that
  // governs roles: a department a person was once assigned to is part of that person's
  // record, so it retires rather than disappears. The code is named for what it does.
  //
  // The measured reason this could not wait: `ProvisionUserDto` requires
  // `departmentId` and `branchId` (`@Length(1, 100)`, no `@IsOptional`), and nothing
  // could create either, so the users screen submitted two empty strings and got a
  // 400. The owner read that as "the create button is broken".
  {
    code: "department.read",
    module: "admin",
    description: "View the office's departments",
    roles: [ADMIN, OFFICE_ADMIN, MANAGER],
  },
  {
    code: "department.create",
    module: "admin",
    description: "Create a department in this office",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "department.update",
    module: "admin",
    description: "Rename a department",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "department.deactivate",
    module: "admin",
    description:
      "Retire a department so it is no longer offered for new people (existing records keep it)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "branch.read",
    module: "admin",
    description: "View the office's branches",
    roles: [ADMIN, OFFICE_ADMIN, MANAGER],
  },
  {
    code: "branch.create",
    module: "admin",
    description: "Create a branch in this office",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "branch.update",
    module: "admin",
    description: "Rename a branch",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "branch.deactivate",
    module: "admin",
    description:
      "Retire a branch so it is no longer offered for new people (existing records keep it)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "security-config.read",
    module: "admin",
    description:
      "Read the security configuration (idle timeout, lockout policy, ...)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    code: "security-config.manage",
    module: "admin",
    description: "Update the security configuration",
    roles: [ADMIN, OFFICE_ADMIN],
  },
  {
    // A ROLE NAME IS NOT AN IDENTITY, applied to a display decision.
    //
    // `/settings/email` decided whether to show the server's raw error text with
    // `user.roles.includes('SYSTEM_SECURITY_ADMINISTRATOR')` — the frontend directive implemented as
    // written, and what the office-scoped RBAC design forbids. An office that names its security
    // administrator anything else was SILENTLY unrecognised: no error, just a weaker message.
    //
    // Granted to ADMIN alone, which is exactly the role that line already matched, so no office sees
    // more or less than before. An office with a differently named administrator can now be granted it,
    // which is the whole point.
    //
    // Read only by `apps/web` — there is nothing to gate server-side, because the API always returns its
    // message and the screen decides whether to render it. `permission-enforcement.inventory.spec.ts`
    // counts that as enforced; its ROOTS include the web app deliberately.
    code: "diagnostics.view",
    module: "admin",
    description:
      "See raw technical detail when something fails — the server's own error text, meant for whoever maintains the system rather than for the person doing the work. Nothing is hidden from the audit trail by withholding this; it only decides whether a screen shows the underlying message or a plain sentence",
    roles: [ADMIN],
  },
  {
    /*
     * MODULE 0 ITEM (j) — the provider dashboard: a CROSS-OFFICE read of office state.
     *
     * Granted to ADMIN alone, the same narrow grant `diagnostics.view` above takes and for a
     * related reason: this is platform-operator information rather than anything an office needs to
     * run its own business.
     *
     * THE DISCLOSURE IS REAL AND IS STATED IN THE DESCRIPTION, because an office administrator
     * deciding who holds this needs to know what it shows. It reads facts about OTHER brokerage
     * offices — who are each other's competitors — and this product has no platform-operator
     * concept, so "only the provider may hold it" is not expressible: an office granted it sees
     * every office. What bounds it is the view's column list (no customer, policy, money or
     * personal data) and this grant.
     */
    code: "provider.office-state.read",
    module: "admin",
    // MODULE 0 ITEM (j)'s GAP CLOSURE — THE FIRST AND ONLY PLATFORM-SCOPED CODE.
    //
    // This file's own header states the invariant ("no code in this grid may have an effect outside
    // the granting office") and records the deferred cure: "a `Permission.scope` column with a
    // server-side refusal and a matrix filter... if a genuinely platform-wide capability is ever
    // needed, the column is the same work then, WITH A REAL CASE TO TEST AGAINST." This is that case
    // and that column.
    //
    // Unlike `insurer.form.map`, where the cure belonged at the TABLE, there is nothing to re-scope:
    // the dashboard's whole purpose is to span tenants, which is why it reads a SECURITY DEFINER
    // view. `RoleAdminService.setPermissions` refuses this code for any non-PROVIDER organization,
    // and the office role matrix never offers it.
    scope: "PLATFORM",
    description:
      "Read the platform-wide list of brokerage offices and their state: licence number and expiry, how many licensed branches carry no business, user counts, and when each office was last used. CROSS-OFFICE — it shows other offices, not just your own — and it deliberately contains no customer, policy, premium or commission data and no personal data of any kind. Grant it only to whoever operates the platform",
    /*
     * NO SEEDED ROLE IN A BROKERAGE OFFICE, since item (j)'s gap closure. It shipped as
     * `roles: [ADMIN]` before the PROVIDER organization type existed to hold it — which left a
     * brokerage office's own administrator role holding a code whose effect reaches every other
     * office, the exact state this file's header forbids.
     *
     * The PROVIDER organization's `PLATFORM_OPERATOR` role holds it, granted by
     * `ensureProviderOrganization()` in the seed. An empty list here is not an oversight: this grid
     * is "granted BY an office TO its own roles", and no office may hold this.
     *
     * `20261117120000_withdraw_platform_grant_from_offices` removes the grants that already exist,
     * because the seed upserts and never revokes.
     */
    roles: [],
  },
  {
    /*
     * MODULE 0-ب ITEM (d) — REGISTER A BROKERAGE OFFICE ON THE PLATFORM.
     *
     * PLATFORM-scoped and the SECOND such code. Its effect is the creation of a TENANT, which is as
     * far outside the granting office as an effect can reach, so item (j)'s three layers all apply:
     * the office matrix never offers it, `setPermissions` refuses it for a non-PROVIDER
     * organization, and the route checks the caller's organization type.
     *
     * Nothing in this product could create a second office before it. Measured and recorded against
     * `soleOrganizationIdOrThrow`: the only two writers of `Organization` were the seed and the demo
     * script, neither reachable over HTTP, and the signup refusal says in its own message that a
     * second office cannot be onboarded through the application. This is the route that changes it.
     */
    code: "provider.organization.deactivate",
    module: "provider",
    description:
      "Deactivate a brokerage office or an insurance company on the platform, or reactivate one. No deletion: the record and its history stay, a written reason is required, and both acts are audited",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-11-30",
    scope: "PLATFORM",
    /*
     * 🔴 OWNER DECISION 168, AND DECISION 180 RULING 7 FOR WHO HOLDS IT.
     *
     * «المشغّل يعطّل مكتباً أو شركة تأمين ويعيد تفعيلها؛ لا حذف، بسبب مكتوب، ومُدوَّن.»
     *
     * ⛔ NO OFFICE ROLE HOLDS IT, and no office role ever should: this is the third route in the
     * product that writes into ANOTHER TENANT, and `OrganizationStandingService` checks the
     * caller's organization TYPE as a second lock — so a code granted inside an office by mistake
     * still cannot reach another office's row.
     *
     * ⚠️ `roles: []` HERE AND GRANTED IN `seed.ts`'s PLATFORM_OPERATOR BLOCK. This array seeds the
     * eleven legacy roles of the DEFAULT brokerage office; the provider's own role is built
     * separately, which is where a PLATFORM code belongs.
     *
     * ⚠️ AND ONE CODE FOR BOTH DIRECTIONS. An operator who may take an office off the platform and
     * not put it back is one mistake away from a record nobody can repair.
     */
    roles: [],
  },
  {
    code: "provider.office.register",
    module: "admin",
    scope: "PLATFORM",
    description:
      "Register a new brokerage office on the platform: its legal identity, licence term and certificate, licensed branches, professional indemnity cover, banking details and its first administrator role. CREATES A TENANT — every office registered this way is a separate, isolated set of records — and it is the only route in this product that can. Grant it only to whoever operates the platform",
    /*
     * EMPTY, like every PLATFORM code and for the same reason: this grid is "granted BY an office TO
     * its own roles", and no office may register another office. The PROVIDER organization's
     * `PLATFORM_OPERATOR` role holds it, granted by `ensureProviderOrganization()` in the seed.
     */
    roles: [],
  },
  {
    /*
     * MODULE 0-ب ITEM (f) — INVITING A REGISTERED OFFICE'S FIRST ADMINISTRATOR.
     *
     * PLATFORM-scoped and the FOURTH such code. Its effect is not the creation of a tenant — item
     * (d) already did that — it is the creation of an ACCOUNT INSIDE ONE, which is the only write in
     * this product that crosses a tenancy boundary. Separate from `provider.office.register` because
     * registering an office and giving somebody the keys to it are different acts: the first is a
     * filing, the second hands over control, and an operator trusted to file is not thereby trusted
     * to choose who runs the office.
     *
     * It is also NARROWER than its name suggests, by three refusals in the service: the target must
     * be a brokerage office, and it must have NO account yet. So this is the right to bootstrap an
     * empty office once — never a standing ability to add accounts to a live one.
     */
    code: "provider.office.administrator.invite",
    module: "admin",
    scope: "PLATFORM",
    description:
      "Create the FIRST user account inside a brokerage office the provider has registered, and grant it that office's administrator role. The only write in this product that crosses a tenancy boundary. Refused once the office has any account: from then on the office administers itself. The invited administrator is created with NO usable password and signs in by requesting a password reset — nothing here chooses or sends a password",
    /*
     * EMPTY, like every PLATFORM code and for the same reason: this grid is "granted BY an office TO
     * its roles", and no office may hold a PLATFORM code. The provider's own grant comes from
     * `PROVIDER_CODES` in the seed, and the grid guard REFUSES a PLATFORM code that names an office
     * role here — by name.
     */
    roles: [],
  },
  {
    /*
     * ITEM (f), THE COMPANY HALF — and a SEPARATE code from the office invite rather than a reuse.
     *
     * Reusing `provider.office.administrator.invite` for a company would make the name promise
     * "office" while the act reached a company, which is the exact defect class the close measured in
     * `aml.alert.open` and `sanctions.screen`: a code whose name claims more, or other, than it does.
     * A rename is the last option considered here, so the honest move is a second code.
     *
     * It is also a genuinely different act: an office administrator receives 47 codes and runs an
     * office; a company administrator receives SIX and can administer users and roles only, because
     * an insurance company has nothing else to do in this product yet.
     */
    code: "provider.insurance-company.administrator.invite",
    module: "admin",
    scope: "PLATFORM",
    description:
      "Create the FIRST user account inside an insurance company the provider has registered, and grant it that company's administrator role. Like the brokerage-office invite it crosses a tenancy boundary and is refused once the company has any account. The company administrator it creates holds SIX self-administration codes and nothing more — a company reads its own registry record and has no other capability in this product. The invited administrator is created with NO usable password and signs in by requesting a password reset",
    /*
     * EMPTY, like every PLATFORM code and for the same reason: this grid is "granted BY an office TO
     * its roles", and no office may hold a PLATFORM code. The provider's own grant comes from
     * `PROVIDER_CODES` in the seed, and the grid guard REFUSES a PLATFORM code that names an office
     * role here — by name.
     */
    roles: [],
  },
  {
    /*
     * MODULE 0-ب ITEM (e) — REGISTER AN INSURANCE COMPANY ON THE PLATFORM.
     *
     * PLATFORM-scoped and the THIRD such code, for the same reason as the second: its effect is the
     * creation of a TENANT. Separate from `provider.office.register` because the two create different
     * kinds of entity under different articles — a brokerage office is licensed under art. 10, an
     * insurance company is not — and an operator trusted to register one has not thereby been trusted
     * to register the other.
     */
    code: "provider.insurer.register",
    module: "admin",
    scope: "PLATFORM",
    description:
      "Register an insurance company on the platform: its legal identity, its licence number and certificate, the lines it is licensed to underwrite, its published quotation and claims channels, its integration method and its banking details. CREATES A TENANT. Does not touch any brokerage office's own record of that company — an office links its record itself, through its own permission. Grant it only to whoever operates the platform",
    roles: [],
  },
  {
    code: "access-recertification.cycle.start",
    module: "admin",
    description: "Start an access-recertification cycle",
    roles: [ADMIN, COMPLIANCE, OFFICE_ADMIN],
  },
  {
    code: "access-recertification.review",
    module: "admin",
    description:
      "Review and decide an access-recertification item (never one's own)",
    roles: [MANAGER, COMPLIANCE, EXEC],
  },
  // The reviewer pool has always been TWO TIERS: Compliance and line Managers
  // are assigned routinely, and Executive Management is a genuine fallback used
  // only when no routine reviewer other than the subject exists. That ordering
  // lived in the shape of `startCycle`'s code, as two lists — which a single
  // permission cannot express, because all three roles hold the same one.
  //
  // So the eligibility code above is UNCHANGED (it still gates `decide()`, and
  // an Executive assigned as fallback must still be able to decide), and this
  // second code marks the roles to prefer when ASSIGNING. An office grants it to
  // whichever of its own roles should take routine reviews; granting nobody is
  // legitimate and simply makes every eligible reviewer a fallback.
  {
    code: "access-recertification.review.routine",
    module: "admin",
    description:
      "Be assigned access-recertification items routinely, ahead of fallback reviewers — the assignment preference, not the right to decide (that is access-recertification.review)",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "encryption-key.read",
    module: "admin",
    description:
      "View encryption key metadata (key id, purpose, active/retired status) — never key material (Part 10.2 key-custodian access)",
    roles: [ADMIN, OFFICE_ADMIN],
  },
];

// ----------------------------------------------------------------------
// Cross-owner visibility (office-scoped custom RBAC, Phase 2 workstream C)
// ----------------------------------------------------------------------
//
// Each of these answers one question: "may this caller see a record they do not
// own?" Until Phase 2 each was a hard-coded list of role NAMES in
// `apps/api/src/common/rbac-visibility.util.ts`. A role an office defines
// appeared in none of them, so it saw only what it owned however its
// permissions had been granted — failing closed, but wrong, and silently.
//
// Every grant below is exactly the list that rule held before, so no existing
// user's visibility changes. `.all-owners.read` rather than
// `.view-all-owners`: the External Auditor holds cross-owner reach on customers
// and `permissions.spec.ts` proves that role read-only BY CONSTRUCTION from the
// `.read`/`.view` suffix — a name needing that check widened would have traded a
// real safety property for a nicer-reading code.
const crossOwnerVisibility: PermissionSeed[] = [
  {
    code: "lead.all-owners.read",
    module: "commercial-front-office",
    description:
      "See leads and prospects owned by another Sales/Relationship Officer — the org-wide pipeline view, not one's own",
    roles: [MANAGER, EXEC],
  },
  {
    code: "customer.all-owners.read",
    module: "customer",
    description:
      "See any Customer file regardless of which Sales/Relationship Officer owns it (Compliance needs it for KYC; the External Auditor reads across the org by design)",
    /*
     * OWNER DECISION 57, 2026-10-28 — CLAIMS, FINANCE and PLACEMENT added, and the
     * reason is a measurement rather than a preference.
     *
     * `/customers` is gated on `customer.read`, which these three hold, and the list
     * beneath that gate is then filtered to the customers the actor OWNS
     * (`customer.service.ts`, through `canReadAllCustomerOwners`). Ownership is
     * creator-assigned: `customer.create` is SALES alone and `customer.bulk-import`
     * is the two administrator roles, whose import writes `ownerUserId: actorUserId`
     * (`legacy-import.service.ts`). NONE OF THESE THREE CAN EVER OWN A CUSTOMER, so
     * the filter returned exactly zero rows, permanently, by construction — and the
     * screen said «لا يوجد عملاء بعد», *there are no customers yet*, which is a false
     * statement about the office rather than a true one about the reader.
     *
     * SO THE LIE IS CLOSED AT ITS CAUSE AND NOT BY REWORDING THE SYMPTOM. Measured
     * across all fourteen seeded roles: after this grant not one holds `customer.read`
     * while being unable both to see all owners and to own a row, so there is no role
     * left for whom an empty register is a false claim.
     * `customers-empty-state-is-honest.spec.ts` keeps that set empty.
     *
     * OFFICE_ADMINISTRATOR and SYSTEM_SECURITY_ADMINISTRATOR are deliberately NOT
     * here: they hold `customer.bulk-import`, so they own every row they import and
     * an empty list genuinely means they have imported none. SALES is deliberately
     * NOT here either — «دفترها دفترها», its own book is the point of the filter.
     *
     * WHAT THIS OPENS, measured rather than assumed, because the near neighbour is a
     * 46-route disclosure: `customer.all-owners.read` is read at SIX decision sites in
     * THREE services, all through `rbac-visibility.util.ts`. The detail page, the
     * field reveal, the UBO register and the 360° timeline are all gated on
     * `customer.360-view.read`, which none of these three holds, so they stay 403; the
     * KYC sites sit behind `kyc.capture`/`kyc.approve`/`screening.run`, likewise. It
     * DOES also widen `GET /customers/search`, the shared picker, which returns a
     * name, a type, a status and the two cleartext corporate identifiers.
     *
     * NOT `customer-file.all-owners.read`, which is a different code one row below:
     * that is the COMMERCIAL file (risk profile, needs assessment, programme,
     * opportunity, RFQ, quotation, comparison, client decision) across nine services,
     * and PLACEMENT already holds it. Confusing the two is how a one-screen fix
     * becomes a disclosure decision.
     *
     * OWNER DECISION, 2026-10-28 — THE DPO IS THE EIGHTH, and it is the same cause one
     * screen over. Register row 2.2: «في حقل صاحب البيانات لما أبحث عن عميل موجود
     * بيحكيلي إنه غير متوفر» — *in the data-subject field, when I search for a customer
     * that exists it tells me it is not available.*
     *
     * THE GATE WAS NOT THE PROBLEM, measured: `CUSTOMER_SEARCH_CODES` is
     * `['customer.read', 'dsr.log']` and the DPO holds `dsr.log`, so it has reached
     * `GET /customers/search` since that widening shipped FOR this screen. What emptied
     * the result is the owner filter beneath it, and that is what this grant lifts.
     *
     * WHAT IT OPENS IS ONE ROUTE, and the reason is an ABSENCE rather than a judgement:
     * the DPO holds 27 codes and NOT ONE `customer.*`, `kyc.*` or `screening.*` code, so
     * five of the six decision sites stay 403 (`customer.read` for the list;
     * `customer.360-view.read` for the detail, the reveal, the UBO register and the 360°
     * timeline; `kyc.capture`/`kyc.approve`/`screening.run` for the KYC file).
     *
     * THAT ABSENCE IS PINNED IN TWO PLACES, because it is what justifies the grant:
     * migration `20261213100000` refuses to apply if the DPO holds any of those five, and
     * `permissions.spec.ts` asserts the same by name. Give the DPO the 360° view and the
     * statement that justified THIS grant fails, rather than a screen quietly widening.
     */
    roles: [
      MANAGER,
      EXEC,
      COMPLIANCE,
      AUDITOR,
      CLAIMS,
      FINANCE,
      PLACEMENT,
      DPO,
    ],
  },
  {
    code: "customer-file.all-owners.read",
    module: "commercial-front-office",
    description:
      "See any customer's COMMERCIAL file — risk profile, needs assessment, insurance program, opportunity, RFQ, quotation, comparison, client decision — regardless of owner",
    roles: [PLACEMENT, MANAGER, EXEC],
  },
  {
    code: "policy.all-owners.read",
    module: "insurance-operations",
    description:
      "See any Policy regardless of who owns its Customer (the Policy Checking Officer's Process 20 quality control is a cross-book control function)",
    roles: [PLACEMENT, MANAGER, EXEC, POLICY_CHECK],
  },
  {
    code: "claim.all-owners.read",
    module: "claims",
    description:
      "See any Claim regardless of who owns its Customer — the Claims Officer works the whole claims book",
    roles: [CLAIMS, MANAGER, EXEC],
  },
  {
    code: "endorsement.all-owners.read",
    module: "insurance-operations",
    description:
      "See any Endorsement regardless of owner (Finance handles the premium adjustment an endorsement produces)",
    roles: [PLACEMENT, MANAGER, EXEC, FINANCE],
  },
  {
    code: "recommendation.all-owners.read",
    module: "commercial-front-office",
    description:
      "See any broker Recommendation regardless of owner — Compliance must reach any of them to clear a conflict-of-interest disclosure the conflicted officer cannot self-clear",
    roles: [PLACEMENT, MANAGER, EXEC, COMPLIANCE],
  },
];

// SLA policies are a GOVERNANCE artefact, not an engineering one — the whole
// point of making them configurable is that Compliance/Management can change a
// deadline without a code change. Hence Compliance + Manager + Exec, not ADMIN.
//
// `sla.policy.regulatory` is deliberately SEPARATE and narrower: changing a
// duration and asserting that the duration is legally required are different
// decisions with different consequences, and only Compliance/DPO should be
// able to make the second.
const slaGovernance: PermissionSeed[] = [
  {
    code: "sla.policy.read",
    module: "sla",
    description: "View configured SLA policies and their source/provenance",
    roles: [COMPLIANCE, MANAGER, EXEC, DPO, AUDITOR],
  },
  // Four-action Phase 4 (second umbrella, owner-ruled). FOUR successors, not three, because the umbrella
  // gated two ENTITIES: SLA policies and the business-day holiday calendar. Mapping "add a public holiday"
  // onto `sla.policy.create` would be a lie about what the code gates — the reason Phase 1 split
  // `insurer.relationship.manage` into five rather than pretend an insurance line was an insurer. A holiday
  // is clerical and factual; an SLA duration is a policy decision with regulatory weight.
  //
  // `sla.policy.read` already exists above and is the fourth action of the policy set — held by five roles
  // rather than these three, deliberately. The holiday READ stays on it: viewing the calendar is part of
  // understanding how a deadline is counted, and a code nothing needs is worse than a shared one.
  {
    code: "sla.policy.create",
    module: "sla",
    description:
      "Create an SLA policy — its duration, calendar and escalation stages",
    roles: [COMPLIANCE, MANAGER, EXEC],
  },
  {
    code: "sla.policy.update",
    module: "sla",
    description:
      "Correct an SLA policy's duration, calendar or escalation stages",
    roles: [COMPLIANCE, MANAGER, EXEC],
  },
  // Activate and deactivate are ONE code, the house pattern: `insurer.deactivate` is "stop and resume
  // dealing with an insurer", `role.deactivate` is "retire a role, reactivate a retired one". Turning a
  // switch off and back on is one capability.
  {
    code: "sla.policy.deactivate",
    module: "sla",
    description:
      "Switch an SLA policy off so it stops applying, and switch a dormant one back on",
    roles: [COMPLIANCE, MANAGER, EXEC],
  },
  {
    code: "sla.holiday.create",
    module: "sla",
    description:
      "Add a public holiday to the business-day calendar every SLA deadline is counted against",
    roles: [COMPLIANCE, MANAGER, EXEC],
  },
  {
    /*
     * 🔴 THE OFFICE'S OWN WEEKLY REST DAYS — OWNER DECISION 200 RULING 1, message 73 row 9.
     *
     * *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*. Until today every office on the platform counted
     * working days on a hard-coded Friday+Saturday, which is right for most offices in Jordan and
     * is not a thing anybody had decided.
     *
     * ## ⛔ WHY IT IS NOT `sla.holiday.create`
     *
     * That code says «Add a public holiday to the business-day calendar», and this is not a
     * holiday: a holiday is one dated occasion, and a week is the standing shape of the office.
     * Gating one with the other would be the lie about what a code gates that the comment above
     * `sla.policy.create` refuses by name. ⛔ And it is not `sla.policy.update` either: changing
     * the office's week moves EVERY deadline computed from now on, where updating one policy moves
     * one.
     *
     * ## ⚠️ AND THE READ IS DELIBERATELY NOT HERE
     *
     * `sla.policy.read` serves it, which is the same call this file already made for the holiday
     * calendar and for the same stated reason — reading which days a deadline skipped is part of
     * reading the deadline, and a code nothing needs is worse than a shared one. ⟶ So this is a
     * DECLARE-only code and the screen is readable by the five roles that already read deadlines.
     */
    code: "calendar.working-week.declare",
    module: "sla",
    scope: "OFFICE",
    description:
      "Declare which days of the week this office rests, from a chosen date onwards — which is what every deadline counted in working days then skips. Declaring never overwrites: each declaration is a new dated link in a chain carrying who declared it and when, and a deadline already computed keeps the week that produced it, so an old date can still be explained. It does NOT permit adding a public holiday or changing how long any deadline is, which are separate codes",
    // OWNER DECISION 131 — the day it ships, so every office administrator is told it exists.
    introducedAt: "2026-12-14",
    /*
     * EMPTY, which is decision 131's standing rule and this message's own instruction in the plan
     * for item 2 («permission, no roles»). ⛔ Not granted to COMPLIANCE, MANAGER or EXEC even
     * though all three hold `sla.holiday.create` and are the obvious audience: decision 181 ruling
     * 1's precedent is that a grant with no word behind it does not ship, and the standing
     * prohibition this message restates is that a code is never granted to a role in a real office
     * by an engineer.
     *
     * ⟶ So the screen renders for the five roles that can READ the week, and the control that
     * declares one appears for nobody until this office's administrator grants the code — which is
     * exactly the state decision 131 describes, not an unfinished build.
     */
    roles: [],
  },
  {
    code: "sla.policy.regulatory",
    module: "sla",
    description:
      "Change an SLA policy's source type and regulatory citation — i.e. whether the system claims the deadline is legally required",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "sla.timer.pause",
    module: "sla",
    description: "Pause and resume a running SLA clock, with a recorded reason",
    roles: [COMPLIANCE, MANAGER, DPO],
  },
];

/* ════ CLOSING STAGE 1 — the office's forms, and its standards and procedures. Demo offices only, in no
   new-office template (decision 131). ════ */
const closingStageOne: PermissionSeed[] = [
  {
    code: "office-form.manage",
    module: "insurance-operations",
    introducedAt: "2027-01-08",
    description:
      "Upload, review, switch on and switch off the office's own forms, say where each is used, and set the confidentiality grade of each of their fields. It does not permit reading what was filled in them.",
    roles: [MANAGER, COMPLIANCE],
  },
  {
    code: "office-application.read",
    module: "insurance-operations",
    introducedAt: "2027-01-08",
    description:
      "Open the list of insurance applications and read one: its form, its state, who filled what and with whom it was shared. The fields of the top grade stay covered.",
    roles: [SALES, PLACEMENT, MANAGER, COMPLIANCE],
  },
  {
    code: "office-application.fill",
    module: "insurance-operations",
    introducedAt: "2027-01-08",
    description:
      "Start an insurance application, fill it, finish it, print it, attach its papers and its signed copy, and cancel it with a reason.",
    roles: [SALES, PLACEMENT],
  },
  {
    code: "field-grade.read",
    module: "compliance-risk",
    introducedAt: "2027-01-08",
    description:
      "Open the table of every field of the system and of the office's forms with its confidentiality grade, and download it as Excel. It shows the fields and not what is written in them.",
    roles: [COMPLIANCE, DPO, MANAGER],
  },
  {
    code: "privacy-round.record",
    module: "pdpl",
    introducedAt: "2027-01-08",
    description:
      "Record the periodic rounds of the office's privacy standards — the monthly cabinet inspection and the yearly reviews — and check the samples the system picks.",
    roles: [DPO, COMPLIANCE],
  },
  {
    code: "access.temporary.grant",
    module: "admin",
    introducedAt: "2027-01-08",
    description:
      "Give an employee one permission until a day, ninety days at most, with a reason. It ends by itself on that day, and may be ended before it.",
    roles: [ADMIN],
  },
  {
    code: "access.request",
    module: "admin",
    introducedAt: "2027-01-08",
    description:
      "Ask for roles or a temporary permission for an employee of one's own department. Another person grants or refuses it.",
    roles: [MANAGER],
  },
  {
    code: "privacy-report.issue",
    module: "pdpl",
    introducedAt: "2027-01-08",
    description:
      "Issue the office's privacy status report, which is due twice a year, from the indicators of its procedures, and read the earlier ones.",
    roles: [DPO],
  },
  {
    code: "office-standard.manage",
    module: "pdpl",
    introducedAt: "2027-01-08",
    description:
      "Publish a standard or a procedure of the office in its own name, with its own date and the people who approved it, and see who acknowledged reading it.",
    roles: [COMPLIANCE, DPO],
  },
  {
    code: "office-standard.read",
    module: "pdpl",
    introducedAt: "2027-01-08",
    description:
      "Read and print the office's standards and procedures, and acknowledge having read one.",
    roles: [SALES, PLACEMENT, CLAIMS, FINANCE, COMPLIANCE, DPO, MANAGER],
  },
];

export const PERMISSIONS: PermissionSeed[] = [
  ...commercialFrontOffice,
  ...insuranceOperations,
  ...claims,
  ...finance,
  ...customerService,
  ...complianceRisk,
  ...management,
  ...supportingOperations,
  ...pdpl,
  ...admin,
  ...crossOwnerVisibility,
  ...slaGovernance,
  ...closingStageOne,
];
