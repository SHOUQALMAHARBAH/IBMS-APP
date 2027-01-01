import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Prisma, RECORD_FIELD_WORDS, RECORD_KIND_WORDS } from '@ibms/db';
import { describe, expect, it } from 'vitest';
import { isLooser, proposeGrade } from '../office-form/field-grade.config';
import { MORE_FIELD_WORDS } from './record-words';
import { SYSTEM_RECORDS } from './system-field-grades';
import { systemFields } from './system-fields';
import {
  RECORDS_WITHOUT_A_ROW,
  TECHNICAL_FIELD_RULES,
  whyTechnical,
  type FieldShape,
} from './technical-fields.config';

interface SchemaRecord {
  name: string;
  fields: FieldShape[];
}

const schema: SchemaRecord[] = Prisma.dmmf.datamodel.models.map((model) => {
  const references = new Set(
    model.fields.flatMap((f) => f.relationFromFields ?? []),
  );
  return {
    name: model.name,
    fields: model.fields
      .filter((f) => f.kind !== 'object')
      .map((f) => ({
        name: f.name,
        type: f.type,
        isId: f.isId,
        isReference: references.has(f.name),
      })),
  };
});

const withoutARow = new Set(Object.values(RECORDS_WITHOUT_A_ROW).flat());

/** Every record and field that nobody graded and nobody excused. */
function ungraded(records: readonly SchemaRecord[]): string[] {
  return records.flatMap((record) => {
    const graded = SYSTEM_RECORDS[record.name]?.fields ?? {};
    const open = record.fields.filter(
      (f) => !(f.name in graded) && whyTechnical(f) === null,
    );
    if (withoutARow.has(record.name) || open.length === 0) return [];
    return SYSTEM_RECORDS[record.name]
      ? open.map((f) => `${record.name}.${f.name}`)
      : [record.name];
  });
}

const field = (name: string, type = 'String'): FieldShape => ({
  name,
  type,
  isId: false,
  isReference: false,
});

/** What the erasure function knows as a person's, read from the migrations that tell it. */
const identityColumns = (() => {
  const folder = join(
    __dirname,
    '../../../../../packages/db/prisma/migrations',
  );
  const found = new Set<string>();
  for (const name of readdirSync(folder)) {
    if (name.endsWith('.toml')) continue;
    const sql = readFileSync(join(folder, name, 'migration.sql'), 'utf8');
    for (const insert of sql.matchAll(
      /INSERT INTO "erasure_private"\."identity_column"[^;]*;/g,
    )) {
      for (const row of insert[0].matchAll(/\('(\w+)',\s*'(\w+)',\s*'\w+'/g)) {
        found.add(`${row[1]}.${row[2]}`);
      }
    }
  }
  return found;
})();

const rows = systemFields();
const at = (record: string, name: string) =>
  rows.find((r) => r.record === record && r.field === name);

describe('every field of the system has a grade', () => {
  it('names nothing of the schema that is missing from the definitions', () => {
    expect(ungraded(schema)).toEqual([]);
  });

  it('fails by name for a new record and for a new field: two plants', () => {
    expect(
      ungraded([
        { name: 'BrandNewRecord', fields: [field('favouriteColour')] },
        {
          name: 'Customer',
          fields: [field('bloodType'), field('createdAt', 'DateTime')],
        },
      ]),
    ).toEqual(['BrandNewRecord', 'Customer.bloodType']);
  });

  it('grades nothing that the schema does not hold', () => {
    const held = new Map(
      schema.map((r) => [r.name, new Set(r.fields.map((f) => f.name))]),
    );
    expect(
      rows
        .filter((r) => !held.get(r.record)?.has(r.field))
        .map((r) => `${r.record}.${r.field}`),
    ).toEqual([]);
    expect([...withoutARow].filter((name) => !held.has(name))).toEqual([]);
  });

  it('excuses no record that is also graded, and keeps no rule that nothing needs', () => {
    expect([...withoutARow].filter((name) => name in SYSTEM_RECORDS)).toEqual(
      [],
    );
    const fields = schema.flatMap((r) => r.fields);
    expect(
      TECHNICAL_FIELD_RULES.filter((rule) => !fields.some(rule.holds)),
    ).toEqual([]);
  });
});

describe('what the system fixes', () => {
  it('a field kept encrypted is confidential or above', () => {
    const encrypted = rows.filter((r) => r.field.endsWith('Enc'));
    expect(encrypted.length).toBeGreaterThan(15);
    expect(encrypted.filter((r) => isLooser(r.grade, 'CONFIDENTIAL'))).toEqual(
      [],
    );
  });

  it('what is erased with a person is confidential or above', () => {
    expect(identityColumns.size).toBeGreaterThan(200);
    expect(
      rows.filter(
        (r) =>
          identityColumns.has(`${r.record}.${r.field}`) &&
          isLooser(r.grade, 'CONFIDENTIAL'),
      ),
    ).toEqual([]);
  });

  /** The setting that says which papers of a claim are medical: it says nothing about anybody. */
  const ABOUT_A_KIND_OF_PAPER = new Set(['ClaimRequiredPaper.isMedical']);

  it('health stands at the top and a national number is confidential at least', () => {
    const floors = rows.flatMap((r) => {
      const { floor } = proposeGrade({
        label: r.nameAr,
        section: r.recordAr,
        kind: 'FIELD',
      });
      return floor && !ABOUT_A_KIND_OF_PAPER.has(`${r.record}.${r.field}`)
        ? [{ at: `${r.record}.${r.field}`, grade: r.grade, floor }]
        : [];
    });
    expect(floors.length).toBeGreaterThan(5);
    expect(floors.filter((f) => isLooser(f.grade, f.floor))).toEqual([]);
    expect(at('CustomerDisability', 'payloadEnc')?.grade).toBe(
      'HIGHLY_CONFIDENTIAL',
    );
    expect(at('Customer', 'nationalIdEnc')?.grade).toBe('CONFIDENTIAL');
    expect(at('TrustAccount', 'ibanEnc')?.grade).toBe('HIGHLY_CONFIDENTIAL');
  });
});

describe('what a field is called', () => {
  it('has an Arabic name and an English one, and never its name in the code', () => {
    expect(
      rows
        .filter((r) => !/[ء-ي]/.test(r.nameAr) || !/[ء-ي]/.test(r.recordAr))
        .map((r) => `${r.record}.${r.field}`),
    ).toEqual([]);
    expect(rows.filter((r) => !/^[A-Z]/.test(r.nameEn))).toEqual([]);
    expect(at('Customer', 'registeredAddress')).toMatchObject({
      nameAr: 'العنوان المسجل',
      nameEn: 'Registered address',
      recordAr: 'العميل',
    });
  });

  it('has one list: a name the audit trail holds is not written again', () => {
    expect(
      Object.keys(MORE_FIELD_WORDS).filter((f) => f in RECORD_FIELD_WORDS),
    ).toEqual([]);
    const same = (model: string, word?: string) =>
      (RECORD_KIND_WORDS as Record<string, readonly string[]>)[model]?.[0] ===
      word;
    expect(
      Object.entries(SYSTEM_RECORDS)
        .filter(([model, r]) => r.word && same(model, r.word))
        .map(([model]) => model),
    ).toEqual([]);
  });

  it('two fields of one record have two names', () => {
    const seen = new Set<string>();
    const twice = rows.filter((r) => {
      const key = `${r.record} ${r.nameAr}`;
      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    });
    expect(twice.map((r) => `${r.record}.${r.field} ${r.nameAr}`)).toEqual([]);
  });

  it('two records have two names', () => {
    const words = new Map<string, string>();
    const twice: string[] = [];
    for (const r of rows) {
      const first = words.get(r.recordAr);
      if (first && first !== r.record) twice.push(`${first} = ${r.record}`);
      words.set(r.recordAr, first ?? r.record);
    }
    expect([...new Set(twice)]).toEqual([]);
  });
});
