import type {
  ContractContentInput,
  LossReportingUnit,
  PolicyPersonInput,
  RequestedCoverageInput,
} from './policy-api';

/**
 * 🔴 THE POLICY ISSUANCE FORM, AS DATA — WALK 2 ROW 34, 24 DECEMBER 2026.
 *
 * The coordinator issued a real policy from the placement officer's account and read this:
 *
 *   > «**إصدار الوثيقة معبّأ سلفاً ببيانات وهمية:** «الحدود (JSON)» `buildings 5000000` ·
 *   >  «المبالغ المؤمَّن عليها (JSON)» `total 5000000` · «الأخطار» `fire, flood, theft`. من ينسى
 *   >  تعديلها يُصدر وثيقة بحدود لم يتّفق عليها أحد. **وقد حُفظت كذلك على وثيقتي.**»
 *
 * And from the checking officer's account, one screen later:
 *
 *   > «(إثبات) الأخطار الوهمية `fire · flood · theft` المعبّأة سلفاً عند الإصدار أنتجت **ثلاثة
 *   >  اختلافات كاذبة** في الفحص، وأسماء البنود تظهر `buildings` · `total`»
 *
 * ## ⚠️ THE SAME THREE DEFAULTS, ONE FORM LATER — AND THE OTHER FORM WAS FIXED IN MESSAGE 60
 *
 * `policy-check-form.ts`'s header is about these exact literals on the CHECKING form, measured
 * against the owner's own database: every coverage key an issued schedule carries is Arabic, and
 * `buildings` / `total` met nothing, so the check produced key-name artefacts instead of comparing
 * figures. That form became a table of rows derived from the data and the defaults went.
 *
 * ⛔ THE ISSUANCE FORM KEPT THEM, and it is the form that WRITES the keys. So message 60 removed
 * the symptom from the reader who COMPARES and left the cause with the reader who RECORDS: the
 * three literals went onto a real policy (`POL-A-2026-WALK2`), and the check then reported three
 * differences that were nobody's mistake.
 *
 * ## WHAT THIS MODULE IS
 *
 * The rows the issuance form has and the body it posts, as pure functions — the same shape and for
 * the same reason as `policy-check-form.ts`: every rule below is then provable in a unit test
 * rather than only through a browser.
 *
 * ## ⛔ IT STARTS EMPTY, AND THAT IS THE WHOLE REPAIR
 *
 * There is nothing to prefill FROM. The accepted quotation carries `limits` and nothing else
 * (measured: NULL on 225 of 225 on dev), and `sumsInsured` / `namedPerils` / `extensions` exist on
 * `PolicySchedule` and on no other model — so at issuance there is no authoritative source for any
 * of the four. ⟶ A default here is not a convenience; it is an assertion about an insurer's
 * document, made by this repository, that a reader who scrolls past it will sign.
 *
 * ⚠️ SINCE MODULE 7 (item 14) THE SUMS, THE PERILS AND THE EXTENSIONS ARE CHOSEN, from the lists the
 * quotation used, and held in the words the policy stores.
 * Only a LIMIT's name is typed.
 *
 * ⚠️ AND THAT NAME IS TYPED HERE, WHICH IS THE ONE PLACE IT MAY BE. The checking form derives its
 * keys from the issued schedule precisely so a key cannot be mistyped against it; this form is
 * where that schedule is created, so the officer transcribes the insurer's own item names. ⟶ That
 * is why a row carries a `name` at all, and why `policy-check-form.ts`'s `CoverageFieldRow` — whose
 * `key` is deliberately never typed — is a different type rather than a shared one.
 */

/** One `limits` / `sumsInsured` item as the issuing officer transcribes it from the document. */
export interface IssuanceFigureRow {
  /** A limit's name in the insurer's own words; a sum's kind, from the list. */
  name: string;
  /** The figure against it. A money string — never a JS number (`money-decimal-jod`). */
  value: string;
}

export interface PolicyIssuanceForm {
  limits: IssuanceFigureRow[];
  sumsInsured: IssuanceFigureRow[];
  namedPerils: string[];
  extensions: string[];
}

export type IssuanceFigureGroup = 'limits' | 'sumsInsured';

/**
 * The form a reader is handed.
 *
 * ⚠️ ONE BLANK ROW IN EACH FIGURE GROUP AND NONE IN THE LISTS. `assertCoverageFigures` refuses an
 * empty `limits` or `sumsInsured` — both are mandatory — so a reader must fill one of each, and a
 * group whose only control is an «إضافة» button reads as optional. ⛔ The lists ARE optional
 * (`@IsOptional()` on both), and a blank row in them would be a box asking for a peril that the
 * schedule does not require.
 */
export function emptyIssuanceForm(): PolicyIssuanceForm {
  return {
    limits: [{ name: '', value: '' }],
    sumsInsured: [{ name: '', value: '' }],
    namedPerils: [],
    extensions: [],
  };
}

/** The form as an endorsement opens it: the terms in force, to be changed where the endorsement changes them. */
export function coverageFormFrom(terms: {
  limits: Record<string, unknown>;
  sumsInsured: Record<string, unknown>;
  namedPerils: string[];
  extensions: string[];
}): PolicyIssuanceForm {
  const rows = (figures: Record<string, unknown>): IssuanceFigureRow[] => {
    const filled = Object.entries(figures).map(([name, value]) => ({
      name,
      value: String(value),
    }));
    return filled.length > 0 ? filled : [{ name: '', value: '' }];
  };
  return {
    limits: rows(terms.limits),
    sumsInsured: rows(terms.sumsInsured),
    namedPerils: [...terms.namedPerils],
    extensions: [...terms.extensions],
  };
}

/** A row the reader has not filled at all — dropped rather than refused. */
function isBlank(row: IssuanceFigureRow): boolean {
  return row.name.trim() === '' && row.value.trim() === '';
}

/**
 * Why the form cannot be submitted, as a translation key, or `null`.
 *
 * ⛔ EVERY REASON IS A SHIPPED SENTENCE. The two that can occur here are already in the dictionary
 * for the same facts: `policyQcBlockedBlankRow` («أدخل التغطية المطلوبة») is the checking form's
 * own «there is a row with nothing in it», and `policyMustHaveLimits` does not exist — so a group
 * with no filled row reports the blank-row sentence too, which is true of it: a mandatory group
 * holding one empty row IS a blank row.
 */
export function issuanceBlockedReason(
  form: PolicyIssuanceForm,
): 'blankRow' | 'duplicateName' | null {
  for (const group of ['limits', 'sumsInsured'] as const) {
    const rows = form[group].filter((row) => !isBlank(row));
    if (rows.length === 0) return 'blankRow';
    /*
     * ⚠️ HALF-FILLED IS BLOCKED, NOT DROPPED. A name with no figure is an item the insurer issued
     * whose limit nobody recorded, and a figure with no name is a number the check cannot compare
     * to anything — both reach the server as a schedule that LOOKS complete.
     */
    if (rows.some((row) => row.name.trim() === '' || row.value.trim() === '')) {
      return 'blankRow';
    }
    /*
     * 🔴 TWO ROWS WITH ONE NAME SILENTLY BECOME ONE. The payload is an object keyed by name, so the
     * second write wins and the first figure is gone — with nothing on screen to say so. ⛔ It
     * cannot be resolved by the form (which of the two did the reader mean?), so it is refused.
     */
    const names = rows.map((row) => row.name.trim());
    if (new Set(names).size !== names.length) return 'duplicateName';
  }
  return null;
}

/** The `schedule` body `POST /policies/:id/issuance` takes. */
export function issuanceSchedulePayload(
  form: PolicyIssuanceForm,
): RequestedCoverageInput {
  const figures = (group: IssuanceFigureGroup): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const row of form[group]) {
      if (isBlank(row)) continue;
      out[row.name.trim()] = row.value.trim();
    }
    return out;
  };
  return {
    limits: figures('limits'),
    sumsInsured: figures('sumsInsured'),
    namedPerils: form.namedPerils,
    extensions: form.extensions,
  };
}

/* ── Art. 7: what a contract contains, and its persons (module 7 items 9 and 10) ───────────────── */

export interface ContractForm {
  insurerAddress: string;
  subjectMatter: string;
  natureOfRisks: string;
  concludedOn: string;
  inceptionTime: string;
  lossReportingPeriod: string;
  lossReportingUnit: LossReportingUnit;
  insurerSignedOn: string;
  insuredSignedOn: string;
  otherData: string;
}

export interface PersonRow {
  fullName: string;
  address: string;
  /** A beneficiary's share in per cent, as typed; empty where none is written (decision 241/4). */
  sharePercent: string;
}

export interface PeopleForm {
  insured: PersonRow;
  lifeInsured: PersonRow[];
  beneficiaries: PersonRow[];
}

export const EMPTY_PERSON: PersonRow = {
  fullName: '',
  address: '',
  sharePercent: '',
};

/** More than nothing and at most the whole, to two places. The api and the database hold the same. */
export const SHARE_PERCENT_PATTERN =
  '(?!0+(\\.0+)?$)(100(\\.0{1,2})?|[0-9]{1,2}(\\.[0-9]{1,2})?)';

const SHARE = new RegExp(`^(?:${SHARE_PERCENT_PATTERN})$`);

/** A share in hundredths of one per cent, so that three thirds are counted and never rounded. */
function hundredths(share: string): number {
  const [whole = '0', part = ''] = share.split('.');
  return Number(whole) * 100 + Number(part.padEnd(2, '0'));
}

/**
 * OWNER DECISION 241/4 — «إن كُتبت لأحدهم كُتبت للكل، ومجموعها مئة.»
 * `anyWritten` makes every share box mandatory; `wrongTotal` is the sum as the reader would write it,
 * once every box holds a share and they do not come to 100.
 */
export function beneficiaryShares(rows: readonly PersonRow[]): {
  anyWritten: boolean;
  wrongTotal: string | null;
} {
  const typed = rows.map((row) => row.sharePercent.trim());
  const anyWritten = typed.some((share) => share !== '');
  if (!anyWritten || typed.some((share) => !SHARE.test(share))) {
    return { anyWritten, wrongTotal: null };
  }
  const total = typed.reduce((sum, share) => sum + hundredths(share), 0);
  return {
    anyWritten,
    wrongTotal: total === 10_000 ? null : String(total / 100),
  };
}

/** `60.00` is read «60%», `33.34` «33.34%». */
export function sharePercentText(share: string): string {
  return `${Number(share)}%`;
}

/** The beneficiaries an endorsement names, as the api takes them. */
export function beneficiariesPayload(
  rows: readonly PersonRow[],
): { fullName: string; address?: string; sharePercent?: string }[] {
  return rows.map((row) => ({
    fullName: row.fullName.trim(),
    address: row.address.trim() || undefined,
    sharePercent: row.sharePercent.trim() || undefined,
  }));
}

export const EMPTY_CONTRACT: ContractForm = {
  insurerAddress: '',
  subjectMatter: '',
  natureOfRisks: '',
  concludedOn: '',
  inceptionTime: '',
  lossReportingPeriod: '',
  lossReportingUnit: 'DAYS',
  insurerSignedOn: '',
  insuredSignedOn: '',
  otherData: '',
};

/** What was typed, and nothing for a box left empty: the api lists it as missing. */
export function contractPayload(form: ContractForm): ContractContentInput {
  const text = (value: string) => value.trim() || undefined;
  const period = text(form.lossReportingPeriod);
  return {
    insurerAddress: text(form.insurerAddress),
    subjectMatter: text(form.subjectMatter),
    natureOfRisks: text(form.natureOfRisks),
    concludedOn: text(form.concludedOn),
    inceptionTime: text(form.inceptionTime),
    ...(period
      ? {
          lossReportingPeriod: Number(period),
          lossReportingUnit: form.lossReportingUnit,
        }
      : {}),
    insurerSignedOn: text(form.insurerSignedOn),
    insuredSignedOn: text(form.insuredSignedOn),
    otherData: text(form.otherData),
  };
}

export function personsPayload(form: PeopleForm): PolicyPersonInput[] {
  const of = (
    role: PolicyPersonInput['role'],
    rows: readonly PersonRow[],
  ): PolicyPersonInput[] =>
    rows
      .filter((row) => row.fullName.trim() !== '')
      .map((row) => ({
        role,
        fullName: row.fullName.trim(),
        address: row.address.trim() || undefined,
        ...(role === 'BENEFICIARY' && row.sharePercent.trim() !== ''
          ? { sharePercent: row.sharePercent.trim() }
          : {}),
      }));
  return [
    ...of('INSURED', [form.insured]),
    ...of('LIFE_INSURED', form.lifeInsured),
    ...of('BENEFICIARY', form.beneficiaries),
  ];
}
