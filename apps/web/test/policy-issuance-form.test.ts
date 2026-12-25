import { describe, expect, it } from 'vitest';

import {
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  type PolicyIssuanceForm,
} from '../lib/policy/policy-issuance-form';

/**
 * 🔴 WALK 2 ROW 34 — THE ISSUANCE FORM STARTS EMPTY, AND THREE INVENTED VALUES ARE WHY.
 *
 *   > «**إصدار الوثيقة معبّأ سلفاً ببيانات وهمية** … من ينسى تعديلها يُصدر وثيقة بحدود لم يتّفق
 *   >  عليها أحد. **وقد حُفظت كذلك على وثيقتي.**»
 *   > «(إثبات) الأخطار الوهمية `fire · flood · theft` … أنتجت **ثلاثة اختلافات كاذبة** في الفحص»
 *
 * `policy-check-form.test.ts` is the same shape for the CHECKING form, whose identical defaults
 * were removed in message 60 — one form later, and the one that WRITES the keys.
 */

function filled(): PolicyIssuanceForm {
  return {
    limits: [{ name: 'لكل حادث', value: '5000.000' }],
    sumsInsured: [{ name: 'الإجمالي', value: '250000.000' }],
    namedPerils: [{ value: 'حريق' }],
    extensions: [],
  };
}

describe('the policy issuance form', () => {
  it('🔴 starts with no figure, no name and no peril in it', () => {
    const form = emptyIssuanceForm();

    /*
     * ⛔ THE ASSERTION IS ON EVERY STRING, not on the shape. A form of one blank row would satisfy
     * `limits.length === 1` with `buildings` still in it, which is the defect exactly.
     */
    expect(form.limits).toEqual([{ name: '', value: '' }]);
    expect(form.sumsInsured).toEqual([{ name: '', value: '' }]);
    expect(form.namedPerils).toEqual([]);
    expect(form.extensions).toEqual([]);

    const everyString = JSON.stringify(form);
    for (const invented of ['buildings', 'total', 'fire', 'flood', 'theft', '5000000']) {
      expect(everyString).not.toContain(invented);
    }
  });

  it('refuses the empty form it opens with, naming a blank row', () => {
    expect(issuanceBlockedReason(emptyIssuanceForm())).toBe('blankRow');
  });

  it('accepts one named figure in each mandatory group', () => {
    expect(issuanceBlockedReason(filled())).toBeNull();
  });

  it('🔴 refuses a half-filled row — a name with no figure, and a figure with no name', () => {
    const noFigure = filled();
    noFigure.limits = [{ name: 'لكل حادث', value: '  ' }];
    expect(issuanceBlockedReason(noFigure)).toBe('blankRow');

    const noName = filled();
    noName.sumsInsured = [{ name: '', value: '250000.000' }];
    expect(issuanceBlockedReason(noName)).toBe('blankRow');
  });

  it('🔴 refuses two rows sharing a name, because the payload would silently keep one', () => {
    const duplicated = filled();
    duplicated.limits = [
      { name: 'لكل حادث', value: '5000.000' },
      { name: 'لكل حادث', value: '9000.000' },
    ];

    expect(issuanceBlockedReason(duplicated)).toBe('duplicateName');
    /*
     * The consequence, stated so the refusal is not merely asserted: build the payload anyway and
     * one of the two figures is gone with nothing to say which.
     */
    const payload = issuanceSchedulePayload(duplicated);
    expect(Object.keys(payload.limits)).toHaveLength(1);
  });

  it('⚠️ drops a wholly blank row rather than refusing it', () => {
    const withBlank = filled();
    withBlank.limits = [
      { name: 'لكل حادث', value: '5000.000' },
      { name: '', value: '' },
    ];

    expect(issuanceBlockedReason(withBlank)).toBeNull();
    expect(issuanceSchedulePayload(withBlank).limits).toEqual({
      'لكل حادث': '5000.000',
    });
  });

  it('trims every name and figure, and drops an empty list item', () => {
    const payload = issuanceSchedulePayload({
      limits: [{ name: '  لكل حادث ', value: ' 5000.000 ' }],
      sumsInsured: [{ name: 'الإجمالي', value: '250000.000' }],
      namedPerils: [{ value: ' حريق ' }, { value: '   ' }],
      extensions: [{ value: 'سرقة' }],
    });

    expect(payload.limits).toEqual({ 'لكل حادث': '5000.000' });
    expect(payload.namedPerils).toEqual(['حريق']);
    expect(payload.extensions).toEqual(['سرقة']);
  });

  it('⚠️ keeps an Arabic comma inside one item instead of splitting on it', () => {
    /*
     * The box this replaces split on an ASCII comma only, so «حريق، سرقة» written with U+060C
     * arrived as ONE peril of that name — and the check reported it missing from the policy. One
     * input per item means no separator is parsed at all, so a reader who types a comma inside a
     * name keeps it and can see that they did.
     */
    const payload = issuanceSchedulePayload({
      ...filled(),
      namedPerils: [{ value: 'حريق، سرقة' }],
    });
    expect(payload.namedPerils).toEqual(['حريق، سرقة']);
  });
});
