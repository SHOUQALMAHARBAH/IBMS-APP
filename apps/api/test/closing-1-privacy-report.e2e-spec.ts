import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asPerson,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/** CLOSING STAGE 1 — the privacy status report: counted from the records, issued once, never rewritten. */
let app: INestApplication<App>;
const run = runTag();
const A = `c1ra-${run}`;
const B = `c1rb-${run}`;
let officer: Actor;
let nobody: Actor;
let officerB: Actor;
let report: string;

interface Figure {
  key: string;
  count: number | null;
  total: number | null;
  value: number | null;
  met: boolean | null;
  notCounted: string | null;
  opens: string | null;
}
interface Overview {
  late: boolean;
  current: { periodStart: string; figures: Figure[] } | null;
  reports: { id: string }[];
}
const get = (who: Actor, path: string) =>
  request(app.getHttpServer()).get(path).set(asPerson(who));
const issue = (who: Actor, note?: string) =>
  request(app.getHttpServer())
    .post('/privacy-report')
    .set(asPerson(who))
    .send({ note });
const overview = async (who: Actor): Promise<Overview> => {
  const res = await get(who, '/privacy-report');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as Overview;
};
const figure = (o: Overview, key: string) =>
  o.current?.figures.find((f) => f.key === key);
const rings = async (who: Actor) =>
  (
    (await get(who, '/notifications')).body as { items: { kind: string }[] }
  ).items.some((i) => i.kind === 'privacy_report_due');

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

beforeAll(async () => {
  app = await createTestApp();
  const person = async (office: string, code: string, codes: string[]) =>
    userIn(
      app,
      office,
      await roleWith(office, code, codes),
      `${code.toLowerCase()}-${run}`,
    );
  for (const id of [A, B]) await standUpOffice(id, id);
  officer = await person(A, 'REPORTOFFICER', ['privacy-report.issue']);
  nobody = await person(A, 'REPORTNOBODY', ['customer.read']);
  officerB = await person(B, 'REPORTOFFICER', ['privacy-report.issue']);
  for (const [id, who] of [
    [A, officer],
    [B, officerB],
  ] as const) {
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: id,
          createdByUserId: who.userId,
          effectiveFrom: new Date('2025-01-01'),
        };
      }),
      skipDuplicates: true,
    });
    await rawPrisma.organization.update({
      where: { id },
      data: { createdAt: ago(24 * 200) },
    });
  }
}, 180_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app?.close();
}, 120_000);

describe('the privacy status report', () => {
  it('asks for every indicator, and never says 0% in an office with no cases', async () => {
    const figures = (await overview(officer)).current?.figures ?? [];
    expect(figures).toHaveLength(34);
    for (const f of figures)
      if (f.total === 0 || f.notCounted) expect(f.value, f.key).toBeNull();
    expect(figures.filter((f) => f.notCounted).map((f) => f.key)).toEqual([
      'encryptedStores',
      'consentsRecorded',
      'activitiesUnscreened',
      'topGradeUnencrypted',
    ]);
  });

  it('counts from the records, each over its total', async () => {
    await rawPrisma.vendor.createMany({
      data: ['low', 'medium', 'high', 'high'].map((riskTier, i) => ({
        organizationId: A,
        name: `Vendor ${i} ${run}`,
        vendorType: 'it_cloud',
        riskTier,
      })),
    });
    const high = await rawPrisma.vendor.findFirstOrThrow({
      where: { organizationId: A, riskTier: 'high' },
    });
    await rawPrisma.dataProcessingAgreement.create({
      data: { organizationId: A, vendorId: high.id, signedAt: ago(24) },
    });
    const incident = { organizationId: A, title: 't', description: 'd' };
    const critical = await rawPrisma.incidentReport.create({
      data: {
        ...incident,
        severity: 'critical',
        reportedAt: ago(30),
        discoveredAt: ago(32),
      },
    });
    await rawPrisma.incidentContainmentAction.create({
      data: {
        organizationId: A,
        incidentReportId: critical.id,
        description: 'the account was closed',
        actionTakenByUserId: officer.userId,
      },
    });
    await rawPrisma.incidentReport.update({
      where: { id: critical.id },
      data: {
        containedAt: ago(26),
        closedAt: ago(2),
        rootCauseAnalysis: 'r',
      },
    });
    await rawPrisma.incidentReport.create({
      data: { ...incident, severity: 'low', closedAt: ago(1) },
    });
    await rawPrisma.informationAsset.createMany({
      data: [new Date(), null, null].map((lastReviewedOn, i) => ({
        organizationId: A,
        name: `Asset ${i}`,
        assetType: 'customer_data',
        ownerUserId: officer.userId,
        classification: 'CONFIDENTIAL' as const,
        lastReviewedOn,
      })),
    });
    await rawPrisma.dataSubjectRequest.createMany({
      data: [
        { closedAt: ago(5), slaDueAt: ago(1) },
        { closedAt: ago(1), slaDueAt: ago(5) },
        { closedAt: null, slaDueAt: ago(3) },
        { closedAt: null, slaDueAt: ago(-90) },
      ].map((dates) => ({
        organizationId: A,
        type: 'ACCESS' as const,
        receivedAt: ago(100),
        ...dates,
      })),
    });
    const now = await overview(officer);
    expect(figure(now, 'vendorsWithoutAgreement')).toMatchObject({
      count: 2,
      total: 3,
      value: 66.7,
      met: false,
    });
    expect(figure(now, 'vendorsWithAgreement')).toMatchObject({
      count: 1,
      total: 3,
    });
    expect(figure(now, 'hoursToContain')).toMatchObject({
      value: 6,
      total: 1,
      met: false,
    });
    expect(figure(now, 'rootCauseWritten')).toMatchObject({
      count: 1,
      total: 2,
      value: 50,
    });
    expect(figure(now, 'assetsConfirmed')).toMatchObject({
      count: 1,
      total: 3,
      opens: '/information-assets',
    });
    // The one still inside its period is not counted against the office.
    expect(figure(now, 'requestsInTime')).toMatchObject({ count: 1, total: 3 });
    expect(figure(await overview(officerB), 'requestsInTime')?.total).toBe(0);
  });

  it('counts a round of the very day, and none of the day before the period', async () => {
    const reviewed = async () => {
      const now = await overview(officer);
      return ['departmentsReviewed', 'noticesReviewed'].map((key) => {
        const f = figure(now, key);
        return [f?.count, f?.total];
      });
    };
    const departmentId = (
      await rawPrisma.department.create({
        data: { organizationId: A, nameAr: 'المبيعات (وهمية)' },
      })
    ).id;
    await rawPrisma.privacyNotice.create({
      data: {
        organizationId: A,
        touchpoint: 'claims',
        textAr: 'إشعار وهمي',
        textEn: 'A notice',
        publishedAt: ago(24 * 400),
      },
    });
    const rounds = async (doneOn: string) => {
      const day = { doneOn: new Date(doneOn), result: 'IN_ORDER' as const };
      await rawPrisma.privacyRound.createMany({
        data: [
          { ...day, kind: 'PAPER_RECORDS_REVIEW' as const, departmentId },
          { ...day, kind: 'NOTICES_REVIEW' as const },
        ].map((round) => ({
          ...round,
          organizationId: A,
          recordedByUserId: officer.userId,
        })),
      });
    };
    const start = (await overview(officer)).current!.periodStart;
    const dayBefore = new Date(Date.parse(start) - 24 * HOUR);
    await rounds(dayBefore.toISOString().slice(0, 10));
    expect(await reviewed()).toEqual([
      [0, 1],
      [0, 1],
    ]);
    await rounds(jordanDay());
    expect(await reviewed()).toEqual([
      [1, 1],
      [1, 1],
    ]);
  });

  it('counts whose temporary permission was ended after a review found it too much', async () => {
    const subject = async (name: string) => {
      const { userId } = await userIn(
        app,
        A,
        await roleWith(A, name, ['customer.read']),
        `${name.toLowerCase()}-${run}`,
      );
      await rawPrisma.accessRecertificationItem.create({
        data: {
          organizationId: A,
          cycleId: cycle.id,
          subjectUserId: userId,
          reviewerUserId: officer.userId,
          decision: 'revoked',
          reviewedAt: ago(3),
          createdAt: ago(48),
        },
      });
      const { id: permissionId } =
        await rawPrisma.permission.findFirstOrThrow();
      return rawPrisma.temporaryPermission.create({
        data: {
          organizationId: A,
          userId,
          permissionId,
          startsAt: ago(72),
          endsAt: ago(-72),
          reason: 'يغطّي إجازة زميله',
          grantedByUserId: officer.userId,
        },
      });
    };
    const cycle = await rawPrisma.accessRecertificationCycle.create({
      data: {
        organizationId: A,
        cycleLabel: 'مراجعة وهمية',
        dueAt: ago(-24 * 30),
      },
    });
    const ended = await subject('ENDEDONE');
    await subject('RUNNINGONE');
    expect(figure(await overview(officer), 'unusedRevoked')).toMatchObject({
      count: 0,
      total: 2,
    });
    await rawPrisma.temporaryPermission.update({
      where: { id: ended.id },
      data: { endedAt: ago(1), endedByUserId: officer.userId },
    });
    expect(figure(await overview(officer), 'unusedRevoked')).toMatchObject({
      count: 1,
      total: 2,
    });
  });

  it('comes due one period after the last, and the bell says so until it is issued', async () => {
    expect((await overview(officer)).late).toBe(true);
    expect(await rings(officer)).toBe(true);
    const res = await issue(officer, 'ملاحظة');
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    report = (res.body as { id: string }).id;
    const after = await overview(officer);
    expect(after.late).toBe(false);
    expect(after.current).toBeNull();
    expect(after.reports.map((r) => r.id)).toEqual([report]);
    expect(await rings(officer)).toBe(false);
  });

  it('keeps the figures of its day, whatever is recorded afterwards', async () => {
    await rawPrisma.vendor.updateMany({
      where: { organizationId: A },
      data: { riskTier: 'low' },
    });
    const kept = (await get(officer, `/privacy-report/${report}`)).body as {
      note: string;
      figures: Figure[];
    };
    expect(kept.note).toBe('ملاحظة');
    expect(
      kept.figures.find((f) => f.key === 'vendorsWithoutAgreement'),
    ).toMatchObject({ count: 2, total: 3 });
    await expect(
      rawPrisma.privacyStatusReport.update({
        where: { id: report },
        data: { note: 'x' },
      }),
    ).rejects.toThrow();
    const file = await get(officer, `/privacy-report/${report}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('application/pdf');
  });

  it('is issued once for a day, and by one of two who press at once', async () => {
    const again = await issue(officer);
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'PRIVACY_REPORT_ISSUED_TODAY' });
    const both = await Promise.all([issue(officerB), issue(officerB)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('belongs to one office and to whoever holds the code', async () => {
    const path = `/privacy-report/${report}`;
    expect((await get(officerB, path)).status).toBe(404);
    expect((await get(officerB, `${path}/file`)).status).toBe(404);
    expect((await get(nobody, '/privacy-report')).status).toBe(403);
    expect((await issue(nobody)).status).toBe(403);
  });
});
