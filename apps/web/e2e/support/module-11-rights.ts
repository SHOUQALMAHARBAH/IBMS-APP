import path from 'node:path';
import { expect, type Page, type Route } from '@playwright/test';
import { translate, type TranslationKey } from '../../lib/i18n/translations';
import { shellPiecesOutsideWindow } from './anchored';

/** What the two fixture specs of module 11's rights and export share. */
export const API = 'http://localhost:4000';
export const ar = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => translate('AR', key, params);
export const LONG_NAME =
  'شركة أبناء عبد الرحمن عبد القادر الحوراني للتجارة العامة والاستيراد والتصدير والخدمات اللوجستية المساهمة الخاصة المحدودة';

export async function signIn(page: Page, permissions: string[]) {
  await page.route('**/auth/refresh', (route) =>
    route.fulfill({ status: 200, json: { accessToken: 'fake-access-token' } }),
  );
  await page.route('**/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        id: 'user-1',
        email: 'office@ibms.test',
        fullName: 'لينا حداد',
        languagePreference: 'AR',
        mfaEnabled: true,
        mfaPolicySatisfied: true,
        accessValidUntil: null,
        department: null,
        organizationName: { ar: 'مكتب النور', en: 'Al Nour' },
        organizationType: 'BROKERAGE_OFFICE',
        dutySegregationMode: 'SEGREGATED',
        idleTimeoutMinutes: 15,
        hardLogoutAfterIdleMinutes: 30,
        stepUpFresh: false,
        roles: ['ONE'],
        roleNames: [{ ar: 'دور تجريبي', en: 'Demo role' }],
        permissions,
      },
    }),
  );
  await page.route(`${API}/notifications`, (route) =>
    route.fulfill({ status: 200, json: { items: [], total: 0 } }),
  );
}

export const serve = (page: Page, route: string, json: unknown, status = 200) =>
  page.route(`${API}${route}`, (r: Route) =>
    r.fulfill({
      status,
      json:
        status < 400
          ? json
          : { statusCode: status, message: 'Internal server error' },
    }),
  );

/** A file behind a second proof: refused until `/auth/step-up` was answered, then handed over. */
export async function behindSecondProof(page: Page, route: string) {
  const state = { proved: false, taken: 0, asked: [] as unknown[] };
  await page.route(`${API}/auth/step-up`, (r) => {
    state.asked.push(r.request().postDataJSON());
    state.proved = true;
    return r.fulfill({ status: 200, json: { ok: true } });
  });
  await page.route(`${API}${route}`, (r) => {
    if (!state.proved)
      return r.fulfill({
        status: 403,
        json: {
          statusCode: 403,
          code: 'STEP_UP_REQUIRED',
          message: 'Re-authentication is required for this action.',
        },
      });
    state.taken += 1;
    return r.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      body: 'file',
    });
  });
  return state;
}

export async function fits(page: Page, what: string) {
  const m = await page.evaluate(() => {
    const col = document.querySelector('[data-app-content]');
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      column: col ? col.scrollWidth - col.clientWidth : null,
    };
  });
  expect(m.doc, `${what}: the document`).toBeLessThanOrEqual(1);
  expect(m.column, `${what}: no content column`).not.toBeNull();
  expect(m.column, `${what}: the column`).toBeLessThanOrEqual(1);
  expect(await shellPiecesOutsideWindow(page), what).toEqual([]);
}

export async function shot(page: Page, name: string, width: number) {
  if (process.env.MODULE_11_PICTURES !== '1') return;
  await page.screenshot({
    path: path.join(
      __dirname,
      '../../../../docs/screens/module-11',
      `${name}-${width}.jpg`,
    ),
    type: 'jpeg',
    quality: 70,
    fullPage: width === 1440,
  });
}
