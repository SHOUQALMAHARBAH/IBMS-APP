import { Injectable } from '@nestjs/common';
import type {
  DataClassification,
  FilledAnswerSource,
  FormOperation,
  Prisma,
} from '@ibms/db';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { PrismaService } from '../prisma/prisma.service';
import type { OperationRecord } from './filled-form.repository';

const ITEMS = { items: { orderBy: { position: 'asc' } } } as const;

const FILLED = {
  version: { include: ITEMS },
  answers: { orderBy: { rowIndex: 'asc' } },
} satisfies Prisma.FilledFormInclude;

export type FormVersionWithItems = Prisma.OfficeFormVersionGetPayload<{
  include: typeof ITEMS;
}>;
export type FilledWithAnswers = Prisma.FilledFormGetPayload<{
  include: typeof FILLED;
}>;

export type { OperationRecord };

export interface AnswerRow {
  itemId: string;
  rowIndex: number;
  grade: DataClassification;
  /** Both empty: the answer is taken away. */
  value: string | null;
  valueEnc: string | null;
  source: FilledAnswerSource;
}

@Injectable()
export class OperationFormRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The form the office uses for an operation, or the default it switched off when it uses none. */
  async versionInUse(
    operation: FormOperation,
  ): Promise<FormVersionWithItems | null> {
    const use = await this.prisma.client.officeFormUse.findFirst({
      where: {
        operation,
        form: { versions: { some: { state: 'ACTIVE', paperOnly: false } } },
      },
      // Of several that are in use the first is the one the settings name first.
      orderBy: [{ active: 'desc' }, { changedAt: 'asc' }, { id: 'asc' }],
      select: { formId: true },
    });
    if (use === null) return null;
    return this.prisma.client.officeFormVersion.findFirst({
      where: { formId: use.formId, state: 'ACTIVE', paperOnly: false },
      include: ITEMS,
    });
  }

  find(id: string): Promise<FilledWithAnswers | null> {
    return this.prisma.client.filledForm.findUnique({
      where: { id },
      include: FILLED,
    });
  }

  ofRecords(
    operation: FormOperation,
    where: Prisma.FilledFormWhereInput,
  ): Promise<FilledWithAnswers[]> {
    return this.prisma.client.filledForm.findMany({
      where: { ...where, operation },
      include: FILLED,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async create(
    tx: TenantTransactionClient,
    input: {
      id: string;
      version: { id: string; formId: string };
      operation: FormOperation;
      record: OperationRecord & { customerId?: string };
      userId: string;
    },
  ): Promise<void> {
    await tx.filledForm.create({
      data: {
        id: input.id,
        formId: input.version.formId,
        versionId: input.version.id,
        operation: input.operation,
        createdByUserId: input.userId,
        ...input.record,
      },
    });
  }

  /** False where the form was finished, signed or written by somebody else since it was read. */
  async write(
    tx: TenantTransactionClient,
    filledFormId: string,
    rows: readonly AnswerRow[],
    userId: string,
    readAt?: Date,
  ): Promise<boolean> {
    const { count } = await tx.filledForm.updateMany({
      where: {
        id: filledFormId,
        state: 'DRAFT',
        ...(readAt ? { updatedAt: readAt } : {}),
      },
      data: { updatedAt: new Date() },
    });
    if (count === 0) return false;
    for (const { itemId, rowIndex, ...answer } of rows) {
      const at = { filledFormId, itemId, rowIndex };
      if (answer.value === null && answer.valueEnc === null) {
        await tx.filledFormAnswer.deleteMany({ where: at });
        continue;
      }
      const data = { ...answer, filledByUserId: userId, filledAt: new Date() };
      await tx.filledFormAnswer.upsert({
        where: { filledFormId_itemId_rowIndex: at },
        create: { ...at, ...data },
        update: data,
      });
    }
    return true;
  }

  /** One conditional write: of two people finishing one form, the second finds it finished. */
  async complete(
    tx: TenantTransactionClient,
    id: string,
    userId: string,
  ): Promise<boolean> {
    const { count } = await tx.filledForm.updateMany({
      where: { id, state: 'DRAFT' },
      data: {
        state: 'COMPLETE',
        completedByUserId: userId,
        completedAt: new Date(),
      },
    });
    return count === 1;
  }
}
