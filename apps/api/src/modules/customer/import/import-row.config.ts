import {
  ENTITY_FIELDS,
  fileKindOf,
  kindHoldsField,
  type ImportSheet,
} from '@ibms/db';
import { MONEY_STRING } from '../../../common/dto.util';
import { composeFullName } from '../../../common/person-name.util';
import { HOME_NATIONALITY } from '../customer-completeness.config';
import {
  isJordanianNationalNumber,
  MAX_SENIOR_MANAGERS,
} from '../dto/screening-identity.dto-parts';
import {
  EXAMPLE_PREFIX,
  foldWord,
  latinDigits,
  sheetDefinition,
  type ImportColumn,
  type ImportListItem,
  type ImportLists,
} from './import-template.config';

/**
 * ONE ROW AGAINST THE RULES (owner decision 208-أ): «يُرفض الصف فقط لخطأ أو تكرار».
 *
 * An EMPTY cell is not an error, except the few without which there is nothing to write. A WRONG cell
 * always is: ⛔ it is never dropped so that the rest of the row can land, because the office would then
 * read «دخل» about a row whose passport number quietly did not.
 *
 * Duplicates need the database and are asked by the service, with codes from the same list.
 */
export const IMPORT_REASON = {
  // ---- an error ----
  REQUIRED: {
    ar: 'أدخل {field}.',
    en: '{field} is required.',
  },
  UNKNOWN_CHOICE: {
    ar: '{field}: القيمة ليست في القائمة. اختر واحدة منها.',
    en: '{field}: this value is not in the list. Choose one of them.',
  },
  BAD_DATE: {
    ar: '{field}: التاريخ غير مفهوم. اكتبه سنة-شهر-يوم، مثل \u20662001-05-17\u2069.',
    en: '{field}: the date is not understood. Write it as year-month-day, such as 2001-05-17.',
  },
  DATE_IN_FUTURE: {
    ar: '{field}: التاريخ لم يأتِ بعد.',
    en: '{field}: this date has not come yet.',
  },
  END_BEFORE_START: {
    ar: 'تاريخ النهاية قبل تاريخ البداية.',
    en: 'The end date is before the start date.',
  },
  BAD_NATIONAL_NUMBER: {
    ar: 'الرقم الوطني للأردني 10 أرقام.',
    en: "A Jordanian's national number is 10 digits.",
  },
  TOO_SHORT: {
    ar: '{field}: أقل من {min} أحرف.',
    en: '{field}: shorter than {min} characters.',
  },
  TOO_LONG: {
    ar: '{field}: أطول من {max} حرفاً.',
    en: '{field}: longer than {max} characters.',
  },
  TOO_MANY_NAMES: {
    ar: '{field}: أكثر من {max} اسماً.',
    en: '{field}: more than {max} names.',
  },
  BAD_EMAIL: {
    ar: 'البريد الإلكتروني غير صحيح.',
    en: 'The email address is not valid.',
  },
  BAD_AMOUNT: {
    ar: '{field}: اكتب رقماً فقط، بثلاث منازل عشرية على الأكثر.',
    en: '{field}: write a number only, with three decimals at most.',
  },
  BAD_PERCENT: {
    ar: '{field}: اكتب رقماً من 0 إلى 100.',
    en: '{field}: write a number from 0 to 100.',
  },
  BAD_CELL: {
    ar: '{field}: الخانة فيها رسالة خطأ من إكسل بدل القيمة.',
    en: '{field}: the cell holds an Excel error message instead of a value.',
  },
  STILL_AN_EXAMPLE: {
    ar: `الصف ما زال يبدأ بكلمة «${EXAMPLE_PREFIX}». امسحها من أول خانة.`,
    en: `The row still begins with «${EXAMPLE_PREFIX}». Remove it from the first cell.`,
  },
  NOT_FOR_THIS_KIND: {
    ar: '{field}: لا تُكتَب لهذا النوع من الجهات. افرغها أو غيّر النوع.',
    en: '{field}: not written for this kind of entity. Empty it or change the kind.',
  },
  // ---- a duplicate ----
  NAME_ALREADY_RECORDED: {
    ar: 'في المكتب عميل بهذا الاسم: {name}.',
    en: 'The office already has a customer with this name: {name}.',
  },
  COMPANY_ALREADY_RECORDED: {
    ar: 'في المكتب شركة بهذا الاسم: {name}.',
    en: 'The office already has a company with this name: {name}.',
  },
  REGISTRATION_ALREADY_RECORDED: {
    ar: 'رقم السجل التجاري مسجَّل لشركة أخرى: {name}.',
    en: 'This commercial registration number belongs to another company: {name}.',
  },
  PASSPORT_ALREADY_RECORDED: {
    ar: 'رقم جواز السفر مسجَّل لشخص آخر: {name}.',
    en: 'This passport number is recorded for somebody else: {name}.',
  },
  NATIONAL_NUMBER_ALREADY_RECORDED: {
    ar: 'الرقم الوطني مسجَّل لعميل آخر في المكتب: {name}.',
    en: 'This national number is recorded for another customer of the office: {name}.',
  },
  NATIONAL_NUMBER_TWICE_IN_FILE: {
    ar: 'الرقم الوطني مكتوب أيضاً في الصف {line} لشخص آخر.',
    en: 'This national number is also written on row {line} for somebody else.',
  },
  OWNER_ALREADY_RECORDED: {
    ar: 'هذا المالك مسجَّل على الشركة من قبل: {name}.',
    en: 'This owner is already recorded on the company: {name}.',
  },
  // ---- the row depends on another ----
  OWNER_COMPANY_NOT_FOUND: {
    ar: 'لا توجد شركة بهذا السجل التجاري في الملف ولا في المكتب. إن كان صفّ الشركة مرفوضاً فصحّحه أولاً.',
    en: "No company with this registration number is in the file or in the office. If the company's own row was refused, correct it first.",
  },
  // ---- a policy of the last sheet (decision 213/2) ----
  POLICY_CUSTOMER_NOT_FOUND: {
    ar: 'لا يوجد عميل بهذا الاسم أو الرقم في الملف ولا في المكتب. إن كان صفّ العميل مرفوضاً فصحّحه أولاً.',
    en: "No customer with this name or number is in the file or in the office. If the customer's own row was refused, correct it first.",
  },
  POLICY_CUSTOMER_IS_NOT_ONE: {
    ar: 'أكثر من عميل بهذا الاسم. اكتب رقمه الوطني أو رقم سجله بدل الاسم.',
    en: 'More than one customer has this name. Write the national number or the registration number instead.',
  },
  POLICY_CUSTOMER_IS_CLOSED: {
    ar: 'ملف هذا العميل مغلق لأن علاقته بالمكتب انتهت. سجّل رجوعه أولاً.',
    en: "This customer's file is closed because the relationship ended. Record that they came back first.",
  },
  POLICY_ALREADY_RECORDED: {
    ar: 'في المكتب وثيقة بهذا الرقم.',
    en: 'The office already has a policy with this number.',
  },
  POLICY_ALREADY_WAITS: {
    ar: 'هذا الرقم مكتوب في صف آخر ينتظر الإنشاء.',
    en: 'This number is on another row that waits to be created.',
  },
  POLICY_HAS_ENDED: {
    ar: 'انتهت هذه الوثيقة. تدخل الوثائق السارية وحدها.',
    en: 'This policy has ended. Only policies in force come in.',
  },
  POLICY_END_IS_ITS_START: {
    ar: 'تاريخ النهاية هو تاريخ البداية نفسه.',
    en: 'The end date is the start date itself.',
  },
  POLICY_PREMIUM_IS_ZERO: {
    ar: 'القسط صفر. اكتب قسط الوثيقة.',
    en: 'The premium is zero. Write the premium of the policy.',
  },
  ROW_NOT_SAVED: {
    ar: 'لم يُحفَظ الصف بسبب عطل. جرّبه مرة أخرى.',
    en: 'The row could not be saved because of a fault. Try it again.',
  },
  // ---- landed, and somebody has something to do ----
  EMPLOYEE_NOT_FOUND: {
    ar: 'لا يوجد موظف يعمل في المكتب اليوم بهذا الاسم أو البريد: {typed}.',
    en: 'Nobody working in the office today has this name or email: {typed}.',
  },
  EMPLOYEE_AMBIGUOUS: {
    ar: 'أكثر من موظف بهذا الاسم: {typed}. اكتب البريد بدل الاسم.',
    en: 'More than one employee has this name: {typed}. Write the email instead of the name.',
  },
  NOT_SCREENED: {
    ar: 'دخل العميل ولم يتمّ فحصه على القوائم. أعد الفحص من ملف «اعرف عميلك».',
    en: 'The customer landed and was not screened. Run the screening again from the KYC file.',
  },
  SCREENING_NOT_WHOLE: {
    ar: 'فُحص العميل، وعدد المتشابهين أكثر مما يُعرَض. راجع الفحص من ملف «اعرف عميلك».',
    en: 'The customer was screened and there are more similar names than are shown. Review it from the KYC file.',
  },
} as const satisfies Record<string, { ar: string; en: string }>;

export type ImportReasonCode = keyof typeof IMPORT_REASON;

/** ⛔ Never the refused value itself: a national number must not sit in the clear in a report. */
export interface ImportReason {
  code: ImportReasonCode;
  /** The column's own field name. */
  field?: string;
  params?: Readonly<Record<string, string | number>>;
}

export const DUPLICATE_REASONS: readonly ImportReasonCode[] = [
  'NAME_ALREADY_RECORDED',
  'COMPANY_ALREADY_RECORDED',
  'REGISTRATION_ALREADY_RECORDED',
  'PASSPORT_ALREADY_RECORDED',
  'NATIONAL_NUMBER_TWICE_IN_FILE',
  'OWNER_ALREADY_RECORDED',
  'POLICY_ALREADY_RECORDED',
  'POLICY_ALREADY_WAITS',
];

export function reasonText(
  sheet: ImportSheet,
  reason: ImportReason,
): { ar: string; en: string } {
  const column = sheetDefinition(sheet).columns.find(
    (c) => c.field === reason.field,
  );
  const fill = (text: string, field: string): string => {
    let out = text.split('{field}').join(field);
    for (const [name, value] of Object.entries(reason.params ?? {})) {
      out = out.split(`{${name}}`).join(String(value));
    }
    return out;
  };
  const words = IMPORT_REASON[reason.code];
  return {
    ar: fill(words.ar, column?.ar ?? ''),
    en: fill(words.en, column?.en ?? ''),
  };
}

/** What a row says once read: list values as their codes, dates ISO, names one a line. */
export type ParsedRow = Readonly<Record<string, string>>;

export interface CheckedRow {
  values: ParsedRow;
  reasons: ImportReason[];
}

const EXCEL_ERROR = /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!)$/;
const DIGITS_ONLY = /^\d+$/;

/** One «@», something before it, a dotted domain after it, no spaces. */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@') || /\s/.test(value)) return false;
  const labels = value.slice(at + 1).split('.');
  return labels.length > 1 && labels.every((label) => label !== '');
}

/** `yyyy-mm-dd`, or `null`. Reads year first, or day first with a four-digit year. */
export function readDate(typed: string): string | null {
  const parts = latinDigits(typed)
    .trim()
    .split(/[-/.]/)
    .map((part) => part.trim());
  if (parts.length !== 3 || !parts.every((part) => DIGITS_ONLY.test(part))) {
    return null;
  }
  const [y, m, d] = parts[0].length === 4 ? parts : [...parts].reverse();
  if (y.length !== 4 || m.length > 2 || d.length > 2) return null;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso &&
    Number(y) >= 1900
    ? iso
    : null;
}

function matchChoice(
  typed: string,
  items: readonly ImportListItem[],
): string | null {
  const wanted = foldWord(typed);
  const found = items.find(
    (item) =>
      foldWord(item.ar) === wanted ||
      (item.also ?? []).some((other) => foldWord(other) === wanted),
  );
  return found ? found.value : null;
}

function splitNames(typed: string): string[] {
  return typed
    .split(/[،,;؛\n]/)
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

/** One cell. `value` is what it means; `''` with no reason is an empty cell. */
function readCell(
  column: ImportColumn,
  raw: string,
  lists: ImportLists,
  today: string,
): { value: string; reason?: ImportReason } {
  const { field } = column;
  const typed = (column.digits ? latinDigits(raw) : raw).trim();
  if (typed === '') return { value: '' };
  const bad = (
    code: ImportReasonCode,
    params?: Record<string, string | number>,
  ) => ({ value: '', reason: { code, field, params } });
  if (EXCEL_ERROR.test(typed)) return bad('BAD_CELL');

  switch (column.kind) {
    case 'list': {
      // The employee is matched by the service: an unknown one lands on the importer (213/5).
      if (column.list === 'employees' || !column.list) return { value: typed };
      const value = matchChoice(typed, lists[column.list]);
      return value === null ? bad('UNKNOWN_CHOICE') : { value };
    }
    case 'date': {
      const value = readDate(typed);
      if (value === null) return bad('BAD_DATE');
      const past = field === 'dateOfBirth' || field === 'registrationDate';
      if (past && value > today) return bad('DATE_IN_FUTURE');
      return { value };
    }
    case 'amount': {
      const value = typed.split(/[,،\s]/).join('');
      return MONEY_STRING.test(value) ? { value } : bad('BAD_AMOUNT');
    }
    case 'percent': {
      const value = (typed.endsWith('%') ? typed.slice(0, -1) : typed).trim();
      return /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100
        ? { value }
        : bad('BAD_PERCENT');
    }
    case 'names': {
      const names = splitNames(typed);
      if (names.length > MAX_SENIOR_MANAGERS) {
        return bad('TOO_MANY_NAMES', { max: MAX_SENIOR_MANAGERS });
      }
      if (names.some((name) => name.length < 2)) {
        return bad('TOO_SHORT', { min: 2 });
      }
      if (names.some((name) => name.length > 150)) {
        return bad('TOO_LONG', { max: 150 });
      }
      return { value: names.join('\n') };
    }
    default: {
      if (column.min && typed.length < column.min) {
        return bad('TOO_SHORT', { min: column.min });
      }
      if (column.max && typed.length > column.max) {
        return bad('TOO_LONG', { max: column.max });
      }
      if (field === 'contactEmail' && !looksLikeEmail(typed)) {
        return bad('BAD_EMAIL');
      }
      return { value: typed };
    }
  }
}

/** Every reason at once: a row corrected one fault at a time is a row uploaded five times. */
export function checkRow(input: {
  sheet: ImportSheet;
  cells: Readonly<Record<string, string>>;
  lists: ImportLists;
  /** `yyyy-mm-dd`, the office's own today. */
  today: string;
  startsAsExample?: boolean;
}): CheckedRow {
  const values: Record<string, string> = {};
  const reasons: ImportReason[] = [];
  if (input.startsAsExample) reasons.push({ code: 'STILL_AN_EXAMPLE' });

  for (const column of sheetDefinition(input.sheet).columns) {
    const { value, reason } = readCell(
      column,
      input.cells[column.field] ?? '',
      input.lists,
      input.today,
    );
    values[column.field] = value;
    if (reason) reasons.push(reason);
    else if (value === '' && column.need === 'ROW') {
      reasons.push({ code: 'REQUIRED', field: column.field });
    }
  }

  if (
    values.nationality === HOME_NATIONALITY &&
    values.nationalId &&
    !isJordanianNationalNumber(values.nationalId)
  ) {
    reasons.push({ code: 'BAD_NATIONAL_NUMBER', field: 'nationalId' });
  }
  // Request 185 — what the kind has no place for is refused, never dropped while the row lands.
  const kind = fileKindOf({
    customerType: 'CORPORATE',
    entityKind: values.entityKind,
  });
  if (input.sheet === 'COMPANIES' && kind !== 'INDIVIDUAL') {
    for (const [field, value] of Object.entries(values)) {
      const column = field === 'legalForm' ? 'legalFormCode' : field;
      if (
        value !== '' &&
        ENTITY_FIELDS.some((f) => f === column) &&
        !kindHoldsField(kind, column)
      ) {
        reasons.push({ code: 'NOT_FOR_THIS_KIND', field });
      }
    }
  }
  if (
    input.sheet === 'POLICIES' &&
    values.startDate &&
    values.endDate &&
    values.endDate < values.startDate
  ) {
    reasons.push({ code: 'END_BEFORE_START', field: 'endDate' });
  }
  return { values, reasons };
}

/** The name a report line carries. Read from what was TYPED, so a refused row has one too. */
export function rowNameOf(
  sheet: ImportSheet,
  cells: Readonly<Record<string, string>>,
): string {
  if (sheet === 'COMPANIES') return (cells.legalName ?? '').trim();
  if (sheet === 'POLICIES') return (cells.policyNumber ?? '').trim();
  return composeFullName({
    givenName: cells.givenName ?? '',
    fatherName: cells.fatherName,
    grandfatherName: cells.grandfatherName,
    familyName: cells.familyName ?? '',
  });
}
