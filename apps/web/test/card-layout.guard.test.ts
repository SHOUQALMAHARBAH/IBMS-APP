import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/*
 * A CARD'S `style` IS ITS BOX. A LAYOUT FOR ITS CHILDREN GOES IN `contentStyle`.
 *
 * `Card` wraps its children in a block of its own, so `display: grid` written in `style` lays out
 * that one block and the children run together. The customer wizard's first step read
 * «فردله رقم وطني» for that reason, and three other callers had lost their gaps the same way.
 *
 * The check reads every `<Card … style=…>` under `app/` and `components/`. A literal is read where
 * it stands; a name is followed to the constant it names, through a `?:` and through a spread.
 */
const WEB = process.cwd();

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === '.next') return [];
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry) ? [path] : [];
  });
}

const FILES = [...sources(join(WEB, 'app')), ...sources(join(WEB, 'components'))].map(
  (path) => ({ path, text: readFileSync(path, 'utf8') }),
);

/** The object a style constant is declared as, wherever it is declared. */
function declared(name: string): string | null {
  const pattern = new RegExp(`\\bconst ${name}\\b[^=]*=\\s*\\{([^}]*)\\}`);
  for (const { text } of FILES) {
    const found = pattern.exec(text);
    if (found) return found[1] ?? '';
  }
  return null;
}

/** True when the expression, or a constant it names, sets `display`. */
function setsDisplay(expression: string, seen = new Set<string>()): boolean {
  if (/\bdisplay\s*:/.test(expression)) return true;
  // A word inside quotes, a property's own name and what a choice is made ON are not constants.
  const values = expression
    .replace(/'[^']*'/g, '')
    .replace(/[^?:{}]*\?(?![.?])/g, '')
    .replace(/(^|[,{\n])\s*\w+\s*:/g, '$1');
  const names = values.match(/\b[A-Za-z_]\w*\b/g) ?? [];
  return names.some((name) => {
    if (seen.has(name)) return false;
    seen.add(name);
    const body = declared(name);
    return body !== null && setsDisplay(body, seen);
  });
}

const CARD_TAG = /<Card\b((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>/g;
const STYLE_PROP = /(?:^|\s)style=\{((?:[^{}]|\{[^{}]*\})*)\}/;

function cardsLaidOutThroughTheirBox(
  files: readonly { path: string; text: string }[],
): string[] {
  const found: string[] = [];
  for (const { path, text } of files) {
    for (const tag of text.matchAll(CARD_TAG)) {
      const style = STYLE_PROP.exec(tag[1] ?? '');
      if (!style || !setsDisplay(style[1] ?? '')) continue;
      const line = text.slice(0, tag.index).split('\n').length;
      found.push(`${path.slice(WEB.length + 1)}:${line}`);
    }
  }
  return found;
}

describe('a Card lays its children out through contentStyle', () => {
  it('no caller writes a display in the card’s own style', () => {
    expect(cardsLaidOutThroughTheirBox(FILES)).toEqual([]);
  });

  it('sees a literal, and a constant behind a choice', () => {
    const planted = [
      {
        path: join(WEB, 'planted-literal.tsx'),
        text: "<Card style={{ display: 'grid', gap: 4 }}>\n</Card>",
      },
      {
        path: join(WEB, 'planted-name.tsx'),
        text: '<Card\n  style={chosen ? identityPaneStyle : identityPaneStyle}\n>\n</Card>',
      },
    ];
    expect(cardsLaidOutThroughTheirBox(planted)).toEqual([
      'planted-literal.tsx:1',
      'planted-name.tsx:1',
    ]);
  });
});
