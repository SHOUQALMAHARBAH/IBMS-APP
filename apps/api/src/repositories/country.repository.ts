import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const HOME_COUNTRY = 'JO';

/**
 * The order of every country and nationality list: Jordan, then the rest as an Arabic reader
 * expects them. ⚠️ Not the database's order, which puts «آ» before «أ» before «ا» by code point and
 * opened every list on Iceland.
 */
export function homeCountryFirst<T extends { code: string; nameAr: string }>(
  countries: readonly T[],
): T[] {
  return [...countries].sort(
    (a, b) =>
      Number(b.code === HOME_COUNTRY) - Number(a.code === HOME_COUNTRY) ||
      a.nameAr.localeCompare(b.nameAr, 'ar'),
  );
}

/**
 * 🔴 THE ARABIC NAME OF A COUNTRY CODE, SENT WITH THE RECORD — contents §ج row ٢٠.
 *
 * The customer file printed the nationality as the stored code, «JO», on a screen whose other
 * half is Arabic. The Arabic name is in the provider's own `Country` reference table and the
 * screen could not reach it.
 *
 * ## Why the server resolves it rather than the screen, and this is MEASURED
 *
 * The eight reference lists are served by `GET /reference-data`, gated on
 * **`provider.office.register`** — a PROVIDER capability, held by nobody who reads a customer
 * file. So a customer screen that resolved the country name from that route would 403 for every
 * ordinary reader. ⛔ And the answer is not to widen that gate or grant anybody a code: the
 * standing rule is that no role is granted a permission to make a screen work.
 *
 * Sending the name with the record reveals nothing new — the caller is already reading the
 * customer whose nationality it is. This is the identical shape `insurance-line-names.ts` arrived
 * at when `GET /insurance-lines` turned out not to admit `policy.read`.
 *
 * ## THE TABLE CARRIES 249 COUNTRIES, AND A WRITE IS CHECKED AGAINST IT
 *
 * It held one row on 2026-11-25 and this paragraph said so; the seed fills it from ISO 3166-1 now.
 * Since module 3 a nationality or a country is chosen from the list by its Arabic name and the api
 * refuses a code the table does not carry (`exists`). A row written before that may still hold any
 * two letters, and those still resolve to `null` rather than to an invented name.
 *
 * `ReferenceDataService` reads the same table for the registration pickers. This is a SECOND
 * reader of one table and not a second answer to one question: it returns the stored `nameAr`
 * verbatim, with no precedence and no fallback of its own.
 */
@Injectable()
export class CountryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The Arabic name for one country code, or null when the table does not carry it.
   *
   * ⚠️ A blank or whitespace-only name is treated as ABSENT rather than passed through — the rule
   * `insuranceLineNameAr` and `preferLanguage` both follow, because an empty string renders as
   * nothing at all and nobody is told (decision 148's own defect).
   *
   * ⚠️ The lookup is case-insensitive on purpose. `nationality` is free text that both write
   * paths upper-case at the boundary (`CustomerOnboardingWizard`, `CustomerIdentifierCorrection`),
   * but the column has no constraint saying so, and a legacy-imported row is whatever the office's
   * old system held. Matching exactly would silently drop the name for a lower-case row.
   */
  async nameArForCode(code: string | null): Promise<string | null> {
    const trimmed = code?.trim();
    if (!trimmed) return null;
    const row = await this.prisma.client.country.findFirst({
      where: { code: { equals: trimmed, mode: 'insensitive' } },
      select: { nameAr: true },
    });
    const ar = row?.nameAr?.trim();
    return ar ? ar : null;
  }

  /** Every listed code's Arabic name, in one read — for a page of rows. */
  async namesArForCodes(
    codes: readonly (string | null)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(codes.filter((c): c is string => !!c))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.country.findMany({
      where: { code: { in: unique } },
      select: { code: true, nameAr: true },
    });
    return new Map(
      rows
        .filter((r) => r.nameAr.trim() !== '')
        .map((r) => [r.code, r.nameAr.trim()]),
    );
  }

  /** The code of a country somebody wrote by its Arabic name; «أردني» and «أردنية» are Jordan's. */
  async codeForNameAr(name: string): Promise<string | null> {
    const written = name.trim();
    if (/^(ال)?[أا]ردني[ةه]?$/u.test(written)) return 'JO';
    const row = await this.prisma.client.country.findFirst({
      where: { nameAr: written },
      select: { code: true },
    });
    return row?.code ?? null;
  }

  async exists(code: string): Promise<boolean> {
    const n = await this.prisma.client.country.count({ where: { code } });
    return n > 0;
  }

  /** The pick-list: Jordan, then every other country in Arabic order. */
  async list(): Promise<{ code: string; nameAr: string; nameEn: string }[]> {
    return homeCountryFirst(
      await this.prisma.client.country.findMany({
        select: { code: true, nameAr: true, nameEn: true },
      }),
    );
  }
}
