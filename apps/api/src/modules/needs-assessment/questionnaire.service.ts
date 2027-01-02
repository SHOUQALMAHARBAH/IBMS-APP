import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  NeedsQuestionnaireRepository,
  storedQuestions,
  type QuestionnaireVersionRow,
} from '../../repositories/needs-questionnaire.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { questionsFor, type CustomerKind } from './needs-assessment.config';
import {
  itemsToStore,
  questionsOf,
  type StoredQuestion,
} from './questionnaire.config';
import type { PublishQuestionnaireDto } from './dto/questionnaire.dto';

/** Owner decision 252 item 1 — what the office asks, written by the office. */
@Injectable()
export class QuestionnaireService {
  constructor(
    private readonly repo: NeedsQuestionnaireRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async read(kind: CustomerKind) {
    const current = await this.repo.current(kind);
    const versions = await this.repo.versions(kind);
    const names = await this.users.displayNamesForUserIds(
      versions.map((v) => v.publishedByUserId),
    );
    const view = (v: QuestionnaireVersionRow) => ({
      id: v.id,
      number: v.number,
      publishedAt: v.publishedAt,
      publishedByName: v.publishedByUserId
        ? (names.get(v.publishedByUserId) ?? null)
        : null,
      bySystem: v.publishedByUserId === null,
      assessments: v._count.assessments,
    });
    return {
      kind,
      current: view(current),
      questions: this.toEdit(kind, storedQuestions(current)),
      versions: versions.map(view),
    };
  }

  /** The questions of one version, with the stopped ones marked and the system's own words beside the office's. */
  private toEdit(kind: CustomerKind, items: readonly StoredQuestion[]) {
    const stopped = new Set(items.filter((i) => i.stopped).map((i) => i.id));
    const own = new Map(questionsFor(kind).map((q) => [q.id, q]));
    return questionsOf(kind, items, { withStopped: true }).map((q) => ({
      ...q,
      stopped: stopped.has(q.id),
      systemPromptAr: own.get(q.id)?.promptAr ?? null,
      systemPrompt: own.get(q.id)?.prompt ?? null,
    }));
  }

  async version(id: string) {
    const version = await this.repo.findById(id);
    if (!version) throw new NotFoundException('Questionnaire not found');
    return {
      number: version.number,
      questions: questionsOf(version.customerKind, storedQuestions(version)),
    };
  }

  async publish(
    kind: CustomerKind,
    dto: PublishQuestionnaireDto,
    actor: AuthenticatedUser,
  ) {
    const current = await this.repo.current(kind);
    const items = itemsToStore(kind, dto.questions);
    const written =
      current.number === dto.basedOn
        ? await this.repo.publish({
            customerKind: kind,
            number: current.number + 1,
            items,
            publishedByUserId: actor.id,
          })
        : null;
    if (!written) {
      throw new ConflictException(
        refusal(
          'QUESTIONNAIRE_CHANGED_MEANWHILE',
          `The questionnaire is at version ${current.number}, not ${dto.basedOn}.`,
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'NeedsQuestionnaireVersion',
      entityId: written.id,
      beforeValue: { number: current.number },
      afterValue: {
        number: written.number,
        customerKind: kind,
        officeQuestions: items.filter(
          (i) => i.source === 'OFFICE' && !i.stopped,
        ).length,
      },
    });
    return this.read(kind);
  }
}
