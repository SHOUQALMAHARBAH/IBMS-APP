import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  noSideways,
  serveRecords,
  share,
  sharingPage,
} from './support/closing-1-records';

/** CLOSING STAGE 1, procedure 6 — sharing data, asked for and decided. FIXTURES, not the api. */
const ASKS = ['data-sharing.request'];
const DECIDES = ['data-sharing.approve'];
const UNDER = /^\/data-sharing-approvals/;
const PATH = '/data-sharing-approvals';

test('a request with no secure channel goes to the officer with its reason', async ({
  page,
}) => {
  const sent = await serveRecords(page, sharingPage([share()]), ASKS, UNDER);
  await page.goto(PATH);
  await page.getByTestId('dsa-new').click();
  const form = page.getByTestId('dsa-form');
  await form.getByTestId('dsa-send').click();
  await expect(form).toContainText('أدخل الغرض من المشاركة');
  expect(sent).toHaveLength(0);

  await form.getByTestId('answer-f002').fill('مخمّن خسائر من إربد');
  await form.getByTestId('answer-f003').fill('تقدير خسارة مطالبة');
  await form.getByTestId('answer-f004').fill('تقرير الحادث وحده');
  await form
    .getByTestId('answer-f005')
    .selectOption('الجهة المستقبِلة داخل الأردن');
  await form.getByTestId('answer-f007').selectOption('ضرورة تعاقدية');
  await form.getByTestId('dsa-classification').selectOption('CONFIDENTIAL');
  // Data of this grade is offered the secure channels only.
  await expect(form.getByTestId('dsa-channel')).not.toContainText(
    'غير مُشفَّر',
  );
  await form.getByTestId('dsa-no-channel').check();
  await expect(form.getByTestId('dsa-channel')).toHaveCount(0);
  await form
    .getByTestId('dsa-no-channel-why')
    .fill('ليس عنده بريد مشفّر ولا بوابة');
  await form.getByTestId('dsa-send').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: PATH,
    body: {
      classification: 'CONFIDENTIAL',
      noSecureChannelReason: 'ليس عنده بريد مشفّر ولا بوابة',
      isRegulatoryChannel: false,
    },
  });
  expect(sent[0].body).not.toHaveProperty('channel');
});

test('a regulator is verified in writing before the request goes, except the Central Bank’s own portal', async ({
  page,
}) => {
  const sent = await serveRecords(page, sharingPage([share()]), ASKS, UNDER);
  await page.goto(PATH);
  await page.getByTestId('dsa-new').click();
  const form = page.getByTestId('dsa-form');
  await form.getByTestId('answer-f002').fill('دائرة تحقيق');
  await form.getByTestId('answer-f003').fill('تحقيق في حادث');
  await form.getByTestId('answer-f004').fill('ملف المطالبة');
  await form
    .getByTestId('answer-f005')
    .selectOption('الجهة المستقبِلة داخل الأردن');
  await form.getByTestId('answer-f007').selectOption('التزام قانوني');
  await form.getByTestId('dsa-classification').selectOption('CONFIDENTIAL');
  await form.getByTestId('dsa-regulator').check();
  await form.getByTestId('dsa-channel').selectOption('CBJ_REGULATORY_PORTAL');
  await expect(form.getByTestId('dsa-verified')).toHaveCount(0);
  await form.getByTestId('dsa-channel').selectOption('ENCRYPTED_EMAIL');
  await form.getByTestId('dsa-send').click();
  await expect(form).toContainText('أدخل المستشار القانوني الذي راجعته');
  await form.getByTestId('dsa-verified').fill('كتاب رسمي رقم 14 بتاريخ 1/2');
  await form.getByTestId('dsa-adviser').fill('المحامي سالم (تجريبي)');
  await form.getByTestId('dsa-send').click();
  await expect(form).toBeHidden();
  expect(sent[0].body.regulatorVerifiedHow).toBe(
    'كتاب رسمي رقم 14 بتاريخ 1/2 — المستشار القانوني: المحامي سالم (تجريبي)',
  );
});

test('the officer names the safe way before he approves', async ({ page }) => {
  const sent = await serveRecords(
    page,
    sharingPage([
      share({
        channel: 'OTHER_UNSECURED',
        noSecureChannelReason: 'ليس عنده بريد مشفّر',
      }),
    ]),
    DECIDES,
    UNDER,
  );
  await page.goto(PATH);
  await expect(
    page.locator('[data-pipeline="data-sharing-approvals"]'),
  ).toContainText('لا قناة آمنة معها بعد');
  await expect(page.getByTestId('dsa-secure')).toContainText('من أصل 12');
  await page.getByTestId('dsa-decide').click();
  const file = page.getByTestId('dsa-file');
  await expect(file).toContainText('ليس عنده بريد مشفّر');
  await expect(file).toContainText('ضرورة تعاقدية');
  await file.getByTestId('dsa-decision-choice').selectOption('APPROVE');
  await file.getByTestId('dsa-decision-save').click();
  await expect(file).toContainText('اختر');
  expect(sent).toHaveLength(0);
  await file
    .getByTestId('dsa-safe-way')
    .selectOption('IN_PERSON_ENCRYPTED_MEDIA');
  await file.getByTestId('dsa-decision-save').click();
  await expect(file).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: `${PATH}/dsa-1/approve`,
    body: { channel: 'IN_PERSON_ENCRYPTED_MEDIA' },
  });
});

test('what the officer asked is answered by whoever made the request', async ({
  page,
}) => {
  const waiting = share({
    waitsForInformation: true,
    requestedByMe: true,
    note: 'ما الحاجة إلى الصور؟',
  });
  const sent = await serveRecords(page, sharingPage([waiting]), ASKS, UNDER);
  await page.goto(PATH);
  await page.getByTestId('dsa-answer').click();
  const form = page.getByTestId('dsa-form');
  await expect(form.getByTestId('answer-f004')).toHaveValue(
    'تقرير الحادث وصوره',
  );
  await form.getByTestId('answer-f004').fill('تقرير الحادث وحده');
  await form.getByTestId('dsa-send').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({ method: 'PATCH', path: `${PATH}/dsa-1` });
});

test('whoever made a request does not decide it, and a refusal of the api is said in the panel', async ({
  page,
}) => {
  await serveRecords(
    page,
    sharingPage([share({ requestedByMe: true }), share({ id: 'dsa-2' })]),
    [...ASKS, ...DECIDES],
    UNDER,
    {
      status: 422,
      json: { code: 'DATA_SHARING_ALREADY_DECIDED', message: 'decided' },
    },
  );
  await page.goto(PATH);
  await page.getByTestId('dsa-decide').first().click();
  await expect(page.getByTestId('dsa-file')).toContainText('يقرّره غيرك');
  await expect(page.getByTestId('dsa-decision')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByTestId('dsa-decide').nth(1).click();
  await page.getByTestId('dsa-decision-choice').selectOption('REFUSE');
  await page.getByTestId('dsa-note').fill('لا ضرورة لإرسال هذه البيانات');
  await page.getByTestId('dsa-decision-save').click();
  await expect(page.getByRole('dialog')).toContainText(
    'صدر القرار على طلب مشاركة البيانات هذا',
  );
});

test('fits a phone, and passes the accessibility check @a11y', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveRecords(page, sharingPage([share()]), DECIDES, UNDER);
  await page.goto(PATH);
  await page.getByTestId('dsa-decide').click();
  await expect(page.getByTestId('dsa-decision')).toBeVisible();
  expect(await noSideways(page)).toBe(true);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);
});
