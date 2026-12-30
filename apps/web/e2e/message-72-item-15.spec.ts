import { expect, test } from '@playwright/test';

import { shot, shotAuth } from './support/shot';
import { expectNone } from './support/anchored';

/**
 * ITEM 15 — THE FOUR SCREENS THAT HELD ZERO ROWS, PHOTOGRAPHED WITH THE ROWS THE SEEDER WRITES.
 *
 * ## ⚠️ WHAT THESE SHOTS ARE, AND WHAT THEY ARE NOT
 *
 * The seeder is the OWNER'S to run — `seed:demo:topup` re-hashes every demo password, which is the
 * one thing the standing rules stop for — so no run of mine can put her rows on her database. What
 * these tests do instead is route each screen's read with rows of EXACTLY the shape
 * `seed-demo-part-d.ts` posts, and photograph the result.
 *
 * ⟶ So the picture answers decision 199's question («does the screen match the board with data on
 * it») and does NOT claim her database has been filled. The step that fills it is in the top-up,
 * and the measurement that says it is empty is the database read recorded in part D's header.
 *
 * ## ⛔ THE FIXTURES ARE NOT A SECOND COPY OF THE SEEDER
 *
 * Each one carries ONE sentence from its group, not all of them: enough to prove the screen
 * renders what it is handed, and too little to drift into a rival definition of what the seeder
 * writes. `check:demo-arabic` is what holds the seeder's own words — all 40 of them, generated.
 */

const API = 'http://localhost:4000';

test.describe('item 15 — the four empty screens, with data', () => {
  test('the asset register renders a classified inventory rather than an empty state', async ({
    page,
  }) => {
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    await page.route(`${API}/information-assets**`, (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            id: 'a1',
            name: 'قاعدة بيانات العملاء',
            assetType: 'customer_data',
            ownerUserId: 'u1',
            ownerName: 'ليلى حدّاد',
            classification: 'HIGHLY_CONFIDENTIAL',
            createdAt: '2026-12-01T09:00:00.000Z',
          },
          {
            id: 'a2',
            name: 'سجلّ وثائق التأمين السارية',
            assetType: 'policy_data',
            ownerUserId: 'u1',
            ownerName: 'ليلى حدّاد',
            classification: 'CONFIDENTIAL',
            createdAt: '2026-12-01T09:00:00.000Z',
          },
          {
            id: 'a3',
            name: 'الربط الإلكتروني مع شركات التأمين',
            assetType: 'integration',
            ownerUserId: 'u1',
            ownerName: 'ليلى حدّاد',
            classification: 'INTERNAL',
            createdAt: '2026-12-01T09:00:00.000Z',
          },
        ],
      }),
    );
    await page.goto('/information-assets');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    const anchor = page.getByText('قاعدة بيانات العملاء');
    await expect(anchor).toBeVisible();
    /*
     * ⚠️ THE CLASSIFICATION IS ASSERTED WORDED RATHER THAN PRESENT. The register's whole subject
     * is which assets are the sensitive ones, and a row rendering `HIGHLY_CONFIDENTIAL` raw is the
     * defect message 70 closed on this screen's own type column — so the ABSENCE of the token is
     * what proves the worded half, anchored on a row from the same render.
     */
    await expectNone(page.getByText('HIGHLY_CONFIDENTIAL'), anchor);
    await expectNone(page.getByText('customer_data'), anchor);

    /*
     * 🔴 THE TWO DEFECTS THE PICTURE FOUND AND NO TEST COULD — owner decision 199.
     *
     * (1) «النوع» APPEARED AS A COLUMN HEADING TWICE, because the row carried
     * `stage: <Badge>{t('iassetColType')}</Badge>` — a column LABEL rendered as a VALUE, the same
     * word on every line, beside the column that already holds the worded type. Asserted as a
     * COUNT of 1 rather than as an absence: the word is a legitimate heading and must stay,
     * exactly once.
     *
     * (2) THE INTRO WAS PRINTED TWICE in one viewport — once under the title and again as the
     * order legend below the table (decision 153 ruling 1).
     *
     * ⚠️ Both are anchored after a positive assertion from the same render, so a page that failed
     * to load cannot satisfy them.
     */
    await expect(page.getByText('النوع', { exact: true })).toHaveCount(1);
    await expect(
      page.getByText(
        'جرد الأصول وفق البند 8.1 من معيار ISO 27001 — كل أصل معلوماتي (مخزن بيانات، أو مستودع مستندات، أو نسخة احتياطية، أو تكامل) مع مالكه وتصنيفه.',
      ),
    ).toHaveCount(1);

  /*
   * ⛔ THE CAPTURE IS GONE AND THE ASSERTIONS ABOVE ARE WHAT LIVE ON.
   *
   * `shot()` refuses to write into a CLOSED message's directory (message 74's own guard): those
   * pictures were read and accepted at the bytes on disk, and re-taking one rewrites evidence
   * nobody asked to change. ⚠️ The guard's own sentence offers two ways out — re-point the
   * capture at the current message, or delete it — and re-pointing would mint a picture for a row
   * of a message that is finished, which `check:message-74` neither expects nor reads.
   */
  });

  test('the BCP/DR chain reads as five plans on file rather than five absences', async ({
    page,
  }) => {
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    const SCENARIOS = [
      { scenario: 'system_outage', rtoHours: 4, rpoHours: 1 },
      { scenario: 'office_site_loss', rtoHours: 48, rpoHours: 24 },
      { scenario: 'cyberattack_ransomware', rtoHours: 24, rpoHours: 4 },
      { scenario: 'key_staff_unavailability', rtoHours: 8, rpoHours: 8 },
      { scenario: 'insurer_service_interruption', rtoHours: 72, rpoHours: 24 },
    ];
    const plans = SCENARIOS.map((s, i) => ({
      id: `p${i}`,
      scenario: s.scenario,
      planDocumentId: null,
      planDocument: null,
      rtoHours: s.rtoHours,
      rpoHours: s.rpoHours,
      /* Two tested, three never — the distinction `isTestOverdue` exists to draw. */
      lastTestedAt: i < 2 ? '2026-11-23T09:00:00.000Z' : null,
      nextTestDueAt: i < 2 ? '2027-11-03T09:00:00.000Z' : null,
    }));
    /*
     * 🔴 THE GLOB IS REGISTERED FIRST AND THE SPECIFIC ROUTE LAST, WHICH IS THE OPPOSITE OF WHAT
     * READS NATURALLY — `page.route` handlers are matched in REVERSE registration order, so the
     * LAST one registered wins.
     *
     * ⚠️ I wrote these the other way round first, with a comment correctly naming the recorded
     * glob-prefix trap («a `**` on `/bcp-dr-plans` SWALLOWS `/bcp-dr-plans/coverage`») and then
     * walking straight into it: the glob registered second took precedence, `/coverage` was
     * answered with the LIST's array, the page read `.map` on rows that are not coverage rows,
     * and the chain rendered nothing. The symptom was a missing test id — which reads exactly
     * like a screen that does not draw a chain.
     */
    await page.route(`${API}/bcp-dr-plans**`, (route) =>
      route.fulfill({ status: 200, json: plans }),
    );
    await page.route(`${API}/bcp-dr-plans/coverage`, (route) =>
      route.fulfill({
        status: 200,
        json: SCENARIOS.map((s, i) => ({
          scenario: s.scenario,
          hasPlan: true,
          plans: [plans[i]],
        })),
      }),
    );
    await page.goto('/bcp-dr-plans');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    /*
     * ⛔ THE ABSENCE IS THE CLAIM. With zero plans every link in that chain reads «no plan on
     * file» — five absences in a row, which is the screen her walk asked to be made a chain. It is
     * anchored on a link from the same render, because a bare count of zero is satisfied by a page
     * that failed to load.
     */
    await expect(page.getByTestId('bcp-scenario-system_outage')).toBeVisible();
    await expectNone(
      page.getByText('لا توجد خطة مسجّلة'),
      page.getByTestId('bcp-scenario-system_outage'),
    );

  });

  test('the knowledge base renders Arabic titles, not the English fallback', async ({
    page,
  }) => {
    await shotAuth(page, ['COMPLIANCE_OFFICER']);
    await page.route(`${API}/knowledge-base-articles**`, (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            id: 'k1',
            title: 'Motor comprehensive: what the cover includes',
            titleAr: 'التأمين الشامل على المركبات: ما الذي تغطّيه الوثيقة',
            category: 'product_knowledge',
            bodyEn: null,
            bodyAr: 'يغطّي التأمين الشامل ضرر مركبة العميل نفسه.',
            publishedAt: '2026-12-01T09:00:00.000Z',
          },
          {
            id: 'k2',
            title: 'Keeping the office licence scope current',
            titleAr: 'تحديث نطاق ترخيص المكتب لدى الجهة الرقابيّة',
            category: 'regulatory_update',
            bodyEn: null,
            bodyAr: 'يُراجَع نطاق الترخيص عند كلّ تجديد.',
            publishedAt: '2026-12-01T09:00:00.000Z',
          },
        ],
      }),
    );
    await page.goto('/knowledge-base');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(
      page.getByText('التأمين الشامل على المركبات: ما الذي تغطّيه الوثيقة'),
    ).toBeVisible();
    /*
     * 🔴 THE ENGLISH TITLE MUST NOT BE ON SCREEN, which is why the seeder writes BOTH.
     * `kbArticleDisplayTitle` falls back ONE WAY, so an article with no Arabic title renders its
     * English one at an Arabic reader — the defect message 70 closed on this screen's own columns,
     * and a seed without `titleAr` would have demonstrated it rather than the fix.
     */
    await expectNone(
      page.getByText('Motor comprehensive: what the cover includes'),
      page.getByText('التأمين الشامل على المركبات: ما الذي تغطّيه الوثيقة'),
    );

  });
});

test.describe('item 16 — decision 198: the overdue column fills with time', () => {
  test('the first ageing bucket carries money once a seeded invoice passes its due date', async ({
    page,
  }) => {
    await shotAuth(page, ['FINANCE_COLLECTIONS_OFFICER']);
    /*
     * 🔴 THIS IS THE STATE DECISION 198 PROMISES, NOT A STATE THE GUARD WAS RELAXED TO REACH.
     *
     * Message 71 item 10 measured that `/client-accounting`'s OVERDUE buckets all read zero and
     * that they cannot be filled through the api: `POST /invoices` refuses a past due date by
     * name and nothing corrects one. The owner ruled «keep the rule; fill with time» — so the
     * demo now seeds invoices due in 1–7 days (`DEMO_DUE_IN_DAYS`) and the first bucket fills on
     * its own within days of a seed.
     *
     * ⟶ What is routed here is a book a few days after that seed: some invoices still `current`,
     * some now in `d1_30`. ⛔ Nothing in the product was changed to produce it, and no figure was
     * written round the guard — the arithmetic on that screen was already correct, which is what
     * item 10 reported rather than fixed.
     */
    await page.route('http://localhost:4000/client-accounting/ageing**', (route) =>
      route.fulfill({
        status: 200,
        json: {
          asOf: '2026-12-20T00:00:00.000Z',
          currency: 'JOD',
          rows: [
            {
              customerId: 'c1',
              customerLegalName: 'شركة الأفق للمقاولات',
              currency: 'JOD',
              outstandingTotal: '4250.000',
              invoiceCount: 2,
              oldestDueDate: '2026-12-14T00:00:00.000Z',
              oldestDaysOverdue: 6,
              current: '1500.000',
              d1_30: '2750.000',
              d31_60: '0.000',
              d61_90: '0.000',
              d90_plus: '0.000',
            },
            {
              customerId: 'c2',
              customerLegalName: 'مؤسسة النهضة التجارية',
              currency: 'JOD',
              outstandingTotal: '1800.000',
              invoiceCount: 1,
              oldestDueDate: '2026-12-18T00:00:00.000Z',
              oldestDaysOverdue: 2,
              current: '0.000',
              d1_30: '1800.000',
              d31_60: '0.000',
              d61_90: '0.000',
              d90_plus: '0.000',
            },
          ],
          totals: {
            outstandingTotal: '6050.000',
            invoiceCount: 3,
            customerCount: 2,
            current: '1500.000',
            d1_30: '4550.000',
            d31_60: '0.000',
            d61_90: '0.000',
            d90_plus: '0.000',
          },
        },
      }),
    );
    await page.goto('/client-accounting');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(page.getByText('شركة الأفق للمقاولات')).toBeVisible();
    /*
     * ⚠️ THE CLAIM IS THAT THE FIRST OVERDUE BUCKET CARRIES MONEY, which is the half message 71
     * reported as unreachable. Anchored on a row from the same render, so a page that failed to
     * load cannot satisfy it.
     */
    await expect(page.getByText('4,550.000').first()).toBeVisible();

  });
});

test.describe('item 17 — the MFA tab does not open onto one word', () => {
  test('an enrolled reader is told what their state means and what to do next', async ({
    page,
  }) => {
    /*
     * 🔴 THE EMPTY PANE, WHICH ONLY LOOKING AT THE SCREEN FOUND. Every block in that tab is
     * `user.mfaEnabled ? null : …` — the QR, the manual key, the code box, the enrol button — so
     * a reader who had already paired an authenticator opened the tab and met «مُفعَّلة» and
     * nothing else. A tab that opens onto nothing is decision 170's defect and the frontend
     * directive's four-states rule, and no assertion on that screen could see it: every control
     * it looks for is correctly absent.
     */
    /* ⚠️ `shotUser` already carries `mfaEnabled: true`, which is why this is the DEFAULT reader's
       experience rather than an edge case — every shot in this message was taken by an enrolled
       reader, and that tab was one word in all of them. */
    await shotAuth(page, ['SALES_RELATIONSHIP_OFFICER']);
    await page.goto('/settings/security');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);

    await expect(page.getByTestId('security-mfa')).toBeVisible();
    await expect(
      page.getByText(
        'حسابك محميّ بتطبيق مصادقة. إن غيّرت جهازك أو فقدته، راجع مسؤول النظام لإعادة التسجيل — لا يمكن تغيير التطبيق من هنا.',
      ),
    ).toBeVisible();
    /*
     * ⛔ AND THE ENROLMENT CONTROLS STAY ABSENT, which is the half that stops this being fixed by
     * showing an enrolled reader a QR code for an authenticator they already have.
     */
    await expectNone(
      page.getByAltText('رمز الاستجابة السريعة لتسجيل المصادقة'),
      page.getByTestId('security-mfa'),
    );

  });
});
