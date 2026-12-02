import { LeadStatus } from '@ibms/db';
import { PIPELINE_PAGE_SIZE } from '../../common/pagination';

export { emptyStringToUndefined } from '../../common/dto.util';

/** Every acquisition source named in the Lead model comment
 * (packages/db/prisma/schema.prisma, Process 1 — Lead Management):
 * "referrals, website, social media, campaigns, tenders, corporate/bank
 * partnerships, strategic partners, ex-customers, renewal opportunities." */
export const LEAD_SOURCES = [
  'referral',
  'website',
  'social_media',
  'campaign',
  'tender',
  'bank_partner',
  'strategic_partner',
  'ex_customer',
  'renewal',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

/**
 * THE PIPELINE'S OPEN STAGES, DERIVED FROM THE TRANSITION MAP RATHER THAN WRITTEN OUT.
 *
 * Owner decision 166: the terminal stages (converted, excluded) are reachable only from the
 * strip and are never mixed into the open list. What makes a stage terminal is that nothing
 * follows it — which `WORKFLOW_TRANSITIONS.Lead` already says, as an empty array.
 *
 * ⛔ A HAND-WRITTEN LIST HERE WOULD BE MESSAGE 57 §31's `OPEN_INVOICE_STATUSES` DEFECT AGAIN:
 * literals standing in for «all but these», where a status added later is silently treated as
 * closed and its rows vanish from the screen a reader works all day.
 *
 * ⚠️ It is NOT imported from `workflow-transitions.config.ts` here, because that module is the
 * workflow module's and this is a DTO-level constant the controller validates against. The
 * import would be a module cycle. `lead.service.spec.ts` asserts the two agree, which is the
 * check that matters — a copy nobody compares is the thing the rule is about.
 */
export const LEAD_TERMINAL_STATUSES = [
  LeadStatus.CONVERTED_TO_PROSPECT,
  LeadStatus.DISQUALIFIED,
] as const;

export const LEAD_OPEN_STATUSES = Object.values(LeadStatus).filter(
  (s) => !(LEAD_TERMINAL_STATUSES as readonly LeadStatus[]).includes(s),
);

/**
 * The stage key for «كل المفتوحين» — the strip's first stage and the list's default.
 *
 * A CONSTANT shared with the web's `PIPELINE_ALL_OPEN`, because it is a value on the wire: the
 * query string carries it and the server has to recognise it. Two spellings would make the
 * default stage silently fall through to «no filter», which shows terminal rows in the open list.
 */
export const LEAD_STAGE_ALL_OPEN = 'ALL_OPEN';

/**
 * One page of the pipeline table — owner message 66 §2.2, «25 per page».
 *
 * ⛔ Not `DEFAULT_PAGE_SIZE` (50): that figure was chosen in `common/pagination.ts` to fill a
 * table on a laptop for the five unbounded lists, and the pipeline's rows are taller (a stage
 * badge, a day count and a row action). The server still clamps against `MAX_PAGE_SIZE`.
 */
export const LEAD_PIPELINE_PAGE_SIZE = PIPELINE_PAGE_SIZE;
