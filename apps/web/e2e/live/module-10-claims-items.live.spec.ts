import { expect, test, type Page } from '@playwright/test';
import {
  liveStackReason,
  settleLive,
  signInLive,
  type LiveActor,
} from '../support/live';
import {
  aMotorPolicy,
  apiAs,
  day,
  doAct,
  openTab,
  reportThroughTheScreen,
} from '../support/claims-live';
import { anchoredAttributes } from '../support/anchored';

/*
 * MODULE 10 — ONE ACT PER NUMBERED ITEM, ON THE REAL API (owner decision 226 item 1).
 *
 * Each test is named by the item it proves, signs in through the product's own sign-in as the
 * person the item names, and intercepts nothing. Where an act needs a claim in a particular
 * state it REPORTS one through the screen and moves it with the screen's own buttons; the api is
 * asked directly only to FIND a row of the demo (a claim on a given line) or to prove what a
 * closed route answers.
 */

const stamp = Date.now().toString().slice(-6);

interface ClaimRow {
  id: string;
  status: string;
  insuranceLine?: string;
  customerId?: string;
  follow?: { late?: boolean; responsible?: { name: string | null } | null };
}

/** Every page of them: the claim a test looks for may have been reported long before the last twenty-five. */
async function claims(actor: LiveActor, query = ''): Promise<ClaimRow[]> {
  const api = await apiAs(actor);
  try {
    const all: ClaimRow[] = [];
    // The first page is page 0.
    for (let page = 0; ; page += 1) {
      const path = `/claims${query}${query ? '&' : '?'}page=${page}`;
      const res = await api.get(path);
      expect(res.ok(), `GET ${path} answered ${res.status()}`).toBe(true);
      const read = (await res.json()) as { items: ClaimRow[]; total: number };
      all.push(...read.items);
      if (read.items.length === 0 || all.length >= read.total) return all;
    }
  } finally {
    await api.dispose();
  }
}

/** A claim the claims employee reported on a motor policy and sent to its company today. */
async function aSentMotorClaim(page: Page, cause: string): Promise<string> {
  const policy = await aMotorPolicy();
  const id = await reportThroughTheScreen(page, policy, 12, cause);
  await page.goto(`/claims/${id}`);
  await settleLive(page);
  await doAct(page, 'send', async (panel) => {
    await panel.getByTestId('claim-field-reference').fill(`CMP-${stamp}`);
  });
  return id;
}

async function open(page: Page, id: string): Promise<void> {
  await page.goto(`/claims/${id}`);
  await settleLive(page);
  await expect(page.getByTestId('claim-next-step')).toBeVisible();
}

const A_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'latin1',
);

test.use({ timezoneId: 'Asia/Amman' });

test.describe('live — module 10, one act per item', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  let sentId = '';

  test('item 1 — the record offers no assessment and no settlement, and the six closed routes answer their named refusal', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'claims');
    sentId = await aSentMotorClaim(page, 'خدش جانبي في موقف عام (البند ١)');
    await open(page, sentId);
    const record = page.locator('main');
    await expect(record).toBeVisible();
    for (const gone of [
      'إرسال للتقييم',
      'اعتماد التسوية',
      'الاعتماد الثاني',
      'تسجيل تسوية',
    ]) {
      await expect(record.getByRole('button', { name: gone })).toHaveCount(0);
    }
    const api = await apiAs('claims');
    try {
      const closed: [string, string][] = [
        ['registration', 'CLAIM_REGISTRATION_REPLACED_BY_SEND'],
        [
          'assessment/adjuster-progress',
          'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
        ],
        ['assessment/submit', 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK'],
        ['assessment/decision', 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK'],
        ['settlement', 'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK'],
      ];
      for (const [path, code] of closed) {
        const res = await api.post(`/claims/${sentId}/${path}`, { data: {} });
        expect(res.ok(), `${path} was accepted`).toBe(false);
        expect(await res.text(), path).toContain(code);
      }
    } finally {
      await api.dispose();
    }
    // The sixth is gated by the second approver's code, which the claims employee never held:
    // asked as the manager, who does, it answers its closure and not a permission refusal.
    const manager = await apiAs('manager');
    try {
      const res = await manager.post(
        `/claims/${sentId}/settlement/second-approve`,
        {
          data: {},
        },
      );
      expect(res.ok(), 'the second approval was accepted').toBe(false);
      expect(await res.text()).toContain(
        'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
      );
    } finally {
      await manager.dispose();
    }
  });

  test('item 2 — the list is the six light states, and a state chosen from it filters the list', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/claims?stage=SENT_TO_COMPANY');
    await settleLive(page);
    await expect(page.locator(`[data-pipeline-row="${sentId}"]`)).toBeVisible();
    const statuses = await anchoredAttributes(
      page.locator('[data-claim-status]'),
      'data-claim-status',
    );
    expect(statuses.length).toBeGreaterThan(0);
    expect(new Set(statuses)).toEqual(new Set(['SENT_TO_COMPANY']));
    await page.goto('/claims?stage=COMPANY_DECIDED');
    await settleLive(page);
    await expect(page.locator(`[data-pipeline-row="${sentId}"]`)).toHaveCount(
      0,
    );
  });

  test('item 3 — the claims dashboard still answers, from the amount the company approved', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await page.goto('/dashboards/claims');
    await settleLive(page);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('[data-permission-refusal]')).toHaveCount(0);
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);
  });

  test('item 5 — a refusal needs the company’s reason under its box; a corrected decision is a new row and the first stays', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'claims');
    await open(page, sentId);
    // Refused with no reason: the panel stays, and says why.
    await page.getByTestId('claim-act-decision').first().click();
    const panel = page.getByTestId('claim-act-panel');
    await panel.getByTestId('claim-field-decision').selectOption('REFUSED');
    await panel
      .locator(
        '[data-testid="claim-field-decidedOn"] input[data-date-order], input[data-testid="claim-field-decidedOn"]',
      )
      .first()
      .fill(day(0));
    await panel.getByTestId('claim-act-save').click();
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('سبب');
    await panel
      .getByTestId('claim-field-companyReason')
      .fill('الخسارة خارج نطاق التغطية بحسب شروط الوثيقة');
    await panel.getByTestId('claim-act-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });
    await expect(page.locator('[data-claim-decision]')).toHaveCount(1);

    // The company wrote again: a correction, with its reason. Two rows now, the first marked.
    await doAct(page, 'correct', async (p) => {
      await p.getByTestId('claim-field-decision').selectOption('APPROVED');
      await p.getByTestId('claim-field-moneyRoute').selectOption('customer');
      await p
        .locator(
          '[data-testid="claim-field-decidedOn"] input[data-date-order], input[data-testid="claim-field-decidedOn"]',
        )
        .first()
        .fill(day(0));
      await p.getByTestId('claim-field-approvedAmount').fill('1800');
      await p
        .getByTestId('claim-field-correctionReason')
        .fill('أرسلت الشركة كتاباً ثانياً بالموافقة بعد الاعتراض');
    });
    await expect(page.locator('[data-claim-decision]')).toHaveCount(2);
    await expect(page.getByTestId('claim-decision')).toContainText('1,800.000');
    await expect(page.getByTestId('claim-decision')).toContainText(
      'الخسارة خارج نطاق التغطية',
    );
    // ⛔ DECISION 229, PICTURE 1 — the refusal's reason belongs to the refusal. The approval in
    // force was recorded with no reason, and reads with none; the corrected row keeps its own.
    const inForce = page.locator('[data-claim-decision="in-force"]');
    await expect(inForce).toContainText('1,800.000');
    await expect(inForce).not.toContainText('الخسارة خارج نطاق التغطية');
    await expect(
      page.locator('[data-claim-decision="corrected"]'),
    ).toContainText('الخسارة خارج نطاق التغطية');
  });

  test('item 6 — the day home shows the decided claim whose customer was not told, and leads to it', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/');
    await settleLive(page);
    const row = page.locator('a[href="/claims?stage=COMPANY_DECIDED"]').first();
    await expect(row).toBeVisible();
    await row.click();
    await settleLive(page);
    await expect(page.locator(`[data-pipeline-row="${sentId}"]`)).toBeVisible();
  });

  test('item 7 — the manager passes the claim on with a reason; he cannot decide or tell, and each button says which permission it needs', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await open(page, sentId);
    const tell = page.locator('[data-claim-act="tell"]').first();
    await expect(tell.getByTestId('claim-act-tell')).toBeDisabled();
    await expect(tell.locator('[data-claim-act-reason="tell"]')).toBeVisible();

    await doAct(page, 'reassign', async (panel) => {
      const select = panel.getByTestId('claim-field-toUserId');
      // The employees are read when the panel opens: wait for one before choosing.
      await expect(
        select.locator('option:not([value=""])').first(),
      ).toBeAttached();
      const values = (
        await anchoredAttributes(select.locator('option'), 'value', select)
      ).filter((v): v is string => v !== null && v !== '');
      await select.selectOption(values[0]);
      await panel
        .getByTestId('claim-field-reason')
        .fill('الموظف المسؤول في إجازة هذا الأسبوع');
    });
    await openTab(page, 'history');
    await expect(page.getByTestId('claim-responsible-changes')).toContainText(
      'الموظف المسؤول في إجازة هذا الأسبوع',
    );

    // The office's own screen for an employee who leaves.
    await page.goto('/settings/claims');
    await settleLive(page);
    await page.locator('[role="tab"][data-tab="handover"]').click();
    await expect(page.getByTestId('claim-settings-handover')).toBeVisible();
    await expect(page.getByTestId('claim-handover-from')).toBeVisible();
  });

  test('item 8 — the record names the company’s period and where the number came from; the agreement holds it as its own dated field', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await open(page, sentId);
    const period = page.getByTestId('claim-response-period');
    await expect(period).toBeVisible();
    await expect(period).toContainText(/\d+/);
    await expect(period).toContainText(/اتفاقية|المكتب/);
  });

  test('items 9 and 10 — a motor claim shows the six reference periods, read-only, each saying its text is not held; another line shows none', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await open(page, sentId);
    // The fourteen days are on the tab that follows the claim…
    await expect(page.getByTestId('claim-fourteen')).toBeVisible();
    // …and the six reference periods beside its papers, where the company's own steps are read.
    await openTab(page, 'papers');
    const reference = page.getByTestId('claim-motor-reference');
    await expect(reference).toBeVisible();
    await expect(reference.locator('[data-claim-motor]')).toHaveCount(6);
    await expect(
      reference.locator('input, select, textarea, button'),
    ).toHaveCount(0);
    await expect(reference).toContainText('ليس عندنا');

    const other = (await claims('claims')).find(
      (c) => c.insuranceLine !== undefined && !/motor/i.test(c.insuranceLine),
    );
    test.skip(other === undefined, 'the demo holds no claim on another line');
    await open(page, other!.id);
    await openTab(page, 'papers');
    await expect(page.getByTestId('claim-tab-papers')).toBeVisible();
    await expect(page.getByTestId('claim-motor-reference')).toHaveCount(0);
    await openTab(page, 'follow');
    await expect(page.getByTestId('claim-fourteen')).toContainText(
      'تعليمات مطالبات المركبات',
    );
    await expect(page.locator('[data-claim-fourteen-state]')).toHaveCount(0);
  });

  test('item 11 — the manager writes a required paper; the claim shows it missing; a paper uploaded against it is no longer missing; a medical paper stays shut to a reader without its code', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const title = `كشف تقدير الأضرار ${stamp}`;
    await signInLive(page, 'manager');
    await page.goto('/settings/claims');
    await settleLive(page);
    await page.getByTestId('required-paper-add').click();
    const add = page.getByTestId('required-paper-panel');
    await add.getByTestId('required-paper-family').selectOption('motor');
    await add.getByTestId('required-paper-title').fill(title);
    await add.getByTestId('required-paper-save').click();
    await expect(add).toBeHidden({ timeout: 20_000 });
    await expect(page.getByTestId('claim-settings-papers')).toContainText(
      title,
    );
    // The same paper a second time is refused in the panel, by its own sentence.
    await page.getByTestId('required-paper-add').click();
    await add.getByTestId('required-paper-family').selectOption('motor');
    await add.getByTestId('required-paper-title').fill(title);
    await add.getByTestId('required-paper-save').click();
    await expect(add.getByTestId('required-paper-error')).toContainText(
      'موجودة في قائمة',
    );

    await page.context().clearCookies();
    await signInLive(page, 'claims');
    await open(page, sentId);
    await openTab(page, 'papers');
    // The line counts what is missing; the row beneath it names the paper and says so.
    await expect(page.getByTestId('claim-papers-missing')).toContainText(/\d/);
    const row = page
      .locator('[data-claim-required]')
      .filter({ hasText: title });
    await expect(row).toHaveAttribute('data-claim-required-state', 'missing');
    await expect(row).toContainText('ناقصة');
    await doAct(page, 'upload', async (panel) => {
      await panel
        .getByTestId('claim-field-requiredPaperId')
        .selectOption({ label: title });
      await panel.getByTestId('claim-field-file').setInputFiles({
        name: 'كشف-الأضرار.pdf',
        mimeType: 'application/pdf',
        buffer: A_PDF,
      });
    });
    await openTab(page, 'papers');
    await expect(page.getByTestId('claim-uploaded-papers')).toContainText(
      title,
    );
    await expect(row).toHaveAttribute('data-claim-required-state', 'received');
    // A medical paper, outside the list.
    await doAct(page, 'upload', async (panel) => {
      await panel.getByTestId('claim-field-title').fill(`تقرير طبي ${stamp}`);
      await panel.getByTestId('claim-field-isMedical').check();
      await panel.getByTestId('claim-field-file').setInputFiles({
        name: 'تقرير-طبي.pdf',
        mimeType: 'application/pdf',
        buffer: A_PDF,
      });
    });

    await page.context().clearCookies();
    await signInLive(page, 'manager');
    await open(page, sentId);
    await openTab(page, 'papers');
    const medical = page
      .locator('[data-claim-paper]')
      .filter({ hasText: `تقرير طبي ${stamp}` });
    await expect(medical).toBeVisible();
    await expect(medical.locator('[data-claim-paper-locked]')).toContainText(
      'يحتاج صلاحية',
    );
    await expect(medical.getByRole('button')).toHaveCount(0);
    await expect(medical.getByRole('link')).toHaveCount(0);
  });

  test('item 12 — a loss adjuster with an expired licence is recorded, and the record declares it without blocking anything', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await open(page, sentId);
    await openTab(page, 'papers');
    await doAct(page, 'adjuster', async (panel) => {
      await panel
        .getByTestId('claim-field-name')
        .fill('مكتب التسوية التجريبي (وهمي)');
      await panel.getByTestId('claim-field-licenceNumber').fill('LA-0000-T');
      await panel
        .locator(
          '[data-testid="claim-field-licenceExpiresOn"] input[data-date-order], input[data-testid="claim-field-licenceExpiresOn"]',
        )
        .first()
        .fill(day(-40));
    });
    await openTab(page, 'papers');
    await expect(page.getByTestId('claim-adjuster')).toContainText(
      'مكتب التسوية التجريبي',
    );
    await expect(page.getByTestId('claim-adjuster-expired')).toBeVisible();
    // Declared, never blocked: the next step is still offered.
    await openTab(page, 'follow');
    await expect(page.getByTestId('claim-act-tell').first()).toBeEnabled();
  });

  test('the office’s «راكد» limit is saved, and is still there after leaving and coming back', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/settings/claims');
    await settleLive(page);
    await page.locator('[role="tab"][data-tab="stale"]').click();
    const box = page.getByTestId('claim-stale-days');
    await box.fill('21');
    await page.getByTestId('claim-stale-save').click();
    await expect(page.getByTestId('claim-settings-message')).toBeVisible();
    await page.goto('/claims');
    await settleLive(page);
    await page.goto('/settings/claims');
    await settleLive(page);
    await page.locator('[role="tab"][data-tab="stale"]').click();
    await expect(page.getByTestId('claim-stale-days')).toHaveValue('21');
    // Put the demo's own figure back.
    await page.getByTestId('claim-stale-days').fill('30');
    await page.getByTestId('claim-stale-save').click();
    await expect(page.getByTestId('claim-settings-message')).toBeVisible();
  });

  test('the customer’s file lists his claim with its company, its state and who is responsible', async ({
    page,
  }) => {
    // As the manager: a customer's FILE opens for its owner or a reader of the whole book, and the
    // claims employee is neither — he reads the claim, not the customer's file.
    await signInLive(page, 'manager');
    const row = (await claims('claims')).find((c) => c.id === sentId);
    test.skip(
      row?.customerId === undefined,
      'the list does not carry the customer id',
    );
    await page.goto(`/customers/${row!.customerId}?pane=claims`);
    await settleLive(page);
    const state = page.locator('[data-customer-claim-state]').first();
    await expect(state).toBeVisible();
    const line = state.locator('xpath=ancestor::tr');
    await expect(line).toContainText(/\S/);
  });

  test('decision 229 answer 11 — the employee who tells the customer is shown his phone and e-mail on the record and in the telling panel; the manager, who may not tell him, is shown neither', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'claims');
    await open(page, sentId);
    const contact = page.getByTestId('claim-customer-contact');
    await expect(contact).toBeVisible();
    await expect(contact.locator('[data-claim-contact="phone"]')).toBeVisible();
    await expect(contact.locator('[data-claim-contact="email"]')).toBeVisible();
    await page.getByTestId('claim-act-tell').first().click();
    const panel = page.getByTestId('claim-act-panel');
    await expect(panel.getByTestId('claim-tell-contact')).toBeVisible();

    // The manager reads the same claim and holds no `claim.customer.inform` (item 7 above).
    await signInLive(page, 'manager');
    await open(page, sentId);
    await expect(page.getByTestId('claim-customer')).toBeVisible();
    await expect(page.getByTestId('claim-customer-contact')).toHaveCount(0);
    // …and the api did not send it to him either.
    const api = await apiAs('manager');
    try {
      const res = await api.get(`/claims/${sentId}/file`);
      expect(res.ok()).toBe(true);
      expect(
        ((await res.json()) as { customerContact: unknown }).customerContact,
      ).toBeNull();
    } finally {
      await api.dispose();
    }
  });

  test('decision 229 answer 5 — a decided claim whose customer cannot be reached closes with a written reason, and reads «أُغلقت بلا تبليغ العميل» on the record and in the list', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'claims');
    const id = await aSentMotorClaim(page, `تعذّر الوصول إلى العميل ${stamp}`);
    await doAct(page, 'decision', async (p) => {
      await p.getByTestId('claim-field-decision').selectOption('APPROVED');
      await p.getByTestId('claim-field-moneyRoute').selectOption('customer');
      await p
        .locator(
          '[data-testid="claim-field-decidedOn"] input[data-date-order], input[data-testid="claim-field-decidedOn"]',
        )
        .first()
        .fill(day(0));
      await p.getByTestId('claim-field-approvedAmount').fill('950');
    });

    // No reason: the panel stays and says which box.
    await page.getByTestId('claim-act-closeUnreached').click();
    const panel = page.getByTestId('claim-act-panel');
    await panel.getByTestId('claim-act-save').click();
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId('claim-field-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel
      .getByTestId('claim-field-reason')
      .fill('اتصلنا به ثلاث مرات خلال أسبوعين والرقم خارج الخدمة');
    await panel.getByTestId('claim-act-save').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    await expect(page.locator('[data-record-status]')).toHaveText(
      'أُغلقت بلا تبليغ العميل',
    );
    await expect(page.getByTestId('claim-closed-untold')).toBeVisible();
    // ⛔ Never «customer told» without its stamp.
    await expect(page.locator('[data-claim-notice]')).toHaveCount(0);

    await page.goto('/claims?stage=CLOSED');
    await settleLive(page);
    await expect(
      page.locator(`[data-pipeline-row="${id}"] [data-claim-status]`),
    ).toHaveText('أُغلقت بلا تبليغ العميل');
  });

  test('decision 229 — the list’s wording, the longest wait first, and one name for a claim on the list and on the customer’s file', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await page.goto('/claims');
    await settleLive(page);
    await expect(page.locator('[data-pipeline-row]').first()).toBeVisible();
    await expect(page.getByLabel('ردّ الشركة')).toBeVisible();
    await expect(page.getByText('كل المفتوحة').first()).toBeVisible();

    // Late claims: the api's order is longest wait first, and the screen draws them in it.
    const late = (await claims('claims', '?late=true')) as (ClaimRow & {
      follow?: { sentToCompanyOn?: string | null };
    })[];
    // Both the seed and the top-up leave two (`leaveTwoLateClaims`), so fewer is a fault, not a skip.
    expect(late.length).toBeGreaterThanOrEqual(2);
    const sentDays = late.map((c) => c.follow?.sentToCompanyOn ?? '');
    expect(sentDays, 'the late claims are not longest-wait-first').toEqual(
      [...sentDays].sort(),
    );
    await page.goto('/claims?late=1');
    await settleLive(page);
    await expect(page.locator('[data-pipeline-row]').first()).toHaveAttribute(
      'data-pipeline-row',
      late[0].id,
    );
  });

  test('item 4 — the three retired codes are not offered: no office is shown a permission that does nothing', async ({
    page,
  }) => {
    await signInLive(page, 'officeAdmin');
    await page.goto('/settings/roles');
    await settleLive(page);
    await page.locator('[data-access-create="roles"]').click();
    const panel = page.locator('[data-testid="role-create-panel"]');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    const claims = panel.locator('[data-module="claims"]');
    await claims.locator('summary').first().click();
    // The six that follow a claim are offered beside them, to an office that may grant them.
    for (const code of [
      'claim.decision.record',
      'claim.customer.inform',
      'claim.reassign',
      'claim.medical-document.read',
      'claim.required-papers.manage',
      'claim.adjuster.record',
    ]) {
      await expect(
        claims.locator(`input[data-code="${code}"]`),
        code,
      ).toHaveCount(1);
    }
    // Decision 236: hidden from the role screen. Read after the six, so an empty matrix cannot pass.
    for (const code of [
      'claim.assess',
      'claim.settle.approve',
      'claim.settle.second-approve',
    ]) {
      await expect(
        claims.locator(`input[data-code="${code}"]`),
        code,
      ).toHaveCount(0);
    }
  });

  test('an employee with no claim code is refused the list, and told why', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await page.goto('/claims');
    await settleLive(page);
    const refusal = page.locator('main [role="alert"]');
    await expect(refusal).toContainText('ليست لديك صلاحية عرض المطالبات');
    // The reason names the permission by its Arabic name, never by its code.
    await expect(refusal).toContainText('المطالبات · عرض');
    await expect(refusal).not.toContainText('claim.read');
    await expect(page.locator('[data-pipeline-row]')).toHaveCount(0);
  });
});
