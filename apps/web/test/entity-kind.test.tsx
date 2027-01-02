import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CUSTOMER_FILE_KINDS,
  ENTITY_KIND_RULES,
} from '@ibms/db/customer-entity-kind';

const user = {
  id: 'u1',
  languagePreference: 'AR',
  permissions: ['customer.create', 'customer.read', 'customer.update'],
};
vi.mock('../lib/auth/auth-context', () => ({ useAuth: () => ({ user }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  usePathname: () => '/customers/new',
  useSearchParams: () => new URLSearchParams(),
}));
const saved = vi.hoisted(() => ({ changes: [] as unknown[] }));
vi.mock('../lib/customer/customer-api', async (original) => ({
  ...(await original<object>()),
  readOnboardingDraft: () => Promise.resolve(null),
  saveOnboardingDraft: () =>
    Promise.resolve({ updatedAt: '2027-01-02T09:00:00.000Z' }),
  getCustomerFormLists: () =>
    Promise.resolve({
      countries: [{ code: 'JO', nameAr: 'الأردن', nameEn: 'Jordan' }],
      legalForms: [],
    }),
  updateCustomerFileDetails: (_: string, changes: unknown) => {
    saved.changes.push(changes);
    return Promise.resolve({});
  },
}));
vi.mock('../lib/paper/paper-api', async (original) => ({
  ...(await original<object>()),
  listUnsavedPapers: () => Promise.resolve([]),
}));

import { CustomerFileCompleteness } from '../components/customer/CustomerFilePanels';
import { CustomerOnboardingWizard } from '../components/customer/CustomerOnboardingWizard';
import type { Customer } from '../lib/customer/customer-api';
import {
  customerKindLabel,
  fieldLabelOfKind,
  fileKindLabel,
  paperKindsOf,
} from '../lib/customer/customer-kind';
import { LanguageProvider } from '../lib/i18n/language-context';
import { translate } from '../lib/i18n/translations';

/** ط١٨٥ — a government body, a non-profit and any other entity, beside the company. */
let root: Root;
const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 20)));
const draw = async (what: React.ReactNode) => {
  await act(async () => {
    root.render(<LanguageProvider>{what}</LanguageProvider>);
  });
  await settle();
};
const press = async (selector: string) => {
  await act(async () => document.querySelector<HTMLElement>(selector)!.click());
  await settle();
};
const text = () => document.body.textContent ?? '';
const said = (key: Parameters<typeof translate>[1]) => translate('AR', key);

beforeEach(() => {
  saved.changes.length = 0;
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});

describe('the words of a kind', () => {
  it('an entity is called what it is, and one saved before the question is a company', () => {
    const label = (entityKind: string | null) =>
      said(customerKindLabel({ customerType: 'CORPORATE', entityKind }));
    expect(label('GOVERNMENT')).toBe('جهة حكومية');
    expect(label('NON_PROFIT')).toBe('جهة غير ربحية');
    expect(label('OTHER')).toBe('جهة أخرى');
    expect(label('COMPANY')).toBe('شركة');
    expect(label(null)).toBe('شركة');
    expect(said(customerKindLabel({ customerType: 'INDIVIDUAL' }))).toBe('فرد');
    expect(new Set(CUSTOMER_FILE_KINDS.map(fileKindLabel)).size).toBe(5);
  });

  it('offers each kind its own papers, and a company the ones it always had', () => {
    for (const kind of ['GOVERNMENT', 'NON_PROFIT', 'OTHER'] as const) {
      const offered = paperKindsOf({
        customerType: 'CORPORATE',
        entityKind: kind,
      });
      expect(offered).toEqual(
        expect.arrayContaining([...ENTITY_KIND_RULES[kind].papers]),
      );
      expect(offered).not.toContain('COMMERCIAL_REGISTER');
    }
    expect(paperKindsOf({ customerType: 'CORPORATE' })).toEqual([
      'IDENTITY_CARD',
      'PASSPORT',
      'COMMERCIAL_REGISTER',
      'OTHER',
    ]);
  });

  it('keeps a company’s own names for its boxes', () => {
    expect(
      fieldLabelOfKind(
        'COMPANY',
        'registrationNumber',
        'customerWizardRegistrationNumberLabel',
      ),
    ).toBe('customerWizardRegistrationNumberLabel');
  });
});

describe('a new customer', () => {
  const steps = () =>
    [...document.querySelectorAll('nav [data-step]')].map((s) =>
      s.getAttribute('data-step'),
    );

  it('is asked which of five it is', async () => {
    await draw(<CustomerOnboardingWizard />);
    expect(
      [...document.querySelectorAll('[data-kind-card]')].map((c) =>
        c.getAttribute('data-kind-card'),
      ),
    ).toEqual([...CUSTOMER_FILE_KINDS]);
  });

  it('a government body has no owners’ step, no registration number, and its own boxes', async () => {
    await draw(<CustomerOnboardingWizard />);
    await press('[data-kind-card="GOVERNMENT"]');
    expect(steps()).not.toContain('ubos');
    expect(document.querySelector('#cust-legal-name')).not.toBeNull();
    expect(document.querySelector('#cust-registration-number')).toBeNull();
    expect(text()).toContain(said('c2KindFoundingLaw'));
    expect(text()).toContain(said('c2KindSignatory'));
  });

  it('a non-profit may record an owner, and an entity of no named kind says what it is', async () => {
    await draw(<CustomerOnboardingWizard />);
    await press('[data-kind-card="NON_PROFIT"]');
    expect(steps()).toContain('ubos');
    expect(text()).toContain(said('c2KindRegisteredBy'));
    expect(text()).toContain(said('c2KindFunding'));
    expect(document.querySelector('#cust-what-is-it')).toBeNull();
    await press('nav [data-step="type"]');
    await press('[data-kind-card="OTHER"]');
    expect(
      document.querySelector<HTMLTextAreaElement>('#cust-what-is-it')!.required,
    ).toBe(true);
  });

  it('a company is asked what it always was', async () => {
    await draw(<CustomerOnboardingWizard />);
    await press('[data-kind-card="COMPANY"]');
    expect(steps()).toContain('ubos');
    expect(
      document.querySelector<HTMLInputElement>('#cust-registration-number')!
        .required,
    ).toBe(true);
    for (const key of [
      'c2KindFoundingLaw',
      'c2KindSignatory',
      'c2KindFunding',
      'c2KindWhatIsIt',
    ] as const) {
      expect(text()).not.toContain(said(key));
    }
  });
});

describe('the file of a government body', () => {
  const customer = {
    id: 'c1',
    customerType: 'CORPORATE',
    entityKind: 'GOVERNMENT',
    legalName: 'بلدية المثال',
    updatedAt: '2027-01-02T09:00:00.000Z',
    ubos: [],
    missingFields: [
      { field: 'foundingInstrument', owner: null },
      { field: 'FOUNDING_INSTRUMENT', owner: null },
    ],
  } as unknown as Customer;

  it('names what it lacks in words, the papers included', async () => {
    await draw(
      <CustomerFileCompleteness
        customer={customer}
        onSaved={() => undefined}
      />,
    );
    expect(text()).toContain('القانون أو القرار الذي أنشأ الجهة');
    expect(text()).toContain('صورة القانون أو القرار الذي أنشأ الجهة');
    expect(text()).not.toMatch(/[A-Z]{4,}/);
  });

  it('a kind chosen by mistake is put right, and only the new kind’s boxes are sent', async () => {
    await draw(
      <CustomerFileCompleteness
        customer={{ ...customer, entityKind: 'COMPANY', capitalAmount: '5000' }}
        onSaved={() => undefined}
      />,
    );
    await press('[data-testid="customer-file-edit"]');
    expect(
      document.querySelector('[data-testid="file-capitalAmount"]'),
    ).not.toBeNull();
    const kind = document.querySelector<HTMLSelectElement>(
      'select[name="entityKind"]',
    )!;
    await act(async () => {
      kind.value = 'GOVERNMENT';
      kind.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle();
    expect(
      document.querySelector('[data-testid="file-capitalAmount"]'),
    ).toBeNull();
    expect(text()).toContain(said('c2KindChangeHint'));
    await press('[data-testid="customer-file-panel"] button[type="submit"]');
    expect(saved.changes).toHaveLength(1);
    expect(saved.changes[0]).toMatchObject({ entityKind: 'GOVERNMENT' });
    expect(saved.changes[0]).toHaveProperty('foundingInstrument');
    expect(saved.changes[0]).not.toHaveProperty('capitalAmount');
  });
});
