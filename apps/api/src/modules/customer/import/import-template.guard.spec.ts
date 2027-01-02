import { describe, expect, it } from 'vitest';
import { getMetadataStorage } from 'class-validator';
import { Prisma, type ImportSheet } from '@ibms/db';
import { CreateCustomerDto } from '../dto/create-customer.dto';
import { CreateUboDto } from '../dto/create-ubo.dto';
import { sheetDefinition } from './import-template.config';

/**
 * A CUSTOMER FIELD THAT EXISTS AND IS NOT IN THE TEMPLATE FAILS HERE (module 3 item 7).
 *
 * The record's own columns are read from the schema and the forms' own fields from the create DTOs,
 * so a field added to either is asked about. What is absent on purpose is named below with its
 * reason, and a reason for something that no longer exists fails too.
 */

/** The template's own name for a column, where the two differ. */
const CALLED: Readonly<Record<string, string>> = {
  legalFormCode: 'legalForm',
  ownerUserId: 'responsibleEmployee',
  customerId: 'companyRegistrationNumber',
};

const COMPOSED = 'مركَّب من الأسماء الأربعة';
const SYSTEM = 'يكتبه النظام';

const ON_THE_FILE = 'تُكتَب في ملف العميل';
const OF_THE_OTHER_KINDS = {
  foundingInstrument: ON_THE_FILE,
  registrationAuthority: ON_THE_FILE,
  fundingSources: ON_THE_FILE,
  authorizedSignatory: ON_THE_FILE,
  entityDescription: ON_THE_FILE,
};

const ABSENT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  Customer: {
    id: SYSTEM,
    organizationId: SYSTEM,
    status: SYSTEM,
    source: SYSTEM,
    classification: SYSTEM,
    createdAt: SYSTEM,
    updatedAt: SYSTEM,
    passportNumberKey: 'بصمة رقم الجواز',
    nationalIdKey: 'بصمة الرقم الوطني',
    nationalNumberSharedBefore: SYSTEM,
    customerType: 'الورقة نفسها تقول فرد أو شركة',
    prospectId: 'المستورَد لم يمرّ بالبيع',
    // Request 185: the sheet takes the kind; the rest is written on the file before «اعرف عميلك».
    ...OF_THE_OTHER_KINDS,
    // The two the owner named (decision 208 rulings ب and ج).
    disability: 'الإعاقة: من ملف العميل وحده',
    consentRecords: 'الموافقة: تؤخذ من العميل نفسه',
    // Module 12 leftovers (decision 234/2): written on the customer file beside the owners, with
    // who wrote it and when — an act of a person, not a cell of a sheet.
    noBeneficialOwnerReason: 'سبب عدم وجود مالك: يُكتَب في ملف العميل',
    noBeneficialOwnerReasonByUserId: SYSTEM,
    noBeneficialOwnerReasonAt: SYSTEM,
    // Module 11 (owner decision 240): the number is the server's, and the two dates are the record's life.
    customerNumber: SYSTEM,
    blockedOn: SYSTEM,
    identityErasedAt: SYSTEM,
  },
  UltimateBeneficialOwner: {
    id: SYSTEM,
    organizationId: SYSTEM,
    createdAt: SYSTEM,
    passportNumberKey: 'بصمة رقم الجواز',
    fullName: COMPOSED,
  },
  CreateCustomerDto: {
    customerType: 'الورقة نفسها تقول فرد أو شركة',
    prospectId: 'المستورَد لم يمرّ بالبيع',
    ...OF_THE_OTHER_KINDS,
    duplicateNameSamePerson: 'جواب شاشة، لا خانة عميل',
    duplicateNameMatchCount: 'جواب شاشة، لا خانة عميل',
  },
  CreateUboDto: {},
};

const fieldsOf = (...sheets: ImportSheet[]) =>
  new Set(
    sheets.flatMap((s) => sheetDefinition(s).columns.map((c) => c.field)),
  );

function modelFields(name: string): string[] {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name === name);
  if (!model) throw new Error(`no model ${name}`);
  return model.fields
    .filter(
      (f) =>
        f.kind !== 'object' ||
        f.name === 'disability' ||
        f.name === 'consentRecords',
    )
    .map((f) => f.name);
}

function dtoFields(dto: new () => object): string[] {
  return [
    ...new Set(
      getMetadataStorage()
        .getTargetValidationMetadatas(dto, '', false, false)
        .map((m) => m.propertyName),
    ),
  ];
}

const inTemplate = (field: string) =>
  CALLED[field] ?? (field.endsWith('Enc') ? field.slice(0, -3) : field);

const customers = fieldsOf('INDIVIDUALS', 'COMPANIES');
const owners = fieldsOf('OWNERS');

describe.each([
  ['Customer', modelFields('Customer'), customers],
  ['UltimateBeneficialOwner', modelFields('UltimateBeneficialOwner'), owners],
  ['CreateCustomerDto', dtoFields(CreateCustomerDto), customers],
  ['CreateUboDto', dtoFields(CreateUboDto), owners],
] as const)('%s', (source, fields, template) => {
  const absent = ABSENT[source];

  it('has every field in the template, or a named reason why not', () => {
    expect(fields.length).toBeGreaterThan(8);
    expect(
      fields.filter((f) => !template.has(inTemplate(f)) && !(f in absent)),
    ).toEqual([]);
  });

  it('names no exception that is gone, or that the template carries', () => {
    expect(
      Object.keys(absent).filter(
        (f) => !fields.includes(f) || template.has(inTemplate(f)),
      ),
    ).toEqual([]);
  });
});

describe('the other direction', () => {
  it('has no customer column that nothing stores', () => {
    const stored = new Set(modelFields('Customer').map(inTemplate));
    expect([...customers].filter((f) => !stored.has(f))).toEqual([]);
  });

  it('has no owner column that nothing stores', () => {
    const stored = new Set(
      modelFields('UltimateBeneficialOwner').map(inTemplate),
    );
    expect([...owners].filter((f) => !stored.has(f))).toEqual([]);
  });

  it('names disability and consent, and no sheet asks for either', () => {
    expect(ABSENT.Customer).toHaveProperty('disability');
    expect(ABSENT.Customer).toHaveProperty('consentRecords');
    const words = (
      ['INDIVIDUALS', 'COMPANIES', 'OWNERS', 'POLICIES'] as const
    ).flatMap((s) =>
      sheetDefinition(s).columns.flatMap((c) => [c.ar, c.en.toLowerCase()]),
    );
    expect(words.filter((w) => /إعاقة|موافقة|disab|consent/.test(w))).toEqual(
      [],
    );
  });
});
