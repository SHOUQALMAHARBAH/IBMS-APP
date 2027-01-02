import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_COMPANY_ONE,
  LIVE_COMPANY_THREE,
  LIVE_ORG_SLUG,
  liveAccessToken,
  liveStackReason,
  settleLive,
  signInLive,
  type LiveActor,
} from '../support/live';
import { expectAbsentWithin } from '../support/anchored';
import { openDropdown } from '../support/pick';

/**
 * MODULE 19 PART 1 — WHAT WAS LEFT, BEFORE MODULE 10. Three acts against the REAL api on the
 * walk database, each as the person who performs it:
 *
 *   item 1  A REAL OFFICE CAN USE THE PORTAL. An insurer record the seed did NOT link is linked
 *           on its own file — the registered company chosen by its Arabic name, its registration
 *           number shown to confirm, and what changes said before the button — then a request is
 *           sent to it through the portal and the company receives it. Unlinked with a written
 *           reason, the open request keeps the route it was sent by.
 *   item 2  DECISION 222 RULING 1. While a price waits for the company's own approval, the
 *           office reads «قيد الاكتتاب» and never «العرض جاهز».
 *   item 4  DECISION 221 RULING 3. The fictional sample form's boxes for the national number,
 *           the establishment number, the phone, the e-mail and the address arrive filled from
 *           the customer's file where the file holds them — and somebody else's number does not.
 *
 * ⚠️ The company the office links to is the THIRD demo company, which `seed:demo` registers and
 * links to no office: a real office meets a registered company exactly so.
 */

const NAME_ONE = 'شركة التأمين التجريبية الأولى (وهمية)';
const NAME_TWO = 'شركة التأمين التجريبية الثانية (وهمية)';
const NAME_THREE = 'شركة التأمين التجريبية الثالثة (وهمية)';
const COMPANY_THREE_ID = '19c10000-0000-4000-8000-0000000019c1';
const COMPANY_THREE_REGISTRATION = 'تجريبي-0003';
/** The lines the first demo company offers, so the request meets its sample form. */
const SAMPLE_FORM_LINES = [
  'Motor Fleet',
  'Property All Risks',
  'Public Liability',
];

const day = (offset: number): string =>
  new Date(Date.now() + offset * 86_400_000).toISOString().split('T')[0];

async function apiAs(
  actor: LiveActor,
  orgSlug: string = LIVE_ORG_SLUG,
): Promise<APIRequestContext> {
  return playwrightRequest.newContext({
    baseURL: LIVE_API_URL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${await liveAccessToken(actor, orgSlug)}`,
    },
  });
}

async function json<T>(
  res: Awaited<ReturnType<APIRequestContext['get']>>,
  what: string,
): Promise<T> {
  expect(
    res.ok(),
    `${what} answered ${res.status()}: ${(await res.text()).slice(0, 300)}`,
  ).toBe(true);
  return (await res.json()) as T;
}

interface Selectable {
  id: string;
  name: string;
  nameAr: string | null;
}

/** A ready opportunity and one of its lines; `only` narrows the line to a given set. */
async function readyLine(
  placement: APIRequestContext,
  only: readonly string[] | null,
): Promise<{ opportunityId: string; customerId: string; line: string }> {
  const ready = await json<{ items: { id: string; customerId: string }[] }>(
    await placement.get('/opportunities?readyForRfq=true&pageSize=50'),
    'GET /opportunities?readyForRfq=true',
  );
  for (const candidate of ready.items) {
    const lines = await json<{ insuranceLine: string }[]>(
      await placement.get(
        `/rfqs/available-lines?opportunityId=${candidate.id}`,
      ),
      'GET /rfqs/available-lines',
    );
    const line = lines.find(
      (l) => only === null || only.includes(l.insuranceLine),
    );
    if (line) {
      return {
        opportunityId: candidate.id,
        customerId: candidate.customerId,
        line: line.insuranceLine,
      };
    }
  }
  throw new Error(
    only === null
      ? 'no opportunity is ready for a request'
      : `no ready opportunity has a line among ${only.join(', ')}`,
  );
}

async function selectable(placement: APIRequestContext): Promise<Selectable[]> {
  return json<Selectable[]>(
    await placement.get('/rfqs/selectable-insurers'),
    'GET /rfqs/selectable-insurers',
  );
}

const named = (rows: Selectable[], wanted: string): Selectable => {
  const row = rows.find((r) => (r.nameAr ?? r.name).trim() === wanted);
  expect(row, `«${wanted}» is not one of this office’s companies`).toBeTruthy();
  return row!;
};

async function submissionsOf(
  placement: APIRequestContext,
  rfqId: string,
): Promise<Map<string, string>> {
  const view = await json<{
    lines: { submissionId: string; insurerId: string }[];
  }>(
    await placement.get(`/rfqs/${rfqId}/send-readiness`),
    'GET /rfqs/:id/send-readiness',
  );
  return new Map(view.lines.map((l) => [l.insurerId, l.submissionId]));
}

async function consent(
  placement: APIRequestContext,
  customerId: string,
  insurerId: string,
) {
  await json(
    await placement.post('/consent-records', {
      data: {
        customerId,
        insurerId,
        purpose: 'SHARING_WITH_INSURER',
        granted: true,
        channel: 'IN_PERSON',
      },
    }),
    'POST /consent-records',
  );
}

async function openInsurerFile(page: Page, insurerId: string) {
  await page.goto(`/insurers/${insurerId}`);
  await settleLive(page);
  const link = page.locator('[data-insurer-company-link]');
  await expect(
    link,
    'the link section is not on the insurer’s file',
  ).toBeVisible({ timeout: 30_000 });
  return link;
}

async function openOfficeRequest(page: Page, rfqId: string) {
  await page.goto(`/rfqs/${rfqId}`);
  await settleLive(page);
  await expect(page.getByTestId('rfq-gate')).toBeVisible({ timeout: 30_000 });
}

test.describe('live — module 19 part 1: what was left', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  const stamp = String(Date.now()).slice(-9);
  const ownNameAr = `شركة سجّلها المكتب ${stamp}`;
  let ownInsurerId = '';
  let rfqId = '';
  let requestNumber = '';
  let ownSubmission = '';

  // Item 1 is ONE story in three steps — a later step reads what an earlier one wrote. The two
  // acts after it stand on their own, so a failure here does not stop them being walked.
  test.describe('item 1 — the link', () => {
    test.describe.configure({ mode: 'serial' });
    test('item 1 — an insurer the seed did not link is linked on its own file: the company is chosen by its Arabic name, its registration number confirms it, and what changes is said first', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      // ARRANGE — a company this office registers itself, by the product's own route.
      const admin = await apiAs('officeAdmin');
      try {
        const created = await json<{ id: string }>(
          await admin.post('/insurers', {
            data: {
              legalName: `Office-registered company ${stamp}`,
              legalNameAr: ownNameAr,
              structure: 'CONVENTIONAL',
              companyPhone: '+962 6 400 0000',
              companyEmail: `own-${stamp}@example.test`,
            },
          }),
          'POST /insurers',
        );
        ownInsurerId = created.id;
      } finally {
        await admin.dispose();
      }

      await signInLive(page, 'officeAdmin');
      const section = await openInsurerFile(page, ownInsurerId);
      // The file says, before anything is done, that it is not linked — and what that means.
      await expect(section).toHaveAttribute(
        'data-insurer-company-link',
        'not-linked',
      );
      await expect(section).toContainText('غير مربوط بشركة مسجَّلة');
      await expect(section).toContainText('تُسلَّم بملف يُنزَّل');

      await section.locator('[data-insurer-link-open]').click();
      const panel = page.getByTestId('insurer-company-link-panel');
      await expect(panel).toBeVisible({ timeout: 20_000 });
      // WHAT CHANGES, BEFORE THE CHOICE: the company answers for its own details from here on.
      const changes = panel.locator('[data-insurer-link-what-changes]');
      await expect(changes).toContainText('تجيب عنها الشركة نفسها');
      await expect(changes).toContainText('عبر البوابة');
      await expect(changes).toContainText('يبقى على الطريق الذي أُرسل به');

      // Confirming with nothing chosen links nothing, and says what is missing.
      await panel.locator('[data-insurer-link-submit]').click();
      await expect(panel.locator('[data-insurer-link-error]')).toContainText(
        'اختر الشركة المسجَّلة أولاً.',
      );

      // CHOSEN BY ITS ARABIC NAME…
      const pick = panel.getByTestId('insurer-company-link-pick');
      await openDropdown(pick);
      await pick.locator('[data-pick-search]').fill('التجريبية الثالثة');
      const option = pick.locator(`[data-pick-option="${COMPANY_THREE_ID}"]`);
      await expect(option).toContainText(NAME_THREE);
      await option.click();
      // …AND ITS REGISTRATION NUMBER IS SHOWN TO CONFIRM.
      const chosen = panel.locator('[data-insurer-link-chosen]');
      await expect(chosen).toContainText(NAME_THREE);
      await expect(chosen.locator('[data-company-registration-no]')).toHaveText(
        COMPANY_THREE_REGISTRATION,
      );

      await panel.locator('[data-insurer-link-submit]').click();
      await expect(panel).toBeHidden({ timeout: 20_000 });
      await expect(section).toHaveAttribute(
        'data-insurer-company-link',
        'linked',
      );
      await expect(section.locator('[data-insurer-linked-company]')).toHaveText(
        NAME_THREE,
      );
      await expect(
        section.locator('[data-company-registration-no]'),
      ).toHaveText(COMPANY_THREE_REGISTRATION);
      // The link button is gone and the unlink button is there: one act at a time.
      await expect(section.locator('[data-insurer-link-open]')).toHaveCount(0);
      await expect(section.locator('[data-insurer-unlink-open]')).toBeVisible();
    });

    test('item 1 — the request then goes THROUGH THE PORTAL to that company, and the company receives it', async ({
      page,
    }) => {
      test.setTimeout(300_000);
      const placement = await apiAs('placement');
      let customerId = '';
      try {
        const found = await readyLine(placement, null);
        customerId = found.customerId;
        const rows = await selectable(placement);
        const one = named(rows, NAME_ONE);
        const two = named(rows, NAME_TWO);
        // The office's own record now carries the registered company's name.
        const own = rows.find((r) => r.id === ownInsurerId);
        expect(
          own,
          'the linked record is not selectable for a request',
        ).toBeTruthy();
        const rfq = await json<{ id: string }>(
          await placement.post('/rfqs', {
            data: {
              opportunityId: found.opportunityId,
              insuranceLine: found.line,
              insurerIds: [ownInsurerId, one.id, two.id],
            },
          }),
          'POST /rfqs',
        );
        rfqId = rfq.id;
        ownSubmission = (await submissionsOf(placement, rfqId)).get(
          ownInsurerId,
        )!;
        await consent(placement, customerId, ownInsurerId);
        requestNumber = (
          await json<{ requestNumber: string }>(
            await placement.get(`/rfqs/${rfqId}`),
            'GET /rfqs/:id',
          )
        ).requestNumber;
      } finally {
        await placement.dispose();
      }

      // THE OFFICE — the route is said BEFORE sending, and the send is one button.
      await signInLive(page, 'placement');
      await openOfficeRequest(page, rfqId);
      const card = page.getByTestId('rfq-gate');
      await expect(
        card.getByTestId(`rfq-gate-route-${ownSubmission}`),
      ).toHaveAttribute('data-route', 'PORTAL');
      await card.getByTestId(`rfq-gate-send-${ownSubmission}`).click();
      await expect(
        card.getByTestId(`rfq-gate-state-${ownSubmission}`),
      ).toBeVisible({
        timeout: 30_000,
      });

      // THE COMPANY — the third one, which nobody but this office's own link pointed at.
      await page.context().clearCookies();
      await signInLive(page, 'underwriter', { orgSlug: LIVE_COMPANY_THREE });
      await page.goto('/company-gate');
      await settleLive(page);
      const list = page.locator('[data-pipeline="company-gate-requests"]');
      await expect(list).toBeVisible({ timeout: 30_000 });
      await expect(
        list.getByText(requestNumber, { exact: false }).first(),
        'the request did not reach the company the office linked',
      ).toBeVisible({ timeout: 30_000 });
    });

    test('item 1 — unlinking states its reason in writing, and the OPEN request keeps the route it was sent by', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'officeAdmin');
      const section = await openInsurerFile(page, ownInsurerId);
      await section.locator('[data-insurer-unlink-open]').click();
      const panel = page.getByTestId('insurer-company-unlink-panel');
      await expect(panel).toBeVisible({ timeout: 20_000 });
      await expect(
        panel.locator('[data-insurer-unlink-what-changes]'),
      ).toContainText('الطلب الذي أُرسل عبر البوابة يبقى عليها');

      // A reason too short to be one is refused, in its own sentence, and nothing is unlinked.
      await panel.locator('input[name="reason"]').fill('خطأ');
      await panel.locator('[data-insurer-unlink-submit]').click();
      await expect(panel.locator('[data-insurer-unlink-error]')).toContainText(
        'اكتب سبب فكّ الربط في عشرة أحرف على الأقل.',
      );
      await expect(section).toHaveAttribute(
        'data-insurer-company-link',
        'linked',
      );

      await panel
        .locator('input[name="reason"]')
        .fill('رُبط السجل للتجربة، ويُفكّ بعد التحقّق من الإرسال.');
      await panel.locator('[data-insurer-unlink-submit]').click();
      await expect(panel).toBeHidden({ timeout: 20_000 });
      await expect(section).toHaveAttribute(
        'data-insurer-company-link',
        'not-linked',
      );

      // THE OPEN REQUEST KEEPS ITS ROUTE — on the office's screen…
      await page.context().clearCookies();
      await signInLive(page, 'placement');
      await openOfficeRequest(page, rfqId);
      await expect(
        page
          .getByTestId('rfq-gate')
          .getByTestId(`rfq-gate-route-${ownSubmission}`),
      ).toHaveAttribute('data-route', 'PORTAL');
      // …and at the company, which still holds it.
      const company = await apiAs('underwriter', LIVE_COMPANY_THREE);
      try {
        const rows = await json<{ requestNumber: string }[]>(
          await company.get('/company-gate/requests'),
          'GET /company-gate/requests',
        );
        expect(rows.map((r) => r.requestNumber)).toContain(requestNumber);
      } finally {
        await company.dispose();
      }
    });
  });

  test('decision 222 ruling 1 — while a price waits for the company’s approval the office reads «قيد الاكتتاب», never «العرض جاهز»', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // ARRANGE — a request to the first company (two persons), priced and handed to the approver.
    const placement = await apiAs('placement');
    let priceRfq = '';
    let submission = '';
    let number = '';
    try {
      const found = await readyLine(placement, null);
      const rows = await selectable(placement);
      const one = named(rows, NAME_ONE);
      const two = named(rows, NAME_TWO);
      const third = rows.find((r) => r.id !== one.id && r.id !== two.id)!;
      priceRfq = (
        await json<{ id: string }>(
          await placement.post('/rfqs', {
            data: {
              opportunityId: found.opportunityId,
              insuranceLine: found.line,
              insurerIds: [one.id, two.id, third.id],
            },
          }),
          'POST /rfqs',
        )
      ).id;
      submission = (await submissionsOf(placement, priceRfq)).get(one.id)!;
      await consent(placement, found.customerId, one.id);
      await json(
        await placement.post(`/rfq-gate/rfq-insurers/${submission}/send`),
        'POST /rfq-gate/rfq-insurers/:id/send',
      );
      number = (
        await json<{ requestNumber: string }>(
          await placement.get(`/rfqs/${priceRfq}`),
          'GET /rfqs/:id',
        )
      ).requestNumber;
    } finally {
      await placement.dispose();
    }
    const underwriter = await apiAs('underwriter', LIVE_COMPANY_ONE);
    let gateId = '';
    try {
      const rows = await json<{ id: string; requestNumber: string }[]>(
        await underwriter.get('/company-gate/requests'),
        'GET /company-gate/requests',
      );
      gateId = rows.find((r) => r.requestNumber === number)!.id;
      await json(
        await underwriter.get(`/company-gate/requests/${gateId}`),
        'open',
      );
      // By hand a request goes one step at a time: review first, then underwriting.
      for (const to of ['UNDER_REVIEW', 'UNDERWRITING']) {
        await json(
          await underwriter.post(`/company-gate/requests/${gateId}/move`, {
            data: { to },
          }),
          `move to ${to}`,
        );
      }
      const drafted = await json<{ drafts: { id: string; status: string }[] }>(
        await underwriter.post(
          `/company-gate/requests/${gateId}/quotation-drafts`,
          {
            data: {
              quotationNumber: `Q-${stamp}`,
              premium: '900.000',
              fees: '20.000',
              taxes: '16.000',
              validUntil: day(20),
            },
          },
        ),
        'POST quotation-drafts',
      );
      const draftId = drafted.drafts.find((d) => d.status === 'DRAFT')!.id;
      await json(
        await underwriter.post(
          `/company-gate/quotation-drafts/${draftId}/submit`,
        ),
        'submit for approval',
      );
    } finally {
      await underwriter.dispose();
    }

    // THE COMPANY sees «العرض جاهز» — so the state is real, and the office's reading is a choice.
    await signInLive(page, 'approver', { orgSlug: LIVE_COMPANY_ONE });
    await page.goto(`/company-gate/${gateId}`);
    await settleLive(page);
    await expect(page.getByTestId('company-gate-record')).toContainText(
      'العرض جاهز',
      { timeout: 30_000 },
    );

    // THE OFFICE reads «قيد الاكتتاب», and the words «العرض جاهز» are nowhere on its request.
    await page.context().clearCookies();
    await signInLive(page, 'placement');
    await openOfficeRequest(page, priceRfq);
    const card = page.getByTestId('rfq-gate');
    const state = card.getByTestId(`rfq-gate-state-${submission}`);
    await expect(state).toContainText('قيد الاكتتاب', { timeout: 30_000 });
    await expect(state).toHaveAttribute('data-state', 'UNDERWRITING');
    await expectAbsentWithin(card, (scope) => scope.getByText('العرض جاهز'));
    await expect(
      card.getByTestId(`rfq-gate-quotations-${submission}`),
    ).toHaveCount(0);
  });

  test('decision 221 ruling 3 — the fictional sample form: the national or establishment number, the phone, the e-mail and the address arrive filled from the customer’s file; somebody else’s number does not', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const placement = await apiAs('placement');
    let formRfq = '';
    let submission = '';
    let prefilled: Record<string, string> = {};
    try {
      const found = await readyLine(placement, SAMPLE_FORM_LINES);
      const rows = await selectable(placement);
      const one = named(rows, NAME_ONE);
      const two = named(rows, NAME_TWO);
      const third = rows.find((r) => r.id !== one.id && r.id !== two.id)!;
      formRfq = (
        await json<{ id: string }>(
          await placement.post('/rfqs', {
            data: {
              opportunityId: found.opportunityId,
              insuranceLine: found.line,
              insurerIds: [one.id, two.id, third.id],
            },
          }),
          'POST /rfqs',
        )
      ).id;
      submission = (await submissionsOf(placement, formRfq)).get(one.id)!;
      prefilled = (
        await json<{ source: string; prefilled: Record<string, string> }>(
          await placement.get(`/rfq-insurers/${submission}/form`),
          'GET /rfq-insurers/:id/form',
        )
      ).prefilled;
    } finally {
      await placement.dispose();
    }

    await signInLive(page, 'placement');
    await page.goto(`/rfqs/${formRfq}`);
    await settleLive(page);
    await page.locator('[data-tab="insurers"]').click();
    const readiness = page.getByTestId('rfq-send-readiness');
    await expect(readiness).toBeVisible({ timeout: 30_000 });
    await readiness.getByTestId(`rfq-form-open-${submission}`).click();
    const form = page.getByTestId('rfq-form-panel');
    await expect(form).toBeVisible({ timeout: 20_000 });

    // The form says what it is, in its first box's own label.
    await expect(form).toContainText('نموذج تجريبي (وهمي)');
    const box = (key: string) => form.getByTestId(`rfq-form-field-${key}`);
    for (const key of [
      'insured_name',
      'national_no',
      'establishment_no',
      'phone',
      'email',
      'address',
      'driver_national_no',
    ]) {
      await expect(
        box(key),
        `the «${key}» box is not on the form`,
      ).toBeVisible();
    }

    // The name, and the number that is THIS customer's: a company has an establishment number
    // and no national number; a person the reverse. Never both.
    await expect(box('insured_name')).not.toHaveValue('');
    expect(
      (prefilled.national_no ?? '') !== '' &&
        (prefilled.establishment_no ?? '') !== '',
      'both the national and the establishment number were filled for one customer',
    ).toBe(false);
    // The phone, the e-mail and the address: each box shows exactly what the file holds.
    let filled = 0;
    for (const key of [
      'national_no',
      'establishment_no',
      'phone',
      'email',
      'address',
    ]) {
      const expected = prefilled[key] ?? '';
      await expect(box(key), `«${key}»`).toHaveValue(expected);
      if (expected !== '') filled += 1;
    }
    expect(
      filled,
      'none of the five identity boxes was filled, so the act proved nothing',
    ).toBeGreaterThanOrEqual(2);
    // ⛔ Somebody else's number is never the customer's: the driver's box stays empty.
    await expect(box('driver_national_no')).toHaveValue('');
    expect(prefilled.driver_national_no).toBeUndefined();
  });
});
