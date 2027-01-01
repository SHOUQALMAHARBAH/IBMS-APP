import type {
  FieldGrades,
  Grade,
  GradedField,
} from '../../lib/field-grade/field-grade-api';

const system = (
  of: string,
  ofAr: string,
  rows: [string, string, string, Grade][],
): GradedField[] =>
  rows.map(([field, nameAr, nameEn, grade]) => ({
    id: `${of}.${field}`,
    source: 'SYSTEM',
    of,
    ofAr,
    ofEn: of,
    nameAr,
    nameEn,
    grade,
  }));

export const MOTOR_FORM = 'form-motor';
const FIELDS: GradedField[] = [
  {
    id: 'item-1',
    source: 'FORM',
    of: MOTOR_FORM,
    ofAr: 'طلب تأمين مركبات',
    ofEn: 'طلب تأمين مركبات',
    nameAr: 'رقم اللوحة',
    nameEn: 'رقم اللوحة',
    grade: 'CONFIDENTIAL',
  },
  ...system('Customer', 'عميل', [
    ['legalName', 'الاسم القانوني', 'Legal name', 'CONFIDENTIAL'],
    ['nationalIdEnc', 'الرقم الوطني', 'National number', 'CONFIDENTIAL'],
    ['industry', 'القطاع', 'Industry', 'INTERNAL'],
  ]),
  ...system('CustomerDisability', 'معلومة صحية عن عميل', [
    ['needs', 'ما يحتاجه', 'Needs', 'HIGHLY_CONFIDENTIAL'],
  ]),
  ...system('Insurer', 'شركة تأمين', [
    ['name', 'اسم الشركة', 'Company name', 'PUBLIC'],
  ]),
];

/** What the api answers to one address of `/field-grades`. */
export function fieldGrades(address: URL, total?: number): FieldGrades {
  const q = address.searchParams.get('q');
  const of = address.searchParams.get('of');
  const grade = address.searchParams.get('grade');
  const found = FIELDS.filter(
    (f) => (!of || f.of === of) && (!q || f.nameAr.includes(q)),
  );
  const items = found.filter((f) => !grade || f.grade === grade);
  const counted = (g: Grade) => found.filter((f) => f.grade === g).length;
  return {
    items,
    total: total ?? items.length,
    page: Number(address.searchParams.get('page') ?? 0),
    pageSize: 25,
    counts: {
      ALL: found.length,
      PUBLIC: counted('PUBLIC'),
      INTERNAL: counted('INTERNAL'),
      CONFIDENTIAL: counted('CONFIDENTIAL'),
      HIGHLY_CONFIDENTIAL: counted('HIGHLY_CONFIDENTIAL'),
    },
    choices: [...new Map(FIELDS.map((f) => [f.of, f])).values()].map((f) => ({
      of: f.of,
      source: f.source,
      nameAr: f.ofAr,
      nameEn: f.ofEn,
    })),
  };
}
