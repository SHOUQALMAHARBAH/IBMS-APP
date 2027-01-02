// MODULE 11 — the audit screen: whose record a row is, what changed in it, and what stood there.
//
// ⚠️ EVERY ARABIC STRING HERE WAS WRITTEN BY THE ENGINEER (owner decisions 180 and 191) and is
// registered for the owner to read and change in `docs/arabic-written-by-engineer.md` §٧٠.
import { RECORD_FIELD_WORDS, RECORD_KIND_WORDS } from '@ibms/db/record-words';

type Words = Readonly<Record<string, readonly [string, string]>>;
type Keyed<P extends string, W> = {
  readonly [K in keyof W & string as `${P}${Capitalize<K>}`]: string;
};

const keyed = <P extends string, W extends Words>(
  prefix: P,
  words: W,
  language: 0 | 1,
) =>
  Object.fromEntries(
    Object.entries(words).map(([name, both]) => [
      `${prefix}${name[0].toUpperCase()}${name.slice(1)}`,
      both[language],
    ]),
  ) as Keyed<P, W>;

/** The names of records and fields live in `packages/db`, where the api reads them too. */
const recordWords = (language: 0 | 1) => ({
  ...keyed('m11aKind', RECORD_KIND_WORDS, language),
  ...keyed('m11aField', RECORD_FIELD_WORDS, language),
});

export const MODULE11_AUDIT = {
  AR: {
    // ── the screen ──
    m11aCustomerNumberFilter: 'رقم العميل',
    m11aCustomerNumberHint: 'مثلاً 50',
    m11aCustomerNumberInvalid: 'اكتب رقم العميل بالأرقام فقط.',
    m11aCustomerNumberUnknown:
      'لا يوجد عميل بالرقم {الرقم} في مكتبك. تأكد من الرقم في ملف العميل.',
    m11aNoneMatched:
      'لا يوجد ما يطابق بحثك. غيّر الخانات أو وسّع المدة ثم استعرض من جديد.',
    m11aColChanged: 'ما تغيّر',
    m11aMoreFields: 'و{العدد} غيرها',
    m11aOtherField: 'خانة أخرى',
    m11aOtherRecord: 'سجل آخر',
    m11aDetails: 'التفاصيل',
    m11aDetailsHeading: 'تفاصيل السجل',
    m11aDetailsLoading: 'جارٍ فتح التفاصيل…',
    m11aDetailsLoadError: 'تعذّر فتح التفاصيل — حاول مرة أخرى.',
    m11aDetailsRefusalAct: 'فتح تفاصيل السجل',
    m11aDetailsRecorded: 'يُسجَّل في السجل أنك فتحت هذه التفاصيل.',
    m11aDetailsNoChanges: 'لم تتغيّر خانات في هذا الإجراء.',
    m11aWho: 'من',
    m11aWhen: 'متى',
    m11aWhat: 'الإجراء',
    m11aOnWhat: 'السجل',
    m11aCustomer: 'العميل',
    m11aBefore: 'قبل',
    m11aAfter: 'بعد',
    m11aEmptyValue: 'بلا قيمة',
    m11aNotPermitted: 'لا تملك صلاحية الاطلاع عليه',
    m11aErased: 'مُحي مع بيانات العميل',
    m11aNotKept: 'لم يُحفظ نصّه',
    m11aStoredWord: 'قيمة محفوظة بلا تسمية',

    ...recordWords(0),
  },
  EN: {
    // ── the screen ──
    m11aCustomerNumberFilter: 'Customer number',
    m11aCustomerNumberHint: 'For example 50',
    m11aCustomerNumberInvalid: 'Type the customer number in digits only.',
    m11aCustomerNumberUnknown:
      'No customer in your office has the number {الرقم}. Check it in the customer file.',
    m11aNoneMatched:
      'Nothing matches your search. Change the fields or widen the dates and browse again.',
    m11aColChanged: 'What changed',
    m11aMoreFields: 'and {العدد} more',
    m11aOtherField: 'Another field',
    m11aOtherRecord: 'Another record',
    m11aDetails: 'Details',
    m11aDetailsHeading: 'Entry details',
    m11aDetailsLoading: 'Opening the details…',
    m11aDetailsLoadError: 'The details could not be opened — try again.',
    m11aDetailsRefusalAct: 'opening the details of an entry',
    m11aDetailsRecorded: 'That you opened these details is itself recorded.',
    m11aDetailsNoChanges: 'This act changed no fields.',
    m11aWho: 'Who',
    m11aWhen: 'When',
    m11aWhat: 'Act',
    m11aOnWhat: 'Record',
    m11aCustomer: 'Customer',
    m11aBefore: 'Before',
    m11aAfter: 'After',
    m11aEmptyValue: 'No value',
    m11aNotPermitted: 'You do not have permission to see it',
    m11aErased: 'Erased with the customer’s data',
    m11aNotKept: 'Its text was not kept',
    m11aStoredWord: 'A stored value with no wording',

    ...recordWords(1),
  },
} as const;
