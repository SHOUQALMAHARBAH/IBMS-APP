import { expect, test } from '@playwright/test';

import { anchoredEvaluateAll } from './support/anchored';
import { shot, shotAuth, SHOTS_DIR_74 } from './support/shot';

/*
 * MESSAGE 74's PER-ROW PICTURES, AND THE CLAIMS THAT GO WITH THEM.
 *
 * ## 🔴 WHY THIS FILE IS SEPARATE FROM `customers.spec.ts`
 *
 * That file proves the BEHAVIOUR — thirty-five tests, including row 1's own acceptance criterion
 * walked end to end. This file takes the PICTURE, which is a different artefact for a different
 * reader: decision 199 says a row is done when the screen was opened and looked at, and the
 * coordinator reads the pictures.
 *
 * ⚠️ AND THE CAPTURE REFUSES A LOAD ERROR. `shot()` asserts the shell is there and that no
 * load-failure sentence is on the page before it writes a file — two of message 72's nineteen proof
 * shots had «تعذّر الاتصال بالنظام» behind the thing they proved, and a PNG's header says nothing
 * about what is in the picture.
 */

/** The reader who onboards a customer. */
const SALES = ['SALES_RELATIONSHIP_OFFICER'];

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════
 * ROW 1 — THE ONBOARDING WIZARD WITH FREE NAVIGATION.
 *
 * Message 70, verbatim: «Customer onboarding (individual or company): a wizard with free navigation
 * — «السابق» / «التالي» and a step list she can click in any order, each step saved as she goes;
 * the last button is the only one that creates the customer and starts KYC.»
 *
 * ⚠️ THE PICTURE IS TAKEN ON A RESUMED DRAFT, NOT AN EMPTY FORM. An empty wizard would show the
 * strip and the two buttons and prove nothing about the sentence that matters — «each step saved as
 * she goes» is only visible when there is something saved. So the capture opens a draft that is
 * half-filled, mid-walk, with its «آخر تحديث» line on screen: which is the state a reader who
 * closed her laptop yesterday actually meets.
 */
test('row 1 — the onboarding wizard resumes a saved draft, with a clickable step list and السابق/التالي', async ({
  page,
}) => {
  await shotAuth(page, SALES);

  await page.route('http://localhost:4000/customers/onboarding-draft', (route) =>
    route.fulfill({
      status: 200,
      json: {
        customerType: 'CORPORATE',
        step: 'documents',
        profile: {
          legalName: 'شركة النور للتجارة ذ.م.م',
          registrationNumber: 'CR-99001',
          taxRegistrationNumber: '5512340',
          registeredAddress: 'عمّان — العبدلي، شارع الملكة رانيا، مبنى ١٤',
          natureOfBusiness: 'تجارة مواد البناء والتوريدات',
          contactPhone: '+962-7-9000-0000',
          contactEmail: 'ops@alnoor.test',
          languagePreference: 'AR',
        },
        ubos: [
          {
            givenName: 'سامي',
            fatherName: 'خالد',
            familyName: 'النور',
            nationalId: '9881012345',
            ownershipPercent: '60',
            isPep: false,
          },
          {
            givenName: 'ريم',
            fatherName: 'خالد',
            familyName: 'النور',
            nationalId: '9921054321',
            ownershipPercent: '40',
            isPep: false,
          },
        ],
        documents: [
          {
            fileName: 'السجل التجاري.pdf',
            storageRef: 'ref-cr-99001',
            classification: 'CONFIDENTIAL',
          },
        ],
        updatedAt: '2026-12-15T09:12:00.000Z',
      },
    }),
  );

  await page.goto('/customers/new');

  /*
   * THE THREE THINGS THE PICTURE HAS TO SHOW, ASSERTED BEFORE IT IS TAKEN.
   *
   * ⛔ Not because the gate can read the picture — it cannot, and says so — but because a capture of
   * a screen that failed to resume would be a photograph of an empty form filed as evidence that a
   * draft resumes. That is message 72's own defect, and the harness only refuses a LOAD error.
   */
  // 1. The draft resumed, on the step she left.
  await expect(page.locator('nav [data-step="documents"]')).toHaveAttribute(
    'aria-current',
    'step',
  );
  // 2. Every step is a real control — none disabled, which is «she can click in any order».
  const steps = page.locator('nav [data-step]');
  await expect(steps).toHaveCount(5);
  /*
   * ⚠️ `anchoredEvaluateAll`, NOT `.evaluateAll` — and `e2e-anchored-reads` is what said so.
   * A bare `evaluateAll` does not auto-wait: before the strip has rendered it answers `[]`, so
   * «none of them is disabled» would be TRUE of a page with no steps on it at all. The assertion
   * this row most needs is the one most easily made vacuous.
   */
  expect(
    await anchoredEvaluateAll(steps, (els) =>
      els.filter((e) => (e as HTMLButtonElement).disabled).length,
    ),
  ).toBe(0);
  // 3. Both of her words are on screen, and the row she typed survived.
  await expect(page.getByTestId('wizard-previous')).toBeVisible();
  await expect(page.getByTestId('wizard-next')).toBeVisible();
  await expect(page.getByTestId('draft-saved-at')).toBeVisible();
  await expect(page.getByText('السجل التجاري.pdf')).toBeVisible();

  await shot(page, 'row-01-onboarding-wizard-free-navigation', SHOTS_DIR_74);
});
