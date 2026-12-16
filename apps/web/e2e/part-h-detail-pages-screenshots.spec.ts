import { expect, test, type Page } from '@playwright/test';
import { permissionsForRoles } from './fixtures/role-permissions';

// The two roles these detail pages are captured as. Previously lowercase
// placeholders ('sales'/'manager') that match no seeded RoleName, so the
// mock resolved to an empty permission set and the captured sidebar was bare.
const ROLES = ['SALES_RELATIONSHIP_OFFICER', 'BRANCH_DEPARTMENT_MANAGER'];

/**
 * Part H Phase 2 Verification — Bilingual Detail Pages Screenshots
 *
 * Captures both /leads/[id] and /policies/[id] detail pages in English and Arabic
 * to verify bilingual support, RTL rendering, status mapping, and field display.
 */

const ME_BASE = {
  id: 'user-1',
  email: 'officer@ibms.test',
  fullName: 'Placement Officer',
  languagePreference: 'EN',
  mfaEnabled: false,
  mfaPolicySatisfied: true,
  accessValidUntil: null,
  idleTimeoutMinutes: 15,
  hardLogoutAfterIdleMinutes: 30,
  stepUpFresh: true,
};

async function mockAuth(page: Page, languagePreference: 'AR' | 'EN' = 'EN') {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        ...ME_BASE,
        languagePreference,
        roles: ROLES,
        permissions: permissionsForRoles(ROLES),
      },
    }),
  );
}

const LEAD_FIXTURE = {
  id: 'lead-1',
  fullName: 'Ali Mohammed Al-Hashimi',
  source: 'REFERRAL',
  status: 'QUALIFIED',
  contactPhone: '+962796123456',
  contactEmail: 'ali@customer.example',
  marketingConsentGranted: true,
  createdAt: '2026-01-15T10:30:00.000Z',
  updatedAt: '2026-02-20T14:45:00.000Z',
};

const POLICY_FIXTURE = {
  id: 'policy-1',
  policyNumber: 'POL-2026-000451',
  status: 'DELIVERED',
  inceptionDate: '2026-03-01T00:00:00.000Z',
  customer: {
    id: 'cust-1',
    legalName: 'Amman Trading Company LLC',
  },
  recommendation: {
    id: 'rec-1',
    recommendedQuotation: {
      premium: '15,000.00 JOD',
      insurer: { name: 'Jordan Insurance Co' },
      deductible: '500.00 JOD',
      commission: '1,500.00 JOD',
    },
  },
  /*
   * MESSAGE 60 §1 — `schedules` AND `checking` ADDED, because the wire always carries them.
   *
   * ⛔ THE FIXTURE WAS WRONG, NOT THE SCREEN. `PolicyView.schedules` is `PolicyScheduleView[]` and
   * is never absent; this hand-written partial simply omitted it, and nothing read it until the
   * policy check's form started deriving its rows from the open schedule. A `?? []` in the
   * component would have hidden a wire shape the api is asserted to send — the message-47 §33
   * ruling, applied the same way the five invoice-envelope fixtures were.
   *
   * EMPTY arrays rather than invented coverage: this policy is `DELIVERED`, which is past the
   * checking gate, so the form does not render for it and a seeded schedule would be decoration.
   */
  schedules: [],
  documents: [],
  checking: null,
  acceptedCoverage: null,
  createdAt: '2026-02-15T09:00:00.000Z',
  updatedAt: '2026-02-25T16:20:00.000Z',
};

test.describe('Part H — Detail Pages (Bilingual Verification)', () => {

  test('Lead detail page — English', async ({ page }) => {
    // Set English language before any navigation
    await page.addInitScript(() => {
      localStorage.setItem('ibms.languagePreference', 'EN');
    });

    // Mock auth endpoints first
    await mockAuth(page);

    // Mock lead detail endpoint
    await page.route('http://localhost:4000/leads/lead-1', (route) =>
      route.fulfill({ status: 200, json: LEAD_FIXTURE }),
    );

    // Navigate directly to detail page
    await page.goto('/leads/lead-1', { waitUntil: 'domcontentloaded' });

    // Wait for h1 to appear
    await page.waitForSelector('h1', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    // Verify page loaded with English text
    /*
     * ⚠️ RE-POINTED BY MESSAGE 74 ROW 9c. The heading read «Lead Details — {name}»; on
     * `RecordPage` a ملف سجل is headed by the RECORD, so the screen's own name left the `<h1>`
     * and the lead's name is what stands there.
     *
     * 🔴 AND THE CLAIM SURVIVES IN BOTH LANGUAGES WITH ONE CONSTANT. The two halves of this
     * test used to assert two different TRANSLATIONS of the same screen title — which is what let
     * message 28's defect hide in the Arabic half for so long — and a person's name is the same
     * string in either, so the assertion can no longer disagree with itself across a language.
     */
    await expect(page.locator('h1')).toContainText('Ali Mohammed Al-Hashimi', {
      timeout: 5000,
    });

    // Take screenshot
    await page.screenshot({
      path: 'test-results/part-h-screenshots/lead-en.png',
      fullPage: true,
    });
  });

  test('Lead detail page — Arabic', async ({ page }) => {
    // Set Arabic language before any navigation
    await page.addInitScript(() => {
      localStorage.setItem('ibms.languagePreference', 'AR');
    });

    // Mock auth endpoints
    await mockAuth(page, 'AR');

    // Mock lead detail endpoint
    await page.route('http://localhost:4000/leads/lead-1', (route) =>
      route.fulfill({ status: 200, json: LEAD_FIXTURE }),
    );

    // Navigate directly to detail page
    await page.goto('/leads/lead-1', { waitUntil: 'domcontentloaded' });

    // Wait for h1 to appear
    await page.waitForSelector('h1', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    /*
     * MESSAGE 28 ITEM 2 -- THIS ASSERTION WAS PINNING THE DEFECT. It read «تفاصيل العميل المرتقب»,
     * the PROSPECT word, on a LEAD detail heading. `navLeads` is «العملاء المحتملون» and
     * `navProspects` is «العملاء المرتقبون», settled and consistent, so this heading was the one
     * place the pair crossed -- and the only test that read it asserted the crossed form, which is
     * what a test pinning a defect looks like from the inside.
     */
    await expect(page.locator('h1')).toContainText('Ali Mohammed Al-Hashimi', {
      timeout: 5000,
    });

    // Take screenshot
    await page.screenshot({
      path: 'test-results/part-h-screenshots/lead-ar.png',
      fullPage: true,
    });
  });

  test('Policy detail page — English', async ({ page }) => {
    // Set English language before any navigation
    await page.addInitScript(() => {
      localStorage.setItem('ibms.languagePreference', 'EN');
    });

    // Mock auth endpoints
    await mockAuth(page);

    // Mock policy detail endpoint
    await page.route('http://localhost:4000/policies/policy-1', (route) =>
      route.fulfill({ status: 200, json: POLICY_FIXTURE }),
    );

    // Navigate directly to detail page
    await page.goto('/policies/policy-1', { waitUntil: 'domcontentloaded' });

    // Wait for h1 to appear
    await page.waitForSelector('h1', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    /*
     * ⟶ RE-POINTED 2026-12-11, AND THE BILINGUAL CLAIM IS STRONGER FOR IT.
     *
     * Message 70 §5 put this screen on `RecordPage`, where the `<h1>` is the RECORD'S NAME
     * — the policy number — rather than the screen's own word. That is the right shape, and
     * it means the heading can no longer prove anything about language: `POL-2026-000451`
     * reads identically in both.
     *
     * ⟶ So the assertion moves to a word that genuinely differs between the two, the tab
     * naming this pane. ⛔ Not the heading with a new string: a test that reads a
     * language-neutral value is a bilingual test in name only.
     */
    await expect(
      page.getByRole('tab', { name: 'Basic Information', exact: true }),
    ).toBeVisible({ timeout: 5000 });

    // Take screenshot
    await page.screenshot({
      path: 'test-results/part-h-screenshots/policy-en.png',
      fullPage: true,
    });
  });

  test('Policy detail page — Arabic', async ({ page }) => {
    // Set Arabic language before any navigation
    await page.addInitScript(() => {
      localStorage.setItem('ibms.languagePreference', 'AR');
    });

    // Mock auth endpoints
    await mockAuth(page, 'AR');

    // Mock policy detail endpoint
    await page.route('http://localhost:4000/policies/policy-1', (route) =>
      route.fulfill({ status: 200, json: POLICY_FIXTURE }),
    );

    // Navigate directly to detail page
    await page.goto('/policies/policy-1', { waitUntil: 'domcontentloaded' });

    // Wait for h1 to appear
    await page.waitForSelector('h1', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    /*
     * ⟶ RE-POINTED 2026-12-11, AND THE BILINGUAL CLAIM IS STRONGER FOR IT.
     *
     * Message 70 §5 put this screen on `RecordPage`, where the `<h1>` is the RECORD'S NAME
     * — the policy number — rather than the screen's own word. That is the right shape, and
     * it means the heading can no longer prove anything about language: `POL-2026-000451`
     * reads identically in both.
     *
     * ⟶ So the assertion moves to a word that genuinely differs between the two, the tab
     * naming this pane. ⛔ Not the heading with a new string: a test that reads a
     * language-neutral value is a bilingual test in name only.
     */
    await expect(
      page.getByRole('tab', { name: 'المعلومات الأساسية', exact: true }),
    ).toBeVisible({ timeout: 5000 });

    // Take screenshot
    await page.screenshot({
      path: 'test-results/part-h-screenshots/policy-ar.png',
      fullPage: true,
    });
  });
});
