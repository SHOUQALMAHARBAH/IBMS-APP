import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AGREEMENT_CLAUSES,
  ASSESSMENT_DECISIONS,
  DISPOSAL_CHECKS,
} from './vendor-relationship-api';
import { answersOf, type FormTemplate } from '../operation-form/operation-form';

/** The web keeps its own copy of three lists of the api; this is what stops the two drifting apart. */
const SOURCE = readFileSync(
  join(
    __dirname,
    '../../../api/src/modules/supporting-operations/vendor.config.ts',
  ),
  'utf8',
);
const listOf = (name: string): string[] => {
  const at = SOURCE.indexOf(`${name} = [`);
  expect(at, name).toBeGreaterThan(0);
  return [
    ...SOURCE.slice(at, SOURCE.indexOf('] as const', at)).matchAll(
      /'([A-Z_]+)'/g,
    ),
  ].map((m) => m[1]);
};

describe('the lists of a third party are the api’s own', () => {
  it.each([
    ['AGREEMENT_CLAUSES', AGREEMENT_CLAUSES],
    ['DISPOSAL_CHECKS', DISPOSAL_CHECKS],
    ['ASSESSMENT_DECISIONS', ASSESSMENT_DECISIONS],
  ] as const)('%s', (name, mine) => {
    expect(listOf(name)).toEqual([...mine]);
  });
});

describe('what a form sends', () => {
  const box = (key: string): FormTemplate['boxes'][number] => ({
    key,
    section: null,
    label: key,
    hint: null,
    dataType: 'TEXT',
    options: [],
    required: false,
    meaning: null,
  });
  const template: FormTemplate = {
    name: '',
    boxes: [box('a'), box('b'), box('c')],
    byHand: [],
  };

  it('sends an emptied box, and never a covered one that was left alone', () => {
    expect(answersOf(template, { a: ' كتب ', b: '', c: '' }, ['c'])).toEqual([
      { key: 'a', value: 'كتب' },
      { key: 'b', value: '' },
    ]);
  });
});
