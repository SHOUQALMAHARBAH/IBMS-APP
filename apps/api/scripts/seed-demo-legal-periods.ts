import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { LegalValueService } from '../src/modules/compliance-risk/legal-value.service';
import { attempt } from './demo-seed-steps';
import type { Tally } from './seed-demo-core';

/*
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — the four legal periods of the money, entered on the
 * DEMO database by the provider's own act, so that a commission due and a commission late can be seen.
 *
 * ⛔ NOT IN THE BASE SEED: no figure of these is planted anywhere else, and before the first real office the
 * provider enters them on his screen (`docs/go-live-list.md`, row 6).
 * ⛔ A figure already there, whoever entered it, is left as it is.
 * ⚠️ The printed page is not held in this repository, so the note says that it is not proven.
 */
const CBJ = 'تعليمات البنك المركزي رقم 9 لسنة 2026';
const PERIODS = [
  {
    code: 'REMITTANCE_TO_INSURER',
    name: 'توريد القسط',
    article: '15/ي/1',
    instrument: CBJ,
    kind: 'WORKING_DAYS',
    days: '7',
  },
  {
    code: 'CLAIM_MONEY_TO_CUSTOMER',
    name: 'مال المطالبة',
    article: '15/ي/2',
    instrument: CBJ,
    kind: 'WORKING_DAYS',
    days: '3',
  },
  {
    code: 'COMMISSION_FROM_INSURER',
    name: 'دفع العمولة للوسيط',
    article: '19/أ/2',
    instrument: CBJ,
    kind: 'WORKING_DAYS',
    days: '7',
  },
  {
    code: 'FREE_LOOK_LIFE_ANNUITY',
    name: 'شرط النظرة غير المقيدة',
    article: '8/أ/1',
    instrument: 'تعليمات رقم 4 لسنة 2011 (وثائق دفعات الحياة)',
    kind: 'CALENDAR_DAYS',
    days: '10',
  },
] as const;

export async function seedDemoLegalPeriods(
  app: INestApplication<App>,
  tally: Tally,
): Promise<number> {
  const values = app.get(LegalValueService);
  const context = app.get(OrgContextService);
  const provider = await rawPrisma.user.findFirst({
    where: {
      organization: { type: 'PROVIDER' },
      email: { not: 'system@ibms.internal' },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, organizationId: true },
  });
  if (!provider) return 0;
  let entered = 0;
  for (const period of PERIODS) {
    const there = await rawPrisma.legalValue.count({
      where: { code: period.code, organizationId: null },
    });
    if (there > 0) continue;
    const row = await attempt(tally, `legalPeriod:${period.code}`, () =>
      context.runAs(provider.organizationId, () =>
        values.declareInstrumentValue(
          {
            code: period.code,
            name: period.name,
            kind: period.kind,
            numericValue: period.days,
            effectiveFrom: '2026-01-01',
            sourceInstrument: period.instrument,
            sourceArticle: period.article,
            sourcePrintedPage: 1,
            note: 'أُدخل على قاعدة العرض وحدها. رقم الصفحة المطبوعة غير مثبت (تجريبي)',
          },
          provider,
        ),
      ),
    );
    if (row) entered += 1;
  }
  return entered;
}
