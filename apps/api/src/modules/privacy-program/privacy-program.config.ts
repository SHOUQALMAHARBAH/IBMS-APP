import type { PrivacyRoundKind, PrivacySampleKind } from '@ibms/db';

/** What one round covers: each branch, each department, or the office once. */
export type RoundUnit = 'BRANCH' | 'DEPARTMENT' | 'OFFICE';

/** The durations row each round is counted from, and what it is done for. In the order the screen draws them. */
export const PRIVACY_ROUNDS: readonly {
  kind: PrivacyRoundKind;
  workflow: string;
  unit: RoundUnit;
}[] = [
  // PRIV-SOP-02 step 8
  {
    kind: 'CABINET_INSPECTION',
    workflow: 'cabinet_inspection',
    unit: 'BRANCH',
  },
  // PRIV-SOP-07 step 1 and its first indicator: the departments that did it on time
  {
    kind: 'ELECTRONIC_RECORDS_REVIEW',
    workflow: 'electronic_records_review',
    unit: 'DEPARTMENT',
  },
  {
    kind: 'PAPER_RECORDS_REVIEW',
    workflow: 'paper_records_review',
    unit: 'DEPARTMENT',
  },
  // PRIV-STD-03, compliance 1
  {
    kind: 'RETENTION_SCHEDULE_REVIEW',
    workflow: 'retention_schedule_review',
    unit: 'OFFICE',
  },
  // PRIV-STD-01 section 10, indicator 2
  { kind: 'NOTICES_REVIEW', workflow: 'privacy_notice_review', unit: 'OFFICE' },
  // PRIV-STD-02 6.6
  {
    kind: 'DATA_INVENTORY_REVIEW',
    workflow: 'data_inventory_review',
    unit: 'OFFICE',
  },
  {
    kind: 'PROCESSING_REGISTER_REVIEW',
    workflow: 'processing_register_review',
    unit: 'OFFICE',
  },
  // PRIV-STD-01 and PRIV-STD-02, section 11
  { kind: 'STANDARDS_REVIEW', workflow: 'standards_review', unit: 'OFFICE' },
];

export const PRIVACY_SAMPLES: Readonly<Record<PrivacySampleKind, string>> = {
  APPLICATION_FORMS: 'application_form_sample',
  DATA_SHARES: 'data_share_sample',
};

export const PRIVACY_SAMPLE_KINDS = Object.keys(
  PRIVACY_SAMPLES,
) as PrivacySampleKind[];

/** PRIV-SOP-01 step 8: «لا تقل عن 5 نماذج». PRIV-SOP-06 gives no number, and takes the same. */
export const SAMPLE_SIZE = 5;

export type DueState = 'LATE' | 'TODAY' | 'COMING' | 'NO_PERIOD';

export function dueState(dueOn: string | null, today: string): DueState {
  if (dueOn === null) return 'NO_PERIOD';
  if (dueOn < today) return 'LATE';
  return dueOn === today ? 'TODAY' : 'COMING';
}
