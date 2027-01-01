import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DataClassification, FormOperation } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { maskTrailing } from '../../common/masking.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  FilledFormRepository,
  type WholeFilledForm,
} from '../../repositories/filled-form.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  FilledAnswersService,
  isMasked,
  mayOpenTop,
} from '../office-form/filled-answers.service';
import { needsReasonToOpen } from '../office-form/field-grade.config';
import { FormFactsService } from '../office-form/form-facts.service';
import { DOCX_TYPE, FormPaperService } from '../office-form/form-paper.service';
import { PaperService } from '../paper/paper.service';
import type { FormAnswerDto } from './dto/operation-form.dto';
import {
  factOnPaper,
  OperationFactsService,
  PAPER_OF,
  type RecordFacts,
} from './operation-facts.service';
import {
  OperationFormService,
  paperChangedMeanwhile,
} from './operation-form.service';

/** Their boxes are filled on the record's own screen, so what was written there is the paper. */
const FILLED_ON_ITS_OWN_SCREEN: ReadonlySet<FormOperation> = new Set([
  'THIRD_PARTY',
  'DATA_SHARING',
  'DESTRUCTION',
]);

type Where = 'RECORD' | 'PAPER';

/**
 * OWNER DECISION 245, PART 2 ITEM 10 — EACH OF THE TEN PRINTS FROM ITS RECORD, FILLED, AS THE PAPER.
 *
 * What the record holds is read from it at the moment of printing and is never kept twice. What the
 * paper asks and no record holds is written here, on the paper itself.
 */
@Injectable()
export class OperationPaperService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: OperationFactsService,
    private readonly forms: OperationFormService,
    private readonly filled: FilledFormRepository,
    private readonly answers: FilledAnswersService,
    private readonly facts: FormFactsService,
    private readonly paper: FormPaperService,
    private readonly papers: PaperService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  private mustHold(
    operation: FormOperation,
    act: 'read' | 'fill',
    actor: AuthenticatedUser,
  ): void {
    if (PAPER_OF[operation][act].some((code) => actor.permissions.has(code)))
      return;
    throw new ForbiddenException(
      refusal(
        'OPERATION_PAPER_NEEDS_ITS_RECORD_PERMISSION',
        'The paper of a record is opened and filled by whoever may open and work on the record.',
      ),
    );
  }

  private async read(
    operation: FormOperation,
    recordId: string,
    actor: AuthenticatedUser,
    withTop = false,
  ) {
    const record = await this.records.of(operation, recordId, actor.id);
    const form = await this.filled.findOfRecord(operation, record.link);
    const version = form?.version ?? (await this.forms.inUse(operation));
    const written = form
      ? await this.answers.clear(form, actor.id, withTop)
      : new Map<string, Map<number, string>>();
    const own = FILLED_ON_ITS_OWN_SCREEN.has(operation);
    const values = new Map<string, Map<number, string>>();
    const from = new Map<string, Where>();
    const closed = new Set<string>();
    for (const item of version.items) {
      if (item.hidden || item.kind !== 'FIELD') continue;
      const said = written.get(item.id);
      const fact =
        item.groupKey === null && item.meaning !== null
          ? factOnPaper(item, record.facts.get(item.meaning))
          : '';
      if (fact !== '' && !(own && said !== undefined)) {
        from.set(item.id, 'RECORD');
        // The grade of the box counts wherever its words come from.
        if (!withTop && item.grade !== null && needsReasonToOpen(item.grade))
          closed.add(item.id);
        else values.set(item.id, new Map([[0, fact]]));
      } else if (said !== undefined) {
        values.set(item.id, said);
        from.set(item.id, 'PAPER');
      }
    }
    return { record, form, version, values, from, closed, own };
  }

  /** The paper as the record fills it, and the boxes a person still writes. */
  async view(
    operation: FormOperation,
    recordId: string,
    actor: AuthenticatedUser,
  ) {
    this.mustHold(operation, 'read', actor);
    const { record, form, version, values, from, closed, own } =
      await this.read(operation, recordId, actor);
    const mayFill =
      PAPER_OF[operation].fill.some((c) => actor.permissions.has(c)) &&
      !(await this.isErased(record));
    let section: string | null = null;
    return {
      operation,
      name: version.title,
      version: version.version,
      signed: form?.signedDocumentId
        ? {
            fileName: form.signedDocument?.fileName ?? null,
            at: form.signedRecordedAt,
            needsReason: mayHoldTopGrade(version, form.answers),
          }
        : null,
      updatedAt: form?.updatedAt ?? null,
      /** True where the record's own screen fills the paper, and nothing is written here. */
      filledOnItsOwnScreen: own,
      mayFill,
      maySign: mayFill && form?.state !== 'SIGNED' && isReadyToSign(own, form),
      mayOpenTop: mayOpenTop(actor),
      boxes: version.items.flatMap((item) => {
        if (item.kind === 'SECTION') section = item.label;
        if (item.hidden || item.kind !== 'FIELD' || item.groupKey !== null)
          return [];
        const held = form?.answers.some((a) => a.itemId === item.id) ?? false;
        const sealed =
          closed.has(item.id) ||
          (item.grade !== null && needsReasonToOpen(item.grade) && held);
        const value = values.get(item.id)?.get(0) ?? null;
        const masked =
          value !== null &&
          (isMasked(item) || record.covered?.has(item.meaning ?? '') === true);
        return [
          {
            key: item.key,
            section,
            label: item.label,
            hint: item.hint,
            dataType: item.dataType ?? 'TEXT',
            options: item.options,
            required: item.required,
            meaning: item.meaning,
            value: value !== null && masked ? maskTrailing(value) : value,
            masked,
            from: from.get(item.id) ?? null,
            sealed,
          },
        ];
      }),
    };
  }

  /** What no record holds, written on the paper. A box the record fills is not written over. */
  async save(
    operation: FormOperation,
    recordId: string,
    given: readonly FormAnswerDto[],
    openedAt: string | null,
    actor: AuthenticatedUser,
  ) {
    this.mustHold(operation, 'fill', actor);
    const prepared = await this.oneAtATime(operation, recordId, async () => {
      const { record, form, version, from, own } = await this.read(
        operation,
        recordId,
        actor,
      );
      if (own)
        throw new ConflictException(
          refusal(
            'OPERATION_PAPER_IS_FILLED_ON_ITS_SCREEN',
            'This paper is filled on the screen of its record.',
          ),
        );
      await this.mustNotBeErased(record);
      this.mustNotBeSigned(form);
      if ((form?.updatedAt.toISOString() ?? null) !== openedAt)
        throw paperChangedMeanwhile();
      const written = await this.forms.prepare({
        operation,
        filled: form ?? undefined,
        given,
        known: {},
        system: new Set(
          version.items.flatMap((i) =>
            from.get(i.id) === 'RECORD' && i.meaning !== null
              ? [i.meaning]
              : [],
          ),
        ),
        userId: actor.id,
      });
      await this.prisma.client.$transaction((tx) =>
        this.forms.write(tx, written, this.linkOf(record), actor.id),
      );
      return written;
    });
    await this.audit.record({
      userId: actor.id,
      action: prepared.isNew ? 'CREATE' : 'UPDATE',
      entityType: 'FilledForm',
      entityId: prepared.id,
      afterValue: { operation, boxes: given.length },
    });
    return this.view(operation, recordId, actor);
  }

  /** Of two people who open a paper nobody has written on yet, one starts it. */
  private oneAtATime<T>(
    operation: FormOperation,
    recordId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    return this.users.withCapabilityLocked(
      `operation-paper:${operation}:${recordId}`,
      work,
    );
  }

  /** After his data was erased nothing about him is written again: nothing would ever erase it. */
  private async isErased(record: RecordFacts): Promise<boolean> {
    if (record.customerId === null) return false;
    const gone = await this.prisma.client.customer.count({
      where: { id: record.customerId, identityErasedAt: { not: null } },
    });
    return gone > 0;
  }

  private async mustNotBeErased(record: RecordFacts): Promise<void> {
    if (!(await this.isErased(record))) return;
    throw new ConflictException(
      refusal(
        'CUSTOMER_IDENTITY_ERASED',
        "This customer's data was erased: nothing of it is opened or changed.",
      ),
    );
  }

  /** His erasure takes the paper with it, so the paper names him. */
  private linkOf(record: RecordFacts) {
    return record.customerId === null
      ? record.link
      : { ...record.link, customerId: record.customerId };
  }

  private mustNotBeSigned(form: WholeFilledForm | null): void {
    if (form?.state !== 'SIGNED') return;
    throw new ConflictException(
      refusal(
        'OPERATION_PAPER_IS_SIGNED',
        'The signed copy of this paper is filed; what it says is not changed.',
      ),
    );
  }

  async print(
    operation: FormOperation,
    recordId: string,
    dto: { format?: 'pdf' | 'docx'; reason?: string },
    actor: AuthenticatedUser,
  ) {
    this.mustHold(operation, 'read', actor);
    if (dto.reason !== undefined) this.answers.requireTop(actor, dto.reason);
    const { form, version, values } = await this.read(
      operation,
      recordId,
      actor,
      dto.reason !== undefined,
    );
    if (dto.reason !== undefined)
      await this.answers.recordOpening(
        { id: form?.id ?? recordId },
        actor,
        dto.reason,
        version.items.filter(
          (i) =>
            i.grade !== null && needsReasonToOpen(i.grade) && values.has(i.id),
        ).length,
      );
    const format = dto.format ?? 'pdf';
    const office = await this.facts.office(actor.organizationId);
    const bytes =
      format === 'pdf'
        ? await this.paper.pdfOf(version, values, [office.name])
        : await this.paper.docx(version, values, [office.name]);
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'FilledForm',
      entityId: form?.id ?? recordId,
      afterValue: { operation, format, recordId },
    });
    return {
      bytes,
      contentType: format === 'pdf' ? 'application/pdf' : DOCX_TYPE,
      fileName: `${version.title}.${format}`,
    };
  }

  /** The signed copy, filed on the record it came out of. */
  async sign(
    operation: FormOperation,
    recordId: string,
    paperId: string,
    actor: AuthenticatedUser,
  ) {
    this.mustHold(operation, 'fill', actor);
    const id = await this.oneAtATime(operation, recordId, async () => {
      const { record, form, version, own } = await this.read(
        operation,
        recordId,
        actor,
      );
      await this.mustNotBeErased(record);
      this.mustNotBeSigned(form);
      if (!isReadyToSign(own, form))
        throw new ConflictException(
          refusal(
            'OPERATION_PAPER_IS_NOT_FINISHED',
            'This paper is finished on the screen of its record before its signed copy is filed.',
          ),
        );
      let id = form?.id ?? null;
      if (id === null) {
        const prepared = await this.forms.prepare({
          operation,
          given: [],
          known: {},
          system: new Set(),
          userId: actor.id,
        });
        await this.prisma.client.$transaction((tx) =>
          this.forms.write(tx, prepared, this.linkOf(record), actor.id),
        );
        id = prepared.id;
      }
      const signed = await this.filled.sign({
        id,
        paperId,
        userId: actor.id,
        classification: mayHoldTopGrade(version, form?.answers ?? [])
          ? 'HIGHLY_CONFIDENTIAL'
          : 'CONFIDENTIAL',
        customerId: record.customerId,
      });
      if (!signed) this.mustNotBeSigned({ state: 'SIGNED' } as WholeFilledForm);
      return id;
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'FilledForm',
      entityId: id,
      afterValue: { operation, state: 'SIGNED' },
    });
    return this.view(operation, recordId, actor);
  }

  async openSigned(
    operation: FormOperation,
    recordId: string,
    reason: string | undefined,
    actor: AuthenticatedUser,
  ) {
    this.mustHold(operation, 'read', actor);
    const { form, version } = await this.read(operation, recordId, actor);
    if (!form?.signedDocumentId)
      throw new NotFoundException('No signed copy is filed.');
    if (mayHoldTopGrade(version, form.answers)) {
      this.answers.requireTop(actor, reason);
      await this.answers.recordOpening(form, actor, reason ?? '', 1);
    }
    return this.papers.openNamed(form.signedDocumentId, actor.id);
  }
}

/** A paper with a screen of its own is signed after that screen finished it, and never started here. */
const isReadyToSign = (own: boolean, form: WholeFilledForm | null): boolean =>
  !own || form?.state === 'COMPLETE';

const mayHoldTopGrade = (
  version: Pick<WholeFilledForm['version'], 'paperOnly' | 'items'>,
  answers: readonly { grade: DataClassification }[],
): boolean =>
  version.paperOnly ||
  answers.some((a) => needsReasonToOpen(a.grade)) ||
  version.items.some(
    (i) => !i.hidden && i.grade !== null && needsReasonToOpen(i.grade),
  );
