import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  consentFor,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { enterWorkingDays, MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * OWNER DECISION 200 RULING 5 — every deadline that a holiday the office declared moved says so itself,
 * wherever the api sends it, and no other deadline does.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let who: Actor;
let customerId = '';
const undo: (() => Promise<void>)[] = [];

interface Marked {
  id: string;
  extendedByOfficeHoliday: boolean;
}
const serviceRequest = () =>
  o.done<{ id: string }>(
    '/service-requests',
    { customerId, requestType: 'certificate', detail: 'شهادة للمالك' },
    who,
  );

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c2ext').open();
  await o.openTrustAccount();
  who = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'ALL', [
      'sla.policy.read',
      'sla.holiday.create',
      'service-request.manage',
      'complaint.log',
      'dsr.log',
      'dsr.handle',
      'data-sharing.request',
      'dpia.review',
      'dpo-workspace.view',
      'consent.manage',
      'sla-dashboard.view',
      'incident.report',
    ]),
    'all',
  );
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: o.id,
        createdByUserId: who.userId,
        // Long enough that the holiday falls inside it.
        ...(row.processType === 'incident_containment' && {
          durationValue: 120,
        }),
      };
    }),
  });
  customerId = (
    await rawPrisma.customer.create({
      data: {
        organizationId: o.id,
        legalName: 'عميل المهلة',
        customerType: 'INDIVIDUAL',
        ownerUserId: who.userId,
      },
    })
  ).id;
  undo.push(await enterWorkingDays('REMITTANCE_TO_INSURER', 7));
  undo.push(await enterWorkingDays('CLAIM_MONEY_TO_CUSTOMER', 3));
}, 120_000);
afterAll(async () => {
  for (const back of undo) await back();
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

it('🔴 a holiday the office ended frees its day, and one that stands does not', async () => {
  const again = { startsOn: jordanDay(40), nameAr: 'يوم المكتب' };
  const first = await o.done<{ id: string }>('/calendar/holidays', again, who);
  expect(await o.refused(409, '/calendar/holidays', again, who)).toBe(
    'HOLIDAY_ALREADY_DECLARED',
  );
  await o.done(
    `/calendar/holidays/${first.id}/end`,
    { reason: 'تغيّر الموعد قبل أن يأتي' },
    who,
  );
  const second = await o.done<{ id: string }>('/calendar/holidays', again, who);
  await o.done(
    `/calendar/holidays/${second.id}/end`,
    { reason: 'تغيّر الموعد قبل أن يأتي' },
    who,
  );
  // The first one stays in the office's record.
  expect(
    await rawPrisma.slaHoliday.count({ where: { organizationId: o.id } }),
  ).toBe(2);
});

describe('closing 2 — «المهلة امتدّت بعطلة أعلنها المكتب» (e2e)', () => {
  let earlier = '';

  it('before the office declares a holiday, no deadline says so', async () => {
    earlier = (await serviceRequest()).id;
    const [row] = await o.read<{ sla: Marked }[]>('/service-requests', who);
    expect(row.sla.extendedByOfficeHoliday).toBe(false);
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0]);
    const [due] = await o.read<{ deadline: Marked }[]>(
      '/insurer-transfers/instalments-to-remit',
    );
    expect(due.deadline.extendedByOfficeHoliday).toBe(false);
  });

  it('a tracked deadline that begins after it says so on every screen that shows it, and the earlier one does not', async () => {
    await o.done(
      '/calendar/holidays',
      { startsOn: jordanDay(1), endsOn: jordanDay(4), nameAr: 'عطلة المكتب' },
      who,
    );

    const later = (await serviceRequest()).id;
    const requests = await o.read<{ id: string; sla: Marked }[]>(
      '/service-requests',
      who,
    );
    const marked = (id: string) =>
      requests.find((r) => r.id === id)?.sla.extendedByOfficeHoliday;
    expect([marked(earlier), marked(later)]).toEqual([false, true]);

    await o.done(
      '/complaints',
      { customerId, issue: 'تأخر صرف المطالبة', channel: 'PHONE' },
      who,
    );
    const [complaint] = await o.read<{ sla: Marked }[]>('/complaints', who);
    expect(complaint.sla.extendedByOfficeHoliday).toBe(true);

    const dsr = await o.done<Marked>(
      '/dsr',
      {
        customerId,
        type: 'ACCESS',
        requestText: 'أريد نسخة مما عندكم عني',
        intakeChannel: 'IN_PERSON',
      },
      who,
    );
    expect(dsr.extendedByOfficeHoliday).toBe(true);
    for (const path of ['/dsr', `/dsr?customerId=${customerId}`]) {
      expect((await o.read<Marked[]>(path, who))[0]).toMatchObject({
        id: dsr.id,
        extendedByOfficeHoliday: true,
      });
    }
    for (const path of [`/dsr/${dsr.id}`, `/dsr/${dsr.id}/handling`]) {
      expect(await o.read<Marked>(path, who)).toMatchObject({
        extendedByOfficeHoliday: true,
      });
    }

    await o.done(
      '/data-sharing-approvals',
      {
        description: 'كشف المطالبات لخبير تسوية الخسائر في حريق المستودع',
        classification: 'INTERNAL',
        channel: 'ENCRYPTED_EMAIL',
      },
      who,
    );
    const [sharing] = await o.read<Marked[]>('/data-sharing-approvals', who);
    expect(sharing.extendedByOfficeHoliday).toBe(true);

    const dpia = await o.done<Marked>(
      '/dpia-screenings',
      {
        subjectDescription: 'نظام جديد لملفات التأمين الطبي',
        qSensitiveData: true,
        qLargeScaleProcessing: true,
        qCrossBorderTransfer: false,
        qNewTechnologyMonitoring: false,
        qNewDigitalChannel: false,
      },
      who,
    );
    const [screening] = await o.read<Marked[]>('/dpia-screenings', who);
    expect(screening).toMatchObject({
      id: dpia.id,
      extendedByOfficeHoliday: true,
    });

    const summary = await o.read<{
      dsrQueue: Marked[];
      dpiaRegister: Marked[];
    }>('/dpo-workspace/summary', who);
    expect(summary.dsrQueue[0].extendedByOfficeHoliday).toBe(true);
    expect(summary.dpiaRegister[0].extendedByOfficeHoliday).toBe(true);

    const consentId = await consentFor(o.id, customerId, o.insurerId);
    expect(
      await o.done(`/consent-records/${consentId}/request-withdrawal`, {}, who),
    ).toMatchObject({ extendedByOfficeHoliday: true });
  }, 120_000);

  it('a period counted in hours runs through the holiday, and nothing says it moved', async () => {
    const incident = await o.done<{ id: string }>(
      '/incidents',
      {
        title: 'رسالة وصلت لغير صاحبها',
        description: 'أُرسِلت ورقة عميل إلى عنوان خاطئ',
        severity: 'critical',
        discoveredAt: new Date(Date.now() - 60_000).toISOString(),
      },
      who,
    );
    const timers = await o.read<(Marked & { entityId: string })[]>(
      '/sla-dashboard/timers',
      who,
    );
    const of = (entityId: string) =>
      timers
        .filter((t) => t.entityId === entityId)
        .map((t) => t.extendedByOfficeHoliday);
    expect(of(incident.id).length).toBeGreaterThan(0);
    expect(of(incident.id)).not.toContain(true);
    expect(of(earlier)).toEqual([false]);

    const { entries: book } = await o.read<{
      entries: { entityId: string }[];
    }>('/calendar/holidays/extended-deadlines', who);
    expect(book.length).toBeGreaterThan(0);
    expect(book.map((b) => b.entityId)).not.toContain(incident.id);
  });

  it('the money’s last days say so too: what goes to the insurer, and claim money to the customer', async () => {
    const due = await o.read<{ deadline: Marked }[]>(
      '/insurer-transfers/instalments-to-remit',
    );
    expect(due.map((d) => d.deadline.extendedByOfficeHoliday)).toEqual([true]);

    const { claimId } = await o.decidedClaim('700.000');
    const claim = await o.done<{ parts: Marked[] }>(
      `/claim-money/${claimId}/receipt`,
      {
        amount: '700.000',
        receivedOn: jordanDay(),
        means: 'bank_transfer',
        reference: 'EXT-1',
        mandateReason: 'وقّع العميل التفويض ورقياً وسيُرفَع اليوم',
      },
    );
    expect(claim.parts.map((p) => p.extendedByOfficeHoliday)).toEqual([true]);
  });
});
