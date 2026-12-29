import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { AuditTrailRepository } from '../../repositories/audit-trail.repository';
import { AuditTextVault } from '../audit/audit-text-vault.service';
import { isOwnRecordId } from '../audit/audit-safe-value';
import { UserRepository } from '../../repositories/user.repository';
import { pageWindow, type Paginated } from '../../common/pagination';
import {
  AUDIT_TRAIL_READ_LIMIT,
  buildDocumentVersionViews,
  deriveAuditLogEntryView,
  type AuditLogEntryView,
  type DocumentHistoryView,
} from './audit-trail.config';
import type {
  AuditActorView,
  AuditCustomerView,
  AuditEntryDetailView,
  AuditLogEntryRow,
} from './audit-trail.config';
import { changesOf, mayBeAttributed } from './audit-disclosure.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { AuditCustomerRow } from '../../repositories/audit-trail.repository';
import type { ListAuditTrailQueryDto } from './dto/list-audit-trail-query.dto';
import type { WorkflowHistoryQueryDto } from './dto/workflow-history-query.dto';

/**
 * Process 57's second checkbox — "Time-boxed read-only access for the
 * External Auditor role across all records, documents, and workflow
 * history." All three methods read `AuditLogEntry` (directly or, for
 * `documentHistory`, alongside the `Document` version chain) and are
 * book-wide with no ownership scoping — the `SlaDashboardService` shape.
 * "Time-boxed" is `User.accessValidUntil` + `SessionService`, already
 * built and already tested (Auth e2e's "External Auditor time-boxed access
 * (Part 5.1)" suite); nothing here re-implements it.
 *
 * Every read writes a best-effort `READ` audit row and is unconditionally
 * `isSensitiveDataAccess: true` — the audit log, document history, and
 * workflow history of an arbitrary record can surface Highly Confidential
 * content regardless of which specific entity is being inspected, so this
 * reader does not try to classify sensitivity per entityType the way the
 * SLA dashboard's `hasSensitiveEntityType` does; it treats every read here
 * as sensitive by default.
 */
/**
 * A bound on the actor search, not a page.
 *
 * The control is a picker: a reader types a name and chooses. Returning more rows than a person will
 * ever scan would make the response large for no gain, and an unbounded read of a table that grows
 * forever is the shape this codebase caps everywhere else.
 */
export const ACTOR_SEARCH_LIMIT = 50;

/**
 * A bound on the entity-type list — a backstop, not a page.
 *
 * ⚠️ MEASURED BEFORE IT WAS CHOSEN: the dev database's log holds 77 distinct types and the schema
 * has no enum behind the column, so the honest ceiling is «more than any office will really
 * produce». 500 is that, and the loose index scan behind it costs one seek per value, so a high
 * ceiling is cheap. ⛔ It is not 18: eighteen is the number of WORKFLOW types, which is a different
 * set from the types that appear in an audit log, and capping at it would silently drop the rest.
 */
export const ENTITY_TYPE_LIMIT = 500;

/** Who is reading, and what he may be told: names and texts come under his own codes. */
export type AuditReader = Pick<AuthenticatedUser, 'id' | 'permissions'>;

/** A page of the log; `customer` answers the number that was asked for, null when nobody has it. */
export type AuditLogPage = Paginated<AuditLogEntryView> & {
  customer?: AuditCustomerView | null;
};

const customerView = (row: AuditCustomerRow): AuditCustomerView => ({
  id: row.id,
  customerNumber: row.customerNumber,
  // What stands in the column after the erasure is the database's mark, not his name.
  name: row.identityErasedAt ? null : row.legalName,
  erased: row.identityErasedAt !== null,
});

@Injectable()
export class AuditTrailService {
  private readonly logger = new Logger(AuditTrailService.name);

  constructor(
    private readonly repo: AuditTrailRepository,
    private readonly audit: AuditService,
    /** Resolving actor ids to names, and backing the actor search below. */
    private readonly users: UserRepository,
    /** The texts that stand beside the trail, for one entry at a time. */
    private readonly vault: AuditTextVault,
  ) {}

  /**
   * THE PEOPLE WHO APPEAR IN THIS OFFICE'S AUDIT LOG, BY NAME.
   *
   * The screen could filter by `entityType` and `entityId` and nothing else, so "what did this person
   * do" — the question an audit trail is read for — had no control, even though the API has accepted a
   * `userId` filter all along. Nobody knows a uuid, so that filter was unusable.
   *
   * Its own endpoint rather than `GET /admin/users`, and that is a measurement not a preference:
   * `audit-log.read` is held by COMPLIANCE, EXTERNAL_AUDITOR, SYSTEM_SECURITY_ADMINISTRATOR and
   * OFFICE_ADMINISTRATOR, while `user.manage` is held by only the last two. Sourcing this from the
   * admin user list would have 403'd for the compliance officer and the external auditor — the audit
   * trail's primary readers — which is the same defect as a form whose owner cannot use it.
   *
   * Only users who ACTUALLY APPEAR as an actor are returned. That leaks nothing the log does not
   * already show this caller (their id is in rows they can read, and the names are now on those rows),
   * and it keeps a read-only external auditor from enumerating the whole staff directory through a
   * filter control.
   *
   * No audit row is written for this search, deliberately: a lookup that writes to the log pollutes the
   * thing being searched, and a reader typing four characters would create four rows of noise in the
   * record they are trying to read. The browse itself is still recorded, which is the reviewable event.
   */
  listActors(search: string | undefined): Promise<AuditActorView[]> {
    return this.repo.findActors(search, ACTOR_SEARCH_LIMIT);
  }

  /**
   * The entity types this office's log holds — the browse filter's own vocabulary.
   *
   * ⛔ NO AUDIT ROW IS WRITTEN FOR THIS, and that is deliberate rather than an omission. Every
   * READ above records one because what it returns is the content of the log; this returns the
   * NAMES OF THE COLUMNS a reader may filter by, which is a property of the screen rather than of
   * anybody's data. Recording «read the list of entity types» on every page load would put a row
   * in the log for opening the screen that reads the log, which is noise an auditor then has to
   * page past.
   */
  listEntityTypes(): Promise<string[]> {
    return this.repo.findEntityTypes(ENTITY_TYPE_LIMIT);
  }

  async browseAuditLog(
    query: ListAuditTrailQueryDto,
    reader: AuditReader,
  ): Promise<AuditLogPage> {
    const asked =
      query.customerNumber === undefined
        ? undefined
        : await this.repo.findCustomerByNumber(query.customerNumber);
    const filter = {
      entityType: query.entityType,
      entityId: query.entityId,
      userId: query.userId,
      action: query.action,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      records:
        asked === undefined
          ? undefined
          : asked === null
            ? []
            : await this.repo.recordsOf(asked.id, (kind) =>
                mayBeAttributed(kind, reader.permissions),
              ),
    };
    // Paged, not capped. This is the fastest-growing table in the system, and
    // a cap answered a browse of an aged log by silently dropping everything
    // past the newest 5,000 rows — the reader could not tell a short result
    // from a truncated one. `warnIfTruncated` is deliberately NOT called here
    // any more: nothing is truncated, and `total` says how much there is.
    // The two history reads below still cap, and still warn.
    const window = pageWindow(query.page, query.pageSize);
    const [rows, total] = await Promise.all([
      this.repo.findAuditLog(filter, window.take, window.skip),
      this.repo.countAuditLog(filter),
    ]);

    const [names, customers] = await Promise.all([
      this.actorNames(rows),
      this.customersOf(rows, reader),
    ]);

    await this.recordReadBestEffort(
      'AuditLogEntry',
      'browse',
      {
        filters: {
          entityType: query.entityType ?? null,
          // Typed by hand: an id is kept, and a name typed in its place is not.
          entityId:
            query.entityId && isOwnRecordId(query.entityId)
              ? query.entityId
              : null,
          customerNumber: query.customerNumber ?? null,
          userId: query.userId ?? null,
          action: query.action ?? null,
          from: query.from ?? null,
          to: query.to ?? null,
        },
        returned: rows.length,
        // Which page was read, not just how many rows came back: "browsed the
        // audit log" is a reviewable event, and the page is part of what was
        // actually seen.
        page: window.page,
        pageSize: window.pageSize,
        matching: total,
      },
      reader.id,
    );

    return {
      ...(asked === undefined
        ? {}
        : { customer: asked === null ? null : customerView(asked) }),
      items: rows.map((row) => deriveAuditLogEntryView(row, names, customers)),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /**
   * ONE ENTRY, WITH WHAT STOOD IN EACH FIELD.
   *
   * The texts are not in the list: a page of two hundred rows would open two hundred of them to read one.
   * Opening one is an act of its own and is recorded FIRST — if that row cannot be written, no text
   * leaves.
   */
  async entry(id: string, reader: AuditReader): Promise<AuditEntryDetailView> {
    const row = await this.repo.findAuditEntry(id);
    if (!row) throw new NotFoundException(`Audit entry ${id} not found.`);
    const [names, customers, vault] = await Promise.all([
      this.actorNames([row]),
      this.customersOf([row], reader),
      this.vault.textsOf([row.id]),
    ]);
    const { changes, opened } = changesOf(
      row,
      vault.get(row.id) ?? { BEFORE: [], AFTER: [] },
      {
        codes: reader.permissions,
        erased: customers.get(row.id)?.erased ?? false,
      },
    );
    await this.audit.record({
      userId: reader.id,
      action: 'READ',
      entityType: 'AuditLogEntry',
      entityId: row.id,
      isSensitiveDataAccess: true,
      afterValue: { view: 'entry', fieldsOpened: opened },
    });
    return { ...deriveAuditLogEntryView(row, names, customers), changes };
  }

  /** Whose record each row is about, as far as this reader may be told. One query per kind on the page. */
  private async customersOf(
    rows: readonly AuditLogEntryRow[],
    reader: AuditReader,
  ): Promise<Map<string, AuditCustomerView>> {
    const shown = rows.filter((r) =>
      mayBeAttributed(r.entityType, reader.permissions),
    );
    if (shown.length === 0) return new Map();
    const byRecord = await this.repo.customersBehind(shown);
    const idOf = new Map(
      shown.flatMap((r) => {
        const id =
          byRecord.get(`${r.entityType}:${r.entityId}`) ?? customerNamedIn(r);
        return id ? [[r.id, id] as const] : [];
      }),
    );
    const found = new Map(
      (await this.repo.findCustomers([...new Set(idOf.values())])).map((c) => [
        c.id,
        customerView(c),
      ]),
    );
    return new Map(
      [...idOf].flatMap(([entry, id]) => {
        const customer = found.get(id);
        return customer ? [[entry, customer] as const] : [];
      }),
    );
  }

  async documentHistory(
    documentId: string,
    reader: AuditReader,
  ): Promise<DocumentHistoryView> {
    const chain = await this.repo.findDocumentVersionChain(documentId);
    /*
     * 🔴 MODULE 15 ITEM 14 (AML Instructions 2/2016 art. 16/ج — no tipping off). The filled copy of
     * the Unit's form is a paper of a notice to the Unit: its name, its uploader and its dates are
     * each a fact about that notice, and this view is read by an auditor and by compliance — not
     * by the notification officer alone. So it answers exactly as it does for a document that
     * does not exist, and writes no READ row naming it.
     */
    if (!chain || chain.some((v) => v.category === 'SUSPICION_UNIT_FORM')) {
      throw new NotFoundException(`Document ${documentId} not found.`);
    }

    /*
     * Item 1 — the uploader by NAME, through decision 48's resolver. One query for the whole
     * version chain, never one per version.
     *
     * NOTE THE BOUNDARY HOLDS HERE IN ONE METHOD: the VERSIONS take the resolver because a version
     * row is a register of who filed what, and the `auditRows` below keep the STORED name, because
     * an audit row records what was stored. Both shapes, ten lines apart, on purpose.
     */
    const versions = buildDocumentVersionViews(
      chain,
      documentId,
      await this.users.displayNamesForUserIds(
        chain.map((v) => v.uploadedByUserId),
      ),
    );
    const auditRows = await this.repo.findDocumentAuditTrail(
      chain.map((v) => v.id),
      AUDIT_TRAIL_READ_LIMIT,
    );
    this.warnIfTruncated(auditRows.length, 'document-history');

    await this.recordReadBestEffort(
      'Document',
      documentId,
      {
        versions: versions.length,
        auditEntries: auditRows.length,
      },
      reader.id,
    );

    const docNames = await this.actorNames(auditRows);
    const customers = await this.customersOf(auditRows, reader);
    return {
      requestedDocumentId: documentId,
      versions,
      auditTrail: auditRows.map((row) =>
        deriveAuditLogEntryView(row, docNames, customers),
      ),
    };
  }

  async workflowHistory(
    query: WorkflowHistoryQueryDto,
    reader: AuditReader,
  ): Promise<AuditLogEntryView[]> {
    const rows = await this.repo.findWorkflowHistory(
      query.entityType,
      query.entityId,
      AUDIT_TRAIL_READ_LIMIT,
    );
    this.warnIfTruncated(rows.length, 'workflow-history');

    await this.recordReadBestEffort(
      query.entityType,
      query.entityId,
      {
        view: 'workflow-history',
        transitions: rows.length,
      },
      reader.id,
    );

    const names = await this.actorNames(rows);
    const customers = await this.customersOf(rows, reader);
    return rows.map((row) => deriveAuditLogEntryView(row, names, customers));
  }

  private warnIfTruncated(loaded: number, view: string): void {
    if (loaded >= AUDIT_TRAIL_READ_LIMIT) {
      this.logger.warn(
        `Audit trail ${view}: result set truncated at ${AUDIT_TRAIL_READ_LIMIT} rows — narrow the filters.`,
      );
    }
  }

  private async recordReadBestEffort(
    entityType: string,
    entityId: string,
    afterValue: Prisma.InputJsonObject,
    actorUserId: string,
  ): Promise<void> {
    const input: RecordAuditEntryInput = {
      userId: actorUserId,
      action: 'READ',
      entityType,
      entityId,
      isSensitiveDataAccess: true,
      afterValue,
    };
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Audit trail READ row (${entityType}/${entityId}) did not write: ${(err as Error).message}`,
      );
    }
  }
  /**
   * The actor ids on a page of audit rows, resolved to names in ONE lookup.
   *
   * Extracted because TWO of the three paths that build an audit view did not call it — `documentHistory`
   * and `workflowHistory` both passed no map, so every `actorName` they produced was null and any screen
   * rendering one would have shown a uuid. The browse path resolved names and the other two did not, which
   * is why `/audit-trail`'s own comment could truthfully say the fallback was unreachable: it was, FOR
   * THAT CONSUMER. A second consumer would have found it live.
   *
   * Keyed on the DISTINCT actors — never one lookup per row. A page of 50 rows written by one person is
   * one id.
   */
  private async actorNames(
    rows: { userId: string }[],
  ): Promise<Map<string, string>> {
    const distinct = [...new Set(rows.map((r) => r.userId))];
    if (distinct.length === 0) return new Map();
    return new Map(
      (await this.users.findSummariesByIds(distinct)).map((u) => [
        u.id,
        u.fullName,
      ]),
    );
  }
}

/** A message or an office's own paper hangs on no customer, and names him inside its values. */
function customerNamedIn(row: AuditLogEntryRow): string | null {
  const value = row.afterValue as Record<string, unknown> | null;
  if (value === null || typeof value !== 'object') return null;
  const id = value.customerId ?? value.toCustomerId;
  return typeof id === 'string' ? id : null;
}
