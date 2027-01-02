// 🔴 «دفتر الإقرارات» — OWNER DECISION 126 element 8's register, read for inspection.
//
// ⚠️ HAND-COPIED OVER AN HTTP RESPONSE, AND TYPESCRIPT CANNOT CHECK IT. When `DeclaredAct` changes
// in `packages/db`, this file changes in the SAME commit.
//
// ⛔ THERE IS NO WRITE HERE, AND THERE CANNOT BE ONE. A declared act is written by the WINDOW that
// warned the employee, from `declared-act.config.ts`'s own constants — and element 7 makes the row
// append-only by two BEFORE triggers, under every permission. A reader checking whether the
// register can be edited should be able to answer from this file's exports.

import { apiGet } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

/**
 * The seven sites decision 126 names.
 *
 * 🔴 A CLOSED UNION, AND IT IS HAND-COPIED FROM `schema.prisma` — SO `tsc` CANNOT CHECK IT.
 *
 * The first version of this file wrote `MANAGER_ALSO_HOLDS_DATA_PROTECTION`. The real member is
 * `OFFICE_MANAGER_HOLDS_DATA_PROTECTION`, and **nothing would have failed**: the union would have
 * been internally consistent, `DECLARED_ACT_SITE_KEY` would have been a valid total `Record` over
 * it, and the register would simply have rendered the raw code in the «الإجراء» column for that
 * one site — the exact defect the total `Record` exists to prevent, arriving through the one door
 * it cannot watch.
 *
 * ⚠️ THE SAME CLASS AS MESSAGE 65 §5's INVENTED PERMISSION CODE, where `holdsAny` was simply false
 * for a code nobody held and the control never appeared: a missing control, no error, nothing in a
 * log. Found here the same way — by reading the schema instead of trusting the memory of it.
 *
 * ⟶ `declared-act-site-parity.test.ts` reads `schema.prisma` as TEXT and asserts this union and
 *   the enum are equal IN BOTH DIRECTIONS, because `apps/web` cannot import `packages/db`'s
 *   generated types at all. The `domain-refusal-codes.test.ts` pattern, for the same reason.
 */
export type DeclaredActSite =
  | 'ARTICLE_15_D_FEWER_THAN_THREE_INSURERS'
  | 'ARTICLE_19_A_3_UNPAID_PREMIUM_AS_DEBT'
  | 'ARTICLE_16_Y_8_PROHIBITED_PREMIUM_COLLECTION'
  | 'ARTICLE_16_Y_7_FEE_AND_COMMISSION'
  | 'PRACTISING_AFTER_AUTHORISATION_WITHDRAWN'
  | 'STAFF_BELOW_MINIMUM_AT_ISSUANCE'
  | 'OFFICE_MANAGER_HOLDS_DATA_PROTECTION'
  | 'ONE_PERSON_FOR_LIFE_AND_GENERAL';

export interface DeclaredActRow {
  id: string;
  site: DeclaredActSite;
  /** As CITED, e.g. `15/d`. The report groups by this, which is why it is stable. */
  articleRef: string;
  /**
   * The article text and the acknowledgement AS THEY WERE DISPLAYED — element 4, and the reason
   * they are columns rather than a foreign key: the text may change, and the record testifies to
   * what the employee SAW.
   */
  articleTextShown: string;
  acknowledgementTextShown: string;
  /** Element 6 — the regulatory responsibility, written out as a sentence. */
  responsibilitySentence: string;
  /** Element 2 — why. The adviser asked for the verbatim text, never «نعم». */
  reason: string;
  permissionCode: string;
  entity: string;
  entityId: string;
  /** The adviser's hardening — the business event, so an inspector can tie the act to it. */
  transactionRef: string;
  actorUserId: string;
  /** The name AS IT STOOD. A record of a decision that can only name a uuid is unreadable. */
  actorNameShown: string;
  actedAt: string;
  /** NULL when a request genuinely arrived without a resolvable one (a scheduler, a console). */
  networkAddress: string | null;
}

export interface DeclaredActRegister {
  rows: DeclaredActRow[];
  /**
   * UNBOUNDED, unlike `rows`.
   *
   * ⚠️ That pairing is the point: the page is capped and this is not, so an inspector is told the
   * true total and shown a page of it. A trimmed list with no total reads as the whole register,
   * which on an inspection record is the quietest possible way to be wrong.
   */
  total: number;
  /**
   * The articles this office has ACTUALLY declared under — the filter's options.
   *
   * ⛔ Not the seven sites. A filter offering all seven when the office has declared under one
   * teaches an inspector that six of its options return nothing, which is decision 170 ruling 3's
   * shape: a picker shows what the screen can answer for.
   */
  articlesDeclared: string[];
  /**
   * 🔴 OWNER DECISION 173 ROW 21 — the SECOND figure of «{العدد} إقراراً على {العدد} إجراء.»
   *
   * How many distinct ACTS the declarations in this period attach to. One act can need more than
   * one declaration, so this is at most `total` and is usually less — which is the information her
   * sentence carries and a single count cannot.
   *
   * ⚠️ IT TRAVELS WITH THE PAGE and is computed from the page's OWN four filters, server-side. ⛔
   * Not a second endpoint: two reads are two periods, and the one on the screen would be the wrong
   * one. See `DeclaredActRepository.countDistinctActs` for which of three readings of «إجراء» this
   * is, and why the other two were refused.
   */
  distinctActs: number;
  /** Decision 139/2 — exemptions «at the customer's request» that no message proves yet. */
  exemptionsWithoutEvidence?: {
    rfqId: string;
    requestNumber: string;
    recordedAt: string;
  }[];
}

export interface DeclaredActRegisterFilter {
  /** Inclusive calendar days. The server turns `to` into an exclusive instant. */
  from?: string;
  to?: string;
  /** ⚠️ A USER id, never an Employee id — the recorded trap that silently matches nothing. */
  actorUserId?: string;
  articleRef?: string;
  page?: number;
}

export function readDeclaredActRegister(
  filter: DeclaredActRegisterFilter = {},
): Promise<DeclaredActRegister> {
  const q = new URLSearchParams();
  if (filter.from) q.set('from', filter.from);
  if (filter.to) q.set('to', filter.to);
  if (filter.actorUserId) q.set('actorUserId', filter.actorUserId);
  if (filter.articleRef) q.set('articleRef', filter.articleRef);
  if (filter.page !== undefined) q.set('page', String(filter.page));
  const query = q.toString();
  return apiGet(`/declared-acts${query === '' ? '' : `?${query}`}`);
}

/**
 * WHAT WAS DONE, AS A WORD — the «الإجراء» column of decision 173 row 15.
 *
 * ⛔ A TOTAL `Record`, so a site added to the api without a word here is a COMPILE error rather
 * than `ARTICLE_15_D_FEWER_THAN_THREE_INSURERS` on an inspector's screen — the thing the design
 * system's content rules forbid in as many words, and the defect message 65 §4 shipped once.
 * The fifth time that mechanism has been used to catch a missing word before a reader could.
 */
export const DECLARED_ACT_SITE_KEY: Record<DeclaredActSite, TranslationKey> = {
  ARTICLE_15_D_FEWER_THAN_THREE_INSURERS: 'declaredActSiteArticle15D',
  ARTICLE_19_A_3_UNPAID_PREMIUM_AS_DEBT: 'declaredActSiteArticle19A3',
  ARTICLE_16_Y_8_PROHIBITED_PREMIUM_COLLECTION: 'declaredActSiteArticle16Y8',
  ARTICLE_16_Y_7_FEE_AND_COMMISSION: 'm9cSite16Y7',
  PRACTISING_AFTER_AUTHORISATION_WITHDRAWN:
    'declaredActSitePractisingAfterWithdrawn',
  STAFF_BELOW_MINIMUM_AT_ISSUANCE: 'declaredActSiteStaffBelowMinimum',
  OFFICE_MANAGER_HOLDS_DATA_PROTECTION: 'declaredActSiteManagerIsDpo',
  ONE_PERSON_FOR_LIFE_AND_GENERAL: 'declaredActSiteOnePersonLifeAndGeneral',
};
