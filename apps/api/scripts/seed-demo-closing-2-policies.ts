import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { prisma as rawPrisma } from '@ibms/db';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { ImportListsService } from '../src/modules/customer/import/import-lists.service';
import { buildImportWorkbook } from '../src/modules/customer/import/import-workbook.writer';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { attempt } from './demo-seed-steps';
import { getAs, postAs, type Actors, type Tally } from './seed-demo-core';

/*
 * CLOSING STAGE, SECOND MESSAGE, ITEM 19 — two files an office moved in with: the policies of the first are
 * created by a second person, and those of the second wait for him. Through the real routes; once per office.
 */
const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

interface Report {
  id: string;
  state: 'RUNNING' | 'FINISHED' | 'STOPPED';
  stopReason?: string | null;
}
interface Policies {
  ready: number;
  created: number;
  request: { id: string } | null;
}

export async function seedDemoBroughtInPolicies(
  app: INestApplication<App>,
  orgId: string,
  { officeAdmin, policyCheck }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const before = await rawPrisma.broughtInPolicyRequest.count({
    where: { organizationId: orgId },
  });
  if (before > 0 || !officeAdmin || !policyCheck) return made;

  const { lists } = await app
    .get(OrgContextService)
    .runAs(orgId, () => app.get(ImportListsService).load());
  const [insurer, other = insurer] = lists.insurers;
  const lines = lists.lines.filter((line) => !line.officeOwn);
  if (!insurer || lines.length < 2) {
    tally.errors.push('[c2BroughtIn] the office has no insurer or no lines');
    return made;
  }

  const bringIn = async (company: string, registration: string, n: number) => {
    const number = (i: number) => `OLD-${registration}-${i}`;
    const policy = (i: number) => ({
      sheet: 'POLICIES' as const,
      values: {
        policyNumber: number(i),
        customer: company,
        insurer: (i % 2 ? insurer : other).ar,
        line: lines[i % lines.length].ar,
        startDate: day(-40 * i),
        endDate: day(365 - 40 * i),
        premium: `${i * 275}.000`,
      },
    });
    const file = buildImportWorkbook(lists, [
      {
        sheet: 'COMPANIES',
        values: { legalName: company, registrationNumber: registration },
      },
      ...Array.from({ length: n }, (_, i) => policy(i + 1)),
    ]);
    const res = await request(app.getHttpServer())
      .post('/imports/customers')
      .set('Authorization', `Bearer ${officeAdmin.token}`)
      .attach('file', file, { filename: 'policies-before-the-system.xlsx' });
    if (res.status !== 201) {
      throw new Error(
        `POST /imports/customers -> ${res.status}: ${JSON.stringify(res.body)}`,
      );
    }
    const { id } = res.body as Report;
    const at = `/imports/customers/batches/${id}`;
    for (let i = 0; ; i++) {
      const now = await getAs<Report>(app, officeAdmin.token, at);
      if (now.state === 'FINISHED') break;
      if (now.state === 'STOPPED' || i > 120) {
        throw new Error(`the file did not go in: ${JSON.stringify(now)}`);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    const asked = await postAs<Policies>(
      app,
      officeAdmin.token,
      `${at}/policies/request`,
      {},
    );
    if (!asked.request) throw new Error('the file left no request');
    return asked.request.id;
  };

  await attempt(tally, 'c2PoliciesBroughtIn', async () => {
    const id = await bringIn('مؤسسة الرواد للتجهيزات المكتبية', '4410025', 3);
    const after = await postAs<Policies>(
      app,
      policyCheck.token,
      `/imports/customers/policy-requests/${id}/answer`,
      { decision: 'APPROVED' },
    );
    made.policiesBroughtIn = after.created;
    return true;
  });
  await attempt(tally, 'c2PoliciesWaiting', async () => {
    await bringIn('شركة السهل الأخضر الزراعية', '4410026', 2);
    made.policiesWaitingForTheSecondPerson = 2;
    return true;
  });
  return made;
}
