import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  accessRequest,
  accessRequests,
  checkedItem,
  cycle,
  formItem,
  inDays,
  pastRounds,
  requestChoices,
  rounds,
  samples,
  shareItems,
  staffChanges,
  temporaryChoices,
  temporaryView,
} from './support/closing-1-fixtures';
import { expectAbsentWithin } from './support/anchored';
import { API, serve } from './support/money-fixtures';
import { openDropdown } from './support/pick';

/** CLOSING STAGE 1, task E — the privacy rounds, and who may do what. FIXTURES, not the api. */
const ROUNDS = ['privacy-round.record', 'sla.policy.read'];
const ASKS = ['access.request'];
const ANSWERS = ['user.manage', 'access.temporary.grant'];

interface Sent {
  path: string;
  body: Record<string, unknown>;
}
/** Every write of these screens, and what the api answers it with. */
async function writes(page: Page, refuse?: object): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) =>
      url.origin === API &&
      /^\/(privacy-rounds|access-requests|temporary-permissions|access-recertification)/.test(
        url.pathname,
      ),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      return refuse
        ? route.fulfill({ status: 409, json: refuse })
        : route.fulfill({ status: 201, json: { id: 'x' } });
    },
  );
  return sent;
}

test('the late round is first, and one with no period says where to set it', async ({
  page,
}) => {
  await serve(page, { '/privacy-rounds': rounds() }, ROUNDS);
  await page.goto('/privacy-rounds');
  const first = page.locator('[data-round]').first();
  await expect(first).toHaveAttribute('data-round', 'CABINET_INSPECTION');
  await expect(first).toContainText('متأخرة');
  await expect(first).toContainText('فرع إربد');
  await expect(page.getByTestId('rounds-late')).toContainText('1');
  const none = page.locator('[data-round="RETENTION_SCHEDULE_REVIEW"]');
  await expect(none).toContainText('لا مدّة لها عند مكتبك');
  await expect(none).not.toContainText('موعدها القادم');
  await expect(none.getByRole('link')).toHaveAttribute('href', '/sla-policies');
});

test('a round with a fault asks what it was, and is sent for its branch', async ({
  page,
}) => {
  await serve(page, { '/privacy-rounds': rounds() }, ROUNDS);
  const sent = await writes(page);
  await page.goto('/privacy-rounds');
  await page.getByTestId('round-record-CABINET_INSPECTION').click();
  const panel = page.getByTestId('round-panel');
  await panel.getByTestId('round-save').click();
  await expect(panel.getByTestId('check-result')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await panel.getByTestId('check-result').selectOption('FAULT_FOUND');
  await panel.getByTestId('round-save').click();
  await expect(panel).toContainText('أدخل الخلل.');
  expect(sent).toHaveLength(0);
  await panel.getByTestId('check-note').fill('خزانة بلا قفل');
  await panel.getByTestId('round-save').click();
  await expect(page.getByTestId('round-saved')).toBeVisible();
  expect(sent[0]).toMatchObject({
    path: '/privacy-rounds',
    body: {
      kind: 'CABINET_INSPECTION',
      branchId: 'br-1',
      result: 'FAULT_FOUND',
      findings: 'خزانة بلا قفل',
    },
  });
});

test('the history of a round opens beside it', async ({ page }) => {
  await serve(
    page,
    { '/privacy-rounds': rounds(), '/privacy-rounds/history': pastRounds() },
    ROUNDS,
  );
  await page.goto('/privacy-rounds');
  await page.getByTestId('round-history-CABINET_INSPECTION').click();
  await expect(page.getByTestId('round-history')).toContainText(
    'أُقفلت وسُلّم المفتاح لمدير الفرع.',
  );
});

test('a form of the sample is opened, and a fault in it is written', async ({
  page,
}) => {
  await serve(
    page,
    { '/privacy-rounds/samples': samples([formItem(), checkedItem()]) },
    ROUNDS,
  );
  const sent = await writes(page);
  await page.goto('/privacy-rounds?tab=samples');
  await expect(page.getByTestId('sample-question')).toHaveText(
    'مراجعة عيّنة أسبوعية من النماذج (لا تقل عن 5 نماذج) للتحقق من الالتزام بتقليل البيانات ووجود الإشعار.',
  );
  const item = page.locator('[data-sample-item="i-1"]');
  await expect(item.getByRole('link')).toHaveAttribute(
    'href',
    '/insurance-applications/forms/form-1',
  );
  await expect(page.getByTestId('sample-draw')).toBeHidden();
  await item.getByTestId('sample-check-i-1').click();
  const panel = page.getByTestId('sample-check-panel');
  await panel.getByTestId('check-result').selectOption('FAULT_FOUND');
  await panel.getByTestId('check-note').fill('بلا إشعار خصوصية');
  await panel.getByTestId('sample-check-save').click();
  await expect(panel).toBeHidden();
  expect(sent).toEqual([
    {
      path: '/privacy-rounds/samples/items/i-1/check',
      body: { result: 'FAULT_FOUND', note: 'بلا إشعار خصوصية' },
    },
  ]);
});

test('a customer whose file is closed is his number, and a share is opened only by whoever may', async ({
  page,
}) => {
  const [transfer, approval] = shareItems();
  const blocked = {
    ...transfer,
    thing: { ...transfer.thing, customer: { number: 52, name: null } },
  } as typeof transfer;
  const view = { '/privacy-rounds/samples': samples([blocked, approval]) };
  await serve(page, view, ROUNDS);
  await page.goto('/privacy-rounds?tab=shares');
  const sent = page.locator('[data-sample-item="s-1"]');
  const shared = page.locator('[data-sample-item="s-2"]');
  await expect(sent).toContainText(/عميل رقم \D*52/u);
  await expect(shared).toContainText('كشف أقساط لمدقّق الحسابات الخارجي');
  await expect(shared.getByRole('link')).toHaveCount(0);

  await serve(page, view, [...ROUNDS, 'data-sharing.approve']);
  await page.goto('/privacy-rounds?tab=shares');
  await expect(shared.getByRole('link')).toHaveAttribute(
    'href',
    '/data-sharing-approvals',
  );
});

test('the first sample of shares is drawn by its button', async ({ page }) => {
  await serve(
    page,
    {
      '/privacy-rounds/samples': samples(null, {
        mayDraw: true,
        year: { clean: 0, faults: 0 },
      }),
    },
    ROUNDS,
  );
  const sent = await writes(page);
  await page.goto('/privacy-rounds?tab=shares');
  await expect(page.getByTestId('sample-clean')).toContainText(
    'لم يُفحص شيء بعد',
  );
  await page.getByTestId('sample-draw').click();
  await expect
    .poll(() => sent)
    .toEqual([
      { path: '/privacy-rounds/samples', body: { kind: 'DATA_SHARES' } },
    ]);
});

test('failed and refused: each says what it is', async ({ page }) => {
  await serve(page, { '/privacy-rounds': 'fail' }, ROUNDS);
  await page.goto('/privacy-rounds');
  await expect(page.getByTestId('rounds-error')).toContainText('حاول مرة أخرى');
  await serve(page, {}, ['lead.read']);
  await page.goto('/privacy-rounds');
  await expect(page.getByTestId('privacy-rounds-refused')).toBeVisible();
  await page.goto('/access-requests');
  await expect(page.getByTestId('access-requests-refused')).toBeVisible();
});

test('a manager asks for permissions until a day, from the employee’s page', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/access-requests': accessRequests([]),
      '/access-requests/choices': requestChoices(),
    },
    ASKS,
  );
  const sent = await writes(page);
  await page.goto('/access-requests?ask=emp-7');
  const panel = page.getByTestId('access-ask-panel');
  await expect(panel.getByTestId('access-employee')).toHaveValue('emp-7');
  await panel.getByTestId('access-what').selectOption('PERMISSIONS');
  const list = await openDropdown(panel.getByTestId('access-permissions'));
  await list.locator('[data-pick-option]').first().click();
  await page.keyboard.press('Escape');
  await panel.locator('input[name="untilDay"]').fill(inDays(20));
  await panel.getByTestId('access-reason').fill('يغطّي إجازة زميلته');
  await panel.getByTestId('access-ask-save').click();
  await expect(page.getByTestId('access-request-sent')).toBeVisible();
  expect(sent).toEqual([
    {
      path: '/access-requests',
      body: {
        employeeId: 'emp-7',
        permissionCodes: ['claim.followup.manage'],
        untilDay: inDays(20),
        reason: 'يغطّي إجازة زميلته',
      },
    },
  ]);
  // Who only asks has neither the temporary permissions nor the new employees.
  await expect(
    page.getByRole('tab', { name: 'الصلاحيات المؤقتة' }),
  ).toBeHidden();
});

test('whoever manages the users answers, and not for a person without an account', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/access-requests': accessRequests([
        accessRequest(),
        accessRequest({
          id: 'ar-2',
          employeeId: 'emp-8',
          employeeName: 'دانا قعوار',
          hasAccount: false,
        }),
        accessRequest({ id: 'ar-3', mayAnswer: false }),
      ]),
    },
    ANSWERS,
  );
  const sent = await writes(page);
  await page.goto('/access-requests');
  const noAccount = page.locator('[data-request="ar-2"]');
  await expect(noAccount.getByRole('link')).toHaveAttribute(
    'href',
    '/employees/emp-8?tab=login',
  );
  await expect(page.getByTestId('access-grant-ar-2')).toBeHidden();
  await expect(page.locator('[data-request="ar-3"]')).toContainText(
    'لا يجيب على الطلب من طلبه',
  );
  await page.getByTestId('access-refuse-ar-1').click();
  const panel = page.getByTestId('access-answer-panel');
  await panel.getByTestId('access-answer-save').click();
  await expect(panel).toContainText('أدخل سبب الرفض.');
  await panel
    .getByTestId('access-answer-reason')
    .fill('تكفي القراءة لهذا العمل');
  await panel.getByTestId('access-answer-save').click();
  await expect(panel).toBeHidden();
  expect(sent).toEqual([
    {
      path: '/access-requests/ar-1/refuse',
      body: { decisionReason: 'تكفي القراءة لهذا العمل' },
    },
  ]);
});

test('a temporary permission is given until a day, and ended before it', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/temporary-permissions': temporaryView(),
      '/temporary-permissions/choices': temporaryChoices(),
      '/temporary-permissions/choices/u-7': {
        codes: ['claim.followup.manage'],
      },
    },
    ANSWERS,
  );
  const sent = await writes(page);
  await page.goto('/access-requests?tab=temporary');
  await expect(page.locator('[data-temporary="t-3"]')).toContainText(
    'انتهت في موعدها',
  );
  await expect(page.locator('[data-temporary="t-4"]')).toContainText(
    'أنهاها عمر الصالح',
  );
  await page.getByTestId('temporary-give').click();
  const panel = page.getByTestId('temporary-give-panel');
  await panel.getByTestId('temporary-person').selectOption('u-7');
  const list = await openDropdown(panel.getByTestId('access-permissions'));
  await list.locator('[data-pick-option]').first().click();
  await page.keyboard.press('Escape');
  await panel.locator('input[name="untilDay"]').fill(inDays(20));
  await panel.getByTestId('access-reason').fill('يغطّي إجازة زميلته');
  await panel.getByTestId('temporary-give-save').click();
  await expect(page.getByTestId('temporary-given')).toBeVisible();
  await page.getByTestId('temporary-end-t-1').click();
  const sure = page.getByTestId('temporary-end-dialog');
  await expect(sure).toContainText('ليث الزعبي');
  await sure.getByRole('button', { name: 'أنهِها الآن' }).click();
  await expect
    .poll(() => sent.map((one) => one.path))
    .toEqual(['/temporary-permissions', '/temporary-permissions/t-1/end']);
});

test('without a longest duration nothing is given, and the screen says where to set it', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/temporary-permissions': temporaryView([]),
      '/temporary-permissions/choices': temporaryChoices(null),
    },
    ANSWERS,
  );
  await page.goto('/access-requests?tab=temporary');
  await expect(page.getByTestId('temporary-no-longest')).toBeVisible();
  await expect(page.getByTestId('temporary-give')).toBeHidden();
  await expect(page.getByTestId('temporary-empty')).toBeVisible();
});

test('whoever joined or moved waits until his access is looked at', async ({
  page,
}) => {
  await serve(
    page,
    { '/access-requests/staff-changes': staffChanges() },
    ANSWERS,
  );
  const sent = await writes(page);
  await page.goto('/access-requests?tab=staff');
  await expect(page.locator('[data-staff-change="emp-9"]')).toContainText(
    'انتقل من المبيعات إلى المطالبات',
  );
  await page.getByTestId('staff-looked-emp-9').click();
  await expect
    .poll(() => sent.map((one) => one.path))
    .toEqual(['/access-requests/staff-changes/emp-9/looked-at']);
});

test('the head of a department reads who joined it, and asks for his access from there', async ({
  page,
}) => {
  await serve(page, { '/access-requests/staff-changes': staffChanges() }, ASKS);
  await page.goto('/access-requests?tab=staff');
  const joined = page.locator('[data-staff-change="emp-9"]');
  await expect(joined).toContainText('انتقل من المبيعات إلى المطالبات');
  await expectAbsentWithin(joined, (scope) =>
    scope.getByTestId('staff-looked-emp-9'),
  );
  await joined.getByRole('link').click();
  await expect(page.getByTestId('access-ask-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('access-ask-panel')).toBeHidden();
  await expect(page).toHaveURL(/\/access-requests$/);
});

test('the data-protection officer closes a review that is ready, and not one that is not', async ({
  page,
}) => {
  await serve(
    page,
    {
      '/access-recertification/cycles': [
        cycle(),
        cycle({
          id: 'cy-1',
          cycleLabel: 'Q3-2026',
          waiting: ['ليث الزعبي'],
        }),
      ],
    },
    ROUNDS,
  );
  const sent = await writes(page, {
    code: 'ACCESS_REVIEW_HAS_OPEN_ITEMS',
    message: 'x',
    params: { count: 1, names: 'دانا قعوار' },
  });
  await page.goto('/access-recertification?tab=cycles');
  await expect(page.getByTestId('cycle-close-cy-1')).toBeHidden();
  await expect(page.locator('[data-cycle="cy-1"]')).toContainText(
    'لم يُقرَّر بعد في: ليث الزعبي',
  );
  await page.getByTestId('cycle-close-cy-2').click();
  const panel = page.getByTestId('cycle-close-panel');
  await panel.getByTestId('cycle-summary').fill('سُحبت صلاحيات من ترك القسم');
  await panel.getByTestId('cycle-close-save').click();
  await expect(panel).toContainText('دانا قعوار');
  expect(sent).toEqual([
    {
      path: '/access-recertification/cycles/cy-2/close',
      body: { summary: 'سُحبت صلاحيات من ترك القسم' },
    },
  ]);
});

test('every screen fits a phone and passes the checker', async ({ page }) => {
  test.slow();
  await serve(
    page,
    {
      '/privacy-rounds': rounds(),
      '/privacy-rounds/samples': samples([...shareItems(), checkedItem()]),
      '/access-requests': accessRequests([accessRequest()]),
      '/access-requests/staff-changes': staffChanges(),
      '/temporary-permissions': temporaryView(),
      '/temporary-permissions/choices': temporaryChoices(),
      '/access-recertification/cycles': [cycle()],
    },
    [...ROUNDS, ...ASKS, ...ANSWERS, 'data-transfer.read'],
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [address, shown] of [
      ['/privacy-rounds', '[data-round]'],
      ['/privacy-rounds?tab=samples', '[data-sample]'],
      ['/access-requests', '[data-request]'],
      ['/access-requests?tab=temporary', '[data-temporary]'],
      ['/access-requests?tab=staff', '[data-staff-change]'],
      ['/access-recertification?tab=cycles', '[data-cycle]'],
    ]) {
      await page.goto(address);
      await expect(page.locator(shown).first()).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
        `${address} ${width}`,
      ).toBe(true);
      const found = await new AxeBuilder({ page }).analyze();
      expect(
        found.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        ),
        address,
      ).toEqual([]);
    }
  }
});

test('on a phone the open bell stays inside the window, and names the temporary permission', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serve(page, { '/privacy-rounds': rounds() }, ROUNDS);
  await page.route(
    (url) => url.origin === API && url.pathname === '/notifications',
    (route) =>
      route.fulfill({
        json: {
          total: 1,
          items: [
            {
              kind: 'temporary_permission_received',
              count: 1,
              severity: 'action',
              href: null,
              temporaryPermissions: [
                { code: 'claim.followup.manage', untilDay: inDays(9) },
              ],
            },
          ],
        },
      }),
  );
  await page.goto('/privacy-rounds');
  await page.getByRole('button', { name: /^الإشعارات/ }).click();
  await expect(
    page.getByTestId('notif-temporary-claim.followup.manage'),
  ).toContainText(/^حتى /);
  const box = await page.locator('[data-bell-panel]').boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
});
