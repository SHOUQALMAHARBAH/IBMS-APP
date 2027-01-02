import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CUSTOMER_ENTITY_KINDS, Prisma } from '@ibms/db';
import { refusal } from '../../../common/domain-refusal-codes';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../../common/duty-segregation.view';
import { formatMoney, quantizeMoney } from '../../../common/money.util';
import { pageWindow, type Paginated } from '../../../common/pagination';
import { isCustomerVisibleTo } from '../../../common/rbac-visibility.util';
import { BlockedRecordRepository } from '../../../repositories/blocked-record.repository';
import {
  BroughtInPolicyRepository,
  lineOf,
  type BroughtInPolicyRow,
} from '../../../repositories/brought-in-policy.repository';
import { CustomerRepository } from '../../../repositories/customer.repository';
import { insurerNamePair } from '../../../repositories/insurer-identity';
import { LegacyImportBatchRepository } from '../../../repositories/legacy-import-batch.repository';
import { UserRepository } from '../../../repositories/user.repository';
import { AuditService } from '../../audit/audit.service';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { DutySegregationService } from '../../duty-segregation/duty-segregation.service';
import { todayInJordan } from '../../regulatory-returns/regulatory-shared';
import { IdentityDocumentKeyService } from '../../security/identity-document-key.service';
import type { AnswerBroughtInPoliciesDto } from '../dto/legacy-import.dto';
import { checkRow, type ImportReason } from './import-row.config';
import type { LandingContext, RefusedOutcome } from './import-rows.service';
import { stateOf } from './import-state';
import { latinDigits } from './import-template.config';

export interface BroughtInPolicyView {
  id: string;
  lineNumber: number;
  policyNumber: string;
  /** No name once his file is closed. */
  customer: { id: string; legalName: string | null; mayOpen: boolean };
  insurer: { ar: string; en: string };
  line: { ar: string; en: string };
  startsOn: string;
  endsOn: string;
  premium: string;
  state: 'READY' | 'WAITING' | 'CREATED' | 'LEFT_OUT';
  policyId: string | null;
}

export interface BroughtInPoliciesView extends Paginated<BroughtInPolicyView> {
  ready: number;
  waiting: number;
  created: number;
  leftOut: number;
  /** What the ready ones come to. */
  readyPremium: string;
  request: {
    id: string;
    policies: number;
    requestedBy: string | null;
    requestedByUserId: string;
    requestedAt: Date;
    decision: 'APPROVED' | 'REFUSED' | null;
    decisionReason: string | null;
    decidedBy: string | null;
    decidedAt: Date | null;
    combinedDutyAct: CombinedDutyActView | null;
  } | null;
}

/**
 * The sheet of policies in force (decision 213/2, closing stage item 19). A right row waits; whoever brought the
 * file in sees all of them and asks; a second person creates them together or refuses with a reason.
 * ⛔ No invoice and no commission: the office collected and earned those before the system.
 */
@Injectable()
export class ImportPoliciesService {
  private readonly logger = new Logger(ImportPoliciesService.name);

  constructor(
    private readonly repo: BroughtInPolicyRepository,
    private readonly batches: LegacyImportBatchRepository,
    private readonly customers: CustomerRepository,
    private readonly blocked: BlockedRecordRepository,
    private readonly documentKeys: IdentityDocumentKeyService,
    private readonly users: UserRepository,
    private readonly dutySegregation: DutySegregationService,
    private readonly audit: AuditService,
  ) {}

  /** One row, from its cells to the list the second person sees. */
  async land(
    row: {
      line: number;
      cells: Readonly<Record<string, string>>;
      startsAsExample?: boolean;
    },
    context: LandingContext,
  ): Promise<
    RefusedOutcome | { landed: true; customerId: string; rowName?: undefined }
  > {
    const { values, reasons } = checkRow({
      sheet: 'POLICIES',
      cells: row.cells,
      lists: context.lists,
      today: context.today,
      startsAsExample: row.startsAsExample,
    });
    const { startDate, endDate, policyNumber } = values;
    if (endDate && endDate < isoDay(todayInJordan())) {
      reasons.push({ code: 'POLICY_HAS_ENDED', field: 'endDate' });
    } else if (endDate && endDate === startDate) {
      reasons.push({ code: 'POLICY_END_IS_ITS_START', field: 'endDate' });
    }
    if (values.premium && quantizeMoney(values.premium).isZero()) {
      reasons.push({ code: 'POLICY_PREMIUM_IS_ZERO', field: 'premium' });
    }
    if (policyNumber) {
      const taken = await this.takenReason(policyNumber);
      if (taken) reasons.push(taken);
    }
    const found = values.customer
      ? await this.customerOf(values.customer, context.organizationId)
      : null;
    if (found && 'code' in found) reasons.push(found);
    if (reasons.length > 0 || !found || 'code' in found) {
      return { landed: false, reasons };
    }

    const officeOwn = context.lists.lines.some(
      (line) => line.value === values.line && line.officeOwn,
    );
    try {
      await this.repo.read({
        batchId: context.batchId,
        lineNumber: row.line,
        policyNumber,
        customerId: found.id,
        insurerId: values.insurer,
        insuranceLineId: officeOwn ? null : values.line,
        officeInsuranceLineId: officeOwn ? values.line : null,
        startsOn: new Date(`${startDate}T00:00:00.000Z`),
        endsOn: new Date(`${endDate}T00:00:00.000Z`),
        premium: quantizeMoney(values.premium),
        readByUserId: context.actorUserId,
      });
      return { landed: true, customerId: found.id };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return {
          landed: false,
          reasons: [{ code: 'POLICY_ALREADY_WAITS', field: 'policyNumber' }],
        };
      }
      this.logger.error(
        `Import ${context.batchId}: POLICIES line ${row.line} could not be written (${(err as Error).name})`,
        (err as Error).stack,
      );
      return { landed: false, reasons: [{ code: 'ROW_NOT_SAVED' }] };
    }
  }

  async list(
    batchId: string,
    query: { page?: number; pageSize?: number },
    actor: AuthenticatedUser,
  ): Promise<BroughtInPoliciesView> {
    await this.batchOf(batchId);
    const window = pageWindow(query.page, query.pageSize);
    const [{ rows, total }, counts, readyPremium, request] = await Promise.all([
      this.repo.page(batchId, window),
      this.repo.counts(batchId),
      this.repo.readyPremium(batchId),
      this.repo.lastRequest(batchId),
    ]);
    const names = new Map(
      (
        await this.users.findSummariesByIds(
          [request?.requestedByUserId, request?.decidedByUserId].filter(
            (id): id is string => Boolean(id),
          ),
        )
      ).map((p) => [p.id, p.fullName]),
    );
    const closed = new Set(
      (await this.blocked.behind(rows.map((r) => r.customerId))).map(
        (r) => r.customerId,
      ),
    );
    return {
      items: rows.map((row) => view(row, closed.has(row.customerId), actor)),
      total,
      page: window.page,
      pageSize: window.pageSize,
      ...counts,
      readyPremium: formatMoney(readyPremium ?? new Prisma.Decimal(0)),
      request: request && {
        id: request.id,
        policies: request.policies,
        requestedBy: names.get(request.requestedByUserId) ?? null,
        requestedByUserId: request.requestedByUserId,
        requestedAt: request.requestedAt,
        decision: request.decision,
        decisionReason: request.decisionReason,
        decidedBy: names.get(request.decidedByUserId ?? '') ?? null,
        decidedAt: request.decidedAt,
        combinedDutyAct: combinedDutyActView(request.combinedDutyAct),
      },
    };
  }

  /** Every ready row of the file, in one request. */
  async ask(batchId: string, actor: AuthenticatedUser) {
    const batch = await this.batchOf(batchId);
    if (stateOf(batch) === 'RUNNING') {
      throw new ConflictException(
        refusal(
          'IMPORT_IS_STILL_READING',
          `Import ${batchId} is still being read.`,
        ),
      );
    }
    const asked = await this.repo.ask(batchId, actor.id);
    if (!asked) {
      throw new ConflictException(
        refusal(
          'BROUGHT_IN_POLICIES_NONE_READY',
          `Import ${batchId} has no policy ready to ask for.`,
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'BroughtInPolicyRequest',
      entityId: asked.id,
      afterValue: { batchId, policies: asked.policies },
    });
    return this.list(batchId, {}, actor);
  }

  async leaveOut(id: string, actor: AuthenticatedUser) {
    const row = await this.repo.findRow(id);
    if (!row) throw new NotFoundException(`No policy row ${id}.`);
    if (!(await this.repo.leaveOut(id, actor.id))) {
      throw new ConflictException(
        refusal(
          'BROUGHT_IN_POLICY_IS_NOT_READY',
          `Row ${id} waits for its answer, or was decided.`,
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'BroughtInPolicy',
      entityId: id,
      customerId: row.customerId,
      afterValue: { leftOut: true, batchId: row.batchId, line: row.lineNumber },
    });
    return this.list(row.batchId, {}, actor);
  }

  async answer(
    requestId: string,
    dto: AnswerBroughtInPoliciesDto,
    actor: AuthenticatedUser,
  ) {
    const request = await this.repo.findRequest(requestId);
    if (!request) throw new NotFoundException('Request not found.');
    if (request.decision !== null) throw alreadyAnswered(requestId);
    const approving = dto.decision === 'APPROVED';
    if (approving) await this.assertStillTrue(request.rows);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'BroughtInPolicyRequest_maker_checker_distinct',
      makerId: request.requestedByUserId,
      checkerId: actor.id,
      entityId: requestId,
      context: 'BroughtInPolicyRequest.answer',
      refusing: !approving,
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const written = await this.repo.answer({
      requestId,
      decision: dto.decision,
      decisionReason: dto.decisionReason ?? null,
      decidedByUserId: actor.id,
      combinedDutyActId,
    });
    if (written.outcome === 'already') throw alreadyAnswered(requestId);
    if (written.outcome === 'number_taken') {
      // Issued here between the question above and the write: ask again, so the number is named.
      await this.assertStillTrue(request.rows);
      throw alreadyAnswered(requestId);
    }
    await this.audit.record({
      userId: actor.id,
      action: approving ? 'APPROVE' : 'UPDATE',
      entityType: 'BroughtInPolicyRequest',
      entityId: requestId,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason ?? null,
        batchId: request.batchId,
        policies: request.policies,
      },
    });
    for (const { policyId, row } of written.created) {
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'Policy',
        entityId: policyId,
        customerId: row.customerId,
        afterValue: {
          source: 'BROUGHT_IN',
          customerId: row.customerId,
          insurerId: row.insurerId,
          policyNumber: row.policyNumber,
          issuedPremium: formatMoney(row.premium),
          importBatchId: row.batchId,
        },
      });
    }
    return this.list(request.batchId, {}, actor);
  }

  /** Days may pass before the answer: what was true of a row is asked again, and the number that is not is named. */
  private async assertStillTrue(
    rows: readonly BroughtInPolicyRow[],
  ): Promise<void> {
    const today = todayInJordan().getTime();
    const ended = rows.find((r) => r.endsOn.getTime() < today);
    if (ended) {
      throw new UnprocessableEntityException(
        refusal(
          'BROUGHT_IN_POLICY_HAS_ENDED',
          `Policy ${ended.policyNumber} ended while the request waited.`,
          { الرقم: ended.policyNumber },
        ),
      );
    }
    const taken = await this.repo.takenNumbers(rows.map((r) => r.policyNumber));
    if (taken.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'BROUGHT_IN_POLICY_NUMBER_TAKEN',
          `The office has a policy numbered ${taken[0]} by now.`,
          { الرقم: taken[0] },
        ),
      );
    }
    const closed = await this.blocked.behind([
      ...new Set(rows.map((r) => r.customerId)),
    ]);
    if (closed.length > 0) {
      const { customerId } = closed[0];
      const row = rows.find((r) => r.customerId === customerId);
      throw new UnprocessableEntityException(
        refusal(
          'BROUGHT_IN_POLICY_CUSTOMER_IS_CLOSED',
          `The customer of policy ${row?.policyNumber ?? ''} is blocked.`,
          { الرقم: row?.policyNumber ?? '' },
        ),
      );
    }
  }

  private async takenReason(
    policyNumber: string,
  ): Promise<ImportReason | null> {
    const taken = await this.repo.numberIsTaken(policyNumber);
    return taken === null
      ? null
      : {
          code:
            taken === 'POLICY'
              ? 'POLICY_ALREADY_RECORDED'
              : 'POLICY_ALREADY_WAITS',
          field: 'policyNumber',
        };
  }

  /** By his national number, by an entity's registration number, or by the name on his paper. */
  private async customerOf(
    typed: string,
    organizationId: string,
  ): Promise<{ id: string } | ImportReason> {
    const reason = (code: ImportReason['code']): ImportReason => ({
      code,
      field: 'customer',
    });
    const number = latinDigits(typed).trim();
    const found = /\d/.test(number)
      ? await this.byNumber(number, organizationId)
      : null;
    const named = found
      ? [found]
      : await this.customers.findByNameInAFile(organizationId, typed);
    if (named.length === 0) return reason('POLICY_CUSTOMER_NOT_FOUND');
    if (named.length > 1) return reason('POLICY_CUSTOMER_IS_NOT_ONE');
    const [{ id }] = named;
    return (await this.blocked.behind([id])).length > 0
      ? reason('POLICY_CUSTOMER_IS_CLOSED')
      : { id };
  }

  private async byNumber(
    number: string,
    organizationId: string,
  ): Promise<{ id: string } | null> {
    for (const entityKind of CUSTOMER_ENTITY_KINDS) {
      const found = await this.customers.findCanonicalCollision(
        organizationId,
        { customerType: 'CORPORATE', registrationNumber: number, entityKind },
      );
      if (found) return found;
    }
    return /^\d+$/.test(number)
      ? this.customers.findByNationalNumber({
          nationalNumberKeys: this.documentKeys.nationalNumberForLookup(number),
        })
      : null;
  }

  private async batchOf(id: string) {
    const batch = await this.batches.findBatch(id);
    if (!batch) {
      throw new NotFoundException(`No import batch ${id} in this office.`);
    }
    return batch;
  }
}

function view(
  row: BroughtInPolicyRow,
  closed: boolean,
  actor: AuthenticatedUser,
): BroughtInPolicyView {
  const { legalName, legalNameAr } = insurerNamePair(row.insurer);
  const line = lineOf(row);
  return {
    id: row.id,
    lineNumber: row.lineNumber,
    policyNumber: row.policyNumber,
    customer: {
      id: row.customer.id,
      legalName: closed ? null : row.customer.legalName,
      mayOpen: !closed && isCustomerVisibleTo(row.customer, actor),
    },
    insurer: { ar: legalNameAr ?? legalName, en: legalName },
    line: { ar: line.nameAr, en: line.nameEn },
    startsOn: isoDay(row.startsOn),
    endsOn: isoDay(row.endsOn),
    premium: formatMoney(row.premium),
    state:
      row.policyId !== null
        ? 'CREATED'
        : row.leftOutAt !== null
          ? 'LEFT_OUT'
          : row.request?.decision === null
            ? 'WAITING'
            : 'READY',
    policyId: row.policyId,
  };
}

const isoDay = (day: Date): string => day.toISOString().slice(0, 10);

function alreadyAnswered(id: string): ConflictException {
  return new ConflictException(
    refusal(
      'BROUGHT_IN_REQUEST_ALREADY_ANSWERED',
      `Request ${id} was answered already.`,
    ),
  );
}
