import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import {
  insurerNamePair,
  insurerPrintedName,
} from '../../repositories/insurer-identity';
import { UserRepository } from '../../repositories/user.repository';
import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { RfqRepository } from '../../repositories/rfq.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RfqService } from './rfq.service';
import { EncryptionService } from '../security/encryption.service';
import { decryptEntityFields } from '../security/encrypted-fields';
import {
  buildPlainDocx,
  fillWordForm,
} from '../insurer/word-form/word-form-writer';
import { DOCX_TYPE } from '../office-form/form-paper.service';
import { WordFormRefused } from '../insurer/word-form/word-form-reader';
import { ApplicationCarryService } from '../office-form/application-carry.service';
import {
  FilledAnswersService,
  mayOpenTop,
} from '../office-form/filled-answers.service';
import {
  needsReasonToOpen,
  proposeGrade,
} from '../office-form/field-grade.config';
import { isoDay } from '../finance/money-day';
import type { WholeFilledForm } from '../../repositories/filled-form.repository';
import {
  OFFICE_OWN_FORM_FIELDS,
  OFFICE_OWN_FORM_TITLE,
  identityFactsWanted,
  prefillFromKnownFacts,
  type IdentityFact,
  type PackageFormField,
} from './rfq-package.config';

export type RfqFormSource =
  | 'INSURER_WORD_FILE'
  | 'INSURER_FORM'
  /** A company with no form of its own receives the application the office filled. */
  | 'OFFICE_APPLICATION'
  /** And while none is finished, the office's twelve questions. */
  | 'OFFICE_FORM';

export interface RfqLineFormView {
  submissionId: string;
  source: RfqFormSource;
  /** The version the request began on (decision 204 ruling 2); null for the office's own form. */
  templateVersion: number | null;
  fields: PackageFormField[];
  /** What the system already knows, per field key. Shown as a suggestion, saved only on «حفظ». */
  prefilled: Record<string, string>;
  /** What the employee saved. Empty until the first save. */
  answers: Record<string, string>;
  /** Boxes about his health that are answered: shown as written, opened by their code and a reason. */
  sealed: string[];
  mayOpenSealed: boolean;
  /** The application the answers come from. */
  application: {
    id: string;
    number: string;
    state: string;
    date: string;
  } | null;
  /** True once the request has been sent to this company: the answers are a record now. */
  locked: boolean;
}

export interface RfqSendReadinessLine {
  submissionId: string;
  insurerId: string;
  status: string;
  /** The consent THIS company's send would rely on, or null — and null holds the send. */
  consent: {
    id: string;
    channel: string | null;
    consentTextVersion: string;
    grantedAt: string | null;
  } | null;
  /** Owner decision 217 — «موقوفة» warns here and never blocks. */
  agreementSuspended: boolean;
  suspensionNote: string | null;
  followUpThresholdDays: number;
  /** Whose number it is: the company's own agreement, or the office's general period. */
  thresholdSource: 'INSURER_AGREEMENT' | 'OFFICE';
  formSource: RfqFormSource;
  formFilled: boolean;
  /** Answers of the top grade that the package leaves out; they go in the one opened with a reason. */
  sealedBoxes: number;
  mayOpenSealed: boolean;
  /** What goes is the signed copy of a form filled by hand: one file, opened whole with a reason. */
  signedPaper: boolean;
}

/**
 * MODULE 6, PART 1 — what stands between a request for quotes and each company on it: the
 * customer's consent for THAT company, the company's own response time, the form it is sent on,
 * and the package the employee downloads.
 */
@Injectable()
export class RfqPackageService {
  constructor(
    private readonly rfqService: RfqService,
    private readonly rfqs: RfqRepository,
    private readonly documents: DocumentRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly users: UserRepository,
    private readonly encryption: EncryptionService,
    private readonly carry: ApplicationCarryService,
    private readonly formAnswers: FilledAnswersService,
  ) {}

  async readiness(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<{ customerId: string; lines: RfqSendReadinessLine[] }> {
    const rfq = await this.rfqService.get(rfqId, actor);
    const insurerIds = rfq.insurerSubmissions.map((s) => s.insurerId);
    const customerId = rfq.opportunity.customerId;
    const [consents, agreements] = await Promise.all([
      this.rfqs.activeDisclosureConsents(customerId, insurerIds),
      this.rfqs.agreementTermsFor(insurerIds),
    ]);
    const lines: RfqSendReadinessLine[] = [];
    for (const s of rfq.insurerSubmissions) {
      const consent = consents.get(s.insurerId) ?? null;
      const agreement = agreements.get(s.insurerId);
      const threshold = s.followUpThresholdDays ?? rfq.followUpThresholdDays;
      const own = agreement?.quoteResponseDays ?? null;
      const template =
        s.formTemplateId === null
          ? null
          : await this.rfqs.findPinnedFormTemplate(s.formTemplateId);
      const application = await this.applicationOf(s, rfq);
      const source = sourceOf(template, application);
      lines.push({
        submissionId: s.id,
        insurerId: s.insurerId,
        status: s.status,
        consent:
          consent === null
            ? null
            : {
                id: consent.id,
                channel: consent.channel,
                consentTextVersion: consent.consentTextVersion,
                grantedAt: consent.grantedAt?.toISOString() ?? null,
              },
        agreementSuspended: agreement?.suspended ?? false,
        suspensionNote: agreement?.suspended ? agreement.suspensionNote : null,
        followUpThresholdDays: threshold,
        thresholdSource:
          own !== null && own >= 1 && own === threshold
            ? 'INSURER_AGREEMENT'
            : 'OFFICE',
        formSource: source,
        formFilled: s.formFilledAt !== null,
        sealedBoxes:
          source === 'OFFICE_APPLICATION' && application !== null
            ? this.carry.sealedLabels(application).length
            : this.sealedKeys(
                s.formAnswers,
                fieldsOf(template),
                isFinished(application) ? application : null,
              ).size,
        mayOpenSealed: mayOpenTop(actor),
        signedPaper: goesAsSignedPaper(source, application),
      });
    }
    return { customerId, lines };
  }

  private async lineForm(submissionId: string, actor: AuthenticatedUser) {
    const submission = await this.rfqService.findVisibleSubmission(
      submissionId,
      actor,
    );
    const template =
      submission.formTemplateId === null
        ? null
        : await this.rfqs.findPinnedFormTemplate(submission.formTemplateId);
    const fields = fieldsOf(template);
    const application = await this.applicationOf(submission, submission.rfq);
    return {
      submission,
      template,
      fields,
      application,
      /** The same, once it is finished: no answer of a draft goes to a company, on any paper. */
      finished: isFinished(application) ? application : null,
    };
  }

  /** Once it was sent, the one it was sent with; before that, the newest of this opportunity or line. */
  private async applicationOf(
    line: { filledFormId: string | null; status: string },
    rfq: {
      opportunityId: string;
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
      opportunity: { customerId: string };
    },
  ): Promise<WholeFilledForm | null> {
    if (line.filledFormId !== null) return this.carry.byId(line.filledFormId);
    if (line.status !== 'READY_TO_SEND') return null;
    return this.carry.latest({
      customerId: rfq.opportunity.customerId,
      opportunityId: rfq.opportunityId,
      insuranceLineId: rfq.insuranceLineId,
      officeInsuranceLineId: rfq.officeInsuranceLineId,
    });
  }

  /**
   * Every value the request holds for this company, and the boxes that stay closed. What the employee
   * wrote comes first, then the customer's file, then the application.
   */
  private async values(
    line: Awaited<ReturnType<RfqPackageService['lineForm']>>,
    actor: AuthenticatedUser,
    withTop: boolean,
  ) {
    const { submission, fields, finished: application } = line;
    const customer = await this.customers.findById(
      submission.rfq.opportunity.customerId,
    );
    const prefilled = prefillFromKnownFacts(fields, {
      customerName: customer?.legalName ?? '',
      requestNumber: submission.rfq.requestNumber,
      // The Arabic name when the catalogue knows one: this goes into a form the company
      // reads, and the stored string is the English name («Burglary» sat in an Arabic form on
      // the first live run). ⛔ No name is invented: with none known, the stored string stays.
      insuranceLine:
        insuranceLineNameAr(submission.rfq) ?? submission.rfq.insuranceLine,
      requestDate: submission.rfq.issuedAt.toISOString().slice(0, 10),
      identityFacts: await this.identityFacts(customer, fields, actor),
    });
    const answers = answersOf(submission.formAnswers);
    const sealed = withTop
      ? new Set<string>()
      : this.sealedKeys(submission.formAnswers, fields, application);
    // A box about his health typed straight into the company's form is kept as closed as on the application.
    const typed = sealedAnswersOf(submission.formAnswers);
    for (const field of fields.filter(isTopGrade)) {
      if (!withTop) delete answers[field.fieldKey];
      else if (typed[field.fieldKey] !== undefined)
        answers[field.fieldKey] = await this.encryption.decrypt(
          'pii',
          typed[field.fieldKey],
          {
            userId: actor.id,
            entityType: 'RFQInsurer',
            entityId: submission.id,
            field: 'formAnswers',
          },
        );
    }
    // What only the application says, whether the employee saved it since or not.
    const fromApplication = new Map<string, string>();
    if (application !== null) {
      const said = await this.carry.forFields(
        application,
        fields,
        actor.id,
        withTop,
      );
      for (const [key, value] of said) {
        if (prefilled[key] !== undefined) continue;
        fromApplication.set(key, value);
        if (answers[key] === undefined) prefilled[key] = value;
      }
    }
    return { prefilled, answers, sealed: [...sealed], fromApplication };
  }

  /** Which boxes are answered and closed, without opening any. */
  private sealedKeys(
    raw: unknown,
    fields: readonly PackageFormField[],
    application: WholeFilledForm | null,
  ): Set<string> {
    const plain = answersOf(raw);
    const typed = sealedAnswersOf(raw);
    return new Set([
      ...fields
        .filter(isTopGrade)
        .map((f) => f.fieldKey)
        .filter((key) => key in plain || key in typed),
      ...(application === null
        ? []
        : this.carry
            .sealedFields(application, fields)
            .filter((key) => !(key in plain))),
    ]);
  }

  /** What is closed is opened by its code and a written reason, or stays closed. */
  private openWith(reason: string | undefined, actor: AuthenticatedUser) {
    if (reason !== undefined) this.formAnswers.requireTop(actor, reason);
    return reason !== undefined;
  }

  private async recordOpening(
    line: { submission: { id: string }; application: WholeFilledForm | null },
    reason: string,
    boxes: number,
    actor: AuthenticatedUser,
  ) {
    if (line.application !== null)
      await this.formAnswers.recordOpening(
        line.application,
        actor,
        reason,
        boxes,
      );
    else
      await this.audit.record({
        userId: actor.id,
        action: 'READ',
        entityType: 'RFQInsurer',
        entityId: line.submission.id,
        afterValue: { drillDown: true, reason, boxes },
        isSensitiveDataAccess: true,
      });
  }

  async form(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<RfqLineFormView> {
    const line = await this.lineForm(submissionId, actor);
    const { submission, template, fields, application } = line;
    const source = sourceOf(template, application);
    const whole = source === 'OFFICE_APPLICATION';
    const held = whole ? null : await this.values(line, actor, false);
    return {
      submissionId,
      source,
      templateVersion: template?.version ?? null,
      fields: whole ? [] : fields,
      prefilled: held?.prefilled ?? {},
      answers: held?.answers ?? {},
      sealed:
        held?.sealed ??
        (application?.answers ?? [])
          .filter((a) => needsReasonToOpen(a.grade) && a.documentId === null)
          .map((a) => a.itemId),
      mayOpenSealed: mayOpenTop(actor),
      application: application && {
        id: application.id,
        number: `${application.serialYear}/${application.serialNumber}`,
        state: application.state,
        date: isoDay(application.createdAt),
      },
      locked: submission.status !== 'READY_TO_SEND',
    };
  }

  /**
   * OWNER DECISION 221 RULING 3 — the customer's own number, phone, email and address, for the
   * boxes whose label names them outright.
   *
   * ⛔ NOTHING ENCRYPTED IS OPENED FOR A FORM THAT DOES NOT ASK. The national number, the phone
   * and the email are stored encrypted and every decryption is an audited sensitive access; a
   * form with no such box opens none of them.
   */
  private async identityFacts(
    customer: Awaited<ReturnType<CustomerRepository['findById']>>,
    fields: readonly PackageFormField[],
    actor: AuthenticatedUser,
  ): Promise<Partial<Record<IdentityFact, string>>> {
    if (customer === null) return {};
    const wanted = identityFactsWanted(fields);
    if (wanted.size === 0) return {};
    const out: Partial<Record<IdentityFact, string>> = {};
    const individual = customer.customerType === 'INDIVIDUAL';
    if (wanted.has('ESTABLISHMENT_NUMBER') && !individual) {
      // Module 3 — the establishment's own national number, and the commercial registration number
      // for a file that does not hold it yet.
      out.ESTABLISHMENT_NUMBER =
        customer.establishmentNationalNumber ??
        customer.registrationNumber ??
        '';
    }
    if (wanted.has('ADDRESS')) {
      // A person's address is their current one; a company's is its registered one.
      out.ADDRESS =
        (individual ? customer.currentAddress : null) ??
        customer.registeredAddress ??
        '';
    }
    const sealed = {
      nationalIdEnc:
        wanted.has('NATIONAL_NUMBER') && individual
          ? customer.nationalIdEnc
          : null,
      contactPhoneEnc: wanted.has('PHONE') ? customer.contactPhoneEnc : null,
      contactEmailEnc: wanted.has('EMAIL') ? customer.contactEmailEnc : null,
    };
    if (Object.values(sealed).some((v) => v !== null && v !== '')) {
      const open = await decryptEntityFields(
        this.encryption,
        'Customer',
        sealed,
        { userId: actor.id, entityType: 'Customer', entityId: customer.id },
      );
      out.NATIONAL_NUMBER = open.nationalIdEnc ?? '';
      out.PHONE = open.contactPhoneEnc ?? '';
      out.EMAIL = open.contactEmailEnc ?? '';
    }
    return out;
  }

  /**
   * 🔴 THE BOXES THAT LEAVE — the non-empty boxes of the package, as the company will read them.
   * The ONE list: the Word file is filled from it, the send records its LABELS (module 19 part 0
   * item 2, never a value), and the portal send copies it whole.
   */
  async sentBoxes(
    submissionId: string,
    actor: AuthenticatedUser,
    reason?: string,
  ): Promise<{
    boxes: {
      label: string;
      dataType: PackageFormField['dataType'];
      value: string;
    }[];
    /** Answered, closed, and not among the boxes above. */
    sealedLabels: string[];
    /** The application whose answers are among them: its own page says where they went. */
    applicationId: string | null;
    title: string | null;
    /** What goes is a paper and not its boxes. */
    signedPaper: boolean;
  }> {
    const withTop = this.openWith(reason, actor);
    const line = await this.lineForm(submissionId, actor);
    const source = sourceOf(line.template, line.application);
    if (source === 'OFFICE_APPLICATION' && line.application !== null)
      return {
        signedPaper: goesAsSignedPaper(source, line.application),
        boxes: await this.carry.boxes(line.application, actor.id, withTop),
        sealedLabels: withTop ? [] : this.carry.sealedLabels(line.application),
        applicationId: line.application.id,
        title: line.application.version.title,
      };
    const { prefilled, answers, sealed, fromApplication } = await this.values(
      line,
      actor,
      withTop,
    );
    const values = { ...prefilled, ...answers };
    return {
      signedPaper: false,
      boxes: line.fields
        .filter((f) => (values[f.fieldKey] ?? '') !== '')
        .map((f) => ({
          label: labelOf(f),
          dataType: f.dataType,
          value: values[f.fieldKey],
        })),
      sealedLabels: line.fields
        .filter((f) => sealed.includes(f.fieldKey))
        .map(labelOf),
      applicationId: [...fromApplication].some(
        ([key, said]) => values[key] === said,
      )
        ? (line.application?.id ?? null)
        : null,
      title: source === 'OFFICE_FORM' ? OFFICE_OWN_FORM_TITLE : null,
    };
  }

  /**
   * «Mark sent» for a package the employee downloaded and handed over himself. The labels of the
   * boxes that left are read HERE and written by the send in its own transaction.
   */
  async markSent(
    submissionId: string,
    actor: AuthenticatedUser,
    withSealed = false,
  ) {
    const sent = await this.sentBoxes(submissionId, actor);
    return this.rfqService.markInsurerSent(submissionId, actor, {
      sentBoxLabels: [
        ...sent.boxes.map((box) => box.label),
        ...(withSealed || sent.signedPaper ? sent.sealedLabels : []),
      ],
      filledFormId: sent.applicationId,
    });
  }

  async saveAnswers(
    submissionId: string,
    answers: Record<string, string>,
    actor: AuthenticatedUser,
  ): Promise<RfqLineFormView> {
    const { submission, fields } = await this.lineForm(submissionId, actor);
    if (submission.status !== 'READY_TO_SEND') {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_FORM_LOCKED_AFTER_SEND',
          'The request has been sent to this insurer; its form answers are a record and are not edited.',
        ),
      );
    }
    const known = new Map(fields.map((f) => [f.fieldKey, f]));
    // What is closed was not on the screen: it stays unless it is written anew, or taken away.
    const clean: Record<string, string | { sealed: string }> =
      Object.fromEntries(
        [...known.values()].filter(isTopGrade).flatMap((f) => {
          const kept = sealedAnswersOf(submission.formAnswers)[f.fieldKey];
          return kept === undefined ? [] : [[f.fieldKey, { sealed: kept }]];
        }),
      );
    // One written in clear before it had a grade is closed at the next save.
    for (const field of fields.filter(isTopGrade)) {
      const plain = answersOf(submission.formAnswers)[field.fieldKey];
      if (plain !== undefined)
        clean[field.fieldKey] = await this.seal(submissionId, plain, actor);
    }
    for (const [key, value] of Object.entries(answers)) {
      const field = known.get(key);
      if (field === undefined) {
        throw new UnprocessableEntityException(
          refusal(
            'RFQ_FORM_FIELD_UNKNOWN',
            `"${key}" is not a field of the form version this request began on.`,
          ),
        );
      }
      const text = String(value).trim().slice(0, 2000);
      if (text === '') delete clean[key];
      else
        clean[key] = isTopGrade(field)
          ? await this.seal(submissionId, text, actor)
          : text;
    }
    const saved = await this.rfqs.saveFormAnswers(
      submissionId,
      clean,
      actor.id,
    );
    if (saved === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'RFQ_FORM_LOCKED_AFTER_SEND',
          'The request was sent to this insurer while the answers were being saved.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'RFQInsurer',
      entityId: submissionId,
      // Keys only: a form may carry health or financial answers, which never enter the trail.
      afterValue: { formAnswersSaved: Object.keys(clean).length },
    });
    return this.form(submissionId, actor);
  }

  private async seal(id: string, text: string, actor: AuthenticatedUser) {
    return {
      sealed: await this.encryption.encrypt('pii', text, {
        userId: actor.id,
        entityType: 'RFQInsurer',
        entityId: id,
        field: 'formAnswers',
      }),
    };
  }

  /**
   * The package the employee downloads and hands to the company: the company's own Word file
   * with the answers written into it when one was uploaded, otherwise a document built here from
   * the same fields — the company's typed form, or the office's own.
   */
  async package(
    submissionId: string,
    actor: AuthenticatedUser,
    reason?: string,
  ): Promise<{
    bytes: Buffer;
    fileName: string;
    contentType: string;
    /** Answers written at their own place in the company's file. */
    placed: number;
    /** Answers whose place was not found, written in a table at the end. */
    appended: number;
  }> {
    /*
     * 🔴 MODULE 19 PART 0 ITEM 1 — THE FILE IS THE DATA. This route never read the consent, so an
     * employee could download the filled package for a company the customer had not agreed to
     * and hand it over: decision 218 ruling 3 refused at «mark sent» and nowhere else. The same
     * check, the same code and the same sentence stand in front of the download now.
     * ⛔ `form()` and `saveAnswers()` are NOT behind it: viewing and filling stay open.
     */
    await this.rfqService.requireDisclosureConsent(submissionId, actor);
    const line = await this.lineForm(submissionId, actor);
    const { submission, template, fields, finished } = line;
    const { boxes: answered, signedPaper } = await this.sentBoxes(
      submissionId,
      actor,
      reason,
    );
    if (signedPaper) this.formAnswers.requireTop(actor, reason);
    /*
     * And every download is on the record — who took the file, for which company, how many
     * boxes. Labels and a count; never a value.
     */
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'RFQInsurer',
      entityId: submissionId,
      afterValue: {
        packageDownloaded: true,
        insurerId: submission.insurerId,
        boxes: answered.length,
      },
    });
    if (reason !== undefined)
      await this.recordOpening(
        { submission, application: finished },
        reason,
        answered.length,
        actor,
      );
    const fileName = `${submission.rfq.requestNumber} - ${insurerPrintedName(
      submission.insurer,
    )}.docx`;
    const built = {
      fileName,
      contentType: DOCX_TYPE,
      placed: answered.length,
      appended: 0,
    };
    if (template === null && finished !== null)
      return {
        ...built,
        ...(await this.carry.file(finished, actor, reason !== undefined)),
      };
    const values = new Map(answered.map((box) => [box.label, box.value]));
    if (template !== null && template.sourceDocumentId !== null) {
      const stored = await this.documents.findStoredContent(
        template.sourceDocumentId,
      );
      if (stored === null) {
        throw new NotFoundException(
          'The form file of this version is missing.',
        );
      }
      try {
        const filled = fillWordForm(stored.bytes, answered);
        return {
          ...built,
          bytes: filled.file,
          placed: filled.placed,
          appended: filled.appended,
        };
      } catch (err) {
        // A file stored before a refusal existed (module 6 part 0 added two) is not rewritten:
        // the answers go out in a document built here, and none is lost.
        if (!(err instanceof WordFormRefused)) throw err;
      }
    }
    const bytes = buildPlainDocx({
      title: OFFICE_OWN_FORM_TITLE,
      paragraphs: [`${insurerPrintedName(submission.insurer)}`],
      rows: fields.map((f) => [
        labelOf(f),
        displayValue(f, values.get(labelOf(f)) ?? ''),
      ]),
    });
    return { ...built, bytes };
  }

  async dataTransfers(filter: { insurerId?: string; customerId?: string }) {
    const rows = await this.rfqs.listDataTransfers(filter);
    // «Who» is a NAME on a register an inspector reads; an id answers nothing to a person.
    const names = await this.users.displayNamesForUserIds(
      rows.map((row) => row.sentByUserId),
    );
    return rows.map((row) => ({
      sentByName: names.get(row.sentByUserId) ?? null,
      id: row.id,
      sentAt: row.sentAt.toISOString(),
      sentByUserId: row.sentByUserId,
      channel: row.channel,
      purpose: row.purpose,
      dataCategories: row.dataCategories,
      sentBoxLabels: row.sentBoxLabels ?? [],
      kind: row.kind,
      insurer: { id: row.insurerId, ...insurerNamePair(row.insurer) },
      customer: { id: row.customer.id, legalName: row.customer.legalName },
      consent: {
        id: row.consentRecord.id,
        channel: row.consentRecord.channel,
        consentTextVersion: row.consentRecord.consentTextVersion,
        grantedAt: row.consentRecord.grantedAt?.toISOString() ?? null,
      },
      rfq: row.rfqInsurer && {
        id: row.rfqInsurer.rfq.id,
        requestNumber: row.rfqInsurer.rfq.requestNumber,
      },
      application: row.filledForm,
    }));
  }
}

type PinnedTemplate = Awaited<
  ReturnType<RfqRepository['findPinnedFormTemplate']>
>;

const fieldsOf = (template: PinnedTemplate): PackageFormField[] =>
  template === null
    ? [...OFFICE_OWN_FORM_FIELDS]
    : template.fields.map((f) => ({
        fieldKey: f.fieldKey,
        labelAr: f.labelAr,
        labelEn: f.labelEn,
        dataType: f.dataType,
        isRequired: f.isRequired,
        options: f.options,
        displayOrder: f.displayOrder,
      }));

const labelOf = (f: PackageFormField): string =>
  f.labelAr ?? f.labelEn ?? f.fieldKey;

const isTopGrade = (f: PackageFormField): boolean =>
  needsReasonToOpen(
    proposeGrade({
      label: labelOf(f),
      kind: 'FIELD',
      dataType: f.dataType,
    }).grade,
  );

/** A draft is not handed to a company: it is finished first. One filled by hand is finished by its signed copy. */
const isFinished = (
  application: WholeFilledForm | null,
): application is WholeFilledForm =>
  application !== null &&
  (application.version.paperOnly
    ? application.signedDocumentId !== null
    : ['COMPLETE', 'SIGNED'].includes(application.state));

const goesAsSignedPaper = (
  source: RfqFormSource,
  application: WholeFilledForm | null,
): boolean =>
  source === 'OFFICE_APPLICATION' && application?.version.paperOnly === true;

function sourceOf(
  template: { sourceDocumentId: string | null } | null,
  application: WholeFilledForm | null,
): RfqFormSource {
  if (template === null)
    return isFinished(application) ? 'OFFICE_APPLICATION' : 'OFFICE_FORM';
  return template.sourceDocumentId === null
    ? 'INSURER_FORM'
    : 'INSURER_WORD_FILE';
}

/** Kept closed in the same column: `{ sealed: … }` in place of the words. */
function sealedAnswersOf(raw: unknown): Record<string, string> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]: [string, unknown]) =>
      value !== null &&
      typeof value === 'object' &&
      'sealed' in value &&
      typeof value.sealed === 'string'
        ? [[key, value.sealed]]
        : [],
    ),
  );
}

function answersOf(raw: unknown): Record<string, string> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

function displayValue(field: PackageFormField, value: string): string {
  if (field.dataType !== 'BOOLEAN' || value === '') return value;
  return value === 'true' ? 'نعم' : 'لا';
}
