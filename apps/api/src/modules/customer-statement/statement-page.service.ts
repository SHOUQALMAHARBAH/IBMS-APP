import { Injectable } from '@nestjs/common';
import {
  CustomerStatementRepository,
  type StatementLinkRow,
} from '../../repositories/customer-statement.repository';
import { AuditService } from '../audit/audit.service';
import {
  CustomerLinkGate,
  type OpenedLink,
} from '../mandate/customer-link.gate';
import { CustomerStatementService } from './customer-statement.service';
import { statementSheet } from './statement-sheet';

/**
 * MODULE 17 item 5 — the customer opens his statement. Module 4's rules for a link, exactly.
 *
 * ⛔ Item 1: he signs in to nothing. No account, no session and no token of one comes out of here.
 */
@Injectable()
export class StatementPageService {
  constructor(
    private readonly rows: CustomerStatementRepository,
    private readonly gate: CustomerLinkGate,
    private readonly statements: CustomerStatementService,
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
   * The sheet and both sizes of the paper at once, because the link opens once. They are made before it
   * is closed: a fault of ours must not cost him the only reading he has.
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
      if (!(await this.rows.openOnce(link.id))) throw this.gate.notUsable();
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
  { closedAt, expiresAt, statement }: StatementLinkRow,
  now: Date,
) {
  return (
    closedAt === null &&
    expiresAt > now &&
    statement.contentEnc !== null &&
    statement.customer.blockedOn === null &&
    statement.customer.identityErasedAt === null
  );
}
