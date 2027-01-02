import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  ApplicationKind,
  OfficeForm,
  OfficeFormItem,
  OfficeFormPurpose,
} from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  OfficeFormRepository,
  type LineRef,
  type UploadedPaper,
} from '../../repositories/office-form.repository';
import { STORED_FILE_MAX_BYTES } from '../../repositories/document.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refuseWordForm } from '../insurer/office-insurer-form.service';
import {
  PAPER_MAX_ITEMS,
  readPaper,
  type PaperReading,
} from '../insurer/word-form/word-paper-reader';
import {
  defaultForms,
  definitionItems,
  marginWords,
} from './default-forms.config';
import type {
  BuildFormDto,
  GradeForQuery,
  NewFormDto,
  SaveReviewDto,
  SetUsesDto,
} from './dto/office-form.dto';
import { proposeGrade } from './field-grade.config';
import {
  ANSWERED_KINDS,
  editedItems,
  hasPlace,
  type KeptItem,
} from './form-items';
import {
  asksAboutHealth,
  healthQuestionsLeft,
  isHealthOrLife,
  withHealthMarks,
  withWhatWasSaid,
} from './health-marks';
import { DOCX_TYPE, FormPaperService, NO_ANSWERS } from './form-paper.service';
import { proposeMeaning, TABLE_MEANING } from './meaning.config';
import { APPLICATION_KINDS, FORM_OPERATIONS } from './office-form.types';

/** Files the system keeps as a paper and reads no boxes from, recognised by what they hold. */
const AS_IT_IS: readonly { type: string; starts: number[] }[] = [
  { type: 'application/pdf', starts: [0x25, 0x50, 0x44, 0x46] },
  { type: 'image/png', starts: [0x89, 0x50, 0x4e, 0x47] },
  { type: 'image/jpeg', starts: [0xff, 0xd8, 0xff] },
];

export const GENERAL_FORM = 'GENERAL';

interface Stamped {
  title: string;
  subtitle: string | null;
  items: readonly OfficeFormItem[];
}

/** What the screen opened, in one word: a second person's save is refused when it no longer holds. */
const stampOf = (version: Stamped): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        version.title,
        version.subtitle,
        version.items.map((i) => itemView({ ...i, id: '' })),
      ]),
    )
    .digest('hex');

type FoundVersion = NonNullable<
  Awaited<ReturnType<OfficeFormRepository['version']>>
>;

const found = (version: FoundVersion | null): FoundVersion => {
  if (version === null) throw new NotFoundException('Form version not found');
  return version;
};

/** OWNER DECISIONS 249 AND 252/4 — the office's own forms: brought in, checked, tied and switched on. */
@Injectable()
export class OfficeFormManageService {
  constructor(
    private readonly forms: OfficeFormRepository,
    private readonly paper: FormPaperService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ─── Reading ─────────────────────────────────────────────────────────────────────────────

  async list(purpose?: OfficeFormPurpose) {
    const rows = await this.forms.list(purpose);
    return rows.map(({ versions, uses, _count, ...form }) => {
      const view = (state: 'ACTIVE' | 'REVIEW') => {
        const v = versions.find((x) => x.state === state);
        return v === undefined
          ? null
          : {
              id: v.id,
              version: v.version,
              title: v.title,
              paperOnly: v.paperOnly,
              createdAt: v.createdAt,
              fields: v.items.filter((i) => i.kind === 'FIELD' && !i.hidden)
                .length,
              unanswered: unanswered(v.items),
            };
      };
      return {
        ...headOf(form),
        active: view('ACTIVE'),
        review: view('REVIEW'),
        uses: uses.map(useView),
        filled: _count.filledForms,
        versions: _count.versions,
      };
    });
  }

  async read(id: string) {
    const form = await this.forms.find(id);
    if (form === null) throw new NotFoundException('Form not found');
    const names = await this.users.displayNamesForUserIds(
      form.versions
        .flatMap((v) => [v.createdByUserId, v.activatedByUserId])
        .filter((u) => u !== null),
    );
    const named = (userId: string | null) =>
      userId === null ? null : (names.get(userId) ?? null);
    return {
      ...headOf(form),
      uses: form.uses.map(useView),
      versions: form.versions.map((v) => ({
        id: v.id,
        version: v.version,
        state: v.state,
        title: v.title,
        paperOnly: v.paperOnly,
        hasFile: v.builtInPaper !== null || v.sourceDocumentId !== null,
        createdAt: v.createdAt,
        createdByName: named(v.createdByUserId),
        activatedAt: v.activatedAt,
        activatedByName: named(v.activatedByUserId),
        filled: v._count.filledForms,
      })),
    };
  }

  async readVersion(versionId: string) {
    const v = found(await this.forms.version(versionId));
    return {
      id: v.id,
      form: headOf(v.form),
      version: v.version,
      state: v.state,
      title: v.title,
      subtitle: v.subtitle,
      paperOnly: v.paperOnly,
      hasFile: v.builtInPaper !== null || v.sourceDocumentId !== null,
      unanswered: unanswered(v.items),
      stamp: stampOf(v),
      meanings: meaningsOffered(v.form.purpose),
      items: v.items.map(itemView),
    };
  }

  /** The paper's page, each box marked with the place the reader gave it. */
  async page(versionId: string): Promise<{ html: string }> {
    const v = found(await this.forms.version(versionId));
    return {
      html: v.paperOnly
        ? ''
        : await this.paper.html(v, NO_ANSWERS, [], { withPlaces: true }),
    };
  }

  /** The empty paper, to be written on by hand. */
  async blank(versionId: string, format: 'pdf' | 'docx') {
    const v = found(await this.forms.version(versionId));
    if (v.paperOnly) return this.sourceFile(versionId);
    return {
      bytes:
        format === 'pdf'
          ? await this.paper.pdfOf(v, NO_ANSWERS, [])
          : await this.paper.docx(v, NO_ANSWERS, []),
      contentType: format === 'pdf' ? 'application/pdf' : DOCX_TYPE,
      fileName: `${v.title}.${format}`,
    };
  }

  async sourceFile(versionId: string) {
    const v = found(await this.forms.version(versionId));
    const source = await this.paper.sourceOf(v);
    if (source === null)
      throw new NotFoundException('This form was written here, not uploaded.');
    return source;
  }

  /** The grade the system proposes for what the office just wrote, and the least it allows. */
  gradeFor(query: GradeForQuery) {
    return proposeGrade({
      label: query.label,
      hint: query.hint,
      section: query.section,
      kind: query.kind,
      dataType: query.dataType,
    });
  }

  // ─── Bringing one in ─────────────────────────────────────────────────────────────────────

  /** What a file becomes: read into boxes, or kept as it is when it holds no boxes to read. */
  private readFile(
    file: Express.Multer.File | undefined,
    purpose: OfficeFormPurpose,
    name: string,
  ) {
    if (file === undefined || file.buffer.length === 0)
      throw new UnprocessableEntityException(
        refusal('OFFICE_FORM_FILE_MISSING', 'No file was sent.'),
      );
    if (file.buffer.length > STORED_FILE_MAX_BYTES)
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_FILE_TOO_LARGE',
          'The file is larger than 2 MB, which is the most a form may be.',
        ),
      );
    const kept = AS_IT_IS.find((k) =>
      k.starts.every((b, i) => file.buffer[i] === b),
    );
    const paper = (contentType: string): UploadedPaper => ({
      fileName: Buffer.from(file.originalname, 'latin1').toString('utf8'),
      contentType,
      bytes: file.buffer,
    });
    if (kept !== undefined) {
      return {
        paper: paper(kept.type),
        version: {
          title: name,
          subtitle: null,
          headerText: null,
          footerText: null,
          builtInPaper: null,
          paperOnly: true,
          items: [] as KeptItem[],
        },
      };
    }
    let reading: PaperReading;
    try {
      reading = readPaper(file.buffer);
    } catch (err) {
      refuseWordForm(err);
    }
    notTooLong(reading.items.length);
    return {
      paper: paper(DOCX_TYPE),
      version: {
        title: reading.title || name,
        subtitle: reading.subtitle,
        headerText: marginWords(reading.headerText),
        footerText: marginWords(reading.footerText),
        builtInPaper: null,
        paperOnly: false,
        items: readItems(reading, purpose),
      },
    };
  }

  async upload(
    dto: NewFormDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const read = this.readFile(file, dto.purpose, dto.name);
    const made = await this.forms.create({
      name: dto.name,
      purpose: dto.purpose,
      userId: actor.id,
      paper: read.paper,
      version: marked(dto, read.version),
    });
    await this.record(actor, 'CREATE', made.formId, {
      versionId: made.versionId,
      uploaded: true,
    });
    return made;
  }

  /** Written by hand on the same screen: for a scan, or for an office with no paper at all. */
  async build(dto: BuildFormDto, actor: AuthenticatedUser) {
    notTooLong(dto.items.length);
    const made = await this.forms.create({
      name: dto.name,
      purpose: dto.purpose,
      userId: actor.id,
      paper: null,
      version: marked(dto, {
        title: dto.title,
        subtitle: dto.subtitle ?? null,
        headerText: null,
        footerText: null,
        builtInPaper: null,
        paperOnly: false,
        items: editedItems(dto.purpose, [], dto.items, {
          userId: actor.id,
          at: new Date(),
        }),
      }),
    });
    await this.record(actor, 'CREATE', made.formId, {
      versionId: made.versionId,
      written: true,
    });
    return made;
  }

  /** A change is a new version: of another file, or of the one in use, to be changed on the screen. */
  async newVersion(
    formId: string,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const form = await this.forms.find(formId);
    if (form === null) throw new NotFoundException('Form not found');
    const last = await this.forms.activeVersion(formId);
    const read =
      file === undefined ? null : this.readFile(file, form.purpose, form.name);
    const version =
      read !== null
        ? {
            ...read.version,
            sourceDocumentId: null,
            items: withWhatWasSaid(
              read.version.items,
              (last?.items ?? []).map(keptOf),
            ),
          }
        : last === null
          ? null
          : copyOf(last);
    if (version === null)
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_NOTHING_TO_COPY',
          'The form has no version in use to start from.',
        ),
      );
    const versionId = await this.forms.nextVersion(formId, {
      userId: actor.id,
      paper: read?.paper ?? null,
      version: marked(form, version, form.uses),
    });
    if (versionId === null)
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_REVIEW_ALREADY_OPEN',
          'Another version of this form is waiting to be checked.',
        ),
      );
    await this.record(actor, 'CREATE', formId, {
      versionId,
      uploaded: file !== undefined,
    });
    return { formId, versionId };
  }

  // ─── The review before use ───────────────────────────────────────────────────────────────

  private async inReview(versionId: string): Promise<FoundVersion> {
    const v = found(await this.forms.version(versionId));
    if (v.state !== 'REVIEW')
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_VERSION_IN_USE',
          'A version that was switched on is not changed: a change is a new version.',
        ),
      );
    return v;
  }

  async saveReview(
    versionId: string,
    dto: SaveReviewDto,
    actor: AuthenticatedUser,
  ) {
    const v = await this.inReview(versionId);
    notTooLong(dto.items.length);
    const held = v.items.map(keptOf);
    const inUse = (await this.forms.activeVersion(v.formId))?.items ?? [];
    const edited = editedItems(
      v.form.purpose,
      held,
      dto.items,
      { userId: actor.id, at: new Date() },
      inUse.map(keptOf),
    );
    const uses = (await this.forms.find(v.formId))?.uses;
    const { items } = marked(v.form, { ...dto, items: edited }, uses, held);
    const saved = await this.forms.saveReview(
      versionId,
      { title: dto.title, subtitle: dto.subtitle ?? null },
      items,
      (now) => stampOf(now) === dto.stamp,
    );
    if (!saved) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', v.formId, {
      versionId,
      items: items.length,
    });
    return this.readVersion(versionId);
  }

  private changedMeanwhile() {
    return new ConflictException(
      refusal(
        'OFFICE_FORM_CHANGED_MEANWHILE',
        'The form was changed by somebody else since it was opened.',
      ),
    );
  }

  /** What goes live is what was on the screen of whoever switched it on. */
  async activate(versionId: string, stamp: string, actor: AuthenticatedUser) {
    const v = await this.inReview(versionId);
    if (stampOf(v) !== stamp) throw this.changedMeanwhile();
    const open = unanswered(v.items);
    if (open > 0)
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_HAS_OPEN_MARKS',
          `${open} marks of the reading are not answered.`,
          { العدد: open },
        ),
      );
    if (v.paperOnly) {
      const { operations, forms } = await this.uses();
      if (operations.some((o) => o.formIds.includes(v.formId)))
        throw this.operationNeedsBoxes(
          forms.find((f) => f.id === v.formId)?.name ?? '',
        );
    }
    if (!v.paperOnly && !v.items.some((i) => i.kind === 'FIELD' && !i.hidden))
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_HAS_NO_FIELD',
          'There is nothing to fill in this form.',
        ),
      );
    const activated = await this.forms.activate(
      v.formId,
      versionId,
      actor.id,
      (now) => stampOf(now) === stamp,
    );
    if (!activated) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', v.formId, {
      versionId,
      version: v.version,
      switchedOn: true,
    });
    return this.read(v.formId);
  }

  async discard(versionId: string, stamp: string, actor: AuthenticatedUser) {
    const v = await this.inReview(versionId);
    const discarded = await this.forms.discard(
      v.formId,
      versionId,
      (now) => stampOf(now) === stamp,
    );
    if (!discarded) throw this.changedMeanwhile();
    await this.record(actor, 'DELETE', v.formId, {
      versionId,
      version: v.version,
    });
    return { id: versionId };
  }

  async rename(id: string, name: string, actor: AuthenticatedUser) {
    const { count } = await this.forms.rename(id, name);
    if (count === 0) throw new NotFoundException('Form not found');
    await this.record(actor, 'UPDATE', id, { renamed: true });
    return this.read(id);
  }

  // ─── Where it is used ────────────────────────────────────────────────────────────────────

  /** Every line of insurance and every kind of application, with the forms the employee is offered. */
  async uses() {
    const [{ catalogue, own }, uses, forms] = await Promise.all([
      this.forms.lines(),
      this.forms.uses(),
      this.forms.list(),
    ]);
    const byDefault = (key: string | null | undefined) =>
      forms.find((f) => key && f.defaultKey === key)?.id ?? null;
    const general = byDefault(GENERAL_FORM);
    const at = (line: LineRef, kind: ApplicationKind) => {
      const rows = uses.filter(
        (u) =>
          u.applicationKind === kind &&
          u.insuranceLineId === line.insuranceLineId &&
          u.officeInsuranceLineId === line.officeInsuranceLineId,
      );
      // A kind of insurance the office added takes the general form until somebody ties it.
      return rows.length === 0 && kind !== 'CANCELLATION' && general
        ? { formIds: [general], untied: true }
        : {
            formIds: rows.filter((u) => u.active).map((u) => u.formId),
            untied: false,
          };
    };
    const lineView = (
      line: { nameAr: string; category: string; defaultKey: string | null },
      ref: LineRef,
    ) => ({
      ...ref,
      nameAr: line.nameAr,
      category: line.category,
      kinds: APPLICATION_KINDS.map((kind) => ({
        kind,
        ...at(ref, kind),
        // The owner gave no paper for a cancellation.
        defaultFormId:
          kind === 'CANCELLATION' ? null : byDefault(line.defaultKey),
      })),
    });
    return {
      forms: forms.map((f) => {
        const active = f.versions.find((v) => v.state === 'ACTIVE');
        return {
          ...headOf(f),
          activeVersionId: active?.id ?? null,
          version: active?.version ?? null,
          paperOnly: active?.paperOnly ?? false,
        };
      }),
      lines: [
        ...catalogue.map((l) =>
          lineView(l, { insuranceLineId: l.id, officeInsuranceLineId: null }),
        ),
        ...own.map((l) =>
          lineView(
            { ...l, defaultKey: GENERAL_FORM },
            { insuranceLineId: null, officeInsuranceLineId: l.id },
          ),
        ),
      ],
      operations: FORM_OPERATIONS.map((operation) => ({
        operation,
        formIds: uses
          .filter((u) => u.operation === operation && u.active)
          .map((u) => u.formId),
        defaultFormId: byDefault(
          defaultForms().find((f) => f.operations.includes(operation))
            ?.defaultKey,
        ),
      })),
    };
  }

  async setUses(dto: SetUsesDto, actor: AuthenticatedUser) {
    const formIds = [...new Set(dto.formIds)];
    const purpose: OfficeFormPurpose =
      dto.operation === undefined ? 'APPLICATION' : 'OPERATION';
    const now = await this.uses();
    for (const id of formIds) {
      const form = now.forms.find((f) => f.id === id);
      if (form === undefined || form.purpose !== purpose)
        throw new NotFoundException('Form not found');
      if (form.activeVersionId === null)
        throw new ConflictException(
          refusal(
            'OFFICE_FORM_NOT_SWITCHED_ON',
            `"${form.name}" has no version in use yet.`,
            { النموذج: form.name },
          ),
        );
      if (purpose === 'OPERATION' && form.paperOnly)
        throw this.operationNeedsBoxes(form.name);
    }
    if (dto.operation !== undefined) {
      // An operation with no form would leave its record with nothing to print.
      if (formIds.length === 0)
        throw new UnprocessableEntityException(
          refusal(
            'OFFICE_FORM_OPERATION_NEEDS_ONE',
            'An operation keeps at least one form.',
          ),
        );
      await this.forms.setUses({ operation: dto.operation }, formIds, actor.id);
    } else {
      const line = now.lines.find(
        (l) =>
          l.insuranceLineId === (dto.insuranceLineId ?? null) &&
          l.officeInsuranceLineId === (dto.officeInsuranceLineId ?? null),
      );
      if (line === undefined || dto.applicationKind === undefined)
        throw new NotFoundException('Line of insurance not found');
      if (isHealthOrLife(line))
        for (const id of formIds) await this.askedAboutHealth(id, actor);
      await this.forms.setUses(
        {
          insuranceLineId: line.insuranceLineId,
          officeInsuranceLineId: line.officeInsuranceLineId,
          applicationKind: dto.applicationKind,
        },
        formIds,
        actor.id,
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'OfficeFormUse',
      // The trail keeps ids only, and an operation has none: its first form stands for it.
      entityId: dto.insuranceLineId ?? dto.officeInsuranceLineId ?? formIds[0],
      afterValue: {
        operation: dto.operation ?? null,
        applicationKind: dto.applicationKind ?? null,
        formIds,
      },
    });
    return this.uses();
  }

  /** The paper of an operation is filled from its record, and a scan has no box to fill. */
  private operationNeedsBoxes(name: string) {
    return new UnprocessableEntityException(
      refusal(
        'OFFICE_FORM_OPERATION_NEEDS_BOXES',
        `"${name}" is a paper with no boxes, and an operation fills its form from the record.`,
        { النموذج: name },
      ),
    );
  }

  /**
   * A form goes to a medical or a life line only after a person said of every question the system does not
   * know whether it is about his health. Where somebody was not asked, the questions are put on a review of
   * the form, and the tie waits for it.
   */
  private async askedAboutHealth(
    formId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const active = await this.forms.activeVersion(formId);
    if (active === null) return;
    const left = healthQuestionsLeft(active.items.map(keptOf));
    const waiting = await this.forms.reviewVersion(formId);
    if (waiting !== null) {
      const stamp = stampOf(waiting);
      const items = waiting.items.map(keptOf);
      if (healthQuestionsLeft(items) > 0)
        await this.forms.saveReview(
          waiting.id,
          { title: waiting.title, subtitle: waiting.subtitle },
          withHealthMarks(items),
          (now) => stampOf(now) === stamp,
        );
    } else if (left > 0) {
      const copy = copyOf(active);
      const versionId = await this.forms.nextVersion(formId, {
        userId: actor.id,
        paper: null,
        version: { ...copy, items: withHealthMarks(copy.items) },
      });
      if (versionId !== null)
        await this.record(actor, 'CREATE', formId, {
          versionId,
          uploaded: false,
        });
    }
    if (left > 0)
      throw new ConflictException(
        refusal(
          'OFFICE_FORM_HEALTH_NOT_ASKED',
          `Nobody said of ${left} questions of "${active.form.name}" whether they are about health.`,
          { النموذج: active.form.name, العدد: left },
        ),
      );
  }

  private record(
    actor: AuthenticatedUser,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    formId: string,
    afterValue: Record<string, string | number | boolean>,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'OfficeForm',
      entityId: formId,
      afterValue,
    });
  }
}

function notTooLong(count: number): void {
  if (count <= PAPER_MAX_ITEMS) return;
  throw new UnprocessableEntityException(
    refusal(
      'OFFICE_FORM_TOO_LONG',
      `The form holds ${count} things and may hold ${PAPER_MAX_ITEMS}.`,
      { العدد: count, الأعلى: PAPER_MAX_ITEMS },
    ),
  );
}

export const headOf = (
  form: Pick<OfficeForm, 'id' | 'name' | 'origin' | 'defaultKey' | 'purpose'>,
) => ({
  id: form.id,
  name: form.name,
  origin: form.origin,
  defaultKey: form.defaultKey,
  purpose: form.purpose,
});

const useView = (u: {
  applicationKind: ApplicationKind | null;
  operation: string | null;
  insuranceLine: { nameAr: string } | null;
  officeInsuranceLine: { nameAr: string } | null;
}) => ({
  applicationKind: u.applicationKind,
  operation: u.operation,
  lineNameAr: u.insuranceLine?.nameAr ?? u.officeInsuranceLine?.nameAr ?? null,
});

const unanswered = (
  items: readonly { doubt: string | null; doubtAnsweredAt: Date | null }[],
) => items.filter((i) => i.doubt !== null && i.doubtAnsweredAt === null).length;

const placesOf = (anchor: KeptItem['anchor']): string[] => [
  ...new Set(
    [
      anchor?.label,
      anchor?.cell,
      anchor?.blank?.at,
      ...(anchor?.boxes ?? []).map((b) => b.at),
      anchor?.table?.at,
    ].flatMap((path) => (path ? [path.join('.')] : [])),
  ),
];

const copyOf = (version: FoundVersion) => ({
  title: version.title,
  subtitle: version.subtitle,
  headerText: version.headerText,
  footerText: version.footerText,
  builtInPaper: version.builtInPaper,
  sourceDocumentId: version.sourceDocumentId,
  paperOnly: version.paperOnly,
  items: version.items.map(keptOf),
});

/** A form about health, or tied to a line that is: what the system does not know in it waits for a person. */
const marked = <
  V extends { title: string; subtitle?: string | null; items: KeptItem[] },
>(
  form: Pick<OfficeForm, 'name' | 'purpose'>,
  version: V,
  uses: readonly {
    insuranceLine: { nameAr: string; category: string } | null;
    officeInsuranceLine: { nameAr: string; category: string } | null;
  }[] = [],
  before: readonly KeptItem[] = [],
): V =>
  form.purpose === 'APPLICATION' &&
  (uses.some((u) => isHealthOrLife(u.insuranceLine ?? u.officeInsuranceLine)) ||
    asksAboutHealth(
      [form.name, version.title, version.subtitle ?? null],
      version.items,
    ))
    ? { ...version, items: withHealthMarks(version.items, before) }
    : version;

const anchorOf = (item: OfficeFormItem) => item.anchor as KeptItem['anchor'];

function keptOf(item: OfficeFormItem): KeptItem {
  const { id, organizationId, versionId, ...kept } = item;
  void [id, organizationId, versionId];
  return { ...kept, anchor: anchorOf(item) };
}

export const itemView = (item: OfficeFormItem) => ({
  id: item.id,
  key: item.key,
  kind: item.kind,
  label: item.label,
  hint: item.hint,
  dataType: item.dataType,
  options: item.options,
  required: item.required,
  hidden: item.hidden,
  groupKey: item.groupKey,
  grade: item.grade,
  gradeFloor: item.gradeFloor,
  meaning: item.meaning,
  doubt: item.doubt,
  doubtAnswered: item.doubtAnsweredAt !== null,
  onPaper: item.anchor !== null,
  /** The choices are printed on the paper beside their boxes, so their words stay as they are. */
  optionsOnPaper:
    anchorOf(item)?.boxes !== undefined && item.options.length > 0,
  hasPlace: hasPlace(anchorOf(item)),
  /** Where it stands on the page, as `data-at` names it there: its words first, then its boxes. */
  places: placesOf(anchorOf(item)),
});

function readItems(
  reading: PaperReading,
  purpose: OfficeFormPurpose,
): KeptItem[] {
  const taken = new Set<string>();
  return definitionItems(reading).map((item, position) => {
    const proposed = proposeMeaning(purpose, {
      ...item,
      inTable: item.groupKey !== null,
    });
    const meaning = proposed !== null && !taken.has(proposed) ? proposed : null;
    if (meaning !== null) taken.add(meaning);
    return {
      ...item,
      position,
      meaning,
      hidden: false,
      doubtAnsweredAt: null,
      doubtAnsweredByUserId: null,
    };
  });
}

export interface OfferedMeaning {
  meaning: string;
  label: string;
  inTable: boolean;
}
const offered = new Map<OfficeFormPurpose, OfferedMeaning[]>();

/** «What does this box hold?» — each in the words the owner's own forms use for it. */
function meaningsOffered(purpose: OfficeFormPurpose): OfferedMeaning[] {
  const held = offered.get(purpose);
  if (held !== undefined) return held;
  const labels = new Map<string, string>();
  for (const form of defaultForms().filter((f) => f.purpose === purpose)) {
    for (const item of form.items) {
      if (item.meaning === null || !ANSWERED_KINDS.includes(item.kind))
        continue;
      const table = form.items.find((g) => g.key === item.groupKey);
      const label =
        table === undefined ? item.label : `${table.label}: ${item.label}`;
      const before = labels.get(item.meaning);
      // The shortest wording is the plain one: «الرقم الوطني», not «الرقم الوطني (للفرد)».
      if (before === undefined || label.length < before.length)
        labels.set(item.meaning, label);
    }
  }
  const list = [...labels].map(([meaning, label]) => ({
    meaning,
    label,
    inTable: TABLE_MEANING.test(meaning),
  }));
  offered.set(purpose, list);
  return list;
}
