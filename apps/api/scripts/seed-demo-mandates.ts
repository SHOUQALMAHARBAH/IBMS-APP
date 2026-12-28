import { OPEN_FILE } from './demo-open-file';
import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { type App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import {
  attempt,
  isoDateDaysAgo,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';
import { sampleNoticeFor } from './seed-demo-sample-texts';

/**
 * MODULE 4 — demo mandates, in the seeder and in the top-up alike, through the product's own routes.
 *
 * ⛔ None of them is confirmed «by the customer»: only the customer's own page does that, and a seed
 * that pressed «أوافق» for him would be the one thing this module forbids. What stands here is
 * papers (the office's mailbox is not connected), requests still waiting, and one withdrawal.
 *
 * A second run adds nothing: an office holding any mandate is left as it is.
 */
export async function seedDemoMandates(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<number> {
  await seedChangedNotice(app, orgId, actors, tally);
  const held = await rawPrisma.mandate.count({
    where: { organizationId: orgId },
  });
  if (held > 0) return 0;

  const sales = actors.sales.token;
  const customers = await rawPrisma.customer.findMany({
    where: {
      organizationId: orgId,
      ownerUserId: actors.sales.id,
      status: { not: 'CLOSED' },
      ...OPEN_FILE,
      contactEmailEnc: { not: null },
      OR: [
        { nationalIdEnc: { not: null } },
        { passportNumberEnc: { not: null } },
        { registrationNumber: { not: null } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
    take: 7,
  });
  const lines = await rawPrisma.insuranceLine.findMany({
    orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }],
    select: { id: true },
    take: 5,
  });
  const covered = lines.map((line) => line.id);

  const paper = (customerId: string, fields: Record<string, string>) =>
    attempt(tally, 'mandatePaper', async () => {
      let req = request(app.getHttpServer())
        .post('/mandates/signed-papers')
        .set({ Authorization: `Bearer ${sales}` })
        .field('customerId', customerId)
        .field('lineIds', covered.join(','));
      for (const [name, value] of Object.entries(fields)) {
        req = req.field(name, value);
      }
      const res = await req.attach(
        'file',
        Buffer.from(
          '%PDF-1.4\n% ورقة تجريبية (وهمية)\n% تفويض موقّع\n%%EOF\n',
          'utf8',
        ),
        { filename: 'تفويض-تجريبي.pdf', contentType: 'application/pdf' },
      );
      if (res.status !== 201) {
        throw new Error(
          `POST /mandates/signed-papers -> ${res.status}: ${JSON.stringify(res.body)}`,
        );
      }
      return res.body as { id: string };
    });
  const [open, ending, withdrawn, collection, ...waiting] = customers;

  if (open) await paper(open.id, { kind: 'GENERAL' });
  if (ending)
    await paper(ending.id, {
      kind: 'GENERAL',
      startsOn: isoDateDaysAgo(350),
      endsOn: isoDateDaysAgo(-15),
    });
  if (withdrawn) {
    const given = await paper(withdrawn.id, { kind: 'GENERAL' });
    if (given)
      await attempt(tally, 'mandateWithdrawal', () =>
        postAs(app, sales, `/mandates/${given.id}/withdrawal`, {
          note: 'اتصل العميل بالمكتب وطلب إيقاف التفويض',
        }),
      );
  }
  if (collection) {
    await paper(collection.id, { kind: 'GENERAL' });
    await paper(collection.id, { kind: 'CLAIMS_COLLECTION' });
  }
  for (const customer of waiting)
    await attempt(tally, 'mandateRequest', () =>
      postAs(app, sales, '/mandates', {
        customerId: customer.id,
        kind: 'GENERAL',
        lineIds: covered.slice(0, 3),
      }),
    );
  return customers.length;
}

/** Item 15 needs a notice that CHANGED: the onboarding notice gets a second version, once. */
async function seedChangedNotice(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  const versions = await rawPrisma.privacyNotice.count({
    where: { organizationId: orgId, touchpoint: 'onboarding_kyc' },
  });
  if (versions !== 1) return;
  const sample = sampleNoticeFor('onboarding_kyc');
  await attempt(tally, 'privacyNoticeChanged', () =>
    postAs(app, actors.compliance.token, '/privacy-notices', {
      touchpoint: 'onboarding_kyc',
      textAr: `${sample.textAr} وأضاف المكتب في هذا الإصدار مدّة الاحتفاظ بتسجيل طلبات العميل.`,
      textEn: `${sample.textEn} In this version the office added how long customer requests are kept.`,
    }),
  );
}
