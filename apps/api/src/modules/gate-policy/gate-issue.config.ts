import {
  addMoney,
  compareMoney,
  formatMoney,
  sumMoney,
  toMoney,
  type MoneyInput,
} from '../../common/money.util';
import { MONEY_STRING } from '../../common/dto.util';
import {
  missingContractContent,
  type ContractContentKey,
  type LossReportingUnit,
} from '../policy/policy-content.config';

/**
 * MODULE 19, PART 2 — what the company fills to issue a policy, and what is compared before it does
 * (`docs/forms/brokerage-gate-ins-brk-pr-001.md`, task 9).
 *
 * Pure: everything it reads is handed to it, so every difference can be tested without a database.
 */

export interface CoverFigure {
  /** A sum insured's code, or the limit's own name. */
  code: string;
  amount: string;
}

export const GATE_PARTY_ROLES = [
  'INSURED',
  'LIFE_INSURED',
  'BENEFICIARY',
] as const;
export type GatePartyRole = (typeof GATE_PARTY_ROLES)[number];

export interface GateParty {
  role: GatePartyRole;
  fullName: string;
  address: string | null;
  /** Owner decision 241/4 — a beneficiary's share. All of them or none, and a hundred together. */
  sharePercent: string | null;
}

export interface GateContractContent {
  insurerAddress: string | null;
  subjectMatter: string | null;
  natureOfRisks: string | null;
  concludedOn: string | null;
  inceptionTime: string | null;
  lossReportingPeriod: number | null;
  lossReportingUnit: LossReportingUnit | null;
  insurerSignedOn: string | null;
  insuredSignedOn: string | null;
  otherData: string | null;
}

/** The policy as the company fills it. Kept as typed until it is issued. */
export interface PolicyForm {
  policyNumber: string;
  issuedOn: string;
  inceptionDate: string;
  expiryDate: string;
  premium: string;
  taxes: string;
  fees: string;
  sumsInsured: CoverFigure[];
  limits: CoverFigure[];
  namedPerils: string[];
  extensions: string[];
  deductible: string;
  exclusions: string;
  conditions: string;
  content: GateContractContent;
  parties: GateParty[];
  instalments: { amount: string; dueDate: string }[];
  splitReason: string;
  correctionNote: string;
}

export const EMPTY_CONTENT: GateContractContent = {
  insurerAddress: null,
  subjectMatter: null,
  natureOfRisks: null,
  concludedOn: null,
  inceptionTime: null,
  lossReportingPeriod: null,
  lossReportingUnit: null,
  insurerSignedOn: null,
  insuredSignedOn: null,
  otherData: null,
};

/** The quotation the policy is compared with: the last approved one. */
export interface SelectedQuotation {
  premium: MoneyInput;
  taxes: MoneyInput;
  fees: MoneyInput;
  sumsInsured: unknown;
  limits: unknown;
  namedPerils: readonly string[];
  extensions: readonly string[];
  deductible: MoneyInput | null;
  exclusions: string | null;
  conditions: string | null;
  validUntil: Date;
  /** An amendment after the customer's choice that nobody has recorded his agreement to. */
  amendmentAwaitsCustomer: boolean;
  periodStart: Date | null;
  periodEnd: Date | null;
}

export interface IssueFacts {
  customerName: string;
  quotation: SelectedQuotation;
  /** The formal application, as far as it went. */
  application: {
    answer: 'ACCEPTED' | 'REFUSED' | null;
    requestedStart: Date | null;
    requestedEnd: Date | null;
  } | null;
  unansweredInformationRequests: number;
  hasFile: boolean;
  today: Date;
}

export const ISSUE_CHECKS = [
  'CUSTOMER',
  'COVERAGE',
  'LIMITS',
  'EXCLUSIONS',
  'PERIOD',
  'PRICE',
  'PAPERS',
  'APPROVALS',
] as const;
export type IssueCheck = (typeof ISSUE_CHECKS)[number];

/** What differs, by a code the screen words. */
export type DifferenceCode =
  | 'CUSTOMER_NAME'
  | 'SUM_INSURED'
  | 'PERIL_MISSING'
  | 'PERIL_ADDED'
  | 'EXTENSION_MISSING'
  | 'EXTENSION_ADDED'
  | 'CONDITIONS'
  | 'LIMIT'
  | 'DEDUCTIBLE'
  | 'EXCLUSIONS'
  | 'STARTS_ON'
  | 'ENDS_ON'
  | 'PREMIUM'
  | 'TAXES'
  | 'FEES'
  | 'INFORMATION_NOT_ANSWERED'
  | 'POLICY_FILE_MISSING'
  | 'QUOTATION_ENDED'
  | 'CUSTOMER_HAS_NOT_AGREED'
  | 'APPLICATION_NOT_SENT'
  | 'APPLICATION_NOT_ACCEPTED';

export interface IssueDifference {
  code: DifferenceCode;
  /** What it is about where a check has several: a limit's name, a peril's code. */
  item: string | null;
  quoted: string | null;
  stated: string | null;
}

export interface IssueCheckResult {
  check: IssueCheck;
  passed: boolean;
  differences: IssueDifference[];
  /** The quotation, or the office, stated nothing to compare with. Shown; it stops nothing. */
  notStated: boolean;
}

export const dayText = (day: Date): string => day.toISOString().slice(0, 10);

const words = (text: string | null | undefined): string =>
  (text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** Two people type a name with one more space between its words; the name is the same. */
export const sameName = (a: string, b: string): boolean =>
  words(a).toLocaleLowerCase() === words(b).toLocaleLowerCase();

/** A stored `limits` object, or a list of figures, as a list. */
export function coverFigures(stored: unknown): CoverFigure[] {
  if (Array.isArray(stored)) {
    return stored
      .filter(
        (row): row is { code: string; amount: string | number } =>
          typeof row === 'object' && row !== null && 'code' in row,
      )
      .map((row) => ({ code: row.code, amount: String(row.amount) }));
  }
  if (stored === null || typeof stored !== 'object') return [];
  return Object.entries(stored as Record<string, unknown>)
    .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
    .map(([code, v]) => ({ code, amount: String(v) }));
}

const amountOrText = (text: string): string =>
  MONEY_STRING.test(text.trim())
    ? formatMoney(toMoney(text.trim()))
    : words(text);

function figureDifferences(
  code: 'SUM_INSURED' | 'LIMIT',
  quoted: CoverFigure[],
  stated: CoverFigure[],
): IssueDifference[] {
  const out: IssueDifference[] = [];
  const left = new Map(stated.map((f) => [words(f.code), f.amount]));
  for (const figure of quoted) {
    const name = words(figure.code);
    const other = left.get(name);
    left.delete(name);
    if (
      other === undefined ||
      amountOrText(other) !== amountOrText(figure.amount)
    ) {
      out.push({
        code,
        item: name,
        quoted: figure.amount,
        stated: other ?? null,
      });
    }
  }
  for (const [item, amount] of left) {
    out.push({ code, item, quoted: null, stated: amount });
  }
  return out;
}

function listDifferences(
  kind: 'PERIL' | 'EXTENSION',
  quoted: readonly string[],
  stated: readonly string[],
): IssueDifference[] {
  const row = (code: DifferenceCode, item: string): IssueDifference => ({
    code,
    item,
    quoted: null,
    stated: null,
  });
  return [
    ...quoted
      .filter((c) => !stated.includes(c))
      .map((c) => row(`${kind}_MISSING` as DifferenceCode, c)),
    ...stated
      .filter((c) => !quoted.includes(c))
      .map((c) => row(`${kind}_ADDED` as DifferenceCode, c)),
  ];
}

const one = (
  code: DifferenceCode,
  quoted: string | null = null,
  stated: string | null = null,
): IssueDifference => ({ code, item: null, quoted, stated });

const amountDiffers = (
  code: DifferenceCode,
  quoted: MoneyInput,
  stated: string,
): IssueDifference[] => {
  const typed = stated.trim() === '' ? '0' : stated.trim();
  if (MONEY_STRING.test(typed) && compareMoney(quoted, typed) === 0) return [];
  return [one(code, formatMoney(quoted), stated.trim() || null)];
};

/** The period the policy must carry: the amended quotation's, else the one the office asked for. */
export function agreedPeriod(
  facts: Pick<IssueFacts, 'quotation' | 'application'>,
): { from: Date; to: Date } | null {
  const { quotation, application } = facts;
  if (quotation.periodStart && quotation.periodEnd) {
    return { from: quotation.periodStart, to: quotation.periodEnd };
  }
  if (application?.requestedStart && application.requestedEnd) {
    return { from: application.requestedStart, to: application.requestedEnd };
  }
  return null;
}

/** The eight checks, always all eight and always in this order. */
export function compareWithQuotation(
  form: PolicyForm,
  facts: IssueFacts,
): IssueCheckResult[] {
  const { quotation, application } = facts;
  const quotedSums = coverFigures(quotation.sumsInsured);
  const quotedLimits = coverFigures(quotation.limits);
  const period = agreedPeriod(facts);
  const insured = form.parties.filter((p) => p.role === 'INSURED');

  const found: Record<IssueCheck, IssueDifference[]> = {
    CUSTOMER: insured.some((p) => sameName(p.fullName, facts.customerName))
      ? []
      : [
          one(
            'CUSTOMER_NAME',
            facts.customerName,
            insured.map((p) => p.fullName).join('، ') || null,
          ),
        ],
    COVERAGE: [
      ...(quotedSums.length === 0
        ? []
        : figureDifferences('SUM_INSURED', quotedSums, form.sumsInsured)),
      ...listDifferences('PERIL', quotation.namedPerils, form.namedPerils),
      ...listDifferences('EXTENSION', quotation.extensions, form.extensions),
      ...(words(quotation.conditions) === words(form.conditions)
        ? []
        : [
            one(
              'CONDITIONS',
              quotation.conditions,
              words(form.conditions) || null,
            ),
          ]),
    ],
    LIMITS: [
      ...(quotedLimits.length === 0
        ? []
        : figureDifferences('LIMIT', quotedLimits, form.limits)),
      ...amountDiffers(
        'DEDUCTIBLE',
        quotation.deductible ?? '0',
        form.deductible,
      ),
    ],
    EXCLUSIONS:
      words(quotation.exclusions) === words(form.exclusions)
        ? []
        : [
            one(
              'EXCLUSIONS',
              quotation.exclusions,
              words(form.exclusions) || null,
            ),
          ],
    PERIOD:
      period === null
        ? []
        : [
            ...(dayText(period.from) === form.inceptionDate
              ? []
              : [
                  one(
                    'STARTS_ON',
                    dayText(period.from),
                    form.inceptionDate || null,
                  ),
                ]),
            ...(dayText(period.to) === form.expiryDate
              ? []
              : [one('ENDS_ON', dayText(period.to), form.expiryDate || null)]),
          ],
    PRICE: [
      ...amountDiffers('PREMIUM', quotation.premium, form.premium),
      ...amountDiffers('TAXES', quotation.taxes, form.taxes),
      ...amountDiffers('FEES', quotation.fees, form.fees),
    ],
    PAPERS: [
      ...(facts.unansweredInformationRequests > 0
        ? [one('INFORMATION_NOT_ANSWERED')]
        : []),
      ...(facts.hasFile ? [] : [one('POLICY_FILE_MISSING')]),
    ],
    APPROVALS: [
      ...(quotation.validUntil.getTime() < facts.today.getTime()
        ? [one('QUOTATION_ENDED', dayText(quotation.validUntil))]
        : []),
      ...(quotation.amendmentAwaitsCustomer
        ? [one('CUSTOMER_HAS_NOT_AGREED')]
        : []),
      ...(application === null
        ? [one('APPLICATION_NOT_SENT')]
        : application.answer === 'ACCEPTED'
          ? []
          : [one('APPLICATION_NOT_ACCEPTED')]),
    ],
  };
  const notStated: Partial<Record<IssueCheck, boolean>> = {
    COVERAGE: quotedSums.length === 0,
    LIMITS: quotedLimits.length === 0,
    PERIOD: period === null,
  };
  return ISSUE_CHECKS.map((check) => ({
    check,
    passed: found[check].length === 0,
    differences: found[check],
    notStated: notStated[check] ?? false,
  }));
}

/** What a policy cannot be issued without, whatever the quotation says. */
export type FormFault =
  | 'POLICY_NUMBER'
  | 'ISSUED_ON'
  | 'INCEPTION_DATE'
  | 'EXPIRY_DATE'
  | 'ENDS_BEFORE_IT_STARTS'
  | 'PREMIUM'
  | 'TAXES'
  | 'FEES'
  | 'SUMS_INSURED'
  | 'LIMITS'
  | 'DEDUCTIBLE'
  | 'INSURED'
  | 'LOSS_PERIOD_UNIT'
  | 'BENEFICIARY_SHARES'
  | 'INSTALMENTS'
  | 'INSTALMENT_DATES'
  | 'INSTALMENTS_DO_NOT_ADD_UP'
  | 'CORRECTION_NOTE'
  | 'PARTY_WITHOUT_A_NAME';

/** An instalment list past this is a mistaken entry (module 7's own ceiling). */
export const GATE_MAX_INSTALMENTS = 24;

const SHARE = /^(?!0+(\.0+)?$)(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/;

function sharesAreWhole(parties: readonly GateParty[]): boolean {
  const shares = parties
    .filter((p) => p.role === 'BENEFICIARY')
    .map((p) => p.sharePercent);
  const written = shares.filter((s): s is string => s !== null);
  if (written.length === 0) return true;
  if (written.length !== shares.length) return false;
  if (written.some((s) => !SHARE.test(s))) return false;
  return (
    written.reduce((sum, s) => sum + Math.round(Number(s) * 100), 0) === 10_000
  );
}

/** The total the instalments must come to, or null while the three amounts are not figures. */
export function formTotal(form: PolicyForm): MoneyInput | null {
  const parts = [form.premium, form.taxes || '0', form.fees || '0'].map((v) =>
    v.trim(),
  );
  if (parts.some((v) => !MONEY_STRING.test(v))) return null;
  return addMoney(...parts);
}

export function formFaults(
  form: PolicyForm,
  options: { isCorrection: boolean; today: Date },
): FormFault[] {
  const faults: FormFault[] = [];
  const money = (v: string) => MONEY_STRING.test(v.trim());
  if (form.policyNumber.trim().length < 2) faults.push('POLICY_NUMBER');
  if (form.issuedOn === '' || form.issuedOn > dayText(options.today)) {
    faults.push('ISSUED_ON');
  }
  if (form.inceptionDate === '') faults.push('INCEPTION_DATE');
  if (form.expiryDate === '') faults.push('EXPIRY_DATE');
  if (
    form.inceptionDate !== '' &&
    form.expiryDate !== '' &&
    form.expiryDate <= form.inceptionDate
  ) {
    faults.push('ENDS_BEFORE_IT_STARTS');
  }
  if (!money(form.premium) || compareMoney(form.premium.trim(), '0') <= 0) {
    faults.push('PREMIUM');
  }
  if (form.taxes.trim() !== '' && !money(form.taxes)) faults.push('TAXES');
  if (form.fees.trim() !== '' && !money(form.fees)) faults.push('FEES');
  if (form.deductible.trim() !== '' && !money(form.deductible)) {
    faults.push('DEDUCTIBLE');
  }
  const whole = (list: CoverFigure[]) =>
    list.length > 0 &&
    list.every((f) => f.code.trim() !== '' && money(f.amount));
  if (!whole(form.sumsInsured)) faults.push('SUMS_INSURED');
  if (!whole(form.limits)) faults.push('LIMITS');
  if (!form.parties.some((p) => p.role === 'INSURED' && words(p.fullName))) {
    faults.push('INSURED');
  }
  if (form.parties.some((p) => words(p.fullName) === '')) {
    faults.push('PARTY_WITHOUT_A_NAME');
  }
  if (
    (form.content.lossReportingPeriod === null) !==
    (form.content.lossReportingUnit === null)
  ) {
    faults.push('LOSS_PERIOD_UNIT');
  }
  if (!sharesAreWhole(form.parties)) faults.push('BENEFICIARY_SHARES');

  const rows = form.instalments;
  const total = formTotal(form);
  if (
    rows.length === 0 ||
    rows.length > GATE_MAX_INSTALMENTS ||
    rows.some(
      (r) =>
        r.dueDate === '' ||
        !money(r.amount) ||
        compareMoney(r.amount.trim(), '0') <= 0,
    )
  ) {
    faults.push('INSTALMENTS');
  } else {
    // The first is due on the issue day or after it, and each after the one before.
    if (
      rows.some(
        (r, i) =>
          (i === 0 && form.issuedOn !== '' && r.dueDate < form.issuedOn) ||
          (i > 0 && r.dueDate <= rows[i - 1].dueDate),
      )
    ) {
      faults.push('INSTALMENT_DATES');
    }
    if (
      total !== null &&
      compareMoney(sumMoney(rows.map((r) => r.amount.trim())), total) !== 0
    ) {
      faults.push('INSTALMENTS_DO_NOT_ADD_UP');
    }
  }
  if (options.isCorrection && words(form.correctionNote).length < 10) {
    faults.push('CORRECTION_NOTE');
  }
  return faults;
}

const day = (text: string | null): Date | null =>
  text === null || text === '' ? null : new Date(`${text}T00:00:00.000Z`);

/** What of art. 7 the company left empty. The office is told before it receives; it stops nobody. */
export function gateMissingContent(
  content: GateContractContent,
  parties: readonly GateParty[],
): ContractContentKey[] {
  return missingContractContent(
    {
      ...content,
      concludedOn: day(content.concludedOn),
      insurerSignedOn: day(content.insurerSignedOn),
      insuredSignedOn: day(content.insuredSignedOn),
    },
    // `sharePercent` is module 8's field on this input; until it is there nothing reads it.
    parties.map((p) => ({ ...p })),
  );
}

/** What the company sees first: the quotation it priced, as a policy. */
export function prefilledForm(input: {
  customerName: string;
  quotation: SelectedQuotation;
  application: IssueFacts['application'];
  insurerAddress: string | null;
  today: Date;
}): PolicyForm {
  const { quotation } = input;
  const period = agreedPeriod(input);
  const total = addMoney(quotation.premium, quotation.taxes, quotation.fees);
  return {
    policyNumber: '',
    issuedOn: dayText(input.today),
    inceptionDate: period ? dayText(period.from) : '',
    expiryDate: period ? dayText(period.to) : '',
    premium: formatPlain(quotation.premium),
    taxes: formatPlain(quotation.taxes),
    fees: formatPlain(quotation.fees),
    sumsInsured: coverFigures(quotation.sumsInsured),
    limits: coverFigures(quotation.limits),
    namedPerils: [...quotation.namedPerils],
    extensions: [...quotation.extensions],
    deductible:
      quotation.deductible === null ? '' : formatPlain(quotation.deductible),
    exclusions: quotation.exclusions ?? '',
    conditions: quotation.conditions ?? '',
    content: { ...EMPTY_CONTENT, insurerAddress: input.insurerAddress },
    parties: [
      {
        role: 'INSURED',
        fullName: input.customerName,
        address: null,
        sharePercent: null,
      },
    ],
    instalments: [
      { amount: formatPlain(total), dueDate: dayText(input.today) },
    ],
    splitReason: '',
    correctionNote: '',
  };
}

/** A figure as a person types it: three places, no currency and no separators. */
const formatPlain = (value: MoneyInput): string => toMoney(value).toFixed(3);
