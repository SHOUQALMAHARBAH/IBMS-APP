import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  listGeneralForms: vi.fn(),
  currentGeneralForm: vi.fn(),
  saveGeneralForm: vi.fn(),
  retireGeneralForm: vi.fn(),
}));
const companies = vi.hoisted(() => vi.fn());
const user = vi.hoisted(() => ({
  id: 'u1',
  languagePreference: 'AR',
  roles: [],
  permissions: ['provider.legal-value.declare'],
  organization: { legalName: 'المزوّد', type: 'PROVIDER' },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/provider-insurer-forms',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('../lib/auth/auth-context', () => ({
  useAuth: () => ({ user, isLoading: false }),
}));
vi.mock('../lib/insurer/general-form-api', async (original) => ({
  ...(await original<object>()),
  ...api,
}));
vi.mock('../lib/insurer/insurer-master-api', () => ({
  listInsurerMasters: companies,
}));
vi.mock('../lib/provider/office-registration-api', () => ({
  listStandardInsuranceLines: () =>
    Promise.resolve([
      { id: 'motor', code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' },
      { id: 'fire', code: 'FIRE', nameEn: 'Fire', nameAr: 'الحريق' },
    ]),
}));

import ProviderInsurerFormsPage from '../app/(app)/provider-insurer-forms/page';
import { LanguageProvider } from '../lib/i18n/language-context';
import { draftOfFields, fieldsOfDraft } from '../lib/insurer/form-draft';
import {
  formsByLine,
  type GeneralInsurerForm,
} from '../lib/insurer/general-form-api';

const field = {
  fieldKey: 'field_1',
  labelAr: 'اسم المؤمن له',
  labelEn: null,
  dataType: 'TEXT' as const,
  isRequired: true,
  options: [],
  displayOrder: 0,
};
const form = (over: Partial<GeneralInsurerForm>): GeneralInsurerForm => ({
  id: 'f1',
  insurerMasterId: 'c1',
  insuranceLine: { id: 'motor', code: 'MOTOR', nameEn: 'Motor', nameAr: 'المركبات' },
  version: 1,
  sourceDocumentRef: null,
  createdAt: '2027-01-02T09:00:00.000Z',
  retiredAt: null,
  fields: [field],
  ...over,
});

describe('the forms of one company, gathered by line', () => {
  it('the newest version not stopped is the one in use, and a line whose versions are all stopped has none', () => {
    const stopped = '2027-01-02T10:00:00.000Z';
    const [motor] = formsByLine([
      form({ id: 'f1', version: 1, retiredAt: stopped }),
      form({ id: 'f3', version: 3 }),
      form({ id: 'f2', version: 2, retiredAt: stopped }),
    ]);
    expect(motor.current?.version).toBe(3);
    expect(motor.versions.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(formsByLine([form({ retiredAt: stopped })])[0].current).toBeNull();
  });

  it('a version’s boxes begin the next one, and a row with no name is not sent', () => {
    const draft = draftOfFields([
      field,
      { ...field, fieldKey: 'k', labelAr: 'نوع التغطية', dataType: 'ENUM', options: ['شامل', 'ضد الغير'], isRequired: false },
    ]);
    expect(
      fieldsOfDraft([draft[0], { labelAr: ' ', dataType: 'TEXT' }, draft[1]]),
    ).toEqual([
      { fieldKey: 'field_1', labelAr: 'اسم المؤمن له', labelEn: undefined, dataType: 'TEXT', isRequired: true, options: undefined, displayOrder: 0 },
      { fieldKey: 'field_2', labelAr: 'نوع التغطية', labelEn: undefined, dataType: 'ENUM', isRequired: false, options: ['شامل', 'ضد الغير'], displayOrder: 1 },
    ]);
  });
});

describe('the provider’s screen', () => {
  let root: Root;
  let page: HTMLElement;
  const settle = () =>
    act(async () => {
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });
  const button = (name: string) =>
    [...document.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
    );
  const press = async (name: string) => {
    await act(async () => button(name)!.click());
    await settle();
  };
  const open = async () => {
    act(() =>
      root.render(
        <LanguageProvider>
          <ProviderInsurerFormsPage />
        </LanguageProvider>,
      ),
    );
    await settle();
  };

  beforeEach(() => {
    Element.prototype.scrollIntoView = () => undefined;
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    page = document.body.appendChild(document.createElement('div'));
    root = createRoot(page);
    companies.mockResolvedValue([
      { id: 'c1', legalName: 'Company', legalNameAr: 'شركة التأمين الأولى', linesOffered: [] },
    ]);
  });
  afterEach(() => {
    act(() => root.unmount());
    page.remove();
    vi.clearAllMocks();
  });

  it('a new version begins from the last one and is saved for the same line', async () => {
    api.listGeneralForms.mockResolvedValue([form({})]);
    api.saveGeneralForm.mockResolvedValue(form({ id: 'f2', version: 2 }));
    await open();
    await press('نسخة جديدة من نموذج «المركبات»');
    const save = async () => {
      await act(async () =>
        document
          .querySelector<HTMLButtonElement>('[data-testid="general-form-save"]')!
          .click(),
      );
      await settle();
    };
    // Somebody saved a version in the meantime: nothing is written over it unseen.
    api.currentGeneralForm.mockResolvedValueOnce(form({ version: 2 }));
    await save();
    expect(document.body.textContent).toContain('غُيّر هذا النموذج وأنت تكتب.');
    expect(api.saveGeneralForm).not.toHaveBeenCalled();
    api.currentGeneralForm.mockResolvedValue(form({}));
    expect(
      document.querySelector<HTMLInputElement>('[name="labelAr-0"]')!.value,
    ).toBe('اسم المؤمن له');
    await save();
    expect(api.saveGeneralForm).toHaveBeenCalledWith('c1', {
      insuranceLineId: 'motor',
      sourceDocumentRef: undefined,
      fields: [expect.objectContaining({ labelAr: 'اسم المؤمن له', isRequired: true })],
    });
    expect(page.textContent).toMatch(/حُفظت النسخة (2|٢) من نموذج «المركبات»\./);
  });

  it('a new form is offered only for a line that has none, and an empty one is not sent', async () => {
    api.listGeneralForms.mockResolvedValue([form({})]);
    await open();
    await press('+ نموذج جديد');
    const lines = document.querySelector<HTMLSelectElement>('[name="lineId"]')!;
    expect([...lines.options].map((o) => o.textContent)).toEqual([
      'اختر فرع تأمين',
      'الحريق',
    ]);
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[data-testid="general-form-save"]')!
        .click(),
    );
    await settle();
    expect(api.saveGeneralForm).not.toHaveBeenCalled();
    expect(lines.getAttribute('aria-invalid')).toBe('true');
  });

  it('a stopped form stands apart with its day, and comes back by a new version', async () => {
    api.listGeneralForms.mockResolvedValue([
      form({ retiredAt: '2027-01-02T10:00:00.000Z' }),
    ]);
    await open();
    expect(page.textContent).toContain('الموقوفة');
    expect(page.textContent).toContain('أُوقف في');
    expect(button('أوقف النموذج')).toBeUndefined();
    expect(button('نسخة جديدة من نموذج «المركبات»')).toBeDefined();
  });

  it('a company with no form, and a register with no company, each say so and what comes next', async () => {
    api.listGeneralForms.mockResolvedValue([]);
    await open();
    expect(page.textContent).toContain('لا نموذج عاماً لهذه الشركة بعد.');
    act(() => root.unmount());
    root = createRoot(page);
    companies.mockResolvedValue([]);
    await open();
    expect(page.textContent).toContain('لا شركة في السجلّ العام بعد.');
    expect(button('+ نموذج جديد')).toBeUndefined();
  });
});
