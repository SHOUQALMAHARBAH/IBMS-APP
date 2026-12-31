import { Injectable, Logger } from '@nestjs/common';
import {
  MandateRepository,
  type MandateLinkRow,
} from '../../repositories/mandate.repository';
import { AuditService } from '../audit/audit.service';
import { ComplaintMechanismService } from '../customer-service/complaint-mechanism.service';
import { CustomerLinkGate } from './customer-link.gate';
import { canBeWithdrawn, mandateState } from './mandate.config';
import { MandateLinkService } from './mandate-link.service';

interface OpenLink {
  link: MandateLinkRow;
  officeName: string;
  /** The office's system account: what the customer did is no employee's act. */
  systemUserId: string;
}

/**
 * PART 2 — the customer's own page, the first one a person outside the office opens.
 *
 * What the link must be is `CustomerLinkGate`'s.
 * Before the digits are right the page is told the office's name and nothing else.
 */
@Injectable()
export class CustomerPageService {
  private readonly logger = new Logger(CustomerPageService.name);

  constructor(
    private readonly rows: MandateRepository,
    private readonly links: MandateLinkService,
    private readonly gate: CustomerLinkGate,
    private readonly audit: AuditService,
    private readonly complaints: ComplaintMechanismService,
  ) {}

  private inOffice<T>(
    token: string,
    work: (open: OpenLink) => Promise<T>,
  ): Promise<T> {
    return this.gate.inOffice(
      token,
      this.rows,
      usable,
      ({ link, systemUserId }) =>
        work({ link, officeName: link.mandate.officeNameShown, systemUserId }),
    );
  }

  /** Before the digits: whose page this is, and nothing about the customer. */
  open(token: string) {
    return this.inOffice(token, ({ officeName }) =>
      Promise.resolve({ officeName }),
    );
  }

  view(token: string, digits: string) {
    return this.inOffice(token, async (open) => {
      await this.prove(open, digits);
      const { mandate, purpose } = open.link;
      return {
        purpose,
        officeName: open.officeName,
        customerName: mandate.customerNameShown,
        kind: mandate.kind,
        text: mandate.textShown,
        lines: mandate.lines.map((line) => line.nameShown),
        startsOn: mandate.startsOn.toISOString().slice(0, 10),
        endsOn: mandate.endsOn?.toISOString().slice(0, 10) ?? null,
        complaints: await this.mechanism(mandate.organizationId),
      };
    });
  }

  /**
   * MODULE 12 item 3 — how he may complain (art. 15/س), the same words as the acknowledgement and
   * the printed page. ⛔ Never in the way of his answer: a fault here leaves the rest of the page.
   */
  private async mechanism(organizationId: string) {
    try {
      return (await this.complaints.texts(organizationId)).ar;
    } catch (error) {
      this.logger.error(
        `The complaints mechanism was not read for the customer's page: ${(error as Error).message}`,
      );
      return null;
    }
  }

  answer(token: string, digits: string, answer: 'AGREE' | 'DISAGREE') {
    return this.inOffice(token, async (open) => {
      if (open.link.purpose !== 'CONFIRM') throw this.gate.notUsable();
      await this.prove(open, digits);
      const agreed = answer === 'AGREE';
      await this.act(
        open,
        agreed ? 'CONFIRMED_BY_CUSTOMER' : 'DECLINED_BY_CUSTOMER',
      );
      return {
        answered: answer,
        officeName: open.officeName,
        ...(agreed ? await this.sendWithdrawalLink(open) : {}),
      };
    });
  }

  withdraw(token: string, digits: string) {
    return this.inOffice(token, async (open) => {
      if (open.link.purpose !== 'WITHDRAW') throw this.gate.notUsable();
      await this.prove(open, digits);
      await this.act(open, 'WITHDRAWN_BY_CUSTOMER');
      return {
        withdrawn: true,
        officeName: open.officeName,
        // He may have given more than one: what is still in force is said, never left to be assumed.
        stillInForce: await this.linesStillInForce(open),
      };
    });
  }

  private async linesStillInForce(open: OpenLink): Promise<string[]> {
    const { mandate } = open.link;
    const now = new Date();
    const others = (await this.rows.forCustomer(mandate.customer.id)).filter(
      (other) =>
        other.id !== open.link.mandateId &&
        mandateState(other, now) === 'IN_FORCE',
    );
    return [
      ...new Set(others.flatMap((o) => o.lines.map((line) => line.nameShown))),
    ];
  }

  private async act(
    open: OpenLink,
    kind:
      | 'CONFIRMED_BY_CUSTOMER'
      | 'DECLINED_BY_CUSTOMER'
      | 'WITHDRAWN_BY_CUSTOMER',
  ): Promise<void> {
    const { link } = open;
    const written = await this.rows.customerActs(link.id, link.mandateId, kind);
    if (!written) throw this.gate.notUsable();
    try {
      await this.audit.record({
        userId: open.systemUserId,
        action: 'UPDATE',
        entityType: 'Mandate',
        entityId: link.mandateId,
        afterValue: {
          event: kind,
          by: 'CUSTOMER',
          textVersion: link.mandate.textVersion.versionNumber,
        },
      });
    } catch (error) {
      this.logger.error(
        `Audit row for mandate ${link.mandateId} failed after the customer's act was saved: ${(error as Error).message}`,
      );
    }
  }

  /** He can take it back at any time, so the way to do it reaches him with his agreement. */
  private async sendWithdrawalLink(open: OpenLink) {
    try {
      const link = await this.links.prepare('WITHDRAW', null);
      const row = await this.rows.createLink(open.link.mandateId, link.row);
      const { outcome } = await this.links.send({
        mandateId: open.link.mandateId,
        linkId: row.id,
        link,
        customer: open.link.mandate.customer,
        customerName: open.link.mandate.customerNameShown,
        officeName: open.officeName,
        actorUserId: open.systemUserId,
      });
      return { withdrawalLinkSent: outcome === 'SENT' };
    } catch (error) {
      this.logger.error(
        `Withdrawal link for mandate ${open.link.mandateId} was not sent: ${(error as Error).message}`,
      );
      return { withdrawalLinkSent: false };
    }
  }

  private prove(open: OpenLink, digits: string): Promise<void> {
    const { link, systemUserId } = open;
    return this.gate.prove({
      store: this.rows,
      linkId: link.id,
      customer: link.mandate.customer,
      digits,
      systemUserId,
      onClosed: () =>
        this.audit.record({
          userId: systemUserId,
          action: 'UPDATE',
          entityType: 'MandateLink',
          entityId: link.id,
          afterValue: { closed: 'WRONG_ATTEMPTS', mandateId: link.mandateId },
        }),
    });
  }
}

/** Open, in time, and still asking for something the customer can answer. */
function usable(link: MandateLinkRow, now: Date): boolean {
  if (link.closedAt !== null) return false;
  if (link.expiresAt !== null && link.expiresAt <= now) return false;
  const state = mandateState(link.mandate, now);
  return link.purpose === 'CONFIRM'
    ? state === 'AWAITING_CUSTOMER'
    : canBeWithdrawn(state);
}
