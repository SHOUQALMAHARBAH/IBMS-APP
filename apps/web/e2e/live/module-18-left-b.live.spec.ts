import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import {
  expectAbsentWithin,
  expectNone,
  shellPiecesOutsideWindow,
} from '../support/anchored';
import { A_PDF, getJson } from '../support/broker-relations-live';
import {
  ensureEnrolled,
  liveStackReason,
  nextUnspentCode,
  passwordFor,
  settleLive,
  signInLive,
} from '../support/live';
import { identityPanel, proveIdentity } from '../support/module-11-identity';
import { throughTheRail } from '../support/module-16-live';
import {
  aNewCompany,
  ask,
  read,
  send,
  type LiveCompany,
} from '../support/module-7-live';

/**
 * MODULE 18 — WHAT WAS LEFT FROM MODULE 11 (OWNER DECISION 242/4, 242/6 AND 242/7), on the real api:
 * the signed consent paper, «تقييم جديد من هذا» with the screening it came from and the question
 * before leaving unsaved text, and a copy of his data that is done only once it was handed over.
 * The officer's own row (242/5) is acted in `module-11-dpia.live.spec.ts`; here it is only drawn in
 * two of its states.
 *
 * ⛔ Nothing here intercepts a request. The api is asked directly only to prepare a record and to
 * prove what a route answers.
 *
 * EVERY ACT IS DONE AS THE DATA-PROTECTION OFFICER OF OFFICE A (`dpo`): in the demo offices that
 * role alone holds `consent.manage`, the three `dpia-assessment.*` codes, `dpia.review`, `dsr.log`
 * and `dsr.handle` together. Each act makes its own customer, consent, request and assessment.
 *
 * Pictures go to `docs/screens/module-18/` only when `MODULE_18_PICTURES=1`.
 */
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-18');
const PICTURES = process.env.MODULE_18_PICTURES === '1';
/** Nine digits: these words reach lists and free texts, where a base-36 stamp can spell a word. */
const STAMP = String(Date.now()).slice(-9);
/** A long page is very tall on a phone: such a picture is cut here, which also keeps it small. */
const TALLEST_PICTURE = 2400;

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);
const tab = (page: Page, key: TranslationKey) =>
  page
    .locator('[data-record-tabs]')
    .getByRole('tab', { name: ar(key), exact: true });
const box = (page: Page, name: string) => page.getByTestId(`dpia-box-${name}`);
const leaveDialog = (page: Page) => page.getByTestId('dpia-unsaved-leave');

/** The screen holds inside both widths; its picture is taken only when asked for. */
async function atBothWidths(page: Page, name: string): Promise<void> {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    // A panel and a tab's underline move for 320 ms.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        // One that never ends is a mark that pulses, not a panel on its way in.
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .every((a) => a.playState !== 'running'),
    );
    await expect
      .poll(() => shellPiecesOutsideWindow(page), {
        message: `«${name}» at ${String(width)}: a piece of the shell is outside`,
      })
      .toEqual([]);
    const [overflow, tall] = await page.evaluate(() => [
      document.documentElement.scrollWidth - window.innerWidth,
      document.documentElement.scrollHeight,
    ]);
    expect(
      overflow,
      `«${name}» at ${String(width)} is wider than its window`,
    ).toBeLessThanOrEqual(1);
    if (!PICTURES) continue;
    const panel = await page.getByRole('dialog').first().isVisible();
    await page.screenshot({
      path: path.join(OUT, `left-from-11-${name}-${String(width)}.jpg`),
      type: 'jpeg',
      quality: 55,
      // With a panel open the page behind it is no part of the picture.
      fullPage: !panel,
      ...(!panel && tall > TALLEST_PICTURE
        ? { clip: { x: 0, y: 0, width, height: TALLEST_PICTURE } }
        : {}),
    });
  }
}

/** The file a button hands over, as the browser saved it. */
async function saved(page: Page, button: Locator): Promise<Buffer> {
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await button.click();
  return readFileSync(await (await download).path());
}

// ── an impact assessment, prepared through its own routes ───────────────────────────────────

/** Every box of the official form, each saying that it is a sample. */
const WHOLE_FORM = {
  controllerPhones: '+962 6 000 0002',
  controllerEmail: 'office@demo.ibms.internal',
  officerName: 'سامر النجار (تجريبي)',
  officerPhones: '+962 6 000 0001',
  officerEmail: 'privacy@demo.ibms.internal',
  need: 'نصّ تجريبي. يحفظ المكتب عقود العملاء الموقَّعة، وفيها أسماؤهم وعناوينهم.',
  processingNature:
    'نصّ تجريبي. تُمسح العقود ضوئياً وتُحفظ مشفّرة في ملف العميل.',
  processingScope:
    'نصّ تجريبي. عقود عملاء المكتب، وتُحفظ مدّة الحفظ القانونية.',
  processingContext: 'نصّ تجريبي. العميل يسلّم العقد بنفسه ويعرف سبب حفظه.',
  processingPurposes:
    'نصّ تجريبي. إثبات ما اتُّفق عليه عند المطالبة أو الخلاف.',
  consultation: 'نصّ تجريبي. سُئل موظفو الإصدار، وراجع محامي المكتب الإجراء.',
  complianceProcedures:
    'نصّ تجريبي. صلاحية فتح مسجَّلة، وسجلّ بكل من فتح العقد.',
  risks: [
    {
      description: 'فتح العقد من موظف لا يعمل على ملف العميل',
      likelihood: 'POSSIBLE',
      severity: 'MAJOR',
      result: 'MEDIUM',
    },
  ],
  measures: [
    {
      riskNature: 'فتح العقد من موظف لا يعمل على ملف العميل',
      measures: 'صلاحية منفصلة للفتح، وتسجيل كل فتح باسم الموظف',
      effect: 'REDUCED',
      residualRisk: 'LOW',
      approved: true,
    },
  ],
};

interface Saved {
  id: string;
  updatedAt: string;
}

/** Fills every box of an assessment somebody has begun. Filling it by hand is module 11's own act. */
async function fillTheWholeForm(id: string): Promise<Saved> {
  const { assessment } = await read<{ assessment: Saved }>(
    'dpo',
    `/dpia-assessments/${id}`,
  );
  return send<Saved>(
    'dpo',
    `/dpia-assessments/${id}`,
    { openedAt: assessment.updatedAt, ...WHOLE_FORM },
    'patch',
  );
}

/** An assessment of this act's own, filled and closed for signature, with no row signed. */
async function aClosedAssessment(subject: string): Promise<string> {
  const begun = await send<Saved>('dpo', '/dpia-assessments', { subject });
  const filled = await fillTheWholeForm(begun.id);
  await send('dpo', `/dpia-assessments/${begun.id}/complete`, {
    openedAt: filled.updatedAt,
  });
  return begun.id;
}

/** Finds an assessment in the list by its subject and opens it, the way a person does. */
async function openFromTheList(page: Page, subject: string): Promise<void> {
  await throughTheRail(page, '/dpia-assessments');
  await page.getByTestId('dpia-search-box').fill(subject);
  await page.getByTestId('dpia-search-submit').click();
  await page.getByRole('link', { name: subject }).first().click();
  await expect(page).toHaveURL(/\/dpia-assessments\/[0-9a-f-]{36}$/);
  await settleLive(page);
}

// ── a data subject's request, through the screens ──────────────────────────────────────────

/** Logs a request to see his data through the panel of the list, and opens it on its own page. */
async function logACopyRequest(
  page: Page,
  customer: LiveCompany,
  words: string,
): Promise<string> {
  await throughTheRail(page, '/dsr');
  await page.getByTestId('dsr-new').click();
  const panel = page.getByTestId('dsr-form');
  await panel
    .locator('[data-entity-search-term="dataSubject"]')
    .fill(customer.legalName.trim());
  const option = page.locator(`[data-entity-search-option="${customer.id}"]`);
  await expect(option).toBeVisible({ timeout: 20_000 });
  await option.click();
  await panel.locator('select[name="type"]').selectOption('ACCESS');
  await panel.locator('textarea').first().fill(words);
  const logged = page.waitForResponse(
    (r) => r.url().endsWith('/dsr') && r.request().method() === 'POST',
  );
  await panel.locator('button[type="submit"]').last().click();
  const answer = await logged;
  expect(answer.status(), await answer.text()).toBe(201);
  const { id } = (await answer.json()) as { id: string };
  await expect(panel).toBeHidden({ timeout: 30_000 });
  await page.getByTestId(`dsr-open-${id}`).click();
  await expect(page.getByTestId('dsr-request-head')).toContainText(
    customer.legalName.trim(),
    { timeout: 30_000 },
  );
  await page
    .getByTestId('dsr-verification-means')
    .fill('البطاقة الشخصية');
  await page.getByTestId('dsr-verify').click();
  await page.getByTestId('dsr-start').click();
  await expect(page.getByTestId('dsr-outcome-form')).toBeVisible({
    timeout: 30_000,
  });
  return id;
}

test.describe('live — module 18, left from module 11: the signed consent paper, a new assessment from a closed one, and a copy that was handed over', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 3 — the paper a customer signed is uploaded with his consent, is still on its row after a reload and opens as the same file; a consent without one offers nothing', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const customer = await aNewCompany(`شركة ورقة الموافقة ${STAMP}`);
    const paperName = `موافقة-موقَّعة-${STAMP}.pdf`;
    // A second consent of his, taken with no paper: the other side of what a row offers.
    const bare = await send<{ id: string }>('dpo', '/consent-records', {
      customerId: customer.id,
      purpose: 'KYC_AML',
      granted: true,
      channel: 'IN_PERSON',
    });

    await signInLive(page, 'dpo');
    await throughTheRail(page, '/consent');
    await page.getByTestId('consent-new').click();
    const form = page.locator('[data-consent-capture]').first();
    await form
      .locator('[data-entity-search-term="dataSubject"]')
      .fill(customer.legalName.trim());
    await page.locator(`[data-entity-search-option="${customer.id}"]`).click();
    await form.locator('select[name="purpose"]').selectOption('UNDERWRITING');
    await form.locator('[data-consent-box="processing"]').check();
    await form.locator('[data-consent-channel-option="IN_PERSON"]').check();
    await expect(form).toContainText(ar('m18bConsentSignedPaper'));

    // The paper is stored the moment it is chosen, and the box then says its name.
    const stored = page.waitForResponse(
      (r) => r.url().endsWith('/papers') && r.request().method() === 'POST',
    );
    await form
      .getByTestId('consent-signed-paper')
      .setInputFiles({ ...A_PDF, name: paperName });
    const paper = await stored;
    expect(paper.status(), 'POST /papers under consent.manage').toBe(201);
    const { id: paperId } = (await paper.json()) as { id: string };
    await expect(form.getByTestId('consent-signed-paper-name')).toContainText(
      paperName,
      { timeout: 30_000 },
    );
    await atBothWidths(page, 'consent-signed-paper');

    const recorded = page.waitForResponse(
      (r) =>
        r.url().endsWith('/consent-records') && r.request().method() === 'POST',
    );
    await form.locator('button[type="submit"]').click();
    const answer = await recorded;
    expect(answer.status(), await answer.text()).toBe(201);
    const consent = (await answer.json()) as {
      id: string;
      hasSignedPaper: boolean;
    };
    expect(consent.hasSignedPaper, 'the consent says it holds a paper').toBe(
      true,
    );
    await expect(form).toBeHidden({ timeout: 30_000 });

    // Read again from the server, on his own consents: the paper is still on its row.
    await page.goto(`/consent?customerId=${customer.id}`);
    await settleLive(page);
    const open = page.getByTestId(`consent-signed-paper-open-${consent.id}`);
    await expect(open).toBeVisible({ timeout: 30_000 });
    await expect(open).toContainText(ar('m18bConsentSignedPaperOpen'));
    await expectNone(
      page.getByTestId(`consent-signed-paper-open-${bare.id}`),
      open,
    );
    // It is kept encrypted, and what comes back is the file that went in.
    const bytes = await saved(page, open);
    expect(bytes.equals(A_PDF.buffer), 'the same file comes back').toBe(true);

    // The office's general register does not serve it (the compliance officer may read that one)…
    const register = await getJson<unknown>(
      'compliance',
      `/documents/${paperId}`,
    );
    expect(register.status, 'GET /documents/:id for a consent paper').toBe(404);
    // …and one paper is one consent's: a second consent that names it is refused by name.
    const again = await ask('dpo', '/consent-records', {
      customerId: customer.id,
      purpose: 'CLAIMS',
      granted: true,
      channel: 'IN_PERSON',
      signedPaperId: paperId,
    });
    expect(again.code).toBe('PAPER_NOT_UPLOADED_OR_ALREADY_FILED');
  });

  test('item 5 — an assessment opened from a screening and each names the other; only a closed one gives «تقييم جديد من هذا», which opens unsigned and says where it came from; leaving unsaved text asks first and «ابقَ» keeps it', async ({
    page,
  }) => {
    test.setTimeout(420_000);
    const subject = `أرشفة عقود العملاء الموقَّعة ${STAMP}`;
    const job = `مراقب البيانات ${STAMP}`;
    const typed = `سطر لم يُحفَظ بعد ${STAMP}`;
    // A short screening of this act's own, sent on to a full assessment.
    const screening = await send<{ id: string }>('dpo', '/dpia-screenings', {
      subjectDescription: subject,
      qSensitiveData: true,
      qLargeScaleProcessing: false,
      qCrossBorderTransfer: false,
      qNewTechnologyMonitoring: false,
      qNewDigitalChannel: false,
    });
    await send('dpo', `/dpia-screenings/${screening.id}/escalate`, {});

    await signInLive(page, 'dpo');
    await throughTheRail(page, '/dpia-screenings');
    await page.locator(`[data-full-assessment="${screening.id}"]`).click();
    // The subject comes from the screening by its id; the address never carries the words.
    await expect(page.getByTestId('dpia-new-subject')).toHaveValue(subject, {
      timeout: 30_000,
    });
    await page.getByTestId('dpia-start').click();
    await expect(page).toHaveURL(/\/dpia-assessments\/[0-9a-f-]{36}$/);
    const sourceId = page.url().split('/').pop()!;
    await settleLive(page);
    await expect(page.getByTestId('dpia-from-screening')).toBeVisible();
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageWriting'),
    );

    // Still being written: it is corrected in its place, so no copy is offered, nor given.
    await expectNone(
      page.getByTestId('dpia-copy'),
      page.getByTestId('dpia-print'),
    );
    const early = await ask('dpo', `/dpia-assessments/${sourceId}/copy`, {});
    expect(early.code).toBe('DPIA_COPY_NEEDS_A_CLOSED_ONE');

    // Its boxes are filled (by hand in module 11's own act), then it is closed on the screen.
    await fillTheWholeForm(sourceId);
    await page.reload();
    await settleLive(page);
    await page.getByTestId('dpia-close').click();
    await page.getByTestId('dpia-close-confirm').click();
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageSigning'),
    );
    // One row is signed, so that «unsigned» says something about the new one.
    await send('dpo', `/dpia-assessments/${sourceId}/signatures`, {
      row: 'RESIDUAL_RISKS_APPROVED',
      jobShown: job,
    });
    await page.reload();
    await settleLive(page);
    await tab(page, 'm11dTabSignatures').click();
    const signedRow = page.locator('[data-form-row="RESIDUAL_RISKS_APPROVED"]');
    await expect(signedRow).toContainText(job);

    // «تقييم جديد من هذا»
    await expect(page.getByTestId('dpia-copy')).toHaveText(ar('m18bDpiaCopy'));
    await page.getByTestId('dpia-copy').click();
    await expect(page).not.toHaveURL(new RegExp(`${sourceId}$`), {
      timeout: 30_000,
    });
    await expect(page).toHaveURL(/\/dpia-assessments\/[0-9a-f-]{36}$/);
    const copyId = page.url().split('/').pop()!;
    await settleLive(page);
    const cameFrom = page.getByTestId('dpia-copied-from');
    await expect(cameFrom).toContainText(subject);
    await expect(cameFrom).toHaveAttribute(
      'href',
      `/dpia-assessments/${sourceId}`,
    );
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageWriting'),
    );
    await atBothWidths(page, 'copy-banner');
    // Read again from the server: the content came over, and no signature did.
    await page.reload();
    await settleLive(page);
    await expect(page.getByTestId('dpia-copied-from')).toContainText(subject);
    await tab(page, 'm11dTabSignatures').click();
    await expect(signedRow).toBeVisible();
    await expect(signedRow).not.toContainText(job);
    await tab(page, 'm11dTabNeed').click();
    await expect(box(page, 'need')).toHaveValue(WHOLE_FORM.need);

    // Text is typed and not saved; a link of the menu asks before it leaves.
    await box(page, 'need').fill(`${WHOLE_FORM.need} ${typed}`);
    await expect(page.locator('[data-dpia-unsaved]')).toBeVisible();
    await throughTheRail(page, '/dpia-screenings');
    const dialog = leaveDialog(page);
    await expect(dialog).toContainText(ar('m18bUnsavedBody'));
    await atBothWidths(page, 'leave-question');
    await dialog.getByRole('button', { name: ar('m18bUnsavedStay') }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${copyId}$`));
    await expect(box(page, 'need')).toHaveValue(`${WHOLE_FORM.need} ${typed}`);

    // The browser's own «Back» asks too, with the form still on the screen under the question.
    await page.evaluate(() => window.history.back());
    await expect(dialog).toContainText(ar('m18bUnsavedBody'));
    await expect(page).toHaveURL(new RegExp(`${copyId}$`));
    await dialog.getByRole('button', { name: ar('m18bUnsavedStay') }).click();
    await expect(dialog).toBeHidden();
    await expect(box(page, 'need')).toHaveValue(`${WHOLE_FORM.need} ${typed}`);

    // «غادِر» goes where he was going. There the screening names the assessment opened from it…
    await throughTheRail(page, '/dpia-screenings');
    await dialog.getByRole('button', { name: ar('m18bUnsavedLeave') }).click();
    await expect(page).toHaveURL(/\/dpia-screenings$/);
    await settleLive(page);
    const opened = page
      .locator(`[data-screening-assessments="${screening.id}"]`)
      .locator(`a[href="/dpia-assessments/${sourceId}"]`);
    await expect(opened).toHaveCount(1);
    await opened.click();
    await expect(page).toHaveURL(new RegExp(`${sourceId}$`));
    await settleLive(page);
    // …and the closed one stays as it was signed, and lists what was begun from it.
    await expect(page.locator('[data-record-status]')).toHaveText(
      ar('m11dDpiaStageSigning'),
    );
    await expect(
      page
        .locator('[data-dpia-copies]')
        .locator(`a[href="/dpia-assessments/${copyId}"]`),
    ).toHaveCount(1);
    await tab(page, 'm11dTabSignatures').click();
    await expect(signedRow).toContainText(job);
  });

  test('item 6 — a copy of his data: «done» is refused before the download and accepted after it; a second request is closed with a written line on how the copy was handed over, and the line is there after a reload', async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const downloads = await aNewCompany(`شركة تنزيل النسخة ${STAMP}`);
    const byHand = await aNewCompany(`شركة تسليم النسخة ${STAMP}`);
    const reason = `سُلّمت إليه نسخة بياناته ${STAMP}`;
    const how = `سُلِّمت له ورقياً في المكتب ${STAMP}`;

    await signInLive(page, 'dpo');
    const first = await logACopyRequest(
      page,
      downloads,
      `أريد نسخة من بياناتي ${STAMP}`,
    );
    const outcome = page.getByTestId('dsr-outcome');
    await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
    // Not downloaded yet: the card says so, offers the file, and asks how it was handed over.
    await expect(outcome.getByTestId('dsr-outcome-copy-missing')).toContainText(
      ar('m18bDsrCopyNotDownloaded'),
    );
    await expect(
      outcome.getByTestId('dsr-outcome-copy-download'),
    ).toBeVisible();
    const line = outcome.getByTestId('dsr-outcome-copy-handed-over');
    await expect(line).toBeVisible();
    await outcome.getByTestId('dsr-outcome-reason').fill(reason);
    await atBothWidths(page, 'dsr-copy-how-handed-over');
    // «Done» with neither: the form stops at the empty box, and nothing is recorded.
    await outcome.getByTestId('dsr-outcome-save').click();
    await expect(line).toHaveAttribute('aria-invalid', 'true');
    await expect(outcome.locator('[data-dsr-copy-state]')).toContainText(
      ar('errRequiredUnnamed'),
    );
    await expect(outcome.getByTestId('dsr-outcome-none')).toBeVisible();
    // The route itself refuses the same thing by name, whatever screen asks it.
    const early = await ask('dpo', `/dsr/${first}/fulfil`, { reason });
    expect(early.code).toBe('DSR_COPY_NOT_YET_HANDED_OVER');

    // The copy is downloaded from the card itself; a session that is no longer fresh proves itself.
    const download = page.waitForEvent('download', { timeout: 90_000 });
    await outcome.getByTestId('dsr-outcome-copy-download').click();
    const proof = identityPanel(page);
    await Promise.race([download, proof.waitFor()]);
    if (await proof.isVisible())
      await proveIdentity(page, {
        password: await passwordFor('dpo'),
        code: await nextUnspentCode('dpo', await ensureEnrolled('dpo')),
      });
    const file = readFileSync(await (await download).path());
    expect(file.subarray(0, 2).toString('latin1')).toBe('PK');
    await expect(page.getByTestId('dsr-copy-taken')).toBeVisible({
      timeout: 30_000,
    });
    // Now the card says when it was downloaded and asks nothing more; «done» is taken.
    await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
    await expect(outcome.getByTestId('dsr-outcome-copy-taken')).toBeVisible();
    await expectAbsentWithin(outcome, (scope) =>
      scope.getByTestId('dsr-outcome-copy-handed-over'),
    );
    await outcome.getByTestId('dsr-outcome-reason').fill(reason);
    await outcome.getByTestId('dsr-outcome-save').click();
    await expect(outcome.locator('[data-dsr-outcome="DONE"]')).toContainText(
      reason,
      { timeout: 30_000 },
    );
    await page.reload();
    await settleLive(page);
    await expect(
      page.getByTestId('dsr-outcome').locator('[data-dsr-outcome="DONE"]'),
    ).toContainText(reason);
    await expect(page.getByTestId('dsr-copy-taken')).toBeVisible();
    await expectAbsentWithin(page.getByTestId('dsr-copy'), (scope) =>
      scope.getByTestId('dsr-copy-handed-over'),
    );

    // A second request, of another customer: nothing is downloaded, and the line is written.
    await logACopyRequest(page, byHand, `أريد نسخة ورقية من بياناتي ${STAMP}`);
    const second = page.getByTestId('dsr-outcome');
    await second.getByTestId('dsr-outcome-choice').selectOption('DONE');
    await expect(second.getByTestId('dsr-outcome-copy-missing')).toBeVisible();
    await second.getByTestId('dsr-outcome-copy-handed-over').fill(how);
    await second.getByTestId('dsr-outcome-reason').fill(reason);
    await second.getByTestId('dsr-outcome-save').click();
    await expect(second.locator('[data-dsr-outcome="DONE"]')).toContainText(
      reason,
      { timeout: 30_000 },
    );
    const written = ar('m18bDsrCopyHandedOver', { النص: how });
    await expect(page.getByTestId('dsr-copy-handed-over')).toContainText(
      written,
    );
    await page.reload();
    await settleLive(page);
    await expect(page.getByTestId('dsr-copy-handed-over')).toContainText(
      written,
    );
    // It was never downloaded, and the record does not say that it was.
    await expectAbsentWithin(page.getByTestId('dsr-copy'), (scope) =>
      scope.getByTestId('dsr-copy-taken'),
    );
    await atBothWidths(page, 'dsr-copy-handed-over');
  });

  test('the officer’s row of an office whose officer is from outside it, before his paper and after it, holds inside both widths', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    /*
     * OWNER DECISION 242/5 is acted in `module-11-dpia.live.spec.ts`. This draws its row in two of
     * its states, on an assessment of its own. ⚠️ It needs what the demo seed leaves in office A:
     * a serving data-protection officer recorded as from OUTSIDE the office.
     */
    const subject = `أرشفة عقود الموظفين ${STAMP}`;
    const summary = `يُعتمد بالتدابير المكتوبة ${STAMP}`;
    await aClosedAssessment(subject);

    await signInLive(page, 'dpo');
    await openFromTheList(page, subject);
    await tab(page, 'm11dTabSignatures').click();
    const row = page.locator('[data-dpia-officer-row]');
    await expect(row).toHaveAttribute('data-dpia-officer-row', 'outside');
    await expect(page.getByTestId('dpia-officer-paper')).toHaveText(
      ar('m18bDpiaOfficerPaperUpload'),
    );
    await atBothWidths(page, 'officer-row-outside');

    await page.getByTestId('dpia-officer-paper').click();
    const panel = page.getByTestId('dpia-officer-paper-panel');
    await panel
      .getByTestId('dpia-officer-paper-file')
      .setInputFiles({ ...A_PDF, name: `توصية-المراقب-${STAMP}.pdf` });
    await expect(
      panel.getByTestId('dpia-officer-paper-file-name'),
    ).toContainText(`توصية-المراقب-${STAMP}.pdf`, { timeout: 30_000 });
    await panel.getByTestId('dpia-officer-paper-summary').fill(summary);
    await panel.getByTestId('dpia-officer-paper-save').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    await expect(row).toHaveAttribute('data-dpia-officer-row', 'on-paper');

    // Read again from the server: the row is his, on paper, and the paper opens as it went in.
    await page.reload();
    await settleLive(page);
    await tab(page, 'm11dTabSignatures').click();
    await expect(row).toHaveAttribute('data-dpia-officer-row', 'on-paper');
    await expect(
      page.locator('[data-form-row="OFFICER_RECOMMENDATION"]'),
    ).toContainText(summary);
    const bytes = await saved(
      page,
      page.getByTestId('dpia-officer-paper-open'),
    );
    expect(bytes.equals(A_PDF.buffer), 'the same file comes back').toBe(true);
    await atBothWidths(page, 'officer-row-on-paper');
  });
});
