import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import {
  bearer,
  getAs,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { attempt } from './demo-seed-steps';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * MODULE 9 — THE DEMO'S COMMISSION, in every state a reader meets: asked for and waiting, paid as asked
 * with its tax invoice, paid short with the difference still open, and a difference closed with a reason.
 *
 * ⛔ THROUGH THE REAL ROUTES: the movements come from the premiums collected earlier in the seed, and
 * nothing here writes a row of the ledger.
 * ⛔ THE LAW'S FIGURES ARE NOT WRITTEN HERE: they are the provider's to enter, and until then the screens
 * say that a movement has no day.
 * ⚠️ A SECOND RUN ADDS NOTHING: an office that made a settlement is left as it is.
 */

const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);
const PAPER = Buffer.from(
  '%PDF-1.4\n% NOT A REAL DOCUMENT -- DEMO DATA\n%%EOF\n',
  'utf8',
);
type State = 'PAID' | 'SHORT' | 'WAITING' | 'CLOSED';
const STATES: readonly State[] = ['PAID', 'SHORT', 'WAITING', 'CLOSED'];

interface Settlement {
  id: string;
  expected: string;
}

export async function seedDemoModule9(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  { finance }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  if (
    (await rawPrisma.commissionSettlement.count({
      where: { organizationId: orgId },
    })) > 0
  ) {
    return made;
  }
  const count = <T>(step: string, act: () => Promise<T>) =>
    attempt(tally, step, act).then((r) => {
      if (r !== undefined) made[step] = (made[step] ?? 0) + 1;
      return r;
    });
  const post = <T = Record<string, unknown>>(
    step: string,
    path: string,
    body: object,
  ) => count(step, () => postAs<T>(app, finance.token, path, body));
  const paper = async (name: string): Promise<string> => {
    const res = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(finance.token))
      .attach('file', PAPER, {
        filename: `not-a-real-document--${name}.pdf`,
        contentType: 'application/pdf',
      });
    if (res.status !== 201) {
      throw new Error(`${name} was not stored (${res.status})`);
    }
    return (res.body as { id: string }).id;
  };

  const owing = await count('m9Statement', () =>
    getAs<{ items: { insurer: { id: string } }[] }>(
      app,
      finance.token,
      '/commission/statement?series=GENERAL',
    ),
  );
  let left = [...STATES];
  const insurers = owing?.items ?? [];
  // The last insurer stays unsettled, so the screen that starts a settlement has one to offer. Where the
  // draw left one insurer alone it is settled: a partner is owed only of a commission that was received.
  for (const { insurer } of insurers.length > 1
    ? insurers.slice(0, -1)
    : insurers) {
    const state = left[0];
    if (!state) break;
    const at = `/commission/settlements`;
    const draft = await count('m9Draft', () =>
      getAs<{ expected: string; canBeMade: boolean }>(
        app,
        finance.token,
        `${at}/draft?series=GENERAL&insurerId=${insurer.id}&day=${day(0)}`,
      ),
    );
    if (!draft?.canBeMade) continue;
    const settlement = await post<Settlement>('m9Settlement', at, {
      series: 'GENERAL',
      insurerId: insurer.id,
      day: day(0),
      expected: draft.expected,
    });
    if (!settlement) continue;
    left = left.slice(1);
    if (state === 'WAITING') continue;
    const reference = `COM-${orgSlug.toUpperCase()}-${state}`;
    const asked = Number(settlement.expected);
    await post('m9Receipt', `${at}/${settlement.id}/receipts`, {
      amount: (state === 'PAID' ? asked : asked * 0.95).toFixed(3),
      receivedOn: day(0),
      means: 'bank_transfer',
      reference,
    });
    if (state === 'CLOSED') {
      await post('m9Closed', `${at}/${settlement.id}/close`, {
        reason: 'خصمت الشركة رسم التحويل وقبلته الإدارة (تجريبي)',
      });
    }
    if (state === 'PAID') {
      await count('m9TaxNumber', async () => {
        const res = await request(app.getHttpServer())
          .put(`/commission/insurers/${insurer.id}/tax-number`)
          .set(bearer(finance.token))
          .send({ taxNumber: '100000001' });
        if (res.status !== 200) throw new Error(`answered ${res.status}`);
        return true;
      });
      await count('m9TaxInvoice', async () =>
        postAs(app, finance.token, `${at}/${settlement.id}/tax-documents`, {
          kind: 'INVOICE',
          number: `INV-DEMO-${orgSlug.toUpperCase()}`,
          issuedOn: day(0),
          paperId: await paper('tax-invoice'),
        }),
      );
    }
  }
  for (const state of left) {
    console.log(`  - [module9] ${orgSlug}: no insurer left for «${state}»`);
  }

  // ── A fee the customer agreed to beside the insurer's commission (art. 16/ي/٧) ──────────────
  const policy = await rawPrisma.policy.findFirst({
    where: {
      organizationId: orgId,
      status: 'ACTIVE',
      commissionMovements: { some: {} },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (policy) {
    await post('m9CustomerFee', '/commission/customer-fees', {
      policyId: policy.id,
      amount: '25.000',
      forWhat: 'متابعة معاملات الترخيص للأسطول (تجريبي)',
      agreedOn: day(-1),
      declarationReason: 'وافق العميل على الأجر كتابةً قبل الإصدار (تجريبي)',
      declarationAcknowledged: true,
    });
  }
  return made;
}
