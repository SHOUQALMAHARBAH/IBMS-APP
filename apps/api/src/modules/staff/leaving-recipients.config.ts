import type { LeavingItemRef } from '../../repositories/employee-leaving.repository';

/**
 * OWNER DECISION 239 (question 19) — four kinds of a leaver's work each need a permission of their
 * own, so each goes to a colleague who holds it: «لكل نوع مستلم يحمل صلاحيته».
 *
 * The code is the one that WORKS the record, not the one that reads its list.
 */
export const LEAVING_KIND_CODE = {
  screeningCases: 'sanctions.screen',
  dataSubjectRequests: 'dsr.handle',
  calendarItems: 'compliance-calendar.manage',
  accessReviews: 'access-recertification.review',
} as const;

export type CodedWorkKind = keyof typeof LEAVING_KIND_CODE;

export const CODED_WORK_KINDS = Object.keys(
  LEAVING_KIND_CODE,
) as CodedWorkKind[];

export interface LeavingPerson {
  id: string;
  fullName: string;
}

export interface CodedWork {
  kind: CodedWorkKind;
  items: LeavingItemRef[];
  /** Who may take at least one of them. */
  recipients: LeavingPerson[];
  /** Why the kind stays in his name; null when somebody may take it. */
  staysBecause: 'NOBODY_HOLDS_IT' | 'ONLY_THE_PERSON_REVIEWED' | null;
}

/** Nobody reviews his own access, so an access review never goes to the person it is about. */
export function mayTake(item: LeavingItemRef, userId: string): boolean {
  return item.aboutUserId !== userId;
}

export function codedWork(
  kind: CodedWorkKind,
  items: LeavingItemRef[],
  holders: readonly LeavingPerson[],
): CodedWork {
  const recipients = holders.filter((h) => items.some((i) => mayTake(i, h.id)));
  return {
    kind,
    items,
    recipients,
    staysBecause:
      items.length === 0 || recipients.length > 0
        ? null
        : holders.length === 0
          ? 'NOBODY_HOLDS_IT'
          : 'ONLY_THE_PERSON_REVIEWED',
  };
}

/** How many of a kind somebody may take today. What nobody may take does not hold his account open. */
export function movable(work: CodedWork): number {
  return work.items.filter((i) => work.recipients.some((r) => mayTake(i, r.id)))
    .length;
}
