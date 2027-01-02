import type { Language, TranslationKey } from '../i18n/translations';
import { permissionDisplayName } from './permission-names';
import type { DutySegregationReadiness } from './role-admin-api';

/*
 * 🔴 OWNER DECISION 163 RULING 4 — THE TWO ROWS OF THE DUAL-CONTROL TABLE THAT READ ALIKE.
 *
 * `NeedsAssessment` has TWO maker/checker pairs — reviewer and approver — and both are gated by
 * `needs-assessment.approve`, so `/settings/roles`'s table showed «يعتمد تقييم حاجات العميل» on
 * two rows with nothing to tell them apart. Decision 157 ruling 11 recorded that as a defect the
 * owner accepted at the time («عيب معلوم قبلته الإدارة»); she has now ruled it:
 *
 *     «يعتمد تقييم حاجات العميل (راجعه)»   and   «يعتمد تقييم حاجات العميل (اعتمده)»
 *
 * ⛔ AND THE TWO WORDS ARE NOT COMPOSED. Her ruling says «الكلمتان موجودتان بصفحة التقييم», and
 * they are: `nadReviewedBy` («راجعه») and `nadApprovedBy` («اعتمده») are the labels
 * `/needs-assessments/[id]` already shows beside the two people. The format
 * `dutySegPermissionQualified` carries a parenthesis and two placeholders and no word of its own.
 *
 * ⛔ AND NEVER BY SPLITTING `pairLabel`: that is prose, decision 157 ruling 11 took it off this
 * table for being programmatic, and a screen parsing it breaks the day somebody rewords it.
 *
 * ⛔ AND THE REGISTRY IS NOT DE-DUPLICATED. They are different acts with different escape
 * columns; collapsing them would let a declared combined REVIEW excuse a self-APPROVAL. What
 * changed is the DISPLAY.
 *
 * ## 🔴 THE KEY IS THE CONSTRAINT NOW, NOT THE CHECKER FIELD — OWNER DECISION 193 RULING 1
 *
 * It was `checkerField`, under the reasoning that *«the field is the one thing they differ by,
 * and it is the pair's identity in the registry»*. That was TRUE of two pairs and false the
 * moment there were three: ruling 1's reviewer/approver pair carries `approvedByUserId` as its
 * checker field — the SAME field as the capturer/approver pair — so two rows collided again,
 * both reading «يعتمد تقييم حاجات العميل (اعتمده)», and `duty-segregation-rows.test.ts` caught
 * it by name.
 *
 * ⟶ `dbCheckConstraint` is the pair's real identity: one constraint per pair, one escape column
 * per constraint, which `maker-checker-pairs.config.ts` calls load-bearing by name. A field can
 * be shared; a constraint cannot.
 *
 * ⚠️ AND THE THIRD WORD IS THE OWNER'S, GIVEN 6 DECEMBER 2026 — «(اعتمد مراجعته)», recorded in
 * `docs/owner-words-message-68.md` with the question she was asked. ⛔ NOT «(راجعه واعتمده)»,
 * which was offered and rejected: that is two shipped words joined, and decision 125's rule is
 * that a third word is not made out of two shipped ones. Hers names what distinguishes the row —
 * approving one's OWN review — rather than listing the halves.
 */
const PAIR_QUALIFIER: Record<string, TranslationKey> = {
  NeedsAssessment_reviewer_maker_checker_distinct: 'nadReviewedBy',
  NeedsAssessment_approver_maker_checker_distinct: 'nadApprovedBy',
  NeedsAssessment_reviewer_approver_maker_checker_distinct:
    'dutySegQualifierApprovedOwnReview',
  PolicyChecking_maker_checker_distinct: 'c2BiQualIssued',
  BroughtInPolicyRequest_maker_checker_distinct: 'c2BiQualFile',
};

type DutyRow = Pick<
  DutySegregationReadiness,
  'checkerPermission' | 'checkerField' | 'constraint'
>;

/**
 * The qualifier key for one row IN THE CONTEXT OF THE WHOLE TABLE, or `null` where the row needs
 * none.
 *
 * 🔴 AND THE SECOND ARGUMENT IS NOT A CONVENIENCE — `duty-segregation-rows.test.ts` CAUGHT ITS
 * ABSENCE. The first version keyed on the checker field alone, and `kyc.approve` also writes
 * `approvedByUserId`: its row would have read «… (اعتمده)» while being the only row with that
 * name, which is noise on a table a reader scans. ⟶ A qualifier exists to tell two rows apart,
 * so whether a row gets one is a property of the TABLE and never of the row by itself.
 */
export function dutyRowQualifierKey(
  row: DutyRow,
  rows: readonly DutyRow[],
): TranslationKey | null {
  const sharesName = rows.some(
    (other) =>
      other.checkerPermission === row.checkerPermission &&
      other.constraint !== row.constraint,
  );
  if (!sharesName) return null;
  return row.constraint === null
    ? null
    : (PAIR_QUALIFIER[row.constraint] ?? null);
}

/**
 * The name the dual-control table shows for one row — the permission's ratified name, qualified
 * where two rows would otherwise read alike.
 *
 * English keeps the CODE (decision 127: no English name is ruled) and is qualified the same way,
 * because the duplication is a property of the ROWS rather than of the Arabic.
 */
export function dutyRowName(
  row: DutyRow,
  rows: readonly DutyRow[],
  language: Language,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  const name = permissionDisplayName(row.checkerPermission, language);
  const key = dutyRowQualifierKey(row, rows);
  if (!key) return name;
  return t('dutySegPermissionQualified', { name, qualifier: t(key) });
}
