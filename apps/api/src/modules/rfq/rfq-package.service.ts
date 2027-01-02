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
import { CustomerMessageRepository } from '../../repositories/customer-message.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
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
import { WordFormRefused } from '../insurer/word-form/word-form-reader';
import {
  handPackage,
  plainFileName,
  type HandedPackage,
} from '../../common/protected-zip';
import {
  OFFICE_OWN_FORM_FIELDS,
  OFFICE_OWN_FORM_TITLE,
  identityFactsWanted,
  prefillFromKnownFacts,
  type IdentityFact,
  type PackageFormField,
} from './rfq-package.config';

/** The message of module 17's outbox that carries a request to a company. */
export const RFQ_MAIL_KIND = 'rfq_package';

export type RfqFormSource =
  'INSURER_WORD_FILE' | 'INSURER_FORM' | 'OFFICE_FORM';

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
  /** Linked to the portal: it is sent to there, and the mailbox is not offered for it. */
  onPortal: boolean;
  /** The last message that left the office's mailbox about this line (ط٥٩), or null. */
  mail: {
    /** SENDING: its result was never written, so it may have arrived. */
    state: 'SENDING' | 'SENT' | 'FAILED';
    at: string;
    to: string;
    byName: string;
  } | null;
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
    private readonly messages: CustomerMessageRepository,
    private readonly mailbox: OrganizationEmailIntegrationRepository,
  ) {}

  async readiness(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    customerId: string;
    mailboxConnected: boolean;
    lines: RfqSendReadinessLine[];
  }> {
    const rfq = await this.rfqService.get(rfqId, actor);
    const insurerIds = rfq.insurerSubmissions.map((s) => s.insurerId);
    const customerId = rfq.opportunity.customerId;
    const [consents, agreements, portal, mail, mailbox] = await Promise.all([
      this.rfqs.activeDisclosureConsents(customerId, insurerIds),
      this.rfqs.agreementTermsFor(insurerIds),
      this.rfqs.insurersOnPortal(insurerIds),
      this.messages.lastAbout(
        RFQ_MAIL_KIND,
        rfq.insurerSubmissions.map((s) => s.id),
      ),
      this.mailbox.find(),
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
        formSource: sourceOf(template),
        formFilled: s.formFilledAt !== null,
        onPortal: portal.has(s.insurerId),
        mail: mailOf(mail.get(s.id)),
      });
    }
    return {
      customerId,
      mailboxConnected: mailbox?.status === 'ACTIVE',
      lines,
    };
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
    const fields: PackageFormField[] =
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
    return { submission, template, fields };
  }

  async form(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<RfqLineFormView> {
    const { submission, template, fields } = await this.lineForm(
      submissionId,
      actor,
    );
    const customer = await this.customers.findById(
      submission.rfq.opportunity.customerId,
    );
    return {
      submissionId,
      source: sourceOf(template),
      templateVersion: template?.version ?? null,
      fields,
      prefilled: prefillFromKnownFacts(fields, {
        customerName: customer?.legalName ?? '',
        requestNumber: submission.rfq.requestNumber,
        // The Arabic name when the catalogue knows one: this goes into a form the company
        // reads, and the stored string is the English name («Burglary» sat in an Arabic form on
        // the first live run). ⛔ No name is invented: with none known, the stored string stays.
        insuranceLine:
          insuranceLineNameAr(submission.rfq) ?? submission.rfq.insuranceLine,
        requestDate: submission.rfq.issuedAt.toISOString().slice(0, 10),
        identityFacts: await this.identityFacts(customer, fields, actor),
      }),
      answers: answersOf(submission.formAnswers),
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
  ): Promise<
    { label: string; dataType: PackageFormField['dataType']; value: string }[]
  > {
    const view = await this.form(submissionId, actor);
    const values = { ...view.prefilled, ...view.answers };
    return view.fields
      .filter((f) => (values[f.fieldKey] ?? '') !== '')
      .map((f) => ({
        label: f.labelAr ?? f.labelEn ?? f.fieldKey,
        dataType: f.dataType,
        value: values[f.fieldKey],
      }));
  }

  /**
   * «Mark sent» for a package the employee downloaded and handed over himself. The labels of the
   * boxes that left are read HERE and written by the send in its own transaction.
   */
  async markSent(
    submissionId: string,
    actor: AuthenticatedUser,
    channel:
      'DOWNLOADED_BY_EMPLOYEE' | 'OFFICE_MAILBOX' = 'DOWNLOADED_BY_EMPLOYEE',
  ) {
    const boxes = await this.sentBoxes(submissionId, actor);
    return this.rfqService.markInsurerSent(submissionId, actor, {
      sentBoxLabels: boxes.map((box) => box.label),
      channel,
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
    const known = new Set(fields.map((f) => f.fieldKey));
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(answers)) {
      if (!known.has(key)) {
        throw new UnprocessableEntityException(
          refusal(
            'RFQ_FORM_FIELD_UNKNOWN',
            `"${key}" is not a field of the form version this request began on.`,
          ),
        );
      }
      const text = String(value).trim().slice(0, 2000);
      if (text !== '') clean[key] = text;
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

  /**
   * ط٢٠٢ — the package the employee downloads and sends by hand: a locked zip, and the password that
   * opens it, in one answer. ⛔ Every download makes a new password and nothing keeps one.
   */
  async package(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<HandedPackage & { placed: number; appended: number }> {
    /*
     * 🔴 MODULE 19 PART 0 ITEM 1 — THE FILE IS THE DATA. This route never read the consent, so an
     * employee could download the filled package for a company the customer had not agreed to
     * and hand it over: decision 218 ruling 3 refused at «mark sent» and nowhere else. The same
     * check, the same code and the same sentence stand in front of the download now.
     * ⛔ `form()` and `saveAnswers()` are NOT behind it: viewing and filling stay open.
     */
    await this.rfqService.requireDisclosureConsent(submissionId, actor);
    const built = await this.buildPackage(submissionId, actor);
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
        insurerId: built.insurerId,
        boxes: built.placed + built.appended,
      },
    });
    return {
      ...handPackage(
        `${built.stem}.zip`,
        new Map([[`${built.stem}.docx`, built.bytes]]),
      ),
      placed: built.placed,
      appended: built.appended,
    };
  }

  /**
   * The document itself: the company's own Word file with the answers written into it when one was
   * uploaded, otherwise a document built here from the same fields — the company's typed form, or
   * the office's own. ⛔ It is never answered to a browser as it is.
   */
  async buildPackage(
    submissionId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    bytes: Buffer;
    /** The request's number and the company's name: nothing of the customer, it is readable. */
    stem: string;
    insurerId: string;
    requestNumber: string;
    /** Answers written at their own place in the company's file. */
    placed: number;
    /** Answers whose place was not found, written in a table at the end. */
    appended: number;
  }> {
    const { submission, template, fields } = await this.lineForm(
      submissionId,
      actor,
    );
    const view = await this.form(submissionId, actor);
    const values = { ...view.prefilled, ...view.answers };
    const answered = await this.sentBoxes(submissionId, actor);
    const about = {
      stem: plainFileName(
        `${submission.rfq.requestNumber} - ${insurerPrintedName(
          submission.insurer,
        )}`,
      ),
      insurerId: submission.insurerId,
      requestNumber: submission.rfq.requestNumber,
    };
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
          ...about,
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
        f.labelAr ?? f.labelEn ?? f.fieldKey,
        displayValue(f, values[f.fieldKey] ?? ''),
      ]),
    });
    return { ...about, bytes, placed: answered.length, appended: 0 };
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
      rfq: {
        id: row.rfqInsurer.rfq.id,
        requestNumber: row.rfqInsurer.rfq.requestNumber,
      },
    }));
  }
}

function mailOf(
  row:
    | {
        state: 'SENDING' | 'SENT' | 'FAILED';
        claimedAt: Date;
        toAddress: string | null;
        sentByNameShown: string;
      }
    | undefined,
): RfqSendReadinessLine['mail'] {
  return row === undefined
    ? null
    : {
        state: row.state,
        at: row.claimedAt.toISOString(),
        to: row.toAddress ?? '',
        byName: row.sentByNameShown,
      };
}

function sourceOf(
  template: { sourceDocumentId: string | null } | null,
): RfqFormSource {
  if (template === null) return 'OFFICE_FORM';
  return template.sourceDocumentId === null
    ? 'INSURER_FORM'
    : 'INSURER_WORD_FILE';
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
