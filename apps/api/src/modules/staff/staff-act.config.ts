import type { LicenceGatedAct } from '../compliance-risk/license-gate.service';
import { ARTICLE_15_D } from '../compliance-risk/declared-act.config';
import { ARTICLE_22_D, ARTICLE_3_A_1 } from './fitness-ladder.config';

/**
 * MODULE 16 items 6 and 10 — the two declarations of this module (decision 126 and the correction
 * of 10 November: the act goes on, declared; the system never closes an office).
 *
 * The article's text is the instrument's own (`fitness-ladder.config.ts`, sliced); the
 * acknowledgement and the responsibility sentence are the ONE pair already in force for a
 * declared act — they name no article, so they are reused and never written twice.
 */

/** The six acts the licence gate already knows, as the window and the register name them. */
export const STAFF_ACTS = {
  PLACE_POLICY: 'إصدار وثيقة جديدة',
  RENEW_POLICY: 'تجديد وثيقة',
  REQUEST_QUOTES: 'طلب عروض أسعار من شركات التأمين',
  ISSUE_RECOMMENDATION: 'إرسال توصية إلى العميل',
  INCREASE_COVER: 'ملحق يزيد التغطية',
  ISSUE_CERTIFICATE: 'إصدار شهادة تأمين',
} as const satisfies Record<LicenceGatedAct, string>;

export type StaffAct = keyof typeof STAFF_ACTS;

/** Two acts begin on one of two records: a request on its opportunity or on itself, a cover-raising
 *  endorsement on its policy or on itself. */
export const STAFF_ACT_ENTITIES: Record<StaffAct, readonly string[]> = {
  PLACE_POLICY: ['Opportunity'],
  RENEW_POLICY: ['RenewalCase'],
  REQUEST_QUOTES: ['Opportunity', 'RFQ'],
  ISSUE_RECOMMENDATION: ['Recommendation'],
  INCREASE_COVER: ['Policy', 'Endorsement'],
  ISSUE_CERTIFICATE: ['Policy'],
};

/** What a caller of the licence gate says about the act, so a declaration has a record. */
export interface StaffActSubject {
  entity: string;
  entityId: string;
  actorUserId: string;
}

/** One declaration covers the act it was made for, tried again within this many minutes. */
export const STAFF_DECLARATION_FRESH_MINUTES = 5;

/** What the window and the register add once the longest term of 22/ج has passed (decision 141/3). */
export const AFTER_THE_TERM = 'بعد انقضاء المهلة';

export const ARTICLE_22_D_ACT = {
  site: 'STAFF_BELOW_MINIMUM_AT_ISSUANCE',
  articleRef: '22/د',
  articleText: ARTICLE_22_D,
  acknowledgementText: ARTICLE_15_D.acknowledgementText,
  responsibilitySentence: ARTICLE_15_D.responsibilitySentence,
  permissionCode: 'declared-act.staff-vacancy.declare',
} as const;

export const ARTICLE_3_A_1_ACT = {
  site: 'ONE_PERSON_FOR_LIFE_AND_GENERAL',
  articleRef: '3/أ/1',
  articleText: ARTICLE_3_A_1,
  acknowledgementText: ARTICLE_15_D.acknowledgementText,
  responsibilitySentence: ARTICLE_15_D.responsibilitySentence,
  permissionCode: 'declared-act.two-types.declare',
} as const;
