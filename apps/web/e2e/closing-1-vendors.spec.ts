import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  agreement,
  assessment,
  noSideways,
  PDF,
  serveRecords,
  servePapers,
  vendor,
  vendorPage,
} from './support/closing-1-records';

/** CLOSING STAGE 1, procedure 10 — a third party, from its assessment to its end. FIXTURES, not the api. */
const READ = ['vendor.read'];
const OWNER = [...READ, 'vendor.update', 'vendor.deactivate'];
const OFFICER = [...READ, 'dpa.approve'];
const UNDER = /^\/(vendors|data-processing-agreements)/;

test('the register says how many parties have no agreement, and shows them', async ({
  page,
}) => {
  await serveRecords(
    page,
    {
      '/vendors': [
        vendor(),
        vendor({
          id: 'ven-2',
          name: 'مطبعة النور (تجريبي)',
          riskTier: 'medium',
        }),
      ],
      '/vendors/agreement-coverage': {
        mediumAndHigh: 2,
        withoutAgreement: 1,
        vendorIds: ['ven-2'],
      },
    },
    READ,
    UNDER,
  );
  await page.goto('/vendors');
  const card = page.getByTestId('agreement-coverage');
  await expect(card).toContainText('من أصل 2');
  await card.getByTestId('agreement-coverage-show').click();
  await expect(page.getByText('مطبعة النور (تجريبي)').first()).toBeVisible();
  await expect(
    page.getByRole('table').getByText('مركز بيانات البتراء (تجريبي)'),
  ).toHaveCount(0);
});

test('an assessment is the office’s own form, and goes whole to the officer', async ({
  page,
}) => {
  const sent = await serveRecords(page, vendorPage(), OWNER, UNDER);
  await page.goto('/vendors/ven-1');
  await expect(page.locator('[data-vendor-missing]')).toContainText(
    'لم يُقيَّم هذا المورّد بعد',
  );
  await page.locator('[data-vendor-missing-goto="assessment"]').click();
  await page.getByTestId('assessment-new').click();
  const form = page.getByTestId('assessment-form');
  await expect(form).toContainText('ثالثاً: الفحص الأمني الأساسي');
  await form.getByTestId('assessment-save').click();
  await expect(form).toContainText('أدخل نوع الخدمة المقدَّمة');
  expect(sent).toHaveLength(0);

  await form.getByTestId('answer-f003').fill('استضافة نظام المكتب');
  await form.getByTestId('answer-f006').fill('بيانات العملاء ووثائقهم');
  await form.getByTestId('answer-f010').selectOption('نعم');
  await form.getByTestId('answer-f011').selectOption('لا');
  await form.getByTestId('answer-f012').selectOption('لا');
  await form.getByTestId('assessment-subs-who').fill('شركة نسخ احتياطي');
  await form.getByTestId('assessment-tier').selectOption('medium');
  await form.getByTestId('assessment-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: '/vendors/ven-1/assessments',
    body: {
      crossBorderTransfer: false,
      usesSubProcessors: true,
      subProcessorDetails: 'شركة نسخ احتياطي',
      riskTier: 'medium',
    },
  });
  expect(sent[0].body.answers).toContainEqual({ key: 'f010', value: 'نعم' });
});

test('the officer decides, and whoever wrote it does not', async ({ page }) => {
  const sent = await serveRecords(
    page,
    vendorPage({ relationship: { assessments: [assessment()] } }),
    OFFICER,
    UNDER,
  );
  await page.goto('/vendors/ven-1?tab=assessment');
  await page.getByTestId('assessment-decide').click();
  const form = page.getByTestId('decision-form');
  await expect(form).toContainText('بيانات العملاء ووثائقهم ومطالباتهم');
  await form.getByTestId('decision-choice').selectOption('MORE_INFORMATION');
  await form.getByTestId('decision-save').click();
  expect(sent).toHaveLength(0);
  await form
    .getByTestId('decision-note')
    .fill('أين تُحفَظ النسخ الاحتياطية، ومن يصل إليها؟');
  await form.getByTestId('decision-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/vendors/ven-1/assessments/as-1/decision',
    body: { decision: 'MORE_INFORMATION' },
  });

  await serveRecords(
    page,
    vendorPage({
      relationship: { assessments: [assessment({ writtenByMe: true })] },
    }),
    [...OWNER, 'dpa.approve'],
    UNDER,
  );
  await page.goto('/vendors/ven-1?tab=assessment');
  await expect(page.locator('[data-assessment="as-1"]')).toContainText(
    'يقرّره شخص آخر',
  );
  await expect(page.getByTestId('assessment-decide')).toHaveCount(0);
});

test('a signed agreement: its paper, its days, and a clause that is missing is declared', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    vendorPage({ agreements: [agreement()] }),
    OWNER,
    UNDER,
  );
  await servePapers(page);
  await page.goto('/vendors/ven-1?tab=dpa');
  await page
    .locator('[data-agreement="dpa-1"]')
    .getByRole('button', { name: 'توقيع' })
    .click();
  const form = page.getByTestId('sign-form');
  // Its data stays in Jordan, so the clause about leaving it is not asked.
  await expect(form.getByTestId('clause-CROSS_BORDER_TERMS')).toHaveCount(0);
  await form.getByTestId('agreement-paper').setInputFiles(PDF);
  await form.locator('input[name="signedOn"]').fill('2026-12-01');
  for (const clause of [
    'PURPOSE_AND_SCOPE',
    'SECURITY_MEASURES',
    'BREACH_NOTICE',
    'EVIDENCE_OF_COMPLIANCE',
    'RETURN_OR_DESTROY',
  ])
    await form.getByTestId(`clause-${clause}`).check();
  await expect(form).toContainText('لا معالِج فرعي قبل إفصاح أو موافقة');
  await form.getByTestId('sign-save').click();
  expect(sent).toHaveLength(0);
  await form
    .getByTestId('missing-clauses-reason')
    .fill('يُضاف البند في ملحق يوقَّع الشهر القادم');
  await form.getByTestId('sign-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/data-processing-agreements/dpa-1/sign',
    body: {
      paperId: 'paper-1',
      signedOn: '2026-12-01',
      missingClausesReason: 'يُضاف البند في ملحق يوقَّع الشهر القادم',
    },
  });
});

test('a yearly review says what it found, and a refused agreement is explained', async ({
  page,
}) => {
  const sent = await serveRecords(
    page,
    vendorPage({
      relationship: {
        reviews: [
          {
            id: 'r-1',
            reviewedOn: '2025-12-15',
            result: 'CONTINUE_WITH_CONDITIONS',
            refusedUpdatedAgreement: true,
            note: 'رفض بند الإبلاغ خلال يوم، وطُلب رأي المستشار القانوني.',
            recordedByName: 'رنا الحداد',
          },
        ],
      },
    }),
    OWNER,
    UNDER,
  );
  await page.goto('/vendors/ven-1?tab=reviews');
  await expect(page.locator('[data-review="r-1"]')).toContainText(
    'رفض الاتفاقية المحدّثة',
  );
  await page.getByTestId('review-record').click();
  const form = page.getByTestId('review-form');
  await form.locator('input[name="reviewedOn"]').fill('2026-12-15');
  await form.getByTestId('review-result').selectOption('CONTINUE');
  await form.getByTestId('review-refused').check();
  await form.getByTestId('review-save').click();
  expect(sent).toHaveLength(0);
  await form.getByTestId('review-note').fill('يُعاد التفاوض خلال شهر');
  await form.getByTestId('review-save').click();
  await expect(form).toBeHidden();
  expect(sent[0]).toMatchObject({
    path: '/vendors/ven-1/annual-review',
    body: {
      reviewedOn: '2026-12-15',
      result: 'CONTINUE',
      refusedUpdatedAgreement: true,
      note: 'يُعاد التفاوض خلال شهر',
    },
  });
});

test('a sub-processor is approved or objected to, and a refusal keeps the form', async ({
  page,
}) => {
  const sub = {
    id: 'sub-1',
    name: 'شركة نسخ احتياطي (تجريبي)',
    service: 'حفظ نسخة ثانية من بيانات المكتب',
    outsideJordan: true,
    state: 'WAITING' as const,
    recordedByMe: false,
    approvedOn: null,
    endedOn: null,
    recordedAt: '2026-12-20T09:00:00.000Z',
    recordedByName: 'رنا الحداد',
    approvedByName: null,
  };
  await serveRecords(
    page,
    vendorPage({ relationship: { subProcessors: [sub] } }),
    OFFICER,
    UNDER,
    {
      status: 409,
      json: {
        statusCode: 409,
        code: 'SUB_PROCESSOR_ALREADY_ANSWERED',
        message: 'answered',
      },
    },
  );
  await page.goto('/vendors/ven-1?tab=subs');
  const card = page.locator('[data-sub="sub-1"]');
  await expect(card).toContainText('خارج الأردن');
  await expect(card.getByTestId('sub-approve')).toBeVisible();
  await card.getByTestId('sub-object').click();
  const panel = page.getByTestId('vendor-sub-panel');
  await panel
    .getByTestId('sub-object-reason')
    .fill('لا اتفاقية بينه وبين المورّد');
  await panel.getByTestId('sub-object-save').click();
  await expect(panel).toContainText('تغيّرت حالة هذا المعالِج الفرعي');
  await expect(panel.getByTestId('sub-object-reason')).toHaveValue(
    'لا اتفاقية بينه وبين المورّد',
  );
});

test('the end: the tick, the vendor’s paper beside it, and a paper that came later', async ({
  page,
}) => {
  const sent = await serveRecords(page, vendorPage(), OWNER, UNDER);
  await servePapers(page);
  await page.goto('/vendors/ven-1?tab=termination');
  await page.getByTestId('end-attestation').check();
  await page.getByTestId('end-proof').setInputFiles(PDF);
  await expect(page.locator('[data-paper-unsaved]')).toBeVisible();
  // With a paper in the form, its own button says it is saved with it.
  await page
    .getByTestId('vendor-termination')
    .getByRole('button', { name: 'احفظ مع الورقة' })
    .click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    path: '/vendors/ven-1/terminate',
    body: {
      confirmDataReturnOrDestruction: true,
      returnProofPaperId: 'paper-1',
    },
  });

  await serveRecords(
    page,
    vendorPage({
      vendor: { terminationDataReturnConfirmedAt: '2026-12-20T09:00:00.000Z' },
      reasons: ['VENDOR_TERMINATED'],
    }),
    OWNER,
    UNDER,
  );
  await page.goto('/vendors/ven-1?tab=termination');
  await expect(page.locator('[data-vendor-missing]')).toContainText(
    'فلا تُرسَل إليه بيانات',
  );
  await expect(page.getByTestId('vendor-termination')).toContainText(
    'لم يصل تأكيد المورّد الخطي بعد',
  );
  await expect(page.getByTestId('end-proof-save')).toBeVisible();
});

test('the list says with whom the work has ended, and shows them alone', async ({
  page,
}) => {
  const gone = {
    ...vendorPage()['/vendors/ven-1'],
    id: 'ven-2',
    name: 'مطبعة قديمة (تجريبية)',
    terminationDataReturnConfirmedAt: '2026-12-20T09:00:00.000Z',
  };
  await serveRecords(
    page,
    { ...vendorPage(), '/vendors': [vendorPage()['/vendors/ven-1'], gone] },
    READ,
    UNDER,
  );
  await page.goto('/vendors');
  const rows = page.locator('[data-pipeline-row]');
  await expect(rows).toHaveCount(2);
  await page.getByTestId('vendor-relation').selectOption('ENDED');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('مطبعة قديمة');
  await expect(rows).toContainText('انتهى');
});

test('a file that cannot be read says so and offers another try', async ({
  page,
}) => {
  await serveRecords(
    page,
    { ...vendorPage(), '/vendors/ven-1/relationship': 'fail' },
    READ,
    UNDER,
  );
  await page.goto('/vendors/ven-1?tab=dpa');
  await expect(page.getByTestId('money-load-failed')).toBeVisible();
});

test('on a phone nothing runs past the edge, and the page reads to everybody', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveRecords(
    page,
    vendorPage({
      relationship: {
        assessments: [assessment({ waiting: false, decision: 'APPROVED' })],
      },
      agreements: [
        agreement({
          signedAt: '2026-12-01T00:00:00.000Z',
          missingClauses: ['SUB_PROCESSORS', 'EVIDENCE_OF_COMPLIANCE'],
          missingClausesReason: 'يُضاف البندان في ملحق لاحق',
        }),
      ],
    }),
    [...OWNER, 'dpa.approve'],
    UNDER,
  );
  for (const tab of ['assessment', 'dpa', 'reviews', 'subs', 'termination']) {
    await page.goto(`/vendors/ven-1?tab=${tab}`);
    await expect(page.locator('[data-record-head]')).toBeVisible();
    expect(await noSideways(page), tab).toBe(true);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter((v) =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      ),
      tab,
    ).toEqual([]);
  }
});
