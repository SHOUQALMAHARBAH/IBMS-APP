import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';

import { postAs, type Actors, type Tally } from './seed-demo-core';
import { attempt } from './demo-seed-steps';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { LIFE_ANNUITY_LINE_CODE } from '../src/modules/commission/commission-due.config';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';
import { WorkflowTransitionService } from '../src/modules/workflow/workflow-transition.service';

/*
 * MODULE 14, LEFT FROM MODULE 9 ITEM 7 — one life annuity concluded today, so that its ten free-look days
 * can be seen on the commission.
 *
 * ⚠️ THE POLICY IS A ROW, as office D's three are: the needs questionnaire designs no line of life annuity,
 * so the product's own way from a lead to a policy never reaches one. Its rate goes through its route, and
 * its invoice and payment are left for whoever walks it. The state walks the engine's own edges.
 * ⛔ NOTHING OF THE LEDGER IS WRITTEN HERE: no office is given a chart of accounts, a demo one included.
 */
const POLICY_NUMBER = 'ANN-DEMO-0001';
const EDGES = [
  'ISSUED',
  'CHECKING_IN_PROGRESS',
  'VERIFIED',
  'DELIVERED',
  'ACTIVE',
] as const;

export async function seedDemoLifeAnnuity(
  app: INestApplication<App>,
  orgId: string,
  { manager, sales }: Actors,
  tally: Tally,
): Promise<boolean> {
  const present = await rawPrisma.policy.count({
    where: { organizationId: orgId, policyNumber: POLICY_NUMBER },
  });
  if (present > 0) return false;
  const done = await attempt(tally, 'm14LifeAnnuity', async () => {
    const line = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: LIFE_ANNUITY_LINE_CODE },
      select: { id: true, nameEn: true },
    });
    const insurer = await rawPrisma.insurer.findFirstOrThrow({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const today = todayInJordan();
    await postAs(app, manager.token, '/commission/agreements', {
      insurerId: insurer.id,
      insuranceLine: line.nameEn,
      ratePercent: '10.00',
      vatRatePercent: '16.00',
      effectiveFrom: today.toISOString().slice(0, 10),
    });
    const customer = await rawPrisma.customer.create({
      data: {
        organizationId: orgId,
        customerType: 'INDIVIDUAL',
        legalName: 'نادر يوسف العمري (تجريبي)',
        ownerUserId: sales.id,
      },
      select: { id: true },
    });
    const opportunity = await rawPrisma.opportunity.create({
      data: { organizationId: orgId, customerId: customer.id },
      select: { id: true },
    });
    const policy = await rawPrisma.policy.create({
      data: {
        organizationId: orgId,
        opportunityId: opportunity.id,
        customerId: customer.id,
        insurerId: insurer.id,
        insuranceLine: line.nameEn,
        insuranceLineId: line.id,
        policyNumber: POLICY_NUMBER,
        requestedPremium: '1000.000',
        issuedPremium: '1000.000',
        issuedOn: today,
        inceptionDate: today,
        expiryDate: new Date(today.getTime() + 3650 * 86_400_000),
        placedByUserId: sales.id,
      },
      select: { id: true },
    });
    for (const toStatus of EDGES) {
      await app.get(OrgContextService).runAs(orgId, () =>
        app.get(WorkflowTransitionService).transition({
          entityType: 'Policy',
          entityId: policy.id,
          toStatus,
          actorUserId: manager.id,
        }),
      );
    }
    return true;
  });
  return done ?? false;
}
