import { expect, test } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import { ar, hoursAgo, shoot, STAMP } from '../support/closing-1-records-live';
import { read, send } from '../support/module-7-live';
import { throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1, item 1 — an incident that is not material, and the doubt, on the real api
 * (PRIV-SOP-09, PRIV-FRM-06). ⛔ No request is intercepted. Serial: each act goes on from the last.
 */
const INCIDENT = `رسالة وصلت إلى زميل خطأً ${STAMP}`;
const DOUBTED = `ملف مفقود ${STAMP}`;
let incidentId = '';
let doubtedId = '';

interface Listed {
  id: string;
  title: string;
  status: string;
  recordNumber: string | null;
}
const named = async (title: string) =>
  (await read<Listed[]>('compliance', '/incidents')).find(
    (row) => row.title === title,
  );

/** Contained and its impact assessed: what stands before the acts of this item. */
async function assessed(id: string): Promise<void> {
  await send('compliance', `/incidents/${id}/contain`, {
    description: 'طُلب من الزميل حذف الرسالة وأكّد حذفها.',
  });
  await send('compliance', `/incidents/${id}/assess-impact`, {
    touchesPersonalData: true,
    dataCategoriesAffected: 'أسماء وأرقام وثائق',
    subjectsAffectedEstimate: 3,
  });
}

test.describe('live — closing stage 1: an incident from its report to its close', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('the report carries everything its paper asks, and a number of its year', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/incidents');
    await page.getByTestId('incident-new').click();
    await page.locator('input[name="title"]').fill(INCIDENT);
    await page
      .locator('input[name="description"]')
      .fill('أُرسل كشف وثائق إلى زميل في قسم آخر (تجريبي).');
    await page
      .getByTestId('incident-discovered-at')
      .fill(await hoursAgo(page, 2));
    await page
      .getByTestId('incident-occurred-at')
      .fill(await hoursAgo(page, 3));
    await page.getByTestId('incident-touched').fill('بريد المكتب');
    await page.getByTestId('incident-subjects').fill('3');
    await page.getByTestId('incident-phone').fill('0790000000');
    await shoot(page, 'incident-report');
    await page
      .locator('form')
      .filter({ has: page.getByTestId('incident-discovered-at') })
      .locator('button[type="submit"]')
      .click();
    await expect(page.locator('input[name="title"]')).toHaveCount(0);
    const made = await named(INCIDENT);
    incidentId = made?.id ?? '';
    expect(made?.recordNumber).toMatch(/^\d{4}\/\d+$/);
  });

  test('who was told inside the office, and how the cause was dealt with, are recorded', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/incidents');
    await page.goto(`/incidents?incident=${incidentId}`);
    const report = page.getByTestId(`inc-report-${incidentId}`);
    await expect(report).toContainText('بريد المكتب');
    await page.getByTestId('inc-told-whom').selectOption('TECHNICAL');
    await page.getByTestId('inc-told-at').fill(await hoursAgo(page, 1));
    await page.getByTestId('inc-told-save').click();
    await expect(
      page.getByTestId('inc-told-whom').locator('option[value="TECHNICAL"]'),
    ).toHaveCount(0);

    await assessed(incidentId);
    await page.reload();
    await page
      .getByTestId('inc-eradication-note')
      .fill('صُحّح العنوان المحفوظ في دفتر العناوين.');
    await page.getByTestId('inc-eradication-save').click();
    await expect(
      page.getByTestId(`inc-cause-${incidentId}`).locator('bdi').first(),
    ).toContainText('دفتر العناوين');
    await shoot(page, 'incident-cause');
  });

  test('the officer writes why it is not material, and it is recovered and closed with no notice to any body', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/incidents');
    await page.goto(`/incidents?incident=${incidentId}`);
    await page.getByTestId('inc-classify-answer').selectOption('NON_MATERIAL');
    await page.getByTestId('inc-classify-save').click();
    await expect(page.getByTestId('inc-classify-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await page
      .getByTestId('inc-classify-reason')
      .fill('وصلت الرسالة إلى زميل في المكتب وحذفها.');
    await page.getByTestId('inc-classify-save').click();
    await expect(
      page.getByTestId(`inc-classification-${incidentId}`),
    ).toContainText('وصلت الرسالة إلى زميل');
    await page.getByTestId('breach-harm-likely').selectOption('no');
    await page
      .getByTestId('breach-harm-reason')
      .fill('لم يطّلع على الكشف أحد من خارج المكتب.');
    await page.getByTestId('breach-harm-save').click();
    await expect(page.getByTestId(`breach-harm-${incidentId}`)).toContainText(
      'لم يطّلع على الكشف أحد',
    );

    await page.context().clearCookies();
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/incidents');
    await page.goto(`/incidents?incident=${incidentId}`);
    await page.getByRole('button', { name: ar('incRecoverButton') }).click();
    await page
      .getByRole('textbox', { name: ar('incRootCauseAria') })
      .fill('عنوان محفوظ لموظف نُقل إلى قسم آخر.');
    await page
      .getByTestId('incident-corrective')
      .fill('تُراجَع عناوين البريد كل ثلاثة أشهر.');
    await shoot(page, 'incident-close');
    await page.getByTestId(`incident-close-${incidentId}`).click();
    await expect
      .poll(async () => (await named(INCIDENT))?.status, { timeout: 30_000 })
      .toBe('CLOSED');
  });

  test('nobody is sure: it is treated as material, and the doubt may be settled', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    doubtedId = (
      await send<{ id: string }>('sales', '/incidents', {
        title: DOUBTED,
        description: 'ملف ورقي لم يُعثر عليه (تجريبي).',
        severity: 'medium',
        discoveredAt: new Date(Date.now() - 3_600_000).toISOString(),
      })
    ).id;
    await assessed(doubtedId);
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/incidents');
    await page.goto(`/incidents?incident=${doubtedId}`);
    await page.getByTestId('inc-classify-answer').selectOption('DOUBT');
    await page.getByTestId('inc-classify-save').click();
    await expect(page.getByText(ar('c1pIncDoubtStands'))).toBeVisible();
    await shoot(page, 'incident-doubt');
    await page.getByTestId('inc-classify-answer').selectOption('NON_MATERIAL');
    await page
      .getByTestId('inc-classify-reason')
      .fill('وُجد الملف في خزانة المكتب ولم يطّلع عليه أحد.');
    await page.getByTestId('inc-classify-save').click();
    await expect(
      page.getByTestId(`inc-classification-${doubtedId}`),
    ).toContainText('وُجد الملف');
  });
});
