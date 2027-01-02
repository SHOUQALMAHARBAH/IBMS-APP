import { Injectable } from '@nestjs/common';
import { CUSTOMER_ENTITY_KINDS } from '@ibms/db';
import { CUSTOMER_KIND_WORDS } from '../../../common/customer-kind-words';
import { SYSTEM_ACCOUNT_EMAIL } from '../../../common/org-context/per-organization.runner';
import { CountryRepository } from '../../../repositories/country.repository';
import { CustomerRepository } from '../../../repositories/customer.repository';
import { InsuranceLineRepository } from '../../../repositories/insurance-line.repository';
import { insurerNamePair } from '../../../repositories/insurer-identity';
import { InsurerRepository } from '../../../repositories/insurer.repository';
import { UserRepository } from '../../../repositories/user.repository';
import { HOME_NATIONALITY } from '../customer-completeness.config';
import {
  CHANNEL_WORDS,
  foldWord,
  LANGUAGE_WORDS,
  YES_NO_WORDS,
  type ImportListItem,
  type ImportLists,
} from './import-template.config';
import type { ImportReason } from './import-row.config';

/** More insurers than one office deals with. */
const INSURERS_MAX = 1_000;

export interface ImportStaff {
  id: string;
  fullName: string;
  email: string;
}

/** The office's own choices, read once per file: the same ones Excel offers and the row is checked by. */
@Injectable()
export class ImportListsService {
  constructor(
    private readonly countries: CountryRepository,
    private readonly customers: CustomerRepository,
    private readonly insurers: InsurerRepository,
    private readonly lines: InsuranceLineRepository,
    private readonly users: UserRepository,
  ) {}

  async load(): Promise<{ lists: ImportLists; staff: ImportStaff[] }> {
    const [countries, legalForms, insurers, standard, additions, staff] =
      await Promise.all([
        this.countries.list(),
        this.customers.listLegalForms(),
        this.insurers.findManyForOffice(
          { isActive: true },
          { take: INSURERS_MAX, skip: 0 },
        ),
        this.lines.listStandard(),
        this.lines.listOfficeAdditions(),
        this.users.findWorkingToday(new Date(), SYSTEM_ACCOUNT_EMAIL),
      ]);
    return {
      staff,
      lists: {
        countries: countries.filter(isOffered).map((c) => ({
          value: c.code,
          ar: c.nameAr,
          en: c.nameEn,
          also: [
            c.nameEn,
            c.code,
            ...(c.code === HOME_NATIONALITY ? ['أردني', 'أردنية'] : []),
          ],
        })),
        legalForms: legalForms.filter(isOffered).map((f) => ({
          value: f.code,
          ar: f.nameAr,
          en: f.nameEn,
          also: [f.nameEn],
        })),
        entityKinds: CUSTOMER_ENTITY_KINDS.map((kind) => ({
          value: kind,
          ar: CUSTOMER_KIND_WORDS[kind],
        })),
        languages: LANGUAGE_WORDS,
        channels: CHANNEL_WORDS,
        yesNo: YES_NO_WORDS,
        employees: staffChoices(staff),
        insurers: insurers.map((insurer) => {
          const { legalName, legalNameAr } = insurerNamePair(insurer);
          return {
            value: insurer.id,
            ar: legalNameAr ?? legalName,
            en: legalName,
            also: [legalName],
          };
        }),
        lines: [
          ...standard
            .filter((line) => line.isActive)
            .map((line) => lineChoice(line, false)),
          ...additions.map((line) => lineChoice(line, true)),
        ],
      },
    };
  }
}

const lineChoice = (
  line: { id: string; nameAr: string; nameEn: string },
  officeOwn: boolean,
): ImportListItem => ({
  value: line.id,
  ar: line.nameAr,
  en: line.nameEn,
  also: [line.nameEn],
  officeOwn,
});

const isOffered = (row: { stopped?: true }) => !row.stopped;

/** Offered by name; by e-mail where two of them share one. */
export function staffChoices(staff: readonly ImportStaff[]): ImportListItem[] {
  const holders = new Map<string, number>();
  for (const { fullName } of staff) {
    const name = foldWord(fullName);
    holders.set(name, (holders.get(name) ?? 0) + 1);
  }
  return staff.map((person) => ({
    value: person.id,
    ar:
      (holders.get(foldWord(person.fullName)) ?? 0) > 1
        ? person.email
        : person.fullName,
  }));
}

/**
 * Module 3 item 9 — by e-mail or by name, among those who work here today.
 *
 * ⛔ An unknown name never refuses the row (decision 213/5): it lands on the importer and the report
 * says so. An empty cell lands there too and is not a fault anybody has to answer.
 */
export function matchEmployee(
  typed: string,
  staff: readonly ImportStaff[],
): { userId: string | null; reason?: ImportReason } {
  const wanted = foldWord(typed);
  if (wanted === '') return { userId: null };
  const byEmail = staff.find((p) => p.email.trim().toLowerCase() === wanted);
  if (byEmail) return { userId: byEmail.id };
  const byName = staff.filter((p) => foldWord(p.fullName) === wanted);
  if (byName.length === 1) return { userId: byName[0].id };
  return {
    userId: null,
    reason: {
      code: byName.length === 0 ? 'EMPLOYEE_NOT_FOUND' : 'EMPLOYEE_AMBIGUOUS',
      field: 'responsibleEmployee',
      params: { typed: typed.slice(0, 120) },
    },
  };
}
