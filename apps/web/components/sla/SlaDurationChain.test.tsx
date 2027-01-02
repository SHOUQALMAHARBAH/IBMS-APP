import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      fullName: 'سارة',
      languagePreference: 'AR',
      roles: [],
      permissions: ['sla.policy.read'],
      organization: { legalName: 'مكتب', type: 'BROKERAGE_OFFICE' },
    },
  }),
}));

import { SlaDurationChain } from './SlaDurationChain';
import { LanguageProvider } from '../../lib/i18n/language-context';
import type { ClosedDuration, SlaPolicy } from '../../lib/sla/sla-policy-api';

const link = (over: Partial<ClosedDuration>): ClosedDuration => ({
  id: 'a',
  durationValue: 9,
  durationUnit: 'BUSINESS_DAYS',
  effectiveFrom: '2026-01-01T09:00:00.000Z',
  effectiveTo: '2026-09-01T09:00:00.000Z',
  fromTheBeginning: true,
  stopped: false,
  endedByName: 'خالد العمري',
  ...over,
});

let root: Root;
let page: HTMLElement;
const draw = (over: Partial<SlaPolicy>) => {
  act(() =>
    root.render(
      <LanguageProvider>
        <SlaDurationChain
          policy={
            {
              id: 'p',
              processType: 'complaint_resolution',
              status: 'ACTIVE',
              effectiveFrom: '2026-09-01T09:00:00.000Z',
              ...over,
            } as SlaPolicy
          }
        />
      </LanguageProvider>,
    ),
  );
  // Invisible marks that keep a date in its order are no part of what is read.
  return (page.textContent ?? '').replace(/[\u2066-\u2069\u200e\u200f]/g, '');
};

beforeEach(() => {
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
});

describe('owner decision 137 — what a duration was, under it', () => {
  it('says what it was, until which day and who changed it', () => {
    const text = draw({ chain: [link({})] });
    expect(text).toMatch(/كانت 9 أيام عمل حتى .*2026.*، غيّرها خالد العمري\./);
    expect(text).toContain('ما بدأ قبله يبقى على مدته');
  });

  it('one nobody changed stands from the beginning, and a stopped one says who stopped it', () => {
    expect(draw({ chain: [], fromTheBeginning: true })).toBe('منذ البداية');
    const text = draw({
      chain: [
        link({ durationValue: 2, durationUnit: 'MONTHS', stopped: true }),
      ],
    });
    expect(text).toMatch(/كانت شهرين حتى .*، أوقفها خالد العمري\./);
  });

  it('shows two and opens the rest', () => {
    draw({
      chain: ['a', 'b', 'c', 'd'].map((id, i) =>
        link({ id, durationValue: 3 + i }),
      ),
    });
    expect(page.querySelectorAll('li')).toHaveLength(2);
    act(() => page.querySelector('button')!.click());
    expect(page.querySelectorAll('li')).toHaveLength(4);
    expect(page.querySelector('button')).toBeNull();
  });
});
