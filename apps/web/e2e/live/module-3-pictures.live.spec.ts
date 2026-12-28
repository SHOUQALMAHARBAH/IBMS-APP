import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { shellPiecesOutsideWindow } from '../support/anchored';
import { apiAs } from '../support/claims-live';
import { liveStackReason, settleLive, signInLive } from '../support/live';

/*
 * MODULE 3 — EVERY NEW OR CHANGED SCREEN AT 1440 AND AT 390 (owner decision 226, items 4 and 6).
 *
 *   1. at each width the screen is drawn and NOTHING RUNS OFF ITS SIDE. Asserted on every run.
 *   2. the picture itself, written to `docs/screens/module-03/` ONLY when `MODULE_3_PICTURES=1`.
 *
 * ⛔ Demo data only, the real api, no request intercepted. JPEG, so each file stays under 300 KB.
 */

const TAKING = process.env.MODULE_3_PICTURES === '1';
const OUT = path.resolve(__dirname, '../../../../docs/screens/module-03');
const WIDTHS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;
/** A plain family name in the pictures; a run that only measures keeps its rows its own. */
const HOUSES =
  'الريماوي التميمي الخطيب الدباس العمري الشريدة القاسم المصري النمري الصباغ';
const one = () => HOUSES.split(' ')[Math.floor(Math.random() * 10)];
const RUN = String(Date.now()).slice(-7);
const FAMILY = TAKING ? `${one()} ${one()} ${one()}` : `الريماوي ${RUN}`;

async function shoot(
  page: Page,
  name: string,
  width: string,
  fullPage = true,
): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
    `«${name}» at ${width} is wider than its window`,
  ).toBeLessThanOrEqual(1);
  expect(
    await shellPiecesOutsideWindow(page),
    `«${name}» at ${width}: a piece of the shell is outside the window`,
  ).toEqual([]);
  if (!TAKING) return;
  await page.screenshot({
    path: path.join(OUT, `${name}-${width}.jpg`),
    type: 'jpeg',
    quality: 62,
    fullPage,
  });
}

/** A side panel slides in: wait until it has stopped inside the window before a picture. */
async function panelSettled(page: Page, testId: string): Promise<void> {
  const panel = page.getByTestId(testId);
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => {
      const first = await panel.boundingBox();
      await page.waitForTimeout(120);
      const second = await panel.boundingBox();
      return first !== null && first.x >= 0 && first.x === second?.x;
    })
    .toBe(true);
}

interface Shown {
  person: string;
  company: string;
  survey: string;
}
let shown: Shown | null = null;
let batchUrl = '';

async function made(
  api: APIRequestContext,
  route: string,
  data: unknown,
  method: 'post' | 'put' = 'post',
): Promise<string> {
  const res = await api[method](route, { data });
  expect(res.ok(), `${route}: ${await res.text()}`).toBe(true);
  return ((await res.json()) as { id: string }).id;
}

/** The two customers the pictures are of: one individual and one company, both files incomplete. */
async function customers(): Promise<Shown> {
  if (shown) return shown;
  const api = await apiAs('sales');
  const person = await made(api, '/customers', {
    customerType: 'INDIVIDUAL',
    givenName: 'كريم',
    familyName: FAMILY,
    passportNumber: `L${String(Date.now()).slice(-8)}`,
    contactPhone: '+962790000071',
    contactEmail: 'karim.demo@example.test',
    languagePreference: 'AR',
    dateOfBirth: '1988-03-14',
    nationality: 'EG',
    currentAddress: 'عمّان، الشميساني',
  });
  await made(
    api,
    `/customers/${person}/disability`,
    {
      answer: 'RECORDED',
      kinds: [{ kind: 'MOBILITY', duration: 'PERMANENT' }],
    },
    'put',
  );
  const survey = await made(api, '/risk-profiles', {
    customerId: person,
    siteLabel: 'بيت العائلة',
  });
  const company = await made(api, '/customers', {
    customerType: 'CORPORATE',
    legalName: `شركة ${FAMILY} للتجارة`,
    registrationNumber: `REG-${String(Date.now()).slice(-8)}`,
    registeredAddress: 'عمّان، العبدلي',
    natureOfBusiness: 'تجارة عامة',
    contactPhone: '+962790000072',
    contactEmail: 'company.demo@example.test',
    languagePreference: 'AR',
    nationality: 'JO',
  });
  await made(api, `/customers/${company}/ubos`, {
    givenName: 'نبيل',
    familyName: FAMILY,
    nationality: 'IQ',
    isPep: false,
    passportNumber: `Q${String(Date.now()).slice(-8)}`,
  });
  await api.dispose();
  shown = { person, company, survey };
  return shown;
}

for (const size of WIDTHS) {
  test.describe(`live — module 3 screens at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test.beforeAll(async () => {
      const reason = await liveStackReason();
      test.skip(reason !== null, `live stack not available: ${reason}`);
    });

    test('sales: the list and its filters, the two wizards, the file and its panels', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      const { person, company } = await customers();
      await signInLive(page, 'sales');
      await page.goto('/customers');
      await settleLive(page);
      await expect(
        page.locator('[data-file-incomplete]').first(),
      ).toBeVisible();
      await shoot(page, '01-customers-list-and-filters', size.name, false);

      for (const [kind, shot] of [
        ['فرد', '02-new-individual'],
        ['شركة', '03-new-company'],
      ] as const) {
        await page.goto('/customers/new');
        await settleLive(page);
        const again = page.getByTestId('wizard-start-new');
        const choice = page.getByRole('button', { name: kind, exact: true });
        await expect(again.or(choice).first()).toBeVisible();
        if (await again.isVisible()) await again.click();
        await choice.click();
        await expect(page.getByTestId('wizard-next')).toBeVisible();
        await shoot(page, shot, size.name);
      }

      await page.goto(`/customers/${person}`);
      await settleLive(page);
      await expect(
        page.getByTestId('customer-file-completeness'),
      ).toBeVisible();
      await shoot(page, '04-individual-file', size.name);
      await page.getByTestId('customer-file-edit').click();
      await panelSettled(page, 'customer-file-panel');
      await shoot(page, '05-individual-file-panel', size.name, false);

      await page.goto(`/customers/${company}`);
      await settleLive(page);
      await expect(
        page.locator('[data-testid^="owner-edit-"]').first(),
      ).toBeVisible();
      await shoot(page, '06-company-file', size.name);
      await page.locator('[data-testid^="owner-edit-"]').first().click();
      await panelSettled(page, 'owner-panel');
      await shoot(page, '07-owner-panel', size.name, false);

      await page.goto(`/customers/${company}?pane=insured`);
      await page.getByTestId('insured-new').click();
      await panelSettled(page, 'insured-panel');
      await shoot(page, '08-insured-person-panel', size.name, false);

      await page.goto(`/customers/${person}?pane=disability`);
      await expect(page.getByTestId('disability-facts')).toBeVisible();
      await shoot(page, '09-disability', size.name);
      await page.getByTestId('disability-upload').click();
      await panelSettled(page, 'disability-upload-panel');
      await shoot(page, '10-medical-report-panel', size.name, false);
    });

    test('sales: the individual’s questions, an asset, and a consent found by name', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      const { person, survey } = await customers();
      await signInLive(page, 'sales');
      await page.goto(`/needs-assessments/new?customerId=${person}`);
      await settleLive(page);
      await page.locator('#rp-select').selectOption({ label: 'بيت العائلة' });
      const form = page.getByTestId('needs-questionnaire');
      await expect(form).toBeVisible();
      await form.locator('[data-answer="vehicle"]').check();
      await form.locator('[data-answer="home"]').check();
      await shoot(page, '11-individual-questions', size.name);

      await page.goto(`/risk-profiles/${survey}`);
      await settleLive(page);
      await page.getByTestId('asset-new').click();
      await panelSettled(page, 'asset-panel');
      await shoot(page, '12-asset-panel', size.name, false);

      await page.goto('/consent');
      await settleLive(page);
      await page.getByTestId('consent-new').click();
      await panelSettled(page, 'consent-panel');
      await shoot(page, '13-consent-panel', size.name, false);
    });

    test('the import: the list, the upload, the report and the correction', async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await signInLive(page, 'officeAdmin');
      await page.goto('/settings/customer-import');
      await settleLive(page);
      if (batchUrl === '') {
        const file = path.join(
          mkdtempSync(path.join(tmpdir(), 'ibms-pictures-')),
          'عملاء المكتب.xlsx',
        );
        execFileSync(
          'npx',
          ['tsx', 'test/utils/write-broken-import-file.ts', FAMILY, file, RUN],
          { cwd: path.resolve(__dirname, '../../../api') },
        );
        await page.getByTestId('import-new').click();
        await panelSettled(page, 'import-panel');
        await page.getByTestId('import-file').setInputFiles(file);
        await page.getByTestId('import-submit').click();
        await page.waitForURL(/customer-import\/[0-9a-f-]{36}/, {
          timeout: 90_000,
        });
        await expect(page.getByTestId('import-headline')).toBeVisible({
          timeout: 120_000,
        });
        batchUrl = page.url();
        await page.goto('/settings/customer-import');
      }
      await expect(
        page.locator('[data-pipeline="customer-imports"]'),
      ).toBeVisible();
      await shoot(page, '14-imports-list', size.name);
      await page.getByTestId('import-new').click();
      await panelSettled(page, 'import-panel');
      await shoot(page, '15-import-panel', size.name, false);

      await page.goto(batchUrl);
      await expect(page.locator('[data-import-row]').first()).toBeVisible();
      await shoot(page, '16-import-report', size.name);
      await page.getByRole('tab', { name: 'ملفها ناقص' }).click();
      await expect(
        page
          .locator('[data-import-group="INCOMPLETE"] [data-import-row]')
          .first(),
      ).toBeVisible();
      await shoot(page, '17-import-incomplete', size.name);

      await signInLive(page, 'sales');
      await page.goto(batchUrl);
      await page
        .locator('[data-import-row]')
        .filter({ hasText: 'هيثم' })
        .getByTestId('import-correct')
        .click();
      await panelSettled(page, 'import-correct-panel');
      await shoot(page, '18-import-correction', size.name, false);
    });

    test('the other readers: KYC, holds, the audit log, and the refusal', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await signInLive(page, 'compliance');
      await page.goto('/customers/kyc-queue');
      await settleLive(page);
      await expect(page.locator('[data-pipeline="kyc-queue"]')).toBeVisible();
      await shoot(page, '19-kyc-queue', size.name, false);
      await page.goto('/screening-matches');
      await settleLive(page);
      await shoot(page, '20-screening-matches', size.name, false);
      await page.goto('/audit-trail');
      await settleLive(page);
      await page.locator('main select').first().selectOption('Document');
      await page.getByRole('button', { name: 'تصفح', exact: true }).click();
      await expect(
        page.locator('[data-document-history]').first(),
      ).toBeVisible();
      await shoot(page, '21-audit-log-documents', size.name, false);

      await signInLive(page, 'dpo');
      await page.goto('/retention-disposal');
      await settleLive(page);
      await page.getByRole('tab', { name: 'الحجوزات القانونية' }).click();
      await expect(page.getByLabel('نطاق الحجز القانوني')).toBeVisible();
      await shoot(page, '22-legal-holds', size.name);

      await signInLive(page, 'claims');
      await page.goto('/settings/customer-import');
      await expect(page.getByRole('alert').first()).toBeVisible();
      await shoot(page, '23-refused-with-its-reason', size.name, false);
    });
  });
}
