/**
 * MODULE 11 item 1 — the nine records of art. 17/أ of the CBJ Instructions 9/2026, in the article's
 * own order, and where each one lives in this system.
 *
 * The web words the names. What a record LACKS here is a code too: it is said on the screen beside the
 * number, so an office is not told a record is complete when the system keeps only part of it.
 */
export const NINE_RECORD_PARTS = [
  'AGREEMENT',
  'CUSTOMER',
  'MANDATE',
  'CONTACT_NOTE',
  'MESSAGE',
  'APPLICATION',
  'RECEIVED_DOCUMENT',
  'POLICY',
  'ENDORSEMENT',
  'CERTIFICATE',
  'INVOICE',
  'RECEIPT',
  'REMITTANCE',
  'COMMISSION',
  'REFUND',
  'COMPLAINT',
] as const;
export type NineRecordPart = (typeof NINE_RECORD_PARTS)[number];

export type NineRecordGap =
  | 'AGREEMENT_HAS_NO_LINE'
  | 'LETTERS_OUTSIDE_THE_SYSTEM'
  | 'NO_SERIAL_NUMBERS'
  | 'BANK_STATEMENTS_NOT_KEPT';

/**
 * MODULE 11 item 3 — what art. 17 of the anti-money-laundering instructions keeps, and the row of the
 * retention table that carries each one's period. The reports to the Unit are named and never counted
 * here: how many there are is for the notification officer alone (art. 16/ج).
 */
export const AML_RECORD_KINDS = [
  { kind: 'DUE_DILIGENCE', category: 'KYCRecord' },
  { kind: 'OPERATIONS', category: 'AmlOperation' },
  { kind: 'UNIT_REPORTS', category: 'AmlUnitReport' },
  { kind: 'TRAINING', category: 'AmlTraining' },
] as const;

export interface NineRecord {
  /** The clause's own number in art. 17/أ. */
  clause: number;
  parts: readonly NineRecordPart[];
  /** Rows of the retention table that carry its period. */
  retentionCategories: readonly string[];
  gaps: readonly NineRecordGap[];
}

export const NINE_RECORDS: readonly NineRecord[] = [
  {
    clause: 1,
    parts: ['AGREEMENT'],
    retentionCategories: ['InsurerAgreement'],
    gaps: ['AGREEMENT_HAS_NO_LINE'],
  },
  {
    clause: 2,
    parts: ['CUSTOMER'],
    retentionCategories: ['CustomerFile'],
    gaps: [],
  },
  {
    clause: 3,
    parts: ['MANDATE'],
    retentionCategories: ['Mandate'],
    gaps: [],
  },
  {
    clause: 4,
    parts: ['CONTACT_NOTE', 'MESSAGE'],
    retentionCategories: ['Correspondence'],
    gaps: ['LETTERS_OUTSIDE_THE_SYSTEM'],
  },
  {
    clause: 5,
    parts: ['APPLICATION', 'RECEIVED_DOCUMENT'],
    retentionCategories: ['InsuranceApplication'],
    gaps: [],
  },
  {
    clause: 6,
    // A certificate follows the policy it was issued from (owner decision 224/5).
    parts: ['POLICY', 'ENDORSEMENT', 'CERTIFICATE'],
    retentionCategories: ['InsuranceContract'],
    gaps: [],
  },
  {
    clause: 7,
    parts: ['INVOICE', 'RECEIPT', 'REMITTANCE', 'COMMISSION', 'REFUND'],
    retentionCategories: [
      'Invoice',
      'Receipt',
      'Remittance',
      'CommissionLedgerEntry',
    ],
    gaps: ['NO_SERIAL_NUMBERS'],
  },
  {
    clause: 8,
    parts: [],
    retentionCategories: ['BankStatement'],
    gaps: ['BANK_STATEMENTS_NOT_KEPT'],
  },
  {
    clause: 9,
    parts: ['COMPLAINT'],
    retentionCategories: ['Complaint'],
    gaps: [],
  },
];
