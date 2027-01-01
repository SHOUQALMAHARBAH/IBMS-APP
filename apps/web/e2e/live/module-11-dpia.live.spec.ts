import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DPIA_SECTIONS } from '../../lib/pdpl/dpia-draft';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { expectNone, shellPiecesOutsideWindow } from '../support/anchored';
import { getJson } from '../support/broker-relations-live';
import { DPIA_OFFICIAL_FORM } from '../support/dpia-official-form';
import {
  LIVE_ORG_SLUG_C,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';

/*
 * MODULE 11 — the impact assessment on the official form (item 9), the two notices of a breach
 * (item 10), and the two registers that could be read and not corrected (item 14), on the real api.
 * ⛔ Nothing here intercepts a request. One act per numbered item, and one that takes the pictures.
 */

const OUT = path.resolve(__dirname, '../../../../docs/screens/module-11');
const PICTURES = process.env.MODULE_11_PICTURES === '1';
const TALLEST_PICTURE = 3600;
// Nine digits: these words reach a list and free texts, where a base-36 stamp can spell a word.
const STAMP = String(Date.now()).slice(-9);
const SUBJECT = `أرشفة تقارير طبية ${STAMP}`;
const INCIDENT = `كشف أُرسل إلى عنوان خاطئ ${STAMP}`;

const ar = (key: TranslationKey) => translate('AR', key);
const tab = (page: Page, key: TranslationKey) =>
  page
    .locator('[data-record-tabs]')
    .getByRole('tab', { name: ar(key), exact: true });
const box = (page: Page, name: string) => page.getByTestId(`dpia-box-${name}`);

async function saveSection(page: Page): Promise<void> {
  await page.getByTestId('dpia-save').click();
  await expect(page.getByText(ar('m11dDpiaSaved'))).toBeVisible();
}

/** What a `datetime-local` box takes, in this page's own time zone. */
const hoursAgo = (page: Page, hours: number) =>
  page.evaluate((h) => {
    const at = new Date(Date.now() - h * 3_600_000);
    return new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  }, hours);

async function shoot(page: Page, name: string, width: number): Promise<void> {
  await settleLive(page);
  // A panel and a tab's underline move for 320 ms.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      // One that never ends is a mark that pulses, not a panel on its way in.
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
      .every((a) => a.playState !== 'running'),
  );
  const [overflow, tall] = await page.evaluate(() => [
    document.documentElement.scrollWidth - window.innerWidth,
    document.documentElement.scrollHeight,
  ]);
  expect(overflow, `«${name}» at ${width}`).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (!PICTURES) return;
  await page.screenshot({
    path: path.join(OUT, `${name}-${width}.jpg`),
    type: 'jpeg',
    quality: 60,
    fullPage: true,
    ...(tall > TALLEST_PICTURE
      ? { clip: { x: 0, y: 0, width, height: TALLEST_PICTURE } }
      : {}),
  });
}

test.describe('live — module 11: the official assessment, the breach clocks, two registers corrected', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  let assessmentId = '';

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 9 — the official form is filled section by section, left and come back to, and closed for signature', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/dpia-assessments');
    await page.getByTestId('dpia-new').click();
    await page.getByTestId('dpia-new-subject').fill(SUBJECT);
    await page.getByTestId('dpia-start').click();
    await expect(page).toHaveURL(/\/dpia-assessments\/[0-9a-f-]{36}$/);
    assessmentId = page.url().split('/').pop()!;
    await settleLive(page);

    // The form's own title and guidance stand on the screen, word for word.
    await tab(page, 'm11dTabNeed').click();
    await expect(page.locator('[data-official-form]')).toContainText(
      DPIA_OFFICIAL_FORM.need.heading,
    );

    // Closed with sections still empty: refused, and each empty one is one press away.
    await page.getByTestId('dpia-close').click();
    const closing = page.getByTestId('dpia-close-panel');
    await expect(closing).toContainText(ar('m11dDpiaCloseMissing'));
    await closing.locator('[data-dpia-go-to="need"]').click();

    await box(page, 'need').fill('نصّ تجريبي: تقارير طبية لملفات التأمين.');
    await saveSection(page);
    for (const [key, boxes] of [
      [
        'm11dTabParties',
        [
          'controllerPhones',
          'controllerEmail',
          'officerName',
          'officerPhones',
          'officerEmail',
        ],
      ],
      [
        'm11dTabProcessing',
        [
          'processingNature',
          'processingScope',
          'processingContext',
          'processingPurposes',
        ],
      ],
      ['m11dTabConsultation', ['consultation']],
      ['m11dTabCompliance', ['complianceProcedures']],
    ] as const) {
      await tab(page, key).click();
      for (const name of boxes) {
        await box(page, name).fill(
          name.endsWith('Phones')
            ? '+962 6 000 0003'
            : name.endsWith('Email')
              ? 'privacy@demo.ibms.internal'
              : `نصّ تجريبي ${STAMP}`,
        );
      }
      await saveSection(page);
    }

    await tab(page, 'm11dTabRisks').click();
    await page.getByTestId('dpia-add-row').click();
    await page
      .getByTestId('dpia-risk-0-description')
      .fill('اطلاع من لا يعمل على الملف');
    await page.getByTestId('dpia-risk-0-likelihood').selectOption('POSSIBLE');
    await page.getByTestId('dpia-risk-0-severity').selectOption('MAJOR');
    await page.getByTestId('dpia-risk-0-result').selectOption('MEDIUM');
    await saveSection(page);

    await tab(page, 'm11dTabMeasures').click();
    await page.getByTestId('dpia-add-row').click();
    await page
      .getByTestId('dpia-measure-0-riskNature')
      .fill('اطلاع من لا يعمل على الملف');
    await page
      .getByTestId('dpia-measure-0-measures')
      .fill('صلاحية منفصلة للفتح');
    await page.getByTestId('dpia-measure-0-effect').selectOption('REDUCED');
    await page.getByTestId('dpia-measure-0-residualRisk').selectOption('LOW');
    await page.getByTestId('dpia-measure-0-approved').selectOption('YES');
    await saveSection(page);

    // Leave through the menu, come back through the list: everything is there.
    await throughTheRail(page, '/dpia-screenings');
    await throughTheRail(page, '/dpia-assessments');
    await page.getByTestId('dpia-search-box').fill(SUBJECT);
    await page.getByTestId('dpia-search-submit').click();
    await page.getByRole('link', { name: SUBJECT }).click();
    await settleLive(page);
    await tab(page, 'm11dTabConsultation').click();
    await expect(box(page, 'consultation')).toHaveValue(`نصّ تجريبي ${STAMP}`);
    await tab(page, 'm11dTabMeasures').click();
    await expect(page.getByTestId('dpia-measure-0-effect')).toHaveValue(
      'REDUCED',
    );

    await page.getByTestId('dpia-close').click();
    await page.getByTestId('dpia-close-confirm').click();
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageSigning'),
    );
    await tab(page, 'm11dTabNeed').click();
    await expectNone(box(page, 'need'), page.locator('[data-official-form]'));

    /*
     * OWNER DECISION 242/5 — the officer's row is the officer's. This office records an officer from
     * OUTSIDE it, so the row is in nobody's list: the paper he signed is uploaded for him, and the
     * record says who uploaded it and when.
     */
    await tab(page, 'm11dTabSignatures').click();
    const officerRow = page.locator('[data-dpia-officer-row]');
    await expect(officerRow).toHaveAttribute(
      'data-dpia-officer-row',
      'outside',
    );
    await page.getByTestId('dpia-officer-paper').click();
    await page.getByTestId('dpia-officer-paper-file').setInputFiles({
      name: `توصية-المراقب-${STAMP}.pdf`,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n% نموذج تجريبي (وهمي)\n%%EOF\n', 'utf8'),
    });
    await expect(page.getByTestId('dpia-officer-paper-file-name')).toHaveText(
      `توصية-المراقب-${STAMP}.pdf`,
    );
    await page
      .getByTestId('dpia-officer-paper-summary')
      .fill('يُعتمد بالتدابير المكتوبة.');
    await page.getByTestId('dpia-officer-paper-save').click();
    await expect(page.getByTestId('dpia-officer-paper-panel')).toBeHidden();
    await expect(
      page.locator('[data-form-row="OFFICER_RECOMMENDATION"]'),
    ).toContainText('يُعتمد بالتدابير المكتوبة.');
    await expect(officerRow).toHaveAttribute(
      'data-dpia-officer-row',
      'on-paper',
    );
    await expect(page.getByTestId('dpia-officer-paper-open')).toBeVisible();

    // Uploading his paper was not the uploader's own signature: he signs one row of his own, where
    // the officer's is not offered; the office kept the duties apart, so a second one is refused.
    await page.getByTestId('dpia-sign').click();
    await expect(page.getByTestId('dpia-sign-row')).toBeVisible();
    await expectNone(
      page
        .getByTestId('dpia-sign-row')
        .locator('option[value="OFFICER_RECOMMENDATION"]'),
      page.getByTestId('dpia-sign-panel'),
    );
    await page
      .getByTestId('dpia-sign-row')
      .selectOption('RESIDUAL_RISKS_APPROVED');
    await page.getByTestId('dpia-sign-job').fill('مراقب حماية البيانات');
    await page.getByTestId('dpia-sign-confirm').click();
    await expect(page.getByTestId('dpia-sign-panel')).toBeHidden();
    await page.getByTestId('dpia-sign').click();
    await expect(page.getByTestId('dpia-sign-refused')).toBeVisible();
  });

  test('item 9 — a second person signs his row, and the form prints', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await page.goto(`/dpia-assessments/${assessmentId}`);
    await settleLive(page);
    await tab(page, 'm11dTabSignatures').click();
    await page.getByTestId('dpia-sign').click();
    await page.getByTestId('dpia-sign-row').selectOption('MEASURES_APPROVED');
    await page.getByTestId('dpia-sign-job').fill('مدير المكتب');
    await page.getByTestId('dpia-sign-confirm').click();
    await expect(page.getByTestId('dpia-sign-panel')).toBeHidden();
    await expect(
      page.locator('[data-form-row="MEASURES_APPROVED"]'),
    ).toContainText('مدير المكتب');

    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('dpia-print').click(),
    ]);
    expect(file.suggestedFilename()).toBe(`${SUBJECT}.pdf`);
    expect(
      readFileSync(await file.path())
        .subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');
  });

  test('item 9 — one person signs a second row only in the office that declared combined duties, and the record says so', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_C });
    await throughTheRail(page, '/dpia-assessments');
    await page.getByTestId('pipeline-stage-SIGNING').click();
    await page
      .getByRole('link', { name: 'أرشفة صور هويات العملاء (تجريبي)' })
      .first()
      .click();
    await settleLive(page);
    await tab(page, 'm11dTabSignatures').click();
    // The seed left him two rows signed, the second with the reason he wrote. (Owner decision
    // 242/5: this office records no officer, so the officer's row is nobody's to sign.)
    const facts = page.locator('[data-dpia-signature-facts]');
    await expect(facts).toContainText('المكتب من شخص واحد يجمع المهمتين');
    // …and it stands outside the form, which has no word for it.
    await expectNone(
      page
        .locator('[data-official-form]')
        .getByText('المكتب من شخص واحد يجمع المهمتين'),
      facts,
    );
  });

  test('item 10 — a breach has its hour of discovery, its two periods, and each notice with its time, channel and text', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/incidents');
    await page.getByTestId('incident-new').click();
    await page.locator('input[name="title"]').fill(INCIDENT);
    await page
      .locator('input[name="description"]')
      .fill('مثال تجريبي: كشف فيه أسماء وصل إلى شخص خارج المكتب.');
    // Thirty hours ago: the period of the people has passed, the one of the Unit has not.
    await page
      .getByTestId('incident-discovered-at')
      .fill(await hoursAgo(page, 30));
    await page
      .locator('form')
      .filter({ has: page.getByTestId('incident-discovered-at') })
      .locator('button[type="submit"]')
      .click();
    await expect(
      page.locator('input[name="title"]'),
      'the report was saved and its form closed',
    ).toHaveCount(0);

    const { body } = await getJson<{ id: string; title: string }[]>(
      'dpo',
      '/incidents',
    );
    const id = body.find((row) => row.title === INCIDENT)?.id ?? '';
    expect(id, 'the incident reported through the screen').not.toBe('');
    await page.goto(`/incidents?incident=${id}`);
    const part = page.getByTestId(`breach-${id}`);
    await expect(part).toBeVisible();
    const clock = (key: 'people' | 'unit') =>
      part.locator(`[data-breach-clock="${key}"]`);
    // Nobody has said yet whether serious harm is likely, and silence is not «no»: both periods show.
    await expect(clock('people')).toHaveAttribute('data-standing', 'OVERDUE');
    await expect(clock('unit')).toHaveAttribute('data-standing', 'OPEN');

    await page.getByTestId('breach-harm-likely').selectOption('yes');
    await page
      .getByTestId('breach-harm-reason')
      .fill('الأسماء والأرقام الوطنية وصلت إلى شخص غريب.');
    await page.getByTestId('breach-harm-save').click();
    await expect(clock('people')).toHaveAttribute('data-standing', 'OVERDUE');
    await expect(clock('unit')).toHaveAttribute('data-standing', 'OPEN');

    for (const [party, standing, key] of [
      ['PEOPLE_CONCERNED', 'GIVEN_LATE', 'people'],
      ['DATA_PROTECTION_UNIT', 'GIVEN_IN_TIME', 'unit'],
    ] as const) {
      await page.getByTestId('breach-notice-party').selectOption(party);
      await page.getByTestId('breach-notice-at').fill(await hoursAgo(page, 1));
      await page.getByTestId('breach-notice-channel').fill('كتاب رسمي');
      await page
        .getByTestId('breach-notice-text')
        .fill(`نصّ الإبلاغ التجريبي ${STAMP}`);
      await page.getByTestId('breach-notice-save').click();
      // Late is said and never blocked.
      await expect(clock(key)).toHaveAttribute('data-standing', standing);
      await expect(
        part.locator(`[data-breach-notice="${party}"]`),
      ).toContainText(`نصّ الإبلاغ التجريبي ${STAMP}`);
    }
    await expect(
      part.locator('[data-regulator-told="Personal_Data_Protection_Unit"]'),
    ).toBeVisible();
    await expectNone(
      page.getByText('مجلس حماية البيانات'),
      part.locator('[data-regulator-told]').first(),
    );
  });

  test('item 14 — an entry of the processing register is corrected, and the correction is there after leaving', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/ropa-entries');
    await page.locator('[data-edit-ropa-entry]').first().click();
    const purpose = page.locator('input[name="purpose"]');
    await expect(purpose).not.toHaveValue('');
    const before = await purpose.inputValue();
    await purpose.fill(`${before} ${STAMP}`);
    // A line of before the register asked which department owns it names one now.
    const department = page.getByTestId('owner-department');
    if ((await department.inputValue()) === '')
      await department.selectOption({ index: 1 });
    await page.getByRole('button', { name: ar('commonSave') }).click();
    await expect(purpose).toBeHidden();
    await throughTheRail(page, '/incidents');
    await throughTheRail(page, '/ropa-entries');
    await page.locator('[data-edit-ropa-entry]').first().click();
    await expect(purpose).toHaveValue(`${before} ${STAMP}`);
  });

  test('item 14 — a continuity plan is corrected, and the correction is there after leaving', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/bcp-dr-plans');
    await page.locator('[data-edit-plan]').first().click();
    const panel = page.getByTestId('bcp-create-panel');
    const hours = panel.locator('input[name="rtoHours"]');
    const next = (await hours.inputValue()) === '7' ? '8' : '7';
    await hours.fill(next);
    await panel.getByRole('button', { name: ar('commonSave') }).click();
    await expect(panel).toBeHidden();
    await throughTheRail(page, '/incidents');
    await throughTheRail(page, '/bcp-dr-plans');
    await page.locator('[data-edit-plan]').first().click();
    await expect(panel.locator('input[name="rtoHours"]')).toHaveValue(next);
  });

  for (const width of [1440, 390]) {
    test(`each of these screens holds inside ${width}`, async ({ page }) => {
      test.setTimeout(300_000);
      await signInLive(page, 'dpo');
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/dpia-assessments');
      await shoot(page, '20-dpia-list', width);
      await page.getByTestId('dpia-new').click();
      await expect(page.getByTestId('dpia-new-subject')).toBeVisible();
      await shoot(page, '21-dpia-new', width);

      await page.goto(`/dpia-assessments/${assessmentId}`);
      await settleLive(page);
      for (const section of DPIA_SECTIONS) {
        await tab(page, section.labelKey).click();
        await shoot(page, `22-dpia-${section.id}`, width);
      }

      const { body } = await getJson<{ id: string; title: string }[]>(
        'dpo',
        '/incidents',
      );
      const incident = body.find((row) => row.title === INCIDENT);
      expect(incident, 'the incident of item 10').toBeDefined();
      await page.goto(`/incidents?incident=${incident!.id}`);
      await expect(page.getByTestId(`breach-${incident!.id}`)).toBeVisible();
      await shoot(page, '23-incident-notices', width);
      await page.goto('/dpo-workspace');
      await shoot(page, '24-dpo-workspace', width);

      await page.goto('/ropa-entries');
      await page.locator('[data-edit-ropa-entry]').first().click();
      await expect(page.locator('input[name="purpose"]')).toBeVisible();
      await shoot(page, '25-ropa-edit', width);
    });

    test(`the continuity plan’s panel holds inside ${width}`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await signInLive(page, 'compliance');
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto('/bcp-dr-plans');
      await page.locator('[data-edit-plan]').first().click();
      await expect(page.getByTestId('bcp-create-panel')).toBeVisible();
      await shoot(page, '26-bcp-edit', width);
    });
  }
});
