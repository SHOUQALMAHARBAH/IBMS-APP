import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

const WITH_OWNER = {
  ownerDepartment: { select: { id: true, name: true, nameAr: true } },
} satisfies Prisma.InformationAssetInclude;

export type DataSetRow = Prisma.InformationAssetGetPayload<{
  include: typeof WITH_OWNER;
}>;

/** The sets of data of PRIV-STD-02, annex B: the rows of `InformationAsset` that hold personal data. */
@Injectable()
export class DataInventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** In the register's own order: a line's number is its place here. */
  list(): Promise<DataSetRow[]> {
    return this.prisma.client.informationAsset.findMany({
      where: { holdsPersonalData: true },
      include: WITH_OWNER,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  find(id: string): Promise<DataSetRow | null> {
    return this.prisma.client.informationAsset.findFirst({
      where: { id, holdsPersonalData: true },
      include: WITH_OWNER,
    });
  }

  create(
    data: Omit<
      Prisma.InformationAssetUncheckedCreateInput,
      'holdsPersonalData' | 'assetType'
    >,
  ): Promise<{ id: string }> {
    return this.prisma.client.informationAsset.create({
      data: { ...data, holdsPersonalData: true, assetType: 'other' },
      select: { id: true },
    });
  }

  update(
    id: string,
    data: Prisma.InformationAssetUncheckedUpdateInput,
  ): Promise<{ id: string }> {
    return this.prisma.client.informationAsset.update({
      where: { id },
      data,
      select: { id: true },
    });
  }

  departmentExists(id: string): Promise<boolean> {
    return this.prisma.client.department
      .count({ where: { id, deactivatedAt: null } })
      .then((n) => n > 0);
  }
}
