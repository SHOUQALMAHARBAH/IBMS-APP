import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { OPEN_FILE } from './demo-open-file';
import { attempt } from './demo-seed-steps';
import { send } from './seed-demo-broker-relations';
import {
  bearer,
  getAs,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * MODULE 13 PART 2 — THE DEMO'S SHARED COMMISSIONS: one partner paid in part with his own invoice, one who is
 * owed his whole share, and one policy still to be issued whose commission is shared already.
 *
 * ⛔ THROUGH THE REAL ROUTES, as the person who holds the code: the manager ties the policy, finance pays. What a
 * partner is owed comes from the settlements module 9's seed received; nothing here writes a row of it.
 * ⛔ EVERY PARTNER IS MARKED «(وهمي)», and no demo office is named as another's partner.
 * ⚠️ A SECOND RUN ADDS NOTHING: an office that shares one policy is left as it is.
 */

const PARTNERS = [
  {
    name: 'مكتب الأفق للوساطة (وهمي)',
    license: 'DEMO-BRK-0101',
    ours: '60',
    theirs: '40',
    subject: 'وساطة مشتركة في وثيقة قائمة',
  },
  {
    name: 'مكتب الريادة للوساطة (وهمي)',
    license: 'DEMO-BRK-0202',
    ours: '70',
    theirs: '30',
    subject: 'وساطة مشتركة مع متابعة العميل',
  },
] as const;

interface ChosenPolicy {
  id: string;
  customerId: string;
  insurerId: string;
  issuedOn: Date | null;
}

export async function seedDemoModule13b(
  app: INestApplication<App>,
  orgId: string,
  orgSlug: string,
  { manager, finance }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const here = { organizationId: orgId };
  if ((await rawPrisma.commissionSplit.count({ where: here })) > 0) return made;
  const count = async <T>(step: string, act: () => Promise<T>) => {
    const done = await attempt(tally, step, act);
    if (done !== undefined) made[step] = (made[step] ?? 0) + 1;
    return done;
  };

  const choose = {
    id: true,
    customerId: true,
    insurerId: true,
    issuedOn: true,
  };
  const open = { customer: OPEN_FILE };
  // Policies whose commission an insurer paid, one of each settlement, so that the partners are owed something.
  const received = await rawPrisma.policy.findMany({
    where: {
      ...here,
      ...open,
      issuedOn: { not: null },
      commissionMovements: {
        some: {
          series: 'GENERAL',
          kind: 'EARNED',
          settlementLines: {
            some: { settlement: { receipts: { some: {} }, withdrawnAt: null } },
          },
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: choose,
    take: PARTNERS.length,
  });
  const waiting = await rawPrisma.policy.findFirst({
    where: {
      ...here,
      ...open,
      issuedOn: null,
      status: { in: ['PLACEMENT_CONFIRMED'] },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: choose,
  });

  const share = async (policy: ChosenPolicy, of: (typeof PARTNERS)[number]) => {
    const paper = async (title: string) =>
      (
        await send(
          app,
          manager.token,
          'post',
          '/co-brokerage-agreements/papers',
          { customerId: policy.customerId },
          { name: 'ورقة-وساطة-مشتركة-تجريبية.pdf', title },
        )
      ).documentId as string;
    const agreement = await count('m13bAgreement', async () =>
      send(app, manager.token, 'post', '/co-brokerage-agreements', {
        customerId: policy.customerId,
        insurerId: policy.insurerId,
        subject: of.subject,
        otherBrokerName: of.name,
        otherBrokerLicenseNumber: of.license,
        otherBrokerLicenseExpiresOn: isoDateDaysFromNow(240),
        customerConsentDocumentId: await paper('موافقة العميل الخطية'),
        insurerConsentDocumentId: await paper('موافقة شركة التأمين'),
        agreementDocumentId: await paper('اتفاقية الوساطة المشتركة الموقَّعة'),
        duties: 'مكتبنا يتابع الشركة، والوسيط الآخر يتابع العميل.',
        ourSharePercent: of.ours,
        otherSharePercent: of.theirs,
        // Signed on the day the policy was issued, or today for one that is not issued yet.
        signedOn: (policy.issuedOn ?? todayInJordan())
          .toISOString()
          .slice(0, 10),
      }),
    );
    if (!agreement) return null;
    await count('m13bPolicy', () =>
      postAs(
        app,
        manager.token,
        `/co-brokerage-agreements/${agreement.id as string}/policies`,
        { policyId: policy.id },
      ),
    );
    return (agreement.partner as { id: string }).id;
  };

  const partners: string[] = [];
  for (const [i, of] of PARTNERS.entries()) {
    const policy = received[i];
    if (!policy && i === 0)
      await count('m13bFirstPartner', () =>
        Promise.reject(new Error('no commission of this office was received')),
      );
    if (!policy) {
      console.log(
        `  - [module13b] ${orgSlug}: no commission left for ${of.name}`,
      );
      continue;
    }
    const id = await share(policy, of);
    if (id) partners.push(id);
  }
  if (waiting) await share(waiting, PARTNERS[0]);

  // The first partner was paid half, and issued the office an invoice for it.
  const [paid] = partners;
  if (paid) {
    const at = `/partner-shares/partners/${paid}`;
    await count('m13bPayment', async () => {
      const { totals } = await getAs<{ totals: { left: string } }>(
        app,
        finance.token,
        `${at}?series=GENERAL`,
      );
      const half = (Math.floor(Number(totals.left) * 500) / 1000).toFixed(3);
      const today = todayInJordan().toISOString().slice(0, 10);
      const stored = await request(app.getHttpServer())
        .post('/papers')
        .set(bearer(finance.token))
        .attach('file', Buffer.from('%PDF-1.4\n% DEMO DATA\n%%EOF\n'), {
          filename: 'not-a-real-document--partner-invoice.pdf',
          contentType: 'application/pdf',
        });
      return postAs(app, finance.token, `${at}/payments`, {
        series: 'GENERAL',
        amount: half,
        occurredOn: today,
        means: 'bank_transfer',
        reference: `PART-${orgSlug.toUpperCase()}-1`,
        invoiceNumber: `EINV-DEMO-${orgSlug.toUpperCase()}`,
        invoiceIssuedOn: today,
        invoicePaperId: (stored.body as { id: string }).id,
      });
    });
  }
  return made;
}
