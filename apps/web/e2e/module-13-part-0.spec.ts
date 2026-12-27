import { expect, test, type Locator, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { anchoredAttributes, expectAbsentWithin } from './support/anchored';
import {
  CLAIMS_API,
  CLAIM_FILE_URL,
  claimFile,
  decidedClaim,
  decision,
  notice,
} from './fixtures/claim-file';
import { translate, type TranslationKey } from '../lib/i18n/translations';

/*
 * MODULE 13 PART 0 — SIX THINGS LEFT IN MODULE 10, ONE TEST EACH.
 *
 *   1. WhatsApp is not offered as a way of telling the customer; an old notice still reads.
 *   2. A closed claim is opened again with a written reason (owner decision 231).
 *   3. On a phone the day home wraps its sentences in full and the button goes under them.
 *   4. A decision paper marked medical is not offered to a reader without the medical code.
 *   5. «شغِّل الكنس» is gone from a policy's claim section — `rfq.spec.ts`, where the pane is.
 *   6. A phone number, an e-mail and a reference read left to right in an Arabic line.
 *
 * These are the SCREEN's halves, on routed fixtures. What the api refuses and records is
 * `apps/api/test/module-10.e2e-spec.ts` § «module 13 part 0», and the acts against the real api
 * are `e2e/live/module-13-part-0.live.spec.ts`.
 */

const ar = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const ME_BASE = {
  id: 'user-1',
  email: 'claims@ibms.test',
  fullName: 'لينا حداد',
  languagePreference: 'AR',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  department: null,
  organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(
  page: Page,
  roles: string[],
  without: readonly string[] = [],
) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        roles,
        roleNames: roles.map((r) => ({ ar: r, en: r })),
        permissions: permissionsForRoles(roles).filter(
          (code) => !without.includes(code),
        ),
      },
    }),
  );
  await page.route('http://localhost:4000/notifications', (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

async function openFollow(page: Page): Promise<Locator> {
  const pane = page.getByTestId('claim-tab-follow');
  await expect(pane).toBeVisible();
  return pane;
}

const BOTH = ['CLAIMS_OFFICER', 'BRANCH_DEPARTMENT_MANAGER'];

/**
 * Where each character of an element's text is DRAWN, left edge first.
 *
 * ⚠️ The text of «962795469413+» and of «+962795469413» is the same string: the defect is in
 * the drawing, so `toHaveText` cannot see it. This reads the rectangle of every character and
 * returns them in the order the eye meets them from the left.
 */
async function drawnLeftToRight(target: Locator): Promise<string> {
  return target.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const glyphs: { ch: string; x: number; y: number }[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      for (let i = 0; i < text.length; i += 1) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0) continue;
        glyphs.push({ ch: text[i], x: rect.left, y: Math.round(rect.top) });
      }
    }
    const firstLine = Math.min(...glyphs.map((g) => g.y));
    return glyphs
      .filter((g) => Math.abs(g.y - firstLine) < 4)
      .sort((a, b) => a.x - b.x)
      .map((g) => g.ch)
      .join('');
  });
}

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ITEM 1 — WhatsApp is not a way of telling the customer.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('item 1 — the telling panel does not offer WhatsApp, and a notice recorded over it before still reads «واتساب»', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const d = decision();
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({
      status: 200,
      json: claimFile(
        decidedClaim(
          {},
          {
            notices: [
              notice({ decisionId: 'dec-earlier', channel: 'WHATSAPP' }),
            ],
            decisions: [d],
            decisionInForce: d,
          },
        ),
      ),
    }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);

  // The old row is still read, with its word.
  await expect(follow.locator('[data-claim-notice="ntc-1"]')).toContainText(
    ar('m10ChWhatsapp'),
  );

  await follow.getByTestId('claim-act-tell').click();
  const channel = page
    .getByTestId('claim-act-panel')
    .getByTestId('claim-field-channel');
  await expect(channel).toBeVisible();
  const offered = await anchoredAttributes(
    channel.locator('option'),
    'value',
    channel,
  );
  expect(offered).toEqual([
    'PHONE',
    'IN_PERSON',
    'EMAIL',
    'TEXT_MESSAGE',
    'LETTER',
  ]);
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ITEM 2 — a closed claim is opened again with a written reason (decision 231).
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('item 2 — a closed claim offers «أعد فتح المطالبة» to whoever may close, refuses an empty reason under its own box, and sends the reason', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const closed = decidedClaim(
    { status: 'CLOSED', closedAt: '2026-10-02T09:00:00.000Z' },
    { nextStep: null, customerToldOfDecisionInForce: true },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(closed) }),
  );
  const sent: unknown[] = [];
  await page.route(`${CLAIMS_API}/clm-1/reopening`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: decidedClaim() });
  });
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);

  const block = follow.getByTestId('claim-reopen');
  await expect(block).toContainText(ar('m10ReopenWhen'));
  const button = block.getByTestId('claim-act-reopen');
  await expect(button).toHaveText(ar('m10ActReopen'));
  await button.click();

  const panel = page.getByTestId('claim-act-panel');
  await expect(panel).toContainText(ar('m10ReopenNote'));
  await panel.getByTestId('claim-act-save').click();
  await expect(panel.getByTestId('claim-field-reason')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  expect(sent).toEqual([]);

  const reason = 'وصل ردّ جديد من الشركة بعد اعتراض العميل.';
  await panel.getByTestId('claim-field-reason').fill(reason);
  await panel.getByTestId('claim-act-save').click();
  await expect.poll(() => sent).toEqual([{ reason }]);
});

test('item 2 — a reader who may not close is told why the button is not theirs, and an OPEN claim offers no reopening at all', async ({
  page,
}) => {
  await mockAuth(page, ['CLAIMS_OFFICER'], ['claim.close']);
  const closed = decidedClaim(
    { status: 'CLOSED', closedAt: '2026-10-02T09:00:00.000Z' },
    { nextStep: null },
  );
  let answer = closed;
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(answer) }),
  );
  await page.goto('/claims/clm-1');
  let follow = await openFollow(page);
  await expect(
    follow.getByTestId('claim-reopen').getByTestId('claim-act-reopen'),
  ).toBeDisabled();

  answer = decidedClaim();
  await page.reload();
  follow = await openFollow(page);
  await expectAbsentWithin(follow, (f) => f.getByTestId('claim-reopen'));
});

test('item 2 — the history keeps each reopening with its reason AND the closure it undid', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const reopened = decidedClaim(
    {},
    {
      reopenings: [
        {
          reason: 'وصل ردّ جديد من الشركة بعد اعتراض العميل.',
          closedReason: 'تعذّر الوصول إلى العميل بعد ثلاث محاولات.',
          closedWithoutTellingCustomer: true,
          reopenedByName: 'لينا حداد',
          reopenedAt: '2026-10-20T10:00:00.000Z',
        },
      ],
    },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(reopened) }),
  );
  await page.goto('/claims/clm-1');
  await openFollow(page);
  await page.locator('[data-record-tabs] [data-tab="history"]').click();
  const rows = page.getByTestId('claim-reopenings');
  await expect(rows).toBeVisible();
  await expect(rows.locator('[data-claim-reopening]')).toHaveCount(1);
  await expect(rows).toContainText('وصل ردّ جديد من الشركة بعد اعتراض العميل.');
  await expect(rows).toContainText(
    ar('m10ReopenedWasClosedUntold', {
      السبب: 'تعذّر الوصول إلى العميل بعد ثلاث محاولات.',
    }),
  );
  await expect(rows).toContainText('لينا حداد');
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ITEM 3 — on a phone the day home wraps its sentences and puts the button under them.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test.describe('item 3 — the day home at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('each sentence is drawn in full — nothing cut — and its button is under the words, inside the screen', async ({
    page,
  }) => {
    await mockAuth(page, ['CLAIMS_OFFICER']);
    await page.route('http://localhost:4000/home', (route) =>
      route.fulfill({
        status: 200,
        json: {
          work: [
            {
              kind: 'claim_decided_customer_not_told',
              count: 2,
              href: '/claims?stage=COMPANY_DECIDED',
              severity: 'action',
            },
            {
              kind: 'claim_company_late',
              count: 14,
              href: '/claims?late=1',
              severity: 'action',
              elapsed: 12,
              limit: 9,
            },
            {
              kind: 'claim_mine_open',
              count: 5,
              href: '/claims?responsible=me',
              severity: 'action',
            },
          ],
          figures: [],
          create: [],
          bookWide: [],
        },
      }),
    );
    await page.goto('/');
    const queue = page.locator('[data-home-queue]');
    await expect(queue).toBeVisible();

    for (const kind of [
      'claim_decided_customer_not_told',
      'claim_company_late',
      'claim_mine_open',
    ]) {
      const what = queue.locator(`[data-queue-what="${kind}"]`);
      const act = queue.locator(`[data-queue-act="${kind}"]`);
      await expect(what).toBeVisible();
      await expect(act).toBeVisible();

      // Nothing is cut: the box is as wide as its words need, and no ellipsis is in force.
      const clipped = await what.evaluate((el) => ({
        cut: el.scrollWidth - el.clientWidth,
        ellipsis: getComputedStyle(el).textOverflow,
        nowrap: getComputedStyle(el).whiteSpace,
      }));
      expect(clipped.cut, `${kind}: the sentence is cut`).toBeLessThanOrEqual(
        1,
      );
      expect(clipped.nowrap, `${kind}: the sentence cannot wrap`).not.toBe(
        'nowrap',
      );

      // The button is UNDER the words and inside the 390px the reader has.
      const whatBox = (await what.boundingBox())!;
      const actBox = (await act.boundingBox())!;
      expect(
        actBox.y,
        `${kind}: the button is beside the words, not under them`,
      ).toBeGreaterThanOrEqual(whatBox.y + whatBox.height - 1);
      expect(actBox.x, `${kind}: the button starts off-screen`).toBeGreaterThan(
        -1,
      );
      expect(
        actBox.x + actBox.width,
        `${kind}: the button ends off-screen`,
      ).toBeLessThanOrEqual(391);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ITEM 4 — a decision paper marked medical.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('item 4 — a decision paper marked medical is NOT offered to a reader without the medical code, who is told which code opens it; a holder is offered it', async ({
  page,
}) => {
  const medical = decision({
    hasPaper: true,
    paperFileName: 'decision.pdf',
    paperIsMedical: true,
  });
  const claim = decidedClaim(
    {},
    { decisions: [medical], decisionInForce: medical },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(claim) }),
  );

  await mockAuth(page, BOTH, ['claim.medical-document.read']);
  await page.goto('/claims/clm-1');
  let card = (await openFollow(page)).getByTestId('claim-decision');
  await expect(
    card.locator('[data-claim-decision-paper-locked="dec-1"]'),
  ).toBeVisible();
  await expectAbsentWithin(card, (c) =>
    c.getByTestId('claim-decision-paper-dec-1'),
  );

  await page.unroute('**/auth/me');
  await mockAuth(page, BOTH);
  await page.reload();
  card = (await openFollow(page)).getByTestId('claim-decision');
  await expect(card.getByTestId('claim-decision-paper-dec-1')).toBeVisible();
  await expectAbsentWithin(card, (c) =>
    c.locator('[data-claim-decision-paper-locked]'),
  );
});

test('item 4 — recording a decision with a paper offers «ورقة طبية», and the mark travels with the file', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  const sentClaimFile = decidedClaim(
    { status: 'SENT_TO_COMPANY' },
    {
      decisions: [],
      decisionInForce: null,
      nextStep: 'RECORD_DECISION_AS_ARRIVED',
    },
  );
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(sentClaimFile) }),
  );
  const bodies: string[] = [];
  await page.route(`${CLAIMS_API}/clm-1/company-decisions`, async (route) => {
    bodies.push(route.request().postData() ?? '');
    await route.fulfill({ status: 201, json: decidedClaim() });
  });
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);
  await follow.getByTestId('claim-act-decision').first().click();
  const panel = page.getByTestId('claim-act-panel');

  // With no file there is nothing to mark.
  await expectAbsentWithin(panel, (p) =>
    p.getByTestId('claim-field-decisionPaperIsMedical'),
  );
  await panel.locator('input[type="file"]').setInputFiles({
    name: 'decision.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  const tick = panel.getByTestId('claim-field-decisionPaperIsMedical');
  await expect(tick).toBeVisible();
  await tick.check();
  await panel.getByTestId('claim-field-approvedAmount').fill('1200');
  await panel.getByTestId('claim-act-save').click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toContain('name="paperIsMedical"');
});

// ═══════════════════════════════════════════════════════════════════════════════════════════
// ITEM 6 — numbers, e-mails and references read left to right.
// ═══════════════════════════════════════════════════════════════════════════════════════════

test('item 6 — on the claim record the phone is DRAWN «+962…» with the plus on the left, and the e-mail and the company’s reference in their own order', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({
      status: 200,
      json: claimFile(decidedClaim({ insurerClaimReference: '2026/77120-A' }), {
        customerContact: {
          phone: '+962795469413',
          email: 'omar@example.test',
        },
      }),
    }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);
  const contact = follow.getByTestId('claim-customer-contact');

  const phone = contact.locator("[data-claim-contact='phone']");
  await expect(phone).toHaveText('+962795469413');
  await expect(phone).toHaveAttribute('dir', 'ltr');
  expect(await drawnLeftToRight(phone)).toBe('+962795469413');

  const email = contact.locator("[data-claim-contact='email']");
  expect(await drawnLeftToRight(email)).toBe('omar@example.test');

  // The company's reference begins with digits and carries a slash — both neutral.
  const reference = page
    .locator('[data-ltr="true"]')
    .filter({ hasText: '2026/77120-A' })
    .first();
  await expect(reference).toBeVisible();
  expect(await drawnLeftToRight(reference)).toBe('2026/77120-A');
});

test('item 6 — the plant: the same number in a bare Arabic line IS drawn with its plus on the right, which is what the isolation prevents', async ({
  page,
}) => {
  await mockAuth(page, BOTH);
  await page.route(CLAIM_FILE_URL, (route) =>
    route.fulfill({ status: 200, json: claimFile(decidedClaim()) }),
  );
  await page.goto('/claims/clm-1');
  const follow = await openFollow(page);
  // A bare span inside the page's own right-to-left flow — no isolation, no direction.
  await follow.evaluate((el) => {
    const p = document.createElement('p');
    p.id = 'plant-bare-phone';
    p.textContent = '+962795469413';
    el.appendChild(p);
  });
  const bare = page.locator('#plant-bare-phone');
  await expect(bare).toBeVisible();
  expect(await drawnLeftToRight(bare)).toBe('962795469413+');
});
