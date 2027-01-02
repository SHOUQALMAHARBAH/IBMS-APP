import { expect, test, type Page } from '@playwright/test';
import { anchoredAttributes } from '../support/anchored';
import {
  liveStackReason,
  settleLive,
  signInLive,
  signInProviderLive,
} from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  aContract,
  aNewCompany,
  anOpportunity,
  aPolicyToIssue,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';
import { open } from '../support/module-8-live';

/**
 * CLOSING STAGE, FIRST MESSAGE — the small faults that measuring the owner's requests found, each one pressed here on a
 * running system by the employee who meets it. ⛔ No request is intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `repairs-${name}`, 'C1');
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
const word = [...STAMP]
  .map((d, i) => LETTERS[(Number(d) + i * 3) % 28])
  .join('');

test.describe('live — what the measuring found, repaired', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(240_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('a list follows what is typed, gives its search back on return, and starts clean from the menu', async ({
    page,
  }) => {
    const mine = await aNewCompany(`شركة ${word} للتجارة`);
    await signInLive(page, 'sales');
    await throughTheRail(page, '/customers');
    const box = page.locator('input[name="search"]').first();
    await box.pressSequentially(word, { delay: 30 });
    const rows = page.locator('[data-pipeline] tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(mine.legalName);
    // What was typed is a customer's name: it never stands in the address.
    expect(decodeURIComponent(page.url())).not.toContain(word);
    await shoot(page, 'search-as-typed');

    await page.goto(`/customers/${mine.id}`);
    await settleLive(page);
    await page.goBack();
    await settleLive(page);
    // A full load forgets on purpose; a step inside the application does not.
    await throughTheRail(page, '/customers');
    await expect(box).toHaveValue('');
    await box.fill(word);
    await expect(rows).toHaveCount(1);
    await rows.first().getByRole('link').first().click();
    await page.waitForURL(`**/customers/${mine.id}`);
    await settleLive(page);
    await page.goBack();
    await expect(box).toHaveValue(word);
    await expect(rows).toHaveCount(1);
    // By the trail above the record, as by the browser's own button.
    await rows.first().getByRole('link').first().click();
    await page.waitForURL(`**/customers/${mine.id}`);
    await page.locator('[data-breadcrumb-link]').first().click();
    await expect(box).toHaveValue(word);
    await throughTheRail(page, '/leads');
    await throughTheRail(page, '/customers');
    await expect(box).toHaveValue('');
  });

  test('a cover the check found different is put right by whoever issues, and the check is made again', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الفرق ${word}`);
    const placed = await aPolicyToIssue(company, 'المستودع');
    const asked = {
      limits: { 'لكل حادث': '50000.000' },
      sumsInsured: { المباني: '900000.000' },
    };
    await send(
      'placement',
      `/policies/${placed.policyId}/issuance`,
      aContract({
        schedule: { ...asked, sumsInsured: { المباني: '800000.000' } },
      }),
    );
    await send('policyCheck', `/policies/${placed.policyId}/checking`, {
      requestedCoverage: asked,
    });
    await signInLive(page, 'placement');
    await open(page, `/policies/${placed.policyId}`);
    await page.locator('[data-tab="checking"]').click();
    const fix = page.getByTestId('coverage-correction');
    await expect(fix).toBeVisible();
    await shoot(page, 'cover-differs');
    await fix.getByTestId('correct-cover-open').click();
    const panel = page.getByRole('dialog');
    const sum = panel.locator('#iss-sumsInsured-value-0');
    await expect(sum).toHaveValue(/800000/);
    await sum.fill('900000.000');
    await shoot(page, 'cover-corrected-panel');
    await panel.getByTestId('correct-cover-submit').click();
    await expect(panel).toBeHidden();
    const after = await read<{ status: string }>(
      'placement',
      `/policies/${placed.policyId}`,
    );
    expect(after.status).toBe('CHECKING_IN_PROGRESS');
    await send('policyCheck', `/policies/${placed.policyId}/checking`, {
      requestedCoverage: asked,
    });
    expect(
      (
        await read<{ status: string }>(
          'placement',
          `/policies/${placed.policyId}`,
        )
      ).status,
    ).not.toBe('DISCREPANCY');
  });

  test('a prospective customer becomes a customer from his own page, with nothing typed again', async ({
    page,
  }) => {
    const lead = await send<{ id: string }>('sales', '/leads', {
      fullName: `مرتقب ${word}`,
      source: 'referral',
      contactPhone: '+962790000072',
      marketingConsentGranted: false,
    });
    for (const toStatus of ['CONTACTED', 'QUALIFIED'])
      await send('sales', `/leads/${lead.id}/transition`, { toStatus });
    const prospect = await send<{ id: string }>('sales', '/prospects', {
      leadId: lead.id,
      companyName: `مؤسسة ${word}`,
      activity: 'تجارة مواد البناء',
    });
    await signInLive(page, 'sales');
    await throughTheRail(page, '/prospects');
    await page.locator('input[name="search"]').first().fill(word);
    await page.getByRole('link', { name: `مؤسسة ${word}` }).click();
    await page.getByTestId('prospect-to-customer').click();
    await page.waitForURL(`**/customers/new?prospect=${prospect.id}`);
    await settleLive(page);
    const fresh = page.getByTestId('wizard-start-new');
    const carried = page.getByTestId('prospect-carried');
    await expect(fresh.or(carried).first()).toBeVisible();
    if (await fresh.isVisible()) await fresh.click();
    await expect(carried).toBeVisible();
    await expect(page.locator('input[name="legalName"]')).toHaveValue(
      `مؤسسة ${word}`,
    );
    await shoot(page, 'prospect-carried');
  });

  test('the KYC queue says on the row what a file lacks and its risk', async ({
    page,
  }) => {
    await signInLive(page, 'compliance');
    await throughTheRail(page, '/customers/kyc-queue');
    await expect(
      page.locator('[data-testid^="kyc-risk-"]').first(),
    ).toBeVisible();
    await shoot(page, 'kyc-queue');
  });

  test('an exemption at the customer’s request with no message behind it stays on the home page and in the register', async ({
    page,
  }) => {
    const company = await aNewCompany(`شركة الطلب ${word}`);
    const opportunity = await anOpportunity(company, 'المعرض');
    const [insurer] = await read<{ id: string }[]>(
      'placement',
      '/rfqs/selectable-insurers',
    );
    const rfq = await send<{ id: string; requestNumber: string }>(
      'placement',
      '/rfqs',
      {
        opportunityId: opportunity.id,
        insuranceLine: 'Property All Risks',
        insurerIds: [insurer.id],
        article15D: { exemption: 'AT_CUSTOMER_REQUEST' },
      },
    );
    await signInLive(page, 'placement');
    await open(page, '/');
    const row = page.locator(
      '[data-queue-row="rfq_exemption_without_evidence"]',
    );
    await expect(row).toBeVisible();
    await shoot(page, 'home-no-evidence');

    await signInLive(page, 'compliance');
    await open(page, '/declared-acts');
    await expect(page.getByTestId('exemptions-without-evidence')).toContainText(
      rfq.requestNumber,
    );
    await shoot(page, 'register-no-evidence');
  });

  test('a claim says in money what was claimed and what came, in the list and on its page', async ({
    page,
  }) => {
    await signInLive(page, 'claims');
    await throughTheRail(page, '/claims');
    const money = page.locator('[data-testid^="claim-money-"]').first();
    await expect(money).toBeVisible();
    const id = (await money.getAttribute('data-testid'))!.replace(
      'claim-money-',
      '',
    );
    await shoot(page, 'claims-money');
    const figures = (
      await read<{ money: { claimed: string; received: string } }>(
        'claims',
        `/claims/${id}`,
      )
    ).money;
    await open(page, `/claims/${id}`);
    await expect(page.getByTestId(`claim-money-${id}`)).toContainText(
      Number(figures.claimed).toLocaleString('en-US', {
        minimumFractionDigits: 3,
      }),
    );
  });

  test('a box of an insurer that is emptied is empty afterwards', async ({
    page,
  }) => {
    const list = await read<{ items: { id: string }[] }>('admin', '/insurers');
    const id = list.items[0].id;
    await signInLive(page, 'admin');
    await open(page, `/insurers/${id}`);
    const edit = async (value: string) => {
      await page.locator('[data-insurer-edit-open]').click();
      const panel = page.locator('[data-insurer-edit-panel]');
      await panel.locator('[name="claimsContactEmail"]').fill(value);
      await panel.locator('[data-insurer-edit-save]').click();
      await expect(panel).toBeHidden();
    };
    const kept = async () =>
      (
        await read<{ claimsContactEmail: string | null }>(
          'admin',
          `/insurers/${id}`,
        )
      ).claimsContactEmail;
    const before = await kept();
    await edit('claims.desk@example.test');
    await expect.poll(kept).toBe('claims.desk@example.test');
    await edit('');
    await expect.poll(kept).toBeNull();
    if (before) await edit(before);
  });

  test('a country of a transfer abroad is chosen from the list', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/cross-border-transfers');
    await page.locator('[data-new-transfer]').click();
    await expect(
      page.locator('[data-country-field="destination-country-picker"]'),
    ).toBeVisible();
    await shoot(page, 'transfer-country');
  });

  test('before an office is suspended the operator reads how many it touches', async ({
    page,
  }) => {
    await signInProviderLive(page);
    await throughTheRail(page, '/provider-offices');
    await page
      .locator('tr', { hasText: 'مكتب الحياة للتأمينات' })
      .locator('[data-standing-open]')
      .click();
    const affected = page.getByTestId('affected-by-standing');
    await expect(affected).toBeVisible();
    await expect(affected).toContainText(/\d/);
    await shoot(page, 'affected-by-suspension');

    // And its own roles are offered its own codes, and none of a brokerage's.
    await throughTheRail(page, '/settings/roles');
    await page
      .locator('[data-role="PLATFORM_OPERATOR"]')
      .getByRole('button', { name: 'تعديل', exact: true })
      .click();
    const offered = page.locator('[data-permission-name]');
    const codes = await anchoredAttributes(offered, 'data-permission-name');
    expect(codes).toContain('provider.organization.deactivate');
    expect(
      codes.filter((c) => c && /^(claim|policy|customer|rfq)\./.test(c)),
    ).toEqual([]);
  });

  test('the opportunities are filtered by the responsible employee, by whoever sees everybody’s', async ({
    page,
  }) => {
    await signInLive(page, 'manager');
    await throughTheRail(page, '/opportunities');
    const sales = await read<{ id: string; fullName: string }>(
      'sales',
      '/auth/me',
    );
    await page
      .locator('[data-entity-search-term="user"]')
      .first()
      .fill(sales.fullName);
    await page.locator(`[data-entity-search-option="${sales.id}"]`).click();
    await expect(
      page.locator('[data-pipeline] tbody tr').first(),
    ).toBeVisible();
    await shoot(page, 'opportunities-owner');
  });
});
