import { expect, test, type Page } from '@playwright/test';
import type { RiskRegisterItem } from '../lib/compliance-risk/risk-register-api';
import type { ConsentRecord } from '../lib/pdpl/consent-api';
import type { PrivacyNotice } from '../lib/pdpl/privacy-notice-api';
import {
  ar,
  fits,
  LONG_NAME,
  picture,
  serve,
  signIn,
  WIDTHS,
  writes,
} from './support/closing-1-rights';

/*
 * CLOSING STAGE 1 — a consent taken back and the customer told (PRIV-SOP-04), the five things of a
 * privacy notice (PRIV-STD-01 6.5) and a risk accepted until a day (PRIV-SOP-02). FIXTURES: what the api
 * answers is proved in `closing-1-consents.e2e-spec.ts`.
 */

const REASON = 'لا يريد رسائل عروض بعد اليوم، ويكتفي بتذكير التجديد.';
const consent = (part: Partial<ConsentRecord>): ConsentRecord => ({
  id: 'k-1',
  customerId: 'c-1',
  insuredPersonId: null,
  leadId: null,
  purpose: 'MARKETING',
  isMarketing: true,
  granted: true,
  consentTextVersion: 'الإصدار 3',
  grantedAt: '2026-09-01T08:00:00.000Z',
  withdrawnAt: null,
  isActive: true,
  createdAt: '2026-09-01T08:00:00.000Z',
  subjectName: LONG_NAME,
  statedPurpose: null,
  validUntil: null,
  hasEnded: false,
  hasSignedPaper: false,
  signedPaperErased: false,
  isForTheContract: false,
  withdrawalRequestedAt: null,
  withdrawalReason: null,
  withdrawnByName: null,
  withdrawalToldOn: null,
  withdrawalToldChannel: null,
  withdrawalToldByName: null,
  ...part,
});
const gone = { isActive: false, withdrawnAt: '2026-12-20T08:00:00.000Z' };
const CONSENTS = [
  consent({ withdrawalRequestedAt: '2026-12-29T08:00:00.000Z' }),
  consent({
    id: 'k-2',
    purpose: 'UNDERWRITING',
    isMarketing: false,
    isForTheContract: true,
  }),
  consent({
    id: 'k-3',
    ...gone,
    withdrawalReason: REASON,
    withdrawnByName: 'منى الخطيب',
  }),
  consent({
    id: 'k-4',
    ...gone,
    withdrawnByName: 'منى الخطيب',
    withdrawalToldOn: '2026-12-21',
    withdrawalToldChannel: 'PHONE',
    withdrawalToldByName: 'منى الخطيب',
  }),
];

const NO_TEXT = {
  inForce: null,
  versions: [],
  officeName: null,
};
async function onConsents(page: Page) {
  await signIn(page, ['consent.manage']);
  await serve(page, '/consent-text**', NO_TEXT);
  await serve(page, '/consent-records**', CONSENTS);
}

for (const width of WIDTHS) {
  test.describe(`at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('the register says why, by whom and whether he was told', async ({
      page,
    }) => {
      await onConsents(page);
      await page.goto('/consent');
      const third = page.getByTestId('consent-standing-k-3');
      await expect(third).toContainText(REASON);
      await expect(third).toContainText('منى الخطيب');
      await expect(third).toContainText(ar('c1pConsentNotTold'));
      await expect(page.getByTestId('consent-standing-k-4')).toContainText(
        ar('consentChannelPhone'),
      );
      await picture(page, 'consents-register');
      await fits(page, 'the register of consents');
    });

    test('a consent is taken back with his reason, and he is told on the spot', async ({
      page,
    }) => {
      await onConsents(page);
      const sent = await writes(page, '/consent-records', () => ({
        status: 201,
        json: CONSENTS[3],
      }));
      await page.goto('/consent');
      await page
        .getByRole('button', { name: ar('consConfirmWithdrawal') })
        .first()
        .click();
      await page.getByTestId('consent-withdrawal-reason').fill(REASON);
      await page.getByTestId('consent-told-now').check();
      await page.getByTestId('consent-withdrawal-save').click();
      await expect(page.getByTestId('consent-told-channel')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await picture(page, 'consent-withdraw-panel');
      await page.getByTestId('consent-told-channel').selectOption('PHONE');
      await page.getByTestId('consent-withdrawal-save').click();
      await expect(page.getByTestId('consent-withdrawal-panel')).toHaveCount(0);
      // His request was on record already, so it is not recorded a second time.
      expect(sent).toEqual([
        {
          path: '/consent-records/k-1/confirm-withdrawal',
          body: { reason: REASON, toldChannel: 'PHONE' },
        },
      ]);
    });

    test('that he was told is recorded later, and a refusal stands in the panel', async ({
      page,
    }) => {
      await onConsents(page);
      const sent = await writes(page, '/consent-records', () => ({
        status: 422,
        json: {
          statusCode: 422,
          code: 'CONSENT_TOLD_DAY_OUT_OF_RANGE',
          message: 'x',
        },
      }));
      await page.goto('/consent');
      await page.getByTestId('consent-told-k-3').click();
      const panel = page.getByTestId('consent-withdrawal-panel');
      await expect(panel).toContainText(ar('c1pConsentTellHim'));
      await page
        .getByTestId('consent-told-channel')
        .selectOption('SIGNED_FORM');
      await page.getByTestId('consent-withdrawal-save').click();
      await expect(panel).toContainText(ar('c1pConsentToldDay'));
      await picture(page, 'consent-told-panel');
      expect(sent[0]).toMatchObject({
        path: '/consent-records/k-3/withdrawal-told',
        body: { toldChannel: 'SIGNED_FORM' },
      });
    });

    test('«everything the contract does not need» names what goes and what stays before the press', async ({
      page,
    }) => {
      await onConsents(page);
      let answer: { status: number; json: object } = {
        status: 409,
        json: {
          statusCode: 409,
          code: 'CONSENT_LIST_CHANGED_MEANWHILE',
          message: 'x',
        },
      };
      const sent = await writes(page, '/consent-records', () => answer);
      await page.goto('/consent?customerId=c-1');
      await page.getByTestId('consent-withdraw-all').click();
      await expect(page.getByTestId('consent-all-goes')).toContainText(
        ar('consPurposeOptMarketing'),
      );
      await expect(page.getByTestId('consent-all-stays')).toContainText(
        ar('consPurposeOptUnderwriting'),
      );
      await page.getByTestId('consent-withdrawal-save').click();
      await expect(page.getByTestId('consent-withdrawal-panel')).toContainText(
        ar('c1pConsentListChanged'),
      );
      await picture(page, 'consent-withdraw-all');
      answer = { status: 201, json: [] };
      await page.getByTestId('consent-withdrawal-save').click();
      await expect(page.getByTestId('consent-withdrawal-panel')).toHaveCount(0);
      expect(sent[1]).toEqual({
        path: '/consent-records/not-for-contract/withdrawal',
        body: { customerId: 'c-1', consentIds: ['k-1'] },
      });
    });

    test('a notice is published with what it says ticked, and the rest is declared', async ({
      page,
    }) => {
      const notice = (part: Partial<PrivacyNotice>): PrivacyNotice => ({
        id: 'n-1',
        touchpoint: 'onboarding_kyc',
        versionNumber: 2,
        textAr: 'نص',
        textEn: 'Text',
        legallyReviewedAt: null,
        publishedAt: '2026-12-01T08:00:00.000Z',
        missingContents: [],
        ...part,
      });
      await signIn(page, ['privacy-notice.publish', 'privacy-notice.read']);
      await serve(page, '/privacy-notices**', [
        notice({}),
        notice({
          id: 'n-2',
          touchpoint: 'claims',
          missingContents: ['WHO_WE_ARE', 'RECIPIENTS'],
        }),
      ]);
      const sent = await writes(page, '/privacy-notices', () => ({
        status: 201,
        json: notice({}),
      }));
      await page.goto('/privacy-notices');
      await expect(page.getByText(ar('c1pNoticeWhole'))).toBeVisible();
      await expect(page.getByText(ar('c1pNoticeRecipients'))).toBeVisible();
      await picture(page, 'notices');
      await fits(page, 'the privacy notices');
      await page.getByRole('button', { name: ar('pnPublishButton') }).click();
      await page
        .getByLabel(ar('pnTextArLabel'))
        .fill('نوضّح لك أي بيانات نجمع ولماذا وكيف تطلب تصحيحها.');
      await page.getByLabel(ar('pnTextEnLabel')).fill('What we collect.');
      await page.getByTestId('notice-part-PURPOSES').check();
      await page.getByTestId('notice-part-RIGHTS').check();
      await picture(page, 'notice-publish');
      await page
        .getByTestId('privacy-notices-panel')
        .getByRole('button', { name: ar('pnPublishButton') })
        .click();
      const asked = page.getByTestId('privacy-notice-publish');
      await expect(asked).toContainText(ar('c1pNoticeRetention'));
      await picture(page, 'notice-confirm');
      await asked.getByRole('button', { name: ar('pnPublishButton') }).click();
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0].body).toMatchObject({ contents: ['PURPOSES', 'RIGHTS'] });
    });

    test('a risk whose acceptance ended stands out, and is accepted until another day', async ({
      page,
    }) => {
      const risk = (part: Partial<RiskRegisterItem>): RiskRegisterItem => ({
        id: 'x-1',
        riskType: 'cyber',
        description: 'حقل الهوية في البرنامج القديم لا يقبل التشفير.',
        mitigationAction: null,
        status: 'open',
        loggedAt: '2026-08-01T08:00:00.000Z',
        closedAt: null,
        acceptance: 'NONE',
        acceptedUntil: null,
        acceptedReason: null,
        acceptedByName: null,
        ...part,
      });
      const accepted = {
        mitigationAction: 'يُستبدل البرنامج قبل نهاية السنة.',
        acceptedReason: 'المورّد الجديد قيد التعاقد.',
        acceptedByName: 'رنا العلي',
      };
      await signIn(page, ['risk-register.manage']);
      await serve(page, '/risk-register**', [
        risk({
          id: 'x-2',
          ...accepted,
          acceptance: 'ENDED',
          acceptedUntil: '2026-12-15',
        }),
        risk({}),
        risk({
          id: 'x-3',
          riskType: 'operational',
          description: 'الإصدار في فرع إربد على موظف واحد.',
          ...accepted,
          acceptance: 'STANDS',
          acceptedUntil: '2027-03-31',
        }),
      ]);
      const sent = await writes(page, '/risk-register', () => ({
        status: 201,
        json: risk({}),
      }));
      await page.goto('/operational-pi-risk');
      await expect(page.getByTestId('risks-ended')).toContainText('1');
      await expect(page.getByTestId('risk-standing-x-2')).toContainText(
        'المورّد الجديد قيد التعاقد.',
      );
      await picture(page, 'risks');
      await fits(page, 'the register of risks');
      await page.getByTestId('op-risk-open-x-1').click();
      await page.getByTestId('risk-accept-save').click();
      await expect(page.getByTestId('risk-accept-plan')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await picture(page, 'risk-accept');
      await page.getByTestId('risk-accept-until').fill('2027-06-30');
      await page
        .getByTestId('risk-accept-why')
        .fill('لا بديل للبرنامج قبل الصيف.');
      await page.getByTestId('risk-accept-plan').fill('يُستبدل في حزيران.');
      await page.getByTestId('risk-accept-save').click();
      await expect(page.getByTestId('op-panel')).toHaveCount(0);
      expect(sent).toEqual([
        {
          path: '/risk-register/x-1/accept',
          body: {
            acceptedUntil: '2027-06-30',
            reason: 'لا بديل للبرنامج قبل الصيف.',
            mitigationAction: 'يُستبدل في حزيران.',
          },
        },
      ]);
      // And one that stands is taken back from the same panel.
      await page.getByTestId('op-risk-open-x-3').click();
      await page.getByTestId('risk-accept-withdraw').click();
      await expect.poll(() => sent.length).toBe(2);
      expect(sent[1].path).toBe('/risk-register/x-3/accept/withdraw');
    });
  });
}
