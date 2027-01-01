import { expect, test, type Page } from '@playwright/test';
import { expectAbsentWithin } from './support/anchored';
import type { DsrHandling } from '../lib/pdpl/dsr-api';
import type { KeepingConsent } from '../lib/pdpl/retention-disposal-api';
import {
  API,
  LONG_NAME,
  ar,
  behindSecondProof,
  fits,
  serve,
  shot,
  signIn,
} from './support/module-11-rights';
import {
  identityPanel,
  pressConfirmIdentity,
  proveIdentity,
} from './support/module-11-identity';

/*
 * MODULE 11 item 12 and the longer keeping — the states of a data-subject request opened on its own
 * page, of the consent that lets a file be kept longer, and of the act that uses it. FIXTURES: what
 * the api answers is proved in `module-11-rights.e2e-spec.ts`.
 */

const HANDLE = ['dsr.handle'];
const REASON = 'أُجيب عن طلبه كتابةً على عنوانه.';

const request = (part: Partial<DsrHandling> = {}): DsrHandling => ({
  id: 'r-1',
  type: 'ACCESS',
  status: 'IN_PROGRESS',
  requestText: 'أريد نسخة من كل ما عندكم عني.',
  receivedAt: '2026-12-20T08:00:00.000Z',
  slaDueAt: '2027-01-20T08:00:00.000Z',
  identityVerified: true,
  recordNumber: '2026/14',
  requester: { capacity: 'SELF', name: null, hasPaper: false },
  otherSubject: null,
  verification: null,
  referredToDpoAt: '2026-12-20T09:00:00.000Z',
  extension: null,
  legalAdviceNote: null,
  answer: null,
  processedByUserId: null,
  closedByUserId: null,
  closedByName: null,
  closedAt: null,
  combinedDutyAct: null,
  customer: {
    id: 'c-1',
    customerNumber: 41,
    legalName: LONG_NAME,
    erased: false,
  },
  insuredPersonName: null,
  outcomes: [],
  copy: null,
  correctionsRecorded: null,
  erasure: null,
  consents: null,
  ...part,
});

const open = async (page: Page, view: DsrHandling, codes = HANDLE) => {
  await signIn(page, codes);
  await serve(page, `/dsr/${view.id}/handling`, view);
  await page.goto(`/dsr/${view.id}`);
};

for (const width of [1440, 390] as const) {
  test.describe(`module 11, his rights over his data at ${width}`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    test('a copy of his data: what is in it, a second proof, then the file', async ({
      page,
    }) => {
      const file = await behindSecondProof(page, '/dsr/r-1/copy');
      await open(
        page,
        request({
          copy: {
            sections: ['بياناته', 'وثائقه', 'مطالباته', 'موافقاته'],
            takenAt: null,
            handedOverNote: null,
          },
        }),
      );
      await expect(page.getByTestId('dsr-request-head')).toContainText(
        LONG_NAME,
      );
      await expect(page.getByTestId('dsr-copy-sections')).toContainText(
        'مطالباته',
      );
      await fits(page, 'a request to see his data');
      await shot(page, 'dsr-copy', width);

      await page.getByTestId('dsr-copy-download').click();
      const proof = identityPanel(page);
      await expect(proof).toBeVisible();
      await fits(page, 'the second proof');
      await shot(page, 'dsr-copy-second-proof', width);
      // An empty press names both boxes and asks nothing.
      await pressConfirmIdentity(page);
      await expect(
        proof.getByText(ar('errRequired', { الخانة: ar('authPasswordLabel') })),
      ).toBeVisible();
      expect(file.asked).toEqual([]);
      const saved = page.waitForEvent('download');
      await proveIdentity(page, { password: 'a password', code: '123456' });
      expect((await saved).suggestedFilename()).toBe(
        'نسخة-بيانات-العميل-41.xlsx',
      );
      expect(file.asked).toEqual([{ password: 'a password', code: '123456' }]);
      expect(file.taken).toBe(1);
      await expect(proof).toBeHidden();
    });

    /*
     * OWNER DECISION 242/7 — «a copy of his data» is done once the copy was downloaded, or once it
     * is written how it was handed over. What the api refuses is proved in
     * `module-18-left-b.e2e-spec.ts`; this is what the screen asks, says and sends.
     */
    test('a copy is done after it was downloaded, or with how it was handed over', async ({
      page,
    }) => {
      const SECTIONS = ['بياناته', 'وثائقه', 'مطالباته', 'موافقاته'];
      const HOW = 'سُلِّمت له ورقياً في المكتب.';
      await signIn(page, HANDLE);
      let view = request({
        copy: { sections: SECTIONS, takenAt: null, handedOverNote: null },
      });
      await page.route(`${API}/dsr/r-1/handling`, (r) =>
        r.fulfill({ status: 200, json: view }),
      );
      const sent: unknown[] = [];
      let refuse = true;
      await page.route(`${API}/dsr/r-1/fulfil`, (r) => {
        sent.push(r.request().postDataJSON());
        if (refuse) {
          refuse = false;
          return r.fulfill({
            status: 422,
            json: {
              statusCode: 422,
              code: 'DSR_COPY_HAND_OVER_NOTE_TOO_SHORT',
              message: 'English from the server',
              params: { العدد: 10 },
            },
          });
        }
        view = {
          ...view,
          status: 'FULFILLED',
          copy: { sections: SECTIONS, takenAt: null, handedOverNote: HOW },
          outcomes: [
            {
              outcome: 'DONE',
              reason: REASON,
              touched: ['COPY_GIVEN'],
              recordedByName: 'لينا حداد',
              recordedAt: '2026-12-28T09:00:00.000Z',
            },
          ],
        };
        return r.fulfill({ status: 201, json: {} });
      });
      await page.goto('/dsr/r-1');
      const outcome = page.getByTestId('dsr-outcome');
      // Nothing is asked about a copy before «done» is chosen, nor for a refusal.
      await expect(outcome.getByTestId('dsr-outcome-choice')).toBeVisible();
      await expectAbsentWithin(outcome, (scope) =>
        scope.getByTestId('dsr-outcome-copy-handed-over'),
      );
      await outcome.getByTestId('dsr-outcome-choice').selectOption('REFUSED');
      await expectAbsentWithin(outcome, (scope) =>
        scope.getByTestId('dsr-outcome-copy-handed-over'),
      );
      await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
      await expect(
        outcome.getByTestId('dsr-outcome-copy-missing'),
      ).toContainText(ar('m18bDsrCopyNotDownloaded'));
      await expect(
        outcome.getByTestId('dsr-outcome-copy-download'),
      ).toBeVisible();
      await outcome.getByTestId('dsr-outcome-reason').fill(REASON);
      // Not downloaded and nothing written: the form stops at the box and sends nothing.
      await outcome.getByTestId('dsr-outcome-save').click();
      // The box's label is a question, so the sentence under it does not repeat it.
      await expect(
        outcome.getByTestId('dsr-outcome-copy-handed-over'),
      ).toHaveAttribute('aria-invalid', 'true');
      await expect(
        outcome.locator('[data-dsr-copy-state]'),
      ).toContainText(ar('errRequiredUnnamed'));
      expect(sent, 'a copy that was neither taken nor described').toEqual([]);
      await fits(page, 'a copy that was not downloaded');
      await shot(page, 'dsr-copy-how-handed-over', width);

      await outcome.getByTestId('dsr-outcome-copy-handed-over').fill(HOW);
      await outcome.getByTestId('dsr-outcome-save').click();
      // The api's own refusal is said in the form, in Arabic, and what was typed stays.
      await expect(outcome).toContainText(
        ar('drDsrCopyHandOverNoteTooShort', { العدد: 10 }),
      );
      await expect(
        outcome.getByTestId('dsr-outcome-copy-handed-over'),
      ).toHaveValue(HOW);
      await outcome.getByTestId('dsr-outcome-save').click();
      // The press comes back before the request has left: asked until it has.
      await expect
        .poll(() => sent)
        .toEqual([
          { reason: REASON, copyHandedOverNote: HOW },
          { reason: REASON, copyHandedOverNote: HOW },
        ]);
      await expect(page.getByTestId('dsr-copy-handed-over')).toContainText(
        ar('m18bDsrCopyHandedOver', { النص: HOW }),
      );
      await fits(page, 'a copy handed over on paper');
    });

    test('a downloaded copy is said with its day and asks nothing more; an insured person’s is always written', async ({
      page,
    }) => {
      await signIn(page, HANDLE);
      const sent: unknown[] = [];
      await page.route(`${API}/dsr/*/fulfil`, (r) => {
        sent.push(r.request().postDataJSON());
        return r.fulfill({ status: 201, json: {} });
      });
      await serve(
        page,
        '/dsr/r-1/handling',
        request({
          copy: {
            sections: ['بياناته'],
            takenAt: '2026-12-27T09:00:00.000Z',
            handedOverNote: null,
          },
        }),
      );
      await page.goto('/dsr/r-1');
      const outcome = page.getByTestId('dsr-outcome');
      await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
      await expect(outcome.getByTestId('dsr-outcome-copy-taken')).toBeVisible();
      await expectAbsentWithin(outcome, (scope) =>
        scope.getByTestId('dsr-outcome-copy-handed-over'),
      );
      await expectAbsentWithin(outcome, (scope) =>
        scope.getByTestId('dsr-outcome-copy-download'),
      );
      await outcome.getByTestId('dsr-outcome-reason').fill(REASON);
      await outcome.getByTestId('dsr-outcome-save').click();
      await expect.poll(() => sent).toEqual([{ reason: REASON }]);

      // An insured person: no file is downloaded for him here, so it is always written.
      await serve(
        page,
        '/dsr/r-2/handling',
        request({
          id: 'r-2',
          customer: null,
          insuredPersonName: 'سلمى الخطيب',
          copy: { sections: ['بياناته'], takenAt: null, handedOverNote: null },
        }),
      );
      await page.goto('/dsr/r-2');
      const second = page.getByTestId('dsr-outcome');
      await second.getByTestId('dsr-outcome-choice').selectOption('DONE');
      await expect(
        second.getByTestId('dsr-outcome-copy-insured'),
      ).toContainText(ar('m18bDsrCopyInsuredNote'));
      await expectAbsentWithin(second, (scope) =>
        scope.getByTestId('dsr-outcome-copy-download'),
      );
      await expect(
        second.getByTestId('dsr-outcome-copy-handed-over'),
      ).toBeVisible();
      await fits(page, 'an insured person’s copy');
    });

    test('an erasure: the law in plain words, and one of four answers', async ({
      page,
    }) => {
      await open(
        page,
        request({
          type: 'DELETION',
          erasure: { answer: 'NOT_DUE', keptYears: 10 },
        }),
      );
      const card = page.getByTestId('dsr-erasure');
      await expect(card).toContainText(ar('drDsrEraseLaw', { السنوات: '10' }));
      await expect(card.locator('[data-erasure-answer]')).toHaveText(
        ar('drDsrEraseNotDue'),
      );
      // Nothing here erases: the only way is the batch, and only when his day came.
      await expectAbsentWithin(card, (scope) =>
        scope.getByRole('link', { name: ar('drDsrEraseOpenPage') }),
      );
      await fits(page, 'an erasure that is not due');
      await shot(page, 'dsr-erasure', width);

      await serve(
        page,
        '/dsr/r-1/handling',
        request({
          type: 'DELETION',
          erasure: { answer: 'DUE', keptYears: 10 },
        }),
      );
      await page.reload();
      await expect(
        card.getByRole('link', { name: ar('drDsrEraseOpenPage') }),
      ).toHaveAttribute('href', '/retention-disposal');
    });

    test('a hiding takes back the marketing consent alone, and the outcome is written with its reason', async ({
      page,
    }) => {
      const consents: DsrHandling['consents'] = [
        {
          id: 'k-1',
          purpose: 'MARKETING',
          isMarketing: true,
          stands: true,
          grantedAt: '2026-05-02T08:00:00.000Z',
          withdrawnAt: null,
        },
        {
          id: 'k-2',
          purpose: 'SHARING_WITH_INSURER',
          isMarketing: false,
          stands: true,
          grantedAt: '2026-05-02T08:00:00.000Z',
          withdrawnAt: null,
        },
      ];
      let view = request({ type: 'RESTRICTION', consents });
      const sent: unknown[] = [];
      await signIn(page, HANDLE);
      await page.route(`${API}/dsr/r-1/handling`, (r) =>
        r.fulfill({ status: 200, json: view }),
      );
      await page.route(`${API}/dsr/r-1/consents/k-1/withdraw`, (r) => {
        view = {
          ...view,
          consents: [
            {
              ...consents[0],
              stands: false,
              withdrawnAt: '2026-12-28T08:00:00.000Z',
            },
            consents[1],
          ],
        };
        return r.fulfill({ status: 201, json: view });
      });
      await page.route(`${API}/dsr/r-1/fulfil`, (r) => {
        sent.push(r.request().postDataJSON());
        view = {
          ...view,
          status: 'FULFILLED',
          outcomes: [
            {
              outcome: 'DONE',
              reason: REASON,
              touched: ['MARKETING_CONSENT'],
              recordedByName: 'لينا حداد',
              recordedAt: '2026-12-28T09:00:00.000Z',
            },
          ],
        };
        return r.fulfill({ status: 201, json: {} });
      });
      await page.goto('/dsr/r-1');
      const card = page.getByTestId('dsr-consents');
      await expect(card).toContainText(ar('drDsrHideHow'));
      await expect(card.locator('[data-dsr-consent="k-2"]')).toBeVisible();
      await expectAbsentWithin(
        card.locator('[data-dsr-consent="k-2"]'),
        (scope) => scope.getByRole('button'),
      );
      await fits(page, 'a request to hide his data');
      await shot(page, 'dsr-hiding', width);
      await card
        .locator('[data-dsr-consent="k-1"]')
        .getByRole('button', { name: ar('drDsrConsentTakeBack') })
        .click();
      await page
        .getByTestId('dsr-consent-withdraw-k-1')
        .getByRole('button', { name: ar('drDsrConsentTakeBack') })
        .click();
      await expect(
        card.locator('[data-dsr-consent="k-1"][data-stands="false"]'),
      ).toBeVisible();

      const outcome = page.getByTestId('dsr-outcome');
      await outcome.getByTestId('dsr-outcome-save').click();
      expect(sent, 'an empty form was sent').toEqual([]);
      await outcome.getByTestId('dsr-outcome-choice').selectOption('DONE');
      await outcome.getByTestId('dsr-outcome-reason').fill(REASON);
      await outcome.getByTestId('dsr-outcome-save').click();
      await expect(outcome.locator('[data-dsr-outcome="DONE"]')).toContainText(
        ar('drTouchedMarketing'),
      );
      expect(sent).toEqual([{ reason: REASON }]);
      await expect(outcome.getByTestId('dsr-outcome-next')).toBeVisible();
      await fits(page, 'an answered request');
      await shot(page, 'dsr-answered', width);
    });

    test('a correction opens his file, a new request asks for his identity first', async ({
      page,
    }) => {
      await open(
        page,
        request({
          type: 'CORRECTION',
          status: 'RECEIVED',
          identityVerified: false,
          correctionsRecorded: 0,
        }),
      );
      await expect(page.getByTestId('dsr-verify')).toBeVisible();
      await expect(page.getByTestId('dsr-open-customer')).toHaveAttribute(
        'href',
        '/customers/c-1',
      );
      const outcome = page.getByTestId('dsr-outcome');
      await expect(outcome.getByTestId('dsr-outcome-none')).toBeVisible();
      await expectAbsentWithin(outcome, (scope) =>
        scope.getByTestId('dsr-outcome-form'),
      );
      await fits(page, 'a request to correct');
      await shot(page, 'dsr-correction', width);
    });

    test('the request’s page while loading, failed and refused', async ({
      page,
    }) => {
      await signIn(page, HANDLE);
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(`${API}/dsr/r-1/handling`, async (r) => {
        await held;
        await r.fulfill({ status: 500, json: { message: 'no' } });
      });
      await page.goto('/dsr/r-1');
      await expect(page.getByRole('status').first()).toBeVisible();
      release();
      await expect(page.getByTestId('dsr-request-error')).toBeVisible();
      await expect(page.getByTestId('dsr-request-error')).not.toContainText(
        'no',
      );
      await signIn(page, ['dsr.log']);
      await page.reload();
      await expect(page.getByTestId('dsr-request-refused')).toContainText(
        ar('drDsrRefusalAct'),
      );
      await fits(page, 'a refused request');
    });

    test('an agreement to longer keeping carries what for and until when', async ({
      page,
    }) => {
      await signIn(page, ['consent.manage']);
      const sent: Record<string, unknown>[] = [];
      let rows: unknown[] = [];
      await page.route(`${API}/consent-records**`, (r) => {
        if (r.request().method() === 'POST') {
          sent.push(r.request().postDataJSON() as Record<string, unknown>);
          rows = [
            {
              id: 'k-9',
              customerId: 'c-1',
              insuredPersonId: null,
              leadId: null,
              subjectName: LONG_NAME,
              purpose: 'KEEPING_RECORDS_LONGER',
              isMarketing: false,
              granted: true,
              consentTextVersion: 'V1',
              grantedAt: '2026-12-28T08:00:00.000Z',
              withdrawnAt: null,
              isActive: true,
              isForTheContract: true,
              withdrawalRequestedAt: null,
              withdrawalReason: null,
              withdrawnByName: null,
              withdrawalToldOn: null,
              withdrawalToldChannel: null,
              withdrawalToldByName: null,
              createdAt: '2026-12-28T08:00:00.000Z',
              statedPurpose: 'ليجد مطالباته القديمة إذا عاد إلى المكتب.',
              validUntil: '2029-12-31',
              hasEnded: false,
            },
          ];
          return r.fulfill({ status: 201, json: rows[0] });
        }
        return r.fulfill({ status: 200, json: rows });
      });
      await serve(page, '/consent-text', {
        inForce: {
          id: 't-1',
          versionNumber: 1,
          purposeAr: 'خدمة وثائقك',
          purposeEn: null,
          dataCategoriesAr: 'بيانات الهوية',
          dataCategoriesEn: null,
          sharingPartiesAr: 'شركات التأمين',
          sharingPartiesEn: null,
          publishedAt: '2026-01-01T00:00:00.000Z',
          publishedByNameShown: 'لينا حداد',
        },
        series: [],
      });
      await page.goto('/consent');
      await page.getByTestId('consent-new').click();
      const form = page.locator('[data-consent-capture]');
      // A file is found though it is blocked: his rights did not end with the relationship.
      const searched: string[] = [];
      await page.route(`${API}/customers/search**`, (r) => {
        searched.push(new URL(r.request().url()).searchParams.get('purpose')!);
        return r.fulfill({
          status: 200,
          json: [
            {
              id: 'c-1',
              customerNumber: 41,
              legalName: LONG_NAME,
              customerType: 'CORPORATE',
              status: 'ACTIVE',
              registrationNumber: null,
              taxRegistrationNumber: null,
            },
          ],
        });
      });
      await form
        .locator('[data-entity-search-term="dataSubject"]')
        .fill('أبناء');
      await page.locator('[data-entity-search-option="c-1"]').click();
      expect(searched).toContain('data-rights');
      await form
        .locator('select[name="purpose"]')
        .selectOption('KEEPING_RECORDS_LONGER');
      await expect(form.getByTestId('consent-stated-purpose')).toBeVisible();
      await fits(page, 'the agreement to longer keeping');
      await shot(page, 'consent-longer-keeping', width);
      await form.locator('[data-consent-box="processing"]').check();
      await form.locator('[data-consent-channel-option="IN_PERSON"]').check();
      await page
        .getByRole('button', { name: ar('consRecordButton') })
        .last()
        .click();
      expect(sent, 'an unstated period was sent').toEqual([]);
      await form
        .getByTestId('consent-stated-purpose')
        .fill('ليجد مطالباته القديمة إذا عاد إلى المكتب.');
      await form.getByTestId('consent-valid-until').fill('2029-12-31');
      await page
        .getByRole('button', { name: ar('consRecordButton') })
        .last()
        .click();
      await expect(
        page.locator('[data-longer-keeping="stands"]'),
      ).toContainText('ليجد مطالباته القديمة');
      expect(sent[0]).toMatchObject({
        purpose: 'KEEPING_RECORDS_LONGER',
        statedPurpose: 'ليجد مطالباته القديمة إذا عاد إلى المكتب.',
        validUntil: '2029-12-31',
      });
    });

    test('his file is kept longer from the list of who agreed', async ({
      page,
    }) => {
      const agreed = (part: Partial<KeepingConsent>): KeepingConsent => ({
        id: 'k-1',
        customerId: 'c-1',
        customerName: LONG_NAME,
        statedPurpose: 'ليجد مطالباته القديمة إذا عاد إلى المكتب.',
        validUntil: '2029-12-31',
        fileKeptLonger: false,
        recordIds: [],
        ...part,
      });
      await signIn(page, ['retention.extend', 'retention-schedule.read']);
      await page.route(`${API}/retention-**`, (r) =>
        r.fulfill({ status: 200, json: [] }),
      );
      await page.route(`${API}/legal-holds**`, (r) =>
        r.fulfill({ status: 200, json: [] }),
      );
      let kept = false;
      let none = true;
      await page.route(`${API}/retention-notices/keeping-consents**`, (r) =>
        r.fulfill({
          status: 200,
          json: none ? [] : [agreed({ fileKeptLonger: kept })],
        }),
      );
      const sent: unknown[] = [];
      await page.route(`${API}/retention-notices/extend`, (r) => {
        sent.push(r.request().postDataJSON());
        kept = true;
        return r.fulfill({
          status: 201,
          json: { extended: 1, extendedUntil: '2029-12-31' },
        });
      });
      const openTab = async () => {
        await page.goto('/retention-disposal');
        await page.locator('[role="tab"][data-tab="notices"]').click();
      };
      await openTab();
      await expect(page.getByTestId('keeping-consents-none')).toContainText(
        ar('drKeepNoneNext'),
      );
      none = false;
      await openTab();
      await expect(page.getByTestId('keeping-consents')).toContainText(
        LONG_NAME,
      );
      await fits(page, 'who agreed to longer keeping');
      await shot(page, 'keeping-longer', width);
      await page.getByTestId('keep-longer-k-1').click();
      const form = page.getByTestId('keep-longer-form');
      await form.getByTestId('keep-longer-save').click();
      expect(sent, 'an unexplained extension was sent').toEqual([]);
      await form
        .getByTestId('keep-longer-note')
        .fill('طلب أن يجد مطالباته القديمة.');
      await fits(page, 'keeping one file longer');
      await shot(page, 'keeping-longer-panel', width);
      await form.getByTestId('keep-longer-save').click();
      await expect(page.getByTestId('keeping-consents-saved')).toBeVisible();
      await expect(page.locator('[data-keeping-consent="k-1"]')).toContainText(
        ar('drKeepAlready'),
      );
      expect(sent).toEqual([
        {
          recordCategory: 'CustomerFile',
          recordIds: ['c-1'],
          basis: 'CUSTOMER_EXPLICIT_CONSENT',
          consentRecordId: 'k-1',
          note: 'طلب أن يجد مطالباته القديمة.',
        },
      ]);
    });
  });
}
