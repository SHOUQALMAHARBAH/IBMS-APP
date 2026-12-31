import {
  HttpStatus,
  Injectable,
  Logger,
  UnprocessableEntityException,
  HttpException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../../common/org-context/per-organization.runner';
import {
  MandateRepository,
  type MandateLinkRow,
} from '../../repositories/mandate.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../auth/services/token.service';
import { ComplaintMechanismService } from '../customer-service/complaint-mechanism.service';
import { organizationMayBeEntered } from '../provider/organization-standing.config';
import { EncryptionService } from '../security/encryption.service';
import { identityFieldOf, identityTail, sameTail } from './customer-identity';
import {
  MAX_WRONG_ATTEMPTS,
  canBeWithdrawn,
  mandateState,
} from './mandate.config';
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
 *  - The office comes from the token, by its hash, and from nothing else. Everything after that one
 *    read runs inside that office, so a token of one office reaches no row of another.
 *  - A token that is unknown, expired, used, closed or replaced gets ONE answer. It never says which,
 *    and never whether a customer exists.
 *  - Before the digits are right the page is told the office's name and nothing else.
 */
@Injectable()
export class CustomerPageService {
  private readonly logger = new Logger(CustomerPageService.name);

  constructor(
    private readonly rows: MandateRepository,
    private readonly links: MandateLinkService,
    private readonly tokens: TokenService,
    private readonly encryption: EncryptionService,
    private readonly organizations: OrganizationRepository,
    private readonly users: UserRepository,
    private readonly orgContext: OrgContextService,
    private readonly audit: AuditService,
    private readonly complaints: ComplaintMechanismService,
  ) {}

  private notUsable(): HttpException {
    return new HttpException(
      refusal(
        'CUSTOMER_LINK_NOT_USABLE',
        'This link no longer works. Ask the office for a new one.',
      ),
      HttpStatus.GONE,
    );
  }

  private async inOffice<T>(
    token: string,
    work: (open: OpenLink) => Promise<T>,
  ): Promise<T> {
    const hash = this.tokens.hash(token);
    const found = await this.orgContext.runUnscoped('customer-link', () =>
      this.rows.findOfficeOfToken(hash),
    );
    if (found === null) throw this.notUsable();
    return this.orgContext.runAs(found.organizationId, async () => {
      const office = await this.organizations.findById(found.organizationId);
      const link = await this.rows.findLink(found.id);
      if (
        office === null ||
        !organizationMayBeEntered(office.status) ||
        link === null ||
        !usable(link, new Date())
      ) {
        throw this.notUsable();
      }
      const system = await this.users.findByEmailInOrganization(
        found.organizationId,
        SYSTEM_ACCOUNT_EMAIL,
      );
      if (system === null) {
        this.logger.error(
          `Organization ${found.organizationId} has no system account, so a customer's act cannot be recorded.`,
        );
        throw this.notUsable();
      }
      return work({
        link,
        officeName: link.mandate.officeNameShown,
        systemUserId: system.id,
      });
    });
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
      if (open.link.purpose !== 'CONFIRM') throw this.notUsable();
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
      if (open.link.purpose !== 'WITHDRAW') throw this.notUsable();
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
    if (!written) throw this.notUsable();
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

  /** ITEM 7 — four characters, five attempts, and the office is told when they run out. */
  private async prove(open: OpenLink, digits: string): Promise<void> {
    const { link, systemUserId } = open;
    if (!(await this.rows.spendAttempt(link.id, MAX_WRONG_ATTEMPTS))) {
      throw this.notUsable();
    }
    let tail: string | null;
    try {
      tail = await this.tailOf(link, systemUserId);
    } catch (error) {
      // A fault of ours is not a wrong answer of his.
      await this.rows.returnAttempt(link.id);
      throw error;
    }
    if (tail !== null && sameTail(digits, tail)) {
      await this.rows.returnAttempt(link.id);
      return;
    }
    const { closedNow, left } = await this.rows.wrongAttempt(
      link.id,
      MAX_WRONG_ATTEMPTS,
    );
    if (closedNow) {
      await this.audit.record({
        userId: systemUserId,
        action: 'UPDATE',
        entityType: 'MandateLink',
        entityId: link.id,
        afterValue: { closed: 'WRONG_ATTEMPTS', mandateId: link.mandateId },
      });
    }
    if (left === 0) throw this.notUsable();
    throw new UnprocessableEntityException(
      refusal(
        'CUSTOMER_LINK_DIGITS_WRONG',
        'These are not the last four characters of the number registered at the office.',
        { العدد: left },
      ),
    );
  }

  private async tailOf(
    link: MandateLinkRow,
    systemUserId: string,
  ): Promise<string | null> {
    const { customer } = link.mandate;
    const field = identityFieldOf(customer);
    if (field === null) return null;
    if (field.kind === 'PLAIN') return identityTail(field.value);
    return identityTail(
      await this.encryption.decrypt('pii', field.value, {
        userId: systemUserId,
        entityType: 'Customer',
        entityId: customer.id,
        field: field.field,
      }),
    );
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
