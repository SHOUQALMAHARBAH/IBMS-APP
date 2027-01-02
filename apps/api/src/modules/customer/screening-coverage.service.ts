import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow } from '../../common/pagination';
import { ScreeningService } from './screening.service';
import type { ListAgeFinding } from './screening-list-age.config';
import type { CoverageListQuery, PagedQuery } from './module15.dto';

/**
 * 🔴 WHAT COUNTS AS «SCREENED» (module 15 part 0 item 3).
 *
 * A customer is screened when a SANCTIONS check actually consulted a list and came back with an
 * answer. Three kinds of row are NOT that, and each used to read as if it were:
 *   • a row marked `recordedWithoutACheck` — the PEP and AML rows written before module 15;
 *   • a PENDING_INVESTIGATION row — the check ran and no populated list could be consulted;
 *   • no row at all.
 */
export const REAL_SANCTIONS_CHECK = {
  screeningType: 'SANCTIONS',
  recordedWithoutACheck: false,
  result: { in: ['CLEAR', 'HIT'] },
} satisfies Prisma.ScreeningResultWhereInput;

const UNSCREENED = {
  kycRecords: { none: { screeningResults: { some: REAL_SANCTIONS_CHECK } } },
} satisfies Prisma.CustomerWhereInput;

const ROW_INCLUDE = {
  kycRecords: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      screeningResults: {
        where: { screeningType: 'SANCTIONS', recordedWithoutACheck: false },
        orderBy: { screenedAt: 'desc' },
        take: 1,
        select: {
          result: true,
          screenedAt: true,
          datasetVersion: true,
          listAgeFindings: true,
        },
      },
    },
  },
  screeningNotDoneReasons: { orderBy: { recordedAt: 'desc' }, take: 1 },
} satisfies Prisma.CustomerInclude;

type CoverageRow = Prisma.CustomerGetPayload<{ include: typeof ROW_INCLUDE }>;

@Injectable()
export class ScreeningCoverageService {
  private readonly logger = new Logger(ScreeningCoverageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly screening: ScreeningService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Every customer is screened — with the list generation and the date — or carries a written
   * reason why not. This is the one list of those who are not.
   */
  async list(query: CoverageListQuery) {
    const filter = query.filter ?? 'unscreened';
    const search = query.search?.trim();
    const named: Prisma.CustomerWhereInput = search
      ? { legalName: { contains: search, mode: 'insensitive' } }
      : {};
    const where: Prisma.CustomerWhereInput =
      filter === 'all'
        ? named
        : filter === 'no-reason'
          ? { ...named, ...UNSCREENED, screeningNotDoneReasons: { none: {} } }
          : { ...named, ...UNSCREENED };
    const window = pageWindow(query.page, query.pageSize);

    const [rows, total, customers, unscreened, unscreenedNoReason] =
      await Promise.all([
        this.prisma.client.customer.findMany({
          where,
          include: ROW_INCLUDE,
          orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
          take: window.take,
          skip: window.skip,
        }),
        this.prisma.client.customer.count({ where }),
        this.prisma.client.customer.count(),
        this.prisma.client.customer.count({ where: UNSCREENED }),
        this.prisma.client.customer.count({
          where: { ...UNSCREENED, screeningNotDoneReasons: { none: {} } },
        }),
      ]);
    const names = await this.userNames(
      rows.flatMap((row) =>
        row.screeningNotDoneReasons.map((r) => r.recordedByUserId),
      ),
    );
    return {
      items: rows.map((row) => this.view(row, names)),
      total,
      page: window.page,
      pageSize: window.pageSize,
      summary: { customers, unscreened, unscreenedNoReason },
    };
  }

  async recordReason(
    customerId: string,
    reason: string,
    actor: AuthenticatedUser,
  ) {
    const text = reason.trim();
    if (text.length < DECLARATION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'SCREENING_NOT_DONE_REASON_TOO_SHORT',
          'Write why this customer is not screened, in at least ten characters.',
        ),
      );
    }
    const customer = await this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: { id: true },
    });
    if (customer === null) throw new NotFoundException('Customer not found');
    const row = await this.prisma.client.customerScreeningNotDoneReason.create({
      data: { customerId, reason: text, recordedByUserId: actor.id },
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CustomerScreeningNotDoneReason',
      entityId: row.id,
      afterValue: { customerId, reason: text },
    });
    return this.one(customerId);
  }

  /**
   * Screens a customer from this list. It needs a KYC file to hang the result on — the result
   * model belongs to a file — so a customer with none is told to open one, and nothing is
   * invented in its place.
   */
  async screenNow(customerId: string, actor: AuthenticatedUser) {
    const kyc = await this.prisma.client.kYCRecord.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (kyc === null) {
      const exists = await this.prisma.client.customer.findUnique({
        where: { id: customerId },
        select: { id: true },
      });
      if (exists === null) throw new NotFoundException('Customer not found');
      throw new UnprocessableEntityException(
        refusal(
          'SCREENING_COVERAGE_CUSTOMER_HAS_NO_FILE',
          'This customer has no KYC file yet. Open the file first; the screening is recorded on it.',
        ),
      );
    }
    await this.screening.run(kyc.id, actor.id, 'PERSON_ASKED');
    return this.one(customerId);
  }

  /**
   * MODULE 15 items 1 and 5 — every screening row of one KYC file, as what it WAS.
   *
   * Until this module no screen was sent a screening row at all, so nothing could show that an
   * old «PEP» or «AML» row was a copy of the sanctions outcome, nor declare an old list on the
   * result. `recordedWithoutACheck` and `listAgeFindings` travel as stored; nothing is derived
   * here, so the screen cannot say more than the row does.
   */
  async resultsForFile(kycRecordId: string) {
    const rows = await this.prisma.client.screeningResult.findMany({
      where: { kycRecordId },
      orderBy: [{ screenedAt: 'desc' }, { id: 'asc' }],
      take: 200,
      select: {
        id: true,
        screeningType: true,
        result: true,
        attemptOutcome: true,
        screenedAt: true,
        datasetVersion: true,
        recordedWithoutACheck: true,
        listAgeFindings: true,
        trigger: true,
      },
    });
    return {
      kycRecordId,
      results: rows.map((r) => ({
        ...r,
        listAgeFindings: Array.isArray(r.listAgeFindings)
          ? r.listAgeFindings
          : [],
      })),
    };
  }

  /** The warnings recorded before an operation (item 7), newest first. */
  async warnings(query: PagedQuery) {
    const window = pageWindow(query.page, query.pageSize);
    const [rows, total] = await Promise.all([
      this.prisma.client.screeningOperationWarning.findMany({
        orderBy: [{ recordedAt: 'desc' }, { id: 'asc' }],
        include: { customer: { select: { id: true, legalName: true } } },
        take: window.take,
        skip: window.skip,
      }),
      this.prisma.client.screeningOperationWarning.count(),
    ]);
    const names = await this.userNames(rows.map((r) => r.recordedByUserId));
    const opportunities = await this.opportunityOfWarnedRecords(rows);
    return {
      items: rows.map((row) => ({
        id: row.id,
        customer: { id: row.customer.id, name: row.customer.legalName },
        operation: row.operation,
        entityType: row.entityType,
        entityId: row.entityId,
        // Module 12 leftovers — where an amendment or a refund is READ: neither has a screen of
        // its own, both are a pane of the policy's opportunity file.
        opportunityId:
          opportunities.get(`${row.entityType}:${row.entityId}`) ?? null,
        conditions: row.conditions,
        reason: row.reason,
        recordedBy: names.get(row.recordedByUserId) ?? null,
        recordedAt: row.recordedAt.toISOString(),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /**
   * The opportunity file each warned record is read in, keyed `entityType:entityId`.
   *
   * Three reads for the whole page, never one per row. A record that no longer resolves (the
   * tenant scope hides another office's; a discarded one stays) simply has no link.
   */
  private async opportunityOfWarnedRecords(
    rows: readonly { entityType: string; entityId: string }[],
  ): Promise<Map<string, string>> {
    const idsOf = (type: string) => [
      ...new Set(
        rows.filter((r) => r.entityType === type).map((r) => r.entityId),
      ),
    ];
    const out = new Map<string, string>();
    const policyIds = idsOf('Policy');
    const endorsementIds = idsOf('Endorsement');
    const refundIds = idsOf('Refund');
    const [policies, endorsements, refunds] = await Promise.all([
      policyIds.length === 0
        ? []
        : this.prisma.client.policy.findMany({
            where: { id: { in: policyIds } },
            select: { id: true, opportunityId: true },
          }),
      endorsementIds.length === 0
        ? []
        : this.prisma.client.endorsement.findMany({
            where: { id: { in: endorsementIds } },
            select: { id: true, policy: { select: { opportunityId: true } } },
          }),
      refundIds.length === 0
        ? []
        : this.prisma.client.refund.findMany({
            where: { id: { in: refundIds } },
            select: {
              id: true,
              endorsement: {
                select: { policy: { select: { opportunityId: true } } },
              },
            },
          }),
    ]);
    // A policy brought in from before the system hangs on no opportunity.
    const at = (key: string, opportunityId: string | null) => {
      if (opportunityId !== null) out.set(key, opportunityId);
    };
    for (const p of policies) at(`Policy:${p.id}`, p.opportunityId);
    for (const e of endorsements) {
      at(`Endorsement:${e.id}`, e.policy.opportunityId);
    }
    for (const r of refunds) {
      at(`Refund:${r.id}`, r.endorsement.policy.opportunityId);
    }
    return out;
  }

  private async one(customerId: string) {
    const row = await this.prisma.client.customer.findUniqueOrThrow({
      where: { id: customerId },
      include: ROW_INCLUDE,
    });
    const names = await this.userNames(
      row.screeningNotDoneReasons.map((r) => r.recordedByUserId),
    );
    return this.view(row, names);
  }

  private view(row: CoverageRow, names: Map<string, string>) {
    const latestFile = row.kycRecords[0] ?? null;
    // The newest sanctions row across every file of this customer.
    const newest =
      row.kycRecords
        .flatMap((k) => k.screeningResults)
        .sort((a, b) => b.screenedAt.getTime() - a.screenedAt.getTime())[0] ??
      null;
    const answered =
      newest !== null && (newest.result === 'CLEAR' || newest.result === 'HIT');
    const findings = (newest?.listAgeFindings ?? null) as
      ListAgeFinding[] | null;
    const reason = row.screeningNotDoneReasons[0] ?? null;
    return {
      customer: { id: row.id, name: row.legalName, type: row.customerType },
      kycRecordId: latestFile?.id ?? null,
      kycStatus: latestFile?.status ?? null,
      screened: answered,
      /** A check ran and could consult no populated list — attempted, and nothing cleared. */
      attemptedWithoutAList: newest !== null && !answered,
      lastScreenedAt: answered ? newest.screenedAt.toISOString() : null,
      datasetVersion: answered ? newest.datasetVersion : null,
      listAge: answered ? findings : null,
      reason:
        reason === null
          ? null
          : {
              text: reason.reason,
              recordedBy: names.get(reason.recordedByUserId) ?? null,
              recordedAt: reason.recordedAt.toISOString(),
            },
    };
  }

  private async userNames(
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Screening coverage: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }
}
