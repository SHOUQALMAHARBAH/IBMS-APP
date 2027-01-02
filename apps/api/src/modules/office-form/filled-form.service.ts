import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ApplicationKind, Customer, OfficeFormItem } from '@ibms/db';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { refusal } from '../../common/domain-refusal-codes';
import { pageWindow } from '../../common/pagination';
import { assertWithinRoleScope } from '../../common/role-scope';
import {
  canReadAllCustomerFileOwners,
  canReadAllCustomerOwners,
  isCustomerVisibleTo,
} from '../../common/rbac-visibility.util';
import { CountryRepository } from '../../repositories/country.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import {
  FilledFormRepository,
  type WholeFilledForm,
} from '../../repositories/filled-form.repository';
import {
  insurerNamePair,
  insurerPrintedName,
} from '../../repositories/insurer-identity';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { OfficeFormRepository } from '../../repositories/office-form.repository';
import { RfqRepository } from '../../repositories/rfq.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CustomerFileDetailsService } from '../customer/customer-file-details.service';
import { CustomerService } from '../customer/customer.service';
import { PaperService } from '../paper/paper.service';
import { RFQ_PACKAGE_DATA_CATEGORIES } from '../rfq/rfq-package.config';
import type {
  ApplicationChoicesQuery,
  CreateApplicationDto,
  ListApplicationsQuery,
  PrintApplicationDto,
  SaveAnswersDto,
} from './dto/filled-form.dto';
import { needsReasonToOpen } from './field-grade.config';
import {
  FilledAnswersService,
  mayOpenTop,
  worksOnApplications,
} from './filled-answers.service';
import { FormFactsService, prefilledAnswers } from './form-facts.service';
import {
  DOCX_TYPE,
  FormPaperService,
  NO_ANSWERS,
  type PaperAnswers,
} from './form-paper.service';
import { headOf, OfficeFormManageService } from './office-form-manage.service';
import {
  gradeOfSignedCopy,
  mayHoldTopGrade,
  signedCopyToSend,
} from './signed-copy';

export const applicationNumber = (form: {
  serialYear: number;
  serialNumber: number;
}) => `${form.serialYear}/${form.serialNumber}`;

/** Which boxes of the file an application may correct, and where the correction is made. */
const CORRECTABLE = [
  'customer.mobile',
  'customer.email',
  'customer.address',
  'customer.birthDate',
  'customer.nationality',
  'customer.nationalNumber',
] as const;
type Correctable = (typeof CORRECTABLE)[number];
/** These two are a screening event: they ask for a written reason, as they do in the customer's file. */
const ASKS_A_REASON: readonly string[] = [
  'customer.birthDate',
  'customer.nationality',
];
export const CORRECT_THE_FILE = 'customer.update';

const digits = (text: string) =>
  text.replace(/\D/gu, '').replace(/^(00)?962/u, '0');
const sameAnswer = (meaning: string, a: string, b: string): boolean =>
  meaning === 'customer.mobile' || meaning === 'customer.nationalNumber'
    ? digits(a) === digits(b)
    : a.trim().toLowerCase() === b.trim().toLowerCase();

/** Parts of a policy between his beneficiaries: written «50», «50%» or «٪50». */
const shareOf = (text: string): number | null => {
  const n = Number(
    text
      .replace(/[٠-٩]/gu, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[%٪\s]/gu, '')
      .replace('٫', '.'),
  );
  return Number.isFinite(n) ? n : null;
};

/** OWNER DECISIONS 245, 249 AND 252 — an application form, from the customer's file to the company. */
@Injectable()
export class FilledFormService {
  constructor(
    private readonly rows: FilledFormRepository,
    private readonly officeForms: OfficeFormRepository,
    private readonly lines: InsuranceLineRepository,
    private readonly manage: OfficeFormManageService,
    private readonly facts: FormFactsService,
    private readonly answers: FilledAnswersService,
    private readonly paper: FormPaperService,
    private readonly papers: PaperService,
    private readonly customers: CustomerRepository,
    private readonly customerFile: CustomerService,
    private readonly customerDetails: CustomerFileDetailsService,
    private readonly countries: CountryRepository,
    private readonly rfqs: RfqRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ─── Who may see what ────────────────────────────────────────────────────────────────────

  private async customer(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Customer> {
    const customer = await this.customers.findById(id);
    if (customer === null || !this.sees(customer, actor))
      throw new NotFoundException('Customer not found');
    return customer;
  }

  private sees(customer: { ownerUserId: string }, actor: AuthenticatedUser) {
    return (
      canReadAllCustomerFileOwners(actor) ||
      isCustomerVisibleTo(customer, actor)
    );
  }

  private async form(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<WholeFilledForm & { customerId: string }> {
    const form = await this.rows.find(id);
    if (
      form === null ||
      form.applicationKind === null ||
      form.customer === null ||
      form.customerId === null ||
      !(worksOnApplications(actor)
        ? this.sees(form.customer, actor)
        : await this.rows.isSampled(id))
    )
      throw new NotFoundException('Application not found');
    return { ...form, customerId: form.customerId };
  }

  // ─── Choosing ────────────────────────────────────────────────────────────────────────────

  /** The insurance, then the kind, then the form: only what belongs to the choice before it. */
  async choices() {
    const { forms, lines } = await this.manage.uses();
    return lines.map(({ kinds, ...line }) => ({
      ...line,
      kinds: kinds.map(({ kind, formIds }) => ({
        kind,
        forms: formIds.flatMap((id) => {
          const form = forms.find((f) => f.id === id);
          return form === undefined || form.activeVersionId === null
            ? []
            : [
                {
                  id,
                  name: form.name,
                  origin: form.origin,
                  versionId: form.activeVersionId,
                  version: form.version,
                  paperOnly: form.paperOnly,
                },
              ];
        }),
      })),
    }));
  }

  /** The same, for the insurance of the policy, the renewal or the change it is opened from. */
  async choicesFor(from: ApplicationChoicesQuery) {
    const choices = await this.choices();
    const { policy } = await this.policyOf(from);
    const lineId = policy?.insuranceLineId ?? policy?.officeInsuranceLineId;
    // A policy written before its insurance was chosen from the list names none: he chooses it.
    return lineId
      ? choices.filter((l) =>
          [l.insuranceLineId, l.officeInsuranceLineId].includes(lineId),
        )
      : choices;
  }

  async list(query: ListApplicationsQuery, actor: AuthenticatedUser) {
    const window = pageWindow(query.page, query.pageSize);
    const { rows, total, states } = await this.rows.listApplications(
      {
        customerId: query.customerId,
        lineId: query.lineId,
        applicationKind: query.applicationKind,
        formId: query.formId,
        state: query.state,
        shared: query.shared === undefined ? undefined : query.shared === 'yes',
        search: query.q?.trim() || undefined,
        ownerUserId:
          canReadAllCustomerFileOwners(actor) || canReadAllCustomerOwners(actor)
            ? null
            : actor.id,
      },
      { skip: window.skip, take: window.take },
    );
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.createdByUserId),
    );
    return {
      items: rows.map((r) => ({
        id: r.id,
        number: applicationNumber(r),
        state: r.state,
        applicationKind: r.applicationKind,
        lineNameAr:
          r.insuranceLine?.nameAr ?? r.officeInsuranceLine?.nameAr ?? null,
        form: { id: r.form.id, name: r.form.name, version: r.version.version },
        customer: r.customer && {
          id: r.customer.id,
          legalName: r.customer.legalName,
          customerNumber: r.customer.customerNumber,
        },
        shared: r._count.dataTransfers > 0,
        createdAt: r.createdAt,
        createdByName: names.get(r.createdByUserId) ?? null,
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
      states: Object.fromEntries(states),
    };
  }

  // ─── One application ─────────────────────────────────────────────────────────────────────

  async read(id: string, actor: AuthenticatedUser) {
    return this.view(await this.form(id, actor), actor);
  }

  private async view(
    form: WholeFilledForm & { customerId: string },
    actor: AuthenticatedUser,
  ) {
    const clear = await this.answers.clear(form, actor.id, false);
    const draft = form.state === 'DRAFT';
    const [items, corrections, consents, names] = await Promise.all([
      this.answers.view(form, actor.id, clear),
      draft && actor.permissions.has(CORRECT_THE_FILE)
        ? this.differences(form, clear, actor)
        : [],
      this.rows.consentsOf(form.customerId),
      this.users.displayNamesForUserIds(
        [
          form.createdByUserId,
          form.completedByUserId,
          form.signedRecordedByUserId,
          form.cancelledByUserId,
          ...form.dataTransfers.map((t) => t.sentByUserId),
        ].filter((u) => u !== null),
      ),
    ]);
    const named = (userId: string | null) =>
      userId === null ? null : (names.get(userId) ?? null);
    return {
      id: form.id,
      number: applicationNumber(form),
      state: form.state,
      applicationKind: form.applicationKind,
      line: {
        insuranceLineId: form.insuranceLineId,
        officeInsuranceLineId: form.officeInsuranceLineId,
        nameAr:
          form.insuranceLine?.nameAr ??
          form.officeInsuranceLine?.nameAr ??
          null,
      },
      form: headOf(form.form),
      version: {
        id: form.version.id,
        version: form.version.version,
        title: form.version.title,
        paperOnly: form.version.paperOnly,
        /** Another version took its place since; this one stays as it was made. */
        isInUse: form.version.state === 'ACTIVE',
      },
      customer: form.customer && {
        id: form.customer.id,
        legalName: form.customer.legalName,
        customerNumber: form.customer.customerNumber,
      },
      policy: form.policy,
      opportunityId: form.opportunityId,
      endorsementId: form.endorsementId,
      renewalCaseId: form.renewalCaseId,
      createdAt: form.createdAt,
      createdByName: named(form.createdByUserId),
      updatedAt: form.updatedAt,
      completedAt: form.completedAt,
      completedByName: named(form.completedByUserId),
      signed: form.signedDocument && {
        fileName: form.signedDocument.fileName,
        at: form.signedRecordedAt,
        byName: named(form.signedRecordedByUserId),
      },
      /** The signed copy is opened, and a form kept as a paper handed over, with a written reason. */
      signedCopyNeedsReason: mayHoldTopGrade(form.version, form.answers),
      cancelled: form.cancelledAt && {
        at: form.cancelledAt,
        byName: named(form.cancelledByUserId),
        reason: form.cancelReason,
      },
      items,
      missing: this.answers.missing(form),
      hasTopGrade: form.answers.some((a) => needsReasonToOpen(a.grade)),
      mayOpenTopGrade: worksOnApplications(actor) && mayOpenTop(actor),
      corrections,
      /** What he agreed to, each taken in its own place; the signature on this paper is none of them. */
      consents: consents.map((c) => ({
        purpose: c.purpose,
        insurer: c.insurer && insurerNamePair(c.insurer),
        insurerId: c.insurerId,
        grantedAt: c.grantedAt,
      })),
      shares: form.dataTransfers.map((t) => ({
        id: t.id,
        insurer: insurerNamePair(t.insurer),
        at: t.sentAt,
        byName: named(t.sentByUserId),
        purpose: t.purpose,
        channel: t.channel,
        kind: t.kind,
        requestNumber: t.rfqInsurer?.rfq.requestNumber ?? null,
        boxes: t.sentBoxLabels,
      })),
    };
  }

  // ─── Making one ──────────────────────────────────────────────────────────────────────────

  async create(dto: CreateApplicationDto, actor: AuthenticatedUser) {
    const about = await this.about(dto);
    const customer = await this.customer(about.customerId, actor);
    const line = {
      insuranceLineId: about.insuranceLineId,
      officeInsuranceLineId: about.officeInsuranceLineId,
    };
    await this.assertLineInScope(line, actor);
    const offered = (await this.choices())
      .find(
        (l) =>
          l.insuranceLineId === line.insuranceLineId &&
          l.officeInsuranceLineId === line.officeInsuranceLineId,
      )
      ?.kinds.find((k) => k.kind === dto.applicationKind)
      ?.forms.find((f) => f.id === dto.formId);
    const version =
      offered && (await this.officeForms.activeVersion(offered.id));
    if (!version)
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_FORM_NOT_OFFERED_HERE',
          'This form is not used for this kind of insurance and this kind of application.',
        ),
      );
    const made = await this.users.withCapabilityLocked(
      `application:${customer.id}`,
      async () => {
        if (dto.another !== true) {
          const open = await this.rows.openDraft({
            customerId: customer.id,
            formId: version.formId,
            applicationKind: dto.applicationKind,
            policyId: about.policyId,
            ...line,
          });
          if (open !== null)
            throw new ConflictException(
              refusal(
                'APPLICATION_DRAFT_ALREADY_OPEN',
                `The same application is open already as number ${applicationNumber(open)}.`,
                { الرقم: applicationNumber(open) },
              ),
            );
        }
        return this.rows.create({
          formId: version.formId,
          versionId: version.id,
          applicationKind: dto.applicationKind,
          ...line,
          customerId: customer.id,
          policyId: about.policyId,
          opportunityId: about.opportunityId,
          renewalCaseId: dto.renewalCaseId ?? null,
          endorsementId: dto.endorsementId ?? null,
          createdByUserId: actor.id,
        });
      },
    );
    await this.fillFromFile(made, version.items, {
      customer,
      line,
      applicationKind: dto.applicationKind,
      policyId: about.policyId,
      actor,
    });
    await this.record(actor, 'CREATE', made.id, {
      applicationKind: dto.applicationKind,
      formId: version.formId,
      version: version.version,
    });
    return this.read(made.id, actor);
  }

  /** A renewal and a change name their record, and the policy follows from it. */
  private async policyOf(from: ApplicationChoicesQuery) {
    const renewal = from.renewalCaseId
      ? await this.rows.renewalCase(from.renewalCaseId)
      : null;
    const change = from.endorsementId
      ? await this.rows.endorsement(from.endorsementId)
      : null;
    if (
      (from.renewalCaseId && renewal === null) ||
      (from.endorsementId && change === null)
    )
      throw new NotFoundException('Record not found');
    const policyId =
      renewal?.policyId ?? change?.policyId ?? from.policyId ?? null;
    const policy = policyId === null ? null : await this.rows.policy(policyId);
    if (policyId !== null && policy === null)
      throw new NotFoundException('Policy not found');
    return { renewal, policyId, policy };
  }

  /** The customer and the insurance follow from the policy. */
  /** Whoever works on some kinds of insurance only makes an application for those. */
  private async assertLineInScope(
    line: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
    actor: AuthenticatedUser,
  ): Promise<void> {
    const lineId = line.insuranceLineId ?? line.officeInsuranceLineId;
    if (lineId === null) return;
    const category = await this.lines.findCategory(
      line.insuranceLineId,
      line.officeInsuranceLineId,
    );
    if (category)
      assertWithinRoleScope(
        actor,
        { category, lineId },
        'make an application for this line',
      );
  }

  private async about(dto: CreateApplicationDto) {
    const { renewal, policyId, policy } = await this.policyOf(dto);
    const opportunityId = dto.opportunityId ?? renewal?.opportunity?.id ?? null;
    const opportunity =
      opportunityId === null
        ? null
        : await this.rows.opportunity(opportunityId);
    const customerId = policy?.customerId ?? dto.customerId;
    if (
      customerId === undefined ||
      (dto.customerId !== undefined && dto.customerId !== customerId) ||
      (opportunity !== null && opportunity.customerId !== customerId)
    )
      throw new NotFoundException('Customer not found');
    const chosen = {
      insuranceLineId: dto.insuranceLineId ?? null,
      officeInsuranceLineId: dto.officeInsuranceLineId ?? null,
    };
    const named = chosen.insuranceLineId ?? chosen.officeInsuranceLineId;
    return {
      customerId,
      policyId,
      opportunityId,
      ...(named === null && policy !== null
        ? {
            insuranceLineId: policy.insuranceLineId,
            officeInsuranceLineId: policy.insuranceLineId
              ? null
              : policy.officeInsuranceLineId,
          }
        : chosen),
    };
  }

  private async fillFromFile(
    made: { id: string; serialYear: number; serialNumber: number },
    items: readonly OfficeFormItem[],
    input: {
      customer: Customer;
      line: {
        insuranceLineId: string | null;
        officeInsuranceLineId: string | null;
      };
      applicationKind: ApplicationKind;
      policyId: string | null;
      actor: AuthenticatedUser;
    },
  ): Promise<void> {
    const { actor, ...about } = input;
    const facts = await this.facts.forApplication({
      ...about,
      organizationId: actor.organizationId,
      wanted: new Set(
        items.flatMap((i) =>
          i.meaning === null || i.hidden || i.grade === 'HIGHLY_CONFIDENTIAL'
            ? []
            : [i.meaning],
        ),
      ),
      actorId: actor.id,
    });
    facts.one.set('application.number', applicationNumber(made));
    const filled = prefilledAnswers(items, facts);
    if (filled.length === 0) return;
    await this.rows.write({
      filledFormId: made.id,
      openedAt: null,
      itemIds: [],
      answers: await Promise.all(
        filled.map(({ item, rowIndex, value }) =>
          this.answers.seal(made.id, item, rowIndex, value, 'FILE', actor.id),
        ),
      ),
    });
  }

  // ─── Filling ─────────────────────────────────────────────────────────────────────────────

  async save(id: string, dto: SaveAnswersDto, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    this.mustBeDraft(form);
    const prepared = await this.answers.prepare(form, dto.answers, actor.id);
    const saved = await this.rows.write({
      filledFormId: id,
      openedAt: new Date(dto.openedAt),
      ...prepared,
    });
    if (!saved) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', id, {
      boxes: prepared.itemIds.length,
    });
    return this.read(id, actor);
  }

  private mustBeDraft(form: WholeFilledForm): void {
    if (form.state === 'DRAFT') return;
    throw new ConflictException(
      refusal(
        'APPLICATION_IS_NOT_A_DRAFT',
        'The application is finished, signed or cancelled, and takes no other answer.',
      ),
    );
  }

  private changedMeanwhile() {
    return new ConflictException(
      refusal(
        'APPLICATION_CHANGED_MEANWHILE',
        'Somebody else changed this application since it was opened.',
      ),
    );
  }

  async attach(
    id: string,
    itemId: string,
    paperId: string,
    actor: AuthenticatedUser,
  ) {
    const form = await this.form(id, actor);
    this.mustBeDraft(form);
    const item = form.version.items.find(
      (i) => i.id === itemId && i.kind === 'ATTACHMENT' && !i.hidden,
    );
    if (item === undefined || item.grade === null)
      throw new NotFoundException('The form asks for no such paper.');
    const attached = await this.rows.attach({
      filledFormId: id,
      itemId,
      grade: item.grade,
      paperId,
      userId: actor.id,
      customerId: form.customerId,
    });
    if (!attached) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', id, { attached: true });
    return this.read(id, actor);
  }

  async detach(id: string, answerId: string, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    this.mustBeDraft(form);
    if (!(await this.rows.detach(id, answerId)))
      throw new NotFoundException('The paper is not on this application.');
    await this.record(actor, 'UPDATE', id, { attached: false });
    return this.read(id, actor);
  }

  /** What is of the top grade, in clear, for whoever holds its code and says why. */
  async openTop(id: string, reason: string, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    this.answers.requireTop(actor, reason);
    const sealed = form.answers.filter(
      (a) => needsReasonToOpen(a.grade) && a.documentId === null,
    );
    await this.answers.recordOpening(form, actor, reason, sealed.length);
    const clear = await this.answers.clear(form, actor.id, true);
    return {
      answers: sealed.map((a) => ({
        itemId: a.itemId,
        rowIndex: a.rowIndex,
        value: clear.get(a.itemId)?.get(a.rowIndex) ?? '',
      })),
    };
  }

  /** An attachment or the signed copy. One that speaks of health asks for the code and the reason. */
  async openPaper(
    id: string,
    which: { answerId: string } | 'signed',
    reason: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const form = await this.form(id, actor);
    const answer =
      which === 'signed'
        ? null
        : form.answers.find((a) => a.id === which.answerId);
    const documentId =
      which === 'signed' ? form.signedDocumentId : answer?.documentId;
    if (!documentId) throw new NotFoundException('No paper is stored here.');
    const top =
      which === 'signed'
        ? mayHoldTopGrade(form.version, form.answers)
        : needsReasonToOpen(answer!.grade);
    if (top) this.answers.requireTop(actor, reason);
    if (top && reason) await this.answers.recordOpening(form, actor, reason, 1);
    return this.papers.openNamed(documentId, actor.id);
  }

  // ─── Its life ────────────────────────────────────────────────────────────────────────────

  async complete(id: string, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    this.mustBeDraft(form);
    await this.mustBeWhole(form, actor);
    const moved = await this.rows.move(
      id,
      ['DRAFT'],
      {
        state: 'COMPLETE',
        completedAt: new Date(),
        completedByUserId: actor.id,
      },
      form.updatedAt,
    );
    if (!moved) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', id, { state: 'COMPLETE' });
    return this.read(id, actor);
  }

  private async mustBeWhole(form: WholeFilledForm, actor: AuthenticatedUser) {
    const missing = this.answers
      .missing(form)
      .reduce((n, s) => n + s.boxes.length, 0);
    if (missing > 0)
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_NOT_WHOLE',
          `${missing} required boxes are empty.`,
          { العدد: missing },
        ),
      );
    const share = form.version.items.find(
      (i) => i.meaning === 'beneficiary.share' && !i.hidden,
    );
    if (share === undefined) return;
    const written = (await this.answers.clear(form, actor.id, false)).get(
      share.id,
    );
    if (written === undefined) return;
    const parts = [...written.values()].map(shareOf);
    const sum = parts.reduce<number>((n, p) => n + (p ?? Number.NaN), 0);
    if (!(Math.abs(sum - 100) < 0.01))
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_SHARES_NOT_A_HUNDRED',
          'The shares of the beneficiaries do not come to a hundred.',
        ),
      );
  }

  /** Finished, not signed and not sent: something is to be corrected. */
  async reopen(id: string, actor: AuthenticatedUser) {
    await this.form(id, actor);
    const reopened = await this.rows.reopen(id);
    if (reopened === 'SENT')
      throw new ConflictException(
        refusal(
          'APPLICATION_WAS_SENT_TO_A_COMPANY',
          'This application went to an insurer as it is: a correction is a new application.',
        ),
      );
    if (reopened === 'NOT_COMPLETE')
      throw new ConflictException(
        refusal(
          'APPLICATION_CANNOT_BE_REOPENED',
          'Only an application that is finished and not signed yet is opened again.',
        ),
      );
    await this.record(actor, 'UPDATE', id, { state: 'DRAFT' });
    return this.read(id, actor);
  }

  async sign(id: string, paperId: string, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    if (!['DRAFT', 'COMPLETE'].includes(form.state))
      throw new ConflictException(
        refusal(
          'APPLICATION_ALREADY_CLOSED',
          'The application is signed or cancelled already.',
        ),
      );
    // A paper kept as it is was written by hand, and there is nothing here to finish first.
    if (form.state === 'DRAFT' && !form.version.paperOnly)
      throw new ConflictException(
        refusal(
          'APPLICATION_SIGNED_BEFORE_FINISHED',
          'The signed copy is added once the application is finished.',
        ),
      );
    const signed = await this.rows.sign({
      id,
      paperId,
      userId: actor.id,
      classification: gradeOfSignedCopy(form.version, form.answers),
      customerId: form.customerId,
      from: form.state,
      checkedAt: form.updatedAt,
    });
    if (!signed) throw this.changedMeanwhile();
    await this.record(actor, 'UPDATE', id, { state: 'SIGNED' });
    return this.read(id, actor);
  }

  async cancel(id: string, reason: string, actor: AuthenticatedUser) {
    await this.form(id, actor);
    const moved = await this.rows.move(id, ['DRAFT', 'COMPLETE'], {
      state: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledByUserId: actor.id,
      cancelReason: reason,
    });
    if (!moved)
      throw new ConflictException(
        refusal(
          'APPLICATION_ALREADY_CLOSED',
          'The application is signed or cancelled already.',
        ),
      );
    await this.record(actor, 'UPDATE', id, { state: 'CANCELLED' });
    return this.read(id, actor);
  }

  // ─── The paper ───────────────────────────────────────────────────────────────────────────

  /** Without a reason, what is of the top grade is left empty on the paper, to be written by hand. */
  private async printed(
    form: WholeFilledForm & { customerId: string },
    dto: PrintApplicationDto,
    actor: AuthenticatedUser,
  ) {
    const withTop = Boolean(dto.reason);
    if (withTop) this.answers.requireTop(actor, dto.reason);
    const answers: PaperAnswers = await this.answers.clear(
      form,
      actor.id,
      withTop,
    );
    const office = await this.facts.office(actor.organizationId);
    const letterhead = [office.name];
    const format = dto.format ?? 'pdf';
    if (form.version.paperOnly) {
      const source = await this.paper.sourceOf(form.version);
      if (source === null) throw new NotFoundException('No file is stored.');
      return { file: source, answers };
    }
    if (withTop && dto.reason)
      await this.answers.recordOpening(
        form,
        actor,
        dto.reason,
        form.answers.filter((a) => needsReasonToOpen(a.grade)).length,
      );
    return {
      answers,
      file: {
        bytes:
          format === 'pdf'
            ? await this.paper.pdfOf(form.version, answers, letterhead)
            : await this.paper.docx(form.version, answers, letterhead),
        contentType: format === 'pdf' ? 'application/pdf' : DOCX_TYPE,
        fileName: `${form.form.name} ${form.serialYear}-${form.serialNumber}.${format}`,
      },
    };
  }

  async print(id: string, dto: PrintApplicationDto, actor: AuthenticatedUser) {
    const form = await this.form(id, actor);
    const { file } = await this.printed(form, dto, actor);
    await this.record(actor, 'EXPORT', id, {
      format: dto.format ?? 'pdf',
      withTopGrade: Boolean(dto.reason),
    });
    return file;
  }

  /** The labels of the boxes that are on the paper, never what stands in them. */
  boxesOn(form: WholeFilledForm, answers: PaperAnswers): string[] {
    return form.version.items
      .filter((i) => answers.has(i.id))
      .map((i) => i.label);
  }

  /**
   * Handed to a company outside a request for quotes: the same consent for that company, the same row
   * on the register of data that left, and the paper in the employee's hand.
   */
  async share(
    id: string,
    insurerId: string,
    dto: PrintApplicationDto,
    actor: AuthenticatedUser,
  ) {
    const form = await this.form(id, actor);
    const { paperOnly } = form.version;
    if (paperOnly) signedCopyToSend(form);
    if (!['COMPLETE', 'SIGNED'].includes(form.state))
      throw new ConflictException(
        refusal(
          'APPLICATION_SENT_BEFORE_FINISHED',
          'An application is sent once it is finished.',
        ),
      );
    const insurer = await this.rows.insurer(insurerId);
    if (insurer === null) throw new NotFoundException('Insurer not found');
    const consent = (
      await this.rfqs.activeDisclosureConsents(form.customerId, [insurerId])
    ).get(insurerId);
    if (consent === undefined)
      throw new ConflictException(
        refusal(
          'APPLICATION_SHARE_NEEDS_CONSENT',
          'The customer has not agreed that his data be given to this company.',
          { الشركة: insurerPrintedName(insurer) },
        ),
      );
    const { file, answers } = paperOnly
      ? {
          file: await this.openPaper(id, 'signed', dto.reason, actor),
          answers: NO_ANSWERS,
        }
      : await this.printed(form, dto, actor);
    const recorded = await this.rows.recordTransfer({
      filledFormId: id,
      insurerId,
      customerId: form.customerId,
      consentRecordId: consent.id,
      channel: 'DOWNLOADED_BY_EMPLOYEE',
      dataCategories: [...RFQ_PACKAGE_DATA_CATEGORIES],
      sentBoxLabels: paperOnly
        ? [form.version.title]
        : this.boxesOn(form, answers),
      sentByUserId: actor.id,
    });
    if (!recorded) throw this.changedMeanwhile();
    await this.record(actor, 'EXPORT', id, { shared: true, insurerId });
    return file;
  }

  // ─── A value corrected here offers to correct the file ───────────────────────────────────

  private async differences(
    form: WholeFilledForm & { customerId: string },
    clear: PaperAnswers,
    actor: AuthenticatedUser,
  ) {
    const typed = form.answers.flatMap((a) => {
      const item = form.version.items.find((i) => i.id === a.itemId);
      const meaning = CORRECTABLE.find((m) => m === item?.meaning);
      const value = clear.get(a.itemId)?.get(a.rowIndex);
      return a.source === 'TYPED' && item && meaning && value
        ? [{ item, meaning, value }]
        : [];
    });
    if (typed.length === 0) return [];
    const customer = await this.customers.findById(form.customerId);
    if (customer === null) return [];
    const held = await this.facts.customer(
      customer,
      new Set(typed.map((t) => t.meaning)),
      actor.id,
    );
    const out: {
      itemId: string;
      label: string;
      meaning: Correctable;
      needsReason: boolean;
    }[] = [];
    for (const { item, meaning, value } of typed) {
      const now = held.get(meaning);
      if (now !== undefined && sameAnswer(meaning, now, value)) continue;
      const individual = customer.customerType === 'INDIVIDUAL';
      // A national number the file holds is corrected by compliance, never from a form.
      if (meaning === 'customer.nationalNumber' && (now || !individual))
        continue;
      if (ASKS_A_REASON.includes(meaning) && !individual) continue;
      if (
        meaning === 'customer.nationality' &&
        (await this.countries.codeForNameAr(value)) === null
      )
        continue;
      out.push({
        itemId: item.id,
        label: item.label,
        meaning,
        needsReason: ASKS_A_REASON.includes(meaning),
      });
    }
    return out;
  }

  /** Through the customer's file itself, so that every rule of a correction there holds here. */
  async correctFile(
    id: string,
    input: { itemIds: string[]; reason?: string },
    actor: AuthenticatedUser,
  ) {
    const form = await this.form(id, actor);
    this.mustBeDraft(form);
    const clear = await this.answers.clear(form, actor.id, false);
    const offered = await this.differences(form, clear, actor);
    const chosen = new Map<Correctable, string>();
    for (const itemId of input.itemIds) {
      const row = offered.find((o) => o.itemId === itemId);
      const value = clear.get(itemId)?.get(0);
      if (row !== undefined && value) chosen.set(row.meaning, value);
    }
    if (chosen.size === 0)
      throw new ConflictException(
        refusal(
          'APPLICATION_NOTHING_TO_CORRECT',
          'The customer file says the same already.',
        ),
      );
    const reason = input.reason?.trim() ?? '';
    const identity = ASKS_A_REASON.some((m) => chosen.has(m as Correctable));
    if (identity && reason.length < DECLARATION_REASON_MIN_LENGTH)
      throw new UnprocessableEntityException(
        refusal(
          'APPLICATION_FILE_CORRECTION_NEEDS_REASON',
          'A birth date or a nationality is corrected with a written reason.',
        ),
      );
    const customer = await this.customer(form.customerId, actor);
    const individual = customer.customerType === 'INDIVIDUAL';
    const address = chosen.get('customer.address');
    const nationality = chosen.get('customer.nationality');
    const identifiers = {
      dateOfBirth: chosen.get('customer.birthDate'),
      nationality: nationality
        ? ((await this.countries.codeForNameAr(nationality)) ?? undefined)
        : undefined,
      reason,
    };
    const contact = {
      contactPhone: chosen.get('customer.mobile'),
      contactEmail: chosen.get('customer.email'),
      registeredAddress: individual ? undefined : address,
    };
    const details = {
      currentAddress: individual ? address : undefined,
      nationalId: chosen.get('customer.nationalNumber'),
    };
    // Three writes and one act: whatever may be refused is asked before the first, and written first.
    if (identity)
      await this.customerFile.checkIdentifiers(customer.id, identifiers, actor);
    await this.customerFile.assertNationalNumber(
      details.nationalId,
      identifiers.nationality ?? customer.nationality,
      customer.id,
    );
    if (identity)
      await this.customerFile.correctIdentifiers(
        customer.id,
        identifiers,
        actor,
      );
    if (Object.values(details).some((v) => v !== undefined))
      await this.customerDetails.update(customer.id, details, actor);
    if (Object.values(contact).some((v) => v !== undefined))
      await this.customerFile.updateContactDetails(customer.id, contact, actor);
    await this.record(actor, 'UPDATE', id, { correctedTheFile: chosen.size });
    return this.read(id, actor);
  }

  private record(
    actor: AuthenticatedUser,
    action: 'CREATE' | 'UPDATE' | 'EXPORT',
    id: string,
    afterValue: Record<string, string | number | boolean | null>,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'FilledForm',
      entityId: id,
      afterValue,
    });
  }
}
