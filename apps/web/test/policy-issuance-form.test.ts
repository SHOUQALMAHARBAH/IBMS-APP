import { describe, expect, it } from 'vitest';

import {
  beneficiaryShares,
  contractPayload,
  EMPTY_CONTRACT,
  EMPTY_PERSON,
  emptyIssuanceForm,
  issuanceBlockedReason,
  issuanceSchedulePayload,
  personsPayload,
  sharePercentText,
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
    sumsInsured: [{ name: 'BUILDINGS', value: '250000.000' }],
    namedPerils: ['FIRE'],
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

  it('trims every name and figure, and sends the picks as they are', () => {
    const payload = issuanceSchedulePayload({
      ...filled(),
      limits: [{ name: '  لكل حادث ', value: ' 5000.000 ' }],
      extensions: ['DEBRIS_REMOVAL'],
    });
    expect(payload.limits).toEqual({ 'لكل حادث': '5000.000' });
    expect(payload.sumsInsured).toEqual({ BUILDINGS: '250000.000' });
    expect(payload.namedPerils).toEqual(['FIRE']);
    expect(payload.extensions).toEqual(['DEBRIS_REMOVAL']);
  });
});

describe('the contract and its people (module 7 items 9 and 10)', () => {
  it('sends nothing for a box left empty, and no unit without its number', () => {
    expect(
      JSON.parse(JSON.stringify(contractPayload(EMPTY_CONTRACT))),
    ).toEqual({});
    expect(
      contractPayload({ ...EMPTY_CONTRACT, lossReportingPeriod: ' 7 ' }),
    ).toMatchObject({ lossReportingPeriod: 7, lossReportingUnit: 'DAYS' });
  });

  it('one person filled never fills another', () => {
    const one = { fullName: ' سمر ', address: '', sharePercent: '' };
    expect(
      personsPayload({
        insured: one,
        lifeInsured: [],
        beneficiaries: [{ ...EMPTY_PERSON }],
      }),
    ).toEqual([{ role: 'INSURED', fullName: 'سمر', address: undefined }]);
  });

  it('a share travels with a beneficiary only, and only where one was written', () => {
    const person = (fullName: string, sharePercent: string) => ({
      fullName,
      address: '',
      sharePercent,
    });
    expect(
      personsPayload({
        insured: person('سمر', '50'),
        lifeInsured: [],
        beneficiaries: [person('هدى', ' 60 '), person('سعيد', '')],
      }),
    ).toEqual([
      { role: 'INSURED', fullName: 'سمر', address: undefined },
      {
        role: 'BENEFICIARY',
        fullName: 'هدى',
        address: undefined,
        sharePercent: '60',
      },
      { role: 'BENEFICIARY', fullName: 'سعيد', address: undefined },
    ]);
  });

  it('the shares are all written or none, and they come to 100 (decision 241/4)', () => {
    const rows = (...shares: string[]) =>
      shares.map((sharePercent) => ({ ...EMPTY_PERSON, sharePercent }));
    expect(beneficiaryShares(rows('', ''))).toEqual({
      anyWritten: false,
      wrongTotal: null,
    });
    // One written: every box becomes mandatory, and the sum waits for the rest.
    expect(beneficiaryShares(rows('60', ''))).toEqual({
      anyWritten: true,
      wrongTotal: null,
    });
    expect(beneficiaryShares(rows('60', '30')).wrongTotal).toBe('90');
    expect(beneficiaryShares(rows('60', '40')).wrongTotal).toBeNull();
    // Three thirds are counted to the hundredth, never rounded into a hundred.
    expect(beneficiaryShares(rows('33.33', '33.33', '33.33')).wrongTotal).toBe(
      '99.99',
    );
    expect(
      beneficiaryShares(rows('33.33', '33.33', '33.34')).wrongTotal,
    ).toBeNull();
    expect(sharePercentText('60.00')).toBe('60%');
    expect(sharePercentText('33.34')).toBe('33.34%');
  });
});
