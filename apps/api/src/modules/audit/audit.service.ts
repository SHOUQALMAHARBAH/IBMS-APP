import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type {
  AuditAction,
  AuditLogEntry,
  HistoryTextSide,
  Prisma,
} from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { OrgContextService } from '../../common/org-context/org-context.service';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import { AuditAnomalyDetectionService } from './audit-anomaly-detection.service';
import { AuditTextVault } from './audit-text-vault.service';
import {
  WITHHELD,
  idsIn,
  isOwnEntityType,
  isOwnRecordId,
  withoutText,
  type WithheldText,
} from './audit-safe-value';
import { customersOfRecords } from './customer-of-record';

export interface RecordAuditEntryInput {
  userId: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  beforeValue?: Prisma.InputJsonValue;
  afterValue?: Prisma.InputJsonValue;
  isSensitiveDataAccess?: boolean;
  /** Whose file this act belongs to. Found from the record itself where it hangs on a customer; a caller
   * whose record does not (a message, a move of an office's own paper) names him here. */
  customerId?: string | null;
}

interface PreparedEntry {
  input: RecordAuditEntryInput;
  row: Omit<RecordAuditEntryInput, 'customerId'> & {
    id: string;
    isSensitiveDataAccess: boolean;
  };
  sides: { side: HistoryTextSide; withheld: WithheldText[] }[];
}

/** The office's client, or the transaction the act itself is running in. */
type TextWriter = Pick<TenantTransactionClient, '$queryRaw'>;

/** Searches that look for a colleague or a supplier: no customer's erasure has to reach their word. */
const NOT_FOR_A_CUSTOMER: ReadonlySet<string> = new Set([
  'User',
  'EmployeeSearch',
  'UserSearch',
  'VendorSearch',
]);

/** Does this row speak of a record, beside the person who acted? */
const namesARecord = ({ input, row }: PreparedEntry): boolean =>
  Boolean(input.customerId) ||
  NOT_FOR_A_CUSTOMER.has(row.entityType) ||
  idsIn(row.entityId.split(':'), input.beforeValue, input.afterValue).some(
    (id) => id !== input.userId,
  );

/**
 * Thin, append-only wrapper around AuditLogEntry (Part 10.3 — immutable,
 * polymorphic). Callers must never pass a password, MFA secret, or raw
 * bearer token in beforeValue/afterValue — see sensitive-data-handling.md.
 * No update/delete method exists here on purpose — and since
 * 20260826083942_add_audit_log_entry_immutability_trigger, Postgres itself
 * rejects UPDATE/DELETE against this table regardless of caller.
 *
 * ## WHAT ENTERS THE AUDIT TRAIL IS DESCRIBED, NOT QUOTED
 *
 * Wider than the secrets rule above, and it follows from the immutability: this table cannot be
 * edited or deleted by anyone, ever. So a personal detail quoted into `beforeValue`/`afterValue`
 * is a personal detail **no erasure request can ever remove** — the PDPL right becomes
 * unsatisfiable for that row, permanently, and no later decision can undo it.
 *
 * Record WHICH fields changed and pass the values a history needs: since owner decision 240 the
 * service itself takes every text out of the row and keeps it, encrypted, with the record it speaks
 * about (`RecordHistoryText`). The address before and after a correction is the worked example.
 *
 * The live case that earned this note: the customer bulk import's per-row rejection reasons were
 * about to be persisted so the importer could read them later. One code path builds a reason from
 * a raw write error, which can quote a legal name from the uploaded file — so the reasons must be
 * reduced to field-shaped text BEFORE any of them reaches this table.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly anomalyDetection: AuditAnomalyDetectionService,
    private readonly orgContext: OrgContextService,
    private readonly vault: AuditTextVault,
  ) {}

  /**
   * OWNER DECISION 240/1 AND 240/2 — the row as it may stand in a trail nobody can edit, and the texts
   * that were taken out of it. The texts are written FIRST: if the second write fails, what is left is
   * an encrypted text that names no event, never an event whose reason was lost.
   */
  private prepare(input: RecordAuditEntryInput): PreparedEntry {
    const id = randomUUID();
    // Four constants of the encryption service's own, and the vault itself would be called for them.
    const systemRow = input.action === 'ENCRYPTION_KEY_USED';
    const before = systemRow
      ? { value: input.beforeValue, withheld: [] }
      : withoutText(input.beforeValue);
    const after = systemRow
      ? { value: input.afterValue, withheld: [] }
      : withoutText(input.afterValue);
    // Two columns more that a route could fill with what somebody typed.
    const columns: WithheldText[] = [];
    const kept = (field: string, value: string, own: boolean): string => {
      if (own) return value;
      columns.push({ field, text: value });
      return WITHHELD;
    };
    return {
      input,
      row: {
        id,
        userId: input.userId,
        action: input.action,
        entityType: kept(
          'entityType',
          input.entityType,
          isOwnEntityType(input.entityType),
        ),
        entityId: kept(
          'entityId',
          input.entityId,
          isOwnRecordId(input.entityId),
        ),
        beforeValue: before.value,
        afterValue: after.value,
        isSensitiveDataAccess: input.isSensitiveDataAccess ?? false,
      },
      sides: [
        { side: 'BEFORE', withheld: before.withheld },
        { side: 'AFTER', withheld: [...after.withheld, ...columns] },
      ],
    };
  }

  /**
   * The encrypted rows of what `prepare` took out, each with the customer it is erased with.
   *
   * ⚠️ He is looked up when the caller did not name him: a text that says «سامر» and belongs to nobody
   * outlives his erasure. A text whose row names no record at all — a customer searched for and not found —
   * has no file to be kept in and nobody to be erased with, so it is not kept. The row still says that
   * somebody searched, and when.
   */
  private async textRows(
    client: TextWriter,
    prepared: readonly PreparedEntry[],
  ): Promise<Prisma.RecordHistoryTextCreateManyInput[]> {
    const withText = prepared.filter(
      (p) => p.sides.some((s) => s.withheld.length > 0) && namesARecord(p),
    );
    if (withText.length === 0) return [];
    const nameless = withText.filter((p) => !p.input.customerId);
    const found =
      nameless.length === 0
        ? new Map<string, string>()
        : await customersOfRecords(
            client,
            nameless.map((p) => p.row),
          );
    return withText.flatMap((p) =>
      this.vault.rowsFor(
        {
          auditLogEntryId: p.row.id,
          entityType: p.row.entityType,
          entityId: p.row.entityId,
          customerId:
            p.input.customerId ??
            found.get(`${p.row.entityType}:${p.row.entityId}`) ??
            null,
          mentioned: [p.input.beforeValue, p.input.afterValue],
        },
        p.sides,
      ),
    );
  }

  /**
   * The roles the actor held AT THIS MOMENT, from the request context — never resolved later.
   *
   * An empty pair is a real answer, not a gap: a scheduled sweep, a seed, or a session-rejection
   * path that audits its own refusal before the roles are known all legitimately have no actor.
   */
  private actorRoles(): { actorRoleIds: string[]; actorRoleNames: string[] } {
    const roles = this.orgContext.actorRolesOrNull();
    return {
      actorRoleIds: roles ? [...roles.ids] : [],
      actorRoleNames: roles ? [...roles.names] : [],
    };
  }

  async record(input: RecordAuditEntryInput): Promise<void> {
    const prepared = this.prepare(input);
    const texts = await this.textRows(this.prisma.client, [prepared]);
    if (texts.length > 0) {
      await this.prisma.client.recordHistoryText.createMany({ data: texts });
    }
    const entry = await this.prisma.client.auditLogEntry.create({
      data: { ...prepared.row, ...this.actorRoles() },
    });
    await this.anomalyDetection.evaluate(entry);
  }

  /**
   * Writes the audit row through a caller-supplied `$transaction` client
   * instead of the default one, so a caller can commit it atomically
   * alongside another write in the SAME transaction (e.g.
   * `WorkflowTransitionService.transition()` — a status write that commits
   * with no audit row is exactly the silent, unrecoverable state
   * ibms-brain/meta/lex/workflow-state-transitions.md's rationale warns
   * against). Anomaly detection reads the persisted row and performs its
   * own writes, so it must run AFTER the transaction actually commits —
   * call `runAnomalyDetection` yourself once your `$transaction` resolves.
   */
  async recordInTransaction(
    tx: TenantTransactionClient,
    input: RecordAuditEntryInput,
  ): Promise<AuditLogEntry> {
    const prepared = this.prepare(input);
    const texts = await this.textRows(tx, [prepared]);
    if (texts.length > 0) {
      await tx.recordHistoryText.createMany({ data: texts });
    }
    return tx.auditLogEntry.create({
      data: { ...prepared.row, ...this.actorRoles() },
    });
  }

  /** The other half of `recordInTransaction` — run once the transaction
   *  that wrote `entry` has committed. Never throws (see `evaluate()`). */
  async runAnomalyDetection(entry: AuditLogEntry): Promise<void> {
    await this.anomalyDetection.evaluate(entry);
  }

  /**
   * Writes many entries in ONE `INSERT` (`createManyAndReturn`) instead of
   * one round-trip each, then runs anomaly detection per persisted row —
   * for a caller emitting a row per element of a large collection (e.g.
   * `AccessRecertificationService.startCycle`, one `CREATE` per subject over
   * the whole active-user set), the N sequential `record()` calls were the
   * bottleneck. Anomaly detection stays per-row (it keys off the persisted
   * `id` / `occurredAt`), but for the common `CREATE` / non-sensitive row it
   * is a synchronous no-op, so this is effectively one DB write for the
   * batch. Same append-only guarantees as `record()`.
   */
  async recordMany(inputs: RecordAuditEntryInput[]): Promise<void> {
    if (inputs.length === 0) return;
    // Read ONCE, outside the map: every row in a batch is the same actor on the same async path,
    // and reading per row would re-enter AsyncLocalStorage 45,000 times for one office's
    // access-recertification cycle.
    const actorRoles = this.actorRoles();
    const prepared = inputs.map((input) => this.prepare(input));
    const texts = await this.textRows(this.prisma.client, prepared);
    if (texts.length > 0) {
      await this.prisma.client.recordHistoryText.createMany({ data: texts });
    }
    const entries = await this.prisma.client.auditLogEntry.createManyAndReturn({
      data: prepared.map((p) => ({ ...p.row, ...actorRoles })),
    });
    for (const entry of entries) {
      await this.anomalyDetection.evaluate(entry);
    }
  }

  /** Part 6.2 (M06) — reads the RetentionScheduleItem row for AuditLogEntry
   * (seeded by packages/db/prisma/seed-data/retention-schedule.ts) and
   * returns the cutoff date before which entries are retention-eligible.
   * Returns null if the schedule hasn't been seeded (e.g. a DB that
   * predates this method) rather than assuming a number — see that seed
   * file's header for why the seeded figure is a draft, not a confirmed
   * legal one. Does not delete anything itself: AuditLogEntry is immutable
   * (see the trigger above), so disposal is a separate, dual-control M06
   * workflow this method only informs.
   */
  async getRetentionCutoffDate(): Promise<Date | null> {
    const schedule = await this.prisma.client.retentionScheduleItem.findFirst({
      where: { recordCategory: 'AuditLogEntry' },
    });
    if (!schedule) {
      this.logger.warn(
        'No RetentionScheduleItem found for recordCategory "AuditLogEntry" — has the seed (npm run db:seed) been run?',
      );
      return null;
    }
    /*
     * NO PERIOD, NO CUTOFF — and the null return is the SAFE answer, which is why it is the one
     * chosen rather than a fallback.
     *
     * `retentionPeriodMonths` became nullable with the shipped template: a category a statutory
     * floor governs ships with no period, because a period beside an article number reads as a
     * legal opinion we do not have. This caller's `null` already means "no cutoff is known", and
     * every consumer handles it — it is the same branch the missing-row case above takes.
     *
     * Both other readings are wrong in the dangerous direction: null as 0 makes the cutoff NOW and
     * every audit row past its period, and ignoring the null gives a NaN cutoff.
     */
    if (schedule.retentionPeriodMonths === null) {
      this.logger.warn(
        'The RetentionScheduleItem for "AuditLogEntry" has no retention period set, so no retention cutoff can be computed — a statutory floor governs this category and the office sets its own period above it.',
      );
      return null;
    }
    const cutoff = new Date();
    cutoff.setUTCMonth(cutoff.getUTCMonth() - schedule.retentionPeriodMonths);
    return cutoff;
  }
}
