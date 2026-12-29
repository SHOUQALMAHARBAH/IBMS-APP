import { Injectable } from '@nestjs/common';
import type { AuditAction, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import {
  customersOfRecords,
  recordsOfCustomer,
} from '../modules/audit/customer-of-record';
import {
  DOCUMENT_VERSION_CHAIN_WALK_LIMIT,
  type AuditLogEntryRow,
  type DocumentVersionRow,
} from '../modules/audit-trail/audit-trail.config';

export interface AuditLogFilter {
  entityType?: string;
  entityId?: string;
  userId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  /** The records of one customer: «العميل رقم 50». */
  records?: { entityType: string; ids: string[] }[];
}

const CUSTOMER_FOR_THE_TRAIL = {
  id: true,
  customerNumber: true,
  legalName: true,
  identityErasedAt: true,
} satisfies Prisma.CustomerSelect;

export type AuditCustomerRow = Prisma.CustomerGetPayload<{
  select: typeof CUSTOMER_FOR_THE_TRAIL;
}>;

/**
 * ## DO NOT ADD A JOIN TO `user` HERE.
 *
 * This select is deliberately FLAT — every column comes from the `AuditLogEntry` row itself, and
 * nothing about an entry is resolved from present state. That is the property that makes the log
 * an audit log rather than a rendering of current data.
 *
 * The obvious change to make is joining `User` so the screen can show a name instead of the raw
 * `userId` it shows today. **That change reintroduces the defect `20261017100000` was written to
 * remove**, because `User.fullName` is mutable: renaming or correcting a person's record would
 * retroactively change who every historical entry appears to name, silently, on an append-only
 * table. It is the same mistake as resolving the actor's ROLE live, one field over.
 *
 * If a display name is needed — and it is, `userId` is not readable — resolve it in the VIEW
 * layer as a separate lookup that is visibly "who this person is NOW", or store the name on the
 * entry at write time the way `actorRoleNames` is stored. Either is fine. A join here is not.
 */
const AUDIT_LOG_ENTRY_SELECT = {
  id: true,
  userId: true,
  action: true,
  entityType: true,
  entityId: true,
  beforeValue: true,
  afterValue: true,
  isSensitiveDataAccess: true,
  actorRoleIds: true,
  actorRoleNames: true,
  occurredAt: true,
} satisfies Prisma.AuditLogEntrySelect;

const DOCUMENT_VERSION_SELECT = {
  id: true,
  versionNumber: true,
  fileName: true,
  category: true,
  classification: true,
  uploadedByUserId: true,
  deletionLocked: true,
  deletionOverrideByUserId: true,
  createdAt: true,
  previousVersionId: true,
} satisfies Prisma.DocumentSelect;

/**
 * Process 57's second checkbox — the External Auditor's read-only lens
 * over `AuditLogEntry` (logs, workflow history) and `Document` (version
 * history). Read-only, book-wide — no ownership scoping, the
 * `SlaDashboardRepository` shape: compliance/audit monitoring must not be
 * restricted by row-level ownership.
 */
@Injectable()
export class AuditTrailRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The `where` shared by the page query and its count, so the two can never
   *  disagree about what is being counted. */
  private auditLogWhere(filter: AuditLogFilter) {
    return {
      ...(filter.entityType ? { entityType: filter.entityType } : {}),
      ...(filter.entityId ? { entityId: filter.entityId } : {}),
      ...(filter.userId ? { userId: filter.userId } : {}),
      ...(filter.action ? { action: filter.action as AuditAction } : {}),
      ...(filter.records
        ? {
            OR: filter.records.map(({ entityType, ids }) => ({
              entityType,
              entityId: { in: ids },
            })),
          }
        : {}),
      ...(filter.from || filter.to
        ? {
            occurredAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    };
  }

  findAuditLog(
    filter: AuditLogFilter,
    take: number,
    skip = 0,
  ): Promise<AuditLogEntryRow[]> {
    return this.prisma.client.auditLogEntry.findMany({
      where: this.auditLogWhere(filter),
      select: AUDIT_LOG_ENTRY_SELECT,
      orderBy: { occurredAt: 'desc' },
      take,
      skip,
    });
  }

  findAuditEntry(id: string): Promise<AuditLogEntryRow | null> {
    return this.prisma.client.auditLogEntry.findUnique({
      where: { id },
      select: AUDIT_LOG_ENTRY_SELECT,
    });
  }

  /** The customer behind each row, by the row's own record; `kind:id` to his id. */
  customersBehind(
    rows: readonly { entityType: string; entityId: string }[],
  ): Promise<Map<string, string>> {
    return customersOfRecords(this.prisma.client, rows);
  }

  recordsOf(
    customerId: string,
    shown: (kind: string) => boolean,
  ): Promise<{ entityType: string; ids: string[] }[]> {
    return recordsOfCustomer(this.prisma.client, customerId, shown);
  }

  /** ⚠️ By id and never joined into the read above: this is who he is NOW, or that he was erased. */
  findCustomers(ids: readonly string[]): Promise<AuditCustomerRow[]> {
    return this.prisma.client.customer.findMany({
      where: { id: { in: [...ids] } },
      select: CUSTOMER_FOR_THE_TRAIL,
    });
  }

  findCustomerByNumber(
    customerNumber: number,
  ): Promise<AuditCustomerRow | null> {
    return this.prisma.client.customer.findFirst({
      where: { customerNumber },
      select: CUSTOMER_FOR_THE_TRAIL,
    });
  }

  /**
   * Users who appear as an actor in THIS office's audit log, by name.
   *
   * `auditLogEntries: { some: {} }` compiles to an EXISTS, which takes an index seek per candidate user
   * against `AuditLogEntry(userId)`. The alternative — DISTINCT over the audit table — reads the
   * fastest-growing table in the system to answer a question about the smallest one; on the test
   * database that is 5.9M rows to find at most a few dozen people.
   *
   * Both reads are tenant-scoped by the extension, so "this office's" needs no clause here.
   */
  findActors(
    search: string | undefined,
    take: number,
  ): Promise<{ id: string; fullName: string }[]> {
    return this.prisma.client.user.findMany({
      where: {
        auditLogEntries: { some: {} },
        ...(search
          ? { fullName: { contains: search, mode: 'insensitive' as const } }
          : {}),
      },
      select: { id: true, fullName: true },
      // A total order. `fullName` alone is not unique — two people can share a name, and which of them
      // came first would then be decided by the query plan (§ 1.42).
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  countAuditLog(filter: AuditLogFilter): Promise<number> {
    return this.prisma.client.auditLogEntry.count({
      where: this.auditLogWhere(filter),
    });
  }

  findWorkflowHistory(
    entityType: string,
    entityId: string,
    take: number,
  ): Promise<AuditLogEntryRow[]> {
    return this.prisma.client.auditLogEntry.findMany({
      where: { entityType, entityId, action: 'TRANSITION' },
      select: AUDIT_LOG_ENTRY_SELECT,
      orderBy: { occurredAt: 'asc' },
      take,
    });
  }

  /**
   * The entity TYPES this office's log actually holds, so the browse filter can be a chooser
   * instead of a box a reader types `Policy` into.
   *
   * ## 🔴 WHY THIS IS NOT A LIST OF EIGHTEEN IN THE WEB
   *
   * `AuditLogEntry.entityType` is a bare `String` with no enum — an OPEN set, as the screen's own
   * comment has recorded all along — and **measured on the dev database there are 77 distinct
   * values against the eighteen worded workflow types.** So a closed list of eighteen would hide
   * fifty-nine kinds of record from the one screen whose subject is «what happened here», and the
   * reader's only way to reach them would be typing the stored token exactly.
   *
   * ⟶ The list comes from the data. Worded where the product has a word, shown as stored where it
   *   has none (decision 49's declared fallback, which this screen already applies to this very
   *   column).
   *
   * ## ⚠️ A LOOSE INDEX SCAN, AND THE REASON IS THIS FILE'S OWN OBJECTION
   *
   * `findActors` above refuses a DISTINCT over this table in so many words — *«reads the
   * fastest-growing table in the system to answer a question about the smallest one; on the test
   * database that is 5.9M rows»* — and for actors there was a smaller table to ask instead. For
   * `entityType` there is none, so the answer is to make the scan cheap rather than to ask
   * somewhere else.
   *
   * `@@index([entityType, entityId])` makes each step one index seek: take the smallest value,
   * then repeatedly seek to the next value strictly greater. That is O(distinct x log n) — about
   * 77 seeks here — where a `groupBy` is O(n). Postgres has no skip-scan of its own and Prisma has
   * no way to express one, so this is raw SQL.
   *
   * ⚠️ AND IT IS TENANT-SCOPED BY RLS, NOT BY A CLAUSE. `$queryRaw` goes through
   * `tenant-scope.extension.ts`'s `orgAwareRaw`, which opens a transaction and sets
   * `app.current_org_id` — so the policy applies here exactly as it does to a `findMany`. ⛔ An
   * explicit `organizationId` parameter would need the caller to carry one for no gain, and this
   * repository's other raw queries pass one only where they ALSO need it for a functional filter.
   */
  async findEntityTypes(take: number): Promise<string[]> {
    const rows = await this.prisma.client.$queryRaw<
      { entityType: string | null }[]
    >`
      WITH RECURSIVE walk AS (
        (SELECT "entityType" FROM "AuditLogEntry" ORDER BY "entityType" LIMIT 1)
        UNION ALL
        SELECT (
          SELECT a."entityType" FROM "AuditLogEntry" a
          WHERE a."entityType" > walk."entityType"
          ORDER BY a."entityType" LIMIT 1
        )
        FROM walk
        WHERE walk."entityType" IS NOT NULL
      )
      SELECT "entityType" FROM walk WHERE "entityType" IS NOT NULL LIMIT ${take}`;
    return rows
      .map((r) => r.entityType)
      .filter((t): t is string => t !== null && t.length > 0);
  }

  findDocumentAuditTrail(
    documentIds: string[],
    take: number,
  ): Promise<AuditLogEntryRow[]> {
    return this.prisma.client.auditLogEntry.findMany({
      where: { entityType: 'Document', entityId: { in: documentIds } },
      select: AUDIT_LOG_ENTRY_SELECT,
      orderBy: { occurredAt: 'asc' },
      take,
    });
  }

  /** Walks the `Document` version chain (`previousVersionId`/`nextVersion`,
   * a doubly-linked list, `previousVersionId @unique`) in BOTH directions
   * from the requested id — most documents are their own whole chain today
   * (no application code creates a second version yet; `versionNumber`
   * stays 1), so this is a forward-compatible walk, not dead code, the #48/
   * #56 dormant-feature precedent. Returns `null` only if the requested id
   * itself does not exist. `DOCUMENT_VERSION_CHAIN_WALK_LIMIT` guards
   * against a data anomaly (a cycle) turning this into an infinite loop —
   * a genuine chain is a handful of revisions. */
  async findDocumentVersionChain(
    documentId: string,
  ): Promise<DocumentVersionRow[] | null> {
    const start = await this.prisma.client.document.findUnique({
      where: { id: documentId },
      select: DOCUMENT_VERSION_SELECT,
    });
    // A medical report is read on its own route by its own permission (decision 215).
    if (!start || start.category === 'CUSTOMER_MEDICAL_REPORT') return null;

    const byId = new Map<string, DocumentVersionRow>([[start.id, start]]);

    let cursor: DocumentVersionRow = start;
    for (
      let steps = 0;
      cursor.previousVersionId && steps < DOCUMENT_VERSION_CHAIN_WALK_LIMIT;
      steps++
    ) {
      const prev = await this.prisma.client.document.findUnique({
        where: { id: cursor.previousVersionId },
        select: DOCUMENT_VERSION_SELECT,
      });
      if (!prev || byId.has(prev.id)) break;
      byId.set(prev.id, prev);
      cursor = prev;
    }

    cursor = start;
    for (let steps = 0; steps < DOCUMENT_VERSION_CHAIN_WALK_LIMIT; steps++) {
      const next = await this.prisma.client.document.findFirst({
        where: { previousVersionId: cursor.id },
        select: DOCUMENT_VERSION_SELECT,
      });
      if (!next || byId.has(next.id)) break;
      byId.set(next.id, next);
      cursor = next;
    }

    return [...byId.values()];
  }
}
