import { SLA_REGISTRY } from './sla-registry.config';
import { SLA_POLICY_SOURCES } from './sla-policy-source.config';
import type { SlaSourceType } from '@ibms/db';
import { buildSlaPolicySeed } from './sla-policy-seed.builder';

/** The office's general figure for an insurer's answer to a request for quotes (decision 211 answer 5). */
export const RFQ_QUOTE_RESPONSE_WORKFLOW = 'rfq_quote_response';

/**
 * 🔴 OWNER DECISION 137 §9 — EVERY REGISTERED OFFICE STARTS ON THE DEFAULT DURATIONS.
 *
 * «كل مكتب جديد يبدأ على قيم افتراضية نضعها نحن … القيم الافتراضية تنزل في كل مكتب يُسجَّل، لا في
 * مكتب التجربة وحده كما اليوم.» Module 2 missed it, and module 5 then wrote ONE row at
 * registration — so a new office could raise a request for quotes and was refused
 * `SLA_POLICY_NOT_IN_FORCE` on its first complaint or data-subject request (measured
 * 24 December; the owner's answer ج).
 *
 * ⛔ AND A DEFAULT IS NEVER MARKED LEGAL — «القيمة الافتراضية ليست قانوناً، ولا تُوسَم
 * «قانونية»». Twelve baseline rows are classified `REGULATORY`, each citing a `PRIV-STD-*`
 * section: that is the DEMO office's own privacy standard, not a law and not a document a newly
 * registered office has adopted. So a row written for a registered office carries
 * `INTERNAL_POLICY` and NO citation, and is the office's to change under `sla.policy.update`
 * alone. The figure, the unit, the calendar and the escalation ladder are the baseline's,
 * unchanged.
 *
 * ⚠️ THE SEEDED OFFICE'S ROWS ARE NOT TOUCHED BY THIS — «never change a row an office already
 * has». `packages/db/prisma/seed.ts` keeps writing the baseline as it always has.
 *
 * `calendarOwner` follows the seed's own rule, restated here because it has no column default.
 */
export const OFFICE_DEFAULT_DESCRIPTION =
  'A default set by the system (owner decision 137 §9). Not a legal requirement: the office may change it to suit its work, or leave it.';

export function officeDefaultDurationRows() {
  return buildSlaPolicySeed(SLA_REGISTRY, SLA_POLICY_SOURCES).map((row) => ({
    policyCode: row.policyCode,
    policyName: row.policyName,
    processType: row.processType,
    // The baseline's own description of those twelve says «statutory» and cites the section;
    // repeating it on a default would mark it legal in prose while unmarking it in the column.
    description:
      row.sourceType === 'REGULATORY'
        ? OFFICE_DEFAULT_DESCRIPTION
        : row.description,
    durationValue: row.durationValue,
    durationUnit: row.durationUnit,
    calendarType: row.calendarType,
    calendarOwner:
      row.processType === RFQ_QUOTE_RESPONSE_WORKFLOW
        ? ('COUNTERPARTY' as const)
        : row.calendarType === 'CONTINUOUS_24_7'
          ? ('CALENDAR_DAYS' as const)
          : ('OFFICE' as const),
    sourceType: (row.sourceType === 'REGULATORY'
      ? 'INTERNAL_POLICY'
      : row.sourceType) as SlaSourceType,
    /*
     * ⛔ NO CITATION ON ANY DEFAULT, not only on the twelve. Found by `from-empty.sh`, whose
     * migration assertion refused three rows: the baseline's OPERATIONAL rows cite this
     * repository's own planning papers («backlog Part C #71», the scope document), which are the
     * engineer's source for a starting figure and not an office's source for anything. A default
     * says what it is in its description and cites nobody.
     */
    sourceReference: null,
    sourceDocument: null,
    sourceSection: null,
    status: 'ACTIVE' as const,
    escalations: row.escalations,
  }));
}
