import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DataSharingApprovalRepository,
  type DataSharingApprovalWithAct,
  type DataSharingRequestInput,
} from '../../repositories/data-sharing-approval.repository';
import type { FilledWithAnswers } from '../../repositories/operation-form.repository';
import { UserRepository } from '../../repositories/user.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { AuditService } from '../audit/audit.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { isoDay } from '../finance/money-day';
import type { KnownAnswers } from '../operation-form/operation-form.config';
import {
  OperationFormService,
  type PreparedForm,
} from '../operation-form/operation-form.service';
import {
  jordanDayBounds,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import {
  assertSecureChannel,
  isSecureDataSharingChannel,
  SECURE_DATA_SHARING_CHANNELS,
} from '../security/secure-channel.util';
import { SlaTimerService } from '../sla/sla-timer.service';
import { VendorService } from '../supporting-operations/vendor.service';
import {
  CHANNEL_ON_PAPER,
  CONSENT_BASIS,
  DATA_SHARING_SLA_WORKFLOW,
  dataSharingApprovalAuditSnapshot,
  deriveDataSharingApprovalView,
  SHARING_DECISION_WORD,
  SHARING_DECISIONS,
  type SharingDecision,
} from './data-sharing-approval.config';
import type {
  ApproveDataSharingDto,
  CreateDataSharingApprovalDto,
} from './dto/create-data-sharing-approval.dto';
import type { ListDataSharingApprovalsQueryDto } from './dto/list-data-sharing-approvals-query.dto';

const DEFAULT_LIST_TAKE = 200;

const SYSTEM_FILLS: ReadonlySet<string> = new Set([
  'sharing.channel',
  'sharing.channelOther',
  'sharing.decision',
  'sharing.notes',
]);
/** A party of the register is named by the register. */
const OF_A_VENDOR: ReadonlySet<string> = new Set([
  ...SYSTEM_FILLS,
  'sharing.recipient',
]);

/**
 * M08 — Third Parties & Data Sharing. `data-sharing.request` (the maker,
 * broad) gates `create()`; `data-sharing.approve` (DPO, the checker) gates
 * the decision. See `data-sharing-approval.config.ts`'s header comment for
 * the risk-tiering wiring, the regulatory-channel exemption, and the
 * approve-vs-decline shape.
 *
 * The request and its decision are written on the office's own PRIV-FRM-09 in
 * the same transaction as the record. A request from before the form has none,
 * and is still decided.
 */
@Injectable()
export class DataSharingApprovalService {
  private readonly logger = new Logger(DataSharingApprovalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly repo: DataSharingApprovalRepository,
    private readonly vendors: VendorRepository,
    private readonly vendorRules: VendorService,
    private readonly forms: OperationFormService,
    private readonly users: UserRepository,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
  ) {}

  form() {
    return this.forms.template('DATA_SHARING', SYSTEM_FILLS);
  }

  async create(dto: CreateDataSharingApprovalDto, actorUserId: string) {
    const { request, prepared } = await this.checked(dto, actorUserId);
    const now = new Date();
    const slaDueAt = await this.slaTimer.computeDueAt(
      DATA_SHARING_SLA_WORKFLOW,
      now,
      { regulatoryChannel: request.isRegulatoryChannel },
    );

    const row = await this.prisma.client.$transaction(async (tx) => {
      const written = await this.repo.create(tx, {
        ...request,
        requestedByUserId: actorUserId,
        slaDueAt,
      });
      await this.forms.write(
        tx,
        prepared,
        { dataSharingApprovalId: written.id },
        actorUserId,
      );
      return written;
    });

    await this.recorded('CREATE', row, actorUserId);
    await this.slaTimer.startTimer({
      entityType: 'DataSharingApproval',
      entityId: row.id,
      workflowName: DATA_SHARING_SLA_WORKFLOW,
      dueAt: slaDueAt,
      baseDate: now,
      actorUserId,
    });
    return this.get(row.id, actorUserId);
  }

  /** The officer asked for more: whoever made the request writes it again, and it waits for him again. */
  async answer(
    id: string,
    dto: CreateDataSharingApprovalDto,
    actorUserId: string,
  ) {
    const existing = await this.load(id);
    const filled = await this.formOf(id);
    if (
      existing.decidedAt !== null ||
      !filled ||
      (await this.decisionOn(filled, actorUserId)) !== 'MORE_INFORMATION'
    )
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_NOTHING_WAS_ASKED',
          'Nothing more was asked about this request.',
        ),
      );
    if (existing.requestedByUserId !== actorUserId)
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_ANSWERED_BY_WHO_ASKED',
          'A request is completed by whoever made it.',
        ),
      );
    const { request, prepared } = await this.checked(dto, actorUserId, filled);
    await this.prisma.client.$transaction(async (tx) => {
      const { count } = await this.repo.rewrite(tx, id, request);
      if (count === 0) throw this.alreadyDecided(id);
      await this.forms.write(
        tx,
        prepared,
        { dataSharingApprovalId: id },
        actorUserId,
      );
    });
    await this.recorded('UPDATE', await this.load(id), actorUserId);
    return this.get(id, actorUserId);
  }

  async get(id: string, userId: string) {
    const row = await this.load(id);
    const filled = await this.formOf(id);
    const [view] = await this.withNames(
      [row],
      filled ? new Map([[id, filled]]) : new Map<string, FilledWithAnswers>(),
      userId,
    );
    const read = filled ? await this.forms.read(filled, userId) : null;
    return { ...view, answers: read?.answers ?? [] };
  }

  async list(query: ListDataSharingApprovalsQueryDto, userId: string) {
    const rows = await this.repo.findMany(
      {
        vendorId: query.vendorId,
        classification: query.classification,
        pendingOnly: query.pendingOnly,
      },
      DEFAULT_LIST_TAKE,
    );
    const filled = await this.forms.ofRecords('DATA_SHARING', {
      dataSharingApprovalId: { in: rows.map((r) => r.id) },
    });
    return this.withNames(
      rows,
      new Map(filled.map((f) => [f.dataSharingApprovalId as string, f])),
      userId,
    );
  }

  channels() {
    const today = todayInJordan();
    const quarter = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        Math.floor(today.getUTCMonth() / 3) * 3,
        1,
      ),
    );
    return this.repo.approvedChannels(
      jordanDayBounds(quarter).from,
      SECURE_DATA_SHARING_CHANNELS,
    );
  }

  async approve(id: string, dto: ApproveDataSharingDto, actorUserId: string) {
    const existing = await this.load(id);
    if (existing.decidedAt !== null) throw this.alreadyDecided(id);
    const channel =
      existing.noSecureChannelReason === null ? existing.channel : dto.channel;
    // PRIV-SOP-06, exception 1: the officer names a safe way, or nothing is sent.
    if (
      existing.noSecureChannelReason !== null &&
      (!channel || !isSecureDataSharingChannel(channel))
    )
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_NEEDS_A_SAFE_WAY',
          'No secure channel exists with this recipient: the officer names the safe way before approving.',
        ),
      );
    const filled = await this.formOf(id);
    await this.refuseWhileWaiting(filled, actorUserId);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'DataSharingApproval_maker_checker_distinct',
      makerId: existing.requestedByUserId,
      checkerId: actorUserId,
      entityId: id,
      context: 'DataSharingApproval.approve',
      actorUserId,
      reason: dto.combinedDutyReason,
    });
    const agreed = channel as DataSharingApprovalWithAct['channel'];
    await this.decide(id, filled, actorUserId, {
      decision: 'APPROVED',
      note: dto.note ?? '',
      known: this.channelOnPaper(agreed),
      write: (tx, at) =>
        this.repo.approve(tx, id, actorUserId, at, combinedDutyActId, agreed),
    });
    return this.get(id, actorUserId);
  }

  /** Leaves `approvedByUserId` null — "reviewed and declined," no
   * maker/checker distinct-actor requirement applies (see this file's
   * config header comment). */
  async decline(id: string, note: string, actorUserId: string) {
    await this.load(id);
    await this.decide(id, await this.formOf(id), actorUserId, {
      decision: 'REFUSED',
      note,
      known: {},
      write: (tx, at) => this.repo.decline(tx, id, at),
    });
    return this.get(id, actorUserId);
  }

  async ask(id: string, note: string, actorUserId: string) {
    const row = await this.load(id);
    if (row.decidedAt !== null) throw this.alreadyDecided(id);
    const filled = await this.formOf(id);
    if (!filled)
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_HAS_NO_FORM',
          'This request is from before the form: it is approved or declined.',
        ),
      );
    await this.refuseWhileWaiting(filled, actorUserId);
    const prepared = await this.withDecision(
      filled,
      actorUserId,
      'MORE_INFORMATION',
      note,
      {},
    );
    await this.prisma.client.$transaction(async (tx) => {
      // A conditional write that changes nothing but fails if the request was decided meanwhile.
      const { count } = await tx.dataSharingApproval.updateMany({
        where: { id, decidedAt: null },
        data: { description: row.description },
      });
      if (count === 0) throw this.alreadyDecided(id);
      await this.forms.write(
        tx,
        prepared,
        { dataSharingApprovalId: id },
        actorUserId,
      );
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataSharingApproval',
      entityId: id,
      afterValue: { decision: 'MORE_INFORMATION', reason: note },
      isSensitiveDataAccess: true,
    });
    return this.get(id, actorUserId);
  }

  /** PRIV-SOP-06, steps 1 to 5 and its two exceptions: what the request must say before it is kept. */
  private async checked(
    dto: CreateDataSharingApprovalDto,
    actorUserId: string,
    filled?: FilledWithAnswers,
  ): Promise<{ request: DataSharingRequestInput; prepared: PreparedForm }> {
    const noSecureChannelReason = dto.noSecureChannelReason ?? null;
    const isRegulatoryChannel = dto.isRegulatoryChannel ?? false;
    const channel =
      noSecureChannelReason === null ? dto.channel : 'OTHER_UNSECURED';
    if (!channel) throw new BadRequestException('channel is required');
    if (noSecureChannelReason === null)
      assertSecureChannel(dto.classification, channel);

    // What goes to the Central Bank through its own portal is the office's filing and needs no proof of
    // who asked. Anybody else who says he is a regulator is checked first.
    if (
      isRegulatoryChannel &&
      channel !== 'CBJ_REGULATORY_PORTAL' &&
      !dto.regulatorVerifiedHow
    )
      throw new UnprocessableEntityException(
        refusal(
          'REGULATOR_REQUEST_IS_NOT_VERIFIED',
          'A request that says it comes from a regulator is verified through an official channel and with the legal adviser first.',
        ),
      );

    const vendor = dto.vendorId
      ? await this.vendors.findById(dto.vendorId)
      : null;
    if (dto.vendorId) {
      if (!vendor)
        throw new NotFoundException(`Vendor ${dto.vendorId} not found.`);
      // "regulatory channels ... are exempt from the standard vendor-risk
      // assessment" — the exemption is scoped to THIS check only; the
      // classification/channel check above always runs.
      if (!isRegulatoryChannel) {
        const readiness = await this.vendorRules.dataShareReadiness(
          dto.vendorId,
          actorUserId,
        );
        if (!readiness.ready)
          throw new UnprocessableEntityException(
            refusal(
              'VENDOR_NOT_READY_FOR_A_DATA_SHARE',
              // The codes: the broker reads the sentence of the same code on the vendor's own page.
              `Vendor is not ready for a data share: ${readiness.reasons.join('; ')}`,
            ),
          );
      }
    }

    const prepared = await this.forms.prepare({
      operation: 'DATA_SHARING',
      filled,
      given: dto.answers,
      system: vendor ? OF_A_VENDOR : SYSTEM_FILLS,
      known: {
        ...(vendor ? { 'sharing.recipient': vendor.name } : {}),
        ...(noSecureChannelReason === null
          ? this.channelOnPaper(channel)
          : {
              'sharing.channel': CHANNEL_ON_PAPER.OTHER_UNSECURED.word,
              'sharing.channelOther': `لا توجد قناة آمنة مع هذه الجهة: ${noSecureChannelReason}`,
            }),
        'sharing.decision': '',
        'sharing.notes': '',
        'sharing.requester.name':
          (await this.users.displayNameForUserId(actorUserId)) ?? '',
        'sharing.requester.date': isoDay(todayInJordan()),
      },
      userId: actorUserId,
    });
    this.forms.refuseEmpty(prepared);
    const says = (meaning: string) => prepared.says.get(meaning);
    if (
      says('sharing.legalBasis') === CONSENT_BASIS &&
      !says('sharing.consentReference')
    )
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_NEEDS_ITS_CONSENT',
          'A share that stands on consent names the consent: its day and its number.',
        ),
      );
    return {
      prepared,
      request: {
        vendorId: dto.vendorId ?? null,
        description: [says('sharing.purpose'), says('sharing.dataCategories')]
          .filter((part) => part)
          .join(' — '),
        classification: dto.classification,
        channel,
        isRegulatoryChannel,
        noSecureChannelReason,
        regulatorVerifiedHow: isRegulatoryChannel
          ? (dto.regulatorVerifiedHow ?? null)
          : null,
      },
    };
  }

  private async decide(
    id: string,
    filled: FilledWithAnswers | undefined,
    actorUserId: string,
    act: {
      decision: Exclude<SharingDecision, 'MORE_INFORMATION'>;
      note: string;
      known: KnownAnswers;
      write: (
        tx: Parameters<DataSharingApprovalRepository['approve']>[0],
        at: Date,
      ) => ReturnType<DataSharingApprovalRepository['approve']>;
    },
  ): Promise<void> {
    const prepared = filled
      ? await this.withDecision(filled, actorUserId, act.decision, act.note, {
          ...act.known,
          'officer.name':
            (await this.users.displayNameForUserId(actorUserId)) ?? '',
          'officer.date': isoDay(todayInJordan()),
        })
      : null;
    await this.prisma.client.$transaction(async (tx) => {
      const { count } = await act.write(tx, new Date());
      if (count === 0) throw this.alreadyDecided(id);
      if (!prepared) return;
      await this.forms.write(
        tx,
        prepared,
        { dataSharingApprovalId: id },
        actorUserId,
      );
      await this.forms.complete(tx, prepared.id, actorUserId);
    });
    await this.recorded(
      act.decision === 'APPROVED' ? 'APPROVE' : 'REJECT',
      await this.load(id),
      actorUserId,
      act.note,
    );
    await this.slaTimer.resolve({
      entityType: 'DataSharingApproval',
      entityId: id,
      workflowName: DATA_SHARING_SLA_WORKFLOW,
      actorUserId,
    });
  }

  private withDecision(
    filled: FilledWithAnswers,
    userId: string,
    decision: SharingDecision,
    note: string,
    known: KnownAnswers,
  ): Promise<PreparedForm> {
    return this.forms.prepare({
      operation: 'DATA_SHARING',
      filled,
      given: [],
      system: OF_A_VENDOR,
      known: {
        ...known,
        'sharing.decision': SHARING_DECISION_WORD[decision],
        'sharing.notes': note,
      },
      userId,
    });
  }

  private channelOnPaper(
    channel: DataSharingApprovalWithAct['channel'],
  ): KnownAnswers {
    const { word, detail } = CHANNEL_ON_PAPER[channel];
    return { 'sharing.channel': word, 'sharing.channelOther': detail };
  }

  private async formOf(id: string): Promise<FilledWithAnswers | undefined> {
    return (
      await this.forms.ofRecords('DATA_SHARING', { dataSharingApprovalId: id })
    )[0];
  }

  private async decisionOn(
    filled: FilledWithAnswers,
    userId: string,
  ): Promise<SharingDecision | null> {
    const word = await this.forms.valueOf(filled, 'sharing.decision', userId);
    return (
      SHARING_DECISIONS.find((d) => SHARING_DECISION_WORD[d] === word) ?? null
    );
  }

  private async refuseWhileWaiting(
    filled: FilledWithAnswers | undefined,
    userId: string,
  ): Promise<void> {
    if (
      filled &&
      (await this.decisionOn(filled, userId)) === 'MORE_INFORMATION'
    )
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_WAITS_FOR_ITS_ANSWER',
          'More information was asked for and has not been given yet.',
        ),
      );
  }

  private async withNames(
    rows: DataSharingApprovalWithAct[],
    filled: ReadonlyMap<string, FilledWithAnswers>,
    userId: string,
  ) {
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => [
        r.requestedByUserId,
        r.approvedByUserId,
        filled.get(r.id)?.completedByUserId,
      ]),
    );
    const nameOf = (id: string | null | undefined) =>
      id ? (names.get(id) ?? null) : null;
    return Promise.all(
      rows.map(async (row) => {
        const form = filled.get(row.id);
        const says = (meaning: string) =>
          form ? this.forms.valueOf(form, meaning, userId) : null;
        return {
          ...deriveDataSharingApprovalView(row),
          serialYear: form?.serialYear ?? null,
          serialNumber: form?.serialNumber ?? null,
          recipient: await says('sharing.recipient'),
          note: await says('sharing.notes'),
          waitsForInformation:
            row.decidedAt === null &&
            form !== undefined &&
            (await this.decisionOn(form, userId)) === 'MORE_INFORMATION',
          requestedByMe: row.requestedByUserId === userId,
          requestedByName: nameOf(row.requestedByUserId),
          decidedByName: nameOf(
            row.approvedByUserId ?? form?.completedByUserId,
          ),
        };
      }),
    );
  }

  private alreadyDecided(id: string) {
    return new UnprocessableEntityException(
      refusal(
        'DATA_SHARING_ALREADY_DECIDED',
        `Data sharing request ${id} has already been decided.`,
      ),
    );
  }

  private recorded(
    action: RecordAuditEntryInput['action'],
    row: DataSharingApprovalWithAct,
    userId: string,
    note = '',
  ): Promise<void> {
    return this.safeAudit({
      userId,
      action,
      entityType: 'DataSharingApproval',
      entityId: row.id,
      afterValue: {
        ...dataSharingApprovalAuditSnapshot(row),
        ...(note ? { reason: note } : {}),
      },
      isSensitiveDataAccess: true,
    });
  }

  private async load(id: string) {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`Data sharing request ${id} not found.`);
    }
    return row;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DataSharingApproval audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
