import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { permissionsForRoles } from "./fixtures/role-permissions";
import { expectNone } from "./support/anchored";

/*
 * THE OFFICE'S OWN ADDITIONS TO THE INSURANCE-LINE VOCABULARY — `/settings/insurance-lines`.
 *
 * `POST /insurance-lines` and `PATCH /insurance-lines/:id` both shipped with no web
 * caller. The POST was invisible to IMPROVEMENTS § 1.44's original measurement because
 * that pass compares PATHS and `GET /insurance-lines` is called by three pickers, so a
 * POST on the same path read as covered; the verb-aware second pass found it (§ 1.65).
 *
 * What it cost: an office could pick from the vocabulary and could neither extend nor
 * correct it, so a line of business it actually writes had no entry at all.
 */

const ME_BASE = {
  id: "user-1",
  email: "admin@ibms.test",
  fullName: "Office Administrator",
  languagePreference: "EN",
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, roles: string[]) {
  await page.route("**/auth/refresh", (route) =>
    route.fulfill({ status: 200, json: { accessToken: "fake-access-token" } }),
  );
  await page.route("**/auth/me", (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME_BASE, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

const STANDARD = {
  id: "line-std",
  code: "MOTOR_COMPREHENSIVE",
  nameEn: "Motor — comprehensive",
  nameAr: "تأمين المركبات الشامل",
  category: "GENERAL",
  isStandard: true,
};

const OWN = {
  id: "line-own",
  code: null,
  nameEn: "Pet insurance",
  nameAr: "تأمين الحيوانات الأليفة",
  category: "GENERAL",
  isStandard: false,
};

/** The list, plus a method-aware capture of the two writes.
 *
 * TWO TRAPS IN ONE HELPER. GET, POST and PATCH share the collection path, so the mock
 * has to branch on the METHOD. And the pattern must name the API ORIGIN: `**\/insurance-lines`
 * also matches this screen's own URL, `/settings/insurance-lines`, so a glob-only route
 * intercepts the PAGE NAVIGATION and serves the JSON list as the document — which
 * renders as a page of raw JSON with no heading and no error, and reads exactly like a
 * screen that failed to mount. */
async function mockLines(
  page: Page,
  rows: Record<string, unknown>[] = [STANDARD, OWN],
  writeStatus = 201,
) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  await page.route("http://localhost:4000/insurance-lines", (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      return route.fulfill({ status: 200, json: rows });
    }
    calls.push({ method: req.method(), url: req.url(), body: req.postDataJSON() });
    return writeStatus === 201
      ? route.fulfill({ status: 201, json: OWN })
      : route.fulfill({
          status: writeStatus,
          json: {
            message:
              '"Motor — comprehensive" / "تأمين المركبات الشامل" is already a standard insurance line.',
          },
        });
  });
  await page.route("http://localhost:4000/insurance-lines/*", (route) => {
    const req = route.request();
    calls.push({ method: req.method(), url: req.url(), body: req.postDataJSON() });
    return route.fulfill({ status: 200, json: OWN });
  });
  return calls;
}

test("lists standard lines and this office's own additions, distinguishing them", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockLines(page);

  await page.goto("/settings/insurance-lines");
  await expect(
    page.getByRole("heading", { name: "Lines of business" }),
  ).toBeVisible();

  /*
   * ⟶ THE ORIGIN STAYS, THE CODE GOES — owner decision 199 ruling 2, item 11: «Remove the
   * «المصدر» column of codes (`MOTOR_TPL_COMPULSORY`)».
   *
   * The distinction itself is load-bearing and is still asserted: «Standard» against «This
   * office's addition» is what decides whether a row can be corrected at all. What went is the
   * machine identifier beside it, which an office administrator has no use for and cannot act on.
   * ⚠️ So the code is now asserted ABSENT, anchored on the origin word in the same row — which is
   * a claim the old test could not make.
   */
  await expect(page.locator('[data-pipeline-row="line-std"]')).toContainText("Standard");
  await expect(page.locator('[data-pipeline-row="line-std"]')).not.toContainText(
    "MOTOR_COMPREHENSIVE",
  );
  await expect(page.locator('[data-pipeline-row="line-own"]')).toContainText(
    "This office's addition",
  );
});

test("🔴 the category column is worded, not the stored enum — walk finding 11", async ({
  page,
}) => {
  /*
   * HER WORDS: *«شاشة فروع التامين الي بهذا الحساب بتطلع انجليزي في خانة الفئة»* — the category
   * box comes out in English on this screen.
   *
   * ⟶ Measured, `l.category` rendered the STORED ENUM — `GENERAL` — **four lines from the
   * `<select>` above it that translates the identical two values**. The same shape as /vendors'
   * two raw renders.
   *
   * ⛔ No new Arabic: `ENUM_LABEL.InsuranceLineCategory` already carried both words.
   */
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockLines(page);

  await page.goto("/settings/insurance-lines");

  /*
   * ⚠️ `getByText` WITH `exact`, NOT `getByRole('cell', { name })` — and that distinction is the
   * recorded trap from `/portfolio-analysis`: a role-NAME match is case-INSENSITIVE, so
   * `{ name: "General", exact: true }` matches «GENERAL» too and the assertion would pass
   * against the very defect it is written to catch. `getByText` with `exact: true` is case
   * SENSITIVE, so «General» and «GENERAL» are two different results.
   */
  /*
   * ⚠️ SCOPED TO THE ROW, and the first attempt taught why: unscoped, `getByText('General')`
   * resolved to the `<option>` inside the create form's closed `<select>` — which is HIDDEN, so
   * the assertion failed against correct code. The create form translates these two values and
   * always did; the defect was in the TABLE, so the table is where it is asserted.
   */
  const standardRow = page.locator('[data-pipeline-row="line-std"]');
  await expect(standardRow.getByText("General", { exact: true })).toBeVisible();

  // AND THE TOKEN IS ABSENT FROM THAT ROW, anchored on the worded cell from the same render — a
  // bare count of zero cannot tell «worded correctly» from «the table never rendered».
  await expectNone(
    standardRow.getByText("GENERAL", { exact: true }),
    standardRow.getByText("General", { exact: true }),
  );
});

test("adds a line, requiring BOTH names", async ({ page }) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  const calls = await mockLines(page);

  await page.goto("/settings/insurance-lines");

  /*
   * ⚠️ RE-POINTED IN MESSAGE 70 §5, AND THE TWO CONTROLS ARE NOW DIFFERENT THINGS. `line-add` was
   * the form's own submit, sitting above the table; it is the page's CREATE BUTTON now — always
   * enabled, because its job is to open the panel — and the submit inside the panel is
   * `line-add-save`. ⟶ The claim is unchanged: BOTH names are required before anything can be
   * sent. What moved is which element carries it.
   */
  await page.getByTestId("line-add").click();
  const add = page.getByTestId("line-add-save");
  /*
   * 🔴 WALK 2 ROW 14 — AND THIS ONE WAS REFUSING WHAT THE FORM ALREADY COVERED. Both name
   * boxes are `Field`s carrying `required` inside a `Form`, so an empty one earns
   * «{الخانة} مطلوبة.» under it with focus moved there — and the button's own
   * `!lineNamesAreValid(draft)` got in FIRST, leaving a reader pressing an inert control with the
   * mechanism that would have answered them one line away.
   *
   * ⟶ The claim is unchanged — BOTH names before anything is sent — and it is now asserted on
   *   the REQUEST rather than on the button's attribute, which is what it was always about.
   */
  await expect(add).toBeEnabled();
  await add.click();
  expect(calls).toHaveLength(0);

  // English alone is NOT enough, and that is the point of asserting it: Arabic is
  // this platform's primary language and a line name appears on documents a client
  // reads, so a one-script entry renders untranslated mid-sentence.
  await page.getByTestId("line-name-en").fill("Pet insurance");
  await add.click();
  expect(calls).toHaveLength(0);

  await page.getByTestId("line-name-ar").fill("  تأمين الحيوانات الأليفة  ");
  await expect(add).toBeEnabled();
  await page.getByTestId("line-category").selectOption("LIFE");
  await add.click();

  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].method).toBe("POST");
  expect(calls[0].body).toEqual({
    nameEn: "Pet insurance",
    nameAr: "تأمين الحيوانات الأليفة",
    category: "LIFE",
  });

  /*
   * 🔴 AND THE PAGE DID NOT NAVIGATE, WHICH IS THE ASSERTION THIS SCREEN EARNED.
   *
   * `components/ui/Form.tsx` prevented the browser's own submit only in its INVALID branch, so
   * every VALID submit fell through and the browser submitted the form NATIVELY — a full page
   * navigation to this URL with every named field in the query string. Measured here, in a
   * browser, before the fix:
   *
   *     http://localhost:3000/settings/insurance-lines?nameEn=Motor+comprehensive&nameAr=…
   *
   * ⚠️ AND EVERY ASSERTION ABOVE PASSED WHILE IT WAS HAPPENING. The handler runs and the POST
   * goes out BEFORE the reload — so a test on the request body cannot see this at all, and a test
   * asserting «the panel closed» passes *because* the page navigated. That is why the claim has to
   * be about the URL.
   *
   * ⛔ It is asserted on this screen and not only in the unit suite because the unit test reads
   * SOURCE: it can prove where `preventDefault` sits, and only a browser can prove what the
   * browser then does.
   */
  expect(new URL(page.url()).search).toBe("");
});

test("corrects an office addition, and sends nothing when nothing changed", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  const calls = await mockLines(page);

  await page.goto("/settings/insurance-lines");
  await page.getByTestId("line-edit-line-own").click();

  // PREFILLED from the row — unlike the customer correction, these values are plain
  // text rather than masked, so the current name is what a corrector starts from.
  await expect(page.getByTestId("line-edit-en-line-own")).toHaveValue(
    "Pet insurance",
  );
  // And with nothing changed the save is refused: an empty body is a no-op
  // server-side, and a screen should not send a request that does nothing.
  await expect(page.getByTestId("line-save-line-own")).toBeDisabled();

  await page
    .getByTestId("line-edit-en-line-own")
    .fill("Pet and livestock insurance");
  await expect(page.getByTestId("line-save-line-own")).toBeEnabled();
  await page.getByTestId("line-save-line-own").click();

  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].method).toBe("PATCH");
  expect(calls[0].url).toContain("/insurance-lines/line-own");
  // Only what changed: the unchanged Arabic name and category are still sent because
  // the editor prefills them, which is correct — they are the current values, not
  // blanks. What must NOT appear is a field the row never had.
  expect(calls[0].body).toMatchObject({ nameEn: "Pet and livestock insurance" });
});

test("a standard line cannot be corrected here, and the row says why", async ({
  page,
}) => {
  // The server agrees structurally: `PATCH` resolves through `findOfficeLineById`, so
  // a standard line's id reads as ABSENT rather than forbidden. A missing button with
  // no explanation reads as a broken screen, so the reason is stated.
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockLines(page);

  await page.goto("/settings/insurance-lines");
  // Anchor: the editable row's control is present in the same render.
  await expect(page.getByTestId("line-edit-line-own")).toBeEnabled();
  await expect(page.getByTestId("line-edit-line-std")).toHaveCount(0);
  /*
   * ⟶ THE CELL IS EMPTY AND THE SCREEN SAYS IT ONCE — owner decision 199 ruling 2, item 11: «say
   * it once above the table, and leave the cell empty for standard lines». The sentence was
   * rendered PER ROW, so a catalogue of thirty-two standard lines printed it thirty-two times.
   *
   * ⚠️ BOTH HALVES, because either alone is satisfied by the wrong screen: the row's cell is
   * present (so «no correction here» is still a fact a test can read) and EMPTY, and the note is
   * on screen exactly once.
   */
  await expect(page.getByTestId("line-locked-line-std")).toBeAttached();
  await expect(page.getByTestId("line-locked-line-std")).toHaveText("");
  await expect(page.getByTestId("line-admin-standard-note")).toHaveCount(1);
  /*
   * 🔴 HER SENTENCE, NOT A PARAPHRASE — OWNER DECISION 204 RULING 1, answering walk
   * sentence 27. The assertion was `toContainText("Standard line")`, which is the ENGLISH half
   * of a two-word fragment: it passed against the old sentence, it passes against the new one,
   * and it would pass against almost any sentence opening with those words. A pin that cannot
   * tell the shipped sentence from the one it replaced is not pinning the ruling.
   *
   * ⚠️ AND THE ENGLISH IS PINNED *HERE*, because this spec renders English — it sets no
   * language and `SSR_LANGUAGE` is English, which is why the assertion it replaces was an
   * English fragment. ⛔ Asserting the Arabic in this file would fail against a correct screen,
   * and the first draft of this change did exactly that. Her ARABIC sentence is pinned in
   * `message-75-items.spec.ts`, which drives this screen in Arabic and takes row 1's capture.
   *
   * ⛔ The old sentence named no OWNER — «فرع تأمين قياسي — لا يُصحَّح من هنا» is true and
   * answers the half she was not asking; her question was where a correction DOES come from,
   * and the answer is the clause «managed by the system provider».
   */
  await expect(page.getByTestId("line-admin-standard-note")).toContainText(
    "This is a standard line, managed by the system provider; it is not edited by the office.",
  );

  /*
   * ⛔ AND NO «tell the provider» BUTTON — her ruling records it for the support module and does
   * NOT build it now, so this is a state KEPT rather than a thing removed. ⚠️ Asserted in the
   * same render as the note above, which is the anchor: an absence read off a page that never
   * rendered is vacuous.
   */
  await expect(
    page.getByRole("button", { name: /provider/i }),
  ).toHaveCount(0);
});

test("a collision shows her #29, and never the server's English", async ({
  page,
}) => {
  // "Collides with a standard line" and "this office already added it" are different
  // problems and the API distinguishes them, so its sentence has to reach the reader.
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  const calls = await mockLines(page, [STANDARD, OWN], 409);

  await page.goto("/settings/insurance-lines");
  // The form is in the list's side panel now — the data comes first (195/2).
  await page.getByTestId("line-add").click();
  await page.getByTestId("line-name-en").fill("Motor — comprehensive");
  await page.getByTestId("line-name-ar").fill("تأمين المركبات الشامل");
  await page.getByTestId("line-add-save").click();

  /*
   * ⚠️ THE REQUEST IS ASSERTED BEFORE THE SENTENCE, and its first version did not — which
   * cost a debugging round when the conversion to the side panel left this test failing with
   * «element(s) not found» on the error box. That reads as «the sentence is wrong» when the real
   * question is whether anything was SENT at all. A refusal test whose request is unasserted
   * cannot tell a silent form from a wrong message.
   */
  await expect.poll(() => calls.length).toBe(1);

  /*
   * 🔴 CORRECTED BY OWNER DECISION 172 — THIS ASSERTED THE SERVER'S OWN ENGLISH («already a
   * standard insurance line»). The refusal is a 409, so it now takes her #29.
   *
   * ⚠️ AND #29 IS A STATED JUDGEMENT THAT THE MAP ITSELF RECORDS. A 409 is both «somebody else
   * edited this» (#29) and «that is a duplicate» (#30), and nothing on the wire tells them apart —
   * so `refusalSentence` chooses #29 because it is the one that says what to DO. Here the truth is
   * #30, and the sentence a reader gets is #29. ⚠️ REPORTED: the fix is an error code on the api's
   * conflict refusals, which `field-error.ts` already names as a build rather than a map entry.
   */
  await expect(page.getByTestId("line-admin-error")).toContainText(
    "Someone else edited this record",
  );
});

test("a role without the write codes sees the list read-only and is told why", async ({
  page,
}) => {
  // SALES_RELATIONSHIP_OFFICER holds `insurer.read` and neither write code — measured
  // against the seeded grid. The vocabulary is still readable, which is right: it is
  // what every picker on the platform renders from.
  await mockAuth(page, ["SALES_RELATIONSHIP_OFFICER"]);
  await mockLines(page);

  await page.goto("/settings/insurance-lines");
  // Anchor first: the list rendered for this reader.
  await expect(page.locator('[data-pipeline-row="line-own"]')).toBeVisible();
  await expect(page.getByTestId("line-add-form")).toHaveCount(0);
  await expect(page.getByTestId("line-edit-line-own")).toHaveCount(0);
  await expect(page.getByTestId("line-admin-readonly")).toContainText(
    "insurance-line.create",
  );
});

test("insurance-lines screen has no serious/critical accessibility violations @a11y", async ({
  page,
}) => {
  await mockAuth(page, ["OFFICE_ADMINISTRATOR"]);
  await mockLines(page);

  await page.goto("/settings/insurance-lines");
  await expect(page.locator('[data-pipeline-row="line-own"]')).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
