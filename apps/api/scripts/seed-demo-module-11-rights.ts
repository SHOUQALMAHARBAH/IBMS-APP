/**
 * MODULE 11 — demo data for a customer's rights over his data: a request to hide his data and one to
 * take a consent back, each carried out with its outcome; a request to erase, refused because the law
 * still keeps his file; a request to see his data, waiting for its copy; and one customer who agreed
 * that his file is kept longer.
 *
 * EVERYTHING GOES THROUGH THE ROUTES. No row is inserted here and no state is written. Nothing here
 * is a copy of the office's data either: that holds everybody, and a demo needs none lying about.
 *
 * Runs once per office: an office that already has a request to hide is left alone, so the top-up adds
 * nothing twice.
 */
import { bump } from './demo-seed-steps';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { prisma as rawPrisma } from '@ibms/db';

import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import {
  attempt,
  isoDateDaysFromNow,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

export const DEMO_KEEPING_PURPOSE =
  'ليجد مطالباته القديمة إذا عاد إلى المكتب بعد سنوات (تجريبي).';

const THREE_YEARS = 3 * 365;

export async function seedDemoModule11Rights(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<void> {
  // The data-protection officer logs, handles and records a consent; the third office has one account.
  const officer = actors.dpo ?? actors.manager;
  if (!officer) return;
  const already = await rawPrisma.dataSubjectRequest.count({
    where: { organizationId: orgId, type: 'RESTRICTION' },
  });
  if (already > 0) return;

  const customers = await rawPrisma.customer.findMany({
    where: {
      organizationId: orgId,
      customerType: 'INDIVIDUAL',
      blockedOn: null,
      identityErasedAt: null,
    },
    select: { id: true },
    orderBy: { customerNumber: 'desc' },
    take: 5,
  });
  if (customers.length < 5) {
    // The third and fourth offices are small on purpose; the first two always have five.
    const book = await rawPrisma.customer.count({
      where: { organizationId: orgId },
    });
    if (book < 50) bump(tally, 'expected', 'm11Rights: a small office');
    else tally.errors.push('[m11Rights] fewer than five customers to ask');
    return;
  }
  const [hides, withdraws, erases, sees, agrees] = customers.map((c) => c.id);
  const post = <T>(path: string, body: object = {}) =>
    postAs<T>(app, officer.token, path, body);

  const consent = (customerId: string, purpose: string, more: object = {}) =>
    post<{ id: string }>('/consent-records', {
      customerId,
      purpose,
      granted: true,
      channel: 'IN_PERSON',
      ...more,
    });
  const requestOf = async (
    customerId: string,
    type: string,
    requestText: string,
    more: object = {},
  ): Promise<string> => {
    const { id } = await post<{ id: string }>('/dsr', {
      customerId,
      type,
      intakeChannel: 'IN_PERSON',
      requestText,
      referToOfficer: true,
      ...more,
    });
    await post(`/dsr/${id}/verify-identity`, {
      verificationMeans: 'البطاقة الشخصية (تجريبي)',
    });
    await post(`/dsr/${id}/start`);
    return id;
  };

  await attempt(tally, 'm11RightsHiding', async () => {
    const marketing = await consent(hides, 'MARKETING');
    const id = await requestOf(
      hides,
      'RESTRICTION',
      'طلب تجريبي: لا أريد أن تُستعمل بياناتي في العروض.',
    );
    await post(`/dsr/${id}/consents/${marketing.id}/withdraw`);
    await post(`/dsr/${id}/fulfil`, {
      reason:
        'توقّف إرسال العروض إليه، وأُبلغ أن ملفه يبقى لخدمة وثيقته (تجريبي).',
    });
    await post(`/dsr/${id}/answer`, {
      answeredOn: todayInJordan().toISOString().slice(0, 10),
      answeredChannel: 'POST',
    });
  });

  await attempt(tally, 'm11RightsWithdrawal', async () => {
    const given = await consent(withdraws, 'UNDERWRITING');
    const id = await requestOf(
      withdraws,
      'CONSENT_WITHDRAWAL',
      'طلب تجريبي: أسحب موافقتي على استعمال بياناتي لتقييم الخطر.',
    );
    await post(`/dsr/${id}/consents/${given.id}/withdraw`);
    await post(`/dsr/${id}/fulfil`, {
      reason: 'سُحبت الموافقة التي ذكرها في طلبه، وأُبلغ بذلك (تجريبي).',
    });
  });

  await attempt(tally, 'm11RightsErasure', async () => {
    const id = await requestOf(
      erases,
      'DELETION',
      'طلب تجريبي: أريد محو كل بياناتي.',
    );
    await post(`/dsr/${id}/reject`, {
      reason: 'يُلزم القانون المكتب بحفظ ملفه حتى تنتهي مدّته (تجريبي).',
    });
  });

  await attempt(tally, 'm11RightsCopy', () =>
    requestOf(sees, 'ACCESS', 'طلب تجريبي: أريد نسخة مما عندكم عني.'),
  );

  // Closing stage 1: an agent asks for a customer, with his power of attorney.
  await attempt(tally, 'c1RightsByAgent', async () => {
    const stored = await request(app.getHttpServer())
      .post('/papers')
      .set('Authorization', `Bearer ${officer.token}`)
      .attach(
        'file',
        Buffer.from('%PDF-1.4\n% وكالة تجريبية (وهمية)\n%%EOF\n', 'utf8'),
        { filename: 'وكالة-تجريبية.pdf', contentType: 'application/pdf' },
      );
    if (stored.status !== 201)
      throw new Error(
        `POST /papers -> ${stored.status}: ${JSON.stringify(stored.body)}`,
      );
    await requestOf(
      hides,
      'CORRECTION',
      'طلب تجريبي: رقم هاتف موكّلي المسجّل عندكم قديم.',
      {
        requesterCapacity: 'AGENT',
        requesterName: 'المحامي التجريبي',
        authorityPaperId: (stored.body as { id: string }).id,
      },
    );
  });

  await attempt(tally, 'm11RightsKeepingLonger', () =>
    consent(agrees, 'KEEPING_RECORDS_LONGER', {
      statedPurpose: DEMO_KEEPING_PURPOSE,
      validUntil: isoDateDaysFromNow(THREE_YEARS),
    }),
  );
}
