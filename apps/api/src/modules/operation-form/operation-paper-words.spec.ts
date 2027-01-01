import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CORRECTED_FIELD_AR,
  RETENTION_CATEGORY_AR,
} from './operation-paper-words';

const ROOT = join(__dirname, '../../../../..');

describe('the words of the printed papers', () => {
  it('names every retention category as the screens name it', () => {
    const web = readFileSync(
      join(ROOT, 'apps/web/lib/pdpl/retention-category-name.ts'),
      'utf8',
    );
    const onScreen = Object.fromEntries(
      [...web.matchAll(/^ {2}(\w+): \{\s*ar: '([^']+)'/gmu)].map((m) => [
        m[1],
        m[2],
      ]),
    );
    expect(Object.keys(onScreen).length).toBeGreaterThan(15);
    expect(RETENTION_CATEGORY_AR).toEqual(onScreen);
  });

  it('names every field the database lets a correction touch', () => {
    const sql = readFileSync(
      join(
        ROOT,
        'packages/db/prisma/migrations/20270127100000_module_3_customer_file/migration.sql',
      ),
      'utf8',
    );
    const allowed =
      /"CustomerIdentifierCorrection_field_known"\s+CHECK \("field" IN \(([^)]+)\)/u
        .exec(sql)![1]
        .match(/\w+/gu)!;
    expect(Object.keys(CORRECTED_FIELD_AR).sort()).toEqual(allowed.sort());
  });
});
