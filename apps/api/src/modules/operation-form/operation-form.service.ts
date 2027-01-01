import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { FormOperation, OfficeFormItem, Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import {
  OperationFormRepository,
  type AnswerRow,
  type FilledWithAnswers,
  type FormVersionWithItems,
  type OperationRecord,
} from '../../repositories/operation-form.repository';
import {
  isKeptEncrypted,
  needsReasonToOpen,
} from '../office-form/field-grade.config';
import { EncryptionService } from '../security/encryption.service';
import type { FormAnswerDto } from './dto/operation-form.dto';
import {
  boxesOf,
  storedValue,
  type KnownAnswers,
  type OperationFormBox,
} from './operation-form.config';

export interface OperationFormTemplate {
  name: string;
  boxes: OperationFormBox[];
  /** What the paper asks for and this screen does not: a table, an attachment. Written on the print. */
  byHand: string[];
}

export interface ReadAnswer {
  key: string;
  section: string | null;
  label: string;
  meaning: string | null;
  value: string | null;
  /** The top grade: it is filled, and is not shown here. */
  covered: boolean;
}

export interface PreparedForm {
  id: string;
  isNew: boolean;
  /** When what is already on the paper was read: whoever wrote on it since is not written over. */
  readAt?: Date;
  operation: FormOperation;
  version: FormVersionWithItems;
  rows: AnswerRow[];
  /** Every answer the form will hold, by what the field is. */
  says: ReadonlyMap<string, string>;
  /** The names of the required boxes that will stand empty. */
  empty: string[];
}

export const paperChangedMeanwhile = () =>
  new ConflictException(
    refusal(
      'OPERATION_PAPER_CHANGED_MEANWHILE',
      'Somebody else wrote on this paper, or finished it, since it was opened.',
    ),
  );

/**
 * OWNER DECISION 249 — THE PAPER OF AN OPERATION IS FILLED FROM THE OPERATION'S OWN SCREEN.
 *
 * A record of the system keeps what the system works with; what its paper asks beyond that is an answer
 * on a `FilledForm` tied to the record, on the version the office has in use, with the grade the office
 * gave the field. What is confidential is encrypted here and nowhere in clear.
 */
@Injectable()
export class OperationFormService {
  constructor(
    private readonly forms: OperationFormRepository,
    private readonly encryption: EncryptionService,
  ) {}

  async template(
    operation: FormOperation,
    known: ReadonlySet<string>,
  ): Promise<OperationFormTemplate> {
    const version = await this.inUse(operation);
    return { name: version.title, ...boxesOf(version.items, known) };
  }

  /** Checks and encrypts before the transaction opens: nothing is written yet. */
  async prepare(input: {
    operation: FormOperation;
    filled?: FilledWithAnswers;
    given: readonly FormAnswerDto[];
    known: KnownAnswers;
    /** Meanings the system fills: refused when they come from the browser. */
    system: ReadonlySet<string>;
    userId: string;
  }): Promise<PreparedForm> {
    const { operation, filled, userId } = input;
    const version = filled?.version ?? (await this.inUse(operation));
    const id = filled?.id ?? randomUUID();
    const typed = new Set(
      boxesOf(version.items, input.system).boxes.map((b) => b.key),
    );
    const byKey = new Map(version.items.map((i) => [i.key, i]));
    const rows: AnswerRow[] = [];
    const clear = new Map<string, string>();

    for (const { key, value } of input.given) {
      const item = typed.has(key) ? byKey.get(key) : undefined;
      if (!item) throw this.formChanged();
      const stored = storedValue(item, value);
      if (stored === null)
        throw new UnprocessableEntityException(
          refusal(
            'OPERATION_FORM_ANSWER_NOT_TAKEN',
            `"${item.label}" does not take this answer.`,
            { الخانة: item.label },
          ),
        );
      rows.push(await this.row(item, 0, stored, 'TYPED', id, userId));
      clear.set(item.id, stored);
    }
    for (const item of version.items) {
      if (item.kind !== 'FIELD' || item.meaning === null) continue;
      if (!(item.meaning in input.known) || clear.has(item.id)) continue;
      const value = input.known[item.meaning];
      rows.push(await this.row(item, 0, value, 'FILE', id, userId));
      clear.set(item.id, value);
    }
    if (filled) {
      for (const answer of await this.inClear(filled, userId)) {
        if (answer.rowIndex === 0 && !clear.has(answer.itemId))
          clear.set(answer.itemId, answer.text);
      }
    }
    return {
      id,
      isNew: filled === undefined,
      readAt: filled?.updatedAt,
      operation,
      version,
      rows,
      says: new Map(
        version.items.flatMap((i) =>
          i.meaning && clear.get(i.id)
            ? [[i.meaning, clear.get(i.id) as string]]
            : [],
        ),
      ),
      empty: version.items
        .filter((i) => i.required && typed.has(i.key) && !clear.get(i.id))
        .map((i) => i.label),
    };
  }

  /** A paper is not finished while a required box of it stands empty. */
  refuseEmpty(prepared: PreparedForm): void {
    if (prepared.empty.length === 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'OPERATION_FORM_BOX_IS_EMPTY',
        `Required boxes are empty: ${prepared.empty.join(', ')}.`,
        { الخانات: prepared.empty.map((l) => `«${l}»`).join('، ') },
      ),
    );
  }

  async write(
    tx: TenantTransactionClient,
    prepared: PreparedForm,
    record: OperationRecord & { customerId?: string },
    userId: string,
  ): Promise<void> {
    if (prepared.isNew) {
      await this.forms.create(tx, {
        id: prepared.id,
        version: prepared.version,
        operation: prepared.operation,
        record,
        userId,
      });
    }
    const written = await this.forms.write(
      tx,
      prepared.id,
      prepared.rows,
      userId,
      prepared.readAt,
    );
    if (!written) throw paperChangedMeanwhile();
  }

  complete(tx: TenantTransactionClient, id: string, userId: string) {
    return this.forms.complete(tx, id, userId);
  }

  find(id: string) {
    return this.forms.find(id);
  }

  ofRecords(operation: FormOperation, where: Prisma.FilledFormWhereInput) {
    return this.forms.ofRecords(operation, where);
  }

  /** A second line beside an answer, for what the paper gives no box of its own. */
  async note(
    filled: FilledWithAnswers,
    meaning: string,
    text: string,
    userId: string,
  ): Promise<AnswerRow[]> {
    const item = filled.version.items.find((i) => i.meaning === meaning);
    if (!item) return [];
    return [await this.row(item, 1, text, 'TYPED', filled.id, userId)];
  }

  /** One answer, by what the field is. Opens nothing else. */
  async valueOf(
    filled: FilledWithAnswers,
    meaning: string,
    userId: string,
  ): Promise<string | null> {
    const item = filled.version.items.find((i) => i.meaning === meaning);
    const held = filled.answers.find(
      (a) => a.itemId === item?.id && a.rowIndex === 0,
    );
    if (!held) return null;
    return (
      held.value ??
      (await this.inClear({ ...filled, answers: [held] }, userId))[0].text
    );
  }

  async read(
    filled: FilledWithAnswers,
    userId: string,
  ): Promise<{ answers: ReadAnswer[]; notes: ReadonlyMap<string, string> }> {
    const held = new Map<string, string>();
    const notes = new Map<string, string>();
    const items = new Map(filled.version.items.map((i) => [i.id, i]));
    for (const a of await this.inClear(filled, userId)) {
      if (a.rowIndex === 0) held.set(a.itemId, a.text);
      const meaning = items.get(a.itemId)?.meaning;
      if (a.rowIndex === 1 && meaning) notes.set(meaning, a.text);
    }
    const answers: ReadAnswer[] = [];
    let section: string | null = null;
    for (const item of filled.version.items) {
      if (item.kind === 'SECTION') section = item.label;
      if (item.hidden || item.kind !== 'FIELD' || item.groupKey !== null)
        continue;
      const covered =
        item.grade !== null &&
        needsReasonToOpen(item.grade) &&
        filled.answers.some((a) => a.itemId === item.id);
      answers.push({
        key: item.key,
        section,
        label: item.label,
        meaning: item.meaning,
        value: covered ? null : (held.get(item.id) ?? null),
        covered,
      });
    }
    return { answers, notes };
  }

  async inUse(operation: FormOperation): Promise<FormVersionWithItems> {
    const version = await this.forms.versionInUse(operation);
    if (version === null)
      throw new UnprocessableEntityException(
        refusal(
          'OPERATION_FORM_IS_MISSING',
          `The office has no form in use for ${operation}.`,
        ),
      );
    return version;
  }

  private formChanged() {
    return new UnprocessableEntityException(
      refusal(
        'OPERATION_FORM_CHANGED_MEANWHILE',
        'A box was sent that is not on the form in use.',
      ),
    );
  }

  private async row(
    item: OfficeFormItem,
    rowIndex: number,
    text: string,
    source: AnswerRow['source'],
    filledFormId: string,
    userId: string,
  ): Promise<AnswerRow> {
    const grade = item.grade ?? 'CONFIDENTIAL';
    const at = { itemId: item.id, rowIndex, grade, source };
    if (text === '') return { ...at, value: null, valueEnc: null };
    if (!isKeptEncrypted(grade)) return { ...at, value: text, valueEnc: null };
    return {
      ...at,
      value: null,
      valueEnc: await this.encryption.encrypt('pii', text, {
        userId,
        entityType: 'FilledForm',
        entityId: filledFormId,
        field: 'answer',
      }),
    };
  }

  private async inClear(filled: FilledWithAnswers, userId: string) {
    const opened = await this.encryption.decryptMany(
      'pii',
      filled.answers.map((a) =>
        needsReasonToOpen(a.grade) ? null : a.valueEnc,
      ),
      {
        userId,
        entityType: 'FilledForm',
        entityId: filled.id,
        field: 'answers',
      },
    );
    return filled.answers.map((a, i) => ({
      itemId: a.itemId,
      rowIndex: a.rowIndex,
      // The top grade is not opened here; that it is filled is enough to know it is not empty.
      text: a.value ?? opened[i] ?? '•',
    }));
  }
}
