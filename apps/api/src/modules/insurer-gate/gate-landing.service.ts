import { Injectable, Logger } from '@nestjs/common';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { QuotationService } from '../quotation/quotation.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import { LETTER_BODY } from '../placement-follow-up/placement-follow-up.config';
import type { GateParties } from '../../repositories/insurer-gate.repository';

/**
 * MODULE 19, PART 1 — WHAT CROSSES FROM THE GATE INTO THE OFFICE'S OWN RECORDS.
 *
 * 🔴 A COMPANY NEVER WRITES AN OFFICE'S TABLE. When a company approves a price, opens the formal
 * application or answers it, the company's request writes the GATE row and stops. The office's
 * own row — a `Quotation`, an `InsuranceApplication`, a response — is written here, INSIDE THE
 * OFFICE'S CONTEXT (`runAs(officeOrganizationId)`), reading the gate row as the party the office
 * is. So every office table keeps the one policy it always had, and nothing a company's session
 * can reach was widened.
 *
 * ⚠️ EVERY STEP IS IDEMPOTENT AND IS RUN TWICE BY DESIGN: once straight after the company's act,
 * and again whenever the office reads a request. If the first run fails — the api restarts
 * between the company's commit and the landing — the second finds the gate row still unstamped
 * and lands it. A landing is keyed on a unique column each time, so twice is once.
 */
@Injectable()
export class GateLandingService {
  private readonly logger = new Logger(GateLandingService.name);

  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly orgContext: OrgContextService,
    private readonly quotations: QuotationService,
    private readonly workflow: WorkflowTransitionService,
  ) {}

  /**
   * What part 2 lands: a policy, the answer to a change, a renewal notice. It is written with the policy,
   * the invoice and the endorsement, whose modules read this one, so it registers here instead of being
   * imported (`gate-policy.module.ts`).
   */
  private readonly further: ((
    officeOrganizationId: string,
  ) => Promise<void>)[] = [];

  alsoLand(step: (officeOrganizationId: string) => Promise<void>): void {
    this.further.push(step);
  }

  /** Everything pending for one office. Safe to call from either side's request. */
  async land(officeOrganizationId: string): Promise<void> {
    try {
      await this.orgContext.runAs(officeOrganizationId, async () => {
        await this.expireDue();
        await this.landQuotations(officeOrganizationId);
        await this.landApplications(officeOrganizationId);
        for (const step of this.further) await step(officeOrganizationId);
      });
    } catch (err) {
      // Never the caller's failure: the gate row is committed and the next read lands it.
      this.logger.warn(
        `Landing for office ${officeOrganizationId} did not complete and will be retried on the next read: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Item 15 — a quotation whose validity has passed reads «انتهت صلاحية العرض» on both sides.
   * Derived on read and recorded as a SYSTEM move, so the history shows when it was noticed.
   */
  async expireDue(): Promise<void> {
    const now = new Date();
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    for (const parties of await this.gate.dueToExpire(today)) {
      await this.gate.transaction((tx) =>
        this.gate.move(tx, parties, {
          from: ['QUOTATION_SENT'],
          to: 'EXPIRED',
          side: 'SYSTEM',
          actorUserId: null,
          actorName: null,
        }),
      );
    }
  }

  private async landQuotations(officeOrganizationId: string): Promise<void> {
    for (const q of await this.gate.unlandedQuotations(officeOrganizationId)) {
      const landed = await this.quotations.landFromPortal({
        rfqInsurerId: q.gateRequest.rfqInsurerId,
        gateQuotationId: q.id,
        quotationNumber: q.quotationNumber,
        premium: q.premium.toString(),
        fees: q.fees.toString(),
        taxes: q.taxes.toString(),
        total: q.total.toString(),
        currency: q.currency,
        deductible: q.deductible?.toString() ?? null,
        limits: (q.limits as Record<string, unknown> | null) ?? null,
        exclusions: q.exclusions,
        conditions: q.conditions,
        sumsInsured:
          (q.sumsInsured as { code: string; amount: string }[] | null) ?? null,
        namedPerils: q.namedPerils,
        extensions: q.extensions,
        validUntil: q.validUntil.toISOString().slice(0, 10),
        onBehalfOfUserId: q.gateRequest.sentByUserId,
      });
      await this.gate.stampQuotationLanded(q.id, landed.quotationId);
    }
  }

  /**
   * Item 17 — «opening it there records the date of receipt that starts the 14 working days», and
   * «a written refusal in the portal is a written refusal». The office's application row is
   * written with the day the company OPENED it; its answer lands beside it, marked as the portal's.
   */
  private async landApplications(officeOrganizationId: string): Promise<void> {
    const { opened, responses } =
      await this.gate.unlandedApplications(officeOrganizationId);
    for (const { id } of opened) {
      const application = await this.gate.findApplication(id);
      if (application === null || application.openedAt === null) continue;
      const officeQuotationId = application.gateQuotation.officeQuotationId;
      if (officeQuotationId === null) continue; // its quotation lands first, next pass
      let office = await this.gate.officeApplicationByGate(id);
      if (office === null) {
        const quotation = await this.gate.officeQuotation(officeQuotationId);
        if (quotation === null) continue;
        const openedOn = application.openedAt;
        const receivedByInsurerOn = new Date(
          Date.UTC(
            openedOn.getUTCFullYear(),
            openedOn.getUTCMonth(),
            openedOn.getUTCDate(),
          ),
        );
        // One application a quotation: the one the office had recorded by hand is this one.
        const byHand = await this.gate.officeApplicationByQuotation(
          quotation.id,
        );
        office =
          byHand === null
            ? await this.gate.createOfficeApplication({
                quotationId: quotation.id,
                insurerId: quotation.insurerId,
                opportunityId: quotation.rfq.opportunityId,
                applicationReference: application.applicationReference,
                receivedByInsurerOn,
                gateApplicationId: id,
              })
            : await this.gate.adoptOfficeApplication(
                byHand.id,
                id,
                receivedByInsurerOn,
              );
      }
      await this.gate.stampApplicationLanded(id, office.id);
    }
    for (const response of responses) {
      const officeApplicationId =
        response.gateApplication.officeApplicationId ??
        (await this.gate.officeApplicationByGate(response.gateApplication.id))
          ?.id ??
        null;
      if (officeApplicationId === null) continue;
      const at = response.respondedAt;
      const office = await this.gate.createOfficeResponse({
        applicationId: officeApplicationId,
        kind: response.kind,
        respondedOn: new Date(
          Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
        ),
        note: response.note,
      });
      await this.gate.stampResponseLanded(response.id, office.id);
    }
  }

  /**
   * The office's own line follows the company's first look and its decline. Best-effort: the
   * line's state is a convenience for the office's list, and the gate request is the record.
   */
  async mirrorOnOfficeLine(
    parties: GateParties,
    to: 'VIEWED' | 'DECLINED',
    declineNote?: string,
  ): Promise<void> {
    try {
      await this.orgContext.runAs(parties.officeOrganizationId, () =>
        this.workflow.transition({
          entityType: 'RFQInsurer',
          entityId: parties.rfqInsurerId,
          toStatus: to,
          actorUserId: parties.sentByUserId,
          data:
            to === 'DECLINED'
              ? { respondedAt: new Date(), declineNote: declineNote ?? null }
              : {},
        }),
      );
    } catch (err) {
      this.logger.warn(
        `Office line ${parties.rfqInsurerId} did not follow the gate to ${to}: ${(err as Error).message}`,
      );
    }
  }

  /**
   * 🔴 ITEM 16 — «AFTER THE CUSTOMER AGREES, AND NOT WHEN THE EMPLOYEE PICKS» (decision 212/ب).
   * The one condition is the customer's recorded ACCEPT; a recommendation alone moves nothing.
   * The chosen company receives the acceptance text and every other company that QUOTED receives
   * the apology text, byte for byte as `LETTER_BODY` holds them.
   *
   * ⛔ «Not selected» names no winner and no price: the apology text is the whole message, and
   * each company's row is its own — nothing on it refers to another company's.
   *
   * A company that had not quoted is not thanked for a quotation it never sent: its request is
   * closed as «أُلغي الطلب» with no letter.
   */
  async announceChoice(
    opportunityId: string,
    actor: { id: string; name: string | null },
  ): Promise<void> {
    const chosen = await this.gate.acceptedChoice(opportunityId);
    if (chosen === null) return;
    for (const request of await this.gate.gateRequestsOfRfq(chosen.rfqId)) {
      const isChosen = request.rfqInsurer.insurerId === chosen.insurerId;
      const quoted = request._count.quotations > 0;
      await this.gate.transaction(async (tx) => {
        if (isChosen) {
          await this.gate.move(tx, request, {
            from: ['QUOTATION_SENT', 'EXPIRED'],
            to: 'SELECTED',
            side: 'OFFICE',
            actorUserId: actor.id,
            actorName: actor.name,
            message: LETTER_BODY.ACCEPTANCE,
          });
        } else if (quoted) {
          await this.gate.move(tx, request, {
            from: ['QUOTATION_SENT', 'EXPIRED'],
            to: 'NOT_SELECTED',
            side: 'OFFICE',
            actorUserId: actor.id,
            actorName: actor.name,
            message: LETTER_BODY.APOLOGY,
          });
        } else {
          await this.gate.move(tx, request, {
            from: [
              'NEW',
              'UNDER_REVIEW',
              'INFORMATION_REQUIRED',
              'UNDERWRITING',
              'QUOTATION_PREPARED',
            ],
            to: 'CANCELLED',
            side: 'OFFICE',
            actorUserId: actor.id,
            actorName: actor.name,
          });
        }
      });
    }
  }
}
