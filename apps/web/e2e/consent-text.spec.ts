import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';

/**
 * 🔴 OWNER DECISIONS 189 AND 173 §و — THE OFFICE WRITES ITS OWN CONSENT TEXT, AND THE CAPTURE
 * SHOWS IT.
 *
 * «نصّ الموافقة يكتبه كل مكتب ويعدّله بأقسامه … لا نصّ ثابت في النظام.»
 *
 * ## WHAT ONLY A BROWSER TEST CAN PROVE HERE
 *
 * The api proves the version is resolved rather than typed, that a publish is always an insert, and
 * that a capture with no published text refuses. What a reader SEES is this file's subject:
 *
 *   * the two boxes arrive UNTICKED and neither is required — a pre-ticked box is not consent;
 *   * her note sits under box 1 and the withdrawal line under both;
 *   * the channel starts with NOTHING chosen, so the record control is inert;
 *   * with no published text the screen says so and the controls stay inert;
 *   * and the editor does not exist for a reader without her ruling 4's code.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'dpo@ibms.test',
  fullName: 'Data Protection Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  /** Her row 17's slot — the OFFICE's own name, which is the answer she chose («ب»). */
  organizationName: { en: 'Nasser Insurance Office', ar: 'مكتب ناصر للتأمينات' },
};

/**
 * ⚠️ AUTH BY EXPLICIT CODES, because her ruling 4's code is held by NO seeded role — measured, 522
 * grants across twelve roles and not one of them carries `consent-text.publish`. So no role name
 * can express «may write the consent text», exactly as `provider-offices.spec.ts` records for the
 * platform codes.
 */
async function mockAuth(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles: ['DATA_PROTECTION_OFFICER'],
        roleNames: [{ ar: 'مسؤول حماية البيانات', en: 'DPO' }],
        permissions,
      },
    }),
  );
}

const VERSION = {
  id: 'ctv-3',
  versionNumber: 3,
  purposeAr: 'لتقديم خدمات الوساطة التأمينية',
  purposeEn: 'To provide insurance brokerage services',
  dataCategoriesAr: 'الاسم · الرقم الوطني',
  dataCategoriesEn: 'Name, national ID',
  sharingPartiesAr: 'شركات التأمين المرشَّحة',
  /*
   * ⚠️ NULL ON PURPOSE — the one section with no English. It proves the «no English written» branch
   * renders for that section ALONE while the other two render their English, which a fixture with
   * all three absent could not distinguish from a screen that ignores the English entirely.
   */
  sharingPartiesEn: null,
  publishedAt: '2026-12-01T00:00:00.000Z',
  publishedByNameShown: 'سارة الحمود',
};

async function mockText(page: Page, body: unknown) {
  await page.route('http://localhost:4000/consent-text', (route) =>
    route.fulfill({ status: 200, json: body }),
  );
}

test('decision 189 — the office with no published text is told so, and cannot publish without the code', async ({
  page,
}) => {
  /*
   * THE DAY-ONE STATE OF EVERY OFFICE, and the two halves are separate facts: her rulings 28/29
   * word the absence, and her ruling 4 puts the control behind a code no role holds.
   */
  await mockAuth(page, permissionsForRoles(['DATA_PROTECTION_OFFICER']));
  await mockText(page, { inForce: null, series: [] });

  await page.goto('/consent-text');
  await expect(
    page.getByRole('heading', { name: 'Consent text' }),
  ).toBeVisible();
  await expect(page.locator('[data-consent-text-none]')).toBeVisible();
  // ⛔ AND NO EDITOR — the reader holds `consent.manage` and not `consent-text.publish`.
  await expect(page.locator('[data-consent-text-editor]')).toHaveCount(0);
});

test('decision 189 ruling 4 — a holder of the publish code gets the editor, with her three sections', async ({
  page,
}) => {
  await mockAuth(page, [
    ...permissionsForRoles(['DATA_PROTECTION_OFFICER']),
    'consent-text.publish',
  ]);
  await mockText(page, { inForce: null, series: [] });

  await page.goto('/consent-text');
  const editor = page.locator('[data-consent-text-editor]');
  await expect(editor).toBeVisible();

  /*
   * HER RULING 3's THREE SECTIONS, each with an Arabic field and an English one. ⛔ Asserted as a
   * COUNT of six fields: a screen offering two sections would satisfy «the purpose field exists»
   * and lose «الجهات التي قد تُشارَك معها», which the migration's header names as the section a
   * hurried author omits.
   */
  await expect(page.locator('[data-consent-text-field]')).toHaveCount(6);
  for (const field of [
    'purposeAr',
    'purposeEn',
    'dataCategoriesAr',
    'dataCategoriesEn',
    'sharingPartiesAr',
    'sharingPartiesEn',
  ]) {
    await expect(
      page.locator(`[data-consent-text-field="${field}"]`),
    ).toHaveCount(1);
  }

  /*
   * ⛔ AND THE PUBLISH CONTROL IS INERT UNTIL ALL THREE ARABIC SECTIONS SAY SOMETHING — the
   * database CHECK says the same thing one layer down, and a screen that let the press happen would
   * surface a constraint violation rather than telling the author what is missing.
   */
  await expect(
    page.getByRole('button', { name: 'Publish a new version' }),
  ).toBeDisabled();
});

test('🔴 decision 173 §و — two UNTICKED boxes, her note under the first, and the withdrawal line under both', async ({
  page,
}) => {
  /*
   * The privacy standard's §6.3 as she read it: consent is «بإجراء إيجابي واضح … مربّع غير محدَّد
   * مسبقاً», and «لا تجميع: موافقة العقد لا تُدمَج مع موافقة التسويق في مربّع واحد».
   */
  await mockAuth(page, permissionsForRoles(['DATA_PROTECTION_OFFICER']));
  await mockText(page, { inForce: VERSION, series: [VERSION] });
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto('/consent');
  // The capture form lives in the row panel since message 70 §5, so reaching it starts by
  // opening it — the register is what the screen shows first now.
  await page.getByTestId('consent-new').click();

  const processing = page.locator('[data-consent-box="processing"]');
  const marketing = page.locator('[data-consent-box="marketing"]');
  // TWO boxes, and exactly two.
  await expect(page.locator('[data-consent-box]')).toHaveCount(2);
  // ⛔ BOTH UNTICKED. This is the assertion the standard turns on.
  await expect(processing).not.toBeChecked();
  await expect(marketing).not.toBeChecked();
  // ⛔ AND NEITHER IS REQUIRED — a required marketing box IS the bundling she forbids.
  await expect(processing).not.toHaveAttribute('required', /.*/);
  await expect(marketing).not.toHaveAttribute('required', /.*/);

  // HER ROW 24, under box 1, and her row 26 under both.
  await expect(page.locator('[data-consent-box-note]')).toContainText(
    'entirely separate from any marketing consent',
  );
  await expect(page.locator('[data-consent-withdrawal-note]')).toContainText(
    'PRIV-FRM-05',
  );

  // HER ROW 17's SLOT IS THE OFFICE'S OWN NAME — her answer «ب».
  await expect(page.locator('[data-consent-boxes]')).toContainText(
    'Nasser Insurance Office',
  );
});

test('🔴 decision 173 row 27 — the channel starts unchosen and the record control is inert until it is pressed', async ({
  page,
}) => {
  /*
   * «القناة بكبسة» as a positive act: there is no safe default for how a consent was obtained, and
   * guessing «حضورياً» for a telephone sale would put a false statement into the one record that
   * exists to prove it.
   */
  await mockAuth(page, permissionsForRoles(['DATA_PROTECTION_OFFICER']));
  await mockText(page, { inForce: VERSION, series: [VERSION] });
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto('/consent');
  // The capture form lives in the row panel since message 70 §5, so reaching it starts by
  // opening it — the register is what the screen shows first now.
  await page.getByTestId('consent-new').click();

  // THREE channels, and exactly three — decision 154 ratified three and there is no «other».
  await expect(page.locator('[data-consent-channel-option]')).toHaveCount(3);
  for (const value of ['IN_PERSON', 'PHONE', 'SIGNED_FORM']) {
    await expect(
      page.locator(`[data-consent-channel-option="${value}"]`),
    ).not.toBeChecked();
  }

  // ⚠️ SCOPED TO THE PANEL since message 70 §5: «Record decision» names both the header
  // control that OPENS this form and the submit inside it, so a page-wide locator is
  // ambiguous in strict mode. The act has one name, and that is right.
  const record = page
    .getByTestId('consent-panel')
    .getByRole('button', { name: 'Record decision' });
  await expect(record).toBeDisabled();
  await page.locator('[data-consent-channel-option="PHONE"]').check();
  /*
   * 🔴 AND A CHANNEL ALONE IS NOT ENOUGH SINCE WALK FINDING L5 — message 77's row 25.
   *
   * «An untouched box is not an answer»: `grantProcessing` starts `false`, so pressing «record»
   * with only a channel chosen would file a consent whose processing half nobody ticked. ⚠️ This
   * test asserted the old guard and is now the stronger claim — the button waits for BOTH.
   *
   * ⛔ The DECLINE button is deliberately NOT gated the same way: a customer who refuses is a
   * fact an office must be able to file, and the screen's own comment says so.
   */
  await expect(record).toBeDisabled();
  await page.locator('[data-consent-box="processing"]').check();
  await expect(record).toBeEnabled();
});

test('decision 189 — the shown text names its version, and says when a section has no English', async ({
  page,
}) => {
  /*
   * TWO FACTS IN ONE TEST because they are one design: the reader is shown the office's own words
   * AND told which version they are, so the consent about to be recorded and the text on screen
   * carry the same number.
   *
   * ⛔ AND AN ENGLISH READER WITH NO ENGLISH SECTION IS TOLD SO rather than shown the Arabic
   * silently — a consent text read in a script the customer does not have is not consent at all.
   */
  await mockAuth(page, permissionsForRoles(['DATA_PROTECTION_OFFICER']));
  await mockText(page, { inForce: VERSION, series: [VERSION] });
  await page.route('http://localhost:4000/consent-records**', (route) =>
    route.fulfill({ status: 200, json: [] }),
  );

  await page.goto('/consent');
  // The capture form lives in the row panel since message 70 §5, so reaching it starts by
  // opening it — the register is what the screen shows first now.
  await page.getByTestId('consent-new').click();

  const shown = page.locator('[data-consent-text-shown]');
  await expect(shown).toBeVisible();
  // The version, who published it and when — all three, because all three are what makes it
  // citable later.
  await expect(page.locator('[data-consent-text-version]')).toContainText('3');
  await expect(page.locator('[data-consent-text-version]')).toContainText(
    'سارة الحمود',
  );
  // The two sections that HAVE English render it.
  await expect(shown).toContainText('To provide insurance brokerage services');
  await expect(shown).toContainText('Name, national ID');
  // ⛔ And exactly ONE section reports a missing English half — the fixture's third.
  await expect(
    page.locator('[data-consent-text-english-missing]'),
  ).toHaveCount(1);
  await expect(
    page.locator('[data-consent-text-english-missing]'),
  ).toContainText('No English text has been written');
  // ⚠️ AND THE ARABIC IS STILL THERE for that section, so an officer sitting with the customer can
  // read it out — hiding it would make the office unable to take the consent at all.
  await expect(shown).toContainText('شركات التأمين المرشَّحة');
});
