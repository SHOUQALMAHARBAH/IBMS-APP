import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { AuditService } from '../modules/audit/audit.service';
import { AuditTextVault } from '../modules/audit/audit-text-vault.service';
import {
  NO_KEPT_FACTS,
  type IncidentKeptFacts,
} from '../modules/compliance-risk/incident.config';

/** Marks the rows of the trail this file writes and reads back. */
const KEPT = { path: ['incidentFactsKept'], equals: true };

/**
 * Four facts PRIV-FRM-06 asks for that `IncidentReport` has no column for. They are written as their
 * own row of the incident's history, the typed ones encrypted beside it, and read back from there.
 * The last one written stands. When the columns exist, this file is what they replace.
 */
@Injectable()
export class IncidentKeptFactsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly vault: AuditTextVault,
  ) {}

  async keep(
    tx: TenantTransactionClient,
    incidentId: string,
    actorUserId: string,
    facts: Partial<IncidentKeptFacts>,
  ): Promise<void> {
    const given = Object.entries(facts).filter(
      ([, value]) => value !== null && value !== undefined,
    );
    if (given.length === 0) return;
    await this.audit.recordInTransaction(tx, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'IncidentReport',
      entityId: incidentId,
      afterValue: { incidentFactsKept: true, ...Object.fromEntries(given) },
      isSensitiveDataAccess: true,
    });
  }

  async of(
    incidentIds: readonly string[],
  ): Promise<ReadonlyMap<string, IncidentKeptFacts>> {
    const out = new Map<string, IncidentKeptFacts>();
    if (incidentIds.length === 0) return out;
    const rows = await this.prisma.client.auditLogEntry.findMany({
      where: {
        entityType: 'IncidentReport',
        entityId: { in: [...incidentIds] },
        afterValue: KEPT,
      },
      orderBy: { occurredAt: 'asc' },
      select: { id: true, entityId: true, afterValue: true },
    });
    const texts = await this.vault.textsOf(rows.map((r) => r.id));
    for (const row of rows) {
      const stored = row.afterValue as Prisma.JsonObject;
      const typed = Object.fromEntries(
        (texts.get(row.id)?.AFTER ?? []).map((t) => [t.field, t.text]),
      );
      const all = { ...stored, ...typed } as Partial<IncidentKeptFacts>;
      const before = out.get(row.entityId) ?? NO_KEPT_FACTS;
      out.set(row.entityId, {
        reporterPhone: all.reporterPhone ?? before.reporterPhone,
        classificationReason:
          all.classificationReason ?? before.classificationReason,
        officerToldAt: all.officerToldAt ?? before.officerToldAt,
        technicalToldAt: all.technicalToldAt ?? before.technicalToldAt,
      });
    }
    return out;
  }
}
