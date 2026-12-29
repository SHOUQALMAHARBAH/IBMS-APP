import type { INestApplication } from '@nestjs/common';
import type { AuditLogEntry } from '@ibms/db';
import { rawPrisma } from '../tenant-prisma';
import { AuditTextVault } from '../../src/modules/audit/audit-text-vault.service';
import {
  withText,
  type WithheldText,
} from '../../src/modules/audit/audit-safe-value';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { KeyRegistryService } from '../../src/modules/security/key-registry.service';

/**
 * The texts that stood in these audit rows before owner decision 240, read from where they are kept now:
 * encrypted, in `RecordHistoryText`. A spec that used to find a reason in `afterValue` finds it here, and
 * its question — was the reason written down at all — is still answered.
 */
export async function textsKeptWith(
  app: INestApplication,
  rows: readonly { id: string }[],
): Promise<WithheldText[]> {
  const vault = new AuditTextVault(
    { client: rawPrisma } as unknown as PrismaService,
    app.get(KeyRegistryService, { strict: false }),
  );
  const texts = await vault.textsOf(rows.map((r) => r.id));
  return [...texts.values()].flatMap((t) => [...t.BEFORE, ...t.AFTER]);
}

/** One field's text, the way `afterValue.<field>` used to answer it. */
export async function textKeptAs(
  app: INestApplication,
  row: { id: string },
  field: string,
): Promise<string | undefined> {
  return (await textsKeptWith(app, [row])).find((t) => t.field === field)?.text;
}

/** Both sides of a row with their texts back in place, as the audit screen reads them. */
export async function rowWithTexts(
  app: INestApplication,
  row: Pick<AuditLogEntry, 'id' | 'beforeValue' | 'afterValue'>,
): Promise<{ before: unknown; after: unknown }> {
  const vault = new AuditTextVault(
    { client: rawPrisma } as unknown as PrismaService,
    app.get(KeyRegistryService, { strict: false }),
  );
  const texts = (await vault.textsOf([row.id])).get(row.id);
  return {
    before: withText(row.beforeValue, texts?.BEFORE ?? []),
    after: withText(row.afterValue, texts?.AFTER ?? []),
  };
}

/** For a spec that deletes its own customer: his texts hold on to him, and nothing but a test may take them. */
export async function removeTextsAbout(
  customerIds: readonly string[],
): Promise<void> {
  await rawPrisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
    await tx.recordHistoryText.deleteMany({
      where: { customerId: { in: [...customerIds] } },
    });
  });
}
