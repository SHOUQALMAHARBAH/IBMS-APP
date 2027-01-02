import type { Page } from '@playwright/test';

const API = 'http://localhost:4000';

/** A signed-in Arabic reader holding exactly `permissions`. Fixtures only. */
export async function mockSignedIn(
  page: Page,
  permissions: readonly string[],
  languagePreference: 'AR' | 'EN' = 'AR',
  mfaEnabled = false,
  /** What one test needs the reader's own record to say besides. */
  more: Record<string, unknown> = {},
): Promise<void> {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      json: {
        id: 'user-1',
        email: 'employee@example.test',
        fullName: 'سامر العبادي',
        languagePreference,
        mfaEnabled,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: true,
        roles: ['EMPLOYEE'],
        roleNames: [{ ar: 'موظف', en: 'Employee' }],
        permissions,
        ...more,
      },
    }),
  );
  // Module 14 — two short lists that stand above others; a test that means them gives its own.
  await page.route(`${API}/invoices/endorsements-to-invoice`, (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.route(`${API}/insurer-transfers/premiums-for-office`, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(`${API}/notifications**`, (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
}
