import { expect, test, type Locator, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import {
  apiFor,
  fillDate,
  freshCustomers,
  getJson,
  pickCustomer,
  saveAndClose,
} from '../support/broker-relations-live';
import { day, openTab } from '../support/claims-live';
import { expectNone } from '../support/anchored';

/**
 * MODULE 12 — WHAT WAS LEFT FROM MODULES 15 (decision 235) AND 3 (decision 234), on the real api.
 *
 * Nothing here intercepts a request. The api is asked directly to make the rows an act needs (a
 * company with no owner, an amendment waiting to be applied) and to read what was stored; the act
 * an item is about is always performed on the screen. Items carry the numbers of the walk paper's
 * «Left from» table. Item 4 in full (thirty-four routes, by name, files opened) is
 * `apps/api/test/module-15-no-tipping-off.e2e-spec.ts`; here a planted case is looked for on the
 * live api's own reading routes.
 *
 * Serial: items 7, 9 and 10 follow one company from its first file to its approval gate.
 */

const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const WORD = Array.from(
  { length: 7 },
  () => LETTERS[Math.floor(Math.random() * LETTERS.length)],
).join('');
const COMPANY = `شركة ${WORD} للتجارة`;
const REJECTION = 'السجل التجاري المرفق غير مقروء';
const NO_OWNER_WHY = 'شركة مملوكة بالكامل لجهة حكومية';

let companyId = '';
let firstFileId = '';

interface KycRow {
  id: string;
  status: string;
  rejectionReason: string | null;
  rejectedByName: string | null;
}

async function kycFiles(): Promise<KycRow[]> {
  const { status, body } = await getJson<{ items: KycRow[] }>(
    'compliance',
    `/kyc-records?customerId=${companyId}`,
  );
  expect(status, 'GET /kyc-records').toBe(200);
  return body.items;
}

/** The company's row in the compliance queue, opened fresh. */
async function queueRow(page: Page): Promise<Locator> {
  await page.goto('/customers/kyc-queue');
  await settleLive(page);
  const row = page
    .locator('[data-pipeline="kyc-queue"] tbody tr')
    .filter({ hasText: WORD });
  await expect(row).toBeVisible({ timeout: 30_000 });
  return row;
}

test.use({ timezoneId: 'Asia/Amman' });

test.describe('live — module 12: what was left from modules 15 and 3', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);

    const api = await apiFor('sales');
    try {
      const made = await api.post('/customers', {
        data: {
          customerType: 'CORPORATE',
          legalName: COMPANY,
          registrationNumber: `REG-${Date.now()}`,
          registeredAddress: 'عمّان، العبدلي',
          natureOfBusiness: 'تجارة عامة',
          nationality: 'JO',
          contactPhone: '+962790000055',
          contactEmail: `m12.${Date.now()}@example.test`,
          languagePreference: 'AR',
        },
      });
      expect(made.status(), await made.text()).toBe(201);
      companyId = ((await made.json()) as { id: string }).id;
      const lists = (await (await api.get('/customers/form-lists')).json()) as {
        legalForms: { code: string }[];
      };
      const details = await api.patch(`/customers/${companyId}/file-details`, {
        data: {
          legalFormCode: lists.legalForms[0].code,
          capitalAmount: '125000',
          registrationDate: '2012-03-04',
          establishmentNationalNumber: Date.now().toString().slice(-9),
          seniorManagementNames: ['سامر الخطيب'],
          relationshipPurpose: 'تأمين المستودعات',
          country: 'JO',
        },
      });
      expect(details.status(), await details.text()).toBe(200);
      const file = await api.post(`/customers/${companyId}/kyc`);
      expect(file.status(), await file.text()).toBe(201);
      firstFileId = ((await file.json()) as { id: string }).id;
    } finally {
      await api.dispose();
    }
  });

  test('item 1 — before an amendment is applied the employee is told what is wrong with the customer’s screening, writes his reason, and the act goes on', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('placement');
    let policy: { id: string; opportunityId: string } | undefined;
    let endorsementId = '';
    try {
      for (let index = 0; index < 6 && !policy; index += 1) {
        const res = await api.get(`/policies?page=${index}`);
        expect(res.status()).toBe(200);
        const { items } = (await res.json()) as {
          items: {
            id: string;
            status: string;
            opportunityId: string;
            inceptionDate: string | null;
            expiryDate: string | null;
            gatePolicyId?: string | null;
          }[];
        };
        // One whose cover has begun and not ended: a renewal issued ahead refuses an amendment dated today,
        // and so does a policy whose last day has passed, whatever its stored state says. And one the
        // office issued: a change to a policy that came through the portal is answered there (module 19).
        policy = items.find(
          (p) =>
            p.status === 'ACTIVE' &&
            !p.gatePolicyId &&
            p.inceptionDate !== null &&
            p.inceptionDate.slice(0, 10) <= day(0) &&
            p.expiryDate !== null &&
            p.expiryDate.slice(0, 10) > day(0),
        );
        if (items.length === 0) break;
      }
      expect(policy, 'an active policy in the demo office').toBeDefined();
      const made = await api.post(`/policies/${policy!.id}/endorsements`, {
        data: {
          type: 'POSITIVE',
          changeType: 'sum_insured_increase',
          premiumAmount: '12.500',
          effectiveFrom: day(0),
        },
      });
      expect(made.status(), await made.text()).toBe(201);
      endorsementId = ((await made.json()) as { id: string }).id;
      for (const step of ['advance', 'advance', 'calculate-adjustment']) {
        const res = await api.post(`/endorsements/${endorsementId}/${step}`);
        expect(res.status(), `${step}: ${await res.text()}`).toBe(201);
      }
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'placement');
    await page.goto(
      `/opportunities/${policy!.opportunityId}?pane=endorsements`,
    );
    await settleLive(page);
    const apply = page
      .getByRole('button', { name: 'تطبيق', exact: true })
      .first();
    await apply.click();
    const panel = page.getByTestId('screening-warning-panel');
    await expect(panel).toBeVisible({ timeout: 20_000 });
    await expect(
      panel.getByTestId('screening-warning-conditions'),
    ).toBeVisible();
    // An office reads Arabic: no condition is drawn as the api's own code word.
    await expect(panel).not.toContainText(/[A-Z]{3,}_[A-Z_]{3,}/);

    // Wrong input: nothing written — the box is named and nothing is sent.
    await panel.getByTestId('screening-warning-continue').click();
    await expect(panel.getByTestId('screening-warning-reason')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    const why = `العميل معروف لدى المكتب ${WORD}`;
    await panel.getByTestId('screening-warning-reason').fill(why);
    await panel.getByTestId('screening-warning-continue').click();
    await expect(panel).toBeHidden({ timeout: 20_000 });

    // ⛔ It never blocks: the amendment is applied.
    await expect
      .poll(
        async () =>
          (
            await getJson<{ status: string }>(
              'placement',
              `/endorsements/${endorsementId}`,
            )
          ).body.status,
        { timeout: 30_000 },
      )
      .toBe('APPLIED');

    // And the warning is on the compliance officer's tab with the reason and a link to the file.
    await signInLive(page, 'compliance');
    await page.goto('/screening-coverage');
    await settleLive(page);
    await openTab(page, 'warnings');
    const kept = page
      .getByTestId('operation-warnings-list')
      .locator('[data-operation-warning]')
      .filter({ hasText: why });
    await expect(kept).toBeVisible({ timeout: 20_000 });
    await expect(kept.locator('[data-warning-reason]')).toContainText(why);
    await expect(kept.locator('[data-warning-record]')).toHaveAttribute(
      'href',
      new RegExp(`/opportunities/${policy!.opportunityId}`),
    );
  });

  test('items 2 and 3 — a check that could not run reads «غير محدَّدة», never «عادية», and the system’s own sentence is Arabic', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const api = await apiFor('sales');
    try {
      const sent = await api.post(`/kyc-records/${firstFileId}/submit`);
      expect(sent.status(), await sent.text()).toBe(201);
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'compliance');
    const row = await queueRow(page);
    await row.getByRole('button', { name: 'تشغيل الفحص' }).click();
    await expect(row.locator('[data-testid^="kyc-approve-"]')).toBeVisible({
      timeout: 60_000,
    });

    // Whether a check could run depends on the lists of the machine; the demo office always holds
    // files whose check did not, so the act reads one of those instead of assuming this company's. A level a person set, or a
    // match, IS determined — such a file is not the one this act is about.
    const { body: queue } = await getJson<{
      items: { id: string; customerId: string }[];
    }>('compliance', '/kyc-records?page=0&pageSize=50');
    let unchecked: string | undefined;
    for (const file of queue.items) {
      const { body } = await getJson<{
        level: string | null;
        levelDetermined?: boolean;
      }>('compliance', `/risk-rating-reviews?kycRecordId=${file.id}`);
      // A file sent and not screened yet has no level at all; it is not this act's file either.
      if (body.level !== null && body.levelDetermined === false) {
        unchecked = file.customerId;
        break;
      }
    }
    expect(unchecked, 'a file whose check could not run').toBeDefined();

    await page.goto(`/customers/${unchecked}?pane=kyc`);
    await settleLive(page);
    const badge = page.locator('[data-risk-level-determined]');
    await expect(badge).toHaveAttribute('data-risk-level-determined', 'false');
    await expect(badge).toContainText('غير محدَّدة');
    await expect(badge).not.toContainText('عادية');
    await expect(page.getByTestId('risk-no-check-ran')).toBeVisible();
    await expect(page.locator('[data-risk-row-reason]').first()).toContainText(
      'تلقائي:',
    );
    await expect(page.locator('main')).not.toContainText('Automatic:');
  });

  test('item 4 — a planted suspicion is on none of the reading routes an ordinary employee has', async () => {
    test.setTimeout(180_000);
    const mark = `TIP${Date.now().toString(36).toUpperCase()}`;
    const reporter = await apiFor('claims');
    try {
      const sent = await reporter.post('/suspicion-reports', {
        data: {
          subjectName: COMPANY,
          customerId: companyId,
          description: `بلاغ تجريبي للمشي ${mark}`,
        },
      });
      expect(sent.status(), await sent.text()).toBe(201);
      // The reporter himself is told only that it arrived.
      expect(await sent.text()).not.toContain(mark);
    } finally {
      await reporter.dispose();
    }
    const manager = await apiFor('manager');
    try {
      for (const path of [
        `/customers/${companyId}`,
        `/customers/${companyId}/360-view`,
        `/customers/${companyId}/interactions`,
        `/customers/search?q=${encodeURIComponent(WORD)}`,
        '/customers?page=0',
        '/complaints',
        '/home',
        '/daily-activity-report',
      ]) {
        const res = await manager.get(path);
        expect(res.status(), path).toBe(200);
        const text = await res.text();
        expect(text, path).not.toContain(mark);
        expect(text.toLowerCase(), path).not.toContain('suspicion');
      }
    } finally {
      await manager.dispose();
    }
  });

  test('item 5 — an optional box that is cleared is cleared: the other broker’s licence end date', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const [customer] = await freshCustomers(1);
    const subject = `عمل مشترك ${WORD}`;
    await signInLive(page, 'manager');
    await page.goto('/co-brokerage');
    await settleLive(page);
    await page.getByTestId('co-brokerage-new').click();
    const panel = page.getByTestId('co-brokerage-panel');
    await pickCustomer(page, panel, customer);
    await panel.getByTestId('co-insurer').selectOption({ index: 1 });
    await panel.getByTestId('co-subject').fill(subject);
    await panel
      .getByTestId('co-other-broker')
      .fill('مكتب تجريبي للوساطة (وهمي)');
    await panel.getByTestId('co-licence-number').fill(`DEMO-${Date.now()}`);
    await fillDate(panel, 'co-licence-expires', day(200));
    for (const condition of [
      'customerConsent',
      'insurerConsent',
      'signedAgreement',
    ])
      await panel
        .getByTestId(`co-reason-${condition}`)
        .fill('الورقة عند الوسيط الآخر للتوقيع.');
    await panel.getByTestId('co-our-share').fill('60');
    await panel.getByTestId('co-their-share').fill('40');
    await saveAndClose(page, panel, 'co-save', 'co-brokerage-message');

    const stored = async () =>
      (
        await getJson<{
          items: {
            id: string;
            subject: string;
            ourSharePercent: string | null;
            otherSharePercent: string | null;
          }[];
        }>(
          'manager',
          `/co-brokerage-agreements?customerId=${customer.id}&pageSize=200`,
        )
      ).body.items.find((a) => a.subject === subject);
    const before = await stored();
    expect(before, 'the agreement was recorded').toBeDefined();
    expect(before!.ourSharePercent).not.toBeNull();

    await page.getByTestId(`co-complete-${before!.id}`).click();
    await expect(panel).toBeVisible();
    await panel.getByTestId('co-our-share').fill('');
    await panel.getByTestId('co-their-share').fill('');
    await saveAndClose(page, panel, 'co-save', 'co-brokerage-message');
    const after = await stored();
    expect(after!.ourSharePercent).toBeNull();
    expect(after!.otherSharePercent).toBeNull();

    // Leave and come back: the boxes are still empty.
    await page.reload();
    await settleLive(page);
    await page.getByTestId(`co-complete-${before!.id}`).click();
    await expect(panel.getByTestId('co-our-share')).toHaveValue('');
  });

  test('item 6 — the national list is named in words with its date, never by its code', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    await page.goto('/watchlist-national');
    await settleLive(page);
    await openTab(page, 'age');
    const age = page.locator('[data-list-age-row="JO_NATIONAL"]');
    await expect(age).toBeVisible();
    await expect(age).not.toContainText('JO_NATIONAL');
    await page.goto('/screening-coverage');
    await settleLive(page);
    await openTab(page, 'all');
    await expect(page.locator('[data-coverage-row]').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText('JO_NATIONAL');
  });

  test('items 7 and 8 — refusing a file is a side panel that asks for the reason, and the queue claims the sanctions check alone', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'compliance');
    const row = await queueRow(page);
    await expect(page.locator('main')).not.toContainText('غسل الأموال');
    // The row itself has no box to write in.
    await expectNone(
      row.locator('textarea'),
      row.getByTestId(`kyc-reject-${firstFileId}`),
    );

    // Accepting a hold is a panel too: opened, read and closed with nothing done.
    await page
      .locator('[data-pipeline="kyc-queue"] tbody tr')
      .filter({ hasText: 'يلزم قبول مكتوب قبل الاعتماد' })
      .locator('button[data-testid^="kyc-approve-"]')
      .first()
      .click();
    const accept = page.getByTestId('kyc-hold-accept-panel');
    await expect(accept).toBeVisible();
    await accept.locator('[data-side-panel-close]').click();
    await expect(accept).toBeHidden();

    await row.getByTestId(`kyc-reject-${firstFileId}`).click();
    const panel = page.getByTestId('kyc-reject-panel');
    await panel.getByTestId('kyc-reject-submit').click();
    const box = panel.getByTestId(`kyc-reject-reason-${firstFileId}`);
    await expect(box).toHaveAttribute('aria-invalid', 'true');
    await box.fill(REJECTION);
    await panel.getByTestId('kyc-reject-submit').click();
    await expect(panel).toBeHidden({ timeout: 30_000 });
    expect((await kycFiles()).find((f) => f.id === firstFileId)?.status).toBe(
      'REJECTED',
    );
  });

  test('item 9 — the responsible employee reads who refused the file and why, and sends a new one; the refusal stays', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await page.goto(`/customers/${companyId}`);
    await settleLive(page);
    const line = page.locator(`[data-kyc-rejection="${firstFileId}"]`);
    await expect(line.locator('[data-kyc-rejection-reason]')).toContainText(
      REJECTION,
    );
    await expect(line.locator('[data-kyc-rejection-by]')).not.toHaveText('');
    await page.getByTestId('kyc-resend').click();
    await expect
      .poll(async () => (await kycFiles()).length, { timeout: 30_000 })
      .toBe(2);

    const files = await kycFiles();
    const old = files.find((f) => f.id === firstFileId)!;
    expect(old.status).toBe('REJECTED');
    expect(old.rejectionReason).toBe(REJECTION);
    expect(old.rejectedByName).toBeTruthy();
    await page.reload();
    await settleLive(page);
    await expect(line.locator('[data-kyc-rejection-reason]')).toContainText(
      REJECTION,
    );
  });

  test('item 10 — a company with no recorded owner is not approved until the reason is written', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const fresh = (await kycFiles()).find((f) => f.id !== firstFileId);
    expect(fresh, 'item 9 opened a second file').toBeDefined();
    await signInLive(page, 'compliance');
    const row = await queueRow(page);
    await row.getByRole('button', { name: 'تشغيل الفحص' }).click();
    await expect(row.getByTestId(`kyc-approve-${fresh!.id}`)).toBeVisible({
      timeout: 60_000,
    });
    const api = await apiFor('compliance');
    try {
      const refused = await api.post(`/kyc-records/${fresh!.id}/approve`, {
        data: { screeningHoldReason: 'راجعتُ نتيجة الفحص يدوياً ولا تطابق.' },
      });
      expect(refused.status()).toBe(422);
      expect(((await refused.json()) as { code: string }).code).toBe(
        'KYC_COMPANY_NEEDS_OWNER_OR_REASON',
      );
    } finally {
      await api.dispose();
    }

    await signInLive(page, 'sales');
    await page.goto(`/customers/${companyId}`);
    await settleLive(page);
    const card = page.getByTestId('no-owner-reason');
    await expect(card.locator('[data-no-owner-needed]')).toBeVisible();
    await card.getByTestId('no-owner-reason-open').click();
    const panel = page.getByTestId('no-owner-reason-panel');
    await panel.getByTestId('no-owner-reason-save').click();
    await expect(panel.getByTestId('no-owner-reason-box')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await panel.getByTestId('no-owner-reason-box').fill(NO_OWNER_WHY);
    await panel.getByTestId('no-owner-reason-save').click();
    await expect(
      card.locator('[data-no-owner-reason-on-record]'),
    ).toContainText(NO_OWNER_WHY, { timeout: 30_000 });
    await expect(card.locator('[data-no-owner-reason-by]')).not.toHaveText('');

    const again = await apiFor('compliance');
    try {
      const approved = await again.post(`/kyc-records/${fresh!.id}/approve`, {
        data: { screeningHoldReason: 'راجعتُ نتيجة الفحص يدوياً ولا تطابق.' },
      });
      expect(approved.status(), await approved.text()).toBe(201);
    } finally {
      await again.dispose();
    }
  });

  test('item 11 — one term for a public position: an owner who holds one is marked «شخص سياسي ممثل للمخاطر»', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const api = await apiFor('sales');
    try {
      const made = await api.post(`/customers/${companyId}/ubos`, {
        data: {
          givenName: 'نبيل',
          familyName: WORD,
          nationality: 'IQ',
          passportNumber: `Q${Date.now().toString().slice(-8)}`,
          address: 'عمّان، خلدا',
          ownershipPercent: 60,
          isPep: true,
        },
      });
      expect(made.status(), await made.text()).toBe(201);
    } finally {
      await api.dispose();
    }
    await signInLive(page, 'sales');
    await page.goto(`/customers/${companyId}`);
    await settleLive(page);
    const main = page.locator('main');
    await expect(main).toContainText('شخص سياسي ممثل للمخاطر');
    await expect(main).not.toContainText('معرض للمخاطر');
    await expect(main).not.toContainText('معرّض للمخاطر');
  });
});
