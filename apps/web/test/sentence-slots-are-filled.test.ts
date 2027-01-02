import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { lookupOptional } from '../lib/i18n/translations';

/**
 * A SENTENCE WITH A SLOT NOBODY FILLS IS DRAWN WITH ITS BRACES — «دخل {المبلغ} في 2026/12/30» stood on
 * the bank statement's page, and only a picture showed it. Every `t('key', { … })` is read here, and
 * the slots of the sentence are compared with the names the call gives.
 */
const root = join(__dirname, '..');
const files = ['app', 'components', 'lib'].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name) && !/\.(test|spec)\./.test(name))
    .map((name) => `${folder}/${name}`),
);
const slots = (key: string) =>
  [...(lookupOptional('AR', key) ?? '').matchAll(/\{([^{}]+)\}/g)].map(
    (m) => m[1],
  );

/** The keys an argument can stand for: a literal, or the two sides of a choice between literals. */
function keysOf(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isParenthesizedExpression(node)) return keysOf(node.expression);
  if (ts.isConditionalExpression(node))
    return [...keysOf(node.whenTrue), ...keysOf(node.whenFalse)];
  return [];
}

/** The names a call gives; null when they are not all written in the call. */
function given(node: ts.Expression | undefined): string[] | null {
  if (!node) return [];
  if (!ts.isObjectLiteralExpression(node)) return null;
  const names: string[] = [];
  for (const p of node.properties) {
    if (!p.name || ts.isComputedPropertyName(p.name)) return null;
    names.push(p.name.getText().replace(/^['"]|['"]$/g, ''));
  }
  return names;
}

let read = 0;
function unfilled(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText() === 't' &&
      node.arguments.length > 0
    ) {
      const names = given(node.arguments[1]);
      // `SentenceWithLink` puts the link itself in the slot of that name.
      if (names && node.parent.parent.getText().startsWith('sentence=')) {
        names.push('link');
      }
      for (const key of keysOf(node.arguments[0])) {
        read += 1;
        const missing =
          names === null ? [] : slots(key).filter((s) => !names.includes(s));
        if (missing.length > 0) {
          const { line } = source.getLineAndCharacterOfPosition(
            node.getStart(),
          );
          found.push(`${file}:${line + 1} ${key} — ${missing.join('، ')}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('the slots of a sentence', () => {
  it('are all filled where the sentence is asked for', () => {
    expect(files.flatMap(unfilled)).toEqual([]);
    // The walk saw the calls it is about.
    expect(read).toBeGreaterThan(5000);
    // Every screen's source is parsed: on a busy machine that is more than the default five seconds.
  }, 30_000);
});
