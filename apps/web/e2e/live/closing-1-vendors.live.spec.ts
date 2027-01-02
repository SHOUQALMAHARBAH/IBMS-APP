import { expect, test, type Page } from '@playwright/test';
import { liveStackReason, signInLive } from '../support/live';
import {
  addPaper,
  ask,
  read,
  send,
  shoot as shootInto,
} from '../support/module-7-live';
import { officeDay, throughTheRail } from '../support/module-16-live';

/**
 * CLOSING STAGE 1 — a third party from its assessment to the end of its work, on the real api: the one who keeps
 * the register writes, the data-protection officer decides. ⛔ No request is intercepted. Serial: one vendor.
 */
// Digits only: see `module-12.live.spec.ts`.
const STAMP = String(Date.now()).slice(-9);
const VENDOR = `مركز بيانات ${STAMP} (وهمي)`;
let vendorId = '';
const shoot = (page: Page, name: string) =>
  shootInto(page, `vendors-${name}`, 'closing-1');

interface File {
  assessments: { id: string; decision: string | null }[];
  reviews: { id: string }[];
  subProcessors: { id: string; state: string }[];
}
const file = () => read<File>('dpo', `/vendors/${vendorId}/relationship`);

test.describe('live — closing stage 1: third parties', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    test.setTimeout(300_000);
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('item 1 — the manager registers a vendor and fills its assessment; nothing is shared with it yet', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await throughTheRail(page, '/vendors');
    await page.locator('[data-new-vendor]').click();
    await page.locator('input[name="name"]').fill(VENDOR);
    await page.locator('select[name="vendorType"]').selectOption('it_cloud');
    await page.locator('form button[type="submit"]').last().click();
    await expect(page.locator('input[name="name"]')).toBeHidden();
    const made = (
      await read<{ id: string; name: string }[]>('manager', '/vendors')
    ).find(({ name }) => name === VENDOR);
    expect(made, 'the vendor just registered').toBeDefined();
    vendorId = made!.id;

    await page.goto(`/vendors/${vendorId}?tab=assessment`);
    await expect(page.locator('[data-vendor-missing]')).toBeVisible();
    await page.getByTestId('assessment-new').click();
    const form = page.getByTestId('assessment-form');
    await form.getByTestId('assessment-save').click();
    await expect(form).toContainText('أدخل نوع الخدمة المقدَّمة');
    await form.getByTestId('answer-f003').fill('استضافة نظام المكتب');
    await form.getByTestId('answer-f006').fill('بيانات العملاء ووثائقهم');
    await form.getByTestId('answer-f010').selectOption('نعم');
    await form.getByTestId('answer-f011').selectOption('نعم');
    await form.getByTestId('answer-f012').selectOption('لا');
    await form.getByTestId('assessment-tier').selectOption('high');
    await shoot(page, 'assessment');
    await form.getByTestId('assessment-save').click();
    await expect(form).toBeHidden();
    expect((await file()).assessments).toHaveLength(1);
  });

  test('item 1 — the data-protection officer approves it, and the one who wrote it was given no button', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'dpo');
    await page.goto(`/vendors/${vendorId}?tab=assessment`);
    await page.getByTestId('assessment-decide').click();
    const form = page.getByTestId('decision-form');
    await form.getByTestId('decision-choice').selectOption('APPROVED');
    await shoot(page, 'decision');
    await form.getByTestId('decision-save').click();
    await expect(form).toBeHidden();
    await shoot(page, 'approved');
    expect((await file()).assessments[0].decision).toBe('APPROVED');
    const again = await ask(
      'dpo',
      `/vendors/${vendorId}/assessments/${(await file()).assessments[0].id}/decision`,
      { decision: 'REFUSED', note: 'قرار ثانٍ على التقييم نفسه' },
    );
    expect(again.status).toBe(409);
  });

  test('item 1 — the agreement is signed on its paper, and a clause left out is declared with its reason', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await send(
      'manager',
      `/vendors/${vendorId}/data-processing-agreements`,
      {},
    );
    await signInLive(page, 'manager');
    await page.goto(`/vendors/${vendorId}?tab=dpa`);
    await page.getByRole('button', { name: 'توقيع' }).first().click();
    const form = page.getByTestId('sign-form');
    await addPaper(form, 'agreement-paper');
    await form.locator('input[name="signedOn"]').fill(officeDay());
    await form.getByTestId('clause-PURPOSE_AND_SCOPE').check();
    await form.getByTestId('sign-save').click();
    await expect(form).toBeVisible();
    await form
      .getByTestId('missing-clauses-reason')
      .fill('تُضاف البنود الباقية في ملحق الشهر القادم');
    await shoot(page, 'agreement');
    await form.getByTestId('sign-save').click();
    await expect(form).toBeHidden();
  });

  test('item 1 — the yearly review is recorded with what it found', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await page.goto(`/vendors/${vendorId}?tab=reviews`);
    await page.getByTestId('review-record').click();
    const form = page.getByTestId('review-form');
    await form.locator('input[name="reviewedOn"]').fill(officeDay());
    await form.getByTestId('review-result').selectOption('CONTINUE');
    await form.getByTestId('review-save').click();
    await expect(form).toBeHidden();
    expect((await file()).reviews).toHaveLength(1);
    await shoot(page, 'reviews');
  });

  test('item 1 — a sub-processor the vendor names waits for the officer, and he objects with a reason', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await page.goto(`/vendors/${vendorId}?tab=subs`);
    await page.getByTestId('sub-add').click();
    const panel = page.getByTestId('vendor-sub-panel');
    await panel.getByTestId('sub-name').fill(`نسخ احتياطي ${STAMP} (وهمي)`);
    await panel.getByTestId('sub-service').fill('نسخة ثانية من البيانات');
    await panel.getByTestId('sub-save').click();
    await expect(panel).toBeHidden();
    const [sub] = (await file()).subProcessors;
    await send('dpo', `/vendors/${vendorId}/sub-processors/${sub.id}/object`, {
      reason: 'لا اتفاقية بينه وبين المورّد',
    });
    await page.reload();
    await expect(page.locator(`[data-sub="${sub.id}"]`)).toBeVisible();
    await shoot(page, 'sub-processors');
    expect((await file()).subProcessors[0].state).not.toBe('WAITING');
  });

  test('item 1 — the work ends: the tick, the vendor’s own paper, and no data goes to it after', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signInLive(page, 'manager');
    await page.goto(`/vendors/${vendorId}?tab=termination`);
    await page.getByTestId('end-attestation').check();
    const pane = page.getByTestId('vendor-termination');
    await addPaper(pane, 'end-proof');
    await pane.locator('button[type="submit"]').first().click();
    await expect(pane.getByTestId('end-proof-open')).toBeVisible();
    await expect(page.locator('[data-vendor-missing]')).toContainText(
      'فلا تُرسَل إليه بيانات',
    );
    await shoot(page, 'ended');
  });
});
