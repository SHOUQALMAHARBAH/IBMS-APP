import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DPIA_BOXES,
  DPIA_ROWS_WITH_NOTES,
  DPIA_STAGES,
} from './dpia-assessment-api';

/*
 * The shapes here are copied by hand from the api: this holds the two sides together. The api's
 * files are read as text, since this app is also built without the api beside it.
 */
const REPO = join(__dirname, '..', '..', '..', '..');
const read = (...at: string[]) => readFileSync(join(REPO, ...at), 'utf8');
const PDPL = ['apps', 'api', 'src', 'modules', 'pdpl'];
const assessment = read(...PDPL, 'dpia-assessment.config.ts');
const form = read(...PDPL, 'dpia-official-form.config.ts');
const schema = read('packages', 'db', 'prisma', 'schema.prisma');
const mine = readFileSync(join(__dirname, 'dpia-assessment-api.ts'), 'utf8');

const quoted = (text: string) =>
  [...text.matchAll(/'([A-Za-z_]+)'/g)].map((m) => m[1]);
function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  expect(start, `«${from}» is not in the file`).toBeGreaterThan(-1);
  return text.slice(start + from.length, text.indexOf(to, start + from.length));
}
const listOf = (text: string, name: string) =>
  quoted(between(text, `export const ${name}`, ';').replace(/^[^=]*=/, ''));
const enumOf = (name: string) =>
  between(schema, `enum ${name} {`, '}')
    .split('\n')
    .map((line) => line.replace(/\/\/.*/, '').trim())
    .filter((line) => line !== '' && !line.startsWith('@@'));
const unionOf = (name: string) =>
  quoted(between(mine, `export type ${name} =`, ';'));

describe('the assessment’s shapes are the api’s', () => {
  it('the boxes that hold one text each', () => {
    expect([...DPIA_BOXES].sort()).toEqual(
      [
        'controllerName',
        'subject',
        ...listOf(assessment, 'DPIA_TEXT_FIELDS'),
      ].sort(),
    );
  });

  it('the stages, and the rows that carry a note', () => {
    expect([...DPIA_STAGES]).toEqual(listOf(assessment, 'DPIA_STAGES'));
    expect([...DPIA_ROWS_WITH_NOTES]).toEqual(
      listOf(form, 'DPIA_ROWS_WITH_NOTES'),
    );
  });

  it.each([
    'DpiaLikelihood',
    'DpiaSeverity',
    'DpiaLevel',
    'DpiaMeasureEffect',
    'DpiaSignatureRow',
  ])('the closed list %s', (name) => {
    expect(unionOf(name).sort()).toEqual(enumOf(name).sort());
  });

  it('every part of the form the api serves is typed here, and none that it does not', () => {
    const served = [
      ...between(form, 'export const DPIA_OFFICIAL_FORM = {', '\n}').matchAll(
        /^ {2}([a-zA-Z]+):/gm,
      ),
    ].map((m) => m[1]);
    const typed = [
      ...between(mine, 'export interface DpiaOfficialForm {', '\n}').matchAll(
        /^ {2}([a-zA-Z]+):/gm,
      ),
    ].map((m) => m[1]);
    expect(served.length).toBeGreaterThan(8);
    expect(typed.sort()).toEqual([...served, 'signatureRows'].sort());
  });
});
