import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 11 item 4 — A BLOCKED FILE LEAVES EVERY LIST OF THE SYSTEM, AND NO LIST IS NAMED HERE.
 *
 * The addresses are read off the running application: every GET that takes no id. A customer with a row
 * in each kind of record is planted, every list is read before and after his file is blocked, and
 * whatever still names him after is compared with the lists that say why they keep him.
 */
const RUN = runTag();
const A = `zz-m11l-a-${RUN}`;
const NAME = `محجوب المزروع ${RUN}`;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let all: Actor;
let customerId: string;

interface Layer {
  route?: { path: string | string[]; methods: Record<string, boolean> };
}
function listAddresses(): string[] {
  const express = app.getHttpAdapter().getInstance() as {
    router: { stack: Layer[] };
  };
  return express.router.stack
    .flatMap((l) =>
      l.route?.methods.get ? [l.route.path].flat().map(String) : [],
    )
    .filter((p) => !p.includes(':') && !p.includes('*'))
    .sort();
}

/** Which lists name him, and which of the lists answered at all. */
async function named(paths: readonly string[]) {
  const names: string[] = [];
  const byName: string[] = [];
  const read: string[] = [];
  for (const path of paths) {
    const search = /search|customers$/.test(path)
      ? `?q=${encodeURIComponent('محجوب')}&search=${encodeURIComponent('محجوب')}`
      : '';
    let res = await http().get(`${path}${search}`).set(bearer(all.accessToken));
    if (res.status === 400 && search !== '') {
      for (const one of ['q', 'search']) {
        const again = await http()
          .get(`${path}?${one}=${encodeURIComponent('محجوب')}`)
          .set(bearer(all.accessToken));
        if (again.status === 200) res = again;
      }
    }
    if (res.status !== 200) continue;
    read.push(path);
    const text = JSON.stringify(res.body);
    if (text.includes(customerId) || text.includes(NAME)) names.push(path);
    if (text.includes(NAME)) byName.push(path);
  }
  return { names, byName, read };
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(A, A);
  const codes = await rawPrisma.permission.findMany({
    where: {
      NOT: [{ scope: 'PLATFORM' }, { scope: 'INSURANCE_COMPANY' }],
    },
    select: { code: true },
  });
  all = await userIn(
    app,
    A,
    await roleWith(
      A,
      'M11L_ALL',
      codes.map((c) => c.code),
    ),
    'm11l',
  );
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: A,
        createdByUserId: all.userId,
        effectiveFrom: new Date('2025-01-01'),
      };
    }),
    skipDuplicates: true,
  });

  const customer = await rawPrisma.customer.create({
    data: {
      organizationId: A,
      customerType: 'INDIVIDUAL',
      legalName: NAME,
      ownerUserId: all.userId,
    },
    select: { id: true },
  });
  customerId = customer.id;
  const base = { organizationId: A, customerId };
  const insurerId = await insurerIn(A, `insurer ${RUN}`, null);
  const line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { category: 'GENERAL' },
    select: { id: true },
  });
  const riskProfile = await rawPrisma.riskProfile.create({
    data: { ...base, siteLabel: 'HQ' },
  });
  await rawPrisma.needsAssessment.create({
    data: {
      organizationId: A,
      riskProfileId: riskProfile.id,
      questionnaireAnswers: {},
      createdByUserId: all.userId,
    },
  });
  await rawPrisma.kYCRecord.create({
    data: { ...base, createdByUserId: all.userId },
  });
  const opportunity = await rawPrisma.opportunity.create({ data: base });
  const policy = await rawPrisma.policy.create({
    data: {
      ...base,
      opportunityId: opportunity.id,
      insurerId,
      insuranceLine: 'x',
      insuranceLineId: line.id,
      policyNumber: `BL-${RUN}`,
      status: 'ACTIVE',
      requestedPremium: '1.000',
      issuedPremium: '1.000',
      inceptionDate: new Date('2025-07-01'),
      expiryDate: new Date('2026-06-30'),
      placedByUserId: all.userId,
    },
  });
  await rawPrisma.claim.create({
    data: {
      ...base,
      policyId: policy.id,
      lossDate: new Date('2026-01-02'),
      estimatedLoss: '1.000',
      responsibleUserId: all.userId,
    },
  });
  await rawPrisma.complaint.create({
    data: { ...base, issue: 'شكوى' },
  });
  await rawPrisma.serviceRequest.create({
    data: { ...base, requestType: 'x' },
  });
  await rawPrisma.communicationLog.create({
    data: {
      ...base,
      channel: 'EMAIL',
      direction: 'OUTBOUND',
    },
  });
  await rawPrisma.customerFeedback.create({
    data: { ...base, context: 'ONBOARDING', score: 5 },
  });
  await rawPrisma.retentionCase.create({
    data: { ...base, reason: 'PRICE' },
  });
  await rawPrisma.document.create({
    data: {
      ...base,
      category: 'APPLICATION_PROPOSAL',
      classification: 'CONFIDENTIAL',
      fileName: `${NAME}.pdf`,
      storageRef: 'x',
      uploadedByUserId: all.userId,
    },
  });
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A]);
  await app.close();
}, 120_000);

/** What keeps a former customer in view, each with its reason on the route itself: the audit trail and
 *  the figures by his id alone, the list of blocked files by his name as well. */
const KEEPS_HIM: readonly string[] = [
  '/audit-trail',
  '/blocked-records',
  '/dashboards/claims',
  '/dashboards/executive',
];

describe('item 4 — every list, read off the running application', () => {
  it('names him while he is a customer, and not one day after', async () => {
    const paths = listAddresses();
    expect(paths.length).toBeGreaterThan(100);
    const before = await named(paths);
    // A list nobody reached proves nothing, so what was reached is asserted.
    for (const path of [
      '/customers',
      '/customers/search',
      '/policies',
      '/claims',
      '/complaints',
      '/service-requests',
      '/communications',
      '/feedback',
      '/retention-cases',
      '/documents',
      '/opportunities',
      '/kyc-records',
    ]) {
      expect(before.names, path).toContain(path);
    }
    const figures = async () =>
      JSON.stringify({
        ...((
          await http()
            .get('/kpi-dashboard')
            .set(bearer(all.accessToken))
            .expect(200)
        ).body as object),
        generatedAt: null,
      });
    const counted = await figures();

    await rawPrisma.customer.update({
      where: { id: customerId },
      data: { blockedOn: new Date('2026-07-01') },
    });
    const after = await named(paths);
    expect(after.names).toEqual([...KEEPS_HIM]);
    expect(after.byName).toEqual(['/blocked-records']);
    // Every list that answered still answers: hiding him broke none of them.
    expect(after.read).toEqual(before.read);
    // And a figure counts what it always counted.
    expect(await figures()).toBe(counted);
  }, 120_000);
});
