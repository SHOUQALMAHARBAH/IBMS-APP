import { expect, test, type Page } from '@playwright/test';
import type {
  Approval,
  ApprovalChainSettings,
} from '../lib/approvals/approvals-api';
import { API } from './support/money-fixtures';
import { mockSignedIn } from './support/signed-in';

/** THE CLOSING STAGE, SECOND MESSAGE (owner decision 253/3, ledger row 121) — the chain of approvals on its screens. */
const MANAGER = { name: 'BRANCH_DEPARTMENT_MANAGER', ar: null, en: null };
const OWN = { name: 'AUDIT', ar: 'لجنة المراجعة', en: 'Review committee' };
const CONSTRAINT = 'ClaimMoneyAboveDecision_maker_checker_distinct';

const row = (over: Partial<Approval> = {}): Approval => ({
  constraint: CONSTRAINT,
  entityType: 'ClaimMoneyAboveDecision',
  pairLabel: 'requestedByUserId / decidedByUserId',
  entityId: 'r-1',
  recordName: { reference: null, at: '2027-01-01T08:00:00.000Z' },
  opens: '/refunds?tab=claims&state=above',
  askedAt: '2027-01-01T08:00:00.000Z',
  askedByName: 'سامر العبادي',
  askedByMe: false,
  done: false,
  stages: [
    {
      position: 1,
      role: OWN,
      state: 'APPROVED',
      byName: 'هناء الخطيب',
      at: '2027-01-01T09:00:00.000Z',
      standInReason: 'صاحب المرحلة في إجازة حتى الأحد',
    },
    {
      position: 2,
      role: MANAGER,
      state: 'WAITING',
      byName: null,
      at: null,
      standInReason: null,
    },
    {
      position: 3,
      role: OWN,
      state: 'NOT_YET',
      byName: null,
      at: null,
      standInReason: null,
    },
  ],
  waitsFor: {
    role: MANAGER,
    names: ['رنا ناصر', 'خالد العمري'],
    since: '2027-01-01T09:00:00.000Z',
    standInFrom: '2027-01-04T09:00:00.000Z',
  },
  act: 'APPROVE_STAGE',
  myTurn: true,
  ...over,
});

async function serve(
  page: Page,
  answers: Record<string, unknown>,
  codes: string[],
) {
  const sent: { method: string; path: string; body: unknown }[] = [];
  await mockSignedIn(page, codes, 'AR', false, {
    organizationType: 'BROKERAGE_OFFICE',
    hasApprovalChains: true,
  });
  for (const [path, body] of Object.entries(answers)) {
    await page.route(`${API}${path}`, async (route) => {
      const r = route.request();
      if (r.method() !== 'GET' && r.method() !== 'OPTIONS') {
        sent.push({ method: r.method(), path, body: r.postDataJSON() });
      }
      await route.fulfill({ json: body });
    });
  }
  return sent;
}

test('the list says where a request stands, whom it waits for, and since when, inside both windows', async ({
  page,
}) => {
  const items = [
    row(),
    row({
      entityId: 'r-2',
      stages: [],
      act: null,
      myTurn: false,
      waitsFor: {
        role: null,
        names: ['رنا ناصر'],
        since: '2027-01-01T08:00:00.000Z',
        standInFrom: null,
      },
    }),
  ];
  const sent = await serve(
    page,
    {
      '/approvals': { items, mine: 1, total: 2 },
      [`/approvals/${CONSTRAINT}/r-1/stage`]: row({ act: null }),
    },
    ['claim-money.excess.approve'],
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/approvals');
    const card = page.locator('[data-approval="r-1"]');
    await expect(card.locator('[data-stage-state="WAITING"]')).toHaveAttribute(
      'data-stage',
      '2',
    );
    await expect(card).toContainText('رنا ناصر');
    await expect(card).toContainText('صاحب المرحلة في إجازة حتى الأحد');
    // Only what awaits the reader stands on the first tab.
    await expect(page.locator('[data-approval]')).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      `${width}`,
    ).toBeLessThanOrEqual(0);
  }
  await page.getByTestId('approval-approve-r-1').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toEqual({});
});

test('🔴 whose turn it is opens the record’s own page, and nobody is sent to a page closed to him', async ({
  page,
}) => {
  const items = [
    row({
      entityId: 'b-1',
      opens: '/settings/customer-import/b-1?group=POLICIES',
      act: 'DECIDE',
      stages: [],
    }),
    row({
      entityId: 'v-1',
      opens: '/vendors/v-1',
      act: null,
      myTurn: false,
      stages: [],
    }),
    row({
      entityId: 'o-1',
      opens: '/opportunities/o-1',
      act: null,
      myTurn: false,
      stages: [],
    }),
  ];
  await serve(page, { '/approvals': { items, mine: 1, total: 3 } }, [
    'policy.check',
    'dpa.assessment.approve',
    'vendor.read',
  ]);
  await page.goto('/approvals');
  await expect(page.getByTestId('approval-open-b-1')).toHaveAttribute(
    'href',
    '/settings/customer-import/b-1?group=POLICIES',
  );
  await page.getByRole('tab').nth(1).click();
  await expect(page.getByTestId('approval-open-v-1')).toHaveAttribute(
    'href',
    '/vendors/v-1',
  );
  await expect(page.locator('[data-approval="o-1"]')).toBeVisible();
  await expect(page.getByTestId('approval-open-o-1')).toHaveCount(0);
});

test('taking the place of an absent approver asks for a reason, and sends it', async ({
  page,
}) => {
  const sent = await serve(
    page,
    {
      '/approvals': {
        items: [row({ act: 'STAND_IN', myTurn: false })],
        mine: 0,
        total: 1,
      },
      [`/approvals/${CONSTRAINT}/r-1/stage`]: row({ act: 'DECIDE' }),
    },
    ['claim-money.excess.approve'],
  );
  await page.goto('/approvals');
  await page.getByTestId('approval-stand-in-r-1').click();
  const reason = page.getByTestId('approval-stand-in-reason');
  await page.getByTestId('approval-stand-in-submit').click();
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toHaveLength(0);
  await reason.fill('المدير في إجازة حتى الأحد');
  await page.getByTestId('approval-stand-in-submit').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].body).toEqual({ standInReason: 'المدير في إجازة حتى الأحد' });
});

test('nothing waits: the screen says so, and whoever may not read it is told whose it is', async ({
  page,
}) => {
  await serve(page, { '/approvals': { items: [], mine: 0, total: 0 } }, [
    'claim-money.record',
  ]);
  await page.goto('/approvals?mine=1');
  await expect(page.getByTestId('approvals-empty')).toBeVisible();
  await page.unrouteAll();
  await serve(page, {}, ['claim.read']);
  await page.goto('/approvals');
  await expect(page.getByTestId('approvals-refused')).toBeVisible();
});

const settings = (
  over: Partial<ApprovalChainSettings> = {},
): ApprovalChainSettings => ({
  combined: false,
  days: { least: 1, most: 30, usual: 3 },
  kinds: [
    {
      constraint: CONSTRAINT,
      entityType: 'ClaimMoneyAboveDecision',
      pairLabel: 'requestedByUserId / decidedByUserId',
      checkerPermission: 'claim-money.excess.approve',
      standInAfterDays: 3,
      stages: [],
      changedAt: null,
      changedByName: null,
      versions: 0,
      roles: [
        { id: 'role-1', role: MANAGER, people: 2 },
        { id: 'role-2', role: OWN, people: 1 },
      ],
    },
  ],
  ...over,
});

test('the administrator chooses two stages by role; four is the most; an empty stage is refused by its name', async ({
  page,
}) => {
  const sent = await serve(
    page,
    {
      '/approvals/chains': settings(),
      [`/approvals/chains/${CONSTRAINT}`]: settings(),
    },
    ['duty-segregation.mode.declare'],
  );
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/settings/approval-chains');
    await page.getByTestId(`chain-change-${CONSTRAINT}`).click();
    for (let i = 0; i < 4; i += 1) await page.getByTestId('chain-add').click();
    await expect(page.getByTestId('chain-add')).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.getByTestId('chain-remove-4').click();
  await page.getByTestId('chain-remove-3').click();
  await page.getByTestId('chain-save').click();
  await expect(page.getByTestId('approval-chain-panel')).toContainText(
    'المرحلة 1',
  );
  expect(sent).toHaveLength(0);
  await page.getByTestId('chain-stage-1').selectOption('role-2');
  await page.getByTestId('chain-stage-2').selectOption('role-1');
  await page.getByTestId('chain-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    method: 'PUT',
    body: { roleIds: ['role-2', 'role-1'], standInAfterDays: 3 },
  });
});

test('an office of combined duties sets none, and whoever reviews the controls only reads', async ({
  page,
}) => {
  await serve(page, { '/approvals/chains': settings({ combined: true }) }, [
    'duty-segregation.mode.declare',
  ]);
  await page.goto('/settings/approval-chains');
  await expect(page.getByTestId('approval-chains-combined')).toBeVisible();
  await expect(page.locator('[data-testid^="chain-change-"]')).toHaveCount(0);
});
