import { describe, expect, it } from 'vitest';

import { ApiError } from '../auth/api-client';
import { fieldErrorCount, fieldErrors, refusalSentence } from './field-error';
import { type Language, type TranslationKey, translate } from './translations';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * WHAT THE MAP DOES WITH A REFUSAL — OWNER DECISION 172.
 *
 * The sibling `decision-172.strings.test.ts` proves the SENTENCES are hers. This proves the
 * CHOOSING: which sentence a rule takes, where the figures land, and — the half that matters most —
 * that no field name, code, uuid or framework phrasing can reach a reader down any path.
 *
 * ⚠️ AND IT RUNS THE REAL `translate`, not a stub. A stub returning its own key would make every
 * assertion below about this file agreeing with itself, and would not notice a sentence whose
 * placeholder never got substituted — which is the defect that renders «{العدد}» at a broker.
 */

function t(language: Language) {
  return (key: TranslationKey, params?: Record<string, string | number>) =>
    translate(language, key, params);
}

/** A pipe refusal as `api-client.ts` builds it from the wire. */
function validationError(fields: { field: string; rule: string; params?: (string | number)[] }[]) {
  const body = {
    statusCode: 400,
    message: fields.map((f) => `${f.field} failed ${f.rule}`),
    error: 'Bad Request',
    code: 'VALIDATION_FAILED',
    fields,
  };
  return new ApiError(
    body.message.join(', '),
    400,
    'VALIDATION_FAILED',
    body.message,
    body,
  );
}

const LABELS = {
  premium: 'القسط',
  rationale: 'مبرّر التوصية',
  customerId: 'العميل',
  lossDate: 'تاريخ الخسارة',
  name: 'الاسم',
  commission: 'العمولة',
};

describe('a box whose label is a question', () => {
  it.each(['isNotEmpty', 'isChosen', 'isUuid'])('%s asks for an answer, not for the question', (rule) => {
    const refusal = validationError([{ field: 'why', rule }]);
    const sentence = (label: string) => fieldErrors(refusal, t('AR'), { why: label }).why;
    expect(sentence('لماذا يُحفظ مدّة أطول؟')).toBe('أكمل هذه الخانة.');
    // The boundary: a plain name still stands in the sentence.
    expect(sentence('السبب')).toContain('السبب');
  });
});

describe('the owner\'s worked example, end to end', () => {
  it('«ألف» in the premium field renders her sentence #10 with «القسط» in it', () => {
    /*
     * Her example in full: Ahmad types «ألف» in the premium field and today sees `premium must be a
     * decimal string with at most 3 decimal places`. This is the sentence that replaces it.
     */
    const errors = fieldErrors(
      validationError([{ field: 'premium', rule: 'isMoneyString' }]),
      t('AR'),
      LABELS,
    );

    expect(errors.premium).toBe(
      'القسط مبلغ بالأرقام، وبثلاث خانات عشرية على الأكثر (مثل 1100.500).',
    );
    // The two halves of her rule, asserted separately: the Arabic is there, and OUR COLUMN is not.
    expect(errors.premium).not.toContain('premium');
    expect(errors.premium).not.toContain('decimal');
  });
});

describe('which sentence a rule takes', () => {
  const render = (rule: string, params?: (string | number)[], field = 'name') =>
    fieldErrors(validationError([{ field, rule, params }]), t('AR'), LABELS)[field];

  it('an internal id is a list choice, never a typed value (#8)', () => {
    // `customerId must be a UUID` is the owner's own quoted example of what must never appear.
    expect(render('isUuid', undefined, 'customerId')).toBe('اختر العميل من القائمة.');
  });

  it('a minimum length carries its figure (#5)', () => {
    expect(render('minLength', [10], 'rationale')).toBe('مبرّر التوصية 10 أحرف على الأقل.');
  });

  it('a maximum length carries its figure (#6)', () => {
    expect(render('maxLength', [200])).toBe('الاسم لا تزيد على 200 حرفاً.');
  });

  it('a numeric floor and ceiling carry theirs (#12, #13)', () => {
    expect(render('min', [0], 'commission')).toBe('العمولة لا تقلّ عن 0.');
    expect(render('max', [100], 'commission')).toBe('العمولة لا تزيد على 100.');
  });

  it('⛔ AND A ZERO BOUND SURVIVES — the figure most likely to be lost on the way', () => {
    // `0` is falsy, so any truthiness check between the wire and the sentence would drop it and
    // render «العمولة لا تقلّ عن .» — a sentence that stops mid-thought.
    expect(render('min', [0], 'commission')).toContain('0');
  });

  it('a date takes the shape sentence and names no field (#19)', () => {
    expect(render('isIso8601', undefined, 'lossDate')).toBe('أدخل تاريخاً صحيحاً بشكل يوم/شهر/سنة.');
    expect(render('isCalendarDate', undefined, 'lossDate')).toBe(
      'أدخل تاريخاً صحيحاً بشكل يوم/شهر/سنة.',
    );
  });

  it('a past-event date in the future takes #20', () => {
    expect(render('isNotFutureDate', undefined, 'lossDate')).toBe(
      'هذا التاريخ سجلّ لما وقع فعلاً، فلا يمكن أن يكون في المستقبل.',
    );
  });

  it('a generic pattern takes the format sentence (#17), not the money one', () => {
    expect(render('matches')).toBe('صيغة الاسم غير صحيحة.');
  });

  it('twelve digits in a row in a free text are refused WITH THE REASON (owner decision 242)', () => {
    /*
     * It arrived as `matches` and read «صيغة … غير صحيحة.», which says nothing about digits. The
     * api names the rule now, and the sentence stands under the box without naming it.
     */
    expect(render('noLongDigitRun')).toBe(
      'لا يُكتب هنا اثنا عشر رقماً متتالياً أو أكثر. رقم البطاقة أو الحساب لا يُكتب في نصّ حرّ.',
    );
    // A box this screen has no label for is told the same thing, never «أكمل هذه الخانة.».
    expect(render('noLongDigitRun', undefined, 'aBoxWithNoLabel')).toBe(
      'لا يُكتب هنا اثنا عشر رقماً متتالياً أو أكثر. رقم البطاقة أو الحساب لا يُكتب في نصّ حرّ.',
    );
    // ⛔ And another pattern still takes the format sentence.
    expect(render('matches')).toBe('صيغة الاسم غير صحيحة.');
  });

  it('a rule with no sentence of its own takes her own catch-all #4, NOT the generic #32', () => {
    /*
     * Her #4 IS the field catch-all — «قيمة بشكل غلط ما إلها جملة خاصّة» — so it names the field and
     * is useful. #32 would answer "which box is wrong?" with "something went wrong".
     */
    expect(render('isObject')).toBe('قيمة الاسم غير صحيحة.');
    expect(render('arrayUnique')).toBe('قيمة الاسم غير صحيحة.');
    expect(render('someRuleInventedTomorrow')).toBe('قيمة الاسم غير صحيحة.');
  });
});

describe('`@Length(min, max)` is three sentences, chosen on its arity', () => {
  const render = (params?: (string | number)[]) =>
    fieldErrors(validationError([{ field: 'name', rule: 'isLength', params }]), t('AR'), LABELS).name;

  it('two real bounds give the between sentence (#7)', () => {
    expect(render([3, 80])).toBe('الاسم بين 3 و80 حرفاً.');
  });

  it('🔴 A MINIMUM OF 1 GIVES THE MAXIMUM SENTENCE, because «بين 1 و200» is arithmetic', () => {
    /*
     * `@Length(1, 200)` is the common shape in this api, and a minimum of 1 is "not empty" wearing
     * a length rule. Telling a reader their entry must be «بين 1 و200 حرفاً» is telling them about
     * a bound they cannot have crossed; the maximum is the one they can.
     */
    expect(render([1, 200])).toBe('الاسم لا تزيد على 200 حرفاً.');
  });

  it('one bound gives the minimum sentence (#5)', () => {
    expect(render([3])).toBe('الاسم 3 أحرف على الأقل.');
  });

  it('⛔ AND NO BOUND AT ALL FALLS TO #4 RATHER THAN RENDERING A PLACEHOLDER', () => {
    // The shape that would otherwise print «الاسم بين {الأدنى} و{الأعلى} حرفاً.» verbatim.
    expect(render(undefined)).toBe('قيمة الاسم غير صحيحة.');
    expect(render([])).toBe('قيمة الاسم غير صحيحة.');
  });
});

describe('⛔ no field name, code or placeholder can reach a reader', () => {
  it('a field with no label on this screen gets a sentence that names none', () => {
    /*
     * ⛔ AND NOT A HUMANISED COLUMN NAME. Turning `requestedPremium` into "Requested Premium" is
     * still our column, in English, on an Arabic screen — the defect one step prettier.
     */
    const errors = fieldErrors(
      validationError([{ field: 'requestedPremium', rule: 'isMoneyString' }]),
      t('AR'),
      LABELS,
    );
    /* 🔴 «أكمل هذه الخانة.» SINCE 22 DECEMBER 2026 — walk finding O10. This asserted the GENERIC
       refusal, and ten of them appeared under ten boxes on one form as if ten unrelated things
       had failed. ⛔ The two assertions below are the half of the old reasoning that was right
       and they are kept. */
    expect(errors.requestedPremium).toBe('أكمل هذه الخانة.');
    expect(errors.requestedPremium).not.toContain('حدث خطأ ما');
    expect(errors.requestedPremium).not.toContain('requestedPremium');
    expect(errors.requestedPremium).not.toContain('Requested');
  });

  it('an undeclared property never names itself', () => {
    const errors = fieldErrors(
      validationError([{ field: 'smuggled', rule: 'unknownProperty' }]),
      t('AR'),
      LABELS,
    );
    /* ⚠️ As above — the nameless INSTRUCTION, not the nameless failure (walk finding O10). */
    expect(errors.smuggled).toBe('أكمل هذه الخانة.');
    expect(errors.smuggled).not.toContain('حدث خطأ ما');
    expect(errors.smuggled).not.toContain('smuggled');
  });

  it('a rule whose figure did not arrive renders #4, never a literal «{العدد}»', () => {
    const errors = fieldErrors(
      validationError([{ field: 'rationale', rule: 'minLength' }]),
      t('AR'),
      LABELS,
    );
    expect(errors.rationale).toBe('قيمة مبرّر التوصية غير صحيحة.');
    expect(errors.rationale).not.toContain('{');
  });

  it('🔴 AND NO SENTENCE ANY PATH PRODUCES CONTAINS A BRACE, A LATIN RUN OR A uuid', () => {
    /*
     * The sweep, over every rule the map names plus the fallbacks. This is the assertion that would
     * catch a sentence added with a placeholder the caller is not asked for — which renders as
     * literal braces at a broker and is invisible to a per-rule test that happens to pass params.
     */
    const RULES = [
      'isDefined', 'isNotEmpty', 'minLength', 'maxLength', 'isLength', 'isUuid', 'isIn', 'isEnum',
      'isMoneyString', 'isInt', 'min', 'max', 'isNumber', 'isNumberString', 'matches',
      'noLongDigitRun',
      'isNationality', 'isEmail', 'isIso8601', 'isDateString', 'isCalendarDate', 'isNotFutureDate',
      'arrayMinSize', 'arrayNotEmpty', 'arrayMaxSize', 'isUrl', 'unknownProperty', 'isString',
      'isObject', 'arrayUnique', 'customerTypeFieldCoherence', 'aRuleNobodyHasWrittenYet',
    ];

    for (const rule of RULES) {
      for (const params of [undefined, [1], [1, 2]] as (undefined | number[])[]) {
        const sentence = fieldErrors(
          validationError([{ field: 'premium', rule, params }]),
          t('AR'),
          LABELS,
        ).premium;

        expect(sentence, `${rule} with params ${JSON.stringify(params)}`).toBeDefined();
        // An unsubstituted placeholder.
        expect(sentence, `${rule} left a placeholder`).not.toMatch(/[{}]/);
        // Our own column names, and the framework's phrasing.
        expect(sentence, `${rule} named a column`).not.toContain('premium');
        expect(sentence, `${rule} carried validator prose`).not.toMatch(/must be|should not/);
        /*
         * A run of Latin letters. ⚠️ EXCEPT `https`, which her sentence #25 contains by her own
         * writing — «أدخل رابطاً صحيحاً يبدأ بـ https://» — and which is a protocol a reader types
         * rather than an identifier of ours.
         */
        const latin = sentence.replace('https://', '');
        expect(latin, `${rule} carried a Latin run`).not.toMatch(/[A-Za-z]{4,}/);
      }
    }
  });

  it('⛔ AND THE SAME HOLDS IN ENGLISH, where our column names would hide in plain sight', () => {
    // The English half legitimately contains Latin words, so the check there is the column name
    // and the framework prose — which is exactly what an English-reading broker must also not see.
    const sentence = fieldErrors(
      validationError([{ field: 'premium', rule: 'isMoneyString' }]),
      t('EN'),
      LABELS,
    ).premium;
    expect(sentence).not.toContain('premium');
    expect(sentence).not.toMatch(/must be a decimal string/);
    expect(sentence).not.toMatch(/[{}]/);
  });
});

describe('what counts as a field refusal at all', () => {
  it('a domain refusal yields NO field errors', () => {
    // A 422 with its own code is "this cannot be done", not "that box is wrong".
    const domain = new ApiError('Opportunity is CLOSED_LOST', 422, 'OPPORTUNITY_NOT_OPEN_FOR_RFQ');
    expect(fieldErrors(domain, t('AR'), LABELS)).toEqual({});
    expect(fieldErrorCount(domain, t('AR'), LABELS)).toBe(0);
  });

  it('a non-ApiError yields none', () => {
    expect(fieldErrors(new Error('boom'), t('AR'), LABELS)).toEqual({});
    expect(fieldErrors(undefined, t('AR'), LABELS)).toEqual({});
  });

  it('a 400 with no `fields` yields none rather than throwing', () => {
    /*
     * The shape a STALE api sends — the pipe without the factory. A screen deployed against it must
     * degrade to its existing action error, not crash. ⚠️ And this is reachable in a real rollout,
     * where the web and the api are two deployments.
     */
    const legacy = new ApiError('customerId must be a UUID', 400, undefined, [
      'customerId must be a UUID',
    ]);
    expect(fieldErrors(legacy, t('AR'), LABELS)).toEqual({});
  });

  it('a malformed `fields` entry is skipped, not rendered', () => {
    const malformed = new ApiError('x', 400, 'VALIDATION_FAILED', ['x'], {
      fields: [null, 'nonsense', { field: 7 }, { rule: 'isUuid' }, { field: 'premium', rule: 'isMoneyString' }],
    });
    const errors = fieldErrors(malformed, t('AR'), LABELS);
    expect(Object.keys(errors)).toEqual(['premium']);
  });

  it('the FIRST rule per field wins when two failed', () => {
    /*
     * Two sentences under one box is noise. The server sends them in the order the decorators are
     * declared, so the field's own author decided which complaint a reader sees first.
     */
    const errors = fieldErrors(
      validationError([
        { field: 'rationale', rule: 'minLength', params: [10] },
        { field: 'rationale', rule: 'matches' },
      ]),
      t('AR'),
      LABELS,
    );
    expect(errors.rationale).toBe('مبرّر التوصية 10 أحرف على الأقل.');
    expect(fieldErrorCount(validationError([
      { field: 'rationale', rule: 'minLength', params: [10] },
      { field: 'rationale', rule: 'matches' },
    ]), t('AR'), LABELS)).toBe(1);
  });

  it('the count is the number of FIELDS, which is what her multi-field line would key on', () => {
    const three = validationError([
      { field: 'premium', rule: 'isMoneyString' },
      { field: 'customerId', rule: 'isUuid' },
      { field: 'lossDate', rule: 'isIso8601' },
    ]);
    expect(fieldErrorCount(three, t('AR'), LABELS)).toBe(3);
  });
});

describe('the business refusals — her sentences #28 to #35', () => {
  const ar = t('AR');

  it('a 404 says the record is gone (#28)', () => {
    expect(refusalSentence(new ApiError('Document abc not found.', 404), ar)).toBe(
      'هذا السجلّ لم يعد موجوداً. حدّث الصفحة.',
    );
  });

  it('⛔ AND A 404 THAT INTERPOLATED A uuid DOES NOT LEAK IT', () => {
    // Measured in `server-message-identifiers.txt`: 424 server refusals interpolate a raw id into
    // English prose. This is the path that stops every one of them reaching a screen.
    const withId = new ApiError(
      'Document 39b8c4e1-0000-4000-8000-000000000000 not found.',
      404,
    );
    const sentence = refusalSentence(withId, ar) ?? '';
    expect(sentence).not.toContain('39b8');
    expect(sentence).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('a 409 says somebody else edited it (#29)', () => {
    expect(refusalSentence(new ApiError('conflict', 409), ar)).toBe(
      'عدّل شخص آخر هذا السجلّ قبل قليل. حدّث الصفحة وأعد المحاولة.',
    );
  });

  it('a coded session end says the session ended (#34)', () => {
    for (const code of ['SESSION_REVOKED', 'SESSION_IDLE_TIMEOUT', 'ACCESS_WINDOW_EXPIRED']) {
      expect(refusalSentence(new ApiError('x', 401, code), ar)).toBe('انتهت جلستك. ادخل مرة أخرى.');
    }
    // And a bare 401 too, which is what an expired token produces with no code at all.
    expect(refusalSentence(new ApiError('Unauthorized', 401), ar)).toBe('انتهت جلستك. ادخل مرة أخرى.');
  });

  it('a network failure says so (#33), and it is not an ApiError at all', () => {
    // `fetch` rejects with a TypeError when the host is unreachable, so nothing downstream of
    // `api-client.ts` would otherwise see it.
    expect(refusalSentence(new TypeError('Failed to fetch'), ar)).toBe(
      'تعذّر الاتصال بالنظام. تحقّق من الإنترنت وحاول مرة أخرى.',
    );
  });

  it('anything else is her #32, with NO reference number', () => {
    /*
     * ⛔ She was offered one — «الجملة العامة ومعها رقم مرجع قصير يبلّغ عنه الموظف» — and chose the
     * option without it. So a sentence carrying any digit run would be the wrong answer.
     */
    const sentence = refusalSentence(new ApiError('Internal server error', 500), ar) ?? '';
    expect(sentence).toBe('حدث خطأ ما — حاول مرة أخرى.');
    expect(sentence).not.toMatch(/\d/);
  });

  it('⛔ AND A 403 IS NOT ANSWERED HERE', () => {
    /*
     * Her #26 is the shipping `permissionRefusal` template, which needs the ACT in Arabic — a fact
     * only the calling screen knows. A generic 403 sentence here would be a worse answer that every
     * screen would quietly accept instead of naming its own act.
     */
    expect(refusalSentence(new ApiError('forbidden', 403), ar)).toBe('حدث خطأ ما — حاول مرة أخرى.');
  });

  it('a non-ApiError that is not a TypeError yields null, so a caller keeps its own fallback', () => {
    expect(refusalSentence(new Error('boom'), ar)).toBeNull();
    expect(refusalSentence('a string', ar)).toBeNull();
  });
});
