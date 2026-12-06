import { Injectable } from '@nestjs/common';
import type { Branch } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Part II §4.2.2 — an office's organizational locations.
 *
 * `Branch` has existed since the core schema and, like `Department` before it,
 * had no write path anywhere in the application: nothing created one, the seed
 * created none, and the only rows in existence were made by e2e specs reaching
 * past the API with raw Prisma. §4.2.2 makes Branch a required field on the
 * provisioning form, which is hollow unless an administrator can create one.
 *
 * Every read goes through the tenant-scoped client, so "does this branch
 * exist" always means "does it exist in THIS office".
 */
@Injectable()
export class BranchRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<Branch | null> {
    return this.prisma.client.branch.findFirst({ where: { id } });
  }

  /**
   * LIVE units by default — see `DepartmentRepository.list`, which carries the full reasoning for
   * `includeRetired` and why it defaults to false. Kept as a pointer rather than a second copy.
   */
  list(includeRetired = false): Promise<Branch[]> {
    return this.prisma.client.branch.findMany({
      where: includeRetired ? {} : { deactivatedAt: null },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * The BRANCH PICKER's read — eleven screens filter by branch and every one of them typed a uuid.
   *
   * Matches either name, because this platform is Arabic-first and the reader's language decides which
   * one they will type; a match on `name` alone would make an Arabic-named branch unfindable by its
   * own name. `contains` rather than `startsWith`, because a branch is commonly named for where it is
   * ("Amman — Abdali") and the part somebody remembers is rarely the first word.
   *
   * LIVE units only, same as `list()`: a retired branch keeps every existing assignment readable and
   * simply stops being offered for new work.
   *
   * A TOTAL order, like every other bounded read here — `name` alone is not one, so which of two
   * same-named branches a bounded search truncates away would change between identical requests.
   */
  searchForPicker(term: string, take: number): Promise<Branch[]> {
    const contains = { contains: term, mode: 'insensitive' } as const;
    return this.prisma.client.branch.findMany({
      where: {
        deactivatedAt: null,
        OR: [{ name: contains }, { nameAr: contains }],
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  /** `name` (English) is OPTIONAL since decision 151/3 — closure B item 12. The ARABIC name
   *  is the mandatory one and `CreateOrgUnitDto` enforces it; this column lost NOT NULL in
   *  `20270104100000`. */
  create(data: {
    name?: string | null;
    nameAr?: string | null;
  }): Promise<Branch> {
    return this.prisma.client.branch.create({ data });
  }

  rename(id: string, data: { name?: string; nameAr?: string | null }) {
    return this.prisma.client.branch.update({ where: { id }, data });
  }

  deactivate(id: string) {
    return this.prisma.client.branch.update({
      where: { id },
      data: { deactivatedAt: new Date() },
    });
  }

  /** Bring a retired branch back — see `DepartmentRepository.reactivate`, which carries the reason
   *  and the note on why the name collision is the partial unique index's job and not a check. */
  reactivate(id: string) {
    return this.prisma.client.branch.update({
      where: { id },
      data: { deactivatedAt: null },
    });
  }
}
