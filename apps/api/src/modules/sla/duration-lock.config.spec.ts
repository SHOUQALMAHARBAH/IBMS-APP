import { describe, expect, it } from 'vitest';

import { durationLockOf } from './duration-lock.config';
import { SLA_POLICY_SOURCES } from './sla-policy-source.config';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * WHICH DURATIONS AN OFFICE MAY CHANGE — OWNER DECISION 137, message 73 row 15
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * Her ruling: a duration whose source cites a legal ARTICLE is read-only; one resting on our own
 * standard is the office's to set.
 */

describe('a duration is locked by an ARTICLE, not by a classification', () => {
  it('locks a figure a statute article states', () => {
    expect(
      durationLockOf({
        sourceDocument: 'PDPL No. 24/2023',
        sourceSection: 'art. 15/d',
        sourceReference: 'Data subject request turnaround',
      }),
    ).toEqual({ locked: true, article: 'art. 15/d' });
  });

  it('locks one cited in Arabic too', () => {
    const lock = durationLockOf({
      sourceDocument: 'تعليمات البنك المركزي رقم 9 لسنة 2026',
      sourceSection: 'المادة 22',
      sourceReference: null,
    });
    expect(lock.locked).toBe(true);
    expect(lock.article).toContain('22');
  });

  it('🔴 does NOT lock a figure whose citation is the office OWN standard', () => {
    /*
     * THE WHOLE POINT OF ROW 15. `PRIV-STD-01` is a document the OFFICE wrote — its privacy
     * management system — and a figure resting on one is a figure the office may change. ⛔ Locking
     * it because the row is classified REGULATORY would take a figure away from the people who
     * wrote it, which is the over-claim this measurement exists to stop.
     */
    expect(
      durationLockOf({
        sourceDocument: 'PRIV-STD-01',
        sourceSection: '§6.4 (also PRIV-SOP-05)',
        sourceReference: 'DSR — Access / Deletion (M04)',
      }),
    ).toEqual({ locked: false, article: null });
  });

  it('⚠️ does NOT lock on the INSTRUMENT alone, with no article', () => {
    /*
     * «PDPL» names a law and does not say which article requires this figure. Decision 137 locks
     * what an ARTICLE states, so a citation naming only the instrument leaves the duration the
     * office's — and the screen says so rather than implying a lock nobody can point at.
     */
    expect(
      durationLockOf({
        sourceDocument: 'PDPL',
        sourceSection: null,
        sourceReference: 'General principles',
      }),
    ).toEqual({ locked: false, article: null });
  });

  it('does not lock a citation that merely says no source was found', () => {
    /*
     * ⚠️ THE NEGATION CASE, which `sla-policy-source.config.ts`'s own header records a substring
     * matcher getting backwards on this very data set: a note reading «no independent PRIV-SOP
     * figure identified» was read as a citation and stamped the SLA regulatory.
     */
    expect(
      durationLockOf({
        sourceDocument: null,
        sourceSection: null,
        sourceReference:
          'no independent PRIV-SOP figure identified beyond the backlog',
      }).locked,
    ).toBe(false);
  });
});

describe('what the SHIPPED durations actually cite — the measurement', () => {
  const entries = Object.entries(SLA_POLICY_SOURCES);

  it('⚠️ NOT ONE shipped duration is locked today, and that is the honest state', () => {
    /*
     * 🔴 THE MEASUREMENT ROW 15 RESTS ON. Twenty entries; twelve classified REGULATORY; and NONE
     * cites a statute — every one names a `PRIV-STD-*` or `PRIV-SOP-*` section, which are the
     * office's own documents.
     *
     * ⟶ So decision 137's lock applies to nothing today. ⛔ That is a consequence rather than a
     * gap: the day somebody records a real article against a figure, it locks with no code change.
     *
     * ⚠️ AND THIS TEST IS WHAT MAKES THE SCREEN'S WORDS CHECKABLE. `/sla-policies` used to say
     * «"تنظيمي" يعني أنّ هناك نصاً قانونياً يوجبها ويُذكر مرجعه» — a legal text requires it and its
     * reference is given — for twelve rows whose reference is the office's own standard.
     */
    const locked = entries.filter(
      ([, source]) => durationLockOf(source).locked,
    );
    expect(locked.map(([name]) => name)).toEqual([]);
  });

  it('and the classification split is pinned, so a new row is noticed', () => {
    const byType: Record<string, number> = {};
    for (const [, source] of entries) {
      byType[source.sourceType] = (byType[source.sourceType] ?? 0) + 1;
    }
    /*
     * ⚠️ NON-VACUITY for the test above: «none is locked» is satisfied by an EMPTY table, so the
     * population is pinned beside it. 12 + 5 + 3 = 20.
     */
    expect(byType).toEqual({
      REGULATORY: 12,
      // 5 → 6: `rfq_quote_response` (module 5, owner decision 211 answer 5). INTERNAL_POLICY and
      // not REGULATORY on her own word — «يعدّله المكتب، ولا يُسمّى قانونياً».
      // 6 → 7: `mandate_link_expiry` (module 4), the office's own as well.
      // 7 → 8: `mandate_ending_soon` (module 7), the same.
      // 8 → 14: module 11's five waits before a deletion, and the staff alert.
      // 14 → 16: module 18's idle renewal (`renewal_idle`) and the year after which a lead who
      // never became a customer is offered for erasure (`lead_erasure_offer`, decision 242).
      // 16 → 17: `unsaved_paper` (module 8, owner decision 241/5), the office's own as well.
      // 17 → 18: `cheque_due_alert` (module 8 item 6), the same.
      // 18 → 19: `statement_link_reopening` (owner decision 251), the same.
      // 19 → 31: closing stage 1's rounds, samples, temporary permission and report, the same.
      INTERNAL_POLICY: 31,
      OPERATIONAL: 3,
    });
  });
});
