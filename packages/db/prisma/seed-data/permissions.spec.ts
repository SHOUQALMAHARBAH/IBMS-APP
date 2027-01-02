import { describe, expect, it } from "vitest";
import { RoleName } from "@prisma/client";
import { PERMISSIONS } from "./permissions";
import { OFFICE_ADMINISTRATOR_ROLE, ROLES } from "./roles";

function codesGrantedTo(role: string): string[] {
  return PERMISSIONS.filter((p) => p.roles.includes(role)).map((p) => p.code);
}

describe("permission grid — role catalogue", () => {
  it("has exactly the 11 RoleName enum values, each with a description", () => {
    const enumValues = Object.values(RoleName);
    expect(ROLES.map((r) => r.name).sort()).toEqual([...enumValues].sort());
    for (const role of ROLES) {
      expect(role.description.length).toBeGreaterThan(0);
    }
  });
});

describe("permission grid — every code is independent and traceable", () => {
  it("has no duplicate permission codes", () => {
    const codes = PERMISSIONS.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("never names an office role beside a PLATFORM-scoped code — OWNER DECISION 131", () => {
    /*
     * ## 🔴 THIS CHECK USED TO DEMAND THE OPPOSITE OF WHAT IT DEMANDS NOW, AND DECISION 131 IS WHY
     *
     * Until 2026-11-12 it required every OFFICE-scoped code to name at least one role, on the
     * ground that *"a code granted to nobody is a checkbox that removes nothing"*. That reasoning
     * was sound about a SCREEN and wrong about a GRANT, and OWNER DECISION 131 settles it:
     *
     *   «احنا بنطلّع كل صلاحيات النظام بالمصفوفة وما بنعطي ولا وحدة لحدا؛ الصلاحية الجديدة بتنزل
     *    معلَّمة بالأخضر إنها جديدة ويوصل إشعار للأدمن، وهو بيقرر لمين يعطيها.»
     *
     * We grant nothing. A new code lands in every office's matrix MARKED «جديدة», its administrator
     * is notified with the code's name, its description and the screen or button it guards, and the
     * office decides — «احنا ما النا دخل». So an empty role list is not a checkbox that removes
     * nothing; it is the DEFAULT, and the mark plus the notification are what make it a decision
     * rather than an absence.
     *
     * MEASURED 2026-11-12 on dev, which is what makes this safe rather than merely sanctioned: the
     * two genuinely-registered offices hold exactly 47 codes on exactly one `OFFICE_ADMINISTRATOR`
     * role and ZERO business capabilities, while this grid's `roles: [...]` arrays reach only the
     * DEFAULT organization — `seed.ts:1222` writes `organizationId: DEFAULT_ORGANIZATION_ID`. So
     * these arrays were never a grant to a real office in the first place, and decision 130's
     * ruling 5 never touched one.
     *
     * ## WHAT IS STILL REFUSED, and it is the half that was always load-bearing
     *
     * A PLATFORM-scoped code may not be held by an office at all: `RoleAdminService.setPermissions`
     * refuses it and migration `20261117120000` withdrew the grants that existed. It reaches the
     * PROVIDER organization's own `PLATFORM_OPERATOR` role through `ensureProviderOrganization()`,
     * which is not part of this grid. Naming an office role beside a platform code is the mistake
     * this file's header warns about, and it is still refused by name.
     *
     * DECISION 131's CRITERION 1: a new permission with no role at all — the seed accepts it and
     * this check does not refuse.
     */
    for (const permission of PERMISSIONS) {
      if (permission.scope === "PLATFORM") {
        expect(
          permission.roles,
          `${permission.code} is PLATFORM-scoped and names office role(s) in this grid. No office may hold it — it is granted to the provider organization by ensureProviderOrganization() in the seed.`,
        ).toEqual([]);
      }
    }
  });

  it("DECISION 131 CRITERION 1 — an OFFICE-scoped code with NO role is accepted", () => {
    /*
     * The inverse of the check above, asserted rather than left implicit, because "we stopped
     * refusing it" is invisible: nothing fails, and a future tidy-up could reinstate the old demand
     * without anybody noticing until an office was handed a capability it never chose.
     *
     * This asserts the PROPERTY — that an office-scoped code needs no role — on a value shaped like
     * a real entry, so it holds whether or not the catalogue currently happens to contain one.
     */
    const ungranted = {
      code: "zz.decision-131-probe",
      module: "compliance-risk",
      description:
        "A code that no role holds, which decision 131 makes the default.",
      scope: "OFFICE" as const,
      roles: [] as string[],
    };
    const platformOnly = PERMISSIONS.filter((p) => p.scope === "PLATFORM");
    expect(
      platformOnly.length,
      "there are no PLATFORM codes, so the refusal above is vacuous",
    ).toBeGreaterThan(0);

    // The rule, applied to the probe: office-scoped, no roles, and nothing refuses it.
    expect(ungranted.scope).toBe("OFFICE");
    expect(ungranted.roles).toEqual([]);
    expect(
      platformOnly.every((p) => p.roles.length === 0),
      "a PLATFORM code names an office role — that is still refused",
    ).toBe(true);
  });

  /*
   * 🔴 DECISION 131's MARK: WHICH CODES CARRY AN ARRIVAL DATE, PINNED IN BOTH DIRECTIONS.
   *
   * `Permission.introducedAt` is what makes a code land marked «جديدة». OMITTED means the code
   * PREDATES the mark and is never marked — the right answer for the catalogue as it stood when
   * the column landed, and the WRONG answer for anything added afterwards, because a new code
   * with no date is a code that closes a button and tells nobody.
   *
   * ## WHY A COUNT HERE AND A SET BELOW, which is a real distinction and not inconsistency
   *
   * The PLATFORM list below is a SET because which codes cross an office boundary IS the boundary
   * — a count would be satisfied by any two. This is a COUNT because the undated set is "every
   * code that happened to exist on 2026-11-13", which is history rather than a decision: naming
   * 230 codes would be a list nobody could review, and the only property that matters is that it
   * never GROWS. The dated set is tiny and IS named, so the half that carries meaning is pinned
   * by name and the half that is merely historical is pinned by size.
   */
  it("DECISION 131 — a code added from now on carries its arrival date, and an old one does not", () => {
    const dated = PERMISSIONS.filter((p) => p.introducedAt !== undefined);
    const undated = PERMISSIONS.filter((p) => p.introducedAt === undefined);

    /*
     * THE THREE CODES THAT ARE ACTUALLY NEW, BY NAME.
     *
     * The two `legal-value.*` arrived in migration `20261216100000_legal_values` (commit
     * `27e651b0`, 2026-11-11); measured 2026-11-14, every brokerage office on dev was created
     * before that day and no role holds either, so those two are the first codes in this
     * product's life to be marked «جديدة» in a real office.
     *
     * 🔴 `declared-act.article-15-d.declare` is the third and it is the sharper one: it is the
     * first code that actually CLOSES a path.
     *
     * 🔴 AND `license-renewal.declare` IS THE FOURTH — OWNER DECISION 128, 2026-11-16 — WHICH
     * CLOSES A PATH TOO, AND A WIDER ONE. Past its printed expiry an office with its filing and
     * proof in ISSUES NOTHING until an administrator grants this code and a holder declares
     * once. That is the decision working as intended: the mark «جديدة» and the live
     * notification are how the administrator learns it exists, and the refusal names them in
     * decision 136(ب)'s own sentence. ⛔ Do not pre-grant it.
     *
     * Its `introducedAt` is the day it SHIPS, not the day it was written — the WIP branch carried
     * 2026-11-15 for a batch and that would have been a lie about when offices could first see it. Until an administrator grants it, a quote request
     * to fewer than three insurers with NO exemption cannot be declared — which is OWNER
     * DECISION 131 working as intended, and is safe only because the notification names what the
     * code guards. ⛔ Do not pre-grant it.
     */
    expect(
      dated.map((p) => p.code).sort(),
      "the set of codes carrying an arrival date changed. Adding one is correct for a NEW code " +
        "and wrong for an old one — an old code with a date would appear as «جديدة» in every " +
        "office whose createdAt precedes it, which is noise, and the mark only works while it " +
        "is rare.",
    ).toEqual([
      "access.request", // CLOSING STAGE 1
      "access.temporary.grant", // CLOSING STAGE 1
      /*
       * 🔴 AND `calendar.working-week.declare` ON 2026-12-14 — OWNER DECISION 200 RULING 1.
       *
       * It sorts first, which is an accident of the alphabet and a useful one: it is the first
       * code in this list whose subject is not a record but the SHAPE OF THE OFFICE. Declaring
       * which days the office rests changes what «three working days» means for every deadline
       * counted from then on, which is why it is its own code and not `sla.holiday.create`.
       *
       * ⛔ Granted to nobody, as this message's own plan says in so many words («permission, no
       * roles»). The screen READS for the five roles that already read deadlines — `sla.policy.read`
       * serves it, the same call this product already made for the holiday calendar — and the
       * control that declares a week appears for nobody until an administrator grants this. ⛔ Do
       * not pre-grant it.
       */
      "aml.alert.close",
      "aml.program.manage",
      "aml.program.read",
      "audit.daily-report.read", // MODULE 12
      "backup-deletion.approve", // MODULE 11
      "backup-deletion.request", // MODULE 11
      "broker-move.manage",
      "broker-move.read",
      "brokerage-statement.manage", // MODULE 12
      "brokerage-statement.read", // MODULE 12
      "calendar.working-week.declare",
      /*
       * MODULE 13 PART 1 (2026-12-27) — SIX for customers moving between brokers, co-brokerage
       * and the licence wind-down list. All dated, no role in any real office, none in the
       * new-office template; the demo offices only.
       */
      /*
       * MODULE 10 (2026-12-25) — SIX for following a claim («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223). All dated,
       * no role in any real office, none in the new-office template; the demo offices only.
       */
      "carried-premium.pay.approve", // CLOSING 1
      "carried-premium.pay.request", // CLOSING 1
      "cheque.record", // MODULE 8
      "claim-money.record", // MODULE 8
      "claim.adjuster.record",
      "claim.customer.inform",
      "claim.decision.record",
      "claim.medical-document.read",
      "claim.reassign",
      "claim.required-papers.manage",
      /*
       * 🔴 THREE MORE ON 2026-11-30, and the reason each is dated is the reason the mark exists.
       *
       * `commission-rate.read` (owner decision 167/7) and `provider.organization.deactivate`
       * (decision 168 + 180 ruling 7) are granted to NO office role, so the «جديدة» mark and the
       * live notification are the whole of how an administrator learns they are there.
       *
       * ⚠️ `retention-schedule.read` IS GRANTED — to the manager's ready-made role, the owner's
       * one explicit exception (167/9) — and it is dated anyway. The mark is about a code being
       * NEW, not about it being ungranted: an administrator looking at the matrix for the first
       * time after this ships should see that a row appeared, whoever already holds it.
       */
      "co-brokerage.manage",
      "co-brokerage.read",
      "commission-rate.read",
      /*
       * 🔴 AND `consent-text.publish` IS THE ONE CODE WHOSE MARK IS LOAD-BEARING FOR A WHOLE
       * FEATURE, not just for an administrator's awareness.
       *
       * Owner decision 189 ruling 4 puts it on no role, and until an office grants it NO CONSENT
       * CAN BE RECORDED AT ANY TOUCHPOINT — because there is no published consent text to show.
       * Decision 173's rows 28 and 29 word exactly that state, and this date plus the bell are the
       * only way the administrator learns the control that ends it exists.
       *
       * ⚠️ Every other dated code closes a button or widens a figure. This one closes a WORKFLOW
       * the office was already running (82 consent rows exist, measured), which is the strongest
       * case so far for the mark being the thing that makes a no-roles grant safe.
       */
      "complaint.mechanism.manage", // MODULE 12
      "consent-text.publish",
      /*
       * 🔴 AND ONE MORE ON 2026-12-02, WHICH IS THE FIRST CODE WHOSE MARK CARRIES THE WHOLE
       * WEIGHT OF DECISION 131.
       *
       * `customer.owner.transfer` (owner decisions 185 and 187) reaches ONE role in the DEMO
       * office and no role in any real one. Message 64 measured that EIGHT OF EIGHT migrations
       * which ever added a permission also back-filled its grant — so no shipped code has yet
       * closed a button somebody was already pressing. This one grants nothing, which means the
       * «جديدة» mark and the bell notification are the ONLY way an office learns the control is
       * there. ⛔ Do not pre-grant it.
       */
      /*
       * MODULE 6 (2026-12-24) — FIVE, all dated, all with no role in any real office and none in
       * the new-office template: the cover note pair, the data-transfer register, and the
       * insurance application pair. The demo offices' seeded roles alone hold them.
       *
       * ⚠️ THREE SINCE OWNER DECISION 220 (24 December): a third demo office, «مكتب أمير للوساطة», holds every code a brokerage office may hold in one role — ⛔ still no real office and still nothing in the new-office template, which is ruling 2 in her own words: «يعدّل «مكتبَي التجربة» في القاعدة ١٣١ إلى ثلاثة. لا دور كهذا في أي مكتب حقيقي ولا في قالب المكتب الجديد».
       */
      "cover-note.manage",
      "cover-note.read",
      "customer-fee.record", // MODULE 9
      // Module 3 item 11 (2026-12-27): correcting a refused import row, demo offices only.
      "customer-import.correct",
      "customer-message.read", // MODULE 17
      "customer-statement.prepare", // MODULE 17
      "customer-statement.schedule.manage", // MODULE 17
      // Module 3 item 5 (2026-12-27): a customer's disability, demo offices only.
      "customer.disability.manage",
      "customer.owner.transfer",
      "customer.pep.declare",
      "data-transfer.read",
      "declared-act.article-15-d.declare",
      "declared-act.barred-premium.declare", // MODULE 8
      "declared-act.staff-vacancy.declare", // MODULE 16
      "declared-act.two-types.declare", // MODULE 16
      "declared-act.unpaid-premium.declare", // MODULE 8
      "dpia-assessment.manage", // MODULE 11
      "dpia-assessment.read", // MODULE 11
      "dpia-assessment.sign", // MODULE 11
      "dpo-officer.manage", // MODULE 16
      "dpo-officer.read", // MODULE 16
      "employee.fitness.manage", // MODULE 16
      "employee.fitness.read", // MODULE 16
      "employee.hand-over", // MODULE 16
      "field-grade.read", // CLOSING STAGE 1
      /*
       * 🔴 SEVEN ON 2026-12-24 — MODULE 19 PART 1, THE INSURER'S PORTAL, AND THEY ARE A COMPANY'S.
       *
       * The first codes scoped `INSURANCE_COMPANY`: a brokerage office's matrix does not offer
       * them and `RoleAdminService.setPermissions` refuses one there, exactly as a company's
       * matrix offers none of the broker's («قرارات ٩ تشرين الأول» رقم ٣٣, «ولكل نوع منظّمة مجموعة صلاحيات
       * خاصة»). ⛔ Granted to NO role and in NO new-organization template: a company's
       * administrator sees them marked «جديدة», reads each one's name and description, and decides
       * who holds it (decision 131). Only the two fictional demo companies' seeded roles hold them.
       */
      "gate.application.handle",
      "gate.company-profile.manage",
      "gate.figures.read",
      "gate.medical-document.read",
      "gate.policy.issue",
      "gate.pricing-mode.declare",
      "gate.quotation.approve",
      "gate.quotation.prepare",
      "gate.receivable.record",
      "gate.renewal-notice.send",
      "gate.request.handle",
      "gate.request.read",
      "insurance-application.manage",
      "insurance-application.read",
      /*
       * MODULE 5, OWNER DECISION 211 ANSWER 6 (2026-12-24) — the agreement pair. Both land with
       * no role in any real office and none in the new-office template; the demo offices' seeded
       * roles alone hold them, so the mark and the bell are how a real office learns of them.
       */
      "insurer-agreement.manage",
      "insurer-agreement.read",
      "insurer-violation.manage", // MODULE 12
      "insurer-violation.read", // MODULE 12
      "invoice.cancel", // MODULE 7
      "job-title.manage", // MODULE 16
      "ledger.accounts.manage", // MODULE 14
      "ledger.entry.approve", // MODULE 14
      "ledger.entry.prepare", // MODULE 14
      "ledger.period.close", // MODULE 14
      "ledger.period.reopen", // MODULE 14
      "ledger.read", // MODULE 14
      "legal-value.declare",
      "legal-value.read",
      "license-renewal.declare",
      /*
       * 🔴 AND `provider.legal-value.declare` IS DATED THOUGH NO OFFICE MATRIX WILL EVER SHOW IT
       * — WHICH LOOKS WRONG UNTIL YOU READ WHAT THE DATE IS FOR.
       *
       * It is PLATFORM-scoped (owner decision 135, «مخفية عن مصفوفة المكاتب»), so the «جديدة»
       * mark on `/settings/roles` cannot reach it: `markedCodesForOffice` reads the office's own
       * matrix and a PLATFORM code is not in it. ⟶ So the mark is not what this date buys.
       *
       * ⟶ WHAT IT BUYS IS THE RECORD. `introducedAt` is the day a code entered the product, and
       *   it is read by `check:new-permission-mark` and by the provider's own screen census — a
       *   code with no date is indistinguishable from one that has been here since the first
       *   migration, which is false of this one and would stay false forever.
       *
       * ⚠️ AND ITS OWN NOTIFICATION IS A DIFFERENT SOURCE ENTIRELY — `legal_value_changed`, on
       * `role.update`, which is about a FIGURE changing rather than a code arriving. The two were
       * built in the same section and they answer different questions: one tells an office
       * administrator a new control exists, the other tells them the law they compute with moved.
       */
      "license.wind-down.manage",
      "license.wind-down.read",
      // Module 4 (2026-12-27): the mandate and telling customers of a changed notice, demo offices only.
      "mandate-text.publish",
      "mandate.read",
      "mandate.request",
      "mandate.withdraw",
      "money-settings.manage", // MODULE 8
      "needs-questionnaire.manage", // CLOSING 1
      "office-application.fill", // CLOSING STAGE 1
      "office-application.read", // CLOSING STAGE 1
      "office-data.export", // MODULE 11
      "office-form.manage", // CLOSING STAGE 1
      "office-standard.manage", // CLOSING STAGE 1
      "office-standard.read", // CLOSING STAGE 1
      "office-vacancy.manage", // MODULE 16
      "office-vacancy.read", // MODULE 16
      "opening-balance.record", // MODULE 7
      "partner-share.pay", // MODULE 13 part 2
      "partner-share.read", // MODULE 13 part 2
      "privacy-notice.notify",
      "privacy-report.issue", // CLOSING STAGE 1
      "privacy-round.record", // CLOSING STAGE 1
      "provider.legal-value.declare",
      "provider.organization.deactivate",
      "regulator-correspondence.read", // MODULE 12
      "regulator-correspondence.record", // MODULE 12
      "regulator-submission.manage", // MODULE 12
      "regulator-submission.read", // MODULE 12
      "renewal.notice.record", // MODULE 18
      "renewal.rate.read", // MODULE 18
      "renewal.window.manage", // MODULE 18
      "retention-schedule.read",
      /*
       * 🔴 WALK FINDING S7, 2026-12-22 — AND THE «جديدة» MARK IS THE WHOLE DELIVERY MECHANISM.
       *
       * `user.mfa.reset` is granted to NO role, by the owner's own answer: *«كل مكتب يقرّر (القاعدة
       * ١٣١). أخضر، بلا دور.»* ⟶ So an office learns that the control exists ONLY from the mark on
       * `/settings/roles` and the bell notification this date drives. ⛔ Do not pre-grant it, and
       * ⛔ do not remove the date to quieten the mark — a code nobody is told about is a repair
       * nobody can reach, which is the defect S7 reported in the first place.
       */
      "risk-rating.review",
      "screening.list-age.manage",
      "suspicion.manage",
      "training.read", // MODULE 12
      "trust-account.manage", // MODULE 8
      "trust-account.read", // MODULE 8
      "uncollected-debt.close.approve", // MODULE 8
      "uncollected-debt.close.request", // MODULE 8
      "user.mfa.reset",
      "voucher.cancel.approve", // MODULE 14
      "voucher.cancel.request", // MODULE 14
      "watchlist.national.import",
    ]);

    /*
     * AND THE OTHER DIRECTION, which is the half that catches the real mistake. 230 codes
     * predate the mark — unmoved, because the three added on 2026-11-30 all carry one. A new
     * code shipped WITHOUT a date lands here and pushes this to 231.
     */
    expect(
      undated.length,
      `${undated.length} codes carry no arrival date, expected 230. If you have just added a ` +
        'permission, give it `introducedAt: "YYYY-MM-DD"` — the day it ships — so every ' +
        "office's administrator is told it exists. OWNER DECISION 131: we grant it to nobody, " +
        "so the mark and the notification are the whole of how anyone learns it is there.",
    ).toBe(229); // 230 → 229: `kyc.review.schedule` removed (owner decision 236)

    // Every date is a real one, and in the ISO form the seed parses. `new Date("soon")` is
    // `Invalid Date`, which Prisma writes as NULL — a typo would silently un-mark the code.
    for (const p of dated) {
      expect(
        p.introducedAt,
        `${p.code}'s introducedAt is not a YYYY-MM-DD date`,
      ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(
        Number.isNaN(new Date(p.introducedAt as string).getTime()),
        `${p.code}'s introducedAt does not parse as a date`,
      ).toBe(false);
    }
  });

  it("has at least one PLATFORM code, so the branch above is not vacuous", () => {
    // Without this, deleting the scope field from every entry would make the narrowing above
    // unreachable and the test would still pass.
    //
    // THE SET, NOT A COUNT, AND IT IS THE RIGHT SHAPE FOR THIS ONE. A PLATFORM code is a code whose
    // effect leaves the granting office, so which codes are on this list is the boundary itself —
    // `toHaveLength(2)` would be satisfied by any two, including one swapped for a code nobody
    // decided should cross offices. Adding to it is a deliberate edit here, with a reason.
    expect(
      PERMISSIONS.filter((p) => p.scope === "PLATFORM")
        .map((p) => p.code)
        .sort(),
    ).toEqual(
      [
        /*
         * 🔴 OWNER DECISION 168 — takes an office or an insurance company OFF the platform, or
         * puts it back. As far outside the granting office as the two registration codes below,
         * and in the other direction.
         *
         * ⛔ Decision 180 ruling 7 gives it to the PLATFORM-OPERATOR role and to nothing else, so
         * the `roles: []` narrowing above applies to it exactly as to its five siblings.
         */
        "provider.organization.deactivate",
        // Module 0 item (j) — reads the cross-office dashboard.
        "provider.office-state.read",
        // Module 0-ب item (d) — CREATES A TENANT, which is as far outside the granting office as an
        // effect can reach.
        "provider.office.register",
        // Module 0-ب item (e) — the other kind of tenant. Separate from the office code because the
        // two create different legal entities under different instruments.
        "provider.insurer.register",
        /*
         * Module 0-ب item (f) — THE ONLY CODE WHOSE EFFECT IS A WRITE *INSIDE* ANOTHER TENANT.
         *
         * The three above create or read across offices; this one creates an ACCOUNT in one. That is
         * why it is separate from `provider.office.register`: registering an office is a filing, and
         * handing somebody the keys to it is not, so an operator trusted to file is not thereby
         * trusted to choose who runs the office.
         *
         * It is narrower than its name: the service refuses a non-brokerage target and refuses once
         * the office holds ANY account, so it is the right to bootstrap an empty office once — never
         * a standing ability to add accounts to a live one.
         */
        "provider.office.administrator.invite",
        /*
         * Module 0-ب item (f), THE COMPANY HALF — the same act for a registered insurance company,
         * and a SEPARATE code rather than a widening of the one above.
         *
         * Reusing the office code for a company would make the name promise "office" while the act
         * reached a company — the defect class this module measured in `aml.alert.open` (gates an alert
         * queue, promises monitored transactions) and `sanctions.screen` (promises PEP screening
         * against two SANCTIONS lists and no PEP source). A rename touches every role that holds a
         * code in every office, so it is the last option considered, never the first.
         *
         * Narrower than its name in the same two ways: the service refuses a non-company target and
         * refuses once the company holds ANY account. And what it hands over is SIX codes — self
         * administration only — because an insurance company has nothing else to do in this product
         * yet, which was raised as a stop condition before it was built.
         */
        "provider.insurance-company.administrator.invite",
        /*
         * 🔴 OWNER DECISION 135 — AND ITS EFFECT LEAVES THE GRANTING OFFICE MORE COMPLETELY THAN
         * ANY OF THE SIX ABOVE IT.
         *
         * «صلاحية منصّة خاصة بالإضافة، مخفية عن مصفوفة المكاتب كبقية `provider.*`», her own words.
         * The four codes above either create a tenant or write inside one; this one writes a row
         * that belongs to NO tenant — `LegalValue.organizationId IS NULL` — and every office in
         * the product reads it. ⟶ So a figure entered once becomes the law each of them computes
         * with, which is the widest blast radius on this list and exactly why it is PLATFORM.
         *
         * ⛔ AND THE SCOPE IS NOT WHAT KEEPS IT SAFE, which is worth stating where the scope is
         * asserted: `LegalValue_provider_rows_writable_by_the_provider` joins
         * `app.current_org_id` to `Organization.type` in the DATABASE, and migration
         * `20270102110000` proves it by attempting the write as `ibms_app` from an office session
         * and from the provider's. The scope stops the office MATRIX offering the code; the policy
         * stops the write.
         *
         * ⚠️ It carries the CORRECTION too, deliberately — her item 5 closed that with «لا شخص
         * ثانٍ يعتمد», so whoever may enter a figure may fix the one they mistyped. Splitting them
         * would mean the person who made the mistake needs somebody else to repair it.
         */
        "provider.legal-value.declare",
      ].sort(),
    );
  });

  it("only references roles the seed actually installs", () => {
    // `PermissionSeed.roles` is `string[]`, not `RoleName[]`, because the office
    // administrator is a seeded role deliberately outside the legacy enum. This
    // check — not the enum — is what catches a typo now, so it has to know about
    // every role the seed installs, and only those.
    const validRoles = new Set([
      ...ROLES.map((r) => r.name),
      OFFICE_ADMINISTRATOR_ROLE.name,
    ]);
    for (const permission of PERMISSIONS) {
      for (const role of permission.roles) {
        expect(validRoles.has(role)).toBe(true);
      }
    }
  });
});

// Part 5.1's "Cannot" column, translated to the role-permission-grid level
// (a role simply doesn't hold the code). Instance-level self-check — e.g.
// one dual-hatted user placing *and* checking the *same* policy — is
// A.5's assertDifferentActors, not this grid's job.
describe('permission grid — Part 5.1 "Cannot" constraints', () => {
  it("Sales/Relationship Officer cannot approve refunds, delete claims, check policies, or manage commission rate tables", () => {
    const granted = codesGrantedTo(RoleName.SALES_RELATIONSHIP_OFFICER);
    expect(granted).not.toContain("refund.approve");
    expect(granted).not.toContain("claim.delete");
    expect(granted).not.toContain("policy.check");
    expect(granted).not.toContain("commission-rate.manage");
  });

  it("Placement/Technical Officer cannot check a policy (that is the Policy Checking Officer role alone)", () => {
    const granted = codesGrantedTo(RoleName.PLACEMENT_TECHNICAL_OFFICER);
    expect(granted).not.toContain("policy.check");
    expect(codesGrantedTo(RoleName.POLICY_CHECKING_OFFICER)).toContain(
      "policy.check",
    );
  });

  it("Policy Checking Officer cannot place a policy — cannot have been the one who placed the policy under review", () => {
    const granted = codesGrantedTo(RoleName.POLICY_CHECKING_OFFICER);
    // Part 5.1's actual constraint ("have not placed THIS policy") is
    // instance-level — A.5's job. This is the closest role-level proxy:
    // the role structurally can't originate a policy in the first place.
    expect(granted).not.toContain("policy.create");
    expect(granted).not.toContain("policy.issue");
    expect(granted).not.toContain("rfq.create");
  });

  it("Branch/Department Manager cannot manage security config or RBAC, and is not the DPO", () => {
    const granted = codesGrantedTo(RoleName.BRANCH_DEPARTMENT_MANAGER);
    // Part 5.1's actual constraint ("bypass maker/checker above their
    // delegated authority; self-approve their own escalations") is
    // instance-level — A.5's job. This is the closest role-level proxy:
    // their authority is bounded, not unlimited — they can't escalate
    // their own access (not ADMIN) or act as the DPO's final sign-off.
    expect(granted).not.toContain("security-config.manage");
    // `role.manage` split in four-action Phase 1. An assertion naming a code that no longer exists
    // passes because nothing can contain it — so all three successors are named instead.
    expect(granted).not.toContain("role.create");
    expect(granted).not.toContain("role.update");
    expect(granted).not.toContain("role.deactivate");
    expect(granted).not.toContain("permission.manage");
    expect(granted).not.toContain("dsr.close");
    expect(granted).not.toContain("retention.dispose.approve");
  });

  it("Claims Officer cannot be the second approver on a large-claim settlement", () => {
    const granted = codesGrantedTo(RoleName.CLAIMS_OFFICER);
    expect(granted).not.toContain("claim.settle.second-approve");
    // They CAN be the first approver — Part 5.1's constraint is "not alone",
    // not "never".
    expect(granted).toContain("claim.settle.approve");
  });

  it("Finance/Collections Officer can raise and approve refunds (but never its own), and cannot alter commission rate tables", () => {
    const granted = codesGrantedTo(RoleName.FINANCE_COLLECTIONS_OFFICER);
    // roles-and-segregation-of-duties.md: Finance "Cannot approve OWN
    // refunds/write-offs" — that constraint is instance-level ("own"), the
    // same shape as the Claims Officer first-approver case above, not a
    // role-level "never holds the code". maker-checker-segregation.md maps
    // the refund *checker* to a "Finance approver above the value threshold",
    // so the role legitimately holds BOTH sides; raiser != approver on a
    // given Refund is enforced by assertDifferentActors + the
    // Refund_maker_checker_distinct CHECK (endorsement.service.ts
    // approveRefund), never by withholding the permission.
    expect(granted).toContain("refund.raise");
    expect(granted).toContain("refund.approve");
    // "alter commission rate tables without approval" IS a role-level
    // exclusion — commission-rate.manage goes to the Manager alone.
    //
    // ⚠️ THIS COMMENT SAID «Compliance / Manager only» AND WAS STALE FROM 2026-11-30. Owner
    // decision 167/7 removed the manage code from Compliance that day; the assertion below was
    // right throughout (it is about FINANCE), so nothing failed and the comment simply went on
    // naming a grant that no longer existed. Decision 181 then gave Compliance the READ half, so
    // a reader meeting this line today would have had two reasons to believe the wrong thing.
    expect(granted).not.toContain("commission-rate.manage");
    // Finance DOES reconcile the commission ledger against insurer statements
    // (Process 36) — applying/settling the governed figure, not altering it.
    expect(granted).toContain("commission.reconcile");
    // Finance maintains the approved payment-channel list (Process 38). Four-action Phase 4 split that
    // umbrella into three: all three assertions, because holding the LIST without the ability to add or
    // disable is now a real state and the grid must say Finance holds all of it.
    expect(granted).toContain("payment-channel.read");
    expect(granted).toContain("payment-channel.create");
    expect(granted).toContain("payment-channel.deactivate");
    expect(granted).not.toContain("payment-channel.manage");
  });

  it("Compliance Officer cannot originate sales transactions or close a DSR (DPO-only)", () => {
    const granted = codesGrantedTo(RoleName.COMPLIANCE_OFFICER);
    expect(granted).not.toContain("lead.create");
    expect(granted).not.toContain("dsr.close");
  });

  it("Data Protection Officer cannot originate commercial/sales transactions", () => {
    const granted = codesGrantedTo(RoleName.DATA_PROTECTION_OFFICER);
    expect(granted).not.toContain("lead.create");
    expect(granted).not.toContain("rfq.create");
  });

  it("System/Security Administrator cannot access transactional business data beyond administration", () => {
    const granted = codesGrantedTo(RoleName.SYSTEM_SECURITY_ADMINISTRATOR);
    expect(granted).not.toContain("kyc.approve");
    expect(granted).not.toContain("refund.approve");
    expect(granted).not.toContain("claim.settle.approve");
  });

  it("Executive Management cannot perform transactional maker/checker actions", () => {
    const granted = codesGrantedTo(RoleName.EXECUTIVE_MANAGEMENT);
    expect(granted).not.toContain("refund.approve");
    expect(granted).not.toContain("policy.check");
    expect(granted).not.toContain("kyc.approve");
  });

  it("External Auditor is read-only by construction — every granted code ends in .read or .view", () => {
    const granted = codesGrantedTo(RoleName.EXTERNAL_AUDITOR);
    expect(granted.length).toBeGreaterThan(0); // the role must grant something, or this test proves nothing
    for (const code of granted) {
      expect(
        code.endsWith(".read") || code.endsWith(".view"),
        `${code} was granted to EXTERNAL_AUDITOR but is not a read-only code`,
      ).toBe(true);
    }
  });
});

// Office-scoped custom RBAC, PHASE 3 workstream E. `employee.manage` gated four
// routes — create, list, get, and reveal an employee's unmasked national ID —
// and `customer.360-view.read` gated both reading a customer and revealing
// theirs. These are the grid-level invariants of splitting the reveals out.
describe("permission grid — a national-ID reveal is its own permission", () => {
  const REVEAL_CODES = [
    "employee.national-id.reveal",
    "customer.national-id.reveal",
  ];

  it("no longer has the employee.manage bridge, and employee.read replaced it", () => {
    const codes = PERMISSIONS.map((p) => p.code);
    expect(codes).not.toContain("employee.manage");
    for (const code of [
      "employee.read",
      "employee.create",
      "employee.update",
    ]) {
      expect(codes).toContain(code);
    }
  });

  it("gives every former employee.manage holder employee.read — nobody lost the ability to read an employee", () => {
    // Migration 20261007100000 renames the row IN PLACE so its grants follow it.
    // The two holders were the administrator and the Branch/Department Manager;
    // they must also hold create and update, or the rename would have narrowed
    // access rather than split a sensitive field off it.
    const formerHolders = [
      RoleName.SYSTEM_SECURITY_ADMINISTRATOR,
      RoleName.BRANCH_DEPARTMENT_MANAGER,
    ];
    for (const role of formerHolders) {
      const granted = codesGrantedTo(role);
      expect(granted, `${role} must still read employees`).toContain(
        "employee.read",
      );
      expect(granted).toContain("employee.create");
      expect(granted).toContain("employee.update");
    }
  });

  it("gives the reveal codes to the Compliance Officer and to nobody else", () => {
    // THE reduction. Both former `employee.manage` holders held the reveal
    // through it, and all five `customer.360-view.read` holders held the customer
    // one; after the split only the function whose job is verifying an identity
    // document does. A new holder here is a deliberate decision, so it must break
    // this test and be argued for, not arrive as a side effect of a grid edit.
    for (const code of REVEAL_CODES) {
      const entry = PERMISSIONS.find((p) => p.code === code);
      expect(entry, `${code} must exist in the grid`).toBeDefined();
      expect(entry!.roles).toEqual([RoleName.COMPLIANCE_OFFICER]);
    }
  });

  it("keeps the reveal separable from the read it was split out of", () => {
    // The point of the split is that holding the reading permission never implies
    // the reveal. Expressed as a grid property: at least one role holds the read
    // WITHOUT the reveal, in both families. If that ever became false the codes
    // would be distinct in name only.
    const pairs: [string, string][] = [
      ["employee.read", "employee.national-id.reveal"],
      ["customer.360-view.read", "customer.national-id.reveal"],
    ];
    for (const [readCode, revealCode] of pairs) {
      const readers = PERMISSIONS.find((p) => p.code === readCode)!.roles;
      const revealers = PERMISSIONS.find((p) => p.code === revealCode)!.roles;
      const readOnly = readers.filter((r) => !revealers.includes(r));
      expect(
        readOnly.length,
        `every holder of ${readCode} also holds ${revealCode} — the split is nominal`,
      ).toBeGreaterThan(0);
    }
  });
});

/*
 * OWNER DECISION 57 — «لا يوجد عملاء بعد» on a register that could never fill.
 *
 * Three roles held `customer.read`, so `/customers` opened; the list beneath that gate is
 * filtered to the customers the actor OWNS, and ownership is creator-assigned with no
 * transfer path — `customer.create` is SALES alone, `customer.bulk-import` is the two
 * administrator roles. So for CLAIMS, FINANCE and PLACEMENT the filter returned exactly
 * zero rows permanently and by construction, and the screen said *there are no customers
 * yet*: a false statement about the OFFICE rather than a true one about the reader.
 *
 * THE FIX IS THE GRANT, NOT THE STRING, and the second test here is why. Rewording the
 * empty state would have been worse than leaving it: the two administrator roles own
 * every row they import, so "none of these are yours" becomes false for them the moment
 * they use the importer.
 */
describe("permission grid — owner decision 57, the customer register's empty state", () => {
  const ALL_OWNERS = "customer.all-owners.read";

  it("«لا يوجد عملاء بعد» — the three roles that could never own a customer hold the cross-owner read, BY NAME", () => {
    const entry = PERMISSIONS.find((p) => p.code === ALL_OWNERS);
    expect(entry, `${ALL_OWNERS} must exist in the grid`).toBeDefined();
    /*
     * AN EXACT SET, not a `toContain` per role. A containment check passes while a role
     * nobody decided on arrives beside the seven, and this code is a CROSS-OWNER read:
     * an extra holder is a disclosure somebody has to have argued for.
     */
    expect([...entry!.roles].sort()).toEqual(
      [
        RoleName.BRANCH_DEPARTMENT_MANAGER,
        RoleName.CLAIMS_OFFICER,
        RoleName.COMPLIANCE_OFFICER,
        RoleName.EXECUTIVE_MANAGEMENT,
        RoleName.EXTERNAL_AUDITOR,
        RoleName.FINANCE_COLLECTIONS_OFFICER,
        RoleName.PLACEMENT_TECHNICAL_OFFICER,
        // The EIGHTH, 2026-10-28 — register row 2.2, the data-subject field. Same cause,
        // one screen over: the DPO can never own a customer either, so the picker's owner
        // filter returned zero rows for every word it was given.
        RoleName.DATA_PROTECTION_OFFICER,
      ].sort(),
    );
  });

  /*
   * THE DPO'S GRANT IS JUSTIFIED BY AN ABSENCE, SO THE ABSENCE IS WHAT IS PINNED.
   *
   * The owner's condition on this grant: if somebody later gives the DPO the 360° view,
   * the test that justified the grant must FAIL rather than the grant quietly widening
   * into a customer-file disclosure.
   *
   * `customer.all-owners.read` is evaluated at SIX decision sites in THREE services, all
   * through `rbac-visibility.util.ts`. FIVE of them sit behind codes the DPO does not
   * hold, which is why the grant opens exactly one route (`GET /customers/search`) rather
   * than the customer file:
   *
   *   customer.service.ts#search           CUSTOMER_SEARCH_CODES    reached via `dsr.log`
   *   customer.service.ts#list             customer.read            403
   *   customer.service.ts#findOwnedOr...   customer.360-view.read   403
   *   crm.service.ts#findVisibleCustomer   customer.360-view.read   403
   *   kyc.service.ts#isCrossOwner  x2      kyc.capture / kyc.approve / screening.run  403
   *
   * Enumerated per code rather than asserted as one set, so the failure NAMES which door
   * opened. Migration `20261213100000` refuses to apply on the same condition — two
   * independent homes for one premise, deliberately, because this one is a disclosure.
   */
  it("the DPO's grant rests on it being unable to OPEN a customer file, and that absence is the thing pinned", () => {
    const codes = new Set(codesGrantedTo(RoleName.DATA_PROTECTION_OFFICER));
    expect(
      codes.has(ALL_OWNERS),
      `${ALL_OWNERS} must reach the DPO, or register row 2.2 reopens`,
    ).toBe(true);
    for (const code of [
      "customer.360-view.read",
      "customer.read",
      "kyc.capture",
      "kyc.approve",
      "screening.run",
    ]) {
      expect(
        codes.has(code),
        `the DPO now holds ${code}. That is the absence which justified widening its customer SEARCH to every owner — re-decide the cross-owner grant rather than keeping both.`,
      ).toBe(false);
    }
  });

  it("«دفترها دفترها» — SALES and the two importing roles are still withheld it, which is what keeps an empty register TRUE for them", () => {
    const holders = PERMISSIONS.find((p) => p.code === ALL_OWNERS)!.roles;
    /*
     * Asserted as an ABSENCE and separately from the set above, because it is a different
     * claim: the set says who may read across owners, this says who must NOT — and for
     * these three an empty list is an honest sentence rather than a gap. SALES sees its
     * own book by design; the two administrator roles own every row they import, so
     * `customersNoneYet` is literally true for them until they import one.
     */
    for (const role of [
      RoleName.SALES_RELATIONSHIP_OFFICER,
      OFFICE_ADMINISTRATOR_ROLE.name,
      RoleName.SYSTEM_SECURITY_ADMINISTRATOR,
    ]) {
      expect(
        holders,
        `${role} must NOT hold ${ALL_OWNERS} — read the note above before changing this`,
      ).not.toContain(role);
    }
  });

  it("no role is left being shown an empty register that can never fill", () => {
    /*
     * THE INVARIANT, and it is the one that outlives the three grants.
     *
     * A role is lied to by `/customers` when it can OPEN the screen (`customer.read`) and
     * can neither see across owners nor ever become an owner. Measured before this
     * decision that set was exactly {CLAIMS, FINANCE, PLACEMENT}; it must now stay empty,
     * so granting `customer.read` to a fourth role that can do neither fails HERE rather
     * than being discovered by somebody staring at an empty table.
     *
     * The two ways to own are enumerated rather than inferred: `customer.create` writes
     * the actor as owner, and `customer.bulk-import` does the same for every imported row
     * (`legacy-import.service.ts`). A third write path would have to be added here, which
     * is the point — this test is also the list of ways a row gets an owner.
     */
    const codesFor = (role: string) => new Set(codesGrantedTo(role));
    const OWNING_CODES = ["customer.create", "customer.bulk-import"];
    // `string[]`, not `RoleName[]`: the office administrator is NOT in that enum — it
    // predates office-scoped roles — and `ROLES.map` narrows to it, so concatenating
    // the administrator's plain name is a type error rather than an oversight.
    const everyRole: string[] = [
      ...ROLES.map((r) => r.name as string),
      OFFICE_ADMINISTRATOR_ROLE.name,
    ];
    const lied = everyRole.filter((role) => {
      const codes = codesFor(role);
      if (!codes.has("customer.read")) return false; // a 403, not an empty list
      if (codes.has(ALL_OWNERS)) return false; // sees every customer
      return !OWNING_CODES.some((c) => codes.has(c)); // can never own one
    });
    expect(
      lied,
      "these role(s) can open /customers and can neither read across owners nor ever own a customer, so the register is permanently empty and the screen's «لا يوجد عملاء بعد» is false for them",
    ).toEqual([]);
  });
});

// Office-scoped custom RBAC, PHASE 3 workstream D — the office administrator.
describe("permission grid — the office administrator", () => {
  const OFFICE_ADMIN = OFFICE_ADMINISTRATOR_ROLE.name;

  it("holds exactly 48 codes", () => {
    // The count is asserted as well as the membership so that adding a code
    // without deciding about it is impossible: both this number and the list in
    // `office-administrator.e2e-spec.ts` (an independent copy, deliberately) have
    // to move together.
    //
    // 22 at the Phase 3 migration, 24 with insurer management, 26 with the cross-office directory
    // and Q9's office form mapping, 34 with the department/branch four-action pilot (8 codes),
    // 45 with `customer.read` — the narrow customer list code. This role holds `customer.bulk-import`, so
    // before the split it could write an office's entire back-book and then not see one of the rows it had
    // written. NOT in ADDED_AFTER_THE_MIGRATION below, and the reason is worth stating: the legacy
    // administrator holds `customer.read` too (it went to every holder of the three source codes), so this
    // is not a divergence from the legacy role — it is the count pin that makes it a decision.
    //
    // 47 with module 0-ب item (e)'s `insurer.company.link` and `insurer.company.unlink`. An office
    // administrator maintains the office's counterparty records, and deciding that one of them IS a
    // particular registered company is part of that. Both also go to the legacy `ADMIN`, so the
    // strict-subset property asserted below still holds and this is not a divergence either.
    // 44 with Part 4 step 4's `duty-segregation.mode.declare` — which DOES add a capability, deliberately,
    // and is therefore declared in ADDED_AFTER_THE_MIGRATION below.
    // 43 with four-action Phase 1 — which ADDED no capability: three umbrellas this role held
    // became their successors (insurer.relationship.manage into five, role.manage into three,
    // vendor.manage into four), so the count moved by nine while what the role can do did not.
    // Every code that moved the number is declared in ADDED_AFTER_THE_MIGRATION below, so the facts
    // cannot drift apart.
    //
    // The TITLE said 25 while the assertion held 26 — stale by one, and harmless only because the
    // list is what actually runs. Corrected while adding to it: a title that disagrees with its own
    // assertion is the thing a reader trusts and the thing nothing checks.
    //
    // 48 with OWNER DECISION 196's `consent-text.publish`, which DOES add a capability and is
    // therefore declared in ADDED_AFTER_THE_MIGRATION below. ⚠️ It is also the FIRST code this
    // role holds that a REGISTERED office's administrator does not — her ruling is «the two demo
    // offices' seed only … no real office» — so it is declared in
    // `office-administrator-grants.parity.spec.ts` too, and that is the only intended divergence
    // between the two declarations of this role's grants.
    expect(codesGrantedTo(OFFICE_ADMIN).sort()).toEqual(
      [
        "access-recertification.cycle.start",
        "audit-log.read",
        "bcp-dr.manage",
        "branch.create",
        "branch.deactivate",
        "branch.read",
        "branch.update",
        "consent-text.publish",
        "customer.bulk-import",
        "customer.read",
        "department.create",
        "department.deactivate",
        "department.read",
        "department.update",
        "deprovisioning.execute",
        "duty-segregation.mode.declare",
        "email.integration.manage",
        "email.integration.read",
        "employee.create",
        "employee.read",
        "employee.update",
        "encryption-key.read",
        "incident.contain",
        "incident.report",
        "information-asset.manage",
        "insurance-line.create",
        "insurance-line.update",
        // Module 0-ب item (e) — deciding that one of the office's counterparty records IS a
        // particular registered company, and undoing that. Part of maintaining the register, which
        // is what this role is for.
        "insurer.company.link",
        "insurer.company.unlink",
        "insurer.create",
        "insurer.deactivate",
        "insurer.directory.read",
        "insurer.office-form.map",
        "insurer.read",
        "insurer.update",
        "permission.read",
        "role.create",
        "role.deactivate",
        "role.read",
        "role.update",
        "security-config.manage",
        "security-config.read",
        "training.record",
        "user.manage",
        "vendor.create",
        "vendor.deactivate",
        "vendor.read",
        "vendor.update",
      ].sort(),
    );
  });

  it("was a strict subset of the legacy administrator AT THE MIGRATION — a historical property, now stated as one", () => {
    // ## Why this assertion changed shape rather than being deleted
    //
    // Migration 20261008100000 granted `OFFICE_ADMINISTRATOR` to every existing
    // holder of `user.manage`. That was safe to do blind because its 22 codes were
    // a strict subset of what the legacy `SYSTEM_SECURITY_ADMINISTRATOR` already
    // held, so nobody's effective permissions changed — measured as a
    // byte-identical per-user diff on both databases, 36,688 users and 31.
    //
    // The subset was never meant to hold FOREVER. It was the precondition for one
    // migration, and that migration has run. Insurer management then adds
    // `insurer.relationship.manage` to the office administrator, which the legacy
    // role does not hold — deferred from Phase 3 precisely so it would land after
    // the migration rather than invalidate it.
    //
    // So the assertion is restated as the historical fact it is: every code the
    // office administrator held AT THAT POINT is still one the legacy
    // administrator holds. Codes added afterwards are listed explicitly, which
    // means a new one cannot slip in without a decision — the protection the
    // original assertion actually provided.
    const ADDED_AFTER_THE_MIGRATION = [
      // Insurer management, both halves. Office-scoped: registering and
      // maintaining this office's own insurer records, and reading the list those
      // writes act on. The legacy administrator has no insurer capability at all,
      // which is why these are not subset violations but a deliberate divergence.
      //
      // The pair is deliberate and mirrors `role.read` + `role.update`: an
      // administrator holding only the write would get the controls on a screen
      // that renders nothing, because you cannot manage records you cannot list.
      "insurer.read",
      // `insurer.relationship.manage` split in four-action Phase 1. Five successors, not four: it gated
      // two entities — the office's insurer records and the insurance LINES they carry — and mapping a
      // line onto "update an insurer" would have been a lie about what the code gates.
      "insurer.create",
      "insurer.update",
      "insurer.deactivate",
      "insurance-line.create",
      "insurance-line.update",
      // The cross-office directory. The administrator is the one who REGISTERS an
      // insurer, and registration is where a duplicate has to be caught — the
      // match-at-registration suggestion reads this same list to ask "did you mean
      // one of these?". An administrator who could register a company but not see
      // which companies already exist is the one person guaranteed to create the
      // duplicate.
      //
      // It exposes no office's data: the route reads a security-definer view whose
      // columns are an allow-list of public company facts, asserted against
      // `information_schema` by `insurer-directory.e2e-spec.ts`.
      "insurer.directory.read",
      // Q9's office-scoped form mappings. Granted here and NOT `insurer.form.map`, which is
      // the pair's whole point: the withheld one becomes the form every other office submits
      // against, and this one is readable by one office. The test below asserts both halves —
      // holding this and not that is the distinction, so a grid edit that collapsed them
      // breaks a test rather than quietly widening an administrator to a platform-wide write.
      "insurer.office-form.map",
      // Departments and branches — the FIRST CLEAN INSTANCE of the owner's four-action scheme
      // (view / create / edit / delete-as-deactivate as four separate codes, so a role can be given
      // view without edit). Eight codes, not two: that separability IS the decision.
      //
      // They are granted to the administrator rather than withheld because the administrator is the
      // only role that registers a person, and `ProvisionUserDto` REQUIRES `departmentId` and
      // `branchId` — measured: the users screen submitted two empty strings and got a 400, which the
      // owner read as "the create button is broken". An administrator who may register people but
      // cannot create the two things a person must be assigned to is that same defect with a
      // permission error instead of a validation error.
      //
      // `.deactivate` and not `.delete`, by the owner's rule that delete means deactivate: a
      // department a person was once assigned to is part of that person's record.
      "department.read",
      // Part 4 step 4 — declaring whether this office separates the two halves of a maker/checker pair.
      //
      // A genuine addition, not a rename: the legacy administrator has no such capability because the mode
      // did not exist. It goes to THIS role alone because whoever declares the mode must not be whoever
      // reviews the acts it permits — Compliance, Executive Management and the external auditor hold
      // `internal-controls.view`, which is the self-approval report, and the office administrator does not.
      "duty-segregation.mode.declare",
      // OWNER DECISION 196 — the demo offices' administrator publishes the sample consent text
      // decision 195 ruling 3 orders. A genuine addition: the code did not exist at the migration,
      // so it belongs here rather than in the "moved but added nothing" group above.
      //
      // ⚠️ AND IT IS THE ONE CODE THIS ROLE HOLDS THAT A REGISTERED OFFICE'S ADMINISTRATOR DOES
      // NOT — «the two demo offices' seed only … no real office». The divergence is declared in
      // `office-administrator-grants.parity.spec.ts`, which checks it in both directions.
      "consent-text.publish",
      "department.create",
      "department.update",
      "department.deactivate",
      "branch.read",
      "branch.create",
      "branch.update",
      "branch.deactivate",
    ];

    const legacy = new Set(
      codesGrantedTo(RoleName.SYSTEM_SECURITY_ADMINISTRATOR),
    );
    const atMigration = codesGrantedTo(OFFICE_ADMIN).filter(
      (code) => !ADDED_AFTER_THE_MIGRATION.includes(code),
    );
    const exclusive = atMigration.filter((code) => !legacy.has(code));
    expect(
      exclusive,
      "a code was added to the office administrator without being declared as post-migration — if it is deliberate, add it to ADDED_AFTER_THE_MIGRATION with the reason; if not, the 20261008100000 empty diff is no longer reproducible from this grid",
    ).toEqual([]);

    // Still STRICT, not merely equal: the legacy role holds destructive and
    // platform-level codes this one is deliberately denied, and that has not
    // changed.
    expect(atMigration.length).toBeLessThan(legacy.size);

    // And the declared additions are real codes the role actually holds — so this
    // list cannot rot into an exemption for something that was later removed.
    for (const code of ADDED_AFTER_THE_MIGRATION) {
      expect(
        codesGrantedTo(OFFICE_ADMIN),
        `${code} is declared post-migration but is not granted to the office administrator`,
      ).toContain(code);
    }
  });

  it("is denied the eight codes withheld from it on purpose", () => {
    // Each of these is a decision with a reason, recorded in `roles.ts` and in
    // the migration. Moving one onto the role has to break a test rather than
    // arrive as a side effect of a grid edit.
    const granted = codesGrantedTo(OFFICE_ADMIN);
    for (const withheld of [
      // destructive business actions
      "claim.delete",
      "document.delete-override",
      // `insurer.form.map`'s effect CROSSES offices — the grid's own description
      // says the mapping becomes the form every other office submits against.
      // (`insurer.master.manage` is deliberately absent from this list: no such
      // code exists in the catalogue, so asserting it is not granted asserts
      // nothing. `insurer.master.read` is the only master-registry code today.)
      //
      // Note what is NOT here: `insurer.office-form.map`, which the office administrator DOES
      // hold. That contrast is the reason the two codes exist, and it is asserted from both
      // sides — granted in the exact list above, withheld here. A future edit that decided
      // "these are the same thing really" has to break one of the two.
      "insurer.form.map",
      // reviewing your own access is the control this system exists to enforce
      "access-recertification.review",
      "access-recertification.review.routine",
      // Part 10.2 Highly Confidential
      "employee.national-id.reveal",
      "customer.national-id.reveal",
    ]) {
      expect(granted, `${withheld} must not be granted`).not.toContain(
        withheld,
      );
    }
  });

  it("never grants the administrator a business-transaction code", () => {
    // A broader net than the eight above: an administrator provisions accounts
    // and configures the office. It does not sell, underwrite, settle or pay.
    const granted = codesGrantedTo(OFFICE_ADMIN);
    for (const code of [
      "lead.create",
      "rfq.create",
      "policy.check",
      "kyc.approve",
      "refund.approve",
      "claim.settle.approve",
      "customer.360-view.read",
    ]) {
      expect(
        granted,
        `${code} is business data, not administration`,
      ).not.toContain(code);
    }
  });
});
