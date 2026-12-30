import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lookupOptional } from '../i18n/translations';
import {
  AUDIT_KIND_WORD,
  auditFieldWord,
  auditKindWord,
  auditValueWord,
} from './audit-words';
import { AUDIT_ENTITY_LABEL, auditTypeWordKey } from './record-entity-types';
import { WORKFLOW_ENTITY_LABEL } from './workflow-entity-types';

/**
 * Owner decision 240: no row of the audit screen shows a machine word. The kinds are read from the api's
 * own source, so a service that starts writing a new one fails here until the kind has a name.
 */
const API = join(__dirname, '../../../api/src');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

/** Every `entityType: 'X'` the api writes, whichever helper hands it to the trail. */
export const kindsWritten = (source: string): string[] =>
  [...source.matchAll(/\bentityType:\s*'([A-Z]\w+)'/g)].map((m) => m[1]);

const written = new Set(
  sources(API).flatMap((path) => kindsWritten(readFileSync(path, 'utf8'))),
);

/**
 * Kinds whose own code no office reader can see a row of, or that name nobody on purpose.
 */
const WITHOUT_A_WORD: ReadonlySet<string> = new Set([
  // Art. 16/ج: a notice to the Unit has no row in this screen, so nothing here may name it.
  'SuspicionReport',
  'SuspicionReportEvent',
]);

describe('every kind the api writes into the trail has a word', () => {
  it('reads a real number of calls', () => {
    expect(written.size).toBeGreaterThan(80);
  });

  it('names each of them', () => {
    const missing = [...written]
      .filter((k) => !WITHOUT_A_WORD.has(k) && auditTypeWordKey(k) === null)
      .sort();
    expect(missing).toEqual([]);
  });

  it('sees a new kind: a plant', () => {
    const planted = kindsWritten(
      "await this.audit.record({ userId, action: 'CREATE', entityType: 'BrandNewKind' })",
    );
    expect(planted).toEqual(['BrandNewKind']);
    expect(auditTypeWordKey('BrandNewKind')).toBeNull();
  });

  it('holds no second word for a kind another screen has named', () => {
    const named = new Set([
      ...Object.keys(WORKFLOW_ENTITY_LABEL),
      ...Object.keys(AUDIT_ENTITY_LABEL),
    ]);
    expect(Object.keys(AUDIT_KIND_WORD).filter((k) => named.has(k))).toEqual(
      [],
    );
  });

  it('is written in both languages', () => {
    for (const key of Object.values(AUDIT_KIND_WORD)) {
      expect(lookupOptional('AR', key), key).toMatch(/[؀-ۿ]/);
      expect(lookupOptional('EN', key), key).toMatch(/[a-z]/i);
    }
  });
});

describe('a field and a stored value', () => {
  it('keeps the words of the customer file for the fields of the file', () => {
    expect(auditFieldWord('nationality')).toBe('impFieldNationality');
    expect(auditFieldWord('registeredAddress')).toBe(
      'customerFieldRegisteredAddress',
    );
  });

  it('answers null, never the machine name, for a field nobody has worded', () => {
    expect(auditFieldWord('someNewField')).toBeNull();
    expect(auditFieldWord('constructor')).toBeNull();
    expect(auditKindWord('toString')).toBeNull();
  });

  it('words a value by the record it stands on where two sets share it', () => {
    expect(auditValueWord('Complaint', 'status', 'CLOSED')).not.toBeNull();
    expect(auditValueWord('Nobody', 'x', 'NOT_A_VALUE')).toBeNull();
  });
});
