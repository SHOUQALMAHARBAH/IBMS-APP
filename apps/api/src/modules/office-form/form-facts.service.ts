import { Injectable } from '@nestjs/common';
import type {
  ApplicationKind,
  Customer,
  OfficeFormFieldType,
  OfficeFormItem,
} from '@ibms/db';
import { CountryRepository } from '../../repositories/country.repository';
import { FilledFormRepository } from '../../repositories/filled-form.repository';
import { insurerPrintedName } from '../../repositories/insurer-identity';
import { pickCurrentTerm } from '../compliance-risk/broker-license.config';
import { isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { decryptEntityFields } from '../security/encrypted-fields';
import { EncryptionService } from '../security/encryption.service';
import { TABLE_MEANING } from './meaning.config';

/** What the system already knows, by the word each box carries. */
export interface FormFacts {
  one: Map<string, string>;
  /** `driver`, `insured`, `beneficiary` → one entry for each person. */
  rows: Map<string, Map<string, string>[]>;
}

const INSURED_ROLES: Readonly<Record<string, string>> = {
  driver_motor_fleet: 'driver',
  employee_group_medical: 'insured',
  beneficiary_life: 'beneficiary',
};

/** What an earlier application may answer again. Nothing medical is among them, ever. */
const SAID_BEFORE = /^(customer|licence)\./u;
const SAID_BEFORE_ON_THIS_LINE =
  /^(vehicle|risk|driver|insured|beneficiary|cover\.(type|extras|period|sumInsured|class))/u;
const THREE_YEARS_MS = 3 * 365.25 * 86_400_000;

const nextDay = (day: Date) => new Date(day.getTime() + 86_400_000);

/** «Yes» among the two words the paper prints, whichever they are. */
const SAYS_NO = /^(لا|no)(\s|$)/iu;

/** A fact as one box of one paper takes it, or nothing when that box has no place for it. */
export function factInBox(
  item: {
    dataType: OfficeFormFieldType | null;
    options: readonly string[];
    meaning: string | null;
  },
  fact: string | undefined,
): string {
  if (fact === undefined || fact === '') return '';
  if (item.options.length === 0) return fact;
  if (fact === 'YES' || fact === 'NO') {
    return item.options.find((o) => SAYS_NO.test(o) === (fact === 'NO')) ?? '';
  }
  if (item.meaning === 'customer.kind') {
    const named =
      fact === 'INDIVIDUAL'
        ? /فرد|individual/iu
        : /شركة|مؤسسة|compan|corporate/iu;
    return item.options.find((o) => named.test(o)) ?? '';
  }
  const chosen = fact.split('\n').filter((c) => item.options.includes(c));
  return chosen.join('\n');
}

/** OWNER DECISION 245, PART 1 ITEM 3 — opening a form fills what the customer's file already holds. */
@Injectable()
export class FormFactsService {
  constructor(
    private readonly rows: FilledFormRepository,
    private readonly countries: CountryRepository,
    private readonly encryption: EncryptionService,
  ) {}

  async office(organizationId: string) {
    const [office, licences] = await this.rows.officeFacts(organizationId);
    return {
      name: office.legalNameAr || office.legalName,
      licence: pickCurrentTerm(licences)?.licenseNumber ?? '',
    };
  }

  /** The customer's own facts, opening nothing encrypted that no box asks for. */
  async customer(
    customer: Customer,
    wanted: ReadonlySet<string>,
    actorId: string,
  ): Promise<Map<string, string>> {
    const one = new Map<string, string>();
    const put = (meaning: string, value: string | null | undefined) => {
      if (value && wanted.has(meaning)) one.set(meaning, value);
    };
    const individual = customer.customerType === 'INDIVIDUAL';
    put('customer.kind', customer.customerType);
    put('customer.name', customer.legalName);
    put(
      'customer.birthDate',
      customer.dateOfBirth && isoDay(customer.dateOfBirth),
    );
    put(
      'customer.address',
      (individual ? customer.currentAddress : null) ??
        customer.registeredAddress,
    );
    put(
      'customer.registrationNumber',
      individual ? null : customer.registrationNumber,
    );
    if (wanted.has('customer.nationality'))
      put(
        'customer.nationality',
        await this.countries.nameArForCode(customer.nationality),
      );
    const sealed = {
      nationalIdEnc:
        individual && wanted.has('customer.nationalNumber')
          ? customer.nationalIdEnc
          : null,
      contactPhoneEnc: wanted.has('customer.mobile')
        ? customer.contactPhoneEnc
        : null,
      contactEmailEnc: wanted.has('customer.email')
        ? customer.contactEmailEnc
        : null,
    };
    if (Object.values(sealed).some(Boolean)) {
      const open = await decryptEntityFields(
        this.encryption,
        'Customer',
        sealed,
        { userId: actorId, entityType: 'Customer', entityId: customer.id },
      );
      put('customer.nationalNumber', open.nationalIdEnc);
      put('customer.mobile', open.contactPhoneEnc);
      put('customer.email', open.contactEmailEnc);
    }
    return one;
  }

  async forApplication(input: {
    organizationId: string;
    customer: Customer;
    line: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    };
    applicationKind: ApplicationKind;
    policyId: string | null;
    wanted: ReadonlySet<string>;
    actorId: string;
  }): Promise<FormFacts> {
    const { customer, wanted, actorId } = input;
    const [office, one, [signatory, pep, people], policies, policy, earlier] =
      await Promise.all([
        this.office(input.organizationId),
        this.customer(customer, wanted, actorId),
        this.rows.customerFacts(customer.id),
        this.rows.policiesOnLine(customer.id, input.line),
        input.policyId === null ? null : this.rows.policy(input.policyId),
        this.rows.earlierOf(customer.id),
      ]);
    const put = (meaning: string, value: string | null | undefined) => {
      if (value && wanted.has(meaning) && !one.has(meaning))
        one.set(meaning, value);
    };
    const today = todayInJordan();
    put('application.date', isoDay(today));
    put('office.name', office.name);
    put('office.licence', office.licence);
    put('customer.signatory', signatory?.fullName);
    if (pep?.answer === 'YES' || pep?.answer === 'NO')
      put('customer.pep', pep.answer);
    put('customer.pepDetails', pep?.position);

    // The policy this is about; else the last one on this line, here or through another broker.
    const last =
      policy !== null
        ? { ends: policy.expiryDate, insurer: policy.insurer }
        : [
            ...policies.here.slice(0, 1).map((p) => ({
              ends: p.expiryDate,
              insurer: p.insurer,
            })),
            ...(policies.elsewhere
              ? [
                  {
                    ends: policies.elsewhere.endsOn as Date | null,
                    insurer: policies.elsewhere.insurer,
                  },
                ]
              : []),
          ].sort(
            (a, b) => (b.ends?.getTime() ?? 0) - (a.ends?.getTime() ?? 0),
          )[0];
    if (last !== undefined) {
      put('previous.insured', 'YES');
      put('previous.insurer', insurerPrintedName(last.insurer));
      put('previous.endedOn', last.ends && isoDay(last.ends));
      // Only what this office saw: with a policy held elsewhere in between, it is not for us to count.
      if (policies.here.length > 0 && policies.elsewhere === null) {
        const since = today.getTime() - THREE_YEARS_MS;
        put(
          'previous.claimsCount',
          String(
            policies.here
              .flatMap((p) => p.claims)
              .filter((c) => c.lossDate.getTime() >= since).length,
          ),
        );
      }
    }
    if (input.applicationKind === 'RENEWAL' && policy?.expiryDate)
      put('cover.start', isoDay(nextDay(policy.expiryDate)));

    const rows = await this.people(
      people,
      policy?.parties ?? [],
      wanted,
      actorId,
    );
    await this.saidBefore({ ...input, earlier, one, rows });
    return { one, rows };
  }

  /** The persons of the file, each a line of the table that asks for persons like him. */
  private async people(
    people: Awaited<ReturnType<FilledFormRepository['customerFacts']>>[2],
    beneficiaries: readonly {
      fullName: string;
      sharePercent: { toString(): string } | null;
    }[],
    wanted: ReadonlySet<string>,
    actorId: string,
  ): Promise<FormFacts['rows']> {
    const rows: FormFacts['rows'] = new Map();
    const shares = new Map(
      beneficiaries.map((b) => [
        b.fullName.trim(),
        b.sharePercent?.toString() ?? '',
      ]),
    );
    for (const person of people) {
      const table = INSURED_ROLES[person.role];
      if (!table || ![...wanted].some((m) => m.startsWith(`${table}.`)))
        continue;
      const line = new Map([[`${table}.name`, person.fullName]]);
      if (person.dateOfBirth)
        line.set(`${table}.birthDate`, isoDay(person.dateOfBirth));
      if (person.nationalIdEnc && wanted.has(`${table}.nationalNumber`)) {
        const open = await decryptEntityFields(
          this.encryption,
          'InsuredPerson',
          { nationalIdEnc: person.nationalIdEnc },
          {
            userId: actorId,
            entityType: 'InsuredPerson',
            entityId: person.id,
          },
        );
        if (open.nationalIdEnc)
          line.set(`${table}.nationalNumber`, open.nationalIdEnc);
      }
      if (table === 'beneficiary') {
        const share = shares.get(person.fullName.trim());
        shares.delete(person.fullName.trim());
        // With shares recorded on the policy, whoever is not among them is not a beneficiary of it.
        if (share === undefined && beneficiaries.length > 0) continue;
        if (share) line.set('beneficiary.share', share);
      }
      rows.set(table, [...(rows.get(table) ?? []), line]);
    }
    if (wanted.has('beneficiary.name')) {
      for (const [name, share] of shares) {
        const line = new Map([['beneficiary.name', name]]);
        if (share) line.set('beneficiary.share', share);
        rows.set('beneficiary', [...(rows.get('beneficiary') ?? []), line]);
      }
    }
    return rows;
  }

  private async saidBefore(input: {
    earlier: Awaited<ReturnType<FilledFormRepository['earlierOf']>>;
    line: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    };
    applicationKind: ApplicationKind;
    wanted: ReadonlySet<string>;
    actorId: string;
    one: Map<string, string>;
    rows: FormFacts['rows'];
  }): Promise<void> {
    const { one, rows, wanted } = input;
    for (const form of input.earlier) {
      const sameLine =
        input.applicationKind !== 'NEW' &&
        form.insuranceLineId === input.line.insuranceLineId &&
        form.officeInsuranceLineId === input.line.officeInsuranceLineId;
      const useful = form.answers.filter(({ item }) => {
        const m = item.meaning;
        if (m === null || !wanted.has(m)) return false;
        if (
          !SAID_BEFORE.test(m) &&
          !(sameLine && SAID_BEFORE_ON_THIS_LINE.test(m))
        )
          return false;
        return TABLE_MEANING.test(m)
          ? !rows.has(m.slice(0, m.indexOf('.')))
          : !one.has(m);
      });
      if (useful.length === 0) continue;
      const open = await this.encryption.decryptMany(
        'pii',
        useful.map((a) => a.valueEnc),
        {
          userId: input.actorId,
          entityType: 'FilledForm',
          entityId: form.id,
          field: 'answers',
        },
      );
      const tables = new Map<string, Map<string, string>[]>();
      useful.forEach((answer, i) => {
        const meaning = answer.item.meaning!;
        const value = answer.value ?? open[i];
        if (!value) return;
        if (!TABLE_MEANING.test(meaning)) {
          one.set(meaning, value);
          return;
        }
        const table = meaning.slice(0, meaning.indexOf('.'));
        const lines = tables.get(table) ?? [];
        (lines[answer.rowIndex] ??= new Map()).set(meaning, value);
        tables.set(table, lines);
      });
      for (const [table, lines] of tables)
        rows.set(table, Object.values(lines));
    }
  }
}

/** Every box of a version the facts can fill: item, line and the value as that paper takes it. */
export function prefilledAnswers(
  items: readonly OfficeFormItem[],
  facts: FormFacts,
): { item: OfficeFormItem; rowIndex: number; value: string }[] {
  const out: { item: OfficeFormItem; rowIndex: number; value: string }[] = [];
  for (const item of items) {
    if (
      item.kind !== 'FIELD' ||
      item.hidden ||
      item.meaning === null ||
      item.grade === 'HIGHLY_CONFIDENTIAL'
    )
      continue;
    if (item.groupKey === null) {
      const value = factInBox(item, facts.one.get(item.meaning));
      if (value !== '') out.push({ item, rowIndex: 0, value });
      continue;
    }
    const meaning = item.meaning;
    (facts.rows.get(meaning.slice(0, meaning.indexOf('.'))) ?? []).forEach(
      (line, rowIndex) => {
        const value = factInBox(item, line.get(meaning));
        if (value !== '') out.push({ item, rowIndex, value });
      },
    );
  }
  return out;
}
