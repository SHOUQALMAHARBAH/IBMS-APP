import { quantizeMoney, type MoneyInput } from './money.util';

/**
 * AN AMOUNT OF DINARS IN WORDS, for a receipt and a payment voucher.
 *
 * The figure is split as a decimal string, never as a float. Dinar, fils, thousand and million are all
 * masculine, so one set of numerals serves: one and two are said by the noun itself («دينار واحد»,
 * «ديناران»), three to ten take the plural, eleven to ninety-nine the singular in the accusative, and a
 * round hundred or thousand the singular after it («مئتا ألف دينار»).
 */
interface Counted {
  one: string;
  two: string;
  /** «ألفا دينار»: the noon falls where the next word belongs to it. */
  twoJoined: string;
  /** Three to ten. */
  few: string;
  /** Eleven to ninety-nine. */
  many: string;
  /** After a round hundred, and where the next word belongs to it. */
  bare: string;
}

const DINAR: Counted = {
  one: 'دينار واحد',
  two: 'ديناران',
  twoJoined: 'ديناران',
  few: 'دنانير',
  many: 'ديناراً',
  bare: 'دينار',
};
const FILS: Counted = {
  one: 'فلس واحد',
  two: 'فلسان',
  twoJoined: 'فلسان',
  few: 'فلوس',
  many: 'فلساً',
  bare: 'فلس',
};
/** From the largest; the last group is the units and has no noun of its own. */
const SCALES: readonly Counted[] = [
  scale('تريليون', 'تريليونات'),
  scale('مليار', 'مليارات'),
  scale('مليون', 'ملايين'),
  scale('ألف', 'آلاف'),
];

function scale(noun: string, few: string): Counted {
  return {
    one: noun,
    two: `${noun}ان`,
    twoJoined: `${noun}ا`,
    few,
    many: `${noun}اً`,
    bare: noun,
  };
}

const UNITS = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
];
const TENS = [
  '',
  '',
  'عشرون',
  'ثلاثون',
  'أربعون',
  'خمسون',
  'ستون',
  'سبعون',
  'ثمانون',
  'تسعون',
];
const HUNDREDS = [
  '',
  'مئة',
  'مئتان',
  'ثلاثمئة',
  'أربعمئة',
  'خمسمئة',
  'ستمئة',
  'سبعمئة',
  'ثمانمئة',
  'تسعمئة',
];
const AND = ' و';

/** Three to ninety-nine. */
function belowHundred(n: number): string {
  if (n <= 12) return UNITS[n];
  if (n < 20) return `${UNITS[n - 10]} عشر`;
  const unit = n % 10;
  const ten = TENS[Math.floor(n / 10)];
  return unit === 0 ? ten : `${UNITS[unit]}${AND}${ten}`;
}

/**
 * One group of three digits with what it counts, in the parts that «و» joins. `joined`: the next word
 * belongs to this one («ألفا دينار»), so its noon and its tanween fall.
 */
function counted(n: number, noun: Counted, joined: boolean): string[] {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (rest < 3) {
    // «مئة ألف وألفان»: the noun is said for the hundred, and again for the one or two left over.
    const hundred = hundreds === 2 ? 'مئتا' : HUNDREDS[hundreds];
    return [
      ...(hundreds > 0 ? [`${hundred} ${noun.bare}`] : []),
      ...(rest === 1 ? [noun.one] : []),
      ...(rest === 2 ? [joined ? noun.twoJoined : noun.two] : []),
    ];
  }
  const after = rest <= 10 ? noun.few : joined ? noun.bare : noun.many;
  return [
    ...(hundreds > 0 ? [HUNDREDS[hundreds]] : []),
    `${belowHundred(rest)} ${after}`,
  ];
}

/** The whole dinars, the fils, and the dinars in groups of three from the largest. */
function split(amount: MoneyInput): {
  groups: number[];
  dinars: boolean;
  fils: number;
} {
  const value = quantizeMoney(amount);
  if (value.isNegative()) {
    throw new RangeError('A paper never carries an amount below zero.');
  }
  const [whole, fraction] = value.toFixed(3).split('.');
  const size = (SCALES.length + 1) * 3;
  if (whole.length > size) {
    throw new RangeError('The amount is larger than a paper can write.');
  }
  const digits = whole.padStart(size, '0');
  const groups = Array.from({ length: SCALES.length + 1 }, (_, i) =>
    Number(digits.slice(i * 3, i * 3 + 3)),
  );
  return {
    groups,
    dinars: groups.some((n) => n > 0),
    fils: Number(fraction),
  };
}

/** «ألف ومئة وثمانون ديناراً لا غير» */
export function amountInArabicWords(amount: MoneyInput): string {
  const { groups, dinars, fils } = split(amount);
  const parts: string[] = [];
  groups.forEach((n, i) => {
    if (n === 0) return;
    const units = i === groups.length - 1;
    const roundFromHere = groups.slice(i + 1).every((g) => g === 0);
    parts.push(
      ...counted(n, units ? DINAR : SCALES[i], !units && roundFromHere),
    );
    if (!units && roundFromHere) {
      parts.push(`${parts.pop() ?? ''} ${DINAR.bare}`);
    }
  });
  if (!dinars && fils === 0) parts.push('صفر دينار');
  if (fils > 0) parts.push(...counted(fils, FILS, false));
  return `${parts.join(AND)} لا غير`;
}

const EN_UNITS =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const EN_TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(
  ' ',
);
const EN_SCALES = [' trillion', ' billion', ' million', ' thousand', ''];

function englishGroup(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const tail =
    rest < 20
      ? EN_UNITS[rest]
      : `${EN_TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${EN_UNITS[rest % 10]}` : ''}`;
  if (hundreds === 0) return tail;
  return `${EN_UNITS[hundreds]} hundred${rest ? ` and ${tail}` : ''}`;
}

/** The English half of a paper printed in two languages: «One thousand dinars and five hundred fils only». */
export function amountInEnglishWords(amount: MoneyInput): string {
  const { groups, dinars, fils } = split(amount);
  const whole = groups
    .flatMap((n, i) => (n > 0 ? [`${englishGroup(n)}${EN_SCALES[i]}`] : []))
    .join(' ');
  const one = whole === 'one';
  const said = [
    ...(dinars || fils === 0
      ? [`${whole || 'zero'} ${one ? 'dinar' : 'dinars'}`]
      : []),
    ...(fils > 0 ? [`${englishGroup(fils)} fils`] : []),
  ].join(' and ');
  return `${said[0].toUpperCase()}${said.slice(1)} only`;
}
