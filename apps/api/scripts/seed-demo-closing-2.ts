import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { prisma as rawPrisma } from '@ibms/db';
import { attempt } from './demo-seed-steps';
import { OPEN_FILE } from './demo-open-file';
import { getAs, postAs, type Actors, type Tally } from './seed-demo-core';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/*
 * THE CLOSING STAGE, SECOND MESSAGE — the demo's own examples of what decision 253 added. Through the real routes, as
 * the person who holds the code; a second run adds nothing.
 */
const day = (offset: number): string =>
  new Date(todayInJordan().getTime() + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

const CHAIN = 'ClaimMoneyAboveDecision_maker_checker_distinct';

interface ChainSettings {
  combined: boolean;
  kinds: {
    constraint: string;
    versions: number;
    roles: { id: string; people: number }[];
  }[];
}

/**
 * ط١٢١ — money of a claim above the insurer's decision is approved by two managers, one after the other. ⚠️ Before the
 * money is asked for: a request keeps the chain that stood when it was asked.
 */
export async function seedDemoApprovalChain(
  app: INestApplication<App>,
  { officeAdmin }: Actors,
  tally: Tally,
): Promise<boolean> {
  const settings = await attempt(tally, 'c2ChainRead', () =>
    getAs<ChainSettings>(app, officeAdmin.token, '/approvals/chains'),
  );
  const kind = settings?.kinds.find((k) => k.constraint === CHAIN);
  if (!kind || settings?.combined || kind.versions > 0) return false;
  const role = kind.roles.find((r) => r.people >= 2);
  if (!role) {
    tally.errors.push('[c2Chain] no role with two people may approve it');
    return false;
  }
  return (
    (await attempt(tally, 'c2Chain', async () => {
      const res = await request(app.getHttpServer())
        .put(`/approvals/chains/${CHAIN}`)
        .set('Authorization', `Bearer ${officeAdmin.token}`)
        .send({ roleIds: [role.id, role.id], standInAfterDays: 3 });
      if (res.status !== 200) {
        throw new Error(
          `PUT chain -> ${res.status}: ${JSON.stringify(res.body)}`,
        );
      }
      return true;
    })) ?? false
  );
}

export async function seedDemoClosing2(
  app: INestApplication<App>,
  orgId: string,
  { sales, placement, managerApprover }: Actors,
  tally: Tally,
): Promise<Record<string, number>> {
  const made: Record<string, number> = {};
  const count = (key: string, done: unknown) => {
    if (done) made[key] = (made[key] ?? 0) + 1;
  };

  // One manager approved the first stage; the second decides.
  const asked = await rawPrisma.claimMoneyAboveDecision.findFirst({
    where: { organizationId: orgId, decision: null },
    orderBy: { requestedAt: 'asc' },
    select: { id: true },
  });
  const acted = await rawPrisma.approvalStageAct.count({
    where: { organizationId: orgId, constraintName: CHAIN },
  });
  const chain = await rawPrisma.approvalChainVersion.count({
    where: { organizationId: orgId, constraintName: CHAIN },
  });
  if (asked && acted === 0 && chain > 0) {
    count(
      'stageApproved',
      await attempt(tally, 'c2ChainStage', () =>
        postAs(
          app,
          managerApprover.token,
          `/approvals/${CHAIN}/${asked.id}/stage`,
          {},
        ),
      ),
    );
  }

  // ط١٧٨ — one absence that runs, one that is still to come.
  const handed = await rawPrisma.workHandOver.count({
    where: { organizationId: orgId, fromUserId: sales.id },
  });
  // An office of one person has no colleague to hand it to.
  if (handed === 0 && sales.id !== placement.id) {
    const customers = await rawPrisma.customer.findMany({
      where: { organizationId: orgId, ownerUserId: sales.id, ...OPEN_FILE },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 2,
    });
    if (customers.length === 2) {
      const write = (body: object) =>
        attempt(tally, 'c2HandOver', () =>
          postAs(app, sales.token, '/work-hand-overs', {
            toUserId: placement.id,
            ...body,
          }),
        );
      count(
        'handOvers',
        await write({
          startsOn: day(0),
          endsOn: day(6),
          everything: false,
          records: customers.map((c) => ({
            kind: 'customers',
            recordId: c.id,
          })),
          note: 'العميل الأول ينتظر اتصالاً يوم الأحد (تجريبي)',
        }),
      );
      count(
        'handOvers',
        await write({ startsOn: day(20), endsOn: day(27), everything: true }),
      );
    }
  }
  return made;
}
