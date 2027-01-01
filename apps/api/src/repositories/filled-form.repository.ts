import { Injectable } from '@nestjs/common';
import type {
  ApplicationKind,
  DataClassification,
  FilledAnswerSource,
  FilledFormState,
  FormOperation,
  Prisma,
  RfqSendChannel,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { filePaper } from '../modules/paper/file-paper';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const LINE = { select: { id: true, nameAr: true, category: true } };

const HEAD = {
  form: true,
  insuranceLine: { select: { ...LINE.select, code: true } },
  officeInsuranceLine: LINE,
  customer: {
    select: {
      id: true,
      legalName: true,
      customerNumber: true,
      customerType: true,
      ownerUserId: true,
    },
  },
  policy: { select: { id: true, policyNumber: true } },
} satisfies Prisma.FilledFormInclude;

/** Only a request for new cover: a change or a cancellation is not what a company prices. */
const ASKS_FOR_COVER: ApplicationKind[] = ['NEW', 'RENEWAL'];

const WHOLE = {
  ...HEAD,
  version: { include: { items: { orderBy: { position: 'asc' as const } } } },
  answers: { include: { document: { select: { fileName: true } } } },
  signedDocument: { select: { fileName: true } },
  dataTransfers: {
    orderBy: { sentAt: 'desc' as const },
    include: {
      insurer: { select: INSURER_IDENTITY_SELECT },
      rfqInsurer: { select: { rfq: { select: { requestNumber: true } } } },
    },
  },
} satisfies Prisma.FilledFormInclude;

export type WholeFilledForm = Prisma.FilledFormGetPayload<{
  include: typeof WHOLE;
}>;

/** What one record of the office's work has its paper on. */
export type OperationRecord = Partial<
  Record<
    | 'dataSubjectRequestId'
    | 'consentRecordId'
    | 'incidentReportId'
    | 'vendorId'
    | 'dpiaScreeningId'
    | 'dataSharingApprovalId'
    | 'disposalBatchId',
    string
  >
>;

export interface NewAnswer {
  itemId: string;
  rowIndex: number;
  grade: DataClassification;
  value: string | null;
  valueEnc: string | null;
  source: FilledAnswerSource;
  filledByUserId: string;
  filledAt: Date;
}

export interface ApplicationFilter {
  customerId?: string;
  lineId?: string;
  applicationKind?: ApplicationKind;
  formId?: string;
  state?: FilledFormState;
  /** Only those whose data left the office, or only those whose data did not. */
  shared?: boolean;
  search?: string;
  /** Null for a reader of every customer's file. */
  ownerUserId: string | null;
}

/** Is it finished, and kept so until this transaction ends. What was sent is not written in afterwards. */
export async function staysFinished(
  tx: TenantTransactionClient,
  id: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<{ state: FilledFormState }[]>`
    SELECT "state" FROM "FilledForm" WHERE "id" = ${id} FOR SHARE`;
  return ['COMPLETE', 'SIGNED'].includes(rows[0]?.state);
}

@Injectable()
export class FilledFormRepository {
  constructor(private readonly prisma: PrismaService) {}

  private where(filter: ApplicationFilter): Prisma.FilledFormWhereInput {
    const number = /^\s*(?:(\d{4})\s*\/\s*)?(\d{1,7})\s*$/u.exec(
      filter.search ?? '',
    );
    return {
      applicationKind: filter.applicationKind ?? { not: null },
      customerId: filter.customerId,
      formId: filter.formId,
      state: filter.state,
      dataTransfers:
        filter.shared === undefined
          ? undefined
          : filter.shared
            ? { some: {} }
            : { none: {} },
      customer: {
        ownerUserId: filter.ownerUserId ?? undefined,
        legalName:
          filter.search && number === null
            ? { contains: filter.search, mode: 'insensitive' }
            : undefined,
      },
      ...(number === null
        ? {}
        : {
            serialNumber: Number(number[2]),
            serialYear: number[1] ? Number(number[1]) : undefined,
          }),
      ...(filter.lineId === undefined
        ? {}
        : {
            OR: [
              { insuranceLineId: filter.lineId },
              { officeInsuranceLineId: filter.lineId },
            ],
          }),
    };
  }

  async listApplications(
    filter: ApplicationFilter,
    window: { skip: number; take: number },
  ) {
    const where = this.where(filter);
    const everyState = this.where({ ...filter, state: undefined });
    const [rows, total, states] = await Promise.all([
      this.prisma.client.filledForm.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...window,
        include: {
          ...HEAD,
          version: { select: { version: true } },
          _count: { select: { dataTransfers: true } },
        },
      }),
      this.prisma.client.filledForm.count({ where }),
      this.prisma.client.filledForm.groupBy({
        by: ['state'],
        where: everyState,
        _count: { _all: true },
      }),
    ]);
    return {
      rows,
      total,
      states: new Map(states.map((s) => [s.state, s._count._all])),
    };
  }

  find(id: string): Promise<WholeFilledForm | null> {
    return this.prisma.client.filledForm.findFirst({
      where: { id },
      include: WHOLE,
    });
  }

  /** Was it drawn into a sample somebody has to check. */
  async isSampled(id: string): Promise<boolean> {
    return (
      (await this.prisma.client.privacySampleItem.findFirst({
        where: { filledFormId: id },
        select: { id: true },
      })) !== null
    );
  }

  findOfRecord(
    operation: FormOperation,
    record: OperationRecord,
  ): Promise<WholeFilledForm | null> {
    return this.prisma.client.filledForm.findFirst({
      where: { operation, ...record, state: { not: 'CANCELLED' } },
      orderBy: { createdAt: 'desc' },
      include: WHOLE,
    });
  }

  /** What the same person was asked before, newest first, so that nobody types it again. */
  earlierOf(customerId: string) {
    return this.prisma.client.filledForm.findMany({
      where: {
        customerId,
        applicationKind: { not: null },
        state: { not: 'CANCELLED' },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        answers: {
          where: { grade: { not: 'HIGHLY_CONFIDENTIAL' }, documentId: null },
          include: {
            item: { select: { meaning: true, dataType: true, groupKey: true } },
          },
        },
      },
    });
  }

  /** His newest application for cover, for one line or one opportunity; null names those of no opportunity. */
  latestFor(input: {
    customerId: string;
    opportunityId?: string | null;
    insuranceLineId?: string | null;
    officeInsuranceLineId?: string | null;
  }): Promise<WholeFilledForm | null> {
    const { customerId, opportunityId, ...line } = input;
    return this.prisma.client.filledForm.findFirst({
      where: {
        customerId,
        applicationKind: { in: ASKS_FOR_COVER },
        state: { not: 'CANCELLED' },
        opportunityId,
        ...(line.insuranceLineId
          ? { insuranceLineId: line.insuranceLineId }
          : line.officeInsuranceLineId
            ? { officeInsuranceLineId: line.officeInsuranceLineId }
            : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: WHOLE,
    });
  }

  async create(
    data: Prisma.FilledFormUncheckedCreateInput,
  ): Promise<{ id: string; serialYear: number; serialNumber: number }> {
    return this.prisma.client.filledForm.create({
      data,
      select: { id: true, serialYear: true, serialNumber: true },
    });
  }

  /**
   * Answers, whole for each box they name. Answers false when the draft is no longer the one that was
   * opened: another person's words are never written over unseen.
   */
  async write(input: {
    filledFormId: string;
    openedAt: Date | null;
    /** Every row of these items is replaced by what `answers` holds for them. */
    itemIds: readonly string[];
    answers: readonly NewAnswer[];
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.filledForm.updateMany({
        where: {
          id: input.filledFormId,
          state: 'DRAFT',
          updatedAt: input.openedAt ?? undefined,
        },
        data: { updatedAt: new Date() },
      });
      if (count === 0) return false;
      await tx.filledFormAnswer.deleteMany({
        where: {
          filledFormId: input.filledFormId,
          itemId: { in: [...input.itemIds] },
          documentId: null,
        },
      });
      await tx.filledFormAnswer.createMany({
        data: input.answers.map((a) => ({
          ...a,
          filledFormId: input.filledFormId,
        })),
      });
      return true;
    });
  }

  async attach(input: {
    filledFormId: string;
    itemId: string;
    grade: DataClassification;
    paperId: string;
    userId: string;
    customerId: string | null;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await this.touchDraft(tx, input.filledFormId))) return false;
      const last = await tx.filledFormAnswer.aggregate({
        where: { filledFormId: input.filledFormId, itemId: input.itemId },
        _max: { rowIndex: true },
      });
      await filePaper(tx, {
        paperId: input.paperId,
        uploadedByUserId: input.userId,
        category: 'FORM_ATTACHMENT',
        classification: input.grade,
        customerId: input.customerId,
      });
      await tx.filledFormAnswer.create({
        data: {
          filledFormId: input.filledFormId,
          itemId: input.itemId,
          rowIndex: (last._max.rowIndex ?? -1) + 1,
          grade: input.grade,
          documentId: input.paperId,
          source: 'TYPED',
          filledByUserId: input.userId,
        },
      });
      return true;
    });
  }

  private async touchDraft(
    tx: TenantTransactionClient,
    id: string,
  ): Promise<boolean> {
    const { count } = await tx.filledForm.updateMany({
      where: { id, state: 'DRAFT' },
      data: { updatedAt: new Date() },
    });
    return count > 0;
  }

  /**
   * The paper leaves the application and becomes one of the customer's own, of no kind yet: it opens as an
   * identity paper until somebody says what it is. A medical one does not, for his file is read by people who
   * may not open it.
   */
  async detach(filledFormId: string, answerId: string): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await this.touchDraft(tx, filledFormId))) return false;
      const paper = await tx.filledFormAnswer.findFirst({
        where: { id: answerId, filledFormId, documentId: { not: null } },
        select: { documentId: true, item: { select: { gradeFloor: true } } },
      });
      if (!paper?.documentId) return false;
      await tx.filledFormAnswer.deleteMany({ where: { id: answerId } });
      if (paper.item.gradeFloor !== 'HIGHLY_CONFIDENTIAL')
        await tx.document.updateMany({
          where: { id: paper.documentId, category: 'FORM_ATTACHMENT' },
          data: { category: 'CUSTOMER_PAPER' },
        });
      return true;
    });
  }

  /** One step of its life, from the states it may be taken from, and as it was when it was checked. */
  async move(
    id: string,
    from: readonly FilledFormState[],
    data: Prisma.FilledFormUncheckedUpdateManyInput,
    checkedAt?: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.filledForm.updateMany({
      where: { id, state: { in: [...from] }, updatedAt: checkedAt },
      data,
    });
    return count > 0;
  }

  /** Back to a draft, unless it went to a company. */
  async reopen(id: string): Promise<'REOPENED' | 'SENT' | 'NOT_COMPLETE'> {
    return this.prisma.client.$transaction(async (tx) => {
      // A transfer being written holds the row by its key, and is waited for here.
      await tx.$queryRaw`SELECT "id" FROM "FilledForm" WHERE "id" = ${id} FOR UPDATE`;
      if (
        (await tx.dataTransferRecord.count({ where: { filledFormId: id } })) > 0
      )
        return 'SENT';
      const { count } = await tx.filledForm.updateMany({
        where: { id, state: 'COMPLETE' },
        data: { state: 'DRAFT', completedAt: null, completedByUserId: null },
      });
      return count > 0 ? 'REOPENED' : 'NOT_COMPLETE';
    });
  }

  async sign(input: {
    id: string;
    paperId: string;
    userId: string;
    classification: DataClassification;
    customerId: string | null;
    /** The state and the moment it was checked in; an operation's paper is signed from either. */
    from?: FilledFormState;
    checkedAt?: Date;
  }): Promise<boolean> {
    const where = {
      id: input.id,
      state: { in: input.from ? [input.from] : ['DRAFT', 'COMPLETE'] },
      updatedAt: input.checkedAt,
    } satisfies Prisma.FilledFormWhereInput;
    return this.prisma.client.$transaction(async (tx) => {
      const held = await tx.filledForm.findFirst({
        where,
        select: { completedAt: true, completedByUserId: true },
      });
      if (held === null) return false;
      const at = new Date();
      const { count } = await tx.filledForm.updateMany({
        where,
        data: {
          state: 'SIGNED',
          completedAt: held.completedAt ?? at,
          completedByUserId: held.completedByUserId ?? input.userId,
          signedDocumentId: input.paperId,
          signedRecordedAt: at,
          signedRecordedByUserId: input.userId,
        },
      });
      if (count === 0) return false;
      await filePaper(tx, {
        paperId: input.paperId,
        uploadedByUserId: input.userId,
        category: 'SIGNED_FORM',
        classification: input.classification,
        customerId: input.customerId,
      });
      return true;
    });
  }

  /** Answers false when it was opened for correction since it was read: what goes is a finished one. */
  async recordTransfer(input: {
    filledFormId: string;
    insurerId: string;
    customerId: string;
    consentRecordId: string;
    channel: RfqSendChannel;
    dataCategories: string[];
    sentBoxLabels: string[];
    sentByUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      if (!(await staysFinished(tx, input.filledFormId))) return false;
      await tx.dataTransferRecord.create({
        data: {
          ...input,
          kind: 'APPLICATION_FORM',
          purpose: 'SHARING_WITH_INSURER',
        },
      });
      return true;
    });
  }

  /** What he agreed to and has not taken back, each on its own. */
  consentsOf(customerId: string) {
    return this.prisma.client.consentRecord.findMany({
      where: { customerId, granted: true, withdrawnAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        purpose: true,
        grantedAt: true,
        insurerId: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
      },
    });
  }

  /** The same application of the same customer, still being filled. */
  openDraft(where: {
    customerId: string;
    formId: string;
    applicationKind: ApplicationKind;
    policyId: string | null;
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
  }) {
    return this.prisma.client.filledForm.findFirst({
      where: { ...where, state: 'DRAFT' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, serialYear: true, serialNumber: true },
    });
  }

  insurer(id: string) {
    return this.prisma.client.insurer.findFirst({
      where: { id },
      select: INSURER_IDENTITY_SELECT,
    });
  }

  // ─── What the customer's file already knows ──────────────────────────────────────────────

  officeFacts(organizationId: string) {
    return Promise.all([
      this.prisma.client.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { legalName: true, legalNameAr: true },
      }),
      this.prisma.client.brokerLicense.findMany({
        select: { licenseNumber: true, expiresAt: true },
      }),
    ]);
  }

  customerFacts(customerId: string) {
    return Promise.all([
      this.prisma.client.ultimateBeneficialOwner.findFirst({
        where: { customerId, isAuthorizedSignatory: true },
        orderBy: { createdAt: 'desc' },
        select: { fullName: true },
      }),
      this.prisma.client.customerPepDeclaration.findFirst({
        where: { customerId },
        orderBy: { recordedAt: 'desc' },
        select: { answer: true, position: true },
      }),
      this.prisma.client.insuredPerson.findMany({
        where: { customerId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
  }

  /** The policies of a customer on one line that were really issued, the last to end first. */
  async policiesOnLine(
    customerId: string,
    line: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
  ) {
    const where = line.insuranceLineId
      ? { insuranceLineId: line.insuranceLineId }
      : { officeInsuranceLineId: line.officeInsuranceLineId };
    const [here, elsewhere] = await Promise.all([
      this.prisma.client.policy.findMany({
        where: {
          customerId,
          ...where,
          discardedAt: null,
          expiryDate: { not: null },
          policyNumber: { not: null },
        },
        orderBy: { expiryDate: 'desc' },
        select: {
          id: true,
          expiryDate: true,
          insurer: { select: INSURER_IDENTITY_SELECT },
          claims: {
            where: { discardedAt: null },
            select: { lossDate: true },
          },
        },
      }),
      this.prisma.client.policyHeldThroughAnotherBroker.findFirst({
        where: { customerId, ...where },
        orderBy: { endsOn: 'desc' },
        select: {
          endsOn: true,
          insurer: { select: INSURER_IDENTITY_SELECT },
        },
      }),
    ]);
    return { here, elsewhere };
  }

  policy(id: string) {
    return this.prisma.client.policy.findFirst({
      where: { id },
      select: {
        id: true,
        customerId: true,
        insuranceLineId: true,
        officeInsuranceLineId: true,
        expiryDate: true,
        insurer: { select: INSURER_IDENTITY_SELECT },
        parties: {
          where: { role: 'BENEFICIARY', effectiveTo: null },
          orderBy: { createdAt: 'asc' },
          select: { fullName: true, sharePercent: true },
        },
      },
    });
  }

  renewalCase(id: string) {
    return this.prisma.client.renewalCase.findFirst({
      where: { id },
      select: {
        id: true,
        policyId: true,
        opportunity: { select: { id: true } },
      },
    });
  }

  endorsement(id: string) {
    return this.prisma.client.endorsement.findFirst({
      where: { id },
      select: { id: true, policyId: true, type: true },
    });
  }

  opportunity(id: string) {
    return this.prisma.client.opportunity.findFirst({
      where: { id },
      select: { id: true, customerId: true },
    });
  }
}
