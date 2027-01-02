import { join } from 'node:path';
import { RECORD_FIELD_WORDS, RECORD_KIND_WORDS } from '@ibms/db/record-words';
import { describe, expect, it } from 'vitest';
import { auditFieldWord, auditKindWord } from './audit-words';
import { lookupOptional } from '../i18n/translations';

/**
 * Decision 252/6: a record and a field have ONE name, on the audit trail and on the table of grades. Most of
 * the names live in `@ibms/db/record-words`, which both read; the ones another screen already owned stay in
 * their own translation file, and this holds the api's copy of them to it.
 */
const FOLDER = join(__dirname, '../../../api/src/modules/field-grade');
/** The trail calls these by the heading of their screen, in the plural; a row of the table is one record. */
const NAMED_BY_THEIR_SCREEN = new Set([
  'Claim',
  'Complaint',
  'CrossSellOpportunity',
  'Customer',
  'DataSubjectRequest',
  'DisposalBatch',
  'Document',
  'Employee',
  'Endorsement',
  'IncidentReport',
  'InsuranceProgram',
  'Insurer',
  'Invoice',
  'KYCRecord',
  'Lead',
  'NeedsAssessment',
  'Opportunity',
  'PaymentMeansSwitchedOff',
  'Policy',
  'Prospect',
  'RenewalCase',
  'RFQInsurer',
  'Role',
  'UpSellRecommendation',
  'User',
]);

interface RecordDefinition {
  word?: string;
  fields: Record<string, string | readonly [string, string]>;
}
const load = async <T>(file: string): Promise<T> =>
  (await import(/* @vite-ignore */ join(FOLDER, file))) as T;

describe('the table of grades and the audit trail say the same names', () => {
  it('for every record', async () => {
    const { SYSTEM_RECORDS } = await load<{
      SYSTEM_RECORDS: Record<string, RecordDefinition>;
    }>('system-field-grades.ts');
    const kinds: Record<string, readonly [string, string]> = RECORD_KIND_WORDS;
    let compared = 0;
    const differ = Object.entries(SYSTEM_RECORDS).flatMap(([model, def]) => {
      const key = auditKindWord(model);
      if (key === null || NAMED_BY_THEIR_SCREEN.has(model)) return [];
      compared += 1;
      const trail = lookupOptional('AR', key);
      const table = def.word ?? kinds[model]?.[0];
      return trail === table ? [] : [`${model}: ${trail} / ${table}`];
    });
    expect(differ).toEqual([]);
    expect(compared).toBeGreaterThan(120);
  });

  it('for every field', async () => {
    const { MORE_FIELD_WORDS } = await load<{
      MORE_FIELD_WORDS: Record<string, string>;
    }>('record-words.ts');
    const shared: Record<string, readonly [string, string]> =
      RECORD_FIELD_WORDS;
    const differ = Object.entries(MORE_FIELD_WORDS).flatMap(([field, word]) => {
      if (shared[field]) return [`${field}: named twice`];
      const trail = auditFieldWord(field);
      return trail === null || lookupOptional('AR', trail) === word
        ? []
        : [`${field}: ${lookupOptional('AR', trail)} / ${word}`];
    });
    expect(differ).toEqual([]);
  });
});
