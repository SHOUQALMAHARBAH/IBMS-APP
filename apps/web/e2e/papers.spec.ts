import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  anchoredAttributes,
  expectNone,
  shellPiecesOutsideWindow,
} from './support/anchored';
import {
  choosePaper,
  mockPapers,
  mockSlowPapers,
  STORED_PAPER_ID,
} from './support/paper';
import { mockSignedIn } from './support/signed-in';

/**
 * WALK 3, PART 2, ROW 1 — a paper is uploaded, on every screen that used to ask for a typed
 * «مرجع التخزين». The provider's two forms and issuance carry their own in their own files.
 */
const API = 'http://localhost:4000';
const NOT_STORED = 'لا ملف محفوظ لهذه الورقة';

/** As `GET /customers/:id/documents` answers: a stored paper that is not an identity paper. */
const STORED = {
  id: 'doc-new',
  category: 'CUSTOMER_PAPER',
  classification: 'HIGHLY_CONFIDENTIAL',
  fileName: 'كتاب-سلمى.pdf',
  storageRef: 'db:documentContent/doc-new',
  createdAt: '2026-12-28T00:00:00.000Z',
  customerPaperKind: 'OTHER' as string | null,
  opensWithReason: false,
};
/** A row from before papers were uploaded: a typed reference, no file, and so no kind. */
const TYPED = {
  ...STORED,
  id: 'doc-old',
  category: 'APPLICATION_PROPOSAL',
  fileName: 'old.pdf',
  storageRef: 'خزانة 4',
  customerPaperKind: null,
};
const IDENTITY_CARD = {
  ...STORED,
  id: 'doc-card',
  fileName: 'هوية-سلمى.pdf',
  storageRef: 'db:documentContent/doc-card',
  customerPaperKind: 'IDENTITY_CARD',
  opensWithReason: true,
};
/** Filed before the kind was asked: nobody has said what it is, so it opens as an identity paper. */
const UNSAID = {
  ...IDENTITY_CARD,
  id: 'doc-unsaid',
  fileName: 'ورقة-قديمة.pdf',
  storageRef: 'db:documentContent/doc-unsaid',
  customerPaperKind: null,
};
const NEEDS_CODE =
  'هذه الصورة تُظهر الرقم الوطني. فتحها يحتاج صلاحية كشف الرقم الوطني.';
const REASON = 'مطابقة الصورة مع الأصل عند مراجعة الملف';

const CUSTOMER = {
  id: 'cust-1',
  customerType: 'INDIVIDUAL',
  legalName: 'سلمى النور',
  ownerUserId: 'user-1',
  createdAt: '2026-01-01T00:00:00.000Z',
};

async function openPapers(
  page: Page,
  permissions: string[],
  rows: (typeof STORED)[] = [STORED, TYPED],
) {
  await mockSignedIn(page, permissions);
  await page.route(`${API}/customers/cust-1**`, (route) =>
    route.fulfill({ json: CUSTOMER }),
  );
  await page.route(`${API}/customers/cust-1/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/content'))
      return route.fulfill({
        contentType: 'application/pdf',
        body: '%PDF-1.4',
      });
    if (!path.endsWith('/documents')) return route.fulfill({ json: [] });
    if (route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      const added = {
        ...IDENTITY_CARD,
        id: 'doc-added',
        fileName: 'جواز.pdf',
        customerPaperKind: 'PASSPORT',
      };
      rows.push(added);
      return route.fulfill({ status: 201, json: added });
    }
    return route.fulfill({ json: rows });
  });
  const sent: unknown[] = [];
  await page.goto('/customers/cust-1?pane=documents');
  await expect(page.getByTestId('customer-pane-documents')).toBeVisible();
  return sent;
}

test('a customer’s paper opens from his file, and an old row says there is none', async ({
  page,
}) => {
  await openPapers(page, ['customer.360-view.read']);
  const pane = page.getByTestId('customer-pane-documents');
  const asked = page.waitForRequest(/documents\/doc-new\/content/);
  await pane.getByTestId('customer-paper-open-doc-new').click();
  await asked;
  await expect(pane.locator('[data-paper-not-stored="doc-old"]')).toContainText(
    NOT_STORED,
  );
  await expect(pane).not.toContainText('خزانة 4');
  // A reader who does not take KYC is offered no upload.
  await expect(page.getByTestId('customer-paper-add')).toHaveCount(0);
});

test('one is added from the file: uploaded on choosing, then filed by its id', async ({
  page,
}) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  const calls = await mockPapers(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');

  // Nothing chosen: the box says so and nothing is sent. (Two boxes are empty now, the paper and
  // its kind, so the form says first that several need attention; the paper's own sentence is read.)
  await panel.getByTestId('customer-paper-submit').click();
  await expect(
    panel.locator('[data-field-error]').filter({ hasText: 'الورقة' }).first(),
  ).toBeVisible();
  expect(sent).toEqual([]);

  await choosePaper(panel, 'customer-paper', 'خطأ.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('خطأ.pdf');
  // Another one replaces it, and the first is not left behind.
  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  await expect.poll(() => calls.removed).toEqual([STORED_PAPER_ID]);

  // Module 8: what the paper is, is asked — and nothing is chosen for him.
  const kind = panel.getByTestId('customer-paper-kind');
  await expect(kind).toHaveValue('');
  await panel.getByTestId('customer-paper-submit').click();
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  await expect(panel.getByText('اختر نوع الورقة من القائمة.')).toBeVisible();
  expect(sent).toEqual([]);
  await kind.selectOption('PASSPORT');

  await panel.getByTestId('customer-paper-submit').click();
  // He takes the file's papers and does not hold the code: the passport he filed is named, by its
  // kind in words, and he is told why he is offered no way to open it.
  const added = page.locator('[data-customer-paper-kind="doc-added"]');
  await expect(added).toContainText('جواز سفر');
  await expect(
    page.locator('[data-identity-paper-needs-code="doc-added"]'),
  ).toHaveText(NEEDS_CODE);
  expect(sent).toEqual([
    {
      classification: 'CONFIDENTIAL',
      paperId: STORED_PAPER_ID.replace(/1$/, '2'),
      kind: 'PASSPORT',
    },
  ]);
});

test('module 8 — the picture of an identity card opens like the national number: the code, then a written reason', async ({
  page,
}) => {
  await openPapers(
    page,
    ['customer.360-view.read', 'customer.national-id.reveal'],
    [IDENTITY_CARD, STORED],
  );
  const requests: string[] = [];
  const reasons: unknown[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/documents\/doc-card\//.test(path))
      requests.push(`${request.method()} ${path.split('/').pop()}`);
  });
  await page.route(
    `${API}/customers/cust-1/documents/doc-card/reveal`,
    (route) => {
      reasons.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        contentType: 'application/pdf',
        body: '%PDF-1.4',
      });
    },
  );
  const pane = page.getByTestId('customer-pane-documents');
  await expect(
    pane.locator('[data-customer-paper-kind="doc-card"]'),
  ).toContainText('بطاقة هوية');

  // The first press asks why, and nothing has been asked of the api yet.
  await pane.getByTestId('customer-paper-open-doc-card').click();
  const reason = pane.getByTestId('customer-paper-reason-doc-card');
  const confirm = pane.getByTestId('customer-paper-reveal-doc-card');
  await expect(reason).toBeVisible();
  await expect(pane).toContainText(
    'الصورة تُظهر الرقم الوطني، والسبب يُسجَّل.',
  );

  await confirm.click();
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  await expect(pane.getByText('أدخل سبب فتح الصورة.')).toBeVisible();
  await reason.fill('قصير');
  await confirm.click();
  await expect(reason).toHaveAttribute('aria-invalid', 'true');
  await expect(
    pane.getByText('سبب فتح الصورة 10 أحرف على الأقل.'),
  ).toBeVisible();
  expect(requests).toEqual([]);

  await reason.fill(REASON);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    confirm.click(),
  ]);
  // The file reaches the reader. (Its name is not read here: this browser names every blob whose
  // name begins in Arabic «download», for every paper, old route or new.)
  expect(download.url()).toMatch(/^blob:/);
  // Over POST, the reason in the body and never in the address — and the old address is not tried.
  expect(reasons).toEqual([{ reason: REASON }]);
  expect(requests).toEqual(['POST reveal']);
  // The panel closes with the reason gone from it; the next opening is asked again.
  await expect(pane.getByTestId('customer-paper-open-doc-card')).toBeVisible();

  // The other paper of the file opens as it did: one press, the old address.
  const asked = page.waitForRequest(/documents\/doc-new\/content/);
  await pane.getByTestId('customer-paper-open-doc-new').click();
  await asked;
});

test('module 8 — without the code the reader is told why, and is offered no button', async ({
  page,
}) => {
  await openPapers(page, ['customer.360-view.read'], [IDENTITY_CARD, UNSAID]);
  const pane = page.getByTestId('customer-pane-documents');
  const told = pane.locator('[data-identity-paper-needs-code="doc-card"]');
  await expect(told).toHaveText(NEEDS_CODE);
  // On a line of its own: it ran on from the paper's kind as one sentence.
  await expect(told).toHaveCSS('display', 'block');
  await expect(
    pane.locator('[data-identity-paper-needs-code="doc-unsaid"]'),
  ).toHaveText(
    'لم يُحدَّد نوع هذه الورقة، فتُعامَل كصورة هوية. فتحها يحتاج صلاحية كشف الرقم الوطني.',
  );
  await expectNone(pane.locator('[data-testid^="customer-paper-open-"]'), told);
  // He does not take the file's papers either, so he is not asked what the old one is.
  await expectNone(pane.locator('[data-customer-paper-say-kind]'), told);
});

test('module 8 — a code taken away since he signed in: the api refuses by its code and the button goes', async ({
  page,
}) => {
  await openPapers(
    page,
    ['customer.360-view.read', 'customer.national-id.reveal'],
    [IDENTITY_CARD],
  );
  await page.route(
    `${API}/customers/cust-1/documents/doc-card/reveal`,
    (route) =>
      route.fulfill({
        status: 403,
        json: { code: 'NATIONAL_ID_REVEAL_NEEDS_PERMISSION', message: 'x' },
      }),
  );
  const pane = page.getByTestId('customer-pane-documents');
  await pane.getByTestId('customer-paper-open-doc-card').click();
  await pane.getByTestId('customer-paper-reason-doc-card').fill(REASON);
  await pane.getByTestId('customer-paper-reveal-doc-card').click();
  const told = pane.locator('[data-identity-paper-needs-code="doc-card"]');
  await expect(told).toHaveText(NEEDS_CODE);
  await expectNone(pane.locator('[data-testid^="customer-paper-open-"]'), told);
});

/** The file's papers, and what is said of the kind of one of them. */
async function sayKinds(
  page: Page,
  codes: string[],
  first: typeof STORED,
): Promise<unknown[]> {
  const rows: (typeof STORED)[] = [{ ...first }];
  await openPapers(page, ['customer.360-view.read', ...codes], rows);
  const said: unknown[] = [];
  await page.route(
    `${API}/customers/cust-1/documents/${first.id}/kind`,
    (route) => {
      const { kind } = route.request().postDataJSON() as { kind: string };
      said.push(kind);
      rows[0] = {
        ...first,
        customerPaperKind: kind,
        opensWithReason: ['IDENTITY_CARD', 'PASSPORT'].includes(kind),
      } as typeof STORED;
      return route.fulfill({ status: 201, json: rows[0] });
    },
  );
  return said;
}
const kindsOffered = (kind: Locator) =>
  anchoredAttributes(kind.locator('option'), 'value', kind);

test('module 8 — who may not open an identity picture names an unsaid paper as one, and as nothing else', async ({
  page,
}) => {
  const said = await sayKinds(page, ['kyc.capture'], UNSAID);
  const pane = page.getByTestId('customer-pane-documents');
  await expect(
    pane.locator('[data-customer-paper-kind="doc-unsaid"]'),
  ).toContainText('لم يُحدَّد نوعها');
  await expect(pane).toContainText(
    'من لا يملك صلاحية كشف الرقم الوطني يسجّلها هوية أو جواز سفر فقط.',
  );
  const kind = pane.getByTestId('customer-paper-kind-doc-unsaid');
  await pane.getByTestId('customer-paper-kind-save-doc-unsaid').click();
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  await expect(pane.getByText('اختر نوع الورقة من القائمة.')).toBeVisible();
  expect(said).toEqual([]);
  expect(await kindsOffered(kind)).toEqual(['', 'IDENTITY_CARD', 'PASSPORT']);

  await kind.selectOption('PASSPORT');
  await pane.getByTestId('customer-paper-kind-save-doc-unsaid').click();
  await expect(
    pane.locator('[data-customer-paper-kind="doc-unsaid"]'),
  ).toContainText('جواز سفر');
  expect(said).toEqual(['PASSPORT']);
});

test('module 8 — an identity card filed as «another paper» is closed again by whoever takes the papers', async ({
  page,
}) => {
  const said = await sayKinds(page, ['kyc.capture'], {
    ...UNSAID,
    customerPaperKind: 'OTHER',
    opensWithReason: false,
  } as typeof STORED);
  const pane = page.getByTestId('customer-pane-documents');
  // It opens as every other paper does, which is what is wrong with it.
  const open = pane.getByTestId('customer-paper-open-doc-unsaid');
  await expect(open).toBeVisible();
  await pane.getByTestId('customer-paper-kind-correct-doc-unsaid').click();
  await pane
    .getByTestId('customer-paper-kind-doc-unsaid')
    .selectOption('IDENTITY_CARD');
  await pane.getByTestId('customer-paper-kind-save-doc-unsaid').click();
  const told = pane.locator('[data-identity-paper-needs-code="doc-unsaid"]');
  await expect(told).toBeVisible();
  await expectNone(open, told);
  expect(said).toEqual(['IDENTITY_CARD']);
  // The way back is not his: only an identity kind is offered to him.
  await pane.getByTestId('customer-paper-kind-correct-doc-unsaid').click();
  expect(
    await kindsOffered(pane.getByTestId('customer-paper-kind-doc-unsaid')),
  ).toEqual(['', 'PASSPORT']);
});

test('module 8 — who holds the code that shows the number names a paper as any kind', async ({
  page,
}) => {
  const said = await sayKinds(page, ['customer.national-id.reveal'], UNSAID);
  const pane = page.getByTestId('customer-pane-documents');
  await pane
    .getByTestId('customer-paper-kind-doc-unsaid')
    .selectOption('OTHER');
  await pane.getByTestId('customer-paper-kind-save-doc-unsaid').click();
  await expect(
    pane.getByTestId('customer-paper-open-doc-unsaid'),
  ).toBeVisible();
  expect(said).toEqual(['OTHER']);
});

test('a refused file is said under its box, and the act waits for one that is stored', async ({
  page,
}) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  await mockPapers(page, () => ({
    status: 422,
    json: { code: 'RECORD_PAPER_NOT_PDF_OR_IMAGE', message: 'x' },
  }));
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  await choosePaper(panel, 'customer-paper');
  await expect(panel.getByRole('alert')).toBeVisible();
  await panel.getByTestId('customer-paper-submit').click();
  await expect(panel.getByRole('alert').first()).toBeVisible();
  expect(sent).toEqual([]);
});

test('a form waits for the file that is still on its way', async ({ page }) => {
  const sent = await openPapers(page, [
    'customer.360-view.read',
    'kyc.capture',
  ]);
  const arrive = await mockSlowPapers(page);
  await page.getByTestId('customer-paper-add').click();
  const panel = page.getByTestId('customer-paper-panel');
  await choosePaper(panel, 'customer-paper', 'جواز.pdf');
  await panel.getByTestId('customer-paper-kind').selectOption('PASSPORT');
  await panel.getByTestId('customer-paper-submit').click();
  await expect(panel.getByRole('alert')).toContainText(
    'ما زال الملف يُرفَع. انتظر حتى يكتمل رفعه.',
  );
  expect(sent).toEqual([]);
  await arrive('جواز.pdf');
  await expect(panel.getByTestId('customer-paper-name')).toHaveText('جواز.pdf');
  await panel.getByTestId('customer-paper-submit').click();
  await expect.poll(() => sent).toHaveLength(1);
});

for (const width of [1440, 390]) {
  test(`the papers and their panel stay inside the window at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPapers(page, ['customer.360-view.read', 'kyc.capture']);
    expect(await shellPiecesOutsideWindow(page)).toEqual([]);
    await page.getByTestId('customer-paper-add').click();
    const button = page.getByTestId('customer-paper-choose');
    await expect(button).toBeInViewport();
  });
}

test('the wizard uploads the paper; a draft’s old row says it holds none and is not sent', async ({
  page,
}) => {
  await mockSignedIn(page, [
    'customer.create',
    'kyc.capture',
    'customer.360-view.read',
  ]);
  const calls = await mockPapers(page);
  const sent: unknown[] = [];
  const drafts: { documents?: Record<string, unknown>[] }[] = [];
  await page.route(`${API}/customers/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/documents') && route.request().method() === 'POST') {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: STORED });
    }
    if (path.endsWith('/kyc'))
      return route.fulfill({ status: 201, json: { id: 'kyc-1' } });
    return route.fulfill({ json: [] });
  });
  await page.route(`${API}/customers`, (route) =>
    route.fulfill({ status: 201, json: CUSTOMER }),
  );
  await page.route(`${API}/kyc-records/**`, (route) =>
    route.fulfill({ status: 201, json: { id: 'kyc-1' } }),
  );
  await page.route(`${API}/customers/duplicate-name-check**`, (route) =>
    route.fulfill({ json: { canonicalKey: 'k', matches: [] } }),
  );
  await page.route(`${API}/customers/onboarding-draft`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            customerType: 'INDIVIDUAL',
            step: 'documents',
            profile: {
              givenName: 'سلمى',
              familyName: 'النور',
              nationalId: '9901012345',
              dateOfBirth: '1990-01-01',
              nationality: 'JO',
              contactPhone: '+962790000000',
              contactEmail: 'salma@example.test',
              languagePreference: 'AR',
            },
            ubos: [],
            documents: [
              { fileName: 'قديم.pdf', classification: 'CONFIDENTIAL' },
            ],
            updatedAt: '2026-12-28T00:00:00.000Z',
          },
        })
      : (drafts.push(
          (route.request().postDataJSON() ?? {}) as (typeof drafts)[number],
        ),
        route.fulfill({ json: { discarded: true } })),
  );

  await page.goto('/customers/new');
  await expect(page.locator('[data-draft-paper-lost="0"]')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('مرجع التخزين');
  await choosePaper(page, 'wizard-paper', 'هوية.pdf');
  await expect(page.getByTestId('wizard-paper-name')).toHaveText('هوية.pdf');
  // Module 8: the kind is asked here too, nothing is chosen for her, and it travels in the draft.
  const kind = page.getByTestId('wizard-paper-kind');
  // The paper is in the store and not in the draft yet, so the step's button says so (decision 241/5).
  await page.getByRole('button', { name: 'احفظ مع الورقة' }).click();
  await expect(kind).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('اختر نوع الورقة من القائمة.')).toBeVisible();
  await kind.selectOption('IDENTITY_CARD');
  await page.getByRole('button', { name: 'احفظ مع الورقة' }).click();
  await expect(page.locator('main')).toContainText('هوية.pdf');
  await expect(page.locator('[data-draft-paper-kind="1"]')).toHaveText(
    'بطاقة هوية',
  );
  await expect
    .poll(() => drafts.at(-1)?.documents?.at(-1))
    .toMatchObject({ fileName: 'هوية.pdf', kind: 'IDENTITY_CARD' });
  // Attached, the box is empty again and the button says its own words.
  await expect(page.getByRole('button', { name: 'إرفاق مستند' })).toBeVisible();
  expect(calls.uploads).toHaveLength(1);

  await page.locator('nav [data-step="review"]').click();
  await page.getByTestId('wizard-finish').click();
  await expect
    .poll(() => sent)
    .toEqual([
      {
        classification: 'CONFIDENTIAL',
        paperId: STORED_PAPER_ID,
        kind: 'IDENTITY_CARD',
      },
    ]);
});
