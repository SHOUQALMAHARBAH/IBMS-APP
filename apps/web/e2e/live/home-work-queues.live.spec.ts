import { expect, test } from '@playwright/test';
import {
  LIVE_ORG_SLUG_B,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { anchoredAttributes, anchoredCount } from '../support/anchored';

/**
 * 🔴 ACT e2e — WALK FINDINGS P1 AND F1. Two officers whose home screen had nothing on it.
 *
 * What the coordinator read on 22 December, on her own database:
 *
 *   > **P1** — الرئيسية «لا شيء ينتظرك الآن» وفي المكتب فرص مؤكَّدة الاحتياج تنتظر طلب عرض
 *   > وطلبات عروض بلا ردّ. قائمة شغله فارغة.
 *   >
 *   > **F1** — الرئيسية: «شكاوى لم تُغلق» و«طلبات بيانات» فقط، و«ابدأ جديد: شكوى». لا شيء ماليّ:
 *   > لا فواتير تنتظر قبضاً، ولا توريد مستحقّ، ولا فروق تسوية.
 *
 * ## ⚠️ THE TWO CAUSES ARE DIFFERENT, AND ONLY ONE OF THEM IS A MISSING SOURCE
 *
 * **P1 is a SCOPE defect.** Measured on the walk database: `demo.placement` owns ZERO customers —
 * the same cause as walk finding K2 — while `/rfqs`, `/opportunities` and `/needs-assessments` each
 * serve him the whole office, because all three ask `canReadAllCustomerFileOwners` and he holds
 * `customer-file.all-owners.read`. ⟶ The home row counted his own customers' records and the screen
 * it links to listed the office's, which is the exact mismatch `home.config.ts` warns about in its
 * own words. ⛔ Fixed by asking the SAME question the screen asks, not by widening anything.
 *
 * **F1 is a MISSING-SOURCE defect.** He holds both receivables codes, so `collection_overdue` was
 * offered to him — and it counts ZERO on a seeded database, because nothing is past its due date.
 * One money source, reading zero on a healthy book, on the home screen of the one officer whose
 * whole job is money.
 *
 * ## ⛔ WHY THIS SPEC CREATES ITS OWN WORK RATHER THAN TRUSTING THE SEED
 *
 * Decision 206: a capture or an act e2e runs against the REAL api on a from-empty + seed + top-up
 * database, signed in as the role the row names. ⚠️ And the seed's own figures, measured, are not
 * enough for every row here — `premium_collected_not_remitted` reads 0 because every seeded receipt
 * already has its remittance. ⟶ So each half FIRST asserts that the work exists, and reports a
 * missing precondition as a missing precondition rather than as a passing assertion about an empty
 * screen. A row that cannot be observed is named, not skipped silently.
 */

/**
 * Every work row the home screen is currently drawing, by its own id.
 *
 * ⚠️ `anchoredAttributes` RATHER THAN A LOOP OVER `nth(i)` — the repository's own rule: a bare
 * enumeration passes on its FIRST POLL against a tree that has not rendered, and reports an empty
 * queue as «no rows» rather than as «not yet». The anchor is the queue itself.
 *
 * ⚠️ AND `data-queue-row` WAS ALREADY THERE — I ADDED A SECOND ONE AND BROKE A SIBLING SPEC.
 * `WorkQueue` has carried it on the row's own `<a>`/`<div>` since walk finding S3; I put another on
 * the enclosing `<li>`, and `home-items.live.spec.ts`'s S3 test died with *«strict mode violation:
 * locator('[data-queue-row="bell-legal_value_changed"]') resolved to 2 elements»*. ⟶ The attribute
 * this helper reads is the ORIGINAL one and `WorkQueue` is byte-identical to before. **Read the
 * component before adding a hook to it**: the hook this spec needed already existed, and the test
 * that caught the duplicate was one testing something else entirely.
 */
async function workKinds(page: import('@playwright/test').Page) {
  const queue = page.locator('[data-home-queue="true"]');
  await expect(queue).toBeVisible({ timeout: 20_000 });
  const rows = queue.locator('[data-queue-row]');
  const values = await anchoredAttributes(rows, 'data-queue-row', queue);
  return values.filter((v): v is string => v !== null);
}

test.describe('live — a placement officer and a finance officer have work on home', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('🔴 P1 — the placement officer’s queue is not empty while his office holds his work', async ({
    page,
  }) => {
    /*
     * 🔴 OFFICE B, AND THE REASON IS A SEED FACT RATHER THAN A PRODUCT ONE — SAID OUT LOUD.
     *
     * The demo seeder's halted-chain plan promises TWO opportunities per office sitting at
     * `NEEDS_CONFIRMED` with no quote request. ⚠️ MEASURED on the walk database after a from-empty
     * build, the seed and the top-up: **office B has exactly two and office A has none** — office
     * A's fifteen full pipelines carried every chain through to `PLACEMENT` and its halt loop
     * produced nothing. ⟶ So the state walk finding P1 is about exists in office B alone today.
     *
     * ⛔ THIS IS NOT THE FIX STANDING IN FOR ITSELF. The scope repair — the home row asking the
     * same owner question `/rfqs`, `/opportunities` and `/needs-assessments` ask — is what makes
     * the row visible to an officer who owns no customers, and it is proved wherever the data is.
     * What office A is missing is DATA, and that is message 77 part 3's own subject.
     */
    await signInLive(page, 'placement', { orgSlug: LIVE_ORG_SLUG_B });
    await page.goto('/');
    await settleLive(page);

    const kinds = await workKinds(page);

    /*
     * 🔴 THE ASSERTION THE WALK ASKS FOR, and it is about the queue rather than about one row: his
     * complaint is «قائمة شغله فارغة». ⛔ Not an assertion that a PARTICULAR kind is present —
     * which seeded row happens to exist is the seeder's business and changes; that the officer who
     * places business is shown some of it is the product's.
     */
    expect(
      kinds.length,
      'the placement officer’s work queue is empty — P1 is not fixed',
    ).toBeGreaterThan(0);

    /*
     * ⚠️ AND AT LEAST ONE OF THEM IS PLACEMENT WORK. A queue carrying only `complaint_open` would
     * satisfy the count above and be the same defect wearing a number: his home would still be
     * somebody else's work.
     */
    const placementWork = [
      'opportunity_awaiting_rfq',
      'rfq_awaiting_insurer',
      'quotation_awaiting_comparison',
      'needs_assessment_draft',
      'policy_awaiting_check',
    ];
    expect(
      kinds.filter((k) => placementWork.includes(k)),
      `his queue carries ${JSON.stringify(kinds)} and none of it is placement work`,
    ).not.toHaveLength(0);

    /* ⛔ AND «لا شيء ينتظرك الآن» IS NOT ON THE SCREEN — the sentence he actually read. */
    await expect(page.locator('main')).not.toContainText('لا شيء ينتظرك الآن');
  });

  test('🔴 F1 — the finance officer’s home carries money, not only complaints', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await page.goto('/');
    await settleLive(page);

    const kinds = await workKinds(page);

    /*
     * 🔴 THE FOUR MONEY ROWS, and the assertion is that his queue holds at least one of them. ⛔
     * Not all four: `premium_collected_not_remitted` reads 0 on a seeded database (8 receipts, 8
     * remittances, none unmatched) and an empty source is OMITTED rather than shown as zero, which
     * is this product's own rule and not a defect to assert against.
     */
    const money = [
      'invoice_awaiting_collection',
      'collection_overdue',
      'reconciliation_exception_open',
      'premium_collected_not_remitted',
    ];
    expect(
      kinds.filter((k) => money.includes(k)),
      `the finance officer’s queue is ${JSON.stringify(kinds)} — F1’s «لا شيء ماليّ» stands`,
    ).not.toHaveLength(0);

    /*
     * ⚠️ AND THE ROW HE WAS SHOWN BEFORE IS STILL THERE. F1 is «nothing financial», not «the wrong
     * things are there» — a fix that replaced his complaints with invoices would answer a
     * complaint nobody made and lose work he does.
     */
    expect(
      kinds,
      'his complaints row disappeared, which F1 did not ask for',
    ).toContain('complaint_open');
  });

  test('⛔ F1 — the two receivables rows never show the same invoice twice', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await page.goto('/');
    await settleLive(page);

    const queue = page.locator('[data-home-queue="true"]');
    await expect(queue).toBeVisible({ timeout: 20_000 });

    /*
     * 🔴 «فواتير تنتظر القبض» AND «فواتير تأخّر موعد سدادها» ARE A PARTITION, and the screen is
     * where a reader would see them disagree: two rows that each claim the same four invoices reads
     * as eight invoices to chase. ⟶ Asserted here as the two SENTENCES being distinguishable, with
     * the arithmetic proved against the real database in `apps/api/test/home.e2e-spec.ts`.
     *
     * ⛔ The Arabic is deliberately checked rather than the kind: a reader cannot tell two rows
     * apart by a machine key, and «فواتير» twice with no distinguishing words would be the defect
     * even with the counts correct.
     */
    const awaiting = queue.getByText('فواتير تنتظر القبض');
    const late = queue.getByText('فواتير تأخّر موعد سدادها');
    const nAwaiting = await anchoredCount(awaiting, queue);
    const nLate = await anchoredCount(late, queue);

    expect(
      nAwaiting + nLate,
      'neither receivables row is on the screen, so nothing is being distinguished',
    ).toBeGreaterThan(0);

    /* ⚠️ NEITHER SENTENCE APPEARS TWICE — decision 153 ruling 1's two-copies rule, which is also
       how a double-counted row would most likely look. */
    expect(nAwaiting).toBeLessThanOrEqual(1);
    expect(nLate).toBeLessThanOrEqual(1);
  });
});
