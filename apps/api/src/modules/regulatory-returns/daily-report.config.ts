/**
 * MODULE 12 item 14 — the next-day report, built from the audit trail: what each employee did
 * on one finished day, grouped by the record he did it to.
 *
 * It carries WHO, WHAT KIND OF ACT, WHICH RECORD and WHEN — never the before and after values,
 * which stay behind the audit log's own code.
 *
 * 🔴 AND IT IS A SURFACE OF MODULE 15's RULE (art. 16/ج of the AML instructions — no tipping
 * off). Nothing about a suspicion report reaches it: those kinds of record are dropped here by
 * name, the Unit's form is dropped by its document category, and the report is one of the
 * surfaces `module-15-no-tipping-off.e2e-spec.ts` reads with a planted case.
 */

/** Kinds of record that never appear on the report, whatever was done to them. */
export const DAILY_REPORT_EXCLUDED_ENTITY_TYPES: readonly string[] = [
  'SuspicionReport',
  'SuspicionReportDecision',
];

/** Documents of these categories never appear on the report. */
export const DAILY_REPORT_EXCLUDED_DOCUMENT_CATEGORIES = [
  'SUSPICION_UNIT_FORM',
] as const;

/** Kinds of record that appear by their kind only — the report never names the record. */
export const DAILY_REPORT_UNNAMED_ENTITY_TYPES: readonly string[] = [
  'RegulatorCorrespondence',
  'RegulatorCorrespondenceRegister',
];

/** Sign-in and session events: counted for the person, not listed as acts on a record. */
export const DAILY_REPORT_SESSION_ACTIONS: readonly string[] = [
  'LOGIN',
  'LOGIN_FAILED',
  'LOGOUT',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'MFA_ENROLLED',
  'MFA_VERIFIED',
  'MFA_FAILED',
  'STEP_UP_VERIFIED',
  'ACCESS_WINDOW_EXPIRED',
  'ENCRYPTION_KEY_USED',
];

export interface DailyAuditRow {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  occurredAt: Date;
}

export interface DailyRecordGroup {
  entityType: string;
  entityId: string;
  /** The record's own name where the office names it by one; null otherwise. */
  recordName: string | null;
  acts: { action: string; count: number }[];
  total: number;
  firstAt: string;
  lastAt: string;
}

export interface DailyEmployeeGroup {
  userId: string;
  name: string | null;
  total: number;
  signIns: number;
  records: DailyRecordGroup[];
}

export function buildDailyReport(
  rows: readonly DailyAuditRow[],
  userNames: ReadonlyMap<string, string>,
  recordNames: ReadonlyMap<string, string>,
  excludedDocumentIds: ReadonlySet<string>,
): DailyEmployeeGroup[] {
  const people = new Map<
    string,
    { signIns: number; records: Map<string, DailyAuditRow[]> }
  >();
  for (const row of rows) {
    if (DAILY_REPORT_EXCLUDED_ENTITY_TYPES.includes(row.entityType)) continue;
    if (
      row.entityType === 'Document' &&
      excludedDocumentIds.has(row.entityId)
    ) {
      continue;
    }
    const person = people.get(row.userId) ?? {
      signIns: 0,
      records: new Map<string, DailyAuditRow[]>(),
    };
    people.set(row.userId, person);
    if (DAILY_REPORT_SESSION_ACTIONS.includes(row.action)) {
      if (row.action === 'LOGIN') person.signIns += 1;
      continue;
    }
    const key = `${row.entityType}:${row.entityId}`;
    const list = person.records.get(key) ?? [];
    list.push(row);
    person.records.set(key, list);
  }

  return [...people.entries()]
    .map(([userId, person]) => {
      const records = [...person.records.entries()]
        .map(([key, list]): DailyRecordGroup => {
          const counts = new Map<string, number>();
          for (const row of list) {
            counts.set(row.action, (counts.get(row.action) ?? 0) + 1);
          }
          const { entityType, entityId } = list[0];
          return {
            entityType,
            entityId,
            recordName: DAILY_REPORT_UNNAMED_ENTITY_TYPES.includes(entityType)
              ? null
              : (recordNames.get(key) ?? null),
            acts: [...counts.entries()]
              .map(([action, count]) => ({ action, count }))
              .sort((a, b) => a.action.localeCompare(b.action)),
            total: list.length,
            firstAt: list[0].occurredAt.toISOString(),
            lastAt: list[list.length - 1].occurredAt.toISOString(),
          };
        })
        .sort((a, b) => a.firstAt.localeCompare(b.firstAt));
      return {
        userId,
        name: userNames.get(userId) ?? null,
        total: records.reduce((sum, record) => sum + record.total, 0),
        signIns: person.signIns,
        records,
      };
    })
    .filter((person) => person.total > 0 || person.signIns > 0)
    .sort(
      (a, b) =>
        (a.name ?? '').localeCompare(b.name ?? '', 'ar') ||
        a.userId.localeCompare(b.userId),
    );
}
