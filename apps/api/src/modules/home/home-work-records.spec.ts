import { describe, expect, it } from 'vitest';

import { HOME_WORK_KINDS, HOME_WORK_SOURCES } from './home.config';
import {
  HOME_WORK_RECORD_LIMIT,
  KINDS_WITH_RECORDS,
  NO_RECORDS_YET,
} from './home-work-records.config';

/**
 * 🔴 WALK 2 ROWS 25 AND 35 — A ROW'S PRESS OPENS WHAT THE ROW COUNTED.
 *
 *   > «بنود الرئيسية تفتح القائمة كلها لا المعدود: «١ فرصة تنتظر» تفتح ٢٠ فرصة»
 *   > «١٨٢ عميلاً نشطاً بلا موافقة ← سجِّل الموافقة» تفتح قائمة **كل** العملاء (٢٥٧) بلا ترشيح،
 *   >  وهذا الدور لا يستطيع تسجيل موافقة أصلاً»
 */

describe('every work row can open its own records', () => {
  it('🔴 every kind is either listable or declared as not, in both directions', () => {
    /*
     * ⛔ THE NON-VACUITY FLOOR AND THE REVERSE CHECK IN ONE. A seventeenth source shipping with a
     * press that opens nothing is exactly what this asserts cannot happen — and a declaration for
     * a kind that no longer exists is the stale-declaration shape this repository keeps catching.
     */
    expect(HOME_WORK_KINDS.length).toBeGreaterThan(10);

    const declared = new Set<string>([
      ...KINDS_WITH_RECORDS,
      ...Object.keys(NO_RECORDS_YET),
    ]);
    expect([...declared].sort()).toEqual([...HOME_WORK_KINDS].sort());

    // ⛔ And never both: a kind cannot be listable and declared unlistable.
    for (const kind of KINDS_WITH_RECORDS) {
      expect(NO_RECORDS_YET[kind]).toBeUndefined();
    }
  });

  it('⚠️ caps the list, so a row of 182 does not send 182 records to a home screen', () => {
    expect(HOME_WORK_RECORD_LIMIT).toBeGreaterThan(0);
    expect(HOME_WORK_RECORD_LIMIT).toBeLessThanOrEqual(50);
  });
});

describe('a row appears only for a reader who can act on it', () => {
  /**
   * 🔴 WALK 2 ROW 25's SECOND HALF — «وهذا الدور لا يستطيع تسجيل موافقة أصلاً (لا تبويب موافقات
   * عنده). يخالف البند ٦».
   *
   * The compliance officer was told «سجِّل الموافقة» and does not hold `consent.manage` — measured
   * in message 77 item 25, where the same gap made two live consent acts fail against the product
   * being RIGHT. ⛔ A narrowing and never a grant.
   */
  it('🔴 the consent row names the code that records a consent', () => {
    const consent = HOME_WORK_SOURCES.find(
      (s) => s.kind === 'customer_missing_consent',
    );
    expect(consent).toBeDefined();
    expect(consent?.actPermission).toBe('consent.manage');
    /*
     * ⚠️ AND THE READ CODE IS UNCHANGED. The warning travels with the customer file for every
     * reader of it, which is `home.config.ts`'s own measured reason — both are true at once.
     */
    expect(consent?.permission).toEqual(['customer.360-view.read']);
  });

  it('⛔ no source names an act code it already requires to read', () => {
    /*
     * A declaration repeating the read code teaches the next reader that the two are the same
     * question. Where they ARE the same — a holder of `complaint.log` may log one — the field is
     * ABSENT rather than repeated.
     */
    for (const source of HOME_WORK_SOURCES) {
      if (source.actPermission === undefined) continue;
      expect(
        source.permission,
        `${source.kind} repeats its read code as its act code`,
      ).not.toContain(source.actPermission);
    }
  });

  it('⚠️ and only the measured one carries it today', () => {
    /*
     * The floor that keeps the row above honest: if a later batch adds `actPermission` to five
     * more sources, this fails and the author has to say so rather than narrowing five home
     * screens silently.
     */
    const withAct = HOME_WORK_SOURCES.filter(
      (s) => s.actPermission !== undefined,
    ).map((s) => s.kind);
    expect(withAct).toEqual(['customer_missing_consent']);
  });
});
