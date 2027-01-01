import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Organization } from '@ibms/db';
import type { Request } from 'express';
import { refusal } from '../../common/domain-refusal-codes';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../../common/org-context/per-organization.runner';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { TokenService } from '../auth/services/token.service';
import { organizationMayBeEntered } from '../provider/organization-standing.config';
import { EncryptionService } from '../security/encryption.service';
import { identityFieldOf, identityTail, sameTail } from './customer-identity';
import { MAX_WRONG_ATTEMPTS } from './mandate.config';

/** Where one kind of link is kept: a mandate's, or a statement's. */
export interface CustomerLinkStore<L> {
  findOfficeOfToken(
    tokenHash: string,
  ): Promise<{ id: string; organizationId: string } | null>;
  findLink(id: string): Promise<L | null>;
  spendAttempt(id: string, max: number): Promise<boolean>;
  returnAttempt(id: string): Promise<void>;
  wrongAttempt(
    id: string,
    max: number,
  ): Promise<{ closedNow: boolean; left: number }>;
}

export interface OpenedLink<L> {
  link: L;
  office: Organization;
  /** The office's system account: what the customer did is no employee's act. */
  systemUserId: string;
}

/**
 * MODULE 4's RULES FOR A LINK SENT TO A CUSTOMER, IN ONE PLACE (module 17 item 5 follows them exactly).
 *
 *  - The office comes from the token, by its hash, and from nothing else. Everything after that one
 *    read runs inside that office, so a token of one office reaches no row of another.
 *  - A token that is unknown, expired, used, closed or replaced gets ONE answer. It never says which,
 *    and never whether a customer exists.
 */
@Injectable()
export class CustomerLinkGate {
  private readonly logger = new Logger(CustomerLinkGate.name);

  constructor(
    private readonly tokens: TokenService,
    private readonly encryption: EncryptionService,
    private readonly organizations: OrganizationRepository,
    private readonly users: UserRepository,
    private readonly orgContext: OrgContextService,
  ) {}

  notUsable(): HttpException {
    return new HttpException(
      refusal(
        'CUSTOMER_LINK_NOT_USABLE',
        'This link no longer works. Ask the office for a new one.',
      ),
      HttpStatus.GONE,
    );
  }

  async inOffice<L, T>(
    token: string,
    store: CustomerLinkStore<L>,
    usable: (link: L, now: Date) => boolean,
    work: (open: OpenedLink<L>) => Promise<T>,
  ): Promise<T> {
    const hash = this.tokens.hash(token);
    const found = await this.orgContext.runUnscoped('customer-link', () =>
      store.findOfficeOfToken(hash),
    );
    if (found === null) throw this.notUsable();
    return this.orgContext.runAs(found.organizationId, async () => {
      const office = await this.organizations.findById(found.organizationId);
      const link = await store.findLink(found.id);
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
      return work({ link, office, systemUserId: system.id });
    });
  }

  /** Four characters, five attempts, and the office is told when they run out. */
  async prove<L>(input: {
    store: CustomerLinkStore<L>;
    linkId: string;
    customer: { id: string } & Parameters<typeof identityFieldOf>[0];
    digits: string;
    systemUserId: string;
    onClosed: () => Promise<void>;
  }): Promise<void> {
    const { store, linkId } = input;
    if (!(await store.spendAttempt(linkId, MAX_WRONG_ATTEMPTS))) {
      throw this.notUsable();
    }
    let tail: string | null;
    try {
      tail = await this.tailOf(input.customer, input.systemUserId);
    } catch (error) {
      // A fault of ours is not a wrong answer of his.
      await store.returnAttempt(linkId);
      throw error;
    }
    if (tail !== null && sameTail(input.digits, tail)) {
      await store.returnAttempt(linkId);
      return;
    }
    const { closedNow, left } = await store.wrongAttempt(
      linkId,
      MAX_WRONG_ATTEMPTS,
    );
    if (closedNow) await input.onClosed();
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
    customer: { id: string } & Parameters<typeof identityFieldOf>[0],
    systemUserId: string,
  ): Promise<string | null> {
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

/** The customer acts for himself. A request signed in as an employee is not his. */
export function refuseEmployee(request: Request): void {
  if (request.headers.authorization !== undefined) {
    throw new ForbiddenException(
      refusal(
        'CUSTOMER_PAGE_NOT_FOR_EMPLOYEES',
        "The customer answers from his own link. An employee's session cannot answer for him.",
      ),
    );
  }
}
