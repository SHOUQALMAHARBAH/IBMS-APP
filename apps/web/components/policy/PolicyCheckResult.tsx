'use client';

import { Table, Td, Th, Tr } from '../ui';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  checkResultRows,
  type CheckResultRow,
} from '../../lib/policy/policy-check-form';
import {
  checkGroupHeadingStyle,
  checkOutcomeStyle,
  checkGroupStyle,
  checkResultDiffCellStyle,
  checkResultMatchCellStyle,
  checkResultNoneStyle,
} from './policy-check.styles';

/*
 * THE POLICY CHECK'S RESULT, LINE BY LINE — message 60 §1 item 2.
 *
 * The screen used to say the whole check in one word. «يوجد اختلاف» told a reader a difference
 * existed and the only detail beside it was `PolicyChecking.discrepancyDetail` — a semicolon-joined
 * English prose blob assembled on the server for the professional-indemnity risk register, printed
 * verbatim on an Arabic screen:
 *
 *     limits.liability: requested 500000, issued (none); limits.الإجمالي السنوي: requested (none),
 *     issued 126968.000; sumsInsured.total: requested 515486.000, issued (none); ...
 *
 * That is a real row on the owner's database. The per-item verdict it was assembled FROM has
 * reached the wire since Process 20 shipped — `PolicyChecking.checklistResult`, sent as
 * `checking.checklist` — and nothing on any screen read it.
 *
 * ⛔ NO COMPARISON IS RE-DONE HERE. `match` is the server's own verdict per row. `diffCoverage`
 * compares money at fils precision (`"5000000"` equals `"5000000.000"`) and descriptors case- and
 * whitespace-insensitively; a screen that re-ran that in JavaScript would eventually print a
 * verdict disagreeing with the record a regulator reads.
 *
 * ✅ AND THE MATCHING ROW'S WORD IS «مطابق» NOW — OWNER DECISION 174 RULING 1, WHICH CLOSED THE
 * EMPTY CELL MESSAGE 60 REPORTED. That cell was reported rather than filled, with all three nearest
 * shipping candidates named and the reason each failed: `policyQcVerified` «مُتحقَّق منها» is
 * feminine and agrees with «الوثيقة» rather than with a بند; `smConfirmMatch`'s «المطابقة» is the
 * screening sense and its English half slices to a lower-case "match"; and `customerPickerNoMatches`
 * «لا يوجد عميل مطابق لما أدخلته.» carries «مطابق» inside a sentence whose English half is the VERB
 * "matches", with no noun-phrase label to pair with.
 *
 * Her ruling names that third one and authorises the slice: «‫«مطابق» شغّالة داخل
 * `customerPickerNoMatches`؛ استعمالها وحدها تسمية صادقت عليها الإدارة». ⟶ So the Arabic is SLICED
 * from that shipping sentence and re-sliced byte-for-byte at test time, and the ENGLISH half is
 * written fresh ("Matches") rather than taken from the verb — her ruling gives the Arabic, and
 * decision 172's own engineer note is the standing rule that English halves are the engineer's.
 *
 * ⛔ `policyQcRowDiffers` IS UNCHANGED, which her ruling says in as many words. A differing row is
 * still what is MARKED; what changed is that an agreeing row now says so instead of saying nothing.
 */

/** The four dimensions, in the order `diffCoverage` reports them, each with its own shipped word. */
const GROUPS = [
  { group: 'limits', labelKey: 'policyQcGroupLimits' },
  { group: 'sumsInsured', labelKey: 'policyQcGroupSums' },
  { group: 'namedPerils', labelKey: 'policyQcGroupPerils' },
  { group: 'extensions', labelKey: 'policyQcGroupExtensions' },
] as const;

function ValueCell({ value }: { value: string | null }) {
  /*
   * `null` is "this side said nothing about this item", which is a different fact from a zero and
   * from a blank. A BARE em-dash, which is this codebase's own absence marker (`displayOrDash` on
   * the two performance dashboards, `CombinedDutyOnRecord`'s `|| '—'`).
   *
   * ⛔ NO `aria-label`. There is no shipped word for "not available" to put in one — and an
   * `aria-label` REPLACES the accessible name rather than adding to it, which is the defect
   * recorded at `dashboards/claims/page.tsx:162` and `incidents/page.tsx:355`: the sighted reader
   * and the screen-reader user are then told two different things and only one of them can check.
   * The row's own item cell and the two column headings are what give this cell its meaning.
   */
  if (value === null) {
    return <span style={checkResultNoneStyle}>—</span>;
  }
  // `<bdi>` because an Arabic item name and a Latin figure sit in one cell, and without it the
  // digits of `126968.000` reorder against the surrounding direction.
  return <bdi>{value}</bdi>;
}

export function PolicyCheckResult({
  checklist,
  discrepancyFound,
  testId,
}: {
  /** `PolicyChecking.checklist` straight off the wire — narrowed by `checkResultRows`, not here. */
  checklist: unknown;
  /**
   * 🔴 WALK FINDING C7 — WHAT THE CHECK MEANS FOR THE POLICY, ABOVE THE LINE-BY-LINE TABLE.
   *
   * The live act read this block on the policy record and found «مطابق» in every row and no
   * sentence anywhere saying what follows. ⚠️ And the sentence was already written and already
   * rendered — by `PolicySection`, on the OPPORTUNITY screen, which is the very screen message
   * 60 §1 item 2 moved this table away from because «the one reader of this form was the one
   * reader who could never see its answer». The table came across; the sentence did not.
   *
   * ⛔ Not a new word: `policyQcResultLabel` + `policyQcDiscrepancyBlocked` / `policyQcVerified`
   * are the two shipped outcomes, used here exactly as that screen uses them.
   *
   * ⚠️ OPTIONAL, so the opportunity screen — which draws the sentence itself, above this
   * component — does not draw it twice.
   */
  discrepancyFound?: boolean;
  testId: string;
}) {
  const { t } = useLanguage();
  const rows = checkResultRows(checklist);
  if (rows.length === 0) return null;

  const byGroup = (group: CheckResultRow['group']): CheckResultRow[] =>
    rows.filter((row) => row.group === group);

  return (
    <div data-testid={testId}>
      {discrepancyFound === undefined ? null : (
        <p style={checkOutcomeStyle}>
          {t('policyQcResultLabel')}{' '}
          {discrepancyFound
            ? t('policyQcDiscrepancyBlocked')
            : t('policyQcVerified')}
        </p>
      )}
      {GROUPS.map(({ group, labelKey }) => {
        const groupRows = byGroup(group);
        // A dimension with no items is not rendered at all. `namedPerils` and `extensions` are
        // empty on 62 of 62 schedules on dev, so an always-present heading over an empty table
        // would be the common case and would read as a load that failed.
        if (groupRows.length === 0) return null;
        return (
          <div key={group} style={checkGroupStyle}>
            <p style={checkGroupHeadingStyle}>{t(labelKey)}</p>
            <Table data-check-group={group}>
              <thead>
                <Tr>
                  <Th>{t(labelKey)}</Th>
                  <Th>{t('policyQcColRequested')}</Th>
                  <Th>{t('policyQcColIssued')}</Th>
                  <Th>{t('policyQcResultLabel')}</Th>
                </Tr>
              </thead>
              <tbody>
                {groupRows.map((row) => (
                  <Tr
                    key={`${row.group}:${row.item}`}
                    data-check-item={row.item}
                  >
                    <Td>
                      <bdi>{row.item}</bdi>
                    </Td>
                    <Td>
                      <ValueCell value={row.requested} />
                    </Td>
                    <Td>
                      <ValueCell value={row.issued} />
                    </Td>
                    <Td>
                      {row.match ? (
                        <span
                          style={checkResultMatchCellStyle}
                          data-check-matches="true"
                        >
                          {t('policyQcRowMatches')}
                        </span>
                      ) : (
                        <span
                          style={checkResultDiffCellStyle}
                          data-check-differs="true"
                        >
                          {t('policyQcRowDiffers')}
                        </span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
        );
      })}
    </div>
  );
}
