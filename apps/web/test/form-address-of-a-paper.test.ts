import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Loaded by its path: the image of the web is built, and its tests type-checked, without the api.
const apiRule = join(
  __dirname,
  '../../api/src/modules/paper/unsaved-paper.config.ts',
);
const { BOX_NAME_PATTERN, FORM_PATH_PATTERN } = (await import(apiRule)) as {
  BOX_NAME_PATTERN: RegExp;
  FORM_PATH_PATTERN: RegExp;
};

/**
 * A FILE BOX SENDS ITS FORM'S ADDRESS, AND THE API REFUSES AN ADDRESS OF ANOTHER SHAPE — together with
 * the paper. A picture of a cheque could not be uploaded at all: its form said `record=INCOMING` and the
 * api takes lower-case words only. Every address the web writes is read here and put to the api's rule.
 */
const root = join(__dirname, '..');
const sources = ['app', 'components'].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => ({
      name: `${folder}/${name}`,
      text: readFileSync(join(root, folder, name), 'utf8'),
    })),
);
const AN_ID = '3f2a7c1e-8b4d-4e6f-9a1b-2c3d4e5f6a7b';

/** What an expression inside an address stands for; one that is not named here fails the test. */
function filled(address: string): string {
  return address
    .replace(/\$\{pathname\}/g, `/policies/${AN_ID}`)
    .replace(/\$\{what\}/g, 'tell')
    .replace(/\$\{[^}]*(?:\bid|Id)\b[^}]*\}/g, AN_ID);
}

const addresses = sources.flatMap(({ name, text }) =>
  [
    ...text.matchAll(/formAddress=("[^"]+"|\{[\s\S]*?\}\n)/g),
    ...text.matchAll(/const formAddress =([\s\S]*?);\n/g),
  ].flatMap(([, value]) =>
    [
      ...value.matchAll(/["'](\/[^"']*)["']|`(\/[^`]*|\$\{pathname\}[^`]*)`/g),
    ].map((m) => ({ name, address: m[1] ?? m[2] })),
  ),
);

describe('the address a file box sends', () => {
  it('is found in every form that sends one', () => {
    expect(addresses.length).toBeGreaterThanOrEqual(15);
    expect(addresses.map((a) => a.name)).toContain(
      'components/cheque/ChequeForm.tsx',
    );
  });

  it.each(addresses)('$name: $address is one the api takes', ({ address }) => {
    expect(filled(address)).toMatch(FORM_PATH_PATTERN);
  });

  it('refuses the shape that lost the cheque’s picture', () => {
    expect('/cheques?record=INCOMING').not.toMatch(FORM_PATH_PATTERN);
  });

  it('and every box has a name the api takes', () => {
    const boxes = sources.flatMap(({ name, text }) =>
      [...text.matchAll(/<PaperUpload\b[^>]*?\bname="([^"]+)"/g)].map((m) => ({
        name,
        box: m[1],
      })),
    );
    expect(boxes.length).toBeGreaterThan(5);
    for (const { name, box } of boxes)
      expect(box, name).toMatch(BOX_NAME_PATTERN);
  });
});
