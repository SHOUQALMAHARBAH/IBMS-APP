import { expect, test } from '@playwright/test';
import { openTab } from '../support/claims-live';
import { LIVE_COMPANY_ONE, liveStackReason, signInLive } from '../support/live';
import { shoot as shootInto } from '../support/module-7-live';
import { open } from '../support/module-8-live';
import { answerOf, aRequestAt, call } from '../support/module-19-live';

/**
 * THE CLOSING STAGE, SECOND MESSAGE, ITEM 2 (ط٥٩) — a request for quotes and the office's own mailbox.
 *
 * ⚠️ The walk's offices have no mailbox connected, and no message of a walk may reach an address: what
 * is walked is that the button says so and the download stays. The sending itself is proved with a
 * catching mailbox in `closing-2-request-mail.e2e-spec.ts` and drawn in `request-by-mail.test.tsx`.
 */
const STAMP = String(Date.now()).slice(-9);

test.describe('live — a request for quotes and the office’s mailbox', () => {
  test.use({ timezoneId: 'Asia/Amman', actionTimeout: 30_000 });

  test.beforeAll(async () => {
    const reason = await liveStackReason();
    test.skip(reason !== null, `live stack not available: ${reason}`);
  });

  test('with no mailbox the button says so and the download stays, and a company on the portal is not offered it', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const j = await aRequestAt(LIVE_COMPANY_ONE, `شركة بريد الطلب ${STAMP}`);
    await signInLive(page, 'placement');
    await open(page, `/rfqs/${j.rfqId}`);
    await openTab(page, 'insurers');
    const panel = page.getByTestId('rfq-send-readiness');
    await expect(panel).toBeVisible();

    const { lines } = await call<{
      lines: { submissionId: string; onPortal: boolean; status: string }[];
    }>(['placement'], 'get', `/rfqs/${j.rfqId}/send-readiness`);
    const byHand = lines.find((l) => !l.onPortal)!.submissionId;
    await expect(
      panel.getByTestId(`rfq-mail-open-${j.submissionId}`),
    ).toHaveCount(0);
    const button = panel.getByTestId(`rfq-mail-open-${byHand}`);
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(panel.getByTestId(`rfq-readiness-${byHand}`)).toContainText(
      'لم يُربط بريد المكتب بعد',
    );
    await expect(panel.getByTestId(`rfq-package-${byHand}`)).toBeEnabled();
    await shootInto(page, 'request-mail-no-mailbox', 'C2');

    // The api says the same to whoever does not come from the screen.
    await panel.getByTestId(`rfq-consent-box-${byHand}`).check();
    await panel
      .getByTestId(`rfq-consent-channel-${byHand}`)
      .selectOption('IN_PERSON');
    await panel.getByTestId(`rfq-consent-record-${byHand}`).click();
    await expect(
      panel.getByTestId(`rfq-consent-granted-${byHand}`),
    ).toBeVisible();
    const refused = await answerOf(
      ['placement'],
      'post',
      `/rfq-insurers/${byHand}/mail`,
      { to: 'nobody@example.test', subject: 'طلب', body: 'نص' },
    );
    expect([refused.status, refused.code]).toEqual([
      422,
      'RFQ_MAIL_NEEDS_MAILBOX',
    ]);
  });
});
