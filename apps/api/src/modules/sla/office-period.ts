import type { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { computePolicyDueAt } from './sla-status.config';

/**
 * The day one of the office's own periods ends, counted from a day that may be long past: the row in force
 * TODAY is what the office works by. Null where the office has no row, and the screen then shows no date.
 */
export async function officePeriodEnd(
  policies: SlaPolicyRepository,
  processType: string,
  from: Date,
): Promise<Date | null> {
  const policy = await policies.findActiveFor(processType, null);
  return policy ? computePolicyDueAt(policy, from, new Set()) : null;
}
