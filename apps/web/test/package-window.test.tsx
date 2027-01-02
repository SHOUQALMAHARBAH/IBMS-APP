import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u1', languagePreference: 'AR' } }),
}));
const saved = vi.hoisted(() => ({
  files: [] as { name: string; size: number }[],
}));
vi.mock('../lib/download-blob', () => ({
  saveBlob: (blob: Blob, name: string) =>
    saved.files.push({ name, size: blob.size }),
}));
/** What the api would have made up: a word of this test and of nothing else. */
const api = vi.hoisted(() => ({
  word: 'made-up-for-this-test',
  paperIds: [] as string[][],
}));
vi.mock('../lib/claim/claim-api', () => ({
  downloadClaimCompanyPackage: (_: string, ids: string[]) => {
    api.paperIds.push(ids);
    return Promise.resolve({
      fileName: 'أوراق مطالبة - 7.zip',
      contentBase64: btoa('PK-bytes'),
      password: api.word,
    });
  },
}));

import { ClaimCompanyPackage } from '../components/claim/ClaimCompanyPackage';
import { PackagePasswordWindow } from '../components/paper/PackagePasswordWindow';
import { LanguageProvider } from '../lib/i18n/language-context';
import { translate } from '../lib/i18n/translations';

/** ط٢٠٢ — what opens a package is in one window, and nowhere in the address or the browser's store. */
let root: Root;
let page: HTMLElement;
const draw = (node: ReactNode) =>
  act(async () => {
    root.render(<LanguageProvider>{node}</LanguageProvider>);
    await Promise.resolve();
  });
const press = (testId: string) =>
  act(async () => {
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click();
    await new Promise((done) => setTimeout(done, 0));
  });
const paper = (id: string, isMedical = false) => ({
  id,
  title: `ورقة ${id}`,
  fileName: `${id}.pdf`,
  isMedical,
  hasFile: true,
  canOpen: true,
  requiredPaperId: null,
  uploadedAt: '2027-01-01T00:00:00.000Z',
});

beforeEach(() => {
  saved.files = [];
  api.paperIds = [];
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

describe('a package that leaves by hand', () => {
  it('its word is shown with the sentence that it goes by another way, and is gone when the window closes', async () => {
    await draw(
      <ClaimCompanyPackage claimId="c1" papers={[paper('a'), paper('b', true)]} />,
    );
    await press('claim-company-package');
    await act(async () => {
      document
        .querySelector<HTMLInputElement>('[data-claim-package-paper="b"]')!
        .click();
      await Promise.resolve();
    });
    await press('claim-company-package-go');

    expect(api.paperIds).toEqual([['a']]);
    expect(saved.files).toEqual([{ name: 'أوراق مطالبة - 7.zip', size: 8 }]);
    const text = document.body.textContent ?? '';
    expect(text).toContain(api.word);
    expect(text).toContain(translate('AR', 'c2ZipSendApart'));
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain(api.word);
    expect(window.location.href).not.toContain(api.word);

    await press('package-password-close');
    expect(document.body.innerHTML).not.toContain(api.word);
  });

  it('says so when the browser does not copy it', async () => {
    await draw(
      <PackagePasswordWindow
        shown={{ fileName: 'x.zip', password: api.word }}
        onClose={() => undefined}
      />,
    );
    await press('package-password-copy');
    expect(document.body.textContent).toContain(
      translate('AR', 'c2ZipNotCopied'),
    );
  });

  it('offers nothing where no paper has a file this reader may open', async () => {
    await draw(<ClaimCompanyPackage claimId="c1" papers={[]} />);
    expect(page.textContent).toBe('');
  });
});
