/**
 * OWNER DECISION 137, rules 5 and أ — which link of a duration's chain a matter goes by.
 *
 * «القديم مع القديم والجديد مع الجديد»: the one in force when it began. The database answers the same
 * question for its own functions in `sla_policy_on`.
 */
export interface DurationLink {
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'SUPERSEDED';
  workflowState: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
}

const HOUR_MS = 3_600_000;

/**
 * A matter dated by a day and no hour began on that whole day, so it is asked at the end of the
 * office's day (Amman), and never later than now.
 */
export function momentBegan(at: Date, now: Date): Date {
  if (at.getTime() % (24 * HOUR_MS) !== 0) return at;
  const endOfDay = new Date(at.getTime() + 21 * HOUR_MS - 1);
  return at > now ? at : endOfDay < now ? endOfDay : now;
}

/**
 * Among the links that had not ended yet, the one that ended first. What is older than the chain goes
 * by its first link, which stands «منذ البداية».
 */
export function linkOn<T extends DurationLink>(
  links: readonly T[],
  at: Date,
  now: Date,
): T | null {
  const moment = momentBegan(at, now);
  const horizon = moment > now ? moment : now;
  const end = (l: T) => l.effectiveTo?.getTime() ?? Infinity;
  const standing = links
    .filter(
      (l) =>
        (l.status === 'ACTIVE' ||
          (l.status !== 'DRAFT' && l.effectiveTo !== null)) &&
        l.effectiveFrom <= horizon &&
        end(l) > moment.getTime(),
    )
    .sort(
      (a, b) =>
        (end(a) === end(b) ? 0 : end(a) - end(b)) ||
        a.effectiveFrom.getTime() - b.effectiveFrom.getTime(),
    );
  return standing[0] ?? null;
}
