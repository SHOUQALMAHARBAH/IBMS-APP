import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * MODULE 11 item 4 — WHO MAY STILL SEE A BLOCKED FILE, BY NAME.
 *
 * A route that reaches one says why on itself, and stands here. One more is a decision and not a
 * convenience: it is added to this list by whoever made it.
 */
const MODULES = join(__dirname, '..');
const FIGURE = 'a figure counts every record it always counted';

/** Every figure of the office: it counts him, and names him by his number (`customer-on-a-figure.ts`). */
const FIGURES = [
  'commission/commission.controller.ts',
  'finance/client-accounting.controller.ts',
  'finance/financial-report.controller.ts',
  'finance/insurer-accounting.controller.ts',
  'finance/reconciliation.controller.ts',
  'loss-ratio/claims-analytics.controller.ts',
  'management-reporting/claims-dashboard.controller.ts',
  'management-reporting/compliance-dashboard.controller.ts',
  'management-reporting/employee-performance.controller.ts',
  'management-reporting/executive-dashboard.controller.ts',
  'management-reporting/financial-dashboard.controller.ts',
  'management-reporting/insurer-performance.controller.ts',
  'management-reporting/kpi-dashboard.controller.ts',
  'management-reporting/policy-dashboard.controller.ts',
  'management-reporting/portfolio-analysis.controller.ts',
  'management-reporting/profitability-analysis.controller.ts',
  'management-reporting/sales-dashboard.controller.ts',
  'management-reporting/sales-performance.controller.ts',
  'pdpl/dpo-workspace.controller.ts',
  'renewal/renewal.controller.ts',
  'sla-dashboard/sla-dashboard.controller.ts',
];

const FOR_THE_RECORD = [
  'aml-program/suspicion-report.controller.ts',
  'audit-trail/audit-trail.controller.ts',
  'customer/customer.controller.ts',
  'internal-controls/internal-controls.controller.ts',
  'ledger/ledger.controller.ts',
  'office-export/office-export.controller.ts',
  'pdpl/consent.controller.ts',
  'pdpl/disposal-batch.controller.ts',
  'pdpl/dsr.controller.ts',
  'pdpl/legal-hold.controller.ts',
  'pdpl/retention-archive.controller.ts',
  'pdpl/retention-notice.controller.ts',
  'privacy-registers/privacy-registers.controller.ts',
  'record-life/blocked-records.controller.ts',
  'record-life/office-records.controller.ts',
  'regulatory-returns/brokerage-statement.controller.ts',
  'regulatory-returns/daily-report.controller.ts',
  'regulatory-returns/regulator-submission.controller.ts',
  'rfq/data-transfer.controller.ts',
  'staff/employee-leaving.controller.ts',
];

/** A POST that only reads, held to the rule of a GET: opened today, or refused. */
const READ_WITH_A_REASON = [
  'office-form/filled-form.controller.ts :id/attachments/:answerId/open',
  'office-form/filled-form.controller.ts :id/open',
  'office-form/filled-form.controller.ts :id/print',
  'office-form/filled-form.controller.ts :id/signed/open',
  'operation-form/operation-paper.controller.ts :operation/:recordId/print',
  'operation-form/operation-paper.controller.ts :operation/:recordId/signed/open',
];

const reasons = new Map<string, string[]>();
const reading: string[] = [];
for (const entry of readdirSync(MODULES, { recursive: true }).map(String)) {
  if (!entry.endsWith('.controller.ts')) continue;
  const source = readFileSync(join(MODULES, entry), 'utf8');
  const path = relative('.', entry).replaceAll('\\', '/');
  const found = [
    ...source.matchAll(/^\s*@ReachesBlockedRecords\(\s*'([^']+)',?\s*\)/gm),
  ].map((m) => m[1]);
  if (found.length > 0) reasons.set(path, found);
  const marks = source.match(/^\s*@ReadsARecord\(\)/gm)?.length ?? 0;
  const posts = [
    ...source.matchAll(/^\s*@Post\('([^']+)'\)\n\s*@ReadsARecord\(\)/gm),
  ].map((m) => `${path} ${m[1]}`);
  // A mark that stands anywhere else is not read here, so it is counted.
  reading.push(...posts, ...Array<string>(marks - posts.length).fill(path));
}

describe('module 11 item 4 — the routes that reach a blocked file', () => {
  it('are exactly these, and every other route leaves him out', () => {
    expect([...reasons.keys()].sort()).toEqual(
      [...FIGURES, ...FOR_THE_RECORD].sort(),
    );
  });

  it('a POST that only reads is one of these, and every other one is writing', () => {
    expect(reading.sort()).toEqual(READ_WITH_A_REASON);
  });

  it('a figure gives the figure’s reason; the rest give their own', () => {
    for (const file of FIGURES)
      expect(reasons.get(file), file).toEqual([FIGURE]);
    const own = FOR_THE_RECORD.flatMap((file) => reasons.get(file) ?? []);
    expect(own).not.toContain(FIGURE);
    expect(own.every((why) => why.length > 10)).toBe(true);
  });
});
