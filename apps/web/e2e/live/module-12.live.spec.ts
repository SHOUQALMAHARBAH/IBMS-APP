import { expect, test, type Locator, type Page } from '@playwright/test';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import {
  A_PDF,
  apiFor,
  freshCustomers,
  getJson,
  pickCustomer,
  type LiveCustomer,
} from '../support/broker-relations-live';
import { expectNone } from '../support/anchored';

/** The office's own day: after midnight in Jordan the UTC date is still yesterday. */
const officeToday = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(),
  );

/**
 * MODULE 12, PART 1 — complaints and customer requests, on the real api.
 *
 * Nothing here intercepts a request. The api is asked directly only to FIND a row the act itself
 * made through the screen, or to read what a route answers; every act is performed in the
 * browser. One act per numbered item of the module paper; the other parts are in
 * `module-12-training-letters-daily.live.spec.ts`, `module-12-regulator-returns.live.spec.ts`
 * and `module-12-leftovers.live.spec.ts`.
 *
 * Serial: item 2 moves up the complaint item 1 logged.
 */

interface LiveComplaint {
  id: string;
  issue?: string;
  register?: {
    serial: string | null;
    channel: string | null;
    complainantName: string | null;
    levelReached: string;
    levelMoves: {
      id: string;
      toLevel: string;
      paperReference: string | null;
    }[];
  };
}

interface LiveRequest {
  id: string;
  detail: string | null;
  assignedToUserId: string | null;
  responsible?: {
    assignedToName: string | null;
    changes: { reason: string | null; toName: string | null }[];
  };
}

// Nine digits: a base-36 stamp can hold four letters in a row, which «arabic-ui» reads as a Latin word, and a free text refuses twelve digits in a row.
const STAMP = String(Date.now()).slice(-9);
const SUBJECT = `شكوى تجريبية للمشي ${STAMP}`;
const DETAIL = `طلب تجريبي للمشي ${STAMP}`;
const REFERENCE = `ت/12/${STAMP}`;
const REASON = 'الموظف في إجازة هذا الأسبوع';

let customer: LiveCustomer;
let complaintId = '';

/** Reach a screen through the menu, the way a person does — its group is folded until opened. */
async function throughTheRail(page: Page, href: string): Promise<void> {
  const rail = page.locator('[data-app-rail]');
  const door = rail.locator(`a[href="${href}"]`).first();
  await expect(door, `no door to ${href} in the menu`).toHaveCount(1);
  if (!(await door.isVisible())) {
    await rail
      .locator('[data-nav-group]')
      .filter({ has: page.locator(`a[href="${href}"]`) })
      .locator('[data-nav-group-toggle]')
      .click();
  }
  await expect(door).toBeVisible();
  await door.click();
  await settleLive(page);
}

async function complaintsOf(customerId: string): Promise<LiveComplaint[]> {
  const { status, body } = await getJson<LiveComplaint[]>(
    'manager',
    `/complaints?customerId=${customerId}`,
  );
  expect(status, 'GET /complaints').toBe(200);
  return body;
}

async function openActs(page: Page, id: string): Promise<Locator> {
  await page.locator(`[data-open-complaint-actions="${id}"]`).click();
  const panel = page.getByTestId(`complaint-actions-${id}`);
  await expect(panel).toBeVisible();
  return panel;
}

test.describe('live — module 12 part 1: complaints and customer requests', () => {
  // The employee's browser is in Jordan; a UTC one would call «today» yesterday after midnight.
  test.use({ timezoneId: 'Asia/Amman' });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    [customer] = await freshCustomers(1);
  });

  test('item 1 — a complaint gets its number in the office and year, its channel and a complainant who is not the customer', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/complaints');

    // Wrong input first: a ticked «somebody else» with no name is refused by the form.
    await page.getByTestId('complaint-new').click();
    const dialog = page.getByRole('dialog');
    await pickCustomer(page, dialog, customer);
    await dialog.getByLabel('موضوع الشكوى').fill(SUBJECT);
    await dialog.getByTestId('complaint-channel').selectOption('LETTER');
    await dialog.getByTestId('complaint-complainant-other').check();
    await dialog.getByRole('button', { name: 'تسجيل الشكوى' }).click();
    await expect(dialog.getByText('أدخل اسم المشتكي.')).toBeVisible();

    await dialog.getByTestId('complaint-complainant-name').fill('ليلى تجريبية');
    await dialog
      .getByTestId('complaint-complainant-relation')
      .fill('ابنة العميل');
    await dialog.getByRole('button', { name: 'تسجيل الشكوى' }).click();
    await expect(page.getByTestId('complaint-logged-toast')).toBeVisible({
      timeout: 30_000,
    });

    const mine = (await complaintsOf(customer.id)).find(
      (c) => c.issue === SUBJECT,
    );
    expect(mine, 'the complaint logged through the screen').toBeDefined();
    complaintId = mine!.id;
    const year = new Date().getUTCFullYear();
    expect(mine!.register?.serial).toMatch(new RegExp(`^${year}/\\d+$`));
    expect(mine!.register?.channel).toBe('LETTER');
    expect(mine!.register?.complainantName).toBe('ليلى تجريبية');
    expect(mine!.register?.levelReached).toBe('OFFICE');

    // Leave and come back: the list draws the number and the level in words, never the code.
    await page.goto('/');
    await settleLive(page);
    await throughTheRail(page, '/complaints');
    await expect(
      page.locator(`[data-complaint-serial-cell="${complaintId}"]`),
    ).toContainText(mine!.register!.serial!);
    await expect(
      page.locator(`[data-complaint-level-cell="${complaintId}"]`),
    ).toHaveText('المكتب');
    const panel = await openActs(page, complaintId);
    await expect(
      panel.locator(`[data-complaint-channel="${complaintId}"]`),
    ).toContainText('بكتاب ورقي');
    await expect(
      panel.locator(`[data-complaint-complainant="${complaintId}"]`),
    ).toContainText('ليلى تجريبية');
    await expect(panel).not.toContainText('LETTER');
    // The sales officer holds no escalation code: he is shown the level and no way to move it.
    await expectNone(
      panel.getByTestId(`complaint-level-form-${complaintId}`),
      panel.locator(`[data-complaint-channel="${complaintId}"]`),
    );
  });

  test('item 2 — the complaint goes up to the insurer and then the Central Bank, each move with its day and paper, and never down', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    expect(complaintId, 'item 1 logged a complaint').not.toBe('');
    await signInLive(page, 'manager');
    await throughTheRail(page, '/complaints');
    let panel = await openActs(page, complaintId);

    // Wrong input: no day.
    await panel.getByTestId('complaint-level-submit').click();
    await expect(panel.getByText('أدخل تاريخ الرفع.')).toBeVisible();

    // A day and neither a paper nor a reference: refused by the api, said inside the panel.
    await panel.getByTestId('complaint-level-to').selectOption('INSURER');
    await panel.getByTestId('complaint-level-on').fill(officeToday());
    await panel.getByTestId('complaint-level-submit').click();
    await expect(panel.getByRole('alert')).toBeVisible({ timeout: 20_000 });
    await expect(panel.getByRole('alert')).not.toContainText('COMPLAINT_');
    await expect(panel.getByTestId('complaint-level-to')).toHaveValue(
      'INSURER',
    );

    // With its reference: it goes up.
    await panel.getByTestId('complaint-level-reference').fill(REFERENCE);
    await panel.getByTestId('complaint-level-submit').click();
    await expect(panel.locator('[data-complaint-level="INSURER"]')).toBeVisible(
      { timeout: 30_000 },
    );
    await expect(panel.locator('[data-level-move="INSURER"]')).toContainText(
      'مرجع الورقة:',
    );

    // Then the Central Bank, with the paper itself.
    await panel.getByTestId('complaint-level-to').selectOption('CENTRAL_BANK');
    await panel.getByTestId('complaint-level-on').fill(officeToday());
    await panel.getByTestId('complaint-level-paper').setInputFiles(A_PDF);
    await panel.getByTestId('complaint-level-submit').click();
    await expect(
      panel.locator('[data-complaint-level="CENTRAL_BANK"]'),
    ).toBeVisible({ timeout: 30_000 });

    const now = (await complaintsOf(customer.id)).find(
      (c) => c.id === complaintId,
    );
    expect(now?.register?.levelReached).toBe('CENTRAL_BANK');
    expect(now?.register?.levelMoves.map((m) => m.toLevel)).toEqual([
      'INSURER',
      'CENTRAL_BANK',
    ]);
    const paperMove = now!.register!.levelMoves[1]!;

    // Leave and come back: at the top there is no move left, and the paper downloads.
    await page.goto('/');
    await settleLive(page);
    await throughTheRail(page, '/complaints');
    await expect(
      page.locator(`[data-complaint-level-cell="${complaintId}"]`),
    ).toHaveText('البنك المركزي');
    panel = await openActs(page, complaintId);
    await expectNone(
      panel.getByTestId('complaint-level-submit'),
      panel.locator('[data-complaint-level="CENTRAL_BANK"]'),
    );
    const download = page.waitForEvent('download');
    await panel.getByTestId(`complaint-level-paper-${paperMove.id}`).click();
    expect((await download).suggestedFilename().length).toBeGreaterThan(0);

    // And the api refuses a move back down, by name.
    const api = await apiFor('manager');
    const back = await api.post(`/complaints/${complaintId}/level-moves`, {
      multipart: {
        toLevel: 'INSURER',
        movedOn: officeToday(),
        paperReference: 'x-1',
      },
    });
    expect(back.status()).toBe(422);
    await api.dispose();
  });

  test('item 3 — the mechanism names the three levels, carries the office’s own contact, prints, and is on the acknowledgement', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/complaints');
    const card = page.locator('[data-complaint-mechanism]');
    await expect(card).toBeVisible();

    // The office writes its own contact; a cleared box is cleared.
    const name = `قسم الشكاوى ${STAMP}`;
    await card.getByTestId('complaint-mechanism-edit').click();
    const panel = page.getByTestId('complaint-mechanism-panel');
    await panel.getByTestId('complaint-contact-name').fill(name);
    await panel.getByTestId('complaint-contact-address').fill('');
    await panel.getByTestId('complaint-contact-save').click();
    await expect(page.getByText('حُفظت جهة اتصال الشكاوى.')).toBeVisible({
      timeout: 30_000,
    });
    await page.reload();
    await settleLive(page);
    await expect(
      card.locator('[data-complaint-contact="recorded"]'),
    ).toContainText(name);

    const view = await getJson<{
      contact: { name: string | null; address: string | null };
      contactMissing: boolean;
      mechanism: unknown;
    }>('manager', '/complaint-mechanism');
    expect(view.status).toBe(200);
    expect(view.body.contact.name).toBe(name);
    expect(view.body.contact.address).toBeNull();
    expect(view.body.contactMissing).toBe(false);
    // The text the customer is given names the two levels above the office.
    const text = JSON.stringify(view.body.mechanism);
    expect(text).toContain('شركة التأمين');
    expect(text).toContain('البنك المركزي');

    // The printable page, in the office's name.
    const download = page.waitForEvent('download');
    await card.getByTestId('complaint-mechanism-print').click();
    expect((await download).suggestedFilename().length).toBeGreaterThan(0);

    // And the acknowledgement of a complaint is a file the api answers for its reader.
    expect(complaintId, 'item 1 logged a complaint').not.toBe('');
    const api = await apiFor('manager');
    const ack = await api.get(`/complaints/${complaintId}/acknowledgement`);
    expect(ack.status()).toBe(200);
    expect((await ack.body()).byteLength).toBeGreaterThan(500);
    await api.dispose();
  });

  test('item 4 — how long a complaint is kept is read from the retention table: five years', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/complaints');
    const card = page.locator('[data-complaint-mechanism]');
    await expect(card.locator('[data-complaint-retention="60"]')).toBeVisible();

    const view = await getJson<{
      retention: { months: number | null };
    }>('compliance', '/complaint-mechanism');
    expect(view.body.retention.months).toBe(60);

    // Nobody deletes a complaint: the api has no route that does.
    const api = await apiFor('manager');
    expect(complaintId, 'item 1 logged a complaint').not.toBe('');
    const gone = await api.delete(`/complaints/${complaintId}`);
    expect(gone.status()).toBe(404);
    await api.dispose();
  });

  test('item 5 — a customer request has a responsible employee, is handed over with a reason, and the history is kept', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/service-requests');

    await page.getByTestId('sr-new').click();
    const form = page.getByTestId('sr-form');
    await pickCustomer(page, form, customer);
    await form.getByLabel('التفاصيل (اختياري)').fill(DETAIL);
    await form.getByRole('button', { name: 'تسجيل الطلب' }).click();

    const find = async (): Promise<LiveRequest | undefined> => {
      const { body } = await getJson<LiveRequest[]>(
        'sales',
        `/service-requests?customerId=${customer.id}`,
      );
      return body.find((r) => r.detail === DETAIL);
    };
    await expect.poll(find, { timeout: 30_000 }).toBeDefined();
    const made = (await find())!;
    // The one who logged it is responsible for it until somebody moves it.
    expect(made.assignedToUserId).not.toBeNull();

    await page.reload();
    await settleLive(page);
    await expect(
      page.locator(`[data-sr-responsible="${made.id}"]`),
    ).toContainText(made.responsible?.assignedToName ?? '');
    await page.getByTestId(`sr-handover-open-${made.id}`).click();
    const panel = page.getByTestId(`sr-handover-${made.id}`);
    await expect(panel.locator('[data-sr-current-responsible]')).toBeVisible();

    const others = await getJson<{ id: string; name: string }[]>(
      'sales',
      '/service-requests/assignable-users',
    );
    const next = others.body.find((u) => u.id !== made.assignedToUserId);
    expect(next, 'another employee to hand the request to').toBeDefined();

    // Wrong input: no reason.
    await panel.getByTestId('sr-handover-to').selectOption(next!.id);
    await panel.getByTestId('sr-handover-submit').click();
    await expect(panel.getByText('أدخل سبب النقل.')).toBeVisible();

    await panel.getByTestId('sr-handover-reason').fill(REASON);
    await panel.getByTestId('sr-handover-submit').click();
    await expect
      .poll(async () => (await find())?.assignedToUserId, { timeout: 30_000 })
      .toBe(next!.id);

    // Leave and come back: the list names the new one and the history says why.
    await page.goto('/');
    await settleLive(page);
    await throughTheRail(page, '/service-requests');
    await expect(
      page.locator(`[data-sr-responsible="${made.id}"]`),
    ).toContainText(next!.name);
    await page.getByTestId(`sr-handover-open-${made.id}`).click();
    await expect(
      page
        .getByTestId(`sr-handover-${made.id}`)
        .locator('[data-sr-handover-history]'),
    ).toContainText(REASON);
    expect((await find())?.responsible?.changes.at(-1)?.reason).toBe(REASON);
  });
});
