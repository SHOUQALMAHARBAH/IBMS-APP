import { expect, test, type Page } from '@playwright/test';
import type {
  HandOverOptions,
  WorkHandOver,
  WorkHandOverList,
} from '../lib/staff/work-hand-over-api';
import { API, LONG } from './support/money-fixtures';
import { mockSignedIn } from './support/signed-in';

/** THE CLOSING STAGE, SECOND MESSAGE (ledger row 178) — an employee's work in a colleague's hand for an absence. */
const NONE = {
  customers: 0,
  leads: 0,
  claims: 0,
  complaints: 0,
  serviceRequests: 0,
};
const handOver = (over: Partial<WorkHandOver> = {}): WorkHandOver => ({
  id: 'h-1',
  fromName: 'ليان حداد',
  toName: 'سامر العبادي',
  startsOn: '2027-01-02',
  endsOn: '2027-01-08',
  everything: false,
  counts: { ...NONE, customers: 1, complaints: 1 },
  note: 'العميل ينتظر اتصالاً يوم الأحد',
  state: 'RUNNING',
  endedAt: null,
  endedByName: null,
  writtenByName: null,
  mine: true,
  toMe: false,
  ...over,
});
const list = (over: Partial<WorkHandOverList> = {}): WorkHandOverList => ({
  today: '2027-01-02',
  mayForAnother: false,
  given: [],
  received: [],
  others: [],
  ...over,
});
const item = (
  id: string,
  label: string | null,
  customerName: string | null,
) => ({
  id,
  label,
  customerName,
  blocked: false,
});
const work = {
  customers: [item('c-1', null, LONG), item('c-2', null, 'شركة البيان')],
  leads: [],
  claims: [item('cl-1', 'JI-77', LONG)],
  complaints: [item('co-1', null, 'شركة البيان')],
  serviceRequests: [],
};
const options: HandOverOptions = {
  fromUserId: 'user-1',
  work,
  colleagues: [{ id: 'u-2', name: 'سامر العبادي', cannotOpen: ['customers'] }],
  people: [],
};

async function serve(
  page: Page,
  answers: Record<string, unknown>,
  codes: string[] = ['customer.read'],
) {
  const sent: { path: string; body: unknown }[] = [];
  await mockSignedIn(page, codes);
  for (const [path, body] of Object.entries(answers)) {
    await page.route(
      (url) => url.href.split('?')[0] === `${API}${path}`,
      async (route) => {
        const r = route.request();
        if (r.method() === 'POST') sent.push({ path, body: r.postDataJSON() });
        await route.fulfill({ json: body });
      },
    );
  }
  return sent;
}

test('chosen records go with their kind, and nothing goes before one is chosen', async ({
  page,
}) => {
  const sent = await serve(page, {
    '/work-hand-overs': list(),
    '/work-hand-overs/options': options,
  });
  await page.goto('/work-hand-overs');
  await expect(page.getByTestId('hand-overs-empty-given')).toBeVisible();
  await page.getByTestId('hand-over-new').click();
  await page.getByTestId('hand-over-save').click();
  await expect(page.getByTestId('hand-over-to')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page.getByTestId('hand-over-to').selectOption('u-2');
  await page.getByTestId('hand-over-which').selectOption('SOME');
  const last = page.getByTestId('hand-over-last-day');
  await last.fill('2099-01-08');
  await page.getByTestId('hand-over-save').click();
  await expect(page.getByTestId('hand-over-none-chosen')).toBeVisible();
  expect(sent).toHaveLength(0);
  await page.getByTestId('hand-over-pick-customers').click();
  await page.getByRole('option', { name: 'شركة البيان' }).click();
  await page.keyboard.press('Escape');
  // Said before it is saved, and it does not stop him.
  await expect(page.getByTestId('hand-over-cannot-open')).toContainText(
    'لا تفتح: ',
  );
  await page.getByTestId('hand-over-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/work-hand-overs',
    body: {
      toUserId: 'u-2',
      endsOn: '2099-01-08',
      everything: false,
      records: [{ kind: 'customers', recordId: 'c-2' }],
    },
  });
});

test('what a colleague handed over stands first, opens its records, and only its owner returns it', async ({
  page,
}) => {
  const received = handOver({ toMe: true, mine: false });
  await serve(
    page,
    {
      '/work-hand-overs': list({
        received: [received],
        given: [handOver({ id: 'h-2', state: 'TO_COME', everything: true })],
      }),
      '/work-hand-overs/h-1': { ...received, work },
      '/work-hand-overs/h-2/end': list(),
    },
    ['customer.read', 'claim.read', 'complaint.read'],
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/work-hand-overs');
    await page.getByTestId('hand-over-records-h-1').click();
    await expect(page.getByTestId('hand-over-work-h-1')).toContainText('JI-77');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `${width}`,
    ).toBeLessThanOrEqual(0);
  }
  await expect(page.getByTestId('hand-over-end-h-1-trigger')).toHaveCount(0);
  await page.getByRole('tab', { name: /سلّمتها لزميل/ }).click();
  await expect(page.getByTestId('hand-over-end-h-2-trigger')).toBeVisible();
});
