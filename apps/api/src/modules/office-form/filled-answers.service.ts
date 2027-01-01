import {
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { OfficeFormItem } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { maskTrailing } from '../../common/masking.util';
import type {
  NewAnswer,
  WholeFilledForm,
} from '../../repositories/filled-form.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { EncryptionService } from '../security/encryption.service';
import { requireRevealReason } from '../security/reveal-reason';
import { storedAnswer } from './answer-value';
import { isKeptEncrypted, needsReasonToOpen } from './field-grade.config';
import type { PaperAnswers } from './form-paper.service';

/** Module 3's own code for a customer's medical paper: what a form says of his health is opened by it. */
export const OPEN_TOP_GRADE = 'customer.disability.manage';

export interface AnswerEdit {
  itemId: string;
  /** In the order of the lines; a box that stands alone has one. */
  rows: {
    value?: string | string[] | null;
    /** The line this one was, for an answer that was shown masked and is not typed again. */
    keepFrom?: number | null;
  }[];
}

const DAYS_THAT_HAVE_COME = /\.(birthDate|issuedOn)$/u;

/** The national number is shown by its last digits, as everywhere; the printed paper carries it whole. */
export const isMasked = (
  item: Pick<OfficeFormItem, 'kind' | 'gradeFloor' | 'grade'>,
): boolean =>
  item.kind === 'FIELD' &&
  item.gradeFloor === 'CONFIDENTIAL' &&
  item.grade === 'CONFIDENTIAL';

type Actor = Pick<AuthenticatedUser, 'id' | 'permissions'>;

/** Whoever fills applications or reads them; a checker of samples does neither. */
export const worksOnApplications = (actor: Actor): boolean =>
  actor.permissions.has('office-application.read') ||
  actor.permissions.has('office-application.fill');

export function mayOpenTop(actor: Actor): boolean {
  return actor.permissions.has(OPEN_TOP_GRADE);
}

/** What is filled in a form: sealed by its grade, and opened by it. */
@Injectable()
export class FilledAnswersService {
  constructor(
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly users: UserRepository,
  ) {}

  /** The code and the written reason, before anything of the top grade is opened. */
  requireTop(actor: Actor, reason: string | undefined): void {
    if (!mayOpenTop(actor))
      throw new ForbiddenException(
        refusal(
          'FORM_TOP_GRADE_NEEDS_PERMISSION',
          'What a form holds of the top grade is opened by its own permission.',
        ),
      );
    requireRevealReason(reason ?? '', 'answers of the top grade');
  }

  async recordOpening(
    form: Pick<WholeFilledForm, 'id'>,
    actor: Actor,
    reason: string,
    count: number,
  ): Promise<void> {
    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'FilledForm',
      entityId: form.id,
      afterValue: { drillDown: true, reason, boxes: count },
      isSensitiveDataAccess: true,
    });
  }

  /** Every answer in clear, for a print: those of the top grade only when they were opened. */
  async clear(
    form: WholeFilledForm,
    actorId: string,
    withTop: boolean,
  ): Promise<Map<string, Map<number, string>>> {
    const wanted = form.answers.filter(
      (a) => a.documentId === null && (withTop || !needsReasonToOpen(a.grade)),
    );
    const open = await this.encryption.decryptMany(
      'pii',
      wanted.map((a) => a.valueEnc),
      {
        userId: actorId,
        entityType: 'FilledForm',
        entityId: form.id,
        field: 'answers',
      },
    );
    const out = new Map<string, Map<number, string>>();
    wanted.forEach((answer, i) => {
      const value = answer.value ?? open[i] ?? '';
      if (value === '') return;
      const rows = out.get(answer.itemId) ?? new Map<number, string>();
      rows.set(answer.rowIndex, value);
      out.set(answer.itemId, rows);
    });
    return out;
  }

  /** The boxes of a form as the screen shows them: what is above the reader says only that it is there. */
  async view(form: WholeFilledForm, actorId: string, answers?: PaperAnswers) {
    const clear = answers ?? (await this.clear(form, actorId, false));
    const names = await this.users.displayNamesForUserIds(
      form.answers.map((a) => a.filledByUserId),
    );
    return form.version.items
      .filter((i) => !i.hidden)
      .map((item) => ({
        id: item.id,
        key: item.key,
        kind: item.kind,
        label: item.label,
        hint: item.hint,
        dataType: item.dataType,
        options: item.options,
        required: item.required,
        groupKey: item.groupKey,
        grade: item.grade,
        meaning: item.meaning,
        answers: form.answers
          .filter((a) => a.itemId === item.id)
          .sort((a, b) => a.rowIndex - b.rowIndex)
          .map((a) => {
            const value = clear.get(item.id)?.get(a.rowIndex) ?? null;
            const masked = value !== null && isMasked(item);
            return {
              id: a.id,
              rowIndex: a.rowIndex,
              value: masked ? maskTrailing(value) : value,
              masked,
              /** Of the top grade: written, and opened by its code and a reason. */
              sealed: needsReasonToOpen(a.grade),
              fileName:
                a.documentId === null ? null : (a.document?.fileName ?? null),
              source: a.source,
              filledByName: names.get(a.filledByUserId) ?? null,
              filledAt: a.filledAt,
            };
          }),
      }));
  }

  /** What is required and not there, by the section of the paper it stands in. */
  missing(form: WholeFilledForm) {
    if (form.version.paperOnly) return [];
    const answered = new Map<string, Set<number>>();
    for (const a of form.answers)
      answered.set(
        a.itemId,
        (answered.get(a.itemId) ?? new Set()).add(a.rowIndex),
      );
    const items = form.version.items.filter((i) => !i.hidden);
    const linesOf = (groupKey: string) =>
      new Set(
        items
          .filter((i) => i.groupKey === groupKey)
          .flatMap((i) => [...(answered.get(i.id) ?? [])]),
      );
    const out: {
      section: string | null;
      boxes: { id: string; label: string }[];
    }[] = [];
    let section: string | null = null;
    for (const item of items) {
      if (item.kind === 'SECTION') section = item.label;
      if (!item.required) continue;
      const has = answered.get(item.id) ?? new Set<number>();
      // A table nobody filled asks for nothing; a line somebody began is asked for whole.
      const complete =
        item.groupKey === null
          ? has.size > 0
          : [...linesOf(item.groupKey)].every((row) => has.has(row));
      if (complete) continue;
      let at = out.find((s) => s.section === section);
      if (!at) out.push((at = { section, boxes: [] }));
      at.boxes.push({ id: item.id, label: item.label });
    }
    return out;
  }

  /** What was typed, checked against its box, sealed by its grade; what did not change keeps its writer. */
  async prepare(
    form: WholeFilledForm,
    edits: readonly AnswerEdit[],
    actorId: string,
  ): Promise<{ itemIds: string[]; answers: NewAnswer[] }> {
    const boxes = new Map(
      form.version.items
        .filter((i) => i.kind === 'FIELD' && !i.hidden)
        .map((i) => [i.id, i]),
    );
    const held = await this.clear(form, actorId, true);
    const answers: NewAnswer[] = [];
    for (const edit of edits) {
      const item = boxes.get(edit.itemId);
      if (item === undefined || item.grade === null)
        throw new UnprocessableEntityException(
          refusal(
            'FORM_BOX_IS_NOT_OF_THIS_FORM',
            'One of the boxes does not belong to the version this was filled on.',
          ),
        );
      const before = form.answers.filter((a) => a.itemId === item.id);
      const rows = item.groupKey === null ? edit.rows.slice(0, 1) : edit.rows;
      for (const [rowIndex, row] of rows.entries()) {
        const from = row.keepFrom ?? null;
        const text =
          from === null
            ? storedAnswer(item, row.value ?? null)
            : (held.get(item.id)?.get(from) ?? '');
        if (text === '') continue;
        if (
          from === null &&
          item.dataType === 'DATE' &&
          DAYS_THAT_HAVE_COME.test(item.meaning ?? '') &&
          text > isoDay(todayInJordan())
        )
          throw new UnprocessableEntityException(
            refusal(
              'FORM_ANSWER_DAY_STILL_TO_COME',
              `"${item.label}" is a day that has come already.`,
              { الخانة: item.label },
            ),
          );
        const same = before.find(
          (a) =>
            a.rowIndex === (from ?? rowIndex) &&
            held.get(item.id)?.get(a.rowIndex) === text,
        );
        if (same) {
          answers.push({
            itemId: item.id,
            rowIndex,
            grade: same.grade,
            value: same.value,
            valueEnc: same.valueEnc,
            source: same.source,
            filledByUserId: same.filledByUserId,
            filledAt: same.filledAt,
          });
          continue;
        }
        answers.push(
          await this.seal(form.id, item, rowIndex, text, 'TYPED', actorId),
        );
      }
    }
    return { itemIds: edits.map((e) => e.itemId), answers };
  }

  async seal(
    formId: string,
    item: Pick<OfficeFormItem, 'id' | 'grade'>,
    rowIndex: number,
    text: string,
    source: NewAnswer['source'],
    actorId: string,
  ): Promise<NewAnswer> {
    const grade = item.grade ?? 'CONFIDENTIAL';
    const sealed = isKeptEncrypted(grade);
    return {
      itemId: item.id,
      rowIndex,
      grade,
      value: sealed ? null : text,
      valueEnc: sealed
        ? await this.encryption.encrypt('pii', text, {
            userId: actorId,
            entityType: 'FilledForm',
            entityId: formId,
            field: 'answers',
          })
        : null,
      source,
      filledByUserId: actorId,
      filledAt: new Date(),
    };
  }
}
