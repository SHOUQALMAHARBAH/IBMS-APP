import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { HistoryTextSide, Prisma } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { KeyRegistryService } from '../security/key-registry.service';
import { idsIn, type WithheldText } from './audit-safe-value';

/**
 * OWNER DECISION 240/2 — THE TEXT THE TRAIL NO LONGER CARRIES, KEPT WITH THE RECORD.
 *
 * Encrypted like every identity field, one row per text, and erased with the customer it speaks about:
 * `erase_under_rule` reaches these rows by `customerId`, by `entityId` and by every id the audit value
 * named (`aboutIds`). An audit row about a retention extension names the category and not the person,
 * and its note may still say his name.
 *
 * ⚠️ It does not go through `EncryptionService`: that service writes an audit row for each key use, and
 * this one is called while an audit row is being written.
 */
@Injectable()
export class AuditTextVault {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keys: KeyRegistryService,
  ) {}

  rowsFor(
    entry: {
      auditLogEntryId: string;
      entityType: string;
      entityId: string;
      customerId: string | null;
      mentioned: unknown[];
    },
    sides: readonly { side: HistoryTextSide; withheld: WithheldText[] }[],
  ): Prisma.RecordHistoryTextCreateManyInput[] {
    const aboutIds = idsIn(entry.entityId.split(':'), ...entry.mentioned);
    return sides.flatMap(({ side, withheld }) =>
      withheld.map(({ field, text }) => ({
        auditLogEntryId: entry.auditLogEntryId,
        customerId: entry.customerId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        aboutIds,
        field,
        side,
        textEnc: this.seal(text),
      })),
    );
  }

  /** The texts of these audit rows, by audit row and side. One that was erased is not among them. */
  async textsOf(
    auditLogEntryIds: readonly string[],
  ): Promise<Map<string, Record<HistoryTextSide, WithheldText[]>>> {
    const out = new Map<string, Record<HistoryTextSide, WithheldText[]>>();
    if (auditLogEntryIds.length === 0) return out;
    const rows = await this.prisma.client.recordHistoryText.findMany({
      where: { auditLogEntryId: { in: [...auditLogEntryIds] } },
      select: { auditLogEntryId: true, field: true, side: true, textEnc: true },
    });
    for (const row of rows) {
      if (row.textEnc === null) continue;
      const both = out.get(row.auditLogEntryId) ?? { BEFORE: [], AFTER: [] };
      both[row.side].push({ field: row.field, text: this.open(row.textEnc) });
      out.set(row.auditLogEntryId, both);
    }
    return out;
  }

  private seal(text: string): string {
    const { keyId, key } = this.keys.getActiveKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const sealed = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return [keyId, iv, cipher.getAuthTag(), sealed]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64')))
      .join(':');
  }

  private open(sealed: string): string {
    const [keyId, iv, tag, body] = sealed.split(':');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.keys.getKey(keyId),
      Buffer.from(iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(body, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }
}
