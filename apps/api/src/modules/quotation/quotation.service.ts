import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { OpportunityStatus, Quotation, RfqInsurerStatus } from '@ibms/db';
import {
  QuotationRepository,
  type QuotationWithContext,
} from '../../repositories/quotation.repository';
import {
  RfqRepository,
  type RfqWithSubmissions,
} from '../../repositories/rfq.repository';
import { OpportunityRepository } from '../../repositories/opportunity.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { Article15DService } from '../compliance-risk/article-15-d.service';
import {
  canReadAllCustomerFileOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import {
  buildNegotiationHistory,
  normalizeQuotationTerms,
  quotationAuditSnapshot,
  type NegotiationRound,
} from './quotation.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CaptureQuotationDto } from './dto/capture-quotation.dto';
import type { ReviseQuotationDto } from './dto/revise-quotation.dto';
import type { ListQuotationsQueryDto } from './dto/list-quotations-query.dto';
import { insurerIdentity } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { codesNotOffered, coverageTermsForLine } from './coverage-terms.config';
import { refusal } from '../../common/domain-refusal-codes';

/** One insurer's full quotation history on one RFQ line — the shape every
 * quotation read returns. `current` is the live version (`isCurrentVersion`);
 * `versions` is the whole chain, oldest first, never pruned; `history` is
 * the same chain projected round-by-round (Part C #15 — round 0 is the
 * opening quote, each later round carries the premium delta + which terms
 * moved). */
/**
 * 🔴 THE FULL WALK §A ITEM 6 — A VERSION NAMES ITS INSURER TOO, AND THIS IS THE FIFTH SITE
 * OF A DEFECT FIXED FOUR TIMES.
 *
 * The chain's own `insurer` was flattened in message 45 §2 and the comment below records it. What
 * was NOT flattened is the insurer inside each VERSION — `current` and `versions[]` were passed
 * through as raw `QuotationWithContext`, so they carried `legalName` / `legalNameAr` /
 * `insurerMaster` / `insuranceCompany` and no `name` at all.
 *
 * `RecommendationSection.tsx` reads `chains.map((c) => c.current)` and calls
 * `insurerDisplayName(q.insurer, language)`, which returns `insurer.name`. So the recommended-quote
 * picker rendered «— JOD 1,100.000 · 15% عمولة» with no insurer: `undefined` renders as
 * NOTHING in React, so three options printed an empty name rather than failing.
 *
 * ⚠️ AND NOTHING CAUGHT IT FOR THE SAME REASON NOTHING CAUGHT THE FOURTH SITE.
 * `quotation.e2e-spec.ts` asserts `chain.insurer.name` and stops there — the nested field is
 * never read — and both Playwright fixtures build `current.insurer` from the FLATTENED shape they
 * wish for. A mock that supplies what the api does not send is the authority this repository keeps
 * paying for; `rfq.spec.ts`'s own header warns about it, in the file that does it.
 *
 * ⟶ So the type is the fix rather than the mapper: `current` and `versions` now DECLARE a
 *   resolved insurer, exactly as `comparison.service.ts` declares its embedded quotation's, and the
 *   compiler names every site that has to flatten.
 */
export type QuotationVersionView = Omit<QuotationWithContext, 'insurer'> & {
  insurer: ReturnType<typeof insurerIdentity>;
};

export interface QuotationChainView {
  rfqId: string;
  insurerId: string;
  insuranceLine: string;
  /** THE FULL WALK §A ITEM 6 — the line's Arabic name, or `null` where none is known, in which
   *  case the screen renders the stored English string. ⛔ Never a place to invent one. */
  insuranceLineAr: string | null;
  /** The RESOLVED identity, not the Prisma join. Declaring this as
   *  `QuotationWithContext['insurer']` is what hid the defect: the API type said
   *  "whatever Prisma returns" while the web type said "what I wish it returned",
   *  and neither side ever met the other. */
  insurer: ReturnType<typeof insurerIdentity>;
  current: QuotationVersionView;
  versions: QuotationVersionView[];
  history: NegotiationRound[];
}

/** One version, with its insurer resolved. The same one-source-both-names resolution the chain's
 *  own identity uses — ⛔ never a second pairing written here. */
function versionView(row: QuotationWithContext): QuotationVersionView {
  return { ...row, insurer: insurerIdentity(row.insurer) };
}

const P2002 = 'P2002';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === P2002
  );
}

/** RFQInsurer statuses a captured quote can legally advance *from* to
 * QUOTED (per WORKFLOW_TRANSITIONS.RFQInsurer). DECLINED is terminal and
 * blocked earlier; QUOTED means a current quotation already exists (409).
 *
 * ⛔ AND `READY_TO_SEND` IS NOT IN IT, which is right and is NOT the whole answer — see
 * `QUOTE_NEEDS_A_SENT_REQUEST` below. OWNER DECISION 167/11 added that state, and
 * `advanceInsurerToQuoted` merely SKIPS a status it cannot advance from: so a quote captured on an
 * unsent row would have been stored, silently, against a company nobody had written to, leaving
 * the row reading «جاهز للإرسال» with a premium beside it. The refusal is in `capture`. */
const QUOTABLE_FROM: readonly RfqInsurerStatus[] = [
  'SENT',
  'VIEWED',
  'NO_RESPONSE',
];

/**
 * OWNER DECISION 167/11 + 178/180 — a quote cannot arrive from a company the request never
 * reached.
 *
 * The CODE travels; the Arabic sentence is in the web dictionary (decision 172), so rewording the
 * message below cannot change which sentence a reader sees.
 */
export const QUOTE_NEEDS_A_SENT_REQUEST = 'QUOTE_NEEDS_A_SENT_REQUEST';

/**
 * Process 13 — Quotation Management (backlog Part C #13, Domain B).
 *
 *  - `capture` — record an insurer's quote against one RFQ line as a
 *    version-1 `Quotation` (premium / deductible / limits / BI period /
 *    liability limit / exclusions / conditions, every monetary field
 *    fils-quantized through money.util.ts). The insurer must be on the
 *    RFQ's shortlist and must not already have a current quotation
 *    (`race-safe-invariants.md` — the PARTIAL UNIQUE index on
 *    `(rfqId, insurerId) WHERE isCurrentVersion` is the real guard, mapped
 *    to a 409 here).
 *  - `revise` — a negotiation round (Process 15): a NEW version row linked to
 *    its predecessor by `previousVersionId`, with the old row kept verbatim
 *    (`isCurrentVersion` flipped to false). Never an overwrite (Part 4.1,
 *    Part 3.3 Controls: "full version history retained for every
 *    quotation") — and, from Part C #15, "never deleted or replaced" is
 *    enforced at the DB layer by an immutability trigger (migration
 *    20260901180000), not just by this module having no such path. The
 *    round's optional `negotiationNotes` (the broker's rationale) rides on
 *    the new version. The predecessor-clear + successor-insert run in ONE
 *    `reviseChain` transaction (`quotation.repository.ts`); concurrency is
 *    held by two DB constraints — the PARTIAL UNIQUE (≤1 current per chain)
 *    and `previousVersionId`'s own `@unique` (≤1 successor per node) — plus
 *    the status-conditional clear inside that transaction.
 *  - `list` / `get` — quotations grouped into per-insurer chains, scoped to
 *    exactly one of `rfqId` / `opportunityId` / `customerId`.
 *
 * On a successful capture / revise the service also **best-effort** advances
 * workflow state (logged, never thrown — the quotation is already committed
 * and audited, same philosophy as `RfqService.markOpportunityRfqIssued`):
 * the matching `RFQInsurer` submission -> QUOTED (stamping `respondedAt`),
 * and the parent `Opportunity` RFQ_ISSUED -> QUOTES_RECEIVED. Neither is
 * authoritative — derive "this insurer has quoted" from the `Quotation`
 * table, not from `RFQInsurer.status`.
 *
 * `Quotation` is NOT a `WorkflowTransitionService` entity (no `status`
 * column) and has no maker/checker — capturing what an insurer sent is a
 * factual, single-actor Placement record. Visibility mirrors
 * `RfqService`: a quotation inherits its RFQ's Opportunity's Customer's
 * visibility (the owning Sales/Relationship Officer, or a
 * `customer-file.all-owners.read` holder working the whole book).
 */
@Injectable()
export class QuotationService {
  private readonly logger = new Logger(QuotationService.name);

  constructor(
    private readonly quotations: QuotationRepository,
    private readonly rfqs: RfqRepository,
    private readonly opportunities: OpportunityRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    /* ART. 15/d/4's alert. The SECOND caller of this gate -- `RfqService` is the first -- which
     * is why it is exported from the @Global() LicenseGateModule rather than built here: two
     * modules asking one legal question is how three different answers to "is this office
     * licensed" came to exist before the licence gate. */
    private readonly article15D: Article15DService,
  ) {}

  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerFileOwners(actor);
  }

  /** Logged, not thrown — the real write already committed. */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Quotation audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** NotFoundException whether the customer is missing or just not visible —
   * no existence oracle (same pattern as RfqService / OpportunityService). */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && !isHeldBy(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
  }

  /** Loads an RFQ and enforces the caller's visibility on its Opportunity's
   * Customer; every failure mode collapses to one NotFoundException with the
   * given label. */
  private async loadVisibleRfq(
    rfqId: string,
    actor: AuthenticatedUser,
    label: string,
  ): Promise<{
    rfq: RfqWithSubmissions;
    opportunityId: string;
    opportunityStatus: OpportunityStatus;
    customerId: string;
  }> {
    const rfq = await this.rfqs.findRfqById(rfqId);
    if (!rfq) {
      throw new NotFoundException(label);
    }
    const opportunity = await this.opportunities.findById(rfq.opportunityId);
    if (!opportunity) {
      throw new NotFoundException(label);
    }
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return {
      rfq,
      opportunityId: opportunity.id,
      opportunityStatus: opportunity.status,
      customerId: opportunity.customerId,
    };
  }

  /** Best-effort RFQInsurer -> QUOTED on the shortlisted insurer that just
   * quoted. Logged, never thrown. */
  private async advanceInsurerToQuoted(
    submissionId: string,
    currentStatus: RfqInsurerStatus,
    actorUserId: string,
  ): Promise<void> {
    if (!QUOTABLE_FROM.includes(currentStatus)) return;
    try {
      await this.workflow.transition({
        entityType: 'RFQInsurer',
        entityId: submissionId,
        toStatus: 'QUOTED',
        actorUserId,
        data: { respondedAt: new Date() },
      });
    } catch (err) {
      this.logger.warn(
        `Quotation captured on RFQInsurer ${submissionId} but the -> QUOTED transition did not apply: ${(err as Error).message}`,
      );
    }
  }

  /** Best-effort Opportunity RFQ_ISSUED -> QUOTES_RECEIVED on the first
   * quote in. Logged, never thrown. */
  private async advanceOpportunityToQuotesReceived(
    opportunityId: string,
    currentStatus: OpportunityStatus,
    actorUserId: string,
  ): Promise<void> {
    if (currentStatus !== 'RFQ_ISSUED') return;
    try {
      await this.workflow.transition({
        entityType: 'Opportunity',
        entityId: opportunityId,
        toStatus: 'QUOTES_RECEIVED',
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `Quotation captured for Opportunity ${opportunityId} but the RFQ_ISSUED -> QUOTES_RECEIVED transition did not apply: ${(err as Error).message}`,
      );
    }
  }

  /**
   * 🔴 OWNER DECISION 175 + MODULE 6 ITEMS 8 AND 9 — what a quotation's coverage and validity must
   * be before it is stored: every code one its LINE's list offers, and a validity date that has
   * not already passed on the day the quotation is recorded.
   */
  private async assertCoverageAndValidity(
    terms: {
      sumsInsured: { code: string }[] | null;
      namedPerils: string[];
      extensions: string[];
      validUntil: Date | null;
    },
    insuranceLineId: string | null,
  ): Promise<void> {
    const lists = coverageTermsForLine(
      await this.quotations.lineCodeOf(insuranceLineId),
    );
    const unknown = [
      ...codesNotOffered(
        (terms.sumsInsured ?? []).map((row) => row.code),
        lists.sumInsuredKinds,
      ),
      ...codesNotOffered(terms.namedPerils, lists.namedPerils),
      ...codesNotOffered(terms.extensions, lists.extensions),
    ];
    if (unknown.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_COVERAGE_TERM_UNKNOWN',
          `Not on this line's coverage lists: ${unknown.join(', ')}. Pick sums insured, perils and extensions from the lists for the request's line of insurance.`,
        ),
      );
    }
    /*
     * ⛔ THE VALIDITY DATE IS NOT CHECKED AGAINST TODAY. A first draft refused a date already
     * past, and that was a block decision 218 ruling 4 does not allow («تنبيه… ولا منع»): a
     * quotation the company gave last week and the office records late is a real quotation
     * whose validity has ended, and it is recorded as that — then the screen warns and asks
     * for the company's confirmation before it is acted on.
     */
  }

  private groupIntoChains(rows: QuotationWithContext[]): QuotationChainView[] {
    const byChain = new Map<string, QuotationWithContext[]>();
    for (const row of rows) {
      const key = `${row.rfqId}::${row.insurerId}`;
      const list = byChain.get(key);
      if (list) list.push(row);
      else byChain.set(key, [row]);
    }
    const views: QuotationChainView[] = [];
    for (const versions of byChain.values()) {
      const ordered = [...versions].sort(
        (a, b) => a.versionNumber - b.versionNumber,
      );
      const head = ordered[ordered.length - 1];
      views.push({
        rfqId: head.rfqId,
        insurerId: head.insurerId,
        insuranceLine: head.rfq.insuranceLine,
        insuranceLineAr: insuranceLineNameAr(head.rfq),
        // Flattened, not raw. This carried the Prisma join straight to the wire,
        // so `insurer.name` was undefined and `QuotationsSection.tsx` rendered a
        // blank insurer on every chain. Same defect as the comparison had, same
        // cause: Part I §5 moved identity onto `InsurerMaster` and the views that
        // did not go through `insurerIdentity()` silently stopped naming anybody.
        insurer: insurerIdentity(head.insurer),
        // THE FULL WALK §A ITEM 6 — these two were the raw join. See `QuotationVersionView`.
        current: versionView(ordered.find((v) => v.isCurrentVersion) ?? head),
        versions: ordered.map(versionView),
        // ⛔ `buildNegotiationHistory` takes the RAW rows, deliberately: a `NegotiationRound` names
        // no insurer at all (the chain already does, once) and it reads premiums and term fields,
        // which flattening does not touch.
        history: buildNegotiationHistory(ordered),
      });
    }
    return views;
  }

  private async chainView(
    rfqId: string,
    insurerId: string,
  ): Promise<QuotationChainView> {
    const rows = (await this.quotations.findManyByRfqId(rfqId)).filter(
      (r) => r.insurerId === insurerId,
    );
    const [view] = this.groupIntoChains(rows);
    if (!view) {
      // Only reachable if the chain was deleted between the write and this
      // read — Quotation has no hard-delete path, so treat as a bug.
      throw new NotFoundException(
        'Quotation not found immediately after write',
      );
    }
    return view;
  }

  async capture(
    dto: CaptureQuotationDto,
    actor: AuthenticatedUser,
  ): Promise<QuotationChainView> {
    const { rfq, opportunityId, opportunityStatus } = await this.loadVisibleRfq(
      dto.rfqId,
      actor,
      'RFQ not found',
    );

    // Deliberately NOT gated on the parent Opportunity's market phase
    // (unlike RfqService.addInsurers). Recording a premium an insurer
    // actually quoted is a factual event — a late quote landing after the
    // business was placed elsewhere, or on a RENEGOTIATE / re-marketed
    // Opportunity, is still worth capturing (same reasoning RfqService
    // applies to transitionInsurer / logCommunication). The shortlist
    // membership + non-DECLINED checks below are the only gates.
    const submission = rfq.insurerSubmissions.find(
      (s) => s.insurerId === dto.insurerId,
    );
    if (!submission) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_NOT_ON_THE_SHORTLIST',
          `Insurer ${dto.insurerId} is not on RFQ ${dto.rfqId}'s shortlist — add it to the shortlist before capturing a quote.`,
        ),
      );
    }
    /*
     * 🔴 OWNER DECISION 167/11 — A QUOTE IS AN ANSWER, SO THERE HAS TO HAVE BEEN A QUESTION.
     *
     * Before her ruling a shortlisted insurer was recorded as SENT the instant it was shortlisted,
     * so this case could not arise. Now a row starts READY_TO_SEND, and without this check the
     * capture would succeed: `advanceInsurerToQuoted` SKIPS a status it cannot advance from rather
     * than failing, so the quotation would be stored and the row would stay «جاهز للإرسال» — a
     * premium from a company nobody had written to, which is the claim this state exists to stop
     * the system making.
     *
     * ⛔ Refused rather than auto-marking the request sent. Marking it sent is a statement about
     * what the OFFICE did, and inferring it from an incoming quote would record a send that may
     * never have happened — on the one field the follow-up clock and the insurer-performance
     * figure both read.
     */
    if (submission.status === 'READY_TO_SEND') {
      throw new UnprocessableEntityException({
        code: QUOTE_NEEDS_A_SENT_REQUEST,
        message:
          `Insurer ${dto.insurerId} is still READY_TO_SEND on RFQ ${dto.rfqId} — the request has ` +
          `not been marked sent to them, so there is nothing for them to have quoted against. ` +
          `Mark it sent first.`,
      });
    }
    if (submission.status === 'DECLINED') {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_HAS_DECLINED_THE_REQUEST',
          `Insurer ${dto.insurerId} has DECLINED RFQ ${dto.rfqId} — record a fresh RFQ submission before capturing a quote from them.`,
        ),
      );
    }

    const terms = normalizeQuotationTerms(dto);
    await this.assertCoverageAndValidity(terms, rfq.insuranceLineId);

    let created: Quotation;
    try {
      created = await this.quotations.createInitial({
        rfqId: dto.rfqId,
        insurerId: dto.insurerId,
        capturedByUserId: actor.id,
        ...terms,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Insurer ${dto.insurerId} already has a current quotation on RFQ ${dto.rfqId} — revise it (POST /quotations/:id/revise) instead of capturing a new one.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Quotation',
      entityId: created.id,
      afterValue: quotationAuditSnapshot(created),
    });

    await this.advanceInsurerToQuoted(
      submission.id,
      submission.status,
      actor.id,
    );
    await this.advanceOpportunityToQuotesReceived(
      opportunityId,
      opportunityStatus,
      actor.id,
    );

    /*
     * ART. 15/d/4 — THE QUOTE CAME BACK ABOVE THE CEILING THE REQUEST WAS SENT UNDER.
     *
     * Message 36 section 4.5: «ولمّا ترجع العروض يقارن النظام، وإن زاد القسط عن الحدّ ينبّه ولا
     * يرفض» — when the quotes come back the system compares, and if the premium exceeds the
     * ceiling it WARNS and does not refuse. OWNER DECISION 126's whole shape.
     *
     * ⛔ THE THREE THINGS THIS MUST NOT DO, each of which was available and each of which would
     * be the system rewriting what happened:
     *
     *   - it does not REFUSE the quotation. The insurer quoted what it quoted; a capture that
     *     threw would lose a factual event and leave the office unable to record its own market.
     *   - it does not ERASE the exemption. The employee declared an expectation in good faith
     *     and the record of that declaration is the point.
     *   - it does not EDIT the exemption row either — which it could not anyway: that table is
     *     append-only by trigger, which is exactly why the alert is its own table.
     *
     * ⚠️ AND IT IS NOT SWALLOWED. Every other best-effort step in this method is wrapped,
     * because a failed audit row or a lost status transition must not undo a captured quote. An
     * alert that silently did not fire is different in kind: it is the ONLY thing that tells an
     * office its exemption no longer matches reality, and a warning nobody receives reads
     * exactly like no breach. So a failure here fails the capture, loudly.
     */
    await this.article15D.checkQuotationAgainstCeiling({
      rfqId: dto.rfqId,
      quotationId: created.id,
      quotedPremiumJod: created.premium,
    });

    return this.chainView(dto.rfqId, dto.insurerId);
  }

  async revise(
    id: string,
    dto: ReviseQuotationDto,
    actor: AuthenticatedUser,
  ): Promise<QuotationChainView> {
    const current = await this.quotations.findById(id);
    if (!current) {
      throw new NotFoundException('Quotation not found');
    }
    const { rfq, opportunityId, opportunityStatus } = await this.loadVisibleRfq(
      current.rfqId,
      actor,
      'Quotation not found',
    );

    /*
     * 🔴 MODULE 19 ITEM 13 — «The office cannot edit it». A quotation the company sent through
     * its portal is the COMPANY's statement of its price; the office revising it would put the
     * office's figures under the company's name. A change comes from the company, as a new
     * version. Refused here, on the one route that writes a revision.
     */
    if (current.source === 'INSURER_PORTAL') {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_FROM_PORTAL_NOT_EDITABLE',
          `Quotation ${id} was sent by the insurance company through its portal and cannot be edited by the office — a change is a new version from the company.`,
        ),
      );
    }

    if (!current.isCurrentVersion) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_VERSION_SUPERSEDED',
          `Quotation ${id} is version ${current.versionNumber}, which has been superseded — revise the current version of this chain instead.`,
        ),
      );
    }

    const terms = normalizeQuotationTerms(dto);
    await this.assertCoverageAndValidity(terms, rfq.insuranceLineId);

    // Clear the predecessor's flag + insert the successor as current in ONE
    // transaction (`reviseChain`): a `null` return means the conditional
    // clear matched nothing (a concurrent revise won the race) and the
    // transaction rolled back; a `P2002` means the successor insert lost the
    // race on the PARTIAL UNIQUE / `previousVersionId @unique` and the
    // transaction rolled back. Either way the chain is never left headless —
    // no repair step needed.
    let next: Quotation | null;
    try {
      next = await this.quotations.reviseChain({
        currentId: current.id,
        rfqId: current.rfqId,
        insurerId: current.insurerId,
        versionNumber: current.versionNumber + 1,
        capturedByUserId: actor.id,
        ...terms,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Quotation ${id} has already been revised — reload the chain and revise its new current version.`,
        );
      }
      throw err;
    }
    if (next === null) {
      throw new ConflictException(
        `Quotation ${id} was revised concurrently — reload and revise the new current version.`,
      );
    }

    const promoted = (await this.quotations.findById(next.id)) ?? next;
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Quotation',
      entityId: next.id,
      afterValue: quotationAuditSnapshot(promoted),
    });

    const submission = rfq.insurerSubmissions.find(
      (s) => s.insurerId === current.insurerId,
    );
    if (submission) {
      await this.advanceInsurerToQuoted(
        submission.id,
        submission.status,
        actor.id,
      );
    }
    await this.advanceOpportunityToQuotesReceived(
      opportunityId,
      opportunityStatus,
      actor.id,
    );

    /*
     * ART. 15/d/4 ON A REVISION TOO — and this was MISSING from the first version of the wiring.
     *
     * `capture` had the check and `revise` did not, which would have meant an insurer's opening
     * quote of 1,800 raising nothing (correctly) and its revised quote of 2,100 raising nothing
     * EITHER. Message 36 section 4.5 is «ولمّا ترجع العروض يقارن النظام» — when the quotes come
     * back the system compares — and a revision IS a quote coming back. The half-wired version
     * would have warned on the cheapest path and gone silent on the expensive one.
     *
     * ⚠️ `next.id` is a NEW `Quotation` row, so this is its OWN alert rather than an edit to the
     * predecessor's. That is what the `(exemptionId, quotationId)` unique index is for, and the
     * reason the alert is a table rather than a flag: a flag set once would lose the second
     * quote that also exceeded.
     */
    await this.article15D.checkQuotationAgainstCeiling({
      rfqId: current.rfqId,
      quotationId: next.id,
      quotedPremiumJod: promoted.premium,
    });

    return this.chainView(current.rfqId, current.insurerId);
  }

  /**
   * 🔴 MODULE 19 ITEM 13 — a price the company approved in its portal lands as an ordinary
   * quotation of this office, marked as the company's, and enters the comparison with no
   * retyping. Called by the gate inside the OFFICE's context; no route reaches it.
   *
   * The follow-on moves are the ones `capture` makes — the line to «مُسعَّر», the opportunity to
   * «quotes received», the art. 15/د ceiling check — because a landed quotation must be
   * indistinguishable, downstream, from one an employee typed. `onBehalfOfUserId` is the employee
   * who SENT the request: the workflow history needs a person of this office, and the audit row
   * beside it says in words that the row came from the portal.
   */
  async landFromPortal(input: {
    rfqInsurerId: string;
    gateQuotationId: string;
    quotationNumber: string;
    premium: string;
    fees: string;
    taxes: string;
    total: string;
    currency: string;
    deductible: string | null;
    limits: Record<string, unknown> | null;
    exclusions: string | null;
    conditions: string | null;
    sumsInsured: { code: string; amount: string }[] | null;
    namedPerils: string[];
    extensions: string[];
    validUntil: string;
    onBehalfOfUserId: string;
  }): Promise<{ quotationId: string }> {
    const line = await this.quotations.portalLine(input.rfqInsurerId);
    if (line === null) {
      throw new NotFoundException('RFQ submission not found');
    }
    const terms = normalizeQuotationTerms({
      premium: input.premium,
      currency: input.currency,
      deductible: input.deductible,
      limits: input.limits,
      exclusions: input.exclusions,
      conditions: input.conditions,
      sumsInsured: input.sumsInsured,
      namedPerils: input.namedPerils,
      extensions: input.extensions,
      validUntil: input.validUntil,
    });
    const { quotation, created } = await this.quotations.landFromPortal({
      rfqId: line.rfqId,
      insurerId: line.insurerId,
      gateQuotationId: input.gateQuotationId,
      quotationNumber: input.quotationNumber,
      fees: new Prisma.Decimal(input.fees),
      taxes: new Prisma.Decimal(input.taxes),
      totalPremium: new Prisma.Decimal(input.total),
      terms,
    });
    if (!created) return { quotationId: quotation.id };

    await this.safeAudit({
      userId: input.onBehalfOfUserId,
      action: 'CREATE',
      entityType: 'Quotation',
      entityId: quotation.id,
      afterValue: {
        ...quotationAuditSnapshot(quotation),
        source: 'INSURER_PORTAL',
        landedFromGateQuotationId: input.gateQuotationId,
      },
    });
    await this.advanceInsurerToQuoted(
      line.id,
      line.status,
      input.onBehalfOfUserId,
    );
    await this.advanceOpportunityToQuotesReceived(
      line.rfq.opportunityId,
      line.rfq.opportunity.status,
      input.onBehalfOfUserId,
    );
    await this.article15D.checkQuotationAgainstCeiling({
      rfqId: line.rfqId,
      quotationId: quotation.id,
      quotedPremiumJod: quotation.premium,
    });
    return { quotationId: quotation.id };
  }

  async list(
    query: ListQuotationsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<QuotationChainView[]> {
    const scopes = [query.rfqId, query.opportunityId, query.customerId].filter(
      (v) => v != null,
    );
    if (scopes.length !== 1) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_FILTER_EXACTLY_ONE',
          'Provide exactly one of rfqId, opportunityId or customerId.',
        ),
      );
    }

    if (query.rfqId) {
      await this.loadVisibleRfq(query.rfqId, actor, 'RFQ not found');
      return this.groupIntoChains(
        await this.quotations.findManyByRfqId(query.rfqId),
      );
    }
    if (query.opportunityId) {
      const opportunity = await this.opportunities.findById(
        query.opportunityId,
      );
      if (!opportunity) {
        throw new NotFoundException('Opportunity not found');
      }
      try {
        await this.assertCustomerVisible(opportunity.customerId, actor);
      } catch {
        throw new NotFoundException('Opportunity not found');
      }
      return this.groupIntoChains(
        await this.quotations.findManyByOpportunityId(query.opportunityId),
      );
    }
    await this.assertCustomerVisible(query.customerId as string, actor);
    return this.groupIntoChains(
      await this.quotations.findManyByCustomerId(query.customerId as string),
    );
  }

  /** The catalogue line id of a request the actor may see (404 otherwise). */
  async rfqLine(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<string | null> {
    const { rfq } = await this.loadVisibleRfq(rfqId, actor, 'RFQ not found');
    return rfq.insuranceLineId;
  }

  async get(id: string, actor: AuthenticatedUser): Promise<QuotationChainView> {
    const row = await this.quotations.findById(id);
    if (!row) {
      throw new NotFoundException('Quotation not found');
    }
    await this.loadVisibleRfq(row.rfqId, actor, 'Quotation not found');
    return this.chainView(row.rfqId, row.insurerId);
  }
}
