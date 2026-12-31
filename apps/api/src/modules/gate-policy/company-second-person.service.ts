import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import {
  CompanyNoticeRepository,
  type ChangeDraftRow,
} from '../../repositories/company-notice.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { CompanyNoticeService } from './company-notice.service';
import type { AnswerChangeDto, CompanyNoticeDto } from './dto/gate-policy.dto';
import { GateBookService } from './gate-book.service';
import {
  GateChangeService,
  type PreparedByAnother,
} from './gate-change.service';

/** What the caller's press came to: it left for the office, or it waits for somebody else. */
export interface SentOrWaits {
  waitsForSecondPerson: boolean;
}

/**
 * MODULE 17 (owner decision 247/5) — «إعداد تختاره كل شركة لنفسها. الافتراضي بلا شخص ثانٍ.»
 *
 * Where a company chose two people, confirming a change or a cancellation, and beginning one, waits here
 * for a colleague who holds the same code. ⚠️ A REFUSAL goes out directly: it changes nothing.
 */
@Injectable()
export class CompanySecondPersonService {
  constructor(
    private readonly rows: CompanyNoticeRepository,
    private readonly company: GateCompanyService,
    private readonly changes: GateChangeService,
    private readonly notices: CompanyNoticeService,
    private readonly book: GateBookService,
    private readonly documents: GateDocumentService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ── the setting ──────────────────────────────────────────────────────────────────────────

  async mode(actor: AuthenticatedUser) {
    await this.company.company(actor);
    const row = await this.rows.changeMode(actor.organizationId);
    return {
      mode: row?.changeApprovalMode ?? ('COMBINED' as const),
      declaredAt: row?.changeApprovalModeDeclaredAt ?? null,
      declaredByName: await this.users.displayNameForUserId(
        row?.changeApprovalModeDeclaredByUserId ?? null,
      ),
    };
  }

  async declareMode(mode: 'SEGREGATED' | 'COMBINED', actor: AuthenticatedUser) {
    const before = await this.mode(actor);
    await this.rows.setChangeMode(actor.organizationId, mode, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Organization',
      entityId: actor.organizationId,
      beforeValue: { changeApprovalMode: before.mode },
      afterValue: { changeApprovalMode: mode },
    });
    return this.mode(actor);
  }

  private async needsAnother(actor: AuthenticatedUser): Promise<boolean> {
    return (await this.mode(actor)).mode === 'SEGREGATED';
  }

  // ── the first person ─────────────────────────────────────────────────────────────────────

  async answer(
    changeId: string,
    dto: AnswerChangeDto,
    actor: AuthenticatedUser,
  ): Promise<SentOrWaits> {
    if ((await this.rows.waitingAnswerOf(changeId)) > 0) {
      throw this.waitsAlready();
    }
    if (dto.answer === 'REFUSED' || !(await this.needsAnother(actor))) {
      await this.changes.answer(changeId, dto, actor);
      return { waitsForSecondPerson: false };
    }
    const { change } = await this.changes.readAnswer(changeId, dto, actor);
    if (dto.paperId) await this.documents.ready(dto.paperId, actor);
    return this.wait(change.gatePolicyId, changeId, dto, dto.paperId, actor);
  }

  async begin(
    gatePolicyId: string,
    dto: CompanyNoticeDto,
    actor: AuthenticatedUser,
  ): Promise<SentOrWaits> {
    if (!(await this.needsAnother(actor))) {
      await this.notices.send(gatePolicyId, dto, actor);
      return { waitsForSecondPerson: false };
    }
    await this.notices.read(gatePolicyId, dto, actor);
    await this.documents.ready(dto.paperId, actor);
    return this.wait(gatePolicyId, null, dto, dto.paperId, actor);
  }

  private waitsAlready(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_CHANGE_WAITS_FOR_SECOND_PERSON',
        'An answer to this change was written and waits for a second person at the company.',
      ),
    );
  }

  private async wait(
    gatePolicyId: string,
    gateChangeId: string | null,
    dto: AnswerChangeDto | CompanyNoticeDto,
    paperId: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<SentOrWaits> {
    const created = await this.rows
      .createDraft({
        gatePolicyId,
        gateChangeId,
        form: { ...dto } as unknown as Prisma.InputJsonValue,
        paperDocumentId: paperId ?? null,
        preparedByUserId: actor.id,
        preparedByName: await this.company.nameOf(actor),
      })
      .catch((err: unknown) => {
        // Two people wrote an answer to one change at the same moment.
        if ((err as { code?: string }).code === 'P2002') {
          throw this.waitsAlready();
        }
        throw err;
      });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CompanyChangeDraft',
      entityId: created.id,
      afterValue: { gatePolicyId, gateChangeId },
    });
    return { waitsForSecondPerson: true };
  }

  // ── the second person ────────────────────────────────────────────────────────────────────

  async waiting(actor: AuthenticatedUser) {
    await this.company.company(actor);
    const drafts = await this.rows.drafts(actor.id);
    if (drafts.length === 0) return [];
    const book = new Map((await this.book.book(actor)).map((p) => [p.id, p]));
    return drafts.map(({ preparedByUserId, paperDocumentId, ...draft }) => {
      const policy = book.get(draft.gatePolicyId);
      return {
        ...draft,
        mine: preparedByUserId === actor.id,
        hasPaper: paperDocumentId !== null,
        change:
          policy?.changes.find((c) => c.id === draft.gateChangeId) ?? null,
        policy:
          policy === undefined
            ? null
            : {
                id: policy.id,
                policyNumber: policy.policyNumber,
                gateRequest: policy.gateRequest,
              },
      };
    });
  }

  private async draft(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ChangeDraftRow> {
    await this.company.company(actor);
    const row = await this.rows.draft(id);
    if (row === null) throw new NotFoundException('Draft not found');
    if (row.state !== 'WAITING') throw this.decided();
    return row;
  }

  private decided(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_CHANGE_DRAFT_ALREADY_DECIDED',
        'This was already confirmed or sent back.',
      ),
    );
  }

  async confirm(id: string, actor: AuthenticatedUser): Promise<void> {
    const draft = await this.draft(id, actor);
    if (draft.preparedByUserId === actor.id) {
      throw new ConflictException(
        refusal(
          'GATE_CHANGE_NEEDS_ANOTHER_PERSON',
          'Your company chose that whoever wrote it does not confirm it.',
        ),
      );
    }
    const name = await this.company.nameOf(actor);
    const prepared: PreparedByAnother = {
      byUserId: draft.preparedByUserId,
      close: async (tx) => {
        const { count } = await this.rows.closeDraft(tx, id, {
          state: 'SENT',
          decidedByUserId: actor.id,
          decidedByName: name,
        });
        if (count === 0) throw this.decided();
      },
    };
    // Checked again as it stands today: the policy may have ended since it was written.
    if (draft.gateChangeId !== null) {
      await this.changes.answer(
        draft.gateChangeId,
        draft.form as unknown as AnswerChangeDto,
        actor,
        prepared,
      );
    } else {
      await this.notices.send(
        draft.gatePolicyId,
        draft.form as unknown as CompanyNoticeDto,
        actor,
        prepared,
      );
    }
    await this.recordDecision(id, 'SENT', actor);
  }

  /** The second person sends it back; whoever wrote it may take it back himself. */
  async giveBack(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.draft(id, actor);
    const name = await this.company.nameOf(actor);
    const { count } = await this.rows.transaction((tx) =>
      this.rows.closeDraft(tx, id, {
        state: 'RETURNED',
        decidedByUserId: actor.id,
        decidedByName: name,
        returnReason: reason,
      }),
    );
    if (count === 0) throw this.decided();
    await this.recordDecision(id, 'RETURNED', actor);
  }

  async seen(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.company.company(actor);
    await this.rows.markReturnSeen(id, actor.id);
  }

  private recordDecision(
    id: string,
    state: 'SENT' | 'RETURNED',
    actor: AuthenticatedUser,
  ) {
    return this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CompanyChangeDraft',
      entityId: id,
      afterValue: { state },
    });
  }
}
