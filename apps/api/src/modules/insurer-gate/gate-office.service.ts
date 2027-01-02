import {
  officeEvents,
  officeState,
  officeStateChangedAt,
} from './gate-office-view';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RfqPackageService } from '../rfq/rfq-package.service';
import { RfqService } from '../rfq/rfq.service';
import { GateDocumentService, type GatePaper } from './gate-document.service';
import { GateLandingService } from './gate-landing.service';
import {
  CAN_ASK_WHILE_ISSUING,
  GATE_STATE_LABEL_AR,
  type GateFormBox,
  type GateInformationItem,
} from './insurer-gate.config';

export type GateRoute = 'PORTAL' | 'DOWNLOAD';

/**
 * MODULE 19, PART 1 — THE OFFICE'S SIDE OF THE GATE.
 *
 * Nothing here is a new kind of act. Sending through the portal IS module 6's send — the same
 * consent check, the same transfer row in the same transaction — with a new channel and one more
 * row written with it. Answering the company's question is data leaving again, so it passes the
 * same consent check and writes its own transfer row.
 */
@Injectable()
export class GateOfficeService {
  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly rfqs: RfqService,
    private readonly packages: RfqPackageService,
    private readonly landing: GateLandingService,
    private readonly users: UserRepository,
    private readonly organizations: OrganizationRepository,
    private readonly audit: AuditService,
    private readonly documents: GateDocumentService,
  ) {}

  private async nameOf(actor: AuthenticatedUser): Promise<string> {
    return (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
  }

  /**
   * Item 8 — «The office sees which route each company has before sending». A company LINKED to a
   * portal organization receives through the portal; one the office registered locally keeps the
   * download route. Read for every line of the request, sent or not.
   */
  async routes(rfqId: string, actor: AuthenticatedUser) {
    await this.rfqs.get(rfqId, actor);
    await this.landing.land(actor.organizationId);
    const lines = await this.gate.routesForRfq(rfqId);
    return lines.map((line) => {
      /*
       * 🔴 AN OPEN REQUEST KEEPS THE ROUTE IT WAS SENT BY. The link on the insurer's file can be
       * made or removed after a line went out; a line already sent answers from how it WAS sent,
       * never from the link as it stands today — otherwise linking a company would repaint a file
       * the employee handed over himself as «through the portal», and unlinking would hide a
       * request the company is still reading. Only an UNSENT line reads the link.
       */
      const route: GateRoute =
        line.sendChannel !== null
          ? line.sendChannel === 'PORTAL'
            ? 'PORTAL'
            : 'DOWNLOAD'
          : line.insurer.insuranceCompanyId === null
            ? 'DOWNLOAD'
            : 'PORTAL';
      return {
        rfqInsurerId: line.id,
        insurerId: line.insurerId,
        route,
        sentThrough: line.sendChannel,
        gate:
          line.gateRequest === null
            ? null
            : {
                // Decision 222/1 — never «العرض جاهز» for the office.
                state: officeState(line.gateRequest.state),
                stateLabelAr:
                  GATE_STATE_LABEL_AR[officeState(line.gateRequest.state)],
                needsAttention: line.gateRequest.officeAttentionAt !== null,
              },
      };
    });
  }

  /**
   * 🔴 ITEM 10 — «SENDING THROUGH THE PORTAL IS THE SEND OF MODULE 6: same consent check, same
   * transfer row, new channel value». It is `markInsurerSent` with one more write inside its
   * transaction — the gate row — so the line becomes «أُرسل», the transfer row is written and the
   * company can read the request, or none of the three happens.
   *
   * ⛔ ONLY A LINKED COMPANY. A company an office registered locally has no portal organization
   * and nobody to read the request; it keeps the download route and this refuses.
   */
  async sendThroughPortal(rfqInsurerId: string, actor: AuthenticatedUser) {
    // Visibility and consent first — the same order and the same refusal as the send.
    await this.rfqs.requireDisclosureConsent(rfqInsurerId, actor);
    const line = await this.gate.lineForPortal(rfqInsurerId);
    if (line === null) throw new NotFoundException('RFQ submission not found');
    const companyOrganizationId = line.insurer.insuranceCompanyId;
    if (companyOrganizationId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_COMPANY_NOT_ON_THE_PORTAL',
          'This insurance company is registered by the office only and has no portal account, so the request cannot be sent through the portal — download the package and send it yourself.',
        ),
      );
    }
    // Suspended after the request was written: nobody there could open it (decision 168/3).
    if (
      line.insurer.insuranceCompany &&
      line.insurer.insuranceCompany.status !== 'ACTIVE'
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_COMPANY_IS_SUSPENDED',
          'This registered insurance company is suspended on the platform, so no new request can be sent to it. Its earlier policies and claims are unaffected.',
        ),
      );
    }
    if (line.gateRequest !== null) {
      throw new ConflictException(
        refusal(
          'GATE_REQUEST_ALREADY_SENT',
          'This request has already been sent to this company through the portal.',
        ),
      );
    }
    // What is of the top grade never goes this way: it is handed over in the file, with its reason.
    const sent = await this.packages.sentBoxes(rfqInsurerId, actor);
    if (sent.signedPaper)
      throw new ConflictException(
        refusal(
          'GATE_TAKES_NO_SIGNED_PAPER',
          'This application is a signed paper, and the portal carries answers and not papers: download it and hand it over.',
        ),
      );
    const boxes: GateFormBox[] = sent.boxes;
    const [office, senderName, catalogueLine] = await Promise.all([
      this.organizations.findById(actor.organizationId),
      this.nameOf(actor),
      this.gate.catalogueLine(line.rfq.insuranceLineId),
    ]);
    await this.rfqs.markInsurerSent(rfqInsurerId, actor, {
      channel: 'PORTAL',
      sentBoxLabels: boxes.map((b) => b.label),
      filledFormId: sent.applicationId,
      alsoInTransaction: async (tx, { sentAt }) => {
        const parties = await this.gate.createRequest(tx, {
          officeOrganizationId: actor.organizationId,
          companyOrganizationId,
          rfqInsurerId,
          requestNumber: line.rfq.requestNumber,
          officeNameAr: office?.legalNameAr ?? null,
          officeNameEn: office?.legalName ?? null,
          customerName: line.rfq.opportunity.customer.legalName,
          insuranceLineCode: catalogueLine?.code ?? null,
          insuranceLineNameAr: catalogueLine?.nameAr ?? null,
          insuranceLineNameEn: catalogueLine?.nameEn ?? line.rfq.insuranceLine,
          formTitle: sent.title,
          formBoxes: boxes as unknown as Prisma.InputJsonValue,
          sentAt,
          sentByUserId: actor.id,
          sentByName: senderName,
        });
        await tx.gateRequestEvent.create({
          data: {
            officeOrganizationId: parties.officeOrganizationId,
            companyOrganizationId: parties.companyOrganizationId,
            gateRequestId: parties.id,
            fromState: null,
            toState: 'NEW',
            actorSide: 'OFFICE',
            actorUserId: actor.id,
            actorName: senderName,
            occurredAt: sentAt,
          },
        });
      },
    });
    return this.view(rfqInsurerId, actor);
  }

  /** The request as the office sees it. Opening it clears the sender's notice. */
  async view(rfqInsurerId: string, actor: AuthenticatedUser) {
    await this.rfqs.findVisibleSubmission(rfqInsurerId, actor);
    await this.landing.land(actor.organizationId);
    const parties = await this.gate.partiesByLine(rfqInsurerId);
    if (parties === null) return null;
    if (parties.sentByUserId === actor.id) {
      await this.gate.clearAttention(parties.id);
    }
    const detail = await this.gate.officeDetail(
      rfqInsurerId,
      actor.organizationId,
    );
    if (detail === null) return null;
    // 🔴 DECISION 222 RULING 1 — the state, the events and the change time are the office's
    // view of them: a price waiting for the company's approval is «قيد الاكتتاب», leaves no
    // event, and does not move the time. See `gate-office-view.ts`.
    const state = officeState(detail.state);
    return {
      ...detail,
      state,
      stateChangedAt: officeStateChangedAt(detail.events, detail.sentAt),
      stateLabelAr: GATE_STATE_LABEL_AR[state],
      events: officeEvents(detail.events).map((e) => ({
        ...e,
        toStateLabelAr: GATE_STATE_LABEL_AR[e.toState],
      })),
    };
  }

  /**
   * 🔴 ITEM 12 — THE ANSWER TO «INFORMATION REQUIRED» IS DATA LEAVING, SO IT PASSES THE CONSENT
   * CHECK AGAIN. «Consent withdrawn stops any new data from leaving; what was already sent stays
   * recorded» — the request and its first transfer row are untouched by a refusal here, and the
   * answer simply does not go. An answer that does go writes its own transfer row with the
   * labels answered, never the values.
   *
   * Part 2, item 9 — a paper the company named goes the same way: the same consent, the same transfer row,
   * which names it, and the same refusal when the consent is withdrawn.
   */
  async answerInformation(
    informationRequestId: string,
    input: {
      answers: { label: string; value: string }[];
      papers: { label: string; paperId: string; isMedical: boolean }[];
      note: string | null;
    },
    actor: AuthenticatedUser,
  ) {
    const asked = await this.gate.findInformationRequest(informationRequestId);
    if (asked === null) throw new NotFoundException('Request not found');
    const parties = await this.gate.parties(asked.gateRequestId);
    if (
      parties === null ||
      parties.officeOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Request not found');
    }
    const { submission, customerId, consentRecordId } =
      await this.rfqs.requireDisclosureConsent(parties.rfqInsurerId, actor);
    if (asked.answeredAt !== null) {
      throw new ConflictException(
        refusal(
          'GATE_INFORMATION_ALREADY_ANSWERED',
          'This information request has already been answered.',
        ),
      );
    }
    const items = asked.items as unknown as GateInformationItem[];
    const wanted = new Set(items.map((i) => i.label));
    const wantedPapers = new Set(
      items.filter((i) => i.kind === 'DOCUMENT').map((i) => i.label),
    );
    const answers = input.answers
      .map((a) => ({ label: a.label.trim(), value: a.value.trim() }))
      .filter((a) => a.value !== '');
    const papers = input.papers.map((p) => ({ ...p, label: p.label.trim() }));
    const stray =
      answers.some((a) => !wanted.has(a.label)) ||
      papers.some((p) => !wantedPapers.has(p.label));
    if (answers.length + papers.length === 0 || stray) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_INFORMATION_ANSWER_DOES_NOT_MATCH',
          'Answer at least one of the items the company asked for, and only those items.',
        ),
      );
    }
    const name = await this.nameOf(actor);
    const ready: { label: string; isMedical: boolean; paper: GatePaper }[] = [];
    for (const { label, isMedical, paperId } of papers) {
      const paper = await this.documents.ready(paperId, actor);
      ready.push({ label, isMedical, paper });
    }
    const leaving = [
      ...new Set([...answers, ...papers].map((entry) => entry.label)),
    ];
    await this.gate.transaction(async (tx) => {
      const { count } = await this.gate.answerInformationRequest(
        tx,
        informationRequestId,
        {
          answeredByUserId: actor.id,
          answeredByName: name,
          answerBoxes: answers,
          answerNote: input.note,
        },
      );
      if (count === 0) {
        throw new ConflictException(
          refusal(
            'GATE_INFORMATION_ALREADY_ANSWERED',
            'This information request has already been answered.',
          ),
        );
      }
      for (const { label, isMedical, paper } of ready) {
        await this.documents.send(
          tx,
          parties,
          paper,
          {
            purpose: 'REQUESTED_PAPER',
            label,
            isMedical,
            gateInformationRequestId: informationRequestId,
          },
          { side: 'OFFICE', id: actor.id, name },
        );
      }
      await tx.dataTransferRecord.create({
        data: {
          rfqInsurerId: parties.rfqInsurerId,
          insurerId: submission.insurerId,
          customerId,
          purpose: 'SHARING_WITH_INSURER',
          consentRecordId,
          kind: 'INFORMATION_ANSWER',
          // What a company asks for before pricing is a description of the risk. The CATEGORY
          // is the coarse word the register is filtered by; the labels beside it are the record.
          dataCategories: [
            'RISK_DESCRIPTION',
            ...(papers.some((p) => p.isMedical) ? ['HEALTH'] : []),
          ],
          sentBoxLabels: leaving,
          channel: 'PORTAL',
          sentByUserId: actor.id,
          sentAt: new Date(),
        },
      });
      const by = {
        side: 'OFFICE',
        actorUserId: actor.id,
        actorName: name,
      } as const;
      const back = await this.gate.move(tx, parties, {
        ...by,
        from: ['INFORMATION_REQUIRED'],
        to: 'UNDER_REVIEW',
      });
      // Asked after the customer's choice, the question had not moved the request, and nor does the answer.
      if (back === null) {
        await this.gate.note(tx, parties, {
          ...by,
          state: parties.state,
          reason: 'INFORMATION_ANSWERED',
        });
      }
    });
    await this.documents.letGo(
      papers.map((p) => p.paperId),
      actor,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateInformationRequest',
      entityId: informationRequestId,
      afterValue: {
        answeredLabels: answers.map((a) => a.label),
        paperCount: papers.length,
        medicalPaperCount: papers.filter((p) => p.isMedical).length,
      },
    });
    return this.view(parties.rfqInsurerId, actor);
  }

  /**
   * Item 17 — «The formal application reaches the chosen company through the portal». Only for the
   * company the customer's choice went to. No office application row is written here: that row's
   * receipt date is the day the company OPENS the application, and it is written then.
   */
  async sendApplication(
    rfqInsurerId: string,
    input: {
      applicationReference: string | null;
      requestedStart: string;
      requestedEnd: string;
    },
    actor: AuthenticatedUser,
  ) {
    await this.rfqs.findVisibleSubmission(rfqInsurerId, actor);
    await this.landing.land(actor.organizationId);
    // The choice is announced when the customer's decision is recorded; repeating it here costs
    // nothing (every move is conditional on its `from`) and covers a decision recorded before
    // the request reached the portal's «sent» state.
    const line = await this.gate.lineForPortal(rfqInsurerId);
    if (line !== null) {
      await this.announceChoice(line.rfq.opportunity.id, actor);
    }
    const parties = await this.gate.partiesByLine(rfqInsurerId);
    if (parties === null) throw new NotFoundException('Request not found');
    const day = (text: string) =>
      new Date(`${text.slice(0, 10)}T00:00:00.000Z`);
    const requestedStart = day(input.requestedStart);
    const requestedEnd = day(input.requestedEnd);
    if (requestedEnd <= requestedStart) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_PERIOD_ENDS_BEFORE_IT_STARTS',
          'The last day of the period comes after its first.',
        ),
      );
    }
    if (!CAN_ASK_WHILE_ISSUING.includes(parties.state)) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_APPLICATION_NEEDS_THE_CUSTOMERS_CHOICE',
          'The formal application goes only to the company whose quotation the customer accepted.',
        ),
      );
    }
    const quotation = await this.gate.latestQuotation(parties.id);
    if (quotation === null || quotation.officeQuotationId === null) {
      throw new NotFoundException('Quotation not found');
    }
    // ⚠️ One written down by hand does not count: the company never received it through the portal, and
    // the policy is not issued without it. When the company opens this one, it becomes the same record.
    if ((await this.gate.applicationForRequest(parties.id)) !== null) {
      throw new ConflictException(
        refusal(
          'GATE_APPLICATION_ALREADY_SENT',
          'An insurance application is already recorded for this quotation.',
        ),
      );
    }
    const name = await this.nameOf(actor);
    const created = await this.gate.transaction(async (tx) => {
      const row = await this.gate.createApplication(tx, parties, {
        gateQuotationId: quotation.id,
        applicationReference: input.applicationReference,
        requestedStart,
        requestedEnd,
        sentByUserId: actor.id,
        sentByName: name,
      });
      await this.gate.note(tx, parties, {
        state: parties.state,
        side: 'OFFICE',
        actorUserId: actor.id,
        actorName: name,
        reason: 'APPLICATION_SENT',
      });
      return row;
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'GateApplication',
      entityId: created.id,
      afterValue: { rfqInsurerId, gateQuotationId: quotation.id },
    });
    return this.view(rfqInsurerId, actor);
  }

  /** Called when the customer's decision is recorded; also safe on any later read. */
  async announceChoice(opportunityId: string, actor: AuthenticatedUser) {
    await this.landing.announceChoice(opportunityId, {
      id: actor.id,
      name: await this.nameOf(actor),
    });
  }

  /** Item 10 — what came back for the employee who sent the request (decision 212/أ). */
  async attention(actor: AuthenticatedUser) {
    await this.landing.land(actor.organizationId);
    const rows = await this.gate.attentionForSender(
      actor.organizationId,
      actor.id,
    );
    return rows.map((r) => ({
      rfqId: r.rfqInsurer.rfqId,
      rfqInsurerId: r.rfqInsurerId,
      requestNumber: r.requestNumber,
      state: officeState(r.state),
      stateLabelAr: GATE_STATE_LABEL_AR[officeState(r.state)],
      since: r.officeAttentionAt,
    }));
  }
}
