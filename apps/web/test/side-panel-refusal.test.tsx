import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SidePanel } from '../components/ui/SidePanel';
import { LanguageProvider } from '../lib/i18n/language-context';

vi.mock('../lib/auth/auth-context', () => ({ useAuth: () => ({ user: null }) }));

/** Walk 3, part 2, row 7: a refusal is brought to the reader by the shared panel. */
const scrolled = vi.fn();
let root: Root;
let page: HTMLElement;

beforeEach(() => {
  scrolled.mockClear();
  Element.prototype.scrollIntoView = scrolled;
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

/** The watcher answers in a microtask of its own, so the act waits for one. */
const draw = (error: string | null, inside: string | null) =>
  act(async () => {
    root.render(
      <LanguageProvider>
        <SidePanel
          open
          heading="h"
          closeLabel="x"
          onClose={() => undefined}
          error={error}
        >
          {inside ? <p role="alert">{inside}</p> : null}
          <input />
          <button type="button" id="save">
            save
          </button>
        </SidePanel>
      </LanguageProvider>,
    );
    await Promise.resolve();
  });

test.each([
  ['the panel draws', 'refused', null],
  ['its content draws', null, 'refused'],
])('a refusal %s takes the focus after a press', async (_, own, inside) => {
  await draw(null, null);
  act(() => page.querySelector<HTMLElement>('#save')!.click());
  await draw(own, inside);
  expect(document.activeElement?.textContent).toBe('refused');
  expect(scrolled).toHaveBeenCalled();
});

test('a sentence that appears while somebody types moves nothing', async () => {
  await draw(null, null);
  const box = page.querySelector('input')!;
  act(() => {
    box.click();
    box.focus();
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await draw(null, 'typed');
  expect(document.activeElement).toBe(box);
  expect(scrolled).not.toHaveBeenCalled();
});
