import { expect, test, type Page, type Route } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';
import { expectNone, shellPiecesOutsideWindow } from './support/anchored';

/*
 * MODULE 12, PART 1 ON THE SCREEN — the complaints register's four gaps, the three levels, the
 * mechanism the customer is shown, how long a complaint is kept, and a service request's
 * responsible employee. Fixtures only: the real api is driven by `module-12.live.spec.ts`.
 *
 * ⚠️ EVERY ABSENCE BELOW IS ANCHORED on something asserted visible first — a page-wide «not
 * there» passes on a page that drew nothing.
 */

const API = 'http://localhost:4000';

const ME = {
  id: 'user-1',
  email: 'mgr@ibms.test',
  fullName: 'مدير الفرع',
  languagePreference: 'AR',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
  organizationType: 'BROKERAGE_OFFICE',
};

async function signIn(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: { ...ME, roles, permissions: permissionsForRoles(roles) },
    }),
  );
}

const MANAGER = ['BRANCH_DEPARTMENT_MANAGER'];
/** Logs complaints and manages service requests; holds neither `complaint.escalate` nor the mechanism code. */
const SALES = ['SALES_RELATIONSHIP_OFFICER'];

const LONG_NAME =
  'شركة اليرموك التجارية للاستيراد والتصدير والتوزيع والخدمات اللوجستية والتخزين المبرّد المحدودة المسؤولية';

function complaint(over: Record<string, unknown> = {}) {
  return {
    id: 'c-1',
    customerId: '11111111-1111-1111-1111-111111111111',
    customerName: 'شركة اليرموك التجارية',
    claimId: null,
    policyId: null,
    issue: 'تأخّر الردّ على طلب نسخة من الوثيقة',
    category: null,
    status: 'IN_PROGRESS',
    isClosed: false,
    responsibleEmployeeUserId: 'u-claims',
    responsibleEmployeeName: 'ماهر المشي',
    resolution: null,
    resolvedByUserId: null,
    closureApprovedByUserId: null,
    closureCombinedDutyAct: null,
    closedAt: null,
    sla: null,
    actions: [],
    escalations: [],
    createdAt: '2026-11-03T09:00:00.000Z',
    register: {
      serial: '2026/14',
      channel: 'PHONE',
      complainantIsCustomer: false,
      complainantName: 'ليلى تجريبية',
      complainantRelation: 'ابنة المؤمَّن له',
      complainantContact: '+962790000000',
      levelReached: 'INSURER',
      levelsAbove: ['CENTRAL_BANK'],
      levelMoves: [
        {
          id: 'm-1',
          fromLevel: 'OFFICE',
          toLevel: 'INSURER',
          movedOn: '2026-11-10',
          hasPaper: true,
          paperReference: 'ت/12/001',
          note: null,
          recordedByName: 'سامر الخطيب',
          recordedAt: '2026-11-10T10:00:00.000Z',
        },
      ],
    },
    ...over,
  };
}

const MECHANISM = {
  officeName: 'مكتب تجريبي للوساطة',
  contact: {
    name: 'قسم الشكاوى',
    phone: '+962 6 000 0000',
    email: 'complaints@demo.ibms.internal',
    address: null,
  },
  contactMissing: false,
  retention: { months: 60, legalBasis: 'نصّ تجريبي' },
};

async function mockComplaints(
  page: Page,
  rows: unknown[],
  mechanism: unknown = MECHANISM,
) {
  await page.route(`${API}/complaints**`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 200, json: rows })
      : route.fallback(),
  );
  await page.route(`${API}/complaint-mechanism`, (route) =>
    mechanism === 'fails'
      ? route.fulfill({ status: 500, json: { message: 'no' } })
      : route.fulfill({ status: 200, json: mechanism }),
  );
}

async function openActs(page: Page, id = 'c-1') {
  await page.locator(`[data-open-complaint-actions="${id}"]`).click();
  const panel = page.getByTestId(`complaint-actions-${id}`);
  await expect(panel).toBeVisible();
  return panel;
}

test.describe('items 1 and 2 — the register and the three levels', () => {
  test('the list draws the number and the level in words, and the panel the channel, the complainant and each move', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    await page.goto('/complaints');

    await expect(page.locator('[data-complaint-serial-cell="c-1"]')).toHaveText(
      '2026/14',
    );
    await expect(page.locator('[data-complaint-level-cell="c-1"]')).toHaveText(
      'شركة التأمين',
    );

    const panel = await openActs(page);
    await expect(panel.locator('[data-complaint-channel="c-1"]')).toHaveText(
      'وصلت بالهاتف',
    );
    await expect(
      panel.locator('[data-complaint-complainant="c-1"]'),
    ).toContainText('المشتكي: ليلى تجريبية');
    await expect(
      panel.locator('[data-complaint-complainant="c-1"]'),
    ).toContainText('صلته بالعميل: ابنة المؤمَّن له');
    await expect(panel.locator('[data-complaint-level="INSURER"]')).toHaveText(
      'هي الآن عند: شركة التأمين',
    );
    const move = panel.locator('[data-level-move="INSURER"]');
    await expect(move).toContainText('رُفعت من المكتب إلى شركة التأمين');
    // The reference is isolated left to right, so two invisible marks stand round it.
    await expect(move).toContainText('مرجع الورقة:');
    await expect(move).toContainText('ت/12/001');
    await expect(move).toContainText('سجّل ذلك سامر الخطيب');
    await expect(panel.getByTestId('complaint-level-paper-m-1')).toBeVisible();
    // No stored value is drawn bare on a register a regulator reads.
    await expect(panel).not.toContainText('CENTRAL_BANK');
    await expect(panel).not.toContainText('PHONE');
  });

  test('an older body with no register draws the dash and «المكتب», and the panel still opens', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    const old = complaint();
    delete (old as Record<string, unknown>).register;
    await mockComplaints(page, [old]);
    await page.goto('/complaints');

    await expect(page.locator('[data-complaint-level-cell="c-1"]')).toHaveText(
      'المكتب',
    );
    const panel = await openActs(page);
    await expect(panel.locator('[data-complaint-channel="c-1"]')).toHaveText(
      'طريقة الوصول غير مسجَّلة',
    );
    await expect(
      panel.locator('[data-complaint-level="OFFICE"]'),
    ).toBeVisible();
  });

  test('moving it up sends the level, the day, the reference and the paper as one multipart request', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    let sent: { contentType: string; body: string } | null = null;
    await page.route(`${API}/complaints/c-1/level-moves`, (route) => {
      sent = {
        contentType: route.request().headers()['content-type'] ?? '',
        body: route.request().postData() ?? '',
      };
      return route.fulfill({ status: 201, json: complaint() });
    });
    await page.goto('/complaints');
    const panel = await openActs(page);

    await panel.getByTestId('complaint-level-to').selectOption('CENTRAL_BANK');
    await panel.getByTestId('complaint-level-on').fill('2026-11-20');
    await panel.getByTestId('complaint-level-reference').fill('ت/12/009');
    await panel.getByTestId('complaint-level-paper').setInputFiles({
      name: 'كتاب.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
    // Decision 236, left from module 12 item 6: the main act is the main button.
    await expect(panel.getByTestId('complaint-level-submit')).toHaveClass(
      /\bws-btn-primary\b/,
    );
    await panel.getByTestId('complaint-level-submit').click();

    await expect.poll(() => sent).not.toBeNull();
    expect(sent!.contentType).toContain('multipart/form-data');
    expect(sent!.body).toContain('name="toLevel"');
    expect(sent!.body).toContain('CENTRAL_BANK');
    expect(sent!.body).toContain('2026-11-20');
    expect(sent!.body).toContain('ت/12/009');
    expect(sent!.body).toContain('name="file"');
  });

  test('a refused move is said INSIDE the open panel and what was typed is still there', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    await page.route(`${API}/complaints/c-1/level-moves`, (route) =>
      route.fulfill({
        status: 422,
        json: {
          statusCode: 422,
          code: 'COMPLAINT_LEVEL_MOVE_PAPER_REQUIRED',
          message: 'paper or reference',
        },
      }),
    );
    await page.goto('/complaints');
    const panel = await openActs(page);
    await panel.getByTestId('complaint-level-to').selectOption('CENTRAL_BANK');
    await panel.getByTestId('complaint-level-on').fill('2026-11-20');
    await panel.getByTestId('complaint-level-submit').click();

    await expect(panel.getByRole('alert')).toBeVisible();
    await expect(panel.getByRole('alert')).not.toContainText(
      'COMPLAINT_LEVEL_MOVE_PAPER_REQUIRED',
    );
    await expect(panel.getByTestId('complaint-level-to')).toHaveValue(
      'CENTRAL_BANK',
    );
    await expect(panel.getByTestId('complaint-level-on')).toHaveValue(
      '2026-11-20',
    );
  });

  test('the move-up form names the missing box instead of pressing nothing', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    await page.goto('/complaints');
    const panel = await openActs(page);
    await panel.getByTestId('complaint-level-submit').click();
    await expect(panel.getByTestId('complaint-level-to')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(panel.getByText('أدخل تاريخ الرفع.')).toBeVisible();
  });

  test('a reader without the escalation code is shown the level and no way to move it', async ({
    page,
  }) => {
    await signIn(page, SALES);
    await mockComplaints(page, [complaint()]);
    await page.goto('/complaints');
    const panel = await openActs(page);
    await expect(
      panel.locator('[data-complaint-level="INSURER"]'),
    ).toBeVisible();
    await expectNone(
      panel.getByTestId('complaint-level-submit'),
      panel.locator('[data-complaint-level="INSURER"]'),
    );
  });

  test('a complaint at the Central Bank says it is at the top and offers no move', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    const top = complaint();
    (top.register as Record<string, unknown>).levelReached = 'CENTRAL_BANK';
    (top.register as Record<string, unknown>).levelsAbove = [];
    await mockComplaints(page, [top]);
    await page.goto('/complaints');
    const panel = await openActs(page);
    await expect(
      panel.getByText('وصلت الشكوى إلى البنك المركزي، وهو أعلى مستوى.'),
    ).toBeVisible();
    await expectNone(
      panel.getByTestId('complaint-level-submit'),
      panel.locator('[data-complaint-level="CENTRAL_BANK"]'),
    );
  });

  test('logging a complaint sends the channel and the complainant only when the box is ticked', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, []);
    await page.route(`${API}/customers/search**`, (route) =>
      route.fulfill({
        status: 200,
        json: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            legalName: 'شركة اليرموك التجارية',
            customerType: 'CORPORATE',
            status: 'ACTIVE',
            registrationNumber: 'REG-9',
            taxRegistrationNumber: null,
          },
        ],
      }),
    );
    const bodies: Record<string, unknown>[] = [];
    await page.route(`${API}/complaints`, (route: Route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      bodies.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: complaint() });
    });
    await page.goto('/complaints');

    async function fillBasics() {
      await page.getByTestId('complaint-new').click();
      const dialog = page.getByRole('dialog');
      const term = dialog.locator('[data-entity-search-term="customer"]');
      await term.fill('اليرموك');
      await dialog
        .locator(
          '[data-entity-search-option="11111111-1111-1111-1111-111111111111"]',
        )
        .click();
      await dialog.getByLabel('موضوع الشكوى').fill('شكوى تجريبية للاختبار');
      return dialog;
    }

    // First: ticked, named — the complainant travels.
    let dialog = await fillBasics();
    await dialog.getByTestId('complaint-channel').selectOption('LETTER');
    await dialog.getByTestId('complaint-complainant-other').check();
    await dialog.getByTestId('complaint-complainant-name').fill('ليلى تجريبية');
    await dialog
      .getByTestId('complaint-complainant-relation')
      .fill('ابنة المؤمَّن له');
    await dialog.getByRole('button', { name: 'تسجيل الشكوى' }).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toMatchObject({
      channel: 'LETTER',
      complainantName: 'ليلى تجريبية',
      complainantRelation: 'ابنة المؤمَّن له',
    });
    expect(bodies[0]).not.toHaveProperty('complainantContact');

    // Second: a name typed and the box then cleared — nothing of him travels.
    dialog = await fillBasics();
    await dialog.getByTestId('complaint-complainant-other').check();
    await dialog
      .getByTestId('complaint-complainant-name')
      .fill('اسم لن يُرسَل');
    await dialog.getByTestId('complaint-complainant-other').uncheck();
    await dialog.getByRole('button', { name: 'تسجيل الشكوى' }).click();
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).not.toHaveProperty('complainantName');
    expect(bodies[1]).not.toHaveProperty('channel');
  });

  test('a ticked box with no name is refused by the form, naming the box', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, []);
    await page.goto('/complaints');
    await page.getByTestId('complaint-new').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByTestId('complaint-complainant-other').check();
    await dialog.getByRole('button', { name: 'تسجيل الشكوى' }).click();
    await expect(dialog.getByText('أدخل اسم المشتكي.')).toBeVisible();
  });
});

test.describe('items 3 and 4 — the mechanism, the contact and how long a complaint is kept', () => {
  test('the card shows the contact and the period read from the retention table', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    await page.goto('/complaints');
    const card = page.locator('[data-complaint-mechanism]');
    await expect(
      card.locator('[data-complaint-contact="recorded"]'),
    ).toContainText('جهة اتصال الشكاوى: قسم الشكاوى');
    await expect(card.locator('[data-complaint-retention="60"]')).toContainText(
      '60',
    );
  });

  test('an empty contact is DECLARED, and a period the office never set is said to be unset', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()], {
      ...MECHANISM,
      contact: { name: null, phone: null, email: null, address: null },
      contactMissing: true,
      retention: { months: null, legalBasis: null },
    });
    await page.goto('/complaints');
    const card = page.locator('[data-complaint-mechanism]');
    await expect(card.locator('[data-complaint-contact="missing"]')).toHaveText(
      'لم يكتب المكتب جهة اتصال الشكاوى بعد، والصفحة المطبوعة تقول ذلك.',
    );
    await expect(card.locator('[data-complaint-retention="unset"]')).toHaveText(
      'لم يحدّد المكتب مدة حفظ الشكاوى في جدول الحفظ، فلا تُحذَف أيّ شكوى حتى تُحدَّد.',
    );
    await expect(card.getByTestId('complaint-mechanism-edit')).toHaveText(
      'اكتب جهة اتصال الشكاوى',
    );
  });

  test('saving the contact sends a cleared box EMPTY, so the api clears it', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    let body: Record<string, unknown> | null = null;
    await page.route(`${API}/complaint-mechanism/contact`, (route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 200, json: MECHANISM });
    });
    await page.goto('/complaints');
    await page.getByTestId('complaint-mechanism-edit').click();
    const panel = page.getByTestId('complaint-mechanism-panel');
    await expect(panel.getByTestId('complaint-contact-name')).toHaveValue(
      'قسم الشكاوى',
    );
    await panel.getByTestId('complaint-contact-phone').fill('');
    await panel.getByTestId('complaint-contact-address').fill('عمّان');
    await panel.getByTestId('complaint-contact-save').click();

    await expect.poll(() => body).not.toBeNull();
    expect(body).toEqual({
      name: 'قسم الشكاوى',
      phone: '',
      email: 'complaints@demo.ibms.internal',
      address: 'عمّان',
    });
    await expect(page.getByText('حُفظت جهة اتصال الشكاوى.')).toBeVisible();
  });

  test('a refused save is said inside the panel with what was typed still there', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()]);
    await page.route(`${API}/complaint-mechanism/contact`, (route) =>
      route.fulfill({ status: 500, json: { message: 'boom' } }),
    );
    await page.goto('/complaints');
    await page.getByTestId('complaint-mechanism-edit').click();
    const panel = page.getByTestId('complaint-mechanism-panel');
    await panel.getByTestId('complaint-contact-address').fill('عنوان مكتوب');
    await panel.getByTestId('complaint-contact-save').click();
    await expect(panel.getByRole('alert')).toBeVisible();
    await expect(panel.getByTestId('complaint-contact-address')).toHaveValue(
      'عنوان مكتوب',
    );
  });

  test('whoever logs complaints prints the page; only the holder of the mechanism code edits the contact', async ({
    page,
  }) => {
    await signIn(page, SALES);
    await mockComplaints(page, [complaint()]);
    let printed = 0;
    await page.route(`${API}/complaint-mechanism/page`, (route) => {
      printed += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        body: Buffer.from('%PDF-1.4\n%%EOF\n'),
      });
    });
    await page.goto('/complaints');
    const card = page.locator('[data-complaint-mechanism]');
    await expect(card.getByTestId('complaint-mechanism-print')).toBeVisible();
    await expectNone(
      card.getByTestId('complaint-mechanism-edit'),
      card.getByTestId('complaint-mechanism-print'),
    );
    await card.getByTestId('complaint-mechanism-print').click();
    await expect.poll(() => printed).toBe(1);
  });

  test('the card failing to load says so in Arabic and leaves the register usable', async ({
    page,
  }) => {
    await signIn(page, MANAGER);
    await mockComplaints(page, [complaint()], 'fails');
    await page.goto('/complaints');
    await expect(
      page.locator('[data-complaint-mechanism-error]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-complaint-serial-cell="c-1"]'),
    ).toBeVisible();
  });
});

for (const width of [1440, 390]) {
  test(`two hundred complaints and a very long name at ${width} — nothing outside the window`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page, MANAGER);
    const rows = Array.from({ length: 200 }, (_, i) =>
      complaint({
        id: `c-${i}`,
        customerName: i === 0 ? LONG_NAME : `عميل تجريبي ${i}`,
      }),
    );
    await mockComplaints(page, rows);
    await page.goto('/complaints');
    await expect(
      page.locator('[data-complaint-serial-cell="c-199"]'),
    ).toBeAttached();
    await expect(page.getByText(LONG_NAME).first()).toBeVisible();
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
  });
}

// ── item 5 — a service request's responsible employee ─────────────────────────────────────

function serviceRequest(over: Record<string, unknown> = {}) {
  return {
    id: 'sr-1',
    customerId: '11111111-1111-1111-1111-111111111111',
    customerName: 'شركة اليرموك التجارية',
    policyId: null,
    requestType: 'certificate',
    detail: 'شهادة تأمين للمؤجّر',
    status: 'open',
    isClosed: false,
    raisedByUserId: 'u-sales',
    assignedToUserId: 'u-sales',
    fulfilledByUserId: null,
    outcomeNote: null,
    sla: null,
    createdAt: '2026-11-03T09:00:00.000Z',
    closedAt: null,
    responsible: {
      assignedToName: 'رنا الصالح',
      raisedByName: 'رنا الصالح',
      changes: [],
    },
    ...over,
  };
}

async function mockRequests(page: Page, rows: unknown[]) {
  await page.route(`${API}/service-requests**`, (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== 'GET') return route.fallback();
    if (url.pathname.endsWith('/assignable-users')) {
      return route.fulfill({
        status: 200,
        json: [
          { id: 'u-sales', name: 'رنا الصالح' },
          { id: 'u-mgr', name: 'سامر الخطيب' },
        ],
      });
    }
    return route.fulfill({ status: 200, json: rows });
  });
}

test.describe('item 5 — a service request has a responsible employee', () => {
  test('the list names him, and the hand-over offers everybody but him and asks for a reason', async ({
    page,
  }) => {
    await signIn(page, SALES);
    await mockRequests(page, [serviceRequest()]);
    let body: Record<string, unknown> | null = null;
    await page.route(`${API}/service-requests/sr-1/assign`, (route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: serviceRequest() });
    });
    await page.goto('/service-requests');

    await expect(page.locator('[data-sr-responsible="sr-1"]')).toContainText(
      'رنا الصالح',
    );
    await page.getByTestId('sr-handover-open-sr-1').click();
    const panel = page.getByTestId('sr-handover-sr-1');
    await expect(panel.locator('[data-sr-current-responsible]')).toHaveText(
      'المسؤول الآن: رنا الصالح',
    );
    await expect(
      panel.getByText('لم يُنقَل هذا الطلب؛ المسؤول عنه مَن سجّله.'),
    ).toBeVisible();
    // The one already responsible is not offered: that is not a hand-over.
    await expect(
      panel.getByTestId('sr-handover-to').locator('option'),
    ).toHaveText(['اختر موظفاً', 'سامر الخطيب']);

    // No reason: the form names the box and nothing is sent.
    await panel.getByTestId('sr-handover-to').selectOption('u-mgr');
    // Decision 236, left from module 12 item 6: the main act is the main button.
    await expect(panel.getByTestId('sr-handover-submit')).toHaveClass(
      /\bws-btn-primary\b/,
    );
    await panel.getByTestId('sr-handover-submit').click();
    await expect(panel.getByText('أدخل سبب النقل.')).toBeVisible();
    expect(body).toBeNull();

    await panel
      .getByTestId('sr-handover-reason')
      .fill('الموظف المسؤول في إجازة هذا الأسبوع.');
    await panel.getByTestId('sr-handover-submit').click();
    await expect.poll(() => body).not.toBeNull();
    expect(body).toEqual({
      assignedToUserId: 'u-mgr',
      reason: 'الموظف المسؤول في إجازة هذا الأسبوع.',
    });
  });

  test('every hand-over is kept and shown: from whom, to whom, why and by whom', async ({
    page,
  }) => {
    await signIn(page, SALES);
    await mockRequests(page, [
      serviceRequest({
        assignedToUserId: 'u-mgr',
        responsible: {
          assignedToName: 'سامر الخطيب',
          raisedByName: 'رنا الصالح',
          changes: [
            {
              id: 'ch-1',
              fromUserId: 'u-sales',
              fromName: 'رنا الصالح',
              toUserId: 'u-mgr',
              toName: 'سامر الخطيب',
              reason: 'الموظف المسؤول في إجازة هذا الأسبوع.',
              changedByName: 'رنا الصالح',
              changedAt: '2026-11-05T09:00:00.000Z',
            },
          ],
        },
      }),
    ]);
    await page.goto('/service-requests');
    await page.getByTestId('sr-handover-open-sr-1').click();
    const history = page
      .getByTestId('sr-handover-sr-1')
      .locator('[data-sr-handover-history]');
    await expect(history).toContainText('من رنا الصالح إلى سامر الخطيب');
    await expect(history).toContainText(
      'السبب: الموظف المسؤول في إجازة هذا الأسبوع.',
    );
    await expect(history).toContainText('نقله رنا الصالح');
  });

  test('a refused hand-over is said inside the panel and the reason typed is still there', async ({
    page,
  }) => {
    await signIn(page, SALES);
    await mockRequests(page, [serviceRequest()]);
    await page.route(`${API}/service-requests/sr-1/assign`, (route) =>
      route.fulfill({
        status: 409,
        json: {
          statusCode: 409,
          code: 'SERVICE_REQUEST_ALREADY_WITH_THAT_EMPLOYEE',
          message: 'x',
        },
      }),
    );
    await page.goto('/service-requests');
    await page.getByTestId('sr-handover-open-sr-1').click();
    const panel = page.getByTestId('sr-handover-sr-1');
    await panel.getByTestId('sr-handover-to').selectOption('u-mgr');
    await panel
      .getByTestId('sr-handover-reason')
      .fill('سبب مكتوب بعشرة أحرف وأكثر');
    await panel.getByTestId('sr-handover-submit').click();
    await expect(panel.getByRole('alert')).toBeVisible();
    await expect(panel.getByTestId('sr-handover-reason')).toHaveValue(
      'سبب مكتوب بعشرة أحرف وأكثر',
    );
  });

  test('a finished request names its responsible employee and offers no hand-over; an older body says nobody is recorded', async ({
    page,
  }) => {
    await signIn(page, SALES);
    const old = serviceRequest({ id: 'sr-2' });
    delete (old as Record<string, unknown>).responsible;
    await mockRequests(page, [
      serviceRequest({ status: 'fulfilled', isClosed: true }),
      old,
    ]);
    await page.goto('/service-requests');
    await expect(page.locator('[data-sr-responsible="sr-1"]')).toContainText(
      'رنا الصالح',
    );
    await expectNone(
      page.getByTestId('sr-handover-open-sr-1'),
      page.locator('[data-sr-responsible="sr-1"]'),
    );
    await expect(page.locator('[data-sr-responsible="sr-2"]')).toContainText(
      'لا مسؤول مسجَّل',
    );
  });

  for (const width of [1440, 390]) {
    test(`two hundred requests and a very long name at ${width} — nothing outside the window`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await signIn(page, SALES);
      await mockRequests(
        page,
        Array.from({ length: 200 }, (_, i) =>
          serviceRequest({
            id: `sr-${i}`,
            customerName: i === 0 ? LONG_NAME : `عميل تجريبي ${i}`,
          }),
        ),
      );
      await page.goto('/service-requests');
      await expect(
        page.locator('[data-sr-responsible="sr-199"]'),
      ).toBeAttached();
      expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    });
  }
});
