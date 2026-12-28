import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * WALK 3 ROWS 5 AND 8 — no React warning on the screens' shared pieces.
 *
 * The browser suite cannot see one: it runs the production build, where React prints none. These
 * render the piece itself in development mode and read what React wrote.
 */
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('../lib/auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'u1',
      fullName: 'سارة',
      languagePreference: 'AR',
      roles: ['OFFICE_ADMINISTRATOR'],
      permissions: ['customer.360-view.read', 'policy.read', 'claim.read', 'lead.read'],
      organization: { legalName: 'مكتب', type: 'BROKERAGE_OFFICE' },
    },
  }),
}));

import { AppNav } from '../components/app/AppNav';
import { PickList } from '../components/ui/PickList';
import { LanguageProvider } from '../lib/i18n/language-context';

let said: string[] = [];
let root: Root;
let page: HTMLElement;
const render = (node: ReactNode) => act(() => root.render(node));
const press = (selector: string) =>
  act(() => page.querySelector<HTMLElement>(selector)!.click());

beforeEach(() => {
  // jsdom draws nothing, so it has no scrolling to do.
  Element.prototype.scrollIntoView = () => undefined;
  window.matchMedia = () => ({ matches: false }) as MediaQueryList;
  said = [];
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  page = document.body.appendChild(document.createElement('div'));
  root = createRoot(page);
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    said.push(args.map(String).join(' '));
  });
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
  vi.restoreAllMocks();
});

const warnings = () =>
  said.filter((line) => /React does not recognize|style property|unknown event|non-boolean attribute/.test(line));

describe('React has nothing to warn about', () => {
  it('a list of choices, closed and open', () => {
    render(
      <LanguageProvider>
        <PickList
          options={[{ value: 'a', label: 'أول' }]}
          selected={[]}
          onChange={() => undefined}
          label="قائمة"
          searchLabel="ابحث"
          data-field="x"
        />
      </LanguageProvider>,
    );
    press('[role="combobox"]');
    expect(page.querySelector('[role="combobox"]')?.getAttribute('aria-expanded')).toBe('true');
    expect(warnings()).toEqual([]);
  });

  it('the side menu, folded and opened again', () => {
    render(
      <LanguageProvider>
        <AppNav />
      </LanguageProvider>,
    );
    const folded = () =>
      page.querySelector('[data-rail-toggle]')?.getAttribute('aria-label') === 'توسيع القائمة الجانبية';
    const before = folded();
    press('[data-rail-toggle]');
    expect(folded()).toBe(!before);
    press('[data-rail-toggle]');
    expect(folded()).toBe(before);
    expect(warnings()).toEqual([]);
  });

  it('every shared piece takes out each property it declares before passing the rest on', () => {
    const dir = join(process.cwd(), 'components/ui');
    const leaked: string[] = [];
    let checked = 0;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
      const source = ts.createSourceFile(
        file,
        readFileSync(join(dir, file), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      const members = (node: ts.Node | undefined): string[] => {
        if (!node) return [];
        if (ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node))
          return node.members.flatMap((m) =>
            m.name && ts.isIdentifier(m.name) ? [m.name.text] : [],
          );
        if (ts.isIntersectionTypeNode(node)) return node.types.flatMap(members);
        if (ts.isTypeReferenceNode(node)) {
          const name = node.typeName.getText(source);
          return members(
            source.statements.find(
              (s) => ts.isInterfaceDeclaration(s) && s.name.text === name,
            ),
          );
        }
        return [];
      };
      source.forEachChild((node) => {
        if (!ts.isFunctionDeclaration(node)) return;
        const [param] = node.parameters;
        if (!param || !ts.isObjectBindingPattern(param.name)) return;
        const names = param.name.elements;
        const rest = names.find((e) => e.dotDotDotToken);
        if (!rest || rest.name.getText(source) !== 'dataAttributes') return;
        checked += 1;
        const taken = new Set(
          names.map((e) => (e.propertyName ?? e.name).getText(source)),
        );
        for (const name of members(param.type))
          if (!taken.has(name)) leaked.push(`${file}#${node.name?.text}: ${name}`);
      });
    }
    expect(checked).toBeGreaterThan(8);
    expect(leaked).toEqual([]);
  });
});
