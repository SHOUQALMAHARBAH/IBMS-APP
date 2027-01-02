import type { WorkScope } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Prospect } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedByName } from './reference-row.repository';
import { expandSearchTerms } from '../common/name-transliteration.config';

export interface CreateProspectInput {
  leadId: string;
  companyName: string;
  sector?: string;
  activity?: string;
  employeeCount?: number;
  businessSize?: string;
  location?: string;
  locationArea?: string;
  contactPerson?: string;
  productsOfInterest?: string[];
  expectedPremium?: Prisma.Decimal;
  salesOwnerUserId: string;
}

export interface ProspectFilter {
  salesOwnerUserId?: WorkScope;
  /** Part F item #6 — pre-resolved ids from a full-text search
   * (searchIds()); undefined means no search filter is active. */
  id?: string[];
}

/** A prospect is in hand with its lead, so a lead handed for an absence brings it. */
function heldProspects(
  scope: WorkScope | undefined,
): Prisma.ProspectWhereInput {
  if (scope === undefined) return {};
  if (typeof scope === 'string') return { salesOwnerUserId: scope };
  return {
    OR: [
      { salesOwnerUserId: { in: [...scope.users] } },
      { leadId: { in: [...scope.records] } },
    ],
  };
}

@Injectable()
export class ProspectRepository {
  constructor(private readonly prisma: PrismaService) {}

  stoppedBusinessSize(name: string | undefined) {
    return stoppedByName(this.prisma.client, 'BusinessSize', name);
  }

  create(input: CreateProspectInput): Promise<Prospect> {
    return this.prisma.client.prospect.create({ data: input });
  }

  findById(id: string): Promise<Prospect | null> {
    return this.prisma.client.prospect.findUnique({ where: { id } });
  }

  /** The customer this file became, or null while it has not. */
  async customerOf(id: string): Promise<string | null> {
    const customer = await this.prisma.client.customer.findUnique({
      where: { prospectId: id },
      select: { id: true },
    });
    return customer?.id ?? null;
  }

  /**
   * OWNER DECISION 242/1 — whether the lead this file was opened for was erased. The file itself
   * stays, written over; nothing new is made from it.
   */
  async leadWasErased(id: string): Promise<boolean> {
    const erased = await this.prisma.client.prospect.count({
      where: { id, lead: { identityErasedAt: { not: null } } },
    });
    return erased > 0;
  }

  findMany(filter: ProspectFilter): Promise<Prospect[]> {
    return this.prisma.client.prospect.findMany({
      where: {
        ...heldProspects(filter.salesOwnerUserId),
        id: filter.id ? { in: filter.id } : undefined,
        // OWNER DECISION 242/1 — the file of a lead who was erased goes out of the list with him.
        NOT: { lead: { identityErasedAt: { not: null } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Part F item #6 — bilingual full-text search over companyName +
   * contactPerson. See CustomerRepository.searchIds()'s own comment for
   * the full mechanism/safety rationale (identical here, including the
   * Part F item #6 remainder fuzzy-transliteration-variant expansion). */
  async searchIds(term: string): Promise<string[]> {
    const terms = [term, ...expandSearchTerms(term)];
    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Prospect"
      WHERE (${Prisma.join(
        terms.map(
          (t) => Prisma.sql`"searchVector" @@ (
            websearch_to_tsquery('arabic', ${t}) ||
            websearch_to_tsquery('english', ${t})
          )`,
        ),
        ' OR ',
      )})
    `;
    return rows.map((r) => r.id);
  }
}
