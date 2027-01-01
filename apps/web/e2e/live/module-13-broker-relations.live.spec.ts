import { expect, test } from '@playwright/test';
import {
  LIVE_API_URL,
  LIVE_ORG_SLUG_B,
  liveStackReason,
  settleLive,
  signInLive,
} from '../support/live';
import { day, openTab } from '../support/claims-live';
import { expectAbsentWithin } from '../support/anchored';
import {
  A_PDF,
  apiFor,
  fillDate,
  freshCustomers,
  getJson,
  moves,
  openCreatePanel,
  openMoves,
  pickCustomer,
  saveAndClose,
  tickLines,
  type LiveCustomer,
} from '../support/broker-relations-live';

/*
 * MODULE 13, PART 1 — ONE ACT PER NUMBERED ITEM, ON THE REAL API (owner decision 226 item 1).
 *
 * Each test is named by the item it proves, signs in through the product's own sign-in as the
 * person the item names, and intercepts nothing. The api is asked directly only to FIND a demo
 * row or to prove what a route answers to a request no screen can send.
 *
 * Serial, because the acts share three customers: the one who arrives in item 1 is the one whose
 * policy elsewhere is recorded in item 2 and whose two sides are read in item 4.
 */

const stamp = Date.now().toString().slice(-6);

test.use({ timezoneId: 'Asia/Amman' });

test.describe('live — module 13 part 1, one act per item', () => {
  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });
  test.describe.configure({ mode: 'serial' });

  let arriving: LiveCustomer;
  let leaving: LiveCustomer;
  let appointing: LiveCustomer;

  test('item 1 — an arrival is recorded with the customer’s own signed authorization, the form offers no office letter, and the api refuses that kind by name', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    [arriving, leaving, appointing] = await freshCustomers(3);

    await signInLive(page, 'manager');
    await openMoves(page, 'arrivals');
    const panel = await openCreatePanel(page);

    // ⛔ The rule is said on the form, and the form has NO box that could carry another kind:
    // one file box, named as the customer's authorization, and no select or radio of kinds.
    await expect(panel.getByTestId('arrival-authorization-rule')).toBeVisible();
    await expect(panel.locator('input[type="file"]')).toHaveCount(1);
    await expect(panel.locator('input[type="radio"]')).toHaveCount(0);
    // One pick-list — the company — and the lines as a searchable list of check boxes (left
    // from module 13, item 2: the Ctrl multiple select is gone). No third list to choose from.
    await expect(panel.locator('select')).toHaveCount(1);
    await expect(panel.getByTestId('arrival-lines')).toBeVisible();

    // Empty: the save is refused by the form itself and nothing is sent.
    await panel.getByTestId('arrival-save').click();
    await expect(panel).toBeVisible();
    await expect(panel.locator('[aria-invalid="true"]').first()).toBeVisible();

    await pickCustomer(page, panel, arriving);
    await panel.getByTestId('arrival-insurer').selectOption({ index: 1 });
    await tickLines(panel, 'arrival-lines', 1);
    await fillDate(panel, 'arrival-signed-on', day(-10));
    await panel.getByTestId('arrival-file').setInputFiles(A_PDF);
    await saveAndClose(page, panel, 'arrival-save', 'broker-moves-message');

    const after = await moves('manager', arriving.id);
    expect(
      after.arrivals,
      'the arrival is on the customer’s record',
    ).toHaveLength(1);
    const arrivalId = after.arrivals[0].id;
    const card = page.locator(`[data-arrival="${arrivalId}"]`);
    await expect(card).toBeVisible();
    await expect(card).toContainText('لم تردّ الشركة بعد');

    // The signed authorization opens: the stored file comes back.
    const download = page.waitForEvent('download');
    await page.getByTestId(`arrival-paper-${arrivalId}`).click();
    expect((await download).suggestedFilename()).not.toBe('');

    // The company's answer, recorded later on the same card.
    await page.getByTestId(`arrival-company-${arrivalId}`).click();
    await expect(panel).toBeVisible();
    await fillDate(panel, 'company-told-on', day(-8));
    await panel.getByTestId('company-answer').selectOption('ACCEPTED');
    await fillDate(panel, 'company-answered-on', day(-2));
    await panel
      .getByTestId('company-answer-note')
      .fill(`وافقت الشركة ${stamp}`);
    await saveAndClose(
      page,
      panel,
      'company-answer-save',
      'broker-moves-message',
    );
    await expect(card).toContainText('قبلت الشركة');

    // Leave and come back: it is still there.
    await page.reload();
    await settleLive(page);
    await expect(card).toContainText('قبلت الشركة');

    // ⛔ ANTI-POACHING, at the api: a letter from this office is refused BY NAME, with its file
    // attached and every other box valid — so the refusal is about the kind and nothing else.
    const api = await apiFor('manager');
    try {
      const body = await getJson<{
        choices: { lines: { id: string }[]; insurers: { id: string }[] };
      }>('manager', '/broker-moves');
      const res = await api.post('/broker-moves/arrivals', {
        multipart: {
          customerId: leaving.id,
          insurerId: body.body.choices.insurers[0].id,
          lineIds: body.body.choices.lines[0].id,
          authorizationSignedOn: day(-3),
          authorizationKind: 'NEW_OFFICE_LETTER',
          file: A_PDF,
        },
      });
      expect(res.status()).toBe(422);
      expect(((await res.json()) as { code: string }).code).toBe(
        'BROKER_MOVE_NEW_OFFICE_LETTER_NOT_ACCEPTED',
      );
    } finally {
      await api.dispose();
    }
    expect((await moves('manager', leaving.id)).arrivals).toHaveLength(0);
  });

  test('item 2 — a policy held through another broker is recorded with its end date and says when its renewal opportunity opens', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openMoves(page, 'held');
    const panel = await openCreatePanel(page);
    await pickCustomer(page, panel, arriving);
    await panel.getByTestId('held-insurer').selectOption({ index: 1 });
    await panel.getByTestId('held-line').selectOption({ index: 1 });
    await panel.getByTestId('held-policy-number').fill(`OB-${stamp}`);
    await fillDate(panel, 'held-ends-on', day(200));
    await saveAndClose(page, panel, 'held-save', 'broker-moves-message');

    const after = await moves('manager', arriving.id);
    expect(after.heldPolicies).toHaveLength(1);
    const held = after.heldPolicies[0];
    expect(held.renewalOpportunityId, 'not raised 200 days ahead').toBeNull();
    const card = page.locator(`[data-held-policy="${held.id}"]`);
    await expect(card).toContainText('عند وسيط آخر');
    await expect(card).toContainText(`OB-${stamp}`);
    await expect(
      page.locator(`[data-held-renewal="${held.id}"]`),
    ).toContainText(String(after.renewalLeadDays));

    // An end date already past is refused in the panel, in Arabic, and the panel stays open.
    const again = await openCreatePanel(page);
    await pickCustomer(page, again, arriving);
    await again.getByTestId('held-insurer').selectOption({ index: 1 });
    await again.getByTestId('held-line').selectOption({ index: 2 });
    await fillDate(again, 'held-ends-on', day(-1));
    await again.getByTestId('held-save').click();
    const refusal = again.locator('[data-side-panel-error]');
    await expect(refusal).toBeVisible();
    await expect(refusal).not.toContainText(/[A-Z_]{6,}/);
    expect((await moves('manager', arriving.id)).heldPolicies).toHaveLength(1);
  });

  test('item 3 — office B is shown nothing of office A’s customer, and is answered as for a customer that does not exist', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    // Through the api, as office B's own manager: A's customer and a made-up id read the same.
    // Office B, because the item IS about the second office: it must learn nothing of the first.
    await signInLive(page, 'manager', { orgSlug: LIVE_ORG_SLUG_B });
    const seen = page.waitForResponse(
      (r) =>
        r.url().startsWith(LIVE_API_URL) &&
        r.url().includes('/broker-moves?customerId=') &&
        r.request().method() === 'GET',
    );
    await page.goto(`/broker-moves?customerId=${arriving.id}`);
    const answer = await seen;
    const forA = { status: answer.status(), body: await answer.text() };

    const unknown = '00000000-0000-4000-8000-0000000000ff';
    const seenUnknown = page.waitForResponse(
      (r) =>
        r.url().startsWith(LIVE_API_URL) &&
        r.url().includes(`/broker-moves?customerId=${unknown}`) &&
        r.request().method() === 'GET',
    );
    await page.goto(`/broker-moves?customerId=${unknown}`);
    const forNobody = await seenUnknown;
    expect(forA.status).toBe(forNobody.status());
    // The same answer for both, byte for byte: B cannot tell «A knows him» from «nobody does».
    const forNobodyBody = await forNobody.text();
    expect(forA.body).toBe(forNobodyBody);
    // And that answer is a refusal that names nobody: no row, no name, no policy.
    expect(forA.status).toBe(404);
    expect(forA.body).not.toContain(arriving.legalName);
    expect(forA.body).not.toContain('arrivals');
    // The screen says it in Arabic and shows no list.
    const said = page.locator('main [role="alert"]').first();
    await expect(said).toBeVisible();
    await expect(said).not.toContainText(/[A-Za-z]{3,}/);

    // And B's own list names nobody of A's.
    await page.goto('/broker-moves');
    await settleLive(page);
    const screen = page.getByTestId('broker-moves');
    await expect(screen).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByText(arriving.legalName, { exact: true }),
    );
  });

  test('item 4 — a customer with this office on one line and another broker on another is shown with both sides', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    // The demo seeds one such customer: a policy in force here and a policy held elsewhere.
    const all = await moves('manager');
    let both: string | undefined;
    for (const held of all.heldPolicies) {
      const own = await moves('manager', held.customer.id);
      if (own.ownPoliciesInForce.length > 0) {
        both = held.customer.id;
        break;
      }
    }
    expect(both, 'the demo holds no customer with both sides').toBeDefined();

    await signInLive(page, 'manager');
    // From his own file, by the button a reader presses.
    await page.goto(`/customers/${both}?pane=activity`);
    await settleLive(page);
    await page.getByTestId('customer-broker-moves').click();
    await expect(page).toHaveURL(/\/broker-moves\?customerId=/);
    await settleLive(page);
    await expect(page.getByTestId('broker-moves-one-customer')).toBeVisible();
    await openTab(page, 'held');
    const sides = page.getByTestId('broker-two-sides');
    await expect(sides).toBeVisible();
    await expect(sides.locator('[data-side="office"] a').first()).toBeVisible();
    // The line of the policy held HERE is named in Arabic: the stored word is English, and a
    // picture of this card showed «Motor Fleet» on an Arabic screen before the api sent the name.
    const own = await moves('manager', both);
    const lineAr = own.ownPoliciesInForce[0].insuranceLineAr ?? '';
    expect(lineAr, 'the api sent no Arabic line name').toMatch(
      /[\u0600-\u06FF]/,
    );
    await expect(sides.locator('[data-side="office"]')).toContainText(lineAr);
    await expect(
      sides.locator('[data-side="other-broker"] li').first(),
    ).toBeVisible();
  });

  test('item 5 — a departure is recorded, deletes nothing, and says where the relationship stands', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openMoves(page, 'departures');
    const panel = await openCreatePanel(page);
    await pickCustomer(page, panel, leaving);
    await tickLines(panel, 'departure-lines', 2);
    // A leaving date in the future is refused by the box itself.
    await fillDate(panel, 'departure-left-on', day(3));
    await panel.getByTestId('departure-save').click();
    await expect(panel).toBeVisible();
    await fillDate(panel, 'departure-left-on', day(-4));
    await panel
      .getByTestId('departure-note')
      .fill(`غادر إلى وسيط آخر ${stamp}`);
    await panel.getByTestId('departure-file').setInputFiles(A_PDF);
    await saveAndClose(page, panel, 'departure-save', 'broker-moves-message');

    const after = await moves('manager', leaving.id);
    expect(after.departures).toHaveLength(1);
    const card = page.locator(`[data-departure="${after.departures[0].id}"]`);
    await expect(card).toBeVisible();
    await expect(card.locator('[data-relationship]')).toBeVisible();
    // Nothing was deleted: the customer's file still opens.
    const file = await getJson<{ id: string }>(
      'manager',
      `/customers/${leaving.id}`,
    );
    expect(file.status).toBe(200);
  });

  test('item 6 — the wind-down screen, for an office whose licence is not stopped, says so and lists no contract; a reader without the code is refused by name', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'compliance');
    await page.goto('/license-wind-down');
    await settleLive(page);
    await expect(page.getByTestId('license-wind-down')).toBeVisible();
    const live = await getJson<{ stoppedAs: string; items: unknown[] }>(
      'compliance',
      '/license-wind-down',
    );
    expect(live.status).toBe(200);
    test.skip(
      live.body.stoppedAs !== 'NOT_STOPPED',
      'this walk database holds a demo office whose licence is stopped',
    );
    await expect(page.getByTestId('wind-down-standing')).toBeVisible();
    await expect(page.getByTestId('wind-down-empty')).toBeVisible();
    expect(live.body.items).toHaveLength(0);

    // Recording an arrangement while the licence is not stopped is refused by name.
    const api = await apiFor('compliance');
    try {
      const policies = await getJson<{ items: { id: string }[] }>(
        'manager',
        '/policies?page=0',
      );
      const res = await api.post(
        `/license-wind-down/${policies.body.items[0].id}/arrangements`,
        { multipart: { kind: 'INSURER' } },
      );
      expect(((await res.json()) as { code: string }).code).toBe(
        'WIND_DOWN_LICENSE_NOT_STOPPED',
      );
    } finally {
      await api.dispose();
    }

    // The claims officer holds neither code: no menu entry, and the screen names the permission.
    await signInLive(page, 'claims');
    await page.goto('/license-wind-down');
    await settleLive(page);
    await expect(page.locator('main')).toContainText(
      'يقرأ العقود المخدومة بعد وقف الترخيص',
    );
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('wind-down-standing'),
    );
  });

  test('item 7 — the signed appointment letter is uploaded, kept on the customer’s record and opens again', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await openMoves(page, 'appointments');
    const panel = await openCreatePanel(page);
    await pickCustomer(page, panel, appointing);
    await tickLines(panel, 'appointment-lines', 1);
    await fillDate(panel, 'appointment-signed-on', day(-6));
    await fillDate(panel, 'appointment-valid-from', day(-5));
    await panel.getByTestId('appointment-file').setInputFiles(A_PDF);
    await saveAndClose(page, panel, 'appointment-save', 'broker-moves-message');

    const after = await moves('manager', appointing.id);
    expect(after.appointments).toHaveLength(1);
    const id = after.appointments[0].id;
    await expect(page.locator(`[data-appointment="${id}"]`)).toContainText(
      'بلا تاريخ انتهاء',
    );
    const download = page.waitForEvent('download');
    await page.getByTestId(`appointment-letter-${id}`).click();
    expect((await download).suggestedFilename()).not.toBe('');
  });

  test('items 8 and 9 — a co-brokerage agreement is recorded with one condition met and three declared missing, completed later, its split stored; a second broker number is refused by name', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const subject = `عمل مشترك ${stamp}`;
    await signInLive(page, 'manager');
    await page.goto('/co-brokerage');
    await settleLive(page);
    await page.getByTestId('co-brokerage-new').click();
    const panel = page.getByTestId('co-brokerage-panel');
    await expect(panel).toBeVisible();

    // ⛔ Item 9 on the screen: the form has ONE box for a broker's licence number — the other
    // broker's own — and none for a number on the schedule (`module-13-screens.spec.ts`).
    await expect(panel.getByTestId('co-licence-number')).toHaveCount(1);

    await pickCustomer(page, panel, appointing);
    await panel.getByTestId('co-insurer').selectOption({ index: 1 });
    await panel.getByTestId('co-subject').fill(subject);
    await panel
      .getByTestId('co-other-broker')
      .fill('مكتب تجريبي للوساطة (وهمي)');

    // A condition with neither evidence nor reason: the api's own sentence, inside the panel.
    await panel.getByTestId('co-save').click();
    const refusal = panel.locator('[data-side-panel-error]');
    await expect(refusal).toBeVisible();
    await expect(refusal).not.toContainText(/[A-Z_]{6,}/);

    await panel.getByTestId('co-licence-number').fill(`DEMO-${stamp}`);
    await fillDate(panel, 'co-licence-expires', day(120));
    await panel
      .getByTestId('co-reason-customerConsent')
      .fill('العميل مسافر وتُوقَّع الموافقة عند عودته.');
    await panel
      .getByTestId('co-reason-insurerConsent')
      .fill('لم يصل ردّ الشركة الخطي بعد.');
    await panel
      .getByTestId('co-reason-signedAgreement')
      .fill('الاتفاقية عند الوسيط الآخر للتوقيع.');
    await panel.getByTestId('co-our-share').fill('55');
    await panel.getByTestId('co-their-share').fill('45');
    await saveAndClose(page, panel, 'co-save', 'co-brokerage-message');

    const list = await getJson<{
      items: {
        id: string;
        subject: string;
        conditionsMet: number;
        updatedAt: string;
      }[];
    }>(
      'manager',
      `/co-brokerage-agreements?customerId=${appointing.id}&pageSize=200`,
    );
    const row = list.body.items.find((a) => a.subject === subject);
    expect(row, 'the agreement is on the list').toBeDefined();
    expect(row!.conditionsMet).toBe(1);
    const card = page.locator(`[data-co-brokerage="${row!.id}"]`);
    await expect(card).toBeVisible();
    await expect(
      card.locator('[data-condition="otherBrokerLicensed"]'),
    ).toHaveAttribute('data-condition-met', 'true');
    await expect(
      card.locator('[data-condition="customerConsent"]'),
    ).toHaveAttribute('data-condition-met', 'false');
    await expect(page.locator(`[data-split="${row!.id}"]`)).toContainText('55');

    // Completed later: the customer's consent arrives as a paper.
    await page.getByTestId(`co-complete-${row!.id}`).click();
    await expect(panel).toBeVisible();
    await panel.getByTestId('co-file-customerConsent').setInputFiles(A_PDF);
    await panel.getByTestId('co-reason-customerConsent').fill('');
    await saveAndClose(page, panel, 'co-save', 'co-brokerage-message');
    await expect(
      card.locator('[data-condition="customerConsent"]'),
    ).toHaveAttribute('data-condition-met', 'true');

    // ⛔ Item 9 at the api: a second broker's number for the schedule is refused by name.
    const api = await apiFor('manager');
    try {
      const res = await api.patch(`/co-brokerage-agreements/${row!.id}`, {
        data: {
          expectedUpdatedAt: row!.updatedAt,
          secondBrokerNumberOnSchedule: 'CBJ-0002',
        },
      });
      expect(res.status()).toBe(422);
      expect(((await res.json()) as { code: string }).code).toBe(
        'CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED',
      );
    } finally {
      await api.dispose();
    }

    // The placement officer reads the list and is offered no act on it.
    await signInLive(page, 'placement');
    await page.goto('/co-brokerage');
    await settleLive(page);
    await expect(
      page.locator(`[data-co-brokerage="${row!.id}"]`),
    ).toBeVisible();
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId('co-brokerage-new'),
    );
    await expectAbsentWithin(page.locator('main'), (scope) =>
      scope.getByTestId(`co-complete-${row!.id}`),
    );
  });
});
