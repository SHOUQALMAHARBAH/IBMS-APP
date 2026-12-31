import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow } from '../../common/pagination';
import { addMoney, toMoney } from '../../common/money.util';
import {
  CompanyNoticeRepository,
  mayReadNoticePolicy,
  NOTICE_ANSWER_CODE,
} from '../../repositories/company-notice.repository';
import { GatePolicyRepository } from '../../repositories/gate-policy.repository';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  CANCELLATION_CHANGE_TYPE,
  type CancellationBasis,
} from '../endorsement/endorsement.config';
import type { CreateEndorsementDto } from '../endorsement/dto/create-endorsement.dto';
import { EndorsementService } from '../endorsement/endorsement.service';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { MandateWarningService } from '../mandate/mandate-warning.service';
import {
  COVERAGE_EXTENSIONS,
  type CoverageTerm,
  NAMED_PERILS,
  SUM_INSURED_KINDS,
} from '../quotation/coverage-terms.config';
import { coverFromTheLinesLists } from './company-notice.config';
import type {
  CompanyNoticeDto,
  CompanyNoticesQueryDto,
  NoticeCoverageDto,
} from './dto/gate-policy.dto';
import type { PreparedByAnother } from './gate-change.service';
import { ended, GateBookService } from './gate-book.service';
import { dayText } from './gate-issue.config';

export const COMPANY_NOTICE_LABEL = 'COMPANY_NOTICE';
const PAGE_SIZE = 25;
/** Recording writes an endorsement, the change and its landing one after the other. */
const RECORDING_MS = 20_000;

type OfficeNotice = Awaited<
  ReturnType<CompanyNoticeRepository['forOffice']>
>[number];

/**
 * MODULE 17 (owner decision 247/1) — THE COMPANY BEGINS A CANCELLATION OR A CHANGE.
 *
 * It lands as a NOTICE: no policy, invoice or movement of the office changes by it. An employee records it
 * as the office's own ordinary endorsement or cancellation, with the company's figures and nothing typed
 * again, or answers with a reason. From the recording on, module 7 goes its usual way.
 */
@Injectable()
export class CompanyNoticeService {
  constructor(
    private readonly notices: CompanyNoticeRepository,
    private readonly gate: InsurerGateRepository,
    private readonly policies: GatePolicyRepository,
    private readonly company: GateCompanyService,
    private readonly book: GateBookService,
    private readonly documents: GateDocumentService,
    private readonly landing: GateLandingService,
    private readonly endorsements: EndorsementService,
    private readonly mandates: MandateWarningService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ── the company sends ────────────────────────────────────────────────────────────────────

  /** Everything a notice is refused for, read without writing it. */
  async read(
    gatePolicyId: string,
    dto: CompanyNoticeDto,
    actor: AuthenticatedUser,
  ) {
    const row = await this.book.issued(gatePolicyId, actor);
    if (row.acceptedAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_COMPANY_NOTICE_BEFORE_RECEIPT',
          'The office has not received this policy yet, so there is nothing of it to change.',
        ),
      );
    }
    if (ended(row)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_HAS_ENDED',
          'This policy has already ended or was cancelled.',
        ),
      );
    }
    const effectiveFrom = new Date(
      `${dto.effectiveFrom.slice(0, 10)}T00:00:00.000Z`,
    );
    if (effectiveFrom < row.inceptionDate || effectiveFrom > row.expiryDate) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_COMPANY_NOTICE_OUTSIDE_THE_PERIOD',
          "The day it takes effect is within the policy's own period.",
        ),
      );
    }
    const isCancellation = dto.changeType === CANCELLATION_CHANGE_TYPE;
    if (isCancellation) {
      if (row.changes.some((c) => c.isCancellation && c.state === 'SENT')) {
        throw new ConflictException(
          refusal(
            'GATE_CANCELLATION_ALREADY_ASKED',
            'The office asked to cancel this policy. Answer its request instead of beginning another.',
          ),
        );
      }
      if (
        row.companyNotices.some((n) => n.isCancellation && n.state === 'SENT')
      ) {
        throw this.cancellationWaits();
      }
    } else if (dto.newCoverage !== undefined) {
      this.assertCover(row.gateRequest.insuranceLineCode, dto.newCoverage);
    }
    const premium = toMoney(dto.premium ?? '0');
    const taxes = toMoney(dto.taxes ?? '0');
    const fees = toMoney(dto.fees ?? '0');
    return {
      row,
      data: {
        gatePolicyId,
        isCancellation,
        direction: isCancellation ? ('NEGATIVE' as const) : dto.direction!,
        changeType: dto.changeType,
        basis: isCancellation ? dto.basis! : null,
        effectiveFrom,
        reason: dto.reason,
        endorsementNumber: dto.endorsementNumber ?? null,
        premium,
        taxes,
        fees,
        total: addMoney(premium, taxes, fees),
        newCoverage:
          isCancellation || dto.newCoverage === undefined
            ? undefined
            : coverageToKeep(dto.newCoverage),
      },
    };
  }

  private assertCover(line: string | null, cover: NoticeCoverageDto): void {
    if (coverFromTheLinesLists(line, cover)) return;
    throw new UnprocessableEntityException(
      refusal(
        'GATE_COMPANY_NOTICE_COVER_INVALID',
        'The cover after the change is stated whole, with its sums insured and limits, from the lists of this line.',
      ),
    );
  }

  private cancellationWaits(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_COMPANY_NOTICE_CANCELLATION_WAITS',
        "A notice to cancel this policy already waits for the office's answer.",
      ),
    );
  }

  /** `prepared` — a second person confirms what another wrote and uploaded (owner decision 247/5). */
  async send(
    gatePolicyId: string,
    dto: CompanyNoticeDto,
    actor: AuthenticatedUser,
    prepared?: PreparedByAnother,
  ) {
    const { row, data } = await this.read(gatePolicyId, dto, actor);
    const parties = await this.company.mine(row.gateRequestId, actor);
    const uploader = { id: prepared?.byUserId ?? actor.id };
    const paper = await this.documents.ready(dto.paperId, uploader);
    const name = await this.company.nameOf(actor);
    let id: string;
    try {
      id = await this.gate.transaction(async (tx) => {
        const created = await this.notices.create(tx, parties, {
          ...data,
          sentByUserId: actor.id,
          sentByName: name,
        });
        await prepared?.close(tx);
        await this.documents.send(
          tx,
          parties,
          paper,
          {
            purpose: 'COMPANY_NOTICE',
            label: COMPANY_NOTICE_LABEL,
            gateCompanyNoticeId: created.id,
          },
          { side: 'COMPANY', id: actor.id, name },
        );
        await this.gate.note(tx, parties, {
          state: parties.state,
          side: 'COMPANY',
          actorUserId: actor.id,
          actorName: name,
          reason: 'COMPANY_NOTICE_SENT',
        });
        return created.id;
      });
    } catch (err) {
      // Two people sent a cancellation of one policy at the same moment.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw this.cancellationWaits();
      }
      throw err;
    }
    await this.documents.letGo([paper.paperId], uploader);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'GateCompanyNotice',
      entityId: id,
      afterValue: {
        gatePolicyId,
        changeType: data.changeType,
        total: data.total.toFixed(3),
      },
    });
    return this.book.book(actor);
  }

  // ── the office reads ─────────────────────────────────────────────────────────────────────

  async ofOffice(query: CompanyNoticesQueryDto, actor: AuthenticatedUser) {
    const all = await this.readable(actor);
    const found = query.state
      ? all.filter(({ notice }) => notice.state === query.state)
      : all;
    const window = pageWindow(query.page, PAGE_SIZE);
    const count = (state: OfficeNotice['state']) =>
      all.filter(({ notice }) => notice.state === state).length;
    return {
      items: found
        .slice(window.skip, window.skip + window.take)
        .map(({ notice, policy }) => ({
          ...notice,
          gateRequest: undefined,
          gateRequestId: undefined,
          insurerName:
            notice.gateRequest.rfqInsurer.insurer.legalNameAr ??
            notice.gateRequest.rfqInsurer.insurer.legalName,
          insuranceLineCode: notice.gateRequest.insuranceLineCode,
          policy: {
            id: policy.id,
            policyNumber: policy.policyNumber,
            customerId: policy.customer.id,
            customerName: policy.customer.legalName,
            customerNumber: policy.customer.customerNumber,
          },
        })),
      total: found.length,
      page: window.page,
      pageSize: window.take,
      counts: {
        all: all.length,
        SENT: count('SENT'),
        RECORDED: count('RECORDED'),
        DECLINED: count('DECLINED'),
      },
    };
  }

  /** Those of the policies this employee holds, or everybody's for whoever reads them all. */
  private async readable(actor: AuthenticatedUser) {
    const rows = await this.notices.forOffice(actor.organizationId);
    const policies = await this.notices.officePolicies(
      rows.map((r) => r.gateRequestId),
    );
    return rows.flatMap((notice) => {
      const policy = policies.get(notice.gateRequestId);
      return policy !== undefined && mayReadNoticePolicy(policy, actor)
        ? [{ notice, policy }]
        : [];
    });
  }

  // ── the office answers ───────────────────────────────────────────────────────────────────

  private async mine(id: string, actor: AuthenticatedUser) {
    const notice = await this.notices.notice(id);
    const policy =
      notice === null || notice.officeOrganizationId !== actor.organizationId
        ? undefined
        : (await this.notices.officePolicies([notice.gateRequestId])).get(
            notice.gateRequestId,
          );
    if (
      notice === null ||
      policy === undefined ||
      !mayReadNoticePolicy(policy, actor)
    ) {
      throw new NotFoundException('Notice not found');
    }
    return { notice, policy };
  }

  async openPaper(id: string, paperId: string, actor: AuthenticatedUser) {
    await this.mine(id, actor);
    return this.documents.open(paperId, 'OFFICE', actor, id);
  }

  private async toAnswer(id: string, actor: AuthenticatedUser) {
    const { notice, policy } = await this.mine(id, actor);
    const code = notice.isCancellation
      ? NOTICE_ANSWER_CODE.cancellation
      : NOTICE_ANSWER_CODE.change;
    if (!actor.permissions.has(code)) {
      throw new ForbiddenException(
        refusal(
          'GATE_COMPANY_NOTICE_NEEDS_ITS_CODE',
          `Answering this notice needs ${code}.`,
        ),
      );
    }
    return { notice, policy };
  }

  private alreadyAnswered(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_COMPANY_NOTICE_ALREADY_ANSWERED',
        "The company's notice was already answered.",
      ),
    );
  }

  /**
   * Records it as the office's own endorsement or cancellation. ⚠️ EACH STEP MAY BE THE LAST ONE THAT RAN:
   * pressed again, it goes on with the endorsement that names this notice and never makes a second one.
   */
  async record(
    id: string,
    mandateReason: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const { policy } = await this.toAnswer(id, actor);
    const recorded = await this.users.withCapabilityLocked(
      `company-notice:${id}`,
      async () => {
        const { notice } = await this.toAnswer(id, actor);
        if (notice.state !== 'SENT') throw this.alreadyAnswered();
        const parties = await this.gate.parties(notice.gateRequestId);
        if (parties === null) throw new NotFoundException('Notice not found');
        const before = await this.notices.endorsementOf(id);
        const endorsementId =
          before?.id ?? (await this.recordOnPolicy(notice, policy.id, actor));
        const asked = await this.policies.endorsementToSend(endorsementId);
        const name =
          (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
        await this.gate.transaction(async (tx) => {
          await this.policies.createChange(tx, parties, {
            gatePolicyId: notice.gatePolicyId,
            officeEndorsementId: endorsementId,
            gateCompanyNoticeId: id,
            isCancellation: notice.isCancellation,
            direction: notice.direction,
            changeType: notice.changeType,
            effectiveFrom: notice.effectiveFrom,
            requestedCoverage: asked?.targetCoverage ?? undefined,
            reason: notice.reason,
            // It never waited for the company: it was the company's from the start.
            sentAt: notice.sentAt,
            sentByUserId: actor.id,
            sentByName: name,
            state: 'CONFIRMED',
            endorsementNumber: notice.endorsementNumber,
            premium: notice.premium,
            taxes: notice.taxes,
            fees: notice.fees,
            total: notice.total,
            answeredAt: notice.sentAt,
            answeredByUserId: notice.sentByUserId,
            answeredByName: notice.sentByName,
          });
          const { count } = await this.notices.answer(tx, id, {
            state: 'RECORDED',
            answeredAt: new Date(),
            answeredByName: name,
          });
          if (count === 0) throw this.alreadyAnswered();
          await this.gate.note(tx, parties, {
            state: parties.state,
            side: 'OFFICE',
            actorUserId: actor.id,
            actorName: name,
            reason: 'COMPANY_NOTICE_RECORDED',
          });
        });
        return { endorsementId, isNew: before === null };
      },
      RECORDING_MS,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateCompanyNotice',
      entityId: id,
      afterValue: { state: 'RECORDED', endorsementId: recorded.endorsementId },
    });
    if (recorded.isNew) {
      await this.mandates.recordAct(
        'REQUEST_ENDORSEMENT',
        recorded.endorsementId,
        mandateReason,
        actor,
      );
    }
    // The company's figure on the endorsement, by the same landing as every confirmed change.
    await this.landing.land(actor.organizationId);
    return { policyId: policy.id, endorsementId: recorded.endorsementId };
  }

  private async recordOnPolicy(
    notice: NonNullable<Awaited<ReturnType<CompanyNoticeRepository['notice']>>>,
    policyId: string,
    actor: AuthenticatedUser,
  ): Promise<string> {
    const effectiveFrom = dayText(notice.effectiveFrom);
    if (notice.isCancellation) {
      if ((await this.notices.liveCancellationOf(policyId)) > 0) {
        throw new ConflictException(
          refusal(
            'GATE_COMPANY_NOTICE_CANCELLATION_UNDER_WAY',
            'A cancellation of this policy is already on its file. Withdraw it first, or answer the company with a reason.',
          ),
        );
      }
      const made = await this.endorsements.requestCancellation(
        policyId,
        {
          reason: notice.reason,
          basis: notice.basis as CancellationBasis,
          effectiveFrom,
        },
        actor,
        notice.id,
      );
      return made.id;
    }
    const cover = notice.newCoverage as unknown as KeptCoverage | null;
    const made = await this.endorsements.requestEndorsement(
      policyId,
      {
        type: notice.direction,
        changeType: notice.changeType as CreateEndorsementDto['changeType'],
        premiumAmount: notice.premium.toFixed(3),
        effectiveFrom,
        ...(cover === null ? {} : { targetCoverage: cover }),
      },
      actor,
      notice.id,
    );
    return made.id;
  }

  async decline(id: string, reason: string, actor: AuthenticatedUser) {
    const { notice, policy } = await this.toAnswer(id, actor);
    const parties = await this.gate.parties(notice.gateRequestId);
    if (parties === null) throw new NotFoundException('Notice not found');
    const name =
      (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
    await this.users.withCapabilityLocked(`company-notice:${id}`, async () => {
      // Recorded on the policy already, and only the last step was cut: it is finished, not declined.
      if ((await this.notices.endorsementOf(id)) !== null) {
        throw new ConflictException(
          refusal(
            'GATE_COMPANY_NOTICE_HALF_RECORDED',
            'This notice was already written on the policy. Record it again to finish it.',
          ),
        );
      }
      await this.gate.transaction(async (tx) => {
        const { count } = await this.notices.answer(tx, id, {
          state: 'DECLINED',
          answeredAt: new Date(),
          answeredByName: name,
          declineReason: reason,
        });
        if (count === 0) throw this.alreadyAnswered();
        await this.gate.note(tx, parties, {
          state: parties.state,
          side: 'OFFICE',
          actorUserId: actor.id,
          actorName: name,
          reason: 'COMPANY_NOTICE_DECLINED',
        });
      });
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateCompanyNotice',
      entityId: id,
      afterValue: { state: 'DECLINED' },
    });
    return { policyId: policy.id };
  }
}

interface KeptCoverage {
  sumsInsured: Record<string, string>;
  limits: Record<string, string>;
  namedPerils: string[];
  extensions: string[];
}

/** In the words an endorsement stores, so both sides read it alike and nothing is turned over later. */
function coverageToKeep(cover: NoticeCoverageDto): Prisma.InputJsonObject {
  const word = (list: readonly CoverageTerm[], code: string) =>
    list.find((term) => term.code === code)?.nameAr ?? code;
  const byName = (rows: NoticeCoverageDto['limits']) =>
    Object.fromEntries(
      rows.map((r) => [word(SUM_INSURED_KINDS, r.code), r.amount]),
    );
  return {
    sumsInsured: byName(cover.sumsInsured),
    limits: byName(cover.limits),
    namedPerils: cover.namedPerils.map((c) => word(NAMED_PERILS, c)),
    extensions: cover.extensions.map((c) => word(COVERAGE_EXTENSIONS, c)),
  };
}
