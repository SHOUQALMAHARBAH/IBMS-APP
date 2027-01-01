import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

const WITH_OWNER = {
  ownerDepartment: { select: { id: true, name: true, nameAr: true } },
} satisfies Prisma.RopaEntryInclude;

export type RopaEntryWithOwner = Prisma.RopaEntryGetPayload<{
  include: typeof WITH_OWNER;
}>;

/** Records of Processing Activities (Part 9.3) — owns `RopaEntry`. Plain, fully-mutable CRUD — see
 * `ropa-entry.config.ts`'s header comment for why this differs from
 * `PrivacyNotice`'s immutable versioning. */
@Injectable()
export class RopaEntryRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.RopaEntryUncheckedCreateInput,
  ): Promise<RopaEntryWithOwner> {
    return this.prisma.client.ropaEntry.create({ data, include: WITH_OWNER });
  }

  findById(id: string): Promise<RopaEntryWithOwner | null> {
    return this.prisma.client.ropaEntry.findUnique({
      where: { id },
      include: WITH_OWNER,
    });
  }

  /** In the register's own order: a line's number is its place here. */
  findMany(take: number): Promise<RopaEntryWithOwner[]> {
    return this.prisma.client.ropaEntry.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: WITH_OWNER,
      take,
    });
  }

  placeOf(row: { id: string; createdAt: Date }): Promise<number> {
    return this.prisma.client.ropaEntry.count({
      where: {
        OR: [
          { createdAt: { lt: row.createdAt } },
          { createdAt: row.createdAt, id: { lte: row.id } },
        ],
      },
    });
  }

  update(
    id: string,
    data: Prisma.RopaEntryUncheckedUpdateInput,
  ): Promise<RopaEntryWithOwner> {
    return this.prisma.client.ropaEntry.update({
      where: { id },
      data,
      include: WITH_OWNER,
    });
  }

  departmentExists(id: string): Promise<boolean> {
    return this.prisma.client.department
      .count({ where: { id, deactivatedAt: null } })
      .then((n) => n > 0);
  }
}
