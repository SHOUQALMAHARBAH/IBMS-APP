import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Prisma } from '@ibms/db';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import { AuditTextVault } from '../src/modules/audit/audit-text-vault.service';
import { KeyRegistryService } from '../src/modules/security/key-registry.service';

it('measure', async () => {
  const app = await createTestApp();
  const vault = new AuditTextVault({ client: rawPrisma } as never, app.get(KeyRegistryService, { strict: false }));
  const rows = await rawPrisma.recordHistoryText.findMany({ where: { recordedAt: { gte: new Date(process.env.SINCE!) } } });
  const texts = new Map<string, { field: string; text: string }[]>();
  const ids = [...new Set(rows.map((r) => r.auditLogEntryId))];
  for (let i = 0; i < ids.length; i += 500) {
    for (const [id, t] of await vault.textsOf(ids.slice(i, i + 500))) texts.set(id, [...t.BEFORE, ...t.AFTER]);
  }
  const acts = new Map((await rawPrisma.auditLogEntry.findMany({ where: { id: { in: ids } }, select: { id: true, action: true } })).map((a) => [a.id, a.action]));
  const out = new Map<string, { n: number; sample: string }>();
  const cache = new Map<string, string | null>();
  for (const r of rows) {
    const t = texts.get(r.auditLogEntryId)?.find((x) => x.field === r.field);
    if (!t) continue;
    const at = `${r.entityType}:${r.entityId}`;
    if (!cache.has(at)) {
      const model = Prisma.dmmf.datamodel.models.find((m) => m.name === r.entityType);
      let v: string | null = 'no table';
      if (model) {
        const f = await rawPrisma.$queryRawUnsafe<{ t: string }[]>(`SELECT to_jsonb(x)::text AS t FROM "${r.entityType}" x WHERE "id" = $1`, r.entityId);
        v = f[0]?.t ?? null;
      }
      cache.set(at, v);
    }
    const own = cache.get(at);
    const where = own === 'no table' ? 'no table' : own == null ? 'record gone' : own.includes(JSON.stringify(t.text).slice(1, -1)) ? 'ALSO ON RECORD' : 'VAULT ONLY';
    const k = [r.entityType, r.field.replace(/\.\d+/g, ''), acts.get(r.auditLogEntryId), r.customerId ? 'customer' : r.aboutIds.length ? 'about' : 'nobody', where].join(' | ');
    const e = out.get(k) ?? { n: 0, sample: t.text.slice(0, 60) };
    e.n += 1;
    out.set(k, e);
  }
  writeFileSync(process.env.MEASURE_OUT!, [...out].sort().map(([k, e]) => `${k} | ${e.n} | ${e.sample.replace(/\n/g, ' ')}`).join('\n'));
  await app.close();
}, 280_000);
