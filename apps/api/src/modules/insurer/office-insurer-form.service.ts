import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import { InsurerService } from './insurer.service';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { InsurerMasterRepository } from '../../repositories/insurer-master.repository';
import {
  OfficeInsurerFormRepository,
  type OfficeFormLineRef,
  type OfficeFormTemplateWithFields,
} from '../../repositories/office-insurer-form.repository';
import {
  duplicateFieldKeys,
  enumFieldsMissingOptions,
  deriveTemplateView,
} from './insurer-master.config';
import {
  deriveOfficeTemplateView,
  type OfficeInsurerFormTemplateView,
  type ResolvedOfficeForm,
} from './office-insurer-form.config';
import type { MapOfficeInsurerFormDto } from './dto/map-office-insurer-form.dto';
import { refusal } from '../../common/domain-refusal-codes';
import { DocumentRepository } from '../../repositories/document.repository';
import { storedFileName } from '../../common/content-disposition.util';
import {
  readWordForm,
  inspectWordForm,
  WordFormRefused,
  type WordFormProposal,
  type WordFormRefusal,
} from './word-form/word-form-reader';
import { refuseStopped } from '../../common/stopped-reference';

/** What a browser calls a `.docx`; stored with the file so a download is served as one. */
export const DOCX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * The English half of each refusal. The reader is shown the Arabic sentence the web keys on the
 * CODE (`docs/arabic-written-by-engineer.md` §٥٥); this is what a log and an API client read.
 */
const WORD_FORM_REFUSAL_TEXT: Readonly<Record<WordFormRefusal, string>> = {
  WORD_FORM_FILE_TOO_LARGE:
    'The file is larger than 2 MB, which is the most a form may be.',
  WORD_FORM_NOT_A_WORD_DOCUMENT:
    'The file is not a Word document (.docx). It is read by its content, not by its name.',
  WORD_FORM_HAS_MACROS:
    'The file carries macros. Save it as a plain .docx without macros and upload it again.',
  WORD_FORM_HAS_EXTERNAL_CONTENT:
    'The file links to a picture, template or object outside itself. Nothing is fetched; embed it or remove the link and upload again.',
  WORD_FORM_HAS_ACTIVE_FIELD:
    'The file holds a field that runs a program or pulls in another file when opened (DDE, INCLUDETEXT, INCLUDEPICTURE, LINK). Convert the fields to plain text and upload again.',
  WORD_FORM_HAS_EMBEDDED_OBJECT:
    'The file holds an embedded object or an ActiveX control. Remove it and upload again.',
  WORD_FORM_UNPACKS_TOO_LARGE:
    'The file unpacks to far more than a form holds, and was not read.',
  WORD_FORM_TOO_MANY_PARTS:
    'The file holds far more parts than a form does, and was not read.',
};

/*
 * ONE `throw` PER CODE, each with its code as a LITERAL. `check:error-sentences` reads the source
 * for `refusal('CODE', …)` and cannot follow a code held in a variable: `refusal(err.code, …)`
 * was counted as a refusal with no code at all, i.e. as one that reaches a reader as «حدث خطأ
 * ما». The switch is exhaustive, so a seventh reason added to the reader fails to compile here.
 */
function refuseWordForm(err: unknown): never {
  if (!(err instanceof WordFormRefused)) throw err;
  switch (err.code) {
    case 'WORD_FORM_FILE_TOO_LARGE':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_FILE_TOO_LARGE',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_FILE_TOO_LARGE,
        ),
      );
    case 'WORD_FORM_NOT_A_WORD_DOCUMENT':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_NOT_A_WORD_DOCUMENT',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_NOT_A_WORD_DOCUMENT,
        ),
      );
    case 'WORD_FORM_HAS_MACROS':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_HAS_MACROS',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_HAS_MACROS,
        ),
      );
    case 'WORD_FORM_HAS_EXTERNAL_CONTENT':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_HAS_EXTERNAL_CONTENT',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_HAS_EXTERNAL_CONTENT,
        ),
      );
    case 'WORD_FORM_HAS_ACTIVE_FIELD':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_HAS_ACTIVE_FIELD',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_HAS_ACTIVE_FIELD,
        ),
      );
    case 'WORD_FORM_HAS_EMBEDDED_OBJECT':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_HAS_EMBEDDED_OBJECT',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_HAS_EMBEDDED_OBJECT,
        ),
      );
    case 'WORD_FORM_UNPACKS_TOO_LARGE':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_UNPACKS_TOO_LARGE',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_UNPACKS_TOO_LARGE,
        ),
      );
    case 'WORD_FORM_TOO_MANY_PARTS':
      throw new UnprocessableEntityException(
        refusal(
          'WORD_FORM_TOO_MANY_PARTS',
          WORD_FORM_REFUSAL_TEXT.WORD_FORM_TOO_MANY_PARTS,
        ),
      );
  }
}

export interface UploadedBytes {
  originalname: string;
  buffer: Buffer;
}

/**
 * Q9 — this office's OWN mapped submission forms.
 *
 * ## Why this is a separate service and not two more methods on `InsurerMasterService`
 *
 * That service's entire docblock is "everything here is deliberately NOT tenant-scoped", and it
 * is right: a global mapping made once is readable by every office, which is Part I §5's promise.
 * These rows are the opposite — one office's private copy — so folding them in would leave a
 * module whose docblock has to say "some of this is shared and some is not", which is exactly the
 * confusion `InsurerModule` and `InsurerMasterModule` were split to avoid.
 *
 * ## The visibility read is INHERITED, never re-derived
 *
 * Every method starts from `InsurerService.get(insurerId)`, which 404s an insurer belonging to
 * another office — a 404 and not a 403, because "this insurer is not yours" and "this insurer does
 * not exist" must be indistinguishable to a caller probing ids. Reaching for
 * `InsurerRepository` directly here would work and would silently re-decide that, which is the
 * mistake this codebase has recorded before: a document endpoint must inherit the entity's own
 * access check through its service, never its repository.
 *
 * ## What resolution means, and why `source` is on the wire
 *
 * An office asking "which form do I submit against for this insurer and this line" can be
 * answered from either table, and the two have very different blast radii. So the answer names
 * its source, and the precedence is:
 *
 *  1. This office's OWN mapping, newest version, if it has one.
 *  2. Otherwise the SHARED mapping off the insurer's `InsurerMaster`.
 *  3. Otherwise null — which §5 is explicit is a real answer: the submission falls back to the
 *     generic structured fields already collected during Needs Assessment/RFQ.
 *
 * Step 2 is reachable in exactly one case, and it is worth stating because it looks like an
 * omission otherwise: the shared table can only hold CATALOGUE lines and only hangs off an
 * `InsurerMaster`. So a locally registered company, or an office's own added line, can never have
 * a shared mapping — for those, step 1 is the only source there is.
 *
 * An office's own mapping WINS on purpose. It is the more specific fact: that company sent THAT
 * OFFICE those forms. And overriding is safe in the direction that matters — it changes only what
 * this office submits, and nothing here writes, versions or supersedes the shared row.
 */
@Injectable()
export class OfficeInsurerFormService {
  constructor(
    private readonly templates: OfficeInsurerFormRepository,
    private readonly insurers: InsurerService,
    private readonly lines: InsuranceLineRepository,
    private readonly masters: InsurerMasterRepository,
    private readonly audit: AuditService,
    private readonly documents: DocumentRepository,
  ) {}

  /**
   * OWNER DECISION 215 ruling 2 — READ THE DOCUMENT AND PROPOSE. NOTHING IS SAVED.
   *
   * No row is written and no file is kept: the answer is a list the screen puts in front of a
   * person, who corrects it and saves — and the save sends the file again, so what is stored is
   * the file that was reviewed and not one remembered from an earlier request.
   */
  async proposeFromWord(
    insurerId: string,
    file: UploadedBytes | undefined,
  ): Promise<WordFormProposal & { fileName: string; byteSize: number }> {
    await this.insurers.get(insurerId);
    const attached = requireFile(file);
    try {
      return {
        ...readWordForm(attached.buffer),
        fileName: storedFileName(attached.originalname, 'form.docx'),
        byteSize: attached.buffer.byteLength,
      };
    } catch (err) {
      return refuseWordForm(err);
    }
  }

  /**
   * The reviewed fields become an ORDINARY version of this insurer's form (ruling 2: «not a
   * second kind of form») — `map` below, unchanged — with the original file stored beside it and
   * linked to that version (ruling 4).
   *
   * ⛔ The file is INSPECTED AGAIN here. The propose step's verdict is not trusted, because
   * nothing ties this request to that one: a client may call this route first.
   */
  async mapFromWord(
    insurerId: string,
    dto: MapOfficeInsurerFormDto,
    file: UploadedBytes | undefined,
    actorUserId: string,
  ): Promise<OfficeInsurerFormTemplateView> {
    const attached = requireFile(file);
    try {
      inspectWordForm(attached.buffer);
    } catch (err) {
      refuseWordForm(err);
    }
    return this.map(insurerId, dto, actorUserId, {
      fileName: storedFileName(attached.originalname, 'form.docx'),
      contentType: DOCX_CONTENT_TYPE,
      bytes: attached.buffer,
    });
  }

  /** The original file of one version, for whoever may read the form (ruling 4). */
  async sourceFile(
    insurerId: string,
    templateId: string,
  ): Promise<{
    bytes: Buffer;
    contentType: string;
    byteSize: number;
    sha256: string;
    fileName: string;
  }> {
    await this.insurers.get(insurerId);
    const template = await this.templates.findTemplate(insurerId, templateId);
    if (template === null || template.sourceDocumentId === null) {
      throw new NotFoundException('This form version has no uploaded file.');
    }
    const [document, stored] = await Promise.all([
      this.documents.findById(template.sourceDocumentId),
      this.documents.findStoredContent(template.sourceDocumentId),
    ]);
    if (document === null || stored === null) {
      throw new NotFoundException('This form version has no uploaded file.');
    }
    return { ...stored, fileName: document.fileName };
  }

  /** Every mapping THIS office holds for one insurer, newest version first. */
  async list(
    insurerId: string,
    lineId?: string,
  ): Promise<OfficeInsurerFormTemplateView[]> {
    await this.insurers.get(insurerId);
    // Validated even on a read, for the reason the global registry's list already gives: a
    // filter on an id that does not exist returns an empty list, which reads as "nothing is
    // mapped for this line" when the truth is "that is not a line".
    const line =
      lineId === undefined ? undefined : await this.resolveLine(lineId);
    const rows = await this.templates.listTemplates(insurerId, line);
    return rows.map(deriveOfficeTemplateView);
  }

  /**
   * The mapping to submit against, from whichever source has one.
   *
   * Returns the source alongside the template because a screen cannot render the right controls
   * without it — a shared mapping must not offer "edit" to one office.
   */
  async resolve(
    insurerId: string,
    lineId: string,
  ): Promise<ResolvedOfficeForm> {
    const insurer = await this.insurers.get(insurerId);
    const line = await this.resolveLine(lineId);

    const own = await this.templates.findCurrent(insurerId, line);
    if (own !== null) {
      return { source: 'OFFICE', template: deriveOfficeTemplateView(own) };
    }

    // The shared table hangs off InsurerMaster and holds catalogue lines only, so both of these
    // conditions are structural rather than defensive: without a master there is no shared row
    // to find, and an office's own line can never appear there at all.
    if (insurer.insurerMasterId === null || line.kind === 'OFFICE') return null;

    const shared = await this.masters.listTemplates(
      insurer.insurerMasterId,
      line.insuranceLineId,
    );
    const current = shared[0];
    return current === undefined
      ? null
      : { source: 'SHARED', template: deriveTemplateView(current) };
  }

  /**
   * Records this office's mapping of an insurer's form for one line. A second mapping of the
   * same insurer+line is a NEW version, never an edit of the one this office is already
   * submitting against.
   */
  async map(
    insurerId: string,
    dto: MapOfficeInsurerFormDto,
    actorUserId: string,
    sourceFile?: { fileName: string; contentType: string; bytes: Buffer },
  ): Promise<OfficeInsurerFormTemplateView> {
    await this.insurers.get(insurerId);
    const line = await this.resolveLine(dto.lineId);
    // A new version of a form the line already has is not a new choice of the line.
    const stopped = await this.lines.stoppedLines([dto.lineId]);
    if (
      stopped.length > 0 &&
      (await this.list(insurerId, dto.lineId)).length === 0
    ) {
      refuseStopped(stopped);
    }

    const duplicates = duplicateFieldKeys(dto.fields);
    if (duplicates.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_DUPLICATE_KEYS',
          `Duplicate field keys in this mapping: ${duplicates.join(', ')}`,
        ),
      );
    }
    /*
     * 🔴 A FIELD WITH NO NAME IN EITHER LANGUAGE — walk finding A9's other half.
     *
     * The table's CHECK `OfficeInsurerFormField_has_a_label` is what makes this impossible; this
     * is the refusal a CALLER can act on. ⛔ Without it the only answer is a Postgres constraint
     * violation surfacing as a 500, which tells an administrator nothing and tells a screen
     * nothing it can word in Arabic.
     */
    const unnamed = dto.fields
      .map((f, index) => ({ f, index }))
      .filter(
        ({ f }) =>
          (f.labelAr ?? '').trim() === '' && (f.labelEn ?? '').trim() === '',
      )
      .map(({ index }) => index + 1);
    if (unnamed.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_FIELD_HAS_NO_NAME',
          `Field(s) ${unnamed.join(', ')} carry neither an Arabic nor an English name.`,
        ),
      );
    }
    const missingOptions = enumFieldsMissingOptions(dto.fields);
    if (missingOptions.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_ENUM_NEEDS_OPTIONS',
          `ENUM fields need at least one option: ${missingOptions.join(', ')}`,
        ),
      );
    }

    // Annotated, not inferred: a bare `let template;` is `any`, and every read of it downstream
    // then silently opts out of type checking — which lint catches, but only because the rule is
    // on. The type is the repository's own payload shape, so a change to the include is a
    // compile error here rather than a runtime surprise in the view.
    let template: OfficeFormTemplateWithFields;
    try {
      template = await this.templates.createNextVersion({
        insurerId,
        line,
        sourceDocumentRef: dto.sourceDocumentRef ?? null,
        sourceFile,
        createdByUserId: actorUserId,
        fields: dto.fields.map((f) => ({
          fieldKey: f.fieldKey,
          labelEn: f.labelEn ?? null,
          labelAr: f.labelAr ?? null,
          dataType: f.dataType,
          isRequired: f.isRequired ?? false,
          options: f.options ?? [],
          displayOrder: f.displayOrder,
        })),
      });
    } catch (err) {
      // Two administrators mapping the same insurer+line at once both compute the same next
      // version; the unique index refuses the second. A 409 rather than the 500 a raw P2002
      // would produce, and the message says what to do rather than naming an index.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another version of this mapping was recorded while yours was being saved. Reload the form list and map again — your fields were not stored.',
        );
      }
      throw err;
    }

    await this.audit.record({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'OfficeInsurerFormTemplate',
      entityId: template.id,
      afterValue: {
        insurerId,
        // The line as BOTH ids, so the entry says which catalogue it came from without the
        // reader having to look the id up in two tables to find out.
        insuranceLineId: template.insuranceLineId,
        officeInsuranceLineId: template.officeInsuranceLineId,
        version: template.version,
        fieldCount: template.fields.length,
        // The stored original, by id and name — never its bytes, on a table nothing can edit.
        sourceDocumentId: template.sourceDocumentId,
        sourceFileName: template.sourceDocument?.fileName ?? null,
      },
    });

    return deriveOfficeTemplateView(template);
  }

  /**
   * Which catalogue a line id belongs to, or a 422 naming it.
   *
   * BOTH are legitimate here, which is the whole difference from
   * `InsurerMasterService.assertGlobalLine`: that method refuses an office's own line because
   * the row it guards is readable by every office. This row is readable by one, so an office's
   * own addition is exactly the case Q9 serves.
   *
   * The office lookup goes through the tenant-scoped client, so ANOTHER office's addition is
   * invisible and reported as unknown rather than refused — which tells the caller nothing about
   * whether it exists elsewhere. The same reasoning `InsurerService.resolveLineIds` records for
   * the list case; this is the single-id form of it.
   */
  private async resolveLine(lineId: string): Promise<OfficeFormLineRef> {
    const [standard] = await this.lines.findStandardByIds([lineId]);
    if (standard !== undefined) {
      return { kind: 'STANDARD', insuranceLineId: standard.id };
    }
    const office = await this.lines.findOfficeLineById(lineId);
    if (office !== null) {
      return { kind: 'OFFICE', officeInsuranceLineId: office.id };
    }
    throw new UnprocessableEntityException(
      refusal(
        'OFFICE_FORM_LINE_DOES_NOT_EXIST',
        `Insurance line id does not exist: ${lineId}. Pick one from GET /insurance-lines — this office's own additions are listed there too and are valid for your own form mappings.`,
      ),
    );
  }
}

function requireFile(file: UploadedBytes | undefined): UploadedBytes {
  if (!file || file.buffer.byteLength === 0) {
    throw new UnprocessableEntityException(
      refusal(
        'UPLOAD_FILE_NOT_ATTACHED',
        'Attach the file as a multipart field named "file".',
      ),
    );
  }
  return file;
}
