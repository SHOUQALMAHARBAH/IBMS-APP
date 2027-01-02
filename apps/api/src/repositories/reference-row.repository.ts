import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantPrismaClient } from '../prisma/tenant-scope.extension';
import type { StoppedRow } from '../common/stopped-reference';
import type { ReferenceList } from '../modules/provider/reference-list.config';

export interface ReferenceListRow {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  /** Under which heading the row stands: a grade's agency, a line's type. */
  under: string | null;
  isActive: boolean;
  stoppedAt: Date | null;
  stoppedByNameShown: string | null;
}

const SHOWN = {
  id: true,
  code: true,
  isActive: true,
  stoppedAt: true,
  stoppedByNameShown: true,
} as const;
const NAMED = { ...SHOWN, nameAr: true, nameEn: true } as const;
const ORDER = [{ displayOrder: 'asc' as const }, { code: 'asc' as const }];

interface Stop {
  isActive: boolean;
  stoppedAt: Date | null;
  stoppedByUserId: string | null;
  stoppedByNameShown: string | null;
}

/** The thirteen lists share the columns this file reads, and Prisma gives each its own type. */
interface NamedTable {
  findMany(args: {
    where?: { id?: string };
    select: typeof NAMED;
    orderBy: typeof ORDER;
  }): Promise<Omit<ReferenceListRow, 'under'>[]>;
  updateMany(args: {
    where: { id: string; isActive: boolean };
    data: Stop;
  }): Promise<{ count: number }>;
}

function tableOf(db: TenantPrismaClient, list: ReferenceList): NamedTable {
  const tables = {
    Country: db.country,
    City: db.city,
    Bank: db.bank,
    Currency: db.currency,
    LicensingAuthority: db.licensingAuthority,
    BusinessSize: db.businessSize,
    FinancialRating: db.financialRating,
    DeclineReason: db.declineReason,
    LossCause: db.lossCause,
    RatingAgency: db.ratingAgency,
    LegalForm: db.legalForm,
    BusinessModel: db.businessModel,
    InsuranceLine: db.insuranceLine,
  };
  return tables[list];
}

/** The provider's side of the reference lists: every row, stopped or not, and the one write. */
@Injectable()
export class ReferenceRowRepository {
  constructor(private readonly prisma: PrismaService) {}

  async rows(list: ReferenceList, id?: string): Promise<ReferenceListRow[]> {
    const where = id === undefined ? undefined : { id };
    if (list === 'FinancialRating') {
      const [grades, agencies] = await Promise.all([
        this.prisma.client.financialRating.findMany({
          where,
          select: { ...SHOWN, symbol: true, agencyCode: true },
          orderBy: [{ agencyCode: 'asc' }, { displayOrder: 'asc' }],
        }),
        this.prisma.client.ratingAgency.findMany({
          select: { code: true, nameAr: true },
        }),
      ]);
      const agency = new Map(agencies.map((a) => [a.code, a.nameAr]));
      return grades.map(({ symbol, agencyCode, ...row }) => ({
        ...row,
        nameAr: symbol,
        nameEn: symbol,
        under: agency.get(agencyCode) ?? null,
      }));
    }
    if (list === 'InsuranceLine') {
      const lines = await this.prisma.client.insuranceLine.findMany({
        where,
        select: { ...NAMED, category: true },
        orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
      });
      return lines.map(({ category, ...row }) => ({ ...row, under: category }));
    }
    const rows = await tableOf(this.prisma.client, list).findMany({
      where,
      select: NAMED,
      orderBy: ORDER,
    });
    return rows.map((row) => ({ ...row, under: null }));
  }

  /** How many records of every office carry the row: one number, counted by the database itself. */
  async useOf(list: ReferenceList, id: string): Promise<number> {
    const [answer] = await this.prisma.client.$queryRaw<
      { records: bigint }[]
    >`SELECT "reference_row_use"(${list}, ${id}) AS records`;
    return Number(answer?.records ?? 0);
  }

  /** True when this call changed the row; false when somebody had already done it. */
  async setState(
    list: ReferenceList,
    id: string,
    stoppedBy: { id: string; name: string } | null,
  ): Promise<boolean> {
    const { count } = await tableOf(this.prisma.client, list).updateMany({
      where: { id, isActive: stoppedBy !== null },
      data: {
        isActive: stoppedBy === null,
        stoppedAt: stoppedBy === null ? null : new Date(),
        stoppedByUserId: stoppedBy?.id ?? null,
        stoppedByNameShown: stoppedBy?.name ?? null,
      },
    });
    return count > 0;
  }
}

/** A row of a list a form reads whole: a stopped one names an old value and is not offered. */
export interface NamedCodeRow {
  code: string;
  nameAr: string;
  nameEn: string;
  stopped?: true;
}

export function withStopped(
  rows: readonly {
    code: string;
    nameAr: string;
    nameEn: string;
    isActive: boolean;
  }[],
): NamedCodeRow[] {
  return rows.map(({ isActive, ...row }) =>
    isActive ? row : { ...row, stopped: true },
  );
}

const unique = (values: readonly (string | null | undefined)[]) => [
  ...new Set(values.filter((v): v is string => !!v)),
];

/** The stopped rows among the codes a record names. */
export async function stoppedByCode(
  db: TenantPrismaClient,
  list: 'Country' | 'LegalForm' | 'LossCause' | 'DeclineReason' | 'Currency',
  codes: readonly (string | null | undefined)[],
): Promise<StoppedRow[]> {
  const code = { in: unique(codes) };
  if (code.in.length === 0) return [];
  const args = {
    where: { code, isActive: false },
    select: { code: true, nameAr: true },
  };
  const rows =
    list === 'Country'
      ? await db.country.findMany(args)
      : list === 'LegalForm'
        ? await db.legalForm.findMany(args)
        : list === 'LossCause'
          ? await db.lossCause.findMany(args)
          : list === 'DeclineReason'
            ? await db.declineReason.findMany(args)
            : await db.currency.findMany(args);
  return rows.map((row) => ({ value: row.code, nameAr: row.nameAr }));
}

/** The same for the two lists a record keeps by name, in either language. */
export async function stoppedByName(
  db: TenantPrismaClient,
  list: 'Bank' | 'BusinessSize',
  name: string | null | undefined,
): Promise<StoppedRow[]> {
  const value = name?.trim();
  if (!value) return [];
  const args = {
    where: { isActive: false, OR: [{ nameAr: value }, { nameEn: value }] },
    select: { nameAr: true },
  };
  const rows =
    list === 'Bank'
      ? await db.bank.findMany(args)
      : await db.businessSize.findMany(args);
  return rows.map((row) => ({ value, nameAr: row.nameAr }));
}

/** The same for lines of insurance, which every record holds by id. */
export async function stoppedLines(
  db: Pick<TenantPrismaClient, 'insuranceLine'>,
  ids: readonly (string | null | undefined)[],
): Promise<StoppedRow[]> {
  const id = { in: unique(ids) };
  if (id.in.length === 0) return [];
  const rows = await db.insuranceLine.findMany({
    where: { id, isActive: false },
    select: { id: true, nameAr: true },
  });
  return rows.map((row) => ({ value: row.id, nameAr: row.nameAr }));
}

export interface RegistrationChoices {
  countryId?: string | null;
  cityId?: string | null;
  bankIds?: readonly (string | null | undefined)[];
  currencyId?: string | null;
  legalFormId?: string | null;
  licensingAuthorityId?: string | null;
  businessModelId?: string | null;
}

/** And for the choices a registration makes, each by its id. */
export async function stoppedForRegistration(
  db: Pick<
    TenantPrismaClient,
    | 'country'
    | 'city'
    | 'bank'
    | 'currency'
    | 'legalForm'
    | 'licensingAuthority'
    | 'businessModel'
  >,
  chosen: RegistrationChoices,
): Promise<StoppedRow[]> {
  const stopped = (ids: readonly (string | null | undefined)[]) => ({
    where: { id: { in: unique(ids) }, isActive: false },
    select: { id: true, nameAr: true },
  });
  const found = [
    await db.country.findMany(stopped([chosen.countryId])),
    await db.city.findMany(stopped([chosen.cityId])),
    await db.bank.findMany(stopped(chosen.bankIds ?? [])),
    await db.currency.findMany(stopped([chosen.currencyId])),
    await db.legalForm.findMany(stopped([chosen.legalFormId])),
    await db.licensingAuthority.findMany(
      stopped([chosen.licensingAuthorityId]),
    ),
    await db.businessModel.findMany(stopped([chosen.businessModelId])),
  ];
  return found.flat().map((row) => ({ value: row.id, nameAr: row.nameAr }));
}

/** An agency and a grade on its scale, as an insurer's record names them. */
export async function stoppedRating(
  db: Pick<TenantPrismaClient, 'ratingAgency' | 'financialRating'>,
  agencyId: string | null | undefined,
  symbol: string | null | undefined,
): Promise<StoppedRow[]> {
  if (!agencyId) return [];
  const agency = await db.ratingAgency.findUnique({
    where: { id: agencyId },
    select: { id: true, code: true, nameAr: true, isActive: true },
  });
  if (agency === null) return [];
  const grade = symbol
    ? await db.financialRating.findFirst({
        where: { agencyCode: agency.code, symbol, isActive: false },
        select: { symbol: true },
      })
    : null;
  return [
    ...(agency.isActive ? [] : [{ value: agency.id, nameAr: agency.nameAr }]),
    ...(grade === null ? [] : [{ value: grade.symbol, nameAr: grade.symbol }]),
  ];
}
