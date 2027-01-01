import { expect, test, type Locator, type Page } from '@playwright/test';
import { day } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import { aRenewalOfItsOwn, type OwnRenewal } from '../support/module-18-live';
import {
  addPaper,
  aNewCompany,
  read,
  send,
  shoot as shootInto,
  type LiveCompany,
} from '../support/module-7-live';
import { open, refused, saved } from '../support/module-8-live';

/**
 * CLOSING STAGE 1 — an application from its first box to the company it is handed to, on the real api: one act
 * per item. ⛔ No request is intercepted. Serial: each act goes on from what the one before it left.
 */

// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const MOTOR = 'تأمين المركبات الشامل';
const HEALTH = 'التأمين الصحي / الطبي';
const WHY = 'مراجعة الأجوبة مع العميل';
const shoot = (page: Page, name: string) =>
  shootInto(page, `applications-${name}`, 'closing-1');

interface Item {
  id: string;
  kind: string;
  label: string;
  meaning: string | null;
  dataType: string | null;
  options: string[];
  groupKey: string | null;
  grade: string | null;
  answers: { value: string | null; sealed: boolean; masked: boolean }[];
}
interface Application {
  id: string;
  number: string;
  state: string;
  applicationKind: string;
  updatedAt: string;
  items: Item[];
  missing: { boxes: { id: string }[] }[];
  shares: { boxes: string[] }[];
}

let customer: LiveCompany;
let renewal: OwnRenewal;
let motor = '';
let health = '';

const now = (id: string) =>
  read<Application>('sales', `/application-forms/${id}`);
const idOf = (page: Page): string =>
  new URL(page.url()).pathname.split('/').at(-1) ?? '';
const record = (page: Page) => page.getByTestId('application-record');
const openOne = async (page: Page, id: string) => {
  await open(page, `/insurance-applications/forms/${id}`);
  await expect(record(page)).toBeVisible();
};
const box = async (page: Page, id: string, name: string): Promise<Locator> => {
  const item = (await now(id)).items.find(
    (i) => i.meaning === name || i.label.startsWith(name),
  );
  expect(item, `a box ${name}`).toBeDefined();
  return page.locator(`[data-box="${item?.id}"]`).first();
};
const section = (page: Page, title: string) =>
  page.locator(`[data-section^="${title}"]`).click();
const save = async (page: Page) => {
  await page.getByTestId('application-save').click();
  await expect(page.getByTestId('application-save-bar')).toContainText(
    'كل ما كتبته محفوظ',
  );
};
/** Every box that is asked for, answered as its kind asks: the acts are of the screens, not of typing. */
async function answerWhatIsMissing(id: string): Promise<void> {
  const form = await now(id);
  const asked = new Set(form.missing.flatMap((s) => s.boxes.map((b) => b.id)));
  const answers = form.items
    .filter((i) => asked.has(i.id))
    .map((i) => ({
      itemId: i.id,
      rows: [
        {
          value:
            i.options.length > 0
              ? i.dataType === 'CHOICES'
                ? [i.options[0]]
                : i.options[0]
              : i.dataType === 'DATE'
                ? day(/birthDate|issuedOn/.test(i.meaning ?? '') ? -3000 : 30)
                : i.dataType === 'NUMBER'
                  ? '5000'
                  : i.dataType === 'TICK'
                    ? 'true'
                    : 'جواب تجريبي',
        },
      ],
    }));
  await send(
    'sales',
    `/application-forms/${id}/answers`,
    { openedAt: form.updatedAt, answers },
    'put',
  );
}
/** From the list to a new application, one choice after the other. */
async function begin(page: Page, line: string): Promise<void> {
  await throughTheRail(page, '/insurance-applications');
  await page.getByTestId('application-new').click();
  await page.locator('[data-entity-search-term="customer"]').fill(STAMP);
  await page.locator(`[data-entity-search-option="${customer.id}"]`).click();
  await page.getByTestId('application-line').selectOption({ label: line });
  await page.getByTestId('application-kind').selectOption({ label: 'جديد' });
}

test.describe('live — closing stage 1: an application for insurance', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(600_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
    customer = await aNewCompany(`شركة الطلبات ${STAMP} للنقل`);
    renewal = await aRenewalOfItsOwn(`شركة التجديد ${STAMP} للتجارة`, {
      endsInDays: 40,
      beganDaysAgo: 100,
    });
  });

  test('items 1 · 2 — from the menu: the customer, the insurance, the kind, and the one form they have; the same again offers the one that is open', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await begin(page, MOTOR);
    await shoot(page, 'new');
    await page.getByTestId('application-create').click();
    await expect(record(page)).toContainText(customer.legalName);
    motor = idOf(page);
    const form = await now(motor);
    expect(form).toMatchObject({ state: 'DRAFT', applicationKind: 'NEW' });

    await begin(page, MOTOR);
    await page.getByTestId('application-create').click();
    await expect(page.getByTestId('application-open-already')).toBeVisible();
    await page.getByTestId('application-open-twin').click();
    await expect(page).toHaveURL(new RegExp(motor));
  });

  test('item 3 — what his file says stands in the boxes already; what is typed is saved, and leaving before that asks', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, motor);
    await section(page, 'أولاً');
    await expect(
      (await box(page, motor, 'customer.name')).getByRole('textbox'),
    ).toHaveValue(customer.legalName);
    await page.getByTestId('application-sources').click();
    await expect(
      (await box(page, motor, 'customer.name')).locator(
        '[data-answer-source="FILE"]',
      ),
    ).toBeVisible();
    await section(page, 'ثانياً');
    await (
      await box(page, motor, 'vehicle.make')
    )
      .getByRole('textbox')
      .fill('تويوتا هايلكس');
    await page.locator('[data-app-rail] a[href="/"]').first().click();
    const asks = page.getByTestId('unsaved-typing-leave');
    await asks.getByRole('button', { name: 'ابقَ في الطلب' }).click();
    await save(page);
    expect(
      (await now(motor)).items.find((i) => i.meaning === 'vehicle.make')
        ?.answers[0].value,
    ).toBe('تويوتا هايلكس');
  });

  test('item 3 — drivers: two lines, the first taken out, and the other keeps its number', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, motor);
    await section(page, 'خامساً');
    const lines = page.locator('[data-line]');
    const column = async (name: string, line: number) =>
      lines
        .nth(line)
        .locator(
          `[data-box="${
            (await now(motor)).items.find((i) => i.meaning === name)?.id
          }"]`,
        );
    for (const [i, name] of ['سالم الأول', 'هاني الثاني'].entries()) {
      await page.getByTestId('application-line-add').click();
      await (await column('driver.name', i)).getByRole('textbox').fill(name);
      await (
        await column('driver.nationalNumber', i)
      )
        .getByRole('textbox')
        .fill(`98712${i}4${i}7${i}`);
    }
    await save(page);
    await expect(await column('driver.nationalNumber', 1)).toContainText(
      'المكتوب',
    );
    await lines.first().getByTestId('application-line-remove').click();
    await save(page);
    await expect(lines).toHaveCount(1);
    await expect(
      (await column('driver.name', 0)).getByRole('textbox'),
    ).toHaveValue('هاني الثاني');
    await expect(await column('driver.nationalNumber', 0)).toContainText(
      '1471',
    );
    await shoot(page, 'drivers');
  });

  test('item 3 — a colleague saves in between: he is told, and what he typed stays over the newest copy', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, motor);
    await section(page, 'ثانياً');
    const plate = (await box(page, motor, 'vehicle.plate')).getByRole(
      'textbox',
    );
    await plate.fill('22-45678');
    const form = await now(motor);
    const colour = form.items.find((i) => i.meaning === 'vehicle.colour');
    await send(
      'placement',
      `/application-forms/${motor}/answers`,
      {
        openedAt: form.updatedAt,
        answers: [{ itemId: colour?.id, rows: [{ value: 'أبيض' }] }],
      },
      'put',
    );
    await page.getByTestId('application-save').click();
    await page.getByTestId('application-take-newest').click();
    await expect(
      (await box(page, motor, 'vehicle.colour')).getByRole('textbox'),
    ).toHaveValue('أبيض');
    await expect(plate).toHaveValue('22-45678');
    await save(page);
  });

  test('item 3 — finishing stops at what is missing and goes to a box of it; whole, it is finished and printed', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, motor);
    await page.getByTestId('application-finish').click();
    const missing = page.getByTestId('application-missing');
    await expect(missing).toBeVisible();
    await shoot(page, 'missing');
    await missing.locator('[data-missing-box]').first().click();
    await expect(missing).toBeHidden();
    await answerWhatIsMissing(motor);
    await openOne(page, motor);
    await page.getByTestId('application-finish').click();
    await expect(page.getByTestId('application-sign')).toBeVisible();
    for (const name of ['للطباعة (PDF)', 'للتعديل (وورد)']) {
      await page.getByTestId('application-print').click();
      await page
        .getByTestId('application-print-format')
        .selectOption({ label: name });
      const file = page.waitForEvent('download');
      await page.getByTestId('application-print-submit').click();
      expect((await file).suggestedFilename()).toMatch(/\.(pdf|docx)$/);
      await expect(page.getByTestId('application-panel')).toBeHidden();
    }
  });

  test('item 3 — a company he did not agree to is refused with the way to his consent; agreed, it is handed over and stands on the page', async ({
    page,
  }) => {
    const insurer = (
      await read<{ items: { id: string; legalName: string }[] }>(
        'placement',
        '/insurers?pageSize=5',
      )
    ).items[0];
    await signInLive(page, 'sales');
    await openOne(page, motor);
    const choose = async () => {
      await page.getByTestId('application-share').click();
      await page
        .locator('[data-entity-search-term="insurer"]')
        .fill(insurer.legalName.slice(0, 12));
      await page.locator(`[data-entity-search-option="${insurer.id}"]`).click();
    };
    await choose();
    await page.getByTestId('application-share-submit').click();
    await expect(
      page.getByTestId('application-panel').getByRole('alert'),
    ).toBeVisible();
    await page
      .getByTestId('application-share-agreed')
      .getByRole('link')
      .click();
    await expect(page).toHaveURL(/pane=consents/);
    await send('sales', '/consent-records', {
      customerId: customer.id,
      purpose: 'SHARING_WITH_INSURER',
      insurerId: insurer.id,
      granted: true,
      channel: 'IN_PERSON',
    });
    await openOne(page, motor);
    await choose();
    const file = page.waitForEvent('download');
    await page.getByTestId('application-share-submit').click();
    await file;
    await expect(page.getByTestId('application-shares')).toContainText(
      'نزّل الموظف الملف',
    );
    expect((await now(motor)).shares[0].boxes.length).toBeGreaterThan(5);
  });

  test('item 3 — his signed copy closes it: nothing on it changes any more, and his consents still stand apart', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, motor);
    await page.getByTestId('application-sign').click();
    await addPaper(page.getByTestId('application-panel'), 'application-signed');
    await saved(page, 'application-panel', 'application-signed-submit');
    await expect(page.getByTestId('application-open-signed')).toBeVisible();
    await expect(page.getByTestId('application-save-bar')).toHaveCount(0);
    await section(page, 'إقرار وموافقة');
    await expect(page.getByTestId('application-consents')).toContainText(
      'لا يُسجَّل موافقة في النظام',
    );
    await shoot(page, 'signed');
    expect((await now(motor)).state).toBe('SIGNED');
  });

  test('item 3 — a health form: an answer of the top grade is closed once saved, and opened again with a reason', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await begin(page, HEALTH);
    await page.getByTestId('application-create').click();
    await expect(record(page)).toBeVisible();
    health = idOf(page);
    const secret = (await now(health)).items.find(
      (i) =>
        i.kind === 'FIELD' &&
        i.grade === 'HIGHLY_CONFIDENTIAL' &&
        i.groupKey === null &&
        i.dataType === 'TEXT',
    );
    expect(secret, 'a written answer of the top grade').toBeDefined();
    await section(page, 'أولاً');
    const hidden = page.locator(`[data-box="${secret?.id}"]`);
    await hidden.getByRole('textbox').fill('165 سم، 62 كغم');
    await save(page);
    await expect(hidden).toContainText('سرّي جداً — مكتوب');
    await page.getByTestId('application-top-show').click();
    await page.getByTestId('application-top-submit').click();
    await refused(page, page.getByTestId('application-top-reason'));
    await page.getByTestId('application-top-reason').fill(WHY);
    await page.getByTestId('application-top-submit').click();
    await expect(hidden.getByRole('textbox')).toHaveValue('165 سم، 62 كغم');
    await page.reload();
    await settleLive(page);
    await section(page, 'أولاً');
    await expect(hidden).toContainText('سرّي جداً — مكتوب');
    await shoot(page, 'health');
  });

  test('item 3 — placement fills beside sales: what is of the top grade stays closed to it, and it is told so', async ({
    page,
  }) => {
    await signInLive(page, 'placement');
    await throughTheRail(page, '/insurance-applications');
    await page.getByTestId('application-search').fill(STAMP);
    await page.getByTestId('application-search').press('Enter');
    await page
      .locator('[data-pipeline="application-forms"]')
      .locator(`a[href$="${health}"]`)
      .first()
      .click();
    await expect(page.getByTestId('application-top-grade')).toContainText(
      'تستطيع أن تملأ الخانات الفارغة منها',
    );
    await expect(page.getByTestId('application-top-show')).toHaveCount(0);
  });

  test('item 3 — one opened by mistake is cancelled with its reason, and stays in the list', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await openOne(page, health);
    await page.getByTestId('application-cancel').click();
    await page
      .getByTestId('application-cancel-reason')
      .fill('فُتح على عميل آخر بالخطأ');
    await saved(page, 'application-panel', 'application-cancel-submit');
    await expect(page.getByTestId('application-history')).toContainText(
      'فُتح على عميل آخر بالخطأ',
    );
    expect((await now(health)).state).toBe('CANCELLED');
  });

  test('item 2 — from his renewal: a renewal application of that insurance, and it opens the renewal again', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await open(page, `/renewal-cases/${renewal.renewal.id}`);
    await page.getByTestId('renewal-application-new').click();
    await expect(page.getByTestId('application-new-customer')).toContainText(
      renewal.customer.legalName,
    );
    await page.getByTestId('application-create').click();
    await expect(record(page)).toBeVisible();
    expect((await now(idOf(page))).applicationKind).toBe('RENEWAL');
    await page
      .getByTestId('application-history')
      .getByRole('link', { name: 'ملف التجديد' })
      .click();
    await expect(page).toHaveURL(new RegExp(renewal.renewal.id));
  });

  test('item 2 — from his policy: a change, and his file lists every application he has', async ({
    page,
  }) => {
    await signInLive(page, 'sales');
    await open(page, `/policies/${renewal.policyId}`);
    await page.getByTestId('policy-application-new').click();
    // The change is chosen for him, and the other kinds stand beside it.
    await expect(page.getByTestId('application-kind')).toHaveValue('CHANGE');
    await expect(page.getByTestId('application-kind')).toContainText('إلغاء');
    await page.getByTestId('application-create').click();
    await expect(record(page)).toBeVisible();
    const change = await now(idOf(page));
    expect(change.applicationKind).toBe('CHANGE');
    await open(page, `/customers/${renewal.customer.id}?pane=applications`);
    await expect(page.getByTestId('customer-applications-rows')).toContainText(
      change.number,
    );
    await shoot(page, 'of-customer');
  });

  test('item 1 — whoever holds none of the codes has no list and no act, and is told whom to ask', async ({
    page,
  }) => {
    await signInLive(page, 'finance');
    await expect(
      page.locator('[data-app-rail] a[href="/insurance-applications"]'),
    ).toHaveCount(0);
    await open(page, `/insurance-applications/forms/${motor}`);
    await expect(page.getByTestId('application-refused')).toBeVisible();
  });
});
