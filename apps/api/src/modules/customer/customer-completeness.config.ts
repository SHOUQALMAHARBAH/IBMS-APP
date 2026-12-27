import type { Prisma } from '@ibms/db';

/**
 * 🔴 WHAT A COMPLETE CUSTOMER FILE HOLDS — MODULE 3, OWNER DECISIONS 208-أ AND 213/1.
 *
 * ONE list, four readers, so they cannot disagree about one customer:
 *
 *   1. KYC approval refuses and names what is missing (`KycService.decide`);
 *   2. the customer list's «ملفه ناقص» filter, which runs in the DATABASE (`incompleteFileWhere`);
 *   3. the customer file, which shows the same names;
 *   4. the import, which lands an incomplete row and marks it, and policy issuance, which refuses
 *      for an imported customer until the file is complete.
 *
 * Each entry is written twice on purpose — once as a test on a row, once as a database condition —
 * and `module-3-customer-file.e2e-spec.ts` runs both over the same customers and compares.
 *
 * ⛔ NONE OF THESE BLOCKS A SAVE (213/1). ⛔ AND NO SENTENCE BUILT ON THIS LIST SAYS THE LAW OBLIGES
 * THE OFFICE: the instrument the fields come from addresses insurance companies.
 * ⛔ DISABILITY IS NOT HERE AND MUST NOT BE: it is optional and stops nothing (213/3).
 */
export const HOME_NATIONALITY = 'JO';

export interface CompletenessUbo {
  fullName: string;
  nationality: string | null;
  nationalIdEnc: string | null;
  passportNumberEnc: string | null;
  address: string | null;
}

export interface CompletenessCustomer {
  customerType: string;
  dateOfBirth: Date | null;
  nationality: string | null;
  nationalIdEnc: string | null;
  passportNumberEnc: string | null;
  placeOfBirth: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  relationshipPurpose: string | null;
  country: string | null;
  contactPhoneEnc: string | null;
  contactEmailEnc: string | null;
  registrationNumber: string | null;
  registeredAddress: string | null;
  natureOfBusiness: string | null;
  legalFormCode: string | null;
  capitalAmount: unknown;
  registrationDate: Date | null;
  establishmentNationalNumber: string | null;
  seniorManagementNames: readonly string[];
}

export const CUSTOMER_FILE_FIELDS = [
  'dateOfBirth',
  'nationality',
  'nationalId',
  'passportNumber',
  'placeOfBirth',
  'currentAddress',
  'permanentAddress',
  'registrationNumber',
  'registeredAddress',
  'natureOfBusiness',
  'legalForm',
  'capitalAmount',
  'registrationDate',
  'establishmentNationalNumber',
  'seniorManagementNames',
  'relationshipPurpose',
  'country',
  'contactPhone',
  'contactEmail',
] as const;
export type CustomerFileField = (typeof CUSTOMER_FILE_FIELDS)[number];

export const UBO_FILE_FIELDS = [
  'nationality',
  'nationalId',
  'passportNumber',
  'address',
] as const;
export type UboFileField = (typeof UBO_FILE_FIELDS)[number];

/** One missing thing, as data. The words are the web's. */
export interface MissingFileField {
  field: CustomerFileField | UboFileField;
  /** The owner whose record lacks it, or null when it is the customer's own. */
  owner: string | null;
}

/**
 * The missing fields inside a refusal, whose `params` carry only text: one per line, an owner's own
 * field as `field@name`. The web splits it back and writes each field's Arabic label.
 */
export function encodeMissingFields(
  missing: readonly MissingFileField[],
): string {
  return missing
    .map((m) => (m.owner === null ? m.field : `${m.field}@${m.owner}`))
    .join('\n');
}

const blank = (v: unknown): boolean =>
  v === null || v === undefined || v === '';

type Where = Prisma.CustomerWhereInput;
interface Rule {
  field: CustomerFileField;
  kinds: readonly ('INDIVIDUAL' | 'CORPORATE')[];
  missing: (c: CompletenessCustomer) => boolean;
  where: Where;
}

type TextColumn =
  | 'nationalIdEnc'
  | 'passportNumberEnc'
  | 'nationality'
  | 'placeOfBirth'
  | 'currentAddress'
  | 'permanentAddress'
  | 'relationshipPurpose'
  | 'country'
  | 'contactPhoneEnc'
  | 'contactEmailEnc'
  | 'registrationNumber'
  | 'registeredAddress'
  | 'natureOfBusiness'
  | 'legalFormCode'
  | 'establishmentNationalNumber';

/** Every write path stores NULL for an empty box; `''` is covered for rows written before it did. */
const emptyColumn = (column: TextColumn): Where => ({
  OR: [{ [column]: null }, { [column]: '' }],
});

const BOTH = ['INDIVIDUAL', 'CORPORATE'] as const;
const PERSON = ['INDIVIDUAL'] as const;
const COMPANY = ['CORPORATE'] as const;

const text = (
  field: CustomerFileField,
  kinds: Rule['kinds'],
  column: TextColumn,
): Rule => ({
  field,
  kinds,
  missing: (c) => blank(c[column]),
  where: emptyColumn(column),
});

const RULES: readonly Rule[] = [
  {
    field: 'dateOfBirth',
    kinds: PERSON,
    missing: (c) => c.dateOfBirth === null,
    where: { dateOfBirth: null },
  },
  text('nationality', BOTH, 'nationality'),
  // A Jordanian gives a national number; anybody else gives a passport. Until the nationality is
  // known neither is asked for by name — the nationality itself is what is missing.
  {
    field: 'nationalId',
    kinds: PERSON,
    missing: (c) =>
      c.nationality === HOME_NATIONALITY && blank(c.nationalIdEnc),
    where: {
      nationality: HOME_NATIONALITY,
      ...emptyColumn('nationalIdEnc'),
    },
  },
  {
    field: 'passportNumber',
    kinds: PERSON,
    missing: (c) =>
      !blank(c.nationality) &&
      c.nationality !== HOME_NATIONALITY &&
      blank(c.passportNumberEnc),
    where: {
      nationality: { notIn: [HOME_NATIONALITY, ''] },
      ...emptyColumn('passportNumberEnc'),
    },
  },
  text('placeOfBirth', PERSON, 'placeOfBirth'),
  text('currentAddress', PERSON, 'currentAddress'),
  text('permanentAddress', PERSON, 'permanentAddress'),
  text('registrationNumber', COMPANY, 'registrationNumber'),
  text('registeredAddress', COMPANY, 'registeredAddress'),
  text('natureOfBusiness', COMPANY, 'natureOfBusiness'),
  text('legalForm', COMPANY, 'legalFormCode'),
  {
    field: 'capitalAmount',
    kinds: COMPANY,
    missing: (c) => c.capitalAmount === null,
    where: { capitalAmount: null },
  },
  {
    field: 'registrationDate',
    kinds: COMPANY,
    missing: (c) => c.registrationDate === null,
    where: { registrationDate: null },
  },
  text('establishmentNationalNumber', COMPANY, 'establishmentNationalNumber'),
  {
    field: 'seniorManagementNames',
    kinds: COMPANY,
    missing: (c) => c.seniorManagementNames.length === 0,
    where: { seniorManagementNames: { isEmpty: true } },
  },
  text('relationshipPurpose', BOTH, 'relationshipPurpose'),
  text('country', BOTH, 'country'),
  text('contactPhone', BOTH, 'contactPhoneEnc'),
  text('contactEmail', BOTH, 'contactEmailEnc'),
];

type UboWhere = Prisma.UltimateBeneficialOwnerWhereInput;
const emptyUbo = (
  column: 'nationality' | 'nationalIdEnc' | 'passportNumberEnc' | 'address',
): UboWhere => ({ OR: [{ [column]: null }, { [column]: '' }] });

const UBO_RULES: readonly {
  field: UboFileField;
  missing: (u: CompletenessUbo) => boolean;
  where: UboWhere;
}[] = [
  {
    field: 'nationality',
    missing: (u) => blank(u.nationality),
    where: emptyUbo('nationality'),
  },
  {
    field: 'nationalId',
    missing: (u) =>
      u.nationality === HOME_NATIONALITY && blank(u.nationalIdEnc),
    where: { nationality: HOME_NATIONALITY, ...emptyUbo('nationalIdEnc') },
  },
  {
    field: 'passportNumber',
    missing: (u) =>
      !blank(u.nationality) &&
      u.nationality !== HOME_NATIONALITY &&
      blank(u.passportNumberEnc),
    where: {
      nationality: { notIn: [HOME_NATIONALITY, ''] },
      ...emptyUbo('passportNumberEnc'),
    },
  },
  {
    field: 'address',
    missing: (u) => blank(u.address),
    where: emptyUbo('address'),
  },
];

/** What this file lacks, in the order the screen lists it. Empty means complete. */
export function missingFileFields(
  customer: CompletenessCustomer,
  ubos: readonly CompletenessUbo[],
): MissingFileField[] {
  const kind =
    customer.customerType === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'CORPORATE';
  const own = RULES.filter(
    (r) => r.kinds.includes(kind) && r.missing(customer),
  ).map((r) => ({ field: r.field, owner: null }));
  if (kind === 'INDIVIDUAL') return own;
  return [
    ...own,
    ...ubos.flatMap((u) =>
      UBO_RULES.filter((r) => r.missing(u)).map((r) => ({
        field: r.field,
        owner: u.fullName,
      })),
    ),
  ];
}

/** The same question, asked of the database: rows whose file lacks at least one thing. */
export function incompleteFileWhere(): Where {
  const forKind = (kind: 'INDIVIDUAL' | 'CORPORATE'): Where[] =>
    RULES.filter((r) => r.kinds.includes(kind)).map((r) => r.where);
  return {
    OR: [
      { customerType: 'INDIVIDUAL', OR: forKind('INDIVIDUAL') },
      {
        customerType: 'CORPORATE',
        OR: [
          ...forKind('CORPORATE'),
          { ubos: { some: { OR: UBO_RULES.map((r) => r.where) } } },
        ],
      },
    ],
  };
}
