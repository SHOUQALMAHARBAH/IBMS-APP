import type {
  ApplicationKind,
  DataClassification,
  FormOperation,
  OfficeFormFieldType,
  OfficeFormItemKind,
} from '@ibms/db';

export const APPLICATION_KINDS: readonly ApplicationKind[] = [
  'NEW',
  'RENEWAL',
  'CHANGE',
  'CANCELLATION',
];

export const FORM_OPERATIONS: readonly FormOperation[] = [
  'ACCESS_REQUEST',
  'CORRECTION_REQUEST',
  'ERASURE_REQUEST',
  'CONSENT',
  'CONSENT_WITHDRAWAL',
  'INCIDENT',
  'THIRD_PARTY',
  'IMPACT_ASSESSMENT',
  'DATA_SHARING',
  'DESTRUCTION',
];

export const FORM_ITEM_KINDS: readonly OfficeFormItemKind[] = [
  'SECTION',
  'TEXT',
  'DECLARATION',
  'FIELD',
  'GROUP',
  'ATTACHMENT',
  'SIGNATURE',
  'NOT_READ',
];

export const FORM_FIELD_TYPES: readonly OfficeFormFieldType[] = [
  'TEXT',
  'LONG_TEXT',
  'NUMBER',
  'DATE',
  'CHOICE',
  'CHOICES',
  'YES_NO',
  'TICK',
];

export const FORM_GRADES: readonly DataClassification[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];
