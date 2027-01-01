import {
  RECORD_FIELD_WORDS,
  RECORD_KIND_WORDS,
  type DataClassification,
} from '@ibms/db';
import { MORE_FIELD_WORDS } from './record-words';
import { SYSTEM_RECORDS } from './system-field-grades';

export interface SystemField {
  record: string;
  field: string;
  recordAr: string;
  recordEn: string;
  nameAr: string;
  nameEn: string;
  grade: DataClassification;
  readBy: string | null;
}

type Words = Readonly<Record<string, readonly [string, string]>>;
const KINDS: Words = RECORD_KIND_WORDS;
const FIELDS: Words = RECORD_FIELD_WORDS;

/** «registeredAddressEnc» ⟶ «Registered address». */
export const inEnglish = (name: string): string => {
  const words = name
    .replace(/Enc$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
};

export function systemFields(): SystemField[] {
  return Object.entries(SYSTEM_RECORDS).flatMap(([record, definition]) => {
    const recordAr = definition.word ?? KINDS[record]?.[0] ?? '';
    const recordEn = definition.word
      ? inEnglish(record)
      : (KINDS[record]?.[1] ?? inEnglish(record));
    return Object.entries(definition.fields).map(([field, entry]) => {
      const [grade, own] = typeof entry === 'string' ? [entry] : entry;
      const shared = FIELDS[field];
      return {
        record,
        field,
        recordAr,
        recordEn,
        nameAr: own ?? shared?.[0] ?? MORE_FIELD_WORDS[field] ?? '',
        nameEn: own ? inEnglish(field) : (shared?.[1] ?? inEnglish(field)),
        grade,
        readBy: definition.readBy ?? null,
      };
    });
  });
}
