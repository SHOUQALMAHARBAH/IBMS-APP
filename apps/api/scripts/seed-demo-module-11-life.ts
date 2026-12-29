/**
 * MODULE 11 — demo data for the life of a customer's file: people who left the office years ago, whose
 * files are blocked; one of them under a court's hold; the two periods his file is counted by,
 * confirmed; and a backup somebody asked to delete.
 *
 * Whoever left more than five years ago is due for erasure, so part F's three batches name real people
 * and stand at three depths: proposed, approved by the manager, and approved for good and waiting its
 * seven days. NOBODY IS ERASED HERE: the seven days are real, and the database counts them itself.
 *
 * Everything goes through the routes but one line: the nightly job that writes who is blocked runs
 * once at the end, so the demo does not wait for its first night.
 *
 * Runs once per office: an office that already has a customer who left years ago is left alone.
 */
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { send } from './seed-demo-broker-relations';
import {
  attempt,
  combinedDuty,
  createIndividualCustomer,
  isoDateDaysAgo,
  patchAs,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

export const DEMO_LEFT_NOTE =
  'انتقل إلى وسيط آخر وانتهت علاقته بالمكتب (مثال تجريبي).';
export const DEMO_COURT_SCOPE = 'دعوى تجريبية (وهمية) رقم 11/2026';

const YEAR = 365;
/** Five who left long enough ago, and one who left last year and is kept for his years. */
const LEFT_DAYS_AGO = [
  7 * YEAR,
  7 * YEAR - 40,
  7 * YEAR - 80,
  7 * YEAR - 120,
  7 * YEAR - 160,
  YEAR,
];

export async function seedDemoModule11Life(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const manager = actors.manager;
  const dpo = actors.dpo ?? actors.manager;
  if (!manager || !dpo) return;
  const already = await rawPrisma.customerDeparture.count({
    where: { organizationId: orgId, note: DEMO_LEFT_NOTE },
  });
  if (already > 0) return;

  // The periods first: without a confirmed one nothing is ever due.
  const setter = actors.compliance ?? manager;
  for (const category of ['CustomerFile', 'KYCRecord']) {
    const row = await rawPrisma.retentionScheduleItem.findFirst({
      where: { organizationId: orgId, recordCategory: category },
      select: { id: true, confirmedByLegalCounselAt: true },
    });
    if (!row || row.confirmedByLegalCounselAt !== null) continue;
    await attempt(tally, 'm11Period', async () => {
      await patchAs(app, setter.token, `/retention-schedule/${row.id}`, {
        retentionPeriodMonths: 60,
      });
      await postAs(app, dpo.token, `/retention-schedule/${row.id}/confirm`, {
        ...combinedDuty(),
      });
    });
  }

  const line = await rawPrisma.insuranceLine.findFirst({
    where: { category: 'GENERAL' },
    orderBy: { code: 'asc' },
    select: { id: true },
  });
  if (!line) {
    tally.errors.push('[m11Life] no insurance line to leave');
    return;
  }
  const left: string[] = [];
  for (const days of LEFT_DAYS_AGO) {
    const customer = await attempt(tally, 'm11FormerCustomer', () =>
      createIndividualCustomer(app, actors),
    );
    if (!customer) continue;
    const recorded = await attempt(tally, 'm11Departure', () =>
      send(app, manager.token, 'post', '/broker-moves/departures', {
        customerId: customer.id,
        lineIds: line.id,
        leftOn: isoDateDaysAgo(days),
        note: DEMO_LEFT_NOTE,
      }),
    );
    if (recorded) left.push(customer.id);
  }

  const held = left.at(-2);
  if (held) {
    await attempt(tally, 'm11CourtHold', () =>
      postAs(app, dpo.token, '/legal-holds', {
        scope: DEMO_COURT_SCOPE,
        reason: 'طلبت المحكمة الاحتفاظ بملفه حتى انتهاء الدعوى (مثال تجريبي).',
        customerId: held,
      }),
    );
  }

  await attempt(tally, 'm11BackupDeletion', () =>
    postAs(app, dpo.token, '/backup-deletions', {
      backupReference: 'نسخة تجريبية 2026-06',
      backupTakenOn: isoDateDaysAgo(180),
      reason: 'نسخة قديمة تجاوزت مدّة حفظ النسخ الاحتياطية (مثال تجريبي).',
    }),
  );

  await rawPrisma.$queryRaw`SELECT "refresh_customer_blocks"(${orgId})`;
}
