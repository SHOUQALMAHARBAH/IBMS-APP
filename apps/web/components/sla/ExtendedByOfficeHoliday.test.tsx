import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'u1', languagePreference: 'AR', permissions: [], roles: [] },
  }),
}));

import { ExtendedByOfficeHoliday } from './ExtendedByOfficeHoliday';
import { LanguageProvider } from '../../lib/i18n/language-context';
import { translate } from '../../lib/i18n/translations';

const HER_SENTENCE = 'المهلة امتدّت بعطلة أعلنها المكتب';

const drawn = (extended: boolean | undefined) => {
  const page = document.createElement('div');
  const root = createRoot(page);
  act(() =>
    root.render(
      <LanguageProvider>
        <ExtendedByOfficeHoliday extended={extended} />
      </LanguageProvider>,
    ),
  );
  const text = page.textContent;
  act(() => root.unmount());
  return text;
};

/** Every screen that draws a deadline the api marks. One that loses the sentence fails here by name. */
const SCREENS = [
  'app/(app)/complaints/page.tsx',
  'app/(app)/service-requests/page.tsx',
  'app/(app)/consent/page.tsx',
  'app/(app)/data-sharing-approvals/page.tsx',
  'app/(app)/dpia-screenings/page.tsx',
  'app/(app)/dpo-workspace/page.tsx',
  'app/(app)/dsr/page.tsx',
  'app/(app)/dsr/[id]/page.tsx',
  'app/(app)/sla-dashboard/page.tsx',
  'components/customer/CustomerDsrPane.tsx',
  'components/finance/InsurerTransferBoard.tsx',
  'components/refund/ClaimMoneyBoard.tsx',
];

describe('owner decision 200 ruling 5 — beside every deadline a holiday of the office moved', () => {
  it('is her sentence byte for byte, and the same one the inspection book opens with', () => {
    expect(translate('AR', 'c2ExtSentence')).toBe(HER_SENTENCE);
    expect(translate('AR', 'calBookExtendedNote')).toBe(`${HER_SENTENCE} —`);
  });

  it('stands only where the api says a holiday moved it', () => {
    expect(drawn(true)).toBe(HER_SENTENCE);
    expect(drawn(false)).toBe('');
    expect(drawn(undefined)).toBe('');
  });

  it.each(SCREENS)('%s', (file) => {
    const source = readFileSync(join(__dirname, '../..', file), 'utf8');
    expect(source).toMatch(
      /<ExtendedByOfficeHoliday[\s\S]{0,80}extended=\{[\s\S]{0,160}(extendedByOfficeHoliday|noticeExtended)/,
    );
  });
});
