import { expect, type Page } from '@playwright/test';

import type {
  IssuanceCheck,
  IssuanceLists,
  PolicyContract,
} from '../../lib/policy/policy-api';
import { openDropdown } from './pick';

/** What the api offers for a property policy: `GET /policies/:id/issuance-lists`. */
export const PROPERTY_LISTS: IssuanceLists = {
  coverageTerms: {
    family: 'PROPERTY',
    sumInsuredKinds: [
      { code: 'BUILDINGS', nameAr: 'المباني', nameEn: 'Buildings' },
      { code: 'CONTENTS', nameAr: 'المحتويات', nameEn: 'Contents' },
    ],
    namedPerils: [{ code: 'FIRE', nameAr: 'الحريق', nameEn: 'Fire' }],
    extensions: [
      { code: 'DEBRIS', nameAr: 'إزالة الأنقاض', nameEn: 'Debris removal' },
    ],
  },
  mayHaveAnInsuredLife: false,
  beneficiaryNeedsNotice: false,
};

export const NOTHING_TO_ANSWER: IssuanceCheck = {
  missing: [],
  similar: [],
  exactDuplicate: null,
};

export const NO_CONTRACT: PolicyContract = {
  content: null,
  parties: [],
  declarations: [],
  coverNote: null,
};

/** Fill what the issuance panel requires, as a person does, and leave it on its submit button. */
export async function fillIssuancePanel(page: Page): Promise<void> {
  await page.getByTestId('policy-issue-open').click();
  const panel = page.getByTestId('policy-issuance-panel');
  await panel.locator('[name="policyNumber"]').fill('POL-WEB-1');
  await panel.locator('[name="issuedPremium"]').fill('118500.000');
  await panel.getByTestId('issue-expiry').fill('2027-10-01');
  await panel.locator('#iss-limits-name-0').fill('Any one loss');
  await panel.locator('#iss-limits-value-0').fill('5000000.000');
  const kind = panel.getByTestId('iss-sum-kind-0');
  const list = await openDropdown(kind);
  await list.locator('[data-pick-option]').first().click();
  await panel.locator('#iss-sumsInsured-value-0').fill('5000000.000');
  await expect(panel.locator('[data-policy-issue-submit]')).toBeEnabled();
}
