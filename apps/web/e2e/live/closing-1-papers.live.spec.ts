import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive, type LiveActor } from '../support/live';
import { throughTheRail } from '../support/module-16-live';
import {
  addPaper,
  ask,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';
import { open } from '../support/module-8-live';
import type { OperationPaper } from '../../lib/operation-form/operation-paper-api';

/**
 * CLOSING STAGE 1, PART 2 ITEM 10 — the ten privacy forms, each from the record it is about. ⛔ No request is
 * intercepted.
 */
const STAMP = String(Date.now()).slice(-9);
const shoot = (page: Page, name: string) =>
  shootInto(page, `papers-${name}`, 'closing-1');
const panelOf = (page: Page) => page.getByTestId('operation-paper-panel');

/** Each form: who may open its record, where the records are listed, and the screen its button stands on. */
const FROM_THE_DEMO: {
  form: string;
  operation: string;
  who: LiveActor;
  list: string;
  screen: (id: string) => string;
  /** Which of the listed records it is for. */
  of?: (row: Record<string, unknown>) => boolean;
}[] = [
  {
    form: 'PRIV-FRM-01',
    operation: 'ACCESS_REQUEST',
    who: 'dpo',
    list: '/dsr',
    screen: (id) => `/dsr/${id}`,
    of: (r) => r.type === 'ACCESS' && r.customerId !== null,
  },
  {
    form: 'PRIV-FRM-02',
    operation: 'CORRECTION_REQUEST',
    who: 'dpo',
    list: '/dsr',
    screen: (id) => `/dsr/${id}`,
    of: (r) => r.type === 'CORRECTION' && r.customerId !== null,
  },
  {
    form: 'PRIV-FRM-03',
    operation: 'ERASURE_REQUEST',
    who: 'dpo',
    list: '/dsr',
    screen: (id) => `/dsr/${id}`,
    of: (r) => r.type === 'DELETION' && r.customerId !== null,
  },
  {
    form: 'PRIV-FRM-04',
    operation: 'CONSENT',
    who: 'dpo',
    list: '/consent-records',
    screen: () => '/consent',
    of: (r) => r.withdrawnAt === null,
  },
  {
    form: 'PRIV-FRM-05',
    operation: 'CONSENT_WITHDRAWAL',
    who: 'dpo',
    list: '/consent-records',
    screen: () => '/consent',
    of: (r) => r.withdrawnAt !== null,
  },
  {
    form: 'PRIV-FRM-06',
    operation: 'INCIDENT',
    who: 'dpo',
    list: '/incidents',
    screen: (id) => `/incidents?incident=${id}`,
  },
  {
    form: 'PRIV-FRM-07',
    operation: 'THIRD_PARTY',
    who: 'dpo',
    list: '/vendors',
    screen: (id) => `/vendors/${id}`,
    of: (r) => r.riskTier !== null && r.crossBorderTransfer !== null,
  },
  {
    form: 'PRIV-FRM-08',
    operation: 'IMPACT_ASSESSMENT',
    who: 'dpo',
    list: '/dpia-screenings',
    screen: () => '/dpia-screenings',
  },
  {
    form: 'PRIV-FRM-09',
    operation: 'DATA_SHARING',
    who: 'dpo',
    list: '/data-sharing-approvals',
    screen: () => '/data-sharing-approvals',
  },
];

test.describe('live — closing stage 1: a record prints its own paper', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.beforeEach(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 10 — a short impact assessment: the record fills its paper, what it does not say is written and is there tomorrow, and the signed copy closes it', async ({
    page,
  }) => {
    const subject = `تطبيق لمتابعة الأقساط ${STAMP}`;
    await send('dpo', '/dpia-screenings', {
      subjectDescription: subject,
      qSensitiveData: false,
      qLargeScaleProcessing: false,
      qCrossBorderTransfer: false,
      qNewTechnologyMonitoring: false,
      qNewDigitalChannel: true,
    });
    await signInLive(page, 'dpo');
    await throughTheRail(page, '/dpia-screenings');
    const button = page
      .locator('tr')
      .filter({ hasText: subject })
      .getByTestId('paper-of-impact_assessment');
    await button.click();
    const panel = panelOf(page);
    await expect(panel).toContainText(subject);
    await shoot(page, 'impact-assessment');
    await panel.getByTestId('paper-write').click();
    const purpose = panel.locator('textarea, input[type="text"]').first();
    await purpose.fill('متابعة مواعيد الدفع وتذكير العميل بها');
    await panel.getByTestId('paper-save').click();
    await expect(panel.getByTestId('paper-form')).toBeHidden();

    // He leaves, comes back, and it is there.
    await open(page, '/dpia-screenings');
    await button.click();
    await expect(panel).toContainText('متابعة مواعيد الدفع');
    const download = page.waitForEvent('download');
    await panel.getByTestId('paper-print-pdf').click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);

    await panel.getByTestId('paper-signed-save').click();
    await expect(panel.getByTestId('paper-signed-form')).toContainText(
      'أدخل النسخة الموقَّعة',
    );
    await addPaper(panel, 'paper-signed-file');
    await panel.getByTestId('paper-signed-save').click();
    await expect(panel.getByTestId('paper-signed')).toBeVisible();
    await expect(panel.getByTestId('paper-write')).toHaveCount(0);
    await shoot(page, 'impact-assessment-signed');
  });

  for (const one of FROM_THE_DEMO) {
    test(`item 10 — ${one.form} prints from a record of the demo, on the record's own screen`, async ({
      page,
    }) => {
      const answer = await read<
        Record<string, unknown>[] | { items: Record<string, unknown>[] }
      >(one.who, one.list);
      const rows = Array.isArray(answer) ? answer : answer.items;
      const record = rows.find(one.of ?? (() => true));
      expect(record, `a record for ${one.form} in the demo`).toBeDefined();
      const id = String(record?.id);
      const paper = await read<OperationPaper>(
        one.who,
        `/operation-papers/${one.operation}/${id}`,
      );
      expect(
        paper.boxes.filter((b) => b.value).length,
        'boxes that hold something before anybody writes',
      ).toBeGreaterThan(3);
      await signInLive(page, one.who);
      await open(page, one.screen(id));
      await page
        .locator(
          `[data-testid="paper-of-${one.operation.toLowerCase()}"][data-record="${id}"]`,
        )
        .click();
      const panel = panelOf(page);
      await expect(panel.getByRole('heading', { level: 3 })).toHaveText(
        paper.name,
      );
      await shoot(page, one.form.toLowerCase());
      for (const format of ['pdf', 'docx']) {
        const download = page.waitForEvent('download');
        await panel.getByTestId(`paper-print-${format}`).click();
        expect((await download).suggestedFilename()).toBe(
          `${paper.name}.${format}`,
        );
      }
    });
  }

  /*
   * ⚠️ PRIV-FRM-10 IS NOT PRINTED HERE: its record comes after an erasure, and the seven days before one
   * are counted by the database. `closing-1-operation-papers.e2e-spec.ts` prints it from a batch that was
   * carried out.
   */
  test('item 10 — PRIV-FRM-10: a batch that is not carried out offers no certificate to print', async ({
    page,
  }) => {
    await signInLive(page, 'dpo');
    await open(page, '/retention-disposal?tab=batches');
    await expect(
      page
        .getByRole('region', { name: 'طلبات المحو' })
        .getByRole('heading', { level: 4 })
        .first(),
    ).toBeVisible();
    await expect(
      page.locator('main [data-testid="paper-of-destruction"]'),
    ).toBeHidden();
  });

  test('item 10 — whoever holds no code of the record is refused its paper', async () => {
    const [vendor] = await read<{ id: string }[]>('dpo', '/vendors');
    expect(
      await ask('claims', `/operation-papers/THIRD_PARTY/${vendor.id}/print`, {
        format: 'pdf',
      }),
    ).toEqual({
      status: 403,
      code: 'OPERATION_PAPER_NEEDS_ITS_RECORD_PERMISSION',
    });
  });
});
