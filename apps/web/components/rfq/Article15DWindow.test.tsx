import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The reader's language comes from who is signed in: an Arabic reader of one brokerage office.
vi.mock('../../lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      fullName: 'سارة',
      languagePreference: 'AR',
      roles: ['OFFICE_ADMINISTRATOR'],
      permissions: ['rfq.create'],
      organization: { legalName: 'مكتب', type: 'BROKERAGE_OFFICE' },
    },
  }),
}));

import { Article15DWindow } from './Article15DWindow';
import { LanguageProvider } from '../../lib/i18n/language-context';
import { translate } from '../../lib/i18n/translations';
import type { Article15DOptions } from '../../lib/rfq/rfq-api';

/**
 * MODULE 18 ITEM 7 — art. 15/د's group medical exemption, once its consecutive years are used up:
 * the window says so beside the exemptions, with the article, and does NOT offer the exemption.
 */
const GROUP = 'GROUP_MEDICAL_RENEWAL_UP_TO_THREE_YEARS';

function options(part: Partial<Article15DOptions>): Article15DOptions {
  return {
    required: true,
    minInsurers: 3,
    premiumCeilingJod: '2000.000',
    exemptions: [
      { exemption: 'AT_CUSTOMER_REQUEST', because: 'the customer asked' },
    ],
    mayDeclare: true,
    evidence: [],
    window: {
      title: 'المادة ١٥/د',
      text: 'نص المستشار',
      reasonHint: 'السبب',
      acknowledgement: 'إقرار',
      reasonMinLength: 20,
    },
    ...part,
  };
}

let root: Root;
let page: HTMLElement;
const render = (node: ReactNode) => act(() => root.render(node));
const draw = (given: Article15DOptions) =>
  render(
    <LanguageProvider>
      <Article15DWindow
        options={given}
        choice={{}}
        onChange={() => undefined}
      />
    </LanguageProvider>,
  );
const offered = () =>
  [...page.querySelectorAll<HTMLInputElement>('[data-exemption]')].map(
    (input) => input.value,
  );
const usedUp = () => page.querySelector('[data-article-15-d="years-used-up"]');

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  page = document.body.appendChild(document.createElement('div'));
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
});

describe('art. 15/د — the group medical exemption whose years are used up', () => {
  it('says so beside the exemptions, naming the article, and offers the other exemptions only', () => {
    draw(options({ groupMedicalYearsUsedUp: true }));
    expect(usedUp()?.textContent).toBe(translate('AR', 'm18wA15dYearsUsedUp'));
    expect(usedUp()?.textContent).toContain('المادة ١٥/د');
    expect(offered()).toEqual(['AT_CUSTOMER_REQUEST']);
  });

  it('does not offer the exemption even to an answer that carries both the flag and the exemption', () => {
    draw(
      options({
        groupMedicalYearsUsedUp: true,
        exemptions: [
          { exemption: GROUP, because: 'a renewal of a group medical policy' },
          { exemption: 'AT_CUSTOMER_REQUEST', because: 'the customer asked' },
        ],
      }),
    );
    expect(offered()).toEqual(['AT_CUSTOMER_REQUEST']);
    expect(usedUp()).not.toBeNull();
  });

  it('with years still left the exemption is offered and the sentence is absent', () => {
    // The anchor: the question itself is drawn, so the absence below is not a blank page's.
    draw(
      options({
        groupMedicalYearsUsedUp: false,
        exemptions: [
          { exemption: GROUP, because: 'a renewal of a group medical policy' },
        ],
      }),
    );
    expect(page.querySelector('[data-article-15-d="question"]')).not.toBeNull();
    expect(offered()).toEqual([GROUP]);
    expect(usedUp()).toBeNull();
  });

  it('an answer from before module 18 carries no flag and reads as years left', () => {
    draw(options({}));
    expect(page.querySelector('[data-article-15-d="question"]')).not.toBeNull();
    expect(usedUp()).toBeNull();
  });
});
