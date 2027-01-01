import { Injectable } from '@nestjs/common';
import {
  CustomerStatementRepository,
  type StatementLinkRow,
} from '../../repositories/customer-statement.repository';
import { AuditService } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  CustomerLinkGate,
  type OpenedLink,
} from '../mandate/customer-link.gate';
import { CustomerStatementService } from './customer-statement.service';
import { statementSheet } from './statement-sheet';

/** The durations row that says how long the link opens again after its first opening. */
const STATEMENT_LINK_REOPENING_WORKFLOW = 'statement_link_reopening';

/**
 * MODULE 17 item 5 — the customer opens his statement. Module 4's rules for a link, and one of its own: it
 * opens again for the office's own time from its first opening, by the same four digits every time.
 *
 * ⛔ Item 1: he signs in to nothing. No account, no session and no token of one comes out of here.
 */
@Injectable()
export class StatementPageService {
  constructor(
    private readonly rows: CustomerStatementRepository,
    private readonly gate: CustomerLinkGate,
    private readonly statements: CustomerStatementService,
    private readonly durations: SlaTimerService,
    private readonly audit: AuditService,
  ) {}

  private inOffice<T>(
    token: string,
    work: (open: OpenedLink<StatementLinkRow>) => Promise<T>,
  ): Promise<T> {
    return this.gate.inOffice(token, this.rows, usable, work);
  }

  /** Before the digits: whose page this is, and nothing about the customer. */
  open(token: string) {
    return this.inOffice(token, ({ office }) =>
      Promise.resolve({ officeName: office.legalNameAr || office.legalName }),
    );
  }

  /**
   * The sheet and both sizes of the paper. They are made before the opening is recorded: a fault of ours
   * must not start the time he may read it in (owner decision 251).
   */
  view(token: string, digits: string) {
    return this.inOffice(token, async ({ link, office, systemUserId }) => {
      const { statement } = link;
      await this.gate.prove({
        store: this.rows,
        linkId: link.id,
        customer: statement.customer,
        digits,
        systemUserId,
        onClosed: () =>
          this.audit.record({
            userId: systemUserId,
            action: 'UPDATE',
            entityType: 'CustomerStatement',
            entityId: statement.id,
            afterValue: { linkClosed: 'WRONG_ATTEMPTS' },
          }),
      });
      const content = await this.statements.contentOf(statement, systemUserId);
      if (content === null) throw this.gate.notUsable();
      const language = statement.language === 'EN' ? 'en' : 'ar';
      const [regular, large] = [
        await this.statements.printed(content, language, false),
        await this.statements.printed(content, language, true),
      ];
      const readableUntil = await this.rows.opened(
        link.id,
        await this.durations.computeDueAt(
          STATEMENT_LINK_REOPENING_WORKFLOW,
          new Date(),
        ),
      );
      if (readableUntil === null) throw this.gate.notUsable();
      await this.audit.record({
        userId: systemUserId,
        action: 'READ',
        entityType: 'CustomerStatement',
        entityId: statement.id,
        afterValue: { by: 'CUSTOMER' },
        isSensitiveDataAccess: true,
      });
      return {
        officeName:
          (language === 'ar' ? office.legalNameAr : null) || office.legalName,
        sheet: statementSheet(content, language, statement.largeType),
        readableUntil: readableUntil.toISOString(),
        files: {
          regular: regular.toString('base64'),
          large: large.toString('base64'),
        },
      };
    });
  }
}

/** Open, in time, and of a customer whose file is open too. */
function usable(
  { closedAt, expiresAt, readableUntil, statement }: StatementLinkRow,
  now: Date,
) {
  return (
    closedAt === null &&
    (readableUntil ?? expiresAt) > now &&
    statement.contentEnc !== null &&
    statement.customer.blockedOn === null &&
    statement.customer.identityErasedAt === null
  );
}
