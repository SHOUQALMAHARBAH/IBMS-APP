import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { addMoney, toMoney } from '../../common/money.util';
import { DocumentRepository } from '../../repositories/document.repository';
import {
  GatePolicyRepository,
  NUMBER_ALREADY_USED,
  type GatePolicyRow,
} from '../../repositories/gate-policy.repository';
import {
  InsurerGateRepository,
  type GateParties,
} from '../../repositories/insurer-gate.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import {
  GateDocumentService,
  type GatePaper,
} from '../insurer-gate/gate-document.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { PaperService } from '../paper/paper.service';
import {
  codesNotOffered,
  coverageTermsForLine,
} from '../quotation/coverage-terms.config';
import { mayHaveAnInsuredLife } from '../policy/policy-content.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { PolicyFormDto } from './dto/gate-policy.dto';
import {
  EMPTY_CONTENT,
  agreedPeriod,
  compareWithQuotation,
  coverFigures,
  dayText,
  formFaults,
  gateMissingContent,
  prefilledForm,
  type GateContractContent,
  type GateParty,
  type IssueFacts,
  type PolicyForm,
} from './gate-issue.config';

/** What the file is called on both sides' lists. The screen words it. */
export const POLICY_FILE_LABEL = 'POLICY_FILE';

type Facts = Awaited<ReturnType<GatePolicyRepository['issueFacts']>>;

const plain = (value: { toFixed(places: number): string } | null): string =>
  value === null ? '' : value.toFixed(3);

const asDay = (text: string): Date => new Date(`${text}T00:00:00.000Z`);

/**
 * MODULE 19, PART 2, ITEMS 1 TO 6 — THE COMPANY ISSUES (tasks 9 to 12 of the source).
 *
 * The company fills a policy that begins as the quotation the customer chose. Eight checks compare the two,
 * and a difference stops the issue on THIS side: it is settled by a recorded amendment with its own
 * approval and the customer's agreement, never by issuing something else. What is issued is one row no
 * session may change afterwards; a mistake comes back from the office and is issued again as a new version.
 */
@Injectable()
export class GateIssueService {
  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly policies: GatePolicyRepository,
    private readonly company: GateCompanyService,
    private readonly documents: GateDocumentService,
    private readonly stored: DocumentRepository,
    private readonly papers: PaperService,
    private readonly landing: GateLandingService,
    private readonly audit: AuditService,
  ) {}

  // ── reading ──────────────────────────────────────────────────────────────────────────────

  async view(id: string, actor: AuthenticatedUser) {
    const parties = await this.company.mine(id, actor);
    const [facts, draft, policies, changes, card, org] = await Promise.all([
      this.policies.issueFacts(id),
      this.policies.draft(id),
      this.policies.policiesOfRequest(id),
      this.policies.changesOfRequest(id),
      this.policies.companyCard(actor.organizationId),
      this.company.company(actor),
    ]);
    const last = policies.at(0) ?? null;
    const issuing = parties.state === 'ISSUANCE_PENDING';
    const correcting = issuing && last !== null;
    const today = todayInJordan();
    const judged = this.judgedBy(facts, draft?.fileDocumentId != null, today);
    const form =
      draft !== null
        ? (draft.form as unknown as PolicyForm)
        : !issuing || judged === null
          ? null
          : last !== null
            ? this.formOf(last)
            : prefilledForm({
                ...judged,
                insurerAddress: card?.address ?? null,
                today,
              });
    const file =
      draft?.fileDocumentId == null
        ? null
        : await this.stored.findById(draft.fileDocumentId);
    const pricers = await this.pricersOf(facts);
    const period = judged === null ? null : agreedPeriod(judged);
    return {
      requestId: id,
      state: parties.state,
      canStart: parties.state === 'SELECTED',
      mayHaveAnInsuredLife: mayHaveAnInsuredLife(parties.insuranceLineCode),
      form,
      savedAt: draft?.updatedAt.toISOString() ?? null,
      fileName: file?.fileName ?? null,
      isCorrection: correcting,
      returned:
        correcting && last.returnedAt !== null
          ? {
              reason: last.returnReason,
              byName: last.returnedByName,
              at: last.returnedAt,
            }
          : null,
      checks:
        form === null || judged === null
          ? []
          : compareWithQuotation(form, judged),
      faults:
        form === null
          ? []
          : formFaults(form, { isCorrection: correcting, today }),
      missingContent:
        form === null ? [] : gateMissingContent(form.content, form.parties),
      agreedPeriod:
        period === null
          ? null
          : { from: dayText(period.from), to: dayText(period.to) },
      /** One person prices, another issues, unless the company declared that one may do both. */
      issuerIsThePricer:
        org.pricingApprovalMode !== 'COMBINED' && pricers.includes(actor.id),
      policies,
      changes,
    };
  }

  private judgedBy(
    facts: Facts,
    hasFile: boolean,
    today: Date,
  ): IssueFacts | null {
    const quotation = facts.quotations.at(0);
    if (quotation === undefined) return null;
    const priced = facts.quotations.find((q) => q.kind !== 'EXTENSION');
    const answer = facts.application?.responses.at(0)?.kind;
    return {
      customerName: facts.request.customerName,
      quotation: {
        ...quotation,
        amendmentAwaitsCustomer: priced?.customerAgreedAt == null,
      },
      application:
        facts.application === null
          ? null
          : {
              answer:
                answer === 'ACCEPTED' || answer === 'REFUSED' ? answer : null,
              requestedStart: facts.application.requestedStart,
              requestedEnd: facts.application.requestedEnd,
            },
      unansweredInformationRequests: facts.unanswered,
      hasFile,
      today,
    };
  }

  /** Whoever set the price in force: extending it does not take it over, and does not hide its author. */
  private pricersOf(facts: Facts): Promise<string[]> {
    const priced = facts.quotations.findIndex((q) => q.kind !== 'EXTENSION');
    return this.policies.preparersOf(
      facts.quotations.slice(0, priced + 1).map((q) => q.id),
    );
  }

  private formOf(policy: GatePolicyRow): PolicyForm {
    return {
      policyNumber: policy.policyNumber,
      issuedOn: dayText(policy.issuedOn),
      inceptionDate: dayText(policy.inceptionDate),
      expiryDate: dayText(policy.expiryDate),
      premium: plain(policy.premium),
      taxes: plain(policy.taxes),
      fees: plain(policy.fees),
      sumsInsured: coverFigures(policy.sumsInsured),
      limits: coverFigures(policy.limits),
      namedPerils: policy.namedPerils,
      extensions: policy.extensions,
      deductible: plain(policy.deductible),
      exclusions: policy.exclusions ?? '',
      conditions: policy.conditions ?? '',
      content: {
        ...EMPTY_CONTENT,
        ...(policy.content as Partial<GateContractContent>),
      },
      parties: policy.parties as unknown as GateParty[],
      instalments: policy.instalments as unknown as PolicyForm['instalments'],
      splitReason: policy.splitReason ?? '',
      // Why THIS version corrects the last one: never the note of the version before.
      correctionNote: '',
    };
  }

  // ── the draft ────────────────────────────────────────────────────────────────────────────

  async start(id: string, actor: AuthenticatedUser) {
    const parties = await this.company.mine(id, actor);
    const name = await this.company.nameOf(actor);
    const from = await this.gate.transaction((tx) =>
      this.gate.move(tx, parties, {
        from: ['SELECTED'],
        to: 'ISSUANCE_PENDING',
        side: 'COMPANY',
        actorUserId: actor.id,
        actorName: name,
      }),
    );
    this.company.moved(from);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateRequest',
      entityId: id,
      afterValue: { state: 'ISSUANCE_PENDING' },
    });
    return this.view(id, actor);
  }

  private assertIssuing(parties: GateParties): void {
    if (parties.state === 'ISSUANCE_PENDING') return;
    throw new ConflictException(
      refusal(
        'GATE_ISSUANCE_NOT_STARTED',
        'A policy is filled and issued only while its request is being issued.',
      ),
    );
  }

  private changedMeanwhile(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_POLICY_DRAFT_CHANGED_MEANWHILE',
        'A colleague saved this policy after you opened it. Open it again before you go on.',
      ),
    );
  }

  /** Saved as typed, however far it went. */
  async saveDraft(
    id: string,
    input: { form: PolicyFormDto; paperId?: string; savedAt: string | null },
    actor: AuthenticatedUser,
  ) {
    const parties = await this.company.mine(id, actor);
    this.assertIssuing(parties);
    if (input.paperId)
      await this.papers.assertUnfiled([input.paperId], actor.id);
    const before = await this.policies.draft(id);
    const saved = await this.gate.transaction(async (tx) => {
      const written = await this.policies.saveDraft(
        tx,
        id,
        {
          form: input.form as unknown as Prisma.InputJsonValue,
          fileDocumentId: input.paperId,
          userId: actor.id,
        },
        input.savedAt === null ? null : new Date(input.savedAt),
      );
      if (written && input.paperId && before?.fileDocumentId) {
        await this.policies.deleteOwnPaper(tx, before.fileDocumentId);
      }
      return written;
    });
    if (!saved) throw this.changedMeanwhile();
    if (input.paperId) {
      await this.papers.keepCopy(
        input.paperId,
        'COMPANY_PORTAL_PAPER',
        actor.id,
      );
    }
    return this.view(id, actor);
  }

  // ── issuing ──────────────────────────────────────────────────────────────────────────────

  async issue(id: string, savedAt: string, actor: AuthenticatedUser) {
    const parties = await this.company.mine(id, actor);
    this.assertIssuing(parties);
    const [facts, draft, policies, org, name] = await Promise.all([
      this.policies.issueFacts(id),
      this.policies.draft(id),
      this.policies.policiesOfRequest(id),
      this.company.company(actor),
      this.company.nameOf(actor),
    ]);
    const today = todayInJordan();
    if (draft === null || draft.updatedAt.toISOString() !== savedAt) {
      throw this.changedMeanwhile();
    }
    const judged = this.judgedBy(facts, draft.fileDocumentId !== null, today);
    if (judged === null) throw new NotFoundException('Quotation not found');
    if (
      org.pricingApprovalMode !== 'COMBINED' &&
      (await this.pricersOf(facts)).includes(actor.id)
    ) {
      throw new ForbiddenException(
        refusal(
          'GATE_ISSUER_IS_THE_PRICER',
          'Whoever set this price does not issue the policy. The company may declare that one person does both.',
        ),
      );
    }
    const form = draft.form as unknown as PolicyForm;
    const last = policies.at(0) ?? null;
    if (formFaults(form, { isCorrection: last !== null, today }).length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_FORM_INCOMPLETE',
          'The policy is missing something it cannot be issued without.',
        ),
      );
    }
    this.assertTermsOffered(form, parties.insuranceLineCode);
    if (
      form.parties.some((p) => p.role === 'LIFE_INSURED') &&
      !mayHaveAnInsuredLife(parties.insuranceLineCode)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'POLICY_LIFE_INSURED_ONLY_FOR_PERSONS',
          'An insured life belongs to insurance of persons only (Insurance Contracts Law, art. 2).',
        ),
      );
    }
    if (compareWithQuotation(form, judged).some((c) => !c.passed)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_DIFFERS_FROM_THE_QUOTATION',
          'The policy differs from the quotation the customer chose. Amend the quotation, and issue once it is approved.',
        ),
      );
    }
    const policyNumber = form.policyNumber.trim();
    if (
      await this.policies.numberUsedElsewhere(
        actor.organizationId,
        policyNumber,
        id,
      )
    ) {
      throw this.numberUsed();
    }
    const file = await this.draftFile(draft.fileDocumentId, actor);
    const created = await this.write(
      parties,
      { form, policyNumber, file, today, savedAt: draft.updatedAt },
      { quotationId: facts.quotations[0].id, last },
      { id: actor.id, name },
    );
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'GatePolicy',
      entityId: created.id,
      afterValue: {
        gateRequestId: id,
        versionNumber: (last?.versionNumber ?? 0) + 1,
        mode: org.pricingApprovalMode,
      },
    });
    await this.landing.land(parties.officeOrganizationId);
    return this.view(id, actor);
  }

  private numberUsed(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_POLICY_NUMBER_ALREADY_USED',
        'Your company already issued a policy with this number on another request.',
      ),
    );
  }

  /** The office stores the chosen terms in the words of the line's lists, so each must be on them. */
  private assertTermsOffered(form: PolicyForm, lineCode: string | null): void {
    const lists = coverageTermsForLine(lineCode);
    const unknown = [
      ...codesNotOffered(
        form.sumsInsured.map((s) => s.code),
        lists.sumInsuredKinds,
      ),
      ...codesNotOffered(form.namedPerils, lists.namedPerils),
      ...codesNotOffered(form.extensions, lists.extensions),
    ];
    if (unknown.length === 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'GATE_COVERAGE_TERM_UNKNOWN',
        `Not on this line's coverage lists: ${unknown.join(', ')}.`,
      ),
    );
  }

  private async draftFile(
    documentId: string | null,
    actor: AuthenticatedUser,
  ): Promise<GatePaper> {
    const [document, content] =
      documentId === null
        ? [null, null]
        : await Promise.all([
            this.stored.findById(documentId),
            this.stored.findStoredContent(documentId),
          ]);
    if (document === null || content === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_FORM_INCOMPLETE',
          'The file of the policy is not there any more. Attach it again.',
        ),
      );
    }
    return this.documents.asGatePaper(
      document.id,
      { ...content, fileName: document.fileName },
      actor.id,
    );
  }

  private async write(
    parties: GateParties,
    input: {
      form: PolicyForm;
      policyNumber: string;
      file: GatePaper;
      today: Date;
      savedAt: Date;
    },
    from: { quotationId: string; last: GatePolicyRow | null },
    by: { id: string; name: string },
  ): Promise<{ id: string }> {
    const { form } = input;
    const amount = (v: string) => toMoney(v.trim() === '' ? '0' : v.trim());
    const premium = amount(form.premium);
    const taxes = amount(form.taxes);
    const fees = amount(form.fees);
    const json = (v: unknown) => v as Prisma.InputJsonValue;
    try {
      return await this.gate.transaction(async (tx) => {
        if (!(await this.policies.takeDraft(tx, parties.id, input.savedAt))) {
          throw this.changedMeanwhile();
        }
        const created = await this.policies.createPolicy(tx, parties, {
          gateQuotationId: from.quotationId,
          versionNumber: (from.last?.versionNumber ?? 0) + 1,
          policyNumber: input.policyNumber,
          issuedOn: asDay(form.issuedOn),
          inceptionDate: asDay(form.inceptionDate),
          expiryDate: asDay(form.expiryDate),
          premium,
          taxes,
          fees,
          total: addMoney(premium, taxes, fees),
          sumsInsured: json(
            form.sumsInsured.map((s) => ({
              code: s.code,
              amount: amount(s.amount).toFixed(3),
            })),
          ),
          limits: json(
            Object.fromEntries(
              form.limits.map((l) => [l.code, amount(l.amount).toFixed(3)]),
            ),
          ),
          namedPerils: form.namedPerils,
          extensions: form.extensions,
          deductible:
            form.deductible.trim() === '' ? null : amount(form.deductible),
          exclusions: form.exclusions.trim() || null,
          conditions: form.conditions.trim() || null,
          content: json(form.content),
          parties: json(form.parties),
          instalments: json(
            form.instalments.map((i) => ({
              amount: amount(i.amount).toFixed(3),
              dueDate: i.dueDate,
            })),
          ),
          splitReason: form.splitReason.trim() || null,
          correctionNote: from.last ? form.correctionNote.trim() : null,
          issuedByUserId: by.id,
          issuedByName: by.name,
        });
        const side = { side: 'COMPANY', ...by } as const;
        await this.documents.send(
          tx,
          parties,
          input.file,
          {
            purpose: 'POLICY_FILE',
            label: POLICY_FILE_LABEL,
            gatePolicyId: created.id,
          },
          side,
        );
        const moved = await this.gate.move(tx, parties, {
          from: ['ISSUANCE_PENDING'],
          to: 'POLICY_ISSUED',
          side: 'COMPANY',
          actorUserId: by.id,
          actorName: by.name,
          reason: from.last ? form.correctionNote.trim() : null,
        });
        this.company.moved(moved);
        await this.policies.deleteOwnPaper(tx, input.file.paperId);
        return created;
      });
    } catch (err) {
      if ((err as Error).message.includes(NUMBER_ALREADY_USED)) {
        throw this.numberUsed();
      }
      throw err;
    }
  }

  /** Item 6 — a delivery that failed: again as it was, or with a file that opens. */
  async sendAgain(
    gatePolicyId: string,
    paperId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const policy = await this.policies.policy(gatePolicyId);
    if (
      policy === null ||
      policy.companyOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Policy not found');
    }
    const parties = await this.company.mine(policy.gateRequestId, actor);
    if (policy.deliveredAt !== null || policy.returnedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_NOTHING_TO_SEND_AGAIN',
          'This policy has already reached the office.',
        ),
      );
    }
    const sent = policy.documents.filter((d) => d.purpose === 'POLICY_FILE');
    const paper = paperId
      ? await this.documents.ready(paperId, actor)
      : await this.documents.sentBefore(sent.at(-1)?.id ?? '');
    if (paper === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_POLICY_FORM_INCOMPLETE',
          'There is no file to send again. Attach the file of the policy.',
        ),
      );
    }
    const name = await this.company.nameOf(actor);
    // ⚠️ A new row each time, so the office's side tries it at once instead of waiting for its next retry.
    await this.gate.transaction((tx) =>
      this.documents.send(
        tx,
        parties,
        paper,
        { purpose: 'POLICY_FILE', label: POLICY_FILE_LABEL, gatePolicyId },
        { side: 'COMPANY', id: actor.id, name },
      ),
    );
    if (paperId) await this.documents.letGo([paperId], actor);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GatePolicy',
      entityId: gatePolicyId,
      afterValue: { sentAgain: true, withNewFile: paperId !== undefined },
    });
    await this.landing.land(parties.officeOrganizationId);
    return this.view(parties.id, actor);
  }
}
