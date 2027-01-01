import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

const ACTIVE_FORM = {
  id: true,
  title: true,
  form: { select: { id: true, name: true } },
  items: {
    where: { hidden: false },
    orderBy: { position: 'asc' },
    select: {
      id: true,
      key: true,
      kind: true,
      label: true,
      groupKey: true,
      grade: true,
    },
  },
} satisfies Prisma.OfficeFormVersionSelect;

export type GradedForm = Prisma.OfficeFormVersionGetPayload<{
  select: typeof ACTIVE_FORM;
}>;

@Injectable()
export class OfficeFormGradeRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The version of each form in use today, with what is asked in it. */
  activeForms(): Promise<GradedForm[]> {
    return this.prisma.client.officeFormVersion.findMany({
      where: { state: 'ACTIVE' },
      select: ACTIVE_FORM,
      orderBy: { form: { name: 'asc' } },
    });
  }
}
