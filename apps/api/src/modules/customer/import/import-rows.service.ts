import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type ImportSheet, type LegacyImportIssueKind } from '@ibms/db';
import { CustomerRepository } from '../../../repositories/customer.repository';
import { KycRecordRepository } from '../../../repositories/kyc-record.repository';
import type { CreateImportIssueInput } from '../../../repositories/legacy-import-batch.repository';
import { missingFileFields } from '../customer-completeness.config';
import { ImportLandingService } from './import-landing.service';
import {
  checkRow,
  DUPLICATE_REASONS,
  rowNameOf,
  type ImportReason,
  type ParsedRow,
} from './import-row.config';
import { matchEmployee, type ImportStaff } from './import-lists.service';
import { foldWord, type ImportLists } from './import-template.config';

export interface RowToLand {
  sheet: Exclude<ImportSheet, 'POLICIES'>;
  line: number;
  cells: Readonly<Record<string, string>>;
  startsAsExample?: boolean;
  /** Somebody looked and said it is another person who shares the name. */
  differentPerson?: boolean;
}

export interface LandingContext {
  batchId: string;
  organizationId: string;
  actorUserId: string;
  /** Who a row with no known employee lands on: whoever ran the import. */
  importerUserId: string;
  lists: ImportLists;
  staff: readonly ImportStaff[];
  today: string;
  /** Who the rows of THIS file read so far gave each national number to, landed or refused. */
  nationalNumbers: Map<string, { line: number; name: string }>;
}

export interface RefusedOutcome {
  landed: false;
  reasons: ImportReason[];
  collidedWithCustomerId?: string;
}
export interface LandedOutcome {
  landed: true;
  sheet: RowToLand['sheet'];
  line: number;
  rowName: string;
  customerId: string;
  kycRecordId: string | null;
  employee?: ImportReason;
}

const POSTGRES_UNIQUE = 'P2002';

/** The latest date it is anywhere: an office east of us must not be refused its own today. */
export function latestToday(now = new Date()): string {
  return new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
}

/** One row, from its cells to the book. The import of a file and the correction of a row are the same
 * path, so a row cannot be refused by one rule and accepted by the other. */
@Injectable()
export class ImportRowsService {
  private readonly logger = new Logger(ImportRowsService.name);

  constructor(
    private readonly customers: CustomerRepository,
    private readonly kycRecords: KycRecordRepository,
    private readonly landing: ImportLandingService,
  ) {}

  async land(
    row: RowToLand,
    context: LandingContext,
  ): Promise<RefusedOutcome | LandedOutcome> {
    const { values, reasons } = checkRow({
      sheet: row.sheet,
      cells: row.cells,
      lists: context.lists,
      today: context.today,
      startsAsExample: row.startsAsExample,
    });
    const against = await this.againstTheBook(row, values, context);
    reasons.push(...against.reasons);
    if (reasons.length > 0) {
      return {
        landed: false,
        reasons,
        collidedWithCustomerId: against.collidedWithCustomerId,
      };
    }

    try {
      return await this.write(row, values, against.companyId, context);
    } catch (err) {
      // Somebody recorded the same number or passport between the question above and the write. Ask
      // again, so the row is refused for what happened rather than for «a fault».
      const raced =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === POSTGRES_UNIQUE
          ? await this.againstTheBook(row, values, context)
          : null;
      if (raced && raced.reasons.length > 0) {
        return {
          landed: false,
          reasons: raced.reasons,
          collidedWithCustomerId: raced.collidedWithCustomerId,
        };
      }
      this.logger.error(
        `Import ${context.batchId}: ${row.sheet} line ${row.line} could not be written (${(err as Error).name})`,
        (err as Error).stack,
      );
      return { landed: false, reasons: [{ code: 'ROW_NOT_SAVED' }] };
    }
  }

  private async againstTheBook(
    row: RowToLand,
    values: ParsedRow,
    context: LandingContext,
  ): Promise<{
    reasons: ImportReason[];
    collidedWithCustomerId?: string;
    companyId?: string;
  }> {
    const { organizationId } = context;
    if (row.sheet === 'OWNERS') {
      if (!values.companyRegistrationNumber) return { reasons: [] };
      const company = await this.landing.companyOfOwner(values, organizationId);
      if (!company) return { reasons: [{ code: 'OWNER_COMPANY_NOT_FOUND' }] };
      return {
        reasons: await this.landing.ownerDuplicates(values, company.id),
        companyId: company.id,
      };
    }
    const found = await this.landing.duplicates({
      sheet: row.sheet,
      values,
      organizationId,
      differentPerson: row.differentPerson,
    });
    if (row.sheet === 'INDIVIDUALS' && values.nationalId) {
      const name = foldWord(rowNameOf(row.sheet, row.cells));
      const first = context.nationalNumbers.get(values.nationalId);
      if (!first) {
        context.nationalNumbers.set(values.nationalId, {
          line: row.line,
          name,
        });
      } else if (first.line !== row.line && first.name !== name) {
        // The same person written twice is refused by name; this is one number on two names. It is
        // «recorded» only because the earlier row landed, so the file is what to look at.
        found.reasons = found.reasons.filter(
          (r) => r.code !== 'NATIONAL_NUMBER_ALREADY_RECORDED',
        );
        found.reasons.push({
          code: 'NATIONAL_NUMBER_TWICE_IN_FILE',
          field: 'nationalId',
          params: { line: first.line },
        });
      }
    }
    return found;
  }

  private async write(
    row: RowToLand,
    values: ParsedRow,
    companyId: string | undefined,
    context: LandingContext,
  ): Promise<LandedOutcome> {
    const { actorUserId, batchId } = context;
    const base = {
      landed: true as const,
      sheet: row.sheet,
      line: row.line,
      rowName: rowNameOf(row.sheet, row.cells),
    };
    if (row.sheet === 'OWNERS') {
      if (!companyId) throw new Error('an owner row with no company');
      await this.landing.landOwner({ values, companyId, actorUserId, batchId });
      const kyc = await this.kycRecords.findLatestByCustomerId(companyId);
      return { ...base, customerId: companyId, kycRecordId: kyc?.id ?? null };
    }
    const employee = matchEmployee(values.responsibleEmployee, context.staff);
    const landed = await this.landing.landCustomer({
      sheet: row.sheet,
      values,
      ownerUserId: employee.userId ?? context.importerUserId,
      actorUserId,
      batchId,
    });
    return { ...base, ...landed, employee: employee.reason };
  }

  /**
   * What is owed about the rows that landed: screened once per customer, owners included, and only
   * after every row is in; then what each file still lacks, read from the book.
   */
  async afterLanding(
    landed: readonly LandedOutcome[],
    actorUserId: string,
    onLooked: (looked: number, screened: number) => Promise<void> = () =>
      Promise.resolve(),
  ): Promise<{ issues: CreateImportIssueInput[]; screened: number }> {
    const issues: CreateImportIssueInput[] = [];
    let looked = 0;
    let screened = 0;
    const byCustomer = new Map<string, LandedOutcome>();
    for (const row of landed) {
      if (!byCustomer.has(row.customerId)) byCustomer.set(row.customerId, row);
    }
    for (const row of byCustomer.values()) {
      if (!row.kycRecordId) continue;
      const run = await this.landing.screen(row.kycRecordId, actorUserId);
      if (run.screened) screened += 1;
      if (run.reason) {
        issues.push(issueOf(row, 'IMPORTED_NEEDS_REVIEW', [run.reason]));
      }
      looked += 1;
      await onLooked(looked, screened);
    }
    const ids = [...byCustomer.keys()];
    const size = 200;
    for (let at = 0; at < ids.length; at += size) {
      const page = await this.customers.findForCompleteness(
        ids.slice(at, at + size),
      );
      for (const customer of page) {
        if (
          missingFileFields(customer, customer.ubos, customer.documents)
            .length === 0
        )
          continue;
        const row = byCustomer.get(customer.id) as LandedOutcome;
        issues.push(issueOf(row, 'INCOMPLETE_FILE', []));
      }
    }
    return { issues, screened };
  }
}

/** A row that landed on the importer because nobody here answers to the employee it names. */
export function employeeIssues(row: LandedOutcome): CreateImportIssueInput[] {
  return row.employee
    ? [issueOf(row, 'NEEDS_RESPONSIBLE_EMPLOYEE', [row.employee])]
    : [];
}

export function refusedKind(
  reasons: readonly ImportReason[],
): LegacyImportIssueKind {
  return reasons.length > 0 &&
    reasons.every((r) => DUPLICATE_REASONS.includes(r.code))
    ? 'DUPLICATE'
    : 'BAD_DATA';
}

/** The old text column, kept for the rows written before reasons were data. Codes, never a sentence. */
export function detailOf(reasons: readonly ImportReason[]): string {
  return reasons
    .map((r) => (r.field ? `${r.code}:${r.field}` : r.code))
    .join(' ');
}

export function issueOf(
  row: {
    sheet: ImportSheet;
    line: number;
    rowName: string;
    customerId?: string;
  },
  kind: LegacyImportIssueKind,
  reasons: readonly ImportReason[],
): CreateImportIssueInput {
  return {
    id: randomUUID(),
    lineNumber: row.line,
    kind,
    detail: detailOf(reasons),
    sheet: row.sheet,
    rowName: row.rowName || null,
    reasons: reasons as unknown as Prisma.InputJsonValue,
    customerId: row.customerId,
  };
}
