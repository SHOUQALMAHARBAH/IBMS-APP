import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  listReferenceRows: vi.fn(),
  referenceRowUse: vi.fn(),
  stopReferenceRow: vi.fn(),
  restartReferenceRow: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/provider-reference-lists',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
// One object for every read: the real context hands the same user back too.
const user = vi.hoisted(() => ({
  id: 'u1',
  languagePreference: 'AR',
  roles: [],
  permissions: ['provider.legal-value.declare'],
  organization: { legalName: 'المزوّد', type: 'PROVIDER' },
}));
vi.mock('../lib/auth/auth-context', () => ({
  useAuth: () => ({ user, isLoading: false }),
}));
vi.mock('../lib/provider/reference-row-api', async (original) => ({
  ...(await original<object>()),
  ...api,
}));

import ProviderReferenceListsPage from '../app/(app)/provider-reference-lists/page';
import { LanguageProvider } from '../lib/i18n/language-context';
import {
  narrowedRows,
  type ReferenceListRow,
} from '../lib/provider/reference-row-api';
import { offeredRows, withHeld } from '../lib/reference/stopped';

const row = (over: Partial<ReferenceListRow>): ReferenceListRow => ({
  id: 'r1',
  nameAr: 'تأمين المركبات',
  nameEn: 'Motor',
  under: 'GENERAL',
  stopped: false,
  stoppedAt: null,
  stoppedByName: null,
  neverStopped: false,
  ...over,
});

describe('a stopped row is offered to nobody and kept by what holds it', () => {
  const rows = [{ id: 'a' }, { id: 'b', stopped: true as const }];

  it('a new record is not offered it, and the one that holds it still sees it', () => {
    expect(offeredRows(rows).map((r) => r.id)).toEqual(['a']);
    expect(offeredRows(rows, (r) => r.id === 'b')).toHaveLength(2);
  });

  it('what the record holds stands beside the list, once', () => {
    expect(
      withHeld([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }]).map((r) => r.id),
    ).toEqual(['a', 'b']);
  });

  it('a name in either language and a state narrow the list', () => {
    const two = [row({}), row({ id: 'r2', nameAr: 'تأمين الحريق', nameEn: 'Fire', stopped: true })];
    const left = (...by: [string, '' | 'USED' | 'STOPPED']) =>
      narrowedRows(two, ...by).map((r) => r.id);
    expect(left('', '')).toEqual(['r1', 'r2']);
    expect(left(' fire ', '')).toEqual(['r2']);
    expect(left('المركبات', '')).toEqual(['r1']);
    expect(left('', 'STOPPED')).toEqual(['r2']);
    expect(left('fire', 'USED')).toEqual([]);
  });
});

describe('the provider’s screen', () => {
  let root: Root;
  let page: HTMLElement;
  const settle = () => act(async () => void (await Promise.resolve()));
  const button = (name: string) =>
    [...document.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
    );
  const open = async () => {
    act(() =>
      root.render(
        <LanguageProvider>
          <ProviderReferenceListsPage />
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
  });
  afterEach(() => {
    act(() => root.unmount());
    page.remove();
    vi.clearAllMocks();
  });

  it('says how many records carry the row before it is stopped, then who stopped it and when', async () => {
    api.listReferenceRows.mockResolvedValue([row({})]);
    api.referenceRowUse.mockResolvedValue({ records: 12 });
    api.stopReferenceRow.mockResolvedValue(
      row({ stopped: true, stoppedAt: '2027-01-02T09:00:00.000Z', stoppedByName: 'مشغّل المنصّة' }),
    );
    await open();
    expect(page.textContent).toContain('تأمين المركباتعام');
    await act(async () => button('أوقف «تأمين المركبات»')!.click());
    await settle();
    expect(document.body.textContent).toMatch(/السجلات التي تحمله الآن: (12|١٢)، وتبقى كما هي\./);
    expect(api.stopReferenceRow).not.toHaveBeenCalled();
    await act(async () => button('أوقف')!.click());
    await settle();
    expect(api.stopReferenceRow).toHaveBeenCalledWith('insurance-lines', 'r1');
    expect(page.textContent).toContain('أوقفه مشغّل المنصّة في');
    expect(button('أعد تشغيل «تأمين المركبات»')).toBeDefined();
  });

  it('a row the system rests on has no button, and an empty list says so', async () => {
    api.listReferenceRows.mockResolvedValue([row({ neverStopped: true })]);
    await open();
    expect(page.textContent).toContain('يعتمد عليه النظام، فلا يُوقف.');
    expect(button('أوقف «تأمين المركبات»')).toBeUndefined();
  });

  it('an empty list says so', async () => {
    api.listReferenceRows.mockResolvedValue([]);
    await open();
    expect(page.textContent).toContain('لا صفوف في هذه القائمة.');
  });
});
