import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { anchoredAttributes, anchoredTexts, expectNone } from "./support/anchored";
import { expectAbsentWithin } from "./support/anchored";

const ME_BASE = {
  id: "user-1",
  email: "auditor@ibms.test",
  fullName: "External Auditor",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[], language = "EN") {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference: language,
        roles,
        permissions: permissionsForRoles(roles),
      },
    }),
  );
}

const AUDIT_ROWS = [
  {
    id: "audit-1",
    userId: "user-2",
    action: "TRANSITION",
    entityType: "Lead",
    entityId: "lead-1",
    beforeValue: { status: "NEW" },
    afterValue: { status: "CONTACTED" },
    isSensitiveDataAccess: false,
    occurredAt: "2026-09-07T09:00:00.000Z",
  },
  {
    /*
     * OWNER DECISION 49's FALLBACK CASE, and it is not an edge: `AuditLogEntry.entityType` is a
     * bare `String`, so the set is OPEN. Measured 2026-10-23 — dev holds 32 distinct values and
     * db-test 139, against decision 41's eighteen labels. On db-test 122 of the 139 fall here.
     */
    id: "audit-2",
    userId: "user-2",
    action: "UPDATE",
    entityType: "ProfessionalIndemnityPolicy",
    entityId: "pi-1",
    beforeValue: null,
    afterValue: null,
    isSensitiveDataAccess: false,
    occurredAt: "2026-09-07T10:00:00.000Z",
  },
  {
    /*
     * 🔴 OWNER DECISION 146 §8.7's OTHER HALF — a type that HAS a label and still cannot be
     * opened. `/rfqs/[id]` exists and the submissions table on it IS the `RFQInsurer` rows, but
     * the id stored here is the SUBMISSION's where that route wants an RFQ's.
     *
     * ⟶ So this row is the one that would have become a 404 had the link been keyed on «does a
     *   screen exist» — which is message 66 §31's dead-link class, and the reason
     *   `WORKFLOW_ENTITY_RECORD_HREF` carries a `null` with its argument beside it.
     */
    id: "audit-3",
    userId: "user-2",
    action: "UPDATE",
    entityType: "RFQInsurer",
    entityId: "sub-1",
    beforeValue: null,
    afterValue: null,
    isSensitiveDataAccess: false,
    occurredAt: "2026-09-07T11:00:00.000Z",
  },
];

const DOCUMENT_HISTORY = {
  requestedDocumentId: "doc-1",
  versions: [
    {
      id: "doc-1",
      versionNumber: 1,
      fileName: "policy-schedule.pdf",
      category: "POLICY",
      classification: "CONFIDENTIAL",
      uploadedByUserId: "user-2",
      // Item 1 — the uploader by NAME, resolved by the api through decision 48's resolver.
      uploadedByName: "سامر عبدالله الحوراني",
      deletionLocked: true,
      deletionOverrideByUserId: null,
      createdAt: "2026-09-01T00:00:00.000Z",
      isRequestedVersion: true,
    },
  ],
  auditTrail: AUDIT_ROWS,
};

// The audit-log browse returns `{ items, total, page, pageSize }` — it is one
// of the five paged lists. Workflow/document history are NOT paged: they are
// bounded by the entity they belong to, and still return bare arrays.
function paged<T>(items: T[]) {
  return { items, total: items.length, page: 0, pageSize: 50 };
}

/*
 * THE THREE LOOKUPS ARE TABS NOW — owner message 70 §5, decision 195 ruling 2.
 *
 * ⚠️ WHAT CHANGED IN THIS SPEC IS WHERE A CONTROL IS, NOT WHAT IT DOES. The screen was three
 * stacked sections and is one `Tabs` strip over the same three forms, so a test that addressed a
 * control directly now presses its tab first. ⛔ Nothing was renamed to suit a locator and no
 * assertion was weakened: every one of these still reads the same label and the same request.
 */
async function openTab(page: Page, name: string) {
  const tab = page.getByRole('tab', { name });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

test("browses the audit log, looks up workflow history, and looks up document history", async ({
  page,
}) => {
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.route("http://localhost:4000/audit-trail?**", (route) =>
    route.fulfill({ status: 200, json: paged(AUDIT_ROWS) }),
  );
  await page.route("http://localhost:4000/audit-trail/workflow-history**", (route) =>
    route.fulfill({ status: 200, json: AUDIT_ROWS }),
  );
  await page.route("http://localhost:4000/audit-trail/documents/*/history", (route) =>
    route.fulfill({ status: 200, json: DOCUMENT_HISTORY }),
  );

  await page.goto("/audit-trail");
  await expect(page.getByRole("heading", { name: "Audit Trail" })).toBeVisible();

  await page.getByLabel("Entity type").first().fill("Lead");
  await page.getByRole("button", { name: "Browse" }).click();
  await expect(page.getByRole("cell", { name: "Status change" }).first()).toBeVisible();

  // `selectOption`, not `fill` — owner decision 41 made this a `<select>` over the eighteen entity
  // types the transition engine knows. It was a free-text box validated server-side against
  // `@Length(1, 100)` and against nothing else, so a person had to guess the exact string the writers
  // store and a wrong guess returned an empty history that reads as "nothing ever happened here".
  /*
   * ⚠️ EACH LOOKUP IS A TAB NOW, so this walk presses its way between the three rather than
   * scrolling. ⟶ And the «Look up» button needs no `.first()`/`.nth(1)` any more: there is exactly
   * ONE on screen at a time, which is a small improvement the restructure gives the test — an index
   * into a list of identically-named buttons is the shape that silently points at the wrong one.
   */
  await openTab(page, "Workflow history");
  await page.getByLabel("Workflow entity type").selectOption("Lead");
  await page.getByLabel("Workflow entity id").fill("lead-1");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("lead-1").first()).toBeVisible();

  await openTab(page, "Document history");
  await page.getByLabel("Document id").fill("doc-1");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("cell", { name: "policy-schedule.pdf" })).toBeVisible();
  /*
   * RE-POINTED BY OWNER DECISION 55, AND THE REVERSAL IS STATED. This asserted the literal
   * `v1 (requested)`, where `(requested)` was hardcoded ENGLISH — an Arabic reader saw it too.
   * It now carries a real sentence in both languages, because `(requested)` told an English
   * reader as little as `(truncated)` did.
   *
   * SCOPED to the version list rather than page-wide: `check:absence` refuses a page-wide text
   * absence, and it caught exactly that mistake of mine in CI one batch ago. The helper takes a
   * Locator so the compiler refuses a page-wide root, and it asserts the scope VISIBLE first —
   * scoping fixes the wrong-element failure and not the not-yet-rendered one.
   *
   * BOTH HALVES: the new sentence present AND the bare word gone, because a half-done
   * replacement would render both and satisfy a presence-only check.
   */
  const versions = page.getByTestId("document-versions");
  await expect(versions.getByText("v1 (the requested version)")).toBeVisible();
  await expectAbsentWithin(versions, (s) => s.getByText("(requested)", { exact: true }));

  /*
   * ITEM 1 — the document VERSION's uploader by NAME, through decision 48's resolver. And note
   * which side of that decision's boundary this is: a version row is a REGISTER of who filed what,
   * so it takes the resolver, while the audit rows on this same screen keep the STORED name. Both
   * shapes are on one page on purpose.
   */
  await expect(
    page.getByRole("cell", { name: "سامر عبدالله الحوراني" }),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: /user-2/ })).toHaveCount(0);

  /*
   * OWNER DECISION 49 — THE TYPE IN ARABIC PLUS THE NUMBER, NEVER A NAME, and both branches are
   * asserted because the fallback is not an edge case: `AuditLogEntry.entityType` is a bare
   * `String`, and measured on 2026-10-23 dev holds 32 distinct values against db-test's 139, so on
   * db-test 122 of 139 land in the fallback.
   *
   * `Lead` is one of decision 41's eighteen, so it renders that type's own word.
   * `ProfessionalIndemnityPolicy` is not, so it renders AS STORED — visibly machine text, under its
   * own "record type as stored" label, rather than dressed up as a name.
   */
  // `.first()` because this screen renders AUDIT_ROWS in THREE tables (the browse, the workflow
  // history and the document audit trail), so each row's cell resolves three times. The claim is
  // that the type's own word plus the number renders at all, which the first match proves.
  await expect(page.getByText("Leads number lead-1").first()).toBeVisible();
  await expect(
    page.getByText("ProfessionalIndemnityPolicy · pi-1").first(),
  ).toBeVisible();
  await expect(page.getByTitle("record type as stored").first()).toBeVisible();
});

test("🔴 the entity-type field suggests the worded types and still takes anything — walk finding 9", async ({
  page,
}) => {
  /*
   * HER WORDS, on this screen: *«سجل التدقيق عجيب بيخزي … ولسا في حقول بتطلب معرفات للكيانات»*.
   *
   * ⚠️ MEASURED FIRST, AND THE MEASUREMENT IS WHY ONLY ONE OF THE THREE FIELDS MOVED: of the two
   * roles that can read this screen, NEITHER holds `policy.read`, `claim.read` or
   * `claim.all-owners.read` — so a Policy or Claim picker would be a control whose every search
   * 403s (decision 170's empty-beneath-its-own-gate defect), and ⛔ granting a code to make a
   * field work is forbidden (131). `picker-search.config.ts` says it itself: «the audit trail's
   * three are each a different kind of gap that must not be closed».
   *
   * ⟶ What CAN be helped is the entity TYPE, which needs no route and no code.
   */
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/audit-trail?**", (route) =>
    route.fulfill({ status: 200, json: paged(AUDIT_ROWS) }),
  );

  await page.goto("/audit-trail");

  const entityType = page.getByLabel("Entity type").first();
  await expect(entityType).toBeVisible();

  // THE SUGGESTIONS ARE OFFERED, and they are the eighteen WORDED workflow types — every word
  // from `WORKFLOW_ENTITY_LABEL`, which this screen's Entity column already renders.
  const suggestions = page.locator("#audit-entity-types option");
  await expect(suggestions).toHaveCount(18);
  await expect(suggestions.filter({ hasText: "Leads" })).toHaveCount(1);

  /*
   * ⛔ AND THE FIELD STILL TAKES ANYTHING, which is why it is a `datalist` and not a `<select>`.
   * `AuditLogEntry.entityType` is a bare `String` with no enum — an OPEN set — so a closed list
   * would HIDE every type the eighteen do not cover and make the field narrower than the data it
   * searches. A type outside the eighteen must still be typeable.
   */
  await entityType.fill("SomeTypeNobodyWorded");
  await expect(entityType).toHaveValue("SomeTypeNobodyWorded");
});

test("an action-and-date browse sends all three filters, and `to` covers the WHOLE last day", async ({
  page,
}) => {
  // IMPROVEMENTS § 1.52 — "every DELETE last March" was unaskable from this screen while the API had
  // accepted `action`, `from` and `to` all along.
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  const urls: string[] = [];
  await page.route("http://localhost:4000/audit-trail?**", (route) => {
    urls.push(route.request().url());
    return route.fulfill({ status: 200, json: paged(AUDIT_ROWS) });
  });

  await page.goto("/audit-trail");
  await expect(page.getByRole("heading", { name: "Audit Trail" })).toBeVisible();

  await page.getByLabel("Action").selectOption("DELETE");
  await page.getByLabel("From").fill("2026-03-01");
  await page.getByLabel("To").fill("2026-03-31");
  await page.getByRole("button", { name: "Browse" }).click();
  await expect(page.getByRole("cell", { name: "Status change" }).first()).toBeVisible();

  await expect.poll(() => urls.length, { message: "no browse request was sent" }).toBeGreaterThan(0);
  const sent = new URL(urls[urls.length - 1]!);
  expect(sent.searchParams.get("action")).toBe("DELETE");
  expect(sent.searchParams.get("from")).toBe("2026-03-01T00:00:00.000Z");
  // THE ASSERTION THAT MATTERS. `2026-03-31` as an instant is midnight at the START of the 31st, so a
  // naive conversion drops the last day of every range a person enters — a wrong answer that looks
  // complete. Asserting the date alone would pass against exactly that bug.
  expect(sent.searchParams.get("to")).toBe("2026-03-31T23:59:59.999Z");
});

test("the WITHDRAWN action is offered, which is the one the discard exists to make findable", async ({
  page,
}) => {
  // The web's `AuditAction` union was three values short — `DISCARD`, `SLA_ESCALATED` and
  // `ENCRYPTION_KEY_USED` — and this dropdown is built from it, so those three would have been the
  // actions nobody could filter for. `packages/db/prisma/audit-action-parity.spec.ts` guards the union
  // against the database enum; this asserts the SCREEN actually offers one of the recovered values.
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.route("http://localhost:4000/audit-trail?**", (route) =>
    route.fulfill({ status: 200, json: paged(AUDIT_ROWS) }),
  );

  await page.goto("/audit-trail");
  const action = page.getByLabel("Action");
  await expect(action).toBeVisible();
  await action.selectOption("DISCARD");
  await expect(action).toHaveValue("DISCARD");
  await action.selectOption("SLA_ESCALATED");
  await expect(action).toHaveValue("SLA_ESCALATED");
});

test("a user without any of the three permissions sees a friendly message per section", async ({
  page,
}) => {
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await page.route("http://localhost:4000/audit-trail**", (route) => {
    if (route.request().url().includes("/audit-trail/")) return route.fallback();
    return route.fulfill({ status: 403, json: { message: "no" } });
  });

  await page.goto("/audit-trail");
  /* ⚠️ The browse tab is the default, so this one needs no `openTab` — asserted rather than
     assumed, because «the default tab» is exactly the kind of fact that changes silently. */
  await expect(
    page.getByRole("tab", { name: "Audit log" }),
  ).toHaveAttribute("aria-selected", "true");
  await page.getByLabel("Entity type").first().fill("Lead");
  await page.getByRole("button", { name: "Browse" }).click();
  await expect(
    page.getByText("(audit-log.read)", { exact: false }),
  ).toBeVisible();
});

test("the two fields a person could not fill arrive FILLED from the URL", async ({
  page,
}) => {
  /*
   * OWNER DECISION 41's WHOLE MECHANISM. Both fields were `required` and both took a uuid, so this
   * screen's workflow- and document-history sections could not be used at all by anybody who did not
   * already have the id. They are no longer required, and the normal way they get filled is NAVIGATION:
   * sixteen screens whose rows carry a workflow state link here with `?entityType=&entityId=`. The
   * `documentId` half is prefilled the same way and has NO inbound link yet — `Document` is not one of
   * the eighteen workflow types, so A3's link instruction did not cover it — which is why this test
   * supplies all three in one URL rather than clicking through.
   *
   * Asserting the VALUES rather than that a lookup succeeded: a test that only clicked Look up would
   * pass against a screen that ignored the URL and sent an empty id, because the mock answers anything.
   */
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.goto(
    "/audit-trail?entityType=DisposalBatch&entityId=batch-7&documentId=doc-9",
  );
  await expect(page.getByRole("heading", { name: "Audit Trail" })).toBeVisible();

  /*
   * 🔴 AND THE ARRIVING LINK OPENS ITS OWN TAB, which is a new assertion and the one that caught my
   * first version of the restructure. `?entityType=&entityId=` fills BOTH lookups — browse and
   * workflow read the same two params — so defaulting to browse would hand a reader who pressed
   * «this record's history» the whole office's log instead. Sixteen screens produce that link.
   */
  await expect(
    page.getByRole("tab", { name: "Workflow history" }),
  ).toHaveAttribute("aria-selected", "true");

  await expect(page.getByLabel("Workflow entity type")).toHaveValue(
    "DisposalBatch",
  );
  await expect(page.getByLabel("Workflow entity id")).toHaveValue("batch-7");

  await openTab(page, "Document history");
  await expect(page.getByLabel("Document id")).toHaveValue("doc-9");

  // And the button is reachable, which is the other half of dropping `required`: the server needs BOTH
  // halves, so the submit is gated on them rather than by HTML5 validation.
  await expect(
    page.getByRole("button", { name: "Look up" }).first(),
  ).toBeEnabled();
});

test("every entity the engine knows is offered, and every one of the eighteen has a WORD", async ({
  page,
}) => {
  // The select is built from a map that is total over the union, so this asserts the COUNT against the
  // eighteen the api declares (kept honest by `workflow-entity-type-parity.spec.ts`) plus the empty
  // option.
  //
  // THE NAME AND THE ASSERTION BOTH CHANGED ON 2026-10-23, and the old ones are worth knowing. This
  // test used to be called "...and the three with no word show their member name", and it checked that
  // `Endorsement` rendered as its own member name because nothing had worded it. All three were worded
  // that day from strings already in the product, so the fallback is now reachable by nothing — and a
  // test whose NAME counts something is a test whose name goes stale, which is a class this repository
  // has paid for in a test name, a register row and a CLAUDE.md figure.
  //
  // So the assertion is INVERTED into the one that is now meaningful: no option may render its own
  // member name, because that is what a `null` label looks like on screen. Measured — not one of the
  // eighteen English labels equals its member name ("Policies" against `Policy`, "Claims" against
  // `Claim`, "Opportunities" against `Opportunity`), so this cannot fire on a correct label.
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.goto("/audit-trail");
  await openTab(page, "Workflow history");
  const select = page.getByLabel("Workflow entity type");
  await expect(select).toBeVisible();
  await expect(select.locator("option")).toHaveCount(19);

  // A DERIVED label, asserted by its words: `DisposalBatch` takes its screen's own heading.
  await expect(
    select.locator("option", { hasText: "Retention & Disposal" }),
  ).toHaveCount(1);

  /*
   * AND NO OPTION IS EVER BLANK except the deliberate empty one.
   *
   * This replaces an assertion on the literal text "Endorsement", which was the wrong shape: that
   * member has no Arabic word yet, so it renders its member name — and the day the owner writes the
   * word, that assertion would have gone RED. A gate failing because somebody did the work it exists
   * to support is a cost this repository has already paid once, in the permission-description harvest,
   * and `MAY_HAVE_NO_LABEL` in the parity spec is a subset check for exactly that reason.
   *
   * What this asserts instead is the real failure mode and survives either state: a label map that
   * stopped being total renders `t(undefined)`, which is NOTHING — an option a reader cannot read,
   * the notification-bell defect on a dropdown. Eighteen non-empty labels plus one empty placeholder.
   */
  // `anchoredTexts`, not a raw read — `npm run lint` refuses the raw one by name, because it does not
  // auto-wait and returns `[]` before render, which would make the emptiness assertion below pass
  // against an unrendered page. The anchor is the select itself, asserted visible first.
  const texts = await anchoredTexts(select.locator("option"), select);
  expect(texts[0]).toBe("Choose a type…");
  expect(texts.slice(1).filter((t) => t.trim() === "")).toEqual([]);
  expect(texts.slice(1)).toHaveLength(18);

  // AND NO OPTION RENDERS ITS OWN MEMBER NAME — the visible signature of a `null` label.
  const values = await anchoredAttributes(select.locator("option"), "value", select);
  const unworded = values
    .map((v, i) => ({ value: v, text: texts[i] }))
    .filter((o) => o.value !== "" && o.value === o.text);
  expect(unworded).toEqual([]);

  // Selecting by VALUE works for every member, which is what the links send.
  await select.selectOption("CrossSellOpportunity");
  await expect(select).toHaveValue("CrossSellOpportunity");
});

test("🔴 the chooser FOLLOWS the chosen type — walk finding 9, owner decision 197", async ({
  page,
}) => {
  /*
   * 🔴 RE-POINTED AND WIDENED (message 71 item 6). This read «the customer chooser appears
   * for the Customer type ALONE», under a measured argument that ended: «of the five [types with a
   * human-readable field], the read codes for Policy, Claim and Lead reach neither role that stands
   * on this screen».
   *
   * That is true of `policy.read` and `claim.read`, and it is the WRONG QUESTION. Decision 170
   * ruling 1 is that the SCREEN'S OWN permission opens the search the screen needs, and this
   * section's permission is `workflow-history.read` — which is in `POLICY_SEARCH_CODES` and
   * `CLAIM_SEARCH_CODES` now. A route widening, never a grant; `route-role-reach.spec.ts` pins the
   * exact sets by name and each gained EXACTLY ONE role, the EXTERNAL_AUDITOR this test drives.
   *
   * ⚠️ AND THE ABSENCE IS STILL THE HALF WORTH ASSERTING, which the old test was right about:
   * without it this would pass against a chooser rendered unconditionally, offering a customer
   * search on a screen asking about a disposal batch. It is now asserted against a type that has
   * no searchable column AT ALL, which is the honest boundary — fifteen of the eighteen.
   */
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.goto("/audit-trail");
  await openTab(page, "Workflow history");
  const select = page.getByLabel("Workflow entity type");
  await expect(select).toBeVisible();

  /*
   * THE THREE TYPES A READER CAN NOW CHOOSE BY NAME, each by its own picker's label. ⚠️ Addressed
   * by LABEL rather than by index: an index into a list of same-shaped controls is the shape this
   * repository has recorded pointing at the wrong one.
   */
  for (const [type, kind] of [
    ["Policy", "policy"],
    ["Claim", "claim"],
    ["Customer", "customer"],
  ] as const) {
    await select.selectOption(type);
    /*
     * ADDRESSED BY THE CONTROL'S OWN `name`, NOT BY ITS LABEL. The claim picker's label is
     * "Search", which resolved to THREE elements -- the shell's module search among them -- and
     * Playwright refused in strict mode on a correct screen. `wf-{kind}` is unique and
     * language-free.
     */
    await expect(
      page.locator(`[name="wf-${kind}"]`),
      `choosing ${type} did not bring its picker`,
    ).toBeVisible();
  }

  /*
   * ⛔ AND A TYPE WITH NO HUMAN-READABLE COLUMN KEEPS THE TYPED FIELD, which is a DATA fact
   * rather than a permission one: a `DisposalBatch` has no name, no number and no title, so there
   * is nothing for a picker to search OVER. It keeps the field AND the hint saying where the
   * identifier comes from — the difference between a requirement and a dead end.
   *
   * ⚠️ Anchored on the id field, which renders for every type, so the absence is not satisfied by
   * an unhydrated page.
   */
  await select.selectOption("DisposalBatch");
  const typed = page.getByLabel("Workflow entity id");
  await expect(typed).toBeVisible();
  for (const kind of ["policy", "claim", "customer"]) {
    await expectNone(page.locator(`[name="wf-${kind}"]`), typed);
  }
});

test("the document chooser is ABSENT for the external auditor and PRESENT for compliance", async ({
  page,
}) => {
  /*
   * THE ABSENCE IS THE DECISION, NOT A GAP — owner decision 41.
   *
   * `GET /documents/search` is gated on `document.read` ALONE, a deliberate departure from the picker
   * rule argued in the api's `common/picker-search.config.ts`. Measured on the seeded grid, that code
   * reaches COMPLIANCE_OFFICER and NOT the EXTERNAL_AUDITOR — so the auditor keeps the TYPED FIELD and
   * is shown no chooser. NOT an inbound link, which is a correction: `/documents` is gated on
   * `document.read` too, so that role cannot open the register a link would come from. What reaches it
   * is the audit-log table on this same screen, whose Entity column renders `Document <id>` rows.
   * Widening the route would hand a read-only auditor a name search over every document in the office.
   *
   * BOTH halves in one test, because either alone is weak: the absence alone would pass against a
   * chooser nobody ever gets, and the presence alone would pass against one everybody gets.
   */
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.goto("/audit-trail");
  await openTab(page, "Document history");
  // The anchor is the field the auditor DOES keep, from the same render — without it the absence below
  // is satisfied by a page that has not hydrated.
  await expectNone(
    page.getByLabel("Find a document"),
    page.getByLabel("Document id"),
  );

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.goto("/audit-trail");
  await openTab(page, "Document history");
  await expect(page.getByLabel("Find a document")).toBeVisible();
});

test("audit trail screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["EXTERNAL_AUDITOR"]);
  await page.goto("/audit-trail");
  await expect(page.getByRole("heading", { name: "Audit Trail" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
test("the two date filters keep their visible label and no longer carry a duplicate aria-label", async ({
  page,
}) => {
  // THE PREMISE THIS CORRECTS WAS MINE. The owner's table recorded these two as having NOTHING
  // visible beside them, which came from `date-input-labels.py` reporting "aria-label only" for a
  // text node its anchor could not read -- `{t('atFromLabel')}{' '}`, a label followed by a JSX
  // space. They DO have a visible label, and the aria merely repeated its own key: so no text
  // changed and what went is the chance of the two drifting.
  await mockAuth(page, ["COMPLIANCE_OFFICER"], "AR");
  await page.route("http://localhost:4000/audit-trail?**", (route) =>
    route.fulfill({ status: 200, json: paged(AUDIT_ROWS) }),
  );

  await page.goto("/audit-trail");
  for (const label of ["من تاريخ", "إلى تاريخ"]) {
    const field = page.getByLabel(label);
    await expect(field).toBeVisible();
    await expect(field).not.toHaveAttribute("aria-label", /./);
  }
});

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * 🔴 OWNER DECISION 146 §8.7 — THE RECORD ID IS A LINK WHERE THE RECORD CAN BE OPENED.
 *
 * «المعرّفُ في سجلِّ التدقيق يصير رابطاً حيث للنوعِ شاشة، ويبقى نصّاً آلياً معلَناً حيث لا شاشة.»
 *
 * Three cases, and the middle one is the whole point of the map:
 *
 *   Lead                       -> `/leads/[id]` exists AND takes this id   -> a LINK
 *   RFQInsurer                 -> `/rfqs/[id]` exists and takes ANOTHER id -> plain text
 *   ProfessionalIndemnityPolicy-> not one of the eighteen at all           -> machine text
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */
test("🔴 a record whose screen takes its id is a LINK, and one whose screen does not is not", async ({
  page,
}) => {
  await mockAuth(page, ["COMPLIANCE_OFFICER"]);
  await page.route("http://localhost:4000/audit-trail?**", (route) =>
    route.fulfill({ status: 200, json: paged(AUDIT_ROWS) }),
  );
  await page.goto("/audit-trail");
  await expect(page.getByRole("heading", { name: "Audit Trail" })).toBeVisible();
  /*
   * ⚠️ THE TABLE DOES NOT LOAD UNTIL SOMEBODY BROWSES, which this test learned by failing: the
   * screen is a LOOKUP, not a list, so arriving on it shows an empty browse form. Every other test
   * in this file presses «Browse» first for the same reason — and a test that asserted an absence
   * here WITHOUT pressing it would have passed against a page that had fetched nothing, which is
   * the `check:absence` defect in its most convincing shape.
   */
  await page.getByRole("button", { name: "Browse" }).click();

  /*
   * THE LINK. ⚠️ Asserted by its `href` rather than by its text, because the text is IDENTICAL in
   * both branches on purpose — a reader is not told which of two shapes the cell took, which is
   * message 66 §71's rule one screen over.
   */
  const link = page.locator("[data-audit-record-link='lead-1']");
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/leads/lead-1");

  /*
   * ⛔ AND THE `RFQInsurer` ROW IS NOT A LINK, which is the assertion that would have caught the
   * dead link. Anchored on the link above, so it cannot pass against a table that has not
   * rendered.
   */
  await expectNone(
    page.locator("[data-audit-record-link='sub-1']"),
    link,
  );
  // Nor is the unlabelled type, which has no screen at all.
  await expectNone(page.locator("[data-audit-record-link='pi-1']"), link);
});
