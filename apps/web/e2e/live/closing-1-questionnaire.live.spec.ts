import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { comesDown } from '../support/module-14-live';
import { ask, read, send, shoot as shootInto } from '../support/module-7-live';
import { expectAbsentWithin } from '../support/anchored';

/**
 * THE CLOSING STAGE, ITEM 7 (owner decision 252 items 1 and 10) — the office writes its own questions, an employee
 * asks them, and an earlier assessment keeps what it was asked. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const MINE = `هل يحتفظ العميل بدفتر مخزون؟ (${STAMP})`;
const REWORDED = `هل للعميل محلّ يعمل فيه؟ (${STAMP})`;
const SCREEN = '/settings/needs-questionnaire';
const shoot = (page: Page, name: string) =>
  shootInto(page, `questions-${name}`, 'C1');

interface Question {
  id: string;
  source: 'SYSTEM' | 'OFFICE';
  promptAr: string;
  prompt: string;
  type: string;
  options?: unknown[];
  optional?: boolean;
  stopped: boolean;
}
interface Questionnaire {
  current: { number: number };
  questions: Question[];
}
const now = () =>
  read<Questionnaire>('manager', '/needs-questionnaires/CORPORATE');
let before: Questionnaire | undefined;
let assessmentId = '';
let customerId = '';

test.describe.serial('live — the office’s own questions', () => {
  test.beforeEach(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.afterAll(async () => {
    // ⚠️ A skipped act still runs this: with no live stack nothing was changed, and there is nothing to put back.
    if (!before) return;
    // The office gets its questionnaire back as it was: the next act answers what it knew. ⛔ A question is never
    // deleted, so the one written here is stopped.
    const last = await now();
    const known = new Map(before.questions.map((q) => [q.id, q]));
    await send('manager', '/needs-questionnaires/CORPORATE/versions', {
      basedOn: last.current.number,
      questions: last.questions.map((q) => {
        const was = known.get(q.id);
        return {
          id: q.id,
          source: q.source,
          promptAr: (was ?? q).promptAr,
          prompt: (was ?? q).prompt,
          ...(q.source === 'OFFICE'
            ? {
                type: q.type,
                options: q.options,
                optional: q.optional ?? false,
                stopped: was ? was.stopped : true,
              }
            : {}),
        };
      }),
    });
  });

  test('the manager writes a question, rewords one of the system’s, moves and saves them', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    before = await now();
    await signInLive(page, 'manager');
    await throughTheRail(page, SCREEN);
    await page.getByRole('tab', { name: 'الشركات' }).click();
    const asked = page.getByTestId('questionnaire-asked');
    await expect(
      asked.locator('[data-question="employeeCount"]'),
    ).toBeVisible();

    await page.getByTestId('question-new').click();
    const panel = page.getByTestId('question-panel');
    await panel.getByTestId('question-keep').click();
    await expect(panel).toContainText('أدخل السؤال بالعربي.');
    await panel.getByTestId('question-prompt-ar').fill(MINE);
    await panel.getByTestId('question-type').selectOption('boolean');
    await shoot(page, 'new');
    await panel.getByTestId('question-keep').click();
    await expect(page.getByTestId('questionnaire-unsaved')).toBeVisible();

    const mine = asked.locator('li', { hasText: MINE });
    await mine.getByTestId('question-up').click();
    await expect(asked.locator('li').last()).not.toContainText(MINE);

    const first = asked.locator('[data-question="ownsOrLeasesPremises"]');
    // ⛔ A question of the system is reworded and never taken out.
    await expectAbsentWithin(first, (scope) =>
      scope.getByTestId('question-stop'),
    );
    await first.getByTestId('question-edit').click();
    await panel.getByTestId('question-prompt-ar').fill(REWORDED);
    await panel.getByTestId('question-keep').click();
    await expect(first).toContainText('كلامه معدَّل');

    // Looking at the other kind and back loses nothing that was not saved.
    await page.getByRole('tab', { name: 'الأفراد' }).click();
    await expect(
      asked.locator('[data-question="wantsToInsure"]'),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'الشركات' }).click();
    await expect(mine).toBeVisible();
    await shoot(page, 'unsaved');

    await page.getByTestId('questionnaire-save').click();
    await expect(page.getByTestId('questionnaire-message')).toContainText(
      'حُفظت النسخة',
    );
    await page.reload();
    await settleLive(page);
    await page.getByRole('tab', { name: 'الشركات' }).click();
    await expect(mine).toContainText('من مكتبك');
    await shoot(page, 'saved');
    await page.getByTestId('version-open').nth(1).click();
    const older = page.getByTestId('version-panel');
    await expect(older.locator('li').first()).toBeVisible();
    await expect(older.getByText(MINE)).toHaveCount(0);
  });

  test('an employee asks it, its answer is kept, shown and printed, and it suggests no cover', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const customer = await send<{ id: string }>('sales', '/customers', {
      customerType: 'CORPORATE',
      legalName: `شركة المخزن ${STAMP}`,
      registrationNumber: `REG-${STAMP}`,
      registeredAddress: 'عمّان',
      natureOfBusiness: 'تجارة',
      nationality: 'JO',
      contactPhone: '+962790000081',
      contactEmail: `c1q.${STAMP}@example.test`,
      languagePreference: 'AR',
    });
    customerId = customer.id;
    await send('sales', '/risk-profiles', { customerId, siteLabel: 'المقر' });
    await signInLive(page, 'sales');
    await page.goto(`/needs-assessments/new?customerId=${customerId}`);
    const profile = page.locator('#rp-select');
    await expect(profile).toBeVisible();
    await profile.selectOption({ label: 'المقر' });
    const form = page.getByTestId('needs-questionnaire');
    await expect(form).toContainText(REWORDED);
    const question = form.locator('[data-question]', { hasText: MINE });
    await expect(question).toBeVisible();
    const save = form.locator('button[type="submit"]');
    await save.click();
    await expect(question).toContainText('أجب عن هذا السؤال.');
    await question.locator('[data-answer="yes"]').check();
    await shoot(page, 'asked');
    await save.click();
    await expect(page).toHaveURL(/\/needs-assessments\/[0-9a-f-]{36}/);
    assessmentId = page.url().match(/[0-9a-f-]{36}/)![0];
    const kept = page.getByTestId('assessment-answers');
    await expect(kept.locator('li', { hasText: MINE })).toContainText('نعم');
    const saved = await read<{ recommendedCoverageLines: string[] }>(
      'sales',
      `/needs-assessments/${assessmentId}`,
    );
    expect(saved.recommendedCoverageLines).toEqual([]);
    expect(await comesDown(page, 'assessment-paper')).toMatch(/\.pdf$/);
  });

  test('the office stops its question: a new assessment is not asked it, the earlier one still shows it', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, SCREEN);
    await page.getByRole('tab', { name: 'الشركات' }).click();
    const asked = page.getByTestId('questionnaire-asked');
    await asked
      .locator('li', { hasText: MINE })
      .getByTestId('question-stop')
      .click();
    const stopped = page.getByTestId('questionnaire-stopped');
    await expect(stopped).toContainText(MINE);
    await page.getByTestId('questionnaire-save').click();
    await expect(page.getByTestId('questionnaire-message')).toBeVisible();

    await page.goto(`/needs-assessments/${assessmentId}`);
    await settleLive(page);
    await expect(page.getByTestId('assessment-answers')).toContainText(MINE);

    const profiles = await send<{ id: string }>('sales', '/risk-profiles', {
      customerId,
      siteLabel: 'فرع ثان',
    });
    const fresh = await read<{ questions: Question[] }>(
      'sales',
      `/needs-assessments/questionnaire?riskProfileId=${profiles.id}`,
    );
    expect(fresh.questions.map((q) => q.promptAr)).not.toContain(MINE);
  });

  test('⛔ whoever does not hold the code neither sees the screen nor may save', async ({
    page,
  }) => {
    const { current, questions } = await now();
    expect(
      (
        await ask('sales', '/needs-questionnaires/CORPORATE/versions', {
          basedOn: current.number,
          questions,
        })
      ).status,
    ).toBe(403);
    await signInLive(page, 'sales');
    await page.goto(SCREEN);
    await expect(page.getByTestId('questionnaire-refused')).toBeVisible();
  });
});
