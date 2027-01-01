import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { officeDefaultDurationRows } from './rfq-quote-response-baseline';
import { SLA_POLICY_SOURCES } from './sla-policy-source.config';

/**
 * OWNER DECISION 137 §9 — ONE DEFINITION OF «THE DEFAULT DURATIONS», WRITTEN IN TWO PLACES.
 *
 * A registration writes `officeDefaultDurationRows()`; migration `20270121100000` writes the same
 * rows, as SQL, into every brokerage office that existed before it. SQL cannot import a
 * TypeScript function, so the migration carries a generated copy — and a copy drifts. This reads
 * the migration back and asserts each row and each escalation stage is still the function's.
 *
 * ⚠️ A migration that has shipped is never edited: if this fails, the registry moved, and what
 * is needed is a NEW migration (or nothing — decision 137 §10 says a default an office already
 * runs on is not changed under it), not an edit of the old one.
 */
const sql = readFileSync(
  join(
    __dirname,
    '../../../../../packages/db/prisma/migrations/20270121100000_module_5_word_forms_suspension_and_default_durations/migration.sql',
  ),
  'utf8',
);

/** A default added after that migration comes with its own, which back-fills the same way. */
const LATER_MIGRATIONS: Record<string, string> = {
  mandate_link_expiry: '20270129100000_module_4_mandates',
  mandate_ending_soon: '20270130100000_module_7_left_from_module_4',
  erasure_cancellation_window: '20270203110000_module_11_rows',
  unattached_paper: '20270203110000_module_11_rows',
  deletion_notice_lead: '20270203110000_module_11_rows',
  replaced_medical_report: '20270203110000_module_11_rows',
  refused_import_row: '20270203110000_module_11_rows',
  staff_approval_expiry_alert: '20270203110000_module_11_rows',
  renewal_idle: '20270204100000_module_18_renewal',
  lead_erasure_offer: '20270204100000_module_18_renewal',
  unsaved_paper: '20270205130000_unsaved_papers',
  cheque_due_alert: '20270205170000_module_8_acts',
  statement_link_reopening: '20270217100000_module_13_left_from_module_17',
  cabinet_inspection: '20270218110000_closing_1_forms_and_standards',
  electronic_records_review: '20270218110000_closing_1_forms_and_standards',
  paper_records_review: '20270218110000_closing_1_forms_and_standards',
  retention_schedule_review: '20270218110000_closing_1_forms_and_standards',
  privacy_notice_review: '20270218110000_closing_1_forms_and_standards',
  data_inventory_review: '20270218110000_closing_1_forms_and_standards',
  processing_register_review: '20270218110000_closing_1_forms_and_standards',
  standards_review: '20270218110000_closing_1_forms_and_standards',
  application_form_sample: '20270218110000_closing_1_forms_and_standards',
  data_share_sample: '20270218110000_closing_1_forms_and_standards',
  temporary_permission_longest: '20270218110000_closing_1_forms_and_standards',
  privacy_status_report: '20270218110000_closing_1_forms_and_standards',
};

const q = (v: string | null) =>
  v === null ? 'NULL' : `'${v.replace(/'/g, "''")}'`;

describe('the default durations: registration and the backfill migration agree', () => {
  const all = officeDefaultDurationRows();
  const rows = all.filter((r) => !(r.processType in LATER_MIGRATIONS));

  it('a default added later is in its own migration, value for value', () => {
    for (const [processType, folder] of Object.entries(LATER_MIGRATIONS)) {
      const r = all.find((row) => row.processType === processType);
      expect(r, processType).toBeDefined();
      const later = readFileSync(
        join(
          __dirname,
          `../../../../../packages/db/prisma/migrations/${folder}/migration.sql`,
        ),
        'utf8',
      ).replace(/\s+/g, ' ');
      expect(later).toContain(
        `${q(r!.policyCode)}, ${q(r!.policyName)}, ${q(r!.processType)}, ${q(r!.description)}, ${r!.durationValue}, ${q(r!.durationUnit)}, ${q(r!.calendarOwner)}, ${q(r!.calendarType)}, 'Asia/Amman', ${q(r!.sourceType)}`,
      );
      expect(r!.sourceType).toBe('INTERNAL_POLICY');
      expect(r!.escalations).toEqual([]);
    }
  });

  it('the seeded office is given a new duration even where another office holds its code already', () => {
    const seed = readFileSync(
      join(__dirname, '../../../../../packages/db/prisma/seed.ts'),
      'utf8',
    );
    const at = seed.indexOf('prisma.slaPolicy.findMany(');
    expect(at).toBeGreaterThan(-1);
    expect(seed.slice(at, at + 600)).toContain(
      'where: { organizationId: DEFAULT_ORGANIZATION_ID }',
    );
  });

  it('every row a registration writes is in the migration, value for value', () => {
    for (const r of rows) {
      const line = `  (${q(r.policyCode)}, ${q(r.policyName)}, ${q(r.processType)}, ${q(r.description)}, ${r.durationValue}, ${q(r.durationUnit)}, ${q(r.calendarOwner)}, ${q(r.calendarType)}, ${q(r.sourceType)}, ${q(r.sourceReference)}, ${q(r.sourceDocument)}, ${q(r.sourceSection)})`;
      expect(sql, r.processType).toContain(line);
    }
    // …and the migration carries no row beyond them.
    expect(sql.match(/^ {2}\('SLA-[A-Z-]+', '/gm)).toHaveLength(rows.length);
  });

  it('and every escalation stage', () => {
    let stages = 0;
    for (const r of rows) {
      for (const e of r.escalations) {
        stages += 1;
        expect(sql, `${r.processType} stage ${e.stageOrder}`).toContain(
          `  (${e.stageOrder}, ${e.offsetValue}, ${q(e.offsetUnit)}, ${q(e.escalateTo)}, ${q(r.policyCode)})`,
        );
      }
    }
    expect(sql.match(/^ {2}\(\d+, -?\d+, '[A-Z_]+', /gm)).toHaveLength(stages);
    expect(stages).toBeGreaterThan(0);
  });

  it('⛔ no default is marked legal — «ولا تُوسَم قانونية»', () => {
    const baselineRegulatory = rows.filter(
      (r) => SLA_POLICY_SOURCES[r.processType]?.sourceType === 'REGULATORY',
    );
    // non-vacuity: the baseline really does classify twelve of them that way.
    expect(baselineRegulatory).toHaveLength(12);
    for (const r of rows) {
      expect(r.sourceType, r.processType).not.toBe('REGULATORY');
      // …and none cites anybody — a statute, or this repository's own planning papers.
      expect(
        [r.sourceReference, r.sourceDocument, r.sourceSection],
        r.processType,
      ).toEqual([null, null, null]);
    }
    for (const r of baselineRegulatory) {
      expect(r.sourceType).toBe('INTERNAL_POLICY');
      expect(r.description).not.toMatch(/statut|PDPL|PRIV-STD/i);
    }
    // The other nine keep the classification and wording the baseline gives them.
    for (const r of rows.filter((x) => !baselineRegulatory.includes(x))) {
      expect(r.sourceType).toBe(SLA_POLICY_SOURCES[r.processType].sourceType);
    }
  });
});
